/**
 * HistoryManager
 * Basit client-side undo/redo sistemi.
 * Her işlem { undo(), redo(), label } şeklinde bir komut olarak saklanır.
 */
export class HistoryManager {
    constructor(maxSize = 100) {
        this.undoStack = [];
        this.redoStack = [];
        this.maxSize = maxSize;
    }

    /**
     * Yeni bir işlem kaydeder ve hemen uygulamaz (işlem zaten yapılmış olmalı).
     * Yeni bir işlem push edildiğinde redo stack temizlenir.
     */
    push(command) {
        this.undoStack.push(command);
        if (this.undoStack.length > this.maxSize) {
            this.undoStack.shift();
        }
        this.redoStack = [];
    }

    canUndo() {
        return this.undoStack.length > 0;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    undo() {
        const command = this.undoStack.pop();
        if (!command) return;
        command.undo();
        this.redoStack.push(command);
    }

    redo() {
        const command = this.redoStack.pop();
        if (!command) return;
        command.redo();
        this.undoStack.push(command);
    }

    clear() {
        this.undoStack = [];
        this.redoStack = [];
    }
}
