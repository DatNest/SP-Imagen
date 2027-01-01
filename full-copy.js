// A copy of the whole SP Imagen in one file: settings, styles, wardrobe with its photos, library. And the way back.
// The file is an ordinary ZIP: sp-imagen.json with the data and the pictures under their own paths. Keys never get into it.
import { validateRaw } from './library-persistence.js';
import { isAppleTouch } from './picture-save.js';

export const COPY_FORMAT = 'sp-imagen-copy', COPY_VERSION = 1, DOC_NAME = 'sp-imagen.json';
/** What was here before the last restoring. Without pictures: restoring never deletes them. */
export const BEFORE_FILE = 'sp-imagen-before-restore-v1.json';
/** The parts the player can choose when restoring, in the order of the window. */
export const PARTS = Object.freeze(['library', 'wardrobe', 'styles', 'rest']);
const PICTURE = /user\/images\/(sp-imagen-(?:people|wardrobe|styles))\/([a-z0-9_-]+)\.(png|webp|jpe?g)/gi;

const plain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) ? value : [];
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

/* ---------- keys and addresses ---------- */

const TEXT_LINK = ['mode', 'profileId', 'endpoint', 'approvedOrigin', 'apiKey', 'model'];
/** A key belongs to its address. These fields travel together or not at all. */
const textReady = block => block?.mode === 'st' ? ['profileId'] : ['apiKey'];
const LINKS = Object.freeze([
    { at: ['novelai'], ready: ['apiKey', 'proxyKey'], fields: ['enabled', 'endpoint', 'apiKey', 'proxyOn', 'proxyEndpoint', 'proxyKey', 'proxyRoute'] },
    { at: ['naistera'], ready: ['apiKey'], fields: ['endpoint', 'apiKey'] },
    { at: ['universalApi'], ready: ['apiKey'], fields: ['endpoint', 'apiKey', 'model', 'authHeader', 'authPrefix', 'extraHeaders', 'bodyTemplate', 'responsePath', 'imageUrlPath'] },
    { at: ['textApi'], ready: textReady, fields: TEXT_LINK },
    { at: ['closet', 'vision'], ready: textReady, fields: TEXT_LINK },
]);
const blockAt = (root, path) => path.reduce((node, key) => plain(node) ? node[key] : undefined, root);
const SECRET = new Set(['apiKey', 'proxyKey']);

/** An address may carry a key of its own: https://name:password@host or ?key=... */
export function cleanAddress(value) {
    const text = String(value || '');
    if (!/[?@]/.test(text)) return text;
    return text.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/?#]*@/i, '$1')
        .replace(/([?&])([^=&#]*(?:key|token|secret|sig|auth|pass)[^=&#]*)=[^&#]*/gi, '$1$2=');
}
function headerValues(text) {
    // "X-Title: SillyTavern" is no secret: taken for one, the word would vanish from every text of the copy.
    try { const found = JSON.parse(text); return plain(found) ? Object.entries(found).filter(([name, value]) => typeof value === 'string' && /auth|key|token|secret|cookie|pass/i.test(name)).map(([, value]) => value) : []; }
    catch { return String(text || '').trim() ? [String(text)] : []; }
}
/** Every secret of the settings, to make sure that none is left in the file by chance. */
export function secretsOf(settings) {
    const found = new Set();
    const walk = node => {
        if (!node || typeof node !== 'object') return;
        for (const [key, value] of Object.entries(node)) {
            if (typeof value !== 'string') walk(value);
            else if (SECRET.has(key)) found.add(value.trim());
            else if (key === 'extraHeaders') for (const one of headerValues(value)) { found.add(one.trim()); found.add(one.trim().replace(/^\S+\s+/, '')); }
        }
    };
    walk(settings);
    return [...found].filter(value => value.length >= 8);
}
export function withoutKeys(settings) {
    const walk = node => {
        if (!node || typeof node !== 'object') return;
        for (const [key, value] of Object.entries(node)) {
            if (typeof value !== 'string') walk(value);
            else if (SECRET.has(key) || key === 'approvedOrigin') node[key] = '';
            else if (key === 'extraHeaders') node[key] = '{}';
            else if (key === 'endpoint' || key === 'proxyEndpoint') node[key] = cleanAddress(value);
        }
    };
    const next = clone(settings);
    walk(next);
    return next;
}

/* ---------- the data ---------- */

export function makeDoc({ settings, library = '', theme = null, scene = null, version = '', now = new Date(), parts = null }) {
    return {
        format: COPY_FORMAT, v: COPY_VERSION, version, made: now.toISOString(),
        ...(parts ? { parts } : {}),
        settings: withoutKeys(settings), library: library || null, theme, scene,
    };
}
export function docText(doc, secrets = []) {
    let text = JSON.stringify(doc);
    // A key typed into a wrong field is a key all the same.
    for (const secret of secrets) text = text.split(JSON.stringify(secret).slice(1, -1)).join('');
    return text;
}
export function readDoc(text) {
    let doc;
    try { doc = JSON.parse(text, (key, value) => key === '__proto__' ? undefined : value); }
    catch { throw new Error('Файл копии повреждён: данные не читаются.'); }
    if (!plain(doc) || doc.format !== COPY_FORMAT || !plain(doc.settings)) throw new Error('Это не копия SP Imagen.');
    if (!(doc.v <= COPY_VERSION)) throw new Error('Копия сделана более новой версией SP Imagen. Сначала обнови расширение.');
    if (doc.library) {
        try { validateRaw(doc.library); } catch { throw new Error('Файл копии повреждён: библиотека персонажей не читается.'); }
    }
    return doc;
}
/** The texts of one part: from them it is seen what pictures it needs. */
function textOfPart(doc, part) {
    if (part === 'library') return doc.library || '';
    if (part === 'wardrobe') return JSON.stringify([doc.settings.closet, doc.settings.places, doc.settings.studio]) || '';
    if (part === 'styles') return JSON.stringify(doc.settings.novelai?.styles) || '';
    const { closet, places, studio, novelai, ...rest } = doc.settings;
    return JSON.stringify([rest, { ...novelai, styles: null }]);
}
export function picturesOf(doc, parts = PARTS) {
    const found = new Set();
    for (const part of parts) for (const match of textOfPart(doc, part).matchAll(PICTURE)) found.add(match[0]);
    return [...found];
}
export function countsOf(doc) {
    const { settings } = doc, closet = settings.closet || {};
    let people = 0;
    try { const library = JSON.parse(doc.library || '{}'); people = Object.keys(library.personas || {}).length + Object.keys(library.characters || {}).length; } catch {}
    return {
        library: { people },
        wardrobe: { outfits: list(closet.outfits).length, looks: list(closet.looks).length, bag: list(closet.bag).length, places: list(settings.places).length },
        styles: { styles: list(settings.novelai?.styles).length },
        rest: { profiles: list(settings.customProfiles).length },
    };
}
const keyed = block => link => (typeof link.ready === 'function' ? link.ready(block) : link.ready).some(field => String(block?.[field] || '').trim());
export function mergeSettings(current, copy, parts) {
    const take = part => parts.includes(part), next = clone(take('rest') ? copy : current);
    const put = (target, source, key) => { if (source?.[key] === undefined) delete target[key]; else target[key] = clone(source[key]); };
    const wardrobe = take('wardrobe') ? copy : current, styles = take('styles') ? copy : current;
    for (const key of ['closet', 'places', 'studio']) put(next, wardrobe, key);
    if (!plain(next.novelai)) next.novelai = {};
    for (const key of ['styles', 'activeStyleId']) put(next.novelai, styles.novelai, key);
    // The key that is typed here stays with its own address: it must not go to an address that came with the file.
    for (const link of LINKS) {
        const now = blockAt(current, link.at);
        if (!keyed(now)(link)) continue;
        const parent = blockAt(next, link.at.slice(0, -1)) ?? next, name = link.at.at(-1);
        if (!plain(parent)) continue;
        if (!plain(parent[name])) parent[name] = {};
        for (const field of link.fields) put(parent[name], now, field);
    }
    const blocks = { novelai: 'novelai', naistera: 'naistera', universal: 'universalApi' }, artist = state => state[blocks[state?.imageProvider] || 'novelai'];
    if (current.imageProvider && keyed(artist(current))({ ready: ['apiKey', 'proxyKey'] })) next.imageProvider = current.imageProvider;
    return next;
}
/** Where a key has to be typed again after restoring. */
export function missingKeys(settings, profiles = null) {
    const provider = settings.imageProvider, nai = settings.novelai || {}, text = settings.textApi || {}, found = [];
    const artist = provider === 'naistera' ? settings.naistera?.apiKey : provider === 'universal' ? settings.universalApi?.apiKey : nai.proxyOn ? nai.proxyKey : nai.apiKey;
    if (!artist) found.push('Художник');
    // A profile of another SillyTavern does not exist here, even if its number came with the copy.
    if (text.mode === 'direct' ? !text.apiKey : !text.profileId || profiles && !profiles.includes(text.profileId)) found.push('Режиссёр');
    return found;
}

/* ---------- ZIP ---------- */

let table = null;
export function crc32(bytes) {
    table ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
    let sum = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) sum = table[(sum ^ bytes[i]) & 255] ^ sum >>> 8;
    return (sum ^ 0xffffffff) >>> 0;
}
const BIG = 'Копия получается больше 4 ГБ, такой файл не соберётся.';
/** Pictures are packed already, so nothing is compressed. `entries`: [{ name, bytes }], the bytes may be let go right after. */
export function createZip(now = new Date()) {
    const parts = [], central = [];
    const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = Math.max(0, now.getFullYear() - 1980) << 9 | now.getMonth() + 1 << 5 | now.getDate();
    let at = 0;
    const header = (signature, name, size, sum, extra) => {
        const isLocal = signature === 0x04034b50, view = new DataView(new ArrayBuffer(isLocal ? 30 : 46)), shift = isLocal ? 0 : 2;
        view.setUint32(0, signature, true);
        if (!isLocal) view.setUint16(4, 20, true);
        view.setUint16(4 + shift, 20, true); view.setUint16(6 + shift, 0x0800, true);
        view.setUint16(10 + shift, time, true); view.setUint16(12 + shift, date, true);
        view.setUint32(14 + shift, sum, true); view.setUint32(18 + shift, size, true); view.setUint32(22 + shift, size, true);
        view.setUint16(26 + shift, name.length, true);
        if (!isLocal) view.setUint32(42, extra, true);
        return new Uint8Array(view.buffer);
    };
    return {
        add(path, bytes) {
            const name = new TextEncoder().encode(path), sum = crc32(bytes);
            if (at + bytes.length + name.length + 30 > 0xfffffffe || central.length / 2 >= 65534) throw new Error(BIG);
            // Every file is a Blob of its own at once: the browser may keep it on the disk, not in the memory.
            parts.push(header(0x04034b50, name, bytes.length, sum), name, new Blob([bytes]));
            central.push(header(0x02014b50, name, bytes.length, sum, at), name);
            at += 30 + name.length + bytes.length;
        },
        finish() {
            const size = central.reduce((sum, piece) => sum + piece.length, 0), view = new DataView(new ArrayBuffer(22)), count = central.length / 2;
            view.setUint32(0, 0x06054b50, true); view.setUint16(8, count, true); view.setUint16(10, count, true);
            view.setUint32(12, size, true); view.setUint32(16, at, true);
            return new Blob([...parts, ...central, view.buffer], { type: 'application/zip' });
        },
    };
}
const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer());
/** Reads the list only; a file is read when it is asked for. A copy packed anew by the player, compressed or in a folder, is read too. */
export async function openZip(blob) {
    const tail = await bytesOf(blob.slice(Math.max(0, blob.size - 65557))), view = new DataView(tail.buffer);
    let end = tail.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    const mark = await bytesOf(blob.slice(0, 2));
    if (end < 0 && mark[0] === 0x50 && mark[1] === 0x4b) throw new Error('Файл копии повреждён или скачался не целиком.');
    if (end < 0) throw new Error('Это не копия SP Imagen: нужен файл .zip, который скачался кнопкой «Скачать копию».');
    const count = view.getUint16(end + 10, true), size = view.getUint32(end + 12, true), from = view.getUint32(end + 16, true);
    const broken = () => new Error('Файл копии повреждён или скачался не целиком.');
    if (from + size > blob.size) throw broken();
    const data = await bytesOf(blob.slice(from, from + size)), rows = new DataView(data.buffer), files = new Map();
    for (let i = 0, at = 0; i < count; i++) {
        if (at + 46 > data.length || rows.getUint32(at, true) !== 0x02014b50) throw broken();
        const method = rows.getUint16(at + 10, true), sum = rows.getUint32(at + 16, true), packed = rows.getUint32(at + 20, true), full = rows.getUint32(at + 24, true);
        const nameLength = rows.getUint16(at + 28, true), start = rows.getUint32(at + 42, true);
        const name = new TextDecoder().decode(data.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, '/');
        files.set(name, { size: full, read: async () => {
            const head = await bytesOf(blob.slice(start, start + 30));
            if (head.length < 30 || new DataView(head.buffer).getUint32(0, true) !== 0x04034b50) throw broken();
            const skip = 30 + new DataView(head.buffer).getUint16(26, true) + new DataView(head.buffer).getUint16(28, true);
            const body = blob.slice(start + skip, start + skip + packed);
            let bytes;
            if (method === 0) bytes = await bytesOf(body);
            else if (method === 8 && typeof DecompressionStream === 'function') {
                try { bytes = new Uint8Array(await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch { throw broken(); }
            } else throw new Error('Этот архив упакован незнакомым способом. Возьми файл, который скачался из SP Imagen.');
            if (bytes.length !== full || crc32(bytes) !== sum) throw broken();
            return bytes;
        } });
        at += 46 + nameLength + rows.getUint16(at + 30, true) + rows.getUint16(at + 32, true);
    }
    return files;
}

/* ---------- pictures ---------- */

/** SillyTavern in a cloud answers with its login page when the session is over. */
const isPage = bytes => /^\s*</.test(new TextDecoder().decode(bytes.subarray(0, 40)));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const LOST_LINK = 'Связь с Таверной пропала. Проверь, запущена ли она, и попробуй ещё раз.';
async function insist(run, signal, wait = pause) {
    for (let tries = 0; ; tries++) {
        signal?.throwIfAborted();
        try { return await run(); }
        catch (error) {
            if (signal?.aborted || tries >= 2) throw error;
            await wait(500 * (tries + 1));
        }
    }
}
/** A few at a time, in any order; the first real failure stops the rest. */
async function inTurns(items, width, run) {
    let next = 0, failed = false;
    await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
        while (next < items.length && !failed) { const item = items[next++]; try { await run(item); } catch (error) { failed = true; throw error; } }
    }));
}
const README = '\ufeffЭто копия SP Imagen.\r\n\r\nКак вернуть: SP Imagen → Настройки → «Скачать копию» → «Восстановить из копии» и выбрать этот файл целиком, распаковывать не нужно.\r\n\r\nКлючей доступа здесь нет, их нужно будет вписать заново. Чатов и картинок из чатов здесь тоже нет.\r\n';

/** Returns { blob, doc, pictures, lost }. `lost`: the pictures that are named in the data but are not on the server any more. */
export async function packCopy({ doc, secrets = [], fetcher = globalThis.fetch, step = () => {}, signal, wait, now = new Date() }) {
    const text = docText(doc, secrets), clean = readDoc(text), wanted = picturesOf(clean), zip = createZip(now), lost = [];
    zip.add('README.txt', new TextEncoder().encode(README));
    zip.add(DOC_NAME, new TextEncoder().encode(text));
    let done = 0;
    step(0, wanted.length);
    await inTurns(wanted, 4, async path => {
        const bytes = await insist(async () => {
            let response;
            try { response = await fetcher('/' + path, { credentials: 'same-origin', signal }); }
            catch (error) { if (signal?.aborted) throw error; throw new Error(LOST_LINK, { cause: error }); }
            if (response.status === 404) return null;
            if (!response.ok) throw new Error('Таверна не отдала фото: HTTP ' + response.status + '.');
            const body = new Uint8Array(await response.arrayBuffer());
            if (isPage(body)) throw new Error('Вместо фото пришла страница. Похоже, Таверна просит войти заново: обнови страницу и попробуй ещё раз.');
            return body;
        }, signal, wait);
        signal?.throwIfAborted();
        if (bytes?.length) zip.add(path, bytes); else lost.push(path);
        step(++done, wanted.length);
    });
    const blob = zip.finish();
    // The file is opened the same way as it will be when restoring: a copy that cannot be read is worse than none.
    const files = await openZip(blob);
    readDoc(new TextDecoder().decode(await files.get(DOC_NAME).read()));
    if (files.size !== wanted.length - lost.length + 2) throw new Error('Копия собралась не целиком. Попробуй ещё раз.');
    return { blob, doc: clean, pictures: wanted.length - lost.length, lost };
}
/** Returns { doc, picture(path) }: a reader of the file that the player has chosen. */
export async function openCopy(file) {
    const files = await openZip(file);
    const name = [...files.keys()].filter(one => (one === DOC_NAME || one.endsWith('/' + DOC_NAME)) && !one.startsWith('__MACOSX/')).sort((a, b) => a.length - b.length)[0];
    if (!name) throw new Error('Это не копия SP Imagen.');
    const root = name.slice(0, -DOC_NAME.length), doc = readDoc(new TextDecoder().decode(await files.get(name).read()));
    return { doc, has: path => files.has(root + path), size: path => files.get(root + path)?.size || 0, picture: path => files.get(root + path)?.read() };
}

function toBase64(bytes) {
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
}
/** Puts back the pictures of the chosen parts. The ones that are here already are not sent again. */
export async function putPictures({ copy, parts, store, fetcher = globalThis.fetch, step = () => {}, signal, wait }) {
    const wanted = picturesOf(copy.doc, parts), missing = [];
    let done = 0, sent = 0;
    step(0, wanted.length);
    await inTurns(wanted, 3, async path => {
        if (!copy.has(path)) missing.push(path);
        else {
            const [, folder, name, ending] = path.match(new RegExp(PICTURE.source, 'i'));
            const there = await fetcher('/' + path, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store', signal }).catch(error => { if (signal?.aborted) throw error; return null; });
            // The names are never given twice, so the same name and size is the same picture.
            if (!(there?.ok && Number(there.headers?.get?.('content-length')) === copy.size(path))) {
                const bytes = await copy.picture(path);
                if (!bytes.length || isPage(bytes)) missing.push(path);
                else {
                    const saved = await insist(async () => {
                        try { return await store(toBase64(bytes), folder, name, ending); }
                        catch (error) { throw new Error('Фото не записалось: ' + (error?.message === 'Failed to fetch' ? LOST_LINK : String(error?.message || error)), { cause: error }); }
                    }, signal, wait);
                    if (String(saved || '').replace(/\\/g, '/').replace(/^\//, '').toLowerCase() !== path.toLowerCase()) throw new Error('Таверна записала фото под другим именем: ' + saved);
                    sent++;
                }
            }
        }
        signal?.throwIfAborted();
        step(++done, wanted.length);
    });
    return { sent, missing };
}

/* ---------- the way back ---------- */

/**
 * `here` is the SillyTavern side: { read(): { settings, library, theme, scene }, write(part values), saveLibrary(raw), save(): Promise<boolean>, keepBefore(text), version }.
 * Nothing changes until the pictures and the note of the old state are safely written; a failure after that puts everything back.
 */
export async function restoreCopy({ doc, parts, here, now = new Date() }) {
    const chosen = PARTS.filter(part => parts.includes(part) && (part !== 'library' || doc.library));
    if (!chosen.length) throw new Error('Отметь, что вернуть.');
    const old = await here.read(), kept = clone(old.settings);
    await here.keepBefore(docText(makeDoc({ ...old, version: here.version, now, parts: chosen }), secretsOf(kept)));
    const next = mergeSettings(kept, doc.settings, chosen), rest = chosen.includes('rest');
    // The file that has just been used is a copy too, whatever its own settings remember about the one before it.
    if (!doc.parts && (!next.copyMadeAt || next.copyMadeAt < doc.made)) next.copyMadeAt = doc.made;
    let books = false;
    try {
        if (chosen.includes('library')) { books = true; await here.saveLibrary(doc.library); }
        here.write({ settings: next, ...(rest ? { theme: doc.theme ?? null, scene: doc.scene ?? null } : {}) });
        if (!await here.save()) throw new Error('Таверна не подтвердила сохранение.');
    } catch (error) {
        const why = String(error?.message || error), left = [];
        here.write({ settings: kept, theme: old.theme ?? null, scene: old.scene ?? null });
        if (!await here.save().catch(() => false)) left.push('настройки');
        if (books) await (old.library ? here.saveLibrary(old.library) : Promise.reject(new Error('there was none'))).catch(() => left.push('библиотека'));
        throw new Error(why + (left.length ? ' И возврат на место она не подтвердила: ' + left.join(', ') + '. Не закрывай страницу, проверь, запущена ли Таверна, и нажми ещё раз.' : ' Всё осталось как было.'), { cause: error });
    }
    return { parts: chosen, keys: missingKeys(next, await here.profiles?.() ?? null) };
}

/* ---------- the file ---------- */

export function copyFileName(now = new Date()) {
    const two = value => String(value).padStart(2, '0');
    return 'SP-Imagen-' + now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()) + '_' + two(now.getHours()) + '-' + two(now.getMinutes()) + '.zip';
}
/** True: this device saves files through its share sheet. It opens only right after a press. */
export function sharesFiles(blob, name, host = globalThis) {
    if (!isAppleTouch(host.navigator) || typeof host.navigator.canShare !== 'function' || typeof host.File !== 'function') return false;
    try { return host.navigator.canShare({ files: [new host.File([blob], name, { type: 'application/zip' })] }); } catch { return false; }
}
/** Returns 'shared', 'cancelled' or 'downloaded'. */
export async function giveFile(blob, name, host = globalThis) {
    if (sharesFiles(blob, name, host)) {
        try { await host.navigator.share({ files: [new host.File([blob], name, { type: 'application/zip' })] }); return 'shared'; }
        catch (error) { if (error?.name === 'AbortError') return 'cancelled'; }
    }
    const url = host.URL.createObjectURL(blob), link = host.document.createElement('a');
    link.href = url; link.download = name;
    host.document.body.appendChild(link); link.click(); link.remove();
    // A big file is still being written when the press is over.
    host.setTimeout(() => host.URL.revokeObjectURL(url), 600000);
    return 'downloaded';
}
