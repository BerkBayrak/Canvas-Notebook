<?php

namespace App\Core;

/**
 * Request
 * Gelen HTTP isteğini (method, query, JSON body) okumak ve
 * temel validasyon/sanitizasyon yapmak için yardımcı sınıf.
 */
class Request
{
    private string $method;
    private array $query;
    private array $body;

    public function __construct()
    {
        $this->method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $this->query = $_GET ?? [];
        $this->body = $this->parseBody();
    }

    private function parseBody(): array
    {
        $raw = file_get_contents('php://input');

        if ($raw === false || trim($raw) === '') {
            return [];
        }

        $data = json_decode($raw, true);

        if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
            return [];
        }

        return $data;
    }

    public function method(): string
    {
        return $this->method;
    }

    public function query(string $key, $default = null)
    {
        return $this->query[$key] ?? $default;
    }

    public function input(string $key, $default = null)
    {
        return $this->body[$key] ?? $default;
    }

    public function all(): array
    {
        return $this->body;
    }

    /**
     * Kullanıcıdan gelen string alanı temizler:
     * - Whitespace trim eder.
     * - Kontrol karakterlerini temizler.
     * - Uzunluk sınırı uygular.
     * XSS'e karşı: içerik saklanırken ham tutulur, ekranda basılırken
     * frontend tarafında innerHTML yerine textContent/escape kullanılmalıdır.
     */
    public static function sanitizeString($value, int $maxLength = 20000): string
    {
        if (!is_string($value)) {
            return '';
        }

        $value = str_replace(["\0"], '', $value);
        $value = trim($value);

        if (function_exists('mb_substr')) {
            $value = mb_substr($value, 0, $maxLength);
        } else {
            $value = substr($value, 0, $maxLength);
        }

        return $value;
    }

    public static function sanitizeNumber($value, float $default = 0): float
    {
        if (is_numeric($value)) {
            return (float) $value;
        }
        return $default;
    }

    /**
     * id alanlarının beklenen formatta olduğunu doğrular (path traversal / injection önleme).
     */
    public static function isValidId(?string $id): bool
    {
        if (!is_string($id) || $id === '') {
            return false;
        }
        return (bool) preg_match('/^[a-zA-Z0-9_\-]{1,64}$/', $id);
    }

    /**
     * Not/notebook renkleri için whitelist kontrolü.
     */
    public static function isValidColor(?string $color): bool
    {
        if (!is_string($color)) {
            return false;
        }
        return (bool) preg_match('/^#[0-9a-fA-F]{3,8}$/', $color);
    }
}
