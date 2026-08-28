/**
 * dom.js
 * Küçük DOM yardımcı fonksiyonları.
 * Not: XSS'e karşı, kullanıcı verisi asla innerHTML ile basılmaz;
 * bunun yerine textContent kullanılır ya da escapeHtml() ile kaçırılır.
 */

/**
 * Kısa element oluşturma yardımcı fonksiyonu.
 * @param {string} tag
 * @param {object} [attrs]
 * @param {(Node|string)[]} [children]
 */
export function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);

    for (const [key, value] of Object.entries(attrs || {})) {
        if (key === 'class') {
            node.className = value;
        } else if (key === 'dataset') {
            Object.entries(value).forEach(([dk, dv]) => (node.dataset[dk] = dv));
        } else if (key.startsWith('on') && typeof value === 'function') {
            node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (value !== undefined && value !== null && value !== false) {
            node.setAttribute(key, value === true ? '' : value);
        }
    }

    (children || []).forEach((child) => {
        if (child === null || child === undefined) return;
        if (typeof child === 'string') {
            node.appendChild(document.createTextNode(child));
        } else {
            node.appendChild(child);
        }
    });

    return node;
}

/** HTML özel karakterlerini escape eder (gösterim amaçlı, dikkatli kullanım için). */
export function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str ?? '';
    return div.innerHTML;
}

/** Basit debounce yardımcı fonksiyonu. */
export function debounce(fn, delay = 600) {
    let timer = null;
    const debounced = (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
    debounced.cancel = () => clearTimeout(timer);
    debounced.flush = (...args) => {
        clearTimeout(timer);
        fn(...args);
    };
    return debounced;
}

/** ISO tarihini basit "x dk önce" gibi formata çevirmek yerine kısa gösterim. */
export function shortDate(iso) {
    if (!iso) return '';
    try {
        const date = new Date(iso);
        return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
    } catch {
        return '';
    }
}

/** Basit unique id (frontend geçici kullanımlar için; sunucu id'leri PHP'de üretilir). */
export function tempId(prefix = 'tmp') {
    return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

/** Değeri min/max aralığına sıkıştırır. */
export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
