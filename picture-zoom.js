// Bringing the big picture closer: two fingers, a double tap, the mouse wheel, a click, the keyboard and the buttons.
// The rules are plain functions, so that they can be checked without a page.

const TAP_TIME = 300, TAP_REACH = 36, STILL = 6, STEP = 1.5, CLOSER = 2.5, SLACK = 52;
export const FIT = Object.freeze({ scale: 1, x: 0, y: 0 });
const between = (value, low, high) => Math.max(low, Math.min(high, value));

/** How far the picture may be enlarged: a small file at least four times, a big one until its own dots are seen. */
export const farthest = (natural, shown) => between(natural > 0 && shown > 0 ? natural / shown * 2 : 0, 4, 12);

/** The same point of the picture stays under the fingers. `point` is counted from the middle of the picture as it lies at rest. */
export function zoomAt(state, scale, point) {
    const grown = scale / state.scale;
    return { scale, x: point.x - (point.x - state.x) * grown, y: point.y - (point.y - state.y) * grown };
}

/** Keeps the picture on the screen. `room`: size of the picture at rest, its middle on the screen, size of the screen.
 *  An enlarged picture may be pulled a little past its edge: its corners have to come out from under the buttons. */
export function settle(state, room) {
    if (state.scale <= 1) return { ...FIT };
    const along = (shift, size, middle, screen) => {
        const half = size * state.scale / 2, near = half - middle, far = screen - middle - half;
        return size * state.scale <= screen ? between(0, near, far) : between(shift, far - SLACK, near + SLACK);
    };
    return { scale: state.scale, x: along(state.x, room.width, room.left, room.screenWidth), y: along(state.y, room.height, room.top, room.screenHeight) };
}

/** Two fingers: `from` and `to` are pairs of points. A little past both ends is allowed, the picture springs back when it is let go. */
export function pinch(state, from, to, most) {
    const apart = ([a, b]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), middle = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const before = middle(from), now = middle(to), next = zoomAt(state, between(state.scale * apart(to) / apart(from), .7, most), before);
    return { scale: next.scale, x: next.x + now.x - before.x, y: next.y + now.y - before.y };
}

/** One turn of the wheel. A touchpad sends a pinch as a wheel with Ctrl and small numbers. */
export function wheelScale(scale, event, most) {
    const lines = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1;
    return between(scale * Math.exp(-between(event.deltaY * lines, -240, 240) * (event.ctrlKey ? .01 : .0016)), 1, most);
}

export const sayScale = scale => String(Math.round(scale * 10) / 10).replace('.', ',') + '×';

/** `node` takes the gestures and covers the screen, `stage` holds the picture at rest, `onChange(scale, most)` repaints the buttons. */
export function mountPictureZoom({ node, stage, image, host = window, onChange = () => {} }) {
    let state = { ...FIT }, moved = false, lastTap = null, lastKind = '', hold = null, easing = 0;
    const fingers = new Map();
    const ready = () => image.naturalWidth > 0 && image.offsetWidth > 0;
    const most = () => farthest(image.naturalWidth, image.offsetWidth);
    const room = () => {
        const box = stage.getBoundingClientRect(), screen = node.getBoundingClientRect();
        return { width: image.offsetWidth, height: image.offsetHeight, left: box.left + box.width / 2 - screen.left, top: box.top + box.height / 2 - screen.top, screenWidth: screen.width, screenHeight: screen.height };
    };
    const pointOf = event => { const box = stage.getBoundingClientRect(); return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }; };
    function draw(next, soft = false) {
        state = next;
        host.clearTimeout(easing);
        node.toggleAttribute('data-easing', soft);
        if (soft) easing = host.setTimeout(() => node.removeAttribute('data-easing'), 260);
        const rest = state.scale === 1 && !state.x && !state.y;
        // At rest there is no transform at all: a long press finds a plain picture.
        if (rest) image.style.removeProperty('transform'); else image.style.setProperty('transform', `translate(${state.x}px, ${state.y}px) scale(${state.scale})`, 'important');
        node.toggleAttribute('data-zoomed', state.scale > 1);
        onChange(state.scale, most());
    }
    const go = (scale, point = { x: 0, y: 0 }, soft = true) => { if (ready()) draw(settle(zoomAt(state, between(scale, 1, most()), point), room()), soft); };
    const toggle = point => go(state.scale > 1 ? 1 : Math.min(CLOSER, most()), point);
    const onButton = event => event.composedPath().some(item => item.tagName === 'BUTTON');
    const onPicture = event => event.composedPath().includes(image);

    // A finger was added or taken away: what follows is counted from here.
    const begin = () => { hold = { state, points: new Map([...fingers].map(([id, point]) => [id, point])) }; };
    function down(event) {
        if (onButton(event) || event.pointerType === 'mouse' && event.button !== 0) return;
        lastKind = event.pointerType;
        if (event.pointerType === 'mouse') fingers.clear(); // it may have been let go outside of the window
        if (!fingers.size) moved = false;
        if (fingers.size > 1) return; // a third finger changes nothing
        fingers.set(event.pointerId, pointOf(event));
        if (fingers.size === 2) { moved = true; lastTap = null; }
        begin();
    }
    function move(event) {
        if (!fingers.has(event.pointerId)) return;
        if (event.pointerType === 'mouse' && event.buttons === 0) { fingers.clear(); return; }
        const now = pointOf(event), start = hold.points.get(event.pointerId);
        fingers.set(event.pointerId, now);
        if (!moved && Math.hypot(now.x - start.x, now.y - start.y) < STILL) return;
        if (!moved) {
            moved = true;
            // Outside of the window the mouse must not lose the picture.
            if (event.pointerType === 'mouse' && hold.state.scale > 1) try { node.setPointerCapture(event.pointerId); } catch { /* already released */ }
        }
        if (!ready()) return;
        if (fingers.size === 2) draw(pinch(hold.state, [...hold.points.values()], [...fingers.values()], most()));
        else if (hold.state.scale > 1) draw(settle({ scale: hold.state.scale, x: hold.state.x + now.x - start.x, y: hold.state.y + now.y - start.y }, room()));
    }
    function up(event) {
        if (!fingers.delete(event.pointerId)) return;
        const back = settle(state, room());
        if (ready() && (back.scale !== state.scale || back.x !== state.x || back.y !== state.y)) draw(back, true);
        if (fingers.size) { begin(); return; }
        hold = null;
        if (moved || event.type === 'pointercancel' || event.pointerType === 'mouse' || !onPicture(event)) { lastTap = null; return; }
        const point = pointOf(event), twice = lastTap && event.timeStamp - lastTap.time < TAP_TIME && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < TAP_REACH;
        lastTap = twice ? null : { ...point, time: event.timeStamp };
        if (twice) toggle(point);
    }
    function click(event) {
        if (onButton(event)) return;
        // The end of a gesture is not a press: it must not close the viewer.
        if (moved) { event.stopPropagation(); event.preventDefault(); return; }
        if (lastKind === 'mouse' && onPicture(event) && event.detail < 2) toggle(pointOf(event));
    }
    function wheel(event) {
        event.preventDefault(); event.stopPropagation();
        if (ready()) go(wheelScale(state.scale, event, most()), pointOf(event), false);
    }
    function key(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const way = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
        if (event.key === '+' || event.key === '=') go(state.scale * STEP);
        else if (event.key === '-' || event.key === '_') go(state.scale / STEP);
        else if (event.key === '0') go(1);
        else if (way && state.scale > 1) draw(settle({ scale: state.scale, x: state.x + way[0] * 90, y: state.y + way[1] * 90 }, room()), true);
        else return;
        event.preventDefault(); event.stopImmediatePropagation();
    }
    const stop = event => event.preventDefault();
    const drag = event => { if (state.scale > 1) event.preventDefault(); };
    const fit = () => { fingers.clear(); if (ready()) draw(settle(state, room())); };
    const loaded = () => onChange(state.scale, most());
    const listeners = [[node, 'pointerdown', down], [node, 'pointermove', move], [node, 'pointerup', up], [node, 'pointercancel', up], [node, 'click', click, true], [node, 'wheel', wheel, { passive: false }],
        [node, 'keydown', key], [node, 'gesturestart', stop], [node, 'dragstart', drag], [image, 'load', loaded], [host, 'resize', fit]];
    for (const [target, name, run, options] of listeners) target.addEventListener(name, run, options);
    return {
        get scale() { return state.scale; },
        closer: () => go(state.scale * STEP),
        farther: () => go(state.scale / STEP),
        /** `soft`: false for another picture, there is nothing to glide from. */
        reset: (soft = true) => draw({ ...FIT }, soft),
        destroy: () => { host.clearTimeout(easing); for (const [target, name, run, options] of listeners) target.removeEventListener(name, run, options); },
    };
}
