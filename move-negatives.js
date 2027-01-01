// Negatives of other extensions. SP Imagen keeps no negative for everything at once: each style has one of its own,
// so the player says which styles get it, and sees what stands there now before anything is replaced.
import { control, el, icon, plural } from './wardrobe-window.js';
import { styleFace } from './style-pictures.js';
import { isFavorite } from './image-style-selection.js';

const tidy = text => String(text || '').trim().replace(/[\s,]+$/, '');
/** What a style will have: the new text, or both one after another. A tag that is there already is not written twice. */
export function joinNegative(now, fresh, add) {
    if (!add || !tidy(now)) return fresh;
    const key = tag => tag.toLowerCase().replace(/[_\s]+/g, ' ').trim(), known = new Set(String(now).split(',').map(key));
    // Weights and groups may hold commas inside: such a text is not cut into tags.
    const rest = /[{}[\]|]|::/.test(fresh) ? [fresh] : fresh.split(',').filter(tag => key(tag) && !known.has(key(tag))).map(tag => tag.trim());
    return rest.length ? tidy(now) + ', ' + rest.join(', ') : now;
}

const stylesTo = n => plural(n, 'стилю', 'стилям', 'стилям'), stylesOf = n => plural(n, 'стиля', 'стилей', 'стилей');

/** The list under the styles. kit: { shell, theme, styles }; changed() after every change. */
export function negativesPart(parent, list, { shell, theme, styles }) {
    if (!list.length) return;
    const box = el('section', 'spw-move-group spw-move-pieces', '', parent);
    el('h3', '', 'Негативы', el('div', 'spw-move-head', '', box));
    el('p', 'spw-hint', 'Одного негатива на всё в SP Imagen нет: у каждого стиля он свой. Поэтому выбери, каким стилям его отдать.', box);
    const rows = [], paint = () => { for (const redraw of rows) redraw(); };
    for (const item of list) {
        const row = el('div', 'spw-move-negative', '', box), copy = el('span', 'spw-move-copy', '', row), title = el('strong', '', item.name, copy);
        title.title = item.name; el('span', '', item.value, copy); const note = el('small', '', '', copy);
        const go = control(row, 'К стилям…', () => { void pickStyles(item, { shell, theme, styles }).then(() => { paint(); if (go.isConnected) go.focus({ preventScroll: true }); }); }, { key: 'negative-' + item.id }); go.setAttribute('aria-haspopup', 'dialog'); go.setAttribute('aria-label', 'Отдать стилям негатив «' + item.name + '»');
        rows.push(() => { const has = styles.negatives().filter(style => style.negative.includes(item.value)).length; note.textContent = [item.source, item.tied && 'приходит вместе со стилем «' + item.tied + '»', has && 'уже есть у ' + stylesOf(has)].filter(Boolean).join(' · '); });
    }
    paint();
}

/** The window over the moving one: which styles get this negative. */
export async function pickStyles(item, { shell, theme, styles }) {
    const { dialog, close, closed } = shell('Негатив к стилям', 'spi-wardrobe spi-negative', { back: true });
    theme(dialog); dialog.parentElement?.classList.add('spi-over-library');
    const body = el('div', 'spw-move', '', dialog), status = el('p', 'spw-status', '', dialog), foot = el('div', 'spw-actions spw-foot', '', dialog), chosen = new Set();
    status.setAttribute('role', 'status');
    let add = false, back = null;
    function draw() {
        const list = styles.negatives(), rows = new Map();
        body.replaceChildren(); foot.replaceChildren();
        const card = el('section', 'spw-negative-new', '', body);
        el('small', '', 'Новый негатив · ' + item.source, card); el('strong', '', item.name, card); el('p', '', item.value, card);
        if (!list.length) { el('p', 'spw-hint', 'Стилей пока нет. Перенеси или создай хотя бы один, и негатив можно будет отдать ему.', body); control(foot, 'Закрыть', () => close(), { key: 'negative-close' }); return; }
        const way = el('div', 'spw-source-pick is-two spw-sides', '', body); way.setAttribute('role', 'group'); way.setAttribute('aria-label', 'Что сделать с прежним негативом');
        for (const [on, label] of [[false, 'Заменить'], [true, 'Дописать в конец']]) control(way, label, () => { add = on; paint(); }, { key: 'negative-' + (on ? 'add' : 'replace') }).dataset.add = String(on);
        const next = style => joinNegative(style.negative, item.value, add), same = style => next(style) === style.negative;
        const holder = el('div', 'spw-negative-list', '', body);
        for (const style of list) {
            const row = el('div', 'spw-negative-row', '', holder), label = el('label', '', '', row), tick = el('input', '', '', label); tick.type = 'checkbox'; tick.dataset.key = 'negative-style-' + style.id;
            label.append(styleFace(document, style)); const copy = el('span', 'spw-move-copy', '', label); el('strong', '', (isFavorite(style) ? '★ ' : '') + style.name, copy); const note = el('small', '', '', copy);
            const was = el('div', 'spw-negative-was', '', row), will = el('div', 'spw-negative-will', '', row);
            tick.addEventListener('change', () => { if (tick.checked) chosen.add(style.id); else chosen.delete(style.id); paint(); });
            rows.set(style, { row, tick, note, was, will });
        }
        const all = control(foot, 'Выбрать все', () => { const free = list.filter(style => style.can && !same(style)), full = free.every(style => chosen.has(style.id)); for (const { id } of free) if (full) chosen.delete(id); else chosen.add(id); paint(); }, { className: 'is-quiet', key: 'negative-all' });
        const go = control(foot, '', () => {
            const picked = list.filter(style => chosen.has(style.id) && style.can && !same(style));
            if (!picked.length) return;
            // The list was read when the window opened, so what stands there right now is what comes back.
            back = styles.setNegatives(picked.map(style => ({ id: style.id, negative: next(style) }))); chosen.clear(); draw();
            say('Готово: негатив теперь у ' + stylesOf(back.length) + '.');
        }, { glyph: 'check', className: 'is-main', key: 'negative-go' });
        function paint() {
            for (const node of way.children) node.setAttribute('aria-pressed', String(node.dataset.add === String(add)));
            const ready = [];
            for (const [style, { row, tick, note, was, will }] of rows) {
                const closed = !style.can || same(style); if (closed) chosen.delete(style.id);
                const on = chosen.has(style.id); tick.checked = on; tick.disabled = closed; row.classList.toggle('is-on', on); row.classList.toggle('is-off', closed);
                note.textContent = [!style.can ? 'у своего сервиса нет отдельного негатива' : same(style) ? 'этот негатив уже здесь' : style.negative ? '' : 'негатива пока нет', style.can && style.deaf ? 'V5 Medium негатив не читает' : ''].filter(Boolean).join(' · ');
                was.replaceChildren(); will.replaceChildren(); was.hidden = !style.negative || !style.can; will.hidden = !on;
                if (!was.hidden) { el('small', '', on && !add ? 'Сейчас в SP Imagen так, это будет заменено' : 'Сейчас в SP Imagen', was); el('p', '', style.negative, was); }
                was.classList.toggle('is-going', on && !add);
                if (on) { el('small', '', 'Станет', will); el('p', '', next(style), will); ready.push(style); }
            }
            const lost = add ? 0 : ready.filter(style => style.negative).length, free = list.filter(style => style.can && !same(style));
            all.disabled = !free.length; all.querySelector('span').textContent = free.length && free.every(style => chosen.has(style.id)) ? 'Снять выбор' : 'Выбрать все';
            go.disabled = !ready.length; go.querySelector('span').textContent = !ready.length ? 'Выбери стили' : (add ? 'Дописать ' : lost ? 'Заменить у ' : 'Отдать ') + (lost ? stylesOf(ready.length) : stylesTo(ready.length));
            if (ready.length || !back) say(lost ? 'Прежний негатив пропадёт у ' + stylesOf(lost) + '. Проверь выше.' : '');
        }
        function say(text) {
            status.replaceChildren(); if (!text) return;
            el('span', '', text, status);
            if (back && !chosen.size) control(status, 'Вернуть как было', () => { styles.setNegatives(back); back = null; draw(); say('Вернулось как было.'); dialog.querySelector('[data-key="negative-all"]')?.focus({ preventScroll: true }); }, { className: 'is-quiet', key: 'negative-back' });
        }
        paint();
    }
    draw();
    await closed;
}
