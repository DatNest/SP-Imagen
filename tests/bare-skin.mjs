import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isBodyPart, isSkin } from '../nothing-on.js';
import { guessSlot, readStory, wearIn } from '../wardrobe-story.js';
import { ensureCloset, wornOutfit } from '../wardrobe-closet.js';
import { onlySkin, roughPieces } from '../wardrobe-import.js';
import { parseVisionOutfit } from '../wardrobe-vision.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('Open skin is not a garment', () => {
    for (const text of ['обнажённый татуированный торс', 'bare tattooed torso', 'shirtless', 'Topless', 'bare-chested', 'barefoot', 'naked muscular chest', 'tattooed torso bare',
        'торс обнажён', 'голый торс', 'голая спина', 'босиком', 'голый по пояс', 'по пояс обнажённый', 'без рубашки', 'no shirt', 'without shoes', 'exposed midriff', 'bare legs', '{bare chest}'])
        assert.ok(isSkin(text), text);
    for (const text of ['white shirt', 'тёмно-угольное банное полотенце на бёдрах', 'no-show socks', 'naked dress', 'открытое платье', 'backless dress', 'голубое платье с открытой спиной',
        'open-back top', 'nude lipstick', 'nude heels', 'body chain', 'bodysuit', 'arm warmers', 'leg warmers', 'golden arm cuff', 'кольцо', '',
        // Found in the review: a garment that only shows the skin is still a garment, and "голубой" is a colour.
        'dress with bare back', 'gown with bare shoulders', 'top with exposed midriff', 'jeans and bare feet', 'shorts showing bare legs', 'купальник с открытой грудью',
        'голубая пижама на всё тело', 'голубое тело', 'пиджак на голое тело', 'jacket over bare chest'])
        assert.ok(!isSkin(text), text);
    for (const text of ['torso', 'her bare back', 'спина', 'плечи']) assert.ok(isBodyPart(text), text);
    for (const text of ['shirt', 'dress with bare back', 'backpack', 'body chain']) assert.ok(!isBodyPart(text), text);
});

test('Open skin alone among the new clothes takes off only what it says', () => {
    const outfit = { id: 'o', name: 'Day', pieces: [{ id: 'a', slot: 'outer', text: 'denim jacket' }, { id: 'b', slot: 'top', text: 'white shirt' }, { id: 'c', slot: 'bottom', text: 'jeans' }, { id: 'd', slot: 'shoes', text: 'sneakers' }] };
    const after = row => { const told = readStory({ outfit, entry: { name: 'Quillan' }, names: ['Quillan'], chat: [{ name: 'Narrator', mes: 'x <!--[wear: Quillan | ' + row + ']-->', send_date: 1 }] }); return [...told.off.keys()].sort().join('') + '|' + told.extras.map(piece => piece.text).join(); };
    assert.equal(after('new | bare tattooed torso'), 'ab|', 'the jacket and the shirt, the jeans stay');
    assert.equal(after('new | обнажённый торс, босиком'), 'abd|');
    assert.equal(after('new | barefoot'), 'd|');
    assert.equal(after('new | без обуви'), 'd|');
    assert.equal(after('new | без рубашки'), 'b|');
    assert.equal(after('new | naked from the waist down'), 'c|');
    assert.equal(after('new | bare legs'), '|', 'a skirt shows them too');
    // The same said the other way round.
    assert.equal(after('torso | bare'), 'ab|');
    assert.equal(after('торс | обнажён'), 'ab|');
    assert.equal(after('back | scratched'), '|back', 'a note about the body is kept');
});

test('A description of only open skin hangs no outfit', () => {
    assert.ok(onlySkin('shirtless, barefoot'));
    assert.ok(onlySkin('обнажённый торс и босиком'));
    assert.ok(!onlySkin('shirtless, jeans'));
    assert.ok(!onlySkin(''));
    assert.deepEqual(roughPieces('shirtless, barefoot'), []);
    assert.match(read('index.js'), /if\(onlySkin\(text\)\)continue;\s+const pieces=roughPieces\(text\)/);
});

test('A towel hangs where it is worn', () => {
    assert.equal(guessSlot('тёмно-угольное банное полотенце на бёдрах'), 'bottom');
    assert.equal(guessSlot('white towel around his waist'), 'bottom');
    assert.equal(guessSlot('towel on her head'), 'head');
    assert.equal(guessSlot('towel wrapped around her body'), 'full');
    assert.equal(guessSlot('полотенце'), 'full');
});

test('A bare torso in the chat is no top, not a ring among the accessories', () => {
    const mira = { key: 'c1', name: 'Mira', active: true };
    const closet = ensureCloset({ closet: { outfits: [{ id: 'o', owner: 'c1', pieces: [{ id: 'a', slot: 'top', text: 'white shirt', label: 'белая рубашка' }, { id: 'b', slot: 'bottom', text: 'jeans', label: 'джинсы' }] }] } });
    const post = mes => ({ name: 'Mira', mes, send_date: '2026-01-01T00:00:01' });
    const row = '<!--[wear: Mira | new | обнажённый татуированный торс, тёмно-угольное банное полотенце на бёдрах]-->';
    assert.deepEqual(wearIn({ mes: row }).events[0].garments, ['тёмно-угольное банное полотенце на бёдрах']);
    const worn = wornOutfit(closet, { c1: { id: 'o', off: [] } }, mira, { chat: [post('Вышел из душа. ' + row)], follow: true });
    assert.deepEqual(worn.change.pieces.map(piece => piece.slot + ':' + piece.label), ['bottom:тёмно-угольное банное полотенце на бёдрах']);
    // Nothing is put on over the old clothes either.
    const on = wornOutfit(closet, { c1: { id: 'o', off: [] } }, mira, { chat: [post('<!--[wear: Mira | bare chest | on]-->')], follow: true });
    assert.equal(on.extras.length, 0);
});

test('Neither a photo nor a ready description makes a garment of open skin', () => {
    const seen = parseVisionOutfit(JSON.stringify({ name: 'x', items: [{ slot: 'top', en: 'bare tattooed torso', ru: 'голый торс' }, { slot: 'bottom', en: 'black jeans', ru: 'джинсы' }] }));
    assert.deepEqual(seen.pieces.map(piece => piece.text), ['black jeans']);
    assert.deepEqual(roughPieces('Bare tattooed torso.\nBlack jeans.').map(piece => piece.text), ['Black jeans']);
});

test('The picture of a card is changed by one button beside the mirror, not in «⋯»', () => {
    const code = read('vanity-window.js');
    assert.match(code, /function coverSwitch\(side, acts, look, all, hands\)/);
    assert.match(code, /const acts = drawActs\(side, person, look, lit, drawn, back\);\s+coverSwitch\(side, acts, look, all, hands\);/);
    assert.match(code, /if \(covers\.length < 2\) return;/);
    // One file under two names is shown once: a press always changes the picture.
    assert.match(code, /covers\.filter\(\(\[, , src\], index\) => covers\.findIndex\(other => other\[2\] === src\) === index\)/);
    assert.match(code, /covers\[\(Math\.max\(at, 0\) \+ 1\) % covers\.length\]/);
    assert.doesNotMatch(code, /\bhang\b/);
    const css = read('style.css');
    assert.match(css, /\.spv-side > \.spv-cover \{ grid-column:2;/);
    // The narrow block holds only the button: the phone rules of the table stay in their own block.
    assert.match(css, /@container spw \(max-width:360px\) \{\n  \/\*[^*]+\*\/\n  \.spi-wardrobe \.spv-cover \{ gap:8px; padding-inline-end:8px; \}\n  \.spv-cover-thumb \{[^}]+\}\n  \.spi-wardrobe \.spv-cover > svg \{ display:none; \}\n\}/);
    assert.match(css, /\.spv-shelf \{ grid-auto-columns:104px; \}\n\}\n@container spw \(max-width:360px\)/);
    assert.match(css, /prefers-reduced-motion:reduce\) \{\s+\.spi-wardrobe \.spv-cover, \.spi-wardrobe \.spv-cover > svg \{ transition:none; \}/);
});
