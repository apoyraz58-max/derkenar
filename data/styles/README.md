CSL styles and locales from https://github.com/citation-style-language/styles and
https://github.com/citation-style-language/locales, licensed under
Creative Commons Attribution-ShareAlike 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).

Künye change: in locales-tr-TR.xml the day of the text date form is "numeric"
(İSNAD writes "9 Eylül 2019").

Künye change: in isnad-dipnotlu.csl the inventor of a patent with an issuing
authority is printed in notes (the guide, s. 127, shows "Adem Kaya, …").

Künye change: in isnad-metinici.csl a names list carried "director" twice, which
printed the hazırlayan twice in book chapters; the duplicate is removed.

Künye change: in isnad-dipnotlu.csl the bibliography writes e-mail and text message
details without parentheses ("…hk. E-Posta 2 Eylül 2019, Alıcı Emrah Kaya.", guide s. 136-137).
- `isnad-dipnotlu.csl`: Mevzuat-Diğer (Resmî Gazete dışı yönerge, ilke vb.) dipnotta
  "Yükseköğretim Kurulu (2016)" biçiminde (kılavuz s. 122); kaynakça değişmedi
  ("Türkiye: Yükseköğretim Kurulu, 2016"). Dipnot için `legal-cites-note` makrosu eklendi.

- İki İSNAD stilinde mahkeme kararının tarihinden önce mahkeme adı yazılmaz: kılavuz
  "Yargıtay 11. Hukuk Dairesi (Yargıtay), K. 2019/1204 (22 Ağustos 2019)." der (s. 123); stil
  "(Yargıtay 22 Ağustos 2019)" yazıyordu (`issued` makrosu, `legal_case`).

## APA ve Chicago

`apa.csl` (APA Style 7th edition) ve `chicago-notes-bibliography.csl` (Chicago Manual of
Style 18th edition, notes and bibliography) citation-style-language/styles deposundan
değiştirilmeden alındı (CC BY-SA 3.0). Künye'nin İSNAD kuralları (a.mlf., b.y./y.y., çıktı
düzeltmeleri) bu stillerde uygulanmaz; muhakkik, nâşir, hazırlayan ve sadeleştiren editör
olarak okunur.

- İki İSNAD stilinde İngilizce "no date" kısaltması "n.d." yapıldı: ISNAD Citation Style 2nd
  Edition (İngilizce kılavuz) kısaltma tablosu "ts. → n.d." der. Künye İngilizce belgede
  b.y. → s.l., y.y. → s.n., a.mlf. → Id. yazar (aynı tablo).
- İki İSNAD stilinin İngilizce bölümüne tarih biçimi "16 April 2019" ve "Access" terimi eklendi
  (İngilizce kılavuz: "Kur’ân Yolu (Access 16 April 2019), al-Baqara 2/12.").
- İki İSNAD stilinin İngilizce bölümünde kanun maddesi kısaltması "art." (İngilizce kılavuz: md. → art.).

- `isnad-dipnotlu.csl` sözlük atıflarında `sub-verbo` ile iletilen maddeyi
  kayıtlı madde yerine yazar. Kaynakça sözlüğün künyesini korur (s. 98-100).
