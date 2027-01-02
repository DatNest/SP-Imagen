// What of a grown-up person shows when the clothes of a part of the body are left out of a wardrobe picture,
// and what of the card goes with it: the marks of "Под одеждой" and the anatomy of "NSFW".
// Nothing is said of a part the outfit never covered: a saved top alone is not a person without trousers.
// Pure text rules: no DOM, no network, no model calls.

import { formatSkinParts } from './appearance-board.js';
import { withAutoRegionAssignments } from './appearance-mode-state.js';
import { prepareBodyAppearance } from './legacy-body-migration.js';
import { garment, hasClothes, stripped, trinket, trinketHead } from './wardrobe-paint.js';

// A coat or a jacket with nothing under it is worn on the bare body (Sasha's decision): only a top or a dress covers the chest,
// and of the outer things only those that close over the chest themselves. Trousers come only from the bottom or a dress.
const UPPER_SLOTS = ['full', 'top'], LOWER_SLOTS = ['full', 'bottom'];
const CLOSED_OUTER = /\b(?:armou?r|breastplate|cuirass|plate mail|chain ?mail|hauberk|brigandine|apron|pinafore|tabard|surcoat|corsets?|bustiers?)\b|доспех|кирас|латы|лат(?:ах|ами)|нагрудник|кольчуг|бригантин|фартук|передник|табард|сюрко|корсет|корсаж/i;
/** Socks, stockings and garters cover neither the chest nor the hips. */
const LEGWEAR = /\b(?:socks?|stockings?|tights|pantyhose|fishnets?|thigh[- ]?highs?|hold-ups|garters?(?: belt)?|suspender belt|leg ?warmers?)\b|носк|носоч|чул(?:к|ок|оч)|колгот|гольф|гетр|следк|подвязк|пояс для чулок/i;
const UNDER_TOP = /\b(?:bras?|bralettes?|brassieres?|bandeau|corsets?|bustiers?|basques?|bodysuits?|teddy|leotards?|swimsuits?|one-piece|monokinis?|bikinis?|two[- ]piece|lingerie|underwear|undergarments?|chemises?|slips?|nightgowns?|nightdress|negligees?|camisoles?|cami|tank(?: top)?|undershirts?|pajamas?|pyjamas?)\b|бюстгал|бюстье|лиф|бралет|корсет|корсаж|боди(?![а-яё])|купальн|монокини|бикини|бель[её]|белья|сорочк|ночнушк|комбинаци|пеньюар|неглиже|майк|пижам/i;
const UNDER_BOTTOM = /\b(?:panties|panty|knickers|thongs?|g-strings?|briefs|boxers?|boxer briefs|trunks|jockstrap|bodysuits?|teddy|leotards?|swimsuits?|one-piece|monokinis?|bikinis?|two[- ]piece|lingerie|underwear|undergarments?|chemises?|slips?|nightgowns?|nightdress|negligees?|pajamas?|pyjamas?)\b|трус|стринг|танга|тонг|плавк|боксер|боксёр|семейник|слипы|боди(?![а-яё])|купальн|монокини|бикини|бель[её]|белья|сорочк|ночнушк|комбинаци|пеньюар|неглиже|пижам/i;

const words = piece => String(piece?.text || '') + ' ' + String(piece?.label || '') + ' ' + String(piece?.en || '');
/** What a piece of underwear hides. An unknown one is taken to hide both: nothing intimate is guessed into the picture. */
function underCovers(piece) {
    const said = words(piece), top = UNDER_TOP.test(said), bottom = UNDER_BOTTOM.test(said);
    if (!top && !bottom) return LEGWEAR.test(said) ? { top: false, bottom: false } : { top: true, bottom: true };
    return { top, bottom };
}
function cover(pieces) {
    // A belt among the bottoms or a watch among the tops covers nothing, wherever it was put.
    const list = (Array.isArray(pieces) ? pieces : []).filter(piece => !trinket(piece)), under = list.filter(piece => piece?.slot === 'under').map(underCovers);
    const outer = list.filter(piece => piece?.slot === 'outer');
    return {
        upper: list.some(piece => UPPER_SLOTS.includes(piece?.slot)) || outer.some(piece => CLOSED_OUTER.test(words(piece))), lower: list.some(piece => LOWER_SLOTS.includes(piece?.slot)),
        chest: under.some(item => item.top), hips: under.some(item => item.bottom), outer: outer.length > 0,
    };
}

/**
 * Which parts of the body were covered by the outfit and are not covered in this picture.
 * A coat alone covered nothing: an outfit of a coat and jeans has a bare chest under the coat from the start, and no word is added to it.
 * `open`: an open coat or jacket stays on over the bare chest.
 */
export function bareParts(all, left) {
    // Every piece of clothing is left out: the person is naked, whatever parts the outfit had covered (Sasha's decision).
    if (stripped(all, left)) return { upper: true, lower: true, chest: false, hips: false, open: false, all: true, none: false };
    const was = cover(all), now = cover(left), upper = was.upper && !now.upper;
    // An outfit of a watch, a belt or stockings has no clothes at all: nothing is invented under them (Sasha's decision).
    // A coat alone and a sweater alone are clothes the artist dresses as usual.
    if (hasClothes(left) && !was.upper && !was.lower && !was.chest && !was.hips && !was.outer) return { upper: true, lower: true, chest: false, hips: false, open: false, all: false, none: true };
    return { upper, lower: was.lower && !now.lower, chest: now.chest, hips: now.hips, open: upper && now.outer, all: false, none: false };
}
/** The things left on a bare body, without the words about the clothes they were on: "belt on jeans" is a belt. */
export const bareThings = pieces => (Array.isArray(pieces) ? pieces : []).map(piece => trinket(piece) ? { ...piece, text: trinketHead(piece.text) } : piece);
// It lives in wardrobe-paint.js now: the wardrobe of a scene needs it too.
export { stripped };

/**
 * A young person is never drawn bare below the waist, and a girl never with a bare chest: plain clothes take the place of what was left out.
 * A boy may stay with a bare torso. Anybody who is not plainly a boy is covered as a girl. A bra that stays on is enough for the chest.
 */
export function youngWords(card, all, left) {
    const bare = bareParts(all, left), boy = String(card?.subject || '').trim().toLowerCase() === 'boy';
    // Everything left out: a tank top and shorts for anybody (Sasha's decision).
    return [bare.upper && !bare.chest && (!boy || bare.all || bare.none) ? 'plain white tank top' : '', bare.lower ? 'plain knee-length shorts' : ''].filter(Boolean).join(', ');
}

const tidy = text => String(text || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
/** "(scar, faint:1.2), freckles" → "(scar, faint:1.2)", "freckles": a comma in brackets or inside a "1.2::…::" weight belongs to the tag. */
function tags(text) {
    const out = [];
    let depth = 0, weight = false, part = '';
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === ':' && text[i + 1] === ':') { weight = !weight; part += '::'; i++; continue; }
        if ('([{'.includes(char)) depth++; else if (')]}'.includes(char)) depth = Math.max(0, depth - 1);
        if (char === ',' && !depth && !weight) { out.push(part.trim()); part = ''; } else part += char;
    }
    return [...out, part.trim()].filter(Boolean);
}
const GIRL = /\b(?:1?girls?|wom[ae]n|female|lady|ladies)\b|(?:^|[^а-яё])(?:девушк|женщин|девочк|дам[аы])/i, MAN = /\b(?:1?boys?|m[ae]n|male|guy)\b|(?:^|[^а-яё])(?:мужчин|парень|юнош)/i;
/**
 * The words for the bare parts of a grown-up person: "topless"/"bottomless", the marks of the open skin and the anatomy
 * of the card for what is bare and seen from this side. Underwear that stays on hides the anatomy, not the marks.
 */
export const bareWords = (card, all, left, { behind = false } = {}) => bodyWords(card, bareParts(all, left), { behind });
/**
 * The same words for the open halves told in another way: `bare` { upper, lower, chest, hips, open }, as bareParts() gives them.
 * The studio knows them from the words of a field: «nude, rings, bracelets» is a bare body with rings on.
 */
export function bodyWords(card, bare, { behind = false, told = false } = {}) {
    if (!bare?.upper && !bare?.lower) return '';
    const entry = withAutoRegionAssignments(prepareBodyAppearance(card && typeof card === 'object' ? card : {})) || {};
    const kind = String(entry.subject || '').trim().toLowerCase(), male = kind === 'boy' || !kind && MAN.test(String(entry.base || '')) && !GIRL.test(String(entry.base || ''));
    const open = { upper: bare.upper && !bare.chest, lower: bare.lower && !bare.hips };
    const said = [];
    // A coat left on is open over the bare body: it is not "nude", and its sleeves and back hide the arms and the back.
    // From behind the coat looks as it always does.
    if (open.upper && bare.open) said.push(behind ? '' : 'open clothes, bare chest, nothing underneath', open.lower ? 'bottomless' : '');
    else if (open.upper && open.lower) said.push('nude');
    else if (open.upper) said.push(male ? 'topless male' : 'topless');
    else if (open.lower) said.push('bottomless');
    // `told`: the words of the field already say «completely nude» or «topless»: it is not said a second time.
    if (told) said.length = 0;
    const upper = !bare.upper ? [] : bare.open ? (behind ? [] : ['upper_front']) : [behind ? 'upper_back' : 'upper_front', 'arms'];
    const parts = [...upper, ...(bare.lower ? [behind ? 'lower_back' : 'lower_front', 'legs'] : [])];
    said.push(formatSkinParts(entry.appearanceSkin, parts));
    if (open.upper && !behind) said.push(entry.nsfwChest);
    if (open.lower) said.push(behind ? entry.nsfwLowerBack : entry.nsfwLowerFront);
    const seen = new Set();
    return said.map(tidy).filter(Boolean).flatMap(tags).filter(part => {
        const key = part.toLowerCase().replace(/[_\s]+/g, ' ');
        if (!part || seen.has(key)) return false;
        seen.add(key); return true;
    }).join(', ');
}
