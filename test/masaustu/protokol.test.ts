import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { attachmentFile, handler, parseRange } from "../../desktop/app/src/ana/protokol.js";

describe("kunye:// protokolü", () => {
  it("Range başlığı çözülür", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
    expect(parseRange("bytes=100-", 100)).toBe("invalid");
    expect(parseRange("bytes=5-1", 100)).toBe("invalid");
    expect(parseRange("items=0-1", 100)).toBe("invalid");
  });

  it("ek yolu ekler klasöründen çıkamaz", () => {
    const d = mkdtempSync(join(tmpdir(), "kunye-protokol-"));
    mkdirSync(join(d, "EK000001"));
    writeFileSync(join(d, "EK000001", "kitap.pdf"), "%PDF");
    expect(attachmentFile(d, "EK000001")).toBe(join(d, "EK000001", "kitap.pdf"));
    for (const bad of ["..", "../x", "EK000001/../..", "a b", "", "YOK00001"]) expect(attachmentFile(d, bad)).toBeNull();
  });

  it("dosyalar ve ekler parça parça sunulur; izinsiz yol 404", async () => {
    const root = mkdtempSync(join(tmpdir(), "kunye-protokol-"));
    const dist = join(root, "dist"), ekler = join(root, "ekler");
    mkdirSync(join(dist, "veri"), { recursive: true });
    mkdirSync(join(ekler, "EK000001"), { recursive: true });
    writeFileSync(join(dist, "index.html"), "<!doctype html>");
    writeFileSync(join(dist, "veri", "dia.json"), "{}");
    const bytes = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));
    writeFileSync(join(ekler, "EK000001", "kitap.pdf"), bytes);
    const h = handler(dist, ekler);
    const get = (url: string, headers: Record<string, string> = {}, method = "GET") => h(new Request(url, { headers, method }));

    const page = await get("kunye://app/index.html");
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toMatch(/text\/html/);
    expect((await get("kunye://app/veri/dia.json")).status).toBe(404);
    expect((await get("kunye://app/../ekler/EK000001/kitap.pdf")).status).toBe(404);
    expect((await get("kunye://baska/index.html")).status).toBe(404);
    expect((await get("kunye://app/index.html", {}, "POST")).status).toBe(405);

    const part = await get("kunye://app/ek/EK000001", { Range: "bytes=100-199" });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 100-199/1000");
    const body = Buffer.from(await part.arrayBuffer());
    expect(body.length).toBe(100);
    expect(body.equals(bytes.subarray(100, 200))).toBe(true);
    const head = await get("kunye://app/ek/EK000001", {}, "HEAD");
    expect(head.headers.get("content-length")).toBe("1000");
    expect(head.headers.get("accept-ranges")).toBe("bytes");
    expect((await get("kunye://app/ek/EK000001", { Range: "bytes=5000-" })).status).toBe(416);
    expect((await get("kunye://app/ek/..%2F..%2Fdist")).status).toBe(404);
  });
});
