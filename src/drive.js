/* Google Drive klasörü sitenin video deposudur. Klasöre konan a2-1.mp4 ve a2-1.json birlikte görününce ders kendiliğinden yayına girer.
   Büyük video bayt parçaları hâlinde de durabilir: a2-4.mp4.p1-2 ve a2-4.mp4.p2-2. Bütün parçalar tamamsa burada aslıyla birebir aynı tek video olarak aktarılır.
   Erişim yalnız okumadır; dosyalar Drive'da gizli kalır ve buradan yalnız giriş yapmış üyeye aktarılır. */
import crypto from "node:crypto";
import { ayar, Hata } from "./ayar.js";
const G = ayar.google, b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url"), depo = (m, d = 502) => new Hata(d, "depo", m);
let jeton = null, omur = 0, bekle = null;
async function jetonAl(yeni) {
  if (!yeni && jeton && Date.now() < omur) return jeton;
  return bekle ??= (async () => {
    const n = Math.floor(Date.now() / 1000), t = b64({ alg: "RS256", typ: "JWT" }) + "." + b64({ iss: G.eposta, scope: "https://www.googleapis.com/auth/drive.readonly", aud: "https://oauth2.googleapis.com/token", iat: n - 30, exp: n + 3000 });
    const r = await fetch(ayar.jetonUrl, { method: "POST", signal: AbortSignal.timeout(15000), body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: t + "." + crypto.sign("sha256", Buffer.from(t), G.anahtar).toString("base64url") }) }).catch(() => { throw depo("Google'a ulaşılamadı."); });
    const j = await r.json().catch(() => ({})); if (!j.access_token) throw depo(r.status < 500 ? "Google anahtarı kabul etmedi. Silinmiş ya da eksik kopyalanmış olabilir." : "Google şu an yanıt vermiyor.");
    omur = Date.now() + 3e6; return jeton = j.access_token;
  })().finally(() => { bekle = null; });
}
async function iste(yol, basliklar = {}, iptal) {
  if (!G?.anahtar) throw depo(G?.hata || "Google Drive henüz bağlı değil.", 503);
  for (let d = 0; ; d++) {
    const r = await fetch(ayar.driveUrl + yol, { headers: { ...basliklar, authorization: "Bearer " + await jetonAl(d > 0) }, signal: iptal || AbortSignal.timeout(30000) }).catch(e => { throw iptal?.aborted ? e : depo("Google Drive'a ulaşılamadı."); });
    if (r.status === 401 && !d) { await r.body?.cancel(); continue; }
    if (r.ok || r.status === 416) return r;
    const t = await r.text().catch(() => "");
    if (/accessNotConfigured|SERVICE_DISABLED/.test(t)) throw depo("Google Cloud'da Drive API için Etkinleştir düğmesine bas.");
    if (r.status === 404) throw depo("Klasör ya da dosya görünmüyor. Drive klasörünü sitenin adresiyle paylaştığından emin ol.", 404);
    throw depo(r.status === 429 || /[rR]ateLimit|[qQ]uota/.test(t) ? "Google Drive'ın izleme sınırı doldu. Biraz sonra dene." : "Google Drive şu an yanıt vermiyor.");
  }
}
const AD = /^(a\d{1,2}-\d{1,2})\.(mp4|json)$/, PARCA = /^(a\d{1,2}-\d{1,2})\.mp4\.p([1-9])-([1-9])$/, KIMLIK = /^[\w-]{10,100}$/;
/* Parçaları tam olan video tek dosya gibi görünür: boyutu toplam, izi bütün parçaların izidir */
function birlestir(parcalar) {
  for (const [n, P] of [...parcalar].sort((a, b) => b[0] - a[0])) {
    const p = Array.from({ length: n }, (_, i) => P[i + 1]); if (!p.every(f => f && +f.size > 0)) continue;
    return { parca: p, size: p.reduce((t, f) => t + +f.size, 0), md5Checksum: crypto.createHash("md5").update(p.map(f => f.md5Checksum || f.id + f.modifiedTime).join()).digest("hex"), createdTime: p[0].createdTime, modifiedTime: p.map(f => f.modifiedTime).sort().at(-1) };
  }
  return null;
}
export const durum = { bagli: !!G?.anahtar, eposta: G?.eposta || null, hata: G?.hata || null, video: 0, tarama: null };
let liste = new Map(), son = 0, tarama = null;                          // ders kimliği -> { mp4, json }
export function tara(zorla) {
  if (!G?.anahtar) return Promise.resolve(liste);
  if (!zorla && Date.now() - son < 18e4) return Promise.resolve(liste);
  return tarama ??= (async () => {
    try {
      /* Klasör kimliği verilmediyse hizmet hesabıyla paylaşılan klasörler okunur; hesap zaten yalnız paylaşılanı görür */
      const kok = ayar.klasor ? [ayar.klasor] : ((await (await iste("/files?" + new URLSearchParams({ q: "sharedWithMe=true and mimeType='application/vnd.google-apps.folder' and trashed=false", pageSize: "50", fields: "files(id)" }))).json()).files || []).map(f => f.id);
      if (!kok.every(k => KIMLIK.test(k))) throw depo("DRIVE_KLASOR kimliği hatalı.");
      const L = new Map(), sira = kok.map(k => [k, 0]), gorulen = new Set(kok);
      while (sira.length) {                                              // klasör ve alt klasörleri (Backend, Database, Frontend, Mobile ...)
        const [klasor, derinlik] = sira.shift(); let p = "";
        do {
          const j = await (await iste("/files?" + new URLSearchParams({ q: `'${klasor}' in parents and trashed=false`, pageSize: "1000", fields: "nextPageToken,files(id,name,mimeType,size,md5Checksum,createdTime,modifiedTime)", ...(p ? { pageToken: p } : {}) }))).json();
          for (const f of j.files || []) {
            if (!KIMLIK.test(f.id)) continue;
            if (f.mimeType === "application/vnd.google-apps.folder") { if (derinlik < 3 && gorulen.size < 60 && !gorulen.has(f.id)) { gorulen.add(f.id); sira.push([f.id, derinlik + 1]); } continue; }
            const q = PARCA.exec(f.name); if (q) { const d = L.get(q[1]) || {}, P = ((d.parcalar ??= new Map()).get(+q[3]) || {}); if (!P[q[2]] || P[q[2]].modifiedTime < f.modifiedTime) P[q[2]] = f; d.parcalar.set(+q[3], P); L.set(q[1], d); continue; }
            const m = AD.exec(f.name); if (!m) continue; const d = L.get(m[1]) || {}; if (!d[m[2]] || d[m[2]].modifiedTime < f.modifiedTime) d[m[2]] = f; L.set(m[1], d);      // aynı addan iki tane varsa en yenisi kalır
          }
          p = j.nextPageToken || "";
        } while (p);
      }
      for (const [k, d] of L) { if (d.parcalar) d.mp4 = birlestir(d.parcalar) || d.mp4; if (!d.mp4 || !d.json) L.delete(k); }      // tam parçalı asıl video, tek dosyalık küçük kopyaya yeğlenir
      liste = L; durum.hata = L.size ? null : kok.length ? "Klasörde henüz ders yok." : "Site henüz bir klasör görmüyor. Drive klasörünü aşağıdaki adresle paylaş.";
    } catch (e) { durum.hata = e.kod === "depo" ? e.message : "Klasör okunamadı."; if (e.kod !== "depo") console.error("drive:", e); }
    son = Date.now(); durum.video = liste.size; durum.tarama = new Date().toISOString(); return liste;
  })().finally(() => { tarama = null; });
}
/* ---- ders içeriği: küçük JSON dosyaları bellekte tutulur ---- */
const icerik = new Map(), yazi = v => typeof v === "string", dizi = Array.isArray;
const gecerli = d => d && yazi(d.id) && dizi(d.ozet) && dizi(d.kod) && dizi(d.sorular) && dizi(d.kartlar) && dizi(d.bolum) && dizi(d.metin) && d.gorev && ["metin", "ipucu", "cozum", "olcut"].every(k => yazi(d.gorev[k])) && d.sorular.every(q => yazi(q.s) && dizi(q.sec) && q.sec.length === 4 && Number.isInteger(q.d));
export async function ders(id) {
  const f = (await tara()).get(id)?.json; if (!f) return null; const e = icerik.get(id), iz = f.md5Checksum || f.modifiedTime; if (e?.iz === iz) return e.d;
  if (+f.size > 1048576) throw depo("Ders dosyası çok büyük."); const d = await (await iste(`/files/${f.id}?alt=media`)).json().catch(() => null); if (!gecerli(d) || d.id !== id) throw depo("Bu dersin dosyası bozuk görünüyor.");
  icerik.set(id, { iz, d }); return d;
}
/* İstenen bayt aralığını parçalardan sırayla okur; bellekte yalnız akan kısım durur */
async function parcali(f, aralik, iptal) {
  const n = f.size, m = /^bytes=(\d*)-(\d*)$/.exec(aralik || ""), kismi = !!(m && (m[1] || m[2])); let a = 0, z = n - 1;
  if (kismi) { a = m[1] ? +m[1] : Math.max(0, n - +m[2]); if (m[1] && m[2]) z = Math.min(z, +m[2]); if (a > z) return new Response(null, { status: 416, headers: { "content-range": `bytes */${n}` } }); }
  const isler = []; let bas = 0; for (const p of f.parca) { const s = +p.size, x = Math.max(a - bas, 0), y = Math.min(z - bas, s - 1); if (x <= y) isler.push([p, x, y]); bas += s; }
  const ac = async ([p, x, y]) => { const r = await iste(`/files/${p.id}?alt=media`, { range: `bytes=${x}-${y}` }, iptal); if (r.status === 206 || r.status === 200 && !x && y === +p.size - 1) return r.body.getReader(); await r.body?.cancel(); throw depo("Video parçası okunamadı."); };
  let o = await ac(isler.shift());
  const govde = new ReadableStream({ async pull(c) { for (;;) { const { done, value } = await o.read(); if (!done) return c.enqueue(value); if (!isler.length) return c.close(); o = await ac(isler.shift()); } }, cancel(e) { return o.cancel(e); } });
  return new Response(govde, { status: kismi ? 206 : 200, headers: { "content-length": String(z - a + 1), ...(kismi ? { "content-range": `bytes ${a}-${z}/${n}` } : {}) } });
}
export async function video(id, aralik, iptal) { const f = (await tara()).get(id)?.mp4; if (!f) throw depo("Video bulunamadı.", 404); if (f.parca) return { f, r: await parcali(f, aralik, iptal) }; return { f, r: await iste(`/files/${f.id}?alt=media`, aralik ? { range: aralik } : {}, iptal) }; }
