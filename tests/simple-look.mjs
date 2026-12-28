// Fewer buttons: rare actions behind «⋯» with their names written out, the red bin, one window for every picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { makeGuideSteps } from '../onboarding.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

/** Just enough of a page for a menu: nodes, classes, keys, events that go up, and one focused node. */
class Node {
    constructor(tag) { Object.assign(this, { tag, children: [], parent: null, heard: {}, attributes: {}, dataset: {}, style: {}, className: '', own: '', isConnected: false }); }
    get classList() { return { add: name => { this.className += ' ' + name; }, toggle: (name, on) => { if (on) this.className += ' ' + name; } }; }
    get textContent() { return this.own + this.children.map(node => node.textContent).join(''); }
    set textContent(value) { this.own = value; }
    set innerHTML(value) {}
    append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
    get all() { return this.children.flatMap(node => [node, ...node.all]); }
    querySelectorAll(what) { return this.all.filter(node => what === 'button' ? node.tag === 'button' : node.dataset.key !== undefined); }
    closest(what) { return this.className.split(' ').includes(what.slice(1)) ? this : this.parent?.closest(what) || null; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, heard) { (this.heard[name] ||= []).push(heard); }
    send(type, more = {}) {
        const event = { type, target: this, stopped: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; }, ...more };
        for (let node = this; node && !event.stopped; node = node.parent) for (const heard of node.heard[type] || []) heard(event);
        return event;
    }
    focus() { page.activeElement = this; }
    getBoundingClientRect() { return { left: 0, right: 40, top: 0, bottom: 40, width: 40, height: 40 }; }
    showModal() { this.open = true; }
    close() { this.open = false; this.send('close'); }
    remove() { this.parent.children = this.parent.children.filter(node => node !== this); if (this.all.includes(page.activeElement)) page.activeElement = page.body; }
}
const page = { activeElement: null, body: new Node('body'), createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag) };
let clock = 1000;
Object.assign(globalThis, { document: page, innerWidth: 1000, innerHeight: 800, matchMedia: () => ({ matches: false }) });
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
const { askDelete, binButton, leafButton, openMenu } = await import('../wardrobe-menu.js');

function room() {
    const host = new Node('dialog'), anchor = new Node('button');
    host.className = 'spi-wardrobe'; host.append(anchor); anchor.isConnected = true; anchor.dataset.key = 'dots-a'; page.activeElement = page.body;
    const by = key => host.all.find(node => node.dataset.key === key);
    return { host, anchor, by };
}

test('A menu shows only what can be done, closes first and acts after', () => {
    const { host, anchor, by } = room(), done = [];
    const box = openMenu(anchor, '«Осень»', [false, { label: 'Изменить', note: 'Название', glyph: 'pencil', key: 'card-edit', run: () => done.push(host.children.includes(box) ? 'open' : 'closed') }, null, undefined]);
    assert.equal(box.querySelectorAll('button').length, 1); assert.equal(anchor.attributes['aria-expanded'], 'true');
    by('card-edit').send('click');
    assert.deepEqual(done, ['closed'], 'a window opened by the menu is not under it'); assert.equal(anchor.attributes['aria-expanded'], 'false'); assert.equal(page.activeElement, anchor);
});

test('Keys and strokes in the menu do not reach the window under it', () => {
    const { host, anchor, by } = room(), heard = [];
    for (const type of ['keydown', 'pointerdown', 'touchstart', 'paste', 'click']) host.addEventListener(type, () => heard.push(type));
    const box = openMenu(anchor, 'Новый образ', [{ label: 'С фото', glyph: 'camera', key: 'a', run() {} }, { label: 'Словами', glyph: 'words', key: 'b', run() {} }]);
    by('a').focus(); by('a').send('keydown', { key: 'ArrowDown' }); assert.equal(page.activeElement, by('b'));
    by('b').send('keydown', { key: 'ArrowDown' }); assert.equal(page.activeElement, by('a'), 'round and round');
    for (const type of ['pointerdown', 'touchstart', 'paste', 'click']) by('a').parent.send(type);
    assert.deepEqual(heard, []); assert.ok(host.children.includes(box));
    box.send('click'); assert.ok(!host.children.includes(box), 'a press beside the menu closes it');
});

test('The window was drawn again under the open menu: the focus goes to the new button with the same key', () => {
    const { host, anchor } = room(), box = openMenu(anchor, 'x', [{ label: 'y', glyph: 'pencil', run() {} }]);
    anchor.isConnected = false; host.children = host.children.filter(node => node !== anchor);
    const fresh = new Node('button'); fresh.dataset.key = 'dots-a'; host.append(fresh);
    box.close(); assert.equal(page.activeElement, fresh);
});

test('A phone turned round under the open menu: the menu stays on the screen, and listens no more when it is closed', () => {
    const { host, anchor } = room(), heard = new Set(), was = [globalThis.innerWidth, globalThis.innerHeight, anchor.getBoundingClientRect];
    globalThis.addEventListener = (name, run) => { if (name === 'resize') heard.add(run); }; globalThis.removeEventListener = (name, run) => heard.delete(run);
    try {
        anchor.getBoundingClientRect = () => ({ left: 900, right: 940, top: 700, bottom: 740, width: 40, height: 40 });
        const box = openMenu(anchor, 'x', [{ label: 'y', glyph: 'pencil', run() {} }]), list = box.children[0]; box.isConnected = true;
        Object.assign(list, { offsetWidth: 260, offsetHeight: 300 }); Object.assign(globalThis, { innerWidth: 390, innerHeight: 740 });
        for (const run of [...heard]) run();
        assert.ok(parseFloat(list.style.left) + 260 <= 380, list.style.left); assert.ok(parseFloat(list.style.top) + 300 <= 730, list.style.top);
        box.close(); assert.equal(heard.size, 0);
        openMenu(anchor, 'x', [{ label: 'y', glyph: 'pencil', run() {} }]); const lost = host.children.at(-1); lost.isConnected = false; for (const run of [...heard]) run(); assert.equal(heard.size, 0, 'gone with its window');
    } finally { delete globalThis.addEventListener; delete globalThis.removeEventListener; [globalThis.innerWidth, globalThis.innerHeight, anchor.getBoundingClientRect] = was; }
});

test('The red bin asks first, says that there is no way back, and habit deletes nothing', () => {
    const { host, by } = room(); let name = 'Осень', gone = 0;
    const row = new Node('div'); host.append(row);
    const bin = binButton(row, 'Удалить', 'bin-a', () => ({ title: 'Удалить «' + name + '»?', note: 'Пропадут вещи.', run: () => gone++ }));
    bin.isConnected = true; name = 'Зима'; bin.send('click');
    const box = host.children.at(-1);
    assert.match(box.textContent, /Удалить «Зима»\?/, 'the name of this moment'); assert.match(box.textContent, /Пропадут вещи\. Вернуть назад будет нельзя\./);
    assert.equal(box.attributes.role, 'alertdialog'); assert.equal(page.activeElement, by('ask-no'), 'Enter means no');
    by('ask-yes').send('click'); assert.equal(gone, 0, 'the second tap of a double one'); assert.ok(host.children.includes(box));
    by('ask-no').send('click'); assert.equal(gone, 0); assert.ok(!host.children.includes(box));
    bin.send('click'); clock += 400; by('ask-yes').send('click'); assert.equal(gone, 1); assert.ok(!by('ask-yes'));
    askDelete(bin, { title: 'Без пояснения?', run() {} }); assert.match(host.children.at(-1).textContent, /Без пояснения\?Вернуть назад будет нельзя\./);
});

test('One button leafs through the pictures and comes back to the first', () => {
    const { host } = room(), views = [['tryon', 'Мира', '1'], ['mannequin', 'Манекен', '2'], ['photo', 'Фото', '3']], seen = [];
    const leaf = now => leafButton(host, views, now, id => seen.push(id), 'leaf');
    leaf(views[0]).send('click'); leaf(views[2]).send('click'); assert.deepEqual(seen, ['mannequin', 'tryon']);
    assert.match(leaf(views[1]).textContent, /Манекен2 из 3/);
});

test('Whatever is gone for good is behind the bin and its question, and in no menu', () => {
    const files = ['wardrobe-window.js', 'wardrobe-show.js', 'vanity-window.js', 'wardrobe-kinds.js'].map(read);
    for (const key of ["'bin-' + outfit.id", "'gone-' + piece.id", "'bag-bin-' + item.id", "'look-remove'"]) assert.ok(files.some(text => text.split('\n').some(line => line.includes('binButton(') && line.includes(key))), key);
    for (const key of ["'delete'", "'col-delete'", "'kind-remove'", "'shelf-remove'"]) assert.ok(files.some(text => text.split('\n').some(line => /askDelete\(/.test(line) && line.includes('key: ' + key))), key);
    for (const text of files) assert.doesNotMatch(text, /\{ label: 'Удалить/, 'not twice');
    // A thing goes from the outfit, a thing of the table from its card there.
    assert.match(files[0], /if \(piece\.look\) return \{ title, tip, note: [^\n]+vanity\.lose\(piece\.look, piece\.id\)/);
    const lose = files[2].slice(files[2].indexOf('async function lose('), files[2].indexOf('async function remove('));
    assert.match(lose, /look\.pieces\.length < 2\) \{ await remove\(id\); return; \}/); assert.match(lose, /keepThings\(closet\(\), \[gone\]/, 'the bag keeps it');
});

test('The price of a drawing is seen before the press, not after it', () => {
    const show = read('wardrobe-show.js'), draw = show.slice(show.indexOf('function openDraw('), show.indexOf('openDraw, openCollection'));
    // The picture, the choices beside it, the buttons under them: nothing stands on its own.
    for (const part of ['pic', 'set', 'acts', 'more']) assert.ok(draw.includes("'spw-draw-" + part + "'"), part);
    assert.match(draw, /acts = el\('div', 'spw-draw-acts'[^\n]*pickBox = /, 'the buttons are above the long list of things');
    assert.match(draw, /control\(go, on \? 'Вернуть фото на вешалку'/);
    assert.match(draw, /key: 'draw-go'/); assert.match(draw, /'1 картинка', paintIt/);
    assert.match(draw, /paintIt\.disabled = true; void \(onHero \? kit\.tryOn\(who, id, undefined, back, chosen\.without, frameNow\(\)\) : drawMannequin\(id, who, undefined, back, chosen\.without, frameNow\(\)\)\)/, 'one press, one picture');
    assert.equal(draw.match(/kit\.tryOn\(|drawMannequin\(/g).length, 2, 'nothing is drawn by itself');
});

test('Inside a collection its own name is not repeated on every hanger', () => {
    const view = read('wardrobe-window.js');
    assert.match(view, /homes = show\.homes\(outfit, who, shelf\)/); assert.match(view, /function hangCards\(rail, who, outfits, shelf\)/); assert.match(view, /hangCards\(rail, who, outfits\.slice\(from, done\), shelf\)/);
});

test('The guide speaks of buttons that exist', () => {
    const code = ['wardrobe-window.js', 'wardrobe-show.js', 'vanity-window.js', 'vanity-bag-view.js', 'wardrobe-kinds.js'].map(read).join('\n');
    const steps = makeGuideSteps(true).filter(step => step.part === 'wardrobe'), text = steps.map(step => step.text).join('\n');
    for (const step of steps) for (const [, key] of (step.selector || '').matchAll(/data-key="([^"]+)"/g)) assert.ok(code.includes(key.startsWith('tab-') ? "'tab-' + id" : "'" + key + "'"), key);
    for (const word of ['Добавить образ', 'Нарисовать', 'Снять', 'Надеть', 'Добавить', 'Миниатюры', 'Изменить']) { assert.ok(text.includes('«' + word + '»'), word); assert.ok(code.includes("'" + word + "'"), word); }
    for (const old of ['Примерить', 'Накрасить сейчас', 'Описать словами', 'Крестик у названия', 'На полку']) assert.ok(!text.includes(old), old);
});

test('what is put on is shown in the mirror above, and a collection keeps its place', () => {
    const main = read('wardrobe-window.js'), table = read('vanity-window.js'), menu = read('wardrobe-menu.js');
    const toggle = main.slice(main.indexOf('function toggleOutfit('), main.indexOf('function mark('));
    assert.ok(toggle.indexOf('void wear(person, null); return;') < toggle.indexOf('toMirror()'), 'taking off does not move the page');
    assert.match(main, /toMirror: \(\) => \{ if \(mirror\.hidden \|\| room\.hidden\) return false;/);
    assert.match(main, /if \(!view\?\.toMirror\(\)\) view\?\.reveal\(/);
    assert.match(table, /choose\(one\.id\); render\(\); \} rise\(room\); \}\);/);
    // The smooth scroll of the browser stops halfway when the window is drawn again.
    assert.doesNotMatch(menu, /behavior: *'smooth'|scrollTo\(/);
});

test('the way up reaches the top through redraws, and a finger stops it', async () => {
    const { rise } = await import('../wardrobe-menu.js');
    const frames = [], heard = {}, was = [globalThis.matchMedia, globalThis.requestAnimationFrame];
    const room = { scrollTop: 900, isConnected: true, addEventListener: (type, run, { signal }) => { heard[type] = () => signal.aborted || run(); } };
    let calm = false; globalThis.matchMedia = () => ({ matches: calm }); globalThis.requestAnimationFrame = run => frames.push(run);
    const play = (ms, at = performance.now() + ms) => frames.splice(0).forEach(run => run(at));
    try {
        rise(room); play(100); const half = room.scrollTop; assert.ok(half > 0 && half < 900);
        room.scrollTop = 1300; // drawn again, a picture came in above
        play(200); assert.ok(room.scrollTop < half); play(1000); assert.equal(room.scrollTop, 0); assert.equal(frames.length, 0);
        room.scrollTop = 900; rise(room); play(50); heard.pointerdown(); room.scrollTop = 700; play(1000); assert.equal(room.scrollTop, 700);
        rise(room); rise(room); play(1000); assert.equal(room.scrollTop, 0); assert.equal(frames.length, 0);
        calm = true; room.scrollTop = 500; rise(room); assert.equal(room.scrollTop, 0); assert.equal(frames.length, 0);
    } finally { [globalThis.matchMedia, globalThis.requestAnimationFrame] = was; }
});

test('the wish of a cover stands right under its heading, and the grid of the drawing window stays in that window', () => {
    const show = read('wardrobe-show.js'), at = words => { const place = show.indexOf(words); assert.ok(place > 0, words); return place; };
    assert.ok(at("'Что на обложке', paper") < at("'col-wish'") && at("'col-wish'") < at("'spw-scene', '', paper") && at("'spw-scene', '', paper") < at("setup = el('div', 'spw-draw-set', '', paper)"));
    // A bare `.spw-draw-set { grid-area:set }` split the settings of a cover into two broken columns.
    const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, rule] of css.matchAll(/([^{}]+)\{[^{}]*grid-area:set\b/g)) assert.match(rule, /\.spw-draw-room/);
});
