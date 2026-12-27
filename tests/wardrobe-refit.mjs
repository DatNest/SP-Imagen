import test from 'node:test';
import assert from 'node:assert/strict';
import { REFIT_PORTION, applyRefit, parseRefit, planRefit, refitMessages, refittable } from '../wardrobe-refit.js';
import { wishWords, wishedOutfits } from '../wardrobe-wishes.js';

const piece = (id, slot, text, label, more = {}) => ({ id, slot, text, label, ...more });
const outfit = (id, pieces, owner = 'vera') => ({ id, name: 'Образ ' + id, owner, ownerName: '', pieces });
const walk = () => outfit('walk', [piece('a', 'top', 'white shirt', 'рубашка'), piece('b', 'makeup', 'red lipstick', 'помада'), piece('c', 'shoes', 'black boots', 'ботинки'), piece('d', 'acc', 'black gloves', 'перчатки', { back: 'black gloves with a strap' })]);
const say = outfits => 'Конечно! ' + JSON.stringify({ outfits });

test('Things are taken off, reworded and added, the rest stays word for word', () => {
    const all = [walk()], [item] = parseRefit(say([{ n: 1, remove: [2], change: [{ i: 3, en: 'black gloves cut for paws', ru: 'перчатки для лап' }], add: [{ slot: 'acc', en: 'round glasses, thin frame', ru: 'круглые очки' }] }]), all);
    assert.deepEqual([item.gone, item.changed, item.added], [['ботинки'], [['перчатки', 'перчатки для лап', 'black gloves cut for paws']], ['круглые очки']]);
    assert.deepEqual(item.pieces.map(one => [one.id.length > 1 ? 'new' : one.id, one.text]), [['a', 'white shirt'], ['b', 'red lipstick'], ['d', 'black gloves cut for paws'], ['new', 'round glasses with thin frame']]);
    assert.equal(all[0].pieces.length, 4);
});
test('Nothing to change is an answer, nonsense is an error and touches nothing', () => {
    assert.deepEqual(parseRefit(say([]), [walk()]), []);
    assert.deepEqual(parseRefit(say([{ n: 9, remove: [1] }, { n: 1, remove: [77], add: [{ slot: 'shoes', en: 'no shoes' }, { slot: 'top', en: 'White shirt' }, { en: '' }] }, null]), [walk()]), []);
    assert.throws(() => parseRefit('Не могу помочь', [walk()]), /Образы не тронуты/);
});
test('An outfit nothing would be left of is not touched', () => {
    const closet = { outfits: [outfit('boots', [piece('x', 'shoes', 'red boots', 'сапоги')])] }, plan = parseRefit(say([{ n: 1, remove: [1] }]), closet.outfits);
    assert.equal(plan[0].empty, true); assert.deepEqual(applyRefit(closet, plan), { done: 0, kept: [], undo: [] }); assert.equal(closet.outfits[0].pieces.length, 1);
});
test('What was edited or deleted meanwhile is left alone', () => {
    const closet = { outfits: [walk(), { ...walk(), id: 'two', name: 'Два' }, { ...walk(), id: 'three' }] }, plan = parseRefit(say([1, 2, 3].map(n => ({ n, remove: [2] }))), closet.outfits);
    closet.outfits[1].pieces[0].text = 'blue shirt'; closet.outfits.pop();
    const { done, kept, undo } = applyRefit(closet, plan);
    assert.deepEqual([done, kept, closet.outfits.map(one => one.pieces.length)], [1, ['Два'], [3, 4]]);
    // The way back, once and only for what is still as it was left.
    assert.equal(applyRefit(closet, undo).done, 1); assert.deepEqual(closet.outfits[0], walk()); assert.deepEqual(applyRefit(closet, undo).kept, ['Образ walk']);
});
test('A long wardrobe goes in portions, all of it and with the wish in each', async () => {
    const outfits = Array.from({ length: REFIT_PORTION * 2 + 1 }, (_, i) => ({ ...walk(), id: 'o' + i })), asked = [], textApi = { mode: 'st', profileId: 'p' };
    const { plan, problem } = await planRefit({ outfits: [...outfits, outfit('paint', [piece('m', 'makeup', 'red lipstick', 'помада')])], wishes: 'обувь не писать', textApi, generate: async (_, messages) => { asked.push(messages[0].content); return say(messages[0].content.match(/^\d+\. "/gm).map((_, i) => ({ n: i + 1, remove: [2] }))); } });
    assert.equal(asked.length, 3); assert.ok(asked.every(text => text.includes('обувь не писать') && !text.includes('lipstick')));
    assert.deepEqual(plan.map(item => item.id), outfits.map(one => one.id)); assert.ok(plan.every(item => item.gone[0] === 'ботинки')); assert.equal(problem, '');
    await assert.rejects(planRefit({ outfits, wishes: 'x', textApi: { mode: 'st' } }), /текстовая модель/);
    const stop = new AbortController(); await assert.rejects(planRefit({ outfits, wishes: 'x', textApi, signal: stop.signal, generate: async () => { stop.abort(); return say([]); } }), /Остановлено/);
});
test('The clothes of the hero: all versions, those under the name, never the common or the foreign ones', () => {
    const vera = { card: 'vera', key: 'vera@old', name: 'Вера', aliases: [], inLibrary: true, version: 'old', versions: [{ id: 'main' }, { id: 'old' }] };
    const closet = { outfits: ['vera', 'vera@old', 'name:вера', 'nora', ''].map(owner => outfit(owner || 'common', [piece('a', 'top', 'shirt', 'рубашка')], owner)) };
    assert.deepEqual(wishedOutfits(closet, vera, [vera]).map(one => one.id), ['vera', 'vera@old', 'name:вера']);
    assert.deepEqual(wishedOutfits(closet, null).map(one => one.id), ['common']);
    assert.equal(refittable([outfit('e', [])]).length, 0);
    assert.match(refitMessages(closet.outfits, wishWords({ wishes: { all: '', people: { vera: 'лапы' } } }, 'vera'))[0].content, /For this character: лапы/);
});
test('What was answered before a failure or a stop is kept', async () => {
    const outfits = Array.from({ length: REFIT_PORTION * 3 }, (_, i) => ({ ...walk(), id: 'o' + i })), textApi = { mode: 'st', profileId: 'p' }, stop = new AbortController();
    const run = (bad, signal) => { let n = 0; return planRefit({ outfits, wishes: 'x', textApi, signal, generate: async () => ++n === 3 ? bad() : say([{ n: 1, remove: [2] }]) }); };
    for (const [bad, words, signal] of [[() => { throw new Error('HTTP 503'); }, /503/], [() => 'Простите', /списком изменений/], [() => { stop.abort(); throw new Error('AbortError'); }, /Остановлено/, stop.signal]]) {
        const got = await run(bad, signal); assert.deepEqual([got.plan.length, got.read, got.all], [2, REFIT_PORTION * 2, REFIT_PORTION * 3]); assert.match(got.problem, words);
    }
    // Nobody waits for it any more: the next request is not even sent.
    const left = new AbortController(); let sent = 0;
    await planRefit({ outfits, wishes: 'x', textApi, signal: left.signal, step: at => at && left.abort(), generate: async () => { sent++; return say([{ n: 1, remove: [2] }]); } });
    assert.equal(sent, 1);
});
test('Answers of a careless model', () => {
    const all = () => [walk(), { ...walk(), id: 'two' }], ids = raw => parseRefit(raw, all()).map(item => [item.id, item.gone.length, item.added.length]);
    assert.deepEqual(ids(say([{ n: 1, remove: [2] }, { n: '1', add: { slot: 'acc', en: 'round_glasses' } }])), [['walk', 1, 1]]);
    assert.deepEqual(ids('```json\n[{"n":1,"remove":2},{"n":2,"remove":["2"]}]\n```'), [['walk', 1, 0], ['two', 1, 0]]);
    assert.deepEqual(ids('{"n":2,"remove":[2]}'), [['two', 1, 0]]);
    assert.throws(() => ids('{"outfits":[{"n":1,"remove":[2]},{"n":2,"rem'), /списком изменений/); // cut in the middle: not a half of it
    assert.equal(parseRefit(say([{ n: 1, add: [{ en: 'round_glasses' }] }]), all())[0].pieces.at(-1).text, 'round glasses');
    assert.deepEqual(parseRefit(say([{ n: 1, change: [{ i: 1, en: 'white shirt', ru: 'сорочка' }] }]), all())[0].changed, [['рубашка', 'сорочка', 'white shirt']]);
});
test('The back of a thing is shown to the model and may be changed too', () => {
    assert.match(refitMessages([walk()], 'x')[0].content, /3\) \[acc\] black gloves = перчатки\n +from behind: black gloves with a strap/);
    const back = change => parseRefit(say([{ n: 1, change: [change] }]), [walk()])[0]?.pieces.find(one => one.id === 'd').back;
    assert.equal(back({ i: 3, back: 'black gloves with paw pads' }), 'black gloves with paw pads');
    assert.equal(back({ i: 3, en: 'black gloves cut for paws' }), 'black gloves with a strap');
    assert.equal(back({ i: 3, en: 'red mittens' }), undefined);
});
test('An outfit a photo is being read for is left to the photo', () => {
    const closet = { outfits: [walk()] }, plan = parseRefit(say([{ n: 1, remove: [2] }]), closet.outfits);
    assert.deepEqual([applyRefit(closet, plan, id => id === 'walk').kept, closet.outfits[0].pieces.length], [['Образ walk'], 4]);
    assert.doesNotMatch(wishWords({ wishes: { all: 'x', people: {} } }, '', [], true), /photo/);
});
