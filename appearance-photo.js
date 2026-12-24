// Permanent appearance from a photo: the request, the answer, and how the chosen lines get into a card.
// Pure rules apart from the one request: no DOM, no SillyTavern globals, nothing is saved here.
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { askVision, jsonCandidates } from './wardrobe-vision.js';
import { answerWasCut } from './text-api.js';
import { normalizeAppearanceCatalog, normalizeSkinTags, parseBaseTags } from './appearance-board.js';
import { hasConfiguredAppearanceViews, normalizeAppearanceRanges, normalizeAppearanceSelections } from './appearance-visibility.js';
import { readStoredRegionAssignments } from './appearance-mode-state.js';
import { NESS_APPEARANCE_ALWAYS, NESS_APPEARANCE_PRESETS } from './shared-data.js';

const HEAD = ['head', 'upper_front', 'upper_back', 'full_front', 'full_back'];
const BODY = ['upper_front', 'upper_back', 'full_front', 'full_back'];
/** What the model may name. views: camera angles that show it. */
export const PARTS = {
    person: { title: 'Общее', views: [NESS_APPEARANCE_ALWAYS] },
    skin: { title: 'Кожа', views: [NESS_APPEARANCE_ALWAYS] },
    face: { title: 'Лицо', views: ['face', 'head', 'upper_front', 'full_front'] },
    hair: { title: 'Волосы', views: HEAD },
    hairstyle: { title: 'Причёска на фото', views: HEAD },
    body: { title: 'Фигура', views: BODY },
    feature: { title: 'Особенности', views: BODY },
    mark: { title: 'Приметы', views: [] },
};
/** Where a tattoo, a scar or an unusual feature is. `skin`: clothes usually hide it. */
export const PLACES = {
    head: { views: HEAD }, face: { views: PARTS.face.views }, neck: { views: ['upper_front', 'full_front'] }, hands: { views: ['arms', ...BODY] },
    chest: { skin: ['upper_front'] }, belly: { skin: ['upper_front'] }, back: { skin: ['upper_back'] },
    arms: { skin: ['arms', 'upper_front', 'upper_back'] }, hips: { skin: ['lower_front', 'lower_back'] }, legs: { skin: ['legs', 'lower_front', 'lower_back'] },
};
export const UNDER_CLOTHES = 'Под одеждой';

/** Always added after the instruction the user may edit: the card reads the answer by this form. */
const ANSWER_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"subject":"girl","items":[{"part":"hair","where":"","tag":"long wavy ash brown hair","text":"long ash brown hair falling in loose waves to the middle of the back","ru":"длинные пепельно-русые волны"}]}',
    'subject: girl for a female person, boy for a male person, other when it is unclear or not a human.',
    'part: one of ' + Object.keys(PARTS).join(', ') + '. person = apparent age, height, general impression; skin = tone and undertone of the whole skin; hair = colour, length, texture, volume, parting, fringe; hairstyle = only how the hair is arranged right now (braid, bun, ponytail); body = build and proportions; feature = ears, horns, wings, tail and the like; mark = one tattoo, scar, mole, birthmark or piercing on the body.',
    'where: for mark and feature only, one of ' + Object.keys(PLACES).join(', ') + '. Otherwise an empty string.',
    'tag: one short English image tag.',
    'text: the same detail as one full English phrase, exact enough to draw from.',
    'ru: the same detail in Russian, short.',
    'One detail per item: eye colour and eye shape are two items. No commas, semicolons, brackets or vertical bars inside tag and text: join with "and". Do not use the words no, not, without, or. Put the most noticeable first within each part.',
].join('\n');

export function appearanceMessages(imageDataUrl, hint = '', prompt = '') {
    const note = String(hint || '').trim();
    return [{ role: 'user', content: [
        { type: 'text', text: (String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.appearance_photo) + '\n\n' + ANSWER_FORMAT + (note ? '\nThe user adds: ' + note : '') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
    ] }];
}

/** One line of a card: commas divide tags there, and | ; [[ ]] {{ }} divide the prompt of a picture. */
export const cardLine = value => String(value ?? '').replace(/[,;|\r\n]+/g, ' ').replace(/\[\[|\]\]|\{\{|\}\}/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.:-]+|[\s.:-]+$/g, '').trim();
/** The same tag in any spelling: black_hair, black hair, {black hair}, (black hair:1.2). Only for comparing, never written anywhere. */
export const sameTag = value => cardLine(value).normalize('NFKC').toLowerCase().replace(/[+-]?\d+(?:\.\d+)?::|::/g, ' ').replace(/:\s*\d+(?:\.\d+)?\s*(?=\))/g, ' ')
    .replace(/[{}[\]()\\]/g, ' ').replace(/(\p{L})-(?=\p{L})/gu, '$1 ').replace(/[_\s]+/g, ' ').trim();
const same = sameTag;
/** What is worn has its own place, the wardrobe. A model that names it anyway gets no tick. */
const WORN = /\b(?:wearing|wears|dressed|shirt|blouse|dress|skirt|jacket|coat|sweater|hoodie|trousers|jeans|pants|shorts|shoes|boots|hat|cap|glasses|sunglasses|earrings?|necklace|choker|bracelet|ring|watch|scarf|gloves|tie|lipstick|eyeliner|mascara|make-?up|nail polish)\b/i;
/** A piercing belongs to the face, an earring is an accessory. */
const PIERCING = /pierc|\b(?:nose|lip|eyebrow|septum|navel|belly button) (?:ring|stud)/i;
const worn = (tag, text) => /earring/i.test(tag) || WORN.test(tag) && !PIERCING.test(tag + ' ' + text);
/** Intimate anatomy is never taken from a photo, whatever the model answers. */
const INTIMATE = /\b(?:nipples?|areol\w*|breasts?|bust|boobs?|tits?|cleavage|underboob|sideboob|buttocks?|butt|ass|anus|genital\w*|groin|crotch|pubic|vulva|labia|penis|testic\w*)\b/i;

/** Returns { subject, items: [{ id, section, part, tag, text, ru, on, views, skin }] } or throws a message that is safe to show. */
export function parseAppearance(raw) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!data || !Array.isArray(data.items)) continue;
        const items = [], seen = new Set();
        for (const row of data.items) {
            const tag = cardLine(row?.tag || row?.text), text = cardLine(row?.text || row?.tag);
            if (!tag || !/\p{L}{2}/u.test(tag) || seen.has(same(tag)) || INTIMATE.test(tag + ' ' + text)) continue;
            seen.add(same(tag));
            const named = String(row.part || '').trim().toLowerCase(), part = Object.hasOwn(PARTS, named) ? named : 'person';
            const spot = String(row.where || '').trim().toLowerCase(), place = ['mark', 'feature'].includes(part) && Object.hasOwn(PLACES, spot) ? PLACES[spot] : null;
            // A mark somewhere unnamed: better under the clothes than on every portrait.
            const skin = place?.skin && part === 'mark' ? place.skin : part === 'mark' && !place ? [NESS_APPEARANCE_ALWAYS] : null;
            const views = skin ? [] : place?.views || PARTS[part].views;
            items.push({ id: 'p' + (items.length + 1), part, section: skin ? UNDER_CLOTHES : PARTS[part].title, tag, text, ru: String(row.ru ?? '').replace(/\s+/g, ' ').trim(), on: part !== 'hairstyle' && !worn(tag, text), views, skin });
        }
        if (!items.length) throw new Error('Модель не увидела на фото человека. Попробуй другой кадр: лицо и волосы должны быть видны.');
        const order = [...Object.values(PARTS).map(part => part.title), UNDER_CLOTHES];
        const subject = String(data.subject || '').trim().toLowerCase();
        return { subject: ['girl', 'boy', 'other'].includes(subject) ? subject : '', items: items.sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section)) };
    }
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не описанием внешности' + (answer ? ': «' + answer.slice(0, 140) + (answer.length > 140 ? '…' : '') + '»' : '') + '. Проверь, что она умеет смотреть картинки.');
}

export async function describePerson({ imageDataUrl, hint = '', prompt = '', ...ask }) {
    const since = Date.now(), answer = await askVision({ messages: appearanceMessages(imageDataUrl, hint, prompt), ...ask });
    try { return parseAppearance(answer); }
    catch (error) { throw answerWasCut(since) ? new Error('Ответ модели оборвался на лимите токенов, поэтому описание не прочиталось. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ» или то же поле в настройках гардероба.') : error; }
}

/** Every line that already stands in the card, to mark repeats in the list. */
export function knownLines(entry) {
    return new Set([...parseBaseTags(entry?.base || ''), ...normalizeSkinTags(entry?.appearanceSkin).tags].map(tag => same(tag.text)));
}
export const lineOf = (item, format) => format === 'prose' ? item.text : item.tag;
export const isKnown = (known, item) => known.has(same(item.tag)) || known.has(same(item.text));

const freeId = (prefix, taken) => { let n = taken.size + 1; while (taken.has(prefix + n)) n++; taken.add(prefix + n); return prefix + n; };

/**
 * A new entry with the picked lines added after everything that is there. Nothing is rewritten.
 * An empty card gets headings and camera angles. A card whose angles were never set keeps working
 * as before: all of its text goes into every picture, and so do the new lines.
 */
export function addAppearance(entry, picked, { format = 'tags', title = 'С фото' } = {}) {
    const next = structuredClone(entry), known = knownLines(entry);
    const old = String(entry.base || '').replace(/[,;\s]+$/, ''), empty = !old;
    if (empty) next.appearanceFormat = format === 'prose' ? 'prose' : 'tags';
    const fresh = picked.filter(item => !isKnown(known, item)), lines = [];
    const visible = fresh.filter(item => !item.skin), hidden = fresh.filter(item => item.skin);

    const skin = normalizeSkinTags(entry.appearanceSkin), skinIds = new Set(skin.tags.map(tag => tag.id));
    for (const item of hidden) {
        const id = freeId('s', skinIds);
        skin.tags.push({ id, text: lineOf(item, format), section: '' });
        for (const part of item.skin) (skin.selections[part] ||= []).push(id);
    }

    let base = old;
    const prose = next.appearanceFormat === 'prose';
    for (const item of visible) {
        // A sentence follows a sentence without a comma.
        const text = lineOf(item, format), glue = !base ? '' : prose && /[.!?…]$/.test(base) ? ' ' : ', ', start = base.length + glue.length;
        base += glue + text;
        lines.push({ item, range: { start, end: start + text.length, text } });
    }
    // The text of a card may not be empty: a photo with nothing but tattoos on it still gives a card.
    if (!base && hidden.length) return addAppearance(entry, picked.map(item => ({ ...item, skin: null, views: item.skin ? BODY : item.views })), { format, title });
    next.base = base;

    const catalog = normalizeAppearanceCatalog(entry.appearanceCatalog, entry.base || '', entry.appearanceSkin, readStoredRegionAssignments(entry), entry.appearanceSections);
    const board = catalog.modes.base, tagIds = new Set(board.tags.map(tag => tag.id)), headings = new Set(board.sections.map(section => section.id));
    let heading = '';
    for (const { item, range } of lines) {
        const wanted = empty ? item.section : title;
        if (wanted !== heading) { board.sections.push({ id: freeId('photo', headings), title: wanted, before: board.tags.length }); heading = wanted; }
        // The board shows what stands between commas.
        for (const { text } of parseBaseTags(range.text)) board.tags.push({ id: freeId('b', tagIds), text });
    }
    const skinBoard = catalog.modes.skin, onBoard = new Set(skinBoard.tags.map(tag => tag.id));
    for (const tag of skin.tags) if (!onBoard.has(tag.id)) skinBoard.tags.push({ id: tag.id, text: tag.text });
    next.appearanceCatalog = catalog;
    if (hidden.length) next.appearanceSkin = skin;

    if (lines.length && (empty || hasConfiguredAppearanceViews(entry))) {
        const ranges = normalizeAppearanceRanges(base, entry.appearanceRanges), selections = structuredClone(entry.appearanceSelections || {});
        for (const { item, range } of lines) for (const view of item.views) {
            // An angle the user has never touched is filled by regions of the body. The first own line must not switch them off.
            const preset = NESS_APPEARANCE_PRESETS[view];
            selections[view] ||= preset ? ranges.filter(row => preset.regions.includes(row.region) && (row.view === 'any' || row.view === preset.view)) : [];
            selections[view].push({ ...range });
        }
        next.appearanceSelections = normalizeAppearanceSelections(base, selections);
    }
    return next;
}
