// «Копии стилей»: the same styles are cleaned in one press, and of the almost the same ones the player chooses what goes.
// Every group is a tree: the original on top, the copies or the similar ones are its branches.
// What a copy is, is decided in style-copies.js. The deleted ones can be brought back while the window is open.
import { SETTING_NAMES, closestLeft, dropStyles, findCopies, markTags, pinnedStyles, spareCopies } from './style-copies.js';
import { freedStylePictures, stylePicture, styleFace } from './style-pictures.js';

const forms = (n, one, few, many) => { const ten = n % 10, hundred = n % 100; return n + ' ' + (ten === 1 && hundred !== 11 ? one : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many); };
export const stylesWord = n => forms(n, 'стиль', 'стиля', 'стилей');
const make = (tag, className = '', text = '', parent = null) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; parent?.append(node); return node; };
const press = (label, className, parent, action) => { const node = make('button', 'menu_button ' + className, label, parent); node.type = 'button'; node.addEventListener('click', action); return node; };
/** The group is built anew around another original: the cards slide to their new places instead of jumping there. */
function regrow(card, build) {
    const tops = () => new Map([...card.querySelectorAll('[data-spc]')].map(node => [node.dataset.spc, [node, node.getBoundingClientRect().top]])), before = tops();
    build();
    // The new original may have gone up past the edge. A card that is still moving stands in its old place for the scroll, so this comes first.
    const root = card.querySelector('.spc-root'); root.focus({ preventScroll: true });
    const box = card.closest('.spi-dialog'), { top, bottom } = root.getBoundingClientRect(), ceiling = box.querySelector('.spi-dialog-head').getBoundingClientRect().bottom + 8, floor = box.querySelector('.spc-foot').getBoundingClientRect().top - 8;
    if (top < ceiling || bottom > floor) box.scrollTop += top - ceiling;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [id, [node, top]] of tops()) { const from = before.get(id)?.[1]; if (from !== undefined && Math.abs(from - top) > 1 && Math.abs(from - top) < innerHeight) node.animate?.([{ transform: 'translateY(' + (from - top) + 'px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,0,0,1)' }); }
}
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };

/**
 * settings() is the live state; `labels` name the values of the settings; saved() is called after every change;
 * dropFiles(paths) deletes pictures nobody shows any more; zoom(node, id) opens the picture of a style.
 */
export function createStyleCopies({ shell, settings, labels = {}, saved, dropFiles, zoom }) {
    const value = (key, raw) => raw === undefined || raw === '' ? 'не задано' : raw === true ? 'включён' : raw === false ? 'выключен' : key === 'seed' && raw === -1 ? 'случайный' : labels[key]?.[raw] || String(raw);

    /** The button over the list of styles: it says at once whether there is anything to clean. */
    function line(styles) {
        const node = make('button', 'menu_button spi-copies-line'), text = make('span', '', 'Почистить копии', node), found = make('b', '', '', node);
        node.type = 'button'; node.setAttribute('aria-haspopup', 'dialog');
        node.addEventListener('click', open);
        const refresh = () => { const all = styles(), spare = spareCopies(all); node.hidden = all.length < 2; found.hidden = !spare; put(found, spare ? 'лишних: ' + spare : ''); };
        refresh();
        return { node, refresh, text };
    }

    let shown = false;
    function open() {
        if (shown) return;
        shown = true;
        const { dialog, closed } = shell('SP Imagen · Копии стилей', 'spi-copies', { back: true });
        const room = make('div', 'spc-room', '', dialog), foot = make('div', 'spi-dialog-actions spc-foot', '', dialog);
        const sum = make('p', 'spc-sum', '', foot), go = press('', 'spi-primary spc-go', foot, () => clean());
        sum.setAttribute('role', 'status');
        const kept = new Map(), left = new Set(), gone = new Set(), chosen = new Set(), known = settings().novelai.styles.slice();
        let found, sync = () => {}, seen = '', back = null;
        const mark = () => { const { novelai } = settings(); return JSON.stringify([novelai.activeStyleId, novelai.styles.map(({ id, name, value: text, picture, preset }) => [id, name, text, picture, preset])]); };
        const styles = () => settings().novelai.styles;

        /** Which styles go now: { id: the one that stays instead }. */
        function plan() {
            const out = new Map(), drops = key => gone.has(key), keeps = group => kept.get(group.key) || group.keep;
            for (const group of found.copies) if (!drops(group.key) && !left.has(group.key)) for (const style of group.members) if (style.id !== keeps(group)) out.set(style.id, keeps(group));
            for (const family of found.families) for (const member of family.members) if (drops(member.key)) {
                const near = closestLeft(member, family, item => !drops(item.key)), heir = found.copies.find(group => group.members.some(style => style.id === near)), stays = heir ? keeps(heir) : near;
                for (const style of found.copies.find(group => group.key === member.key)?.members || [member.style]) out.set(style.id, stays);
            }
            return out;
        }

        function draw(note = '') {
            const { novelai, closet } = settings(), held = pinnedStyles(closet);
            seen = mark(); found = findCopies(novelai.styles, { active: novelai.activeStyleId, pinned: held, chosen });
            const redraws = [], repaints = [];
            room.replaceChildren();
            if (note) {
                const done = make('div', 'spc-done', '', room); make('p', '', note, done);
                if (back) press('Вернуть', 'spc-back', done, () => restore());
            }
            const faceOf = (style, className = 'spc-face') => {
                const face = styleFace(document, style); face.classList.add(className);
                if (!stylePicture(style) || !zoom) return face;
                const node = make('button', 'spc-zoom'); node.type = 'button'; node.title = 'Посмотреть крупно'; node.setAttribute('aria-label', 'Посмотреть картинку стиля «' + style.name + '» крупно');
                node.append(face); node.addEventListener('click', event => { event.preventDefault(); zoom(node, style.id); });
                return node;
            };
            const badges = (style, parent) => {
                if (style.id === novelai.activeStyleId) make('small', 'spc-badge is-on', 'включён сейчас', parent);
                if (held[style.id]) make('small', 'spc-badge', 'закреплён: ' + held[style.id].join(', ').toLocaleLowerCase('ru'), parent);
            };
            const whole = (parent, style, keys = new Set()) => {
                const fold = make('details', 'spc-tags', '', parent); make('summary', '', 'Показать все теги', fold); const text = make('p', '', '', fold);
                const fill = () => { if (!fold.open || text.childNodes.length) return; for (const part of markTags(style.value, keys)) make(part.mark ? 'mark' : 'span', '', part.text, text); if (!text.childNodes.length) text.textContent = 'Тегов нет.'; };
                fold.addEventListener('toggle', fill);
                return { get open() { return fold.open; }, set open(on) { fold.open = on; fill(); } };
            };
            /** The original on top and a list for its branches under it. */
            const tree = card => { const node = make('div', 'spc-tree', '', card), root = make('div', 'spc-root', '', node), list = make('ol', 'spc-branches', '', node); root.tabIndex = -1; return { root, branch: () => make('li', 'spc-branch', '', list) }; };
            /** The original takes the focus after a change, and the screen reader says what it is. */
            const named = (root, style) => { root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Оригинал: ' + style.name); return root; };
            const crown = parent => make('small', 'spc-crown', 'Оригинал', parent);
            const lead = (parent, style, action) => { const node = press('Сделать оригиналом', 'spc-lead', parent, action); node.setAttribute('aria-label', 'Сделать оригиналом: ' + style.name); return node; };

            if (!found.copies.length && !found.families.length) {
                const calm = make('div', 'spc-empty', '', room);
                make('strong', '', 'Копий нет', calm);
                make('span', '', novelai.styles.length > 1 ? 'Проверено: ' + stylesWord(novelai.styles.length) + ', все разные.' : 'Сравнивать пока не с чем.', calm);
                foot.hidden = true; sync = () => {};
                return;
            }
            foot.hidden = false;

            // All styles as cards on the table: those that go sink out of the row.
            const deck = make('div', 'spc-deck', '', room); deck.setAttribute('aria-hidden', 'true');
            const cards = new Map(novelai.styles.map(style => { const face = styleFace(document, style); face.title = style.name; deck.append(face); return [style.id, face]; }));

            if (found.copies.length) {
                const part = make('section', 'spc-part', '', room);
                make('h3', '', 'Точь-в-точь одинаковые', part);
                make('p', 'spc-hint', 'Теги, негатив и настройки совпадают. Оригинал останется, копии на ветках уйдут. Если копия включена, закреплена за миниатюрами или картинка есть только у неё, всё это перейдёт к оригиналу.', part);
                for (const group of found.copies) {
                    const card = make('article', 'spc-set', '', part), trunk = make('div', '', '', card), under = make('div', 'spc-under', '', card);
                    let rows = [];
                    const paint = () => {
                        const stays = kept.get(group.key) || group.keep, first = group.members.find(style => style.id === stays);
                        trunk.replaceChildren(); rows = [];
                        const { root, branch } = tree(trunk);
                        for (const style of [first, ...group.members.filter(style => style !== first)]) {
                            const row = style === first ? named(root, style) : branch(), line = make('div', 'spc-name', '', row), words = make('span', 'spc-words');
                            row.dataset.spc = style.id; line.append(faceOf(style), words);
                            if (style === first) crown(words);
                            make('strong', '', style.name, words); badges(style, words);
                            const fate = make('em', '', '', line);
                            const turn = style === first ? null : lead(line, style, () => { regrow(trunk, () => { kept.set(group.key, style.id); paint(); for (const repaint of repaints) repaint(); sync(); }); });
                            rows.push({ style, row, fate, turn });
                        }
                    };
                    paint();
                    const skip = make('label', 'spc-skip', '', under), box = make('input', '', '', skip); box.type = 'checkbox';
                    make('span', '', 'Оставить все', skip);
                    box.addEventListener('change', () => { if (box.checked) left.add(group.key); else left.delete(group.key); sync(); });
                    const note = make('p', 'spc-hint', 'Уйдут все: так отмечено ниже.', under);
                    whole(card, group.members[0]);
                    redraws.push(out => {
                        const dropped = gone.has(group.key);
                        box.checked = left.has(group.key); box.disabled = dropped; note.hidden = !dropped;
                        for (const { style, row, fate, turn } of rows) { const off = out.has(style.id); row.classList.toggle('is-gone', off); put(fate, off ? 'уйдёт' : 'останется'); if (turn) turn.hidden = dropped || box.checked; }
                    });
                }
            }

            if (found.families.length) {
                const part = make('section', 'spc-part', '', room);
                make('h3', '', 'Почти одинаковые', part);
                make('p', 'spc-hint', 'Сверху оригинал, на ветках похожие: у каждого видно, чем он от оригинала отличается. Сами не удалятся, отметь лишнее.', part);
                found.families.forEach((_, at) => {
                    const card = make('article', 'spc-family', '', part), trunk = make('div', '', '', card), warn = make('p', 'spc-warn', 'Отмечены все: такого стиля не останется совсем.', card);
                    let rows = [];
                    const paint = () => {
                        const family = found.families[at], open = new Set(rows.filter(row => row.fold.open).map(row => row.member.key));
                        trunk.replaceChildren(); rows = [];
                        const { root, branch } = tree(trunk);
                        for (const member of family.members) {
                            // Of several identical ones the card shows their original.
                            const group = found.copies.find(item => item.key === member.key), style = group ? group.members.find(item => item.id === (kept.get(group.key) || group.keep)) : member.style;
                            const one = member.original ? named(root, style) : branch(), head = make('div', 'spc-head', '', one), words = make('span', 'spc-words');
                            one.classList.add('spc-one'); one.dataset.spc = member.key; head.append(faceOf(style), words);
                            if (member.original) crown(words);
                            make('strong', '', style.name, words); badges(style, words);
                            const what = make('div', 'spc-what', '', one), chip = (text, kind, before = '', after = '') => { const node = make('span', 'spc-chip ' + kind, '', what); if (before) make('small', '', before, node); if (text) make('b', '', text, node); if (after) make('small', '', after, node); };
                            const heavy = member.weights.flatMap(({ tag, was }) => [tag, was]);
                            for (const tag of member.extra) if (!heavy.includes(tag)) chip(tag.text, 'is-more', 'добавлено ');
                            for (const { tag, was } of member.weights) chip(tag.text, 'is-more', 'другой вес: ', ', у оригинала ' + was.text);
                            for (const tag of member.missing) if (!heavy.includes(tag)) chip(tag.text, 'is-less', 'нет ');
                            if (member.order) chip('', 'is-set', 'другой порядок тегов');
                            for (const tag of member.negative.extra) chip(tag.text, 'is-more', 'в негативе добавлено ');
                            for (const tag of member.negative.missing) chip(tag.text, 'is-less', 'в негативе нет ');
                            for (const { key, value: raw, was } of member.settings) chip(value(key, raw), 'is-set', SETTING_NAMES[key] + ': ', ', у оригинала ' + value(key, was));
                            if (member.negative.order) chip('', 'is-set', 'в негативе другой порядок тегов');
                            if (member.written) chip('', 'is-set', 'теги те же, записаны иначе');
                            const marked = member.original ? family.members.flatMap(item => item.missing) : member.extra;
                            const fold = whole(one, style, new Set(marked.map(tag => tag.key))); if (open.has(member.key)) fold.open = true;
                            if (member.twins) make('p', 'spc-hint', 'Есть ещё ' + forms(member.twins, 'точная копия', 'точные копии', 'точных копий') + '. Удалишь этот, исчезнут все.', one);
                            const acts = make('div', 'spc-acts', '', one);
                            if (!member.original) lead(acts, style, () => {
                                regrow(trunk, () => { for (const item of family.members) chosen.delete(item.key); chosen.add(member.key); found.families[at] = family.around(member.key); paint(); sync(); });
                            });
                            const act = press('', 'spc-drop', acts, () => { if (gone.has(member.key)) gone.delete(member.key); else gone.add(member.key); sync(); });
                            rows.push({ member, style, one, act, fold });
                        }
                    };
                    paint(); repaints.push(paint);
                    redraws.push(() => {
                        for (const { member, style, one, act } of rows) {
                            const off = gone.has(member.key);
                            one.classList.toggle('is-gone', off); act.setAttribute('aria-pressed', String(off)); put(act, off ? 'Не удалять' : 'Удалить этот');
                            act.setAttribute('aria-label', act.textContent + ': ' + style.name);
                        }
                        warn.hidden = !rows.every(({ member }) => gone.has(member.key));
                    });
                });
            }

            sync = () => {
                const out = plan(), all = novelai.styles.length;
                for (const redraw of redraws) redraw(out);
                for (const [id, face] of cards) face.classList.toggle('is-gone', out.has(id));
                put(sum, out.size ? 'Сейчас ' + stylesWord(all) + ', останется ' + (all - out.size) + '.' : 'Ничего не отмечено.');
                put(go, out.size ? 'Удалить ' + stylesWord(out.size) : 'Удалять нечего'); go.disabled = !out.size;
            };
            sync();
        }

        /** Choices that no longer mean anything are forgotten together with the list they were made in. */
        const forget = () => { kept.clear(); left.clear(); gone.clear(); chosen.clear(); };
        const top = () => { dialog.scrollTop = 0; dialog.tabIndex = -1; dialog.focus({ preventScroll: true }); };
        function clean() {
            // The button ✦, an import or the other window may have changed something meanwhile.
            if (mark() !== seen) { forget(); back = null; draw('Стили успели измениться, поэтому ничего не удалено. Посмотри ещё раз.'); top(); return; }
            const out = plan(), state = settings(); if (!out.size) return;
            back = dropStyles(state.novelai, state.closet, out);
            saved(); gone.clear(); kept.clear();
            draw((out.size % 10 === 1 && out.size % 100 !== 11 ? 'Готово: удалён ' : 'Готово: удалено ') + stylesWord(out.size) + ', осталось ' + state.novelai.styles.length + '.'); top();
        }
        function restore() {
            const state = settings(), n = back.styles.length;
            back.undo(state.novelai, state.closet); back = null;
            saved(); forget(); draw('Вернулось на место: ' + stylesWord(n) + '.'); top();
        }
        draw();
        void closed.then(() => { shown = false; const spare = freedStylePictures(known, styles()); if (spare.length) void dropFiles(spare); });
    }
    return { line, open };
}
