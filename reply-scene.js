// The scene of a picture written by the chat model itself, in the same answer as its reply: no request of its own.
// The model puts it into a hidden comment after the reply. Here are the words it is asked with, the reading of the
// answer and the order of the steps. No requests to a model and no windows.
import { wantsPicture } from './quick-mode.js';
import { parseDirectorJson } from './experimental-director.js';

export const SCENE_TAG = 'sp_scene';
const SCHEMA = 'sp-imagen-slots-v1', TASK = '=== ILLUSTRATION TASK ===';
const COMMENT = /<!--\s*sp_scene\b[ \t:]*([\s\S]*?)(-->|$)/giu;
// Broken off in the middle of its opening: "<!--sp_sc". An unclosed comment without a word says nothing to anybody.
const STUMP = new RegExp('<!--\\s*' + [...SCENE_TAG].reduceRight((rest, letter) => '(?:' + letter + rest + ')?', '') + '$', 'iu');
const BARE = /\{\s*"(?:review|schema)"\s*:/gu;

/** Where a JSON object ends, with quoted braces left alone. -1: it was cut off. */
function objectEnd(text, from) {
    let depth = 0, quoted = false;
    for (let i = from; i < text.length; i++) {
        const c = text[i];
        if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
        if (c === '"') quoted = true;
        else if (c === '{') depth++;
        else if (c === '}' && !--depth) return i + 1;
    }
    return -1;
}
/** Every hidden scene of a reply. Some models forget the comment and print the answer itself: that is found by its schema. */
function findScenes(text) {
    const found = [];
    for (const match of text.matchAll(COMMENT)) found.push({ from: match.index, to: match.index + match[0].length, raw: match[1].trim(), whole: match[2] === '-->' });
    const stump = found.length ? -1 : text.search(STUMP);
    if (stump >= 0) return [{ from: stump, to: text.length, raw: '', whole: false }];
    if (found.length || !text.includes(SCHEMA)) return found;
    for (const match of text.matchAll(BARE)) {
        const last = found.at(-1);
        if (last && match.index < last.to) continue;
        const end = objectEnd(text, match.index), to = end < 0 ? text.length : end, raw = text.slice(match.index, to);
        if (raw.includes(SCHEMA)) found.push({ from: match.index, to, raw, whole: end >= 0 });
    }
    return found;
}
/** The fence or the tag a model has put around the scene goes with it. */
const around = (text, { from, to }) => {
    const before = text.slice(0, from).match(/(?:<sp_scene>|```[a-z]*)\s*$/iu), after = text.slice(to).match(/^\s*(?:<\/sp_scene>|```)/iu);
    return { from: from - (before?.[0].length || 0), to: to + (after?.[0].length || 0) };
};

/** `scene`: null when there is none, otherwise the answer and whether it came to its end. */
export function takeScene(value) {
    const text = String(value ?? ''), found = findScenes(text);
    if (!found.length) return { text, scene: null, seen: false };
    let rest = '', at = 0;
    for (const one of found) { const { from, to } = around(text, one); if (from < at) continue; rest += text.slice(at, from).trimEnd(); at = to; }
    const tail = text.slice(at), last = found.at(-1);
    return {
        text: tail.trim() ? rest + (/^\s*[\r\n]/u.test(tail) ? '\n\n' : ' ') + tail.trim() : rest,
        // A comment that was not closed, and an answer without one, were on the screen: the post has to be drawn anew.
        seen: found.some(one => !one.whole || text[one.from] === '{' || around(text, one).from < one.from),
        scene: last.raw ? { raw: last.raw, whole: last.whole } : null,
    };
}
export const stripScene = value => { const text = String(value ?? ''); return text.includes(SCENE_TAG) || text.includes(SCHEMA) || STUMP.test(text) ? takeScene(text).text : text; };

const OPENING = /<!--\s*sp_scene\b/iu;
// The opening comes letter by letter: "<!--sp_sc" is on its way to it.
const COMING = new RegExp('<(?:!(?:-(?:-\\s*' + [...SCENE_TAG].reduceRight((rest, letter) => '(?:' + letter + rest + ')?', '') + ')?)?)?$', 'iu');
/** While the reply is being written its hidden part is not closed yet and stands on the screen as text. It is cut out of what is shown. */
export function trimShown(root) {
    const walker = root.ownerDocument.createTreeWalker(root, 4), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const end = nodes.findLastIndex(node => node.data.trim());
    for (const [i, node] of nodes.entries()) {
        const at = node.data.search(OPENING), cut = at < 0 && i === end ? node.data.search(COMING) : at;
        if (cut < 0) continue;
        node.data = node.data.slice(0, cut);
        for (const later of nodes.slice(i + 1)) later.data = '';
        return true;
    }
    return false;
}

/** The chat as it will be when the reply has come. The words of the reply are not known yet. */
function chatWithReply(chat, type) {
    const last = chat.at(-1);
    if (type === 'swipe' || ['continue', 'append', 'appendFinal'].includes(type)) return chat;
    const stand = type === 'regenerate' && last && !last.is_user ? chat.slice(0, -1) : [...chat];
    // The words of the player are not in the chat yet; in an empty one they will be the first post.
    if (!stand.length) stand.push({ is_user: true, mes: '-', extra: {} });
    return [...stand, { mes: '-', extra: {} }];
}
/** Whether this reply will get a picture by the settings of the player. With words of the player only the reply itself will tell. */
export function willWantPicture(chat, type, auto) {
    if (!auto || auto.mode === 'off' || auto.scene !== 'reply' || !Array.isArray(chat)) return false;
    const next = chatWithReply(chat, type), seen = auto.when === 'word' ? auto.words.split(/[,;\n]/u).find(word => word.trim()) || '' : '-';
    return Boolean(seen) && wantsPicture(next, next.length - 1, type, auto, seen);
}

/** What the chat model is told. `messages`: the task exactly as the director would get it. */
export function sceneTask(messages, { when = 'every', words = '' } = {}) {
    const text = role => messages.filter(message => message.role === role).map(message => message.content).join('\n\n');
    const list = words.split(/[,;\n]/u).map(word => word.trim()).filter(Boolean);
    const only = when === 'word' && list.length ? ' Add it only if your reply contains at least one of these words or a form of it: ' + list.join(', ') + '. Otherwise add nothing.' : '';
    return {
        task: '[SECOND TASK, OUTSIDE OF THE STORY]\n'
            + 'First write your reply exactly as you would write it without this task: the same language, style, length and format, with every block that other instructions ask for. Never mention this task in it. '
            + 'Then, as the very last thing of the answer, add one hidden comment:\n<!--' + SCENE_TAG + '\nTHE ANSWER OF THE ILLUSTRATION TASK\n-->\n'
            + 'A program takes the comment out before the user reads the reply.' + only + ' Put nothing but the answer into it: no code fence, no explanations, and never write --> inside. '
            + 'Below, RP POSTS are the latest messages of this chat together with the reply you have just written. Illustrate a moment of this new reply.\n\n'
            + TASK + '\n' + text('system') + '\n\n=== DATA OF THE ILLUSTRATION TASK ===\n' + text('user') + '\n=== END OF THE ILLUSTRATION TASK ===',
        reminder: '[Write the reply as usual. After it, as the very last thing, add the hidden comment <!--' + SCENE_TAG + ' … --> with the answer of the ILLUSTRATION TASK.' + (only ? ' Only if the reply contains one of the words named there.' : '') + ']',
    };
}

/**
 * Somebody of the library has come into the story in this very reply: when the model was asked, their card was not at hand,
 * so it wrote the looks itself. The card goes before that.
 */
export function dressScene(raw, visibility, viewOf = () => '') {
    if (!visibility?.size) return raw;
    let data;
    try { data = parseDirectorJson(raw).data; } catch { return raw; } // whoever reads it next tells what is wrong
    if (!Array.isArray(data?.characters)) return raw;
    const key = name => String(name ?? '').normalize('NFKC').toLowerCase().replace(/ё/gu, 'е').trim();
    let changed = false;
    for (const actor of data.characters) {
        const looks = typeof actor?.appearance === 'string' ? actor.appearance : '';
        if (!actor || /\[\[NESS_(?:VIS|SKIN):/u.test(looks)) continue;
        const [id, record] = [...visibility].find(([, one]) => [one.name, one.promptName, ...(one.aliases || [])].some(name => name && key(name) === key(actor.name))) || [];
        if (!record || record.described && looks.trim()) continue;
        if (record.described) actor.appearance = record.base;
        else actor.appearance = '[[NESS_VIS:' + id + ':' + (viewOf(actor.frame) || viewOf(data.frame) || 'full_front') + ']]';
        changed = true;
    }
    return changed ? JSON.stringify(data) : raw;
}

/** Takes the scenes out of every variant of a post. Says whether there was anything to take. */
export function cleanPost(message) {
    if (!message || message.is_user) return false;
    let found = false;
    const text = stripScene(message.mes);
    if (text !== String(message.mes ?? '')) { message.mes = text; found = true; }
    if (Array.isArray(message.swipes)) for (const [i, one] of message.swipes.entries()) {
        if (typeof one !== 'string') continue;
        const clean = stripScene(one);
        if (clean !== one) { message.swipes[i] = clean; found = true; }
    }
    return found;
}

/**
 * The order of the steps around one reply. `prepare({ type, chat })` builds the task out of the chat as it is now, `setPrompt(task, reminder)`
 * hands it to SillyTavern (empty strings: nothing), `watch(what)`: 'reply' is being written, now its hidden 'scene', or false.
 */
export function createReplyScene({ settings, getContext, prepare, setPrompt, watch = () => {}, redraw = () => {}, onError = () => {} }) {
    let asked = null, words = null, quiet = false, turn = 0;
    // What is shown meanwhile must never break the scene itself.
    const show = what => { try { watch(what); } catch (error) { onError(error); } };
    const ready = new WeakMap();
    const say = value => { try { setPrompt(value?.task || '', value?.reminder || ''); } catch (error) { onError(error); } };
    const over = () => { asked = null; words = null; say(null); show(false); };
    return {
        /** Before a request of SillyTavern is put together. */
        async before(type, dryRun) {
            if (dryRun) return;
            // Another extension asks something of its own in between: it must not get the task, the reply still does.
            if (['quiet', 'impersonate'].includes(type)) { quiet = Boolean(asked); say(null); return; }
            over(); quiet = false;
            const mine = ++turn, { chat, chatId } = getContext(), auto = settings();
            if (!willWantPicture(chat, type, auto)) return;
            let result;
            try { result = await prepare({ type, chat, chatId, auto }); }
            catch (error) { onError(error); result = { error }; }
            if (mine !== turn || getContext().chat !== chat || getContext().chatId !== chatId) return;
            asked = { ...result, chat, chatId, from: chat.length - 1 };
            if (!result.error) { words = sceneTask(result.messages, auto); say(words); }
        },
        /** What goes to the model in the end. With a small context the task is left out silently: then the reminder of it must go too. */
        sent(prompt) {
            // A request of another extension in between has no task on purpose.
            if (!asked || !words || quiet) return prompt;
            const list = Array.isArray(prompt), whole = list ? prompt.some(message => typeof message?.content === 'string' && message.content.includes(TASK)) : String(prompt).includes(TASK);
            if (whole) return prompt;
            asked.error = Error('задание не поместилось в контекст модели, увеличь «Размер контекста» в настройках самой Таверны');
            const { reminder } = words;
            if (!list) return String(prompt).replace(reminder, () => '');
            for (const message of prompt) if (typeof message?.content === 'string' && message.content.includes(reminder)) message.content = message.content.replace(reminder, () => '').trim();
            for (let i = prompt.length - 1; i >= 0; i--) if (prompt[i].role === 'system' && prompt[i].content === '') prompt.splice(i, 1);
            return prompt;
        },
        /** While the reply is being written. */
        streaming(text) { if (asked && !asked.error) show(OPENING.test(String(text)) ? 'scene' : 'reply'); },
        /** The reply is here: the scene leaves the text before anybody shows or saves it. */
        received(index) {
            const { chat, chatId } = getContext(), message = chat?.[Number(index)];
            if (!message || message.is_user) return;
            const { scene, seen } = takeScene(message.mes);
            if (cleanPost(message) && seen) redraw(Number(index), message);
            if (!asked || asked.chat !== chat || asked.chatId !== chatId || Number(index) < asked.from) return;
            const { messages, chat: _, chatId: __, from, ...rest } = asked;
            ready.set(message, { ...rest, scene, swipe: Number(message.swipe_id) || 0 });
            over();
        },
        /** SillyTavern has finished or was stopped. With streaming this is told before the reply itself, so what was asked stays until the reply or the next request. */
        ended() {
            if (quiet) { quiet = false; if (words) say(words); return; }
            words = null; say(null); show(false);
        },
        /**
         * A reply that broke off is not always reported, and with several variants at once the others are added after the first one is told.
         * Whatever is left of a scene in the last post goes. True: the chat has to be saved again.
         */
        tidy() {
            const { chat } = getContext(), index = (chat?.length || 0) - 1, message = chat?.[index];
            if (!cleanPost(message)) return false;
            redraw(index, message);
            return true;
        },
        forget() { turn++; quiet = false; over(); },
        /** What came with this reply, once. Null: nobody asked for a scene. */
        take(message) {
            const kept = ready.get(message);
            ready.delete(message);
            return kept && kept.swipe === (Number(message.swipe_id) || 0) ? kept : null;
        },
    };
}
