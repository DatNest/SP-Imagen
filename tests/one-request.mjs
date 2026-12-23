// One text request per picture and pictures right after a reply.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTO_MARK, markPicture, normalizeQuickMode, wantsPicture, repliesSincePicture, describeAuto, oneRequestRule, readDirectorReview, settleCoverage, settleZones, catalogueText } from '../quick-mode.js';
import { parseExperimentalDirector } from '../experimental-director.js';
import { createAutoDraw } from '../auto-draw.js';

const reply = (mes, extra = {}) => ({ name: 'Mira', mes, extra }), user = mes => ({ is_user: true, mes });
const auto = (over = {}) => normalizeQuickMode({ auto: { mode: 'draw', ...over } }).auto;

test('Nothing is switched on by itself, and broken settings do not switch it on', () => {
    for (const raw of [undefined, null, 5, [], 'draw', { auto: 'draw' }, { auto: { mode: 'yes', every: -3, words: 7 } }]) {
        const quick = normalizeQuickMode(raw);
        assert.equal(quick.oneRequest, false); assert.equal(quick.auto.mode, 'off'); assert.equal(quick.auto.every, 1); assert.equal(quick.auto.words, '');
    }
    const kept = { oneRequest: true, auto: { mode: 'ask', when: 'word', every: 250, words: 'снег', swipes: true, npcs: false, kind: 'comic' } };
    assert.deepEqual(normalizeQuickMode(kept), kept, 'the number of the player is not cut');
});

test('Only a real reply of the story gets a picture', () => {
    const chat = [reply('Greeting'), user('Hi'), reply('Snow falls.')];
    assert.equal(wantsPicture(chat, 2, 'normal', auto()), true);
    assert.equal(wantsPicture(chat, 2, 'normal', auto({ mode: 'off' })), false);
    assert.equal(wantsPicture(chat, 0, 'first_message', auto()), false); assert.equal(wantsPicture(chat, 0, 'normal', auto()), false);
    assert.equal(wantsPicture(chat, 1, 'normal', auto()), false); assert.equal(wantsPicture(chat, 9, 'normal', auto()), false);
    for (const type of ['quiet', 'impersonate', 'extension']) assert.equal(wantsPicture(chat, 2, type, auto()), false);
    for (const empty of ['', '  ', '...']) assert.equal(wantsPicture([reply('x'), reply(empty)], 1, 'normal', auto()), false);
    assert.equal(wantsPicture([reply('x'), { ...reply('note'), is_system: true }], 1, 'normal', auto()), false);
    assert.equal(wantsPicture(chat, 2, 'swipe', auto()), false); assert.equal(wantsPicture(chat, 2, 'swipe', auto({ swipes: true })), true);
    const drawn = reply('Snow'); markPicture(drawn);
    assert.equal(wantsPicture([reply('x'), drawn], 1, 'continue', auto()), false, 'a continued reply is not paid twice');
    // SillyTavern copies extra to the new swipe.
    const swiped = { ...drawn, swipe_id: 1, extra: { ...drawn.extra } };
    assert.equal(wantsPicture([reply('x'), swiped], 1, 'swipe', auto({ swipes: true, every: 5 })), true);
    assert.equal(wantsPicture([reply('x'), swiped], 1, 'swipe', auto()), false);
    markPicture(swiped); assert.equal(wantsPicture([reply('x'), swiped], 1, 'swipe', auto({ swipes: true })), false);
});

test('Every third reply is counted from the last picture, words are found in any form', () => {
    const chat = [reply('Greeting'), user('a'), reply('1', { [AUTO_MARK]: 1 }), user('b'), reply('2'), user('c'), reply('3'), user('d'), reply('4')];
    assert.deepEqual([4, 6, 8].map(i => repliesSincePicture(chat, i)), [1, 2, 3]);
    assert.deepEqual([4, 6, 8].map(i => wantsPicture(chat, i, 'normal', auto({ every: 3 }))), [false, false, true]);
    assert.equal(wantsPicture([reply('x'), reply('Она ОБНЯЛА его под ёлкой')], 1, 'normal', auto({ when: 'word', words: 'дракон, елкой' })), true);
    assert.equal(wantsPicture([reply('x'), reply('Тишина')], 1, 'normal', auto({ when: 'word', words: 'дракон,, ' })), false);
    assert.equal(wantsPicture([reply('x'), reply('Тишина')], 1, 'normal', auto({ when: 'word', words: ' , ' })), false, 'no words is not every word');
});

test('The price is told in plain Russian', () => {
    const say = over => describeAuto(auto(over));
    assert.match(say({ mode: 'off' }), /выключено/); assert.match(say({}), /После каждого ответа.*1 платная картинка/); assert.match(say({ mode: 'ask' }), /только когда нажмёшь/);
    for (const [n, word] of [[2, 'ответа'], [5, 'ответов'], [11, 'ответов'], [21, 'ответ'], [22, 'ответа'], [100, 'ответов']]) assert.ok(say({ every: n }).startsWith('Раз в ' + n + ' ' + word + ':'), say({ every: n }));
    assert.match(say({ when: 'word', words: '' }), /ни одного слова/);
});

const slots = { schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'single illustration', scene: 'bridge', borders: '', characters: [{ subject: 'girl', name: 'Mira', appearance: 'brown hair', wardrobe: 'red coat', action: 'smiling' }], bubbles: [], lettering: [] };
const catalog = { 'Peace / Serenity': 'soft light', Joy: 'open composition' };

test('The choice of the director is read from the same answer and never spoils it', () => {
    const answer = JSON.stringify({ review: { mood: 'joy', rating: 'NSFW', coverage: [{ name: 'Mira', upper: 'uncovered', lower: 'covered' }, null, { name: '' }] }, ...slots });
    assert.deepEqual(readDirectorReview('```json\n' + answer + '\n```', catalog), { mood: 'Joy', rating: 'nsfw', coverage: [{ name: 'Mira', upper: 'uncovered', lower: 'covered' }] });
    assert.equal(parseExperimentalDirector(answer, { kind: 'snapshot', includeText: true }).config.prompt, parseExperimentalDirector(JSON.stringify(slots), { kind: 'snapshot', includeText: true }).config.prompt);
    for (const odd of ['', 'no', '[]', JSON.stringify(slots), JSON.stringify({ ...slots, review: 'sfw' })]) assert.equal(readDirectorReview(odd, catalog), null);
    assert.deepEqual(readDirectorReview(JSON.stringify({ ...slots, review: { mood: 'New one', rating: 'maybe', coverage: 'x' } }), catalog), { mood: '', rating: null, coverage: [] });
});

test('The player is above the director, the director is above the wardrobe record', () => {
    const row = { automatic: { upper: 'covered', lower: 'covered' }, manual: { lower: 'covered' } };
    assert.deepEqual(settleCoverage(row, { upper: 'uncovered', lower: 'uncovered' }), { upper: 'uncovered', lower: 'covered' });
    assert.deepEqual(settleCoverage(row, { upper: 'unknown' }), { upper: 'covered', lower: 'covered' });
    assert.deepEqual(settleCoverage(undefined, undefined), { upper: 'unknown', lower: 'unknown' });
    const zones = { upper_front: 'a', lower_front: 'b' };
    assert.deepEqual(settleZones(zones, { upper: 'uncovered', lower: 'covered' }, 'nsfw'), { upper_front: 'a' });
    assert.deepEqual(settleZones(zones, { upper: 'uncovered', lower: 'uncovered' }, 'sfw'), {}, 'an ordinary scene shows nothing');
});

test('The instruction asks only for what is still open', () => {
    const open = oneRequestRule({ guidance: 'GUIDE', structured: true, pickMood: true, rating: '' }), chosen = oneRequestRule({ guidance: 'GUIDE', structured: true, pickMood: false, rating: 'sfw' });
    assert.match(open, /GUIDE/); assert.match(open, /"review"/); assert.match(open, /exact name of the ONE category/);
    assert.match(chosen, /MOOD: "NONE"/); assert.match(chosen, /already decided the rating: sfw/);
    assert.doesNotMatch(oneRequestRule({ guidance: 'GUIDE', structured: false, pickMood: true }), /"review"/); assert.equal(oneRequestRule({ structured: false, pickMood: false }), '');
    assert.equal(catalogueText(catalog), 'Peace / Serenity: soft light\nJoy: open composition');
});

const wait = ms => new Promise(done => setTimeout(done, ms));
function stand(over = {}) {
    const chat = [reply('Greeting'), user('Hi'), reply('One'), reply('Two')], now = { chat, chatId: 'a' }, drawn = [], state = { typing: false, busy: false, auto: auto(over) };
    let act = async () => {};
    const own = createAutoDraw({ settings: () => state.auto, getContext: () => now, isTyping: () => state.typing, isBusy: async () => state.busy, pause: 2, draw: async request => { drawn.push(request.index); await act(request); } });
    return { chat, now, drawn, state, own, does: fn => { act = fn; } };
}

/** Waits for the result, not for a time: a busy computer is slower. */
async function drew(s, wanted) {
    for (let i = 0; i < 400 && (s.own.waiting || s.drawn.length < wanted.length); i++) await wait(5);
    await wait(15); assert.deepEqual(s.drawn, wanted);
}

test('Replies are drawn one after another, after the typing and the other work is over', async () => {
    const s = stand(); s.state.typing = true; let running = 0, most = 0;
    s.does(async () => { most = Math.max(most, ++running); await wait(8); running--; });
    s.own.replied(2, 'normal'); s.own.replied(3, 'normal'); await wait(15); assert.deepEqual(s.drawn, []);
    s.state.typing = false; s.state.busy = true; await wait(15); assert.deepEqual(s.drawn, []);
    s.state.busy = false; await drew(s, [2, 3]); assert.equal(most, 1);
});

test('A stopped reply, a deleted one, another chat and a switched off mode order nothing', async () => {
    let s = stand(); s.own.started('normal', false); s.own.halted(); s.own.replied(2, 'normal'); await wait(10); assert.deepEqual(s.drawn, []);
    s.own.started('normal', true); s.own.replied(2, 'normal'); await wait(10); assert.deepEqual(s.drawn, [], 'a dry run is not a new reply');
    s.own.started('normal', false); s.own.replied(2, 'normal'); await drew(s, [2]);
    s = stand(); s.state.typing = true; s.own.replied(3, 'normal'); s.chat.pop(); s.state.typing = false; await wait(10); assert.deepEqual(s.drawn, []);
    s = stand(); s.state.typing = true; s.own.replied(3, 'normal'); s.now.chat = [reply('x')]; s.state.typing = false; await wait(10); assert.deepEqual(s.drawn, []);
    s = stand(); s.state.typing = true; s.own.replied(3, 'normal'); s.state.auto = auto({ mode: 'off' }); s.state.typing = false; await wait(10); assert.deepEqual(s.drawn, []);
    assert.equal(s.own.waiting, 0);
});

test('A continued or translated reply is drawn once with its last text, a stop drops the queue, an error does not', async () => {
    let s = stand(); s.state.typing = true; s.own.replied(3, 'normal'); s.chat[3].mes = 'Two and more'; s.own.replied(3, 'continue'); s.chat[3].mes = 'Два'; s.own.edited(3); s.state.typing = false; await drew(s, [3]);
    s = stand(); s.does(async () => { throw Object.assign(Error('stop'), { told: true }); }); s.own.replied(2, 'normal'); s.own.replied(3, 'normal'); await drew(s, [2]);
    s = stand(); s.does(async () => { throw Error('down'); }); s.own.replied(2, 'normal'); s.own.replied(3, 'normal'); await drew(s, [2, 3]);
    s = stand(); s.own.replied(2, 'normal'); s.own.forget(); await wait(10); assert.deepEqual(s.drawn, []);
});

test('The connection to SillyTavern and the windows is in place', () => {
    const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8'), runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    for (const name of ['GENERATION_STARTED', 'GENERATION_STOPPED', 'CHARACTER_MESSAGE_RENDERED']) assert.match(index, new RegExp('eventSource\\.on\\(event_types\\.' + name + '[^\\n]*autoDraw\\.'));
    assert.match(runtime, /const stopViewportTracking=auto\?\(\)=>\{\}:mountDialog/, 'no window opens by itself');
    assert.match(runtime, /if\(auto&&\(auto\.mode!=='draw'\|\|config\.appearanceWarnings\?\.length\)\)/, 'a doubtful prompt is not paid for without the player');
    assert.match(runtime, /if\(oneRequest\)compositionWarning='';\s*else if\(atOnce/);
});
