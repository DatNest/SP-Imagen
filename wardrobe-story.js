// What the story does to the clothes. The role-play model leaves a hidden line in its reply:
//   <!--[wear: Mira | white shirt | torn left sleeve]-->
// Nothing is copied out of the chat: the state is read from the messages every time, so a swipe,
// an edit or a deleted message takes its changes back by itself.
// Pure rules only: no DOM, no network, no SillyTavern globals.
import { characterNameKeys, normalizeCharacterName } from './character-identity.js';
import { wardrobeCoverage } from './wardrobe-state.js';
import { isPaint, paintKind } from './wardrobe-paint.js';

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
export function guessSlot(text) {
    const paint = paintKind(text);
    if (paint) return paint;
    if (/(?:p[ay]jama|\btowel|kimono|пижам|полотенц|кимоно)/iu.test(text)) return 'full';
    if (SHOES.test(text)) return 'shoes';
    if (UNDER.test(text)) return 'under';
    if (OUTER.test(text)) return 'outer';
    const { upper, lower } = wardrobeCoverage(text);
    return upper === 'covered' ? lower === 'covered' ? 'full' : 'top' : lower === 'covered' ? 'bottom' : 'acc';
}

// The hidden line -------------------------------------------------------------

// Tolerant on purpose: spaces, no square brackets, several rows in one comment, and a comment without
// its end ("trim incomplete sentences" cuts everything after the last bracket). Never crosses a line otherwise.
const OPEN = /<!--(?=\s*\[?\s*wear\s*:)/gi;
const CUT = /<!--\s*(?:\[?\s*wear\s*:[^\r\n]*?(?=\]|-->|[\r\n]|$)\]?\s*)+(?:-->)?/iy;
const ROW_START = /^\s*\[?\s*wear\s*:/i;
const mayHold = text => text.includes('<!--') && /wear\s*:/i.test(text);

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

export function stripWear(text) {
    const raw = String(text ?? '');
    if (!mayHold(raw)) return raw;
    // Only the lines themselves and the gap before them: blank lines of the author stay as they are.
    let out = '', from = 0;
    for (const { start, end } of findMarks(raw)) {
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
const BARE = /^(?:nothing|none|naked|nude|no clothes|no clothing|ничего|без одежды|обнаж[её]н[аоы]?|раздет[аоы]?|гол(?:ая|ый))$/i;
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
function parseRow(row) {
    const [name, garment, ...rest] = row.split('|').map(item => item.trim());
    const value = rest.join(' ').replace(/^[\s.]+|[\s.]+$/g, '');
    if (!name || !garment || !value) return null;
    if (NEW.test(garment)) {
        if (BARE.test(value)) return { name, kind: 'bare' };
        const garments = splitGarments(value);
        return garments.length ? { name, kind: 'change', garments } : null;
    }
    const word = WORDS.find(([, test]) => test.test(value))?.[0];
    if (EVERYTHING.test(garment)) {
        if (word === 'off') return { name, kind: 'bare' };
        const note = word ? '' : cleanNote(value);
        return word || note ? { name, kind: word || 'note', all: true, note } : null;
    }
    if (word) return { name, kind: word, garment: cleanPieceText(garment) };
    const note = cleanNote(value);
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
    if (!mayHold(text)) return NOTHING;
    const known = read.get(message);
    if (known?.text === text) return known;
    const spoken = text.replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const rows = findMarks(spoken).flatMap(mark => mark.rows);
    // Every event remembers its own line: that is how a line the user has already answered is told from a new one.
    const result = { text, sign: rows.map(hashOf).join('.'), events: rows.map(row => { const event = parseRow(row); return event && { ...event, row: hashOf(row) }; }).filter(Boolean) };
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
    const wanted = fold(name);
    if (!wanted) return null;
    const all = piece => [piece.label, piece.text].map(fold).filter(Boolean);
    const names = piece => all(piece).filter(item => sameKind(wanted, item, strict));
    const only = found => found.length === 1 ? found[0] : null;
    const exact = pieces.filter(piece => all(piece).includes(wanted));
    if (exact.length) return exact[0];
    const part = only(pieces.filter(piece => names(piece).some(item => (' ' + item + ' ').includes(' ' + wanted + ' ') || (' ' + wanted + ' ').includes(' ' + item + ' '))));
    if (part) return part;
    const words = stems(name);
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
 * Returns { off, notes, extras, change }. `change` replaces the outfit until the user decides.
 */
export function readStory({ outfit, entry, names, chat, follow = true, until = Infinity }) {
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
    const set = (piece, event, index) => {
        const state = change ? changeState : { off, notes };
        if (!change && !open(piece.id, index, event)) return;
        if (event.kind === 'off') state.off.add(piece.id);
        else if (event.kind === 'on') state.off.delete(piece.id);
        else if (event.kind === 'ok') state.notes.delete(piece.id);
        else state.notes.set(piece.id, event.note);
    };
    const last = Math.min(messages.length - 1, until);
    for (let index = 0; index <= last; index++) {
        const { events } = wearIn(messages[index]);
        for (const event of events) {
            if (!since(index, event.row)) continue;
            if (!characterNameKeys(event.name).some(key => wanted.has(key))) continue;
            if (event.kind === 'bare') {
                change = null; extras = extras.filter(isPaint);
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
                const back = event.garments.map(garment => matchGarment(garment, outfit.pieces, true));
                extras = [];
                if (back.some(piece => piece && !isPaint(piece)) && back.every(Boolean) && new Set(back).size === back.length) {
                    // Dressed in the same clothes again, for example after a shower.
                    change = null;
                    for (const piece of outfit.pieces) if (!isPaint(piece) || back.includes(piece)) set(piece, { ...event, kind: back.includes(piece) ? 'on' : 'off' }, index);
                    continue;
                }
                change = { index, text: event.garments.join(', '), pieces: event.garments.map((text, order) => storyPiece('s' + order, text)) };
                changeState.off.clear(); changeState.notes.clear();
                // Another dress, the same face. New make-up named with the clothes replaces the old one of its kind.
                for (const piece of outfit.pieces) if (isPaint(piece) && !off.has(piece.id) && !change.pieces.some(item => item.slot === piece.slot && item.id.startsWith('s'))) {
                    change.pieces.push(piece);
                    if (notes.has(piece.id)) changeState.notes.set(piece.id, notes.get(piece.id));
                }
                continue;
            }
            const known = matchGarment(event.garment, change ? change.pieces : outfit.pieces);
            if (known) { set(known, event, index); continue; }
            // Something that is not in the outfit: a coat was put on, the trousers from the chat got wet.
            const extra = matchGarment(event.garment, extras);
            if (!extra && matchGarment(event.garment, refused)) continue;
            if (event.kind === 'off') { extras = extras.filter(piece => piece !== extra); continue; }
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
    + '<!--[wear: NAME | new | GARMENT, GARMENT]-->\n'
    + 'If the clothes did not change, add nothing. Never mention this log in the story.';
