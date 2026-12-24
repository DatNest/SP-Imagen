// Clothes that fit the framing. An image model tries to show everything it is told about:
// boots in the description of a waist-up picture push the camera back until they are visible.
// Pure text rules: no model calls, nothing is ever added to the clothes, only left out.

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
 */
export function frameWardrobe(wear, view, action = '', known = null) {
    const reach = Object.hasOwn(REACH, view) ? REACH[view] : '';
    if (!reach || !String(wear || '').trim()) return String(wear || '');
    const doing = String(action || '').replace(NOT_FEET, ' ');
    let gone = '';
    return edit(wear, token => {
        const text = token.trim();
        if (known && !known.has(fold(text))) return token;
        const { kind } = kindOf(text.split(/\s(?:with|and)\s/i)[0]);
        if (reach !== 'legs') {
            if (FEET_IN_ACTION.test(doing) && (FEET.includes(kind) || FOOT_RU.test(text))) return token;
            if (kind === 'lower' && LOWER_IN_ACTION.test(doing)) return token;
            if (kind === 'long' && LONG_IN_ACTION.test(doing)) return token;
            // "black boots, worn soles": a separate detail leaves together with its shoes.
            if (FEET.includes(gone) && !kind && SHOE_DETAIL.test(text)) return '';
            if (!gone && !kind && SHOE_DETAIL.test(text)) return token;
        }
        const words = framePiece(text, reach);
        if (kind) gone = words ? '' : kind;
        return words === text ? token : words;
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

/** Which part of the person the picture shows: the choice of the director first, then plain words about the camera. */
function views({ text, opening = '', people, strict }) {
    text = text.replace(/\bmedium[- ]full shot\b/gi, 'cowboy shot');
    const marked = people.map(person => person.appearance.match(VIEW)?.[1].toLowerCase() || '');
    const whole = marked.some(view => view.startsWith('full_'));
    // "Full body" next to an upper-body marker: the director contradicts itself, so nothing is certain.
    if (WIDE.test(text) && !whole) return people.map(() => '');
    if (strict) return marked.map(view => view || 'head');
    if (whole || PAGE.test(text)) return marked;
    if (THIGHS.test(text)) return marked.map(view => !view || view.startsWith('upper_') ? 'thighs' : view);
    return marked.map(view => view || (NARROW.test(text) || OPENING_NARROW.test(opening) ? 'upper_front' : ''));
}

/** The word for the camera, when everybody is cropped and the director has not named the framing. */
function missingTag(text, shown) {
    if (!shown.length || shown.some(view => !Object.hasOwn(TAG, view)) || FRAMED.test(text) || THIGHS.test(text) || NARROW.test(text) || WIDE.test(text) || PAGE.test(text)) return '';
    const order = ['face', 'head', 'upper_back', 'upper_front'];
    return TAG[[...shown].sort((a, b) => order.indexOf(b) - order.indexOf(a))[0]];
}

/**
 * Slots of the structured director. `single`: one illustration, not a page.
 * `strict`: the scrapbook, which never shows anybody below the waist.
 */
export function frameSlots({ opening = '', scene = '', characters = [], single = true, strict = false }) {
    const text = opening + '. ' + scene, doing = [scene, ...characters.map(person => person.action)].join('. ');
    const shown = views({ text, opening, people: characters, strict });
    const tag = single && !strict ? missingTag(text, shown) : '';
    return {
        opening: tag ? trimEnd(opening) + ', ' + tag : opening,
        characters: characters.map((person, index) => {
            const wardrobe = frameWardrobe(person.wardrobe, shown[index], doing);
            return wardrobe === person.wardrobe ? person : { ...person, wardrobe };
        }),
    };
}

/**
 * The finished prompt of a director without slots. Clothes and actions stand there side by side,
 * so only phrases copied from the wardrobe records are touched.
 */
export function framePrompt(prompt, { wardrobe = [], single = true } = {}) {
    const source = String(prompt || ''), end = source.search(/\r?\n[ \t]*\r?\nText:/), visual = end < 0 ? source : source.slice(0, end);
    const starts = [...visual.matchAll(/\|[ \t]*(?:boy|girl|cat|dog|other)[ \t]*,/gi)].map(match => match.index);
    if (!starts.length) return source;
    const base = visual.slice(0, starts[0]), sections = starts.map((from, i) => visual.slice(from, starts[i + 1]));
    const known = new Set([...wardrobe].flatMap(text => split(text).filter((_, i) => i % 2 === 0)).map(fold).filter(Boolean));
    const doing = [base, ...sections.map(section => edit(section, token => known.has(fold(token)) ? '' : token))].join('. ');
    const shown = views({ text: base, people: sections.map(appearance => ({ appearance })), strict: false });
    const tag = single ? missingTag(base, shown) : '';
    const words = trimEnd(base);
    const framed = tag && words ? words + (/[.!?]$/.test(words) ? ' ' : ', ') + tag + (base.slice(words.length).match(/\s+$/)?.[0] || ' ') : base;
    return framed + sections.map((section, i) => {
        const body = section.trimEnd();
        return frameWardrobe(body, shown[i], doing, known) + section.slice(body.length);
    }).join('') + (end < 0 ? '' : source.slice(end));
}
