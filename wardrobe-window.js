// The "Гардероб" window: a rail with outfits, a mirror with what is worn now, an outfit editor.
// Everything is saved at once, there is no Save button to forget.
import { cleanPause, createTurns, pauseTime, photoReport } from './photo-turns.js';
import { cardOf,
    CLOSET_SLOTS, FACE_KEY, MAX_OUTFITS, ON_MANNEQUIN, WORN_KEY,
    closetId, closetPeople, collectionsFor, followedBy, goodHeat, isOwnType, knownType, looksPartial, looseOwnerKey, normalizeOutfit, normalizePiece, outfitFiles, outfitPictures, fromBehind, sideOfKey, outfitTypes, outfitsFor, personaFirst, whoFirst,
    englishPieces, markWorn, needsEnglish, outfitPicture, drawnPicture, ownersOf, ownsOutfit, rememberEnglish, repairOutfits, setWorn, slotName, tryOnPrompt, visiblePieces, faceWorn, otherName, pictureNames, wornOutfit,
} from './wardrobe-closet.js';
import { anchorNow, cleanNote } from './wardrobe-story.js';
import { autoFrame } from './draw-view.js';
import { backPieces, cleanPaint, hasClothes, hasFar, isOwnSlot, isPaint, paintHead, paintOutfit, spoken, youngWear } from './wardrobe-paint.js';
import { bareWords, stripped, youngWords } from './wardrobe-bare.js';
import { describeClothes, needsTranslation, translateWords, visionTokens } from './wardrobe-vision.js';
import { importedOutfits, joinItems, nameOfPieces, nameless, roughPieces, tiesOf, wornTogether } from './wardrobe-import.js';
import { normalizeCharacterName } from './character-identity.js';
import { isYoung } from './prompt-import.js';
import { CODE_PROMPT_DEFAULTS, resolveCodePrompt } from './code-prompts.js';
import { isTokenLimit } from './text-api.js';
import { FACES, randomOutfit } from './wardrobe-collections.js';
import { createShow, growing } from './wardrobe-show.js';
import { createVanity } from './vanity-window.js';
import { createMiniStyles } from './mini-styles-window.js';
import { thingFigure } from './paint-art.js';
import { garmentFigure, garmentLook, garmentPart } from './garment-art.js';
import { createKinds } from './wardrobe-kinds.js';
import { describeBacks, keepBacks, staleBack, withBack, withLiveBacks, withoutWords } from './wardrobe-sides.js';
import { swipeTabs } from './tab-swipe.js';
import { waitingScene, waitingTime, waitingView } from './waiting-view.js';
import { savePicture } from './picture-save.js';
import { createVersions } from './wardrobe-versions.js';
import { createMix, mixInto } from './outfit-mix.js';
import { rewrite } from './thing-words.js';
import { keepWishes, openWishes, wishLine, wishWords } from './wardrobe-wishes.js';
import { askDelete, binButton, leafButton, openMenu, rise } from './wardrobe-menu.js';
import { createChatSaver } from './chat-save.js';

const ICONS = {
    swap: '<path d="M4 8.500h14M14.500 5l3.500 3.500-3.500 3.500M20 15.500H6M9.500 12 6 15.500 9.500 19"/>',
    down: '<path d="m6 9.500 6 6 6-6"/>',
    save: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>',
    doors: '<rect x="4" y="3.500" width="16" height="16" rx="1.500"/><path d="M12 3.500v16M10 11v2M14 11v2M6.500 19.500V21M17.500 19.500V21"/>',
    pin: '<path d="M12 21s-6.500-5.700-6.500-11a6.500 6.500 0 0 1 13 0c0 5.300-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
    hanger: '<path d="M10 5.2a2.2 2.2 0 1 1 3.3 1.9c-.9.5-1.3 1-1.3 1.9v.8"/><path d="M12 9.8 2.6 17c-.8.7-.4 2 .7 2h17.4c1.1 0 1.5-1.3.7-2z"/>',
    phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M10.800 18.500h2.400"/>',
    camera: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.4"/>',
    pencil: '<path d="M4 20l1-4.2L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z"/><path d="m14 7 3 3"/>',
    star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    gear: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    cross: '<path d="m6 6 12 12M18 6 6 18"/>',
    print: '<rect x="4" y="3.5" width="16" height="17" rx="1.5"/><path d="M7 6.5h10v8H7z"/><path d="m8.5 14.5 3-3.5 2.2 2.3 1.3-1.3 2 2.5"/>',
    needle: '<path d="M4 20 15 9"/><path d="M15 9c-1-1 2.4-4.9 4.3-4.3C19.9 6.6 16 10 15 9z"/><path d="M17.5 6.5c3 1.5 3.5 4.5 1 6s-5 .8-5.5 3.5 1.5 4 4 4"/>',
    words: '<path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6"/>',
    bag: '<path d="M4 8.5h16l-1 10.6a1 1 0 0 1-1 .9H6a1 1 0 0 1-1-.9z"/><path d="M8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5"/><path d="M12 11.5v5m-2.2-2.2 2.2 2.2 2.2-2.2"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.6 8.6h.01M15.4 8.6h.01M12 12h.01M8.6 15.4h.01M15.4 15.4h.01" stroke-width="2.6"/>',
    back: '<path d="M19 12H5.5M11 6l-6 6 6 6"/>',
    zoom: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M10.500 8v5M8 10.500h5"/>',
    picture: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.5"/><path d="m5 18 5-5 3 3 2.500-2.500L19.500 17.500"/>',
    // Drawing is a palette everywhere: the old slanted brush was taken for the pencil.
    brush: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2.100-1.100 1.600-2.200-.6-1.300.300-2.500 1.700-2.500h2.200a3 3 0 0 0 3-3c0-5.200-3.800-9.300-8.500-9.300z"/><path d="M7.600 12h.01M9.500 8h.01M14 7.400h.01M17 10.600h.01" stroke-width="2.600"/>',
    off: '<path d="M10 7a2.200 2.200 0 1 1 3.300 1.900c-.9.500-1.300 1-1.300 1.900"/><path d="M12 11 4.500 16.700c-.8.600-.4 1.800.6 1.800H12M15 18.500h6"/>',
    more: '<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3"/>',
    next: '<path d="m9.500 6 6 6-6 6"/>',
    prev: '<path d="m14.500 6-6 6 6 6"/>',
    idea: '<path d="M9 17.500h6M10 20.500h4"/><path d="M12 3.500a6 6 0 0 0-3.600 10.800c.7.600 1.100 1.300 1.100 2.200v1h5v-1c0-.9.400-1.600 1.100-2.200A6 6 0 0 0 12 3.500z"/>',
    lipstick: '<path d="M9 11V6.800l6-3.300V11"/><path d="M7.500 11h9v4h-9zM6.500 15h11v6h-11z"/>',
    polish: '<path d="M10 3.500h4V11h-4z"/><path d="M8.500 11h7v2.200l1.500 1.800v4a1.500 1.500 0 0 1-1.500 1.500h-7A1.500 1.500 0 0 1 7 19v-4l1.500-1.800z"/><path d="M7 16.500h10"/>',
    comb: '<path d="M4 6.500h16v4H4z"/><path d="M6 10.500V18M9 10.500V18M12 10.500V18M15 10.500V18M18 10.500V18"/>',
    gem: '<path d="M7.500 4.500h9L21 10l-9 10L3 10z"/><path d="M3 10h18M9 10l3 10 3-10-2-5.500M9 10l2-5.500"/>',
    bin: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7"/><path d="M10.500 10.500v6M13.500 10.500v6"/>',
    mirror: '<rect x="5" y="3.500" width="14" height="14" rx="4"/><path d="M3 20.500h18M9 17.500v3M15 17.500v3M9 10.500l3.500-3.500"/>',
};
export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
    svg.innerHTML = ICONS[name];
    return svg;
}
export function el(tag, className = '', text = '', parent = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent?.append(node);
    return node;
}
export function control(parent, label, action, { className = '', glyph = '', title = '', iconOnly = false, key = '' } = {}) {
    const node = el('button', ('spw-btn ' + className).trim(), '', parent);
    node.type = 'button';
    if (glyph) node.append(icon(glyph));
    if (iconOnly) node.setAttribute('aria-label', label); else el('span', '', label, node);
    if (title || iconOnly) node.title = title || label;
    if (key) node.dataset.key = key;
    node.addEventListener('click', action);
    return node;
}
/** The big view of pictures: the arrows go through `list`, [{ src, label }], it opens at `src`. */
export function pictureSet(list, src) {
    const items = list.filter((item, n) => item.src && list.findIndex(other => other.src === item.src) === n);
    return { items, start: Math.max(0, items.findIndex(item => item.src === src)), actions: [{ title: 'Скачать', run: item => savePicture(item.src, 'sp-imagen') }] };
}
/** Lies over a picture and opens it on the whole screen. `corner`: only the magnifier is pressed, because a tap on the picture itself already means something else. */
export function zoomButton(parent, label, open, { corner = false, key = '' } = {}) {
    const node = el('button', 'spw-zoom' + (corner ? ' is-corner' : ''), '', parent);
    node.type = 'button'; node.title = 'Открыть на весь экран';
    node.setAttribute('aria-label', 'Открыть на весь экран: ' + label);
    if (key) node.dataset.key = key;
    el('span', '', '', node).append(icon('zoom'));
    node.addEventListener('click', event => { event.stopPropagation(); open(node); });
    return node;
}
/** The first click asks, the second one acts. Used where something is spent or lost. */
function askTwice(node, question, action) {
    const label = node.querySelector('span'), before = label.textContent;
    let timer = null, asked = 0;
    const calm = () => { clearTimeout(timer); timer = null; label.textContent = before; node.classList.remove('is-asking'); };
    node.addEventListener('click', event => {
        // A double tap by accident is not an answer. A longer pause would swallow the second press of those who know the button.
        if (timer && performance.now() - asked < 300) return;
        if (timer) { calm(); action(event); return; }
        asked = performance.now(); label.textContent = question; node.classList.add('is-asking');
        timer = setTimeout(calm, 4500);
    });
    node.addEventListener('blur', () => { if (timer) calm(); });
    return node;
}
/** The instructions of the dressing table, as they are listed in the settings of the wardrobe. */
const TABLE_PROMPTS = [['makeup_photo', 'Мейк: по фото'], ['makeup_words', 'Мейк: словами'], ['hair_photo', 'Причёска: по фото'], ['hair_words', 'Причёска: словами'], ['nails_photo', 'Маникюр: по фото'], ['nails_words', 'Маникюр: словами'], ['shelf_photo', 'Свои категории: по фото'], ['shelf_words', 'Свои категории: словами']];
/** What usually happens to clothes. A tap writes it, a second tap takes it back. */
const CONDITIONS = ['порвано', 'мокрое', 'расстёгнуто', 'испачкано'];
const conditions = note => note.split(',').map(item => item.trim()).filter(Boolean);

export function plural(n, one, few, many) {
    const tens = n % 100, units = n % 10;
    return n + ' ' + (tens > 10 && tens < 20 ? many : units === 1 ? one : units > 1 && units < 5 ? few : many);
}

// Photos -------------------------------------------------------------------

export async function loadBitmap(blob) {
    if (typeof createImageBitmap === 'function') try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* try <img> */ }
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
    } catch { throw new Error('Не удалось открыть картинку. Подойдут JPG, PNG и WebP.'); }
    finally { URL.revokeObjectURL(url); }
}
export async function shrinkPhoto(blob, limit = 1024, quality = .88, shape = null) {
    if (!blob || blob.size > 60 * 1024 * 1024) throw new Error('Картинка слишком большая: до 60 МБ.');
    const source = await loadBitmap(blob);
    const width = source.naturalWidth || source.width, height = source.naturalHeight || source.height;
    if (!width || !height) throw new Error('Картинка пустая или повреждена.');
    if (shape) Object.assign(shape, { width, height });
    const scale = Math.min(1, limit / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#fff'; paint.fillRect(0, 0, canvas.width, canvas.height); // transparent PNG
    paint.drawImage(source, 0, 0, canvas.width, canvas.height);
    source.close?.();
    return canvas.toDataURL('image/jpeg', quality);
}

/** Several photos on one sheet: an outfit has one photo, and all its things must be on it. */
export async function photoSheet(blobs, limit = 1536) {
    const pictures = [];
    try {
        for (const blob of blobs) pictures.push(await loadBitmap(blob));
        const columns = Math.ceil(Math.sqrt(pictures.length)), rows = Math.ceil(pictures.length / columns), gap = 16;
        // The hanger is 2:3, so the whole sheet has nearly the same shape.
        const height = limit, width = Math.round(limit * 2 / 3), canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const paint = canvas.getContext('2d');
        paint.fillStyle = '#fff'; paint.fillRect(0, 0, width, height);
        const tall = (height - gap * (rows + 1)) / rows;
        pictures.forEach((picture, at) => {
            const row = Math.floor(at / columns), inRow = Math.min(columns, pictures.length - row * columns), wide = (width - gap * (inRow + 1)) / inRow;
            const w = picture.naturalWidth || picture.width, h = picture.naturalHeight || picture.height, scale = Math.min(wide / w, tall / h);
            const x = gap + (at - row * columns) * (wide + gap), y = gap + row * (tall + gap);
            paint.drawImage(picture, x + (wide - w * scale) / 2, y + (tall - h * scale) / 2, w * scale, h * scale);
        });
        return canvas.toDataURL('image/jpeg', 0.9);
    } finally { for (const picture of pictures) picture.close?.(); }
}
/** What the model must know about such a sheet. */
export const sheetHint = outfit => outfit?.sheet > 1 ? 'The image is a sheet of ' + outfit.sheet + ' separate photos. Together they are ONE outfit of one person: list the garments and accessories from every photo.' : '';

export function createWardrobe({ shell, theme, getState, getCloset = () => getState().closet, saveState, getContext, readLibrary, presentPeople, faceOf = () => '', portraitOf = person => person.icon, openLibrary, drawImage, storeImage, dropImage, approveOrigin, listProfiles, pictureSources, referenceTarget, openConnection, onWornChange, openMover, toast, viewImage = () => {}, cards = () => null, scenery = { list: () => [], take: async () => null }, pinVersion = async () => {}, cropPhotos = async files => [...files] }) {
    // Requests outlive the window: a photo keeps being described after the window is closed.
    const jobs = new Map();
    let view = null;
    const waiting = new Set();
    const turns = createTurns({ pause: () => closet().options.photoPause });
    let run = { turns: [], done: 0, batch: false, pause: 0 }; // the photos of the queue: those that are still to come and how many are done
    let oldReport = null; // closes the message about the photos of the queue
    let moving = null; // outfits on their way from another wardrobe
    let mover = null; // the outfits in the window that moves things in, see move-window.js
    let ownMove = false; // the move window was opened from here
    let looking = ''; // the outfit whose photo is being looked at from the queue
    let tab = 'outfits'; // or 'collections', 'table'
    let showing = '', filter = 'all', search = '', mirrorPhoto = '', noting = '', artistWords = false, lastChat;

    const closet = getCloset;
    const find = id => closet().outfits.find(item => item.id === id);
    const wornState = () => getContext()?.chatMetadata?.variables?.[WORN_KEY];
    // The story may have torn or changed the clothes since they were put on.
    const story = () => ({ chat: getContext()?.chat, follow: followedBy(closet().options) === 'marker', face: closet().options.trackFace ? null : false, paint: getContext()?.chatMetadata?.variables?.[FACE_KEY] });
    const wearing = person => wornOutfit(closet(), wornState(), person, story());
    /** An outfit as it is drawn: with the make-up pinned to it on the dressing table. */
    const painted = id => paintOutfit(find(id), null, closet().looks);
    const here = () => anchorNow(getContext()?.chat);
    const chatOpen = () => { const st = getContext(); return Boolean(st?.chatMetadata && st.chatId); };
    const refresh = () => { recount(); view?.render(); view?.editor?.render(); mover?.render(); view?.child?.render(); };
    // The style of the chat is named in these windows too, and the ✦ button changes it while they are open. Every saved setting comes here:
    // one look after the saving is over, and nothing but the words about the style is touched.
    let looks = false;
    const restyled = () => {
        if (looks) return;
        looks = true;
        queueMicrotask(() => { looks = false; try { miniStyles.fresh(); } catch (error) { console.warn('[SP Imagen] style line:', error); } });
    };
    const say = (text, error = false) => {
        mover?.say(text, error);
        if (view) view.say(text, error);
        // The photos of the queue are reported together, when they are over.
        else if (error && !mover && !looking) toast({ kind: 'error', title: 'Ошибка', lines: [text], key: 'wardrobe' });
    };

    function save() { saveState(); onWornChange(); refresh(); }
    // From a field of the editor: redrawing it on blur would swallow the click that caused the blur.
    function saveQuietly() { saveState(); onWornChange(); recount(); if (tab !== 'table') view?.render(); }

    const chatSaver = createChatSaver({ getContext, failed: message => say('Чат не сохранился: ' + message, true) });

    function wear(person, value) {
        const st = getContext();
        if (!st?.chatMetadata || !st.chatId) { say('Открой чат: образ надевается отдельно в каждом чате.', true); return; }
        const vars = st.chatMetadata.variables ??= {}, before = vars[WORN_KEY];
        vars[WORN_KEY] = setWorn(before, person, value);
        refresh(); onWornChange(); chatSaver.soon();
    }
    function wearRandom(person, outfits) {
        if (!chatOpen()) { say('Открой чат: образ надевается отдельно в каждом чате.', true); return; }
        const now = wearing(person), outfit = randomOutfit(outfits, now && !now.change ? now.outfit.id : '');
        if (!outfit) { say('Здесь нет образов с описанием вещей.', true); return; }
        outfit.wornAt = Date.now(); saveState();
        void wear(person, { id: outfit.id, off: [], at: here() });
        say(person.name + ': выпало «' + outfit.name + '».');
        if (!view?.toMirror()) view?.reveal('wear-' + outfit.id);
    }
    function toggleOutfit(person, outfit) {
        const now = wearing(person);
        if (now?.outfit.id === outfit.id && !now.change) { void wear(person, null); return; }
        if (chatOpen()) { outfit.wornAt = Date.now(); saveState(); }
        void wear(person, { id: outfit.id, off: [], at: here() });
        if (chatOpen() && !outfit.pieces.length) say('Образ надет, но пока без описания: картинка о нём не узнает. Нажми «Изменить» и опиши вещи.', true);
        else if (chatOpen()) say(person.name + ': теперь «' + outfit.name + '».');
        if (chatOpen()) view?.toMirror();
    }
    // The garment is read again on every click: a reply may have arrived since the list was drawn.
    function mark(person, id, change) {
        const now = wearing(person);
        if (now) void wear(person, markWorn(now, id, change(now), here()));
    }
    const togglePiece = (person, id) => mark(person, id, now => ({ off: !now.off.has(id) }));
    const setNote = (person, id, note) => mark(person, id, () => ({ note: cleanNote(note) }));

    // Clothes changed by the story ------------------------------------------

    function keepOutfit(person) {
        const now = wearing(person);
        if (now?.change) return wear(person, { ...(now.entry || { id: now.outfit.id, off: [] }), kept: here() });
    }
    function hangStory(person, { change, off }) {
        // What was washed off in the story does not hang there.
        const left = change.pieces.filter(piece => !isPaint(piece) || !off.has(piece.id));
        const name = change.pieces[0].label, table = left.filter(piece => piece.look && !piece.now);
        // Make-up from the table stays there: the new outfit is only tied to it.
        const outfit = newOutfit(person, { name: name[0].toUpperCase() + name.slice(1), type: 'other', paint: Object.fromEntries(table.map(piece => [piece.slot, piece.look])),
            pieces: left.filter(piece => !piece.look).map(({ slot, text, label, brief, back }) => ({ slot, text, label, ...(brief === undefined ? {} : { brief }), ...(back === undefined ? {} : { back }) })) });
        outfit.wornAt = Date.now(); saveState();
        void wear(person, { id: outfit.id, off: [], at: here() });
        return outfit;
    }
    function createFromStory(person) {
        const now = wearing(person);
        if (!now?.change) return;
        try { openEditor(hangStory(person, now).id); say('Одежда из чата висит в гардеробе и уже надета. Можно добавить фото.'); }
        catch (error) { say(String(error?.message || error), true); }
    }

    // Pictures for the image service ----------------------------------------

    /** What the connected image service will do with a photo, in words. */
    function photoRoute() {
        const target = referenceTarget(), model = target.model || 'модель';
        if (target.kind) return target.known ? { able: true, on: model + ' увидит само фото.', can: model + ' умеет смотреть на фото.' }
            : { able: true, on: 'Фото уйдёт вместе с описанием. Умеет ли «' + model + '» смотреть на фото, проверь у сервиса.', can: 'Умеет ли «' + model + '» смотреть на фото, проверь у сервиса.' };
        const name = { novelai: 'NovelAI', naistera: 'NAISTERA' }[target.provider];
        return { able: false, why: name ? name + ' здесь рисует только по описанию. Nano Banana и ChatGPT Image умеют смотреть на фото, они подключаются в окне «Художник», карточка «Свой сервис».' : 'С таким шаблоном запроса фото не отправить: картинка рисуется по описанию. Возьми готовую заготовку в подключении.' };
    }
    function drawPhotoSwitch(parent) {
        const route = photoRoute(), on = closet().options.sendPhotos;
        if (!route.able) {
            const note = el('div', 'spw-send is-off', '', parent);
            el('span', 'spw-send-print', '', note).append(icon('print'));
            const copy = el('span', 'spw-send-copy', '', note);
            el('strong', '', 'Фото генератору не уходит', copy); el('small', '', route.why, copy);
            control(copy, 'Подключение', () => void openConnection().then(refresh), { key: 'connection' });
            return;
        }
        const flip = el('button', 'spw-send', '', parent);
        flip.type = 'button'; flip.dataset.key = 'send-photos';
        flip.setAttribute('role', 'switch'); flip.setAttribute('aria-checked', String(on));
        el('span', 'spw-send-print', '', flip).append(icon('print'));
        const copy = el('span', 'spw-send-copy', '', flip);
        el('strong', '', 'Показывать фото генератору', copy);
        el('small', '', on ? route.on : 'Сейчас картинка рисуется только по описанию вещей.', copy);
        el('span', 'spw-send-knob', '', flip).setAttribute('aria-hidden', 'true');
        // Every closet() call renews the options object, so it is taken once.
        flip.addEventListener('click', () => { const { options } = closet(); options.sendPhotos = !options.sendPhotos; save(); });
    }

    // Long jobs ------------------------------------------------------------

    let lastError = '', errorOf = '';
    /** The whole queue was stopped: it says itself where to go on, and the photo it was busy with stays silent. */
    const QUEUE_STOPPED = new Error('Остановлено');
    /** `look`: what is shown meanwhile, { kind, count, photo, pictures } of waiting-view.js. */
    async function job(id, label, run, look = {}) {
        if (jobs.has(id)) return false;
        const controller = new AbortController();
        jobs.set(id, { kind: 'hangers', count: '', ...look, label, controller, since: Date.now(), views: new Set() });
        // The old error of this very thing does not stay over a new attempt. Somebody else's is left alone.
        if (errorOf === id) { errorOf = ''; view?.say(''); }
        refresh();
        try { await run(controller.signal); return true; }
        catch (error) {
            lastError = controller.signal.aborted ? '' : String(error?.message || error);
            // Deleted together with its work: «удалён» has been said already.
            if (controller.signal.aborted) { if (controller.signal.reason !== QUEUE_STOPPED && (find(id) || vanity.get(id) || vanity.works(id) || closet().collections.some(item => item.id === id))) say('Остановлено.'); }
            else {
                say(lastError, true); errorOf = id;
                // On a phone the line at the bottom of the window is easy to miss.
                const thing = find(id) || vanity.get(id);
                if (view && looking !== id) toast({ kind: 'error', title: thing ? '«' + thing.name + '»: не получилось' : 'Не получилось', lines: [lastError], key: 'wardrobe' });
            }
            return false;
        } finally { jobs.delete(id); refresh(); }
    }
    /** The next step of a job. Only its words change: the window is not drawn again, a hundred outfits would feel that. */
    function step(id, label, count = '') {
        const now = jobs.get(id);
        if (!now) return;
        Object.assign(now, { label, count });
        for (const show of now.views) if (show.node.isConnected) show.set(label, count); else now.views.delete(show);
    }
    /** The way of one picture: the words are ready, it is drawn, taken, saved. */
    const drawingSteps = (id, drawing) => name => {
        const at = ['draw', 'process', 'save'].indexOf(name);
        if (at >= 0) step(id, [drawing, 'Обрабатываю', 'Сохраняю'][at], 'шаг ' + (at + 2) + ' из 4');
    };
    async function photoData(path, limit = 896) {
        const response = await fetch(path, { credentials: 'same-origin' });
        if (!response.ok) throw new Error('Файл фото не найден на диске Таверны.');
        return shrinkPhoto(await response.blob(), limit);
    }
    /** The standing wishes for the owner of these clothes. Without the window the heroes are read from the library. */
    async function wishesFor(owner) {
        let people = view?.roster || [];
        if (!people.length && String(owner).startsWith('name:') && Object.keys(closet().wishes.people).length) {
            try { people = closetPeople({ library: await readLibrary(), cards: cards() }); }
            catch (error) { console.warn('[SP Imagen] library for the wishes:', error); }
        }
        return wishWords(closet(), owner, people);
    }
    const ask = async (imageDataUrl, hint, signal, whose = '') => describeClothes({
        imageDataUrl, hint: [hint, await wishesFor(whose)].filter(Boolean).join('\n'), signal, makeup: closet().options.readMakeup, tags: closet().options.tagWords, types: closet().types, prompt: resolveCodePrompt(getState().codePrompts, 'wardrobe_photo'), vision: closet().vision, textApi: getState().textApi, context: getContext(),
    });
    /** A garment with the same id keeps its on/off state, so ids survive a new look at the photo. */
    function keepIds(before, after) {
        const free = [...before], ids = new Map(), left = list => list.filter(piece => !ids.has(piece));
        const pair = same => { for (const piece of left(after)) { const at = free.findIndex(old => same(old, piece)); if (at >= 0) ids.set(piece, free.splice(at, 1)[0].id); } };
        pair((old, piece) => old.text.toLowerCase() === piece.text.toLowerCase());
        pair((old, piece) => old.label.toLowerCase() === piece.label.toLowerCase());
        // Another wording of the only garment of its kind. Bracelets and earrings share one kind, so they are not guessed.
        const alone = (list, slot) => !['acc', 'makeup', 'nails'].includes(slot) && list.filter(piece => piece.slot === slot).length === 1;
        pair((old, piece) => old.slot === piece.slot && alone(before, old.slot) && alone(after, piece.slot));
        return after.map(piece => ids.has(piece) ? { ...piece, id: ids.get(piece) } : piece);
    }
    /** Every phrase of an outfit that is still in Russian. */
    const russianWords = outfit => [...new Set((outfit?.pieces || []).flatMap(spoken).filter(needsEnglish))];
    /** Nobody has named it yet. Other extensions keep the number of the file instead of a name. */
    const unnamed = (outfit, first = true) => !outfit.name || ['Новый образ', 'Без названия'].includes(outfit.name) || first && Boolean(outfit.from) && nameless(outfit.name);
    /** Outfits described before the names were taken from the model: once, without a request, by their own clothes. */
    function nameMoved() {
        if (closet().named) return;
        closet().named = true;
        for (const outfit of closet().outfits) if (outfit.from && !outfit.rough && outfit.pieces.length && nameless(outfit.name)) outfit.name = nameOfPieces(outfit.pieces) || outfit.name;
        saveState();
    }
    const replaced = new Map(); // the list a new look has replaced, for "return the previous list"
    const describe = (id, hint = '', image = '') => job(id, 'Смотрю на фото…', async signal => {
        const photo = find(id)?.photo, before = JSON.stringify(find(id)?.pieces);
        replaced.delete(id);
        const sheet = image ? '' : sheetHint(find(id));
        const seen = await ask(image || await photoData(photo, sheet ? 1536 : 896), [sheet, hint].filter(Boolean).join(' '), signal, find(id)?.owner || '');
        if (signal.aborted) throw new Error('Остановлено');
        const outfit = find(id);
        if (!outfit) return; // deleted while the model was looking
        if (outfit.photo !== photo) throw new Error('Фото сменилось, пока модель смотрела. Нажми «Посмотреть на фото» ещё раз.');
        const first = !outfit.pieces.length || Boolean(outfit.rough); // later the kind and even a number instead of a name are the user's own choice
        if (first) outfit.partial = seen.partial;
        delete outfit.rough;
        if (outfit.pieces.length) replaced.set(id, structuredClone(outfit.pieces));
        // What was edited by hand meanwhile stays as it is, what was taken out does not come back. The rest of the old list gives way to the new one.
        const was = JSON.parse(before || '[]'), old = new Map(was.map(piece => [piece.id, JSON.stringify(piece)]));
        const mine = outfit.pieces.filter(piece => old.get(piece.id) !== JSON.stringify(piece)), left = new Set(outfit.pieces.filter(piece => !mine.includes(piece)).map(piece => piece.id));
        const typed = new Set(mine.flatMap(piece => [piece.text.toLowerCase(), piece.label.toLowerCase()]));
        const same = keepIds(was, seen.pieces).filter(piece => (!old.has(piece.id) || left.has(piece.id)) && !typed.has(piece.text.toLowerCase()) && !typed.has(piece.label.toLowerCase()));
        // Another photo may show another skirt: the back of the former one must not stay with it.
        outfit.pieces = [...mine, ...keepBacks(was, same, outfit.newPhoto)];
        delete outfit.newPhoto;
        if (unnamed(outfit, first)) outfit.name = seen.name || nameOfPieces(outfit.pieces) || outfit.name;
        if (outfit.type === 'other') outfit.type = knownType(closet(), seen.type);
        save();
        const told = '«' + outfit.name + '»: ' + plural(outfit.pieces.length, 'вещь', 'вещи', 'вещей') + '.';
        say(told);
        if (!view && looking !== id) toast({ title: 'Всё готово!', lines: [told], key: 'wardrobe' });
    }, { kind: 'look', photo: find(id)?.photo || '', count: looking === id ? photoCount() : '' });
    /** The photos of a run that will really be looked at: a deleted outfit, or one described by hand meanwhile, is not counted. */
    function ahead(of) {
        if (!of.turns.length) return [];
        const live = new Map(closet().outfits.map(outfit => [outfit.id, outfit]));
        return of.turns.filter(turn => live.has(turn.id) && (turn === of.now || waiting.has(turn.id) && turn.same(live.get(turn.id))));
    }
    const photosOf = of => of.done + ahead(of).length;
    const photoCount = () => { const total = photosOf(run); return total > 1 ? 'фото ' + Math.min(run.done + 1, total) + ' из ' + total : ''; };
    /** The photo that is being looked at says which one it is: the others may have been deleted or added meanwhile. */
    function recount() {
        const seen = jobs.get(looking), count = seen?.kind === 'look' ? photoCount() : '';
        if (seen?.kind === 'look' && seen.count !== count) step(looking, seen.label, count);
    }
    /** Only what is still in Russian goes to the model, and only once. */
    async function translate(texts, signal) {
        const english = await translateWords({ texts, signal, tags: closet().options.tagWords, prompt: resolveCodePrompt(getState().codePrompts, 'wardrobe_translate'), textApi: getState().textApi, context: getContext() });
        if (signal?.aborted) throw new Error('Остановлено');
        const st = getContext();
        if (rememberEnglish(closet(), texts.map((text, index) => [text, english[index]]), st?.chatMetadata?.variables)) void Promise.resolve(st.saveMetadata?.()).catch(error => console.warn('[SP Imagen] chat data:', error));
        save();
    }
    const translateOutfit = id => job(id, 'Перевожу вещи…', async signal => {
        const texts = russianWords(find(id));
        if (texts.length) await translate(texts, signal);
        say('Переведено. Дальше это описание не меняется само.');
    }, { kind: 'words' });
    const addPiecesFrom = (id, file) => job(id, 'Смотрю на вещь…', async signal => {
        const whose = find(id)?.owner || '', has = (find(id)?.pieces || []).map(piece => piece.text).filter(Boolean);
        // "Always add glasses": they are in the outfit since its first photo.
        const kept = has.length && await wishesFor(whose) ? ' The outfit already has these things, never add them again because of a wish: ' + has.join('; ') + '.' : '';
        const seen = await ask(await shrinkPhoto(file, 896), 'Only add the garments' + (closet().options.readMakeup ? ', the make-up and the nails' : '') + ' from this photo.' + kept, signal, whose);
        const outfit = find(id);
        if (!outfit || signal.aborted) return;
        const known = new Set(outfit.pieces.map(piece => piece.text.toLowerCase()));
        if (!known.size) outfit.partial = looksPartial(outfit.type, seen.pieces); // later it is the choice of the player
        const fresh = seen.pieces.filter(piece => !known.has(piece.text.toLowerCase()));
        outfit.pieces.push(...fresh);
        const first = !known.size || Boolean(outfit.rough);
        if (fresh.length) delete outfit.rough;
        if (unnamed(outfit, first)) outfit.name = seen.name || outfit.name;
        save();
        say(fresh.length ? 'Добавлено: ' + fresh.map(piece => piece.label).join(', ') + '.' : 'Новых вещей на этом фото нет.');
    }, { kind: 'see-thing' });

    /** An outfit without a photo. `bag`: the collection it belongs to from the start. */
    function addWords(person, bag = '') {
        try { const outfit = newOutfit(person); outfit.partial = false; show.adopt(outfit, bag); save(); openEditor(outfit.id); }
        catch (error) { say(String(error.message), true); }
    }
    const checkRoom = () => { if (closet().outfits.length >= MAX_OUTFITS) throw new Error('В гардеробе уже ' + MAX_OUTFITS + ' образов. Удали лишние.'); };
    function newOutfit(person, extra = {}) {
        checkRoom();
        const outfit = normalizeOutfit({
            id: closetId(), owner: person?.key || '', ownerName: person?.name || '', name: 'Новый образ', createdAt: Date.now(),
            type: tab === 'outfits' ? knownType(closet(), filter) : 'other', ...extra,
        });
        closet().outfits.push(outfit);
        return outfit;
    }
    /** One photo after another. `batch`: two failures in a row stop the rest, a hundred photos must not fail one by one.
     *  `fit`: { person, bag }, the described outfit is tried on at once, against the backdrop of that collection. */
    function lookLater(id, ready = () => '', batch = null, fit = null, hanging = null) {
        const before = JSON.stringify(find(id)?.pieces), same = (now = find(id)) => Boolean(now) && JSON.stringify(now.pieces) === before;
        // One hanging is one run, even when the first photo is ready before the second one is on the disk.
        if (run.stopped || !waiting.size && !looking && (run.told || !hanging?.run || hanging.run !== run)) run = { since: Date.now(), turns: [], done: 0, batch: false, pause: 0, good: 0, failed: [], left: 0, notes: [] };
        const mine = run, turn = { id, same }; mine.turns.push(turn); oldReport?.(); oldReport = null; // what was said about the photos before is out of date
         if (batch) mine.batch = true;
        if (hanging) hanging.run = mine;
        waiting.add(id); hanging?.ids.push(id); refresh();
        const look = async () => {
            if (!waiting.delete(id)) return false;
            // Meanwhile the user may have described it by hand or hung another photo.
            if (!same()) { refresh(); return false; }
            const now = find(id);
            looking = id; mine.now = turn; lastError = '';
            const done = await describe(id, '', ready(now));
            if (done) mine.good++;
            else if (lastError) { mine.failed.push({ id, name: find(id)?.name || 'Новый образ', why: lastError }); hanging?.notes.push('«' + (find(id)?.name || 'Новый образ') + '»: ' + lastError); }
            if (done && fit && !fit.off && find(id)?.pieces.length) {
                lastError = '';
                if (await tryOn(fit.person, id, fit.bag)) { const drawn = find(id); if (drawn?.tryOns[fit.person.key]) { drawn.cover = 'tryon'; save(); } }
                else if (lastError) { fit.off = true; const note = 'Примерка не получилась' + (hanging?.ids.some(item => waiting.has(item)) ? ', остальные новые фото повешены без неё' : '') + '. ' + lastError; mine.notes.push(note); hanging?.notes.push(note); }
                lastError = '';
            }
            looking = '';
            if (!batch || done || !lastError) { if (batch) batch.failed = 0; return; }
            if (++batch.failed < 2 || !batch.ids.some(item => waiting.has(item))) return;
            for (const item of batch.ids) if (waiting.delete(item)) mine.left++;
            refresh(); if (view) say('Разбор остановлен после двух ошибок подряд. ' + lastError, true);
        };
        // A photo that was only taken off the queue changes nothing on the screen: a hundred of them must not redraw it a hundred times.
        const last = async () => {
            let sent;
            try { sent = await look(); return sent; }
            finally { looking = ''; mine.now = null; mine.turns = mine.turns.filter(other => other !== turn); if (sent !== false && find(id)) mine.done++; if (hanging) summary(hanging); if (sent !== false) refresh(); report(mine, hanging); }
        };
        // The countdown changes only its own words: a redrawn button would lose the click.
        void turns.take(last, { alive: () => waiting.has(id) && same(), tick: seconds => { mine.pause = seconds; for (const node of document.querySelectorAll('.spi-wardrobe .spw-queue-text')) node.textContent = queueText(); } })
            .catch(error => console.warn('[SP Imagen] photo queue:', error));
    }
    /** All the photos are over: what has come out, over any window and also when the wardrobe is closed. */
    function report(mine, hanging = null) {
        if (mine.told || mine.stopped || ahead(mine).length || hanging && !hanging.hung) return;
        mine.told = true;
        if (!mine.good && !mine.failed.length && !mine.left) return;
        const again = mine.failed.map(item => item.id).concat(mine.batch ? unsorted().map(outfit => outfit.id) : []), retry = [...new Set(again)].filter(id => find(id)?.photo);
        const actions = [];
        if (retry.length && (mine.failed.length || mine.left)) actions.push({ label: 'Разобрать ещё раз', run: () => { const outfits = retry.map(find).filter(outfit => outfit?.photo && (!outfit.pieces.length || outfit.rough) && !waiting.has(outfit.id) && !jobs.has(outfit.id)); if (outfits.length) sortByPhoto(outfits); void open({ queue: true }); } });
        if (!view) actions.push({ label: 'Открыть гардероб', run: () => void open() });
        oldReport = toast({ ...photoReport(mine), actions, key: 'photos' });
    }
    const queued = () => waiting.size > 0 || Boolean(looking) && (run.batch || photosOf(run) > 1);
    const queueText = () => { const total = photosOf(run); return run.pause ? 'Просмотрено ' + run.done + ' из ' + total + ', следующее фото через ' + run.pause + ' с' : 'Разбираю фото на вещи: ' + Math.min(run.done + 1, total) + ' из ' + total; };
    function queueStrip(parent) {
        const strip = el('div', 'spw-strip is-queue', '', parent);
        strip.append(waitingScene(document, 'look', { since: run.since })); strip.firstChild.classList.add('is-mini');
        el('span', 'spw-queue-text', queueText(), strip);
        control(strip, 'Остановить', stopLooking, { key: 'queue-stop' });
    }
    /** After the last photo of one hanging. Every single message was already replaced by the next one. */
    function summary(hanging) {
        if (!hanging.hung || !hanging.notes.length || hanging.ids.some(id => waiting.has(id) || looking === id)) return;
        const text = hanging.notes.splice(0).join(' ');
        if (view) say(text, true);
    }
    /** The number is saved as soon as it is a number. `requests`: how many are planned, for the time it will take. */
    function pauseField(parent, requests = 0, set = seconds => { closet().options.photoPause = seconds; saveState(); }) {
        const holder = el('label', 'spw-field spw-pause', '', parent);
        el('span', '', 'Пауза между запросами, секунд', holder);
        const node = el('input', '', '', holder), note = el('small', '', '', holder);
        node.type = 'number'; node.min = '0'; node.step = 'any'; node.inputMode = 'decimal'; node.dataset.key = 'photo-pause'; node.value = String(closet().options.photoPause);
        let kept = node.value;
        const good = () => node.value.trim() !== '' && Number.isFinite(Number(node.value)) && Number(node.value) >= 0;
        const tell = () => { const seconds = cleanPause(node.value), count = typeof requests === 'function' ? requests() : requests, time = good() ? pauseTime(count, seconds) : '';
            note.textContent = !good() ? 'Впиши число: 0 или больше.' : !seconds ? 'Без паузы сервис может ограничить доступ или заблокировать за слишком частые запросы.' : 'Фото уходят по одному, чтобы сервис не заблокировал за частые запросы.' + (time ? ' Только паузы займут около ' + time : ''); };
        node.addEventListener('input', () => { if (good()) { kept = node.value; set(Number(kept)); } tell(); });
        node.addEventListener('change', () => { if (!good()) node.value = kept; tell(); });
        tell();
        return { node, holder, tell };
    }
    function stopLooking() {
        const ids = [...waiting, ...(jobs.has(looking) ? [looking] : [])], moved = ids.some(id => find(id)?.from);
        waiting.clear(); run.stopped = true; // whoever has pressed the button knows that it is not everything
        jobs.get(looking)?.controller.abort(QUEUE_STOPPED); // a photo opened by hand is not of the queue
        refresh(); if (ids.length) say('Разбор фото остановлен.' + (moved ? ' Продолжить можно в главном меню SP Imagen: «Настройки», потом «Перенести из других расширений».' : ''));
    }
    async function addPhotos(files, person) {
        const images = [...files].filter(file => !file.type || file.type.startsWith('image/'));
        if (!images.length) { say('Это не картинка. Подойдут JPG, PNG и WebP.', true); return; }
        const bag = tab === 'collections' ? show.opened() : ''; // the user may open another one while the photos arrive
        if (tab === 'collections' && !bag) { tab = 'outfits'; view?.render(); } // dropped on the shelf of collections: the photo hangs with the outfits, so show it there
        const type = tab === 'outfits' ? filter : 'other'; // the same with the categories
        const fit = bag && person?.inLibrary && closet().options.tryNew ? { person, bag, off: false } : null;
        const hanging = { ids: [], notes: [], hung: false }, lost = []; // lost: photos that were not hung at all
        for (const [index, file] of images.entries()) {
            try {
                say(images.length > 1 ? 'Вешаю фото ' + (index + 1) + ' из ' + images.length + '…' : 'Вешаю фото…');
                checkRoom(); // before the file lands on the disk
                const image = await shrinkPhoto(file);
                const photo = await storeImage(image);
                const outfit = newOutfit(person, { photo, type: knownType(closet(), type) });
                if (!outfit.photo) { closet().outfits.pop(); throw new Error('Таверна вернула неизвестный путь к файлу.'); }
                show.adopt(outfit, bag);
                save();
                say(bag ? 'Фото в коллекции и на общих вешалках.' : 'Фото на вешалке.');
                // One photo at a time: many parallel requests hit provider limits.
                if (closet().options.autoDescribe || fit) lookLater(outfit.id, now => now.photo === photo ? image : '', null, fit, hanging);
            } catch (error) {
                const text = (file.name ? file.name + ': ' : '') + String(error?.message || error);
                hanging.notes.push(text); lost.push(text); if (view) say(text, true);
            }
        }
        hanging.hung = true; summary(hanging);
        if (hanging.run && !hanging.run.told) { hanging.run.notes.push(...lost); report(hanging.run, hanging); }
        else if (lost.length) toast({ kind: 'error', title: 'Не все фото повешены', lines: lost, key: 'photos' });
    }

    // Outfits of other extensions ---------------------------------------------

    function foreignRails() {
        const st = getContext();
        return importedOutfits(st?.extensionSettings, { personas: st?.powerUserSettings?.personas || {}, persona: st?.name1 || '' });
    }
    const movedAlready = () => new Set([...closet().outfits.flatMap(outfit => [outfit.from, ...(outfit.also || [])]), ...closet().looks.map(look => look.from)].filter(Boolean));
    const outfitsWord = n => plural(n, 'образ', 'образа', 'образов'), hairWord = n => plural(n, 'причёска', 'причёски', 'причёсок');
    /** "3 наряда и 2 причёски" */
    const railWords = ({ clothes, hair }) => [clothes && plural(clothes, 'наряд', 'наряда', 'нарядов'), hair && hairWord(hair)].filter(Boolean).join(' и ');
    const sourcesOf = rails => { const full = rails.filter(rail => rail.items.length); return [...new Set((full.length ? full : rails).map(rail => rail.source))].join(' и '); };
    /** How many outfits are still there and not here. A shared copy of a personal outfit is not a new one. */
    function foreignLeft(rails = foreignRails()) {
        const here = movedAlready();
        return rails.flatMap(rail => rail.items).filter(item => !item.twin && !here.has(item.from)).length;
    }
    /** Those worth a line, { clothes, hair }: what the user has seen in the moving window and left there is not news. */
    function foreignNews(rails) {
        const home = closet();
        // Earlier the first move hid the offer for good, and outfits hung there later were never mentioned. That is undone once.
        if (!Array.isArray(home.moveSeen)) { home.moveSeen = []; if (home.moveHidden && movedAlready().size) home.moveHidden = false; }
        if (home.moveHidden) return { clothes: 0, hair: 0 };
        const here = movedAlready(), seen = new Set(home.moveSeen);
        const fresh = (rails || foreignRails()).flatMap(rail => rail.items).filter(item => !item.twin && !here.has(item.from) && !seen.has(item.from)), hair = fresh.filter(item => item.hair).length;
        return { clothes: fresh.length - hair, hair };
    }
    const movingText = () => 'Переношу: ' + moving.done + ' из ' + moving.total;
    /** Moved outfits whose photo nobody has looked at yet. */
    const unsorted = () => closet().outfits.filter(outfit => outfit.from && outfit.photo && (!outfit.pieces.length || outfit.rough) && !waiting.has(outfit.id) && !jobs.has(outfit.id));
    function sortByPhoto(outfits) {
        const batch = { failed: 0, ids: outfits.map(outfit => outfit.id) };
        for (const id of batch.ids) lookLater(id, undefined, batch);
    }

    /** The photos of things that become one outfit. A lost file must not lose the rest. */
    async function gatherPhotos(images, signal) {
        const blobs = [];
        for (const image of images) try {
            const answer = await fetch(image, { credentials: 'same-origin', signal });
            if (!answer.ok) continue;
            const blob = await answer.blob();
            (await loadBitmap(blob)).close?.();
            blobs.push(blob);
        } catch (error) { if (signal.aborted) throw error; }
        return blobs;
    }
    async function moveSet({ items, name, person }, signal) {
        const set = joinItems(items, name), blobs = await gatherPhotos(set.images, signal);
        if (!blobs.length && !set.pieces.length) throw Object.assign(new Error('фото не загрузились'), { picture: true });
        const photo = blobs.length ? await storeImage(blobs.length > 1 ? await photoSheet(blobs) : await shrinkPhoto(blobs[0])) : '';
        const outfit = newOutfit(person, { name: set.name || 'Новый образ', type: set.type, photo, pieces: set.pieces, partial: set.pieces.length > 0 && looksPartial(set.type, set.pieces), rough: set.pieces.length > 0,
            from: set.from, also: set.also, sheet: blobs.length, ...(set.addedAt ? { createdAt: set.addedAt } : {}) });
        if (photo && !outfit.photo) { closet().outfits = closet().outfits.filter(other => other !== outfit); throw new Error('Таверна вернула неизвестный путь к файлу.'); }
        return blobs.length === set.images.length ? '' : blobs.length ? 'some' : 'lost';
    }
    /** picked: [{ item, person }] or, for things worn together, [{ items, name, person }]; person is null for the shared rail. The originals stay where they are. */
    async function moveIn(picked) {
        if (moving || !picked.length) return;
        const controller = new AbortController(), run = moving = { done: 0, total: picked.length, moved: 0, hair: 0, bare: 0, tied: 0, looks: [], lost: 0, some: 0, failed: [], stopped: '', controller };
        const before = new Set(closet().outfits.map(outfit => outfit.id));
        let broken = 0;
        refresh();
        for (const { items, name, person, item = { name: name || items[0].name, from: items[0].from } } of picked) {
            if (controller.signal.aborted) { run.stopped = 'Остановлено.'; break; }
            if (!item.hair) try { checkRoom(); } catch (error) { run.stopped = String(error.message); break; }
            try {
                const here = movedAlready();
                if (items) {
                    const left = items.filter(one => !here.has(one.from));
                    if (left.length) { const gone = await moveSet({ items: left, name, person }, controller.signal); if (gone) run[gone]++; run.moved++; saveState(); }
                } else if (!here.has(item.from)) {
                    let photo = '', reason = '';
                    // `load`: a picture that does not lie in a file, for example in the database of the browser.
                    if (item.image || item.load) {
                        let image = '';
                        try {
                            const answer = item.load ? null : await fetch(item.image, { credentials: 'same-origin', signal: controller.signal });
                            if (answer && !answer.ok) throw new Error('файл фото не найден');
                            image = await shrinkPhoto(answer ? await answer.blob() : await item.load());
                        } catch (error) {
                            if (controller.signal.aborted) continue;
                            reason = error?.name === 'TypeError' ? item.image?.startsWith('data:') ? 'фото повреждено' : 'фото не загрузилось' : String(error?.message || error);
                            if (!item.text) throw Object.assign(new Error(reason), { picture: true });
                        }
                        if (image) photo = await storeImage(image);
                    }
                    if (item.hair) {
                        const look = vanity.takeHair(person, { name: nameless(item.name) ? '' : item.name, photo, text: item.text, from: item.from, addedAt: item.addedAt });
                        if (photo && !look.photo) { closet().looks = closet().looks.filter(other => other !== look); throw new Error('Таверна вернула неизвестный путь к файлу.'); }
                        run.hair++; run.looks.push(look.id); if (!look.pieces.length) run.bare++; if (reason) run.lost++;
                        saveState(); broken = 0; run.done++; view?.moved(); mover?.step();
                        continue;
                    }
                    const pieces = roughPieces(item.text);
                    const outfit = newOutfit(person, { name: item.name || 'Новый образ', type: item.type, photo, pieces, partial: item.single === true || pieces.length > 0 && looksPartial(item.type, pieces), rough: pieces.length > 0, from: item.from, ...(item.addedAt ? { createdAt: item.addedAt } : {}) });
                    if (photo && !outfit.photo) { closet().outfits = closet().outfits.filter(other => other !== outfit); throw new Error('Таверна вернула неизвестный путь к файлу.'); }
                    run.moved++; if (reason) run.lost++;
                    saveState(); // a page closed halfway keeps what has arrived
                }
                broken = 0;
            } catch (error) {
                if (controller.signal.aborted) continue;
                run.failed.push((item.name || 'Без названия') + ': ' + String(error?.message || error));
                // A spoiled picture is only its own trouble. A disk that takes no files is everybody's.
                if (!error?.picture && ++broken >= 3) { run.stopped = 'Таверна не сохраняет файлы, остальное не переношу.'; run.done++; break; }
            }
            run.done++;
            view?.moved(); mover?.step();
        }
        // Stopped on the very last thing: it was not left there on purpose and will be offered again.
        if (!run.stopped && controller.signal.aborted && run.done < run.total) run.stopped = 'Остановлено.';
        moving = null;
        run.fresh = new Set([...closet().outfits.map(outfit => outfit.id).filter(id => !before.has(id)), ...run.looks]);
        for (const { outfit, look } of tiesOf(closet(), wornTogether(getContext()?.extensionSettings), run.fresh)) { vanity.pin(outfit, look, true); run.tied++; }
        // The rest was left there on purpose, and a moved outfit deleted here must not be offered again and again.
        if ((run.moved || run.hair) && !run.stopped) closet().moveSeen = [...new Set([...(closet().moveSeen || []), ...foreignRails().flatMap(rail => rail.items).map(item => item.from)])];
        const shown = Boolean(mover);
        if (shown) mover.result = run;
        save();
        if (!shown) void view?.reload(); // new owners among the people
        const text = 'Перенесено: ' + ([run.moved && outfitsWord(run.moved), run.hair && hairWord(run.hair)].filter(Boolean).join(' и ') || 'ничего') + '.' + (run.lost ? ' Без фото, только описание: ' + run.lost + '.' : '') + (run.some ? ' Не все фото собранных образов нашлись: ' + run.some + '.' : '')
            + (run.failed.length ? ' Не получилось: ' + run.failed.length + '.' : '') + (run.stopped ? ' ' + run.stopped : '')
            + (!shown && unsorted().length ? ' Разобрать фото на вещи можно в главном меню SP Imagen: «Настройки», потом «Перенести из других расширений».' : '');
        say(text, Boolean(run.failed.length));
    }

    async function replacePhoto(id, file) {
        const image = await shrinkPhoto(file), photo = await storeImage(image), outfit = find(id);
        if (!outfit) { await dropImage(photo); return; }
        const old = outfit.photo;
        outfit.photo = photo; delete outfit.sheet; if (old) outfit.newPhoto = true; save();
        if (old && !vanity.adopt(id, old)) await dropImage(old).catch(() => {});
        say('Фото заменено. Список вещей прежний: нажми «Посмотреть на фото», чтобы описать заново.');
    }
    const outfitQuestion = (id, after, shelf = '') => ({ title: 'Удалить «' + (find(id)?.name || 'образ') + '»?', note: (shelf ? 'Образ пропадёт из гардероба совсем, а не только из коллекции: и вещи, и фото, и картинки.' : 'Пропадут вещи, фото и картинки этого образа.') + (find(id)?.owner ? '' : ' Он общий и пропадёт у всех героев.'), tip: shelf ? 'Убрать только из коллекции можно под «⋯».' : '', run: () => { void removeOutfit(id); after?.(); } });
    async function removeOutfit(id) {
        const outfit = find(id);
        if (!outfit) return;
        jobs.get(id)?.controller.abort(); waiting.delete(id);
        closet().outfits = closet().outfits.filter(item => item.id !== id);
        for (const item of closet().collections) item.outfits = item.outfits.filter(other => other !== id);
        for (const [key, value] of Object.entries(closet().favourites)) if (value === id) delete closet().favourites[key];
        const kept = vanity.adopt(id, outfit.photo) ? outfit.photo : '';
        save();
        const left = (await Promise.allSettled(outfitFiles(outfit).filter(file => file !== kept).map(dropImage))).filter(result => result.status === 'rejected');
        say(left.length ? 'Образ удалён, но файл фото остался на диске.' : '«' + outfit.name + '» удалён.');
    }

    const keepDrawn = async source => storeImage(await shrinkPhoto(await (await fetch(source)).blob()));
    /** The outfit with English descriptions; null when it was deleted meanwhile. */
    /** `wanted`: only the things that are drawn are translated, the others would cost a request for nothing. */
    async function outfitInEnglish(id, signal, wanted = () => true) {
        // The note of a thing is translated in the common list only, so it is looked for there first.
        const russian = russianWords({ pieces: englishPieces((painted(id)?.pieces || []).filter(wanted), closet().words) });
        if (russian.length) await translate(russian, signal);
        const outfit = painted(id);
        return outfit ? { ...outfit, pieces: englishPieces(outfit.pieces, closet().words) } : null;
    }
    // The back side ------------------------------------------------------------

    /** An outfit or a hairstyle of the table: both have a back. */
    const ownerOf = id => find(id) || vanity.get(id) || null;
    const backsBefore = new Map(); // what a new description of the back has replaced: { id: { piece: { was, made } } }
    const describeBack = (id, byPhoto) => job(id, byPhoto ? 'Смотрю на спину…' : 'Додумываю спину…', async signal => {
        const owner = ownerOf(id), photo = byPhoto ? owner.photoBack : '', bare = withoutWords(owner.pieces);
        // Without a photo only what has no words yet is worked out: what is written there may be the player's own.
        const pieces = structuredClone(!byPhoto && bare.length ? bare : withBack(owner.pieces));
        if (!pieces.length) throw new Error('Сначала опиши вещи спереди: пока непонятно, что искать сзади.');
        const found = await describeBacks({ pieces, imageDataUrl: photo ? await photoData(photo) : '', tags: closet().options.tagWords, hint: await wishesFor(owner.owner), prompt: resolveCodePrompt(getState().codePrompts, 'wardrobe_back'),
            vision: closet().vision, textApi: getState().textApi, context: getContext(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        const live = ownerOf(id);
        if (!live) return;
        if (photo && live.photoBack !== photo) throw new Error('Фото сменилось, пока модель смотрела. Нажми «Посмотреть на фото сзади» ещё раз.');
        const before = {}, english = englishPieces(pieces, closet().words);
        let taken = 0;
        for (const piece of live.pieces) {
            const at = pieces.findIndex(item => item.id === piece.id), same = part => at >= 0 && [pieces[at][part], english[at][part]].includes(piece[part]);
            // What was typed meanwhile is the player's word. A translation made meanwhile is still the same thing.
            if (!Object.hasOwn(found, piece.id) || !same('text') || !same('back')) continue;
            taken++;
            if (piece.back === found[piece.id]) continue;
            before[piece.id] = { was: piece.back, made: found[piece.id] }; piece.back = found[piece.id];
        }
        if (Object.keys(before).length) backsBefore.set(id, before);
        save();
        if (!taken) { say('«' + live.name + '»: пока модель думала, вещи поменялись. Оставила как у тебя.'); return; }
        const left = withoutWords(live.pieces);
        const told = '«' + live.name + '»: спина описана.' + (left.length ? (byPhoto ? ' На фото не нашлось: ' : ' Без описания остались: ') + left.map(piece => piece.label).join(', ') + '.' : '');
        say(told);
        if (!view) toast({ title: 'Всё готово!', lines: [told], key: 'wardrobe' });
    }, byPhoto ? { kind: 'see-back', photo: ownerOf(id)?.photoBack || '' } : { kind: 'back' });
    async function putBackPhoto(id, file) {
        if (!file || jobs.has(id)) return;
        try {
            const photo = await storeImage(await shrinkPhoto(file)), owner = ownerOf(id);
            if (!owner) { await dropImage(photo); return; }
            const old = owner.photoBack;
            owner.photoBack = photo; save();
            if (old) await dropImage(old).catch(() => {});
            if (closet().options.autoDescribe && withBack(owner.pieces).length && !jobs.has(id)) void describeBack(id, true);
            else say('Фото сзади добавлено.' + (withBack(owner.pieces).length ? ' Нажми «Посмотреть на фото сзади», чтобы описать спину.' : ''));
        } catch (error) { say(String(error?.message || error), true); }
    }
    async function removeBackPhoto(id) {
        const owner = ownerOf(id), old = owner?.photoBack;
        if (!old) return;
        delete owner.photoBack; if (owner.cover === 'photo-back') { if (find(id)) owner.cover = 'photo'; else delete owner.cover; }
        save(); say('Фото сзади убрано. Описание спины осталось.');
        await dropImage(old).catch(() => {});
    }
    /** «Спереди | Сзади»: which side of the clothes is looked at. */
    function sideSwitch(parent, back, set, key) {
        const box = el('div', 'spw-source-pick is-two spw-sides', '', parent); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'С какой стороны смотрим');
        for (const [value, label] of [[false, 'Спереди'], [true, 'Сзади']]) control(box, label, () => { if (back !== value) set(value); }, { key: key + (value ? '-back' : '-front') }).setAttribute('aria-pressed', String(back === value));
        return box;
    }
    /** What is known about the back and where to get it from. */
    function backTools(parent, owner, key) {
        const { id } = owner, busy = jobs.has(id), all = withBack(owner.pieces), bare = withoutWords(owner.pieces), box = el('div', 'spw-backs', '', parent);
        if (all.length && bare.length) el('p', 'spw-hint', (bare.length === all.length ? 'Спина не описана.' : 'Спина не описана у: ' + bare.map(piece => piece.label).join(', ') + '.') + ' Пока так, сзади рисуется то же, что спереди.', box);
        const row = el('div', 'spw-actions', '', box);
        control(row, owner.photoBack ? 'Заменить фото сзади' : 'Добавить фото сзади', () => pickFiles({}, ([file]) => putBackPhoto(id, file)), { glyph: 'camera', key: key + '-photo', title: 'Те же вещи со спины. Модель опишет, как они выглядят сзади' }).disabled = busy;
        if (all.length) {
            if (owner.photoBack) control(row, 'Посмотреть на фото сзади' + (bare.length ? '' : ' заново'), () => void describeBack(id, true), { glyph: 'eye', key: key + '-look', title: 'Один запрос к модели, которая смотрит на фото' }).disabled = busy;
            control(row, bare.length || !all.length ? 'Додумать по виду спереди' : 'Додумать заново', () => void describeBack(id, false), { glyph: 'pencil', key: key + '-guess', title: 'Когда фото сзади нет. Один запрос к текстовой модели, картинка не рисуется' }).disabled = busy;
        }
        if (backsBefore.has(id) && !busy) control(row, 'Вернуть прежнее описание спины', () => {
            const live = ownerOf(id), before = backsBefore.get(id); backsBefore.delete(id);
            // What was corrected by hand since then stays.
            for (const piece of live?.pieces || []) if (Object.hasOwn(before, piece.id) && piece.back === before[piece.id].made) { if (before[piece.id].was === undefined) delete piece.back; else piece.back = before[piece.id].was; }
            save(); say('Прежнее описание спины вернулось.');
        }, { className: 'is-quiet', key: key + '-undo' });
        return box;
    }
    /** Every thing with the words for its back. Empty means nobody has described it, the mark means that nothing of it is seen from there. */
    const unseen = new Map(); // the words of a thing that was marked as not seen from behind: the second press gives them back
    function backFields(parent, owner, after = () => {}) {
        for (const piece of withBack(owner.pieces)) {
            const live = () => ownerOf(owner.id)?.pieces.find(item => item.id === piece.id), line = el('div', 'spw-back-row', '', parent), head = el('div', 'spw-back-head', '', line);
            tile(head, piece); el('strong', '', piece.label, head).lang = 'ru';
            const text = growing(el('textarea', 'spw-en', '', line)); text.rows = 1; text.dataset.key = 'back-' + piece.id; text.setAttribute('aria-label', piece.label + ': как выглядит сзади');
            let held = ''; // what the field was filled with: left alone, it has nothing to say, even if the words were translated meanwhile
            const hidden = control(head, 'Сзади не видно', () => {
                const item = live(); if (!item) return;
                if (item.back !== '') { if (item.back) unseen.set(item.id, item.back); item.back = ''; }
                else if (unseen.has(item.id)) { item.back = unseen.get(item.id); unseen.delete(item.id); } else delete item.back;
                show(); after(); saveQuietly();
            }, { className: 'is-quiet', key: 'back-off-' + piece.id, title: 'Для галстука, кулона, броши: на картинке со спины этого не будет' });
            const show = () => { const item = live(); if (!item) return; text.value = item.back || ''; held = text.value; text.disabled = item.back === ''; text.placeholder = item.back === '' ? 'Со спины не рисуется' : 'Не описано. Например: открытая спина, шнуровка до талии'; hidden.setAttribute('aria-pressed', String(item.back === '')); };
            text.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); text.blur(); } });
            text.addEventListener('change', () => {
                if (text.value === held) return;
                const item = live(), next = normalizePiece({ ...piece, back: text.value })?.back || '';
                if (!item || item.back === '' || next === (item.back || '')) { if (item) text.value = item.back || ''; return; }
                if (next) item.back = next; else delete item.back;
                show(); after(); saveQuietly();
            });
            show();
        }
    }

    /** Everything a drawing of the outfit may show, and what of it is taken off in this chat. */
    const drawable = (person, id) => { const now = person ? wearing(person) : null; return now?.outfit.id === id ? { pieces: now.outfit.pieces, off: now.off } : { pieces: painted(id)?.pieces || [], off: new Set() }; };
    const tryOn = (person, id, open = show.opened(), back = false, without = null, view = '') => job(id, 'Готовлю промпт', async signal => {
        const library = await readLibrary(), entry = library.personas?.[person.card || person.key] || library.characters?.[person.card || person.key];
        if (!entry) throw new Error('Для примерки нужна внешность: добавь ' + person.name + ' в библиотеку.');
        let outfit = find(id);
        const young = isYoung(String(entry.base || ''));
        // Asked anew after every wait: the words may have been translated, and the make-up of the table changed.
        // `without`: what the player has left out of this one picture. Then the list of the drawing window decides, not what is taken off in the chat.
        const ticked = () => { const { pieces, off } = drawable(person, id); return pieces.filter(piece => !(without || off).has(piece.id)); }, pick = () => young ? youngWear(ticked()).pieces : ticked(), told = () => englishPieces(pick(), closet().words);
        // Every piece of clothing may be left out: the person is drawn naked, a young one in plain clothes.
        const naked = () => stripped(drawable(person, id).pieces, ticked());
        if (!outfit?.pieces.length || !ticked().length && !naked()) throw new Error('Сначала опиши вещи: рисовать пока нечего.');
        if (needsTranslation(told())) {
            await translate(russianWords({ pieces: told() }), signal);
            outfit = find(id);
            if (!outfit) return;
        }
        const covers = young && youngWear(ticked()).plain;
        if (back && !covers && !naked() && !backPieces(pick()).length) throw new Error('Сзади из этого ничего не видно, рисовать нечего.');
        const backdrop = await show.backdropWords(outfit, person, signal, open);
        outfit = find(id);
        if (!outfit) return;
        const worn = pick(), look = { ...(back ? { behind: true } : {}), name: person.name, names: [person.name, ...person.aliases], outfit: id, off: outfit.pieces.filter(piece => !worn.some(item => item.id === piece.id)).map(piece => piece.id) };
        // A grown-up person without the top or the bottom is drawn so, with the marks and the anatomy of the card; a young one gets plain clothes for what is left out.
        const onStep = drawingSteps(id, back ? 'Рисую со спины' : 'Рисую образ'), plain = young && youngWear(ticked()).plain;
        const bare = young ? (plain ? '' : youngWords(entry, drawable(person, id).pieces, worn)) : bareWords(entry, drawable(person, id).pieces, worn, { behind: back });
        const source = await drawImage(tryOnPrompt({ entry, outfit, pieces: told(), backdrop, behind: back, worn: true, plain, bare, view: view || autoFrame(worn, bare) }), signal, look, onStep);
        onStep('save');
        const path = await keepDrawn(source);
        outfit = find(id);
        if (!outfit) { await dropImage(path); return; }
        const key = back ? fromBehind(person.key) : person.key, old = outfit.tryOns[key];
        outfit.tryOns[key] = path; // The mirror stays with the front: the back is one press of the arrow away, and the drawing window shows it at once.
        if (!back) mirrorPhoto = id + '|tryon';
        save();
        if (old) await dropImage(old).catch(() => {});
        say((back ? 'Вид сзади готов.' : 'Картинка готова.') + (young && plain ? ' Герой юный, поэтому вместо снятой одежды простые футболка и шорты.' : young && bare ? ' Герой юный, поэтому вместо снятого простая одежда.' : ''));
    }, { count: 'шаг 1 из 4' });

    // Shared pieces of the view ----------------------------------------------

    let fileInput = null; // held, so that a detached input is not collected before the choice is made
    /** Every photo that comes from outside may be cut first; a closed window means that nothing is taken. */
    async function cropped(files, multiple, done) {
        const ready = await cropPhotos(files, { multiple });
        if (ready?.length) await done(ready);
    }
    function pickFiles({ multiple = false } = {}, done) {
        const input = fileInput = document.createElement('input');
        input.type = 'file'; input.accept = 'image/*'; input.multiple = multiple;
        input.addEventListener('change', () => { if (input.files?.length) void cropped([...input.files], multiple, done); });
        input.click();
    }
    // A hundred big photos at once hold the window back for a second on a phone:
    // a picture is asked for when it comes near the screen. What has been seen comes at once.
    const seen = new Set(), late = new WeakMap(), near = typeof IntersectionObserver === 'function' ? new IntersectionObserver(rows => {
        for (const { isIntersecting, target } of rows) if (isIntersecting) { near.unobserve(target); const src = late.get(target); seen.add(src); target.src = src; }
    }, { rootMargin: '300px', scrollMargin: '300px' }) : null;
    function picture(parent, src, alt = '') {
        const image = el('img', '', '', parent);
        image.loading = 'lazy'; image.decoding = 'async'; image.alt = alt;
        if (!near || seen.has(src)) image.src = src; else { late.set(image, src); near.observe(image); }
        image.addEventListener('error', () => { image.replaceWith(el('span', 'spw-lost', 'Файл фото не найден')); }, { once: true });
        return image;
    }
    /** Everything that shows this outfit: its photo and the drawings of it. */
    function picturesOf(outfit) {
        const whose = name => { const { key, back } = sideOfKey(name), who = view?.roster?.find(item => item.key === key); return (key === ON_MANNEQUIN ? 'на манекене' : 'примерка' + (who ? ': ' + who.name : '')) + (back ? ', сзади' : ''); };
        return [{ src: outfit.photo, label: outfit.name + ' · фото' }, { src: outfit.photoBack || '', label: outfit.name + ' · фото сзади' }, ...Object.entries(outfit.tryOns).map(([key, src]) => ({ src, label: outfit.name + ' · ' + whose(key) }))];
    }
    /** `list` is asked for at the press: by then a new picture may have been drawn. */
    function zoomable(parent, label, list, src, options) {
        return zoomButton(parent, label, node => enlarge(node, list(), src), options);
    }
    function enlarge(node, list, src) {
        const set = pictureSet(list, src);
        if (set.items.length) viewImage(node, set.items[set.start].src, set.items[set.start].label, set);
    }
    function tag(parent, outfit) {
        const note = el('span', 'spw-tag', '', parent);
        if (!outfit.pieces.length) el('i', '', 'Вещей пока нет', note);
        for (const piece of outfit.pieces.slice(0, 5)) el('i', '', piece.label, note);
        if (outfit.pieces.length > 5) el('i', '', 'и ещё ' + (outfit.pieces.length - 5), note);
    }
    /** What a thing looks like, next to its name: a garment by its words, make-up as on the dressing table. A real picture comes first. */
    function tile(parent, piece, who) {
        const box = el('span', 'spw-tile', '', parent); box.setAttribute('aria-hidden', 'true');
        let look = '';
        box.show = item => {
            const src = isPaint(item) ? vanity.thingPicture(item, who) : '';
            const next = isPaint(item) ? 'paint|' + [item.slot, item.label, item.text, src].join('|') : garmentLook(item); if (next === look) return;
            const kind = next.split('|')[0], fresh = look && kind !== look.split('|')[0]; look = next;
            box.replaceChildren(isPaint(item) ? src ? el('img', 'spw-real') : thingFigure(item) : garmentFigure(item));
            if (src) { const image = box.firstChild; image.alt = ''; image.decoding = 'async'; image.addEventListener('error', () => image.replaceWith(thingFigure(item)), { once: true }); image.src = src; }
            if (fresh) box.firstChild.classList.add('is-fresh');
        };
        box.show(piece);
        return box;
    }
    /** Whether this window already has a stop button for the job: in the frame of its picture, or beside the queue of photos. */
    function stopSeen(line, id) {
        const stops = line.parentElement?.querySelectorAll('[data-key="' + CSS.escape('stop-' + id) + '"],[data-stops="' + CSS.escape(id) + '"]' + (id === looking ? ',[data-key="queue-stop"]' : '')) || [];
        return [...stops].some(stop => !stop.closest('details:not([open])') && stop.getClientRects().length > 0 && getComputedStyle(stop).visibility !== 'hidden');
    }
    const lines = new WeakMap(); // line → its check
    /** The frames have changed: a new one has come, or a turned phone has made one too small for its button. */
    function watchStops(line) { lines.get(line)?.(); }
    /** One stop button for one picture. The line at the bottom is only for a job whose button is not in this window: the first such one of `ids`. */
    function workLine(line, ids = [...jobs.keys()]) {
        const wanted = [...new Set([ids].flat())].filter(id => jobs.has(id));
        let shown = null, held = [];
        const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (line.isConnected && lines.get(line) === check) check(); else sizes.disconnect(); }) : null;
        function show(id) {
            if (id === shown) return;
            shown = id; line.replaceChildren();
            const current = jobs.get(id);
            if (!current) return;
            line.append(waitingScene(document, current.kind, current)); line.firstChild.classList.add('is-mini');
            const words = el('span', 'spw-work-words', '', line), plain = value => String(value).replace(/…$/, ''), text = el('span', '', plain(current.label), words);
            words.append(' ', waitingTime(document, current.since));
            current.views.add({ node: text, set: label => { text.textContent = plain(label); } });
            control(line, 'Остановить', () => current.controller.abort(), { className: 'is-quiet', key: 'work-' + id });
        }
        function check() {
            const id = wanted.find(one => jobs.has(one) && !stopSeen(line, one));
            show(id || ''); line.classList.toggle('is-doubled', !id);
            const frames = wanted.length && line.parentElement ? [...line.parentElement.querySelectorAll('.spw-busy .spw-btn')] : [];
            if (!sizes || frames.length === held.length && frames.every((frame, at) => frame === held[at])) return;
            sizes.disconnect(); held = frames; for (const frame of frames) sizes.observe(frame);
        }
        show(wanted[0] || ''); lines.set(line, check);
        // The pictures of the window may be drawn after the line.
        queueMicrotask(() => { if (lines.get(line) === check) check(); });
    }
    function busyNote(parent, id) {
        const current = jobs.get(id);
        if (!current) return null;
        const shown = waitingView(document, { ...current, text: current.label }), note = shown.node;
        note.classList.add('spw-busy'); parent.append(note); current.views.add(shown);
        control(shown.inside, 'Остановить', event => { event.stopPropagation(); current.controller.abort(); }, { className: 'is-quiet', key: 'stop-' + id });
        queueMicrotask(() => { const line = note.closest('.spi-wardrobe')?.querySelector('.spw-work'); if (line) watchStops(line); });
        return note;
    }

    const wordsOf = outfit => [outfit.name, ...outfit.pieces.flatMap(piece => [piece.label, piece.text])].join(' ').toLocaleLowerCase();
    function searchField(parent, value, done) {
        const field = el('input', 'spw-search', '', parent);
        field.type = 'search'; field.value = value; field.placeholder = 'Найти: свитер, чёрное…';
        field.setAttribute('aria-label', 'Найти образ или вещь'); field.dataset.key = 'search';
        field.addEventListener('input', () => done(field.value));
        return field;
    }
    const miniStyles = createMiniStyles({ el, control, icon, shell, theme, closet, saveState, pictureSources, refresh, view: () => view });
    const vanity = createVanity({
        miniStyles, el, control, icon, askTwice, plural, picture, zoomable, busyNote, workLine, closet, find, jobs, job, say, save, saveQuietly, refresh, wearing, here, keepIds,
        faceWorn: person => faceWorn(closet(), wornState(), person, story()), windowOpen: () => Boolean(view), translate, drawingSteps, pickFiles, wordsOf, searchField,
        readLibrary, openLibrary, drawImage, storeImage, dropImage, shrinkPhoto, photoData, keepDrawn, toast, onWornChange, saveChatSoon: chatSaver.soon, turns, sideSwitch, backTools, backFields, removeBackPhoto, step, pictureSources, portraitOf,
        prompt: key => resolveCodePrompt(getState().codePrompts, key), textApi: () => getState().textApi, context: getContext,
    });
    /** One thing of the drawing window as it is stored: in the outfit itself, or in the look of the table it came from. */
    const stored = {
        get: (id, piece) => (piece.look ? vanity.get(piece.look) : find(id))?.pieces.find(item => item.id === piece.id),
        home: (id, piece) => piece.look ? vanity.get(piece.look) : find(id),
        /** Nothing is drawn anew: the press that ended the typing must reach its button. */
        put: (id, piece, next) => {
            const item = stored.get(id, piece); if (!item) return;
            if (piece.look) vanity.reword(piece.look, piece.id, next); else { rewrite(item, next); delete find(id).rough; }
            saveState(); onWornChange();
        },
    };
    const show = createShow({
        scenery, stored, partChoice: (...given) => partChoice(...given), wearing,
        miniStyles, el, control, icon, askTwice, plural, picture, picturesOf, zoomable, enlarge, tag, busyNote, workLine, watchStops, shell, theme, closet, find, say, save, saveState, refresh, job, jobs, step, drawingSteps, pickFiles, addPhotos, wearRandom, wordsOf, searchField,
        cropped, cropping: () => Boolean(cropPhotos.isOpen?.()), readLibrary, drawImage, storeImage, dropImage, shrinkPhoto, keepDrawn, inEnglish: outfitInEnglish, addWords, mix: () => mix, sideSwitch, backTools, tryOn, drawable, tile, openMenu, askDelete, binButton, openLibrary: () => void openLibrary().then(() => view?.reload()).then(() => view?.child?.render()),
        prompt: key => resolveCodePrompt(getState().codePrompts, key), textApi: () => getState().textApi, context: getContext,
        person: () => view?.roster?.find(item => item.key === showing) || view?.roster?.[0],
        showPerson: key => { showing = key; chose(view?.roster); mirrorPhoto = ''; noting = ''; view?.render(); }, view: () => view, render: () => view?.render(), focus: key => view?.focus(key), onShelf: () => tab === 'collections', toShelf: () => { tab = 'collections'; }, drawCards: (...row) => view?.cards(...row),
    });

    const mix = createMix({
        el, control, icon, plural, picture, picturesOf, enlarge, shell, theme, closet, find, newOutfit, save, say, searchField, view: () => view, adopt: (outfit, bag) => show.adopt(outfit, bag),
        type: () => tab === 'outfits' && outfitTypes(closet()).some(([id]) => id === filter) ? filter : '',
        /** The new outfit is in sight, whatever the rail was showing. */
        hung: outfit => { search = ''; if (filter !== outfit.type) filter = 'all'; view?.render(); view?.focus('wear-' + outfit.id); view?.reveal('wear-' + outfit.id); },
    });
    const versions = createVersions({
        el, control, icon, plural, picture, shell, theme, closet, save, saveState, storeImage, shrinkPhoto, openMenu, pinVersion, chatOpen: () => chatOpen(), wearing, wear, say,
        view: () => view, reload: () => view?.reload(), focus: key => view?.focus(key), look: person => { showing = person.key; chose(view?.roster); mirrorPhoto = ''; noting = ''; },
    });
    const kinds = createKinds({
        el, control, icon, askTwice, closet, find, say, save, saveState, picture, picturesOf, zoomable, tag, wordsOf, searchField,
        filter: () => tab === 'outfits' ? filter : 'all', setFilter: id => { filter = id; search = ''; }, count: id => { const who = view?.roster?.find(item => item.key === showing) || view?.roster?.[0]; return (who ? outfitsFor(closet(), who) : closet().outfits).filter(outfit => outfit.type === id).length; },
        render: () => view?.render(), focus: key => view?.focus(key), recount: () => view?.recount(),
    });

    // Main window --------------------------------------------------------------

    /** The player has chosen whose clothes to look at: that survives a reload of the page. */
    function chose(roster) {
        const who = roster?.find(item => item.key === showing), last = closet().last, chat = String(getContext()?.chatId || '');
        if (!who || last?.key === who.key && last.chat === chat) return;
        closet().last = { key: who.key, chat }; saveState();
    }

    /** person: whose wardrobe to show; create: hang the clothes from the chat there at once. */
    async function open({ person: wantedPerson = '', create = false, queue = false, above = false } = {}) {
        if (view) { document.querySelector('.spi-overlay.spi-collapsed > .spi-wardrobe .spi-minimize')?.click(); if (queue) view.toQueue(); return view.closed; }
        // In another chat it is decided anew, see whoFirst().
        if (lastChat !== getContext()?.chatId) { lastChat = getContext()?.chatId; showing = ''; }
        if (wantedPerson) { showing = wantedPerson; mirrorPhoto = ''; filter = 'all'; search = ''; }
        noting = ''; tab = 'outfits'; kinds.reset(); show.reset(); // the guide and the chat buttons expect the hangers
        repairOutfits(closet()); nameMoved();
        let library = {};
        const { dialog, closed } = shell('Гардероб', 'spi-wardrobe', { back: true, styles: true });
        theme(dialog);
        if (above) dialog.parentElement?.classList.add('spi-over-library');
        const people = el('div', 'spw-people', '', dialog);
        people.setAttribute('role', 'group'); people.setAttribute('aria-label', 'Чей гардероб');
        const tabs = el('div', 'spw-tabs', '', dialog); // outside of everything that scrolls: always at hand
        const room = el('div', 'spw-room', '', dialog);
        const mirror = el('section', 'spw-mirror', '', room);
        const side = el('section', 'spw-closet', '', room);
        const place = el('div', 'spv-host', '', dialog); place.hidden = true;
        let desk = null; // the dressing table while its tab is open
        /** Forgotten first: what is saved on the way out may draw the window again. */
        const putAway = () => { const old = desk; desk = null; old?.leave(); };
        const work = el('div', 'spw-work', '', dialog), status = el('p', 'spw-status', '', dialog);
        status.setAttribute('role', 'status');
        let roster = [], loaded = false, offered = '', offeredFrom = '';
        const countOffered = () => { const rails = foreignRails(); offered = railWords(foreignNews(rails)); offeredFrom = sourcesOf(rails); };

        const person = () => roster.find(item => item.key === showing) || roster[0] || null;
        // On a narrow screen everything scrolls together, and the mirror above the rail changes its height.
        // The pressed control stays under the finger. (Safari does not focus pressed buttons.)
        let pressed = '';
        dialog.addEventListener('click', event => { pressed = event.target.closest?.('[data-key]')?.dataset.key || ''; }, true);
        const there = key => dialog.querySelector('[data-key="' + CSS.escape(key) + '"]');
        const byKey = key => key ? there(key) || (moreCards(key) ? there(key) : null) : null;
        const remember = draw => {
            const place = byKey(pressed)?.getBoundingClientRect().top;
            const key = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : '';
            const caret = document.activeElement?.selectionStart;
            const top = side.querySelector('.spw-rail')?.scrollTop || 0, shelf = depth.at;
            draw();
            // A label pressed on a card opens another shelf: nothing to look for there, and a big collection would be hung whole.
            const kept = depth.at === shelf ? byKey : name => name ? there(name) : null;
            const rail = side.querySelector('.spw-rail');
            if (rail && top) rail.scrollTop = top; // even zero makes the browser lay everything out
            const moved = kept(pressed);
            if (moved && place !== undefined && rail?.contains(moved)) room.scrollTop += moved.getBoundingClientRect().top - place;
            pressed = '';
            if (!key) return;
            const node = kept(key);
            node?.focus({ preventScroll: true });
            if (/^(?:search|text|textarea)$/.test(node?.type)) node.setSelectionRange(caret, caret);
        };

        function drawPeople() {
            people.replaceChildren();
            for (const item of roster) {
                const now = wearing(item), table = tab === 'table';
                const chip = el('button', 'spw-person', '', people);
                chip.type = 'button'; chip.dataset.key = 'person-' + item.key;
                chip.setAttribute('aria-pressed', String(item === person()));
                const face = el('span', 'spw-face', '', chip);
                if (item.icon) { const image = el('img', '', '', face); image.alt = ''; image.src = item.icon; image.addEventListener('error', () => { image.replaceWith(item.name.slice(0, 1).toUpperCase()); }, { once: true }); }
                else face.textContent = item.name.slice(0, 1).toUpperCase();
                const copy = el('span', 'spw-person-copy', '', chip);
                el('strong', '', item.name, copy);
                el('small', '', table ? vanity.line(item) : now ? now.change ? 'одежда из чата' : now.outfit.name : item.active ? 'в этом чате' : 'не из гардероба', copy);
                if (table ? vanity.dressed(item) : now) chip.classList.add('is-dressed');
                chip.addEventListener('click', () => { showing = item.key; chose(roster); mirrorPhoto = ''; noting = ''; render(); });
                if (item === person() && item.versions?.length > 1) versions.plate(people, item);
            }
        }

        function drawMirror() {
            mirror.replaceChildren();
            const who = person();
            if (!who) return;
            drawWorn(who);
        }
        const tagless = () => closet().options.priority === 'only';
        function drawWorn(who) {
            const now = wearing(who);
            if (now?.change) { drawStory(who, now); return; }
            // The switch lies on a big picture, on a phone it stands under the small one.
            const frame = now ? el('div', 'spw-pane', '', mirror) : mirror;
            const glass = el('div', 'spw-glass' + (now ? '' : ' is-empty'), '', frame);
            if (!now) {
                glass.append(icon('hanger'));
                el('strong', '', who.name + ': не из гардероба', glass);
                el('span', '', (tagless() ? 'Художник оденет героя по тексту поста.' : 'Одежда берётся из чата, как раньше.') + ' Нажми на любой образ, чтобы надеть.', glass);
                return;
            }
            // Make-up from the table is among the pieces, yet it does not describe the clothes on the photo.
            const { outfit, off, auto } = now, described = Boolean(find(outfit.id)?.pieces.length), pictures = outfitPictures(outfit, who);
            const hung = outfitPicture(outfit, who);
            const views = Object.entries(pictureNames(pictures, who.name, otherName(outfit, pictures.other, view?.roster))).map(([id, label]) => [id, label, pictures[id]]).filter(([, , file]) => file);
            // The player's own choice for this outfit, then what hangs on the hanger, then the hero, then the photo.
            const seen = views.find(([id]) => outfit.id + '|' + id === mirrorPhoto) || views.find(([id, , file]) => id !== 'photo' && file === hung) || views.find(([id]) => id === 'tryon') || views.find(([id]) => id === 'photo') || views[0];
            const src = seen?.[2] || '';
            glass.classList.toggle('is-tall', Boolean(src) && src !== outfit.photo && src !== outfit.photoBack); // a drawing shows the whole figure
            if (src) { picture(glass, src, outfit.name); zoomable(glass, outfit.name, () => picturesOf(outfit), src, { key: 'zoom-worn' }); if (seen[0] === 'other') el('span', 'spv-caption', seen[1], glass); } else tag(glass, outfit);
            if (views.length > 1) leafButton(frame, views, seen, id => { mirrorPhoto = outfit.id + '|' + id; render(); byKey('leaf-worn')?.focus({ preventScroll: true }); }, 'leaf-worn');
            busyNote(glass, outfit.id);

            const copy = el('div', 'spw-now', '', mirror);
            const head = el('div', 'spw-now-head', '', copy);
            el('h3', '', outfit.name, head);
            const undress = () => { void wear(who, null); if (chatOpen()) say(who.name + (tagless() ? ': образ снят.' : ': образ снят, одежда снова берётся из чата.')); };
            // Three words, and each of them says what will happen: a picture, a change, the clothes off.
            const fit = el('div', 'spw-actions spw-now-acts', '', copy);
            if (described) control(fit, 'Нарисовать', () => show.openDraw(outfit.id, 'draw-worn'), { glyph: 'brush', className: 'is-wide', key: 'draw-worn', title: 'На герое или на манекене, спереди или сзади, с любым фоном' });
            control(fit, 'Изменить', () => openEditor(outfit.id), { glyph: 'pencil', key: 'edit-worn', title: 'Название, вещи, фото, коллекции' });
            control(fit, 'Снять', undress, { glyph: 'off', key: 'undress', title: 'Образ останется в гардеробе' });
            if (auto) el('p', 'spw-hint', 'Любимый образ: надет сам, пока в этом чате не выбран другой.', copy);
            const shown = visiblePieces(now);
            if (outfit.pieces.length) {
                const all = closet(), fold = el('details', 'spw-fold', '', copy), head = el('summary', '', '', fold);
                fold.open = Boolean(noting) || !(all.foldPieces ?? matchMedia('(max-width:700px)').matches);
                head.dataset.key = 'pieces-fold';
                const about = el('span', '', '', head), taken = outfit.pieces.filter(piece => off.has(piece.id)).length;
                el('strong', '', plural(outfit.pieces.length, 'вещь', 'вещи', 'вещей') + (now.extras.length ? ' и ещё ' + now.extras.length + ' из чата' : '') + (taken ? ', снято ' + taken : ''), about);
                el('small', '', shown.map(piece => piece.label + (piece.note ? ' (' + piece.note + ')' : '')).join(', ') || 'всё снято', about).lang = 'ru';
                // Only the player's own press is remembered, not the state the window was drawn with.
                head.addEventListener('click', () => { closet().foldPieces = fold.open; saveState(); });
                const list = el('ul', 'spw-pieces', '', fold);
                list.setAttribute('aria-label', 'Вещи. Нажми, чтобы снять или надеть');
                for (const slot of new Set([...Object.keys(CLOSET_SLOTS), ...outfit.pieces.map(item => item.slot)])) for (const piece of outfit.pieces.filter(item => item.slot === slot)) {
                    const row = el('li', '', '', list), on = !off.has(piece.id), note = now.notes.get(piece.id) || '';
                    const flip = el('button', 'spw-piece', '', row);
                    flip.type = 'button'; flip.dataset.key = 'piece-' + piece.id;
                    flip.setAttribute('aria-pressed', String(on));
                    flip.title = on ? 'Снять' : 'Надеть обратно';
                    const mark = el('span', 'spw-mark', '', tile(flip, piece, who)); mark.append(icon('check'));
                    el('span', 'spw-piece-name', piece.label, flip).lang = 'ru';
                    el('small', '', (on ? slotName(closet(), slot) : isPaint(piece) && !isOwnSlot(slot) ? 'смыто' : 'снято') + (piece.look ? ' · со столика' : ''), flip);
                    if (note) el('span', 'spw-note', note, flip);
                    flip.addEventListener('click', () => togglePiece(who, piece.id));
                    const sew = control(row, 'Состояние: ' + piece.label, () => { noting = noting === piece.id ? '' : piece.id; render(); if (noting) byKey('note-' + piece.id)?.focus({ preventScroll: true }); },
                        { glyph: 'needle', iconOnly: true, className: 'is-quiet spw-sew', key: 'sew-' + piece.id, title: note ? 'Состояние: ' + note : 'Порвано, мокрое, расстёгнуто…' });
                    sew.setAttribute('aria-expanded', String(noting === piece.id));
                    binButton(row, 'Удалить: ' + piece.label, 'gone-' + piece.id, () => pieceQuestion(outfit, piece));
                    if (artistWords && on) drawArtistWords(row, { ...piece, note });
                    if (noting === piece.id) drawNote(row, who, piece, note);
                }
                for (const piece of now.extras) {
                    const row = el('li', 'spw-extra', '', list), copy = el('div', 'spw-piece', '', row);
                    el('span', 'spw-mark', '', tile(copy, piece, who)).append(icon('plus'));
                    el('span', 'spw-piece-name', piece.label, copy);
                    el('small', '', 'из чата', copy);
                    if (piece.note) el('span', 'spw-note', piece.note, copy);
                    control(row, 'Убрать: ' + piece.label, () => mark(who, piece.id, () => ({ off: true, note: '' })), { glyph: 'cross', iconOnly: true, className: 'is-quiet spw-sew', key: 'extra-' + piece.id });
                    if (artistWords) drawArtistWords(row, piece);
                }
                if (shown.length) {
                    const words = control(el('div', 'spw-actions', '', fold), artistWords ? 'Скрыть описание для художника' : 'Что получит художник', () => { artistWords = !artistWords; render(); },
                        { glyph: 'words', className: 'is-quiet', key: 'artist-words', title: 'Подробное описание на английском, по нему рисуется картинка' });
                    words.setAttribute('aria-expanded', String(artistWords));
                }
                // Every piece of clothing is off: the scene draws the person undressed, a young one in plain clothes; with «Метки» a tag of the chat still wins.
                const naked = stripped(outfit.pieces, shown), nakedSay = () => (who.young ? 'на картинке будут простые белая майка и шорты' : 'на картинке герой будет без одежды') + (closet().options.priority === 'chat' ? ', если в чате нет метки одежды' : '');
                if (shown.length && !hasClothes(shown) && hasClothes(outfit.pieces)) el('p', 'spw-hint', naked ? 'Вещи сняты: ' + nakedSay() + '. Остаётся то, что со столика.' : 'Вещи сняты, осталось только то, что со столика. ' + (tagless() ? 'Одежду художник возьмёт из текста поста.' : 'Одежда берётся из чата.'), copy);
                else if (!shown.length) described && el('p', 'spw-hint is-warn', naked ? 'Всё снято: ' + nakedSay() + '.' : 'Всё снято, поэтому гардероб молчит: ' + (tagless() ? 'одежду художник возьмёт из текста поста.' : 'одежда берётся из чата.'), copy);
                else if (outfit.partial) el('p', 'spw-hint', 'Это отдельные вещи. ' + (tagless() ? 'Остальное художник дорисует сам.' : 'Остальная одежда берётся из чата.'), copy);
                if (outfit.rough && outfit.photo && !jobs.has(outfit.id) && !waiting.has(outfit.id)) {
                    el('p', 'spw-hint', 'Вещи взяты из готового описания. Если разобрать фото, они будут точнее и подробнее.', copy);
                    control(copy, 'Разобрать по фото', () => void describe(outfit.id), { glyph: 'eye', key: 'describe-worn', title: 'Один запрос к модели, которая смотрит на фото' });
                }
            }
            if (!described && !jobs.has(outfit.id)) {
                el('p', 'spw-hint is-warn', shown.length ? 'Вещи не описаны, поэтому на картинку пока попадёт только макияж.' : 'Вещи не описаны, поэтому на картинку образ пока не попадёт.', copy);
                if (outfit.photo) control(copy, 'Посмотреть на фото', () => void describe(outfit.id), { glyph: 'eye', key: 'describe-worn' });
            }
            if (outfit.photo && hasClothes(shown) && closet().options.sendPhotos && !photoRoute().able) drawPhotoSwitch(copy);
        }

        /** A thing goes from the outfit itself, not only from this chat. What lies on the dressing table goes from its card there. */
        function pieceQuestion(outfit, piece) {
            const title = 'Удалить «' + piece.label + '»?', look = piece.look && closet().looks.find(one => one.id === piece.look), tip = 'Чтобы только снять, нажми на саму вещь.';
            if (piece.look) return { title, tip, note: (look?.pieces.length > 1 ? 'Это со столика: пропадёт из карточки «' + look.name + '».' : 'Это со столика: пропадёт вся карточка «' + (look?.name || '') + '».') + (look && (!look.owner || ownersOf(look).length > 1) ? ' Она есть и у других героев.' : ''), run: () => { noting = ''; void vanity.lose(piece.look, piece.id); } };
            return { title, tip, note: 'Пропадёт из образа «' + outfit.name + '» во всех чатах.', run: () => {
                const now = find(outfit.id); if (!now?.pieces.some(one => one.id === piece.id)) return;
                now.pieces = now.pieces.filter(one => one.id !== piece.id); delete now.rough; noting = '';
                save(); say('«' + piece.label + '»: удалено из образа.');
            } };
        }
        function drawArtistWords(row, piece) {
            const [ready] = englishPieces([piece], closet().words), text = ready.note ? ready.text + ' (' + ready.note + ')' : ready.text;
            const line = el('p', 'spw-said', text, row);
            if (isPaint(piece) && hasFar(piece.slot)) line.append(document.createElement('br'), 'издалека: ' + (ready.brief === '' ? 'не рисуется' : ready.brief || paintHead(ready.text)));
            if (needsEnglish(text)) { line.classList.add('is-raw'); el('small', '', 'Переведётся один раз, при первой картинке', line); }
            else line.lang = 'en';
        }

        function drawNote(row, who, piece, note) {
            const box = el('div', 'spw-condition', '', row);
            const field = el('input', '', '', box);
            field.type = 'text'; field.value = note; field.placeholder = 'порван рукав';
            field.setAttribute('aria-label', 'Состояние: ' + piece.label); field.dataset.key = 'note-' + piece.id;
            const commit = () => { if (cleanNote(field.value) !== note) setNote(who, piece.id, field.value); };
            field.addEventListener('change', commit);
            field.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); noting = ''; commit(); render(); } });
            const chips = el('div', 'spw-chips', '', box), words = conditions(note);
            // Without this the field would lose focus first, save itself and redraw the chips under the finger.
            chips.addEventListener('pointerdown', event => event.preventDefault());
            for (const word of CONDITIONS) {
                const chip = control(chips, word, () => {
                    const typed = conditions(cleanNote(field.value));
                    setNote(who, piece.id, (typed.includes(word) ? typed.filter(item => item !== word) : [...typed, word]).join(', '));
                }, { key: 'chip-' + word });
                chip.setAttribute('aria-pressed', String(words.includes(word)));
            }
            if (note) control(chips, 'Как новая', () => { noting = ''; setNote(who, piece.id, ''); }, { className: 'is-quiet', key: 'chip-new' });
        }
        /** The story changed the clothes and nobody has decided yet what to do with the outfit. */
        function drawStory(who, now) {
            const glass = el('div', 'spw-glass is-empty', '', mirror);
            glass.append(icon('hanger'));
            el('strong', '', who.name + ': одежда из чата', glass);
            el('span', '', 'По сюжету одежда сменилась, картинки рисуются в новой. Надень другой образ или сохрани эту одежду.', glass);
            const copy = el('div', 'spw-now is-wide', '', mirror);
            const list = el('ul', 'spw-story', '', copy);
            for (const piece of visiblePieces(now)) { const row = el('li', '', '', list); tile(row, piece, who); el('span', '', piece.label, row); if (piece.note) el('span', 'spw-note', piece.note, row); }
            const actions = el('div', 'spw-actions', '', copy);
            control(actions, 'Создать образ', () => createFromStory(who), { glyph: 'plus', className: 'is-main', key: 'story-new' });
            control(actions, 'Оставить «' + now.outfit.name + '»', () => void keepOutfit(who), { className: 'is-quiet', key: 'story-keep' });
        }

        function drawTabs() {
            const who = person(), group = el('div', 'spw-source-pick is-three'), looks = vanity.mine(who).length;
            group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Что показать');
            for (const [id, label, count] of [['outfits', 'Образы', (who ? outfitsFor(closet(), who) : closet().outfits).length], ['table', 'Столик', looks], ['collections', 'Коллекции', collectionsFor(closet(), who).length]]) {
                const node = control(group, label, () => { if (tab === id && id === 'collections') show.reset(); if (tab !== id) kinds.reset(); tab = id; render(); }, { key: 'tab-' + id, title: id === 'table' ? 'Косметический столик: мейк, причёски, маникюр и свои категории' : '' });
                node.setAttribute('aria-pressed', String(tab === id));
                if (count) el('small', '', String(count), node);
            }
            tabs.replaceChildren(group);
            control(tabs, 'Настройки гардероба', openOptions, { glyph: 'gear', iconOnly: true, className: 'is-quiet spw-gear', key: 'options' });
        }
        /** The next tab or the one before it: outfits, the shelves of the table one by one, collections. */
        function turn(way) {
            // Inside a collection the way back is to all collections, as with its own arrow.
            if (tab === 'collections' && show.opened()) { if (way < 0) { show.back(); slide(way); } return; }
            const row = ['outfits', ...vanity.shelves, 'collections'], next = row[row.indexOf(tab === 'table' ? vanity.shelf() : tab) + way];
            if (!next) return;
            kinds.reset(); tab = vanity.shelves.includes(next) ? 'table' : next;
            if (tab === 'table') vanity.toShelf(next);
            render(); slide(way);
        }
        /** The new tab is shown from its beginning and comes from the side of the stroke. */
        function slide(way) {
            const node = tab === 'table' ? place : room;
            for (const one of [node, ...node.querySelectorAll('.spv-room,.spv-side,.spv-table,.spw-mirror,.spw-rail')]) one.scrollTop = 0;
            node.classList.remove('is-from-next', 'is-from-before'); void node.offsetWidth;
            node.classList.add(way > 0 ? 'is-from-next' : 'is-from-before');
        }
        // Otherwise the tab would come from the side again every time it is shown.
        for (const node of [room, place]) node.addEventListener('animationend', event => { if (event.target === node) node.classList.remove('is-from-next', 'is-from-before'); });
        swipeTabs(dialog, { inside: '.spw-room,.spv-host,.spw-tabs', turn, ready: () => Boolean(view) && roster.length > 0 && !view.editor && !view.options && !view.child && !mover });
        function drawCloset() {
            const strip = side.querySelector('.spw-bar > .spw-chips'), stood = strip?.dataset.at === filter && { left: strip.scrollLeft, top: strip.scrollTop };
            side.replaceChildren();
            const who = person(), all = who ? outfitsFor(closet(), who) : closet().outfits;
            // Photos are described one by one: the queue must be stoppable from a collection as well.
            if (tab === 'collections') { if (queued()) queueStrip(side); show.draw(side, who); return; }
            const counts = new Map();
            for (const outfit of all) counts.set(outfit.type, (counts.get(outfit.type) || 0) + 1);
            const shared = all.filter(outfit => !outfit.owner).length;
            const loose = closet().collections.length ? all.filter(outfit => !show.homes(outfit, who).length).length : 0;
            if (filter !== 'all' && !(filter === 'shared' ? shared : filter === 'loose' ? loose : counts.get(filter) || closet().types.some(type => type.id === filter))) filter = 'all';

            const bar = el('div', 'spw-bar', '', side), rail = el('div', 'spw-rail');
            const chips = el('div', 'spw-chips', '', bar);
            chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Показать');
            const chip = (id, label, count) => {
                const node = control(chips, label, () => { if (filter !== id) kinds.reset(); filter = id; render(); }, { key: 'filter-' + id });
                node.setAttribute('aria-pressed', String(filter === id));
                if (count) el('small', '', String(count), node);
            };
            if (all.length || closet().types.length) chip('all', 'Все', all.length);
            for (const [id, label] of outfitTypes(closet())) if (counts.get(id) || isOwnType(id)) chip(id, label, counts.get(id) || 0);
            if (shared && shared < all.length) chip('shared', 'Общие', shared);
            if (loose && loose < all.length) chip('loose', 'Без коллекции', loose);
            kinds.adder(chips);
            // The picker has a search of its own.
            const picking = kinds.picking(all);
            if (!picking && (all.length > 11 || search)) searchField(bar, search, value => { search = value; fillRail(rail, who, all); });
            if (!picking && who && all.filter(outfit => outfit.pieces.length).length > 1) control(bar, 'Случайный', () => wearRandom(who, shownOf(who, all)), { glyph: 'dice', className: 'spw-dice', key: 'dice', title: 'Надеть случайный из тех, что видны ниже' });

            if (moving) {
                const strip = el('div', 'spw-strip', '', side);
                el('span', 'spw-thread', '', strip).setAttribute('aria-hidden', 'true');
                el('span', 'spw-move-count', movingText(), strip);
                control(strip, 'Показать', move, { className: 'is-quiet', key: 'move-show' });
            } else if (queued()) queueStrip(side);
            else if (offered) {
                const strip = el('div', 'spw-strip', '', side);
                strip.append(icon('bag'));
                el('span', '', 'В ' + offeredFrom + ' ' + offered + '. Можно забрать сюда.', strip);
                control(strip, 'Перенести', move, { className: 'is-main', key: 'move' });
                control(strip, 'Не предлагать', () => { closet().moveHidden = true; offered = ''; saveState(); render(); say('Больше не предлагаю. Перенос остался в главном меню SP Imagen: «Настройки», потом «Перенести из других расширений».'); }, { glyph: 'cross', iconOnly: true, className: 'is-quiet', key: 'move-hide' });
            }
            if (!kinds.draw(side, who, all)) { side.append(rail); fillRail(rail, who, all); }
            // On a phone the row is a strip, and with many categories it scrolls on a computer too: the chosen category must not stay behind its edge.
            // The row stays where the finger has left it as long as the category is the same.
            chips.dataset.at = filter;
            const now = !stood && filter !== 'all' && chips.querySelector('[aria-pressed="true"]');
            if (stood) { if (stood.left) chips.scrollLeft = stood.left; if (stood.top) chips.scrollTop = stood.top; }
            else if (now) {
                const place = now.getBoundingClientRect(), row = chips.getBoundingClientRect();
                chips.scrollLeft += place.left - row.left - (chips.clientWidth - place.width) / 2;
                chips.scrollTop += place.top - row.top - (chips.clientHeight - place.height) / 2;
            }
        }

        const shownOf = (who, all) => {
            const needle = search.trim().toLocaleLowerCase(), favourite = who && closet().favourites[who.key];
            return all.filter(outfit => (filter === 'all' || (filter === 'shared' ? !outfit.owner : filter === 'loose' ? !show.homes(outfit, who).length : outfit.type === filter)) && (!needle || wordsOf(outfit).includes(needle)))
                .sort((a, b) => Number(b.id === favourite) - Number(a.id === favourite) || b.createdAt - a.createdAt);
        };
        function fillRail(rail, who, all) {
            rail.replaceChildren();
            const add = el('div', 'spw-card spw-add', '', rail);
            const photo = el('button', 'spw-hang', '', add);
            photo.type = 'button'; photo.dataset.key = 'add-photo';
            el('span', 'spw-hook', '', photo).append(icon('hanger'));
            const pocket = el('span', 'spw-photo', '', photo);
            pocket.append(icon('plus'));
            el('strong', '', 'Добавить образ', pocket);
            el('small', '', 'С фото, словами или из своих вещей', pocket);
            el('small', 'spw-mouse', 'Фото можно перетащить сюда или вставить Ctrl+V', pocket);
            photo.setAttribute('aria-haspopup', 'dialog');
            photo.addEventListener('click', () => openMenu(photo, 'Новый образ', [
                { label: 'С фото', note: 'Можно сразу несколько, вещи опишутся сами', glyph: 'camera', key: 'add-files', run: () => pickFiles({ multiple: true }, files => addPhotos(files, person())) },
                { label: 'Словами', note: 'Напишешь, что надето, фото не нужно', glyph: 'words', key: 'add-words', run: () => addWords(person()) },
                mix.count(person()) > 1 && { label: 'Из моих вещей', note: 'Юбка из одного образа, обувь из другого', glyph: 'hanger', key: 'add-mix', run: () => mix.create(person()) },
                person()?.versions?.length > 1 && { label: 'Взять из другой версии', note: versions.offer(person()), glyph: 'doors', key: 'add-take', run: () => versions.take(person()) },
                person() && { label: 'Пожелания ко всем фото', note: wishLine(closet(), person()) || 'Что писать всегда, а чего никогда. У каждого героя свои', glyph: 'pencil', key: 'add-wish', run: () => openWishes({ ...wishKit, focus: key => view?.focus(key) }, person(), photo) },
            ]));

            // An empty wardrobe of a version: the clothes are in the one beside it.
            if (!all.length && who?.versions?.length > 1 && versions.full(who)) {
                const card = el('div', 'spw-card spw-add', '', rail), node = el('button', 'spw-hang', '', card);
                node.type = 'button'; node.dataset.key = 'rail-take'; node.setAttribute('aria-haspopup', 'dialog');
                el('span', 'spw-hook', '', node).append(icon('hanger'));
                const pocket = el('span', 'spw-photo', '', node); pocket.append(icon('doors')); el('strong', '', 'Взять из другого шкафа', pocket); el('small', '', versions.offer(who), pocket);
                node.addEventListener('click', () => versions.take(person()));
            }
            const visible = shownOf(who, all);
            drawCards(rail, who, visible);
            if (!visible.length && all.length) el('p', 'spw-hint spw-nothing', isOwnType(filter) && !search ? 'Здесь пока пусто. Добавь сюда образ или нажми «Выбрать образы» и отметь готовые.' : 'Ничего не нашлось.', rail);
        }
        // A big wardrobe is hung in portions: a hundred cards at once take a second on a phone, and with every letter of the search again.
        // `depth` remembers how many were on the screen: a redrawn list keeps its place.
        const PORTION = 24;
        let depth = { at: '', count: 0 }, moreCards = () => false, nearEnd = null;
        function drawCards(rail, who, outfits, shelf = '') {
            nearEnd?.disconnect(); nearEnd = null;
            // The window «Образ» leafs through the outfits in this order: the ones the player sees now, a collection included.
            if (view) view.order = outfits.map(outfit => outfit.id);
            const at = JSON.stringify([tab, shelf, who?.key || '', filter, search]);
            if (depth.at !== at) depth = { at, count: 0 };
            let done = 0;
            const hang = until => {
                const from = done;
                done = Math.min(outfits.length, until); hangCards(rail, who, outfits.slice(from, done), shelf); depth.count = done;
                nearEnd?.disconnect();
                // Several of the last cards are watched: a quick stroke may fly past one of them.
                if (done < outfits.length) for (const card of [...rail.children].slice(-12)) nearEnd.observe(card);
            };
            const watch = typeof IntersectionObserver === 'function';
            if (watch) nearEnd = new IntersectionObserver(seen => { if (rail.isConnected && seen.some(entry => entry.isIntersecting)) hang(done + PORTION); });
            // Asked for a card that is not hung yet: everything up to it is hung.
            moreCards = key => {
                const index = rail.isConnected ? outfits.findIndex((outfit, place) => place >= done && key.includes(outfit.id)) : -1;
                if (index < 0) return false;
                hang(index + PORTION); return true;
            };
            hang(watch ? Math.max(PORTION, depth.count) : outfits.length);
        }
        function hangCards(rail, who, outfits, shelf) {
            const favourite = who && closet().favourites[who.key], now = who && wearing(who);
            for (const outfit of outfits) {
                const on = now?.outfit.id === outfit.id && !now.change;
                const card = el('article', 'spw-card' + (on ? ' is-worn' : ''), '', rail);
                const hang = el('button', 'spw-hang', '', card);
                hang.type = 'button'; hang.dataset.key = 'wear-' + outfit.id;
                hang.setAttribute('aria-pressed', String(on));
                hang.setAttribute('aria-label', (on ? 'Снять: ' : 'Надеть: ') + outfit.name);
                hang.title = on ? 'Снять' : 'Надеть';
                el('span', 'spw-hook', '', hang).append(icon('hanger'));
                const cloth = el('span', 'spw-photo', '', hang);
                const src = outfitPicture(outfit, who);
                if (src) picture(cloth, src); else tag(cloth, outfit);
                if (on) el('span', 'spw-worn', 'Надето', cloth);
                hang.addEventListener('click', () => who && toggleOutfit(who, outfit));
                busyNote(card, outfit.id);
                const label = el('div', 'spw-label', '', card), homes = show.homes(outfit, who, shelf);
                const text = el('span', 'spw-title', '', label);
                el('strong', '', outfit.name, text);
                el('small', '', waiting.has(outfit.id) ? 'в очереди' : (!outfit.pieces.length ? 'не описан' : plural(outfit.pieces.length, 'вещь', 'вещи', 'вещей')) + (outfit.pieces.length && !outfit.owner ? ' · общий' : ''), text);
                const loved = outfit.id === favourite;
                if (loved) { const mark = el('span', 'spw-loved', '', label); mark.append(icon('star')); mark.title = 'Любимый образ: надевается сам в новых чатах'; mark.setAttribute('role', 'img'); mark.setAttribute('aria-label', 'Любимый образ'); }
                const flipStar = () => {
                    const entry = wearing(who)?.entry;
                    if (loved) {
                        delete closet().favourites[who.key];
                        if (entry?.star && entry.id === outfit.id && !entry.marks) void wear(who, undefined); // only the star had put it on
                    } else {
                        closet().favourites[who.key] = outfit.id;
                        // In a chat that is already going the star dresses from now on: old changes were about other clothes.
                        const vars = getContext()?.chatMetadata?.variables;
                        if (chatOpen() && who.active && !entry && vars?.[WORN_KEY]?.[who.key] === undefined) void wear(who, { id: outfit.id, off: [], at: here(), star: true });
                    }
                    save(); say(loved ? '«' + outfit.name + '» больше не любимый.' : '«' + outfit.name + '»: любимый, надевается сам в новых чатах.');
                };
                const dots = control(label, 'Что сделать с образом «' + outfit.name + '»', () => openMenu(dots, '«' + outfit.name + '»', [
                    src && { label: 'Посмотреть крупно', glyph: 'zoom', key: 'card-zoom', run: () => { const all = picturesOf(outfit); enlarge(dots, all, src); } },
                    who && outfit.pieces.length > 0 && { label: 'Нарисовать', note: 'На герое или на манекене', glyph: 'brush', key: 'card-draw', run: () => show.openDraw(outfit.id, 'dots-' + outfit.id) },
                    { label: 'Изменить', note: 'Название, вещи, фото, коллекции', glyph: 'pencil', key: 'card-edit', run: () => openEditor(outfit.id) },
                    who && { label: loved ? 'Убрать из любимых' : 'Сделать любимым', note: loved ? 'Больше не будет надеваться сам' : 'Будет надеваться сам в новых чатах', glyph: 'star', key: 'card-star', run: flipStar },
                    shelf && { label: 'Убрать из коллекции', note: 'Сам образ останется в гардеробе', glyph: 'cross', key: 'card-out', run: () => show.takeFrom(shelf, outfit) },
                    ...homes.map(item => ({ label: 'Открыть «' + item.name + '»', note: 'Коллекция, где лежит образ', glyph: 'hanger', key: 'card-home', run: () => show.toCollection(item.id) })),
                ]), { glyph: 'more', iconOnly: true, className: 'is-quiet spw-dots-btn', key: 'dots-' + outfit.id, title: 'Ещё' });
                dots.setAttribute('aria-haspopup', 'dialog');
                show.pills(card, outfit, homes);
                binButton(card, 'Удалить образ «' + outfit.name + '»', 'bin-' + outfit.id, () => outfitQuestion(outfit.id, null, shelf));
            }
        }
        function render() {
            const table = tab === 'table', bags = tab === 'collections';
            tabs.hidden = false; room.hidden = table; place.hidden = !table;
            room.classList.toggle('is-wide', bags); mirror.hidden = bags;
            if (!table) putAway();
            if (table) {
                // Nothing of the other tabs stays under it: the controls there have the same keys.
                if (!desk) { mirror.replaceChildren(); side.replaceChildren(); desk = vanity.mount({ host: place, work, person, people: () => roster, entryOf: who => library.personas?.[who.card || who.key] || library.characters?.[who.card || who.key] || null, redrawPeople: drawPeople, reload: load }); }
                remember(() => { drawTabs(); desk.render(); });
                return;
            }
            remember(() => { drawPeople(); drawTabs(); if (bags) mirror.replaceChildren(); else drawMirror(); drawCloset(); const worn = person() && wearing(person())?.outfit?.id; workLine(work, [worn, ...jobs.keys()]); });
        }

        async function load() {
            try { library = await readLibrary(); }
            catch (error) { say('Библиотека не прочиталась: ' + String(error?.message || error), true); }
            if (!view) return;
            roster = personaFirst(closetPeople({ library, cards: cards(), present: presentPeople(), outfits: [...closet().outfits, ...closet().collections, ...closet().looks] })).map(item => item.icon ? item : { ...item, icon: faceOf(item.name, item.role) });
            keepWishes(closet(), roster);
            if (!roster.some(item => item.key === showing)) showing = whoFirst(roster, closet().last, String(getContext()?.chatId || ''))?.key || '';
            else if (!loaded && wantedPerson) chose(roster);
            const first = !loaded; view.roster = roster; loaded = true;
            if (roster.length) render(); else remember(nobody);
            // The row of people is long: the chosen one must not be behind its edge.
            const chip = first && there('person-' + showing);
            if (chip) people.scrollLeft += chip.getBoundingClientRect().left - people.getBoundingClientRect().left - (people.clientWidth - chip.offsetWidth) / 2;
        }
        function nobody() {
            putAway();
            room.hidden = tabs.hidden = place.hidden = true; people.replaceChildren();
            if (queued()) queueStrip(people); // shared outfits are described even when there is nobody to wear them
            const empty = el('div', 'spw-nobody', '', people);
            el('p', '', 'Пока некого одевать. Открой чат с персонажем или добавь персонажа в библиотеку.', empty);
            control(empty, 'Открыть библиотеку', () => void openLibrary().then(load), { key: 'library' });
        }
        countOffered();

        // Only the room moves: scrollIntoView would also shift the window itself and hide its header.
        const showStrip = () => {
            const strip = byKey('queue-stop')?.closest('.spw-strip')?.getBoundingClientRect(), box = room.getBoundingClientRect();
            if (strip) room.scrollTop += strip.top - box.top - Math.max(0, (box.height - strip.height) / 3);
        };
        const drop = event => {
            if (view?.editor || mover || view?.child || !event.dataTransfer?.types?.includes('Files')) return;
            event.preventDefault(); event.stopPropagation();
            side.classList.toggle('is-over', event.type === 'dragover');
            if (event.type === 'drop') { if (desk) { const files = [...event.dataTransfer.files].filter(file => !file.type || file.type.startsWith('image/')); if (files.length) void cropped(files, true, cut => desk?.drop(cut)); else say('Это не картинка. Подойдут JPG, PNG и WebP.', true); } else { const who = person(); void cropped([...event.dataTransfer.files], true, cut => addPhotos(cut, who)); } }
        };
        for (const type of ['dragover', 'dragleave', 'drop']) dialog.addEventListener(type, drop);
        const paste = event => {
            if (cropPhotos.isOpen?.() || view?.editor || view?.options || mover || view?.child || /^(?:input|textarea)$/i.test(event.target?.tagName || '')) return;
            const files = [...(event.clipboardData?.files || [])].filter(file => file.type.startsWith('image/'));
            if (!files.length) return;
            event.preventDefault(); event.stopPropagation(); if (desk) void cropped(files, true, cut => desk?.drop(cut)); else { const who = person(); void cropped(files, true, cut => addPhotos(cut, who)); }
        };
        document.addEventListener('paste', paste, true);

        view = {
            render: () => { if (roster.length) render(); else if (loaded) remember(nobody); }, countOffered, reload: load, child: null, cards: drawCards,
            reveal: key => { const card = byKey(key)?.closest('.spw-card'); card?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
            /** On a phone the mirror stands above the hangers: what was put on is shown there, with its buttons. A collection has no mirror. */
            toMirror: () => { if (mirror.hidden || room.hidden) return false; mirror.scrollTop = 0; rise(room); return true; },
            // Hundreds of steps: only the numbers change, a redrawn button would lose the click.
            moved: () => { for (const node of document.querySelectorAll('.spi-wardrobe .spw-move-count')) node.textContent = movingText(); },
            /** The photos that are being described and the button that stops them, also on a phone, where the mirror stands above. */
            toQueue: (fresh = true) => {
                if (!fresh) { showStrip(); return; }
                const now = find(looking) || [...waiting].map(find).find(Boolean), holder = now?.owner && roster.find(item => ownsOutfit(item, now));
                if (holder) showing = holder.key;
                tab = 'outfits'; filter = 'all'; search = ''; kinds.reset();
                view.render();
                byKey('queue-stop')?.focus({ preventScroll: true }); showStrip();
            },
            // The opener was redrawn while a child window was open.
            focus: key => (byKey(key) || byKey('add-photo'))?.focus({ preventScroll: true }),
            /** Only the numbers on the row of categories: the picker under it stays as it is. */
            recount: () => {
                const who = person(), all = who ? outfitsFor(closet(), who) : closet().outfits;
                for (const [id] of outfitTypes(closet())) {
                    const chip = there('filter-' + id), count = all.filter(outfit => outfit.type === id).length;
                    if (chip) (chip.querySelector('small') || el('small', '', '', chip)).textContent = count ? String(count) : '';
                }
            }, closed, roster, editor: null, options: false,
            say: (text, error) => { status.textContent = text; status.classList.toggle('is-error', error); if (view?.editor) view.editor.say(text, error); view?.child?.say(text, error); },
        };
        void closed.then(() => { document.removeEventListener('paste', paste, true); putAway(); vanity.closed(); view = null; refresh(); void chatSaver.flush(); });
        await load();
        if (create && view && person()?.key === wantedPerson) createFromStory(person());
        if (queue) view?.toQueue(); else if (queued() && !create) view?.toQueue(false);
        return closed;
    }

    // Editor -------------------------------------------------------------------

    // Which long rows of chips were unfolded, until the page is reloaded.
    const unfolded = new Set(), touched = new Set(), FEW = 3; // `touched`: chosen while the window is open, a tick taken off by mistake must not disappear under the finger
    /** A long row of chips shows three of them. What is chosen is never hidden, otherwise nobody would know it is there. */
    function foldChips(group, chips, key, name) {
        if (chips.length <= FEW) return;
        const more = control(group, 'Ещё', () => { if (!unfolded.delete(key)) unfolded.add(key); lay(); more.scrollIntoView({ block: 'nearest' }); }, { className: 'is-quiet spw-chips-more', key: 'more-' + key });
        const lay = () => {
            for (const chip of chips) if (chip.getAttribute('aria-pressed') === 'true') touched.add(chip.dataset.key);
            const open = unfolded.has(key), stays = chip => touched.has(chip.dataset.key); let room = FEW - chips.filter(stays).length, away = 0;
            for (const chip of chips) { const keep = open || stays(chip) || room-- > 0; chip.hidden = !keep; if (!keep) away++; }
            more.hidden = !open && !away; more.querySelector('span').textContent = open ? 'Свернуть' : 'Ещё ' + away;
            more.setAttribute('aria-expanded', String(open)); more.setAttribute('aria-label', name + ': ' + (open ? 'свернуть список' : 'показать ещё ' + away)); more.title = open ? 'Свернуть список' : 'Показать все';
        };
        lay();
    }
    const choice = (options, value) => {
        const node = el('select');
        for (const [key, label] of options) { const option = el('option', '', label, node); option.value = key; }
        node.value = value;
        return node;
    };
    /** A small quiet word one can change: the select itself lies over it, unseen, so that a phone does not zoom in on small letters. */
    const partChoice = (parent, value) => {
        const box = el('span', 'spw-slot', '', parent), word = el('span', '', slotName(closet(), value), box), node = box.appendChild(choice(Object.entries(CLOSET_SLOTS), value));
        word.setAttribute('aria-hidden', 'true');
        node.addEventListener('change', () => { word.textContent = slotName(closet(), node.value); });
        return node;
    };
    const byKeyIn = (dialog, key) => dialog.querySelector('[data-key="' + key + '"]')?.focus({ preventScroll: true });
    function openEditor(id, back = false) {
        if (!find(id) || !view || view.editor) return;
        touched.clear();
        const { dialog, close, closed } = shell('Образ', 'spi-wardrobe spi-wardrobe-editor', { back: true, styles: true });
        theme(dialog);
        const body = el('div', 'spw-edit', '', dialog);
        const work = el('div', 'spw-work', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        // Escape closes the window without a "change" event of the field being typed in.
        let unsaved = null;
        body.addEventListener('input', event => { unsaved = event.target; });
        body.addEventListener('change', () => { unsaved = null; });
        let undo = null, hint = '', draft = { slot: 'top', text: '' };
        // The next outfit without closing the window: a stroke of the finger, the arrows in the head, ← → of the keyboard.
        // The order is the one of the rail when the window was opened; a deleted outfit is skipped.
        const order = view.order?.includes(id) ? [...view.order] : [id], leafed = () => order.filter(other => other === id || find(other));
        const pager = el('div', 'spw-flip');
        pager.setAttribute('role', 'group'); pager.setAttribute('aria-label', 'Другие образы');
        const before = control(pager, 'Предыдущий образ', () => flip(-1), { glyph: 'prev', iconOnly: true, className: 'is-quiet', key: 'flip-before' });
        const count = el('span', 'spw-flip-count', '', pager);
        const after = control(pager, 'Следующий образ', () => flip(1), { glyph: 'next', iconOnly: true, className: 'is-quiet', key: 'flip-after' });
        dialog.querySelector('.spi-dialog-head > h2')?.after(pager);
        function drawPager() {
            const ids = leafed(), at = ids.indexOf(id), held = document.activeElement;
            pager.hidden = ids.length < 2;
            count.textContent = (at + 1) + ' / ' + ids.length;
            for (const [node, way, word] of [[before, -1, 'Предыдущий'], [after, 1, 'Следующий']]) {
                const other = find(ids[at + way]);
                node.disabled = !other;
                node.title = other ? word + ': «' + other.name + '»' : word + ' образ';
                node.setAttribute('aria-label', node.title);
            }
            // The last outfit is reached by its arrow: the focus would fall out of the window with the arrow switched off.
            if (held?.disabled && (held === before || held === after)) (held === before ? after : before).focus({ preventScroll: true });
        }
        // Only the window in front leafs: not while it is folded, not under another window of SP Imagen.
        const onTop = () => { const box = dialog.closest('.spi-overlay'); return Boolean(box) && !box.classList.contains('spi-collapsed') && [...document.querySelectorAll('.spi-overlay:not(.spi-collapsed,.spi-parked)')].at(-1) === box; };
        /** What closing the window keeps: the field being typed in, the new garment typed and not added. True: the empty draft is gone. */
        function leave(next = '') {
            unsaved?.dispatchEvent(new Event('change')); unsaved = null;
            const outfit = find(id), typed = outfit && draft.text.trim() && normalizePiece({ slot: draft.slot, label: draft.text });
            draft = { slot: 'top', text: '' };
            if (typed) { outfit.pieces.push(typed); edited(); save(); say('Добавлено: ' + typed.label + '.'); }
            // An abandoned empty draft should not hang on the rail.
            if (outfit && !outfit.photo && !outfit.photoBack && !outfit.pieces.length && outfit.name === 'Новый образ') {
                closet().outfits = closet().outfits.filter(item => item.id !== id);
                for (const item of closet().collections) item.outfits = item.outfits.filter(other => other !== id);
                // Leafing on: the window already shows the next outfit, the redraw of the save would close it for the gone draft.
                if (next) id = next;
                save();
                return true;
            }
            return false;
        }
        function flip(way) {
            const ids = leafed(), next = ids[ids.indexOf(id) + way];
            if (!next || !find(next) || !view || view.editor !== mine || !onTop()) return;
            // A field still under the finger reports its words now, to its own outfit: the redraw would give them to the next one.
            if (body.contains(document.activeElement)) document.activeElement.blur();
            leave(next);
            id = next; back = false; undo = null; hint = ''; touched.clear();
            status.textContent = ''; status.classList.remove('is-error');
            render();
            dialog.scrollTop = 0; body.scrollTop = 0;
            body.classList.remove('is-from-next', 'is-from-before'); void body.offsetWidth;
            body.classList.add(way > 0 ? 'is-from-next' : 'is-from-before');
        }
        body.addEventListener('animationend', event => { if (event.target === body) body.classList.remove('is-from-next', 'is-from-before'); });
        swipeTabs(dialog, { inside: '.spw-edit', turn: flip, ready: () => Boolean(view) && view.editor === mine && leafed().length > 1 && onTop() });
        dialog.addEventListener('keydown', event => {
            if (!/^Arrow(?:Left|Right)$/.test(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
            if (event.target.closest?.('input,textarea,select,[contenteditable="true"],[role="slider"],[role="radiogroup"],[role="tablist"]') || view?.editor !== mine || !onTop()) return;
            event.preventDefault(); flip(event.key === 'ArrowRight' ? 1 : -1);
        });

        async function newPhoto(file) {
            const was = id; // the window may leaf on while the photo is being saved
            if (!file || jobs.has(was)) return;
            const first = !find(was)?.photo;
            try { await replacePhoto(was, file); if (first && closet().options.autoDescribe && !find(was)?.pieces.length) void describe(was); }
            catch (error) { say(String(error?.message || error), true); }
        }
        // Without this the browser would leave the chat and open the dropped file.
        for (const type of ['dragover', 'drop']) dialog.addEventListener(type, event => {
            if (!event.dataTransfer?.types?.includes('Files')) return;
            event.preventDefault(); event.stopPropagation();
            if (type === 'drop') void cropped([...event.dataTransfer.files].slice(0, 1), false, ([file]) => newPhoto(file));
        });

        const edited = () => { delete find(id)?.rough; }; // "describe all" must not replace what was typed
        const field = (parent, label, node, key) => {
            const wrap = el('label', 'spw-field', '', parent);
            el('span', '', label, wrap); wrap.append(node); node.dataset.key = key;
            return node;
        };

        function render() {
            const outfit = find(id);
            if (!outfit) { close(); return; }
            const active = dialog.contains(document.activeElement) ? document.activeElement : null;
            // Never redraw a field under the user's hands.
            if (active && /^(?:INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && body.contains(active) && active.type !== 'radio') active.dispatchEvent(new Event('change'));
            const key = active?.dataset.key, busy = jobs.has(id);
            body.replaceChildren(); workLine(work, id); drawPager();

            const sided = Boolean(outfit.photoBack) || withBack(outfit.pieces).length > 0;
            if (!sided) back = false;
            const turn = value => { back = value; render(); };
            const left = el('div', 'spw-edit-photo', '', body);
            if (sided) sideSwitch(left, back, turn, 'edit-side');
            // Without a photo the drawing of this outfit is shown, as on the rail: an outfit made from the chat has only that.
            const found = drawnPicture(outfit, view?.roster?.find(item => item.key === showing) || view?.roster?.[0] || null, back);
            // A drawing on another hero is signed with that hero's name, as in the mirror.
            const drawing = found && /^other/.test(found.key) ? { ...found, label: otherName(outfit, found.src, view?.roster).replace(/^Сзади: /, '').replace(/^./u, first => first.toUpperCase()) } : found;
            const front = back ? outfit.photoBack || drawing?.src : outfit.photo || drawing?.src, glass = el('div', 'spw-glass' + (front ? '' : ' is-empty'), '', left);
            if (front) {
                picture(glass, front, outfit.name + (back ? ', сзади' : '') + (drawing ? ' — ' + drawing.label : ''));
                if (drawing) el('span', 'spv-caption', drawing.label, glass);
                zoomable(glass, outfit.name, () => picturesOf(outfit), front, { key: 'zoom-edit' });
            } else if (back) { glass.append(icon('camera')); el('span', '', 'Фото сзади нет. Можно описать спину словами.', glass); }
            else { glass.append(icon('camera')); el('span', '', 'Без фото тоже работает: добавь вещи словами.', glass); }
            busyNote(glass, id);
            if (back) {
                backTools(left, outfit, 'edit-back');
                if (outfit.photoBack) askTwice(control(el('div', 'spw-actions', '', left), 'Убрать фото сзади', () => {}, { glyph: 'cross', className: 'is-quiet', key: 'edit-back-drop' }), 'Точно убрать?', () => void removeBackPhoto(id)).disabled = busy;
            }
            let standing = null;
            const photoActions = back ? el('div') : el('div', 'spw-actions', '', left);
            const swap = control(photoActions, outfit.photo ? 'Заменить фото' : 'Добавить фото', () => pickFiles({}, ([file]) => newPhoto(file)), { glyph: 'camera', key: 'photo' });
            swap.disabled = busy;
            if (outfit.pieces.length) control(back ? el('div', 'spw-actions', '', left) : photoActions, 'Нарисовать', () => show.openDraw(id, 'draw-edit', back), { glyph: 'brush', key: 'draw-edit', title: 'На герое или на манекене' });
            if (outfit.photo && !back) {
                const wish = field(left, 'Подсказка модели (необязательно)', growing(el('textarea')), 'hint');
                wish.value = hint; wish.placeholder = 'Например: возьми только платье';
                wish.addEventListener('input', () => { hint = wish.value; });
                const look = control(left, outfit.pieces.length ? 'Посмотреть на фото заново' : 'Посмотреть на фото', async () => {
                    // The window may have leafed on to another outfit in the meantime: the way back belongs to this one.
                    const was = id;
                    if (await describe(was, hint) && replaced.has(was) && was === id) { undo = replaced.get(was); render(); }
                }, { glyph: 'eye', className: outfit.pieces.length ? '' : 'is-main', key: 'look' });
                look.disabled = busy;
                standing = wishRow(left, () => { const people = view?.roster || [], now = find(id); return people.find(item => ownsOutfit(item, now)) || people.find(item => now?.owner && cardOf(item) === now.owner.split('@')[0]) || null; }, 'edit-wish');
            }
            const undone = el('div', 'spw-back');
            const drawUndo = () => {
                undone.replaceChildren();
                if (undo && !busy) control(undone, 'Вернуть прежний список вещей', () => { find(id).pieces = withLiveBacks(undo, find(id).pieces); undo = null; save(); say('Прежний список вернулся.'); }, { className: 'is-quiet', key: 'undo' });
            };
            drawUndo();

            const right = el('div', 'spw-edit-form', '', body);
            const name = field(right, 'Название', el('input'), 'name');
            name.type = 'text'; name.value = outfit.name;
            name.addEventListener('change', () => { const next = name.value.replace(/\s+/g, ' ').trim() || 'Новый образ'; if (next !== find(id)?.name) { find(id).name = next; saveQuietly(); } });
            const row = el('div', 'spw-two', '', right);
            const type = field(row, 'Категория', choice(outfitTypes(closet()), outfit.type), 'type');
            type.addEventListener('change', () => { if (find(id).type !== type.value) { find(id).type = type.value; saveQuietly(); } });
            const roster = view?.roster || [], holder = roster.find(item => ownsOutfit(item, outfit));
            const owner = field(row, 'Чей образ', choice([['', 'Общий, для всех'], ...roster.map(item => [item.key, item.name])], holder?.key || ''), 'owner');
            owner.addEventListener('change', () => {
                const next = roster.find(item => item.key === owner.value), current = find(id);
                if (current.owner === (next?.key || '')) return;
                current.owner = next?.key || ''; current.ownerName = next?.name || ''; saveQuietly(); standing?.();
            });

            const kind = el('fieldset', 'spw-kind', '', right);
            el('legend', '', 'Что это', kind);
            for (const [value, label, note] of [[false, 'Весь образ', 'заменяет одежду из чата'], [true, 'Отдельные вещи', 'остальное берётся из чата']]) {
                const wrap = el('label', '', '', kind), radio = el('input', '', '', wrap);
                radio.type = 'radio'; radio.name = 'spw-kind'; radio.checked = outfit.partial === value; radio.dataset.key = 'kind-' + value;
                const copy = el('span', '', '', wrap); el('strong', '', label, copy); el('small', '', note, copy);
                radio.addEventListener('change', () => { if (radio.checked && find(id).partial !== value) { find(id).partial = value; saveQuietly(); } });
            }

            const bags = collectionsFor(closet(), holder || roster.find(item => item.key === showing));
            if (bags.length) {
                const box = el('div', 'spw-choice', '', right); el('span', '', 'В каких коллекциях', box);
                const group = el('div', 'spw-chips', '', box); group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'В каких коллекциях');
                for (const item of bags) {
                    const chip = control(group, item.name, () => {
                        const live = closet().collections.find(other => other.id === item.id);
                        if (!live) return;
                        const on = !live.outfits.includes(id);
                        live.outfits = on ? [...live.outfits, id] : live.outfits.filter(other => other !== id);
                        chip.setAttribute('aria-pressed', String(on)); saveQuietly();
                    }, { key: 'in-' + item.id, className: 'spw-home-pick' });
                    show.dye(chip, item.id);
                    chip.setAttribute('aria-pressed', String(item.outfits.includes(id)));
                }
                foldChips(group, [...group.children], 'bags', 'В каких коллекциях');
            }

            const looks = vanity.mine(holder || roster.find(item => item.key === showing)).filter(look => look.pieces.length);
            const loose = vanity.takeable(outfit);
            if (looks.length || loose.length) {
                const box = el('div', 'spw-choice', '', right); el('span', '', 'Со столика', box);
                const group = el('div', 'spw-chips', '', box); group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Со столика: мейк, причёска, маникюр и свои категории');
                for (const look of looks) {
                    const on = Object.values(outfit.paint || {}).includes(look.id);
                    control(group, look.name, () => { const live = find(id), now = vanity.get(look.id); if (!live || !now) return; vanity.pin(live, now, !on); save(); }, { key: 'paint-' + look.id }).setAttribute('aria-pressed', String(on));
                }
                foldChips(group, [...group.children], 'table', 'Со столика');
                if (loose.length) control(group, 'Отложить ' + loose.map(kind => kind === 'nails' ? 'маникюр' : 'макияж').join(' и ') + ' на столик', () => { vanity.take(find(id)); }, { glyph: loose[0] === 'nails' ? 'polish' : 'lipstick', key: 'to-table', title: 'Потом это подойдёт к любой одежде' }).disabled = busy;
                if (outfit.paint) el('p', 'spw-hint', 'Включается вместе с образом' + (outfit.pieces.some(isPaint) ? ' и заменяет то, что было на фото.' : '.'), box);
            }

            const things = el('div', 'spw-things', '', right);
            el('h3', '', back ? 'Вещи сзади' : 'Вещи', things);
            if (sided) sideSwitch(things, back, turn, 'things-side');
            if (back) el('p', 'spw-hint', 'Как каждая вещь выглядит со спины. Это уходит художнику, когда героя видно сзади. Можно по-русски: переведётся само, один раз.', things);
            else el('p', 'spw-hint', 'Крупно название для тебя и чата. В рамке под ним описание на английском: по нему рисуется картинка, поэтому чем подробнее, тем точнее.' + (outfit.pieces.some(piece => isPaint(piece) && hasFar(piece.slot)) ? ' У макияжа два описания: подробное для портрета и короткое для картинок издалека.' : ''), things);
            const growers = [];
            if (back) backFields(things, outfit, () => { edited(); drawRaw(); });
            else for (const piece of outfit.pieces) {
                const line = el('div', 'spw-thing', '', things);
                const live = () => find(id)?.pieces.find(item => item.id === piece.id);
                const pic = tile(line, piece), label = growing(el('textarea', 'spw-name', '', line)), slot = partChoice(line, piece.slot);
                slot.setAttribute('aria-label', 'Часть образа'); slot.dataset.key = 'slot-' + piece.id;
                slot.addEventListener('change', () => { const item = live(); if (item && item.slot !== slot.value) { item.slot = slot.value; edited(); if (isPaint(item)) item.text = cleanPaint(item.text); save(); } });
                const words = el('div', 'spw-words', '', line);
                const text = el('textarea', 'spw-en', '', words);
                for (const [node, value, title, part] of [[label, piece.label, 'Вещь', 'label'], [text, piece.text, 'Описание для художника', 'text']]) {
                    node.rows = 1;
                    node.value = value; node.setAttribute('aria-label', title); node.dataset.key = part + '-' + piece.id;
                }
                // Newer browsers fit the field to its text themselves, see style.css.
                const grow = () => { if (CSS.supports('field-sizing', 'content')) return; text.style.height = 'auto'; if (text.scrollHeight) text.style.height = text.scrollHeight + 2 + 'px'; };
                text.addEventListener('input', grow); growers.push(grow);
                // The picture follows the words while they are being typed. An old description does not count for a new name.
                for (const node of [label, text]) node.addEventListener('input', () => pic.show({ slot: slot.value, label: label.value, text: node === label && text.value === held[1] && label.value !== held[0] ? '' : text.value }));
                text.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); text.blur(); } });
                let showBrief = () => {};
                let held = [label.value, text.value]; // a field removed in the middle of a redraw may report its old value once more
                const commit = () => {
                    const item = live();
                    if (!item || (label.value === held[0] && text.value === held[1])) return;
                    held = [label.value, text.value];
                    // A renamed garment must not keep the old English phrase: the picture would show the old one.
                    const next = normalizePiece({ ...item, label: label.value, text: label.value !== item.label && text.value === item.text ? label.value : text.value });
                    if (!next) { label.value = item.label; text.value = item.text; label.grow?.(); grow(); held = [label.value, text.value]; pic.show(item); return; }
                    // Another lipstick now: the short words of the old one would paint the lips in its colour.
                    if (next.text !== item.text && item.brief) { if (hasFar(item.slot)) { undo = structuredClone(find(id).pieces); drawUndo(); } delete item.brief; delete next.brief; showBrief(); }
                    if (next.label === item.label && next.text === item.text) return;
                    // The detailed description was dropped because of the new name: leave a way back.
                    if (label.value !== item.label && text.value === item.text && (item.text !== item.label || typeof item.back === 'string')) {
                        undo = structuredClone(find(id).pieces); drawUndo();
                        delete item.back; delete next.back; // another thing now, its back is unknown
                    }
                    else if (staleBack(item.text, next.text, item.back)) {
                        undo = structuredClone(find(id).pieces); drawUndo();
                        delete item.back; delete next.back; say('Описание сзади было про прежнюю вещь, поэтому снято.');
                    }
                    Object.assign(item, next); edited(); showBrief(); text.value = next.text; label.value = next.label; label.grow?.(); held = [next.label, next.text]; pic.show(next); grow(); drawRaw();
                    saveQuietly();
                };
                label.addEventListener('change', commit); text.addEventListener('change', commit);
                if (isPaint(piece) && hasFar(piece.slot)) {
                    const far = el('label', 'spw-far', '', words); el('span', '', 'Издалека', far);
                    const brief = far.appendChild(el('input')); brief.type = 'text'; brief.dataset.key = 'brief-' + piece.id; brief.title = 'Короткое описание для картинок, где лицо или руки мелкие. Очистишь поле, и издалека это не рисуется';
                    showBrief = () => {
                        const item = live(); if (!item) return;
                        // Written by nobody: the first words of the detailed description are used.
                        brief.value = item.brief ?? paintHead(item.text); brief.placeholder = 'не рисуется';
                    };
                    showBrief();
                    brief.addEventListener('change', () => {
                        const item = live(), value = cleanPaint(brief.value.replace(/\s+/g, ' ').trim());
                        if (!item || value === (item.brief ?? paintHead(item.text))) return;
                        item.brief = value; edited(); brief.value = value; drawRaw(); saveQuietly();
                    });
                }
                control(line, 'Убрать: ' + piece.label, () => { const current = find(id); undo = structuredClone(current.pieces); current.pieces = current.pieces.filter(item => item.id !== piece.id); edited(); save(); say('Убрано: ' + piece.label + '. Вернуть можно под списком вещей.'); }, { glyph: 'bin', iconOnly: true, className: 'is-quiet spw-bin', key: 'drop-' + piece.id });
            }
            things.append(undone);
            const raw = el('div', 'spw-raw', '', things);
            function drawRaw() {
                raw.replaceChildren();
                if (!needsTranslation(find(id)?.pieces || [])) return;
                el('p', 'spw-hint', 'Есть описания на русском. Они переведутся один раз, при первой картинке, и больше не изменятся. Можно перевести сейчас и проверить.', raw);
                control(raw, 'Перевести на английский', () => void translateOutfit(id), { glyph: 'words', key: 'translate' }).disabled = busy;
            }
            drawRaw();
            if (!back) {
                const add = el('form', 'spw-thing spw-new', '', things);
                const pic = tile(add, { slot: draft.slot, label: draft.text }), words = el('input', 'spw-name', '', add), slot = partChoice(add, draft.slot);
                slot.setAttribute('aria-label', 'Часть образа для новой вещи'); slot.dataset.key = 'new-slot';
                const show = () => pic.show({ slot: draft.slot, label: draft.text });
                words.type = 'text'; words.placeholder = 'Например: белая льняная рубашка'; words.setAttribute('aria-label', 'Новая вещь'); words.dataset.key = 'new-piece'; words.value = draft.text;
                slot.addEventListener('change', () => { draft.slot = slot.value; draft.chosen = true; show(); }); words.addEventListener('input', () => {
                    draft.text = words.value;
                    // «Шляпа» goes to the head by itself, until the player says otherwise.
                    const part = draft.chosen ? '' : garmentPart(draft.text) || 'top'; // the guess about the former words does not stay
                    if (part && part !== slot.value) { slot.value = part; slot.previousSibling.textContent = slotName(closet(), part); draft.slot = part; }
                    show();
                });
                const go = control(add, 'Добавить', () => {}, { glyph: 'plus', key: 'new-add' }); go.type = 'submit';
                add.addEventListener('submit', event => {
                    event.preventDefault();
                    const piece = normalizePiece({ slot: slot.value, label: words.value });
                    if (!piece) { words.focus(); return; }
                    find(id).pieces.push(piece); edited(); draft.text = ''; draft.chosen = false; save();
                    dialog.querySelector('[data-key="new-piece"]')?.focus();
                });
                const more = control(things, 'Добавить вещи с другого фото', () => pickFiles({}, ([file]) => addPiecesFrom(id, file)), { glyph: 'camera', className: 'is-quiet', key: 'more' });
                more.disabled = busy;
                const whose = roster.find(item => item.key === showing) || roster[0] || null;
                if (mix.count(whose, id)) control(things, 'Взять из другого образа', () => mix.open({ person: whose, target: id, done: ({ pieces, gone }) => {
                    const current = find(id); if (!current) throw new Error('Этого образа уже нет.');
                    const before = structuredClone(current.pieces); current.pieces = mixInto(current.pieces, gone, pieces); edited();
                    if (!before.length) current.partial = looksPartial(current.type, current.pieces);
                    undo = before.length ? before : null; save();
                    return () => { view?.editor?.render(); say((gone.size ? 'Заменено. Теперь в образе: ' : 'Добавлено: ') + pieces.map(piece => piece.label).join(', ') + '.'); byKeyIn(dialog, 'from-outfit'); };
                } }), { glyph: 'hanger', className: 'is-quiet', key: 'from-outfit' }).disabled = busy;
            }

            const foot = el('div', 'spw-actions spw-foot', '', right);
            const gone = control(foot, 'Удалить образ', () => askDelete(gone, outfitQuestion(id, close)), { glyph: 'bin', className: 'is-danger', key: 'delete' });
            control(foot, 'Готово', () => close(), { className: 'is-main', key: 'done' });
            for (const grow of growers) grow(); // the width is known only when everything is in place
            if (key) dialog.querySelector('[data-key="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
        }
        const mine = view.editor = { render, forget: () => { undo = null; }, say: (text, error) => { status.textContent = text; status.classList.toggle('is-error', error); } };
        void closed.then(() => {
            if (view) view.editor = null;
            if (!leave()) view?.render();
            view?.focus('edit-' + id);
        });
        render();
    }

    const wishKit = { el, control, icon, closet, saveState, say, roster: () => view?.roster || [], textApi: () => getState().textApi, context: getContext, busy: id => jobs.has(id) || waiting.has(id), changed: () => { replaced.clear(); view?.editor?.forget?.(); save(); } };
    /** The standing wishes in sight: what the model is told about this hero with every photo, and a way to change it. Returns how to draw it anew. */
    function wishRow(parent, who, key) {
        const row = el('button', 'spw-standing', '', parent); row.type = 'button'; row.dataset.key = key; row.setAttribute('aria-haspopup', 'dialog');
        const draw = () => {
            const person = who(), line = wishLine(closet(), person), copy = el('span');
            el('strong', '', 'Пожелания ко всем фото' + (person ? ': ' + person.name : ''), copy); el('small', '', line || 'Что писать об одежде всегда, а чего никогда', copy);
            row.replaceChildren(icon('pencil'), copy); row.classList.toggle('is-set', Boolean(line));
        };
        row.addEventListener('click', () => openWishes({ ...wishKit, focus: () => [...document.querySelectorAll('[data-key="' + key + '"]')].at(-1)?.focus({ preventScroll: true }), done: () => { if (row.isConnected) draw(); else refresh(); } }, who(), row));
        draw();
        return draw;
    }

    // Options ------------------------------------------------------------------

    function openOptions() {
        if (!view || view.options || view.editor || view.child) return;
        const { dialog, close, closed, setGuard } = shell('Настройки гардероба', 'spi-wardrobe spi-wardrobe-options', { back: true });
        theme(dialog); view.options = true;
        void closed.then(() => { if (view) { view.options = false; view.render(); view.focus('options'); } });
        const body = el('div', 'spw-options', '', dialog), status = el('p', 'spw-status is-error', '', dialog);
        status.setAttribute('role', 'status');
        const vision = structuredClone(closet().vision);

        // Whose clothes win on the pictures. It works for everybody.
        const first = el('fieldset', '', '', body); el('legend', '', 'Что важнее для картинок', first);
        let priority = closet().options.priority;
        for (const [value, label, note] of [['closet', 'Гардероб', 'Надетый образ важнее меток одежды из чата. Кому образ не надет, тот одет по меткам.'], ['chat', 'Метки', 'Если у героя есть метка одежды, картинка берёт её. Образ нужен тем, у кого метки нет.'], ['only', 'Без меток', 'Метки одежды в постах, карточке и персоне не читаются совсем, сюжет образы не меняет. Кому образ не надет, того художник оденет по тексту поста.']]) {
            const holder = el('label', 'spw-check', '', first), pick = el('input', '', '', holder); pick.type = 'radio'; pick.name = 'spw-priority'; pick.value = value; pick.checked = value === priority; pick.dataset.key = 'source-' + value;
            const copy = el('span', '', '', holder); el('strong', '', label, copy); el('small', '', note, copy);
            pick.addEventListener('change', () => { if (pick.checked) { priority = value; explain(); } });
        }

        const eyes = el('fieldset', '', '', body); el('legend', '', 'Кто смотрит на фото', eyes);
        el('p', 'spw-hint', 'Нужна модель, которая понимает картинки. По фото она составит список вещей.', eyes);
        const wrap = (label, node, note = '') => { const holder = el('label', 'spw-field', '', eyes); el('span', '', label, holder); holder.append(node); if (note) el('small', '', note, holder); return holder; };
        const mode = el('select');
        for (const [key, label] of [['director', 'Та же модель, что у режиссёра'], ['st', 'Другой профиль SillyTavern'], ['direct', 'Свой API (OpenAI-совместимый)']]) { const option = el('option', '', label, mode); option.value = key; }
        mode.value = vision.mode; wrap('Модель', mode);
        const profile = el('select'); const profileRow = wrap('Профиль', profile);
        const text = (key, label, note, kind = 'text') => { const node = el('input'); node.type = kind; node.value = vision[key]; node.autocomplete = 'off'; node.spellcheck = false; return { node, row: wrap(label, node, note) }; };
        const endpoint = text('endpoint', 'Адрес API', 'До /v1 включительно.'), model = text('model', 'ID модели', ''), key = text('apiKey', 'Ключ', 'Хранится в настройках Таверны, как и ключ режиссёра.', 'password');
        const limit = el('input'); limit.type = 'number'; limit.min = '1'; limit.step = '1'; limit.inputMode = 'numeric'; limit.value = vision.maxTokens ?? ''; limit.placeholder = 'Как у режиссёра: ' + visionTokens(null, getState().textApi);
        wrap('Токенов на ответ', limit, 'Сколько модель может написать, когда описывает фото: наряд или внешность персонажа. Пусто: столько же, сколько у режиссёра. Описание обрывается? Увеличь. Модель отклоняет запрос? Уменьши.');
        const fillProfiles = profiles => {
            profile.replaceChildren();
            for (const item of [{ id: '', name: 'Выбери профиль' }, ...profiles]) { const option = el('option', '', item.name, profile); option.value = item.id; }
            if (vision.profileId && !profiles.some(item => item.id === vision.profileId)) { const option = el('option', '', 'Сохранённый профиль', profile); option.value = vision.profileId; }
            profile.value = vision.profileId;
        };
        fillProfiles([]);
        const sync = () => { profileRow.hidden = mode.value !== 'st'; for (const item of [endpoint, model, key]) item.row.hidden = mode.value !== 'direct'; };
        mode.addEventListener('change', sync); sync();
        // Typed addresses, keys and the prompt do not vanish without a question. The list of profiles fills itself, so only a choice counts.
        let chosenProfile = false;
        profile.addEventListener('change', () => { chosenProfile = true; });
        const written = () => JSON.stringify([...body.querySelectorAll('input,textarea,select')].filter(node => node !== profile && node !== which && node !== tableText).map(node => /^(?:checkbox|radio)$/.test(node.type) ? node.checked : node.value).concat(TABLE_PROMPTS.map(([key]) => ownDraft(key))));
        const untouched = { text: null };
        queueMicrotask(() => { untouched.text = written(); }); // when every field below is in place
        setGuard?.(() => !chosenProfile && written() === untouched.text || confirm('Настройки гардероба изменены, но не сохранены.\n\nЗакрыть окно без сохранения?'));
        void listProfiles().then(fillProfiles).catch(error => { status.textContent = 'Список профилей не загрузился: ' + String(error?.message || error); });

        const wording = el('fieldset', '', '', body); el('legend', '', 'Как описывать вещи', wording);
        el('p', 'spw-hint', 'По этой инструкции модель превращает фото в подробные описания на английском. Их и получает художник.', wording);
        wishRow(wording, () => { const people = view?.roster || []; return people.find(item => item.key === showing) || people[0] || null; }, 'options-wish');
        const fold = el('details', 'spw-prompt', '', wording), foldHead = el('summary', '', '', fold);
        el('span', '', 'Промпт для фото', foldHead);
        const badge = el('small', '', '', foldHead), prompt = el('textarea', '', '', fold);
        prompt.value = resolveCodePrompt(getState().codePrompts, 'wardrobe_photo'); prompt.rows = 12; prompt.spellcheck = false; prompt.setAttribute('aria-label', 'Промпт для фото');
        const ownPrompt = () => { const text = prompt.value.trim(); return text && text !== CODE_PROMPT_DEFAULTS.wardrobe_photo.trim() ? text : ''; };
        el('small', 'spw-hint', 'Пиши на любом языке. Формат ответа добавится сам, сломать его нельзя.', fold);
        el('small', 'spw-hint', 'Рисуешь в NovelAI V4 или V4.5? На весь промпт там около 512 токенов. Если в кадре часто несколько героев, попроси описывать короче, например «до 15 слов на вещь».', fold);
        const restore = control(el('div', 'spw-actions', '', fold), 'Вернуть исходный', () => { prompt.value = CODE_PROMPT_DEFAULTS.wardrobe_photo; showPrompt(); prompt.focus(); }, { className: 'is-quiet', key: 'prompt-reset' });
        const showPrompt = () => { badge.textContent = ownPrompt() ? 'свой' : 'исходный'; restore.disabled = !ownPrompt(); };
        prompt.addEventListener('input', showPrompt); showPrompt();

        // The instructions of the dressing table: one field, and a list of what it is about.
        const tableFold = el('details', 'spw-prompt', '', wording), tableHead = el('summary', '', '', tableFold); tableHead.dataset.key = 'table-prompts';
        el('span', '', 'Промпты столика', tableHead);
        const tableBadge = el('small', '', '', tableHead), drafts = new Map(TABLE_PROMPTS.map(([key]) => [key, resolveCodePrompt(getState().codePrompts, key)]));
        const which = el('select', '', '', tableFold); which.setAttribute('aria-label', 'Какой промпт'); which.dataset.key = 'table-which';
        for (const [key, label] of TABLE_PROMPTS) el('option', '', label, which).value = key;
        const tableText = el('textarea', '', '', tableFold); tableText.rows = 12; tableText.spellcheck = false; tableText.setAttribute('aria-label', 'Промпт столика'); tableText.dataset.key = 'table-text';
        const ownDraft = key => { const text = drafts.get(key).trim(); return text && text !== CODE_PROMPT_DEFAULTS[key].trim() ? text : ''; };
        el('small', 'spw-hint', 'Пиши на любом языке. Формат ответа добавится сам, сломать его нельзя.', tableFold);
        const tableNote = el('small', 'spw-hint', 'Один промпт на все свои категории. На место {{category}} встанет название и объяснение нужной.', tableFold);
        const tableRestore = control(el('div', 'spw-actions', '', tableFold), 'Вернуть исходный', () => { drafts.set(which.value, CODE_PROMPT_DEFAULTS[which.value]); showTable(); tableText.focus(); }, { className: 'is-quiet', key: 'table-reset' });
        const markTable = () => { const mine = TABLE_PROMPTS.filter(([key]) => ownDraft(key)).length; tableBadge.textContent = mine ? 'свои: ' + mine : 'исходные'; tableRestore.disabled = !ownDraft(which.value); };
        const showTable = () => { tableText.value = drafts.get(which.value); tableNote.hidden = !which.value.startsWith('shelf_'); markTable(); };
        which.addEventListener('change', showTable); tableText.addEventListener('input', () => { drafts.set(which.value, tableText.value); markTable(); });
        if (tab === 'table') { tableFold.open = true; if (Object.keys(CODE_PROMPT_DEFAULTS).includes(vanity.shelf() + '_photo')) which.value = vanity.shelf() + '_photo'; else which.value = 'shelf_photo'; }
        showTable();

        const makeupPlace = el('div', 'spw-checks', '', wording);
        const rules = el('fieldset'); el('legend', '', 'Как это работает', rules);
        const toggle = (label, note, value, parent = rules) => {
            const holder = el('label', 'spw-check', '', parent), node = el('input', '', '', holder); node.type = 'checkbox'; node.checked = value;
            const copy = el('span', '', '', holder); el('strong', '', label, copy); el('small', '', note, copy); return node;
        };
        const makeup = toggle('Читать макияж и ногти', 'Помада, стрелки, тени и маникюр с фото запишутся рядом с вещами. Отдельного запроса нет. Выключи, если нужна только одежда.', closet().options.readMakeup, makeupPlace);
        const tagWords = toggle('Описывать одежду тегами Данбору', 'Точный тег там, где он есть, остальное обычными словами. Для NovelAI. Действует на новые фото и на новые переводы вещей с русского. Старый образ можно описать заново: «Изменить», потом «Посмотреть на фото заново».', closet().options.tagWords, makeupPlace);
        const crops = toggle('Предлагать обрезку при загрузке', 'Перед загрузкой любой картинки откроется окно, где можно вырезать из неё нужное. Выключи, если картинки у тебя уже готовые.', closet().options.cropPhotos);
        const draws = el('fieldset', '', '', body); el('legend', '', 'Что увидит генератор картинок', draws);
        const routeNote = el('p', 'spw-hint', '', draws);
        const showRoute = () => { const route = photoRoute(); routeNote.textContent = route.able ? route.can : route.why; };
        showRoute();
        const photos = toggle('Фото надетой одежды', 'Фото уходит сервису картинок вместе с описанием, и вещи получаются точнее. Запрос может стоить немного дороже.', closet().options.sendPhotos, draws);
        const portraits = toggle('Портрет героя', 'Картинка карточки или персоны, чтобы лицо было узнаваемым. Одежда с неё не берётся. Работает и без образа.', closet().options.sendPortraits, draws);
        const wire = control(draws, 'Подключение картинок', () => void openConnection().then(showRoute), { key: 'connection' }); wire.classList.add('spw-wire');
        const minis = el('fieldset', '', '', body); el('legend', '', 'Стили миниатюр', minis);
        el('p', 'spw-hint', 'Маникюр, вещи в косметичке, манекен и портреты со столика рисуются стилем чата. Здесь за каждым видом можно один раз закрепить свой, чтобы лицо из стиля не попадало на ногти.', minis);
        control(minis, 'Открыть стили миниатюр', () => miniStyles.open(), { glyph: 'brush', key: 'mini-styles' }).classList.add('spw-wire');
        body.append(rules);
        const auto = toggle('Сразу описывать новые фото', 'Каждое фото: один запрос к модели.', closet().options.autoDescribe);
        let seconds = closet().options.photoPause;
        pauseField(rules, 0, value => { seconds = value; });
        const tell = toggle('Рассказывать ролевой модели, что надето', 'Короткая заметка в запросе чата, чтобы в тексте была та же одежда.', closet().options.tellModel);
        const track = el('select');
        for (const [key, label] of [['marker', 'Следить по сюжету'], ['chat', 'Брать из моего инфоблока'], ['off', 'Не следить']]) { const option = el('option', '', label, track); option.value = key; }
        track.value = closet().options.track;
        const trackRow = el('label', 'spw-field', '', rules);
        el('span', '', 'Порвано, мокрое, переодевание', trackRow); trackRow.append(track);
        const trackNote = el('small', '', '', trackRow);
        const followFace = toggle('Следить за мейком и причёской', '', closet().options.trackFace), faceNote = followFace.nextElementSibling.querySelector('small');
        const explain = () => {
            const works = priority !== 'only' && track.value === 'marker' && tell.checked;
            faceNote.textContent = works ? 'Помада смазалась, волосы намокли или распустились, герой причесался иначе. Всё в той же скрытой строчке, отдельных запросов нет. Вернуть как было можно на вкладке «Столик».' : 'Работает только вместе со слежкой по сюжету, а она сейчас не включена.';
            trackNote.textContent = priority === 'only' ? 'Сейчас не работает: наверху выбрано «Без меток».' : track.value === 'marker' ? tell.checked ? 'Когда одежда меняется, ролевая модель добавляет к ответу скрытую строчку. Отдельных запросов нет.' : 'Для этого нужна галочка выше: без неё модель не знает, за чем следить.'
                : track.value === 'chat' ? 'Режиссёр увидит и образ, и запись об одежде из сообщений, и возьмёт из неё только состояние вещей. Переодевание так не замечается.' : 'Состояние вещей можно отмечать руками в гардеробе.';
        };
        track.addEventListener('change', explain); tell.addEventListener('change', explain); explain();

        const looks = el('fieldset', '', '', body); el('legend', '', 'Коллекции без обложки', looks);
        el('p', 'spw-hint', 'Пока у коллекции нет своей обложки, карточка собирается из картинок её образов.', looks);
        const lookRow = el('div', 'spw-looks', '', looks), lookNote = el('p', 'spw-hint', '', looks);
        lookNote.setAttribute('role', 'status');
        let face = closet().options.face;
        for (const [value, [label, note]] of Object.entries(FACES)) {
            const holder = el('label', 'spw-look', '', lookRow), pick = el('input', '', '', holder);
            pick.type = 'radio'; pick.name = 'spw-look'; pick.value = value; pick.checked = value === face; pick.dataset.key = 'look-' + value;
            show.sampleFace(el('span', 'spw-look-card', '', holder), value); el('span', '', label, holder);
            pick.addEventListener('change', () => { if (pick.checked) { face = value; lookNote.textContent = note; reveal(); } });
        }
        lookNote.textContent = FACES[face][1];
        // The row slides sideways on a phone: the chosen look must not stay behind the edge.
        const reveal = () => { const chosen = lookRow.querySelector('input:checked')?.parentElement; if (chosen) lookRow.scrollLeft = chosen.offsetLeft - lookRow.offsetLeft - (lookRow.clientWidth - chosen.offsetWidth) / 2; };
        requestAnimationFrame(reveal);

        const covers = el('fieldset', '', '', body); el('legend', '', 'Обложки коллекций', covers);
        const heatRow = el('label', 'spw-field', '', covers); el('span', '', 'Фантазия (температура)', heatRow);
        const heat = el('input', '', '', heatRow); heat.type = 'number'; heat.min = '0'; heat.max = '2'; heat.step = '0.1'; heat.inputMode = 'decimal'; heat.dataset.key = 'cover-heat'; heat.value = closet().options.coverHeat ?? ''; heat.placeholder = 'как у режиссёра';
        el('small', '', 'Для сцен обложек и придуманных фонов. Чем больше число, тем смелее и разнообразнее. Обычно хватает 1, больше принимают не все модели. Пусто: как у режиссёра.', heatRow);

        const actions = el('div', 'spw-actions spw-foot', '', dialog);
        control(actions, 'Отмена', () => close(), { className: 'is-quiet' });
        control(actions, 'Сохранить', () => {
            const next = { mode: mode.value, profileId: profile.value, endpoint: endpoint.node.value.trim().replace(/\/+$/, ''), model: model.node.value.trim(), apiKey: key.node.value.trim(), approvedOrigin: vision.approvedOrigin, maxTokens: vision.maxTokens };
            try {
                if (next.mode === 'st' && !next.profileId) throw new Error('Выбери профиль.');
                const own = limit.value.trim();
                if (limit.validity.badInput || own && !isTokenLimit(own)) throw new Error('Токенов на ответ: укажи целое число больше нуля или оставь поле пустым.');
                next.maxTokens = own ? Number(own) : null;
                if (heat.validity.badInput || heat.value.trim() && !goodHeat(Number(heat.value))) throw new Error('Фантазия обложек: укажи число от 0 до 2 или оставь поле пустым.');
                if (next.mode === 'direct') {
                    if (!next.endpoint || !next.model || !next.apiKey) throw new Error('Заполни адрес, ID модели и ключ.');
                    next.approvedOrigin = approveOrigin(next.endpoint, next.approvedOrigin);
                }
            } catch (error) { status.textContent = String(error?.message || error); return; }
            closet().vision = next;
            const prompts = getState().codePrompts ??= {}, before = prompts.wardrobe_photo || '';
            if (ownPrompt()) prompts.wardrobe_photo = ownPrompt(); else delete prompts.wardrobe_photo;
            if ((prompts.wardrobe_photo || '') !== before) say('Промпт сохранён. Он действует на новые фото. Старый образ можно описать заново: «Изменить», потом «Посмотреть на фото заново».');
            for (const [key] of TABLE_PROMPTS) { const text = ownDraft(key); if ((prompts[key] || '') === text) continue; if (text) prompts[key] = text; else delete prompts[key]; say('Промпт сохранён. Он действует на новые запросы столика.'); }
            closet().options = { autoDescribe: auto.checked, readMakeup: makeup.checked, cropPhotos: crops.checked, tagWords: tagWords.checked, tellModel: tell.checked, priority, trackFace: followFace.checked, sendPhotos: photos.checked, sendPortraits: portraits.checked, tryNew: closet().options.tryNew, track: track.value, face, photoPause: seconds, coverHeat: heat.value.trim() ? Number(heat.value) : null };
            saveState(); onWornChange(); close();
        }, { className: 'is-main' });
    }

    // Moving in ----------------------------------------------------------------

    /** The common window opens on top; what has arrived is shown when it is closed. */
    async function move() {
        if (!view || mover || view.editor || view.options) return;
        const before = run;
        ownMove = true;
        try { await openMover({ part: 'outfits' }); } catch (error) { say(String(error?.message || error), true); } finally { ownMove = false; }
        if (!view) return;
        view.countOffered(); await view.reload();
        if (queued() && run !== before) view?.toQueue(); else view?.focus('move');
    }
    /** After the move window: the wardrobe shows what is being sent and how to stop it. */
    async function showQueue(options = {}) {
        if (ownMove) return; // it stands under the move window already
        await open({ ...options, queue: true });
    }
    async function loadRoster() {
        const library = await readLibrary();
        return closetPeople({ library, present: presentPeople(), outfits: [...closet().outfits, ...closet().collections] });
    }

    /** The outfits inside the moving window. host: { body, foot, dialog, people, close, say } */
    function outfitsPart({ body, foot, dialog, people, close, toWardrobe, say: tell }) {
        oldReport?.(); oldReport = null; // on a phone it would lie over the very button that repeats the photos
        const sort = outfits => { sortByPhoto(outfits); toWardrobe(); };
        const rails = foreignRails(), chosen = new Set(), here = movedAlready();
        /** Whose rail it goes to: the card with this name, then one that knows the name as an alias. */
        const guess = rail => {
            const wanted = normalizeCharacterName(rail.owner);
            if (!wanted) return '';
            const same = people.filter(item => normalizeCharacterName(item.name) === wanted), alias = people.filter(item => ownsOutfit(item, { owner: looseOwnerKey(rail.owner) }));
            return (same.find(item => item.role === rail.role) || same[0] || (alias.length === 1 ? alias[0] : null))?.key || looseOwnerKey(rail.owner);
        };
        const goal = new Map(rails.map(rail => [rail.key, guess(rail)]));
        for (const rail of rails) for (const item of rail.items) if (!item.twin && !here.has(item.from)) chosen.add(item.from);
        const first = rails.find(rail => goal.get(rail.key) === showing) || rails[0];
        let stage = '', count = null, go = null, bar = null;

        const free = rail => rail.items.filter(item => !here.has(item.from));
        const marking = new Set(); // rails where an outfit is being gathered right now
        const sets = new Map(rails.map(rail => [rail.key, []])), setOf = (rail, item) => sets.get(rail.key).find(set => set.items.includes(item));
        /** What will hang on the rail: a gathered outfit is one. */
        const bundles = rail => [...sets.get(rail.key).filter(set => set.on), ...free(rail).filter(item => chosen.has(item.from) && !setOf(rail, item)).map(item => ({ item }))];
        function drawRail(rail, parent) {
            const fold = el('details', 'spw-prompt spw-move-rail', '', parent), head = el('summary', '', '', fold);
            el('span', '', rail.title + ' · ' + rail.source, head); const note = el('small', '', '', head);
            const inside = el('div', 'spw-move-inside', '', fold);
            if (rail.items.some(item => item.hair)) el('p', 'spw-hint', 'Причёски лягут не на вешалку, а на косметический столик.', inside);
            const cards = new Map();
            let gathering = null; // things marked for one outfit: a Set while the choice goes on
            const paint = () => {
                const loose = free(rail).filter(item => !setOf(rail, item)), open = [...loose, ...sets.get(rail.key)], on = bundles(rail).length;
                note.textContent = open.length ? on + ' из ' + open.length : 'уже здесь';
                for (const [item, card] of cards) card.setAttribute('aria-pressed', String(gathering ? gathering.has(item) : item.items ? item.on : chosen.has(item.from)));
                if (all) { all.querySelector('span').textContent = on === open.length ? 'Снять выбор' : 'Выбрать все'; all.disabled = !open.length; all.hidden = Boolean(gathering); }
                if (gather) { gather.hidden = Boolean(gathering) || loose.filter(item => !item.hair).length < 2; bar.hidden = !gathering; }
                if (gathering) {
                    ready.disabled = gathering.size < 2;
                    ready.querySelector('span').textContent = gathering.size < 2 ? 'Отметь хотя бы две' : 'Собрать: ' + plural(gathering.size, 'вещь', 'вещи', 'вещей');
                    title.placeholder = [...gathering].map(item => item.name).filter(Boolean).join(' + ') || 'Например: на службе';
                }
                paintFoot();
            };
            let gather = null, bar = null, ready = null, title = null, grid = null;
            const stopGathering = () => { gathering = null; marking.delete(rail.key); draw(); paint(); gather.focus({ preventScroll: true }); };
            let all = null;
            // Hundreds of photos: a rail is filled when it is opened for the first time.
            const fill = () => {
                if (all) return;
                const top = el('div', 'spw-move-top', '', inside), target = el('label', 'spw-field', '', top), select = el('select');
                el('span', '', 'Кому повесить', target); target.append(select);
                const options = [['', 'Общие, для всех'], ...people.map(item => [item.key, item.name])];
                if (goal.get(rail.key) && !options.some(([key]) => key === goal.get(rail.key))) options.push([goal.get(rail.key), rail.owner + ' (нет в библиотеке)']);
                for (const [key, label] of options) { const option = el('option', '', label, select); option.value = key; }
                select.value = goal.get(rail.key); select.dataset.key = 'goal-' + rail.key;
                select.addEventListener('change', () => { goal.set(rail.key, select.value); });
                all = control(top, 'Выбрать все', () => {
                    const open = free(rail), full = open.every(item => setOf(rail, item)?.on ?? chosen.has(item.from));
                    for (const item of open) if (full) chosen.delete(item.from); else chosen.add(item.from);
                    for (const set of sets.get(rail.key)) set.on = !full;
                    paint();
                }, { className: 'is-quiet' });
                gather = control(top, 'Собрать образ из вещей', () => { gathering = new Set(); marking.add(rail.key); title.value = ''; draw(); paint(); title.focus({ preventScroll: true }); bar.scrollIntoView({ block: 'nearest' }); },
                    { glyph: 'hanger', key: 'gather-' + rail.key, title: 'Несколько вещей станут одним образом' });
                bar = el('div', 'spw-gather', '', inside); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Собрать образ');
                el('p', '', 'Отметь вещи, которые носятся вместе. Они повиснут одним образом.', bar);
                const named = el('label', 'spw-field', '', bar); el('span', '', 'Название образа', named); title = el('input', '', '', named); title.type = 'text'; title.dataset.key = 'gather-name-' + rail.key;
                const acts = el('div', 'spw-actions', '', bar);
                ready = control(acts, 'Собрать', () => {
                    const items = rail.items.filter(item => gathering.has(item)); // in the order of the rail
                    sets.get(rail.key).unshift({ items, name: title.value.replace(/\s+/g, ' ').trim(), on: true });
                    stopGathering();
                }, { glyph: 'check', className: 'is-main', key: 'gather-done-' + rail.key });
                control(acts, 'Отмена', stopGathering, { className: 'is-quiet', key: 'gather-stop-' + rail.key });
                grid = el('div', 'spw-move-grid', '', inside);
                draw();
            };
            function drawSet(set) {
                const name = set.name || set.items.map(item => item.name).filter(Boolean).join(' + ') || 'Новый образ';
                const cell = el('div', 'spw-move-cell spw-move-set', '', grid), card = el('button', 'spw-move-card', '', cell);
                card.type = 'button'; card.title = name;
                const photo = el('span', 'spw-photo', '', card), shown = set.items.filter(item => item.image).slice(0, 4);
                photo.dataset.count = String(shown.length);
                for (const item of shown) picture(photo, item.image);
                if (!shown.length) el('i', '', set.items.map(item => item.text).join(' ').slice(0, 90), el('span', 'spw-tag', '', photo));
                el('span', 'spw-mark', '', card).append(icon('check'));
                el('strong', '', name, card); el('small', '', plural(set.items.length, 'вещь', 'вещи', 'вещей') + ' вместе', card);
                cards.set(set, card);
                card.addEventListener('click', () => { set.on = !set.on; paint(); });
                control(cell, 'Разобрать', () => { const all = sets.get(rail.key); all.splice(all.indexOf(set), 1); for (const item of set.items) chosen.add(item.from); draw(); paint(); gather.focus({ preventScroll: true }); }, { className: 'is-quiet', title: 'Снова отдельные вещи' });
            }
            function draw() {
                grid.replaceChildren(); cards.clear();
                if (!gathering) for (const set of sets.get(rail.key)) drawSet(set);
                for (const item of rail.items) {
                    if (setOf(rail, item) || gathering && (here.has(item.from) || item.hair)) continue;
                    const done = here.has(item.from), name = item.name || 'Без названия';
                    const cell = el('div', 'spw-move-cell', '', grid), card = el('button', 'spw-move-card', '', cell);
                    card.type = 'button'; card.disabled = done; card.title = name;
                    const photo = el('span', 'spw-photo', '', card);
                    if (item.image) zoomable(cell, name, () => rail.items.map(other => ({ src: other.image, label: other.name || 'Без названия' })), item.image, { corner: true });
                    if (item.image) picture(photo, item.image); else el('i', '', item.text.slice(0, 90), el('span', 'spw-tag', '', photo));
                    el('span', 'spw-mark', '', card).append(icon('check'));
                    el('strong', '', name, card);
                    const marks = [item.hair && 'причёска', done ? 'уже здесь' : item.twin && 'есть и в личных'].filter(Boolean);
                    if (marks.length) el('small', '', marks.join(' · '), card);
                    if (done) continue;
                    cards.set(item, card);
                    card.addEventListener('click', () => { if (gathering) { if (!gathering.delete(item)) gathering.add(item); } else if (!chosen.delete(item.from)) chosen.add(item.from); paint(); });
                }
            }
            fold.addEventListener('toggle', () => { if (fold.open) { fill(); paint(); } });
            paint();
            if (rail === first) { fill(); fold.open = true; paint(); }
        }
        function paintFoot() {
            if (!go) return;
            const room = MAX_OUTFITS - closet().outfits.length, all = rails.flatMap(bundles), hair = all.filter(({ item }) => item?.hair).length, total = all.length - hair;
            go.querySelector('span').textContent = all.length ? 'Перенести ' + [total && outfitsWord(total), hair && plural(hair, 'причёску', 'причёски', 'причёсок')].filter(Boolean).join(' и ') : 'Ничего не выбрано';
            go.disabled = !all.length || total > 0 && room < 1 || marking.size > 0; // half a choice must not be lost
            count.textContent = marking.size ? 'Сначала собери образ или нажми «Отмена».' : total > room ? 'Места в гардеробе хватит на ' + Math.max(0, room) + '.' : '';
        }
        function drawRest() {
            const rest = unsorted();
            if (rest.length) {
                const strip = el('div', 'spw-strip', '', body);
                strip.append(icon('eye'));
                el('span', '', 'Уже перенесены, но не разобраны на вещи: ' + rest.length, strip);
                control(strip, 'Разобрать: ' + plural(rest.length, 'запрос', 'запроса', 'запросов'), () => sort(rest), { key: 'move-rest' });
                pauseField(strip, rest.length);
            }
        }
        function drawChoice() {
            if (rails.length) el('p', 'spw-hint', 'Скопирую фото, названия и описания. В ' + sourcesOf(rails) + ' всё останется на месте. Запросов к моделям нет.', body);
            drawRest();
            for (const rail of rails) drawRail(rail, body);
            if (!rails.length) { const none = el('div', 'spw-move-now', '', body); none.append(icon('hanger')); el('strong', '', 'Нарядов из других расширений здесь нет', none); el('p', 'spw-hint', 'Смотрю в SillyWardrobe (Nya-Imagen), SLAY Images и BB Comic Forge этой Таверны.', none); }
            if (!rails.length) return;
            count = el('span', 'spw-hint spw-move-room', '', foot);
            go = control(foot, 'Перенести', () => {
                const picked = rails.flatMap(rail => {
                    const key = goal.get(rail.key), person = key ? people.find(item => item.key === key) || { key, name: rail.owner } : null;
                    return bundles(rail).map(({ item, items, name }) => item ? { item, person } : { items, name, person });
                });
                void moveIn(picked);
            }, { glyph: 'bag', className: 'is-main', key: 'move-go' });
            paintFoot();
        }
        function drawProgress() {
            const box = el('div', 'spw-move-now', '', body);
            box.append(icon('bag'));
            el('strong', 'spw-move-count', movingText(), box);
            bar = el('progress', '', '', box); bar.max = moving.total; bar.value = moving.done; bar.setAttribute('aria-label', 'Перенос');
            el('p', 'spw-hint', 'Окно можно закрыть, перенос продолжится.', box);
            const run = moving;
            control(foot, 'Остановить', () => run.controller.abort(), { className: 'is-quiet', key: 'move-stop' });
        }
        function drawResult(run) {
            const box = el('div', 'spw-move-now', '', body), left = unsorted(), plain = left.filter(outfit => !outfit.pieces.length).length;
            const got = [run.moved && plural(run.moved, 'новый образ', 'новых образа', 'новых образов'), run.hair && plural(run.hair, 'новая причёска', 'новые причёски', 'новых причёсок')].filter(Boolean);
            box.append(icon(got.length ? 'check' : 'cross'));
            el('strong', '', got.length ? 'Теперь здесь ' + got.join(' и ') : 'Ничего не перенеслось', box);
            if (run.hair) el('p', 'spw-hint', 'Причёски ждут в гардеробе: «Столик», вкладка «Причёски».' + (run.bare ? ' Без описания: ' + run.bare + '. Открой такую и попроси модель посмотреть на фото, это один запрос.' : ''), box);
            if (run.stopped) el('p', 'spw-hint', run.stopped, box);
            if (run.lost) el('p', 'spw-hint', 'Без фото, только с описанием: ' + run.lost + '. Файл пропал или повреждён.', box);
            if (run.some) el('p', 'spw-hint', 'Собраны не со всеми фото: ' + run.some + '. Часть файлов пропала или повреждена, описания вещей на месте.', box);
            if (run.failed.length) { const list = el('ul', 'spw-move-lost', '', box); for (const text of run.failed.slice(0, 6)) el('li', '', text, list); if (run.failed.length > 6) el('li', '', 'и ещё ' + (run.failed.length - 6), list); }
            drawTies(run);
            if (left.length) {
                const box = el('div', 'spw-move-now spw-move-sort', '', body);
                el('p', '', 'Посмотреть на фото моделью? Список вещей будет точнее и подробнее. ' + (plain ? 'Без этого ' + plural(plain, 'образ', 'образа', 'образов') + ' без описания не ' + (plain === 1 ? 'попадёт' : 'попадут') + ' на картинки.' : 'Можно и без этого: образы уже работают со своим описанием.'), box);
                pauseField(box, left.length);
                control(box, 'Разобрать: ' + plural(left.length, 'запрос', 'запроса', 'запросов') + ' к модели', () => sort(left), { glyph: 'eye', className: 'is-main', key: 'move-sort' });
                el('p', 'spw-hint', 'Сразу откроется гардероб: там видно, сколько осталось, и есть кнопка «Остановить». Если закрыть его, разбор продолжится.', box);
            }
            if (run.moved) el('p', 'spw-hint', 'Другое расширение ещё включено? Сними там наряд, иначе модели получат две одежды сразу.', box);
            control(foot, 'Готово', () => close(), { key: 'move-done' });
        }
        /** "This hairstyle goes with these outfits", for those that have just come. Everything here may be skipped. */
        function drawTies(run) {
            const looks = run.looks.map(id => vanity.get(id)).filter(Boolean), owner = look => people.find(person => person.key === look.owner) || null;
            const rows = looks.map(look => ({ look, outfits: (look.owner ? outfitsFor(closet(), owner(look) || { key: look.owner, name: look.ownerName }) : closet().outfits).filter(outfit => outfit.pieces.length || outfit.photo) })).filter(row => row.outfits.length);
            if (!rows.length) return;
            const part = el('section', 'spw-move-ties', '', body), folds = [];
            el('h3', '', 'К каким нарядам причёски', part);
            el('p', 'spw-hint', 'Наденешь закреплённый наряд, и причёска включится сама. Можно пропустить и закрепить потом на столике.' + (run.tied ? ' Что было надето вместе там, уже закреплено.' : ''), part);
            const chipOf = (strip, outfit, look) => {
                const chip = el('button', 'spw-mini', '', strip), photo = el('span', 'spw-photo', '', chip), src = outfitPicture(outfit, owner(look)); chip.type = 'button'; chip.title = outfit.name; chip.dataset.key = 'tie-' + look.id + '-' + outfit.id;
                if (src) picture(photo, src); else photo.append(icon('hanger'));
                el('span', '', outfit.name, chip); chip.dataset.outfit = outfit.id;
                chip.addEventListener('click', () => {
                    const live = find(outfit.id), now = vanity.get(look.id); if (!live || !now) { chip.disabled = true; return; }
                    vanity.pin(live, now, live.paint?.hair !== now.id); saveQuietly(); paintTies();
                });
            };
            // One outfit has one hairstyle: a choice in one row takes it out of another.
            const paintTies = () => { const worn = new Map(closet().outfits.map(outfit => [outfit.id, outfit.paint?.hair])); for (const { look, outfits, note, strip } of folds) {
                const count = outfits.filter(outfit => worn.get(outfit.id) === look.id).length;
                note.textContent = [count ? 'закреплена за ' + plural(count, 'нарядом', 'нарядами', 'нарядами') : 'не закреплена', !look.pieces.length && 'заработает после описания'].filter(Boolean).join(' · ');
                for (const chip of strip.children) chip.setAttribute('aria-pressed', String(worn.get(chip.dataset.outfit) === look.id));
            } };
            rows.forEach(({ look, outfits }, at) => {
                const fold = el('details', 'spw-prompt spw-move-rail', '', part), head = el('summary', '', '', fold), src = vanity.pictureOf(look, owner(look));
                if (src) picture(el('span', 'spw-move-face', '', head), src);
                const words = el('span', 'spw-move-who', '', head); el('b', '', look.name, words); const note = el('small', '', '', words), inside = el('div', 'spw-move-inside', '', fold), strip = el('div', 'spw-strip-row', '', inside);
                strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Закрепить «' + look.name + '» за нарядами');
                const list = [...outfits].sort((a, b) => Number(run.fresh.has(b.id)) - Number(run.fresh.has(a.id)) || b.createdAt - a.createdAt);
                const fill = () => { if (!strip.childNodes.length) { for (const outfit of list) chipOf(strip, outfit, look); paintTies(); } };
                fold.addEventListener('toggle', () => { if (fold.open) fill(); });
                folds.push({ look, outfits, note, strip });
                if (!at) { fill(); fold.open = true; }
            });
            paintTies();
        }
        function render() {
            const run = mover?.result, next = moving ? 'progress' : run ? 'result' : 'choice';
            if (next === stage) return; // the choice must not be redrawn under the finger
            const focused = dialog.contains(document.activeElement);
            stage = next; go = count = null;
            body.replaceChildren(); foot.replaceChildren();
            if (moving) drawProgress(); else if (run) drawResult(run); else drawChoice();
            if (focused && !dialog.contains(document.activeElement)) (foot.querySelector('button:not(:disabled)') || dialog.querySelector('.spi-back'))?.focus({ preventScroll: true });
        }
        mover = { render, step: () => { if (bar) bar.value = moving.done; for (const node of dialog.querySelectorAll('.spw-move-count')) node.textContent = movingText(); }, result: null, say: (text, error) => tell(error && !mover?.result ? text : '', error) };
        render();
        return { leave: () => { mover = null; } };
    }

    /** A reply arrived while the window is open. A field in use is left alone. */
    function update() {
        if (/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
        view?.render();
    }
    return {
        open, keep: keepOutfit, update, translate, restyled, styleLine: (parent, kind) => miniStyles.line(parent, kind, { always: true }),
        // Photos are being read or drawn right now: the wardrobe must not be replaced under them.
        busy: () => jobs.size > 0,
        // `take`: pictures from elsewhere, [{ item: { name, from, text, image or load, hair }, person }]. Its course is shown by `part`.
        moving: { part: outfitsPart, take: picked => void moveIn(picked), here: movedAlready, room: () => MAX_OUTFITS - closet().outfits.length, people: loadRoster, left: () => foreignNews(), found: () => foreignLeft(), any: () => foreignRails().some(rail => rail.items.length), rest: () => unsorted().length, halted: () => Boolean(run.stopped) && unsorted().length > 0, busy: () => Boolean(moving), queue: showQueue, looking: queued, turns, pauseField, settle: () => { closet().moveHidden = true; } },
    };
}
