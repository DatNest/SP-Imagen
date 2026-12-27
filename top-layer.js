// A small window over a window of SP Imagen: a menu, a question, the cabinets.
//
// `showModal` makes everything under it inert, and the browser restyles the whole chat for that, once when the menu
// opens and once when it closes. A popover stands in the same top layer for nothing. What `dialog` did for free
// is done here by hand: the first button gets the focus, the keyboard stays inside, Escape closes only this window.

const REACHABLE = 'button,input,textarea,select,a[href],[tabindex]:not([tabindex="-1"])';
const open = []; // the last one is on top

/** `box` is a <dialog>. As usual it says "close" when it goes away, and `box.close()` closes it. */
export function showOnTop(box) {
    if (typeof box.showPopover !== 'function') { showModal(box); return; }
    const host = box.parentElement, reachable = () => [...box.querySelectorAll(REACHABLE)].filter(node => !node.disabled && node.getClientRects().length);
    const top = () => open.at(-1) === box;
    let over = false;
    const finish = () => {
        if (over) return;
        over = true;
        open.splice(open.indexOf(box), 1);
        window.removeEventListener('keydown', keys, true); document.removeEventListener('focusin', stay, true);
    };
    const gone = () => { if (over) return; finish(); box.dispatchEvent(new Event('close')); };
    // On the window, before anybody else: the window under the menu closes itself by Escape and turns Tab round by its own buttons.
    const keys = event => {
        if (!box.isConnected) { finish(); return; } // it went away together with its window
        if (!top() || event.isComposing) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); box.close(); return; }
        if (event.key !== 'Tab') return;
        event.stopImmediatePropagation();
        const all = reachable(), at = all.indexOf(document.activeElement), to = at + (event.shiftKey ? -1 : 1);
        if (at >= 0 && all[to]) return;
        event.preventDefault(); all.at(event.shiftKey ? -1 : 0)?.focus();
    };
    // The window under the menu may be drawn again meanwhile and take the focus.
    const stay = event => {
        if (!box.isConnected) { finish(); return; }
        if (top() && !box.contains(event.target) && host?.contains(event.target)) reachable()[0]?.focus({ preventScroll: true });
    };
    // "auto", not "manual": the "back" of a phone closes it too.
    box.popover = 'auto'; box.setAttribute('aria-modal', 'true');
    box.close = () => { if (over) return; finish(); if (box.isConnected) box.hidePopover(); box.dispatchEvent(new Event('close')); };
    box.addEventListener('toggle', event => { if (event.newState === 'closed') gone(); });
    box.showPopover();
    open.push(box);
    window.addEventListener('keydown', keys, true); document.addEventListener('focusin', stay, true);
    reachable()[0]?.focus({ preventScroll: true });
}
/** Firefox before 2024 and iPhones before iOS 17 have no popovers: slower there, but the same for the player. */
function showModal(box) {
    const escape = event => {
        if (!box.isConnected) { globalThis.removeEventListener?.('keydown', escape, true); return; }
        if (event.key !== 'Escape' || event.isComposing) return;
        event.preventDefault(); event.stopImmediatePropagation(); box.close();
    };
    globalThis.addEventListener?.('keydown', escape, true);
    box.addEventListener('close', () => globalThis.removeEventListener?.('keydown', escape, true));
    box.showModal();
}
