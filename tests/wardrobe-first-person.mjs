// Whose clothes the wardrobe opens with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { closetPeople, defaultCloset, ensureCloset, personaFirst, whoFirst } from '../wardrobe-closet.js';

const library = { personas: { p1: { name: 'Nora' }, p2: { name: 'Vik' } }, characters: { c1: { name: 'Mira' }, c2: { name: 'Otto' } } };
const chat = (character, persona) => closetPeople({ library, present: [{ name: character, role: 'character' }, { name: persona, role: 'persona' }] });
const key = (people, last, id = 'a') => whoFirst(people, last, id)?.key;

test('Nothing was chosen yet: the persona, with a card and without it', () => {
    assert.equal(key(chat('Mira', 'Nora'), null), 'p1');
    const loose = chat('Mira', 'Zoe');
    assert.equal(whoFirst(loose, null).name, 'Zoe');
    assert.deepEqual(personaFirst(loose).slice(0, 2).map(one => one.name), ['Zoe', 'Mira']);
    assert.equal(personaFirst(loose).length, loose.length);
    assert.equal(whoFirst([], null), null);
});

test('The one the player looked at last is first again, but only in the same chat', () => {
    for (const id of ['c1', 'c2', 'p2']) {
        assert.equal(key(chat('Mira', 'Nora'), { key: id, chat: 'a' }), id);
        assert.equal(key(chat('Mira', 'Nora'), { key: id, chat: 'b' }), 'p1');
    }
    // Deleted from the library.
    assert.equal(key(chat('Mira', 'Nora'), { key: 'gone', chat: 'a' }), 'p1');
});

test('A person without a card is found after the card is made', () => {
    const loose = closetPeople({ library: {}, present: [{ name: 'Mira', role: 'character' }, { name: 'Nora', role: 'persona' }] }), mira = loose.find(one => one.role === 'character');
    assert.equal(key(chat('Mira', 'Nora'), { key: mira.key, chat: 'a' }), 'c1');
});

test('A broken record is dropped', () => {
    assert.equal(defaultCloset().last, null);
    for (const last of [5, 'x', [], {}, { key: 7 }]) assert.equal(ensureCloset({ closet: { last } }).last, null);
    assert.deepEqual(ensureCloset({ closet: { last: { key: 'p1', chat: 'a' } } }).last, { key: 'p1', chat: 'a' });
});
