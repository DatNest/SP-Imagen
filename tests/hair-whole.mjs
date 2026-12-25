import test from 'node:test';
import assert from 'node:assert/strict';
import { NAILS_NEGATIVE, farPieces, fromBehind, lookPictures, normalizeLook, skinOf, tryOnPrompt } from '../wardrobe-closet.js';
import { readFileSync } from 'node:fs';
import { framePaint, hairLength, hasFar, onlyFringe, onNails, paintKind, paintWords } from '../wardrobe-paint.js';
import { restyleEntry } from '../wardrobe-hair.js';
import { needsTranslation } from '../wardrobe-vision.js';
import { parseLook } from '../vanity-model.js';
import { resolveCodePrompt } from '../code-prompts.js';

const hair = text => ({ id: text, slot: 'hair', text, label: text });
const BRAID = { ...hair('long fishtail braid with a black velvet ribbon and small white flowers'), brief: 'long braid' };
const NAILS = { id: 'n', slot: 'nails', text: 'long almond glossy cherry nails with thin gold lines', label: 'x', brief: '' };
const LIPS = { id: 'l', slot: 'makeup', text: 'glossy berry lipstick with darker outline', label: 'x', brief: 'berry lipstick' };
const entry = { name: 'Mira', base: 'long brown hair, green eyes', subject: 'girl' };
const draw = (pieces, behind = false) => tryOnPrompt({ entry, outfit: { partial: false }, pieces, behind });

test('hair and nails are told in full from any distance, make-up keeps its short words', () => {
    assert.deepEqual(farPieces([BRAID, NAILS, LIPS]).map(piece => piece.text), [BRAID.text, NAILS.text, 'berry lipstick']);
    const words = paintWords([BRAID, NAILS, LIPS]);
    for (const view of ['', 'upper_front', 'thighs', 'full_front', 'full_back']) assert.equal(framePaint(BRAID.text, { view, sure: true, words }), BRAID.text, view);
    // An empty short text used to mean "not drawn from afar". For the nails it means nothing any more.
    for (const view of ['', 'upper_front', 'thighs', 'full_front']) assert.equal(framePaint(NAILS.text, { view, sure: true, words }), NAILS.text, view);
    assert.equal(framePaint(BRAID.text, { view: 'legs', words }), ''); assert.equal(framePaint(NAILS.text, { view: 'head', words }), '');
    assert.equal(framePaint(LIPS.text, { view: 'full_front', sure: true, words }), 'berry lipstick');
    assert.deepEqual(['hair', 'nails', 'makeup', 'own-1'].map(hasFar), [false, false, true, true]);
    assert.ok(draw([{ id: 'd', slot: 'full', text: 'red dress', label: 'x' }, BRAID, NAILS]).endsWith(['red dress', BRAID.text, NAILS.text].join(', ')));
});

test('the frame of the portrait is as tall as the hair is long', () => {
    for (const [text, card, want] of [
        ['low messy bun', 'long hair', ''], ['short bob cut', 'long hair', ''], ['blunt bangs', 'short black hair', ''], ['loose waves', 'brown hair, long legs', ''], ['', '', ''],
        ['fishtail braid', 'short hair', 'long'], ['twin tails', '', 'long'], ['loose waves', 'long brown hair', 'long'], ['blunt bangs', 'She has waist-length hair.', 'long'],
        ['ankle-length loose waves', '', 'floor'], ['loose waves', 'floor-length white hair', 'floor'],
    ]) assert.equal(hairLength([hair(text)], card), want, text + ' | ' + card);
    assert.match(draw([hair('low messy bun')]), /portrait, close-up, looking at viewer/);
    assert.match(draw([BRAID]), /1girl, upper body, looking at viewer/); assert.doesNotMatch(draw([BRAID]), /close-up/);
    assert.match(draw([hair('ankle-length loose waves')]), /full body, standing[\s\S]*plain long trousers/);
});

test('from behind: the back of the head, no fringe, and nothing else is turned', () => {
    const back = draw([BRAID, hair('wispy curtain bangs')], true);
    assert.match(back, /upper body, from behind, facing away/); assert.doesNotMatch(back, /looking at viewer|bangs/); assert.ok(back.includes(BRAID.text));
    assert.match(draw([NAILS], true), /^hand focus/); assert.doesNotMatch(draw([LIPS], true), /behind/);
});

test('the view from behind lies beside the portrait and can hang on the shelf', () => {
    const person = { key: 'mira' }, file = name => 'user/images/sp-imagen-wardrobe/wear_' + name + '.png';
    const look = normalizeLook({ id: 'h', kind: 'hair', cover: 'back', pieces: [BRAID], tryOns: { mira: file('front01'), [fromBehind('mira')]: file('back01') } });
    if (!Object.keys(look.tryOns).length) assert.fail('the paths of the test are not those of the wardrobe');
    const all = lookPictures(look, person, []);
    assert.deepEqual([all.portrait, all.back, all.hung], [file('front01'), file('back01'), file('back01')]);
    assert.equal(lookPictures(look, { key: 'other' }, []).back, '');
});

test('unusual words about the length', () => {
    for (const [text, card, want] of [
        ['half-up bun with ribbon', 'long brown hair', 'long'], ['space buns with long loose hair', '', 'long'], ['low bun with a long braid wrapped around it', 'long hair', ''],
        ['loose_waves', 'long_brown_hair', 'long'], ['shoulder-length waves', '', 'long'], ['long side-swept bangs', 'short black hair', ''], ['loose waves', 'hair reaching just past the shoulders', 'long'],
        ['loose waves', 'long legs and short brown hair', ''], ['long hair and blunt bangs', '', 'long'], ['long bob cut', '', ''],
    ]) assert.equal(hairLength([hair(text)], card), want, text + ' | ' + card);
    assert.equal(hairLength([hair('long high ponytail'), hair('short blunt bangs')], ''), 'long', 'a short fringe does not cut the tail');
    assert.deepEqual(['blunt bangs', 'long hair and blunt bangs', 'low bun with bangs'].map(text => onlyFringe(hair(text))), [true, false, false]);
    assert.equal(onlyFringe({ slot: 'hair', text: 'чёлка', label: 'чёлка' }), true);
    // Half of the hair is still down, so the card keeps its length.
    assert.equal(restyleEntry({ base: 'long brown hair, slim' }, [hair('half-up bun')]).base, 'long brown hair, slim');
    assert.equal(restyleEntry({ base: 'long brown hair, slim' }, [hair('low bun')]).base, 'brown hair, slim');
    // The braid of the card may not stay beside the loose hair that is worn now.
    assert.doesNotMatch(restyleEntry({ base: 'brown hair in a braid, slim' }, [hair('long straight hair and blunt bangs')]).base, /braid/);
    assert.match(restyleEntry({ base: 'brown hair in a braid, slim' }, [hair('blunt bangs')]).base, /braid/);
});

test('from behind the colour of the eyes is not told, everything else is', () => {
    const say = base => tryOnPrompt({ entry: { name: 'M', base, subject: 'girl' }, outfit: { partial: false }, pieces: [hair('high ponytail')], behind: true });
    assert.doesNotMatch(say('long brown hair, green eyes, slim'), /eyes/); assert.match(say('long brown hair, green eyes, slim'), /long brown hair, slim/);
    assert.match(say('hair between eyes, slim'), /hair between eyes/); assert.match(say('She has green eyes. She is slim.'), /green eyes/);
});

test('short words left from before are not sent to be translated', () => {
    assert.equal(needsTranslation([{ slot: 'hair', text: 'long braid', brief: 'коса' }, { slot: 'nails', text: 'red nails', brief: 'красные' }]), false);
    assert.equal(needsTranslation([{ slot: 'makeup', text: 'red lipstick', brief: 'алая' }]), true);
});

test('a manicure is drawn as hands alone: no face, no hair, no eyes, only the skin of the card', () => {
    const say = (base, subject = 'girl') => tryOnPrompt({ entry: { name: 'M', base, subject }, outfit: { partial: false }, pieces: [NAILS] });
    const hands = say('long black hair, green eyes, fair skin, freckles, slim');
    assert.match(hands, /^hand focus, close-up of two feminine hands of one person, only the two hands/); assert.ok(hands.includes('fair skin, ' + NAILS.text));
    assert.doesNotMatch(hands, /hair|eyes|freckles|face|viewer|1girl|solo|portrait|t-shirt|\|/);
    assert.match(say('tan, short hair', 'boy'), /masculine hands[\s\S]*tan skin/); assert.doesNotMatch(say('brown hair', ''), /skin|undefined|, ,/);
    // Together with a lipstick the face is needed.
    assert.match(draw([NAILS, LIPS]), /portrait, close-up, hand near face/);
});

test('the skin of a card in different words', () => {
    for (const [card, want] of [['She has pale porcelain skin and green eyes.', 'pale porcelain skin'], ['dark-skinned_male, tall', 'dark skin'], ['warm olive skin tone', 'warm olive skin'], ['{{fair skin}}, slim', 'fair skin'], ['a scar on his skin, tight skin suit', ''], ['', '']]) assert.equal(skinOf(card), want, card);
});

test('an exact description of a hairstyle is kept whole and understood', () => {
    const bun = 'high voluminous bun of small tight curls with a smooth centre-parted top and two long thin spiral ringlets that hang in front of the ears down to the collarbones';
    const loose = 'long loose hair in big soft curls with one half brought forward over the left shoulder down to the waist and the rest falling behind the back';
    const got = parseLook(JSON.stringify({ name: 'x', items: [{ slot: 'hair', en: bun, ru: 'пучок' }, { slot: 'hair', en: loose, ru: 'кудри' }] }), 'nothing', 'hair').pieces;
    assert.deepEqual(got.map(piece => piece.text), [bun, loose]);
    for (const text of [bun, loose]) { assert.equal(paintKind(text), 'hair'); assert.equal(framePaint(text, { view: 'full_front', sure: true }), text); }
    assert.equal(paintKind('grey skirt of heavy waves'), ''); assert.equal(hairLength([hair(bun)]), ''); assert.equal(hairLength([hair(loose)]), 'long');
    assert.equal(hairLength([hair('loose hair brought forward over the right shoulder')]), 'long');
    // The straight hair of the card does not argue with the curls.
    assert.equal(restyleEntry({ base: 'long straight black hair, green eyes' }, [hair(loose)]).base, 'black hair, green eyes');
});

test('the model is asked about the curl and about where the hair lies, from a photo and from words', () => {
    for (const part of ['hair_photo', 'hair_words']) { const text = resolveCodePrompt({}, part); assert.match(text, /ringlets/); assert.match(text, /over which shoulder/); assert.match(text, /not a menu/); }
    assert.equal(resolveCodePrompt({ hair_photo: 'my own' }, 'hair_photo'), 'my own');
});

test('a hairstyle of several parts: recognised, whole, and the tail out of a bun is not cut off by the frame', () => {
    const card = 'long straight black hair in a braid, green eyes';
    for (const [text, length, left] of [
        ['low loose side bun of thick twisted curls behind the left ear with a long curly tail that falls out of the bun and lies in front over the right shoulder down to the chest and a black hair stick', 'long', 'black hair, green eyes'],
        ['messy low bun with the ends of the hair left hanging from it like a loose curly ponytail down to the waist', 'long', 'black hair, green eyes'],
        ['crown of two thick braids wrapped around the head with the rest of the hair combed sleek under it and baby hairs laid in flat waves against the temples', '', 'black hair, green eyes'],
        ['single thick loose braid brought forward over the left shoulder down to the waist with a tousled crown', 'long', 'long black hair, green eyes'],
        ['tight sleek high bun with baby hairs laid in small swirls at the temples', '', 'black hair, green eyes'],
        // Nothing says how long the rest is: the card does.
        ['low bun with the rest of the hair falling loose', 'long', 'long black hair, green eyes'],
        ['high bun with loose strands of hair around the face and curls pinned to the back of the head', '', 'black hair, green eyes'],
    ]) {
        assert.equal(paintKind(text), 'hair', text); assert.equal(framePaint(text, { view: 'full_front', sure: true }), text);
        assert.equal(hairLength([hair(text)], card), length, text); assert.equal(restyleEntry({ base: card }, [hair(text)]).base, left, text);
    }
    for (const text of ['braid woven belt', 'black hair ribbon tied in a bow', 'veil pinned over the hair', 'dress of long loose waves', 'hairpin behind the ear', 'black hat worn over a bun']) assert.notEqual(paintKind(text), 'hair', text);
});

test('the model is asked about every part, the number of braids, the rest of the hair and the small hairs', () => {
    for (const part of ['hair_photo', 'hair_words']) { const text = resolveCodePrompt({}, part); for (const word of [/every part/i, /exact number/, /sleek/, /tousled/, /baby hairs/]) assert.match(text, word); }
});

test('a manicure told by zones is kept whole, and an underside is turned to the viewer', () => {
    const nude = 'long almond natural sheer rosy pink nails with a pink nail bed that ends in a soft curve exactly at the end of the finger and a translucent milky beige free edge past it';
    const below = 'very long stiletto opaque glossy jet black nails with a deep blood red underside and a thin blood red rim around the edge';
    const got = text => parseLook(JSON.stringify({ name: 'x', items: [{ slot: 'nails', en: text, ru: 'ногти' }] }), 'nothing', 'nails').pieces;
    for (const text of [nude, below]) {
        const [piece] = got(text); assert.equal(piece.text, text); assert.ok(draw([piece]).includes(text));
        for (const view of ['arms', 'full_front']) assert.equal(framePaint(text, { view, sure: view !== 'arms' }), text);
    }
    assert.match(draw(got(below)), /undersides of the nails are seen/); assert.doesNotMatch(draw(got(nude)), /underside/);
    assert.equal(got('long stiletto claws that curve down')[0].text, 'long stiletto claw nails that curve down');
    assert.equal(paintKind('glossy natural nail bed in sheer pink'), 'nails');
    for (const part of ['nails_photo', 'nails_words']) { const text = resolveCodePrompt({}, part); for (const word of [/nail bed/, /free edge/, /sheer/, /back side/, /natural/, /not a menu/]) assert.match(text, word); }
});

test('a design lies on the nail and not on the finger, a gradient has an order, the back side is told outright', () => {
    for (const [text, want] of [
        ['dark cherry nails with a raised snake on the ring fingers', 'dark cherry nails with a raised snake on the ring fingernails'],
        ['cherry nails with sheer milky ring fingers', 'cherry nails with sheer milky ring fingernails'],
        ['black nails with a gem on each finger and a star on both thumbs', 'black nails with a gem on each fingernail and a star on both thumb nails'],
        ['pink nails with a milky edge past the end of the finger', 'pink nails with a milky edge past the end of the finger'],
        ['pink nails with a moon on the ring fingernails and on the ring finger nail', 'pink nails with a moon on the ring fingernails and on the ring finger nail'],
    ]) assert.equal(onNails(text), want);
    const nails = text => ({ ...NAILS, text }), snake = draw([nails('dark cherry nails with a raised snake on the ring finger')]);
    assert.match(snake, /only on the nail plates/); assert.match(snake, /snake on the ring fingernail$/); for (const plain of ['glossy black nails', 'matte dusty rose nails', 'pearl white nails']) assert.doesNotMatch(draw([nails(plain)]), /nail art|plates/);
    assert.match(draw([nails('glossy black nails with a back side of the nails in a different colour which is blood red')]), /undersides of the nails are seen/);
    for (const part of ['nails_photo', 'nails_words']) { const text = resolveCodePrompt({}, part); for (const word of [/from the cuticle to the tip: which colour comes first/, /different colour from the front/, /never "on the ring finger"/]) assert.match(text, word); }
});

test('a manicure has two hands: the number in the prompt, extra hands in the negative of that picture alone', () => {
    const hands = tryOnPrompt({ entry: { name: 'M', base: 'fair skin', subject: 'girl' }, outfit: { partial: false }, pieces: [NAILS] });
    assert.match(hands, /close-up of two feminine hands of one person/);
    assert.match(NAILS_NEGATIVE, /extra hands/);
    assert.doesNotMatch(NAILS_NEGATIVE, /two hands/, 'the words of the prompt are not in the negative');
    const vanity = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), index = readFileSync(new URL('../index.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.match(vanity, /name: 'hands', names: \['hands'\], outfit: '', off: \[\], negative: NAILS_NEGATIVE/);
    // The negative is not a part of the look that goes to the references, and it is added to the style, never put in its place.
    assert.match(index, /drawImage:async\(prompt,signal,\{negative='',\.\.\.look\}/);
    const from = index.indexOf("if(config.spImagenNegative&&provider!=='universal'){"), to = index.indexOf('\n    }\n', from);
    assert.ok(from > 0 && to > from);
    const add = new Function('config', 'provider', 'requestSettings', index.slice(from, to + 6) + 'return requestSettings.negativePrompt;');
    const config = { spImagenNegative: NAILS_NEGATIVE };
    assert.equal(add(config, 'novelai', { negativePrompt: 'lowres, blurry' }), 'lowres, blurry, ' + NAILS_NEGATIVE);
    assert.equal(add(config, 'novelai', { negativePrompt: '' }), NAILS_NEGATIVE);
    // The parts after «|» are the negatives of the characters: the hands join the common part.
    assert.equal(add(config, 'novelai', { negativePrompt: 'lowres | bad face' }), 'lowres, ' + NAILS_NEGATIVE + ' | bad face');
    assert.equal(add(config, 'naistera', { negativePrompt: ' \\| bad face' }), NAILS_NEGATIVE + ' \\| bad face');
    assert.equal(add(config, 'universal', { negativePrompt: 'lowres' }), 'lowres');
    assert.equal(add({}, 'novelai', { negativePrompt: 'lowres' }), 'lowres');
});
