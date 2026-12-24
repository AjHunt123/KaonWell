// KaonWell AI proxy. The key stays on the server: set GEMINI_API_KEY in Netlify's environment variables.
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export default async (req) => {
  if (req.method !== "POST") return reply(405, { code: "bad_request" });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return reply(403, { code: "forbidden" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return reply(500, { code: "missing_key" });
  let body;
  try { body = await req.json(); } catch { return reply(400, { code: "bad_request" }); }
  const { prompt, image } = body || {};
  if (typeof prompt !== "string" || prompt.length > 12000 || (image && (typeof image !== "string" || image.length > 4000000)))
    return reply(400, { code: "bad_request" });
  const parts = [{ text: prompt }];
  if (image) parts.push({ inline_data: { mime_type: "image/jpeg", data: image } });
  const model = (process.env.GEMINI_MODEL || "gemini-2.5-flash-lite").trim();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts }] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.error?.message || "Unknown Gemini API error";
    console.error("Gemini request failed", { status: res.status, model, message });
    return reply(res.status, {
      code: res.status === 429 ? "rate_limited" : "gemini_" + res.status,
      message,
    });
  }
  const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
  return reply(200, { text });
};

export const config = { path: "/api/ai" };
