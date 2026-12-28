// The finished prompt corrected by hand and by a wish: what is taken out needs no request, the looks of the library come back word for word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, editRequest, phrases, scenePieces, personPieces, splitPrompt, withoutAdded, withoutPhrase } from '../prompt-areas.js';

const BACK = 'long brown hair, bare back', FRONT = 'long brown hair, green eyes, freckles';
const PROMPT = '1boy, 1girl, single illustration, cowboy shot; tavern, evening light | girl, Mira, ' + FRONT + '; linen dress, brown cloak, leather boots; sitting by the hearth, source#talk | boy, Oren, grey beard; black jacket; standing, target#talk';
const map = () => ({ opening: 'single illustration, cowboy shot', borders: '', mood: 'Warm', wishes: ['ночь'], people: [
    { name: 'Mira', id: 'm', preset: 'upper_front', view: FRONT, skin: '', wear: 'linen dress, brown cloak, leather boots', frame: 'cowboy shot' },
    { name: 'Oren', id: '', preset: '', view: '', skin: '', wear: 'black jacket' }] });
const cards = [{ id: 'm', name: 'Mira', views: { upper_front: FRONT, upper_back: BACK } }, null];
const ask = (wish = 'без плаща', more = {}) => editRequest(PROMPT, { wish, map: map(), cards, facts: 'They talk.', ...more }).map(message => message.content);
const masked = PROMPT.replace(FRONT, '[[LOOK 1 upper_front]]');
const done = (text, more = {}) => applyEdit(PROMPT, '<prompt>' + text + '</prompt>', { wish: 'без плаща', map: map(), cards, ...more });

test('One garment, one trait or the shot size is taken out alone', () => {
    const person = splitPrompt(PROMPT).people[0], wear = personPieces(PROMPT, person, map().people[0]).find(piece => piece.kind === 'wear'), cut = phrases(PROMPT, wear);
    assert.deepEqual(cut.map(one => PROMPT.slice(one.from, one.to)), ['linen dress', 'brown cloak', 'leather boots']);
    assert.deepEqual(cut.map(one => withoutPhrase(PROMPT, wear, one)), ['brown cloak, leather boots', 'linen dress, leather boots', 'linen dress, brown cloak']);
    const opening = scenePieces(PROMPT, map())[0];
    assert.deepEqual(phrases(PROMPT, opening).map(one => PROMPT.slice(one.from, one.to)), ['single illustration', 'cowboy shot'], 'the head count is not offered');
    assert.equal(withoutPhrase(PROMPT, opening, phrases(PROMPT, opening)[1]), '1boy, 1girl, single illustration');
    const only = { from: 0, to: 3 }; assert.equal(withoutPhrase('hat', only, phrases('hat', only)[0]), '');
});

test('Brackets, weights and the number of a panel stay whole', () => {
    const say = text => phrases(text, { from: 0, to: text.length }).map(one => text.slice(one.from, one.to));
    assert.deepEqual(say('{red coat, hood}, 1.2::silk scarf, bow::, boots'), ['{red coat, hood}', '1.2::silk scarf, bow::', 'boots']);
    assert.deepEqual(say('Panel 2: close-up, rain'), ['close-up', 'rain']);
    assert.deepEqual(say('a sign saying "stop, now", fog'), ['a sign saying "stop, now"', 'fog']);
});

test('The director sees its own prompt, the earlier wishes and no text of the library', () => {
    const [system, user] = ask();
    assert.ok(user.includes(masked)); assert.ok(!user.includes('freckles'));
    assert.match(user, /NEW WISH OF THE PLAYER\nбез плаща/); assert.match(user, /EARLIER WISHES, THE OLDEST FIRST\n- ночь/); assert.match(user, /They talk\./);
    assert.match(user, /Mira: \[\[LOOK 1 VIEW\]\]\. VIEW is one of: upper_front, upper_back/);
    assert.match(system, /What the player has removed stays removed/);
});

test('The looks come back word for word, the wish is remembered', () => {
    const got = done(masked.replace('brown cloak, ', ''));
    assert.equal(got.prompt, PROMPT.replace('brown cloak, ', ''));
    assert.deepEqual(got.map.wishes, ['ночь', 'без плаща']);
    assert.equal(got.map.people[0].wear, 'linen dress, leather boots'); assert.equal(got.map.people[0].was, map().people[0].wear);
    assert.deepEqual([got.came, got.gone], [[], []]);
});

test('Another view is taken from the library', () => {
    const got = done(masked.replace('LOOK 1 upper_front', 'LOOK 1 upper_back'));
    assert.ok(got.prompt.includes(BACK) && !got.prompt.includes(FRONT));
    assert.equal(got.map.people[0].preset, 'upper_back');
});

test('A lost mark goes back to its person, the head count is made by the code', () => {
    const got = done('5girls, single illustration; tavern | girl, Mira; linen dress; waving');
    assert.equal(got.prompt, '1girl, single illustration; tavern | girl, Mira, ' + FRONT + '; linen dress; waving');
    assert.deepEqual(got.gone, ['Oren']);
});

test('Somebody new comes in by the wish and is not judged by the list of the director', () => {
    const more = [...cards, { id: 't', name: 'Tess', views: { full_front: 'red braids' } }];
    assert.match(ask('позови Тесс', { cards: more })[1], /Tess is not in the picture yet\..*\[\[LOOK 3 VIEW\]\]\. VIEW is one of: full_front/);
    const got = done(masked + ' | girl, Tess, [[LOOK 3 full_front]]; apron; carrying mugs', { cards: more });
    assert.deepEqual(got.came, ['Tess']); assert.deepEqual(got.map.added, ['Tess']);
    assert.ok(got.prompt.startsWith('1boy, 2girls, ')); assert.ok(got.prompt.endsWith('| girl, Tess, red braids; apron; carrying mugs'));
    assert.deepEqual([got.map.people[2].id, got.map.people[2].preset, got.map.people[2].wear], ['t', 'full_front', 'apron']);
    assert.equal(withoutAdded(got.prompt, got.map.added), PROMPT);
});

test('Printed words follow the bubbles', () => {
    const page = '1girl, text, speech bubble; Panel 1: room; Speech bubble 1: In panel 1, round, tail to Mira, saying "Hi, you" | girl, Mira, red hair; coat; waving\n\nText: Hi, you';
    const got = applyEdit(page, '<prompt>' + page.replace('saying "Hi, you"', 'saying "Bye"') + '</prompt>', { wish: 'пусть прощается', map: {}, cards: [null] });
    assert.ok(got.prompt.endsWith('\n\nText: Bye')); assert.ok(!got.prompt.includes('Hi, you'));
});

test('A strange answer changes nothing', () => {
    for (const answer of ['I cannot do that.', '<prompt></prompt>', '<prompt>1girl, room | girl, Mira', '<prompt>' + masked.replace('LOOK 1 upper_front', 'LOOK 9 face') + '</prompt>', '<prompt>1girl, a tavern</prompt>',
        '<prompt>' + masked.replace('grey beard', '[[LOOK 1 upper_back]]') + '</prompt>'])
        assert.throws(() => applyEdit(PROMPT, answer, { wish: 'x', map: map(), cards }), /Промпт не изменён|Text:|персонаж/u, answer.slice(0, 40));
});
