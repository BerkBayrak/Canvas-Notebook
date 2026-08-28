import { StorageManager } from './managers/StorageManager.js';
import { CanvasManager } from './managers/CanvasManager.js';
import { NoteManager } from './managers/NoteManager.js';
import { NotebookManager } from './managers/NotebookManager.js';
import { ModalManager } from './managers/ModalManager.js';
import { SearchManager } from './managers/SearchManager.js';
import { KeyboardManager } from './managers/KeyboardManager.js';
import { HistoryManager } from './managers/HistoryManager.js';

/**
 * App
 * Tüm modülleri bir araya getiren üst seviye orkestratör.
 */
class App {
    constructor() {
        this.storage = new StorageManager('../api');
        this.history = new HistoryManager();

        this.saveIndicatorEl = document.getElementById('save-indicator');
        this._saveIndicatorTimer = null;

        this._initCanvas();
        this._initNotes();
        this._initModal();
        this._initNotebooks();
        this._initSearch();
        this._initToolbar();
        this._initKeyboard();
        this._initSidebarToggle();
        this._initNewNoteButtons();
    }

    async start() {
        await this.notebookManager.load();
        await this.notebookManager.selectFirstOrCreateDefault();
    }

    // ---------------- Init helpers ----------------

    _initCanvas() {
        const viewportEl = document.getElementById('canvas-viewport');
        const worldEl = document.getElementById('canvas-world');
        const gridEl = document.getElementById('canvas-grid');

        this.canvasManager = new CanvasManager(viewportEl, worldEl, gridEl);
        this.canvasManager.onChange = (state) => {
            const active = this.notebookManager?.getActive();
            if (active) this.notebookManager.updateCanvasState(active.id, state);
        };
    }

    _initNotes() {
        const worldEl = document.getElementById('canvas-world');
        this.noteManager = new NoteManager({
            worldEl,
            canvasManager: this.canvasManager,
            storage: this.storage,
            history: this.history,
            onSaveState: (state) => this._setSaveState(state),
        });
    }

    _initModal() {
        this.modal = new ModalManager(document.getElementById('modal-root'));
    }

    _initNotebooks() {
        this.notebookManager = new NotebookManager({
            listEl: document.getElementById('notebook-list'),
            searchInputEl: document.getElementById('notebook-search'),
            storage: this.storage,
            modal: this.modal,
            onSelect: (id) => this._onNotebookSelected(id),
        });

        document.getElementById('new-notebook-btn').addEventListener('click', () => {
            this.notebookManager.openCreateModal();
        });
    }

    _initSearch() {
        this.searchManager = new SearchManager({
            panelEl: document.getElementById('search-panel'),
            inputEl: document.getElementById('search-input'),
            resultsEl: document.getElementById('search-results'),
            storage: this.storage,
            onOpenNotebook: (notebookId) => this.notebookManager.select(notebookId),
            onOpenNote: async (notebookId, noteId) => {
                if (this.notebookManager.activeId !== notebookId) {
                    this.notebookManager.select(notebookId);
                    await this._waitForNotesLoaded();
                }
                this.noteManager.focusNote(noteId);
            },
        });

        document.getElementById('search-toggle-btn').addEventListener('click', () => this.searchManager.open());
        document.getElementById('search-close-btn').addEventListener('click', () => this.searchManager.close());
    }

    _initToolbar() {
        document.getElementById('zoom-in-btn').addEventListener('click', () => this.canvasManager.zoomIn());
        document.getElementById('zoom-out-btn').addEventListener('click', () => this.canvasManager.zoomOut());
        document.getElementById('zoom-home-btn').addEventListener('click', () => this.canvasManager.reset());
    }

    _initKeyboard() {
        new KeyboardManager({
            newNote: () => this._createNoteAtCenter(),
            save: () => {
                const selected = this.noteManager.getSelectedNote();
                if (selected) this.noteManager._flushAutosave(selected.id);
            },
            deleteSelected: () => {
                const selected = this.noteManager.getSelectedNote();
                if (selected) this.noteManager.deleteNote(selected.id);
            },
            duplicateSelected: () => {
                const selected = this.noteManager.getSelectedNote();
                if (selected) this.noteManager.duplicateNote(selected.id);
            },
            closeTop: () => {
                if (this.modal.isOpen()) {
                    this.modal.close();
                } else if (this.searchManager.isOpen()) {
                    this.searchManager.close();
                } else if (
                    document.activeElement &&
                    (document.activeElement.classList.contains('note-title-input') ||
                        document.activeElement.classList.contains('note-content-area'))
                ) {
                    document.activeElement.blur();
                }
            },
            openSearch: () => this.searchManager.open(),
            undo: () => this.history.undo(),
            redo: () => this.history.redo(),
        });
    }

    _initSidebarToggle() {
        const sidebar = document.getElementById('sidebar');
        document.getElementById('sidebar-toggle-btn').addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
        });
        document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
            sidebar.classList.toggle('drawer-open');
        });
    }

    _initNewNoteButtons() {
        document.getElementById('new-note-btn').addEventListener('click', () => this._createNoteAtCenter());
    }

    // ---------------- Behaviour ----------------

    async _onNotebookSelected(id) {
        const notebook = this.notebookManager.getActive();
        this.history.clear();

        if (notebook?.canvas) {
            this.canvasManager.setState(notebook.canvas);
        } else {
            this.canvasManager.setState({ x: 0, y: 0, zoom: 1 });
        }

        document.getElementById('active-notebook-title').textContent = notebook ? notebook.title : '';

        this._notesLoadPromise = this.noteManager.loadNotebook(id);
        await this._notesLoadPromise;

        // Mobilde notebook seçilince drawer'ı kapat.
        document.getElementById('sidebar').classList.remove('drawer-open');
    }

    async _waitForNotesLoaded() {
        if (this._notesLoadPromise) await this._notesLoadPromise;
    }

    _createNoteAtCenter() {
        const worldPos = this.canvasManager.viewportCenterWorld();
        this.noteManager.createNote(worldPos);
    }

    _setSaveState(state) {
        if (!this.saveIndicatorEl) return;
        clearTimeout(this._saveIndicatorTimer);

        this.saveIndicatorEl.classList.remove('state-saved', 'state-saving', 'state-error');

        if (state === 'saving') {
            this.saveIndicatorEl.classList.add('state-saving');
            this.saveIndicatorEl.querySelector('.save-indicator-text').textContent = 'Saving...';
        } else if (state === 'error') {
            this.saveIndicatorEl.classList.add('state-error');
            this.saveIndicatorEl.querySelector('.save-indicator-text').textContent = 'Error saving';
        } else {
            this.saveIndicatorEl.classList.add('state-saved');
            this.saveIndicatorEl.querySelector('.save-indicator-text').textContent = 'Saved';
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const app = new App();
    app.start();
});
