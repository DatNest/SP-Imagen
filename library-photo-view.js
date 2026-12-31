// The photo strip of a library card and the list of what a model has seen on that photo.
// Only the view: the library window decides what is stored and when.
import { waitingView } from './waiting-view.js';
import { libraryPhoto } from './library-photo.js';
import { UNDER_CLOTHES, isKnown, knownLines, lineOf } from './appearance-photo.js';

const GLYPHS = {
    frame: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M6.500 18.500c.8-2.800 2.800-4.200 5.500-4.200s4.700 1.400 5.500 4.200"/>',
    eye: '<path d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
    down: '<path d="m6 9.5 6 6 6-6"/>',
    pencil: '<path d="m4 20 1.200-4.600L15.800 4.800a1.700 1.700 0 0 1 2.400 0l1 1a1.700 1.700 0 0 1 0 2.400L8.600 18.800z"/><path d="m13.500 7 3.500 3.500"/>',
    check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
};
function glyph(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
    svg.innerHTML = GLYPHS[name];
    return svg;
}

/** Why the tick will or will not help right now. */
export function artistNote(target, { shown = false, portraits = false } = {}) {
    if (!target?.kind) return 'Сейчас рисует ' + ({ novelai: 'NovelAI', naistera: 'NAISTERA' }[target?.provider] || target?.model || 'сервис') + ': фото он не принимает, поэтому важно описание. Галочка сработает с nano banana или ChatGPT.';
    if (shown) return 'Фото уходит сервису картинок вместе с описанием, чтобы лицо было узнаваемым. Запрос может стоить немного дороже.';
    return portraits ? 'Сейчас вместо этого фото уходит аватар: в гардеробе включён «Портрет героя».' : 'Сейчас художник рисует только по описанию.';
}

/**
 * state(): { entry, job } where job is null or { stage: 'looking' | 'ready' | 'failed', error }.
 * act: { choose(file), avatar(), remove, show(on), describe, stop, open, zoom, artist(), portraits() }
 */
export function createPhotoStrip({ ui, parent, state, act }) {
    const { el, button, clear } = ui, root = el('section', undefined, parent, 'ness-photo');
    root.setAttribute('aria-label', 'Фото персонажа');
    const picker = el('input', undefined, root);
    picker.type = 'file'; picker.accept = 'image/*'; picker.hidden = true;
    picker.onchange = () => { const file = picker.files?.[0]; picker.value = ''; if (file) act.choose(file); };
    const body = el('div', undefined, root, 'ness-photo-body');
    const files = event => [...(event.dataTransfer?.types || [])].includes('Files');
    root.addEventListener('dragover', event => { if (files(event)) { event.preventDefault(); root.dataset.over = 'true'; } });
    root.addEventListener('dragleave', () => delete root.dataset.over);
    root.addEventListener('drop', event => {
        delete root.dataset.over;
        if (!files(event)) return;
        // Any file dropped here stays here: Tavern would take a JSON for a character card to import.
        event.preventDefault(); event.stopPropagation();
        const file = [...(event.dataTransfer?.files || [])].find(item => item.type.startsWith('image/'));
        if (file) act.choose(file);
    });
    // On a phone a card that is already described needs its height for the text.
    let folded = Boolean(libraryPhoto(state().entry) && String(state().entry.base || '').trim());
    function render() {
        const focused = root.contains(document.activeElement) ? document.activeElement.dataset.act : '';
        clear(body);
        const { entry, job, saving } = state(), photo = libraryPhoto(entry), looking = job?.stage === 'looking';
        // While the card has no avatar, and later while a portrait is being drawn or waits to be seen: that news opens the folded strip.
        const avatar = looking ? null : act.avatar?.();
        root.dataset.empty = String(!photo);
        root.dataset.folded = String(Boolean(photo && folded && !job && !saving && !avatar?.news));
        const add = (label, name, action, variant = 'quiet') => { const node = button(label, row, action, variant); node.dataset.act = name; return node; };
        const fold = photo ? button('', body, () => { folded = !folded; render(); }, 'quiet ness-photo-fold') : null;
        if (fold) { fold.dataset.act = 'fold'; fold.append(glyph('down')); fold.setAttribute('aria-expanded', String(root.dataset.folded !== 'true')); fold.setAttribute('aria-label', 'Фото: показать кнопки'); }
        const frame = button('', body, () => photo ? act.zoom() : picker.click(), 'quiet ness-photo-frame');
        frame.dataset.act = 'frame';
        frame.setAttribute('aria-label', photo ? 'Открыть фото' : 'Добавить фото'); frame.title = frame.getAttribute('aria-label');
        if (photo) {
            const image = el('img', undefined, frame); image.alt = ''; image.decoding = 'async';
            image.onerror = () => { image.replaceWith(glyph('frame')); frame.disabled = true; if (note.isConnected) note.textContent = 'Файл фото пропал с диска. Выбери его заново.'; };
            image.src = '/' + photo;
            // The magnifier walks over the thumbnail; the words and the stop button stand beside it.
            if (looking) frame.append(waitingView(document, { kind: 'see-person', photo: '/' + photo, since: job.since }).node);
        } else frame.append(glyph('frame'));
        const copy = el('div', undefined, body, 'ness-photo-copy');
        el('strong', photo ? 'Фото этой версии' : 'Фото персонажа', copy);
        const note = el('small', saving ? 'Сохраняю фото…' : looking ? 'Модель смотрит на фото…' : job?.stage === 'failed' ? job.error : job?.stage === 'ready' ? 'Описание готово. Выбери, что взять в карточку.' : photo ? 'По нему можно записать внешность.' : 'Модель опишет по нему внешность, а художник увидит лицо.', copy);
        note.setAttribute('role', 'status');
        if (job?.stage === 'failed') note.dataset.error = 'true';
        const row = el('div', undefined, copy, 'ness-photo-actions');
        if (looking) add('Остановить', 'stop', act.stop);
        else if (!photo) add('Добавить фото', 'choose', () => picker.click(), 'primary');
        if (photo && !looking) {
            if (job?.stage === 'ready') add('Посмотреть описание', 'open', act.open, 'primary');
            else { const see = add('Описать по фото', 'describe', act.describe, 'primary'); see.prepend(glyph('eye')); see.title = 'Один запрос к модели, которая смотрит на фото в гардеробе'; }
            add('Заменить', 'choose', () => picker.click());
            add('Убрать', 'remove', act.remove);
        }
        if (avatar) { const node = add(avatar.label, 'avatar', avatar.open); node.prepend(glyph('pencil')); node.title = 'Художник нарисует лицо по внешности из карточки'; }
        for (const node of row.children) node.disabled = Boolean(saving);
        if (photo) {
            const label = el('label', undefined, copy, 'ness-photo-show'), box = el('input', undefined, label);
            box.type = 'checkbox'; box.checked = entry.libraryPhotoShown === true; box.dataset.act = 'show';
            const words = el('span', undefined, label);
            el('b', 'Показывать художнику как образец', words);
            const why = el('small', artistNote(act.artist(), { shown: box.checked, portraits: act.portraits() }), words);
            box.onchange = () => { act.show(box.checked); why.textContent = artistNote(act.artist(), { shown: box.checked, portraits: act.portraits() }); };
        }
        if (focused) (body.querySelector('[data-act="' + focused + '"]') || body.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
    }
    render();
    return { root, render };
}

/** The picked lines go to `add(items, format, subject)` or `version(items, format, subject, name)`. */
/** A new version starts empty, so it also needs what the old one already says about the same face. */
export const forNewVersion = (items, chosen, known) => items.filter(item => chosen.has(item.id) || (item.on && isKnown(known, item)));
export function openAppearanceChoice({ dialog, seen, entry, format, labels, add, version, again }) {
    const { el, button, clear, input, body, actions } = dialog, known = knownLines(entry), written = Boolean(String(entry.base || '').trim());
    dialog.box.classList.add('ness-seen');
    const chosen = new Set(seen.items.filter(item => item.on && !isKnown(known, item)).map(item => item.id));
    let subject = !String(entry.subject || '').trim() && Boolean(seen.subject), naming = false;
    const top = el('div', undefined, body, 'ness-seen-top');
    const ways = el('div', undefined, top, 'ness-seen-ways');
    ways.setAttribute('role', 'group'); ways.setAttribute('aria-label', 'Как записать');
    const kinds = [['tags', 'Теги', 'для NovelAI'], ['prose', 'Текст', 'для nano banana и ChatGPT']].map(([id, title, who]) => {
        const node = button('', ways, () => { format = id; paint(); }, 'quiet');
        el('b', title, node); el('small', who, node);
        return [id, node];
    });
    const had = seen.items.filter(item => isKnown(known, item)).length, nothingNew = Boolean(had) && !chosen.size;
    el('p', nothingNew ? 'Всё главное с этого фото уже есть в карточке.' : written ? 'В карточке уже есть описание, оно не изменится: новое добавится следом. Если это другой образ, лучше возьми «Новой версией».' : 'Нажми на то, что не нужно. Теги сами разложатся по ракурсам.', top, 'ness-note');
    const groups = el('div', undefined, body, 'ness-seen-groups'), chips = [];
    for (const section of new Set(seen.items.map(item => item.section))) {
        const items = seen.items.filter(item => item.section === section), group = el('section', undefined, groups, 'ness-seen-group');
        const head = el('div', undefined, group, 'ness-seen-head');
        el('h5', section, head);
        const all = button('', head, () => { const free = items.filter(item => !isKnown(known, item)), full = free.every(item => chosen.has(item.id)); for (const item of free) if (full) chosen.delete(item.id); else chosen.add(item.id); paint(); }, 'quiet ness-seen-all');
        if (section === UNDER_CLOTHES) el('small', 'Попадёт на картинку, только когда это место открыто', head);
        const row = el('div', undefined, group, 'ness-seen-chips');
        for (const item of items) {
            const chip = button('', row, () => { if (!chosen.delete(item.id)) chosen.add(item.id); paint(); }, 'quiet ness-seen-chip');
            const mark = el('i', undefined, chip); mark.append(glyph('check'));
            const words = el('span', undefined, chip);
            if (item.ru) el('b', item.ru, words);
            const text = el('small', '', words); text.lang = 'en';
            if (isKnown(known, item)) { chip.disabled = true; chip.dataset.known = 'true'; if (!item.ru) el('b', 'уже в карточке', words); else el('em', 'уже в карточке', words); }
            chips.push([item, chip, text]);
        }
        chips.push([null, all, items]);
    }
    let kind = null;
    if (seen.subject) {
        const label = el('label', undefined, groups, 'ness-photo-show'); kind = el('input', undefined, label);
        kind.type = 'checkbox'; kind.checked = subject; kind.onchange = () => { subject = kind.checked; };
        const words = el('span', undefined, label);
        el('b', 'Тип для промпта: ' + seen.subject, words);
        el('small', String(entry.subject || '').trim() ? 'Сейчас в карточке: ' + entry.subject : 'По нему художник понимает, кого рисовать', words);
    }
    const more = el('details', undefined, body, 'ness-section');
    el('summary', 'Модель ошиблась? Подскажи и посмотри ещё раз', more);
    const hint = input(''); hint.placeholder = 'Например: глаза зелёные, шрам на левой щеке'; hint.setAttribute('aria-label', 'Подсказка для модели'); more.append(hint);
    button('Посмотреть ещё раз · 1 запрос', more, () => { const text = hint.value.trim(); dialog.finish(); again(text); });

    const count = el('span', '', actions, 'ness-seen-count'); count.setAttribute('role', 'status');
    const title = input(''); title.placeholder = 'Название версии'; title.setAttribute('aria-label', 'Название версии'); title.hidden = true; actions.append(title);
    title.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); fork.click(); } };
    const picked = () => seen.items.filter(item => chosen.has(item.id));
    const kindOf = () => subject ? seen.subject : '';
    const fork = written ? button('Новой версией', actions, () => {
        if (!naming) { naming = true; title.hidden = false; title.value = freeLabel(labels); paint(); title.focus(); title.select(); return; }
        const name = title.value.trim(), taken = labels.some(label => label.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
        if (!name || taken) { count.textContent = taken ? 'Такая версия уже есть' : 'Впиши название'; title.focus(); return; }
        const items = forNewVersion(seen.items, chosen, known); dialog.finish(); version(items, format, kindOf(), name);
    }) : null;
    const go = button('Добавить в карточку', actions, () => { const items = picked(); dialog.finish(); add(items, format, kindOf()); }, 'primary');
    function paint() {
        for (const [id, node] of kinds) node.setAttribute('aria-pressed', String(id === format));
        for (const [item, node, extra] of chips) {
            if (item) { node.setAttribute('aria-pressed', String(chosen.has(item.id))); extra.textContent = lineOf(item, format); continue; }
            const free = extra.filter(row => !isKnown(known, row));
            node.hidden = free.length < 2; node.textContent = free.every(row => chosen.has(row.id)) ? 'Снять все' : 'Взять все';
        }
        count.textContent = 'Выбрано ' + chosen.size + ' из ' + (seen.items.length - had) + (had ? ' · уже есть ' + had : '');
        go.disabled = !chosen.size; go.hidden = naming;
        if (fork) { fork.disabled = !forNewVersion(seen.items, chosen, known).length; fork.textContent = naming ? 'Создать версию' : 'Новой версией'; }
    }
    paint();
}
export function freeLabel(labels, wanted = 'По фото') {
    const taken = new Set(labels.map(label => label.trim().toLocaleLowerCase()));
    let name = wanted;
    for (let n = 2; taken.has(name.toLocaleLowerCase()); n++) name = wanted + ' ' + n;
    return name;
}
