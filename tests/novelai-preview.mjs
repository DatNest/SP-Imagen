import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultNovelAISettings, exactNovelAISettings, generateNovelAI, previewNovelAI } from '../novelai.js';

// The preview of the Studio must show what the request really carries: it is checked against the body sent.
async function sent(args) {
    const original = globalThis.fetch, calls = [];
    globalThis.fetch = async (url, options) => { calls.push(JSON.parse(options.body)); return { ok: true, headers: { get: () => 'application/json' }, json: async () => ({ images: [{ image: 'iVBORw0KGgo=' }] }) }; };
    try { await generateNovelAI(args); } finally { globalThis.fetch = original; }
    const body = calls.at(-1), caption = body.parameters.v4_prompt.caption, negative = body.parameters.v4_negative_prompt.caption;
    return { base: caption.base_caption, characters: caption.char_captions.map(one => one.char_caption), negative: negative.base_caption,
        negativeCharacters: negative.char_captions.map(one => one.char_caption), width: body.parameters.width, height: body.parameters.height, model: body.model };
}
const base = extra => ({ ...defaultNovelAISettings(), apiKey: 'TEST', neverSpendAnlas: false, model: 'nai-diffusion-4-5-full', ...extra });

test('the preview of NovelAI matches the request part by part, with the style, the quality and the whole negative', async () => {
    const settings = base({ qualityPreset: 'standard', ucPreset: 'light', negativePrompt: 'blurry, lowres | extra arms', mode: 'furry' });
    const args = { settings, prompt: 'balcony, sunset | 1girl, coffee | 1boy, coffee', style: 'watercolor, soft light', aspectRatio: '3:2', profileId: 'snapshot' };
    const seen = previewNovelAI(args), real = await sent(args);
    for (const key of ['base', 'characters', 'negative', 'negativeCharacters', 'width', 'height']) assert.deepEqual(seen[key], real[key], key);
    assert.match(seen.base, /^fur dataset, watercolor, soft light, balcony, sunset/);
    assert.equal(seen.characters.length, 2);
    assert.match(seen.negative, /blurry, lowres$/);
    assert.ok(seen.width > seen.height);
    assert.equal(seen.medium, false);
});

test('the V5 preview carries the complexity and the quality tags, Medium carries no negative', async () => {
    const v5 = base({ model: 'nai-diffusion-5-full', qualityPreset: 'light', complexity: 'high', negativePrompt: 'text' });
    const args = { settings: v5, prompt: 'a cat', style: '', aspectRatio: '1:1', profileId: 'snapshot' };
    const seen = previewNovelAI(args), real = await sent(args);
    assert.equal(seen.base, real.base);
    assert.match(seen.base, /high complexity/);
    assert.equal(seen.negative, real.negative);
    const medium = previewNovelAI({ ...args, settings: { ...v5, model: 'nai-diffusion-5-full-medium' } });
    assert.equal(medium.medium, true);
    assert.equal(medium.negative, '');
});

test('«Править целиком» sends the words as they are: no quality, no UC preset, no complexity, her own negative', async () => {
    const styled = base({ model: 'nai-diffusion-5-full', qualityPreset: 'standard', ucPreset: 'heavy', complexity: 'high', transparentBackground: true, negativePrompt: 'style negative' });
    const exact = exactNovelAISettings(styled, '  my negative | hands  ');
    const args = { settings: exact, prompt: 'my whole prompt | 1girl, red scarf', style: '', aspectRatio: '2:3', profileId: 'snapshot' };
    const seen = previewNovelAI(args), real = await sent(args);
    assert.equal(real.base, 'my whole prompt');
    assert.deepEqual(real.characters, ['1girl, red scarf']);
    assert.equal(real.negative, 'my negative');
    assert.deepEqual(real.negativeCharacters, ['hands']);
    assert.deepEqual(seen.negativeCharacters, real.negativeCharacters);
    assert.deepEqual(seen.base, real.base);
    assert.equal(exact.model, styled.model, 'the model and the size stay hers');
    assert.equal(exact.apiKey, 'TEST');
    assert.equal(styled.qualityPreset, 'standard', 'the saved settings are not touched');
});

test('«Править целиком» with a furry style: «fur dataset» she took out does not come back', async () => {
    const furry = exactNovelAISettings(base({ mode: 'furry', qualityPreset: 'standard' }), '');
    const args = { settings: furry, prompt: 'wolf, forest', style: '', aspectRatio: '1:1', profileId: 'snapshot' };
    const real = await sent(args);
    assert.equal(real.base, 'wolf, forest');
    assert.equal(previewNovelAI(args).base, real.base);
});

test('The preview tells how many heroes the model takes, as the request itself refuses more', async () => {
    const six = previewNovelAI({ settings: base({}), prompt: 'scene | a | b | c | d | e | f | g', aspectRatio: '2:3', profileId: 'snapshot' });
    assert.equal(six.limit, 6);
    assert.equal(six.characters.length, 7);
    await assert.rejects(sent({ settings: base({}), prompt: 'scene | a | b | c | d | e | f | g', aspectRatio: '2:3', profileId: 'snapshot' }), /до 6/);
    assert.equal(previewNovelAI({ settings: base({ model: 'nai-diffusion-5-full' }), prompt: 'x', aspectRatio: '2:3', profileId: 'snapshot' }).limit, 22);
});
