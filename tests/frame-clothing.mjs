import test from 'node:test';
import assert from 'node:assert/strict';
import { frameWardrobe, frameSlots, framePrompt } from '../frame-clothing.js';
import { parseExperimentalDirector } from '../experimental-director.js';
import { fitsClothesToFrame, publicGenerationSettings, resolveGenerationPreset, normalizeStylePresets } from '../generation-presets.js';
import { defaultNovelAISettings, normalizeNovelAISettings } from '../novelai.js';

const BOOTS = 'white cotton shirt with rolled sleeves, blue jeans with frayed ankle hems, black leather boots with silver buckles and thick soles, thin gold necklace';
const upper = (wear, action) => frameWardrobe(wear, 'upper_front', action);

test('shoes leave a waist-up picture, trousers stay in one short phrase', () => {
    assert.equal(upper(BOOTS), 'white cotton shirt with rolled sleeves, blue jeans, thin gold necklace');
    assert.equal(frameWardrobe(BOOTS, 'upper_back'), upper(BOOTS));
    assert.equal(frameWardrobe(BOOTS, 'head'), 'white cotton shirt with rolled sleeves, thin gold necklace');
});

test('the whole figure and an unknown view change nothing', () => {
    for (const view of ['full_front', 'full_back', 'none', '', undefined, 'constructor', 'toString']) assert.equal(frameWardrobe(BOOTS, view), BOOTS);
    assert.equal(upper(''), '');
    assert.equal(upper(undefined), '');
});

test('a long dress keeps its colour, fabric and upper part', () => {
    assert.equal(upper('floor-length black velvet dress with sweetheart neckline and long fitted sleeves and deep thigh slit and small train'), 'black velvet dress with sweetheart neckline and long fitted sleeves');
    assert.equal(upper('long camel coat with wide lapels and two rows of brass buttons running down to the hem and deep back slit'), 'camel coat with wide lapels and two rows of brass buttons');
    assert.equal(upper('red silk gown falling to the floor'), 'red silk gown');
    assert.equal(upper('blue dress with satin hem with lace trim and pearl buttons'), 'blue dress with pearl buttons');
});

test('look-alike words do not remove the wrong garment', () => {
    for (const wear of ['boot-cut jeans', 'black stocking cap', 'black and white striped shirt', 'white blouse with black skirt', 'dress shirt', 'navy suit with white shirt', 'grey shirt with slit neckline', 'dress with embroidery from collar to hem', 'long-sleeved green dress']) assert.equal(upper(wear), wear);
    assert.equal(upper('black boots and white shirt and grey skirt'), 'white shirt and grey skirt');
    assert.equal(upper('dress shoes, white shirt'), 'white shirt');
});

test('a garment that touches shoes is not a shoe', () => {
    assert.equal(upper('grey cloak reaching his boots'), 'grey cloak');
    assert.equal(upper('red dress hiding her shoes'), 'red dress');
    assert.equal(upper('floor-length wide-leg jumpsuit reaching his boots'), 'jumpsuit');
    assert.equal(upper('dark trousers tucked into brown boots'), 'dark trousers');
    assert.equal(frameWardrobe('blue sweater covering her shorts', 'head'), 'blue sweater covering her shorts');
    assert.equal(upper('boot cut jeans, riding boots, suit with matching shoes'), 'boot cut jeans, suit');
    assert.equal(upper('denim jacket over floor-length white dress'), 'denim jacket over white dress');
    assert.equal(upper('floor-length wrap dress that ties at the waist'), 'wrap dress that ties at the waist');
});

test('an unknown garment never disappears, only its lower end', () => {
    for (const wear of ['white terry towel wrapped around the hips', 'striped ankle something', 'golden hakama', 'thigh holster', 'floor cushion print bolero']) assert.equal(upper(wear), wear);
    assert.equal(upper('golden hakama reaching the ankles'), 'golden hakama');
    assert.equal(upper('white toga falling to the floor'), 'white toga');
    assert.equal(upper('black coat over a turtleneck and dark trousers'), 'black coat over a turtleneck and dark trousers');
    assert.equal(upper('blue dress with lace trim and flared skirt'), 'blue dress with lace trim');
    const story = 'Wears a long gown. Her boots are by the door';
    assert.equal(upper(story), story);
});

test('places and distances are not feet', () => {
    for (const scene of ['busy train station', 'at the foot of the stairs', 'a car ten feet away', 'a block of flats', 'sofa, one knee up']) {
        assert.equal(slots({ scene, characters: [girl('upper_front', 'red gown with small train, black boots')] }).characters[0].wardrobe, 'red gown', scene);
    }
    const gown = 'red gown with small train';
    assert.equal(slots({ scene: 'hall', characters: [girl('upper_front', gown, 'holding the train of her gown')] }).characters[0].wardrobe, gown);
    assert.match(slots({ scene: 'full shot of a cafe' }).characters[0].wardrobe, /boots/);
});

test('odd values never break a picture', () => {
    for (const wear of [null, undefined, '', '   ', ',,,', ';;', '::', '{', '}}', '(boots', '|', 'and', 'with', 'with with boots and and', 'boots\nsocks']) assert.equal(typeof upper(wear), 'string', JSON.stringify(wear));
});

test('the switch belongs to NovelAI and is on by default', () => {
    const state = (imageProvider, extra) => ({ imageProvider, novelai: normalizeNovelAISettings({ ...defaultNovelAISettings(), ...extra }), naistera: {}, universalApi: {} });
    assert.equal(fitsClothesToFrame(state('novelai')), true);
    assert.equal(fitsClothesToFrame(state('naistera')), true);
    assert.equal(fitsClothesToFrame(state('universal')), false);
    for (const provider of ['novelai', 'naistera', 'universal']) assert.equal(fitsClothesToFrame(state(provider, { fitClothes: false })), false);
    assert.equal(normalizeNovelAISettings({ model: 'nai-diffusion-5-full' }).fitClothes, true, 'settings saved before the switch');
    const off = normalizeStylePresets(state('novelai', { fitClothes: false, styles: [{ id: 'a', name: 'A', value: 'ink' }], activeStyleId: 'a' }));
    const { provider, settings } = resolveGenerationPreset(off);
    assert.equal(fitsClothesToFrame(off), false, 'a style does not turn it on again');
    assert.ok(!('fitClothes' in publicGenerationSettings(provider, settings)), 'not stored with the picture');
});

test('sections of a prompt without slots stay apart', () => {
    const prompt = '1girl, 1boy, cafe | girl, Rita, [[NESS_VIS:rita:upper_front]]; black boots | boy, Alex, [[NESS_VIS:alex:upper_front]]; black boots';
    assert.equal(framePrompt(prompt, { wardrobe: ['black boots'] }), '1girl, 1boy, cafe, upper body | girl, Rita, [[NESS_VIS:rita:upper_front]] | boy, Alex, [[NESS_VIS:alex:upper_front]]');
});

test('a garment the action needs stays whole', () => {
    assert.equal(upper(BOOTS, 'kneeling to lace her boot'), 'white cotton shirt with rolled sleeves, blue jeans, black leather boots with silver buckles and thick soles, thin gold necklace');
    const gown = 'floor-length red dress with deep slit';
    assert.equal(upper(gown, 'lifting the hem with both hands'), gown);
    assert.equal(upper('blue jeans with ankle hems', 'hands in the pockets of the jeans'), 'blue jeans with ankle hems');
});

test('emphasis and notes about the condition are never cut open', () => {
    assert.equal(upper('{{black leather boots}}, 1.2::red coat with long slit::, 0.8::white socks::'), '1.2::red coat with long slit::');
    assert.equal(upper('{boots, red dress}'), '{boots, red dress}');
    assert.equal(upper('floor-length red dress (wet, torn sleeve), brown boots (muddy)'), 'red dress (wet, torn sleeve)');
    assert.equal(upper('floor-length red dress (torn at the hem)'), 'red dress');
});

test('Russian records lose only shoes', () => {
    assert.equal(upper('белая рубашка, чёрные ботинки, длинная юбка'), 'белая рубашка, длинная юбка');
    assert.equal(upper('платье и чёрные туфли'), 'платье и чёрные туфли');
});

test('a close-up of legs keeps the clothes, only what is on the head goes', () => {
    assert.equal(frameWardrobe('black hat, red dress, brown boots, round glasses', 'legs'), 'red dress, brown boots');
});

const girl = (view, wardrobe = BOOTS, action = 'smiling') => ({ subject: 'girl', name: 'Rita', appearance: view ? '[[NESS_VIS:rita:' + view + ']]' : 'short brown hair', wardrobe, action });
const slots = extra => frameSlots({ opening: 'single illustration', scene: 'sunlit cafe', characters: [girl('upper_front')], ...extra });

test('the camera is named when everybody is cropped and nobody has named it', () => {
    assert.equal(slots().opening, 'single illustration, upper body');
    assert.equal(slots({ characters: [girl('head')] }).opening, 'single illustration, portrait');
    assert.equal(slots({ characters: [girl('face'), { ...girl('upper_front'), name: 'Alex' }] }).opening, 'single illustration, upper body');
    for (const same of [{ opening: 'close-up' }, { scene: 'cafe, waist-up shot' }, { single: false }, { scene: 'Panel 1: cafe; Panel 2: street' }, { characters: [] }, { characters: [girl('upper_front'), girl('full_front')] }, { characters: [girl('upper_front'), girl('')] }, { characters: [girl('legs')] }]) {
        assert.equal(slots(same).opening, same.opening || 'single illustration', JSON.stringify(same));
    }
});

test('a director who contradicts itself is left alone', () => {
    const wide = slots({ scene: 'full body shot in a cafe' });
    assert.equal(wide.opening, 'single illustration');
    assert.equal(wide.characters[0].wardrobe, BOOTS);
    assert.doesNotMatch(slots({ scene: 'cafe with a full-length mirror' }).characters[0].wardrobe, /boots/);
    const two = slots({ scene: 'wide shot of a cafe', characters: [girl('upper_front'), girl('full_front')] });
    assert.doesNotMatch(two.characters[0].wardrobe, /boots/);
    assert.match(two.characters[1].wardrobe, /boots/);
});

test('people outside the library follow the camera words of a single picture', () => {
    assert.doesNotMatch(slots({ scene: 'cafe, waist-up two-shot', characters: [girl('')] }).characters[0].wardrobe, /boots/);
    assert.match(slots({ scene: 'cafe', characters: [girl('')] }).characters[0].wardrobe, /boots/);
    assert.match(slots({ scene: 'Panel 1: upper body; Panel 2: street', characters: [girl('')] }).characters[0].wardrobe, /boots/);
});

test('a cowboy shot ends at the thighs: shoes, socks and everything near the floor leave', () => {
    const wear = 'knee-length blue dress with satin hem, black lace stockings, white socks, brown boots';
    for (const same of [{ scene: 'cafe, cowboy shot' }, { opening: 'cowboy shot', scene: 'cafe' }, { scene: 'cafe, feet out of frame' }]) for (const view of ['', 'upper_front']) {
        const got = slots({ ...same, characters: [girl(view, wear)] });
        assert.equal(got.characters[0].wardrobe, 'blue dress with satin hem, black lace stockings');
        assert.equal(got.opening, same.opening || 'single illustration');
    }
    assert.equal(slots({ scene: 'cowboy shot', characters: [girl('upper_front', 'floor-length red gown with deep thigh slit and small train, straight-leg jeans with cuffed ankles')] }).characters[0].wardrobe, 'red gown with deep thigh slit, straight-leg jeans');
    assert.equal(slots({ scene: 'cowboy shot', characters: [girl('full_front', wear)] }).characters[0].wardrobe, wear);
});

test('the opening may name the framing with plain words', () => {
    for (const opening of ['close-up illustration', 'portrait, soft light', 'medium two-shot']) assert.doesNotMatch(slots({ opening, characters: [girl('')] }).characters[0].wardrobe, /boots/, opening);
    for (const same of [{ opening: 'illustration, portrait orientation' }, { scene: 'desk with a close-up of a letter' }, { scene: 'an old portrait on the wall' }]) assert.match(slots({ ...same, characters: [girl('')] }).characters[0].wardrobe, /boots/, JSON.stringify(same));
});

test('somebody else may need the boots too', () => {
    const helper = { subject: 'boy', name: 'Alex', appearance: '[[NESS_VIS:alex:upper_front]]', wardrobe: 'grey vest', action: "holding Rita's boots" };
    assert.match(slots({ characters: [girl('upper_front'), helper] }).characters[0].wardrobe, /boots/);
});

test('the structured director is framed before the prompt is built', () => {
    const raw = view => JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'single illustration', scene: 'sunlit cafe', borders: '', bubbles: [], characters: [girl(view)], lettering: [] });
    const close = parseExperimentalDirector(raw('upper_front'), { kind: 'snapshot', fitClothes: true }).config.prompt;
    assert.match(close, /single illustration, upper body/);
    assert.match(close, /; white cotton shirt with rolled sleeves, blue jeans, thin gold necklace; smiling$/);
    const full = parseExperimentalDirector(raw('full_front'), { kind: 'snapshot', fitClothes: true }).config.prompt;
    assert.ok(full.includes(BOOTS) && !/upper body/.test(full));
    assert.match(parseExperimentalDirector(raw('upper_front').replaceAll(BOOTS, 'black boots'), { kind: 'snapshot', fitClothes: true }).config.prompt, /\]\]; smiling$/);
    const off = parseExperimentalDirector(raw('upper_front'), { kind: 'snapshot' }).config.prompt;
    assert.ok(off.includes(BOOTS) && !/upper body/.test(off), 'the setting is off');
});

test('a prompt without slots: only phrases copied from the records are touched', () => {
    const prompt = '1girl, sunlit cafe | girl, Rita, [[NESS_VIS:rita:upper_front]]; ' + BOOTS + '; smiling, muddy boots by the door';
    assert.ok(framePrompt(prompt, { wardrobe: [BOOTS] }).includes('black leather boots'), 'the action needs them');
    const calm = prompt.replace(', muddy boots by the door', '');
    assert.equal(framePrompt(calm, { wardrobe: [BOOTS] }), '1girl, sunlit cafe, upper body | girl, Rita, [[NESS_VIS:rita:upper_front]]; white cotton shirt with rolled sleeves, blue jeans, thin gold necklace; smiling');
    assert.equal(framePrompt(calm, { wardrobe: [], single: false }), calm);
    const text = '\n\nText: Black boots, please';
    assert.ok(framePrompt(calm + text, { wardrobe: [BOOTS] }).endsWith('smiling' + text));
    assert.equal(framePrompt('a cat on a roof', { wardrobe: [BOOTS] }), 'a cat on a roof');
    assert.equal(framePrompt('', {}), '');
});

test('a very long record is handled at once', () => {
    const long = 'floor-length red dress with ' + 'pearl buttons and small hem and '.repeat(400) + 'lace';
    const start = performance.now();
    upper(long + ', ' + 'a'.repeat(20000) + ', ' + ' '.repeat(20000));
    assert.ok(performance.now() - start < 500);
});
