import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hideSecrets, isHomeHost, pictureLink } from '../security-network.js';
import { generateUniversalImage } from '../universal-api.js';
import { isAppleTouch, savePicture } from '../picture-save.js';
import { picturesInOtherChats } from '../post-picture-cleanup.js';
import { sillyImage } from '../wardrobe-import.js';
import { coverIdea, coverPrompt, ideaMessages, promptStamp, sceneOf } from '../wardrobe-collections.js';
import { CODE_PROMPT_DEFAULTS } from '../code-prompts.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const KEY = 'secret-key-0123456789', PROMPT = 'a girl in a red coat walks through the snowy old town at night';
const settings = { endpoint: 'https://api.example.com/v1/images/generations', apiKey: KEY, model: 'm' };
const PNG = 'iVBORw0KGgoAAAANSUhEUg==';

/** Runs one request with fake answers and returns what was asked. */
async function draw(answers, own = {}) {
    const calls = [], real = globalThis.fetch;
    globalThis.fetch = async (url, options) => { calls.push({ url: String(url), options }); const next = answers[calls.length - 1]; if (next instanceof Error) throw next; return next(); };
    try { return { calls, result: await generateUniversalImage({ settings: { ...settings, ...own }, prompt: PROMPT }) }; }
    catch (error) { return { calls, error }; }
    finally { globalThis.fetch = real; }
}
const json = (data, status = 200) => () => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const image = (type = 'image/png') => () => new Response(Buffer.from(PNG, 'base64'), { headers: { 'Content-Type': type } });

test('The key never follows a redirect, a link of the answer is opened without cookies and referrer', async () => {
    const { calls, result } = await draw([json({ data: [{ url: 'https://cdn.other.net/a.png' }] }), image()]);
    assert.match(result.src, /^data:image\/png;base64,/);
    assert.equal(calls[0].options.redirect, 'error'); assert.equal(calls[0].options.referrerPolicy, 'no-referrer');
    assert.equal(calls[1].url, 'https://cdn.other.net/a.png');
    assert.equal(calls[1].options.credentials, 'omit'); assert.equal(calls[1].options.referrerPolicy, 'no-referrer');
    assert.equal(calls[1].options.headers, undefined, 'no key for the site of the picture');
    assert.notEqual(calls[1].options.redirect, 'error', 'picture hosts redirect all the time');
    assert.match((await draw([new TypeError('Failed to fetch')])).error.message, /перенаправляет/);
});

test('A foreign service cannot send the browser into the home network', async () => {
    for (const url of ['http://127.0.0.1:8000/api/x', 'http://localhost/a.png', 'http://192.168.0.1/a.png', 'http://[::1]/a.png', 'http://router/a.png', 'http://2130706433/a.png']) {
        const { calls, error } = await draw([json({ data: [{ url }] }), image()]);
        assert.equal(calls.length, 1, url); assert.match(error.message, /домашнюю сеть/);
    }
    // A service at home may answer with its own links, also with short ones.
    const home = 'http://192.168.0.5:9000/v1/images';
    assert.equal(pictureLink('http://localhost:9000/a.png', home, 'http://127.0.0.1:8000'), 'http://localhost:9000/a.png');
    assert.equal(pictureLink('/files/a.png', home, 'http://127.0.0.1:8000'), 'http://192.168.0.5:9000/files/a.png');
    assert.throws(() => pictureLink('https://tavern.example.org/x.png', settings.endpoint, 'https://tavern.example.org'), /домашнюю сеть/);
    for (const bad of ['javascript:alert(1)', 'file:///c:/a.png', 'https://u:p@site.com/a.png', 'https://']) assert.throws(() => pictureLink(bad, settings.endpoint, ''), /неправильную ссылку/);
    for (const host of ['10.0.0.2', '172.16.1.1', '100.64.0.1', 'nas.local', '[fe80::1]']) assert.ok(isHomeHost(host), host);
    for (const host of ['172.32.0.1', '100.128.0.1', '11.0.0.1', 'api.openai.com', 'local.example.com', '[2606:4700::1]']) assert.ok(!isHomeHost(host), host);
});

test('Errors are shown whole, but without the key and the prompt', async () => {
    const long = 'Reason. '.repeat(200) + 'The end';
    const { error } = await draw([json({ error: { message: 'Bad key ' + KEY + ' for «' + PROMPT + '». ' + long } }, 400)]);
    assert.ok(!error.message.includes(KEY) && !error.message.includes(PROMPT)); assert.match(error.message, /HTTP 400: Bad key ••• .*The end/s);
    assert.match((await draw([json({ choices: [{ message: { content: 'I cannot draw: ' + PROMPT } }] })])).error.message, /I cannot draw: …/);
    assert.equal(hideSecrets('Authorization: Bearer abcdefgh12345 sk-abcdefghijklmnop'), 'Authorization: Bearer ••• •••');
    assert.equal(hideSecrets('a cat', { prompt: 'cat', keys: ['a', '', null] }), 'a cat', 'short words are left alone');
    assert.match(read('text-api.js'), /streaming: '\+hideSecrets\([^\n]+keys:\[settings\.apiKey\]/);
});

test('Only pictures that can be stored come in', async () => {
    for (const mime of ['png', 'jpeg', 'jpg', 'webp']) assert.equal((await draw([json({ data: [{ b64_json: 'data:image/' + mime + ';base64,' + PNG }] })])).result.src, 'data:image/' + mime + ';base64,' + PNG);
    for (const answer of [json({ data: [{ b64_json: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }] }), image('image/svg+xml')]) assert.match((await draw([answer])).error.message, /нельзя сохранить \(image\/svg\+xml\)/);
    assert.match((await draw([json({ data: [{ url: 'https://cdn.other.net/a.svg' }] }), image('image/svg+xml')])).error.message, /нельзя сохранить/);
    assert.equal(sillyImage({ base64: 'data:image/svg+xml;base64,PHN2Zz4=' }), '');
    assert.equal(sillyImage({ base64: 'data:image/png;base64,' + PNG }), 'data:image/png;base64,' + PNG);
    assert.match(read('media-slots.js'), /if\(safeUrl\(item\.src\)\)\{image\.src=item\.src;/);
});

test('An iPhone gets the share sheet, everybody else a download', async () => {
    const run = async ({ agent, can = true, share = async () => {}, type = 'image/jpeg' }) => {
        const log = [], link = { click: () => log.push('download ' + link.download), remove() {} };
        const host = { File, setTimeout: () => {}, URL: { createObjectURL: () => 'blob:x' }, document: { createElement: () => link, body: { appendChild() {} } },
            fetch: async () => new Response(Buffer.from(PNG, 'base64'), { headers: { 'Content-Type': type } }),
            navigator: { userAgent: agent, ...(can === null ? {} : { canShare: () => can }), share: async ({ files }) => { log.push('share ' + files[0].name + ' ' + files[0].type); await share(); } } };
        return [await savePicture('/a', 'ness-snapshot', host), ...log];
    };
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', stop = name => async () => { throw Object.assign(new Error('x'), { name }); };
    assert.deepEqual(await run({ agent: phone }), ['shared', 'share ness-snapshot.jpg image/jpeg']);
    assert.deepEqual(await run({ agent: phone, share: stop('AbortError') }), ['cancelled', 'share ness-snapshot.jpg image/jpeg']);
    assert.deepEqual(await run({ agent: phone, share: stop('NotAllowedError'), type: 'image/png' }), ['downloaded', 'share ness-snapshot.png image/png', 'download ness-snapshot.png']);
    for (const other of [{ agent: phone, can: null }, { agent: phone, can: false }, { agent: 'Mozilla/5.0 (Windows NT 10.0)' }, { agent: 'Mozilla/5.0 (Linux; Android 15)' }]) assert.deepEqual(await run(other), ['downloaded', 'download ness-snapshot.jpg']);
    assert.ok(isAppleTouch({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 })); assert.ok(!isAppleTouch({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 }));
    // The big picture lies in the page itself, not in the shadow of the viewer.
    assert.match(read('media-slots.js'), /stage\.append\(element\('slot'\),close\);[^\n]+node\.append\(image\);/);
});

test('A picture that a group or the chat it was made from still shows is kept', async () => {
    const file = n => '/user/images/sp-imagen/image_170000000000' + n + '.png';
    const solo = { 'Mira one': ['mark-1', 1], 'Mira one - Branch #1': ['mark-9', 2], 'Mira other': ['mark-2', 3] }, groups = { g1: ['mark-1', 4], g2: ['mark-5', 5] };
    const fetchImpl = async (path, options) => {
        const body = JSON.parse(options.body), say = ([integrity, n]) => JSON.stringify([{ chat_metadata: { integrity } }, { extra: { src: file(n) } }]);
        if (path === '/api/characters/chats') return { ok: true, json: async () => body.avatar_url === 'new.png' ? { error: true } : Object.entries(solo).map(([file_id, [integrity]]) => ({ file_id, chat_metadata: { integrity } })) };
        return { ok: true, text: async () => say(path === '/api/chats/get' ? solo[body.file_name] : groups[body.id]) };
    };
    const all = [1, 2, 3, 4, 5].map(file), base = { characterId: 0, characters: [{ avatar: 'mira.png' }], groups: [{ id: '7', members: ['mira.png', 'new.png'], chats: ['g1', 'g2'] }, { id: '8', members: ['oleg.png'], chats: ['g9'] }] };
    const kept = async context => [...await picturesInOtherChats(all, { context: { ...base, ...context }, fetchImpl, headers: {} })].sort();
    // The group was made of "Mira one": that chat and its branch are read, the unrelated one is not.
    assert.deepEqual(await kept({ groupId: '7', chatId: 'g1', chatMetadata: { integrity: 'mark-1' } }), [file(1), file(2), file(5)]);
    assert.deepEqual(await kept({ groupId: '7', chatId: 'g2', chatMetadata: { integrity: 'mark-5' } }), [file(1), file(2), file(4)], 'the mark may be in another chat of the group');
    assert.deepEqual(await kept({ chatId: 'Mira one' }), [file(2), file(4), file(5)]);
});

test('A long broken tag does not freeze the page, tags are found as before', () => {
    const line = read('runtime.js').match(/const tagPattern=(\/.+\/)g;/)[1], tags = new RegExp(line.slice(1, -1), 'g');
    const found = text => [...text.matchAll(tags)].map(match => match[0]), start = performance.now();
    assert.deepEqual(found('<' + 'a'.repeat(200000)), []);
    assert.ok(performance.now() - start < 1000, 'was 20 seconds');
    assert.deepEqual(found('a <b class="x>y">c</b> <br/> 1 < 2 > 0 <my-tag:a_1 hidden=\'>\'>'), ['<b class="x>y">', '</b>', '<br/>', '<my-tag:a_1 hidden=\'>\'>']);
});

test('Nothing the phone needs depends on https, and a hint never takes a tap away', () => {
    for (const file of ['runtime.js', 'library-runtime.js']) { assert.ok(!read(file).includes('anchor.onmouseenter')); assert.ok(read(file).includes('anchor.onpointerenter=byMouse(show)')); }
    assert.doesNotMatch(read('index.js') + read('media-slots.js') + read('phone-adapter.js'), /crypto\.randomUUID/);
});

test('The cover prompt of the author, the technical half around it, no limits of length', async () => {
    const gown = { id: 'g', name: 'Gown', pieces: [{ slot: 'full', text: 'red gown', label: '' }] }, base = CODE_PROMPT_DEFAULTS.wardrobe_cover;
    assert.match(base, /grand, dynamic, bold/); assert.match(base, /BANNED: generic pose/);
    for (const [key, text] of Object.entries(CODE_PROMPT_DEFAULTS)) if (key.startsWith('wardrobe_')) assert.doesNotMatch(text, /\d\s*[-–]\s*\d+\s+words/, key);
    const said = ideaMessages({ prompt: 'My own words.', name: 'Winter', outfits: [gown], outfit: gown })[0].content;
    assert.match(said, /^My own words\.\n\nHOW TO ANSWER\nReturn one JSON object/); assert.match(said, /ON THE COVER: Gown: red gown/); assert.doesNotMatch(said, /\d+ words/);

    const scene = 'from below, full body, 1.2::dramatic light::, reaching for a white stag, ' + 'gilded frame, '.repeat(300) + 'baroque';
    assert.equal(sceneOf('Here it is:\n```json\n' + JSON.stringify({ idea: 'Queen of {snow}', scene }) + '\n```'), scene);
    assert.equal(sceneOf('<think>{"scene":"wrong"}</think>{"idea":"x","scene":"right one"}'), 'right one');
    assert.equal(sceneOf('{"idea":"x","scene":"a \\"frozen\\" lake, tall pi'), 'a "frozen" lake, tall pi', 'an answer cut off by the limit');
    assert.equal(sceneOf('{"idea":"x","scene":"line one,\nline two"}'), 'line one,\nline two');
    assert.equal(sceneOf('{"scene":["a","b"]}'), 'a, b'); assert.equal(sceneOf('snowy forest'), 'snowy forest');
    const textApi = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' };
    assert.equal(await coverIdea({ name: 'Winter', outfits: [gown], outfit: gown, textApi, generate: async () => JSON.stringify({ idea: 'Ice', scene: 'from_below, frozen lake | stag' }) }), 'from below, frozen lake stag');

    // The camera of the scene is not argued with.
    for (const idea of ['full body, lake', 'from below, lake', 'low angle shot, lake', 'upper body']) assert.doesNotMatch(coverPrompt({ entry: { subject: 'girl' }, outfit: gown, idea }), /cowboy shot|uncluttered/, idea);
    assert.match(coverPrompt({ entry: { subject: 'girl' }, outfit: gown, idea: 'frozen lake' }), /cowboy shot/);
    assert.notEqual(promptStamp('a'), promptStamp('b')); assert.equal(promptStamp(base), promptStamp(base));
    assert.match(read('wardrobe-closet.js'), /ideaFrom: typeof raw\.ideaFrom/);
});
