/* İlerleme kayıtları ve cihazlar arası canlı eşitleme (Server-Sent Events) */
import { Router } from "express";
import { bir, hepsi, islem } from "./vt.js";
import { hata } from "./ayar.js";
const KOL = new Set(["ilerleme", "kartlar", "aiders", "ekders", "sinav", "sohbet", "kod", "ayar", "gunluk", "senaryo", "taslak"]), KIMLIK = /^[\w.-]{1,120}$/, KALICI = ["bitti", "video", "gorev", "gecti"];
/* Yeni olan kazanır; kazanılmış ilerleme (izlendi, geçildi) geri alınmaz */
export function birlestir(kol, eski, yeni) { if (!eski) return yeni; const v = (yeni.t || 0) >= (eski.t || 0) ? yeni : eski, o = v === yeni ? eski : yeni; if (kol !== "ilerleme") return v; const m = { ...o, ...v }; for (const k of KALICI) if (o[k]) m[k] = o[k]; return m; }
const dinleyen = new Set(), yay = r => { for (const y of dinleyen) y.write(`data: ${JSON.stringify(r)}\n\n`); };
export const kayit = Router();
kayit.get("/", async (i, y) => { const L = await hepsi("SELECT kol,id,veri,sira FROM kayit WHERE sira>$1 ORDER BY sira LIMIT 20000", [Math.max(0, Math.floor(+i.query.sonra) || 0)]); y.json(L.map(r => [r.kol, r.id, r.veri, +r.sira])); });
kayit.get("/akis", (i, y) => {
  if (dinleyen.size > 20) hata(503, "dolu", "Çok fazla açık sayfa var.");
  y.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" }); y.flushHeaders(); y.write("retry: 3000\n\n"); dinleyen.add(y);
  const n = setInterval(() => y.write(": \n\n"), 25000), son = setTimeout(() => y.end(), 36e5); i.on("close", () => { clearInterval(n); clearTimeout(son); dinleyen.delete(y); });
});
kayit.put("/:kol/:id", async (i, y) => {
  const { kol, id } = i.params, v = i.body; if (!KOL.has(kol) || !KIMLIK.test(id) || !v || typeof v !== "object" || Array.isArray(v)) hata(400, "gecersiz", "Kayıt biçimi hatalı.");
  v.t = Math.min(Number.isFinite(+v.t) ? Math.floor(+v.t) : 0, Date.now() + 5000);
  const r = await islem(async c => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [kol + "/" + id]);
    if ((await c.query("SELECT count(*)::int n FROM kayit")).rows[0].n > 30000) hata(507, "dolu", "Kayıt alanı doldu.");
    const e = (await c.query("SELECT veri FROM kayit WHERE kol=$1 AND id=$2", [kol, id])).rows[0], m = birlestir(kol, e?.veri, v);
    return (await c.query("INSERT INTO kayit(kol,id,veri,t) VALUES($1,$2,$3,$4) ON CONFLICT(kol,id) DO UPDATE SET veri=$3,t=$4,sira=nextval('kayit_sira') RETURNING sira", [kol, id, m, m.t])).rows.map(x => [kol, id, m, +x.sira])[0];
  });
  yay(r); y.json(r);
});
export const kayitSayisi = async () => (await bir("SELECT count(*)::int n FROM kayit")).n;
