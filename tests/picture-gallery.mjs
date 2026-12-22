import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chatPictures, forgetPicture, isReferencedInCurrentChat } from '../gallery-file-cleanup.js';
import { followShape } from '../studio-view.js';
import { deleteQuestion, deleteReport, pictureCount } from '../picture-gallery.js';

const file = n => '/user/images/sp-imagen/image_179529123456' + n + '.png';
const slots = (...rows) => ({ ness_media_slots_v2: { snapshot: { versions: rows.map(([n, at]) => ({ src: file(n), at })), selected: rows.length - 1, collapsed: true } } });
const makeChat = () => [
 { mes: 'a', extra: slots([1, 10]), swipe_id: 0, swipes: ['a'], swipe_info: [{ extra: {} }] },
 { mes: 'b' },
 { mes: 'd', swipe_id: 1, swipes: ['c', 'd'], extra: slots([2, 20], [3, 30]), swipe_info: [{ extra: slots([2, 20], [4, 25]) }, { extra: slots([2, 20], [3, 30]) }] },
];

test('Every picture is listed once, newest post first, with the swipe that hides it', () => {
 const list = chatPictures(makeChat());
 assert.deepEqual(list.map(p => [p.src, p.index, p.swipe]), [[file(3), 2, null], [file(4), 2, 0], [file(2), 2, null], [file(1), 0, null]]);
 assert.deepEqual(chatPictures(null), []);
 assert.deepEqual(chatPictures([null, {}, { extra: { ness_media_slots_v2: { snapshot: null } } }, { swipe_info: [null, { extra: 'x' }] }]), []);
});

test('An older picture that was never moved into the gallery is listed and deleted too', () => {
 const chat = [{ mes: '', extra: { sp_imagen_embeds: [{ src: file(5), kind: 'comic', generated_at: '2026-01-01T00:00:00Z' }] } }];
 assert.equal(chatPictures(chat)[0].kind, 'comic');
 forgetPicture(chat[0], file(5));
 assert.deepEqual(chatPictures(chat), []);
});

test('Deleting removes the copies in all swipes, and a failed save brings everything back', () => {
 const chat = makeChat(), before = JSON.stringify(chat);
 const undo = forgetPicture(chat[2], file(2));
 assert.equal(JSON.stringify(chat).includes(file(2)), false);
 assert.equal(isReferencedInCurrentChat(chat, file(2)), false);
 assert.equal(chat[2].extra.ness_media_slots_v2.snapshot.selected, 0, 'the shown picture stays shown');
 undo();
 assert.equal(JSON.stringify(chat), before);
 assert.equal(forgetPicture(chat[2], 'nothing'), null);
 assert.equal(forgetPicture(undefined, file(2)), null);
});

test('Several deletions in one post are undone in order', () => {
 const chat = makeChat(), before = JSON.stringify(chat);
 const steps = [];
 for (const n of [3, 2]) steps.unshift(forgetPicture(chat[2], file(n)));
 assert.equal(chat[2].extra.ness_media_slots_v2.snapshot.versions.length, 0);
 for (const step of steps) step();
 assert.equal(JSON.stringify(chat), before);
});

test('A file used by another swipe or by the text of a swipe is not erased', () => {
 const chat = makeChat();
 assert.equal(isReferencedInCurrentChat(chat, file(4)), true);
 chat[2].swipe_info[0].extra = {};
 assert.equal(isReferencedInCurrentChat(chat, file(4)), false);
 chat[2].swipes[0] = 'see ' + file(4);
 assert.equal(isReferencedInCurrentChat(chat, file(4)), true);
});

test('Questions and reports are readable Russian and say what happened to the files', () => {
 assert.deepEqual([1, 2, 5, 11, 21, 24, 112].map(pictureCount), ['1 картинка', '2 картинки', '5 картинок', '11 картинок', '21 картинка', '24 картинки', '112 картинок']);
 assert.match(deleteQuestion(3), /Удалить 3 картинки\?.*файлы сотрутся.*нельзя/);
 assert.match(deleteReport({ removed: 2, erased: 2, kept: 0, failed: 0, outside: 0 }), /Файлы тоже стёрты/);
 assert.doesNotMatch(deleteReport({ removed: 2, erased: 1, kept: 0, failed: 1, outside: 0 }), /тоже стёрт/);
});

test('The chat is saved before any file is erased', () => {
 const src = readFileSync(new URL('../media-slots.js', import.meta.url), 'utf8');
 const body = src.slice(src.indexOf('async function deletePictures'), src.indexOf('async function revealPicture'));
 assert.ok(body.indexOf('current.saveChat()') > 0 && body.indexOf('current.saveChat()') < body.indexOf('deleteSpImagenOwnedFile('));
 assert.match(body, /isReferencedInCurrentChat\(chat, source\)/);
 assert.match(src, /undoSwipes = forgetPicture\(message, selectedImage\.src, \{ swipesOnly: true \}\)/);
});

test('A frame takes the ordered shape at once and the real one after loading', () => {
 const set = {}, frame = { style: { setProperty: (name, value) => { set[name] = value; } } };
 let load;
 const image = { complete: false, naturalWidth: 0, naturalHeight: 0, addEventListener: (type, run) => { load = run; } };
 followShape(frame, image, '16:9');
 assert.equal(set['--shape'], '1.7778');
 Object.assign(image, { naturalWidth: 1024, naturalHeight: 1024 });
 load();
 assert.equal(set['--shape'], '1.0000');
 for (const odd of ['', null, undefined, 'auto', '0:0', '2:', 'x:y']) followShape(frame, null, odd);
 assert.equal(set['--shape'], '1.0000', 'an unknown shape changes nothing');
});
