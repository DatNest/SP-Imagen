// Pictures of the styles: the player puts a picture on a style to know it at sight. Nothing is drawn here and nothing goes to the artist.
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
    tiles: '<rect x="4" y="4" width="6.500" height="7" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="7" rx="1.500"/><rect x="4" y="14" width="6.500" height="6" rx="1.500"/><rect x="13.500" y="14" width="6.500" height="6" rx="1.500"/>',
    list: '<rect x="4" y="4.500" width="4.500" height="5" rx="1.200"/><rect x="4" y="14.500" width="4.500" height="5" rx="1.200"/><path d="M12 7h8M12 17h8"/>',
};
function glyph(doc, name) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: '19', height: '19', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
    svg.innerHTML = GLYPHS[name];
    return svg;
}
const PAGE = 24;

/**
 * The pictures in the window «Стили»: faces in the list, the switch between a list and tiles, and the box in the editor.
 * parts: { layout, rows, controls, before } where `before` is the node of the editor the box stands in front of.
 * styles(): the live list; current(): the style open in the editor; change(id, path): saves it and returns false when the style is gone;
 * prepare(blob): a data URL; store(dataUrl): a path; drop(paths); chat(): pictures of the open chat; zoom(node, list, start); tiles(on?): reads or keeps the view.
 */
export function mountStylePictures({ layout, rows, controls, before }, { styles, current, change, prepare, store, drop, chat, zoom, tiles, ask = text => confirm(text) }) {
    const doc = layout.ownerDocument;
    const make = (tag, className = '', text = '', parent = null) => { const node = doc.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; parent?.append(node); return node; };
    const press = (text, parent, action, className = '') => { const node = make('button', 'menu_button ' + className, text, parent); node.type = 'button'; node.addEventListener('click', action); return node; };
    // What is being saved right now, and what went wrong, by style: the player may open another one meanwhile.
    const saving = new Set(), wrong = new Map();

    const view = press('', controls, () => { tiles(!tiles()); paintView(); rows.querySelector('.spi-selected')?.scrollIntoView({ block: 'nearest' }); }, 'spi-style-icon spi-style-view');
    function paintView() {
        const on = tiles();
        rows.dataset.view = on ? 'tiles' : 'list';
        view.replaceChildren(glyph(doc, on ? 'list' : 'tiles'));
        view.title = on ? 'Показать списком' : 'Показать крупными картинками'; view.setAttribute('aria-label', view.title);
    }
    paintView();

    const box = make('section', 'spi-style-picture'); box.setAttribute('aria-label', 'Картинка стиля');
    before.before(box);
    const picker = make('input', '', '', box); picker.type = 'file'; picker.accept = 'image/*'; picker.hidden = true;
    const face = press('', box, () => { const style = current(); if (!style) return; if (stylePicture(style) && frame.dataset.lost === undefined) enlarge(style); else picker.click(); }, 'spi-style-picture-frame');
    const frame = styleFace(doc, { name: '' }); face.append(frame);
    frame.addEventListener('spi-face-lost', () => paint());
    const copy = make('div', 'spi-style-picture-copy', '', box);
    make('strong', '', 'Картинка стиля', copy);
    const note = make('p', 'spi-status', '', copy); note.setAttribute('role', 'status');
    const actions = make('div', 'spi-style-picture-actions', '', box);
    const choose = press('Выбрать файл', actions, () => picker.click());
    const fromChat = press('Из чата', actions, () => { shelf.hidden = !shelf.hidden; paintShelf(); }); fromChat.setAttribute('aria-expanded', 'false'); fromChat.title = 'Взять картинку, нарисованную в открытом чате';
    const remove = press('Убрать', actions, () => {
        const style = current();
        if (style && ask('Убрать картинку у стиля «' + style.name + '»? Сам стиль останется.')) { wrong.delete(style.id); change(style.id, ''); paint(); choose.focus({ preventScroll: true }); }
    });
    const shelf = make('div', 'spi-style-picture-shelf', '', box); shelf.hidden = true;

    function enlarge(style) {
        const list = styles().filter(stylePicture).map(item => ({ id: item.id, src: '/' + stylePicture(item), label: item.name }));
        zoom(face, list.map(({ src, label }) => ({ src, label })), Math.max(0, list.findIndex(item => item.id === style.id)));
    }
    /** `take` gives the picture itself; the file is made small and kept apart, so the original may be deleted. */
    async function put(take) {
        const style = current();
        if (!style || saving.has(style.id)) return;
        const id = style.id, held = box.contains(doc.activeElement);
        saving.add(id); wrong.delete(id); shelf.hidden = true; paint();
        let path = '';
        try {
            path = await store(await prepare(await take()));
            // The style may have been deleted while its picture was being saved.
            if (change(id, path) === false) void drop([path]);
        } catch (error) {
            if (path) void drop([path]);
            wrong.set(id, 'Картинка не сохранилась. ' + String(error?.message || error));
        } finally {
            saving.delete(id); paint();
            // The pressed button was off meanwhile, and the keys would go to the chat below.
            if (held && layout.isConnected && doc.activeElement === doc.body) choose.focus({ preventScroll: true });
        }
    }
    picker.addEventListener('change', () => { const file = picker.files?.[0]; picker.value = ''; if (file) void put(() => file); });

    const files = event => [...(event.dataTransfer?.types || [])].includes('Files');
    const image = list => [...(list || [])].find(file => file.type.startsWith('image/'));
    // Past the box the browser would open the file instead of the page, so the whole window takes it.
    layout.addEventListener('dragover', event => { if (files(event)) { event.preventDefault(); box.dataset.over = ''; } });
    layout.addEventListener('dragleave', event => { if (!layout.contains(event.relatedTarget)) delete box.dataset.over; });
    layout.addEventListener('drop', event => {
        delete box.dataset.over;
        if (!files(event)) return;
        event.preventDefault(); event.stopPropagation();
        const file = image(event.dataTransfer.files);
        if (file) void put(() => file); else if (current()) { wrong.set(current().id, 'Это не картинка. Подойдут JPG, PNG и WebP.'); paint(); }
    });
    layout.addEventListener('paste', event => { const file = image(event.clipboardData?.files); if (file && current()) { event.preventDefault(); void put(() => file); } });

    let shown = PAGE, shelfOf = '';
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

    /** Called after every change of the list, of the open style or of its name. */
    function paint() {
        const list = styles(), byId = new Map(list.map(style => [style.id, style]));
        rows.toggleAttribute('data-faces', list.some(stylePicture));
        for (const row of rows.children) {
            const style = byId.get(row.dataset.styleId), summary = row.querySelector('.spi-style-summary');
            if (!style || !summary) continue;
            const old = summary.querySelector('.spi-style-face');
            if (old) paintStyleFace(old, style); else summary.prepend(styleFace(doc, style));
        }
        const style = current(), busy = Boolean(style) && saving.has(style.id), has = Boolean(stylePicture(style));
        box.hidden = !style;
        if (!style) { shelf.hidden = true; paintShelf(); return; }
        paintStyleFace(frame, style);
        const lost = frame.dataset.lost !== undefined;
        face.title = has && !lost ? 'Открыть картинку крупно' : 'Выбрать картинку'; face.setAttribute('aria-label', face.title);
        choose.textContent = has ? 'Заменить' : 'Выбрать файл';
        remove.hidden = !has;
        for (const node of [face, choose, fromChat, remove]) node.disabled = busy;
        box.toggleAttribute('data-busy', busy);
        const text = busy ? 'Сохраняю картинку…' : wrong.get(style.id) || (lost ? 'Файл картинки пропал с диска. Выбери её заново.' : has ? 'По ней стиль узнаётся в списке и в кнопке\u00a0✦. На рисование она не влияет.' : 'Поставь пример, чтобы узнавать стиль с первого взгляда. На рисование он не влияет.');
        if (note.textContent !== text) note.textContent = text;
        note.toggleAttribute('data-wrong', !busy && (lost || wrong.has(style.id)));
        if (!shelf.hidden) paintShelf();
    }
    return { paint, box };
}
