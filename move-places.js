// Two tabs of "Переезд в SP": places, and the image packs that lie in the database of the browser.
import { control, el, icon, plural } from './wardrobe-window.js';
import { importedPlaces, freeWords, placesHere } from './places-import.js';
import { readPackPicture } from './packs-import.js';
import { isSomebody, personKey } from './people-import.js';
import { nameless } from './wardrobe-import.js';

const placeWord = n => plural(n, 'место', 'места', 'мест');

/** A card to be ticked: the same one for people, places and pictures. Returns { cell, node }. */
export function moveCard(parent, { name, title = name, note = '', closed = false, fill, press }) {
    const cell = el('div', 'spw-move-cell', '', parent), node = el('button', 'spw-move-card', '', cell); node.type = 'button'; node.title = title; node.disabled = closed;
    fill(el('span', 'spw-photo', '', node));
    el('span', 'spw-mark', '', node).append(icon('check'));
    el('strong', '', name, node); if (note) el('small', '', note, node);
    if (!closed) node.addEventListener('click', press);
    return { cell, node };
}

/** The end of every move: what has come, what has not, and what to do next. */
function outcome({ body, foot, close }, kit, { title, ok, notes = [], failed = [] }) {
    body.replaceChildren(); foot.replaceChildren(); body.scrollTop = 0;
    const box = el('div', 'spw-move-now', '', body);
    box.append(icon(ok ? 'check' : 'cross')); el('strong', '', title, box);
    for (const note of notes.filter(Boolean)) el('p', 'spw-hint', note, box);
    kit.lostList(box, failed);
    control(foot, 'Готово', () => close(), { key: 'move-done' }).focus({ preventScroll: true });
}

/**
 * Puts places here one after another. list: [{ id, name, words, about, load }], `load` gives a Blob or null.
 * What has arrived stays even when the rest is stopped. `all`: the marks of everything shown, they stop being news once a move is over.
 */
async function movePlaces(host, kit, list, all = []) {
    const { body, foot } = host, controller = new AbortController(), run = { moved: 0, lost: 0, mute: 0, failed: [], stopped: '' };
    host.stop = () => controller.abort();
    body.replaceChildren(); foot.replaceChildren(); body.scrollTop = 0;
    const box = el('div', 'spw-move-now', '', body), label = el('strong', 'spw-move-count', '', box), bar = el('progress', '', '', box);
    bar.max = list.length; bar.value = 0; bar.setAttribute('aria-label', 'Перенос');
    control(foot, 'Остановить', () => controller.abort(), { className: 'is-quiet', key: 'places-stop' }).focus({ preventScroll: true });
    let broken = 0;
    for (const [index, item] of list.entries()) {
        if (controller.signal.aborted) { run.stopped = 'Остановлено, остальное осталось там.'; break; }
        label.textContent = 'Переношу места: ' + (index + 1) + ' из ' + list.length;
        try {
            let blob = null;
            if (item.load) try { blob = await item.load(controller.signal); }
            catch (error) { if (controller.signal.aborted) continue; if (!item.about) throw Object.assign(Error('картинка не открылась'), { picture: true }); run.lost++; }
            await kit.places.take({ name: item.name, words: freeWords(item, kit.places.list()), about: item.about, from: item.id, blob });
            run.moved++; if (!item.about) run.mute++; broken = 0;
            kit.remember('places', [item.id]);
        } catch (error) {
            run.failed.push(item.name + ': ' + String(error?.message || error));
            if (!error?.picture && ++broken >= 3) { run.stopped = 'Таверна не сохраняет файлы, остальное не переношу.'; break; }
        }
        bar.value = index + 1;
    }
    if (controller.signal.aborted && run.moved + run.failed.length < list.length) run.stopped = 'Остановлено, остальное осталось там.';
    if (run.moved && !run.stopped) kit.remember('seen', all);
    host.stop = () => {};
    kit.saveState();
    if (!host.alive()) return;
    outcome(host, kit, {
        ok: run.moved > 0, title: run.moved ? 'Теперь здесь ' + plural(run.moved, 'новое место', 'новых места', 'новых мест') : 'Ничего не перенеслось', failed: run.failed,
        notes: [run.stopped, run.lost && 'Без картинки, только с описанием: ' + run.lost + '. Файл пропал или повреждён.',
            run.moved && 'Место узнаётся в постах по словам. Проверить их и дописать свои можно в меню SP Imagen → «Места».',
            run.mute && 'Без описания: ' + run.mute + '. ' + (kit.places.takesPictures() ? 'Художник увидит только картинку.' : 'Картинку места твой художник не берёт, поэтому впиши там пару слов в «Что здесь есть».')],
    });
}

export function placesPart(host, kit) {
    const { body, foot } = host, found = importedPlaces(kit.everything()), hereAs = placesHere(kit.places.list()), moved = new Set(kit.memory().places), chosen = new Set(), cards = new Map();
    // The same record of a book may have become a person already.
    const people = new Set(kit.memory().people.map(id => String(id).split(':').at(-1)));
    const state = new Map(found.map(place => [place.id, hereAs(place) || (moved.has(place.id) ? 'before' : place.maybe && people.has(place.id.split(':').at(-1)) ? 'person' : '')]));
    const open = found.filter(place => state.get(place.id) !== 'moved');
    let alive = true; host.stop = () => {}; host.alive = () => alive;
    const leave = () => { alive = false; host.stop(); };
    if (!found.length) { kit.nothing(body, 'places'); return { leave }; }
    for (const place of open) if (!place.maybe && !state.get(place.id)) chosen.add(place.id);
    el('p', 'spw-hint', 'Скопирую название, картинку и описание. В других расширениях всё останется как было.', body);
    const NOTE = { moved: 'уже здесь', named: 'такое место уже есть', before: 'уже переносили', person: 'забрано как персонаж' };
    const group = (title, list, hint) => {
        if (!list.length) return;
        const box = el('section', 'spw-move-group', '', body), head = el('div', 'spw-move-head', '', box), free = list.filter(place => state.get(place.id) !== 'moved');
        el('h3', '', title, head);
        if (free.length > 1) control(head, 'Выбрать все', () => { const full = free.every(place => chosen.has(place.id)); for (const { id } of free) if (full) chosen.delete(id); else chosen.add(id); paint(); }, { className: 'is-quiet' });
        if (hint) el('p', 'spw-hint', hint, box);
        const grid = el('div', 'spw-move-grid', '', box), pictures = list.filter(place => place.image).map(place => ({ src: kit.shown(place.image), label: place.name }));
        for (const place of list) {
            const { cell, node } = moveCard(grid, {
                name: place.name, title: place.about || place.name, closed: state.get(place.id) === 'moved', note: [place.about ? '' : 'без описания', NOTE[state.get(place.id)] || place.source].filter(Boolean).join(' · '),
                fill: photo => { if (place.image) kit.thumb(photo, place.image); else el('i', '', place.about.slice(0, 90), el('span', 'spw-tag', '', photo)); },
                press: () => { if (!chosen.delete(place.id)) chosen.add(place.id); paint(); },
            });
            if (place.image) kit.zoom(cell, place.name, pictures, kit.shown(place.image));
            if (state.get(place.id) !== 'moved') cards.set(place.id, node);
        }
    };
    let go = null;
    const paint = () => {
        for (const [id, node] of cards) node.setAttribute('aria-pressed', String(chosen.has(id)));
        if (!go) return;
        go.querySelector('span').textContent = chosen.size ? 'Перенести ' + placeWord(chosen.size) : 'Ничего не выбрано'; go.disabled = !chosen.size;
    };
    group('Места', found.filter(place => !place.maybe));
    group('Записи из лорбуков и списков', found.filter(place => place.maybe), 'Люди, места и вещи лежат там вперемешку. Отметь здесь только места, а людей забери на вкладке «Персонажи».');
    if (open.length) go = control(foot, 'Перенести', () => {
        const list = open.filter(place => chosen.has(place.id)).map(place => ({ ...place, load: place.image ? signal => kit.fetchPicture(place.image, signal) : null }));
        host.run(movePlaces(host, kit, list, found.map(place => place.id)));
    }, { glyph: 'bag', className: 'is-main', key: 'places-go' });
    else el('p', 'spw-hint', 'Всё, что там есть, уже перенесено.', body);
    paint();
    return { leave };
}

// Image packs ------------------------------------------------------------------

const GOALS = [['outfits', 'Наряды'], ['hair', 'Причёски'], ['places', 'Места'], ['people', 'Персонажи']];

/** packs: { list, failed }. The pictures have no words, so the player says what they are. */
export function packsPart(host, kit) {
    const { body, foot, packs, say } = host, chosen = new Set(), cards = new Map(), urls = [], here = new Set([...kit.wardrobe.here(), ...kit.places.list().map(place => place.from), ...kit.memory().packs]);
    let alive = true; host.stop = () => {}; host.alive = () => alive;
    const leave = () => { alive = false; host.stop(); for (const url of urls) URL.revokeObjectURL(url); };
    if (packs.failed) {
        const box = el('div', 'spw-move-now', '', body); box.append(icon('cross'));
        el('strong', '', 'Наборы картинок прочитать не получилось', box);
        el('p', 'spw-hint', 'notsosillynotsoimages хранит их в базе браузера, и забрать их оттуда надёжно трудно. Скачай нужные картинки там и добавь их сюда вручную: в гардероб, в места или в карточку персонажа.', box);
        el('p', 'spw-hint', 'Ответ браузера: ' + packs.failed, box);
        return { leave };
    }
    el('p', 'spw-hint', 'Наборы из notsosillynotsoimages. Они лежат в этом браузере, поэтому с другого устройства их не видно. Выбери, что на картинках, и отметь нужные.', body);
    const what = el('div', 'spw-move-goal', '', body);
    const everyone = packs.list.flatMap(pack => pack.items.map(item => ({ ...item, pack: pack.name })));
    let first = null;
    packs.list.forEach((pack, at) => {
        const fold = el('details', 'spw-prompt spw-move-rail', '', body), head = el('summary', '', '', fold), inside = el('div', 'spw-move-inside', '', fold);
        el('span', '', pack.name, head); el('small', '', plural(pack.items.length, 'картинка', 'картинки', 'картинок'), head);
        const fill = () => {
            if (inside.childNodes.length) return;
            if (pack.items.length > 1) control(inside, 'Выбрать все', () => { const full = pack.items.every(item => chosen.has(item.id)); for (const { id } of pack.items) if (full) chosen.delete(id); else chosen.add(id); paint(); }, { className: 'is-quiet' });
            const grid = el('div', 'spw-move-grid', '', inside);
            for (const item of pack.items) cards.set(item.id, moveCard(grid, {
                name: item.name || 'Без названия', note: here.has(item.from) ? 'уже забирали' : '',
                fill: photo => { if (!item.thumb) { el('span', 'spw-lost', 'Нет миниатюры', photo); return; } const image = el('img', '', '', photo); image.alt = ''; image.decoding = 'async'; urls.push(image.src = URL.createObjectURL(item.thumb)); },
                press: () => { if (!chosen.delete(item.id)) chosen.add(item.id); paint(); },
            }).node);
            paint();
        };
        fold.addEventListener('toggle', () => { if (fold.open) fill(); });
        if (!at) first = () => { fill(); fold.open = true; };
    });
    const row = el('div', 'spw-source-pick spw-move-tabs', '', null), owner = el('label', 'spw-field', '', null), who = el('select', '', '', null);
    let goal = 'outfits', go = null;
    el('strong', '', 'Что на картинках', what); what.append(row, owner);
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Что на картинках');
    for (const [key, label] of GOALS) control(row, label, () => { goal = key; paint(); }, { key: 'goal-' + key }).dataset.goal = key;
    el('span', '', 'Кому', owner); owner.append(who); who.dataset.key = 'pack-owner';
    for (const [key, name] of [['', 'Общие, для всех'], ...host.people.map(person => [person.key, person.name])]) { const option = el('option', '', name, who); option.value = key; }
    const note = el('p', 'spw-hint', '', what);
    const picked = () => everyone.filter(item => chosen.has(item.id));
    /** A card needs a name, and "IMG_2041" is not one. */
    const unnamed = list => list.filter(item => nameless(item.name) || !isSomebody(item.name));
    function paint() {
        for (const [id, node] of cards) node.setAttribute('aria-pressed', String(chosen.has(id)));
        for (const node of row.children) node.setAttribute('aria-pressed', String(node.dataset.goal === goal));
        owner.hidden = !['outfits', 'hair'].includes(goal);
        const list = picked(), bad = goal === 'people' ? unnamed(list).length : 0;
        note.textContent = goal === 'people' ? bad ? 'Имя карточке даёт название картинки. Без имени отмечено: ' + bad + '. Переименуй их в наборе или сними отметку.' : 'Имя карточке даёт название картинки. Дальше откроются «Персонажи»: внешность опишет модель, это один запрос на каждого.'
            : goal === 'places' ? 'Места можно будет описать словами в меню SP Imagen → «Места».' : goal === 'hair' ? 'Причёски лягут на косметический столик. Описать их сможет модель, по одному запросу.' : 'Сначала повиснут только фото. Разобрать их на вещи сможет модель, по одному запросу.';
        if (!go) return;
        go.querySelector('span').textContent = !list.length ? 'Ничего не выбрано' : goal === 'people' ? 'Дальше: ' + plural(list.length, 'персонаж', 'персонажа', 'персонажей') : 'Забрать ' + plural(list.length, 'картинку', 'картинки', 'картинок');
        go.disabled = !list.length || bad > 0;
    }
    async function toPeople(list) {
        const guests = [], failed = [];
        go.disabled = true; say('Читаю картинки…');
        for (const item of list) try {
            const url = URL.createObjectURL(await readPackPicture(item.id));
            guests.push({ key: personKey(item.name), name: item.name, aliases: [], role: 'character', sources: ['notsosillynotsoimages'], maybe: false, looks: [{ id: item.from, label: item.pack, image: url, text: '' }] });
        } catch (error) { failed.push(item.name); }
        // Left meanwhile: nobody will ask for these pictures.
        if (!alive || !guests.length) { for (const guest of guests) URL.revokeObjectURL(guest.looks[0].image); if (alive) { say('Картинки не прочитались: ' + failed.join(', '), true); paint(); } return; }
        host.go('people', guests);
        if (failed.length) say('Не прочитались: ' + failed.join(', '), true);
    }
    go = control(foot, 'Забрать', () => {
        const list = picked();
        if (goal === 'people') { void toPeople(list); return; }
        if (goal === 'places') { host.run(movePlaces(host, kit, list.map(item => ({ id: item.from, name: nameless(item.name) ? item.pack : item.name, words: nameless(item.name) ? [] : [item.name], about: '', load: () => readPackPicture(item.id) })))); return; }
        if (kit.wardrobe.busy()) { say('Подожди: предыдущий перенос ещё идёт.', true); return; }
        const room = kit.wardrobe.room();
        if (goal === 'outfits' && list.length > room) { say('Места в гардеробе хватит на ' + Math.max(0, room) + '. Отмечено: ' + list.length + '.', true); return; }
        const person = host.people.find(item => item.key === who.value) || null;
        kit.wardrobe.take(list.map(item => ({ item: { name: nameless(item.name) ? '' : item.name, from: item.from, text: '', load: () => readPackPicture(item.id), ...(goal === 'hair' ? { hair: true } : {}) }, person })));
        host.go('outfits');
    }, { glyph: 'bag', className: 'is-main', key: 'packs-go' });
    first?.(); paint();
    return { leave };
}
