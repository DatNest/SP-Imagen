// Pictures of other extensions inside a post: <img data-iig-instruction='{…}' src="…">, the same for a video, and the
// short [IMG:GEN:{…}] form. What a player writes as [IMG: a sunset] is not one. The instruction is a request to an artist, not the story: it leaves the text before anybody
// reads the post. The post itself stays a post. Nothing here changes the chat.

const MARK = /data-iig-instruction\s*=\s*/gi;
const SHORT = /\[(?:IMG|VID):(?=GEN|ERROR|✓)/gi;
const MAY_HOLD = /data-iig-instruction\s*=|\[(?:IMG|VID):(?:GEN|ERROR|✓)/i;
const ATTRIBUTES = /(?:\s+[^\s"'<>=/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*\s*\/?>/y;

/** Where the JSON object ends, not looking past `limit`. Quotes inside an attribute may be written as &quot;. -1: it was cut off or is broken. */
function objectEnd(text, from, limit) {
    const entities = /^\{\s*&(?:quot|#34|#x22);/i.test(text.slice(from, from + 40));
    let depth = 0, quoted = false;
    for (let i = from; i < limit; i++) {
        const c = text[i], quote = entities ? c === '&' && /^&(?:quot|#34|#x22);/i.exec(text.slice(i, i + 6))?.[0] : c === '"' && c;
        if (quoted && c === '\\') { i++; continue; }
        if (quote) { quoted = !quoted; i += quote.length - 1; }
        else if (!quoted && c === '{') depth++;
        else if (!quoted && c === '}' && !--depth) return i + 1;
    }
    return -1;
}

/** Where the whole tag ends, `at` standing right after "data-iig-instruction=". */
function tagEnd(text, at, name) {
    const quote = /["']/.test(text[at]) ? text[at] : '', open = quote ? at + 1 : at, from = open + text.slice(open).search(/\S|$/);
    // Whatever is broken in it, the value never reaches into the next picture.
    const next = text.slice(from).search(/<(?:img|video)\b/i), limit = next < 0 ? text.length : from + next;
    let end = text[from] === '{' ? objectEnd(text, from, limit) : -1;
    if (end >= 0 && quote) end += /^\s*["']/.exec(text.slice(end, end + 20))?.[0].length || 0;
    if (end < 0) {
        // Broken JSON: the value ends at its own quote before the next attribute or the end of the tag.
        const close = quote && new RegExp(quote + '(?=\\s+[\\w-]+\\s*=|\\s*/?>)').exec(text.slice(from, limit));
        if (close) end = from + close.index + close[0].length;
        // Cut off in the middle: everything up to the end of its line belongs to it.
        else { const line = text.slice(from, limit).search(/[\r\n]|<\//); return line < 0 ? limit : from + line; }
    }
    ATTRIBUTES.lastIndex = end;
    const rest = ATTRIBUTES.exec(text);
    if (rest) end += rest[0].length;
    else { const loose = /^[^<>\r\n]*>/.exec(text.slice(end)); if (loose) end += loose[0].length; }
    if (name !== 'video') return end;
    const close = /<\/video\s*>/i.exec(text.slice(end)), other = text.slice(end).search(/<video\b/i);
    return close && (other < 0 || close.index < other) ? end + close.index + close[0].length : end;
}

/** Where the tag that holds this attribute begins. Without one only the attribute itself goes. */
function tagStart(text, at, floor) {
    const from = Math.max(text.lastIndexOf('<', at), floor), name = from < at && /^<([a-z][\w-]*)\s/i.exec(text.slice(from, at))?.[1].toLowerCase();
    // A ">" outside quotes: that tag was closed before, the attribute stands in plain text.
    const open = name && !text.slice(from, at).replace(/"[^"]*"|'[^']*'/g, '').includes('>');
    return open ? { from, name } : { from: at, name: '' };
}

function findPictures(text) {
    const found = [];
    for (const match of text.matchAll(MARK)) {
        const floor = found.at(-1)?.to ?? 0;
        if (match.index < floor) continue;
        const { from, name } = tagStart(text, match.index, floor);
        found.push({ from, to: tagEnd(text, match.index + match[0].length, name) });
    }
    // Both lists go through the text in its order: what stands inside a tag found already is skipped.
    const tags = found.length;
    let k = 0, done = 0;
    for (const match of text.matchAll(SHORT)) {
        while (k < tags && found[k].to <= match.index) k++;
        if (match.index < done || k < tags && found[k].from <= match.index) continue;
        const json = /^(?:GEN:)?\s*(?=\{)/i.exec(text.slice(match.index + match[0].length));
        const start = match.index + match[0].length, next = text.slice(start).search(/\[(?:IMG|VID):/i);
        let to = json ? objectEnd(text, start + json[0].length, next < 0 ? text.length : start + next) : match.index;
        if (to >= 0) { const close = /^[^\]\r\n]*\]/.exec(text.slice(to)); to = close ? to + close[0].length : -1; }
        if (to < 0) { const line = text.slice(match.index).search(/[\r\n]/); to = line < 0 ? text.length : match.index + line; }
        // <img src="[IMG:GEN]"> without an instruction goes as a tag.
        const tag = tagStart(text, match.index, 0), close = tag.name === 'img' && /^[^<>]*>/.exec(text.slice(to));
        found.push(close ? { from: tag.from, to: to + close[0].length } : { from: match.index, to });
        done = found.at(-1).to;
    }
    return found.sort((a, b) => a.from - b.from);
}

/** The post without pictures of other extensions. A post that has none comes back as it is. */
export function withoutPictures(value) {
    const text = String(value ?? '');
    if (!MAY_HOLD.test(text)) return text;
    let out = '', at = 0;
    for (const { from, to } of findPictures(text)) {
        if (from > at) out += text.slice(at, from);
        at = Math.max(at, to);
    }
    return out + text.slice(at);
}

/** The same words, whatever has happened to the pictures: a finished one gets its address in the text of the post. */
export const sameWords = (a, b) => a === b || withoutPictures(a) === withoutPictures(b);

const FRAMES = new Set(['div', 'section', 'article', 'figure', 'figcaption', 'details', 'summary', 'table', 'center', 'aside', 'style']);
const CAPTION = 12;
/**
 * A message that is nothing but a picture: some extensions send it as a post of its own, in a frame with a short caption.
 * Words outside the frame are the story, however few. Inside it a long text is the story too: a whole reply may stand in a <div>.
 */
export function onlyPicture(value, caption = CAPTION) {
    const text = String(value ?? '');
    if (!MAY_HOLD.test(text)) return false;
    const rest = withoutPictures(text).replace(/<!--[\s\S]*?(?:-->|$)/g, ' ').replace(/<style\b[^>]*>[\s\S]*?(?:<\/style\s*>|$)/gi, ' ');
    let depth = 0, outside = '', inside = '', at = 0;
    const take = words => { if (depth) inside += ' ' + words; else outside += ' ' + words; };
    for (const tag of rest.matchAll(/<(\/?)([a-z][\w-]*)(?:"[^"]*"|'[^']*'|[^'"<>])*>/gi)) {
        take(rest.slice(at, tag.index));
        at = tag.index + tag[0].length;
        if (FRAMES.has(tag[2].toLowerCase()) && !tag[0].endsWith('/>')) depth = Math.max(0, depth + (tag[1] ? -1 : 1));
    }
    take(rest.slice(at));
    const words = part => part.replace(/&(?:#\w+|\w+);/g, ' ').match(/[\p{L}\p{N}]+/gu)?.length || 0;
    return !words(outside) && words(inside) <= caption;
}
