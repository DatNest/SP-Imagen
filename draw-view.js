// «Ракурс» of a wardrobe picture: how much of the person it shows, and which words of the card go with it.
// The names are the ones of «Кадр» in the preparation window, so the same word means the same crop everywhere.
import { hasConfiguredAppearanceViews, visibleAppearanceRanges } from './appearance-visibility.js';
import { FRAMES, frameWardrobe } from './frame-clothing.js';
import { frameFigure } from './frame-picker.js';
import { withAutoRegionAssignments } from './appearance-mode-state.js';
import { prepareBodyAppearance } from './legacy-body-migration.js';
import { restyleEntry } from './wardrobe-hair.js';
import { isPaint } from './wardrobe-paint.js';

/** [frame, name, crop of the small figure, what it shows]. '' is «Авто». */
export const DRAW_VIEWS = Object.freeze([
    ['', 'Авто', '0 0 90 120', 'Ракурс выбирается сам.'],
    ['portrait', 'Портрет', '29 3 32 42.7', 'Лицо и плечи.'],
    ['upper body', 'По пояс', '21 2 48 64', 'От пояса и выше.'],
    ['cowboy shot', 'По бедро', '11.6 1 66.8 89', 'До середины бедра, без обуви.'],
    ['full body', 'В рост', '0 0 90 120', 'Вся фигура, с головы до обуви.'],
]);
export const isDrawView = value => typeof value === 'string' && value !== '' && Object.hasOwn(FRAMES, value);
/** The words for the artist at the start of the picture. */
export const FRAME_WORDS = Object.freeze({ portrait: 'portrait, close-up, ', 'upper body': 'upper body, ', 'cowboy shot': 'cowboy shot, standing, ', 'full body': 'full body, standing, ' });
// Our words named the crop and not the camera, so the style chose it: from above the head is huge and the shoes are tiny.
/** The camera of a picture of clothes, in the words of the author: without the bent perspective a style may bring. */
const NOT_BENT = '-3::foreshortening, dynamic camera angle, bird eye view, worm eye view, dramatic camera angle::, ';
const CAMERA = /\b(?:from (?:above|below)|bird'?s?[- ]eye|worm'?s?[- ]eye|foreshorten\w*|fish-?eye|(?:dynamic|dramatic|dutch|high|low)(?: camera)?[- ]angle)\b/i;
/** `said`: the backdrop. When the player asks for an angle there, these words are stronger than ours. */
export const straight = (said = '') => CAMERA.test(String(said).replace(/_/g, ' ')) ? '' : NOT_BENT;
/** The same for an artist that does not know the weights of NovelAI. */
export const plainStraight = prompt => String(prompt).replace(straight().replace(/, $/, ''), 'eye level view, natural proportions');
/** Nobody on the picture, chosen by the player on real ones instead of "no humans". A mannequin does have a body and hands. */
export const NOBODY = '-9::face, body, hands::', NO_FACE = '-9::face::';
/** The opening for a dressed person, chosen by the author on real pictures: "1boy, full body, character showcase, solo, standalone". */
export const showcase = (subject, frame) => (subject && subject !== 'other' ? '1' + subject + ', ' : '') + frame + ', character showcase, solo, standalone, ';
/** Which angle of «Ракурсы» in the card is seen: [from the front, from behind]. */
const PRESETS = Object.freeze({ portrait: ['head', 'upper_back'], 'upper body': ['upper_front', 'upper_back'], 'cowboy shot': ['full_front', 'full_back'], 'full body': ['full_front', 'full_back'] });

// The pieces are in the words of the player, often Russian: a Russian word has no \b in JS, so it stands apart.
const FEET = /\b(?:boots?|booties|shoes?|sneakers?|trainers|heels|sandals?|slippers?|loafers?|flats|pumps|stilettos?|mules|clogs|stockings?|thigh[- ]highs?|pantyhose|tights|fishnets|socks?|leg ?warmers?|garters?)\b|ботин|туфл|кроссов|кеды|сапог|сандал|босонож|тапоч|шл[её]пан|лофер|мокасин|балетк|чулк|колготк|носк|гольф|гетр|подвязк/i;
const FLOOR_LONG = /\b(?:maxi|floor[- ]length|ankle[- ]length|full[- ]length|long (?:dress|skirt|gown|coat|robe|cloak|cape)|gowns?|robes?|kimono|yukata|hanfu|trench ?coat|overcoat|cloak)\b|макси|в пол(?![а-яё])|до пола|до пят|длинн[а-яё]* (?:плать|юбк|пальт|халат|плащ|сарафан)|халат|кимоно|мантия|плащ|тренч/i;
const LOWER = /\b(?:panties|briefs|boxers?|thong|underwear|knickers|shorts|bottoms?|skirts?|trousers|pants|jeans|leggings)\b|трус|стринг|шорт|юбк|брюк|штан|джинс|леггин|лосин/i;

/**
 * «Авто» for clothes: the picture is as tall as the lowest thing that is worn.
 * Shoes or anything down to the floor: the whole figure. A skirt or trousers without shoes: to the thighs. Only a top, a hat or jewellery: to the waist.
 * `bare`: the words for a bare body, "nude" needs the whole figure, "bottomless" the hips.
 * Only make-up, hair, nails or a tattoo of the table: '', the place of the thing chooses, as before.
 */
export function autoFrame(pieces, bare = '') {
    const clothes = (pieces || []).filter(piece => piece && !isPaint(piece)), text = piece => String(piece.text || '').replace(/_/g, ' ');
    if (!clothes.length) return '';
    if (/\bnude\b/i.test(bare) || clothes.some(piece => piece.slot === 'shoes' || FEET.test(text(piece)) || FLOOR_LONG.test(text(piece)))) return 'full body';
    if (/\bbottomless\b/i.test(bare) || clothes.some(piece => ['full', 'bottom', 'outer'].includes(piece.slot) || piece.slot === 'under' && LOWER.test(text(piece)))) return 'cowboy shot';
    return 'upper body';
}
/** Why «Авто» chose so: one short line under the pill. */
export function autoReason(frame, hair = false) {
    if (hair) return { 'full body': 'волосы ниже пояса, видны целиком', 'upper body': 'длинные волосы, ниже плеч', portrait: 'короткие волосы или причёска наверх' }[frame] || '';
    return { 'full body': 'в образе есть обувь или длинный подол', 'cowboy shot': 'обуви нет, ниже колен рисовать нечего', 'upper body': 'только верх и украшения' }[frame] || '';
}
/** «Авто» for a hairstyle, by the length that hairLength() gives. */
export const hairFrame = length => ({ floor: 'full body', long: 'upper body' })[length] || 'portrait';

// Hands, fingers and what is on them go to the artist only where the hands are seen: a portrait leaves them out, unless it shows the nails.
const HANDS = /\b(?:hands?|fingers?|palms?|knuckles?|wrists?|forearms?|arms?|fingernails?)\b|(?<![а-яё])(?:рук(?!ав)|кист[ьи]|пальц|ладон|костяш|запяст|предплеч)/i;
const sentences = text => String(text || '').split(/(?<=[.!?…])\s+/).map(part => part.trim()).filter(Boolean);
// A bracket or a weight holds several tags as one: "{green eyes, slender hands}", "1.3::scarred palms, long fingers::".
function topTags(text) {
    const said = String(text || ''), out = [];
    let depth = 0, weight = false, from = 0;
    for (let at = 0; at < said.length; at++) {
        const char = said[at];
        if (char === ':' && said[at + 1] === ':') { weight = !weight; at++; }
        else if ('{[('.includes(char)) depth++;
        else if ('}])'.includes(char)) depth = Math.max(0, depth - 1);
        else if (char === ',' && !depth && !weight) { out.push(said.slice(from, at)); from = at + 1; }
    }
    out.push(said.slice(from));
    return out.map(part => part.trim()).filter(Boolean);
}
/** The tags about the hands (`hands`) or all the others. A group keeps its bracket or weight around what is left of it, so it never stays open. */
function sortTags(text, hands) {
    return topTags(text).map(tag => {
        if (!HANDS.test(tag)) return hands ? '' : tag;
        if (!tag.includes(',')) return hands ? tag : '';
        const open = tag.match(/^(?:-?[\d.]+::|[{[(]+)/)?.[0] || '', close = tag.slice(open.length).match(/(?:::|[}\])]+)$/)?.[0] || '';
        const parts = tag.slice(open.length, tag.length - close.length).split(',').map(part => part.trim()).filter(part => part && HANDS.test(part) === hands);
        return parts.length ? open + parts.join(', ') + close : '';
    }).filter(Boolean).join(', ');
}
/** A description without its words about the hands: tags one by one, prose by sentences. */
export function withoutHands(text, prose = false) {
    return prose ? sentences(text).filter(part => !HANDS.test(part)).join(' ') : sortTags(text, false);
}
/** The words of the card about the hands, for a portrait with the nails: «Только руки» of «Ракурсы», otherwise the words of the description that speak of hands. */
export function handWords(card) {
    if (!card?.base) return '';
    const prose = card.appearanceFormat === 'prose';
    if (hasConfiguredAppearanceViews(card)) {
        const parts = visibleAppearanceRanges(card.appearanceRanges || [], 'arms', card.appearanceSelections || {}, false)
            .map(range => String(range.text || '').replace(/[|\r\n]+/g, ' ').trim().replace(/[,;]+$/, '')).filter(Boolean);
        if (parts.length) return parts.join(prose ? ' ' : ', ');
    }
    const said = String(card.base).replace(/[|\r\n]+/g, ' ');
    return prose ? sentences(said).filter(part => HANDS.test(part)).join(' ') : sortTags(said, true);
}

/**
 * The words of the card for this crop, as the chat gives them: only the tags of the angle in «Ракурсы» and those of «Всегда».
 * `worn`: the pieces on the person, a hairstyle of the wardrobe takes the place of the one in the card, as in the chat.
 * null: the card has no angles of its own, the caller keeps the whole description.
 */
export function cardLook(card, frame, behind = false, worn = []) {
    const sides = PRESETS[frame];
    return angleLook(card, behind === 'both' ? sides : sides?.[behind ? 1 : 0], worn);
}
/** The ranges of several angles as one text: what two of them share is said once, in the order of the card. */
function joinRanges(lists, base) {
    const out = [], seen = new Set();
    for (const range of lists.flat().sort((a, b) => a.start - b.start || b.end - a.end)) {
        const last = out.at(-1);
        if (last && range.start < last.end) { if (range.end > last.end) { last.end = range.end; last.text = base.slice(last.start, last.end); } continue; }
        const key = String(range.text || '').normalize('NFKC').trim().replace(/[_\s]+/g, ' ').toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key); out.push({ ...range });
    }
    return out;
}
/**
 * The words of one angle of the library: 'face', 'head', 'upper_front'… null: this card has no angles of its own.
 * Several angles at once (`['upper_front', 'upper_back']`): a backless dress shows the back the card describes.
 */
export function angleLook(card, preset, worn = []) {
    const presets = (Array.isArray(preset) ? preset : [preset]).filter(Boolean);
    if (!presets.length || !card?.base || !hasConfiguredAppearanceViews(card)) return null;
    let entry;
    try { entry = restyleEntry(withAutoRegionAssignments(prepareBodyAppearance(card)), worn); } catch { return null; }
    if (!entry?.base) return null;
    const lists = presets.map(one => visibleAppearanceRanges(entry.appearanceRanges || [], one, entry.appearanceSelections || {}, true));
    const parts = (lists.length > 1 ? joinRanges(lists, String(entry.base)) : lists[0])
        .map(range => String(range.text || '').replace(/[|\r\n]+/g, ' ').trim().replace(/[,;]+$/, '')).filter(Boolean);
    if (entry.appearanceFormat !== 'prose') return parts.join(', ');
    return parts.reduce((text, part) => text ? text + (/[.,;:!?…]$/.test(text) ? ' ' : ', ') + part : part, '').replace(/[.,;!?\s]+$/, '');
}
const EYES = /^(?!.*hair)[\s\w-]*[\s_]eyes\s*$/i;
/** The eyes in the words turn the head to the viewer. Only a tag of its own goes, a sentence stays as it is. */
export const eyeless = appearance => String(appearance || '').split(',').filter(part => !EYES.test(part)).join(',').trim();
/** Clothes outside the crop leave the words: shoes are not seen on a picture to the thighs, and the artist would step back to show them. */
export function frameClothes(text, frame) {
    const view = FRAMES[frame]?.view;
    return frame && frame !== 'full body' && view ? frameWardrobe(text, view) : String(text || '');
}

const SVG = 'http://www.w3.org/2000/svg';
let serial = 0;
/**
 * The pill «Ракурс: …» with its list. `auto`: the frame «Авто» would take now and why, or null where there is nothing to choose by.
 * `pick(value)` is called with '' or a name of FRAMES. `note`: what is added under the pill for a chosen crop.
 */
export function createViewPill(document, { value = '', auto = null, pick, key = 'draw-view', note = '' } = {}) {
    const current = isDrawView(value) ? value : '', id = 'spw-view-' + ++serial;
    const root = document.createElement('div'), pill = document.createElement('button'), list = document.createElement('div'), hint = document.createElement('small');
    root.className = 'spw-view';
    pill.type = 'button'; pill.className = 'spw-view-pill'; pill.dataset.key = key;
    pill.setAttribute('aria-haspopup', 'listbox'); pill.setAttribute('aria-expanded', 'false'); pill.setAttribute('aria-controls', id);
    const name = value => DRAW_VIEWS.find(([frame]) => frame === value)?.[1] || '';
    const shown = current || auto?.frame || '';
    const label = document.createElement('span'); label.className = 'spw-view-key'; label.textContent = 'Ракурс:';
    const chosen = document.createElement('b'); chosen.textContent = current ? name(current) : 'Авто' + (shown ? ' · ' + name(shown).toLowerCase() : '');
    const chevron = document.createElementNS(SVG, 'svg');
    for (const [attr, val] of [['viewBox', '0 0 24 24'], ['aria-hidden', 'true'], ['focusable', 'false'], ['class', 'spw-view-chevron']]) chevron.setAttribute(attr, val);
    const path = document.createElementNS(SVG, 'path'); path.setAttribute('d', 'm6 9.5 6 6 6-6'); chevron.append(path);
    pill.append(label, chosen, chevron);
    list.id = id; list.className = 'spw-view-list'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Ракурс картинки'); list.hidden = true;
    const options = DRAW_VIEWS.map(([frame, title, box, text]) => {
        const option = document.createElement('button'), view = document.createElement('span'), words = document.createElement('span'), strong = document.createElement('b'), small = document.createElement('small');
        option.type = 'button'; option.className = 'spw-view-option'; option.setAttribute('role', 'option'); option.dataset.key = key + '-' + (frame || 'auto');
        option.setAttribute('aria-selected', String(frame === current)); option.tabIndex = frame === current ? 0 : -1;
        view.className = 'spw-view-fig'; view.append(frameFigure(document, box, !frame));
        strong.textContent = title; small.textContent = !frame && auto?.frame ? 'Сейчас: ' + name(auto.frame).toLowerCase() + '. ' + text : text;
        words.append(strong, small); option.append(view, words); list.append(option);
        option.addEventListener('click', () => { shut(); if (frame !== current) pick?.(frame); });
        return option;
    });
    hint.className = 'spw-view-note'; hint.setAttribute('role', 'status');
    hint.textContent = current ? (DRAW_VIEWS.find(([frame]) => frame === current)?.[3] || '') + (note ? ' ' + note : '')
        : auto?.frame ? 'Сам выбрал «' + name(auto.frame) + '»' + (auto.why ? ': ' + auto.why : '') + '.' : 'Подберётся сам по тому, что рисуем.';
    hint.hidden = !hint.textContent;
    const away = event => { if (!root.contains(event.target)) shut(); };
    // The window catches Escape on the document before the list hears it: the list listens above it while open, so Escape folds only the list.
    // A list taken away by a new drawing of the window lets its listeners go and the Escape through.
    const escape = event => { if (!root.isConnected) { shut(); return; } if (event.key !== 'Escape' || event.isComposing) return; event.preventDefault(); event.stopImmediatePropagation(); shut(true); };
    const view = document.defaultView || globalThis;
    function shut(focus = false) {
        if (list.hidden) return;
        list.hidden = true; pill.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', away, true); view.removeEventListener?.('keydown', escape, true);
        if (focus) pill.focus({ preventScroll: true });
    }
    function open() {
        list.hidden = false; pill.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', away, true); view.addEventListener?.('keydown', escape, true);
        (options.find(option => option.getAttribute('aria-selected') === 'true') || options[0])?.focus({ preventScroll: true });
    }
    pill.addEventListener('click', () => list.hidden ? open() : shut());
    pill.addEventListener('keydown', event => { if (event.key === 'ArrowDown' && list.hidden) { event.preventDefault(); open(); } });
    list.addEventListener('keydown', event => {
        const at = options.indexOf(document.activeElement);
        if (event.key === 'Tab') { shut(); return; }
        const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[event.key];
        if (next === undefined) return;
        event.preventDefault(); options[(next + options.length) % options.length]?.focus({ preventScroll: true });
    });
    root.append(pill, list, hint);
    return root;
}
