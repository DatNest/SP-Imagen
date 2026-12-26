// Cards of NPCs: the looks from a paid request reach a card that had a name only, and a longer name is the same person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { characterNameKeys } from '../character-identity.js';
import { samePerson } from '../name-forms.js';

const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const piece = name => { const at = runtime.indexOf('function ' + name + '('); assert.ok(at > 0, name); return runtime.slice(at, runtime.indexOf('\n}', at) + 2); };
const PIECES = ['npcCardRecords', 'npcNameVariants', 'npcNamesOverlap', 'sameNpc', 'npcHasLooks', 'mergeNpcNames', 'rejectedNpcNames', 'mergeNpcSuggestions'];
const { rejectedNpcNames, mergeNpcSuggestions } = Function('characterNameKeys', 'samePerson', PIECES.map(piece).join('\n') + ';return {' + PIECES.join(',') + '};')(characterNameKeys, samePerson);

test('A person found by name gets the looks of the paid request, and what the player wrote stays', () => {
    const looks = 'NPC: Gleb (Глеб)\nAppearance: tall man, grey beard';
    assert.equal(mergeNpcSuggestions('NPC: Глеб', looks, ['Глеб']), looks);
    assert.equal(mergeNpcSuggestions('NPC: Глеб\nAppearance: red hair', looks, ['Глеб']), 'NPC: Глеб\nAppearance: red hair');
    assert.equal(mergeNpcSuggestions(looks, 'NPC: Глеб', []), looks, 'a bare name never replaces the looks');
    assert.equal(mergeNpcSuggestions('', looks, ['Глеб']), '', 'a removed person does not return');
});

test('A card with a surname added is still the same person, not a removed one', () => {
    assert.deepEqual(rejectedNpcNames(['Глеб'], 'NPC: Глеб Орлов'), []);
    assert.deepEqual(rejectedNpcNames(['Глеб', 'Евгений'], 'NPC: Евгения'), ['Глеб', 'Евгений']);
});
