/* Yapay zekâ: anahtar yalnız sunucuda durur, tarayıcıya hiç gitmez. Claude anahtarı varsa o, yoksa ücretsiz Groq kullanılır. */
import { ayar, hata } from "./ayar.js";
export const kim = () => ayar.claude ? "claude" : ayar.groq ? "groq" : null;
const mesajlar = L => Array.isArray(L) && L.length && L.length <= 40 && L.every(m => ["user", "assistant"].includes(m?.role) && typeof m.content === "string") && L.reduce((t, m) => t + m.content.length, 0) <= 120000 ? L.map(({ role, content }) => ({ role, content })) : hata(400, "gecersiz", "İstek biçimi hatalı.");
export async function sor(i, y) {
  const k = kim(); if (!k) hata(503, "anahtar", "Yapay zekâ anahtarı eklenmemiş."); const L = mesajlar(i.body?.ileti), json = !!i.body.json, iptal = new AbortController(); y.on("close", () => iptal.abort());
  const modeller = k === "claude" ? [ayar.claudeModel] : ayar.groqModel; let r, son;
  for (const m of modeller) {
    const g = k === "claude" ? { model: m, max_tokens: json ? 9000 : 2500, stream: true, messages: L } : { model: m, messages: L, stream: true, temperature: .4, max_completion_tokens: json ? 5500 : 1800, ...(m.includes("gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {}) };
    r = await fetch(k === "claude" ? ayar.claudeUrl : ayar.groqUrl, { method: "POST", signal: AbortSignal.any([iptal.signal, AbortSignal.timeout(170000)]), headers: { "content-type": "application/json", ...(k === "claude" ? { "x-api-key": ayar.claude, "anthropic-version": "2023-06-01" } : { authorization: "Bearer " + ayar.groq }) }, body: JSON.stringify(g) }).catch(() => null);
    if (r?.ok) break; son = r; r = null;
  }
  if (!r) { const d = son?.status, b = Math.ceil(+son?.headers.get("retry-after") || 0); if (son) console.error("yapay zekâ:", d, (await son.text().catch(() => "")).slice(0, 200)); if (b) y.set("Retry-After", String(b)); d === 401 || d === 403 ? hata(502, "gecersiz", "Yapay zekâ anahtarı kabul edilmedi.") : d === 429 ? hata(429, "rate_limited", "Kullanım sınırına ulaşıldı.") : d === 413 || d === 400 ? hata(502, "uzun", "İstek bu model için çok uzun.") : hata(502, "sunucu", "Yapay zekâ yanıt vermedi."); }
  y.set({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
  let kalan = ""; const cz = new TextDecoder();
  try { for await (const p of r.body) { kalan += cz.decode(p, { stream: true }); const s = kalan.split("\n"); kalan = s.pop(); for (const x of s) if (x.startsWith("data: ") && x !== "data: [DONE]") { const j = JSON.parse(x.slice(6)), t = k === "claude" ? j.delta?.text : j.choices?.[0]?.delta?.content; if (t) y.write(t); } } } catch (e) { if (!iptal.signal.aborted) { console.error("yapay zekâ akışı:", e.message); return y.destroy(); } }
  y.end();
}
