import test from 'node:test';
import assert from 'node:assert/strict';
import { wornText, englishPieces, NAILS_NEGATIVE, farPieces, fromBehind, lookPictures, nailParts, normalizeLook, skinOf, tryOnPrompt, withoutWeights } from '../wardrobe-closet.js';
import { readFileSync } from 'node:fs';
import { nailWords, aboutNails, fingerNails, framePaint, hairLength, hasFar, onlyFringe, onNails, paintKind, paintWords } from '../wardrobe-paint.js';
import { restyleEntry } from '../wardrobe-hair.js';
import { needsTranslation } from '../wardrobe-vision.js';
import { parseLook, photoMessages } from '../vanity-model.js';
import { isNothing } from '../nothing-on.js';
import { readStory } from '../wardrobe-story.js';
import { coverPrompt, ideaMessages } from '../wardrobe-collections.js';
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
    assert.ok(draw([{ id: 'd', slot: 'full', text: 'red dress', label: 'x' }, BRAID, NAILS]).endsWith(['red dress', BRAID.text, fingerNails(NAILS.text)].join(', ')));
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
    assert.match(draw([NAILS], true), /^6::nails::/); assert.doesNotMatch(draw([LIPS], true), /behind/);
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

const OPENING = '6::nails::, 6::exactly two false nails::, 6::one neat row::, -5::skin, fingers, hands::, -9::face, body, hands::, nail-shape, still life, solid white plastic stand, extreme close-up, evenly spaced separate tips, pointing up, very aesthetic nail design, simple background,';
test('a manicure is a miniature: two false nails on a stand, nothing of the person, the weights stand first', () => {
    const say = (base, subject = 'girl') => tryOnPrompt({ entry: { name: 'M', base, subject }, outfit: { partial: false }, pieces: [NAILS] });
    for (const said of [say('long black hair, green eyes, fair skin, freckles, slim'), say('tan, short hair', 'boy'), say('', '')]) assert.equal(said, OPENING + '\nFORM: long almond-shaped;\nDESIGN: glossy cherry, thin gold lines');
    // Nothing is known of the form or of the design: no empty line.
    assert.equal(draw([{ ...NAILS, text: 'cherry nails' }]), OPENING + '\nDESIGN: cherry'); assert.equal(draw([{ ...NAILS, text: 'long nails' }]), OPENING + '\nFORM: long;');
    // Together with a lipstick the face is needed.
    assert.match(draw([NAILS, LIPS]), /portrait, close-up, looking at viewer/);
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

test('a long description is kept whole, and a back side is turned to the viewer', () => {
    const nude = 'long almond natural sheer rosy pink nails with a pink nail bed that ends in a soft curve exactly at the end of the finger and a translucent milky beige free edge past it';
    const below = 'very long stiletto opaque glossy jet black nails with a deep blood red underside and a thin blood red rim around the edge';
    const got = text => parseLook(JSON.stringify({ name: 'x', items: [{ slot: 'nails', en: text, ru: 'ногти' }] }), 'nothing', 'nails').pieces;
    for (const text of [nude, below]) {
        const [piece] = got(text), said = text.replace(' nails ', ' fingernails '); assert.equal(piece.text, said);
        for (const view of ['arms', 'full_front']) assert.equal(framePaint(text, { view, sure: view !== 'arms' }), text);
    }
    // A long design is asked to be short, but what is there is never cut.
    assert.ok(draw(got(below)).endsWith('\nFORM: very long stiletto-shaped;\nDESIGN: opaque glossy jet black, a deep blood red underside and a thin blood red rim around the edge'));
    assert.match(draw(got(nude)), /DESIGN: natural sheer rosy pink, a pink base that ends in a soft curve in the middle and a translucent milky beige free edge past it$/);
    assert.match(draw(got(below)), /one of them turned around to show its back side/); assert.doesNotMatch(draw(got(nude)), /back side/);
    assert.equal(got('long stiletto claws that curve down')[0].text, 'long stiletto claw fingernails that curve down');
    assert.equal(paintKind('glossy natural nail bed in sheer pink'), 'nails');
    for (const part of ['nails_photo', 'nails_words']) { const text = resolveCodePrompt({}, part); for (const word of [/rosy base/, /free edge/, /sheer/, /back side/, /natural/, /not a menu/]) assert.match(text, word); }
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
    assert.match(snake, /DESIGN: dark cherry, a raised snake on one nail$/);
    assert.match(draw([nails('glossy black nails with a back side of the nails in a different colour which is blood red')]), /turned around to show its back side/);
    for (const part of ['nails_photo', 'nails_words']) { const text = resolveCodePrompt({}, part); for (const word of [/from the base to the end: which colour comes first/, /different colour from the front/, /never "on the ring finger"/, /only the most complicated design has five\. Never more/]) assert.match(text, word); }
    // Asked for even when the player keeps an instruction of their own.
    for (const form of [photoMessages('data:x', '', 'MY OWN', 'nails')[0].content[0].text]) { assert.match(form, /five for the most complicated design and never more/); assert.match(form, /What the wish of the player names stays all the same/); }
});

test('nails are fingernails, said once: a plain word brings feet, a repeated one brings extra hands', () => {
    for (const [text, want] of [
        ['long black nails with a moon on the ring fingernails', 'long black fingernails with a moon on the ring nails'],
        ['pink nails with a deep plum back side of the nails and gold lines across the nails', 'pink fingernails with a deep plum back side of them and gold lines across them'],
        ['red nail polish with gold dots', 'red nail polish on the fingernails with gold dots'],
        ['black nails with silver nail art', 'black fingernails with silver nail art'], ['finger nails', 'fingernails'],
        ['white toenails', 'white toenails'], ['white polish on the nail of the big toe', 'white polish on the nail of the big toe'],
        ['thumb nail with a star', 'thumb nail with a star'], ['a snail on a thumbnail', 'a snail on a thumbnail'], ['красные ногти', 'красные ногти'], ['', ''],
        ['black nails with a star on all nails', 'black fingernails with a star on all of them'], ['NAILS', 'fingernails'],
        ['black nails with gold on the nails of the ring finger', 'black fingernails with gold on the nails of the ring finger'],
    ]) { assert.equal(fingerNails(text), want); assert.equal(fingerNails(want), want, 'the second time changes nothing'); }
    // A manicure saved long ago is drawn the new way too.
    for (const text of ['long almond lilac nails with a rosy nail bed and a plum back side of the nails and gold lines on the ring fingernails and a snake on the middle finger', 'glossy cherry nails and matching toenails', 'cherry polish on hands and feet', 'red nail polish', 'red nails and toes', 'red polish on fingers and toes', 'cherry nails and matching white toenails', 'white pedicure', 'white polish on both big toes', 'long red claws', 'tiny rhinestones']) {
        const said = draw([{ ...NAILS, text }]);
        assert.match(said, /^6::nails::/); assert.doesNotMatch(said.slice(said.indexOf('simple background')), /\b(?:toe\w*|feet|foot|fingers?|finger ?nails?|hands?|thumbs?)\b/, said);
    }
    // The same on a portrait with the make-up.
    assert.match(draw([{ ...NAILS, text: 'black nails' }, LIPS]), /portrait, close-up, [\s\S]*black fingernails/);
    assert.match(NAILS_NEGATIVE, /feet, toes/);
    const pieces = [{ slot: 'nails', en: 'black nails' }, { slot: 'nails', en: 'white toenails' }], read = part => parseLook(JSON.stringify({ name: 'x', items: pieces }), 'nothing', part).pieces.map(piece => piece.text);
    for (const part of ['nails', 'makeup']) assert.deepEqual(read(part), ['black fingernails', 'white toenails']);
    assert.equal(framePaint('cherry fingernails', { view: 'full_front', sure: true, detail: 'close-up of her fingernails' }), framePaint('cherry fingernails', { view: 'full_front', sure: true, detail: 'close-up of her nails' }));
});

test('the words of a manicure are divided into its form and its design', () => {
    for (const [text, form, design] of [
        ['long almond glossy deep cherry fingernails', 'long almond-shaped', 'glossy deep cherry'], ['medium square matte black nails', 'medium square-shaped', 'matte black'], ['medium pink nails', '', 'medium pink'],
        ['medium-length coffin nude pink nails with a star on all nails', 'medium-length coffin-shaped', 'nude pink, a star'], ['red nail polish with gold dots', '', 'red nail polish, gold dots'],
        ['glossy gradient nails from dusty pink to violet with small gold stars and tiny gold and silver beads', '', 'glossy gradient from dusty pink to violet, small gold stars and tiny gold and silver beads'],
        ['black nails with gold on the nails of the ring finger', '', 'black, gold on one nail'], ['{{long black nails}}', 'long', '{{black}}'], ['black nails (chipped)', '', 'black (chipped)'],
        ['French manicure with white nail tips', '', 'French manicure, white nail tips'], ['long red claws', 'long', 'red claws'], ['long black fingernails with a deep plum back side of them and a star on all of them', 'long', 'black, a deep plum back side and a star'], ['white pedicure', '', 'white manicure'], ['', '', ''],
    ]) assert.deepEqual(nailParts(text), { form, design }, text);
});

test('the model describes false nails that stand apart, and in a scene they are the nails of the person', () => {
    const read = en => parseLook(JSON.stringify({ name: 'x', items: [{ slot: 'nails', en, ru: 'ногти' }] }), 'nothing', 'nails').pieces[0];
    for (const [said, scene, design] of [
        ['long almond glossy lilac nail tips with a milky edge and gold lines on one of them', 'long almond glossy lilac fingernails with a milky edge and gold lines on one of them', 'glossy lilac, a milky edge and gold lines on one nail'],
        ['set of two short square matte black false nail tips on a white plastic stand', 'short square matte black fingernails', 'matte black'],
        ['glossy cherry press-on nails with a snake across the middle tip', 'glossy cherry fingernails with a snake across the middle nail', 'glossy cherry, a snake across one nail'],
        ['glossy cherry press-ons', 'glossy cherry fingernails', 'glossy cherry'],
        ['long coffin pink tips with milky French tips and a star on one tip', 'long coffin pink fingernails with milky French tips and a star on one nail', 'pink, milky French tips and a star on one nail'],
        ['black nails with white tips', 'black fingernails with white tips', 'black, white tips'],
        ['pink nail tips with glitter at the tips', 'pink fingernails with glitter at the tips', 'pink, glitter at the tips'],
    ]) {
        const piece = read(said); assert.equal(piece.text, scene); assert.equal(fingerNails(scene), scene, 'the second time changes nothing');
        assert.ok(draw([piece]).endsWith('DESIGN: ' + design), draw([piece]));
    }
    for (const [said, design] of [['cherry nail tips tipped with gold', 'cherry tipped with gold'], ['black nail tips each with a different planet', 'black each with a different planet'], ['gradient nail tips from pink to red with tiny stars', 'gradient from pink to red, tiny stars'],
        ['a single cherry nail tip with a star', 'cherry, a star'], ['nail tips in glossy cherry with gold flakes', 'glossy cherry, gold flakes'], ['green nail tips with snake skin texture', 'green, snakeskin texture'], ['green nail tips with stars in a stand-out gold', 'green, stars in a stand-out gold']]) assert.ok(draw([read(said)]).endsWith('DESIGN: ' + design), draw([read(said)]));
    // What is not translated yet is asked for under its own words, otherwise the translation never finds it.
    assert.equal(englishPieces([{ id: '1', slot: 'nails', text: 'красные nail tips' }])[0].text, 'красные nail tips');
    // Typed by hand, translated from Russian or saved before: the way into a scene is the same one.
    const worn = englishPieces([{ id: '1', slot: 'nails', text: 'красные типсы' }, { id: '2', slot: 'nails', text: 'red nail tips with gold on one tip' }, { id: '3', slot: 'nails', text: 'long black nails' }, { id: '4', slot: 'shoes', text: 'boots with steel tips' }], { 'красные типсы': 'red false nails' });
    assert.deepEqual(worn.map(piece => piece.text), ['red fingernails', 'red fingernails with gold on one nail', 'long black nails', 'boots with steel tips']);
    assert.ok(aboutNails('типсы')); assert.equal(nailWords('красные типсы'), 'красные типсы');
    for (const part of ['nails_photo', 'nails_words']) assert.match(resolveCodePrompt({}, part), /false nail tips that stand in a row on a stand\. No hand, finger or skin/);
    // An instruction of the player's own keeps the format of the program.
    assert.match(photoMessages('data:x', '', 'MY OWN', 'nails')[0].content[0].text, /nail tips are written once[\s\S]*Never name hands, fingers, fingertips, cuticles or skin/);
});

test('false nails belong to the dressing table alone: the wardrobe and the collections show the nails on the person', () => {
    const card = { name: 'M', subject: 'girl', base: 'brown hair, fair skin' }, raw = name => ({ name: 'A', pieces: [{ id: 'n', slot: 'nails', text: 'long glossy cherry ' + name }] });
    for (const name of ['nails', 'fingernails', 'finger nails', 'nail tips', 'false nails', 'press-on nails']) {
        const [piece] = englishPieces([{ id: 'n', slot: 'nails', text: 'long glossy cherry ' + name }]), way = more => tryOnPrompt({ entry: card, outfit: { partial: false }, pieces: [piece], ...more });
        assert.ok(way({}).endsWith('FORM: long;\nDESIGN: glossy cherry'), name); assert.match(way({}), /^6::nails::/);
        // All the clothes are taken off in the wardrobe: it is still the person with this manicure.
        const said = way({ worn: true }); assert.match(said, /^solo, 1girl, portrait, close-up, [\s\S]*brown hair, fair skin, long glossy cherry fingernails, plain white t-shirt$/, name);
        assert.doesNotMatch(said, /\btips?\b|false|press|stand\b|::/);
        for (const text of [coverPrompt({ entry: card, outfit: { pieces: [{ id: 'd', slot: 'full', text: 'red silk dress' }, piece] } }), ideaMessages({ name: 'X', outfits: [raw(name)], outfit: raw(name) })[0].content.split('\n').find(line => line.includes('glossy cherry')) || ''])
            { assert.match(text, /long glossy cherry (?:finger ?)?nails/, name); assert.doesNotMatch(text, /nail tips|false nails|press-on/, name); }
    }
    const toes = tryOnPrompt({ entry: card, outfit: { partial: false }, pieces: [{ id: 't', slot: 'nails', text: 'white toenails' }], worn: true });
    assert.match(toes, /full body, standing, [\s\S]*white toenails/); assert.doesNotMatch(toes, /hand/);
    assert.match(readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8'), /tryOnPrompt\(\{ entry, outfit, [^\n]*worn: true, plain, bare, view: [^\n]*\}\)/);
});

test('a manicure is the nails of the person on every way out of the wardrobe, whatever it is called and wherever it lies', () => {
    const card = { name: 'M', subject: 'girl', base: 'brown hair' }, dress = { id: 'd', slot: 'full', text: 'red silk dress' };
    for (const slot of ['nails', 'acc', 'own_abcd1234']) for (const name of ['nail tips', 'nail-tips', 'nailtips', 'nail_tips', 'fingernail tips', 'false nails', 'fake_nails', 'Fake Nails', 'false nail tips', 'press-on nails', 'stick-on nails', 'gel nail tips', 'full cover nail tips', 'fingernails'])
        for (const text of ['long glossy cherry ' + name, 'long glossy cherry ' + name + ' with a gold star on one tip', '{{long glossy cherry ' + name + '}}', '1.3::long glossy cherry ' + name + '::', 'set of ten long glossy cherry ' + name]) {
            const raw = { id: 'n', slot, text }, [piece] = englishPieces([raw]), look = { name: 'A', pieces: [raw] };
            for (const said of [wornText({ partial: false }, [piece, dress]), tryOnPrompt({ entry: card, outfit: { partial: false }, pieces: [piece, dress], worn: true }), tryOnPrompt({ entry: card, outfit: { partial: false }, pieces: [piece], worn: true }), coverPrompt({ entry: card, outfit: { pieces: [piece, dress] } }), ideaMessages({ name: 'X', outfits: [look], outfit: look })[0].content.split('\n').filter(line => /cherry/i.test(line)).join(' ')]) {
                assert.match(said, /long glossy cherry (?:gel )?fingernails/i, slot + ': ' + text + ' => ' + said); assert.doesNotMatch(said, /\btips?\b|false|fake|press|stick-on|\bset of|_/i, slot + ': ' + text + ' => ' + said);
            }
            const table = draw([{ id: 'n', slot: 'nails', text }]); assert.match(table, /^6::nails::[\s\S]*DESIGN: .*glossy cherry/, text); assert.doesNotMatch(table.split('DESIGN: ')[1], /\btips?\b|nail_|fake|false|set of/i, text);
        }
    // The thing is named first and its details follow.
    for (const slot of ['nails', 'acc', 'own_abcd1234']) for (const text of ['false nails, long, cherry', 'nail tips, long, glossy, cherry red', 'press-on nails, black', 'red false nails, almond shape']) {
        const said = englishPieces([{ id: 'n', slot, text }])[0].text; assert.match(said, /fingernails/, slot + ': ' + text + ' => ' + said); assert.doesNotMatch(said, /\btips?\b|false|press/i, slot + ': ' + text + ' => ' + said);
    }
    for (const text of ['gloves with cut tips, black', 'ring, nail-shaped', 'necklace with a nail charm, silver']) assert.equal(englishPieces([{ id: 'x', slot: 'acc', text }])[0].text, text);
    // Clothes with such words are clothes.
    for (const text of ['boots with steel tips', 'white top with a nail polish print', 'gloves with cut tips', 'set of three silver rings', 'false pearl necklace', 'faux fur coat', 'set of nail scissors charms']) assert.equal(englishPieces([{ id: 'x', slot: 'acc', text }])[0].text, text);
});

test('the story may call the manicure false nails: it is the same one', () => {
    const outfit = { id: 'o', name: 'A', partial: false, pieces: [{ id: 'd', slot: 'full', text: 'red silk dress', label: 'платье' }, { id: 'n', slot: 'nails', text: 'long glossy cherry fingernails', label: 'вишнёвые ногти' }] };
    const after = (name, what) => readStory({ outfit, entry: { id: 'o', off: [], at: { i: 0, d: '', m: '' } }, names: ['Mira'], chat: [{ name: 'a', mes: 'x', send_date: '1' }, { name: 'Mira', is_user: false, send_date: '2', mes: 'x\n<!--[wear: Mira | ' + name + ' | ' + what + ']-->' }] });
    for (const name of ['nails', 'nail tips', 'false nails', 'fake nails', 'press-on nails', 'press-ons', 'cherry nail tips', 'ногти', 'типсы', 'накладные ногти', 'вишнёвые типсы']) {
        assert.deepEqual([...after(name, 'off').off], ['n'], name);
        const seen = after(name, 'chipped'); assert.deepEqual([...seen.notes], [['n', 'chipped']], name); assert.equal(seen.extras?.length || 0, 0, name);
    }
    assert.deepEqual([...after('red dress', 'off').off], ['d']);
    for (const text of ['no nail tips', 'no false nails', 'without press-on nails', 'без типсов']) assert.ok(isNothing(text), text);
});

test('no finger gets into the miniature, however the manicure was described', () => {
    const tails = ['', ' with a gradient from milky white at the cuticle to navy at the fingertips', ' with a line on the index and middle fingers', ' with glitter near the cuticles', ' on slender fingers', ' on pale hands with gold lines', ' with stars on the thumb and pinky', ' with bare skin between the lines', ' with a moon on the ring finger', ' with a snake that curls around the finger', ' with hand-painted flowers'];
    for (const name of ['fingernails', 'finger nails', 'nails', 'nail tips', 'false nails', 'manicure', 'nail polish']) for (const tail of tails) {
        const said = draw([{ ...NAILS, text: 'long almond glossy cherry ' + name + tail }]), own = said.slice(said.indexOf('simple background'));
        assert.doesNotMatch(own, /finger|hand|thumb|pinky|skin|cuticle|\bindex\b|\bring\b/i, name + tail); assert.doesNotMatch(own, /\b(?:on|the|with|and|of)(?:$|,)/, name + tail); assert.match(own, /DESIGN: glossy cherry/);
    }
    // A ring as a decoration and a small star are not fingers.
    assert.match(draw([{ ...NAILS, text: 'pink nails with a little star and a gold ring charm in the middle' }]), /DESIGN: pink, a little star and a gold ring charm in the middle$/);
    assert.match(draw([{ ...NAILS, text: 'red nail polish with gold dots' }]), /DESIGN: red nail polish, gold dots$/);
});

test('the miniature of a manicure: a plain copy for other artists, no hands in the negative of that picture alone', () => {
    const said = tryOnPrompt({ entry: { name: 'M', base: 'fair skin', subject: 'girl' }, outfit: { partial: false }, pieces: [NAILS] });
    // Another artist gets the same words without the signs of NovelAI, and the signs of the card stay.
    assert.equal(withoutWeights(said + ', {{gold}}'), said.replace('6::nails::, 6::exactly two false nails::, 6::one neat row::, -5::skin, fingers, hands::', 'nails, exactly two false nails, one neat row, no skin, no fingers, no hands').replace('-9::face, body, hands::', 'no humans') + ', {{gold}}');
    assert.equal(withoutWeights('{{fair skin}}, 1.2::smile::'), '{{fair skin}}, 1.2::smile::');
    assert.match(NAILS_NEGATIVE, /fingers, hands/);
    const vanity = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), index = readFileSync(new URL('../index.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.match(vanity, /name: 'hands', names: \['hands'\], outfit: '', off: \[\], negative: NAILS_NEGATIVE/);
    // The negative is not a part of the look that goes to the references, and it is added to the style, never put in its place.
    assert.match(index, /drawImage:async\(prompt,signal,\{negative='',(?:mini=null,)?\.\.\.look\}/);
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
