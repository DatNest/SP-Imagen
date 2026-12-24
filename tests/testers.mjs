// What independent testers have found by hand on 23.12.2026: money, lost work, dead ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPostDraft, savePostDraft } from '../post-drafts.js';
import { httpHint } from '../security-network.js';
import { coverIdea, backdropIdea } from '../wardrobe-collections.js';
import { generateUniversalImage, universalProblem } from '../universal-api.js';
import { moveBaseRanges, pairBaseTags } from '../appearance-board.js';
import { normalizeAppearanceRanges } from '../appearance-visibility.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** One function out of a module that needs a page to be loaded. */
function lift(file, start, end, names, scope = {}) {
    const text = read(file), from = text.indexOf(start), to = text.indexOf(end, from);
    assert.ok(from >= 0 && to > from, start);
    return new Function(...Object.keys(scope), text.slice(from, to) + '\nreturn {' + names + '};')(...Object.values(scope));
}

test('A paid picture goes to the swipe it was ordered for', () => {
    const { markSwipe, homeOf } = lift('media-slots.js', '  const markSwipe =', '  async function publish(', 'markSwipe,homeOf');
    const post = () => ({ mes: 'one', swipe_id: 0, swipes: ['one', 'two'], swipe_info: [{ extra: { a: 1 } }, { extra: {} }], extra: {} });
    let message = post(), mark = markSwipe(message);
    assert.equal(homeOf(message, mark).home, message, 'nothing was swiped');
    message.swipe_id = 1; message.mes = 'two';
    assert.equal(homeOf(message, mark).home, message.swipe_info[0]); assert.equal(homeOf(message, mark).swipe, 0);
    // An earlier swipe was deleted meanwhile, the numbers have moved.
    message = { ...post(), swipe_id: 1, mes: 'two' }; mark = markSwipe(message);
    message.swipes = ['two', 'three']; message.swipe_info = [{ extra: {} }, { extra: {} }]; message.swipe_id = 1; message.mes = 'three';
    assert.equal(homeOf(message, mark).swipe, 0);
    // The swipe itself is gone: the picture is kept under what is left.
    message = { ...post(), swipes: ['one', 'two', 'three'], swipe_id: 2, mes: 'three' }; mark = markSwipe(message);
    message.swipes = ['one', 'two']; message.swipe_id = 0; message.mes = 'one';
    assert.equal(homeOf(message, mark).home, message);
    // A post that had no swipes at first got a second one while the picture was drawn.
    message = { mes: 'one', extra: {} }; mark = markSwipe(message);
    Object.assign(message, { swipes: ['one', 'new'], swipe_id: 1, mes: 'new' });
    assert.equal(homeOf(message, mark).swipe, 0); assert.ok(message.swipe_info[0].extra);
    assert.equal(homeOf({ mes: 'x' }, null).swipe, undefined);
    // The next reply is awaited: the number has changed, the list of swipes has not.
    message = { mes: 'one', swipe_id: 0, swipes: ['one'], swipe_info: [{ extra: {} }], extra: {} }; mark = markSwipe(message);
    assert.equal(homeOf(message, mark).home, message); message.swipe_id = 1;
    assert.equal(homeOf(message, mark).home, message.swipe_info[0]);
    const runtime = read('runtime.js');
    assert.equal(runtime.match(/settle\((?:target|post),kind,(?:generated|output),swipeMark\)/g).length, 2);
});

test('Work on one swipe never writes drafts under another', () => {
    const post = { swipe_id: 0 }, chat = [post], targets = new Map([[chat, { message: post, swipe: { id: 0 } }]]);
    const { swipedAway } = lift('runtime.js', 'function swipedAway(ctx){', '// The post was swiped while', 'swipedAway', { nessGenerationTargets: targets });
    assert.equal(swipedAway({ chat }), false); post.swipe_id = 1; assert.equal(swipedAway({ chat }), true); assert.equal(swipedAway({ chat: [] }), false);
    const runtime = read('runtime.js'), answer = runtime.indexOf('v.sp_imagen_last_director_raw=raw;');
    assert.ok(runtime.indexOf('requireSamePost();', answer) < runtime.indexOf("stage:'director'", answer));
});

test('A draft follows its post when something above is deleted', () => {
    globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
    const post = { name: 'Mira', send_date: '1', mes: 'x', extra: {} }, chat = [{ name: 'User', send_date: '0', mes: 'a', extra: {} }, post], ctx = { chatId: 'c', chat };
    savePostDraft(ctx, 1, { kind: 'snapshot', stage: 'prompt', final: { config: { prompt: 'p' } } });
    chat.shift();
    const draft = readPostDraft(ctx, 0);
    assert.equal(draft?.final.config.prompt, 'p'); assert.equal(draft.index, 0);
    // A copy of the draft under another post is still nobody's.
    assert.equal(readPostDraft({ chatId: 'c', chat: [{ name: 'Other', send_date: '9', mes: 'z', extra: { ...post.extra } }] }, 0), null);
});

test('Hasty double taps spend nothing and stop nothing', () => {
    const handlers = {}, label = { textContent: 'Примерить' }, node = { querySelector: () => label, classList: { add() {}, remove() {} }, addEventListener: (name, run) => { handlers[name] = run; } };
    let now = 1000, done = 0;
    const { askTwice } = lift('wardrobe-window.js', 'function askTwice(', '/** What usually happens', 'askTwice', { performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {} });
    askTwice(node, 'Нарисовать 1 картинку?', () => done++);
    handlers.click(); now += 120; handlers.click(); assert.equal(done, 0); assert.equal(label.textContent, 'Нарисовать 1 картинку?');
    now += 700; handlers.click(); assert.equal(done, 1); assert.equal(label.textContent, 'Примерить');
    // Two presses of those who know the button are enough: a third one is never needed.
    now += 5000; handlers.click(); now += 350; handlers.click(); assert.equal(done, 2);
    const slots = read('media-slots.js');
    assert.match(slots, /\?pressStop\(lockOf\(index,kind\)\):regenerate\(index,kind\)/); assert.match(slots, /if \(running\) \{ pressStop\(lock\); return; \}/);
    assert.match(read('viewport-overlay.js'), /shieldTaps\(doc, win\);/);
});

test('A refusal of the text model never becomes a paid picture', async () => {
    const gown = { id: 'g', name: 'Gown', pieces: [{ slot: 'full', text: 'red gown', label: '' }] };
    const base = { name: 'Winter', outfits: [gown], outfit: gown, textApi: { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' } };
    for (const words of ['Sorry, here is a poem about snow instead.', "I can't help with that request.", 'I cannot create this scene, please try another one', 'As an AI, I am unable to do it']) {
        await assert.rejects(coverIdea({ ...base, generate: async () => words }), /Картинка не рисовалась/, words);
        await assert.rejects(backdropIdea({ ...base, generate: async () => words }), /ответила не то/, words);
    }
    for (const words of ['snowy forest, tall pines, soft light', JSON.stringify({ idea: 'x', scene: 'a sorry little snowman, frozen lake' })]) assert.ok(await coverIdea({ ...base, generate: async () => words }));
});

test('The words of a failure say what to do', async () => {
    for (const status of [401, 403, 402, 404, 429, 500, 503]) assert.ok(httpHint(status).length > 20, String(status));
    assert.equal(httpHint(418), '');
    const real = globalThis.fetch; globalThis.fetch = async () => new Response('{}', { status: 401 });
    try { await assert.rejects(generateUniversalImage({ settings: { endpoint: 'https://a.com/v1', apiKey: 'secret-key', model: 'm' }, prompt: 'x' }), /Сервис картинок ответил ошибкой HTTP 401\. Сервис не принял ключ/); }
    finally { globalThis.fetch = real; }
    const all = ['runtime.js', 'experimental-director.js', 'page-text-mode.js', 'media-slots.js'].map(read).join('\n');
    assert.doesNotMatch(all, /NovelAI не запускался|sp_imagen_last_director_raw:? *'|сервис может оплатить/);
});

test('Typed connections and garments are not lost with their window', () => {
    const index = read('index.js');
    assert.equal(index.match(/leaveConnection\(/g).length, 3); assert.match(index, /const leave = \(\) => \{[^\n]*if \(!guard \|\| guard\(\)\) close\(\); \};/);
    assert.match(read('wardrobe-window.js'), /const typed = |typed = outfit && draft\.text\.trim\(\)/);
    assert.match(read('library-runtime.js'), /addEventListener\('visibilitychange',onHide\)/);
    assert.match(read('runtime.js'), /setupNeeded\?\.\(\{library:!masterLibraryRaw\(\)/);
});

test('The touch area of a question mark never covers its neighbours', () => {
    const css = read('style.css');
    assert.match(css, /\.spi-guide-help \{ position: relative;/);
    for (const rule of css.match(/[^{}]*\.spi-guide-help\{[^}]*\}/g) || []) assert.doesNotMatch(rule, /position:static/, rule.slice(0, 120));
});

test('Text of a card: a reworded or moved tag keeps its views', () => {
    const show = (a, b) => pairBaseTags(a, b).map(({ from, to }) => from.text + '>' + (to?.text ?? '-'));
    assert.deepEqual(show('red hair, brown eyes, tall', 'red hair, brownish eyes, tall'), ['red hair>red hair', 'brown eyes>brownish eyes', 'tall>tall']);
    assert.deepEqual(show('a, b, c', 'c, a, b'), ['a>a', 'b>b', 'c>c']);
    assert.deepEqual(show('a, b', 'a'), ['a>a', 'b>-']); assert.deepEqual(show('a', 'a, b'), ['a>a']); assert.deepEqual(show('a, a', 'a'), ['a>a', 'a>-']); assert.deepEqual(show('', 'a'), []);
    // The whole way, down to the check that throws a mark away when its words do not match.
    const mark = (base, ...words) => words.map(text => ({ start: base.indexOf(text), end: base.indexOf(text) + text.length, text }));
    const after = (a, b, ...words) => normalizeAppearanceRanges(b, moveBaseRanges(a, b, mark(a, ...words)), true).map(range => range.text);
    assert.deepEqual(after('red hair, brown eyes, tall', 'red hair, brownish eyes, tall', 'brown eyes', 'tall'), ['brownish eyes', 'tall']);
    assert.deepEqual(after('red hair, brown eyes', 'red hairband, brown eyes', 'red hair'), ['red hairband']);
    assert.deepEqual(after('a, b, c', 'c, a, b', 'c', 'a'), ['c', 'a']); assert.deepEqual(after('a, b', 'b', 'a', 'b'), ['b']);
    assert.deepEqual(after('a, b, c', 'x, a, b, c', 'a, b'), ['a, b']); assert.deepEqual(after('a, b, c', 'a, new, b, c', 'a, b'), ['a', 'b']);
    assert.deepEqual(after('She has long red hair and a scar.', 'She has long red hair and a small scar.', 'red hair', 'scar'), ['red hair', 'scar']);
    assert.deepEqual(after('She has red hair.', 'She has dark hair.', 'red hair'), []);
    const library = read('library-runtime.js');
    assert.match(library, /fields\.base\.oninput=\(\)=>\{baseTyped=true;markAppearanceEdited\(\);\};/);
    assert.match(library, /Библиотека из файла ЗАМЕНИТ текущую целиком/);
});

test('A broken request of an own service is refused in the settings', () => {
    const good = { endpoint: 'https://example.com/v1', apiKey: 'k', model: 'm' };
    assert.equal(universalProblem(good), ''); assert.equal(universalProblem({ ...good, extraHeaders: '' }), '');
    for (const bad of [{ endpoint: 'example.com/v1' }, { endpoint: 'ftp://example.com' }, { bodyTemplate: '{bad' }, { bodyTemplate: '[]' }, { extraHeaders: '{a:1}' }]) assert.ok(universalProblem({ ...good, ...bad }), JSON.stringify(bad));
});

test('How many posts show pictures is the choice of the player', () => {
    const count = value => lift('media-slots.js', '  const shownPosts =', '  const revealed =', 'shownPosts', { getExtension: () => ({ picturePosts: value }) }).shownPosts();
    assert.equal(count(undefined), 10); assert.equal(count(30), 30); assert.equal(count(null), Infinity); assert.equal(count(0), 10); assert.equal(count('all'), 10);
    assert.equal(Math.max(0, 5 - count(null)), 0);
    assert.match(read('index.js'), /get picturePosts\(\)\{return settings\(\)\.picturePosts;\}/);
});

test('Nothing promises the helper that is gone', () => {
    for (const file of ['runtime.js', 'index.js', 'onboarding.js', 'shared-data.js', 'code-prompts.js', 'editable-prompts.js', 'README.md']) assert.doesNotMatch(read(file), /омогатор|regex_helper|rule_helper|compileNessRule/, file);
});
