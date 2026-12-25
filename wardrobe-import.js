// Outfits of the SillyWardrobe extension, read from its settings in the same SillyTavern.
// Read only: nothing there is changed or deleted. Pure rules: no DOM, no network, no SillyTavern globals.
import { CLOSET_TYPES } from './wardrobe-closet.js';
import { cleanPieceText, guessSlot } from './wardrobe-story.js';
import { isPaint } from './wardrobe-paint.js';

export const SILLY_KEY = 'silly_wardrobe';

/** A number or the name of a file instead of a name: "20846", "IMG_2041.jpg", "image (3)". */
export function nameless(name) {
    const text = String(name ?? '').trim().replace(/\.(?:png|jpe?g|webp|gif|avif|heic)$/i, '');
    return /^(?:img|dsc|dcim|image|photo|pic|picture|screenshot|фото|снимок|изображение)?[\s\d_.()#-]*$/i.test(text) || /^(?=.*\d)[\da-f-]{12,}$/i.test(text);
}
/** A name made of the clothes themselves, when nobody has given one. */
export function nameOfPieces(pieces) {
    const main = pieces.filter(piece => piece.slot !== 'acc' && !isPaint(piece)), words = (main.length ? main : pieces).slice(0, 2).map(piece => String(piece.label || piece.text || '').trim()).filter(Boolean).join(', ');
    return words && words[0].toLocaleUpperCase() + words.slice(1);
}

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) ? value : [];
const line = (value, max = Infinity) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const TYPES = { casual: 'casual', formal: 'formal', sport: 'sport', sleep: 'home', beach: 'beach', work: 'work', outer: 'outer' };
/** Users add their own categories there, so a name is looked at too. */
const NAMES = [
    [/костюм|коспле|costume|cosplay/i, 'costume'], [/пляж|купальн|beach|swim/i, 'beach'], [/спорт|sport|gym/i, 'sport'],
    [/(?:^|[^а-яё])(?:дом|сон)|спальн|пижам|sleep|home|pajama/i, 'home'], [/работ|форм[аеы](?![а-я])|униформ|work|uniform/i, 'work'], [/формальн|нарядн|вечерн|празднич|formal|evening|party/i, 'formal'],
    [/верхн|улиц|зим|outer|winter/i, 'outer'], [/повседнев|каждый день|casual|everyday/i, 'casual'],
];
function typeOf(id, labels) {
    if (Object.hasOwn(TYPES, id)) return TYPES[id];
    const type = NAMES.find(([test]) => test.test(labels.get(id) || ''))?.[1];
    return type && Object.hasOwn(CLOSET_TYPES, type) ? type : 'other';
}

/** Only pictures of this SillyTavern: a link from the settings must not lead anywhere else. */
export function sillyImage(item) {
    const inline = [item?.base64, item?.imagePath].find(value => typeof value === 'string' && /^\s*data:image\/(?!svg)/i.test(value));
    if (inline) return inline.trim();
    const path = typeof item?.imagePath === 'string' ? item.imagePath.trim().replace(/^\/+/, '') : '';
    if (/^user\/images\/[^\\?#]+$/i.test(path) && !/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) return path;
    // Megabytes of text: only the beginning is checked, a broken picture is noticed when it is opened.
    const raw = typeof item?.base64 === 'string' ? item.base64.trim() : '';
    return /^[a-z\d+/]{40}/i.test(raw) ? 'data:image/png;base64,' + raw : '';
}

const withoutThoughts = text => /<\/think\s*>/i.test(text) ? text.replace(/<think\b[^<>]*>[\s\S]*?<\/think\s*>/gi, ' ') : text;
const descriptionOf = value => withoutThoughts(String(value ?? '')).replace(/<\/?think\b[^<>]*>/gi, ' ').replace(/[*_`#]+/g, '').trim();

// Where one garment may end and another begin. The words between them are not needed in a list.
const SEAM = /(,\s+|\s+(?:and|with|over|under|underneath|beneath|и|с|со|поверх|под)\s+)/iu;
const LEAD = /^(?:[-•\s]+|(?:and|with|worn|layered|paired|over|under|underneath|beneath|plus|an?|the|и|с|со|поверх|под)\s+|(?:(?:the|this)\s+)?(?:outfit|look|ensemble)\s+(?:consists of|includes|features)\s+|(?:it|they|this|these)\s+(?:(?:is|are)\s+(?:worn|layered|paired|combined)|comes?|goes)\s+(?=with|over|under|on|beneath))+/iu;
const TAIL = /(?:[\s,]+(?:worn|layered|paired|and|with|over))+$/iu;
const WHOLE = /\b(?:gown|jumpsuit|romper|dress(?!\s+(?:shirt|shoes|boots|pants|trousers)))\b|плать|сарафан|комбинезон/iu;
const MOOD = /^(?:the\s+|this\s+)?(?:overall\s+)?(?:outfit|look|style|ensemble|vibe|aesthetic|образ|стиль)(?![a-zа-яё])/iu;

/** "Top: white shirt" and "The top is a white shirt" are a white shirt, but "Coat: grey, long" without its first word is nothing. */
function unlabelled(text) {
    const found = /^(\p{L}[\p{L} ]{1,20}):\s+(.+)$/u.exec(text) || /^(?:the\s+)?(tops?|bottoms?|shoes|footwear|outerwear|dress)\s+(?:is|are)\s+(?:an?\s+)?(.+)$/iu.exec(text);
    if (!found) return text;
    const label = guessSlot(found[1]), rest = guessSlot(found[2]);
    return rest !== 'acc' && (label === 'acc' || label === rest) ? found[2] : text;
}
// A sentence about the impression alone: "cozy, casual loungewear outfit with a soft grunge vibe". A colour, a cloth or a thing in it is worth keeping.
const VIBE = /\b(?:vibes?|aesthetics?|mood|atmosphere|feel)\b|настроени|атмосфер|вайб|эстетик/iu;
const WHOLE_LOOK = /\b(?:outfits?|looks?|ensembles?|attire|loungewear|clothes|clothing|styles?)\b|образ|наряд|стил/giu;
const THING = /\b(?:watch|(?:neck|bow ?)?ties?|shawls?|stole|capes?|apron|suspenders|harness|umbrella|belts?|necklaces?|chokers?|chains?|pendants?|earrings?|rings?|bracelets?|bangles?|bags?|purse|handbag|backpack|hats?|caps?|beanie|beret|scarf|gloves?|glasses|sunglasses|brooch|headphones|crown|tiara|veil)\b|часы|ремен|ремн|пояс|ожерель|чокер|цепоч|кулон|серьг|кольц|браслет|сумк|рюкзак|шляп|кепк|шапк|берет|шарф|перчат|очки|брошь|наушник/iu;
const CLOTH = /\b(?:black|white|gr[ae]y|red|blue|green|yellow|pink|purple|violet|orange|brown|beige|cream|navy|gold(?:en)?|silver|burgundy|leather|lace|satin|silk|denim|cotton|wool(?:len)?|knit(?:ted)?|velvet|latex|linen|fur|mesh|chiffon|plaid|striped)\b|ч[её]рн|бел[аоыу]|сер[аоыу]|красн|син[ияе]|зел[её]н|розов|кожан|круж|атлас|ш[её]лк|джинс|бархат/iu;
const onlyMood = text => { const rest = text.replace(WHOLE_LOOK, ' '); return VIBE.test(text) && guessSlot(rest) === 'acc' && !THING.test(rest) && !CLOTH.test(rest); };

// "On the front is a large print", "It has wide sleeves", "The hem is frayed": one more sentence about the garment before it.
const PART = '(?:fronts?|backs?|chest|sides?|sleeves?|hems?|hemlines?|collars?|necklines?|cuffs?|shoulders?|pockets?|waistband|bodice|lapels?|seams?|edges?|straps?|hood|lining|soles?|heels?|laces)';
const PLACE = '(?:on|at|across|along|around|over|down)\\s+(?:the|its|his|her|their|each|one|both)\\s+(?:(?:left|right|upper|lower|front|back)\\s+)?' + PART;
const PRINT = /\b(?:graphics?|prints?|logos?|lettering|slogan|words|text|image|picture|drawing|embroidery|patch|pattern)\b|принт|рисун|надпис|логотип|вышив|узор/iu;
const MORE_OF_IT = new RegExp('^(?:' + PLACE + '\\b|(?:it|its|they|their|there|this one)\\b|' + PART + ':|(?:the\\s+)?(?:' + PART + '|graphic|print|logo|lettering|slogan|pattern|design|fabric|material|fit|cut|silhouette|colou?r|details?|buttons?|zipper|embroidery|trim)\\s+(?:is|are|has|have|features?|shows?|reads?|says?|reach(?:es)?|ends?|falls?|sits?|runs?)\\b'
    + '|(?:спереди|сзади|сбоку|на\\s+(?:груди|спине|рукав|подол|воротник|карман|перед)[а-яё]*|по\\s+(?:подолу|кра[юя][а-яё]*|низу|бокам)|он|она|оно|они|его|е[её]|их|у\\s+не(?:го|[её])|рукава?|подол|воротник|принт|рисунок|надпись|ткань|вырез|крой)(?![а-яё]))', 'iu');
const WORN = /\b(?:worn|paired|layered|combined)\b|(?:^|\s)(?:носит|надет|сочета)/iu;
const NAMED_AGAIN = /^the\s+(?:[\w-]+\s+){0,2}?([\w-]+)\s+(?:is|are|has|have|features?)\s+(.+)$/iu;
const UPPER_PART = /\b(?:sleeves?|chest|collars?|necklines?|cuffs?|shoulders?|bodice|lapels?)\b|рукав|груд|воротник|вырез/iu, UPPER = ['top', 'outer', 'full'];
/** The garment that is spoken of again: the latest one that has this word in it. */
const pieceOf = (noun, out) => [...out].reverse().find(piece => piece.slot !== 'acc' && (piece.text + piece.more.join('')).toLowerCase().split(/[^\p{L}\d-]+/u).some(word => word.startsWith(noun))) || null;
/** The garment this sentence goes on about, or null when it tells of one more thing. */
function goesOn(sentence, out) {
    const last = out.at(-1), before = test => [...out].reverse().find(test) || null;
    if (!last) return null;
    // "Grey hoodie and blue jeans. The jeans are ripped": the same jeans once more.
    const again = NAMED_AGAIN.exec(sentence), same = again && !WORN.test(sentence) && !THING.test(again[2]) && pieceOf(again[1].toLowerCase(), out);
    if (same && ['acc', same.slot].includes(guessSlot(again[2]))) return same;
    const first = /^([а-яё]{4,})\s/iu.exec(sentence), twin = first && !WORN.test(sentence) && pieceOf(first[1].toLowerCase().replace(/[а-яё]$/u, ''), out);
    if (twin && twin.slot === guessSlot(sentence)) return twin;
    const start = MORE_OF_IT.exec(sentence);
    if (!start) return null;
    const slot = guessSlot(sentence), said = /^(?:it|its|его|е[её]|у\s+не)/iu.test(sentence);
    if (slot !== 'acc') return !WORN.test(sentence) && (slot === last.slot || said && last.slot === 'full' && ['top', 'bottom'].includes(slot) && !/\b(?:over|under|underneath|beneath)\b/i.test(sentence)) ? last : null;
    if (THING.test(sentence) && !PRINT.test(sentence) && !said) return null;
    // A belt has no sleeves: they belong to the shirt named before it.
    return UPPER_PART.test(start[0]) && !UPPER.includes(last.slot) ? before(piece => UPPER.includes(piece.slot)) : last;
}
/** That sentence as the end of one phrase. A comma would cut it into two things of the wardrobe record. `first`: there is no "with" yet. */
function tailOf(sentence, first, noun = '') {
    const russian = /[а-яё]/iu.test(sentence), and = russian ? ' и ' : ' and ';
    const words = cleanPieceText(sentence).replace(new RegExp('^(' + PART + '):\\s+', 'iu'), '$1 ').replace(/^the\s+(?=(?:[\w-]+\s+){1,3}(?:is|are|has|have)\s)/iu, '').replace(/^((?:[\w-]+\s+)?(?:graphic|print|logo|lettering|slogan|pattern|design)s?)\s+(show|read|say)s?\s/iu, '$1 $2ing ').replace(/,\s+(?=(?:and|with|и|с|со|[a-z-]+(?:ed|ing))\s)/giu, ' ').replace(/\s*[,;]\s*/g, and);
    if (russian) return and + words[0].toLowerCase() + words.slice(1);
    const placed = new RegExp('^(' + PLACE + ')(?:\\s+and)?\\s+(?:there\\s+)?(?:(?:is|are|sits?)\\s+)?((?:an?|the|one|two|three|small|large|big)\\s.+)$', 'iu').exec(words);
    const more = placed ? placed[2] + ' ' + placed[1].toLowerCase() : words.replace(/^(?:it|they|there|this one)\s+(?:has|have|features?|comes? with|includes?|is|are)\s+(?:also\s+)?|^(?:its|their|the)\s+/iu, '').replace(new RegExp('^(' + PART + '|graphics?|prints?|logos?|lettering|slogan|pattern|design|fabric|material|fit|cut|silhouette|colou?r|buttons?|zipper|embroidery|trim)\\s+(?:is|are)\\s+', 'iu'), '$1 ');
    // "The jeans are ripped at the knees": the thing is named already, only what is new about it stays.
    const again = NAMED_AGAIN.exec(sentence);
    if (again && noun && again[1].toLowerCase() === noun) return (/^the\s+(?:[\w-]+\s+){1,3}?(?:is|are)\s/iu.test(sentence) ? /^(?:an?|the)\s/i.test(again[2]) ? first ? ' with ' : and : ' ' + (first ? '' : 'and ') : first ? ' with ' : and) + cleanPieceText(again[2]).replace(/,\s+(?=(?:and|with|[a-z-]+(?:ed|ing))\s)/giu, ' ').replace(/\s*[,;]\s*/g, and);
    return (first ? ' with ' : and) + (placed || /^(?:it|they|this one)\s+(?:is|are)\s/iu.test(words) ? more : more[0].toLowerCase() + more.slice(1));
}
/** "She also wears glasses" and "there are glasses" are glasses, "on the left wrist is a silver watch" is a silver watch on the left wrist. */
function bare(text) {
    const words = text.replace(/^(?:(?:she|he|they|(?:the\s+)?(?:character|girl|boy|woman|man|person|model|figure))\s+(?:(?:is|are)\s+)?(?:also\s+)?(?:wears?|wearing|has on|have on)|there\s+(?:is|are))\s+(?:(?:an?|the)\s+)?/iu, '');
    const found = /^((?:on|around|over|in)\s+(?:the|her|his|their)\s+(?:(?:left|right|both)\s+)?(wrists?|neck|feet|head|hands?|ears?|legs|waist|fingers?|ankles?|shoulders?))\s+(?:there\s+)?(?:is|are)\s+(?:an?\s+)?(.+)$/iu.exec(words);
    return !found ? words : /feet|head|legs/iu.test(found[2]) ? found[3] : found[3] + ' ' + found[1].toLowerCase();
}
/** Only a place to divide a long text into garments: nothing is lost there. */
const LONG_PIECE = 320;
function fitting(text) {
    const parts = [];
    while (text.length > LONG_PIECE) {
        const at = text.lastIndexOf(' ', LONG_PIECE), end = at > 0 ? at : LONG_PIECE;
        parts.push(text.slice(0, end)); text = text.slice(end).trim();
    }
    return [...parts, text];
}
/** "a dress with a flared skirt" and "boots with chunky heels" are one garment, "a shirt and jeans" are two. */
function another(part, bit) {
    if (!/\p{L}{3}/u.test(bit)) return false;
    const before = guessSlot(part), next = guessSlot(bit);
    if (before === 'acc' || next === 'acc') return false;
    if (WHOLE.test(part) && ['top', 'bottom'].includes(next)) return !/\b(?:skirt|top|bodice)\b|юбк|верх|лиф/iu.test(bit);
    return before !== next || before === 'top' || before === 'under';
}
/**
 * A ready description is one text about everything. It is cut into garments by its own words: when the story
 * takes the jacket off, the blouse under it must stay on. No request to a model, so a photo tells more.
 */
export function roughPieces(description) {
    const out = [], moods = [];
    const add = part => {
        const text = cleanPieceText(bare(unlabelled(cleanPieceText(part).replace(LEAD, ''))).replace(LEAD, '').replace(TAIL, ''));
        if (!/\p{L}{2}/u.test(text) || MOOD.test(text) && guessSlot(text) === 'acc' && !WHOLE.test(text)) return;
        (onlyMood(text) ? moods : out).push({ slot: guessSlot(text), text, label: text, more: [] });
    };
    for (const sentence of descriptionOf(description).replace(/([.!?;])\s+/g, '$1\n').split(/[\r\n]+/)) {
        const line = sentence.replace(/\s+/g, ' ').trim(), told = line.replace(/^(?:[-•*]|\d+[.)])\s*/, ''), over = /^the\s+(?:[\w-]+\s+){0,2}?([\w-]+)\s+(?:is|are)\s+(?:worn|paired|layered|combined)\s+(?=(?:with|over|under|on)\s)/iu.exec(told), owner = goesOn(told, out), parts = [];
        // The name stays short: it is what the chat reads.
        if (owner) {
            const again = NAMED_AGAIN.exec(told)?.[1].toLowerCase() || '';
            owner.more.push(tailOf(told, !owner.more.some(words => /\swith\s/.test(words)) && !/\swith\s/i.test(owner.text), owner.text.toLowerCase().split(/\s+(?:with|on|in|of|over|under|around)\s+|,/)[0].endsWith(again) ? again : '')); continue;
        }
        // "The dress is worn over white leggings": only the leggings are new.
        const bits = (over && pieceOf(over[1].toLowerCase(), out) ? told.slice(over[0].length) : line).split(SEAM);
        let part = bits[0];
        for (let i = 1; i < bits.length; i += 2) {
            if (another(part, bits[i + 1]) || part.length + bits[i].length + bits[i + 1].length > LONG_PIECE) { parts.push(part); part = bits[i + 1]; }
            else part += bits[i] + bits[i + 1];
        }
        parts.push(part); parts.flatMap(fitting).forEach(add);
    }
    // Nothing but the impression is told: better this than an empty outfit.
    return (out.length ? out : moods).map(({ more, ...piece }) => more.length ? { ...piece, text: piece.text + more.join('') } : piece);
}

/**
 * [{ key, title, owner, role, items: [{ id, name, type, image, text, addedAt, twin }] }]
 * owner: whose clothes these are, '' for the shared rail. twin: a shared copy of an outfit that is also in a personal rail.
 * personas: file name of the avatar -> name; persona: who the user is now.
 */
export function sillyOutfits(settings, { personas = {}, persona = '' } = {}) {
    if (!plain(settings)) return [];
    const labels = new Map(list(settings.outfitTypes).filter(plain).map(type => [type.id, String(type.label || '')]));
    const groups = [], seen = new Set();
    const add = (key, title, owner, role, outfits) => {
        const items = [];
        for (const outfit of list(outfits)) {
            if (!plain(outfit)) continue;
            const image = sillyImage(outfit), text = descriptionOf(outfit.description);
            if (!image && !text) continue;
            const name = line(outfit.name), addedAt = Number(outfit.addedAt) || 0;
            const id = line(outfit.id, 80) || line(name + ' ' + addedAt + ' ' + image.length, 80);
            if (seen.has(id)) continue; // older versions kept one outfit in two lists
            seen.add(id);
            items.push({ id, name: /^без имени$/i.test(name) ? '' : name, type: typeOf(outfit.type, labels), image, text, addedAt, twin: Boolean(outfit.srcId) && seen.has(line(outfit.srcId, 80)) });
        }
        if (items.length) groups.push({ key, title, owner, role, items: items.sort((a, b) => b.addedAt - a.addedAt) });
    };
    const wardrobes = Object.entries(plain(settings.wardrobes) ? settings.wardrobes : {}).filter(([, value]) => plain(value));
    for (const [name, value] of wardrobes) add('bot:' + name, name, name, 'character', value.bot);
    for (const [key, outfits] of Object.entries(plain(settings.personaWardrobes) ? settings.personaWardrobes : {})) {
        const avatar = key.replace(/^persona:/, '');
        const name = line((Object.hasOwn(personas, avatar) && personas[avatar]) || (avatar.startsWith('name:') ? avatar.slice(5) : avatar.replace(/\.[^.]+$/, '')));
        add(key, name || 'Персона', name, 'persona', outfits);
    }
    // Before personas had their own rail, their clothes were kept with the character. A list that was moved there is history.
    const moved = plain(settings.personaMigrationByCharacter) ? settings.personaMigrationByCharacter : {};
    for (const [name, value] of wardrobes) if (!Object.hasOwn(moved, name)) add('user:' + name, 'Твоя персона в чате с ' + name, persona, 'persona', value.user);
    add('shared:bot', 'Общие для персонажей', '', '', settings.sharedBotWardrobe);
    add('shared:user', 'Общие для персон', '', '', settings.sharedUserWardrobe);
    return groups;
}

// SLAY Images ----------------------------------------------------------------

export const SLAY_CLOTHES_KEY = 'slay_wardrobe';
const SLAY_TAGS = { street: 'casual', home: 'home', sleep: 'home', evening: 'formal', sport: 'sport', beach: 'beach' };

/** The same shape as `sillyOutfits`. There every garment is a card of its own, and hairstyles lie among the clothes. */
export function slayOutfits(settings, { persona = '' } = {}) {
    if (!plain(settings)) return [];
    const rails = new Map(), seen = new Set();
    const add = (key, title, owner, role, outfits) => {
        for (const outfit of list(outfits)) {
            if (!plain(outfit)) continue;
            const image = sillyImage(outfit), text = descriptionOf(outfit.description);
            if (!image && !text) continue;
            const name = line(outfit.name), addedAt = Number(outfit.addedAt) || 0, id = line(outfit.id, 80) || line(name + ' ' + addedAt + ' ' + image.length, 80);
            if (seen.has(id)) continue;
            seen.add(id);
            if (!rails.has(key)) rails.set(key, { key, title, owner, role, hair: 0, items: [] });
            const rail = rails.get(key);
            if (outfit.category === 'hair') { rail.hair++; continue; }
            const type = list(outfit.tags).map(tag => Object.hasOwn(SLAY_TAGS, tag) ? SLAY_TAGS[tag] : '').find(Boolean) || 'other';
            rail.items.push({ id, name: /^без имени$/i.test(name) ? '' : name, type, image, text, addedAt, twin: false, single: ['top', 'bottom', 'shoes', 'accessories'].includes(outfit.category) });
        }
    };
    for (const [who, key, title, owner, role] of [['bot', 'slay:bot', 'Для персонажей', '', ''], ['user', 'slay:user', 'Для твоей персоны', persona, 'persona'], ['all', 'slay:all', 'Для всех', '', '']])
        add(key, title, owner, role, list(settings.items).filter(item => plain(item) && (['bot', 'user'].includes(item.forWho) ? item.forWho : 'all') === who));
    for (const [name, value] of Object.entries(plain(settings.wardrobes) ? settings.wardrobes : {})) if (plain(value)) {
        add('slay:bot:' + name, name, name, 'character', value.bot);
        add('slay:user:' + name, 'Твоя персона в чате с ' + name, persona, 'persona', value.user);
    }
    return [...rails.values()].filter(rail => rail.items.length || rail.hair).map(rail => ({ ...rail, items: rail.items.sort((a, b) => b.addedAt - a.addedAt) }));
}

/** Things that are worn together become one outfit. A thing without a description gives at least its name, otherwise it would be lost without a word. */
export function joinItems(items, name = '') {
    const told = items.some(item => item.text), seen = new Set(), pieces = [];
    for (const item of items) for (const piece of roughPieces(item.text || (told && !nameless(item.name) ? item.name : ''))) {
        const key = piece.text.toLowerCase();
        if (!seen.has(key)) { seen.add(key); pieces.push(piece); }
    }
    return {
        name: String(name).replace(/\s+/g, ' ').trim() || items.map(item => item.name).filter(Boolean).join(' + '),
        type: items.map(item => item.type).find(type => type && type !== 'other') || 'other',
        images: items.map(item => item.image).filter(Boolean),
        pieces, from: items[0].from, also: items.slice(1).map(item => item.from), addedAt: Math.max(0, ...items.map(item => item.addedAt || 0)),
    };
}

/** Every rail of every known extension. `from` is the mark that stays with a moved outfit. */
export function importedOutfits(all, who = {}) {
    const mark = (prefix, source, rails) => rails.map(rail => ({ ...rail, source, items: rail.items.map(item => ({ ...item, from: (prefix + item.id).slice(0, 100) })) }));
    return [...mark('silly:', 'SillyWardrobe', sillyOutfits(all?.[SILLY_KEY], who)), ...mark('slay:', 'SLAY Images', slayOutfits(all?.[SLAY_CLOTHES_KEY], who))];
}
