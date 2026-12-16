/** Node'da iş yükünün başvuru çıktısı: kabukların özeti bununla karşılaştırılır. */
import { readFileSync } from "node:fs";
import { runWorkload } from "../ortak/is-yuku.js";

const dir = `${process.cwd()}/data/styles/`;
const style = readFileSync(dir + "isnad-dipnotlu.csl", "utf8");
const locales = (l: string) => { try { return readFileSync(`${dir}locales-${l}.xml`, "utf8"); } catch { return undefined; } };
console.log(JSON.stringify(runWorkload(style, locales, `node ${process.version}`, () => performance.now())));
