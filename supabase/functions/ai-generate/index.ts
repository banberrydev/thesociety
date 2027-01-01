import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const allowedTools = new Set([
  "position", "ideas", "caption", "calendar", "email", "sales",
  "persona", "business", "workflow",
]);

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405, headers: corsHeaders });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    return Response.json({ error: "Sign in to use AI Studio." }, { status: 401, headers: corsHeaders });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!url || !anonKey || !openAiKey) {
    return Response.json({ error: "AI Studio is not configured by the administrator." }, { status: 503, headers: corsHeaders });
  }

  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Your session is invalid. Sign in again." }, { status: 401, headers: corsHeaders });
  }
  const { count, error: usageError } = await supabase.from("ai_generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
  if (usageError) {
    console.error("AI usage check failed", usageError.message);
    return Response.json({ error: "AI usage could not be checked. Please try again." }, { status: 503, headers: corsHeaders });
  }
  if ((count ?? 0) >= 20) {
    return Response.json({ error: "You have reached the current AI limit of 20 drafts per hour." }, { status: 429, headers: corsHeaders });
  }

  let body: { tool?: unknown; context?: unknown; brandContext?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400, headers: corsHeaders });
  }
  if (typeof body.tool !== "string" || !allowedTools.has(body.tool)
      || typeof body.context !== "string" || body.context.trim().length < 3
      || body.context.length > 5000
      || (body.brandContext !== undefined && (typeof body.brandContext !== "string" || body.brandContext.length > 3000))) {
    return Response.json({ error: "Choose a tool and provide context under 5,000 characters." }, { status: 400, headers: corsHeaders });
  }

  const brandContext = typeof body.brandContext === "string" && body.brandContext.trim()
    ? `\n\nOptional user-authorized brand context:\n${body.brandContext.trim()}`
    : "";
  const prompt = `Create a useful, editable ${body.tool} draft for a digital business academy member. Be specific, constructive, ethical, and avoid inventing facts about the user. Mark assumptions clearly.\n\nUser context:\n${body.context.trim()}${brandContext}`;
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a thoughtful writing and business-learning assistant. Do not provide legal, medical, or financial advice or guarantee outcomes." },
        { role: "user", content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 1200,
    }),
  });
  if (!response.ok) {
    console.error("OpenAI generation failed", response.status);
    return Response.json({ error: "AI generation failed. Please try again shortly." }, { status: 502, headers: corsHeaders });
  }
  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    return Response.json({ error: "The AI provider returned an empty response." }, { status: 502, headers: corsHeaders });
  }

  const { error: saveError } = await supabase.from("ai_generations").insert({
    user_id: user.id,
    tool: body.tool,
    prompt: body.context.trim(),
    response: content,
  });
  if (saveError) {
    console.error("AI history save failed", saveError.message);
    return Response.json({ error: "Generated draft could not be saved. Please try again." }, { status: 500, headers: corsHeaders });
  }
  return Response.json({ content }, { headers: corsHeaders });
});
