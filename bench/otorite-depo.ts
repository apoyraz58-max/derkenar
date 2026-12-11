/** Yerel, yapay SQLite ölçümü. Çalıştırma: npx tsx bench/otorite-depo.ts */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteStore } from "../desktop/veri/sqlite-depo.js";
import { AuthorityStore } from "../desktop/veri/otorite.js";
import { syncPair } from "../desktop/veri/esitleme.js";
import { legacyWorkId } from "../src/core/otorite/katalog.js";

const dir = mkdtempSync(join(tmpdir(), "kunye-otorite-olcum-"));
const results: { migration: number; sync: number }[] = [];
for (let i = 0; i < 5; i++) {
  const a = new SqliteStore({ path: join(dir, `a${i}.sqlite`), backupDir: dir });
  const b = new SqliteStore({ path: join(dir, `b${i}.sqlite`) });
  try {
    const store = new AuthorityStore(a);
    a.putMany(Array.from({ length: 1000 }, (_, j) => {
      const key = String(j).padStart(8, "0");
      return { kind: "work", key, data: { key, title: "Yapay " + j, creator: "Deneme", dateModified: "2026-12-11" } };
    }));
    const t0 = performance.now();
    const r = store.migrateWorks(1000);
    const t1 = performance.now();
    assert.equal(r.count, 1000);
    assert.ok(r.backup);
    const sync = syncPair(a, b);
    const t2 = performance.now();
    assert.equal(sync.written.b, 1000);
    assert.equal(b.count("work"), 1000);
    assert.equal(store.find("work", legacyWorkId("00000999"))?.data.titles[0]?.value, "Yapay 999");
    results.push({ migration: t1 - t0, sync: t2 - t1 });
  } finally { a.close(); b.close(); }
}
const median = (key: "migration" | "sync") => results.map((r) => r[key]).sort((a, b) => a - b)[2]!.toFixed(1);
console.log("1000 eser, 5 tur ortanca ms", { yedekVeTaşıma: median("migration"), ilkEşitleme: median("sync") });
