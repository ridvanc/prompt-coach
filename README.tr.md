<p align="center"><img src="assets/banner.svg" alt="prompt-coach" width="100%"></p>

<h3 align="center">Claude'un ilk seferde doğru anladığı istekler yaz.</h3>

<p align="center"><a href="README.md">English</a> · <a href="#kurulum">Kurulum</a> · <a href="#neye-bakar">Neye bakar</a></p>

Yapay zekâyla çalışırken tekrar yapılan işin çoğu kötü koddan gelmez. İstekte kullanıcının kim olduğu, liste boşken ne olacağı ya da dışa aktarımın yeni filtreye uyup uymayacağı hiç yazılmamıştır. prompt-coach, bu boşlukları her istekte, daha tek satır kod yazılmadan yakalayan bir Claude Code eklentisidir.

## Nasıl görünür

<p align="center"><a href="assets/demo-tr.mp4"><img src="assets/demo-tr.gif" alt="Demo: belirsiz bir istek Coach notu, yeniden yazılmış istek ve üç seçenek alır; eksiksiz bir istek doğrudan işe geçer; ilerleme raporu haftadan haftaya azalan yeniden yazımları gösterir" width="360"></a></p>

<p align="center"><a href="assets/demo-tr.mp4">▶ Dikey video, 47 saniye (MP4, 1080×1920)</a> · <a href="assets/demo-en.mp4">English</a></p>

<p align="center"><img src="assets/demo-tr.svg" alt="Claude, Coach notu, yeniden yazılmış istek ve üç seçenekle cevap verir" width="720"></p>

Her cevap bir **🧭 Coach notu** ile başlar: isteğini güçlendirecek tek şey; önemli bir eksik yoksa isteği neyin netleştirdiğini birkaç kelimeyle söyler. Önemli iki veya daha fazla nokta açıksa ya da yüksek riskli bir istek (para, saklanan veri, yetki, silme, toplu değişiklik) kritik bir bilgiyi açık bırakıyorsa Claude koda dokunmadan durur (tahmin cevap yerine geçmez), **✍️ Coach böyle yazardı:** başlığıyla isteğini uygulanabilir hâle getirir (aynı amaç ve kapsam, uydurulmuş iş kuralı yok, tahminler *(varsayım)* işaretli) ve seçtirir: **Coach versiyonuyla devam**, **Benim yazdığımla devam** ya da **Düzenleyip yazacağım**.

Her not sana istek yazmayla ilgili bir şey öğretir. Birkaç gün sonra o satırları kendin yazmaya başlarsın.

## Neye bakar

| # | Nokta | Arkasındaki soru |
|---|---|---|
| 1 | Davranış | Kim, hangi durumda, ne görür, neyi yapabilir veya yapamaz, neden? |
| 2 | Kapsam | "Diğerlerini de düzelt" dendiğinde ne dahil, ne hariç, bunu ne koruyor? |
| 3 | Uç durumlar | Yetki yok, kısmi erişim, boş veri, onay bekliyor, büyük veri, hata, pasif kayıt, sürüm çakışması, çift tıklama, geç gelen cevap |
| 3b | Yan etkiler | Başka ne gönderiliyor, kayboluyor, birleşiyor, yeniden sayılıyor ya da mail atılıyor; onay metni önce ne söylüyor? |
| 3c | Ölçek | Arama, filtre ve sayım limitten önce mi çalışıyor ki liste, sayım, dışa aktarım ve rapor aynı sonucu versin? Ne arka plana gidiyor? |
| 3d | Metin ve sayılar | Sistem metinleri kullanıcının dilinde; limitler ayardan, koda yazılmaz |
| 4 | Önce tasarım | UI: durum tablosu, URL durumu, kaydedilmemiş değişiklik kuralı. Backend: sözleşme, kilit, tekrar deneme, zaman aşımı |
| 4b | Ekran ayrıntıları (UI) | Yüklenirken eski sayı yok, toplam KPI'ya eşit, ham id yok, aksiyonlar hizalı, durum kolonları sabit |
| 5 | Bitti tanımı | Tasarımın her maddesi işaretli, testler, ekran görüntüsüyle kontrol ya da gerçek endpoint çağrısı, üretilen dosyalar commit'li |
| 6 | Soru ve hatalar | Ekran veya endpoint, kayıt, ne oldu, ne bekleniyordu |

### Nasıl değerlendirir

- **Derinlik isteğe göre değişir.** Yeniden adlandırma, açıklama, yazım hatası ya da stil değişikliği kısa bir not alır, soru almaz. Filtre, form ya da API değişikliği yalnız uygulamayı değiştirecek eksikleri alır. Ödeme, şema ve veri taşıma, yetki, geri alınamayan ya da toplu değişiklikler, çok ekranlı akışlar ve arka plan işleri uç durumlar ve yan etkiler açısından daha yakından incelenir; kritik bir bilgi (kural, tutar, mevcut veri, kimin yapabileceği, ne kaybolacağı) açıksa Claude'un tahmini büyük ihtimalle doğru olsa bile durur. Bu kararı Claude yönergeye bakarak kendisi verir; anahtar kelime puanlaması ve ek model çağrısı yoktur.
- **İsteğe uymayan madde eksik sayılmaz.** Bir madde yalnız isteğe uyuyorsa, istek onu zaten ima etmiyorsa, proje onu zaten belirlememişse ve yanlış tahmin doğruluğa, güvenliğe, kullanılabilirliğe, veri bütünlüğüne ya da kapsama zarar verecekse eksik sayılır. Yeniden adlandırma tekrar deneme kuralı istemez; salt okunur ekran kilit istemez; ödeme ise idempotency ve hata durumu isteyebilir.
- **Önce proje gelir.** Claude, zaten bildiğini ya da kolayca görebileceğini (`CLAUDE.md`, aşağıdaki kuralların, isteğin dokunduğu dosyalar, benzer bir özellik) konvansiyonlar, API sözleşmeleri, doğrulama, hata yönetimi ve iş kuralları için kullanır. Projenin belirlediği şey tekrar sorulmaz ve projenin konvansiyonu genel maddelerin önüne geçer. Hook kodunu asla göndermez ve repoyu taramaz; Claude yalnız zaten okuyacağı dosyaları okur.

UI veya backend kuralları çalışma klasörüne göre seçilir: `.sln`, `.csproj`, `go.mod`, `pom.xml`, `pyproject.toml`, `Cargo.toml` ya da Express, Fastify, Nest, Koa veya Hono içeren bir `package.json` backend demektir; React, Vue, Svelte, Angular veya Next içeren bir `package.json` UI demektir, ikisinin de izi olmayan bir `package.json` da UI sayılır. `web/`, `client/`, `api/`, `server/` gibi klasörlere ve `apps/`, `packages/`, `services/` altındakilere de bakılır. İki taraf da bulunursa iki kural seti birden kullanılır ve Claude isteğe uyanı uygular.

## Ayak altında dolaşmaz

- `/` ile başlayan komutlar ve 15 karakterden kısa istekler atlanır.
- Kısa cevaplar (`evet`, `tamam`, `devam`, `pushla`, `ok`, `yes`) atlanır. Yalnız kısa olanlar: "evet ama onay bekleyen siparişler ayrı sekmede görünsün" bir istektir ve değerlendirilir.
- Coach önerisini onaylayan cevap ("coach versiyonuyla devam") tekrar değerlendirilmez.
- İsteğe `direkt` (ya da `direct`) ile başlarsan not gelir, Claude soru sormadan işe geçer. "Direkt ödeme seçeneği ekle…" ve "Direct users to the login page…" normal istek olarak okunur.
- `koç kapat` (ya da `coach off`) yazarsan koç o oturum için susar, `koç aç` (ya da `coach on`) ile geri gelir.
- Son notu puanlamak için `koç faydalı` ya da `koç faydasız` (ayrıca `coach 👍` / `coach 👎`, `coach useful` / `coach not useful`) yaz. Log açıksa rapor için kaydedilir; istek olarak değerlendirilmez.
- Soruyu cevaplayacak kimse yoksa (`claude -p`, CI) Claude notu verir ve beklemek yerine senin yazdığınla devam eder. Notun kendisi bile ayak altındaysa `PROMPT_COACH_MODE=off` kullan.

## Kurulum

```
/plugin marketplace add ridvanc/prompt-coach
/plugin install prompt-coach@prompt-coach
```

Node.js 18 veya üstü gerekir.

## Ayarlar

Ortam değişkenleri, hepsi isteğe bağlı. `MODE`, `SIDE`, `LANG` ve `COMMIT` bir kural dosyasında da verilebilir (aşağıya bak); ortam değişkeni önce gelir.

| Değişken | Varsayılan | Etki |
|---|---|---|
| `PROMPT_COACH_MATCH` | boş (her yerde) | Yalnız çalışma klasörünün yolu bu metni içeriyorsa çalışır, ör. `projem` |
| `PROMPT_COACH_SIDE` | otomatik | `ui`, `backend` ya da `both` (ikisi birden) kurallarını zorlar |
| `PROMPT_COACH_LANG` | isteğin dili | Notun ve yeniden yazımın dili, ör. `Turkish` |
| `PROMPT_COACH_COMMIT` | kullanıcıya görünen davranışı anlatan tek satır commit | Ekibinin commit stili, "bitti tanımı"nda kullanılır, ör. `Conventional Commits` |
| `PROMPT_COACH_MODE` | `normal` | `quiet`: not yalnız koçun duracağı durumda gelir. `strict`: istek önemli her maddeyi kapsamıyorsa yeniden yazım ve soru gelir. `off`: koç hiçbir şey yapmaz |
| `PROMPT_COACH_LOG` | kapalı | `stats`: yalnız sayılar (istek uzunluğu, koçun not yazıp yazmadığı, yeniden yazıp yazmadığı, hangi seçeneği seçtiğin, puanların), hiçbir metin yok. `prompts` (ya da eskisi gibi `1`): istek ve not metni de, anahtar ve şifreler maskelenerek. `~/.claude/prompt-coach/prompts.jsonl` dosyasına yazılır, `/prompt-coach:report` bunu okur |
| `PROMPT_COACH_LOG_DAYS` | boş (hepsi saklanır) | Bu kadar günden eski log satırlarını her yazmada ve her raporda siler, ör. `90` |

## Ekibinin kuralları

Repoya `.claude/prompt-coach.md` koyarsan koç her isteği bu kurallara göre de değerlendirir; yerleşik maddelerle çeliştiği yerde senin kuralın geçerlidir. Dosyayı commit'lersen ekipteki herkes aynı kontrolleri alır. Çalışma klasöründen git köküne kadar en yakın dosya geçerlidir; ilk 4000 karakteri satır sonundan kesilerek kullanılır.

```markdown
---
mode: strict
side: backend
---
7. Her yeni public endpoint OpenAPI spec'ine ve changelog'a eklenir.
8. Tutarlar para birimi koduyla gösterilir, çıplak sayı olmaz.
9. Geri alınamayan bir işlem neyin kaybolacağını söyler, geri alma ya da onay sunar.
```

`---` satırları arasındaki blok isteğe bağlıdır; repodaki herkes için `mode`, `side`, `lang` ve `commit` ayarlarını belirler.

Her projede geçerli kendi kuralların için aynı biçimde `~/.claude/prompt-coach.md` kullan. Ekibin kurallarından sonra kontrol edilir; ayarları, reponun belirlemediği yerlerde geçerlidir.

## Gelişimin

`PROMPT_COACH_LOG=prompts` açıkken `/prompt-coach:report` çalıştır. Claude son 30 günün isteklerini okur; en sık atladığın üç maddeyi gerçek bir parça ve onun daha güçlü hâliyle, haftalık eğilimi ve gelecek hafta çalışacağın tek alışkanlığı gösterir. Başka dönem ya da proje de isteyebilirsin: "son 7 günün koç raporu, sadece api".

Rapor olanları birbirinden ayırır: değerlendirilen istekler, yazılan notlar, koçun durup yeniden yazdığı istekler, sonra koç versiyonunu mu aldığın, kendi yazdığınla mı devam ettiğin, düzenlediğin mi yoksa cevap vermediğin mi, bir de 👍/👎 puanların. Koç versiyonunu seçmen onunla hemfikir olduğunu gösterir; sonucun daha iyi olduğunu kanıtlamaz ve rapor zaman kazancı iddia etmez. `PROMPT_COACH_LOG=stats` ile bu sayıları ve haftalık istek uzunluğunu alırsın; metin tutulmadığı için eksik maddeler tablosu olmaz.

## Gizlilik

- Log varsayılan olarak kapalıdır. O zaman diske yazılan tek şey geçici klasörde oturum başına küçük bir işarettir: oturumun listenin hangi sürümünü gördüğü ve koçu kapatıp kapatmadığın.
- `stats` hiçbir istek ya da not metni tutmaz. `prompts` metni API anahtarları, token'lar, şifreler, bağlantı dizeleri ve webhook adresleri maskelenmiş olarak tutar; maskeleme kalıplara dayanır, alışılmadık biçimdeki sırlar için ona güvenme.
- Eklenti hiçbir ağ çağrısı yapmaz: log senin bilgisayarında kalır. İsteklerin Claude'a her zamanki gibi gider; eklenti o bağlama yalnız kendi yönergesini ekler, kodunu ya da logu asla eklemez.
- Logu silmek için "koç logunu sil" de (rapor skill'i `report.js --delete` çalıştırır) ya da `~/.claude/prompt-coach/prompts.jsonl` dosyasını sil.

**1.4'ten geçiş:** değiştirmen gereken bir şey yok. `PROMPT_COACH_LOG=1` istek metnini kaydetmeye devam eder ve eski log satırları okunmaya devam eder. Metin tutulmasın istiyorsan `stats` kullan.

## Nasıl çalışır

Üç hook'a bağlı tek bir betik ([hooks/prompt-coach.js](hooks/prompt-coach.js)) ve bir rapor skill'i ([skills/report](skills/report)), bağımlılık yok. Testler: `node --test`. Demo videosu [assets/video/demo.html](assets/video/demo.html) ile çizilir; `node assets/video/render.js tr` (ya da `en`) Playwright ve ffmpeg ile yeniden kaydeder.

- `UserPromptSubmit` yönergeyi ve kontrol listesini Claude'un bağlamına ekler. Metnin tamamı (tarafa göre yaklaşık 5800 ila 7300 karakter, artı kuralların) oturum başına bir kez, koçun değerlendirdiği ilk istekle gider; sonraki isteklere yaklaşık 800 karakterlik kısa bir hatırlatma eklenir. Başka bir model çağrısı yapılmaz.
- `SessionStart`, liste bağlamda kalmamış olabileceği için sıkıştırma (compact), `/clear` ya da devam ettirmeden (resume) sonra listenin tamamını yeniden gönderir.
- `Stop`, yalnız `PROMPT_COACH_LOG` açıkken, koçun ne yaptığını rapor için kaydeder.

[evals/coach-eval.js](evals/coach-eval.js), davranışı kendi konvansiyonları olan küçük bir projede gerçek Claude çalıştırmalarıyla kontrol eder (basit isteklere yeniden yazım yok, uymayan maddeler gündeme gelmez, yüksek riskli istekler durdurulup yeniden yazılır). `claude` CLI'ı gerektirir ve token harcar, bu yüzden `node --test` kapsamında değildir.

## Lisans

[MIT](LICENSE)
