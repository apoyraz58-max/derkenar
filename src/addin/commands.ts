/**
 * Function file required by the ribbon. Every Künye command opens the pane; the Vefeyât
 * Tercihler menus (Kısaltma, Ad biçimi, Tarih biçimi, Kapsam, Denetim) store one document
 * setting each without opening it.
 */
import { registerSettingCommands } from "../../vefeyat/src/addin/actions.js";

Office.onReady(() => registerSettingCommands());
