// Every request can be stopped, and the prompt of a stopped one opens again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createSpImagenProgress } from '../progress-ui.js';
import { checkNovelAISubscription } from '../novelai.js';
import { ensureCloset } from '../wardrobe-closet.js';
import { addressOf, deliverPicture, findPost, isOpen, handOver } from '../late-picture.js';
import { homeOf } from '../reply-variant.js';

const folder = new URL('../', import.meta.url), read = name => readFileSync(new URL(name, folder), 'utf8');

class Node {
    constructor(tag) { Object.assign(this, { tag, children: [], dataset: {}, attributes: {}, textContent: '', hidden: false, disabled: false, classList: { toggle() {} } }); }
    append(...nodes) { for (const node of nodes) { node.parentNode = this; this.children.push(node); } }
    appendChild(node) { this.append(node); }
    setAttribute(key, value) { this.attributes[key] = String(value); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(node => node !== this); }
}
async function withCard(run) {
    const real = globalThis.document, html = new Node('html');
    globalThis.document = { body: new Node('body'), documentElement: html, createElement: tag => new Node(tag), querySelectorAll: () => [] };
    const progress = createSpImagenProgress();
    try {
        const [heading, detail, , actions] = html.children[0].children[1].children;
        const press = name => actions.children.find(node => !node.hidden && node.textContent === name)?.onclick();
        await run({ progress, html, heading, detail, shown: () => actions.children.filter(node => !node.hidden).map(node => node.textContent), press });
    } finally { progress.close(); globalThis.document = real; }
}

test('A sent picture is stopped, and the finished prompt opens from the same card', () => withCard(async ({ progress, html, heading, detail, shown, press }) => {
    progress.submitted();
    assert.deepEqual(shown(), ['Остановить']);
    press('Остановить'); assert.equal(progress.signal.aborted, true);
    let opened = 0;
    progress.fail(new Error('x'), { label: 'Открыть промпт', note: 'Готовый промпт сохранён.', run: () => { opened++; } });
    assert.equal(heading.textContent, 'Генерация остановлена'); assert.match(detail.textContent, /может списать.*Готовый промпт сохранён/);
    assert.deepEqual(shown(), ['Закрыть', 'Открыть промпт']);
    progress.fail(new Error('the outer step reports the same stop')); assert.match(detail.textContent, /Готовый промпт сохранён/);
    press('Открыть промпт'); assert.equal(opened, 1); assert.equal(html.children.length, 0, 'the card is gone');
}));

test('A failure keeps its own words and offers the same way back', () => withCard(async ({ progress, detail, shown }) => {
    progress.fail(new Error('Сервис занят'), { label: 'Открыть подготовку', run() {} });
    assert.equal(detail.textContent, 'Сервис занят. Картинка не заказана.', 'the first question is whether it was paid'); assert.deepEqual(shown(), ['Закрыть', 'Открыть подготовку']);
}));

test('Stopped before the picture: nothing about money', () => withCard(async ({ progress, detail, shown, press }) => {
    press('Остановить'); progress.fail(new Error('x'));
    assert.equal(detail.textContent, 'Картинка не заказывалась.'); assert.deepEqual(shown(), ['Закрыть']);
}));

test('NovelAI is stopped while its answer is still coming', async () => {
    const real = globalThis.fetch, stop = new AbortController(); let inner;
    globalThis.fetch = async (_url, options) => { inner = options.signal; return { ok: true, json: () => new Promise((_done, fail) => inner.addEventListener('abort', () => fail(inner.reason))) }; };
    try {
        const asked = checkNovelAISubscription({ apiKey: 'k' }, stop.signal);
        await new Promise(done => setTimeout(done, 5)); stop.abort(new Error('stopped by the player'));
        await assert.rejects(asked, /stopped by the player/);
    } finally { globalThis.fetch = real; }
});

test('No picture is asked for without a way to stop it', () => {
    let calls = 0;
    for (const name of readdirSync(folder).filter(file => file.endsWith('.js'))) {
        const text = read(name);
        for (const { index } of text.matchAll(/(?:await |\(await |\.)generateImage\(/g)) { calls++; assert.match(text.slice(index, index + 260), /signal/, name + ' ' + index); }
    }
    assert.ok(calls >= 5);
});

test('The preparation opens at once after a stop, the composition is not asked for again', () => {
    const text = read('runtime.js');
    assert.match(text, /run\('sp_ness_resume_post',draft\.kind,\{atOnce:true\}\)/);
    assert.match(text, /reviewScene\(progress,\{atOnce:request\.atOnce===true\}\)/);
    assert.match(text, /reviewSceneDialog\(providedProgress,\{atOnce,auto\}\)/); assert.match(text, /async function reviewSceneDialog\(providedProgress=null,\{atOnce=false,auto=null\}=\{\}\)/);
});

test('Trying on every new photo is the choice of the player', () => {
    assert.equal(ensureCloset({}).options.tryNew, false);
    assert.equal(ensureCloset({ closet: { options: { tryNew: true } } }).options.tryNew, true);
    assert.equal(ensureCloset({ closet: { options: { tryNew: 'yes' } } }).options.tryNew, false);
    // The options window rebuilds the object: the switch of the collections must survive it.
    assert.match(read('wardrobe-window.js'), /closet\(\)\.options = \{[^}]*tryNew: closet\(\)\.options\.tryNew/);
});

test('The phone app that gives no signal gets our own card with the stop button', async () => {
    const { createPhoneConnect, exposePhoneSettings } = await import('../phone-adapter.js');
    const { normalizeStylePresets } = await import('../generation-presets.js');
    const { normalizeNovelAISettings, defaultNovelAISettings } = await import('../novelai.js');
    const { normalizeNaisteraSettings } = await import('../naistera.js');
    const state = normalizeStylePresets({ imageProvider: 'novelai', novelai: normalizeNovelAISettings({ ...defaultNovelAISettings(), apiKey: 'x' }), naistera: normalizeNaisteraSettings({}), profileOverrides: {}, customProfiles: [], profileOrder: [], textApi: {} });
    exposePhoneSettings(state);
    const answer = JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '1:1', opening: 'illustration', scene: 'close-up, morning light', borders: '', characters: [], bubbles: [], lettering: [] });
    const run = async (signal, stop) => {
        const seen = [], own = new AbortController(), chat = [];
        const api = createPhoneConnect({ getState: () => state, getContext: () => ({ chat, chatId: 'a' }), readLibrary: async () => ({}), generateText: async () => answer,
            createProgress: () => { seen.push('card'); return { signal: own.signal, set() {}, submitted: () => { seen.push('sent'); if (stop) setTimeout(() => own.abort(new Error('stopped')), 5); }, complete: () => seen.push('done'), fail: error => seen.push(error.message) }; },
            generateImage: (_config, options) => { assert.ok(options.signal || !stop); return stop ? new Promise((_done, fail) => options.signal.addEventListener('abort', () => fail(options.signal.reason))) : Promise.resolve({ src: 'ok' }); } });
        const asked = api.generate('morning', null, null, { providerSettings: api.getSettings(), ...(signal ? { signal } : {}) });
        if (stop) await assert.rejects(asked, /stopped/); else assert.equal(await asked, 'ok');
        return seen;
    };
    assert.deepEqual(await run(null, true), ['card', 'sent', 'stopped']);
    assert.deepEqual(await run(null, false), ['card', 'sent', 'done']);
    assert.deepEqual(await run(new AbortController().signal, false), [], 'an app with its own stop button gets no second card');
});

const post = (name, mes, date, more = {}) => ({ name, mes, send_date: date, is_user: false, ...more });
/** A small SillyTavern: opening a chat fills the same array with new objects. */
function tavern() {
    const kept = new Map(), saved = [], files = { a: [post('Mira', 'one', 't1'), post('Oren', 'two', 't2'), post('Mira', 'three', 't3')], b: [post('Tess', 'x', 't1')] };
    const now = { chat: [], chatId: '', characters: [{ avatar: 'm.png' }, { avatar: 't.png' }], characterId: 0 };
    const open = id => { now.chatId = id; now.characterId = id === 'a' ? 0 : 1; now.chat.splice(0, now.chat.length, ...JSON.parse(JSON.stringify(files[id]))); };
    const storage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) };
    const publish = async (index, kind, item, made) => { const { home } = homeOf(now.chat[index], made); ((((home.extra ||= {}).ness_media_slots_v2 ||= {})[kind] ||= { versions: [] }).versions).push(item); saved.push([now.chatId, index, item.src]); if (now.chatId === 'a') files.a = JSON.parse(JSON.stringify(now.chat)); return item; };
    const tools = { getContext: () => now, persist: async src => '/user/' + src, publish, storage }; open('a');
    return { now, open, saved, kept, tools, send: (message, address, over = {}) => deliverPicture({ ...tools, ...over, address, message, kind: 'snapshot', item: { src: 'p.png' } }) };
}
test('A paid picture follows its post when the chat grows, posts above are deleted or the chat is opened again', async () => {
    const t = tavern(), goal = t.now.chat[1], address = addressOf(t.now, goal);
    t.now.chat.push(post('User', 'written meanwhile', 't4')); t.now.chat.shift();
    assert.equal((await t.send(goal, address)).index, 0);
    t.open('b'); t.open('a'); assert.notEqual(t.now.chat[address.index], goal); assert.equal(findPost(t.now, address, goal), t.now.chat.findIndex(item => item.name === 'Oren'));
    t.now.chat.splice(findPost(t.now, address), 1); await assert.rejects(t.send(goal, address), /удалён.*оплату/);
});

test('A picture that is ready in another chat waits for its own one', async () => {
    const t = tavern(), goal = t.now.chat[2], address = addressOf(t.now, goal), placed = [], lost = [];
    const back = () => handOver({ ...t.tools, placed: index => placed.push(index), lost: error => lost.push(error.message) });
    t.open('b'); assert.deepEqual(await t.send(goal, address), { late: true }); assert.deepEqual(t.saved, []);
    await back(); assert.equal(t.kept.size, 1, 'not in a foreign chat');
    t.open('a'); await back(); assert.deepEqual(t.saved, [['a', 2, '/user/p.png']]); assert.deepEqual(placed, [2]); assert.equal(t.kept.size, 0);
    // the chat is left while the file is being saved
    await t.send(t.now.chat[1], addressOf(t.now, t.now.chat[1]), { persist: async src => { t.open('b'); return src; } }); assert.equal(t.kept.size, 1);
    t.open('a'); await Promise.all([back()]); await back(); assert.equal(t.saved.length, 2, 'once');
    // the same picture is never added twice, a deleted post is told about
    t.open('b'); await t.send(goal, address); t.open('a'); await back(); assert.equal(t.saved.length, 2);
    t.open('b'); await t.send(goal, address, { persist: async () => '/user/q.png' }); t.open('a'); t.now.chat.splice(2, 1); await back(); assert.equal(lost.length, 1); assert.equal(t.kept.size, 0);
    // another variant is on the screen: the picture goes to its own one
    const twin = post('Mira', 'new', 't3', { swipe_id: 1, swipes: ['three', 'new'], swipe_info: [{}, {}] }); assert.equal(findPost({ chat: [twin] }, address), 0);
});

test('A repeated picture is locked by its post, not by the number of the post', () => {
    const source = read('media-slots.js');
    const body = source.match(/const postIds = new WeakMap\(\);[\s\S]*?\n  }/)[0], now = { chat: [{}, {}, {}], chatId: 'a' }, lockOf = new Function('context', body + '; return lockOf;')(() => now);
    const lock = lockOf(2, 'snapshot'), other = lockOf(1, 'snapshot'); assert.notEqual(lock, other);
    now.chat.shift(); assert.equal(lockOf(1, 'snapshot'), lock); assert.equal(lockOf(0, 'snapshot'), other);
    assert.doesNotMatch(source, /\|\$\{index\}\|/);
});

test('An abandoned empty outfit leaves its collection too', () => {
    const cleaning = read('wardrobe-window.js').split("outfit.name === 'Новый образ') {")[1].slice(0, 260);
    assert.match(cleaning, /collections\) item\.outfits = item\.outfits\.filter/);
});

test('An error after the order does not promise that nothing was paid', () => withCard(async ({ progress, detail }) => {
    progress.submitted(); progress.fail(new Error('Сервис занят'));
    assert.equal(detail.textContent, 'Сервис занят');
}));

test('A picture that came by itself shows the way to it', () => withCard(async ({ progress, shown, press }) => {
    let went = 0; progress.complete('Изображение готово', 'Картинка стоит под своим постом.', { label: 'Показать', run() { went++; } });
    assert.deepEqual(shown(), ['Закрыть', 'Показать']); press('Показать'); assert.equal(went, 1);
}));

test('A waiting picture finds its post after a swipe, a continuation, an edit and a new name of the chat', async () => {
    const t = tavern(), goal = t.now.chat[2]; Object.assign(goal, { swipe_id: 0, swipes: ['three', 'four'], swipe_info: [{ send_date: 't3', extra: {} }, { send_date: 't8', extra: {} }] });
    const address = addressOf(t.now, goal), at = change => { const chat = JSON.parse(JSON.stringify(t.now.chat)); change(chat[2], chat); return findPost({ chat }, address); };
    assert.equal(at(post => { post.swipe_id = 1; post.mes = 'four'; post.send_date = 't8'; }), 2, 'turned to another variant');
    assert.equal(at(post => { post.mes = post.swipes[0] = 'three and more'; post.send_date = post.swipe_info[0].send_date = 't9'; }), 2, 'continued');
    assert.equal(at(post => { post.mes = post.swipes[0] = 'rewritten'; }), 2, 'edited');
    assert.equal(at((post, chat) => { chat.splice(2, 1); }), -1, 'deleted');
    const named = { chat: t.now.chat, chatId: 'a', chatMetadata: { integrity: 'm1' }, characters: t.now.characters, characterId: 0 }, own = addressOf(named, goal);
    assert.equal(isOpen({ ...named, chatId: 'renamed' }, own), true);
    assert.equal(isOpen({ ...named, chatId: 'branch', chatMetadata: { integrity: 'm1', main_chat: 'a' } }, own), false, 'a branch is another chat');
    assert.equal(isOpen({ ...named, chatId: 'other', chatMetadata: { integrity: 'm2' } }, own), false); assert.equal(isOpen({ ...named, chatId: 'other', chatMetadata: {} }, address), false, 'no mark is not a match');
});

test('A picture that comes while its chat is loading or opened again is not lost', async () => {
    const t = tavern(), goal = t.now.chat[2], address = addressOf(t.now, goal);
    const wasting = { publish: async (...args) => { if (!t.again) { t.again = true; t.open('a'); throw Error('Чат изменился'); } return t.tools.publish(...args); } };
    assert.equal((await t.send(goal, address, wasting)).index, 2, 'opened again while the picture was being added');
    t.now.chat.length = 0; assert.deepEqual(await t.send(goal, address, { persist: async () => '/user/r.png' }), { late: true }); assert.equal(t.kept.size, 1);
    const back = (more = {}) => handOver({ ...t.tools, ...more }); await back(); assert.equal(t.kept.size, 1, 'still loading');
    t.open('a'); const before = t.saved.length; await back(); assert.equal(t.saved.length, before + 1); assert.equal(t.kept.size, 0);
    // a real failure is not repeated for ever and does not stop the other pictures
    await assert.rejects(t.send(t.now.chat[2], address, { persist: async () => '/user/z.png', publish: async () => { throw Error('диск полон'); } }), /диск полон/);
    t.open('b'); for (const name of ['x', 'y']) await t.send(goal, address, { persist: async () => '/user/' + name + '.png' }); t.open('a');
    const warn = console.warn; console.warn = () => {}; try { await back({ publish: async (index, kind, item, made) => { if (item.src === '/user/x.png') throw Error('no'); return t.tools.publish(index, kind, item, made); } }); } finally { console.warn = warn; }
    assert.equal(t.saved.at(-1)[2], '/user/y.png'); assert.match(t.kept.get('sp_imagen_late_pictures_v1'), /x\.png/); assert.doesNotMatch(t.kept.get('sp_imagen_late_pictures_v1'), /y\.png/);
});

test('A repeated picture waits for its chat like a new one', () => {
    const slots = read('media-slots.js'), body = slots.split('async function regenerate(index, kind, overrideConfig = null)')[1].split('function tellFailure')[0];
    assert.match(body, /await deliverPicture\(\{/); assert.doesNotMatch(slots, /subscribe\('CHAT_CHANGED', \(\) => \{ for \(const \[lock/);
    assert.match(read('late-picture.js'), /withOperationDeadline\(\(\) => persist\(item\.src\), 60000/);
});
