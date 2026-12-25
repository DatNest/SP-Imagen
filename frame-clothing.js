// Clothes that fit the framing. An image model tries to show everything it is told about:
// boots in the description of a waist-up picture push the camera back until they are visible.
// Pure text rules: no model calls, nothing is ever added to the clothes, only left out.
// Make-up and nails have two descriptions, and the distance decides which of them is used.
// Clothes and hair have words for the other side as well: they are used when the person is seen from behind.
import { awayForAll, backWords, facesAway, facesUs, framePaint, aboutSelf } from './wardrobe-paint.js';

const VIEW = /\[\[[a-z][a-z0-9]*_VIS:[^\]:|\r\n]*:([a-z_]+)\]\]/i;
/** How far down the picture reaches. Views that are not listed here show the whole figure. */
const REACH = Object.freeze({ face: 'head', head: 'head', upper_front: 'upper', upper_back: 'upper', arms: 'upper', thighs: 'thighs', legs: 'legs' });
const TAG = Object.freeze({ face: 'close-up', head: 'portrait', upper_front: 'upper body', upper_back: 'upper body' });

// What a phrase names ------------------------------------------------------------

const FOOT = 'boots?|booties|shoes?|sneakers?|trainers|loafers?|sandals?|slippers?|pumps|stilettos?|(?:high |kitten |block )?heels|moccasins?|clogs|brogues|oxfords|ballet flats|flats|espadrilles|flip[- ]?flops|footwear|cleats|galoshes|wellingtons|socks?|knee[- ]highs?|leg ?warmers?|anklets?|barefoot|bare feet';
const LEGWEAR = 'stockings?|thigh[- ]highs?|pantyhose|tights|fishnets|garters?';
const LOWER = 'trousers?|pants|bottoms|jeans|shorts|skirts?|leggings|chinos|slacks|joggers|sweatpants|culottes|breeches|swim trunks|loincloth|kilt|panties|briefs|boxers?|underpants|underwear|thong';
const LONG = 'dress(?:es)?|gowns?|robes?|jumpsuits?|overalls|dungarees|kimono|yukata|hanfu|cheongsam|qipao|sundress|nightgown|coats?|overcoat|trench ?coat|parka|cloaks?|capes?|mantle|cardigans?|tunics?|suits?|uniforms?|costumes?|outfits?|cassock|habit|catsuit|onesie|pajamas|pyjamas|towels?|sarong|pareo|toga|saree?|lehenga|abaya|kaftan|caftan|cassocks?|blankets?|chainmail|tabard';
const UPPER = 'shirts?|t-shirts?|tees?|blouses?|sweaters?|jumpers?|pullovers?|hoodies?|jackets?|tops?|turtlenecks?|bras?|bralettes?|bustiers?|corsets?|vests?|waistcoats?|blazers?|undershirts?|bodysuits?|leotards?|swimsuits?|bikinis?|camisoles?|sweatshirts?|polos?|armou?r|breastplate|harness|shawls?|poncho|apron';
const FACE = 'hats?|caps?|beanies?|berets?|hoods?|helmets?|crowns?|tiaras?|headbands?|headscarf|veils?|glasses|sunglasses|eyeglasses|spectacles|goggles|monocle|earrings?|necklaces?|chokers?|pendants?|hair ?(?:clips?|pins?|ties?|bows?|bands?)|scrunchies?|buns?';
const OTHER = 'gloves?|mittens?|belts?|watch(?:es)?|wristwatch|bracelets?|rings?|scarf|scarves|ties?|bow ?ties?|necktie|bags?|handbag|backpack|purse|satchel|brooch(?:es)?|umbrella|sash';
const SHOES = new RegExp('\\b(?:' + FOOT + ')\\b', 'i');
const KINDS = [['foot', FOOT], ['leg', LEGWEAR], ['lower', LOWER], ['long', LONG], ['upper', UPPER], ['face', FACE], ['other', OTHER]]
    .map(([kind, words]) => [kind, new RegExp('\\b(?:' + words + ')\\b(?!-)', 'gi')]);
const FOOT_RU = /сапог|сапож|ботин|ботильон|туфл|кроссов|сандал|босонож|тапоч|тапк|лоафер|балетк|мокасин|валенк|носки|носков|чулк|чулок|колгот|(?:^|[^а-яё])кед/i;
const CLOTHES_RU = /рубаш|футбол|кофт|свитер|жилет|куртк|блуз|майк|пиджак|плать|халат|комбинезон|костюм|юбк|брюк|штан|джинс|шорт|пальт|плащ|шуб/i;

const FEET = ['foot', 'leg'];

/** After these words comes another thing: "cloak reaching his boots", "dress that ties at the waist". */
const ANOTHER = /\b(?!(?:matching|riding|hiking|running|walking|climbing|skiing|evening|wedding|swimming|training|working|fishing|dancing)\b)(?:[a-z]{3,}ing|her|his|their|its|the|an?|that|which|worn|tucked|paired|layered|pulled)\b/i;

/** The last garment word before a preposition is the garment: "boot cut jeans" are jeans, "dress shoes" are shoes. */
function kindOf(phrase) {
    const head = phrase.split(/\s(?:of|in|on|over|under|at|for|from|into|to|around|beneath|above|below)\s/i)[0];
    const words = KINDS.flatMap(([kind, names]) => [...head.matchAll(names)].map(match => ({ kind, from: match.index, end: match.index + match[0].length })))
        .sort((a, b) => a.end - b.end || b.from - a.from);
    let found = words[0];
    for (const next of words.slice(1)) {
        if (next.from > found.end && ANOTHER.test(head.slice(found.end, next.from))) break;
        found = next;
    }
    return found || { kind: '', end: -1 };
}

const LOW = /\b(?:hems?|hemlines?|slits?|train|ankles?|calf|calves|knees?|shins?|floor|ground|feet|foot|legs?|thighs?|petticoats?|underskirts?|skirts?|soles?|heels?|toes?|(?:floor|ankle|knee|calf|tea|thigh|shin|full)[- ]length)\b/i;
const HIGH = /\b(?:neck\w*|collars?|sleeves?|cuffs?|shoulders?|chest|bust|bodice|lapels?|straps?|bust\w*|throat|elbows?|wrists?|décolletage)\b/i;
const low = text => LOW.test(text) && !HIGH.test(text);
/** What stays outside even when the picture goes down to the thighs. */
const FLOOR = /\b(?:train|ankles?|calf|calves|knees?|shins?|floor|ground|feet|foot|soles?|toes?)\b/i;
const nearFloor = text => FLOOR.test(text) && !HIGH.test(text);
const FLOOR_LENGTHS = /\b(?:(?:floor|ankle|knee|calf|tea|shin|full)[- ]length|maxi|midi)\b[ \t]*/gi;
/** Where a phrase starts to tell how far down something goes. */
const REACHES = /\s(?:(?:that |which )?(?:reach|cover|hid|brush|fall|hang|end|flar|trail|sweep|pool|run|extend|go|flow|drap|cascad)(?:s|es|ing|ning)?\b|down to\b|to the\b|tucked into\b|(?:slit|split) (?:to|up|at|from|down)\b|worn over\b|over\b|below\b|above\b|with\b)/gi;
const LENGTHS = /\b(?:(?:floor|ankle|knee|calf|tea|thigh|shin|full)[- ]length|(?:wide|straight|slim|flared|tapered|skinny|loose|relaxed)[- ]leg(?:ged)?|maxi|midi)\b[ \t]*/gi;
/** Such a length pulls the camera down whatever garment it belongs to. */
const TO_THE_FLOOR = /\b(?:floor|ankle|calf|shin)[- ]length\b[ \t]*/gi;
const LONG_WORD = /\blong\b(?![- ]?(?:sleeve|collar|cuff|lapel|strap|ribbon|fringe|scarf))[ \t]*/gi;
/** A detail that stands alone: "lace hem", "cuffed ankles". An unknown garment is never taken for one. */
const LOW_DETAIL = /^(?:[\w-]+ ){0,3}(?:hems?|hemlines?|slits?|train|ankles?|knees|legs|soles?|heels?|toes?)$/i;
const COLOUR = /\b(?:black|white|gr[ea]y|red|blue|green|gold(?:en)?|silver|brown|beige|cream|ivory|pink|purple|violet|yellow|orange|navy|burgundy|crimson|teal|turquoise|olive|bronze|copper|dark|light|pale|deep)$/i;
const SHOE_DETAIL = /^(?:[\w-]+ ){0,3}(?:shoe)?(?:laces|soles?|heels?|toes?|toe caps?|insoles?|platforms?|laced up|unlaced)$/i;

const trimEnd = text => text.replace(/[\s,;]+$/u, '');
const tidy = text => text.replace(/[ \t]{2,}/g, ' ').trim();

/** "coat with wide lapels and a deep slit" → the coat and its details, each with the word that joins it. */
function details(text) {
    const parts = [];
    let join = '';
    for (const bit of text.split(/\s+(with|and|plus|featuring)\s+/i)) {
        if (/^(?:with|and|plus|featuring)$/i.test(bit)) { join = bit; continue; }
        const last = parts.at(-1);
        // "black and white striped shirt", "gold and blue hem": one thing, cut in two by the split.
        const unfinished = last && /^and$/i.test(join) && (parts.length === 1 ? !kindOf(last.text).kind : !/\s/.test(last.text.trim()) || COLOUR.test(last.text));
        if (unfinished) last.text += ' ' + join + ' ' + bit;
        else parts.push({ join, text: bit });
    }
    return parts.length ? parts : [{ join: '', text }];
}

/** The part of a phrase before it goes below the waist, or '' when nothing is left. */
function above(text, from = 0, outside = low) {
    for (const match of text.slice(from).matchAll(REACHES)) {
        const cut = from + match.index;
        const tail = text.slice(cut);
        if ((outside(tail) || SHOES.test(tail)) && !outside(text.slice(0, cut))) return trimEnd(text.slice(0, cut));
    }
    return '';
}

function shorten(text, reach) {
    const thighs = reach === 'thighs', outside = thighs ? nearFloor : low;
    const parts = details(text), first = kindOf(parts[0].text).kind;
    const kept = [];
    let owner = first, dropped = false, join = '';
    parts.forEach((part, index) => {
        const named = kindOf(part.text), garment = named.kind && !(index && /^(?:with|featuring)$/i.test(part.join) && !FEET.includes(named.kind) && !(named.kind === 'lower' && first !== 'long'));
        if (garment) owner = named.kind;
        let words = part.text;
        const lead = index === 0 || garment;
        const hidden = FEET.includes(owner) || (owner === 'lower' && (reach === 'head' || !lead || (index && first === 'long' && /\bskirts?\b/i.test(part.text))));
        if (thighs ? owner === 'foot' : hidden) words = '';
        // Nothing in the list names this garment: only its lower end goes.
        else if (lead && !owner) words = above(words, 0, outside) || words;
        else if (lead && ['lower', 'long'].includes(owner)) {
            const shorter = tidy(words.replace(thighs ? FLOOR_LENGTHS : LENGTHS, '').replace(owner === 'long' && !thighs ? LONG_WORD : /$^/, ''));
            words = kindOf(shorter).kind ? shorter : words;
            words = above(words, kindOf(words).end, outside) || words;
        } else if (!lead && outside(words)) words = above(words, 0, outside);
        // "a hem with lace": the lace goes together with the hem.
        else if (!lead && dropped && /^with$/i.test(part.join)) words = '';
        if (words) words = tidy(words.replace(TO_THE_FLOOR, '')) || words;
        dropped = !words;
        if (!words) { if (kept.length && !join) join = part.join; return; }
        kept.push({ join: kept.length ? (join && /^and$/i.test(part.join) ? join : part.join) : '', text: words });
        join = '';
    });
    return tidy(kept.map(part => (part.join ? ' ' + part.join + ' ' : '') + part.text).join(''));
}

/** One garment. Returns the same text when there is nothing to leave out, '' when it is out of the frame. */
function framePiece(piece, reach) {
    const source = piece.trim();
    if (!source) return source;
    if (/[а-яё]/i.test(source)) return reach !== 'legs' && FOOT_RU.test(source) && !CLOTHES_RU.test(source) ? '' : source;
    // Emphasis such as {{…}} or 1.2::…:: is never cut open, only taken out as a whole.
    if (/[{}[\]]|::/.test(source)) {
        const inside = source.replace(/-?\d+(?:\.\d+)?::|::|[{}[\]()]/g, ' ').split(/[,;]|\s(?:and|with|plus)\s/i).map(tidy).filter(Boolean);
        const kinds = inside.map(text => kindOf(text).kind), out = reach === 'legs' ? ['face'] : reach === 'head' ? [...FEET, 'lower'] : reach === 'thighs' ? ['foot'] : FEET;
        return kinds.length && out.includes(kinds[0]) && kinds.every(kind => !kind || out.includes(kind)) ? '' : source;
    }
    // Whole sentences are a story about the clothes, not a list of garments.
    if (/[.!?]\s+\S/.test(source)) return source;
    const [, body, note = ''] = source.match(/^([\s\S]*?)(\s*\([^()]*\))?$/);
    if (!body.trim()) return source;
    if (reach === 'legs') return details(body).every((part, index) => { const { kind } = kindOf(part.text); return kind === 'face' || (index && !kind); }) ? '' : source;
    const kind = kindOf(body).kind;
    if (!kind && !details(body).some(part => kindOf(part.text).kind)) {
        if (reach !== 'thighs' && LOW_DETAIL.test(body.trim()) && low(body)) return '';
    }
    const words = shorten(body, reach);
    if (!words) return '';
    return words === tidy(body) ? source : words + (low(note) ? '' : note);
}

// Lists --------------------------------------------------------------------------

/** Text and separators by turns. Brackets and weighted groups stay in one piece. */
function split(value) {
    const text = String(value || ''), out = [];
    let from = 0, depth = 0, weighted = false;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === ':' && text[i + 1] === ':') { weighted = !weighted; i++; continue; }
        if ('{[('.includes(char)) depth++;
        else if ('}])'.includes(char)) depth = Math.max(0, depth - 1);
        if (depth || weighted || !/[,;\n]/.test(char)) continue;
        let end = i + 1;
        while (end < text.length && /[,;\n\s]/.test(text[end])) end++;
        out.push(text.slice(from, i), text.slice(i, end));
        from = end;
        i = end - 1;
    }
    out.push(text.slice(from));
    return out;
}
const fold = text => String(text).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();

/** `change` gets every phrase and returns it, a shorter one or ''. The strongest separator around a gap stays. */
function edit(text, change) {
    const tokens = split(text);
    let result = '', separator = '', changed = false;
    for (let i = 0; i < tokens.length; i += 2) {
        const words = tokens[i].trim() ? change(tokens[i], i / 2) : tokens[i];
        if (words !== tokens[i]) changed = true;
        if (words || !tokens[i]) { result += (result ? separator : '') + words; separator = tokens[i + 1] || ''; }
        else if (!/[;\n]/.test(separator)) separator = tokens[i + 1] || separator;
    }
    return changed ? result : String(text || '');
}

const FEET_IN_ACTION = new RegExp('\\b(?:' + FOOT + '|' + LEGWEAR + '|foot|feet|toes?)\\b', 'i');
const LOWER_IN_ACTION = new RegExp('\\b(?:' + LOWER + '|hems?)\\b', 'i');
const LONG_IN_ACTION = /\b(?:hems?|skirts?|slits?|(?:dress|gown|skirt|robe|long|her|his|the) train(?! (?:station|car|carriage|compartment|window|platform|ride|seat|door|track)))\b/i;
/** Words that only look like feet: "ten feet away", "foot of the bed", "a block of flats", "feet out of frame". */
const NOT_FEET = /\b(?:(?:\d+|a few|few|several|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|hundred) (?:feet|foot)|foot of|(?:block of|the) flats|(?:gas|water|petrol|fuel) pumps?|(?:feet|foot|legs?|shoes) (?:are |is )?(?:out of|outside|not in) (?:the )?frame)\b/gi;

/**
 * Clothes of one person for one framing. `action`: what happens in the picture.
 * A garment the action needs stays whole: somebody who laces a boot must have the boot.
 * `paint`: what is known about the distance to the face and the hands, see framePaint. `behind` in it: the person shows the back.
 */
export function frameWardrobe(wear, view, action = '', known = null, paint = null) {
    const reach = Object.hasOwn(REACH, view) ? REACH[view] : '';
    if (!reach && !paint || !String(wear || '').trim()) return String(wear || '');
    const doing = String(action || '').replace(NOT_FEET, ' ');
    let gone = '';
    return edit(wear, token => {
        const text = token.trim();
        if (known && !known.has(fold(text))) return token;
        const painted = paint && framePaint(text, { ...paint, view: view || '' }), back = paint?.behind ? backWords(text, paint.words) : undefined;
        if (typeof painted === 'string') return painted && back !== undefined ? back : painted === text ? token : painted;
        if (back === '') return '';
        const now = back || text, whole = back ? token.replace(text, () => back) : token;
        if (!reach) return whole;
        const { kind } = kindOf(text.split(/\s(?:with|and)\s/i)[0]);
        if (reach !== 'legs') {
            if (FEET_IN_ACTION.test(doing) && (FEET.includes(kind) || FOOT_RU.test(text))) return whole;
            if (kind === 'lower' && LOWER_IN_ACTION.test(doing)) return whole;
            if (kind === 'long' && LONG_IN_ACTION.test(doing)) return whole;
            // "black boots, worn soles": a separate detail leaves together with its shoes.
            if (FEET.includes(gone) && !kind && SHOE_DETAIL.test(text)) return '';
            if (!gone && !kind && SHOE_DETAIL.test(text)) return token;
        }
        const words = framePiece(now, reach);
        if (kind) gone = words ? '' : kind;
        return words === now ? whole : words;
    });
}

// The whole picture ----------------------------------------------------------------

const WIDE = /\b(?:full[- ]body|full[- ]figure|full[- ]length(?!\s+(?:mirror|window|curtain|zip\w*|coat|dress|gown|skirt|robe))|long shot|wide shot|(?:very |extreme )?wide (?:establishing )?shot|establishing shot|full shot|head[- ]to[- ]toe)\b/i;
const NARROW = /\b(?:upper[- ]body|(?:from the )?waist[- ]up|chest[- ]up|head[- ]and[- ]shoulders|bust[- ](?:shot|portrait|up)|half[- ]body|medium close[- ]?up|(?:medium|mid)(?:[- ]two|[- ]three|[- ]group)?[- ]?shot|close[- ]?up portrait|portrait shot)\b/i;
/** Only in the words about the whole picture: "close-up of the letter" in the scene says nothing about people. */
const OPENING_NARROW = /\b(?:close[- ]?up|portrait(?!\s+(?:orientation|format|mode|ratio))|selfie)\b/i;
const THIGHS = /\b(?:cowboy shot|american shot|medium[- ]full shot|(?:thighs?|knees?)-up|(?:feet|foot) out of frame)\b/i;
const FRAMED = /\b(?:close[- ]?ups?|portraits?|bust|selfie|head out of frame)\b/i;
const PAGE = /\bPanel\s+\d+\s*:|\b(?:\d+|two|three|four|several|multiple)\s+(?:\w+\s+)?(?:panels?|views?|frames)\b|\b(?:diptych|triptych|collage|comic page|split screen|inset)\b/i;

// The framing by name -----------------------------------------------------------------

/** The names are the words NovelAI itself uses for the camera. `said`: the same inside a sentence. */
export const FRAMES = Object.freeze({
    portrait: { view: 'head', said: 'head-and-shoulders shot', shows: 'head and shoulders' },
    'upper body': { view: 'upper_front', said: 'waist-up shot', shows: 'from the waist up' },
    'cowboy shot': { view: 'thighs', said: 'thighs-up shot', shows: 'from the middle of the thighs up' },
    'full body': { view: '', said: 'full-body shot', shows: 'the whole figure with the feet' },
});
const viewOf = name => FRAMES[name]?.view || '';
const medium = text => text.replace(/\bmedium[- ]full shot\b/gi, 'cowboy shot');

/** The framing a model has named in its own words, or '' when nothing can be recognised. */
export function frameName(value) {
    const text = medium(typeof value === 'string' ? value : '').trim();
    if (/^detail\b/i.test(text)) return 'detail';
    if (WIDE.test(text)) return 'full body';
    if (THIGHS.test(text) || /\b(?:thighs?|knees?) up\b/i.test(text)) return 'cowboy shot';
    // "Close-up of her legs", "waist-down": narrow, but not a portrait.
    if (/\b(?:legs?|feet|foot|boots?|shoes?|steps|thighs?|knees?|hips?|lap|lower[- ]body|waist[- ]down)\b/i.test(text)) return 'detail';
    return /\bhead[- ]and[- ]shoulders\b|\bclose[- ]?up portrait\b|\bportrait shot\b/i.test(text) ? 'portrait' : NARROW.test(text) || /\bbust\b/i.test(text) ? 'upper body' : /\b(?:close[- ]?up|portrait|face)\b/i.test(text) ? 'portrait' : '';
}

/** What the director is told about the framing. `chosen`: the player has decided. `slots`: the answer has fields. */
export function frameInstruction({ chosen = '', slots = true, markers = false, page = false } = {}) {
    const values = Object.entries(FRAMES).map(([name, { shows }]) => '"' + name + '": ' + shows).join('\n') + '\n"detail": a close view of hands, an object or another part.\n';
    if (page) return !slots ? '' : '\n\nFRAMING FIELD: decide the framing of every panel before you describe the people. In every character entry add the object field "frame" right after "name", although the schema and the SAMPLE do not show it. It has one key for each panel where this character is visible, the number of the panel. Example: "frame":{"1":"cowboy shot","2":"portrait"}. Every value is exactly one of:\n'
        + values + 'Vary the framing between the panels, and choose "full body" only when the legs, the feet or the whole pose matter. Name the same framing in the description of the panel. The wardrobe holds the clothing that is visible in at least one panel.'
        + (markers ? ' The preset of a NESS_VIS marker agrees with the widest panel of this character.' : '');
    const picked = Object.hasOwn(FRAMES, chosen) ? chosen : '';
    const field = 'Add the string field "frame" to the JSON object right after "aspect_ratio", although the schema and the SAMPLE do not show it.';
    const agree = ' Keep the poses, the visible clothing and the words about the camera in agreement with it.'
        + (markers ? ' The preset of every NESS_VIS marker agrees too: full_front and full_back belong only to "full body".' : '');
    if (picked) return '\n\nFRAMING CHOSEN BY THE USER: "' + picked + '", ' + FRAMES[picked].shows + '. It overrides every other direction about shot size, including composition wishes and examples. '
        + (slots ? field + ' Its value is exactly "' + picked + '". ' : '') + 'Name this framing in the general description of the picture and no other shot size.' + agree;
    if (!slots) return '';
    return '\n\nFRAMING FIELD: decide how much of the people the picture shows before you describe them. ' + field + ' Its value is exactly one of:\n'
        + values + 'Composition wishes about the shot size come first. Otherwise choose what the moment needs, and "full body" only when the legs, the feet or the whole pose matter.'
        + ' If one person is seen differently from the others, add "frame" to this character right after "name".' + agree;
}

const QUOTED = '"[^"\\n]*"|“[^”\\n]*”|«[^»\\n]*»|\\s\'[^\'\\n]*\'(?=[\\s,.;)]|$)';
const NOUN = '(?:[- ]+(?:shot|portrait|framing|view|frame|crop)\\b)?';
const CLOSE = '\\b(?:(?:extreme|tight|very|intimate) )?close[- ]?up\\b';
const CAMERA = Object.fromEntries([['opening', CLOSE + '|' + OPENING_NARROW.source], ['scene', CLOSE + '(?:\\s+(?:of|on)\\s+(?:her|his|their|the)\\s+faces?\\b)?'], ['tags', CLOSE + '(?:\\s+(?:of|on)\\s+(?:her|his|their|the)\\s+faces?\\b)?|\\bportrait\\b']]
    .map(([place, close]) => [place, new RegExp(QUOTED + '|(?:\\ban\\s+)?(?:\\bmedium[- ](?:full|long|wide) shot\\b|' + [WIDE.source, THIGHS.source, NARROW.source, close].join('|') + ')' + NOUN, 'gi')]));
const ENDS = /^\s*(?:$|[,;.:|)\]}\n]|::)/;
/** What may stand after a word for the framing. Anything else is a thing: "full-body mirror", "upper body strength". */
const GOES_ON = /^\s+(?:in|at|on|with|by|from|against|while|as|and|or|showing|illustration|image|picture|photo\w*|art\w*|drawing|composition)\b/i;

/**
 * The player has decided: other words for the shot size give way. Printed words, things and bodies keep theirs:
 * a sign "Full Body Gym", a full-body mirror, mud on her upper body, soaked from head to toe.
 */
function obey(text, frame, place = 'scene') {
    const said = FRAMES[frame].said;
    let changed = false;
    const now = text.replace(CAMERA[place], (found, offset) => {
        if (/^\s?["“«']/.test(found)) return found;
        const words = found.replace(/^an\s+/i, ''), after = text.slice(offset + found.length, offset + found.length + 24), before = text.slice(Math.max(0, offset - 40), offset);
        const shot = /(?:shot|portrait|framing|view|frame|crop)$/i.test(words), alone = ENDS.test(after), first = /(?:^|[,;.:|([{\n])\s*$/.test(before);
        if (/^\s+(?:glass|put|clock|painting|orientation|format|mode|ratio)\b/i.test(after)) return found;
        if (!shot && (/^head/i.test(words) && /toe$/i.test(words) ? !(first && alone) : /^knee/i.test(words) ? !alone
            : !(alone || GOES_ON.test(after) || /^\s+of\b/i.test(after) && (place === 'opening' || !/^(?:\w+ )?close/i.test(words))))) return found;
        if (!shot && /body$/i.test(words) && /\b(?:his|her|their|its|the|my|your|[a-z]+'s|on|across|over|around|along)\s+$/i.test(before)) return found;
        if (place === 'tags' && /^portrait$/i.test(words) && !(first && alone)) return found;
        if (frameName(words) === frame) return found;
        changed = true;
        const group = words.match(/\b(two|three|group)[- ]?shot\b/i)?.[1].toLowerCase();
        const next = (/^from\b/i.test(words) ? 'as a ' : words === found ? '' : 'a ') + (group ? said.replace(/shot$/, group + '-shot') : said);
        return /^[A-Z][a-z]/.test(found) ? next[0].toUpperCase() + next.slice(1) : next;
    });
    if (!changed) return now;
    // Two different words for the framing have become the same one.
    let had = false;
    return edit(now, token => {
        if (fold(token) === said && had) return '';
        had ||= token.toLowerCase().includes(said);
        return token;
    });
}
function narrower(appearance, frame) {
    if (frame === 'full body') return appearance;
    return appearance.replace(/(\[\[NESS_VIS:[^\]:|\r\n]*:)(?:(?:full|upper)_(front|back)|legs)(?=\]\])/gi, (all, start, side = 'front') => {
        if (/front/i.test(side) && frame === 'portrait') return start + 'head';
        return start + 'upper_' + side.toLowerCase();
    });
}

/**
 * Which part of the person the picture shows: the choice of the player, then the marker of the library,
 * then the framing the director has named, then plain words about the camera.
 */
function views({ text, opening = '', people, strict, frame = '', chosen = false }) {
    text = medium(text);
    const marked = people.map(person => person.appearance.match(VIEW)?.[1].toLowerCase() || '').map(view => frame && view === 'none' ? '' : view);
    const whole = marked.some(view => view.startsWith('full_'));
    if (chosen && !strict) return people.map(() => viewOf(frame));
    const wide = WIDE.test(text);
    // Words about a wide picture and a narrow framing: only "full body" for the picture explains that somebody is seen closer.
    const own = people.map(person => strict || wide && frame !== 'full body' ? '' : frameName(person.frame));
    // "Full body" next to an upper-body marker: the director contradicts itself, so nothing is certain.
    if ((wide || !strict && frame === 'full body') && !whole) return own.map(viewOf);
    if (strict) return marked.map(view => view || 'head');
    if (whole || frame === 'detail' || PAGE.test(text)) return marked.map((view, i) => view || viewOf(own[i]));
    if (THIGHS.test(text) || frame === 'cowboy shot') return marked.map((view, i) => !view || view.startsWith('upper_') ? own[i] ? viewOf(own[i]) : 'thighs' : view);
    return marked.map((view, i) => view || (own[i] ? viewOf(own[i]) : viewOf(frame) || (NARROW.test(text) || OPENING_NARROW.test(opening) ? 'upper_front' : '')));
}

/**
 * Whether a person shows the back. The marker of the library knows it for certain, on a page only it counts: one record of clothes serves all the panels.
 * `camera`: the words about the whole picture, `scene`: the rest of it, which speaks of this person only when nobody else is there.
 * `hint`: the view the director once chose for a card without traits for it. The words of the picture are stronger.
 */
function turned({ appearance = '', action = '', hint = '' }, { camera = '', scene = '', alone = false, single = true }) {
    const marker = appearance.match(VIEW)?.[1].toLowerCase() || '';
    if (/_(?:back|front)$|^face$/.test(marker)) return marker.endsWith('_back');
    const chosen = String(hint).endsWith('_back');
    if (!single) return chosen;
    const unsaid = text => String(text).replace(new RegExp(QUOTED, 'g'), ' ');
    const does = aboutSelf(unsaid(action));
    return facesAway(does) || !facesUs(does) && (facesAway(unsaid(camera)) || alone && facesAway(unsaid(scene)) || chosen && !(alone && facesUs(unsaid(camera + '. ' + scene))));
}

/** Whether the text still names this framing outside of printed words. */
export const tagged = (text, frame) => new RegExp('\\b' + frame.replace(' ', '[- ]') + '\\b', 'i').test(text.replace(new RegExp(QUOTED, 'g'), ' '));

const WIDTH = ['head', 'upper', 'thighs', ''];
const widthOf = view => WIDTH.indexOf(Object.hasOwn(REACH, view) ? REACH[view] : '');

const NUMBERS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const WHOLE = /\b(?:whole|entire|complete)[- ](?:figure|body)\b|\bwide[- ](?:angle|framing|view)\b/i;
const isWide = text => WIDE.test(text) || WHOLE.test(text);

/** The panels a text names: "Panel 2:", "Panels 1 and 3", "Panels 1-3". */
function panelsIn(text) {
    const found = new Set();
    for (const [, list] of text.matchAll(/\bPanels?\s+(\d{1,3}(?:\s*(?:,|&|and|to|through|[-–—])\s*(?:and\s+)?\d{1,3}\b)*)/gi)) {
        let last = 0;
        for (const [, dash, number] of list.matchAll(/(to|through|[-–—])?\s*(\d+)/gi)) {
            for (let n = dash && last ? last + 1 : Number(number); n <= Number(number); n++) found.add(n);
            last = Number(number);
        }
    }
    return found;
}

/**
 * The widest framing of one person on a page, or '' when anything is missing or unclear: then nothing is decided here.
 * A panel of details is unclear too: hands may rest on a lap.
 */
function widest({ name = '', frame, action = '' }, scene, opening) {
    const parts = [...scene.matchAll(/\bPanel\s+(\d+)\s*:([\s\S]*?)(?=\bPanel\s+\d+\s*:|$)/gi)].map(match => [Number(match[1]), medium(match[2])]);
    const around = medium(opening + '. ' + (parts.length ? scene.slice(0, scene.search(/\bPanel\s+\d+\s*:/i)) : scene));
    if (isWide(around)) return '';
    const everywhere = typeof frame === 'string';
    const rows = everywhere ? [[0, frame]] : Array.isArray(frame) ? frame.map((value, i) => [value?.panel ?? i + 1, value?.frame ?? value]) : frame && typeof frame === 'object' ? Object.entries(frame) : [];
    const named = new Map(rows.map(([panel, value]) => [Number(String(panel).match(/^\D*(\d+)\D*$/)?.[1]), frameName(value)]));
    if (!rows.length || named.has(NaN) || [...named.values()].some(value => !Object.hasOwn(FRAMES, value))) return '';
    if (everywhere) return parts.some(([, text]) => isWide(text)) ? '' : named.get(0);
    // Every panel with this person must have a framing. Without labels in the action it may be any panel.
    const labelled = /\b(?:all|each|every|both)\s+(?:of the )?panels?\b/i.test(action) ? new Set() : panelsIn(action);
    const total = Number(opening.match(/\b(\d+)(?:[- ]\w+)?[- ]panels?\b/i)?.[1]) || NUMBERS.indexOf(opening.match(/\b([a-z]+)(?:[- ]\w+)?[- ]panels?\b/i)?.[1].toLowerCase() || '-');
    const needed = labelled.size ? [...labelled] : parts.length ? parts.map(([panel]) => panel) : Array.from({ length: Math.max(0, total) }, (_, i) => i + 1);
    if (needed.some(panel => !named.has(panel))) return '';
    if (name && parts.some(([panel, text]) => !named.has(panel) && text.toLowerCase().includes(name.toLowerCase()))) return '';
    if (parts.some(([panel, text]) => named.has(panel) && isWide(text))) return '';
    if (parts.some(([panel, text]) => named.has(panel) && THIGHS.test(text))) named.set(0, 'cowboy shot');
    return [...named.values()].reduce((best, value) => widthOf(viewOf(value)) > widthOf(viewOf(best)) ? value : best);
}

/** A page has one record of clothes for all its panels, so a garment leaves only when no panel can show it. */
function pageViews(people, scene, opening, before) {
    return people.map((person, i) => {
        const name = widest(person, scene, opening), marker = person.appearance.match(VIEW)?.[1].toLowerCase() || '', view = viewOf(name);
        if (!name || /^(?:full_|legs$)/.test(marker)) return before[i];
        return Object.hasOwn(REACH, marker) && widthOf(marker) > widthOf(view) ? marker : view;
    });
}

/** The word for the camera, when everybody is cropped and the director has not named the framing. */
function missingTag(text, shown, frame = '', people = []) {
    if (Object.hasOwn(FRAMES, frame)) {
        const against = frame !== 'full body' && people.some(person => /:full_(?:front|back)\]\]/i.test(person.appearance));
        const wider = people.some(person => { const name = frameName(person.frame); return Object.hasOwn(FRAMES, name) && widthOf(viewOf(name)) > widthOf(viewOf(frame)); });
        return against || wider || [FRAMED, THIGHS, NARROW, WIDE, PAGE].some(words => words.test(text)) ? '' : frame;
    }
    if (frame === 'detail') return '';
    if (!shown.length || shown.some(view => !Object.hasOwn(TAG, view)) || FRAMED.test(text) || THIGHS.test(text) || NARROW.test(text) || WIDE.test(text) || PAGE.test(text)) return '';
    const order = ['face', 'head', 'upper_back', 'upper_front'];
    return TAG[[...shown].sort((a, b) => order.indexOf(b) - order.indexOf(a))[0]];
}

/**
 * Slots of the structured director. `single`: one illustration, not a page.
 * `strict`: the scrapbook, which never shows anybody below the waist.
 * `frame`: the framing the director has named. `chosen`: the framing of the player, it wins over everything.
 * `fit`: whether clothes are fitted at all, a chosen framing works without it too.
 * `words`: the short descriptions of make-up and nails, see paintWords.
 */
export function frameSlots({ opening = '', scene = '', characters = [], single = true, strict = false, frame = '', chosen = '', fit = true, words = null }) {
    const mine = single && !strict && Object.hasOwn(FRAMES, chosen) ? chosen : '';
    const named = mine || (single && !strict ? frameName(frame) : '');
    if (mine) {
        opening = obey(opening, mine, 'opening'); scene = obey(scene, mine);
        characters = characters.map(person => ({ ...person, appearance: narrower(person.appearance, mine) }));
    }
    const text = opening + '. ' + scene, doing = [scene, ...characters.map(person => person.action)].join('. ');
    const seen = views({ text, opening, people: single ? characters : characters.map(person => ({ ...person, frame: '' })), strict, frame: named, chosen: Boolean(mine) });
    const shown = single || strict ? seen : pageViews(characters, scene, opening, seen);
    const tag = mine ? tagged(opening, mine) ? '' : mine : single && !strict ? missingTag(text, shown, named, characters) : '';
    return {
        opening: tag ? trimEnd(opening) + ', ' + tag : opening,
        scene,
        characters: characters.map((person, index) => {
            if (!fit) return person;
            const wardrobe = frameWardrobe(person.wardrobe, shown[index], doing, null, {
                words, behind: turned(person, { camera: opening, scene, alone: characters.length === 1, single: single && !strict }), own: String(person.action || ''), detail: named === 'detail' ? text + '. ' + (person.action || '') : '',
                sure: single && !strict && (named === 'full body' || /:full_/i.test(person.appearance) || shown[index] === 'thighs' || isWide(text)),
            });
            return wardrobe === person.wardrobe ? person : { ...person, wardrobe };
        }),
    };
}

/**
 * The finished prompt of a director without slots. Clothes and actions stand there side by side,
 * so only phrases copied from the wardrobe records are touched.
 */
export function framePrompt(prompt, { wardrobe = [], single = true, chosen = '', fit = true, words: paints = null } = {}) {
    const source = String(prompt || ''), end = source.search(/\r?\n[ \t]*\r?\nText:/), visual = end < 0 ? source : source.slice(0, end);
    const starts = [...visual.matchAll(/\|[ \t]*(?:boy|girl|cat|dog|other)[ \t]*,/gi)].map(match => match.index);
    const mine = single && Object.hasOwn(FRAMES, chosen) ? chosen : '';
    if (!starts.length && !mine) return source;
    let base = visual.slice(0, starts[0] ?? visual.length), sections = starts.map((from, i) => visual.slice(from, starts[i + 1]));
    if (mine) { base = obey(base, mine, 'tags'); sections = sections.map(section => narrower(section, mine)); }
    const known = new Set([...wardrobe].flatMap(text => split(text).filter((_, i) => i % 2 === 0)).map(fold).filter(Boolean));
    const doing = [base, ...sections.map(section => edit(section, token => known.has(fold(token)) ? '' : token))].join('. ');
    const shown = views({ text: base, people: sections.map(appearance => ({ appearance })), strict: false, frame: mine, chosen: Boolean(mine) });
    const tag = mine ? tagged(base, mine) ? '' : mine : single ? missingTag(base, shown) : '';
    const words = trimEnd(base);
    const framed = tag && words ? words + (/[.!?]$/.test(words) ? ' ' : ', ') + tag + (base.slice(words.length).match(/\s+$/)?.[0] || (sections.length ? ' ' : '')) : base;
    // Without sections the clothes stand in the common text.
    const common = sections.length || !fit ? framed : frameWardrobe(framed, viewOf(mine), edit(base, token => known.has(fold(token)) ? '' : token), known, { words: paints, behind: turned({}, { camera: base, single }), own: base, sure: Boolean(mine) });
    return common + sections.map((section, i) => {
        const body = section.trimEnd();
        if (!fit) return section;
        const own = edit(section, token => known.has(fold(token)) ? '' : token);
        return frameWardrobe(body, shown[i], doing, known, {
            words: paints, own, behind: turned({ appearance: section, action: own }, { camera: sections.length === 1 ? base : awayForAll(base), single }),
            sure: single && (mine === 'full body' || shown[i] === 'thighs' || /:full_/i.test(section) || isWide(base)),
        }) + section.slice(body.length);
    }).join('') + (end < 0 ? '' : source.slice(end));
}
