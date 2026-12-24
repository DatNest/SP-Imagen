// Clothes from the photo wardrobe put into a finished prompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clothesFor, matches, outfitChoices } from '../prompt-wardrobe.js';
import { planReferences, swapLooks } from '../image-references.js';
import { knownPerson, personPieces, replacePiece, sceneRequest, splitPrompt } from '../prompt-areas.js';

const piece = (id, slot, text, label = text) => ({ id, slot, text, label });
const outfit = (id, name, owner, pieces, extra = {}) => ({ id, name, owner, ownerName: '', type: 'other', photo: '/user/images/' + id + '.jpg', tryOns: {}, cover: 'photo', partial: false, pieces, ...extra });
const closet = () => ({
    words: { 'мокрый плащ': 'wet cloak' },
    outfits: [
        outfit('o1', 'Бал', 'mira', [piece('a', 'full', 'long green velvet dress', 'Зелёное платье'), piece('b', 'shoes', 'black ankle boots', 'Ботинки')]),
        outfit('o2', 'Дорога', '', [piece('c', 'outer', 'grey wool coat', 'Серое пальто')], { partial: true }),
        outfit('o3', 'Дежурство', 'name:oren', [piece('d', 'top', 'white shirt'), piece('e', 'bottom', 'navy trousers')], { ownerName: 'Oren' }),
        outfit('o4', 'Без описания', 'mira', []),
        outfit('o5', 'Дождь', 'mira', [piece('f', 'outer', 'мокрый плащ'), piece('g', 'full', 'синее платье')]),
        outfit('o6', 'Знаки', 'mira', [piece('h', 'top', 'shirt with "NO" | #7 print')]),
    ],
});
const people = [{ key: 'mira', name: 'Mira', aliases: ['Mirabel'], role: 'character' }, { key: 'name:oren', name: 'Oren', aliases: [], role: 'character' }];
const prompt = '1boy, 1girl, single illustration, upper body, bridge at dusk | girl, Mira, brown hair; red scarf, white blouse, brown skirt; waving | boy, Oren, grey eyes; black jacket; smiling';
const map = { opening: 'single illustration, upper body', people: [{ name: 'Mira', id: 'mira', preset: 'upper_front', view: 'brown hair', skin: '', wear: 'red scarf, white blouse, brown skirt' }, { name: 'Oren', id: '', preset: 'upper_front', view: 'grey eyes', skin: '', wear: 'black jacket' }] };
const dress = extra => clothesFor({ closet: closet(), people, prompt, map, index: 0, now: map.people[0].wear, ...extra });

test('Own clothes come first, then the shared ones, then those of the others; what is not described is not offered', () => {
    const list = outfitChoices({ closet: closet(), people, name: 'Mira', id: 'mira' });
    assert.deepEqual(list.map(item => [item.id, item.whose]), [['o1', ''], ['o5', ''], ['o6', ''], ['o2', 'общий'], ['o3', 'Oren']]);
    assert.deepEqual(outfitChoices({ closet: closet(), people, name: 'Oren' }).map(item => item.id), ['o3', 'o2', 'o1', 'o5', 'o6']);
    assert.equal(outfitChoices({ closet: closet(), people, name: 'Mirabel' })[0].whose, '', 'an alias is the same person');
    assert.equal(outfitChoices({ closet: closet(), people: [], name: 'Ivo' }).length, 5, 'somebody without a card still gets the whole wardrobe');
    assert.deepEqual(list.filter(item => item.translate).map(item => item.id), ['o5']);
    assert.deepEqual(outfitChoices({ closet: { outfits: [], words: {} }, people, name: 'Mira' }), []);
});

test('The search looks at the name, the garments in both languages and the owner', () => {
    const list = outfitChoices({ closet: closet(), people, name: 'Mira' }), find = text => list.filter(item => matches(item, text)).map(item => item.id);
    assert.deepEqual(find('ЗЕЛЕНОЕ'), ['o1']); assert.deepEqual(find('velvet бал'), ['o1']); assert.deepEqual(find('oren'), ['o3']); assert.deepEqual(find('скафандр'), []);
    assert.equal(find('').length, 5); assert.equal(find('   ').length, 5);
});

test('An outfit replaces the clothes and only them', () => {
    const { text, look, cut } = dress({ outfitId: 'o1' });
    assert.equal(text, 'long green velvet dress, black ankle boots'); assert.equal(cut, false);
    const person = splitPrompt(prompt).people[0], wear = personPieces(prompt, person, map.people[0]).find(item => item.kind === 'wear');
    assert.equal(replacePiece(prompt, wear.from, wear.to, text), prompt.replace(map.people[0].wear, text));
    assert.deepEqual([look.name, look.outfit, look.off], ['Mira', 'o1', []]);
});

test('What this framing does not show is left out where new pictures leave it out too', () => {
    const fitted = dress({ outfitId: 'o1', fit: true });
    assert.equal(fitted.text, 'green velvet dress'); assert.equal(fitted.cut, true);
    const bare = closet(); bare.outfits[0].pieces = [piece('b', 'shoes', 'black ankle boots')];
    assert.throws(() => dress({ closet: bare, outfitId: 'o1', fit: true }), /ничего не видно/);
    const whole = prompt.replaceAll('upper body', 'full body');
    assert.match(clothesFor({ closet: closet(), people, prompt: whole, map: { ...map, people: map.people.map(item => ({ ...item, preset: 'full_front' })) }, index: 0, outfitId: 'o1', fit: true }).text, /boots/);
});

test('A separate garment keeps the clothes it does not replace', () => {
    assert.equal(dress({ outfitId: 'o2' }).text, 'grey wool coat, red scarf, white blouse, brown skirt');
});

test('Marks that divide the prompt never come from a garment, and a missing outfit changes nothing', () => {
    assert.equal(dress({ outfitId: 'o6' }).text, 'shirt with NO 7 print');
    assert.throws(() => dress({ outfitId: 'gone' }), /уже нет в гардеробе/); assert.throws(() => dress({ outfitId: 'o1', index: 7 }), /уже нет в промпте/);
    assert.match(dress({ outfitId: 'o5' }).text, /^wet cloak/);
});

test('The photo of the former clothes is not sent with the new ones', () => {
    const old = [{ name: 'Mira', names: ['Mira'], outfit: 'o5', off: [] }, { name: 'Oren', names: ['Oren'], outfit: 'o3', off: [] }];
    const areas = { people: [{ ...map.people[0], look: dress({ outfitId: 'o1' }).look }, map.people[1]] };
    const plan = looks => planReferences({ looks, outfits: closet().outfits, people: [], pictured: ['Mira', 'Oren'], options: { sendPhotos: true }, limit: 5 }).map(item => item.source);
    assert.deepEqual(plan(swapLooks(old, areas)).sort(), ['/user/images/o1.jpg', '/user/images/o3.jpg']);
    assert.deepEqual(plan(swapLooks(old, { people: [{ ...map.people[0], look: null }] })), ['/user/images/o3.jpg']);
    assert.deepEqual(swapLooks(old, map), old); assert.deepEqual(swapLooks(old, undefined), old); assert.deepEqual(swapLooks(undefined, undefined), []);
});

test('Two people with one name keep their own memory', () => {
    const twice = '2girls | girl, Mira, red coat | girl, Mira, blue coat', saved = { people: [{ name: 'Mira', wear: 'red coat' }, { name: 'Mira', wear: 'blue coat' }] }, all = splitPrompt(twice).people;
    assert.equal(knownPerson(saved, all[1], all).wear, 'blue coat'); assert.equal(knownPerson({}, all[0], all), null);
});

test('The outfit is put on only after the player agrees, and never under a picture that is being drawn', () => {
    const view = readFileSync(new URL('../prompt-areas-view.js', import.meta.url), 'utf8');
    assert.match(view, /button\('Заменить', row, \(\) => void replace\(outfit, go\), 'main'\)/);
    assert.match(view, /if \(held\(\)\) return;\s+begun = Date\.now\(\);\s+const before = field\.value/);
    assert.match(view, /if \(outfit\.translate && Date\.now\(\) - begun > 700\) request\.abort/, 'a double tap does not stop itself'); assert.match(view, /Нынешнее описание одежды заменится целиком/);
});

test('A separate garment never leaves half of an emphasis, and somebody undressed gets only that garment', () => {
    const over = (now, outfitId = 'o2') => dress({ outfitId, now }).text;
    assert.equal(over('{{red coat, white shirt}}, jeans'), 'grey wool coat, white shirt, jeans');
    assert.equal(over('{{white shirt}}, jeans'), 'grey wool coat, {{white shirt}}, jeans', 'nothing was cut out: the emphasis stays');
    assert.equal(over('completely nude'), 'grey wool coat'); assert.equal(over('no clothing'), 'grey wool coat');
    assert.equal(over('white shirt with "NO" print, jeans'), 'grey wool coat, white shirt with "NO" print, jeans', 'words of the player are not cleaned');
});

test('Shoes alone change nothing in a picture that ends at the waist', () => {
    const shoes = closet(); shoes.outfits[1].pieces = [piece('s', 'shoes', 'white sneakers')];
    assert.throws(() => dress({ closet: shoes, outfitId: 'o2', fit: true }), /ничего не видно/);
    assert.match(dress({ closet: shoes, outfitId: 'o2' }).text, /^white sneakers, /);
});

test('"Text:" inside of a garment does not open the block of printed words', () => {
    const printed = closet(); printed.outfits[0].pieces = [piece('t', 'top', 't-shirt with Text: hello')];
    const { text } = dress({ closet: printed, outfitId: 'o1' });
    assert.equal(splitPrompt('1girl, room | girl, Mira, ' + text + '; smiling').printed, null);
});

test('Clothes typed by hand: the photo tells only about what is still named', () => {
    const outfits = closet().outfits, outfitOf = id => outfits.find(item => item.id === id), old = [{ name: 'Mira', names: ['Mira'], outfit: 'o1', off: [] }];
    const was = 'long green velvet dress, black ankle boots', now = (wear, extra = {}) => swapLooks(old, { people: [{ name: 'Mira', wear, was, ...extra }] }, outfitOf);
    assert.deepEqual(now('long green velvet dress').map(look => look.off), [['b']]);
    assert.deepEqual(now('red coat'), []); assert.deepEqual(now(was + ', hat').map(look => look.off), [[]]);
    assert.deepEqual(now('red coat', { was: 'an evening gown' }), old, 'named with other words from the start: nothing to compare');
    assert.deepEqual(swapLooks(old, { people: [{ name: 'Mira', wear: 'red coat' }] }, outfitOf), old, 'nothing was typed');
    const swapped = { name: 'Mira', names: ['Mira'], outfit: 'o3', off: [] };
    assert.deepEqual(now('white shirt', { look: swapped, was: 'white shirt, navy trousers' }).map(look => [look.outfit, look.off]), [['o3', ['e']]]);
});

test('On a page the outfit is fitted to the panels the director has named', () => {
    const page = '1girl, comic, 2 panels; Panel 1: Mira at the window; Panel 2: Mira laughs | girl, Mira, red hair; red coat; Panel 1: standing; Panel 2: laughing', people = frame => ({ opening: 'comic, 2 panels', people: [{ name: 'Mira', view: 'red hair', wear: 'red coat', ...(frame ? { frame } : {}) }] });
    const on = (frame, single = false) => dress({ prompt: page, map: people(frame), outfitId: 'o1', fit: true, single }).text;
    assert.doesNotMatch(on({ 1: 'portrait', 2: 'upper body' }), /boots/); assert.match(on({ 1: 'portrait', 2: 'full body' }), /boots/);
    assert.match(on({ 1: 'portrait' }), /boots/, 'one panel is not named: nothing is decided'); assert.match(on(), /boots/);
});

test('A new composition keeps the framing the player has chosen and forgets the framings of the former scene', () => {
    const ask = map => sceneRequest('1girl, room, upper body | girl, Mira, red coat', { mood: 'Calm', map })[1].content;
    assert.match(ask({ chosen: 'upper body' }), /FRAMING CHOSEN BY THE PLAYER\nupper body: from the waist up/); assert.doesNotMatch(ask({ chosen: '' }), /FRAMING CHOSEN/); assert.doesNotMatch(ask({}), /FRAMING CHOSEN/);
    const view = readFileSync(new URL('../prompt-areas-view.js', import.meta.url), 'utf8'), runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    assert.match(view, /map\.mood = mood; delete map\.frame; for \(const person of map\.people \|\| \[\]\) delete person\.frame;/);
    assert.match(runtime, /chosen:chosenFrame,frame:parsedTransport\.slots\?\.frame\|\|'',/); assert.match(runtime, /frame:actor\.frame\|\|''/);
});

test('The words of a balloon say nothing about the framing of a replaced outfit', () => {
    const page = words => '1girl, comic, 2 panels; Panel 1: Mira at the window; Speech bubble 1: In panel 1, round balloon, tail to Mira, saying ' + JSON.stringify(words) + '; Panel 2: Mira laughs | girl, Mira, red hair; red coat; Panel 1: standing; Panel 2: laughing\n\nText: ' + words;
    const on = words => dress({ prompt: page(words), map: { opening: 'comic, 2 panels', people: [{ name: 'Mira', view: 'red hair', wear: 'red coat', frame: { 1: 'portrait', 2: 'upper body' } }] }, outfitId: 'o1', fit: true, single: false }).text;
    assert.doesNotMatch(on('It snows!'), /boots/); assert.equal(on('A full body workout; wide shot.'), on('It snows!'));
});

test('A replaced outfit follows the framing of the player and of the director, like the composed picture', () => {
    const base = scene => '1girl, single illustration' + scene + ' | girl, Mira, brown hair, long legs; red coat; smiling', on = (scene, extra) => dress({ prompt: base(scene), map: { opening: 'single illustration' + scene, people: [{ name: 'Mira', preset: 'full_front', view: 'brown hair, long legs', wear: 'red coat', ...extra.person }], ...extra.map }, outfitId: 'o1', fit: true }).text;
    assert.match(on(', portrait', { map: {} }), /boots/, 'the marker of the whole figure is wider'); assert.doesNotMatch(on(', portrait', { map: { chosen: 'portrait' } }), /boots/);
    assert.match(on(', whole figure in the snow', { map: { chosen: 'portrait' } }), /boots/, 'the scene was rewritten by hand: the former choice is not in it');
    const plain = extra => dress({ prompt: base(', calm room'), map: { opening: 'single illustration, calm room', people: [{ name: 'Mira', view: 'brown hair, long legs', wear: 'red coat' }], ...extra }, outfitId: 'o1', fit: true }).text;
    assert.match(plain({}), /boots/); assert.doesNotMatch(plain({ frame: 'upper body' }), /boots/);
});

test('Clothes cut by the framing and then written anew by hand do not send the photo of the former outfit', () => {
    const ball = closet().outfits[0], sent = (wear, was) => swapLooks([], { people: [{ name: 'Mira', wear, was, look: { name: 'Mira', names: ['Mira'], outfit: 'o1', off: [] } }] }, () => ball).map(look => [look.outfit, look.off]);
    assert.deepEqual(sent('plain blue shirt', 'green velvet dress'), []);
    assert.deepEqual(sent('green velvet dress, red belt', 'green velvet dress'), [['o1', []]]);
    assert.deepEqual(sent('green velvet dress', 'green velvet dress, boots'), [['o1', ['b']]]);
    assert.deepEqual(sent('blue gown', 'emerald gown'), [['o1', []]], 'other words from the start: nothing to compare');
});
