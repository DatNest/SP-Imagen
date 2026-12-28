// "Переезд в SP", the second part: places, hairstyles, BB Comic Forge, pictures of styles, negatives and image packs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMover } from '../move-window.js';
import { joinNegative } from '../move-negatives.js';
import { readPackPicture, readPacks } from '../packs-import.js';
import { forgeOwner, importedNegatives, importedPeople, importedStyles } from '../people-import.js';
import { freeWords, importedPlaces, placeHere } from '../places-import.js';
import { forgeOutfits, importedOutfits, slayOutfits, tiesOf, wornTogether } from '../wardrobe-import.js';
import { normalizeLook } from '../wardrobe-closet.js';

const pic = name => 'user/images/refs/' + name + '.png', read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('Places of SLAY: slots, packs, groups and the library, every picture once', () => {
    const slay = {
        savedChars: [
            { id: 'a', kind: 'place', names: 'Аркада, arcade', desc: 'old words of the whole place', looks: [{ id: '1', label: 'зал', path: pic('hall'), desc: 'neon machines' }, { id: '2', label: '', path: pic('door') }] },
            { id: 'b', names: 'Mira', looks: [{ id: '3', path: pic('mira') }] },
        ],
        perCharacterRefs: { Mira: {
            locReferences: [{ name: 'arcade, игровой зал', imagePath: '/' + pic('hall') }, { name: 'Кухня', desc: 'white tiles | big window' }, { name: '', imagePath: pic('nameless') }, { name: 'Пусто' }, null],
            packs: [{ name: 'Зима', refs: { charRef: { imagePath: pic('winter') }, locReferences: [{ name: 'Каток', imagePath: pic('rink'), desc: 'ice' }] } }, { name: 'broken' }],
        } },
        slayGroupRefs: { g1: { locReferences: [{ name: 'Кухня', desc: 'white tiles | big window' }, { name: 'Чердак', imagePath: 'https://example.com/x.png' }] } },
    }, all = { slay_image_gen: slay }, before = JSON.stringify(all), places = importedPlaces(all);
    assert.deepEqual(places.map(place => [place.name, place.image, place.about, place.maybe]), [
        ['Аркада · зал', pic('hall'), 'neon machines', false], ['Аркада 2', pic('door'), 'old words of the whole place', false],
        ['Кухня', '', 'white tiles, big window', false], ['Каток', pic('rink'), 'ice', false],
    ]);
    assert.deepEqual(places[0].words, ['Аркада', 'arcade', 'игровой зал']);
    assert.equal(new Set(places.map(place => place.id)).size, places.length);
    assert.equal(JSON.stringify(all), before, 'nothing changes there');
    // A place is not a person, a face out of a pack is.
    const people = importedPeople(all);
    assert.deepEqual(people.map(person => [person.name, person.looks.map(look => [look.label, look.image])]), [['Mira', [['', pic('mira')], ['Зима', pic('winter')]]]]);
});

test('A record of a book is offered as a person and as a place, and both know the same mark', () => {
    const all = { silly_wardrobe: {}, inline_image_gen: { lorebooks: [{ name: 'City', refs: [{ name: 'Старая башня, tower', description: 'a grey tower', imagePath: pic('tower') }] }], additionalReferences: [{ name: 'Bo', description: 'tall man' }] } };
    const places = importedPlaces(all), people = importedPeople(all), tail = id => id.split(':').at(-1);
    assert.deepEqual(places.map(place => [place.name, place.maybe, place.source]), [['Старая башня', true, 'SillyWardrobe'], ['Bo', true, 'SillyWardrobe']]);
    assert.equal(tail(places[0].id), tail(people[0].looks[0].id)); assert.equal(tail(places[1].id), tail(people[1].looks[0].id));
});

test('A word that brings another place already is not given twice', () => {
    const here = [{ id: 'p1', name: 'Таверна', words: ['таверна', 'Очаг'] }, { id: 'p2', name: 'Причал', words: [], from: 'place:slay:x' }];
    assert.deepEqual(freeWords({ words: ['Таверна', 'трактир', 'причал'] }, here), ['трактир']);
    assert.equal(placeHere({ id: 'place:slay:x', name: 'Пирс' }, here), 'moved'); assert.equal(placeHere({ id: 'y', name: 'ТАВЕРНА ' }, here), 'named'); assert.equal(placeHere({ id: 'y', name: 'Лес' }, here), '');
});

test('Damaged records of every kind give nothing and do not break', () => {
    for (const broken of [undefined, null, 'x', [], {}, { slay_image_gen: 1 }, { slay_image_gen: { savedChars: [null, 5, { kind: 'place' }, { kind: 'place', names: {}, looks: 'x' }], perCharacterRefs: { A: { locReferences: {}, packs: [null, { refs: [] }] } }, slayCustomStyles: [{ name: 'x', cover: 5 }] } },
        { 'BB-Comic-Forge': [] }, { 'BB-Comic-Forge': { wardrobeItems: [null, 1, {}], references: 'x', referenceProfiles: { 'v2:{': [null], 'v2:null': null }, savedStyles: [null, {}], tagStyles: {}, illustrationPresets: [null] } }, { inline_image_gen: { novelLibrary: [null, { kind: 'description' }, { kind: 'negative' }], negativePrompts: [null, { value: 5 }] } }]) {
        assert.deepEqual(importedPlaces(broken), []); assert.deepEqual(importedPeople(broken), []); assert.deepEqual(importedNegatives(broken), []); assert.deepEqual(importedStyles(broken), []); assert.deepEqual(importedOutfits(broken), []);
    }
});

test('BB Comic Forge: clothes, hair, people and styles', () => {
    const forge = {
        wardrobeItems: [
            { id: 'w1', name: 'Coat', path: '/' + pic('coat'), category: 'full', target: 'char', createdAt: 5 }, { id: 'w2', name: 'Bun', description: 'low bun', category: 'hair', target: 'char', createdAt: 9 },
            { id: 'w3', name: 'Boots', imagePath: pic('boots'), category: 'shoes', target: 'user' }, { id: 'w4', name: 'Hat', description: 'straw hat', category: 'accessories', target: 'npc' }, { id: 'w5', name: 'Nothing' },
        ],
        references: [{ id: 'char', name: '', description: 'green eyes' }, { id: 'npc1', name: 'Bo, Bob', path: pic('bo') }], activeReferenceProfileKey: 'v2:["character","Mira.png","chat 1"]',
        referenceProfiles: { 'v2:["character","Mira.png","chat 1"]': [{ id: 'char', description: 'green eyes' }, { id: 'user', path: pic('alex') }], 'v2:["group","7","c"]': [{ id: 'char', description: 'nobody knows whose' }] },
        savedStyles: [{ id: 's', label: 'Ink', prompt: 'bold ink' }], tagStyles: [{ id: 't', label: 'Manga', tags: 'monochrome, screentones' }],
        illustrationPresets: [{ id: 'i', label: 'Night', styleTags: 'night, neon', negativePrompt: 'daylight' }], negativePrompt: 'my own bans',
    }, all = { 'BB-Comic-Forge': forge }, rails = forgeOutfits(forge, { persona: 'Alex' });
    assert.deepEqual(rails.map(rail => [rail.key, rail.owner, rail.items.map(item => [item.name, Boolean(item.hair), item.single, item.image])]), [
        ['forge:bot', '', [['Coat', false, false, pic('coat')], ['Bun', true, false, '']]], ['forge:user', 'Alex', [['Boots', false, true, pic('boots')]]], ['forge:npc', '', [['Hat', false, true, '']]],
    ]);
    assert.deepEqual(importedOutfits(all)[0].items.map(item => item.from), ['forge:w1', 'forge:w2']);
    const people = importedPeople(all, { characters: { 'Mira.png': 'Mira' }, persona: 'Alex' });
    assert.deepEqual(people.map(person => [person.name, person.role, person.aliases, person.looks.length]), [['Mira', 'character', [], 1], ['Alex', 'persona', [], 1], ['Bo', 'character', ['Bob'], 1]]);
    assert.deepEqual(importedStyles(all).map(style => [style.name, style.value, style.negative, style.piece]), [['Ink', 'bold ink', '', ''], ['Manga', 'monochrome, screentones', '', ''], ['Night', 'night, neon', 'daylight', 'Пресет иллюстрации']]);
    assert.deepEqual(importedNegatives(all).map(item => [item.name, item.value, item.tied]), [['Негатив комиксов', 'my own bans', ''], ['Night', 'daylight', 'Night']]);
    assert.equal(forgeOwner('character:Mira.png:Mira', { 'Mira.png': 'Mira' }), 'Mira'); assert.equal(forgeOwner('toString', { 'Mira.png': 'Mira' }), '');
});

test('A hairstyle goes to the table with its words, and a garment of one owner to the rail of that owner', () => {
    const rails = slayOutfits({ items: [
        { id: 1, name: 'Dress', description: 'red dress', category: 'full', forWho: 'bot', owners: ['Mira'] }, { id: 2, name: 'Bob', description: 'short bob', category: 'hair', forWho: 'bot', owners: ['Mira'] },
        { id: 3, name: 'Cape', description: 'cape', forWho: 'bot', owners: ['Mira', 'Bo'] }, { id: 4, name: 'Slip', description: 'silk slip', category: 'underwear', forWho: 'all' },
    ] });
    assert.deepEqual(rails.map(rail => [rail.key, rail.owner, rail.items.map(item => [item.name, Boolean(item.hair), item.single])]), [['slay:bot', '', [['Cape', false, false]]], ['slay:all', '', [['Slip', false, true]]], ['slay:bot:Mira', 'Mira', [['Dress', false, false], ['Bob', true, false]]]]);
    const look = normalizeLook({ id: 'm1', kind: 'hair', name: 'Bob', from: 'slay:2', pieces: [{ slot: 'hair', text: 'short bob, blunt fringe', label: 'Bob' }] });
    assert.deepEqual([look.kind, look.from, look.pieces.length, look.pieces[0].slot], ['hair', 'slay:2', 1, 'hair']);
});

test('A hairstyle worn together with an outfit there goes with it here, and nothing the player chose is touched', () => {
    const all = {
        slay_wardrobe: { activeOutfits: {
            Mira: { mode: 'full', bot: { full: 1, top: 7, hair: 2, shoes: 5 }, user: { full: null, top: 3, bottom: 4, hair: 6 }, userMode: 'parts' },
            '__group:12::Nora': { mode: 'full', bot: { full: 1, hair: 8 } }, Old: { bot: 'id', user: null }, Broken: 5, Bare: { bot: { hair: 2 } },
        } },
        'BB-Comic-Forge': { wardrobeAssignments: { char: { mode: 'parts', full: 'a', top: 'b', hair: 'h' }, npc1: null } },
    }, worn = wornTogether(all);
    assert.deepEqual(worn, [{ hair: 'slay:2', clothes: ['slay:1'], who: 'Mira' }, { hair: 'slay:6', clothes: ['slay:3', 'slay:4'], who: '' }, { hair: 'slay:8', clothes: ['slay:1'], who: 'Nora' }, { hair: 'forge:h', clothes: ['forge:b'], who: '' }]);
    for (const broken of [undefined, null, [], { slay_wardrobe: { activeOutfits: 'x' } }, { slay_wardrobe: 1, 'BB-Comic-Forge': { wardrobeAssignments: [null, { mode: 'full', full: {}, hair: [] }] } }]) assert.deepEqual(wornTogether(broken), []);
    const looks = [{ id: 'l2', kind: 'hair', from: 'slay:2', owner: '' }, { id: 'l8', kind: 'hair', from: 'slay:8', owner: '' }, { id: 'l6', kind: 'hair', from: 'slay:6', owner: 'user' }];
    const ties = (outfits, fresh = ['o', 'l2', 'l8', 'l6']) => tiesOf({ outfits, looks }, worn, new Set(fresh)).map(({ outfit, look }) => [outfit.id, look.id]);
    assert.deepEqual(ties([{ id: 'o', from: 'slay:1', owner: 'nora', ownerName: 'Nora' }]), [['o', 'l8']], 'the hairstyle of whoever wears it');
    assert.deepEqual(ties([{ id: 'o', from: 'slay:1', owner: '' }]), [['o', 'l2']]);
    assert.deepEqual(ties([{ id: 'o', from: 'slay:9', also: ['slay:4'], owner: 'user' }]), [['o', 'l6']], 'a thing inside a gathered outfit');
    assert.deepEqual(ties([{ id: 'o', from: 'slay:3', owner: 'mira' }]), [], 'the hairstyle of somebody else');
    assert.deepEqual(ties([{ id: 'o', from: 'slay:1', owner: '', paint: { hair: 'mine' } }]), [], 'the choice of the player stays');
    assert.deepEqual(ties([{ id: 'o', from: 'slay:1', owner: '' }], []), [], 'both were here before');
    assert.deepEqual(ties([{ id: 'o', from: 'slay:1', owner: '' }], ['l2']), [['o', 'l2']], 'only the hairstyle is new');
});

test('A lorebook of thousands of records does not hold the menu', () => {
    const refs = Array.from({ length: 5000 }, (_, i) => ({ name: 'Запись ' + i % 2500, description: 'описание ' + i })), started = performance.now();
    const places = importedPlaces({ inline_image_gen: { lorebooks: [{ refs }] } });
    assert.equal(places.length, 5000);
    assert.equal(places[2500].name, 'Запись 0 2', 'the second one of the same name gets a number');
    // By every pair it took half a minute; a second leaves room for a busy machine.
    assert.ok(performance.now() - started < 1500, 'took ' + Math.round(performance.now() - started) + ' ms');
});

test('Saved appearances and pictures of styles come too, links to other sites do not', () => {
    const all = { inline_image_gen: { charRef: {}, novelLibrary: [
        { id: 'd', kind: 'description', name: 'Mira', text: 'grey eyes, tall', hair: 'long ash hair' }, { id: 's', kind: 'style', name: 'Oil', text: 'oil painting', image: '/user/images/iig_styles/a.webp' },
    ] }, slay_image_gen: { slayCustomStyles: [{ id: 'c', name: 'Ink', desc: 'ink', cover: 'https://example.com/a.png' }, { id: 'e', name: 'Wash', desc: 'wash', cover: 'data:image/png;base64,AAAA' }] } };
    assert.deepEqual(importedPeople(all).map(person => [person.name, person.maybe, person.looks[0].text]), [['Mira', false, 'grey eyes, tall, long ash hair']]);
    assert.deepEqual(importedStyles(all).map(style => [style.name, style.image]), [['Oil', 'user/images/iig_styles/a.webp'], ['Ink', ''], ['Wash', 'data:image/png;base64,AAAA']]);
});

test('Negatives: what a style brings along is marked, stock ones are not offered', () => {
    const all = { silly_wardrobe: {}, inline_image_gen: {
        styles: [{ id: '1', name: 'Oil', value: 'oil painting' }], negativePrompts: [{ id: 'n', name: 'Oil', value: 'flat colors' }, { id: 'm', name: 'Руки', value: 'Avoid: extra fingers' }, { id: 'k', name: 'Ещё раз', value: 'extra fingers' }],
        novelaiNegativePresets: [{ id: 'p', name: '', value: 'blurry' }], novelaiNegativePrompt: 'blurry',
    } };
    assert.deepEqual(importedNegatives(all).map(item => [item.name, item.value, item.tied]), [['Oil', 'flat colors', 'Oil'], ['Руки', 'extra fingers', ''], ['Негатив NovelAI', 'blurry', '']]);
    assert.equal(read('people-import.js').includes('@@'), false);
    const long = 'tag, '.repeat(20000) + 'last'; assert.equal(importedNegatives({ slay_image_gen: { novelNegative: long } })[0].value, long, 'nothing is cut off');
});

test('A negative replaces the former one or follows it without repeats', () => {
    assert.equal(joinNegative('bad hands, text', 'blurry', false), 'blurry');
    assert.equal(joinNegative('bad hands, text, ', 'Bad_Hands, blurry', true), 'bad hands, text, blurry');
    assert.equal(joinNegative('', 'blurry', true), 'blurry'); assert.equal(joinNegative('blurry', 'Blurry', true), 'blurry');
    assert.equal(joinNegative('text', '1.2::bad hands, text::, blurry', true), 'text, 1.2::bad hands, text::, blurry', 'a weight stays whole');
});

/** As much of IndexedDB as the reader needs. */
function fakeDb({ name = 'iig-packs-aceenvw', packs = [], assets = [], stores = ['packs', 'assets'], fail = '', list = true } = {}) {
    const later = (request, result) => { queueMicrotask(() => { request.result = result; request.onsuccess?.(); }); return request; }, seen = { created: 0, closed: 0, modes: [] };
    const base = {
        objectStoreNames: { contains: store => stores.includes(store) }, close: () => { seen.closed++; },
        transaction: (names, mode) => { seen.modes.push(mode); return { objectStore: store => ({
            getAll: () => later({}, packs), get: id => later({}, assets.find(item => item.id === id)),
            openCursor: () => { const request = {}, step = n => later(request, store === 'assets' && n < assets.length ? { value: assets[n], continue: () => step(n + 1) } : null); return step(0); },
        }) }; },
    };
    return { seen, ...(list ? { databases: async () => name ? [{ name: 'other' }, { name }] : [{ name: 'other' }] } : {}), open: asked => {
        const request = { transaction: { abort: () => { queueMicrotask(() => request.onerror?.({ preventDefault() {} })); } } };
        queueMicrotask(() => { if (fail) { request.error = Error(fail); request.onerror({}); } else if (asked !== name) { seen.created++; request.onupgradeneeded(); } else { request.result = base; request.onsuccess(); } });
        return request;
    } };
}
test('Image packs are read out of the browser and never written to', async () => {
    const blob = new Blob(['x'], { type: 'image/webp' }), assets = [{ id: 'a1', packId: 'p1', name: 'mira.webp', addedAt: 1, thumb: blob, blob }, { id: 'a2', packId: 'p1', name: 'Кухня', addedAt: 2, blob }, { id: 'a3', packId: 'lost', name: 'x', blob }];
    const db = fakeDb({ packs: [{ id: 'p1', name: 'Лето', createdAt: 1 }, { id: 'empty', name: 'Пустой' }], assets });
    const packs = await readPacks(db);
    assert.deepEqual(packs.map(pack => [pack.name, pack.items.map(item => [item.name, item.from, Boolean(item.thumb)])]), [['Лето', [['Кухня', 'notso-pack:a2', false], ['mira', 'notso-pack:a1', true]]]]);
    assert.equal(await readPackPicture('a2', db), blob); await assert.rejects(readPackPicture('gone', db), /уже нет/);
    assert.deepEqual([...new Set(db.seen.modes)], ['readonly']); assert.equal(db.seen.closed, 3);
    assert.deepEqual(await readPacks(fakeDb({ name: '' })), []); assert.deepEqual(await readPacks(null), []); assert.deepEqual(await readPacks(fakeDb({ stores: ['packs'] })), []);
    // A browser that cannot list its databases: nothing is there, and nothing is left behind.
    const old = fakeDb({ name: '', list: false }); assert.deepEqual(await readPacks(old), []); assert.equal(old.seen.created, 1);
    await assert.rejects(readPacks(fakeDb({ fail: 'broken' })), /broken/);
});

test('The menu counts hairstyles and places too, and the old cross silences them', () => {
    const slay = { savedChars: [{ kind: 'place', names: 'Кухня', looks: [{ path: pic('k') }] }] }, realNow = Date.now;
    const offer = (moveIn, here = [], left = { clothes: 0, hair: 2 }) => {
        const state = { moveIn }, mover = createMover({ getState: () => state, saveState() {}, getContext: () => ({ extensionSettings: { slay_image_gen: slay } }), wardrobe: { left: () => left, settle() {} }, library: { peek: () => null }, photos: {}, styles: { list: () => [], compose: item => item }, places: { list: () => here } });
        Date.now = () => realNow() + 1e6; try { return mover.offer(); } finally { Date.now = realNow; }
    };
    assert.deepEqual(offer({}), { text: '2 причёски, 1 место', part: 'outfits' });
    assert.deepEqual(offer({}, [], { clothes: 0, hair: 0 }), { text: '1 место', part: 'places' });
    assert.equal(offer({}, [{ name: 'кухня' }], { clothes: 0, hair: 0 }), null);
    assert.equal(offer({ people: [], styles: [], seen: [], settled: { people: true, styles: true } }, [], { clothes: 0, hair: 0 }), null);
});

test('Nothing of this deletes or asks a model by itself', () => {
    for (const name of ['move-places.js', 'move-negatives.js', 'packs-import.js', 'places-import.js']) { const text = read(name); assert.doesNotMatch(text, /describe\(|\.delete\((?:id|asset)[^)]*\)\s*;\s*\/\/ db|readwrite|deleteDatabase|\(\?<[=!]/, name); assert.doesNotMatch(text, /\.put\(|\.clear\(\);\s*\/\/ db/, name); }
    assert.match(read('README.md'), /BB Comic Forge/);
});
