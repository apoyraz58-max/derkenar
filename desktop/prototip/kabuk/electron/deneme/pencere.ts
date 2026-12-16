/** KI-066 deneme penceresi: port, izinli origin, eşleştirme kodu ve gelen istekler. */
interface Istek { at: number; method: string; path: string; origin?: string; host?: string; privateNetwork: boolean; status: number }
interface Olay { at: number; event: string; origin?: string; client?: string }
interface Durum { port: number; hata: string; origins: string[]; surum: string; istekler: Istek[]; olaylar: Olay[] }
interface Kopru { durum(): Promise<Durum>; kod(): Promise<{ kod: string; gecerlilikMs: number }>; kopyala(t: string): Promise<void> }
const k = (window as unknown as { kunyeDeneme: Kopru }).kunyeDeneme;
const $ = (id: string) => document.getElementById(id)!;
const saat = (t: number) => new Date(t).toLocaleTimeString("tr-TR");

let kodBitis = 0;
let son: Durum | null = null;

function satir(i: Istek): string {
  return `${saat(i.at)}  ${i.method.padEnd(7)} ${i.path.padEnd(28)} ${i.status}  origin: ${i.origin ?? "(yok)"}${i.privateNetwork ? "  [yerel ağ ön denetimi]" : ""}`;
}

function metin(d: Durum): string {
  return [
    `Künye Masaüstü deneme uygulaması (Electron ${d.surum})`,
    `Adres: ${d.port ? `http://127.0.0.1:${d.port}` : `AÇILAMADI: ${d.hata}`}`,
    `İzinli origin: ${d.origins.join(", ")}`,
    `Gelen istek: ${d.istekler.length}`,
    ...d.istekler.map(satir),
    "",
    "Olaylar:",
    ...d.olaylar.map((o) => `${saat(o.at)}  ${o.event}${o.origin ? `  ${o.origin}` : ""}`),
  ].join("\n");
}

async function yenile(): Promise<void> {
  const d = await k.durum();
  son = d;
  $("adres").textContent = d.port ? `http://127.0.0.1:${d.port}` : `açılamadı: ${d.hata}`;
  $("adres").className = d.port ? "iyi" : "kotu";
  $("origin").textContent = d.origins.join(", ");
  $("sayi").textContent = String(d.istekler.length);
  $("istekler").textContent = d.istekler.length ? d.istekler.slice().reverse().map(satir).join("\n") : "Henüz istek gelmedi. Word'de \"Bağlantıyı dene\"ye basın.";
  $("olaylar").textContent = d.olaylar.slice().reverse().map((o) => `${saat(o.at)}  ${o.event}${o.origin ? `  ${o.origin}` : ""}`).join("\n");
  const kalan = Math.max(0, Math.ceil((kodBitis - Date.now()) / 1000));
  $("sure").textContent = kodBitis ? (kalan ? `${kalan} sn geçerli, tek kullanımlık` : "süresi doldu") : "";
}

$("kod-uret").addEventListener("click", async () => {
  const r = await k.kod();
  $("kod").textContent = r.kod;
  kodBitis = Date.now() + r.gecerlilikMs;
  await yenile();
});
$("kopyala").addEventListener("click", async () => {
  if (son) await k.kopyala(metin(son));
  $("kopyala").textContent = "Kopyalandı";
  setTimeout(() => ($("kopyala").textContent = "Kaydı kopyala"), 1500);
});
void yenile();
setInterval(() => void yenile(), 500);
