/**
 * StorageManager
 * Backend (PHP) API'siyle konuşan tek merkez.
 * Frontend'in geri kalanı doğrudan fetch çağırmaz, hep bu sınıfı kullanır.
 */
export class StorageManager {
    constructor(basePath = '/api') {
        this.basePath = basePath;
    }

    async _request(url, options = {}) {
        const res = await fetch(url, {
            headers: { 'Content-Type': 'application/json' },
            ...options,
        });

        let payload;
        try {
            payload = await res.json();
        } catch {
            throw new Error('Sunucudan geçersiz yanıt alındı.');
        }

        if (!res.ok || payload.success === false) {
            throw new Error(payload.error || `İstek başarısız (${res.status})`);
        }

        return payload.data;
    }

    // ---------- Notebooks ----------

    listNotebooks() {
        return this._request(`${this.basePath}/notebooks.php`);
    }

    getNotebook(id) {
        return this._request(`${this.basePath}/notebooks.php?id=${encodeURIComponent(id)}`);
    }

    createNotebook(data) {
        return this._request(`${this.basePath}/notebooks.php`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    updateNotebook(id, data) {
        return this._request(`${this.basePath}/notebooks.php?id=${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    }

    deleteNotebook(id) {
        return this._request(`${this.basePath}/notebooks.php?id=${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
    }

    // ---------- Notes ----------

    listNotes(notebookId) {
        return this._request(`${this.basePath}/notes.php?notebook_id=${encodeURIComponent(notebookId)}`);
    }

    createNote(data) {
        return this._request(`${this.basePath}/notes.php`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    updateNote(id, data) {
        return this._request(`${this.basePath}/notes.php?id=${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    }

    deleteNote(id) {
        return this._request(`${this.basePath}/notes.php?id=${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
    }

    duplicateNote(id) {
        return this._request(`${this.basePath}/notes.php?id=${encodeURIComponent(id)}&action=duplicate`, {
            method: 'POST',
        });
    }

    // ---------- Search ----------

    search(query) {
        return this._request(`${this.basePath}/search.php?q=${encodeURIComponent(query)}`);
    }
}
