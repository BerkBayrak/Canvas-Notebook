<?php

namespace App\Controllers;

use App\Core\Request;
use App\Core\Response;
use App\Models\Notebook;
use App\Services\JsonStorage;

/**
 * NotebookController
 * /api/notebooks.php endpointinin arkasındaki iş mantığı.
 */
class NotebookController
{
    private JsonStorage $storage;
    private const FILE = 'notebooks.json';
    private const NOTES_FILE = 'notes.json';

    public function __construct(JsonStorage $storage)
    {
        $this->storage = $storage;
    }

    public function index(): void
    {
        $notebooks = $this->storage->read(self::FILE);

        // En son güncellenen en üstte görünsün.
        usort($notebooks, function ($a, $b) {
            return strcmp($b['updated_at'] ?? '', $a['updated_at'] ?? '');
        });

        Response::success($notebooks);
    }

    public function show(string $id): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz notebook id.', 422);
        }

        $notebook = $this->storage->find(self::FILE, $id);

        if ($notebook === null) {
            Response::error('Notebook bulunamadı.', 404);
        }

        Response::success($notebook);
    }

    public function store(array $input): void
    {
        $notebook = Notebook::makeFromInput($input);

        if ($notebook === null) {
            Response::error('Notebook başlığı (title) zorunludur.', 422);
        }

        $this->storage->add(self::FILE, $notebook);
        Response::success($notebook, 201);
    }

    public function update(string $id, array $input): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz notebook id.', 422);
        }

        $existing = $this->storage->find(self::FILE, $id);
        if ($existing === null) {
            Response::error('Notebook bulunamadı.', 404);
        }

        $update = Notebook::sanitizeUpdate($input);

        if (empty($update)) {
            Response::error('Güncellenecek geçerli bir alan bulunamadı.', 422);
        }

        $updated = $this->storage->update(self::FILE, $id, $update);
        Response::success($updated);
    }

    public function destroy(string $id): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz notebook id.', 422);
        }

        $deleted = $this->storage->delete(self::FILE, $id);

        if (!$deleted) {
            Response::error('Notebook bulunamadı.', 404);
        }

        // Notebook silinince ona bağlı tüm notları da temizle.
        $removedNotes = $this->storage->deleteWhere(self::NOTES_FILE, 'notebook_id', $id);

        Response::success([
            'deleted_notebook_id' => $id,
            'deleted_notes_count' => $removedNotes,
        ]);
    }
}
