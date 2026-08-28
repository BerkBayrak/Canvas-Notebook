# Canvas Notebook

JSON tabanlı, SQL kullanmayan bir **not defteri / knowledge management** web uygulaması.
Notlar klasik bir liste yerine, sürükle-bırak ve pan/zoom destekli **sonsuz bir canvas**
üzerinde serbestçe konumlandırılır. Backend PHP 8+ ile yazılmıştır ve tüm kalıcı veriyi
`data/*.json` dosyalarında saklar. Frontend tamamen **vanilla JavaScript** (ES modules),
harici bir framework kullanılmaz.

---

## 1. Özellikler

- Sınırsız sayıda **Notebook** ve her notebook içinde sınırsız **Note**
- Sonsuz canvas: mouse ile pan, wheel/pinch ile zoom (%25 – %200)
- Notları sürükle-bırak ile taşıma, köşe handle ile yeniden boyutlandırma
- **Wiki-link:** Bir notun içeriğine `[[Not Başlığı]]` yazıldığında, o başlıkta bir
  not yoksa otomatik oluşturulur (kaynak notun sağına konumlanır) ve kaynak nottan
  hedef nota doğru ok uçlu bir bağlantı çizgisi çizilir. Not sürüklenip taşındığında
  çizgi anında takip eder. Zaten var olan bir başlığa link verilirse yeni not
  oluşturulmaz, sadece çizgi çizilir.
- Not renkleri hem sağ tık context menu'sünden hem de not başlığındaki küçük
  renkli noktaya (●) tıklayarak doğrudan değiştirilebilir.
- Notlar üzerinde başlık ve içerik alanları **her zaman doğrudan yazılabilir**
  (çift tıklamaya gerek yok — tek tıkla içine tıklayıp yazmaya başlayabilirsiniz).
  Not taşıma işlemi sadece başlık çubuğundan (metin alanının dışından, ör. sürükleme
  ikonundan veya boş header alanından) yapılır; bu sayede metin seçme/yazma ile
  sürükleme birbirine karışmaz.
- Çift tıkla düzenleme, ~700ms debounce ile otomatik kayıt
- Sağ tık context menu: Edit, Duplicate, Change Color, Bring to Front, Send to Back, Delete
- Notebook CRUD (oluştur / yeniden adlandır / sil — silme kaskad olarak bağlı notları da siler)
- Notebook başına canvas konumu ve zoom seviyesinin hatırlanması
- Global arama (notebook başlıkları + not başlık/içerikleri), sonuca tıklayınca ilgili nota odaklan
- Klavye kısayolları: `N`, `Ctrl+S`, `Delete`, `Ctrl+D`, `Escape`, `Ctrl+F`, `Ctrl+Z`, `Ctrl+Y`
- Undo/redo (not taşıma, boyutlandırma, oluşturma, silme, renk değiştirme)
- "Saved / Saving..." göstergesi
- Responsive: masaüstünde sabit sidebar, mobilde drawer + touch pan/pinch-zoom
- Güvenlik: JSON dosyaları web root dışında (`/data` doğrudan erişime kapalı), input
  validation, path traversal koruması, XSS'e karşı `textContent`/`<textarea>` kullanımı

---

## 2. Proje Yapısı

```text
/notebook-app
│
├── /app
│   ├── /Controllers
│   │   ├── NotebookController.php     # Notebook iş mantığı
│   │   └── NoteController.php         # Note iş mantığı + arama
│   ├── /Models
│   │   ├── Notebook.php               # Doğrulama + varsayılan değerler
│   │   └── Note.php                   # Doğrulama + varsayılan değerler
│   ├── /Services
│   │   └── JsonStorage.php            # Tüm JSON okuma/yazma işlemleri (LOCK_EX)
│   ├── /Core
│   │   ├── Request.php                # Method/query/body parse + sanitize
│   │   ├── Response.php               # Standart JSON response helper
│   │   └── bootstrap.php              # Basit PSR-4 benzeri autoloader
│   └── .htaccess                      # /app dizinine doğrudan erişimi engeller
│
├── /api
│   ├── notebooks.php                  # REST endpoint: notebooks
│   ├── notes.php                      # REST endpoint: notes
│   └── search.php                     # Global arama endpoint'i
│
├── /data
│   ├── notebooks.json                 # Seed data (4 örnek notebook)
│   ├── notes.json                     # Seed data (5 örnek not)
│   └── .htaccess                      # /data dizinine doğrudan erişimi engeller
│
├── /public
│   ├── index.php                      # SPA HTML kabuğu
│   └── /assets
│       ├── /css/style.css             # Tüm stiller (CSS variables ile temalandırma)
│       └── /js
│           ├── app.js                 # Giriş noktası / orkestratör
│           ├── /managers
│           │   ├── StorageManager.js    # Backend API çağrıları
│           │   ├── CanvasManager.js     # Pan/zoom/grid
│           │   ├── NoteManager.js       # Not render/drag/resize/edit/context menu
│           │   ├── NotebookManager.js   # Sidebar notebook listesi/CRUD
│           │   ├── ModalManager.js      # Create/rename/confirm modalleri
│           │   ├── SearchManager.js     # Global arama paneli
│           │   ├── KeyboardManager.js   # Klavye kısayolları
│           │   └── HistoryManager.js    # Undo/redo stack
│           └── /utils
│               └── dom.js               # el(), escapeHtml(), debounce(), clamp()
│
├── router.php          # `php -S` için dev server router (hassas dizinleri engeller)
└── README.md
```

> Not: `app/` altındaki klasörler PSR-4 uyumluluğu için büyük harfle başlar
> (`Controllers`, `Models`, `Services`, `Core`) — namespace'ler (`App\Controllers\...`)
> ile birebir eşleşmesi gerektiğinden bu şekilde tutulmuştur.

---

## 3. Kurulum ve Çalıştırma

### Gereksinimler

- PHP **8.1+** (json ve mbstring eklentileri; genellikle PHP ile birlikte gelir)
- Composer'a **gerek yoktur** (bağımlılıksız, kendi autoloader'ı var)

### A) Hızlı başlangıç — PHP dahili sunucusu

Proje kökünden:

```bash
php -S localhost:8000 router.php
```

Tarayıcıda **http://localhost:8000/** adresini açın.

`router.php`, dahili geliştirme sunucusunun `/data` ve `/app` dizinlerine doğrudan HTTP
erişimini engellemesini sağlar (aksi halde `php -S` her dosyayı olduğu gibi servis eder).
`/api/*.php` ve `/public/assets/...` istekleri olduğu gibi dosya sisteminden servis edilir.

### B) Apache ile çalıştırma

1. Sanal host'un `DocumentRoot`'unu **proje kökü** (`notebook-app/`) olarak ayarlayın
   (`public/` değil — çünkü `/api` ve `/data` onunla aynı seviyede duruyor).
2. `mod_rewrite` / `mod_authz_core` etkin olsun; `data/.htaccess` ve `app/.htaccess`
   dosyaları bu iki dizine doğrudan erişimi otomatik olarak engeller.
3. `http://your-host/` adresi `public/index.php`'yi tetiklemesi için basit bir kök
   `.htaccess` rewrite kuralı (veya `DirectoryIndex` + sembolik yapı) ekleyebilir ya
   da doğrudan `http://your-host/public/` üzerinden erişebilirsiniz. Tüm frontend
   asset ve API çağrıları zaten kök-göreli (`/api/...`, `/public/assets/...`) yollar
   kullandığı için hangi noktadan girildiği önemli değildir.

### C) USBWebserver (Windows) ile çalıştırma

USBWebserver Apache tabanlıdır, bu yüzden **`router.php`'ye ihtiyacınız yoktur** —
o dosya sadece `php -S` dahili sunucusu içindir. USBWebserver zaten `data/.htaccess`
ve `app/.htaccess` dosyalarını otomatik olarak işler (Apache olduğu için).

1. Proje klasörünü olduğu gibi `C:\usbwebserver\root\Claude Note` altına koyun
   (klasör adında boşluk olması sorun değildir, tarayıcı otomatik encode eder).
2. USBWebserver'ı başlatın, tarayıcıda şu adresi açın:

   ```text
   http://localhost/Claude Note/public/
   ```

   (`public/` kısmı önemlidir — kök adres olan `http://localhost/Claude Note/`
   `api/` ve `data/` klasörlerinin de göründüğü proje kökünü listeler, uygulamanın
   kendisi `public/index.php` içindedir.)

3. **Güvenlik doğrulaması (önemli):** Tarayıcıda şu adresi deneyin:

   ```text
   http://localhost/Claude Note/data/notes.json
   ```

   Bu adres **403 Forbidden** dönmelidir. Eğer JSON içeriği doğrudan görünüyorsa,
   USBWebserver'ın Apache yapılandırmasında `AllowOverride All` etkin değil demektir
   (yani `.htaccess` dosyaları görmezden geliniyor). Bu durumda `usbwebserver` içindeki
   `httpd.conf` (genelde `usbwebserver\bin\apache\...\conf\httpd.conf`) dosyasında
   ilgili `<Directory>` bloğunu bulup `AllowOverride All` olarak ayarlamanız ve
   Apache'yi yeniden başlatmanız gerekir. Bu doğrulamayı yapmadan `data/` klasörünün
   dışarıdan erişilemediğinden emin olamazsınız.

4. Asset ve API yolları proje içinde **göreli (relative)** olarak yazılmıştır
   (`assets/...`, `../api/...`), bu sayede uygulama `C:\usbwebserver\root\` altında
   hangi alt klasörde olursa olsun (adı ne olursa olsun) sorunsuz çalışır — ekstra
   bir path/base URL ayarına gerek yoktur.

### D) Nginx ile çalıştırma

Document root proje kökü olacak şekilde ayarlanmalı ve aşağıdaki gibi bir blokla
`/data` ve `/app` dizinleri engellenmelidir:

```nginx
location ^~ /data/ { deny all; return 403; }
location ^~ /app/  { deny all; return 403; }

location ~ \.php$ {
    fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    fastcgi_index index.php;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
}
```

### İlk çalıştırma / Seed data

`data/notebooks.json` ve `data/notes.json` önceden doldurulmuş örnek verilerle birlikte
gelir (Personal, Projects, Programming, Ideas notebook'ları ve birkaç örnek not).
Dosyalar silinirse veya boşsa, `JsonStorage` ilk istekte otomatik olarak boş bir JSON
dizisiyle yeniden oluşturur ve `NotebookManager` sidebar boşsa otomatik bir "My Notebook"
oluşturur.

---

## 4. Klavye Kısayolları

| Kısayol         | Aksiyon                        |
|-----------------|---------------------------------|
| `N`             | Yeni not oluştur                |
| `Ctrl/Cmd + S`  | Seçili notu hemen kaydet         |
| `Delete`        | Seçili notu sil                  |
| `Ctrl/Cmd + D`  | Seçili notu kopyala               |
| `Escape`        | Editörü / modalı / aramayı kapat  |
| `Ctrl/Cmd + F`  | Global aramayı aç                |
| `Ctrl/Cmd + Z`  | Undo                              |
| `Ctrl/Cmd + Y`  | Redo (`Ctrl+Shift+Z` de çalışır)  |

---

## 5. API Endpointleri

Tüm endpointler `application/json` ile yanıt verir. Başarılı yanıt formatı:

```json
{ "success": true, "data": { ... } }
```

Hata formatı:

```json
{ "success": false, "error": "Açıklama mesajı" }
```

### Notebooks — `/api/notebooks.php`

| Method | URL                                  | Açıklama                                      |
|--------|---------------------------------------|------------------------------------------------|
| GET    | `/api/notebooks.php`                 | Tüm notebook'ları listeler (son güncellenen üstte) |
| GET    | `/api/notebooks.php?id=nb_001`       | Tek notebook getirir                            |
| POST   | `/api/notebooks.php`                 | Yeni notebook oluşturur (`title` zorunlu)       |
| PUT    | `/api/notebooks.php?id=nb_001`       | Notebook günceller (`title`, `description`, `canvas`) |
| DELETE | `/api/notebooks.php?id=nb_001`       | Notebook'u ve ona bağlı tüm notları siler       |

**POST body örneği:**
```json
{ "title": "My Projects", "description": "Project related notes" }
```

### Notes — `/api/notes.php`

| Method | URL                                                    | Açıklama                          |
|--------|----------------------------------------------------------|-------------------------------------|
| GET    | `/api/notes.php?notebook_id=nb_001`                    | Notebook'a ait notları listeler     |
| GET    | `/api/notes.php?id=note_001`                           | Tek not getirir                     |
| POST   | `/api/notes.php`                                        | Yeni not oluşturur                  |
| POST   | `/api/notes.php?id=note_001&action=duplicate`          | Notu kopyalar                       |
| PUT    | `/api/notes.php?id=note_001`                           | Not günceller (konum/boyut/içerik/renk) |
| DELETE | `/api/notes.php?id=note_001`                           | Notu siler                          |

**POST body örneği:**
```json
{
    "notebook_id": "nb_001",
    "title": "Laravel Project",
    "content": "Project ideas and technical notes...",
    "x": 450, "y": 300, "width": 280, "height": 220,
    "color": "#1e1e1e"
}
```

**PUT body örneği (sadece taşıma):**
```json
{ "x": 800, "y": 500 }
```

### Search — `/api/search.php`

| Method | URL                          | Açıklama                                              |
|--------|-------------------------------|----------------------------------------------------------|
| GET    | `/api/search.php?q=laravel`  | Notebook başlıklarında + not başlık/içeriklerinde arar   |

**Yanıt:**
```json
{
    "success": true,
    "data": {
        "notebooks": [ { "id": "nb_...", "title": "..." } ],
        "notes": [ { "id": "note_...", "title": "...", "notebook_title": "..." } ]
    }
}
```

---

## 6. Veri Modeli

### `notebooks.json`

```json
{
    "id": "nb_001",
    "title": "My Projects",
    "description": "Project related notes",
    "created_at": "2026-08-20T12:00:00Z",
    "updated_at": "2026-08-20T12:00:00Z",
    "canvas": { "x": 0, "y": 0, "zoom": 1 }
}
```

### `notes.json`

```json
{
    "id": "note_001",
    "notebook_id": "nb_001",
    "title": "Laravel Project",
    "content": "Project ideas and technical notes...",
    "x": 450, "y": 300, "width": 280, "height": 220,
    "color": "#1e1e1e",
    "z_index": 1,
    "created_at": "2026-08-20T12:00:00Z",
    "updated_at": "2026-08-20T12:00:00Z"
}
```

---

## 7. Mimari Kararlar / Notlar

- **Autosave stratejisi:** Not sürükleme ve boyutlandırma sırasında hiçbir ağ isteği
  gönderilmez — UI local olarak (in-memory) güncellenir, sadece `mouseup`/`touchend`
  anında tek bir `PUT` isteği ile kaydedilir. Metin düzenlemesi ise ~700ms debounce
  ile otomatik kaydedilir.
- **Undo/Redo:** Client-side, komut deseni (`{ undo(), redo() }`) ile çalışır; her
  notebook değişiminde history sıfırlanır.
- **Güvenlik:** `JsonStorage` dosya adı olarak yalnızca `[a-zA-Z0-9_-]+\.json`
  formatını kabul eder (path traversal engellenir). `Request::isValidId()` tüm
  id parametrelerini regex ile doğrular. Not içerikleri her zaman `textContent`
  veya `<textarea>` üzerinden render edilir/okunur, hiçbir yerde `innerHTML`'e
  kullanıcı verisi basılmaz.
- **Neden PSR-4 büyük harfli klasörler?** PHP namespace'leri (`App\Controllers\...`)
  Linux gibi case-sensitive dosya sistemlerinde klasör adlarıyla birebir eşleşmelidir;
  bu yüzden `controllers/models/services/core` yerine `Controllers/Models/Services/Core`
  kullanılmıştır.

---

## 8. Bilinen Sınırlamalar / Geliştirilebilecek Noktalar

- Eşzamanlı çoklu kullanıcı senaryosunda "son yazan kazanır" mantığı geçerlidir
  (JSON dosya bazlı storage'ın doğal sınırı).
- Undo/Redo geçmişi sayfa yenilendiğinde sıfırlanır (client-side, kalıcı değildir).
- Çok büyük not sayılarında (binlerce not) tüm `notes.json` dosyasının okunup
  yazılması performansı etkileyebilir; gerekirse notebook başına ayrı JSON dosyalarına
  bölünebilir.
