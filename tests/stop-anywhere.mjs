// Every request can be stopped, and the prompt of a stopped one opens again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findPost, markChat, markPost, sameChat } from '../picture-delivery.js';
import { readFileSync, readdirSync } from 'node:fs';
import { createSpImagenProgress } from '../progress-ui.js';
import { checkNovelAISubscription } from '../novelai.js';
import { ensureCloset } from '../wardrobe-closet.js';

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

test('A paid picture follows its post when the chat grows, posts above are deleted or the chat is read again', () => {
    const source = read('media-slots.js'), body = source.slice(source.indexOf('  const watched = new Map()'), source.indexOf('  // What is being drawn, by the post'));
    const post = { mes: 'here', send_date: '3' }, chat = [{ send_date: '1' }, { send_date: '2' }, post], now = { chat, chatId: 'a' };
    const postIds = new WeakMap([[post, 7]]), works = new Map([[post, new Map()]]);
    const api = new Function('context', 'markChat', 'markPost', 'sameChat', 'findPost', 'postIds', 'works', 'slotsOf', body + '; return { watched, whereIs, watchPost, forgetPost, followPosts };')(
        () => now, markChat, markPost, sameChat, findPost, postIds, works, () => null);
    api.watchPost(post); api.watchPost(post);
    chat.push({ mes: 'written meanwhile' }); assert.equal(api.whereIs(post), 2);
    chat.shift(); assert.equal(api.whereIs(post), 1);
    now.chatId = 'b'; chat.splice(0, 9, { mes: 'here', send_date: '9' }); api.followPosts(); assert.equal(api.whereIs(post), -1);
    now.chatId = 'a'; const back = { mes: 'here', send_date: '3' }; chat.splice(0, 9, { send_date: '2' }, back); api.followPosts();
    assert.equal(api.whereIs(post), 1); assert.equal(postIds.get(back), 7); assert.ok(works.has(back) && !works.has(post));
    api.forgetPost(post); assert.equal(api.watched.size, 1, 'the other picture of this post is still being drawn');
    api.forgetPost(post); assert.equal(api.watched.size, 0);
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
    assert.deepEqual(shown(), ['Закрыть', 'Показать']); press('Показать'); assert.equal(went, 1); progress.close();
}));
