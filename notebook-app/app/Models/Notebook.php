<?php

namespace App\Models;

use App\Core\Request;

/**
 * Notebook
 * notebooks.json içindeki bir kaydın şeklini ve doğrulama kurallarını tanımlar.
 */
class Notebook
{
    public const MAX_TITLE_LENGTH = 120;
    public const MAX_DESCRIPTION_LENGTH = 500;

    public static function generateId(): string
    {
        return 'nb_' . bin2hex(random_bytes(6));
    }

    public static function now(): string
    {
        return gmdate('Y-m-d\TH:i:s\Z');
    }

    /**
     * Yeni bir notebook oluşturmak için gelen veriyi doğrulayıp
     * temiz bir array (JSON kaydı) döner. Hatalıysa null döner.
     */
    public static function makeFromInput(array $input): ?array
    {
        $title = Request::sanitizeString($input['title'] ?? '', self::MAX_TITLE_LENGTH);

        if ($title === '') {
            return null;
        }

        $description = Request::sanitizeString($input['description'] ?? '', self::MAX_DESCRIPTION_LENGTH);
        $now = self::now();

        return [
            'id' => self::generateId(),
            'title' => $title,
            'description' => $description,
            'created_at' => $now,
            'updated_at' => $now,
            'canvas' => [
                'x' => 0,
                'y' => 0,
                'zoom' => 1,
            ],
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
            if ($title !== '') {
                $update['title'] = $title;
            }
        }

        if (isset($input['description'])) {
            $update['description'] = Request::sanitizeString($input['description'], self::MAX_DESCRIPTION_LENGTH);
        }

        if (isset($input['canvas']) && is_array($input['canvas'])) {
            $canvas = $input['canvas'];
            $update['canvas'] = [
                'x' => Request::sanitizeNumber($canvas['x'] ?? 0),
                'y' => Request::sanitizeNumber($canvas['y'] ?? 0),
                'zoom' => max(0.1, min(3, Request::sanitizeNumber($canvas['zoom'] ?? 1, 1))),
            ];
        }

        if (!empty($update)) {
            $update['updated_at'] = self::now();
        }

        return $update;
    }
}
