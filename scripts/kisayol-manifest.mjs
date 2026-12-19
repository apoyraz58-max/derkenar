// Klavye kısayolu manifesti (W1.04 prototipi): manifest.template.xml'den manifest-kisayol.xml.
//
// Word kısayolu yalnız paylaşılan çalışma zamanında bir işleve bağlar; orada şerit düğmeleri
// bölmeyi farklı adresle açamaz. Bu yüzden her "taskpane.html?…" düğmesi bölmede çalışan bir
// işleve (go_<sorgunun onaltılık yazımı>, src/addin/kisayol.ts) çevrilir, işlev dosyası bölmenin
// kendisi olur ve kısayol listesi (shortcuts.json) eklenir. Olağan manifest değişmez.

/** src/addin/kisayol.ts goName ile aynı. */
export function goName(query) {
  return `go_${[...new TextEncoder().encode(query)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Şablondaki her bölme adresinin sorgusu, kimliğine göre. */
export function paneQueries(template) {
  const map = new Map();
  for (const m of template.matchAll(/<bt:Url id="([^"]+)" DefaultValue="\{\{BASE_URL\}\}taskpane\.html(\?[^"]*)"\/>/g)) map.set(m[1], m[2].replaceAll("&amp;", "&"));
  return map;
}

export function shortcutManifest(template) {
  const queries = paneQueries(template);
  let out = template;
  const swap = (from, to) => {
    if (!out.includes(from)) throw new Error(`kısayol manifesti: "${from}" bulunamadı`);
    out = out.replace(from, to);
  };
  swap('<Set Name="WordApi" MinVersion="1.3"/>', '<Set Name="WordApi" MinVersion="1.3"/>\n      <Set Name="SharedRuntime" MinVersion="1.1"/>');
  swap('<Host xsi:type="Document">', '<Host xsi:type="Document">\n        <Runtimes>\n          <Runtime resid="Taskpane.Url" lifetime="long"/>\n        </Runtimes>');
  swap('<FunctionFile resid="Commands.Url"/>', '<FunctionFile resid="Taskpane.Url"/>');
  swap("<bt:Urls>", '<bt:Urls>\n        <bt:Url id="Taskpane.Url" DefaultValue="{{BASE_URL}}taskpane.html"/>');
  swap("</OfficeApp>", '  <ExtendedOverrides Url="{{BASE_URL}}shortcuts.json"/>\n</OfficeApp>');
  out = out.replace(/<Action xsi:type="ShowTaskpane">\s*<TaskpaneId>[^<]*<\/TaskpaneId>\s*<SourceLocation resid="([^"]+)"\/>\s*<\/Action>/g, (_, resid) => {
    const query = queries.get(resid);
    if (query === undefined) throw new Error(`kısayol manifesti: ${resid} bir bölme adresi değil`);
    return `<Action xsi:type="ExecuteFunction">\n                    <FunctionName>${goName(query)}</FunctionName>\n                  </Action>`;
  });
  if (out.includes('xsi:type="ShowTaskpane"')) throw new Error("kısayol manifesti: çevrilmemiş ShowTaskpane kaldı");
  return out;
}
