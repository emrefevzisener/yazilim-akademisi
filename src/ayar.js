/* Bütün ayarlar ortam değişkenlerinden okunur. Gizli bilgi koda yazılmaz. */
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const e = process.env, canli = e.NODE_ENV === "production";
export const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const adres = (e.PUBLIC_URL || e.RENDER_EXTERNAL_URL || "http://localhost:" + (e.PORT || 3000)).replace(/\/$/, "");
const dur = m => { console.error(m); process.exit(1); };
if (canli) {
  for (const k of ["DATABASE_URL", "SECRET_KEY"]) if (!e[k]) dur("Eksik ayar: " + k);
  if (!adres.startsWith("https://")) dur("Site adresi https:// ile başlamalı (PUBLIC_URL).");
  if (e.SECRET_KEY.length < 32) dur("SECRET_KEY en az 32 karakter olmalı.");
}
/* Google hizmet hesabı: indirilen JSON dosyasının içeriği olduğu gibi yapıştırılır */
const google = (() => {
  const t = (e.GOOGLE_DRIVE_KEY || "").trim(); if (!t) return null;
  try { const j = JSON.parse(t[0] === "{" ? t : Buffer.from(t, "base64").toString("utf8")); crypto.createPrivateKey(j.private_key); return { eposta: j.client_email, anahtar: j.private_key }; }
  catch { return { hata: "GOOGLE_DRIVE_KEY okunamadı. JSON dosyasının tamamını { ile } arasında yapıştır." }; }
})();
/* Neon'dan "psql 'postgresql://...'" biçiminde ya da tırnaklı kopyalanan adresin içinden yalnız adres alınır */
const dbAdres = (() => {
  const t = (e.DATABASE_URL || "").trim(); if (!t && !canli) return "postgres://localhost/yazilim";
  const m = /postgres(?:ql)?:\/\/[^\s'"]+/.exec(t); if (!m) dur("DATABASE_URL bir Neon adresi değil. Neon'da Connect düğmesinden postgresql:// ile başlayan adresi kopyalayıp Render > Environment sayfasında bu kutuya yapıştır.");
  if (/\*{3,}/.test(m[0])) dur("DATABASE_URL içindeki şifre yıldızlı kopyalanmış. Neon'da önce Show password de, sonra kopyala.");
  try { const u = new URL(m[0]); if (!u.password || !u.hostname.includes(".") && canli && u.hostname !== "localhost") throw 0; } catch { dur("DATABASE_URL eksik kopyalanmış görünüyor. Neon'dan adresin tamamını yeniden kopyala."); }
  return m[0];
})();
export const ayar = {
  canli, adres, port: +(e.PORT || 3000), render: !!e.RENDER,
  /* Neon sertifikası her zaman doğrulanır */
  db: dbAdres.replace(/sslmode=(require|prefer|verify-ca)\b/, "sslmode=verify-full"),
  anahtar: crypto.createHash("sha256").update(e.SECRET_KEY || "yalniz-gelistirme").digest(),
  google, klasor: (e.DRIVE_KLASOR || "").trim(),
  driveUrl: !canli && e.DRIVE_URL || "https://www.googleapis.com/drive/v3", jetonUrl: !canli && e.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token",
  claude: (e.ANTHROPIC_API_KEY || "").trim(), claudeModel: e.AI_MODEL || "claude-sonnet-5-6", claudeUrl: !canli && e.ANTHROPIC_URL || "https://api.anthropic.com/v1/messages",
  groq: (e.GROQ_API_KEY || "").trim(), groqModel: (e.GROQ_MODELS || "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map(x => x.trim()).filter(Boolean), groqUrl: !canli && e.GROQ_URL || "https://api.groq.com/openai/v1/chat/completions",
  sifirla: e.SIFRE_SIFIRLA === "evet", deneme: +(e.DENEME_SINIRI || 0),
};
export const ozet = s => crypto.createHash("sha256").update(s).digest("hex");
export const rastgele = (n = 32) => crypto.randomBytes(n).toString("base64url");
/* İki adımlı giriş anahtarı veritabanında şifreli durur (AES-256-GCM) */
export const kilitle = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", ayar.anahtar, iv), b = Buffer.concat([c.update(t, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString("base64"); };
export const ac = s => { const b = Buffer.from(s, "base64"), d = crypto.createDecipheriv("aes-256-gcm", ayar.anahtar, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return d.update(b.subarray(28), undefined, "utf8") + d.final("utf8"); };
export class Hata extends Error { constructor(durum, kod, mesaj) { super(mesaj); this.status = durum; this.kod = kod; } }
export const hata = (d, k, m) => { throw new Hata(d, k, m); };
