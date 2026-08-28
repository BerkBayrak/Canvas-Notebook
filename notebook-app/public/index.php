<?php
/**
 * public/index.php
 * SPA kabuğu. Tüm mantık frontend'de (vanilla JS) çalışır;
 * bu dosya sadece HTML iskeletini basar.
 */
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1, user-scalable=no">
<title>Canvas Notebook</title>
<link rel="stylesheet" href="assets/css/style.css">
</head>
<body>

<div id="app">

    <!-- Sidebar -->
    <aside id="sidebar" class="sidebar">
        <div class="sidebar-header">
            <button id="mobile-menu-btn" class="icon-btn mobile-only" title="Menu" type="button">&#9776;</button>
            <span class="sidebar-brand">Notebooks</span>
            <button id="sidebar-toggle-btn" class="icon-btn desktop-only" title="Collapse sidebar" type="button">&#10094;</button>
        </div>

        <div class="sidebar-search">
            <input id="notebook-search" type="text" placeholder="Search notebooks..." autocomplete="off">
        </div>

        <button id="new-notebook-btn" class="btn btn-new-notebook" type="button">
            <span class="plus-icon">+</span> New Notebook
        </button>

        <div id="notebook-list" class="notebook-list"></div>

        <div class="sidebar-footer">
            <span class="muted">Canvas Notebook &middot; JSON storage</span>
        </div>
    </aside>

    <!-- Main -->
    <main class="main-area">
        <header class="topbar">
            <h1 id="active-notebook-title" class="notebook-title-heading"></h1>
            <div class="topbar-actions">
                <button id="search-toggle-btn" class="icon-btn" title="Search (Ctrl+F)" type="button">&#128269;</button>
                <div id="save-indicator" class="save-indicator state-saved">
                    <span class="save-dot"></span>
                    <span class="save-indicator-text">Saved</span>
                </div>
            </div>
        </header>

        <div id="canvas-viewport" class="canvas-viewport">
            <div id="canvas-grid" class="canvas-grid"></div>
            <div id="canvas-world" class="canvas-world"></div>

            <button id="new-note-btn" class="btn btn-accent new-note-fab" type="button">+ New Note</button>

            <div class="canvas-toolbar">
                <button id="zoom-out-btn" class="toolbar-btn" title="Zoom out" type="button">&minus;</button>
                <span id="zoom-label" class="zoom-label">100%</span>
                <button id="zoom-in-btn" class="toolbar-btn" title="Zoom in" type="button">+</button>
                <span class="toolbar-divider"></span>
                <button id="zoom-home-btn" class="toolbar-btn" title="Reset view" type="button">&#8962;</button>
            </div>
        </div>
    </main>

    <!-- Global Search Panel -->
    <div id="search-panel" class="search-panel">
        <div class="search-panel-inner">
            <div class="search-panel-header">
                <input id="search-input" type="text" placeholder="Search notebooks and notes..." autocomplete="off">
                <button id="search-close-btn" class="icon-btn" type="button">&times;</button>
            </div>
            <div id="search-results" class="search-results"></div>
        </div>
    </div>

    <!-- Modal root -->
    <div id="modal-root" class="modal-backdrop"></div>

</div>

<script type="module" src="assets/js/app.js"></script>
</body>
</html>
