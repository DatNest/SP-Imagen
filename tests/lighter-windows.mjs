import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createChatSaver } from '../chat-save.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const wait = ms => new Promise(done => setTimeout(done, ms));
function target() {
    const heard = new Map();
    return {
        heard, visibilityState: 'visible',
        addEventListener(name, run) { (heard.get(name) || heard.set(name, new Set()).get(name)).add(run); },
        removeEventListener(name, run) { heard.get(name)?.delete(run); },
        send(name, event = {}) { for (const run of [...heard.get(name) || []]) run(event); },
        count() { return [...heard.values()].reduce((sum, set) => sum + set.size, 0); },
    };
}
function stage(more = {}) {
    const page = globalThis.document = target(), win = globalThis.window = target(), saved = [], errors = [];
    const chat = { chatId: 'a', chat: [{}], chatMetadata: { variables: {} }, saveMetadata: async () => { saved.push(chat.chatId); }, ...more };
    return { page, win, saved, errors, chat, saver: createChatSaver({ getContext: () => chat, failed: text => errors.push(text), pause: 30 }) };
}

test('The first tap is saved at once, those right after it all together', async () => {
    const { saver, saved, page, win } = stage();
    saver.soon(); assert.deepEqual(saved, ['a']); await wait(2);
    for (let i = 0; i < 4; i++) { saver.soon(); await wait(5); }
    assert.equal(saved.length, 1); await wait(70); assert.equal(saved.length, 2);
    assert.equal(page.count() + win.count(), 0, 'nothing listens in vain');
    saver.soon(); assert.equal(saved.length, 3, 'a tap after a rest is the first one again');
});

test('What waits is saved at once when the window is closed or the page goes away', async () => {
    const { saver, saved, page, win } = stage(), two = async () => { await wait(45); saver.soon(); await wait(1); saver.soon(); };
    await two(); assert.equal(saved.length, 1); await saver.flush(); assert.equal(saved.length, 2); await saver.flush(); assert.equal(saved.length, 2, 'nothing to save twice');
    await two(); page.send('visibilitychange'); assert.equal(saved.length, 3, 'the page is still seen');
    page.visibilityState = 'hidden'; page.send('visibilitychange'); await wait(0); assert.equal(saved.length, 4);
    await two(); win.send('pagehide'); await wait(60); assert.equal(saved.length, 6);
});

test('A tap during a long save waits for it and is not lost', async () => {
    let done; const log = [], { saver } = stage({ saveMetadata: () => { log.push('begun'); return new Promise(ready => { done = ready; }); } });
    saver.soon(); saver.soon(); await wait(60); assert.deepEqual(log, ['begun'], 'SillyTavern would give up the second one');
    const closed = saver.flush(); done(); await wait(1); assert.deepEqual(log, ['begun', 'begun']); done(); await closed; await wait(60); assert.equal(log.length, 2);
});

test('A chat that is being read anew is never saved empty, and another chat is not saved instead', async () => {
    const { saver, saved, chat, errors } = stage(), two = async () => { await wait(45); saver.soon(); await wait(1); saver.soon(); saved.length = 0; };
    await two(); chat.chat = []; await wait(60); assert.deepEqual(saved, [], 'emptied in memory, the file is not read yet');
    saver.soon(); await wait(60); assert.deepEqual(saved, [], 'a tap at that very moment');
    chat.chat = [{}]; await two(); chat.chatMetadata = { variables: {} }; await wait(60); assert.deepEqual(saved, [], 'read already, the change is not there');
    await two(); chat.chatId = 'b'; await wait(60); assert.deepEqual(saved, []);
    chat.chatId = ''; saver.soon(); await wait(60); assert.deepEqual(saved, []);
    chat.chatId = 'c'; chat.saveMetadata = async () => { throw new Error('no place'); };
    saver.soon(); await wait(5); assert.deepEqual(errors, ['no place']);
});

test('The clothes and the table save through the same pause', () => {
    assert.match(read('wardrobe-window.js'), /refresh\(\); onWornChange\(\); chatSaver\.soon\(\);/);
    assert.match(read('wardrobe-window.js'), /view = null; refresh\(\); void chatSaver\.flush\(\);/);
    assert.match(read('vanity-window.js'), /kit\.onWornChange\(\); kit\.saveChatSoon\(\);/);
});

test('No window of the wardrobe makes the browser restyle the whole chat', () => {
    for (const name of ['wardrobe-menu.js', 'wardrobe-versions.js', 'wardrobe-wishes.js']) { assert.doesNotMatch(read(name), /showModal/, name); assert.match(read(name), /showOnTop\(box\)/, name); }
    const text = read('index.js'), sync = text.slice(text.indexOf('function syncModalBackground('), text.indexOf('// The chat is not made inert'));
    assert.match(sync, /hideChat\(expandedDialogs\.size > 0\)/); assert.match(sync, /node\.id === 'sheld'\) continue;/);
});

test('A menu closes by Escape alone, keeps the keyboard inside and forgets its listeners', async () => {
    const { page, win } = stage(), { showOnTop } = await import('../top-layer.js');
    const button = name => ({ name, disabled: false, getClientRects: () => [1], focus() { page.activeElement = this; } });
    const buttons = [button('one'), button('two')], outside = {}, heard = {}, said = [];
    const box = { isConnected: true, parentElement: { contains: node => node === outside }, contains: node => buttons.includes(node), querySelectorAll: () => buttons, setAttribute() {},
        addEventListener(name, run) { heard[name] = run; }, dispatchEvent: event => said.push(event.type), showPopover() { this.shown = true; }, hidePopover() { this.shown = false; } };
    const key = (name, more = {}) => { const event = { key: name, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...more }; win.send('keydown', event); return event; };
    showOnTop(box); assert.ok(box.shown); assert.equal(page.activeElement.name, 'one');
    assert.ok(!key('Tab').prevented); page.activeElement = buttons[1];
    assert.ok(key('Tab').prevented); assert.equal(page.activeElement.name, 'one'); key('Tab', { shiftKey: true }); assert.equal(page.activeElement.name, 'two');
    page.send('focusin', { target: outside }); assert.equal(page.activeElement.name, 'one', 'the window under it does not take the focus');
    const event = key('Escape'); assert.ok(event.stopped, 'the window under the menu stays'); assert.ok(!box.shown); assert.deepEqual(said, ['close']);
    heard.toggle({ newState: 'closed' }); assert.deepEqual(said, ['close'], 'once'); assert.equal(page.count() + win.count(), 0);
    showOnTop(box); heard.toggle({ newState: 'closed' }); assert.deepEqual(said, ['close', 'close'], 'the "back" of a phone'); assert.equal(page.count() + win.count(), 0);
    showOnTop(box); box.isConnected = false; key('Escape'); assert.equal(page.count() + win.count(), 0, 'gone together with its window');
});

test('A browser without popovers opens a usual dialog, and Escape closes only it there too', async () => {
    const { showOnTop } = await import('../top-layer.js'), had = [globalThis.addEventListener, globalThis.removeEventListener], win = target(), heard = {};
    globalThis.addEventListener = win.addEventListener.bind(win); globalThis.removeEventListener = win.removeEventListener.bind(win);
    const box = { isConnected: true, addEventListener(name, run) { heard[name] = run; }, showModal() { this.open = true; }, close() { this.open = false; heard.close(); } };
    const key = name => { const event = { key: name, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } }; win.send('keydown', event); return event; };
    showOnTop(box); assert.ok(box.open); assert.ok(!key('Tab').stopped);
    const event = key('Escape'); assert.ok(event.stopped && event.prevented); assert.ok(!box.open); assert.equal(win.count(), 0);
    showOnTop(box); box.isConnected = false; key('Escape'); assert.equal(win.count(), 0, 'gone together with its window');
    [globalThis.addEventListener, globalThis.removeEventListener] = had;
});

test('One stop button for one picture: the line at the bottom only stands in for a job without a button', async () => {
    const { readFileSync } = await import('node:fs'), source = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    const body = source.match(/function stopSeen\(line, id\) \{([\s\S]*?)\n    \}/)[1];
    const run = (stops, looking = '') => { let asked; const line = { parentElement: { querySelectorAll: words => { asked = words; return stops; } } }; return [new Function('line', 'id', 'looking', 'CSS', 'getComputedStyle', body)(line, 'gown', looking, { escape: String }, node => ({ visibility: node.visibility || 'visible' })), asked]; };
    const stop = (more = {}) => ({ closest: () => null, getClientRects: () => [1], ...more });
    assert.equal(run([stop()])[0], true); assert.equal(run([])[0], false);
    assert.equal(run([stop({ visibility: 'hidden' })])[0], false, 'a closed collection'); assert.equal(run([stop({ getClientRects: () => [] })])[0], false, 'a tiny frame'); assert.equal(run([stop({ closest: () => ({}) })])[0], false, 'a folded box');
    assert.match(run([], 'gown')[1], /queue-stop/, 'the queue of photos has its own button'); assert.doesNotMatch(run([], 'other')[1], /queue-stop/);
    // Two jobs at once: the one without a frame is still shown.
    const text = source.match(/    function workLine\(line[\s\S]*?\n    \}\n/)[0], seen = new Set(['a']), jobs = new Map(['a', 'b'].map(id => [id, { label: id, views: new Set(), controller: { abort() {} } }]));
    let drawn = [], hidden; const line = { isConnected: true, parentElement: { querySelectorAll: () => [] }, firstChild: { classList: { add() {} } }, append() {}, replaceChildren() { drawn = []; }, classList: { toggle: (name, on) => { hidden = on; } } };
    const lines = new WeakMap(), workLine = new Function('jobs', 'lines', 'stopSeen', 'el', 'control', 'waitingScene', 'waitingTime', 'document', 'ResizeObserver', text + ';return workLine')(jobs, lines, (row, id) => seen.has(id), () => ({ append() {} }), (row, label, run, { key }) => drawn.push(key), () => 0, () => 0, {}, undefined);
    workLine(line, ['none', 'a', 'b']); await null; await null; assert.deepEqual([drawn, hidden], [['work-b'], false]);
    seen.add('b'); lines.get(line)(); assert.deepEqual([drawn, hidden], [[], true]);
    seen.clear(); lines.get(line)(); assert.deepEqual([drawn, hidden], [['work-a'], false], 'the frame has become too small');
    workLine(line, 'b'); await null; await null; assert.deepEqual(drawn, ['work-b'], 'a window of one thing');
});

test('The participants of the review: one save after the taps, none when the window saves by itself', async () => {
    const { page, win, saved, chat } = stage(), quiet = () => createChatSaver({ getContext: () => chat, failed() {}, pause: 30, atOnce: false });
    let saver = quiet();
    for (let i = 0; i < 3; i++) { saver.soon(); assert.deepEqual(saved, [], 'a tap does not wait for the chat'); await wait(5); }
    await wait(60); assert.equal(saved.length, 1);
    saver.soon(); await saver.flush(); assert.equal(saved.length, 2, 'the window is closed');
    saver.soon(); await saver.forget(); await wait(60); assert.equal(saved.length, 2, 'somebody else has saved the chat');
    assert.equal(page.count() + win.count(), 0, 'nothing listens in vain');
    let done; chat.saveMetadata = () => new Promise(ready => { done = ready; });
    saver = quiet(); saver.soon(); const closed = saver.flush(); let waited = false; void saver.forget().then(() => { waited = true; });
    await wait(5); assert.equal(waited, false, 'the save on its way is waited for'); done(); await closed; await wait(1); assert.equal(waited, true);
});

test('The review saves a long chat once before it is shown and never for a cross', () => {
    const runtime = read('runtime.js'), roster = runtime.slice(runtime.indexOf('const persistRoster='), runtime.indexOf('let refreshWardrobe='));
    assert.ok(roster.length > 100); assert.doesNotMatch(roster, /saveMetadata/); assert.match(roster, /rosterSaver\.soon\(\)/);
    assert.match(runtime, /if \(manualMode && typeof st\.saveMetadata === 'function'\) await/);
    assert.match(runtime, /castManager\.dispose\(\);document\.removeEventListener\('spi-window-folded',saveFolded\);void rosterSaver\.flush\(\)/); assert.match(runtime, /if\(rosterSaver\.forget\(\)\)rosterSaver\.soon\(\)/); assert.match(runtime, /await rosterSaver\.forget\(\)/);
});
