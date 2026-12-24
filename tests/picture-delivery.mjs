import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHAT_LEFT, createDelivery, findPost, holdsPicture, markChat, markPost, openSwipe, packSwipe, sameChat, textKey } from '../picture-delivery.js';
import { novelAIProblem } from '../novelai.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const again = value => JSON.parse(JSON.stringify(value)); // the Tavern reads the chat from the disk: every object is new
const post = (mes, date = 'day ' + mes, more = {}) => ({ name: 'Mira', mes, send_date: date, is_user: false, extra: {}, ...more });
const chatOf = (id, posts, integrity = 'mark ' + id) => ({ chatId: id, characterId: 0, characters: [{ avatar: 'mira.png' }], chat: posts, chatMetadata: integrity ? { integrity } : {} });

test('A chat is recognised by its stamp, and by the name and the owner where there is no stamp', () => {
    const mark = markChat(chatOf('A', []));
    assert.ok(sameChat(mark, chatOf('A renamed', [], 'mark A')));
    assert.ok(!sameChat(mark, chatOf('A', [], 'other')), 'a branch has a stamp of its own');
    const old = markChat(chatOf('A', [], ''));
    assert.ok(sameChat(old, chatOf('A', [], '')));
    assert.ok(!sameChat(old, chatOf('B', [], '')));
    assert.ok(!sameChat(old, { ...chatOf('A', [], ''), characters: [{ avatar: 'rita.png' }] }));
    assert.ok(!sameChat(markChat({}), {}), 'no chat is open');
});

test('A post is found again after deletions, edits and equal dates', () => {
    const chat = ['one', 'two', 'three'].map(text => post(text)), mark = markPost(chat[2], 2);
    assert.equal(findPost(again(chat), mark), 2);
    assert.equal(findPost(again(chat.slice(1)), mark), 1);
    assert.equal(findPost(again(chat.slice(0, 2)), mark), -1);
    const edited = again(chat); edited[2].mes = 'rewritten';
    assert.equal(findPost(edited, mark), 2);
    const swiped = again(chat); Object.assign(swiped[2], { mes: 'another', swipes: ['three', 'another'] });
    assert.equal(findPost(swiped, mark), 2);
    // Old chats keep minutes only: the words decide, not the number.
    const minute = ['a', 'b', 'c'].map(text => post(text, 'July 3 1:20pm'));
    assert.equal(findPost(again(minute.slice(1)), markPost(minute[1], 1)), 0);
    assert.equal(findPost([post('other', '')], markPost(post('x', ''), 0)), -1);
});

test('A post is found again after another swipe was opened or the reply was continued', () => {
    const long = 'She closes the window and listens to the rain outside.';
    const chat = [post('one'), post(long, 'd1', { swipe_id: 0, swipes: [long], swipe_info: [{ send_date: 'd1' }] }), post('three')], mark = markPost(chat[1], 1);
    const swiped = again(chat); Object.assign(swiped[1], { swipe_id: 1, mes: 'other', send_date: 'd9', swipes: [long, 'other'], swipe_info: [{ send_date: 'd1' }, { send_date: 'd9' }] });
    assert.equal(findPost(swiped, mark), 1);
    const longer = again(chat); Object.assign(longer[1], { mes: long + ' Then she turns.', send_date: 'd9', swipes: [long + ' Then she turns.'], swipe_info: [{ send_date: 'd9' }] });
    assert.equal(findPost(longer, mark), 1); assert.equal(findPost(longer.slice(1), mark), 0, 'posts above are deleted, too');
    assert.equal(findPost([chat[0], post('threefold')], markPost(post('three', 'd5'), 0)), -1, 'a short beginning is no proof');
    assert.equal(findPost([chat[0], chat[2]], mark), -1, 'deleted');
    assert.equal(findPost([chat[0], post('Yes, and she laughs.')], markPost(post('Yes', 'd5'), 1)), -1, 'nor in the same place');
    // Old chats keep minutes only, and a group has several authors: a neighbour of the same minute is not the post.
    const minute = [post('x'), post(long, 'm'), post('A reply of the same minute.', 'm')], old = markPost(minute[1], 1);
    const grown = again(minute); Object.assign(grown[1], { mes: long + ' Then she turns.', send_date: 'm2' });
    assert.equal(findPost(grown, old), 1);
    const other = again(minute); other.splice(1, 1); other[1].name = 'Rita'; assert.equal(findPost(other, old), -1, 'another author');
    const yes = [post('x'), post('Yes.', 'm'), post('Yes.', 'm', { name: 'Rita' })], said = markPost(yes[1], 1);
    assert.equal(findPost(again(yes), said), 1); assert.equal(findPost(again([yes[0], yes[2]]), said), -1, 'the same words of another one of the group');
    const coarse = 'December 1, 2026 10:45pm', twice = [post('x'), post('One.', coarse), post('y'), post('Two.', coarse)], first = markPost(twice[1], 1);
    assert.equal(findPost(again([twice[0], twice[2], twice[3]]), first), -1, 'the same author, the same minute, the post is deleted');
    for (const [date, moved] of [[coarse, -1], ['2026-12-01T19:45:12.345Z', 0], ['2026-12-01@22h45m12s', 0], ['December 1, 2026 10:45:12pm', 0]]) {
        const chat = [post('x'), post('One.', date)], mark = markPost(chat[1], 1), edited = again(chat); edited[1].mes = 'Other words';
        assert.equal(findPost(edited, mark), 1, 'edited, ' + date);
        assert.equal(findPost(edited.slice(1), mark), moved, 'edited and moved, ' + date);
    }
    const { who, ...older } = old; assert.equal(findPost(again(minute), older), 1, 'a record of the earlier version');
    const branch = chatOf('B', [], 'mark A'); branch.chatMetadata.main_chat = 'A';
    const { main, ...earlier } = markChat(chatOf('A', []));
    assert.ok(!sameChat(markChat(chatOf('A', [])), branch), 'an old branch carries the stamp of its parent');
    assert.ok(!sameChat(markChat(branch), chatOf('A', [])), 'ordered in the branch, the parent is open');
    assert.ok(sameChat(markChat(branch), { ...branch, chatId: 'B renamed' })); assert.ok(!sameChat(earlier, branch)); assert.ok(sameChat(earlier, chatOf('A renamed', [], 'mark A')));
});

test('The words of the chat are not written into the settings', () => {
    const packed = packSwipe({ id: 1, count: 2, text: 'a secret line' });
    assert.doesNotMatch(JSON.stringify([packed, markPost(post('a secret line', '1'), 0)]), /secret/);
    assert.deepEqual(openSwipe(packed, { swipes: ['x', 'a secret line'] }), { id: 1, count: 2, text: 'a secret line' });
    assert.equal(packSwipe(null), null); assert.notEqual(textKey('ab'), textKey('ba'));
});

function stand() {
    const w = { list: [], told: [], put: [], now: chatOf('A', [post('one'), post('two')]), answer: () => ({}) };
    w.delivery = createDelivery({
        context: () => w.now, shelf: () => w.list, save: () => {}, holds: (message, record) => holdsPicture(message, 'S', record.kind, record.item.src),
        publish: async (index, record, swipe) => { w.put.push([index, record.item.src, swipe]); return w.answer(); }, tell: event => w.told.push(event),
    });
    w.order = (src = 'a.png') => w.delivery.put({ chat: markChat(w.now), post: markPost(w.now.chat[1], 1), swipe: null, kind: 'snapshot', item: { src } });
    return w;
}

test('A finished picture waits for its chat, comes once and leaves the shelf', async () => {
    const w = stand(), home = w.now; w.order();
    w.now = chatOf('B', [post('one'), post('two')]); await w.delivery.deliver();
    assert.equal(w.put.length, 0); assert.equal(w.list.length, 1);
    w.now = { ...home, chat: [] }; await w.delivery.deliver(); assert.equal(w.list.length, 1, 'the chat is still being read');
    w.now = { ...home, chat: again(home.chat) }; await Promise.all([w.delivery.deliver(), w.delivery.deliver()]);
    assert.deepEqual(w.put, [[1, 'a.png', null]]); assert.deepEqual(w.told, ['here']); assert.equal(w.list.length, 0);
});

test('An unconfirmed save, a deleted post and a second leaving lose nothing and repeat nothing', async () => {
    const w = stand(); w.order(); w.answer = () => ({ savePending: true });
    await w.delivery.deliver(); assert.equal(w.list.length, 1);
    w.now.chat[1].extra = { S: { snapshot: { versions: [{ src: 'a.png' }] } } };
    await w.delivery.deliver(); assert.equal(w.list.length, 0); assert.equal(w.put.length, 1);
    w.order('b.png'); w.answer = () => { throw Object.assign(new Error('left'), { code: CHAT_LEFT }); };
    await w.delivery.deliver(); assert.equal(w.list.length, 1); assert.deepEqual(w.told, []);
    w.answer = () => { throw new Error('disk'); };
    await w.delivery.deliver(); await w.delivery.deliver(); assert.deepEqual(w.told, ['failed']); assert.equal(w.list.length, 1);
    w.now.chat.pop(); await w.delivery.deliver(); assert.deepEqual(w.told, ['failed', 'gone']); assert.equal(w.list.length, 0);
    w.list.push({ id: 'broken' }, null); await w.delivery.deliver(); assert.equal(w.list.length, 0);
});

test('Another chat stops the preparation, but never a picture that is paid for', () => {
    const runtime = read('runtime.js'), slots = read('media-slots.js');
    const run = runtime.slice(runtime.indexOf('async function renderImage('), runtime.indexOf('// Module: resume_post'));
    const freed = run.indexOf('releaseLock=followLock(st,slotManager,target)'), sent = run.indexOf('directExtension.generateImage(');
    assert.ok(run.lastIndexOf('removeListener?.(originEvent,onOriginChanged)', sent) > 0 && freed > 0 && freed < sent);
    assert.equal(runtime.match(/\.settle\((?:target|post),kind,(?:generated|output),swipeMark\)/g).length, 2);
    assert.equal(runtime.match(/if\(stored\.waiting\)/g).length, 2);
    assert.match(slots, /subscribe\('CHAT_CHANGED', followPosts\);\s*subscribe\('CHAT_CHANGED', chatChanged\)/);
    assert.doesNotMatch(slots, /Открыт другой чат, поэтому рисование остановлено/);
});

test('NovelAI errors say what happened and what to do, and never repeat the words of the server', () => {
    const say = (status, text) => novelAIProblem(status, text);
    assert.match(say(401), /не принял токен/); assert.match(say(402), /Кончились Anlas/); assert.match(say(429), /частые запросы/);
    assert.match(say(402, '{"message":"An active subscription is required"}'), /нужна активная подписка/);
    assert.match(say(429, '{"message":"Concurrent generation is locked"}'), /уже рисует другую/);
    assert.match(say(400, 'Not enough Anlas'), /Кончились Anlas/); assert.match(say(503), /стороне NovelAI/);
    assert.match(say(400), /не понял запрос/); assert.match(say(418), /не нарисовал/);
    const all = [400, 401, 402, 403, 404, 409, 418, 422, 429, 500].map(status => say(status, 'Bearer pst-secretsecret prompt words'));
    assert.equal(all.filter(text => /secret|prompt words/.test(text)).length, 0);
    for (const text of all) assert.match(text, /NovelAI ответил: \d+/);
});

test('A repeated picture and an unconfirmed save leave the draft of the player alone', () => {
    const slots = read('media-slots.js'), runtime = read('runtime.js'), resume = runtime.slice(runtime.indexOf('// Module: resume_post'));
    assert.match(slots, /if \(swipe !== undefined && !again\) delete home\.extra\.sp_imagen_post_draft_v1/);
    assert.match(resume, /if\(!stored\.savePending\)discardPostDraft\(st,savedAt/);
});
