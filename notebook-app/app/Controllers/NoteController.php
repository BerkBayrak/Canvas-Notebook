<?php

namespace App\Controllers;

use App\Core\Request;
use App\Core\Response;
use App\Models\Note;
use App\Services\JsonStorage;

/**
 * NoteController
 * /api/notes.php endpointinin arkasındaki iş mantığı.
 */
class NoteController
{
    private JsonStorage $storage;
    private const FILE = 'notes.json';
    private const NOTEBOOKS_FILE = 'notebooks.json';

    public function __construct(JsonStorage $storage)
    {
        $this->storage = $storage;
    }

    /**
     * notebook_id verilmişse sadece o notebook'un notlarını,
     * verilmemişse tüm notları döner.
     */
    public function index(?string $notebookId): void
    {
        $notes = $this->storage->read(self::FILE);

        if ($notebookId !== null) {
            if (!Request::isValidId($notebookId)) {
                Response::error('Geçersiz notebook_id.', 422);
            }

            $notes = array_values(array_filter($notes, function ($note) use ($notebookId) {
                return ($note['notebook_id'] ?? null) === $notebookId;
            }));
        }

        Response::success($notes);
    }

    public function show(string $id): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz note id.', 422);
        }

        $note = $this->storage->find(self::FILE, $id);

        if ($note === null) {
            Response::error('Not bulunamadı.', 404);
        }

        Response::success($note);
    }

    public function store(array $input): void
    {
        // notebook_id'nin gerçekten var olan bir notebook'a ait olduğunu doğrula.
        $notebookId = $input['notebook_id'] ?? null;
        if (!Request::isValidId($notebookId) || $this->storage->find(self::NOTEBOOKS_FILE, $notebookId) === null) {
            Response::error('Geçerli bir notebook_id zorunludur.', 422);
        }

        $note = Note::makeFromInput($input);

        if ($note === null) {
            Response::error('Not oluşturulamadı, girilen veriler geçersiz.', 422);
        }

        $this->storage->add(self::FILE, $note);
        Response::success($note, 201);
    }

    public function update(string $id, array $input): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz note id.', 422);
        }

        $existing = $this->storage->find(self::FILE, $id);
        if ($existing === null) {
            Response::error('Not bulunamadı.', 404);
        }

        // Eğer notebook_id değiştiriliyorsa, hedef notebook'un var olduğunu doğrula.
        if (isset($input['notebook_id'])) {
            if (!Request::isValidId($input['notebook_id']) ||
                $this->storage->find(self::NOTEBOOKS_FILE, $input['notebook_id']) === null) {
                Response::error('Geçersiz notebook_id.', 422);
            }
        }

        $update = Note::sanitizeUpdate($input);

        if (empty($update)) {
            Response::error('Güncellenecek geçerli bir alan bulunamadı.', 422);
        }

        $updated = $this->storage->update(self::FILE, $id, $update);
        Response::success($updated);
    }

    public function destroy(string $id): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz note id.', 422);
        }

        $deleted = $this->storage->delete(self::FILE, $id);

        if (!$deleted) {
            Response::error('Not bulunamadı.', 404);
        }

        Response::success(['deleted_note_id' => $id]);
    }

    /**
     * Bir notun kopyasını (duplicate) oluşturur; konumu hafifçe kaydırır.
     */
    public function duplicate(string $id): void
    {
        if (!Request::isValidId($id)) {
            Response::error('Geçersiz note id.', 422);
        }

        $original = $this->storage->find(self::FILE, $id);
        if ($original === null) {
            Response::error('Not bulunamadı.', 404);
        }

        $copy = $original;
        $copy['id'] = Note::generateId();
        $copy['x'] = ($original['x'] ?? 0) + 30;
        $copy['y'] = ($original['y'] ?? 0) + 30;
        $copy['title'] = ($original['title'] ?? 'Untitled Note') . ' (Copy)';
        $copy['created_at'] = Note::now();
        $copy['updated_at'] = Note::now();

        $this->storage->add(self::FILE, $copy);
        Response::success($copy, 201);
    }

    /**
     * Notebook, başlık ve içerik alanlarında global arama yapar.
     */
    public function search(string $query): array
    {
        $query = mb_strtolower(trim($query));
        if ($query === '') {
            return [];
        }

        $notes = $this->storage->read(self::FILE);

        $matches = array_values(array_filter($notes, function ($note) use ($query) {
            $title = mb_strtolower($note['title'] ?? '');
            $content = mb_strtolower($note['content'] ?? '');
            return str_contains($title, $query) || str_contains($content, $query);
        }));

        return $matches;
    }
}
