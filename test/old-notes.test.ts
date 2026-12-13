import { expect, it } from "vitest";
import { readHandNotes, splitNote } from "../src/core/handnotes.js";
import { emptyItem } from "../src/core/zotero.js";

const book = (key: string, title: string, date: string) => ({
  ...emptyItem(), key,
  creators: [{ creatorType: "author", lastName: "Kara", firstName: "Ali" }],
  fields: { title, date, shortTitle: "Usûl", publisher: "Örnek" },
});
const first = book("a", "Usûl Dersleri", "2001");
const second = book("b", "Usûl Dersleri", "2010");
const library = [first, second];

it("eşit kısa başlıklı iki baskıdan ilkini seçmez, kararı yalnız ilgili parçaya uygular", () => {
  const notes = ["Kara, Usûl, 1/45; Kara, Usûl, 2/80.", "Ibid., 81."];
  const choices = new Map<string, string>();
  const scan = () => readHandNotes(notes, library, { choices });
  const one = scan();
  expect(one[0]?.refs).toBeNull();
  expect(one[0]?.ambiguity?.candidates.map(c => c.key)).toEqual(["a", "b"]);
  choices.set(one[0]!.ambiguity!.slot, "b");
  const two = scan();
  expect(two[0]?.refs).toBeNull();
  expect(two[1]?.refs).toBeNull();
  choices.set(two[0]!.ambiguity!.slot, "a");
  const done = scan();
  expect(done[0]?.refs?.map(r => [r.item.key, r.volume, r.locator])).toEqual([["b", "1", "45"], ["a", "2", "80"]]);
  expect(done[1]?.refs?.[0]?.item.key).toBe("a");
});

it("atlanan Word alanını veya açıklamayı aşarak önceki esere bağlamaz", () => {
  const notes = ["Kara, Usûl, 23.", "Ibid., 24."];
  expect(readHandNotes(notes, [first], { indices: [4, 6] })[1]?.refs).toBeNull();
  expect(readHandNotes([notes[0]!, "Bu görüş tartışmalıdır.", notes[1]!], [first])[2]?.refs).toBeNull();
  expect(readHandNotes(notes, [first], { indices: [4, 5] })[1]?.refs?.[0]?.locator).toBe("24");
});

it("tırnak ve parantez içindeki ayıracı korur", () => {
  expect(splitNote('A, "B; C", 1؛ D, «E؛ F», 2; G (H; I), 3.')).toEqual(['A, "B; C", 1', "D, «E؛ F», 2", "G (H; I), 3."]);
});

it("Arapça ayraç, Arap ve Fars rakamları ile çoklu künye okur", () => {
  const raw = "Kara، Usûl، ٢/٤٥–٤٧؛ Kara، Usûl، ۳/۵۰.";
  const [n] = readHandNotes([raw], [first]);
  expect(n?.text).toBe(raw);
  expect(n?.refs?.map(r => [r.volume, r.locator])).toEqual([["2", "45-47"], ["3", "50"]]);
});

it("silinmiş kayıtları atlar ve yarım kalan künyeyi sonraki dipnota taşımaz", () => {
  const [ok] = readHandNotes(["Kara, Usûl, 40."], [{ ...first, deleted: true }, second]);
  expect(ok?.refs?.[0]?.item.key).toBe("b");
  const rows = readHandNotes(["Kara, Usûl, 40; Bu düşünce tartışmalıdır.", "Kara, a.g.e., 52."], [first]);
  expect(rows.map(n => n.refs)).toEqual([null, null]);
});

it("erişim tarihli meâli sonraki âyete bağlar", () => {
  const [a, b] = readHandNotes(["Kur’ân Yolu (Erişim 16 Nisan 2019), el-Bakara 2/12.", "el-Bakara 2/14."], []);
  expect(b?.refs?.[0]?.item).toBe(a!.refs![0]!.item);
  expect(b?.refs?.[0]?.ayet).toBe("14");
});

it("sağdan sola aktarılan Arapça maddeyi korur ve farklı maddeyle karıştırmaz", () => {
  const [a, b, c] = readHandNotes(["Arabic Ontology, “\u202b( ”آمن\u202cErişim 31 Ağustos 2019).", "Arabic Ontology, “\u202b”آمن\u202c.", "Arabic Ontology, “كتب”."], []);
  expect(a?.refs?.[0]?.item.fields.title).toBe("آمن");
  expect(b?.refs?.[0]?.item).toBe(a!.refs![0]!.item);
  expect(c?.refs).toBeNull();
});

it("tahkik makalesinde müellif adından sonra noktayla ayrılan eseri bulur", () => {
  const [a, b] = readHandNotes(["Bedreddin eş- Şuhâvî. et-Tırâzu’l-müzheb, “Bedreddin eş-Şuhâvî’nin et-Tırâzu’l-müzheb Adlı Eserinin Tahkik ve Tercümesi”, thk. Osman Bayder, Tahkik İslami İlimler Araştırma ve Neşir Dergisi 2/1 (Haziran 2019), 229.", "Şuhâvî, et-Tırâzu’l-müzheb, 230."], []);
  expect(a?.refs?.[0]?.item.fields.seriesText).toBe("et-Tırâzu’l-müzheb");
  expect(b?.refs?.[0]?.item).toBe(a!.refs![0]!.item);
});

it("sıradan bir kitabı aynı yazarın bilinmeyen makalesine bağlamaz", () => {
  const [unknown] = readHandNotes(["Kara, “Başka Konu”, 42."], [first]);
  expect(unknown?.refs).toBeNull();
});
