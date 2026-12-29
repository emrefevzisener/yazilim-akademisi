/* Yazılım Akademim sunucusu. Giriş sayfası dışında her şey üyelik ister. */
import express from "express";
import helmet from "helmet";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { ayar, KOK, Hata, hata } from "./ayar.js";
import { s, bir, kur, temizle } from "./vt.js";
import { uyelik, oturum, kapi, uye, sinir, kurulumBaglantisi } from "./uyelik.js";
import { tara, ders, video, durum } from "./drive.js";
import { kayit, kayitSayisi } from "./kayit.js";
import { sor, kim } from "./yapay.js";
export const app = express(); app.disable("x-powered-by"); app.set("trust proxy", ayar.canli ? 1 : false); app.set("query parser", "simple");
/* Render'da istekler Cloudflare üzerinden gelir; gerçek adresi o bildirir */
if (ayar.render) app.use((i, y, d) => { const ip = i.headers["cf-connecting-ip"]; if (typeof ip === "string" && /^[0-9a-fA-F:.]{3,45}$/.test(ip)) Object.defineProperty(i, "ip", { value: ip }); d(); });
app.get("/saglik", (i, y) => y.json({ tamam: true }));                  // barındırma hizmeti sorar; veritabanına dokunmaz
app.use(helmet({
  contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:"], mediaSrc: ["'self'", "blob:"], fontSrc: ["'self'"], connectSrc: ["'self'"], workerSrc: ["'self'", "blob:"], frameSrc: ["'self'"], manifestSrc: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"], baseUri: ["'none'"], objectSrc: ["'none'"] } },
  strictTransportSecurity: ayar.canli ? { maxAge: 31536000 } : false, referrerPolicy: { policy: "no-referrer" }, crossOriginEmbedderPolicy: false }));
app.use((i, y, d) => { y.set({ "X-Robots-Tag": "noindex, nofollow", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()" }); d(); });
app.use(sinir(900, 5));
const oku = f => fs.readFileSync(path.join(KOK, f), "utf8"), MUF = JSON.parse(oku("icerik/mufredat.json"));
const surum = (() => { const h = crypto.createHash("sha256"); for (const d of ["varlik", "acik", "sayfa"]) for (const f of fs.readdirSync(path.join(KOK, d)).sort()) if (/\.(js|css|html)$/.test(f)) h.update(fs.readFileSync(path.join(KOK, d, f))); return h.digest("hex").slice(0, 8); })();
const sayfa = Object.fromEntries(["giris", "site"].map(f => [f, oku(`sayfa/${f}.html`).replaceAll("__S__", surum)])), ver = (y, f) => y.set("Cache-Control", "no-store").type("html").send(sayfa[f]);
const SW = oku("sayfa/sw.js").replaceAll("__S__", surum), statik = d => express.static(path.join(KOK, d), { index: false, dotfiles: "deny", fallthrough: false, setHeaders: (y, p) => y.set("Cache-Control", /\.woff2$/.test(p) ? "private, max-age=31536000, immutable" : "private, no-cache") });
app.get("/sw.js", (i, y) => y.set("Cache-Control", "no-cache").type("text/javascript").send(SW));      // uygulama kabuğu: hızlı açılış ve internetsiz izleme
app.use("/acik", statik("acik"));                                       // giriş sayfasının dosyaları ve simge
/* Atölyede yazılan HTML burada, siteden tamamen ayrı bir kutuda çalışır: çerez, kayıt ve internet erişimi yoktur */
app.get("/onizleme.html", (i, y) => y.set({ "Content-Security-Policy": "sandbox allow-scripts allow-modals; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'self'", "X-Frame-Options": "SAMEORIGIN" }).type("html").send(oku("sayfa/onizleme.html")));
app.use(oturum, kapi);
app.use("/api/kayit", express.json({ limit: "500kb" })); app.use("/api", express.json({ limit: "200kb" }), (i, y, d) => { y.set("Cache-Control", "no-store"); d(); });
app.use("/api/uyelik", uyelik); app.use("/api", uye); app.use("/api/kayit", kayit);
app.get("/api/mufredat", async (i, y) => {
  const L = await tara(i.query.taze === "1");
  y.json({ ...MUF, asama: MUF.asama.map(a => ({ ...a, ders: a.ders.map(d => { const f = L.get(d.id); return f ? { ...d, video: 1, tarih: (f.mp4.createdTime || f.mp4.modifiedTime || "").slice(0, 10) } : d; }) })) });
});
app.get("/api/ders/:id", async (i, y) => y.json(await ders(i.params.id) || hata(404, "yok", "Ders bulunamadı.")));
app.get("/api/durum", async (i, y) => y.json({ drive: { ...durum }, yapay: kim(), kayit: await kayitSayisi(), surum }));
app.post("/api/tara", async (i, y) => { await tara(true); y.json({ ...durum }); });
app.post("/api/yapay", sinir(60, 10), sor);
app.get("/video/:id", uye, async (i, y) => {
  const iptal = new AbortController(); y.on("close", () => iptal.abort()); const ar = i.headers.range; const { f, r } = await video(i.params.id.replace(/\.mp4$/, ""), /^bytes=\d*-\d*$/.test(ar || "") ? ar : null, iptal.signal), iz = `"${f.md5Checksum || f.id}"`;
  if (!ar && i.headers["if-none-match"] === iz) { await r.body?.cancel(); return y.status(304).end(); }
  y.status(r.status).set({ "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=86400", ETag: iz }); for (const h of ["content-length", "content-range"]) if (r.headers.get(h)) y.set(h, r.headers.get(h));
  if (i.method === "HEAD" || !r.body) { await r.body?.cancel(); return y.end(); } await pipeline(Readable.fromWeb(r.body), y).catch(() => {});
});
app.get("/giris", (i, y) => i.uye ? y.redirect("/") : ver(y, "giris"));
app.use("/varlik", (i, y, d) => i.uye ? d() : y.status(404).end(), statik("varlik"));
app.get("/", (i, y) => i.uye ? ver(y, "site") : y.redirect("/giris"));
app.use((i, y) => i.path.startsWith("/api") ? y.status(404).json({ kod: "yok", mesaj: "Bulunamadı." }) : y.redirect("/"));
app.use((e, i, y, d) => {                                               // ayrıntı yalnız günlüğe yazılır
  if (y.headersSent) return y.destroy(); const bizden = e instanceof Hata, k = bizden ? e.status : e.status >= 400 && e.status < 500 ? e.status : 500; if (k === 500) console.error(new Date().toISOString(), i.method, i.path, e);
  y.status(k).json({ kod: bizden ? e.kod : "hata", mesaj: bizden ? e.message : k === 413 ? "Gönderilen veri çok büyük." : k < 500 ? "İstek geçersiz." : "Beklenmeyen bir hata oldu. Yeniden dene." });
});
export async function basla() { await kur(); await temizle(); await kurulumBaglantisi(); tara(true); const h = app.listen(ayar.port, () => console.log(`Yazılım Akademim hazır: ${ayar.adres}`)); h.requestTimeout = 6e5; process.on("SIGTERM", () => { h.close(); setTimeout(() => process.exit(0), 3000).unref(); }); return h; }
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) basla().catch(e => { console.error("Başlatılamadı:", e.message); process.exit(1); });
