const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * LinkManager
 * Not içeriğinde geçen `[[Not Başlığı]]` biçimindeki wiki-link'leri tarar,
 * hedef notu bulur (veya bulunamazsa çağıran tarafın oluşturmasını sağlar) ve
 * kaynak nottan hedef nota doğru bir SVG çizgisi (ok ile) çizer.
 *
 * Çizgi katmanı, notlarla aynı "world" (pan/zoom) koordinat sisteminde durur,
 * böylece canvas kaydırılıp/zoom'landığında notlarla birlikte hareket eder.
 */
export class LinkManager {
    static LINK_PATTERN = /\[\[([^[\]]+)\]\]/g;

    constructor(worldEl) {
        this.svg = document.createElementNS(SVG_NS, 'svg');
        this.svg.setAttribute('class', 'link-layer');
        // ÖNEMLİ: SVG spec'ine göre width/height TAM OLARAK 0 ise (attribute ya da
        // CSS üzerinden), overflow:visible olsa bile kökün TÜM çocukları render
        // edilmez. Bu yüzden burada da (CSS'e ek olarak) sıfır olmayan bir değer
        // set ediyoruz; gerçek çizgiler overflow:visible ile bu alanın dışına taşar.
        this.svg.setAttribute('width', '1');
        this.svg.setAttribute('height', '1');

        const defs = document.createElementNS(SVG_NS, 'defs');
        const marker = document.createElementNS(SVG_NS, 'marker');
        marker.setAttribute('id', 'note-link-arrow');
        marker.setAttribute('viewBox', '0 0 10 10');
        marker.setAttribute('refX', '8');
        marker.setAttribute('refY', '5');
        marker.setAttribute('markerWidth', '7');
        marker.setAttribute('markerHeight', '7');
        marker.setAttribute('orient', 'auto-start-reverse');
        const arrowPath = document.createElementNS(SVG_NS, 'path');
        arrowPath.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
        arrowPath.setAttribute('class', 'note-link-arrowhead');
        marker.appendChild(arrowPath);
        defs.appendChild(marker);
        this.svg.appendChild(defs);

        worldEl.insertBefore(this.svg, worldEl.firstChild);

        this.edges = []; // [{ fromId, toId }] - en son render()'da hesaplanan bağlantı listesi
        this.lineEls = new Map(); // "fromId->toId" -> <line>
    }

    /** Not içeriğinden [[...]] link başlıklarını çıkarır. */
    extractLinkTitles(content) {
        if (!content) return [];
        const titles = [];
        for (const match of content.matchAll(LinkManager.LINK_PATTERN)) {
            const title = match[1].trim();
            if (title) titles.push(title);
        }
        return titles;
    }

    /** İki başlığı boşluk/büyük-küçük harf duyarsız şekilde karşılaştırır. */
    titlesMatch(a, b) {
        return (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
    }

    /** Verilen başlıkta bir not olup olmadığını (aynı notebook içindeki notes dizisinde) bulur. */
    findNoteByTitle(notes, title) {
        return notes.find((n) => this.titlesMatch(n.title, title)) || null;
    }

    /** notes dizisindeki tüm içerikleri tarayıp geçerli (hedefi var olan) kenarları hesaplar. */
    computeEdges(notes) {
        const edges = [];
        for (const note of notes) {
            const titles = this.extractLinkTitles(note.content);
            for (const title of titles) {
                const target = notes.find((n) => n.id !== note.id && this.titlesMatch(n.title, title));
                if (target) edges.push({ fromId: note.id, toId: target.id });
            }
        }
        return edges;
    }

    /** Tam yeniden hesaplama: içerikleri yeniden tarar, kenarları günceller ve çizgileri yeniden çizer. */
    render(notes) {
        this.edges = this.computeEdges(notes);
        this._redraw(notes);
    }

    /**
     * Hafif güncelleme: kenar listesini (this.edges) DEĞİŞTİRMEDEN sadece mevcut
     * not pozisyonlarına göre çizgi koordinatlarını günceller. Sürükleme/resize
     * sırasında her mousemove'da çağırmak için (parse/eşleştirme tekrar yapılmaz).
     */
    reposition(notes) {
        this._redraw(notes);
    }

    _redraw(notes) {
        const notesById = new Map(notes.map((n) => [n.id, n]));
        const activeKeys = new Set();

        for (const edge of this.edges) {
            const from = notesById.get(edge.fromId);
            const to = notesById.get(edge.toId);
            if (!from || !to) continue;

            const key = `${edge.fromId}->${edge.toId}`;
            activeKeys.add(key);

            const { x1, y1, x2, y2 } = this._computeLineCoords(from, to);

            let line = this.lineEls.get(key);
            if (!line) {
                line = document.createElementNS(SVG_NS, 'line');
                line.setAttribute('class', 'note-link-line');
                line.setAttribute('marker-end', 'url(#note-link-arrow)');
                this.svg.appendChild(line);
                this.lineEls.set(key, line);
            }

            line.setAttribute('x1', x1);
            line.setAttribute('y1', y1);
            line.setAttribute('x2', x2);
            line.setAttribute('y2', y2);
        }

        for (const [key, lineEl] of this.lineEls) {
            if (!activeKeys.has(key)) {
                lineEl.remove();
                this.lineEls.delete(key);
            }
        }
    }

    /** İki not dikdörtgeni arasında, merkezden merkeze çizilip her iki dikdörtgenin kenarına kırpılan çizgi uçlarını hesaplar. */
    _computeLineCoords(from, to) {
        const fromCenter = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
        const toCenter = { x: to.x + to.width / 2, y: to.y + to.height / 2 };

        const p1 = this._clipToRectBoundary(fromCenter, toCenter, from);
        const p2 = this._clipToRectBoundary(toCenter, fromCenter, to);

        return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    }

    /** rect'in merkezinden "towards" yönüne giden ışının rect kenarıyla kesişim noktası. */
    _clipToRectBoundary(_fromPoint, towards, rect) {
        const cx = rect.x + rect.width / 2;
        const cy = rect.y + rect.height / 2;
        const dx = towards.x - cx;
        const dy = towards.y - cy;

        if (dx === 0 && dy === 0) return { x: cx, y: cy };

        const halfW = rect.width / 2;
        const halfH = rect.height / 2;
        const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
        const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
        const scale = Math.min(scaleX, scaleY);

        return { x: cx + dx * scale, y: cy + dy * scale };
    }

    clear() {
        this.edges = [];
        this.lineEls.forEach((elm) => elm.remove());
        this.lineEls.clear();
    }
}
