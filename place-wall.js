// The picture of the place on the wallpaper of SillyTavern. The background the player has chosen in SillyTavern is never
// touched: the picture lies in a layer of its own over it, and with the switch off, or without a place, the layer is gone.
// The rules come first and know no DOM; the window is in places.js.
import { placePictures } from './place-artist.js';

/** The pictures of a place that are higher than wide: a phone takes them first. */
export const tallPictures = place => placePictures(place).filter(src => Array.isArray(place?.talls) && place.talls.includes(src));

/** Puts a new picture beside the others without showing it in the card: `place.photo` stays the sample of the artist. */
export function addPicture(place, src) {
    const all = placePictures(place);
    if (!all.includes(src)) all.push(src);
    if (!place.photo) place.photo = src;
    if (all.length > 1) place.photos = all; else delete place.photos;
}
/** Remembers the shape of a picture. What is no longer among the pictures is forgotten on the way. */
export function noteShape(place, src, { width = 0, height = 0 } = {}) {
    const tall = tallPictures(place).filter(item => item !== src);
    if (height > width) tall.push(src);
    if (tall.length) place.talls = tall; else delete place.talls;
}
/** The picture for this screen: the chosen one when its shape fits, else the last one that does, else the chosen one. */
export function wallPicture(place, tall) {
    if (!place?.photo) return '';
    const high = tallPictures(place), fits = src => high.includes(src) === tall;
    return fits(place.photo) ? place.photo : placePictures(place).filter(fits).at(-1) || place.photo;
}
/** Which part of a wide picture a narrow screen shows, from the left edge (0) to the right one (100). A high one (`src`) stands in the middle: the choice was not about it. */
export const wallPart = (place, src = '') => Number.isFinite(place?.part) && !tallPictures(place).includes(src) ? Math.min(100, Math.max(0, place.part)) : 50;

/** A colour that nothing shows through, as CSS writes it: «rgb(23 23 23)», «rgba(23, 23, 23, 1)», «#171717». */
export function isSolid(color) {
    const text = String(color || '').trim();
    if (!text || text === 'transparent') return false;
    if (text.startsWith('#')) return text.length < 9 && text.length !== 5 || parseInt(text.length === 5 ? text[4].repeat(2) : text.slice(7), 16) >= 247;
    const parts = text.match(/[\d.]+%?/g) || [], alpha = parts[3];
    return !alpha || (alpha.endsWith('%') ? parseFloat(alpha) / 100 : Number(alpha)) >= .97;
}

/** Higher than wide, like a phone in the hand. */
const isTall = view => view.innerHeight > view.innerWidth * 1.15;

/**
 * The layer itself. `onTurn()`: the screen has become another shape.
 * `tall()`: does this screen want a high picture? `show({ src, part } | null)`, `shown()`: what lies there now.
 */
export function createWall({ document, onTurn = () => {} }) {
    const view = document.defaultView, touch = () => view.matchMedia?.('(pointer:coarse)').matches;
    let width = view.innerWidth, height = view.innerHeight, tall = isTall(view), box = null, wanted = '', layer = null, lies = '', part = 50;
    const calm = () => view.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
    // The keyboard of a phone makes the page lower, not narrower: the picture must neither jump nor change for it.
    const hold = () => { if (box) box.style.height = touch() ? height + 'px' : ''; };
    view.addEventListener('resize', () => {
        if (view.innerWidth === width && touch() && view.innerHeight <= height) return;
        // Higher again: a phone turned with its keyboard open shows its real height only now.
        width = view.innerWidth; height = view.innerHeight; hold();
        if (isTall(view) !== tall) { tall = !tall; onTurn(); }
    });
    const leave = node => {
        if (!node) return;
        const gone = () => { node.remove(); if (box && !box.childElementCount) { box.remove(); box = null; } };
        node.classList.remove('is-in');
        if (calm()) gone(); else setTimeout(gone, 700);
    };
    const aim = node => { node.style.objectPosition = part + '% 50%'; };
    async function show(next) {
        const src = next?.src || '', host = document.getElementById('bg1');
        part = next?.part ?? 50;
        // Still on its way: it takes the new part itself when it comes.
        if (src === wanted) { if (layer && lies === src) aim(layer); return; }
        wanted = src;
        const old = layer;
        if (!src || !host) { layer = null; leave(old); return; }
        const image = document.createElement('img');
        image.alt = ''; image.className = 'spi-place-wall-picture'; image.draggable = false; image.decoding = 'async'; image.src = src;
        // The former picture stays until the new one can be drawn whole: no empty flash between two rooms.
        try { await image.decode(); }
        catch (error) {
            if (wanted !== src) return;
            // The file is gone or the net is down: the player's own background, and the next event tries again.
            console.warn('[SP Imagen] place wallpaper:', error); wanted = ''; layer = null; leave(old);
            return;
        }
        if (wanted !== src) return;
        if (!box?.isConnected) { box = document.createElement('div'); box.className = 'spi-place-wall'; box.setAttribute('aria-hidden', 'true'); host.append(box); hold(); }
        aim(image); box.append(image); layer = image; lies = src;
        if (calm()) { image.classList.add('is-in'); old?.remove(); return; }
        void image.offsetWidth; image.classList.add('is-in');
        // The old one lies under the new one until it is covered, otherwise the background would shine through between them.
        if (old) setTimeout(() => old.remove(), 700);
    }
    /** The theme paints the chat with a solid colour, and the chat is as wide as the screen: no background can be seen. */
    const covered = () => { const chat = document.getElementById('chat'); return Boolean(chat) && chat.offsetWidth > view.innerWidth * .9 && isSolid(view.getComputedStyle(chat).backgroundColor); };
    return { show, covered, tall: () => tall, shown: () => layer?.isConnected ? wanted : '' };
}
