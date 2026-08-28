<?php
/**
 * router.php
 * PHP'nin dahili geliştirme sunucusu (`php -S`) için router script.
 *
 * Kullanım:
 *   php -S localhost:8000 router.php
 *
 * Bu script:
 *  - /data ve /app dizinlerine doğrudan HTTP erişimini engeller (JSON dosyaları
 *    ve PHP sınıfları public olarak servis edilmemeli).
 *  - "/" isteğini public/index.php'ye yönlendirir.
 *  - Diğer tüm istekleri (örn. /api/notes.php, /public/assets/...) olduğu gibi
 *    dosya sisteminden servis eder.
 *
 * Not: Apache/Nginx gibi "gerçek" bir sunucu kullanılıyorsa document root'u
 * doğrudan proje kökü olarak ayarlamak ve data/.htaccess (veya eşdeğer nginx
 * location bloğu) ile /data dizinini engellemek yeterlidir; bu router sadece
 * yerel geliştirme sunucusu içindir.
 */

$uri = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

// Hassas dizinlere doğrudan erişimi engelle.
if (preg_match('#^/(data|app)(/|$)#', $uri)) {
    http_response_code(403);
    header('Content-Type: text/plain');
    echo 'Forbidden';
    return true;
}

// Kök istek -> public/index.php
if ($uri === '/' || $uri === '') {
    require __DIR__ . '/public/index.php';
    return true;
}

// Var olan bir dosyaysa (statik asset, api/*.php vb.) PHP built-in server'ın
// kendisine servis ettirmek için false döndür.
$filePath = __DIR__ . $uri;
if ($uri !== '/' && file_exists($filePath) && !is_dir($filePath)) {
    return false;
}

// Bulunamayan yollar için 404.
http_response_code(404);
header('Content-Type: text/plain');
echo 'Not Found';
return true;
