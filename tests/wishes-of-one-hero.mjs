import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ensureCloset } from '../wardrobe-closet.js';
import { commonPhotoWish, dropCommonPhotoWish, dropShelfWishes, everyPhotoWish, keepWishes, photoWish, setEveryPhotoWish, setPhotoWish, wordsForPhoto } from '../wardrobe-wishes.js';

const mira = { key: 'character_mira', name: 'Мира', inLibrary: true }, oren = { key: 'character_oren', name: 'Oren', inLibrary: true };
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('A wish for photos belongs to one hero and one shelf', () => {
    const closet = ensureCloset({}), long = 'пучок небрежный, ' + 'пряди у лица '.repeat(1000);
    setPhotoWish(closet, mira, 'hair', long);
    assert.equal(photoWish(closet, mira, 'hair'), long, 'nothing is cut');
    for (const [person, shelf] of [[oren, 'hair'], [mira, 'makeup'], [mira, 'nails'], [null, 'hair']]) assert.equal(photoWish(closet, person, shelf), '');
    // Another version of the same hero is the same hero.
    assert.equal(photoWish(closet, { ...mira, key: 'character_mira@v2', card: 'character_mira', version: 'v2' }, 'hair'), long);
    setPhotoWish(closet, oren, 'hair', 'коротко'); setPhotoWish(closet, mira, 'hair', '  ');
    assert.deepEqual(closet.wishes.photos, { character_oren: { hair: 'коротко' } });
});

test('The old common wish goes to nobody by itself and is not lost', () => {
    const state = { closet: { hairWish: 'небрежный пучок', lookWish: '', shelves: [{ id: 'own_a', name: 'Очки', about: '', wish: 'круглые' }] } }, closet = ensureCloset(state);
    assert.equal(photoWish(closet, mira, 'hair'), ''); assert.equal(photoWish(closet, oren, 'hair'), '');
    assert.equal(commonPhotoWish(closet, 'hair'), 'небрежный пучок'); assert.equal(commonPhotoWish(closet, 'own_a'), 'круглые'); assert.equal(commonPhotoWish(closet, 'makeup'), '');
    dropCommonPhotoWish(closet, 'hair'); dropCommonPhotoWish(closet, 'own_a'); dropCommonPhotoWish(closet, 'gone');
    assert.equal(commonPhotoWish(closet, 'hair') + commonPhotoWish(closet, 'own_a'), '');
});

test('Words for one photo and words for all new ones are two different things', () => {
    const closet = ensureCloset({ closet: { wishes: { photos: { character_mira: { hair: 'пряди из пучка' } } } } });
    assert.equal(wordsForPhoto(closet, mira, 'hair'), '', 'words saved by an older version go nowhere by themselves');
    assert.equal(photoWish(closet, mira, 'hair'), 'пряди из пучка', 'and are not lost');
    assert.equal(wordsForPhoto(closet, mira, 'hair', 'пряди из пучка'), 'пряди из пучка');
    setEveryPhotoWish(closet, mira, 'hair', 'без украшений');
    assert.equal(wordsForPhoto(closet, mira, 'hair', ' без украшений '), 'без украшений', 'said once');
    assert.equal(wordsForPhoto(closet, mira, 'hair'), 'без украшений'); assert.equal(wordsForPhoto(closet, mira, 'hair', ' пряди '), 'без украшений, пряди');
    for (const [person, shelf] of [[oren, 'hair'], [mira, 'nails'], [null, 'hair']]) assert.equal(wordsForPhoto(closet, person, shelf), '');
    assert.equal(everyPhotoWish(ensureCloset({ closet: JSON.parse(JSON.stringify(closet)) }), mira, 'hair'), 'без украшений');
    setPhotoWish(closet, mira, 'hair', ''); assert.equal(everyPhotoWish(closet, mira, 'hair'), 'без украшений');
    setEveryPhotoWish(closet, mira, 'own_a', 'круглые'); setPhotoWish(closet, mira, 'own_a', 'красные'); dropShelfWishes(closet, 'own_a');
    assert.deepEqual(Object.keys(closet.wishes.photos.character_mira), ['every:hair']);
    setEveryPhotoWish(closet, mira, 'hair', ' '); assert.deepEqual(closet.wishes.photos, {});
});

test('The wish of a card is in sight under its name, not in the drawer', () => {
    const table = read('vanity-window.js');
    // Words that were sent with no photo stand under the shelf with a way to take them away.
    for (const key of ['left-pick', 'left-every', 'left-drop', 'said-drop']) assert.ok(table.includes("key: '" + key + "'"), key);
    assert.match(table, /drawHead\(look\); drawPhotoWish\(table, look\);/);
    assert.doesNotMatch(table.slice(table.indexOf('function drawSteps('), table.indexOf('function drawInside(')), /look\.ask/);
});

test('Broken saves are repaired, the wishes of a hero without a card go to the card', () => {
    const closet = ensureCloset({ closet: { wishes: { photos: { a: null, b: 'x', 'name:oren': { hair: 'коротко', nails: 'без лака' }, character_oren: { hair: 'кудри' } } } } });
    assert.deepEqual(Object.keys(closet.wishes.photos), ['name:oren', 'character_oren']);
    keepWishes(closet, [oren]);
    assert.deepEqual(closet.wishes.photos, { character_oren: { hair: 'кудри', nails: 'без лака' } });
    assert.equal(photoWish(closet, oren, 'constructor'), '');
    const odd = { key: 'constructor' }; assert.equal(photoWish(closet, odd, 'name'), ''); setPhotoWish(closet, odd, 'hair', 'x'); assert.equal(photoWish(closet, odd, 'hair'), 'x'); assert.equal(Object.hair, undefined);
    assert.deepEqual(ensureCloset({ closet: { wishes: { photos: [] } } }).wishes.photos, {});
});

test('The table asks for the wish of the hero before the mirror, and before the queue', () => {
    const table = read('vanity-window.js'), bag = read('vanity-bag-view.js'), show = read('wardrobe-show.js');
    assert.doesNotMatch(table, /lookWish|hairWish|nailWish|wishOf\((?:kind|part)\)/);
    assert.match(table, /ask = wordsForPhoto\(closet\(\), who, kind, own\);/);
    assert.equal(bag.match(/const hint = table\.wish\(slot\);/g).length, 2); assert.doesNotMatch(bag, /hint: table\.wish/);
    assert.doesNotMatch(show, /draw(?:Picks|Views)\.(?:get|set|delete)\(id\b/); assert.doesNotMatch(table, /hairViews\.(?:get|set|delete)\(look\.id/);
});
