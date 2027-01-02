import test from 'node:test';
import assert from 'node:assert/strict';
import { addPicture, createWall, isSolid, noteShape, tallPictures, wallPart, wallPicture } from '../place-wall.js';
import { dropPicture, placePictures, usePicture } from '../place-artist.js';
import { createPlaces, recognise, recogniseIn } from '../places.js';

const wide = { width: 1216, height: 832 }, high = { width: 768, height: 1344 };
const wait = ms => new Promise(done => setTimeout(done, ms));

test('a phone takes the high picture and a computer the wide one', () => {
    const place = { photo: '' };
    usePicture(place, 'a'); noteShape(place, 'a', wide);
    assert.equal(wallPicture(place, true), 'a', 'no high one yet: the wide one is better than nothing');
    addPicture(place, 'b'); noteShape(place, 'b', high);
    assert.equal(place.photo, 'a', 'the picture of the card and of the samples stays');
    assert.deepEqual(placePictures(place), ['a', 'b']);
    assert.equal(wallPicture(place, true), 'b'); assert.equal(wallPicture(place, false), 'a');
    usePicture(place, 'b');
    assert.equal(wallPicture(place, false), 'a', 'a high one in front does not spoil the computer');
});

test('of several pictures the chosen one wins, else the last that fits', () => {
    const place = { photo: 'a', photos: ['a', 'b', 'c', 'd'], talls: ['b', 'd'] };
    assert.equal(wallPicture(place, true), 'd');
    place.photo = 'b'; assert.equal(wallPicture(place, true), 'b'); assert.equal(wallPicture(place, false), 'c');
    assert.equal(wallPicture({ photo: '' }, true), ''); assert.equal(wallPicture(null, true), '');
});

test('a picture taken away is forgotten as a high one too', () => {
    const place = { photo: 'b', photos: ['a', 'b'], talls: ['b'] };
    assert.equal(dropPicture(place), 'b');
    assert.deepEqual(place, { photo: 'a' });
    const old = { photo: 'a', talls: ['gone'] }; assert.deepEqual(tallPictures(old), []);
    noteShape(old, 'a', wide); assert.equal('talls' in old, false);
});

test('the shown part stays within the picture', () => {
    assert.deepEqual([{}, { part: 0 }, { part: 140 }, { part: -3 }, { part: 'x' }, null].map(wallPart), [50, 0, 100, 0, 50, 50]);
});

/** The rules of the chat, with a wall that only remembers what it was given. */
function stage({ options = { wall: true }, chat = [], places, variables = {}, chatId = 'c', tall = false }) {
    globalThis.document ??= { addEventListener() {} }; globalThis.matchMedia ??= () => ({ matches: false });
    const calls = [], state = { places, placeOptions: options }, context = { chatId, chat, chatMetadata: { variables } };
    const all = createPlaces({ shell() {}, theme() {}, getState: () => state, saveState() {}, getContext: () => context, storeImage() {}, artist: () => ({}), wall: { tall: () => tall, show: next => { calls.push(next); }, shown: () => calls.at(-1)?.src || '' } });
    return { all, state, context, calls, now: async () => { all.wallpaper(); await wait(90); return calls.at(-1); } };
}
const post = (mes, more = {}) => ({ mes, name: 'Мира', ...more });
const tavern = { id: 't', name: 'Таверна', photo: 'tavern.jpg' }, pier = { id: 'p', name: 'Пристань', photo: 'pier.jpg' };

test('off by default, and off takes the picture away', async () => {
    const s = stage({ options: null, places: [tavern], chat: [post('Они в таверне.')] });
    assert.equal(await s.now(), null);
    s.state.placeOptions = { wall: true }; assert.deepEqual(await s.now(), { src: 'tavern.jpg', part: 50 }); assert.equal(s.all.onWall(), 'Таверна');
    s.state.placeOptions = { wall: true, on: false }; assert.equal(await s.now(), null, 'the places are off as a whole');
    s.state.placeOptions = { wall: false }; assert.equal(await s.now(), null); assert.equal(s.all.onWall(), '');
});

test('the wallpaper goes with the story and back with a deleted post', async () => {
    const s = stage({ places: [tavern, pier], chat: [post('Они в таверне.')] });
    assert.equal((await s.now()).src, 'tavern.jpg');
    s.context.chat.push(post('Ветер.\n<!--[place: Пристань]-->')); assert.equal((await s.now()).src, 'pier.jpg');
    s.context.chat.pop(); assert.equal((await s.now()).src, 'tavern.jpg');
    s.context.chatMetadata.variables.sp_imagen_place = 'none'; assert.equal(await s.now(), null);
    s.context.chatMetadata.variables.sp_imagen_place = 'p'; assert.equal((await s.now()).src, 'pier.jpg');
    s.context.chatId = ''; assert.equal(await s.now(), null, 'no chat is open');
});

test('the heroes stay in a place nobody has named for a while', async () => {
    const s = stage({ places: [tavern], chat: [post('Они в таверне.'), ...Array.from({ length: 12 }, () => post('Она молчит.'))] });
    assert.equal(s.all.now().place, null, 'the artist is told nothing, as before');
    assert.equal((await s.now()).src, 'tavern.jpg');
    s.context.chat.push(post('Тепло.\n<!--[place: new | Чердак | An attic]-->'));
    assert.equal(await s.now(), null, 'a place without a card does not show the former one');
});

test('a room without a picture takes that of its location', async () => {
    const uni = { id: 'u', name: 'Университет', photo: 'uni.jpg' }, hall = { id: 'h', name: 'Коридор', parent: 'u', photo: '' };
    const s = stage({ places: [uni, hall], chat: [post('Гул.\n<!--[place: Университет › Коридор]-->')] });
    assert.equal((await s.now()).src, 'uni.jpg');
    s.context.chat.push(post('Свет.\n<!--[place: new | Университет › Буфет | A canteen]-->')); assert.equal((await s.now()).src, 'uni.jpg');
    hall.photo = 'hall.jpg'; s.context.chat.pop(); assert.equal((await s.now()).src, 'hall.jpg');
    uni.photo = hall.photo = ''; assert.equal(await s.now(), null);
});

test('the phone gets its own picture and the chosen part', async () => {
    const place = { ...tavern, photos: ['tavern.jpg', 'high.jpg'], talls: ['high.jpg'], part: 20 };
    const s = stage({ tall: true, places: [place], chat: [post('Они в таверне.')] });
    assert.deepEqual(await s.now(), { src: 'high.jpg', part: 50 });
    delete place.talls; assert.deepEqual(await s.now(), { src: 'tavern.jpg', part: 20 });
});

/** A very small page: enough to see which pictures lie in the background. */
function page({ width = 390, height = 844, touch = true } = {}) {
    const listeners = {}, loads = [];
    const node = tag => { const el = { tag, children: [], style: {}, className: '', offsetWidth: 1, parent: null, setAttribute() {}, get childElementCount() { return el.children.length; }, get isConnected() { return el === host || Boolean(el.parent?.isConnected); },
        classList: { add: name => { el.className += ' ' + name; }, remove: name => { el.className = el.className.replace(' ' + name, ''); } },
        append(...more) { for (const one of more) { one.parent = el; el.children.push(one); } }, remove() { if (el.parent) el.parent.children = el.parent.children.filter(one => one !== el); el.parent = null; },
        decode: () => new Promise((done, fail) => loads.push({ src: el.src, done, fail })) }; return el; };
    const host = node('div'), view = { innerWidth: width, innerHeight: height, addEventListener: (name, run) => { listeners[name] = run; }, matchMedia: query => ({ matches: touch && query.includes('coarse') }) };
    const document = { defaultView: view, createElement: node, getElementById: id => id === 'bg1' ? host : null };
    const pictures = () => (host.children[0]?.children || []).map(one => one.src);
    const load = async (src, good = true) => { const at = loads.findIndex(one => one.src === src), [one] = loads.splice(at, 1); good ? one.done() : one.fail(new Error('404')); await wait(5); };
    return { document, view, host, pictures, load, resize: (w, h) => { view.innerWidth = w; view.innerHeight = h; listeners.resize(); } };
}

test('the former picture waits for the new one, and the last order wins', async () => {
    const p = page(), wall = createWall({ document: p.document });
    void wall.show({ src: 'a', part: 50 }); assert.equal(wall.shown(), ''); await p.load('a'); assert.deepEqual(p.pictures(), ['a']);
    void wall.show({ src: 'b', part: 50 }); void wall.show({ src: 'c', part: 30 }); await p.load('b'); assert.deepEqual(p.pictures(), ['a']);
    await p.load('c'); assert.equal(wall.shown(), 'c'); await wait(750); assert.deepEqual(p.pictures(), ['c']);
    assert.equal(p.host.children[0].children[0].style.objectPosition, '30% 50%');
    void wall.show({ src: 'c', part: 80 }); assert.equal(p.host.children[0].children[0].style.objectPosition, '80% 50%');
    void wall.show(null); await wait(750); assert.equal(p.host.children.length, 0, 'nothing of ours is left in the background');
});

test('a file that does not open gives the background back and is tried again', async () => {
    const p = page(), wall = createWall({ document: p.document }), warn = console.warn; console.warn = () => {};
    try {
        void wall.show({ src: 'a' }); await p.load('a', false); assert.equal(wall.shown(), ''); assert.deepEqual(p.pictures(), []);
        void wall.show({ src: 'a' }); await p.load('a'); assert.equal(wall.shown(), 'a');
    } finally { console.warn = warn; }
});

test('the keyboard of a phone changes nothing, a turned phone does', () => {
    const p = page(); let turns = 0; const wall = createWall({ document: p.document, onTurn: () => turns++ });
    assert.equal(wall.tall(), true); p.resize(390, 380); assert.deepEqual([wall.tall(), turns], [true, 0]);
    p.resize(390, 844); p.resize(844, 390); assert.deepEqual([wall.tall(), turns], [false, 1]);
    p.resize(390, 844); assert.deepEqual([wall.tall(), turns], [true, 2]);
    p.resize(844, 390); p.resize(390, 380); assert.equal(wall.tall(), false, 'turned with the keyboard open');
    p.resize(390, 844); assert.equal(wall.tall(), true, 'the keyboard is gone');
});

test('a solid colour of the chat hides any background', () => {
    for (const color of ['rgb(23, 23, 23)', 'rgba(23, 23, 23, 1)', 'rgb(23 23 23 / 99%)', '#171717', '#171717ff', '#123', 'color(srgb 0.1 0.1 0.1)']) assert.equal(isSolid(color), true, color);
    for (const color of ['rgba(23, 23, 23, 0.5)', 'rgba(0, 0, 0, 0)', 'transparent', '', 'rgb(23 23 23 / 40%)', '#17171780', '#1238', 'color(srgb 0.1 0.1 0.1 / 0.5)']) assert.equal(isSolid(color), false, color);
});

test('the part chosen for the wide picture does not move the high one', () => {
    const place = { photo: 'a', photos: ['a', 'b'], talls: ['b'], part: 10 };
    assert.equal(wallPart(place, 'a'), 10); assert.equal(wallPart(place, 'b'), 50);
});

test('remembered posts give the same answer, and an edited post or a new card is read again', () => {
    const pool = [{ ...tavern }, { ...pier }], posts = [post('Они в таверне.'), post('Шум.'), post('Вышли на пристань.'), post('Тихо.')];
    const plain = () => recognise(pool, posts.map(one => one.mes)), same = () => { const a = plain(), b = recogniseIn(pool, posts); assert.equal(b?.place, a?.place); assert.deepEqual(b?.words, a?.words); return b?.place.id; };
    assert.equal(same(), 'p'); assert.equal(same(), 'p');
    posts[2].mes = 'Никуда не пошли.'; assert.equal(same(), 't');
    posts[3].mes = 'Вот и чердак.'; assert.equal(same(), 't'); pool.push({ id: 'a', name: 'Чердак' }); assert.equal(same(), 'a');
    pool[2].name = 'Склад'; assert.equal(same(), 't'); pool.length = 0; assert.equal(recogniseIn(pool, posts), null);
});

test('huge old posts are read in slices, and the picture comes in the end', async () => {
    const pool = [{ ...tavern }], posts = [post('Они в таверне.'), ...Array.from({ length: 30 }, () => post('слово и ещё слово '.repeat(4000)))];
    assert.equal(recogniseIn(pool, posts, performance.now() - 1), undefined, 'no time at all: not known yet, which is not «nowhere»');
    const s = stage({ places: [tavern], chat: [posts[0], ...posts.slice(1)] }); s.all.wallpaper();
    for (let i = 0; i < 60 && !s.calls.length; i++) await wait(50);
    assert.equal(s.calls[0]?.src, 'tavern.jpg', 'the first thing shown is the right one');
});
