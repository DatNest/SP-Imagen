import test from 'node:test';
import assert from 'node:assert/strict';
import { chatFiles, chatLines, copyName, freeName, linesWeight, makeCopy, rollScenes, saveSurely, scenesKept, spareParts, takeSpare, weighSpare } from '../chat-diet.js';
import { forgetPostDraft, discardPostDraft } from '../post-drafts.js';
import { blockedReason, cleanChat, postsWord, weightText } from '../chat-diet-window.js';
import { DRAFT_FIELD, readPostDraft, savePostDraft } from '../post-drafts.js';
import { POST_PROMPT_FIELD, collectPostPrompts, readPostPrompts, rememberPostPrompts } from '../post-prompt-state.js';

const copy = value => JSON.parse(JSON.stringify(value));
const scene = n => 'Сцена ' + n + '\r\nстрока\n' + 'я'.repeat(50);
const old = n => ({ kind: 'snapshot', parsedScene: scene(n), directorRaw: 'raw ' + n, finalPrompt: 'final ' + n });
const post = n => ({ name: 'Мира', mes: 'Пост ' + n, send_date: 'd' + n, extra: { [POST_PROMPT_FIELD]: old(n), ness_media_slots_v2: { snapshot: { versions: [{ src: '/a' + n + '.png' }] } } } });
const draftOf = (n, review = scene(n)) => ({ version: 1, kind: 'snapshot', parser: { parsedScene: scene(n), npcDraft: 'x' }, review: { scene: review, outfits: 'coat' } });
const chatOf = count => Array.from({ length: count }, (_, n) => post(n));

test('Only the scenes of the older posts are spare, their swipes too', () => {
    const chat = chatOf(5); chat.splice(4, 0, { mes: 'без картинки', extra: {} }, { mes: 'совсем пустой' });
    chat[0].swipes = ['a', 'b']; chat[0].swipe_info = [{ extra: copy(chat[0].extra) }, { extra: {} }, null];
    assert.deepEqual(spareParts(chat, { keep: 3 }).map(part => part.index), [1, 0, 0]);
    assert.equal(spareParts(chat, { keep: null }).length, 0);
    assert.equal(spareParts(chat, { keep: 0 }).length, 6);
    const was = copy(chat), done = takeSpare(chat, { keep: 3 });
    assert.deepEqual(done.changed, [0, 1]);
    assert.equal(readPostPrompts(chat[0]).parsedScene, '');
    assert.equal(readPostPrompts(chat[0]).finalPrompt, 'final 0');
    assert.equal(readPostPrompts(chat[0]).directorRaw, 'raw 0');
    assert.equal(chat[0].swipe_info[0].extra[POST_PROMPT_FIELD].parsedScene, undefined);
    assert.deepEqual(chat[0].extra.ness_media_slots_v2, was[0].extra.ness_media_slots_v2);
    assert.deepEqual(chat.slice(2), was.slice(2));
    done.undo();
    assert.deepEqual(chat, was);
});

test('What is told is what the file loses', () => {
    const ctx = { chatMetadata: {}, chat: chatOf(6) }; ctx.chat[2].extra[DRAFT_FIELD] = draftOf(2); ctx.chat[5].extra[DRAFT_FIELD] = draftOf(5);
    for (const what of [['scenes'], ['doubles'], ['drafts'], ['scenes', 'doubles', 'drafts']]) {
        const now = { ...ctx, chat: copy(ctx.chat) }, before = linesWeight(chatLines(now)), done = takeSpare(now.chat, { what });
        const lost = before - linesWeight(chatLines(now));
        assert.ok(done.bytes > 0 && Math.abs(lost - done.bytes) < 40 * done.changed.length + 40, what + ': ' + lost + ' / ' + done.bytes);
    }
    assert.deepEqual(Object.entries(weighSpare(ctx.chat)).map(([kind, { posts }]) => [kind, posts]), [['scenes', 3], ['doubles', 2], ['drafts', 2]]);
});

test('A draft without its double opens the same, a scene changed by hand is not a double', () => {
    const chat = [{ extra: { [DRAFT_FIELD]: draftOf(1, scene(1).replaceAll('\r\n', '\n')) } }, { extra: { [DRAFT_FIELD]: draftOf(2, 'своя сцена') } }, { extra: { [DRAFT_FIELD]: draftOf(3, '') } }];
    assert.deepEqual(takeSpare(chat).changed, [0]);
    assert.equal(chat[0].extra[DRAFT_FIELD].parser.parsedScene, scene(1));
    assert.deepEqual(chat[0].extra[DRAFT_FIELD].review, { outfits: 'coat' });
    assert.equal(chat[1].extra[DRAFT_FIELD].review.scene, 'своя сцена');
    assert.equal(chat[2].extra[DRAFT_FIELD].review.scene, '');
});

test('A new draft is written without the double at once', () => {
    const ctx = { chatId: 'c', chat: [{ name: 'Мира', send_date: 'd', extra: {} }] };
    savePostDraft(ctx, 0, { kind: 'snapshot', parser: { parsedScene: 'a\r\nb' }, review: { scene: 'a\nb', outfits: 'coat' } });
    assert.deepEqual(readPostDraft(ctx, 0).review, { outfits: 'coat' });
    savePostDraft(ctx, 0, { review: { scene: 'другая', outfits: 'coat' } });
    assert.equal(readPostDraft(ctx, 0).review.scene, 'другая');
});

test('New scenes give way to the newer ones by themselves, those from before wait for the player', () => {
    const ctx = { chat: chatOf(6) };
    for (let n = 2; n < 6; n++) {
        rememberPostPrompts(ctx, n, { kind: 'snapshot', parsedScene: scene(n), directorRaw: '', finalPrompt: '' }, { reset: true });
        rememberPostPrompts(ctx, n, { finalPrompt: 'p' });
        rollScenes(ctx.chat, 2);
    }
    assert.deepEqual(ctx.chat.map(m => Boolean(readPostPrompts(m)?.parsedScene)), [true, true, false, false, true, true]);
    assert.equal(readPostPrompts(ctx.chat[2]).finalPrompt, 'p');
    rollScenes(ctx.chat, null);
    assert.ok(readPostPrompts(ctx.chat[4]).parsedScene);
    rollScenes(ctx.chat, 0);
    assert.equal(readPostPrompts(ctx.chat[5]).parsedScene, '');
    assert.equal(collectPostPrompts(ctx.chat[5], draftOf(9)).parsedScene, scene(9));
});

test('The number of kept scenes: any whole one from zero, empty is all', () => {
    assert.deepEqual([undefined, null, 0, 7, -1, 1.5, '4'].map(scenesKept), [3, null, 0, 7, 3, 3, 3]);
});

test('Names of copies never meet', () => {
    assert.equal(copyName('Чат', new Date(2026, 0, 5)), 'Чат - backup 2026-01-05');
    assert.equal(freeName('A', []), 'A');
    assert.equal(freeName('A', ['a', 'A (1)', 'B']), 'A (2)');
});

test('Sizes and counts in plain words', () => {
    assert.deepEqual([0, 5, 2048, 1.5 * 1024 * 1024].map(weightText), ['0 КБ', 'меньше 1 КБ', '2 КБ', '1,5 МБ']);
    assert.deepEqual([1, 2, 5, 11, 12, 21, 22].map(postsWord), ['1 пост', '2 поста', '5 постов', '11 постов', '12 постов', '21 пост', '22 поста']);
});

/** The Tavern's own file names: without some letters and not over 255 bytes. */
function onDisk(name) {
    let text = (name + '.jsonl').replace(/[/?<>\\:*|"]/g, '');
    while (Buffer.byteLength(text) > 255) text = [...text].slice(0, -1).join('');
    return text;
}
/** A Tavern with a disk. */
function tavern({ count = 6, group = false, chatId = 'Main' } = {}) {
    const disk = new Map(), log = [];
    const ctx = { chatId, characterId: 0, groupId: group ? 'g' : null, characters: [{ name: 'Мира', avatar: 'mira.png' }], chatMetadata: { integrity: 'x' }, chat: chatOf(count), getRequestHeaders: () => ({}) };
    const rows = () => chatLines(ctx).map(line => JSON.parse(line));
    ctx.saveChat = async () => { log.push('save'); disk.set(chatId, rows()); };
    disk.set(chatId, rows());
    const fetchImpl = async (path, { body }) => {
        const ask = JSON.parse(body); log.push(path.split('/').at(-1));
        const seen = [...disk.keys()].map(name => [onDisk(name), name]), key = Object.fromEntries(seen)[onDisk(String(ask.file_name ?? ask.id ?? ''))] ?? ask.file_name ?? ask.id;
        if (path.endsWith('/delete')) { const [, name] = seen.find(([file]) => file === ask.chatfile) || []; return { ok: disk.delete(name), status: 400, json: async () => ({}) }; }
        const reply = path.endsWith('/save') ? (disk.set(key, ask.chat), {}) : path.endsWith('/characters/chats') ? seen.filter(([file]) => file.endsWith('.jsonl')).map(([file]) => ({ file_name: file })) : disk.get(key) || {};
        return { ok: true, json: async () => copy(reply) };
    };
    return { ctx, disk, log, fetchImpl, files: chatFiles({ ctx, fetchImpl }), run: options => cleanChat({ getContext: () => ctx, what: ['scenes', 'doubles'], keep: 3, backup: true, files: chatFiles({ ctx, fetchImpl }), reason: () => '', wait: async () => {}, ...options }) };
}

test('The copy is the chat as it was, the cleaned chat is on the disk', async () => {
    const t = tavern(), was = copy(t.disk.get('Main')), done = await t.run();
    assert.deepEqual(t.disk.get(done.copy), was);
    assert.ok(done.after < done.before);
    assert.equal(done.after, linesWeight(t.disk.get('Main').map(row => JSON.stringify(row))));
    assert.equal(t.disk.get('Main')[1].extra[POST_PROMPT_FIELD].parsedScene, undefined);
    assert.ok(t.disk.get('Main')[6].extra[POST_PROMPT_FIELD].parsedScene);
    assert.notEqual((await makeCopy(t.files, 'Main', chatLines(t.ctx))), done.copy);
});

test('Without a good copy nothing is touched', async () => {
    for (const spoil of [rows => rows.slice(1), rows => rows.map((row, at) => at === 2 ? { ...row, mes: 'x' } : row), () => ({})]) {
        const t = tavern(), was = copy(t.ctx.chat), read = t.files.read;
        await assert.rejects(t.run({ files: { ...t.files, read: async name => { const rows = spoil(await read(name)); return Array.isArray(rows) ? rows : []; } } }), /чат не тронут/);
        assert.deepEqual(t.ctx.chat, was);
        assert.ok(!t.log.includes('save') || t.log.filter(x => x === 'save').length === 1);
    }
    const t = tavern(), was = copy(t.ctx.chat);
    await assert.rejects(t.run({ files: chatFiles({ ctx: t.ctx, fetchImpl: async () => ({ ok: false, status: 500 }) }) }), /не тронут/);
    assert.deepEqual(t.ctx.chat, was);
});

test('A chat that changed or was left while it was copied is not cleaned', async () => {
    const t = tavern(), write = t.files.write;
    await assert.rejects(t.run({ files: { ...t.files, write: async (...args) => { await write(...args); t.ctx.chat[1].mes = 'правка'; } } }), /изменился/);
    assert.ok(t.ctx.chat[0].extra[POST_PROMPT_FIELD].parsedScene);
    const other = tavern(), send = other.files.write;
    await assert.rejects(other.run({ files: { ...other.files, write: async (...args) => { await send(...args); other.ctx.chatId = 'Other'; } } }), /другой чат/);
    assert.ok(other.ctx.chat[0].extra[POST_PROMPT_FIELD].parsedScene);
    await assert.rejects(tavern().run({ reason: () => 'занято' }), /занято/);
});

test('A save that the Tavern swallowed is repeated, a hopeless one puts everything back', async () => {
    const t = tavern(), save = t.ctx.saveChat; let calls = 0;
    t.ctx.saveChat = async () => { if (++calls > 2) await save(); };
    await t.run(); assert.equal(calls, 3);
    const bad = tavern(), was = copy(bad.ctx.chat); bad.ctx.saveChat = async () => {};
    await assert.rejects(bad.run(), /возвращено/);
    assert.deepEqual(bad.ctx.chat, was);
    assert.equal(await saveSurely({ getContext: () => ({ ...bad.ctx, chatId: 'Other' }), files: bad.files, chatId: 'Main', wait: async () => {} }), false);
});

test('Without a copy when the player said so, and by a file in a group', async () => {
    const t = tavern(), done = await t.run({ backup: false });
    assert.equal(done.copy, ''); assert.deepEqual([...t.disk.keys()], ['Main']);
    const g = tavern({ group: true }), saved = [];
    await assert.rejects(g.run({ saveFile: (...args) => saved.push(args), confirmFile: async () => false }), /не тронут/);
    assert.ok(g.ctx.chat[0].extra[POST_PROMPT_FIELD].parsedScene);
    await g.run({ saveFile: (...args) => saved.push(args) });
    assert.equal(saved.length, 2); assert.equal(saved[1][1].length, 7);
    assert.equal(g.ctx.chat[0].extra[POST_PROMPT_FIELD].parsedScene, undefined);
});

test('When the chat must be left alone', () => {
    const page = found => ({ querySelector: selector => found === selector ? { offsetParent: {} } : null }), ctx = { chatId: 'a', chat: [{}] };
    assert.match(blockedReason({ chat: [] }, { page: page() }), /открой чат/);
    assert.match(blockedReason(ctx, { working: true, page: page() }), /рисует/);
    assert.match(blockedReason(ctx, { page: page('#mes_stop') }), /ответ/);
    assert.match(blockedReason(ctx, { page: page('#chat .edit_textarea') }), /правка/);
    assert.equal(blockedReason(ctx, { page: page() }), '');
});

test('A second copy on the same day never takes the place of the first one', async () => {
    for (const chatId of ['Кто ты? | A:B - 2026', 'Очень длинное имя '.repeat(7).trim(), '😀'.repeat(60) + '\ud83d', 'Main']) {
        const t = tavern({ chatId }), first = await t.run(), full = copy(t.disk.get(first.copy) || [...t.disk.values()][1]);
        t.ctx.chat.push(post(9)); await t.ctx.saveChat();
        const second = await t.run();
        assert.notEqual(second.copy, first.copy); assert.equal(t.disk.size, 3);
        assert.ok([...t.disk.values()].some(rows => JSON.stringify(rows) === JSON.stringify(full)), chatId);
        for (const { copy: name } of [first, second]) { assert.ok(Buffer.byteLength(name + '.jsonl.4294967295') <= 255); assert.equal(Buffer.from(name).toString(), name); assert.equal(onDisk(name), name + '.jsonl'); }
    }
});

test('A copy that is of no use does not stay on the device', async () => {
    const t = tavern(), write = t.files.write;
    await assert.rejects(t.run({ files: { ...t.files, write: async (...args) => { await write(...args); t.ctx.chat[1].mes = 'правка'; } } }), /изменился/);
    assert.deepEqual([...t.disk.keys()], ['Main']);
    const bad = tavern();
    await assert.rejects(bad.run({ files: { ...bad.files, read: async () => [] } }), /чат не тронут/);
    assert.deepEqual([...bad.disk.keys()], ['Main']);
    const stuck = tavern();
    await assert.rejects(stuck.run({ files: { ...stuck.files, read: async () => [], drop: async () => { throw new Error('нет связи'); } } }), /лишняя копия «Main - backup/);
});

test('A chat that is read anew in the middle is never saved empty', async () => {
    const t = tavern(), was = copy(t.disk.get('Main')); let saves = 0;
    const save = t.ctx.saveChat; t.ctx.saveChat = async () => { saves++; if (saves > 1) await save(); };
    const wait = async () => { t.ctx.chat.length = 0; };
    await assert.rejects(t.run({ wait }), /открылся заново/);
    assert.equal(saves, 1); assert.deepEqual(t.disk.get('Main'), was);
});

test('The save has come through, only the answer has not: the file gets everything back too', async () => {
    const t = tavern(), was = copy(t.disk.get('Main')), read = t.files.read; let deaf = true, tries = 0;
    const files = { ...t.files, read: async name => { if (name === 'Main' && deaf && ++tries <= 6) throw new Error('сон'); return read(name); } };
    await assert.rejects(t.run({ files }), /возвращено на место/);
    assert.deepEqual(t.disk.get('Main'), was);
    await assert.rejects(tavern().run({ backup: false, files: { ...t.files, read: async () => { throw new Error('сон'); } } }), /могло уже убраться/);
});

test('The weight afterwards is of this chat, not of the one opened meanwhile', async () => {
    const t = tavern(), done = await t.run({ backup: false });
    assert.equal(done.after, linesWeight(chatLines(t.ctx)));
});

test('The scene of a picture made at an old post stays, it is one of the kept', () => {
    const ctx = { chat: chatOf(6) }; for (const message of ctx.chat) message.extra[POST_PROMPT_FIELD].rolling = true;
    rollScenes(ctx.chat, 3, 0);
    assert.deepEqual(ctx.chat.map(m => Boolean(readPostPrompts(m).parsedScene)), [true, false, false, false, true, true]);
    rollScenes(ctx.chat, 0, 0);
    assert.ok(ctx.chat.every(m => !readPostPrompts(m).parsedScene));
});

test('The draft left in the copy of the shown swipe is a leftover, not a picture to go on with', () => {
    const make = () => ({ name: 'Мира', send_date: 'd', swipe_id: 0, swipes: ['a', 'b'], extra: {}, swipe_info: [{ extra: { [DRAFT_FIELD]: draftOf(1) } }, { extra: { [DRAFT_FIELD]: draftOf(2, 'своя') } }] });
    assert.deepEqual(spareParts([make()]).map(part => part.kind), ['doubles', 'drafts']);
    const chat = [make()]; takeSpare(chat);
    assert.equal(chat[0].swipe_info[0].extra[DRAFT_FIELD], undefined); assert.ok(chat[0].swipe_info[1].extra[DRAFT_FIELD]);
    const message = make(); message.extra[DRAFT_FIELD] = draftOf(1); discardPostDraft({ chatId: 'c', chat: [message] }, 0);
    assert.equal(message.swipe_info[0].extra[DRAFT_FIELD], undefined); assert.ok(message.swipe_info[1].extra[DRAFT_FIELD]);
});

test('One object on two places is weighed once and found on the disk', async () => {
    const t = tavern(); for (const message of t.ctx.chat) Object.assign(message, { swipe_id: 0, swipes: [message.mes], swipe_info: [{ extra: message.extra }] });
    assert.equal(spareParts(t.ctx.chat, { keep: 3 }).length, 3);
    const done = await t.run(); assert.ok(done.after < done.before);
});

test('Drafts are forgotten by the browser in every swipe and can be put back', () => {
    const store = new Map(), had = globalThis.localStorage;
    globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
    try {
        const message = { name: 'Мира', send_date: 'one', extra: {}, swipe_id: 0, swipe_info: [{ send_date: 'one' }, { send_date: 'two' }] }, ctx = { chatId: 'c', chat: [message] };
        for (const date of ['one', 'two']) { message.send_date = date; savePostDraft(ctx, 0, { kind: 'snapshot', parser: { parsedScene: date } }, { replace: true }); }
        assert.equal(store.size, 2); delete message.extra[DRAFT_FIELD];
        const back = forgetPostDraft(ctx, 0);
        assert.equal(store.size, 0); message.send_date = 'one'; assert.equal(readPostDraft(ctx, 0), null);
        back(); assert.equal(store.size, 2);
    } finally { if (had) globalThis.localStorage = had; else delete globalThis.localStorage; }
});
