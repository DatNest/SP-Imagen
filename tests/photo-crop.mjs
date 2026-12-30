import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxBetween, cutLines, createCropper, footWords, gridBoxes, hitBox, inkMap, moveBox, resizeBox } from '../photo-crop.js';
import { ensureCloset } from '../wardrobe-closet.js';

const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, a + ' is not ' + b);
const inside = box => box.x >= -1e-9 && box.y >= -1e-9 && box.x + box.w <= 1 + 1e-9 && box.y + box.h <= 1 + 1e-9 && box.w >= 0 && box.h >= 0;
/** A pale sheet with coloured blobs at the given places, in pixels. */
function sheet(width, height, blobs, shade = 0) {
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4, on = blobs.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b), ground = 240 - shade * x / width;
        rgba.set(on ? [150 + (x * 7 + y * 5) % 60, 80, 90, 255] : [ground, ground, ground, 255], at);
    }
    return inkMap(rgba, width, height);
}

test('A frame is drawn in any direction and stays on the photo', () => {
    assert.deepEqual(boxBetween(.75, .5, .25, .25), { x: .25, y: .25, w: .5, h: .25 });
    assert.deepEqual(boxBetween(-3, .5, .5, 9), { x: 0, y: .5, w: .5, h: .5 });
    const box = { x: .5, y: .5, w: .25, h: .25 };
    assert.deepEqual(moveBox(box, 5, -5), { x: .75, y: 0, w: .25, h: .25 });
    for (let n = 0; n < 4000; n++) {
        const r = () => Math.random() * 4 - 2, start = boxBetween(Math.random(), Math.random(), Math.random(), Math.random()), side = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'][n % 8];
        assert.ok(inside(moveBox(start, r(), r())), JSON.stringify(start)); assert.ok(inside(resizeBox(start, side, r(), r())), side + JSON.stringify(start));
    }
});
test('A pulled side moves alone and does not pass the opposite one', () => {
    const box = { x: .25, y: .25, w: .5, h: .5 }, wide = resizeBox(box, 'e', .125, .3);
    assert.deepEqual(wide, { x: .25, y: .25, w: .625, h: .5 });
    const shut = resizeBox(box, 'w', 3, 0, { w: .1, h: .1 }); near(shut.w, .1); near(shut.x + shut.w, .75);
});
test('A small frame can still be moved with a finger, a chosen one is caught from outside', () => {
    const boxes = [{ x: .1, y: .1, w: .1, h: .1 }, { x: .5, y: .5, w: .4, h: .4 }];
    assert.deepEqual(hitBox(boxes, 0, 45, 45, 300, 300, 20), { at: 0, side: '' }); // the middle of 30 × 30 pixels
    assert.deepEqual(hitBox(boxes, 0, 20, 45, 300, 300, 20), { at: 0, side: 'w' });
    assert.deepEqual(hitBox(boxes, 1, 285, 285, 300, 300, 20), { at: 1, side: 'se' });
    assert.deepEqual(hitBox(boxes, -1, 200, 200, 300, 300, 20), { at: 1, side: '' });
    assert.equal(hitBox(boxes, -1, 100, 100, 300, 300, 20), null);
    // A frame that is not chosen yet is pulled by its side at once; between two neighbours the nearest side is taken.
    assert.deepEqual(hitBox(boxes, 0, 268, 200, 300, 300, 20), { at: 1, side: 'e' });
    const close = [{ x: 0, y: 0, w: .5, h: 1 }, { x: .52, y: 0, w: .48, h: 1 }];
    assert.deepEqual(hitBox(close, -1, 151, 150, 300, 300, 20), { at: 0, side: 'e' }); assert.deepEqual(hitBox(close, -1, 155, 150, 300, 300, 20), { at: 1, side: 'w' });
    assert.equal(hitBox(boxes, -1, 140, 200, 300, 300, 20), null); // beside a frame a new one may begin
});
test('The grid cuts between the clothes, not through them, even when they stand unevenly', () => {
    const blobs = [[8, 10, 90, 120], [100, 12, 170, 118], [186, 10, 290, 121], [12, 140, 80, 285], [96, 138, 196, 280], [214, 142, 288, 284]];
    for (const shade of [0, 60]) {
        const boxes = gridBoxes(sheet(300, 300, blobs, shade), 3, 2);
        assert.equal(boxes.length, 6);
        for (const [n, [l, t, r, b]] of blobs.entries()) {
            const box = boxes[n], L = box.x * 300, T = box.y * 300, R = L + box.w * 300, B = T + box.h * 300;
            assert.ok(L <= l && T <= t && R >= r && B >= b, 'whole ' + n + JSON.stringify([L, T, R, B]));
            assert.ok(l - L < 9 && t - T < 9 && R - r < 9 && B - b < 9, 'without the margins ' + n + JSON.stringify([L, T, R, B]));
        }
    }
});
test('A plain sleeve is not a gap, and a bag over the line stays whole', () => {
    // One even colour: there are no outlines inside. The bag of the first one hangs into the second column.
    const rgba = new Uint8ClampedArray(300 * 150 * 4).fill(250), blobs = [[20, 10, 100, 140], [118, 90, 162, 120], [172, 10, 280, 140]];
    for (const [l, t, r, b] of blobs) for (let y = t; y < b; y++) for (let x = l; x < r; x++) rgba.set([170, 80, 90, 255], (y * 300 + x) * 4);
    const [first, second] = gridBoxes(inkMap(rgba, 300, 150), 2, 1).map(box => [box.x * 300, (box.x + box.w) * 300]);
    assert.ok(first[0] <= 20 && first[1] >= 162 && first[1] < 172, String(first)); assert.ok(second[0] > 162 && second[0] <= 172 && second[1] >= 280, String(second));
});
test('An empty cell gives no frame, an empty photo is cut evenly', () => {
    assert.equal(gridBoxes(sheet(200, 200, [[10, 10, 80, 90], [120, 10, 190, 90], [10, 110, 80, 190]]), 2, 2).length, 3);
    const even = gridBoxes(sheet(200, 200, []), 2, 2); assert.equal(even.length, 4); near(even[1].x, .5, .02);
    for (const size of [1, 2, 5]) for (const box of gridBoxes(sheet(size, size, []), 4, 3)) assert.ok(inside(box) && box.w > 0 && box.h > 0, size + JSON.stringify(box));
    assert.deepEqual(cutLines(new Float64Array(10), 1), [0, 10]);
});
test('Without the window the files go on as they are', async () => {
    const shell = () => { throw new Error('no window is needed'); }, photo = { name: 'a.png', type: 'image/png' }, text = { name: 'a.txt', type: 'text/plain' };
    assert.deepEqual(await createCropper({ shell, enabled: () => false })([photo]), [photo]);
    assert.deepEqual(await createCropper({ shell })([text]), [text]); // the wardrobe says that it is not a picture
    assert.deepEqual(await createCropper({ shell })(null), []);
});
test('The switch is on at first and is kept when the settings are saved', () => {
    assert.equal(ensureCloset({}).options.cropPhotos, true);
    assert.equal(ensureCloset({ closet: { options: { cropPhotos: false } } }).options.cropPhotos, false);
    assert.match(readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8'), /closet\(\)\.options = \{[^}]*cropPhotos: crops\.checked/);
});
test('Every place that takes a picture from the computer offers the cutting', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    assert.match(read('wardrobe-window.js'), /void cropped\(\[\.\.\.input\.files\], multiple, done\)/);
    assert.match(read('places.js'), /await cropPhotos\(\[\.\.\.input\.files\], \{ multiple: true \}\)/);
    assert.match(read('library-runtime.js'), /await photos\.crop\(\[file\]\)/);
    assert.equal(read('style-pictures.js').match(/put\(\(\) => trimmed\(file\)\)/g).length, 3); // chosen, dropped, pasted
    assert.equal(read('index.js').match(/crop(?:Photos)?:cropPhotos|dropClosetImage,cropPhotos/g).length, 4);
});
test('Escape over the library closes the window above it, not the card below', () => {
    const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    assert.match(read('library-runtime.js'), /const onKey=e=>\{if\(overlay\.inert\|\|document\.querySelector\('[^']*\.spi-over-library:not\(\.spi-collapsed\)'\)\)return;/);
    for (const name of ['photo-crop.js', 'move-window.js']) assert.match(read(name), /classList\.add\('spi-over-library'\)/);
});

test('Several photos: one button answers for this photo, the other for all of them', () => {
    const words = (boxes, at, seen = boxes.map((_, n) => n <= at)) => footWords({ boxes, at, seen, multiple: true });
    assert.deepEqual(words([0, 0, 0], 0), { on: 'Это фото целиком, дальше', take: 'Все целиком: 3' });
    assert.equal(footWords({ boxes: [0, 0], at: 0, seen: [true, false], multiple: true, lost: true }).on, 'Дальше', 'a file that did not open is not promised whole');
    assert.deepEqual(words([1, 0, 0], 0), { on: 'Дальше', take: 'Остальные целиком' });
    assert.deepEqual(words([1, 0, 0], 1), { on: 'Это фото целиком, дальше', take: 'Остальные целиком' });
    assert.deepEqual(words([1, 0, 2], 2), { on: '', take: 'Готово: 4 картинки' }, 'the last one has nowhere to go');
    assert.deepEqual(words([0, 0, 0], 2), { on: '', take: 'Все целиком: 3' });
    assert.deepEqual(words([1, 0, 2], 0, [true, true, true]), { on: 'Дальше', take: 'Готово: 4 картинки' }, 'all were seen, the player came back');
});
test('One photo keeps its former single button', () => {
    assert.deepEqual(footWords({ boxes: [0], at: 0, seen: [true], multiple: true }), { on: '', take: 'Взять целиком' });
    assert.deepEqual(footWords({ boxes: [2], at: 0, seen: [true], multiple: true }), { on: '', take: 'Готово: 2 картинки' });
    assert.deepEqual(footWords({ boxes: [1], at: 0, seen: [true], multiple: false }), { on: '', take: 'Вырезать' });
});
