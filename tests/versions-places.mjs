import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as closet from '../wardrobe-closet.js';
import { NAMELESS } from '../place-artist.js';

const RULES = 'import { NAMELESS, aboutPlace } from ' + JSON.stringify(new URL('../place-artist.js', import.meta.url).href) + ';import { remembered } from ' + JSON.stringify(new URL('../word-test.js', import.meta.url).href) + ';';

const load = async (name, from) => {
    const text = readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    return import('data:text/javascript;charset=utf-8,' + encodeURIComponent(from(text)));
};
// The modules draw windows too: only the pure part is taken.
const places = await load('places.js', text => RULES + text.slice(text.indexOf('const list ='), text.indexOf('export function createPlaces(')));
const PLACES = [{ id: 'tavern', name: 'Таверна «Медный чайник»', words: ['таверна', 'медный чайник', 'очаг'] }, { id: 'quay', name: 'Старая набережная', words: ['набережная', 'причал'] }, { id: 'green', name: 'Оранжерея', words: [] }, { id: 'castle', name: 'Замок', words: ['замок'] }];
const seen = (...posts) => places.recognise(PLACES, posts)?.place.id || '';

test('A place is recognised by its words in every case ending', () => {
    for (const text of ['Они вошли в таверну.', 'В таверне шумно', 'у **медного чайника**', 'сидит за Очагом', '<b>Таверны</b> закрыты']) assert.equal(seen(text), 'tavern', text);
    for (const text of ['на старой набережной', 'к причалу', 'стоит у причала']) assert.equal(seen(text), 'quay', text);
    assert.equal(seen('ворота замка'), 'castle');
});
test('A word that only begins the same way is not the place', () => {
    for (const text of ['Причина проста', 'поправила причёску', 'какое очарование', 'медная монета и старый чайник', 'она замкнулась', '', 'берег реки']) assert.equal(seen(text), '', text);
});
test('A place without words is recognised by its name', () => assert.equal(seen('Чай пили в оранжерее'), 'green'));

test('A place nobody has named yet is not recognised by its stand-in name', () => {
    const card = { id: 'a', name: NAMELESS, words: [], about: 'A pier' };
    assert.equal(places.recognise([card], ['Они нашли новое место у воды.']), null);
    assert.equal(places.recognise([{ ...card, words: ['причал'] }], ['Они вышли на причал.'])?.place.id, 'a');
    assert.doesNotMatch(places.placeText({ place: card, words: ['причал'] }), /Name:/);
});
test('The director reads the English of a place', () => {
    const said = places.placeText({ place: { name: 'Причал', about: 'Доски', english: { of: 'Причал\nДоски', text: 'A pier of planks' } }, words: ['причал'] });
    assert.match(said, /What it looks like: A pier of planks/); assert.doesNotMatch(said, /Доски/);
});
test('The latest post wins, and in one post the place named last', () => {
    assert.equal(seen('в таверне', 'на набережной'), 'quay');
    assert.equal(seen('на набережной', 'Просто разговор'), 'quay');
    assert.equal(seen('Из таверны она вышла на набережную'), 'quay');
    assert.equal(seen('С набережной они зашли в таверну, к очагу'), 'tavern');
});
test('Strange places do not break the search', () => {
    assert.equal(places.recognise([{ id: 'x', name: '', words: ['  ', '((', '*'] }, { id: 'y', name: '«»' }, { id: 'z', name: 'Bar (old)', words: undefined }], [undefined, 'the bar, old'])?.place.id, 'z');
    assert.equal(places.recognise([], ['x']), null);
});

const LIBRARY = { characters: { vera: { name: 'Вера', versions: { old: { label: 'Средневековье', appearance: {} } } }, nora: { name: 'Нора' } } };
const people = (pins = {}, raw = LIBRARY, outfits = []) => closet.closetPeople({ library: raw, cards: { raw, pins }, outfits });
const who = (list, card) => list.find(person => person.card === card);

test('Every version has a wardrobe of its own, common and older things hang with the first one', () => {
    const state = { outfits: [{ id: 'a', owner: 'vera' }, { id: 'b', owner: 'vera@old' }, { id: 'c', owner: '' }, { id: 'd', owner: 'name:вера' }] }, of = person => closet.outfitsFor(state, person).map(outfit => outfit.id).join();
    assert.equal(of(who(people(), 'vera')), 'a,c,d');
    assert.equal(of(who(people({ vera: 'old' }), 'vera')), 'b');
    assert.equal(of(who(people(), 'nora')), 'c');
});
test('A pinned version that is gone opens the first wardrobe, and its things are not lost', () => {
    const raw = { characters: { vera: { name: 'Вера' } } }, outfits = [{ id: 'b', owner: 'vera@old', ownerName: 'Вера' }], list = people({ vera: 'old' }, raw, outfits);
    assert.equal(list.length, 1);
    assert.equal(list[0].key, 'vera');
    assert.deepEqual(closet.outfitsFor({ outfits }, list[0]).map(outfit => outfit.id), ['b']);
    const still = who(people({}, LIBRARY, outfits), 'vera');
    assert.deepEqual(closet.outfitsFor({ outfits }, still), [], 'a version that exists keeps its things to itself');
});
test('Dressing a version does not undress the first one', () => {
    const main = who(people(), 'vera'), old = who(people({ vera: 'old' }), 'vera');
    let worn = { 'name:вера': { id: 'd' } };
    assert.equal(closet.storedChoice(worn, old), undefined);
    worn = closet.setWorn(worn, old, { id: 'b' });
    assert.equal(closet.storedChoice(worn, main).id, 'd');
    assert.equal(closet.storedChoice(worn, old).id, 'b');
});
test('The window opens with the same hero after another version was chosen', () => {
    const list = [{ key: 'name:user', name: 'User', role: 'persona', active: true, aliases: [] }, ...people({})];
    assert.equal(closet.whoFirst(list, { key: 'vera@old', chat: '1' }, '1').key, 'vera');
    assert.equal(closet.whoFirst(list, { key: 'vera@old', chat: '1' }, '2').key, 'name:user');
});

const wishes = await load('wardrobe-wishes.js', text => text.slice(text.indexOf('const mine ='), text.indexOf('const SAMPLES')).replace(/^/, 'const cardOf=p=>p?.card||String(p?.key||"").split("@")[0];const ownsOutfit=(p,o)=>o.owner==="name:"+p.name.toLowerCase();'));
test('Wishes: one for all versions of a hero, one for everybody', () => {
    const state = { wishes: { all: 'без брендов', people: { vera: 'обувь не писать' } } };
    for (const owner of ['vera', 'vera@old']) assert.match(wishes.wishWords(state, owner), /For every character: без брендов\nFor this character: обувь не писать$/);
    assert.doesNotMatch(wishes.wishWords(state, 'nora'), /обувь/);
    assert.equal(wishes.wishWords({ wishes: { all: ' ', people: {} } }, 'vera'), '');
    assert.equal(wishes.wishWords({}, undefined), '');
});
test('Clothes that hang under a name get the wishes of the card with that name', () => {
    const state = { wishes: { all: '', people: { vera: 'обувь не писать' } } }, roster = [{ card: 'vera', key: 'vera@old', version: 'old', name: 'Вера', inLibrary: true }, { key: 'name:нора', name: 'Нора', inLibrary: false }];
    assert.match(wishes.wishWords(state, 'name:вера', roster), /For this character: обувь не писать$/);
    assert.equal(wishes.wishWords(state, 'name:нора', roster), '');
    assert.equal(wishes.wishWords(state, 'name:вера'), '');
    assert.equal(wishes.wishWords(state, '', roster), '');
});
test('Every request that describes clothes takes the standing wishes with it', () => {
    const code = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    assert.equal(code.match(/describeClothes\(/g).length, 1); assert.match(code, /hint: \[hint, await wishesFor\(whose\)\]/);
    assert.match(code, /describeBacks\(\{[^\n]*hint: await wishesFor\(owner\.owner\)/);
    // Each caller names the owner: a new one must not forget.
    const calls = code.match(/await ask\([^\n]*/g); assert.equal(calls.length, 2);
    for (const call of calls) assert.match(call, /owner|whose/);
});
test('Wishes written before the card go to the card and are not doubled', () => {
    const state = { wishes: { all: '', people: { 'name:вера': 'очки', 'name:нора': 'шляпа' } } }, roster = [{ card: 'vera', key: 'vera@old', name: 'Вера', inLibrary: true }];
    wishes.keepWishes(state, roster); wishes.keepWishes(state, roster);
    assert.deepEqual(state.wishes.people, { 'name:нора': 'шляпа', vera: 'очки' });
});

test('A chat of the old times: the chosen version keeps what it had on, once', () => {
    const { WORN_KEY, FACE_KEY, moveWornToVersions } = closet, has = card => ({ vera: ['old'] })[card] || [];
    const vars = { [WORN_KEY]: { vera: { id: 'a' }, nora: { id: 'c' } }, [FACE_KEY]: { vera: { marks: {} } } };
    assert.equal(moveWornToVersions(vars, { vera: 'old', nora: 'gone' }, has, {}), true);
    assert.deepEqual(vars[WORN_KEY], { nora: { id: 'c' }, 'vera@old': { id: 'a' } });
    assert.deepEqual(vars[FACE_KEY], { 'vera@old': { marks: {} } });
    vars[WORN_KEY].vera = { id: 'b' };
    assert.equal(moveWornToVersions(vars, { vera: 'old' }, has, {}), false);
    assert.equal(vars[WORN_KEY].vera.id, 'b');
    const starred = {}; moveWornToVersions(starred, { vera: 'old' }, has, { vera: 'f' });
    assert.deepEqual(starred[WORN_KEY], { 'vera@old': { id: 'f', off: [] } });
    const bare = { [WORN_KEY]: { vera: null } }; moveWornToVersions(bare, { vera: 'old' }, has, { vera: 'f' });
    assert.equal(bare[WORN_KEY]['vera@old'], null, 'undressed by hand stays undressed');
    const fresh = {}; moveWornToVersions(fresh, {}, has, { vera: 'f' }); assert.equal(fresh[WORN_KEY], undefined);
});

import { planReferences, referenceInstruction } from '../image-references.js';
import { CODE_PROMPT_DEFAULTS } from '../code-prompts.js';
test('The director is told the place, how it was recognised, and that a mention is not enough', () => {
    const place = { id: 'q', name: 'Причал', about: 'фонари и лодка' }, text = places.placeText({ place, words: ['причал'], mode: 'auto' }, CODE_PROMPT_DEFAULTS.scene_place);
    assert.match(text, /^The story returns to this place/); assert.match(text, /Recognised in the recent posts by: "причал"/); assert.match(text, /What it looks like: фонари и лодка$/);
    const own = places.placeText({ place, words: [], mode: 'own' }, ''); assert.match(own, /^The player has set this place/); assert.doesNotMatch(own, /Recognised/);
    for (const empty of [undefined, {}, { place: null, mode: 'none' }, { place: { name: ' ', about: '' }, mode: 'own' }]) assert.equal(places.placeText(empty, 'x'), '');
});
test('The picture of the place goes last, by its own switch and with its own caption', () => {
    const people = [{ name: 'Nora', aliases: [], portrait: '/n.jpg' }], place = { name: 'Причал', source: '/p.jpg' }, base = { looks: [], outfits: [], people, pictured: ['Nora'], place };
    const plan = planReferences({ ...base, options: { sendPhotos: false, sendPortraits: true }, limit: 3 });
    assert.deepEqual(plan.map(item => item.kind), ['portrait', 'place']);
    assert.match(referenceInstruction(plan), /Reference image 2: the place of the scene, Причал\. .*Ignore the people/);
    assert.deepEqual(planReferences({ ...base, options: { sendPortraits: true }, limit: 1 }).map(item => item.kind), ['portrait']);
    assert.deepEqual(planReferences({ ...base, pictured: [], options: {}, limit: 3 }).map(item => item.kind), ['place']);
    assert.deepEqual(planReferences({ ...base, place: null, options: {}, limit: 3 }), []);
});
