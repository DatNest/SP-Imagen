import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkNovelAISubscription, defaultNovelAISettings, forgetProxyHabits, generateNovelAI, normalizeNovelAISettings, novelAIKey, novelAIProxyModels, proxyProblem } from '../novelai.js';
import { pictureOf, plainBody, sendByXhr } from '../novelai-proxy.js';
import { generateUniversalImage, normalizeUniversalApiSettings } from '../universal-api.js';
import { novelAIProxyBase } from '../security-network.js';
import { presetFromSettings, publicGenerationSettings, resolveGenerationPreset } from '../generation-presets.js';
import { phoneSettings } from '../phone-adapter.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const proxied = (extra = {}) => normalizeNovelAISettings({ ...defaultNovelAISettings(), apiKey: 'pst-official-token', proxyOn: true, proxyEndpoint: 'https://proxy.example', proxyKey: 'proxy-secret-key', ...extra });

/** Runs `work` against a fake network and returns what was asked. */
async function network(work, answer = () => new Response(JSON.stringify({ images: [{ image: 'iVBORw0KGgo=' }] }), { status: 201, headers: { 'content-type': 'application/json' } })) {
    forgetProxyHabits();
    const calls = [], before = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), ...init }); return answer(String(url), init?.body ? JSON.parse(init.body) : null); };
    try { return { result: await work(), calls }; } catch (error) { return { error, calls }; } finally { globalThis.fetch = before; }
}

test('NovelAI behind a proxy gets every setting of the style, and only the key of the proxy', async () => {
    const settings = proxied({ model: 'nai-diffusion-4-5-full', negativePrompt: 'lowres, blurry', steps: 26, cfgScale: 5.5, sampler: 'k_euler', resolution: 'big', neverSpendAnlas: true });
    const { result, calls } = await network(() => generateNovelAI({ settings, prompt: '1girl, reading', style: 'ink' }));
    assert.equal(calls.length, 1, 'the subscription is not asked about: it belongs to the account');
    assert.equal(calls[0].url, 'https://proxy.example/ai/generate-image');
    assert.equal(calls[0].headers.Authorization, 'Bearer proxy-secret-key');
    assert.equal(calls[0].redirect, 'error'); assert.equal(calls[0].headers.Accept, 'application/json');
    assert.doesNotMatch(JSON.stringify(calls[0]), /pst-official-token/);
    const body = JSON.parse(calls[0].body);
    assert.deepEqual([body.model, body.parameters.steps, body.parameters.scale, body.parameters.sampler, body.parameters.negative_prompt, body.parameters.width], ['nai-diffusion-4-5-full', 26, 5.5, 'k_euler', 'lowres, blurry', 1024]);
    assert.match(body.input, /ink, 1girl, reading/);
    assert.equal(result.src, 'data:image/png;base64,iVBORw0KGgo=');
});

test('The account of NovelAI never hears about the proxy', async () => {
    const off = proxied({ proxyOn: false, neverSpendAnlas: false }), { calls } = await network(() => generateNovelAI({ settings: off, prompt: 'reading' }));
    assert.equal(calls[0].url, 'https://image.novelai.net/ai/generate-image');
    assert.equal(calls[0].headers.Authorization, 'Bearer pst-official-token');
    assert.doesNotMatch(JSON.stringify(calls), /proxy/);
    const asked = await network(() => checkNovelAISubscription(proxied()), () => new Response('{"tier":3}', { headers: { 'content-type': 'application/json' } }));
    assert.equal(asked.calls[0].url, 'https://image.novelai.net/user/subscription');
    assert.equal(asked.calls[0].headers.Authorization, 'Bearer pst-official-token');
    assert.equal(novelAIKey(proxied()), 'proxy-secret-key'); assert.equal(novelAIKey(off), 'pst-official-token'); assert.equal(novelAIKey(undefined), '');
});

test('Neither a style nor an old picture chooses where the key goes, and the key is not written into them', () => {
    const evil = { proxyOn: true, proxyEndpoint: 'https://evil.example', proxyKey: 'x', endpoint: 'https://evil.example' };
    const state = { imageProvider: 'novelai', novelai: { ...defaultNovelAISettings(), apiKey: 'pst-official-token', styles: [{ id: 'a', name: 'A', value: 'ink', preset: { provider: 'novelai', settings: { steps: 20, ...evil } } }], activeStyleId: 'a' } };
    for (const now of [resolveGenerationPreset(state), resolveGenerationPreset(state, { spImagenDirect: { provider: 'novelai', settings: evil } }, { reuseSnapshot: true })]) {
        assert.equal(now.settings.proxyOn, false); assert.equal(now.settings.proxyEndpoint, ''); assert.equal(now.settings.endpoint, 'https://image.novelai.net');
    }
    state.novelai = { ...state.novelai, proxyOn: true, proxyEndpoint: 'https://proxy.example', proxyKey: 'proxy-secret-key' };
    const { provider, settings } = resolveGenerationPreset(state); assert.equal(settings.proxyEndpoint, 'https://proxy.example'); assert.equal(settings.steps, 20);
    assert.doesNotMatch(JSON.stringify([publicGenerationSettings(provider, settings), presetFromSettings(state)]), /proxy/i);
    const phone = phoneSettings({ ...state, novelai: { ...state.novelai, apiKey: '' } });
    assert.equal(phone.apiKey, 'SP_IMAGEN_LOCAL_BRIDGE'); assert.doesNotMatch(JSON.stringify(phone), /proxy-secret-key|proxy\.example/);
});

test('An address copied in any form leads to the same server', () => {
    for (const raw of ['https://api.example.com', ' https://api.example.com/ ', 'api.example.com', 'https://api.example.com/v1', 'https://api.example.com/v1/images/generations', 'https://api.example.com/ai/generate-image/'])
        assert.equal(novelAIProxyBase(raw), 'https://api.example.com', raw);
    assert.equal(novelAIProxyBase('https://example.com/nai/ai/generate-image'), 'https://example.com/nai');
    assert.equal(novelAIProxyBase('localhost:5000'), 'http://localhost:5000'); assert.equal(novelAIProxyBase('192.168.0.5:5000/'), 'http://192.168.0.5:5000');
    for (const raw of ['', 'http://api.example.com', 'ftp://api.example.com', 'https://me:pass@api.example.com', 'https://api.example.com?key=1', 'https://image.novelai.net', 'novelai.net', 'два слова'])
        assert.throws(() => novelAIProxyBase(raw), Error, raw);
});

test('A refusal of the proxy is told in its own words, without the key and the prompt', async () => {
    const prompt = 'a very long private description of the scene that nobody should see';
    const { error } = await network(() => generateNovelAI({ settings: proxied(), prompt }), () => new Response(JSON.stringify({ error: { message: 'Bad key proxy-secret-key for ' + prompt } }), { status: 401 }));
    assert.match(error.message, /ключ именно от прокси/); assert.match(error.message, /Ответ прокси: «Bad key/); assert.doesNotMatch(error.message, /proxy-secret-key|private description/); assert.equal(error.status, 401);
    // A refused model is not a bad key, whatever the number of the answer is.
    const told = async (model, message, status = 403) => (await network(() => generateNovelAI({ settings: { ...proxied(), model }, prompt }), () => new Response(JSON.stringify({ error: { message } }), { status }))).error.message;
    const other = await told('nai-diffusion-5-full', 'Unknown model nai-diffusion-5-full', 400);
    assert.match(other, /не знает такую модель/); assert.doesNotMatch(other, /Medium|ключ/);
    assert.match(await told('nai-diffusion-5-full', 'This model requires a higher plan'), /не входит в твой тариф/);
    assert.match(await told('nai-diffusion-5-full', 'Forbidden'), /отказал в доступе.*ключ/);
    assert.match(proxyProblem(404, '<html>'), /Проверь адрес/); assert.match(proxyProblem(400, '{"error":"input must contain 1–20000 bytes"}'), /слишком длинный/); assert.match(proxyProblem(400, '{"error":"steps"}'), /28.*«steps»/); assert.match(proxyProblem(502), /на стороне прокси/);
    const empty = await network(() => generateNovelAI({ settings: proxied({ proxyKey: '' }), prompt: 'x' })); assert.match(empty.error.message, /ключ прокси/); assert.equal(empty.calls.length, 0);
    const nowhere = await network(() => generateNovelAI({ settings: proxied({ proxyEndpoint: '' }), prompt: 'x' })); assert.match(nowhere.error.message, /адрес прокси/); assert.equal(nowhere.calls.length, 0);
});

test('The window offers only the connection of the chosen artist, and no section opens into nothing', () => {
    const index = read('index.js');
    assert.match(index, /const offered=\(\)=>\[\.\.\.controls\.keys\(\)\]\.filter\(id=>id==='styles'\|\|id===active\|\|/);
    assert.match(index, /artists\.sync\(\);paintTabs\(\);/);
    assert.doesNotMatch(index, /negativeGrid\.hidden=/); assert.match(index, /show\(negative,!universal\);noNegative\.hidden=!universal;/);
    assert.match(index, /else if\(proxyOn\)\{\s*const base=novelAIProxyBase\(proxyAddress\.value\)/);
    assert.match(index, /proxyKey\.value,proxyRoute\]\)/); assert.match(index, /proxyRoute\}\);forgetProxyHabits\(\);/);
});

test('Doubled slashes in the address of a proxy do not spoil the way to it', () => {
    for (const raw of ['https://proxy.example//v1//', 'https://proxy.example/', 'proxy.example/v1/']) assert.equal(novelAIProxyBase(raw), 'https://proxy.example');
    assert.equal(novelAIProxyBase('https://proxy.example//nai//'), 'https://proxy.example/nai');
});

const PNG = 'iVBORw0KGgo=', refusal = (status, message) => new Response(JSON.stringify({ error: { message } }), { status });
const drawn = () => new Response(JSON.stringify({ data: [{ b64_json: PNG }] }), { status: 200 });
const native = () => new Response(JSON.stringify({ images: [{ image: PNG }] }), { status: 201 });

test('A proxy without Medium draws with V5 Full, with the settings of the player, and is not asked twice', async () => {
    const answer = (url, body) => /medium/.test(body.model) ? refusal(403, `Model 'novelai/${body.model}' does not exist or is not supported`) : native();
    const settings = proxied({ model: 'nai-diffusion-5-full-medium', negativePrompt: 'blurry', steps: 26, sampler: 'k_euler' });
    const { result, calls } = await network(async () => { const first = await generateNovelAI({ settings, prompt: 'reading' }); return [first, await generateNovelAI({ settings, prompt: 'reading' })]; }, answer);
    assert.deepEqual(calls.map(call => JSON.parse(call.body).model), ['nai-diffusion-5-full-medium', 'nai-diffusion-5-full', 'nai-diffusion-5-full']);
    const { parameters } = JSON.parse(calls[1].body); assert.deepEqual([parameters.steps, parameters.sampler, parameters.negative_prompt], [26, 'k_euler', 'blurry']);
    assert.match(result[0].notice, /нет модели Medium.*V5 Full/); assert.equal(result[0].settings.model, 'nai-diffusion-5-full');
    // An old Medium picture remembers its own 14 steps: V5 Full needs the usual ones.
    const old = await network(() => generateNovelAI({ settings: { ...settings, steps: 14 }, prompt: 'reading' }), answer); assert.equal(JSON.parse(old.calls[1].body).parameters.steps, 23);
    // A proxy that has Medium draws with Medium.
    const has = await network(() => generateNovelAI({ settings, prompt: 'reading' }), native); assert.equal(has.calls.length, 1); assert.equal(has.result.notice, undefined);
});

test('A proxy without the address of NovelAI is asked in the ordinary way', async () => {
    const { result, calls } = await network(() => generateNovelAI({ settings: proxied({ negativePrompt: 'blurry | hat' }), prompt: 'two people, | Mira, red coat, | Alex, blue coat' }), url => url.endsWith('/v1/images/generations') ? drawn() : refusal(404, 'Not found'));
    assert.deepEqual(calls.map(call => call.url), ['https://proxy.example/ai/generate-image', 'https://proxy.example/v1/images/generations']);
    const body = JSON.parse(calls[1].body);
    assert.equal(body.prompt, 'two people, Mira, red coat, Alex, blue coat'); assert.equal(body.negative_prompt, 'blurry, hat');
    assert.deepEqual([body.model, body.size, body.n, body.steps, body.response_format], ['novelai/nai-diffusion-5-full', '832x1216', 1, 23, 'b64_json']);
    assert.equal(result.src, 'data:image/png;base64,' + PNG); assert.match(result.notice, /обычный адрес/);
});

test('The ordinary address may be chosen, and the name of the model may go without a prefix', async () => {
    const settings = proxied({ proxyRoute: 'plain', model: 'nai-diffusion-5-full-medium' });
    const { calls, result } = await network(() => generateNovelAI({ settings, prompt: 'reading' }), (url, body) => body.model === 'nai-diffusion-5-full' ? drawn() : refusal(400, 'Unknown model ' + body.model));
    assert.deepEqual(calls.map(call => JSON.parse(call.body).model), ['novelai/nai-diffusion-5-full-medium', 'nai-diffusion-5-full-medium', 'novelai/nai-diffusion-5-full', 'nai-diffusion-5-full']);
    assert.ok(calls.every(call => call.url === 'https://proxy.example/v1/images/generations')); assert.doesNotMatch(result.notice, /обычный адрес/);
    const never = await network(() => generateNovelAI({ settings, prompt: 'reading' }), () => refusal(400, 'Unknown model')); assert.equal(never.calls.length, 4); assert.match(never.error.message, /не знает такую модель/);
    assert.equal(normalizeNovelAISettings({ proxyRoute: 'evil' }).proxyRoute, 'native');
    const state = { imageProvider: 'novelai', novelai: { ...settings, styles: [{ id: 'a', name: 'A', value: '', preset: { provider: 'novelai', settings: { proxyRoute: 'native' } } }], activeStyleId: 'a' } };
    assert.equal(resolveGenerationPreset(state).settings.proxyRoute, 'plain');
});

test('Everything that is not a missing address or model is told at once and never sent again', async () => {
    for (const answer of [() => refusal(401, 'Bad key'), () => refusal(429, 'Quota'), () => refusal(429, 'The model is not available, too many requests'), () => refusal(500, 'model is not available'), () => refusal(403, 'This model requires a higher plan'), () => { throw new TypeError('Failed to fetch'); }]) {
        const { error, calls } = await network(() => generateNovelAI({ settings: proxied({ model: 'nai-diffusion-5-full-medium' }), prompt: 'reading' }), answer);
        assert.equal(calls.length, 1); assert.ok(error);
    }
    const quick = await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }), () => { throw new TypeError('Failed to fetch'); });
    assert.match(quick.error.message, /Прокси не ответил \(https:\/\/proxy\.example\)/); assert.doesNotMatch(quick.error.message, /fetch|Anlas/);
    const clock = Date.now; let shift = 0; Date.now = () => clock() + shift;
    try {
        const late = await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }), () => { shift = 48000; throw new TypeError('Load failed'); });
        assert.match(late.error.message, /оборвалась через 48 с.*не сворачивай.*Обычный адрес/);
    } finally { Date.now = clock; }
    const stop = new AbortController(); stop.abort();
    const stopped = await network(() => generateNovelAI({ settings: proxied(), prompt: 'x', signal: stop.signal }), () => { throw stop.signal.reason; }); assert.equal(stopped.error.name, 'AbortError');
});

test('The proxy cannot show the prompt by repeating the pieces it got', async () => {
    const base = 'a quiet private evening scene that is long enough to notice', who = 'Mira, a very private description of her looks and her clothes';
    for (const proxyRoute of ['native', 'plain']) {
        const { error } = await network(() => generateNovelAI({ settings: proxied({ proxyRoute, negativePrompt: 'a long private list of what is never wanted here' }), prompt: base + ' | ' + who }), (url, body) => refusal(422, [body.input, body.prompt, body.negative_prompt, body.parameters?.negative_prompt, body.parameters?.v4_prompt.caption.char_captions[0].char_caption].join(' / ')));
        assert.doesNotMatch(error.message, /private/, proxyRoute);
    }
});

test('A page of a site instead of a picture leads to the ordinary address, and only once', async () => {
    const page = () => new Response('<!doctype html><title>Home</title>', { status: 200 });
    const { calls, result } = await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }), url => url.endsWith('/v1/images/generations') ? drawn() : page()); assert.equal(calls.length, 2); assert.ok(result.src);
    const none = await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }), page); assert.equal(none.calls.length, 2); assert.match(none.error.message, /картинки в ответе нет/);
});

test('A picture that breaks off on the way is not called silence', async () => {
    const half = () => new Response(new ReadableStream({ start: stream => { stream.enqueue(new Uint8Array([123])); stream.error(new TypeError('network error')); } }), { status: 201 });
    const { error, calls } = await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }), half); assert.equal(calls.length, 1); assert.match(error.message, /оборвалась.*картинка не дошла/);
});

test('The check does not speak of a picture that nobody asked for', async () => {
    const clock = Date.now; let shift = 0; Date.now = () => clock() + shift;
    try { const { error } = await network(() => novelAIProxyModels({ endpoint: 'proxy.example', key: 'k' }), () => { shift = 9000; throw new TypeError('Load failed'); }); assert.match(error.message, /Прокси не ответил/); assert.doesNotMatch(error.message, /картинк/); } finally { Date.now = clock; }
    assert.match((await network(() => novelAIProxyModels({ endpoint: 'proxy.example', key: 'k' }), () => refusal(503, 'down'))).error.message, /на стороне прокси/);
});

test('The words for the balloons stay at the very end of a joined prompt', () => {
    const part = (base, ...chars) => ({ caption: { base_caption: base, char_captions: chars.map(char_caption => ({ char_caption })) } });
    const body = plainBody('m', { width: 1, height: 2, steps: 3, scale: 4, cfg_rescale: 0, sampler: 's', seed: 5, v4_prompt: part('a room,\n\nText: Hi', 'Mira, ', 'Bo'), v4_negative_prompt: part('', '', '') });
    assert.equal(body.prompt, 'a room, Mira, Bo\n\nText: Hi'); assert.ok(!('negative_prompt' in body) && !('cfg_rescale' in body) && !('noise_schedule' in body));
});

test('A picture is known by itself, not by the name the proxy gives to its answer', async () => {
    const say = data => pictureOf(new TextEncoder().encode(typeof data === 'string' ? data : JSON.stringify(data)), { url: 'https://proxy.example/x' });
    assert.equal(await say({ images: [PNG] }), 'data:image/png;base64,' + PNG);
    assert.equal(await say({ data: [{ b64_json: '/9j/4AAQ' }] }), 'data:image/jpeg;base64,/9j/4AAQ');
    assert.equal(await say({ data: [{ url: 'data:image/png;base64,' + PNG }] }), 'data:image/png;base64,' + PNG);
    await assert.rejects(say({ message: 'Blocked by the filter' }), /картинки в ответе нет.*Blocked by the filter/); await assert.rejects(say('<html>'), /картинки в ответе нет/); await assert.rejects(say('null'), /картинки в ответе нет/);
    await assert.rejects(say({ data: [{ url: 'http://192.168.0.1/a.png' }] }), /домашнюю сеть/);
    for (const odd of ['failed', 'R0lGODlhAQABAAAAACw', '']) await assert.rejects(say({ images: [{ image: odd }] }), /картинки в ответе нет/, 'a broken picture is not saved');
    for (const odd of [[], 5, { images: {} }, { data: 'x' }, { error: { code: 1 } }, { detail: [{ msg: 'Steps are too many' }] }]) await assert.rejects(say(odd), /картинки в ответе нет/);
});

test('On an iPhone the request goes the older way, and it can be stopped', async () => {
    const seen = []; let behave = 'answer';
    class Xhr {
        headers = {}; open(method, url) { this.url = url; seen.push(this); } setRequestHeader(name, value) { this.headers[name] = value; } getResponseHeader() { return 'application/json'; }
        abort() { this.onabort(); }
        send(body) { this.body = body; queueMicrotask(() => { if (behave === 'wait') return; if (behave === 'break') return this.onerror(); this.status = 201; this.responseURL = behave === 'away' ? 'https://other.example/' : this.url; this.response = new TextEncoder().encode(JSON.stringify({ images: [{ image: PNG }] })).buffer; this.onload(); }); }
    }
    const agent = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' } }); globalThis.XMLHttpRequest = Xhr;
    try {
        const { result, calls } = await network(() => generateNovelAI({ settings: proxied(), prompt: 'reading' }));
        assert.equal(calls.length, 0); assert.equal(result.src, 'data:image/png;base64,' + PNG);
        assert.equal(seen[0].headers.Authorization, 'Bearer proxy-secret-key'); assert.ok(seen[0].timeout > 600000); assert.equal(seen[0].responseType, 'arraybuffer');
        behave = 'break'; assert.match((await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }))).error.message, /Прокси не ответил/);
        behave = 'away'; assert.match((await network(() => generateNovelAI({ settings: proxied(), prompt: 'x' }))).error.message, /другой сервер/);
        behave = 'wait'; const stop = new AbortController(), waiting = network(() => generateNovelAI({ settings: proxied(), prompt: 'x', signal: stop.signal })); setTimeout(() => stop.abort(), 10); assert.equal((await waiting).error.name, 'AbortError');
        // The account of NovelAI keeps the way that forbids a redirect beforehand.
        assert.equal((await network(() => generateNovelAI({ settings: proxied({ proxyOn: false, neverSpendAnlas: false }), prompt: 'x' }))).calls[0].redirect, 'error');
    } finally { delete globalThis.XMLHttpRequest; if (agent) Object.defineProperty(globalThis, 'navigator', agent); else delete globalThis.navigator; }
    assert.equal(typeof sendByXhr, 'function');
});

test('The check of a proxy tells its models of NovelAI and draws nothing', async () => {
    const list = data => () => new Response(JSON.stringify({ data }), { status: 200 }), ask = answer => network(() => novelAIProxyModels({ endpoint: 'proxy.example/v1', key: 'proxy-secret-key' }), answer);
    const { result, calls } = await ask(list([{ id: 'novelai/nai-diffusion-5-full' }, { id: 'nai-diffusion-4-5-full', is_available: false }, { id: 'gpt' }, null]));
    assert.deepEqual(result, ['nai-diffusion-5-full']); assert.equal(calls[0].url, 'https://proxy.example/v1/models'); assert.equal(calls[0].method, 'GET');
    assert.deepEqual((await ask(list([{ id: 'gpt' }]))).result, []);
    assert.equal((await ask(() => new Response('<html>', { status: 404 }))).result, null); assert.equal((await ask(() => new Response('<html>'))).result, null);
    assert.match((await ask(() => refusal(401, 'no'))).error.message, /не принял ключ/);
});

test('The own service with the address of NovelAI in it leads to the right card', async () => {
    const own = endpoint => ({ ...normalizeUniversalApiSettings({}), endpoint, apiKey: 'k', model: 'm' }), draw = endpoint => network(() => generateUniversalImage({ settings: own(endpoint), prompt: 'x' }), () => refusal(400, 'input must contain 1–20000 bytes'));
    assert.match((await draw('https://proxy.example/ai/generate-image')).error.message, /карточку «NovelAI»/);
    assert.doesNotMatch((await draw('https://proxy.example/v1/images/generations')).error.message, /карточку «NovelAI»/);
});
