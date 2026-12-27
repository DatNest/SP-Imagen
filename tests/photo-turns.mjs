import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHOTO_PAUSE, cleanPause, createTurns, pauseTime, photoReport } from '../photo-turns.js';
import { nameOfPieces, nameless } from '../wardrobe-import.js';
import { ensureCloset } from '../wardrobe-closet.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
/** A clock that moves only when somebody sleeps or works. */
function clock(seconds) {
    const it = { time: 0, seconds, log: [] };
    it.turns = createTurns({ pause: () => it.seconds, now: () => it.time, sleep: async ms => { it.time += ms; it.onSleep?.(); } });
    it.work = (name, takes = 1000, result) => async () => { it.log.push([name, it.time / 1000]); it.time += takes; return result; };
    return it;
}

test('The pause is the number of the player, without a hidden ceiling', () => {
    for (const [given, kept] of [[undefined, PHOTO_PAUSE], [null, PHOTO_PAUSE], ['', PHOTO_PAUSE], ['x', PHOTO_PAUSE], [-1, PHOTO_PAUSE], [NaN, PHOTO_PAUSE], [0, 0], ['0', 0], [0.5, 0.5], ['30', 30], [100000, 100000]]) assert.equal(cleanPause(given), kept, String(given));
    const state = { closet: { outfits: [], options: { face: 'fan' } } };
    assert.equal(ensureCloset(state).options.photoPause, PHOTO_PAUSE); // settings saved before the pause existed
    state.closet.options.photoPause = 0; assert.equal(ensureCloset(state).options.photoPause, 0);
    state.closet.options.photoPause = 7200; assert.equal(ensureCloset(JSON.parse(JSON.stringify(state))).options.photoPause, 7200);
    assert.deepEqual([pauseTime(1, 5), pauseTime(0, 5), pauseTime(9, 0), pauseTime(4, 5), pauseTime(61, 5), pauseTime(1081, 5)], ['', '', '', '15 сек.', '5 мин.', '1,5 ч.']);
});

test('The pause is counted from the end of the last request and not before the first one', async () => {
    const it = clock(5);
    await Promise.all([it.turns.take(it.work('a')), it.turns.take(it.work('b', 20000)), it.turns.take(it.work('c'))]);
    assert.deepEqual(it.log, [['a', 0], ['b', 6], ['c', 31]]);
    it.time += 60000; await it.turns.take(it.work('late')); // enough time has passed by itself
    assert.deepEqual(it.log.at(-1), ['late', 92]);
    const none = clock(0); await Promise.all(['a', 'b'].map(name => none.turns.take(none.work(name))));
    assert.deepEqual(none.log, [['a', 0], ['b', 1]]);
});

test('A failed request also needs a pause, and the queue goes on', async () => {
    const it = clock(5), bad = it.turns.take(async () => { await it.work('bad')(); throw Error('429'); }), good = it.turns.take(it.work('good'));
    await assert.rejects(bad, /429/); await good;
    assert.deepEqual(it.log, [['bad', 0], ['good', 6]]);
});

test('A stopped photo is not waited for, and one that was not sent needs no pause', async () => {
    const it = clock(3600); let alive = true; it.onSleep = () => { if (it.time > 3000) alive = false; };
    const ticks = [];
    await it.turns.take(it.work('sent'));
    await it.turns.take(it.work('stopped', 0, false), { alive: () => alive, tick: seconds => ticks.push(seconds) });
    assert.ok(it.time < 4000, 'left at once: ' + it.time); assert.equal(ticks[0], 3600); assert.equal(ticks.at(-1), 0);
    it.seconds = 2; const from = it.time; await it.turns.take(it.work('next'));
    assert.ok(it.time - from < 2500, 'counted from the last real request');
});

test('A changed pause works at once, the countdown speaks once a second', async () => {
    const it = clock(100), ticks = []; await it.turns.take(it.work('a'));
    it.onSleep = () => { if (it.time >= 3000) it.seconds = 3; };
    await it.turns.take(it.work('b'), { tick: seconds => ticks.push(seconds) });
    assert.deepEqual(it.log.at(-1), ['b', 4]); assert.deepEqual(ticks, [100, 99, 1, 0]);
});

test('The wardrobe opens by itself when photos are being described, and everything goes through one queue', () => {
    const view = read('wardrobe-window.js'), move = read('move-window.js');
    assert.equal(view.split('sort(').length >= 3 && view.includes('() => sort(rest)') && view.includes('() => sort(left)'), true);
    assert.match(view, /const sort = outfits => \{ sortByPhoto\(outfits\); toWardrobe\(\); \}/);
    assert.match(move, /if \(toWardrobe\) await wardrobe\.queue\(/);
    assert.ok(move.indexOf('opened = false; offered = null') < move.indexOf('if (toWardrobe) await wardrobe.queue('), 'the move window can be opened again from the wardrobe');
    assert.match(move, /wardrobe\.turns\.take\(look/); assert.equal(move.split('photos.describe(').length - 1, 1);
    assert.match(view, /photoPause: seconds, coverHeat: /, 'the settings window keeps the pause');
    assert.doesNotMatch(read('photo-turns.js'), /Math\.min\([^)]*(?:pause|seconds)/, 'no ceiling');
});

test('The message at the end says what is ready, what is not and why', () => {
    assert.deepEqual(photoReport({ good: 3 }), { kind: 'success', title: 'Всё готово!', lines: ['Разобрано фото: 3.'] });
    const part = photoReport({ good: 3, failed: [{ name: 'A', why: 'HTTP 429' }, { name: 'B', why: 'не видно' }, { name: 'C', why: 'HTTP 429' }] });
    assert.equal(part.kind, 'warning'); assert.deepEqual(part.lines, ['Разобрано фото: 3, не получилось: 3.', '«A», «C»: HTTP 429', '«B»: не видно']);
    const none = photoReport({ failed: ['A', 'B', 'C', 'D', 'E'].map(name => ({ name, why: 'нет связи' })), left: 40 });
    assert.equal(none.kind, 'error'); assert.match(none.title, /Ошибка/); assert.equal(none.lines[0], '«A», «B», «C» и ещё 2: нет связи'); assert.match(none.lines[1], /Не отправлено фото: 40/);
    assert.deepEqual(photoReport({ good: 1, notes: ['Примерка не получилась.'] }).lines, ['Разобрано фото: 1.', 'Примерка не получилась.']);
});

test('A number or a file name is not a name, words are', () => {
    for (const name of ['20846', '3', ' 20 846 ', 'IMG_2041.jpg', 'image (3)', 'DSC-0012', 'Фото 12', '', null, '4f9a1c22-77de-4b10-9c11-0a1b2c3d4e5f', '1234.png']) assert.equal(nameless(name), true, String(name));
    for (const name of ['Офис', 'Look 5', '2 свитера', 'Coat', 'Наряд 3', 'decade', 'Photo studio', 'Y2K']) assert.equal(nameless(name), false, name);
    assert.equal(nameOfPieces([{ slot: 'acc', label: 'сумка' }, { slot: 'top', label: 'чёрный свитер' }, { slot: 'bottom', label: 'широкие джинсы' }, { slot: 'shoes', label: 'кроссовки' }]), 'Чёрный свитер, широкие джинсы');
    assert.equal(nameOfPieces([]), '');
    const view = read('wardrobe-window.js');
    assert.equal(view.split('if (unnamed(outfit, first)) outfit.name = seen.name').length, 3); assert.match(view, /first && Boolean\(outfit\.from\) && nameless/, 'only the names from other extensions and only at the first look');
    assert.match(view, /retry\.map\(find\)\.filter\(outfit => outfit\?\.photo && \(!outfit\.pieces\.length \|\| outfit\.rough\)/, 'an old button never replaces a list written since then');
});

test('Everything under the name of a library card is in one scroll', () => {
    const code = read('library-runtime.js'), css = read('style.css');
    for (const part of ["el('div',undefined,pages,'ness-version-editor-bar')", 'parent:pages,', 'createNessTabs({el,button},pages,', 'pages.insertBefore(tabs.bar,tabs.viewport)']) assert.ok(code.includes(part), part);
    assert.match(css, /pointer:coarse\),\(max-height:700px\) \{\s*#sp-imagen-review-panel\[data-dialog=library\] \.ness-editor-pages \{ display:block; overflow:hidden auto/);
    assert.equal(read('appearance-board.js').split(".ness-editor-pages'").length, 3, 'redrawing the tags keeps the place');
});

test('The main menu is not redrawn under a finger', async () => {
    const { afterPress } = await import('../studio-view.js');
    const spot = () => { const on = new Map(); return { on, addEventListener: (type, run) => on.set(type, run), removeEventListener: type => on.delete(type), fire: type => on.get(type)?.() }; };
    const root = spot(), node = Object.assign(spot(), { ownerDocument: root, isConnected: true }), later = []; let drawn = 0;
    const refresh = afterPress(node, () => { drawn++; }, run => later.push(run));
    refresh(); assert.equal(drawn, 1, 'nobody presses: at once');
    node.fire('pointerdown'); refresh(); refresh(); assert.equal(drawn, 1, 'a pressed button stays');
    root.fire('pointerup'); assert.equal(drawn, 1, 'the click comes first'); later.shift()(); assert.equal(drawn, 2, 'and only once');
    // A finger: the focus comes after the pointer is already up.
    node.fire('pointerdown'); root.fire('pointerup'); node.fire('mousedown'); refresh(); assert.equal(drawn, 2); root.fire('mouseup'); later.shift()(); assert.equal(drawn, 3);
    node.fire('pointerdown'); refresh(); node.isConnected = false; root.fire('pointercancel'); later.shift()(); assert.equal(drawn, 3, 'the window is closed');
    assert.match(read('index.js'), /activeHub\.refresh = afterPress\(dialog,/);
});

test('A deleted outfit is not counted any more, whichever place in the queue it had', () => {
    const source = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    const body = source.slice(source.indexOf('    function ahead(of) {'), source.indexOf('    /** The photo that is being looked at says which one it is'));
    let outfits = ['a', 'b', 'c'].map(id => ({ id, pieces: [] })); const waiting = new Set(['b', 'c']), same = outfit => !outfit.pieces.length;
    const run = { done: 0, turns: ['a', 'b', 'c'].map(id => ({ id, same })) }; run.now = run.turns[0];
    const count = new Function('closet', 'waiting', 'run', body + ';return photoCount')(() => ({ outfits }), waiting, run);
    assert.equal(count(), 'фото 1 из 3');
    outfits = outfits.filter(outfit => outfit.id !== 'b'); waiting.delete('b'); assert.equal(count(), 'фото 1 из 2');
    run.now = null; run.turns.shift(); run.done = 1; assert.equal(count(), 'фото 2 из 2', 'the deleted one is not a step either');
    outfits[1].pieces.push('a skirt written by hand'); assert.equal(count(), '', 'nobody will look at this photo');
    assert.match(source.slice(source.indexOf('async function removeOutfit('), source.indexOf('const keepDrawn')), /waiting\.delete\(id\);[^]*save\(\);/);
});

test('A bar that sticks lies above the frame of a card at work', () => {
    const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8'), layer = rule => Number(css.match(rule)[1]);
    const frame = layer(/\n\.spw-busy \{[^}]*z-index:(\d+)/);
    for (const bar of [/\.spw-strip\.is-queue \{[^}]*z-index:(\d+)/, /\.spv-seat \{ position:sticky[^}]*z-index:(\d+)/]) assert.ok(layer(bar) > frame);
});

test('A thing thrown out of the bag leaves the queue of miniatures without a pause', () => {
    const source = readFileSync(new URL('../vanity-bag-view.js', import.meta.url), 'utf8'), at = source.indexOf('    const total = () => run.done');
    const body = source.slice(at, source.indexOf('    const progress = ', at)), shelf = { makeup: ['a', 'b'] }; let read = 0;
    const queue = ['a', 'b', 'c'].map(text => ({ slot: 'makeup', text })), run = { done: 0 };
    const total = new Function('queue', 'run', 'closet', 'bagThings', 'thingKey', 'inEnglish', body + ';return total')(queue, run, () => ({}),
        (closet, slot, off) => { read++; return off ? [] : shelf[slot].map(text => ({ key: slot + '|' + text })); }, row => row.slot + '|' + row.text, row => row.slot + '|' + row.text);
    assert.equal(total(), 2); assert.equal(read, 2, 'the bag is read once, not for every thing');
    shelf.makeup.pop(); assert.equal(total(), 1);
    assert.match(source, /alive: \(\) => !signal\.aborted && stillThere\(\)\(row\)/); assert.match(source, /return drawn !== 'gone' && drawn;/);
});
