// Nothing on a person is said by silence: "no makeup", "no hairdo", "no clothing" never reach the artist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { absent, dropNothing, dropNothingInPrompt, isBare, isFaint, isNothing, realThing } from '../nothing-on.js';
import { applyClosetToWardrobe, defaultCloset, dressedPeople, normalizeLook, normalizeOutfit, setFace, setWorn, tryOnPrompt } from '../wardrobe-closet.js';
import { anchorNow } from '../wardrobe-story.js';
import { parseLook } from '../vanity-model.js';
import { parseVisionOutfit } from '../wardrobe-vision.js';
import { parseBacks } from '../wardrobe-sides.js';
import { coverIdea } from '../wardrobe-collections.js';
import { clothesFor } from '../prompt-wardrobe.js';
import { parseExperimentalDirector } from '../experimental-director.js';

const P = (id, slot, text, label = text) => ({ id, slot, text, label });
const mira = { key: 'character_mira', name: 'Mira', aliases: ['Mira'], role: 'character', active: true, inLibrary: true };
const bun = normalizeLook({ id: 'bun', kind: 'hair', owner: 'character_mira', name: 'Bun', pieces: [P('u1', 'hair', 'high messy bun')] });
const goth = normalizeLook({ id: 'goth', owner: 'character_mira', name: 'Goth', pieces: [P('g1', 'makeup', 'matte cherry lipstick'), P('g2', 'makeup', 'black winged eyeliner'), P('g3', 'nails', 'black nails')] });
const dress = normalizeOutfit({ id: 'dress', owner: 'character_mira', name: 'Ball', pieces: [P('d1', 'full', 'long green dress')] });
const closet = { ...defaultCloset(), looks: [bun, goth], outfits: [dress] };
let clock = 0;
const post = mes => ({ mes, name: 'Mira', is_user: false, send_date: '2026-01-01T00:00:' + String(clock++).padStart(4, '0') });
function after(...rows) {
    const chat = [post('Hello.')], paint = setFace({}, mira, { hair: 'bun', makeup: 'goth', nails: 'goth' }, anchorNow(chat)), worn = setWorn({}, mira, { id: 'dress', off: [], at: anchorNow(chat) });
    for (const row of rows) chat.push(post('x <!--[wear: Mira | ' + row + ']-->'));
    const map = new Map();
    applyClosetToWardrobe(map, dressedPeople({ closet, worn, people: [mira], bare: true, story: { chat, follow: true, face: true, paint } }));
    return map.get('Mira');
}
const DRESS = 'long green dress', FACE = 'matte cherry lipstick, black winged eyeliner', HAIR = 'high messy bun', NAILS = 'black nails';

test('Words about absence are told from things', () => {
    for (const text of ['no makeup', 'No make-up.', 'no_makeup', '{{no makeup}}', '1.2::no makeup::', 'without any makeup', 'wearing no makeup', 'not wearing makeup', 'no visible makeup', 'no makeup or nail polish', 'bare face without makeup', 'bare-faced', 'makeup-free',
        'no hairdo', 'no hairstyle', 'no nail polish', 'unpainted nails', 'no manicure', 'no clothes', 'no clothing', 'without clothes', 'no other clothing', 'none', 'nothing', 'без макияжа', 'без лака', 'нет одежды', 'без причёски', 'никакого макияжа']) assert.equal(isNothing(text), true, text);
    for (const text of ['no shoes', 'no bra', 'nude', 'nude lipstick', 'natural makeup', 'natural nails', 'red dress', 'no-show socks', 'no hair', 'dress without sleeves', 'black clothes', 'noir makeup', 'makeup', 'clean skin', 'neon makeup', 'she has no time', 'без рукавов', '']) assert.equal(isNothing(text), false, text);
    for (const text of ['no make up', 'no nail-polish', 'wears no makeup', "isn't wearing any makeup", 'no trace of makeup', 'makeup: none', 'makeup removed', 'hair: none', 'макияжа нет', 'не накрашена', 'no jewelry']) assert.equal(isNothing(text), true, text);
    for (const text of ['hair removed', 'clothes removed', 'hair down', 'no foundation stones', 'no-makeup look', 'nail polish', 'makeup: smoky eyes']) assert.equal(isNothing(text), false, text);
    assert.equal(isFaint('almost no makeup left'), true); assert.equal(isBare('no clothes'), true); assert.equal(isBare('no accessories'), false); assert.equal(isBare('no makeup'), false);
    assert.deepEqual(absent('no lipstick'), { kind: 'makeup', whole: false, thing: 'lipstick' });
    assert.equal(realThing('smoky brown eyes without lipstick'), 'smoky brown eyes'); assert.equal(realThing('natural nails without polish'), 'natural nails');
    for (const text of ['no eyeliner', 'none', 'no shoes', 'bare lips without lipstick', 'without earrings']) assert.equal(realThing(text), '', text);
    assert.equal(realThing('no-show socks'), 'no-show socks'); assert.equal(realThing('dress without sleeves'), 'dress without sleeves');
});

test('Hidden lines of the story: what is absent goes away and leaves no words behind', () => {
    assert.equal(after(), [DRESS, FACE, HAIR, NAILS].join(', '));
    for (const row of ['makeup | no makeup', 'makeup | without make-up', 'makeup | bare', 'makeup | bare face', 'makeup | new: no makeup', 'makeup | new: none', 'makeup | без макияжа', 'makeup | new: без макияжа', 'makeup | no makeup, clean face', 'no makeup | on']) assert.equal(after(row), [DRESS, HAIR, NAILS].join(', '), row);
    for (const row of ['nails | no polish', 'nails | bare', 'nails | new: no nail polish', 'nails | new: bare nails', 'nails | без лака']) assert.equal(after(row), [DRESS, FACE, HAIR].join(', '), row);
    for (const row of ['hair | no hairdo', 'hair | new: no hairstyle', 'hair | без причёски']) assert.equal(after(row), [DRESS, FACE, NAILS].join(', '), row);
    // One lipstick is not the whole make-up.
    assert.equal(after('makeup | no lipstick'), [DRESS, 'black winged eyeliner', HAIR, NAILS].join(', '));
    assert.equal(after('hair | wet, no hairstyle'), [DRESS, FACE, HAIR + ' (wet)', NAILS].join(', '));
    assert.equal(after('makeup | smeared'), [DRESS, 'matte cherry lipstick (smeared)', 'black winged eyeliner', HAIR, NAILS].join(', '));
    assert.equal(after('makeup | ,'), after());
});

test('A hidden line about one thing never takes off another one', () => {
    const all = after(), bare = [DRESS, HAIR, NAILS].join(', ');
    for (const row of ['makeup | no clothes', 'long green dress | no accessories', 'long green dress | without jewelry', 'hair | no accessories', 'makeup | almost no makeup left', 'nothing | on', 'new | no accessories']) assert.equal(after(row), all, row);
    for (const row of ['hair | no makeup', 'nails | no makeup', 'long green dress | no makeup', 'everything | no makeup', 'makeup | wet face, no makeup', 'makeup | makeup removed', 'makeup | no make up', 'makeup | free of makeup', 'макияж | отсутствует', 'макияж | макияжа нет', 'makeup | не накрашена', 'makeup | no lipstick, no eyeliner']) assert.equal(after(row), bare, row);
    for (const row of ['nails | natural, no polish', 'nails | без покрытия', 'makeup | no nail polish']) assert.equal(after(row), [DRESS, FACE, HAIR].join(', '), row);
    assert.equal(absent('без стрелок').thing, 'стрелки'); // as the thing is called in the drawer
    assert.equal(after('hair | loose, no ribbon'), [DRESS, FACE, HAIR + ' (loose)', NAILS].join(', '));
    assert.equal(after('long green dress | no clothes'), ['no clothing', FACE, HAIR, NAILS].join(', '), 'everything off: undressed, decision of 30.12.2026');
    assert.equal(after('new | nothing but a towel'), ['towel', FACE, HAIR, NAILS].join(', '));
    assert.equal(after('new | red dress, makeup: none'), ['red dress', HAIR, NAILS].join(', '));
});

test('New clothes named together with what is absent', () => {
    assert.equal(after('new | red dress, no makeup'), ['red dress', HAIR, NAILS].join(', '));
    assert.equal(after('new | white towel, bare nails'), ['white towel', FACE, HAIR].join(', '));
    assert.equal(after('new | red dress, no hairdo'), ['red dress', FACE, NAILS].join(', '));
    assert.equal(after('new | no makeup'), [DRESS, HAIR, NAILS].join(', '));
    for (const row of ['new | nothing', 'new | no clothes', 'new | completely naked', 'everything | off']) assert.equal(after(row), ['no clothing', FACE, HAIR, NAILS].join(', '), row);
    assert.equal(after('new | без одежды, без макияжа'), ['no clothing', HAIR, NAILS].join(', '));
    // Painted again later.
    assert.equal(after('makeup | no makeup', 'makeup | on'), after());
});

test('A model that lists what is not in the photo adds no such thing', () => {
    const look = (part, ...items) => parseLook(JSON.stringify({ name: 'X', items: items.map(en => ({ slot: part, en, ru: 'x' })) }), 'nothing', part, true).pieces.map(piece => piece.text);
    assert.deepEqual(look('makeup', 'matte cherry lipstick', 'no eyeliner', 'bare lips without lipstick'), ['matte cherry lipstick']);
    assert.deepEqual(look('nails', 'natural nails without polish'), ['natural fingernails']);
    for (const [part, text] of [['makeup', 'no makeup'], ['hair', 'no hairstyle'], ['nails', 'none']]) assert.throws(() => look(part, text), /nothing/);
    const outfit = parseVisionOutfit(JSON.stringify({ name: 'X', items: [{ slot: 'top', en: 'red shirt', ru: 'x' }, { slot: 'shoes', en: 'no shoes', ru: 'x' }, { slot: 'makeup', en: 'no makeup', ru: 'x' }] }));
    assert.deepEqual(outfit.pieces.map(piece => piece.text), ['red shirt']);
    const brief = short => parseLook(JSON.stringify({ name: 'X', items: [{ slot: 'makeup', en: 'deep berry lipstick', short, ru: 'x' }] }), 'nothing').pieces[0].brief;
    assert.equal(brief('no lipstick'), ''); assert.equal(brief('none'), ''); assert.equal(brief('berry lips'), 'berry lips');
    assert.deepEqual(parseBacks('{"items":[{"n":1,"back":"none"},{"n":2,"back":"open back with a zip"}]}', [{ ...bun.pieces[0] }, { ...dress.pieces[0] }]), { u1: '', d1: 'open back with a zip' });
});

test('The scene of a cover and of a picture', async () => {
    const idea = (scene, wish = '') => coverIdea({ name: 'X', wish, backdrop: '', outfits: [dress], outfit: dress, past: [], textApi: { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' }, generate: async () => JSON.stringify({ scene }) });
    assert.equal(await idea('a girl without makeup on a stone bridge, no makeup, evening light'), 'a girl on a stone bridge, evening light');
    assert.equal(await idea('calm portrait on a stone bridge, no makeup', 'портрет без макияжа'), 'calm portrait on a stone bridge, no makeup');
    const picture = (scene, ownWords = '') => parseExperimentalDirector(JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'illustration', scene, borders: '', bubbles: [], lettering: [], characters: [{ subject: 'girl', name: 'Mira', appearance: 'green eyes', wardrobe: '', action: 'smiling, fresh face without makeup' }] }), { kind: 'snapshot', ownWords }).config.prompt;
    assert.doesNotMatch(picture('cafe, upper body, no makeup'), /make-?up/); assert.match(picture('cafe, upper body, no makeup'), /fresh face/);
    assert.match(picture('cafe, upper body, no makeup', 'no makeup'), /upper body, no makeup[\s\S]*fresh face without makeup/);
    assert.match(picture('no makeup'), /no makeup/); // a scene may not become empty
});

test('The answer of the director: the record "no clothing" is a fact for the director and not a tag', () => {
    const ask = (actor, options = {}) => parseExperimentalDirector(JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'illustration', scene: 'cafe, upper body', borders: '', bubbles: [], lettering: [], characters: [{ subject: 'girl', name: 'Mira', appearance: 'green eyes', wardrobe: '', action: 'smiling', ...actor }] }), { kind: 'snapshot', ...options }).config.prompt;
    const clean = ask({});
    for (const actor of [{ wardrobe: 'no clothing' }, { wardrobe: 'none' }, { wardrobe: 'no makeup, no hairdo' }, { action: 'smiling, no makeup' }, { appearance: 'green eyes, no makeup' }]) assert.equal(ask(actor), clean, JSON.stringify(actor));
    assert.equal(ask({ wardrobe: 'no clothing, red lipstick' }), ask({ wardrobe: 'red lipstick' }));
    assert.equal(ask({ wardrobe: 'white shirt' }, { transformWardrobe: () => 'no clothing' }), clean);
    // The player's own words stay.
    assert.match(ask({ action: 'smiling, no makeup' }, { ownWords: 'close portrait, no makeup' }), /no makeup/);
    assert.match(ask({ appearance: 'green eyes, no makeup' }, { ownWords: 'портрет без макияжа' }), /no makeup/);
    assert.doesNotMatch(ask({ wardrobe: 'no clothing' }, { ownWords: 'no makeup' }), /no clothing/);
});

test('A finished prompt: phrases go, everything else stays letter for letter', () => {
    assert.equal(dropNothingInPrompt('1girl, cafe, no makeup | girl, Mira, no clothing, green eyes, no nail polish | boy, tall'), '1girl, cafe | girl, Mira, green eyes | boy, tall');
    assert.equal(dropNothingInPrompt('no makeup, cafe | girl, no hairdo'), 'cafe | girl');
    assert.equal(dropNothingInPrompt('cafe | girl, {red dress, no makeup}, 1.2::red coat, no makeup::, matte lipstick (no makeup), no makeup. Smiling'), 'cafe | girl, {red dress}, 1.2::red coat::, matte lipstick. Smiling');
    assert.equal(dropNothing('a girl with no makeup, rain', { tails: true }), 'a girl, rain');
    assert.equal(dropNothing('a girl without makeup on in the rain, bottle without makeup remover in it', { tails: true }), 'a girl in the rain, bottle without makeup remover in it'); assert.equal(dropNothing('a girl with no makeup, rain', { tails: true, own: 'makeup: none' }), 'a girl with no makeup, rain');
    for (const same of ['1girl, cafe | girl, {red dress, long gloves}, 1.2::long, wavy hair::;  smiling\nPanel 2: rain', 'sign saying "no clothes, no makeup, no entry", cafe', 'cafe | girl, red dress\n\nText: no makeup, please', '', 'nude lipstick, no shoes, none']) assert.equal(dropNothingInPrompt(same), same);
    assert.equal(dropNothing('Panel 1: cafe, no makeup; Panel 2: rain'), 'Panel 1: cafe; Panel 2: rain');
    const long = 'soft light, '.repeat(20000), from = performance.now(); dropNothingInPrompt(long + 'no ' + 'other '.repeat(5000)); assert.ok(performance.now() - from < 2000);
});

test('Pictures of the wardrobe and the editor of a ready prompt', () => {
    const entry = { subject: 'girl', base: 'long wavy chestnut hair, green eyes' };
    for (const pieces of [dress.pieces, [], goth.pieces, bun.pieces]) for (const near of [true, false]) assert.doesNotMatch(tryOnPrompt({ entry, outfit: dress, pieces, near }), /\b(?:no|without|none|nude|naked)\b/i);
    const paint = normalizeOutfit({ id: 'dress', name: 'Paint', pieces: [P('g1', 'makeup', 'matte cherry lipstick')] });
    const over = now => clothesFor({ closet: { ...closet, outfits: [paint] }, outfitId: 'dress', prompt: 'cafe | girl, Mira, green eyes, ' + now, index: 0, now }).text;
    assert.equal(over('no clothing'), 'matte cherry lipstick'); assert.equal(over('white shirt'), 'matte cherry lipstick, white shirt');
});
