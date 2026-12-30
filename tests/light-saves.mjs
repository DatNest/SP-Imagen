import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sceneOffFile } from '../scene-off-file.js';
import { createChatSaver, saveSteps, sendChat, watchTavern } from '../chat-save.js';
import { withOperationDeadline } from '../operation-timeout.js';
import { DRAFT_FIELD, savePostDraft, discardPostDraft, readPostDraft, takeDraftOff } from '../post-drafts.js';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const wait = ms => new Promise(ready => setTimeout(ready, ms));
const listener = () => ({ addEventListener() {}, removeEventListener() {} });
globalThis.document = { visibilityState: 'visible', ...listener() };
globalThis.window = listener();
const store = new Map();
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key) };

function tavern() {
    const saves = [];
    const st = { chatId: 'a', chat: [{ name: 'Mira', mes: 'Привет', send_date: '1' }], chatMetadata: { variables: {} } };
    st.saveMetadata = async () => { saves.push(JSON.stringify([{ chat_metadata: st.chatMetadata }, ...st.chat])); };
    globalThis.SillyTavern = { getContext: () => st };
    return { st, saves };
}

test('The working copies of the scene are read as before and never get into the file', () => {
    const variables = { sp_imagen_parsed_scene: 'старая сцена', other: 'моё' };
    assert.equal(sceneOffFile(variables), variables);
    assert.equal(variables.sp_imagen_parsed_scene, 'старая сцена', 'an old chat loses nothing in the memory');
    variables.sp_imagen_parsed_scene = 'новая'; variables.sp_imagen_tracker_scene = 'правка'; variables.sp_imagen_npc_request_scene = 'посты';
    sceneOffFile(variables);
    assert.equal(variables['sp_imagen_tracker_scene'], 'правка');
    assert.deepEqual(JSON.parse(JSON.stringify(variables)), { other: 'моё' });
    delete variables.sp_imagen_parsed_scene; assert.equal(variables.sp_imagen_parsed_scene, undefined);
    assert.equal(sceneOffFile(undefined), undefined); assert.equal(sceneOffFile(null), null);
});

test('Steps that come together share one save, and new ones do not put it off', async () => {
    const { st, saves } = tavern(), saver = createChatSaver({ getContext: () => st, failed() {}, pause: 40, atOnce: false, again: false });
    for (let i = 0; i < 6; i++) { saver.soon(); await wait(10); }
    assert.ok(saves.length >= 1, 'typing without a rest does not hold the save back');
    await wait(70); assert.ok(saves.length <= 2);
    delete st.chatMetadata.variables; saver.soon(); st.chatMetadata.variables = {}; const was = saves.length;
    await wait(60); assert.equal(saves.length, was + 1, 'a chat that had no variables yet');
});

test('A draft is in the browser at once and in the chat a moment later', async () => {
    const { st, saves } = tavern();
    savePostDraft(st, 0, { kind: 'comic', stage: 'parsed', parser: { parsedScene: 'сцена' } });
    savePostDraft(st, 0, { kind: 'comic', stage: 'director', directorRaw: 'ответ' });
    assert.ok([...store.values()].some(text => text.includes('ответ'))); assert.equal(saves.length, 0);
    await saveSteps.flush(); assert.equal(saves.length, 1); assert.match(saves[0], /ответ/);
    assert.equal(readPostDraft(st, 0).stage, 'director');
});

test('A draft thrown away by the player is saved at once, a finished one is not saved again', async () => {
    const { st, saves } = tavern();
    savePostDraft(st, 0, { kind: 'comic', stage: 'parsed', parser: { parsedScene: 'сцена' } });
    st.chat[0].swipe_id = 0; st.chat[0].swipe_info = [{ extra: { [DRAFT_FIELD]: { version: 1 } } }];
    discardPostDraft(st, 0); await wait(1);
    assert.equal(saves.length, 1); assert.doesNotMatch(saves[0], /sp_imagen_post_draft_v1/);
    savePostDraft(st, 0, { kind: 'comic', stage: 'prompt', final: { config: { prompt: '1girl' } } });
    assert.equal(takeDraftOff(st.chat[0]), true); await saveSteps.flush(); const was = saves.length;
    discardPostDraft(st, 0); await wait(1); assert.equal(saves.length, was);
    assert.equal(readPostDraft(st, 0), null, 'the copy in the browser is gone too');
});

/** SillyTavern as it is: looks every 100 ms, gives up after a second without a word, reads the chat when it begins. */
function busyTavern(ms = 30) {
    const { st } = tavern(), t = { st, file: '', saves: 0, gaveUp: 0, saving: false, ms };
    t.save = async (length = t.ms) => {
        const end = performance.now() + 1000;
        do { await wait(100); } while (t.saving && performance.now() < end);
        if (t.saving) { t.gaveUp++; return; }
        t.saving = true; t.saves++;
        const text = JSON.stringify([{ chat_metadata: st.chatMetadata }, ...st.chat]), id = st.chatId;
        await wait(length); t.file = id + text; t.saving = false;
    };
    st.saveChat = st.saveMetadata = () => t.save();
    watchTavern(() => t.saving);
    return t;
}
/** The real publish() of the gallery with the smallest surroundings. */
function gallery(t) {
    const src = read('media-slots.js'), body = src.slice(src.indexOf('  async function publish('), src.indexOf('  // The shelf of finished pictures whose chat'));
    const STORE = 'ness_media_slots_v2', around = {
        STORE, LABEL: {}, CHAT_LEFT: 'LEFT', validKind: () => true, validCustomId: () => true, safeUrl: Boolean, eligible: () => true, alive: m => m,
        context: () => globalThis.SillyTavern.getContext(), getExtension: () => ({}), withOperationDeadline, homeOf: home => ({ home }), migrateMessage() {}, showWork() {}, paintPost() {}, paint() {},
        slotsOf: (m, make) => { if (make) { m.extra ||= {}; m.extra[STORE] ||= {}; } return m.extra?.[STORE]; },
        addVersion: (slot, item) => { slot.versions.push(item); }, takeDraftOff, saveSteps, sendChat,
    };
    return new Function(...Object.keys(around), body + '\nreturn publish;')(...Object.values(around));
}
const drawn = { src: '/picture.png', config: { prompt: '1girl' } };
const withDraft = t => savePostDraft(t.st, 0, { kind: 'comic', stage: 'prompt', final: { config: { prompt: '1girl' } } });

test('A picture gets into the file even if somebody else saves a long chat at that moment', async () => {
    const t = busyTavern(); withDraft(t); saveSteps.forget();
    void t.save(1700); await wait(130); assert.equal(t.saving, true);
    const stored = await gallery(t)(0, 'comic', drawn);
    assert.ok(t.gaveUp > 0, 'SillyTavern has given up at least once');
    assert.equal(stored.savePending, undefined); assert.match(t.file, /picture\.png/); assert.doesNotMatch(t.file, /sp_imagen_post_draft_v1/);
    discardPostDraft(t.st, 0); await wait(200); assert.equal(t.saves, 2, 'the other save and ours, no third one');
});

test('A step is not lost behind a long save either, and an own save on its way does not hold the picture back', async () => {
    const t = busyTavern(); void t.save(1500); await wait(130);
    t.st.chat[0].mes = 'шаг'; saveSteps.soon(); await saveSteps.flush(); assert.match(t.file, /шаг/);
    const own = busyTavern(1300); own.st.chat[0].mes = 'шаг'; saveSteps.soon(); void saveSteps.flush(); await wait(130); assert.equal(own.saving, true);
    await gallery(own)(0, 'comic', drawn); assert.match(own.file, /picture\.png/); await wait(1500); assert.equal(own.saves, 2);
});

test('A step still asking for its save lets the picture take it along', async () => {
    const t = busyTavern(); void t.save(2300); await wait(130);
    t.st.chat[0].mes = 'шаг'; saveSteps.soon(); void saveSteps.flush(); await wait(1200);
    await gallery(t)(0, 'comic', drawn); await wait(400);
    assert.match(t.file, /шаг/); assert.match(t.file, /picture\.png/); assert.equal(t.saves, 2);
});

test('Another chat opened meanwhile gets neither the picture nor a save, and the draft comes back', async () => {
    const t = busyTavern(); withDraft(t); saveSteps.forget(); const post = t.st.chat[0];
    void t.save(1400); await wait(130);
    const going = gallery(t)(0, 'comic', drawn); await wait(200);
    const other = { ...t.st, chatId: 'b', chat: [{ mes: 'чужой' }], chatMetadata: { variables: {} } }; globalThis.SillyTavern = { getContext: () => other };
    await assert.rejects(going, error => error.code === 'LEFT');
    assert.ok(post.extra[DRAFT_FIELD], 'the draft is at its post again'); assert.equal(post.extra.ness_media_slots_v2, undefined);
    await wait(1800); assert.equal(t.saves, 1, 'only the save that was not ours');
});

test('A draft of another picture stays when this one is ready', async () => {
    const t = busyTavern(); savePostDraft(t.st, 0, { kind: 'comic', stage: 'prompt', final: { config: { prompt: 'совсем другой' } } }); saveSteps.forget();
    await gallery(t)(0, 'comic', drawn); assert.match(t.file, /совсем другой/); assert.match(t.file, /picture\.png/);
});

test('A step waiting for its save is not written into another chat, and the page that goes away saves at once', async () => {
    const t = busyTavern(); saveSteps.soon(); t.st.chatId = 'b'; await saveSteps.flush(); assert.equal(t.saves, 0);
    t.st.chatId = 'a'; const heard = {}; window.addEventListener = (name, call) => { heard[name] = call; };
    saveSteps.soon(); heard.pagehide(); await wait(200); assert.equal(t.saves, 1); window.addEventListener = () => {};
});

test('No step of a picture sends the chat by itself, and after a reload an empty scene is not ordered', () => {
    const runtime = read('runtime.js'), slots = read('media-slots.js');
    assert.doesNotMatch(runtime, /saveNessGenerationMetadata/); assert.ok(runtime.split('saveSteps.soon()').length > 9); assert.ok(runtime.split('sceneOffFile(').length > 3);
    assert.equal(runtime.split('requireScene(v);').length - 1, 2);
    assert.match(slots, /subscribe\('CHAT_CHANGED', lighten\); lighten\(\);/); assert.match(slots, /watchTavern\(\(\) => tavernScript\.isChatSaving === true\)/);
    const bare = slots.split('\n').filter(line => /await current\.saveChat\(\)/.test(line)); assert.deepEqual(bare, [], 'every save here is asked for until it has gone');
});
