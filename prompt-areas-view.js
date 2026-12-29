// The prompt editor by areas. It lives above an ordinary text field and that field stays the truth:
// drafts, checks and sending go on reading it as before.
import { frameWords } from './frame-picker.js';
import { splitPrompt, scenePieces, personPieces, byPanels, replacePiece, replacePrinted, removePerson, mentions, viewLabel, headCount, knownPerson, phrases, withoutPhrase } from './prompt-areas.js';
import { matches } from './prompt-wardrobe.js';
import { looseCover, withoutHiddenFigure } from './loose-fit.js';
import { ROW_CSS, waitingRow } from './waiting-view.js';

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
.closet { display:grid; gap:9px; min-width:0; padding-block-start:11px; border-block-start:1px solid var(--line); }
.rail { display:grid; grid-template-columns:repeat(auto-fill,minmax(84px,1fr)); grid-auto-rows:max-content; align-items:start; gap:8px; max-height:300px; padding:4px; overflow-y:auto; }
button.outfit { display:flex; flex-direction:column; gap:3px; min-width:0; padding:4px 4px 7px; border-color:transparent; border-radius:12px; text-align:start; line-height:1.3; content-visibility:auto; contain-intrinsic-size:auto 90px auto 160px; }
button.outfit[aria-pressed=true] { border-color:currentColor; background:color-mix(in srgb,var(--hue) 34%,transparent); font-weight:600; }
.photo { position:relative; flex:none; display:grid; place-items:center; width:100%; aspect-ratio:3/4; margin-block-end:3px; overflow:hidden; border-radius:8px; background:var(--soft); }
.photo img { width:100%; height:100%; object-fit:cover; object-position:top; transition:scale .25s ease-out; }
.photo svg { width:52%; color:var(--ink); transform-origin:50% 12%; transition:rotate .25s ease-out; }
.photo::after { content:'✓'; position:absolute; inset-block-start:5px; inset-inline-end:5px; display:grid; place-items:center; width:22px; height:22px; border-radius:50%; background:var(--hue); color:#fff; font-size:13px; font-weight:700; opacity:0; scale:.25; transition:opacity .15s ease-out,scale .15s ease-out; }
.outfit[aria-pressed=true] .photo::after { opacity:1; scale:1; }
.called { display:-webkit-box; overflow:hidden; font-size:13px; overflow-wrap:anywhere; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
.outfit small { overflow:hidden; color:var(--ink); font-size:12px; font-weight:400; text-overflow:ellipsis; white-space:nowrap; }
.sure { display:grid; gap:7px; padding:11px; border-radius:11px; background:color-mix(in srgb,var(--hue) 18%,transparent); animation:rise .18s ease-out; }
.sure strong,.sure p { overflow-wrap:anywhere; }
/* While the model answers, the block is only the moving picture and the stop button; the note says the same to a screen reader. */
.is-wait > :not(.wait,.row),.is-wait > .row > :not(.main) { display:none; }
.note.is-told { position:absolute; width:1px; height:1px; margin:0; padding:0; overflow:hidden; clip-path:inset(50%); }
.kit { margin-block-end:12px; border:1px solid var(--line); border-radius:14px; }
.kit summary { display:flex; flex-wrap:wrap; align-items:center; gap:4px 9px; min-height:44px; padding:8px 12px; border-radius:13px; cursor:pointer; list-style:none; }
.kit summary::-webkit-details-marker { display:none; }
.kit summary:focus-visible { outline:2px solid currentColor; outline-offset:-3px; }
.kit summary::before { content:''; flex:none; width:7px; height:7px; margin-inline:2px 3px; border:solid currentColor; border-width:0 2px 2px 0; rotate:-45deg; transition:rotate .15s ease-out; }
.kit[open] summary::before { rotate:45deg; }
.kit summary strong { font-weight:650; }
.fact { padding:1px 8px; border-radius:7px; background:var(--soft); font-size:13px; }
.kit-in { display:grid; gap:11px; padding:2px 12px 12px; }
.line { display:grid; grid-template-columns:92px minmax(0,1fr); gap:4px 10px; align-items:start; }
.line > span { padding-block-start:6px; color:var(--ink); font-size:13px; overflow-wrap:anywhere; }
.chips { display:flex; flex-wrap:wrap; gap:6px; min-width:0; }
button.chip { display:inline-flex; align-items:center; gap:7px; max-width:100%; min-height:32px; padding:4px 9px; border-color:color-mix(in srgb,var(--hue) 55%,transparent); border-radius:9px; background:color-mix(in srgb,var(--hue) 13%,transparent); font-size:13.5px; line-height:1.3; text-align:start; overflow-wrap:anywhere; }
.chip::after { content:''; flex:none; width:11px; height:11px; background:linear-gradient(45deg,transparent 43%,currentColor 43% 57%,transparent 57%),linear-gradient(-45deg,transparent 43%,currentColor 43% 57%,transparent 57%); opacity:.7; transition:rotate .15s ease-out,opacity .15s ease-out; }
.chip small { color:var(--ink); font-size:12.5px; }
.ask { display:grid; gap:9px; padding-block-start:12px; border-block-start:1px solid var(--line); }
.ask p { margin:0; color:var(--ink); font-size:13px; text-wrap:pretty; }
.ask label { display:grid; gap:5px; font-weight:600; }
.ask textarea { min-height:62px; }
.past { margin:0; padding:0; display:grid; gap:4px; list-style:none; font-size:13px; }
.past li { padding-inline-start:18px; position:relative; overflow-wrap:anywhere; }
.past li::before { content:'✓'; position:absolute; inset-inline-start:2px; color:var(--ink); }
@media(hover:hover) { button.chip:hover:not(:disabled) { background:color-mix(in srgb,var(--hue) 30%,transparent); } .chip:hover::after { rotate:90deg; opacity:1; } .kit summary:hover { background:var(--soft); } }
@media(max-width:520px) { .line { grid-template-columns:minmax(0,1fr); } .line > span { padding-block-start:0; } }
@media(max-width:767px),(pointer:coarse) { button.chip { min-height:40px; } }
@keyframes rise { from { opacity:0; translate:0 6px; } }
@media(hover:hover) { .outfit:hover img { scale:1.05; } .outfit:hover svg { rotate:-7deg; } }
@media(max-width:767px),(pointer:coarse) { button { min-height:44px; } textarea,select,input { font-size:16px; } .rail { grid-template-columns:repeat(auto-fill,minmax(66px,1fr)); gap:6px; padding:2px; } .area { padding:9px 10px 11px; } }
${ROW_CSS}@media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none!important; animation:none!important; } }
`;
/** What an image rating is called, the player reads it among the facts of the picture. */
const RATING = { sfw: 'SFW', nsfw: 'NSFW' };
const BY_CODE = ['bubble', 'lettering', 'borders', 'tags'];
const HANGER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.8 6.200a2.200 2.200 0 1 1 3.300 1.900c-.7.4-1.100.9-1.100 1.600v.8l8.300 5.700c1.200.8.6 2.800-.9 2.800H4.600c-1.500 0-2.100-2-.9-2.800l8.300-5.700"/></svg>';

/**
 * `field`: the text field of the whole prompt. `map`: what the code remembers about its pieces, changed in place.
 * `getTools()`: views from the library, the composition catalogue and the request that rewrites the scene.
 * `story()`: what happens in the posts, for a correction by a wish. `check(prompt)`: throws when such a prompt may not be sent.
 * `facts`: what else is settled for this picture, the format for one.
 * `isLocked()`: a picture is being drawn from this text. `shown`: the element that hides together with the field.
 */
export function mountPromptAreas(field, { map = {}, kind = 'snapshot', getTools = async () => null, isLocked = () => false, shown = field, story = () => '', check = () => {}, facts = [], doc = document } = {}) {
    const host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' });
    host.setAttribute('data-prompt-areas', '');
    const el = (tag, cls = '', text = '', parent = null) => { const node = doc.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; parent?.append(node); return node; };
    const button = (text, parent, action, cls = '') => { const node = el('button', cls, text, parent); node.type = 'button'; node.addEventListener('click', action); return node; };
    root.append(Object.assign(doc.createElement('style'), { textContent: CSS }));
    const bar = el('div', 'bar', '', root), tabs = el('div', 'tabs', '', bar), note = el('p', 'note', '', root), list = el('div', '', '', root);
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Как показывать промпт'); note.setAttribute('role', 'status');
    const byParts = button('По частям', tabs, () => show(true)), whole = button('Весь текст', tabs, () => show(false));
    /** The framings were named for the scene as the director wrote it. One picture with another scene is judged by its words; the panels of a page are read anyway. */
    const forgetFrames = () => { if (scenePieces(field.value, map).some(piece => piece.panel)) return; delete map.frame; for (const person of map.people || []) delete person.frame; };
    const sceneWords = text => scenePieces(text, map).filter(piece => ['opening', 'scene'].includes(piece.kind)).map(piece => text.slice(piece.from, piece.to)).join('; ');
    // What was typed in the whole text is one step of its own: going back never loses it silently.
    const keepTyped = () => { if (typed !== null && field.value !== typed) { history.push({ text: typed, map: copyMap(), gone: [...gone] }); if (sceneWords(typed) !== sceneWords(field.value)) forgetFrames(); } typed = parts ? null : field.value; };
    const undo = button('↶ Вернуть', bar, () => { if (request || isLocked()) return; commit(); keepTyped(); const last = history.pop(); if (last) { restoreMap(last.map); gone = last.gone; open = ''; write(last.text, false); if (typed !== null) typed = field.value; } }, 'undo');
    const history = [], library = new Map();
    let wished = () => false, gone = [], open = '', tools = null, request = null, closed = false, parts = true, focusOn = '', typed = null, editing = null, picked = '', requestName = '', kitOpen = true, wishText = '';
    /** What is typed in an open part is taken in: nobody has to remember «Применить». Returns what moved in the text. */
    const commit = () => { const now = editing; editing = null; return now && !request && !isLocked() ? now.take() : null; };
    /** Nothing is changed under a picture that is being drawn, and the player is told so. */
    const held = () => { const why = isLocked(); if (why) note.textContent = typeof why === 'string' ? why : 'Картинка сейчас рисуется с этим текстом. Поправить его можно, когда она будет готова.'; return Boolean(why); };
    /** While the scene is rewritten nothing else can be changed, and it looks so. */
    const setBusy = (on, except = null) => { host.toggleAttribute('data-busy', on); for (const node of root.querySelectorAll('button')) if (node !== except) node.disabled = on; };

    /** The moving picture instead of the block that has asked for it. Returns what puts the block back. */
    const waiting = (block, kind, text, count) => {
        const node = waitingRow(doc, { kind, text, count }); node.setAttribute('aria-hidden', 'true');
        block.prepend(node); block.classList.add('is-wait'); note.classList.add('is-told'); note.textContent = text + '…';
        block.scrollIntoView?.({ block: 'nearest' });
        return () => { node.remove(); block.classList.remove('is-wait'); note.classList.remove('is-told'); };
    };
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
    const known = (person, people) => knownPerson(map, person, people);
    /** One part gets other words (none: the part goes). The memory of the pieces goes along, so clothes stay clothes. */
    function change(piece, person, words, extra = {}, stay = false) {
        let next = String(words || '').trim();
        const before = field.value, count = headCount(before);
        // The head count stands in the first part, but it belongs to the people, not to the description.
        if (!next && ['opening', 'scene'].includes(piece.kind) && count && count.from >= piece.from && count.to <= piece.to) next = count.words;
        remember(); if (!stay || !next) open = '';
        const saved = person && ['view', 'skin', 'wear'].includes(piece.kind) ? known(person, splitPrompt(before).people) : null;
        if (saved) saved[piece.kind] = next;
        if (saved && piece.kind === 'wear' && next && !saved.was) saved.was = before.slice(piece.from, piece.to); // the photo of these clothes is compared with it
        if (saved && piece.kind === 'wear' && !next) saved.look = null; // no clothes in the text, no photo of them either
        if (saved) Object.assign(saved, extra);
        if (piece.kind === 'opening') map.opening = next.replace(/^(?:\d+\s*(?:girl|boy|cat|dog|other)s?\s*[,;]\s*)+/iu, '');
        if (['opening', 'scene'].includes(piece.kind)) forgetFrames();
        if (piece.kind === 'borders') map.borders = next.replace(/^panel borders:\s*/iu, '');
        write(['bubble', 'lettering'].includes(piece.kind) ? replacePrinted(before, piece, next) : replacePiece(before, piece.from, piece.to, next), false);
        const view = piece.kind === 'wear' && person ? refit(person) : null;
        return { from: view ? Math.min(view, piece.from) : piece.from, shift: field.value.length - before.length };
    }
    /** The person as it stands in the text now, and its view from the library. */
    function viewOf(person) {
        const entry = library.get(person.name), people = splitPrompt(field.value).people, now = people.find(item => item.from === person.from);
        if (!entry?.views || !now) return null;
        const view = personPieces(field.value, now, known(now, people) || {}, entry.views).find(item => item.kind === 'view');
        return view ? { entry, now, view } : null;
    }
    /** The library words of a view, fitted to the clothes that stand beside them: loose ones hide the figure, as in a new picture. */
    function fitted(person, view, words) {
        const found = viewOf(person), now = found?.now || person, text = field.value;
        const clothes = view ? text.slice(now.from, view.from) + ', ' + text.slice(view.to, now.to) : text.slice(now.from, now.to);
        return withoutHiddenFigure(words, looseCover(clothes), { prose: Boolean(found?.entry.prose) });
    }
    /**
     * Other clothes, the same view: the figure goes under loose ones and comes back under tight ones.
     * Only words the library gave are changed: a view written by hand stays as it is. Returns where the view stands, or null.
     */
    function refit(person) {
        const found = viewOf(person), raw = found && found.entry.views[found.view.preset];
        if (!raw) return null;
        const { view } = found, words = field.value.slice(view.from, view.to), prose = Boolean(found.entry.prose);
        const ours = [[false, false], [true, false], [false, true], [true, true]].some(([top, bottom]) => withoutHiddenFigure(raw, { top, bottom }, { prose }).trim() === words.trim());
        const next = ours && fitted(person, view, raw).trim();
        if (!next || next === words.trim()) return null;
        putView(found.now, view, view.preset, next);
        return view.from;
    }
    const about = (piece, person) => piece.kind === 'view' && viewLabel(piece.preset) ? 'Ракурс: ' + viewLabel(piece.preset) + '. Внешность из библиотеки.'
        : piece.kind === 'looks' && person && library.get(person.name) ? 'Внешность. Ракурсы у этого персонажа в библиотеке не настроены, поэтому её записал режиссёр.'
        : piece.kind === 'action' && piece.panel ? 'Поза и действия ' + (/\D/u.test(piece.panels || '') ? 'в этих панелях' : 'в этой панели') + '. Написал режиссёр.'
        : piece.kind === 'whole' && piece.lead ? 'Описание персонажа до панелей. Для этой картинки не записано, что из него взято из библиотеки.' : KIND[piece.kind][1];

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
            // One garment, one trait: taken out alone, no request is needed for that.
            const small = BY_CODE.includes(piece.kind) ? [] : phrases(field.value, piece);
            if (small.length > 1) {
                const box = el('div', '', '', node), told = el('p', 'plain', 'Убрать по одному, без запроса:', box), chips = el('div', 'chips', '', box);
                box.style.cssText = 'display:grid;gap:7px'; told.setAttribute('aria-hidden', 'true'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Убрать по одному');
                for (const phrase of small) chip(chips, field.value.slice(phrase.from, phrase.to), '', () => takeOut(piece, person, phrase, true), 'x' + chips.children.length);
                area2.addEventListener('input', () => { box.style.display = differs() ? 'none' : 'grid'; });
            }
            const row = el('div', 'row', '', node);
            button('Применить', row, () => { if (held()) return; focusOn = open; if (!commit()) { open = ''; draw(); } }, 'main');
            // A numbered panel is counted at the start and named in the characters: one button cannot take it out.
            if (piece.kind !== 'borders' && !(piece.kind === 'scene' && piece.panel)) button(piece.kind === 'view' ? 'Убрать внешность' : 'Убрать эту часть', row, () => { if (held()) return; editing = null; focusOn = open; change(piece, person, ''); });
            const leave = button('Закрыть', row, () => { focusOn = open; open = ''; draw(); });
            area2.addEventListener('input', () => { leave.textContent = differs() ? 'Не менять' : 'Закрыть'; });
            if (piece.kind === 'wear' && person) hangers(node, piece, words, person, area2);
        });
    }
    function chip(parent, text, small, action, key) {
        const node = button('', parent, () => { if (request || held()) return; focusOn = key; action(); }, 'chip'), words = el('span', '', text, node);
        if (small) { words.append(' '); el('small', '', small, words); }
        node.title = 'Убрать'; node.setAttribute('aria-label', 'Убрать: ' + text); node.dataset.key = key; return node;
    }
    /** One phrase goes. `inside`: its part is open and stays so. */
    function takeOut(piece, person, phrase, inside = false) {
        const words = field.value.slice(phrase.from, phrase.to), moved = commit();
        // What was typed in an open part has moved the text: the phrase is looked for again.
        const shift = moved && moved.from < piece.from ? moved.shift : 0, here = { ...piece, from: piece.from + shift, to: piece.to + shift }, there = { from: phrase.from + shift, to: phrase.to + shift };
        if (field.value.slice(there.from, there.to) !== words) { draw(); note.textContent = 'Эта часть только что изменилась. Нажми ещё раз.'; return; }
        const now = person && splitPrompt(field.value).people.find(item => item.from === person.from + shift && item.name === person.name) || person;
        change(here, now, withoutPhrase(field.value, here, there), {}, inside); (map.dropped ||= []).push(words);
        note.textContent = 'Убрано: ' + words + '.';
    }
    /** Everything the picture is made of, at one glance: what is not wanted goes by one tap, no request is sent for that. */
    function kit(text, base, people) {
        const box = el('details', 'kit', '', list), head = el('summary', '', '', box), body = el('div', 'kit-in', '', box); let n = 0;
        box.open = kitOpen; box.addEventListener('toggle', () => { kitOpen = box.open; });
        el('strong', '', 'Собрано для картинки', head);
        for (const fact of [...facts, RATING[map.rating], map.mood && 'композиция: ' + map.mood, map.place && 'место: ' + map.place]) if (fact) el('span', 'fact', fact, head);
        const line = (label, hue) => { const row = el('div', 'line', '', body), name = el('span', '', label, row), chips = el('div', 'chips', '', row); row.style.setProperty('--hue', hue); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', label); return { row, name, chips }; };
        const parts = (label, hue, pieces, person) => {
            const small = pieces.flatMap(piece => phrases(text, piece).map(phrase => ({ piece, phrase })));
            if (!small.length) return;
            const { chips } = line(label, hue);
            for (const { piece, phrase } of small) chip(chips, text.slice(phrase.from, phrase.to), '', () => { open = ''; takeOut(piece, person, phrase); }, 'k' + n++);
        };
        if (people.length) {
            const { chips } = line('В кадре', SCENE);
            people.forEach((person, i) => {
                const saved = known(person, people), view = frameWords(saved?.frame) || viewLabel(saved?.preset).toLowerCase();
                chip(chips, person.name || 'Без имени', view, () => dismiss(i, person.name), 'k' + n++).style.setProperty('--hue', HUES[i % HUES.length]);
            });
        }
        people.forEach((person, i) => parts('Одежда · ' + person.name, HUES[i % HUES.length], personPieces(text, person, known(person, people) || {}, library.get(person.name)?.views || {}).filter(piece => piece.kind === 'wear'), person));
        const scene = scenePieces(text, map);
        parts('Кадр', SCENE, scene.filter(piece => piece.kind === 'opening'), null);
        // The panels of a page are read below: here they would be a wall of words.
        parts('Место и свет', SCENE, scene.filter(piece => piece.kind === 'scene' && !piece.panel), null);
        ask(body);
    }
    /** A correction in the player's own words. This one does cost a request. */
    function ask(parent) {
        if (!tools?.rewritePrompt) return;
        const box = el('div', 'ask', '', parent); box.style.setProperty('--hue', SCENE);
        const label = el('label', '', 'Что поправить?', box), wish = el('textarea', '', '', label);
        wish.value = wishText; wish.placeholder = 'Встала у окна, без плаща, вид сверху'; wish.addEventListener('input', () => { wishText = wish.value; });
        if (map.wishes?.length) { const past = el('ul', 'past', '', box); past.setAttribute('aria-label', 'Уже исправлено по пожеланиям'); for (const words of map.wishes) el('li', '', words, past); }
        el('p', '', 'Режиссёр увидит этот промпт без всего, что убрано, и прошлые пожелания. Крестикам запрос не нужен.', box);
        const row = el('div', 'row', '', box), go = button('Отправить режиссёру · 1 запрос', row, async () => {
            if (request) { request.abort(Error('stopped')); return; }
            if (held()) return;
            const words = wish.value.trim();
            if (!words) { note.textContent = 'Напиши, что поправить.'; wish.focus(); return; }
            commit(); // redraws when something was typed below: the button of this very row may be gone
            const before = field.value, own = request = new AbortController(), saved = copyMap(), live = go.isConnected ? { box, go, wish } : { box: list.querySelector('.ask'), go: list.querySelector('.ask .main'), wish: list.querySelector('.ask textarea') };
            requestName = 'Режиссёр ещё исправляет промпт. Дождись ответа или нажми «Остановить».';
            live.go.textContent = 'Остановить'; setBusy(true, live.go); live.wish.disabled = true;
            const back = waiting(live.box, 'pen', 'Режиссёр правит промпт', words);
            try {
                const next = await tools.rewritePrompt(kind, before, { wish: words, map: saved, story: story() }, own.signal);
                if (closed || own.signal.aborted) return;
                if (field.value !== before || isLocked()) throw Error('Пока шёл запрос, промпт изменился. Правка не вставлена.');
                check(next.prompt, next.map);
                back(); setBusy(false); request = null; remember(); open = ''; wishText = '';
                const same = sceneWords(before) === sceneWords(next.prompt);
                restoreMap(next.map); write(next.prompt, false); if (!same) forgetFrames();
                note.textContent = (next.prompt === before ? 'Режиссёр ничего не поменял.' : 'Промпт исправлен.' + (next.came.length ? ' В кадре теперь: ' + next.came.join(', ') + '.' : '') + (next.gone.length ? ' Больше нет: ' + next.gone.join(', ') + '.' : '') + ' Прежний вернёт кнопка «Вернуть».');
                draw(); list.querySelector('.kit summary')?.focus({ preventScroll: true }); note.scrollIntoView?.({ block: 'nearest' });
            } catch (error) {
                if (closed) return;
                back(); note.textContent = own.signal.aborted ? 'Остановлено. Промпт не изменён.' : String(error?.message || error);
                live.go.textContent = 'Отправить режиссёру · 1 запрос'; setBusy(false); live.wish.disabled = false; note.scrollIntoView?.({ block: 'nearest' });
            } finally { if (request === own) request = null; }
        }, 'main');
    }
    /** Somebody leaves the picture: the section, the head count, the balloons. */
    function dismiss(i, name) {
        commit();
        const now = splitPrompt(field.value).people, who = now[i]; if (who?.name !== name) return;
        const count = headCount(field.value)?.words;
        remember(); gone = [...gone, name]; open = ''; focusOn ||= 'scene';
        const saved = known(who, now); if (saved) map.people.splice(map.people.indexOf(saved), 1);
        (map.dropped ||= []).push(name); write(removePerson(field.value, i), false); note.textContent = name + ': персонаж убран' + (headCount(field.value)?.words !== count ? ', счёт людей исправлен.' : '. Счёт людей в промпте не изменился: если он там есть, поправь его в «Сцене».');
    }
    /** The wardrobe under the text of the clothes: find an outfit, tap it, agree to the replacement. */
    function hangers(sheetNode, piece, words, person, typedIn) {
        const place = el('section', 'closet', '', sheetNode); place.hidden = true;
        void ready.then(async () => {
            const all = await tools?.wardrobe?.list({ name: person.name, id: known(person, splitPrompt(field.value).people)?.id }) || [];
            if (closed || !place.isConnected || !all.length) return;
            place.hidden = false;
            const search = el('input', '', '', el('label', '', 'Заменить нарядом из гардероба', place)); search.type = 'search'; search.placeholder = 'Название или вещь'; search.autocomplete = 'off';
            const rail = el('div', 'rail', '', place), none = el('p', 'none', 'Ничего не нашлось.', place), sure = el('div', 'sure', '', place), cards = [];
            rail.setAttribute('role', 'group'); rail.setAttribute('aria-label', 'Наряды'); none.hidden = sure.hidden = true;
            none.setAttribute('role', 'status'); sure.setAttribute('aria-live', 'polite');
            const Watch = doc.defaultView?.IntersectionObserver, near = Watch && new Watch(rows => { for (const { isIntersecting, target } of rows) if (isIntersecting) { near.unobserve(target); target.src = target.dataset.src; } }, { root: rail, rootMargin: '240px' });
            const bare = photo => { photo.innerHTML = HANGER; };
            for (const outfit of all) {
                const card = button('', rail, event => {
                    if (request || held()) return;
                    pick(card.getAttribute('aria-pressed') === 'true' ? null : outfit); stopAt(card);
                    if (!event.detail) sure.querySelector('button')?.focus({ preventScroll: true }); // chosen with a key: the question is next
                }, 'outfit'), photo = el('span', 'photo', '', card);
                photo.setAttribute('aria-hidden', 'true'); card.title = outfit.name;
                if (outfit.picture) {
                    const image = el('img', '', '', photo); image.alt = ''; image.decoding = 'async'; image.addEventListener('error', () => bare(photo), { once: true });
                    if (near) { image.dataset.src = outfit.picture; near.observe(image); } else image.src = outfit.picture;
                } else bare(photo);
                el('span', 'called', outfit.name, card); if (outfit.whose) el('small', '', outfit.whose, card);
                cards.push({ card, outfit });
            }
            // One stop for Tab, arrows inside: nobody walks through hundreds of outfits to reach the rest of the window.
            const stopAt = card => { for (const item of cards) item.card.tabIndex = item.card === card ? 0 : -1; };
            rail.addEventListener('keydown', event => {
                const seen = cards.map(item => item.card).filter(card => !card.hidden), at = seen.indexOf(root.activeElement);
                if (at < 0) return;
                const wide = seen.filter(card => card.offsetTop === seen[0].offsetTop).length, to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + wide, ArrowUp: at - wide, Home: 0, End: seen.length - 1 }[event.key];
                if (to === undefined) return;
                event.preventDefault(); const next = seen[to]; if (next) { stopAt(next); next.focus(); }
            });
            const pick = outfit => {
                picked = outfit ? outfit.name : ''; sure.replaceChildren(); sure.hidden = !outfit;
                for (const item of cards) item.card.setAttribute('aria-pressed', String(item.outfit === outfit));
                if (!outfit) return;
                el('strong', '', outfit.name, sure); el('p', 'plain', outfit.wears.join(', '), sure);
                el('p', '', (outfit.partial ? 'Это отдельные вещи: они встанут на место похожих, остальное описание одежды останется.' : 'Нынешнее описание одежды заменится целиком.') + ' Меняется только эта картинка.'
                    + (outfit.translate ? ' Сначала один запрос к текстовой модели: перевести вещи на английский.' : ''), sure);
                const row = el('div', 'row', '', sure), go = button('Заменить', row, () => void replace(outfit, go), 'main');
                if (outfit.picture && tools.viewImage) { const look = button('Показать крупно', row, () => tools.viewImage(look, outfit.picture, outfit.name)); }
                button('Отмена', row, () => { const { card } = cards.find(item => item.outfit === outfit); pick(null); card.focus({ preventScroll: true }); });
                sure.scrollIntoView?.({ block: 'nearest' });
            };
            let begun = 0;
            const replace = async (outfit, go) => {
                // A quick second tap on the same button is not a wish to stop.
                if (request) { if (outfit.translate && Date.now() - begun > 700) request.abort(Error('stopped')); return; }
                if (held()) return;
                begun = Date.now();
                const before = field.value, own = request = new AbortController(), people = splitPrompt(before).people, typedHere = editing?.differs() ? typedIn.value.trim() : '';
                requestName = 'Наряд ещё переводится на английский. Дождись ответа или нажми «Остановить».';
                if (outfit.translate) go.textContent = 'Остановить'; setBusy(true, go); typedIn.readOnly = search.disabled = true;
                const back = outfit.translate ? waiting(sure, 'words', 'Перевожу вещи', '«' + outfit.name + '»') : () => {};
                try {
                    const next = await tools.wardrobe.dress({ outfitId: outfit.id, kind, prompt: before, map, index: people.findIndex(item => item.from === person.from), now: typedHere || words }, own.signal);
                    if (closed || own.signal.aborted) return;
                    if (field.value !== before || isLocked()) throw Error('Пока шёл запрос, промпт изменился. Одежда не заменена.');
                    back(); request = null; setBusy(false); focusOn = open;
                    // What was typed here becomes a step of its own, «Вернуть» brings it back.
                    let here = piece; const key = open;
                    if (typedHere) { change(piece, person, typedHere); here = { ...piece, to: piece.from + typedHere.length }; focusOn = key; }
                    change(here, person, next.text, { look: next.look, was: '' });
                    note.textContent = '«' + outfit.name + '» теперь в описании.' + (next.cut ? ' Того, что не видно в этом кадре, в нём нет.' : '') + ' Прежнюю одежду вернёт кнопка «Вернуть».'
                        + (known(person, splitPrompt(field.value).people)?.skin ? ' В промпте есть часть «открытые области»: проверь, подходит ли она к новой одежде.' : '');
                    root.activeElement?.scrollIntoView?.({ block: 'nearest' });
                } catch (error) {
                    if (closed) return;
                    back(); note.textContent = own.signal.aborted ? 'Остановлено. Одежда не изменена.' : String(error?.message || error);
                    go.textContent = 'Заменить'; setBusy(false); typedIn.readOnly = Boolean(isLocked()); search.disabled = false;
                } finally { if (request === own) request = null; }
            };
            search.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
            search.addEventListener('input', () => {
                let found = 0;
                for (const { card, outfit } of cards) { card.hidden = !matches(outfit, search.value); if (!card.hidden) found++; }
                none.hidden = found > 0; rail.hidden = !found; rail.scrollTop = 0; stopAt(cards.find(({ card }) => !card.hidden)?.card);
                // What is not on the screen any more must not be put on by the button below.
                if (cards.some(({ card }) => card.hidden && card.getAttribute('aria-pressed') === 'true')) pick(null);
            });
            pick(null); stopAt(cards[0].card);
        }).catch(error => { place.hidden = true; console.warn('[SP Imagen] prompt wardrobe:', error); });
    }
    function setView(person, piece, preset, words) {
        remember();
        putView(person, piece, preset, fitted(person, piece, words).trim() || words);
    }
    function putView(person, piece, preset, words) {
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
                requestName = 'Режиссёр ещё переписывает сцену. Дождись ответа или нажми «Остановить» в блоке «Сцена».';
                go.textContent = 'Остановить'; setBusy(true, go); choice.disabled = wish.disabled = true;
                const back = waiting(node, 'pen', 'Переписываю сцену', mood || wish.value.trim());
                try {
                    const next = await tools.rewriteScene(kind, before, { mood, wish: wish.value.trim(), map }, own.signal);
                    if (closed || own.signal.aborted) return;
                    if (field.value !== before || isLocked()) throw Error('Пока шёл запрос, промпт изменился. Новая сцена не вставлена.');
                    back(); setBusy(false); remember(); open = ''; map.opening = ''; map.mood = mood; delete map.frame; for (const person of map.people || []) delete person.frame; // named for the former scene
                    request = null; focusOn = 'scene'; write(next, false);
                    note.textContent = 'Сцена переписана. Прежнюю вернёт кнопка «Вернуть».';
                } catch (error) {
                    if (closed) return;
                    back(); note.textContent = own.signal.aborted ? 'Остановлено. Промпт не изменён.' : String(error?.message || error);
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
            el('b', '', label + (piece.panel ? (/\D/u.test(piece.panels || '') ? ', панели\u00a0' : ', панель\u00a0') + (piece.panels || piece.panel) : ''), node); put(node, piece.from, piece.to);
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
        editing = null; picked = ''; wished = () => false;
        list.replaceChildren();
        kit(text, base, people);
        const scene = block(SCENE, 'Сцена', map.mood ? 'композиция: ' + map.mood : 'фон и композиция'), change = button('Другая композиция', scene.head, () => { if (request || held()) return; commit(); open = open === 'scene' ? '' : 'scene'; focusOn = 'scene'; draw(); });
        change.dataset.key = 'scene'; change.setAttribute('aria-expanded', String(open === 'scene'));
        fill(scene.area, base.from, base.to, byPanels(text, scenePieces(text, map)), 's', null, marks);
        if (left.length) el('p', 'note', 'В промпте ещё упоминается ' + left.map(item => item.name).join(', ') + '. Эти места подчёркнуты: нажми на часть текста и поправь её или выбери «Другая композиция».', scene.area).style.margin = '10px 0 0';
        if (open === 'scene') sceneSheet(scene.area);
        people.forEach((person, i) => {
            const view = library.get(person.name), { area, head } = block(HUES[i % HUES.length], person.name || 'Без имени', SUBJECT[person.subject] + (view ? ', из библиотеки' : ''));
            button('Убрать', head, () => { if (request || held()) return; focusOn = 'scene'; dismiss(i, person.name); }).setAttribute('aria-label', 'Убрать из кадра: ' + person.name);
            fill(area, person.from, person.to, byPanels(text, personPieces(text, person, known(person, people) || {}, view?.views || {})), 'p' + i, person, marks);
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
        for (const name of names) try { const entry = await tools.views(name, (map.people || []).find(item => item.name === name)?.id, people.filter(person => person.name === name).map(person => field.value.slice(person.from, person.to)).join('\n')); if (entry) { library.set(name, entry); found = true; } } catch (error) { console.warn('[SP Imagen] prompt areas:', error); }
        // Never redraw under an open sheet: somebody may be typing there.
        if (found && !open) draw();
    }
    function show(value) { if (request || value === parts) return; commit(); keepTyped(); parts = value; typed = value ? null : field.value; open = ''; note.textContent = ''; draw(); if (!value) field.focus({ preventScroll: true }); }
    shown.before(host);
    const ready = Promise.resolve().then(getTools).then(value => { tools = value; });
    draw();
    void ready.then(() => { if (!open || open === 'scene' && !wished()) draw(); }).catch(error => console.warn('[SP Imagen] prompt areas:', error));
    return { host,
        /** Before the text is used: the typed words are taken in. Returns why the text is not ready yet, or ''. */
        settle() {
            const chosen = parts && picked;
            commit(); if (!parts) keepTyped();
            if (request) return requestName;
            if (parts && wishText.trim()) return 'Пожелание «' + wishText.trim() + '» написано, но ещё не отправлено режиссёру. Отправь его или сотри.';
            if (parts && picked) return 'Наряд «' + picked + '» выбран, но одежда в промпте прежняя. Нажми «Заменить» или «Отмена» под нарядами.';
            if (chosen) return 'Наряд «' + chosen + '» не поставлен: в промпт попал текст, набранный вручную. Проверь одежду и отправь ещё раз.';
            return parts && open === 'scene' && wished() ? 'Новая композиция выбрана, но сцена ещё не переписана. Нажми «Переписать сцену» или закрой этот выбор.' : '';
        },
        get dirty() { return Boolean(editing?.differs() || request); },
        redraw: () => { if (parts && !open) draw(); }, showText: () => show(false), destroy() { closed = true; request?.abort(Error('closed')); host.remove(); } };
}
