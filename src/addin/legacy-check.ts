/** Dedicated short-lived worker. Reads only local data. No Office API or network. */
import { payload, redundant, safePackage } from "../core/legacycleanup.js";
import { unpackLibrary } from "../core/librarycopy.js";
import type { Snapshot } from "../core/snapshots.js";
import * as store from "./store.js";

async function verify(xml: string, owner: string) {
  const copy = unpackLibrary(xml);
  if (!copy || copy.deleted?.length || (await store.getMeta("libraryId")) !== owner) return false;
  const today = new Date().toISOString().slice(0, 10);
  const daily = (await store.getMeta<Snapshot[]>("snapshots"))?.find((s) => s.reason === "daily" && s.saved.startsWith(today));
  const disk = daily && unpackLibrary(daily.packed);
  if (!disk || !redundant(copy, { ...disk, owner })) return false;
  const [items, collections, searches, tagColors] = await Promise.all([
    store.loadItems(),
    store.loadCollections(),
    store.loadSearches(),
    store.getMeta<{ tag: string; color: string }[]>("tagColors"),
  ]);
  return redundant(copy, { items, collections, searches, tagColors: tagColors ?? [], owner });
}

let expected: string | undefined;
self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      self.postMessage(!!expected && safePackage(data.file, data.id, expected));
      return;
    }
    expected = payload(data.xml);
    self.postMessage(!!expected && (await verify(data.xml, data.owner)));
  } catch {
    self.postMessage(false);
  }
};
