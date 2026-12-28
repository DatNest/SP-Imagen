import test from 'node:test';
import assert from 'node:assert/strict';
import { createMover } from '../move-window.js';
import { cardText, freshStyles, importedPeople, importedStyles, isSomebody, splitAvoid, textFormat } from '../people-import.js';
import { importedOutfits, roughPieces, slayOutfits } from '../wardrobe-import.js';
import { normalizeOutfit } from '../wardrobe-closet.js';
import { cardOf, newcomers, putPeople } from '../move-people.js';
import { buildCharacterDirectory, findCharacter } from '../character-identity.js';

const PIC = 'user/images/refs/mira.png', RAW = 'A'.repeat(60);
let counter = 0;
const newId = prefix => prefix + '_' + (++counter);

test('People of SillyWardrobe: library, persona by avatar, npc, lorebook; names nobody gave are skipped', () => {
    const all = { silly_wardrobe: {}, inline_image_gen: {
        characterReferenceLibrary: {
            characters: { 'avatar:Mira.png': { displayName: '', triggerKeywords: 'Mirabel, char', primary: { imagePath: '/' + PIC, description: 'long ash hair' }, appearanceItems: [{ type: 'text', description: 'scar on the cheek' }, { enabled: false, description: 'hidden' }] }, 'no-character': { primary: { imagePath: PIC } } },
            users: { 'persona:alex.png': { primary: { description: 'short dark hair' } } },
        },
        npcList: [{ name: 'Bo', aliases: ['Bob'], avatarData: RAW, appearance: 'tall man' }, { name: 'User', appearance: 'nobody' }, null],
        lorebooks: [{ name: 'City', refs: [{ id: '1', name: 'Old tower', description: 'a grey tower' }] }],
    } }, before = JSON.stringify(all);
    const people = importedPeople(all, { characters: { 'Mira.png': 'Mira' }, personas: { 'alex.png': 'Alex' } });
    assert.deepEqual(people.map(item => [item.name, item.role, item.maybe]), [['Mira', 'character', false], ['Alex', 'persona', false], ['Bo', 'character', false], ['Old tower', 'character', true]]);
    assert.deepEqual(people[0].aliases, ['Mirabel']);
    assert.equal(people[0].looks[0].text, 'long ash hair, scar on the cheek');
    assert.equal(people[0].looks[0].image, PIC);
    assert.ok(people[2].looks[0].image.startsWith('data:image/png;base64,'));
    assert.deepEqual(people[0].sources, ['SillyWardrobe']);
    assert.equal(JSON.stringify(all), before);
});

test('People of the other two: slots per character, looks, the same photo only once', () => {
    const all = {
        inline_image_gen: { charRef: { name: '', imagePath: PIC }, novelLibrary: [], characterRefs: { 'character:Mira.png': { charRef: { imagePath: PIC, novelDescription: 'grey eyes', novelHair: 'long hair' }, npcReferences: [{ name: 'Bo, Bob', imageBase64: RAW }] } } },
        slay_image_gen: { perCharacterRefs: { Mira: { charRef: { imagePath: PIC }, userRef: { imagePath: 'user/images/refs/alex.png' } } }, savedChars: [{ id: 'c', names: ['Mira'], looks: [{ id: 'l', label: 'Winter', path: 'user/images/refs/winter.png' }] }] },
    };
    const people = importedPeople(all, { characters: { 'Mira.png': 'Mira' }, persona: 'Alex' }), mira = people.find(item => item.name === 'Mira');
    assert.deepEqual(mira.sources, ['notsosillynotsoimages', 'SLAY Images']);
    assert.deepEqual(mira.looks.map(look => [look.label, look.image, look.text]), [['', PIC, 'grey eyes, long hair'], ['Winter', 'user/images/refs/winter.png', '']]);
    assert.deepEqual(people.find(item => item.name === 'Bo').aliases, ['Bob']);
    assert.equal(people.find(item => item.name === 'Alex').role, 'persona');
    assert.equal(new Set(people.flatMap(item => item.looks.map(look => look.id))).size, 4);
});

test('Damaged settings and outside links give nothing and do not break', () => {
    for (const broken of [undefined, null, [], 'x', {}, { inline_image_gen: 5 }, { inline_image_gen: { characterReferenceLibrary: [], npcList: {}, lorebooks: [null, { refs: 'x' }], characterRefs: { a: null } }, slay_image_gen: { savedChars: [null, { looks: [null] }], perCharacterRefs: [] } }]) {
        assert.deepEqual(importedPeople(broken), []); assert.deepEqual(importedStyles(broken), []); assert.deepEqual(importedOutfits(broken), []);
    }
    for (const imagePath of ['https://example.com/a.png', '//example.com/a.png', 'user/images/../../secrets.json', 'javascript:alert(1)'])
        assert.deepEqual(importedPeople({ inline_image_gen: { npcList: [{ name: 'Bo', imagePath }] } }), []);
    for (const name of ['User', '{{char}}', 'npc 2', 'Персонаж', '  ', '']) assert.equal(isSomebody(name), false, name);
});

test('A description loses the signs that divide a prompt, and its kind is recognised', () => {
    assert.equal(cardText('<think>plan</think>- grey eyes | tall;\n* [[pale]] {{skin}}'), 'grey eyes, tall, pale skin');
    assert.equal(textFormat('grey eyes, long hair, tall'), 'tags');
    assert.equal(textFormat('She has long hair that falls to her waist. Her eyes are grey, calm and wide.'), 'prose');
});

test('Styles come from every extension, negatives stay apart', () => {
    const styles = importedStyles({
        inline_image_gen: { styles: [{ id: 'a', name: 'Ink', value: 'ink drawing. Avoid: colour, blur' }, { id: 'b', name: '', style: 'oil painting' }, { value: '' }], negativePrompts: [{ name: 'Ink', value: 'photo' }], activeStyleId: 'b' },
        slay_image_gen: { slayCustomStyles: [{ id: 's', name: 'Soft', desc: '', block: '<image_gen>\nrules\nSTYLE: soft pastel\nmore' }], slayStyle: 'neon city', slayStyleName: 'Neon' },
    });
    assert.deepEqual(styles.map(item => [item.name, item.value, item.negative, item.active]), [['Ink', 'ink drawing.', 'colour, blur, photo', false], ['Стиль 2', 'oil painting', '', true], ['Soft', 'soft pastel', '', false], ['Neon', 'neon city', '', true]]);
    const notso = importedStyles({ inline_image_gen: { novelLibrary: [{ kind: 'style', id: '1', name: 'Tags', text: 'flat color' }, { kind: 'negative', id: 'negative:1', name: 'x', text: 'lowres' }], novelStyle: '1' } });
    assert.deepEqual([notso[0].value, notso[0].negative, notso[0].source, notso[0].active], ['flat color', 'lowres', 'notsosillynotsoimages', true]);
    assert.deepEqual(splitAvoid('calm, unavoidable light'), { value: 'calm, unavoidable light', negative: '' });
});

test('No style of Nya-Imagen gets lost: pieces, twins, a text of bans', () => {
    const inline_image_gen = {
        styles: [{ id: 'a', name: 'Ink', value: 'soft ink' }, { id: 'b', name: 'Twin', value: 'soft ink' }, { id: 'c', name: 'Bans', value: 'Negative prompt: lowres, blur' }, { id: 'd', name: 'Other bans', value: 'soft ink. Avoid: red' }, { id: 'e', name: 'Empty', value: ' ' }],
        prefixes: [{ id: 'p', name: 'Pre', value: 'best quality' }], suffixes: [{ id: 's', name: '', value: 'sharp focus' }],
        novelaiPresets: [{ id: 'n', name: 'Artists', value: 'flat color', tags: [] }, { id: 'o', name: 'Old', tags: 'thick lines' }], activePrefixId: 'p',
    };
    const styles = importedStyles({ inline_image_gen });
    assert.deepEqual(styles.map(item => [item.name, item.value, item.piece, item.same]), [
        ['Ink', 'soft ink', '', ''], ['Twin', 'soft ink', '', 'Ink'], ['Bans', '', '', ''], ['Other bans', 'soft ink.', '', ''],
        ['Pre', 'best quality', 'Префикс', ''], ['Суффикс 1', 'sharp focus', 'Суффикс', ''], ['Artists', 'flat color', 'Пресет NovelAI', ''], ['Old', 'thick lines', 'Пресет NovelAI', ''],
    ]);
    assert.equal(styles[4].active, true); assert.equal(new Set(styles.map(item => item.id)).size, styles.length);
    assert.deepEqual(freshStyles(styles, []).map(item => item.name), ['Ink', 'Bans', 'Other bans', 'Pre', 'Суффикс 1', 'Artists', 'Old']);
    assert.equal(styles[2].negative, 'lowres, blur');
    assert.equal(freshStyles([styles[2]], [{ name: 'Mine', value: '', preset: { settings: { negativePrompt: 'text' } } }]).length, 1, 'another style without a text');
    assert.equal(freshStyles([styles[2]], [{ name: 'Mine', value: '', preset: { settings: { negativePrompt: 'text, lowres, blur' } } }]).length, 0);
    // Records without an id, or with one id for two, stay apart.
    const odd = importedStyles({ inline_image_gen: { styles: [{ value: 'x' }, { value: 'x' }, { id: 1, value: 'y' }, { id: 1, value: 'z' }], prefixes: [{ id: 1, value: 'only slay' }] }, slay_image_gen: { slayCustomStyles: [{ id: 's', name: 'Real', desc: 'only slay' }] } });
    assert.equal(new Set(odd.map(item => item.id)).size, odd.length);
    assert.deepEqual(odd.filter(item => item.value === 'only slay').map(item => [item.piece, item.same]), [['', ''], ['Префикс', 'Real']]);
    // The picked style of SLAY is not shown a second time.
    assert.equal(importedStyles({ slay_image_gen: { slayCustomStyles: [{ id: 's', name: 'Soft', desc: 'pastel' }], slayStyle: 'pastel' } }).length, 1);
});

test('The menu tells about styles that appear after the move, and stays silent after the cross', () => {
    const style = id => ({ id, name: id, value: 'look ' + id }), realNow = Date.now;
    const make = (moveIn, ids) => {
        const state = { moveIn }, foreign = { styles: ids.map(style), prefixes: [style('p')] };
        const wardrobe = { left: () => 0, settle() {} };
        const mover = createMover({ getState: () => state, saveState() {}, getContext: () => ({ extensionSettings: { inline_image_gen: foreign } }), wardrobe, library: { peek: () => null }, photos: {}, styles: { list: () => [], compose: item => item } });
        let now = realNow(); return { state, foreign, forget: mover.forget, offer: () => { now += 5000; Date.now = () => now; try { return mover.offer()?.text; } finally { Date.now = realNow; } } };
    };
    const id = name => importedStyles({ inline_image_gen: { styles: [style(name)], prefixes: [style('p')] } })[0].id;
    // Settings left by the earlier version, which fell silent after the first move.
    const old = make({ people: [], styles: [id('a')], settled: { styles: true } }, ['a', 'b', 'c']);
    assert.equal(old.offer(), '2 стиля');
    const after = make({ people: [], styles: [id('a')], seen: [id('b')], settled: {} }, ['a', 'b']);
    assert.equal(after.offer(), undefined); after.foreign.styles.push(style('new')); assert.equal(after.offer(), '1 стиль');
    after.forget(); after.foreign.styles.push(style('newer')); assert.equal(after.offer(), undefined);
    assert.equal(make({ people: [], styles: [], settled: { people: true, styles: true } }, ['a', 'b']).offer(), undefined, 'the cross of the earlier version');
    // Everything was moved, and everything was settled by that: still not a cross.
    assert.equal(make({ people: ['who:mira'], styles: [id('a')], settled: { people: true, styles: true } }, ['a', 'b']).offer(), '1 стиль');
});

test('A style gets a free name and never comes twice', () => {
    const fresh = freshStyles([{ id: 1, name: 'Ink', value: 'new ink' }, { id: 2, name: 'Oil', value: 'old oil' }], [{ name: 'ink', value: 'old ink' }, { name: 'Oil', value: 'old oil' }]);
    assert.deepEqual(fresh.map(item => [item.id, item.name]), [[1, 'Ink 2']]);
});

test('SLAY outfits: rails, kinds, hairstyles after the clothes', () => {
    const rails = slayOutfits({ items: [
        { id: 1, name: 'Shirt', description: 'white shirt', category: 'top', forWho: 'bot', tags: ['evening'], addedAt: 1 },
        { id: 2, name: 'Gown', imagePath: PIC, category: 'full', forWho: 'user' }, { id: 3, name: 'Bob', imagePath: PIC, category: 'hair', forWho: 'bot' }, { id: 1, description: 'again' }, null,
    ], wardrobes: { Mira: { bot: [{ id: 9, name: 'Old', description: 'grey coat' }] } } }, { persona: 'Alex' });
    assert.deepEqual(rails.map(rail => [rail.key, rail.owner, rail.items.map(item => [item.name, item.type, item.single, Boolean(item.hair)])]), [['slay:bot', '', [['Shirt', 'formal', true, false], ['Bob', 'other', false, true]]], ['slay:user', 'Alex', [['Gown', 'other', false, false]]], ['slay:bot:Mira', 'Mira', [['Old', 'other', false, false]]]]);
    const both = importedOutfits({ slay_wardrobe: { items: [{ id: 1, description: 'x y' }] }, silly_wardrobe: { sharedBotWardrobe: [{ id: '1', description: 'x y' }] } });
    assert.deepEqual(both.flatMap(rail => rail.items.map(item => item.from)), ['silly:1', 'slay:1']);
});

test('Cards: a new one with versions, an old one keeps its text', () => {
    const data = { personas: {}, characters: { old: { name: 'Mira', aliases: ['Mirabel'], base: 'old text' } } };
    const person = (name, extra = {}) => ({ key: name.toLowerCase(), name, aliases: [], role: 'character', sources: ['SLAY Images'], maybe: false, looks: [], ...extra });
    const look = (id, text, label = '') => ({ id, label, image: '', text }), photo = 'user/images/sp-imagen-people/face_abcdef12.jpeg';
    const bo = person('Bo', { aliases: ['Mira', 'Bob'], looks: [look('1', 'tall, grey eyes, red hair'), look('2', 'wet hair', 'Rain')] }), mira = person('Mirabel');
    assert.equal(cardOf(data, mira).id, 'old');
    assert.deepEqual(newcomers([bo, person('Tower', { maybe: true, looks: [look('t', 'x')] })], data, new Set()).map(item => item.name), ['Bo']);
    assert.deepEqual(newcomers([bo], data, new Set(['1', '2'])), []);
    const done = putPeople(data, [
        { person: bo, look: bo.looks[0], way: 'card', photo }, { person: bo, look: bo.looks[1], way: 'card', photo: '' },
        { person: mira, look: look('3', 'высокая, серые глаза'), way: 'card', photo: '' }, { person: mira, look: look('4', ''), way: 'photo', photo }, { person: mira, look: look('5', ''), way: 'photo', photo },
    ], newId);
    assert.deepEqual([done.cards, done.versions, done.photos, done.russian, done.ids], [1, 2, 1, 1, ['1', 'who:bo', '2', '3', 'who:mirabel', '4']]);
    const card = Object.values(data.characters).find(item => item.name === 'Bo');
    assert.deepEqual([card.base, card.appearanceFormat, card.libraryPhoto, card.libraryPhotoShown, card.aliases], ['tall, grey eyes, red hair', 'tags', photo, undefined, ['Bob']]);
    assert.deepEqual(Object.values(card.versions).map(item => [item.label, item.appearance.base]), [['Rain', 'wet hair']]);
    assert.equal(data.characters.old.base, 'old text');
    assert.equal(data.characters.old.libraryPhoto, photo);
    assert.equal(Object.values(data.characters.old.versions)[0].label, 'Из SLAY Images');
});
const npcs = (...npcList) => ({ inline_image_gen: { npcList } });
const moveAll = (people, data) => putPeople(data, people.flatMap(person => person.looks.map(look => ({ person, look, way: 'card' }))), newId);
test('A name in Cyrillic and in Latin is one person, and an old card stays easy to find', () => {
    const data = { personas: {}, characters: { a: { name: 'Mira', aliases: [], base: 'old' }, b: { name: 'Киан Грей', promptName: 'Kian', aliases: [], base: 'old' } } };
    const people = importedPeople(npcs({ name: 'Мира', appearance: 'red hair' }, { name: 'Mira', appearance: 'green eyes' }, { name: 'Kian', appearance: 'tall' }));
    assert.deepEqual(people.map(person => person.looks.length), [2, 1]);
    assert.deepEqual(newcomers(people, data, new Set()), []);
    assert.equal(moveAll(people, data).cards, 0);
    for (const name of ['Mira', 'Мира', 'Kian']) assert.ok(findCharacter(buildCharacterDirectory(data), { name }), name);
});
test('Another name of one new person does not swallow the other', () => {
    const data = { personas: {}, characters: {} }, done = moveAll(importedPeople(npcs({ name: 'Mira', aliases: ['Bo', 'Mirabel'], appearance: 'red hair' }, { name: 'Bo', appearance: 'tall man' })), data);
    assert.deepEqual([done.cards, done.versions], [2, 0]);
    assert.deepEqual(Object.values(data.characters).map(card => [card.name, card.base, card.aliases]), [['Mira', 'red hair', ['Mirabel']], ['Bo', 'tall man', []]]);
});
test('Moved once: a renamed card, another persona or a deleted neighbour do not bring it back', () => {
    const data = { personas: {}, characters: {} }, all = npcs({ name: 'Mira', appearance: 'red hair' }), done = moveAll(importedPeople(all), data);
    Object.values(data.characters)[0].name = 'Mira Grey';
    assert.deepEqual(newcomers(importedPeople(all), data, new Set(done.ids)), []);
    const mine = { slay_image_gen: { userRef: { imagePath: PIC } } }, id = persona => importedPeople(mine, { persona })[0].looks[0].id;
    assert.equal(id('Alex'), id('Kate'));
    const looks = [{ id: 1, path: 'user/images/refs/a.png' }, { id: 2, path: 'user/images/refs/b.png' }], ids = list => importedPeople({ slay_image_gen: { savedChars: [{ id: 'c', names: ['Mira'], looks: list }] } })[0].looks.map(look => look.id);
    assert.deepEqual(ids(looks).slice(1), ids(looks.slice(1)));
});
test('Taking only the photo leaves the description for later', () => {
    const data = { personas: {}, characters: { a: { name: 'Mira', base: 'old' } } }, [person] = importedPeople(npcs({ name: 'Mira', imagePath: PIC, appearance: 'red hair' }));
    const done = putPeople(data, [{ person, look: person.looks[0], way: 'photo', photo: 'user/images/sp-imagen-people/face_abcdef12.jpeg' }], newId);
    assert.equal(done.ids.includes(person.looks[0].id), false); assert.equal(data.characters.a.base, 'old');
});
test('Odd values and hundreds of people', () => {
    const odd = { toString: 1 };
    assert.deepEqual(importedPeople({ inline_image_gen: { npcList: [{ name: odd, appearance: 'x' }, { name: 'Bo', aliases: odd, appearance: odd }] }, slay_image_gen: { savedChars: [{ id: odd, names: odd, looks: [{ id: odd, path: PIC }] }], slayCustomStyles: [{ id: odd, name: odd, desc: odd }] } }), []);
    assert.deepEqual(importedStyles({ inline_image_gen: { styles: [{ value: odd }, { value: false }] } }), []);
    const many = npcs(...Array.from({ length: 300 }, (_, i) => ({ name: 'Person ' + i, aliases: 'a'.repeat(20) + i + ',' + 'b,'.repeat(5000), appearance: 'hair ' + i })));
    const data = { personas: {}, characters: Object.fromEntries(Array.from({ length: 300 }, (_, i) => ['c' + i, { name: 'Card ' + i, aliases: ['x' + i], base: 'y' }])) };
    const start = performance.now(); assert.equal(newcomers(importedPeople(many), data, new Set()).length, 300);
    assert.ok(performance.now() - start < 1500);
});
test('Nothing is cut off: long descriptions, many looks, names, styles and garments', () => {
    const long = Array.from({ length: 4000 }, (_, i) => 'detail ' + i).join(', ') + ', the very end', sentence = 'she is ' + 'very '.repeat(3000) + 'tall';
    const [mira, bo] = importedPeople(npcs({ name: 'Mira', aliases: Array.from({ length: 90 }, (_, i) => 'Nick ' + i), appearance: long }, { name: 'Bo', appearance: sentence }));
    assert.equal(mira.looks[0].text, long); assert.equal(bo.looks[0].text, sentence); assert.equal(mira.aliases.length, 90);
    const data = { personas: {}, characters: {} }; moveAll([mira, bo], data);
    assert.deepEqual(Object.values(data.characters).map(card => card.base), [long, sentence]);
    const looks = Array.from({ length: 30 }, (_, i) => ({ id: i, path: 'user/images/refs/' + i + '.png' }));
    assert.equal(importedPeople({ slay_image_gen: { savedChars: [{ names: ['Mira'], looks }] } })[0].looks.length, 30);
    const [style] = importedStyles({ inline_image_gen: { styles: [{ id: 'a', name: 'Ink', value: long + '. Avoid: ' + long }] } });
    assert.equal(style.negative, long); assert.ok(style.value.endsWith('the very end.'));
    const outfit = Array.from({ length: 60 }, (_, i) => 'Silver ring number ' + i + ' with a stone.').join('\n') + '\n' + 'Long scarf ' + 'of wool '.repeat(2000);
    const item = importedOutfits({ silly_wardrobe: { sharedBotWardrobe: [{ id: '1', description: outfit }] } })[0].items[0];
    assert.equal(item.text, outfit.trim());
    const pieces = roughPieces(item.text), kept = normalizeOutfit({ id: 'x', pieces }).pieces;
    assert.equal(kept.length, pieces.length); assert.ok(pieces.length > 60);
    assert.equal(pieces.map(piece => piece.text).join(' ').match(/wool/g).length, 2000);
    const start = performance.now(); cardText('row of words\n'.repeat(80000)); cardText('<a '.repeat(100000)); assert.ok(performance.now() - start < 1500);
});

test('The moving window is reached from the settings of the main menu, and every hint leads there', async () => {
    const { readFileSync } = await import('node:fs'), read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    const wardrobe = read('wardrobe-window.js');
    assert.match(read('index.js'), /id:'move',title:'Перенести из других расширений'/);
    assert.doesNotMatch(wardrobe, /move-options/);
    for (const name of ['wardrobe-window.js', 'onboarding.js', 'move-window.js']) assert.doesNotMatch(read(name), /настройках гардероба[^.']{0,6}«Перенести из других/, name);
    assert.equal(wardrobe.split('«Настройки», потом «Перенести из других расширений»').length - 1, 3);
});
