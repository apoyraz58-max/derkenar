import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { compareVersions, verifyDownload, verifyManifest } from "../../desktop/app/src/ana/guncelleme.js";

const bytes = new TextEncoder().encode("yapay kurulum dosyası");
const sha = createHash("sha512").update(bytes).digest("base64");
const pkg = { url: "https://ornek.invalid/Kunye-0.1.1.exe", sha512: sha, size: bytes.length };

describe("masaüstü güncelleme denetimi", () => {
  it("sürümleri sırasıyla karşılaştırır", () => {
    expect(compareVersions("0.1.0", "0.1.1")).toBe(-1);
    expect(compareVersions("0.2.0", "0.1.9")).toBe(1);
    expect(compareVersions("0.2.0-rc.1", "0.2.0")).toBe(-1);
    expect(compareVersions("0.2.0-rc.2", "0.2.0-rc.10")).toBe(-1);
    expect(compareVersions("v1.0.0", "1.0.0")).toBe(0);
  });

  it("bildirimde yalnız https, özetli ve boyutlu paketleri kabul eder", () => {
    const m = verifyManifest({
      version: "0.1.1", notes: "n",
      files: {
        "win32-x64": pkg,
        "darwin-arm64": { ...pkg, url: "http://ornek.invalid/a.zip" },
        "linux-x64": { ...pkg, sha512: "kısa" },
        "win32-ia32": pkg,
        "../x": pkg,
      },
    });
    expect(Object.keys(m.files)).toEqual(["win32-x64"]);
    expect(() => verifyManifest({ version: "yeni", files: {} })).toThrow(/sürüm/);
    expect(() => verifyManifest(null)).toThrow();
  });

  it("indirilen dosya özet ya da boyut tutmazsa reddedilir", () => {
    expect(() => verifyDownload(bytes, pkg)).not.toThrow();
    const bozuk = bytes.slice();
    bozuk[0] = (bozuk[0] ?? 0) ^ 1;
    expect(() => verifyDownload(bozuk, pkg)).toThrow(/doğrulanamadı/);
    expect(() => verifyDownload(bytes, { ...pkg, size: pkg.size + 1 })).toThrow(/doğrulanamadı/);
  });
});

it("masaüstü beta bildirimi kurulu 0.1.0 ve 0.1.1 için doğrulanabilir bir Windows paketi sunar", () => {
  const raw = JSON.parse(readFileSync(new URL("../../desktop/app/surum.json", import.meta.url), "utf8"));
  const manifest = verifyManifest(raw);
  expect(manifest).toEqual(raw);
  expect(compareVersions(manifest.version, "0.1.0")).toBe(1);
  expect(compareVersions(manifest.version, "0.1.1")).toBe(1);
  const app = JSON.parse(readFileSync(new URL("../../desktop/app/package.json", import.meta.url), "utf8"));
  expect(manifest.version).toBe(app.version);
  expect(manifest.notes).toContain("imzasız beta");
  const file = manifest.files["win32-x64"]!;
  expect(file.url).toBe(`https://github.com/apoyraz58-max/derkenar/releases/download/masaustu-v${manifest.version}-beta/Kunye-Masaustu-${manifest.version}-Windows-x64-kurulum.exe`);
  expect(Buffer.from(file.sha512, "base64")).toHaveLength(64);
  expect(Number.isSafeInteger(file.size)).toBe(true);
});
