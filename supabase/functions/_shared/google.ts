/**
 * Google Calendar / Meet for the CRM (Google Workspace, "Internal" OAuth
 * app). Each host connects once; the refresh token stays server-side in
 * public.google_connections. Calls use plain fetch, no SDK.
 */

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
];

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const CALENDAR = "https://www.googleapis.com/calendar/v3";
/** A sign-in link is valid this long. */
const STATE_TTL_MS = 10 * 60 * 1000;

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  stateSecret: string;
}

/** The Google settings, or null when Google Calendar is not set up. */
export const googleConfig = (): GoogleConfig | null => {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const redirectUri = Deno.env.get("GOOGLE_REDIRECT_URI");
  const stateSecret = Deno.env.get("GOOGLE_OAUTH_STATE_SECRET");
  if (!clientId || !clientSecret || !redirectUri || !stateSecret) return null;
  return { clientId, clientSecret, redirectUri, stateSecret };
};

export class GoogleError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// --- OAuth state: which CRM user started the sign-in, signed and short-lived

const encoder = new TextEncoder();

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const hmac = async (secret: string, data: string) => {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return base64url(new Uint8Array(signature));
};

export const signState = async (
  secret: string,
  salesId: number,
  now = Date.now(),
): Promise<string> => {
  const payload = base64url(
    encoder.encode(JSON.stringify({ s: salesId, e: now + STATE_TTL_MS })),
  );
  return `${payload}.${await hmac(secret, payload)}`;
};

/** The sales id a state was signed for, or null if forged or expired. */
export const verifyState = async (
  secret: string,
  state: string,
  now = Date.now(),
): Promise<number | null> => {
  const [payload, signature] = state.split(".");
  if (!payload || !signature) return null;
  const expected = await hmac(secret, payload);
  if (expected.length !== signature.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  if (diff !== 0) return null;
  try {
    const decoded = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
    ) as { s?: unknown; e?: unknown };
    if (typeof decoded.s !== "number" || typeof decoded.e !== "number") {
      return null;
    }
    return decoded.e >= now ? decoded.s : null;
  } catch {
    return null;
  }
};

export const buildAuthUrl = (
  config: GoogleConfig,
  state: string,
  loginHint?: string,
): string => {
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  // offline + consent: Google returns a refresh token every time
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);
  if (loginHint) url.searchParams.set("login_hint", loginHint);
  return url.toString();
};

// --- Tokens

const postForm = async (url: string, form: Record<string, string>) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new GoogleError(
      `Google token request failed: ${body.error ?? response.status}`,
      response.status,
    );
  }
  return body;
};

/** Exchanges the sign-in code: the refresh token and the Google email. */
export const exchangeCode = async (
  config: GoogleConfig,
  code: string,
): Promise<{ refreshToken: string; email: string }> => {
  const body = await postForm(TOKEN_URL, {
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });
  if (!body.refresh_token || !body.id_token) {
    throw new GoogleError("Google did not return a refresh token", 400);
  }
  // The id token comes straight from Google's token endpoint over TLS
  const [, payload] = String(body.id_token).split(".");
  const claims = JSON.parse(
    atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
  ) as { email?: string };
  if (!claims.email) throw new GoogleError("No Google email returned", 400);
  return { refreshToken: body.refresh_token, email: claims.email };
};

export const accessToken = async (
  config: GoogleConfig,
  refreshToken: string,
): Promise<string> => {
  const body = await postForm(TOKEN_URL, {
    refresh_token: refreshToken,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: "refresh_token",
  });
  return body.access_token;
};

export const revokeToken = async (refreshToken: string) => {
  // best effort: the connection is dropped on our side anyway
  await fetch(`${REVOKE_URL}?token=${encodeURIComponent(refreshToken)}`, {
    method: "POST",
  }).catch(() => undefined);
};

// --- Calendar events

export interface EventDetails {
  title: string;
  starts_at: string;
  ends_at: string;
  attendee_emails: string[];
  agenda: string | null;
}

/** Event body; `withMeet` asks Google to create a Meet link. */
export const buildEventBody = (
  details: EventDetails,
  withMeet: boolean,
  requestId: string,
) => ({
  summary: details.title,
  description: [details.agenda, "Booked from the CRM."]
    .filter(Boolean)
    .join("\n\n"),
  start: { dateTime: details.starts_at },
  end: { dateTime: details.ends_at },
  attendees: details.attendee_emails.map((email) => ({ email })),
  reminders: { useDefault: true },
  ...(withMeet
    ? {
        conferenceData: {
          createRequest: {
            requestId,
            conferenceSolutionKey: { type: "hangoutsMeet" },
          },
        },
      }
    : {}),
});

const calendarCall = async (
  token: string,
  path: string,
  init: RequestInit,
): Promise<Record<string, unknown> | null> => {
  const response = await fetch(`${CALENDAR}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new GoogleError(
      `Google Calendar error: ${body?.error?.message ?? response.status}`,
      response.status,
    );
  }
  return body;
};

/** Creates the event (with a Meet link) and emails the invites. */
export const createEvent = async (token: string, details: EventDetails) => {
  const event = await calendarCall(
    token,
    "/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
    {
      method: "POST",
      body: JSON.stringify(buildEventBody(details, true, crypto.randomUUID())),
    },
  );
  return {
    id: String(event?.id ?? ""),
    meetLink: (event?.hangoutLink as string | undefined) ?? null,
  };
};

/** Moves / edits the event; Google emails the update to the attendees. */
export const updateEvent = (
  token: string,
  eventId: string,
  details: EventDetails,
) =>
  calendarCall(
    token,
    `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
    {
      method: "PATCH",
      body: JSON.stringify(buildEventBody(details, false, "")),
    },
  );

/** Cancels the event and tells the attendees; already gone is fine. */
export const cancelEvent = async (token: string, eventId: string) => {
  try {
    await calendarCall(
      token,
      `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
      { method: "DELETE" },
    );
  } catch (error) {
    if (
      error instanceof GoogleError &&
      (error.status === 404 || error.status === 410)
    ) {
      return;
    }
    throw error;
  }
};

/** Busy periods of the host's primary calendar. */
export const busyTimes = async (
  token: string,
  from: string,
  to: string,
): Promise<{ start: string; end: string }[]> => {
  const body = await calendarCall(token, "/freeBusy", {
    method: "POST",
    body: JSON.stringify({
      timeMin: from,
      timeMax: to,
      items: [{ id: "primary" }],
    }),
  });
  const calendars = (body?.calendars ?? {}) as Record<
    string,
    { busy?: { start: string; end: string }[] }
  >;
  return calendars.primary?.busy ?? [];
};
