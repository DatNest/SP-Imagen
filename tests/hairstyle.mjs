// Hairstyles of the dressing table, things from another photo, the story that follows the make-up and the hair.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hairInCard, hairInRecord, hairNeeds, restyleEntry } from '../wardrobe-hair.js';
import { addThings, cosmeticOf, newcomers, paintKind, paintWords } from '../wardrobe-paint.js';
import { applyClosetToWardrobe, closetNote, defaultCloset, dressedPeople, ensureCloset, faceWorn, normalizeLook, normalizeOutfit, setFace, setWorn, tryOnPrompt } from '../wardrobe-closet.js';
import { anchorNow } from '../wardrobe-story.js';
import { parseLook, photoMessages, wordsMessages } from '../vanity-model.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';
import { createPhoneConnect } from '../phone-adapter.js';
import { defaultNovelAISettings, normalizeNovelAISettings } from '../novelai.js';
import { normalizeNaisteraSettings } from '../naistera.js';
import { normalizeStylePresets } from '../generation-presets.js';

const P = (id, slot, text, label = text) => ({ id, slot, text, label });
const hair = (...texts) => texts.map((text, index) => P('h' + index, 'hair', text));
const card = (base, pieces, extra = {}) => restyleEntry({ base, ...extra }, pieces).base;
const mira = { key: 'character_mira', name: 'Mira', aliases: ['Mira'], role: 'character', active: true, inLibrary: true };
const bun = normalizeLook({ id: 'bun', kind: 'hair', owner: 'character_mira', name: 'Пучок', pieces: [P('u1', 'hair', 'high messy bun with a velvet ribbon', 'пучок'), P('u2', 'hair', 'curtain bangs', 'чёлка')] });
const goth = normalizeLook({ id: 'goth', owner: 'character_mira', name: 'Готика', pieces: [P('g1', 'makeup', 'matte cherry lipstick', 'помада'), P('g2', 'nails', 'black nails', 'лак')] });
const dress = normalizeOutfit({ id: 'dress', owner: 'character_mira', name: 'Бал', pieces: [P('d1', 'full', 'long green dress', 'платье')] });
const box = (extra = {}) => ({ ...defaultCloset(), looks: structuredClone([bun, goth]), outfits: structuredClone([dress]), ...extra });
let clock = 0;
const post = mes => ({ mes, name: 'Mira', is_user: false, send_date: '2026-01-01T00:00:' + String(clock++).padStart(4, '0') });
const mark = row => post('Text.\n<!--[wear: Mira | ' + row + ']-->');

test('Sentences about the way the hair is worn leave no scraps behind', () => {
    const up = hair('high messy bun with loose strands'), look = (text, pieces = up) => { const out = card(text, pieces, { appearanceFormat: 'prose' }); assert.equal(card(out, pieces, { appearanceFormat: 'prose' }), out, 'twice: ' + text); return out; };
    for (const [text, left] of [
        ['long brown hair, usually worn in a loose braid over her shoulder, green eyes', 'brown hair, green eyes'],
        ['black hair, always pulled up into a messy bun, pale skin', 'black hair, pale skin'],
        ['black hair, tied with a red ribbon into a ponytail, slim', 'black hair, slim'],
        ['black hair, usually worn in a bun, sometimes in a braid, slim', 'black hair, slim'],
        ['short black hair, worn loose, slim', 'black hair, slim'],
        ['brown hair that she keeps in a neat bun, slim', 'brown hair, slim'],
        ['Tall woman. Long black hair, usually worn in a bun. Pale skin.', 'Tall woman. black hair. Pale skin.'],
        ['She usually wears her long hair in a braid. Her eyes are green.', 'Her eyes are green.'],
        ['She often wears a high ponytail and small earrings.', 'She often wears small earrings.'],
        ['a tall woman wearing a ponytail, blue eyes', 'a tall woman, blue eyes'],
        ['wearing a black braid with a silver clip, blue eyes', 'black hair, blue eyes'],
        ['a girl in twin braids and a red dress', 'a girl with a red dress'],
        ['{{long brown hair, usually worn in a braid}}, slim', '{{brown hair}}, slim'],
        ['brown hair, usually worn loose and green eyes', 'brown hair, green eyes'],
        ['black hair that is always kept in two thin braids. Green eyes.', 'black hair. Green eyes.'],
        ['black hair, which she likes to have braided, slim', 'black hair, slim'],
        ['Her hair, usually worn in a braid, is brown. Green eyes.', 'Her hair is brown. Green eyes.'],
        ['Blonde hair, cut in a sharp bob that frames her face; blue eyes', 'Blonde hair, blue eyes'],
        ['He keeps his black hair tied back in a small knot on top. Grey eyes.', 'He keeps his black hair. Grey eyes.'],
        ['black hair, which she lets fall loose at home and puts up in a bun for work, dark eyes', 'black hair, dark eyes'],
    ]) assert.equal(look(text), left);
    // The words "worn", "tied" and "loose" are not always about the hair.
    for (const text of ['brown hair, leather boots worn over jeans', 'black hair, hands tied behind her back', 'dark hair, loose shirt, slim', 'black hair, pulled back shoulders', 'black hair, beard kept in a braid', 'brown hair. Loose, easy smile', 'silver hair, long tail, cat ears']) assert.equal(look(text), text);
    // Clothes and poses told right after the hair, with "and" or with a comma, are not lost.
    for (const other of ['worn leather jacket', 'loose shirt', 'flowing white robe', 'braided bracelet', 'worn face', 'bound in rope', 'often in a red coat', 'down jacket', 'swept up in thought', 'left arm in a cast'])
        for (const between of [' and ', ', ', ', usually worn loose, ']) assert.ok(look('long brown hair' + between + other + ', slim').includes(other), between + other);
    assert.equal(look('long brown hair down to her waist, usually worn loose, slim', hair('soft loose curls')), 'long brown hair down to her waist, slim', 'curls keep the length');
    assert.equal(look('long brown hair, usually worn in a braid, slim', hair('blunt bangs')), 'long brown hair, usually worn in a braid, slim', 'only a fringe');
});

test('The styling of the card gives way, the colour of the hair stays', () => {
    const up = hair('high messy bun with loose strands');
    assert.equal(card('adult woman, long wavy chestnut hair, green eyes, freckles', up), 'adult woman, chestnut hair, green eyes, freckles');
    assert.equal(card('long_black_hair, blue_eyes', up), 'black_hair, blue_eyes');
    assert.equal(card('{{long silver hair}}, 1.2::ponytail::, pale skin', up), '{{silver hair}}, pale skin');
    assert.equal(card('blonde twin braids, blue eyes', up), 'blonde hair, blue eyes');
    assert.equal(card('short messy brown hair, facial hair, tall', up), 'brown hair, facial hair, tall');
    assert.match(card('A tall woman with long, wavy chestnut hair and green eyes.', up, { appearanceFormat: 'prose' }), /^A tall woman with chestnut hair and green eyes\.$/);
});

test('A fringe alone changes only the fringe, a named colour wins over the card', () => {
    assert.equal(card('long black hair, blunt bangs, red eyes', hair('curtain bangs')), 'long black hair, red eyes');
    assert.equal(card('long black hair, red eyes', hair('pink high ponytail')), 'red eyes');
    assert.equal(hairNeeds(hair('high bun with a red ribbon')).colour, false, 'a ribbon is not the hair');
});

test('What is not about the head stays, and without a hairstyle nothing is touched', () => {
    const entry = { base: 'long brown hair, cat tail, braided leather belt' };
    assert.equal(restyleEntry(entry, []), entry);
    assert.equal(restyleEntry(entry, [P('1', 'makeup', 'red lipstick')]), entry);
    assert.match(card('man, thick black beard in a braid, chest hair', hair('low bun')), /thick black beard in a braid, chest hair/);
    assert.equal(paintKind('leather belt with braided detail'), ''); assert.equal(paintKind('high messy bun'), 'hair');
});

test('The marked places of the card move together with the text', () => {
    const base = 'long wavy chestnut hair, green eyes, scar on back', at = word => ({ start: base.indexOf(word), end: base.indexOf(word) + word.length, text: word });
    const entry = { base, appearanceRanges: [at('long wavy chestnut hair'), at('scar on back')], appearanceSelections: { face: [at('green eyes')], back: [at('scar on back')] } };
    const next = restyleEntry(entry, hair('high bun'));
    for (const range of [...next.appearanceRanges, ...next.appearanceSelections.face, ...next.appearanceSelections.back]) assert.equal(next.base.slice(range.start, range.end), range.text);
    assert.deepEqual(next.appearanceRanges.map(range => range.text), ['chestnut hair', 'scar on back']);
    assert.equal(next.appearanceSelections.face[0].text, 'green eyes');
    assert.equal(entry.base, base, 'the card itself is not changed');
});

test('Before and after for the window; the hairstyle is found in the record of the picture', () => {
    assert.deepEqual(hairInCard({ base: 'long wavy chestnut hair, green eyes' }, bun.pieces), { before: 'long wavy chestnut hair', after: 'chestnut hair' });
    assert.equal(hairInCard({ base: 'green eyes' }, bun.pieces).before, '');
    const record = 'long green dress, high messy bun with a velvet ribbon (wet), curtain bangs';
    assert.deepEqual(hairInRecord(record, paintWords(bun.pieces)).length, 2);
    assert.deepEqual(hairInRecord(record, paintWords(goth.pieces)), [], 'without a hairstyle of the table the card decides');
    assert.deepEqual(hairInRecord(record, null), []);
});

test('Long texts are quick and no old iPhone stumbles over the rules', () => {
    const long = Array.from({ length: 4000 }, (_, index) => index % 7 ? 'small tattoo number ' + index : 'long wavy brown hair').join(', '), start = performance.now();
    const out = card(long, bun.pieces); assert.ok(performance.now() - start < 1500); assert.doesNotMatch(out, /wavy/); assert.ok(out.includes('number 3999'));
    assert.doesNotMatch(readFileSync(new URL('../wardrobe-hair.js', import.meta.url), 'utf8'), /\(\?<[!=]/, 'no looking behind');
});

test('Things from another photo: one place, one thing; the rest is added', () => {
    const drawer = [P('1', 'makeup', 'matte cherry lipstick'), P('2', 'makeup', 'black winged eyeliner'), P('3', 'nails', 'short black nails')];
    const found = [P('a', 'makeup', 'glossy pink lipstick'), P('b', 'makeup', 'gold eyeshadow'), P('c', 'makeup', 'brown eyeshadow'), P('d', 'makeup', 'black winged eyeliner')];
    const news = newcomers(drawer, found);
    assert.deepEqual(news.map(one => [one.piece.id, one.replaces.map(old => old.id)]), [['a', ['1']], ['b', []], ['c', []]], 'what is there already is not offered');
    assert.deepEqual(addThings(drawer, news.map(one => one.piece)).map(piece => piece.id), ['a', '2', '3', 'b', 'c'], 'two shadows of one photo both stay');
    assert.deepEqual(addThings(drawer, [found[1]]).map(piece => piece.id), ['1', '2', '3', 'b'], 'only what was ticked');
    assert.deepEqual(drawer.map(piece => piece.id), ['1', '2', '3']);
    const locks = addThings(bun.pieces, hair('loose braid')); assert.deepEqual(locks.map(cosmeticOf), ['braid', 'bangs'], 'another hairstyle keeps the fringe');
});

test('The answer of the model: make-up and hairstyles do not mix', () => {
    const raw = JSON.stringify({ name: 'Образ', items: [{ slot: 'hair', en: 'high messy bun, with loose strands', ru: 'пучок' }, { slot: 'makeup', en: 'red lipstick', ru: 'помада' }, { slot: 'hair', en: 'curtain bangs', ru: 'чёлка' }] });
    assert.deepEqual(parseLook(raw, 'пусто', 'hair').pieces.map(piece => [piece.slot, piece.text]), [['hair', 'high messy bun with loose strands'], ['hair', 'curtain bangs']]);
    assert.deepEqual(parseLook(raw, 'пусто').pieces.map(piece => piece.slot), ['makeup']);
    assert.throws(() => parseLook('{"items":[{"slot":"makeup","en":"red lipstick","ru":"x"}]}', 'пусто', 'hair'), /пусто/);
    assert.throws(() => parseLook('sorry', 'пусто', 'hair'), /описанием причёски/);
    for (const key of ['hair_photo', 'hair_words']) { assert.ok(CODE_PROMPT_LABELS[key]); assert.ok(CODE_PROMPT_DEFAULTS[key].length > 100); }
    assert.match(photoMessages('data:x', '', 'MY OWN', 'hair')[0].content[0].text, /^MY OWN[\s\S]+ANSWER FORMAT/); assert.match(wordsMessages('коса', '', 'hair')[0].content, /коса/);
});

test('A look keeps only its own kind; the switch of the tracking is on until the player turns it off', () => {
    assert.deepEqual(normalizeLook({ id: 'a', kind: 'hair', pieces: [P('1', 'hair', 'low bun'), P('2', 'makeup', 'red lipstick')] }).pieces.map(piece => piece.slot), ['hair']);
    assert.deepEqual(normalizeLook({ id: 'a', pieces: [P('1', 'hair', 'low bun'), P('2', 'makeup', 'red lipstick')] }).pieces.map(piece => piece.slot), ['makeup']);
    const old = { closet: { ...defaultCloset() } }; delete old.closet.options.trackFace;
    assert.equal(ensureCloset(old).options.trackFace, true); old.closet.options.trackFace = false; assert.equal(ensureCloset(old).options.trackFace, false);
});

test('The story touches the make-up and the hair, "as it was" brings them back', () => {
    const chat = [post('0')], paint = setFace(undefined, mira, { makeup: 'goth', nails: 'goth', hair: 'bun' }, anchorNow(chat)), closet = box();
    const worn = setWorn(undefined, mira, { id: 'dress', off: [], at: anchorNow(chat) });
    for (const clothes of [undefined, worn]) {
        const now = (more, face = null, choice = paint) => faceWorn(closet, clothes, mira, { chat: [...chat, ...more], follow: true, paint: choice, face }).map(piece => piece.text + (piece.note ? ' (' + piece.note + ')' : ''));
        const whole = now([]); assert.equal(whole.length, 4);
        const wet = [mark('hair | wet'), mark('makeup | lipstick smeared')];
        assert.ok(now(wet).includes('high messy bun with a velvet ribbon (wet)')); assert.ok(now(wet).includes('curtain bangs'), 'wet is told once');
        assert.ok(now(wet).includes('matte cherry lipstick (lipstick smeared)'));
        assert.deepEqual(now(wet, false), whole, 'with the tick off the story does not touch the face');
        assert.deepEqual(now(wet.slice(0, 0)), whole, 'the post was deleted');
        const back = setFace(paint, mira, { hair: 'bun' }, anchorNow([...chat, ...wet]));
        assert.ok(now(wet, null, back).includes('high messy bun with a velvet ribbon')); assert.ok(now(wet, null, back).includes('matte cherry lipstick (lipstick smeared)'), 'only the pressed one comes back');
        const other = now([mark('hair | new: loose braid')]); assert.ok(other.includes('loose braid')); assert.ok(!other.some(text => /bun|bangs/.test(text)));
        const gone = now([mark('makeup | off')]); assert.ok(!gone.some(text => /lipstick/.test(text))); assert.ok(gone.includes('black nails'), 'the nails stay');
        assert.ok(now([mark('makeup | off'), mark('makeup | on')]).includes('matte cherry lipstick'));
    }
});

test('A wet head without a hairstyle of the table breaks nothing', () => {
    const chat = [post('0')], paint = setFace(undefined, mira, { makeup: 'goth' }, anchorNow(chat));
    const now = row => faceWorn(box(), undefined, mira, { chat: [...chat, mark(row)], follow: true, paint }).map(piece => piece.text + (piece.note ? ' (' + piece.note + ')' : ''));
    for (const row of ['hair | wet', 'hair | off', 'hair | on', 'hair | ok', 'hair | ', 'hair | new: ', 'nails | chipped']) assert.deepEqual(now(row).filter(text => /lipstick/.test(text)), ['matte cherry lipstick'], row);
});

test('The note for the role-play model asks about the face only when it should', () => {
    const chat = [post('0')], paint = setFace(undefined, mira, { hair: 'bun', makeup: 'goth' }, anchorNow(chat));
    const rows = dressedPeople({ closet: box(), scene: 'Mira', people: [mira], worn: undefined, story: { chat, follow: true, paint } });
    const asked = closetNote(rows, { log: true, face: true }); assert.match(asked, /hairstyle: пучок, чёлка/); assert.match(asked, /make-up and nails: помада/); assert.match(asked, /hair, makeup, nails/);
    assert.doesNotMatch(closetNote(rows, { log: true, face: false }), /hair, makeup, nails/);
    assert.doesNotMatch(closetNote(rows, { log: false }), /\[?wear:/);
    const plain = dressedPeople({ closet: box(), scene: 'Mira', people: [mira], worn: setWorn(undefined, mira, { id: 'dress', off: [] }), story: { chat, follow: true } });
    assert.doesNotMatch(closetNote(plain, { log: true, face: true }), /hair, makeup, nails/, 'clothes alone ask as before');
});

test('Trying on: the hair of the card is restyled there too', () => {
    const text = tryOnPrompt({ entry: { subject: 'girl', base: 'long wavy chestnut hair, green eyes' }, outfit: dress, pieces: [...dress.pieces, ...bun.pieces] });
    assert.match(text, /chestnut hair, green eyes/); assert.match(text, /high messy bun/); assert.doesNotMatch(text, /wavy/);
});

test('A picture from the phone gets the new hairstyle and the colour of the card, not the old ponytail', async () => {
    const state = normalizeStylePresets({ imageProvider: 'novelai', novelai: normalizeNovelAISettings({ ...defaultNovelAISettings(), apiKey: 'x', styles: [{ id: 'one', name: 'One', value: 'ink' }], activeStyleId: 'one' }), naistera: normalizeNaisteraSettings({ apiKey: '' }) });
    const base = 'long wavy brown hair tied in a ponytail, green eyes', chat = [], entry = { name: 'Rita', base, aliases: ['Rita'], promptName: 'Rita', subject: 'girl', appearanceFormat: 'tags' }, wear = 'long green dress, high messy bun with a velvet ribbon';
    for (const [worn, paint, test] of [[wear, paintWords(bun.pieces), /Rita, brown hair, green eyes/], ['long green dress', null, /long wavy brown hair tied in a ponytail, green eyes/]]) {
        let sent = '';
        const api = createPhoneConnect({ getState: () => state, getContext: () => ({ chat, chatId: 'a' }), readLibrary: async () => ({ characters: { character_rita: entry } }), readWardrobe: async () => ({ wardrobe: new Map([['Rita', worn]]) }), closetPaint: () => paint,
            generateText: async () => JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '1:1', opening: 'illustration', scene: 'cafe, upper body', borders: '', characters: [{ subject: 'girl', name: 'Rita', appearance: '[[NESS_VIS:character_rita:upper_front]]', wardrobe: worn, action: 'waving' }], bubbles: [], lettering: [] }),
            generateImage: async config => { sent = config.prompt; return { src: 'ok' }; } });
        await api.generate('Rita waving', null, null, { providerSettings: api.getSettings(), wardrobeMode: 'rp' });
        assert.match(sent, test); if (paint) { assert.match(sent, /high messy bun/); assert.doesNotMatch(sent, /ponytail|wavy/); }
    }
    assert.equal(entry.base, base);
});

test('Three tabs of the wardrobe, no second way in the main menu, the choice of the tags is in the settings', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8'), view = read('wardrobe-window.js');
    for (const word of ['Образы', 'Коллекции', 'Столик']) assert.ok(view.includes("'" + word + "'"), word);
    assert.ok(view.indexOf("['outfits', 'Образы'") < view.indexOf("['table', 'Столик'") && view.indexOf("['table', 'Столик'") < view.indexOf("['collections', 'Коллекции'"), 'the collections stand last');
    assert.doesNotMatch(read('index.js'), /data-spi-action="makeup"|makeupText/); assert.doesNotMatch(read('studio-view.js'), /Косметический столик/);
    const guide = read('onboarding.js'); assert.match(guide, /tab-table/); assert.match(guide, /tab-collections/); assert.doesNotMatch(guide, /data-spi-action="makeup"/);
});

// What the review of 24.12.2026 has found ---------------------------------------

test('A ribbon keeps the colour of the hair, a wolf and Bob are not haircuts', () => {
    for (const style of ['high ponytail black satin ribbon', 'loose side braid and white flowers', 'ponytail tied by a black ribbon']) assert.equal(card('long blonde hair, blue eyes', hair(style)), 'long blonde hair, blue eyes', style);
    assert.equal(card('long blonde hair, blue eyes', hair('low bun', 'red satin ribbon')), 'blonde hair, blue eyes');
    assert.equal(card('long blonde hair, blue eyes', hair('red satin ribbon')), 'long blonde hair, blue eyes');
    assert.equal(card('long blonde hair, blue eyes', hair('pink bun white ribbon')), 'blue eyes');
    const up = hair('high messy bun');
    for (const same of ['wolf ears, wolf tail, brown hair', 'grey wolf ears, black hair', 'anthro wolf, grey fur', 'pixie wings', 'pixie', 'waves on kimono', 'hair between eyes, black hair']) assert.equal(card(same, up), same);
    assert.equal(card('black bob, red eyes', up), 'black hair, red eyes');
    assert.equal(card('black undercut hair', up), 'black hair');
    assert.equal(card('Bob is a tall man. He has long black hair.', up, { appearanceFormat: 'prose' }), 'Bob is a tall man. He has black hair.');
});

test('Sentences about the hair stay sentences', () => {
    const up = hair('high messy bun'), prose = base => card(base, up, { appearanceFormat: 'prose' });
    assert.equal(prose('Her hair is long, black and slightly wavy.'), 'Her hair is black.');
    assert.equal(prose('Rita is tall. Her hair is long and wavy. Her eyes are green.'), 'Rita is tall. Her eyes are green.');
    assert.equal(prose('Her long hair is black and wavy, her eyes are green.'), 'Her hair is black, her eyes are green.');
    assert.equal(prose('His brown hair is cropped short. He is tall.'), 'His brown hair. He is tall.');
    assert.equal(prose('Eyes the colour of her hair.'), 'Eyes the colour of her hair.');
    assert.equal(prose('His white hair is tied back in a low ponytail with a black ribbon and his left ear is pierced.'), 'His white hair and his left ear is pierced.');
    assert.equal(card('hair: long, blue eyes', up), 'blue eyes');
    assert.equal(card('hair black and long, green eyes', up), 'hair black, green eyes');
    const base = 'Her hair is long, black and slightly wavy. Her eyes are green.', at = text => ({ start: base.indexOf(text), end: base.indexOf(text) + text.length, text });
    const next = restyleEntry({ base, appearanceFormat: 'prose', appearanceRanges: [at('black'), at('Her eyes are green')] }, up);
    for (const range of next.appearanceRanges) assert.equal(next.base.slice(range.start, range.end), range.text);
    assert.deepEqual(next.appearanceRanges.map(range => range.text), ['black', 'Her eyes are green']);
});

test('A view that knew only the hair does not become empty', () => {
    const base = 'tall, long hair, wavy hair, green eyes', at = text => ({ start: base.indexOf(text), end: base.indexOf(text) + text.length, text });
    const next = restyleEntry({ base, appearanceFormat: 'tags', appearanceSelections: { head: [at('long hair'), at('wavy hair')], face: [at('green eyes')] } }, hair('high bun'));
    assert.deepEqual(Object.values(next.appearanceSelections).map(ranges => ranges.map(range => next.base.slice(range.start, range.end))), [['hair'], ['green eyes']]);
});

test('Things for the hair and slanting zips are not hairstyles', () => {
    for (const text of ['заколка для волос', 'резинка для волос', 'красная лента для волос', 'платок поверх волос', 'бант на хвостике', 'куртка на косой молнии', 'топ на косой бретели', 'ribbon woven through hair', 'veil covering hair', 'flowers tucked behind hair']) assert.equal(paintKind(text), '', text);
    for (const text of ['высокий хвост с лентой', 'две косы', 'волосы, стянутые резинкой', 'волосы собраны заколкой', 'crown braid', 'hair tied up', 'flower crown braid']) assert.equal(paintKind(text), 'hair', text);
    assert.deepEqual(addThings(hair('low bun'), hair('red satin ribbon')).map(piece => piece.text), ['low bun', 'red satin ribbon']);
    assert.equal(newcomers([P('a', 'nails', 'black nails', 'лак')], [P('b', 'nails', 'red nails', 'лак')]).length, 1);
    assert.equal(newcomers([P('a', 'nails', 'black nails', 'лак')], [P('b', 'nails', 'glossy black nails', 'лак')]).length, 0);
});

test('A condition with a comma is read whole, the hairstyle of one does not change the card of another', () => {
    const words = paintWords(bun.pieces);
    assert.deepEqual(hairInRecord('dress, high messy bun with a velvet ribbon (wet, tangled)', words).map(piece => piece.text), ['high messy bun with a velvet ribbon']);
    assert.deepEqual(hairInRecord('grey hoodie, dark hair tied back', words), []);
    assert.deepEqual(hairInRecord('dress, low bun', words, true).map(piece => piece.text), ['low bun']);
});

/** What is on Mira after these lines. `wornAt`: how many posts there were when the dress was put on. */
function after(rows, { choice = { hair: 'bun', makeup: 'goth', nails: 'goth' }, dressed = true, wornAt = 0, then } = {}) {
    const closet = box(), chat = [post('Hello.')];
    const paint = setFace({}, mira, choice, anchorNow(chat));
    let worn = dressed ? setWorn({}, mira, { id: 'dress', off: [], at: anchorNow(chat) }) : {};
    rows.forEach((row, index) => { chat.push(mark(row)); if (wornAt === index + 1) worn = setWorn({}, mira, { id: 'dress', off: [], at: anchorNow(chat) }); });
    const state = { closet, worn, paint, chat }; then?.(state);
    const pieces = faceWorn(state.closet, state.worn, mira, { chat, follow: true, paint: state.paint });
    const of = slot => pieces.filter(piece => piece.slot === slot).map(piece => piece.label + (piece.note ? ' (' + piece.note + ')' : '')).join(' + ');
    return { hair: of('hair'), makeup: of('makeup'), nails: of('nails') };
}
const WAS = { hair: 'пучок + чёлка', makeup: 'помада', nails: 'лак' };

test('Another dress does not bring the old hairstyle and the washed lipstick back', () => {
    assert.deepEqual(after([]), WAS);
    assert.equal(after(['hair | new: loose braid', 'new | red dress']).hair, 'loose braid');
    assert.equal(after(['new | red dress', 'hair | new: loose braid', 'new | blue suit']).hair, 'loose braid');
    assert.equal(after(['new | red dress', 'hair | new: loose braid', 'new | nothing']).hair, 'loose braid');
    assert.equal(after(['new | red dress', 'makeup | off', 'new | blue suit']).makeup, '');
    assert.equal(after(['makeup | off', 'new | red dress', 'makeup | on']).makeup, 'помада');
    assert.equal(after(['makeup | smeared', 'new | red dress']).makeup, 'помада (smeared)');
    // Make-up named together with the clothes replaces only itself.
    const both = after(['new | red dress, pink lip gloss', 'new | blue suit']);
    assert.equal(both.makeup, 'pink lip gloss'); assert.equal(both.hair, WAS.hair);
    // The same dress again.
    assert.equal(after(['hair | new: loose braid', 'new | red dress', 'new | long green dress']).hair, 'loose braid');
});

test('The player changes the outfit, the washed face stays washed', () => {
    const now = after(['hair | new: loose braid', 'makeup | off'], { wornAt: 2 });
    assert.equal(now.hair, 'loose braid'); assert.equal(now.makeup, ''); assert.equal(now.nails, 'лак');
});

test('"Now wet" is a condition, "washed off by the rain" is off, a new braid gives way to the old bun', () => {
    assert.equal(after(['hair | now wet and tangled']).hair, 'пучок (now wet and tangled) + чёлка');
    assert.equal(after(['волосы | теперь мокрые']).hair, 'пучок (теперь мокрые) + чёлка');
    assert.equal(after(['hair | now: loose braid']).hair, 'loose braid');
    for (const words of ['washed off by the rain', 'wiped away', 'смыт дождём', 'стёрлась']) assert.equal(after(['makeup | ' + words]).makeup, '', words);
    for (const words of ['partly washed off', 'наполовину стёрта', 'smeared']) assert.equal(after(['makeup | ' + words]).makeup, 'помада (' + words + ')', words);
    for (const words of ['распущены', 'распустила', 'let down, falling over her shoulders']) assert.equal(after(['hair | ' + words]).hair, '', words);
    assert.equal(after(['hair | new: loose braid', 'hair | on']).hair, WAS.hair);
    assert.equal(after(['makeup | new: pink gloss', 'makeup | on']).makeup, 'помада');
    assert.equal(after(['loose braid | on']).hair, 'loose braid');
});

test('The story does not touch the face when it is not followed, the clothes are followed as before', () => {
    const chat = [post('Hello.'), mark('new | red dress, заколка для волос, loose braid'), mark('makeup | off')], closet = box();
    const worn = setWorn({}, mira, { id: 'dress', off: [], at: anchorNow(chat.slice(0, 1)) }), paint = setFace({}, mira, { hair: 'bun', makeup: 'goth' }, anchorNow(chat.slice(0, 1)));
    const [row] = dressedPeople({ closet, worn, people: [mira], story: { chat, follow: true, face: false, paint } });
    assert.deepEqual(row.pieces.map(piece => piece.label), ['red dress', 'заколка для волос', 'помада', 'пучок', 'чёлка', 'лак']);
});

test('The tag wins over the outfit, and the hairstyle of the story is told as well', () => {
    const chat = [post('Hello.'), mark('hair | new: loose braid')], closet = box(), paint = setFace({}, mira, { hair: 'bun' }, anchorNow(chat.slice(0, 1)));
    const dressed = dressedPeople({ closet, worn: setWorn({}, mira, { id: 'dress', off: [], at: anchorNow(chat.slice(0, 1)) }), people: [mira], story: { chat, follow: true, paint } });
    const map = new Map([['Mira', 'white shirt']]);
    applyClosetToWardrobe(map, dressed, { priority: 'chat' });
    assert.match(map.get('Mira'), /loose braid/); assert.match(map.get('Mira'), /white shirt/); assert.doesNotMatch(map.get('Mira'), /bun|green dress/);
});
