<?php

namespace App\Core;

/**
 * Response
 * Tüm API endpointlerinin ortak JSON çıktı formatını sağlar.
 */
class Response
{
    public static function json($data, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function success($data = [], int $status = 200): void
    {
        self::json([
            'success' => true,
            'data' => $data,
        ], $status);
    }

    public static function error(string $message, int $status = 400): void
    {
        self::json([
            'success' => false,
            'error' => $message,
        ], $status);
    }
}
