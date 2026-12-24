// Messages that pop up over everything. SillyTavern's own ones live inside the page body and stay
// behind our windows, so a player with an open window never sees them.

const SIGNS = {
    success: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    warning: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2h.01"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.3h.01"/>',
};

/**
 * `theme(node)` paints a message in the colors of our windows.
 * The result: show({ kind, title, lines, actions: [{ label, run }], key, seconds }).
 * A success goes away by itself, a trouble stays until it is closed: it has to be read.
 */
export function createToasts({ theme = () => {}, doc = document } = {}) {
    let stack = null;
    const make = (tag, className, text, parent) => { const node = doc.createElement(tag); node.className = className; if (text) node.textContent = text; parent?.append(node); return node; };
    function show({ kind = 'success', title, lines = [], actions = [], key = '', seconds = 7 }) {
        if (!stack?.isConnected) { stack = make('div', 'spi-toasts'); doc.documentElement.append(stack); }
        if (key) for (const old of [...stack.children]) if (old.dataset.key === key) old.remove();
        const box = make('section', 'spi-toast is-' + kind); box.dataset.key = key;
        box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
        theme(box);
        const sign = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) sign.setAttribute(name, value);
        sign.innerHTML = SIGNS[kind] || SIGNS.success;
        make('span', 'spi-toast-sign', '', box).append(sign);
        const copy = make('div', 'spi-toast-copy', '', box);
        make('strong', '', title, copy);
        for (const line of lines.filter(Boolean)) make('p', '', line, copy);
        let timer = null, before = null;
        box.addEventListener('focusin', event => { if (event.relatedTarget && !stack.contains(event.relatedTarget)) before = event.relatedTarget; });
        // The keyboard goes back to where it was, not to the beginning of the page.
        const close = () => { clearTimeout(timer); const inside = box.contains(doc.activeElement); box.remove(); if (inside && before?.isConnected) before.focus({ preventScroll: true }); };
        if (actions.length) {
            const row = make('div', 'spi-toast-actions', '', copy);
            for (const { label, run } of actions) { const node = make('button', '', label, row); node.type = 'button'; node.addEventListener('click', () => { close(); run(); }); }
        }
        const cross = make('button', 'spi-toast-close', '×', box); cross.type = 'button'; cross.title = 'Закрыть'; cross.setAttribute('aria-label', 'Закрыть сообщение'); cross.addEventListener('click', close);
        // Whoever reads or aims at the button is not hurried.
        const wait = () => { clearTimeout(timer); if (kind === 'success') timer = setTimeout(close, seconds * 1000); };
        for (const type of ['pointerenter', 'focusin']) box.addEventListener(type, () => clearTimeout(timer));
        for (const type of ['pointerleave', 'focusout']) box.addEventListener(type, wait);
        stack.append(box); wait();
        return close;
    }
    return { show };
}
