import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avatarLooks, avatarPrompt, withoutWeights } from '../wardrobe-closet.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const mira = { name: 'Мира', subject: 'girl', promptName: 'Mira', base: 'long silver hair, green eyes, freckles, large breasts, long legs, 170 cm tall' };
const start = '1girl, extreme close-up, portrait, 1.5::solo::, face | ';

test('The words of the shot are those of Nest, the type comes from the card', () => {
    assert.ok(avatarPrompt({ entry: mira }).startsWith(start));
    assert.match(avatarPrompt({ entry: { ...mira, subject: 'boy' } }), /^1boy, extreme close-up/);
    assert.match(avatarPrompt({ entry: { ...mira, subject: 'other' } }), /^1other, extreme close-up/);
    assert.match(avatarPrompt({ entry: { name: 'Oren', base: 'red hair' } }), /^extreme close-up, portrait, 1\.5::solo::, face \| red hair$/);
});
test('The angle decides which tags of the card go, the shot stays the same', () => {
    const at = text => { const from = mira.base.indexOf(text); return { start: from, end: from + text.length, text }; };
    const entry = { ...mira, appearanceSelections: { face: [at('green eyes'), at('freckles')], head: [at('long silver hair'), at('green eyes')], full_front: [at('long legs')] } };
    assert.equal(avatarPrompt({ entry, angle: 'face' }), start + 'green eyes, freckles, silver hair');
    assert.equal(avatarPrompt({ entry, angle: 'head' }), start + 'long silver hair, green eyes');
});
test('A card without angles gives the head alone: the words of the figure stay in the card', () => {
    const face = avatarPrompt({ entry: mira }), head = avatarPrompt({ entry: mira, angle: 'head' });
    for (const text of [face, head]) { assert.match(text, /silver hair/); assert.match(text, /green eyes/); assert.match(text, /freckles/); assert.doesNotMatch(text, /breasts|legs|170/); }
    assert.match(head, /long silver hair/); assert.doesNotMatch(face, /long silver/);
});
test('An angle without a word about the head is helped by its neighbour or by the whole card', () => {
    const at = text => { const from = mira.base.indexOf(text); return { start: from, end: from + text.length, text }; };
    const always = [at('170 cm tall')];
    assert.match(avatarLooks({ ...mira, appearanceSelections: { always } }, 'head'), /^long silver hair, green eyes, freckles$/);
    assert.match(avatarLooks({ ...mira, appearanceSelections: { always, face: [at('green eyes')] } }, 'head'), /green eyes.*silver hair/);
    assert.equal(avatarLooks({ base: 'tall, long legs' }), '');
    assert.equal(avatarLooks(undefined), '');
});
test('A card without a type is read by its own words', () => {
    assert.match(avatarPrompt({ entry: { base: 'a man with a short beard, black hair' } }), /^1boy, /);
    assert.match(avatarPrompt({ entry: { base: '1girl, red hair' } }), /^1girl, /);
    assert.match(avatarPrompt({ entry: { base: 'red hair, a girl next to a man' } }), /^extreme close-up/);
});
test('Another service reads words, not the weights of NovelAI', () => {
    assert.match(withoutWeights(avatarPrompt({ entry: mira })), /portrait, solo, face \| /);
});
test('A wish of the player goes to the scene and cannot open another person', () => {
    const asked = avatarPrompt({ entry: mira, wish: 'soft smile | 2girls,\nnight city' });
    assert.equal(asked.split('|').length, 2);
    assert.match(asked, /face, soft smile 2girls, night city \| /);
});
test('The drawing belongs to the library: closing the small window loses nothing, closing the library stops it', () => {
    const library = read('library-runtime.js'), editor = read('character-icon-editor.js');
    assert.match(library, /for\(const work of portraits\.values\(\)\)work\.job\?\.controller\.abort\(\)/);
    assert.match(editor, /draw\?\.watch\(null\)/);
    assert.match(editor, /coming!==next/);
});
test('The whole portrait opens over the small window and can be taken away', () => {
    const editor = readFileSync(new URL('../character-icon-editor.js', import.meta.url), 'utf8'), library = readFileSync(new URL('../library-runtime.js', import.meta.url), 'utf8');
    assert.match(editor, /'portrait-open',\(\)=>draw\.open\(wide,drawn\)/);
    assert.match(editor, /await draw\.save\(drawn\)/);
    assert.match(library, /\.spi-guide-explain-overlay,\[data-ms=image-viewer\]/, 'Escape and Tab belong to the big picture while it is open');
});
