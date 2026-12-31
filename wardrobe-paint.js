// Make-up, nails and the hairstyle of a person. They are not clothes: they cover nothing, and how much is said about
// them depends on how close the camera is. Pure text rules: no DOM, no network, no model calls.

import { remembered } from './word-test.js';
import { worded } from './paint-note.js';

export const PAINT_SLOTS = Object.freeze({ makeup: 'Макияж', hair: 'Причёска', nails: 'Ногти' });
/** A category the player has added to the dressing table: tattoos, wings, glasses. It behaves as make-up does: over any clothes. */
export const isOwnSlot = slot => /^own_[a-z\d]{4,40}$/.test(String(slot));
export const isPaintSlot = slot => Object.hasOwn(PAINT_SLOTS, String(slot)) || isOwnSlot(slot);
export const isPaint = piece => isPaintSlot(piece?.slot);
/** Whether anything here is really worn, and not only painted on. */
const BODY_SLOTS = ['outer', 'full', 'top', 'bottom'], SOCKS = /\b(?:socks?|tights)\b|носк|гольф|колгот/i;
// A belt "on the jeans" may land among the bottoms, a watch or a tie among the tops: the thing is named by the last word
// before its details ("leather belt on jeans", "кожаный ремень на джинсах"), and such a thing covers nothing.
const TRINKET_END = /^(?:belts?|(?:wrist|smart|pocket)?watch(?:es)?|suspenders|braces|garters?|(?:neck|bow)?ties?|cravats?|ascots?|gloves?|mittens?|mitts|gauntlets?|harness(?:es)?|sash(?:es)?|obi|chains?|chokers?|collars?|necklaces?|pendants?|lockets?|bracelets?|bangles?|cuffs?|rings?|earrings?|brooch(?:es)?|pins?|badges?|scarf|scarves|shawls?|stoles?|bandanas?|bags?|purses?|handbags?|backpacks?|clutch(?:es)?|holsters?|(?:sun|eye)?glasses|goggles|hats?|caps?|berets?|headbands?|masks?|wristbands?|armbands?|warmers|buckles?|straps?|jewel(?:le)?ry|accessor(?:y|ies)|umbrellas?|fans?|wallets?|beads)$/i;
const TRINKET_RU = /^(?:ремен|ремн|ремеш|пояс|кушак|час(?:ы|ики)$|подтяжк|галстук|бабочк|перчат|варежк|митенк|портупе|цепоч|цеп(?:ь|и|ью)$|чокер|ожерел|колье|кулон|подвеск|медальон|браслет|кольц|серьг|брош|значок|шарф|плат(?:ок|ки|очек|ком)$|палантин|сумк|сумочк|рюкзак|клатч|кобур|очк(?:и|ах|ами|ов)$|шляп|кепк|берет|ободок|ободк|маск(?:а|и|у|ой)$|напульсник|бусы)/i;
const THING_HEAD = /\s(?:with|without|on|over|under|around|across|at|in|from|for|featuring|that|which|worn|tucked|threaded|through|and|с|со|на|поверх|под|для|вокруг|и)\s|[,;(:]/i;
const headOf = text => String(text ?? '').replace(/_/g, ' ').split(THING_HEAD)[0].trim().split(/\s+/).filter(Boolean);
/** A belt, a watch, a tie or a scarf, wherever it was put: it is no garment and covers no part of the body. */
export const trinket = piece => [piece?.text, piece?.label].some(text => {
    const words = headOf(text).map(word => word.replace(/^[^\p{L}]+|[^\p{L}-]+$/gu, '')).filter(Boolean);
    return words.length > 0 && (TRINKET_END.test(words.at(-1)) || [words[0], words.at(-1)].some(word => /[а-яё]/i.test(word) && TRINKET_RU.test(word)));
});
/** "Black leather belt on jeans" → "black leather belt": on a bare body the details would bring the jeans back. */
export const trinketHead = text => headOf(text).join(' ') || String(text ?? '');
/** Whether a piece really covers the body. */
export const garment = piece => BODY_SLOTS.includes(piece?.slot) && !trinket(piece);
const covered = pieces => pieces.some(garment);
/** Things were left out of a picture and nothing that covers the body remains. Shoes and a belt are not clothes for anybody. */
export const undressed = (all, left) => covered(all) && !covered(left);
/** The same for a person. Lingerie that is still ticked was meant to be seen, socks were not. */
export const needsPlain = (all, left) => undressed(all, left) && hasClothes(left) && !left.some(lingerie);
const lingerie = piece => piece.slot === 'under' && !SOCKS.test(piece.text + ' ' + piece.label);
/** A young person is never drawn in underwear alone: it is left out and plain clothes come instead. `plain`: whether they are needed. */
export const youngWear = left => covered(left) ? { pieces: left, plain: false } : { pieces: left.filter(piece => !lingerie(piece)), plain: hasClothes(left) };
export const hasClothes = pieces => (Array.isArray(pieces) ? pieces : []).some(piece => !isPaint(piece));
/** The outfit had clothes and none of them is in the picture: only make-up or nothing at all is left. An outfit of a hat alone had no clothes to take off. */
export const stripped = (all, left) => (Array.isArray(all) ? all : []).some(piece => garment(piece) || piece?.slot === 'under' && !trinket(piece)) && !hasClothes(left);

const ALONG = '(?:past|beyond|outside|inside|towards?|into|onto|up|down|out|through|between|beneath|below|above|near|to|all|the)\\b';
const NAILS = /\b(?:nail (?:polish|varnish|lacquer|art)|(?:finger|toe)?nails?|(?:finger)?nail (?:beds?|tips?)|manicure|pedicure)$/i;
const MAKEUP = /\b(?:lipsticks?|lip ?(?:gloss|liner|tint|stain|balm)|lips|eye ?liner|(?:cat|smok(?:e)?y) eyes?|eye ?shadows?|mascara|kohl|(?:eye ?)?lashes|blush(?:er)?|rouge|highlight(?:er)?|contour(?:ing)?|bronzer|foundation|concealer|beauty (?:marks?|spots?)|(?:faux|painted) freckles|(?:eye ?)?brows?|(?:face|war) ?paint|make-?up|(?:face|eye) (?:gems|pearls|rhinestones|glitter))$/i;
const NAILS_RU = /(?:^|[^а-яё])(?:ногт|ноготк|типс|маникюр|педикюр|лак(?:ом)? (?:для|на) ногт)/i;
const MAKEUP_RU = /(?:^|[^а-яё])(?:помад|блеск(?:ом)? для губ|подводк|стрелк[аи] (?:на|для) (?:глаз|век)|тен(?:и|ями) (?:для|на) (?:век|глаз)|туш(?:ь|ью)(?![а-яё])|румян|хайлайтер|макияж|мейк|накладн[а-яё]+ ресниц)/i;
const HAIR = /\b(?:hair|(?:hair ?)?(?:buns?|top[ -]?knots?)|chignon|up-?do|pony ?tails?|pig ?tails?|(?:twin|side)[ -]?tails?|braids?|plaits?|cornrows|dreadlocks|french twist|half[- ]up(?:[ -]+half[- ]down)?|(?:bob|pixie|hime|wolf|crew|buzz|bowl)[ -]?cuts?|pixie|bob|undercut|mohawk|mullet|pompadour|hair[ -]?(?:cut|style|do)|ringlets|(?:loose|beach|soft|hollywood|tousled|big|messy|finger|glossy|long|voluminous|romantic|bouncy) (?:[\w-]+ )?(?:waves|curls)|afro|bangs|(?:side|curtain|blunt|wispy|straight|thick|choppy)(?:[ -]swept)? fringe)$|\bhair (?:worn |let |left |is |loosely |neatly |half )*(?:down|up|loose|tied|untied|pulled|swept|slicked|combed|brushed|gathered|pinned|braided|parted)\b/i;
/** "Tail" and "wave" alone may belong to a cat and to a print. */
const HAIR_RU = /(?:^|[^а-яё])(?:прич[её]ск|уклад(?:к[аиоу]|кой)|(?:высок|низк|конск|тугой|гладк|небрежн)[а-яё]* хвост|хвостик|пуч(?:ок|ка|ком)(?![а-яё])|гульк|косич|кос(?:а|ы|у)(?![а-яё])|ч[её]лк|локон|дред|волос(?:ы|ами)?(?![а-яё])|(?:распущенн|собранн|заплет[её]нн)[а-яё]* волос)/i;
/** Things worn in the hair. Alone they are not a hairstyle, and their colour is not the colour of the hair. */
const TRINKET = /^(?:hair)?(?:ribbons?|bows?|pins?|clips?|barrettes?|flowers?|roses?|beads?|bands?|scrunchies?|ornaments?|threads?|ties?|gems?|pearls?|jewels?|jewel(?:le)?ry|rhinestones?|sticks?|nets?|feathers?|leaf|leaves|chains?|rings?|scarf|scarves|bandanas?|tiaras?|diadems?|wreaths?|stars?|butterfl(?:y|ies)|charms?|accessor(?:y|ies))$/i;
const HAIR_WORD = /^(?:(?:hair|top|up|pony|pig|twin|side)?-?(?:hair|buns?|knots?|dos?|updos?|tails?|braids?|plaits?|cuts?|styles?)|chignons?|cornrows|dreadlocks|dreads|twists?|bob|pixie|undercut|mohawk|mullet|pompadour|ringlets|waves|curls|afro|bangs|fringe|locks|strands?|half-up|half-down|up|down)$/i;
const JOINT = /^(?:and|with|by|in|of|on|tied|held|decorated|adorned|fastened|secured|pinned|woven|laced)$/i;
/** "High ponytail black satin ribbon" → "High ponytail". Empty: only a ribbon is named here. */
export function hairOnly(text) {
    const words = String(text ?? '').split(/\s+/).filter(Boolean), gone = new Set();
    words.forEach((word, index) => {
        if (!TRINKET.test(word.replace(/[^\w-]/g, ''))) return;
        gone.add(index);
        for (let i = index - 1; i >= 0 && index - i <= 4 && !gone.has(i); i--) {
            const before = words[i].replace(/[^\w-]/g, '');
            if (HAIR_WORD.test(before)) break;
            gone.add(i);
            if (JOINT.test(before)) break;
        }
    });
    return words.filter((word, index) => !gone.has(index)).join(' ');
}
/** "A veil covering her hair", "заколка для волос": the garment is named first, the hair only says where it is. */
const NOT_HAIR = /^(?:[\w-]+\s+){0,4}?(?:ribbons?|bows?|veil|scarf|headscarf|hood|hat|cap|bandana|flowers?|jacket|coat|dress|top|shirt|cloak|hairpins?|(?:hair ?)?clips?|(?:hair|head) ?bands?|scrunchie|net|wreath|tiara|beads?|chains?|feathers?|pins?|shawl|pearls?)\s+(?:\w+(?:ed|ing|en)|through|behind|for|to|by|around|into|of)\b/i;
const NOT_HAIR_RU = /(?:^|[^а-яё])(?:заколк[аиу]|резинк[аиу]|лент[аыу]|ленточк[аиу]|ободок|ободки|плат(?:ок|ки)|повязк[аиу]|бант(?:ик)?и?|шпильк[аиу]|невидимк[аиу]|сетк[аиу]|гребень|гребни|крабик|диадем[аыу]|вен(?:ок|ки)|куртк[аиу]|топ|плать[ея]|рубашк[аиу]|кофт[аыу]|пальто|жакет|юбк[аиу]|плащ|шапк[аиу]|шляп[аыу]|капюшон|пиджак|свитер|блузк[аиу]|брюки|джинсы|футболк[аиу]|майк[аиу]|молни[яию]|бретел[ьи])(?![а-яё])/i;
const TOES = /\b(?:toe ?nails?|pedicure)\b|педикюр|на ногах/i;
/** Everything after these words is a detail of what stands before them. */
const DETAILS = /\s(?:with|without|on|at|in|along|across|over|under|around|above|below|from|featuring|that|which|с|со|на|в|по|вдоль)\s/i;

/** "Стрелки на глазах" are named by the words after "на" as well. */
const DETAILS_RU = /\s(?:с|со|в|по|вдоль)\s/i;

const fold = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
/** "glossy berry lipstick with a dark outline" → "glossy berry lipstick". */
export function paintHead(text) {
    const head = String(text ?? '').split(DETAILS)[0].trim(), spread = SPREAD.exec(head);
    return spread ? head.slice(0, spread.index + spread[1].length) : head;
}
/**
 * How the make-up is put on is not its name: "eyeshadow softly blended up to the brows" is eyeshadow and not brows,
 * "lipstick blurred past the contour" is lipstick. "Lipstick stained collar" is a collar.
 */
const SPREAD = new RegExp('(' + MAKEUP.source.replace(/\$$/, '') + ')\\s+(?:(?:[a-z]+ly|just|far)\\s+)*(?:(?!parted)[a-z-]+(?:ed|ing|wn|pt)\\s*(?=$|' + ALONG + ')|' + ALONG + ')', 'i');

/** Whether the player speaks about nails at all: "без ногтей" counts, the model reads the wish itself. */
export const aboutNails = text => /\b(?:finger|toe)?nails?\b|manicure|pedicure|(?:^|[^а-яё])(?:ногт|ногот|когт|типс|маникюр|педикюр|лак(?:а|у|ом|е|и|ов|ам|ами|ах)?(?![а-яё])(?!\s+(?:для|на)\s+(?:губ|волос|бров|ресниц)))/i.test(String(text ?? ''));
/** "A snake on the ring finger" is drawn on the skin: a design lies on the nail of that finger. "Past the end of the finger" is only a place. */
export const onNails = text => String(text ?? '')
    .replace(/\b(thumb|index|pointer|middle|ring|little|pinky|pinkie) finger(s?)(?![\w-]| ?nail|'s)/gi, (all, name, many) => name + (/^thumb$/i.test(name) ? ' nail' : ' fingernail') + many)
    .replace(/\b(on|across|around|over|along) ((?:(?:the|each|every|both|all|one|two|three|four|of|her|his|their|some|other|a|few) )+)(thumb|pinky|pinkie|finger)(s?)(?![\w-]| ?nail|'s| (?:side|tip|pad|joint))/gi, (all, place, which, name, many) => place + ' ' + which + (/^finger$/i.test(name) ? 'fingernail' : name + ' nail') + many);
const LOOSE = '(?:false|fake|faux|artificial|full[- ]cover|press[- ]?on|glue[- ]?on|stick[- ]?on|clip[- ]?on)';
const LOOSE_WORD = new RegExp('\\b' + LOOSE + ' (?=(?:[\\w-]+ ){0,6}(?:(?:finger[ -]?)?nails?|tips?)\\b)', 'gi'), PRESS_ONS = new RegExp('\\b' + LOOSE.replace('false|fake|faux|artificial|full[- ]cover|', '') + 's\\b', 'gi');
const ONE_TIP = /\b(on|across|over|around|along|of) ((?:(?:the|a|an|one|two|three|four|single|each|every|both|all|some|few|other|another|first|second|left|right|middle|cent(?:er|re)|outer|of) )*(?:one|two|three|four|single|each|every|both|all|some|few|other|another|first|second|left|right|middle|cent(?:er|re)|outer)(?: of)?(?: the)?) (?:nail[ -])?tip(s?)\b/gi;
/**
 * A manicure is described as false nails that stand apart from any hand: words about fingers would draw fingers in its
 * miniature. On a person they are simply the nails: "glossy cherry nail tips with a star on one tip" → "glossy cherry nails
 * with a star on one nail". White tips and French tips are a design and stay.
 */
export function offStand(text) {
    // "Fake_nails" and "nailtips" are the same words. A weight or a bracket around the phrase stays where it is.
    const words = String(text ?? '').replace(/[\w-]*nail[\w-]*/gi, word => word.replace(/_/g, ' ').replace(/\bnailtip/i, 'nail tip')), open = words.match(/^(?:[{[(]|-?\d*\.?\d+::)+/)?.[0] || '';
    if (open) { const shut = words.slice(open.length).match(/(?:[}\])]|::)+$/)?.[0] || ''; return open + offStand(words.slice(open.length, words.length - shut.length)) + shut; }
    if (!/\btips?\b|\bstand\b|^(?:[\w-]+ ){1,3}of\b.*\b(?:(?:finger)?nails?|manicure|claws?|talons?)\b/i.test(words) && words.search(LOOSE_WORD) < 0 && words.search(PRESS_ONS) < 0) return words;
    const said = words.replace(/ (?:standing |set |placed |displayed |mounted |lying )?(?:on|in) (?:(?:a|an|the) )?(?:[a-z]+ ){0,3}(?:stand|holder)(?![\w-])/gi, '').replace(PRESS_ONS, 'nails').replace(LOOSE_WORD, '');
    const at = said.search(DETAILS), whole = at < 0 ? said : said.slice(0, at), tail = at < 0 ? '' : said.slice(at);
    let head = whole.replace(/\b(?:finger[ -]?)?nail[ -]tips?\b/i, (name, place) => /\bnails\b/i.test(whole.slice(0, place)) ? name : 'nails');
    if (!/nail|manicure/i.test(head)) head = head.replace(/\bFrench tips?$/i, name => name[0] + 'rench manicure').replace(/\btips?$/i, 'nails');
    if (head !== whole || /\b(?:set|pair|row) of\b/i.test(head)) head = head.replace(/^(?:(?:a|an|the) )?(?:(?:full|matching|neat|whole) )*(?:set|pair|row) of (?:(?:two|three|five|ten|\d+) )?|^(?:(?:an? )?single|two|three|five|ten|\d+|an?) (?=.*\bnails\b)/i, '');
    return head + tail.replace(ONE_TIP, '$1 $2 nail$3').replace(/\b((?:back|front|under|lower|upper|inner)[ -]?sides?|undersides?|backs?|surface|edges?|outline|cent(?:er|re)|middle|base) of the (?:nail[ -])?tip(s?)\b/gi, '$1 of the nail$2');
}
/** A manicure is a manicure wherever it lies: among the accessories, in a category of the player's own. */
export const wornNails = remembered(piece => {
    // "False nails, long, cherry": the thing is named first and its details follow.
    const said = String(piece.text ?? '').replace(/::|[{}[\]()]|-?\d*\.?\d+(?=::)/g, ' ').trim();
    return piece.slot === 'nails' || [said, said.split(',')[0]].some(text => paintKind(offStand(text)) === 'nails') ? onHands(piece.text) : piece.text;
}, piece => JSON.stringify([piece.slot === 'nails', piece.text === undefined ? 0 : piece.text]));
/** The same for words the player has typed or that came from a translation: only what stands on a stand is changed. Words that still wait for a translation are found by their own text and stay. */
export const onHands = text => { if (/[а-яё]/i.test(text)) return text; const said = offStand(text); return said === text ? text : fingerNails(said); };
/**
 * The artist draws "nails" on feet as gladly as on hands, so they are called fingernails. But only once: every
 * repetition brings more nails and more hands. Later on it is a short "nail" or "them". Words about the toes stay.
 */
export function fingerNails(text) {
    const words = offStand(text);
    if (!words.trim() || TOES.test(words) || /\b(?:toes?|foot|feet)\b/i.test(words)) return words;
    let named = false;
    const said = words.replace(/\b(?:(of|on|across|along|around|over|under|past|at) (?:(?:the|her|his|their) |(all|both) (?:the )?)?)?((?:finger|thumb)[ -]?)?nail(s?)\b(?![ -]?(?:polish|varnish|lacquer|art|paint)\b)/gi, (all, place, every, whose, many, at) => {
        if (/^thumb/i.test(whose || '')) return all;
        const before = all.slice(0, all.length - ((whose || '') + 'nail' + many).length);
        if (!named) { named = true; return before + 'fingernail' + many.toLowerCase(); }
        // "On the nails of the ring finger" and "the nails' edges" need the word itself.
        return place && many && !/^(?:'| of\b)/.test(words.slice(at + all.length)) ? place + (every ? ' ' + every + ' of them' : ' them') : before + 'nail' + many;
    });
    if (named) return said;
    // "Red nail polish": the fingers are not named yet.
    const at = said.search(/ with /i), head = at < 0 ? said : said.slice(0, at);
    return /\bnail\b|manicure|polish|varnish|lacquer/i.test(head) && !/\bthumb|[а-яё]/i.test(head) ? head + ' on the fingernails' + (at < 0 ? '' : said.slice(at)) : said;
}
/** "Cherry red with a gold line" says nothing to the artist without the word itself. */
export function nailWords(text) {
    const words = onNails(offStand(String(text ?? '').trim())), head = paintHead(words);
    return !head || paintKind(words) === 'nails' || aboutNails(head) ? words : head.replace(/\b(claw|talon)s$/i, '$1') + (/[а-яё]/i.test(head) ? ' маникюр' : ' nails') + words.slice(head.length);
}

/** "A bun of small tight curls": the end of a phrase that only tells what the hair is like. */
const OF_CURLS = /\sof\s(?=[\w -]*\b(?:hair|curls|waves|ringlets|coils|braids?|locks|twists)$)[\w -]*$/i;
/** Where the hair is put. "Thick twisted curls" is not such a place: a direction or the end of the phrase has to follow. */
const PLACED = /\s(?:(?:behind|beside|between|near)\s|(?:brought|pulled|swept|thrown|draped|wrapped|wound|coiled|twisted|tied|pinned|gathered|joined|laid|worn|falling|hanging|running|resting|lying|starting)(?=$|\s(?:in|into|on|onto|over|around|round|behind|between|beside|under|across|along|against|through|from|to|at|near|forward|back|up|down|out|together|away|high|low|flat|tightly|loosely|neatly)\b))/i;
/** 'makeup', 'hair', 'nails' or '': what these words name. "White top with a lipstick print" is a top. */
export function paintKind(text) {
    const words = String(text ?? '').trim(), head = paintHead(words), russian = words.split(DETAILS_RU)[0];
    if (NAILS.test(head) || NAILS_RU.test(russian)) return 'nails';
    if (MAKEUP.test(head) || MAKEUP_RU.test(russian)) return 'makeup';
    // "A high bun of small tight curls" is a bun.
    // "A thick braid brought forward", "a bun behind the left ear": the hairstyle is named before these words.
    const worn = head.split(PLACED)[0];
    if ([head, worn, head.replace(OF_CURLS, ''), worn.replace(OF_CURLS, '')].some(words => HAIR.test(words))) return NOT_HAIR.test(head) ? '' : 'hair';
    const named = HAIR_RU.exec(russian), thing = named && NOT_HAIR_RU.exec(russian);
    return named && !(thing && thing.index <= named.index) ? 'hair' : '';
}

/** Nothing in the words "black feathered wings" says that they are from the table, so the words that went to the artist are remembered. */
const ownWords = new Map();
export const knowOwn = pieces => { for (const piece of pieces) if (isOwnSlot(piece.slot)) for (const text of [piece.text, piece.brief]) if (text) ownWords.set(fold(text), piece.slot); return pieces; };
/** The same as paintKind, and also the things of the player's own categories. */
export const wornKind = text => ownWords.get(fold(text)) || paintKind(text);

/** People whose record holds make-up, nails or a hairstyle and nothing else. `records`: [name, text] pairs. */
export const paintedNames = records => [...records].filter(([, text]) => { const parts = recordParts(text); return parts.length > 0 && parts.every(wornKind); }).map(([name]) => name);
/** "Red dress, high bun (wet, tangled)" → "Red dress", "high bun". A comma inside the brackets belongs to the condition. */
export function recordParts(record) {
    const out = [];
    let depth = 0, part = '';
    for (const char of String(record ?? '')) {
        if (char === '(') depth++; else if (char === ')') depth = Math.max(0, depth - 1);
        if (char === '\n' || !depth && (char === ',' || char === ';')) { out.push(part); part = ''; depth = 0; } else part += char;
    }
    return [...out, part].map(text => text.replace(/\s*\([^()]*\)\s*$/, '').trim()).filter(Boolean);
}

/** A comma would cut one lipstick into two things, and "nude" is a colour here, not a state of the person. */
export const cleanPaint = text => String(text ?? '').replace(/\s*[,;]+\s*/g, ' and ').replace(/\bnude\b/gi, 'beige').trim();

/**
 * The words for a picture where the face or the hand is small. `brief` is what the model or the player wrote
 * for it; an empty one means "nobody would notice it from there". Nothing written: the detailed words without details.
 */
export const shortPaint = piece => !hasFar(piece.slot) ? piece.text : piece.brief || paintHead(piece.text);
/** A braid with its ribbon and the pattern on the nails are told in full in every picture that shows them: only make-up and own categories have short words. */
export const hasFar = slot => slot !== 'hair' && slot !== 'nails';

/** The key of a description in the map below. */
export const paintKey = text => fold(text);
/**
 * The short words for every description that may turn up in a wardrobe record.
 * `backs` on it: the same descriptions and how these things look from behind, clothes too. '' stands for what is not seen from there.
 */
export function paintWords(pieces) {
    const words = new Map(pieces.filter(isPaint).map(piece => [fold(piece.text), { slot: piece.slot, brief: piece.brief, ...(piece.back ? { back: piece.back } : {}) }]));
    words.backs = new Map(); words.rest = new Set();
    for (const piece of pieces.filter(hasBack)) {
        if (typeof piece.text !== 'string') continue;
        // A comma typed by hand cuts one garment into several phrases of the record: the first of them stands for all.
        const [first, ...rest] = piece.text.split(/[,;]/).map(fold).filter(Boolean);
        if (!first) continue;
        // The later ones are the clothes of this chat: what is not described there must not come from another outfit.
        if (typeof piece.back !== 'string') { for (const part of [first, ...rest]) { words.backs.delete(part); words.rest.delete(part); } continue; }
        words.backs.set(first, piece.back); words.rest.delete(first);
        for (const part of rest) if (!words.backs.has(part)) { words.backs.set(part, ''); words.rest.add(part); }
    }
    return words;
}

// From behind -------------------------------------------------------------------

/** Clothes and hairstyles have a back side. Make-up is not seen from there, a fringe neither. */
export const hasBack = piece => !isPaint(piece) || piece.slot === 'hair' && !onlyFringe(piece);
/** One phrase of the record as it looks from behind. undefined: nobody has described that side, '': it is not seen from there. */
export function backWords(phrase, words) {
    // "Black dress (velvet)": the brackets may belong to the name itself and not to its condition.
    const whole = fold(phrase);
    if (words?.backs?.has(whole)) return words.backs.get(whole);
    const [, body, note = ''] = String(phrase).trim().match(/^([\s\S]*?)(\s*\([^()]*\))?$/), back = words?.backs?.get(fold(body));
    // The condition of a garment with a comma in its words stands after the last part of it.
    if (back === '' && note && words.rest?.has(fold(body))) return note.trim().slice(1, -1).trim();
    return back ? back + note : back;
}
/** The things a picture from behind shows, in the words for that side. What has none keeps its usual ones. */
export const backPieces = pieces => pieces.flatMap(piece => {
    if (isOwnSlot(piece.slot)) { const places = placesOf(piece.text); return places.length && !places.some(place => place !== 'front') ? [] : [piece]; }
    return !hasBack(piece) || piece.back === '' ? [] : [piece.back ? { ...piece, text: piece.back } : piece];
});
const AWAY = /\b(?:(?:seen|shown|viewed|view|shot|pictured|drawn|framed|filmed|visible|figure|angle|perspective)(?: \w+){0,2} from (?:directly |right |slightly )?(?:behind(?! (?:glass|bars|trees|bushes|branches|curtains|doors|fences|windows|closed|an?|the|h[ei][rsm]|their|them|its|some|one|another|\w+['’]s)\b)|the (?:back|rear)\b(?! (?:of|rows?|seats?|doors?|windows?|rooms?|benche?s?)\b))|(?:back|rear)[- ]view\b(?! mirror)|facing away(?= *(?:$|[,.;:)]|and\b|from (?:the |us\b)?(?:viewer|camera|us\b)))|(?:h[ei][rs]|their|its|with|the|\w+['’]s)(?: (?!look|glanc|turn|peek|star|lean|step|walk|smil)\w+)? back (?:is )?(?:turned )?(?:to|towards?|facing) (?:the )?(?:viewer|camera|us\b)|back (?:is )?turned (?:to|towards?) (?:the )?(?:viewer|camera|us\b)|(?:turned|(?:walk|run|step|strid|rid|drift)\w*) away from (?:the )?(?:viewer|camera|us\b))|(?:^|[,.;:(])\s*(?:(?:shot |view )?from (?:directly )?behind\s*(?=$|[,.;:)])|(?:bare )?back (?:to|towards?|facing) (?:the )?(?:viewer|camera|us\b))/i;
/** Whether these words show somebody's back to the viewer. "Hugs him from behind" and "from behind the counter" do not. */
export const facesAway = text => AWAY.test(String(text || ''));
/** What a person does, without the words about somebody else: "looks at Mark, who is seen from behind". */
export const aboutSelf = text => String(text || '').replace(/\bwho(?:se|m|'s|’s)?\b[^,.;|]*/gi, ' ')
    .replace(/\b(?:[Ww]atch|[Ll]ook|[Ss]tar|[Gg]az|[Gg]lanc|[Ss]ee)\w*(?: at| after)? (?:him|her|them|\p{Lu}\p{L}+) (?:facing|turned|seen|shown|walk\w*)(?!\p{L})[^,.;|]*/gu, ' ');
/** Words about the camera among the words about the scene: they are true for everybody, "Alice is seen from behind" only for Alice. */
export const awayForAll = text => String(text || '').split(/[,.;:()]/).some(part => /^\s*(?:(?:both|all|everyone|they|we|are|is|the|camera|shot|view|viewed|seen|shown|drawn|framed)\s+)*from (?:directly )?behind\s*$|^\s*(?:back|rear)[- ]view\s*$/i.test(part)) ? 'from behind' : '';
/** Whether they say the opposite. */
export const facesUs = text => /\b(?:facing (?:the )?(?:viewer|camera|us\b)|front view|(?:seen|shown|view) from the front)\b/i.test(String(text || ''));

const HANDS = /\b(?:hands?|fingers?|fingertips?|palms?|fists?|(?:finger)?nails?|manicure|knuckles|holding|holds|clutch\w*|clasp\w*|grip\w*|cupping|pinch\w*)\b/i;
const FEET = /\b(?:barefoot|bare feet|foot|feet|toes?)\b/i;
const FACE = /\b(?:face|lips?|mouth|eyes?|eyelids?|eyelash\w*|lashes|cheeks?|make-?up|lipstick)\b/i;
const HEAD = /\b(?:hair\w*|head|neck|nape|braids?|pony ?tails?|buns?|locks)\b/i;
/** Where a thing of an own category sits, by its own words. */
const PLACES = [
    ['feet', /\b(?:calf|calves|shins?|ankles?|foot|feet|toes?)\b/i],
    ['legs', /\b(?:legs?|thighs?|knees?)\b/i],
    ['hands', /\b(?:hands?|fingers?|knuckles|palms?|wrists?|bracelets?)\b/i],
    ['arms', /\b(?:arms?|forearms?|elbows?|biceps|shoulders?(?! blade))\b/i],
    ['back', /\b(?:on|across|along|down|over|of|behind) (?:\w+ ){0,3}back\b|\b(?:shoulder blades?|spine|nape)\b/i],
    ['front', /\b(?:chest|collar ?bones?|sternum|ribs?|belly|stomach|navel|abdomen|waist|hips?)\b/i],
    ['head', /\b(?:face|lips?|mouth|eyes?|irises|iris|pupils?|eyelids?|cheeks?|cheekbones?|nose|septum|brows?|forehead|chin|jaw|temples?|teeth|tongue|ears?|earlobes?|earrings?|head|hair|horns?|neck|throat|choker|fangs?|(?:eye|sun)?glasses|goggles|monocle|eyepatch|masks?|crown|tiara|halo|veil|contact lens(?:es)?)\b/i],
];
const placesIn = text => PLACES.filter(([, test]) => test.test(text)).map(([name]) => name);
/** "Tattoo of an eye on the left forearm" is on the arm, not on the face: the words after "on" come first. */
export function placesOf(text) {
    const words = String(text ?? ''), where = words.match(/\b(?:on|across|along|around|over|under|behind|down|below|above|between|near|covering) .*$/i);
    const found = where ? placesIn(where[0]) : [];
    return found.length ? found : placesIn(words);
}
/** What each part of a person shows. The whole figure from the front hides the back, and the other way round. */
const SHOWN = { head: ['head'], face: ['head'], upper_front: ['head', 'arms', 'hands', 'front'], upper_back: ['head', 'arms', 'hands', 'back'], thighs: ['head', 'arms', 'hands', 'front', 'legs'], legs: ['legs', 'feet'], arms: ['arms', 'hands'], full_front: ['head', 'arms', 'hands', 'front', 'legs', 'feet'], full_back: ['head', 'arms', 'hands', 'back', 'legs', 'feet'] };
const LOOKS_BACK = /\b(?:look\w*|glanc\w*|turn\w*|peek\w*) (?:back|behind|over (?:her|his|their|the|one) (?:\w+ )?shoulder)|\b(?:face|head) turned\b|\bprofile\b/i;

/**
 * One phrase of the wardrobe for one picture. null: these are not make-up, nails or hair. '': the picture cannot show it.
 * `view`: which part of the person is shown. `sure`: the figure is certainly small, not just "nothing is known".
 * `own`: what this person does. `detail`: the words of a picture that shows a part of somebody.
 */
export function framePaint(phrase, { view = '', sure = false, own = '', detail = '', behind = false, words = null } = {}) {
    const [, body, note = ''] = String(phrase).trim().match(/^([\s\S]*?)(\s*\([^()]*\))?$/);
    const known = words?.get(fold(body)), kind = known?.slot || paintKind(body);
    if (!kind) return null;
    const near = body + note, short = shortPaint({ slot: kind, text: body, brief: known?.brief }) + note;
    // What the story did to it is worth a few words even from afar.
    const far = sure && hasFar(kind) && known && known.brief === '' && !note ? '' : short;
    const middle = view.startsWith('upper_'), close = view === 'head' || view === 'face';
    if (isOwnSlot(kind)) {
        const places = placesOf(body), seen = SHOWN[view];
        if (detail) return HANDS.test(detail) && places.includes('hands') || FACE.test(detail) && places.includes('head') || FEET.test(detail) && places.includes('feet') ? near : places.length ? '' : short;
        // A picture that cannot show the place says nothing about it: a tattoo from the ankle must not get onto the face.
        if (seen && places.length && !places.some(place => seen.includes(place)) && !(close && places.includes('hands') && HANDS.test(own))) return '';
        return close || middle || view === 'legs' || view === 'arms' ? near : far;
    }
    if (kind === 'hair') {
        // The hair is seen from behind as well, unlike the face.
        if (view === 'legs' || view === 'arms' || behind && onlyFringe({ slot: kind, text: body })) return '';
        if (detail) return HEAD.test(detail) || FACE.test(detail) ? near : HANDS.test(detail) || FEET.test(detail) ? '' : short;
        return near;
    }
    if (kind === 'nails') {
        if (TOES.test(body)) return view === 'legs' || detail && FEET.test(detail) ? near : close || middle || view === 'arms' || detail ? '' : far;
        if (view === 'arms') return near;
        if (view === 'legs') return '';
        if (detail) return HANDS.test(detail) ? near : FACE.test(detail) || FEET.test(detail) ? '' : short;
        return close ? HANDS.test(own) ? near : '' : middle ? short : far;
    }
    if ((behind || view.endsWith('_back')) && !LOOKS_BACK.test(own)) return '';
    if (close) return near;
    if (view === 'legs' || view === 'arms') return '';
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

/** Where the make-up, the hairstyle and the nails come from: { makeup: { from, look }, hair: …, nails: … }; from: 'now', 'outfit', 'own', 'washed' or ''. */
export function paintSources(outfit, choice, looks) {
    const mine = [...new Set([...Object.keys(outfit?.paint || {}), ...Object.keys(choice || {})].filter(isOwnSlot))];
    return Object.fromEntries([...Object.keys(PAINT_SLOTS), ...mine].map(slot => {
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
        ...taken.flatMap(slot => { const { from, look } = sources[slot]; return look ? look.pieces.filter(piece => piece.slot === slot).map(piece => ({ ...worded(piece), look: look.id, ...(from === 'now' ? { now: true } : {}) })) : []; }),
    ] };
}

// How a thing looks in the drawer: its kind and its shade. Nothing here goes to the artist.
const HAIRSTYLES = [
    ['bangs', /\b(?:bangs|fringe)$|ч[её]лк/i], ['braid', /\b(?:braids?|plaits?|cornrows|dreadlocks|braided crown)\b|кос(?:а|ы|у|ой|ич)|дред/i], ['tail', /tails?\b|хвост/i],
    ['bun', /\b(?:buns?|top[ -]?knots?|chignon|up-?do|twist)\b|пуч(?:ок|ка)|гульк/i], ['crop', /\b(?:bob|pixie|crew|buzz|bowl|undercut|mohawk|mullet|pompadour|short)\b|каре|стрижк|коротк/i],
];
const KINDS = [
    ['gems', /\b(?:gems?|rhinestones?|glitter|sequins?)$|страз|блестк/i], ['gloss', /\blip ?(?:gloss|tint|balm|oil)$|блеск|тинт/i],
    ['lips', /\b(?:lipsticks?|lips|lip ?(?:liner|stain))$|помад|губ/i], ['lashes', /\b(?:mascara|(?:eye ?)?lashes)$|туш|ресниц/i],
    ['liner', /\b(?:eye ?liner|kohl|(?:cat|smok(?:e)?y) eyes?)$|подводк|стрелк|кайал/i], ['shadow', /\beye ?shadows?$|тен(?:и|ями)/i],
    ['brows', /\bbrows?$|\beyebrows?$|бров/i], ['cheeks', /\b(?:blush(?:er)?|rouge|bronzer|highlight(?:er)?|contour(?:ing)?|foundation|concealer)$|румян|хайлайтер|бронзер|скульптор|контуринг|консилер|тональ/i],
];
/** 'lips', 'gloss', 'liner', 'shadow', 'lashes', 'brows', 'cheeks', 'gems', 'toes', 'nails', 'paint', 'own' or a hairstyle: 'bangs', 'braid', 'tail', 'bun', 'crop', 'loose'. */
export function cosmeticOf(piece) {
    const text = String(piece?.text || ''), head = paintHead(text);
    if (isOwnSlot(piece?.slot)) return 'own';
    if (piece?.slot === 'nails') return TOES.test(text) ? 'toes' : 'nails';
    if (piece?.slot === 'hair') return HAIRSTYLES.find(([, test]) => test.test(head))?.[0] || HAIRSTYLES.find(([, test]) => test.test(text + ' ' + String(piece?.label || '')))?.[0] || 'loose';
    return KINDS.find(([, test]) => test.test(head))?.[0] || KINDS.find(([, test]) => test.test(String(piece?.label || '')))?.[0] || 'paint';
}
const SHADES = [
    [/raspberry|малинов/i, '#a62458'], [/\brust\w*|sienna|ржав/i, '#a34a26'], [/mustard|ochre|горчичн|охр/i, '#bd8f2e'], [/khaki|хаки/i, '#7d7748'], [/\bmint\b|мятн/i, '#8fcfb4'], [/salmon|лосос/i, '#ee8f7a'],
    [/ruby|garnet|рубин|гранатов/i, '#8e1230'], [/mahogany|cinnamon|махагон/i, '#84402c'], [/indigo|индиго/i, '#3a3a86'], [/amber|янтар/i, '#cf8a2a'], [/\blime\b|лайм|салатов/i, '#a5c83c'], [/eggplant/i, '#4a2745'],
    [/black|ч[её]рн/i, '#26232a'], [/burgundy|wine|oxblood|maroon|bordeaux|бордо|винн/i, '#6b1a2c'], [/berry|cranberry|ягодн/i, '#86234d'], [/plum|aubergine|слив|баклажан/i, '#5d2a55'],
    [/cherry|вишн/i, '#8f1730'], [/coral|коралл/i, '#ee6a55'], [/peach|apricot|персик|абрикос/i, '#f0a183'], [/rose gold|розов\S* золот/i, '#d99a86'], [/fuchsia|magenta|фукси|маджент/i, '#c8247d'],
    [/crimson|scarlet|\bred\b|красн|ал(?:ый|ая|ое|ые)(?![а-яё])/i, '#c0202f'], [/mauve|dusty rose|пыльн\S* роз/i, '#b0788c'], [/pink|\brosy?\b|роз/i, '#e2809f'], [/lilac|lavender|сирен|лаванд|лилов/i, '#ab8fd0'], [/purple|violet|фиолет/i, '#6d489f'],
    [/copper|terracotta|brick|медн|терракот|кирпич/i, '#b1593b'], [/bronze|бронз/i, '#96683c'], [/gold|золот/i, '#d0a240'], [/champagne|шампан/i, '#e6cfa6'], [/silver|chrome|серебр|хром/i, '#b9bfca'],
    [/pearl|ivory|white|milk|жемч|бел(?:ый|ая|ое|ые)|молочн/i, '#efe8e0'], [/gr[ae]y|smoke|smoky|charcoal|graphite|сер(?:ый|ая|ое|ые)|дымч|графит/i, '#6a6872'], [/teal|turquoise|бирюз/i, '#2f8f92'],
    [/navy|blue|cobalt|син(?:ий|яя|ее|ие)|голуб/i, '#37589f'], [/emerald|green|olive|зел[её]н|изумруд|оливк/i, '#3f7a56'], [/yellow|ж[её]лт/i, '#e3bf3c'], [/orange|оранж/i, '#e27a33'],
    [/caramel|toffee|карамел/i, '#a9673c'], [/chocolate|brown|taupe|коричн|шоколад|кофе/i, '#6f4a36'], [/beige|nude|sand|skin|беж|нюд|телесн|песочн/i, '#c99a80'], [/clear|transparent|прозрачн/i, '#ead9d6'],
];
const EVERY_SHADE = SHADES.map(([test, colour]) => [new RegExp(test.source, 'gi'), colour]);
/** All the shades of a text in their order. "Black cherry" is one shade, the word next to the thing tells it. */
export function shadesIn(text) {
    const words = String(text || ''), all = EVERY_SHADE.flatMap(([test, colour]) => [...words.matchAll(test)].map(hit => ({ at: hit.index, end: hit.index + hit[0].length, colour }))).sort((a, b) => a.at - b.at || b.end - a.end), out = [];
    for (const one of all) {
        const last = out.at(-1);
        if (last && one.at < last.end) continue;
        if (last && /^[\s-]$/.test(words.slice(last.end, one.at))) Object.assign(last, { end: one.end, colour: one.colour }); else out.push(one);
    }
    return out;
}
const USUAL = { lips: '#b5566a', gloss: '#dc8a98', liner: '#26232a', shadow: '#8d7a86', lashes: '#26232a', brows: '#6f4a36', cheeks: '#e3958c', gems: '#cfd9ea', nails: '#d9a0a4', toes: '#d9a0a4', paint: '#8f8796', own: '#a78bc4', bangs: '#8a5b42', braid: '#8a5b42', tail: '#8a5b42', bun: '#8a5b42', crop: '#8a5b42', loose: '#8a5b42' };
const HAIR_SHADES = [[/\b(?:blonde?|golden|honey|platinum)\b|блонд|русы/i, '#d8b070'], [/\b(?:chestnut|auburn)\b|каштан/i, '#7a4630'], [/\b(?:ginger|copper|red)\b|рыж/i, '#b1593b']];
/**
 * The shade of the drawing. In the first words of an English description the colour nearest to the thing wins: "black cherry lipstick" is cherry.
 * In the rest it is the earliest one: "lipstick, berry with a black outline" is berry.
 */
export function shadeOf(piece) {
    if (piece?.slot === 'hair') {
        // The colour of the hair belongs to the card. "Bun with a red ribbon" is not a red bun.
        const words = paintHead(piece.text), own = HAIR_SHADES.find(([test]) => test.test(words)) || SHADES.find(([test]) => test.test(words));
        return own ? own[1] : USUAL.loose;
    }
    for (const [words, last] of [[paintHead(piece?.text), true], [String(piece?.label || ''), false], [String(piece?.text || ''), false]]) {
        const found = SHADES.map(([test, colour]) => { const hit = test.exec(words); return hit && { at: hit.index, end: hit.index + hit[0].length, colour }; }).filter(Boolean)
            .sort((a, b) => last && b.end - a.end || a.at - b.at)[0];
        if (found) return found.colour;
    }
    return USUAL[cosmeticOf(piece)];
}

// Things added to a look -------------------------------------------------------

const APART = [
    ['liner of lips', /\blip ?liner$|карандаш\S* для губ|контур губ/i], ['false lashes', /\b(?:false|fake|faux)\b.*lashes$|накладн/i], ['lashes', /\bmascara$|\blashes$|туш|ресниц/i],
    ['bronzer', /\bbronzer$|бронзер/i], ['highlighter', /\bhighlight(?:er)?$|хайлайтер/i], ['contour', /\bcontour(?:ing)?$|контуринг|скульптор/i], ['blush', /\b(?:blush(?:er)?|rouge)$|румян/i],
    ['base', /\b(?:foundation|concealer)$|тональ|консилер/i],
];
/** Things of one kind take the same place on the face: a new lipstick replaces the old one. '': there may be several of them. */
export function placeOf(piece) {
    // A ribbon is added to the bun and does not take its place.
    if (piece?.slot === 'hair') return !/[а-яё]/i.test(piece.text) && !hairOnly(piece.text) ? '' : cosmeticOf(piece) === 'bangs' ? 'bangs' : 'hair';
    const kind = cosmeticOf(piece);
    if (['gems', 'paint', 'own'].includes(kind)) return '';
    const head = paintHead(piece?.text), found = APART.find(([, test]) => test.test(head)) || APART.find(([, test]) => test.test(String(piece?.label || '')));
    return found && ['lips', 'lashes', 'cheeks'].includes(kind) ? found[0] : kind;
}
/** There may be several of these in one shade: a black dot on the nose and a black dot on the chin. Only the same words make them the same. */
const SEVERAL = ['shadow', 'paint', 'gems', 'own'];
/** One short name "лак" may stand for a black and for a red one. */
const same = (a, b) => fold(a.text) === fold(b.text) || Boolean(!(a.text && b.text && SEVERAL.includes(cosmeticOf(a))) && a.label && fold(a.label) === fold(b.label) && (!a.text || !b.text || shadeOf(a) === shadeOf(b)));
/** What new things do to the drawer: [{ piece, replaces }]. `replaces`: what lies there in the same place. What is there already is left out. */
export function newcomers(pieces, found) {
    const known = piece => pieces.some(old => old.slot === piece.slot && same(old, piece)), shadow = piece => cosmeticOf(piece) === 'shadow';
    // The shades of one eye come together: when one of them is new, they replace the old ones as a whole.
    const eyes = found.some(piece => shadow(piece) && !known(piece));
    return found.filter(piece => !known(piece) || eyes && shadow(piece))
        .map(piece => { const place = placeOf(piece); return { piece, replaces: place ? pieces.filter(old => old.slot === piece.slot && placeOf(old) === place) : [] }; });
}
/** Puts the picked things in. A replaced one gives its place in the row to the new one. Two shadows from one photo do not replace each other. */
export function addThings(pieces, picked) {
    const out = pieces.flatMap(old => {
        const place = placeOf(old), news = place ? picked.filter(piece => piece.slot === old.slot && placeOf(piece) === place) : [];
        // The new ones stand where the first of the replaced ones was.
        if (!news.length) return [old];
        return pieces.find(one => one.slot === old.slot && placeOf(one) === place) === old ? news : [];
    });
    return [...out, ...picked.filter(piece => !out.includes(piece))];
}

const UP = /\b(?:buns?|up-?dos?|chignons?|top[ -]?knots?|crown braids?|braided crown|french twist|pinned up|pixie|buzz ?cut|undercut|bob|short|crown of (?:[\w-]+ ){0,4}braids)\b/i;
/** Half of the hair hangs down, or the details say that the rest of it does. */
export const DOWN = /\bhalf[ -]?(?:up|down|bun|pony)|\b(?:long|loose|flowing|remaining)\b(?:(?! (?:buns?|knots?|up-?dos?|chignons?|twists?|crown|braids?|strands?|wisps?|tendrils?|locks?|pieces?)\b)[\w -])*\bhair\b|\bhair (?:is |worn |left |falling |flowing )*(?:down|loose)\b|\b(?:rest|remainder|half|ends?|lengths?) of (?:(?:the|her|his|their) )?hair (?:[\w-]+ ){0,3}?(?:loose|down|free|falling|hanging|flowing|cascading|spilling)\b/i;
const LONG = /\b(?:long|(?:waist|back|chest|elbow|shoulder|medium|collarbone)[ -]length|medium hair|braids?|braided|plaits?|pony ?tails?|pigtails?|twin ?tails?)\b/i;
export const WAIST = /\b(?:to|past|below|reach\w*|over) (?:just )?(?:past )?(?:(?:her|his|their|the) )?(?:(?:left|right) )?(?:waist|chest|shoulders?|shoulder blades|back(?! of\b)|elbows?)\b/i;
// Hair down to the tailbone or the bottom is cut by a picture to the waist, so it counts as the longest.
export const FLOOR = /\b(?:hip|thigh|knee|calf|ankle|floor|foot|ground|tailbone|butt|bum)[ -]length\b|\b(?:very|extremely|absurdly|super|extra) long\b|\b(?:to|past|below|reach\w*|over) (?:(?:her|his|their|the) )?(?:hips?|thighs?|knees?|ankles?|feet|floor|ground|tailbone|coccyx|butt|buttocks|bum|lower back|small of (?:her|his|their|the) back)\b|\b(?:to|past|below|reach\w*|over) (?:her|his|their) bottom\b|копчик|ягодиц|поясниц|до бёдер|до бедер|до колен|до пят|до пола/i;
/** "Long bangs" say nothing about the rest of the hair. */
const FRINGE = /\b(?:(?!(?:and|with|hair|hairstyle|waves|curls|locks|braids?|\w*tails?|bob|cut|buns?)\b)[\w-]+ )*(?:bangs|fringe)\b/gi;
/** "Long hair and blunt bangs" is more than a fringe. */
export const beyondFringe = text => /\b(?:hair|hairstyle|waves|curls|locks|braids?|\w*tails?|bob|cut|buns?)\b/i.test(paintHead(String(text || '').replace(/_/g, ' ')).replace(FRINGE, ' '));
export const onlyFringe = piece => cosmeticOf(piece) === 'bangs' && !beyondFringe(piece.text);
/** Long, but not the hair. */
const OTHER = /\blong (?:legs?|arms?|neck|(?:finger|toe)?nails|fingers|lashes|eyelashes|face|ears?|tail)\b/gi;
/** How far down the hair goes: 'floor' far below the waist, 'long' to the shoulders and lower, '' above. The hairstyle says it first, then the card. */
export function hairLength(pieces, card = '') {
    const plain = text => String(text || '').replace(/_/g, ' '), said = pieces.map(piece => plain(piece.text).replace(FRINGE, ' '));
    const heads = said.map(paintHead).join(', '), all = said.join(', '), down = DOWN.test(all);
    // A tail that falls out of a bun is long, whatever the bun is.
    if (UP.test(heads) && !down) return FLOOR.test(all) ? 'floor' : WAIST.test(all) ? 'long' : '';
    if (FLOOR.test(all)) return 'floor';
    const about = plain(card).replace(OTHER, ' ').split(/[,.;|\r\n]/).filter(part => /\b(?:hair|locks|curls|waves|braids?|\w*tails?)\b/i.test(part)).join(', ');
    if (FLOOR.test(about)) return 'floor';
    return LONG.test(heads) || down && /\blong\b/i.test(all) || WAIST.test(all) || LONG.test(about) || WAIST.test(about) ? 'long' : '';
}
/** What of the piece is asked from a model or shown to the artist: hair and nails have no short words, even if some are left from before. */
export const spoken = piece => [piece.text, ...(hasFar(piece.slot) ? [piece.brief] : []), ...(piece.back ? [piece.back] : [])];
