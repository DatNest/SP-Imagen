import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkNovelAISubscription, defaultNovelAISettings, generateNovelAI, normalizeNovelAISettings, novelAIKey, proxyProblem } from '../novelai.js';
import { novelAIProxyBase } from '../security-network.js';
import { presetFromSettings, publicGenerationSettings, resolveGenerationPreset } from '../generation-presets.js';
import { phoneSettings } from '../phone-adapter.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const proxied = (extra = {}) => normalizeNovelAISettings({ ...defaultNovelAISettings(), apiKey: 'pst-official-token', proxyOn: true, proxyEndpoint: 'https://proxy.example', proxyKey: 'proxy-secret-key', ...extra });

/** Runs `work` against a fake network and returns what was asked. */
async function network(work, answer = () => new Response(JSON.stringify({ images: [{ image: 'iVBORw0KGgo=' }] }), { status: 201, headers: { 'content-type': 'application/json' } })) {
    const calls = [], before = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), ...init }); return answer(String(url)); };
    try { return { result: await work(), calls }; } catch (error) { return { error, calls }; } finally { globalThis.fetch = before; }
}

test('NovelAI behind a proxy gets every setting of the style, and only the key of the proxy', async () => {
    const settings = proxied({ model: 'nai-diffusion-4-5-full', negativePrompt: 'lowres, blurry', steps: 26, cfgScale: 5.5, sampler: 'k_euler', resolution: 'big', neverSpendAnlas: true });
    const { result, calls } = await network(() => generateNovelAI({ settings, prompt: '1girl, reading', style: 'ink' }));
    assert.equal(calls.length, 1, 'the subscription is not asked about: it belongs to the account');
    assert.equal(calls[0].url, 'https://proxy.example/ai/generate-image');
    assert.equal(calls[0].headers.Authorization, 'Bearer proxy-secret-key');
    assert.equal(calls[0].redirect, 'error');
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
    assert.match(proxyProblem(404, '<html>'), /\/ai\/generate-image/); assert.match(proxyProblem(400, '{"error":"steps"}'), /28.*«steps»/); assert.match(proxyProblem(502), /на стороне прокси/);
    const empty = await network(() => generateNovelAI({ settings: proxied({ proxyKey: '' }), prompt: 'x' })); assert.match(empty.error.message, /ключ прокси/); assert.equal(empty.calls.length, 0);
    const nowhere = await network(() => generateNovelAI({ settings: proxied({ proxyEndpoint: '' }), prompt: 'x' })); assert.match(nowhere.error.message, /адрес прокси/); assert.equal(nowhere.calls.length, 0);
});

test('The window offers only the connection of the chosen artist, and no section opens into nothing', () => {
    const index = read('index.js');
    assert.match(index, /const offered=\(\)=>\[\.\.\.controls\.keys\(\)\]\.filter\(id=>id==='styles'\|\|id===active\|\|/);
    assert.match(index, /artists\.sync\(\);paintTabs\(\);/);
    assert.doesNotMatch(index, /negativeGrid\.hidden=/); assert.match(index, /show\(negative,!universal\);noNegative\.hidden=!universal;/);
    assert.match(index, /else if\(proxyOn\)\{\s*const answer=await askServer\(novelAIProxyBase\(/);
});

test('Doubled slashes in the address of a proxy do not spoil the way to it', () => {
    for (const raw of ['https://proxy.example//v1//', 'https://proxy.example/', 'proxy.example/v1/']) assert.equal(novelAIProxyBase(raw), 'https://proxy.example');
    assert.equal(novelAIProxyBase('https://proxy.example//nai//'), 'https://proxy.example/nai');
});
