/**
 * Künye Connector köprüsü (E3.07, ADR-0005): tarayıcı eklentisinin masaüstüne kaydettiği yol.
 * Varsayılan kapalıdır; kullanıcı ayardan açar. Yalnız 127.0.0.1'de, eşleştirilmiş eklentiye
 * ve yalnız "connector" kapsamıyla açılır: eklenti kütüphaneyi okuyamaz, yalnız aday denetletir
 * ve onaylanmış künyeyi kaydeder. PDF indirme kullanıcı isteğiyle ve burada (ana süreçte) yapılır.
 */
import { app } from "electron";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { downloadPdf } from "../../../kutuphane/guvenli-indirme.js";
import { PORTS } from "../../../yerel-api/istemci.js";
import { type Client, LocalApi } from "../../../yerel-api/sunucu.js";

export interface WorkerLike {
  call<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
}

export interface BridgeStatus {
  enabled: boolean;
  port: number | null;
  clients: { id: string; name: string; created: string; lastSeen?: string }[];
}

interface SaveBody {
  item?: unknown;
  collection?: unknown;
  pdfUrl?: unknown;
}

export class ConnectorHost {
  private api: LocalApi | null = null;
  private port: number | null = null;
  private clients = new Map<string, Client>();

  constructor(private worker: WorkerLike, private onChange: () => void = () => undefined) {}

  async apply(enabled: boolean): Promise<BridgeStatus> {
    if (enabled && !this.api) await this.start();
    if (!enabled && this.api) await this.stop();
    return this.status();
  }

  private async start(): Promise<void> {
    const saved = await this.worker.call<Client[]>("connectorClients").catch(() => []);
    this.clients = new Map(saved.map((c) => [c.id, c]));
    const api = new LocalApi({
      allowedOrigins: [],
      extensionOrigins: true,
      clients: this.clients,
      connector: {
        check: (c) => this.worker.call("connectorCheck", c),
        save: (b) => this.save(b as SaveBody),
      },
      onRequest: (r) => {
        if (r.path.endsWith("/eslesme") && r.status === 200) void this.persist();
      },
    });
    for (const p of PORTS) {
      try {
        this.port = await api.listen(p);
        this.api = api;
        return;
      } catch {
        // Port doluysa sıradakini dene.
      }
    }
    throw new Error(`Connector köprüsü açılamadı: ${PORTS.join(", ")} portları dolu.`);
  }

  private async stop(): Promise<void> {
    await this.api?.close();
    this.api = null;
    this.port = null;
  }

  private async persist(): Promise<void> {
    await this.worker.call("setConnectorClients", [...this.clients.values()]);
    this.onChange();
  }

  private async save(b: SaveBody): Promise<unknown> {
    const r = await this.worker.call<{ key: string; created: boolean; title: string }>("connectorSave", b.item, typeof b.collection === "string" ? b.collection : null);
    if (typeof b.pdfUrl !== "string" || !b.pdfUrl) {
      this.onChange();
      return r;
    }
    // PDF yalnız kullanıcı "PDF'yi de kaydet" dediyse gelir; kayıt PDF olmadan da kalır.
    const tmp = join(app.getPath("temp"), `kunye-connector-${Date.now()}.pdf`);
    try {
      await downloadPdf(b.pdfUrl, tmp);
      await this.worker.call("addFile", r.key, tmp);
      this.onChange();
      return { ...r, pdf: "kaydedildi" };
    } catch (e) {
      this.onChange();
      return { ...r, pdf: "kaydedilmedi", pdfHata: (e as Error).message };
    } finally {
      rmSync(tmp, { force: true });
    }
  }

  pair(): string {
    if (!this.api) throw new Error("Önce Connector bağlantısını açın.");
    return this.api.beginPairing();
  }

  async revoke(id: string): Promise<BridgeStatus> {
    this.api?.revoke(id);
    this.clients.delete(id);
    await this.persist();
    return this.status();
  }

  status(): BridgeStatus {
    return { enabled: !!this.api, port: this.port, clients: [...this.clients.values()].map((c) => ({ id: c.id, name: c.name, created: c.created, ...(c.lastSeen ? { lastSeen: c.lastSeen } : {}) })) };
  }

  close(): Promise<void> {
    return this.stop();
  }
}
