/* Üyelik: tek kişi. Kayıt formu yoktur; hesap yalnız sunucu günlüğüne yazılan tek kullanımlık bağlantıyla açılır. */
import crypto from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { hash, verify } from "@node-rs/argon2";
import QR from "qrcode";
import { ayar, ozet, rastgele, kilitle, ac, Hata, hata } from "./ayar.js";
import { s, bir, hepsi, islem, olay } from "./vt.js";

const CEREZ = ayar.canli ? "__Host-oturum" : "oturum", TANIDIK = ayar.canli ? "__Host-cihaz" : "cihaz", GUN = 30, ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
const cerezler = i => Object.fromEntries((i.headers.cookie || "").split(";").map(x => x.trim().split("=")).filter(x => x.length === 2));
const cerezYaz = (y, ad, v, omur) => y.append("Set-Cookie", `${ad}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${omur}${ayar.canli ? "; Secure" : ""}`);
const metin = (v, en, ad) => typeof v === "string" && v.length <= en ? v : hata(400, "gecersiz", ad + " eksik ya da hatalı.");
const eposta = v => { v = metin(v, 254, "E-posta").trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : hata(400, "gecersiz", "Geçerli bir e-posta adresi yaz."); };
function guclu(p, e) { metin(p, 200, "Şifre"); const k = p.toLowerCase(), ad = e.split("@")[0]; if (p.length < 12) hata(400, "zayif", "Şifre en az 12 karakter olmalı."); if (new Set(k).size < 6 || ad.length > 3 && k.includes(ad) || /^(123|abc|qwe|sifre|parola|password)/.test(k)) hata(400, "zayif", "Bu şifre kolay tahmin edilir. Dört beş kelimeyi yan yana yazmayı dene."); }

/* ---- oturum ---- */
async function ac_oturum(y, i, bekliyor) {
  const t = rastgele(), sn = bekliyor ? 600 : GUN * 86400;
  await s("INSERT INTO oturum(hash,csrf,bekliyor,ip,cihaz,biter) VALUES($1,$2,$3,$4,$5,now()+make_interval(secs=>$6))", [ozet(t), rastgele(24), bekliyor, i.ip, String(i.headers["user-agent"] || "").slice(0, 200), sn]);
  cerezYaz(y, CEREZ, t, sn);
  if (!bekliyor) cerezYaz(y, TANIDIK, crypto.createHmac("sha256", ayar.anahtar).update("tanidik").digest("base64url"), 31536000);
}
const tanidik = i => { const a = Buffer.from(String(cerezler(i)[TANIDIK] || "")), b = Buffer.from(crypto.createHmac("sha256", ayar.anahtar).update("tanidik").digest("base64url")); return a.length === b.length && crypto.timingSafeEqual(a, b); };
export async function oturum(i, y, sonraki) {
  const t = cerezler(i)[CEREZ]; if (!t || t.length > 100) return sonraki();
  const o = await bir("SELECT hash,csrf,bekliyor,goruldu FROM oturum WHERE hash=$1 AND biter>now()", [ozet(t)]); if (!o) return sonraki();
  i.oturum = o; i.uye = !o.bekliyor;
  if (i.uye && Date.now() - o.goruldu > 6e5) { cerezYaz(y, CEREZ, t, GUN * 86400); s("UPDATE oturum SET goruldu=now(),ip=$2,biter=now()+make_interval(days=>$3) WHERE hash=$1", [o.hash, i.ip, GUN]).catch(() => {}); }   // kullandıkça süre uzar
  sonraki();
}
/* Başka siteden gelen istek (CSRF): kaynak adres ve oturuma bağlı gizli başlık birlikte denetlenir */
export function kapi(i, y, sonraki) {
  if (["GET", "HEAD"].includes(i.method)) return sonraki();
  if (i.headers.origin !== new URL(ayar.adres).origin) return sonraki(new Hata(403, "kaynak", "İstek bu siteden gelmiyor."));
  if (i.oturum) { const a = Buffer.from(String(i.headers["x-csrf"] || "")), b = Buffer.from(i.oturum.csrf); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return sonraki(new Hata(403, "csrf", "Oturum doğrulanamadı. Sayfayı yenile.")); }
  sonraki();
}
export const uye = (i, y, sonraki) => sonraki(i.uye ? undefined : new Hata(401, "giris", "Önce giriş yap."));

/* ---- iki adımlı giriş kodu: TOTP (RFC 6238) ---- */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = b => { let r = "", v = 0, n = 0; for (const x of b) { v = v << 8 | x; n += 8; while (n >= 5) { r += B32[v >>> n - 5 & 31]; n -= 5; } v &= (1 << n) - 1; } return r; };
const cozB32 = t => { const o = []; let v = 0, n = 0; for (const c of t) { v = v << 5 | B32.indexOf(c); n += 5; if (n >= 8) { o.push(v >>> n - 8 & 255); n -= 8; } v &= (1 << n) - 1; } return Buffer.from(o); };
export const totp = (gizli, adim) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(adim)); const h = crypto.createHmac("sha1", cozB32(gizli)).update(m).digest(), k = h[19] & 15; return String((h.readUInt32BE(k) & 0x7fffffff) % 1e6).padStart(6, "0"); };
async function kodDogru(u, kod) {                                       // aynı kod ikinci kez kullanılamaz
  if (!/^\d{6}$/.test(kod) || !u.totp) return false; const g = ac(u.totp), simdi = Math.floor(Date.now() / 30000);
  for (const a of [simdi - 1, simdi, simdi + 1]) if (crypto.timingSafeEqual(Buffer.from(totp(g, a)), Buffer.from(kod))) return (await s("UPDATE uye SET totp_son=$1 WHERE totp_son<$1", [a])).rowCount === 1;
  return false;
}

/* ---- deneme sınırı ---- */
export const sinir = (n, dk) => rateLimit({ windowMs: dk * 6e4, limit: ayar.deneme || n, standardHeaders: "draft-8", legacyHeaders: false, handler: (i, y) => y.status(429).json({ kod: "yavas", mesaj: "Çok fazla istek geldi. Birkaç dakika sonra yeniden dene." }) });
const girisSinir = sinir(20, 15);
const kilitli = async k => !!(await bir("SELECT 1 FROM yanlis WHERE anahtar=$1 AND kilit>now()", [k]));
const yanlis = (k, en) => s("INSERT INTO yanlis(anahtar,n) VALUES($1,1) ON CONFLICT(anahtar) DO UPDATE SET n=CASE WHEN yanlis.son<now()-interval '1 hour' THEN 1 ELSE yanlis.n+1 END,son=now(),kilit=CASE WHEN yanlis.son>now()-interval '1 hour' AND yanlis.n+1>=$2 THEN now()+interval '30 minutes' END", [k, en]);

/* ---- kurulum ve şifre bağlantısı ---- */
export async function kurulumBaglantisi() {
  const u = await bir("SELECT eposta FROM uye"); if (u && !ayar.sifirla) return;
  const t = rastgele(); await s("DELETE FROM jeton"); await s("INSERT INTO jeton(hash,biter) VALUES($1,now()+interval '24 hours')", [ozet(t)]);
  console.log(`\n${u ? "Yeni şifreni" : "Üyeliğini"} oluşturmak için bu bağlantıyı 24 saat içinde aç, kimseyle paylaşma:\n${ayar.adres}/giris#kur.${t}\n`);
}
let sahte; const sahteOzet = async () => (sahte ??= await hash(rastgele(), ARGON));
export const uyelik = Router();
uyelik.get("/durum", async (i, y) => y.json({ kurulu: !!(await bir("SELECT 1 FROM uye")), uye: !!i.uye, bekliyor: !!i.oturum?.bekliyor, csrf: i.oturum?.csrf || null }));
uyelik.post("/kur", girisSinir, async (i, y) => {
  const e = eposta(i.body?.eposta), p = i.body?.sifre; guclu(p, e); const h = await hash(p, ARGON), t = metin(i.body?.jeton, 100, "Bağlantı");
  await islem(async c => {
    if (!(await c.query("DELETE FROM jeton WHERE hash=$1 AND biter>now()", [ozet(t)])).rowCount) hata(400, "jeton", "Bu bağlantı geçersiz ya da süresi dolmuş. Render'da siteyi yeniden başlat, günlükte yenisi çıkar.");
    await c.query("INSERT INTO uye(id,eposta,sifre) VALUES(1,$1,$2) ON CONFLICT(id) DO UPDATE SET eposta=$1,sifre=$2,totp=NULL,totp_acik=false", [e, h]); await c.query("DELETE FROM oturum"); await c.query("DELETE FROM yanlis");
  });
  await olay("kurulum", i.ip); await ac_oturum(y, i, false); y.json({ tamam: true });
});
uyelik.post("/giris", girisSinir, async (i, y) => {
  const e = eposta(i.body?.eposta), p = metin(i.body?.sifre, 200, "Şifre"), ip = "ip:" + i.ip;
  /* Bu tarayıcıdan daha önce girildiyse, başkalarının yanlış denemeleri seni kilitlemez */
  if (await kilitli(ip) || !tanidik(i) && await kilitli("hesap")) hata(429, "kilit", "Çok fazla yanlış deneme oldu. Yarım saat sonra yeniden dene.");
  const u = await bir("SELECT * FROM uye"), dogru = await verify(u?.sifre || await sahteOzet(), p).catch(() => false);     // hesap yoksa da aynı süre harcanır
  if (!u || !dogru || u.eposta !== e) { await yanlis(ip, 8); if (!tanidik(i)) await yanlis("hesap", 60); await olay("yanlis_giris", i.ip); hata(401, "yanlis", "E-posta ya da şifre yanlış."); }
  await s("DELETE FROM yanlis WHERE anahtar=$1", [ip]);
  if (u.totp_acik) { await ac_oturum(y, i, true); return y.json({ kod: true }); }
  await ac_oturum(y, i, false); await olay("giris", i.ip); y.json({ tamam: true });
});
uyelik.post("/kod", girisSinir, async (i, y) => {
  if (!i.oturum?.bekliyor) hata(401, "giris", "Önce şifrenle giriş yap.");
  const d = await bir("UPDATE oturum SET deneme=deneme+1 WHERE hash=$1 RETURNING deneme", [i.oturum.hash]); if (!d || d.deneme > 5) { await s("DELETE FROM oturum WHERE hash=$1", [i.oturum.hash]); await yanlis("ip:" + i.ip, 1); hata(429, "kilit", "Kod çok kez yanlış girildi. Yarım saat sonra yeniden dene."); }
  if (!await kodDogru(await bir("SELECT * FROM uye"), String(i.body?.kod || "").replace(/\s/g, ""))) { await olay("yanlis_kod", i.ip); hata(401, "yanlis", "Kod yanlış ya da süresi geçti."); }
  await s("DELETE FROM oturum WHERE hash=$1", [i.oturum.hash]); await ac_oturum(y, i, false); await olay("giris", i.ip, "iki adımlı"); y.json({ tamam: true });
});
uyelik.post("/cikis", async (i, y) => { if (i.oturum) await s("DELETE FROM oturum WHERE hash=$1", [i.oturum.hash]); cerezYaz(y, CEREZ, "", 0); y.json({ tamam: true }); });

/* ---- hesabım ---- */
const sifreyleOnayla = async i => { const u = await bir("SELECT * FROM uye"), ip = "ip:" + i.ip; if (await kilitli(ip)) hata(429, "kilit", "Çok fazla yanlış deneme oldu. Yarım saat sonra yeniden dene."); if (!await verify(u.sifre, metin(i.body?.sifre, 200, "Şifre")).catch(() => false)) { await yanlis(ip, 8); hata(403, "yanlis", "Şifren yanlış."); } return u; };
uyelik.get("/hesap", uye, async (i, y) => { const u = await bir("SELECT eposta,totp_acik FROM uye"); y.json({ eposta: u.eposta, iki: u.totp_acik, oturumlar: (await hepsi("SELECT left(hash,16) id,ip,cihaz,goruldu,hash=$1 bu FROM oturum WHERE NOT bekliyor AND biter>now() ORDER BY goruldu DESC", [i.oturum.hash])), olaylar: await hepsi("SELECT zaman,tur,ip FROM olay WHERE tur IN('giris','yanlis_giris','yanlis_kod','sifre','kurulum') ORDER BY id DESC LIMIT 12") }); });
uyelik.post("/oturum-kapat", uye, async (i, y) => { const id = i.body?.id; if (id === "digerleri") await s("DELETE FROM oturum WHERE hash<>$1", [i.oturum.hash]); else await s("DELETE FROM oturum WHERE left(hash,16)=$1 AND hash<>$2", [metin(id, 16, "Cihaz"), i.oturum.hash]); y.json({ tamam: true }); });
uyelik.post("/sifre", uye, girisSinir, async (i, y) => { const u = await sifreyleOnayla(i); guclu(i.body?.yeni, u.eposta); await s("UPDATE uye SET sifre=$1", [await hash(i.body.yeni, ARGON)]); await s("DELETE FROM oturum WHERE hash<>$1", [i.oturum.hash]); await olay("sifre", i.ip); y.json({ tamam: true }); });
uyelik.post("/iki-baslat", uye, girisSinir, async (i, y) => { const u = await sifreyleOnayla(i), g = b32(crypto.randomBytes(20)); await s("UPDATE uye SET totp=$1,totp_acik=false", [kilitle(g)]); y.json({ gizli: g, qr: await QR.toDataURL(`otpauth://totp/${encodeURIComponent("Yazılım Akademim")}:${encodeURIComponent(u.eposta)}?secret=${g}&issuer=${encodeURIComponent("Yazılım Akademim")}`, { margin: 1, width: 240 }) }); });
uyelik.post("/iki-ac", uye, girisSinir, async (i, y) => { if (!await kodDogru(await bir("SELECT * FROM uye"), String(i.body?.kod || "").replace(/\s/g, ""))) hata(400, "yanlis", "Kod yanlış. Telefonunun saati otomatik olsun."); await s("UPDATE uye SET totp_acik=true"); await olay("iki_ac", i.ip); y.json({ tamam: true }); });
uyelik.post("/iki-kapat", uye, girisSinir, async (i, y) => { await sifreyleOnayla(i); await s("UPDATE uye SET totp=NULL,totp_acik=false"); await olay("iki_kapat", i.ip); y.json({ tamam: true }); });
