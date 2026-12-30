import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAMELESS, NO_PEOPLE, canDescribe, dropPicture, freeWords, parsePlace, placeInEnglish, placeMessages, placePictures, placePrompt, placeWords, usePicture } from '../place-artist.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';
import { MINI_KINDS } from '../mini-styles.js';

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
    assert.deepEqual([full.name, full.words, full.about === long, full.english], ['Гостиная', ['гостиная', 'камин', 'очаг'], true, 'A wall.']);
    assert.deepEqual(parsePlace('{"en":"A small room",}'), { name: '', words: [], about: 'A small room', english: 'A small room' });
    assert.equal(parsePlace('{"ru":"Комната","en":"Комната"}').english, '', 'a translation that is not one is asked for later');
    for (const bad of ['', 'Не вижу картинку', '{"ru":""}', '[]', '{"ru":5}', null]) assert.throws(() => parsePlace(bad), /не описанием места/);
});

test('A word of another place is not taken twice', () => {
    assert.deepEqual(freeWords(['Очаг', 'ёлка', 'камин'], [{ words: ['очаг'] }, { words: ['елка'] }, {}, null]), ['камин']);
});

test('The picture is drawn from what stands in the card now', () => {
    const seen = { name: 'Гостиная', about: 'Комната с камином', english: { of: 'Комната с камином', text: 'A room with a fireplace' } };
    assert.equal(placeWords(seen).english, 'A room with a fireplace', 'no second request for what the model has said itself');
    assert.deepEqual(placeWords({ ...seen, about: 'Комната с окном' }), { text: 'Гостиная\nКомната с окном', english: '' }, 'an edited description is translated anew');
    assert.equal(placeWords({ name: 'Гостиная', about: 'A low room' }).english, 'A low room'); assert.equal(placeWords({ name: 'Tavern', about: 'a hearth' }).english, 'Tavern a hearth');
    assert.deepEqual(placeWords({ name: 'Причал', about: '' }), { text: 'Причал', english: '' });
    for (const empty of [undefined, {}, { name: NAMELESS, about: ' ' }]) assert.equal(placeWords(empty).text, '');
    assert.equal(placeWords({ name: NAMELESS, about: 'a pier' }).english, 'a pier');
});

test('The words are translated once, and a strange answer is not sent to the artist', async () => {
    const ask = answer => placeInEnglish({ text: 'Причал', textApi, generate: async () => answer });
    assert.equal(await ask('<think>hm</think>"A wooden pier."'), 'A wooden pier.');
    for (const bad of ['', 'Причал', '...']) await assert.rejects(ask(bad), /не переводом/);
    await assert.rejects(placeInEnglish({ text: 'x', textApi: {}, generate: async () => 'A pier' }), /Подключи текстовую модель/);
    await assert.rejects(placeInEnglish({ text: 'x', textApi, generate: async () => { throw new Error('HTTP 500'); } }), /не перевела.*HTTP 500/);
    assert.equal(canDescribe(null, {}), false); assert.equal(canDescribe(null, textApi), true);
});

test('Nobody is on the picture of a place', () => {
    const { prompt, negative } = placePrompt('A pier | with $& boats.\nLamps. ');
    assert.match(prompt, /^scenery, no humans, A pier, with \$& boats\. Lamps, wide shot/); assert.doesNotMatch(prompt, /\||\n|\{\{/); assert.equal(negative, NO_PEOPLE);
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
    assert.match(index, /aspect_ratio:'3:2',kind:'snapshot',spImagenLooks:\[\],spImagenMini:\{\.\.\.miniPin\(state\.closet,'places'\),square:true\}/);
    assert.match(index, /looksAtOnce:\(\)=>\{const state=settings\(\);return state\.closet\.options\.autoDescribe&&canDescribe/);
});
