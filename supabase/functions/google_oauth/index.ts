import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { supabaseAdmin } from "../_shared/supabaseAdmin.ts";
import { exchangeCode, googleConfig, verifyState } from "../_shared/google.ts";

// Google redirects here after a host allows the CRM to use their calendar
// (the link comes from the meetings function, action google_auth_url). The
// signed `state` says which CRM user started it and expires after 10
// minutes, so a forged or replayed callback is refused. The browser is then
// sent back to the CRM profile page.

const crmUrl = (
  Deno.env.get("CRM_BASE_URL") ||
  Deno.env.get("SITE_URL") ||
  ""
).replace(/\/$/, "");

const backToCrm = (result: "connected" | "error") =>
  new Response(null, {
    status: 302,
    headers: { Location: `${crmUrl}/profile?google=${result}` },
  });

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return new Response(null, { status: 405 });
  const config = googleConfig();
  const params = new URL(req.url).searchParams;
  const code = params.get("code");
  const state = params.get("state");
  if (!config || !code || !state || params.get("error")) {
    return backToCrm("error");
  }

  const salesId = await verifyState(config.stateSecret, state);
  if (salesId == null) return backToCrm("error");

  try {
    const { refreshToken, email } = await exchangeCode(config, code);
    const { error } = await supabaseAdmin.from("google_connections").upsert({
      sales_id: salesId,
      google_email: email,
      refresh_token: refreshToken,
      connected_at: new Date().toISOString(),
    });
    if (error) throw error;
    return backToCrm("connected");
  } catch (error) {
    console.error("Google connection failed", error);
    return backToCrm("error");
  }
});
