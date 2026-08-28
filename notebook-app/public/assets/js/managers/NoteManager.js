import { el, debounce, clamp, escapeHtml } from '../utils/dom.js';
import { LinkManager } from './LinkManager.js';

const COLOR_SWATCHES = [
    { key: '#1e1e1e', label: 'Default' },
    { key: '#5b4b12', label: 'Yellow' },
    { key: '#123a5b', label: 'Blue' },
    { key: '#12401f', label: 'Green' },
    { key: '#5b1212', label: 'Red' },
    { key: '#3a1258', label: 'Purple' },
];

/**
 * NoteManager
 * Bir notebook'a ait notların canvas üzerinde render edilmesi,
 * sürüklenmesi, boyutlandırılması, düzenlenmesi ve context menu'sünü yönetir.
 */
export class NoteManager {
    constructor({ worldEl, canvasManager, storage, history, onSaveState }) {
        this.worldEl = worldEl;
        this.canvasManager = canvasManager;
        this.storage = storage;
        this.history = history;
        this.onSaveState = onSaveState || (() => {});

        this.notes = [];
        this.noteEls = new Map();
        this.selectedId = null;
        this.currentNotebookId = null;
        this.maxZ = 1;

        this.dragState = null;
        this.resizeState = null;

        this._contextMenuEl = null;
        this._colorPopoverEl = null;
        this._scheduleContentSave = debounce((id, data) => this._persistNote(id, data), 700);

        // [[Not Başlığı]] wiki-link'leri için: çizgi çizimi anında, eksik hedef
        // notların OTOMATİK OLUŞTURULMASI ise debounce'lu (yazma bitene kadar bekler) —
        // aksi halde "[[n]]", "[[no]]", "[[not]]" yazılırken her ara adımda ayrı
        // bir not oluşurdu. Not başına ayrı debounce (Map) tutulur.
        this.linkManager = new LinkManager(worldEl);
        this._pendingLinkTitles = new Set();
        this._linkCreationDebouncers = new Map(); // noteId -> debounced fn

        this._bindGlobalEvents();
    }

    // ---------------- Public API ----------------

    async loadNotebook(notebookId) {
        this.currentNotebookId = notebookId;
        this.clear();

        this.onSaveState('saving');
        try {
            const notes = await this.storage.listNotes(notebookId);
            this.notes = notes;
            this.maxZ = notes.reduce((max, n) => Math.max(max, n.z_index || 1), 1);
            notes.forEach((note) => this._renderNote(note));
            this.onSaveState('saved');
            await this._syncAllLinks();
        } catch (err) {
            this.onSaveState('error');
            console.error('Notlar yüklenemedi:', err);
        }
    }

    clear() {
        this.worldEl.querySelectorAll('.note').forEach((n) => n.remove());
        this.noteEls.clear();
        this.notes = [];
        this.selectedId = null;
        this._closeContextMenu();
        this._closeColorPopover();
        this.linkManager.clear();
        this._linkCreationDebouncers.clear();
        this._pendingLinkTitles.clear();
    }

    getSelectedNote() {
        return this.notes.find((n) => n.id === this.selectedId) || null;
    }

    deselectAll() {
        this.selectedId = null;
        this.noteEls.forEach((elm) => elm.classList.remove('selected'));
    }

    /** Yeni not oluşturur (canvas'ın görünür merkezine yakın bir konuma). */
    async createNote(worldPos) {
        if (!this.currentNotebookId) return;

        const payload = {
            notebook_id: this.currentNotebookId,
            title: 'Untitled Note',
            content: '',
            x: Math.round(worldPos.x - 130),
            y: Math.round(worldPos.y - 100),
            width: 260,
            height: 200,
            color: '#1e1e1e',
            z_index: ++this.maxZ,
        };

        this.onSaveState('saving');
        try {
            const created = await this.storage.createNote(payload);
            this.notes.push(created);
            this._renderNote(created);
            this._selectNote(created.id);
            this.onSaveState('saved');
            this._renderLinks();

            this.history.push({
                label: 'create-note',
                undo: () => this._removeNoteLocallyAndPersist(created.id, true),
                redo: () => this._restoreNote(created),
            });

            return created;
        } catch (err) {
            this.onSaveState('error');
            console.error('Not oluşturulamadı:', err);
        }
    }

    async deleteNote(id) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;

        await this._removeNoteLocallyAndPersist(id, true);
        this._renderLinks();

        this.history.push({
            label: 'delete-note',
            undo: () => this._restoreNote(note),
            redo: () => this._removeNoteLocallyAndPersist(note.id, true),
        });
    }

    async duplicateNote(id) {
        this.onSaveState('saving');
        try {
            const copy = await this.storage.duplicateNote(id);
            this.notes.push(copy);
            this._renderNote(copy);
            this._selectNote(copy.id);
            this.onSaveState('saved');
            this._renderLinks();

            this.history.push({
                label: 'duplicate-note',
                undo: () => this._removeNoteLocallyAndPersist(copy.id, true),
                redo: () => this._restoreNote(copy),
            });
        } catch (err) {
            this.onSaveState('error');
            console.error('Not kopyalanamadı:', err);
        }
    }

    focusNote(id) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;
        this._selectNote(id);

        const rect = this.canvasManager.viewportEl.getBoundingClientRect();
        const targetZoom = clamp(this.canvasManager.zoom, 0.6, 1.2);
        this.canvasManager.setState({
            zoom: targetZoom,
            x: rect.width / 2 - (note.x + note.width / 2) * targetZoom,
            y: rect.height / 2 - (note.y + note.height / 2) * targetZoom,
        });

        const elm = this.noteEls.get(id);
        if (elm) {
            elm.classList.add('flash');
            setTimeout(() => elm.classList.remove('flash'), 900);
        }
    }

    // ---------------- Rendering ----------------

    _renderNote(note) {
        const titleInput = el('input', {
            class: 'note-title-input',
            type: 'text',
            value: note.title,
            placeholder: 'Untitled Note',
            spellcheck: 'false',
            onInput: () => this._scheduleAutosave(note.id),
            onFocus: () => this._selectNote(note.id),
            onBlur: () => this._flushAutosave(note.id),
            onKeydown: (e) => {
                if (e.key === 'Enter') e.preventDefault();
                if (e.key === 'Escape') e.target.blur();
            },
        });

        const contentArea = el('textarea', {
            class: 'note-content-area',
            spellcheck: 'false',
            placeholder: 'Start writing...',
            onInput: () => this._scheduleAutosave(note.id),
            onFocus: () => this._selectNote(note.id),
            onBlur: () => this._flushAutosave(note.id),
            onKeydown: (e) => {
                if (e.key === 'Escape') e.target.blur();
            },
        });
        contentArea.value = note.content || '';

        const dragHandle = el('span', { class: 'note-drag-handle', title: 'Drag to move' }, ['\u205e\u205e']);

        const colorDot = el('button', {
            class: 'note-color-dot',
            title: 'Change color',
            style: `--dot-color: ${note.color || '#1e1e1e'}`,
            onClick: (e) => {
                e.stopPropagation();
                this._toggleColorPopover(colorDot, note.id);
            },
        });

        const deleteBtn = el(
            'button',
            {
                class: 'note-close-btn',
                title: 'Delete note',
                onClick: (e) => {
                    e.stopPropagation();
                    this.deleteNote(note.id);
                },
            },
            ['\u00d7']
        );

        const header = el('div', { class: 'note-header' }, [dragHandle, titleInput, colorDot, deleteBtn]);
        const body = el('div', { class: 'note-body' }, [contentArea]);
        const resizeHandle = el('div', { class: 'note-resize-handle' });

        const noteEl = el('div', {
            class: 'note',
            dataset: { id: note.id },
        }, [header, body, resizeHandle]);

        this._applyNoteStyle(noteEl, note);

        // Not sürükleme SADECE header üzerinden (başlık input'u ve silme butonu hariç) başlar,
        // böylece başlık ve içerik alanları her zaman serbestçe tıklanıp yazılabilir.
        header.addEventListener('mousedown', (e) => this._handleNoteMouseDown(e, note.id));
        header.addEventListener('touchstart', (e) => this._handleNoteTouchStart(e, note.id), { passive: false });

        // Not üzerine (herhangi bir yerine) tıklamak notu seçili/öne getirilmiş yapar
        // (header drag ve title/content focus zaten seçimi tetikliyor, burada sadece
        // context-menu/resize gibi diğer tüm tıklamaları da kapsamak için ek güvence).
        noteEl.addEventListener('mousedown', (e) => {
            if (!e.target.closest('.note-title-input') && !e.target.closest('.note-content-area')) {
                this._selectNote(note.id);
            }
        });

        noteEl.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this._selectNote(note.id);
            this._openContextMenu(e.clientX, e.clientY, note.id);
        });

        resizeHandle.addEventListener('mousedown', (e) => this._handleResizeMouseDown(e, note.id));
        resizeHandle.addEventListener('touchstart', (e) => this._handleResizeTouchStart(e, note.id), { passive: false });

        this.worldEl.appendChild(noteEl);
        this.noteEls.set(note.id, noteEl);
    }

    _applyNoteStyle(noteEl, note) {
        noteEl.style.left = `${note.x}px`;
        noteEl.style.top = `${note.y}px`;
        noteEl.style.width = `${note.width}px`;
        noteEl.style.height = `${note.height}px`;
        noteEl.style.zIndex = note.z_index || 1;
        noteEl.style.setProperty('--note-bg', note.color || '#1e1e1e');

        const colorDot = noteEl.querySelector('.note-color-dot');
        if (colorDot) colorDot.style.setProperty('--dot-color', note.color || '#1e1e1e');
    }

    _syncViewFromModel(id) {
        const note = this.notes.find((n) => n.id === id);
        const noteEl = this.noteEls.get(id);
        if (!note || !noteEl) return;

        const titleInput = noteEl.querySelector('.note-title-input');
        const contentArea = noteEl.querySelector('.note-content-area');

        // Kullanıcı o an o alana odaklanıp yazıyorsa üzerine yazma (cursor pozisyonunu bozmamak için).
        if (document.activeElement !== titleInput) titleInput.value = note.title || '';
        if (document.activeElement !== contentArea) contentArea.value = note.content || '';

        this._applyNoteStyle(noteEl, note);
    }

    // ---------------- Selection ----------------

    _selectNote(id) {
        this.deselectAll();
        this.selectedId = id;
        const elm = this.noteEls.get(id);
        if (elm) {
            elm.classList.add('selected');
            const note = this.notes.find((n) => n.id === id);
            if (note) {
                this.maxZ += 1;
                note.z_index = this.maxZ;
                elm.style.zIndex = this.maxZ;
            }
        }
    }

    /** Notu seçer, öne getirir ve içerik alanına odaklanır (context menu "Edit" için). */
    focusNoteContent(id) {
        this._selectNote(id);
        const noteEl = this.noteEls.get(id);
        const contentArea = noteEl?.querySelector('.note-content-area');
        if (contentArea) {
            requestAnimationFrame(() => {
                contentArea.focus();
                contentArea.setSelectionRange(contentArea.value.length, contentArea.value.length);
            });
        }
    }

    // ---------------- Autosave ----------------

    _scheduleAutosave(id) {
        const noteEl = this.noteEls.get(id);
        const note = this.notes.find((n) => n.id === id);
        if (!noteEl || !note) return;

        this.onSaveState('saving');

        const titleInput = noteEl.querySelector('.note-title-input');
        const contentArea = noteEl.querySelector('.note-content-area');

        note.title = titleInput.value;
        note.content = contentArea.value;

        this._scheduleContentSave(id, { title: note.title, content: note.content });

        // Zaten var olan bir nota bağlanan link'ler için çizgi anında görünsün.
        this._renderLinks();
        // Eksik hedef notun OLUŞTURULMASI ise debounce'lu: kullanıcı "[[n]]" -> "[[no]]"
        // -> "[[not]]" yazarken her ara adımda ayrı not oluşmasın, sadece yazma
        // bittiğinde (son haliyle) tek bir not oluşsun.
        this._getLinkCreationDebounced(id)();
    }

    _flushAutosave(id) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;
        this._scheduleContentSave.flush(id, { title: note.title, content: note.content });
        // Alandan çıkılırken (blur) bekleyen link oluşturma varsa hemen tamamla,
        // aksi halde debounce süresi dolmadan pencere kapanırsa kaybolabilir.
        const linkDebounced = this._linkCreationDebouncers.get(id);
        if (linkDebounced) linkDebounced.flush();
    }

    // ---------------- Wiki-links ([[Not Başlığı]]) ----------------

    /** Bağlantı çizgilerini mevcut notlara göre yeniden çizer (içerikleri yeniden tarar). */
    _renderLinks() {
        this.linkManager.render(this.notes);
    }

    /**
     * id için debounce'lu bir "eksik hedef notu oluştur" fonksiyonu döner (yoksa oluşturur).
     * Her not için ayrı bir debounce tutulur ki aynı anda birden fazla not düzenlense bile
     * birbirlerinin bekleyen oluşturma isteğini iptal etmesinler.
     */
    _getLinkCreationDebounced(id) {
        if (!this._linkCreationDebouncers.has(id)) {
            this._linkCreationDebouncers.set(id, debounce(() => this._syncLinksForNote(id), 600));
        }
        return this._linkCreationDebouncers.get(id);
    }

    /**
     * Tek bir notun içeriğini tarar: [[Başlık]] biçiminde referans verilen ama
     * bu notebook'ta henüz var olmayan bir not varsa otomatik oluşturur, ardından
     * bağlantı çizgilerini günceller. Bu fonksiyonun kendisi debounce'lu olarak
     * çağrılır (bkz. _getLinkCreationDebounced) — böylece "[[n]]" -> "[[no]]" ->
     * "[[not]]" yazılırken her ara adımda ayrı bir not oluşmaz, sadece yazma
     * bittiğinde son haliyle (ör. "not") tek bir not oluşturulur.
     */
    async _syncLinksForNote(sourceId) {
        const note = this.notes.find((n) => n.id === sourceId);
        if (!note) return;

        const titles = this.linkManager.extractLinkTitles(note.content);

        for (const title of titles) {
            if (this.linkManager.titlesMatch(title, note.title)) continue; // kendine link vermeyi yok say
            const exists = this.linkManager.findNoteByTitle(this.notes, title);
            const key = title.toLowerCase();

            if (!exists && !this._pendingLinkTitles.has(key)) {
                this._pendingLinkTitles.add(key);
                this._createLinkedNote(title, note)
                    .catch((err) => console.error('Bağlantılı not oluşturulamadı:', err))
                    .finally(() => {
                        this._pendingLinkTitles.delete(key);
                        this._renderLinks();
                    });
            }
        }

        this._renderLinks();
    }

    /**
     * Notebook ilk yüklendiğinde, halihazırda kayıtlı içeriklerdeki tüm [[Başlık]]
     * referanslarını tarar ve eksik olan hedef notları toplu şekilde oluşturur.
     */
    async _syncAllLinks() {
        const toCreate = new Map(); // titleLower -> { title, sourceNote }

        for (const note of this.notes) {
            const titles = this.linkManager.extractLinkTitles(note.content);
            for (const title of titles) {
                if (this.linkManager.titlesMatch(title, note.title)) continue;
                const key = title.toLowerCase();
                const existsAlready = this.linkManager.findNoteByTitle(this.notes, title) || toCreate.has(key);
                if (!existsAlready) {
                    toCreate.set(key, { title, sourceNote: note });
                }
            }
        }

        let offsetIndex = 0;
        for (const { title, sourceNote } of toCreate.values()) {
            await this._createLinkedNote(title, sourceNote, offsetIndex++);
        }

        this._renderLinks();
    }

    /** [[Başlık]] ile referans verilen ama var olmayan hedef notu oluşturur. */
    async _createLinkedNote(title, sourceNote, offsetIndex = 0) {
        const payload = {
            notebook_id: this.currentNotebookId,
            title,
            content: '',
            x: Math.round(sourceNote.x + sourceNote.width + 80),
            y: Math.round(sourceNote.y + offsetIndex * 230),
            width: 260,
            height: 200,
            color: sourceNote.color || '#1e1e1e',
            z_index: ++this.maxZ,
        };

        this.onSaveState('saving');
        const created = await this.storage.createNote(payload);

        // Aynı başlık için eşzamanlı bir başka yerden zaten oluşturulmuşsa (yarış durumu),
        // fazladan oluşan kopyayı sessizce sil.
        const duplicate = this.notes.find((n) => n.id !== created.id && this.linkManager.titlesMatch(n.title, title));
        if (duplicate) {
            await this.storage.deleteNote(created.id);
            this.onSaveState('saved');
            return;
        }

        this.notes.push(created);
        this._renderNote(created);
        this.onSaveState('saved');

        this.history.push({
            label: 'auto-create-linked-note',
            undo: () => this._removeNoteLocallyAndPersist(created.id, true).then(() => this._renderLinks()),
            redo: () => this._restoreNote(created).then(() => this._renderLinks()),
        });
    }

    // ---------------- Color picker (header quick-access) ----------------

    _toggleColorPopover(anchorEl, noteId) {
        if (this._colorPopoverEl) {
            this._closeColorPopover();
            return;
        }

        const popover = el(
            'div',
            { class: 'color-popover' },
            COLOR_SWATCHES.map((c) =>
                el('button', {
                    class: 'color-swatch',
                    title: c.label,
                    style: `--swatch: ${c.key}`,
                    onClick: (e) => {
                        e.stopPropagation();
                        this._changeColor(noteId, c.key);
                        this._closeColorPopover();
                    },
                })
            )
        );

        document.body.appendChild(popover);
        this._colorPopoverEl = popover;

        const anchorRect = anchorEl.getBoundingClientRect();
        popover.style.left = `${anchorRect.left}px`;
        popover.style.top = `${anchorRect.bottom + 6}px`;

        requestAnimationFrame(() => {
            const rect = popover.getBoundingClientRect();
            if (rect.right > window.innerWidth) {
                popover.style.left = `${window.innerWidth - rect.width - 8}px`;
            }
        });

        const closeOnOutside = (e) => {
            if (!popover.contains(e.target) && e.target !== anchorEl) {
                this._closeColorPopover();
                document.removeEventListener('mousedown', closeOnOutside, true);
            }
        };
        setTimeout(() => document.addEventListener('mousedown', closeOnOutside, true), 0);
    }

    _closeColorPopover() {
        if (this._colorPopoverEl) {
            this._colorPopoverEl.remove();
            this._colorPopoverEl = null;
        }
    }

    // ---------------- Drag ----------------

    _handleNoteMouseDown(e, id) {
        if (e.button !== 0) return;
        if (e.target.closest('.note-title-input') || e.target.closest('.note-close-btn') || e.target.closest('.note-color-dot') || e.target.closest('.note-resize-handle')) return;

        this._selectNote(id);

        const noteEl = this.noteEls.get(id);
        const note = this.notes.find((n) => n.id === id);
        this.dragState = {
            id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startX: note.x,
            startY: note.y,
        };
        noteEl.classList.add('dragging');
        document.body.classList.add('cursor-grabbing');
    }

    _handleNoteTouchStart(e, id) {
        if (e.target.closest('.note-title-input') || e.target.closest('.note-close-btn') || e.target.closest('.note-color-dot') || e.target.closest('.note-resize-handle')) return;
        if (e.touches.length !== 1) return;

        e.preventDefault();
        this._selectNote(id);
        const noteEl = this.noteEls.get(id);
        const touch = e.touches[0];
        const note = this.notes.find((n) => n.id === id);
        this.dragState = {
            id,
            startClientX: touch.clientX,
            startClientY: touch.clientY,
            startX: note.x,
            startY: note.y,
        };
        noteEl.classList.add('dragging');
    }

    _handleResizeMouseDown(e, id) {
        if (e.button !== 0) return;
        e.stopPropagation();
        const note = this.notes.find((n) => n.id === id);
        this.resizeState = {
            id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startWidth: note.width,
            startHeight: note.height,
        };
        this._selectNote(id);
    }

    _handleResizeTouchStart(e, id) {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        const touch = e.touches[0];
        const note = this.notes.find((n) => n.id === id);
        this.resizeState = {
            id,
            startClientX: touch.clientX,
            startClientY: touch.clientY,
            startWidth: note.width,
            startHeight: note.height,
        };
        this._selectNote(id);
    }

    _bindGlobalEvents() {
        window.addEventListener('mousemove', (e) => this._handlePointerMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', () => this._handlePointerUp());

        window.addEventListener(
            'touchmove',
            (e) => {
                if (!this.dragState && !this.resizeState) return;
                e.preventDefault();
                const touch = e.touches[0];
                if (touch) this._handlePointerMove(touch.clientX, touch.clientY);
            },
            { passive: false }
        );
        window.addEventListener('touchend', () => this._handlePointerUp());
        window.addEventListener('touchcancel', () => this._handlePointerUp());

        document.addEventListener('click', (e) => {
            if (this._contextMenuEl && !this._contextMenuEl.contains(e.target)) {
                this._closeContextMenu();
            }
        });
    }

    _handlePointerMove(clientX, clientY) {
        const zoom = this.canvasManager.zoom;
        let moved = false;

        if (this.dragState) {
            const { id, startClientX, startClientY, startX, startY } = this.dragState;
            const dx = (clientX - startClientX) / zoom;
            const dy = (clientY - startClientY) / zoom;
            const note = this.notes.find((n) => n.id === id);
            note.x = Math.round(startX + dx);
            note.y = Math.round(startY + dy);

            const noteEl = this.noteEls.get(id);
            noteEl.style.left = `${note.x}px`;
            noteEl.style.top = `${note.y}px`;
            moved = true;
        }

        if (this.resizeState) {
            const { id, startClientX, startClientY, startWidth, startHeight } = this.resizeState;
            const dx = (clientX - startClientX) / zoom;
            const dy = (clientY - startClientY) / zoom;
            const note = this.notes.find((n) => n.id === id);
            note.width = clamp(Math.round(startWidth + dx), 160, 1600);
            note.height = clamp(Math.round(startHeight + dy), 100, 1200);

            const noteEl = this.noteEls.get(id);
            noteEl.style.width = `${note.width}px`;
            noteEl.style.height = `${note.height}px`;
            moved = true;
        }

        // Not taşınırken/boyutlandırılırken bağlantı çizgileri de anında takip etsin.
        if (moved) this.linkManager.reposition(this.notes);
    }

    _handlePointerUp() {
        if (this.dragState) {
            const { id, startX, startY } = this.dragState;
            const note = this.notes.find((n) => n.id === id);
            const noteEl = this.noteEls.get(id);
            noteEl.classList.remove('dragging');
            document.body.classList.remove('cursor-grabbing');
            this.dragState = null;

            if (note.x !== startX || note.y !== startY) {
                const endX = note.x;
                const endY = note.y;
                this._persistNote(id, { x: endX, y: endY });

                this.history.push({
                    label: 'move-note',
                    undo: () => this._applyPositionAndPersist(id, startX, startY),
                    redo: () => this._applyPositionAndPersist(id, endX, endY),
                });
            }
        }

        if (this.resizeState) {
            const { id, startWidth, startHeight } = this.resizeState;
            const note = this.notes.find((n) => n.id === id);
            this.resizeState = null;

            if (note.width !== startWidth || note.height !== startHeight) {
                const endWidth = note.width;
                const endHeight = note.height;
                this._persistNote(id, { width: endWidth, height: endHeight });

                this.history.push({
                    label: 'resize-note',
                    undo: () => this._applySizeAndPersist(id, startWidth, startHeight),
                    redo: () => this._applySizeAndPersist(id, endWidth, endHeight),
                });
            }
        }
    }

    _applyPositionAndPersist(id, x, y) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;
        note.x = x;
        note.y = y;
        this._syncViewFromModel(id);
        this._persistNote(id, { x, y });
        this.linkManager.reposition(this.notes);
    }

    _applySizeAndPersist(id, width, height) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;
        note.width = width;
        note.height = height;
        this._syncViewFromModel(id);
        this._persistNote(id, { width, height });
        this.linkManager.reposition(this.notes);
    }

    // ---------------- Context menu ----------------

    _openContextMenu(clientX, clientY, noteId) {
        this._closeContextMenu();

        const makeItem = (label, onClick, extraClass = '') =>
            el('button', { class: `context-menu-item ${extraClass}`, onClick: () => { onClick(); this._closeContextMenu(); } }, [label]);

        const colorRow = el(
            'div',
            { class: 'context-menu-colors' },
            COLOR_SWATCHES.map((c) =>
                el('button', {
                    class: 'color-swatch',
                    title: c.label,
                    style: `--swatch: ${c.key}`,
                    onClick: () => {
                        this._changeColor(noteId, c.key);
                        this._closeContextMenu();
                    },
                })
            )
        );

        const menu = el('div', { class: 'context-menu' }, [
            makeItem('Edit', () => this.focusNoteContent(noteId)),
            makeItem('Duplicate', () => this.duplicateNote(noteId)),
            el('div', { class: 'context-menu-label' }, ['Change Color']),
            colorRow,
            makeItem('Bring to Front', () => this._changeZ(noteId, true)),
            makeItem('Send to Back', () => this._changeZ(noteId, false)),
            makeItem('Delete', () => this.deleteNote(noteId), 'danger'),
        ]);

        menu.style.left = `${clientX}px`;
        menu.style.top = `${clientY}px`;
        document.body.appendChild(menu);
        this._contextMenuEl = menu;

        // Ekran dışına taşmayı engelle.
        requestAnimationFrame(() => {
            const rect = menu.getBoundingClientRect();
            if (rect.right > window.innerWidth) {
                menu.style.left = `${window.innerWidth - rect.width - 8}px`;
            }
            if (rect.bottom > window.innerHeight) {
                menu.style.top = `${window.innerHeight - rect.height - 8}px`;
            }
        });
    }

    _closeContextMenu() {
        if (this._contextMenuEl) {
            this._contextMenuEl.remove();
            this._contextMenuEl = null;
        }
    }

    _changeColor(id, color) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;
        const prevColor = note.color;
        note.color = color;
        this._syncViewFromModel(id);
        this._persistNote(id, { color });

        this.history.push({
            label: 'change-color',
            undo: () => {
                note.color = prevColor;
                this._syncViewFromModel(id);
                this._persistNote(id, { color: prevColor });
            },
            redo: () => {
                note.color = color;
                this._syncViewFromModel(id);
                this._persistNote(id, { color });
            },
        });
    }

    _changeZ(id, toFront) {
        const note = this.notes.find((n) => n.id === id);
        if (!note) return;
        if (toFront) {
            this.maxZ += 1;
            note.z_index = this.maxZ;
        } else {
            note.z_index = 0;
        }
        this._syncViewFromModel(id);
        this._persistNote(id, { z_index: note.z_index });
    }

    // ---------------- Persistence helpers ----------------

    async _persistNote(id, data) {
        this.onSaveState('saving');
        try {
            await this.storage.updateNote(id, data);
            this.onSaveState('saved');
        } catch (err) {
            this.onSaveState('error');
            console.error('Not kaydedilemedi:', err);
        }
    }

    async _removeNoteLocallyAndPersist(id, alsoDeleteRemote) {
        const noteEl = this.noteEls.get(id);
        if (noteEl) noteEl.remove();
        this.noteEls.delete(id);
        this.notes = this.notes.filter((n) => n.id !== id);
        if (this.selectedId === id) this.selectedId = null;
        this._linkCreationDebouncers.delete(id);

        if (alsoDeleteRemote) {
            this.onSaveState('saving');
            try {
                await this.storage.deleteNote(id);
                this.onSaveState('saved');
            } catch (err) {
                this.onSaveState('error');
                console.error('Not silinemedi:', err);
            }
        }
    }

    async _restoreNote(note) {
        this.onSaveState('saving');
        try {
            // Backend'de not zaten silinmiş olabilir; aynı veriyle yeniden oluştur.
            const recreated = await this.storage.createNote({
                notebook_id: note.notebook_id,
                title: note.title,
                content: note.content,
                x: note.x,
                y: note.y,
                width: note.width,
                height: note.height,
                color: note.color,
                z_index: note.z_index,
            });
            // Eski id yerine yeni id'yi kullan (referans tutarlılığı için not objesini güncelle).
            note.id = recreated.id;
            this.notes.push(note);
            this._renderNote(note);
            this.onSaveState('saved');
        } catch (err) {
            this.onSaveState('error');
            console.error('Not geri getirilemedi:', err);
        }
    }
}
