import { el, escapeHtml } from '../utils/dom.js';

/**
 * NotebookManager
 * Sol sidebar'daki notebook listesini, oluşturma/silme/yeniden adlandırma
 * ve seçim mantığını yönetir.
 */
export class NotebookManager {
    constructor({ listEl, searchInputEl, storage, modal, onSelect }) {
        this.listEl = listEl;
        this.searchInputEl = searchInputEl;
        this.storage = storage;
        this.modal = modal;
        this.onSelect = onSelect || (() => {});

        this.notebooks = [];
        this.activeId = null;
        this.filterText = '';

        if (this.searchInputEl) {
            this.searchInputEl.addEventListener('input', () => {
                this.filterText = this.searchInputEl.value.trim().toLowerCase();
                this._renderList();
            });
        }
    }

    async load() {
        this.notebooks = await this.storage.listNotebooks();
        this._renderList();
        return this.notebooks;
    }

    getActive() {
        return this.notebooks.find((nb) => nb.id === this.activeId) || null;
    }

    async selectFirstOrCreateDefault() {
        if (this.notebooks.length === 0) {
            const created = await this.storage.createNotebook({ title: 'My Notebook', description: '' });
            this.notebooks.push(created);
            this._renderList();
        }
        this.select(this.notebooks[0].id);
    }

    select(id) {
        this.activeId = id;
        this._renderList();
        this.onSelect(id);
    }

    updateCanvasState(id, canvasState) {
        const nb = this.notebooks.find((n) => n.id === id);
        if (nb) nb.canvas = canvasState;
        // Sunucuya sessizce (arka planda) kaydet, hata olsa da UI'ı bloklamaz.
        this.storage.updateNotebook(id, { canvas: canvasState }).catch((err) => {
            console.warn('Canvas durumu kaydedilemedi:', err);
        });
    }

    openCreateModal() {
        this.modal.openCreateNotebook(async ({ title, description }) => {
            const created = await this.storage.createNotebook({ title, description });
            this.notebooks.unshift(created);
            this._renderList();
            this.select(created.id);
        });
    }

    openRenameModal(id) {
        const nb = this.notebooks.find((n) => n.id === id);
        if (!nb) return;

        this.modal.openCreateNotebook(
            async ({ title, description }) => {
                const updated = await this.storage.updateNotebook(id, { title, description });
                Object.assign(nb, updated);
                this._renderList();
            },
            { title: nb.title, description: nb.description },
            'Rename Notebook',
            'Save'
        );
    }

    openDeleteConfirm(id) {
        const nb = this.notebooks.find((n) => n.id === id);
        if (!nb) return;

        this.modal.openConfirm({
            title: `Delete "${nb.title}"?`,
            message: 'All notes inside this notebook will also be deleted.',
            confirmLabel: 'Delete',
            danger: true,
            onConfirm: async () => {
                await this.storage.deleteNotebook(id);
                this.notebooks = this.notebooks.filter((n) => n.id !== id);

                if (this.activeId === id) {
                    this.activeId = null;
                    if (this.notebooks.length > 0) {
                        this.select(this.notebooks[0].id);
                    } else {
                        await this.selectFirstOrCreateDefault();
                    }
                }
                this._renderList();
            },
        });
    }

    // ---------------- Rendering ----------------

    _renderList() {
        this.listEl.innerHTML = '';

        const filtered = this.filterText
            ? this.notebooks.filter((nb) => nb.title.toLowerCase().includes(this.filterText))
            : this.notebooks;

        if (filtered.length === 0) {
            this.listEl.appendChild(el('div', { class: 'sidebar-empty' }, ['No notebooks found']));
            return;
        }

        filtered.forEach((nb) => {
            const isActive = nb.id === this.activeId;

            const menuBtn = el('button', {
                class: 'notebook-menu-btn',
                title: 'Options',
                onClick: (e) => {
                    e.stopPropagation();
                    this._toggleItemMenu(item, nb.id);
                },
            }, ['\u22ee']);

            const item = el(
                'div',
                {
                    class: `notebook-item ${isActive ? 'active' : ''}`,
                    onClick: () => this.select(nb.id),
                },
                [
                    el('span', { class: 'notebook-icon' }, ['\u25a3']),
                    el('span', { class: 'notebook-title' }, [nb.title]),
                    menuBtn,
                ]
            );

            this.listEl.appendChild(item);
        });
    }

    _toggleItemMenu(itemEl, id) {
        const existing = itemEl.querySelector('.notebook-inline-menu');
        document.querySelectorAll('.notebook-inline-menu').forEach((m) => m.remove());
        if (existing) return; // sadece toggle kapatma

        const menu = el('div', { class: 'notebook-inline-menu' }, [
            el('button', { onClick: (e) => { e.stopPropagation(); this.openRenameModal(id); menu.remove(); } }, ['Rename']),
            el('button', { class: 'danger', onClick: (e) => { e.stopPropagation(); this.openDeleteConfirm(id); menu.remove(); } }, ['Delete']),
        ]);

        itemEl.appendChild(menu);

        const closeOnOutside = (e) => {
            if (!menu.contains(e.target)) {
                menu.remove();
                document.removeEventListener('click', closeOnOutside);
            }
        };
        setTimeout(() => document.addEventListener('click', closeOnOutside), 0);
    }
}
