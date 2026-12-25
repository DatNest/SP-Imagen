import test from 'node:test';
import assert from 'node:assert/strict';
import { farPieces, fromBehind, lookPictures, normalizeLook, tryOnPrompt } from '../wardrobe-closet.js';
import { framePaint, hairLength, hasFar, onlyFringe, paintWords } from '../wardrobe-paint.js';
import { restyleEntry } from '../wardrobe-hair.js';
import { needsTranslation } from '../wardrobe-vision.js';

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
    assert.match(draw([NAILS], true), /focus on fingernails, looking at viewer/); assert.doesNotMatch(draw([LIPS], true), /behind/);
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
