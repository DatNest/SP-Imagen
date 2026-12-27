// What SP Imagen keeps inside a chat besides the pictures, how much it weighs and how to take off the spare part.
// The story, the swipes, the pictures, the final prompts and the answers of the director are never touched here.
import { DRAFT_FIELD, forgetPostDraft, sameScene } from './post-drafts.js';
import { POST_PROMPT_FIELD } from './post-prompt-state.js';

export const SCENES_KEPT = 3;
/** Empty means "at every post", like the number of posts with pictures. */
export const scenesKept = value => value === null ? null : Number.isInteger(value) && value >= 0 ? value : SCENES_KEPT;

const encoder = new TextEncoder();
export const bytesOf = text => encoder.encode(text).length;
const weigh = value => value === undefined ? 0 : bytesOf(JSON.stringify(value));

/** The post as it is shown and each of its swipes: every one has data of its own. */
function homesOf(message) {
    const swipes = Array.isArray(message?.swipe_info) ? message.swipe_info : [];
    return [message, ...swipes].map(home => home?.extra).filter(extra => extra && typeof extra === 'object');
}
const promptsOf = extra => { const kept = extra[POST_PROMPT_FIELD]; return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : null; };
const hasScene = extra => { const scene = promptsOf(extra)?.parsedScene; return typeof scene === 'string' && scene !== ''; };
const repeats = extra => {
    const draft = extra[DRAFT_FIELD], scene = draft?.review?.scene;
    return Boolean(scene) && sameScene(scene, draft.parser?.parsedScene);
};

/**
 * What may be taken off, as steps that can be undone: { index, kind, bytes, take(), put() }.
 * scenes: the collected posts at all pictures but those of the last `keep` posts.
 * doubles: a draft keeps its scene twice; without the second copy it opens the same. Leftovers of finished pictures too.
 * drafts: pictures that were begun and never finished. Only this one loses something of the player.
 *         A draft goes with its second copy, so its weight is told without it.
 */
export function spareParts(chat, { keep = SCENES_KEPT, onlyNew = false, own = -1 } = {}) {
    const guarded = own >= 0 && keep > 0, parts = [];
    let seen = guarded ? 1 : 0;
    const field = (index, kind, home, key, bytes) => {
        const was = home[key];
        parts.push({ index, kind, bytes, take: () => { delete home[key]; }, put: () => { home[key] = was; } });
    };
    for (let index = (chat?.length || 0) - 1; index >= 0; index--) {
        // The shown post and its swipe may be one and the same object: it is weighed once.
        const homes = [...new Set(homesOf(chat[index]))], scenes = homes.filter(hasScene);
        if (scenes.length && !(guarded && index === own)) {
            seen++;
            if (keep !== null && seen > keep) for (const extra of scenes) {
                const kept = promptsOf(extra);
                if (!onlyNew || kept.rolling === true) field(index, 'scenes', kept, 'parsedScene', weigh(kept.parsedScene));
            }
        }
        if (onlyNew) continue;
        const shown = chat[index].extra, twin = chat[index].swipe_info?.[chat[index].swipe_id]?.extra;
        for (const extra of homes) {
            // The Tavern's copy of the shown swipe still has the draft of a picture that is finished already.
            if (extra === twin && extra[DRAFT_FIELD] && !shown?.[DRAFT_FIELD]) { field(index, 'doubles', extra, DRAFT_FIELD, weigh(extra[DRAFT_FIELD])); continue; }
            if (repeats(extra)) field(index, 'doubles', extra[DRAFT_FIELD].review, 'scene', weigh(extra[DRAFT_FIELD].review.scene));
            if (extra[DRAFT_FIELD]) field(index, 'drafts', extra, DRAFT_FIELD, weigh(extra[DRAFT_FIELD]) - (repeats(extra) ? weigh(extra[DRAFT_FIELD].review.scene) : 0));
        }
    }
    return parts;
}

/**
 * A new scene was kept at the post `own`: the older ones that this version put here itself may go.
 * What had been here before waits for the player. The new one stays even if its post is an old one.
 */
export function rollScenes(chat, keep = SCENES_KEPT, own = -1) {
    if (keep === null) return;
    for (const part of spareParts(chat, { keep, onlyNew: true, own })) part.take();
}

export const KINDS = ['scenes', 'doubles', 'drafts'];
export const isChosen = (what, kind) => what.includes(kind) || kind === 'doubles' && what.includes('drafts');
/** { scenes, doubles, drafts }: { bytes, posts } of each. */
export function weighSpare(chat, options) {
    const sum = Object.fromEntries(KINDS.map(kind => [kind, { bytes: 0, posts: new Set() }]));
    for (const { kind, bytes, index } of spareParts(chat, options)) { sum[kind].bytes += bytes; sum[kind].posts.add(index); }
    return Object.fromEntries(KINDS.map(kind => [kind, { bytes: sum[kind].bytes, posts: sum[kind].posts.size }]));
}

/** Takes the chosen parts off the open chat. Returns what has been done and how to bring it back. */
export function takeSpare(chat, { what = ['scenes', 'doubles'], keep = SCENES_KEPT } = {}) {
    const parts = spareParts(chat, { keep }).filter(part => isChosen(what, part.kind));
    for (const part of parts) part.take();
    return {
        bytes: parts.reduce((sum, part) => sum + part.bytes, 0),
        changed: [...new Set(parts.map(part => part.index))].sort((a, b) => a - b),
        first: chat[Math.min(...parts.map(part => part.index))],
        undo() { for (const part of [...parts].reverse()) part.put(); },
    };
}

const headerOf = ctx => ({ chat_metadata: { ...(ctx.chatMetadata || {}) }, user_name: 'unused', character_name: 'unused' });
/** The chat as it is in the memory, in the lines of its file. */
export const chatLines = ctx => [headerOf(ctx), ...ctx.chat].map(row => JSON.stringify(row));
/** The same, one line at a time: a phone need not hold a second big chat in its memory. */
export const chatWeight = ctx => ctx.chat.reduce((sum, row) => sum + 1 + weigh(row), weigh(headerOf(ctx)));
export const samePosts = (chat, lines) => chat.length === lines.length - 1 && chat.every((row, at) => JSON.stringify(row) === lines[at + 1]);
export const linesWeight = lines => lines.reduce((sum, line) => sum + bytesOf(line), Math.max(0, lines.length - 1));

const pad = value => String(value).padStart(2, '0');
/** A file name holds 255 bytes, and the Tavern cuts a longer one together with .jsonl: such a copy is not seen in the list. */
// It writes through a file with a dot and up to ten digits more in its name: on Android that one must fit too.
const NAME_ROOM = 255 - ' (9999).jsonl.4294967295'.length;
/** The Tavern drops these from a file name, but a new chat of a hero called "Who?" still has them in its own. Half of an emoji turns into another sign on the disk. */
const clean = name => String(name).replace(/\p{Surrogate}/gu, '').replace(/[/?<>\\:*|"]/g, '').replace(/[\x00-\x1f\x80-\x9f]/g, '');
export function copyName(chatId, day = new Date()) {
    const tail = ` - backup ${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`, letters = [...clean(chatId)];
    while (letters.length && bytesOf(letters.join('') + tail) > NAME_ROOM) letters.pop();
    return letters.join('') + tail;
}
export function freeName(base, taken) {
    const names = new Set(taken.map(name => String(name).toLowerCase()));
    for (let n = 0; ; n++) { const name = n ? `${base} (${n})` : base; if (!names.has(name.toLowerCase())) return name; }
}

/** The requests to the Tavern: the list of chats, one chat, a new copy. */
export function chatFiles({ ctx, fetchImpl = fetch }) {
    const character = ctx.groupId ? null : ctx.characters?.[ctx.characterId];
    const ask = async (path, body) => {
        const response = await fetchImpl(path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: ctx.getRequestHeaders(), body: typeof body === 'string' ? body : JSON.stringify(body) });
        if (!response.ok) throw new Error('Таверна ответила ошибкой ' + response.status + '.');
        return response;
    };
    const read = async name => {
        const rows = await (character
            ? await ask('/api/chats/get', { ch_name: character.name, file_name: name, avatar_url: character.avatar })
            : await ask('/api/chats/group/get', { id: name })).json();
        return Array.isArray(rows) ? rows : [];
    };
    const names = async () => {
        const list = await (await ask('/api/characters/chats', { avatar_url: character.avatar, simple: true })).json();
        if (!list || typeof list !== 'object' || list.error) throw new Error('Не пришёл список чатов.');
        return Object.values(list).map(row => String(row?.file_name || '').replace(/\.jsonl$/i, '')).filter(Boolean);
    };
    const write = (name, lines) => ask('/api/chats/save', '{"ch_name":' + JSON.stringify(character.name) + ',"file_name":' + JSON.stringify(name)
        + ',"avatar_url":' + JSON.stringify(character.avatar) + ',"force":true,"chat":[' + lines.join(',') + ']}');
    const drop = name => ask('/api/chats/delete', { avatar_url: character.avatar, chatfile: name + '.jsonl' });
    return { character, read, names, write, drop };
}

/** The copy that has just been made is of no use: it must not fill the device. Returns the words for the player if it is still there. */
export async function dropCopy(files, name) {
    try { await files.drop(name); return ''; }
    catch (error) { console.warn('[SP Imagen] the spare copy is still there', error); return ' В списке чатов могла остаться лишняя копия «' + name + '», её можно удалить.'; }
}

/** A copy beside the chat, read back from the disk and compared line by line. Any doubt is an error. */
export async function makeCopy(files, chatId, lines) {
    const name = freeName(copyName(chatId), await files.names());
    try {
        await files.write(name, lines);
        const rows = await files.read(name);
        if (rows.length !== lines.length || rows.some((row, at) => JSON.stringify(row) !== lines[at])) throw new Error('Копия «' + name + '» записалась с ошибкой.');
        if (!(await files.names()).includes(name)) throw new Error('Копии «' + name + '» нет в списке чатов.');
    } catch (error) { throw new Error(String(error?.message || error).replace(/[.!?]?$/, '.') + await dropCopy(files, name)); }
    return name;
}

const print = message => JSON.stringify([message?.mes, message?.swipes?.length ?? 0, homesOf(message).map(extra => [hasScene(extra), repeats(extra), Boolean(extra[DRAFT_FIELD])])]);
/**
 * The Tavern waits only a second for a save that is already going and then gives up without a word,
 * so the chat is read back until it is the one in the memory.
 */
export async function saveSurely({ getContext, files, chatId, tries = 6, wait = ms => new Promise(done => setTimeout(done, ms)) }) {
    // A chat that is read anew is empty for a while under the same name. Saved then, it would take the place of the whole story.
    const posts = [...getContext().chat];
    const inPlace = now => now.chatId === chatId && posts.length > 0 && now.chat.length === posts.length && now.chat.every((post, at) => post === posts[at]);
    for (let attempt = 0; attempt < tries; attempt++) {
        const ctx = getContext();
        if (!inPlace(ctx)) return false;
        const expected = ctx.chat.map(print);
        try {
            await ctx.saveChat();
            const rows = (await files.read(chatId)).slice(1);
            if (!inPlace(getContext())) return false;
            if (rows.length === expected.length && rows.every((row, at) => print(row) === expected[at])) return true;
        } catch (error) { console.warn('[SP Imagen] the cleaned chat is not on the disk yet', error); }
        if (attempt < tries - 1) await wait(1500);
    }
    return false;
}

/** The copies of the drafts in the browser: left there, they would come back at the next look at the post. Returns how to put them back. */
export function forgetDrafts(ctx, indexes) {
    const back = indexes.map(index => forgetPostDraft(ctx, index));
    return () => { for (const put of back) put?.(); };
}
