// Make-up and nails of an outfit. They are not clothes: they cover nothing, and how much is said about
// them depends on how close the camera is. Pure text rules: no DOM, no network, no model calls.

export const PAINT_SLOTS = Object.freeze({ makeup: 'Макияж', nails: 'Ногти' });
export const isPaint = piece => Object.hasOwn(PAINT_SLOTS, String(piece?.slot));
/** Whether anything here is really worn, and not only painted on. */
export const hasClothes = pieces => (Array.isArray(pieces) ? pieces : []).some(piece => !isPaint(piece));

const NAILS = /\b(?:nail (?:polish|varnish|lacquer|art)|(?:finger|toe)?nails?|manicure|pedicure)$/i;
const MAKEUP = /\b(?:lipsticks?|lip ?(?:gloss|liner|tint|stain|balm)|lips|eye ?liner|(?:cat|smok(?:e)?y) eyes?|eye ?shadows?|mascara|kohl|(?:eye ?)?lashes|blush(?:er)?|rouge|highlight(?:er)?|contour(?:ing)?|bronzer|foundation|concealer|beauty (?:marks?|spots?)|(?:faux|painted) freckles|(?:eye ?)?brows?|(?:face|war) ?paint|make-?up|(?:face|eye) (?:gems|pearls|rhinestones|glitter))$/i;
const NAILS_RU = /(?:^|[^а-яё])(?:ногт|ноготк|маникюр|педикюр|лак(?:ом)? (?:для|на) ногт)/i;
const MAKEUP_RU = /(?:^|[^а-яё])(?:помад|блеск(?:ом)? для губ|подводк|стрелк[аи] (?:на|для) (?:глаз|век)|тен(?:и|ями) (?:для|на) (?:век|глаз)|туш(?:ь|ью)(?![а-яё])|румян|хайлайтер|макияж|мейк|накладн[а-яё]+ ресниц)/i;
const TOES = /\b(?:toe ?nails?|pedicure)\b|педикюр|на ногах/i;
/** Everything after these words is a detail of what stands before them. */
const DETAILS = /\s(?:with|on|at|in|along|across|over|under|around|above|below|from|featuring|that|which|с|со|на|в|по|вдоль)\s/i;

/** "Стрелки на глазах" are named by the words after "на" as well. */
const DETAILS_RU = /\s(?:с|со|в|по|вдоль)\s/i;

const fold = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
/** "glossy berry lipstick with a dark outline" → "glossy berry lipstick". */
export const paintHead = text => String(text ?? '').split(DETAILS)[0].trim();

/** 'makeup', 'nails' or '': what these words name. "White top with a lipstick print" is a top. */
export function paintKind(text) {
    const words = String(text ?? '').trim(), head = paintHead(words), russian = words.split(DETAILS_RU)[0];
    if (NAILS.test(head) || NAILS_RU.test(russian)) return 'nails';
    return MAKEUP.test(head) || MAKEUP_RU.test(russian) ? 'makeup' : '';
}

/** People whose record holds make-up and nothing else. `records`: [name, text] pairs. */
export const paintedNames = records => [...records].filter(([, text]) => { const parts = String(text ?? '').split(/[,;\n]/).map(part => part.trim()).filter(Boolean); return parts.length > 0 && parts.every(paintKind); }).map(([name]) => name);

/** A comma would cut one lipstick into two things, and "nude" is a colour here, not a state of the person. */
export const cleanPaint = text => String(text ?? '').replace(/\s*[,;]+\s*/g, ' and ').replace(/\bnude\b/gi, 'beige').trim();

/**
 * The words for a picture where the face or the hand is small. `brief` is what the model or the player wrote
 * for it; an empty one means "nobody would notice it from there". Nothing written: the detailed words without details.
 */
export const shortPaint = piece => piece.brief || paintHead(piece.text);

/** The short words for every description that may turn up in a wardrobe record. */
export function paintWords(pieces) {
    return new Map(pieces.filter(isPaint).map(piece => [fold(piece.text), { slot: piece.slot, brief: piece.brief }]));
}

const HANDS = /\b(?:hands?|fingers?|fingertips?|palms?|fists?|nails?|manicure|knuckles|holding|holds|clutch\w*|clasp\w*|grip\w*|cupping|pinch\w*)\b/i;
const FEET = /\b(?:barefoot|bare feet|foot|feet|toes?)\b/i;
const FACE = /\b(?:face|lips?|mouth|eyes?|eyelids?|eyelash\w*|lashes|cheeks?|make-?up|lipstick)\b/i;
const LOOKS_BACK = /\b(?:look\w*|glanc\w*|turn\w*|peek\w*) (?:back|behind|over (?:her|his|their|the|one) (?:\w+ )?shoulder)|\b(?:face|head) turned\b|\bprofile\b/i;

/**
 * One phrase of the wardrobe for one picture. null: these are not make-up or nails. '': the picture cannot show it.
 * `view`: which part of the person is shown. `sure`: the figure is certainly small, not just "nothing is known".
 * `own`: what this person does. `detail`: the words of a picture that shows a part of somebody.
 */
export function framePaint(phrase, { view = '', sure = false, own = '', detail = '', words = null } = {}) {
    const [, body, note = ''] = String(phrase).trim().match(/^([\s\S]*?)(\s*\([^()]*\))?$/);
    const known = words?.get(fold(body)), kind = known?.slot || paintKind(body);
    if (!kind) return null;
    const near = body + note, short = shortPaint({ text: body, brief: known?.brief }) + note;
    // What the story did to it is worth a few words even from afar.
    const far = sure && known && known.brief === '' && !note ? '' : short;
    const middle = view.startsWith('upper_'), close = view === 'head' || view === 'face';
    if (kind === 'nails') {
        if (TOES.test(body)) return view === 'legs' || detail && FEET.test(detail) ? near : close || middle || view === 'arms' || detail ? '' : far;
        if (view === 'arms') return near;
        if (view === 'legs') return '';
        if (detail) return HANDS.test(detail) ? near : FACE.test(detail) || FEET.test(detail) ? '' : short;
        return close ? HANDS.test(own) ? near : '' : middle ? short : far;
    }
    if (close) return near;
    if (view === 'legs' || view === 'arms' || view.endsWith('_back') && !LOOKS_BACK.test(own)) return '';
    if (detail) return FACE.test(detail) ? near : HANDS.test(detail) || FEET.test(detail) ? '' : short;
    return middle ? short : far;
}

// The dressing table ----------------------------------------------------------

/** What a choice for one slot may say instead of the id of a look. */
export const WASHED = '', AS_OUTFIT = 'auto';
export const hasSlot = (look, slot) => Boolean(look?.pieces?.some(piece => piece.slot === slot));

/**
 * Which look a choice { makeup, nails } gives to this slot.
 * undefined: nothing is decided here, null: washed off on purpose.
 */
export function pickLook(choice, slot, looks) {
    if (!choice || typeof choice !== 'object') return undefined;
    const own = Object.hasOwn(choice, slot) ? choice[slot] : undefined;
    if (own === WASHED) return null;
    if (own === AS_OUTFIT) return undefined;
    const find = id => id && id !== AS_OUTFIT ? looks.find(look => look.id === id && hasSlot(look, slot)) : undefined;
    // Nails were added to the look after it had been put on: they belong to it too.
    return find(own) || Object.values(choice).map(find).find(Boolean);
}

/** Where the make-up and the nails come from: { makeup: { from, look }, nails: … }; from: 'now', 'outfit', 'own', 'washed' or ''. */
export function paintSources(outfit, choice, looks) {
    return Object.fromEntries(Object.keys(PAINT_SLOTS).map(slot => {
        const now = pickLook(choice, slot, looks);
        if (now) return [slot, { from: 'now', look: now }];
        if (now === null) return [slot, { from: 'washed', look: null }];
        const pinned = pickLook(outfit?.paint, slot, looks);
        if (pinned) return [slot, { from: 'outfit', look: pinned }];
        return [slot, { from: hasSlot(outfit, slot) ? 'own' : '', look: null }];
    }));
}

/**
 * The outfit with the make-up that is really on: put on now, then pinned to the outfit, then read from its photo.
 * They replace one another and never mix: two lipsticks at once would confuse the artist.
 * Without the table it is the very same object. `look` on a piece tells where it lies, `now`: it does not depend on the outfit.
 */
export function paintOutfit(outfit, choice, looks) {
    const list = Array.isArray(looks) ? looks : [];
    if (!list.length && !choice) return outfit;
    const sources = paintSources(outfit, choice, list), taken = Object.keys(sources).filter(slot => ['now', 'outfit', 'washed'].includes(sources[slot].from));
    if (!taken.length) return outfit;
    return { ...outfit, pieces: [
        ...outfit.pieces.filter(piece => !taken.includes(piece.slot)),
        ...taken.flatMap(slot => { const { from, look } = sources[slot]; return look ? look.pieces.filter(piece => piece.slot === slot).map(piece => ({ ...piece, look: look.id, ...(from === 'now' ? { now: true } : {}) })) : []; }),
    ] };
}

// How a thing looks in the drawer: its kind and its shade. Nothing here goes to the artist.
const KINDS = [
    ['gems', /\b(?:gems?|rhinestones?|glitter|sequins?)$|страз|блестк/i], ['gloss', /\blip ?(?:gloss|tint|balm|oil)$|блеск|тинт/i],
    ['lips', /\b(?:lipsticks?|lips|lip ?(?:liner|stain))$|помад|губ/i], ['lashes', /\b(?:mascara|(?:eye ?)?lashes)$|туш|ресниц/i],
    ['liner', /\b(?:eye ?liner|kohl|(?:cat|smok(?:e)?y) eyes?)$|подводк|стрелк|кайал/i], ['shadow', /\beye ?shadows?$|тен(?:и|ями)/i],
    ['brows', /\bbrows?$|\beyebrows?$|бров/i], ['cheeks', /\b(?:blush(?:er)?|rouge|bronzer|highlight(?:er)?|contour(?:ing)?|foundation|concealer)$|румян|хайлайтер|бронзер|скульптор|контуринг|консилер|тональ/i],
];
/** 'lips', 'gloss', 'liner', 'shadow', 'lashes', 'brows', 'cheeks', 'gems', 'toes', 'nails' or 'paint'. */
export function cosmeticOf(piece) {
    const text = String(piece?.text || ''), head = paintHead(text);
    if (piece?.slot === 'nails') return TOES.test(text) ? 'toes' : 'nails';
    return KINDS.find(([, test]) => test.test(head))?.[0] || KINDS.find(([, test]) => test.test(String(piece?.label || '')))?.[0] || 'paint';
}
const SHADES = [
    [/black|ч[её]рн/i, '#26232a'], [/burgundy|wine|oxblood|maroon|bordeaux|бордо|винн/i, '#6b1a2c'], [/berry|cranberry|ягодн/i, '#86234d'], [/plum|aubergine|слив|баклажан/i, '#5d2a55'],
    [/cherry|вишн/i, '#8f1730'], [/coral|коралл/i, '#ee6a55'], [/peach|apricot|персик|абрикос/i, '#f0a183'], [/rose gold|розов\S* золот/i, '#d99a86'], [/fuchsia|magenta|фукси|маджент/i, '#c8247d'],
    [/crimson|scarlet|\bred\b|красн|ал(?:ый|ая|ое|ые)(?![а-яё])/i, '#c0202f'], [/mauve|dusty rose|пыльн\S* роз/i, '#b0788c'], [/pink|\brosy?\b|роз/i, '#e2809f'], [/lilac|lavender|сирен|лаванд|лилов/i, '#ab8fd0'], [/purple|violet|фиолет/i, '#6d489f'],
    [/copper|terracotta|brick|медн|терракот|кирпич/i, '#b1593b'], [/bronze|бронз/i, '#96683c'], [/gold|золот/i, '#d0a240'], [/champagne|шампан/i, '#e6cfa6'], [/silver|chrome|серебр|хром/i, '#b9bfca'],
    [/pearl|ivory|white|milk|жемч|бел(?:ый|ая|ое|ые)|молочн/i, '#efe8e0'], [/gr[ae]y|smoke|smoky|charcoal|graphite|сер(?:ый|ая|ое|ые)|дымч|графит/i, '#6a6872'], [/teal|turquoise|бирюз/i, '#2f8f92'],
    [/navy|blue|cobalt|син(?:ий|яя|ее|ие)|голуб/i, '#37589f'], [/emerald|green|olive|зел[её]н|изумруд|оливк/i, '#3f7a56'], [/yellow|ж[её]лт/i, '#e3bf3c'], [/orange|оранж/i, '#e27a33'],
    [/caramel|toffee|карамел/i, '#a9673c'], [/chocolate|brown|taupe|коричн|шоколад|кофе/i, '#6f4a36'], [/beige|nude|sand|skin|беж|нюд|телесн|песочн/i, '#c99a80'], [/clear|transparent|прозрачн/i, '#ead9d6'],
];
const USUAL = { lips: '#b5566a', gloss: '#dc8a98', liner: '#26232a', shadow: '#8d7a86', lashes: '#26232a', brows: '#6f4a36', cheeks: '#e3958c', gems: '#cfd9ea', nails: '#d9a0a4', toes: '#d9a0a4', paint: '#8f8796' };
/**
 * The shade of the drawing. In the first words of an English description the colour nearest to the thing wins: "black cherry lipstick" is cherry.
 * In the rest it is the earliest one: "lipstick, berry with a black outline" is berry.
 */
export function shadeOf(piece) {
    for (const [words, last] of [[paintHead(piece?.text), true], [String(piece?.label || ''), false], [String(piece?.text || ''), false]]) {
        const found = SHADES.map(([test, colour]) => { const hit = test.exec(words); return hit && { at: hit.index, end: hit.index + hit[0].length, colour }; }).filter(Boolean)
            .sort((a, b) => last && b.end - a.end || a.at - b.at)[0];
        if (found) return found.colour;
    }
    return USUAL[cosmeticOf(piece)];
}
