// Places the story returns to. Each one has a picture and words, so that the artist does not invent the same room anew every time.
import { control, el, icon, plural, shrinkPhoto } from './wardrobe-window.js';
import { askDelete, openMenu } from './wardrobe-menu.js';

const PLACE_KEY = 'sp_imagen_place';
const list = value => Array.isArray(value) ? value : [];
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const fold = value => String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/<[^>]*>/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A word in all its cases and nothing else: «причал» is also «причале», and never «причина». */
function forms(word) {
    if (!/^[а-я]+$/.test(word)) return /^[a-z]+$/.test(word) ? word + '(?:s|es)?' : word;
    const cut = (tail, ends) => word.slice(0, -tail.length) + '(?:' + ends + ')';
    const adjective = word.length > 4 && word.match(/(?:ый|ий|ой|ая|яя|ое|ее|ые|ие)$/)?.[0];
    if (adjective) return cut(adjective, 'ый|ий|ой|ая|яя|ое|ее|ые|ие|ого|его|ому|ему|ом|ем|ым|им|ую|юю|ою|ею|ей|ых|их|ыми|ими');
    const last = word.at(-1);
    if (word.length < 3) return word;
    if (last === 'а' || last === 'я') return cut(last, 'а|я|ы|и|е|у|ю|ой|ей|ою|ею|ам|ям|ами|ями|ах|ях|');
    if (last === 'о' || last === 'е') return cut(last, 'о|е|а|я|у|ю|ом|ем|ам|ям|ами|ями|ах|ях');
    if (last === 'ь' || last === 'й') return cut(last, 'ь|й|я|ю|и|е|ем|ей|ью|ям|ями|ях|ев');
    if ('ыиуюэ'.includes(last)) return word;
    const ends = '(?:а|я|у|ю|ом|ем|е|ы|и|ов|ев|ам|ям|ами|ями|ах|ях)';
    // A vowel that drops out: «замок» is «замка», «дворец» is «дворца».
    return '(?:' + word + ends + '?' + (word.length > 4 && /(?:ок|ек|ец)$/.test(word) ? '|' + word.slice(0, -2) + last + ends : '') + ')';
}
const phrases = place => (list(place.words).some(word => fold(word)) ? place.words : [place.name]).filter(word => fold(word));

/** Which place the last posts are about: the latest post that names one wins, in it the one with more words, then the one named last. */
export function recognise(places, posts) {
    const known = places.map(place => ({ place, tests: phrases(place).map(word => ({ word, test: new RegExp('(?:^| )' + fold(word).split(' ').map(forms).join(' ') + '(?= |$)', 'g') })) }));
    for (const post of [...posts].reverse()) {
        const text = fold(post), found = [];
        for (const { place, tests } of known) {
            const hits = tests.map(({ word, test }) => ({ word, at: [...text.matchAll(test)].at(-1)?.index ?? -1 })).filter(hit => hit.at >= 0);
            if (hits.length) found.push({ place, words: hits.map(hit => hit.word), at: Math.max(...hits.map(hit => hit.at)) });
        }
        if (found.length) return found.sort((a, b) => b.words.length - a.words.length || b.at - a.at)[0];
    }
    return null;
}

/** What the director is told about the place, or '' when there is nothing to tell. */
export function placeText({ place, words = [], mode } = {}, prompt = '') {
    const name = String(place?.name || '').trim(), about = String(place?.about || '').trim();
    if (!name && !about) return '';
    return [String(prompt).trim(),
        mode === 'own' ? 'The player has set this place for the chat by hand: unless the posts clearly move the characters elsewhere, they are here.' : 'Recognised in the recent posts by: ' + words.map(word => JSON.stringify(word)).join(', ') + '. Being mentioned is not being there: check that the characters are in this place.',
        name && 'Name: ' + name, about ? 'What it looks like: ' + about : 'There is no description: keep what the posts say about it.'].filter(Boolean).join('\n');
}

export function createPlaces({ shell, theme, getState, saveState, getContext, storeImage, dropImage = async () => {}, artist, prompt = () => '', cropPhotos = async files => [...files] }) {
    const all = () => getState().places ??= [];
    const vars = () => getContext()?.chatMetadata?.variables;
    const choice = () => vars()?.[PLACE_KEY] || 'auto';
    // `until`: the post the picture is made for. What has been written after it is not known there yet.
    const seen = until => recognise(all(), list(getContext()?.chat).slice(0, Number.isInteger(until) && until >= 0 ? until + 1 : undefined).filter(post => !post.is_system).slice(-4).map(post => post.mes));
    /** { place, words, mode }: what stands behind the heroes now. */
    const now = until => {
        const mode = choice(), own = all().find(place => place.id === mode);
        if (own) return { place: own, words: [], mode: 'own' };
        if (mode === 'none') return { place: null, words: [], mode };
        return { place: null, words: [], ...seen(until), mode: 'auto' };
    };
    const line = () => { const here = now().place; return here ? 'Сейчас: ' + here.name : all().length ? plural(all().length, 'место', 'места', 'мест') + ' с картинкой' : 'Комнаты и улицы, которые не меняются'; };
    const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
    const chatPictures = () => {
        const out = [];
        for (const post of [...list(getContext()?.chat)].reverse()) for (const version of list(post?.extra?.ness_media_slots_v2?.snapshot?.versions)) if (version?.src && !out.includes(version.src)) out.push(version.src);
        return out;
    };

    function open() {
        const { dialog, closed } = shell('Места', 'spi-wardrobe spi-places', { back: true });
        theme(dialog);
        const room = el('div', 'spp-room', '', dialog), stage = el('section', 'spp-stage', '', room), side = el('section', 'spp-side', '', room), status = el('p', 'spw-status', '', dialog);
        status.setAttribute('role', 'status');
        const say = (text, error = false) => { status.textContent = text; status.classList.toggle('is-error', error); };

        // The stage: what stands behind the heroes in this chat.
        const frame = el('div', 'spp-frame', '', stage), scene = el('div', 'spp-scene', '', frame);
        for (const at of ['left', 'right']) el('span', 'spp-curtain is-' + at, '', frame);
        el('span', 'spp-valance', '', frame);
        const board = el('div', 'spp-board', '', stage), modes = el('div', 'spp-modes', '', stage);
        let shown = null;
        function drawScene(place) {
            scene.replaceChildren();
            if (place?.photo) { const image = el('img', '', '', scene); image.alt = place.name; image.src = place.photo; }
            else { const bare = el('span', 'spp-bare', '', scene); el('b', '', place ? place.name : 'Сцена свободна', bare); el('small', '', place ? 'Только описание, без картинки' : 'Художник придумает место сам', bare); }
        }
        async function drawStage() {
            const here = now(), id = here.place?.id || '';
            const title = here.place ? here.place.name : here.mode === 'none' ? 'Без места' : 'Место не узнано';
            const why = here.mode === 'own' ? 'Выбрано тобой для этого чата' : here.mode === 'none' ? 'Художник придумывает фон сам' : here.words.length ? 'Узнано в чате: ' + here.words.map(word => '«' + word + '»').join(', ') : 'В последних постах нет знакомых мест';
            board.replaceChildren(); el('strong', '', title, board); el('small', '', why, board);
            modes.replaceChildren();
            for (const [mode, label, note] of [['auto', 'Режиссёр решает сам', 'Место узнаётся по постам'], ['none', 'Без места', 'Фон каждый раз новый']]) {
                const node = control(modes, label, () => choose(mode), { key: 'mode-' + mode, title: note }); node.setAttribute('aria-pressed', String(here.mode === mode));
            }
            if (shown === id) return;
            const first = shown === null; shown = id;
            if (first || calm()) { drawScene(here.place); return; }
            frame.classList.add('is-closed'); await new Promise(done => setTimeout(done, 340));
            if (shown !== id) return;
            drawScene(here.place); await new Promise(done => setTimeout(done, 90)); frame.classList.remove('is-closed');
        }
        async function choose(mode) {
            const st = getContext();
            if (!st?.chatMetadata || !st.chatId) { say('Открой чат: место выбирается отдельно в каждом чате.', true); return; }
            const bag = st.chatMetadata.variables ??= {}; if (mode === 'auto') delete bag[PLACE_KEY]; else bag[PLACE_KEY] = mode;
            draw(); room.scrollTo?.({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
            const place = all().find(item => item.id === mode); say(place ? 'В этом чате теперь «' + place.name + '».' : mode === 'auto' ? 'Режиссёр снова решает сам.' : 'Фон свободный.');
            try { await st.saveMetadata?.(); } catch (error) { say('Чат не сохранился: ' + String(error?.message || error), true); }
        }

        function draw() {
            void drawStage();
            const here = now(), key = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : '';
            side.replaceChildren();
            el('h3', '', 'Декорации', side);
            const grid = el('div', 'spp-grid', '', side);
            const add = el('button', 'spp-add', '', grid); add.type = 'button'; add.dataset.key = 'place-add'; add.setAttribute('aria-haspopup', 'dialog');
            add.append(icon('plus')); el('strong', '', 'Новое место', add); el('small', '', 'С картинкой или словами', add);
            add.addEventListener('click', () => { const shots = chatPictures(); openMenu(add, 'Новое место', [
                { label: 'С картинкой', note: 'Фото или готовый рисунок с устройства', glyph: 'camera', key: 'place-file', run: () => pick(file => void create(file)) },
                shots.length && { label: 'Из картинок этого чата', note: 'Понравился фон? Сохрани его как место', glyph: 'picture', key: 'place-chat', run: () => fromChat(add, shots) },
                { label: 'Словами', note: 'Без картинки, только описание', glyph: 'words', key: 'place-words', run: () => { const place = { id: newId(), name: '', words: [], about: '', photo: '', send: true, at: Date.now() }; all().push(place); saveState(); edit(place.id, true); } },
            ]); });
            for (const place of [...all()].sort((a, b) => b.at - a.at)) {
                const card = el('div', 'spp-card' + (here.place?.id === place.id ? ' is-here' : ''), '', grid), face = el('button', 'spp-face', '', card);
                face.type = 'button'; face.dataset.key = 'place-' + place.id; face.setAttribute('aria-pressed', String(here.place?.id === place.id));
                face.title = 'Поставить на сцену в этом чате';
                if (place.photo) { const image = el('img', '', '', face); image.alt = ''; image.src = place.photo; image.loading = 'lazy'; } else el('span', 'spp-words', place.about || place.name, face);
                if (here.place?.id === place.id) el('span', 'spp-here', here.mode === 'own' ? 'Выбрано' : 'Сейчас здесь', face);
                face.addEventListener('click', () => void choose(place.id));
                const label = el('div', 'spw-label', '', card), copy = el('span', 'spw-title', '', label); el('strong', '', place.name || 'Без названия', copy); el('small', '', list(place.words).length ? 'Слова: ' + place.words.join(', ') : 'Узнаётся по названию', copy);
                control(label, 'Изменить «' + place.name + '»', () => edit(place.id), { glyph: 'pencil', iconOnly: true, className: 'is-quiet', key: 'edit-' + place.id });
            }
            if (key) dialog.querySelector('[data-key="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
        }
        /** The file goes only when no other place shows it. */
        const drop = src => { if (src && !all().some(place => place.photo === src)) void dropImage(src).catch(() => {}); };
        const pick = done => { const input = el('input'); input.type = 'file'; input.accept = 'image/*'; input.addEventListener('change', async () => { const cut = input.files?.[0] ? await cropPhotos([input.files[0]]) : null; if (cut?.[0]) done(cut[0]); }); input.click(); };
        async function create(blob) {
            try { say('Сохраняю картинку…'); const place = { id: newId(), name: '', words: [], about: '', photo: await storeImage(await shrinkPhoto(blob, 1536)), send: true, at: Date.now() }; all().push(place); saveState(); say(''); draw(); edit(place.id, true); }
            catch (error) { say(String(error?.message || error), true); }
        }
        function fromChat(anchor, shots) {
            const box = openMenu(anchor, 'Картинки этого чата', []), grid = el('div', 'spp-shots'); box.querySelector('.spw-menu-list').append(grid); box.querySelector('.spw-menu-no') && box.querySelector('.spw-menu-list').append(box.querySelector('.spw-menu-no'));
            for (const src of shots) { const node = el('button', '', '', grid); node.type = 'button'; node.setAttribute('aria-label', 'Взять эту картинку'); const image = el('img', '', '', node); image.alt = ''; image.loading = 'lazy'; image.src = src; node.addEventListener('click', async () => { box.close(); try { await create(await (await fetch(src)).blob()); } catch (error) { say(String(error?.message || error), true); } }); }
        }

        function edit(id, fresh = false) {
            const place = () => all().find(item => item.id === id), { dialog: panel, close, closed: gone } = shell(fresh ? 'Новое место' : 'Место', 'spi-wardrobe spp-editor', { back: true });
            theme(panel);
            const body = el('div', 'spp-edit', '', panel), left = el('div', 'spp-shot', '', body), right = el('div', 'spp-fields', '', body);
            function drawShot() {
                left.replaceChildren(); const item = place();
                const frameNode = el('div', 'spp-frame is-plain', '', left), inner = el('div', 'spp-scene', '', frameNode);
                if (item.photo) { const image = el('img', '', '', inner); image.alt = item.name; image.src = item.photo; } else { const bare = el('span', 'spp-bare', '', inner); el('b', '', 'Без картинки', bare); el('small', '', 'Место будет держаться только на описании', bare); }
                const row = el('div', 'spw-actions', '', left);
                control(row, item.photo ? 'Другая картинка' : 'Добавить картинку', () => pick(async file => { try { const photo = await storeImage(await shrinkPhoto(file, 1536)), item = place(); if (!item) { drop(photo); return; } const old = item.photo; item.photo = photo; saveState(); drop(old); drawShot(); drawSend(); } catch (error) { say(String(error?.message || error), true); } }), { glyph: 'camera', key: 'shot-file' });
                if (item.photo) control(row, 'Убрать', () => { const old = place().photo; place().photo = ''; saveState(); drop(old); drawShot(); drawSend(); }, { className: 'is-quiet', key: 'shot-off' });
            }
            const field = (label, note, node) => { const holder = el('label', 'spw-field', '', right); el('span', '', label, holder); holder.append(node); if (note) el('small', '', note, holder); return node; };
            const name = field('Название', '', el('input')); name.type = 'text'; name.value = place().name; name.placeholder = 'Например: таверна «Медный чайник»'; name.dataset.key = 'place-name'; name.addEventListener('input', () => { place().name = name.value; saveState(); });
            const words = field('По каким словам узнавать', 'Через запятую. Окончания не важны: «таверна» найдёт и «в таверне».', el('input')); words.type = 'text'; words.value = list(place().words).join(', '); words.placeholder = 'таверна, медный чайник, очаг'; words.dataset.key = 'place-tags'; words.addEventListener('input', () => { place().words = words.value.split(',').map(word => word.trim()).filter(Boolean); saveState(); });
            const about = field('Что здесь есть', 'Главные приметы: свет, мебель, цвета. Можно по-русски.', el('textarea')); about.rows = 4; about.value = place().about; about.placeholder = 'Низкий потолок, большой очаг слева, медная посуда на стене, тёплый жёлтый свет'; about.dataset.key = 'place-about';
            const fit = () => { about.style.height = 'auto'; about.style.height = Math.max(96, about.scrollHeight + 2) + 'px'; };
            about.addEventListener('input', () => { place().about = about.value; saveState(); fit(); }); queueMicrotask(fit);
            const send = el('div', 'spp-send', '', right);
            function drawSend() {
                send.replaceChildren(); const item = place(), who = artist();
                el('strong', '', 'Что получит художник (' + who.name + ')', send);
                const row = (on, text) => { const node = el('p', on ? 'is-on' : 'is-off', '', send); node.append(icon(on ? 'check' : 'cross')); el('span', '', text, node); };
                row(true, 'Описание места');
                // A picture that can go is a switch, one that cannot is a line with the reason.
                if (!item.photo || !who.takes) { row(false, item.photo ? 'Картинка не уйдёт: этот художник не умеет брать образец места' : 'Картинка не добавлена'); return; }
                const label = el('label', 'spw-check', '', send), box = el('input', '', '', label); box.type = 'checkbox'; box.checked = item.send; box.dataset.key = 'place-send'; box.setAttribute('role', 'switch');
                el('span', '', 'Картинка как образец', label); box.addEventListener('change', () => { place().send = box.checked; saveState(); });
            }
            drawShot(); drawSend();
            const foot = el('div', 'spw-actions spw-foot', '', right);
            const bin = control(foot, 'Удалить место', () => askDelete(bin, { title: 'Удалить «' + (place().name || 'место') + '»?', note: 'Место пропадёт во всех чатах.', run: () => { const old = place()?.photo; getState().places = all().filter(item => item.id !== id); drop(old); if (choice() === id) delete vars()[PLACE_KEY]; saveState(); close(); } }), { glyph: 'bin', className: 'is-danger', key: 'place-delete' });
            control(foot, 'Готово', () => close(), { className: 'is-main', key: 'place-done' });
            void gone.then(() => {
                const item = place();
                // An untouched new card should not stay on the shelf.
                if (item && !item.name.trim() && !item.photo && !item.about.trim()) { getState().places = all().filter(one => one !== item); saveState(); }
                else if (item && !item.name.trim()) { item.name = 'Новое место'; saveState(); }
                if (dialog.isConnected) { draw(); dialog.querySelector('[data-key="edit-' + CSS.escape(id) + '"]')?.focus({ preventScroll: true }); }
            });
            if (fresh) name.focus();
        }
        draw();
        return closed;
    }
    /** For one picture: the words for the director and which place it was, null without one. */
    const brief = ({ until } = {}) => { const here = now(until), text = placeText(here, prompt()); return text ? { text, id: here.place.id, name: here.place.name } : null; };
    /** The picture that goes to the artist as a sample. Read when the picture is ordered: a repeat takes the place as it is now. */
    const sample = id => { const place = all().find(item => item.id === id); return place?.photo && place.send !== false ? { name: place.name, source: place.photo } : null; };
    /** A place of another extension becomes a place here. `from` is its mark there. */
    const take = async ({ name, words = [], about = '', from = '', blob = null }) => {
        const place = { id: newId(), name, words, about, photo: blob ? await storeImage(await shrinkPhoto(blob, 1536)) : '', send: true, at: Date.now(), from };
        all().push(place); saveState();
        return place;
    };
    return { open, line, now, brief, sample, take, artist, list: () => [...all()] };
}
