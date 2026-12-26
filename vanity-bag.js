// The common cosmetics bag of the dressing table: every separate thing of every look, once, for all heroes.
// Most of it is read from the looks themselves, so nothing has to be put there by hand; closet.bag keeps the things that lie in no look.
// Also the miniatures of these things: what is drawn and in which skin. Pure rules: no DOM, no network.
import { closetId, normalizePiece, ownedClosetPath } from './wardrobe-closet.js';
import { cosmeticOf, isOwnSlot, paintHead, paintKey, placesOf } from './wardrobe-paint.js';

const list = value => Array.isArray(value) ? value : [];
const plain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** A hairstyle and a manicure are one whole each: only make-up and own categories are made of separate things. */
export const hasBag = slot => slot === 'makeup' || isOwnSlot(slot);
export const thingKey = piece => piece.slot + '|' + paintKey(piece.text);

/** A thing of its own: no note of a look, nothing about the back. */
export function normalizeThing(raw) {
    const piece = normalizePiece(raw);
    if (!piece || !hasBag(piece.slot)) return null;
    const { how, back, ...rest } = piece;
    return { ...rest, createdAt: Number(raw.createdAt) || 0 };
}

/** The new words may be those of another thing: one look does not wear the same twice. Two notes make two different things. Returns true if something went away. */
export function oneOfEach(look, key) {
    const twins = look.pieces.filter(piece => thingKey(piece) === key);
    if (twins.length < 2) return false;
    const first = twins.find(piece => piece.how) || twins[0], before = look.pieces.length;
    look.pieces = look.pieces.filter(piece => thingKey(piece) !== key || piece === first || piece.how && piece.how !== first.how);
    return look.pieces.length < before;
}

/**
 * Everything of one shelf, the newest first: [{ key, piece, looks, own }].
 * `looks`: where it lies now, `own`: it is kept by itself. `off`: only what the player took out of the bag while looks still have it.
 */
export function bagThings(closet, slot, off = false) {
    const found = new Map(), hidden = new Set(list(closet.bagOff));
    const add = (piece, at, order, look) => {
        if (piece?.slot !== slot || !piece.text) return;
        const key = thingKey(piece), known = found.get(key);
        if (!known) { const { how, back, look: from, now, ...rest } = piece; found.set(key, { key, piece: rest, at, order, looks: look ? [look] : [], own: !look }); return; }
        if (look) { if (!known.looks.includes(look)) known.looks.push(look); } else known.own = true;
        // It keeps its first place: picked for a new look, a thing would jump away from under the finger.
        if (at < known.at) Object.assign(known, { at, order });
    };
    list(closet.bag).forEach((piece, order) => add(piece, piece.createdAt || 0, order, null));
    for (const look of list(closet.looks)) look.pieces.forEach((piece, order) => add(piece, look.createdAt || 0, order, look));
    return [...found.values()].filter(thing => hidden.has(thing.key) === off).sort((a, b) => b.at - a.at || a.order - b.order);
}
export const findThing = (closet, key) => { const slot = String(key).split('|')[0]; return [...bagThings(closet, slot), ...bagThings(closet, slot, true)].find(thing => thing.key === key) || null; };
const show = (closet, key) => { closet.bagOff = list(closet.bagOff).filter(other => other !== key); };

/** Puts one thing in by itself. Returns { key, fresh }: `fresh` is false when it has been there all the time. */
export function putThing(closet, raw, now = Date.now()) {
    const thing = normalizeThing({ ...raw, id: closetId('t'), createdAt: now });
    if (!thing) return null;
    const key = thingKey(thing), known = findThing(closet, key), hidden = list(closet.bagOff).includes(key);
    if (hidden) show(closet, key);
    if (!known) (closet.bag ??= []).push(thing);
    return { key, fresh: !known || hidden };
}
/** These pieces have just left a look: what lies nowhere else stays in the bag. Returns the keys of what was kept. */
export function keepThings(closet, pieces, now = Date.now()) {
    const kept = [];
    for (const piece of pieces) if (hasBag(piece.slot) && !findThing(closet, thingKey(piece))) { const { key } = putThing(closet, piece, now) || {}; if (key) kept.push(key); }
    return kept;
}
/** Out of the bag. The looks that have it do not change. Returns what brings it back. */
export function dropThing(closet, key) {
    const bag = list(closet.bag), at = bag.findIndex(piece => thingKey(piece) === key), gone = bag[at], thing = findThing(closet, key);
    if (!thing) return null;
    closet.bag = bag.filter(piece => thingKey(piece) !== key);
    if (thing.looks.length) closet.bagOff = [...new Set([...list(closet.bagOff), key])];
    return () => { show(closet, key); if (gone && !closet.bag.some(piece => thingKey(piece) === key)) closet.bag.splice(at, 0, gone); };
}
/** Another name or other words: the thing is one, so it changes in every look that has it. Returns its new key. */
export function changeThing(closet, key, { label, text, brief, same = false }) {
    let next = key; const off = list(closet.bagOff).includes(key);
    for (const piece of [...list(closet.bag), ...list(closet.looks).flatMap(look => look.pieces)]) {
        if (thingKey(piece) !== key) continue;
        if (label) piece.label = label;
        // The short words were about the former shade. `same`: it is only a translation.
        if (text && text !== piece.text) { piece.text = text; if (!same) delete piece.brief; }
        if (typeof brief === 'string') piece.brief = brief;
        next = thingKey(piece);
    }
    if (next === key) return next;
    for (const look of list(closet.looks)) oneOfEach(look, next);
    // What was visible stays visible.
    if (off) closet.bagOff = [...new Set(closet.bagOff.map(other => other === key ? next : other))]; else show(closet, next);
    return next;
}

/** Shelves of the bag, as in a game: a word to press for each kind of things that is really there. */
export const THING_KINDS = Object.freeze([['lips', 'Губы'], ['shadow', 'Тени'], ['liner', 'Подводка'], ['lashes', 'Ресницы'], ['brows', 'Брови'], ['cheeks', 'Румяна и тон'], ['gems', 'Стразы и блёстки'], ['paint', 'Рисунки']]);
export const thingKind = piece => { const kind = cosmeticOf(piece); return kind === 'gloss' ? 'lips' : kind; };

// Miniatures ---------------------------------------------------------------------

/** One tone for all miniatures: [id, name, words for the artist, [warm, neutral, cool] for the swatch]. */
export const TONES = Object.freeze([
    ['porcelain', 'Очень светлая', 'very fair porcelain skin', ['#fbe6d2', '#f8e4da', '#f5e0e1']],
    ['light', 'Светлая', 'fair light skin', ['#f1cfae', '#ecc9b2', '#e7c3ba']],
    ['medium', 'Средняя', 'medium beige skin', ['#d9a878', '#d2a180', '#ca9985']],
    ['tan', 'Загорелая', 'tan bronze skin', ['#b98252', '#b07a59', '#a67262']],
    ['dark', 'Тёмная', 'dark brown skin', ['#80532f', '#794e37', '#70493e']],
    ['deep', 'Очень тёмная', 'very dark deep brown skin', ['#4d2f1c', '#472c21', '#412929']],
]);
export const UNDERTONES = Object.freeze([['warm', 'Тёплый', ' with a warm golden undertone'], ['neutral', 'Нейтральный', ''], ['cool', 'Холодный', ' with a cool rosy undertone']]);

/** closet.mini: how miniatures are drawn. `style`: 'now' is whatever is chosen at the moment, `model`: '' is the one of the style. */
export function normalizeMini(raw) {
    const from = plain(raw) ? raw : {};
    return {
        tone: TONES.some(([id]) => id === from.tone) ? from.tone : 'light',
        under: UNDERTONES.some(([id]) => id === from.under) ? from.under : 'neutral',
        style: typeof from.style === 'string' && from.style ? from.style : 'now',
        model: typeof from.model === 'string' ? from.model : '',
    };
}
/** { key: { file, tone } }: a picture that is not ours never gets here. `tone` is '' when the words have changed since then. */
export const normalizeMinis = raw => Object.fromEntries(Object.entries(plain(raw) ? raw : {}).filter(([, mini]) => ownedClosetPath(mini?.file)).map(([key, mini]) => [key, { file: String(mini.file), tone: String(mini.tone || '') }]));
export const toneMark = mini => mini.tone + '-' + mini.under;
export const toneName = mini => TONES.find(([id]) => id === mini.tone)[1].toLowerCase() + (mini.under === 'neutral' ? '' : ', ' + { warm: 'тёплый подтон', cool: 'холодный подтон' }[mini.under]);
export const toneWords = mini => TONES.find(([id]) => id === mini.tone)[2] + UNDERTONES.find(([id]) => id === mini.under)[2];
/** The words of the player about the skin of this chat, for the artist: "grey" alone is not yet a skin. */
export const skinWords = text => { const words = String(text ?? '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.;]+|[\s,.;]+$/g, ''); return !words || /\b(?:skin(?:ned)?|fur|scales|complexion)\b/i.test(words) ? words : words + ' skin'; };

const SPOTS = [
    ['eye', /\b(?:eyes?|eyelids?|irises|iris|pupils?|lash ?lines?|lashes|waterlines?|inner corners?|outer corners?|contact lens(?:es)?|tears?)\b/i], ['nose', /\b(?:nose|nostrils?|septum)\b/i], ['lips', /\b(?:lips?|mouth|cupid's bow)\b/i],
    ['brow', /\b(?:eye)?brows?\b/i], ['forehead', /\b(?:forehead|temples?|hairline)\b/i], ['chin', /\b(?:chin|jaw|jawline)\b/i], ['cheek', /\b(?:cheeks?|cheekbones?)\b/i], ['ear', /\b(?:ears?|earlobes?)\b/i], ['neck', /\b(?:neck|throat)\b/i],
];
const BODY = { hands: 'hand', arms: 'arm', legs: 'legs', feet: 'feet', back: 'back', front: 'chest' };
/** The one place a miniature shows. 'thing': it is not on a person at all, for example wings without a word about the back. */
export function miniSpot(piece) {
    const kind = cosmeticOf(piece), text = String(piece?.text || ''), details = text.slice(paintHead(text).length);
    const usual = { lips: 'lips', gloss: 'lips', shadow: 'eye', liner: 'eye', lashes: 'eye', brows: 'brow' }[kind];
    // "Lip liner" is called a liner and drawn on the lips.
    if (usual) return usual === 'eye' && /\blip ?liner\b/i.test(text) ? 'lips' : usual;
    if (kind === 'cheeks' && /\bcheek/i.test(details)) return 'cheek';
    const where = isOwnSlot(piece?.slot) ? placesOf(text) : ['head'];
    if (!where.length) return 'thing';
    if (where[0] !== 'head') return where[0] === 'front' && /\b(?:belly|stomach|navel|abdomen|waist|hips?)\b/i.test(text) ? 'belly' : BODY[where[0]];
    return SPOTS.find(([, test]) => test.test(details))?.[0] || SPOTS.find(([, test]) => test.test(text))?.[0] || (isOwnSlot(piece?.slot) ? 'thing' : 'cheek');
}
/** The eye is open and calm: a closed lid shows neither the liner nor the lashes as they are worn. */
const SHOTS = {
    eye: ['eye focus, extreme close-up of one open eye seen from the front, eyelid, lashes and eyebrow', 'calm neutral gaze'],
    lips: ['mouth focus, extreme close-up of relaxed closed lips seen from the front'],
    cheek: ['extreme close-up of one cheek and cheekbone, three-quarter view'],
    nose: ['extreme close-up of the nose seen from the front'], brow: ['extreme close-up of one eyebrow above an open eye'], forehead: ['extreme close-up of the forehead'],
    chin: ['extreme close-up of the chin and the jawline'], ear: ['extreme close-up of one ear seen from the side'], neck: ['close-up of the neck and throat'],
    hand: ['hand focus, close-up of one relaxed hand and wrist'], arm: ['close-up of one arm from the shoulder to the wrist', 'plain white sleeveless top'], legs: ['close-up of the legs', 'plain knee-length shorts'],
    feet: ['close-up of the bare feet and ankles'], back: ['close-up of the upper back, from behind', 'plain white open-back top'], chest: ['close-up of the collarbones and shoulders', 'plain white sleeveless top'], belly: ['close-up of the waist', 'plain white crop top, plain trousers'],
};
const HIDES = { eye: 'full face, whole head, mouth, closed eyes', lips: 'full face, whole head, eyes, open mouth', cheek: 'full face, whole head', nose: 'full face, whole head', brow: 'full face, whole head, mouth', forehead: 'full face, whole head, mouth', chin: 'full face, whole head, eyes' };
/** `skin`: words for the artist. `piece` is in English already. Only the needed place: a whole face would make every miniature the same picture. */
export function miniPrompt(piece, skin) {
    const spot = miniSpot(piece), words = piece.text, light = 'soft even daylight, plain light background';
    if (spot === 'thing') return { spot, prompt: 'no humans, still life, close-up of one object in the centre, ' + words + ', ' + light, negative: 'person, face, text' };
    const [shot, more = ''] = SHOTS[spot], iris = spot === 'eye' && !/\b(?:iris(?:es)?|pupils?|lens(?:es)?|eyes? (?:colou?r)|[a-z]+ eyes)\b/i.test(words) ? 'natural grey eye' : '';
    return { spot, prompt: 'solo, ' + shot + ', macro beauty shot, cropped tightly, nothing else in the frame, ' + light + ' | ' + ['girl', skin, iris, more, words].filter(Boolean).join(', '), negative: HIDES[spot] || 'face, head' };
}
/** Skin of one chat: { skin, files: { key: { file, skin } } } in the data of that chat. Its pictures are seen nowhere else. */
export const CHAT_MINIS = 'sp_imagen_minis';
export const chatMinis = vars => { const kept = vars?.[CHAT_MINIS]; return { skin: typeof kept?.skin === 'string' ? kept.skin : '', files: normalizeChat(kept?.files) }; };
const normalizeChat = raw => Object.fromEntries(Object.entries(plain(raw) ? raw : {}).filter(([, mini]) => ownedClosetPath(mini?.file)).map(([key, mini]) => [key, { file: String(mini.file), skin: String(mini.skin || '') }]));
/** What stands for a thing now: { file, stale } or null. In a chat with a skin of its own its pictures come first. */
export function miniOf(closet, vars, piece) {
    // Asked for every tile, so only this one picture is looked at, not all of the chat.
    const key = thingKey(piece), kept = vars?.[CHAT_MINIS], skin = typeof kept?.skin === 'string' ? kept.skin.trim() : '';
    if (skin) { const own = plain(kept.files) && Object.hasOwn(kept.files, key) ? kept.files[key] : null; if (ownedClosetPath(own?.file)) return { file: String(own.file), stale: String(own.skin || '') !== skin, chat: true }; }
    const mini = plain(closet.minis) ? closet.minis[key] : null;
    return mini ? { file: mini.file, stale: Boolean(skin) || mini.tone !== toneMark(normalizeMini(closet.mini)), chat: false } : null;
}
/** What is to be drawn: `missing` have no picture for this skin at all, `stale` have one for another skin or for former words. */
export function minisLeft(closet, vars, things) {
    const own = Boolean(chatMinis(vars).skin.trim()), missing = [], stale = [];
    for (const thing of things) { const mini = miniOf(closet, vars, thing.piece); if (!mini || own && !mini.chat) missing.push(thing); else if (mini.stale) stale.push(thing); }
    return { missing, stale };
}
/** The words of a thing have changed: its picture goes on standing there and asks to be drawn anew. Not when the former thing still exists.
 * `same`: only translated, the picture is as good as before. Returns whether the data of the chat has changed. */
export function moveMini(closet, vars, from, to, same = false) {
    if (from === to || findThing(closet, from)) return false;
    const minis = closet.minis, files = vars?.[CHAT_MINIS]?.files;
    if (minis?.[from] && !minis[to]) { minis[to] = same ? minis[from] : { ...minis[from], tone: '' }; delete minis[from]; }
    if (!files?.[from] || files[to]) return false;
    files[to] = same ? files[from] : { ...files[from], skin: '' }; delete files[from];
    return true;
}
/** Pictures of things that lie nowhere any more: taken out of the list, their files are returned. */
export function lostMinis(closet) {
    const alive = new Set([...new Set([...list(closet.bag), ...list(closet.looks).flatMap(look => look.pieces)].filter(piece => hasBag(piece?.slot)).map(thingKey))]), files = [];
    for (const [key, mini] of Object.entries(plain(closet.minis) ? closet.minis : {})) if (!alive.has(key)) { files.push(mini.file); delete closet.minis[key]; }
    return files;
}
