import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneCut, coverIdea, ideaMessages, keepPast, pastScenes, sceneOf, repeatCover, turnCover } from '../wardrobe-collections.js';
import { ensureCloset, normalizeCollection, normalizeOutfit } from '../wardrobe-closet.js';
import { joinItems } from '../wardrobe-import.js';
import { NEW_PICTURE, REPEATED, clock, stepNow } from '../drawing-steps.js';
import { generateUniversalImage } from '../universal-api.js';

const gown = normalizeOutfit({ id: 'g', name: 'Gown', pieces: [{ id: '1', slot: 'full', text: 'red gown', label: 'red gown' }] });
const said = extra => ideaMessages({ name: 'Winter', outfits: [gown], outfit: gown, ...extra })[0].content;

test('A new cover is sketched several times and is unlike the covers drawn before', () => {
    const text = said({ past: ['iron bell above, one arm raised'], number: 4 });
    assert.match(text, /First sketch 6 covers/); assert.match(text, /finish sketch number 4 and only it/);
    assert.match(text, /COVERS THAT ALREADY EXIST[^\n]*\n- iron bell above, one arm raised\nNone of the sketches/);
    assert.doesNotMatch(text, /client names in the wish/); assert.match(said({ past: ['x y'], wish: 'a bell' }), /Only what the client names in the wish stays/);
    assert.doesNotMatch(said({}), /ALREADY EXIST/);
    // The technical half does not order a frame, things and animals for every cover.
    assert.doesNotMatch(text, /objects and animals; light|what the model interacts with; the place/); assert.match(text, /option and not a checklist/);
    const numbers = new Set(Array.from({ length: 300 }, () => said({}).match(/sketch number (\d+)/)[1]));
    assert.deepEqual([...numbers].sort(), ['1', '2', '3', '4', '5', '6']);
});

test('Scenes of all collections are remembered, the newest are kept', () => {
    assert.deepEqual(keepPast(['a', 'b'], 'a'), ['b', 'a']); assert.deepEqual(keepPast(undefined, ' '), []);
    // Nothing is cut: not the number of the scenes, not their length, not the words of the player.
    const long = n => ('scene ' + n + ' ' + 'wet pier in soft light, '.repeat(300) + 'end ' + n).trim(), many = Array.from({ length: 40 }, (_, n) => long(n));
    const kept = many.reduce(keepPast, []); assert.deepEqual(kept, many);
    const given = pastScenes([...many.map((idea, n) => ({ id: 'x' + n, createdAt: n, idea: 'other ' + idea })), { id: 'mine', createdAt: 99, past: kept, idea: '' }], 'mine');
    assert.equal(given.length, 80);
    const dress = { name: long('name'), pieces: [{ text: long('dress') }] };
    const sent = ideaMessages({ name: long('title'), wish: long('wish'), backdrop: long('backdrop'), outfits: Array.from({ length: 70 }, () => dress), outfit: dress, past: given, number: 1 })[0].content;
    for (const text of [...given, long('title'), long('wish'), long('backdrop'), long('dress')]) assert.ok(sent.includes(text));
    assert.equal(sent.split(long('dress')).length - 1, 71, 'every outfit of the collection is told');
    const all = [{ id: 'one', createdAt: 1, idea: 'arch', past: [] }, { id: 'two', createdAt: 2, idea: '', past: ['old', 'chandelier'] }, { id: 'own', createdAt: 3, idea: 'bell', past: ['arch', 'rope'] }];
    assert.deepEqual(pastScenes(all, 'own'), ['arch', 'chandelier', 'rope', 'bell']);
    assert.deepEqual(pastScenes([{ id: 'own' }], 'own'), []);
    // Collections of the earlier version: a cover with a scene counts as drawn, a scene without a cover does not.
    const cover = 'user/images/sp-imagen-wardrobe/wear_abcdef1.jpeg';
    assert.equal(normalizeCollection({ id: 'c', idea: 'bell', cover }).ideaDrawn, true);
    assert.equal(normalizeCollection({ id: 'c', idea: 'bell' }).ideaDrawn, false);
    assert.equal(normalizeCollection({ id: 'c', idea: 'bell', cover, ideaDrawn: false }).ideaDrawn, false);
    assert.deepEqual(normalizeCollection({ id: 'c', past: ['a', 5, null, ' b '] }).past, ['a', 'b']);
});

test('A cover is invented at its own temperature, an answer without a scene costs no picture', async () => {
    const textApi = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm', temperature: 0.2 };
    const whole = '{"sketches":["a","b"],"scene":"from behind, walking on a \\"frozen\\" lake"}';
    assert.deepEqual([whole, whole.slice(0, -1), whole.slice(0, -2), whole.slice(0, -20), '```json\n' + whole + '\n```', 'from behind, walking on a frozen lake'].map(sceneCut), [false, false, true, true, false, false]);
    const heats = [], ask = (heat, answer = '{"sketches":["a","b"],"scene":"from behind, walking on a frozen lake"}') => coverIdea({ name: 'W', outfits: [gown], outfit: gown, textApi, heat, generate: async settings => { heats.push([settings.temperature, settings.stTemperature]); return answer; } });
    assert.equal(await ask(1), 'from behind, walking on a frozen lake'); await ask(null); await ask(0);
    assert.deepEqual(heats, [[1, 1], [0.2, null], [0, 0]]);
    assert.equal(sceneCut('{"sketches":["a"],"scene":"from behind, walking on a lake}'), false, 'a forgotten quote is not a cut answer');
    await assert.rejects(ask(1, whole.slice(0, -20)), /оборвался на середине сцены/);
    assert.equal(sceneOf('{"sketches":["bell tower, low angle","market'), '');
    await assert.rejects(ask(1, '{"sketches":["bell tower, low angle, arm raised","market'), /Картинка не рисовалась/);
    const heat = value => ensureCloset({ closet: { options: { coverHeat: value } } }).options.coverHeat;
    assert.deepEqual([heat(undefined), heat(null), heat(0), heat(1.4), heat(9), heat('x')], [1, null, 0, 1.4, 1, 1]);
});

test('Things worn together become one outfit and nothing of them is lost', () => {
    const items = [
        { from: 'slay:1', name: 'Пальто', type: 'other', image: '/a.png', text: 'long black wool coat', addedAt: 5 },
        { from: 'slay:2', name: 'Кобура', type: 'work', image: '', text: '', addedAt: 9 },
        { from: 'slay:3', name: 'Очки', type: 'home', image: '/c.png', text: 'long black wool coat', addedAt: 7 },
    ];
    const set = joinItems(items);
    assert.deepEqual([set.name, set.type, set.images, set.from, set.also, set.addedAt], ['Пальто + Кобура + Очки', 'work', ['/a.png', '/c.png'], 'slay:1', ['slay:2', 'slay:3'], 9]);
    assert.deepEqual(set.pieces.map(piece => piece.text), ['long black wool coat', 'Кобура']);
    assert.equal(joinItems(items, '  На  службе ').name, 'На службе');
    assert.deepEqual(joinItems(items.map(item => ({ ...item, text: '' }))).pieces, [], 'without any description the photos are described by the model');
    const outfit = normalizeOutfit({ id: 'o', from: 'slay:1', also: ['slay:2', 7, ''], sheet: 2 });
    assert.deepEqual([outfit.also, outfit.sheet], [['slay:2'], 2]);
    assert.deepEqual(Object.keys(normalizeOutfit({ id: 'o', also: 'x', sheet: 1 })).filter(key => ['also', 'sheet'].includes(key)), []);
});

test('The steps of a picture are told as they happen', async () => {
    assert.deepEqual(REPEATED.map(id => Object.values(stepNow(REPEATED, id)).join(', ')), ['Передаю промпт, шаг 1 из 4', 'Рисую картинку, шаг 2 из 4', 'Обрабатываю, шаг 3 из 4', 'Сохраняю, шаг 4 из 4']);
    assert.deepEqual(stepNow(NEW_PICTURE, 'prompt'), { text: 'Готовлю промпт', count: 'шаг 1 из 4' });
    assert.deepEqual([clock(0), clock(65400), clock(-5)], ['0:00', '1:05', '0:00']);
    const steps = [], real = globalThis.fetch;
    const settings = { endpoint: 'https://pictures.example/v1/images/generations', apiKey: 'k', model: 'm' };
    try {
        globalThis.fetch = async () => { steps.push('request'); return { ok: false, status: 500, clone() { return { json: async () => ({}) }; }, headers: new Headers() }; };
        await assert.rejects(generateUniversalImage({ settings, prompt: 'a lake', onStep: id => steps.push(id) }));
        assert.deepEqual(steps, ['draw', 'request'], 'a refusal is not called processing');
    } finally { globalThis.fetch = real; }
});

test('The wish of the client is stronger than the variety of the sketches, and it goes whole', () => {
    const wish = 'dark academia, a university in Boston, ' + 'tall windows, old books, golden dust, '.repeat(200) + 'the last word';
    const text = said({ wish, past: ['iron bell above'] });
    assert.ok(text.includes('WISH OF THE CLIENT: ' + wish), 'no word of the wish is lost');
    assert.match(text.slice(text.indexOf('COVERS THAT ALREADY EXIST')), /THE WISH OF THE CLIENT DECIDES[\s\S]+in ALL the sketches and in the finished "scene"/);
    assert.doesNotMatch(said({}), /THE WISH OF THE CLIENT DECIDES/);
});
test('An error of the service is shown whole', async () => {
    const long = 'reason '.repeat(120) + 'the end', textApi = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' };
    const { backdropIdea } = await import('../wardrobe-collections.js');
    await assert.rejects(backdropIdea({ name: 'Winter', outfits: [gown], textApi, generate: async () => { throw new Error(long); } }), error => error.message.includes('the end'));
});
test('Fields that grow keep the size of a phone field, and the backdrop keeps its own height', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
    const own = css.split('\n').filter(line => line.includes(':is(.spw-draw:not(.spw-wall),.spw-edit-photo) > .spw-field textarea'));
    assert.equal(own.length, 2);
    assert.ok(own.some(line => /font-size:16px/.test(line)), 'iPhone zooms the page into a smaller field');
});

test('A cover remembers its scene, its outfit and its person, and they move together with the picture', () => {
    const file = n => 'user/images/sp-imagen-wardrobe/wear_abcdef' + n + '.jpeg', shot = { idea: 'lake', outfit: 'o1', who: 'mira' };
    const item = normalizeCollection({ id: 'c', idea: 'lake', cover: file(1), ideaDrawn: true, shot });
    assert.deepEqual(item.shot, shot); assert.equal(item.shotBefore, null);
    // An own picture has no scene, and the next reading of the settings must not invent one for it.
    turnCover(item, file(2));
    const kept = normalizeCollection(JSON.parse(JSON.stringify(item)));
    assert.deepEqual([kept.cover, kept.before, kept.shot, kept.shotBefore], [file(2), file(1), null, shot]);
    turnCover(kept, file(3), { idea: 'roof', outfit: 'o2', who: '' });
    assert.deepEqual([kept.shot.idea, kept.shotBefore], ['roof', null]);
    // Covers of the earlier version: the scene is known, the rest is not.
    assert.deepEqual(normalizeCollection({ id: 'c', idea: 'bell', cover: file(1), ideaDrawn: true }).shot, { idea: 'bell', outfit: '', who: null });
    for (const raw of [{ idea: 'bell', cover: file(1), ideaDrawn: false }, { idea: 'bell' }, { cover: file(1) }, { idea: 'x', cover: file(1), shot: 'oops' }, { cover: file(1), shot: { idea: ' ' } }]) assert.equal(normalizeCollection({ id: 'c', ...raw }).shot, null, JSON.stringify(raw));
});

test('Only the picture: the same person and outfit, unless something was chosen by hand or is gone', () => {
    const mira = { key: 'mira', name: 'Mira', inLibrary: true }, noah = { key: 'noah', name: 'Noah', inLibrary: true }, guest = { key: 'guest', name: 'Guest', inLibrary: false };
    const outfit = (id, pieces = [{}]) => ({ id, name: id.toUpperCase(), pieces }), closets = { mira: [outfit('coat'), outfit('gown')], noah: [outfit('coat'), outfit('suit'), outfit('bare', [])], guest: [outfit('coat')] };
    const shot = { idea: 'lake', outfit: 'gown', who: 'mira' };
    const ask = (over = {}, cover = shot) => { const it = repeatCover(cover, { who: mira, onMannequin: false, outfitId: '', picked: false, roster: [mira, noah, guest], wearable: person => closets[person.key], ...over }); return [it.onMannequin ? 'dummy' : it.who.key, it.outfitId, it.note]; };
    // «Случайный» is chosen in the window: the outfit of the cover is not repeated.
    assert.deepEqual(ask(), ['mira', '', 'та же сцена, случайный образ. Нужен определённый — выбери его в «В каком образе»']);
    assert.deepEqual(ask({ outfitId: 'gown' }), ['mira', 'gown', 'та же сцена, образ «GOWN»']);
    // A common collection opened from another person still repeats the one on the cover, and says so.
    assert.deepEqual(ask({ who: noah, outfitId: 'gown' }), ['mira', 'gown', 'та же сцена, образ «GOWN», герой: Mira']);
    assert.deepEqual(ask({ who: noah, outfitId: 'coat' }).slice(0, 2), ['mira', 'coat']);
    assert.deepEqual(ask({ who: noah, outfitId: 'suit' }).slice(0, 2), ['noah', 'suit'], 'his own outfit is never lost silently');
    assert.deepEqual(ask({ who: noah, picked: true }).slice(0, 2), ['noah', '']);
    assert.deepEqual(ask({ picked: true, onMannequin: true }).slice(0, 2), ['dummy', '']);
    assert.deepEqual(ask({ outfitId: 'gown' }, { ...shot, who: '' }), ['dummy', 'gown', 'та же сцена, образ «GOWN», на манекене']);
    // The person has left the library: a mannequin or the open person instead of an error.
    const gone = ask({ who: guest, onMannequin: true }, { ...shot, outfit: 'coat', who: 'guest' }); assert.equal(gone[0], 'dummy'); assert.match(gone[2], /больше нет в библиотеке/);
    assert.equal(ask({ who: guest, onMannequin: true, roster: [guest] })[0], 'dummy');
    const other = ask({ who: noah, roster: [noah] }); assert.equal(other[0], 'noah'); assert.match(other[2], /герой: Noah.*больше нет/);
    assert.match(ask({ who: noah }, { idea: 'x', outfit: '', who: null })[2], /случайный образ/);
    assert.equal(ask({ who: noah, outfitId: 'bare' }, { idea: 'x', outfit: 'bare', who: null })[1], '');
});
