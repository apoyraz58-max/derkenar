# Değişiklikler

## 0.5.0-beta.3.47 — Dergi değişince önceki derginin stilleri kalmaz

- **Şablonun kendisine yerleştir:** makale başka bir derginin şablonunda yazılmışsa o derginin stilleri yeni
  belgede kalmaz. Ana metin ve kaynakça Künye'nin yeni derginin biçimindeki stillerine, başlıklar Word'ün kendi
  başlık stillerine geçer; kullanılmayan eski stiller ve eski üst/alt yazılar dosyadan çıkar. Yazarın italiği,
  Arapçanın yazı tipi ve puntosu korunur. Sonuç listesinde "Önceki stiller" satırı bunu denetler.
- **Açık belgede biçimlendirme:** yeni dergi bir ölçüyü (paragraf aralığı, girinti, iki yana yaslama …) söylemiyorsa önceki derginin
  yazdığı değer kalmaz, metnin ilk dergiden önceki hâline döner. Yalnız "Normal" stili isteyen dergide Künye
  stilleri kaldırılır. Bu, belgeye ilk derginin bu sürümden sonra uygulandığı durumda çalışır.
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.46 — Müellif adında "Tümünü değiştir"; ma‘rifet → mârifet

- Vefeyât → İsim yazımı: seçili adda **Değiştir**'e basınca aynı adın belgede kaç yerde daha farklı yazıldığı
  (dipnotlar dahil) ve yazımları söylenir ve **Tümünü değiştir** tek dokunuşla sunulur; **Kalsın** denirse yalnız seçili yer değişmiş olur.
  Künye'nin kendi atıfları sayılmaz: onlar kütüphanedeki kayıttan yazılır.
- Düzeltme: "ma‘rifet" gibi ayınlı yazılan ve DİA'da yalnız eser ya da tamlama başlığında öyle geçen kelimede
  "uymayan kelime yok" deniyordu. Artık DİA maddesinin yazımı (mârifet) önerilir. İ‘câz ile îcâz ayrı kalır.
- Tırnaktaki tek kelime (“ma‘rifet”) alıntı sayılmaz. Çeviri yazılı "maʿrifeti" (eser adında olabilir) toplu
  değiştirmede işaretsiz gelir.
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.45 — Kitap adları: bütün belgede say ve tümünü değiştir

- Seçili kitap adı denetlenince altında **Bütün belgede** bölümü çıkar: kaç yerde geçtiği, kaçının yazılışının
  farklı olduğu, kaçının italik olmadığı. **Tümünü değiştir** ve **Tümünü italik yap** dipnotlarda da çalışır.
- Yazılışı uygun olup öbür biçimde yazılanlar (Fetḥu’l-ḳadîr / Fethu’l-kadîr) işaretsiz listelenir; belgede tek
  biçim kullanmak isteyen işaretler.
- Düğmeye basmadan, seçim izlenerek denetlenen adda sayım kendiliğinden yapılmaz; **Bütün belgede say ve değiştir** ile yapılır.
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.44 — Terimler: bütün belgede say ve tümünü değiştir

- Seçili kelime denetlenince altında **Bütün belgede** bölümü çıkar: kelimenin kaç yerde geçtiği, kaçının
  yazılışının farklı olduğu ve çekimli biçimleri. **Tümünü değiştir** hepsini DİA yazımına çevirir.
- Seçimdeki kelime değiştirildikten sonra sayı yenilenir. Tırnak içinde de geçen yazılış işaretsiz gelir;
  Künye'nin yazdığı atıflar ve kaynakça değişmez.
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.43 — Kitap adı önerisinde cilt ve sayfa

- Düzeltme: kütüphanede adı "et-Takrîr, 1/11" gibi yeriyle kayıtlı eser, metindeki "et-Takrîr" yerine
  cilt ve sayfasıyla öneriliyordu. Yer artık adın parçası sayılmaz.
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.42 — Terimler: yazımı uygun ya da maddesi olmayan kelimede de atıf

- Seçilen kelime çekimliyse de DİA maddesi bulunur; terim sayılmayan maddeler de çıkar (Nahiv).
- DİA'da maddesi olmayan kelimede (mef‘ûl) kısa tanımında o kelime geçen maddeler gösterilir; **Sözlükte ara**
  ile bulunan başka bir maddeye de atıf yapılır.
- Tanımlı dipnotun kalıbı: Delâlet, “zihnin … mantık ve fıkıh terimi” olarak tanımlanır. Ayrıntılı bilgi için bk. …
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.41 — Kitap adları: transkripsiyonlu adlar ve seçimi izleme; kavram tanımı

- Düzeltme: transkripsiyonlu kitap adı (Fetḥu’l-ḳadîr) karşılaştırılmadan "uygun" sayılıyordu. Artık
  transkripsiyonlu hâliyle karşılaştırılır; farklıysa işaretsiz öneri çıkar.
- Seçili metin denetlenince yazılışı uygun bulunan ad da, ölçüsüyle birlikte görünür. **Bunu yaz** ile
  adın öbür biçimine geçilir (Fetḥu’l-ḳadîr ↔ Fethu’l-kadîr).
- Seçili metin bir kez denetlendikten sonra, Kitap adları açıkken seçtiğiniz her yeni ad düğmeye basmadan
  denetlenir; dipnotta da. Bütün belge denetlenmişse liste yerinde kalır.
- Arapça kitap adlarında yalnız ilk kelime ve özel adlar büyük önerilir: Keşfü’z-zunûn, Ahkâmü’l-Kur’ân
  (DİA'nın madde başlığındaki Keşfü’z-Zunûn değil). Metinde yalnız bu bakımdan farklı olan ad işaretsiz bildirilir.
- Denetim → Terimler'de her maddenin yanında **Tanımıyla dipnot ekle**: dipnota DİA'nın kısa tanımını tırnak
  içinde, ardından "Ayrıntılı bilgi için bk." ile maddenin atfını sayfa aralığıyla yazar. Tanım yalnız
  DİA'dan gelir; DİA'da tanım yoksa düğme çıkmaz. Dipnotlu stillerde çalışır.
- Yeniden kurulum gerekmez.

## 0.5.0-beta.3.40 — Kitap adlarını sağ tıktan ve dipnotta denetleme

- Sağ tık → Künye → **Kitap adlarını denetle**: seçili metni, seçim yoksa bütün belgeyi denetler.
- Word, dipnotun sağ tık menüsünü eklentilere açmıyor. Bu yüzden Terimleri denetle ve Kitap adlarını
  denetle üst şeritte **Diğer Denetimler** altında da var; dipnotta seçili metinde de çalışır.
  Kütüphaneyi Denetle de bu menüye taşındı.
- Yalnız kitabın adı seçilince tek kelimelik ve küçük harfli yazım da tanınır (hidaye → Hidâye).
- Yeni komutların gelmesi için Künye'nin yeniden kurulması gerekir; kütüphane ve belgeler etkilenmez.

## 0.5.0-beta.3.39 — Kitap adları denetimi

- Denetim sekmesinde **Kitap adları**: metinde geçen kitap adlarını DİA yazımıyla karşılaştırır
  (Keşfüz-zunun → Keşfü’z-Zunûn). Ek korunur.
- Yaklaşık 14 bin ayrı ad tanınır: DİA'nın eser maddeleri, şahıs maddelerinin kısa tanımlarında geçen
  eserler, Şamile ve OpenITI kataloğundaki 11.361 eser ve sizin kayıtlarınız. DİA'da olmayan ad DİA
  usulüyle yazılır (Fethu’l-bârî).
- Kitap Şamile'de daha uzun adla geçiyorsa DİA'daki ad ile Şamile'deki tam ad arasında seçim yaparsınız;
  **Önerilen ad** ile hangisinin önce geleceğini belirlersiniz.
- İtalik yazılmamış kitap adlarını listeler, istediklerinizi italik yapar; ek italik olmaz.
- Yalnız işaretledikleriniz değişir. Kitap adı olduğu kesin olmayan yerler işaretsiz gelir;
  **Böyle kalsın** dediğiniz ad o belgede bir daha bildirilmez.
- Atıf yaptığınız kaydın adı DİA'dan farklıysa bildirilir, kayıt değiştirilmez.

## 0.5.0-beta.3.38 — Katalogda alan süzgeci

- Atıf sekmesinde katalog sonuçlarının üstünde **Alanlar**: istemediğiniz bilim alanlarını gizlersiniz.
  **İlahiyat ve beşerî bilimler** düğmesi tıp, fen–mühendislik ve tarım kayıtlarını birden gizler.
  Kapalı gelir; seçiminiz hatırlanır, Künye Komut'ta da geçerlidir.
- Kaç sonucun gizlendiği yazılır; **Bu aramada göster** ile o arama için geri gelir.
- Alan, dergi adından ve başlıktan tahmin edilir. Emin olunamayan kayıt gizlenmez.

## 0.5.0-beta.3.37 — a.mlf. ön ekle birlikte

- Aynı müellifin ikinci eserine ön ek konunca a.mlf. artık kaybolmaz: "…, 45. Ayrıca bk. a.mlf., …".
  Ön ekte başka bir kişinin adı geçiyorsa karışmasın diye müellifin adı yazılır.
- Ön eke elle "a.mlf." yazılınca müellifin adı ardından bir daha yazılmaz.
- Önizleme ve atfın belgeye ilk yazılışı da a.mlf. gösterir; önceden güncellemeye kadar tam ad görünüyordu.

## 0.5.0-beta.3.36 — Var olan atfa kaynak ekleme, nokta ve noktalı virgül

- Bir Künye atfının metni (ya da dipnot numarası) seçiliyken veya imleç atıftan ayrılmışken
  **Atfa ekle** artık "imleç konumu değişti" hatası vermez; kaynak o atfa eklenir.
- Aynı dipnottaki ikinci kaynağa ön ek konunca aradaki işareti Künye seçer: ön ek yeni cümle açıyorsa
  nokta ve büyük harf ("…, 45. Ayrıca bk. …"), önceki kaynağı sürdürüyorsa noktalı virgül
  ("…, 45; nakleden …", "Bk. …; ayrıca bk. …"). Ön ekin altındaki **Otomatik / Nokta / Noktalı virgül**
  ile değiştirilir. Daha önce yazılmış atıflar, ön ekini değiştirmedikçe olduğu gibi kalır.

## 0.5.0-beta.3.35 — Kavramlara atıf, ayınlı yazımlar

- Terimler: her DİA maddesinin altında **Atıf yap** düğmesi. İmlecin bulunduğu yere (seçili kelime
  varsa hemen ardına) maddeye, DİA'daki cilt ve sayfa aralığıyla atıf ekler.
- "ta‘rîf" gibi, DİA'nın düz yazdığı (tarif) ayınlı ya da hemzeli kelimeler de listelenir. Bütün
  belge denetlenirken bunlar en altta ve işaretsizdir; tek kelime seçip denetleyince işaretli gelir.
  Başka bir terim olabilecekler (câmi‘ / cami, i‘câz / îcâz) önerilmez.

## 0.5.0-beta.3.34 — Şablona yerleştirmede kapak, anahtar kelimeler ve uyarılar

- Şablonda anahtar kelimelere yer ayrılmamışsa **Anahtar Kelimeler** Öz'ün, **Keywords** Abstract'ın
  altına yazılır; artık ikisi birlikte Giriş'in üstünde kalmaz.
- Makalenizin Türkçe ve İngilizce adı, şablonun kapağındaki örnek adın yerine de yazılır.
- Şablonun yazara yönelik kırmızı açıklamaları ("Sn. Hocam…") ve sondaki "Önemli Uyarılar" listesi
  kopyadan çıkarılır; sonuçta kaç satırın çıkarıldığı yazar. Henüz doldurmadığınız bir bölümün
  altındaki açıklama kalır.
- Makalede yazar kimliği istemeyen dergilerde (ör. Cumhuriyet İlahiyat) adınız, ona bağlı dipnot ve
  dosya özelliklerindeki ad kopyadan çıkarılır ve bu size söylenir. Özgün makaleniz değişmez.
- Makalenin özü yazıldıktan sonra şablonun örnek özünden kalan paragraflar artık silinir.
- Terimler: ortasında hemze olan terimler (Te’vil, Re’y, Cüz’î) artık aramada ve denetimde
  bulunuyor; "tevil" yazınca "te’vil" önerilir. Aramada DİA'nın "terim" demediği maddeler de
  (Bey‘, Ba‘s) çıkar.

## 0.5.0-beta.3.33 — Terim denetimi ve kavram dizini

- **Terimleri denetle** (Denetim → Terimler): DİA yazımına uymayan kelimeler, belgede baştan sona
  aynı yazılmış olsa da bulunur (kelam → kelâm) ve tek listede gösterilir. **Seçilenleri değiştir**
  yalnız işaretlediklerinizi düzeltir; ekler ve büyük harf korunur. Tırnak içindekiler ve emin
  olunamayanlar işaretsiz gelir, "Böyle kalsın" sizin yazımınızı bu belge için geçerli kılar.
- **Sağ tıkta Terimleri denetle**: seçili metni, seçim yoksa bütün belgeyi denetler. Yeni öğenin
  görünmesi için kurulum adımını bir kez yinelemek gerekir.
- Tamlamalar bütün olarak tanınır: "umumül belva" → umûmü’l-belvâ, "vahdeti vücut" → vahdet-i vücûd.
  "umûm" artık umûmü’l-belvâ sayılmaz. Şeddeli kısa terimler de denetlenir: âmm → âm, nass → nas
  (âmmı, nassın gibi ekli yazılışlar doğrudur, bildirilmez).
- DİA'da maddesi olmayan bir kelime belgede iki türlü yazılmışsa (umumi / umûmî) o da gösterilir.
- **Kavram dizini** (Denetim → Kavram dizini): metindeki DİA terimlerini ve kendi eklediğiniz
  kavramları bulur, işaretlediklerinizi belgenin sonuna sayfa numaralı alfabetik dizin olarak yazar.
  Sayfa numaraları için bilgisayarda güncel bir Microsoft 365 Word gerekir; numaralar sabittir,
  metin değişince dizin yeniden oluşturulur.

## 0.5.0-beta.3.32 — Dergi şablonları Künye'de hazır

- 52 derginin Word şablonu (62 dosya) Künye ile gelir: dergiyi seçip "Makalemi şablona yerleştir"
  demeniz yeter, dosya indirmeniz gerekmez. Türkçe, İngilizce, Arapça ya da yazar bilgisiz ayrı
  şablonu olan dergilerde hangisini istediğinizi listeden seçersiniz.
- Şablon bir kez açıldıktan sonra internetsiz de kullanılır.
- Dergi şablonunu yenilediyse listeden "Kendi şablonumu ekleyeceğim" ile kendi dosyanızı
  kullanabilirsiniz.
- Şablonu olmayan 21 dergide **Açık belgede düzenle** öne gelir: farklar gösterilir, yalnız
  işaretledikleriniz metnin kendisinde düzeltilir. Bu yol şablonu olan dergilerde de altta durur.

## 0.5.0-beta.3.31 — Makaleyi derginin kendi şablonuna yerleştirme

- **Şablonun kendisine yerleştir** (Belge → Dergi şablonuna uydur): derginin Word şablonunu bir kez
  seçin; makaleniz onun içine yerleştirilir. Kâğıt boyu, kenarlar, giriş sayfaları, Arapça öz dahil
  bütün diller, tablolar, logolar, dipnotlu yazar bilgisi, üst ve alt yazılar şablondan aynen gelir.
  Başlıklarınız, öz ve anahtar kelimeleriniz şablondaki yerine yazılır; ana metin, başlıklar,
  kaynakça ve dipnotlar şablonun örnek metninin düzenini alır. Künye atıfları çalışmaya devam eder.
- Sonuç yeni bir belgedir, açık olan makaleniz değişmez. Hazırlanan dosya yeniden okunup şablonla
  karşılaştırılır ve sonuç madde madde yazılır; sizin doldurmanız gereken yerler ayrıca sayılır.
- Şablon yalnız bu bilgisayarda saklanır; Künye dergilerin dosyalarını dağıtmaz.
- Usul İslam Araştırmaları ve Mîzânü'l-Hak'ta kâğıt boyu şablondaki 16 × 23,5 cm oldu (A4 idi).

## 0.5.0-beta.3.30 — TR Dizin ilahiyat dergileri

- **TR Dizin'deki 58 ilahiyat dergisi daha** eklendi: Akif'ten Yakın Doğu'ya. Her biri için yazım
  kuralları, giriş sayfası ve şablonunda varsa üst ve alt yazılar.
- Derginin sayfası biçim kuralı vermiyorsa ya da şablonuna ulaşılamadıysa bu, derginin notunda
  yazar; Künye o yerlere dokunmaz.
- Oksident Mecra atıf sistemini, İslam Araştırmaları Dergisi İSAM'ın kendi usulünü istiyor; Künye'de
  bu stiller yok: yalnız biçim uydurulur, atıf stili değiştirilmez.

## 0.5.0-beta.3.29 — ESCI dergileri, üst yazılar, yanlış derginin geri alınması

- **ESCI'deki ilahiyat dergileri** eklendi: Bilimname, Dinbilimleri Akademik Araştırma, Eskiyeni,
  Hitit İlahiyat, Ilahiyat Studies, İlahiyat Tetkikleri, Kocatepe İslami İlimler, Nazariyat,
  Sakarya ve Şırnak İlahiyat. Kurallar derginin kendi sayfasından ve açılabildiyse şablonundan
  okundu; çelişen ve yazılmayan yerler derginin notlarında belirtilir.
- Dergi listesi alfabetik; derginin dizini ve kuralların okunduğu tarih yazılır.
- **Üst ve alt yazılar**: şablonunda olan dergide giriş sayfasıyla birlikte eklenir, sayfa numarası
  dahil. Belgede olan üst yazıya dokunulmaz.
- **Yanlış dergi seçildiyse**: doğru dergi seçilince Künye'nin önceki dergi için eklediği giriş,
  tablo ve üst yazı kaldırılır. İçine bir şey yazdıysanız önce sorulur. Eski sürümle eklenmiş
  giriş kendiliğinden kaldırılamaz.

## 0.5.0-beta.3.28 — Giriş sayfası düzeltmesi

- **Giriş sayfasını ekle**: sonuç ve hata artık düğmenin yanında yazılır (pencerenin üstünde kalıp
  görünmüyordu). Word stil, tablo ya da sayfa sonu adımını reddederse metin yine eklenir ve
  yapılamayan adım adıyla yazılır; metin eklenemezse nedeni ve ne yapılacağı söylenir.
- Açılan formun başında ne yapılacağı yazar: bilgileri doldurun, sonra **Belgeye ekle**'ye basın.

## 0.5.0-beta.3.27 — Derginin giriş sayfası, dipnotların uydurulması

- **Giriş sayfasını ekle** (Belge → Dergi şablonuna uydur): seçilen derginin giriş kısmı belgeye
  yazılır: Türkçe ve İngilizce başlık, dergi istiyorsa yazar ve makale bilgisi, Öz, Abstract,
  anahtar kelimeler, beyanname, geniş özet. Bilgiler pencerede bir kez doldurulur; belgede bulunan
  bölüm yeniden yazılmaz, boş bırakılan alan köşeli parantezle kalır. Yazar bilgileri yalnız bu
  bilgisayarda saklanır.
- **Dipnotlar**: elle ya da başka stille biçimlenmiş dipnotlar da dergiye uydurulur; kaç dipnot
  paragrafının değişeceği önceden yazılır.
- **Başlık stilleri**: Başlık 1, 2, 3 stillerinin kendisi de dergiye göre ayarlanır ve siyah olur;
  sonradan eklenen başlıklar da uygun gelir.
- **Metin stilleri**: ana metin, Öz, Abstract ve Kaynakça artık kendi Word stiline bağlanır (Künye Ana
  Metin, Künye Öz, Künye Abstract, Künye Kaynakça); stiller seçilen derginin biçimindedir. Eser
  adlarının italiği ve Arapça ibareler korunur. Kaynakça yenilenince derginin girintisi kalır.
- **Takrir** kuralları derginin Türkçe makale şablonuyla tamamlandı: 16×24 cm kâğıt, paragraf
  aralıkları, dipnot girintisi, İSNAD metin içi stilinin de kabulü.
- Yazı tipi karışık paragraflarda Arapça kelimelere dokunulmaz, öteki kelimeler uydurulur.
- Akademik Siyer ve Cumhuriyet İlahiyat'ta Öz, Abstract ve Kaynakça başlıklarının kendi biçimi uygulanır.
- Bilinen sorunlar: bu değişiklikler gerçek Word'de henüz denenmedi, belgenin bir kopyasında
  çalışın (KI-174). Dergi logosu ve derginin kendi dolduracağı metinler eklenmez.

## 0.5.0-beta.3.26 — Dergi şablonuna uydurma

- **Dergi şablonuna uydur** (Belge sekmesi; Künye Komut'ta `>dergi`): dergi seçilir, belgenin
  biçimi derginin yayımladığı kurallarla karşılaştırılır, yalnız işaretlenen farklar uygulanır
  (atıf stili, kenar boşlukları, ana metin, öz, başlıklar, kaynakça, dipnot). Öz ve anahtar kelime
  sayısı, makale uzunluğu ve eksik bölümler bildirilir. İlk beş dergi: Akademik Siyer, Cumhuriyet
  İlahiyat, Milel ve Nihal, Takrir, Van İlahiyat.
- Bilinen sorunlar: gerçek Word'de henüz denenmedi, belgenin bir kopyasında çalışın (KI-174). Elle
  biçimlenmiş dipnotlar değişmez. Kaynakça yeniden yazılınca uydurma yeniden çalıştırılır. Kenar
  boşluğunu ya da dipnot stilini açmayan Word sürümlerinde değerler elle ayarlanmak üzere yazılır.

## 0.5.0-beta.3.25 — Tez taşıma, hızlı atıf, pencereye kısa geçiş

- **Tezi başka programdan taşıma** (Belge → Başka programla eklenmiş atıflar): dipnotların yazısı,
  italiği ve yazı tipi aynen kalır; sonuç ayrı bir kopyadır, özgün belge değişmez. Eski dipnotlarda
  geçen esere yeni atıf kısa künyeyle yazılır. Kaynakça, atıf yapılan bütün eserlerle ve eski
  kaynakçaya atıfsız eklenenlerle kurulur; eski kaynakçada karşılığı bulunmayan satırlar bildirilir.
  Bir eserin belgede farklı künyeleri varsa seçim size sorulur. İşaret kaldırılırsa dipnotlar
  Künye biçimiyle yeniden yazılır (eski davranış).
- **Hızlı atıf** (Künye Komut, Ctrl+K): katalogdaki ya da yapıştırılan künyedeki eser, kütüphaneye
  eklenmeden tek Enter ile dipnot olur ("umdetül kari 1/45").
- **Pencereye kısa geçiş**: Atıf Ekle/Düzenle ile açılınca hemen yazılır; eser kütüphanede yoksa
  Enter katalogları aynı sözcüklerle açar. Cilt yazılınca kitaplar maddelerden önce gelir.
- Metni korunan atıf Nihai denetim'de yeniden yazılmaz; sayfası ya da eseri Künye'den
  değiştirilirse metnini Künye yazar ve bunu söyler.
- Yerleşik katalog: DergiPark aralık güncellemesi (+4.547 kayıt), yeni makalelerde sayfa, PDF
  bağlantısı ve DOI doğrulaması.
- Bilinen sorunlar: tez taşıma ve hızlı atıf gerçek Word'de henüz denenmedi (KI-172, KI-173).
  Metni korunan eski dipnotlar, önlerine aynı esere atıf eklenince kısalmaz. İzlenen değişiklik,
  belge koruması, elle yazılmış girdisi olan kaynakça ve hem dipnotta hem metinde program atfı
  bulunması dönüşümü durdurur.

## 0.5.0-beta.3.24 — Katalog sonuçlarını sıralama

- **Katalog sonuçlarını sıralama** (Atıf arama): katalogdan kitap ya da makale çıkınca "Katalog
  sonuçları" seçicisiyle ilgiye, yazara ya da başlığa (A–Z, Türkçe alfabe; "el-" ve ayn sayılmaz)
  veya yıla (yeni önce) göre sıralanır; seçim hatırlanır. Sıralama aramanın en uygun 40 adayı
  içindedir; daha çok kayıt eşleşmişse yazılır.

## 0.5.0-beta.3.23 — Versiyon, yazma nüsha ve pasaj; Windows kalıcı kurulum

- **Windows kalıcı kurulum**: Künye sekmesi Word her açıldığında kayboluyorsa (bildirilen: Word
  2021) kurulum sayfasındaki yönetici satırı Künye'yi paylaşılan klasör kataloğu olarak kurar; Word'de
  bir kez Ekle → Eklentilerim → Paylaşılan Klasör → Künye. Gerçek Word 2021'de henüz denenmedi (KI-170).
- **Versiyon, yazma nüsha ve pasaj** (Künye ID, "Baskılar" paneli): her baskıda metin versiyonu
  (ör. "Arapça asıl", "Türkçe tercüme"; dil kayıtta yoksa "dil bilinmiyor"). Eserin yazma nüshaları
  kütüphane, demirbaş, varak, müstensih ve istinsah tarihiyle; bilginin katalogdan mı, kendi
  incelemenizden mi geldiği ayrı yazılır, aynı ciltteki başka eserler gösterilir. Pasajlar bir
  baskıda cilt/sayfa ya da bir nüshada varakla (12a) kısa alıntı ve notla saklanır; baskıdaki pasaj
  "Atıfa ekle" ile sepete cilt ve sayfasıyla girer. Fişler bu bilgisayarda kalır ve yedeğe yazılır.
- Kitap kataloğunda kaynakları ayrılan baskılar: arama satırının ipucunda her
  kaynağın değeri. Kaynak doğrulama, atıfa girmeyen bir alanda (ör. sayfa sayısı) kaynaklar
  ayrılıyorsa bunu sonucun notunda açıkça yazar.

## 0.5.0-beta.3.22 — Hata düzeltmeleri: Vefeyât, dipnot-metin içi geçişi, elle yazılmış künyeler

- **Atıf motoru:** İki kaydın bilgisi aynı anda değişince (ör. kaynakçadan iki kayıt tamamlanınca)
  kaynakçada yalnız ilki güncelleniyordu; ikincisi belge yeniden açılana kadar eski kalıyordu.
  Yalnız kaynakçada duran (atıf yapılmamış) bir eserin değişikliği de yansımıyordu. Düzeltildi.
- **Elle yazılmış kaynakça:** Kaynakçayı okutmak kütüphanedeki kayıtların boş alanlarını da
  doldurur (cilt sayısı, sayfa aralığı); dolu bir alan hiç değişmez. Metin içi taramada "2005a"
  gibi yılda harf olan atıf, o yılda tek eser varsa çevrilmez. Çevrilmeyen atıflar ("Kara (2005:
  60)") listelenir.
- **Dipnot ↔ metin içi:** Stil değiştirilince araya giren boşluk atıf denetiminin dışında kalır;
  gidiş dönüşte atıflar sözcüğe bitişmez, boşluk çoğalmaz.
- **Kısaltmalar / Kaynakça ekle:** Word denetimi ilk denemede reddederse (GeneralException)
  yer tutucu ayrıca sarılır; o da olmazsa başlık ve yer tutucu geri alınır, belgede artık kalmaz.
- **Zotero alanlı belgeler:** Kaydedilmiş belgedeki basit alanlar (`w:fldSimple`) da okunur.
- **Kütüphane → yapıştır:** Aynı kutuya düz künyeler ile BibTeX/RIS birlikte yapıştırılınca
  hepsi alınır.
- **Vefeyât:** "Gazali" gibi yalnız soyadıyla eşleşen bir Wikidata kaydı, DİA'daki şahsın önüne
  geçmez; ad belgede başka yerde geçiyorsa bağlamdan bulunur. Arkasında vefat tarihi olan ad
  ("Eş‘arî (ö. 324/935-36)") eşleşir. "İbn Hacer el-Askalânî" kısa adıyla da bulunur; İngilizce
  "Al-Ghazālī" yazımında ilk aday Gazzâlî'dir.
- Bilinen sorunlar: âyet dipnotu önce bir meal atfı yoksa çevrilmez; şahıs dökümü dizin
  girdilerini de sayar; Word'ün ara sıra verdiği GeneralException'ın nedeni bilinmiyor (yalnız
  toparlama eklendi).

## 0.5.0-beta.3.21 — Şahıs kartında ilmî ilişkiler, eser ilişkileri ve nispet

- **Eser ilişkileri ve nispet** (Künye ID): "Baskılar" panelinde eserin Künye kimliği (aynı eserin
  baskıları ortak), şerh, hâşiye, ta‘lîka, ihtisar, reddiye, tercüme, zeyl … ilişkileri ve nispet
  rivayetleri. Her ilişki ve nispet kaynağıyla eklenir; eser birden çok şahsa nispet ediliyorsa
  "ihtilaflı" yazılır, bir rivayeti reddetmek onu silmez. Karşı eser kütüphaneden seçilir; kayıtlar
  birleştirilmez, atıflar değişmez. Fişler bu bilgisayarda kalır ve yedeğe yazılır.
- **Şahıs kartında ilmî ilişkiler** (Vefeyât otoritesi): seçili addan açılan şahıs kartında
  hocası, talebesi, icâzet, eser okuma, şerh/hâşiye, reddiye, münazara … kaynağıyla (cilt, sayfa)
  eklenir. Karşı taraf katalogdan seçilir; aynı adlı kayıtlar DİA/Wikidata diye ayrı görünür, hiçbir
  kayıt birleştirilmez. Her fişte kronoloji hükmü: imkânsız ilişki sebebiyle reddedilir (ör. tarih
  karşı tarafın ölümünden sonra), şüpheli olan uyarıyla kaydedilir. Kaynaksız ilişki eklenemez.
  Fişler bu bilgisayarda kalır ve yedeğe yazılır.
- Kartın başlığında doğum ve ölüm tarihleri; birden çok rivayet varsa "ihtilaflı". Atıflara tarih
  girmez.

## 0.5.0-beta.3.20 — Evre 3: doğrulama, Istılah, çevrimiçi arama, baskılar, neşir ayrımı

- **Kaynak doğrulama** (Evre 3): bir kayıt Künye'nin kitap, makale, DİA ve Şamile kataloglarıyla
  alan alan karşılaştırılır (kayıt düzenleyicide ⋯ → Kataloğa göre doğrula; Denetim sekmesinde
  bütün kaynaklar). Sonuç: Doğrulanmış, Muhtemel eşleşme, Bibliyografik bilgileri çelişkili, Baskısı
  belirsiz, İnceleme gerekli ya da Doğrulanamadı. Katalogdaki değer yalnız "Kataloğunkini al" ile
  kayda yazılır. Katalogda bulunmamak kaynağın yanlış olduğu anlamına gelmez.
- **Aynı eserin farklı neşirleri** (İSNAD § 2.8-2.9): belgede bir eserin birden çok neşri, tahkiki
  ya da tercümesi kullanılınca sonraki atıflarda neşredenin, muhakkikin ya da mütercimin adı yazılır
  ("Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Ahmed Hicâzî es-Sekkā, 73."). Aynı tahkikin farklı baskılarında
  basım yılı parantez içinde ("Gazzâlî, el-Müstaṣfâ (1993), 125."); yıl da aynıysa basım numarası.
  Önceden yalnız virgülle yıl ekleniyordu. Tek neşir kullanılan belgede değişiklik yok.
- **Baskılar** (Künye ID): atıf aramasında bir kitabın yanında "Baskılar". Kütüphanede ve Künye
  kitap kataloğunda aynı eser olabilecek baskılar listelenir: yer, yayınevi, yıl, tahkik/neşir ya da
  tercüme, katalogda doğrulanmış olup olmadığı ve baskı kimliği. "Bu belgede bu baskıyı kullan" ile
  belgeye özgü baskı seçilir; sonra başka bir baskı atıfa konursa uyarılır. Denetim, belgede aynı
  eserin birden çok baskısına atıf yapıldığını bildirir. Var olan atıflar hiçbir zaman kendiliğinden
  değişmez; kayıtlar birleştirilmez.
- **Çevrimiçi arama** (üç katmanlı arama): atıf arama kutusunda aranan kaynak kütüphanede ve
  yerleşik katalogda yoksa "Çevrimiçi ara: Crossref ve K10plus". Yalnız basınca, yalnız arama
  sözcükleri gönderilir. Sonuçlar "doğrulanmadı" başlığıyla, kaynağıyla ve DOI/katalog bağlantısıyla
  gelir; aramanın bütün sözcüklerini içermeyen ve kütüphanede olan kayıtlar gösterilmez. Tek tıkla
  kütüphaneye eklenir ve atıfa girer.
- **Terimler (Istılah)**: Denetim sekmesinde "Terimler (DİA'ya göre)". Belgede bir terimin farklı
  yazılışlarını bulur (usul / usûl, istihsan / istihsân) ve DİA'nın yazımını gösterir; DİA aynı
  yazılışı farklı kavramlar için kullanıyorsa tek yazım önermez. Bu belge için yazılış seçilebilir ya
  da terim yok sayılabilir (belgeyle kaydedilir). "Göster" o yazılışın geçtiği yeri seçer; metin
  kendiliğinden değiştirilmez. Sözlükte arama: DİA'nın tanımı, disiplini ve maddesi.
  Ayrıca: "Hepsini … yap" önce değişecek sözcükleri onay kutularıyla listeler, yalnız seçilenleri
  değiştirir (atıf ve kaynakçaya dokunmaz; Word'de Geri Al ile geri alınır). Ses düşmesi tanınır
  (fıkıh / fıkhı). Tanımı "terim" demeyen kavramlar da sözlükte (Hads gibi; 1.713 terim). 653
  terimin Arapça ve İngilizce adı Wikidata'dan (topluluk etiketi, EI3 ile denetlenmedi; kaynak
  bağlantısıyla gösterilir).
- **Daha hızlı katalog araması**: yerleşik kitap ve makale kataloğu daha küçük parçalarla
  yayımlanır; bir arama ortalama üçte bir kadar veri indirir (ölçüm: ortanca 1,2 MB → 354 KB).
  Sonuçlar aynıdır. Bu değişiklik kararlı sürümle yayımlanınca geçerli olur.
- **Kaynakları ayrılan kitaplar**: kaynakların bazı alanlarda (yıl, yayınevi, çevirmen…) farklı
  bilgi verdiği baskılar artık katalogda da görünür; sonuçta "ihtilaflı: yıl" gibi işaretlenir,
  her kaynağın değeri gösterilir ve kayda eklenince ek bilgiye yazılır. Kaynak doğrulama bu
  alanları "kaynaklarda ihtilaflı" diye bildirir, doğrulanmış saymaz.

## 0.5.0-beta.3.19 — Boş kaynakça

- Kaynakça: belgede Künye atıfı yokken (ya da atıflar düz metne çevrilmişken) eklenen
  kaynakça "Kaynakça hazırlanıyor…" yazısında kalıyordu; artık "(Kaynakça boş: belgede
  atıf yok.)" yazılır ve atıf eklenince kendiliğinden dolar.

## 0.5.0-beta.3.18 — İç göndermelerde hedefe gitme

- İç göndermeler: hedef listesinde metne basınca belgede o başlığa ya da dipnota gidilir
  (belge değişmez); gönderme yalnız satırdaki **Gönderme koy** ile yazılır. Eskiden
  satıra basmak doğrudan imlecin yerine gönderme yazıyordu.

## 0.5.0-beta.3.17 — Şamile bağlantısı

- Şamile kataloğundaki kitaplarda, makalelerdeki PDF bağlantısı gibi **Şamile** bağlantısı:
  kitabın Şamile sitesindeki sayfası (kartı, fihristi, metni) tarayıcıda açılır. Katalog
  satırında ve katalogdan eklenmiş kütüphane kaydında görünür; atıfa yazılmaz.

## 0.5.0-beta.3.16 — Şamile kataloğunda baskı bilgisi

- Şamile kataloğu: kartında yayınevi ya da yer açıkça yazılı olup katalogda eksik
  kalan 29 kayıt tamamlandı (ör. et-Takrîr ve’t-tahbîr: Bulak, el-Matbaatü’l-Kübra’l-Emîriyye).
  Kütüphaneye önceden eklenmiş kayıtlar değişmez.

## 0.5.0-beta.3.15 — Atıf aramasında cilt/sayfa

- Atıf aramasında eser adından sonra cilt/sayfa yazınca ("takrir 1/45") katalogdaki
  eserler kaybolmuyor; tıklanınca cilt ve sayfa atıfa girer.

## 0.5.0-beta.3.14 — Atıfta Düzenle, otomatik güncelleme hep açık

- Otomatik güncelleme her belge açılışında açık başlar; kutuyu kapatmak yalnız o
  oturum için geçerlidir. (Eskiden kapatılınca belgeye kaydediliyor ve dipnot
  eklenip silinince kaynakça kendiliğinden güncellenmiyordu.)
- Atıf sekmesindeki kütüphane sonuçlarında **Düzenle** bağlantısı (sağ tık da olur):
  katalogdan eklenmiş bir kitabın künyesi, müellif adı dahil, oradan düzeltilir.
- Künye Komut: eşleşme yokken açıklama iki kez yazılmaz.

## 0.5.0-beta.3.13 — Künye Komut, dipnot hafızası, pusula, iç göndermeler, görevler

- **Künye Komut** (Ctrl+K ya da başlıktaki ⌨): eser ve sayfa yazıp Enter ile atıf
  ("tahrir 1/45"), yalnız sayfa yazınca son eser, `>` komutlar, `!` denetim, `+` yeni,
  `?` kütüphane ve katalog araması, `@` şahıs. Son ve favori komutlar; Arapça harekesiz
  ve çift harf hatalı aramada da bulur. Kısayol manifestinde Atıf kısayoluna iki kez basınca.
- **Dipnot hafızası**: önceki çalışmalarda sık kullanılan eserler, eserin son cilt/sayfası
  (görerek seçilir, kendiliğinden yazılmaz), önceki dipnotun kaynağı, esere kendi
  kısayolunuz ("th 1/45"), belgenin favori eserleri.
- **Atıf pusulası** (Belge sekmesi): her eserin atıf sayısı, ciltleri, aynı yerin tekrarı,
  ilk ve son atıfı; istenince bölümleri.
- **İç göndermeler**: başlığa, tablo/şekil yazısına ve dipnota Word alanı olarak gönderme;
  "Güncelle ve doğrula" silinmiş hedefi bulur; elle yazılmış "bk. dn. 45" gibi göndermeler
  taranır.
- **Kaynaklandırma görevleri**: sekiz tür, öncelik, metne bağlı; belgeyle saklanır, teslimden
  önce raporlanır.

- Kaynakça oluşturma uzun belgede pencereyi dondurmaz: kaynakça parça parça
  hazırlanır (taklit Word, 700 sayfa: en uzun donma 0,9 sn → 0,16 sn). Çıktı
  aynıdır (testle). Gerçek Word'de ölçülmedi.
- Şamile kataloğundan eklenen eserlerde müellif DİA tam adıyla gelir: ilk
  dipnotta "Ebü’l-Hüseyn Ahmed b. Fâris … el-Hemedânî İbn Fâris", sonraki
  dipnotlarda "İbn Fâris", kaynakçada "İbn Fâris, Ebü’l-Hüseyn Ahmed …".
  "İbn Hacer el-Askalânî" gibi adlar kısa atıfta artık bütün yazılır. Ad,
  katalog satırındaki Düzenle ile kayıtta kısaltılabilir. Daha önce eklenmiş
  kayıtlar değişmez.
- Teslim öncesi temizle artık Künye'nin atıflarını ve kaynakçasını da düz
  metne çevirir; teslim kopyası tek düğmeyle hazırlanır. Görünen metin
  değişmez.

## 0.5.0-beta.3.12 — Büyük belgede hızlı atıf motoru

- Uzun belgelerde atıf ekleme, silme ve taşıma sonrası güncelleme hızlandı.
  İSNAD'da ilk dipnotu silmek ya da belgenin başına atıf eklemek artık bütün
  atıfları yeniden biçimlendirmez. Çıktı eskisiyle aynıdır (testle).
- Belgede kaynakça yoksa her güncellemede kaynakça hesaplanmaz. Kaynakça
  düğmesine ilk basış bu yüzden biraz daha uzun sürer.
- Atıf Word'e tek seferde yazılır.
- İSNAD metin içi: tarihte "Kabul", ileti saati ve mevsim adı yazılmaz.
- Serbest künyede "Kelly, John D." gibi baş harflerin noktası korunur.
- Güvenlik: içe aktarılan kayıtlardaki görünmez denetim karakterleri Word'e
  yazılmaz; aşırı uzun bir alan pencereyi dondurmaz.
- Ölçümler taklit Word'de yapıldı; gerçek Word'de büyük belge ölçümü henüz
  yok. Bilinen: kaynakça oluşturma ve uzun belgenin açılışı yarım saniyeyi
  aşan kısa donmalar yapabilir (KI-051).

## 0.5.0-beta.3.11 — Eski kütüphane yedekleri

- Künye açıldığında, eski bir kütüphane yedeğinin tüm kayıtları hem yerel
  kütüphanede hem bugünkü geri yükleme noktasında aynıysa yedek denetlenir.
  Yalnız doğrulanan tek Künye yedek parçası otomatik kaldırılır.
- Yeni düğme yok. Dosyayı Word kaydeder. İmzalı, korumalı, XML bağlantılı,
  okunamayan veya belirsiz içerikte temizlik atlanır. Diğer ekler korunur.
- Gerçek Word'de açma, kaydetme ve tekrar açma henüz sınanmadı.


## 0.5.0-beta.3.10 — Word belgesinde yalnız gereken künyeler

- Ana kütüphane bilgisayarda kalır. Eski yedekleme ayarı açık olsa bile
  Word'e tam kütüphane yazılmaz. Atıfların ve kaynakçaya ayrıca eklenen
  eserlerin künyeleri belgeyle taşınır.
- Eski yedekler kendiliğinden silinmez. Belge → Belgedeki Künye verisi
  bölümünden yedeği indirip ayrı bir kopyada kaldırabilirsiniz.
- Eski bir kütüphane yedeği varsa atıf dönüşümü yedeği yeni dosyaya
  taşımamak için durur. Gerçek Word'de doğrulama bekleniyor.

## 0.5.0-beta.3.9 — Karma belgede atıf inceleme

- Mevcut Künye atıfları yerinde korunur. Aynı kayda bağlı eksik künye,
  çelişkisiz bir tam kayıt bulunursa belgeden tamamlanır.
- Sorunlu alana gidilebilir. Eksik künyeler tek tek kütüphaneden seçilebilir.
  İnceleme sonucu yerel metin dosyası olarak indirilebilir.
- Açık seçimle kısmi çalışma kopyası alınabilir. Bu durumda çözülemeyen
  alanlar ve eski kaynakça önceki programa bağlı kalır. İki program birbirinin
  atıflarını saymaz. Bu kopya teslim için ayrıca kontrol gerektirir.
- Dosya güvenliği, kimlik veya belge ayarı doğrulanamıyorsa kopya engellenir.
  Windows Word'de yeniden açma ve düzenleme henüz sınanmadı.

## 0.5.0-beta.3.8 — Word'de ayrı kopyaya atıf aktarımı

- Belge sekmesindeki **İncele ve karşılaştır**, önceki ve yeni atıfları
  gösterir. İndirilen Künye kopyası özgün dosyadan bağımsızdır.
- Eksik kaynak, değişmiş alan, özel kaynakça veya doğrulanamayan belge
  yapısı saptanırsa indirme durur. Dönüşüm kütüphaneye yazmaz.
- Dosyada Künye ayar bölümü bulunmalıdır. Gerçek Word'de yeniden açma
  ve düzenleme sınanmayı bekliyor. Özgün dosyayı saklayın.

## 0.5.0-beta.3.7 — Word'de atıf ve belge denetimi

- Atıf sekmesinde aramayı boşaltınca son kullanılan iki eser ve belgede sık
  kullanılan kaynaklar görünür. Önizleme yalnız seçilen eserleri hazırlar.
- Aynı dipnota kaynak eklerken yinelenen atıflara ve çift tıklamaya karşı
  koruma eklendi. Silme, taşıma ve geri alma sonrası atıf biçimi ve kaynakça
  güncellemeleri düzeltildi.
- Belgeyi Denetle ile eksik bağlantıları, ters sayfa aralıklarını ve eksik
  sözlük maddelerini süzebilir, ilgili atfa gidebilirsiniz.
- Belge → Eser kullanım haritası, atıf yapılan sayfaları ve konumları gösterir.
  Belge değiştiğinde Haritayı yenile düğmesini kullanın.
- Bilinen sınırlar: Windows ve Mac Word'de doğrulama bekliyor. Bölüm başında
  yeniden başlayan dipnot numaraları haritadaki sıradan farklı olabilir.
  Elle değiştirilen atıf uyarıları son belge güncellemesine dayanır.

## 0.5.0-beta.3.2 — Vefeyât seçim düzeltmesi

- Word seçili adı boş döndürürse Vefeyât ikinci bir yöntemle arama yapar.
  Geciken bir yanıt yeni seçimin üstüne yazılmaz.
- **Seçimi yeniden oku** ve **Şahıs ara** düğmeleri eklendi.
  Belgeye yazmak için Word'ün seçimi doğrulaması gerekir.
- Gerçek Word doğrulaması bekliyor (KI-130).

## 0.5.0-beta.3.1 — Sözlük maddeleri ve Vefeyât

- Sözlüğü bir kez kaydedin. Atıfta madde adını, cildi ve sayfayı girin.
  Aynı dipnota birden çok madde ekleyebilirsiniz. İSNAD dipnotunda ilk
  künye uzun, sonraki atıflar kısa yazılır. Kaynakçada sözlük bir kez görünür.
- Kitap kaydındaki **İSNAD atıf biçimi** alanından **Sözlük** seçilebilir.
  Ayrı kaydedilmiş eski maddeler otomatik birleştirilmez.
- Vefeyât, Word seçimi okuyamadığında seçili metni ikinci bir yöntemle almayı dener.

## 0.5.0-beta.2.1 — Bitişik atıflar

- İmleç Künye atfının içindeyken, sonunda veya tek atıflı bir not numarasının
  hemen arkasındayken **Atıf ekle** yeni kaynağı aynı gruba ekler.
  İSNAD ayıracı kendisi koyar. Araya açıklama yazarsanız atıflar ayrı kalır.
- Not numarasından ekleme WordApi 1.5 gerektirir. Gerçek Word'de imleç
  sınırları ve elle yazılan ayıracın temizlenmesi henüz doğrulanmadı (KI-127).

## Künye Masaüstü 0.1.2 beta — 2026-12-12

Windows x64 için imzasız beta. Windows yayıncıyı doğrulayamayabilir.
Güncellemeden önce kütüphanenizi yedekleyin.

- Yerleşik katalogda **PDF aç** ile kaynağı eklemeden çevrimiçi PDF'ye
  ulaşabilirsiniz. Kütüphane kaydında PDF düğmesi ayrıntıların üstündedir.
  Birden çok dosya varsa listeden cilt seçebilirsiniz.
- PDF bağlantısı eksik makalelerde **PDF bul** katalogda eşleşme arar.
  Sonucu açmak isteğe bağlıdır. Kayıt kendiliğinden değiştirilmez.

Biçim: her sürümde Eklenen, Değişen, Düzeltilen, Güvenlik, Bilinen sorunlar başlıkları. Henüz
etiketli kararlı sürüm yoktur; `main`'e her gönderim `0.3.<CI çalıştırma no>` sürümüyle
yayımlanmıştır. Sürüm politikası: `docs/SURUM.md`. Ayrıntılı geçmiş: `git log`.

## Künye Masaüstü 0.1.1 beta — 2026-12-12

Windows x64 için imzasız beta. Şahıs kartına fiş ve kaynaklı nispet aktarımı,
otorite deposu ve yedekli eser taşıma eklendi. Kurulu 0.1.0 için güncellemeye
**Yedekler → Güncellemeleri denetle** yolundan ulaşabilirsiniz. İndirme ve
kurulum ayrı onay gerektirir. Windows yayıncıyı doğrulayamayabilir (KI-073).

## 0.5.0-beta.1 — Adım 9 sonu (2026-12-11; beta; etiket `v0.5.0-beta.1` → `0f300f1`, kararlı kanal)

Yol haritasının 9. adımının bitişi. Beta: geniş deneme içindir, kararlı sürüm ölçütlerini
(`docs/SURUM.md` §3) karşıladığı iddia edilmez; gerçek Word, gerçek tarayıcı ve kullanıcı
bilgisayarında yapılmamış denemeler aşağıda yazılıdır. `v0.4.0-rc.2`'ye göre içerdikleri, bu
başlığın altındaki ve `0.4.0-rc.2`'den aşağıdaki "Yayımlanmamış" bölümlerinde ayrıntılıdır
(performans laboratuvarı zaten rc.1'deydi).

### Word eklentisi (sitenin kökü)

- Artımlı atıf motoru; Akıllı güncelleme ve Hızlı yazım kipleri; "Nihai denetim" (Adım 5).
- Transkripsiyonsuz yazımda ayn her durumda yazılır (KI-090).
- `v0.4.0-rc.2`'deki "joinWith" düzeltmesi korunur.
- Kütüphane şeması değişmedi (`DB_VERSION` 2): `v0.4.0-rc.2`'ye geri dönüşte kütüphane açılır.
  Şerit değişmedi: yeniden kurulum gerekmez.

### Künye Masaüstü 0.1.0 (Windows, imzasız) ve Künye Connector 0.1.0

- Masaüstü (Adım 8): kütüphane, içe/dışa aktarma, Word eşitlemesi (dosya paketi), yedekler.
- PDF araştırma merkezi (Adım 9A): okuyucu, işaretler, fişler, basılı/fiziksel sayfa ve önek,
  tam metin araması, isteğe bağlı OCR.
- Künye Connector (Adım 9B): Chrome/Edge eklentisi (Firefox paketi denenmedi); sayfa
  üstverisinden künye, eşleştirmeyle masaüstüne kaydetme, mükerrer denetimi, güvenli PDF
  indirme.
- Paketler GitHub sürüm sayfasına iş akışıyla eklenir (`masaustu-uygulama`): o etiketten
  yeniden derlenir, Linux ve Windows'ta uçtan uca denenir.

### Bilinen sorunlar ve yapılmamış denemeler

- Gerçek Word'de doğrulama ve ölçüm yok: KI-005, KI-056 (`docs/GERCEK-WORD-KONTROL.md`).
- Artımlı motor gerçek Word'de ölçülmedi (KI-056); APA/Chicago'da artımlı yol kapalı (KI-057).
- Masaüstü imzasız (KI-073); yalnız GitHub'ın Windows sanal makinesinde kuruldu (KI-074).
- Connector gerçek Chrome/Edge/Firefox'ta denenmedi (KI-091); OCR yalnız yapay sayfalarla
  (KI-083). Elle deneme: `docs/ADIM-9-DENEME.md`.
- Word eklentisinden masaüstüne canlı bağlantı yok; eşitleme dosya paketiyle (KI-066, KI-076).

## Yayımlanmamış — Adım 11, ortak şahıs ve eser kimliği

### Uluslararası yazımlar

- Şahıslarım'da "Gazali", "Ghazali", "al-Ghazālī" ya da "الغزالي" yazarak aynı şahsı
  bulabilirsiniz. Eşleşmenin türü yanında yazar; Arap harfli sorgunun Latin harfli adla
  eşleşmesi yalnız aday sayılır.
- Şahıs kartında "Yazımlar" bölümü: her yazım standardı (DİA, EI3 …), dili ve kaynağıyla.
  Kaynaksız yazım öyle işaretlenir. Kopyala yalnız panoya yazar, atıflar değişmez.

### Denetim düzeltmeleri

- İhtilaflı vefat veya doğum rivayetlerinden yalnız birine göre imkânsız görünen ilişki ve
  eser nispeti artık engellenmez; "şüpheli" uyarısıyla kaydedilir. Bütün rivayetlere göre
  imkânsızsa engel sürer.
- Masaüstü eşitlemesinde aynı Künye ID'li iki ayrı kayıt bütün eşitlemeyi durdurmaz:
  yalnız o kayıt bekletilir ve bildirilir. Öteki kayıtlar eşitlenir.
- Word'deki Şahıslarım'a kaynaklı eklenen mezhep, disiplin, kurum ve yer bilgisi
  "Word'den al" ile Vefeyât Atlası süzgeçlerine gelir.

### Vefeyât Atlası

- Masaüstünde bir şahsı merkeze alıp kaynaklı bağlantılarını, hocalarını
  ve talebelerini izleyin. Yaklaşık tarihler ≈ ile görünür. Yer ve kurum
  dağılımından ilgili şahıslara geçebilirsiniz.
- Word’de **Şahıs dökümü → Panoya kopyala** çıktısını Atlas’ta **Word dökümü al**
  alanına yapıştırın. Atıf alanındaki adlar ve yalnız anılanlar ayrı sayılır.
  Dökümü kaldırabilir veya Atlas sekmesini kapatabilirsiniz.

### İlmî ilişkiler ve ad benzerliği

- Masaüstü Vefeyât aramasından **İlmî ilişkiler** ile kaynak, cilt, sayfa,
  yer, tarih ve kesinlik girilebilir. Kayıt iki şahıstan da görülebilir.
  Veriler bu cihazın SQLite dosyasında tutulur, eşitlemeye girmez.
- Künye içinde aynı ada birden fazla aday varsa **Paragraf ve dipnotlarla
  karşılaştır** düğmesi ipuçlarını açıklar. Seçim kullanıcıya aittir.
  WordApi 1.5 bulunmuyorsa yalnız paragraf değerlendirilir.

### Yerel Tabakat pilotu (`claude/adim-11-tabakat`)

- Masaüstü Vefeyât aramasında bir şahsın yanındaki **Tabakat** düğmesiyle
  en çok üç yerel PDF'deki başlık adaylarını karşılaştırın. Sayfa düğmesi
  ilgili PDF'yi açar. Yazım, OCR ve satır düzeni nedeniyle adaylar eksik olabilir.
- Şahsı ve konumu kontrol edip onayladığınızda pasaj başlangıcı kaynaklı bir
  fişe dönüşür. **Fişler → Tahkik · pasajı denetle** konumu ve metni yeniden
  kontrol eder. Bu işlemler Word'de arka planda çalışmaz.

### Kimlik düzeltmeleri (`claude/adim-11-kimlik`)

- Kendi şahıslarım'da kayıt düzenlemek için **Düzenle**'yi kullanın. Ad veya tarih
  düzeltmesi KP'yi değiştirmez. Bağlantısız Şahıslar satırlarında kalıcı bir
  **Kayıt ID** sütunu kullanılabilir. Mevcut tabloya sonradan eklenirse eski kararların
  denetlenmesi gerekir.
- Farklı DİA kimliklerine sahip adaşlar ayrı tutulur. Belirsiz kart ilk satırı seçmez.
  Masaüstünde Vefeyât sonuçları KP, katalog kökenli kitaplar KB, PDF okuyucunun eser
  seçimi varsa KE gösterir. Arama yeni şahıs kaydetmez.
- Çelişkili baskı bağlantısı reddedilir. Birleşen eserlerde farklı nispetler
  ihtilaflı gösterilir. Eski metinlerdeki atıf anahtarları değiştirilmez.
- Ayrı zarflardaki aynı Künye ID eşitlemeden önce bildirilir. Bu durum hâlâ
  uzlaştırma gerektirir. Kimlik üretimi artık BigInt gerektirmez.

### Önceki paketlerin dağıtım durumu

Aşağıdaki depo ve kart özellikleri `main` üzerinden deneme kanalına geçti.
Kararlı Word eklentisi `v0.5.0-beta.1` olarak kaldı. Yeni kimlik değişiklikleri bu
yayınlara dahil değildir.

### Eklenen

- **Künye Masaüstü → Yedekler → Eski eserleri taşı…** ile eski eserlerinize
  Künye ID verebilirsiniz. Önce ayrı bir veritabanı yedeği alınır. PDF bağları,
  başlık, müellif ve notlar korunur. Yeni eserler kimliğini ilk kayıtta alır.
- Masaüstü şahıs ve eser kayıtları için eşitleme desteği eklendi. Çakışmada
  iki sürüm incelenebilir. Eklenti kararları ve ekleri için aktarım henüz açılmadı.
- **Şahıslarım** (Vefeyât sekmesi → Katalog): Şahıslar tablosu ve belgedeki kendi kayıtlarınız
  tek listede.
  - Her kişinin değişmez bir Künye ID'si, kökeni, ölüm tarihi ve DİA bağlantısı görünür.
  - Tablo ile DİA'nın farklı tarihleri "ihtilaflı" diye gösterilir.
  - Katalogda aynı adlı biri varsa kendiliğinden birleştirilmez; "Aynı kişi" ya da "Farklı
    kişiler" diye siz seçersiniz. Karar geri alınabilir ve tam yedeğe girer.
  - "Farklı kişiler" dediğiniz tablo kişisi Vefeyât'ta adaşının yanında ayrı seçenek olur.
- Şahıslarım → **Ayrıntı**: kişiye kaynaklı bilgi eklenir (mezhep, ilmî gelenek, disiplin, şehir,
  kurum, biyografik kaynak; Wikidata, VIAF, ISNI, ORCID).
  - Kaynak kütüphanenizden seçilir ya da elle yazılır; cilt/sayfa ve kesinlik girilir.
  - Mezhep ve gelenek kaynaksız eklenmez.
  - Tarih rivayetlerinden biri reddedilebilir: silinmez, "reddedildi" diye kalır, geri alınabilir.
  - Eklenenler tam yedeğe girer.
- **Şahıs kartı** (Vefeyât sekmesi → seçili ad): metinde bir ad seçince kişinin Künye ID'si,
  kökenleri, tarih rivayetleri ve kaynaklı bilgileri; kütüphanenizdeki eserleri (neşir, tahkik ve
  tercümeler ayrı; yalnız soyadıyla eşleşenler "muhtemel" diye işaretli) ve başlığında adı geçen
  kayıtlar. Karttan kaynak sepete eklenir, kayıt açılır, yerleşik katalogda aranır ve bilgi eklenir.
  Kart kapalı gelir, açılınca hesaplanır.
- Kartta aynı eserin baskılarını onayınızla gruplayabilir, grubu ayırabilirsiniz.
  Her baskının atfı korunur. Gruplama kararları tam yedeğe girer.
- **İlgili notlar** açıldığında kütüphaneniz taranır. Masaüstünde **Word eşitlemesi**
  bölümünden aldığınız şahıs kartı dosyasını açarsanız kaynaklı eser nispetlerini,
  ihtilafları ve ilgili fişleri görebilirsiniz. Bu dosya tüm etkin kaynakların
  fiş ve yorumlarını içerir. Yerel bir klasörde saklayın. Eklenti dosyayı
  yalnız açık oturumda kullanır.

- Ortak çekirdekte şahıs ve eser otoritesi (`src/core/otorite/`, ADR-0006): denetim haneli
  Künye ID (şahıs, eser, versiyon, baskı, nüsha, pasaj), kaynaklı ve ihtilaflı bilgi, hicrî/milâdî
  tarih aralıkları, DİA kataloğu + Şahıslar tablosu + Kendi şahıslarım bütünleştirmesi, eser
  ilişkileri (şerh, hâşiye, ihtisar, reddiye, tercüme…), kronolojik tahkik, bağlamsal teşhis,
  alfabeler arası aday eşleştirme, tembel dilimli ad dizini, yerleşik katalogla bütünleşme.
- `bench/otorite.ts` ölçüm betiği; birim testleri.

### Düzeltilen

- Tarih okuyucu: takvimi yazılmamış ve hicrî olamayacak kadar büyük yıl (1450'den büyük) milâdî
  sayılır. Daha küçük yalın yıl eskisi gibi "takvimi belirsiz" kalır.

### Bilinen sorunlar

- KI-096…KI-108.

## Yayımlanmamış — Adım 9 kapanışı (`claude/adim-9-tamamlama` dalı)

### Eklenen

- PDF belge ayarlarında basılı sayfa düzeltmesine "Önek" alanı (A-12, Ek 3 gibi numaralar);
  numara önekiyle birlikte yazılırsa önek ayrılır (KI-085).

### Güvenlik

- Connector'ın PDF indirmesi bağlantıyı ad çözümünde denetlenen IP adresine sabitler; DNS
  yeniden bağlamayla denetimden sonra yerel ağa yönelme payı kapandı (KI-094).

## Yayımlanmamış — masaüstü ve Connector simgesi

- Künye Masaüstü (pencere, Windows kurulum paketi ve kısayol simgesi, kenar çubuğu başlığı) ve
  Künye Connector, Word eklentisinin logosunu kullanır; simgeler aynı SVG'den üretilir
  (`node scripts/desktop-icons.mjs`).

## Yayımlanmamış — transkripsiyonsuz yazımda ayn (`claude/duzeltme-ayn` dalı)

### Değişen

- Transkripsiyonsuz kitap adlarında ayn artık her durumda, transkripsiyondaki işaretiyle (ʿ)
  yazılır: "el-Câmiʿu’s-sahîh", "el-ʿİlel", "Mecmaʿu’z-zevâid", "Caʿfer" (önceden ‘ ile ve yalnız
  bazı konumlarda yazılıyor, kelime başında, uzun ünlüden sonra ve harfi tarifli ekten önce
  düşüyordu; kullanıcı kararı, KI-090). Hemze kuralı değişmedi ("Fevâid", "Kur’ân"). Kayıtlar
  değişmez; yalnız "Transkripsiyonsuz" seçili belgelerde, sonraki güncellemede görünür.

## Yayımlanmamış — PDF araştırma merkezi (`claude/adim-9a-pdf` dalı, Adım 9A)

Yalnız Künye Masaüstü; Word eklentisinin davranışı değişmez. Ayrıntı: `docs/RAPOR-ADIM-9A.md`.

### Eklenen

- PDF okuyucu: sekmeler, yan yana iki bölme, küçük resimler, içindekiler, yer imleri, PDF içi
  arama; metin seçimi, renkli işaretleme, alt çizgi, sayfaya ya da metne bağlı açıklama.
- Seçili pasajdan kaynaklı fiş (basılı ve fiziksel sayfa ayrı); fiş listesi.
- Kaynaklar arası tam metin araması (ayrı süreçte metin çıkarma, ayrı FTS5 dizini, Arapça
  duyarlı katlama).
- Basılı sayfa ↔ fiziksel sayfa eşlemesi (PDF etiketleri, kullanıcı düzeltmesi önceliklidir);
  PDF'nin baskı, cilt ve esere bağlanması; çok cilt ayrı dosya.
- İsteğe bağlı OCR (Türkçe, Arapça, İngilizce; uygulamayla gelen dil verisi, çevrimdışı).
- İşaretlerin taşınabilir dosyaya aktarımı (`kunye-isaretler` v1, özgün PDF'nin SHA-256'sıyla).

### Güvenlik ve veri bütünlüğü

- Özgün PDF hiç değiştirilmez; işaretler veri tabanında ayrı tutulur.
- Büyük PDF belleğe tümüyle alınmaz (64 KB'lık Range okuma, en çok 10 çizili sayfa).

### Bilinen sorunlar

- KI-081…088 (`docs/KNOWN-ISSUES.md`); gerçek taranmış kitaplarla ve Windows'ta kullanıcı
  bilgisayarında denenmedi.

## Yayımlanmamış — Künye Connector (`claude/adim-9b-connector` dalı)

Word eklentisinin davranışı değişmez. Eklenti mağazada yayımlanmadı; geliştirici kipinde yüklenir
(`connector/README.md`).

### Eklenen

- **Künye Connector** tarayıcı eklentisi (Chrome, Edge; Firefox manifesti): açık sayfanın
  künyesini sayfanın kendi üstverisinden (citation_*, Dublin Core, JSON-LD, COinS, PRISM) okur,
  düzenlenebilir formda gösterir, onayınızla Künye Masaüstü'ne kaydeder. Her alanın hangi
  etiketten geldiği yazılır; sayfada olmayan bilgi yazılmaz. DİA maddesinin künyesi yerleşik
  DİA kataloğundan gelir.
- Kütüphanede zaten olan kaynak (DOI, ISBN ya da başlık + yazar + yıl) için uyarı; ikinci
  kayıtta yeni kayıt açılmaz, sayfa adresi var olan kayda bağlantı olarak eklenir. Yerleşik
  katalogda doğrulanmış künyesi olan kaynak için öneri.
- İstenirse PDF: masaüstü indirir, çerez göndermez, yerel ağ adreslerine gitmez, yalnız gerçek
  PDF'yi kaydeder.
- Masaüstü yoksa künye dosya olarak indirilir ya da CSL JSON olarak panoya kopyalanır.
- Masaüstü → Eşitleme: "Connector bağlantısını aç" (varsayılan kapalı), eşleştirme kodu,
  bağlı eklentiler listesi ve bağlantıyı kaldırma.

### Güvenlik

- Eklenti izinleri: `activeTab`, `scripting`, `storage`; yalnız 127.0.0.1 için isteğe bağlı izin.
  Arka plan betiği, takip ve analitik yok; masaüstü dışında istek yok (testle denetlenir).
- Eklenti yalnız künye denetletme ve kaydetme yetkisi alır, kütüphaneyi okuyamaz; jeton
  eşleştirildiği eklentiye bağlıdır.

### Bilinen sorunlar

- Yalnız Linux'ta Playwright'ın Chromium'unda denendi; kurulu Chrome/Edge, Windows ve Firefox'ta
  denenmedi (KI-091). Diğerleri: KI-092…095.

## 0.4.0-rc.2 — Word eklentisi yaması (kararlı kanal; `v0.4.0-rc.1` + bu düzeltme)

### Düzeltilen

- Atıf ekle bazı Word sürümlerinde "Cannot read properties of undefined (reading 'joinWith')"
  hatasıyla duruyordu: Word imleç konumunu boş döndürdüğünde kod sonucun var olduğunu
  varsayıyordu. Konum okunamazsa atıf artık her zamanki gibi yeni dipnot olarak eklenir;
  dipnot içi birleştirme yalnız konum kesin bilindiğinde yapılır. Smoke testine bu durumun
  regresyon denetimi eklendi.

## Yayımlanmamış — Künye Masaüstü ilk sürümü (`claude/adim-8-kunye-desktop` dalı)

Word eklentisinin davranışı değişmez (yalnız parçalı katalog araması `src/core/sharded.ts`'e
taşındı, aynı davranışla). Masaüstü paketi yayımlanmadı; Windows kurulum paketi yalnız CI yapıtı
olarak, imzasız üretilir.

### Eklenen

- Künye Masaüstü (`desktop/app`, Electron): üç bölmeli arayüz (kütüphane/koleksiyon/etiket/
  kayıtlı arama/modüller; sanal liste; ayrıntı ve düzenleme), sekmeler ve ayrı pencereler.
- Kaynak oluşturma/düzenleme, koleksiyon ve alt koleksiyon, etiket, kayıtlı arama, mükerrer bulma
  ve birleştirme, çöp; ekler (PDF Künye içinde ya da sistemde), atıf ve kaynakça önizlemesi.
- Eklenti yedeğinden taşıma ve doğrulama; Zotero RDF, CSL JSON, BibTeX, RIS içe; RDF, CSL JSON,
  RIS, BibTeX, BibLaTeX, CSV, Künye yedeği dışa.
- DİA maddeleri ve Vefeyât (çevrimdışı), makale ve kitap kataloğu (parçalı, önbellekli,
  çevrimiçi katalog kapatılabilir).
- Word eşitlemesi (dosya paketi): Word yedeğini üç yollu alma, çakışmaların iki değeriyle
  çözümü, Word'e paket.
- Günlük otomatik yedek, tam yedek (ekler dahil), geri yükleme; onaylı ve özet doğrulamalı
  güncelleme denetimi.
- SQLite şema 2: liste dizinleri (100.000 kaynakta ilk sayfa ≈105 ms, sonraki sayfa 1–2 ms).
- Windows NSIS kurulum paketi ve CI'da kurulum/güncelleme/kaldırma/yeniden kurma denemesi.

### Güvenlik

- Arayüz sandbox'ta, Node erişimsiz, sıkı CSP; izin listeli IPC ve gönderen denetimi; dosya
  yolları yalnız işletim sisteminin dosya penceresinden; arayüzden ağ istekleri engelli.

### Bilinen sorunlar

- KI-073 (imza yok), KI-074 (yalnız Windows sanal makinesinde doğrulandı), KI-075…080.

## Yayımlanmamış — masaüstü mimarisi prototipi (`claude/adim-7-masaustu-mimari` dalı)

Kararlı kanalda eklentinin davranışı değişmez; prototip `desktop/` altındadır. Deneme kanalına
yalnız geçici KI-066 bağlantı denemesi eklenir.

### Eklenen

- Ortak çekirdek sınır denetimi ve yeniden kullanım ölçümü (`npm run check:core`; her
  `npm test`'te çalışır).
- Masaüstü mimari prototipi: eşitleme çekirdeği, SQLite + FTS5 deposu, güvenli yerel API,
  Electron ve Tauri kabukları, ölçümler. Kararlar: `docs/adr/` (kabul edildi; kabuk Electron).
- Deneme kanalı: Aktar sekmesinde geçici "Masaüstü bağlantısı denemesi" (KI-066); masaüstü
  deneme uygulaması ve kılavuz (`docs/KI-066-DENEME.md`).

### Güvenlik

- Masaüstü portları (127.0.0.1/localhost 41760–41763) yalnız deneme kanalının CSP'sine eklenir;
  kararlı kanalın CSP'si değişmez (smoke denetler).

### Değişen

- `src/core/search.ts`: puanlama ve sıralama işlevleri dışa açıldı (davranış aynı).

## Yayımlanmamış — gerçek Word doğrulama paketi (`claude/adim-6-gercek-word` dalı)

### Eklenen

- Gerçek Word'de performans ve doğruluk doğrulaması için kılavuz (`docs/GERCEK-WORD-PERFORMANS.md`)
  ve paket (`npm run paket:gercek-word`): işaretli senaryo noktaları olan yapay belgeler
  (700 sayfa/5.000 atıf, 1.500 sayfa/10.500 ve 20.000 atıf), her adımın beklenen dipnot metinleri,
  Windows ölçüm aracı, formlar. Önceki Künye, yeni Künye ve Zotero karşılaştırması için.
- Ölçüm kayıtlarının özeti: `scripts/olcum-ozet.mjs`.

### Değişen

- Pencerenin performans kaydı son 2.000 işlemi tutar (önce 300) ve kopyalanan kayıtta saat
  başlangıcı (`timeOrigin`) bulunur.

## Yayımlanmamış — artımlı atıf motoru (`claude/adim-5-artimli-motor` dalı)

### Eklenen
- Artımlı atıf motoru: dipnot ekleme, silme, düzenleme ve taşımada yalnız etkilenen atıflar
  yeniden hesaplanır; sonuç tam güncellemeyle birebir aynıdır (eşdeğerlik testleri).
- Güncelleme kipi (Belge sekmesi): Akıllı güncelleme (varsayılan) ve Hızlı yazım. Hızlı yazımda
  dipnot hemen eklenir; biçimi kesinleşmemiş atıflar üstte bildirilir, belgeyle saklanır,
  yazıma ara verince ya da "Şimdi kesinleştir" ile düzene girer.
- Uzun belgede tam hesap arka planda, parça parça yapılır; pencere ve Word bu sırada kullanılır.

### Değişen
- "Belgeyi güncelle" düğmesi "Nihai denetim" oldu: bütün atıflar baştan hesaplanır, önceki
  güncellemelerden farklı çıkan atıf sayısı bildirilir, kaynakça yazılır.
- Atıf önizlemesi belgedeki atıf sayısından bağımsız (ayrı motor).
- Kaynakça, kısaltmalar listesi ve belge ayarı yalnız değiştiklerinde yeniden yazılır.

### Düzeltilen
- Eser verisi (ör. yazar adı) değişince aynı motorda yapılan güncellemenin kaynakça sırasını
  eski veriye göre bırakabilmesi (citeproc kayıt defteri); her tam hesap yeni motorla yapılır.

### Bilinen sorunlar
- KI-057 (APA/Chicago'da artımlı yol kapalı), KI-058 (eser adı/başlığı değişince tam hesap),
  KI-059 (açılışta bir kez arka planda tam hesap), KI-060. Gerçek Word'de ölçülmedi (KI-056).

## Yayımlanmamış — performans laboratuvarı (`claude/adim-4-performans` dalı)

### Eklenen
- Performans laboratuvarı: `npm run bench:core` (çekirdek motor), `npm run bench:word` (taklit
  Word), `npm run bench:docx` (gerçek Word deneme belgeleri, 100–1.500 tahmini sayfa); tohumlu
  yapay derlem; sonuçlar `bench/results/`.
- Bilgi sekmesinde "Performans kaydı": her işlemin Word ve Künye süresi, Word gidiş-dönüş sayısı,
  panoya kopyalanır (yalnız bellekte tutulur, hiçbir yere gönderilmez).
- `docs/GERCEK-WORD-OLCUM.md`; `docs/BENCHMARKS.md` taban ölçüm, darboğazlar, önerilen sıra.

### Bilinen sorunlar
- KI-051…KI-056 (donma, önizleme, kaynakça düğmesi, büyük kütüphanede arama; gerçek Word ölçümü
  yok). Performans iyileştirmesi bu dalda yapılmadı.

## 0.4.0-rc.1 (2026-12-10; etiket `v0.4.0-rc.1` → `4c908f6`, kararlı kanal)

İlk kararlı sürüm adayı; kullanıcı onayıyla etiketlendi ve sitenin köküne bağlandı
(`release.json`). Etiket, 2026-12-10'da canlıda olan sürümdür: Adım 3, Adım 4 (performans
laboratuvarı, aşağıda) ve o güne kadarki katalog güncellemeleri. Artımlı motor (Adım 5) ve gerçek
Word paketi (Adım 6) bu sürümde **yok**; deneme kanalındadır. Sonraki katalog güncellemeleri yeni
bir etikete kadar yalnız deneme kanalına çıkar.
Sürüm, 0.3'te `main`'e birleştirilmiş Adım 2 (güvenlik ve veri bütünlüğü) değişikliklerini de
içerir.

### Eklenen
- Kararlı ve deneme kanalı: kök kararlı sürüm, `deneme/` yeni özellikler. Deneme kanalı
  "Künye (deneme)" adıyla ayrı eklenti olarak yan yana kurulur ve ayrı kütüphane kullanır.
- Dışa aktarımda (RDF, CSL JSON, RIS, BibTeX) dosya geri okunur; taşınamayan bilgiler (notlar,
  etiketler, koleksiyonlar, alanlar, roller) iletide sayısıyla bildirilir.
- İSNAD denetim listesi testleri; kılavuz farklarının gerekçe kaydı.
- `docs/SURUM.md` (kanallar, güncelleme, geri dönüş), `docs/GERCEK-WORD-KONTROL.md`.

### Değişen
- Kaynakça sıralaması ayn/hemze ve baştaki harf-i tarifi (el-, et-…) yok sayar.
- Ansiklopedi-Web maddesinde editörler yalnız yayınevi varsa yazılır (kılavuz s. 97).
- İSNAD metin içi: tarihsiz eserde "ts.", günü ayı belli kaynaklarda tam tarih, e-posta
  kaynakçasında alıcı parantezsiz.
- Serbest künye: "Ebû …" iki sözcüklü adlar tek ad; nesepli adlarda ("… b. …") soyadı ilk isim;
  bilinen ad ve tek numaralı dergi cilt/sayı belirsizse işaretlenir; kısa ve hadis atıfları künye
  sanılmaz; yazma eserden sonra varak okunur.
- Yeniden içe aktarmada (CSL JSON, RIS, BibTeX) biçimin taşımadığı bilgi kütüphaneden korunur.

### Düzeltilen
- DİA ve dergi maddelerinde cilt iki kez yazılıyordu ("13/13/490").
- Bozuk DOI RIS dışa aktarımını bütünüyle düşürüyordu.
- RIS/BibTeX'te "1374/1955" gibi tarihler kayboluyordu; not satırları birleşip nâşir gibi rolleri
  bozuyordu.
- Yeniden içe aktarma ve eşitleme notları, etiketleri, atıf sistemi seçimini siliyordu.
- Başka atıf programında elle düzenlenmiş atıflar dönüştürmede eziliyordu.

### Güvenlik
- HTML raporunda notlar temizlenir; rapor sayfası betik çalıştırmaz (CSP).

### Bilinen sorunlar
- Gerçek Word'de denenmedi (KI-005, `docs/GERCEK-WORD-KONTROL.md`).
- Metin içi kılavuzla 67 fark gerekçe kaydına bağlanmadı (KI-045); serbest künyede cilt/sayı
  eşiğin altında (KI-011).
- Açık P0: KI-006 (büyük belgede biçimleme maliyeti, E2).

## Yayımlanmamış (0.3.0-dev, `claude/adim-0-proje-hafizasi` dalı)

### Eklenen
- Proje hafızası: `CLAUDE.md`, `AGENTS.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`,
  `docs/ACCEPTANCE.md`, `docs/PROGRESS.md`, `docs/BENCHMARKS.md`, `docs/TEST-REPORT.md`,
  `docs/KNOWN-ISSUES.md`, bu dosya.

## Yayımlanmamış (`claude/adim-2-guvenlik` dalı)

### Güvenlik
- Not temizleyicisi yeniden yazıldı; bütün adresler tek süzgeçten geçer; pencerelerde CSP.
- Bağımlılık uyarıları giderildi (xmldom, fflate, vitest, esbuild); CI ve yayında `npm audit`.
- Wikidata yenilemesi doğrudan yayımlamaz, PR açar; yayın smoke testine bağlı.
- Kurulum betikleri manifest adresini denetler.

### Değişen
- Belgeye yalnız atıf yapılan eserlerin künyesi yazılır; tam kütüphane yedeği isteğe bağlı
  (varsayılan kapalı). Başka kütüphanenin yedeği yalnız onayla, seçilen kayıtlarla eklenir.
- Teslim temizliği belgedeki Künye ayarlarını ve yedeği kaldırır, kapsamını gösterir.
- Tam yedek çöp kutusunu, aramaları, şahısları, stilleri içerir; bozuk yedek reddedilir.
- Eşitleme çakışmasında yerel değişiklik korunur, kullanıcıya sorulur.
- Çevrimiçi kütüphane anahtarı şifreli saklanır.

### Düzeltilen
- Depo hatası artık boş kütüphane gibi görünmez; şema yükseltmesinden önce yedek alınır.
- El yazısı dipnot çevirisi metni değişmiş dipnota yazmaz; metin kutusuna atıf eklenmez.
- Kalıcı silinen kayıtlar eski belge yedeğinden geri gelmez.

## 0.3 (main üzerinde yayımlananlar, 2026-12)

### Eklenen
- Tek adımlı kurulum: kurulum sayfası (`kur.html`), Windows PowerShell ve Mac betikleri;
  şerit değişince pencerede "yeniden kurun" uyarısı (manifest adreslerinde şerit parmak izi).
- K¹ amblemi; logo, koyu logo, eklenti ve şerit simgeleri.
- Vefeyât Künye'ye katıldı: tek eklenti, tek şerit (Atıf ve İSNAD, Kütüphane, Vefeyât, Tercihler,
  Teslim, Veri ve yardım), tek sağ tık menüsü; eski Vefeyât verisinin belgeden aktarımı; Künye
  atıflarındaki adlar ilk geçiş sayılmaz; Şahıslar tablosu ek katalog.
- Yerleşik katalog: DİA, kitap ve makale katalogları; sonuçlarda PDF/Aç bağlantısı; eski
  kütüphane kayıtlarına katalogdan bağlantı.
- İngilizce adlar EI3 yazımıyla.

### Değişen
- Dışa aktarılan dosya adları `kunye-` ile başlar.
- Yerleşik katalog araması yazmaya ara verilince yapılır; kütüphane listesindeki bağlantı
  aramaları yalnız görünen satırlar için, en çok ikisi aynı anda; bulunanlar toplu kaydedilir.

### Düzeltilen
- Kaynak düzenleyici önizlemesi HTML yerine metin parçalarıyla kurulur (dış veriden HTML sızmaz).
- Windows kurulumu: Akıllı Uygulama Denetimi'nin engellediği indirilen `.cmd` dosyası kaldırıldı.
- Kılavuzdaki önbellek temizleme adımı Künye kütüphanesinin bulunduğu `webview2` klasörünü
  hariç tutar.

### Güvenlik
- İçe aktarılan dosyalara 200 MB sınırı (eski Vefeyât verisi aktarımı).
- Belgedeki kütüphane kopyası 2 MB'ı geçince kullanıcıya bildirilir (mahremiyet sorunu
  KI-003 açık).

## 0.1–0.2 (2026-11)

- VBA sürümünden (0.3.41, arşivlendi) Office.js'e geçiş: TypeScript çekirdeği, Word yan paneli,
  GitHub Pages yayını.
- Zotero uyumlu kütüphane, İSNAD 2 stilleri ve denetimi, otomatik dipnot güncelleme, kaynakça,
  içe/dışa aktarma, eski belgeleri dönüştürme, fotoğraftan/PDF'ten ekleme.
