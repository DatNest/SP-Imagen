import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainLetters, remembered, word } from '../word-test.js';
import { sanitizeStylePreset, normalizeNovelAISettings } from '../novelai.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (text, from, to) => { const at = text.indexOf(from); assert.notEqual(at, -1, from); return text.slice(at, text.indexOf(to, at)); };

test('Plain letters find the same words as all the letters of the world', () => {
    const source = 'бант|bows?(?!\\p{L})|жидк\\p{L}* (?:\\p{L}+ ){0,2}помад|cross(?!\\p{L}|-)', old = new RegExp('(?<![\\p{L}])(?:' + source + ')', 'giu'), now = word(source);
    assert.doesNotMatch(now.source, /\\p/);
    for (const text of ['Бант', 'банты и BOWS', 'rainbow', 'bowsy', 'жидкая матовая помада', 'ЖИДКАЯ ПОМАДА', 'criss-cross', 'cross-body', 'Ёбант', 'ßbow', 'ébow', 'їбант', '7bow', '_bow', '«бант»', 'elbow bow', ''])
        assert.deepEqual([...text.matchAll(now)].map(hit => [hit.index, hit[0]]), [...text.matchAll(old)].map(hit => [hit.index, hit[0]]), text);
    assert.equal(plainLetters('[\\p{L}-]+'), '[' + plainLetters('\\p{L}').slice(1, -1) + '-]+');
});

test('An answer is worked out once for the same question', () => {
    let asked = 0;
    const answer = remembered(piece => { asked++; return piece.text.length; }, piece => piece.text, 2);
    assert.equal(answer({ text: 'abc' }), 3); assert.equal(answer({ text: 'abc' }), 3); assert.equal(asked, 1);
    assert.equal(answer({ text: '' }), 0); assert.equal(answer({ text: '' }), 0); assert.equal(asked, 2);
    // The room is over: everything is forgotten and worked out again, the answer is still right.
    assert.equal(answer({ text: 'ab' }), 2); assert.equal(answer({ text: 'abc' }), 3); assert.equal(asked, 4);
});

test('Those who only read do not put the styles in order again, a restored copy is put in order', async () => {
    const code = cut(read('index.js'), 'let stored = null;', '\n/** The wardrobe alone.'), root = { k: { quick: 1 } };
    let whole = 0, contexts = 0;
    const { settingsNow, settled } = Function('context', 'EXTENSION_KEY', 'settings', code + '\nreturn { settingsNow, settled };')(() => { contexts++; return { extensionSettings: root }; }, 'k', () => { whole++; settled.add(root.k); return root.k; });
    assert.equal(settingsNow(), root.k); assert.equal(settingsNow(), root.k); assert.equal(settingsNow(), root.k);
    assert.equal(whole, 1); assert.equal(contexts, 1);
    root.k = { quick: 2 };
    assert.equal(settingsNow().quick, 2, 'the new object is seen at once'); assert.equal(whole, 2);
    await null; settingsNow(); assert.equal(contexts, 2, 'the next burst asks Tavern again');
    assert.match(read('index.js'), /exposePhoneSettings\(value\);\n    settled\.add\(value\);\n    return value;/);
});

test('A style keeps its fields and their order', () => {
    const preset = { provider: 'naistera', settings: { steps: 5, model: 'm', extra: 1 } };
    assert.deepEqual(sanitizeStylePreset(preset), { provider: 'naistera', settings: { model: 'm', steps: 5 } });
    assert.equal(sanitizeStylePreset(null), undefined); assert.equal(sanitizeStylePreset({ settings: 1 }), undefined);
    const [style, bare] = normalizeNovelAISettings({ styles: [{ id: 'a', name: ' N ', value: ' v ', preset }, null] }).styles;
    assert.deepEqual(style, { id: 'a', name: 'N', value: 'v', preset: { provider: 'naistera', settings: { model: 'm', steps: 5 } } });
    assert.equal(bare.name, 'Стиль 2'); assert.equal('preset' in bare, false); assert.equal('picture' in bare, false);
});

test('The chat is walked once, and Tavern is asked for its context once per painting', () => {
    const slots = read('media-slots.js'), posts = cut(slots, '  function paintPosts() {', '\n  }\n');
    assert.equal(posts.match(/chatElement\.querySelector/g).length, 1); assert.match(posts, /posts\.get\(String\(index\)\)/);
    let asked = 0;
    const run = Function('host', cut(slots, '  let painting=false,contextNow=null;', '  const STORE =') + cut(slots, '  let kindsNow=null;', '  const generationProfiles=') + 'return { context, painted, begin: () => { painting = true; } };')({ SillyTavern: { getContext: () => ({ n: ++asked }) } });
    run.context(); run.context(); assert.equal(asked, 2);
    run.begin(); assert.equal(run.context(), run.context()); assert.equal(asked, 3);
    run.painted(); assert.equal(run.context().n, 4, 'after the painting the chat may be another one');
    assert.match(slots, /try \{ paintPosts\(\); \} finally \{ painted\(\); \}/); assert.match(slots, /try \{ migrateLast\(\); \} finally \{ painted\(\); \}/);
});

test('a long post without a word about the clothes is read once, and every change of it is seen', async () => {
    const { wearIn } = await import('../wardrobe-story.js');
    const long = '<!-- a panel -->' + 'слово '.repeat(2000), message = { mes: long }, replace = String.prototype.replace;
    let read = 0;
    String.prototype.replace = function (...args) { if (this.length > 5000) read++; return replace.apply(this, args); };
    try {
        wearIn(message);
        const once = read;
        assert.ok(once > 0);
        for (let i = 0; i < 20; i++) assert.equal(wearIn(message).events.length, 0);
        assert.equal(read, once);
    } finally { String.prototype.replace = replace; }
    message.mes = long + '<!--[wear: Мира | куртка | off]-->';
    assert.equal(wearIn(message).events.length, 1);
    message.mes = long;
    assert.equal(wearIn(message).events.length, 0);
    message.mes = 'Без комментариев.';
    assert.equal(wearIn(message).events.length, 0);
    Object.assign(message, { mes: long + '<!--[wear: Мира | куртка | on]-->', swipes: ['a'], swipe_id: 1 });
    assert.equal(wearIn(message).events.length, 0, 'a swipe that is still being written');
    message.swipe_id = 0;
    assert.equal(wearIn(message).events[0].kind, 'on');
});

test('who is in the scene follows the scene, not the one before it', async () => {
    const { dressedPeople, ensureCloset } = await import('../wardrobe-closet.js');
    const state = { closet: { outfits: [{ id: 'o', name: 'Прогулка', owner: 'c1', pieces: [{ id: 'p', slot: 'top', text: 'white shirt', label: 'Рубашка' }] }], favourites: { c1: 'o' } } };
    ensureCloset(state);
    const people = [{ key: 'c1', card: 'c1', version: 'main', versions: [], name: 'Мира', aliases: [], role: 'character', inLibrary: true, active: false }];
    const who = scene => dressedPeople({ closet: state.closet, worn: {}, people, scene }).length;
    assert.deepEqual(['Мира вошла.', 'Нора вошла.', '', 'Мира вошла.', undefined, 'МИРА!'].map(who), [1, 0, 0, 1, 0, 1]);
});
