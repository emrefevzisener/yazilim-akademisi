/* Veritabanı bağlantısı ve tablolar. Videolar burada durmaz; yalnız üyelik ve ilerleme kayıtları. */
import pg from "pg";
import { ayar } from "./ayar.js";
export const havuz = new pg.Pool({ connectionString: ayar.db, max: 6, statement_timeout: 15000, idleTimeoutMillis: 30000 });
havuz.on("error", e => console.error("veritabanı:", e.message));
export const s = (t, p) => havuz.query(t, p);                          // değerler her zaman parametreyle gider: SQL injection'a kapalı
export const bir = async (t, p) => (await havuz.query(t, p)).rows[0];
export const hepsi = async (t, p) => (await havuz.query(t, p)).rows;
export async function islem(fn) { const c = await havuz.connect(); try { await c.query("BEGIN"); const r = await fn(c); await c.query("COMMIT"); return r; } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); } }
export const kur = () => s(`
CREATE TABLE IF NOT EXISTS uye(
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),            -- tek üye: ikinci satır eklenemez
  eposta text NOT NULL, sifre text NOT NULL,
  totp text, totp_acik boolean NOT NULL DEFAULT false, totp_son bigint NOT NULL DEFAULT 0,
  olustu timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS oturum(
  hash text PRIMARY KEY, csrf text NOT NULL, bekliyor boolean NOT NULL DEFAULT false, deneme int NOT NULL DEFAULT 0,
  ip text, cihaz text, acildi timestamptz NOT NULL DEFAULT now(), goruldu timestamptz NOT NULL DEFAULT now(), biter timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS jeton(hash text PRIMARY KEY, biter timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS yanlis(anahtar text PRIMARY KEY, n int NOT NULL, son timestamptz NOT NULL DEFAULT now(), kilit timestamptz);
CREATE TABLE IF NOT EXISTS olay(id bigserial PRIMARY KEY, zaman timestamptz NOT NULL DEFAULT now(), tur text NOT NULL, ip text, bilgi text);
CREATE SEQUENCE IF NOT EXISTS kayit_sira;
CREATE TABLE IF NOT EXISTS kayit(
  kol text NOT NULL, id text NOT NULL, veri jsonb NOT NULL, t bigint NOT NULL, sira bigint NOT NULL DEFAULT nextval('kayit_sira'),
  PRIMARY KEY(kol, id));
CREATE INDEX IF NOT EXISTS kayit_sira_ix ON kayit(sira);`);
export const olay = (tur, ip, bilgi = "") => s("INSERT INTO olay(tur,ip,bilgi) VALUES($1,$2,$3)", [tur, ip || null, String(bilgi).slice(0, 200)]).catch(e => console.error("olay:", e.message));
export const temizle = () => Promise.all([s("DELETE FROM oturum WHERE biter<now()"), s("DELETE FROM jeton WHERE biter<now()"), s("DELETE FROM yanlis WHERE son<now()-interval '2 days'"), s("DELETE FROM olay WHERE zaman<now()-interval '1 year'")]);
