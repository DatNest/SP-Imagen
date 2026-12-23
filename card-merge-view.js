// "Дополнить карточку": what comes from outside, piece by piece, next to what the card already has.
// Only the view, the same for the library, for the move and for prompts. Nothing is saved here.
import { BARE, comparePieces } from './card-merge.js';
import { UNDER_CLOTHES } from './appearance-photo.js';
import { libraryPhoto } from './library-photo.js';
import { resolveLibraryEntry, versionEntries } from './library-versions.js';

const HINTS = { [UNDER_CLOTHES]: 'Попадёт на картинку, только когда это место открыто', [BARE]: 'Попадёт на картинку, только когда тело открыто' };

/**
 * record: the card; items: from cardPieces(); aliases: names that are free; photo: a picture to show, '' when there is none.
 * Returns { root, value(): { version, items, aliases, photo }, size(): how much is ticked, offered(): how much is new at all }.
 */
export function createPiecePicker({ parent, record, items, aliases = [], photo = '', version = 'main', onChange = () => {} }) {
    const make = (tag, className, text, host) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; host?.append(node); return node; };
    const root = make('div', 'spi-merge', '', parent);
    root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Что добавить в карточку');
    const versions = versionEntries(record), names = new Set(aliases);
    let rows = [], chosen = new Set(), face = false, wanted = true, chips = [];

    if (versions.length > 1) {
        const label = make('label', 'spi-merge-version', '', root); make('span', '', 'В какую версию', label);
        const pick = make('select', '', '', label);
        for (const item of versions) { const option = make('option', '', item.label, pick); option.value = item.id; }
        pick.value = version; if (pick.selectedIndex < 0) pick.value = version = 'main';
        pick.addEventListener('change', () => { version = pick.value; draw(); onChange(); });
    } else version = 'main';
    const count = make('p', 'spi-merge-count', '', root), body = make('div', 'spi-merge-groups', '', root);
    count.setAttribute('role', 'status');

    function chip(host, title, note, on, toggle) {
        const node = make('button', 'spi-merge-chip', '', host); node.type = 'button';
        make('i', '', '✓', node).setAttribute('aria-hidden', 'true');
        const words = make('span', '', '', node); make('b', '', title, words); if (note) make('small', '', note, words);
        node.addEventListener('click', () => { toggle(); paint(); onChange(); });
        chips.push([node, on]);
        return node;
    }
    function group(title, hint, list) {
        const box = make('section', 'spi-merge-group', '', body), head = make('div', 'spi-merge-head', '', box);
        make('h5', '', title, head);
        if (list.length > 1) {
            const all = make('button', 'spi-merge-all', '', head); all.type = 'button';
            const full = () => list.every(item => chosen.has(item.id));
            all.addEventListener('click', () => { const off = full(); for (const item of list) if (off) chosen.delete(item.id); else chosen.add(item.id); paint(); onChange(); });
            chips.push([all, full, true]);
        }
        if (hint) make('small', '', hint, box);
        return make('div', 'spi-merge-chips', '', box);
    }
    function draw() {
        const entry = resolveLibraryEntry(record, version);
        rows = comparePieces(items, entry, record.base); chosen = new Set(rows.filter(item => item.on).map(item => item.id));
        face = Boolean(photo) && !libraryPhoto(entry); chips = []; body.replaceChildren();
        const fresh = rows.filter(item => !item.known), known = rows.filter(item => item.known);
        if (face) {
            const node = chip(group('Фото', '', []), 'Взять фото', 'в карточке его пока нет', () => wanted, () => { wanted = !wanted; });
            const image = make('img', '', ''); image.alt = ''; image.src = /^data:/.test(photo) ? photo : '/' + photo; image.addEventListener('error', () => image.remove(), { once: true });
            node.querySelector('i').after(image);
        }
        for (const section of new Set(fresh.map(item => item.section))) {
            const list = fresh.filter(item => item.section === section), host = group(section, HINTS[section], list);
            for (const item of list) chip(host, item.tag, item.near ? 'похоже на «' + item.near + '»' : '', () => chosen.has(item.id), () => { if (!chosen.delete(item.id)) chosen.add(item.id); });
        }
        if (aliases.length) {
            const host = group('Другие имена', 'По ним персонаж узнаётся в чате', []);
            for (const name of aliases) chip(host, name, '', () => names.has(name), () => { if (!names.delete(name)) names.add(name); });
        }
        if (known.length) {
            const box = make('details', 'spi-merge-known', '', body); make('summary', '', 'Уже есть в карточке · ' + known.length, box);
            make('p', '', known.map(item => item.tag).join(', '), box);
        }
        paint();
    }
    const size = () => chosen.size + aliases.filter(name => names.has(name)).length + (face && wanted ? 1 : 0);
    const offeredCount = () => rows.filter(item => !item.known).length + aliases.length + (face ? 1 : 0);
    function paint() {
        for (const [node, on, all] of chips) if (all) node.textContent = on() ? 'Снять все' : 'Взять все'; else node.setAttribute('aria-pressed', String(on()));
        const fresh = rows.filter(item => !item.known), near = fresh.filter(item => item.near).length, offered = offeredCount();
        count.textContent = !offered ? 'Нового нет: всё это в карточке уже есть.' : 'Добавится ' + size() + ' из ' + offered + (near ? '. Похожее на то, что уже есть, не отмечено: ' + near : '') + '.';
    }
    draw();
    return { root, size, offered: offeredCount, value: () => ({ version, items: rows.filter(item => chosen.has(item.id)), aliases: aliases.filter(name => names.has(name)), photo: face && wanted }) };
}
