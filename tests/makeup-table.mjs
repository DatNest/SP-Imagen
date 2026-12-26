import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyClosetToWardrobe, defaultCloset, dressedPeople, lookPictures, normalizeLook, normalizeOutfit, repairOutfits, setFace, setWorn, visiblePieces, wornOutfit } from '../wardrobe-closet.js';
import { anchorNow, settleAnchors } from '../wardrobe-story.js';
import { aboutNails, cosmeticOf, nailWords, paintedNames, paintOutfit, paintSources, shadeOf } from '../wardrobe-paint.js';
import { toggleWish } from '../vanity-window.js';
import { lookFromWords, parseLook, photoMessages, wordsMessages } from '../vanity-model.js';
import { strokeOf } from '../tab-swipe.js';
import { tryOnPrompt } from '../wardrobe-closet.js';
import { clothesFor, outfitChoices } from '../prompt-wardrobe.js';
import { splitPrompt } from '../prompt-areas.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';

const P = (id, slot, text, label = text) => ({ id, slot, text, label });
const goth = normalizeLook({ id: 'goth', owner: 'character_mira', name: 'Готика', pieces: [P('g1', 'makeup', 'matte cherry lipstick'), P('g2', 'nails', 'black nails')] });
const day = normalizeLook({ id: 'day', name: 'День', pieces: [P('d1', 'makeup', 'peach blush')] });
const ball = normalizeOutfit({ id: 'ball', owner: 'character_mira', name: 'Бал', pieces: [P('b1', 'full', 'long green dress'), P('b2', 'makeup', 'coral lipstick'), P('b3', 'nails', 'pink nails')] });
const coat = normalizeOutfit({ id: 'coat', owner: 'character_mira', name: 'Дорога', pieces: [P('c1', 'outer', 'grey parka')] });
const mira = { key: 'character_mira', name: 'Mira', aliases: ['Mira'], role: 'character', active: true, inLibrary: true };
const closet = (extra = {}) => ({ ...defaultCloset(), outfits: structuredClone([ball, coat]), looks: structuredClone([goth, day]), ...extra });
const words = pieces => pieces.map(piece => piece.text).sort();
let clock = 0;
const post = mes => ({ mes, name: 'Mira', is_user: false, send_date: '2026-01-01T00:00:' + String(clock++).padStart(4, '0') });
const mark = row => post('Text.\n<!--[wear: Mira | ' + row + ']-->');

test('Put on now beats the pin, the pin beats the photo; each slot apart', () => {
    const looks = [goth, day], pinned = { ...ball, paint: { makeup: 'day' } };
    assert.deepEqual(words(paintOutfit(pinned, null, looks).pieces), ['long green dress', 'peach blush', 'pink nails']);
    assert.deepEqual(words(paintOutfit(pinned, { makeup: 'goth' }, looks).pieces), ['black nails', 'long green dress', 'matte cherry lipstick'], 'the other half of the look goes with it');
    assert.deepEqual(words(paintOutfit(pinned, { makeup: '' }, looks).pieces), ['long green dress', 'pink nails'], 'washed off');
    assert.deepEqual(words(paintOutfit(pinned, { makeup: 'auto', nails: 'goth' }, looks).pieces), ['black nails', 'long green dress', 'peach blush'], 'given back to the outfit');
    assert.deepEqual(words(paintOutfit({ ...ball, paint: { makeup: 'gone' } }, { nails: 'gone' }, looks).pieces), words(ball.pieces), 'a deleted look leaves what was there');
    assert.equal(paintOutfit(ball, null, looks), ball, 'nothing is copied without need');
    assert.equal(ball.pieces.length, 3);
    assert.deepEqual(Object.values(paintSources(pinned, { nails: '' }, looks)).map(item => item.from), ['outfit', '', 'washed']);
});

test('The choice survives the repair and the wardrobe without outfits works', () => {
    const fixed = repairOutfits({ ...defaultCloset(), looks: [goth, goth, null, { id: 'x', pieces: [P('1', 'top', 'shirt'), P('2', 'nails', 'red nails')], photo: 'https://evil/x.png' }], outfits: [{ ...ball, paint: { makeup: 'goth', top: 'z', nails: 5 } }] });
    assert.deepEqual(fixed.looks.map(look => [look.id, look.pieces.length, look.photo]), [['goth', 2, ''], ['x', 1, '']]);
    assert.deepEqual(fixed.outfits[0].paint, { makeup: 'goth' });
    const paint = setFace(undefined, mira, { makeup: 'goth', nails: 'goth' }, null);
    const rows = dressedPeople({ closet: closet({ outfits: [] }), scene: '', people: [mira], worn: undefined, story: { chat: [], paint } });
    assert.equal(rows.length, 1); assert.equal(rows[0].outfit.id, ''); assert.deepEqual(words(rows[0].pieces), ['black nails', 'matte cherry lipstick']);
    const said = new Map([['Mira', 'red wool coat, scarlet lipstick']]); applyClosetToWardrobe(said, rows, { priority: 'closet' });
    assert.match(said.get('Mira'), /matte cherry lipstick.*red wool coat/); assert.doesNotMatch(said.get('Mira'), /scarlet/);
});

test('With the tags in charge only the make-up put on now is added', () => {
    const paint = setFace(undefined, mira, { makeup: 'goth' }, null), box = closet(), worn = setWorn(undefined, mira, { id: 'ball', off: [] });
    const row = extra => { const said = new Map([['Mira', 'blue shirt']]); applyClosetToWardrobe(said, dressedPeople({ closet: box, scene: '', people: [mira], worn, story: { chat: [], ...extra } }), { priority: 'chat' }); return said.get('Mira'); };
    assert.match(row({ paint }), /matte cherry lipstick.*blue shirt/); assert.doesNotMatch(row({ paint }), /green dress/);
    assert.doesNotMatch(row({}), /lipstick|dress/);
});

test('Undressed or changed by the story, the face stays; a smear stays with it', () => {
    const box = closet(), chat = [post('0')], at = anchorNow(chat), worn = setWorn(undefined, mira, { id: 'ball', off: [], at }), paint = setFace(undefined, mira, { makeup: 'goth', nails: 'goth' }, at);
    const now = (more, face = paint) => wornOutfit(box, worn, mira, { chat: [...chat, ...more], follow: true, paint: face }), list = value => visiblePieces(value).map(piece => piece.text + (piece.note ? ' (' + piece.note + ')' : '')).sort();
    assert.deepEqual(list(now([mark('new | nothing')])), ['black nails', 'matte cherry lipstick'], 'undressed is not washed');
    assert.deepEqual(list(now([mark('new | nothing')], null)), ['coral lipstick', 'pink nails'], 'the make-up of the photo stays too');
    assert.deepEqual(list(now([mark('new | red silk robe')])), ['black nails', 'matte cherry lipstick', 'red silk robe']);
    assert.deepEqual(list(now([mark('new | red silk robe, scarlet lipstick')])), ['black nails', 'red silk robe', 'scarlet lipstick'], 'named in the story, it replaces the old one');
    const smear = [mark('matte cherry lipstick | smeared'), mark('new | red silk robe')];
    assert.deepEqual(list(now(smear)), ['black nails', 'matte cherry lipstick (smeared)', 'red silk robe']);
    const later = setFace(paint, mira, { makeup: 'goth', nails: 'goth' }, anchorNow([...chat, ...smear]));
    assert.deepEqual(list(now(smear, later)), ['black nails', 'matte cherry lipstick', 'red silk robe'], 'put on anew it is whole');
    const rows = dressedPeople({ closet: box, scene: '', people: [mira], worn: undefined, story: { chat: [...chat, mark('matte cherry lipstick | smeared')], follow: true, paint } });
    assert.match(JSON.stringify(rows[0].pieces), /smeared/, 'also with clothes from the chat');
});

test('An anchor moves with the chat, a washed face stays washed', () => {
    const chat = [post('a'), post('b'), post('c')], paint = setFace(undefined, mira, { makeup: '' }, anchorNow(chat));
    settleAnchors(paint, chat.slice(0, 2), null);
    assert.equal(paint.character_mira.marks.makeup.id, '');
    assert.equal(setFace(paint, mira, { makeup: 'auto' }, null).character_mira ?? null, null);
});

test('One outfit into a finished prompt: the face of the picture stays, a pinned look comes along', () => {
    const prompt = '1girl, garden | girl, mira, brown hair, blue shirt, scarlet lipstick, smiling', put = (id, box) => clothesFor({ closet: box, people: [mira], prompt, map: {}, index: 0, now: 'blue shirt, scarlet lipstick', outfitId: id }).text;
    assert.equal(splitPrompt(prompt).people.length, 1);
    assert.match(put('coat', closet({ outfits: [structuredClone(coat)] })), /grey parka.*scarlet lipstick/);
    const pinned = put('coat', closet({ outfits: [{ ...structuredClone(coat), paint: { makeup: 'goth', nails: 'goth' } }] }));
    assert.match(pinned, /matte cherry lipstick/); assert.doesNotMatch(pinned, /scarlet/);
});

test('The answer of the model: only cosmetics, no repeats, commas do not split a phrase', () => {
    const look = parseLook('Here: ```json\n' + JSON.stringify({ name: 'Бал', items: [{ slot: 'makeup', en: 'glossy berry lipstick, dark outline', short: 'berry lipstick', ru: 'Помада' }, { slot: 'makeup', en: 'glossy berry lipstick, dark outline', ru: 'Помада' },
        { slot: 'top', en: 'white shirt', ru: 'Рубашка' }, { slot: 'makeup', en: 'long black nails', ru: 'Ногти' }] }) + '\n```', 'пусто');
    assert.deepEqual(look.pieces.map(piece => piece.slot), ['makeup', 'nails']);
    assert.ok(!look.pieces[0].text.includes(',')); assert.equal(look.pieces[0].brief, 'berry lipstick');
    assert.throws(() => parseLook('{"items":[{"slot":"top","en":"shirt","ru":"r"}]}', 'пусто'), /пусто/);
    assert.throws(() => parseLook('I cannot help', 'пусто'), /I cannot help/);
});

test('The wish goes whole, one text request; the prompts can be edited', async () => {
    const wish = 'готика '.repeat(3000).trim(), asked = [];
    await lookFromWords({ wish, textApi: { mode: 'direct', endpoint: 'http://127.0.0.1/v1', approvedOrigin: 'http://127.0.0.1', model: 'm', apiKey: 'k' }, generate: async (_, messages) => { asked.push(messages); return '{"name":"a","items":[{"slot":"makeup","en":"red lipstick","ru":"Помада"}]}'; } });
    assert.equal(asked.length, 1); assert.ok(asked[0][0].content.includes(wish));
    for (const key of ['makeup_photo', 'makeup_words']) { assert.ok(CODE_PROMPT_LABELS[key]); assert.ok(CODE_PROMPT_DEFAULTS[key].length > 100); }
    assert.match(wordsMessages('x', 'MY OWN')[0].content, /^MY OWN[\s\S]+ANSWER FORMAT/); assert.match(photoMessages('data:x', '', 'MY OWN')[0].content[0].text, /^MY OWN/);
});

test('The drawings: the thing and its shade', () => {
    const of = text => [cosmeticOf(P('1', /nails/.test(text) ? 'nails' : 'makeup', text)), shadeOf(P('1', 'makeup', text))];
    assert.deepEqual(of('matte black cherry lipstick with crisp edges'), ['lips', '#8f1730']);
    assert.deepEqual(of('rose gold eyeshadow'), ['shadow', '#d99a86']);
    assert.equal(of('black winged eyeliner')[0], 'liner'); assert.equal(of('thick mascara')[0], 'lashes'); assert.equal(of('short red nails')[0], 'nails');
    assert.equal(cosmeticOf(P('1', 'makeup', 'вишнёвая помада')), 'lips'); assert.equal(shadeOf(P('1', 'makeup', 'вишнёвая помада')), '#8f1730');
});

test('Make-up alone is not an undressed person: the director is told so', () => {
    assert.deepEqual(paintedNames(new Map([['A', 'matte cherry lipstick, black nails'], ['B', 'no clothing, red lipstick'], ['C', 'red coat, black nails'], ['D', '']])), ['A']);
    assert.match(readFileSync(new URL('../runtime.js', import.meta.url), 'utf8'), /CLOTHES NOT RECORDED/);
});

test('A face chart is a reference too: read the make-up, not the bald head', () => {
    const text = photoMessages('data:x')[0].content[0].text;
    for (const word of ['face chart', 'bald head', 'legend', 'finished blended make-up', 'piercings']) assert.ok(text.includes(word), word);
    const look = parseLook(JSON.stringify({ name: 'Карта', items: [['soft brown contour under the cheekbones', 'Контур'], ['creamy light concealer under the eyes', 'Консилер'], ['small black beauty mark under the left eye', 'Мушка'], ['white pearl highlight on the inner corners', 'Сияние'], ['silver hoop earring', 'Серёжка']].map(([en, ru], i) => ({ slot: i === 4 ? 'acc' : 'makeup', en, ru })) }), 'x');
    assert.deepEqual(look.pieces.map(piece => [piece.label, cosmeticOf(piece)]), [['Контур', 'cheeks'], ['Консилер', 'cheeks'], ['Мушка', 'paint'], ['Сияние', 'cheeks']]);
    assert.deepEqual(paintedNames([['A', 'small black beauty mark under the left eye, soft brown contour under the cheekbones']]), ['A']);
});

test('The picture of a look: nobody\'s face is drawn, the choice for the shelf is kept', () => {
    const view = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8');
    assert.doesNotMatch(view, /faceSketch|spv-face|is-skin/);
    assert.equal(normalizeLook({ id: 'a', cover: 'portrait' }).cover, 'portrait');
    assert.equal(normalizeLook({ id: 'a', cover: 'tryon' }).cover, 'tryon'); assert.equal(normalizeLook({ id: 'a', cover: 'mannequin' }).cover, undefined);
    assert.equal('cover' in normalizeLook({ id: 'a', cover: 'x' }), false);
});

test('A wish for the photo: whole, stronger than the rules, kept with the look', () => {
    const wish = 'без родинок, ' + 'помаду темнее '.repeat(2000).trim(), text = photoMessages('data:x', wish)[0].content[0].text;
    assert.ok(text.endsWith(wish)); assert.match(text, /ANSWER FORMAT[\s\S]+THE WISH OF THE USER[\s\S]+stronger than the rules/);
    assert.doesNotMatch(photoMessages('data:x', '  ')[0].content[0].text, /THE WISH/);
    assert.equal(normalizeLook({ id: 'a', ask: wish }).ask, wish); assert.equal('ask' in normalizeLook({ id: 'a', ask: ' ' }), false);
    assert.equal(repairOutfits({ ...defaultCloset() }).lookWish, '');
    assert.equal(toggleWish('', 'без родинок'), 'без родинок');
    assert.equal(toggleWish('помаду темнее,', 'без страз'), 'помаду темнее, без страз');
    assert.equal(toggleWish('Без родинок, помаду темнее', 'без родинок'), 'помаду темнее');
});

test('Make-up from the table does not stand for clothes that were never described', () => {
    const outfit = (id, pieces) => normalizeOutfit({ id, name: id, paint: { makeup: 'goth' }, pieces });
    const closet = { ...defaultCloset(), looks: [goth], outfits: [outfit('bare', []), outfit('dress', [P('d', 'full', 'green dress')])] };
    assert.deepEqual(outfitChoices({ closet, people: [], name: 'Mira' }).map(item => item.id), ['dress']);
    const source = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    assert.match(source, /described = Boolean\(find\(outfit\.id\)\?\.pieces\.length\)/); assert.match(source, /if \(!described && !jobs\.has\(outfit\.id\)\)/);
});
test('The photo of an outfit that goes away stays with the make-up read from it', () => {
    const source = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    for (const name of ['replacePhoto', 'removeOutfit']) assert.match(source.slice(source.indexOf('async function ' + name)).split('\n    }\n')[0], /vanity\.adopt\(id, /, name);
});

test('Manicure has a shelf of its own: nails alone move there, older make-up with nails stays whole', () => {
    const box = repairOutfits({ ...defaultCloset(), looks: [goth, day, { id: 'n', pieces: [P('1', 'nails', 'red nails')] }, { id: 'e', kind: 'nails', pieces: [P('1', 'makeup', 'red lipstick'), P('2', 'nails', 'gold nails')] }, { id: 'h', kind: 'hair', pieces: [P('1', 'hair', 'high bun')] }, { id: 'new', kind: 'nails' }] });
    assert.deepEqual(box.looks.map(look => [look.id, look.kind || 'makeup', look.pieces.length]), [['goth', 'makeup', 2], ['day', 'makeup', 1], ['n', 'nails', 1], ['e', 'makeup', 2], ['h', 'hair', 1], ['new', 'nails', 0]]);
    assert.equal(box.looks.at(-1).name, 'Новый маникюр'); assert.equal(box.nailWish, '');
    const red = box.looks[2];
    assert.deepEqual(words(paintOutfit(ball, { makeup: 'goth', nails: 'n' }, [goth, red]).pieces), ['long green dress', 'matte cherry lipstick', 'red nails'], 'another manicure over the same make-up');
    assert.deepEqual(words(paintOutfit({ ...ball, paint: { nails: 'n' } }, null, [red]).pieces), ['coral lipstick', 'long green dress', 'red nails']);
});

test('Make-up is read without the nails unless the player names them; the manicure is read alone', () => {
    const answer = (...items) => JSON.stringify({ name: 'a', items: items.map(([slot, en]) => ({ slot, en, ru: en })) }), both = answer(['makeup', 'red lipstick'], ['nails', 'black nails']), kinds = look => look.pieces.map(piece => piece.slot);
    assert.deepEqual(kinds(parseLook(both, 'x', 'makeup', false)), ['makeup']); assert.deepEqual(kinds(parseLook(both, 'x', 'makeup', true)), ['makeup', 'nails']);
    assert.throws(() => parseLook(answer(['nails', 'black nails']), 'x', 'makeup', false), /Маникюр/);
    const nails = parseLook(answer(['nails', 'glossy cherry red with thin gold lines'], ['nails', 'tiny silver rhinestones'], ['makeup', 'red lipstick'], ['acc', 'gold ring'], ['nails', '']), 'x', 'nails');
    assert.deepEqual(nails.pieces.map(piece => [piece.slot, piece.text]), [['nails', 'glossy cherry red fingernails with thin gold lines'], ['nails', 'tiny silver rhinestones fingernails']], 'the artist must know that these are nails');
    assert.match(photoMessages('data:x')[0].content[0].text, /leave them out/); assert.doesNotMatch(photoMessages('data:x', 'и ногти тоже')[0].content[0].text, /leave them out/);
    assert.match(wordsMessages('готика, острые ногти')[0].content, /"nails" for fingernails/); assert.match(photoMessages('data:x', '', '', 'nails')[0].content[0].text, /Describe the manicure[\s\S]+slot":"nails"/);
    for (const key of ['nails_photo', 'nails_words']) { assert.ok(CODE_PROMPT_LABELS[key]); assert.ok(CODE_PROMPT_DEFAULTS[key].length > 100); }
    for (const text of ['без ногтей', 'лаком', 'красный лак', 'маникюр', 'long nails']) assert.ok(aboutNails(text), text);
    for (const text of ['лаковые губы', 'помада', 'snails', 'лакомый']) assert.ok(!aboutNails(text), text);
    assert.equal(nailWords('красный матовый'), 'красный матовый маникюр'); assert.equal(nailWords('red toenails'), 'red toenails'); assert.equal(nailWords(''), '');
});

test('A stroke of the finger turns the tabs, scrolling and the edge of the screen do not', () => {
    const stroke = (dx, dy = 0, more = {}) => strokeOf({ dx, dy, time: 200, from: 180, width: 360, ...more });
    assert.deepEqual([stroke(-90), stroke(90), stroke(-90, 40), stroke(-90, 70), stroke(-40), stroke(5, -300)], [1, -1, 1, 0, 0, 0]);
    assert.deepEqual([stroke(120, 0, { from: 8 }), stroke(-120, 0, { from: 350 }), stroke(-120, 0, { time: 1500 })], [0, 0, 0]);
});

test('Nothing is lost on the shelves: what lies in a card decides where it stands', () => {
    const open = looks => repairOutfits({ ...defaultCloset(), looks }).looks[0], slots = ['makeup', 'nails', 'hair'];
    for (let mask = 0; mask < 27; mask++) for (const kind of [undefined, 'nails', 'makeup', 'odd']) {
        const pieces = [mask % 3, Math.floor(mask / 3) % 3, Math.floor(mask / 9)].map((n, i) => P(String(i), slots[n], 'thing ' + i)), look = open([{ id: 'x', kind, pieces }]), kept = pieces.filter(piece => piece.slot !== 'hair');
        assert.equal(look.pieces.length, kept.length); assert.equal(look.kind, kept.length ? kept.every(piece => piece.slot === 'nails') ? 'nails' : undefined : kind === 'nails' ? 'nails' : undefined);
        assert.deepEqual(open([JSON.parse(JSON.stringify(look))]), look, 'the second opening changes nothing');
    }
});

test('A photo of hands on the shelf of make-up is not paid for in vain, and a portrait shows no feet', () => {
    const nails = '{"name":"a","items":[{"slot":"nails","en":"red nails","ru":"Лак"}]}', both = '{"name":"a","items":[{"slot":"nails","en":"red nails"},{"slot":"makeup","en":"red lipstick"}]}';
    assert.deepEqual(parseLook(nails, 'x', 'makeup', 'alone').pieces.map(piece => piece.slot), ['nails']); assert.deepEqual(parseLook(both, 'x', 'makeup', 'alone').pieces.map(piece => piece.slot), ['makeup']);
    assert.throws(() => parseLook(nails, 'x', 'makeup', false), /Маникюр/);
    const entry = { name: 'M', subject: 'girl', base: 'brown hair' }, draw = pieces => tryOnPrompt({ entry, outfit: { partial: true }, pieces }), hands = P('1', 'nails', 'cherry nails'), toes = P('2', 'nails', 'white toenails');
    assert.doesNotMatch(draw([hands, toes]), /toenails/); assert.match(draw([hands, toes]), /DESIGN: cherry$/); assert.match(draw([toes]), /DESIGN: white$/, 'the miniature shows the colour alone'); assert.match(draw([P('3', 'full', 'long dress'), hands, toes]), /full body[\s\S]*toenails/);
});

test('Other names of the nails in the answer, and a varnish that is not for nails', async () => {
    const answer = (...items) => JSON.stringify({ name: 'a', items: items.map(([slot, en]) => ({ slot, en, ru: en })) });
    for (const slot of ['fingernails', 'Manicure', 'nail', '']) assert.deepEqual(parseLook(answer([slot, 'glossy red almond']), 'x', 'nails').pieces.map(piece => piece.text), ['glossy red almond fingernails'], slot);
    assert.deepEqual(parseLook(answer(['fingernails', 'red'], ['makeup', 'red lipstick']), 'x', 'makeup', true).pieces.map(piece => piece.slot), ['nails', 'makeup']);
    assert.deepEqual(parseLook(answer(['fingernails', 'red'], ['makeup', 'red lipstick']), 'x', 'makeup', false).pieces.map(piece => piece.slot), ['makeup']);
    for (const text of ['long fingernails', 'black toenails', 'острые когти', 'в чёрном лаке']) assert.ok(aboutNails(text), text);
    for (const text of ['лак для губ', 'лак на губах', 'лак для волос']) assert.ok(!aboutNails(text), text);
    // Older make-up with nails is invented again together with them, though the wish says nothing about the nails.
    const asked = [], both = answer(['makeup', 'red lipstick'], ['nails', 'black nails']), ask = nails => lookFromWords({ wish: 'готика', nails, textApi: { mode: 'direct', endpoint: 'http://127.0.0.1/v1', approvedOrigin: 'http://127.0.0.1', model: 'm', apiKey: 'k' }, generate: async (settings, messages) => { asked.push(messages[0].content); return both; } });
    assert.equal((await ask(true)).pieces.length, 2); assert.equal((await ask(false)).pieces.length, 1);
    assert.match(asked[0], /"nails" for fingernails/); assert.match(asked[1], /leave them out/);
});

test('A drawn picture may lie on the shelf and in the main menu instead of the photo', () => {
    const who = { key: 'mira' }, outfits = [{ id: 'o', photo: 'photo', tryOns: { mira: 'fitted' } }], look = extra => ({ id: 'l', photo: '', tryOns: { mira: 'face' }, from: 'o', ...extra });
    const hung = (extra, person = who, all = outfits) => lookPictures(look(extra), person, all).hung;
    assert.deepEqual([hung(), hung({ cover: 'portrait' }), hung({ cover: 'tryon' }), hung({ photo: 'own' })], ['photo', 'face', 'fitted', 'own']);
    // Another person, a deleted outfit, a picture that is gone: whatever there is, never an empty card.
    assert.deepEqual([hung({ cover: 'tryon' }, { key: 'rita' }), hung({ cover: 'tryon' }, who, []), hung({ cover: 'portrait', tryOns: {} }), hung({ cover: 'tryon' }, null)], ['photo', 'face', 'photo', 'photo']);
    assert.equal(lookPictures(null, who, outfits).hung, '');
    const menu = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(menu, /wearPictures:[^\n]*outfitPicture\(outfit,item\.person\)/, 'the menu shows what hangs on the hanger');
});

test('A ready make-up is described again right from its case, not from behind the pencil', () => {
    const source = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), about = source.slice(source.indexOf('function drawMore(look)'), source.indexOf('function paint()')), drawer = source.slice(source.indexOf('function drawDrawer('), source.indexOf('function drawArrived('));
    for (const key of ['look-anew', 'wish-anew']) { assert.ok(drawer.includes("key: '" + key + "'"), key); assert.ok(!about.includes(key), key); }
});
