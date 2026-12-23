// A paid picture is not lost when the player opens another chat while it is being drawn.
// It waits on this device and takes its place as soon as its own chat is open again.
import { homeOf, noteVariant } from './reply-variant.js';
import { withOperationDeadline } from './operation-timeout.js';

const KEY = 'sp_imagen_late_pictures_v1';
const read = storage => { try { const list = JSON.parse(storage?.getItem(KEY) || '[]'); return Array.isArray(list) ? list.filter(item => item?.address?.chatId && item?.item?.src) : []; } catch { return []; } };
const write = (storage, list) => { if (list.length) storage.setItem(KEY, JSON.stringify(list)); else storage.removeItem(KEY); };
const ownerOf = ctx => ctx.groupId ? 'group:' + ctx.groupId : 'character:' + (ctx.characters?.[ctx.characterId]?.avatar || '');

/** Opening a chat makes new objects of all its posts, so a post is remembered by what does not change. */
export function addressOf(ctx, message, made = noteVariant(message)) {
    return { owner: ownerOf(ctx), chatId: ctx.chatId, mark: ctx.chatMetadata?.integrity || '', index: ctx.chat.indexOf(message), name: String(message.name || ''), date: String(message.send_date ?? ''), made };
}
/** The same chat, also under a new name. A branch may carry the mark of its parent in older versions of SillyTavern. */
export const isOpen = (ctx, address) => ctx.chatId === address.chatId && ownerOf(ctx) === address.owner
    || Boolean(address.mark) && ctx.chatMetadata?.integrity === address.mark && ctx.chatMetadata?.main_chat !== address.chatId;
/** Where the post stands now: the same object, or the same author, time and words after the chat was opened again. */
export function findPost(ctx, address, message = null) {
    const chat = ctx.chat || [], same = message ? chat.indexOf(message) : -1, { text } = address.made;
    if (same >= 0) return same;
    const own = chat.flatMap((post, i) => String(post?.name || '') === address.name ? [i] : []), words = i => [chat[i].mes, ...(Array.isArray(chat[i].swipes) ? chat[i].swipes : [])];
    // The time on a post is the time of the variant on the screen, the times of the others lie beside them.
    const dated = own.filter(i => [chat[i], ...(Array.isArray(chat[i].swipe_info) ? chat[i].swipe_info : [])].some(item => String(item?.send_date ?? '') === address.date));
    const pick = (list, fits) => { const good = list.filter(fits); return good.includes(address.index) ? address.index : good[0] ?? -1; };
    const exact = pick(dated, i => words(i).includes(text)); if (exact >= 0) return exact;
    if (dated.length === 1) return dated[0]; // edited
    // A reply that was continued has a new time and more words.
    const longer = own.filter(i => text && words(i).some(word => String(word ?? '').startsWith(text)));
    return longer.includes(address.index) ? address.index : longer.length === 1 ? longer[0] : -1;
}
// `only`: the trouble of this one post, the pictures of the others go on.
const gone = src => Object.assign(Error('Пост, для которого рисовалась картинка, удалён, поэтому ставить её некуда. Сервис мог списать за неё оплату. Файл картинки остался в папке Таверны: ' + src), { only: true });
const slotOf = (ctx, index, address, kind) => { const { home, swipe } = homeOf(ctx.chat[index], address.made); return { home, swipe, versions: home?.extra?.ness_media_slots_v2?.[kind]?.versions || [] }; };

/**
 * Puts a finished picture under its post. Resolves with { stored, index, home }, or with { late: true }
 * when another chat is open: then the picture waits. `persist`: saves the file, `publish`: adds it to the gallery.
 */
export async function deliverPicture({ getContext, persist, publish, storage, address, message, kind, item }) {
    // First the file: from here on the picture is ours, whatever is open. A dead connection must not hold the chat for ever.
    const src = await withOperationDeadline(() => persist(item.src), 60000, 'Сохранение файла изображения не подтвердилось за 60 секунд. Проверь соединение и попробуй снова.', { code: 'SP_IMAGEN_FILE_TIMEOUT' });
    const saved = { ...item, src }, wait = () => { write(storage, [...read(storage), { address, kind, item: saved }]); return { late: true }; };
    for (let tries = 1; ; tries++) {
        // SillyTavern empties the chat first and fills it a moment later: that is not a deleted post.
        if (!isOpen(getContext(), address) || !getContext().chat?.length) return wait();
        const index = findPost(getContext(), address, message);
        if (index < 0) throw gone(src);
        const post = getContext().chat[index], known = slotOf(getContext(), index, address, kind);
        const there = known.versions.find(version => version.src === src); // an earlier try did reach the chat
        if (there) return { stored: { ...there, ...(known.swipe === undefined ? {} : { swipe: known.swipe }) }, index, home: known.home };
        try {
            const stored = await publish(index, kind, saved, address.made), at = findPost(getContext(), address, post);
            return { stored, index: at, home: homeOf(getContext().chat[at], address.made).home };
        } catch (error) {
            // The chat was opened again or left while the picture was being added: its posts are other objects now.
            if (getContext().chat?.includes(post) || tries > 2) throw error;
        }
    }
}

const placing = new Set();
/** After a chat was opened: everything that waited for it. `placed(index, home, entry, stored)` is told about every picture. */
export async function handOver({ getContext, publish, storage, placed = () => {}, lost = () => {} }) {
    for (const entry of read(storage)) {
        const { address, kind, item } = entry;
        if (!isOpen(getContext(), address) || placing.has(item.src)) continue;
        if (!getContext().chat?.length) return; // still loading
        placing.add(item.src);
        try {
            const index = findPost(getContext(), address), known = index < 0 ? null : slotOf(getContext(), index, address, kind);
            const stored = !known ? null : known.versions.some(version => version.src === item.src) ? { ...item, swipe: known.swipe } : await publish(index, kind, item, address.made);
            write(storage, read(storage).filter(other => other.item.src !== item.src));
            if (!known) lost(gone(item.src)); else { const at = findPost(getContext(), address, getContext().chat[index]); placed(at, homeOf(getContext().chat[at], address.made).home, entry, stored); }
        } catch (error) { console.warn('[SP Imagen] a waiting picture stays for the next time:', error); } // the others go on
        finally { placing.delete(item.src); }
    }
}
