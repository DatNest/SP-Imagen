import test from 'node:test';
import assert from 'node:assert/strict';
import { lastMark, markedPlace, placeMark, placeName, placeNote, stripPlaces } from '../place-story.js';
import { stripWear, wearIn } from '../wardrobe-story.js';

test('The hidden line is read in every form a model may write it', () => {
    for (const line of ['<!--[place: Таверна]-->', '<!-- place: Таверна -->', '<!--[place:Таверна', '<!-- [ Place : «Таверна» ] -->', '<!--[place: Таверна]', '<!--[place:$$Таверна]-->', '<!--\n[place: Причал]\n[place: Таверна]\n-->']) assert.equal(placeMark('Они вошли.\n' + line)?.name, 'Таверна', line);
    assert.deepEqual(placeMark('x <!--[place: new | Кухня Норы | A small kitchen, blue tiles]-->'), { name: 'Кухня Норы', look: 'A small kitchen, blue tiles', fresh: true });
    assert.deepEqual(placeMark('<!--[place: elsewhere]-->'), { name: '', look: '', fresh: true });
    assert.equal(placeMark('<!--[place: Причал]--> потом <!--[place: Таверна]-->').name, 'Таверна', 'the last one counts');
});
test('Nothing else is taken for the line', () => {
    for (const text of ['', undefined, null, 'place: Таверна', '[place: Таверна]', '<!-- a note -->', '<!-- HUD\nplace: Таверна\ntime: 10:00\n-->', '<!--[wear: Mira | coat | wet]-->', '<!-- replace: x -->']) {
        assert.equal(placeMark(text), null, String(text)); assert.equal(stripPlaces(text), String(text ?? ''));
    }
    for (const empty of ['<!--[place: NAME]-->', '<!--[place: ]-->']) { assert.equal(placeMark(empty), null); assert.equal(stripPlaces('a ' + empty), 'a'); }
});
test('The line leaves the text and takes nothing with it', () => {
    assert.equal(stripPlaces('Они вошли.\n\n<!--[place: Таверна]-->'), 'Они вошли.');
    assert.equal(stripPlaces('Раз.\n<!--[place: Таверна]-->\n\nДва.'), 'Раз.\n\nДва.');
    assert.equal(stripPlaces('Раз. <!--[place: Таверна\nДва.'), 'Раз.\nДва.');
    assert.equal(stripPlaces('<!-- mine --> Раз <!--[place: Таверна]-->'), '<!-- mine --> Раз');
    const long = 'а<!--'.repeat(4000), since = Date.now(); stripPlaces(long + 'place'); assert.ok(Date.now() - since < 1500, 'a strange text does not hang the chat');
});
test('Clothes and the place in one comment do not spoil each other', () => {
    const both = 'Дождь.\n<!--[wear: Mira | coat | wet]\n[place: Причал]-->', apart = 'Дождь.\n<!--[wear: Mira | coat | wet]-->\n<!--[place: Причал]-->', row = 'Дождь. <!--[place: Причал][wear: Mira | coat | wet]-->';
    for (const mes of [both, apart, row]) {
        assert.equal(placeMark(mes).name, 'Причал'); assert.equal(stripWear(mes), 'Дождь.');
        assert.equal(stripPlaces(mes).includes('[wear: Mira | coat | wet]'), true, mes);
        assert.equal(wearIn({ mes }).events.length, 1, mes);
    }
});
test('The last post of the story wins, hidden ones count, the user does not', () => {
    const chat = [{ mes: 'a <!--[place: Таверна]-->', is_system: true }, { mes: 'b' }, { mes: '<!--[place: Причал]-->', is_user: true }];
    assert.deepEqual([lastMark(chat).name, lastMark(chat).index], ['Таверна', 0]);
    assert.equal(lastMark([]), null); assert.equal(lastMark(undefined), null); assert.equal(lastMark([null, {}]), null);
});
test('A line finds its card, also after another name', () => {
    const places = [{ id: 'a', name: 'Таверна «Медный чайник»' }, { id: 'b', name: 'Старый причал', aka: ['Пристань'] }], find = (mark, guess) => markedPlace(mark, places, guess)?.id;
    assert.equal(find({ name: 'таверна медный чайник' }), 'a'); assert.equal(find({ name: 'пристань' }), 'b');
    assert.equal(find({ name: 'в таверне' }, () => places[0]), 'a');
    assert.equal(find({ name: 'Кухня таверны', fresh: true }, () => places[0]), undefined, 'a new place is not guessed by a word');
    assert.equal(find({ name: '', fresh: true }), undefined); assert.equal(find(null), undefined);
});
test('The note tells where they are, and asks for the line only when it may', () => {
    const names = ['Таверна', 'Причал', 'Причал', ''], asked = placeNote({ here: { name: 'Таверна', look: 'A low\nroom', sure: 'mark' }, names, log: true });
    assert.match(asked, /The characters are in this place: Таверна\.\nWhat it looks like: A low room\n/); assert.match(asked, /\n- Таверна\n- Причал\nFor a place/); assert.equal(asked.at(-1), ']');
    const quiet = placeNote({ here: { name: 'Таверна', look: '', sure: 'words' }, names }); assert.match(quiet, /most likely/); assert.doesNotMatch(quiet, /<!--|What it looks like/);
    assert.match(placeNote({ names, log: true }), /not noted yet.*or are in one of the places of the list/s);
    assert.equal(placeNote({ names }), ''); assert.equal(placeNote({ names: [], log: true }), ''); assert.equal(placeNote(), '');
    assert.equal(placeName('Дом | [старый] --> x'), 'Дом старый – x');
    assert.equal(placeMark('<!--[place: ' + placeName('Дом | [старый]') + ']-->').name, 'Дом старый');
});

test('A move that was only thought about is no move', () => {
    assert.equal(placeMark('<think>maybe <!--[place: Причал]--></think>Они остались.'), null);
    assert.equal(placeMark('<think>maybe <!--[place: Причал]--></think>Пришли.<!--[place: Таверна]-->').name, 'Таверна');
});
