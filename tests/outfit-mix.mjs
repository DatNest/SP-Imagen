import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLOSET_SLOTS, normalizeOutfit } from '../wardrobe-closet.js';
import { mixGone, mixInto, mixName, mixPieces, mixThings, mixType } from '../outfit-mix.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let clock = 0;
const outfit = (id, pieces, extra = {}) => normalizeOutfit({ id, owner: 'mira', name: id, createdAt: ++clock, pieces: pieces.map(([slot, text, more], at) => ({ id: id + at, slot, text, label: text, ...more })), ...extra });
const keys = things => things.map(thing => thing.key);

test('Every garment is shown once, the newest first, make-up stays on the table', () => {
    const things = mixThings([
        outfit('Старый', [['top', 'White  shirt'], ['bottom', 'black skirt'], ['makeup', 'red lipstick'], ['nails', 'cherry nails']]),
        outfit('Новый', [['top', 'white shirt'], ['shoes', 'boots']]),
    ]);
    assert.deepEqual(keys(things), ['white shirt', 'boots', 'black skirt']);
    assert.deepEqual(things[0].names, ['Новый', 'Старый']);
    assert.equal(things[0].outfit.id, 'Новый');
    assert.deepEqual(mixThings([]), []);
});

test('The copy that knows its back wins, an outfit of one thing gives its picture', () => {
    const [shirt] = mixThings([outfit('one', [['top', 'white shirt', { back: 'a row of buttons' }]]), outfit('two', [['top', 'white shirt'], ['shoes', 'boots']])]);
    assert.equal(shirt.piece.back, 'a row of buttons');
    assert.ok(shirt.outfits.some(item => item.id === 'one' && item.pieces.length === 1)); assert.equal(shirt.outfits.length, shirt.names.length);
    assert.equal(shirt.outfit.id, 'two');
    assert.equal(mixThings([outfit('made up', [['full', 'gown'], ['makeup', 'red lipstick']])])[0].outfits[0].pieces.length, 2, 'a photo with a face is not a picture of the gown');
});

test('The things are copies: the old outfit does not change, and the ids are new', () => {
    const old = outfit('old', [['shoes', 'boots', { back: 'a zip' }], ['outer', 'coat']]), before = JSON.stringify(old), pieces = mixPieces(mixThings([old]));
    assert.deepEqual(pieces.map(piece => piece.text), ['coat', 'boots'], 'from the coat to the shoes');
    assert.equal(pieces[1].back, 'a zip');
    assert.equal(new Set([...pieces, ...old.pieces].map(piece => piece.id)).size, 4);
    pieces[0].text = 'cloak';
    assert.equal(JSON.stringify(old), before);
});

test('New shoes take the place of the old ones, a dress takes the place of a top and a skirt', () => {
    const look = outfit('look', [['top', 'shirt'], ['bottom', 'skirt'], ['shoes', 'boots'], ['acc', 'bag'], ['head', 'hat'], ['makeup', 'red lipstick']]).pieces;
    const wear = slots => mixGone(look, slots.map(slot => ({ slot }))).map(piece => piece.text);
    assert.deepEqual(wear(['shoes']), ['boots']);
    assert.deepEqual(wear(['full']), ['shirt', 'skirt']);
    assert.deepEqual(wear(['acc', 'head', 'under', 'outer']), [], 'nothing else is taken off');
    assert.deepEqual(wear([]), []);
    const gown = outfit('gown', [['full', 'gown'], ['shoes', 'boots']]).pieces;
    assert.deepEqual(mixGone(gown, [{ slot: 'bottom' }]).map(piece => piece.text), ['gown']);
    const fresh = mixPieces(mixThings([outfit('other', [['shoes', 'sandals'], ['acc', 'ring']])]));
    assert.deepEqual(mixInto(look, new Set([look[2].id]), fresh).map(piece => piece.text), ['shirt', 'skirt', 'sandals', 'bag', 'hat', 'ring', 'red lipstick']);
    assert.deepEqual(mixInto(look, new Set(), fresh).map(piece => piece.text), ['shirt', 'skirt', 'boots', 'bag', 'hat', 'sandals', 'ring', 'red lipstick']);
    assert.deepEqual(mixInto([], new Set(), fresh).map(piece => piece.text), ['sandals', 'ring']);
});

test('The outfit has a name and a category of its own things', () => {
    const things = mixThings([outfit('a', [['shoes', 'boots'], ['top', 'shirt']], { type: 'work' }), outfit('b', [['acc', 'ring']], { type: 'home' })]);
    assert.equal(mixName(things), 'shirt + boots и ещё 1');
    assert.equal(mixName(things.slice(0, 1)), 'ring');
    assert.equal(mixType(things), 'work');
    assert.equal(mixType([]), 'other');
});

test('Random wardrobes: nothing is lost, nothing is doubled', () => {
    let seed = 7; const dice = n => (seed = seed * 48271 % 2147483647) % n, slots = Object.keys(CLOSET_SLOTS), some = () => Array.from({ length: dice(7) }, () => [slots[dice(slots.length)], 'thing ' + dice(30)]);
    for (let round = 0; round < 1500; round++) {
        const outfits = Array.from({ length: dice(6) }, (_, at) => outfit('o' + at, some())), things = mixThings(outfits), chosen = things.filter(() => dice(3) === 0), target = outfit('t', some()).pieces;
        assert.equal(new Set(keys(things)).size, things.length);
        for (const item of outfits) for (const piece of item.pieces) assert.equal(things.some(thing => thing.key === piece.text), !['makeup', 'nails', 'hair'].includes(piece.slot) || things.some(thing => thing.key === piece.text));
        const gone = new Set(mixGone(target, chosen).map(piece => piece.id)), fresh = mixPieces(chosen), result = mixInto(target, gone, fresh);
        assert.equal(result.length, target.length - gone.size + fresh.length);
        assert.equal(new Set(result.map(piece => piece.id)).size, result.length);
    }
});

test('The window is opened from the wardrobe, a collection and the editor', () => {
    assert.match(read('wardrobe-window.js'), /mix\.count\(person\(\)\) > 1 && \{ label: 'Из моих вещей'/);
    assert.match(read('wardrobe-show.js'), /kit\.mix\(\)\.create\(who, item\.id\)/);
    assert.match(read('wardrobe-window.js'), /mix\.open\(\{ person: whose, target: id/);
    assert.doesNotMatch(read('outfit-mix.js'), /fetch\(|generate|\.slice\(0, ?\d{2,}\)/, 'no requests, no cut words');
});

test('Two quick presses make one outfit, and what was marked last time is taken as it is now', () => {
    const code = readFileSync(new URL('../outfit-mix.js', import.meta.url), 'utf8');
    assert.match(code, /if \(!items\.length \|\| ended\) return;/); assert.ok(code.indexOf('after = done(') < code.indexOf('ended = true'), 'after an error the button works again');
    assert.match(code, /for \(const key of \[\.\.\.chosen\.keys\(\)\]\)/);
});
