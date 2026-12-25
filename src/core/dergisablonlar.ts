/**
 * Künye ile gelen dergi şablonları (data/dergi-sablon/). scripts/dergi-sablon.mjs üretir; elle
 * değiştirilmez. Dosyalar dergilerin kendi sayfalarında yazarlara sunduğu makale şablonlarıdır.
 */
export interface BuiltinTemplate {
  readonly file: string;
  /** Start of the file's SHA-256: a renewed template is fetched again. */
  readonly hash: string;
  /** The day it was taken from the journal's page. */
  readonly date: string;
  /** Which of the journal's templates, when there are several. */
  readonly label?: string;
  readonly note?: string;
}

export const TEMPLATES: Readonly<Record<string, readonly BuiltinTemplate[]>> = {
  akif: [{ file: "akif.docx", hash: "0ecb9abd3941", date: "2026-12-23" }],
  amailad: [{ file: "amailad.docx", hash: "2be765a67c45", date: "2026-12-23" }],
  artukluakademi: [{ file: "artukluakademi.docx", hash: "810bd827fde9", date: "2026-12-23", label: "Türkçe makale" }, { file: "artukluakademi-2.docx", hash: "0a55f1048752", date: "2026-12-23", label: "Arapça makale" }],
  atebe: [{ file: "atebe.docx", hash: "b14411a2c165", date: "2026-12-23" }],
  beuifd: [{ file: "beuifd.docx", hash: "01a5449cecf0", date: "2026-12-23" }],
  bozifder: [{ file: "bozifder.docx", hash: "58cc8d0da3e3", date: "2026-12-23", label: "Türkçe makale" }, { file: "bozifder-2.docx", hash: "422cf1187755", date: "2026-12-23", label: "İngilizce makale" }, { file: "bozifder-3.docx", hash: "1be323399057", date: "2026-12-23", label: "Arapça makale" }],
  cuid: [{ file: "cuid.docx", hash: "0fca1c74c47a", date: "2026-12-22", label: "Türkçe makale" }, { file: "cuid-2.docx", hash: "6450d6e615c3", date: "2026-12-22", label: "Arapça makale" }],
  cuilah: [{ file: "cuilah.docx", hash: "0d2f0c6c6a15", date: "2026-12-23" }],
  da: [{ file: "da.docx", hash: "078b37d8e1b7", date: "2026-12-23" }],
  ded: [{ file: "ded.docx", hash: "55d2827d19f7", date: "2026-12-23" }],
  dergiabant: [{ file: "dergiabant.docx", hash: "1d147ea6117d", date: "2026-12-23", label: "Türkçe makale" }, { file: "dergiabant-2.docx", hash: "df9d93240e7e", date: "2026-12-23", label: "Arapça makale" }],
  deuifd: [{ file: "deuifd.docx", hash: "787e4246a0cf", date: "2026-12-23" }],
  did: [{ file: "did.docx", hash: "d93e540011f9", date: "2026-12-23", note: "Derginin eski .doc dosyasından .docx biçimine çevrildi" }],
  duid: [{ file: "duid.docx", hash: "6a03b819b1b6", date: "2026-12-23", label: "Araştırma makalesi" }, { file: "duid-2.docx", hash: "ae9cfcdc6c1c", date: "2026-12-23", label: "Kitap incelemesi" }],
  eskiyeni: [{ file: "eskiyeni.docx", hash: "e0c0d187a568", date: "2026-12-23" }],
  esoguifd: [{ file: "esoguifd.docx", hash: "51f753838383", date: "2026-12-23" }],
  firatilahiyat: [{ file: "firatilahiyat.docx", hash: "32cd81e3891f", date: "2026-12-23" }],
  gifad: [{ file: "gifad.docx", hash: "5916de1e7d71", date: "2026-12-23" }],
  hadith: [{ file: "hadith.docx", hash: "dce3f9aed435", date: "2026-12-23" }],
  hid: [{ file: "hid.docx", hash: "5edcde009633", date: "2026-12-23" }],
  ihad: [{ file: "ihad.docx", hash: "559eeea98747", date: "2026-12-23" }],
  ihya: [{ file: "ihya.docx", hash: "d75057aeb976", date: "2026-12-23" }],
  ilak: [{ file: "ilak.docx", hash: "4e8d7ca22afc", date: "2026-12-23" }],
  ilted: [{ file: "ilted.docx", hash: "0c24dd643bae", date: "2026-12-23" }],
  imad: [{ file: "imad.docx", hash: "94d261333bf5", date: "2026-12-23" }],
  islamiilimler: [{ file: "islamiilimler.docx", hash: "0eb3e21b90b1", date: "2026-12-23" }],
  kaderdergi: [{ file: "kaderdergi.docx", hash: "a00b5bfe65cf", date: "2026-12-23" }],
  kiid: [{ file: "kiid.docx", hash: "f4d8323d6a03", date: "2026-12-23" }],
  ksuifd: [{ file: "ksuifd.docx", hash: "a4a9ab16499f", date: "2026-12-23" }],
  marife: [{ file: "marife.docx", hash: "e28bf952ed8f", date: "2026-12-23" }],
  marifetname: [{ file: "marifetname.docx", hash: "15860ce87e59", date: "2026-12-23" }],
  maruifd: [{ file: "maruifd.docx", hash: "450af3f1d106", date: "2026-12-23" }],
  mediad: [{ file: "mediad.docx", hash: "9727ca2b789b", date: "2026-12-23" }],
  milel: [{ file: "milel.docx", hash: "cdd07dfb936e", date: "2026-12-22" }],
  mizan: [{ file: "mizan.docx", hash: "c64d7b575cb3", date: "2026-12-23" }],
  mutefekkir: [{ file: "mutefekkir.docx", hash: "a2a0fbd094e9", date: "2026-12-23" }],
  oksident: [{ file: "oksident.docx", hash: "67bb618fd2c8", date: "2026-12-23" }],
  paudiv: [{ file: "paudiv.docx", hash: "6b607cb22169", date: "2026-12-23" }],
  rid: [{ file: "rid.docx", hash: "2e12c5c5aea8", date: "2026-12-23" }],
  sakaifd: [{ file: "sakaifd.docx", hash: "934e854c2238", date: "2026-12-23", label: "Türkçe makale, yazar bilgisi yok" }, { file: "sakaifd-2.docx", hash: "b2841ede8f9a", date: "2026-12-23", label: "Türkçe makale, yazar bilgisi var" }, { file: "sakaifd-3.docx", hash: "14c17e9137ed", date: "2026-12-23", label: "İngilizce makale, yazar bilgisi yok" }, { file: "sakaifd-4.docx", hash: "a4f191443aa7", date: "2026-12-23", label: "İngilizce makale, yazar bilgisi var" }],
  sarkiat: [{ file: "sarkiat.docx", hash: "a86ea8b2c9b5", date: "2026-12-23" }],
  sirnakifd: [{ file: "sirnakifd.docx", hash: "637ec418a1f7", date: "2026-12-23" }],
  tader: [{ file: "tader.docx", hash: "3823346be96f", date: "2026-12-23" }],
  takrir: [{ file: "takrir.docx", hash: "d3827a4157c9", date: "2026-12-22" }],
  tetkik: [{ file: "tetkik.docx", hash: "9b2b1ec7b309", date: "2026-12-23" }],
  tid: [{ file: "tid.docx", hash: "426d1285e15f", date: "2026-12-23", label: "Yazar bilgisi yok" }, { file: "tid-2.docx", hash: "04d23f89296d", date: "2026-12-23", label: "Yazar bilgisi var" }],
  tudear: [{ file: "tudear.docx", hash: "6238c2825006", date: "2026-12-23" }],
  uluid: [{ file: "uluid.docx", hash: "f66585d52ce4", date: "2026-12-23" }],
  usul: [{ file: "usul.docx", hash: "7f380ce734d7", date: "2026-12-23" }],
  vanid: [{ file: "vanid.docx", hash: "b067681c3a59", date: "2026-12-22" }],
  yaduitmed: [{ file: "yaduitmed.docx", hash: "4e69ec2dfe27", date: "2026-12-23" }],
  ydoguilaf: [{ file: "ydoguilaf.docx", hash: "0c54de0c2a49", date: "2026-12-23" }],
};
