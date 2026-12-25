// Categories of outfits the player has made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultCloset, ensureCloset, isOwnType, knownType, looksPartial, normalizeOutfit, normalizeType, outfitTypes, repairOutfits, typeName } from '../wardrobe-closet.js';
import { describeClothes, parseVisionOutfit, visionMessages } from '../wardrobe-vision.js';
import { makeGuideSteps } from '../onboarding.js';

const goth = { id: 'kind_goth1', name: 'Готика', about: 'чёрные платья,\nкружево' }, elf = { id: 'kind_elf22', name: 'Фэнтези', about: '' };
const outfit = (id, type) => normalizeOutfit({ id, type, name: id, pieces: [{ id: id + 'p', slot: 'full', text: 'black lace dress', label: 'платье' }] });
const answer = type => JSON.stringify({ name: 'Ночь', type, complete: true, items: [{ slot: 'full', en: 'black lace dress', ru: 'платье' }] });

test('A category survives saving, a broken one is dropped and its outfits stay', () => {
    const state = { closet: JSON.parse(JSON.stringify({ ...defaultCloset(), types: [goth, goth, null, { id: 'casual', name: 'x' }, { id: 'kind_empty', name: '  ' }], outfits: [outfit('a', goth.id), outfit('b', 'kind_lost1'), outfit('c', 'formal')] })) };
    const closet = repairOutfits(ensureCloset(state));
    assert.deepEqual(closet.types.map(type => type.id), [goth.id, 'kind_empty']); assert.ok(closet.types[1].name);
    assert.deepEqual(closet.outfits.map(item => item.type), [goth.id, 'other', 'formal']);
    assert.deepEqual(ensureCloset({ closet: { outfits: [] } }).types, []); assert.equal(normalizeOutfit({ id: 'x', type: 'nonsense' }).type, 'other');
    assert.ok(isOwnType(goth.id)); for (const id of ['kind_', 'own_goth1', 'kind_<b>x', '', null]) assert.ok(!isOwnType(id)); assert.equal(normalizeType({ id: 'other' }), null);
});
test('Own categories stand after the usual ones, "Другое" is the last', () => {
    const closet = { types: [goth, elf] };
    assert.deepEqual(outfitTypes(closet).slice(-3).map(([, name]) => name), ['Готика', 'Фэнтези', 'Другое']);
    assert.equal(typeName(closet, goth.id), 'Готика'); assert.equal(typeName(closet, 'formal'), 'Нарядное'); assert.equal(typeName(closet, 'kind_gone1'), 'Другое');
    assert.equal(knownType(closet, goth.id), goth.id); assert.equal(knownType({ types: [] }, goth.id), 'other'); assert.equal(knownType(closet, 'shared'), 'other');
});
test('The model hears about them and its answer finds the category', () => {
    const text = types => visionMessages('data:x', '', 'MY OWN', true, false, types)[0].content[0].text;
    assert.match(text([goth, elf]), /costume, other, own1, own2\./); assert.match(text([goth, elf]), /own1 = Готика \(чёрные платья, кружево\); own2 = Фэнтези\./);
    assert.doesNotMatch(text([]), /own1|categories of their own/); assert.ok(!text([goth]).includes(goth.id), 'the inner id is of no use to the model');
    const read = type => parseVisionOutfit(answer(type), true, false, [goth, elf]).type;
    assert.deepEqual(['own2', 'OWN1', 'own1 = Готика', 'фэнтези', 'formal', 'own3', 'own0', 'own12', 'kind_goth1', ''].map(read), [elf.id, goth.id, goth.id, elf.id, 'formal', 'other', 'other', 'other', 'other', 'other']);
    assert.equal(parseVisionOutfit(answer('own1')).type, 'other');
});
test('A list changed during the request does not move the outfit to a wrong category', async () => {
    const types = [goth, elf], generate = async () => { types.shift(); return answer('own1'); };
    const seen = await describeClothes({ imageDataUrl: 'data:x', types, vision: { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'test', model: 'm' }, textApi: {}, context: {}, generate });
    assert.equal(seen.type, goth.id); assert.equal(knownType({ types }, seen.type), 'other');
});
test('A swimsuit in an own category is still a whole outfit', () => {
    const top = text => [{ id: '1', slot: 'top', text }];
    assert.equal(looksPartial(goth.id, top('red bikini top with ties')), false); assert.equal(looksPartial(goth.id, top('swim trunks')), false);
    assert.equal(looksPartial(goth.id, top('black lace blouse')), true); assert.equal(looksPartial('casual', top('black lace blouse')), true);
});
test('The guide and the window know about them', () => {
    const step = makeGuideSteps(true).find(item => item.selector?.includes('kind-add')), read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    assert.equal(step.view, 'wardrobe'); assert.ok(read('wardrobe-kinds.js').includes("key: 'kind-add'"));
    assert.match(read('wardrobe-window.js'), /types: closet\(\)\.types/); assert.match(read('prompt-wardrobe.js'), /typeName\(closet, outfit\.type\)/);
});

test('A photo stays in the category it was hung in, and make-up keeps the ids of the same things', () => {
    const source = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8'), add = source.slice(source.indexOf('async function addPhotos('), source.indexOf('function foreignRails('));
    // The category is remembered before the first photo is on its way.
    assert.ok(add.indexOf("const type = tab === 'outfits' ? filter") > 0 && add.indexOf("const type = tab === 'outfits' ? filter") < add.indexOf('for (const [index, file]'));
    assert.match(readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), /const same = kit\.keepIds\(look\.pieces, seen\.pieces\);\n +look\.pieces = /);
    assert.deepEqual(outfitTypes({ types: [null, 5, { id: 'kind_goth1', name: 'Готика' }] }).at(-2), ['kind_goth1', 'Готика']);
});
