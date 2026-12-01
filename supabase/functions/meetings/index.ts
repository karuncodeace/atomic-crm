import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { supabaseAdmin } from "../_shared/supabaseAdmin.ts";
import { corsHeaders, OptionsMiddleware } from "../_shared/cors.ts";
import { createErrorResponse } from "../_shared/utils.ts";
import { AuthMiddleware, UserMiddleware } from "../_shared/authentication.ts";
import { getUserSale } from "../_shared/getUserSale.ts";
import {
  accessToken,
  buildAuthUrl,
  busyTimes,
  cancelEvent,
  createEvent,
  googleConfig,
  GoogleError,
  revokeToken,
  signState,
  updateEvent,
} from "../_shared/google.ts";
import {
  InputError,
  parseBook,
  parseBusy,
  parseComplete,
  parseId,
  parseReschedule,
} from "./meetingInput.ts";
import {
  stageAfterBooking,
  stageAfterCompletion,
  type MeetingType,
} from "./meetingStages.ts";

// Every meeting write goes through here, so Google Calendar, the meetings
// table and the lead stage stay in step. Reads of leads and meetings use the
// caller's own client (RLS), so nobody books on or edits a lead they cannot
// see; writes then use the service role.

interface Sale {
  id: number;
  email: string;
  disabled: boolean;
}

interface MeetingRow {
  id: number;
  deal_id: number;
  host_sales_id: number;
  type: MeetingType;
  title: string;
  starts_at: string;
  ends_at: string;
  status: string;
  google_event_id: string | null;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const userClient = (req: Request): SupabaseClient =>
  createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SB_PUBLISHABLE_KEY") ??
      Deno.env.get("SUPABASE_ANON_KEY") ??
      "",
    {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    },
  );

/** The lead, if the caller can see it (RLS). */
const visibleDeal = async (client: SupabaseClient, dealId: number) => {
  const { data, error } = await client
    .from("deals")
    .select("id, stage, contact_ids, meeting_links")
    .eq("id", dealId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Lead not found");
  return data as {
    id: number;
    stage: string;
    contact_ids: number[] | null;
    meeting_links: { url: string; title?: string | null }[] | null;
  };
};

/** The meeting, if the caller can see it (RLS). */
const visibleMeeting = async (client: SupabaseClient, id: number) => {
  const { data, error } = await client
    .from("meetings")
    .select(
      "id, deal_id, host_sales_id, type, title, starts_at, ends_at, status, google_event_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Meeting not found");
  return data as MeetingRow;
};

/** A Google access token for the host, or null if they have not connected. */
const hostGoogleToken = async (hostId: number) => {
  const config = googleConfig();
  if (!config) return null;
  const { data, error } = await supabaseAdmin
    .from("google_connections")
    .select("refresh_token")
    .eq("sales_id", hostId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return await accessToken(config, data.refresh_token);
};

const moveStage = async (dealId: number, stage: string | null) => {
  if (!stage) return;
  const { error } = await supabaseAdmin
    .from("deals")
    .update({ stage })
    .eq("id", dealId);
  if (error) throw error;
};

const book = async (req: Request, me: Sale, body: unknown) => {
  const input = parseBook(body);
  const deal = await visibleDeal(userClient(req), input.deal_id);
  if (
    input.contact_id != null &&
    !(deal.contact_ids ?? []).includes(input.contact_id)
  ) {
    throw new HttpError(400, "The contact is not on this lead");
  }
  const { data: host } = await supabaseAdmin
    .from("sales")
    .select("id, email, disabled")
    .eq("id", input.host_sales_id)
    .maybeSingle();
  if (!host || host.disabled) throw new HttpError(400, "Unknown host");

  // whoever books it gets the invite too
  const attendees = [
    ...new Set([
      ...input.attendee_emails,
      ...(me.id !== host.id ? [me.email.toLowerCase()] : []),
    ]),
  ];
  const token = await hostGoogleToken(host.id);
  const event = token
    ? await createEvent(token, { ...input, attendee_emails: attendees })
    : null;

  const { data: meeting, error } = await supabaseAdmin
    .from("meetings")
    .insert({
      deal_id: input.deal_id,
      contact_id: input.contact_id,
      host_sales_id: host.id,
      created_by: me.id,
      type: input.type,
      title: input.title,
      starts_at: input.starts_at,
      ends_at: input.ends_at,
      attendee_emails: attendees,
      agenda: input.agenda,
      meet_link: event?.meetLink ?? input.meet_link,
      google_event_id: event?.id ?? null,
    })
    .select("*")
    .single();
  if (error) {
    // do not leave an orphan event on Google
    if (token && event?.id) await cancelEvent(token, event.id);
    throw error;
  }

  await moveStage(deal.id, stageAfterBooking(input.type, deal.stage));
  return { data: meeting, google: !!event };
};

const reschedule = async (req: Request, body: unknown) => {
  const input = parseReschedule(body);
  const meeting = await visibleMeeting(userClient(req), input.id);
  if (meeting.status !== "scheduled") {
    throw new HttpError(400, "Only a scheduled meeting can be changed");
  }
  let googleUpdated = false;
  if (meeting.google_event_id) {
    const token = await hostGoogleToken(meeting.host_sales_id);
    if (token) {
      await updateEvent(token, meeting.google_event_id, input);
      googleUpdated = true;
    }
  }
  const { data, error } = await supabaseAdmin
    .from("meetings")
    .update({
      title: input.title,
      starts_at: input.starts_at,
      ends_at: input.ends_at,
      attendee_emails: input.attendee_emails,
      agenda: input.agenda,
      // a Google meeting keeps its generated Meet link
      ...(meeting.google_event_id ? {} : { meet_link: input.meet_link }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", meeting.id)
    .select("*")
    .single();
  if (error) throw error;
  return { data, google: googleUpdated };
};

const cancel = async (req: Request, body: unknown) => {
  const meeting = await visibleMeeting(userClient(req), parseId(body));
  if (meeting.status !== "scheduled") {
    throw new HttpError(400, "Only a scheduled meeting can be cancelled");
  }
  if (meeting.google_event_id) {
    const token = await hostGoogleToken(meeting.host_sales_id);
    if (token) await cancelEvent(token, meeting.google_event_id);
  }
  const { data, error } = await supabaseAdmin
    .from("meetings")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", meeting.id)
    .select("*")
    .single();
  if (error) throw error;
  return { data };
};

const complete = async (req: Request, body: unknown) => {
  const input = parseComplete(body);
  const client = userClient(req);
  const meeting = await visibleMeeting(client, input.id);
  if (meeting.status === "cancelled") {
    throw new HttpError(400, "This meeting was cancelled");
  }
  const { data, error } = await supabaseAdmin
    .from("meetings")
    .update({
      status: input.status,
      outcome_notes: input.outcome_notes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", meeting.id)
    .select("*")
    .single();
  if (error) throw error;

  const deal = await visibleDeal(client, meeting.deal_id);
  if (input.recording_url) {
    const links = [
      ...(deal.meeting_links ?? []),
      { url: input.recording_url, title: `${meeting.title} (recording)` },
    ];
    const { error: linkError } = await supabaseAdmin
      .from("deals")
      .update({ meeting_links: links })
      .eq("id", deal.id);
    if (linkError) throw linkError;
  }
  const stage =
    input.status === "completed"
      ? stageAfterCompletion(meeting.type, deal.stage)
      : null;
  await moveStage(deal.id, stage);
  // the stage the lead moved to (null: unchanged), for the success screen
  return { data, stage };
};

const googleAuthUrl = async (me: Sale) => {
  const config = googleConfig();
  if (!config) {
    throw new HttpError(400, "Google Calendar is not set up on the server");
  }
  const state = await signState(config.stateSecret, me.id);
  return { url: buildAuthUrl(config, state, me.email) };
};

const googleDisconnect = async (me: Sale) => {
  const { data } = await supabaseAdmin
    .from("google_connections")
    .select("refresh_token")
    .eq("sales_id", me.id)
    .maybeSingle();
  if (data) await revokeToken(data.refresh_token);
  const { error } = await supabaseAdmin
    .from("google_connections")
    .delete()
    .eq("sales_id", me.id);
  if (error) throw error;
  return { data: true };
};

const busy = async (body: unknown) => {
  const input = parseBusy(body);
  const token = await hostGoogleToken(input.host_sales_id);
  if (!token) return { connected: false, busy: [] };
  return {
    connected: true,
    busy: await busyTimes(token, input.from, input.to),
  };
};

const handle = async (req: Request, me: Sale) => {
  const body = await req.json().catch(() => null);
  const action = body?.action;
  switch (action) {
    case "book":
      return book(req, me, body);
    case "reschedule":
      return reschedule(req, body);
    case "cancel":
      return cancel(req, body);
    case "complete":
      return complete(req, body);
    case "google_auth_url":
      return googleAuthUrl(me);
    case "google_disconnect":
      return googleDisconnect(me);
    case "busy":
      return busy(body);
    default:
      throw new HttpError(400, "Unknown action");
  }
};

Deno.serve(async (req: Request) =>
  OptionsMiddleware(req, async (req) =>
    AuthMiddleware(req, async (req) =>
      UserMiddleware(req, async (req, user) => {
        const me = user ? await getUserSale(user) : null;
        if (!me || me.disabled) return createErrorResponse(401, "Unauthorized");
        if (req.method !== "POST") {
          return createErrorResponse(405, "Method Not Allowed");
        }
        try {
          return json(await handle(req, me));
        } catch (error) {
          if (error instanceof InputError) {
            return createErrorResponse(400, error.message);
          }
          if (error instanceof HttpError) {
            return createErrorResponse(error.status, error.message);
          }
          if (error instanceof GoogleError) {
            console.error("Google Calendar call failed", error);
            return createErrorResponse(502, error.message);
          }
          console.error("meetings function failed", error);
          return createErrorResponse(500, "Internal Server Error");
        }
      }),
    ),
  ),
);
