/**
 * KI-066 bağlantı denemesi: Word eklentisinden Künye Masaüstü'nün yerel API'sine ulaşılabiliyor mu?
 * (docs/KI-066-DENEME.md). Yalnız `fetch` ve WebCrypto kullanır; eklentinin deneme kanalı ve
 * testler aynı kodu çalıştırır. Kullanıcı verisi okumaz ve göndermez: masaüstüne giden tek şey
 * eşleştirme kodu, istemci adı ve sabit bir arama sözcüğüdür.
 *
 * Tarayıcı bir isteğin neden başarısız olduğunu sayfaya söylemez: bağlantı reddi, CORS, karma
 * içerik ve yerel ağ erişimi engelinin hepsi aynı TypeError'dur. Bu yüzden rapor masaüstü
 * penceresindeki istek kaydıyla birlikte okunur: istek masaüstüne ulaştıysa engel yanıttan
 * sonradır (CORS), ulaşmadıysa Word'ün web görünümü isteği hiç göndermemiştir.
 */
import { LocalClient, type Pairing, PORTS } from "./istemci.js";

export const RAPOR_SURUMU = 1;
export const HOSTS = ["127.0.0.1", "localhost"] as const;
const PREFIX = "/kunye/v1";
/** Masaüstü deneme uygulamasının yapay kayıtlarında geçen sözcük. */
export const DENEME_SORGUSU = "deneme";

export interface Ortam {
  origin: string;
  guvenliBaglam: boolean;
  tarayici: string;
  office?: { host?: string; platform?: string; version?: string };
  /**
   * Chromium'un yerel ağ erişimi izni (genel bir sayfadan 127.0.0.1'e istek bu izin olmadan hiç
   * gönderilmez; Chromium 153'te doğrulandı). Ad → durum; tarayıcı adı tanımıyorsa "yok".
   */
  yerelAgIzni?: Record<string, string>;
  zaman: string;
}

export type Durum = "yanit" | "baska-uygulama" | "ag-hatasi" | "zaman-asimi" | "csp" | `http-${number}`;

export interface Yoklama {
  host: string;
  port: number;
  durum: Durum;
  ms: number;
  ayrinti?: string;
  hub?: string;
  eslesmeAcik?: boolean;
}

export interface Adim {
  durum: "tamam" | "hata";
  ms: number;
  ayrinti: string;
}

export interface DenemeSonucu {
  ortam: Ortam;
  yoklamalar: Yoklama[];
  /** CSP'nin engellediği adresler (securitypolicyviolation olayından). */
  cspIhlalleri: string[];
  eslesme?: Adim;
  arama?: Adim;
  yetkisiz?: Adim;
  esitleme?: Adim;
}

/** Chromium'un yerel ağ izni adları (sürüme göre değişti). */
export const IZIN_ADLARI = ["local-network-access", "loopback-network", "local-network"] as const;

export async function yerelAgIzni(): Promise<Record<string, string> | undefined> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return undefined;
  const out: Record<string, string> = {};
  for (const name of IZIN_ADLARI) {
    try {
      out[name] = (await navigator.permissions.query({ name } as unknown as PermissionDescriptor)).state;
    } catch {
      out[name] = "yok";
    }
  }
  return out;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const round = (n: number) => Math.round(n);

function hataTuru(err: unknown, cspBlocked: (url: string) => boolean, url: string): { durum: Durum; ayrinti: string } {
  const e = err as { name?: string; message?: string };
  if (e?.name === "AbortError") return { durum: "zaman-asimi", ayrinti: "yanıt gelmedi" };
  if (cspBlocked(url)) return { durum: "csp", ayrinti: "eklentinin güvenlik politikası engelledi" };
  return { durum: "ag-hatasi", ayrinti: `${e?.name ?? "Hata"}: ${e?.message ?? String(err)}` };
}

/**
 * Her host ve portta `/merhaba` dener. Hepsini paralel ve kısa zaman aşımıyla yapar; masaüstü
 * kapalıyken de birkaç saniyede biter.
 */
export async function yokla(f: typeof fetch, opts: { hosts?: readonly string[]; ports?: readonly number[]; timeoutMs?: number; cspBlocked?: (url: string) => boolean } = {}): Promise<Yoklama[]> {
  const hosts = opts.hosts ?? HOSTS;
  const ports = opts.ports ?? PORTS;
  const timeout = opts.timeoutMs ?? 2000;
  const cspBlocked = opts.cspBlocked ?? (() => false);
  const tasks = hosts.flatMap((host) => ports.map(async (port): Promise<Yoklama> => {
    const url = `http://${host}:${port}${PREFIX}/merhaba`;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    const t = now();
    try {
      const r = await f(url, { signal: ctl.signal, cache: "no-store" });
      const ms = round(now() - t);
      if (!r.ok) return { host, port, durum: `http-${r.status}`, ms, ayrinti: await r.text().then((s) => s.slice(0, 200), () => "") };
      const j = (await r.json()) as { uygulama?: string; hub?: string; eslesmeAcik?: boolean };
      if (j.uygulama !== "Künye Masaüstü" || !j.hub) return { host, port, durum: "baska-uygulama", ms };
      return { host, port, durum: "yanit", ms, hub: j.hub, eslesmeAcik: !!j.eslesmeAcik };
    } catch (err) {
      // Hata sınıflandırması, CSP olayının gelmesi için bir an bekler.
      await new Promise((r) => setTimeout(r, 30));
      return { host, port, ms: round(now() - t), ...hataTuru(err, cspBlocked, url) };
    } finally {
      clearTimeout(timer);
    }
  }));
  return Promise.all(tasks);
}

/** Yanıt veren ilk adres (önce 127.0.0.1). */
export function bulunan(y: readonly Yoklama[]): string | undefined {
  const ok = y.find((x) => x.durum === "yanit" && x.host === "127.0.0.1") ?? y.find((x) => x.durum === "yanit");
  return ok ? `http://${ok.host}:${ok.port}${PREFIX}` : undefined;
}

async function adim(fn: () => Promise<string>): Promise<Adim> {
  const t = now();
  try {
    const ayrinti = await fn();
    return { durum: "tamam", ms: round(now() - t), ayrinti };
  } catch (err) {
    return { durum: "hata", ms: round(now() - t), ayrinti: (err as Error)?.message ?? String(err) };
  }
}

/**
 * Eşleştirme ve sonrası: kanıtlı eşleştirme, jetonla arama (ön denetimli istek), yanlış jetonun
 * reddi ve eşitleme başlangıcı. Eşleştirme başarısızsa geri kalanı denenmez.
 */
export async function eslestirVeDene(f: typeof fetch, base: string, kod: string, istemciAdi = "Word (KI-066 denemesi)"): Promise<Pick<DenemeSonucu, "eslesme" | "arama" | "yetkisiz" | "esitleme">> {
  const client = new LocalClient(f, 5000);
  let pairing: Pairing | undefined;
  const eslesme = await adim(async () => {
    pairing = await client.pair(base, kod.trim(), istemciAdi);
    return `kanıt doğrulandı; kapsam ${pairing.scopes.join(", ")}`;
  });
  if (!pairing) return { eslesme };
  const p = pairing;
  const arama = await adim(async () => `"${DENEME_SORGUSU}" için ${(await client.search(p, DENEME_SORGUSU)).length} kayıt`);
  const yetkisiz = await adim(async () => {
    const r = await f(`${base}/kutuphane/ara?q=x`, { headers: { Authorization: `Bearer ${"A".repeat(43)}` } });
    if (r.status !== 401) throw new Error(`yanlış jeton ${r.status} aldı (401 beklenirdi)`);
    return "yanlış jeton reddedildi (401)";
  });
  // Boş bir uçla tam tur: başlat → tamamla → onay. Masaüstünün yapay kayıtları gelir.
  const esitleme = await adim(async () => {
    const t = client.transport(p);
    const s = await t.start({ protocol: 1, seq: 0, replicaId: "", changes: [] });
    const done = await t.finish({ replicaId: "", records: [], keyOwners: [] });
    await t.ack(done.session, []);
    return `tam tur: ${s.need.length} kayıt istendi, ${done.toClient.length} kayıt geldi, ${done.conflicts.length} çakışma`;
  });
  return { eslesme, arama, yetkisiz, esitleme };
}

const SIMGE: Record<string, string> = { yanit: "YANIT", "baska-uygulama": "BAŞKA UYGULAMA", "ag-hatasi": "AĞ HATASI", "zaman-asimi": "ZAMAN AŞIMI", csp: "CSP" };

/** Kullanıcının kopyalayıp göndereceği düz metin rapor. */
export function rapor(s: DenemeSonucu): string {
  const o = s.ortam;
  const lines = [
    `Künye KI-066 bağlantı denemesi (rapor ${RAPOR_SURUMU})`,
    `Zaman: ${o.zaman}`,
    `Office: ${o.office ? `${o.office.host ?? "?"} / ${o.office.platform ?? "?"} / ${o.office.version ?? "?"}` : "yok"}`,
    `Eklenti adresi: ${o.origin}; güvenli bağlam: ${o.guvenliBaglam ? "evet" : "hayır"}`,
    `Web görünümü: ${o.tarayici}`,
    `Yerel ağ izni: ${o.yerelAgIzni ? Object.entries(o.yerelAgIzni).map(([k, v]) => `${k}=${v}`).join(", ") : "sorgulanamadı"}`,
    "",
    "Yoklama (/merhaba):",
    ...s.yoklamalar.map((y) => `  ${y.host}:${y.port}  ${SIMGE[y.durum] ?? y.durum.toUpperCase()}  ${y.ms} ms${y.eslesmeAcik ? "  (eşleştirme açık)" : ""}${y.ayrinti ? `  ${y.ayrinti}` : ""}`),
  ];
  if (s.cspIhlalleri.length) lines.push("", `CSP ihlalleri: ${[...new Set(s.cspIhlalleri)].join(", ")}`);
  const step = (name: string, a?: Adim) => a && lines.push(`${name}: ${a.durum === "tamam" ? "TAMAM" : "HATA"} (${a.ms} ms) ${a.ayrinti}`);
  if (s.eslesme) lines.push("");
  step("Eşleştirme", s.eslesme);
  step("Arama", s.arama);
  step("Yanlış jeton", s.yetkisiz);
  step("Eşitleme", s.esitleme);
  lines.push("", `Sonuç: ${sonuc(s)}`);
  return lines.join("\n");
}

/** Tek satır özet. */
export function sonuc(s: DenemeSonucu): string {
  const any = s.yoklamalar.some((y) => y.durum === "yanit");
  if (!any) {
    if (s.yoklamalar.some((y) => y.durum === "csp")) return "ULAŞILAMADI: eklentinin güvenlik politikası engelledi (deneme kanalı değil mi?)";
    const izin = s.ortam.yerelAgIzni ? Object.values(s.ortam.yerelAgIzni) : [];
    if (izin.includes("denied")) return "ULAŞILAMADI: web görünümü yerel ağ iznini reddediyor (masaüstü kaydında istek olmamalı)";
    return "ULAŞILAMADI: masaüstü penceresinin istek kaydına bakın (istek geldi mi?)";
  }
  if (!s.eslesme) return "ULAŞILDI: eşleştirme denenmedi";
  const steps = [s.eslesme, s.arama, s.yetkisiz, s.esitleme];
  if (steps.every((a) => a?.durum === "tamam")) return "BAŞARILI: ulaşıldı, eşleşildi, arama ve eşitleme çalıştı";
  return `KISMEN: ${s.eslesme.durum === "tamam" ? "eşleşildi ama bir adım başarısız" : "ulaşıldı ama eşleşilemedi"}`;
}
