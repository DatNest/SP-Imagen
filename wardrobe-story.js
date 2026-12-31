// What the story does to the clothes. The role-play model leaves a hidden line in its reply:
//   <!--[wear: Mira | white shirt | torn left sleeve]-->
// Nothing is copied out of the chat: the state is read from the messages every time, so a swipe,
// an edit or a deleted message takes its changes back by itself.
// Pure rules only: no DOM, no network, no SillyTavern globals.
import { characterNameKeys, normalizeCharacterName } from './character-identity.js';
import { wardrobeCoverage } from './wardrobe-state.js';
import { absent, isBare, isBodyPart, isFaint, isNothing, isSkin, nothingOf } from './nothing-on.js';
import { cosmeticOf, isOwnSlot, isPaint, isPaintSlot, offStand, paintKind, placeOf } from './wardrobe-paint.js';
import { spaced } from './spacer.js';
import { stripPlaces } from './place-story.js';

export const OUTER = /(?:jacket|coat|parka|blazer|cloak|пальто|куртк|пиджак|плащ|шуб|пухов)/iu;
export const SHOES = /(?:shoe|boot|sneaker|sandal|slipper|loafer|heels|туфл|ботин|кроссов|сапог|сандал|тапо)/iu;
const UNDER = /(?:\bbras?\b|bralette|panties|\bbriefs\b|boxers|stocking|\btights\b|\bsocks?\b|lingerie|бюстгал|лифчик|трус|чулк|колгот|носк|бель[её])/iu;
/** Without a regular expression: on a long row of dots in the middle of a text it would count them again and again. */
const trimOf = (text, edge) => {
    let from = 0, to = text.length;
    while (from < to && edge.includes(text[from])) from++;
    while (to > from && edge.includes(text[to - 1])) to--;
    return text.slice(from, to);
};

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fold = normalizeCharacterName;

/** "|" separates characters in an image prompt and a line break separates people in the review. */
export function cleanPieceText(value) {
    const raw = String(value ?? '').replace(/\s+/g, ' ').trim();
    // An unclosed bracket would glue this garment to the next one in the wardrobe record.
    const paired = [['(', ')'], ['[', ']'], ['{', '}']].every(([open, close]) => raw.split(open).length === raw.split(close).length);
    return trimOf((paired ? raw : raw.replace(/[()[\]{}]/g, ' ')).replace(/\|+/g, ' ').replace(/\s+/g, ' '), ' ,;.');
}
/** A condition is written in brackets after the garment, so it may not hold brackets or weights itself. */
export function cleanNote(value) {
    return trimOf(String(value ?? '').replace(/[()[\]{}|<>:\r\n\t]+/g, ' ').replace(/\s+/g, ' '), ' ,;.-');
}
// "Black or charcoal T-shirt", "a dress without sleeves": here these words leave no doubt about what kind of thing it is.
// What is not there goes together with its word: "skirt with no top" is a skirt, "no shirt" is no shirt at all.
const DOUBT = /\b(?:no|not|without|except)\b[\s-]+(?:(?:an?|the|any|visible)\s+)?[\w'-]+|\b(?:or|maybe)\b|(?:^|\s)без\s+[а-яё-]+|(?:^|\s)или(?=\s)/giu;
const NIGHT = /p[ay]jama|пижам/iu, NIGHT_TOP = /\b(?:tops?|shirts?|t-shirts?)\b|рубаш|футболк|кофт|майк/iu, NIGHT_BOTTOM = /\b(?:pants|trousers|shorts|bottoms)\b|штан|брюк|шорт/iu;
// Garments the review of the wardrobe knows nothing about.
const MORE = [
    ['full', /\b(?:sundress(?:es)?|minidress(?:es)?|night(?:gown|dress|ie)s?|rompers?|playsuits?|bathrobes?|dungarees|catsuits?|pinafores?|sar(?:i|ee)s?)\b|сарафан|ночнушк/iu],
    ['top', /\b(?:sweatshirts?|pullovers?|jumpers?|tees?|camisoles?|polos?|henleys?|waistcoats?)\b|толстовк|худи|водолазк|свитшот|лонгслив|(?:^|[^а-яё])топ(?![а-яё])/iu],
    ['bottom', /\b(?:sweatpants|joggers|chinos|slacks|culottes|breeches|bottoms|miniskirts?)\b|джоггер|лосин|бридж/iu],
];
export function guessSlot(text) {
    const paint = paintKind(text);
    if (paint) return paint;
    if (NIGHT.test(text) && NIGHT_TOP.test(text) !== NIGHT_BOTTOM.test(text)) return NIGHT_TOP.test(text) ? 'top' : 'bottom';
    // A towel round the hips is a bottom, one on the head is a hat; wrapped round the body it is a whole outfit.
    if (/\btowel|полотенц/iu.test(text) && /\b(?:hips?|waist|loins|groin)\b|бёдр|бедр|бедер|бёдер|пояс|тали/iu.test(text)) return 'bottom';
    if (/\btowel|полотенц/iu.test(text) && /\b(?:head|hair|turban)\b|голов|волос|тюрбан/iu.test(text)) return 'head';
    if (/(?:p[ay]jama|\btowel|kimono|пижам|полотенц|кимоно)/iu.test(text)) return 'full';
    if (SHOES.test(String(text).replace(/\bboot[- ]?cut\b/gi, ' '))) return 'shoes';
    if (UNDER.test(text)) return 'under';
    if (OUTER.test(text)) return 'outer';
    const { upper, lower } = wardrobeCoverage(String(text).replace(DOUBT, ' ').replace(/\s+/g, ' ').trim());
    return upper === 'covered' ? lower === 'covered' ? 'full' : 'top' : lower === 'covered' ? 'bottom' : MORE.find(([, words]) => words.test(text))?.[0] || 'acc';
}

// The hidden line -------------------------------------------------------------

// Tolerant on purpose: spaces, no square brackets, several rows in one comment, and a comment without
// its end ("trim incomplete sentences" cuts everything after the last bracket). Never crosses a line otherwise.
const OPEN = /<!--(?=\s*\[?\s*wear\s*:)/gi;
const CUT = /<!--\s*(?:\[?\s*wear\s*:[^\r\n]*?(?=\]|-->|[\r\n]|$)\]?\s*)+(?:-->)?/iy;
const ROW_START = /^\s*\[?\s*wear\s*:/i;
// "$$" and the blanks that only look like spaces are spaces here: spacer.js.
const mayHold = text => text.includes('<!--') && /wear\s*:/i.test(spaced(text));

/** Hidden lines of a text: [{ start, end, rows }]. */
function findMarks(text) {
    const found = [];
    for (const { index } of text.matchAll(OPEN)) {
        if (found.length && index < found.at(-1).end) continue;
        const close = text.indexOf('-->', index), inside = close < 0 ? '' : text.slice(index + 4, close);
        // A closed comment is taken whole, so brackets inside a garment do not cut it.
        if (inside && !inside.includes('<!--') && inside.split(/[\r\n]+/).every(line => !line.trim() || ROW_START.test(line) || /^\s*\]\s*$/.test(line))) {
            found.push({ start: index, end: close + 3, rows: inside.split(/[\r\n]+|\](?=\s*\[?\s*wear\s*:)/i).filter(line => ROW_START.test(line)).map(line => {
                const row = line.replace(ROW_START, '').trim();
                return row.endsWith(']') && row.split(']').length > row.split('[').length ? row.slice(0, -1).trim() : row;
            }) });
            continue;
        }
        CUT.lastIndex = index;
        const mark = CUT.exec(text)?.[0];
        if (mark) found.push({ start: index, end: index + mark.length, rows: [...mark.matchAll(/wear\s*:([^\r\n]*?)(?=\]|-->|[\r\n]|$)/gi)].map(match => match[1].trim()) });
    }
    return found;
}

/** The hidden lines about the clothes and about the place: nobody reads either of them. */
export function stripWear(text) {
    const raw = stripPlaces(text);
    if (!mayHold(raw)) return raw;
    // Only the lines themselves and the gap before them: blank lines of the author stay as they are.
    let out = '', from = 0;
    for (const { start, end } of findMarks(spaced(raw))) {
        const before = raw.slice(from, start), kept = before.trimEnd();
        const broken = /[\r\n]/.test(before.slice(kept.length) + raw.slice(start, end));
        out += kept + (broken && /\S/.test(raw[end] || ' ') ? '\n' : '');
        from = end;
    }
    return from ? out + raw.slice(from) : raw;
}

const WORDS = [
    ['off', /^(?:off|taken off|removed|undressed|снят[аоы]?|снял[аи]?)(?:\s+(?:completely|entirely|полностью|совсем))?(?:\s*[,.;(].*|\s+[-—–]\s.*)?$/i],
    ['on', /^(?:on|put on|put back on|worn|надет[аоы]?|надел[аи]?)(?:\s+(?:again|снова|обратно))?$/i],
    ['ok', /^(?:ok|okay|fine|normal|back to normal|repaired|clean|dry|как новая|в порядке|цел(?:ая|ый|ое|ые))$/i],
];
const NEW = /^(?:new|new (?:outfit|clothes)|changed|нов(?:ое|ый|ая|ые)|новый (?:образ|наряд)|новая одежда)$/i;
const BARE = /^(?:(?:completely|fully|totally|entirely|stark|полностью|совсем|совершенно|абсолютно)\s+)?(?:nothing|none|naked|nude|undressed|unclothed|no clothes|no clothing|ничего|без одежды|обнаж[её]н[аоы]?|раздет[аоы]?|гол(?:ая|ый))$/i;
const EVERYTHING = /^(?:everything|all|all (?:the )?clothes|вс[её]|вся одежда)$/i;

function splitGarments(text) {
    const out = [];
    let depth = 0, part = '';
    for (const char of text) {
        if ('([{'.includes(char)) depth++;
        else if (')]}'.includes(char)) depth = Math.max(0, depth - 1);
        if (!depth && /[,;]/.test(char)) { out.push(part); part = ''; } else part += char;
    }
    return [...out, part].map(text => cleanPieceText(text)).filter(Boolean);
}
/** The whole face or the whole head of hair is named instead of one lipstick. */
const FACE_WORDS = [
    ['hair', /^(?:(?:the |her |his |their )?(?:hair|hair ?(?:style|do|cut))|волосы|прич[её]ска|укладка)$/i],
    ['makeup', /^(?:(?:the |her |his |their )?(?:(?:all )?make-?up|face)|макияж|мейк(?:ап)?|лицо)$/i],
    ['nails', /^(?:(?:the |her |his |their )?(?:(?:(?:false|fake|artificial|press[ -]?on|stick[ -]?on|glue[ -]?on) )?(?:(?:finger[ -]?)?nails|nail[ -]?tips)|press[ -]?ons|nail polish|manicure)|(?:накладные )?ногти|типсы|маникюр|лак)$/i],
];
/** Which thing a condition of the whole make-up is about. */
const SMUDGES = [[/lip|помад|губ/i, /\blip|помад|губ/i], [/mascara|eye|tear|cry|туш|глаз|сл[её]з|плак|стрелк/i, /mascara|liner|lash|shadow|туш|стрелк|подводк|ресниц|тен/i]];
/** "Now wet" is a condition, "new braid" and "now: a braid" are another hairstyle. */
const ANEW = /^(?:new|нов(?:ое|ый|ая|ые))\s*[:—–-]?\s+(?=\S)|^(?:new|now|теперь|нов(?:ое|ый|ая|ые))\s*[:—–-]\s*(?=\S)/i;
const WASHED = /^(?!.*(?:part(?:ly|ially)|half|almost|nearly|slightly|a (?:little|bit)|on one side|in places|наполовину|частично|немного|почти|слегка|местами|чуть|с одной стороны))(?:(?:(?:washed|wiped)(?: (?:off|away))?|undone|let down|taken down|down|смыт[аоы]?|смыл[аи]?(?:сь)?|смылся|ст[её]р(?:т[аоы]?|ла|ли|лась|лись|ся)?|распущ[а-яё]*|распустил[а-яё]*)(?:[\s,.;(—–-].*)?|(?:gone|none|nothing|нет)(?:\s*[,.;(].*)?)$/i;
const LOOSE = /^(?:let down|taken down|down|распу)/i;
/** Nothing on somebody is not a condition: "wet, no makeup" is wet. */
const noteOf = value => { const parts = splitGarments(value), kept = parts.filter(text => !isNothing(text) && !isFaint(text)); return cleanNote(kept.length === parts.length ? value : kept.join(', ')); };
/** The make-up or the polish itself has gone: "removed", "отсутствует". */
const GONE = /^(?:(?:completely |fully |entirely |полностью |совсем )?(?:removed|absent|missing|taken off|снят[аоы]?|отсутству[а-яё]*))$/i;
/** "Nothing but a towel" is a towel. */
const ONLY = /^(?:(?:wearing )?nothing|naked|nude) (?:but|except(?: for)?)\s+(?:(?:an?|the|her|his) )?(?=\S)/i;
/** Said of the whole person and not of the face. */
const NOBODY = /^(?:bare|none|nothing|нет|ничего)$/i;
/** "No makeup" in a list of new clothes: the event it stands for, null when it says nothing about the face. */
function missingRow(name, text) {
    const found = absent(text) || (nothingOf('nails', text) || nothingOf('makeup', text)) && { kind: /nail|ногт/i.test(text) ? 'nails' : 'makeup', whole: true };
    if (!found || found.kind === 'clothes' || NOBODY.test(text)) return null;
    return found.whole ? { name, kind: 'off', slot: found.kind, note: '' } : { name, kind: 'off', garment: found.thing };
}
function faceRow(name, garment, value) {
    const slot = FACE_WORDS.find(([, test]) => test.test(garment))?.[0];
    if (!slot) return null;
    if (ANEW.test(value)) {
        const said = splitGarments(value.replace(ANEW, '')), things = said.filter(text => !nothingOf(slot, text));
        // "New: no makeup" is a washed face and not a thing with such a name.
        return things.length ? { name, kind: 'face', slot, garments: things } : said.length ? { name, kind: 'off', slot, note: '' } : null;
    }
    const parts = splitGarments(value);
    if (!parts.length) return null;
    // Every word is looked at on its own: "no lipstick" is about the lipstick alone, "hair: no makeup" is about the face.
    const gone = parts.map(text => absent(text) || !NOBODY.test(text) && nothingOf(slot, text) && { kind: slot, whole: true }).filter(Boolean);
    const rest = parts.filter(text => !isNothing(text) && !nothingOf(slot, text) && !isFaint(text) && !/^(?:no(?! longer)|without|без)\s/i.test(text));
    const own = gone.some(one => one.whole && one.kind === slot);
    if (gone.length && !(own && !rest.length)) {
        const others = gone.filter(one => one.kind !== 'clothes' && !(one.whole && one.kind === slot)).map(one => one.whole ? { name, kind: 'off', slot: one.kind, note: '' } : { name, kind: 'off', garment: one.thing });
        // Wet hair without a hairstyle is wet, a wet face without make-up has none.
        const self = own && slot !== 'hair' ? { name, kind: 'off', slot, note: '' } : rest.length ? faceRow(name, garment, rest.join(', ')) : null;
        return [self, ...others].flat().filter(Boolean);
    }
    const word = WASHED.test(value) || GONE.test(value) || parts.every(text => nothingOf(slot, text)) ? 'off' : WORDS.find(([, test]) => test.test(value))?.[0], note = word ? '' : cleanNote(rest.length === parts.length ? value : rest.join(', '));
    return word || note ? { name, kind: word || 'note', slot, note, ...(word === 'off' && LOOSE.test(value) ? { down: true } : {}) } : null;
}
// What open skin takes off. "Bare legs" says nothing for sure: a skirt shows them too.
const SKIN_LOW = /bottomless|waist down|ниже пояса/iu;
const SKIN_FEET = /bare[- ]?foot|\bfeet\b|shoeless|footwear|босиком|босы|босая|босой|ступн|обув/iu;
const SKIN_TOP = /shirtless|topless|bare[- ]?chested|bare[- ]?backed|half[- ]naked|waist|torso|chest|\bback\b|shoulders?|stomach|belly|\babs\b|midriff|upper body|breasts?|торс|груд|спин|плеч|живот|пресс|пояс|топлес/iu;
function skinOff(text) {
    const said = /^(?:no|without|без)\s+(.+)$/iu.exec(text)?.[1];
    const slot = said ? guessSlot(said) : '';
    if (slot && slot !== 'acc') return isPaintSlot(slot) ? [] : [slot];
    if (SKIN_LOW.test(text)) return ['bottom', 'full'];
    if (SKIN_FEET.test(text)) return ['shoes'];
    return SKIN_TOP.test(text) ? ['top', 'full', 'outer'] : [];
}
function parseRow(row) {
    const [name, garment, ...rest] = row.split('|').map(item => item.trim());
    const value = rest.join(' ').replace(/^[\s.]+|[\s.]+$/g, '');
    if (!name || !garment || !value) return null;
    if (NEW.test(garment)) {
        if (BARE.test(value)) return { name, kind: 'bare' };
        // "Bare tattooed torso" among the new clothes only says that there is no top: it hangs nowhere.
        const all = splitGarments(value).map(text => text.replace(ONLY, '')), gone = all.map(text => missingRow(name, text)).filter(Boolean), garments = all.filter(text => !isNothing(text) && !missingRow(name, text) && !isSkin(text));
        const bare = garments.length ? garments.every(text => BARE.test(text)) : all.some(isBare);
        // Only open skin among the new clothes: "new | bare torso" takes off the top, "barefoot" the shoes, the rest stays.
        const skin = bare || garments.length ? [] : [...new Set(all.filter(text => isSkin(text) && !isNothing(text)).flatMap(skinOff))].map(slot => ({ name, kind: 'off', slot, note: '' }));
        return [bare ? { name, kind: 'bare' } : garments.length ? { name, kind: 'change', garments } : null, ...skin, ...gone].filter(Boolean);
    }
    if (isNothing(garment)) return missingRow(name, garment);
    const face = faceRow(name, garment, value);
    if (face) return face;
    // "Heels: no makeup" says nothing about the heels.
    const missing = absent(value);
    if (missing && !isBare(value)) return missingRow(name, value);
    const word = (paintKind(garment) && (WASHED.test(value) || GONE.test(value)) || isBare(value) ? 'off' : '') || WORDS.find(([, test]) => test.test(value))?.[0];
    if (EVERYTHING.test(garment)) {
        if (word === 'off') return { name, kind: 'bare' };
        const note = word ? '' : noteOf(value);
        return word || note ? { name, kind: word || 'note', all: true, note } : null;
    }
    // "Torso | bare" is the same as "bare torso": the top is off, and the torso is no garment. "Back | scratched" stays a note.
    if (isBodyPart(garment) && (word === 'off' || isSkin(garment + ' ' + value))) return skinOff('bare ' + garment).map(slot => ({ name, kind: 'off', slot, note: '' }));
    if (word) return { name, kind: word, garment: cleanPieceText(garment) };
    const note = noteOf(value);
    return note ? { name, kind: 'note', garment: cleanPieceText(garment), note } : null;
}

const read = new WeakMap();
const NOTHING = Object.freeze({ sign: '', events: Object.freeze([]) });
const hashOf = row => { let hash = 5381; for (const char of row) hash = (hash * 33 ^ char.codePointAt(0)) >>> 0; return hash.toString(36); };
/** Hidden messages count too: a long chat is often hidden from the model, but the sleeve is still torn. */
export function wearIn(message) {
    if (!plain(message)) return NOTHING;
    // A swipe that is being written right now still holds the text of the previous one.
    if (Array.isArray(message.swipes) && message.swipe_id >= message.swipes.length) return NOTHING;
    const text = typeof message.mes === 'string' ? message.mes : '';
    const known = read.get(message);
    if (known?.text === text) return known;
    // Most posts are long and say nothing about the clothes: that is remembered too.
    if (!mayHold(text)) { const nothing = { ...NOTHING, text }; read.set(message, nothing); return nothing; }
    // A line about the place in the same comment is not a garment.
    const spoken = spaced(stripPlaces(text)).replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const rows = findMarks(spoken).flatMap(mark => mark.rows);
    // Every event remembers its own line: that is how a line the user has already answered is told from a new one.
    const result = { text, sign: rows.map(hashOf).join('.'), events: rows.flatMap(row => [parseRow(row)].flat().filter(Boolean).map(event => ({ ...event, row: hashOf(row) }))) };
    read.set(message, result);
    return result;
}

// A place in the chat -----------------------------------------------------------

/** "Now", remembered so that it survives deleted messages and a swipe of the last reply. */
export function anchorNow(chat) {
    const i = (chat?.length || 0) - 1;
    return { i, d: dateOf(chat?.[i]), m: wearIn(chat?.[i]).sign };
}
const dateOf = message => String(message?.send_date ?? '');
export const chatDates = chat => (Array.isArray(chat) ? chat : []).map(dateOf);
function locate(at, dates) {
    if (at.i < 0) return -1;
    if (at.i < dates.length && dates[at.i] === at.d) return at.i;
    if (!at.d) return null;
    const before = dates.lastIndexOf(at.d, Math.max(0, at.i)), later = dates.indexOf(at.d, at.i);
    return before >= 0 ? before : later >= 0 ? later : null;
}
/** Tells whether an event in message `index` happened after the remembered place. */
function after(at, dates) {
    if (!plain(at) || !Number.isInteger(at.i)) return () => true;
    let place = locate(at, dates);
    if (place === null) {
        if (at.i >= dates.length) return () => false;
        place = at.i; // the same message with another swipe has another date
    }
    // The same message may get new lines later: another swipe, "continue", an edit by hand.
    const answered = new Set(String(at.m || '').split('.'));
    return (index, row) => index > place || (index === place && !answered.has(row));
}
/**
 * Keeps the remembered places true while it is still known what has happened to the chat.
 * before: dates of the messages before a deletion, null when nothing was deleted. Changes `worn` itself.
 */
export function settleAnchors(worn, chat, before = null) {
    const dates = chatDates(chat);
    let moved = false;
    const settle = (owner, key) => {
        const at = owner?.[key];
        if (!plain(at) || !Number.isInteger(at.i) || at.i < 0) return;
        const place = locate(at, dates);
        if (place === at.i) return;
        let next;
        if (place !== null) next = { ...at, i: place };
        else if (before && at.d && before.includes(at.d)) {
            // The message itself was deleted: the place is now after the nearest earlier one that is left.
            let i = -1;
            for (let old = before.lastIndexOf(at.d) - 1; old >= 0 && i < 0; old--) if (before[old]) i = dates.indexOf(before[old]);
            next = { i, d: i < 0 ? '' : dates[i], m: i < 0 ? '' : wearIn(chat[i]).sign };
        } else next = at.i < dates.length ? { ...at, d: dates[at.i] } : anchorNow(chat);
        owner[key] = next; moved = true;
    };
    for (const entry of Object.values(plain(worn) ? worn : {})) {
        if (!plain(entry)) continue;
        settle(entry, 'at'); settle(entry, 'kept');
        for (const mark of Object.values(plain(entry.marks) ? entry.marks : {})) settle(mark, 'at');
    }
    return moved;
}

// Reading the story ----------------------------------------------------------------

// The model may put a name into another case: "белую рубашку" is still "белая рубашка".
const ENDING = /^([а-я]{2,}?)(?:ая|яя|ую|юю|ое|ее|ый|ий|ой|ые|ие|ых|их|ого|его|ому|ему|ым|им|ей|ом|ем|[аеиоуыьюя])$/u;
const stems = text => fold(text).split(' ').filter(word => word.length > 1).map(word => word.replace(ENDING, '$1').replace(/^([a-z]{3,})s$/, '$1'));
// "black trousers with a leather belt" are trousers: what follows belongs to them.
const headOf = text => fold(text).split(/ (?:with|over|under|and|on|in|с|со|и|под|поверх|над|на|в) /)[0];
/** Shared adjectives are not enough: a black leather jacket is not the black leather boots. */
function sameKind(name, item, strict) {
    const a = headOf(name), b = headOf(item), theirs = stems(b), own = a.split(' ').filter(word => theirs.includes(stems(word)[0]));
    if (!own.length) return false;
    const kind = guessSlot(a), other = guessSlot(b);
    if (kind === other && ['acc', 'makeup', 'nails'].includes(kind)) return theirs.includes(stems(a).at(-1)) || stems(a).includes(theirs.at(-1));
    return (kind === other && !strict) || own.some(word => guessSlot(word) !== 'acc');
}
/** strict: the garment itself must be named, not only something of the same sort. */
export function matchGarment(name, pieces, strict = false) {
    // "Black nails" of the story are the "black fingernails" of the wardrobe.
    const plainly = text => fold(paintKind(text) === 'nails' ? offStand(text) : text).replace(/(^| )типсы(?= |$)/g, '$1ногти').replace(/(^| )finger ?nail(s?)(?= |$)/g, '$1nail$2'), wanted = plainly(name);
    if (!wanted) return null;
    const all = piece => [piece.label, piece.text].map(plainly).filter(Boolean);
    const names = piece => all(piece).filter(item => sameKind(wanted, item, strict));
    const only = found => found.length === 1 ? found[0] : null;
    const exact = pieces.filter(piece => all(piece).includes(wanted));
    if (exact.length) return exact[0];
    const part = only(pieces.filter(piece => names(piece).some(item => (' ' + item + ' ').includes(' ' + wanted + ' ') || (' ' + wanted + ' ').includes(' ' + item + ' '))));
    if (part) return part;
    const words = stems(wanted);
    const scored = pieces.map(piece => ({ piece, score: Math.max(...names(piece).map(item => {
        const own = stems(item), shared = own.filter(word => words.includes(word)).length;
        return shared / Math.max(1, Math.min(own.length, words.length));
    }), 0) })).filter(item => item.score >= 0.6).sort((a, b) => b.score - a.score);
    return scored.length && scored[0].score > (scored[1]?.score || 0) ? scored[0].piece : null;
}

const storyPiece = (id, text) => ({ id, slot: guessSlot(text), text, label: text });
export const extraMark = piece => 'x:' + fold(piece.label);

/**
 * entry: what the user chose, { id, off, at, kept, marks }.
 *   at    — when the outfit was put on: earlier changes do not concern it;
 *   kept  — "keep the outfit" was pressed: earlier changes of the whole outfit are ignored;
 *   marks — garments the user touched by hand, each beats everything the story said before it.
 * face: { makeup, hair, nails } with the place where each was chosen on the dressing table: the story before it is over.
 *   false — the story does not change the make-up and the hair at all.
 * Returns { off, notes, extras, change }. `change` replaces the outfit until the user decides.
 */
export function readStory({ outfit, entry, names, chat, follow = true, until = Infinity, face = null }) {
    const marks = plain(entry?.marks) ? entry.marks : {}, messages = Array.isArray(chat) ? chat : [];
    const off = new Set(Array.isArray(entry?.off) ? entry.off : []), notes = new Map();
    const guards = new Map(), dates = chatDates(messages);
    for (const [id, mark] of Object.entries(marks)) {
        if (!plain(mark)) continue;
        guards.set(id, after(mark.at, dates));
        if (mark.off === true) off.add(id); else off.delete(id);
        const note = cleanNote(mark.note);
        if (note) notes.set(id, note);
    }
    let extras = [], change = null, refused = [];
    const result = () => ({ off, notes, extras, change });
    if (!follow || !messages.length) return result();

    const wanted = new Set(names.flatMap(characterNameKeys));
    const since = after(entry?.at, dates), sinceKept = plain(entry?.kept) ? after(entry.kept, dates) : () => true;
    const open = (id, index, event) => guards.get(id)?.(index, event.row) ?? true;
    const changeState = { off: new Set(), notes: new Map() };
    const chosen = new Map(face ? Object.entries(face).filter(([, at]) => plain(at)).map(([slot, at]) => [slot, after(at, dates)]) : []);
    const faceOpen = (slot, index, event) => !isPaintSlot(slot) || face !== false && (chosen.get(slot)?.(index, event.row) ?? true);
    // What is on the face does not change together with the clothes, unless the outfit brings a face of its own.
    const counts = (slot, index, event) => slot && isPaintSlot(slot) && !outfit.pieces.some(piece => piece.slot === slot && !piece.now) || since(index, event.row);
    const set = (piece, event, index) => {
        const state = change ? changeState : { off, notes };
        if (!faceOpen(piece.slot, index, event)) return;
        if (!change && !open(piece.id, index, event)) return;
        if (event.kind === 'off') state.off.add(piece.id);
        else if (event.kind === 'on') state.off.delete(piece.id);
        else if (event.kind === 'ok') state.notes.delete(piece.id);
        else state.notes.set(piece.id, event.note);
    };
    /** Another hairstyle, make-up or manicure instead of the one that was there. */
    const renew = (slot, garments, event, index) => {
        const mine = (change ? change.pieces : outfit.pieces).filter(piece => piece.slot === slot);
        for (const piece of mine) set(piece, { ...event, kind: 'off' }, index);
        // The player has put the old one back by hand since then.
        const refusedByHand = !change && mine.some(piece => marks[piece.id]?.off === false && !open(piece.id, index, event));
        extras = [...extras.filter(piece => piece.slot !== slot), ...(refusedByHand ? [] : garments.map(text => ({ ...storyPiece('', text), slot })).map(piece => ({ ...piece, id: extraMark(piece) })).filter(piece => open(piece.id, index, event)))];
    };
    /** The clothes from the story are over. What has happened to the face in them is not. */
    const undress = (index, event) => {
        if (!change) return;
        for (const piece of change.pieces) {
            if (!isPaint(piece)) continue;
            const gone = changeState.off.has(piece.id), note = changeState.notes.get(piece.id);
            if (!outfit.pieces.includes(piece)) {
                const next = { ...piece, id: extraMark(piece), ...(note ? { note } : {}) };
                if (!gone) extras = [...extras.filter(other => other.id !== next.id), next];
            } else if (open(piece.id, index, event)) {
                if (gone) off.add(piece.id); else off.delete(piece.id);
                if (note) notes.set(piece.id, note); else notes.delete(piece.id);
            }
        }
        change = null;
    };
    const last = Math.min(messages.length - 1, until);
    for (let index = 0; index <= last; index++) {
        const { events } = wearIn(messages[index]);
        for (const event of events) {
            if (!counts(event.slot || (event.garment ? paintKind(event.garment) : ''), index, event)) continue;
            if (!characterNameKeys(event.name).some(key => wanted.has(key))) continue;
            if (event.slot) {
                // The hair, the whole make-up or the nails at once.
                if (!faceOpen(event.slot, index, event)) continue;
                const mine = (change ? change.pieces : outfit.pieces).filter(piece => piece.slot === event.slot);
                if (event.kind === 'face') { renew(event.slot, event.garments, event, index); continue; }
                // "Let down" about hair that is loose already.
                if (event.down) {
                    const seen = [...mine.filter(piece => !(change ? changeState.off : off).has(piece.id)), ...extras.filter(piece => piece.slot === event.slot)].filter(piece => cosmeticOf(piece) !== 'bangs');
                    if (seen.length && seen.every(piece => cosmeticOf(piece) === 'loose')) continue;
                }
                const again = event.kind === 'note' && mine.length && !extras.some(piece => piece.slot === event.slot) && mine.every(piece => (change ? changeState.off : off).has(piece.id));
                // "Smeared" about what was washed off long ago says nothing. One mark for the whole face, not the same words behind every brush stroke.
                if (!again) {
                    const worn = mine.filter(piece => event.kind !== 'note' || !(change ? changeState.off : off).has(piece.id));
                    if (event.kind !== 'note' || event.slot === 'nails') for (const piece of worn) set(piece, event, index);
                    else {
                        // The condition is always told as a whole: the older words about another place of the face are over.
                        for (const piece of worn) set(piece, { ...event, kind: 'ok' }, index);
                        const place = event.slot === 'hair' ? null : SMUDGES.find(([told]) => told.test(event.note))?.[1];
                        // "Wet" is said once, of the hair and not of the fringe.
                        const main = place ? worn.find(piece => place.test(piece.text + ' ' + piece.label)) : event.slot === 'hair' ? worn.find(piece => cosmeticOf(piece) !== 'bangs') : null;
                        if (worn.length) set(main || worn[0], event, index);
                    }
                }
                if (event.kind === 'off' || event.kind === 'on' && mine.length) extras = extras.filter(piece => piece.slot !== event.slot);
                else if (event.kind === 'note' || event.kind === 'ok') extras = extras.map(piece => { if (piece.slot !== event.slot) return piece; const { note, ...rest } = piece; return event.kind === 'note' ? { ...rest, note: event.note } : rest; });
                continue;
            }
            if (event.kind === 'bare') {
                undress(index, event); extras = extras.filter(isPaint);
                // Undressed is not washed: the lipstick stays.
                for (const piece of outfit.pieces) if (!isPaint(piece)) set(piece, { ...event, kind: 'off' }, index);
                continue;
            }
            if (event.all) {
                const state = change ? changeState : { off, notes };
                for (const piece of change ? change.pieces : outfit.pieces) if (!isPaint(piece) && (event.kind === 'on' || !state.off.has(piece.id))) set(piece, event, index);
                if (event.kind !== 'on') extras = extras.map(piece => open(piece.id, index, event) ? { ...piece, note: event.note } : piece);
                continue;
            }
            if (event.kind === 'change') {
                // "Keep the outfit" also silences later lines about the refused clothes.
                refused = sinceKept(index, event.row) ? [] : event.garments.map(text => storyPiece('', text));
                if (refused.length) continue;
                // A lipstick named with the clothes before another one was put on at the table is over.
                // A tattoo of an own category stays on by itself, it is not a part of the new clothes.
                const mine = new Set(outfit.pieces.filter(piece => isOwnSlot(piece.slot)).flatMap(piece => [fold(piece.label), fold(piece.text)]));
                const garments = event.garments.filter(text => !mine.has(fold(text)) && faceOpen(storyPiece('', text).slot, index, event));
                if (!garments.length) continue;
                const back = garments.map(garment => matchGarment(garment, outfit.pieces, true));
                const slots = new Set(garments.map(text => storyPiece('', text).slot).filter(isPaintSlot));
                undress(index, event);
                extras = extras.filter(piece => isPaint(piece) && !slots.has(piece.slot));
                if (back.some(piece => piece && !isPaint(piece)) && back.every(Boolean) && new Set(back).size === back.length) {
                    // Dressed in the same clothes again, for example after a shower.
                    for (const piece of outfit.pieces) if (!isPaint(piece) || back.includes(piece)) set(piece, { ...event, kind: back.includes(piece) ? 'on' : 'off' }, index);
                    continue;
                }
                for (const piece of outfit.pieces) if (slots.has(piece.slot)) set(piece, { ...event, kind: 'off' }, index);
                change = { index, text: garments.join(', '), pieces: garments.map((text, order) => storyPiece('s' + order, text)) };
                changeState.off.clear(); changeState.notes.clear();
                // Another dress, the same face. New make-up named with the clothes replaces the old one of its kind.
                for (const piece of outfit.pieces) if (isPaint(piece) && !slots.has(piece.slot)) {
                    change.pieces.push(piece);
                    if (off.has(piece.id)) changeState.off.add(piece.id);
                    if (notes.has(piece.id)) changeState.notes.set(piece.id, notes.get(piece.id));
                }
                continue;
            }
            const known = matchGarment(event.garment, change ? change.pieces : outfit.pieces);
            if (known) {
                set(known, event, index);
                if (known.slot === 'hair' && event.kind === 'on' && cosmeticOf(known) !== 'bangs') extras = extras.filter(piece => piece.slot !== 'hair');
                continue;
            }
            // Something that is not in the outfit: a coat was put on, the trousers from the chat got wet. Open skin is no such thing.
            if (isSkin(event.garment)) continue;
            const extra = matchGarment(event.garment, extras);
            if (!faceOpen(extra?.slot || paintKind(event.garment), index, event)) continue;
            if (!extra && matchGarment(event.garment, refused)) continue;
            if (event.kind === 'off') { extras = extras.filter(piece => piece !== extra); continue; }
            // A hairstyle named instead of the word "hair": there is only one on a head.
            if (!extra && event.kind === 'on' && placeOf(storyPiece('', event.garment)) === 'hair' && paintKind(event.garment) === 'hair') { renew('hair', [event.garment], event, index); continue; }
            if (!extra && event.kind === 'ok') continue;
            const next = extra ? { ...extra } : storyPiece('', event.garment);
            next.id = extraMark(next);
            if (!open(next.id, index, event)) continue;
            if (event.kind === 'note') next.note = event.note;
            else if (event.kind === 'ok') delete next.note;
            extras = extra ? extras.map(piece => piece === extra ? next : piece) : [...extras, next];
        }
    }
    return change ? { off: changeState.off, notes: changeState.notes, extras, change } : result();
}

// Asking the model ---------------------------------------------------------------------

/** The names in the list must be free of the characters the hidden line is built from. */
export const logName = value => cleanNote(value);

export const WEAR_REQUEST = 'Clothes log. If this reply changes the clothes listed above (torn, wet, stained, unbuttoned, taken off, put back on, mended), '
    + 'add one hidden line per changed garment at the very end of the reply, outside of any other block, in exactly this form:\n'
    + '<!--[wear: NAME | GARMENT | CONDITION]-->\n'
    + 'NAME and GARMENT: as in the list. CONDITION: the whole current condition of that garment, briefly, in the language of the reply; '
    + 'or one word: off (taken off), on (put on), ok (as good as before).\n'
    + 'If someone on the list changes into other clothes, write one line with everything they wear now:\n'
    + '<!--[wear: NAME | new | GARMENT, GARMENT]-->\n';
/** Asked only when somebody has a hairstyle, make-up or nails of their own here. */
export const FACE_REQUEST = 'The hairstyle, make-up and nails in the list are followed in the same way: smeared, running, washed off, chipped, dishevelled, wet, let down. For them GARMENT is one of these words: hair, makeup, nails.\n'
    + '<!--[wear: NAME | makeup | CONDITION]-->\n'
    + 'CONDITION: as above; off means washed off, or for the hair: let down as it naturally is.\n'
    + 'When the make-up or the polish is gone, write off, never words such as "no makeup" or "bare".\n'
    + 'If someone on the list gets another hairstyle, make-up or manicure, describe the new one after "new:":\n'
    + '<!--[wear: NAME | hair | new: HAIRSTYLE]-->\n';
export const WEAR_END = 'If nothing of this changed, add nothing. Never mention this log in the story.';
