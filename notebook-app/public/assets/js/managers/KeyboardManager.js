/**
 * KeyboardManager
 * Uygulama genelindeki klavye kısayollarını tek merkezden yönetir.
 *
 *   N       -> Yeni not
 *   Ctrl+S  -> Kaydet (mevcut editi flush eder)
 *   Delete  -> Seçili notu sil
 *   Ctrl+D  -> Seçili notu kopyala
 *   Escape  -> Editor/modal kapat
 *   Ctrl+F  -> Arama aç
 *   Ctrl+Z  -> Undo
 *   Ctrl+Y / Ctrl+Shift+Z -> Redo
 */
export class KeyboardManager {
    constructor(handlers) {
        this.handlers = handlers; // { newNote, save, deleteSelected, duplicateSelected, closeTop, openSearch, undo, redo }
        this._bind();
    }

    _isTypingTarget(target) {
        if (!target) return false;
        const tag = target.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    }

    _bind() {
        window.addEventListener('keydown', (e) => {
            const typing = this._isTypingTarget(e.target);
            const ctrl = e.ctrlKey || e.metaKey;

            // Escape her zaman çalışsın (input içindeyken bile edit modunu kapatmak için).
            if (e.key === 'Escape') {
                this.handlers.closeTop && this.handlers.closeTop();
                return;
            }

            if (ctrl && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                this.handlers.openSearch && this.handlers.openSearch();
                return;
            }

            if (ctrl && e.key.toLowerCase() === 's') {
                e.preventDefault();
                this.handlers.save && this.handlers.save();
                return;
            }

            if (typing) return; // aşağıdaki kısayollar yazı yazarken tetiklenmesin

            if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                e.preventDefault();
                this.handlers.undo && this.handlers.undo();
                return;
            }

            if ((ctrl && e.key.toLowerCase() === 'y') || (ctrl && e.shiftKey && e.key.toLowerCase() === 'z')) {
                e.preventDefault();
                this.handlers.redo && this.handlers.redo();
                return;
            }

            if (ctrl && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                this.handlers.duplicateSelected && this.handlers.duplicateSelected();
                return;
            }

            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (this.handlers.deleteSelected) {
                    e.preventDefault();
                    this.handlers.deleteSelected();
                }
                return;
            }

            if (e.key.toLowerCase() === 'n') {
                e.preventDefault();
                this.handlers.newNote && this.handlers.newNote();
                return;
            }
        });
    }
}
