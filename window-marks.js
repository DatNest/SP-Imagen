// Which windows of SP Imagen are on the screen, written as an attribute of the page: <html data-spi-windows="folded waiting">.
// A style rule that starts with :root:has(…) or body:has(…) asks the same, but the browser then goes through the whole chat
// again for every new message (241 posts: ten thousand elements instead of a hundred and fifty). Do not bring such rules back.

const REVIEW = 'sp-imagen-review-overlay', PANEL = 'sp-imagen-review-panel';
const isWindow = node => node.id === REVIEW || Boolean(node.classList?.contains('spi-overlay'));
const panelOf = node => [...node.children].find(child => child.id === PANEL);

/** open: a window is unfolded; folded: a window is folded; waiting: the preparation waits for the player; asking: it asks about the draft. */
export function windowMarks(nodes) {
    const marks = new Set();
    for (const node of nodes) {
        if (node.id === REVIEW) {
            const folded = node.dataset.minimized === 'true', panel = panelOf(node);
            marks.add(folded ? 'folded' : 'open');
            if (!folded && ['prompt', 'review'].includes(panel?.dataset.dialog)) marks.add('waiting');
            if (panel && [...panel.children].some(child => child.classList.contains('ness-save-confirm'))) marks.add('asking');
        } else marks.add(node.classList.contains('spi-collapsed') ? 'folded' : 'open');
    }
    return ['open', 'folded', 'waiting', 'asking'].filter(mark => marks.has(mark)).join(' ');
}

const watched = new WeakSet();
/** Windows lie directly in the page or in its body, so the chat inside is never looked through. */
export function watchWindows(doc = document) {
    const root = doc.documentElement, Observer = doc.defaultView?.MutationObserver;
    if (!root || !doc.body || !Observer || watched.has(doc)) return () => {};
    watched.add(doc);
    const known = new WeakSet();
    const look = () => {
        const windows = [...root.children, ...doc.body.children].filter(isWindow);
        for (const node of windows) {
            if (!known.has(node)) { known.add(node); seen.observe(node, { attributes: true, attributeFilter: ['class', 'data-minimized'], childList: true }); }
            const panel = panelOf(node);
            if (panel && !known.has(panel)) { known.add(panel); seen.observe(panel, { attributes: true, attributeFilter: ['data-dialog'], childList: true }); }
        }
        const marks = windowMarks(windows);
        if ((root.getAttribute('data-spi-windows') || '') === marks) return;
        if (marks) root.setAttribute('data-spi-windows', marks); else root.removeAttribute('data-spi-windows');
    };
    const seen = new Observer(look);
    seen.observe(root, { childList: true });
    seen.observe(doc.body, { childList: true });
    look();
    return () => { seen.disconnect(); watched.delete(doc); root.removeAttribute('data-spi-windows'); };
}
