// Where the story is now. The role-play model leaves a hidden line in its reply when the characters come to another place:
//   <!--[place: Таверна]-->   or, when nobody has kept that place yet,   <!--[place: new | Кухня Норы | A small kitchen with blue tiles]-->
// Like the clothes, it is read from the messages every time, so a swipe, an edit or a deleted message takes it back by itself.
// Pure rules only: no DOM, no network, no SillyTavern globals.
import { spaced } from './spacer.js';

const PLACE_ROW = /^\s*\[?\s*place\s*:/i, WEAR_ROW = /^\s*\[?\s*wear\s*:/i;
const NEXT_ROW = /\](?=\s*\[?\s*(?:place|wear)\s*:)|[\r\n]+/i;
const FRESH = /^(?:new|elsewhere|unknown|other|нов(?:ое|ый|ая)(?: место)?|другое(?: место)?)$/i;
const plain = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const bare = value => plain(value).replace(/^["'«“„[\s]+|["'»”\]\s]+$/g, '');

/** Hidden lines about the place: [{ start, end, rows, rest }]. `rest`: what else stands in the same comment and has to stay. */
function findPlaces(raw) {
    if (!raw.includes('<!--') || !/place/i.test(raw)) return [];
    const text = spaced(raw), found = [];
    for (let start = text.indexOf('<!--'); start >= 0; start = text.indexOf('<!--', start + 4)) {
        const close = text.indexOf('-->', start), next = text.indexOf('<!--', start + 4), whole = close >= 0 && (next < 0 || close < next);
        let end, inside;
        if (whole) { end = close + 3; inside = text.slice(start + 4, close); }
        else {
            // The end of the comment is missing: only its own line, up to the bracket, belongs to it.
            inside = text.slice(start + 4).split(/[\r\n]|<!--/, 1)[0];
            if (!PLACE_ROW.test(inside)) continue;
            const bracket = inside.indexOf(']'); if (bracket >= 0) inside = inside.slice(0, bracket + 1);
            end = start + 4 + inside.length;
        }
        const lines = inside.split(NEXT_ROW).filter(line => line.trim() && !/^\s*\]\s*$/.test(line)), rows = lines.filter(line => PLACE_ROW.test(line));
        // A panel of another extension may have such a line among its own: that comment is not ours.
        if (!rows.length || !lines.every(line => PLACE_ROW.test(line) || WEAR_ROW.test(line))) continue;
        const rest = lines.filter(line => WEAR_ROW.test(line)).map(line => line.trim()).map(line => line.startsWith('[') && !line.endsWith(']') ? line + ']' : line);
        found.push({ start, end, rows, rest: rest.length ? '<!--' + rest.join('\n') + '-->' : '' });
    }
    return found;
}

/** The text without the lines about the place. Blank lines of the author stay as they are. */
export function stripPlaces(value) {
    const raw = String(value ?? '');
    let out = '', from = 0;
    for (const { start, end, rest } of findPlaces(raw)) {
        const before = raw.slice(from, start), kept = rest ? before : before.trimEnd();
        const broken = /[\r\n]/.test(before.slice(kept.length) + raw.slice(start, end));
        out += kept + (rest || (broken && /\S/.test(raw[end] || ' ') ? '\n' : ''));
        from = end;
    }
    return from ? out + raw.slice(from) : raw;
}

/** The same for a whole request: a text, or messages with a text or with parts. The messages are changed in place. */
export function withoutPlaces(prompt) {
    if (!Array.isArray(prompt)) return typeof prompt === 'string' ? stripPlaces(prompt) : prompt;
    for (const message of prompt) {
        if (typeof message?.content === 'string') message.content = stripPlaces(message.content);
        else if (Array.isArray(message?.content)) for (const part of message.content) if (typeof part?.text === 'string') part.text = stripPlaces(part.text);
    }
    return prompt;
}

/** What the last line of a post says: { name, fresh, look } or null. */
export function placeMark(value) {
    const raw = String(value ?? '');
    // Most posts have no such line, and a long chat is asked about after every reply.
    if (!raw.includes('<!--') || !/place/i.test(raw)) return null;
    // What the model only thought about has not happened.
    const row = findPlaces(raw.replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?<\/\1>/gi, '')).at(-1)?.rows.at(-1);
    if (!row) return null;
    const parts = row.replace(PLACE_ROW, '').trim().replace(/\]$/, '').split('|').map(bare), fresh = FRESH.test(parts[0]);
    if (fresh) parts.shift();
    const name = parts[0] || '', look = parts.slice(1).filter(Boolean).join(', ');
    // The form itself, copied without being filled in.
    if (name === 'NAME' || !name && !fresh) return null;
    return { name, look: look === 'LOOK' ? '' : look, fresh };
}
// The whole chat is asked about after every reply, and its posts hardly ever change.
const readMarks = new WeakMap();
function markOf(post) {
    if (!post || post.is_user) return null;
    const kept = readMarks.get(post);
    if (kept && kept.mes === post.mes) return kept.mark;
    const mark = placeMark(post.mes); readMarks.set(post, { mes: post.mes, mark });
    return mark;
}
/** «Nowhere of these»: the director may answer so; in a post it names no place. */
export const NOWHERE = /^(?:none|nowhere|no place|нет|нигде)$/i;
/** The last post that says where the characters are. Hidden posts were told too. */
export function lastMark(chat) {
    for (let i = (chat?.length || 0) - 1; i >= 0; i--) {
        const mark = markOf(chat[i]);
        if (mark && !(!mark.fresh && NOWHERE.test(mark.name.trim()))) return { ...mark, index: i };
    }
    return null;
}

/** The looks of a place nobody has kept: a line that only names it again means the looks told before. */
export function lookBefore(chat, mark) {
    if (!mark || mark.look) return mark?.look || '';
    const name = same(mark.name);
    for (let i = mark.index - 1; name && i >= 0; i--) {
        const old = markOf(chat[i]);
        if (old && old.look && same(old.name) === name) return old.look;
    }
    return '';
}

const same = value => plain(value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The card a line means. `aka`: the names it had before. `guess(name)`: by the words, for a name written a little differently. */
export function markedPlace(mark, places, guess = () => null) {
    const name = same(mark?.name);
    if (!name) return null;
    return places.find(place => same(place.name) === name) || places.find(place => (Array.isArray(place.aka) ? place.aka : []).some(old => same(old) === name))
        || (mark.fresh ? null : guess(mark.name)) || null;
}

/** A name inside the hidden line must be free of the characters the line is built from. */
export const placeName = value => plain(String(value ?? '').replace(/[|<>[\]]+/g, ' ').replace(/--+/g, '–'));

const REQUEST = {
    head: 'Place log. If in this reply the characters come to another place',
    form: ', add one hidden line at the very end of the reply, outside of any other block, in exactly this form:\n<!--[place: NAME]-->\nNAME: exactly as in this list:\n',
    // Nobody has kept a place yet: there is only one form of the line.
    first: 'Place log. If it is not noted yet where the characters are, or in this reply they come to another place, add one hidden line at the very end of the reply, outside of any other block, in exactly this form:\n',
    fresh: 'For a place that is not in the list:\n',
    look: '<!--[place: new | NAME | LOOK]-->\nNAME: two to four words in the language of the reply. LOOK: one or two sentences in English for an illustrator: what kind of place it is, its largest things, colours and light; only the place itself, never the people in it.\n',
    parts: 'A name with › is a part of a larger place: «Place › Part». For a new part of a listed place write the place first: <!--[place: new | Place › Part | LOOK]-->\n',
    end: 'A place that is only remembered, mentioned or planned is not where they are. If the characters are apart, take the place this reply is about. If the place stays the same, add nothing. Never mention this log in the story.',
};
/**
 * What the role-play model is told before its reply.
 * here: { name, look, sure: 'own' | 'mark' | 'words' } or null; names: of all kept places; log: ask for the hidden line,
 * `first`: also when no place is kept yet.
 */
export function placeNote({ here = null, names = [], log = false, first = false } = {}) {
    const known = [...new Set(names.map(placeName).filter(Boolean))], ask = log && (known.length || first);
    if (!here && !ask) return '';
    const name = placeName(here?.name), look = plain(here?.look);
    const where = !here ? 'It is not noted yet where the characters are.'
        : [(here.sure === 'own' ? 'The user has set the place of this chat' : here.sure === 'mark' ? 'The characters are in this place' : 'The characters are most likely in this place') + (name ? ': ' + name + '.' : '.'),
            look && 'What it looks like: ' + look,
            'Keep it consistent with this and do not retell it in every reply. If the latest posts have moved them elsewhere, the posts win.'].filter(Boolean).join('\n');
    return '[Current place of the story.\n' + where
        + (ask && !known.length ? '\n\n' + REQUEST.first + REQUEST.look + REQUEST.end
            : ask ? '\n\n' + REQUEST.head + (here ? ', or are no longer in the place above' : ', or are in one of the places of the list, or in a place that is not noted yet') + REQUEST.form + known.map(item => '- ' + item).join('\n') + '\n' + REQUEST.fresh + REQUEST.look + (known.some(item => item.includes(' › ')) ? REQUEST.parts : '') + REQUEST.end : '') + ']';
}
