// A paid picture is not lost when the player opens another chat while it is being drawn.
// It waits on this device and takes its place as soon as its own chat is open again.
import { homeOf, noteVariant } from './reply-variant.js';

const KEY = 'sp_imagen_late_pictures_v1';
const read = storage => { try { const list = JSON.parse(storage?.getItem(KEY) || '[]'); return Array.isArray(list) ? list.filter(item => item?.address?.chatId && item?.item?.src) : []; } catch { return []; } };
const write = (storage, list) => { if (list.length) storage.setItem(KEY, JSON.stringify(list)); else storage.removeItem(KEY); };
const ownerOf = ctx => ctx.groupId ? 'group:' + ctx.groupId : 'character:' + (ctx.characters?.[ctx.characterId]?.avatar || '');

/** Opening a chat makes new objects of all its posts, so a post is remembered by what does not change. */
export function addressOf(ctx, message) {
    return { owner: ownerOf(ctx), chatId: ctx.chatId, index: ctx.chat.indexOf(message), name: String(message.name || ''), date: String(message.send_date ?? ''), made: noteVariant(message) };
}
export const isOpen = (ctx, address) => ctx.chatId === address.chatId && ownerOf(ctx) === address.owner;
/** Where the post stands now: the same object, or the same author and time after the chat was opened again. */
export function findPost(ctx, address, message = null) {
    const chat = ctx.chat || [], same = message ? chat.indexOf(message) : -1;
    if (same >= 0) return same;
    const like = chat.flatMap((post, i) => String(post?.name || '') === address.name && String(post?.send_date ?? '') === address.date ? [i] : []);
    const text = i => chat[i].mes === address.made.text || chat[i].swipes?.includes?.(address.made.text);
    return like.find(i => i === address.index && text(i)) ?? like.find(text) ?? (like.length === 1 ? like[0] : -1);
}
// `only`: the trouble of this one post, the pictures of the others go on.
const gone = () => Object.assign(Error('Пост, для которого рисовалась картинка, удалён, поэтому ставить её некуда. Сервис мог списать за неё оплату.'), { only: true });

/**
 * Puts a finished picture under its post. Resolves with { stored, index, home }, or with { late: true }
 * when another chat is open: then the picture waits. `persist`: saves the file, `publish`: adds it to the gallery.
 */
export async function deliverPicture({ getContext, persist, publish, storage, address, message, kind, item }) {
    if (isOpen(getContext(), address) && findPost(getContext(), address, message) < 0) throw gone();
    const saved = { ...item, src: await persist(item.src) }; // from here on the file is ours, whatever is open
    const wait = () => { write(storage, [...read(storage), { address, kind, item: saved }]); return { late: true }; };
    if (!isOpen(getContext(), address)) return wait();
    const index = findPost(getContext(), address, message);
    if (index < 0) throw gone();
    try {
        const stored = await publish(index, kind, saved, address.made), at = findPost(getContext(), address, message);
        return { stored, index: at, home: homeOf(getContext().chat[at], address.made) };
    } catch (error) {
        if (!isOpen(getContext(), address)) return wait();
        throw error;
    }
}

/** After a chat was opened: everything that waited for it. `placed(index, home, kind)` is told about every picture. */
export async function handOver({ getContext, publish, storage, placed = () => {}, lost = () => {} }) {
    for (const entry of read(storage)) {
        if (!isOpen(getContext(), entry.address)) continue;
        const index = findPost(getContext(), entry.address), has = () => homeOf(getContext().chat[index], entry.address.made)?.extra?.ness_media_slots_v2?.[entry.kind]?.versions?.some(version => version.src === entry.item.src);
        if (!getContext().chat?.length) return; // still loading
        if (index >= 0 && !has()) await publish(index, entry.kind, entry.item, entry.address.made);
        write(storage, read(storage).filter(other => other.item.src !== entry.item.src));
        if (index < 0) lost(gone()); else placed(index, homeOf(getContext().chat[index], entry.address.made), entry.kind);
    }
}
