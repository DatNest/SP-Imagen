// The photo wardrobe ("Гардероб"). Pure data rules: no DOM, no network, no SillyTavern globals.
// An outfit is a list of separate garments, so one piece can be taken off without
// rewriting a description. Worn outfits are stored per chat, the outfits themselves globally.
import { PHOTO_PAUSE, cleanPause } from './photo-turns.js';
import { libraryPhoto, photoShown } from './library-photo.js';
import { characterNameKeys, normalizeCharacterName } from './character-identity.js';
import { filterWardrobeForCoverage, wardrobeCoverage } from './wardrobe-state.js';
import { FACE_REQUEST, OUTER, SHOES, WEAR_END, WEAR_REQUEST, cleanNote, cleanPieceText, logName, readStory } from './wardrobe-story.js';
import { hairColour, restyleEntry } from './wardrobe-hair.js';
import { hasConfiguredAppearanceViews, visibleAppearanceRanges } from './appearance-visibility.js';
import { looseCover, withoutHiddenFigure } from './loose-fit.js';
import { FRAME_WORDS, NOBODY, NO_FACE, angleLook, cardLook, frameClothes, hairFrame, handWords, isDrawView, plainStraight, showcase, straight, withoutHands } from './draw-view.js';
import { AS_OUTFIT, PAINT_SLOTS, cleanPaint, backPieces, cosmeticOf, hairLength, hasBack, hasClothes, stripped, isOwnSlot, isPaint, isPaintSlot, knowOwn, onlyFringe, paintOutfit, placesOf, shortPaint, spoken, wornKind, fingerNails, onNails, hasFar, wornNails, trinket, trinketHead } from './wardrobe-paint.js';
import { plainShape, worded } from './paint-note.js';
import { isYoung } from './prompt-import.js';
import { normalizeMiniStyles } from './mini-styles.js';
import { hasBag, moveMini, normalizeMini, normalizeMinis, normalizeThing, thingKey } from './vanity-bag.js';
export { cleanPieceText };

export const CLOSET_FOLDER = 'sp-imagen-wardrobe';
export const WORN_KEY = 'sp_imagen_closet';
/** Make-up put on in this chat at the dressing table, whatever the clothes are. */
export const FACE_KEY = 'sp_imagen_paint';
export const MAX_OUTFITS = 600;
export const MAX_COLLECTIONS = 100;
/** The picture on a mannequin lies among the try-ons: it belongs to the outfit, not to a person. */
export const ON_MANNEQUIN = ':mannequin';
const MAX_WORDS = 300;

export const CLOSET_SLOTS = Object.freeze({
    outer: 'Верхняя одежда',
    full: 'Платье, комбинезон',
    top: 'Верх',
    bottom: 'Низ',
    under: 'Бельё, чулки',
    shoes: 'Обувь',
    head: 'Голова',
    acc: 'Аксессуары',
    ...PAINT_SLOTS,
});
export const CLOSET_TYPES = Object.freeze({
    casual: 'Каждый день',
    formal: 'Нарядное',
    work: 'Работа, форма',
    home: 'Дом и сон',
    sport: 'Спорт',
    beach: 'Пляж',
    outer: 'На улицу',
    costume: 'Костюм',
    other: 'Другое',
});
/** A category of outfits the player has made: "Готика", "Фэнтези". */
export const isOwnType = type => /^kind_[a-z\d]{4,40}$/.test(String(type));

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) ? value : [];
const own = (object, key) => Object.hasOwn(object, key);
export const closetId = (prefix = 'o') => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** A comma would cut the thing in two in the record of the wardrobe. */
export const cleanHow = value => cleanPieceText(String(value ?? '').replace(/\s*[,;]+\s*/g, needsEnglish(value) ? ' и ' : ' and '));
export function normalizePiece(raw) {
    if (!plain(raw)) return null;
    const text = cleanPieceText(raw.text), label = cleanPieceText(raw.label);
    if (!text && !label) return null;
    const slot = own(CLOSET_SLOTS, raw.slot) || isOwnSlot(raw.slot) ? raw.slot : 'acc', paint = isPaint({ slot }), words = paint ? cleanPaint(text || label) : text || label;
    return {
        id: typeof raw.id === 'string' && raw.id ? raw.id : closetId('p'),
        slot,
        text: words,
        label: label || text,
        // The same thing from behind. Missing: nobody has described that side. Empty: nothing of it is seen from there.
        ...(typeof raw.back === 'string' && hasBack({ slot, text: words }) ? { back: paint ? cleanPaint(cleanPieceText(raw.back)) : cleanPieceText(raw.back) } : {}),
        // Make-up and nails have a second, short description for pictures taken from afar. Empty: not seen from there.
        ...(paint && typeof raw.brief === 'string' ? { brief: cleanPaint(cleanPieceText(raw.brief)) } : {}),
        // A note to this thing in this very look, see paint-note.js. Hair and nails are told in full anyway.
        ...(paint && hasFar(slot) && cleanHow(raw.how) ? { how: cleanHow(raw.how) } : {}),
    };
}

export function normalizeOutfit(raw) {
    if (!plain(raw) || typeof raw.id !== 'string' || !raw.id) return null;
    const path = value => ownedClosetPath(value) ? String(value) : '';
    return {
        id: raw.id,
        owner: typeof raw.owner === 'string' ? raw.owner : '', ...(typeof raw.takenFrom === 'string' ? { takenFrom: raw.takenFrom } : {}),
        ownerName: String(raw.ownerName || ''),
        name: String(raw.name || '').replace(/\s+/g, ' ').trim() || 'Без названия',
        type: own(CLOSET_TYPES, raw.type) || isOwnType(raw.type) ? raw.type : 'other',
        photo: path(raw.photo),
        // The same clothes from behind.
        ...(path(raw.photoBack) ? { photoBack: path(raw.photoBack) } : {}),
        // The photo was changed and nobody has looked at the new one yet: the list below is still about the former clothes.
        ...(raw.newPhoto === true ? { newPhoto: true } : {}),
        // A shared outfit looks different on everyone, so try-on pictures are kept per person.
        tryOns: Object.fromEntries(Object.entries(plain(raw.tryOns) ? raw.tryOns : {}).filter(([, file]) => ownedClosetPath(file))),
        // What hangs on the hanger. The photo itself stays: it is the sample for the descriptions and for the image service.
        cover: ['tryon', 'mannequin', 'tryon-back', 'mannequin-back', 'photo-back'].includes(raw.cover) ? raw.cover : 'photo',
        partial: raw.partial === true,
        pieces: list(raw.pieces).map(normalizePiece).filter(Boolean),
        createdAt: Number(raw.createdAt) || 0,
        wornAt: Number(raw.wornAt) || 0,
        // Where it was moved from, so that the same outfit is not offered again.
        ...(typeof raw.from === 'string' && raw.from ? { from: raw.from.slice(0, 100) } : {}),
        // Several things of the other extension gathered into this outfit: the marks of the others, and how many photos are on its sheet.
        ...(list(raw.also).some(id => typeof id === 'string' && id) ? { also: list(raw.also).filter(id => typeof id === 'string' && id).map(id => id.slice(0, 100)) } : {}),
        ...(Number.isInteger(raw.sheet) && raw.sheet > 1 ? { sheet: raw.sheet } : {}),
        // Garments cut out of a ready description. The mark goes when a model looks at the photo or the user edits the list.
        ...(raw.rough === true ? { rough: true } : {}),
        // Which collection gives the backdrop: its id, 'none', or 'own' for the words of the outfit itself. Without it the choice is made by the place of the outfit.
        ...(typeof raw.backdrop === 'string' && raw.backdrop ? { backdrop: raw.backdrop.slice(0, 100) } : {}),
        ...(typeof raw.behind === 'string' && raw.behind.trim() ? { behind: raw.behind.trim(), behindEnglish: typeof raw.behindEnglish === 'string' ? raw.behindEnglish : '' } : {}),
        // Or a place kept in «Места»: 'place'. The words are a copy, so the outfit does not change when the place is edited or deleted.
        ...(normalizeRoom(raw.place) ? { place: normalizeRoom(raw.place) } : {}),
        // Looks of the dressing table that belong to this outfit, by slot.
        ...(pinsOf(raw.paint) ? { paint: pinsOf(raw.paint) } : {}),
    };
}
function pinsOf(raw) {
    const pins = Object.entries(plain(raw) ? raw : {}).filter(([slot, id]) => isPaintSlot(slot) && typeof id === 'string' && id);
    return pins.length ? Object.fromEntries(pins) : null;
}
/**
 * A look of the dressing table: make-up, a manicure or a hairstyle. It hangs on nobody until it is put on or pinned.
 * Older make-up may hold nails as well, it stays whole. A look of nails alone belongs to the shelf of manicures.
 */
const sharedOf = raw => {
    const seen = new Set([raw?.owner]);
    return typeof raw?.owner !== 'string' || !raw.owner ? [] : list(raw.shared).filter(one => typeof one?.key === 'string' && one.key && !seen.has(one.key) && seen.add(one.key)).map(one => ({ key: one.key, name: String(one.name || '') }));
};
/** Everybody it belongs to: [{ key, name }]. Nobody: it is common. */
export const ownersOf = item => item?.owner ? [{ key: item.owner, name: item.ownerName || '' }, ...sharedOf(item)] : [];
export function normalizeLook(raw) {
    if (!plain(raw) || typeof raw.id !== 'string' || !raw.id) return null;
    const mine = isOwnSlot(raw.kind), hair = raw.kind === 'hair';
    const things = list(raw.pieces).map(normalizePiece).filter(piece => mine ? piece?.slot === raw.kind : isPaint(piece) && !isOwnSlot(piece.slot) && (piece.slot === 'hair') === hair);
    // What lies in it decides, so that nothing is ever thrown out. The mark matters only while it is empty.
    const nails = mine ? false : things.length ? !hair && things.every(piece => piece.slot === 'nails') : raw.kind === 'nails';
    return {
        id: raw.id,
        // A hairstyle lies on a shelf of its own and never holds make-up, and the other way round.
        ...(mine ? { kind: raw.kind } : hair ? { kind: 'hair' } : nails ? { kind: 'nails' } : {}),
        owner: typeof raw.owner === 'string' ? raw.owner : '', ...(typeof raw.takenFrom === 'string' ? { takenFrom: raw.takenFrom } : {}),
        ownerName: String(raw.ownerName || ''),
        // One make-up may belong to several people: `owner` is the first of them, these are the others.
        ...(sharedOf(raw).length ? { shared: sharedOf(raw) } : {}),
        name: String(raw.name || '').replace(/\s+/g, ' ').trim() || (mine ? NEW_OWN : hair ? NEW_HAIR : nails ? NEW_NAILS : NEW_LOOK),
        // The words it was invented from: they are asked for again as they were.
        wish: typeof raw.wish === 'string' ? raw.wish : '',
        // What to take from its photo and what to leave there.
        ...(typeof raw.ask === 'string' && raw.ask.trim() ? { ask: raw.ask } : {}),
        photo: ownedClosetPath(raw.photo) ? String(raw.photo) : '',
        ...(ownedClosetPath(raw.photoBack) ? { photoBack: String(raw.photoBack) } : {}),
        ...(raw.newPhoto === true ? { newPhoto: true } : {}),
        tryOns: Object.fromEntries(Object.entries(plain(raw.tryOns) ? raw.tryOns : {}).filter(([, file]) => ownedClosetPath(file))),
        ...(['portrait', 'back', 'photo-back', 'tryon'].includes(raw.cover) ? { cover: raw.cover } : {}),
        pieces: things,
        createdAt: Number(raw.createdAt) || 0,
        // The outfit whose photo it was read from, so that it is not offered twice.
        ...(typeof raw.from === 'string' && raw.from ? { from: raw.from.slice(0, 100) } : {}),
    };
}

/** A category of the player's own on the table. `about`: what it is, for the model. Without it the name says that. `wish`: what to take from new photos. */
export function normalizeShelf(raw) {
    if (!plain(raw) || !isOwnSlot(raw.id)) return null;
    const line = value => typeof value === 'string' ? value.trim() : '';
    return { id: raw.id, name: line(raw.name).replace(/\s+/g, ' ') || NEW_SHELF, about: line(raw.about), wish: typeof raw.wish === 'string' ? raw.wish : '' };
}
/** `about`: what belongs there, for the model that reads the photos. Without it the name says that. */
export function normalizeType(raw) {
    if (!plain(raw) || !isOwnType(raw.id)) return null;
    const line = value => typeof value === 'string' ? value.trim() : '';
    return { id: raw.id, name: line(raw.name).replace(/\s+/g, ' ') || NEW_SHELF, about: line(raw.about) };
}
/** Every category of outfits as [id, name]: the usual ones, the player's own, and "Другое" at the end. */
export const outfitTypes = closet => [...Object.entries(CLOSET_TYPES).filter(([id]) => id !== 'other'), ...list(closet?.types).filter(plain).map(type => [type.id, type.name]), ['other', CLOSET_TYPES.other]];
export const typeName = (closet, type) => outfitTypes(closet).find(([id]) => id === type)?.[1] || CLOSET_TYPES.other;
/** A category may be deleted while the model is looking at a photo. */
export const knownType = (closet, type) => outfitTypes(closet).some(([id]) => id === type) ? type : 'other';
export const slotName = (closet, slot) => CLOSET_SLOTS[slot] || list(closet.shelves).find(shelf => shelf.id === slot)?.name || NEW_SHELF;

/** A collection only points at outfits: one outfit may be in several, deleting a collection deletes no clothes. */
/** What a drawn cover was made of: the scene, the outfit, and whose it is ('' for a mannequin, null when it was not written down). An own picture has none. */
function coverShot(raw) {
    const idea = plain(raw) ? String(raw.idea || '').replace(/\s+/g, ' ').trim() : '';
    return idea ? { idea, outfit: typeof raw.outfit === 'string' ? raw.outfit : '', who: typeof raw.who === 'string' ? raw.who : null } : null;
}
export function normalizeCollection(raw, known = null) {
    if (!plain(raw) || typeof raw.id !== 'string' || !raw.id) return null;
    const path = value => ownedClosetPath(value) ? String(value) : '', line = value => String(value || '').replace(/\s+/g, ' ').trim();
    return {
        id: raw.id,
        owner: typeof raw.owner === 'string' ? raw.owner : '', ...(typeof raw.takenFrom === 'string' ? { takenFrom: raw.takenFrom } : {}),
        ownerName: String(raw.ownerName || ''),
        name: line(raw.name) || NEW_COLLECTION,
        cover: path(raw.cover),
        // The cover before the last one: a drawing that came out worse must not cost the good one.
        before: path(raw.before),
        outfits: [...new Set(list(raw.outfits).filter(id => typeof id === 'string' && (!known || known.has(id))))],
        // Whose picture stands in front of the fan. Empty: the newest one.
        front: typeof raw.front === 'string' ? raw.front : '',
        wish: line(raw.wish), idea: line(raw.idea),
        // Which text of the prompt has invented the scene, see promptStamp.
        ideaFrom: typeof raw.ideaFrom === 'string' ? raw.ideaFrom : '',
        // Whether the scene is already on a cover, and the scenes before it: a new one must not be like them.
        ideaDrawn: typeof raw.ideaDrawn === 'boolean' ? raw.ideaDrawn : Boolean(raw.idea && raw.cover),
        // Belongs to the picture itself and moves together with it. Covers of the earlier version know only the scene.
        shot: raw.shot === undefined ? coverShot(raw.cover && raw.ideaDrawn !== false ? { idea: raw.idea } : null) : coverShot(raw.shot),
        shotBefore: coverShot(raw.shotBefore),
        past: list(raw.past).filter(text => typeof text === 'string').map(line).filter(Boolean),
        // One simple backdrop for all pictures of these outfits, as typed and in English for the artist.
        backdrop: line(raw.backdrop), backdropEnglish: line(raw.backdropEnglish),
        // The place these words were taken from, while nobody has rewritten them by hand.
        ...(line(raw.backdrop) && normalizeRoom(raw.place) ? { place: normalizeRoom(raw.place) } : {}),
        // Whether the scene of the cover is invented by the words of this backdrop too.
        coverBackdrop: raw.coverBackdrop === true,
        createdAt: Number(raw.createdAt) || 0,
    };
}
export const NEW_COLLECTION = 'Новая коллекция';
export const NEW_LOOK = 'Новый мейк';
export const NEW_HAIR = 'Новая причёска';
export const NEW_NAILS = 'Новый маникюр';
export const NEW_OWN = 'Новая карточка';
export const NEW_SHELF = 'Моя категория';
/** Twelve colours the eye tells apart. A collection keeps its own; a taken one, and while there is room also its neighbour on the wheel, is passed over. */
const DYES = [350, 20, 42, 72, 135, 168, 192, 214, 246, 272, 298, 326];
export function collectionHues(collections) {
    const hues = new Map(), worn = [];
    for (const { id, owner } of collections) {
        const taken = new Set(worn.filter(one => !one.owner || !owner || one.owner === owner).map(one => one.at));
        const first = [...id].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7) % DYES.length;
        const order = DYES.map((_, step) => (first + step * 5) % DYES.length), free = order.filter(at => !taken.has(at));
        const at = free.find(at => !taken.has((at + 1) % DYES.length) && !taken.has((at + DYES.length - 1) % DYES.length)) ?? free[0] ?? first;
        worn.push({ owner, at }); hues.set(id, DYES[at]);
    }
    return hues;
}
export const collectionsFor = (closet, person) => closet.collections.filter(item => isCommonFor(person, item) || (person && ownsOutfit(person, item)));
/** What this person can wear of a collection, in the order of the rail. */
export const collectionOutfits = (closet, person, collection) => { const ids = new Set(collection.outfits); return (person ? outfitsFor(closet, person) : closet.outfits).filter(outfit => ids.has(outfit.id)); };
/** A place from «Места» behind clothes: a copy of its words. `wish`: what the player wants otherwise, `changed` is the answer to the wish `applied`, `before`: the backdrop that stood there. */
export function normalizeRoom(raw) {
    const text = key => typeof raw?.[key] === 'string' ? raw[key].trim() : '';
    if (!text('text')) return null;
    const room = { id: text('id'), name: text('name'), text: text('text'), english: text('english') };
    for (const key of ['wish', 'applied', 'changed', 'before']) if (text(key)) room[key] = text(key);
    return room;
}
/** Is the wish in the words already? */
export const roomReady = room => !room?.wish || room.applied === room.wish && Boolean(room.changed);
/** What stands behind the clothes: the changed words, or the place as it is. */
export const roomWords = room => room.wish && roomReady(room) ? { text: room.changed, english: '' } : { text: room.text, english: room.english || '' };

/** Collections whose backdrop this outfit can take: first its own ones, then all the others. */
export const backdropsFor = (closet, person, outfit) => {
    const all = collectionsFor(closet, person).filter(item => item.backdrop), holds = item => item.outfits.includes(outfit.id);
    return [...all.filter(holds), ...all.filter(item => !holds(item))];
};
/** The backdrop that is drawn. A chosen one may be of any collection, by itself only a collection with this outfit gives it. `open`: the collection on the screen. */
export function backdropFor(closet, person, outfit, open = '') {
    if (outfit.backdrop === 'none') return null;
    if (outfit.backdrop === 'own') return outfit.behind?.trim() ? { id: outfit.id, own: true, backdrop: outfit.behind, backdropEnglish: outfit.behindEnglish || '' } : null;
    if (outfit.backdrop === 'place' && outfit.place?.text) { const { text, english } = roomWords(outfit.place); return { id: outfit.id, own: true, place: true, backdrop: text, backdropEnglish: english }; }
    const all = backdropsFor(closet, person, outfit), mine = all.filter(item => item.outfits.includes(outfit.id));
    return all.find(item => item.id === outfit.backdrop) || mine.find(item => item.id === open) || mine[0] || null;
}
const BEHIND = ' from behind';
/** The key of a picture drawn from behind: it lies beside the usual one of the same person or of the mannequin. */
export const fromBehind = key => key + BEHIND;
/** The key of a picture → whose it is and which side it shows. */
export const sideOfKey = key => String(key).endsWith(BEHIND) ? { key: String(key).slice(0, -BEHIND.length), back: true } : { key: String(key), back: false };
/** A picture on somebody else: a common thing drawn on one person is shown to all the others as well. */
const onOther = (item, person) => {
    const all = Object.entries(item?.tryOns || {}).filter(([key, src]) => src && sideOfKey(key).key !== person?.key);
    return (all.find(([key]) => !sideOfKey(key).back) || all[0])?.[1] || '';
};
/** Whose picture it is: the key of the person. */
export const wearerOf = (item, src) => { const found = Object.entries(item?.tryOns || {}).find(([, file]) => file === src); return found ? sideOfKey(found[0]).key : ''; };
/** How a picture on somebody else is signed. `before`: the word in front of the name while the front is seen. */
export function otherName(item, src, people, before = '') {
    const back = Object.entries(item?.tryOns || {}).some(([key, file]) => file === src && sideOfKey(key).back), key = wearerOf(item, src), all = people || [];
    // The same hero in another version of the card is still that hero: its name and the name of the version.
    const [card, version = 'main'] = key.split('@'), kin = all.find(one => one.key === key) || all.find(one => one.card && one.card === card);
    const other = kin && kin.key !== key ? kin.versions?.find(one => one.id === version)?.label : '', name = kin ? kin.name + (other ? ', ' + other : '') : 'другой герой';
    return back ? 'Сзади: ' + name : before ? before + ': ' + name : name.replace(/^./u, first => first.toUpperCase());
}
/** All pictures of an outfit for one person, by the names a hanger knows them by. `other`: on somebody else, only while there is nothing of one's own. */
export function outfitPictures(outfit, person) {
    const own = ownPictures(outfit, person);
    return { ...own, other: Object.values(own).some(Boolean) ? '' : onOther(outfit, person) };
}
function ownPictures(outfit, person) {
    const of = key => key && outfit.tryOns[key] || '';
    return {
        tryon: of(person?.key), mannequin: of(ON_MANNEQUIN), photo: outfit.photo || '',
        'tryon-back': of(person && fromBehind(person.key)), 'mannequin-back': of(fromBehind(ON_MANNEQUIN)), 'photo-back': outfit.photoBack || '',
    };
}
/** The words under the pictures in the mirror. The side comes first and by itself: behind a long name it would be cut off, and the back would pass for the front. */
export function pictureNames(pictures, name, other = '') {
    return {
        tryon: pictures['tryon-back'] ? 'Спереди' : name, 'tryon-back': 'Сзади',
        mannequin: pictures['mannequin-back'] ? 'Манекен спереди' : 'Манекен', 'mannequin-back': 'Манекен сзади',
        photo: pictures['photo-back'] ? 'Фото спереди' : 'Фото', 'photo-back': 'Фото сзади', other: other || 'Другой герой',
    };
}
/** What hangs on the hanger: the chosen picture, or whatever there is. */
export function outfitPicture(outfit, person) {
    const all = outfitPictures(outfit, person);
    return all[outfit.cover] || all.photo || Object.values(all).find(Boolean) || '';
}
const DRAWN_NAMES = { tryon: 'Примерка', 'tryon-back': 'Примерка', mannequin: 'На манекене', 'mannequin-back': 'На манекене', other: 'На другом герое', 'other-back': 'На другом герое' };
/**
 * The drawing the window «Образ» shows for one side when that side has no photo: the one hung on the hanger first,
 * then the try-on, the mannequin, another hero. An outfit made from the chat has nothing else (Sasha's bug, 31.12.2026).
 */
export function drawnPicture(outfit, person, back = false) {
    if (!outfit || (back ? outfit.photoBack : outfit.photo)) return null;
    // Somebody else's drawing of the same side: the other side of another hero would show the outfit turned the wrong way.
    // It is looked for even when this side has a photo of the other side: a back photo alone shows nothing of the front.
    const own = ownPictures(outfit, person), theirs = Object.entries(outfit.tryOns || {}).find(([key, src]) => src && sideOfKey(key).key !== person?.key && sideOfKey(key).back === back)?.[1] || '';
    const all = { ...own, other: theirs, 'other-back': theirs }, side = key => /-back$/.test(String(key || '')) === back;
    const keys = [...(side(outfit.cover) && Object.hasOwn(DRAWN_NAMES, outfit.cover) ? [outfit.cover] : []), ...(back ? ['tryon-back', 'mannequin-back', 'other-back'] : ['tryon', 'mannequin', 'other'])];
    const key = keys.find(name => all[name]);
    return key ? { src: all[key], key, label: DRAWN_NAMES[key] } : null;
}

/** The pictures of a look: its reference (its own photo or the one of the outfit it was read from), the portrait, the hair from behind, the try-on of that outfit. `other`: drawn on somebody else, only while there is nothing nearer. `hung`: the one on the shelf. */
export function lookPictures(look, person, outfits) {
    const from = look?.from && list(outfits).find(outfit => outfit.id === look.from), photo = look?.photo || from?.photo || '';
    const portrait = person && look?.tryOns[person.key] || '', back = person && look?.tryOns[fromBehind(person.key)] || '', tryon = person && from?.tryOns?.[person.key] || '', photoBack = look?.photoBack || '';
    const own = { portrait, back, tryon, 'photo-back': photoBack }[look?.cover] || photo || portrait || back || tryon || photoBack, other = own ? '' : onOther(look, person);
    return { photo, portrait, back, tryon, photoBack, other, hung: own || other };
}

export const goodHeat = value => typeof value === 'number' && value >= 0 && value <= 2;
export function defaultCloset() {
    return {
        version: 1,
        outfits: [],
        collections: [],
        looks: [],
        // The common bag, see vanity-bag.js: things that lie in no look, what was taken out of it, miniatures and how they are drawn.
        bag: [],
        bagOff: [],
        minis: {},
        mini: normalizeMini(),
        // A style pinned to a kind of miniature, see mini-styles.js.
        miniStyles: normalizeMiniStyles(),
        // Categories of the table that the player has added.
        shelves: [],
        // Categories of outfits that the player has added.
        types: [],
        // Whose clothes the player looked at last: { key, chat }. In that chat the window opens with them again.
        last: null,
        favourites: {},
        // Pictures for the image service are opt-in: they cost input tokens and leave the computer.
        options: { autoDescribe: true, readMakeup: true, cropPhotos: true, tagWords: false, tellModel: true, priority: 'closet', sendPhotos: false, sendPortraits: false, tryNew: false, track: 'marker', trackFace: true, face: 'strips', photoPause: PHOTO_PAUSE, coverHeat: 1 },
        vision: { mode: 'director', profileId: '', endpoint: '', approvedOrigin: '', apiKey: '', model: '', maxTokens: null },
        // Wishes for new photos that were once common to all heroes. Now every hero has their own, in `wishes.photos`; these are only offered.
        // What to take or to leave out when make-up is read from any new photo.
        lookWish: '',
        // The same for hairstyles.
        hairWish: '',
        // And for manicures.
        nailWish: '',
        // Russian words of the story ("порван рукав") with their one English translation.
        words: {},
    };
}

/** Repairs in place, so references held by an open window stay valid. */
/** The common list of translations is not endless, but a note of a look keeps its own: translated anew it would come out different. */
function keepWords(closet) {
    const all = Object.entries(closet.words);
    if (all.length <= MAX_WORDS) return;
    const used = new Set(list(closet.looks).flatMap(look => list(look?.pieces)).filter(piece => piece?.how).flatMap(piece => spoken(worded(piece))).filter(Boolean).map(wordKey));
    closet.words = Object.fromEntries(all.filter(([key], index) => index >= all.length - MAX_WORDS || used.has(key)));
}
export function ensureCloset(state) {
    const base = defaultCloset();
    if (!plain(state.closet)) state.closet = base;
    const closet = state.closet;
    closet.version = 1;
    if (!Array.isArray(closet.outfits)) closet.outfits = [];
    if (!Array.isArray(closet.collections)) closet.collections = [];
    for (const key of ['lookWish', 'hairWish', 'nailWish']) if (typeof closet[key] !== 'string') closet[key] = '';
    if (!Array.isArray(closet.looks)) closet.looks = [];
    if (!plain(closet.wishes)) closet.wishes = {};
    if (typeof closet.wishes.all !== 'string') closet.wishes.all = '';
    if (!plain(closet.wishes.people)) closet.wishes.people = {};
    // The dressing table: card of the hero → shelf → the words.
    if (!plain(closet.wishes.photos)) closet.wishes.photos = {};
    for (const [card, shelves] of Object.entries(closet.wishes.photos)) if (!plain(shelves)) delete closet.wishes.photos[card];
    if (!Array.isArray(closet.shelves)) closet.shelves = [];
    for (const key of ['bag', 'bagOff']) if (!Array.isArray(closet[key])) closet[key] = [];
    if (!plain(closet.minis)) closet.minis = {};
    if (!plain(closet.mini)) closet.mini = normalizeMini();
    closet.miniStyles = normalizeMiniStyles(closet.miniStyles);
    if (!Array.isArray(closet.types)) closet.types = [];
    if (!plain(closet.favourites)) closet.favourites = {};
    if (!plain(closet.last) || typeof closet.last.key !== 'string') closet.last = null;
    closet.options = { ...base.options, ...(plain(closet.options) ? closet.options : {}) };
    // Whose clothes win: the outfit, the tag in the post, or the outfit alone, and no tag is read at all.
    if (!['closet', 'chat', 'only'].includes(closet.options.priority)) closet.options.priority = 'closet';
    // How the condition of the clothes is followed: a hidden line of the model, the user's own info block, not at all.
    if (!['marker', 'chat', 'off'].includes(closet.options.track)) closet.options.track = 'marker';
    // How a collection without a cover looks.
    if (!['strips', 'fan', 'ribbons'].includes(closet.options.face)) closet.options.face = 'strips';
    closet.options.photoPause = cleanPause(closet.options.photoPause);
    // The temperature for scenes of the covers. null: the same as the director has.
    if (closet.options.coverHeat !== null && !goodHeat(closet.options.coverHeat)) closet.options.coverHeat = 1;
    for (const key of ['autoDescribe', 'readMakeup', 'cropPhotos', 'tellModel', 'trackFace']) closet.options[key] = closet.options[key] !== false;
    for (const key of ['sendPhotos', 'sendPortraits', 'tryNew', 'tagWords']) closet.options[key] = closet.options[key] === true;
    closet.vision = { ...base.vision, ...(plain(closet.vision) ? closet.vision : {}) };
    if (!['director', 'st', 'direct'].includes(closet.vision.mode)) closet.vision.mode = 'director';
    closet.words = Object.fromEntries(Object.entries(plain(closet.words) ? closet.words : {}).filter(([, text]) => typeof text === 'string' && text));
    keepWords(closet);
    return closet;
}

export function repairOutfits(closet) {
    const seen = new Set();
    closet.outfits = closet.outfits.map(normalizeOutfit).filter(item => item && !seen.has(item.id) && seen.add(item.id));
    const types = new Set();
    closet.types = list(closet.types).map(normalizeType).filter(item => item && !types.has(item.id) && types.add(item.id));
    for (const outfit of closet.outfits) if (isOwnType(outfit.type) && !types.has(outfit.type)) outfit.type = 'other';
    const listed = new Set();
    closet.collections = list(closet.collections).map(item => normalizeCollection(item, seen)).filter(item => item && !listed.has(item.id) && listed.add(item.id));
    const made = new Set();
    closet.looks = list(closet.looks).map(normalizeLook).filter(item => item && !made.has(item.id) && made.add(item.id));
    const things = new Set();
    closet.bag = list(closet.bag).map(normalizeThing).filter(piece => piece && !things.has(thingKey(piece)) && things.add(thingKey(piece)));
    closet.bagOff = [...new Set(list(closet.bagOff).filter(key => typeof key === 'string' && key))];
    closet.minis = normalizeMinis(closet.minis); closet.mini = normalizeMini(closet.mini);
    const shelves = new Set();
    closet.shelves = list(closet.shelves).map(normalizeShelf).filter(item => item && !shelves.has(item.id) && shelves.add(item.id));
    // Cards must not vanish because their category has been lost.
    for (const { kind } of closet.looks) if (isOwnSlot(kind) && !shelves.has(kind)) { shelves.add(kind); closet.shelves.push(normalizeShelf({ id: kind })); }
    return closet;
}

// English for the artist -----------------------------------------------------

/** The image model reads English. A phrase translated anew for every picture comes out different every time. */
export const needsEnglish = text => /\p{Script=Cyrillic}/u.test(String(text ?? ''));
const COMMON = Object.freeze({ 'порвано': 'torn', 'мокрое': 'wet', 'расстегнуто': 'unfastened', 'испачкано': 'stained' });
// "Порван рукав" and "порван рукав" are one phrase: the story may start it with a capital letter.
const wordKey = text => String(text).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
export function englishOf(text, words) {
    if (!text || !needsEnglish(text)) return text;
    const known = part => { const key = wordKey(part); return own(words, key) ? words[key] : own(COMMON, key) ? COMMON[key] : ''; };
    if (known(text)) return known(text);
    const parts = text.split(',').map(part => part.trim()).filter(Boolean);
    return parts.length && parts.every(known) ? parts.map(known).join(' and ') : text;
}
/** The garments as the artist gets them. What has no translation yet stays as it is: the director translates it. */
export const englishPieces = (pieces, words = {}) => knowOwn(pieces.map(piece => {
    // The one way into every picture: false nails from the shelf are the nails of the person there.
    const text = wornNails({ slot: piece.slot, text: englishOf(piece.text, words) }), note = piece.note && cleanNote(englishOf(piece.note, words)), brief = piece.brief && wornNails({ slot: piece.slot, text: englishOf(piece.brief, words) }), back = piece.back && englishOf(piece.back, words);
    return text === piece.text && note === piece.note && brief === piece.brief && back === piece.back ? piece : { ...piece, text, ...(note ? { note } : {}), ...(brief ? { brief } : {}), ...(back ? { back } : {}) };
}));
export function untranslated(dressed, words = {}) {
    const found = new Set();
    for (const { pieces } of dressed) for (const piece of englishPieces(pieces, words))
        for (const text of [...spoken(piece), piece.note]) if (needsEnglish(text)) found.add(text);
    return [...found];
}
/** Garments of an outfit keep the translation themselves, everything else goes to the common list.
 * `vars`: the data of the chat, where a thing may have a miniature of its own. Returns whether it has changed. */
export function rememberEnglish(closet, pairs, vars = null) {
    let moved = false;
    for (const [source, english] of pairs) {
        const text = plainShape(cleanPieceText(String(english ?? '').replace(/[,;]+/g, ' ')));
        if (!text || needsEnglish(text)) continue;
        if (closet.bagOff?.length) closet.bagOff = closet.bagOff.map(key => { const slot = key.split('|')[0]; return key === thingKey({ slot, text: source }) ? thingKey({ slot, text: cleanPaint(text) }) : key; });
        for (const outfit of [...closet.outfits, ...list(closet.looks), { pieces: list(closet.bag) }]) for (const piece of outfit.pieces) for (const part of ['text', 'brief', 'back']) if (piece[part] === source) piece[part] = isPaint(piece) ? cleanPaint(text) : text;
        // The miniature goes with the thing under its new words.
        for (const slot of new Set([...list(closet.bag), ...list(closet.looks).flatMap(look => look.pieces)].filter(piece => hasBag(piece.slot)).map(piece => piece.slot)))
            moved = moveMini(closet, vars, thingKey({ slot, text: source }), thingKey({ slot, text: cleanPaint(text) }), true) || moved;
        const key = wordKey(source);
        delete closet.words[key]; // the newest ones are the last to be dropped
        closet.words[key] = text;
    }
    keepWords(closet);
    return moved;
}

// People -------------------------------------------------------------------

const personKeys = person => new Set([person.name, ...list(person.aliases)].flatMap(characterNameKeys).filter(Boolean));
export const looseOwnerKey = name => 'name:' + normalizeCharacterName(name);

/**
 * Everyone who may own clothes: library cards first, then people of the current chat
 * who have no card yet, then owners who are neither (a deleted card must not hide outfits).
 */
/** The key of the wardrobe that belongs to one version of a card. The first one keeps the plain id, so everything saved before stays with it. */
export const versionKey = (card, version) => version && version !== 'main' ? card + '@' + version : card;
export const cardOf = person => person?.card || String(person?.key || '').split('@')[0];
/** The same person as another version: with its own wardrobe, face and photo. */
export const asVersion = (person, id) => { const one = (person?.versions || []).find(item => item.id === id); return one ? { ...person, key: versionKey(person.card, one.id), version: one.id, icon: one.icon || person.icon } : person; };
/** Common things hang with the first version: modern clothes must not turn up in the Middle Ages by themselves. */
const seesCommon = person => !person?.version || person.version === 'main';
export function closetPeople({ library = {}, present = [], outfits = [], cards = null } = {}) {
    const people = [];
    for (const [group, role] of [['personas', 'persona'], ['characters', 'character']])
        for (const [id, entry] of Object.entries(library?.[group] || {})) {
            if (!plain(entry) || !String(entry.name || '').trim()) continue;
            people.push({
                ...versionsOf(cards, group, id), name: String(entry.name).trim(), role, icon: entry.libraryIconData || '', photo: libraryPhoto(entry), shown: photoShown(entry),
                aliases: [entry.promptName, ...list(entry.aliases)].filter(Boolean).map(String),
                inLibrary: true, active: false, young: isYoung(String(entry.base || '')), hairCard: hairLength([], String(entry.base || '')), boy: String(entry.subject || '').trim().toLowerCase() === 'boy',
            });
        }
    // The name itself says more than an alias. Several cards with one name are all here: dressedPeople() picks one.
    const match = name => {
        const wanted = characterNameKeys(name), known = people.filter(person => person.inLibrary);
        const exact = known.filter(person => normalizeCharacterName(person.name) === wanted[0]);
        if (exact.length) return exact;
        const found = known.filter(person => { const keys = personKeys(person); return wanted.some(key => keys.has(key)); });
        return found.length === 1 ? found : [];
    };
    for (const item of list(present)) {
        const name = String(item?.name || '').trim();
        if (!normalizeCharacterName(name)) continue;
        const known = match(name);
        for (const person of known) { person.active = true; person.icon ||= item.icon || ''; }
        if (known.length) continue;
        if (!people.some(person => person.key === looseOwnerKey(name)))
            people.push({ key: looseOwnerKey(name), name, role: item.role || 'character', icon: item.icon || '', aliases: [], inLibrary: false, active: true });
    }
    for (const { key: owner, name: ownerName } of list(outfits).flatMap(ownersOf)) {
        if (people.some(person => ownsOutfit(person, { owner }) || person.card === owner.split('@')[0])) continue;
        people.push({ key: owner, name: ownerName || 'Без карточки', role: 'character', icon: '', aliases: [], inLibrary: false, active: false });
    }
    return people.map((person, index) => ({ person, index }))
        .sort((a, b) => Number(b.person.active) - Number(a.person.active) || a.index - b.index)
        .map(item => item.person);
}

function versionsOf(cards, group, id) {
    const record = cards?.raw?.[group]?.[id], pin = cards?.pins?.[id], more = plain(record?.versions) ? Object.entries(record.versions) : [];
    if (!more.length) return { key: id, card: id, ...(cards ? { version: 'main', versions: [{ id: 'main', label: 'Основная', icon: record?.libraryIconData || '' }] } : {}) };
    const version = typeof pin === 'string' && Object.hasOwn(record.versions, pin) ? pin : 'main';
    return { key: versionKey(id, version), card: id, version, versions: [{ id: 'main', label: 'Основная', icon: record.libraryIconData || '' }, ...more.map(([key, one]) => ({ id: key, label: String(one?.label || key), icon: one?.appearance?.libraryIconData || '' }))] };
}
/** The persona of the chat goes first, as everywhere in SP Imagen, also without a card in the library. */
export const personaFirst = people => { const mine = person => person.active && person.role === 'persona'; return [...people.filter(mine), ...people.filter(person => !mine(person))]; };
/** Who the window opens with: in the same chat the one the player looked at last, in another one the persona. `last`: { key, chat }. */
export function whoFirst(people, last, chat = '') {
    const row = personaFirst(people), seen = last?.chat === chat && (row.find(person => person.key === last.key || ownsOutfit(person, { owner: last.key })) || row.find(person => person.card && person.card === String(last.key).split('@')[0]));
    return seen || row[0] || null;
}

/** The version was deleted from the card: its things must not vanish, they hang with the first one. */
const strayed = (person, owner) => person.version === 'main' && owner.startsWith(person.card + '@') && !person.versions.some(item => versionKey(person.card, item.id) === owner);
/** A person without a card keeps their clothes after the card is created. */
export function ownsOutfit(person, outfit) {
    return ownersOf(outfit).some(({ key: owner }) => owner === person.key || strayed(person, owner) || seesCommon(person) && owner.startsWith('name:') && [...personKeys(person)].some(key => 'name:' + key === owner));
}
export const isCommonFor = (person, item) => !item.owner && seesCommon(person);
export const outfitsFor = (closet, person) => closet.outfits.filter(outfit => isCommonFor(person, outfit) || ownsOutfit(person, outfit));

// Worn state ---------------------------------------------------------------

const looseKeys = person => seesCommon(person) ? [...personKeys(person)].map(name => 'name:' + name) : [];
const choiceKey = (worn, person) => plain(worn) ? [person.key, ...looseKeys(person)].find(key => own(worn, key)) : undefined;
export function storedChoice(worn, person) {
    const key = choiceKey(worn, person);
    return key === undefined ? undefined : worn[key];
}

/**
 * null — nothing from the wardrobe. `auto` marks the favourite outfit nobody chose explicitly in this chat.
 * story: { chat, follow, until } — the messages that may have changed the clothes since.
 */
export function wornOutfit(closet, worn, person, story = {}) {
    const choice = storedChoice(worn, person);
    const face = faceOf(story.paint, person), dressed = (bare, entry, auto) => {
        const outfit = paintOutfit(bare, face?.choice, closet.looks);
        return { outfit, auto, entry, ...readStory({ outfit, entry: withFace(entry, outfit, face), names: [person.name, ...list(person.aliases)], ...story, face: faceSince(face, story) }) };
    };
    if (choice === null) return null;
    if (choice !== undefined) {
        const outfit = closet.outfits.find(item => item.id === choice?.id);
        if (outfit) return dressed(outfit, choice, false);
        // The outfit was deleted: fall through to the favourite, as in a chat without a choice.
        // What the story did before that outfit was put on still does not concern anybody.
    }
    const at = plain(choice?.at) ? { off: [], at: choice.at } : null;
    const id = storedChoice(closet.favourites, person);
    const favourite = id && closet.outfits.find(item => item.id === id);
    return favourite ? dressed(favourite, at && { id, ...at }, true) : null;
}

/** What was chosen for the face in this chat: { choice: { makeup, nails }, marks }. An empty id: washed off. */
export function faceOf(paint, person) {
    const marks = storedChoice(paint, person)?.marks;
    if (!plain(marks)) return null;
    const chosen = Object.entries(marks).filter(([slot, mark]) => isPaintSlot(slot) && plain(mark) && typeof mark.id === 'string');
    return chosen.length ? { marks, choice: Object.fromEntries(chosen.map(([slot, mark]) => [slot, mark.id])) } : null;
}
/** Since when the story concerns the face: from the moment something was chosen for it. `story.face` false: it never does. */
const faceSince = (face, story) => story.face === false ? false : face ? Object.fromEntries(Object.entries(face.marks).map(([slot, mark]) => [slot, mark?.at])) : null;
/** What the story did to the old lipstick does not concern the one put on later. The user's own marks stay. */
function withFace(entry, outfit, face) {
    const marks = Object.fromEntries(outfit.pieces.filter(piece => piece.now).map(piece => [piece.id, { off: false, note: '', at: (face.marks[piece.slot] || Object.values(face.marks).find(mark => mark?.id === piece.look))?.at }]));
    return Object.keys(marks).length ? { ...(entry || { off: [] }), marks: { ...marks, ...(plain(entry?.marks) ? entry.marks : {}) } } : entry;
}
/**
 * Puts looks on, washes them off ('') or gives the slot back to the outfit ('auto'). `ids`: { makeup, hair, nails }, any of them.
 * `at`: from here on the story concerns it. 'auto' keeps the place too, so that old smudges do not come back with the outfit.
 */
export function setFace(paint, person, ids, at) {
    const before = storedChoice(paint, person), marks = { ...(plain(before?.marks) ? before.marks : {}) };
    for (const [slot, id] of Object.entries(ids)) marks[slot] = { id, at };
    return setWorn(paint, person, Object.values(marks).every(mark => mark?.id === AS_OUTFIT && !mark.at) ? null : { marks });
}
/** Somebody dressed from the chat, with make-up from the table. Of the story only what happened to the make-up is taken. */
function paintedOnly(closet, person, story) {
    const face = faceOf(story.paint, person);
    if (!face) return null;
    const outfit = paintOutfit({ id: '', name: '', partial: false, photo: '', tryOns: {}, pieces: [] }, face.choice, closet.looks);
    if (!outfit.pieces.length) return null;
    const names = [...new Set(outfit.pieces.map(piece => closet.looks.find(look => look.id === piece.look)?.name))].filter(Boolean);
    outfit.name = names.join(' и ');
    const wear = readStory({ outfit, entry: withFace(null, outfit, face), names: [person.name, ...list(person.aliases)], ...story, face: faceSince(face, story) });
    const pieces = visiblePieces({ outfit, ...wear }).filter(isPaint);
    return pieces.length ? { outfit, pieces } : null;
}
/** What is really on the face of a person now, after everything the story has done: pieces of the three slots with their notes. */
export function faceWorn(closet, worn, person, story = {}) {
    const wear = wornOutfit(closet, worn, person, story);
    return (wear ? visiblePieces(wear) : paintedOnly(closet, person, story)?.pieces || []).filter(isPaint);
}

export function setWorn(worn, person, value) {
    const next = plain(worn) ? { ...worn } : {};
    for (const key of looseKeys(person)) delete next[key];
    next[person.key] = value;
    return next;
}

export const WORN_BY_VERSION = 'sp_imagen_worn_by_version';
/**
 * A chat of the time when all versions of a hero shared one wardrobe: what its version had on stays on that version.
 * Done once for a chat, before anybody can choose another version in it. True when something has been written.
 */
export function moveWornToVersions(vars, pins, versions, favourites) {
    if (!plain(vars) || vars[WORN_BY_VERSION]) return false;
    vars[WORN_BY_VERSION] = true;
    for (const [card, version] of Object.entries(plain(pins) ? pins : {})) {
        if (version === 'main' || !versions(card).includes(version)) continue;
        for (const store of [WORN_KEY, FACE_KEY]) if (plain(vars[store]) && own(vars[store], card)) {
            const { [card]: value, ...rest } = vars[store], key = versionKey(card, version);
            vars[store] = own(rest, key) ? rest : { ...rest, [key]: value };
        }
        const key = versionKey(card, version), star = favourites?.[card];
        if (star && !own(vars[WORN_KEY] || {}, key)) vars[WORN_KEY] = { ...(plain(vars[WORN_KEY]) ? vars[WORN_KEY] : {}), [key]: { id: star, off: [] } };
    }
    return true;
}

/** A garment touched by hand. The rest of the entry stays, a favourite becomes an explicit choice. */
export function markWorn(wear, id, change, at) {
    const entry = wear.entry || { id: wear.outfit.id, off: [] };
    const now = { off: wear.off.has(id), note: wear.notes.get(id) || '' };
    return { ...entry, marks: { ...(plain(entry.marks) ? entry.marks : {}), [id]: { ...now, ...change, at } } };
}

/** Garments that are on, each with its condition in `note`. Clothes from the story stand in for the outfit. */
export const visiblePieces = wear => [
    ...(wear.change ? wear.change.pieces : wear.outfit.pieces).filter(piece => !wear.off.has(piece.id)).map(piece => wear.notes.has(piece.id) ? { ...piece, note: wear.notes.get(piece.id) } : piece),
    ...wear.extras,
];
/** The story dressed someone in clothes that hang on no hanger. No id and no photo: nothing to attach. */
const storyOutfit = change => ({ id: '', name: 'Одежда из чата', partial: false, photo: '', tryOns: {}, pieces: change.pieces });

/** The words of the last posts. They may be very long and are asked about again and again: only the latest answer is kept. */
let sceneSeen = { scene: '', words: '  ' };
const sceneWords = scene => (scene === sceneSeen.scene ? sceneSeen : sceneSeen = { scene, words: ' ' + normalizeCharacterName(scene) + ' ' }).words;
/**
 * Who is dressed right now. A favourite counts only for people who are really in the scene.
 * `everyone`: the caller picks the people itself, as the phone does.
 * `bare`: also people who have taken everything off, for the note to the role-play model.
 */
export function dressedPeople({ closet, worn, people, scene = '', everyone = false, bare = false, story = {} }) {
    const mentioned = person => sceneWords(scene).length > 2 && [...personKeys(person)].some(key => key.length >= 2 && sceneWords(scene).includes(' ' + key + ' '));
    // Two cards with one name are one person for the scene: the one with a choice in this chat, then the one who is here.
    const best = new Map(), keys = new Set(list(people).map(person => person.key)), byName = new Set(list(people).flatMap(person => characterNameKeys(person.name)));
    for (const person of list(people)) {
        const from = choiceKey(worn, person), name = normalizeCharacterName(person.name);
        // An alias of this person is the real name of somebody else: the clothes were chosen for that one.
        const alias = from !== undefined && from !== person.key ? from.slice('name:'.length) : '';
        if (alias && !characterNameKeys(person.name).includes(alias) && (keys.has(from) || byName.has(alias))) continue;
        const weight = (from !== undefined ? 4 : 0) + (person.active ? 2 : 0) + (choiceKey(closet.favourites, person) !== undefined ? 1 : 0);
        if (weight > (best.get(name)?.weight ?? -1)) best.set(name, { person, weight });
    }
    const chosen = new Set([...best.values()].map(item => item.person));
    const result = [];
    for (const person of list(people)) {
        if (!chosen.has(person)) continue;
        const wear = wornOutfit(closet, worn, person, story);
        // A persona that was switched off, or somebody who has left, keeps the clothes but not the place in the scene.
        const guest = person.role === 'persona' || !person.inLibrary;
        if (!wear) {
            const face = !guest || everyone || person.active || mentioned(person) ? paintedOnly(closet, person, story) : null;
            if (face) result.push({ person, ...face, auto: false, change: null, off: [] });
            continue;
        }
        if ((wear.auto || guest) && !everyone && !person.active && !mentioned(person)) continue;
        const pieces = visiblePieces(wear);
        const outfit = wear.change ? storyOutfit(wear.change) : wear.outfit;
        // The outfit had clothes and every one of them is off, by the story or by hand: the person is undressed,
        // the old tag of the chat does not dress them again (decision of Sasha and the author, 30.12.2026).
        const naked = stripped(outfit.pieces, pieces);
        // No pieces of an outfit never described: the chat stays the source then.
        if (!pieces.length && !naked && !(bare && wear.outfit.pieces.length)) continue;
        result.push({ person, outfit, pieces, auto: wear.auto, change: wear.change, off: outfit.pieces.filter(piece => wear.off.has(piece.id)), ...(naked ? { naked } : {}) });
    }
    return result;
}

/** The condition stands in brackets, so commas inside it do not split the garment. */
const pieceWords = piece => piece.note ? piece.text + ' (' + piece.note + ')' : piece.text;

/** The same garments for a picture where the face is small. */
export const farPieces = pieces => pieces.map(piece => isPaint(piece) ? { ...piece, text: shortPaint(piece) } : piece);

/** English garment phrases for the director, one comma-separated field per garment. */
export function wornText(outfit, pieces, chatRecord) {
    let text = pieces.map(pieceWords).join(', ');
    // Only the make-up is left on: it says nothing about the clothes, so the chat keeps telling about them.
    const painted = pieces.length > 0 && !hasClothes(pieces);
    if (!outfit.partial && !painted) return text;
    const mine = text;
    // Separate garments: the chat record keeps dressing everything they do not replace.
    // A coat goes over the dress from the chat, a skirt replaces the trousers.
    const nude = chatRecord === 'no clothing';
    if (chatRecord && !nude) {
        const has = slot => pieces.some(piece => piece.slot === slot);
        const rest = filterWardrobeForCoverage(chatRecord, {
            upper: has('top') || has('full') ? 'uncovered' : 'covered',
            lower: has('bottom') || has('full') ? 'uncovered' : 'covered',
        }).split(',').filter(part => part.trim() && !(has('shoes') && SHOES.test(part)) && !(has('outer') && OUTER.test(part)) && !has(wornKind(part) || null)).join(',').trim();
        if (rest) text += ', ' + rest;
    }
    if (nude) return painted ? chatRecord + ', ' + text : text;
    if (!outfit.partial) return text;
    // Nothing is known about the other half. Say so, instead of letting it read as bare skin.
    const covered = wardrobeCoverage([clothesOnly(pieces), text.slice(mine.length)].filter(Boolean).join(', '));
    if (covered.upper === 'uncovered') text += ', simple matching top';
    if (covered.lower === 'uncovered') text += ', simple matching bottoms';
    return text;
}

/**
 * What covers the body. Shoes, hats and bracelets say nothing about the shirt, whatever words describe
 * them. They are read only to notice a shirt that has got into the wrong part of the list.
 */
const clothesOnly = pieces => pieces.filter(piece => !isPaint(piece)).map(piece => {
    if (!['shoes', 'head', 'acc'].includes(piece.slot)) return piece.text;
    const head = piece.text.split(/ (?:with|and|over|under|on|at|in|around|с|со|и|на) /i)[0], covered = wardrobeCoverage(head);
    return covered.upper === 'covered' || covered.lower === 'covered' ? head : '';
}).filter(Boolean).join(', ');

const SWIM = /\b(?:bikinis?|swim(?:suits?|wear| ?trunks| ?shorts| briefs| bottoms| top)|monokini|tankini|bathing suit)\b/i;
/** A jacket alone says nothing about the trousers: such a photo is a separate garment, not an outfit. */
export function looksPartial(type, pieces) {
    // A category of the player's own does not say that it is for the beach, the clothes do.
    if (type === 'beach' || pieces.some(piece => piece.slot === 'under' || isOwnType(type) && SWIM.test(piece.text))) return false;
    const covered = wardrobeCoverage(clothesOnly(pieces));
    return covered.upper === 'uncovered' || covered.lower === 'uncovered';
}

/**
 * Puts the worn outfits into the wardrobe map that already holds the chat and card records.
 * `keepRecords`: also return the replaced records, the condition of the clothes is read from them.
 */
/** The hidden lines about torn or changed clothes are tags too: "no tags" must mean none. The user's choice waits. */
export const followedBy = options => options.priority === 'only' ? 'off' : options.track;

export function applyClosetToWardrobe(wardrobe, dressed, { priority = 'closet', canonical = name => name, keepRecords = false } = {}) {
    const used = [];
    for (const { person, outfit, pieces, naked } of dressed) {
        const name = canonical(person.name);
        // Everything taken off: nothing of the old tag is worn. A young person gets a plain tank top and shorts, as in «Нарисовать».
        // With «Метки» first a tag of the post still wins, if there is one.
        if (naked && !(priority === 'chat' && wardrobe.get(name) !== undefined)) {
            wardrobe.set(name, [person.young ? 'plain white tank top, plain knee-length shorts' : 'no clothing', ...pieces.map(pieceWords)].join(', '));
            used.push({ name, outfit: outfit.name });
            continue;
        }
        const record = wardrobe.get(name);
        // The tag in the post wins over the outfit. It says nothing about the make-up put on at the table.
        // What the story has made of it (another hairstyle, a washed lip) belongs to it as well.
        const table = new Set((outfit?.pieces || []).filter(piece => piece.now).map(piece => piece.slot));
        const face = priority === 'chat' && record !== undefined ? pieces.filter(piece => piece.now || isPaint(piece) && table.has(piece.slot)) : null;
        if (face && !face.length) continue;
        wardrobe.set(name, face ? wornText({ partial: false }, face, record) : wornText(outfit, pieces, record));
        used.push({ name, outfit: outfit.name, ...(keepRecords && record && record !== 'no clothing' ? { record } : {}) });
    }
    return used;
}

/**
 * A short note for the role-play model. Empty when nobody is dressed from the wardrobe.
 * `log`: also ask for a hidden line whenever the story changes these clothes, `face`: and the make-up and the hair.
 */
export function closetNote(dressed, { log = false, face = true, shelves = [] } = {}) {
    if (!dressed.length) return '';
    const words = piece => logName(piece.label) + (piece.note ? ' (' + piece.note + ')' : '');
    const mine = all => [...new Set(all.map(piece => piece.slot).filter(isOwnSlot))].map(slot => [(logName(slotName({ shelves }, slot)) || NEW_SHELF) + ': ', all.filter(piece => piece.slot === slot)]);
    const slots = list => [['hairstyle: ', list.filter(piece => piece.slot === 'hair')], ['make-up and nails: ', list.filter(piece => piece.slot !== 'hair' && !isOwnSlot(piece.slot))], ...mine(list)].filter(([, some]) => some.length).map(([name, some]) => name + some.map(words).join(', ')).join('; ');
    return '[Current clothing, chosen by the user. Keep it consistent; it changes only when the story changes it.\n'
        + dressed.map(({ person, outfit, pieces: all, off = [] }) => ({ person, outfit, off, pieces: all.filter(piece => !isPaint(piece)), paint: all.filter(isPaint) })).map(({ person, outfit, pieces, paint, off }) => logName(person.name)
            + (pieces.length ? (outfit.partial ? ' has on, among other clothes: ' : ' is wearing: ') + pieces.map(words).join(', ') : hasClothes(off) || !paint.length ? ' has taken everything off' : '')
            + (paint.length ? (pieces.length || hasClothes(off) ? '; ' : ' has this ') + slots(paint) : '') + (log && off.length ? '; not worn now: ' + off.map(words).join(', ') : '')).join('\n')
        + (log ? '\n\n' + WEAR_REQUEST + (face && dressed.some(row => [...row.pieces, ...(row.off || [])].some(piece => own(PAINT_SLOTS, piece.slot))) ? FACE_REQUEST : '') + WEAR_END : '') + ']';
}

// Files --------------------------------------------------------------------

/** The files of an outfit or of a look of the table. */
export const outfitFiles = outfit => [outfit.photo, outfit.photoBack, ...Object.values(outfit.tryOns || {})].filter(Boolean);

/** Only files this module has written itself may ever be deleted. */
export function ownedClosetPath(source) {
    if (typeof source !== 'string') return null;
    const path = source.trim().replace(/^\/+/, '');
    return /^user\/images\/sp-imagen-wardrobe\/wear_[a-z\d]{6,40}\.(?:png|webp|jpe?g)$/i.test(path) ? path : null;
}

// Try-on -------------------------------------------------------------------

const EYES = /^(?!.*hair)[\s\w-]*[\s_]eyes\s*$/i;
/** The eyes in the words turn the head to the viewer. Only a tag of its own goes, a sentence stays as it is. */
const eyeless = appearance => appearance.split(',').filter(part => !EYES.test(part)).join(',').trim();
/** One hairstyle on a person, near enough to see it and far enough to see all of it. */
/** `frame`: the «Ракурс» the player chose, otherwise the length of the hair decides. `seen(frame)`: the words of the card for that crop. */
function hairPrompt({ subject, appearance, pieces, backdrop, behind, dress = '', frame = '', seen = null }) {
    const chosen = frame || hairFrame(hairLength(pieces, appearance)), words = seen ? seen(chosen) : appearance;
    return 'solo, ' + (subject && subject !== 'other' ? '1' + subject + ', ' : '') + FRAME_WORDS[chosen] + (behind ? 'from behind, facing away, back of head, focus on hair, ' : 'looking at viewer, ')
        + (backdropLine(backdrop) || 'simple background') + ' | '
        + [subject || 'other', words, pieces.map(pieceWords).join(', '), ...(dress ? [dress] : ['plain white t-shirt', chosen === 'full body' || chosen === 'cowboy shot' ? 'plain long trousers' : ''])].filter(Boolean).join(', ');
}

/** The tone of the skin out of a card, for a picture that shows only the hands: "fair skin", "dark skin". Nothing else of the person is in it. */
export function skinOf(card) {
    const found = [];
    for (const part of String(card || '').replace(/_/g, ' ').split(/[,.;|\r\n]/)) {
        const tone = part.match(/((?:[a-z-]+ ){1,4})skin(?: ?tone)?(?=\s*(?:$|[)}\]:]|and\b|with\b))/i), kind = part.match(/\b([a-z]+)[- ]skinned\b/i), bare = part.match(/^\W*(tan|tanned|pale)\W*$/i);
        // "She has fair skin", "a scar on her pale skin": only the words right before it.
        const words = tone ? tone[1].trim().split(' ').reduce((kept, word) => /^(?:an?|the|her|his|their|its|has|have|having|with|and|is|on|of|over|under|across|she|he|they)$/i.test(word) ? [] : [...kept, word], []).join(' ') : kind?.[1] || bare?.[1] || '';
        if (words) found.push(words + ' skin');
    }
    return [...new Set(found)].join(', ');
}
/** One phrase about hands and feet: the picture of the hands takes its half. Painted toes alone lend their colour to the fingers. */
function handsOnly(text) {
    const words = text.replace(/ on (?:(?:the|her|his|both) )?(?:hands|fingers|finger ?nails) and (?:(?:the|her|his|both) )?(?:toes|feet|toe ?nails)\b/gi, '')
        .replace(/\b((?:finger ?)?nails) and (?:(?:the|her|his|matching) )?(?:toe ?nails|toes|feet)\b/gi, '$1');
    const toes = words.search(/\btoe ?nails?\b|\bpedicure\b/i), before = toes < 0 ? '' : words.slice(0, toes);
    if (/\bnails?\b|\bfinger ?nails?\b|\bmanicure\b/i.test(before)) return before.slice(0, Math.max(before.lastIndexOf(' and '), before.lastIndexOf(' with '), before.lastIndexOf(' on ')) + 1 || undefined).trim();
    return words.replace(/\btoe ?nail(s?)\b/gi, 'fingernail$1').replace(/\bpedicure\b/gi, 'manicure').replace(/\bbig toe(s?)\b/gi, 'thumb$1').replace(/\btoe(s?)\b/gi, 'finger$1');
}
// The opening was chosen on real pictures by the author: two false nails on a stand, and no hand that could grow a third one.
const TIPS = '6::nails::, 6::exactly two false nails::, 6::one neat row::, -5::skin, fingers, hands::';
const ALONE = '1.5::solo::'; // of an avatar
/** The weights are the language of NovelAI: another artist would read the signs as words. Only our own ones are taken off, those of the card stay. */
export const withoutWeights = prompt => plainStraight(prompt).replace(TIPS, 'nails, exactly two false nails, one neat row, no skin, no fingers, no hands').replace(NOBODY, 'no humans').replace(NO_FACE, 'no humans').replace(ALONE, 'solo');

const LENGTH = /\b(?:(?:very|extra|extremely|super|ultra)[ -])?(?:long|short|(?:medium|mid)[ -]length|medium(?= (?:almond|stiletto|coffin|ballerina|oval|round|square|squoval|pointed|claw)))\b/gi;
const SHAPE = /\b(almond|stiletto|coffin|ballerina|oval|round(?:ed)?|square|squoval|pointed|claw|talon)(?:[ -]shaped?)?\b/gi;
/** "Tipped with gold", "each with a planet": these words are not torn apart. */
const JOINED = /^(?:tipped|decorated|covered|adorned|painted|strewn|studded|dusted|filled|edged|outlined|accented|topped|lined|streaked|speckled|sprinkled|embellished|trimmed|framed|finished|layered|marbled|each)$/i;
/** "Long almond cherry fingernails with gold lines on the ring nail" → { form: "long almond-shaped", design: "cherry, gold lines on one nail" }. */
export function nailParts(text) {
    const words = handsOnly(onNails(text)), detail = words.search(/ with /i), found = words.search(/\b(?:finger[ -]?)?nails?\b(?![ -]?(?:polish|varnish|lacquer|art|paint|beds?|tips?|stickers?)\b)/i), name = detail >= 0 && found > detail ? -1 : found, at = name < 0 ? detail : name;
    const after = at < 0 ? '' : words.slice(at).replace(name < 0 ? '' : /^(?:finger[ -]?)?nails?\b/i, ''), shut = after.match(/^(?:[}\])]|::)+/)?.[0] || '';
    const head = (at < 0 ? words : words.slice(0, at).replace(/ on (?:(?:the|her|his|their) )?$/i, '')).trimEnd() + shut, tail = after.slice(shut.length);
    const form = [...head.match(LENGTH) || [], ...[...head.matchAll(SHAPE)].map(([, shape]) => shape.replace(/ed$/i, '') + '-shaped')].join(' ').toLowerCase();
    // Two nails on a stand have neither a ring finger nor an end of the finger.
    // Whatever is named here is drawn, so a finger may not even be a place.
    const FINGER = '(?:ring|index|pointer|middle|little|pinky|pinkie|thumb)', AFTER = '(?=$| (?:and|with|in|at|that|over|under|around)\\b|[,;.)])';
    const several = new RegExp('\\b' + FINGER + '(?: ?(?:finger ?)?nails?| fingers?)?(?:(?:,? and |, )(?:(?:the|her|his|their) )?' + FINGER + '(?: ?(?:finger ?)?nails?| fingers?)?)+(?![\\w-])', 'gi'), bare = new RegExp('\\b(on|across|over) (?:the|her|his|their) (?:ring|index|pointer|pinky|pinkie|thumb)' + AFTER, 'gi');
    const plain = part => part.replace(/ (?:exactly )?(?:at|up to|to|past|beyond) the (?:very )?end of the fingers?\b/gi, ' in the middle')
        .replace(/\b(one|each|two|three|four|some|both|all) of (?:them|the (?:nails|tips))\b/gi, (all, which) => which + (/^(?:one|each)$/i.test(which) ? ' nail' : ' nails'))
        .replace(several, 'one nail').replace(bare, '$1 one nail')
        .replace(/\b(?:finger|thumb)[ -]?tips?\b/gi, 'ends').replace(/\bcuticles?\b/gi, 'base').replace(/\bnail beds?\b/gi, 'base').replace(/\bhand[ -](?=(?:painted|drawn|made|crafted)\b)/gi, '')
        .replace(/\bskin[ -](?:colou?red|tone[ds]?|like|colou?r)\b/gi, 'beige').replace(/\b(snake|crocodile|croc|alligator|lizard|dragon|fish|shark|mermaid|leopard|tiger|animal|reptile|ostrich|peach)[ -]skin\b/gi, '$1skin').replace(/\b(?:(?:bare|visible|clean|naked) ){0,3}skin\b/gi, 'clear gaps')
        .replace(/ (?:on|over|across) (?:(?!(?:and|with|of|on|in|at|nails?|one|each|every) )[a-z-]+ ){0,4}(?:hands?|fingers?)(?![\w-]| ?nail)/gi, '')
        .replace(/\b(?:ring|index|pointer|middle|little|pinky|pinkie|thumb) (?:finger ?)?nails?\b/gi, 'one nail').replace(/\b(?:the|both|each|every|her|his|their) one nail\b/gi, 'one nail').replace(/\b(?:the )?nails? of one nail\b/gi, 'one nail')
        .replace(/ (?:of|on|across|along|around|over) (?:(?:the|both|all|her|his|their) )*(?:(?:finger ?)?nails|hands|fingers|thumbs?)\b(?! (?:of|bed|tip))/gi, '').replace(/ (?:of|on|across|along|around|over) (?:(?:all|both) of )?them\b/gi, '').replace(/\bfinger ?nail/gi, 'nail').replace(/\bfinger(s?)\b/gi, 'nail$1');
    const tidy = part => part.replace(/\s+/g, ' ').replace(/([{[(]|::) /g, '$1').replace(/^[\s,:;]+|[\s,;]+$/g, '');
    // "Gradient nails from pink to violet with stars": what goes on without "with" belongs to the words before it.
    const base = plain(head).replace(LENGTH, ' ').replace(SHAPE, ' '), more = plain(' ' + tail), design = tidy(/^\s*with\b/i.test(more) ? [tidy(base), tidy(more.replace(/^\s*with\b/i, ''))].filter(Boolean).join(', ') : base + ' ' + more.replace(/(\S+) with /i, (all, word) => JOINED.test(word) ? all : word + ', ')).replace(/^in /i, '');
    return { form, design };
}
/** A manicure is a miniature: false nails on a stand. Neither the person nor the skin is named. */
function nailsPrompt({ pieces, backdrop }) {
    const parts = pieces.map(piece => nailParts(pieceWords(piece))), every = key => [...new Set(parts.map(part => part[key]).filter(Boolean))].join(', '), form = every('form'), design = every('design');
    // Nobody sees the lower side of a nail that stands with its face to the viewer.
    const below = /\bunder ?-?sides?\b|\bunderneath\b|\b(?:lower|inner|back|reverse) sides?\b|изнанк|изнутри|снизу|с обратной|обратн[а-яё]* сторон|задн[а-яё]* сторон/i.test(design);
    return TIPS + ', ' + NOBODY + ', nail-shape, still life, solid white plastic stand, extreme close-up, evenly spaced separate tips, pointing up, ' + (below ? 'one of them turned around to show its back side, ' : '')
        + 'very aesthetic nail design, ' + (backdropLine(backdrop) || 'simple background') + ',' + (form ? '\nFORM: ' + form + ';' : '') + (design ? '\nDESIGN: ' + design : '');
}

/** What the miniature of a manicure must not have, added to the negative prompt of the style. */
export const NAILS_NEGATIVE = 'skin, fingers, hands, feet, toes';

/** Make-up alone, and nothing of it below the chin: the picture is the face from edge to edge. */
export const onlyFace = pieces => pieces.length > 0 && pieces.every(piece => piece.slot === 'makeup' && placesOf(piece.text).every(place => place === 'head') && !/\b(?:neck|throat|d[eé]collet[eé])\b/i.test(piece.text));
const BODY = /\b(?:breasts?|bust|chest|cleavage|collar ?bones?|shoulders?|neck|waist|hips?|belly|stomach|abs|navel|thighs?|legs?|knees?|feet|arms?|hands?|fingers?|(?:finger|toe)?nails|back|butt(?:ocks)?|ass|figure|build|body|bod(?:y|ied)|curvy|slim|slender|skinny|petite|muscular|muscles|toned|athletic|tall|height|stature|tail|wings|\d+ ?(?:cm|kg|ft|lbs?))\b/i;
const ON_FACE = /\b(?:face|facial|eyes?|eyed|lips?|mouth|nose|cheeks?|cheekbones?|brows?|eyebrows?|eyelashes|lashes|freckles|freckled|jaw|jawline|chin|forehead|ears?|skin|skinned|hair|bangs|fringe|beard|stubble|moustache|horns?|fangs)\b/i;
/** What of the card belongs to a face alone. The view "only the face" of the library when it is set up, otherwise the card without the figure: every word about shoulders or height moves the camera away. */
/** `whole`: the hair keeps its length, a head with the shoulders shows it. */
function faceWords(entry, known, whole = false) {
    const said = hasConfiguredAppearanceViews(entry) && entry.base ? visibleAppearanceRanges(entry.appearanceRanges || [], 'face', entry.appearanceSelections || {}, true).map(range => range.text.replace(/[|\r\n]+/g, ' ').trim().replace(/[\s,;]+$/, '')).filter(Boolean).join(', ') : '';
    const plainly = part => part.replace(/_/g, ' '), kept = (said || known).split(/(?<=[,;.])\s+|,/).map(part => part.replace(/^[\s,;]+|[\s,;.]+$/g, '')).filter(Boolean)
        // A bracket or a weight is open for the words after it too: such a part stays whole.
        .filter(part => /[{}[\]()]|::/.test(part) || !BODY.test(plainly(part)) || ON_FACE.test(plainly(part)))
        .map(part => whole || !/\bhair\b/i.test(plainly(part)) || /[{}[\]()]|::/.test(part) ? part : plainly(part).replace(/\s+(?:and\s+)?(?:that\s+)?(?:falling|falls|flowing|reaching|reaches|cascading|down|to|past|over)\s+(?:down\s+)?(?:to\s+|over\s+|past\s+)?(?:(?:her|his|their|the)\s+)?(?:shoulders?|waist|hips?|back|chest|knees?|thighs?|floor)\b/i, '').replace(/\b(?:(?:very|extremely|absurdly)[ _])?(?:long|(?:shoulder|chest|waist|hip|knee|floor|ankle)-length)[ _]+/i, ''))
        .filter(part => part && !/^hair$/i.test(part));
    // A fringe of a random colour would make it somebody else.
    if (!kept.some(part => hairColour(part))) kept.push(hairColour(known));
    return kept.filter(Boolean).join(', ');
}
function facePrompt({ subject, entry, known, pieces, backdrop }) {
    return 'solo, ' + (subject && subject !== 'other' ? '1' + subject + ', ' : '') + 'face focus, extreme close-up of the face, only the face in the frame, the face fills the whole picture from the forehead to the chin, straight-on, looking at viewer'
        + (backdropLine(backdrop) ? ', ' + backdropLine(backdrop) : '') + ' | ' + [subject || 'other', faceWords(entry, known), pieces.map(pieceWords).join(', ')].filter(Boolean).join(', ');
}

/** The words of the card for its avatar. `angle`: 'face' or 'head', whose tags of the library are taken. '' when the card says nothing about the head. */
export function avatarLooks(entry, angle = 'face') {
    const known = String(entry?.base || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').trim();
    // An angle left empty, or with the tags of «Всегда» alone («slim»), shows no head: the neighbour angle helps, then the whole card.
    const own = [angle, angle === 'face' ? 'head' : 'face'].map(name => angleLook(entry, name)).find(text => text && (ON_FACE.test(text.replace(/_/g, ' ')) || needsEnglish(text)));
    // A card not laid out by angles yet: the words of the figure stay out, they would move the camera away.
    if (!own) return faceWords({ base: known }, known, angle === 'head');
    // The hair is seen on every portrait: without its colour the artist would invent one.
    const colour = hairColour(own) ? '' : hairColour(known);
    return own + (colour ? ', ' + colour : '');
}
/** girl / boy / other of the card; a card without a type is read by its own words, when they speak of one person only. */
function avatarSubject(entry) {
    const said = String(entry?.subject || '').trim().toLowerCase(), words = String(entry?.base || '').replace(/_/g, ' ');
    if (/^(?:girl|boy|cat|dog|other)$/.test(said)) return said;
    const girl = /\b\d*(?:girl|woman|female|lady)\b|девушк|женщин|девочк/i.test(words), boy = /\b\d*(?:boy|man|male|guy)\b|мужчин|парень|юнош|мальчик/i.test(words);
    return girl === boy ? '' : girl ? 'girl' : 'boy';
}
/** An avatar for a card of the library, in the words of Nest (29.12.2026): the shot is the same for both angles.
 *  `looks`: already translated words of the card. `wish`: English words of the player for this one picture. */
export function avatarPrompt({ entry, angle = 'face', wish = '', looks = avatarLooks(entry, angle) }) {
    const subject = avatarSubject(entry), asked = backdropLine(wish);
    return (subject ? '1' + subject + ', ' : '') + 'extreme close-up, portrait, ' + ALONE + ', face' + (asked ? ', ' + asked : '') + ' | ' + looks;
}

/** The | divides the scene from the person, so it cannot stay inside a backdrop. */
export const backdropLine = text => String(text || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.]+|[\s,.]+$/g, '');
/** worn: the try-on of the wardrobe. The nails are on the person there, even when all the clothes are taken off; false nails on a stand belong to the dressing table alone. near: the portrait of the dressing table. A person of the wardrobe who has only the make-up left on is still drawn dressed. */
/** bare: the words of bareWords() for the parts of a grown-up person whose clothes were left out of the picture. */
export function tryOnPrompt({ entry: card, outfit, pieces: given, backdrop = '', behind = false, near: close = false, worn = false, plain: simple = false, bare = '', view = '' }) {
    // On a bare body a belt is only a belt: "belt on jeans" would bring the jeans back.
    const all = given.map(piece => piece.slot === 'nails' && piece.text ? { ...piece, text: fingerNails(onNails(piece.text)) } : (bare || simple) && trinket(piece) ? { ...piece, text: trinketHead(piece.text) } : piece);
    // A face with raised hands shows no feet: painted toes in the words would only bend the picture.
    const hands = all.filter(piece => cosmeticOf(piece) !== 'toes'), front = hands.length && !hasClothes(all) ? hands : all;
    // `behind`: the person stands with the back to the viewer. A fringe alone is not seen from there, yet it is all there is to draw.
    const turned = behind ? backPieces(front) : front, pieces = turned.length ? turned : front;
    // Clothes left out of the picture and only paint is left: the words for the bare body take the place of the plain clothes of a close view.
    // The bare body is seen from behind too, even when nothing else is.
    const dress = backdropLine(bare);
    if (!turned.length && !simple && !dress && !front.some(piece => piece.slot === 'hair')) behind = false;
    const entry = restyleEntry(card, front);
    const subject = /^(?:girl|boy|cat|dog|other)$/i.test(String(entry?.subject || '').trim()) ? entry.subject.trim().toLowerCase() : '';
    const known = String(entry?.base || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').trim(), appearance = behind ? eyeless(known) : known;
    // «Ракурс»: only the words of the card that this crop shows, as in the chat. A card without angles of its own gives all of it.
    // A portrait shows no hands: their words leave, unless the nails are drawn (`hands`): then the words of the card for the hands come, without any pose.
    // Under loose clothes the words of the waist, the hips and the legs leave: with them the artist draws the clothes tight.
    const frame = isDrawView(view) ? view : '', prose = card?.appearanceFormat === 'prose', loose = looseCover(all), seen = (crop, hands = false) => {
        const said = crop ? cardLook(card, crop, behind, front) : null;
        let words = withoutHiddenFigure(said === null ? known : said.replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim(), loose, { prose });
        if (crop === 'portrait') words = [withoutHands(words, prose), hands ? handWords(card) : ''].filter(Boolean).join(prose ? ' ' : ', ');
        return behind ? eyeless(words) : words;
    };
    // Make-up alone is looked at from near, everything else shows the whole figure with short words for the face.
    const face = pieces.length > 0 && !hasClothes(pieces), nails = pieces.some(piece => piece.slot === 'nails'), only = nails && pieces.every(piece => piece.slot === 'nails'), feet = worn && only && pieces.every(piece => cosmeticOf(piece) === 'toes');
    // A tattoo on the ankle is not seen on a portrait: the framing follows the place of the thing.
    const mine = pieces.filter(piece => isOwnSlot(piece.slot)), places = mine.flatMap(piece => placesOf(piece.text)), at = name => places.includes(name);
    const shot = feet ? 'legs' : !mine.length || !face ? '' : at('legs') || at('feet') ? 'legs' : at('back') && !at('head') && !at('front') ? 'back' : places.length && places.every(place => place === 'head') ? '' : mine.length === pieces.length && places.length && places.every(place => place === 'hands') ? 'hands' : 'upper';
    // A close view would cut long hair at the shoulders.
    if (face && pieces.every(piece => piece.slot === 'hair')) return hairPrompt({ subject, appearance, pieces, backdrop, behind, dress, frame, seen });
    if (only && !worn) return nailsPrompt({ pieces, backdrop });
    if (close && onlyFace(pieces)) return facePrompt({ subject, entry, known, pieces, backdrop });
    const tall = frame === 'full body' || frame === 'cowboy shot';
    const wear = dress ? ', ' + dress : tall && (!shot || shot === 'upper') ? ', plain white t-shirt, plain knee-length shorts' : { legs: ', plain white tank top, plain knee-length shorts, barefoot', back: ', plain white open-back top', upper: ', plain white sleeveless top' }[shot] || ', plain white t-shirt';
    const near = { legs: 'full body, standing, ', back: 'upper body, from behind, looking back over the shoulder, ', upper: 'upper body, ', hands: 'portrait, close-up, hands raised near face, ' }[shot];
    // Without the words for a bare part the artist puts trousers on by itself.
    // What the crop does not show leaves the words: the artist would step back to show the shoes.
    const auto = face ? { legs: 'full body', upper: 'upper body' }[shot] || (shot ? '' : 'portrait') : 'full body', crop = frame || auto;
    const told = wornText({ ...outfit, partial: false }, face ? pieces : farPieces(pieces));
    const clothes = (face || !frame ? told : frameClothes(told, frame)) + (face ? wear : simple ? (pieces.length ? ', ' : '') + 'plain white t-shirt, plain knee-length shorts' : dress ? (pieces.length ? ', ' : '') + dress : '');
    const dressed = (!face || tall && !shot) && crop !== 'portrait';
    return (dressed ? showcase(subject, crop) + (nails && frame ? 'hands visible, ' : '') : 'solo, ' + (subject && subject !== 'other' ? '1' + subject + ', ' : '')
        + (frame ? FRAME_WORDS[frame] + (nails && !feet && frame !== 'portrait' ? 'hands visible, ' : '') : near ? near + (nails && !feet && shot !== 'hands' ? 'hands visible, ' : '') : 'portrait, close-up, ')) + (behind ? 'from behind, facing away, back view, ' : dressed ? '' : 'looking at viewer, ') + (dressed ? straight(backdrop) : '') + (backdropLine(backdrop) || 'simple background') + ' | '
        // A portrait with a manicure on the fingers keeps the words of the hands: the nails are on them. Toes bring no hands.
        + [subject || 'other', seen(crop, pieces.some(piece => piece.slot === 'nails' && cosmeticOf(piece) !== 'toes')), clothes].filter(Boolean).join(', ');
}
