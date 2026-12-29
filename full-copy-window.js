// The window "Копия SP Imagen": the whole extension goes into a suitcase and comes back out of it.
import { PARTS, copyFileName, countsOf, giveFile, makeDoc, openCopy, packCopy, picturesOf, putPictures, readDoc, restoreCopy, secretsOf, sharesFiles } from './full-copy.js';
import { isAppleTouch } from './picture-save.js';
import { weightText } from './chat-diet-window.js';

const make = (tag, className = '', text = '', parent = null) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; parent?.append(node); return node; };
export const plural = (count, one, few, many) => {
    const ten = count % 10, hundred = count % 100;
    return count + ' ' + (ten === 1 && hundred !== 11 ? one : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many);
};
const photos = count => plural(count, 'фото', 'фото', 'фото');
const NAMES = { library: 'Библиотека', wardrobe: 'Гардероб', styles: 'Стили', rest: 'Настройки и профили' };
/** What is in the part, in words. An empty text: there is nothing. */
export function partWords(part, counts) {
    const it = counts[part], some = [];
    const add = (count, ...forms) => { if (count) some.push(plural(count, ...forms)); };
    if (part === 'library') add(it.people, 'персонаж', 'персонажа', 'персонажей');
    if (part === 'styles') add(it.styles, 'стиль', 'стиля', 'стилей');
    if (part === 'wardrobe') {
        add(it.outfits, 'образ', 'образа', 'образов'); add(it.looks, 'запись столика', 'записи столика', 'записей столика');
        add(it.bag, 'вещь в косметичке', 'вещи в косметичке', 'вещей в косметичке'); add(it.places, 'место', 'места', 'мест');
    }
    if (part === 'rest') { some.push('промпты, оформление'); add(it.profiles, 'свой профиль', 'своих профиля', 'своих профилей'); }
    return some.join(', ');
}
export function whenText(value) {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return '';
    // The day stays with its month on a narrow screen.
    return date.toLocaleString('ru-RU', { day: 'numeric', month: 'long', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' }).replace(/^(\d+) /, '$1\u00a0');
}

// Behind stands the lid with its lining, in front of it the four things, then the case itself; the closed cover comes down last.
const CASE = `<ellipse class="spx-floor" cx="120" cy="165" rx="98" ry="7"/>
<g class="spx-lid"><rect class="spx-shell" x="28" y="14" width="184" height="92" rx="15"/><rect class="spx-lining" x="36" y="22" width="168" height="84" rx="9"/><path class="spx-quilt" d="M36 50 64 22M36 78l56-56M36 106l84-84M64 106l84-84M92 106l84-84M120 106l84-84M148 106l56-56M176 106l28-28M204 50l-28-28M204 78l-56-56M204 106l-84-84M176 106 92 22M148 106 64 22M120 106 36 22M92 106 36 50M64 106 36 78"/></g>
<g class="spx-item" data-part="library"><g transform="rotate(-9 58 78)"><rect class="spx-paper" x="38" y="46" width="42" height="62" rx="4"/><rect class="spx-fill" x="43" y="51" width="32" height="34" rx="2"/><circle class="spx-ink" cx="59" cy="63" r="6"/><path class="spx-ink" d="M47 85c1-10 6-13 12-13s11 3 12 13z"/></g></g>
<g class="spx-item" data-part="wardrobe"><path class="spx-line" d="M100 47c0-4 6-4 6 0 0 3-3 3-3 6l-13 8M103 53l13 8"/><path class="spx-fill" d="M93 60q10 7 20 0l4 6-6 13 11 31H84l11-31-6-13z"/><path class="spx-line" d="M95 79h16"/></g>
<g class="spx-item" data-part="styles"><rect class="spx-paper" x="130" y="52" width="26" height="58" rx="4" transform="rotate(-13 143 108)"/><rect class="spx-fill" x="133" y="50" width="26" height="60" rx="4"/><rect class="spx-deep" x="136" y="52" width="26" height="58" rx="4" transform="rotate(13 149 108)"/></g>
<g class="spx-item" data-part="rest"><g transform="rotate(7 184 80)"><rect class="spx-paper" x="167" y="50" width="34" height="60" rx="4"/><path class="spx-line" d="M174 60v22M184 60v22M194 60v22"/><circle class="spx-ink" cx="174" cy="67" r="3"/><circle class="spx-ink" cx="184" cy="76" r="3"/><circle class="spx-ink" cx="194" cy="64" r="3"/></g></g>
<g class="spx-base"><rect class="spx-shell" x="22" y="98" width="196" height="62" rx="14"/><path class="spx-stitch" d="M34 106h172M34 152h172"/><path class="spx-corner" d="M22 140v6a14 14 0 0 0 14 14h6zM218 140v6a14 14 0 0 1-14 14h-6z"/></g>
<g class="spx-cover"><path class="spx-handle" d="M98 74v-7a7 7 0 0 1 7-7h30a7 7 0 0 1 7 7v7"/><path class="spx-shell" d="M36 74h168a14 14 0 0 1 14 14v12H22V88a14 14 0 0 1 14-14z"/><path class="spx-stitch" d="M34 82h172"/></g>
<g class="spx-lock"><rect x="60" y="92" width="16" height="20" rx="3"/><rect x="164" y="92" width="16" height="20" rx="3"/></g>`;
function suitcase(parent) {
    const box = make('div', 'spx-case', '', parent), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    box.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 240 174'); svg.innerHTML = CASE; box.append(svg);
    const item = part => svg.querySelector('[data-part="' + part + '"]');
    return {
        box, shut: value => { box.dataset.shut = String(value); },
        put: (part, inside) => { item(part).dataset.in = String(inside); },
        // The thing of the row under the finger looks out of the case.
        peek: (row, part) => { for (const [event, on] of [['pointerenter', true], ['pointerleave', false]]) row.addEventListener(event, () => item(part).toggleAttribute('data-peek', on)); },
    };
}

/**
 * `here`: the SillyTavern side, see restoreCopy, and also { readBefore(): text or null, storePicture, blocked(): text, made(value), madeAt() }.
 */
export function createFullCopy({ shell, here, notify, reload = () => globalThis.location.reload(), host = globalThis }) {
    let writing = false;
    function open() {
        const window = shell('SP Imagen · Копия SP Imagen', 'spi-suitcase', { back: true });
        const room = make('div', 'spx-room', '', window.dialog), status = make('p', 'spi-status spx-status', '', window.dialog);
        status.setAttribute('role', 'status');
        let job = null, gone = false, restored = false;
        const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('is-bad', bad); };
        void Promise.resolve(window.closed).then(() => { gone = true; job?.abort(); if (restored) reload(); });
        const button = (parent, text, run, main = false) => { const node = make('button', 'menu_button' + (main ? ' spi-primary' : ''), text, parent); node.type = 'button'; node.addEventListener('click', run); return node; };
        const stage = (title, note) => {
            const top = make('div', 'spx-top'), scene = suitcase(top), words = make('div', 'spx-words', '', top);
            return { top, scene, title: make('strong', '', title, words), note: make('span', '', note, words), words };
        };
        const progress = parent => {
            const box = make('div', 'spx-progress', '', parent), text = make('span', '', '', box), bar = make('progress', '', '', box), stop = button(box, 'Отменить', () => job?.abort());
            bar.setAttribute('aria-label', 'Готовность'); box.hidden = true;
            return { box, show: on => { box.hidden = !on; }, stop: on => { stop.hidden = !on; }, step: label => (done, all) => { text.textContent = all ? label + ': ' + done + ' из ' + all : label + '…'; bar.max = all || 1; bar.value = all ? done : 1; } };
        };
        const failure = error => job?.signal.aborted ? 'Отменено, ничего не изменилось.' : String(error?.message || error);

        /* ---------- into the suitcase ---------- */
        async function home() {
            room.replaceChildren(); say('Смотрю, что лежит в SP Imagen…');
            const now = await here.read();
            if (gone) return;
            say('');
            const counts = countsOf(makeDoc(now)), last = whenText(here.madeAt()), look = stage('Вся SP Imagen одним файлом', last ? 'Последняя копия: ' + last + '.' : 'Копий ещё не было.');
            look.scene.shut(false);
            const rows = make('ul', 'spx-list');
            for (const part of PARTS) {
                const row = make('li', 'spx-row', '', rows), text = make('span', 'spx-text', '', row), words = part === 'library' && now.trouble ? 'не читается, в копию не попадёт' : partWords(part, counts) || 'пока пусто';
                make('strong', '', NAMES[part], text); make('small', '', words, text);
                look.scene.put(part, true); look.scene.peek(row, part);
            }
            const rest = make('p', 'spx-rest', 'Все фото гардероба, библиотеки и стилей тоже внутри. Не входят ключи доступа, чаты и картинки из чатов.');
            const run = progress(null), box = make('div', 'spx-work');
            const main = button(box, 'Скачать копию', () => void pack(), true); main.classList.add('spx-go');
            let ready = null;
            const give = async () => {
                const how = await giveFile(ready.blob, ready.name, host);
                if (how === 'cancelled') { say('Файл не сохранён. Он готов, можно нажать ещё раз.'); return; }
                here.made(new Date().toISOString());
                look.note.textContent = how === 'shared' ? 'Файл передан телефону. Загляни в «Файлы», что он там лежит.' : 'Файл лежит в загрузках, его имя начинается на SP-Imagen.';
                if (!sharesFiles(ready.blob, ready.name, host)) main.textContent = 'Скачать ещё раз';
            };
            async function pack() {
                if (ready) { await give().catch(error => say(String(error?.message || error), true)); return; }
                if (job) return;
                job = new AbortController(); main.disabled = true; pick.disabled = true; say(''); run.show(true); run.stop(true); run.step('Собираю')(0, 0);
                for (const part of PARTS) look.scene.put(part, false);
                try {
                    const fresh = await here.read(), secrets = secretsOf(fresh.settings), doc = makeDoc({ ...fresh, version: here.version });
                    requestAnimationFrame(() => { for (const part of PARTS) look.scene.put(part, true); });
                    const done = await packCopy({ doc, secrets, signal: job.signal, step: run.step('Складываю фото') });
                    if (gone) return;
                    ready = { blob: done.blob, name: copyFileName() };
                    look.scene.shut(true); look.title.textContent = 'Копия готова: ' + weightText(done.blob.size);
                    look.note.textContent = 'Внутри ' + photos(done.pictures) + '.';
                    if (fresh.trouble) say('Библиотека персонажей не прочиталась, поэтому её в копии нет: ' + fresh.trouble, true);
                    else if (done.lost.length) say('На сервере не нашлось ' + photos(done.lost.length) + ', в копии их нет. В самой SP Imagen они тоже не открываются.');
                    const apple = isAppleTouch(host.navigator);
                    main.textContent = apple ? 'Сохранить файл' : 'Скачать ещё раз';
                    // An iPhone gives a file away only right after a press, so there it is a press of its own.
                    if (apple) look.note.textContent += sharesFiles(ready.blob, ready.name, host) ? ' Нажми «Сохранить файл» и выбери «Сохранить в Файлы».' : ' Нажми «Сохранить файл».';
                    else await give();
                } catch (error) { if (!gone) { say(failure(error), !job.signal.aborted); for (const part of PARTS) look.scene.put(part, true); } }
                finally { job = null; run.show(false); main.disabled = false; pick.disabled = false; }
            }

            const back = make('section', 'spx-back'), words = make('div', 'spx-text', '', back);
            make('strong', '', 'Восстановить из копии', words); make('small', '', 'Выбери файл .zip, который скачался отсюда. Сначала покажу, что в нём.', words);
            const file = make('input', '', '', back); file.type = 'file'; file.hidden = true; file.tabIndex = -1;
            const pick = button(back, 'Выбрать файл', () => file.click());
            file.addEventListener('change', () => { const chosen = file.files?.[0]; file.value = ''; if (chosen) void look_into(chosen); });
            for (const event of ['dragover', 'dragleave', 'drop']) back.addEventListener(event, e => {
                e.preventDefault(); back.toggleAttribute('data-over', event === 'dragover');
                if (event === 'drop' && !job && e.dataTransfer?.files?.[0]) void look_into(e.dataTransfer.files[0]);
            });
            room.replaceChildren(look.top, rows, rest, box, back);
            box.append(run.box);
            void undoRow();
        }
        async function look_into(chosen) {
            say('Открываю копию…');
            try { const copy = await openCopy(chosen); if (!gone) { say(''); await choose(copy, chosen.size); } }
            catch (error) { if (!gone) say(String(error?.message || error), true); }
        }
        async function undoRow() {
            let doc = null;
            try { const text = await here.readBefore(); if (text) doc = readDoc(text); } catch { return; }
            if (!doc || gone || !room.querySelector('.spx-back')) return;
            const row = make('section', 'spx-back spx-undo', '', room), words = make('div', 'spx-text', '', row);
            make('strong', '', 'Вернуть как было', words);
            make('small', '', 'До восстановления ' + whenText(doc.made) + '. Коснётся: ' + (doc.parts || PARTS).map(part => NAMES[part].toLowerCase()).join(', ') + '.', words);
            button(row, 'Посмотреть', () => void choose({ doc, has: () => false, size: () => 0, picture: () => null, before: true }, 0));
        }

        /* ---------- out of the suitcase ---------- */
        async function choose(copy, size) {
            const now = await here.read();
            if (gone) return;
            const inside = countsOf(copy.doc), today = countsOf(makeDoc(now)), offered = copy.before ? PARTS.filter(part => !copy.doc.parts || copy.doc.parts.includes(part)) : PARTS;
            const empty = part => part === 'library' ? !inside.library.people : part !== 'rest' && !partWords(part, inside), picked = new Set(offered.filter(part => !empty(part) || copy.before && (part !== 'library' || copy.doc.library)));
            const look = stage(copy.before ? 'Как было до восстановления' : 'Копия от ' + whenText(copy.doc.made), copy.before ? 'Состояние на ' + whenText(copy.doc.made) + '.' : weightText(size) + ', внутри ' + photos(picturesOf(copy.doc).filter(copy.has).length) + '.');
            look.scene.shut(true); requestAnimationFrame(() => look.scene.shut(false));
            const rows = make('div', 'spx-list'), hint = make('p', 'spx-rest'), box = make('div', 'spx-work'), run = progress(null);
            const sync = () => {
                for (const part of PARTS) look.scene.put(part, picked.has(part));
                const torn = picked.has('wardrobe') !== picked.has('library') && offered.includes('wardrobe') && offered.includes('library') && !empty('library') && !empty('wardrobe');
                hint.textContent = 'Отмеченное заменит то, что в SP Imagen сейчас. Нынешнее сохранится здесь же, строкой «Вернуть как было».'
                    + (torn ? ' Гардероб привязан к персонажам библиотеки: если вернуть что-то одно, образы могут остаться без хозяина.' : '');
                go.disabled = !picked.size || Boolean(job);
            };
            for (const part of offered) {
                const row = make('label', 'spx-row is-choice', '', rows), check = make('input', '', '', row), text = make('span', 'spx-text', '', row), none = part === 'library' && !copy.doc.library;
                check.type = 'checkbox'; check.checked = picked.has(part); check.disabled = none;
                make('strong', '', NAMES[part], text);
                const line = make('small', '', '', text); make('b', '', none ? (copy.before ? 'Тогда была пуста, останется нынешняя' : 'В копии нет') : (copy.before ? 'Тогда: ' : 'В копии: ') + (partWords(part, inside) || 'пусто'), line);
                if (part !== 'rest') make('span', '', 'Сейчас: ' + (partWords(part, today) || 'пусто'), line);
                check.addEventListener('change', () => { if (check.checked) picked.add(part); else picked.delete(part); sync(); });
                look.scene.peek(row, part);
            }
            const go = button(box, copy.before ? 'Вернуть как было' : 'Вернуть отмеченное', () => void bring(), true); go.classList.add('spx-go');
            const other = button(box, 'Назад', () => void home());
            const note = make('p', 'spx-rest', 'Ключи доступа остаются нынешние. Если Таверна открыта ещё на одном устройстве или в другой вкладке, закрой её там, иначе старые настройки запишутся поверх.');
            async function bring() {
                if (job || writing) return;
                const why = here.blocked(); if (why) { say(why, true); return; }
                const parts = PARTS.filter(part => picked.has(part));
                let wrote = false;
                job = new AbortController(); say(''); run.show(true); run.stop(true); rows.inert = true; other.disabled = true; sync();
                try {
                    const put = copy.before ? { sent: 0, missing: [] } : await putPictures({ copy, parts, store: here.storePicture, signal: job.signal, step: run.step('Возвращаю фото') });
                    job.signal.throwIfAborted();
                    const late = here.blocked(); if (late) throw new Error(late + ' Ничего не изменилось.');
                    writing = wrote = true; run.stop(false); run.step('Записываю и проверяю')(0, 0);
                    const done = await restoreCopy({ doc: copy.doc, parts, here });
                    restored = true;
                    if (gone) { notify('success', 'Копия вернулась. Обновляю страницу.'); reload(); return; }
                    finish(done, put.missing.length);
                } catch (error) {
                    // The window was closed in the middle of writing: the failure must be heard all the same.
                    if (gone) { if (wrote) notify('error', String(error?.message || error)); } else say(failure(error), !job.signal.aborted);
                } finally { writing = false; job = null; run.show(false); if (!restored && !gone) { rows.inert = false; other.disabled = false; sync(); } }
            }
            room.replaceChildren(look.top, rows, hint, box, note);
            box.append(run.box);
            sync(); look.title.tabIndex = -1; look.title.focus({ preventScroll: true });
        }
        function finish(done, missing) {
            const look = stage('Готово, всё вернулось', done.parts.map(part => NAMES[part]).join(', ') + '.');
            look.scene.shut(false); for (const part of PARTS) look.scene.put(part, !done.parts.includes(part));
            const words = make('p', 'spx-rest', (missing ? 'В копии не было ' + photos(missing) + ', эти карточки останутся без картинки. ' : '')
                + (done.keys.length ? 'Ключей в копии нет. Подключи заново: SP Imagen → Настройки → ' + done.keys.map(name => '«' + name + '»').join(' и ') + '. ' : '')
                + 'Осталось обновить страницу. Если закрыть окно, она обновится сама.');
            const box = make('div', 'spx-work'), go = button(box, 'Обновить страницу', () => reload(), true); go.classList.add('spx-go');
            room.replaceChildren(look.top, words, box); go.focus({ preventScroll: true });
        }
        if (writing) say('Копия ещё записывается. Страница обновится сама.');
        else void home().catch(error => say(String(error?.message || error), true));
        return window.closed;
    }
    return { open };
}
