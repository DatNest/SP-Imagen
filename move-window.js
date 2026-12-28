// "Переезд в SP": outfits, people, places and styles of other picture extensions in one window.
// Everything is copied. The other extensions are only read, nothing there changes.
import { waitingView } from './waiting-view.js';
import { control, el, icon, pictureSet, plural, zoomButton } from './wardrobe-window.js';
import { IMAGEN_KEY, freshStyles, importedNegatives, importedPeople, importedStyles, ownerOf, plain, sameStyle, textFormat } from './people-import.js';
import { importedPlaces, placesHere } from './places-import.js';
import { readPacks } from './packs-import.js';
import { packsPart, placesPart } from './move-places.js';
import { negativesPart } from './move-negatives.js';
import { stylePicture } from './style-pictures.js';
import { cardsOf, newcomers, otherNames, putPeople, whoMark } from './move-people.js';
import { cardPieces, newAliases } from './card-merge.js';
import { createPiecePicker } from './card-merge-view.js';
import { personEntry } from './prompt-import.js';
import { normalizeCharacterName } from './character-identity.js';
import { addAppearance, sameTag } from './appearance-photo.js';
import { libraryPhoto } from './library-photo.js';
import { untilStopped } from './operation-timeout.js';

const MAX_MARKS = 4000;
const PARTS = [['outfits', 'Наряды'], ['people', 'Персонажи'], ['places', 'Места'], ['styles', 'Стили']];
/** Only for those who have them: they lie in the browser, not in the settings. */
const PACKS = ['packs', 'Картинки'];
const NOTHING = {
    people: ['Персонажей из других расширений здесь нет', 'Смотрю референсы в SillyWardrobe, sillyimages, notsosillynotsoimages, SLAY Images и BB Comic Forge этой Таверны.'],
    places: ['Мест из других расширений здесь нет', 'Смотрю места SLAY Images, лорбуки и списки референсов SillyWardrobe и sillyimages этой Таверны.'],
    styles: ['Стилей из других расширений здесь нет', 'Смотрю сохранённые стили в SillyWardrobe, sillyimages, notsosillynotsoimages, SLAY Images и BB Comic Forge этой Таверны.'],
};
const NO_PLACES = { list: () => [], take: async () => {}, takesPictures: () => false };

/**
 * wardrobe: the part of the wardrobe that moves outfits; library: { peek, open, save, newId };
 * photos: { prepare, store, drop, describe, format }; places: { list, take, takesPictures };
 * styles: { list, compose, add, picture, negatives, setNegatives }.
 */
export function createMover({ shell, theme, getState, saveState, getContext, wardrobe, library, photos, styles, places = NO_PLACES, onMoved = () => {}, viewImage = () => {} }) {
    let opened = false, part = 'outfits', offered = null;
    const memory = () => {
        const state = getState(), saved = state.moveIn && typeof state.moveIn === 'object' && !Array.isArray(state.moveIn) ? state.moveIn : state.moveIn = {};
        for (const key of ['people', 'styles', 'places', 'packs']) if (!Array.isArray(saved[key])) saved[key] = [];
        if (!saved.settled || typeof saved.settled !== 'object') saved.settled = {};
        // Settled means the cross of the menu. Earlier the first move set it too, and whatever appeared later looked lost: that is undone once.
        if (!Array.isArray(saved.seen)) { saved.seen = []; for (const key of ['people', 'styles']) if (saved[key].length) delete saved.settled[key]; }
        // The cross of an earlier version knew nothing about places, but it meant everything.
        if (saved.settled.people && saved.settled.styles) saved.settled.places ??= true;
        return saved;
    };
    const remember = (key, ids) => { const saved = memory(); saved[key] = [...new Set([...saved[key], ...ids])].slice(-MAX_MARKS); };
    const everything = () => getContext()?.extensionSettings || {};
    const foundPeople = () => {
        const st = getContext();
        const characters = Object.fromEntries((Array.isArray(st?.characters) ? st.characters : []).filter(item => item?.avatar && item.name).map(item => [item.avatar, item.name]));
        return importedPeople(everything(), { characters, personas: st?.powerUserSettings?.personas || {}, persona: st?.name1 || '' });
    };
    const freshOf = found => freshStyles(found.map(styles.compose), styles.list());

    /** What is worth a line in the main menu. null: nothing new, or the user has already decided. */
    function offer() {
        // The menu asks on every step of the focus. The answer does not change that often.
        if (offered && Date.now() - offered.at < 4000 && offered.data === library.peek()) return offered.value;
        const value = lookForNews();
        offered = { at: Date.now(), data: library.peek(), value };
        return value;
    }
    function lookForNews() {
        const saved = memory(), counts = { outfits: 0, hair: 0, people: 0, places: 0, styles: 0 }, seen = key => new Set([...saved[key], ...saved.seen]);
        // A broken setting of a foreign extension must not break our menu.
        const count = (key, get) => { try { counts[key] = get(); } catch (error) { console.warn('SP Imagen: ' + key + ' of other extensions are unreadable', error); } };
        count('outfits', () => { const left = wardrobe.left() || {}; counts.hair = left.hair || 0; return left.clothes || 0; });
        if (!saved.settled.people) count('people', () => newcomers(foundPeople(), library.peek(), seen('people')).length);
        if (!saved.settled.places) count('places', () => freshPlaces(seen('places')).length);
        if (!saved.settled.styles) count('styles', () => { const known = seen('styles'); return freshOf(importedStyles(everything()).filter(style => !style.piece && !known.has(style.id))).length; });
        const words = [counts.outfits && plural(counts.outfits, 'наряд', 'наряда', 'нарядов'), counts.hair && plural(counts.hair, 'причёска', 'причёски', 'причёсок'), counts.people && plural(counts.people, 'персонаж', 'персонажа', 'персонажей'), counts.places && plural(counts.places, 'место', 'места', 'мест'), counts.styles && plural(counts.styles, 'стиль', 'стиля', 'стилей')].filter(Boolean);
        return words.length ? { text: words.join(', '), part: counts.hair ? 'outfits' : PARTS.find(([key]) => counts[key])[0] } : null;
    }
    function forget() { offered = null; memory().settled = { people: true, places: true, styles: true }; wardrobe.settle(); saveState(); }

    /** Places nobody has to think about: not the mixed lists, not what is here already. */
    const freshPlaces = known => { const here = placesHere(places.list()); return importedPlaces(everything()).filter(place => !place.maybe && !known.has(place.id) && !here(place)); };

    /** The menu opens the window without naming a tab: photos the user has just stopped, then the news its line promises, then what is left to sort or to take, then whatever is there at all. */
    function bestPart() {
        const ask = get => { try { return Boolean(get()); } catch { return false; } }; // unreadable records are explained inside the window
        if (ask(() => wardrobe.halted())) return 'outfits';
        const news = offer()?.part;
        if (news) return news;
        const saved = memory(), free = [
            ['outfits', () => wardrobe.rest() || wardrobe.found()],
            ['people', () => newcomers(foundPeople(), library.peek(), new Set(saved.people)).length],
            ['places', () => freshPlaces(new Set(saved.places)).length],
            ['styles', () => freshOf(importedStyles(everything()).filter(style => !style.piece && !saved.styles.includes(style.id))).length],
        ], there = [['outfits', () => wardrobe.any()], ['people', () => foundPeople().length], ['places', () => importedPlaces(everything()).length], ['styles', () => importedStyles(everything()).length || importedNegatives(everything()).length]];
        return [...free, ...there].find(([, get]) => ask(get))?.[0] || '';
    }

    async function open(options = {}) {
        if (opened) return;
        opened = true;
        let toWardrobe = false;
        try {
            const { dialog, close, closed } = shell('Переезд в SP', 'spi-wardrobe spi-wardrobe-move', { back: true });
            theme(dialog);
            dialog.parentElement?.classList.add('spi-over-library'); // the library is a window of its own, above all the others
            const tabs = el('div', 'spw-source-pick spw-move-tabs', '', dialog), body = el('div', 'spw-move', '', dialog);
            tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Что перенести');
            const status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
            const foot = el('div', 'spw-actions spw-foot', '', dialog);
            const say = (text, error = false) => { status.textContent = text; status.classList.toggle('is-error', error); };
            let people = [], current = null, running = null, alive = true;
            const kit = { wardrobe, places, styles, shell, theme, memory, remember, saveState, everything, nothing, thumb, shown, lostList, fetchPicture,
                zoom: (cell, name, pictures, src) => zoomButton(cell, name, anchor => { const set = pictureSet(pictures, src); viewImage(anchor, set.items[set.start].src, set.items[set.start].label, set); }, { corner: true }) };
            const host = { packs: { list: [], failed: '' }, go: (next, guests) => show(next, guests), body, foot, dialog, close, say, toWardrobe: () => { toWardrobe = true; close(); }, get people() { return people; }, run: job => { running = job; paintTabs(); void job.finally(() => { running = null; if (alive) paintTabs(); }); }, repaint: () => paintTabs() };
            const drawn = { outfits: () => wardrobe.part({ ...host, people }), people: guests => peoplePart(host, guests), places: () => placesPart(host, kit), styles: () => stylesPart(host, kit), packs: () => packsPart(host, kit) };
            const paintTabs = () => { for (const node of tabs.children) { node.setAttribute('aria-pressed', String(node.dataset.part === part)); node.disabled = Boolean(running); } };
            const show = (next, guests = []) => { part = next; current?.leave(); body.replaceChildren(); foot.replaceChildren(); say(''); body.scrollTop = 0;
                try { current = drawn[part](guests); }
                catch (error) { console.warn('SP Imagen: ' + part + ' of other extensions are unreadable', error); current = { leave() {} }; body.replaceChildren(); foot.replaceChildren(); say('Записи другого расширения повреждены, прочитать их не получилось.', true); }
                paintTabs();
            };
            const addTab = ([key, label]) => { const node = control(tabs, label, () => { if (part !== key) show(key); }, { key: 'part-' + key }); node.dataset.part = key; };
            PARTS.forEach(addTab);
            const best = PARTS.some(([key]) => key === options.part) ? options.part : bestPart();
            part = best || 'outfits';
            void closed.then(() => { alive = false; current?.leave(); });
            paintTabs();
            // The packs lie in the database of the browser: their tab comes when they are read, and nobody waits for it.
            const imagen = everything()[IMAGEN_KEY], packs = (async () => {
                try { if (plain(imagen)) host.packs.list = await readPacks(); }
                // A message is only for those who may have packs at all.
                catch (error) { console.warn('SP Imagen: image packs are unreadable', error); if (ownerOf(imagen, everything()) === 'notso') host.packs.failed = String(error?.message || error); }
                if (alive && (host.packs.list.length || host.packs.failed)) { addTab(PACKS); paintTabs(); }
            })();
            let unread = '';
            try { people = await wardrobe.people(); } catch (error) { unread = 'Библиотека не прочиталась: ' + String(error?.message || error); }
            // Nothing in the settings: then the packs are all there may be.
            if (alive && !best) { if (plain(imagen)) say('Смотрю наборы картинок в этом браузере…'); await packs; if (host.packs.list.length && !current) part = PACKS[0]; }
            if (alive && !current) show(part);
            if (alive && unread) say(unread, true);
            await closed;
            // The library is written once, at the very end: whoever opened this window must see the finished one.
            await running?.catch(() => {});
        } finally { opened = false; offered = null; onMoved(); }
        // Requests have started: the place where they can be stopped opens by itself.
        if (toWardrobe) await wardrobe.queue({ above: options.overLibrary === true });
    }

    function nothing(body, key) {
        const box = el('div', 'spw-move-now', '', body);
        box.append(icon({ styles: 'brush', places: 'picture' }[key] || 'eye'));
        el('strong', '', NOTHING[key][0], box); el('p', 'spw-hint', NOTHING[key][1], box);
    }
    const shown = src => /^(?:data|blob):/.test(src) ? src : '/' + src;
    async function fetchPicture(src, signal) {
        const answer = await fetch(shown(src), { credentials: 'same-origin', signal });
        if (!answer.ok) throw Error('файл фото не найден');
        return await answer.blob();
    }
    function thumb(parent, src) {
        const image = el('img', '', '', parent); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async'; image.src = shown(src);
        image.addEventListener('error', () => image.replaceWith(el('span', 'spw-lost', 'Файл фото не найден')), { once: true });
    }

    // People -------------------------------------------------------------------

    /** `guests`: people out of image packs, their pictures are blobs. Whoever is known from the settings gets them as one more look. */
    function withGuests(found, guests) {
        const all = [...found];
        for (const guest of guests) {
            const known = all.findIndex(person => person.key === guest.key);
            if (known < 0) all.push(guest); else all[known] = { ...all[known], maybe: false, looks: [...all[known].looks, ...guest.looks] };
        }
        return all;
    }
    function peoplePart(host, guests = []) {
        const visitors = new Set(guests.flatMap(guest => guest.looks.map(look => look.id)));
        const { body, foot, close } = host, found = withGuests(foundPeople(), guests), data = library.peek(), moved = new Set(memory().people);
        const fresh = [], known = [], chosen = new Set(), ways = new Map(), cards = new Map(), pickers = new Map();
        let left = false, format = photos.format();
        const isMoved = look => moved.has(look.id), wasHere = person => moved.has(whoMark(person)), homes = cardsOf(data, found);
        for (const person of found) {
            const card = homes.get(person.key);
            if (card) {
                const names = newAliases(person.aliases, card.entry, otherNames(data, card, found.filter(other => other !== person)));
                if (names.length || person.looks.some(look => !isMoved(look))) known.push({ person, card, names });
            }
            // Renamed or deleted here after the move: offered, but never chosen for the user a second time.
            else { fresh.push(person); if (!person.maybe && !wasHere(person)) for (const look of person.looks) if ((look.text || visitors.has(look.id)) && !isMoved(look)) chosen.add(look.id); }
        }
        // The same record of a book may have become a place already.
        const asPlace = new Set([...memory().places, ...places.list().map(place => place.from)].filter(Boolean).map(id => String(id).split(':').at(-1)));
        const needs = look => !look.text;
        const grid = (parent, list) => {
            const box = el('div', 'spw-move-grid', '', parent);
            for (const person of list) for (const look of person.looks) {
                const cell = el('div', 'spw-move-cell', '', box), node = el('button', 'spw-move-card', '', cell); node.type = 'button'; node.title = look.text || person.name;
                const photo = el('span', 'spw-photo', '', node);
                if (look.image) zoomButton(cell, person.name, anchor => {
                    const set = pictureSet(list.flatMap(other => other.looks.filter(one => one.image).map(one => ({ src: shown(one.image), label: other.name + (one.label ? ' · ' + one.label : '') }))), shown(look.image));
                    viewImage(anchor, set.items[set.start].src, set.items[set.start].label, set);
                }, { corner: true });
                if (look.image) thumb(photo, look.image); else el('i', '', look.text.slice(0, 90), el('span', 'spw-tag', '', photo));
                el('span', 'spw-mark', '', node).append(icon('check'));
                el('strong', '', person.name, node);
                el('small', '', [look.label || (person.looks.length > 1 ? 'образ ' + (person.looks.indexOf(look) + 1) : ''), needs(look) ? 'без описания · 1 запрос' : person.sources[0], isMoved(look) || wasHere(person) ? 'уже переносили' : person.maybe && asPlace.has(look.id.split(':').at(-1)) ? 'забрано как место' : ''].filter(Boolean).join(' · '), node);
                cards.set(look.id, node);
                node.addEventListener('click', () => { if (!chosen.delete(look.id)) chosen.add(look.id); paint(); });
            }
        };
        const group = (title, list, hint) => {
            if (!list.length) return;
            const box = el('section', 'spw-move-group', '', body), head = el('div', 'spw-move-head', '', box);
            el('h3', '', title, head);
            const ids = list.flatMap(person => person.looks.filter(look => look.text).map(look => look.id));
            if (ids.length > 1) control(head, 'Все с описанием', () => { const full = ids.every(id => chosen.has(id)); for (const id of ids) if (full) chosen.delete(id); else chosen.add(id); paint(); }, { className: 'is-quiet' });
            if (hint) el('p', 'spw-hint', hint, box);
            grid(box, list);
        };
        /** Every description of this person in pieces, intimate details apart. */
        const piecesOf = person => {
            const seen = new Set();
            return person.looks.filter(look => look.text && !isMoved(look)).flatMap((look, index) => cardPieces({ ...personEntry({ name: person.name, description: look.text }).entry, appearanceFormat: textFormat(look.text) }, 'l' + index))
                .filter(item => { const key = sameTag(item.tag); return !seen.has(key) && seen.add(key); });
        };
        const waysOf = ({ person, card, names }) => {
            const free = person.looks.filter(look => !isMoved(look)), image = free.find(look => look.image), text = free.find(look => look.text), options = [['', 'Не трогать', null]];
            if (text || names.length) options.push(['more', 'Дополнить карточку', text || image || person.looks[0]]);
            if (image && !libraryPhoto(card.entry)) options.push(['photo', 'Только фото', image]);
            if (text) options.push(['version', 'Новой версией', text]);
            else if (image) options.push(['version', 'Новой версией · 1 запрос', image]);
            return options;
        };
        const picked = () => [
            ...fresh.flatMap(person => person.looks.filter(look => chosen.has(look.id)).map(look => ({ person, look, way: 'card' }))),
            ...known.flatMap(item => {
                const way = ways.get(item.person.key), look = waysOf(item).find(([id]) => id === way)?.[2], picker = pickers.get(item.person.key);
                if (!way || !look) return [];
                if (way !== 'more') return [{ person: item.person, look, way: way === 'photo' ? 'photo' : 'card' }];
                if (!picker?.size()) return [];
                const free = item.person.looks.filter(look => !isMoved(look)), add = picker.value(), face = add.photo ? free.find(look => look.image) : null;
                // A look without words has given nothing yet unless its photo is taken.
                return [{ person: item.person, look: face || { id: look.id, label: '', image: '', text: look.text || ' ' }, way: 'more', add: { ...add, looks: free.filter(look => look.text || look === face).map(look => look.id) } }];
            }),
        ];
        const asks = list => list.filter(({ look, way }) => way === 'card' && needs(look)).length;
        let go = null, note = null, formatRow = null, pauseRow = null;
        function paint() {
            if (!go) return;
            for (const [id, node] of cards) node.setAttribute('aria-pressed', String(chosen.has(id)));
            const list = picked(), requests = asks(list);
            go.querySelector('span').textContent = list.length ? 'Перенести: ' + list.length + (requests ? ' · ' + plural(requests, 'запрос', 'запроса', 'запросов') : '') : 'Ничего не выбрано';
            go.disabled = !list.length;
            note.textContent = requests ? 'Запросы пойдут модели, которая смотрит на фото в гардеробе.' : '';
            formatRow.hidden = !requests; pauseRow.holder.hidden = requests < 2; pauseRow.tell();
        }
        function choice() {
            if (!fresh.length && !known.length) { nothing(body, 'people'); return; }
            el('p', 'spw-hint', 'Скопирую имена, фото и описания в библиотеку. В готовых карточках ничего не сотру, в других расширениях всё останется как было.', body);
            group('Новые карточки', fresh.filter(person => !person.maybe));
            if (known.length) {
                const box = el('section', 'spw-move-group', '', body);
                el('h3', '', 'Уже есть в библиотеке', el('div', 'spw-move-head', '', box));
                el('p', 'spw-hint', '«Дополнить карточку» покажет, чего в ней не хватает: повторы уйдут сами, лишнее можно снять.', box);
                for (const item of known) {
                    const holder = el('div', 'spw-move-known', '', box), row = el('label', 'spw-move-row', '', holder), face = el('span', 'spw-face', '', row), image = item.person.looks.find(look => look.image)?.image;
                    if (image) thumb(face, image); else face.textContent = item.person.name.slice(0, 1).toUpperCase();
                    const copy = el('span', 'spw-move-copy', '', row);
                    el('strong', '', item.person.name, copy); el('small', '', (normalizeCharacterName(item.card.entry.name) === normalizeCharacterName(item.person.name) ? '' : 'Карточка «' + item.card.entry.name + '» · ') + item.person.sources.join(', ') + (item.person.looks.length > 1 ? ' · ' + plural(item.person.looks.length, 'образ', 'образа', 'образов') : ''), copy);
                    const select = el('select', '', '', row); select.setAttribute('aria-label', 'Что сделать: ' + item.person.name);
                    for (const [id, label] of waysOf(item)) { const option = el('option', '', label, select); option.value = id; }
                    select.addEventListener('change', () => {
                        ways.set(item.person.key, select.value);
                        pickers.get(item.person.key)?.root.remove(); pickers.delete(item.person.key);
                        if (select.value === 'more') pickers.set(item.person.key, createPiecePicker({ parent: holder, record: item.card.entry, items: piecesOf(item.person), aliases: item.names, photo: item.person.looks.find(look => look.image && !isMoved(look))?.image || '', onChange: paint }));
                        paint();
                    });
                }
            }
            group('Записи из лорбуков и списков', fresh.filter(person => person.maybe), 'Люди, места и вещи лежат там вперемешку. Отметь здесь только людей, а места забери на вкладке «Места».');
            formatRow = el('label', 'spw-field', '', body); el('span', '', 'Как описать тех, у кого есть только фото', formatRow);
            const kind = el('select', '', '', formatRow);
            for (const [id, label] of [['tags', 'Тегами, для NovelAI'], ['prose', 'Текстом, для nano banana и ChatGPT']]) { const option = el('option', '', label, kind); option.value = id; }
            kind.value = format; kind.addEventListener('change', () => { format = kind.value; });
            pauseRow = wardrobe.pauseField(body, () => asks(picked()));
            note = el('span', 'spw-hint spw-move-room', '', foot);
            go = control(foot, 'Перенести', () => { const list = picked(); if (list.length) host.run(work(list)); }, { glyph: 'bag', className: 'is-main', key: 'people-go' });
            paint();
        }
        async function work(list) {
            const controller = new AbortController(), run = { failed: [], lost: 0, stopped: '', done: null }, uploaded = [], ready = [];
            stop = () => controller.abort();
            const box = clean(), label = el('strong', 'spw-move-count', '', box), bar = el('progress', '', '', box); bar.max = list.length; bar.value = 0; bar.setAttribute('aria-label', 'Перенос');
            const seeing = el('div', 'spw-move-look', '', box), rest = el('p', 'spw-hint spw-queue-rest', '', box);
            el('p', 'spw-hint', 'Карточки появятся в библиотеке все сразу, в конце. Если закрыть окно, сохранится то, что уже готово.', box);
            control(foot, 'Остановить', () => controller.abort(), { className: 'is-quiet', key: 'people-stop' });
            let silent = 0, broken = 0;
            for (const [index, { person, look, way, add }] of list.entries()) {
                if (controller.signal.aborted) { run.stopped = 'Остановлено.'; break; }
                label.textContent = 'Переношу персонажей: ' + (index + 1) + ' из ' + list.length;
                const asking = way === 'card' && needs(look);
                if (asking && silent >= 2) { run.failed.push(person.name + ': не описан, модель перестала отвечать'); bar.value = index + 1; continue; }
                try {
                    let photo = '', image = '';
                    if (look.image) {
                        try {
                            image = await photos.prepare(await fetchPicture(look.image, controller.signal));
                        } catch (error) {
                            if (controller.signal.aborted) throw error;
                            if (way === 'photo' || way === 'card' && !look.text || way === 'more' && !add.items.length && !add.aliases.length) throw Error('фото не открылось');
                            run.lost++;
                        }
                    }
                    let entry = null, subject = '';
                    if (asking) {
                        // The model first: a photo of somebody who was not described must not stay on the disk.
                        try {
                            if (wardrobe.looking()) rest.textContent = 'Сначала закончится разбор фото в гардеробе.';
                            const look = () => {
                                rest.textContent = '';
                                if (controller.signal.aborted) return false;
                                seeing.replaceChildren(waitingView(document, { kind: 'see-person', text: 'Смотрю на фото', count: person.name, photo: image }).node);
                                return photos.describe(image, { signal: controller.signal });
                            };
                            const seen = await untilStopped(wardrobe.turns.take(look, {
                                alive: () => !controller.signal.aborted, tick: seconds => { rest.textContent = seconds ? 'Следующий запрос через ' + seconds + ' с' : ''; },
                            }), controller.signal);
                            entry = addAppearance({ base: '' }, seen.items.filter(item => item.on), { format }); subject = seen.subject || '';
                            if (!entry.base) throw Error('на фото не видно внешность');
                            silent = 0;
                        } catch (error) { if (!controller.signal.aborted) silent++; throw error; }
                        finally { seeing.replaceChildren(); }
                    }
                    if (image) {
                        try { photo = await photos.store(image); uploaded.push(photo); broken = 0; }
                        catch (error) { if (++broken >= 2) { run.stopped = 'Таверна не сохраняет файлы, остальное не переношу.'; } throw error; }
                    }
                    ready.push({ person, look, way, entry, photo, subject, add });
                } catch (error) {
                    if (controller.signal.aborted) { run.stopped = 'Остановлено.'; break; }
                    run.failed.push(person.name + (look.label ? ' (' + look.label + ')' : '') + ': ' + String(error?.message || error));
                    if (run.stopped) break;
                }
                bar.value = index + 1;
            }
            try {
                if (ready.length) {
                    label.textContent = 'Сохраняю библиотеку…';
                    const { data: fresh, raw } = await library.open();
                    run.done = putPeople(fresh, ready, library.newId);
                    await library.save(fresh, raw);
                    remember('people', run.done.ids); remember('packs', run.done.ids.filter(id => visitors.has(id)));
                    if (!run.stopped && !run.failed.length) remember('seen', found.map(whoMark)); // the rest was left there on purpose
                    saveState();
                }
            } catch (error) {
                run.done = null; run.stopped = 'Библиотека не сохранилась: ' + String(error?.message || error);
            }
            // A save may fail after the file is already written, so the library itself is asked. No answer: nothing is deleted.
            if (uploaded.length) try {
                const used = JSON.stringify((await library.open()).raw ?? ''), spare = uploaded.filter(path => !used.includes(path));
                if (spare.length) await photos.drop(spare);
            } catch (error) { console.warn('SP Imagen: spare photos are left on the disk', error); }
            stop = () => {}; run.pictures = uploaded.length;
            if (!left) result(run);
        }
        function clean() {
            const focused = host.dialog.contains(document.activeElement);
            go = null; cards.clear(); body.replaceChildren(); foot.replaceChildren(); body.scrollTop = 0;
            const box = el('div', 'spw-move-now', '', body);
            if (focused) requestAnimationFrame(() => { if (!host.dialog.contains(document.activeElement)) foot.querySelector('button')?.focus({ preventScroll: true }); });
            return box;
        }
        function result(run) {
            const box = clean(), done = run.done;
            const parts = done ? [done.cards && plural(done.cards, 'новая карточка', 'новые карточки', 'новых карточек'), done.versions && plural(done.versions, 'новая версия', 'новые версии', 'новых версий'), done.more && plural(done.more, 'дополненная карточка', 'дополненные карточки', 'дополненных карточек'), done.photos && plural(done.photos, 'фото', 'фото', 'фото'), done.names && plural(done.names, 'другое имя', 'других имени', 'других имён')].filter(Boolean) : [];
            box.append(icon(parts.length ? 'check' : 'cross'));
            el('strong', '', parts.length ? 'В библиотеке: ' + parts.join(', ') : 'Ничего не перенеслось', box);
            if (run.stopped) el('p', 'spw-hint', run.stopped, box);
            if (run.lost) el('p', 'spw-hint', 'Без фото, только с описанием: ' + run.lost + '. Файл пропал или повреждён.', box);
            lostList(box, run.failed);
            if (done?.russian) el('p', 'spw-hint', 'Описаний на русском: ' + done.russian + '. Художники лучше понимают английский: открой карточку и нажми «Описать по фото» или переведи текст.', box);
            if (done && run.pictures) el('p', 'spw-hint', 'Фото художнику пока не показываются. Это включается галочкой в карточке.', box);
            control(foot, 'Готово', () => close(), { key: 'people-done' });
        }
        let stop = () => {};
        choice();
        return { leave: () => { left = true; stop(); for (const guest of guests) for (const look of guest.looks) URL.revokeObjectURL(look.image); } };
    }
    function lostList(box, failed) {
        if (!failed.length) return;
        const list = el('ul', 'spw-move-lost', '', box);
        for (const text of failed.slice(0, 6)) el('li', '', text, list);
        if (failed.length > 6) el('li', '', 'и ещё ' + (failed.length - 6), list);
    }

    // Styles -------------------------------------------------------------------

    /** Their pictures come after them, one by one. Returns how many did not. */
    async function dressStyles(list, tell = () => {}, alive = () => true) {
        let lost = 0, done = 0;
        for (const { id, image } of list) {
            if (!alive()) break;
            tell(++done);
            try { await styles.picture(id, await fetchPicture(image)); } catch (error) { console.warn('SP Imagen: the picture of a style is lost', error); lost++; }
        }
        return lost;
    }
    function stylesPart(host, kit) {
        let alive = true;
        const leave = () => { alive = false; };
        const { body, foot, close, say } = host, negatives = importedNegatives(everything()), found = importedStyles(everything()), free = new Set(freshOf(found).map(style => style.id)), before = new Set(memory().styles), chosen = new Set(found.filter(style => free.has(style.id) && !before.has(style.id) && !style.piece).map(style => style.id)), rows = new Map();
        // Under what name a style lives here already: otherwise it looks lost.
        const here = style => { const name = sameStyle(styles.compose(style), styles.list())?.name; return 'уже здесь' + (name && name !== style.name ? ': «' + name + '»' : ''); };
        if (!found.length && !negatives.length) { nothing(body, 'styles'); return { leave }; }
        if (!found.length) { negativesPart(body, negatives, kit); return { leave }; }
        el('p', 'spw-hint', 'Скопирую название, текст и картинку стиля. Выбранный сейчас стиль не поменяется.', body);
        // Styles moved before pictures could be moved, or without one: only the picture is still there.
        const bare = [];
        for (const style of found) if (style.image && !free.has(style.id)) { const own = sameStyle(styles.compose(style), styles.list()); if (own && !stylePicture(own) && !bare.some(item => item.id === own.id)) bare.push({ id: own.id, image: style.image }); }
        if (bare.length) {
            const strip = el('div', 'spw-strip', '', body), text = el('span', '', 'У стилей, которые уже здесь, там есть картинки: ' + bare.length, strip);
            strip.prepend(icon('picture'));
            const take = control(strip, 'Забрать картинки', () => {
                take.disabled = true;
                host.run(dressStyles(bare, n => { text.textContent = 'Забираю картинки: ' + n + ' из ' + bare.length; }, () => alive).then(lost => { if (!alive) return; take.remove(); text.textContent = 'Картинки забраны: ' + (bare.length - lost) + (lost ? '. Не открылись: ' + lost : '') + '.'; }));
            }, { key: 'styles-pictures' });
        }
        let box = el('div', 'spw-move-styles', '', body), pieces = false;
        for (const style of [...found.filter(item => !item.piece), ...found.filter(item => item.piece)]) {
            if (style.piece && !pieces) {
                pieces = true;
                el('p', 'spw-hint spw-move-pieces', 'Префиксы, суффиксы и пресеты NovelAI. Здесь каждый станет отдельным стилем, поэтому отметь только нужные.', body);
                box = el('div', 'spw-move-styles', '', body);
            }
            const node = el('button', 'spw-move-style', '', box), open = !style.same && free.has(style.id); node.type = 'button'; node.disabled = !open;
            el('span', 'spw-mark', '', node).append(icon('check'));
            if (style.image) thumb(el('span', 'spw-move-cover', '', node), style.image);
            const copy = el('span', 'spw-move-copy', '', node);
            el('strong', '', style.name, copy); el('span', '', style.value || 'Только негатив: ' + style.negative, copy);
            el('small', '', [style.source, style.piece.toLocaleLowerCase('ru').replace('novelai', 'NovelAI'), style.same ? 'тот же текст, что у «' + style.same + '»' : !open ? here(style) : before.has(style.id) ? 'уже переносили' : '', style.active ? 'там включён сейчас' : '', style.value && style.negative ? 'с негативом' : ''].filter(Boolean).join(' · '), copy);
            if (!open) continue;
            rows.set(style.id, node);
            node.addEventListener('click', () => { if (!chosen.delete(style.id)) chosen.add(style.id); paint(); });
        }
        if (!free.size) el('p', 'spw-hint', 'Все стили оттуда уже перенесены.', body);
        negativesPart(body, negatives, kit);
        if (!free.size) return { leave };
        const all = control(foot, 'Снять выбор', () => { if (chosen.size === free.size) chosen.clear(); else for (const id of free) chosen.add(id); paint(); }, { className: 'is-quiet', key: 'styles-all' });
        const go = control(foot, 'Перенести', () => {
            const ready = freshOf(found.filter(style => chosen.has(style.id)));
            if (!ready.length) return;
            let ids;
            try { ids = styles.add(ready); } catch (error) { say(String(error?.message || error), true); return; }
            remember('styles', ready.map(style => style.id)); remember('seen', found.map(style => style.id)); saveState();
            body.replaceChildren(); foot.replaceChildren(); body.scrollTop = 0;
            const done = el('div', 'spw-move-now', '', body); done.append(icon('check'));
            el('strong', '', 'Теперь здесь ' + plural(ready.length, 'новый стиль', 'новых стиля', 'новых стилей'), done);
            el('p', 'spw-hint', 'Выбрать стиль можно в меню SP Imagen → «Стили».', done);
            const covers = ready.map((style, at) => ({ id: ids?.[at], image: style.image })).filter(item => item.id && item.image);
            if (covers.length) { const note = el('p', 'spw-hint', '', done); host.run(dressStyles(covers, n => { note.textContent = 'Забираю картинки: ' + n + ' из ' + covers.length; }).then(lost => { note.textContent = lost ? 'Картинки не открылись: ' + lost + '. Сами стили на месте.' : 'Картинки стилей тоже здесь.'; })); }
            if (negatives.length) control(foot, 'К негативам', () => host.go('styles'), { className: 'is-quiet', key: 'styles-more' });
            control(foot, 'Готово', () => close(), { key: 'styles-done' }).focus({ preventScroll: true });
        }, { glyph: 'bag', className: 'is-main', key: 'styles-go' });
        function paint() {
            for (const [id, node] of rows) node.setAttribute('aria-pressed', String(chosen.has(id)));
            all.querySelector('span').textContent = chosen.size === free.size ? 'Снять выбор' : 'Выбрать все';
            go.querySelector('span').textContent = chosen.size ? 'Перенести ' + plural(chosen.size, 'стиль', 'стиля', 'стилей') : 'Ничего не выбрано';
            go.disabled = !chosen.size;
        }
        paint();
        return { leave };
    }

    /** Is there anybody at all? The button in the library is shown only then. */
    const hasPeople = () => { try { return foundPeople().length > 0; } catch { return false; } };
    return { open, offer, forget, hasPeople };
}
