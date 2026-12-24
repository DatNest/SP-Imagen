import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closetLooks, picturedNames, planReferences, referenceInstruction, referenceRoute } from '../image-references.js';
import { UNIVERSAL_PRESETS, generateUniversalImage, normalizeUniversalApiSettings, universalReferences } from '../universal-api.js';
import { dressedPeople, ensureCloset } from '../wardrobe-closet.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const jpeg = 'data:image/jpeg;base64,/9j/AAAA', other = 'data:image/jpeg;base64,/9j/BBBB', drawn = 'iVBORw0KGgo=';
const connection = (id, extra = {}) => ({ ...normalizeUniversalApiSettings(), ...UNIVERSAL_PRESETS[id]?.values, apiKey: 'test-key', ...extra });
const references = images => ({ images, instruction: 'Reference image 1: clothes that Mira wears.' });

/** Runs one request against a fake server and returns what the server got. */
async function send(settings, { images = null, answer = { data: [{ b64_json: drawn }] }, status = 200, prompt = '1girl | girl, Mira, red hair' } = {}) {
    const calls = [], before = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), ...init }); return new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } }); };
    try {
        const result = await generateUniversalImage({ settings, prompt, style: 'watercolor', aspectRatio: '2:3', references: images && references(images) });
        return { ...calls[0], calls, result };
    } finally { globalThis.fetch = before; }
}

test('Without photos every ready connection sends an ordinary JSON request', async () => {
    const openai = await send(connection('openai'));
    assert.equal(openai.url, 'https://api.openai.com/v1/images/generations');
    assert.deepEqual(JSON.parse(openai.body), { model: 'gpt-image-2.6-sunburst', prompt: 'watercolor, 1girl | girl, Mira, red hair', size: '832x1216', n: 1 });
    assert.equal(openai.headers.Authorization, 'Bearer test-key');
    const gemini = await send(connection('gemini'), { answer: { candidates: [{ content: { parts: [{ text: 'Here it is' }, { inlineData: { mimeType: 'image/jpeg', data: '/9j/CCCC' } }] } }] } });
    assert.equal(gemini.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent');
    assert.equal(gemini.headers['x-goog-api-key'], 'test-key');
    assert.equal(gemini.headers.Authorization, undefined);
    assert.deepEqual(JSON.parse(gemini.body).contents[0].parts, [{ text: 'watercolor, 1girl | girl, Mira, red hair' }]);
    assert.equal(gemini.result.src, 'data:image/jpeg;base64,/9j/CCCC', 'the picture is found in any part and keeps its real type');
});

test('An existing custom connection sends exactly what it sent before', async () => {
    const old = { ...normalizeUniversalApiSettings(), endpoint: 'https://proxy.test/v1/images/generations', apiKey: 'k', model: 'some-model' };
    const { url, body, headers } = await send(old, { images: [] });
    assert.equal(url, old.endpoint);
    assert.equal(body, JSON.stringify({ model: 'some-model', prompt: 'watercolor, 1girl | girl, Mira, red hair', size: '832x1216', n: 1, response_format: 'b64_json' }));
    assert.equal(headers['Content-Type'], 'application/json');
});

test('OpenAI gets photos as a form at /images/edits', async () => {
    const { url, body, headers, calls } = await send(connection('openai', { extraHeaders: '{"content-type":"application/json","X-Team":"a"}', bodyTemplate: '{"model":"{{model}}","prompt":"{{prompt}}","size":"{{size}}","response_format":"b64_json","n":1}' }), { images: [jpeg, other] });
    assert.equal(calls.length, 1);
    assert.equal(url, 'https://api.openai.com/v1/images/edits');
    assert.ok(body instanceof FormData);
    assert.deepEqual(Object.keys(headers).filter(key => /content-type/i.test(key)), []);
    assert.equal(headers['X-Team'], 'a');
    assert.equal(body.get('response_format'), null, 'GPT Image refuses this field');
    assert.match(body.get('prompt'), /^Reference image 1[\s\S]+\nwatercolor, 1girl/);
    const files = body.getAll('image[]');
    assert.deepEqual(files.map(file => [file.name, file.type]), [['reference-1.jpg', 'image/jpeg'], ['reference-2.jpg', 'image/jpeg']]);
    assert.deepEqual([...new Uint8Array(await files[0].arrayBuffer())].slice(0, 2), [0xff, 0xd8]);
});

test('Gemini, chat proxies and OpenRouter get photos inside the JSON', async () => {
    const answer = { choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,' + drawn } }] } }] };
    const gemini = JSON.parse((await send(connection('gemini'), { images: [jpeg] })).body).contents[0].parts;
    assert.deepEqual(gemini[0], { inlineData: { mimeType: 'image/jpeg', data: '/9j/AAAA' } });
    assert.match(gemini[1].text, /^Reference image 1/);
    const chat = await send(connection('chat', { endpoint: 'https://proxy.test/v1/chat/completions', model: 'nano-banana-pro' }), { images: [jpeg, other], answer });
    const content = JSON.parse(chat.body).messages[0].content;
    assert.deepEqual(content.map(part => part.type), ['text', 'image_url', 'image_url']);
    assert.equal(content[2].image_url.url, other);
    assert.equal(chat.result.src, 'data:image/png;base64,' + drawn);
    const router = await send(connection('openrouter'), { images: [jpeg] });
    assert.equal(router.url, 'https://openrouter.ai/api/v1/images');
    assert.deepEqual(JSON.parse(router.body).input_references, [{ type: 'image_url', image_url: { url: jpeg } }]);
});

test('A custom template may place the photos itself', async () => {
    const custom = connection('', { endpoint: 'https://odd.test/draw', model: 'odd', bodyTemplate: '{"text":"{{prompt}}","input":{"refs":"{{references}}","list":["{{references}}"]}}' });
    const full = JSON.parse((await send(custom, { images: [jpeg, other], prompt: 'sign with {{references}}' })).body);
    assert.deepEqual(full.input, { refs: [jpeg, other], list: [jpeg, other] });
    assert.match(full.text, /sign with \{\{references\}\}$/);
    assert.deepEqual(JSON.parse((await send(custom)).body).input, { list: [] }, 'an empty field is not sent');
});

test('The connection tells how many photos it takes', () => {
    const route = (id, extra) => { const { kind, limit, known } = universalReferences(connection(id, extra)); return [kind, limit, known]; };
    assert.deepEqual(route('openai'), ['edits', 10, true]);
    assert.deepEqual(route('openai', { model: 'dall-e-3' }), ['', 0, false]);
    assert.deepEqual(route('openai', { model: 'flux-1-kontext-pro' }), ['edits', 1, true]);
    assert.deepEqual(route('openai', { model: 'my-model' }), ['edits', 10, false]);
    assert.deepEqual(route('gemini'), ['gemini', 10, true]);
    assert.deepEqual(route('gemini', { model: 'gemini-2.5-flash-image' }), ['gemini', 3, true]);
    for (const [model, limit] of [['nano-banana', 3], ['google/nano-banana', 3], ['nano-banana-2', 10], ['nano-banana-pro', 10]])
        assert.equal(route('chat', { endpoint: 'https://p.test/v1/chat/completions', model })[1], limit, model);
    assert.deepEqual(route('openrouter'), ['images', 10, true]);
    assert.equal(referenceRoute({ endpoint: 'x', bodyTemplate: '{' }).kind, '');
    assert.equal(referenceRoute({ endpoint: 'https://a.test/draw', bodyTemplate: '{"prompt":"{{prompt}}"}' }).kind, '');
});

test('A refusal explains itself', async () => {
    await assert.rejects(send(connection('openai'), { images: [jpeg], status: 400, answer: { error: { message: 'Unknown parameter' } } }), /HTTP 400: Unknown parameter\. Вместе с запросом ушли фото-образцы \(1\)/);
    await assert.rejects(send(connection('openai'), { status: 400, answer: {} }), error => !/образц/.test(error.message));
    await assert.rejects(send(connection('gemini'), { answer: { candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [{ text: 'I cannot draw this.' }] } }] } }), /словами, а не картинкой: «I cannot draw this\. IMAGE_SAFETY»/);
});

// Who gets which photo ---------------------------------------------------------

const photo = 'user/images/sp-imagen-wardrobe/wear_abc12345.jpeg';
const state = { closet: { outfits: [
    { id: 'office', owner: 'c1', name: 'Офис', photo, pieces: [{ id: 'a', slot: 'outer', text: 'black tailored blazer', label: 'пиджак' }, { id: 'b', slot: 'top', text: 'white cotton shirt', label: 'рубашка' }], createdAt: 1, wornAt: 1, tryOns: {} },
    { id: 'plain', owner: 'c2', name: 'Без фото', photo: '', pieces: [{ id: 'c', slot: 'full', text: 'blue dress', label: 'платье' }], createdAt: 1, wornAt: 1, tryOns: {} },
], favourites: { c1: 'office', c2: 'plain' } } };
const closet = ensureCloset(state);
const people = [
    { key: 'c1', name: 'Мира Лес', aliases: ['Mira'], role: 'character', active: true, portrait: '/characters/mira.png' },
    { key: 'c2', name: 'Рита', aliases: ['Rita'], role: 'character', active: true, portrait: '/characters/rita.png' },
    { key: 'c3', name: 'Alex', aliases: [], role: 'persona', active: true, portrait: '' },
];
const dressed = dressedPeople({ closet, people });
const on = { sendPhotos: true, sendPortraits: true };

test('Photos are off until they are switched on', () => {
    assert.deepEqual([closet.options.sendPhotos, closet.options.sendPortraits], [false, false]);
    const looks = closetLooks({ dressed, records: [['Мира Лес', 'black tailored blazer, white cotton shirt']] });
    assert.deepEqual(planReferences({ looks, outfits: closet.outfits, people, pictured: ['Mira'], options: closet.options, limit: 10 }), []);
    const kept = ensureCloset({ closet: { ...closet, options: { sendPhotos: true, sendPortraits: 'yes' } } }).options;
    assert.deepEqual([kept.sendPhotos, kept.sendPortraits], [true, false]);
});

test('A photo follows the reviewed wardrobe text', () => {
    const looks = records => closetLooks({ dressed, records });
    assert.deepEqual(looks([['Mira', 'Black tailored blazer; jeans']]).map(look => [look.outfit, look.off]), [['office', ['b']]], 'a removed garment counts as taken off');
    assert.deepEqual(looks([['Мира Лес', 'red ball gown']]), [], 'a rewritten outfit does not bring the old photo');
    assert.deepEqual(looks([['Alex', 'white cotton shirt']]), []);
    assert.deepEqual(looks(new Map()), []);
});

test('Only pictured people get references, clothes before portraits, within the limit', () => {
    const looks = closetLooks({ dressed, records: [['Мира Лес', 'black tailored blazer'], ['Рита', 'blue dress']] });
    const prompt = 'two girls, talking about Alex | girl, Mira, red hair | girl, Rita, freckles\n\nText: hi | girl, Alex, x';
    assert.deepEqual(picturedNames(prompt), ['Mira', 'Rita']);
    const plan = limit => planReferences({ looks, outfits: closet.outfits, people, pictured: picturedNames(prompt), options: on, limit }).map(item => item.kind + ' ' + item.name);
    assert.deepEqual(plan(10), ['clothes Mira', 'portrait Mira', 'portrait Rita']);
    assert.deepEqual(plan(1), ['clothes Mira']);
    assert.deepEqual(plan(0), []);
    const alone = planReferences({ looks, outfits: closet.outfits, people, pictured: ['Rita'], options: { sendPhotos: true }, limit: 10 });
    assert.deepEqual(alone, [], 'an outfit without a photo and an absent person send nothing');
    assert.deepEqual(planReferences({ looks, outfits: [], people, pictured: ['Mira'], options: { sendPhotos: true }, limit: 10 }), [], 'the outfit was deleted');
    assert.deepEqual(planReferences({ looks: undefined, outfits: closet.outfits, people: [...people, people[0]], pictured: ['Mira'], options: on, limit: 10 }), [], 'two people with one name: no guessing');
});

test('Every photo is captioned in the order of sending', () => {
    const plan = [{ kind: 'clothes', name: 'Mira', worn: ['black tailored blazer'], off: ['white cotton shirt'], partial: true }, { kind: 'portrait', name: 'Rita\nX' }];
    const text = referenceInstruction(plan);
    assert.match(text, /Reference image 1: clothes that Mira wears \(black tailored blazer\)\./);
    assert.match(text, /do not draw: white cotton shirt\. The other clothes come from the description/);
    assert.match(text, /Reference image 2: portrait of Rita X\./);
    assert.ok(!text.includes('|'), 'the caption cannot look like a character section');
    assert.equal(referenceInstruction([]), '');
});

test('References are connected to posts, the phone, repeats and try-on', () => {
    const index = read('index.js');
    assert.match(read('runtime.js'), /config\.spImagenLooks=looks/);
    assert.match(read('phone-adapter.js'), /config\.spImagenLooks=looks/);
    assert.match(index, /closetLooks\(\{dressed:inEnglish\(dressedNow\(\{everyone:true\}\)\),records\}\)/);
    assert.match(index, /closetLooks\(\{dressed:inEnglish\(dressedNow\(\{everyone:true,until\}\)\),records\}\)/);
    assert.match(index, /loadReferences\(config,pictured,signal\)/);
    assert.match(read('wardrobe-window.js'), /drawImage\(tryOnPrompt\([^\n]+, signal, look, onStep\)/);
});
