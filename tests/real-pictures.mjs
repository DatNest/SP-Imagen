import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ON_MANNEQUIN, fromBehind, lookPictures, normalizeLook, normalizeOutfit, outfitPicture, otherName, outfitPictures, pictureNames, wearerOf } from '../wardrobe-closet.js';

const file = id => '/user/images/sp-imagen-wardrobe/wear_' + id + '.jpg', read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const outfit = extra => normalizeOutfit({ id: 'o', pieces: [{ id: 'd', slot: 'dress', text: 'red dress' }], ...extra }), look = extra => normalizeLook({ id: 'l', kind: 'nails', name: 'A', pieces: [{ id: 'n', slot: 'nails', text: 'red nails' }], ...extra });

test('An outfit: any real picture goes before the words', () => {
    const a = { key: 'a' }, b = { key: 'b' };
    assert.equal(outfitPicture(outfit({}), a), '');
    assert.equal(outfitPicture(outfit({ tryOns: { [ON_MANNEQUIN]: file('abcdef1') } }), a), file('abcdef1')); assert.equal(outfitPicture(outfit({ photoBack: file('abcdef2') }), a), file('abcdef2'));
    // Drawn on somebody else, only while there is nothing nearer.
    const common = outfit({ tryOns: { [fromBehind('b')]: file('abcdef4'), b: file('abcdef3') } });
    assert.equal(outfitPicture(common, a), file('abcdef3')); assert.equal(outfitPictures(common, a).other, file('abcdef3')); assert.equal(outfitPictures(common, b).other, ''); assert.equal(outfitPicture(common, null), file('abcdef3'));
    assert.equal(outfitPicture(outfit({ photo: file('abcdef5'), tryOns: { b: file('abcdef3') } }), a), file('abcdef5')); assert.equal(wearerOf(common, file('abcdef4')), 'b'); assert.equal(wearerOf(common, file('abcdef9')), '');
});

test('A look of the table: the reference, the portrait, the picture on somebody else', () => {
    const a = { key: 'a' }; assert.equal(lookPictures(look({}), a, []).hung, ''); assert.equal(lookPictures(null, a, []).hung, '');
    assert.equal(lookPictures(look({ photo: file('abcdef1'), tryOns: { a: file('abcdef2') } }), a, []).hung, file('abcdef1')); assert.equal(lookPictures(look({ tryOns: { a: file('abcdef2') } }), a, []).hung, file('abcdef2'));
    const other = lookPictures(look({ tryOns: { b: file('abcdef3') } }), a, []); assert.equal(other.hung, file('abcdef3')); assert.equal(other.other, file('abcdef3')); assert.equal(other.portrait, '');
    assert.equal(lookPictures(look({ tryOns: { a: file('abcdef2'), b: file('abcdef3') } }), a, []).other, '');
});

test('A drawing is put only where a real picture has been asked for first', () => {
    const table = read('vanity-window.js'), bag = read('vanity-bag-view.js'), room = read('wardrobe-window.js');
    assert.equal(bag.match(/thingFigure\(/g).length, 1); assert.match(bag, /const drawn = mini\(piece, vars\), figure = \(\) => thingFigure\(piece\)/);
    // thingFace: without a picture and for a lost file; the samples of an empty shelf.
    assert.equal(table.match(/thingFigure\(/g).length, 3); assert.match(table, /if \(!src\) \{ box\.append\(thingFigure\(piece\)\)/);
    assert.match(room, /src \? el\('img', 'spw-real'\) : thingFigure\(item\)/);
});

test('Drawings stand on the glass of the theme and not on white', () => {
    const css = read('style.css'); assert.doesNotMatch(css, /#f6eef0|#d9cfd8|#fff7f8/); assert.match(css, /--spw-pane:/);
    for (const place of ['.spv-small { position', '.spv-tile > .spv-pic,', '.spv-bit > .spv-pic']) assert.match(css.slice(css.indexOf(place)).split('\n')[0], /var\(--spw-pane\)/, place);
});

test('The mirror never passes the back for the front', () => {
    const both = pictureNames({ 'tryon-back': 'b', 'mannequin-back': 'm', 'photo-back': 'p' }, 'A Very Long Name'), alone = pictureNames({}, 'A Very Long Name');
    assert.equal(both.tryon, 'Спереди'); assert.equal(both['tryon-back'], 'Сзади'); assert.equal(both.mannequin, 'Манекен спереди'); assert.equal(both.photo, 'Фото спереди');
    assert.equal(alone.tryon, 'A Very Long Name'); assert.equal(alone.mannequin, 'Манекен'); assert.equal(alone.photo, 'Фото'); assert.equal(alone.other, 'Другой герой');
    assert.deepEqual(Object.keys(both).filter(id => id !== 'other').sort(), Object.keys(outfitPictures(outfit({}), { key: 'a' })).filter(id => id !== 'other').sort());
    // Drawing the back does not turn the mirror.
    assert.match(read('wardrobe-window.js'), /if \(!back\) mirrorPhoto = id \+ '\|tryon';/);
});

test('A back drawn on somebody else is called a back', () => {
    const people = [{ key: 'b', name: 'Вера' }], back = { tryOns: { [fromBehind('b')]: file('abcdef4') } }, front = { tryOns: { b: file('abcdef3') } };
    assert.equal(otherName(back, file('abcdef4'), people), 'Сзади: Вера'); assert.equal(otherName(back, file('abcdef4'), people, 'Портрет'), 'Сзади: Вера');
    assert.equal(otherName(front, file('abcdef3'), people), 'Вера'); assert.equal(otherName(front, file('abcdef3'), people, 'Портрет'), 'Портрет: Вера');
    assert.equal(otherName(front, file('abcdef3'), []), 'Другой герой'); assert.equal(otherName(front, file('abcdef3'), undefined, 'Портрет'), 'Портрет: другой герой'); assert.equal(otherName(null, '', null), 'Другой герой');
});

test('A picture on another version of the same hero is signed by the hero and the version', () => {
    const versions = [{ id: 'main', label: 'Основная' }, { id: 'v2', label: 'Зима' }], hero = version => ({ key: version === 'main' ? 'b' : 'b@' + version, card: 'b', name: 'Вера', version, versions });
    assert.equal(otherName({ tryOns: { 'b@v2': file('abcdef3') } }, file('abcdef3'), [hero('main')]), 'Вера, Зима');
    assert.equal(otherName({ tryOns: { [fromBehind('b')]: file('abcdef4') } }, file('abcdef4'), [hero('v2')], 'Портрет'), 'Сзади: Вера, Основная');
    assert.equal(otherName({ tryOns: { 'b@v2': file('abcdef3') } }, file('abcdef3'), [hero('v2')]), 'Вера');
    assert.equal(otherName({ tryOns: { 'b@gone': file('abcdef3') } }, file('abcdef3'), [hero('main')]), 'Вера');
});
