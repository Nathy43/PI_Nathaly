import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" });

  const authorization = request.headers.get("Authorization");
  const accessToken = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return jsonResponse(401, { error: "unauthorized" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { error: "server_configuration_missing" });
  }

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: claimsData, error: claimsError } = await admin.auth.getClaims(accessToken);
    const claims = claimsData?.claims as {
      sub?: string;
      amr?: Array<{ method?: string; timestamp?: number }>;
    } | undefined;
    if (claimsError || !claims?.sub) return jsonResponse(401, { error: "invalid_session" });

    const now = Math.floor(Date.now() / 1000);
    const recentlyConfirmedPassword = claims.amr?.some(entry =>
      entry.method === "password"
      && typeof entry.timestamp === "number"
      && now - entry.timestamp <= 300
      && entry.timestamp <= now + 60
    );
    if (!recentlyConfirmedPassword) {
      return jsonResponse(403, { error: "password_confirmation_required" });
    }

    const { data: userData, error: userError } = await admin.auth.getUser(accessToken);
    if (userError || !userData.user || userData.user.id !== claims.sub) {
      return jsonResponse(401, { error: "invalid_session" });
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userData.user.id);
    if (deleteError) return jsonResponse(500, { error: "account_deletion_failed" });

    return jsonResponse(200, { success: true });
  } catch {
    return jsonResponse(500, { error: "account_deletion_failed" });
  }
});