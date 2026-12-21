import { describe, expect, it } from "vitest";
import { crossrefWorkToItem, externalQueryOk, itemKeys, k10plusHits, k10plusQuery, matchesQuery, searchExternal } from "../src/core/haricarama.js";
import { emptyItem } from "../src/core/zotero.js";

// Yapay kayıtlar: gerçek bir yayına ait değildir.
const CROSSREF = {
  message: {
    items: [
      {
        DOI: "10.1234/ORNEK.1",
        type: "journal-article",
        title: ["Ornek <i>Usul</i> Meselesi"],
        author: [{ family: "YILMAZ", given: "AHMET" }],
        "container-title": ["Deneme İlahiyat Dergisi"],
        issued: { "date-parts": [[2020, 3]] },
        volume: "12",
        issue: "2",
        page: "45-67",
        ISSN: ["1234-5678"],
      },
      // Sorgu sözcüğü geçmiyor: süzgeçte atılır.
      { DOI: "10.1234/alakasiz", type: "journal-article", title: ["Başka Bir Konu"], author: [{ family: "Kaya", given: "Ali" }], issued: { "date-parts": [[2019]] } },
      // Desteklenmeyen tür.
      { DOI: "10.1234/veri", type: "dataset", title: ["Ornek usul verisi"] },
      {
        DOI: "10.1234/kitap",
        type: "edited-book",
        title: ["Ornek Usul Yazıları"],
        author: [{ family: "A", given: "B" }],
        editor: [{ family: "Demir", given: "Ayşe" }],
        publisher: "Deneme Yayınları",
        "publisher-location": "İstanbul",
        issued: { "date-parts": [[2018]] },
        ISBN: ["978-0-00-000000-2"],
      },
    ],
  },
};

const MARC = `<?xml version="1.0"?>
<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/"><records>
<record><recordData><record xmlns="http://www.loc.gov/MARC21/slim">
<leader>00000nam a2200000 c 4500</leader>
<controlfield tag="001">111111111</controlfield>
<datafield tag="020" ind1=" " ind2=" "><subfield code="a">9780000000019</subfield></datafield>
<datafield tag="100" ind1="1" ind2=" "><subfield code="a">Öztürk, Mehmet</subfield></datafield>
<datafield tag="245" ind1="1" ind2="0"><subfield code="a">Ornek usul tarihi /</subfield></datafield>
<datafield tag="264" ind1=" " ind2="1"><subfield code="a">Ankara :</subfield><subfield code="b">Deneme Kitabevi,</subfield><subfield code="c">2015</subfield></datafield>
</record></recordData></record>
<record><recordData><record xmlns="http://www.loc.gov/MARC21/slim">
<leader>00000nam a2200000 c 4500</leader>
<controlfield tag="001">222222222</controlfield>
<datafield tag="245" ind1="1" ind2="0"><subfield code="a">Ornek usul tarihi</subfield><subfield code="b">ikinci cilt</subfield></datafield>
<datafield tag="264" ind1=" " ind2="1"><subfield code="a">Ankara :</subfield><subfield code="b">Deneme Kitabevi,</subfield><subfield code="c">2016</subfield></datafield>
</record></recordData></record>
</records></searchRetrieveResponse>`;

function fakeFetch(log: string[], over: Partial<Record<"crossref" | "k10plus", () => Response>> = {}) {
  return async (url: string) => {
    log.push(url);
    if (url.startsWith("https://api.crossref.org/")) return over.crossref?.() ?? new Response(JSON.stringify(CROSSREF), { status: 200 });
    if (url.startsWith("https://sru.k10plus.de/")) return over.k10plus?.() ?? new Response(MARC, { status: 200 });
    throw new Error(`beklenmeyen adres ${url}`);
  };
}

describe("haricî arama (W3.02)", () => {
  it("Crossref kaydını Künye kaydına çevirir", () => {
    const a = crossrefWorkToItem(CROSSREF.message.items[0]!)!;
    expect(a.itemType).toBe("journalArticle");
    expect(a.fields).toMatchObject({ title: "Ornek Usul Meselesi", publicationTitle: "Deneme İlahiyat Dergisi", date: "2020", volume: "12", issue: "2", pages: "45–67", DOI: "10.1234/ornek.1", ISSN: "1234-5678" });
    expect(a.creators).toEqual([{ creatorType: "author", lastName: "Yılmaz", firstName: "Ahmet" }]);
    expect(crossrefWorkToItem(CROSSREF.message.items[2]!)).toBeNull();
    const b = crossrefWorkToItem(CROSSREF.message.items[3]!)!;
    expect(b.itemType).toBe("book");
    expect(b.creators).toEqual([{ creatorType: "editor", lastName: "Demir", firstName: "Ayşe" }]);
    expect(b.fields).toMatchObject({ publisher: "Deneme Yayınları", place: "İstanbul", ISBN: "9780000000002" });
  });

  it("K10plus MARC yanıtındaki bütün kayıtları okur", () => {
    const hits = k10plusHits(MARC);
    expect(hits.map((h) => h.id)).toEqual(["111111111", "222222222"]);
    expect(hits[0]!.item.fields).toMatchObject({ title: "Ornek usul tarihi", place: "Ankara", publisher: "Deneme Kitabevi", date: "2015", ISBN: "9780000000019" });
    expect(hits[1]!.item.fields.title).toBe("Ornek usul tarihi: ikinci cilt");
  });

  it("CQL sorgusu: sözcük başlıkta ya da şahısta, yıl yayım yılında; işleç ve tırnak atılır", () => {
    expect(k10plusQuery('usûl "tarihi" and 2015')).toBe("(pica.tit=usûl or pica.per=usûl) and (pica.tit=tarihi or pica.per=tarihi) and pica.jah=2015");
  });

  it("sorgu süzgeci: bütün sözcükler (önek) ve yıl", () => {
    const it = emptyItem("book");
    it.fields.title = "Usûlü'l-fıkıh Tarihi";
    it.fields.date = "2015";
    it.creators = [{ creatorType: "author", lastName: "Öztürk", firstName: "Mehmet" }];
    expect(matchesQuery(it, "usul tarih ozturk")).toBe(true);
    expect(matchesQuery(it, "usul 2015")).toBe(true);
    expect(matchesQuery(it, "usul 2016")).toBe(false);
    expect(matchesQuery(it, "usul kelam")).toBe(false);
    expect(externalQueryOk("ab")).toBe(false);
    expect(externalQueryOk("usul tarihi")).toBe(true);
    expect(externalQueryOk("istihsan")).toBe(true);
  });

  it("iki kaynaktan arar, süzer, kütüphanede olanı ve tekrarı atar", async () => {
    const log: string[] = [];
    const known = new Set(itemKeys(k10plusHits(MARC)[1]!.item));
    const r = await searchExternal("ornek usul", known, { fetchFn: fakeFetch(log) });
    expect(log).toHaveLength(2);
    expect(log[0]).toContain("query.bibliographic=ornek%20usul");
    expect(log[1]).toContain(encodeURIComponent("(pica.tit=ornek or pica.per=ornek) and (pica.tit=usul or pica.per=usul)"));
    expect(r.hits.map((h) => `${h.source}:${h.id}`)).toEqual(["crossref:10.1234/ornek.1", "crossref:10.1234/kitap", "k10plus:111111111"]);
    expect(r.dropped).toBe(1);
    expect(r.failed).toEqual([]);
  });

  it("bir kaynağın hatası ötekini durdurmaz", async () => {
    const r = await searchExternal("ornek usul", new Set(), { fetchFn: fakeFetch([], { crossref: () => new Response("", { status: 503 }) }) });
    expect(r.failed).toEqual([{ source: "crossref", error: "HTTP 503" }]);
    expect(r.hits.map((h) => h.source)).toEqual(["k10plus", "k10plus"]);
  });

  it("yalnız seçilen kaynağa gider; zaman aşımı hata sayılır", async () => {
    const log: string[] = [];
    await searchExternal("ornek usul", new Set(), { fetchFn: fakeFetch(log), sources: ["k10plus"] });
    expect(log.every((u) => u.startsWith("https://sru.k10plus.de/"))).toBe(true);
    const slow = () => new Promise<Response>(() => {});
    const r = await searchExternal("ornek usul", new Set(), { fetchFn: slow, sources: ["crossref"], timeoutMs: 20 });
    expect(r.failed).toEqual([{ source: "crossref", error: "zaman aşımı" }]);
  });
});
