import test from 'node:test';
import assert from 'node:assert/strict';
import { canGoInto, isLocation, parentOf, partsOf, pathName, pickedPlace, resolveMark, splitPath, topOf } from '../place-tree.js';
import { placeNote, stripPlaces } from '../place-story.js';
import * as places from '../places.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';

const uni = { id: 'u', name: 'Университет', about: 'A red brick campus', short: 'red brick campus' };
const hall = { id: 'h', name: 'Коридор', parent: 'u', about: 'Long corridor with lockers' };
const park = { id: 'p', name: 'Парковка', parent: 'u', about: 'Parking lot behind the campus' };
const mall = { id: 'm', name: 'Торговый центр' }, mallPark = { id: 'mp', name: 'Парковка', parent: 'm' };
const tavern = { id: 't', name: 'Таверна', about: 'Low wooden room' };
const ALL = [uni, hall, park, mall, mallPark, tavern];

test('A location has its parts, a part has no parts of its own', () => {
    assert.equal(parentOf(ALL, park), uni); assert.equal(parentOf(ALL, uni), null); assert.equal(topOf(ALL, park), uni); assert.equal(topOf(ALL, tavern), tavern);
    assert.deepEqual(partsOf(ALL, 'u').map(item => item.id), ['h', 'p']);
    assert.ok(isLocation(ALL, uni)); assert.ok(!isLocation(ALL, tavern)); assert.ok(!isLocation(ALL, park));
    // A parent that is gone or is a part itself does not count.
    assert.equal(parentOf(ALL, { id: 'x', parent: 'gone' }), null); assert.equal(parentOf(ALL, { id: 'y', parent: 'p' }), null); assert.equal(parentOf(ALL, { id: 'z', parent: 'z' }), null);
    assert.ok(canGoInto(ALL, tavern, uni)); assert.ok(!canGoInto(ALL, uni, mall), 'a location with parts stays a location');
    assert.ok(!canGoInto(ALL, tavern, park), 'not into a part'); assert.ok(!canGoInto(ALL, tavern, tavern));
});

test('The name of a part carries its location', () => {
    assert.equal(pathName(ALL, park), 'Университет › Парковка'); assert.equal(pathName(ALL, tavern), 'Таверна');
    assert.deepEqual(splitPath('Университет > Парковка'), ['Университет', 'Парковка']); assert.deepEqual(splitPath(' Университет → Парковка '), ['Университет', 'Парковка']);
    assert.deepEqual(splitPath(''), []);
});

test('A hidden line finds the part, also by its name alone, and the parking lot of the place they were in', () => {
    const find = (name, options) => resolveMark({ name }, ALL, options);
    assert.equal(find('Университет › Парковка').place, park); assert.equal(find('университет > коридор').place, hall);
    assert.equal(find('Парковка', { near: 'm' }).place, mallPark); assert.equal(find('Парковка', { near: 'u' }).place, park);
    assert.equal(find('Таверна').place, tavern);
    const fresh = resolveMark({ name: 'Университет › Спортзал', look: 'A gym', fresh: true }, ALL);
    assert.equal(fresh.place, uni); assert.deepEqual(fresh.fresh, { name: 'Спортзал', look: 'A gym', parent: 'u' });
    const elsewhere = resolveMark({ name: 'Кухня Норы', look: 'Blue tiles', fresh: true }, ALL);
    assert.equal(elsewhere.place, null); assert.deepEqual(elsewhere.fresh, { name: 'Кухня Норы', look: 'Blue tiles', parent: '' });
    assert.deepEqual(resolveMark(null, ALL), { place: null, fresh: null });
});

test('The director names the place of its picture, or says it happens elsewhere', () => {
    const choices = ALL.map(place => ({ id: place.id, name: pathName(ALL, place) }));
    assert.deepEqual(pickedPlace('{"scene":"x"}\n<!--[place: Университет › Парковка]-->', choices), { id: 'p' });
    assert.deepEqual(pickedPlace('<!--[place: коридор]-->', choices), { id: 'h' }, 'one place of that name');
    assert.equal(pickedPlace('<!--[place: Парковка]-->', choices), null, 'two of them: nothing is guessed');
    assert.deepEqual(pickedPlace('<!--[place: none]-->', choices), { none: true });
    assert.equal(pickedPlace('<!--[place: Луна]-->', choices), null); assert.equal(pickedPlace('no line', choices), null);
    assert.equal(pickedPlace('<think><!--[place: Таверна]--></think>', choices), null, 'what it only thought about');
    // The line never reaches the prompt.
    assert.equal(stripPlaces('<naicom>prompt</naicom>\n<!--[place: Таверна]-->'), '<naicom>prompt</naicom>');
});

test('The director sees the whole location and the list to choose from', () => {
    const choose = CODE_PROMPT_DEFAULTS.place_choice, choices = [{ name: 'Университет › Парковка' }, { name: 'Таверна' }];
    const text = places.placeText({ place: hall, words: [], mode: 'auto', by: 'mark', home: uni, parts: [hall, park], choices }, CODE_PROMPT_DEFAULTS.scene_place, choose);
    assert.match(text, /Name: Университет › Коридор\n/); assert.match(text, /It is a part of Университет\. The place as a whole: red brick campus/);
    assert.match(text, /Its other parts, for a moment that happens in one of them:\n- Парковка: Parking lot behind the campus\nPLACE CHOICE/);
    assert.doesNotMatch(text, /- Коридор:/); assert.match(text, /Places:\n- Университет › Парковка\n- Таверна$/);
    const whole = places.placeText({ place: uni, mode: 'own', home: uni, parts: [hall, park] }, '');
    assert.match(whole, /^The player has set this place.*the posts win/); assert.match(whole, /Its parts, .*\n- Коридор: .*\n- Парковка: /); assert.doesNotMatch(whole, /part of/);
    const fresh = places.placeText({ place: uni, home: uni, by: 'mark', fresh: { name: 'Спортзал', look: 'A gym', parent: 'u' } }, '');
    assert.match(fresh, /a part of it that is not kept yet: Спортзал\. From the posts: A gym/);
    // A single place and no list: as before.
    assert.match(places.placeText({ place: tavern, mode: 'auto', by: 'mark' }, ''), /What it looks like: Low wooden room$/);
    assert.ok(CODE_PROMPT_LABELS.place_choice && /<!--\[place: none\]-->/.test(choose));
});

test('The chat model learns about parts only when there are any', () => {
    const asked = placeNote({ names: ['Университет', 'Университет › Парковка'], log: true });
    assert.match(asked, /- Университет › Парковка\n/); assert.match(asked, /new \| Place › Part \| LOOK/);
    assert.doesNotMatch(placeNote({ names: ['Таверна'], log: true }), /Place › Part/);
});

// Where the heroes are now, as the window, the chat model and the director see it.
function stand(chat, choice) {
    const state = { places: structuredClone(ALL), placeOptions: { tell: true, mark: true } }, variables = choice ? { ...choice } : {};
    const context = { chatId: 'c', chat, chatMetadata: { variables } };
    const made = places.createPlaces({ shell: () => ({}), theme: () => {}, getState: () => state, saveState: () => {}, getContext: () => context, storeImage: async () => '', artist: () => ({ name: 'x' }), prompt: () => 'P', choosePrompt: () => 'CHOOSE' });
    return { ...made, where: until => made.brief({ until })?.name || '', context };
}
const post = (mes, user = false) => ({ name: user ? 'You' : 'Mira', is_user: user, mes });

test('The story goes on past a place chosen by hand', () => {
    const chat = [post('Они в классе.'), post('Пошли.', true)];
    const held = stand(chat, { sp_imagen_place: 'h', sp_imagen_place_at: { id: 'h', at: 1, t: 1 } });
    assert.equal(held.where(), 'Университет › Коридор');
    // A note in an older post does not move a newer choice.
    chat.unshift(post('Было.<!--[place: Таверна]-->'));
    assert.equal(stand(chat, { sp_imagen_place: 'h', sp_imagen_place_at: { id: 'h', at: 2, t: 1 } }).where(), 'Университет › Коридор');
    // The model has written that they came out to the parking lot after the choice.
    chat.push(post('Они вышли к машине.\n<!--[place: Университет › Парковка]-->'));
    assert.equal(stand(chat, { sp_imagen_place: 'h', sp_imagen_place_at: { id: 'h', at: 2, t: 1 } }).where(), 'Университет › Парковка');
    // A choice of an older version, without the time: holds until the next reply.
    assert.equal(stand(chat, { sp_imagen_place: 'h' }).where(), 'Университет › Коридор');
});

test('Inside the location the words of later posts move them, and only to its own parts', () => {
    const chat = [post('<!--[place: Университет › Коридор]-->Коридор.'), post('Потом они вышли на парковку и сели в машину.')];
    assert.equal(stand(chat).where(), 'Университет › Парковка');
    assert.equal(stand([post('<!--[place: Таверна]-->'), post('Вспомнили парковку у торгового центра.')]).where(), 'Таверна', 'a single place is not left by a word');
    const whole = stand([post('Привет.'), post('Идём на парковку.')], { sp_imagen_place: 'u', sp_imagen_place_at: { id: 'u', at: 0, t: 1 } });
    assert.equal(whole.where(), 'Университет › Парковка', 'the whole location chosen: the part follows the story');
    assert.equal(whole.line(), 'Сейчас: Университет › Парковка');
});

test('The director gets the location, its parts and the list; the note of the chat model gets the tree', () => {
    const made = stand([post('<!--[place: Университет › Коридор]-->')]), brief = made.brief();
    assert.equal(brief.id, 'h'); assert.match(brief.text, /^P\n/); assert.match(brief.text, /It is a part of Университет/); assert.match(brief.text, /CHOOSE\n- Университет\n- Университет › Коридор\n- Университет › Парковка\n- Торговый центр\n- Торговый центр › Парковка\n- Таверна$/);
    assert.deepEqual(brief.choices.find(item => item.id === 'mp'), { id: 'mp', name: 'Торговый центр › Парковка' });
    const note = made.note({ chat: made.context.chat });
    assert.match(note, /The characters are in this place: Университет › Коридор\./); assert.match(note, /- Торговый центр › Парковка\n/);
    const fresh = stand([post('<!--[place: new | Университет › Спортзал | A gym]-->')]);
    assert.equal(fresh.brief().id, 'u'); assert.match(fresh.brief().text, /not kept yet: Спортзал/);
    assert.match(fresh.note({ chat: fresh.context.chat }), /in this place: Университет › Спортзал\.\nWhat it looks like: A gym/);
    assert.equal(fresh.line(), 'Новое место: Спортзал');
});

test('Choosing by hand remembers the post it was chosen at, once, and leaves it be', () => {
    const made = stand([post('a'), post('b')], { sp_imagen_place: 'p' });
    made.note({ chat: made.context.chat });
    assert.deepEqual({ ...made.context.chatMetadata.variables.sp_imagen_place_at, t: 0 }, { id: 'p', at: 1, t: 0 });
    made.context.chat.push(post('c')); made.note({ chat: made.context.chat });
    assert.equal(made.context.chatMetadata.variables.sp_imagen_place_at.at, 1);
});

test('A photo put into a location is described as a part of it', async () => {
    const { placeMessages } = await import('../place-artist.js');
    const text = messages => messages[0].content[0].text;
    const inside = text(placeMessages('data:x', { within: { name: 'Университет', short: 'red brick campus' } }));
    assert.match(inside, /a part of a larger place, «Университет»: red brick campus\./);
    assert.match(inside, /never the name or the words of the larger place/);
    assert.doesNotMatch(text(placeMessages('data:x', {})), /larger place/);
});

test('The model with eyes keeps only the place, also under a prompt of the player', async () => {
    const { placeMessages } = await import('../place-artist.js');
    const own = placeMessages('data:x', { prompt: 'Опиши, что видишь.' })[0].content[0].text;
    assert.match(own, /ONLY THE PLACE: people and animals are not a part of it/);
    assert.match(own, /short: [^\n]*No people or animals/);
    assert.match(placeNote({ names: ['Таверна'], log: true }), /only the place itself, never the people in it/);
});

test('Deleted posts do not hold the story behind a choice made later in the chat', () => {
    const chat = [post('Они в коридоре.'), post('Идём.', true), post('Шли.')];
    const one = stand(chat, { sp_imagen_place: 'h', sp_imagen_place_at: { id: 'h', at: 9, t: 1 } });
    one.note({ chat });
    assert.equal(one.context.chatMetadata.variables.sp_imagen_place_at.at, 2);
    chat.push(post('Они вышли к машинам.<!--[place: Университет › Парковка]-->'));
    assert.equal(one.where(), 'Университет › Парковка');
});

test('A name with quotes or an arrow of its own stays one place', () => {
    const quoted = { id: 'q', name: 'Таверна «Медный чайник» у реки' }, arrow = { id: 'a', name: 'Кафе -> Бар' }, pool = [...ALL, quoted, arrow];
    assert.equal(resolveMark({ name: 'Таверна «Медный чайник» у реки' }, pool).place, quoted);
    assert.equal(resolveMark({ name: 'Кафе -> Бар' }, pool).place, arrow);
    assert.deepEqual(resolveMark({ name: 'Кафе «Луна» у моста', fresh: true, look: 'x' }, pool).fresh, { name: 'Кафе «Луна» у моста', look: 'x', parent: '' });
    assert.deepEqual(resolveMark({ name: 'Новый кампус > Холл', fresh: true }, pool).fresh.name, 'Новый кампус > Холл');
    // «none» in a post names no place.
    assert.deepEqual(resolveMark({ name: 'none' }, pool), { place: null, fresh: null });
});

test('A «none» line in a post neither makes a place nor beats the choice', () => {
    const chat = [post('Они в коридоре.<!--[place: Университет › Парковка]-->'), post('Идём.', true), post('Шли.<!--[place: none]-->')];
    assert.equal(stand(chat).where(), 'Университет › Парковка');
    assert.equal(stand(chat, { sp_imagen_place: 'h', sp_imagen_place_at: { id: 'h', at: 1, t: 1 } }).where(), 'Университет › Коридор');
});

test('The scene written with the reply is not asked to name the place of the picture', () => {
    const one = stand([post('Они в коридоре.<!--[place: Университет › Коридор]-->')]);
    const asked = one.brief(), quiet = one.brief({ choose: false });
    assert.match(asked.text, /CHOOSE/); assert.ok(asked.choices.length);
    assert.doesNotMatch(quiet.text, /CHOOSE/); assert.deepEqual(quiet.choices, []);
    assert.equal(quiet.name, 'Университет › Коридор');
});

test('A swipe that leaves the last post out does not lower the choice', () => {
    const chat = [post('Они в коридоре.'), post('Идём.', true), post('Шли.')];
    const one = stand(chat, { sp_imagen_place: 'h', sp_imagen_place_at: { id: 'h', at: 2, t: 1 } });
    one.note({ chat: chat.slice(0, 2) });
    assert.equal(one.context.chatMetadata.variables.sp_imagen_place_at.at, 2);
});
