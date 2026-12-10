/**
 * API keys at rest (KI-041). Office add-ins have no system keychain, so a
 * key is sealed with AES-GCM under a non-extractable CryptoKey kept in the
 * add-in's own storage: it never appears as plain text in storage, backups,
 * restore points or exports, and page script cannot read the key material.
 * Limits (stated in docs/KNOWN-ISSUES.md): code running in the pane can
 * still use the key to decrypt, and someone with the profile's files on disk
 * may recover it. Old plain-text values are sealed on first read.
 */
import { getMeta, setMeta } from "./store.js";

interface Sealed {
  sealed: 1;
  iv: Uint8Array;
  data: ArrayBuffer;
}

const isSealed = (v: unknown): v is Sealed => typeof v === "object" && v !== null && (v as Sealed).sealed === 1;

async function masterKey(): Promise<CryptoKey | null> {
  if (!globalThis.crypto?.subtle) return null;
  let k = await getMeta<CryptoKey>("secretKey");
  if (!k) {
    k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await setMeta("secretKey", k);
  }
  return k;
}

/** Stores a secret under `name` ("" removes it). */
export async function setSecret(name: string, value: string): Promise<void> {
  if (!value) return setMeta(`secret.${name}`, undefined);
  const k = await masterKey();
  if (!k) throw new Error("Bu Office sürümü anahtarı şifreli saklayamıyor (Web Crypto yok); anahtar kaydedilmedi.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(value));
  await setMeta(`secret.${name}`, { sealed: 1, iv, data } satisfies Sealed);
}

/**
 * The secret, or "" when there is none. `legacy` reads an old plain-text
 * value (and moves it into sealed storage, removing the plain copy).
 */
export async function getSecret(name: string, legacy?: { read: () => Promise<string | undefined>; clear: () => Promise<void> }): Promise<string> {
  const v = await getMeta<unknown>(`secret.${name}`);
  if (isSealed(v)) {
    const k = await masterKey();
    if (!k) return "";
    try {
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: v.iv }, k, v.data));
    } catch {
      return "";
    }
  }
  const old = legacy ? await legacy.read() : undefined;
  if (old) {
    await setSecret(name, old);
    await legacy!.clear();
    return old;
  }
  return "";
}
