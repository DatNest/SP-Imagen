import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MINI_KINDS, NONE, NOW, OWN, isPinned, miniForArtist, miniPin, normalizeMiniStyles, personWords, setMiniPin, stateWithPin, withoutPerson } from '../mini-styles.js';
import { defaultCloset, ensureCloset, repairOutfits, tryOnPrompt } from '../wardrobe-closet.js';
import { resolveGenerationPreset } from '../generation-presets.js';

const preset = negativePrompt => ({ provider: 'novelai', settings: { model: 'nai-diffusion-5-full', negativePrompt } });
const state = (extra = {}) => ({ imageProvider: 'novelai', novelai: { apiKey: 'x', negativePrompt: 'common', activeStyleId: 'a', styles: [{ id: 'a', name: 'Чат', value: 'detailed eyes, ink', preset: preset('blurry') }, { id: 'b', name: 'Ногти', value: 'macro photo', preset: preset('person') }] }, universalApi: {}, ...extra });
const chosen = now => now.novelai.styles.find(style => style.id === now.novelai.activeStyleId);

test('nothing is pinned: the request stays as it was', () => {
    const closet = defaultCloset(), now = state();
    for (const kind of Object.keys(MINI_KINDS)) assert.equal(miniForArtist(closet, kind), null);
    assert.equal(stateWithPin(now, miniPin(closet, 'nails')), now); assert.equal(stateWithPin(now, undefined), now); assert.equal(isPinned(now, miniPin(closet, 'nails')), false); assert.ok(!isPinned(now, undefined));
});

test('a pinned style is taken with its own settings, the chat keeps its style', () => {
    const closet = defaultCloset(), now = state(); setMiniPin(closet, 'nails', { style: 'b' });
    const pinned = stateWithPin(now, miniForArtist(closet, 'nails'));
    assert.equal(chosen(pinned).value, 'macro photo'); assert.equal(resolveGenerationPreset(pinned, {}).settings.negativePrompt, 'person'); assert.equal(isPinned(now, miniPin(closet, 'nails')), true);
    assert.equal(now.novelai.activeStyleId, 'a'); assert.equal(miniForArtist(closet, 'dummy'), null, 'other kinds are not touched');
    // Another style in the chat, the nails keep theirs.
    now.novelai.activeStyleId = ''; assert.equal(chosen(stateWithPin(now, miniForArtist(closet, 'nails'))).id, 'b');
    // The style is deleted: the one of the chat again.
    now.novelai.activeStyleId = 'a'; now.novelai.styles.pop(); assert.equal(stateWithPin(now, miniForArtist(closet, 'nails')), now); assert.equal(isPinned(now, miniPin(closet, 'nails')), false);
});

test('without a style, and with words of its own', () => {
    const now = state(), bare = stateWithPin(now, { style: NONE }); assert.equal(chosen(bare), undefined);
    const own = stateWithPin(now, { style: OWN, value: ' soft macro ', negative: 'face' }); assert.equal(chosen(own).value, 'soft macro'); assert.equal(resolveGenerationPreset(own, {}).settings.model, 'nai-diffusion-5-full');
    assert.equal(now.novelai.styles.length, 2, 'the list of the player does not grow');
    // A service without a negative field reads it in the style.
    assert.equal(chosen(stateWithPin(state({ imageProvider: 'universal' }), { style: OWN, value: 'soft macro.', negative: 'face' })).value, 'soft macro. Avoid: face');
    assert.equal(chosen(stateWithPin(state({ imageProvider: 'universal' }), { style: OWN, value: '', negative: '' })).value, '');
});

test('the bag keeps what was chosen before this window appeared', () => {
    const closet = repairOutfits(ensureCloset({ closet: { ...defaultCloset(), mini: { tone: 'tan', style: 'b', model: 'nai-diffusion-5-full' }, miniStyles: undefined } }));
    assert.deepEqual(miniPin(closet, 'bag'), { style: 'b', model: 'nai-diffusion-5-full', value: '', negative: '' });
    setMiniPin(closet, 'bag', { style: OWN, value: 'x' }); assert.equal(closet.mini.style, OWN); assert.equal(closet.mini.tone, 'tan');
    assert.equal(miniPin(repairOutfits(ensureCloset({ closet: JSON.parse(JSON.stringify(closet)) })), 'bag').value, 'x');
});

test('long words are kept whole, and broken data does no harm', () => {
    const long = 'macro, '.repeat(9000), closet = defaultCloset(); setMiniPin(closet, 'nails', { style: OWN, value: long });
    assert.equal(miniPin(ensureCloset({ closet: JSON.parse(JSON.stringify(closet)) }), 'nails').value, long);
    for (const raw of [null, 5, [], 'x', { nails: 7, bag: null, dummy: { style: 4, value: {} } }]) for (const pin of Object.values(normalizeMiniStyles(raw))) assert.deepEqual(pin, { style: NOW, model: '', value: '', negative: '' });
});

test('words about a person are found, and only they are taken out', () => {
    const cases = [
        ['1.2::detailed eyes, beautiful face::, watercolor, {{1girl}}, artist:lips studio, no humans, -3::face, hands::, soft light', ['detailed eyes', 'beautiful face', '1girl'], 'watercolor, artist:lips studio, no humans, -3::face, hands::, soft light'],
        ['акварель, красивое лицо, мягкий свет', ['красивое лицо'], 'акварель, мягкий свет'],
        ['Soft oil painting. Detailed eyes and lips. Warm light.', ['Detailed eyes and lips'], 'Soft oil painting. Warm light.'],
        ['1.4::face, ink::, 1.1::ink, lips::', ['face', 'lips'], '1.4::ink::, 1.1::ink::'],
        ['year 2024, facet, surface light, handmade paper, expressive brushwork, глазурь, без лица', [], 'year 2024, facet, surface light, handmade paper, expressive brushwork, глазурь, без лица'],
        ['face', ['face'], ''], ['', [], ''],
    ];
    for (const [style, bad, clean] of cases) { assert.deepEqual(personWords(style), bad, style); assert.equal(withoutPerson(style), clean); assert.deepEqual(personWords(clean), []); }
});

test('a manicure says that nobody is there', () => {
    assert.match(tryOnPrompt({ entry: { base: '' }, outfit: { partial: false }, pieces: [{ id: 'n', slot: 'nails', text: 'cherry nails', label: 'x' }] }), /^6::nails::.*hands::, -9::face, body, hands::, /);
});

test('every drawing takes its own pin, and the request obeys it', () => {
    const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8'), index = read('index.js');
    assert.match(read('vanity-window.js'), /miniForArtist\(closet\(\), hands \? 'nails' : 'looks'\)/); assert.match(read('wardrobe-show.js'), /miniForArtist\(closet\(\), 'dummy'\)/); assert.match(read('vanity-bag-view.js'), /mini: \{ \.\.\.miniPin\(closet\(\), 'bag'\), square: true \}/);
    assert.match(index, /const state=mini\?stateWithPin\(settings\(\),mini\):settings\(\)/); assert.equal(index.match(/allowArtStyle:pinned\|\|/g).length, 2); assert.equal(index.match(/!ownWords ?&&/g).length, 2);
    // Only a square miniature leaves the format of the profile: the shape of a manicure does not change because of a pinned style.
    assert.match(index, /fixedRatio=mini\?\.square\?'style':/);
});
test('A way to draw is not a part of a body, and nothing is left to warn about after the button', () => {
    for (const calm of ['hand-drawn lines', 'hand painted', 'eye level view', 'eye-catching colours', 'handmade paper']) assert.deepEqual(personWords(calm), [], calm);
    assert.deepEqual(personWords('hands, hand-drawn lines, eyes'), ['hands', 'eyes']);
    for (const odd of ['1girl0.5::::', 'eyes\neyes1.3::::ink', '{{beautiful face}}, ink', '1.3::1girl0.5::::{ink']) assert.deepEqual(personWords(withoutPerson(odd)), [], odd);
    const at = performance.now(); withoutPerson('1'.repeat(20000)); withoutPerson('soft light, detailed eyes, '.repeat(4000)); assert.ok(performance.now() - at < 3000);
});

test('The open wardrobe learns about a new style of the chat at once, and only the words about the style change', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    const index = read('index.js'), at = index.indexOf('function refreshQuickStyleSwitch(){'), hook = index.slice(at, index.indexOf('\n}\n', at));
    assert.match(hook, /wardrobe\.restyled\(\);/, 'every saved setting passes here');
    const wardrobe = read('wardrobe-window.js'), from = wardrobe.indexOf('const restyled = '), told = wardrobe.slice(from, wardrobe.indexOf('\n    };\n', from));
    assert.match(told, /queueMicrotask\(/, 'after the saving, never in the middle of it');
    assert.match(told, /miniStyles\.fresh\(\)/);
    assert.doesNotMatch(told, /refresh\(\)|\.render\(/, 'a redrawn window would lose the place and the typed words');
    for (const name of ['vanity-window.js', 'vanity-bag-view.js', 'wardrobe-show.js']) assert.match(read(name), /kit\.miniStyles\.line\(/, name);
});
