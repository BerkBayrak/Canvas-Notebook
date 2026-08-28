<?php

namespace App\Models;

use App\Core\Request;

/**
 * Note
 * notes.json içindeki bir kaydın şeklini ve doğrulama kurallarını tanımlar.
 */
class Note
{
    public const MAX_TITLE_LENGTH = 200;
    public const MAX_CONTENT_LENGTH = 50000;

    public const DEFAULT_WIDTH = 260;
    public const DEFAULT_HEIGHT = 200;
    public const MIN_WIDTH = 160;
    public const MIN_HEIGHT = 100;
    public const MAX_WIDTH = 1600;
    public const MAX_HEIGHT = 1200;

    public const ALLOWED_COLORS = [
        '#1e1e1e', // default
        '#5b4b12', // yellow
        '#123a5b', // blue
        '#12401f', // green
        '#5b1212', // red
        '#3a1258', // purple
    ];

    public static function generateId(): string
    {
        return 'note_' . bin2hex(random_bytes(6));
    }

    public static function now(): string
    {
        return gmdate('Y-m-d\TH:i:s\Z');
    }

    public static function clampWidth($value): int
    {
        $value = (int) Request::sanitizeNumber($value, self::DEFAULT_WIDTH);
        return max(self::MIN_WIDTH, min(self::MAX_WIDTH, $value));
    }

    public static function clampHeight($value): int
    {
        $value = (int) Request::sanitizeNumber($value, self::DEFAULT_HEIGHT);
        return max(self::MIN_HEIGHT, min(self::MAX_HEIGHT, $value));
    }

    public static function sanitizeColor($value): string
    {
        if (is_string($value) && in_array($value, self::ALLOWED_COLORS, true)) {
            return $value;
        }
        return self::ALLOWED_COLORS[0];
    }

    /**
     * Yeni not oluşturmak için gelen veriyi doğrular ve tam bir kayıt döner.
     * notebook_id zorunludur; başlık boşsa "Untitled Note" kullanılır.
     */
    public static function makeFromInput(array $input): ?array
    {
        $notebookId = $input['notebook_id'] ?? null;

        if (!Request::isValidId($notebookId)) {
            return null;
        }

        $title = Request::sanitizeString($input['title'] ?? '', self::MAX_TITLE_LENGTH);
        if ($title === '') {
            $title = 'Untitled Note';
        }

        $content = Request::sanitizeString($input['content'] ?? '', self::MAX_CONTENT_LENGTH);
        $now = self::now();

        return [
            'id' => self::generateId(),
            'notebook_id' => $notebookId,
            'title' => $title,
            'content' => $content,
            'x' => (int) Request::sanitizeNumber($input['x'] ?? 100),
            'y' => (int) Request::sanitizeNumber($input['y'] ?? 100),
            'width' => self::clampWidth($input['width'] ?? self::DEFAULT_WIDTH),
            'height' => self::clampHeight($input['height'] ?? self::DEFAULT_HEIGHT),
            'color' => self::sanitizeColor($input['color'] ?? self::ALLOWED_COLORS[0]),
            'z_index' => (int) Request::sanitizeNumber($input['z_index'] ?? 1),
            'created_at' => $now,
            'updated_at' => $now,
        ];
    }

    /**
     * Güncelleme için gelen veriyi filtreler; sadece izin verilen alanları döner.
     */
    public static function sanitizeUpdate(array $input): array
    {
        $update = [];

        if (isset($input['title'])) {
            $title = Request::sanitizeString($input['title'], self::MAX_TITLE_LENGTH);
            $update['title'] = $title !== '' ? $title : 'Untitled Note';
        }

        if (isset($input['content'])) {
            $update['content'] = Request::sanitizeString($input['content'], self::MAX_CONTENT_LENGTH);
        }

        if (isset($input['x'])) {
            $update['x'] = (int) Request::sanitizeNumber($input['x']);
        }

        if (isset($input['y'])) {
            $update['y'] = (int) Request::sanitizeNumber($input['y']);
        }

        if (isset($input['width'])) {
            $update['width'] = self::clampWidth($input['width']);
        }

        if (isset($input['height'])) {
            $update['height'] = self::clampHeight($input['height']);
        }

        if (isset($input['color'])) {
            $update['color'] = self::sanitizeColor($input['color']);
        }

        if (isset($input['z_index'])) {
            $update['z_index'] = (int) Request::sanitizeNumber($input['z_index']);
        }

        if (isset($input['notebook_id']) && Request::isValidId($input['notebook_id'])) {
            $update['notebook_id'] = $input['notebook_id'];
        }

        if (!empty($update)) {
            $update['updated_at'] = self::now();
        }

        return $update;
    }
}
