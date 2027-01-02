// The Studio: a picture out of any story. The player picks or writes the heroes, their clothes, the place and
// the look, or only says what she wants to see; the director fills the empty fields, and the code assembles
// the prompt from NovelAI tags. Nothing here touches the page: the window is studio-window.js.
import { isYoung } from './prompt-import.js';
import { wardrobeCoverage } from './wardrobe-state.js';
import { closetId, normalizeCollection, NEW_COLLECTION } from './wardrobe-closet.js';

/** The sizes of NovelAI, as in the style settings. */
export const STUDIO_RATIOS = Object.freeze([
    ['2:3', 'Портрет', '2:3'], ['1:1', 'Квадрат', '1:1'], ['3:2', 'Пейзаж', '3:2'], ['9:16', 'Высокий', '9:16'], ['16:9', 'Широкий', '16:9'],
]);
/** What a reference shows. Only the vision model sees it: NovelAI gets its words, never the image. */
export const REF_ROLES = Object.freeze([
    ['scene', 'Вся картинка', 'Готовый кадр: композиция, позы, свет и фон'],
    ['place', 'Фон или место', 'Только окружение, без людей. В «Места» не попадает'],
    ['poses', 'Позы', 'Как стоят и что делают герои'],
    ['outfit', 'Одежда героя', 'Что на нём надето. В гардероб не попадает'],
    ['looks', 'Внешность героя', 'Лицо, волосы, фигура'],
]);
const ROLE_KEYS = new Set(REF_ROLES.map(([key]) => key));
/** Roles that belong to one hero. */
export const HERO_ROLES = new Set(['outfit', 'looks']);
const SUBJECTS = new Set(['girl', 'boy', 'other', 'cat', 'dog']);

const text = value => typeof value === 'string' ? value : '';
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
export const studioId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const hasCyrillic = value => /[а-яё]/i.test(String(value || ''));
// Clothes or a pose that bare the back: the words the card has for the back are seen too, a scar or a tattoo there.
const OPEN_BACK = /\b(?:backless|(?:open|low|bare|exposed|naked|deep)[- ]back(?:ed)?(?! (?:of|rows?|seats?|doors?|rooms?)\b)|back (?:cut-?out|cutout|opening|slit|window|keyhole)|(?:cut-?out|keyhole|open) (?:at|on) the back|(?:shows?|showing|reveals?|revealing) (?:h[ei][rs] |the |their )?(?:bare )?back)\b/i;
// The same in the Russian words of the wardrobe: «с открытой спиной», «вырез на спине», «без спинки».
const OPEN_BACK_RU = /(?<![а-яё])(?:открыт[а-яё]* спин|спин[а-яё]* открыт|(?:голая|голой|голую|обнаж[а-яё]*) спин|вырез[а-яё]* (?:на|по|во всю) спин|без спинки)/i;
/** Whether these words leave the back open to the eye: "backless dress", "open back", "showing her bare back", «с открытой спиной». */
export const showsBack = text => { const said = String(text || '').replace(/_/g, ' '); return OPEN_BACK.test(said) || OPEN_BACK_RU.test(said); };

export function blankHero() {
    return { id: studioId(), card: '', version: 'main', name: '', subject: '', looks: '', outfit: '', off: [], wear: '', pose: '', en: {}, auto: {} };
}
export function blankDraft() {
    return { title: '', wish: '', heroes: [], place: { id: '', text: '' }, backdrop: null, refs: [], ratio: '2:3', view: '', autoView: '', scene: '', directed: '', en: {}, auto: {}, prompt: null, shown: '' };
}
/**
 * The backdrop of a wardrobe collection, as a copy: `text` is hers to change for this picture, the collection keeps its own words.
 * `from` and `english`: the words of the collection when it was chosen and their English. `withPlace`: the place is drawn too.
 */
function normalizeBackdrop(value) {
    if (!plain(value) || !text(value.id) && !text(value.text).trim()) return null;
    return { id: text(value.id), name: text(value.name), cover: text(value.cover), text: text(value.text), from: text(value.from), english: text(value.english), withPlace: value.withPlace === true };
}
/** The backdrop stands instead of the place: the place, its words and its references are not drawn. */
export const placeOff = draft => Boolean(draft?.backdrop && !draft.backdrop.withPlace && String(draft.backdrop.text || '').trim());
/**
 * The collection has other words now: the copy follows them, unless she has changed them for this picture. Her words stay,
 * «Как в коллекции» then gives the new ones. A collection without a backdrop any more leaves the copy as it is. true: changed.
 */
export function followCollection(backdrop, item) {
    const words = String(item?.backdrop || '').trim();
    if (!backdrop || !words) return false;
    const english = String(item.backdropEnglish || ''), name = String(item.name || ''), cover = String(item.cover || '');
    if (backdrop.from.trim() === words && backdrop.english === english && backdrop.name === name && backdrop.cover === cover) return false;
    if (backdrop.text.trim() === backdrop.from.trim()) backdrop.text = words;
    Object.assign(backdrop, { from: words, english, name, cover });
    return true;
}
/** The words of the backdrop in tags: the English of the collection while her words are still its own, else her words. null: the director has to translate. */
export function backdropTags(draft) {
    const backdrop = draft?.backdrop, said = String(backdrop?.text || '').trim();
    if (!said) return '';
    if (backdrop.english && said === backdrop.from.trim() && !hasCyrillic(backdrop.english)) return backdrop.english.trim();
    return inTags(said, draft.en?.backdrop);
}

function normalizeEn(value) {
    // «field»: { from: the words of the player, to: the same in tags }. Only a pair that still fits is used.
    const out = {};
    for (const [key, pair] of Object.entries(plain(value) ? value : {}))
        if (plain(pair) && typeof pair.from === 'string' && typeof pair.to === 'string') out[key] = { from: pair.from, to: pair.to };
    return out;
}
/** «field»: the words the director wrote into an empty field. While the field still holds them, they are his, and his next answer may replace them. */
function normalizeAuto(value) {
    const out = {};
    for (const [key, words] of Object.entries(plain(value) ? value : {})) if (typeof words === 'string' && words.trim()) out[key] = words.trim();
    return out;
}
function normalizeHero(value) {
    const hero = plain(value) ? value : {};
    return {
        id: text(hero.id) || studioId(), card: text(hero.card), version: text(hero.version) || 'main', name: text(hero.name),
        subject: SUBJECTS.has(hero.subject) ? hero.subject : '', looks: text(hero.looks), outfit: text(hero.outfit), wear: text(hero.wear), pose: text(hero.pose),
        // The pieces of the wardrobe outfit taken off in the studio: the outfit itself stays as it is.
        off: text(hero.outfit) && Array.isArray(hero.off) ? [...new Set(hero.off.filter(id => typeof id === 'string' && id))] : [],
        young: hero.young === true ? true : undefined, en: normalizeEn(hero.en), auto: normalizeAuto(hero.auto),
    };
}
function normalizeRef(value) {
    const ref = plain(value) ? value : {};
    if (!text(ref.src)) return null;
    return { id: text(ref.id) || studioId(), src: ref.src, role: ROLE_KEYS.has(ref.role) ? ref.role : 'scene', hero: text(ref.hero), tags: text(ref.tags), seen: text(ref.seen) };
}
function normalizePrompt(value) {
    if (!plain(value) || typeof value.base !== 'string') return null;
    const people = (Array.isArray(value.people) ? value.people : []).filter(plain).map(one => ({ name: text(one.name), text: text(one.text) }));
    return { base: value.base, people, negative: text(value.negative), made: text(value.made), edited: value.edited === true, cast: normalizeCast(value.cast), placeTags: text(value.placeTags), backdropTags: text(value.backdropTags),
        // The whole prompt as the player wrote it: it goes to NovelAI as it is, without the style.
        exact: plain(value.exact) && typeof value.exact.text === 'string' ? { text: value.exact.text, negative: text(value.exact.negative) } : null };
}
/** Who wore what in a picture, in tags, so that the clothes may go into the wardrobe later. */
function normalizeCast(value) {
    // `off`: how many pieces of the wardrobe outfit were taken off for the picture. Then what was drawn is another outfit.
    return (Array.isArray(value) ? value : []).filter(plain).map(one => ({ card: text(one.card), version: text(one.version) || 'main', name: text(one.name), wear: text(one.wear), outfit: text(one.outfit), off: Number(one.off) > 0 ? Number(one.off) : 0 }));
}
function normalizeWork(value) {
    const work = plain(value) ? value : {};
    if (!text(work.src)) return null;
    return { id: text(work.id) || studioId(), src: work.src, prompt: text(work.prompt), negative: text(work.negative), ratio: STUDIO_RATIOS.some(([key]) => key === work.ratio) ? work.ratio : '2:3', at: Number(work.at) || 0, names: Array.isArray(work.names) ? work.names.map(String) : [], draft: plain(work.draft) ? work.draft : null,
        cast: normalizeCast(work.cast), place: { id: text(work.place?.id), tags: text(work.place?.tags) },
        // The backdrop of the picture: the collection it came from, her words and their tags.
        backdrop: { id: text(work.backdrop?.id), said: text(work.backdrop?.said), tags: text(work.backdrop?.tags) }, stamp: text(work.stamp) };
}
/** Something is in the fields: a name, a wish, a hero, a place, a backdrop or a reference. */
export const draftHasContent = draft => Boolean(draft.title?.trim() || draft.wish.trim() || draft.heroes.length || draft.place.id || draft.place.text.trim() || draft.backdrop || draft.refs.length);
/** The fields as they were drawn: the same stamp on a picture means nothing new is in the fields. */
// The size is not in it: a new draft keeps the size anyway. The prompt is: one written by hand would be lost.
export const draftStamp = draft => JSON.stringify([draftSignature(draft), draft.wish.trim(), draft.refs.map(ref => ref.src),
    draft.prompt ? [String(draft.prompt.base || ''), (Array.isArray(draft.prompt.people) ? draft.prompt.people : []).map(one => String(one?.text || '')),
        ...draft.prompt.exact ? [String(draft.prompt.exact.text || ''), String(draft.prompt.exact.negative || '')] : []] : null]);
/** The fields hold something no picture was drawn from. */
export const draftUnfinished = (draft, works) => draftHasContent(draft) && !works.some(work => work.stamp && work.stamp === draftStamp(draft));

/**
 * The pictures in stacks: a stack holds the pictures drawn again from the very same fields, prompt, negative and size.
 * The newest comes first in a stack and the stacks go as their newest pictures. A picture without its stamp is alone.
 */
export function workSeries(works) {
    const stacks = new Map();
    for (const work of Array.isArray(works) ? works : []) {
        const key = work?.stamp ? JSON.stringify([work.stamp, work.prompt, work.negative, work.ratio]) : 'one:' + work?.id;
        if (!stacks.has(key)) stacks.set(key, []);
        stacks.get(key).push(work);
    }
    return [...stacks].map(([key, list]) => ({ key, list: list.sort((a, b) => (b.at || 0) - (a.at || 0)) }));
}
/** The name of a picture: its own name, else the first line of the wish, else the heroes. */
export const workTitle = work => text(work?.draft?.title).replace(/\s+/g, ' ').trim() || text(work?.draft?.wish).trim().split('\n')[0].trim() || (work?.names?.length ? work.names.join(', ') : 'Без героев');

/** The clothes of a picture, hero by hero: what was drawn, or, for an older picture, what its fields said in English. */
export function workClothes(work) {
    if (work.cast.length) return work.cast.filter(one => one.wear || one.outfit);
    return (Array.isArray(work.draft?.heroes) ? work.draft.heroes : []).filter(plain).map(hero => {
        const said = text(hero.wear), pair = hero.en?.wear, wear = pair?.from === said && text(pair.to) ? text(pair.to) : hasCyrillic(said) ? '' : said;
        return { card: text(hero.card), version: text(hero.version) || 'main', name: text(hero.name), wear, outfit: text(hero.outfit), off: Array.isArray(hero.off) ? hero.off.length : 0 };
    }).filter(one => one.wear || one.outfit);
}
/** The place of a picture: a card of «Места» it was taken from, or its tags. */
export function workPlace(work) {
    if (work.place.id || work.place.tags) return work.place;
    // A backdrop stood instead of the place: the place of its fields was not drawn.
    if (placeOff(work.draft)) return { id: '', tags: '' };
    const place = plain(work.draft?.place) ? work.draft.place : {}, said = text(place.text), pair = work.draft?.en?.place;
    return { id: text(place.id), tags: pair?.from === said && text(pair.to) ? text(pair.to) : hasCyrillic(said) ? '' : said };
}
export function normalizeStudio(value) {
    const studio = plain(value) ? value : {}, draft = plain(studio.draft) ? studio.draft : {};
    const place = plain(draft.place) ? draft.place : {};
    return {
        draft: {
            title: text(draft.title), wish: text(draft.wish), heroes: (Array.isArray(draft.heroes) ? draft.heroes : []).map(normalizeHero),
            place: { id: text(place.id), text: text(place.text) }, backdrop: normalizeBackdrop(draft.backdrop),
            refs: (Array.isArray(draft.refs) ? draft.refs : []).map(normalizeRef).filter(Boolean),
            ratio: STUDIO_RATIOS.some(([key]) => key === draft.ratio) ? draft.ratio : '2:3', view: text(draft.view), autoView: text(draft.autoView), scene: text(draft.scene), directed: text(draft.directed),
            en: normalizeEn(draft.en), auto: normalizeAuto(draft.auto), prompt: normalizePrompt(draft.prompt),
            // The picture these fields have drawn last: the big frame shows it. A new draft has none.
            shown: text(draft.shown),
        },
        works: (Array.isArray(studio.works) ? studio.works : []).map(normalizeWork).filter(Boolean),
    };
}

/**
 * The backdrop of a studio picture becomes the backdrop of a collection: of the one with this `id`, or of a new common one named `name`.
 * As a backdrop typed in the wardrobe: a cover scene invented by the old words is over. The words are hers now, no place stands behind them.
 * Returns the collection; throws when it is gone or there are no words.
 */
export function takeBackdrop(closet, { id = '', text: said = '', english = '', name = '' } = {}) {
    const words = String(said || '').replace(/\s+/g, ' ').trim(), tags = String(english || '').replace(/\s+/g, ' ').trim();
    if (!words) throw new Error('В этой картинке нет слов фона.');
    let item = id ? closet.collections.find(one => one.id === id) : null;
    if (id && !item) throw new Error('Этой коллекции больше нет: выбери другую.');
    if (!item) { item = normalizeCollection({ id: closetId('c'), owner: '', ownerName: '', name: String(name || '').trim() || NEW_COLLECTION, createdAt: Date.now() }); closet.collections.push(item); }
    if (item.coverBackdrop && item.backdrop !== words && item.idea) {
        const idea = item.idea.replace(/\s+/g, ' ').trim();
        item.past = [...(Array.isArray(item.past) ? item.past : []).filter(one => one !== idea), idea];
        item.idea = item.ideaFrom = ''; item.ideaDrawn = false;
    }
    item.backdrop = words; item.backdropEnglish = tags && !hasCyrillic(tags) ? tags : '';
    delete item.place;
    return item;
}

/** The words of one field in tags: English as it is, Russian through the director's translation while it still fits. null: the director is needed. */
export function inTags(words, pair) {
    const said = String(words || '').trim();
    if (!said) return '';
    if (!hasCyrillic(said)) return said;
    return pair && pair.from === said && !hasCyrillic(pair.to) ? pair.to : null;
}

// Tags ------------------------------------------------------------------------

/** "(scar, faint:1.2), freckles" → two tags: a comma in brackets or inside a "1.2::…::" weight belongs to its tag. */
export function splitTags(value) {
    const source = String(value || '').replace(/[\r\n]+/g, ', '), out = [];
    let depth = 0, weight = false, part = '';
    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        if (char === ':' && source[i + 1] === ':') { weight = !weight; part += '::'; i++; continue; }
        if ('([{'.includes(char)) depth++; else if (')]}'.includes(char)) depth = Math.max(0, depth - 1);
        if (char === ',' && !depth && !weight) { out.push(part.trim()); part = ''; } else part += char;
    }
    return [...out, part.trim()].filter(Boolean);
}
/** One list of tags without repeats; «|» would start a new character, so it never stays inside. */
export function joinTags(...parts) {
    const seen = new Set(), out = [];
    for (const tag of parts.flatMap(splitTags)) {
        const clean = tag.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim(), key = clean.toLowerCase();
        if (clean && !seen.has(key)) { seen.add(key); out.push(clean); }
    }
    return out.join(', ');
}

/** What a picture with a young hero must never have: it is taken out of every part of the prompt. */
const ADULT_ONLY = /\b(?:nsfw|nude|naked|nudity|topless|bottomless|nipples?|areolae?|breasts?|cleavage|side ?boob|under ?boob|lingerie|underwear|panties|bra|thong|g-string|sex|sexual|sexy|seductive|erotic|lewd|suggestive|provocative|spread legs|pussy|penis|vagina|genitals?|ass|butt|ass focus|crotch|groin|cum|orgasm|aroused|bondage|fellatio|masturbat\w*|undress\w*|stripping|see-through|skimpy|bikini|swimsuits?|swimwear|leotard|revealing|midriff|navel|thigh focus|wet clothes)\b/i;
export const safeTags = value => splitTags(value).filter(tag => !ADULT_ONLY.test(tag.replace(/_/g, ' '))).join(', ');
export const YOUNG_NEGATIVE = 'nsfw, nude, underwear, sexual, suggestive';
const PLAIN_TOP = 'plain white t-shirt', PLAIN_BOTTOM = 'plain knee-length shorts';
/** A young hero is always dressed: what is left open gets plain clothes, as in the wardrobe. */
// Words that name something worn: without one of them «barefoot, standing» would be a bare hero.
const GARMENT = /\b(?:\w*dress(?:es)?|gown|shirts?|t-shirt|blouse|sweater|jumper|hoodie|jacket|coat|parka|raincoat|cardigan|vest|top|tank top|tunic|kimono|yukata|hanbok|uniform|pajamas|pyjamas|tracksuit|overalls|jumpsuit|romper|onesie|robe|bathrobe|skirt|pants|trousers|jeans|shorts|leggings|suit|outfit|clothes|clothing|costume|armou?r|cloak|cape|poncho|apron|sari|qipao|cheongsam|sundress|hakama|serafuku)\b/i;
export function youngClothes(words) {
    const kept = safeTags(words);
    if (!GARMENT.test(kept)) return joinTags(kept, PLAIN_TOP, PLAIN_BOTTOM);
    const covered = wardrobeCoverage(kept);
    return joinTags(kept, covered.upper === 'uncovered' ? PLAIN_TOP : '', covered.lower === 'uncovered' ? PLAIN_BOTTOM : '');
}

const FRAME_TAGS = Object.freeze({ portrait: 'portrait, close-up', 'upper body': 'upper body', 'cowboy shot': 'cowboy shot', 'full body': 'full body' });
const COUNT = (count, one, many) => count ? (count === 1 ? '1' + one : Math.min(count, 6) + (count >= 6 ? '+' : '') + many) : '';
/**
 * The prompt of the picture. `heroes`: [{ name, subject, looks, wear, pose, young }] with every word already in English.
 * The base is the count, the frame, the scene and the place; every hero is a part of their own after «|».
 */
export function assemblePrompt({ heroes = [], scene = '', place = '', view = '' }) {
    const young = heroes.some(hero => hero.young), clean = value => young ? safeTags(value) : String(value || '');
    const kinds = heroes.map(hero => SUBJECTS.has(hero.subject) ? hero.subject : 'other');
    const count = joinTags(COUNT(kinds.filter(kind => kind === 'girl').length, 'girl', 'girls'), COUNT(kinds.filter(kind => kind === 'boy').length, 'boy', 'boys'), COUNT(kinds.filter(kind => kind === 'other').length, 'other', 'others'));
    const base = joinTags(count, FRAME_TAGS[view] || '', clean(scene), clean(place));
    const people = heroes.map((hero, index) => ({
        name: hero.name,
        // `body`: the bare body of a grown-up hero, after the clothes it is seen under. A young hero never gets one.
        text: joinTags(kinds[index], clean(hero.looks), hero.young ? youngClothes(hero.wear) : clean(hero.wear), hero.young ? '' : clean(hero.body), clean(hero.pose)),
    }));
    return { base, people, negative: young ? YOUNG_NEGATIVE : '' };
}
/** The text NovelAI gets: the base, then every hero after «|». */
export const promptText = prompt => [prompt?.base || '', ...(prompt?.people || []).map(one => one.text)].map(part => part.trim()).filter((part, index) => part || index === 0).join(' | ');

// The vision model ---------------------------------------------------------------

const ROLE_WORDS = { scene: 'THE WHOLE PICTURE', place: 'THE PLACE', poses: 'THE POSES', outfit: 'THE OUTFIT', looks: 'THE LOOKS' };
/** The question about one reference. `prompt`: the instruction of «Все промпты», `who`: the hero the outfit or looks belong to. */
export function referenceMessages({ prompt, src, role, who = '' }) {
    const task = 'This image is marked as: ' + ROLE_WORDS[role] + (who ? ' of ' + who : '') + '.';
    return [{ role: 'user', content: [{ type: 'text', text: String(prompt || '').replace(/\{\{role\}\}/g, ROLE_WORDS[role]) + '\n\n' + task }, { type: 'image_url', image_url: { url: src } }] }];
}
/** The answer of the vision model as one list of tags, without a preface, quotes or a list of lines. */
export function referenceTags(raw) {
    const body = String(raw || '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').replace(/```[a-z]*|```/gi, ' ');
    const lines = body.split(/\r?\n/).map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^\s*(?:tags?|answer|prompt)\s*:\s*/i, '').trim()).filter(Boolean);
    return joinTags(lines.join(', ').replace(/^["'«]+|["'»]+$/g, '').replace(/_/g, ' '));
}

// The director -------------------------------------------------------------------

const quoted = value => '"' + String(value || '').replace(/\s+/g, ' ').trim() + '"';
/**
 * The brief for the director. Everything is told as it is: what the player filled, what is empty, what may be picked.
 * `heroes`: [{ name, card: true when from the library, subject, young, outfit (name of the chosen outfit), outfits: [names], looks, wear, pose }].
 */
export function directorBrief({ wish = '', title = '', heroes = [], place = null, places = [], library = [], refs = [], view = '', backdrop = null, placeOff = false }) {
    const lines = ['WISH OF THE PLAYER: ' + (wish.trim() ? quoted(wish) : '(empty)')];
    // Told here, not only in the instruction: a title is asked for even of an instruction the player has rewritten.
    lines.push('TITLE: ' + (title.trim() ? quoted(title) + ' (the player named the picture: give the same title back)' : '(empty: give "title", a short name of the picture in 2–6 words, in the language of the wish; Russian when the wish is Russian or empty)'));
    lines.push('FRAME: ' + (view ? view + ' (chosen by the player)' : '(empty: choose portrait, upper body, cowboy shot or full body, or leave it empty)'));
    if (backdrop) lines.push('BACKDROP: chosen by the player from a wardrobe collection: ' + (backdrop.english ? backdrop.english : quoted(backdrop.said) + ' (give its translation into tags as "backdrop")'));
    if (placeOff) lines.push('PLACE: (not used: the backdrop stands instead of a place; leave place empty)');
    else if (place?.name) lines.push('PLACE: chosen by the player: ' + quoted(place.name) + (place.words ? ', ' + place.words : place.said ? ', described as ' + quoted(place.said) + ' (give its translation as place.tags)' : ''));
    else if (place?.text) lines.push('PLACE: the player wrote: ' + quoted(place.text));
    else lines.push('PLACE: (empty)' + (places.length ? '. Places the player has, pick one by its exact name only if it fits: ' + places.map(quoted).join('; ') : ''));
    if (library.length) lines.push('LIBRARY: people with ready cards, add one by the exact name only if the wish names them: ' + library.map(quoted).join('; '));
    lines.push('HEROES:' + (heroes.length ? '' : ' (none yet)'));
    heroes.forEach((hero, index) => {
        const field = (label, value) => label + ': ' + (value ? quoted(value) : '(empty)');
        const parts = [(index + 1) + '. ' + (hero.card ? 'From the library' : 'Own hero') + ' ' + (hero.name ? quoted(hero.name) : '(no name)') + (hero.subject ? ', ' + hero.subject : '') + (hero.young ? ', YOUNG' : '')];
        if (!hero.card) parts.push(field('looks', hero.looks));
        if (hero.outfit) parts.push('outfit: chosen from the wardrobe');
        else parts.push(field('wear', hero.wear) + (hero.outfits?.length ? '. Outfits of the wardrobe you may pick by exact name: ' + hero.outfits.map(quoted).join('; ') : ''));
        parts.push(field('pose', hero.pose));
        lines.push(parts.join('; '));
    });
    const seen = refs.filter(ref => ref.tags);
    if (seen.length) {
        lines.push('REFERENCES, already described by a vision model:');
        for (const ref of seen) lines.push('- ' + ROLE_WORDS[ref.role].toLowerCase() + (ref.who ? ' of ' + quoted(ref.who) : '') + ': ' + ref.tags);
    }
    return lines.join('\n');
}
export function directorMessages({ prompt, brief }) {
    return [{ role: 'system', content: String(prompt || '') }, { role: 'user', content: brief }];
}
const word = value => typeof value === 'string' ? value.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() : '';
/** The answer of the director, or null when it is not the JSON it was asked for. */
export function parseDirector(candidates) {
    for (const candidate of candidates) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!plain(data)) continue;
        const heroes = (Array.isArray(data.heroes) ? data.heroes : []).filter(plain).map((hero, index) => ({
            n: Number.isInteger(hero.n) && hero.n > 0 ? hero.n : index + 1, pick: word(hero.pick), name: word(hero.name),
            type: SUBJECTS.has(word(hero.type).toLowerCase()) ? word(hero.type).toLowerCase() : '', young: hero.young === true,
            looks: word(hero.looks), outfit: word(hero.outfit), wear: word(hero.wear), pose: word(hero.pose),
        }));
        const place = plain(data.place) ? data.place : { tags: data.place };
        // The title is words for the player, not tags: the underscores stay.
        const title = typeof data.title === 'string' ? data.title.replace(/\s+/g, ' ').trim().replace(/^["«„“]+|["»“”]+$/g, '').trim() : '';
        return { view: Object.hasOwn(FRAME_TAGS, word(data.view)) ? word(data.view) : '', scene: word(data.scene), title, backdrop: word(data.backdrop), place: { pick: word(place.pick), tags: word(place.tags) }, heroes };
    }
    return null;
}
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/**
 * The director's answer laid into the draft: it fills what is empty and translates what the player wrote in Russian.
 * The player's own choices are never replaced. `library`: [{ card, version, name, aliases, subject }], `outfitsOf(hero)`: [{ id, name }], `places`: [{ id, name }].
 */
export function mergeDirector(draft, answer, { library = [], outfitsOf = () => [], places = [], placeSaid = '' } = {}) {
    const next = structuredClone(draft);
    // A field the director filled himself and nobody touched since is empty for him: a new wish gets a new pose, not the old one.
    const translate = (owner, key, said, english) => {
        if (!english || hasCyrillic(english)) return;
        const words = String(said || '').trim();
        if (!words || owner.auto?.[key] === words) { owner.auto = { ...owner.auto, [key]: english.trim() }; return 'fill'; }
        if (hasCyrillic(said)) owner.en[key] = { from: words, to: english };
    };
    next.scene = answer.scene || next.scene;
    if (!next.view && answer.view) next.autoView = answer.view;
    // The name: hers stays; an empty one, or one he gave himself and nobody changed, takes his.
    const title = String(next.title || '').trim();
    if (answer.title && (!title || next.auto?.title === title)) { next.title = answer.title; next.auto = { ...next.auto, title: answer.title }; }
    // Her words of the backdrop in Russian: their translation, beside the words it was made of. The collection itself is not touched.
    const behind = String(next.backdrop?.text || '').trim();
    if (behind && hasCyrillic(behind) && answer.backdrop && !hasCyrillic(answer.backdrop)) next.en.backdrop = { from: behind, to: answer.backdrop };
    // The place: the player's one stays; an empty one takes the pick, then the words. Not while a backdrop stands instead of it.
    // A chosen place described in Russian: its translation is kept beside the words it was made of.
    if (next.place.id && placeSaid && answer.place.tags && !hasCyrillic(answer.place.tags)) next.en.placeCard = { from: String(placeSaid).trim(), to: answer.place.tags };
    if (!next.place.id && !placeOff(next)) {
        const picked = answer.place.pick && places.find(place => same(place.name, answer.place.pick));
        if (!next.place.text.trim() && picked) next.place.id = picked.id;
        else if (translate(next, 'place', next.place.text, answer.place.tags) === 'fill' && !next.refs.some(ref => ref.role === 'place')) next.place.text = answer.place.tags;
    }
    for (const told of answer.heroes) {
        let hero = next.heroes[told.n - 1];
        if (!hero) {
            // A new hero the wish names: from the library when the name is there.
            const known = told.pick && library.find(person => same(person.name, told.pick) || (person.aliases || []).some(alias => same(alias, told.pick)));
            if (!told.pick && !told.name && !told.looks) continue;
            hero = { ...blankHero(), ...(known ? { card: known.card, version: known.version || 'main', name: known.name } : { name: told.name || told.pick }) };
            next.heroes.push(hero);
        }
        if (!hero.card) {
            if (!hero.subject && told.type) hero.subject = told.type;
            if (translate(hero, 'looks', hero.looks, told.looks) === 'fill') hero.looks = told.looks;
            if (!hero.name && told.name) hero.name = told.name;
        }
        if (told.young) hero.young = true;
        if (!hero.outfit && !hero.wear.trim() && told.outfit) {
            const outfit = outfitsOf(hero).find(item => same(item.name, told.outfit));
            if (outfit) hero.outfit = outfit.id;
        }
        if (!hero.outfit && !next.refs.some(ref => ref.role === 'outfit' && ref.hero === hero.id) && translate(hero, 'wear', hero.wear, told.wear) === 'fill') hero.wear = told.wear;
        if (translate(hero, 'pose', hero.pose, told.pose) === 'fill') hero.pose = told.pose;
    }
    return next;
}
/** Whether this hero is young: their card, their own words or the director's word. */
export const youngHero = (hero, cardBase = '') => hero.young === true || isYoung(cardBase) || isYoung(hero.looks);

/** What the director has to see again when it changes: the wish and the references he alone can read. */
export const directorKey = draft => JSON.stringify([draft.wish.trim(), draft.refs.filter(ref => ref.role === 'scene' || ref.role === 'poses').map(ref => [ref.id, ref.role, ref.tags])]);
/** Everything the prompt is made of: when it changes, the prompt is made again. */
export const draftSignature = draft => JSON.stringify([
    draft.heroes.map(hero => [hero.card, hero.version, hero.name, hero.subject, hero.looks, hero.outfit, hero.wear, hero.pose, hero.young, hero.en, ...(hero.off?.length ? [hero.off] : [])]),
    draft.place, draft.en, draft.refs.map(ref => [ref.id, ref.role, ref.hero, ref.tags]), draft.view, draft.autoView, draft.scene,
    // Only when there is one: the fields of the pictures drawn before it keep their signature, and their stacks.
    ...(draft.backdrop ? [[draft.backdrop.text, draft.backdrop.english, draft.backdrop.from, draft.backdrop.withPlace]] : []),
]);
