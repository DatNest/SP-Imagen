// A card that is already in the library gets what it lacks from somebody else's description of the same person.
// Pure rules: no DOM, no network. Nothing that is written in the card is rewritten or removed.
import { PLACES, PARTS, UNDER_CLOTHES, addAppearance, isKnown, sameTag } from './appearance-photo.js';
import { appendNsfwTag, normalizeSkinTags, parseBaseTags } from './appearance-board.js';
import { NSFW_AREAS, readStoredRegionAssignments, withAutoRegionAssignments } from './appearance-mode-state.js';
import { hasConfiguredAppearanceViews } from './appearance-visibility.js';
import { tagSimilarity } from './appearance-overlap.js';
import { characterNameKeys, normalizeCharacterName } from './character-identity.js';
import { libraryPhoto, setLibraryPhoto } from './library-photo.js';
import { chosenLibraryVersion, resolveLibraryEntry, writeLibraryVersion } from './library-versions.js';
import { prepareBodyAppearance } from './legacy-body-migration.js';
import { NESS_APPEARANCE_ALWAYS } from './shared-data.js';
import { isYoung } from './prompt-import.js';

export const BARE = 'NSFW';

/* ---------- What a line is about ---------- */

const MARK = /\b(?:tattoos?|scars?|scarred|birthmarks?|moles?|beauty mark|piercings?)\b|тату|шрам|родин|родимо|пирсинг/iu;
const FEATURE = /\b(?:tail|wings?|horns?|antlers|halo|(?:animal|cat|dog|fox|wolf|rabbit|elf|pointed|pointy) ears|fangs?|claws?|scales?)\b|хвост|крыль|рога|клык|чешу|когт/iu;
const BODY_HAIR = /\b(?:body|chest|arm|leg|armpit|facial) hair\b/iu;
const HAIR = /\b(?:hair(?:ed|style|cut|line)?|bangs|fringe|ponytails?|pigtails?|twintails|braids?|braided|bun|curls|locks|ahoge|bald|blonde?|brunette|redhead)\b|волос|чёлк|челк|кос[аы](?![а-яё])|кудр|локон|блондин|брюнет|шатен|лыс/iu;
const FACE = /\b(?:eyes?|eyed|eyebrows?|brows?|eyelashes|lashes|pupils?|iris(?:es)?|heterochromia|face|facial|nose|lips?|mouth|jaw(?:line)?|chin|cheeks?|cheekbones?|dimples?|freckles?|beard|bearded|stubble|moustache|mustache|goatee|sideburns|teeth|smile)\b|глаз|бров|ресниц|лиц[оа]|скул|губ|подбород|нос(?![а-яё])|веснуш|бород|щетин|усы|ямочк/iu;
const SKIN = /\b(?:skin(?:ned)?|complexion|tanned|tan|pale)\b|кож|бледн|загорел|смугл/iu;
const BODY = /\b(?:build|body|figure|physique|tall|short|height|slim|slender|petite|muscular|muscles?|toned|athletic|lean|curvy|plump|chubby|stocky|shoulders?|waist|hips?|thighs?|legs?|arms?|chest|breasts?|bust|abs|torso|neck|back|hands?|fingers?|cm|kg|weight)\b|телослож|фигур|рост|высок|низк|худ|строен|мускул|плеч|тали|бёдр|бедр|ног|рук|груд|\d\s?(?:см|кг)/iu;
// Russian stems start a word: «носит» is no nose, «много» no leg, «лобке» no forehead, «ногти» are nails, not legs.
const SPOTS = [
    ['face', /\b(?:face|cheeks?|brows?|eyebrows?|eyes?|lips?|nose|chin|jaw|forehead)\b|(?<![а-яё])(?:лиц|щек|щёк|бров|глаз|губ|нос(?:[аеуы]|ом|ик[а-яё]*)?(?![а-яё])|подбород|лоб(?![а-яё])|лб[ауе]|лбом|переносиц|надбров)/iu],
    ['neck', /\b(?:neck|throat|collarbones?)\b|(?<![а-яё])(?:ше[яеию](?![а-яё])|шеей|шейк|горл|ключиц)/iu], ['hands', /\b(?:hands?|fingers?|knuckles?|wrists?)\b|(?<![а-яё])(?:кист|палец|пальц|ладон|запяст|ногт|ногот)/iu],
    ['arms', /\b(?:arms?|forearms?|biceps|sleeves?|shoulders?|elbows?)\b|(?<![а-яё])(?:рук|плеч|предплеч|локт|локот)/iu], ['chest', /\b(?:chest|breasts?|ribs?|sternum)\b|(?<![а-яё])(?:груд|рёбр|ребр)/iu],
    ['belly', /\b(?:belly|stomach|abdomen|abs|navel)\b|(?<![а-яё])(?:живот|пуп)/iu], ['back', /\b(?:back|spine|shoulder blades?)\b|(?<![а-яё])(?:спин|лопатк|лопаток)/iu],
    ['hips', /\b(?:hips?|waist|pelvis|lower back)\b|(?<![а-яё])(?:бедр|бёдр|тали[яиюе](?![а-яё])|талией|поясниц|лобк|лобок)/iu], ['legs', /\b(?:legs?|thighs?|knees?|calf|calves|ankles?|feet|foot)\b|(?<![а-яё])(?:ног(?!т|от)|колен|лодыж|стоп|икр)/iu],
];
/** A guess by words, only to put a new line under the right heading and into the right shots. */
export function placeOf(text) {
    const words = String(text || '').replace(/_/g, ' ');
    const at = part => ({ section: PARTS[part].title, views: PARTS[part].views, skin: null });
    if (MARK.test(words)) {
        const spot = SPOTS.find(([, pattern]) => pattern.test(words))?.[0], place = PLACES[spot];
        // Nobody says where it is: it has been drawn everywhere so far, so it stays seen.
        if (!place) return { ...at('mark'), views: [NESS_APPEARANCE_ALWAYS] };
        return place.skin ? { section: UNDER_CLOTHES, views: [], skin: place.skin } : { ...at('mark'), views: place.views };
    }
    if (FEATURE.test(words)) return at('feature');
    if (HAIR.test(words) && !BODY_HAIR.test(words)) return at('hair');
    if (FACE.test(words)) return at('face');
    if (SKIN.test(words)) return at('skin');
    return at(BODY.test(words) ? 'body' : 'person');
}

/* ---------- A description in pieces ---------- */

/** SP Imagen counts the people of a picture itself. */
const HEADCOUNT = /^(?:\d\s?\+?)?(?:girls?|boys?|others?)$|^solo$/i;
/** Sentences stay whole. A sentence that is a mere list of features is taken apart, otherwise there is nothing to choose from. */
const CLAUSE = /(?:^|\s)(?:but|when|while|who|whose|which|though|although|because|if|as|so|но|когда|пока|который|которая|хотя|если|потому|чтобы|будто|словно)(?=\s|$)/iu;
const wholeSentences = text => String(text || '').replace(/([.!?…])\s+(?=\p{Lu})/gu, '$1\n').split('\n').map(row => row.trim()).filter(Boolean);
function sentences(text) {
    return wholeSentences(text).flatMap(row => {
        const pieces = row.split(',').map(piece => piece.trim().replace(/^and\s+|^и\s+/iu, '').replace(/[.;]+$/, '')).filter(Boolean);
        // «long, wavy, dark brown hair» is one feature: every piece has to say by itself what it is about.
        return pieces.length > 3 && !CLAUSE.test(row) && pieces.every(piece => placeOf(piece).section !== PARTS.person.title) ? pieces : [row];
    });
}
const covering = (selections, tag) => Object.entries(selections || {}).filter(([id, rows]) => !id.startsWith('exclude_') && id !== 'inheritance_v1' && Array.isArray(rows) && rows.some(row => row.start <= tag.start && row.end >= tag.end)).map(([id]) => id);

/**
 * entry: what comes from outside, in the form of a card { base, appearanceFormat, appearanceSkin, nsfw… }.
 * [{ id, section, tag, text, views, skin, area }]. Repeats inside the description itself are left out.
 */
export function cardPieces(entry, prefix = '') {
    const items = [], seen = new Set(), base = String(entry?.base || ''), own = hasConfiguredAppearanceViews(entry);
    const add = (text, place) => {
        const value = text.replace(/[,;\s]+$/, '').trim(), key = sameTag(value);
        if (!key || !/\p{L}{2}/u.test(value) || HEADCOUNT.test(key) || seen.has(key)) return;
        seen.add(key);
        items.push({ id: prefix + 'm' + (items.length + 1), tag: value, text: value, area: '', ...place });
    };
    if (entry?.appearanceFormat === 'prose') for (const row of sentences(base)) add(row, placeOf(row));
    else for (const tag of parseBaseTags(base)) {
        // The angles somebody has set by hand are better than a guess.
        const views = own ? covering(entry.appearanceSelections, tag) : [];
        add(tag.text, views.length ? { ...placeOf(tag.text), skin: null, section: placeOf(tag.text).skin ? PARTS.mark.title : placeOf(tag.text).section, views } : placeOf(tag.text));
    }
    const skin = normalizeSkinTags(entry?.appearanceSkin);
    for (const tag of skin.tags) {
        const parts = Object.keys(skin.selections).filter(part => skin.selections[part].includes(tag.id));
        add(tag.text, { section: UNDER_CLOTHES, views: [], skin: parts.length ? parts : [NESS_APPEARANCE_ALWAYS] });
    }
    for (const [area, text] of Object.entries(readStoredRegionAssignments(entry))) for (const tag of parseBaseTags(text)) add(tag.text, { section: BARE, views: [], skin: null, area });
    const order = [...Object.values(PARTS).map(part => part.title), UNDER_CLOTHES, BARE];
    return items.sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));
}

const linesOf = entry => [...(entry?.appearanceFormat === 'prose' ? wholeSentences(entry.base).map(text => ({ text })) : []), ...parseBaseTags(entry?.base || ''), ...normalizeSkinTags(entry?.appearanceSkin).tags, ...Object.values(readStoredRegionAssignments(entry)).flatMap(text => parseBaseTags(text))].map(tag => tag.text);
const phrase = text => ' ' + (String(text || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' ') + ' ';

/**
 * The same pieces with a note about the card: `known` is a repeat, `near` is the line of the card it resembles.
 * main: the main description when another version is supplemented.
 * Only what is really new is chosen beforehand. Intimate details are not offered when either side says that the person is young.
 */
export function comparePieces(items, entry, main = '') {
    const lines = linesOf(entry), known = new Set(lines.map(sameTag)), whole = phrase(lines.join(' , ')), young = isYoung([main, entry?.base, ...items.map(item => item.tag)].join(' , '));
    return items.filter(item => !(young && item.area)).map(item => {
        const parts = item.tag.split(',').map(sameTag).filter(Boolean);
        const had = isKnown(known, item) || parts.length > 0 && parts.every(part => known.has(part)) || phrase(item.tag).trim().includes(' ') && item.tag.length > 24 && whole.includes(phrase(item.tag));
        const near = had ? '' : lines.find(line => tagSimilarity(line, item.tag)) || '';
        return { ...item, known: had, near, on: !had && !near };
    });
}

/* ---------- Other names ---------- */

/** Names nobody else answers to. taken: keys of all the other cards and of the other people on the way. */
export function newAliases(names, entry, taken = new Set()) {
    const own = new Set([entry?.name, entry?.promptName, ...(Array.isArray(entry?.aliases) ? entry.aliases : [])].flatMap(name => characterNameKeys(name)));
    const fresh = [];
    for (const name of names || []) {
        const keys = characterNameKeys(name);
        if (!keys.length || !normalizeCharacterName(name) || keys.some(key => own.has(key) || taken.has(key))) continue;
        for (const key of keys) own.add(key);
        fresh.push(String(name).trim());
    }
    return fresh;
}

/* ---------- Into the card ---------- */

/**
 * A new record with the chosen pieces added to one of its versions.
 * version: its id; items: pieces; aliases: names; photo: a stored path, taken only when the version has no photo.
 */
export function supplementCard(record, { version = 'main', items = [], aliases = [], photo = '', title = 'Из переноса' } = {}) {
    const target = chosenLibraryVersion(record, version);
    let entry = resolveLibraryEntry(record, target);
    const lines = comparePieces(items.filter(item => !item.area), entry).filter(item => !item.known), bare = isYoung([record.base, entry.base, ...items.map(item => item.tag)].join(' , ')) ? [] : items.filter(item => item.area && Object.hasOwn(NSFW_AREAS, item.area));
    if (lines.length || bare.length) entry = prepareBodyAppearance(entry);
    if (lines.length) entry = addAppearance(entry, lines, { format: entry.appearanceFormat === 'prose' ? 'prose' : 'tags', title });
    if (bare.length) {
        // An area the player never touched is filled by itself. Writing into it must not switch that off.
        const shown = withAutoRegionAssignments(entry), known = new Set(linesOf(shown).map(sameTag));
        for (const item of bare) {
            if (known.has(sameTag(item.tag))) continue;
            known.add(sameTag(item.tag));
            entry[item.area] = appendNsfwTag(entry[item.area] ?? shown[item.area] ?? '', item.tag);
        }
    }
    const names = newAliases(aliases, entry);
    if (names.length) entry.aliases = [...(entry.aliases || []), ...names];
    const next = writeLibraryVersion(record, target, entry);
    if (photo && !libraryPhoto(entry)) setLibraryPhoto(next, target, photo, false);
    return next;
}
