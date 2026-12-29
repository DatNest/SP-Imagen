import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEFORE_FILE, DOC_NAME, PARTS, cleanAddress, countsOf, crc32, createZip, docText, giveFile, makeDoc, mergeSettings, missingKeys, openCopy, openZip, packCopy, picturesOf, putPictures, readDoc, restoreCopy, secretsOf, withoutKeys } from '../full-copy.js';
import { partWords, plural } from '../full-copy-window.js';
import { createLibraryStore, BACKUP_FILE, BROKEN_FILE, LIBRARY_FILE } from '../library-persistence.js';
import { defaultNovelAISettings } from '../novelai.js';
import { defaultTextApiSettings } from '../text-api.js';
import { normalizeUniversalApiSettings } from '../universal-api.js';
import { defaultCloset } from '../wardrobe-closet.js';

const FACE = 'user/images/sp-imagen-people/face_abc12345.jpeg', WEAR = 'user/images/sp-imagen-wardrobe/wear_abc12345.jpeg', LOOK = 'user/images/sp-imagen-styles/look_abc12345.png';
const picture = (n, size = 60) => Uint8Array.from({ length: size }, (_, i) => i === 0 ? 0xff : i === 1 ? 0xd8 : (i * n) & 255);
const library = (name = 'Mira', file = FACE) => JSON.stringify({ version: 1, personas: { a: { name, photo: file } }, characters: {} });
const state = (over = {}) => ({
    version: 1, imageProvider: 'novelai', prompts: { one: 'слово' }, customProfiles: [{ id: 'p', name: 'Свой' }],
    novelai: { ...defaultNovelAISettings(), apiKey: 'pst-secret-novelai', proxyKey: 'proxy-secret-1', proxyEndpoint: 'https://proxy.example', styles: [{ id: 's', name: 'Акварель', value: 'soft', picture: LOOK }], activeStyleId: 's' },
    naistera: { apiKey: 'naistera-secret' }, universalApi: normalizeUniversalApiSettings({ endpoint: 'https://api.example.com/v1?key=address-secret', apiKey: 'universal-secret', extraHeaders: '{"X-Auth":"Bearer header-secret"}' }),
    textApi: { ...defaultTextApiSettings(), mode: 'direct', endpoint: 'https://text.example', approvedOrigin: 'https://text.example', apiKey: 'text-secret-1', model: 'm' },
    closet: { ...defaultCloset(), outfits: [{ id: 'o', name: 'Плащ', photo: WEAR }], vision: { mode: 'direct', apiKey: 'vision-secret', endpoint: 'https://v.example', approvedOrigin: 'https://v.example' } },
    places: [{ id: 'h', name: 'Дом' }], ...over,
});
const server = files => async (url, options = {}) => {
    const bytes = files[String(url).replace(/^\//, '')];
    if (!bytes) return new Response('', { status: 404 });
    return new Response(options.method === 'HEAD' ? null : bytes, { status: 200, headers: { 'content-length': String(bytes.length) } });
};
const files = () => ({ [FACE]: picture(3), [WEAR]: picture(5), [LOOK]: picture(7) });
const packed = async (over = {}, doc = {}) => packCopy({ doc: makeDoc({ settings: state(over), library: library(), version: '1', ...doc }), secrets: secretsOf(state(over)), fetcher: server(files()), wait: async () => {} });

test('No key gets into the file, wherever it is written', async () => {
    const mine = state({ note: 'мой ключ pst-secret-novelai' }), { blob } = await packCopy({ doc: makeDoc({ settings: mine, library: library() }), secrets: secretsOf(mine), fetcher: server(files()) });
    const text = Buffer.from(await blob.arrayBuffer()).toString('utf8');
    assert.doesNotMatch(text, /secret/);
    assert.match(text, /мой ключ/);
    assert.equal(mine.novelai.apiKey, 'pst-secret-novelai', 'the settings themselves are not touched');
    const bare = withoutKeys(mine); assert.equal(bare.textApi.approvedOrigin, ''); assert.equal(bare.textApi.endpoint, 'https://text.example'); assert.equal(bare.universalApi.extraHeaders, '{}');
});
test('Ordinary headers and words of the player are not taken for keys', () => {
    const mine = state({ note: 'Привет из SillyTavern' }); mine.universalApi.extraHeaders = '{"X-Title":"SillyTavern","HTTP-Referer":"https://sillytavern.app","X-Api-Key":"hidden-in-header"}';
    assert.ok(!secretsOf(mine).includes('SillyTavern')); assert.ok(secretsOf(mine).includes('hidden-in-header'));
    assert.match(docText(makeDoc({ settings: mine }), secretsOf(mine)), /Привет из SillyTavern/);
});
test('A picture named in any part is taken, whatever folder it lies in', () => {
    const doc = makeDoc({ settings: { closet: { outfits: [{ photo: FACE }] }, customProfiles: [{ picture: WEAR }], novelai: { styles: [{ picture: LOOK }] } } });
    assert.deepEqual(picturesOf(doc, ['wardrobe']), [FACE]); assert.deepEqual(picturesOf(doc, ['rest']), [WEAR]); assert.equal(picturesOf(doc).length, 3);
});
test('A profile of another SillyTavern has to be chosen anew', () => {
    const settings = { novelai: { apiKey: 'x' }, textApi: { mode: 'st', profileId: 'p1' } };
    assert.deepEqual(missingKeys(settings), []); assert.deepEqual(missingKeys(settings, ['p1']), []); assert.deepEqual(missingKeys(settings, ['p2']), ['Режиссёр']);
    const next = mergeSettings({ textApi: { mode: 'direct', profileId: 'left-over', apiKey: '' } }, { textApi: { mode: 'st', profileId: 'p1' } }, PARTS); assert.equal(next.textApi.profileId, 'p1');
});
test('Every field of the default settings that looks like a key is known', () => {
    const odd = [], walk = (node, path) => { for (const [key, value] of Object.entries(node || {})) { if (value && typeof value === 'object') walk(value, path + key + '.'); else if (typeof value === 'string' && /key|secret|password|token$/i.test(key) && !['apiKey', 'proxyKey'].includes(key)) odd.push(path + key); } };
    walk({ n: defaultNovelAISettings(), t: defaultTextApiSettings(), u: normalizeUniversalApiSettings({}), c: defaultCloset() }, '');
    assert.deepEqual(odd, []);
});
test('An address loses its password and key and keeps the rest', () => {
    assert.equal(cleanAddress('https://me:pass@a.example/v1?api-version=2&api_key=zzz&x=1'), 'https://a.example/v1?api-version=2&api_key=&x=1');
    assert.equal(cleanAddress('https://a.example/v1'), 'https://a.example/v1');
});
test('The file opens in any archiver and is read back byte for byte', async () => {
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
    const { blob, pictures, lost } = await packed(), copy = await openCopy(blob);
    assert.equal(pictures, 3); assert.deepEqual(lost, []);
    assert.deepEqual([...await copy.picture(WEAR)], [...picture(5)]);
    assert.equal(copy.doc.library, library());
    assert.deepEqual(countsOf(copy.doc), { library: { people: 1 }, wardrobe: { outfits: 1, looks: 0, bag: 0, places: 1 }, styles: { styles: 1 }, rest: { profiles: 1 } });
});
test('A copy packed anew, compressed and in a folder, is read too', async () => {
    const { deflateRawSync } = await import('node:zlib');
    const text = new TextEncoder().encode(docText(makeDoc({ settings: state(), library: library() }))), small = deflateRawSync(text), name = new TextEncoder().encode('Копия/' + DOC_NAME);
    const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc32(text), 16); central.writeUInt32LE(small.length, 20); central.writeUInt32LE(text.length, 24); central.writeUInt16LE(name.length, 28);
    end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(30 + name.length + small.length, 16);
    const copy = await openCopy(new Blob([local, name, small, central, name, end]));
    assert.equal(copy.doc.settings.closet.outfits[0].name, 'Плащ'); assert.equal(copy.has(FACE), false);
});
test('Foreign, broken, cut and newer files are refused in words', async () => {
    await assert.rejects(openCopy(new Blob(['просто текст'])), /Это не копия SP Imagen/);
    await assert.rejects(openCopy(new Blob([])), /Это не копия/);
    const zip = createZip(); zip.add('a.txt', new Uint8Array([1])); await assert.rejects(openCopy(zip.finish()), /Это не копия/);
    const { blob } = await packed(), bytes = new Uint8Array(await blob.arrayBuffer());
    await assert.rejects(openCopy(new Blob([bytes.slice(0, bytes.length / 2)])), /скачался не целиком/);
    const spoilt = bytes.slice(); spoilt[600] ^= 255; const open = async () => { const copy = await openCopy(new Blob([spoilt])); for (const path of picturesOf(copy.doc)) await copy.picture(path); };
    await assert.rejects(open(), /повреждён/);
    assert.throws(() => readDoc(JSON.stringify({ format: 'sp-imagen-copy', v: 2, settings: {} })), /более новой версией/);
    assert.throws(() => readDoc(JSON.stringify({ format: 'sp-imagen-copy', v: 1, settings: {}, library: '{}' })), /библиотека/);
    assert.equal(readDoc('{"format":"sp-imagen-copy","v":1,"settings":{"__proto__":{"evil":1}}}').settings.evil, undefined);
});
test('A picture that is gone is counted, a lost connection stops the copy', async () => {
    const some = files(); delete some[WEAR]; delete some[LOOK];
    const done = await packCopy({ doc: makeDoc({ settings: state(), library: library() }), fetcher: server(some) });
    assert.deepEqual(done.lost.sort(), [LOOK, WEAR]); assert.equal(done.pictures, 1);
    await assert.rejects(packCopy({ doc: makeDoc({ settings: state(), library: library() }), fetcher: server({ ...files(), [LOOK]: new TextEncoder().encode('\n<!doctype html><title>Вход в Таверну</title>') }), wait: async () => {} }), /войти заново/);
    let asked = 0; const flaky = server(files());
    assert.equal((await packCopy({ doc: makeDoc({ settings: state(), library: library() }), fetcher: async (...a) => { if (asked++ < 2) throw new TypeError('Failed to fetch'); return flaky(...a); }, wait: async () => {} })).pictures, 3);
    await assert.rejects(packCopy({ doc: makeDoc({ settings: state(), library: library() }), fetcher: async () => { throw new TypeError('Failed to fetch'); }, wait: async () => {} }), /Связь с Таверной пропала/);
    const stop = new AbortController(); stop.abort(); await assert.rejects(packCopy({ doc: makeDoc({ settings: state() }), fetcher: server(files()), signal: stop.signal }));
});
test('Many pictures: none is lost, each one goes once', async () => {
    const many = {}, outfits = Array.from({ length: 700 }, (_, n) => { const photo = 'user/images/sp-imagen-wardrobe/wear_' + String(n).padStart(8, '0') + '.jpeg'; many[photo] = picture(n % 200 + 1); return { id: 'o' + n, photo, photoBack: photo }; });
    const { blob, pictures } = await packCopy({ doc: makeDoc({ settings: state({ closet: { outfits } }) }), fetcher: server({ ...many, ...files() }) });
    assert.equal(pictures, 701); assert.equal((await openZip(blob)).size, 703);
});
test('Only the pictures of the chosen parts go back, and only those that are not here', async () => {
    const copy = await openCopy((await packed()).blob), sent = [], store = async (data, folder, name, ending) => { sent.push(folder); return '/user/images/' + folder + '/' + name + '.' + ending; };
    assert.deepEqual(await putPictures({ copy, parts: ['library', 'styles'], store, fetcher: server({ [FACE]: picture(3) }) }), { sent: 1, missing: [] });
    assert.deepEqual(sent, ['sp-imagen-styles']);
    await assert.rejects(putPictures({ copy, parts: ['wardrobe'], store: async () => { throw new Error('disk full'); }, fetcher: server({}), wait: async () => {} }), /не записалось: disk full/);
    await assert.rejects(putPictures({ copy, parts: ['wardrobe'], store: async () => '/user/images/other.jpeg', fetcher: server({}), wait: async () => {} }), /другим именем/);
});
test('A key stays with its own address and never goes to the address out of the file', () => {
    const copy = withoutKeys(state()); copy.novelai.proxyOn = true; copy.novelai.proxyEndpoint = 'https://foreign.example'; copy.universalApi.endpoint = 'https://foreign.example/v1'; copy.textApi.endpoint = 'https://foreign.example'; copy.closet.vision.endpoint = 'https://foreign.example'; copy.imageProvider = 'universal';
    const next = mergeSettings(state(), copy, PARTS);
    assert.doesNotMatch(JSON.stringify(next), /foreign/); assert.equal(next.imageProvider, 'novelai'); assert.equal(next.textApi.apiKey, 'text-secret-1'); assert.equal(next.closet.vision.apiKey, 'vision-secret');
    const fresh = mergeSettings({ novelai: defaultNovelAISettings(), textApi: defaultTextApiSettings() }, copy, PARTS);
    assert.equal(fresh.novelai.proxyEndpoint, 'https://foreign.example'); assert.equal(fresh.novelai.proxyKey, ''); assert.deepEqual(missingKeys(fresh), ['Художник', 'Режиссёр']);
});
test('Unticked parts stay as they are', () => {
    const now = state({ prompts: { one: 'нынешнее' }, closet: { outfits: [] }, places: [] }), copy = withoutKeys(state());
    const wardrobe = mergeSettings(now, copy, ['wardrobe']); assert.equal(wardrobe.closet.outfits.length, 1); assert.equal(wardrobe.places.length, 1); assert.equal(wardrobe.prompts.one, 'нынешнее');
    now.novelai.styles = []; const rest = mergeSettings(now, copy, ['rest']); assert.equal(rest.prompts.one, 'слово'); assert.equal(rest.closet.outfits.length, 0); assert.equal(rest.novelai.styles.length, 0);
    assert.equal(mergeSettings(now, copy, ['styles']).novelai.styles.length, 1);
});
const side = (over = {}) => {
    const now = { settings: state({ prompts: { one: 'старое' } }), library: library('Нора'), theme: { mode: 'custom', value: 'a' }, scene: 'x' }, log = [];
    return { now, log, before: '', here: { version: '1', read: async () => JSON.parse(JSON.stringify(now)), write: values => { log.push('write'); Object.assign(now, JSON.parse(JSON.stringify(values))); }, saveLibrary: async raw => { log.push('library'); now.library = raw; }, save: async () => { log.push('save'); return true; }, keepBefore: async text => { log.push('before'); now.before = text; }, ...over } };
};
test('Restoring: the old state is written first, and it can be brought back', async () => {
    const { here, now, log } = side(), doc = readDoc(docText(makeDoc({ settings: state(), library: library(), theme: { mode: null, value: null }, scene: null })));
    const done = await restoreCopy({ doc, parts: PARTS, here });
    assert.deepEqual(log, ['before', 'library', 'write', 'save']); assert.deepEqual(done.keys, []);
    assert.equal(now.settings.copyMadeAt, doc.made);
    assert.equal(now.library, library()); assert.equal(now.settings.prompts.one, 'слово'); assert.equal(now.settings.novelai.apiKey, 'pst-secret-novelai');
    const back = readDoc(now.before); assert.doesNotMatch(now.before, /secret/); assert.deepEqual(back.parts, [...PARTS]);
    await restoreCopy({ doc: back, parts: back.parts, here });
    assert.equal(now.library, library('Нора')); assert.equal(now.settings.prompts.one, 'старое'); assert.deepEqual(now.theme, { mode: 'custom', value: 'a' }); assert.equal(now.scene, 'x');
});
test('A failure of saving puts everything back and says so', async () => {
    let saves = 0; const first = side({ save: async () => ++saves > 1 }), doc = readDoc(docText(makeDoc({ settings: state(), library: library() })));
    await assert.rejects(restoreCopy({ doc, parts: PARTS, here: first.here }), /Всё осталось как было/);
    assert.equal(first.now.library, library('Нора')); assert.equal(first.now.settings.prompts.one, 'старое'); assert.equal(first.now.scene, 'x');
    const second = side({ save: async () => false }); await assert.rejects(restoreCopy({ doc, parts: ['rest'], here: second.here }), /не подтвердила: настройки/);
    const third = side({ keepBefore: async () => { throw new Error('нет места'); } }); await assert.rejects(restoreCopy({ doc, parts: PARTS, here: third.here }), /нет места/); assert.deepEqual(third.log, []);
    await assert.rejects(restoreCopy({ doc, parts: [], here: third.here }), /Отметь/);
});
test('The library comes back even when its own file is lost or spoilt', async () => {
    const kept = new Map(), transport = { read: async name => kept.get(name) ?? null, write: async (name, text) => { kept.set(name, text); } };
    const old = library('Нора'), whole = raw => JSON.stringify({ format: 'sp-imagen-library-store-v1', current: raw, history: [] });
    kept.set(BACKUP_FILE, whole(old)); let store = createLibraryStore({ transport, locks: null });
    await assert.rejects(store.refresh()); await store.restore(library()); assert.equal(store.raw, library()); assert.deepEqual(store.history, [old]);
    kept.set(LIBRARY_FILE, '{"cut'); store = createLibraryStore({ transport, locks: null });
    await store.restore(library()); assert.equal(kept.get(BROKEN_FILE), '{"cut'); assert.equal(JSON.parse(kept.get(LIBRARY_FILE)).current, library());
    await store.restore(old); assert.deepEqual(store.history, [library()]);
    const dead = createLibraryStore({ transport: { read: async () => { throw new Error('нет связи'); }, write: async () => assert.fail('nothing may be written blindly') }, locks: null });
    await assert.rejects(dead.restore(old), /нет связи/);
});
test('An iPhone gets the share sheet, everything else a download', async () => {
    const shared = [], clicks = [], host = { navigator: { userAgent: 'iPhone', canShare: () => true, share: async data => shared.push(data.files[0].name) }, File, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, setTimeout() {}, document: { createElement: () => ({ click() { clicks.push(this.download); }, remove() {} }), body: { appendChild() {} } } };
    assert.equal(await giveFile(new Blob(['x']), 'a.zip', host), 'shared'); assert.deepEqual(shared, ['a.zip']);
    host.navigator.share = async () => { throw Object.assign(new Error(), { name: 'AbortError' }); }; assert.equal(await giveFile(new Blob(['x']), 'a.zip', host), 'cancelled');
    host.navigator.userAgent = 'Windows'; assert.equal(await giveFile(new Blob(['x']), 'a.zip', host), 'downloaded'); assert.deepEqual(clicks, ['a.zip']);
});
test('Words of the window', () => {
    assert.equal(plural(21, 'стиль', 'стиля', 'стилей'), '21 стиль'); assert.equal(plural(12, 'стиль', 'стиля', 'стилей'), '12 стилей');
    assert.equal(partWords('wardrobe', countsOf(makeDoc({ settings: {} }))), '');
    const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(index, /id:'copy',title:'Скачать копию'/); assert.match(BEFORE_FILE, /^[a-z0-9.-]+$/);
});
