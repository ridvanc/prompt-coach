<p align="center"><img src="assets/banner.svg" alt="prompt-coach" width="100%"></p>

<h3 align="center">Claude'un ilk seferde doğru anladığı istekler yaz.</h3>

<p align="center"><a href="README.md">English</a> · <a href="#kurulum">Kurulum</a> · <a href="#neye-bakar">Neye bakar</a></p>

Yapay zekâyla çalışırken tekrar yapılan işin çoğu kötü koddan gelmez. İstekte kullanıcının kim olduğu, liste boşken ne olacağı ya da dışa aktarımın yeni filtreye uyup uymayacağı hiç yazılmamıştır. prompt-coach, bu boşlukları her istekte, daha tek satır kod yazılmadan yakalayan bir Claude Code eklentisidir.

## Nasıl görünür

<p align="center"><a href="assets/demo-tr.mp4"><img src="assets/demo-tr.gif" alt="Demo: belirsiz bir istek Coach notu, yeniden yazılmış istek ve üç seçenek alır; eksiksiz bir istek doğrudan işe geçer; ilerleme raporu haftadan haftaya azalan yeniden yazımları gösterir" width="360"></a></p>

<p align="center"><a href="assets/demo-tr.mp4">▶ Dikey video, 47 saniye (MP4, 1080×1920)</a> · <a href="assets/demo-en.mp4">English</a></p>

<p align="center"><img src="assets/demo-tr.svg" alt="Claude, Coach notu, yeniden yazılmış istek ve üç seçenekle cevap verir" width="720"></p>

Her cevap bir **🧭 Coach notu** ile başlar: isteğini güçlendirecek tek şey. Önemli iki veya daha fazla nokta eksikse Claude koda dokunmadan durur, **✍️ Coach böyle yazardı:** başlığıyla daha güçlü bir sürüm gösterir (tahminler *(varsayım)* işaretli) ve seçtirir: **Coach versiyonuyla devam**, **Benim yazdığımla devam** ya da **Düzenleyip yazacağım**.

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

UI veya backend kuralları çalışma klasörüne göre seçilir: `.sln`, `.csproj`, `go.mod`, `pom.xml`, `pyproject.toml`, `Cargo.toml` ya da Express, Fastify, Nest, Koa veya Hono içeren bir `package.json` backend demektir; React, Vue, Svelte, Angular veya Next içeren bir `package.json` UI demektir, ikisinin de izi olmayan bir `package.json` da UI sayılır. `web/`, `client/`, `api/`, `server/` gibi klasörlere ve `apps/`, `packages/`, `services/` altındakilere de bakılır. İki taraf da bulunursa iki kural seti birden kullanılır ve Claude isteğe uyanı uygular.

## Ayak altında dolaşmaz

- `/` ile başlayan komutlar ve 15 karakterden kısa istekler atlanır.
- Kısa cevaplar (`evet`, `tamam`, `devam`, `pushla`, `ok`, `yes`) atlanır. Yalnız kısa olanlar: "evet ama onay bekleyen siparişler ayrı sekmede görünsün" bir istektir ve değerlendirilir.
- Coach önerisini onaylayan cevap ("coach versiyonuyla devam") tekrar değerlendirilmez.
- İsteğe `direkt` (ya da `direct`) ile başlarsan not gelir, Claude soru sormadan işe geçer. "Direkt ödeme seçeneği ekle…" ve "Direct users to the login page…" normal istek olarak okunur.
- `koç kapat` (ya da `coach off`) yazarsan koç o oturum için susar, `koç aç` (ya da `coach on`) ile geri gelir.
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
| `PROMPT_COACH_MODE` | `normal` | `quiet`: not yalnız iki veya daha fazla madde eksikse gelir. `strict`: istek her şeyi kapsamıyorsa yeniden yazım ve soru gelir. `off`: koç hiçbir şey yapmaz |
| `PROMPT_COACH_LOG` | kapalı | `1` olursa koçun değerlendirdiği istekler (anahtar ve şifreler maskelenerek) ve koçun notları `~/.claude/prompt-coach/prompts.jsonl` dosyasına yazılır, `/prompt-coach:report` bunu okur |
| `PROMPT_COACH_LOG_DAYS` | boş (hepsi saklanır) | Log açıkken bu kadar günden eski satırları siler, ör. `90` |

## Ekibinin kuralları

Repoya `.claude/prompt-coach.md` koyarsan koç her isteği yerleşik maddelerden sonra bu kurallara göre de değerlendirir. Dosyayı commit'lersen ekipteki herkes aynı kontrolleri alır. Çalışma klasöründen git köküne kadar en yakın dosya geçerlidir; ilk 4000 karakteri satır sonundan kesilerek kullanılır.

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

`PROMPT_COACH_LOG=1` açıkken `/prompt-coach:report` çalıştır. Claude son 30 günün isteklerini okur; en sık atladığın üç maddeyi gerçek bir parça ve onun daha güçlü hâliyle, haftalık eğilimi ve gelecek hafta çalışacağın tek alışkanlığı gösterir. Başka dönem ya da proje de isteyebilirsin: "son 7 günün koç raporu, sadece api".

Log, koçun o an ne dediğini de tutar: notu, isteği yeniden yazmak için durup durmadığı ve koç versiyonunu mu seçtiğin yoksa kendi yazdığınla mı devam ettiğin. Koçun yeniden yazmak zorunda kaldığı isteklerin haftadan haftaya payı, gelişiminin en net göstergesidir.

## Nasıl çalışır

Üç hook'a bağlı tek bir betik ([hooks/prompt-coach.js](hooks/prompt-coach.js)) ve bir rapor skill'i ([skills/report](skills/report)), bağımlılık yok. Testler: `node --test`. Demo videosu [assets/video/demo.html](assets/video/demo.html) ile çizilir; `node assets/video/render.js tr` (ya da `en`) Playwright ve ffmpeg ile yeniden kaydeder.

- `UserPromptSubmit` kontrol listesini Claude'un bağlamına ekler. Listenin tamamı (yaklaşık 4000 karakter, artı kuralların) oturum başına bir kez, koçun değerlendirdiği ilk istekle gider; sonraki isteklere yaklaşık 550 karakterlik kısa bir hatırlatma eklenir. Uzun bir oturumda bu on binlerce token tasarruf eder.
- `SessionStart`, liste bağlamda kalmamış olabileceği için sıkıştırma (compact), `/clear` ya da devam ettirmeden (resume) sonra listenin tamamını yeniden gönderir.
- `Stop`, yalnız `PROMPT_COACH_LOG=1` açıkken, koçun notunu rapor için kaydeder.

Bilgisayarından hiçbir şey çıkmaz. `PROMPT_COACH_LOG` kapalıyken diske yazılan tek şey geçici klasörde oturum başına küçük bir işarettir: oturumun listenin hangi sürümünü gördüğü ve koçu kapatıp kapatmadığın.

## Lisans

[MIT](LICENSE)
