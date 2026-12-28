// Balloons the director has written into the descriptions instead of "bubbles".
// NovelAI prints readable words only from the block Text:, and that block is made of "bubbles". A line quoted
// in the scene alone is drawn as letters without a sense, so it is moved word for word to where it is printed from.
// Every kind of quotes, a quote inside another one, and a Russian line without any: «reading Тихо, оба.»
const QUOTED = /"([^"|\n]+)"|«([^»|\n]+)»|[“„]([^“”|\n]+)[”“]|(?<=[\s:(])['‘](?=\S)((?:[^'‘’|\n]|['’](?=\p{L}))+)['’](?!\p{L})|(?<=\b(?:reading|reads|saying|says|words?|text):?\s)(?=[\p{Script=Cyrillic}—–…])([^\p{Script=Latin}"«“„'‘|;\n]+)/gu;
const linesOf = quote => quote.slice(1).find(Boolean);
const BALLOON = /\b(?:bubble|balloon)s?\b/iu;
const SIGN = /\b(?:sign|note|letter|screen|label|poster|book|page|card|phone|board|inscription|engraving|tattoo)s?\b/iu;
const LINK = /^(.*?)\s*\b(?:with|accompanied by|and|in|under|beside|through)\s+(?=(?:(?:an?|the|one|his|her|their)\s+)?(?:[\p{L}-]+\s+){0,6}(?:bubble|balloon)s?\b)/iu;
const AFTER = /^\s+(?:above|beside|near|next to|over|under|below|in|at|on)\b[^,;.|"«“„]*/iu;
export const isThought = design => /\b(?:thought|thinking|thinks)\b/iu.test(String(design || ''));
/** «Тихо, оба.» and «тихо оба» are one line, and a balloon may hold nothing but «?!». */
export const sameWords = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || String(value || '').trim();
/** A part of a line that is printed already is not printed again; a single word may be a line of its own. */
const within = (part, whole) => part === whole || part.includes(' ') && (' ' + whole + ' ').includes(' ' + part + ' ');

function designOf(clause) {
    return clause.replace(/^\s*(?:speech|thought) bubble\s*\d+\s*:\s*/iu, '')
        .replace(/[\s,:]*(?:\b(?:that|which)\s+)?(?:\b(?:reading|reads|saying|says|containing|with)\b)?[\s,:]*$/iu, '')
        .replace(/[\s,]*\b(?:with|and|in|containing|of)\s+(?:(?:the|an?)\s+)?(?:[\p{L}-]+\s+){0,5}(?:text|lettering|letters|words?|phrase|line)$/iu, '')
        .replace(/^\s*(?:an?|the|one)\s+/iu, '').trim();
}
const panelAt = (text, index) => { const all = [...text.slice(0, index).matchAll(/\bPanel\s+(\d{1,2}):/giu)], last = all.at(-1); return last ? { number: Number(last[1]), from: last.index + last[0].length } : { number: 0, from: 0 }; };

/** The balloons of one description and the description without them. */
export function takeBalloons(value) {
    const text = String(value || ''), found = [];
    let out = '', done = 0, previous = null;
    for (const quote of text.matchAll(QUOTED)) {
        const panel = panelAt(text, quote.index), between = text.slice(done, quote.index);
        // «reading "One" and "Two"» is one balloon.
        if (previous && /^\s*(?:,|,?\s*and)\s*$/iu.test(between)) { previous.words += ' ' + linesOf(quote).trim(); done = quote.index + quote[0].length; continue; }
        previous = null;
        const from = Math.max(done, panel.from, text.lastIndexOf(';', quote.index) + 1), head = text.slice(from, quote.index), balloons = [...head.matchAll(new RegExp(BALLOON.source, 'giu'))];
        // «a speech bubble above, he holds a sign reading …»: the words belong to the sign. «a speech bubble above the book reading …» is a balloon.
        const comma = head.lastIndexOf(',');
        if (!balloons.length || comma > balloons.at(-1).index && SIGN.test(head.slice(comma))) continue;
        const parts = head.slice(0, balloons.at(-1).index).split(/(?<=,|\.(?=\s))/u);
        let at = parts.length - 1;
        // «a small, round, white speech bubble»: the adjectives belong to it.
        for (let i = at - 1; i >= 0 && /^\s*(?:(?:an?|one)\s+)?[\p{L}-]+,$/u.test(parts[i]); i--) if (/^\s*(?:an?|one)\s/u.test(parts[i])) { at = i; break; }
        const start = from + parts.slice(0, at).join('').length, clause = text.slice(start, quote.index), link = LINK.exec(clause), keep = link?.[1].trim() || '';
        // A line without quotes takes the comma after it along: it belongs to the description.
        let end = quote.index + (quote[5] ? quote[0].replace(/[\s,]+$/u, '') : quote[0]).length;
        const place = AFTER.exec(text.slice(end))?.[0] || ''; end += place.length;
        const design = [designOf(link ? clause.slice(link[0].length) : clause), place.trim()].filter(Boolean).join(' ') || 'white speech bubble';
        out += text.slice(done, start);
        const rest = text.slice(end), bare = /(?:^|:|;)\s*$/u.test(out);
        // A panel cannot stay without a word about it.
        const left = keep || (bare && /^\s*[.,]?\s*(?:;|$)/u.test(rest) ? design : '');
        if (left) out = out.replace(/\s*$/u, out.trim() ? ' ' : '') + left;
        else if (!bare) out = out.replace(/[\s,]+$/u, '');
        previous = { panel: panel.number, words: linesOf(quote).replace(/[\s,]+$/u, '').trim(), design, before: text.slice(panel.from, end) };
        found.push(previous);
        done = end;
        if (!left && bare) { const comma = /^\s*,\s*/u.exec(rest); if (comma) { done += comma[0].length; out = out.replace(/\s*$/u, out.trim() ? ' ' : ''); } }
    }
    return found.length ? { text: out + text.slice(done), found } : { text, found };
}

/** Whose balloon it is, when only the common description tells of it: the one named last before the words. */
function speakerOf(before, characters) {
    let best = null;
    for (const { name } of characters) {
        const full = String(name || ''), forms = /^chibi\b/iu.test(full) ? [full] : [full, full.split(/\s+/u)[0]];
        for (const form of forms) {
            if (form.length < 2) continue;
            const at = before.toLowerCase().lastIndexOf(form.toLowerCase()), end = at + form.length;
            if (at >= 0 && (!best || end > best.end || end === best.end && form.length > best.size)) best = { name: full, end, size: form.length };
        }
    }
    return best?.name || String(characters[0]?.name || '');
}

/**
 * `print`: the page has text. Without it the balloons only leave the descriptions.
 * What already stands in `bubbles` or `lettering` is not said twice.
 */
export function gatherLooseBubbles(data, { print = true } = {}) {
    if (!Array.isArray(data?.characters) || !data.characters.length || typeof data.scene !== 'string') return { data, moved: 0 };
    const scene = takeBalloons(data.scene), items = [];
    const characters = data.characters.map(actor => {
        if (typeof actor?.action !== 'string') return actor;
        const own = takeBalloons(actor.action);
        if (!own.found.length) return actor;
        for (const item of own.found) items.push({ ...item, speaker: String(actor.name || '') });
        return { ...actor, action: own.text };
    });
    if (!items.length && !scene.found.length) return { data, moved: 0 };
    const order = new Map(scene.found.map((item, i) => [sameWords(item.words), { i, item }])), all = new Map();
    for (const item of items) {
        const key = sameWords(item.words), common = order.get(key);
        if (!all.has(key)) all.set(key, { panel: common?.item.panel || item.panel || 1, speaker: item.speaker, design: common?.item.design || item.design, words: item.words, at: common?.i ?? 99 });
    }
    for (const [key, { i, item }] of order) if (!all.has(key)) all.set(key, { panel: item.panel || 1, speaker: speakerOf(item.before, characters), design: item.design, words: item.words, at: i });
    const bubbles = Array.isArray(data.bubbles) ? data.bubbles : [], known = [...bubbles, ...(Array.isArray(data.lettering) ? data.lettering : [])].map(item => sameWords(item?.words)).filter(Boolean);
    const fresh = [...all].filter(([key]) => key && !known.some(words => within(key, words) || within(words, key))).map(([, item]) => item).sort((a, b) => a.panel - b.panel || a.at - b.at).map(({ at, ...item }) => item);
    return { data: { ...data, scene: scene.text, characters, bubbles: print ? [...bubbles, ...fresh] : bubbles }, moved: scene.found.length + items.length };
}
