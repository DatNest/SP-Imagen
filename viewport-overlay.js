// The single viewport coordinate system for all SP Imagen dialogs.
// SillyTavern themes may transform the body, so overlays are mounted
// directly under the document root rather than inside the page layout.
export function getVisibleViewport(win = window) {
    const visual = win.visualViewport;
    const width = visual?.width || win.innerWidth || win.document.documentElement.clientWidth;
    const height = visual?.height || win.innerHeight || win.document.documentElement.clientHeight;
    return {
        top: visual?.offsetTop || 0,
        left: visual?.offsetLeft || 0,
        width: Math.max(1, width),
        height: Math.max(1, height),
    };
}

function shieldTaps(doc, win) {
    if (!win.matchMedia?.('(pointer:coarse)')?.matches || typeof doc.createElement !== 'function') return;
    const shield = doc.createElement('div');
    shield.setAttribute('aria-hidden', 'true');
    shield.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;z-index:2147483647;background:transparent';
    (doc.documentElement || doc.body).appendChild(shield);
    win.setTimeout(() => shield.remove(), 350);
}

export function mountViewportOverlay(overlay, win = window) {
    const doc = win.document;
    // Asked before the page changes: afterwards the answer costs a new layout of the whole chat.
    let bounds = getVisibleViewport(win);
    (doc.documentElement || doc.body).appendChild(overlay);
    const visual = win.visualViewport;
    let disposed = false;
    let frame = null;
    let previousBounds = '';

    const fit = () => {
        if (disposed || !overlay.isConnected) return;
        const { top, left, width, height } = bounds || getVisibleViewport(win);
        bounds = null;
        const next = `${top},${left},${width},${height}`;
        if (next === previousBounds) return;
        previousBounds = next;
        // Explicit bounds prevent 100dvh and a different-sized visual
        // viewport (browser bars, keyboard, pinch zoom) from diverging.
        for (const [property, value] of Object.entries({
            top: `${top}px`, left: `${left}px`,
            right: 'auto', bottom: 'auto',
            width: `${width}px`, height: `${height}px`,
        })) overlay.style.setProperty(property, value, 'important');
        // The keyboard is up or the phone lies on its side: what is not needed for typing may give way.
        overlay.toggleAttribute?.('data-short', height < 460);
    };
    const queueFit = () => {
        if (disposed || frame !== null) return;
        frame = win.requestAnimationFrame
            ? win.requestAnimationFrame(() => { frame = null; fit(); })
            : null;
        if (!win.requestAnimationFrame) fit();
    };
    fit();
    win.addEventListener('resize', queueFit);
    visual?.addEventListener('resize', queueFit);
    visual?.addEventListener('scroll', queueFit);
    return () => {
        if (disposed) return;
        disposed = true;
        // After the window itself is taken out: a shield put in while it is still there makes the browser restyle the whole chat.
        queueMicrotask(() => { shieldTaps(doc, win); });
        if (frame !== null) win.cancelAnimationFrame?.(frame);
        win.removeEventListener('resize', queueFit);
        visual?.removeEventListener('resize', queueFit);
        visual?.removeEventListener('scroll', queueFit);
    };
}
