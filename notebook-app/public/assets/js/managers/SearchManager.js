import { el, debounce } from '../utils/dom.js';

/**
 * SearchManager
 * Üst toolbar / Ctrl+F ile açılan global arama panelini yönetir.
 * Notebook başlıklarında ve not başlık/içeriklerinde arama yapar (backend /api/search.php).
 */
export class SearchManager {
    constructor({ panelEl, inputEl, resultsEl, storage, onOpenNotebook, onOpenNote }) {
        this.panelEl = panelEl;
        this.inputEl = inputEl;
        this.resultsEl = resultsEl;
        this.storage = storage;
        this.onOpenNotebook = onOpenNotebook || (() => {});
        this.onOpenNote = onOpenNote || (() => {});

        this._debouncedSearch = debounce(() => this._runSearch(), 300);

        this.inputEl.addEventListener('input', () => this._debouncedSearch());
        this.inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.close();
        });
    }

    open() {
        this.panelEl.classList.add('active');
        this.inputEl.value = '';
        this.resultsEl.innerHTML = '';
        requestAnimationFrame(() => this.inputEl.focus());
    }

    close() {
        this.panelEl.classList.remove('active');
    }

    isOpen() {
        return this.panelEl.classList.contains('active');
    }

    async _runSearch() {
        const query = this.inputEl.value.trim();
        this.resultsEl.innerHTML = '';

        if (query === '') return;

        try {
            const { notebooks, notes } = await this.storage.search(query);
            this._renderResults(notebooks, notes, query);
        } catch (err) {
            this.resultsEl.appendChild(el('div', { class: 'search-empty' }, ['Search failed.']));
        }
    }

    _renderResults(notebooks, notes, query) {
        this.resultsEl.innerHTML = '';

        if (notebooks.length === 0 && notes.length === 0) {
            this.resultsEl.appendChild(el('div', { class: 'search-empty' }, [`No results for "${query}"`]));
            return;
        }

        if (notebooks.length > 0) {
            this.resultsEl.appendChild(el('div', { class: 'search-section-label' }, ['Notebooks']));
            notebooks.forEach((nb) => {
                this.resultsEl.appendChild(
                    el(
                        'button',
                        {
                            class: 'search-result-item',
                            onClick: () => {
                                this.close();
                                this.onOpenNotebook(nb.id);
                            },
                        },
                        [
                            el('div', { class: 'search-result-title' }, [nb.title]),
                            el('div', { class: 'search-result-meta' }, ['Notebook']),
                        ]
                    )
                );
            });
        }

        if (notes.length > 0) {
            this.resultsEl.appendChild(el('div', { class: 'search-section-label' }, ['Notes']));
            notes.forEach((note) => {
                this.resultsEl.appendChild(
                    el(
                        'button',
                        {
                            class: 'search-result-item',
                            onClick: () => {
                                this.close();
                                this.onOpenNote(note.notebook_id, note.id);
                            },
                        },
                        [
                            el('div', { class: 'search-result-title' }, [note.title || 'Untitled Note']),
                            el('div', { class: 'search-result-meta' }, [note.notebook_title || '']),
                        ]
                    )
                );
            });
        }
    }
}
