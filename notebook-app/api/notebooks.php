<?php

/**
 * /api/notebooks.php
 *
 * GET    /api/notebooks.php            -> tüm notebook'ları listele
 * GET    /api/notebooks.php?id=nb_001  -> tek notebook getir
 * POST   /api/notebooks.php            -> yeni notebook oluştur
 * PUT    /api/notebooks.php?id=nb_001  -> notebook güncelle
 * DELETE /api/notebooks.php?id=nb_001  -> notebook sil (+ bağlı notlar)
 */

require_once __DIR__ . '/../app/Core/bootstrap.php';

use App\Controllers\NotebookController;
use App\Core\Request;
use App\Core\Response;
use App\Services\JsonStorage;

header('Content-Type: application/json; charset=utf-8');

try {
    $storage = new JsonStorage(APP_ROOT . '/data');
    $controller = new NotebookController($storage);
    $request = new Request();

    $id = $request->query('id');

    switch ($request->method()) {
        case 'GET':
            if ($id !== null) {
                $controller->show($id);
            } else {
                $controller->index();
            }
            break;

        case 'POST':
            $controller->store($request->all());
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
    error_log('notebooks.php error: ' . $e->getMessage());
    Response::error('Sunucu hatası oluştu.', 500);
}
