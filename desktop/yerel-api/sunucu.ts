/**
 * Künye Masaüstü yerel API'si (PROTOTİP, ADR-0005).
 *
 * Tehdit modeli ve savunmalar:
 *  - Kullanıcının tarayıcısındaki yabancı bir web sayfası 127.0.0.1'e istek atar (CSRF, veri
 *    sızdırma): yalnız izinli origin'lere CORS yanıtı; her veri isteği eşleştirmeyle alınmış,
 *    origin'e bağlı jeton ister; gövde yalnız application/json (basit form isteği reddedilir).
 *  - DNS yeniden bağlama (saldırgan alan adı 127.0.0.1'e çözülür, istek "aynı origin" olur):
 *    Host başlığı yalnız 127.0.0.1:<port> ya da localhost:<port> olabilir.
 *  - Ağdaki başka makine: sunucu yalnız 127.0.0.1'e bağlanır.
 *  - Aynı makinedeki başka kullanıcı ya da sahte sunucu (port gaspı): jeton olmadan veri yok;
 *    eşleştirme yanıtındaki kanıt (HMAC) eklentinin gerçek masaüstü uygulamasıyla konuştuğunu
 *    doğrular.
 *  - Eşleştirme kodunu deneme yoluyla bulma: kod 2 dakika geçerli, 5 yanlış denemede iptal.
 *  - Jeton sızıntısının etkisi: jeton kapsamlıdır (okuma/yazma/eşitleme, kayıt türleri), masaüstü
 *    arayüzünden geri alınır; masaüstünde yalnız SHA-256 özeti saklanır.
 *
 * Electron ana sürecinde ya da Node'da çalışır. Tauri'de bu katman Rust'ta yeniden yazılmalıdır
 * (ADR-0002, yeniden kullanım ölçütü).
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Kind } from "../veri/esitleme.js";
import type { FinishRequest, Hub, StartRequest } from "../veri/uzak-esitleme.js";

export const API_PREFIX = "/kunye/v1";
export type Scope = "kutuphane:oku" | "kutuphane:yaz" | "esitleme" | "katalog:oku" | "connector";
export const ALL_SCOPES: Scope[] = ["kutuphane:oku", "kutuphane:yaz", "esitleme", "katalog:oku", "connector"];

/** Tarayıcı eklentisi origin'i: Chrome/Edge (32 harf a–p) ya da Firefox (UUID). Web sayfası bunu taşıyamaz. */
export const EXTENSION_ORIGIN = /^(chrome-extension:\/\/[a-p]{32}|moz-extension:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** Künye Connector köprüsü (E3.07): aday denetimi ve onaylanmış kaydın yazımı masaüstünde. */
export interface ConnectorBridge {
  check(candidate: unknown): Promise<unknown>;
  save(body: unknown): Promise<unknown>;
}

export interface Client {
  id: string;
  name: string;
  origin: string;
  scopes: Scope[];
  /** Bu istemcinin görebileceği kayıt türleri (veri kapsamı). */
  kinds: Kind[];
  tokenHash: string;
  created: string;
  lastSeen?: string;
}

export interface ApiOptions {
  /** Eşleştirmeye izin verilen origin'ler (eklentinin yayın adresleri). Joker yok. */
  allowedOrigins: string[];
  /** Eşitleme merkezi; yalnız Connector köprüsü açıkken verilmeyebilir (eşitleme yolları 404). */
  hub?: Hub;
  /** Tarayıcı eklentisi origin'lerine eşleştirme izni (yalnız "connector" kapsamıyla). */
  extensionOrigins?: boolean;
  connector?: ConnectorBridge;
  search?: (q: string, limit: number) => unknown[];
  /** Kalıcı istemci kaydı (masaüstü veri tabanında). */
  clients?: Map<string, Client>;
  /** Masaüstü arayüzünde kullanıcıya gösterilen kodun üretimi; deneme için verilir. */
  codeSource?: () => string;
  now?: () => number;
  maxBody?: number;
  /**
   * Her isteğin yanıtı gönderildikten sonra çağrılır (reddedilenler ve ön denetimler dahil).
   * KI-066 denemesinde masaüstü penceresi isteğin makineye ulaşıp ulaşmadığını gösterir.
   */
  onRequest?: (r: RequestRecord) => void;
}

export interface RequestRecord {
  at: number;
  method: string;
  path: string;
  origin?: string;
  host?: string;
  /** Chromium'un yerel ağ erişimi ön denetimi başlığı geldi mi. */
  privateNetwork: boolean;
  status: number;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const randomCode = () => Array.from(randomBytes(8), (b) => CODE_CHARS[b % 32]).join("");

export class LocalApi {
  readonly clients: Map<string, Client>;
  private server?: Server;
  private port = 0;
  private pairing: { code: string; until: number; tries: number } | null = null;
  private readonly now: () => number;
  /** Her aşamanın denetim kaydı (kullanıcıya "kim bağlandı" diye gösterilir). */
  readonly log: { at: number; event: string; origin?: string; client?: string }[] = [];

  constructor(private opts: ApiOptions) {
    this.clients = opts.clients ?? new Map();
    this.now = opts.now ?? Date.now;
    for (const o of opts.allowedOrigins) if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(o) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o)) throw new Error(`Geçersiz origin: ${o}`);
  }

  /** 127.0.0.1'de dinler. port 0: işletim sistemi seçer. */
  async listen(port = 0): Promise<number> {
    this.server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(port, "127.0.0.1", () => resolve());
    });
    this.port = (this.server.address() as AddressInfo).port;
    return this.port;
  }
  close(): Promise<void> { return new Promise((r) => (this.server ? this.server.close(() => r()) : r())); }

  /** Masaüstü arayüzü "Word'ü bağla" dediğinde: kullanıcıya gösterilecek kod. */
  beginPairing(): string {
    const code = (this.opts.codeSource ?? randomCode)();
    this.pairing = { code, until: this.now() + 120_000, tries: 0 };
    this.log.push({ at: this.now(), event: "eşleştirme başladı" });
    return code;
  }

  revoke(clientId: string) {
    this.clients.delete(clientId);
    this.log.push({ at: this.now(), event: "istemci kaldırıldı", client: clientId });
  }

  // ---------------------------------------------------------------- istek işleme

  private originOk(origin: string | undefined): origin is string {
    return !!origin && (this.opts.allowedOrigins.includes(origin) || (!!this.opts.extensionOrigins && EXTENSION_ORIGIN.test(origin)));
  }

  private hostOk(host: string | undefined): boolean {
    return host === `127.0.0.1:${this.port}` || host === `localhost:${this.port}`;
  }

  private cors(res: ServerResponse, origin: string | undefined) {
    res.setHeader("Vary", "Origin");
    if (this.originOk(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST");
      res.setHeader("Access-Control-Max-Age", "600");
    }
  }

  private send(res: ServerResponse, status: number, body: unknown) {
    const text = JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(text);
  }

  private async body(req: IncomingMessage): Promise<unknown> {
    const max = this.opts.maxBody ?? 32 * 1024 * 1024;
    const chunks: Buffer[] = [];
    let n = 0;
    for await (const c of req) {
      n += (c as Buffer).length;
      if (n > max) throw Object.assign(new Error("gövde çok büyük"), { status: 413 });
      chunks.push(c as Buffer);
    }
    return n ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  }

  private authorize(req: IncomingMessage, origin: string | undefined, scope: Scope): Client | null {
    const auth = req.headers.authorization ?? "";
    const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(auth);
    if (!m) return null;
    const h = sha256(m[1]!);
    for (const c of this.clients.values()) {
      const a = Buffer.from(c.tokenHash, "hex"), b = Buffer.from(h, "hex");
      if (a.length === b.length && timingSafeEqual(a, b)) {
        // Jeton yalnız eşleştirildiği origin'den geçerli; tarayıcı dışı (origin'siz) kullanım yok.
        if (origin !== c.origin) return null;
        if (!c.scopes.includes(scope)) return null;
        c.lastSeen = new Date(this.now()).toISOString();
        return c;
      }
    }
    return null;
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const origin = req.headers.origin;
    if (this.opts.onRequest) {
      const at = this.now();
      res.once("finish", () => this.opts.onRequest!({
        at, method: req.method ?? "", path: (req.url ?? "").split("?")[0]!, origin, host: req.headers.host,
        privateNetwork: req.headers["access-control-request-private-network"] === "true", status: res.statusCode,
      }));
    }
    try {
      if (!this.hostOk(req.headers.host)) return this.send(res, 421, { hata: "Host kabul edilmedi" });
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${this.port}`);
      if (!url.pathname.startsWith(API_PREFIX + "/")) return this.send(res, 404, { hata: "yok" });
      const path = url.pathname.slice(API_PREFIX.length);
      this.cors(res, origin);

      if (req.method === "OPTIONS") {
        if (!this.originOk(origin)) return this.send(res, 403, { hata: "origin izinli değil" });
        // Chromium'un yerel ağ erişimi ön denetimi (Private Network Access / Local Network Access).
        if (req.headers["access-control-request-private-network"] === "true") res.setHeader("Access-Control-Allow-Private-Network", "true");
        res.writeHead(204);
        return res.end();
      }
      // Tarayıcıdan gelen her istek izinli origin'den olmalı.
      if (!this.originOk(origin)) {
        this.log.push({ at: this.now(), event: "reddedildi: origin", origin });
        return this.send(res, 403, { hata: "origin izinli değil" });
      }
      if (req.method === "POST" && !/^application\/json\b/.test(req.headers["content-type"] ?? "")) return this.send(res, 415, { hata: "yalnız application/json" });

      // POST da kabul edilir: Chromium, 127.0.0.1 izni olan eklentinin GET isteğine Origin
      // eklemez; Connector bu yüzden keşfi POST ile yapar (origin denetimi gevşetilmez).
      if ((req.method === "GET" || req.method === "POST") && path === "/merhaba") {
        return this.send(res, 200, { uygulama: "Künye Masaüstü", protokol: 1, hub: this.opts.hub?.store.replicaId ?? null, connector: !!this.opts.connector, eslesmeAcik: !!this.pairing && this.pairing.until > this.now() });
      }

      if (req.method === "POST" && path === "/eslesme") {
        const b = (await this.body(req)) as { kod?: string; istemciAdi?: string; nonce?: string; kapsam?: Scope[]; turler?: Kind[] };
        const p = this.pairing;
        if (!p || p.until < this.now()) return this.send(res, 409, { hata: "Masaüstünde eşleştirme başlatılmadı ya da süresi doldu" });
        if (typeof b.kod !== "string" || typeof b.nonce !== "string" || !/^[A-Za-z0-9_-]{16,}$/.test(b.nonce)) return this.send(res, 400, { hata: "eksik alan" });
        const ok = b.kod.length === p.code.length && timingSafeEqual(Buffer.from(b.kod.toUpperCase()), Buffer.from(p.code));
        if (!ok) {
          if (++p.tries >= 5) this.pairing = null;
          this.log.push({ at: this.now(), event: "eşleştirme: yanlış kod", origin });
          return this.send(res, 403, { hata: "kod yanlış", kalanDeneme: this.pairing ? 5 - p.tries : 0 });
        }
        this.pairing = null; // tek kullanımlık
        const token = randomBytes(32).toString("base64url");
        // Tarayıcı eklentisi yalnız "connector" kapsamı alır; kütüphaneyi okuyamaz, eşitleyemez.
        const extension = !this.opts.allowedOrigins.includes(origin);
        const scopes = extension ? (["connector"] as Scope[]) : (b.kapsam ?? ["kutuphane:oku", "esitleme"]).filter((s): s is Scope => ALL_SCOPES.includes(s) && s !== "connector");
        const client: Client = {
          id: randomBytes(8).toString("hex"), name: String(b.istemciAdi ?? "Word").slice(0, 80), origin, scopes,
          kinds: extension ? [] : (b.turler ?? ["item", "collection", "search"]), tokenHash: sha256(token), created: new Date(this.now()).toISOString(),
        };
        this.clients.set(client.id, client);
        this.log.push({ at: this.now(), event: "eşleştirildi", origin, client: client.id });
        // Kanıt: sunucu kodu biliyor (sahte sunucu bilemez). Eklenti kendi nonce'uyla doğrular.
        const kanit = createHmac("sha256", p.code).update(b.nonce + "|" + token).digest("base64url");
        return this.send(res, 200, { token, kanit, istemci: client.id, kapsam: scopes, turler: client.kinds });
      }

      if (req.method === "GET" && path === "/kutuphane/ara") {
        const c = this.authorize(req, origin, "kutuphane:oku");
        if (!c) return this.send(res, 401, { hata: "yetkisiz" });
        const q = url.searchParams.get("q") ?? "";
        return this.send(res, 200, { sonuc: this.opts.search ? this.opts.search(q, Math.min(100, Number(url.searchParams.get("limit") ?? 20))) : [] });
      }

      if (req.method === "POST" && (path === "/connector/denetle" || path === "/connector/kaydet")) {
        const c = this.authorize(req, origin, "connector");
        if (!c || !this.opts.connector) return this.send(res, 401, { hata: "yetkisiz" });
        const b = await this.body(req);
        return this.send(res, 200, path === "/connector/denetle" ? await this.opts.connector.check(b) : await this.opts.connector.save(b));
      }

      if (req.method === "POST" && path.startsWith("/esitleme/") && this.opts.hub) {
        const c = this.authorize(req, origin, "esitleme");
        if (!c) return this.send(res, 401, { hata: "yetkisiz" });
        const b = (await this.body(req)) as Record<string, unknown>;
        // İstemci yalnız kendi kopya kimliğiyle eşitler ve yalnız izinli türleri görür.
        const replicaId = `istemci-${c.id}`;
        const inScope = (e: { kind: Kind }) => c.kinds.includes(e.kind);
        if (path === "/esitleme/baslat") {
          const r = b as unknown as StartRequest;
          return this.send(res, 200, this.opts.hub!.start({ protocol: r.protocol, seq: Number(r.seq), replicaId, changes: (r.changes ?? []).filter(inScope) }, c.kinds));
        }
        if (path === "/esitleme/tamamla") {
          const r = b as unknown as FinishRequest;
          const out = this.opts.hub!.finish({ replicaId, records: (r.records ?? []).filter(inScope), keyOwners: (r.keyOwners ?? []).filter(inScope) });
          return this.send(res, 200, { ...out, toClient: out.toClient.filter(inScope) });
        }
        if (path === "/esitleme/onay") {
          this.opts.hub!.ack(String(b.session ?? ""), Array.isArray(b.skipped) ? (b.skipped as string[]) : []);
          return this.send(res, 200, { tamam: true });
        }
      }
      return this.send(res, 404, { hata: "yok" });
    } catch (err) {
      const status = (err as { status?: number }).status ?? (err instanceof SyntaxError ? 400 : 500);
      return this.send(res, status, { hata: status === 500 ? "iç hata" : (err as Error).message });
    }
  }
}
