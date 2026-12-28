// One text request per picture, and pictures right after a reply.
// Only rules live here: no requests, no windows, nothing is saved.
import { normalizeCoverage, partitionRegionalAppearance } from './wardrobe-state.js';
import { parseDirectorJson } from './experimental-director.js';

export const AUTO_MARK = 'sp_imagen_auto';
const oneOf = (value, allowed) => allowed.includes(value) ? value : allowed[0];

/** Off by default: every picture is paid by the player. */
export function normalizeQuickMode(raw) {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, auto = source.auto && typeof source.auto === 'object' ? source.auto : {};
    const every = Math.floor(Number(auto.every));
    return {
        oneRequest: source.oneRequest === true,
        // Who is in the picture of the ✧ button: the director by the posts, or only those who are ticked in the window.
        openCast: source.openCast !== false,
        auto: {
            mode: oneOf(auto.mode, ['off', 'ask', 'draw']),
            // Who writes the scene: the director in a request of its own, or the chat model at the end of its reply.
            scene: oneOf(auto.scene, ['apart', 'reply']),
            when: oneOf(auto.when, ['every', 'word']),
            every: Number.isSafeInteger(every) && every >= 1 ? every : 1,
            words: typeof auto.words === 'string' ? auto.words : '',
            swipes: auto.swipes === true,
            npcs: auto.npcs !== false,
            kind: typeof auto.kind === 'string' ? auto.kind : '',
        },
    };
}

const plain = text => String(text || '').normalize('NFKC').toLowerCase().replace(/ё/g, 'е');
export const quickWords = text => String(text || '').split(/[,;\n]/).map(word => plain(word).trim()).filter(Boolean);
export const hasQuickWord = (text, words) => { const where = plain(text); return quickWords(words).some(word => where.includes(word)); };

/** SillyTavern copies the notes of a reply to its next swipe, so the mark remembers which variant it was made for. */
export const markOf = message => (Number(message?.swipe_id) || 0) + 1;
export const markPicture = message => { (message.extra ||= {})[AUTO_MARK] = markOf(message); };
const isReply = (message, index) => Boolean(message) && index > 0 && !message.is_user && !message.is_system;
/** Replies since the last picture that was started by itself. The chat remembers it, not the open page. */
export function repliesSincePicture(chat, index) {
    let count = 0;
    for (let i = index; i > 0; i--) {
        if (!isReply(chat[i], i)) continue;
        if (chat[i].extra?.[AUTO_MARK]) break;
        count++;
    }
    return count;
}

/** `type`: how SillyTavern names this reply (normal, swipe, regenerate, continue…). */
/** `seen`: the reply as the player reads it. Words hidden in the markup do not order anything. */
export function wantsPicture(chat, index, type, auto, seen = null) {
    const message = chat?.[index], text = String(seen ?? message?.mes ?? '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/?[a-z][^<>]*>/giu, ' ').trim();
    if (!auto || auto.mode === 'off' || !isReply(message, index) || !text || text === '...') return false;
    if (['first_message', 'extension', 'impersonate', 'quiet', 'command'].includes(type)) return false;
    if (type === 'swipe' && !auto.swipes) return false;
    const mark = message.extra?.[AUTO_MARK];
    if (mark === markOf(message)) return false; // the reply was only continued
    if (mark && !auto.swipes) return false; // another variant, even when it is only continued
    if (chat[index + 1]?.extra?.tool_invocations) return false; // half of an answer: the model went to use a tool
    if (auto.when === 'word') return hasQuickWord(text, auto.words);
    // Another variant of a reply that already had its picture gets one too.
    return Boolean(mark) || repliesSincePicture(chat, index) >= auto.every;
}

/** What the current choice costs, in one sentence. */
export function describeAuto(auto, { group = false } = {}) {
    if (auto.mode === 'off') return 'Сейчас выключено: картинка начинается, только когда нажмёшь ✧ под постом.';
    if (auto.when === 'word' && !quickWords(auto.words).length) return 'Пока не вписано ни одного слова, само ничего не начнётся.';
    const n = auto.every, tail = n % 10, teen = n % 100 > 10 && n % 100 < 20;
    const when = auto.when === 'word'
        ? 'Когда в ответе встретится одно из слов'
        : n === 1 ? 'После каждого ответа' : 'Раз в ' + n + ' ' + (teen || tail === 0 || tail > 4 ? 'ответов' : tail === 1 ? 'ответ' : 'ответа');
    const price = auto.scene === 'reply' ? 'отдельного запроса нет, сцена приходит вместе с ответом' : '1 запрос режиссёру сверх самого ответа';
    return when + ': ' + price + (auto.mode === 'draw' ? (auto.scene === 'reply' ? ', и сразу 1 платная картинка.' : ' и сразу 1 платная картинка.') : '. Картинка закажется, только когда нажмёшь «Генерировать».')
        + (group ? ' Сейчас открыта группа: ответ каждого персонажа считается отдельно.' : '');
}

const FORMAT = 'ANSWER FORMAT ADDITION (required, not an example): put one more top-level field first in the same JSON object, before "schema", although the schema and the SAMPLE do not show it. All other fields that were asked for stay. "review":{"mood":"MOOD","rating":"sfw or nsfw","coverage":[{"name":"exact character name","upper":"covered, uncovered or unknown","lower":"covered, uncovered or unknown"}]}. Return one JSON object only.';

/** What is added to the director's instructions when no separate request chooses the composition. */
export function oneRequestRule({ guidance, structured, pickMood, rating }) {
    if (!structured) return pickMood ? '\n\nCOMPOSITION CHOICE: silently choose the ONE category of COMPOSITION CATALOGUE that fits the depicted moment and use only its techniques in the prompt, nothing from the other categories. User wishes in COMPOSITION WISHES have priority. Never write the category name or this choice in the answer.' : '';
    return '\n\n' + String(guidance || '').trim() + '\n'
        + (pickMood ? 'MOOD: the exact name of the ONE category of COMPOSITION CATALOGUE that fits the depicted moment, or NONE. Choose it before you write. Apply the techniques of this one category in opening and scene, and take no framing, angle or light from the other categories. User wishes in COMPOSITION WISHES have priority over the catalogue.'
            : 'MOOD: "NONE". The composition is already chosen in COMPOSITION WISHES.')
        + (rating ? ' The user has already decided the rating: ' + rating + '. Repeat it.' : '') + '\n' + FORMAT;
}
export const catalogueText = catalog => Object.entries(catalog || {}).map(([name, techniques]) => name + ': ' + techniques).join('\n');

/** A missing or broken choice never spoils a paid answer: the caller goes on with what the code found itself. */
export function readDirectorReview(raw, catalog = {}) {
    let review;
    try { review = parseDirectorJson(raw).data?.review; } catch { return null; }
    if (!review || typeof review !== 'object' || Array.isArray(review)) return null;
    const mood = String(review.mood ?? '').trim(), known = Object.keys(catalog).find(name => plain(name) === plain(mood)) || '';
    const rating = String(review.rating ?? '').trim().toLowerCase();
    return {
        mood: known,
        rating: ['sfw', 'nsfw'].includes(rating) ? rating : null,
        coverage: (Array.isArray(review.coverage) ? review.coverage : []).filter(row => typeof row?.name === 'string' && row.name.trim()).map(row => ({ name: row.name.trim(), ...normalizeCoverage({ upper: String(row.upper ?? '').trim().toLowerCase(), lower: String(row.lower ?? '').trim().toLowerCase() }) })),
    };
}

/** The choice of the player, then what the director saw in the scene, then what the clothes say. */
export function settleCoverage(row, seen) {
    const result = normalizeCoverage(row?.automatic || row?.coverage), observed = normalizeCoverage(seen);
    for (const part of ['upper', 'lower']) {
        if (observed[part] !== 'unknown') result[part] = observed[part];
        if (['covered', 'uncovered'].includes(row?.manual?.[part])) result[part] = row.manual[part];
    }
    return result;
}

/** Everything the library could show; what is really shown is decided after the answer. */
export const possibleZones = entry => partitionRegionalAppearance(entry, { upper: 'uncovered', lower: 'uncovered' }, 'nsfw').regions;
export function settleZones(zones, coverage, mode) {
    if (mode !== 'nsfw') return {};
    return Object.fromEntries(Object.entries(zones || {}).filter(([part]) => (part.startsWith('upper_') ? coverage.upper : coverage.lower) !== 'covered'));
}

/** With one request nobody looks for people before the director, so it does that itself. `limit`: how many the image service takes. */
export const openCastRule = (limit = 16) => '\n\nCAST OF THIS PICTURE\n' + [
    'You decide who is in this picture and how many people it shows. Nobody has prepared a list of participants. Read RP POSTS yourself and find everybody who is physically present at the depicted moment, named or unnamed, also the people the library does not know. Then show those the moment needs: one person, a pair or the whole group. Do not leave out a present person who acts, speaks, touches somebody or is touched at that moment. At most ' + limit + ' characters.',
    'LIBRARY CAST lists library characters the scene may need. It is not a list of who is present and it is not a limit: show only those physically present at the depicted moment, using exactly the supplied names. If it says that the user asks to show somebody, prefer a moment where they are present; if the posts do not name them, include them when the scene logically supports their presence.',
    'PEOPLE OUTSIDE THE LIBRARY may be shown only if the posts establish them as physically present at that moment. Each of them is a separate character entry like all others. name: their name from the posts in Latin letters, or a short English role label. appearance: first every look the posts establish, in English. The posts often leave the rest open, and only for these people, as an exception to the ban on invented traits, complete it with a few plain visible traits that suit the story: age, build, hair, face. Never contradict the posts. wardrobe: the clothes from the posts or CURRENT WARDROBE; if there are none, two to five plain garments that suit the situation, unless the posts establish that the person is undressed. Never use NESS_VIS or NESS_SKIN markers for them.',
    'CONFIRMED NPC APPEARANCE AND CLOTHING, when supplied, tells how these people look and overrides the looks you would choose. It is not proof that they are present.',
    'USER-EXCLUDED NPCS, when supplied, are people the user has taken out of this picture. Do not show them or refer to them in any field, and choose a crop or a moment that works without them.',
    'Do not invent participants. Never add a person who is only mentioned, remembered, written to or heard, and do not add lettering with their names. Spoken lines stay as they are. A person who is present but not drawn is not the viewer, unless a POV picture is asked for.',
].join('\n');
