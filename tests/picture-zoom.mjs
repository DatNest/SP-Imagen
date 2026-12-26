import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIT, farthest, mountPictureZoom, pinch, sayScale, settle, wheelScale, zoomAt } from '../picture-zoom.js';

const room = { width: 300, height: 450, left: 180, top: 400, screenWidth: 360, screenHeight: 800 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' is not ' + b);

test('the point under the fingers stays where it was', () => {
    const point = { x: 40, y: -90 }, first = zoomAt(FIT, 2, point), then = zoomAt(first, 5, point);
    for (const state of [first, then]) {
        // Which place of the picture is under the point: the same one at any scale.
        near((point.x - state.x) / state.scale, 40); near((point.y - state.y) / state.scale, -90);
    }
    const back = zoomAt(then, 1, point);
    near(back.x, 0); near(back.y, 0);
});

test('two fingers apart bring the picture closer, together take it back', () => {
    const wide = pinch(FIT, [{ x: -50, y: 0 }, { x: 50, y: 0 }], [{ x: -100, y: 0 }, { x: 100, y: 0 }], 6);
    assert.equal(wide.scale, 2); near(wide.x, 0);
    const back = pinch(wide, [{ x: -100, y: 0 }, { x: 100, y: 0 }], [{ x: -50, y: 0 }, { x: 50, y: 0 }], 6);
    assert.equal(back.scale, 1);
    // Both fingers moved aside: the picture goes with them.
    near(pinch(FIT, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 30, y: 20 }, { x: 130, y: 20 }], 6).x, 30);
    // Past the ends: a little smaller than the screen, never beyond the limit. Two fingers in one point do not divide by zero.
    assert.equal(pinch(FIT, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 0, y: 0 }, { x: 1, y: 0 }], 6).scale, .7);
    assert.equal(pinch(FIT, [{ x: 0, y: 0 }, { x: 0, y: 0 }], [{ x: 0, y: 0 }, { x: 500, y: 0 }], 6).scale, 6);
});

test('the picture cannot be lost off the screen', () => {
    assert.deepEqual(settle({ scale: .7, x: 90, y: 90 }, room), { scale: 1, x: 0, y: 0 });
    for (const pull of [-9999, 9999]) {
        const state = settle({ scale: 3, x: pull, y: pull }, room), left = room.left + state.x - 450, top = room.top + state.y - 675;
        assert.ok(left <= 52 && left + 900 >= 360 - 52, 'sideways: ' + left);
        assert.ok(top <= 52 && top + 1350 >= 800 - 52, 'up and down: ' + top);
    }
    // Higher than the screen is not needed yet: the picture lies still along that side.
    assert.equal(settle({ scale: 1.5, x: 0, y: 300 }, room).y, 0);
    // A picture that lies above the middle (the caption is below it) is moved down as soon as its top would be cut.
    assert.equal(settle({ scale: 1.7, x: 0, y: 0 }, { ...room, top: 370 }).y, 12.5);
});

test('the wheel and the limit', () => {
    assert.ok(wheelScale(1, { deltaY: -120, deltaMode: 0 }, 6) > 1.1);
    assert.equal(wheelScale(1.05, { deltaY: 9000, deltaMode: 0 }, 6), 1);
    assert.ok(wheelScale(1, { deltaY: -3, deltaMode: 1 }, 6) > 1.1, 'Firefox counts in lines');
    assert.equal(wheelScale(6, { deltaY: -100, deltaMode: 0 }, 6), 6);
    assert.equal(farthest(300, 300), 4); assert.equal(farthest(1200, 300), 8); assert.equal(farthest(90000, 300), 12); assert.equal(farthest(0, 0), 4);
    assert.equal(sayScale(1), '1×'); assert.equal(sayScale(2.46), '2,5×');
});

// A page small enough to press on: the picture is 300 by 450 in the middle of a 360 by 800 screen.
function page() {
    const target = extra => {
        const heard = [];
        return { heard, addEventListener: (name, run) => heard.push([name, run]), removeEventListener: (name, run) => heard.splice(heard.findIndex(item => item[0] === name && item[1] === run), 1), ...extra };
    };
    const attributes = new Set(), style = new Map(), said = [];
    const node = target({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 800 }), toggleAttribute: (name, on) => on ? attributes.add(name) : attributes.delete(name), removeAttribute: name => attributes.delete(name), setPointerCapture() {} });
    const stage = { getBoundingClientRect: () => ({ left: 30, top: 175, width: 300, height: 450 }) };
    const image = target({ naturalWidth: 900, offsetWidth: 300, offsetHeight: 450, style: { setProperty: (key, value) => style.set(key, value), removeProperty: key => style.delete(key) } });
    const host = target({ setTimeout: () => 1, clearTimeout() {} });
    const zoom = mountPictureZoom({ node, stage, image, host, onChange: scale => said.push(scale) });
    const send = (name, x = 180, y = 400, more = {}) => {
        const event = { type: name, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0, detail: 1, timeStamp: 0, on: image, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; }, ...more };
        event.composedPath = () => [event.on, node];
        for (const [heard, run] of [...node.heard]) if (heard === name) run(event);
        return event;
    };
    return { node, image, host, zoom, send, attributes, style, said };
}
const tap = (it, x, y, timeStamp) => { it.send('pointerdown', x, y, { timeStamp }); it.send('pointerup', x, y, { timeStamp: timeStamp + 40 }); return it.send('click', x, y); };

test('a double tap brings closer and back, a single one does nothing', () => {
    const it = page();
    assert.equal(tap(it, 180, 400, 0).stopped, false); assert.equal(it.zoom.scale, 1);
    tap(it, 184, 402, 180); assert.equal(it.zoom.scale, 2.5); assert.ok(it.attributes.has('data-zoomed'));
    tap(it, 180, 400, 2000); tap(it, 180, 400, 2150); assert.equal(it.zoom.scale, 1);
    assert.equal(it.style.has('transform'), false, 'a plain picture again'); assert.equal(it.attributes.has('data-zoomed'), false);
    tap(it, 180, 400, 5000); tap(it, 180, 400, 5900); assert.equal(it.zoom.scale, 1, 'two slow taps are not a double one');
});

test('a pinch, then one finger pulls, and the end of it is not a press', () => {
    const it = page();
    it.send('pointerdown', 130, 400); it.send('pointerdown', 230, 400, { pointerId: 2 });
    it.send('pointermove', 80, 400); it.send('pointermove', 280, 400, { pointerId: 2 });
    assert.equal(it.zoom.scale, 2);
    it.send('pointerup', 280, 400, { pointerId: 2 });
    const before = it.style.get('transform'); it.send('pointermove', 100, 460); assert.notEqual(it.style.get('transform'), before);
    it.send('pointerup', 100, 460);
    const click = it.send('click', 100, 460); assert.equal(click.stopped, true, 'the viewer stays open');
    // Together again, past the smallest size: it springs back to the whole picture.
    it.send('pointerdown', 80, 400); it.send('pointerdown', 280, 400, { pointerId: 2 }); it.send('pointermove', 175, 400); it.send('pointermove', 185, 400, { pointerId: 2 });
    assert.ok(it.zoom.scale < 1); it.send('pointerup', 175, 400); assert.equal(it.zoom.scale, 1);
    it.send('pointercancel', 185, 400, { pointerId: 2 }); assert.equal(it.zoom.scale, 1);
});

test('mouse: a click on the picture, the wheel; a drag is not a click', () => {
    const it = page(), mouse = { pointerType: 'mouse' };
    const press = (x, y, more = {}) => { it.send('pointerdown', x, y, mouse); it.send('pointerup', x, y, mouse); return it.send('click', x, y, { ...mouse, ...more }); };
    press(180, 400); assert.equal(it.zoom.scale, 2.5);
    press(180, 400, { detail: 2 }); assert.equal(it.zoom.scale, 2.5, 'the second half of a double click');
    it.send('pointerdown', 180, 400, mouse); it.send('pointermove', 120, 380, mouse); it.send('pointerup', 120, 380, mouse); it.send('click', 120, 380, mouse);
    assert.equal(it.zoom.scale, 2.5, 'pulled, not pressed');
    press(180, 400); assert.equal(it.zoom.scale, 1);
    const wheel = it.send('wheel', 200, 300, { deltaY: -200, deltaMode: 0 }); assert.ok(it.zoom.scale > 1.2); assert.equal(wheel.prevented, true, 'the page below does not scroll');
    // The right button and the buttons of the viewer do not start anything.
    it.zoom.reset(); it.send('pointerdown', 180, 400, { ...mouse, button: 2 }); it.send('pointermove', 100, 400, mouse); assert.equal(it.zoom.scale, 1);
    press(180, 400, { on: { tagName: 'BUTTON' } }); assert.equal(it.zoom.scale, 1);
});

test('mouse: a button let go outside of the window leaves nothing behind', () => {
    const it = page(), mouse = { pointerType: 'mouse', buttons: 1 };
    const press = () => { it.send('pointerdown', 180, 400, mouse); it.send('pointerup', 180, 400, mouse); return it.send('click', 180, 400, mouse); };
    it.send('pointerdown', 180, 400, mouse); it.send('pointermove', 5, 400, mouse); // and no pointerup
    press(); assert.equal(it.zoom.scale, 2.5, 'the next click works at once');
    it.send('pointerdown', 180, 400, mouse); it.send('pointermove', 5, 400, mouse); const at = it.style.get('transform');
    it.send('pointermove', 300, 400, { ...mouse, buttons: 0 }); assert.equal(it.style.get('transform'), at, 'the picture does not follow a free mouse');
});

test('keyboard: plus, minus, zero, and arrows move an enlarged picture only', () => {
    const it = page(), key = (name, more) => it.send('keydown', 0, 0, { key: name, ...more });
    assert.equal(key('ArrowRight').stopped, false, 'at rest the arrows belong to the other pictures');
    key('+'); key('='); assert.equal(it.zoom.scale, 2.25); assert.equal(key('ArrowRight').stopped, true);
    assert.equal(key('+', { ctrlKey: true }).prevented, false, 'zoom of the browser itself');
    key('-'); assert.equal(it.zoom.scale, 1.5); key('0'); assert.equal(it.zoom.scale, 1);
});

test('a lost file is not enlarged, and nothing is left behind', () => {
    const it = page(); it.image.naturalWidth = 0;
    it.zoom.closer(); it.send('wheel', 0, 0, { deltaY: -200 }); it.send('pointerdown'); it.send('pointerup'); assert.equal(it.zoom.scale, 1);
    it.zoom.destroy(); for (const target of [it.node, it.image, it.host]) assert.equal(target.heard.length, 0);
});

test('every picture of the wardrobe leads to the big view, and a card keeps its own tap', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    const window = read('wardrobe-window.js'), show = read('wardrobe-show.js');
    for (const key of ['zoom-worn', 'zoom-edit', "key: 'card-zoom'"]) assert.ok(window.includes(key), key);
    for (const key of ["key: 'bag-zoom'", 'pick-zoom-', 'col-zoom', 'draw-zoom']) assert.ok(show.includes(key), key);
    assert.ok(window.includes("hang.addEventListener('click', () => who && toggleOutfit(who, outfit));"), 'a tap on a hanger dresses');
    // The button that draws stands with the picture, above the settings.
    assert.ok(show.indexOf("key: 'draw-go'") > 0 && show.indexOf("key: 'draw-go'") < show.lastIndexOf('mannequinOptions(el('));
});
