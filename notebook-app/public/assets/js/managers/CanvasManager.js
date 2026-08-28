import { clamp, debounce } from '../utils/dom.js';

/**
 * CanvasManager
 * Sonsuz canvas hissi veren pan/zoom sistemini yönetir.
 * Notlar bu sınıfın kontrol ettiği "world" (dünya) koordinat sisteminde konumlanır;
 * ekran koordinatları ile world koordinatları arasında dönüşüm sağlar.
 */
export class CanvasManager {
    static MIN_ZOOM = 0.25;
    static MAX_ZOOM = 2;

    /**
     * @param {HTMLElement} viewportEl - dışarıdaki, overflow:hidden olan sabit alan
     * @param {HTMLElement} worldEl - transform uygulanan iç katman (notlar burada)
     * @param {HTMLElement} gridEl - arkaplan grid katmanı
     */
    constructor(viewportEl, worldEl, gridEl) {
        this.viewportEl = viewportEl;
        this.worldEl = worldEl;
        this.gridEl = gridEl;

        this.x = 0; // world offset (px)
        this.y = 0;
        this.zoom = 1;

        this.isPanning = false;
        this.panStart = { x: 0, y: 0 };
        this.originStart = { x: 0, y: 0 };

        // Pinch zoom takibi (touch)
        this.activePointers = new Map();
        this.pinchStartDistance = null;
        this.pinchStartZoom = 1;

        this.onChange = null; // dışarıdan set edilebilir callback (debounce'lu persist için)
        this._emitChange = debounce(() => this.onChange && this.onChange(this.getState()), 400);

        this._bindEvents();
        this.applyTransform();
    }

    // ---------------- Public API ----------------

    getState() {
        return { x: this.x, y: this.y, zoom: this.zoom };
    }

    setState({ x = 0, y = 0, zoom = 1 } = {}) {
        this.x = x;
        this.y = y;
        this.zoom = clamp(zoom, CanvasManager.MIN_ZOOM, CanvasManager.MAX_ZOOM);
        this.applyTransform();
    }

    reset() {
        this.setState({ x: 0, y: 0, zoom: 1 });
        this._emitChange();
    }

    zoomIn() {
        this._zoomAtCenter(this.zoom * 1.2);
    }

    zoomOut() {
        this._zoomAtCenter(this.zoom / 1.2);
    }

    /** Ekran koordinatını (clientX/Y) world koordinatına çevirir. */
    screenToWorld(clientX, clientY) {
        const rect = this.viewportEl.getBoundingClientRect();
        const relX = clientX - rect.left;
        const relY = clientY - rect.top;
        return {
            x: (relX - this.x) / this.zoom,
            y: (relY - this.y) / this.zoom,
        };
    }

    /** Görünür alanın ortasına denk gelen world koordinatını döner (yeni not yerleşimi için). */
    viewportCenterWorld() {
        const rect = this.viewportEl.getBoundingClientRect();
        return this.screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    // ---------------- Internal ----------------

    applyTransform() {
        this.worldEl.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.zoom})`;

        // Grid'i zoom'a göre ölçekle, pan'e göre kaydır.
        const gridSize = 28 * this.zoom;
        this.gridEl.style.backgroundSize = `${gridSize}px ${gridSize}px`;
        this.gridEl.style.backgroundPosition = `${this.x}px ${this.y}px`;

        const zoomLabel = document.getElementById('zoom-label');
        if (zoomLabel) {
            zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
        }
    }

    _zoomAtCenter(newZoom) {
        const rect = this.viewportEl.getBoundingClientRect();
        this._zoomAtPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, newZoom);
    }

    _zoomAtPoint(clientX, clientY, newZoom) {
        newZoom = clamp(newZoom, CanvasManager.MIN_ZOOM, CanvasManager.MAX_ZOOM);
        const rect = this.viewportEl.getBoundingClientRect();
        const relX = clientX - rect.left;
        const relY = clientY - rect.top;

        // Zoom noktasının world koordinatı zoom sonrası da aynı ekran noktasında kalsın.
        const worldX = (relX - this.x) / this.zoom;
        const worldY = (relY - this.y) / this.zoom;

        this.zoom = newZoom;
        this.x = relX - worldX * this.zoom;
        this.y = relY - worldY * this.zoom;

        this.applyTransform();
        this._emitChange();
    }

    _bindEvents() {
        // ---- Mouse pan (sadece boş canvas alanına basılırsa) ----
        this.viewportEl.addEventListener('mousedown', (e) => {
            if (e.target !== this.viewportEl && e.target !== this.worldEl && e.target !== this.gridEl) {
                return; // bir note'a tıklanmışsa pan başlatma
            }
            if (e.button !== 0) return;

            this.isPanning = true;
            this.panStart = { x: e.clientX, y: e.clientY };
            this.originStart = { x: this.x, y: this.y };
            this.viewportEl.classList.add('is-panning');
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isPanning) return;
            const dx = e.clientX - this.panStart.x;
            const dy = e.clientY - this.panStart.y;
            this.x = this.originStart.x + dx;
            this.y = this.originStart.y + dy;
            this.applyTransform();
        });

        window.addEventListener('mouseup', () => {
            if (this.isPanning) {
                this.isPanning = false;
                this.viewportEl.classList.remove('is-panning');
                this._emitChange();
            }
        });

        // ---- Wheel zoom ----
        this.viewportEl.addEventListener(
            'wheel',
            (e) => {
                e.preventDefault();
                const delta = -e.deltaY;
                const factor = delta > 0 ? 1.08 : 1 / 1.08;
                this._zoomAtPoint(e.clientX, e.clientY, this.zoom * factor);
            },
            { passive: false }
        );

        // ---- Touch pan + pinch zoom ----
        this.viewportEl.addEventListener('touchstart', (e) => this._handleTouchStart(e), { passive: false });
        this.viewportEl.addEventListener('touchmove', (e) => this._handleTouchMove(e), { passive: false });
        this.viewportEl.addEventListener('touchend', (e) => this._handleTouchEnd(e));
        this.viewportEl.addEventListener('touchcancel', (e) => this._handleTouchEnd(e));
    }

    _handleTouchStart(e) {
        if (e.target !== this.viewportEl && e.target !== this.worldEl && e.target !== this.gridEl) {
            return;
        }

        for (const touch of e.changedTouches) {
            this.activePointers.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
        }

        if (this.activePointers.size === 1) {
            const [p] = this.activePointers.values();
            this.isPanning = true;
            this.panStart = { x: p.x, y: p.y };
            this.originStart = { x: this.x, y: this.y };
        } else if (this.activePointers.size === 2) {
            this.isPanning = false;
            const pts = [...this.activePointers.values()];
            this.pinchStartDistance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            this.pinchStartZoom = this.zoom;
        }
    }

    _handleTouchMove(e) {
        if (this.activePointers.size === 0) return;
        e.preventDefault();

        for (const touch of e.changedTouches) {
            if (this.activePointers.has(touch.identifier)) {
                this.activePointers.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
            }
        }

        if (this.activePointers.size === 1 && this.isPanning) {
            const [p] = this.activePointers.values();
            const dx = p.x - this.panStart.x;
            const dy = p.y - this.panStart.y;
            this.x = this.originStart.x + dx;
            this.y = this.originStart.y + dy;
            this.applyTransform();
        } else if (this.activePointers.size === 2 && this.pinchStartDistance) {
            const pts = [...this.activePointers.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const newZoom = this.pinchStartZoom * (dist / this.pinchStartDistance);
            this._zoomAtPoint(midX, midY, newZoom);
        }
    }

    _handleTouchEnd(e) {
        for (const touch of e.changedTouches) {
            this.activePointers.delete(touch.identifier);
        }
        if (this.activePointers.size === 0) {
            if (this.isPanning) this._emitChange();
            this.isPanning = false;
            this.pinchStartDistance = null;
        } else if (this.activePointers.size === 1) {
            const [p] = this.activePointers.values();
            this.isPanning = true;
            this.panStart = { x: p.x, y: p.y };
            this.originStart = { x: this.x, y: this.y };
            this.pinchStartDistance = null;
        }
    }
}
