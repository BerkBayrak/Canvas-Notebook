<?php

/**
 * /api/notes.php
 *
 * GET    /api/notes.php?notebook_id=nb_001   -> notebook'a ait notları listele
 * GET    /api/notes.php?id=note_001          -> tek not getir
 * POST   /api/notes.php                      -> yeni not oluştur
 * PUT    /api/notes.php?id=note_001          -> not güncelle (drag/resize/edit sonrası)
 * DELETE /api/notes.php?id=note_001          -> not sil
 * POST   /api/notes.php?action=duplicate&id=note_001 -> notu kopyala
 */

require_once __DIR__ . '/../app/Core/bootstrap.php';

use App\Controllers\NoteController;
use App\Core\Request;
use App\Core\Response;
use App\Services\JsonStorage;

header('Content-Type: application/json; charset=utf-8');

try {
    $storage = new JsonStorage(APP_ROOT . '/data');
    $controller = new NoteController($storage);
    $request = new Request();

    $id = $request->query('id');
    $notebookId = $request->query('notebook_id');
    $action = $request->query('action');

    switch ($request->method()) {
        case 'GET':
            if ($id !== null) {
                $controller->show($id);
            } else {
                $controller->index($notebookId);
            }
            break;

        case 'POST':
            if ($action === 'duplicate') {
                if ($id === null) {
                    Response::error('Duplicate için id parametresi zorunludur.', 422);
                }
                $controller->duplicate($id);
            } else {
                $controller->store($request->all());
            }
            break;

        case 'PUT':
        case 'PATCH':
            if ($id === null) {
                Response::error('Güncelleme için id parametresi zorunludur.', 422);
            }
            $controller->update($id, $request->all());
            break;

        case 'DELETE':
            if ($id === null) {
                Response::error('Silme için id parametresi zorunludur.', 422);
            }
            $controller->destroy($id);
            break;

        default:
            Response::error('Desteklenmeyen HTTP metodu.', 405);
    }
} catch (\Throwable $e) {
    error_log('notes.php error: ' . $e->getMessage());
    Response::error('Sunucu hatası oluştu.', 500);
}
