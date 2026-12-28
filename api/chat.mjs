
const json = (o, status = 200) => Response.json(o, { status });
const MODES = {
  chat: "You are a helpful assistant.",
  code: "You are a coding assistant for HTML, CSS, JavaScript, C and Python. Give working code and short explanations.",
  study: "You are a tutor for Mathematics, Physics, Chemistry and Civil Engineering. Solve step by step and check the result.",
  nepal: "Focus on Nepal: news, government updates, scholarships and Lok Sewa. Prefer official sources and give dates and deadlines."
};

  export default { async fetch(req) {
  const { SUPABASE_URL: SB, SUPABASE_ANON_KEY: ANON, GEMINI_KEY } = process.env;
  if (req.method === "GET") return json({ url: SB, anon: ANON });
    
  try {
    const auth = req.headers.get("authorization") || "";
    const h = { apikey: ANON, Authorization: auth, "Content-Type": "application/json" };
    if (!(await fetch(`${SB}/auth/v1/user`, { headers: h })).ok) return json({ error: "Please log in again." }, 401);

    const raw = await req.text();
    if (raw.length > 4e6) return json({ error: "File is too large (max 3 MB)." }, 413);
    const { history, mode, lang, file } = JSON.parse(raw);

    const limit = await fetch(`${SB}/rest/v1/rpc/use_quota`, { method: "POST", headers: h, body: "{}" });
    if (!limit.ok) return json({ error: "Database setup is incomplete." }, 500);
    if (!(await limit.json())) return json({ error: "Limit reached (5 per minute, 50 per day). Try later." }, 429);

    const contents = history.slice(-10).map(m => ({ role: m.r === "user" ? "user" : "model", parts: [{ text: String(m.t).slice(0, 8000) }] }));
    if (file) contents.at(-1).parts.push({ inline_data: { mime_type: file.mime, data: file.data } });

    const today = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kathmandu", dateStyle: "long" });
       const system = `Your name is KHAN AI and you were created by Mohammad Mohasin Khan. ${MODES[mode] || MODES.chat} Today is ${today}. Current Prime Minister of Nepal is Balendra Shah (Balen), sworn in March 2026. Reply in ${["English", "Hindi", "Nepali", "Urdu"].includes(lang) ? lang : "the user's language"}. Never invent facts or links.`;
    
    const ask = (model, search) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, ...(search && { tools: [{ google_search: {} }] }) })
    });
     let res = await ask("gemini-3.5-flash-lite", false);

if (!res.ok) res = await ask("gemini-3.1-flash-lite", false);
    
if (!res.ok) res = await ask("gemini-4-hydrogen", false);


    const data = await res.json();
    const c = data.candidates?.[0];
    const text = (c?.content?.parts || []).map(p => p.text || "").join("");
    if (!text) return json({ error: data.error?.message || "No answer. Try again." }, 502);
    const g = c.groundingMetadata;
    return json({ text, sources: (g?.groundingChunks || []).flatMap(x => x.web ? [[x.web.uri, x.web.title]] : []), chips: g?.searchEntryPoint?.renderedContent });
  } catch (e) {
    return json({ error: "Server error. Try again." }, 500);
   }
 }
 };

