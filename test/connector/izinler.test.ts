// AC-E3.07-5: Connector'ın izinleri en azdır, arka planda çalışmaz ve masaüstü köprüsünden
// (127.0.0.1) başka hiçbir sunucuya istek atmaz. Manifest, kaynak ve derlenmiş paket denetlenir.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../connector");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")) as Record<string, unknown>;
const sources = readdirSync(join(root, "src"))
  .filter((f) => /\.(ts|html|css)$/.test(f) && !f.endsWith(".d.ts"))
  .map((f) => ({ f, text: readFileSync(join(root, "src", f), "utf8") }));

let bundle = "";
let out = "";
beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "connector-"));
  await build({ entryPoints: [join(root, "src/popup.ts")], outfile: join(out, "popup.js"), bundle: true, format: "esm", target: "chrome116", minify: true, legalComments: "none", logLevel: "silent" });
  bundle = readFileSync(join(out, "popup.js"), "utf8");
}, 60_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("Connector manifesti", () => {
  it("yalnız activeTab, scripting ve storage izinlerini ister", () => {
    expect(manifest.manifest_version).toBe(3);
    expect([...(manifest.permissions as string[])].sort()).toEqual(["activeTab", "scripting", "storage"]);
  });
  it("sabit site izni yok; isteğe bağlı tek izin 127.0.0.1", () => {
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.optional_permissions).toBeUndefined();
    expect(manifest.optional_host_permissions).toEqual(["http://127.0.0.1/*"]);
  });
  it("arka plan betiği, içerik betiği, dış bağlantı ve web'e açık kaynak yok", () => {
    for (const k of ["background", "content_scripts", "externally_connectable", "web_accessible_resources", "update_url"]) {
      expect(manifest[k], k).toBeUndefined();
    }
  });
  it("simgeler eklentinin logosundan, dosyaları depoda", () => {
    const icons = manifest.icons as Record<string, string>;
    expect(Object.keys(icons).sort()).toEqual(["128", "16", "32", "48"]);
    for (const f of Object.values(icons)) expect(readFileSync(join(root, f)).subarray(1, 4).toString()).toBe("PNG");
  });
  it("CSP yalnız eklentinin kendi betiklerine izin verir", () => {
    const csp = (manifest.content_security_policy as { extension_pages: string }).extension_pages;
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/unsafe-|https?:/);
  });
});

describe("Connector kaynağı ve paketi", () => {
  it("kaynakta 127.0.0.1 dışında adres yok", () => {
    for (const { f, text } of sources) {
      const hosts = [...text.matchAll(/\b(?:https?|wss?):\/\/([^/"'`\s:]+)/g)].map((m) => m[1]);
      expect(hosts.filter((h) => h !== "127.0.0.1"), f).toEqual([]);
    }
  });
  it("HTML dış betik ya da stil yüklemez", () => {
    const html = sources.find((s) => s.f === "popup.html")!.text;
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) expect(m[1]).not.toMatch(/^(?:https?:)?\/\//);
  });
  it("derlenmiş pakette tek istek noktası var ve yalnız 127.0.0.1'e gider", () => {
    expect(bundle.length).toBeGreaterThan(1000);
    expect(bundle.match(/\bfetch\(/g)?.length).toBe(1);
    for (const k of ["XMLHttpRequest", "WebSocket", "sendBeacon", "EventSource", "importScripts", "eval(", "new Function"]) {
      expect(bundle.includes(k), k).toBe(false);
    }
    const hosts = new Set([...bundle.matchAll(/\b(?:https?|wss?):\/\/([a-zA-Z0-9.-]+)/g)].map((m) => m[1]));
    expect([...hosts]).toEqual(["127.0.0.1"]);
  });
  it("sayfayı yalnız kullanıcı simgeye bastığında, etkin sekmede okur", () => {
    const popup = sources.find((s) => s.f === "popup.ts")!.text;
    expect(popup).toContain("chrome.scripting.executeScript");
    expect(popup).toMatch(/tabs\.query\(\{ active: true, currentWindow: true \}\)/);
    expect(sources.some((s) => /chrome\.(tabs\.onUpdated|webNavigation|webRequest|runtime\.onInstalled)/.test(s.text))).toBe(false);
  });
});
