// Tabs that turn under the finger: a quick stroke to the left opens the next one, to the right the one before.
// Only touch. A stroke that scrolls, selects or moves something else is left alone. The rest is kept from the browser:
// there a sideways stroke means "back", and the whole page would be gone.

const FAR = 56; // pixels of a stroke
const LONG = 800; // milliseconds: a slower movement is not a stroke
const STIR = 6; // a finger that goes up trembles a little sideways first: that is still scrolling
const EDGE = 24; // the phone's own "back" starts at the edge of the screen

const atEdge = (x, width) => x < EDGE || x > width - EDGE;
/** 1: the next tab, -1: the one before, 0: this was something else. */
export function strokeOf({ dx, dy, time, from, width }) {
    if (time > LONG || atEdge(from, width)) return 0;
    return Math.abs(dx) >= FAR && Math.abs(dx) > Math.abs(dy) * 1.7 ? dx < 0 ? 1 : -1 : 0;
}

/** What under the finger has a sideways movement of its own: a field, a strip that scrolls, or null. */
function holderOf(node, root) {
    const field = node?.closest?.('input,textarea,select,[contenteditable="true"]');
    if (field) return { field };
    for (let one = node; one && one !== root; one = one.parentElement) {
        if (one.scrollWidth - one.clientWidth > 8 && /auto|scroll/.test(getComputedStyle(one).overflowX)) return { strip: one };
    }
    return null;
}
/** Whether that movement goes on in this direction. At the end of a strip the browser would take the stroke for "back". */
function moves({ field, strip }, dx) {
    if (field) return field === document.activeElement || field.type === 'range';
    return dx > 0 ? strip.scrollLeft > 1 : strip.scrollLeft < strip.scrollWidth - strip.clientWidth - 1;
}

/** `root` listens, `inside`: a selector of the places where a stroke counts, `ready()`: whether it may turn now, `turn(1 | -1)`. */
export function swipeTabs(root, { inside, ready, turn }) {
    let start = null;
    const forget = () => { start = null; };
    root.addEventListener('touchstart', event => {
        const touch = event.touches[0];
        start = event.touches.length === 1 && event.target.closest?.(inside) && ready() && !atEdge(touch.clientX, innerWidth) && !(globalThis.visualViewport?.scale > 1.01)
            ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp, holder: holderOf(event.target, root) } : null;
    }, { passive: true });
    root.addEventListener('touchmove', event => {
        if (event.touches.length > 1) forget();
        if (!start || !event.cancelable) return;
        const touch = event.touches[0], dx = touch.clientX - start.x, dy = touch.clientY - start.y;
        if (Math.abs(dx) >= STIR && Math.abs(dx) > Math.abs(dy) && !(start.holder && moves(start.holder, dx))) event.preventDefault();
    }, { passive: false });
    root.addEventListener('touchcancel', forget, { passive: true });
    root.addEventListener('touchend', event => {
        const from = start, touch = event.changedTouches[0];
        forget();
        if (!from || from.holder || event.touches.length || !ready() || String(globalThis.getSelection?.() || '')) return;
        const way = strokeOf({ dx: touch.clientX - from.x, dy: touch.clientY - from.y, time: event.timeStamp - from.at, from: from.x, width: innerWidth });
        if (way) turn(way);
    }, { passive: true });
}
