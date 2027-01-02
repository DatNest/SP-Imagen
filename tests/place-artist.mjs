import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAMELESS, NO_PEOPLE, aboutPlace, canDescribe, dropPicture, englishFirst, freeWords, inRussian, isLong, keepEnglish, parsePlace, placeInEnglish, placeInShort, placeMessages, placePictures, placePrompt, placeWords, setShort, shortIsOld, shortOf, shortenPlace, usePicture } from '../place-artist.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';
import { MINI_KINDS } from '../mini-styles.js';
import { NOBODY } from '../draw-view.js';
import { withoutWeights } from '../wardrobe-closet.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const textApi = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' };

test('The model is told what the player has said about the place, and the prompt may be edited', () => {
    const text = (...about) => placeMessages('data:x', ...about)[0].content[0].text;
    assert.ok(text().startsWith(CODE_PROMPT_DEFAULTS.place_photo)); assert.doesNotMatch(text(), /The player/);
    const own = text({ name: ' Причал ', about: 'у него сломан фонарь', prompt: 'Look closely.' });
    assert.ok(own.startsWith('Look closely.\n\nANSWER FORMAT')); assert.match(own, /calls this place: Причал\n.*сломан фонарь$/s);
    assert.equal(placeMessages('data:x')[0].content[1].image_url.url, 'data:x');
    for (const key of ['place_photo', 'place_picture']) assert.ok(CODE_PROMPT_LABELS[key] && CODE_PROMPT_DEFAULTS[key], key);
});

test('The answer is read with a preface, without a part of it, and whole however long it is', () => {
    const long = 'Стена. '.repeat(9000).trim(), full = parsePlace('<think>{"ru":"нет"}</think>Вот: ' + JSON.stringify({ name: 'Гостиная.', words: ['гостиная', 'Гостиная', ' камин, очаг ', '', 7, null], ru: long, en: 'A wall.' }));
    assert.deepEqual([full.name, full.words, full.russian === long, full.about], ['Гостиная', ['гостиная', 'камин', 'очаг'], true, 'A wall.']);
    assert.deepEqual(parsePlace('{"en":"A small room",}'), { name: '', words: [], about: 'A small room', short: '', russian: '' });
    assert.deepEqual(parsePlace('{"ru":"Комната","en":"Комнатка"}'), { name: '', words: [], about: 'Комната', short: '', russian: '' }, 'English that is not one never gets into the card');
    // A sign in the picture does not turn the whole card into Russian.
    const sign = parsePlace(JSON.stringify({ en: 'A narrow street with a sign "Кафе у моря 24", wet stones.', ru: 'Узкая улица с вывеской' }));
    assert.deepEqual([sign.about, sign.russian], ['A narrow street with a sign, wet stones.', 'Узкая улица с вывеской']);
    assert.equal(parsePlace('{"en":"Комната with a lamp","ru":"Комната с лампой"}').about, 'Комната с лампой', 'half of a translation is not one');
    for (const bad of ['', 'Не вижу картинку', '{"ru":""}', '[]', '{"ru":5}', null]) assert.throws(() => parsePlace(bad), /не описанием места/);
});

test('A word of another place is not taken twice', () => {
    assert.deepEqual(freeWords(['Очаг', 'ёлка', 'камин'], [{ words: ['очаг'] }, { words: ['елка'] }, {}, null]), ['камин']);
});

test('The picture is drawn from what stands in the card now', () => {
    const seen = { name: 'Гостиная', about: 'Комната с камином', english: { of: 'Комната с камином', text: 'A room with a fireplace' } };
    assert.equal(placeWords(seen).english, 'A room with a fireplace', 'no second request for what has been translated');
    assert.deepEqual(placeWords({ ...seen, about: 'Комната с окном' }), { text: 'Гостиная\nКомната с окном', english: '' }, 'an edited description is translated anew');
    assert.equal(placeWords({ name: 'Гостиная', about: 'A low room' }).english, 'A low room'); assert.equal(placeWords({ name: 'Tavern', about: 'a hearth' }).english, 'Tavern a hearth');
    assert.deepEqual(placeWords({ name: 'Причал', about: '' }), { text: 'Причал', english: '' });
    for (const empty of [undefined, {}, { name: NAMELESS, about: ' ' }]) assert.equal(placeWords(empty).text, '');
    assert.equal(placeWords({ name: NAMELESS, about: 'a pier' }).english, 'a pier');
});

test('The words are translated once, and a strange answer is not sent to the artist', async () => {
    const ask = answer => placeInEnglish({ text: 'Причал', textApi, generate: async () => answer });
    assert.equal(await ask('<think>hm</think>"A wooden pier."'), 'A wooden pier.');
    for (const bad of ['', 'Причал', '...']) await assert.rejects(ask(bad), /не описанием по-английски/);
    await assert.rejects(placeInEnglish({ text: 'x', textApi: {}, generate: async () => 'A pier' }), /Подключи текстовую модель/);
    await assert.rejects(placeInEnglish({ text: 'x', textApi, generate: async () => { throw new Error('HTTP 500'); } }), /не справилась.*HTTP 500/);
    assert.equal(canDescribe(null, {}), false); assert.equal(canDescribe(null, textApi), true);
});

test('The short description goes to the artist and to the story, the whole one to the director', async () => {
    const place = { name: 'Таверна', about: 'A low tavern. ' + 'Copper pans hang on the wall. '.repeat(20) };
    assert.equal(isLong(place.about), true); assert.equal(isLong('A low tavern with a hearth.'), false); assert.equal(isLong(''), false);
    assert.equal(placeInShort(place), aboutPlace(place), 'without a short one there is only the whole');
    setShort(place, 'A low tavern with a hearth.');
    assert.equal(placeWords(place).english, 'A low tavern with a hearth.'); assert.equal(placeInShort(place), 'A low tavern with a hearth.'); assert.match(aboutPlace(place), /Copper/);
    assert.equal(shortIsOld(place), false); place.about += ' A cat.'; assert.equal(shortIsOld(place), true);
    // Written by hand in Russian: translated once, and the translation of the whole description stays where it is.
    setShort(place, 'Низкая таверна'); assert.deepEqual(placeWords(place), { text: 'Низкая таверна', english: '' });
    keepEnglish(place, 'Низкая таверна', 'A low tavern'); assert.equal(placeWords(place).english, 'A low tavern'); assert.equal(place.english, undefined);
    setShort(place, 'Тёмная таверна'); assert.equal(placeWords(place).english, '', 'an edited one is translated anew');
    setShort(place, ' '); assert.deepEqual([shortOf(place), 'short' in place, 'shortFrom' in place], ['', false, false]);
    let sent = ''; const text = await shortenPlace({ text: place.about, textApi, generate: async (_, messages) => { sent = messages[0].content; return 'A low tavern.'; } });
    assert.equal(text, 'A low tavern.'); assert.ok(sent.endsWith(place.about)); assert.match(sent, /fifteen to thirty words/);
    assert.deepEqual(parsePlace('{"en":"A long room.","short":"A room.","ru":"Комната"}').short, 'A room.'); assert.equal(parsePlace('{"en":"A long room.","short":"Комната"}').short, '');
});

test('Nobody is on the picture of a place', () => {
    const { prompt, negative } = placePrompt('A pier | with $& boats.\nLamps. ');
    // As on the nails: a weighted "no face, body, hands" in the prompt itself, since V5 Medium sends no negative at all.
    assert.ok(prompt.startsWith('scenery, ' + NOBODY + ', A pier, with $& boats. Lamps, wide shot')); assert.doesNotMatch(prompt, /\||\n|\{\{|no humans/); assert.equal(negative, NO_PEOPLE);
    // A service of its own knows no weights: there it is the plain "no humans" again.
    assert.ok(withoutWeights(prompt).startsWith('scenery, no humans, A pier')); assert.doesNotMatch(withoutWeights(prompt), /::/);
    // The words of the player are stronger: whoever is wanted there is not forbidden behind the back.
    assert.deepEqual(placePrompt('a pier', 'crowded market'), { prompt: 'crowded market, a pier', negative: '' });
    assert.equal(MINI_KINDS.places.faceless, true);
});

test('A drawn picture never pushes out a photo', () => {
    const place = { photo: 'a' }; assert.deepEqual(placePictures(place), ['a']);
    usePicture(place, 'b'); usePicture(place, 'c'); assert.deepEqual([place.photo, placePictures(place)], ['c', ['a', 'b', 'c']]);
    usePicture(place, 'a'); assert.deepEqual([place.photo, place.photos], ['a', ['a', 'b', 'c']], 'choosing does not shuffle them');
    assert.equal(dropPicture(place), 'a'); assert.deepEqual([place.photo, place.photos], ['b', ['b', 'c']]);
    dropPicture(place); assert.deepEqual([place.photo, place.photos], ['c', undefined]); dropPicture(place); assert.deepEqual([place.photo, placePictures(place)], ['', []]);
    // An older version changes only the main picture.
    assert.deepEqual(placePictures({ photo: 'x', photos: ['a', 'b', null, 5] }), ['x', 'a', 'b']);
});

test('The window: the files of a place go only when no place shows them, and the shape of the picture is its own', () => {
    const places = read('places.js'), index = read('index.js');
    assert.match(places, /!all\(\)\.some\(place => placePictures\(place\)\.includes\(src\)\)/); assert.match(places, /old\.forEach\(drop\)/);
    assert.match(index, /aspect_ratio:ratio,kind:'snapshot',spImagenLooks:\[\],\.\.\.\(like\?\{spImagenPlace:\{id:like\}\}:\{\}\),spImagenMini:\{\.\.\.miniPin\(state\.closet,'places'\),square:true\}/);
    assert.match(index, /drawPlace:async\(prompt,negative,signal,\{ratio='3:2',like=''\}=\{\}\)/, 'wide and without a sample, unless it is drawn for a phone');
    assert.match(index, /looksAtOnce:\(\)=>\{const state=settings\(\);return state\.closet\.options\.autoDescribe&&canDescribe/);
});

test('The card holds English, the Russian lies beside it while the text is the same', () => {
    const card = { name: 'Гостиная', about: 'A low room', russian: { of: 'A low room', text: 'Низкая комната' } };
    assert.equal(inRussian(card), 'Низкая комната'); assert.equal(inRussian({ ...card, about: 'A high room' }), ''); assert.equal(inRussian({}), ''); assert.equal(inRussian({ about: '', russian: { of: '', text: '' } }), '');
    assert.equal(placeWords(card).english, 'A low room', 'nothing to translate for the artist');
    assert.equal(aboutPlace(card), 'A low room');
    // Written by the player: Russian until there is a translation, and never a stale one.
    const own = { name: 'Причал', about: 'Доски' }; assert.equal(aboutPlace(own), 'Доски');
    own.english = { of: placeWords(own).text, text: 'A pier of planks' }; assert.equal(aboutPlace(own), 'A pier of planks');
    assert.equal(aboutPlace({ ...own, about: 'Камни' }), 'Камни'); assert.equal(aboutPlace({ name: 'Причал', about: '' }), ''); assert.equal(aboutPlace(null), '');
});

test('A card of 2.9.126 changes its Russian for the English it has, once, and loses nothing', () => {
    const card = { name: 'Гостиная', about: 'Комната с камином', english: { of: 'Комната с камином', text: 'A room with a fireplace' } };
    assert.equal(englishFirst(card), true);
    assert.deepEqual(card, { name: 'Гостиная', about: 'A room with a fireplace', russian: { of: 'A room with a fireplace', text: 'Комната с камином' } });
    assert.equal(englishFirst(card), false);
    // The words of the player stay as they are: their translation is kept under the name and the words together.
    for (const own of [{ name: 'Причал', about: 'Доски', english: { of: 'Причал\nДоски', text: 'A pier' } }, { name: 'Причал', about: 'Доски' }, { name: '', about: '' }, { name: 'Причал', about: 'Доски и сети', english: { of: 'Доски', text: 'Planks' } }]) {
        const before = JSON.stringify(own); assert.equal(englishFirst(own), false); assert.equal(JSON.stringify(own), before);
    }
});
