/**
 * Sayfada, yalnız kullanıcı eklenti düğmesine bastığında çalışır (activeTab + scripting).
 * Sayfa metni okunmaz: yalnız künye üstverisi (citation_*, DC, PRISM, Open Graph etiketleri,
 * JSON-LD, COinS) alınır. Kendi başına çalışmalıdır (dışarıdan değişken kullanamaz).
 */
export function collectSnapshot() {
  const KEEP = /^(citation_|dc\.|dcterms\.|prism\.|books?:|og:)/i;
  const metas: { name?: string; property?: string; content: string }[] = [];
  for (const m of Array.from(document.querySelectorAll("meta[content]"))) {
    const name = m.getAttribute("name") ?? undefined;
    const property = m.getAttribute("property") ?? undefined;
    const key = name ?? property ?? "";
    if (!KEEP.test(key) || /^citation_reference$/i.test(key)) continue;
    metas.push({ ...(name ? { name } : {}), ...(property ? { property } : {}), content: (m.getAttribute("content") ?? "").slice(0, 4000) });
    if (metas.length >= 500) break;
  }
  const jsonld = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0, 20).map((s) => (s.textContent ?? "").slice(0, 200_000));
  const coins = Array.from(document.querySelectorAll("span.Z3988[title]")).slice(0, 100).map((s) => s.getAttribute("title") ?? "");
  return { url: location.href, title: document.title.slice(0, 500), metas, jsonld, coins, ...(document.documentElement.lang ? { lang: document.documentElement.lang } : {}) };
}
