// Shared pictures and small controls of the SP Imagen windows.
// Everything here only shows what is already set: no requests, no saved data.
const SVG = 'http://www.w3.org/2000/svg';

const GLYPHS = Object.freeze({
    close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    snapshot: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><circle cx="12" cy="9.4" r="2.2"/><path d="M7.8 17.6c.4-2.8 2-4.3 4.2-4.3s3.8 1.5 4.2 4.3"/>',
    comic: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 11.5h16M11 3v8.5M14.5 11.5V21"/>',
    story_page: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 13h16M7.5 16h9M7.5 18.4h5M7 10l2.7-3 2.3 2.4 1.7-1.6L17 10"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M7 15.5h10M11 18.6h2M9.2 12.8l2-2.4 1.5 1.6 1-1 1.3 1.8"/>',
    custom: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 7.6l1.2 3.2 3.2 1.2-3.2 1.2L12 16.4l-1.2-3.2L7.6 12l3.2-1.2z"/>',
    scene: '<path d="M4 5.5h16v10.5h-9L6.5 20v-4H4z"/><path d="M8 9.2h8M8 12.3h5"/>',
    director: '<path d="M4 9.5h16V20H4zM4 9.5 5 5.2l15-1.7.4 3.4z"/><path d="M9 4.8 11 8.8M14.2 4.2l2 4"/>',
    artist: '<path d="M12 3.5c-5 0-8.5 3.6-8.5 8.2 0 4.8 3.8 8.8 8.3 8.8 1.4 0 2.1-.9 2.1-1.9 0-1.4-1.2-1.7-1.2-2.8 0-.9.7-1.5 1.8-1.5h2.2c2.3 0 3.8-1.6 3.8-3.9 0-4-3.7-6.9-8.500-6.9z"/><path d="M7.600 11.500h.01M10 7.900h.01M14.300 7.900h.01"/>',
    talk: '<path d="M3.5 5h12v8h-7L5.500 16v-3h-2z"/><path d="M18.500 9h2v8h-2v3l-3-3h-5"/>',
    wear: '<path d="M8.500 4 4 6.500 2.500 11l3.500 1V20h12v-8l3.500-1L20 6.500 15.500 4c-.6 1.500-1.900 2.300-3.500 2.300S9.100 5.500 8.500 4z"/>',
    hide: '<path d="M4 4l16 16M9.900 6.200A9.600 9.600 0 0 1 12 6c5 0 8.500 4.200 9.500 6a16 16 0 0 1-3 3.500M6.200 8.200A15 15 0 0 0 2.500 12c1 1.800 4.500 6 9.500 6 1.400 0 2.700-.3 3.800-.9M10 10.200a2.700 2.700 0 0 0 3.800 3.800"/>',
    rules: '<path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h10M18 17h2"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="17" r="2"/>',
    more: '<path d="m9 6 6 6-6 6"/>',
    frame: '<rect x="4" y="4" width="16" height="16" rx="2.500"/><path d="M4 16l4.500-4.500 3.500 3.500 3-3 5 5"/>',
});

export function glyph(name, size = 22) {
    const svg = document.createElementNS(SVG, 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, String(value));
    svg.innerHTML = GLYPHS[name] || GLYPHS.custom;
    return svg;
}

/** What a picture of this format looks like. A custom profile keeps its own sign. */
export const formatGlyph = (kind, size) => glyph(['snapshot', 'comic', 'story_page', 'phone'].includes(kind) ? kind : 'custom', size);

export const FORMAT_HINTS = Object.freeze({
    snapshot: 'Один кадр из сцены',
    comic: 'Страница комикса с репликами',
    story_page: 'Иллюстрация и текст истории',
});

/**
 * Let a frame take the shape of its picture. The ordered shape is known at once, the real one
 * after loading: a service may answer with another size.
 */
export function followShape(frame, image, ordered) {
    const set = (width, height) => { if (width > 0 && height > 0) frame.style.setProperty('--shape', (width / height).toFixed(4)); };
    set(...String(ordered || '').split(':').map(Number));
    const real = () => set(image.naturalWidth, image.naturalHeight);
    image?.addEventListener('load', real);
    if (image?.complete) real();
}

const make = (tag, className = '', text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
};

/**
 * Cards instead of a drop-down, for a choice that decides what the rest of the window shows.
 * The <select> stays the only holder of the value, so the code around it does not change.
 * items: [{value, title, text, glyph}]
 */
export function choiceCards(select, items, title) {
    const root = make('section', 'spi-choice');
    const head = make('div', 'spi-choice-head');
    head.append(make('strong', '', title));
    const group = make('div', 'spi-choice-cards');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', title);
    const cards = items.map(item => {
        const node = make('button', 'spi-choice-card');
        node.type = 'button';
        node.dataset.value = item.value;
        node.setAttribute('role', 'radio');
        const copy = make('span', 'spi-choice-copy');
        copy.append(make('strong', '', item.title), make('small', '', item.text));
        node.append(glyph(item.glyph), copy);
        node.addEventListener('click', () => pick(item.value));
        group.append(node);
        return node;
    });
    function sync() {
        for (const node of cards) {
            const on = node.dataset.value === select.value;
            node.setAttribute('aria-checked', String(on));
            node.tabIndex = on ? 0 : -1;
        }
        if (!cards.some(node => node.tabIndex === 0) && cards[0]) cards[0].tabIndex = 0;
    }
    function pick(value) {
        if (select.value !== value) {
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        sync();
    }
    group.addEventListener('keydown', event => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const now = Math.max(0, cards.indexOf(document.activeElement));
        const next = cards[(now + step + cards.length) % cards.length];
        pick(next.dataset.value);
        // The window may refuse the choice: the focus stays with what is really chosen.
        (cards.find(node => node.tabIndex === 0) || next).focus();
    });
    root.append(head, group);
    sync();
    return { root, head, sync, setText(value, text) { const card = cards.find(node => node.dataset.value === value); if (card) card.querySelector('small').textContent = text; } };
}

function face(person) {
    const node = make('span', 'sph-face');
    node.title = person.name;
    const letter = () => node.replaceChildren(document.createTextNode([...String(person.name).trim()][0]?.toUpperCase() || '?'));
    if (!person.icon) { letter(); return node; }
    const image = make('img');
    image.alt = '';
    image.src = person.icon;
    image.addEventListener('error', letter, { once: true });
    node.append(image);
    return node;
}

function filmStrip(shots, view) {
    const strip = make('div', 'sph-film');
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', 'Последние картинки этого чата');
    const total = 5;
    for (const [position, shot] of shots.slice(0, total).entries()) {
        const node = make('button', 'sph-frame');
        node.type = 'button';
        node.dataset.studioFocus = 'shot-' + position;
        node.setAttribute('aria-label', 'Открыть картинку: ' + shot.label);
        node.title = shot.label;
        const image = make('img');
        image.src = shot.src;
        image.alt = '';
        image.decoding = 'async';
        // A file that is gone leaves an empty frame, not a broken picture.
        image.addEventListener('error', () => { node.disabled = true; node.replaceChildren(glyph('frame', 20)); }, { once: true });
        followShape(node, image, shot.aspect);
        node.append(image);
        node.addEventListener('click', () => view(node, shot));
        strip.append(node);
    }
    for (let position = shots.length; position < total; position++) {
        const blank = make('span', 'sph-frame sph-blank');
        blank.setAttribute('aria-hidden', 'true');
        strip.append(blank);
    }
    if (!shots.length) {
        const note = make('p', 'sph-film-note');
        note.append(make('strong', '', 'Здесь появятся картинки этого чата'), make('span', '', 'Нажми ✧ под любым постом и выбери формат'));
        strip.append(note);
    }
    return strip;
}

function route(stages, go) {
    const list = make('div', 'sph-route');
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Как получается картинка');
    for (const stage of stages) {
        const node = make('button', 'sph-stage');
        node.type = 'button';
        node.dataset.studioFocus = 'stage-' + stage.id;
        node.dataset.ready = String(stage.ready);
        node.setAttribute('aria-label', stage.title + ': ' + stage.value + (stage.ready ? '' : '. Нужно настроить'));
        node.title = stage.hint;
        const mark = make('span', 'sph-stage-mark');
        mark.append(glyph(stage.glyph));
        if (!stage.ready) mark.append(make('b', '', '!'));
        const copy = make('span', 'sph-stage-copy');
        copy.append(make('strong', '', stage.title), make('small', '', stage.value));
        node.append(mark, copy);
        node.addEventListener('click', () => go(stage.id));
        list.append(node);
    }
    return list;
}

function live(action, text, extra) {
    if (!action) return;
    const small = action.querySelector('.spi-hub-copy>small');
    if (small && text) small.textContent = text;
    action.querySelector('.sph-live')?.remove();
    if (!extra?.length) return;
    const holder = make('span', 'sph-live');
    holder.setAttribute('aria-hidden', 'true');
    holder.append(...extra);
    action.insertBefore(holder, action.lastElementChild);
}

const thumb = source => {
    const node = make('span', 'sph-thumb');
    const image = make('img');
    image.alt = '';
    image.src = source;
    image.addEventListener('error', () => node.remove(), { once: true });
    node.append(image);
    return node;
};

/**
 * The menu learns about changes when the focus comes back, and the focus comes with the very first tap.
 * A button replaced between the press and the release loses the click, so the drawing waits for the release.
 */
export function afterPress(node, draw, later = setTimeout) {
    const ups = ['pointerup', 'pointercancel', 'mouseup'], root = node.ownerDocument || node;
    let pressed = false, waiting = false;
    const up = () => {
        pressed = false;
        for (const type of ups) root.removeEventListener(type, up, true);
        if (waiting) later(() => { if (waiting && !pressed) { waiting = false; if (node.isConnected) draw(); } }, 60);
    };
    // On a touch screen the focus comes with the mouse events that follow the finger.
    for (const type of ['pointerdown', 'mousedown']) node.addEventListener?.(type, () => { pressed = true; for (const end of ups) root.addEventListener(end, up, true); }, true);
    return () => { if (pressed) waiting = true; else { waiting = false; draw(); } };
}

/** Fill the main menu with what is really there. Can be called again: focus stays where it was. */
export function paintStudio(body, page, state, { go, view, all, move, forget }) {
    const action = id => body.querySelector(`[data-spi-action="${id}"]`);
    if (page === 'home') {
        const focused = body.contains(document.activeElement) ? document.activeElement.dataset?.studioFocus : '';
        const old = body.querySelector('.sph-top'), top = make('section', 'sph-top');
        if (old) top.dataset.still = 'true';
        const film = make('div', 'sph-pictures');
        film.append(filmStrip(state.shots, view));
        if (state.allText) {
            const more = make('button', 'sph-all', state.allText);
            more.type = 'button';
            more.dataset.studioFocus = 'all';
            more.append(glyph('more', 16));
            more.addEventListener('click', all);
            film.append(more);
        }
        top.append(film, route(state.stages, go));
        if (old) old.replaceWith(top); else body.prepend(top);
        if (focused) top.querySelector(`[data-studio-focus="${focused}"]`)?.focus();
        live(action('prompts'), state.formats.length ? 'В меню ✧: ' + state.formats.map(item => item.name).join(', ') : 'В меню ✧ пока пусто', state.formats.slice(0, 4).map(item => formatGlyph(item.kind, 20)));
        live(action('styles'), state.styleText);
        live(action('library'), state.libraryText, state.people.slice(0, 4).map(face));
        live(action('wardrobe'), state.wearText, state.wearPhotos.slice(0, 3).map(thumb));
        live(action('makeup'), state.makeupText);
        const before = body.querySelector('.sph-move'), held = before?.contains(document.activeElement) ? document.activeElement.className : '';
        before?.remove();
        if (state.move) {
            const strip = make('div', 'sph-move'), open = make('button', 'sph-move-open'), no = make('button', 'sph-move-no');
            open.type = no.type = 'button';
            open.append(make('strong', '', 'Нашлось в других расширениях'), make('span', '', state.move.text + '. Перенести сюда'));
            open.addEventListener('click', () => move(state.move.part));
            no.append(glyph('close', 16)); no.title = 'Не предлагать'; no.setAttribute('aria-label', 'Не предлагать перенос');
            no.addEventListener('click', () => { forget(); action('wardrobe')?.focus(); });
            strip.append(open, no);
            action('wardrobe')?.after(strip);
            if (held) strip.querySelector('.' + held)?.focus();
        }
    } else if (page === 'settings') {
        live(action('move'), state.move ? 'Нашлось: ' + state.move.text : 'Наряды, персонажи и стили');
        for (const [id, stage] of [['text-api', 'director'], ['novelai', 'artist']]) {
            const found = state.stages.find(item => item.id === stage), node = action(id);
            if (!found || !node) continue;
            live(node, found.value);
            node.dataset.ready = String(found.ready);
        }
    }
}
