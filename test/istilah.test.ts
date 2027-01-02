// Künye Istılah (W3.05): yapay DİA maddeleriyle; kullanıcı verisi yok.
import { describe, expect, it } from "vitest";
import type { DiaEntry } from "../src/core/builtin.js";
import { articlesOf, buildCorpus, buildIndex, commonWords, definedWith, definitionPrefix, disciplinesOf, everywhere, isTermEntry, replacements, searchTerms, spellingKey, termFindings, termFixes, termFromDia, termUsage, type DocTerms } from "../src/core/istilah.js";

const e = (n: number, t: string, d: string, extra: Partial<DiaEntry> = {}): DiaEntry => ({ n, t, a: [], d, v: "1", pg: "1-2", y: "2000", ...extra });
const entries: DiaEntry[] = [
  e(1, "Usûl-i Fıkıh", "Fıkhın kaynaklarını ve bunlardan hüküm çıkarma yöntemlerini inceleyen bilim dalı."),
  e(2, "Usul", "Miras hukukunda üst soy hısımları ifade eden fıkıh terimi."),
  e(3, "İstihsan", "Kıyasın gerektirdiği hükümden daha güçlü bir delil sebebiyle vazgeçme anlamında fıkıh usulü terimi."),
  e(4, "Kelâm", "İslâm dininin ana ilkelerini konu edinen ilim."),
  e(5, "Kelâm", "Allah’a nisbet edilen sübûtî sıfatlardan biri."),
  e(6, "Bid‘at", "Şer‘î bir delile dayanmayan inanç ve davranışlar hakkında kullanılan bir terim.", { al: ["İbtidâ‘"] }),
  e(7, "Âlem", "Allah’ın dışındaki varlıkların bütünü anlamında kelâm ve felsefe terimi."),
  e(8, "Alem", "Bayrak, sancak."),
  e(9, "Kelâmî-yi Rûmî", "(ö. 1660) Münşî ve şair."),
  e(10, "Kıyas (Fıkıh)", "Bilinenden hareketle bilinmeyene ulaşmayı ifade eden mantık, fıkıh ve dil bilimi terimi."),
  e(11, "Bidâyetü’l-Müctehid", "İbn Rüşd’ün fıkıh terimlerine dair eseri."),
  e(12, "Hads", "Bir düşünce konusunun doğrudan doğruya, kasıt ve ihtiyar olmaksızın birdenbire kavranması, aklî sezgi."),
  e(13, "Fıkıh", "İslâm ibadet ve hukuk ilmi."),
  e(14, "Âmil", "Kelimenin sonunu etkileyen unsur anlamında nahiv terimi."),
  e(15, "Fârâbî", "Ebû Nasr Muhammed el-Fârâbî (ö. 339/950) İslâm felsefesini sistemleştiren filozof; mantık ve felsefe terimlerini işleyen eserleri vardır."),
];
const index = buildIndex(entries);

describe("sözlük DİA'dan", () => {
  it("yalnız DİA'nın terim/ilim dediği maddeler; kişi ve eser değil", () => {
    expect(entries.filter(isTermEntry).map((x) => x.n)).toEqual([1, 2, 3, 4, 6, 7, 10, 12, 13, 14]);
    // İkinci ölçüt: tanımı bir ilmin kavramını tarif eden madde; vefat tarihli kişi maddesi değil.
    expect(termFromDia(entries[11]!).basis).toBe("tanim");
    expect(termFromDia(entries[3]!).basis).toBe("terim");
  });

  it("disiplin tanımdan ve başlıktan; fıkıh usulü terimi usûldür", () => {
    expect(termFromDia(entries[2]!).disciplines).toEqual(["usûl"]);
    expect(termFromDia(entries[0]!).disciplines).toContain("usûl");
    expect(termFromDia(entries[6]!).disciplines).toEqual(["kelâm", "felsefe"]);
    expect(disciplinesOf("Optik ilmi.")).toEqual([]);
  });

  it("kaynak ve kimlik DİA maddesinden; Arapça ve İngilizce uydurulmaz", () => {
    const t = termFromDia(entries[9]!);
    expect(t).toMatchObject({ id: 10, title: "Kıyas", qualifier: "Fıkıh", source: { volume: "1", pages: "1-2", year: "2000" } });
    expect(Object.keys(t)).not.toContain("arabic");
    expect(termFromDia(entries[5]!).seeAlso).toEqual(["İbtidâ‘"]);
  });

  it("Arapça ve İngilizce adlar yalnız Wikidata'nın bu maddeye bağladığı öğeden", () => {
    const idx = buildIndex(entries, { 3: { q: "Q2502502", ar: "استحسان", en: "Istihsan" } });
    const [t] = searchTerms("istihsan", idx);
    expect(t!.names).toEqual({ q: "Q2502502", ar: "استحسان", en: "Istihsan" });
    expect(searchTerms("kelâm", idx)[0]!.names).toBeUndefined();
  });

  it("aynı başlıklı farklı kavramlar ayrı kalır", () => {
    const kelam = searchTerms("kelâm", index);
    expect(kelam.map((t) => t.id)).toEqual([4]); // sıfat maddesi terim değil; ilim maddesi tek
    expect(searchTerms("usul", index).map((t) => t.id).sort()).toEqual([1, 2]);
  });
});

describe("yazım tutarlılığı", () => {
  it("anahtar düzeltme ve ayın işaretini yok sayar, ı/i ayrımını korur", () => {
    expect(spellingKey("Usûl")).toBe(spellingKey("usul"));
    expect(spellingKey("Bid‘at")).toBe("bidat");
    expect(spellingKey("kıyas")).not.toBe(spellingKey("kiyas"));
  });

  it("ekli ve kesme işaretli kullanımlarda kök sayılır", () => {
    const u = termUsage("Kelâm’ın konusu, kelâmcıların ve kelamın görüşü. Usûlün ve usulün.", index);
    expect(Object.fromEntries(u.get("kelam")!)).toEqual({ "kelâm": 2, kelam: 1 });
    expect(Object.fromEntries(u.get("usul")!)).toEqual({ "usûl": 1, usul: 1 });
  });

  it("tek yazılış DİA'da varsa önerilir; DİA aynı anahtarı farklı yazıyorsa önerilmez", () => {
    const f = termFindings("istihsân ve istihsan; Kelâm ile kelam; usûl ve usul; âlem ve alem.", index);
    const by = Object.fromEntries(f.map((x) => [x.key, x]));
    expect(by.istihsan).toMatchObject({ kind: "karisik", suggest: "istihsan", homograph: false });
    expect(by.kelam).toMatchObject({ suggest: "kelâm", homograph: false });
    expect(by.usul!.homograph).toBe(true);
    expect(by.usul!.suggest).toBeUndefined();
    expect(by.alem).toMatchObject({ homograph: true, dia: ["alem", "âlem"] });
    expect(by.alem!.suggest).toBeUndefined();
  });

  it("tek yazılış kullanan belgede bulgu yok; belge sözlüğündeki tercihten sapma bildirilir; yok sayılan atlanır", () => {
    expect(termFindings("kelâm, kelâmın, kelâmcı", index)).toEqual([]);
    const f = termFindings("usul ve usulün", index, { prefer: { usul: "usûl" } });
    expect(f).toMatchObject([{ key: "usul", kind: "tercih-disi", suggest: "usûl" }]);
    expect(termFindings("usûl ve usul", index, { ignore: ["usul"] })).toEqual([]);
  });

  it("ses düşmesi: fıkhın, fıkhî aynı kök; ünsüzle başlayan ekte ve uzun ünlülü kökte düşme yok", () => {
    expect(Object.fromEntries(termUsage("Fıkhın, fıkhî ve fıkıh; fıkıhta.", index).get("fıkıh")!)).toEqual({ "fıkıh": 4 });
    expect(termFindings("fıkhın ve fıkıh", index)).toEqual([]);
    expect(index.dropped.get("fıkh")).toEqual({ key: "fıkıh", vowel: "ı" });
    expect(index.dropped.has("aml")).toBe(false); // Âmil: uzun ünlü
    // "hads" kendi terimi: düşmüş "hadis" sayılmaz.
    expect(termUsage("hadsi", index).has("hads")).toBe(true);
  });

  it("atıf ve kaynakçadaki yazılış sayılmaz", () => {
    const text = "Usûl-i fıkıhta istihsân. Atıf: İstihsan Risalesi.";
    expect(termFindings(text, index)).toHaveLength(1);
    expect(termFindings(text, index, {}, "İstihsan Risalesi.")).toEqual([]);
  });

  it("hepsini değiştir: kelime kelime, büyük harf korunur, ses düşmüş biçim alınmaz", () => {
    const r = replacements("Kelam ve kelamın; kelâm. Kelam’ın", index, "kelam", "kelâm");
    expect(r).toEqual([
      { from: "Kelam", to: "Kelâm", count: 1 },
      { from: "kelamın", to: "kelâmın", count: 1 },
      { from: "Kelam’ın", to: "Kelâm’ın", count: 1 },
    ]);
    expect(replacements("fıkhın", index, "fıkıh", "fıkıh")).toEqual([]);
  });

  it("sözlükte olmayan kelime ve uzun bileşik sayılmaz", () => {
    expect(termUsage("Kelâmîyatçılarımızdandır kelâmsız", index).get("kelam")).toEqual(new Map([["kelâm", 1]]));
    expect(termUsage("masa sandalye", index).size).toBe(0);
  });
});

describe("DİA yazımına uymayan kelimeler", () => {
  const e = (n: number, t: string, d: string): DiaEntry => ({ n, t, d }) as DiaEntry;
  const E = [
    e(1, "Kelâm", "İslâm inançlarını konu edinen ilim."), e(2, "İhtilâf", "Farklı görüş anlamında fıkıh terimi."),
    e(3, "Umûmü’l-Belvâ", "Kaçınılması güç durumları ifade eden fıkıh terimi."), e(4, "Âm", "Bütün fertleri içine alan lafız anlamında usul terimi."),
    e(5, "Nas", "Kitap ve Sünnet’in ifadeleri."), e(6, "Küllî", "Mantık terimi."), e(7, "Külliye", "Cami çevresindeki yapılar topluluğu."),
    e(8, "Resmî", "Resmî yazı türü anlamında terim. Resmî. Resmî."), e(9, "Dahîl", "Aruz terimi. Olaylar dahil."), e(10, "Sâlih", "İyi kimse anlamında terim."),
    e(11, "Sâlih b. Abdullah", "(ö. 200/815) Muhaddis."), e(12, "İslâmî", "İslâmî ilim terimi. İslâmî. İslâmî."), e(13, "Vahdet-i Vücûd", "Tasavvuf terimi."),
    e(14, "Ulûmü’l-Kur’ân", "Kur’an ilimleri anlamında terim."), e(15, "Usûl-i Hamse", "Mu‘tezile’nin beş ilkesi anlamında terim."),
  ];
  const idx = buildIndex(E);
  const corpus = buildCorpus(E, idx);
  const fix = (text: string, doc: DocTerms = {}, own = "") => termFixes(text, idx, corpus, doc, own).map((f) => `${f.from}→${f.to}${f.doubt ? `?${f.doubt}` : ""}${f.quoted ? `“${f.quoted}` : ""} ${f.count}`).sort();

  it("belgede baştan sona aynı yazılmış olsa da bulunur; ek ve büyük harf korunur", () => {
    expect(fix("Kelam ilmi, kelamın konusu, KELAM; ihtilaflı.")).toEqual(["Kelam→Kelâm 1", "KELAM→KELÂM 1", "ihtilaflı→ihtilâflı 1", "kelamın→kelâmın 1"].sort());
    expect(fix("kelâm, ihtilâf, Kelâm’ın")).toEqual([]);
  });

  it("başka bir kelimenin başı, DİA'nın da öyle yazdığı kelime ve ek olmayan kalıntı bildirilmez", () => {
    expect(fix("külliye, külliyesi, dahil, dahildir, kelamızgp")).toEqual([]);
  });

  it("emin olunamayan kelime işaretlenir: kişi adı, -i eki", () => {
    expect(fix("Salih geldi, salih kimse, resmi")).toEqual(["Salih→Sâlih?ad 1", "resmi→resmî?ek 1", "salih→sâlih 1"].sort());
    expect(fix("islami")).toEqual(["islami→islâmî 1"]);
  });

  it("tırnak içi sayılır, atıflardaki geçiş düşülür, belge tercihi ve yok sayma gözetilir", () => {
    expect(fix("kelam ve “eski kelam kitabı”")).toEqual(["kelam→kelâm“1 2"]);
    expect(fix("kelam kelam", {}, "kelam")).toEqual(["kelam→kelâm 1"]);
    expect(fix("kelâm", { prefer: { kelam: "kelam" } })).toEqual(["kelâm→kelam 1"]);
    expect(fix("kelam", { ignore: ["kelam"] })).toEqual([]);
  });

  it("tamlama bütün olarak tanınır; tek kelime tamlamayla karışmaz", () => {
    expect(fix("umumül belva; umumu'l-belvâda; Vahdeti Vücut")).toEqual(["Vahdeti Vücut→Vahdet-i Vücûd 1", "umumu'l-belvâda→umûmü’l-belvâda 1", "umumül belva→umûmü’l-belvâ 1"].sort());
    expect(fix("Ulumu'l-Kur'an, ulumul kuran")).toEqual(["Ulumu'l-Kur'an→Ulûmü’l-Kur’ân 1", "ulumul kuran→ulûmü’l-Kur’ân 1"].sort());
    expect(fix("umûmü’l-belvâ, Umûmü’l-Belvâ, umûmu ifade eder")).toEqual([]);
    expect([...idx.terms.keys()]).toContain("umum");
    expect([...idx.terms.keys()]).not.toContain("umumu");
  });

  it("şeddeli kısa terim yalın hâlde tek ünsüzle; ünlü ekte şedde yerindedir", () => {
    expect(fix("âmm lafız, nass, nasslar")).toEqual(["nasslar→naslar 1", "nass→nas 1", "âmm→âm 1"].sort());
    expect(fix("âmmı, nassın, nass-ı kat‘î, Amman, amma, hasta, âm")).toEqual([]);
    expect(fix("ammı")).toEqual(["ammı→âmmı?kelime 1"]);
    expect(fix("âm ve âmmı", { prefer: { am: "âmm" } })).toEqual(["âm→âmm 1"]);
    expect(termFindings("âm ve âmm", idx).map((f) => [f.key, f.used.length, f.suggest])).toEqual([["am", 2, "âm"]]);
  });
});

describe("ortasında hemze olan terimler", () => {
  const dia = [
    ...entries,
    e(40, "Te’vil", "Naslarda yer alan bir lafza muhtemel mânalardan birini yükleme anlamında terim."),
    e(41, "Te’vîlü’l-Hadîs", "Bir âlimin hadise dair eseri."),
    e(42, "Te’vîl-i Âyât", "Bir âlimin tefsire dair eseri."),
    e(43, "Re’y", "Hakkında nas bulunmayan konuda şahsî görüş anlamında fıkıh terimi."),
    e(44, "Bey‘", "Mülkiyeti nakleden akidlerin en yaygın olanı."),
    e(45, "Osmanlılar’da Vakıf", "Hukukî bir kurumu ifade eden fıkıh terimi."),
    e(46, "Fezâilü’l-Kur’ân", "Kur’an’ın üstünlüklerini konu alan ilim."),
  ];
  const idx = buildIndex(dia);
  const corpus = buildCorpus(dia, idx);

  it("Te’vil hangi yazılışla aranırsa aransın bulunur", () => {
    for (const q of ["te’vil", "te'vil", "tevil", "Te’vîl"]) expect(searchTerms(q, idx).map((t) => t.title), q).toEqual(["Te’vil"]);
  });

  it("kısa terim ve DİA'nın terim demediği madde de aramada çıkar; eser çıkmaz", () => {
    expect(searchTerms("rey", idx).map((t) => t.title)).toEqual(["Re’y"]);
    expect(searchTerms("bey'", idx).map((t) => [t.title, t.basis])).toEqual([["Bey‘", "madde"]]);
    expect(searchTerms("Te’vîlü’l-Hadîs", idx)).toEqual([]);
  });

  it("tevil → te’vil önerilir, doğru yazılana dokunulmaz; ekli başlık ve Kur’an terim kökü olmaz", () => {
    expect(termFixes("Bu tevil, te’vil ve te'vilin farkı; Kuran ve Kur’ân.", idx, corpus).map((f) => [f.from, f.to])).toEqual([["tevil", "te’vil"]]);
    expect(idx.terms.has("osmanlılar")).toBe(true);
    expect(idx.terms.has("kuran")).toBe(false);
  });
});

describe("DİA'dakinden ayrıntılı yazılış", () => {
  const dia = [...entries, e(50, "Tarif", "Bir nesnenin ne olduğunu açıklayan söz anlamında mantık ve usul terimi."), e(51, "et-Ta‘rîf", "Bir âlimin tasavvufa dair eseri.")];
  const idx = buildIndex(dia);
  const corpus = buildCorpus(dia, idx);

  it("ta‘rîf için tarif önerilir ama emin olunmadığı söylenir; kesin düzeltmelerden sonra gelir", () => {
    const f = termFixes("Bu ta‘rîf, ta‘rîfle; ta‘rîf ve kelam.", idx, corpus);
    expect(f.map((x) => [x.from, x.to, x.doubt])).toEqual([["kelam", "kelâm", undefined], ["ta‘rîf", "tarif", "ayrinti"], ["ta‘rîfle", "tarifle", "ayrinti"]]);
  });

  it("ayınlısı başka bir terim olan ya da kesmesi ek ayıran kelimeye öneri yapılmaz", () => {
    const more = [...dia, e(52, "Câmi‘", "Çeşitli konulara dair hadisleri içeren kitap anlamında hadis terimi."), e(53, "Cami", "Müslümanların ibadet yeri."),
      e(54, "Îcâz", "Az sözle çok mâna anlatma anlamında belâgat terimi."), e(55, "İ‘câz", "(ö. 900) Kur’an’ın i‘câzı üzerine yazan âlim."), e(56, "Hafiye", "Gizli görevli anlamında tarih terimi."), e(57, "Hafiye", "Gizli görevli için kullanılan terim.")];
    const i2 = buildIndex(more);
    expect(termFixes("câmi‘, i‘câz, Hâfî’ye", i2, buildCorpus(more, i2))).toEqual([]);
  });

  it("kelimenin başındaki tırnak ayın sayılmaz", () => {
    expect(termFixes("Bu ‘tarif’ ve ‘kelâm’ sözü.", idx, corpus)).toEqual([]);
  });
});

describe("tanımlı dipnot", () => {
  const common = commonWords([{ d: "Bu açık bir sözdür; bütün işler." }]);
  const note = (title: string, definition: string) => definitionPrefix({ title, definition }, common);
  it("DİA'nın kısa tanımını tırnak içinde, cümleye yerleştirerek verir", () => {
    expect(note("İstihsan", "Açık kıyastan ayrılma metodunu ifade eden delil.")).toBe("İstihsan, “açık kıyastan ayrılma metodunu ifade eden delil” olarak tanımlanır. Ayrıntılı bilgi için bk.");
    expect(note("Âm", "“Bütün fertleri kapsayan lafız” mânasına <i>usul</i> terimi")).toBe("Âm, “‘bütün fertleri kapsayan lafız’ mânasına usul terimi” olarak tanımlanır. Ayrıntılı bilgi için bk.");
  });
  it("özel adla başlayan tanımın harfi küçülmez; çok cümleli tanım olduğu gibi kalır", () => {
    expect(note("Kelâm", "İslâm dininin ilkelerini konu edinen ilim.")).toContain("“İslâm dininin");
    expect(note("Sıfat", "Allah’a nisbet edilen vasıf.")).toContain("“Allah’a nisbet");
    expect(note("Örnek", "Açık bir söz. Bütün işler için kullanılır.")).toBe("Örnek şöyle tanımlanır: “Açık bir söz. Bütün işler için kullanılır.” Ayrıntılı bilgi için bk.");
  });
  it("tanımı olmayan maddeye tanım üretmez; güncelleme notu tanım değildir", () => {
    expect(definitionPrefix({ title: "Boş", definition: "" })).toBeNull();
    expect(definitionPrefix({ title: "Boş", definition: "Bu maddenin yazımı güncellenmektedir." })).toBeNull();
  });
});

describe("maddesi olmayan ya da çekimli kelimeye atıf", () => {
  const idx = buildIndex([...entries, e(60, "Nahiv", "Arap dilinin söz dizimini inceleyen ilim."), e(61, "Harf-i Ta‘rif", "Nekre ismi belirli yapan ek anlamında nahiv terimi."), e(62, "Kervansaray", "Yol üzerindeki konak yeri.")]);
  it("çekimli kelime maddesini bulur", () => {
    expect(articlesOf("nahivde", idx).map((t) => t.title)).toEqual(["Nahiv"]);
    expect(articlesOf("kervansaraylar", idx).map((t) => t.title)).toEqual(["Kervansaray"]);
    expect(articlesOf("Mef‘ûle", idx)).toEqual([]);
  });
  it("maddesi yoksa tanımında geçtiği maddeler verilir; uydurulmaz", () => {
    expect(definedWith("nekreye", idx).map((t) => t.title)).toEqual(["Harf-i Ta‘rif"]);
    expect(definedWith("nekre", idx).map((t) => t.title)).toEqual(["Harf-i Ta‘rif"]);
    expect(definedWith("Mef‘ûle", idx)).toEqual([]);
    // Terim olmayan maddelerin (yer, şahıs) tanımındaki sıradan kelime sayılmaz.
    expect(definedWith("konak", idx)).toEqual([]);
  });
  it("sözlük araması terim olmayan maddeyi de bulur, terimlerden sonra", () => {
    expect(searchTerms("kervan", idx).map((t) => t.title)).toEqual(["Kervansaray"]);
  });
});

describe("bütün belgede", () => {
  const idx = buildIndex(entries);
  const corpus = buildCorpus(entries, idx);
  it("seçilen terimin bütün geçişlerini sayar, yalnız onun yazılışlarını verir", () => {
    const text = "Kelam ilmi, kelamın konusu, kelâm ve “kelam sözü”. Bidat da geçer. Atıf: Kelam Kitabı.";
    const r = everywhere(text, idx, corpus, {}, "Kelam Kitabı", ["kelam"]);
    expect(r.total).toBe(4);
    expect(r.fixes.map((f) => [f.from, f.to, f.count, f.quoted]).sort()).toEqual([["Kelam", "Kelâm", 1, 0], ["kelam", "kelâm", 1, 1], ["kelamın", "kelâmın", 1, 0]]);
  });
  it("başka terim istenmişse bu terim karışmaz", () => {
    expect(everywhere("Bidat ve kelam.", idx, corpus, {}, "", ["istihsan"])).toEqual({ total: 0, fixes: [] });
  });
});

describe("ayınlı yazılış yalnız DİA başlığında geçiyorsa", () => {
  const dia = [e(70, "Mârifet", "Doğrudan elde edilen bilgi anlamında bir tasavvuf terimi."), e(71, "Ma‘rifetü’s-Sahâbe", "Sahâbe hakkındaki bilgilerin ortak adı."), e(72, "Ma‘rifet-i Nefs", "Kişinin kendini bilmesi anlamında bir tasavvuf terimi."),
    e(73, "Îcâz", "Az sözle çok mâna anlatma anlamında belâgat terimi."), e(74, "İ‘câzü’l-Kur’ân", "Kur’an’ın i‘câzını ifade eden tefsir terimi."),
    e(75, "Herevî", "Kitâbü’l-İşârât ilâ maʿrifeti’z-ziyârât adlı eseriyle tanınan seyyah.")];
  const idx = buildIndex(dia);
  const corpus = buildCorpus(dia, idx);
  it("ma‘rifet için mârifet önerilir; i‘câz yine îcâz olmaz", () => {
    expect(termFixes("Bu ma‘rifet, ma‘rifetin; i‘câz ve i‘câzı.", idx, corpus).map((f) => [f.from, f.to, f.doubt])).toEqual([["ma‘rifet", "mârifet", "ayrinti"], ["ma‘rifetin", "mârifetin", "ayrinti"]]);
  });
  it("tırnaktaki tek kelime alıntı sayılmaz, birkaç kelimelik tırnak sayılır", () => {
    expect(termFixes("“ma‘rifet” ve “ma‘rifetin konusu”", idx, corpus).map((f) => [f.from, f.quoted])).toEqual([["ma‘rifet", 0], ["ma‘rifetin", 1]]);
  });
});
