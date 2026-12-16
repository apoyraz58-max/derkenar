/**
 * Yedekten geri yükleme: veri tabanı kapalıyken çalışır (Electron ana süreci işçiyi durdurup
 * bunu çağırır). Önce mevcut veri tabanının kopyası alınır; seçilen dosya Künye veri tabanı
 * değilse hiçbir şey değiştirilmez.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SqliteStore } from "../veri/sqlite-depo.js";

/** Dosyanın Künye veri tabanı olduğu ve açılabildiği denetlenir (geçiş çalıştırılmaz). */
export function checkBackup(file: string): { items: number; schema: number } {
  const s = new SqliteStore({ path: file, migrations: [] });
  try {
    const v = s.schemaVersion;
    if (!v) throw new Error("Bu dosya bir Künye veri tabanı değil.");
    return { items: s.count("item"), schema: v };
  } finally {
    s.close();
  }
}

/** `source`: .sqlite dosyası ya da tam yedek klasörü (veri tabanı + ekler). */
export function restoreInto(dir: string, source: string): { previous: string } {
  const db = existsSync(join(source, "kunye.sqlite")) ? join(source, "kunye.sqlite") : source;
  checkBackup(db);
  const path = join(dir, "kunye.sqlite");
  const backupDir = join(dir, "yedekler");
  mkdirSync(backupDir, { recursive: true });
  const previous = join(backupDir, `kunye-geri-yukleme-oncesi-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`);
  if (existsSync(path)) {
    const cur = new SqliteStore({ path, migrations: [] });
    try {
      cur.backup(previous);
    } finally {
      cur.close();
    }
  }
  SqliteStore.restore(db, path);
  if (db !== source && existsSync(join(source, "ekler"))) copyTree(join(source, "ekler"), join(dir, "ekler"));
  return { previous };
}

export function copyTree(from: string, to: string): void {
  if (!existsSync(from)) return;
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const a = join(from, name);
    const b = join(to, name);
    if (statSync(a).isDirectory()) copyTree(a, b);
    else copyFileSync(a, b);
  }
}
