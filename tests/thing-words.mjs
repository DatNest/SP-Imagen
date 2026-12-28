import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizePiece } from '../wardrobe-closet.js';
import { reworded, rewrite, sameThing } from '../thing-words.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hoodie = normalizePiece({ id: 'p1', slot: 'top', label: 'чёрное худи', text: 'black oversized hoodie', back: 'black hoodie with a large print' });
const lips = normalizePiece({ id: 'p2', slot: 'makeup', label: 'красная помада', text: 'glossy red lipstick with a crisp edge', brief: 'red lips', how: 'a little smudged' });

test('A new description is saved, the name and the id stay', () => {
    const { piece, named } = reworded(hoodie, { text: '  black hoodie,\n with a high collar ' });
    assert.equal(piece.id, 'p1'); assert.equal(piece.label, 'чёрное худи'); assert.match(piece.text, /high collar/); assert.equal(named, false);
    assert.equal(piece.back, hoodie.back, 'the back is still of the same hoodie');
});
test('Untouched, equal and empty fields change nothing', () => {
    for (const values of [{}, { label: 'чёрное худи' }, { label: ' чёрное  худи ', text: hoodie.text }, { label: '', text: '' }, { slot: 'top' }]) assert.equal(reworded(hoodie, values), null, JSON.stringify(values));
    assert.equal(reworded(lips, { brief: 'red lips' }), null);
});
test('A renamed garment does not keep the description of the former one', () => {
    const { piece, named, turned } = reworded(hoodie, { label: 'белая рубашка' });
    assert.equal(piece.text, 'белая рубашка'); assert.equal(named, true); assert.equal(turned, true); assert.equal('back' in piece, false);
    const both = reworded(hoodie, { label: 'белая рубашка', text: 'white shirt' });
    assert.equal(both.named, false); assert.equal(both.piece.text, 'white shirt'); assert.equal(both.turned, true, 'the back was of the black one');
});
test('One empty field is filled from the other', () => {
    assert.equal(reworded(hoodie, { text: '' }).piece.text, 'чёрное худи');
    assert.equal(reworded(hoodie, { label: '', text: 'white shirt' }).piece.label, 'white shirt');
    assert.equal(reworded(hoodie, { label: '' }), null);
});
test('On the table the name is only a name, another shade forgets the short words, the note stays', () => {
    const name = reworded(lips, { label: 'моя помада' }, { table: true });
    assert.equal(name.piece.text, lips.text); assert.equal(name.piece.brief, 'red lips'); assert.equal(name.named, false);
    const shade = reworded(lips, { text: 'matte plum lipstick' }, { table: true }).piece;
    assert.equal('brief' in shade, false); assert.equal(shade.how, lips.how);
    assert.equal(reworded(lips, { brief: '' }, { table: true }).piece.brief, '', 'empty means it is not drawn from afar');
});
test('The part of the outfit and the back are changed by themselves', () => {
    assert.equal(reworded(hoodie, { slot: 'outer' }).piece.slot, 'outer');
    assert.equal(reworded(hoodie, { back: 'plain back' }).piece.back, 'plain back');
    assert.equal('back' in reworded(hoodie, { back: '' }).piece, false);
});
test('The stored thing stays the same object, and the way back returns everything', () => {
    const item = { ...structuredClone(hoodie), extra: 1 }, was = structuredClone(item), { piece } = reworded(item, { label: 'белая рубашка' });
    assert.equal(rewrite(item, piece), item); assert.equal(item.label, 'белая рубашка'); assert.equal('back' in item, false); assert.equal(item.extra, 1); assert.equal(sameThing(item, was), false);
    rewrite(item, was); assert.deepEqual(item, was); assert.equal(sameThing(item, was), true);
});
test('The drawing window saves without a redraw, so the press that ended the typing is not lost', () => {
    const put = read('wardrobe-window.js').match(/put: \(id, piece, next\) => \{[\s\S]*?\n        \},/)[0];
    assert.match(put, /saveState\(\); onWornChange\(\);/); assert.doesNotMatch(put, /refresh|render|save\(\)/);
    assert.match(read('wardrobe-show.js'), /tryOn\(who, id, undefined, back, chosen\.without, frameNow\(\)\)/);
});
test('Typed words are saved before any button does its work, also where the button leaves the cursor in the field', () => {
    const show = read('wardrobe-show.js'), words = show.slice(show.indexOf('function thingWords'), show.indexOf('function thingList'));
    assert.match(show, /dialog\.addEventListener\('click', event => \{ if \(!event\.target\.closest\?\.\('label'\)\) commit\(\); \}, true\);/);
    assert.match(show, /child\.leave = \(\) => commit\(\);/);
    assert.match(words, /\['change', 'blur'\]/); assert.match(words, /if \(!painting\) keep\(\);/, 'a redraw in the middle of a word saves no half of it');
    assert.match(words, /if \(!editing\.former\) return;/); assert.match(words, /const item = editing && live\(\);/);
});
