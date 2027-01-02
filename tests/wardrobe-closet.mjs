import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    applyClosetToWardrobe, followedBy, cleanPieceText, englishPieces, needsEnglish, rememberEnglish, untranslated, closetNote, closetPeople, dressedPeople, ensureCloset, looksPartial,
    normalizeOutfit, outfitFiles, outfitPicture, drawnPicture, outfitsFor, ownedClosetPath, repairOutfits, setWorn, tryOnPrompt, wornOutfit, wornText,
} from '../wardrobe-closet.js';
import { describeClothes, needsTranslation, parseVisionOutfit, translateWords, visionMessages, visionSettings } from '../wardrobe-vision.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS, userCodePrompts } from '../code-prompts.js';
import { normalizeTextApiSettings } from '../text-api.js';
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

test('An undescribed outfit stays silent, a taken off one undresses the person', () => {
    const closet = closetWith([office, outfit('raw', 'c1', [])]);
    const people = closetPeople({ library });
    const worn = off => dressedPeople({ closet, worn: { c1: { id: 'office', off } }, people });
    assert.deepEqual(worn(['a'])[0].pieces.map(item => item.id), ['b', 'c']);
    // Everything taken off undresses the person now (decision of 30.12.2026); an outfit never described still stays silent.
    assert.deepEqual(worn(['a', 'b', 'c']).map(row => [row.pieces.length, row.naked]), [[0, true]]);
    assert.deepEqual(dressedPeople({ closet, worn: { c1: { id: 'raw' } }, people }), []);
});

test('The closet replaces the chat record, or gives way when the chat is more important', () => {
    const dressed = dressedPeople({ closet: closetWith([office]), worn: { c1: { id: 'office' } }, people: closetPeople({ library }) });
    const records = new Map([['Мира Лес', 'red dress'], ['Alex', 'blue shirt, jeans']]);
    assert.deepEqual(applyClosetToWardrobe(records, dressed, { priority: 'chat' }), []);
    // "Without tags": the choice survives, the hidden lines of the story are not followed, the track option waits.
    const only = ensureCloset({ closet: { options: { priority: 'only', track: 'marker' } } }).options;
    assert.deepEqual([only.priority, only.track, followedBy(only), followedBy({ ...only, priority: 'closet' })], ['only', 'marker', 'off', 'marker']);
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

test('A very long outfit reaches the artist whole', () => {
    const many = Array.from({ length: 80 }, (_, i) => piece('p' + i, 'acc', 'very detailed ring number ' + i + ' ' + 'x'.repeat(110)));
    const text = wornText(outfit('big', '', many), many);
    assert.equal(text, many.map(item => item.text).join(', '));
    assert.ok(read('runtime.js').includes('[:：]\\s*(.*)$/'), 'the review takes the whole record');
});

test('The chat note names what is worn in the user language', () => {
    assert.equal(closetNote([]), '');
    const note = closetNote(dressedPeople({ closet: closetWith([office]), worn: { c1: { id: 'office', off: ['a'] } }, people: closetPeople({ library }) }));
    assert.match(note, /Мира Лес is wearing: белая рубашка, серая юбка/);
    assert.doesNotMatch(note, /пиджак/);
});

test('A try-on may hang on the hanger, the photo stays', () => {
    const made = extra => normalizeOutfit({ id: 'h', photo, tryOns: { c1: photo }, ...extra });
    assert.deepEqual([made({}).cover, made({ cover: 'tryon' }).cover, made({ cover: 'x' }).cover], ['photo', 'tryon', 'photo']);
    assert.equal(made({ cover: 'tryon' }).photo, photo);
    const text = read('wardrobe-window.js');
    const other = photo.replace('wear_', 'wear_fit'), shown = cover => outfitPicture(made({ cover, tryOns: { c1: other } }), { key: 'c1' });
    assert.deepEqual([shown('photo'), shown('tryon')], [photo, other]);
    assert.equal(text.split("'Снять', undress").length, 2, 'one button that undresses');
    // An untouched field may not write its old words over an undo or a finished translation.
    assert.match(text, /label\.value === held\[0\] && text\.value === held\[1\]\)\) return;/);
});

test('The window «Образ» shows the drawing of an outfit without a photo (an outfit made from the chat)', () => {
    const drawn = photo.replace('wear_', 'wear_try'), back = photo.replace('wear_', 'wear_back'), dummy = photo.replace('wear_', 'wear_man'), them = photo.replace('wear_', 'wear_them');
    const made = extra => normalizeOutfit({ id: 'd', ...extra }), who = { key: 'c1' };
    // Sasha's bug: «Создать новый» → «Нарисовать» → back, and the glass stayed empty, though the hanger showed the try-on.
    assert.deepEqual(drawnPicture(made({ tryOns: { c1: drawn } }), who), { src: drawn, key: 'tryon', label: 'Примерка' });
    assert.equal(drawnPicture(made({ tryOns: { c1: drawn } }), who, true), null, 'the back has nothing of its own');
    assert.deepEqual(drawnPicture(made({ tryOns: { c1: drawn, 'c1 from behind': back } }), who, true), { src: back, key: 'tryon-back', label: 'Примерка' });
    assert.deepEqual(drawnPicture(made({ tryOns: { ':mannequin': dummy } }), who), { src: dummy, key: 'mannequin', label: 'На манекене' });
    assert.deepEqual(drawnPicture(made({ tryOns: { c2: them } }), who), { src: them, key: 'other', label: 'На другом герое' });
    // The picture hung on the hanger leads; a real photo is never replaced by a drawing.
    assert.equal(drawnPicture(made({ cover: 'mannequin', tryOns: { c1: drawn, ':mannequin': dummy } }), who).src, dummy);
    assert.equal(drawnPicture(made({ photo, tryOns: { c1: drawn } }), who), null);
    assert.deepEqual(drawnPicture(made({ photo, tryOns: { c1: drawn, 'c1 from behind': back } }), who, true), { src: back, key: 'tryon-back', label: 'Примерка' });
    assert.equal(drawnPicture(made({}), null), null);
    // Another hero lends only the same side, and a photo of the back alone does not hide the front drawing of another hero.
    assert.equal(drawnPicture(made({ tryOns: { 'c2 from behind': back } }), who), null, 'the back of another hero is no front');
    assert.deepEqual(drawnPicture(made({ tryOns: { 'c2 from behind': back } }), who, true), { src: back, key: 'other-back', label: 'На другом герое' });
    assert.equal(drawnPicture(made({ photoBack: back, tryOns: { c2: them } }), who).src, them);
    assert.equal(drawnPicture(made({ photoBack: back, tryOns: { c2: them } }), who, true), null, 'the back has its photo');
    assert.equal(drawnPicture(null, who), null);
    assert.match(read('wardrobe-window.js'), /const found = drawnPicture\(outfit, /);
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
    assert.match(prompt, /^1girl, full body, character showcase, solo, standalone, /);
    assert.match(prompt, /\| girl, red hair, green eyes, black tailored blazer/);
});

test('Vision answers: fences, thinking, trailing commas and prefaces', () => {
    const json = '{"name":"Осень","type":"casual","complete":true,"items":[{"slot":"top","en":"cream sweater, oversized","ru":"кремовый свитер"},{"slot":"?","en":"plaid skirt","ru":""},{"slot":"top","en":"cream sweater, oversized","ru":"повтор"},{"slot":"top"},]}';
    for (const raw of [json, '```json\n' + json + '\n```', '<think>{"items":[]}</think>Вот {ответ}: ' + json + ' Готово }']) {
        const seen = parseVisionOutfit(raw);
        assert.deepEqual(seen.pieces.map(item => [item.slot, item.text, item.label]), [['top', 'cream sweater oversized', 'кремовый свитер'], ['bottom', 'plaid skirt', 'plaid skirt']]);
        assert.equal(seen.partial, false);
    }
    assert.throws(() => parseVisionOutfit('{"items":[]}'), /не нашла/);
    assert.throws(() => parseVisionOutfit('Я не вижу картинку.'), /не списком вещей: «Я не вижу картинку/);
    assert.throws(() => parseVisionOutfit(''), /не списком/);
});

test('The jailbreak reaches the wardrobe only with its own tick, on every connection of the wardrobe', async () => {
    const director = { mode: 'st', profileId: 'p', jailbreak: true, jailbreakText: 'OWN RULE' };
    const sent = [];
    const context = { ConnectionManagerRequestService: {
        getProfile: () => ({}), validateProfile: () => ({ selected: 'openai' }),
        sendRequest: async (_id, messages) => { sent.push(messages); return '{"complete":true,"items":[{"slot":"full","en":"red dress","ru":"красное платье"}]}'; },
    } };
    const ask = textApi => describeClothes({ imageDataUrl: 'data:image/jpeg;base64,AA', vision: { mode: 'director' }, textApi, context });
    await ask(director);
    assert.equal(sent.pop().some(m => m.content === 'OWN RULE'), false, 'without the tick the wardrobe asks without it');
    await ask({ ...director, jailbreakWardrobe: true });
    const withRule = sent.pop();
    assert.deepEqual(withRule[0], { role: 'system', content: 'OWN RULE' });
    assert.equal(withRule.filter(m => m.content === 'OWN RULE').length, 1);
    await ask({ ...director, jailbreak: false, jailbreakWardrobe: true });
    assert.equal(sent.pop().some(m => m.content === 'OWN RULE'), false, 'the main tick still rules');
    // A separate connection of the wardrobe and the translation of the things follow the same tick.
    const own = visionSettings({ mode: 'st', profileId: 'eye' }, { ...director, jailbreakWardrobe: true });
    assert.deepEqual([own.jailbreak, own.jailbreakText, own.profileId], [true, 'OWN RULE', 'eye']);
    assert.equal(visionSettings(null, { ...director, jailbreakWardrobe: true, jailbreakText: '  ' }).jailbreak, false, 'an empty text never stops the wardrobe');
    await translateWords({ texts: ['красное платье'], textApi: { ...director, jailbreakWardrobe: true }, context: { ConnectionManagerRequestService: {
        getProfile: () => ({}), validateProfile: () => ({ selected: 'openai' }),
        sendRequest: async (_id, messages) => { sent.push(messages); return '["red dress"]'; },
    } } });
    assert.equal(sent.pop()[0].content, 'OWN RULE');
    // The appearance of a person by a photo in the library asks through the same door.
    const { describePerson } = await import('../appearance-photo.js');
    await describePerson({ imageDataUrl: 'data:image/jpeg;base64,AA', vision: { mode: 'director' }, textApi: { ...director, jailbreakWardrobe: true }, context }).catch(() => null);
    assert.equal(sent.pop()[0].content, 'OWN RULE');
    // The text of the hint names every place the tick reaches.
    const hint = read('index.js').match(/'Jailbreak в гардеробе и Студии',jailbreakWardrobe,'([^']+)'/)?.[1] || '';
    for (const word of ['гардероба', 'столика', 'библиотеки', 'Студии', 'режиссёр Студии и её референсы', 'внешность персонажа по фото', 'Работает только вместе с Jailbreak'])
        assert.ok(hint.includes(word), word);
    // It lies in one card with the jailbreak itself, on a branch under it.
    assert.match(read('index.js'), /formField\(jailbreakSet,'Jailbreak в гардеробе и Студии'/);
    // The studio asks its director and its references through the same settings, so the tick reaches them too.
    assert.match(read('studio-window.js'), /const settings = visionSettings\(null, getState\(\)\.textApi\);/);
    assert.match(read('studio-window.js'), /askVision\(\{ messages: referenceMessages\(/);
    assert.match(read('index.js'), /jailbreakWardrobe\.parentElement\.classList\.add\('is-under'\)/);
    assert.match(read('style.css'), /\.spi-field-set > \.spi-field\.is-under::before/);
    assert.equal(normalizeTextApiSettings({}).jailbreakWardrobe, false);
    assert.equal(normalizeTextApiSettings({ jailbreakWardrobe: 'yes' }).jailbreakWardrobe, false);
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

test('Hand-written garments are translated once and keep the wording', async () => {
    const pieces = [piece('a', 'top', 'белая рубашка')], textApi = { mode: 'direct', endpoint: 'https://a.test/v1', apiKey: 'k', model: 'm' };
    assert.equal(needsTranslation(pieces), true);
    assert.equal(needsTranslation(office.pieces), false);
    let asked = '';
    const done = await translateWords({ texts: ['белая рубашка'], prompt: 'MY RULES', textApi, generate: async (settings, messages) => { asked = messages[0].content; return '<think>["x"]</think>Sure: ["white shirt, linen"]'; } });
    assert.deepEqual(done, ['white shirt linen']);
    assert.match(asked, /^MY RULES\n[\s\S]*JSON array[\s\S]*\["белая рубашка"\]$/);
    for (const bad of ['[]', '["a","b"]', '["белая рубашка"]', '[""]', 'nothing'])
        await assert.rejects(translateWords({ texts: ['белая рубашка'], textApi, generate: async () => bad }), /перевести/);
});

test('Every Russian phrase has one stored translation', () => {
    const own = outfit('own', 'c1', [piece('a', 'top', 'белая рубашка'), piece('b', 'bottom', 'grey pencil skirt', 'серая юбка')]);
    const closet = closetWith([own, outfit('two', '', [piece('z', 'top', 'белая рубашка')])]);
    const dressed = () => [{ pieces: [{ ...closet.outfits[0].pieces[0], note: 'порвано, мокрое' }, { ...closet.outfits[0].pieces[1], note: 'порван подол' }, piece('', 'outer', 'чужое пальто')] }];
    assert.deepEqual(untranslated(dressed(), closet.words), ['белая рубашка', 'порван подол', 'чужое пальто'], 'common conditions cost no request');
    rememberEnglish(closet, [['белая рубашка', 'white shirt, linen'], ['порван подол', 'torn hem (left)'], ['чужое пальто', 'borrowed grey coat'], ['x', 'всё ещё по-русски']]);
    assert.deepEqual(closet.outfits.map(item => item.pieces[0].text), ['white shirt linen', 'white shirt linen']);
    assert.equal(closet.outfits[0].pieces[0].label, 'белая рубашка', 'the name stays Russian');
    assert.deepEqual(untranslated(dressed(), closet.words), []);
    assert.deepEqual(englishPieces(dressed()[0].pieces, closet.words).map(item => item.note ? item.text + ' | ' + item.note : item.text),
        ['white shirt linen | torn and wet', 'grey pencil skirt | torn hem left', 'borrowed grey coat']);
    const state = { closet: JSON.parse(JSON.stringify(closet)) };
    assert.deepEqual(ensureCloset(state).words, closet.words, 'survives a reload');
    assert.deepEqual(ensureCloset({ closet: { words: ['x'], outfits: [] } }).words, {});
    assert.deepEqual(ensureCloset({ closet: { words: null } }).words, {});
    rememberEnglish(closet, Array.from({ length: 400 }, (_, i) => ['слово ' + i, 'word ' + i]));
    assert.equal(Object.keys(closet.words).length, 300);
    // The story may write the same condition with a capital letter or without the dots.
    rememberEnglish(closet, [['Расстёгнут ворот', 'open collar']]);
    assert.deepEqual(['расстегнут ворот', 'Порвано, Расстёгнут  ворот'].map(note => englishPieces([{ text: 'shirt', note }], closet.words)[0].note), ['open collar', 'torn and open collar']);
    assert.equal(closet.words['слово 399'], 'word 399');
});

test('A detailed description is kept whole and is never cut inside a word', () => {
    const long = 'matte black fitted jersey cropped top with one long sleeve on the right arm and bare left shoulder and hem slanting from the left ribs down to the right hip and three small silver rings along the neckline';
    const seen = parseVisionOutfit(JSON.stringify({ name: 'x', type: 'casual', items: [{ slot: 'top', en: long, ru: 'чёрный топ' }] }));
    assert.equal(seen.pieces[0].text, long);
    assert.equal(normalizeOutfit({ id: 'x', pieces: seen.pieces }).pieces[0].text, long);
    const huge = 'word '.repeat(900) + 'end';
    assert.equal(normalizeOutfit({ id: 'x', pieces: [{ text: huge }] }).pieces[0].text, huge);
    assert.equal(cleanPieceText('x'.repeat(5000)).length, 5000);
});

test('Detailed accessories do not decide whether the body is covered', () => {
    const ring = piece('1', 'acc', 'wide bronze cuff bracelet with engraved leaves around the left wrist'), belt = piece('2', 'acc', 'brown brocade belt with two long ties at the left hip');
    assert.equal(looksPartial('costume', [ring, belt]), true);
    assert.equal(looksPartial('costume', [ring, belt, piece('3', 'top', 'black cropped top with one long sleeve'), piece('4', 'bottom', 'black wide trousers with gold cuffs around both ankles')]), false);
    assert.match(wornText(outfit('p', '', [ring], { partial: true }), [ring]), /simple matching top, simple matching bottoms$/);
    assert.equal(wornText(outfit('p', '', [ring], { partial: true }), [ring], 'white shirt, blue jeans'), ring.text + ', white shirt, blue jeans');
    assert.equal(looksPartial('casual', [piece('6', 'shoes', 'white sneakers with red laces')]), true, 'shoes alone are not an outfit');
    const shirt = piece('5', 'acc', 'white linen shirt with rolled sleeves'); // a slot picked by mistake
    assert.doesNotMatch(wornText(outfit('p', '', [shirt], { partial: true }), [shirt]), /matching top/);
});

test('The wardrobe instruction can be edited, the answer format cannot be lost', async () => {
    assert.ok(CODE_PROMPT_LABELS.wardrobe_photo && CODE_PROMPT_LABELS.wardrobe_translate);
    assert.deepEqual(Object.keys(CODE_PROMPT_LABELS).sort(), Object.keys(CODE_PROMPT_DEFAULTS).sort());
    const text = (...args) => visionMessages('data:image/jpeg;base64,AA', ...args)[0].content[0].text;
    assert.ok(text().startsWith(CODE_PROMPT_DEFAULTS.wardrobe_photo));
    assert.match(text('', 'Опиши коротко'), /^Опиши коротко\n\nANSWER FORMAT[\s\S]*slot: one of outer/);
    assert.match(text('только платье', 'Опиши коротко'), /The user adds: только платье$/);
    assert.ok(text('', '   ').startsWith(CODE_PROMPT_DEFAULTS.wardrobe_photo), 'an empty text means the original one');
    let sent = '';
    const textApi = { mode: 'direct', endpoint: 'https://a.test/v1', apiKey: 'k', model: 'm' };
    await describeClothes({ imageDataUrl: 'x', prompt: 'MINE', vision: { mode: 'director' }, textApi, generate: async (settings, messages) => { sent = messages[0].content[0].text; return '{"items":[{"slot":"top","en":"red shirt","ru":"рубашка"}]}'; } });
    assert.match(sent, /^MINE/);
    assert.equal(needsEnglish('red shirt'), false);
});

test('Own system instructions survive a reload and an update', () => {
    const all = Object.fromEntries(Object.keys(CODE_PROMPT_LABELS).map(key => [key, 'MINE ' + key]));
    assert.deepEqual(userCodePrompts(all), all, 'every text from the window');
    assert.deepEqual(userCodePrompts({ mood_choice: CODE_PROMPT_DEFAULTS.mood_choice, npc_presence: ' ', npc_language: 5, gone: 'x', toString: 'x' }), {});
    assert.deepEqual(userCodePrompts(undefined), {});
    const index = read('index.js');
    const sync = index.slice(index.indexOf('async function synchronizePrompts'), index.indexOf('async function getRuntime'));
    assert.match(sync, /state\.codePrompts = userCodePrompts\(state\.codePrompts\);/);
    assert.doesNotMatch(sync, /state\.codePrompts = \{\}|oldOverrides/);
});

test('The wardrobe is connected to pictures, the phone, the menu and the chat', () => {
    const runtime = read('runtime.js'), index = read('index.js');
    assert.equal(runtime.split('closet:await dress()').length, 3);
    assert.match(runtime, /if\(chatOnly\)return \{closet:await dress\(\)/);
    assert.match(index, /dressFromCloset:/);
    // A preview must not send anything to the model, a picture must.
    assert.match(runtime, /\{translate=true\}=\{\}\)\{[\s\S]*options,targetIndex,\{translate,signal\}\)/);
    assert.match(runtime, /if\(translate\)try\{await getExtension/);
    // The stop button must not wait for the translation.
    assert.match(runtime, /prepareRp\(request\.kind,request\.index,request\.includeText,progress\.signal,\{translate:!scene\}\)/);
    assert.match(runtime, /translateCloset\?\.\(who,signal\)/);
    assert.match(read('phone-adapter.js'), /readWardrobe\(endIndex,\{translate:true,signal\}\)/);
    assert.match(index, /\{chatOnly:true,translate,signal\}/);
    assert.match(index, /setExtensionPrompt\?\.\(CLOSET_PROMPT_KEY/);
    assert.match(read('media-slots.js'), /'sp_imagen_wardrobe'/);
});

test('"Without tags" closes every road of the tags to the picture', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    const collect = read('runtime.js').split('async function collectConfiguredRp(')[1].split('async function ')[0];
    assert.match(collect, /const insertOutfits=pairs=>\{\s*if\(tagless\)return;/);
    assert.doesNotMatch(collect.replace(/const insertOutfits=[^]*?\n \};/, ''), /wardrobe\.set\(/, 'records come only through that gate');
    // Nothing may ask for the bare track option again: the hidden lines are tags too.
    assert.doesNotMatch(read('index.js'), /options\.track===/);
    const view = read('wardrobe-window.js');
    assert.equal(view.split("options.track === 'marker'").length, 1);
    // The choice stands in the settings window and is saved with the rest of it.
    assert.match(view, /priority, trackFace: followFace\.checked, sendPhotos/);
});
