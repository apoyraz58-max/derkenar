import { catalogIdOfItem, manifestationIdOf } from "../../../../src/core/otorite/katalog.js";
import { externalFromUrl, idFromExternal } from "../../../../src/core/otorite/sahis.js";
import type { Item } from "../../../../src/core/zotero.js";
import { h } from "./dom.js";

// Yalnız gösterilen sonuçlar için hesaplanır. Depoya kayıt oluşturmaz.
export function personIdentity(source: string): HTMLElement | null {
  const external = externalFromUrl(source);
  const id = external && idFromExternal([external]);
  return id ? h("div", { class: "muted small" }, "Şahıs kimliği ", h("code", {}, id)) : null;
}

export function editionIdentity(item: Item): HTMLElement | null {
  const no = item.itemType === "book" && catalogIdOfItem(item.fields.extra);
  return no ? h("div", { class: "muted small" }, "Baskı kimliği ", h("code", {}, manifestationIdOf(no))) : null;
}
