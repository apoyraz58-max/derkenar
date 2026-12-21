/**
 * The release channel this build belongs to (scripts/build.mjs, docs/SURUM.md).
 * "deneme" is the test channel: a separate add-in with its own library
 * database, so a test build can never upgrade or damage the stable library.
 */
declare const __CHANNEL__: string;
declare const __DATA_BASE__: string;

export const CHANNEL: "kararli" | "deneme" = typeof __CHANNEL__ === "string" && __CHANNEL__ === "deneme" ? "deneme" : "kararli";
export const IS_TEST = CHANNEL === "deneme";
/** Where the built-in data (data/) is served from: "" (beside the pane) or the stable build's ("../"). */
export const DATA_BASE = typeof __DATA_BASE__ === "string" ? __DATA_BASE__ : "";
