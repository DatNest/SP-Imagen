// The prompt editor by areas. It lives above an ordinary text field and that field stays the truth:
// drafts, checks and sending go on reading it as before.
import { splitPrompt, scenePieces, personPieces, replacePiece, replacePrinted, removePerson, mentions, viewLabel, headCount } from './prompt-areas.js';

const HUES = ['#d9688c', '#4f94d8', '#d08a2e', '#8f74dc', '#3f9f7c', '#b4688f'];
const SCENE = '#5b9c57', PRINTED = '#8b8b93';
const SUBJECT = { girl: 'девушка', boy: 'парень', cat: 'кошка', dog: 'собака', other: 'персонаж' };
const KIND = {
    opening: ['кадр', 'Общий вид кадра. Написал режиссёр.'], scene: ['фон и композиция', 'Место, свет и композиция. Написал режиссёр.'],
    tags: ['метка текста', 'Говорит художнику, что на картинке есть слова. Собрал код.'], borders: ['рамки', 'Рамки панелей. Собрал код.'], bubble: ['реплика', 'Облачко с репликой. Собрал код, те же слова стоят в «Надписях».'], lettering: ['надпись', 'Надпись внутри картинки. Собрал код, те же слова стоят в «Надписях».'],
    view: ['ракурс', 'Внешность из библиотеки'], skin: ['открытые области', 'Открытые области. Взяты из библиотеки.'], wear: ['одежда', 'Одежда на этой картинке.'],
    extra: ['дописано', 'Это добавил режиссёр: одежда, поза или детали.'], action: ['действие', 'Поза и действия. Написал режиссёр.'], looks: ['внешность', 'Эту внешность написал режиссёр, в библиотеке её нет.'], whole: ['описание', 'Описание персонажа целиком. Для этой картинки не записано, что из него взято из библиотеки.'],
};
const CSS = `
:host { display:block; min-width:0; color:inherit; font:14px/1.5 var(--st-font,system-ui,sans-serif); text-align:start;
  --line:color-mix(in srgb,currentColor 24%,transparent); --soft:color-mix(in srgb,currentColor 8%,transparent); --ink:color-mix(in srgb,currentColor 78%,transparent); }
:host([hidden]),[hidden] { display:none!important; }
*,*::before,*::after { box-sizing:border-box; }
.bar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-block-end:10px; }
.tabs { display:flex; gap:3px; padding:3px; border-radius:11px; background:var(--soft); }
button { min-height:36px; margin:0; padding:6px 12px; border:1px solid var(--line); border-radius:9px; background:transparent; color:inherit; font:inherit; cursor:pointer;
  transition:background-color .15s ease-out,scale .15s ease-out; }
.tabs button { border-color:transparent; border-radius:8px; }
.tabs button[aria-pressed=true] { background:color-mix(in srgb,currentColor 16%,transparent); font-weight:600; }
.undo { margin-inline-start:auto; }
button:active:not(:disabled) { scale:.96; }
button:disabled { opacity:.55; cursor:default; }
button.main { background:color-mix(in srgb,currentColor 14%,transparent); font-weight:600; }
@media(hover:hover) { button:hover:not(:disabled) { background:var(--soft); } .piece:hover { background:color-mix(in srgb,var(--hue) 38%,transparent); } }
:is(button,select,input,textarea,.piece):focus-visible { outline:2px solid currentColor; outline-offset:2px; }
.area { margin-block-end:10px; padding:10px 12px 12px; border-radius:14px; background:color-mix(in srgb,var(--hue) 11%,transparent); }
.head { display:flex; align-items:center; gap:9px; min-height:36px; margin-block-end:6px; }
.dot { flex:none; width:11px; height:11px; border-radius:50%; background:var(--hue); }
.name { display:flex; flex:1; flex-wrap:wrap; align-items:baseline; gap:0 9px; min-width:0; }
.head strong { font-weight:650; overflow-wrap:anywhere; }
.head small { color:var(--ink); font-size:13px; }
.head button { flex:none; max-width:55%; }
.text { margin:0; padding-inline-end:5px; font-size:14px; line-height:1.95; white-space:pre-wrap; overflow-wrap:anywhere; }
.plain { color:var(--ink); }
.piece { padding:2px 5px; border-radius:7px; background:color-mix(in srgb,var(--hue) 24%,transparent); -webkit-box-decoration-break:clone; box-decoration-break:clone; cursor:pointer; transition:background-color .15s ease-out; }
.piece[aria-expanded=true] { background:color-mix(in srgb,var(--hue) 44%,transparent); }
.piece b { margin-inline-end:6px; color:var(--ink); font-size:12px; font-weight:600; }
mark { padding:0 1px; border-bottom:2px dashed currentColor; background:transparent; color:inherit; font-weight:700; }
.sheet { display:grid; gap:9px; margin-block-start:11px; padding:11px; border:1px solid var(--line); border-radius:11px; }
.sheet p { margin:0; }
.sheet label { display:grid; gap:5px; font-weight:600; }
.row { display:flex; flex-wrap:wrap; gap:8px; }
textarea,select,input { width:100%; min-width:0; min-height:40px; margin:0; padding:8px 10px; border:1px solid var(--line); border-radius:9px; background:var(--field,var(--ness-input,var(--SmartThemeBlurTintColor,Canvas))); color:var(--ness-contrast-input,inherit); font:14px/1.5 var(--st-font,system-ui,sans-serif); }
textarea { min-height:96px; resize:vertical; }
option { background:var(--ness-input,var(--SmartThemeBlurTintColor,Canvas)); color:var(--ness-contrast-input,inherit); }
.note { margin:0 0 10px; padding:9px 12px; border-radius:11px; background:var(--soft); }
.note:empty { display:none; }
:host([data-busy]) .piece { opacity:.6; cursor:default; }
@media(max-width:767px),(pointer:coarse) { button { min-height:44px; } textarea,select,input { font-size:16px; } .area { padding:9px 10px 11px; } }
@media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none!important; } }
`;

/**
 * `field`: the text field of the whole prompt. `map`: what the code remembers about its pieces, changed in place.
 * `getTools()`: views from the library, the composition catalogue and the request that rewrites the scene.
 * `isLocked()`: a picture is being drawn from this text. `shown`: the element that hides together with the field.
 */
export function mountPromptAreas(field, { map = {}, kind = 'snapshot', getTools = async () => null, isLocked = () => false, shown = field, doc = document } = {}) {
    const host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' });
    host.setAttribute('data-prompt-areas', '');
    const el = (tag, cls = '', text = '', parent = null) => { const node = doc.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; parent?.append(node); return node; };
    const button = (text, parent, action, cls = '') => { const node = el('button', cls, text, parent); node.type = 'button'; node.addEventListener('click', action); return node; };
    root.append(Object.assign(doc.createElement('style'), { textContent: CSS }));
    const bar = el('div', 'bar', '', root), tabs = el('div', 'tabs', '', bar), note = el('p', 'note', '', root), list = el('div', '', '', root);
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Как показывать промпт'); note.setAttribute('role', 'status');
    const byParts = button('По частям', tabs, () => show(true)), whole = button('Весь текст', tabs, () => show(false));
    // What was typed in the whole text is one step of its own: going back never loses it silently.
    const keepTyped = () => { if (typed !== null && field.value !== typed) history.push({ text: typed, map: copyMap(), gone: [...gone] }); typed = parts ? null : field.value; };
    const undo = button('↶ Вернуть', bar, () => { if (request || isLocked()) return; commit(); keepTyped(); const last = history.pop(); if (last) { restoreMap(last.map); gone = last.gone; open = ''; write(last.text, false); if (typed !== null) typed = field.value; } }, 'undo');
    const history = [], library = new Map();
    let wished = () => false, gone = [], open = '', tools = null, request = null, closed = false, parts = true, focusOn = '', typed = null, editing = null;
    /** What is typed in an open part is taken in: nobody has to remember «Применить». Returns what moved in the text. */
    const commit = () => { const now = editing; editing = null; return now && !request && !isLocked() ? now.take() : null; };
    /** Nothing is changed under a picture that is being drawn, and the player is told so. */
    const held = () => { const why = isLocked(); if (why) note.textContent = typeof why === 'string' ? why : 'Картинка сейчас рисуется с этим текстом. Поправить его можно, когда она будет готова.'; return Boolean(why); };
    /** While the scene is rewritten nothing else can be changed, and it looks so. */
    const setBusy = (on, except = null) => { host.toggleAttribute('data-busy', on); for (const node of root.querySelectorAll('button')) if (node !== except) node.disabled = on; };

    // SillyTavern swipes and sends by keys: typing here is not for it. Escape still closes the window.
    host.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); });
    const copyMap = () => JSON.parse(JSON.stringify(map));
    const restoreMap = saved => { for (const key of Object.keys(map)) delete map[key]; Object.assign(map, saved); };
    const remember = () => { history.push({ text: field.value, map: copyMap(), gone: [...gone] }); };
    function write(text, keep = true) {
        if (keep && text !== field.value) remember();
        note.textContent = ''; // it told about the step before
        field.value = text;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        draw();
    }
    const known = (person, people) => {
        const twins = people.filter(item => item.name === person.name), saved = (map.people || []).filter(item => item.name === person.name);
        return saved[twins.findIndex(item => item.from === person.from)] || null;
    };
    /** One part gets other words (none: the part goes). The memory of the pieces goes along, so clothes stay clothes. */
    function change(piece, person, words) {
        let next = String(words || '').trim();
        const before = field.value, count = headCount(before);
        // The head count stands in the first part, but it belongs to the people, not to the description.
        if (!next && ['opening', 'scene'].includes(piece.kind) && count && count.from >= piece.from && count.to <= piece.to) next = count.words;
        remember(); open = '';
        const saved = person && ['view', 'skin', 'wear'].includes(piece.kind) ? known(person, splitPrompt(before).people) : null;
        if (saved) saved[piece.kind] = next;
        if (piece.kind === 'opening') map.opening = next.replace(/^(?:\d+\s*(?:girl|boy|cat|dog|other)s?\s*[,;]\s*)+/iu, '');
        if (piece.kind === 'borders') map.borders = next.replace(/^panel borders:\s*/iu, '');
        write(['bubble', 'lettering'].includes(piece.kind) ? replacePrinted(before, piece, next) : replacePiece(before, piece.from, piece.to, next), false);
        return { from: piece.from, shift: field.value.length - before.length };
    }
    const about = (piece, person) => piece.kind === 'view' && viewLabel(piece.preset) ? 'Ракурс: ' + viewLabel(piece.preset) + '. Внешность из библиотеки.'
        : piece.kind === 'looks' && person && library.get(person.name) ? 'Внешность. Ракурсы у этого персонажа в библиотеке не настроены, поэтому её записал режиссёр.' : KIND[piece.kind][1];

    function sheet(area, build) { const node = el('div', 'sheet', '', area); build(node); return node; }
    function pieceSheet(area, piece, words, person) {
        sheet(area, node => {
            el('p', '', about(piece, person), node);
            const area2 = doc.createElement('textarea');
            const views = person && library.get(person.name)?.views;
            if (piece.kind === 'view' && views && Object.keys(views).length) {
                const label = el('label', '', 'Другой ракурс', node), choice = el('select', '', '', label);
                if (!views[piece.preset]) { const own = el('option', '', 'Как сейчас', choice); own.value = ''; }
                for (const id of Object.keys(views)) { const option = el('option', '', viewLabel(id), choice); option.value = id; }
                choice.value = views[piece.preset] ? piece.preset : '';
                choice.addEventListener('change', () => { 
                    if (!choice.value || held()) return;
                    // What was typed here becomes a step of its own, «Вернуть» brings it back.
                    const preset = choice.value, own = area2.value.trim(), typedHere = editing?.differs() && own && field.value.slice(piece.from, piece.to) === words;
                    if (typedHere) change(piece, person, own);
                    focusOn = open; setView(person, typedHere ? { ...piece, to: piece.from + own.length } : piece, preset, views[preset]);
                });
            }
            area2.value = words; area2.spellcheck = false; area2.readOnly = held(); area2.addEventListener('focus', () => { area2.readOnly = held(); });
            el('label', '', 'Текст этой части', node).append(area2);
            const asIs = area2.value, differs = () => area2.value !== asIs;
            editing = { differs, take: () => differs() && field.value.slice(piece.from, piece.to) === words ? change(piece, person, area2.value) : null };
            const row = el('div', 'row', '', node);
            button('Применить', row, () => { if (held()) return; focusOn = open; if (!commit()) { open = ''; draw(); } }, 'main');
            // A numbered panel is counted at the start and named in the characters: one button cannot take it out.
            if (piece.kind !== 'borders' && !(piece.kind === 'scene' && piece.panel)) button(piece.kind === 'view' ? 'Убрать внешность' : 'Убрать эту часть', row, () => { if (held()) return; editing = null; focusOn = open; change(piece, person, ''); });
            const leave = button('Закрыть', row, () => { focusOn = open; open = ''; draw(); });
            area2.addEventListener('input', () => { leave.textContent = differs() ? 'Не менять' : 'Закрыть'; });
        });
    }
    function setView(person, piece, preset, words) {
        remember();
        const saved = known(person, splitPrompt(field.value).people);
        if (saved) Object.assign(saved, { preset, view: words });
        else (map.people ||= []).push({ name: person.name, id: '', preset, view: words, skin: '', wear: '' });
        write(replacePiece(field.value, piece.from, piece.to, words), false);
    }
    function sceneSheet(area) {
        sheet(area, node => {
            const catalog = tools?.catalog?.(kind) || {}, names = Object.keys(catalog);
            const label = el('label', '', 'Композиция из библиотеки', node), choice = el('select', '', '', label);
            const none = el('option', '', 'Не выбрана, только мои слова', choice); none.value = '';
            for (const name of names) { const option = el('option', '', name + (name === map.mood ? ' · сейчас' : ''), choice); option.value = name; }
            const wish = el('input', '', '', el('label', '', 'Или своими словами', node)); wish.type = 'text'; wish.placeholder = 'вид сверху, крупный план, контровой свет';
            el('p', '', 'Один запрос к текстовой модели. Меняется только сцена: персонажи, одежда и реплики останутся слово в слово.', node);
            const row = el('div', 'row', '', node), go = button('Переписать сцену', row, async () => {
                if (request) { request.abort(Error('stopped')); return; }
                if (held()) return;
                if (!choice.value && !wish.value.trim()) { note.textContent = 'Выбери композицию или напиши, что поменять.'; return; }
                const before = field.value, mood = choice.value, own = request = new AbortController();
                go.textContent = 'Остановить'; setBusy(true, go); choice.disabled = wish.disabled = true; note.textContent = 'Режиссёр переписывает сцену…';
                try {
                    const next = await tools.rewriteScene(kind, before, { mood, wish: wish.value.trim(), map }, own.signal);
                    if (closed || own.signal.aborted) return;
                    if (field.value !== before || isLocked()) throw Error('Пока шёл запрос, промпт изменился. Новая сцена не вставлена.');
                    setBusy(false); remember(); open = ''; map.opening = ''; map.mood = mood;
                    request = null; focusOn = 'scene'; write(next, false);
                    note.textContent = 'Сцена переписана. Прежнюю вернёт кнопка «Вернуть».';
                } catch (error) {
                    if (closed) return;
                    note.textContent = own.signal.aborted ? 'Остановлено. Промпт не изменён.' : String(error?.message || error);
                    go.textContent = 'Переписать сцену'; setBusy(false); choice.disabled = wish.disabled = false;
                } finally { if (request === own) request = null; }
            }, 'main');
            button('Закрыть', row, () => { focusOn = 'scene'; open = ''; draw(); });
            if (!tools?.rewriteScene) go.disabled = true;
            wished = () => Boolean(choice.value || wish.value.trim());
        });
    }
    /** Raw text of an area: every character of it is shown, the found pieces are tinted. */
    function fill(area, from, to, pieces, id, person, marks = []) {
        const text = field.value, body = el('p', 'text', '', area);
        const put = (parent, start, end) => {
            let at = start;
            for (const mark of marks) if (mark.from >= start && mark.to <= end) { parent.append(text.slice(at, mark.from)); el('mark', '', text.slice(mark.from, mark.to), parent); at = mark.to; }
            parent.append(text.slice(at, end));
        };
        let at = from, chosen = null;
        for (const [i, piece] of pieces.entries()) {
            if (piece.from > at) put(el('span', 'plain', '', body), at, piece.from);
            const key = id + ':' + i, node = el('span', 'piece', '', body), label = piece.kind === 'view' && viewLabel(piece.preset) ? 'ракурс: ' + viewLabel(piece.preset).toLowerCase() : KIND[piece.kind][0];
            node.setAttribute('role', 'button'); node.tabIndex = 0; node.setAttribute('aria-expanded', String(open === key)); node.dataset.key = key; node.dataset.from = piece.from;
            node.title = about(piece, person) + ' Нажми, чтобы изменить.';
            el('b', '', label + (piece.panel ? ', панель ' + piece.panel : ''), node); put(node, piece.from, piece.to);
            const toggle = () => {
                if (request || editing?.differs() && held()) return;
                const was = open === key, moved = commit();
                let next = key;
                if (moved) { // the text of the other part was taken in, this one may stand elsewhere now
                    const at = String(piece.from + (piece.from > moved.from ? moved.shift : 0));
                    next = [...list.querySelectorAll('.piece')].find(item => item.dataset.from === at)?.dataset.key || '';
                }
                open = was ? '' : next; focusOn = next; draw();
            };
            node.addEventListener('click', () => { if (!String(root.getSelection?.() || doc.getSelection?.() || '')) toggle(); });
            node.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } });
            if (open === key) chosen = piece;
            at = piece.to;
        }
        if (at < to) put(el('span', 'plain', '', body), at, to);
        if (chosen) pieceSheet(area, chosen, text.slice(chosen.from, chosen.to), person);
    }
    function block(hue, title, detail) {
        const area = el('section', 'area', '', list), head = el('div', 'head', '', area);
        area.style.setProperty('--hue', hue); area.setAttribute('aria-label', title);
        el('span', 'dot', '', head).setAttribute('aria-hidden', 'true'); const name = el('div', 'name', '', head); el('strong', '', title, name); if (detail) el('small', '', detail, name);
        return { area, head };
    }
    function draw() {
        if (closed) return;
        undo.hidden = !history.length;
        byParts.setAttribute('aria-pressed', String(parts)); whole.setAttribute('aria-pressed', String(!parts));
        list.hidden = !parts; shown.hidden = parts; shown.style.display = parts ? 'none' : '';
        if (!parts) return;
        const text = field.value, { base, people, printed } = splitPrompt(text), present = people.map(person => person.name);
        const left = gone.filter(name => !present.includes(name)).map(name => ({ name, found: mentions(text, name, present) })).filter(item => item.found.length);
        const marks = left.flatMap(item => item.found).sort((a, b) => a.from - b.from).filter((mark, i, all) => !i || mark.from >= all[i - 1].to);
        editing = null; wished = () => false;
        list.replaceChildren();
        const scene = block(SCENE, 'Сцена', map.mood ? 'композиция: ' + map.mood : 'фон и композиция'), change = button('Другая композиция', scene.head, () => { if (request || held()) return; commit(); open = open === 'scene' ? '' : 'scene'; focusOn = 'scene'; draw(); });
        change.dataset.key = 'scene'; change.setAttribute('aria-expanded', String(open === 'scene'));
        fill(scene.area, base.from, base.to, scenePieces(text, map), 's', null, marks);
        if (left.length) el('p', 'note', 'В промпте ещё упоминается ' + left.map(item => item.name).join(', ') + '. Эти места подчёркнуты: нажми на часть текста и поправь её или выбери «Другая композиция».', scene.area).style.margin = '10px 0 0';
        if (open === 'scene') sceneSheet(scene.area);
        people.forEach((person, i) => {
            const view = library.get(person.name), { area, head } = block(HUES[i % HUES.length], person.name || 'Без имени', SUBJECT[person.subject] + (view ? ', из библиотеки' : ''));
            button('Убрать', head, () => { if (request || held()) return; commit();
                const now = splitPrompt(field.value).people, who = now[i]; if (who?.name !== person.name) return;
                const count = headCount(field.value)?.words;
                remember(); gone = [...gone, person.name]; open = ''; focusOn = 'scene';
                const saved = known(who, now); if (saved) map.people.splice(map.people.indexOf(saved), 1);
                write(removePerson(field.value, i), false); note.textContent = person.name + ': персонаж убран' + (headCount(field.value)?.words !== count ? ', счёт людей исправлен.' : '. Счёт людей в промпте не изменился: если он там есть, поправь его в блоке «Сцена».'); }).setAttribute('aria-label', 'Убрать из кадра: ' + person.name);
            fill(area, person.from, person.to, personPieces(text, person, known(person, people) || {}, view?.views || {}), 'p' + i, person, marks);
        });
        if (printed) fill(block(PRINTED, 'Надписи', 'эти слова появятся на картинке').area, printed.from, printed.to, [], 't', null);
        if (focusOn) { const target = [...list.querySelectorAll('[data-key]')].find(node => node.dataset.key === focusOn) || list.querySelector('[data-key]'); focusOn = ''; target?.focus({ preventScroll: true }); }
        void lookUp(people);
    }
    /** Views come from the library once per name; the areas are drawn again when something was found. */
    async function lookUp(people) {
        const names = [...new Set(people.map(person => person.name))].filter(name => name && !library.has(name));
        if (!names.length || !tools?.views) return;
        for (const name of names) library.set(name, null);
        let found = false;
        for (const name of names) try { const entry = await tools.views(name, (map.people || []).find(item => item.name === name)?.id); if (entry) { library.set(name, entry); found = true; } } catch (error) { console.warn('[SP Imagen] prompt areas:', error); }
        // Never redraw under an open sheet: somebody may be typing there.
        if (found && !open) draw();
    }
    function show(value) { if (request || value === parts) return; commit(); keepTyped(); parts = value; typed = value ? null : field.value; open = ''; note.textContent = ''; draw(); if (!value) field.focus({ preventScroll: true }); }
    shown.before(host);
    draw();
    void Promise.resolve().then(getTools).then(value => { tools = value; if (!open || open === 'scene' && !wished()) draw(); }).catch(error => console.warn('[SP Imagen] prompt areas:', error));
    return { host,
        /** Before the text is used: the typed words are taken in. Returns why the text is not ready yet, or ''. */
        settle() {
            commit();
            if (request) return 'Режиссёр ещё переписывает сцену. Дождись ответа или нажми «Остановить» в блоке «Сцена».';
            return parts && open === 'scene' && wished() ? 'Новая композиция выбрана, но сцена ещё не переписана. Нажми «Переписать сцену» или закрой этот выбор.' : '';
        },
        get dirty() { return Boolean(editing?.differs() || request); },
        redraw: () => { if (parts && !open) draw(); }, showText: () => show(false), destroy() { closed = true; request?.abort(Error('closed')); host.remove(); } };
}
