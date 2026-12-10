/**
 * KI-066 (GEÇİCİ, yalnız deneme kanalı): Word'ün web görünümünden Künye Masaüstü'nün yerel
 * API'sine ulaşılabiliyor mu? Kullanıcı masaüstü deneme uygulamasını açar, burada "Bağlantıyı
 * dene"ye basar, masaüstünün gösterdiği kodu yazar ve çıkan raporu gönderir
 * (docs/KI-066-DENEME.md). Kütüphaneye dokunmaz; deneme bitince bu modül kaldırılır.
 */
import { bulunan, type DenemeSonucu, eslestirVeDene, rapor, yerelAgIzni, yokla } from "../../../desktop/prototip/yerel-api/tani.js";
import { IS_TEST } from "../channel.js";
import { $, copyText } from "./core.js";

let son: DenemeSonucu | null = null;
const csp: string[] = [];

async function ortam(): Promise<DenemeSonucu["ortam"]> {
  let office: DenemeSonucu["ortam"]["office"];
  try {
    const d = Office.context?.diagnostics;
    if (d) office = { host: String(d.host), platform: String(d.platform), version: d.version };
  } catch {
    /* Office yok (tarayıcıda açılmış) */
  }
  return { origin: location.origin, guvenliBaglam: window.isSecureContext, tarayici: navigator.userAgent, office, yerelAgIzni: await yerelAgIzni(), zaman: new Date().toISOString() };
}

function goster(): void {
  if (!son) return;
  const box = $<HTMLTextAreaElement>("desk-report");
  box.value = rapor(son);
  box.hidden = false;
  $("desk-copy").hidden = false;
  $("desk-pair").hidden = !bulunan(son.yoklamalar);
}

async function dene(): Promise<void> {
  const btn = $<HTMLButtonElement>("desk-probe");
  btn.disabled = true;
  csp.length = 0;
  try {
    const yoklamalar = await yokla(fetch.bind(window), { cspBlocked: (u) => csp.some((b) => u.startsWith(b)) });
    son = { ortam: await ortam(), yoklamalar, cspIhlalleri: [...csp] };
    goster();
  } finally {
    btn.disabled = false;
  }
}

async function eslestir(e: Event): Promise<void> {
  e.preventDefault();
  if (!son) return;
  const base = bulunan(son.yoklamalar);
  const kod = $<HTMLInputElement>("desk-code").value;
  if (!base || !kod.trim()) return;
  const btn = $<HTMLButtonElement>("desk-pair-go");
  btn.disabled = true;
  try {
    son = { ...son, ...(await eslestirVeDene(fetch.bind(window), base, kod)) };
    goster();
  } finally {
    btn.disabled = false;
  }
}

export function wireDesktopTest(): void {
  if (!IS_TEST) return;
  $("desk-test").hidden = false;
  document.addEventListener("securitypolicyviolation", (ev) => {
    if (/^http:\/\/(127\.0\.0\.1|localhost):/.test(ev.blockedURI)) csp.push(ev.blockedURI.replace(/^(http:\/\/[^/]+).*$/, "$1"));
  });
  $("desk-probe").onclick = () => void dene();
  $("desk-pair").onsubmit = (e) => void eslestir(e);
  $("desk-copy").onclick = () => void copyText($<HTMLTextAreaElement>("desk-report").value);
}
