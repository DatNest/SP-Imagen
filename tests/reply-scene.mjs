import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createReplyScene, dressScene, sceneTask, stripScene, takeScene, trimShown, willWantPicture } from '../reply-scene.js';
import { normalizeQuickMode } from '../quick-mode.js';

const ANSWER = JSON.stringify({ review: { mood: '' }, schema: 'sp-imagen-slots-v1', scene: 'a room with a sign saying "}{"', characters: [{ subject: 'girl', name: 'Vera', appearance: '', frame: 'full body' }] });
const REPLY = 'Она улыбнулась.\n\n«Пойдём?»';
const auto = more => normalizeQuickMode({ auto: { mode: 'ask', scene: 'reply', ...more } }).auto;

test('The hidden scene leaves the reply, the words of the story stay as they were', () => {
    const got = takeScene(REPLY + '\n<!--sp_scene\n' + ANSWER + '\n-->');
    assert.deepEqual(got, { text: REPLY, seen: false, scene: { raw: ANSWER, whole: true } });
    assert.equal(takeScene(REPLY).text, REPLY);
    assert.equal(takeScene(REPLY).scene, null);
    // Other hidden lines of the reply are none of our business.
    const other = REPLY + '\n<!-- mood: calm -->';
    assert.equal(takeScene(other).text, other);
    assert.equal(takeScene(other + '\n<!-- sp_scene: ' + ANSWER + ' -->').text, other);
});

test('What follows the scene is kept', () => {
    assert.equal(takeScene(REPLY + '\n<!--sp_scene\n' + ANSWER + '\n-->\n<hud>12:00</hud>').text, REPLY + '\n\n<hud>12:00</hud>');
});

test('A scene that was cut off is taken out as well and says so', () => {
    const cut = takeScene(REPLY + '\n<!--sp_scene\n' + ANSWER.slice(0, 80));
    assert.equal(cut.text, REPLY);
    assert.equal(cut.scene.whole, false);
    assert.equal(takeScene(REPLY + '\n<!--sp_scene').text, REPLY);
    assert.equal(takeScene(REPLY + '\n<!--sp_scene').scene, null);
    for (const stump of ['<!--', '<!-- s', '<!--sp_sc']) assert.equal(stripScene(REPLY + '\n' + stump), REPLY, stump);
    for (const own of [REPLY + ' <', REPLY + '<!-- secret', REPLY + '<!-- spy -->']) assert.equal(stripScene(own), own);
});

test('A model that forgot the comment and printed the answer does not leave it in the post', () => {
    for (const shown of ['\n' + ANSWER, '\n```json\n' + ANSWER + '\n```', '\n<sp_scene>\n' + ANSWER + '\n</sp_scene>']) {
        const got = takeScene(REPLY + shown);
        assert.deepEqual([got.text, got.scene.raw, got.scene.whole, got.seen], [REPLY, ANSWER, true, true], shown.slice(0, 14));
    }
    const code = 'Вот код: {"schema": "mine"}';
    assert.equal(stripScene(code), code);
});

test('While it is being written the hidden part is never shown', () => {
    const show = (...words) => {
        const nodes = words.map(data => ({ data })); let at = -1;
        const walker = { nextNode: () => ++at < nodes.length, get currentNode() { return nodes[at]; } };
        trimShown({ ownerDocument: { createTreeWalker: () => walker } });
        return nodes.map(node => node.data).join('');
    };
    for (const part of ['<', '<!-', '<!--', '<!-- sp', '<!--sp_scen', '<!--sp_scene', '<!--sp_scene {"a":']) assert.equal(show('Она. ' + part), 'Она. ', part);
    assert.equal(show('Она. <!--sp_scene {', '"review"', ': {}}'), 'Она. ');
    for (const own of ['a < b', '<!-- mood: calm', 'Она.']) assert.equal(show(own), own);
});

test('A request of another extension in between does not look like a small context', async () => {
    const { scene, chat } = stage();
    await scene.before('normal'); await scene.before('quiet');
    scene.sent([{ role: 'user', content: 'Сократи пост' }]);
    scene.ended();
    chat.push({ mes: REPLY + '\n<!--sp_scene\n' + ANSWER + '\n-->' }); scene.received(chat.length - 1);
    const kept = scene.take(chat.at(-1));
    assert.equal(kept.error, undefined); assert.ok(kept.scene.raw);
});

test('No variant of a post keeps its scene, and a reply that broke off neither', async () => {
    const { scene, chat } = stage(), hidden = '\n<!--sp_scene\n' + ANSWER + '\n-->';
    await scene.before('normal');
    const post = { mes: REPLY + hidden, swipe_id: 0, swipes: [REPLY + hidden, 'Второй' + hidden, undefined] };
    chat.push(post); scene.received(chat.length - 1);
    assert.deepEqual(post.swipes, [REPLY, 'Второй', undefined]); assert.equal(scene.tidy(), false);
    post.swipes.push('Третий' + hidden); assert.equal(scene.tidy(), true); assert.equal(post.swipes[3], 'Третий');
    chat.push({ mes: REPLY + '\n<!--sp_scene\n{"rev' }); assert.equal(scene.tidy(), true); assert.equal(chat.at(-1).mes, REPLY);
    chat.push({ is_user: true, mes: 'Моё <!--sp_scene x-->' }); assert.equal(scene.tidy(), false);
});

test('The model is asked only when a picture will be wanted', () => {
    const chat = [{ mes: 'a', extra: {} }, { is_user: true, mes: 'b', extra: {} }];
    assert.equal(willWantPicture(chat, 'normal', auto()), true);
    assert.equal(willWantPicture(chat, 'normal', auto({ scene: 'apart' })), false);
    assert.equal(willWantPicture(chat, 'normal', auto({ mode: 'off' })), false);
    // A card without a greeting: the reply will be the first post, and it gets a picture as any other.
    assert.equal(willWantPicture([], 'normal', auto()), true);
    assert.equal(willWantPicture(null, 'normal', auto()), false);
    assert.equal(willWantPicture(chat, 'normal', auto({ when: 'word', words: '' })), false);
    assert.equal(willWantPicture(chat, 'normal', auto({ when: 'word', words: 'море, лес' })), true);
    assert.deepEqual(chat.length, 2);
});

test('The words of the player are named to the model', () => {
    const { task, reminder } = sceneTask([{ role: 'system', content: 'RULES' }, { role: 'user', content: 'DATA' }], auto({ when: 'word', words: 'море, лес' }));
    assert.match(task, /RULES[\s\S]*DATA/);
    assert.match(task, /at least one of these words or a form of it: море, лес/);
    assert.match(reminder, /Only if/);
    assert.doesNotMatch(sceneTask([], auto()).reminder, /Only if/);
});

test('Somebody of the library who came in with this reply gets the looks of the card', () => {
    const card = new Map([['id1', { name: 'Вера', promptName: 'Vera' }]]);
    assert.equal(JSON.parse(dressScene(ANSWER, card, frame => frame === 'full body' ? 'full_front' : '')).characters[0].appearance, '[[NESS_VIS:id1:full_front]]');
    const marked = ANSWER.replace('"appearance":""', '"appearance":"[[NESS_VIS:id1:face]]"');
    assert.equal(dressScene(marked, card), marked);
    assert.equal(dressScene('not json', card), 'not json');
    assert.equal(dressScene(ANSWER, new Map()), ANSWER);
});

function stage(more = {}) {
    const chat = [{ mes: 'a', extra: {} }, { is_user: true, mes: 'b', extra: {} }], said = [], shown = [];
    const st = { chat, chatId: 'one' };
    const scene = createReplyScene({ settings: () => auto(), getContext: () => st, setPrompt: (task, reminder) => said.push([Boolean(task), Boolean(reminder)]),
        prepare: async () => ({ messages: [{ role: 'user', content: 'DATA' }], ratio: '2:3', castIds: ['x'], kind: 'snapshot' }), watch: on => shown.push(on), ...more });
    return { st, chat, said, shown, scene };
}

test('One reply: asked, taken, given once', async () => {
    const { chat, said, scene } = stage();
    await scene.before('normal', false);
    assert.deepEqual(said.at(-1), [true, true]);
    chat.push({ mes: REPLY + '\n<!--sp_scene\n' + ANSWER + '\n-->', extra: {} });
    scene.received(2);
    assert.equal(chat[2].mes, REPLY);
    assert.deepEqual(said.at(-1), [false, false]);
    assert.deepEqual(scene.take(chat[2]), { ratio: '2:3', castIds: ['x'], kind: 'snapshot', scene: { raw: ANSWER, whole: true }, swipe: 0 });
    assert.equal(scene.take(chat[2]), null);
});

test('Streaming tells that it is over before the reply itself: nothing is lost', async () => {
    const { chat, said, shown, scene } = stage();
    await scene.before('normal', false);
    scene.streaming('Она'); assert.equal(shown.at(-1), 'reply');
    scene.streaming(REPLY + '<!--sp_scene {'); assert.equal(shown.at(-1), 'scene');
    scene.ended();
    assert.equal(shown.at(-1), false); assert.deepEqual(said.at(-1), [false, false]);
    const mes = REPLY + '\n<!--sp_scene\n' + ANSWER + '\n-->';
    chat.push({ mes, extra: {}, swipe_id: 0, swipes: [mes] });
    scene.received(2);
    assert.equal(chat[2].swipes[0], REPLY);
    assert.equal(scene.take(chat[2]).scene.raw, ANSWER);
});

test('A reply without a scene is told apart from a reply nobody asked anything of', async () => {
    const { chat, scene } = stage();
    chat.push({ mes: REPLY, extra: {} });
    scene.received(2); assert.equal(scene.take(chat[2]), null);
    await scene.before('normal', false);
    chat.push({ mes: REPLY, extra: {} });
    scene.received(3);
    assert.equal(scene.take(chat[3]).scene, null);
});

test('A stopped or failed request does not leave the task to the next one', async () => {
    const { chat, said, scene } = stage();
    await scene.before('normal', false);
    scene.ended();
    assert.deepEqual(said.at(-1), [false, false]);
    // A greeting or an old post drawn later is not that reply.
    chat[0].mes = REPLY; scene.received(0);
    assert.equal(scene.take(chat[0]), null);
});

test('A quiet request of another extension does not get the task, the reply still does', async () => {
    const { said, scene } = stage();
    await scene.before('normal', false);
    await scene.before('quiet', false);
    assert.deepEqual(said.at(-1), [false, false]);
    scene.ended();
    assert.deepEqual(said.at(-1), [true, true]);
});

test('Another chat opened meanwhile gets nothing', async () => {
    const { st, said, scene } = stage();
    const asked = scene.before('normal', false);
    st.chat = []; st.chatId = 'two'; scene.forget();
    await asked;
    assert.deepEqual(said.at(-1), [false, false]);
});

test('Nothing to ask with: the reply goes on, the reason is kept for the card', async () => {
    const { chat, said, scene } = stage({ prepare: async () => { throw Error('пусто'); } });
    await scene.before('normal', false);
    assert.deepEqual(said.at(-1), [false, false]);
    chat.push({ mes: REPLY, extra: {} });
    scene.received(2);
    assert.equal(scene.take(chat[2]).error.message, 'пусто');
});

test('The scene of a reply that is still being written saves nothing', () => {
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8'), index = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    // A save in the middle would put half a reply, with the hidden scene in it, into the file of the chat.
    assert.match(runtime, /const saveSteps=dry\?\{soon\(\)\{\}\}:chatSteps;/);
    assert.doesNotMatch(runtime, /dry\)saveSteps/);
    // Whoever saved it all the same: it goes when the chat is opened.
    // A post is not drawn anew while the player is editing one: what has been typed would be lost.
    assert.match(index, /getElementById\('curEditTextarea'\)\)\{tidySceneLater\(\);return;\}\s+if\(!replyScene\.tidy\(\)\)/);
    assert.match(index, /CHAT_CHANGED,\(\)=>\{autoDraw\.forget\(\);replyScene\.forget\(\);tidySceneLater\(\);\}/);
});
