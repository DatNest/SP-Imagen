// A paid picture belongs to its post, even when the player has opened another chat meanwhile.
// Here is how that chat and that post are recognised later, and the shelf where a finished picture waits for them.
// No DOM and no network: the gallery gives the functions that save and show.
import { withoutPictures } from './picture-tags.js';

/** A short stamp of a text, so that the words of the chat are not copied into the settings. */
export function textKey(text) {
    const words = String(text ?? '');
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < words.length; i++) {
        const code = words.charCodeAt(i);
        a = Math.imul(a ^ code, 0x01000193);
        b = Math.imul(b ^ code, 0x85ebca6b) ^ (b >>> 13);
    }
    return words.length + '-' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const ownerOf = ctx => ctx?.groupId ? 'group:' + ctx.groupId : String(ctx?.characters?.[ctx?.characterId]?.avatar || '');

export const markChat = ctx => ({ id: String(ctx?.chatId ?? ''), owner: ownerOf(ctx), integrity: String(ctx?.chatMetadata?.integrity || ''), main: String(ctx?.chatMetadata?.main_chat || '') });

/** The stamp of the Tavern outlives a new name of the chat. Older versions have none: then the name and its owner decide. */
export function sameChat(mark, ctx) {
    const now = markChat(ctx);
    if (!mark || !now.id) return false;
    // Older versions copy the stamp into a branch of the chat. The branch names its parent, the parent names nobody.
    if (mark.integrity && now.integrity) return mark.integrity === now.integrity && (mark.main === undefined ? now.main !== mark.id : now.main === mark.main);
    return mark.id === now.id && mark.owner === now.owner;
}

export const markPost = (message, index) => ({ at: index, date: String(message?.send_date ?? ''), user: Boolean(message?.is_user), who: textKey(message?.name), key: textKey(withoutPictures(message?.mes)) });

/** Where that post stands now, -1 when it is gone. The chat was read from the disk again, so the objects are new. */
export function findPost(chat, mark) {
    const all = (Array.isArray(chat) ? chat : []).map((message, index) => ({ message, index }));
    const nearest = list => list.reduce((best, one) => !best || Math.abs(one.index - mark.at) < Math.abs(best.index - mark.at) ? one : best, null)?.index ?? -1;
    // A picture of another extension gets its address later, so the words are compared without it. Older records counted it in.
    const texts = message => [message.mes, ...(Array.isArray(message.swipes) ? message.swipes : [])].flatMap(text => bothWays(text));
    // The date of a post is the date of the swipe on the screen, the dates of the others lie beside them.
    const dates = message => [message, ...(Array.isArray(message.swipe_info) ? message.swipe_info : [])].map(home => String(home?.send_date ?? ''));
    // Two of a group may say the same in the same minute: the author has to be the same, too. Older records do not name him.
    const own = all.filter(({ message }) => message && Boolean(message.is_user) === mark.user && (!mark.who || textKey(message.name) === mark.who));
    const written = own.filter(({ message }) => dates(message).includes(mark.date));
    const same = written.filter(({ message }) => texts(message).some(text => textKey(text) === mark.key));
    if (same.length) return nearest(same);
    const only = list => list.some(({ index }) => index === mark.at) ? mark.at : list.length === 1 ? list[0].index : -1;
    // A reply that was continued has a new date and more words. A short beginning is no proof: many replies start alike.
    const size = parseInt(mark.key, 10) || 0;
    const longer = size < 12 ? [] : own.filter(({ message }) => texts(message).some(text => text.length > size && textKey(text.slice(0, size)) === mark.key));
    if (size >= 40 && only(longer) >= 0) return only(longer);
    // The words were edited meanwhile. Without a date of its own nothing proves that it is the same post.
    // A date without seconds is shared by the replies of that minute: it proves the post at its own place only.
    const exact = /:[0-9]{2}:[0-9]{2}|[0-9] ?s|^[0-9]{12,}$/.test(mark.date);
    const edited = mark.date && (exact || written.some(({ index }) => index === mark.at)) ? only(written) : -1;
    if (edited >= 0) return edited;
    return longer.some(({ index }) => index === mark.at) ? mark.at : -1;
}

const bothWays = text => { const whole = String(text ?? ''), words = withoutPictures(whole); return words === whole ? [whole] : [words, whole]; };

/** The swipe a picture was ordered for, without its text, and back again for the post as it is now. */
export const packSwipe = swipe => swipe ? { id: swipe.id, count: swipe.count, key: textKey(withoutPictures(swipe.text)) } : null;
export const openSwipe = (packed, message) => packed ? { id: packed.id, count: packed.count, text: (message?.swipes || []).find(text => bothWays(text).some(one => textKey(one) === packed.key)) } : null;

/** Whether the picture is already kept by any swipe of this post. */
export function holdsPicture(message, store, kind, src) {
    return [message, ...(Array.isArray(message?.swipe_info) ? message.swipe_info : [])]
        .some(home => home?.extra?.[store]?.[kind]?.versions?.some(version => version?.src === src));
}

const sound = record => Boolean(record?.id && record.chat && record.post && record.kind && typeof record.item?.src === 'string' && !record.item.src.startsWith('data:'));

/**
 * `shelf()`: the live list in the settings of the player, `save()` writes it down.
 * `publish(index, record, swipe)` puts the picture into the gallery of the post.
 * `tell(event, record, details)`: 'here', 'gone' (the post was deleted) or 'failed'.
 */
export function createDelivery({ context, shelf, save, holds, publish, tell }) {
    const working = new Set(), complained = new Set();
    const drop = record => { const list = shelf(), at = list.findIndex(one => one === record || one?.id && one.id === record?.id); if (at >= 0) { list.splice(at, 1); save(); } };
    function put(record) {
        const kept = { id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), at: Date.now(), ...record };
        shelf().push(kept); save();
        return kept;
    }
    async function deliver() {
        for (const record of [...shelf()]) {
            const now = context();
            if (!sound(record)) { drop(record); continue; }
            // An empty chat is one that is still being read.
            if (working.has(record.id) || !now?.chat?.length || !sameChat(record.chat, now)) continue;
            working.add(record.id);
            try {
                const index = findPost(now.chat, record.post);
                if (index < 0) { drop(record); tell('gone', record); continue; }
                const message = now.chat[index];
                if (holds(message, record)) { drop(record); continue; } // the last time only the answer about saving was missing
                const stored = await publish(index, record, openSwipe(record.swipe, message));
                if (stored?.savePending) continue; // it stays on the shelf until the chat is certainly written
                drop(record);
                tell('here', record, { index, swipe: stored?.swipe });
            } catch (error) {
                if (error?.code === CHAT_LEFT) continue; // the player has left again, the next time then
                if (!complained.has(record.id)) { complained.add(record.id); tell('failed', record, { error }); }
            } finally { working.delete(record.id); }
        }
    }
    return { put, deliver };
}
export const CHAT_LEFT = 'SP_IMAGEN_CHAT_LEFT';
