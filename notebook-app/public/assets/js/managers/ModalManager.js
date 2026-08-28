import { el } from '../utils/dom.js';

/**
 * ModalManager
 * Uygulama genelinde kullanılan modal pencereleri (create notebook, confirm delete vb.) yönetir.
 * Aynı anda tek bir modal açık olabilir.
 */
export class ModalManager {
    constructor(rootEl) {
        this.rootEl = rootEl; // modallerin ekleneceği overlay container
        this.currentModal = null;
    }

    close() {
        if (this.currentModal) {
            this.currentModal.remove();
            this.currentModal = null;
        }
        this.rootEl.classList.remove('active');
    }

    isOpen() {
        return !!this.currentModal;
    }

    _open(contentEl) {
        this.close();
        this.rootEl.innerHTML = '';
        this.rootEl.appendChild(contentEl);
        this.rootEl.classList.add('active');
        this.currentModal = contentEl;

        this.rootEl.onclick = (e) => {
            if (e.target === this.rootEl) this.close();
        };
    }

    /**
     * Yeni notebook oluşturma formu.
     * @param {(data: {title: string, description: string}) => void} onSubmit
     */
    openCreateNotebook(onSubmit, initial = { title: '', description: '' }, title = 'Create Notebook', submitLabel = 'Create') {
        const titleInput = el('input', {
            type: 'text',
            class: 'modal-input',
            placeholder: 'Name',
            value: initial.title,
            maxlength: '120',
        });
        const descInput = el('textarea', {
            class: 'modal-textarea',
            placeholder: 'Description',
            maxlength: '500',
        });
        descInput.value = initial.description || '';

        const form = el('form', { class: 'modal-card' }, [
            el('h3', {}, [title]),
            el('label', { class: 'modal-label' }, ['Name']),
            titleInput,
            el('label', { class: 'modal-label' }, ['Description']),
            descInput,
            el('div', { class: 'modal-actions' }, [
                el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => this.close() }, ['Cancel']),
                el('button', { type: 'submit', class: 'btn btn-accent' }, [submitLabel]),
            ]),
        ]);

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const value = titleInput.value.trim();
            if (!value) {
                titleInput.classList.add('input-error');
                titleInput.focus();
                return;
            }
            onSubmit({ title: value, description: descInput.value.trim() });
            this.close();
        });

        this._open(el('div', { class: 'modal-backdrop-inner' }, [form]));
        requestAnimationFrame(() => titleInput.focus());
    }

    /**
     * Onay (confirm) modalı.
     */
    openConfirm({ title, message, confirmLabel = 'Delete', danger = true, onConfirm }) {
        const card = el('div', { class: 'modal-card' }, [
            el('h3', {}, [title]),
            el('p', { class: 'modal-message' }, [message]),
            el('div', { class: 'modal-actions' }, [
                el('button', { class: 'btn btn-ghost', onClick: () => this.close() }, ['Cancel']),
                el(
                    'button',
                    {
                        class: `btn ${danger ? 'btn-danger' : 'btn-accent'}`,
                        onClick: () => {
                            onConfirm();
                            this.close();
                        },
                    },
                    [confirmLabel]
                ),
            ]),
        ]);

        this._open(el('div', { class: 'modal-backdrop-inner' }, [card]));
    }
}
