<?php

namespace App\Services;

use RuntimeException;

/**
 * JsonStorage
 *
 * Tüm JSON dosya okuma/yazma işlemlerinin geçtiği tek merkez servis.
 * - LOCK_EX ile eşzamanlı yazma çakışmalarını engeller.
 * - Bozuk / eksik JSON dosyalarını güvenli şekilde ele alır.
 * - Path traversal saldırılarına karşı dosya adlarını sanitize eder.
 * - Sadece `data/` dizini içindeki dosyalarla çalışmasına izin verir.
 */
class JsonStorage
{
    /** @var string Verinin tutulduğu kök dizin (public'in dışında). */
    private string $dataDir;

    public function __construct(string $dataDir)
    {
        $this->dataDir = rtrim($dataDir, '/');

        if (!is_dir($this->dataDir)) {
            // Dizin yoksa oluştur (ilk kurulumda).
            if (!mkdir($this->dataDir, 0775, true) && !is_dir($this->dataDir)) {
                throw new RuntimeException("Veri dizini oluşturulamadı: {$this->dataDir}");
            }
        }
    }

    /**
     * Verilen dosya adını data dizini altında güvenli bir mutlak yola çevirir.
     * Path traversal (../, absolute path, null byte vs.) girişimlerini engeller.
     */
    private function resolvePath(string $file): string
    {
        // Sadece dosya adı bekliyoruz (örn. "notes.json"), dizin ayracı yasak.
        $file = str_replace(["\0"], '', $file);
        $basename = basename($file);

        if ($basename === '' || $basename !== $file) {
            throw new RuntimeException('Geçersiz dosya adı.');
        }

        if (!preg_match('/^[a-zA-Z0-9_\-]+\.json$/', $basename)) {
            throw new RuntimeException('Sadece .json dosyalarına izin verilir.');
        }

        return $this->dataDir . '/' . $basename;
    }

    /**
     * JSON dosyasını okuyup PHP dizisi olarak döner.
     * Dosya yoksa boş dizi ile oluşturur. Bozuksa boş dizi döner (ve loglar).
     */
    public function read(string $file): array
    {
        $path = $this->resolvePath($file);

        if (!file_exists($path)) {
            $this->write($file, []);
            return [];
        }

        $handle = fopen($path, 'r');
        if ($handle === false) {
            throw new RuntimeException("Dosya okunamadı: {$file}");
        }

        $contents = '';
        if (flock($handle, LOCK_SH)) {
            $contents = stream_get_contents($handle);
            flock($handle, LOCK_UN);
        }
        fclose($handle);

        if (trim($contents) === '') {
            return [];
        }

        $data = json_decode($contents, true);

        if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
            error_log("JsonStorage: bozuk JSON tespit edildi ({$file}): " . json_last_error_msg());
            return [];
        }

        return $data;
    }

    /**
     * PHP dizisini JSON olarak dosyaya yazar (atomic + LOCK_EX).
     */
    public function write(string $file, array $data): bool
    {
        $path = $this->resolvePath($file);

        $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if ($json === false) {
            throw new RuntimeException('JSON encode hatası: ' . json_last_error_msg());
        }

        // Geçici dosyaya yazıp sonra rename etmek, yarım yazılmış dosya riskini azaltır.
        $tmpPath = $path . '.tmp';

        $handle = fopen($tmpPath, 'w');
        if ($handle === false) {
            throw new RuntimeException("Dosyaya yazılamadı: {$file}");
        }

        if (!flock($handle, LOCK_EX)) {
            fclose($handle);
            throw new RuntimeException("Dosya kilitlenemedi: {$file}");
        }

        fwrite($handle, $json);
        fflush($handle);
        flock($handle, LOCK_UN);
        fclose($handle);

        return rename($tmpPath, $path);
    }

    /**
     * Diziye yeni bir eleman ekler (elemanın 'id' alanı olmalı).
     */
    public function add(string $file, array $item): array
    {
        $items = $this->read($file);
        $items[] = $item;
        $this->write($file, $items);
        return $item;
    }

    /**
     * id eşleşen elemanı bulup verilen alanlarla günceller.
     */
    public function update(string $file, string $id, array $data): ?array
    {
        $items = $this->read($file);
        $updated = null;

        foreach ($items as &$item) {
            if (isset($item['id']) && $item['id'] === $id) {
                $item = array_merge($item, $data);
                $updated = $item;
                break;
            }
        }
        unset($item);

        if ($updated !== null) {
            $this->write($file, $items);
        }

        return $updated;
    }

    /**
     * id eşleşen elemanı diziden siler.
     */
    public function delete(string $file, string $id): bool
    {
        $items = $this->read($file);
        $count = count($items);

        $items = array_values(array_filter($items, function ($item) use ($id) {
            return !(isset($item['id']) && $item['id'] === $id);
        }));

        if (count($items) === $count) {
            return false; // hiçbir şey silinmedi
        }

        $this->write($file, $items);
        return true;
    }

    /**
     * Belirli bir alan değerine göre elemanları siler (örn. notebook_id).
     * Notebook silinince ona bağlı tüm notları temizlemek için kullanılır.
     */
    public function deleteWhere(string $file, string $field, string $value): int
    {
        $items = $this->read($file);
        $before = count($items);

        $items = array_values(array_filter($items, function ($item) use ($field, $value) {
            return !(isset($item[$field]) && $item[$field] === $value);
        }));

        $this->write($file, $items);

        return $before - count($items);
    }

    /**
     * id eşleşen tek bir elemanı bulur.
     */
    public function find(string $file, string $id): ?array
    {
        $items = $this->read($file);

        foreach ($items as $item) {
            if (isset($item['id']) && $item['id'] === $id) {
                return $item;
            }
        }

        return null;
    }
}
