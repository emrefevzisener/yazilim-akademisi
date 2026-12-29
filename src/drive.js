/* Google Drive klasörü sitenin video deposudur. Klasöre konan a2-1.mp4 ve a2-1.json birlikte görününce ders kendiliğinden yayına girer.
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
const AD = /^(a\d{1,2}-\d{1,2})\.(mp4|json)$/, KIMLIK = /^[\w-]{10,100}$/;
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
            const m = AD.exec(f.name); if (!m) continue; const d = L.get(m[1]) || {}; if (!d[m[2]] || d[m[2]].modifiedTime < f.modifiedTime) d[m[2]] = f; L.set(m[1], d);      // aynı addan iki tane varsa en yenisi kalır
          }
          p = j.nextPageToken || "";
        } while (p);
      }
      for (const [k, d] of L) if (!d.mp4 || !d.json) L.delete(k);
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
export async function video(id, aralik, iptal) { const f = (await tara()).get(id)?.mp4; if (!f) throw depo("Video bulunamadı.", 404); return { f, r: await iste(`/files/${f.id}?alt=media`, aralik ? { range: aralik } : {}, iptal) }; }
