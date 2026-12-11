import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type Lookup, downloadPdf, isPrivateAddress, publicTarget } from "../../desktop/kutuphane/guvenli-indirme.js";

const pub: Lookup = async () => [{ address: "93.184.216.34" }];
const dest = () => join(mkdtempSync(join(tmpdir(), "kunye-pdf-")), "x.pdf");
const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");

/** Yalnız verilen adresleri yanıtlayan sahte fetch; her çağrıyı kaydeder. */
function fakeFetch(routes: Record<string, () => Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (input: URL | RequestInfo, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    const r = routes[url];
    return r ? r() : new Response("yok", { status: 404 });
  }) as typeof fetch;
  return { f, calls };
}

describe("güvenli PDF indirme", () => {
  it.each(["10.0.0.1", "127.0.0.1", "192.168.1.1", "172.20.0.5", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:192.168.0.1"])("özel adres: %s", (ip) => expect(isPrivateAddress(ip)).toBe(true));
  it.each(["93.184.216.34", "8.8.8.8", "2606:4700::1111"])("genel adres: %s", (ip) => expect(isPrivateAddress(ip)).toBe(false));

  it("yerel ağ, kullanıcı bilgisi ve başka şema reddedilir", async () => {
    await expect(publicTarget("http://192.168.1.1/a.pdf", pub)).rejects.toThrow(/Yerel ağ/);
    await expect(publicTarget("http://yazici.local/a.pdf", pub)).rejects.toThrow(/Yerel ağ/);
    await expect(publicTarget("https://ornek.org/a.pdf", async () => [{ address: "10.1.2.3" }])).rejects.toThrow(/Yerel ağ/);
    await expect(publicTarget("https://u:p@ornek.org/a.pdf", pub)).rejects.toThrow(/kullanıcı/);
    await expect(publicTarget("file:///etc/passwd", pub)).rejects.toThrow(/web adresi/);
  });

  it("PDF indirilir; çerez/oturum gönderilmez", async () => {
    const { f, calls } = fakeFetch({ "https://dergi.ornek.org/a.pdf": () => new Response(pdfBytes, { headers: { "content-type": "application/pdf" } }) });
    const d = dest();
    const r = await downloadPdf("https://dergi.ornek.org/a.pdf", d, { fetchFn: f, lookup: pub });
    expect(r.size).toBe(pdfBytes.length);
    expect(readFileSync(d).equals(pdfBytes)).toBe(true);
    expect(calls[0]!.init).toMatchObject({ credentials: "omit", redirect: "manual" });
  });

  it("PDF olmayan yanıt (giriş sayfası) diske yazılmaz", async () => {
    const { f } = fakeFetch({ "https://dergi.ornek.org/a.pdf": () => new Response("<html>Giriş yapın</html>", { headers: { "content-type": "text/html" } }) });
    const d = dest();
    await expect(downloadPdf("https://dergi.ornek.org/a.pdf", d, { fetchFn: f, lookup: pub })).rejects.toThrow(/PDF değil/);
    expect(existsSync(d)).toBe(false);
  });

  it("yerel ağa yönlendirme izlenmez", async () => {
    const { f, calls } = fakeFetch({ "https://dergi.ornek.org/a.pdf": () => new Response(null, { status: 302, headers: { location: "http://192.168.0.1/admin" } }) });
    await expect(downloadPdf("https://dergi.ornek.org/a.pdf", dest(), { fetchFn: f, lookup: pub })).rejects.toThrow(/Yerel ağ/);
    expect(calls).toHaveLength(1);
  });

  it("boyut sınırı aşılırsa yazılmaz", async () => {
    const big = Buffer.concat([pdfBytes, Buffer.alloc(5000)]);
    const { f } = fakeFetch({ "https://dergi.ornek.org/a.pdf": () => new Response(big) });
    const d = dest();
    await expect(downloadPdf("https://dergi.ornek.org/a.pdf", d, { fetchFn: f, lookup: pub, maxBytes: 1000 })).rejects.toThrow(/büyük/);
    expect(existsSync(d)).toBe(false);
  });
});
