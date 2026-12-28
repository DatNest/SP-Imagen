import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROW_CSS, WAIT_KINDS, waitingRow, waitingScene, waitingTime, waitingView } from '../waiting-view.js';
import { SCENES, TOOLS } from '../waiting-scenes.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

/** As much of a page as the view needs. */
class Node {
    constructor(tag) {
        this.tag = tag; this.children = []; this.attributes = {}; this.dataset = {}; this.className = ''; this.words = ''; this.hidden = false; this.isConnected = true;
        const props = this.props = {}; this.style = { setProperty: (name, value) => { props[name] = String(value); } };
        this.classList = { add: name => { this.className += ' ' + name; }, remove: name => { this.className = this.className.split(' ').filter(item => item !== name).join(' '); }, contains: name => this.className.split(' ').includes(name) };
    }
    append(...nodes) { for (const node of nodes) { if (node?.parent) node.parent.children = node.parent.children.filter(item => item !== node); if (node instanceof Node) node.parent = this; this.children.push(node); } }
    replaceChildren(...nodes) { this.children = []; this.words = ''; this.append(...nodes); }
    replaceWith(node) { this.parent.children = this.parent.children.map(item => item === this ? node : item); node.parent = this.parent; }
    setAttribute(name, value) { this.attributes[name] = value; }
    get firstChild() { return this.children[0]; }
    get textContent() { return this.words + this.children.map(item => item instanceof Node ? item.textContent : item).join(''); }
    set textContent(value) { this.children = []; this.words = String(value); }
    all(name) { return this.children.flatMap(item => item instanceof Node ? [...(item.className.split(' ').includes(name) || item.tag === name ? [item] : []), ...item.all(name)] : []); }
}
const doc = { createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag) };
const quiet = run => { const real = globalThis.setInterval; const ticks = []; globalThis.setInterval = tick => { ticks.push(tick); return 0; }; try { return run(ticks); } finally { globalThis.setInterval = real; } };

test('Every kind has its own picture, an unknown one does not break', () => {
    const count = { hangers: 'spi-wait-hanger', covers: 'spi-wait-cover', look: 'spi-wait-lens', words: 'spi-wait-tag', pen: 'spi-wait-pen', makeup: 'spi-wait-lipstick' };
    for (const kind of WAIT_KINDS) assert.ok(waitingScene(doc, kind).all(count[kind] || 'spi-wait-box').length >= 1, kind);
    assert.equal(waitingScene(doc, 'hangers').all('spi-wait-hanger').length, 4);
    assert.equal(waitingScene(doc, 'nonsense').dataset.kind, 'words');
});

test('The covers of the collection itself are leafed through, a lost file gives a drawn one', () => {
    const scene = waitingScene(doc, 'covers', { pictures: ['/a.png', '/b.png'] }), images = scene.all('img');
    assert.deepEqual(images.map(item => item.src), ['/a.png', '/b.png', '/a.png', '/b.png']);
    images[0].onerror();
    assert.equal(scene.all('img').length, 3);
    assert.equal(scene.all('svg').length, 1);
});

test('A redrawn window goes on from the same moment', () => quiet(ticks => {
    const since = Date.now() - 65000, view = waitingView(doc, { kind: 'hangers', text: 'Рисую примерку…', count: 'шаг 2 из 4', since });
    assert.ok(Number.parseInt(view.node.props['--since'], 10) <= -65000);
    assert.equal(view.node.all('spi-wait-time')[0].textContent, '1:05');
    assert.equal(waitingView(doc, { kind: 'hangers', since: Date.now() + 5000 }).node.props['--since'], '0ms', 'a clock moved back does not hold the picture');
    assert.ok(ticks.length);
}));

test('The words change in place, without the dots; an empty step is hidden', () => quiet(() => {
    const { node, set } = waitingView(doc, { kind: 'covers', text: 'Придумываю сцену…', count: 'шаг 1 из 4' }), [now] = node.all('spi-wait-now'), [count] = node.all('spi-wait-count');
    assert.deepEqual([now.textContent, count.textContent, count.hidden], ['Придумываю сцену', 'шаг 1 из 4', false]);
    const same = now.firstChild; set('Придумываю сцену', 'шаг 1 из 4');
    assert.equal(now.firstChild, same, 'the same words are not animated again');
    set('Рисую обложку');
    assert.deepEqual([now.textContent, count.hidden], ['Рисую обложку', true]);
}));

test('The magnifier walks over the real photo; a lost photo gives the drawn one', () => quiet(() => {
    const { node } = waitingView(doc, { kind: 'look', text: 'Смотрю на фото', photo: '/p.png' });
    assert.ok(node.classList.contains('is-photo'));
    const [sheet] = node.all('spi-wait-photo');
    assert.equal(sheet.all('img').length, 2);
    sheet.firstChild.onerror();
    assert.equal(node.all('spi-wait-photo').length, 0);
    assert.equal(node.all('spi-wait-scene').length, 1);
    assert.ok(!node.classList.contains('is-photo'));
}));

test('No two jobs look the same, and what moves in a scene is known to the styles', () => {
    const all = Object.entries(SCENES), drawn = all.map(([, layers]) => layers.map(layer => layer.inside).join('')), css = read('style.css');
    assert.equal(new Set(drawn).size, all.length);
    for (const [kind, layers] of all) for (const { inside, className = '' } of layers) {
        assert.equal((inside.match(/<g[ >]/g) || []).length, (inside.match(/<\/g>/g) || []).length, kind + ': every group is closed');
        assert.doesNotMatch(inside, /undefined|NaN/, kind);
        for (const name of [className, ...[...inside.matchAll(/class="([^"]+)"/g)].flatMap(found => found[1].split(' '))]) if (name && name !== 'is-back') assert.ok(css.includes('.' + name), kind + ': ' + name);
    }
    // «none … both» would be read as fill «none» and a name «both»: the late parts would be seen before their turn.
    assert.doesNotMatch(css, /animation:none [^;}]*\bboth\b/);
    for (const name of new Set([...css.matchAll(/animation-name:(spi-wait-[\w-]+)/g)].map(found => found[1]))) assert.ok(css.includes('@keyframes ' + name + ' '), name);
});

test('Each tool goes over the real photo, a lost photo gives the drawn scene of the same job', () => quiet(() => {
    for (const kind of Object.keys(TOOLS)) {
        const { node } = waitingView(doc, { kind, text: 'Смотрю на фото', photo: '/p.png' }), [sheet] = node.all('spi-wait-photo');
        assert.ok(sheet && node.classList.contains('is-photo'), kind);
        assert.equal(sheet.dataset.kind, kind);
        assert.equal(sheet.all('spi-wait-drop').length, kind === 'see-makeup' ? 3 : 0);
        if (kind === 'see-back') assert.equal(sheet.all('spi-wait-mirror').length, 1); else assert.equal(sheet.all('svg').length, 2, kind + ': the tool and its dark edge');
        sheet.firstChild.onerror();
        assert.equal(node.all('spi-wait-scene')[0].dataset.kind, kind);
        assert.equal(waitingView(doc, { kind, text: 'x' }).node.all('spi-wait-photo').length, 0, 'no photo, no sheet');
    }
    // Drawing is not looking: a photo does not get into it.
    assert.equal(waitingView(doc, { kind: 'hair', photo: '/p.png' }).node.all('spi-wait-photo').length, 0);
}));

test('Hair, nails, make-up and categories of one\'s own have three scenes each', () => {
    const vanity = read('vanity-window.js'), busy = [...vanity.matchAll(/busy: '(\w+)'/g)].map(found => found[1]);
    assert.deepEqual(busy, ['makeup', 'hair', 'nails', 'own']);
    for (const name of busy) for (const kind of [name, 'see-' + name, 'sketch-' + name]) assert.ok(WAIT_KINDS.includes(kind), kind);
    assert.doesNotMatch(vanity, /kind: '(?:look|pen)'/);
    // Every kind named in the windows exists: an unknown one would silently turn into the tag of a translation.
    for (const file of ['wardrobe-window.js', 'wardrobe-show.js', 'library-photo-view.js', 'move-window.js']) for (const [, kind] of read(file).matchAll(/\bkind: '(see-\w+|look|words|covers|hangers|dummy|backdrop|scene|back)'/g)) assert.ok(WAIT_KINDS.includes(kind), file + ': ' + kind);
});

test('The row of the prompt window: the words, what for, and its own styles', () => quiet(() => {
    const row = waitingRow(doc, { kind: 'pen', text: 'Режиссёр переписывает сцену', count: 'вид сверху' });
    assert.equal(row.all('wait-now')[0].textContent, 'Режиссёр переписывает сцену');
    assert.equal(row.all('wait-count')[0].textContent, 'вид сверху');
    assert.equal(waitingRow(doc, { kind: 'words', text: 'x' }).all('wait-count').length, 0);
    for (const name of ['spi-wait-tag', 'spi-wait-pen', 'spi-wait-line', 'spi-wait-time']) assert.ok(ROW_CSS.includes('.' + name), name + ': style.css does not reach a shadow root');
    const view = read('prompt-areas-view.js');
    assert.ok(view.indexOf('${ROW_CSS}') < view.indexOf('prefers-reduced-motion:reduce'), 'the switch for motion comes last');
    assert.equal(view.match(/back\(\);/g).length, 6, 'every way out of the three requests puts the block back');
}));

test('The clock stops when its window is gone', () => quiet(ticks => {
    const real = globalThis.clearInterval; let cleared = 0; globalThis.clearInterval = () => { cleared++; };
    try { const time = waitingTime(doc, Date.now()); ticks[0](); assert.equal(cleared, 0); time.isConnected = false; ticks[0](); assert.equal(cleared, 1); } finally { globalThis.clearInterval = real; }
}));

test('Each job of the wardrobe says what it looks like, and the motion can be switched off', () => {
    const wardrobe = read('wardrobe-window.js'), show = read('wardrobe-show.js'), css = read('style.css');
    assert.match(wardrobe, /'Смотрю на фото…', async[\s\S]{0,2600}\}, \{ kind: 'look', photo:/);
    assert.match(show, /'Готовлю промпт' : 'Придумываю сцену', async[\s\S]+?\}, \{ kind: 'covers', count: 'шаг 1 из 4'/);
    assert.match(css, /From Uiverse|flowing frame|spi-wait-flow/);
    assert.match(read('waiting-view.js'), /pravusagar\/tidy-zebra-16[\s\S]+MIT License/);
    const still = css.slice(css.indexOf('/* ==== While a model works outside the chat ====')).split('@media (prefers-reduced-motion:no-preference)')[0];
    assert.doesNotMatch(still, /animation:/);
});

test('Found in the review: a stop at the last thing, a sheet without one photo, two pictures at one post', () => {
    const wardrobe = read('wardrobe-window.js'), slots = read('media-slots.js'), show = read('wardrobe-show.js');
    // Otherwise the thing that was not moved would be taken for one left on purpose and never offered again.
    assert.ok(wardrobe.indexOf("controller.signal.aborted && run.done < run.total) run.stopped") < wardrobe.indexOf('if ((run.moved || run.hair) && !run.stopped) closet().moveSeen'));
    assert.ok(wardrobe.includes("blobs.length === set.images.length ? '' : blobs.length ? 'some' : 'lost'"));
    // A new picture and one drawn again have squares of their own and do not end each other.
    assert.ok(slots.includes("again ? kind + ' again' : kind") && slots.includes('showWork(message, kind, null, null, again)'));
    // «The same scene» is the one on the screen.
    assert.ok(show.includes('draw({ scene: item.idea })') && show.includes('const idea = scene ||'));
});
