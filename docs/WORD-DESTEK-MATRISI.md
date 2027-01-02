# Word destek matrisi (W1.07)

Her Office.js çağrısının gereksinim kümesi ve platform durumu. **Durum sütunları yalnız gerçek
denemeyle değişir**; deneme `docs/GERCEK-WORD-KONTROL.md`'ye sürüm, yapı numarası ve tarihle
yazılır. "Küme" sütunu Microsoft'un gereksinim kümesi belgesine göre beklenen durumdur
(<https://learn.microsoft.com/office/dev/add-ins/reference/requirement-sets/word/word-api-requirement-sets>),
denenmiş sonuç değildir.

W1.07 başlanmadı: matrisin Evre 1 özellikleri (atıf, kaynakça, dipnot okuma, CustomXML,
paylaşılan çalışma zamanı) bu pakette doldurulacak. Aşağıdaki tablo Evre 2'de eklenen çağrılarla
başlar (CLAUDE.md: her yeni çağrı buraya yazılır).

Kısaltmalar: **2016/2019/2021** tek seferlik satın alınan Windows sürümleri (kümeleri sabittir),
**M365** Microsoft 365 Windows, **Mac** Microsoft 365 Mac, **Online** Word web.
Durum: çalışır · sınırlı · yok · denenmedi.

## Evre 2 (W2.01–W2.05) çağrıları

| Özellik | Çağrı | Küme | Küme beklentisi 2016/2019/2021 | M365 | Mac | Online | Künye'nin davranışı küme yoksa |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pusula "Bölümleri oku", görev bölümü, iç gönderme hedefleri | `Body.paragraphs`, `Paragraph.styleBuiltIn`, `Paragraph.style`, `Range.expandTo`, `Paragraph.getRange` | WordApi 1.3 | var (beklenen) | denenmedi | denenmedi | denenmedi | Hata iletisi: "başlıkları okuyamıyor (WordApi 1.3 gerekli)" |
| Bölümdeki dipnot ve sonnot sayısı | `Range.footnotes`, `Range.endnotes` | WordApi 1.5 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Yalnız metin içi atıfların bölümü bulunur; ileti "dipnotları bölümlere ayıramıyor" |
| Gizli yer imi (görev bağı, gönderme hedefi) | `Range.insertBookmark`, `Range.getBookmarks`, `Document.getBookmarkRangeOrNullObject`, `Document.deleteBookmark` | WordApi 1.4 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Görev yer imsiz kaydedilir ve bunu söyler; "Git" devre dışı, açıklamalı |
| İç gönderme alanı ekleme | `Range.insertField` (`Ref`, `PageRef`, `NoteRef`), `NoteItem.reference` | WordApi 1.5 | yok (beklenen) | kullanıcı denemesi (2026-12-17, Windows M365): dipnot numarası alanı yazıldı; sayfa/metin alanı ve `\h` bağlantısı denenmedi | denenmedi | denenmedi | "Alan ekleyemiyor (WordApi 1.5)"; Word'ün Başvurular → Çapraz Başvuru komutu önerilir, Künye onları da doğrular |
| İç gönderme hedefine gitme | `NoteItem.reference.select`, `Range.select` | WordApi 1.5 (dipnot), 1.1 (başlık, resim yazısı) | dipnotta yok (beklenen), başlıkta var | denenmedi | denenmedi | denenmedi | "Dipnotlara gidemiyor (WordApi 1.5)"; başlığa gitme çalışır |
| İç göndermeleri okuma ve doğrulama | `Body.fields`, `Field.code`, `Field.result` | WordApi 1.4 | yok (beklenen) | denenmedi | denenmedi | denenmedi | "Alanları okuyamıyor (WordApi 1.4)" |
| İç göndermeleri güncelleme | `Field.updateResult` | WordApi 1.5 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Güncellemeden yalnız doğrular; Ctrl+A, F9 önerilir |
| Önceki dipnotun kaynağı (`>onceki`) | `NoteItem.reference.compareLocationWith`, `Body.getRange("Whole").compareLocationWith` | WordApi 1.5 (notlar), 1.3 (karşılaştırma) | yok (beklenen) | denenmedi | denenmedi | denenmedi | "Dipnotların yerini okuyamıyor"; Atıf sekmesindeki son kaynak önerilir |
| Istılah: terim yazımı denetimi ve yer gösterme (W3.05) | `Body.text`, `NoteItem.body.text`, `Body.search` ve `NoteItem.body.search` (`matchCase: false`, `matchPrefix: true`), `Range.select` | WordApi 1.1 (+1.5 dipnotlar) | var (beklenen; dipnotlar yok) | denenmedi | denenmedi | denenmedi | Dipnotsuz sürümde yalnız ana metin taranır ve gösterilir; belge metni değiştirilmez |
| Istılah: önizlemeli toplu yazım değiştirme (W3.05) | `Body.search` ve `NoteItem.body.search` (`matchCase: true`, `matchWholeWord: true`), `Range.parentContentControlOrNullObject`, `Range.insertText(…, "Replace")` | WordApi 1.1 (+1.3 `parentContentControlOrNullObject`, +1.5 dipnotlar) | var (beklenen; dipnotlar yok) | denenmedi | denenmedi | denenmedi | Yalnız kullanıcı seçip onaylayınca; DERKENAR etiketli denetimlerin içi atlanır; Geri Al ile geri alınır |
| Istılah: seçili metni denetleme ve seçimde değiştirme (W3.05) | `Document.getSelection`, `Range.text`, `Range.isEmpty`, `Range.search`, `Range.insertText(…, "Replace")` | WordApi 1.1 (+1.3 `isEmpty`) | var (beklenen) | denenmedi | denenmedi | denenmedi | Seçim denetimden sonra değişmişse değiştirmez ve söyler |
| Istılah: terime atıfta seçimin sonundaki boşluğu atlama (W3.05) | `Document.getSelection`, `Range.search`, `Range.select` | WordApi 1.1 | var (beklenen) | denenmedi | denenmedi | denenmedi | Yapılamazsa atıf seçimin sonuna, boşluktan sonra eklenir |
| Kitap adları: italik denetimi ve italik yapma (W3.07) | `Body.search`, `NoteItem.body.search`, `Document.getSelection`, `Range.search`, `Range.font.italic`, `Range.parentContentControlOrNullObject` | WordApi 1.1 (+1.3 `parentContentControlOrNullObject`, +1.5 dipnotlar) | yazılış denetimi var, italik yok (beklenen) | denenmedi | denenmedi | denenmedi | İtalik okunamazsa yazılış denetimi yine çalışır, özet satırında söylenir |
| Seçili atfa kaynak ekleme (W2.06) | `Range.contentControls`, `Range.footnotes`, `Range.endnotes`, `ContentControl.select` | WordApi 1.1 (+1.5 dipnotlar) | var (beklenen; dipnot numarası seçimi yok) | denenmedi | denenmedi | denenmedi | Seçim tanınmazsa atıf her zamanki gibi yeni eklenir |
| Kavram dizini: sayfa numaraları (W3.05) | `Range.pages`, `Page.index`, `NoteItem.reference` | WordApiDesktop 1.2 (+1.5 dipnotlar) | yok (beklenen) | denenmedi | denenmedi | yok (beklenen) | Kavramlar taranır, dizin düğmesi kapalıdır ve nedeni yazar |
| Kavram dizini: dizini yazma ve kaldırma (W3.05) | `Body.insertParagraph`, `Paragraph.insertParagraph`, `Range.expandTo`, `Range.insertContentControl`, `ContentControl.insertParagraph("Before")`, `ContentControl.insertBreak`, `ContentControl.delete(false)` | WordApi 1.1 (+1.3 `expandTo`) | var (beklenen) | denenmedi | denenmedi | denenmedi | Sayfa sonu eklenemezse dizin metnin bittiği sayfada başlar |
| Elle yazılmış gönderme taraması, seçme | `Body.text`, `NoteItem.body.text`, `Body.search` | WordApi 1.1 (+1.5 dipnotlar) | var (beklenen; dipnotlar yok) | denenmedi | denenmedi | denenmedi | Dipnotsuz sürümde yalnız ana metin taranır |
| Künye Komut penceresi | bölme içi HTML; Word çağrısı yok | — | — | denenmedi | denenmedi | denenmedi | — |
| Künye Komut'u belgeden açma | Atıf kısayolu (Alt+Shift+Z) iki kez; yalnız klavye kısayolu manifesti | SharedRuntime 1.1, KeyboardShortcuts 1.1 | yok | denenmedi | denenmedi | yok (kısayol desteklenmez) | Bölmede Ctrl+K (F6 ile bölmeye geçilir) |
| Atıftan sonra metne dönme (W2.06) | `Document.activeWindow`, `Window.activate`, `Window.setFocus`, `NoteItem.reference.getRange` | WordApiDesktop 1.4 (+1.5 dipnot) | yok (beklenen) | denenmedi | denenmedi | yok (beklenen) | Klavye pencerede kalır, imleç önceki gibi dipnotta; F6 |
| Dergi şablonu: paragraf biçimini okuma ve yazma (W6.02) | `Paragraph.font`, `alignment`, `lineSpacing`, `spaceBefore/After`, `firstLineIndent`, `leftIndent`, `rightIndent`; `styleBuiltIn` (okuma; Normal'e döndürmede yazma), `tableNestingLevel`, `isListItem` | WordApi 1.1 (+1.3) | yok (beklenen; 1.3 gerekir) | denenmedi | denenmedi | denenmedi | "Paragraf biçimlerini okuyamıyor (WordApi 1.3 gerekli)" |
| Dergi şablonu: dipnot stili, Başlık 1–3 stilleri ve dipnotların sayımı (W6.02) | `Document.getStyles`, `StyleCollection.getByNameOrNullObject`, `Style.font`, `Style.paragraphFormat`, `Body.footnotes/endnotes` | WordApi 1.5 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Elle ayarlanacak punto yazılır; dipnotların sayılamadığı bildirilir |
| Dergi şablonu: ana metin, öz, abstract ve kaynakça stilleri (W6.02) | `Document.addStyle`, `Paragraph.style` (yazma), `Style.font`, `Style.paragraphFormat` | WordApi 1.5 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Stil oluşturulmaz, biçim paragrafa yazılır |
| Dergi şablonu: dipnotların kendi biçimi (W6.02) | `NoteItem.body.paragraphs` ve paragraf biçimi | WordApi 1.5 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Elle ayarlanacak punto yazılır |
| Dergi şablonu: karışık yazı tipli paragrafta kelime kelime yazma (W6.02) | `Paragraph.getTextRanges`, `Range.font` | WordApi 1.3 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Komut açıklamayla durur |
| Dergi şablonu: giriş sayfası (W6.02) | `Paragraph.insertParagraph`, `Body.insertParagraph`, `Paragraph.insertBreak`, `Paragraph.insertTable`, `styleBuiltIn` | WordApi 1.1 (+1.3) | yok (beklenen; 1.3 gerekir) | denenmedi | denenmedi | denenmedi | "Paragraf biçimlerini okuyamıyor (WordApi 1.3 gerekli)" |
| Dergi şablonu: üst ve alt yazılar (W6.02) | `Section.getHeader/getFooter`, `Body.clear`; sayfa numarası `Range.insertField`; ilk/çift sayfa ayrımı `PageSetup.differentFirstPageHeaderFooter`, `oddAndEvenPagesHeaderFooter` | WordApi 1.1; 1.5; WordApiDesktop 1.3 | kısmen (beklenen) | denenmedi | denenmedi | denenmedi (alan ekleme beklenmez) | Yazılamayan üst yazı ve sayfa numarası adıyla, elle yapılacak yoluyla yazılır |
| Dergi şablonu: eklenen girişi kaldırma (W6.02) | `Range.insertBookmark`, `Document.getBookmarkRangeOrNullObject`, `deleteBookmark`, `Range.paragraphs/tables`, `Paragraph.delete`, `Table.delete` | WordApi 1.4 | yok (beklenen) | denenmedi | denenmedi | denenmedi | Giriş eklenir, sonradan kendiliğinden kaldırılamadığı bildirilir |
| Dergi şablonu: şablonun kendisine yerleştirme (W6.02) | `Office.Document.getFileAsync` (Compressed), `Application.createDocument`, `DocumentCreated.open` | File 1.1; WordApi 1.3 | kısmen (beklenen; indirme bağlantısı) | denenmedi | denenmedi | kısmen (beklenen) | Yeni belge açılamazsa hazırlanan .docx indirilir; belge okunamazsa açıklamayla durur |
| Dergi şablonu: kenar boşluğu ve kâğıt (W6.02) | `Section.pageSetup` | WordApiDesktop 1.3 | yok (beklenen) | denenmedi | denenmedi | yok (beklenen) | Elle ayarlanacak değerler yazılır |

Notlar:

- Gizli yer imi adları `_Kunye_` (gönderme hedefi) ve `_KunyeG_` (görev) ile başlar; alt çizgi
  ile başlayan adlar Word'ün Yer İmi listesinde "Gizli yer imleri" işaretlenmedikçe görünmez.
- `Range.getBookmarks(true, false)`: gizli yer imleri dahil, aralığa yalnız bitişik olanlar hariç.
- Görev yer imleri "Düz metne çevir"de atıf durumu silinirse silinir; gönderme hedefleri kalır
  (Word alanları onlara bağlıdır).
