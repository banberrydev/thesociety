import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405, headers: corsHeaders });
  }
  const authorization = request.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization) return Response.json({ error: "Sign in first." }, { status: 401, headers: corsHeaders });
  if (!url || !anonKey || !serviceRoleKey) {
    return Response.json({ error: "Account deletion is not configured by the administrator." }, { status: 503, headers: corsHeaders });
  }

  const authClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return Response.json({ error: "Your session is invalid." }, { status: 401, headers: corsHeaders });

  const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  const { error: storageError } = await adminClient.storage.from("society-avatars").remove([
    `${user.id}/avatar.png`,
    `${user.id}/avatar.jpg`,
    `${user.id}/avatar.webp`,
  ]);
  if (storageError) {
    console.error("Avatar cleanup failed", storageError.message);
    return Response.json({ error: "Account data could not be fully removed. Please try again." }, { status: 500, headers: corsHeaders });
  }
  const { error } = await adminClient.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Account deletion failed", error.message);
    return Response.json({ error: "Account could not be deleted. Contact support if this continues." }, { status: 500, headers: corsHeaders });
  }
  return Response.json({ success: true }, { headers: corsHeaders });
});
