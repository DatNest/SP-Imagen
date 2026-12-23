import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { untilStopped } from '../operation-timeout.js';
import { generateTextCompletion } from '../text-api.js';
import { deriveReviewMode, readReviewedWardrobe } from '../wardrobe-state.js';
import { sillyOutfits } from '../wardrobe-import.js';

const source = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
const piece = name => { const at = source.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm')); return source.slice(at, source.indexOf('\n}', at) + 2); };
const constants = source.split('\n').filter(line => /^\s*const RP_[A-Z_]+ *=/.test(line)).join('\n');
const clean = Function(constants + '\n' + piece('normalizePhoneMessages') + '\n' + piece('cleanRpVisualText') + '\nreturn cleanRpVisualText;')();

test('Reasoning that was opened twice and closed once does not take the story with it', () => {
    assert.equal(clean('<thinking>\n<thinking>plan</thinking>\nNora waits.'), 'Nora waits.');
    assert.equal(clean('<b>12:00</b> <thinking><thinking type="x">plan</thinking >Nora <i>waits</i>.'), '12:00 Nora waits.');
    assert.equal(clean('<think>a <think>b</think> c</think>Nora waits.'), 'Nora waits.', 'really nested reasoning is hidden whole');
    assert.equal(clean('<think>a</think>Nora waits.<think>more'), 'Nora waits.');
    assert.equal(clean('<think>a</think>Nora<think>b</think> waits.'), 'Nora waits.');
    assert.equal(clean('<thinking>Nora waits.'), 'Nora waits.');
});

test('The rating is guessed by the latest moment, records of clothes are read from any text', () => {
    const calm = 'She walks slowly across the room. '.repeat(600);
    assert.equal(deriveReviewMode('Adult content: scene. ' + calm), 'sfw');
    assert.equal(deriveReviewMode(calm + ' Adult content: scene.'), 'nsfw');
    const began = performance.now();
    assert.equal(readReviewedWardrobe(' '.repeat(60000) + 'x\n' + 'silk '.repeat(20000)).size, 0);
    assert.ok(performance.now() - began < 1000);
    const long = 'silk '.repeat(3000) + 'dress';
    const read = readReviewedWardrobe('  Nora_outfit : ' + long + '  \nblack boots\nMira outfit：red coat');
    assert.deepEqual([...read.keys()], ['Nora', 'Mira']); assert.ok(read.get('Nora').includes(long) && read.get('Nora').includes('black boots'));
});

test('Long names of moved outfits stay whole', () => {
    const name = 'Evening look ' + 'with a very long name '.repeat(12) + 'END', owner = 'Nora ' + 'of the northern house '.repeat(12) + 'END';
    const groups = sillyOutfits({ wardrobes: { [owner]: { bot: [{ id: 'a', name, description: 'red coat', addedAt: 1 }] } }, personaWardrobes: { ['persona:name:' + owner]: [{ id: 'b', name, description: 'blue coat', addedAt: 1 }] } });
    assert.deepEqual(groups.flatMap(group => group.items.map(item => item.name)), [name, name]);
    assert.ok(groups.some(group => group.role === 'persona' && group.owner === owner));
});

test('Waiting for the work of another picture ends when the player stops this one', async () => {
    const forever = new Promise(() => {}), stop = new AbortController(), wait = untilStopped(forever, stop.signal);
    stop.abort(new Error('stopped')); await assert.rejects(wait, /stopped/);
    await assert.rejects(untilStopped(forever, AbortSignal.abort(new Error('before'))), /before/);
    assert.equal(await untilStopped(Promise.resolve(5), new AbortController().signal), 5);
    assert.equal(await untilStopped(Promise.resolve(5)), 5);
    await assert.rejects(untilStopped(Promise.reject(new Error('own')), new AbortController().signal), /own/);
});

test('Stopping reaches the server even after the answer has begun', async () => {
    const old = globalThis.fetch, stop = new AbortController(); let seen;
    globalThis.fetch = async (url, options) => { seen = options.signal; return { ok: true, json: () => new Promise(() => {}) }; };
    try {
        const wait = generateTextCompletion({ mode: 'direct', endpoint: 'https://api.example/v1', approvedOrigin: 'https://api.example', apiKey: 'k', model: 'm', waitMinutes: null }, [{ role: 'user', content: 'hi' }], stop.signal, null);
        await new Promise(done => setTimeout(done, 20)); assert.equal(seen.aborted, false);
        stop.abort(new Error('stopped')); await assert.rejects(wait, /stopped/); assert.equal(seen.aborted, true);
    } finally { globalThis.fetch = old; }
});

test('A second picture does not hang on the translation of the first one', async () => {
    const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8'), at = index.indexOf('let translating=Promise.resolve();');
    const text = index.slice(at, index.indexOf('\n}', at) + 2), asked = [];
    const run = Function('untilStopped', 'untranslated', 'dressedNow', 'settings', 'wardrobe', text + '\nreturn translateCloset;')(untilStopped, () => ['пальто'], () => [], () => ({ closet: { words: {} } }), { translate: (texts, signal) => { asked.push(signal); return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })); } });
    const first = new AbortController(), second = new AbortController(), a = run({}, first.signal), b = run({}, second.signal);
    a.catch(() => {}); await new Promise(done => setTimeout(done, 10)); assert.equal(asked.length, 1);
    second.abort(new Error('second stopped')); await assert.rejects(b, /second stopped/);
    first.abort(new Error('first stopped')); await assert.rejects(a, /first stopped/);
    await new Promise(done => setTimeout(done, 10)); assert.equal(asked.length, 1, 'a stopped picture asks for nothing');
});
