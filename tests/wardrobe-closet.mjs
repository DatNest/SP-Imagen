import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    applyClosetToWardrobe, cleanPieceText, closetNote, closetPeople, dressedPeople, ensureCloset, looksPartial,
    normalizeOutfit, outfitFiles, outfitsFor, ownedClosetPath, repairOutfits, setWorn, tryOnPrompt, wornOutfit, wornText,
} from '../wardrobe-closet.js';
import { describeClothes, needsTranslation, parseVisionOutfit, translatePieces, visionMessages, visionSettings } from '../wardrobe-vision.js';
import { readReviewedWardrobe, wardrobeCoverage } from '../wardrobe-state.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const piece = (id, slot, text, label = text) => ({ id, slot, text, label });
const outfit = (id, owner, pieces, extra = {}) => normalizeOutfit({ id, owner, name: id, pieces, ...extra });
const photo = 'user/images/sp-imagen-wardrobe/wear_abc12345.jpeg';
const library = { characters: { c1: { name: 'Мира Лес', promptName: 'Mira', aliases: ['Мирка'], base: 'red hair, green eyes,', subject: 'girl' } }, personas: { p1: { name: 'Alex', subject: 'boy' } } };
const closetWith = (outfits, extra = {}) => { const state = { closet: { outfits, ...extra } }; ensureCloset(state); return state.closet; };
const office = outfit('office', 'c1', [piece('a', 'outer', 'black tailored blazer', 'чёрный пиджак'), piece('b', 'top', 'white cotton shirt', 'белая рубашка'), piece('c', 'bottom', 'grey pencil skirt', 'серая юбка')]);

test('A damaged closet is repaired without losing readable outfits', () => {
    const state = { closet: { outfits: [office, null, { id: '' }, { id: 'x', type: 'nope', photo: '../secrets.json', pieces: [{}, { label: 'шарф' }] }, office], favourites: [], options: { priority: 'weird' } } };
    const closet = repairOutfits(ensureCloset(state));
    assert.deepEqual(closet.outfits.map(item => item.id), ['office', 'x']);
    assert.equal(closet.outfits[1].photo, '');
    assert.equal(closet.outfits[1].type, 'other');
    assert.equal(closet.outfits[1].pieces[0].text, 'шарф');
    assert.equal(closet.options.priority, 'closet');
    assert.equal(ensureCloset(state), closet, 'an open window keeps its reference');
});

test('Garment text cannot break the prompt or the review format', () => {
    assert.equal(cleanPieceText(' red | dress\n(long, '), 'red dress long');
    assert.equal(cleanPieceText('shirt (open collar)'), 'shirt (open collar)');
    const text = wornText(office, office.pieces);
    assert.equal(readReviewedWardrobe('Mira_outfit: ' + text).get('Mira'), text);
});

test('People merge library, chat and orphaned owners', () => {
    const people = closetPeople({ library, present: [{ name: 'Mira', icon: 'a.png' }, { name: 'Рита' }], outfits: [office, outfit('old', 'gone', [], { ownerName: 'Вита' })] });
    assert.deepEqual(people.map(person => [person.name, person.active, person.inLibrary]), [['Мира Лес', true, true], ['Рита', true, false], ['Alex', false, true], ['Вита', false, false]]);
    assert.equal(people[0].icon, 'a.png');
});

test('Clothes of a person without a card follow the card created later', () => {
    const loose = outfit('hat', 'name:мирка', [piece('h', 'head', 'straw hat')]);
    const mira = closetPeople({ library, outfits: [loose] }).find(person => person.key === 'c1');
    assert.equal(outfitsFor(closetWith([loose, outfit('all', '', [])]), mira).length, 2);
    const closet = closetWith([loose], { favourites: { 'name:мирка': 'hat' } });
    assert.equal(wornOutfit(closet, {}, mira).outfit.id, 'hat');
    assert.deepEqual(setWorn({ 'name:мирка': { id: 'hat' } }, mira, null), { c1: null });
});

test('Explicit choice, explicit nothing, favourite and a deleted outfit', () => {
    const closet = closetWith([office, outfit('home', 'c1', [piece('d', 'full', 'blue robe')])], { favourites: { c1: 'home' } });
    const mira = closetPeople({ library }).find(person => person.key === 'c1');
    assert.equal(wornOutfit(closet, undefined, mira).outfit.id, 'home');
    assert.equal(wornOutfit(closet, { c1: { id: 'office' } }, mira).auto, false);
    assert.equal(wornOutfit(closet, { c1: null }, mira), null);
    assert.equal(wornOutfit(closet, { c1: { id: 'deleted' } }, mira).outfit.id, 'home');
});

test('A favourite dresses only people who are in the scene', () => {
    const closet = closetWith([office], { favourites: { c1: 'office' } });
    const people = closetPeople({ library });
    const names = options => dressedPeople({ closet, worn: {}, people, ...options }).map(row => row.person.name);
    assert.deepEqual(names({ scene: 'Пустая комната, Мираж за окном.' }), []);
    assert.deepEqual(names({ scene: 'Вошла Мирка.' }), ['Мира Лес']);
    assert.deepEqual(names({ everyone: true }), ['Мира Лес']);
    assert.deepEqual(dressedPeople({ closet, worn: { c1: { id: 'office' } }, people }).length, 1);
});

test('Taken off and undescribed outfits stay silent instead of undressing the person', () => {
    const closet = closetWith([office, outfit('raw', 'c1', [])]);
    const people = closetPeople({ library });
    const worn = off => dressedPeople({ closet, worn: { c1: { id: 'office', off } }, people });
    assert.deepEqual(worn(['a'])[0].pieces.map(item => item.id), ['b', 'c']);
    assert.deepEqual(worn(['a', 'b', 'c']), []);
    assert.deepEqual(dressedPeople({ closet, worn: { c1: { id: 'raw' } }, people }), []);
});

test('The closet replaces the chat record, or gives way when the chat is more important', () => {
    const dressed = dressedPeople({ closet: closetWith([office]), worn: { c1: { id: 'office' } }, people: closetPeople({ library }) });
    const records = new Map([['Мира Лес', 'red dress'], ['Alex', 'blue shirt, jeans']]);
    assert.deepEqual(applyClosetToWardrobe(records, dressed, { priority: 'chat' }), []);
    assert.equal(records.get('Мира Лес'), 'red dress');
    assert.deepEqual(applyClosetToWardrobe(records, dressed), [{ name: 'Мира Лес', outfit: 'office' }]);
    assert.equal(records.get('Мира Лес'), 'black tailored blazer, white cotton shirt, grey pencil skirt');
    assert.equal(records.get('Alex'), 'blue shirt, jeans');
});

test('Separate garments join the chat record and never leave a half bare', () => {
    const wear = (pieces, record) => wornText(outfit('p', '', pieces, { partial: true }), pieces, record);
    const coat = [piece('1', 'outer', 'long camel coat')], skirt = [piece('2', 'bottom', 'red pleated skirt')], boots = [piece('3', 'shoes', 'black boots')];
    assert.equal(wear(coat, 'white shirt, jeans'), 'long camel coat, white shirt, jeans');
    assert.equal(wear(coat, 'denim jacket, white shirt, jeans'), 'long camel coat, white shirt, jeans');
    assert.equal(wear(skirt, 'white shirt, blue jeans, watch'), 'red pleated skirt, white shirt, watch');
    assert.equal(wear(boots, 'red dress, white sneakers'), 'black boots, red dress');
    assert.equal(wear(boots, 'no clothing'), 'black boots');
    for (const set of [coat, skirt, boots]) {
        const covered = wardrobeCoverage(wear(set));
        assert.notEqual(covered.upper, 'uncovered', wear(set));
        assert.notEqual(covered.lower, 'uncovered', wear(set));
    }
    assert.equal(looksPartial('casual', coat), true);
    assert.equal(looksPartial('casual', office.pieces), false);
    assert.equal(looksPartial('beach', [piece('4', 'bottom', 'swim trunks')]), false);
});

test('A very long outfit is cut at a garment border', () => {
    const many = Array.from({ length: 24 }, (_, i) => piece('p' + i, 'acc', 'very detailed ring number ' + i + ' ' + 'x'.repeat(110)));
    const text = wornText(outfit('big', '', many), many);
    assert.ok(text.length <= 1800);
    assert.ok(many.some(item => text.endsWith(item.text)));
});

test('The chat note names what is worn in the user language', () => {
    assert.equal(closetNote([]), '');
    const note = closetNote(dressedPeople({ closet: closetWith([office]), worn: { c1: { id: 'office', off: ['a'] } }, people: closetPeople({ library }) }));
    assert.match(note, /Мира Лес is wearing: белая рубашка, серая юбка/);
    assert.doesNotMatch(note, /пиджак/);
});

test('Only files written by the wardrobe can be deleted', () => {
    assert.equal(ownedClosetPath('/' + photo), photo);
    for (const path of ['user/images/Mira/wear_abc12345.jpeg', 'user/images/sp-imagen-wardrobe/../wear_abc12345.jpeg', 'https://x.test/' + photo, photo + '?x', 'user/images/sp-imagen-wardrobe/other.jpeg', null])
        assert.equal(ownedClosetPath(path), null);
    assert.deepEqual(outfitFiles(normalizeOutfit({ id: 'f', photo, tryOns: { c1: photo, c2: 'evil.png' } })), [photo, photo]);
});

test('Try-on prompt has one base part and one character part', () => {
    const prompt = tryOnPrompt({ entry: library.characters.c1, outfit: { ...office, partial: true }, pieces: office.pieces });
    assert.equal(prompt.split('|').length, 2);
    assert.match(prompt, /^solo, 1girl, full body/);
    assert.match(prompt, /\| girl, red hair, green eyes, black tailored blazer/);
});

test('Vision answers: fences, thinking, trailing commas and prefaces', () => {
    const json = '{"name":"Осень","type":"casual","complete":true,"items":[{"slot":"top","en":"cream sweater, oversized","ru":"кремовый свитер"},{"slot":"?","en":"plaid skirt","ru":""},{"slot":"top","en":"cream sweater, oversized","ru":"повтор"},{"slot":"top"},]}';
    for (const raw of [json, '```json\n' + json + '\n```', '<think>{"items":[]}</think>Вот {ответ}: ' + json + ' Готово }']) {
        const seen = parseVisionOutfit(raw);
        assert.deepEqual(seen.pieces.map(item => [item.slot, item.text, item.label]), [['top', 'cream sweater oversized', 'кремовый свитер'], ['acc', 'plaid skirt', 'plaid skirt']]);
        assert.equal(seen.partial, false);
    }
    assert.throws(() => parseVisionOutfit('{"items":[]}'), /не нашла/);
    assert.throws(() => parseVisionOutfit('Я не вижу картинку.'), /не списком вещей: «Я не вижу картинку/);
    assert.throws(() => parseVisionOutfit(''), /не списком/);
});

test('The photo request is one plain multimodal message on the chosen connection', async () => {
    const [message] = visionMessages('data:image/jpeg;base64,AA', 'только платье');
    assert.deepEqual(message.content.map(part => part.type), ['text', 'image_url']);
    assert.match(message.content[0].text, /только платье/);
    const textApi = { mode: 'direct', endpoint: 'https://a.test/v1', apiKey: 'k', model: 'm', streaming: true, jsonMode: true, jailbreak: true, jailbreakPrompt: 'x' };
    const own = visionSettings({ mode: 'director' }, textApi);
    assert.deepEqual([own.streaming, own.jsonMode, own.jailbreak, own.model], [false, false, false, 'm']);
    assert.equal(visionSettings({ mode: 'direct', endpoint: 'https://b.test/v1', apiKey: 'z', model: 'eye' }, textApi).model, 'eye');
    await assert.rejects(describeClothes({ imageDataUrl: 'x', vision: { mode: 'st', profileId: '' }, textApi }), /настройки гардероба/);
    const context = { ConnectionManagerRequestService: { getProfile: () => ({}), validateProfile: () => ({ selected: 'textgenerationwebui' }) } };
    await assert.rejects(describeClothes({ imageDataUrl: 'x', vision: { mode: 'st', profileId: 'p' }, textApi, context }), /Chat Completion/);
    const failing = async () => { throw new Error('API request failed', { cause: new Error('model has no vision') }); };
    await assert.rejects(describeClothes({ imageDataUrl: 'x', vision: { mode: 'director' }, textApi, generate: failing }), /model has no vision/);
});

test('Hand-written garments are translated in place', async () => {
    const pieces = [piece('a', 'top', 'белая рубашка')], textApi = { mode: 'direct', endpoint: 'https://a.test/v1', apiKey: 'k', model: 'm' };
    assert.equal(needsTranslation(pieces), true);
    assert.equal(needsTranslation(office.pieces), false);
    const done = await translatePieces({ pieces, textApi, generate: async () => 'Sure: ["white shirt, linen"]' });
    assert.deepEqual([done[0].id, done[0].text, done[0].label], ['a', 'white shirt linen', 'белая рубашка']);
    await assert.rejects(translatePieces({ pieces, textApi, generate: async () => '[]' }), /перевести/);
});

test('The wardrobe is connected to pictures, the phone, the menu and the chat', () => {
    const runtime = read('runtime.js'), index = read('index.js');
    assert.equal(runtime.split('closet:dress()').length, 3);
    assert.match(runtime, /if\(chatOnly\)return \{closet:dress\(\)/);
    assert.match(index, /dressFromCloset:/);
    assert.match(index, /setExtensionPrompt\?\.\(CLOSET_PROMPT_KEY/);
    assert.match(read('media-slots.js'), /'sp_imagen_wardrobe'/);
});
