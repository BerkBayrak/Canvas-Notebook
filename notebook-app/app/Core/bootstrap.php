<?php

/**
 * bootstrap.php
 * Composer olmadan basit bir PSR-4 benzeri autoloader.
 * "App\Foo\Bar" -> "app/Foo/Bar.php"
 */

define('APP_ROOT', dirname(__DIR__, 2));

spl_autoload_register(function ($class) {
    $prefix = 'App\\';

    if (strncmp($prefix, $class, strlen($prefix)) !== 0) {
        return;
    }

    $relative = substr($class, strlen($prefix));
    $path = APP_ROOT . '/app/' . str_replace('\\', '/', $relative) . '.php';

    if (file_exists($path)) {
        require $path;
    }
});

// Hataların JSON response'u bozmaması için gösterimi kapat, loglamayı aç.
ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

// Basit CORS / JSON header ayarları API dosyalarında ayrıca set edilir.
