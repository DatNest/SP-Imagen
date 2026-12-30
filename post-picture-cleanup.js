// Optional: when a post or a swipe is deleted, its picture files go too.
// The Tavern reports a deletion after the post is gone, so the pictures are remembered beforehand.
import { chatPictures, isReferencedInCurrentChat } from './gallery-file-cleanup.js';
import { sendChat } from './chat-save.js';

const plainName = name => String(name || '').replace(/( - (Branch|Checkpoint) #\d+)+$/, '');

/**
 * Other chat files that may hold the same pictures: branches, checkpoints and copies.
 * The Tavern marks only the branch, not the chat it came from, so the links are walked both ways.
 * A branch of a chat that is not in the list may be ours too: the chat could have been renamed.
 */
export function relatedChats(list, current) {
    const names = new Set(list.map(chat => chat.file_id)), here = list.find(chat => chat.file_id === current);
    const links = list.map(chat => [chat.file_id, chat.chat_metadata?.main_chat]).filter(link => link[1]);
    const family = new Set([current]);
    for (let grown = true; grown;) {
        grown = false;
        for (const [from, to] of links) if (family.has(from) !== family.has(to)) { family.add(from); family.add(to); grown = true; }
    }
    const integrity = here?.chat_metadata?.integrity;
    return list.filter(chat => chat.file_id !== current && (family.has(chat.file_id)
        || (chat.chat_metadata?.main_chat && !names.has(chat.chat_metadata.main_chat))
        || (integrity && chat.chat_metadata?.integrity === integrity)
        || plainName(chat.file_id) === plainName(current))).map(chat => chat.file_id);
}

/** Which of the pictures are kept in the related chats. Any doubt is an error: then nothing is erased. */
export async function picturesInOtherChats(sources, { context, fetchImpl, headers }) {
    const ask = async (path, body) => {
        const response = await fetchImpl(path, { method: 'POST', credentials: 'same-origin', headers, body: JSON.stringify(body), cache: 'no-store' });
        if (!response.ok) throw new Error(path + ': HTTP ' + response.status);
        return response;
    };
    const used = new Set(), { chatId, groupId } = context;
    const look = text => { for (const source of sources) if (text.includes(source)) used.add(source); };
    /** An unreadable chat file comes back as an empty answer. */
    const read = async (path, body) => {
        const text = await (await ask(path, body)).text();
        if (text.length < 3) throw new Error('a related chat is unreadable');
        look(text); return text;
    };
    let requests;
    if (groupId) {
        const group = context.groups?.find(item => String(item.id) === String(groupId));
        if (!Array.isArray(group?.chats)) throw new Error('group chats are unknown');
        // A chat turned into a group keeps its mark and its pictures, and the chat with the character stays where it was.
        let marks = String(context.chatMetadata?.integrity || '');
        for (const id of group.chats.filter(id => id !== chatId)) marks += ' ' + await read('/api/chats/group/get', { id });
        requests = [];
        for (const avatar of Array.isArray(group.members) ? group.members : []) {
            const list = await (await ask('/api/characters/chats', { avatar_url: avatar, metadata: true })).json();
            // No list: this character has never had a chat of their own.
            if (!Array.isArray(list)) continue;
            const names = new Set();
            for (const chat of list) if (chat.chat_metadata?.integrity && marks.includes(chat.chat_metadata.integrity)) for (const name of [chat.file_id, ...relatedChats(list, chat.file_id)]) names.add(name);
            requests.push(...[...names].map(name => ['/api/chats/get', { avatar_url: avatar, file_name: name }]));
        }
    } else {
        const avatar = context.characters?.[context.characterId]?.avatar;
        if (!avatar) throw new Error('character is unknown');
        const list = await (await ask('/api/characters/chats', { avatar_url: avatar, metadata: true })).json();
        if (!Array.isArray(list)) throw new Error('chat list is unavailable');
        requests = relatedChats(list, chatId).map(name => ['/api/chats/get', { avatar_url: avatar, file_name: name }]);
        // Groups made from a chat with this character show the same pictures.
        for (const group of context.groups || []) if (group?.members?.includes?.(avatar) && group.chat_size !== 0) requests.push(...(group.chats || []).map(id => ['/api/chats/group/get', { id }]));
    }
    for (const [path, body] of requests) {
        if (used.size === sources.length) break;
        await read(path, body);
    }
    return used;
}

/**
 * enabled: () => boolean, read every time
 * generating: () => boolean, a reply is being written now
 * usedElsewhere: async sources => Set, pictures that other chats still show
 * erase: async (chat, sources) => { erased }
 */
export function createPostPictureCleanup({ getContext, enabled, generating, usedElsewhere, erase, report = () => {}, delay = 1500, timers = globalThis }) {
    let known = null, timer = null, waiting = false, replacing = false;

    const reset = () => {
        timers.clearTimeout(timer);
        timer = null; known = null; waiting = false; replacing = false;
    };
    /** Only adds: a deleted post must stay remembered until its files are dealt with. */
    function remember() {
        if (!enabled()) { known = null; return; }
        const { chat, chatId } = getContext();
        if (!chatId || !Array.isArray(chat)) return;
        if (known?.chatId !== chatId) { reset(); known = { chatId, sources: new Set() }; }
        for (const picture of chatPictures(chat)) known.sources.add(picture.src);
    }
    /** These were deleted by hand, their files are already handled. */
    const forget = sources => { for (const source of sources) known?.sources.delete(source); };

    function later() {
        waiting = true;
        timers.clearTimeout(timer);
        timer = timers.setTimeout(() => { void sweep().catch(error => console.warn('[SP Imagen] post pictures', error)); }, delay);
    }
    async function sweep() {
        timer = null;
        if (!known || !enabled()) { waiting = false; return; }
        if (generating()) { later(); return; }
        // The old reply was removed for a new one that has not come: keep the files.
        if (replacing) return;
        waiting = false;
        const memory = known, current = getContext(), chat = current.chat;
        if (current.chatId !== memory.chatId || !Array.isArray(chat)) return;
        const lost = [...memory.sources].filter(source => !isReferencedInCurrentChat(chat, source));
        if (!lost.length) return;
        // First the chat without the post, then the files: never the other way round.
        if (!await sendChat(() => current.saveChat(), () => { const now = getContext(); return now.chatId === memory.chatId && now.chat === chat; })) return;
        const elsewhere = await usedElsewhere(lost);
        const now = getContext();
        if (known !== memory || now.chatId !== memory.chatId || now.chat !== chat) return;
        const gone = lost.filter(source => !elsewhere.has(source) && !isReferencedInCurrentChat(chat, source));
        forget(lost);
        if (!gone.length) return;
        const result = await erase(chat, gone);
        if (result?.erased) report(result.erased);
    }
    return {
        remember, forget, reset,
        deleted: () => { if (known && enabled()) later(); },
        generationStarted: (type, options, dryRun) => { if (!dryRun && type !== 'quiet') replacing = type === 'regenerate'; },
        received: () => { replacing = false; if (waiting) later(); },
    };
}
