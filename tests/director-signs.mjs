import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExperimentalDirector } from '../experimental-director.js';

const answer = extra => JSON.stringify({
  schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'comic, hotel corridor',
  scene: 'Comic page; Panel 1: Main frame, Vera in the open doorway of room 12; Panel 2: Focus frame, Ada at the door of room 141; Panel 3: Focus frame, a bag against the door of room 14',
  borders: 'narrow white gutters', bubbles: [], lettering: [],
  characters: [{ subject: 'girl', name: 'Vera', appearance: 'red hair', wardrobe: 'sweater', action: 'Panel 1: arms crossed' }], ...extra });
const read = (extra, options = {}) => parseExperimentalDirector(answer(extra), { kind: 'comic', includeText: true, ...options });
const signs = result => [...result.config.prompt.matchAll(/within panel (\d+), on the actual object, ([^;]+), saying "([^"]+)"/gu)].map(match => match.slice(1).join('|'));
const quiet = run => { const warn = console.warn, seen = []; console.warn = (...args) => seen.push(args.join(' ')); try { return [run(), seen]; } finally { console.warn = warn; } };

test('Signs written as bare words go to the panel that names them', () => {
  const result = read({ lettering: ['14', 12] });
  assert.deepEqual(signs(result), ['1|as described in this panel|12', '3|as described in this panel|14']);
  assert.match(result.config.prompt, /\n\nText: 12\n\n14$/u);
  assert.equal(result.repaired, true);
});

test('A sign that no panel names is left out, the paid answer stays', () => {
  const [result, warned] = quiet(() => read({ lettering: ['Анна Грей', '14', ''] }));
  assert.deepEqual(signs(result), ['3|as described in this panel|14']);
  assert.doesNotMatch(result.config.prompt, /Анна Грей/u);
  assert.equal(warned.length, 2);
});

test('A panel number as a string and other names of the fields are understood', () => {
  assert.deepEqual(signs(read({ lettering: [{ panel: '2', object: 'door plate', text: 'STOP' }] })), ['2|door plate|STOP']);
  assert.match(read({ bubbles: [{ panel: '1', speaker: 'Vera', design: 'white balloon', words: 'Привет!' }] }).config.prompt, /In panel 1, white balloon, tail to Vera, saying "Привет!"/u);
  assert.deepEqual(signs(read({ lettering: '14' })), ['3|as described in this panel|14']);
});

test('A right answer is not touched, a senseless one is still reported', () => {
  const right = read({ lettering: [{ panel: 1, design: 'brass door plate', words: '12' }] });
  assert.equal(right.repaired, false);
  assert.deepEqual(signs(right), ['1|brass door plate|12']);
  assert.throws(() => read({ lettering: [{ panel: 'x', design: 'plate', words: '12' }] }), /номер панели/u);
  assert.throws(() => read({ lettering: [{ panel: 1, design: 'plate' }] }), /words/u);
  assert.throws(() => read({ lettering: { a: 1 } }), /lettering/u);
  // A picture without panels is one panel; with the text turned off nothing is written at all.
  const single = parseExperimentalDirector(answer({ scene: 'corridor, room 14', lettering: ['14'] }), { kind: 'snapshot', includeText: true });
  assert.match(single.config.prompt, /saying "14"/u);
  assert.doesNotMatch(quiet(() => read({ lettering: ['14'] }, { includeText: false }))[0].config.prompt, /saying/u);
});

test('Rare forms of a sign do not cost the whole answer', () => {
  assert.deepEqual(signs(read({ lettering: null, bubbles: null })), []);
  assert.deepEqual(signs(read({ lettering: {} })), []);
  assert.deepEqual(signs(read({ lettering: 14 })), ['3|as described in this panel|14']);
  assert.deepEqual(signs(read({ lettering: ['14', '14', '12'] })), ['1|as described in this panel|12', '3|as described in this panel|14'], 'a repeated bare sign is one sign');
  assert.deepEqual(signs(read({ lettering: { panel: 'Panel 2', design: 'door', words: 'NO\nENTRY' } })), ['2|door|NO ENTRY']);
  assert.deepEqual(signs(read({ lettering: [{ words: '14' }] })), ['3|as described in this panel|14']);
  // Marks of a regular expression in a sign are only letters.
  const [result] = quiet(() => read({ lettering: ['(12', 'a+b', '[', '\\'] }));
  assert.deepEqual(signs(result), []);
});
