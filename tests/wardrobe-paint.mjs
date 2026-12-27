import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPaint, framePaint, paintHead, paintKind, paintWords } from '../wardrobe-paint.js';
import { framePrompt, frameSlots, frameWardrobe } from '../frame-clothing.js';
import { parseVisionOutfit, visionMessages, needsTranslation } from '../wardrobe-vision.js';
import { closetNote, defaultCloset, englishPieces, ensureCloset, looksPartial, normalizePiece, rememberEnglish, tryOnPrompt, untranslated, wornText } from '../wardrobe-closet.js';
import { wardrobeCoverage } from '../wardrobe-state.js';
import { closetLooks, planReferences } from '../image-references.js';
import { grownOnly, mannequinPrompt, outfitColours } from '../wardrobe-collections.js';
import { guessSlot, matchGarment } from '../wardrobe-story.js';
import { nameOfPieces } from '../wardrobe-import.js';
import { clothesFor } from '../prompt-wardrobe.js';
import { parseExperimentalDirector } from '../experimental-director.js';

const LIPS = { id: 'l', slot: 'makeup', text: 'glossy deep berry lipstick with darker outline and soft blurred edges', brief: 'berry lipstick', label: 'Ягодная помада' };
const BLUSH = { id: 'b', slot: 'makeup', text: 'sheer peach blush with a lifted placement along the cheekbones', brief: '', label: 'Персиковые румяна' };
const NAILS = { id: 'n', slot: 'nails', text: 'long almond black nails with thin silver crescents', brief: 'black nails', label: 'Чёрные ногти' };
const DRESS = { id: 'd', slot: 'full', text: 'long green velvet dress', label: 'Платье' }, SHOES = { id: 's', slot: 'shoes', text: 'black ankle boots', label: 'Ботинки' };
const ALL = [DRESS, SHOES, LIPS, BLUSH, NAILS], WEAR = ALL.map(piece => piece.text).join(', '), WORDS = paintWords(ALL);
const slots = (frame, action = '', more = {}) => frameSlots({ opening: 'single illustration', scene: 'snowy bridge', frame, words: WORDS, characters: [{ name: 'Mira', appearance: '', action, wardrobe: WEAR }], ...more }).characters[0].wardrobe;

test('words that name make-up or nails, and look-alikes', () => {
    for (const text of ['matte red lipstick', 'black winged eyeliner with sharp tips', 'smoky brown eyeshadow and mascara', 'soft pink blush', 'красная матовая помада', 'тушь', 'тени для век', 'румяна', 'стрелки на глазах']) assert.equal(paintKind(text), 'makeup', text);
    for (const text of ['long black nails with gems', 'red nail polish', 'красные ногти', 'френч-маникюр', 'glossy toenails']) assert.equal(paintKind(text), 'nails', text);
    for (const text of ['white top with a lipstick print', 'blush pink dress', 'boots with silver nails', 'dress in soft blush', 'брюки со стрелками', 'тёмная куртка с тенью', 'тушёное', 'leather jacket', '', undefined, 'eyeshadow blue shirt', 'highlighter yellow vest']) assert.equal(paintKind(text), '', text);
    assert.equal(paintHead(LIPS.text), 'glossy deep berry lipstick');
    assert.equal(cleanPaint('nude pink lipstick, crisp edges'), 'beige pink lipstick and crisp edges');
});

test('the closer the camera, the more is said', () => {
    assert.equal(slots('portrait'), 'green velvet dress, ' + LIPS.text + ', ' + BLUSH.text);
    assert.equal(slots('portrait', 'resting her chin on her hand'), 'green velvet dress, ' + LIPS.text + ', ' + BLUSH.text + ', ' + NAILS.text);
    assert.equal(slots('upper body'), 'green velvet dress, berry lipstick, sheer peach blush, ' + NAILS.text);
    assert.equal(slots('cowboy shot'), 'long green velvet dress, berry lipstick, ' + NAILS.text);
    assert.equal(slots('full body'), 'long green velvet dress, black ankle boots, berry lipstick, ' + NAILS.text);
});

test('when nothing is known about the distance, everything stays in short words', () => {
    assert.equal(slots(''), 'long green velvet dress, black ankle boots, berry lipstick, sheer peach blush, ' + NAILS.text);
    assert.equal(slots('', '', { single: false, opening: 'comic page, 2 panels', scene: 'Panel 1: bridge; Panel 2: bridge' }), slots(''));
});

test('a detail shows only itself, a back shows no face', () => {
    assert.match(slots('detail', '', { scene: 'close view of her fingers on the key' }), /long almond black nails with thin silver crescents$/);
    assert.doesNotMatch(slots('detail', '', { scene: 'close view of her fingers on the key' }), /lipstick|blush/);
    assert.match(slots('detail', '', { scene: 'extreme close-up of her lips' }), /soft blurred edges/);
    const back = action => frameSlots({ scene: 'bridge', words: WORDS, characters: [{ name: 'Mira', appearance: '[[NESS_VIS:m:upper_back]]', action, wardrobe: WEAR }] }).characters[0].wardrobe;
    assert.doesNotMatch(back('walking away'), /lipstick|blush/);
    assert.match(back('looking over her shoulder'), /berry lipstick/);
    assert.equal(framePaint('red toenails', { view: 'head' }), '');
    assert.equal(framePaint('red toenails', { view: 'legs' }), 'red toenails');
});

test('what the story did to the make-up is not lost, and clothes are not touched', () => {
    assert.equal(framePaint(LIPS.text + ' (smeared)', { view: 'upper_front', words: WORDS }), 'berry lipstick (smeared)');
    assert.equal(framePaint(BLUSH.text + ' (washed off by tears)', { sure: true, words: WORDS }), 'sheer peach blush (washed off by tears)');
    assert.equal(framePaint('white shirt with rolled sleeves', { words: WORDS }), null);
    assert.equal(frameWardrobe('white shirt, matte red lipstick with crisp edges', ''), 'white shirt, matte red lipstick with crisp edges', 'without the new data nothing changes');
    assert.equal(slots('full body', '', { fit: false }), WEAR, 'the switch of the player is respected');
});

test('the two ways of a finished prompt use the short words too', () => {
    const director = frame => parseExperimentalDirector(JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'single illustration', scene: 'snowy bridge', borders: '', frame, characters: [{ subject: 'girl', name: 'Mira', appearance: 'brown hair', wardrobe: WEAR, action: 'smiling' }], lettering: [], bubbles: [] }), { kind: 'snapshot', fitClothes: true, paintWords: WORDS }).config.prompt;
    assert.match(director('full body'), /berry lipstick, long almond black nails with thin silver crescents/);
    assert.doesNotMatch(director('full body'), /blurred edges|blush/);
    assert.match(director('portrait'), /soft blurred edges/);
    const plain = framePrompt('1girl, full body, snowy bridge | girl, Mira, brown hair, ' + WEAR + ', smiling', { wardrobe: [WEAR], words: WORDS });
    assert.match(plain, /black ankle boots, berry lipstick, long almond black nails with thin silver crescents, smiling$/);
    const closet = { ...defaultCloset(), outfits: [{ id: 'o', owner: '', name: 'x', type: 'other', tryOns: {}, pieces: ALL }] }, person = { key: 'm', name: 'Mira', aliases: [] };
    const swapped = clothesFor({ closet, people: [person], outfitId: 'o', prompt: '1girl, full body, snowy bridge | girl, Mira, brown hair, red coat, smiling', map: { frame: 'full body' }, index: 0, now: 'red coat', fit: true });
    assert.equal(swapped.text, 'long green velvet dress, black ankle boots, berry lipstick, ' + NAILS.text);
});

test('one look at the photo gives both descriptions', () => {
    const answer = JSON.stringify({ name: 'Бал', type: 'formal', complete: true, items: [
        { slot: 'full', en: 'long green dress', ru: 'Платье', short: 'dress' }, { slot: 'makeup', en: LIPS.text, short: 'berry lipstick', ru: 'Помада' },
        { slot: 'makeup', en: BLUSH.text, short: '', ru: 'Румяна' }, { slot: 'acc', en: 'black nail polish', ru: 'Лак' }, { slot: 'eyes', en: 'matte, nude eyeshadow', ru: 'Тени' },
    ] });
    const { pieces, partial } = parseVisionOutfit(answer);
    assert.deepEqual(pieces.map(({ slot, brief }) => [slot, brief]), [['full', undefined], ['makeup', 'berry lipstick'], ['makeup', ''], ['nails', undefined], ['makeup', undefined]]);
    assert.equal(pieces[4].text, 'matte beige eyeshadow');
    assert.equal(partial, false);
    assert.deepEqual(parseVisionOutfit(answer, false).pieces.map(piece => piece.slot), ['full'], 'switched off');
    const text = (...args) => visionMessages('x', ...args)[0].content[0].text;
    assert.match(text('', 'MINE'), /^MINE[\s\S]*MAKE-UP AND NAILS/, 'a prompt of one\'s own reads make-up too');
    assert.doesNotMatch(text('', 'MINE', false), /MAKE-UP|slot: one of[^.]*makeup/);
    assert.equal(parseVisionOutfit('{"items":[{"slot":"makeup","en":"red lipstick","short":"red lips","ru":"Помада"}],"complete":true}').partial, true, 'make-up alone never replaces the clothes');
});

test('the pieces survive saving, and Russian words get one translation', () => {
    assert.deepEqual(normalizePiece(JSON.parse(JSON.stringify(LIPS))), LIPS);
    assert.deepEqual(normalizePiece({ ...BLUSH }).brief, '');
    assert.equal('brief' in normalizePiece({ ...DRESS, brief: 'dress' }), false);
    assert.equal('brief' in normalizePiece({ id: 'x', slot: 'makeup', label: 'помада' }), false);
    const closet = { ...defaultCloset(), outfits: [{ id: 'o', pieces: [{ id: 'x', slot: 'makeup', label: 'Помада', text: 'алая помада', brief: 'алая' }] }] };
    assert.deepEqual(untranslated(closet.outfits, {}), ['алая помада', 'алая']);
    assert.equal(needsTranslation([{ text: 'red lipstick', brief: 'алая' }]), true);
    assert.deepEqual([englishPieces(closet.outfits[0].pieces, { 'алая помада': 'scarlet lipstick', 'алая': 'scarlet lips' })[0]].map(({ text, brief }) => [text, brief]), [['scarlet lipstick', 'scarlet lips']]);
    rememberEnglish(closet, [['алая помада', 'scarlet lipstick'], ['алая', 'scarlet lips']]);
    assert.equal(closet.outfits[0].pieces[0].brief, 'scarlet lips');
    const state = { closet: { options: {} } };
    assert.equal(ensureCloset(state).options.readMakeup, true);
    state.closet.options.readMakeup = false;
    assert.equal(ensureCloset(state).options.readMakeup, false);
});

test('make-up covers nobody: with the clothes off the chat keeps telling about them', () => {
    const outfit = { partial: false, pieces: ALL };
    assert.equal(wornText(outfit, [LIPS], 'white shirt, blue jeans'), LIPS.text + ', white shirt, blue jeans');
    assert.equal(wornText(outfit, [LIPS], 'white shirt, pink lipstick'), LIPS.text + ', white shirt', 'one lipstick at a time');
    assert.equal(wornText(outfit, [LIPS], undefined), LIPS.text);
    assert.equal(wornText(outfit, [LIPS], 'no clothing'), 'no clothing, ' + LIPS.text);
    assert.equal(wornText({ ...outfit, partial: true }, [LIPS], undefined), LIPS.text + ', simple matching top, simple matching bottoms');
    assert.equal(wornText(outfit, ALL, 'white shirt'), WEAR);
    assert.deepEqual(wardrobeCoverage('white shirt, blue jeans, red lipstick'), { upper: 'covered', lower: 'covered' });
    assert.deepEqual(wardrobeCoverage('black boots, red lipstick with crisp edges (smeared)'), wardrobeCoverage('black boots'));
    assert.deepEqual(wardrobeCoverage('red lipstick'), { upper: 'unknown', lower: 'unknown' });
    assert.deepEqual(wardrobeCoverage('no clothing, red lipstick'), { upper: 'uncovered', lower: 'uncovered' });
    assert.equal(looksPartial('casual', [LIPS, NAILS]), true);
    assert.equal(looksPartial('casual', [DRESS, LIPS]), false);
    const note = (pieces, off = []) => closetNote([{ person: { name: 'Mira' }, outfit, pieces, off }], { log: true });
    assert.match(note([DRESS, LIPS]), /Mira is wearing: Платье; make-up and nails: Ягодная помада/);
    assert.match(note([LIPS], [DRESS]), /Mira has taken everything off; make-up and nails: Ягодная помада; not worn now: Платье/);
    assert.match(note([], [DRESS]), /Mira has taken everything off; not worn now: Платье/);
    assert.match(note([LIPS]), /Mira has this make-up and nails: Ягодная помада/);
});

test('photos, mannequins and try-ons', () => {
    const outfit = { id: 'o', photo: 'p', partial: false, pieces: ALL, type: 'formal' }, person = { name: 'Mira', aliases: [] };
    assert.equal(closetLooks({ dressed: [{ person, outfit, pieces: [LIPS] }], records: [['Mira', LIPS.text]] }).length, 0, 'the photo would dress her again');
    const [look] = closetLooks({ dressed: [{ person, outfit, pieces: [DRESS, LIPS] }], records: [['Mira', DRESS.text + ', ' + LIPS.text]] });
    const [plan] = planReferences({ looks: [look], outfits: [outfit], people: [], pictured: ['Mira'], options: { sendPhotos: true }, limit: 3 });
    assert.deepEqual([plan.worn, plan.off], [[DRESS.text], [SHOES.text]]);
    assert.doesNotMatch(mannequinPrompt({ outfit }), /lipstick|blush|nails/);
    assert.equal(grownOnly({ pieces: [{ slot: 'makeup', text: 'nude lipstick', label: 'помада' }] }), false);
    assert.deepEqual([...outfitColours({ pieces: [SHOES, { slot: 'makeup', text: 'red lipstick', label: 'красная помада' }] })], ['black']);
    const tryOn = pieces => tryOnPrompt({ entry: { subject: 'girl', base: 'brown hair' }, outfit, pieces });
    assert.match(tryOn(ALL), /full body[\s\S]*black ankle boots, berry lipstick, sheer peach blush, long almond black fingernails with thin silver crescents$/);
    assert.match(tryOn([LIPS, NAILS]), /portrait, close-up, looking at viewer[\s\S]*soft blurred edges[\s\S]*plain white t-shirt$/);
    assert.equal(nameOfPieces([LIPS, DRESS]), 'Платье');
});

test('the story finds the lipstick it speaks about', () => {
    assert.equal(guessSlot('smeared red lipstick'), 'makeup');
    const liner = { id: 'e', slot: 'makeup', text: 'black winged eyeliner', label: 'Чёрные стрелки' };
    assert.equal(matchGarment('berry lipstick', [liner, LIPS, NAILS])?.id, 'l');
    assert.equal(matchGarment('black eyeliner', [NAILS, LIPS, liner, SHOES])?.id, 'e');
});
