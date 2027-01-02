// The menu behind «⋯» and «Добавить»: rare actions with their names written out, one step away from the picture.

import { control, el, icon } from './wardrobe-window.js';
import { showOnTop } from './top-layer.js';

/**
 * `items`: { label, glyph, note, key, run, picture, figure }; empty ones are skipped.
 * `picture` (a file) or `figure` (a drawing, or a function that makes one) give the row a small face instead of the glyph: then every row of the menu has one.
 * Beside the button on a wide screen, a sheet at the bottom on a phone. The focus, Escape and the closing are in top-layer.js.
 */
export function openMenu(anchor, title, items) {
    const { box, list, sheet, shut, open } = sheetOf(anchor, title), rows = items.filter(Boolean), faced = rows.some(item => item.picture || item.figure);
    if (sheet || title.startsWith('«')) el('strong', 'spw-menu-title', title.replace(/^«(.*)»$/, '$1'), list);
    for (const item of rows) {
        const row = el('button', 'spw-menu-row' + (faced ? ' has-face' : ''), '', list); row.type = 'button';
        if (item.key) row.dataset.key = item.key;
        row.append(faced ? faceOf(item) : icon(item.glyph));
        const copy = el('span', '', '', row); el('b', '', item.label, copy);
        if (item.note) el('small', '', item.note, copy);
        row.addEventListener('click', () => { shut(); item.run(); });
    }
    if (sheet) { const no = el('button', 'spw-menu-no', 'Закрыть', list); no.type = 'button'; no.addEventListener('click', shut); }
    open();
    return box;
}
/** The face of a row: the picture, else the drawing, else the glyph on the same tile. A lost file falls back the same way. */
function faceOf({ picture, figure, glyph }) {
    const face = el('span', 'spw-menu-face', '');
    const rest = () => { const drawn = typeof figure === 'function' ? figure() : figure; if (drawn) return drawn; face.classList.add('is-empty'); return icon(glyph); };
    if (picture) {
        const image = el('img', '', '', face); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
        image.addEventListener('error', () => image.replaceWith(rest()), { once: true });
        image.src = picture;
    } else face.append(rest());
    return face;
}
/** What the menu and the question have in common: a sheet at the bottom on a phone, a small window beside the button on a wide screen. */
function sheetOf(anchor, label) {
    const host = anchor.closest('.spi-wardrobe') || document.body, box = el('dialog', 'spw-menu', '', host), sheet = matchMedia('(max-width:700px)').matches, list = el('div', 'spw-menu-list', '', box), shut = () => box.close();
    box.setAttribute('aria-label', label); box.classList.toggle('is-sheet', sheet);
    // The window under it listens to strokes, pastes and keys of its own.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'click', 'paste']) box.addEventListener(type, event => event.stopPropagation());
    box.addEventListener('click', event => { if (event.target === box) shut(); });
    box.addEventListener('keydown', event => {
        event.stopPropagation();
        const all = [...list.querySelectorAll('button')], at = all.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
        if (to === undefined) return;
        event.preventDefault(); all[(to + all.length) % all.length].focus();
    });
    // A finished picture draws the window again under the open menu: the same button is a new one then.
    const again = () => anchor.isConnected ? anchor : [...host.querySelectorAll('[data-key]')].find(node => node.dataset.key === anchor.dataset.key);
    box.addEventListener('close', () => {
        box.remove(); anchor.setAttribute('aria-expanded', 'false');
        const to = again();
        if (to && (document.activeElement === document.body || document.activeElement === host || !document.activeElement)) to.focus({ preventScroll: true });
    });
    const place = () => {
        const at = (again() || anchor).getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = list, big = at.height > 90;
        const x = big ? at.left + (at.width - w) / 2 : at.right - w, y = big ? at.top + at.height * .45 : at.bottom + 6;
        list.style.left = Math.max(10, Math.min(innerWidth - w - 10, x)) + 'px';
        list.style.top = Math.max(10, y + h > innerHeight - 10 ? Math.min(innerHeight - h - 10, big ? Infinity : at.top - h - 6) : y) + 'px';
    };
    const open = () => {
        anchor.setAttribute('aria-expanded', 'true'); showOnTop(box);
        if (sheet) return;
        place();
        // A phone turned round would leave the menu beyond the edge of the screen.
        const turned = () => { if (box.isConnected) place(); else globalThis.removeEventListener?.('resize', turned); };
        globalThis.addEventListener?.('resize', turned); box.addEventListener('close', () => globalThis.removeEventListener?.('resize', turned));
    };
    return { box, list, sheet, shut, open };
}
/** The question before something is gone for good. «Нет» has the focus: Enter pressed by habit deletes nothing. */
/** `yes`: the words of the button that does it, when it is not a deletion. */
export function askDelete(anchor, { title, note = '', tip = '', yes = 'Да, удалить', run }) {
    const { box, list, shut, open } = sheetOf(anchor, title), asked = performance.now();
    box.classList.add('spw-ask'); box.setAttribute('role', 'alertdialog');
    const head = el('strong', 'spw-menu-title', title, list), text = el('p', '', (note ? note + ' ' : '') + 'Вернуть назад будет нельзя.', list), other = tip && el('p', 'spw-ask-tip', tip, list), acts = el('div', 'spw-ask-acts', '', list);
    head.id = 'spw-ask-title'; text.id = 'spw-ask-text'; box.setAttribute('aria-describedby', text.id); if (other) { other.id = 'spw-ask-tip'; box.setAttribute('aria-describedby', text.id + ' ' + other.id); }
    control(acts, yes, () => { if (performance.now() - asked < 300) return; shut(); run(); }, { className: 'is-gone', key: 'ask-yes' }); // not the second tap of a double one
    const no = control(acts, 'Нет', shut, { key: 'ask-no' });
    open(); no.focus({ preventScroll: true });
    return box;
}
/** The red bin. `question` is asked for at the press: the name may have changed since the button was drawn. */
export function binButton(parent, label, key, question) {
    const node = control(parent, label, () => askDelete(node, question()), { glyph: 'bin', iconOnly: true, className: 'is-quiet spw-bin', key });
    node.setAttribute('aria-haspopup', 'dialog');
    return node;
}
/** One button instead of a row of them: it says what is shown and goes to the next picture. */
export function leafButton(glass, views, now, show, key) {
    const at = views.indexOf(now), node = el('button', 'spw-leaf', '', glass); node.type = 'button'; node.dataset.key = key;
    node.title = 'Показать следующую картинку'; node.setAttribute('aria-label', now[1] + ', картинка ' + (at + 1) + ' из ' + views.length + '. Показать следующую');
    el('span', '', now[1], node); el('small', '', (at + 1) + ' из ' + views.length, node); node.append(icon('next'));
    node.addEventListener('click', event => { event.stopPropagation(); show(views[(at + 1) % views.length][0]); });
    return node;
}
const rising = new WeakMap();
/**
 * Goes up to what has just been chosen. Where nothing scrolls, nothing moves.
 * Not the smooth scroll of the browser: that one stops halfway when the window is drawn again or a picture above comes in.
 */
export function rise(room) {
    rising.get(room)?.abort();
    const from = room.scrollTop, stop = new AbortController(), begun = performance.now();
    if (!from) return;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { room.scrollTop = 0; return; }
    rising.set(room, stop);
    // The player's own finger, wheel or key is stronger.
    for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) room.addEventListener(type, () => stop.abort(), { passive: true, signal: stop.signal });
    const step = now => {
        if (stop.signal.aborted) return;
        const done = Math.min(1, Math.max(0, now - begun) / 450);
        room.scrollTop = from * (1 - done) ** 3;
        if (done < 1 && room.isConnected) requestAnimationFrame(step); else stop.abort();
    };
    requestAnimationFrame(step);
}
