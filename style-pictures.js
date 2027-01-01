// Pictures of the styles: the player puts a picture on a style to know it at sight. Nothing is drawn here and nothing goes to the artist.
import { favoritesFirst } from './image-style-selection.js';

export const STYLES_FOLDER = 'sp-imagen-styles';
const OWNED = /^user[/]images[/]sp-imagen-styles[/]look_[a-z0-9]{6,40}[.](?:png|webp|jpe?g)$/i;

/** Only files this extension has made: a path from somebody else's settings must not lead anywhere. */
export function ownedStylePicture(source) {
    const path = typeof source === 'string' ? source.trim().replace(/^[/]+/, '') : '';
    return OWNED.test(path) ? path : '';
}
export const stylePicture = style => ownedStylePicture(style?.picture);

/** The files that no style of `after` shows any more. A copy of a style shares the file with the original. */
export function freedStylePictures(before, after) {
    const kept = new Set(after.map(stylePicture));
    return [...new Set(before.map(stylePicture))].filter(path => path && !kept.has(path));
}
/** Puts a picture on the style or, with an empty path, takes it off. Returns the files nobody needs now, or null when the style is gone. */
export function setStylePicture(styles, id, path) {
    const style = styles.find(item => item.id === id), before = styles.map(item => ({ picture: item.picture }));
    if (!style) return null;
    const picture = ownedStylePicture(path);
    if (path && !picture) throw Error('Таверна вернула неизвестный путь к файлу.');
    if (picture) style.picture = picture; else delete style.picture;
    return freedStylePictures(before, styles);
}
/** The pictures drawn in this very style come first; the order is otherwise the same. */
export function picturesForStyle(pictures, id) {
    const mine = item => Boolean(id) && item.style === id, own = pictures.filter(mine);
    return { list: [...own, ...pictures.filter(item => !mine(item))], own: own.length };
}
/** What the big view shows: all styles with a picture, opened at this one. A copy with the same file must not show its name instead. */
export function bigStylePictures(styles, id) {
    const own = stylePicture(styles.find(style => style.id === id)), list = own ? favoritesFirst(styles).filter(style => style.id === id || stylePicture(style) && stylePicture(style) !== own) : [];
    return { list: list.map(style => ({ src: '/' + stylePicture(style), label: style.name })), start: Math.max(0, list.findIndex(style => style.id === id)) };
}
/** What stands in place of a picture that has not been put yet. */
export const styleLetter = name => [...String(name || '').replace(/[^\p{L}\p{N}]+/gu, '')][0]?.toLocaleUpperCase() || '✦';

/** The little picture of a style in a list. Its name stands beside it, so it says nothing to a screen reader. */
export function styleFace(doc, style, letter = styleLetter(style.name)) {
    const node = doc.createElement('span');
    node.className = 'spi-style-face'; node.setAttribute('aria-hidden', 'true');
    paintStyleFace(node, style, letter);
    return node;
}
export function paintStyleFace(node, style, letter = styleLetter(style.name)) {
    const path = stylePicture(style), now = path || 'letter:' + letter;
    if (node.dataset.shows === now) return;
    node.dataset.shows = now; node.toggleAttribute('data-empty', !path);
    delete node.dataset.lost;
    if (!path) { node.textContent = letter; return; }
    const image = node.ownerDocument.createElement('img');
    image.alt = ''; image.loading = 'lazy'; image.decoding = 'async'; image.draggable = false;
    image.addEventListener('error', () => { if (node.dataset.shows !== now) return; node.textContent = letter; node.toggleAttribute('data-empty', true); node.dataset.lost = ''; node.dispatchEvent(new Event('spi-face-lost')); }, { once: true });
    image.src = '/' + path;
    node.replaceChildren(image);
}

const GLYPHS = {
    zoom: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5M8 10.500h5M10.500 8v5"/>',
    tiles: '<rect x="4" y="4" width="6.500" height="7" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="7" rx="1.500"/><rect x="4" y="14" width="6.500" height="6" rx="1.500"/><rect x="13.500" y="14" width="6.500" height="6" rx="1.500"/>',
    list: '<rect x="4" y="4.500" width="4.500" height="5" rx="1.200"/><rect x="4" y="14.500" width="4.500" height="5" rx="1.200"/><path d="M12 7h8M12 17h8"/>',
};
function glyph(doc, name) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: '19', height: '19', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
    svg.innerHTML = GLYPHS[name];
    return svg;
}
/** The mark on a picture that opens on the whole screen. */
function loupe(doc) {
    const node = doc.createElement('span');
    node.className = 'spi-style-loupe'; node.setAttribute('aria-hidden', 'true'); node.append(glyph(doc, 'zoom'));
    return node;
}
/** Lies over the face in a list: the face opens the picture, the rest of the row chooses the style. */
export function styleZoomButton(doc, style, open) {
    const node = doc.createElement('button'), place = doc.createElement('span');
    node.type = 'button'; node.className = 'spi-style-zoom'; node.title = 'Открыть картинку крупно';
    node.setAttribute('aria-label', 'Открыть картинку стиля «' + style.name + '» крупно');
    place.append(loupe(doc)); node.append(place);
    node.addEventListener('click', event => { event.stopPropagation(); open(node); });
    return node;
}
const PAGE = 24;
// What is being saved right now, and what went wrong, by style. The same style may be open in the window and in the panel, or be opened again meanwhile.
const saving = new Set(), wrong = new Map(), boxes = new Set();
const onScreen = node => node.isConnected && node.getClientRects().length > 0;
function repaintBoxes() { for (const item of [...boxes]) if (item.box.isConnected) item.paint(); else boxes.delete(item); }
/** The words of a browser about a failed request say nothing to a player. */
function whyNot(error) {
    if (error instanceof SyntaxError) return 'Таверна не приняла файл.';
    return error instanceof TypeError ? 'Таверна не отвечает. Проверь, что она запущена, и попробуй ещё раз.' : String(error?.message || error);
}

/**
 * The box with the picture of one style: choose a file, take one from the chat, take it off, drop or paste it.
 * zones: the nodes that take a dropped or pasted picture; place(box): puts the box where it belongs.
 * styles(): the live list; current(): the style of this box; change(id, path): saves it and returns false when the style is gone;
 * prepare(blob): a data URL; store(dataUrl): a path; drop(paths); chat(): pictures of the open chat; zoom(node, list, start), without it the frame chooses a file;
 * crop([file]): the picture cut by the player, or null when it is not wanted after all;
 * failed(text): what went wrong when the box is not on the screen any more; sized(): the box has become taller or lower; brief: few words, for the panel of the floating button.
 */
export function mountStylePictureBox(doc, { zones, place }, { styles, current, change, prepare, store, drop, chat, crop = async files => [...files], zoom, failed = () => {}, sized = () => {}, brief = false, ask = text => confirm(text) }) {
    const make = (tag, className = '', text = '', parent = null) => { const node = doc.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; parent?.append(node); return node; };
    const press = (text, parent, action, className = '') => { const node = make('button', 'menu_button ' + className, text, parent); node.type = 'button'; node.addEventListener('click', action); return node; };
    const box = make('section', 'spi-style-picture' + (brief ? ' is-brief' : '')); box.setAttribute('aria-label', 'Картинка стиля');
    place(box);
    const picker = make('input', '', '', box); picker.type = 'file'; picker.accept = 'image/*'; picker.hidden = true;
    const face = press('', box, () => { const style = current(); if (!style) return; if (zoom && stylePicture(style) && frame.dataset.lost === undefined) enlarge(style); else picker.click(); }, 'spi-style-picture-frame');
    const frame = styleFace(doc, { name: '' }); face.append(frame);
    if (brief && zoom) face.append(loupe(doc));
    frame.addEventListener('spi-face-lost', () => paint());
    const copy = make('div', 'spi-style-picture-copy', '', box);
    make('strong', '', brief ? 'Картинка' : 'Картинка стиля', copy);
    const note = make('p', 'spi-status', '', copy); note.setAttribute('role', 'status');
    const actions = make('div', 'spi-style-picture-actions', '', box);
    const choose = press('Выбрать файл', actions, () => picker.click());
    const fromChat = press('Из чата', actions, () => { shelf.hidden = !shelf.hidden; paintShelf(); sized(); }); fromChat.setAttribute('aria-expanded', 'false'); fromChat.title = 'Взять картинку, нарисованную в открытом чате';
    const remove = press(brief ? '×' : 'Убрать', actions, () => {
        const style = current();
        if (style && ask('Убрать картинку у стиля «' + style.name + '»? Сам стиль останется.')) { wrong.delete(style.id); change(style.id, ''); repaintBoxes(); choose.focus({ preventScroll: true }); }
    });
    if (brief) { remove.classList.add('is-cross'); remove.title = 'Убрать картинку'; remove.setAttribute('aria-label', remove.title); }
    const shelf = make('div', 'spi-style-picture-shelf', '', box); shelf.hidden = true;

    function enlarge(style) {
        const { list, start } = bigStylePictures(styles(), style.id);
        zoom(face, list, start);
    }
    /** `take` gives the picture itself; the file is made small and kept apart, so the original may be deleted. */
    async function put(take) {
        const style = current();
        if (!style || saving.has(style.id)) return;
        const id = style.id, held = box.contains(doc.activeElement);
        saving.add(id); wrong.delete(id); shelf.hidden = true; repaintBoxes();
        let path = '';
        try {
            const picture = await take();
            if (!picture) return; // the cutting window was closed
            path = await store(await prepare(picture));
            // The style may have been deleted while its picture was being saved.
            if (change(id, path) === false) void drop([path]);
        } catch (error) {
            if (path) void drop([path]);
            const text = 'Картинка не сохранилась. ' + whyNot(error);
            // Said in the box of this style, wherever it is seen now, or else by a toast.
            if ([...boxes].some(item => onScreen(item.box) && item.current()?.id === id)) wrong.set(id, text); else failed('«' + style.name + '»: ' + text);
        } finally {
            saving.delete(id); repaintBoxes();
            // The pressed button was off meanwhile, and the keys would go to the chat below.
            if (held && box.isConnected && doc.activeElement === doc.body) choose.focus({ preventScroll: true });
        }
    }
    const trimmed = async file => (await crop([file]))?.[0] || null;
    picker.addEventListener('change', () => { const file = picker.files?.[0]; picker.value = ''; if (file) void put(() => trimmed(file)); });

    const files = event => [...(event.dataTransfer?.types || [])].includes('Files');
    const image = list => [...(list || [])].find(file => file.type.startsWith('image/'));
    // Past the box the browser would open the file instead of the page, so the whole window takes it.
    // The Tavern takes files dropped on the page for characters: over this window it must not hear about them, or its curtain would stay.
    for (const zone of zones) {
        zone.addEventListener('dragover', event => { if (files(event)) { event.preventDefault(); event.stopPropagation(); box.dataset.over = ''; } });
        zone.addEventListener('dragleave', event => { if (!zone.contains(event.relatedTarget)) delete box.dataset.over; });
        zone.addEventListener('drop', event => {
            delete box.dataset.over;
            if (!files(event)) return;
            event.preventDefault(); event.stopPropagation();
            const file = image(event.dataTransfer.files);
            if (file) void put(() => trimmed(file)); else if (current()) { wrong.set(current().id, 'Это не картинка. Подойдут JPG, PNG и WebP.'); paint(); }
        });
        // A piece copied from Word or a table brings its own picture along: in a field the words matter.
        const words = event => event.target.matches?.('input,textarea') && event.clipboardData.getData('text/plain');
        zone.addEventListener('paste', event => { const file = image(event.clipboardData?.files); if (file && current() && !words(event)) { event.preventDefault(); void put(() => trimmed(file)); } });
    }

    let shown = PAGE, shelfOf = '', looks = '';
    function paintShelf(more = false) {
        fromChat.setAttribute('aria-expanded', String(!shelf.hidden));
        if (shelf.hidden) { shelf.replaceChildren(); shelfOf = ''; return; }
        const style = current();
        if (!more && shelfOf === style.id) return;
        if (!more) shown = PAGE;
        shelfOf = style.id;
        const { list, own } = picturesForStyle(chat(), style.id), strip = make('div', 'spi-style-picture-strip'), at = shelf.querySelector('.spi-style-picture-strip')?.scrollLeft || 0;
        shelf.replaceChildren();
        make('p', 'spi-status', !list.length ? 'В этом чате пока нет картинок SP Imagen.' : own ? 'Сначала нарисованные этим стилем. Нажми на картинку, чтобы поставить её.' : 'Нажми на картинку, чтобы поставить её стилю.', shelf);
        if (!list.length) return;
        shelf.append(strip);
        for (const [index, item] of list.slice(0, shown).entries()) {
            const pick = press('', strip, () => { choose.focus({ preventScroll: true }); void put(async () => {
                const response = await fetch(item.src, { credentials: 'same-origin' }).catch(() => null);
                if (!response?.ok) throw Error('Файл этой картинки не открылся.');
                return await response.blob();
            }); }, 'spi-style-picture-pick');
            pick.setAttribute('aria-label', 'Поставить картинку ' + (index + 1) + (index < own ? ', нарисована этим стилем' : ''));
            pick.toggleAttribute('data-own', index < own);
            const thumb = make('img', '', '', pick); thumb.alt = ''; thumb.loading = 'lazy'; thumb.decoding = 'async';
            thumb.addEventListener('error', () => pick.remove(), { once: true });
            thumb.src = item.src;
        }
        if (list.length > shown) press('Ещё ' + Math.min(PAGE, list.length - shown), strip, () => { const first = shown; shown += PAGE; paintShelf(true); shelf.querySelectorAll('.spi-style-picture-pick')[first]?.focus({ preventScroll: true }); }, 'spi-style-picture-more');
        strip.scrollLeft = at;
    }

    function paint() {
        const style = current(), busy = Boolean(style) && saving.has(style.id), has = Boolean(stylePicture(style));
        box.hidden = !style;
        if (!style) { shelf.hidden = true; paintShelf(); return; }
        paintStyleFace(frame, style);
        const lost = frame.dataset.lost !== undefined;
        face.title = !has || lost ? 'Выбрать картинку' : zoom ? 'Открыть картинку крупно' : 'Заменить картинку'; face.setAttribute('aria-label', face.title);
        choose.textContent = has ? 'Заменить' : brief ? 'Выбрать' : 'Выбрать файл';
        remove.hidden = !has;
        for (const node of [face, choose, fromChat, remove]) node.disabled = busy;
        box.toggleAttribute('data-busy', busy);
        const text = busy ? 'Сохраняю картинку…' : wrong.get(style.id) || (lost ? 'Файл картинки пропал с диска. Выбери её заново.' : brief ? '' : has ? 'По ней стиль узнаётся в списке и в кнопке\u00a0✦. На рисование она не влияет.' : 'Поставь пример, чтобы узнавать стиль с первого взгляда. На рисование он не влияет.');
        if (note.textContent !== text) note.textContent = text;
        note.toggleAttribute('data-wrong', !busy && (lost || wrong.has(style.id)));
        if (!shelf.hidden) paintShelf();
        const now = [has, text, shelf.hidden].join('|');
        if (looks !== now) { looks = now; sized(); }
    }
    boxes.add({ box, paint, current });
    return { paint, box };
}

/**
 * The pictures in the window «Стили»: faces in the list, the switch between a list and tiles, and the box in the editor.
 * parts: { layout, rows, controls, before } where `before` is the node of the editor the box stands in front of.
 * tiles(on?): reads or keeps the view; the rest goes to the box above.
 */
export function mountStylePictures({ layout, rows, controls, before }, { tiles, ...work }) {
    const doc = layout.ownerDocument;
    const view = doc.createElement('button'); view.type = 'button'; view.className = 'menu_button spi-style-icon spi-style-view'; controls.append(view);
    view.addEventListener('click', () => { tiles(!tiles()); paintView(); rows.querySelector('.spi-selected')?.scrollIntoView({ block: 'nearest' }); });
    function paintView() {
        const on = tiles();
        rows.dataset.view = on ? 'tiles' : 'list';
        view.replaceChildren(glyph(doc, on ? 'list' : 'tiles'));
        view.title = on ? 'Показать списком' : 'Показать крупными картинками'; view.setAttribute('aria-label', view.title);
    }
    paintView();
    const picture = mountStylePictureBox(doc, { zones: [layout], place: box => before.before(box) }, work);

    /** Called after every change of the list, of the open style or of its name. */
    function paint() {
        const list = work.styles(), byId = new Map(list.map(style => [style.id, style]));
        rows.toggleAttribute('data-faces', list.some(stylePicture));
        for (const row of rows.children) {
            const style = byId.get(row.dataset.styleId), summary = row.querySelector('.spi-style-summary');
            if (!style || !summary) continue;
            const old = summary.querySelector('.spi-style-face');
            if (old) paintStyleFace(old, style); else summary.prepend(styleFace(doc, style));
        }
        picture.paint();
    }
    return { paint, box: picture.box };
}
