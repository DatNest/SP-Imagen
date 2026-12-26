import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyClosetToWardrobe, closetNote, defaultCloset, dressedPeople, englishPieces, ensureCloset, normalizeLook, normalizeOutfit, normalizeShelf, repairOutfits, setFace, setWorn, slotName, tryOnPrompt } from '../wardrobe-closet.js';
import { addThings, cosmeticOf, framePaint, hasClothes, isPaint, knowOwn, newcomers, paintKind, paintWords, paintedNames, placesOf, shadeOf, wornKind } from '../wardrobe-paint.js';
import { categoryWords, parseLook, photoMessages, shelfWords, wordsMessages } from '../vanity-model.js';
import { wardrobeCoverage } from '../wardrobe-state.js';
import { FACE_REQUEST, guessSlot } from '../wardrobe-story.js';
import { guideRoutes, makeGuideSteps } from '../onboarding.js';
import { visionMessages } from '../wardrobe-vision.js';

const SLOT = 'own_tattoo1', shelf = { id: SLOT, name: 'Татуировки', about: '', wish: '' };
const dragon = { id: 'd1', slot: SLOT, text: 'black dragon tattoo on the left shoulder', label: 'дракон', brief: 'dragon tattoo on shoulder' };
const closetWith = (looks = []) => repairOutfits(Object.assign(defaultCloset(), {
    outfits: [normalizeOutfit({ id: 'o', name: 'Red', pieces: [{ id: 'p', slot: 'full', text: 'red dress', label: 'красное платье' }] })],
    looks: [normalizeLook({ id: 'l', kind: SLOT, name: 'Dragon', pieces: [dragon] }), ...looks], shelves: [shelf],
}));
const mira = { key: 'mira', name: 'Mira', aliases: [], active: true };
const wear = (closet, extra = {}) => dressedPeople({ closet, worn: setWorn({}, mira, { id: 'o', off: [] }), people: [mira], story: { chat: [], paint: setFace({}, mira, { [SLOT]: 'l' }, null) }, everyone: true, ...extra });

test('A category survives saving, a broken one is repaired and its cards are not lost', () => {
    assert.deepEqual(normalizeShelf({ id: SLOT, name: '  My   tattoos ', about: ' ink ' }), { id: SLOT, name: 'My tattoos', about: 'ink', wish: '' });
    for (const bad of [null, {}, { id: 'makeup' }, { id: 'own_' }, { id: '__proto__' }, []]) assert.equal(normalizeShelf(bad), null);
    const long = 'x'.repeat(20000); assert.equal(normalizeShelf({ id: SLOT, name: 'a', about: long }).about, long, 'nothing is cut');
    const closet = closetWith(); assert.equal(closet.looks[0].kind, SLOT); assert.equal(closet.looks[0].pieces.length, 1); assert.equal(slotName(closet, SLOT), 'Татуировки');
    closet.shelves = [{ id: SLOT, name: 'A' }, { id: SLOT, name: 'B' }, null]; repairOutfits(closet); assert.deepEqual(closet.shelves.map(one => one.name), ['A']);
    closet.shelves = []; repairOutfits(closet); assert.deepEqual(closet.shelves.map(one => one.id), [SLOT], 'the card still has a shelf');
    const old = { closet: { looks: [], outfits: [] } }; ensureCloset(old); assert.deepEqual(old.closet.shelves, []);
    // Things of one shelf never get onto another one.
    assert.equal(normalizeLook({ id: 'a', pieces: [dragon] }).pieces.length, 0); assert.equal(normalizeLook({ id: 'a', kind: SLOT, pieces: [{ slot: 'makeup', text: 'red lipstick' }] }).pieces.length, 0);
});

test('It is worn over any clothes and reaches the picture', () => {
    const closet = closetWith([normalizeLook({ id: 'm', pieces: [{ id: 'm1', slot: 'makeup', text: 'red lipstick', label: 'помада' }] })]);
    const [row] = wear(closet); assert.deepEqual(row.pieces.map(piece => piece.id), ['p', 'd1']); assert.equal(hasClothes(row.pieces), true); assert.equal(isPaint(row.pieces[1]), true);
    const records = new Map(); applyClosetToWardrobe(records, [row]); assert.match(records.get('Mira'), /red dress, black dragon tattoo on the left shoulder/);
    // Pinned to the outfit instead.
    closet.outfits[0].paint = { [SLOT]: 'l' }; assert.deepEqual(normalizeOutfit(closet.outfits[0]).paint, { [SLOT]: 'l' });
    const [pinned] = wear(closet, { story: { chat: [], paint: {} } }); assert.ok(pinned.pieces.some(piece => piece.id === 'd1'));
    const [washed] = wear(closet, { story: { chat: [], paint: setFace({}, mira, { [SLOT]: '' }, null) } }); assert.ok(!washed.pieces.some(piece => piece.id === 'd1'));
    // Without any outfit: the clothes come from the chat, and nobody counts as undressed.
    const [bare] = wear(closet, { worn: {} }); englishPieces(bare.pieces);
    const chat = new Map([['Mira', 'white shirt, jeans']]); applyClosetToWardrobe(chat, [bare]); assert.match(chat.get('Mira'), /dragon tattoo[\s\S]*white shirt, jeans/);
    assert.deepEqual(paintedNames([['Mira', dragon.text]]), ['Mira']); assert.deepEqual(paintedNames([['Mira', dragon.text + ', red dress']]), []);
    assert.deepEqual(wardrobeCoverage('no clothing'), wardrobeCoverage('no clothing')); assert.equal(wardrobeCoverage('red dress, ' + dragon.text).upper, 'covered');
});

test('The words of a category do not change what usual clothes are', () => {
    knowOwn([{ slot: SLOT, text: 'silver ring' }]);
    assert.equal(wornKind('silver ring'), SLOT); assert.equal(paintKind('silver ring'), ''); assert.equal(guessSlot('silver ring'), 'acc');
});

test('A picture shows only what its framing can show', () => {
    const words = paintWords([dragon, { slot: SLOT, text: 'rose tattoo on the right ankle', brief: 'rose tattoo' }, { slot: SLOT, text: 'black feathered wings', brief: '' }, { slot: SLOT, text: 'raven tattoo across the upper back' }]);
    const show = (text, view, extra = {}) => framePaint(text, { view, words, ...extra });
    assert.equal(show(dragon.text, 'upper_front'), dragon.text); assert.equal(show(dragon.text, 'face'), ''); assert.equal(show(dragon.text, 'full_front', { sure: true }), dragon.brief);
    const rose = 'rose tattoo on the right ankle'; assert.equal(show(rose, 'upper_front'), ''); assert.equal(show(rose, 'thighs'), ''); assert.equal(show(rose, 'legs'), rose); assert.equal(show(rose, ''), 'rose tattoo');
    assert.equal(show('raven tattoo across the upper back', 'upper_front'), ''); assert.equal(show('raven tattoo across the upper back', 'upper_back'), 'raven tattoo across the upper back');
    assert.equal(show('black feathered wings', 'upper_front'), 'black feathered wings', 'no place is named: it stays'); assert.equal(show('black feathered wings', '', { sure: true }), '');
    assert.equal(show(dragon.text + ' (wet)', 'upper_front'), dragon.text + ' (wet)');
    assert.deepEqual(placesOf('a gold ring on the left hand'), ['hands']); assert.deepEqual(placesOf('something odd'), []); assert.deepEqual(placesOf('tattoo of an eye on the left forearm'), ['arms']); assert.deepEqual(placesOf('dragon head tattoo across the upper back'), ['back']);
    assert.deepEqual(placesOf('small star on the left shoulder blade'), ['back']); assert.deepEqual(placesOf('round black sunglasses'), ['head']);
});

test('The portrait is framed by the place of the thing', () => {
    const entry = { subject: 'girl', base: 'red hair' }, draw = text => tryOnPrompt({ entry, outfit: { partial: false }, pieces: [{ slot: SLOT, text }] });
    assert.match(draw('rose tattoo on the right ankle'), /full body[\s\S]*shorts/); assert.match(draw(dragon.text), /upper body[\s\S]*sleeveless/); assert.match(draw('raven tattoo across the upper back'), /from behind/);
    assert.match(draw('round gold eyeglasses'), /portrait, close-up/); assert.match(draw('silver ring on the left hand'), /hands raised near face/); assert.match(draw('black feathered wings'), /upper body/);
    assert.match(tryOnPrompt({ entry, outfit: { partial: false }, pieces: [{ slot: 'makeup', text: 'red lipstick' }], near: true }), /extreme close-up of the face(?![\s\S]*t-shirt)/, 'make-up alone is a face');
});

test('The role-play model is told the name of the category', () => {
    const closet = closetWith(), dressed = wear(closet).map(row => ({ ...row, off: [] })), note = closetNote(dressed, { log: true, shelves: closet.shelves });
    assert.match(note, /красное платье; Татуировки: дракон/); assert.ok(!note.includes(FACE_REQUEST), 'the rows about hair and make-up are asked for only when there are some');
    assert.match(closetNote(dressed), /Моя категория: дракон/);
});

test('The story: other clothes leave the tattoo on, and it may be taken off by its name', () => {
    const closet = closetWith(), ids = rows => { const chat = [{ is_user: false, mes: 'x\n' + rows.map(row => '<!--[wear: ' + row + ']-->').join('\n'), send_date: '1' }]; return wear(closet, { story: { chat, paint: setFace({}, mira, { [SLOT]: 'l' }, null) } })[0]?.pieces.map(piece => piece.label); };
    assert.deepEqual(ids(['Mira | new | синий халат, дракон']).sort(), ['дракон', 'синий халат']);
    assert.deepEqual(ids(['Mira | new | nothing']), ['дракон']);
    assert.deepEqual(ids(['Mira | дракон | off']), ['красное платье']);
});

test('The model is told what the category is: the words of the player or its name', () => {
    assert.equal(categoryWords(shelf), 'Татуировки'); assert.equal(categoryWords({ ...shelf, about: 'рисунки $& на теле' }), 'Татуировки (рисунки $& на теле)');
    const text = (about, prompt = '') => photoMessages('data:x', '', prompt, SLOT, false, { ...shelf, about })[0].content[0].text;
    assert.match(text(''), /one category only: Татуировки\.[\s\S]+ANSWER FORMAT/); assert.match(text('рисунки $& на теле'), /Татуировки \(рисунки \$& на теле\)/); assert.doesNotMatch(text(''), /\{\{/);
    assert.match(text('ink', 'MY OWN'), /^MY OWN\n\nTHE CATEGORY\nТатуировки \(ink\)[\s\S]+ANSWER FORMAT/, 'an edited text without the mark still names the category');
    assert.match(wordsMessages('дракон', '', SLOT, false, shelf)[0].content, /Татуировки[\s\S]+дракон/);
    const got = parseLook('{"name":"Дракон","items":[{"en":"black dragon tattoo, on the back","short":"dragon tattoo","ru":"дракон"},{"en":"black dragon tattoo, on the back"},{"en":""}]}', 'nothing', SLOT);
    assert.deepEqual(got.pieces.map(({ slot, label, brief }) => [slot, label, brief]), [[SLOT, 'дракон', 'dragon tattoo']]);
    assert.throws(() => parseLook('{"items":[]}', 'nothing', SLOT), /nothing/); assert.throws(() => parseLook('sorry', 'nothing', SLOT), /не списком/);
});

test('A thing described by hand says what it is', () => {
    assert.equal(shelfWords('дракон на плече', shelf), 'Татуировки — дракон на плече'); assert.equal(shelfWords('татуировка: дракон', shelf), 'татуировка: дракон');
    assert.equal(shelfWords('дракон', { name: 'Моё', about: 'Тату на теле. Рисунок и место' }), 'Тату на теле — дракон'); assert.equal(shelfWords('  ', shelf), '');
    assert.equal(shelfWords('дракон', { name: 'Тату', about: 'модель должна смотреть только на рисунки, без шрамов' }), 'Тату — дракон', 'an instruction does not get into the picture');
    assert.equal(shelfWords('black dragon tattoo', shelf), 'black dragon tattoo');
});

test('The guide shows the dressing table itself', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8'), steps = guideRoutes(makeGuideSteps(true)).find(route => route.id === 'wardrobe').steps;
    assert.deepEqual(steps.filter(step => step.view === 'wardrobe-table').map(step => step.title), ['Новый мейк', 'Собрать свой', 'Свои категории']);
    assert.match(read('index.js'), /view==='wardrobe-table'\?'tab-table':'tab-outfits'/); assert.ok(steps.some(step => /Промпты столика/.test(step.text)));
    for (const key of ['add-photo', 'way-make', 'shelf-add']) assert.ok(read('vanity-window.js').includes("'" + key + "'"), key);
});

test('The prompts of the table are changed in the settings of the wardrobe', () => {
    const code = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    for (const key of ['makeup', 'hair', 'nails', 'shelf']) for (const way of ['photo', 'words']) assert.ok(code.includes("['" + key + '_' + way + "', '"), key + way);
});

test('The effect of eyeshadow and lips is asked for, also with a prompt of one\'s own', () => {
    const read = prompt => photoMessages('data:x', '', prompt)[0].content[0].text, usual = read('');
    for (const word of ['matte', 'satin', 'wet-look', 'liquid metal', 'metallic', 'foil', 'shimmer', 'glitter', 'duochrome', 'holographic']) assert.ok(usual.includes(word), word);
    assert.match(read('MY OWN'), /^MY OWN[\s\S]+For eyeshadow and lipstick always name the effect/); assert.match(wordsMessages('dark lips')[0].content, /effect of the eyeshadow and of the lips is always named/);
    assert.match(visionMessages('data:x')[0].content[0].text, /For eyeshadow and lipstick always name the effect/); assert.doesNotMatch(visionMessages('data:x', '', '', false)[0].content[0].text, /eyeshadow/);
    // Whatever the effect is called, it stays make-up and keeps its words.
    const items = ['liquid metal silver eyeshadow with a molten film on the lids', 'wet-look cherry lipstick with sharp highlights', 'matte taupe eyeshadow with liquid silver shimmer on the centre of the lids', 'duochrome violet eyeshadow with a shift to green', 'vinyl black lipstick'];
    const got = parseLook(JSON.stringify({ name: 'x', items: items.map(en => ({ slot: 'makeup', en, ru: 'вещь' })) }), 'nothing', 'makeup');
    assert.deepEqual(got.pieces.map(piece => piece.text), items); for (const text of items) assert.equal(paintKind(text), 'makeup', text);
});

test('Where every shade lies and how it is blended', () => {
    const read = prompt => photoMessages('data:x', '', prompt)[0].content[0].text, usual = read('');
    for (const words of ['the inner corner', 'the centre of the lid', 'the outer corner', 'the crease', 'softly blended', 'beyond the contour', 'the waterline', 'the end of the brow']) assert.ok(usual.includes(words), words);
    assert.match(read('MY OWN'), /one item for each shade, always with its place on the eye/); assert.match(wordsMessages('goth')[0].content, /Every shade of eyeshadow is a separate thing/);
    const things = [
        { en: 'matte black eyeshadow on the centre of the lids fading into the crease', short: 'black eyeshadow', ru: 'чёрные тени в центре' },
        { en: 'sheer lilac eyeshadow softly blended in the inner corners of the eyes', short: '', ru: 'лиловые тени в уголках' },
        { en: 'crisp black eyeliner with a long thin wing lifted to the end of the brow', short: 'winged eyeliner', ru: 'длинная стрелка' },
        { en: 'glossy cherry lipstick blurred past the contour with darker corners', short: 'cherry lipstick', ru: 'вишнёвая помада с размытым краем' },
    ];
    const { pieces } = parseLook(JSON.stringify({ name: 'x', items: things.map(item => ({ slot: 'makeup', ...item })) }), 'nothing', 'makeup');
    assert.deepEqual(pieces.map(piece => piece.text), things.map(item => item.en)); assert.deepEqual(pieces.map(cosmeticOf), ['shadow', 'shadow', 'liner', 'lips']);
    // Both shades stay, each with its own place, and the lipstick is not taken for hair or clothes.
    const look = normalizeLook({ id: 'x', pieces }), words = paintWords(look.pieces), show = (view, sure = false) => look.pieces.map(piece => framePaint(piece.text, { view, sure, words })).filter(Boolean);
    assert.equal(look.pieces.length, 4); assert.deepEqual(show('face'), things.map(item => item.en)); assert.ok(!show('full_front', true).some(text => /lilac/.test(text)), 'a haze in the corner of the eye is not seen from afar');
    assert.deepEqual(addThings([], pieces).length, 4); for (const { en } of things) assert.equal(paintKind(en), 'makeup', en);
});

test('How make-up is put on does not change what it is', () => {
    const rows = {
        lips: ['glossy cherry lipstick blurred past the contour with darker corners', 'matte red lipstick overlined beyond the contour', 'berry lipstick fading from the centre to the edges', 'wet-look nude lipstick slightly outside the lip contour'],
        shadow: ['matte black eyeshadow smoked along the lower lashes', 'smoky grey eyeshadow blended up to the brows', 'liquid metal silver eyeshadow layered over the lids', 'shimmery pink eyeshadow melting into lilac glitter', 'pearl white eyeshadow placed beneath the brows'],
        liner: ['thick black eyeliner smudged into the lower lashes', 'crisp black eyeliner extending past the outer corner', 'black eyeliner lifted toward the brows'],
        cheeks: ['soft peach blush swept over the nose and up to the temples', 'soft brown contour blended below the cheekbones'], gloss: ['clear lip gloss dabbed at the centre of the lips'], lashes: ['long black false lashes reaching the brows'], brows: ['soft brown brows brushed up'],
    };
    for (const [kind, texts] of Object.entries(rows)) for (const text of texts) { assert.equal(cosmeticOf({ slot: 'makeup', text, label: '' }), kind, text); assert.equal(paintKind(text), 'makeup', text); }
    for (const text of ['white top with a lipstick print', 'lipstick stained collar', 'black dress falling past the knees', 'jacket slipping off the shoulders', 'eyeshadow palette bag']) assert.equal(paintKind(text), '', text);
});

test('The colour is an exact shade, and a rare one is read as well', () => {
    for (const part of ['makeup', 'nails']) {
        const text = photoMessages('data:x', '', '', part)[0].content[0].text;
        assert.match(text, /always the exact shade and never a bare red/, part); assert.match(photoMessages('data:x', '', 'MY OWN', part)[0].content[0].text, /exact shade in two or three words/, part);
        assert.match(wordsMessages('red', '', part)[0].content, /colour the client has named is not changed/, part);
    }
    assert.match(visionMessages('data:x')[0].content[0].text, /dusty greyish mauve eyeshadow/);
    const shades = { 'matte brown-toned raspberry lipstick': '#a62458', 'wet-look burnt sienna eyeshadow on the outer corner': '#a34a26', 'dusty greyish mauve eyeshadow softly blended up to the brows': '#b0788c', 'cold blue-based cherry lipstick blurred past the contour': '#8f1730', 'muddy olive gold eyeshadow': '#d0a240' };
    for (const [text, colour] of Object.entries(shades)) { assert.equal(shadeOf({ slot: 'makeup', text, label: '' }), colour, text); assert.equal(paintKind(text), 'makeup', text); }
});

test('The lists in the prompts are examples and not a menu', () => {
    const photo = photoMessages('data:x')[0].content[0].text, own = photoMessages('data:x', '', 'MY OWN')[0].content[0].text;
    for (const text of [photo, wordsMessages('goth')[0].content]) assert.match(text, /only gives examples and is not a menu to choose from/);
    assert.match(photo, /something that is not named here, describe it just as exactly/); assert.match(photo, /name it in your own words/);
    for (const text of [own, visionMessages('data:x')[0].content[0].text]) { assert.match(text, /duochrome or any other\)/); assert.match(text, /any shade there is/); }
    assert.match(photoMessages('data:x', '', '', 'nails')[0].content[0].text, /cat-eye and so on/);
});

test('Face paint: every detail has its exact place and reaches the picture', () => {
    for (const text of [photoMessages('data:x')[0].content[0].text, wordsMessages('cat')[0].content]) for (const words of ['on the tip of the nose', 'right under the lower lash line', 'from the corner of the mouth to the cheekbone']) assert.ok(text.includes(words), words);
    for (const text of [photoMessages('data:x', '', 'MY OWN')[0].content[0].text, visionMessages('data:x')[0].content[0].text]) assert.match(text, /one item for each painted detail, named face paint, with its exact place/);
    const things = ['black face paint with a small rounded patch on the tip of the nose', 'white face paint with three tiny dots right under the lower lash line of both eyes', 'black face paint with two thin whisker lines from the corner of the mouth to the cheekbone',
        'grey face paint with a soft edge along the hairline', 'chalk white face paint covering the whole face down to the jaw', 'red face paint smeared from the lips to the left ear', 'tiny black hearts on the left cheekbone', 'fake stitches across the mouth'];
    const { pieces } = parseLook(JSON.stringify({ name: 'cat', items: things.map(en => ({ slot: 'makeup', en, short: '', ru: 'грим' })) }), 'nothing', 'makeup');
    assert.deepEqual(pieces.map(piece => piece.text), things);
    const look = normalizeLook({ id: 'x', pieces }), words = paintWords(look.pieces);
    for (const view of ['face', 'head', 'upper_front']) assert.equal(look.pieces.map(piece => framePaint(piece.text, { view, words })).filter(Boolean).length, things.length, view);
    assert.deepEqual(look.pieces.map(piece => framePaint(piece.text, { view: 'face', words })), things);
    // Many details of one kind lie side by side and do not push each other out, and the place does not turn them into brows or lips.
    assert.equal(addThings([], pieces).length, things.length); assert.deepEqual([...new Set(pieces.map(cosmeticOf))], ['paint']);
});

test('Details of one shade are not taken for the same thing, the shades of an eye stay together', () => {
    const P = (id, text, label) => ({ id, slot: 'makeup', text, label }), news = (old, found) => newcomers(old, found).map(row => row.piece.id);
    const nose = P('1', 'black face paint with a dot on the tip of the nose', 'чёрный грим');
    assert.deepEqual(news([nose], [P('2', 'black face paint with a dot on the chin', 'чёрный грим'), P('3', nose.text, 'грим')]), ['2']);
    assert.deepEqual(news([P('1', 'matte red lipstick', 'помада')], [P('2', 'velvet red lipstick', 'помада')]), [], 'one lipstick in other words is the same lipstick');
    const black = P('1', 'matte black eyeshadow on the centre of the lids', 'тени'), found = [P('2', black.text, 'тени'), P('3', 'sheer lilac eyeshadow in the inner corners', 'тени')];
    assert.deepEqual(news([black], found), ['2', '3']); assert.deepEqual(addThings([black], newcomers([black], found).map(row => row.piece)).map(piece => piece.id), ['2', '3'], 'black is not lost when lilac is added');
    assert.deepEqual(news([black], [found[0]]), []);
});
