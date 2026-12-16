/**
 * Künye ID: şahıs ve eser otoritesinin kalıcı kimlikleri (ADR-0006).
 *
 * Biçim: `<ön ek>-<12 Crockford base32 karakter><denetim karakteri>`, ör. `KP-6Y3K9QMD2HXA7`.
 * 60 bitlik gövde ya rastgele üretilir (kullanıcının yeni kaydı) ya da bir dış kaynaktaki
 * kalıcı adresten belirlenimci olarak türetilir (DİA maddesi): aynı DİA maddesi her bilgisayarda,
 * her katalog derlemesinde aynı Künye ID'yi verir, bir kayıt defterine gerek kalmaz.
 * Denetim karakteri Crockford'un mod 37 denetimidir: tek karakter hatası ve yer değiştirmelerin
 * çoğu yakalanır. Kimlik bir kez verildikten sonra değişmez; birleştirmede silinmez, hedefe
 * yönlendirilir (`sahis.ts`, `eser.ts`).
 */

/** Varlık türleri ve ön ekleri (IFLA LRM karşılıkları ADR-0006'da). */
export const ID_PREFIX = {
  sahis: "KP",
  eser: "KE",
  versiyon: "KV",
  baski: "KB",
  nusha: "KN",
  pasaj: "KS",
} as const;
export type EntityKind = keyof typeof ID_PREFIX;
const KIND_OF: Record<string, EntityKind> = Object.fromEntries(Object.entries(ID_PREFIX).map(([k, v]) => [v, k as EntityKind]));

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CHECK = ALPHABET + "*~$=U";

// Kalanı her basamakta alarak 60 biti Number'a sığdırmadan denetle.
function checkChar(body: string): string | null {
  let rest = 0;
  for (const ch of body) {
    const digit = ALPHABET.indexOf(ch);
    if (digit < 0) return null;
    rest = (rest * 32 + digit) % 37;
  }
  return CHECK[rest]!;
}

/** Eski biçimle aynı 60 bit: özette ilk, rastgele baytlarda son 60 bit. */
function fromBytes(kind: EntityKind, bytes: Uint8Array, offset: 0 | 4): string {
  let body = "";
  for (let bit: number = offset; bit < offset + 60; bit += 5) {
    const i = bit >>> 3;
    const pair = (bytes[i]! << 8) | (bytes[i + 1] ?? 0);
    body += ALPHABET[(pair >>> (11 - (bit & 7))) & 31];
  }
  return ID_PREFIX[kind] + "-" + body + checkChar(body);
}

/** Yeni, rastgele bir Künye ID (kullanıcının oluşturduğu kayıt). */
export function mintId(kind: EntityKind, random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(8);
  if (bytes.length !== 8) throw new Error("Kimlik için sekiz bayt gerekli.");
  return fromBytes(kind, bytes, 4);
}

/**
 * Dış kaynaktaki kalıcı bir adresten türetilen Künye ID. `source` ad alanıdır ("dia",
 * "wikidata"); `value` o kaynaktaki kalıcı kimliktir (DİA madde adresinin son parçası).
 */
export function deriveId(kind: EntityKind, source: string, value: string): string {
  const h = sha256(new TextEncoder().encode(`kunye-id/1|${kind}|${source}|${value}`));
  return fromBytes(kind, h, 0);
}

/**
 * Yazılmış bir Künye ID'yi okur: küçük harf, boşluk ve tire serbest; I/L → 1, O → 0
 * (Crockford). Denetim karakteri tutmazsa ya da ön ek bilinmiyorsa null.
 */
export function parseId(text: string): { id: string; kind: EntityKind } | null {
  const t = text.trim().toUpperCase().replace(/[\s-]/g, "");
  const m = /^(K[PEVBNS])([0-9A-Z]{12})([0-9A-Z*~$=]?)$/.exec(t);
  if (!m) return null;
  const kind = KIND_OF[m[1]!];
  if (!kind) return null;
  const body = m[2]!.replace(/[IL]/g, "1").replace(/O/g, "0");
  if (!m[3] || checkChar(body) !== m[3]) return null;
  return { id: `${m[1]}-${body}${m[3]}`, kind };
}

export const isId = (text: string, kind?: EntityKind): boolean => {
  const p = parseId(text);
  return !!p && p.id === text && (!kind || p.kind === kind);
};

// ---------------------------------------------------------------- dış kimlikler

export type ExternalScheme = "dia" | "wikidata" | "viaf" | "isni" | "orcid";
export interface ExternalId {
  scheme: ExternalScheme;
  value: string;
}

/** ISO 7064 MOD 11-2 (ISNI ve ORCID'in son karakteri). */
function mod11_2(digits: string): string {
  let total = 0;
  for (const d of digits) total = (total + Number(d)) * 2;
  const r = (12 - (total % 11)) % 11;
  return r === 10 ? "X" : String(r);
}

/**
 * Dış kimliği okur ve olağan biçimine getirir; adres de kabul edilir. Geçersizse null:
 * ISNI ve ORCID denetim haneleri, Wikidata'da yalnız Q (şahıs/eser) kimlikleri.
 */
export function normalizeExternal(scheme: ExternalScheme, raw: string): string | null {
  const t = raw.trim();
  switch (scheme) {
    case "dia": {
      const m = /^(?:https?:\/\/(?:www\.)?islamansiklopedisi\.org\.tr\/)?([a-z0-9]+(?:-+[a-z0-9]+)*)\/?$/.exec(t);
      return m ? m[1]! : null;
    }
    case "wikidata": {
      const m = /^(?:https?:\/\/(?:www\.)?wikidata\.org\/(?:wiki|entity)\/)?(Q[1-9]\d{0,11})(?:[#?].*)?$/i.exec(t);
      return m ? m[1]!.toUpperCase() : null;
    }
    case "viaf": {
      const m = /^(?:https?:\/\/(?:www\.)?viaf\.org\/viaf\/)?([1-9]\d{0,21})\/?$/.exec(t);
      return m ? m[1]! : null;
    }
    case "isni":
    case "orcid": {
      const host = scheme === "isni" ? /^(?:https?:\/\/(?:www\.)?isni\.org\/isni\/)?/i : /^(?:https?:\/\/(?:www\.)?orcid\.org\/)?/i;
      const d = t.replace(host, "").replace(/[\s-]/g, "").toUpperCase();
      if (!/^\d{15}[\dX]$/.test(d) || mod11_2(d.slice(0, 15)) !== d[15]) return null;
      if (scheme === "orcid") return `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8, 12)}-${d.slice(12)}`;
      return d;
    }
  }
}

export function externalUrl(id: ExternalId): string {
  switch (id.scheme) {
    case "dia": return `https://islamansiklopedisi.org.tr/${id.value}`;
    case "wikidata": return `https://www.wikidata.org/wiki/${id.value}`;
    case "viaf": return `https://viaf.org/viaf/${id.value}`;
    case "isni": return `https://isni.org/isni/${id.value}`;
    case "orcid": return `https://orcid.org/${id.value}`;
  }
}

// ---------------------------------------------------------------- SHA-256 (eşzamanlı, bağımlılıksız)

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(data: Uint8Array): Uint8Array {
  const len = data.length;
  const total = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(total);
  buf.set(data);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor((len * 8) / 2 ** 32));
  view.setUint32(total - 4, (len * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15]!, b = W[i - 2]!;
      W[i] = (W[i - 16]! + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + W[i - 7]! + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H as unknown as number[] as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i]! + W[i]!) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0]! + a) >>> 0; H[1] = (H[1]! + b) >>> 0; H[2] = (H[2]! + c) >>> 0; H[3] = (H[3]! + d) >>> 0;
    H[4] = (H[4]! + e) >>> 0; H[5] = (H[5]! + f) >>> 0; H[6] = (H[6]! + g) >>> 0; H[7] = (H[7]! + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, H[i]!);
  return out;
}
