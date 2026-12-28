import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roughPieces, sillyImage, sillyOutfits } from '../wardrobe-import.js';
import { ensureCloset, looksPartial, normalizeOutfit, repairOutfits, wornText } from '../wardrobe-closet.js';
import { wardrobeCoverage } from '../wardrobe-state.js';
import { readStory } from '../wardrobe-story.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const image = 'A'.repeat(80);
const silly = () => ({
    outfitTypes: [{ id: 'casual', label: 'Повседневное' }, { id: 't1', label: 'Косплей' }, { id: 't2', label: 'Осенний сезон' }, { id: 't3', label: 'Для дома' }, null],
    wardrobes: {
        Mira: { bot: [{ id: 'm1', name: 'Office', type: 'work', imagePath: '/user/images/silly_wardrobe/sw_1.png', description: 'A black blazer. Grey trousers.', addedAt: 5 }, { id: 'm2', name: 'Без имени', type: 't1', base64: image, addedAt: 9 }, { id: 'm3', name: 'empty' }, null], user: [{ id: 'u1', name: 'Coat', type: 'outer', base64: image }] },
        Rita: { bot: [], user: [{ id: 'u2', name: 'Old', type: 't3', base64: image }, { id: 'u1', name: 'Coat again', base64: image }] },
        Broken: null,
    },
    personaMigrationByCharacter: { Mira: 'persona:alex.png' },
    personaWardrobes: { 'persona:alex.png': [{ id: 'u1', name: 'Coat', type: 'outer', base64: image }], 'persona:gone.png': [{ id: 'g1', type: 'sleep', name: 'Robe', description: 'халат' }], 'persona:name:Sam': 'damaged' },
    sharedBotWardrobe: [{ id: 's1', srcId: 'm1', name: 'Office', imagePath: 'user/images/silly_wardrobe/sw_1.png' }, { id: 's2', name: 'Cape', type: 't2', base64: image }],
});

test('Every rail of SillyWardrobe is read once and stays untouched', () => {
    const source = silly(), before = JSON.stringify(source), rails = sillyOutfits(source, { personas: { 'alex.png': 'Alex' }, persona: 'Alex' });
    assert.equal(JSON.stringify(source), before);
    assert.deepEqual(rails.map(rail => [rail.key, rail.owner, rail.role, rail.items.map(item => item.id)]), [
        ['bot:Mira', 'Mira', 'character', ['m2', 'm1']],
        ['persona:alex.png', 'Alex', 'persona', ['u1']],
        ['persona:gone.png', 'gone', 'persona', ['g1']],
        ['user:Rita', 'Alex', 'persona', ['u2']],
        ['shared:bot', '', '', ['s1', 's2']],
    ]);
    const all = Object.fromEntries(rails.flatMap(rail => rail.items).map(item => [item.id, item]));
    assert.deepEqual([all.m1.type, all.m2.type, all.u1.type, all.g1.type, all.u2.type, all.s2.type], ['work', 'costume', 'outer', 'home', 'home', 'other']);
    assert.equal(all.m2.name, '');
    assert.deepEqual([all.s1.twin, all.s2.twin], [true, false]);
    for (const damaged of [undefined, null, [], 'x', {}, { wardrobes: [], personaWardrobes: 5, sharedBotWardrobe: {} }]) assert.deepEqual(sillyOutfits(damaged), []);
});

test('Only pictures of this SillyTavern are taken', () => {
    assert.equal(sillyImage({ imagePath: '/user/images/silly_wardrobe/sw_1.png' }), 'user/images/silly_wardrobe/sw_1.png');
    assert.equal(sillyImage({ imagePath: 'data:image/webp;base64,AAAA' }), 'data:image/webp;base64,AAAA');
    assert.equal(sillyImage({ base64: image }), 'data:image/png;base64,' + image);
    for (const imagePath of ['https://example.com/a.png', '//example.com/a.png', '/user/images/../../secrets.json', 'user/images/%2e%2e/a.png', '/user/files/a.png', 'javascript:alert(1)', 7]) assert.equal(sillyImage({ imagePath }), '', String(imagePath));
});

test('A ready description dresses at once and keeps its words', () => {
    const text = 'A fitted black wool blazer with gold buttons, worn over a white silk blouse. Matching black trousers with a high waist; polished heels.\nThe look is elegant.';
    const pieces = roughPieces('<think>hm</think>' + text), moved = normalizeOutfit({ id: 'x', name: 'x', pieces, from: 'silly:m1', rough: true });
    assert.deepEqual(pieces.map(piece => [piece.slot, piece.text]), [['outer', 'fitted black wool blazer with gold buttons'], ['top', 'white silk blouse'], ['bottom', 'Matching black trousers with a high waist'], ['shoes', 'polished heels']]);
    assert.equal(new Set(moved.pieces.map(piece => piece.id)).size, 4);
    assert.deepEqual([moved.from, moved.rough], ['silly:m1', true]);
    assert.deepEqual(wardrobeCoverage(wornText(moved, moved.pieces)), { upper: 'covered', lower: 'covered' });
    const long = roughPieces(Array.from({ length: 60 }, (_, n) => 'detail number ' + n).join(', '));
    assert.ok(long.length > 1 && long.every(piece => piece.text.length <= 320));
    assert.match(long[1].text, /^detail/);
    assert.deepEqual(roughPieces('  '), []); assert.deepEqual(roughPieces(null), []);
    assert.equal('from' in normalizeOutfit({ id: 'y' }), false);
    const state = { closet: { outfits: [moved], moveHidden: true } };
    assert.equal(repairOutfits(ensureCloset(state)).outfits[0].rough, true, 'survives a reload');
    assert.equal(state.closet.moveHidden, true);
});

test('The jacket goes, the blouse stays', () => {
    const texts = text => roughPieces(text).map(piece => piece.text);
    assert.deepEqual(texts('The outfit consists of a red plaid mini skirt and a white cropped t-shirt, paired with black combat boots.'), ['red plaid mini skirt', 'white cropped t-shirt', 'black combat boots']);
    assert.deepEqual(texts('A denim jacket over a grey hoodie with blue jeans.'), ['denim jacket', 'grey hoodie', 'blue jeans']);
    assert.deepEqual(texts('Тёмный плащ с капюшоном и чёрные брюки.'), ['Тёмный плащ с капюшоном', 'чёрные брюки']);
    assert.deepEqual(texts('**Top:** white shirt\n**Bottom:** jeans\n- leather belt'), ['white shirt', 'jeans', 'leather belt']);
    assert.deepEqual(texts('Пальто: серое, длинное\nВерх: белая рубашка'), ['Пальто: серое, длинное', 'белая рубашка']);
    // Nothing is lost in a long sentence, and a strange text does not hang the page.
    assert.match(texts('very '.repeat(90) + 'long coat').join(' '), /long coat$/);
    const started = Date.now(); roughPieces('a, '.repeat(200000)); roughPieces('<think>'.repeat(50000)); assert.ok(Date.now() - started < 3000);
    // One garment stays one.
    for (const one of ['green dress with a fitted bodice and a flared skirt', 'black boots with chunky heels', 'long coat with a hood']) assert.deepEqual(texts('A ' + one + '.'), [one]);
    const outfit = normalizeOutfit({ id: 'x', pieces: roughPieces('A denim jacket over a grey hoodie with blue jeans.') });
    const story = readStory({ outfit, entry: { id: 'x', off: [] }, names: ['Mira'], chat: [{ mes: 'x <!--[wear: Mira | denim jacket | off]-->' }] });
    assert.deepEqual(outfit.pieces.filter(piece => !story.off.has(piece.id)).map(piece => piece.text), ['grey hoodie', 'blue jeans']);
    // A hat alone must not take the place of the whole outfit of the chat.
    assert.equal(looksPartial('other', roughPieces('A cream wool beanie with a pompom.')), true);
    assert.equal(looksPartial('casual', roughPieces('A denim jacket over a grey hoodie with blue jeans.')), false);
});

test('Outfits hung there after the move are news, those left there are not', () => {
    const view = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8'), start = view.indexOf('function foreignNews'), body = view.slice(start, view.indexOf('const movingText', start));
    const make = (closet, ids) => new Function('closet', 'foreignRails', 'movedAlready', body + ';return foreignNews;')(() => closet, () => [{ items: ids.map(from => ({ from, twin: from === 'twin' })) }], () => new Set(closet.outfits.map(item => item.from).filter(Boolean)));
    const old = { outfits: [{ from: 'a' }], moveHidden: true }, news = make(old, ['a', 'b', 'twin']);
    assert.equal(news().clothes, 1, 'hidden by the move of the earlier version'); old.moveHidden = true; assert.equal(news().clothes, 0, 'hidden by the cross');
    assert.equal(make({ outfits: [{}], moveHidden: true }, ['a'])().clothes, 0, 'crossed before any move');
    assert.equal(make({ outfits: [{ from: 'a' }], moveSeen: ['a', 'b', 'gone'] }, ['a', 'b', 'new', 'gone'])().clothes, 1);
});

test('Moving copies: nothing is spent or deleted without a click', () => {
    const view = read('wardrobe-window.js'), move = view.slice(view.indexOf('async function moveIn'), view.indexOf('async function replacePhoto'));
    assert.doesNotMatch(move, /describe\(|lookLater|sortByPhoto|dropImage/);
    assert.doesNotMatch(view, /extensionSettings\?*\.?\[SILLY_KEY\]\s*=/);
    assert.match(view, /'move-sort'/);
    assert.match(move, /partial: item\.single === true \|\| pieces\.length > 0 && looksPartial\(item\.type, pieces\)/);
    assert.equal(view.split('edited();').length - 1, 7, 'every edit of the list by hand');
    // A button redrawn on every step loses the click.
    assert.match(move, /view\?\.moved\(\)/); assert.doesNotMatch(move, /move\?\.render/);
    assert.doesNotMatch(read('wardrobe-import.js'), /\(\?<[=!]/, 'older Safari cannot read lookbehind');
});
