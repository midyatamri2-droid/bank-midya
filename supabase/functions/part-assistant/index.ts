// BANK MIDYA — server-side AI parts lookup
// Required Supabase Function secret: OPENAI_API_KEY
// Deploy with: supabase functions deploy part-assistant
// The OpenAI key must never be placed in the website.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const query = String(body?.query ?? "").trim().slice(0, 120);
    const mode = body?.mode === "part" ? "part" : "code";
    if (query.length < 2) return json({ error: "عبارت جستجو کوتاه است." }, 400);

    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) return json({ error: "سرویس هوش مصنوعی هنوز روی سرور تنظیم نشده است." }, 503);

    const task = mode === "code"
      ? "Identify the exact bearing, roller bearing, thrust bearing, or oil seal represented by this engraved/manufacturer code."
      : "Identify the automotive bearing, roller bearing, thrust bearing, or oil seal described by this part or vehicle search.";

    const schema = {
      type: "object",
      additionalProperties: false,
      properties: {
        found: { type: "boolean" },
        part_name: { type: "string" },
        part_type: { type: "string", enum: ["بلبرینگ", "رولبرینگ", "کف‌گرد", "کاسه‌نمد", "نامشخص"] },
        part_code: { type: "string" },
        brand: { type: "string" },
        dimensions: { type: "string" },
        applications: { type: "array", items: { type: "string" } },
        confidence: { type: "string", enum: ["زیاد", "متوسط", "کم", "نامشخص"] },
        explanation: { type: "string" },
        sources: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: { title: { type: "string" }, url: { type: "string" } },
            required: ["title", "url"]
          }
        }
      },
      required: ["found", "part_name", "part_type", "part_code", "brand", "dimensions", "applications", "confidence", "explanation", "sources"]
    };

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        tools: [{ type: "web_search", search_context_size: "medium" }],
        max_tool_calls: 4,
        store: false,
        input: [
          {
            role: "developer",
            content: "You are the technical research assistant inside BANK MIDYA, an automotive bearing and oil-seal catalogue. Search the web for the exact query and prioritize manufacturer catalogues, official technical documents, and reputable distributors. Never invent dimensions, codes, brands, or vehicle fitments. Distinguish inner diameter × outer diameter × width (d × D × B); for roller bearings use the correct T dimension where applicable. If evidence conflicts or is weak, set found=false or confidence=کم/نامشخص and explain the uncertainty in Persian. Never treat a guess or a cross-reference as confirmed. Return only source URLs actually consulted. AI findings are suggestions and must never be marked verified."
          },
          {
            role: "user",
            content: `Task: ${task}\nSearch query: ${query}\nRespond in Persian. If the code could refer to multiple parts, explain that and do not choose one without evidence.`
          }
        ],
        text: { format: { type: "json_schema", name: "bank_midya_part_lookup", strict: true, schema } }
      })
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("OpenAI API error", response.status, detail.slice(0, 500));
      return json({ error: "جستجوی هوشمند موقتاً با خطا روبه‌رو شد." }, 502);
    }

    const result = await response.json();
    const outputText = (result.output ?? [])
      .filter((item: any) => item.type === "message")
      .flatMap((item: any) => item.content ?? [])
      .find((part: any) => part.type === "output_text")?.text;

    if (!outputText) return json({ error: "پاسخ قابل‌خواندن از سرویس دریافت نشد." }, 502);
    const data = JSON.parse(outputText);
    return json({ ...data, status: "needs_review", verified: false });
  } catch (error) {
    console.error("part-assistant error", error);
    return json({ error: "در پردازش جستجوی هوشمند خطایی رخ داد." }, 500);
  }
});
