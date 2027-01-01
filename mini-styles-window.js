// «Стили миниатюр»: which style every kind of miniature is drawn with, whatever is chosen in the chat.
// Everything is saved at once; the rules are in mini-styles.js, controls and settings come from the wardrobe through `kit`.
import { MINI_KINDS, NONE, NOW, OWN, miniPin, personWords, setMiniPin, withoutPerson } from './mini-styles.js';
import { paintStyleFace, styleFace } from './style-pictures.js';
import { isFavorite } from './image-style-selection.js';

const STAR = '✦';

export function createMiniStyles(kit) {
    const { el, control, icon, closet } = kit;
    /** What this kind is drawn with now: { pin, source, title, note, face, lost, bad }. */
    function stateOf(kind) {
        const pin = miniPin(closet(), kind), source = kit.pictureSources?.(pin) || {}, saved = (source.styles || []).find(style => style.id === pin.style);
        const lost = ![NOW, NONE, OWN].includes(pin.style) && !saved, now = lost || pin.style === NOW, name = source.now?.name || '';
        return {
            pin, source, lost, now,
            title: now ? 'Как в чате' + (name ? ': ' + name : ': без стиля') : saved ? saved.name : pin.style === NONE ? 'Без стиля' : 'Свой стиль',
            note: lost ? 'закреплённый стиль удалён' : now ? 'меняется вместе с чатом' : 'закреплён',
            face: now ? source.now || { name: '' } : saved || { name: '' }, letter: pin.style === OWN && !now ? STAR : '',
            bad: MINI_KINDS[kind].faceless ? personWords(source.value) : [],
        };
    }

    /** A line beside the drawing button. It is always there for a manicure; elsewhere only when the style is pinned or a face may come. */
    function line(parent, kind, { always = false, key = 'mini-line-' + kind } = {}) {
        let node = null, said = '';
        live(el('span', '', '', parent), slot => {
            const now = stateOf(kind), shown = always || !now.now || Boolean(now.pin.model) || now.bad.length > 0, words = JSON.stringify([shown, now.now, now.title, now.note, now.source.now?.name, now.bad.length]);
            if (words === said) return;
            said = words;
            const held = node && document.activeElement === node, next = shown ? lineNode(kind, now, key) : null;
            node?.remove(); node = next;
            if (node) { slot.before(node); if (held) node.focus({ preventScroll: true }); }
        }).style.display = 'none';
    }
    /** `paint(node)` says something about the style; it is called now and each time the style of the chat may have changed. */
    function live(node, paint) {
        node.classList.add('spw-style-live'); node.restyle = () => paint(node); paint(node);
        return node;
    }
    /** The ✦ button works while the windows of the wardrobe are open: only the words about the style change, everything typed and scrolled stays. */
    function fresh() {
        for (const node of document.querySelectorAll('.spi-wardrobe .spw-style-live')) node.restyle?.();
        if (shown) for (const redraw of redraws) redraw();
    }
    function lineNode(kind, now, key) {
        const node = el('button', 'spw-mini-line' + (now.bad.length ? ' is-warn' : '')), copy = el('span');
        node.type = 'button'; node.dataset.key = key; node.setAttribute('aria-haspopup', 'dialog');
        el('strong', '', now.now ? 'Стиль: ' + (now.source.now?.name || 'не выбран') : now.title === 'Свой стиль' ? now.title : 'Стиль: ' + now.title, copy);
        el('small', '', now.bad.length ? 'В нём есть слова про лицо, оно может попасть на картинку' : now.now ? 'тот же, что в чате' : now.note + ' за этими картинками', copy);
        node.append(icon(now.bad.length ? 'idea' : 'brush'), copy);
        node.addEventListener('click', () => open(kind));
        return node;
    }

    let shown = null, redraws = [];
    function open(first = '') {
        if (shown) return;
        const from = document.activeElement?.dataset?.key || '', { dialog, closed } = kit.shell('Стили миниатюр', 'spi-wardrobe spi-wardrobe-options spi-mini-styles', { back: true });
        kit.theme(dialog); shown = dialog;
        const body = el('div', 'spw-options spw-mini-styles', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        redraws = [];
        const host = kit.view(), say = (text, error) => { status.textContent = text; status.classList.toggle('is-error', Boolean(error)); }, child = host && !host.child ? { render: () => { for (const redraw of redraws) redraw(); }, say } : null;
        if (child) host.child = child;
        const keep = (kind, part) => { setMiniPin(closet(), kind, part); kit.saveState(); };

        const about = el('div', 'spw-mini-about', '', body);
        el('p', '', 'Закрепи один раз стиль за нужным видом картинок, и кнопка ' + STAR + ' его уже не поменяет. В чате и на примерках стиль останется прежним.', about);
        el('p', 'spw-hint', 'Зачем: в стиле часто есть теги для лица и тела, например глаза, губы или 1girl. Тогда лицо появляется и там, где его быть не должно, например на ногтях.', about);

        const list = el('div', 'spw-mini-list', '', body), folds = [];
        for (const [kind, { name, about: what, glyph }] of Object.entries(MINI_KINDS)) {
            const fold = el('details', 'spw-mini-kind', '', list), head = el('summary', '', '', fold); head.dataset.key = 'mini-' + kind; folds.push(fold);
            const face = styleFace(document, { name: '' }, ' '), copy = el('span', 'spw-mini-name'), badge = el('i', 'spw-mini-glyph'); badge.append(icon(glyph));
            const pic = el('span', 'spw-mini-pic'); pic.append(face, badge);
            el('strong', '', name, copy); const which = el('span', '', '', copy), note = el('small', '', '', copy); head.append(pic, copy);
            const inside = el('div', 'spw-mini-set', '', fold);
            el('p', 'spw-hint', what + '.', inside);
            const field = (parent, label, node, key, hint = '') => { const wrap = el('label', 'spw-field', '', parent); el('span', '', label, wrap); node.dataset.key = key; wrap.append(node); return { node, wrap, hint: el('small', '', hint, wrap) }; };

            const pick = field(inside, 'Стиль', el('select'), 'mini-style-' + kind);
            // The warning says which words they are, and one press makes a style without them.
            const warn = el('div', 'spw-mini-warn', '', inside), warnText = el('p', 'spw-hint is-warn', '', warn);
            const clean = control(el('div', 'spw-actions', '', warn), 'Сделать свой без этих слов', () => {
                const { pin, source } = stateOf(kind), value = withoutPerson(source.value);
                keep(kind, { style: OWN, value, ...(pin.style === OWN ? {} : { negative: source.negative || '' }) });
                fill(true); say(value ? 'Готово: стиль закреплён, лишние слова убраны.' : 'Весь стиль был про лицо, поэтому поле пустое. Впиши свой.'); own.value.node.focus({ preventScroll: true });
            }, { glyph: 'brush', key: 'mini-clean-' + kind });

            const mine = el('div', 'spw-mini-own', '', inside);
            const own = { value: field(mine, 'Свой стиль', el('textarea'), 'mini-value-' + kind), negative: field(mine, 'Негатив: чего не рисовать', el('textarea'), 'mini-negative-' + kind) };
            own.value.node.placeholder = 'Например: watercolor, soft light'; own.negative.node.placeholder = 'Например: person, face, eyes';
            for (const { node } of Object.values(own)) { node.rows = 3; node.spellcheck = false; }
            const copyActs = el('div', 'spw-actions', '', mine), take = control(copyActs, 'Взять за основу стиль чата', () => {
                const { source } = stateOf(kind);
                keep(kind, { value: source.now?.value || '', negative: source.now?.negative || '' }); fill(true); own.value.node.focus({ preventScroll: true });
            }, { key: 'mini-take-' + kind });
            const engine = field(inside, 'Модель', el('select'), 'mini-model-' + kind);

            const options = (node, rows, value) => {
                node.replaceChildren();
                for (const [id, label, group] of rows) {
                    let parent = node;
                    if (group) { parent = [...node.children].find(item => item.label === group) || el('optgroup', '', '', node); parent.label = group; }
                    el('option', '', label, parent).value = id;
                }
                node.value = value;
            };
            /** `typed`: the words in the fields were changed by a button, not by the player. */
            function fill(typed = false) {
                const now = stateOf(kind), { pin, source } = now, mineNow = pin.style === OWN, text = source.now;
                which.textContent = now.title; note.textContent = now.bad.length ? 'есть слова про лицо' : now.note; note.classList.toggle('is-warn', now.bad.length > 0 || now.lost); fold.classList.toggle('is-pinned', !now.now);
                paintStyleFace(face, now.face, now.letter || undefined);
                options(pick.node, [[NOW, 'Как в чате' + (text ? ': ' + text.name : ': без стиля')], [NONE, 'Без стиля'], [OWN, 'Свой, только для этих картинок'], ...(now.lost ? [[pin.style, 'Удалённый стиль']] : []), ...(source.styles || []).map(style => [style.id, (isFavorite(style) ? '★ ' : '') + style.name, 'Твои стили'])], pin.style);
                pick.hint.textContent = now.lost ? 'Этот стиль удалён, поэтому пока берётся тот, что в чате. Выбери другой.' : '';
                warn.hidden = !now.bad.length; warnText.textContent = 'На таких картинках людей нет, а в стиле есть: ' + now.bad.join(', ') + '. Поэтому может нарисоваться лицо.'; clean.disabled = !now.bad.length;
                mine.hidden = !mineNow;
                for (const key of ['value', 'negative']) if (typed || document.activeElement !== own[key].node) own[key].node.value = pin[key];
                own.value.hint.textContent = pin.value.trim() ? '' : 'Пусто: миниатюра рисуется без стиля.';
                own.negative.hint.textContent = !pin.negative.trim() ? 'Можно оставить пустым.' : source.deaf ? source.modelName + ' это поле не получает. Напиши запрет прямо в стиле, с минусом: -3::person, face::' : '';
                take.disabled = !text?.value.trim() && !text?.negative.trim(); take.hidden = Boolean(pin.value.trim() || pin.negative.trim());
                engine.wrap.hidden = !source.models?.length;
                if (source.models?.length) options(engine.node, [['', (pin.style === NONE || now.now && !text ? 'Как в подключении' : 'Как в стиле') + (pin.model || !source.modelName ? '' : ': ' + source.modelName)], ...source.models.map(({ id, name: label }) => [id, label])], source.models.some(({ id }) => id === pin.model) ? pin.model : '');
            }
            pick.node.addEventListener('change', () => { if (pick.node.value === miniPin(closet(), kind).style) return; keep(kind, { style: pick.node.value }); fill(true); });
            engine.node.addEventListener('change', () => { if (engine.node.value === miniPin(closet(), kind).model) return; keep(kind, { model: engine.node.value }); fill(); });
            for (const key of ['value', 'negative']) own[key].node.addEventListener('input', () => { keep(kind, { [key]: own[key].node.value }); fill(); });
            // One at a time: on a phone two opened ones are a long way to scroll.
            head.addEventListener('click', () => { if (!fold.open) for (const other of folds) if (other !== fold) other.open = false; });
            fold.open = kind === first; fill(); redraws.push(fill);
        }
        el('p', 'spw-hint', 'Сохраняется сразу. Готовые картинки сами не меняются: нарисуй их заново, если нужно.', body);
        if (first) requestAnimationFrame(() => list.querySelector('details[open]')?.scrollIntoView({ block: 'nearest' }));
        void closed.then(() => {
            shown = null; if (child && kit.view() === host) host.child = null;
            kit.refresh(); if (from) [...document.querySelectorAll('[data-key="' + CSS.escape(from) + '"]')].at(-1)?.focus({ preventScroll: true });
        });
    }
    return { open, line, live, fresh, stateOf };
}
