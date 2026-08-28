<?php

/**
 * /api/search.php?q=laravel
 *
 * Notebook başlıklarında, not başlıklarında ve not içeriklerinde arama yapar.
 * GET tek metod olarak desteklenir.
 */

require_once __DIR__ . '/../app/Core/bootstrap.php';

use App\Controllers\NoteController;
use App\Core\Request;
use App\Core\Response;
use App\Services\JsonStorage;

header('Content-Type: application/json; charset=utf-8');

try {
    $request = new Request();

    if ($request->method() !== 'GET') {
        Response::error('Desteklenmeyen HTTP metodu.', 405);
    }

    $query = trim((string) $request->query('q', ''));

    if ($query === '') {
        Response::success(['notebooks' => [], 'notes' => []]);
    }

    $storage = new JsonStorage(APP_ROOT . '/data');
    $noteController = new NoteController($storage);

    $notebooks = $storage->read('notebooks.json');
    $lowerQuery = mb_strtolower($query);

    $matchedNotebooks = array_values(array_filter($notebooks, function ($nb) use ($lowerQuery) {
        return str_contains(mb_strtolower($nb['title'] ?? ''), $lowerQuery)
            || str_contains(mb_strtolower($nb['description'] ?? ''), $lowerQuery);
    }));

    $matchedNotes = $noteController->search($query);

    // Sonuçlara ait notebook başlığını da ekle (frontend'de göstermek için).
    $notebookTitleById = [];
    foreach ($notebooks as $nb) {
        $notebookTitleById[$nb['id']] = $nb['title'];
    }

    $matchedNotes = array_map(function ($note) use ($notebookTitleById) {
        $note['notebook_title'] = $notebookTitleById[$note['notebook_id']] ?? 'Unknown';
        return $note;
    }, $matchedNotes);

    Response::success([
        'notebooks' => $matchedNotebooks,
        'notes' => $matchedNotes,
    ]);
} catch (\Throwable $e) {
    error_log('search.php error: ' . $e->getMessage());
    Response::error('Sunucu hatası oluştu.', 500);
}
