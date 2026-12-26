// Categories of outfits the player has made: the form, the line about the chosen one and the picker of outfits.
// The usual ones ("Каждый день", "Нарядное"…) stay as they are.
import { askDelete } from './wardrobe-menu.js';
import { CLOSET_TYPES, closetId, isOwnType, normalizeType, outfitPicture, outfitTypes, typeName } from './wardrobe-closet.js';

// The other buttons of the row.
const ROW = ['все', 'общие', 'без коллекции'];

/** `kit.filter()` / `kit.setFilter(id)`: what the rail shows now. */
export function createKinds(kit) {
    const { el, control, icon, closet, say, save, picture, picturesOf, zoomable, tag } = kit;
    const draft = { name: '', about: '' };
    // '', 'new', 'edit' or 'pick'; `needle`: the search of the picker; `before`: where a picked outfit was, so that a second press puts it back.
    let mode = '', needle = '';
    const before = new Map();
    const typeOf = id => closet().types.find(type => type.id === id) || null;
    const fold = text => String(text).replace(/\s+/g, ' ').trim().toLocaleLowerCase();
    const chosen = () => typeOf(kit.filter());

    function show(next, focus) {
        mode = next; needle = ''; before.clear();
        if (next === 'new' || next === 'edit') { const type = next === 'edit' ? chosen() : null; draft.name = type?.name || ''; draft.about = type?.about || ''; }
        kit.render();
        if (focus) kit.focus(focus);
    }
    const toggle = (name, focus) => mode === name ? show('') : show(name, focus);

    function keep(id) {
        const words = { name: draft.name.replace(/\s+/g, ' ').trim(), about: draft.about.trim() };
        if (!words.name) return;
        if (ROW.includes(fold(words.name))) { say('«' + words.name + '» в этом ряду уже есть. Выбери другое название.', true); return; }
        const same = outfitTypes(closet()).find(([other, name]) => other !== id && fold(name) === fold(words.name));
        if (same) {
            // A usual category without outfits is not on the row, so there is nothing to show yet.
            const seen = isOwnType(same[0]) || kit.count(same[0]);
            say('Категория «' + same[1] + '» уже есть' + (id ? '. Назови эту по-другому.' : seen ? ', вот она.' : ' среди готовых. Она появится в ряду вместе с первым образом: выбери её в самом образе.'), Boolean(id));
            if (id) return;
            mode = ''; kit.setFilter(seen ? same[0] : 'all'); kit.render(); return;
        }
        mode = '';
        if (id) { Object.assign(typeOf(id), words); save(); say('Категория «' + words.name + '» сохранена.'); return; }
        const made = normalizeType({ id: closetId('kind_'), ...words });
        closet().types.push(made); kit.setFilter(made.id); save();
        say('Категория «' + made.name + '» готова. Повесь в неё фото или отметь готовые образы.');
    }
    function remove(id) {
        const type = typeOf(id); if (!type) return;
        closet().types = closet().types.filter(other => other.id !== id);
        for (const outfit of closet().outfits) if (outfit.type === id) outfit.type = 'other';
        mode = ''; kit.setFilter('all'); save(); say('Категория «' + type.name + '» удалена, образы остались в «' + CLOSET_TYPES.other + '».');
    }

    function drawForm(side, type) {
        const box = el('div', 'spw-kind-form', '', side), field = (label, node, key, value) => { const wrap = el('label', 'spw-field', '', box); el('span', '', label, wrap); node.dataset.key = key; node.value = value; wrap.append(node); return node; };
        el('h3', '', type ? 'Категория «' + type.name + '»' : 'Новая категория', box);
        const name = field('Название', el('input'), 'kind-name', draft.name); name.type = 'text'; name.placeholder = 'Например: Готика';
        const about = field('Объяснение для модели, если нужно', el('textarea'), 'kind-about', draft.about); about.rows = 2; about.placeholder = 'Например: чёрные платья, кружево, корсеты, тяжёлые ботинки';
        el('p', 'spw-hint', 'По названию и объяснению модель сама разложит новые фото. На картинки категория не влияет.', box);
        const acts = el('div', 'spw-actions', '', box), go = control(acts, type ? 'Сохранить' : 'Создать', () => keep(type?.id), { className: 'is-main', key: 'kind-save' });
        const ready = () => { go.disabled = !draft.name.trim(); };
        name.addEventListener('input', () => { draft.name = name.value; ready(); }); about.addEventListener('input', () => { draft.about = about.value; }); ready();
        name.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); keep(type?.id); } });
        control(acts, 'Отмена', () => show('', type ? 'kind-edit' : 'kind-add'), { className: 'is-quiet', key: 'kind-cancel' });
        if (type) { const gone = control(acts, 'Удалить категорию', () => askDelete(gone, { title: 'Удалить «' + type.name + '»?', note: 'Пропадёт только категория. Образы останутся и перейдут в «Другое».', run: () => remove(type.id) }), { glyph: 'bin', className: 'is-danger', key: 'kind-remove' }); }
    }

    /** A tap moves the outfit here or back at once. An outfit has one category; collections are for several. */
    function drawPicker(side, who, all, type) {
        const list = [...all].sort((a, b) => b.createdAt - a.createdAt), bar = el('div', 'spw-bar', '', side), grid = el('div', 'spw-move-grid spw-rail spw-pick');
        el('p', 'spw-hint', 'Отметь образы для «' + type.name + '». У образа одна категория, новая заменит прежнюю.', bar);
        if (list.length > 11 || needle) kit.searchField(bar, needle, value => { needle = value; fill(); });
        side.append(grid);
        const fill = () => {
            const words = needle.trim().toLocaleLowerCase();
            grid.replaceChildren();
            for (const { id } of list.filter(outfit => !words || kit.wordsOf(outfit).includes(words))) {
                const outfit = kit.find(id), cell = el('div', 'spw-move-cell', '', grid), card = el('button', 'spw-move-card', '', cell), src = outfitPicture(outfit, who), photo = el('span', 'spw-photo', '', card);
                card.type = 'button'; card.dataset.key = 'kind-pick-' + id;
                if (src) { picture(photo, src); zoomable(cell, outfit.name, () => picturesOf(outfit), src, { corner: true, key: 'pick-zoom-' + id }); } else tag(photo, outfit);
                el('span', 'spw-mark', '', card).append(icon('check'));
                el('strong', '', outfit.name, card);
                const where = el('small', 'spw-kind-now', '', card);
                const draw = () => { const live = kit.find(id), on = live?.type === type.id; card.setAttribute('aria-pressed', String(on)); where.textContent = live && !on && live.type !== 'other' ? typeName(closet(), live.type) : ''; };
                card.addEventListener('click', () => {
                    const live = kit.find(id);
                    if (!live || !typeOf(type.id)) return;
                    if (live.type === type.id) { const old = before.get(id); live.type = old && outfitTypes(closet()).some(([other]) => other === old) ? old : 'other'; }
                    else { before.set(id, live.type); live.type = type.id; }
                    draw(); kit.recount(); kit.saveState();
                });
                draw();
            }
            if (!grid.childElementCount) el('p', 'spw-hint spw-nothing', 'Ничего не нашлось.', grid);
        };
        fill();
    }

    return {
        /** The button at the end of the row of categories. */
        adder(row) {
            control(row, 'Категория', () => toggle('new', 'kind-name'), { glyph: 'plus', className: 'spw-kind-own is-quiet', key: 'kind-add', title: 'Своя категория: готика, фэнтези, купальники, что угодно' }).setAttribute('aria-expanded', String(mode === 'new'));
        },
        picking: all => mode === 'pick' && Boolean(chosen()) && all.length > 0,
        /** What stands between the row and the rail. true: the rail is not needed now. */
        draw(side, who, all) {
            const type = chosen();
            if (mode === 'new') { drawForm(side, null); return false; }
            if (!type) { mode = ''; return false; }
            if (mode === 'edit') { drawForm(side, type); return false; }
            const line = el('div', 'spw-kind-line', '', side), picking = mode === 'pick' && all.length > 0;
            if (!picking) el('span', 'spw-hint', type.about ? 'Для модели: «' + type.about + '»' : 'Модель знает только название. Можно объяснить подробнее.', line);
            const acts = el('div', 'spw-actions', '', line);
            if (all.length) control(acts, picking ? 'Готово' : 'Выбрать образы', () => toggle('pick'), { glyph: picking ? 'check' : 'hanger', className: picking ? 'is-main' : 'is-quiet', key: 'kind-pick' });
            if (!picking) control(acts, 'Изменить категорию', () => show('edit', 'kind-name'), { glyph: 'pencil', className: 'is-quiet', key: 'kind-edit' });
            if (picking) drawPicker(side, who, all, type);
            return picking;
        },
        /** Another category or tab: an unfinished form does not follow there. */
        reset() { mode = ''; needle = ''; before.clear(); },
    };
}
