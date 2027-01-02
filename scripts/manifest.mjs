// Generates manifest/manifest.template.xml (the Künye ribbon tab and context menu).
// Run after changing the ribbon:  node scripts/manifest.mjs
// build.mjs fills in {{BASE_URL}} and {{VERSION}}.
import { readFile, writeFile } from "node:fs/promises";
import { groupWidth, ribbonBudget, ribbonWidth as widthOf } from "./ribbon-fit.mjs";

const B = "{{BASE_URL}}";


const short = new Map();
const long = new Map();
const urls = new Map();
const icons = new Set();
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const S = (k, v) => (short.set(k, v), k);
const L = (k, v) => (long.set(k, v), k);
const U = (k, action) => (urls.set(k, `${B}taskpane.html?action=${action}`), k);

const icon = (name, ind) => {
  icons.add(name);
  return `${ind}<Icon>\n${[16, 32, 80].map((s) => `${ind}  <bt:Image size="${s}" resid="Ic.${name}.${s}"/>\n`).join("")}${ind}</Icon>\n`;
};
const head = (label, tip, ind) => `${ind}<Label resid="${label}"/>\n${ind}<Supertip>\n${ind}  <Title resid="${label}"/>\n${ind}  <Description resid="${tip}"/>\n${ind}</Supertip>\n`;
const pane = (url, ind) => `${ind}<Action xsi:type="ShowTaskpane">\n${ind}  <TaskpaneId>Office.AutoShowTaskpaneWithDocument</TaskpaneId>\n${ind}  <SourceLocation resid="${url}"/>\n${ind}</Action>\n`;

// The ribbon as the model sees it (scripts/ribbon-fit.mjs): every group with its controls' labels.
const ribbonGroups = [];
const IND = " ".repeat(16);

function button(id, label, tip, ic, action, ind = IND, tag = "Control") {
  const kind = tag === "Control" ? ' xsi:type="Button"' : "";
  return `${ind}<${tag}${kind} id="Derkenar.${id}">\n${head(S(id, label), L(`${id}.Tip`, tip), ind + "  ")}${icon(ic, ind + "  ")}${pane(U(`U.${id}`, action), ind + "  ")}${ind}</${tag}>\n`;
}
/** A Künye button as a ribbon entry. */
const K = (id, label, tip, ic, action) => ({ xml: button(id, label, tip, ic, action), label, menu: false });

function group(id, label, ic, entries) {
  ribbonGroups.push({ label, commands: entries.map(({ label: l, menu }) => ({ label: l, menu })) });
  const ind = " ".repeat(14);
  const groupIcon = typeof ic === "string" ? icon(ic, ind + "  ") : ic.xml;
  return `${ind}<Group id="Derkenar.G.${id}">\n${ind}  <Label resid="${S(`G.${id}`, label)}"/>\n${groupIcon}${entries.map((e) => e.xml).join("")}${ind}</Group>\n`;
}

// Vefeyât (vefeyat/ alt ağacı). Künye and Vefeyât are one add-in now: one tab whose groups follow
// the work (cite, library, İSNAD check, death dates, settings, submission, data and help), not
// the two add-ins. Vefeyât's controls, strings and icons are taken from its compatible manifest
// (no shared runtime): resource ids get a "V." prefix, icons come from vefeyat/assets/icons, and
// every pane address carries vefeyat=1 so the pane opens its Vefeyât tab.
const vSrc = await readFile(new URL("../vefeyat/manifest/manifest-uyumlu.template.xml", import.meta.url), "utf8");
const vDefs = new Map();
for (const [section, kind] of [["Images", "Image"], ["Urls", "Url"], ["ShortStrings", "Short"], ["LongStrings", "Long"]]) {
  const body = new RegExp(`<bt:${section}>([\\s\\S]*?)</bt:${section}>`).exec(vSrc)[1];
  for (const m of body.matchAll(/<bt:(?:Image|Url|String) id="([^"]+)" DefaultValue="([^"]*)"\/>/g)) vDefs.set(m[1], { kind, value: m[2] });
}
const vRes = new Map();
const vUse = (xml) =>
  xml
    .replace(/resid="([^"]+)"/g, (_, id) => {
      const def = vDefs.get(id);
      if (!def) throw new Error(`Vefeyât resource ${id} is not defined`);
      const vid = `V.${id}`;
      if (vid.length > 32) throw new Error(`resource id too long: ${vid}`);
      let value = def.value;
      if (def.kind === "Url") value = value.replace(`${B}taskpane.html?`, `${B}taskpane.html?vefeyat=1&amp;`);
      if (def.kind === "Image") value = value.replace(`${B}assets/`, `${B}vefeyat/assets/`).replace(/\.png$/, ".png?v={{VERSION}}");
      vRes.set(vid, { kind: def.kind, value });
      return `resid="${vid}"`;
    })
    .replaceAll("<TaskpaneId>VefeyatPane</TaskpaneId>", "<TaskpaneId>Office.AutoShowTaskpaneWithDocument</TaskpaneId>");
const indent = (xml, by) => xml.split("\n").map((l) => (!l ? l : by >= 0 ? " ".repeat(by) + l : l.slice(-by))).join("\n");
function vControl(id, ind = IND) {
  const m = new RegExp(`^( *)<Control xsi:type="\\w+" id="Vefeyat\\.${id.replace(/\./g, "\\.")}">\\n[\\s\\S]*?^\\1</Control>\\n`, "m").exec(vSrc);
  if (!m) throw new Error(`Vefeyât control ${id} not found`);
  return vUse(indent(m[0], ind.length - m[1].length));
}
const unxml = (t) => t.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const reId = (id) => id.replace(/\./g, "\\.");
const vLabel = (id) => unxml(vDefs.get(new RegExp(`id="Vefeyat\\.${reId(id)}">\\n\\s*<Label resid="([^"]+)"`).exec(vSrc)[1]).value);
const vIsMenu = (id) => vSrc.includes(`<Control xsi:type="Menu" id="Vefeyat.${id}">`);

const ITEM = " ".repeat(20);
/** A ribbon button as a menu item. */
const asItem = (id) => vControl(id, ITEM).replace(/^( *)<Control xsi:type="Button" (id="[^"]+">)/, "$1<Item $2").replace(/<\/Control>\n$/, "</Item>\n");
/** The items of one of Vefeyât's menus; setting menus get their menu's name before each item ("Ad biçimi: Kısa ad"). */
function menuItems(id) {
  const items = [...vControl(id).matchAll(/^ {20}<Item [\s\S]*?^ {20}<\/Item>\n/gm)].map((m) => m[0]);
  if (!id.startsWith("S.")) return items;
  const menu = vLabel(id);
  return items.map((item) => {
    const itemId = /id="Vefeyat\.([^"]+)"/.exec(item)[1];
    const label = unxml(vDefs.get(/<Label resid="V\.([^"]+)"/.exec(item)[1]).value);
    const resid = S(`VS.${itemId.slice(2)}`, `${menu}: ${label}`);
    return item.replace(/(<Label|<Title) resid="[^"]+"/g, `$1 resid="${resid}"`);
  });
}
/** A menu's items: `first` before its own, `after` behind them. */
const withItems = (xml, first, after = []) =>
  xml.replace(/^( {18}<Items>\n)/m, `$1${first.join("")}`).replace(/^( {18}<\/Items>\n)(?![\s\S]*^ {18}<\/Items>)/m, `${after.join("")}$1`);
/** The control's own label (and supertip title) replaced. */
const relabel = (xml, key, label) => {
  const resid = S(key, label);
  return xml.replace(/<Label resid="[^"]+"\/>/, `<Label resid="${resid}"/>`).replace(/<Title resid="[^"]+"\/>/, `<Title resid="${resid}"/>`);
};
const tip = (xml, key, text) => xml.replace(/<Description resid="[^"]+"\/>/, `<Description resid="${L(key, text)}"/>`);
/** A Vefeyât control as a ribbon entry. */
const V = (id, xml = vControl(id), label = vLabel(id)) => ({ xml, label, menu: vIsMenu(id) });
/** A group icon from one of Vefeyât's icons. */
const vIcon = (name) => ({ xml: vUse(`${" ".repeat(16)}<Icon>\n${[16, 32, 80].map((n) => `${" ".repeat(18)}<bt:Image size="${n}" resid="Ic.${name}.${n}"/>\n`).join("")}${" ".repeat(16)}</Icon>\n`) });

// Diğer araçlar: every Vefeyât tool that has no button of its own, most used first.
const more = withItems(vControl("More"), ["Spelling", "Resume", "Bulk", "Dia", "SourceInfo", "Health", "History"].map(asItem));
// Diğer ayarlar: the two less used setting menus (as "Ad biçimi: Kısa ad" items), then Vefeyât's Ayarlar.
const prefs = relabel(withItems(vControl("Prefs"), [...menuItems("S.nameForm"), ...menuItems("S.auditMode")]), "V2.Prefs", "Diğer ayarlar");
// Raporlar: Vefeyât's two reports in one menu.
const reportIcon = /^ {18}<Icon>\n[\s\S]*?^ {18}<\/Icon>\n/m.exec(vControl("Report"))[0];
const reports = `${IND}<Control xsi:type="Menu" id="Derkenar.Reports">\n${head(S("Reports", "Raporlar"), L("Reports.Tip", "Teslimden önce: ölüm tarihlerinin tutarlılık raporu ve belgedeki şahısların raporu."), IND + "  ")}${reportIcon}${IND}  <Items>\n${["Consistency", "Report"].map(asItem).join("")}${IND}  </Items>\n${IND}</Control>\n`;

// Diğer Denetimler: Word shows no add-in items on the right-click menu of a footnote, so the checks of the
// selected text are on the ribbon too, where they work with the selection in a note.
const TERMS = ["Terimleri denetle", "Seçili metindeki (seçim yoksa bütün belgedeki) terimleri DİA yazımıyla karşılaştırır; uymayanlardan işaretlediklerinizi değiştirir.", "audit", "terms"];
const TITLES = ["Kitap adlarını denetle", "Seçili metindeki (seçim yoksa bütün belgedeki) kitap adlarını DİA yazımıyla karşılaştırır, italik olmayanları gösterir. Dipnotta seçili metinde de çalışır.", "library", "titles"];
const checks = `${IND}<Control xsi:type="Menu" id="Derkenar.Checks">\n${head(S("Checks", "Diğer Denetimler"), L("Checks.Tip", "Terimler, kitap adları ve kütüphane denetimi. Metin seçiliyse, dipnotta da, yalnız seçim denetlenir."), IND + "  ")}${icon("health", IND + "  ")}${IND}  <Items>\n${[
  button("Checks.Terms", ...TERMS, ITEM, "Item"),
  button("Checks.Titles", ...TITLES, ITEM, "Item"),
  button("CheckLib", "Kütüphaneyi Denetle", "Bütün kütüphaneyi İSNAD 2 yazım kurallarına göre denetler.", "health", "check-lib", ITEM, "Item"),
].join("")}${IND}  </Items>\n${IND}</Control>\n`;

const tab = [
  // Atıf ve İSNAD: citing and checking the citations. Short labels in the small column
  // (Kaynakça, Kısaltmalar: the tips say Ekle/Düzenle) keep the group narrow.
  group("Cite", "Atıf ve İSNAD", "insert", [
    K("Insert", "Atıf Ekle/Düzenle", "İmlecin olduğu yere atıf ekler; imleç bir atıfın içindeyse onu düzenler. Dipnotlu İSNAD'da atıf yeni dipnota girer, ilk atıf tam, sonrakiler kısa yazılır.", "brand-add", "insert"),
    K("CheckDoc", "Belgeyi Denetle", "Bu belgede atıf yapılan kaynakları İSNAD 2 yazım kurallarına göre denetler; düzeltilebilenleri tek tıkla düzeltir.", "audit", "check-doc"),
    { xml: checks, label: "Diğer Denetimler", menu: true },
    K("Bib", "Kaynakça", "Kaynakça ekle / düzenle: imlecin olduğu yere kaynakça ekler; varsa günceller. Kaynakça atıflarla birlikte kendiliğinden güncellenir.", "index", "bib"),
    K("Abbr", "Kısaltmalar", "Kısaltmalar listesi: atıflarda ve metinde geçen İSNAD kısaltmalarının (a.mlf., b.y., thk., Hz., s.a.v. …) listesini imlecin olduğu yere koyar; atıflar değiştikçe güncellenir.", "abbr", "abbr"),
    K("Refresh", "Güncelle", "Bütün atıfları ve kaynakçayı yeniden yazar. Otomatik güncelleme açıkken genellikle gerekmez.", "consistency", "refresh"),
  ]),
  group("Library", "Kütüphane", "library", [
    K("Library", "Kütüphane", "Kaynaklar, koleksiyonlar, etiketler, notlar, çöp kutusu ve yinelenenler: hepsi bu pencerede.", "library", "library"),
    K("New", "Yeni Kaynak", "Kaynak ekleme yolları: DOI, ISBN, PMID, arXiv ile; RIS, BibTeX metni yapıştırarak; dosyadan; ya da elle (muhakkik, nâşir, hazırlayan dahil bütün alanlar).", "bulk", "new"),
    K("Import", "İçe Aktar", "Dışa aktarılmış kütüphaneyi alır: RDF, CSL JSON, BibTeX, RIS. Ya da çevrimiçi kütüphaneyle eşitler.", "import", "import"),
    K("Export", "Dışa Aktar", "Kütüphaneyi, bir koleksiyonu ya da belgedeki kaynakları Künye yedeği, CSL JSON, RIS veya BibTeX olarak verir.", "export", "export"),
  ]),
  group("Vefeyat", "Vefeyât", vIcon("brand"), [V("Insert"), V("Audit"), V("Search"), V("Inventory"), V("More", more)]),
  // The settings that decide what goes into the text, where everyone sees them: the citation
  // style and language, and Vefeyât's Tarih ekleme (ilk geçiş, her bölüm, her yer), Kısaltma
  // (ö., v., d.) and Tarih biçimi menus. A menu item writes the setting into the document at once.
  group("Prefs", "Tercihler", "settings", [
    K("Prefs", "Atıf Tercihleri", "Atıf stili (İSNAD 2 dipnotlu / metin içi, APA, Chicago), dil, dipnot ya da sonnot, otomatik güncelleme.", "settings", "prefs"),
    V("S.scope", tip(vControl("S.scope"), "V2.scope.Tip", "Ölüm tarihi nereye eklenir: yalnız ilk geçişte (varsayılan), her bölümün ilk geçişinde, her geçişte ya da hiç (yalnız denetim). Seçim belgeye kaydedilir; geçerli değer Vefeyât sekmesinin üstünde yazar.")),
    V("S.prefix", tip(vControl("S.prefix"), "V2.prefix.Tip", "Tarihin önündeki kısaltma: ö., öl., v., İngilizce metinde d., ya da kaynakta olduğu gibi. Seçim belgeye kaydedilir; geçerli değer Vefeyât sekmesinin üstünde yazar.")),
    V("S.dateForm"),
    V("Prefs", prefs, "Diğer ayarlar"),
  ]),
  // Teslim: Vefeyât's clean-up and Künye's Düz Metne Çevir side by side, with the reports and the index.
  group("Submit", "Teslim", vIcon("finalize"), [
    V("Finalize"),
    K("Unlink", "Düz Metne Çevir", "Teslimden önce atıfları ve kaynakçayı düz metne çevirir. Önce belgenin bir kopyasını alın.", "finalize", "unlink"),
    { xml: reports, label: "Raporlar", menu: true },
    V("Index"),
  ]),
  // One Veri bilgisi and one Kullanım kılavuzu for the whole add-in: both windows cover Vefeyât
  // too (its catalog, its guide), so Vefeyât's own Veri bilgisi, CSV seç and Kullanım kılavuzu go.
  group("Data", "Veri ve yardım", "info", [
    K("Info", "Veri bilgisi", "Kütüphanenin, ölüm tarihi kataloğunun ve bu belgenin verileri: kaynak ve şahıs sayıları, nerede saklandığı, belgedeki kopya, eşitleme, sürüm.", "info", "info"),
    K("Help", "Kullanım kılavuzu", "Atıf, kaynakça, İSNAD denetimi ve ölüm tarihleri için kısa kılavuz; Hakkında.", "brand", "help"),
  ]),
];

// Word's ribbon at the user's screen (1811 px wide, minus the collapse button); Word squeezes
// the groups on the right into unlabelled icons when the whole does not fit (ribbon-fit.mjs).
const RIBBON_WIDTH = Number(process.env.RIBBON_WIDTH ?? 1780);
const RIBBON_BUDGET = ribbonBudget(RIBBON_WIDTH);
const ribbonWidth = widthOf(ribbonGroups);
if (ribbonWidth > RIBBON_BUDGET) throw new Error(`ribbon is ${ribbonWidth} px, more than ${RIBBON_BUDGET} px`);
export const ribbon = { width: ribbonWidth, budget: RIBBON_BUDGET, groups: ribbonGroups };

// One context menu: Künye's Atıf ekle, Terimleri denetle and Kitap adlarını denetle, Vefeyât's items (Ölüm tarihi ekle, İsim yazımı, DİA, Tarihin kaynağı).
const contextItems = [
  button("Ctx.Insert", "Atıf ekle", "Künye penceresinde kaynak arayıp imlecin bulunduğu yere atıf ekler.", "brand-add", "insert", " ".repeat(18), "Item"),
  button("Ctx.Terms", ...TERMS, " ".repeat(18), "Item"),
  button("Ctx.Titles", ...TITLES, " ".repeat(18), "Item"),
  ...[...vControl("Context").matchAll(/^( *)<Item [\s\S]*?^\1<\/Item>\n/gm)].map((m) => indent(m[0], 18 - m[1].length)),
];
const vLines = (kind) => [...vRes].filter(([, r]) => r.kind === kind).map(([k, r]) => `        <bt:${kind === "Image" || kind === "Url" ? kind : "String"} id="${k}" DefaultValue="${r.value}"/>`);

const resources = () => {
  const imgs = [...icons].flatMap((n) => [16, 32, 80].map((s) => `        <bt:Image id="Ic.${n}.${s}" DefaultValue="${B}assets/icons/${n}-${s}.png?v={{VERSION}}"/>`));
  const u = [...urls].map(([k, v]) => `        <bt:Url id="${k}" DefaultValue="${esc(v)}"/>`);
  u.push(`        <bt:Url id="Commands.Url" DefaultValue="${B}commands.html"/>`, `        <bt:Url id="GetStarted.LearnMoreUrl" DefaultValue="https://github.com/apoyraz58-max/derkenar"/>`);
  for (const [k, v] of short) if (v.length > 125) throw new Error(`short string too long: ${k}`);
  for (const [k, v] of long) if (v.length > 250) throw new Error(`long string too long: ${k}`);
  return `    <Resources>
      <bt:Images>
${[...imgs, ...vLines("Image")].join("\n")}
      </bt:Images>
      <bt:Urls>
${[...u, ...vLines("Url")].join("\n")}
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="GetStarted.Title" DefaultValue="Künye hazır"/>
        <bt:String id="Tab" DefaultValue="Künye"/>
        <bt:String id="Ctx" DefaultValue="Künye"/>
${[...[...short].map(([k, v]) => `        <bt:String id="${k}" DefaultValue="${esc(v)}"/>`), ...vLines("Short")].join("\n")}
      </bt:ShortStrings>
      <bt:LongStrings>
        <bt:String id="GetStarted.Description" DefaultValue="Üstteki Künye sekmesinde önce İçe Aktar ile kütüphanenizi alın ya da Yeni Kaynak ile girin; sonra Atıf Ekle/Düzenle."/>
${[...[...long].map(([k, v]) => `        <bt:String id="${k}" DefaultValue="${esc(v)}"/>`), ...vLines("Long")].join("\n")}
      </bt:LongStrings>
    </Resources>
`;
};

const tabXml = tab.join("");
const ctxXml = contextItems.join("");
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/manifest.mjs; rendered by scripts/build.mjs ({{BASE_URL}}, {{VERSION}}). -->
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
           xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
           xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
           xmlns:ov="http://schemas.microsoft.com/office/taskpaneappversionoverrides"
           xsi:type="TaskPaneApp">
  <Id>8b2e4f17-3a9c-4d65-b0e1-7c54d29a6f38</Id>
  <Version>{{VERSION}}</Version>
  <ProviderName>Künye</ProviderName>
  <DefaultLocale>tr-TR</DefaultLocale>
  <DisplayName DefaultValue="Künye"/>
  <Description DefaultValue="Word için atıf ve kaynakça yöneticisi: kaynak kütüphanesi, otomatik dipnot güncelleme, atıf stili ve yazım denetimi."/>
  <IconUrl DefaultValue="${B}assets/icon-32.png?v={{VERSION}}"/>
  <HighResolutionIconUrl DefaultValue="${B}assets/icon-64.png?v={{VERSION}}"/>
  <SupportUrl DefaultValue="https://github.com/apoyraz58-max/derkenar"/>
  <AppDomains>
    <AppDomain>https://api.zotero.org</AppDomain>
    <AppDomain>https://api.crossref.org</AppDomain>
    <AppDomain>https://openlibrary.org</AppDomain>
    <AppDomain>https://sru.k10plus.de</AppDomain>
    <AppDomain>https://services.dnb.de</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Document"/>
  </Hosts>
  <Requirements>
    <Sets DefaultMinVersion="1.3">
      <Set Name="WordApi" MinVersion="1.3"/>
    </Sets>
  </Requirements>
  <DefaultSettings>
    <SourceLocation DefaultValue="${B}taskpane.html"/>
  </DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Hosts>
      <Host xsi:type="Document">
        <DesktopFormFactor>
          <GetStarted>
            <Title resid="GetStarted.Title"/>
            <Description resid="GetStarted.Description"/>
            <LearnMoreUrl resid="GetStarted.LearnMoreUrl"/>
          </GetStarted>
          <FunctionFile resid="Commands.Url"/>
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <CustomTab id="Derkenar.Tab">
${tabXml}              <Label resid="Tab"/>
            </CustomTab>
          </ExtensionPoint>
          <ExtensionPoint xsi:type="ContextMenu">
            <OfficeMenu id="ContextMenuText">
              <Control xsi:type="Menu" id="Derkenar.Ctx">
                <Label resid="Ctx"/>
                <Supertip>
                  <Title resid="Ctx"/>
                  <Description resid="${L("Ctx.Tip", "Atıf ekle, ölüm tarihi ekle, isim yazımı, DİA maddesi ve tarihin kaynağı.")}"/>
                </Supertip>
                <Icon>
                  <bt:Image size="16" resid="Ic.brand.16"/>
                  <bt:Image size="32" resid="Ic.brand.32"/>
                  <bt:Image size="80" resid="Ic.brand.80"/>
                </Icon>
                <Items>
${ctxXml}                </Items>
              </Control>
            </OfficeMenu>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
    </Hosts>
${resources()}  </VersionOverrides>
</OfficeApp>
`;
await writeFile(new URL("../manifest/manifest.template.xml", import.meta.url), xml);
console.log("manifest/manifest.template.xml written");
console.log(`Şerit: ${ribbonWidth} px / ${RIBBON_BUDGET} px; ${ribbonGroups.map((g) => `${g.label} ${groupWidth(g.label, g.commands)}`).join(" · ")}`);
