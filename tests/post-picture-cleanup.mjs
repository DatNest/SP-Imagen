import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostPictureCleanup, picturesInOtherChats, relatedChats } from '../post-picture-cleanup.js';

const file = n => '/user/images/sp-imagen/image_179529123456' + n + '.png';
const post = (...ns) => ({ mes: '', extra: { ness_media_slots_v2: { snapshot: { versions: ns.map(n => ({ src: file(n) })), selected: 0 } } } });
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function stand({ on = true } = {}) {
 const log = [], world = { on, generating: false, run: null, log,
  ctx: { chatId: 'A', chat: [post(1), post(2, 3)], chatMetadata: {}, saveChat: async () => { log.push('save'); } } };
 const timers = { setTimeout: run => { world.run = run; return 1; }, clearTimeout: () => { world.run = null; } };
 world.tick = async () => { const run = world.run; world.run = null; run?.(); await settle(); };
 world.sweeper = createPostPictureCleanup({ getContext: () => world.ctx, enabled: () => world.on, generating: () => world.generating, timers, usedElsewhere: async () => { if (world.broken) throw Error('offline'); return new Set(world.elsewhere); },
  erase: async (chat, sources) => { log.push(...sources); return { erased: sources.length }; } });
 world.sweeper.remember();
 return world;
}
const drop = (w, at = 1) => { w.ctx.chat.splice(at, 1); w.sweeper.remember(); w.sweeper.deleted(); };

test('A deleted post takes its files, after the chat is saved', async () => {
 const w = stand(); drop(w); await w.tick();
 assert.deepEqual(w.log, ['save', file(2), file(3)]);
 w.sweeper.deleted(); await w.tick();
 assert.equal(w.log.length, 3, 'nothing is erased twice');
});

test('Switched off it never touches anything, and it does not wake up for old deletions', async () => {
 const w = stand({ on: false }); drop(w); await w.tick();
 w.on = true; w.sweeper.remember(); w.sweeper.deleted(); await w.tick();
 assert.deepEqual(w.log, []);
});

test('A picture used by another post stays', async () => {
 const w = stand(); w.ctx.chat[0] = post(1, 2); w.sweeper.remember(); drop(w); await w.tick();
 assert.deepEqual(w.log, ['save', file(3)]);
});

test('Opening another chat never erases the pictures of the previous one', async () => {
 const w = stand(); drop(w);
 w.ctx = { ...w.ctx, chatId: 'B', chat: [post(5)] };
 await w.tick(); assert.deepEqual(w.log, []);
 w.sweeper.remember(); w.sweeper.deleted(); await w.tick();
 assert.deepEqual(w.log, []);
});

test('A chat opened while the save is running cancels the erasing', async () => {
 const w = stand(), old = w.ctx; old.saveChat = async () => { w.ctx = { ...old, chatId: 'B', chat: [] }; };
 drop(w); await w.tick();
 assert.deepEqual(w.log, []);
});

test('Regenerate keeps the files until the new reply really comes', async () => {
 const w = stand(); w.sweeper.generationStarted('regenerate', {}, false); w.generating = true; drop(w);
 await w.tick(); assert.deepEqual(w.log, []);
 w.generating = false; await w.tick();
 assert.deepEqual(w.log, [], 'the reply failed');
 w.ctx.chat.push(post(4)); w.sweeper.received(); await w.tick();
 assert.deepEqual(w.log, ['save', file(2), file(3)]);
});

test('A picture that a branch still shows stays, the others go', async () => {
 const w = stand(); w.elsewhere = [file(2)]; drop(w); await w.tick();
 assert.deepEqual(w.log, ['save', file(3)]);
});

test('When the other chats cannot be checked, nothing is erased', async () => {
 const w = stand(), warn = console.warn; console.warn = () => {};
 try { w.broken = true; drop(w); await w.tick(); } finally { console.warn = warn; }
 assert.deepEqual(w.log, ['save']);
});

const chats = (...rows) => rows.map(([file_id, main_chat, integrity]) => ({ file_id, chat_metadata: { main_chat, integrity } }));
test('Related chats: the parent, its branches, their branches, copies, and branches whose parent was renamed', () => {
 const list = chats(['Main'], ['One', 'Main'], ['Two', 'Main'], ['Deep', 'One'], ['Stranger'], ['Other branch', 'Stranger']);
 assert.deepEqual(relatedChats(list, 'Main'), ['One', 'Two', 'Deep']);
 assert.deepEqual(relatedChats(list, 'Deep'), ['Main', 'One', 'Two']);
 assert.deepEqual(relatedChats(list, 'Stranger'), ['Other branch']);
 assert.deepEqual(relatedChats(chats(['New name'], ['B', 'Old name'], ['X']), 'New name'), ['B']);
 assert.deepEqual(relatedChats(chats(['A', '', 'slug'], ['A imported', '', 'slug'], ['Z', '', 'other']), 'A'), ['A imported']);
 assert.deepEqual(relatedChats([{ file_id: 'A' }, { file_id: 'A - Branch #1' }, { file_id: 'B' }], 'A'), ['A - Branch #1']);
});

test('Only related chats are read, and an unknown answer is an error', async () => {
 const read = [], list = chats(['Main'], ['One', 'Main'], ['Stranger']);
 const fetchImpl = async (path, options) => {
  const body = JSON.parse(options.body);
  if (path === '/api/characters/chats') return { ok: true, json: async () => list };
  read.push(body.file_name || body.id);
  return { ok: true, text: async () => JSON.stringify([{ extra: { src: file(2) } }]) };
 };
 const context = { chatId: 'Main', characterId: 0, characters: [{ avatar: 'mira.png' }] };
 assert.deepEqual([...await picturesInOtherChats([file(2), file(3)], { context, fetchImpl, headers: {} })], [file(2)]);
 assert.deepEqual(read, ['One']);
 const group = { chatId: 'g1', groupId: '7', groups: [{ id: '7', chats: ['g1', 'g2'] }] };
 await picturesInOtherChats([file(3)], { context: group, fetchImpl, headers: {} });
 assert.deepEqual(read, ['One', 'g2']);
 await assert.rejects(picturesInOtherChats([file(2)], { context, fetchImpl: async () => ({ ok: true, json: async () => ({ error: true }) }), headers: {} }));
 await assert.rejects(picturesInOtherChats([file(2)], { context, fetchImpl: async () => ({ ok: false, status: 500 }), headers: {} }));
});

test('A deleted swipe takes only the pictures that no other swipe has', async () => {
 const w = stand(); const p = w.ctx.chat[1];
 Object.assign(p, { swipe_id: 0, swipes: ['a', 'b'], swipe_info: [{ extra: post(2, 3).extra }, { extra: post(2, 7).extra }] });
 w.sweeper.remember();
 p.swipes.pop(); p.swipe_info.pop(); w.sweeper.deleted(); await w.tick();
 assert.deepEqual(w.log, ['save', file(7)]);
});

test('Pictures deleted by hand are not erased again', async () => {
 const w = stand(); w.sweeper.forget([file(2)]); drop(w); await w.tick();
 assert.deepEqual(w.log, ['save', file(3)]);
});
