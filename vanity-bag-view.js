// The common cosmetics bag as it is seen: the shelves with all things of all looks, one thing opened, miniatures and their queue.
// What lies there and how a miniature is asked for is in vanity-bag.js; controls, jobs and files come from the window through `kit`.
import { englishOf, needsEnglish } from './wardrobe-closet.js';
import { aboutNails, cleanPaint, isOwnSlot, paintKind } from './wardrobe-paint.js';
import { createTurns } from './photo-turns.js';
import { lookFromPhoto, shelfWords } from './vanity-model.js';
import { CHAT_MINIS, THING_KINDS, TONES, UNDERTONES, bagThings, changeThing, chatMinis, dropThing, findThing, lostMinis, miniOf, miniPrompt, minisLeft, moveMini, normalizeMini, putThing, skinWords, thingKey, thingKind, toneMark, toneName, toneWords } from './vanity-bag.js';
import { thingFigure } from './paint-art.js';
import { openMenu } from './wardrobe-menu.js';

const DRAWING = 'minis', READING = 'bag';
/** A photo for the bag may show a tube of lipstick and nobody's face at all. */
const ONE_THING = 'ONE THING IS ENOUGH\nThe image may be a photo of a product, a swatch, a close-up of one part of the face or a whole face. Describe each product as it looks when it is worn: the colour and the finish are those of the image, the place is the usual one for it. List only what the image shows: a lone lipstick is a list of one item.';
const ONE_OF_KIND = 'ONE THING IS ENOUGH\nThe image may show a single thing of the category, on somebody or lying by itself. List only what the image shows.';
const wait = (ms, signal) => new Promise((done, stop) => { const timer = setTimeout(done, ms); signal.addEventListener('abort', () => { clearTimeout(timer); stop(new Error('Остановлено')); }, { once: true }); });

/** `table`: what the dressing table lends — { part, vars, words, asks, wish, field, inLook, toggle, begin, open, render }. */
export function createBag(kit, table) {
    const { el, control, icon, askTwice, plural, closet, jobs, job, say } = kit;
    let kind = '', needle = '', picked = '', form = '', skins = false;
    const draft = { label: '', text: '' };
    let tidy = false; // the bag itself is put in order: a press opens a thing, otherwise it goes to the hero
    let reveal = ''; // what has just come and may lie out of sight: brought into view once
    let found = null; // things from new photos: { pieces, ticked }, until the player decides
    let edit = null; // { key, label, text }: what is being typed about a thing, until it is saved
    const photos = []; // photos to look at: { file, slot }
    let back = null; // { label, run }: brings the last removed thing back
    const queue = []; // miniatures to draw: { slot, text, chat }
    const run = { done: 0, now: '', made: new Set() };
    const turns = createTurns({ pause: () => closet().options.photoPause });

    const all = slot => bagThings(closet(), slot);
    const mini = (piece, vars = table.vars()) => miniOf(closet(), vars, piece);
    const chatId = () => { const st = kit.context(); return st?.chatMetadata && st.chatId ? st.chatId : ''; };
    const lower = text => text.toLocaleLowerCase();
    /** The opened thing has been translated meanwhile: it is the same one under its English words. */
    function follow() {
        if (!picked || findThing(closet(), picked)) return;
        const at = picked.indexOf('|'), next = inEnglish({ slot: picked.slice(0, at), text: picked.slice(at + 1) });
        if (!findThing(closet(), next)) return;
        if (edit?.key === picked) edit.key = next;
        picked = next;
    }

    // Pictures -----------------------------------------------------------------

    /** The miniature of a thing, or its drawing while there is none. */
    function face(parent, piece, className = '', vars = table.vars()) {
        const drawn = mini(piece, vars), figure = () => thingFigure(piece);
        let node = figure();
        if (drawn) {
            node = el('img', 'spv-mini'); node.alt = ''; node.loading = 'lazy'; node.decoding = 'async'; node.src = drawn.file;
            node.addEventListener('error', () => node.replaceWith(figure()), { once: true });
        }
        const box = el('span', ('spv-pic ' + className).trim(), '', parent); box.dataset.mini = thingKey(piece); box.classList.toggle('is-drawing', run.now === box.dataset.mini); box.append(node);
        return box;
    }
    /** Only the pictures of this thing: the window may be in use while the queue is working. */
    function repaint(...keys) {
        for (const node of document.querySelectorAll('.spi-vanity [data-mini]')) if (keys.includes(node.dataset.mini)) {
            const thing = findThing(closet(), node.dataset.mini);
            if (!thing) continue;
            const spare = document.createElement('span'); node.firstElementChild?.replaceWith(...face(spare, thing.piece).childNodes); // only the picture: the tick of the look stays node.classList.toggle('is-drawing', run.now === node.dataset.mini);
        }
        for (const note of document.querySelectorAll('.spi-vanity [data-minis]')) note.textContent = progress();
    }
    /** What was thrown out of the bag or described anew meanwhile will not be drawn, so it is not counted. */
    const total = () => run.done + queue.filter(stillThere()).length;
    /** The bag is read once for the whole queue: it may hold hundreds of things. */
    function stillThere() {
        const shelves = new Map();
        return row => {
            if (!shelves.has(row.slot)) shelves.set(row.slot, new Set([false, true].flatMap(off => bagThings(closet(), row.slot, off)).map(thing => thing.key)));
            const keys = shelves.get(row.slot);
            return keys.has(thingKey(row)) || keys.has(inEnglish(row));
        };
    }
    const progress = () => { const all = Math.max(1, total()); return 'Рисую ' + Math.min(run.done + 1, all) + ' из ' + all; };
    const countLabel = () => { const all = total(); return all > 1 ? Math.min(run.done + 1, all) + ' из ' + all : ''; };
    async function drawOne(row, signal) {
        const words = { slot: row.slot, text: row.text }, own = row.chat ? chatMinis(table.vars()).skin.trim() : '';
        if (row.chat && (chatId() !== row.chat || !own)) return 'left';
        const russian = [words.text, own].filter(text => text && needsEnglish(englishOf(text, closet().words)));
        if (russian.length) await kit.translate(russian, signal);
        const said = cleanPaint(englishOf(words.text, closet().words)), raw = thingKey(words), key = thingKey({ slot: words.slot, text: said });
        // Words translated once before are known already, but this thing may still lie here under the Russian ones.
        if (raw !== key) {
            if (findThing(closet(), raw)) moveMini(closet(), table.vars(), raw, changeThing(closet(), raw, { text: said, same: true }), true);
            // The tiles on the screen are the same ones, only under the English words now.
            follow();
            for (const node of document.querySelectorAll('.spi-vanity [data-mini]')) if (node.dataset.mini === raw) node.dataset.mini = key;
        }
        // Two Russian names of one thing: it has been drawn a minute ago under the other one.
        if (!findThing(closet(), key) || raw !== key && run.made.has(key + '|' + row.chat)) return 'gone';
        const before = run.now; run.now = key; repaint(before, key);
        const mini = normalizeMini(closet().mini), skin = own ? skinWords(englishOf(own, closet().words)) : toneWords(mini), { prompt, negative } = miniPrompt({ slot: words.slot, text: said }, skin);
        const source = await kit.drawImage(prompt, signal, { name: 'miniature', names: ['miniature'], outfit: '', off: [], negative, mini: { style: mini.style, model: mini.model } }, undefined, '1:1');
        const file = await kit.storeImage(await kit.shrinkPhoto(await (await fetch(source)).blob(), 512));
        const left = row.chat && chatId() !== row.chat;
        if (left || !findThing(closet(), key)) { await kit.dropImage(file).catch(() => {}); return left ? 'left' : 'late'; }
        if (row.chat) {
            // A branch of the chat may show the same file, so the former one is not deleted.
            const kept = table.vars()[CHAT_MINIS] ??= {}; kept.files = { ...chatMinis(table.vars()).files, [key]: { file, skin: own } };
            await kit.context().saveMetadata?.();
        } else {
            const old = closet().minis[key]?.file; closet().minis[key] = { file, tone: toneMark(mini) }; kit.saveQuietly();
            if (old && old !== file) await kit.dropImage(old).catch(() => {});
        }
        run.made.add(key + '|' + row.chat);
        return 'done';
    }
    /** One after another with a pause: NovelAI does not draw two pictures at once. The window may be closed meanwhile. */
    async function work(signal) {
        const failed = []; let bad = 0, good = 0, late = 0; run.made.clear();
        try {
            const texts = [...new Set(queue.map(row => row.text).filter(text => needsEnglish(englishOf(text, closet().words))))];
            if (texts.length) { kit.step(DRAWING, 'Перевожу названия', ''); await kit.translate(texts, signal); }
            while (queue.length) {
                const row = queue[0]; let gone = false;
                kit.step(DRAWING, 'Рисую миниатюры', countLabel());
                try {
                    const result = await turns.take(async () => {
                        for (let again = 0; ; again++) {
                            if (signal.aborted) return false;
                            // Nothing was sent for a thing that is gone, so there is nothing to pause after.
                            try { const drawn = await drawOne(row, signal); return drawn !== 'gone' && drawn; }
                            catch (error) {
                                // Another picture of the same account is being drawn right now. It is not a failure, only a queue.
                                if (error?.status !== 429 || again >= 3 || signal.aborted) throw error;
                                kit.step(DRAWING, 'NovelAI занят, жду', countLabel()); await wait(15000, signal);
                            }
                        }
                    }, { alive: () => !signal.aborted && stillThere()(row), tick: seconds => { if (seconds) kit.step(DRAWING, 'Пауза ' + seconds + ' сек.', countLabel()); } });
                    if (signal.aborted) throw new Error('Остановлено');
                    gone = result === false;
                    if (result === 'done') good++; else if (result === 'late') late++;
                    if (result === 'left') for (let at = queue.length - 1; at > 0; at--) if (queue[at].chat === row.chat && row.chat) queue.splice(at, 1);
                    bad = 0;
                } catch (error) {
                    if (signal.aborted) throw error;
                    failed.push(String(error?.message || error));
                    if (++bad >= 2) { const left = queue.length - 1; throw new Error(failed.at(-1) + (left > 0 ? ' После двух ошибок подряд остановилась, не нарисовано ещё: ' + left + '.' : '')); }
                }
                queue.shift(); if (!gone) run.done++; const last = run.now; run.now = ''; repaint(last);
            }
            const told = (good ? 'Миниатюр готово: ' + good + '.' : late ? '' : 'Рисовать было нечего.') + (late ? (good ? ' ' : '') + 'Не пригодились: ' + late + '. Эти вещи изменили или убрали, пока они рисовались.' : '');
            if (failed.length) throw new Error(told + ' Не получилось: ' + failed.length + '. ' + failed[0]);
            say(told); if (!kit.windowOpen()) kit.toast({ title: 'Миниатюры готовы!', lines: [told], key: 'wardrobe' });
        } finally { const last = run.now; queue.length = 0; run.done = 0; run.now = ''; if (last) repaint(last); }
    }
    function draw(things) {
        const chat = chatMinis(table.vars()).skin.trim() ? chatId() : '', slotted = things.map(({ piece }) => ({ slot: piece.slot, text: piece.text, chat }));
        const fresh = slotted.filter(row => !queue.some(other => inEnglish(other) === inEnglish(row) && other.chat === row.chat));
        if (!fresh.length) return;
        queue.push(...fresh);
        if (jobs.has(DRAWING)) { say('Добавила в очередь: ' + fresh.length + '.'); repaint(); return; }
        void job(DRAWING, 'Рисую миниатюры', work, { kind: 'makeup', count: countLabel() });
    }
    const inEnglish = piece => thingKey({ slot: piece.slot, text: cleanPaint(englishOf(piece.text, closet().words)) });
    /** After the window has put its own scroll back. */
    const show = (what, box) => { if (reveal !== what) return; reveal = ''; requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' })); };
    const queued = piece => queue.some(row => inEnglish(row) === inEnglish(piece));

    // Things -------------------------------------------------------------------

    /** One bad photo does not stop the others. Photos dropped meanwhile wait for their turn. */
    const readPhotos = files => {
        const slot = table.part();
        if (jobs.has(READING)) {
            if (photos[0]?.slot !== slot) { say('Ещё смотрю на прошлое фото. Добавь это, когда закончу.', true); return; }
            photos.push(...files.map(file => ({ file, slot }))); say('Добавила в очередь: ' + files.length + '.'); return;
        }
        photos.splice(0, photos.length, ...files.map(file => ({ file, slot })));
        return job(READING, 'Смотрю на фото…', async signal => {
            const seen = [], failed = []; let bad = 0, rest = 0;
            try {
                for (let at = 0; at < photos.length; at++) {
                    const { file } = photos[at];
                    if (photos.length > 1) kit.step(READING, 'Смотрю на фото', (at + 1) + ' из ' + photos.length);
                    try {
                        const look = await kit.turns.take(async () => signal.aborted ? false : lookFromPhoto({ imageDataUrl: await kit.shrinkPhoto(file, 896), hint: table.wish(slot), nails: false, extra: isOwnSlot(slot) ? ONE_OF_KIND : ONE_THING, ...table.asks(slot, 'photo'), vision: closet().vision, textApi: kit.textApi(), context: kit.context(), signal }), { alive: () => !signal.aborted });
                        if (signal.aborted) throw new Error('Остановлено');
                        seen.push(...look.pieces.filter(piece => piece.slot === slot)); bad = 0;
                    } catch (error) { if (signal.aborted) throw error; failed.push(error); if (++bad >= 2 && at + 1 < photos.length) { rest = photos.length - at - 1; break; } }
                }
                if (failed.length && !seen.length) throw rest ? new Error(String(failed[0]?.message || failed[0]) + ' После двух ошибок подряд остановилась, не посмотрела фото: ' + rest + '.') : failed[0];
            } finally {
                const lost = failed.length ? ' Не вышло разобрать фото: ' + failed.length + ' из ' + photos.length + '.' + (rest ? ' После двух ошибок подряд остановилась, не посмотрела: ' + rest + '.' : '') : ''; photos.length = 0;
                // What the first photos have given is not lost with the last one.
                const known = new Set([...all(slot).map(thing => thing.key), ...(found?.slot === slot ? found.pieces.map(thingKey) : [])]), fresh = seen.filter(piece => { const key = thingKey(piece); return !known.has(key) && known.add(key); });
                if (fresh.length) {
                    const pieces = [...(found?.slot === slot ? found.pieces : []), ...fresh];
                    // One thing was asked for and one was found. Of a whole face the player picks what is needed.
                    found = { slot, pieces, ticked: new Set(pieces.length === 1 ? [pieces[0].id] : found?.slot === slot ? found.ticked : []) };
                    reveal = 'found';
                    say((pieces.length === 1 ? 'Нашла: ' + lower(pieces[0].label) + '.' : 'Отметь, что положить: ' + plural(pieces.length, ...table.words().things) + ' на выбор.') + lost);
                    if (!kit.windowOpen()) kit.toast({ title: 'Фото разобрано', lines: [pieces.map(piece => piece.label).join(', ')], key: 'wardrobe' });
                } else if (seen.length) say('Всё это в косметичке уже есть.' + lost);
            }
        }, { kind: 'see-' + table.words().busy });
    };
    function drawFound(parent, look) {
        if (!found || found.slot !== table.part()) return;
        const box = el('div', 'spv-edit spv-arrived', '', parent); el('h3', '', 'С фото', box); show('found', box);
        const rows = el('div', 'spv-arrived-list', '', box), acts = el('div', 'spw-actions', '', box), { pieces, ticked } = found;
        const go = control(acts, 'Положить', () => {
            const chosen = pieces.filter(piece => ticked.has(piece.id)); if (!chosen.length) return;
            const keys = chosen.map(piece => putThing(closet(), piece)?.key).filter(Boolean); found = null; kind = ''; needle = ''; picked = tidy && keys.length === 1 ? keys[0] : ''; if (picked) reveal = 'thing';
            if (!tidy) { table.wear(look, keys.map(key => findThing(closet(), key)).filter(Boolean)); return; }
            kit.save(); say('В косметичке новое: ' + chosen.map(piece => lower(piece.label)).join(', ') + '.');
        }, { className: 'is-main', key: 'bag-found-go' });
        const count = () => { go.disabled = !ticked.size; go.querySelector('span').textContent = ticked.size ? (tidy ? 'Положить в косметичку: ' : 'Взять: ') + ticked.size : 'Отметь, что взять'; };
        const ticks = pieces.map(piece => {
            const row = el('label', 'spv-arrived-row', '', rows), tick = el('input', '', '', row); tick.type = 'checkbox'; tick.checked = ticked.has(piece.id); tick.dataset.key = 'bag-found-' + piece.id;
            face(row, piece); const copy = el('span', '', '', row); el('strong', '', piece.label, copy); el('small', '', piece.text, copy).lang = 'en';
            tick.addEventListener('change', () => { if (tick.checked) ticked.add(piece.id); else ticked.delete(piece.id); count(); });
            return tick;
        });
        if (pieces.length > 1) control(acts, 'Отметить все', () => { for (const [at, tick] of ticks.entries()) { tick.checked = true; ticked.add(pieces[at].id); } count(); }, { key: 'bag-found-all' });
        control(acts, 'Не надо', () => { found = null; table.render(); }, { className: 'is-quiet', key: 'bag-found-no' });
        count();
    }
    function drawWords(parent, look) {
        const box = el('div', 'spv-edit', '', parent), words = table.words(), slot = table.part();
        const label = table.field(box, 'Что это', el('input'), 'bag-label', draft.label); label.type = 'text'; label.placeholder = words.label;
        const text = table.field(box, 'Подробно, если хочется', el('textarea'), 'bag-text', draft.text); text.rows = 2; text.placeholder = words.text;
        label.addEventListener('input', () => { draft.label = label.value; }); text.addEventListener('input', () => { draft.text = text.value; });
        const add = () => {
            const said = (draft.text || draft.label).trim();
            if (!said) { label.focus(); return; }
            if (slot === 'makeup') {
                const other = [paintKind(said), paintKind(draft.label)].find(Boolean) || (aboutNails(said) ? 'nails' : '');
                if (other === 'nails' || other === 'hair') { say(other === 'nails' ? 'Это ногти: для них есть полка «Маникюр».' : 'Это волосы: для них есть полка «Причёски».', true); return; }
            }
            const put = putThing(closet(), { slot, text: isOwnSlot(slot) ? shelfWords(said, table.asks(slot, 'words').shelf) : said, label: draft.label.trim() || said });
            if (!put) { label.focus(); return; }
            draft.label = draft.text = ''; form = ''; kind = ''; needle = ''; picked = '';
            if (!tidy) { table.wear(look, [findThing(closet(), put.key)]); return; }
            picked = put.key; reveal = 'thing'; kit.save(); say(put.fresh ? 'В косметичке новое.' : 'Такое уже есть, вот оно.');
        };
        label.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); draft.label = label.value; add(); } });
        const acts = el('div', 'spw-actions', '', box);
        control(acts, tidy ? 'Положить в косметичку' : 'Взять', add, { className: 'is-main', key: 'bag-add' }); control(acts, 'Отмена', () => { form = ''; table.render(); }, { className: 'is-quiet', key: 'bag-add-no' });
    }

    /** Kinds to press, the search and the tiles. `pick`: a press puts a thing into the look or takes it out, otherwise it opens the thing. */
    function drawTiles(parent, { look = null, pick = false } = {}) {
        const things = all(table.part()), kinds = THING_KINDS.filter(([id]) => things.some(thing => thingKind(thing.piece) === id)), grid = el('div', 'spv-tiles' + (pick ? ' is-pick' : ''));
        if (!kinds.some(([id]) => id === kind)) kind = '';
        const bar = el('div', 'spv-bag-bar', '', parent), chips = el('div', 'spw-chips', '', bar);
        const fill = () => {
            const word = lower(needle.trim()), shown = things.filter(({ piece }) => (!kind || thingKind(piece) === kind) && (!word || lower(piece.label + ' ' + piece.text).includes(word)));
            grid.replaceChildren(); const vars = table.vars();
            for (const thing of shown) {
                const inside = look && table.inLook(look, thing.key), tile = el('button', 'spv-tile', '', grid); tile.type = 'button'; tile.dataset.key = (pick ? 'pick-' : 'bag-') + thing.key;
                const pocket = face(tile, thing.piece, '', vars); el('span', 'spv-tile-name', thing.piece.label, tile).lang = 'ru';
                if (inside) { const mark = el('span', 'spv-tile-in', '', pocket); mark.append(icon('check')); mark.title = 'Уже в «' + look.name + '»'; }
                if (pick) { tile.setAttribute('aria-pressed', String(Boolean(inside))); tile.title = inside ? 'Убрать' : 'Взять'; tile.addEventListener('click', () => table.toggle(look, thing)); continue; }
                tile.setAttribute('aria-expanded', String(picked === thing.key));
                tile.addEventListener('click', () => { picked = picked === thing.key ? '' : thing.key; if (form === 'edit') form = ''; table.render(); });
                if (picked === thing.key) drawThing(grid, thing, look);
            }
            if (!shown.length) el('p', 'spw-hint', things.length ? 'Ничего не нашлось.' : 'Пока пусто.', grid);
        };
        if (kinds.length > 1) {
            chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Что показать');
            for (const [id, label] of [['', 'Всё'], ...kinds]) {
                const chip = control(chips, label, () => { kind = id; for (const other of chips.children) other.setAttribute('aria-pressed', String(other === chip)); fill(); }, { key: 'bag-kind-' + (id || 'all') });
                chip.setAttribute('aria-pressed', String(kind === id)); el('small', '', String(id ? things.filter(thing => thingKind(thing.piece) === id).length : things.length), chip);
            }
        } else chips.remove();
        if (things.length > 11) kit.searchField(bar, needle, value => { needle = value; fill(); }).placeholder = 'Найти: вишнёвая, блёстки…'; else needle = '';
        if (!bar.childElementCount) bar.remove();
        parent.append(grid); fill();
    }
    /** One thing, opened right under its tile. */
    function drawThing(grid, thing, look) {
        const { key, piece } = thing, box = el('div', 'spv-thing-card', '', grid), drawn = mini(piece), busy = queued(piece);
        show('thing', box);
        const pocket = face(box, piece, 'is-big'); if (drawn) kit.zoomable(pocket, piece.label, () => [{ src: drawn.file, label: piece.label }], drawn.file, { key: 'zoom-thing' });
        const copy = el('div', 'spv-thing-about', '', box); el('h3', '', piece.label, copy).lang = 'ru'; el('p', 'spw-hint', piece.text, copy).lang = needsEnglish(piece.text) ? 'ru' : 'en';
        if (thing.looks.length) {
            const where = el('p', 'spv-where', '', copy); el('span', '', thing.looks.length > 1 ? 'Есть в мейках: ' : 'Есть в мейке: ', where);
            for (const one of thing.looks) control(where, one.name, () => table.open(one.id), { className: 'is-quiet', key: 'thing-look-' + one.id });
        }
        if (drawn?.stale) el('p', 'spw-hint is-warn', drawn.chat || !chatMinis(table.vars()).skin.trim() ? 'Картинка осталась от прежнего описания или тона кожи.' : 'Это общая миниатюра. С кожей этого чата её ещё не рисовали.', copy);
        if (form === 'edit') { drawEdit(copy, thing); return; }
        const acts = el('div', 'spw-actions', '', copy);
        if (look) { const inside = table.inLook(look, key); control(acts, (inside ? 'Убрать из «' : 'Положить в «') + look.name + '»', () => table.toggle(look, thing), { glyph: inside ? 'cross' : 'plus', className: inside ? '' : 'is-main', key: 'thing-put' }); }
        control(acts, table.words().withThis, () => table.begin(thing), { glyph: table.words().icon, className: look ? '' : 'is-main', key: 'thing-begin' });
        const paint = control(acts, busy ? 'В очереди' : drawn && !drawn.stale ? 'Миниатюру заново' : 'Нарисовать миниатюру', () => {}, { glyph: 'brush', key: 'thing-mini', title: 'Только нужное место крупно, без лица целиком. Тратит одну генерацию' });
        askTwice(paint, 'Нарисовать 1 картинку?', () => draw([thing])); paint.disabled = busy;
        control(acts, 'Поправить', () => { form = 'edit'; edit = { key }; table.render(); }, { glyph: 'pencil', className: 'is-quiet', key: 'thing-edit' });
        control(acts, 'Убрать из косметички', () => {
            const bring = dropThing(closet(), key); if (!bring) return;
            back = { label: piece.label, slot: piece.slot, run: bring }; picked = ''; kit.save();
            say('Убрано: ' + lower(piece.label) + '.' + (thing.looks.length ? ' В самих мейках осталось.' : ''));
        }, { glyph: 'bin', className: 'is-quiet is-danger', key: 'thing-gone' });
    }
    function drawEdit(parent, thing) {
        const { key, piece } = thing, box = el('div', 'spv-edit', '', parent); if (edit?.key !== key) edit = { key };
        const label = table.field(box, 'Название для тебя', el('input'), 'thing-label', edit.label ?? piece.label); label.type = 'text';
        const text = table.field(box, 'Описание для художника', el('textarea'), 'thing-text', edit.text ?? piece.text); text.rows = 3;
        const typing = edit; label.addEventListener('input', () => { typing.label = label.value; }); text.addEventListener('input', () => { typing.text = text.value; });
        el('p', 'spw-hint', thing.looks.length ? 'Поменяется и в мейках: ' + thing.looks.map(look => '«' + look.name + '»').join(', ') + '. Чтобы поправить только в одном, нажми на вещь у зеркала.' : 'Русские слова переведутся сами перед первой картинкой.', box);
        const acts = el('div', 'spw-actions', '', box);
        control(acts, 'Сохранить', () => {
            const said = cleanPaint(text.value.replace(/[|\s]+/g, ' ').trim()), name = label.value.replace(/\s+/g, ' ').trim(), next = changeThing(closet(), key, { ...(name && name !== piece.label ? { label: name } : {}), ...(said && said !== piece.text ? { text: said } : {}) });
            rename(key, next); edit = null; picked = next; form = ''; kit.save(); say('Сохранено.');
        }, { className: 'is-main', key: 'thing-save' });
        control(acts, 'Отмена', () => { form = ''; edit = null; table.render(); }, { className: 'is-quiet', key: 'thing-cancel' });
    }

    /** The skin of all miniatures and the button that draws them. */
    function drawSkins(parent, things) {
        const set = closet().mini = normalizeMini(closet().mini), chat = chatMinis(table.vars()), own = chat.skin.trim(), { missing, stale } = minisLeft(closet(), table.vars(), things), source = kit.pictureSources?.(set) || {}, running = jobs.has(DRAWING);
        const box = el('details', 'spw-fold spv-skins', '', parent), head = el('summary', '', '', box), about = el('span', '', '', head); box.open = skins; head.dataset.key = 'skins';
        head.addEventListener('click', () => { skins = !box.open; }); box.addEventListener('toggle', () => { if (jobs.has(DRAWING)) table.stops(); });
        el('strong', '', running ? progress() : 'Миниатюры: ' + (things.length - missing.length) + ' из ' + things.length, about); if (running) about.firstChild.dataset.minis = '';
        el('small', '', own ? 'кожа этого чата: ' + own : 'кожа: ' + toneName(set), about);
        const inside = el('div', 'spv-edit', '', box);
        // The buttons come first, what they draw with is under them.
        const cost = source.provider !== 'novelai' ? 'Каждая картинка идёт отдельным запросом к твоему сервису и может быть платной.' : !source.free ? 'Защита Anlas выключена: каждая картинка может их потратить.' : source.limited ? 'Сейчас ' + source.modelName + ': эти картинки входят в бесплатный лимит V5 подписки Opus. У V4.5 такого лимита нет.' : 'Сейчас ' + source.modelName + ': на подписке Opus Anlas не тратятся.';
        const acts = el('div', 'spw-actions', '', inside);
        if (running) control(acts, 'Остановить', () => jobs.get(DRAWING)?.controller.abort(), { key: 'minis-stop' }).dataset.stops = DRAWING;
        else {
            if (missing.length) askTwice(control(acts, 'Нарисовать все миниатюры: ' + missing.length, () => {}, { glyph: 'brush', className: 'is-main', key: 'minis-all' }), 'Нарисовать ' + plural(missing.length, 'картинку', 'картинки', 'картинок') + '?', () => draw(missing));
            if (stale.length) askTwice(control(acts, 'Перерисовать прежние: ' + stale.length, () => {}, { glyph: 'brush', key: 'minis-anew', title: 'Те, что остались от другого тона кожи или прежнего описания' }), 'Перерисовать ' + plural(stale.length, 'картинку', 'картинки', 'картинок') + '?', () => draw(stale));
            if (!missing.length && !stale.length) el('p', 'spw-hint', 'Все миниатюры нарисованы.', acts);
        }
        el('p', 'spw-hint', 'Рисуются строго по одной, с паузой ' + closet().options.photoPause + ' сек. ' + cost, inside);
        const change = part => { Object.assign(closet().mini, part); kit.saveQuietly(); table.render(); };
        const swatches = el('div', 'spv-tones', '', inside); swatches.setAttribute('role', 'group'); swatches.setAttribute('aria-label', 'Тон кожи на миниатюрах');
        const at = UNDERTONES.findIndex(([id]) => id === set.under);
        for (const [id, name, , shades] of TONES) { const node = el('button', 'spv-tone', '', swatches); node.type = 'button'; node.dataset.key = 'tone-' + id; node.setAttribute('aria-pressed', String(id === set.tone)); el('i', '', '', node).style.background = shades[at]; el('span', '', name, node); node.addEventListener('click', () => change({ tone: id })); }
        const under = el('div', 'spw-source-pick is-three', '', inside); under.setAttribute('role', 'group'); under.setAttribute('aria-label', 'Подтон кожи');
        for (const [id, name] of UNDERTONES) control(under, name, () => change({ under: id }), { key: 'under-' + id }).setAttribute('aria-pressed', String(id === set.under));
        el('p', 'spw-hint', 'Тон один для всех миниатюр и всех героев. Готовые картинки сами не меняются.', inside);
        const skin = table.field(inside, 'Своя кожа только в этом чате', el('input'), 'chat-skin', chat.skin); skin.type = 'text'; skin.placeholder = chatId() ? 'Например: голубая кожа с веснушками' : 'Сначала открой чат'; skin.disabled = !chatId();
        const home = skin.dataset.half = String(chatId() || '');
        const keepSkin = () => {
            if (skin.dataset.held !== undefined || String(chatId() || '') !== home) return; // it is only being drawn again, or the words were for another chat
            const next = skin.value.replace(/\s+/g, ' ').trim(), vars = kit.context()?.chatMetadata && (kit.context().chatMetadata.variables ??= {});
            if (!vars || next === chatMinis(vars).skin) return;
            vars[CHAT_MINIS] = { ...chatMinis(vars), skin: next }; void Promise.resolve(kit.context().saveMetadata?.()).catch(error => say('Чат не сохранился: ' + String(error?.message || error), true)); queueMicrotask(() => table.render());
        };
        skin.addEventListener('change', keepSkin); skin.addEventListener('blur', keepSkin); // words carried over a redraw do not send "change"
        el('p', 'spw-hint', own ? 'Миниатюры с этой кожей видны только здесь. Сотри слова, и вернутся общие.' : 'Для серой, синей, розовой кожи или тифлинга. Такие миниатюры видны только в этом чате, общие не меняются.', inside);
        const choice = (label, key, value, options) => { const node = el('select'); for (const [id, name] of options) el('option', '', name, node).value = id; node.dataset.now = options.some(([id]) => id === value) ? value : options[0][0]; table.field(inside, label, node, key, node.dataset.now); return node; };
        // A redraw sends "change" to the field in focus: without the check of the value the window would draw itself for ever.
        if (source.styles?.length) choice('Стиль миниатюр', 'mini-style', set.style, [['now', 'Тот, что выбран сейчас'], ...source.styles.map(({ id, name }) => [id, name])]).addEventListener('change', event => { const { value } = event.target; if (value !== event.target.dataset.now) queueMicrotask(() => change({ style: value })); });
        if (source.models?.length) choice('Модель для миниатюр', 'mini-model', set.model, [['', 'Как в стиле'], ...source.models.map(({ id, name }) => [id, name])]).addEventListener('change', event => { const { value } = event.target; if (value !== event.target.dataset.now) queueMicrotask(() => change({ model: value })); });
    }

    /** The bag beside the mirror. `look`: what is being put together, null while nothing is chosen. A press puts a thing before the hero; in `tidy` it opens the thing. */
    function drawBag(parent, look) {
        const slot = table.part(), things = all(slot), words = table.words(), box = el('section', 'spv-bag', '', parent), head = el('div', 'spv-bag-head', '', box), reading = jobs.has(READING), running = jobs.has(DRAWING), hidden = bagThings(closet(), slot, true); follow();
        if (!things.length && !hidden.length) tidy = false;
        const title = el('h3', '', tidy ? 'Порядок: ' + words.bag.toLowerCase() : words.bag, head); title.dataset.key = 'bag-title';
        const row = el('div', 'spw-actions', '', head);
        const add = control(row, reading ? 'Смотрю на фото…' : 'Добавить', () => openMenu(add, 'Новые вещи', [
            { label: 'С фото', note: 'Помада, тушь, свотч или лицо: отметишь, что взять', glyph: 'camera', key: 'bag-photo', run: () => kit.pickFiles({ multiple: true }, files => void readPhotos(files)) },
            { label: 'Словами', note: 'Одна вещь, без модели', glyph: 'words', key: 'bag-words', run: () => { form = 'words'; table.render(); table.focus('bag-label'); } },
            table.extra(look),
        ]), { glyph: 'plus', key: 'bag-add' });
        add.disabled = reading; add.setAttribute('aria-haspopup', 'dialog');
        if (things.length || hidden.length) {
            const node = control(row, tidy ? 'Готово' : running ? progress() : 'Миниатюры', () => { tidy = !tidy; form = ''; picked = ''; table.render(); }, { glyph: tidy ? 'check' : 'brush', className: tidy ? 'is-main' : 'is-quiet', key: 'bag-tidy', title: tidy ? 'Вернуться к выбору' : 'Нарисовать картинки вместо значков, поправить или убрать вещи' });
            if (running && !tidy) node.querySelector('span').dataset.minis = '';
        }
        if (form === 'words') drawWords(box, look);
        drawFound(box, look);
        if (back?.slot === slot) { const line = el('div', 'spv-gone', '', box); el('span', '', 'Убрано: ' + lower(back.label), line).lang = 'ru'; control(line, 'Вернуть', () => { back.run(); back = null; kit.save(); say('Снова в косметичке.'); }, { glyph: 'plus', key: 'bag-back' }); }
        if (tidy && things.length) { drawSkins(box, things); el('p', 'spw-hint', 'Нажми на вещь, чтобы поправить её, нарисовать миниатюру или убрать.', box); }
        if (things.length) drawTiles(box, { look, pick: !tidy });
        else { const empty = el('div', 'spv-empty', '', box); el('h3', '', 'Пока пусто', empty); el('p', 'spw-hint', words.bagEmpty, empty); }
        if (tidy && hidden.length) control(el('div', 'spw-actions', '', box), 'Вернуть убранные: ' + hidden.length, () => { const keys = new Set(hidden.map(thing => thing.key)); closet().bagOff = closet().bagOff.filter(key => !keys.has(key)); back = null; kit.save(); say('Всё снова в косметичке.'); }, { className: 'is-quiet', key: 'bag-all-back', title: 'Они убраны из косметички, но ещё лежат в мейках' });
    }

    /** Miniatures of this chat lie in its own data. */
    const rename = (from, to) => { if (moveMini(closet(), table.vars(), from, to)) void Promise.resolve(kit.context().saveMetadata?.()).catch(error => say('Чат не сохранился: ' + String(error?.message || error), true)); };
    return {
        face, draw: drawBag, readPhotos, rename,
        works: id => id === DRAWING || id === READING,
        job: () => [READING, DRAWING].find(id => jobs.has(id)),
        reset: () => { kind = ''; needle = ''; picked = ''; form = ''; tidy = false; },
        /** Another person or another chat: what was removed there is not offered back here. */
        leave: () => { back = null; form = ''; picked = ''; },
        /** Miniatures of things that are nowhere any more go with their files. */
        sweep: () => { if (back || jobs.has(DRAWING)) return; const files = lostMinis(closet()); if (files.length) { kit.saveQuietly(); for (const file of files) void Promise.resolve(kit.dropImage(file)).catch(() => {}); } },
    };
}
