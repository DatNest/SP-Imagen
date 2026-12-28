// Image packs of notsosillynotsoimages. They lie not in the settings but in the database of this very browser.
// Read only: the database is opened as it is and is never created, upgraded or written to.
import { withOperationDeadline } from './operation-timeout.js';

const PREFIX = 'iig-packs-', USUAL = PREFIX + 'aceenvw', WAIT = 20000;
const answer = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error || Error('База браузера не ответила.')); });

/** Its name, or '' when there is none. Browsers that cannot list databases get the usual name, see `openDb`. */
async function nameOf(db) {
    if (typeof db.databases !== 'function') return USUAL;
    return (await db.databases()).map(item => String(item?.name || '')).find(name => name.startsWith(PREFIX)) || '';
}
function openDb(db, name) {
    return new Promise((resolve, reject) => {
        // Without a version: whatever version is there. An upgrade means that there was nothing: it is called off, and no empty base is left behind.
        const request = db.open(name); let missing = false;
        request.onupgradeneeded = () => { missing = true; request.transaction.abort(); };
        request.onsuccess = () => { const base = request.result; base.onversionchange = () => base.close(); resolve(base); };
        request.onerror = event => { event.preventDefault?.(); if (missing) resolve(null); else reject(request.error || Error('База браузера не открылась.')); };
        request.onblocked = () => reject(Error('Наборы заняты другой вкладкой.'));
    });
}
async function withDb(work, db = globalThis.indexedDB) {
    if (!db) return null;
    const name = await nameOf(db), base = name && await openDb(db, name);
    if (!base) return null;
    try { return ['packs', 'assets'].every(store => base.objectStoreNames.contains(store)) ? await work(base) : null; } finally { base.close(); }
}
/** A hung tab must not be waited for forever. Thousands of pictures on a phone do take their time, and the window does not wait for them. */
const inTime = work => withOperationDeadline(() => work, WAIT, 'База браузера не отвечает.');

const text = value => String(value ?? '').replace(/\s+/g, ' ').trim();
/** [{ id, name, items: [{ id, name, from, thumb }] }]: thumb is a small Blob or null, the picture itself is read when it moves. */
export const readPacks = db => inTime(withDb(async base => {
    const store = base.transaction(['packs', 'assets'], 'readonly'), items = new Map();
    const packs = answer(store.objectStore('packs').getAll());
    const listed = new Promise((resolve, reject) => {
        const request = store.objectStore('assets').openCursor();
        request.onerror = () => reject(request.error);
        // One by one: all originals at once would not fit into the memory of a phone.
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) { resolve(); return; }
            const { id, packId, name, addedAt, thumb } = cursor.value || {};
            if (typeof id === 'string' && id) { if (!items.has(packId)) items.set(packId, []); items.get(packId).push({ id, name: text(name).replace(/\.(?:png|jpe?g|jfif|webp)$/i, ''), at: Number(addedAt) || 0, from: ('notso-pack:' + id).slice(0, 100), thumb: thumb instanceof Blob ? thumb : null }); }
            cursor.continue();
        };
    });
    const [found] = await Promise.all([packs, listed]);
    return found.filter(pack => items.has(pack?.id)).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
        .map(pack => ({ id: pack.id, name: text(pack.name) || 'Набор без названия', items: items.get(pack.id).sort((a, b) => b.at - a.at) }));
}, db)).then(found => found || []);

/** The original of one picture. */
export async function readPackPicture(id, db) {
    const record = await inTime(withDb(base => answer(base.transaction('assets', 'readonly').objectStore('assets').get(id)), db));
    if (!(record?.blob instanceof Blob)) throw Error('картинки уже нет в наборе');
    return record.blob;
}
