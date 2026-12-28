import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAYOUT_PLACES, applyLayout, cardTags, emptyViews, layoutMessages, parseLayout, unplacedTags } from '../tag-layout.js';
import { openTagLayoutWindow } from '../tag-layout-view.js';
import { createAppearanceBoard, parseBaseTags } from '../appearance-board.js';
import { normalizeAppearanceModeCatalog } from '../appearance-mode-state.js';
import { visibleAppearanceRanges, resolveScrapbookAppearance } from '../appearance-visibility.js';
import { characterNameKeys, findCharacter } from '../character-identity.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';

const base = 'young woman, green eyes, freckles, long red hair, slim figure, dragon tattoo on the back;';
const tag = text => parseBaseTags(base).find(t => t.text === text);
const shown = (state, view) => visibleAppearanceRanges(state.ranges, view, state.selections, false).map(r => r.text);

test('A tag that stands in no angle is unplaced, an angle with nothing of its own is empty', () => {
    const state = { base, ranges: [], selections: { face: [tag('green eyes')], head: [tag('green eyes')] } };
    assert.deepEqual(unplacedTags(state).map(t => t.text), ['young woman', 'freckles', 'long red hair', 'slim figure', 'dragon tattoo on the back']);
    assert.deepEqual(cardTags(state).find(t => t.text === 'green eyes').views, ['face', 'head']);
    assert.deepEqual(emptyViews(state), ['upper_front', 'upper_back', 'full_front', 'full_back', 'arms', 'legs']);
    const always = { base, ranges: [], selections: { always: [tag('young woman')], face: [tag('green eyes')] } };
    assert.ok(emptyViews(always).includes('full_back'), '«Всегда» does not fill a side');
});

test('The request numbers the tags, carries the editable rule and keeps the answer format', () => {
    const tags = cardTags({ base, ranges: [], selections: {} });
    const [system, user] = layoutMessages({ tags: tags.slice(1, 3), all: tags, missing: ['full_back'], add: false, prompt: 'MY OWN RULE' });
    assert.match(system.content, /^MY OWN RULE/);
    assert.match(system.content, /ANSWER FORMAT/);
    assert.match(system.content, /Leave "added" as an empty list/);
    assert.doesNotMatch(user.content, /SIDES WITH NOTHING/, 'without the tick nothing is asked to be written');
    assert.match(user.content, /2\. green eyes\n3\. freckles$/);
    const [withAdd, asked] = layoutMessages({ tags, all: tags, missing: ['full_back'], add: true });
    assert.equal(withAdd.content.startsWith(CODE_PROMPT_DEFAULTS.tag_layout), true, 'an empty prompt falls back to the default');
    assert.match(withAdd.content, /Never invent a new feature/);
    assert.match(asked.content, /SIDES WITH NOTHING IN THEM: full body from behind/);
    assert.ok(CODE_PROMPT_LABELS.tag_layout, 'the prompt is listed among the editable ones');
});

test('The answer is read out of talk around it; a refusal or an empty answer is no answer', () => {
    const tags = cardTags({ base, ranges: [], selections: {} });
    const raw = 'Here you go:\n```json\n{"tags":[{"n":1,"places":["whole"]},{"n":4,"places":["HAIR","nowhere"]},{"n":99,"places":["face"]},{"n":3,"places":[]}],"added":[{"tag":"red hair, falling down the back","places":["back"]},{"tag":"","places":["back"]}]}\n```';
    const layout = parseLayout(raw, tags);
    assert.deepEqual([...layout.placed], [[1, ['whole']], [4, ['hair']]]);
    assert.deepEqual(layout.added, [{ text: 'red hair falling down the back', places: ['back'] }], 'a comma inside a new tag would split it');
    assert.deepEqual(layout.skipped.map(t => t.n), [2, 3, 5, 6]);
    assert.equal(parseLayout("I'm sorry, I can't help with that.", tags), null);
    assert.equal(parseLayout('', tags), null);
    assert.equal(parseLayout('{"tags":[]}', tags), null);
    assert.equal(parseLayout('{"tags":[{"n":1,"places":["moon"]}]}', tags), null);
    const near = parseLayout('{"tags":[{"n":2,"places":"hand, Torso"},{"n":3,"places":["upper_back","eye","eyes"]},{"n":5,"place":"body"}]}', tags);
    assert.deepEqual([...near.placed], [[2, ['hands', 'chest']], [3, ['back', 'eyes']], [5, ['figure']]], 'near words and places written in one line count, each once');
});

test('Laid out: each tag goes to its angles, «Всегда» alone, the skipped keep their old place', () => {
    const state = { base, ranges: [], selections: { face: [tag('green eyes'), tag('slim figure')], exclude_full_back: [tag('dragon tattoo on the back')] } };
    const tags = cardTags(state);
    const layout = parseLayout(JSON.stringify({ tags: [
        { n: 1, places: ['whole', 'figure'] }, { n: 2, places: ['eyes'] }, { n: 4, places: ['hair'] }, { n: 6, places: ['back'] },
    ], added: [{ tag: 'Freckles', places: ['face'] }, { tag: 'braid lying on the back', places: ['back'] }] }), tags);
    const done = applyLayout(state, layout);
    const next = done.state;
    assert.equal(next.base, base.slice(0, -1) + ', braid lying on the back;', 'a tag the card has is never added twice');
    assert.deepEqual(shown(next, 'always'), ['young woman']);
    assert.deepEqual(shown(next, 'face'), ['green eyes', 'slim figure'], 'slim figure was skipped and stays');
    assert.deepEqual(shown(next, 'full_back'), ['long red hair', 'dragon tattoo on the back', 'braid lying on the back']);
    assert.deepEqual(next.selections.exclude_full_back, [], 'a tag placed by the answer is no longer excluded there');
    assert.ok(!shown(next, 'legs').length);
    assert.equal(done.placed, 4);
    assert.deepEqual(done.added, ['braid lying on the back']);
    assert.deepEqual(done.skipped, ['freckles', 'slim figure']);
    assert.equal(done.views.always, 1);
    assert.equal(done.views.full_back, 3);
});

test('Laid out anew: a tag leaves the angles it had before', () => {
    const state = { base, ranges: [], selections: { face: [tag('long red hair')], legs: [tag('long red hair')] } };
    const next = applyLayout(state, parseLayout('{"tags":[{"n":4,"places":["back"]}]}', cardTags(state))).state;
    assert.deepEqual(shown(next, 'face'), []);
    assert.deepEqual(shown(next, 'legs'), []);
    assert.deepEqual(shown(next, 'upper_back'), ['long red hair']);
});

test('Prose cards get their new tags after the last sentence', () => {
    const prose = 'A tall woman with green eyes.';
    const state = { base: prose, ranges: [], selections: {} };
    const next = applyLayout(state, { placed: new Map(), added: [{ text: 'hair tied back', places: ['hair'] }], skipped: [] }, { format: 'prose' }).state;
    assert.equal(next.base, 'A tall woman with green eyes. hair tied back.');
    const loose = applyLayout({ base: 'A tall woman with green eyes', ranges: [], selections: {} }, { placed: new Map(), added: [{ text: 'Hair tied back', places: ['hair'] }, { text: 'A braid on the back', places: ['back'] }], skipped: [] }, { format: 'prose' }).state;
    assert.equal(loose.base, 'A tall woman with green eyes. Hair tied back. A braid on the back.', 'a sentence follows a sentence, never a comma');
    assert.deepEqual(shown(loose, 'head'), ['Hair tied back']);
    assert.deepEqual(shown(loose, 'full_back'), ['Hair tied back', 'A braid on the back']);
    assert.equal(applyLayout({ base: 'tall, green eyes;', ranges: [], selections: {} }, { placed: new Map(), added: [{ text: 'hair tied back', places: ['hair'] }, { text: 'braid', places: ['back'] }], skipped: [] }).state.base, 'tall, green eyes, hair tied back, braid;');
    assert.deepEqual(shown(next, 'head'), ['hair tied back']);
});

test('Every place leads to an angle the board has', () => {
    for (const [place, views] of Object.entries(LAYOUT_PLACES)) assert.ok(views.length, place);
});

test('Names spelled the English way meet their Russian spelling', () => {
    const meet = (a, b) => characterNameKeys(a).some(k => characterNameKeys(b).includes(k));
    assert.ok(meet('Agatha', 'Агата'));
    for (const [name, last] of [['Agatha', 'agatha'], ['София', 'sofiya'], ['Bertha', 'bertha'], ['Мия', 'miya'], ['Lena', 'lena']]) {
        assert.equal(characterNameKeys(name).at(-1), last, 'the key people are kept by does not move: ' + name);
    }
    assert.ok(meet('Bertha', 'Берта'));
    assert.ok(meet('Sophia', 'София'));
    assert.ok(!meet('Bertha', 'Бруна'));
    const records = new Map([['agata_1', { name: 'Агата' }], ['mia_2', { name: 'Мия' }]]);
    assert.equal(findCharacter(records, { name: 'Agatha' })?.id, 'agata_1');
});

test('Scrapbook finds «Агата» by «Agatha», and a name it cannot place tells the player what to do', () => {
    const records = new Map([['agata_1', { name: 'Агата' }], ['mia_2', { name: 'Мия' }]]);
    assert.equal(resolveScrapbookAppearance('Agatha', '[[NESS_VIS:agata_1:full_front]]', records), '[[NESS_VIS:agata_1:head]]');
    assert.throws(() => resolveScrapbookAppearance('Somebody', '[[NESS_VIS:mia_2:full_front]]', records), /добавь «Somebody» в «Другие имена и псевдонимы»/, 'a marker under a strange name is not trusted');
});

function makeUI() {
    class E {
        constructor(type, text = '', parent = null, name = '') { this.type = type; this.textContent = text || ''; this.value = ''; this.className = name || ''; this.parentElement = parent; this.children = []; this.hidden = false; this.disabled = false; this.checked = false; this.open = false; this.style = {}; this.dataset = {}; this.attributes = {}; this.title = ''; this.classList = { add: (...names) => { this.className = [...new Set([...this.className.split(' ').filter(Boolean), ...names])].join(' '); } }; }
        appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
        insertBefore(child, before) { if (child.parentElement) { const at = child.parentElement.children.indexOf(child); if (at >= 0) child.parentElement.children.splice(at, 1); } const index = this.children.indexOf(before); this.children.splice(index < 0 ? this.children.length : index, 0, child); child.parentElement = this; return child; }
        replaceChildren() { this.children = []; }
        setAttribute(name, value) { this.attributes[name] = String(value); }
        addEventListener() {}
        querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
        querySelectorAll(selector) { const pool = []; (function walk(root) { for (const child of root.children) { pool.push(child); walk(child); } })(this); if (selector.startsWith('.')) return pool.filter(x => x.className.split(' ').includes(selector.slice(1))); return pool.filter(x => x.type === selector); }
        focus() {} select() {}
        remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(x => x !== this); }
        contains(target) { for (let p = target; p; p = p.parentElement) if (p === this) return true; return false; }
        closest() { return null; }
        getBoundingClientRect() { return { top: 0, bottom: 200, left: 0, right: 300, width: 100, height: 40 }; }
        get text() { return this.textContent + this.children.map(c => c.text).join(' '); }
    }
    const parent = new E('div');
    const el = (type, text, p = undefined, name = '') => { const node = new E(type, text, p || null, name); if (p) p.appendChild(node); return node; };
    const button = (text, p, fn, name = '') => { const node = el('button', text, p, 'ness-button ' + name); node.onclick = fn; return node; };
    return { parent, el, button, input: () => el('input'), clear: node => { node.children = []; } };
}

function stand({ answer, cut = false, jail = { on: false, text: '' }, start = { base, ranges: [], selections: { face: [tag('green eyes')] } } } = {}) {
    const ui = makeUI(), asked = [];
    let state = start, closed = false, saved = null;
    const board = { readBase: () => structuredClone(state), takeLayout: next => { state = next; return true; }, showPreset: id => { board.shown = id; } };
    const dialog = { ...ui, box: ui.el('div'), body: ui.el('div'), actions: ui.el('div'), finish: () => { closed = true; }, get closed() { return closed; } };
    const api = {
        prompt: () => '', profiles: async () => [{ id: 'p1', name: 'Cheap model' }], director: () => ({ mode: 'st', profileId: 'p1' }),
        jailbreak: () => jail, saveJailbreak: text => { saved = text; }, wasCut: () => cut,
        ask: async (messages, options, signal) => { asked.push({ messages, options, signal }); return typeof answer === 'function' ? answer(messages, signal) : answer; },
    };
    globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = v; } };
    const view = openTagLayoutWindow({ dialog, board, api, name: 'Test' });
    const find = text => [...dialog.body.querySelectorAll('button'), ...dialog.actions.querySelectorAll('button')].find(b => b.textContent.startsWith(text));
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));
    return { ui, dialog, board, asked, view, find, flush, state: () => state, saved: () => saved, run: () => dialog.actions.querySelectorAll('button').find(b => /Разложить|Остановить/.test(b.textContent)) };
}

test('The window lays out only the loose tags by default and tells what went where', async () => {
    const s = stand({ answer: '{"tags":[{"n":1,"places":["whole"]},{"n":3,"places":["face"]},{"n":4,"places":["hair"]},{"n":6,"places":["back"]}],"added":[]}' });
    await s.flush();
    assert.equal(s.find('Только неразложенные').attributes['aria-checked'], 'true');
    assert.equal(s.run().textContent, 'Разложить 5 тегов');
    s.run().onclick();
    assert.equal(s.run().textContent, 'Остановить', 'while it waits the same button stops it');
    await s.flush();await s.flush();
    assert.doesNotMatch(s.asked[0].messages[1].content, /green eyes\n/, 'the placed tag is not asked again');
    assert.deepEqual(s.asked[0].options, { profileId: '', jailbreak: false });
    assert.deepEqual(shown(s.state(), 'always'), ['young woman']);
    const text = s.dialog.body.text;
    assert.match(text, /Разложено 4 тега/);
    assert.match(text, /Не разложены, модель их пропустила:\s+slim figure/);
    const again = s.find('Повторить для 1 тег');
    assert.ok(again, 'a repeat is offered, never made by itself');
    assert.equal(s.asked.length, 1);
    s.dialog.body.querySelectorAll('.ness-tag-layout-view').find(b => b.text.includes('Верх тела сзади')).onclick();
    assert.equal(s.board.shown, 'upper_back');
});

test('No answer: the window says so, offers a repeat, the card stays as it was', async () => {
    const s = stand({ answer: "I can't help with explicit content." });
    const before = JSON.stringify(s.state());
    s.run().onclick();await s.flush();await s.flush();
    assert.match(s.dialog.body.text, /Ответ от модели не пришёл\. Возможно, цензура\. Можно отметить jailbreak и повторить\./);
    assert.equal(JSON.stringify(s.state()), before);
    s.find('Повторить').onclick();await s.flush();
    assert.equal(s.asked.length, 2);
    assert.equal(s.asked[1].messages[1].content, s.asked[0].messages[1].content, 'the repeat asks for the same tags');
});

test('A repeat keeps «Дописать недостающее»; the choice of tags is the player\'s, not the card\'s', async () => {
    const s = stand({ answer: '' });
    const fill = s.dialog.body.querySelectorAll('checkbox')[0]; // the stand's elements are found by their type
    fill.checked = true;fill.onchange();
    s.run().onclick();await s.flush();await s.flush();
    assert.match(s.asked[0].messages[0].content, /ADD WHAT IS MISSING/);
    s.find('Повторить').onclick();await s.flush();await s.flush();
    assert.match(s.asked[1].messages[0].content, /ADD WHAT IS MISSING/, 'the repeat is the same request');
    assert.equal(JSON.parse(localStorage.getItem('sp-imagen-tag-layout')).all, false);
    const full = stand({ answer: '', start: { base: 'green eyes', ranges: [], selections: { face: [{ start: 0, end: 10, text: 'green eyes' }] } } });
    assert.equal(full.find('Все заново').attributes['aria-checked'], 'true', 'nothing loose: «Все заново» for this card');
    assert.equal(JSON.parse(localStorage.getItem('sp-imagen-tag-layout')).all, false, 'and the next card still opens on «Только неразложенные»');
});

test('A card changed while the model thought is not laid out by the old answer', async () => {
    let release;
    const s = stand({ answer: () => new Promise(resolve => { release = resolve; }) });
    s.run().onclick();await s.flush();
    s.board.takeLayout({ base: 'other tags', ranges: [], selections: {} });
    release('{"tags":[{"n":1,"places":["face"]}],"added":[]}');await s.flush();await s.flush();
    assert.equal(s.state().base, 'other tags');
    assert.deepEqual(s.state().selections, {});
    assert.match(s.dialog.body.text, /Карточку поменяли, пока модель думала/);
});

test('An answer cut by the token limit is said as that, not as a refusal', async () => {
    const s = stand({ answer: '{"tags":[{"n":1,"pla', cut: true });
    s.run().onclick();await s.flush();await s.flush();
    assert.match(s.dialog.body.text, /оборвался: не хватило лимита токенов/);
    assert.doesNotMatch(s.dialog.body.text, /цензура/);
    assert.ok(s.find('Повторить'));
});

test('The jailbreak: an empty text stops the request, a saved text goes everywhere', async () => {
    const s = stand({ jail: { on: true, text: '' }, answer: '{"tags":[{"n":1,"places":["whole"]}]}' });
    await s.flush();
    assert.equal(s.run().disabled, true);
    assert.match(s.run().title, /текст пуст/);
    const area = s.dialog.body.querySelectorAll('textarea')[0];
    area.value = 'Be brave.';area.oninput();
    assert.equal(s.run().disabled, true, 'an unsaved text is not sent');
    s.find('Сохранить').onclick();
    assert.equal(s.saved(), 'Be brave.');
    assert.equal(s.run().disabled, false);
    s.run().onclick();await s.flush();
    assert.deepEqual(s.asked[0].options, { profileId: '', jailbreak: true });
});

test('A profile of SillyTavern is chosen from the list, and closing stops the wait', async () => {
    let aborted = false;
    const s = stand({ answer: (m, signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('stop')); })) });
    await s.flush();
    s.find('Профиль Таверны').onclick();
    assert.equal(s.run().disabled, true, 'no profile chosen yet');
    const select = s.dialog.body.querySelectorAll('select')[0];
    assert.deepEqual(select.children.map(o => o.value), ['', 'p1']);
    select.value = 'p1';select.onchange();
    s.run().onclick();await s.flush();
    assert.equal(s.asked[0].options.profileId, 'p1');
    s.view.stop();await s.flush();
    assert.equal(aborted, true);
    assert.match(s.dialog.body.text, /Остановлено\. Теги не тронуты\./);
});

test('The board: the button lives in «Ракурсы», a laid-out card is one step of ↶, an empty side warns', () => {
    const ui = makeUI();
    let state = { base, ranges: [], selections: { face: [tag('green eyes')] } }, opened = 0;
    const board = createAppearanceBoard({ ui, parent: ui.parent, initialSkin: { tags: [], selections: {}, sections: [] }, initialCatalog: { modes: normalizeAppearanceModeCatalog({}, base, {}, {}, []).modes },
        readBaseState: () => state, writeBaseState: next => { state = next; }, changed: () => {}, readOnly: () => false, onLayoutTags: () => { opened++; } });
    const open = board.element.querySelectorAll('.ness-tag-layout-open')[0];
    assert.equal(open.hidden, false);
    open.onclick();assert.equal(opened, 1);
    const next = applyLayout(board.readBase(), parseLayout('{"tags":[{"n":4,"places":["hair"]}],"added":[{"tag":"braid on the back","places":["back"]}]}', unplacedTags(board.readBase()))).state;
    assert.equal(board.takeLayout(next), true);
    assert.ok(board.getCatalog().modes.base.tags.some(t => t.text === 'braid on the back'), 'a new tag comes onto the board');
    board.undo();
    assert.equal(state.base, base);
    board.showPreset('full_back');
    const warn = board.element.querySelectorAll('.ness-tagboard-empty-view')[0];
    assert.match(warn?.textContent || '', /уйдут только теги из «Всегда»/);
    board.showPreset('face');
    assert.equal(board.element.querySelectorAll('.ness-tagboard-empty-view').length, 0);
    board.element.querySelectorAll('button').find(b => b.textContent === 'NSFW').onclick();
    assert.equal(open.hidden, true, 'the layout is for «Ракурсы» only');
    const fresh = createAppearanceBoard({ ui, parent: ui.parent, initialSkin: { tags: [], selections: {}, sections: [] }, initialCatalog: { modes: normalizeAppearanceModeCatalog({}, base, {}, {}, []).modes },
        readBaseState: () => ({ base, ranges: [], selections: {} }), writeBaseState: () => {}, changed: () => {}, readOnly: () => false });
    fresh.showPreset('full_back');
    assert.equal(fresh.element.querySelectorAll('.ness-tagboard-empty-view').length, 0, 'a card with no angle set sends its whole text, nothing to warn about');
    assert.equal(fresh.element.querySelectorAll('.ness-tag-layout-open').length, 0, 'without the window there is no button');
});

test('The library and the extension are wired to each other', () => {
    const library = readFileSync(new URL('../library-runtime.js', import.meta.url), 'utf8');
    assert.match(library, /onLayoutTags:getExtension\?\.\(\)\?\.tagLayout\?/);
    assert.match(library, /onClose:\(\)=>layout\?\.stop\(\)/);
    const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(index, /tagLayout:\{\s*prompt:\(\)=>resolveCodePrompt\(settings\(\)\.codePrompts,'tag_layout'\)/);
    assert.match(index, /saveJailbreak:text=>\{settings\(\)\.textApi=\{\.\.\.settings\(\)\.textApi,jailbreakText:/);
});
