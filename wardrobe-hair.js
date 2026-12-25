// A hairstyle from the dressing table against the hair written in a library card.
// The new styling replaces the old one, the colour of the hair stays. The card itself is never changed.
// Pure text rules: no DOM, no network, no model calls.
import { beyondFringe, DOWN, FLOOR, hairOnly, isPaint, paintHead, paintKey, paintKind, recordParts, WAIST } from './wardrobe-paint.js';

const HAIR = /\b(?:hair|locks|tresses)\b(?![ -]*(?:ornaments?|ribbons?|clips?|pins?|bands?|ties?|bows?|flowers?|accessor\w+|sticks?|nets?|lines?|buns?|cuts?|dos?|styles?)\b)/i;
const STYLES = /\b(?:(?:hair[ -]*)?(?:buns?|top[ -]?knots?)|chignons?|up-?dos?|pony ?tails?|pig ?tails?|(?:twin|side)[ -]?tails?|braids?|plaits?|cornrows|dreadlocks|dreads|french twist|half[- ]up(?:[ -]+half[- ]down)?|(?:bob|pixie|hime|wolf|crew|buzz|bowl)[ -]?(?:hair ?)?cuts?|bob|pixie|undercut|mohawk|mullet|pompadour|hair[ -]?(?:cuts?|styles?|dos?)|ringlets|(?:waves|curls)(?!\s+(?:of|on)\b)|afro|twin drills|drill curls)\b/gi;
/** Bob is also a name and a pixie has wings: alone they are a haircut only next to other words about hair. */
const lone = (text, hit) => {
    if (!/^(?:bob|pixie)$/i.test(hit[0])) return true;
    const before = text.slice(0, hit.index), after = text.slice(hit.index + hit[0].length);
    if (hit[0] !== hit[0].toLowerCase() || !/^\s*(?:$|[,.;)}\]:]|(?:with|and|in|that|which)\b)/i.test(after)) return false;
    return word(LENGTH, 'i').test(before) || word(TEXTURE, 'i').test(before) || COLOUR.test(before) || /\b(?:an?|in|blunt|angled|inverted|french|jaw-length)\s+$/i.test(before) || /\b(?:cut|styled|worn|trimmed|chopped)\s+(?:short\s+)?(?:in|into|to)\s+an?\s+(?:[\w-]+\s+){0,2}$/i.test(before) || hit[0] === 'bob' && !before.trim() && !after.trim();
};
/** A hairstyle in the text: works like a usual regular expression, but knows the lone words. */
const STYLED = {
    exec: text => [...String(text).matchAll(STYLES)].find(hit => lone(String(text), hit)) || null,
    test: text => STYLED.exec(text) !== null,
};
/** Hair that is not on the head. */
const ELSEWHERE = /\b(?:facial|chest|body|pubic|leg|arm|armpit|underarm|stomach|belly|back|nose|ear)[ -]hair\b/i;
/** "Beard in a braid" is about the beard, "dark hair and a short beard" is about both. */
const BEARD = /\b(?:beard|moustache|mustache|sideburns|eyelash\w*|lashes|tail)\b/i;
const BANGS = /\b(?:bangs|fringe|forelock)\b/i;
const LENGTH = '(?:(?:very|extremely|rather|quite|fairly) )?(?:long|short|medium|mid)(?:[ -]length)?|(?:shoulder|chin|ear|neck|waist|hip|knee|floor|chest|mid[ -]back|back|ankle|thigh)[ -]length|cropped';
const TEXTURE = '(?:(?:very|slightly|loosely|softly|naturally|neatly|messily|perfectly) )?(?:wavy|curly|straight|straightened|messy|tousled|unkempt|dishevel+ed|neat|loose|flowing|braided|tied|untied|spiky|fluffy|voluminous|sleek|slicked(?:[ -]back)?|swept(?:[ -]back)?|combed(?:[ -]back)?|layered|feathered|frizzy|curled|permed|styled|windswept|choppy|asymmetrical|parted)';
const OF_STYLE = '(?:high|low|side|half|double|twin|single|two|french|dutch|fishtail|crown|space|messy|big|small|thick|thin|beach|soft|loose|hollywood|tight|elegant|simple|classic|pulled|tied)';
const COLOUR = /\b(?:black|raven|jet|brown|brunette|chestnut|chocolate|caramel|blonde?|golden|gold|honey|platinum|red|redhead|auburn|ginger|copper|crimson|scarlet|pink|rose|purple|violet|lilac|lavender|blue|navy|teal|turquoise|green|emerald|silver|white|gr[ae]y|ash(?:en|y)?|orange|yellow|ombr[eé]|rainbow|two-tone|multicolou?red)\b/i;
/** The hair is off the shoulders or cut short: words about its old length would fight with the picture. */
const NO_LENGTH = /\b(?:buns?|top[ -]?knots?|chignons?|up-?dos?|french twist|crown braids?|braided crown|crown of (?:[\w-]+ ){0,4}braids|(?:bob|pixie|crew|buzz|bowl)\b|undercut|mohawk|shaved|pinned up|pulled up|put up|hair up)/i;
const LONGWAY = /\b(?:down to|reach\w*|to (?:her|his|their|the) (?:\w+ )?(?:waist|shoulders?|hips?|back|knees?|chest|neck|chin|elbows?|ankles?)|past|below)\b/i;
/** What is told about the styling after the word "hair". */
const WORN = /^\s*(?:(?:is|are|was|were|always|usually|often|that|which|it|loosely|neatly|messily|half)\s+)*(?:down|up|tied|untied|pulled|gathered|worn|styled|swept|slicked|braided|plaited|done|put|pinned|combed|brushed|let|left|loose|over|parted|falling|flowing|cascading|fall|falls|flows|cascades|curled)\b/i;
/** "…, which she usually wears up in": the words that lead to a hairstyle and say nothing without it. */
const LINK = '(?:(?:that|which|who|it|she|he|they|is|are|was|were|being|been|always|usually|often|sometimes|occasionally|typically|mostly|normally|generally|frequently|commonly|rarely|currently|now|also|almost|simply|just|casually|carefully|loosely|neatly|messily|tightly|softly|elegantly|half|then|(?:likes?|prefers?|loves?)\\s+to(?:\\s+have(?:\\s+(?:it|them))?)?)\\s+)*';
const WEARS = 'wears?|wearing|sports?|sporting', KEEPS = 'keeps?|keeping|lets|ties?|tying|puts|pulls|gathers|styles|braids|pins';
const DOES = WEARS + '|' + KEEPS + '|worn|kept|tied|pulled|gathered|styled|swept|slicked|braided|plaited|done|put|pinned|combed|brushed|twisted|coiled|wound|woven|arranged|fixed|held|bound|drawn|rolled|set|cut';
const ASIDE = '(?:(?:it|them|up|down|back|away|off|out|together|high|low|loosely|neatly|messily|tightly|at|on|of|from|to|with|the|an?|her|his|their|(?:' + COLOUR.source + '|silk|satin|velvet|leather)(?=\\s+(?:[\\w-]+\\s+)?(?:ribbons?|clips?|pins?|hairpins?|bands?|scarf|bow|elastic|scrunchie)\\b)|top|back|side|nape|neck|head|face|ribbons?|clips?|pins?|hairpins?|bands?|scarf|bow|elastic|scrunchie)\\s+)*';
const LEADS = new RegExp('(^|[^\\w-])(' + LINK + ')(' + DOES + ')\\s+' + ASIDE + '((?:in|into|as)\\s+(?:(?!(?:and|or|with|in|into)\\s)[\\w-]+\\s+){0,5}|(?:(?:an?|the|her|his|their|two|twin|some)\\s+)?(?:(?:' + LENGTH + '|' + TEXTURE + '|' + OF_STYLE + '|' + 'dark|light|' + COLOUR.source + ')\\s+)*)$', 'i');
const FIRST = new RegExp('^\\s*' + LINK, 'i'), WAVY = /\b(?:wavy|curly|straight|frizzy|tousled|unkempt|dishevel+ed|windswept)\b/i;
/** "Sometimes in twin braids", "a girl in braids": no verb at all. */
const BARELY = new RegExp('(^|\\s)(' + LINK + ')(?:in|into)\\s+((?:(?!(?:and|or|with|in|into)\\s)[\\w-]+\\s+){0,4})$', 'i');
/** "That is always kept", "which she usually": a part that has lost the hairstyle it was about. */
const DANGLING = new RegExp('^\\s*(?:(?:and|with)\\s+)?' + LINK + '(?:(?:' + DOES + ')\\s+)?(?:(?:it|them|her|his|their|up|down|back|loose|at|in|the)\\s+)*$', 'i');
/** "… that she keeps", "she wears it up": the end of a phrase whose hairstyle has just gone. */
const ONLY_WEARS = new RegExp('(^|\\s)' + LINK + '(?:' + WEARS + '|' + KEEPS + ')(?:\\s+(?:it|them|her|his|their|up|down|back|loose))*\\s*$', 'i');
/** "Tied back in a small knot": a knot is a hairstyle only after such words. */
const KNOT = /^\s*(?:in|into)\s+(?:(?!(?:and|or|with)\s)[\w-]+\s+){0,5}?(?:knots?|puffs?|coils?|loops?|crown|queue|rolls?|twists?|spikes?|tails?)\b/i;
/** What the hair is tied with, besides ribbons. */
const CORD = /^\s*(?:(?:with|by|in)\s+)?(?:(?:an?|the|her|his)\s+)?(?:[\w-]+\s+){0,2}(?:cords?|strings?|threads?|strips?|laces?|leather ties?|hair ties?)\s*$/i;
/** The braid "resting on her shoulder", "for work", "that frames her face" goes with everything that is told about it. */
const LIES = /^\s*(?:for|at|during|on|when|while|that|which|resting|draped|hanging|lying|thrown|tossed|slung|running|trailing|laid|tumbling|spilling|swinging)\b/i;

/** Whole words. The mark before the word is caught as $1: older iPhones cannot look behind. */
const word = (list, flags = 'gi') => new RegExp('(^|[^\\w-])(?:' + list + ')(?![\\w-])', flags);

/** What the worn hairstyle says about itself. null: no hairstyle here. */
export function hairNeeds(pieces) {
    // A ribbon alone does not change the hair. What stays of "ponytail with a black ribbon" is the ponytail.
    const words = (Array.isArray(pieces) ? pieces : []).filter(piece => piece?.slot === 'hair' && isPaint(piece)).map(piece => String(piece.text || '')).filter(text => hairOnly(text));
    if (!words.length) return null;
    const heads = words.map(text => hairOnly(paintHead(text)) || hairOnly(text)), all = words.join(', '), styles = heads.filter(text => !BANGS.test(text) || STYLED.test(text) || beyondFringe(text));
    // The rest of the hair hangs down and nothing says how far: the length of the card is still needed.
    const card = DOWN.test(all) && !WAIST.test(all) && !FLOOR.test(all);
    return {
        // Only a fringe was chosen: the rest of the hair stays as it is.
        onlyBangs: !styles.length, bangs: words.some(text => BANGS.test(text)),
        length: styles.some(text => NO_LENGTH.test(text) && !card && !/\bhalf[ -]?(?:up|down|bun|pony)/i.test(text) || word(LENGTH, 'i').test(text) || LONGWAY.test(text)) || /\bpinned up\b|\bpulled up\b/i.test(all),
        // "Pink high bun": the player has named the colour, so it wins too. A ribbon in the details does not count.
        colour: styles.some(text => COLOUR.test(text)),
    };
}

const tidy = text => text.replace(/\s+/g, ' ').trim();
const parts = text => text.split(/(?=\s(?:and|with|in|that|which|,)\s)/i);
const EMPTY = /^(?:(?:she|he|they|it|the|a|an|her|his|their|its|has|have|having|with|and|is|are|character|woman|man|girl|boy|person)\s*)*$/i;

/** { lead, tail, said }: who, the words beside the hairstyle, and the phrase up to its verb when the verb can hold other things. */
function leading(before) {
    const hit = LEADS.exec(before);
    const cut = hit ? { lead: before.slice(0, hit.index) + hit[1], tail: hit[4], said: new RegExp('^(?:' + WEARS + ')$', 'i').test(hit[3]) ? before.slice(0, hit.index) + hit[1] + hit[2] + hit[3] : '' }
        : (match => match && { lead: before.slice(0, match.index) + match[1], tail: match[3], said: '' })(BARELY.exec(before));
    if (!cut) return null;
    // "Pulled up and tied in a bun", "a woman whose": what led to the same hairstyle before.
    const more = /\s+and\s+$/i.test(cut.lead) ? leading(cut.lead.replace(/\s+and\s+$/i, ' ')) : null;
    // A ribbon has a colour of its own, the hair is named after the last article.
    const tail = cut.tail.replace(/^(?:in|into|as)\s+/i, '').replace(/^(?:an?|the|her|his|their|two|twin|some)\s+/i, '');
    return { ...cut, tail, lead: more ? more.lead : cut.lead };
}

/** Nothing but the way the hair is worn. "Pulled back shoulders" and "down to her waist" are something else. */
function onlyWorn(part, needs) {
    const text = part.replace(/^\s*(?:and|with|,)\s+/i, '').replace(FIRST, '').replace(/^(?:lets?|keeps?|wears?)\s+(?:it\s+)?/i, '');
    if (/[\p{L}\p{N}]/u.test(talkless(text).replace(/\b(?:low|high|loose|over|on|one|both|left|right|off|away|from|together|at|for|most|times?|days?|nights?|home|work|school|lets?|face|head|nape|sides?|top)\b/gi, ' '))) return false;
    if (LONGWAY.test(text)) return needs.length;
    return WORN.test(text) && (!/\b(?:shoulders?|hips?|knees?|chest|chin|neck|elbows?|ankles?|waist|face|head|nape|sides?|top)\b/i.test(text) || /\b(?:over|on|at|from|of|to)\b/i.test(text));
}
/** "Long hair, worn loose": the second phrase is about the same hair. What else is told in it stays. */
function restyleMore(text, needs) {
    const all = parts(text);
    if (onlyWorn(all[0], needs)) {
        let from = 1; // the ribbon goes with the way it was tied
        while (from < all.length && (onlyWorn(all[from], needs) || KNOT.test(all[from]) || CORD.test(all[from]) || !hairOnly(all[from].replace(/^\s*(?:and|with|in|that|which|,)\s+/i, '')))) from++;
        if (from < all.length && /^\s*(?:in|into)\s/i.test(all[from])) return text; // "swept up in thought"
        return tidy(all.slice(from).join('').replace(/^\s*(?:and|with|,)\s+/i, ''));
    }
    // "Brown hair, long and wavy": no other thing is wavy here.
    if (!WAVY.test(text) || /[\p{L}\p{N}]/u.test(talkless(text.replace(FIRST, '')))) return text;
    const left = text.replace(FIRST, '').replace(word(TEXTURE), '$1 ').replace(needs.length ? word(LENGTH) : /$^/, '$1 ');
    return tidy(left.replace(word('and|but|also|with|very|slightly|rather|quite|naturally'), '$1 '));
}

/** One phrase of the card. The same text: nothing to change, '': the phrase goes. `follows`: the phrase before it, in the same sentence, is about the hair. */
function restylePhrase(text, needs, follows = false) {
    if (ELSEWHERE.test(text)) return text;
    // The word "hair" only points at something else here: the colour of the eyes, a lock between them.
    if (/\b(?:colou?r|shade|tone) of (?:his|her|their|its|the)\s+(?:\w+\s+)?hair\b|\bhair\s+(?:between|colou?r)\b/i.test(text)) return text;
    const hair = HAIR.exec(text), styled = STYLED.exec(text), noun = hair && (!styled || hair.index <= styled.index) ? hair : styled;
    const beard = BEARD.exec(text);
    if (beard && (!noun || beard.index < noun.index)) return text;
    if (!noun) {
        if (needs.bangs && BANGS.test(text)) return '';
        return follows && !needs.onlyBangs ? restyleMore(text, needs) : text;
    }
    if (needs.onlyBangs) return BANGS.test(text) ? tidy(parts(text).filter((part, index) => !index || !BANGS.test(part)).join('')) : text;
    const before = text.slice(0, noun.index), after = text.slice(noun.index + noun[0].length).replace(/^\s+hair\b/i, '');
    const worn = noun === styled ? leading(before) : null;
    // "Which she lets fall loose at home and puts up in a bun": the words before "and" are about the hair, too.
    if (worn && /\sand\s+$/i.test(worn.lead) && follows && onlyWorn(worn.lead.replace(/\s+and\s+$/i, ''), needs)) worn.lead = '';
    const joint = worn ? null : [...before.matchAll(/\b(?:with|has|have|having|and|her|his|their|of)\s+/gi)].at(-1), from = joint ? joint.index + joint[0].length : 0;
    const lead = worn ? worn.lead : before.slice(0, from).replace(/\b(?:waves|curls|strands|a mane)\s+of\s+$/i, '');
    let own = (worn ? worn.tail : before.slice(from)).replace(word(TEXTURE), '$1 ').replace(word('an?|hair'), '$1 ');
    if (needs.length) own = own.replace(word(LENGTH), '$1 ');
    if (noun === styled) own = own.replace(word(OF_STYLE), '$1 ');
    // "Cut in a sharp brown bob": the bob was sharp, the hair is brown.
    if (worn) own = own.split(/\s+/).filter(one => COLOUR.test(one) || /^(?:dark|light|deep|pale|bright|warm|cool|dirty)$/i.test(one) || !needs.length && word(LENGTH, 'i').test(one)).join(' ');
    own = tidy(own.replace(/\s+(?:and|,)\s*$/i, ' ').replace(/^\s*(?:and|,)\s+/i, ''));
    // The rest is read by parts: "with bangs and tied in a ponytail and green eyes".
    let styling = noun === styled; // the ribbon of the old ponytail goes together with it
    const all = parts(after), stays = all.map((part, index) => {
        if (!index && noun === styled && LIES.test(part)) return false;
        if ((!index || styling) && KNOT.test(part)) return styling = true, false;
        if (styling && CORD.test(part)) return false;
        if (!part.trim()) return false;
        const things = !hairOnly(part.replace(/^\s*(?:and|with|in|that|which|,)\s+/i, ''));
        // "And tied back" is about the hair, "and worn leather jacket" is not.
        const other = /^\s*and\s/i.test(part) && !STYLED.test(part) && !LONGWAY.test(part) && !onlyWorn(part, needs), gone = STYLED.test(part) || !other && WORN.test(part.replace(/^\s*and\s+/i, ' '));
        if (styling && things) return false;
        styling = gone;
        const bare = part.replace(/^\s*(?:and|with|in|that|which|,)\s+/i, '');
        if (BANGS.test(part)) return !needs.bangs;
        if (LONGWAY.test(part) && !STYLED.test(part)) return !needs.length && !needs.colour && Boolean(own);
        return other || !STYLED.test(part) && !WORN.test(bare) && !WORN.test(part);
    });
    // Words that led to a part which has gone have no sense any more. "And bound in rope" still has it.
    for (let i = all.length - 1; i >= 0; i--) if (stays[i] && !stays[i + 1] && DANGLING.test(all[i] + ' ')) stays[i] = false;
    for (let i = 0; i + 1 < all.length; i++) if (!stays[i] && stays[i + 1] && /^\s*and\s/i.test(all[i]) && /^\s*in(?:to)?\s/i.test(all[i + 1]) && !STYLED.test(all[i])) stays[i] = true;
    const kept = all.filter((part, index) => stays[index]).join('');
    const body = needs.colour ? '' : own ? own + ' hair' : '';
    // "Hair with bangs": nothing is known about the hair itself, its details still are.
    const rest = body ? body + kept : kept.replace(/^\s*(?:and|with|in|that|which|,)\s+/i, '');
    if (worn && worn.lead.trim()) {
        const more = kept.replace(/^\s*(?:and|with|,)\s+/i, '').trim();
        if (!body && more && worn.said) return tidy(worn.said + ' ' + more);
        const out = tidy([worn.lead, body || more].filter(part => part.trim()).join(' with ') + (body ? kept : ''));
        return EMPTY.test(out) ? '' : body || more ? out : out.replace(/\s+and$/i, '');
    }
    if (worn && worn.said && !body && rest.trim()) return tidy(worn.said + ' ' + rest);
    // "His" stood before the hair. The next words may be about somebody or something else.
    const start = !body && /^(?:his|her|their|its|he|she|they|a|an|the)\b/i.test(rest) ? lead.replace(/\b(?:his|her|their|its)\s+$/i, '') : lead;
    const out = tidy(rest ? start + rest : lead.replace(/\s*\b(?:with|has|have|having|and|her|his|their|of)\s+$/i, '').replace(ONLY_WEARS, ''));
    return EMPTY.test(out) ? '' : out;
}

const SAID = new RegExp('(?:^|[^\\w-])(?:hair|locks|tresses)\\b(?:\\s*:|\\s+(?:is|are|was|were)\\b|(?=\\s+' + COLOUR.source + '))', 'gi');
/** What may be said about hair and about nothing else in the same sentence. */
const TALK = [word(LENGTH), word(TEXTURE), word('and|but|also|very|slightly|rather|quite|naturally|always|usually|often|with|a|an|in|it|to|dark|light|deep|pale|bright|warm|cool|dirty|jet|colou?red|colou?r|tone|streaks?|highlights?|hint|of|down|up|back|tied|worn|kept|cut|styled|pulled|gathered|braided|plaited|loosely|neatly|messily|half|her|his|their|the|reach\\w*|fall\\w*|flow\\w*|cascad\\w*|past|below|waist|shoulders?|hips?|knees?|chest|chin|neck|elbows?|ankles?')];
/** What is left of a phrase without the words about hair. Empty: it is about nothing else. */
const talkless = text => TALK.reduce((words, rule) => words.replace(rule, '$1 ').replace(rule, '$1 '), text.replace(STYLES, ' ').replace(new RegExp(COLOUR.source, 'gi'), ' '));
/**
 * "Her hair is long, black and slightly wavy": the words after the noun. [{ start, end, text }] and the places that are read.
 * Only the words about length and styling go, each by itself. All of them went: the whole saying goes.
 */
function sayings(plain, needs) {
    const out = [], spans = [];
    // "Her long hair is…": the words before the noun.
    const trim = (at, head) => {
        for (const rule of [TEXTURE, ...(needs.length ? [LENGTH] : [])]) for (const hit of head.matchAll(new RegExp('(?:^|(?<gap>[^\\w-]))(?:' + rule + ')(?![\\w-])\\s*', 'gi'))) {
            const start = at + hit.index + (hit.groups.gap?.length || 0), end = at + hit.index + hit[0].length;
            if (!out.some(change => change.start < end && change.end > start)) out.push({ start, end, text: '' });
        }
    };
    for (const hit of plain.matchAll(SAID)) {
        const from = hit.index + hit[0].length;
        if (ELSEWHERE.test(plain.slice(Math.max(0, hit.index - 12), from)) || spans.some(span => hit.index < span.end)) continue;
        const stop = /[;|\r\n]|\.(?=\s|$)/.exec(plain.slice(from)), limit = stop ? from + stop.index : plain.length;
        const bits = [];
        for (const bit of plain.slice(from, limit).matchAll(/(?:(?!,|\s+and\s)[\s\S])+/gi)) {
            const text = bit[0].replace(/^\s*and\s+/i, ''), start = from + bit.index + bit[0].length - text.length;
            if (!text.trim()) continue;
            if (/[\p{L}\p{N}]/u.test(talkless(text))) break; // about the eyes already
            const colour = COLOUR.test(text), length = word(LENGTH, 'i').test(text) || LONGWAY.test(text), styled = STYLED.test(text) || word(TEXTURE, 'i').test(text) || WORN.test(text);
            // Words of both kinds in one bit: "long black" keeps "black".
            const clean = colour && !needs.colour ? tidy(text.replace(word(TEXTURE), '$1 ').replace(needs.length ? word(LENGTH) : /$^/, '$1 ')) : styled || length && needs.length || colour ? '' : tidy(text);
            bits.push({ start, end: start + text.trimEnd().length, text: text.trimEnd(), clean });
        }
        if (!bits.length || needs.onlyBangs) continue;
        const end = bits.at(-1).end, left = bits.filter(bit => bit.clean);
        const head = /(?:^|[\s,])((?:(?:his|her|their|its|the)[ \t]+)?(?:[\w-]+[ \t]+){0,2}?)$/i.exec(plain.slice(0, hit.index + 1))?.[1] || '';
        const own = hit.index + 1 - head.length;
        if (!left.length) {
            // "His brown hair is cropped short": the colour stands before the noun and stays with it.
            if (COLOUR.test(head) && !needs.colour) {
                trim(own, head); const after = hit.index + hit[0].replace(/\s*:$|\s+(?:is|are|was|were)$/i, '').length;
                out.push({ start: after, end, text: '' }); spans.push({ start: own, end });
                continue;
            }
            // With the mark after it, or with the one before it when something follows.
            const more = plain.slice(end, limit).trim(), start = /[\w-]/.test(hit[0][0]) ? hit.index : own;
            const next = more ? end + (/^\s*,?\s*(?:and\s+)?/i.exec(plain.slice(end)) || [''])[0].length : Math.min(plain.length, limit + (stop ? stop[0].length : 0) + (stop ? /^\s*/.exec(plain.slice(limit + stop[0].length))[0].length : 0));
            out.push({ start: Math.min(start, hit.index + 1), end: next, text: '' }); spans.push({ start: Math.min(start, hit.index + 1), end });
            continue;
        }
        trim(own, head);
        bits.forEach((bit, index) => {
            if (bit.clean === tidy(bit.text)) return;
            if (bit.clean) { out.push({ start: bit.start, end: bit.end, text: bit.clean }); return; }
            const later = bits.slice(index + 1).some(item => item.clean);
            // Between two that stay one mark is left. The last one goes with the mark before it.
            const change = later ? { start: bit.start, end: bits[index + 1].start, text: '' } : { start: out.at(-1)?.end === bit.start ? bit.start : bits[index - 1].end, end: bit.end, text: '' };
            const before = out.at(-1);
            if (before && before.end > change.start) change.start = before.end;
            out.push(change);
        });
        spans.push({ start: own, end });
    }
    return { out, spans };
}

/** Changes of a text: [{ start, end, text }], in order. */
function changesOf(base, needs, prose) {
    // Tags may be written with underscores. The copy has the same length, so the places are the same.
    let plain = base.replace(/_/g, ' ');
    // "Long, wavy chestnut hair" is one phrase of a sentence. A lone tag "short" is about the person, not about the hair.
    if (prose) {
        const joint = new RegExp('((?:^|[^\\w-])(?:' + LENGTH + '|' + TEXTURE + ')),(?=\\s+(?:[\\w-]+,?\\s+){0,4}?(?:hair|locks|curls|waves)\\b)', 'gi');
        plain = plain.replace(joint, '$1 ');
    }
    // "Her hair, usually worn in a braid, is brown": without the words between the commas it is a usual saying.
    const between = [];
    if (!needs.onlyBangs) plain = plain.replace(/(\b(?:hair|locks|tresses))(\s*,([^,;|\r\n.]*),)(?=\s+(?:is|are|was|were)\b)/gi, (whole, noun, insert, inner, at) => {
        if (restylePhrase(inner.trim(), needs, true)) return whole;
        between.push({ start: at + noun.length, end: at + whole.length, text: '' });
        return noun + ' '.repeat(insert.length);
    });
    const phrases = [...plain.matchAll(/(?:[^,;|\r\n.]|\.(?!\s|$))+/g)].map(match => {
        // Emphasis such as {{…}} or 1.2::…:: stays around what is left.
        const [, open, core, close] = match[0].match(/^(\s*(?:(?:[{[(]|-?\d+(?:\.\d+)?::)\s*)*)([\s\S]*?)(\s*(?:(?:[}\])]|::)\s*)*)$/);
        return { start: match.index, end: match.index + match[0].length, from: match.index + open.length, to: match.index + open.length + core.length, core, closed: Boolean(open.trim()) === Boolean(close.trim()), ends: !open.trim() && Boolean(close.trim()) };
    });
    const told = sayings(plain, needs), out = [];
    phrases.forEach((phrase, index) => {
        if (!phrase.core.trim() || told.spans.some(span => phrase.start < span.end && phrase.end > span.start)) return;
        const before = phrases[index - 1], same = Boolean(before) && /^\s*,\s*$/.test(plain.slice(before.end, phrase.start)) && before.about;
        const next = restylePhrase(phrase.core, needs, same);
        phrase.about = !ELSEWHERE.test(phrase.core) && !BEARD.test(phrase.core) && (HAIR.test(phrase.core) || STYLED.test(phrase.core)) || same && next !== phrase.core;
        if (next === phrase.core) return;
        if (next) { out.push({ start: phrase.from, end: phrase.to, text: /_/.test(base.slice(phrase.from, phrase.to)) && !/\s/.test(base.slice(phrase.from, phrase.to).trim()) ? next.replace(/ /g, '_') : next }); return; }
        const following = phrases[index + 1], previous = phrases[index - 1];
        // The comma before the last phrase goes with it: the full stop or the closing brackets belong to what stays.
        const last = previous && /^\s*,\s*$/.test(plain.slice(previous.end, phrase.start)) && !(out.at(-1)?.end > previous.end);
        if (!phrase.closed) { out.push({ start: last && phrase.ends ? previous.end : phrase.from, end: phrase.to, text: '' }); return; }
        if (last && following && /^\s*\./.test(plain.slice(phrase.end, following.start))) { out.push({ start: previous.end, end: phrase.end, text: '' }); return; }
        // The phrase goes together with one mark beside it.
        if (following) out.push({ start: phrase.start, end: following.start, text: '' });
        else out.push({ start: out.at(-1)?.end === phrase.start ? phrase.start : previous ? previous.end : phrase.start, end: phrase.end, text: '' });
    });
    // Two neighbours that both go may want the same mark between them.
    const sorted = [...out, ...told.out, ...between].sort((a, b) => a.start - b.start || a.end - b.end), clean = [];
    for (const change of sorted) {
        const start = Math.max(change.start, clean.at(-1)?.end ?? 0);
        if (start < change.end || start === change.start && change.text) clean.push({ ...change, start });
    }
    return clean;
}
function applyChanges(base, changes) {
    let out = '', at = 0;
    for (const change of changes) { out += base.slice(at, change.start) + change.text; at = change.end; }
    return out + base.slice(at);
}

/** "long dark brown wavy hair" → "dark brown hair": the colour alone. */
export const hairColour = text => {
    const found = new RegExp('((?:\\b(?:dark|light|deep|pale|ash|platinum|strawberry|dirty|warm|cool)[ -])?' + COLOUR.source + '(?:(?: and |[ -])' + COLOUR.source + ')?)(?:[ -](?!(?:and|with|eyes?)\\b)[\\w-]+){0,3}[ -]hair(?:ed)?\\b', 'i').exec(String(text || '').replace(/_/g, ' '));
    return found ? found[1] + ' hair' : '';
};
/**
 * A library entry as it looks with this hairstyle: { base, appearanceRanges, appearanceSelections } are written anew.
 * The very same entry comes back when there is nothing to change.
 */
export function restyleEntry(entry, pieces) {
    const needs = hairNeeds(pieces), base = typeof entry?.base === 'string' ? entry.base : '';
    if (!needs || !base) return entry;
    const changes = changesOf(base, needs, entry.appearanceFormat === 'prose');
    if (!changes.length) return entry;
    // A view that knew only the hair would become empty, and a page of scraps cannot be drawn without it: the word itself stays.
    const holds = (range, point) => range.start < point.end && range.end > point.start;
    for (const ranges of Object.values(entry.appearanceSelections || {})) {
        if (!Array.isArray(ranges) || !ranges.length) continue;
        const left = ranges.some(range => { let text = base.slice(range.start, range.end); for (const change of [...changes].reverse()) if (holds(range, change)) text = text.slice(0, Math.max(0, change.start - range.start)) + change.text + text.slice(Math.max(0, change.end - range.start)); return /[\p{L}\p{N}]/u.test(text); });
        const first = !left && changes.find(change => !change.text && ranges.some(range => holds(range, change)));
        if (!first) continue;
        const range = ranges.find(item => holds(item, first));
        first.start = Math.max(first.start, range.start); first.end = Math.min(first.end, range.end); first.text = 'hair';
    }
    // The first words of the card went away: the space after them goes too.
    const raw = applyChanges(base, changes), lead = raw.length - raw.trimStart().length, next = raw.slice(lead);
    const place = (point, end) => {
        let shift = 0;
        for (const change of changes) {
            if (point < change.start || point === change.start && !end) break;
            if (point >= change.end) { shift += change.text.length - (change.end - change.start); continue; }
            return Math.max(0, change.start + shift - lead + (end ? change.text.length : 0));
        }
        return Math.max(0, point + shift - lead);
    };
    const move = ranges => Array.isArray(ranges) ? ranges.flatMap(range => {
        const start = place(range.start, false), end = place(range.end, true), text = next.slice(start, end);
        return /[\p{L}\p{N}]/u.test(text) ? [{ ...range, start, end, text }] : [];
    }) : ranges;
    return {
        ...entry, base: next,
        ...(entry.appearanceRanges ? { appearanceRanges: move(entry.appearanceRanges) } : {}),
        ...(entry.appearanceSelections ? { appearanceSelections: Object.fromEntries(Object.entries(entry.appearanceSelections).map(([id, ranges]) => [id, move(ranges)])) } : {}),
    };
}

/** For the window: what the card says about the hair and what is left of it. Empty `before`: the card is silent. */
export function hairInCard(entry, pieces) {
    const needs = hairNeeds(pieces), base = String(entry?.base || '');
    const phrases = text => (text.replace(/_/g, ' ').match(/(?:[^,;|\r\n.]|\.(?!\s|$))+/g) || []).map(tidy).filter(part => part && !ELSEWHERE.test(part) && (HAIR.test(part) || STYLED.test(part) || BANGS.test(part)));
    const after = needs ? restyleEntry({ base, appearanceFormat: entry?.appearanceFormat }, pieces).base : base;
    return { before: phrases(base).join(', '), after: phrases(after).join(', ') };
}

/**
 * The hairstyle inside a wardrobe record, "red dress, high bun (dishevelled)". `words`: the map of paintWords.
 * Without a hairstyle from the table or from the story nothing is looked for: the card decides, as it always did.
 * `own`: this very person has one, so a hairstyle that the player has rewritten in the record by hand counts too.
 */
export function hairInRecord(record, words, own = false) {
    if (!words || ![...words.values()].some(one => one.slot === 'hair')) return [];
    return recordParts(record).filter(part => (words.get(paintKey(part))?.slot || own && paintKind(part)) === 'hair').map(text => ({ slot: 'hair', text }));
}
