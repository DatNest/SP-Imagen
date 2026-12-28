import test from 'node:test';
import assert from 'node:assert/strict';
import { appearanceVisibilityInstruction, normalizeAppearanceRules } from '../appearance-visibility.js';
import { NESS_APPEARANCE_PRESETS, NESS_APPEARANCE_RULES } from '../shared-data.js';

const people = new Map([['mira', { name: 'Mira', base: 'red hair', ranges: [], selections: {} }]]);
const CYRILLIC = /[а-яё]/i;

test('The standard framing rules go to the director in English, the window keeps Russian', () => {
    assert.deepEqual(Object.keys(NESS_APPEARANCE_RULES).sort(), ['priority', 'none', ...Object.keys(NESS_APPEARANCE_PRESETS)].sort());
    for (const [id, [label, standard, english]] of Object.entries(NESS_APPEARANCE_RULES)) {
        assert.match(label, CYRILLIC, id);
        assert.match(standard, CYRILLIC, id);
        assert.ok(english && !CYRILLIC.test(english), id);
    }
    // A broken library must not put "undefined" or "[object Object]" into the request.
    for (const rules of [undefined, null, {}, { face: '' }, { face: '   ' }, { face: 5 }, { face: { a: 1 } }]) {
        const text = appearanceVisibilityInstruction(people, rules);
        assert.doesNotMatch(text, CYRILLIC);
        for (const [id, [, , english]] of Object.entries(NESS_APPEARANCE_RULES)) assert.ok(text.includes('\n' + id + ': ' + english), id);
    }
});

test("The player's own framing rule goes word for word, the rest stay in English", () => {
    const own = 'Лицо только крупным планом,\nбез волос $& $1';
    const text = appearanceVisibilityInstruction(people, normalizeAppearanceRules({ face: own }));
    assert.ok(text.includes('\nface: ' + own + '\nhead: ' + NESS_APPEARANCE_RULES.head[2]));
    assert.doesNotMatch(text.replace(own, ''), CYRILLIC);
});

test('A standard rule saved in the library as it is counts as standard', () => {
    const saved = Object.fromEntries(Object.entries(NESS_APPEARANCE_RULES).map(([id, [, standard]]) => [id, ' ' + standard + '\n']));
    assert.deepEqual(normalizeAppearanceRules(saved), {});
    assert.doesNotMatch(appearanceVisibilityInstruction(people, saved), CYRILLIC);
});

test("The player's own template of the framing request gets the same rules", () => {
    const placed = appearanceVisibilityInstruction(people, {}, 'My order:\n{{rules}}\nThe end.');
    assert.ok(placed.startsWith('My order:\npriority: If a character') && placed.includes('\nThe end.'));
    assert.doesNotMatch(placed, CYRILLIC);
    assert.doesNotMatch(appearanceVisibilityInstruction(people, {}, 'Without a place for the rules'), CYRILLIC);
});
