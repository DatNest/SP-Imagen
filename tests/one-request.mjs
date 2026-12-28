// One text request per picture and pictures right after a reply.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTO_MARK, markPicture, normalizeQuickMode, wantsPicture, repliesSincePicture, describeAuto, openCastRule, oneRequestRule, readDirectorReview, settleCoverage, settleZones, catalogueText } from '../quick-mode.js';
import { parseExperimentalDirector } from '../experimental-director.js';
import { createAutoDraw } from '../auto-draw.js';
import { CODE_PROMPT_DEFAULTS } from '../code-prompts.js';
import { insertSkinAppearance } from '../appearance-board.js';
import { homeOf, noteVariant } from '../reply-variant.js';
import { moveOldPictures } from '../late-picture.js';
import { findPost, sameChat } from '../picture-delivery.js';

const reply = (mes, extra = {}) => ({ name: 'Mira', mes, extra }), user = mes => ({ is_user: true, mes });
const auto = (over = {}) => normalizeQuickMode({ auto: { mode: 'draw', ...over } }).auto;

test('Nothing is switched on by itself, and broken settings do not switch it on', () => {
    for (const raw of [undefined, null, 5, [], 'draw', { auto: 'draw' }, { auto: { mode: 'yes', every: -3, words: 7 } }]) {
        const quick = normalizeQuickMode(raw);
        assert.equal(quick.oneRequest, false); assert.equal(quick.auto.mode, 'off'); assert.equal(quick.auto.every, 1); assert.equal(quick.auto.words, '');
    }
    const kept = { oneRequest: true, openCast: false, auto: { mode: 'ask', scene: 'reply', when: 'word', every: 250, words: 'снег', swipes: true, npcs: false, kind: 'comic' } };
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

test('Nobody is told to look at the viewer, and one category decides the camera', () => {
    const rule = oneRequestRule({ guidance: CODE_PROMPT_DEFAULTS.director_choice, structured: true, pickMood: true, rating: '' });
    assert.match(rule, /nobody looks at the viewer or into the camera/); assert.match(rule, /for each panel and each inset/, 'a comic keeps a camera of its own in every panel');
    assert.match(rule, /no framing, angle or light from the other categories/); assert.match(rule, /All other fields that were asked for stay/); assert.doesNotMatch(rule, /only field/, 'the field "frame" is asked for, too');
    assert.match(rule, /or the directions above ask for it/, 'a profile may want a POV picture');
    assert.match(openCastRule(), /present but not drawn is not the viewer/); assert.match(oneRequestRule({ structured: false, pickMood: true }), /nothing from the other categories/);
});

const wait = ms => new Promise(done => setTimeout(done, ms));
function stand(over = {}) {
    const chat = [reply('Greeting'), user('Hi'), reply('One'), reply('Two')], now = { chat, chatId: 'a' }, drawn = [], state = { typing: false, busy: false, auto: auto(over) };
    let act = async () => {};
    const own = createAutoDraw({ settings: () => state.auto, getContext: () => now, isTyping: () => state.typing, isBusy: async () => state.busy, pause: 2, draw: async request => { drawn.push(request.index); await act(request); } });
    const say = (index, type = 'normal') => {
        const same = type === 'continue' || type === 'swipe', later = now.chat.splice(same ? index + 1 : index);
        own.started(type, false); if (!same) now.chat.push(later.shift());
        own.replied(index, type); now.chat.push(...later);
    };
    return { chat, now, drawn, state, own, say, does: fn => { act = fn; } };
}

/** Waits for the result, not for a time: a busy computer is slower. */
async function drew(s, wanted) {
    for (let i = 0; i < 400 && (s.own.waiting || s.drawn.length < wanted.length); i++) await wait(5);
    await wait(15); assert.deepEqual(s.drawn, wanted);
}

test('Replies are drawn one after another, after the typing and the other work is over', async () => {
    const s = stand(); s.state.typing = true; let running = 0, most = 0;
    s.does(async () => { most = Math.max(most, ++running); await wait(8); running--; });
    s.say(2, 'normal'); s.say(3, 'normal'); await wait(15); assert.deepEqual(s.drawn, []);
    s.state.typing = false; s.state.busy = true; await wait(15); assert.deepEqual(s.drawn, []);
    s.state.busy = false; await drew(s, [2, 3]); assert.equal(most, 1);
});

test('A stopped reply, a deleted one, another chat and a switched off mode order nothing', async () => {
    let s = stand(); s.own.started('normal', false); s.own.halted(); s.own.replied(3, 'normal'); await wait(10); assert.deepEqual(s.drawn, []);
    s.own.started('normal', true); s.own.replied(3, 'normal'); await wait(10); assert.deepEqual(s.drawn, [], 'a dry run is not a new reply');
    s.say(2, 'normal'); await drew(s, [2]);
    s = stand(); s.state.typing = true; s.say(3, 'normal'); s.chat.pop(); s.state.typing = false; await wait(10); assert.deepEqual(s.drawn, []);
    s = stand(); s.state.typing = true; s.say(3, 'normal'); s.now.chat = [reply('x')]; s.state.typing = false; await wait(10); assert.deepEqual(s.drawn, []);
    s = stand(); s.state.typing = true; s.say(3, 'normal'); s.state.auto = auto({ mode: 'off' }); s.state.typing = false; await wait(10); assert.deepEqual(s.drawn, []);
    assert.equal(s.own.waiting, 0);
});

test('A broken stream and a variant that was turned away order nothing', async () => {
    let s = stand(); const broken = { isStopped: true }, last = s.chat.pop(); s.own.started('normal', false); s.chat.push(last); s.now.streamingProcessor = broken; s.own.replied(3, 'normal'); await wait(10); assert.deepEqual(s.drawn, []);
    s.say(3, 'normal'); await drew(s, [3]); // the old broken stream says nothing about the next reply
    s = stand(); s.state.typing = true; s.say(3, 'normal'); s.chat[3].swipe_id = 1; s.state.typing = false; await wait(15); assert.deepEqual(s.drawn, []);
});

test('A paid picture stays with the variant it was drawn for', () => {
    const post = { mes: 'one', swipe_id: 0, swipes: ['one'], swipe_info: [{ extra: {} }], extra: { shown: true } }, made = noteVariant(post);
    assert.equal(homeOf(post, made).home, post); assert.equal(homeOf(post, made).swipe, undefined);
    Object.assign(post, { mes: 'two', swipe_id: 1, swipes: ['one', 'two'], swipe_info: [{ extra: { first: true } }, { extra: {} }] });
    assert.equal(homeOf(post, made).home, post.swipe_info[0]); assert.equal(homeOf(post, made).swipe, 0);
    Object.assign(post, { swipe_id: 2, mes: 'three', swipes: ['zero', 'one', 'three'], swipe_info: [{}, { extra: { moved: true } }, {}] });
    assert.equal(homeOf(post, made).home, post.swipe_info[1], 'found by its text after another variant was deleted');
    assert.equal(homeOf({ mes: 'edited', swipe_id: 0, swipes: ['edited'], swipe_info: [{}] }, made).home.mes, 'edited', 'an edited reply is the same variant');
    assert.equal(homeOf({ mes: 'x' }, made).home.mes, 'x', 'no variants at all'); assert.equal(homeOf(post, null).home, post);
    const lost = { mes: 'two', swipe_id: 1, swipes: ['one', 'two'] }; assert.equal(homeOf(lost, made).home, lost.swipe_info[0], 'a place is made for it: a paid picture is never lost');
});

test('A continued or translated reply is drawn once with its last text, a stop and a failure drop the queue, the trouble of one post does not', async () => {
    let s = stand(); s.state.typing = true; s.say(3, 'normal'); s.chat[3].mes = 'Two and more'; s.say(3, 'continue'); s.chat[3].mes = 'Два'; s.state.typing = false; await drew(s, [3]);
    s = stand(); s.does(async () => { throw Object.assign(Error('stop'), { told: true }); }); s.say(2, 'normal'); s.say(3, 'normal'); await drew(s, [2]);
    s = stand(); const waited = []; s.does(async request => { waited.push(request.auto.waiting); throw Error('down'); }); s.say(2, 'normal'); s.say(3, 'normal'); await drew(s, [2]); assert.deepEqual(waited, [1], 'a dead service is not paid again and again');
    for (const flag of ['only', 'quiet']) { s = stand(); s.does(async () => { throw Object.assign(Error('deleted'), { [flag]: true }); }); s.say(2, 'normal'); s.say(3, 'normal'); await drew(s, [2, 3]); }
    s = stand(); s.say(2, 'normal'); s.own.forget(); await wait(10); assert.deepEqual(s.drawn, []);
});

test('Only a reply that was just written starts a picture', async () => {
    const s = stand(); s.own.replied(3, 'normal'); s.own.replied(2, undefined); await wait(12); assert.deepEqual(s.drawn, [], 'another extension shows old replies anew');
    s.say(3, 'normal'); await drew(s, [3]); s.drawn.length = 0; s.own.replied(3, undefined); await wait(12); assert.deepEqual(s.drawn, []);
    s.own.started('normal', false); s.own.replied(3, undefined); s.own.replied(2, undefined); await wait(12); assert.deepEqual(s.drawn, [], 'the last reply is shown anew while the next one is being written');
});

test('An error of the check does not repeat for ever', async () => {
    const chat = [reply('Greeting'), user('Hi'), reply('One')], errors = [], now = { chat, chatId: 'a' };
    const own = createAutoDraw({ settings: () => auto(), getContext: () => now, isTyping: () => false, isBusy: async () => { throw Error('broken'); }, pause: 2, draw: async () => {}, onError: error => errors.push(error) });
    const last = chat.pop(); own.started('normal', false); chat.push(last); own.replied(2, 'normal'); await wait(40); assert.equal(errors.length, 1); assert.equal(own.waiting, 0);
});

test('A continued swipe with swipes off and the first half before a tool order nothing', () => {
    const chat = [reply('Greeting'), user('Hi'), { ...reply('One'), swipe_id: 1, extra: { [AUTO_MARK]: 1 } }];
    assert.equal(wantsPicture(chat, 2, 'continue', auto({ every: 5 })), false); assert.equal(wantsPicture(chat, 2, 'continue', auto({ every: 5, swipes: true })), true);
    const half = [reply('Greeting'), user('Hi'), reply('I will look'), { is_system: true, mes: '', extra: { tool_invocations: [{}] } }, reply('Here')];
    assert.equal(wantsPicture(half, 2, 'normal', auto()), false); assert.equal(wantsPicture(half, 4, 'normal', auto()), true);
});

test('An automatic picture that cannot start says why', () => {
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    assert.match(runtime, /const giveUp=\(reason,more=\{\}\)=>\{reject\(Object\.assign\(Error\(reason\),more\)\);close\('cancelled',true\);\}/, 'closing the window first would swallow the reason');
    assert.doesNotMatch(runtime, /close\('cancelled',true\);reject\(/);
});

test('Looks written by the director and the clothes never run together', () => {
    const records = new Map([['character_mira', { name: 'Mira', base: 'brown hair', regionTags: { upper_front: 'ZONEUP' }, reviewCoverage: { upper: 'uncovered', lower: 'unknown' } }]]);
    const run = (text, over = {}) => insertSkinAppearance(text, new Map([['character_mira', { ...records.get('character_mira'), ...over }]]), text);
    const P = tail => '1girl, room | girl, Mira, brown hair' + tail;
    assert.equal(run(P(' [[NESS_SKIN:character_mira:none]]; red coat; smiling')), P('; red coat; smiling'));
    assert.equal(run(P(', [[NESS_SKIN:character_mira:none]]; red coat')), P('; red coat'));
    assert.equal(run(P(' [[NESS_SKIN:character_mira:upper_front]]; red coat')), P(', ZONEUP; red coat'));
    assert.equal(run(P(' [[NESS_SKIN:character_mira:upper_front]]; red coat'), { regionTags: {} }), P('; red coat'), 'nothing may be shown');
    assert.match(run(P(' [[NESS_SKIN:character_mira:none]] | boy, Oren')), /brown hair \| boy, Oren/);
    assert.equal(run('| girl, Mira, [[NESS_VIS:character_mira:head]] [[NESS_SKIN:character_mira:none]]; red coat'), '| girl, Mira, [[NESS_VIS:character_mira:head]] red coat', 'after the marker the old way');
});

test('The connection to SillyTavern and the windows is in place', () => {
    const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8'), runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    for (const name of ['GENERATION_STARTED', 'GENERATION_STOPPED', 'CHARACTER_MESSAGE_RENDERED']) assert.match(index, new RegExp('eventSource\\.on\\(event_types\\.' + name + '[^\\n]*autoDraw\\.'));
    assert.match(runtime, /const stopViewportTracking=auto\?\(\)=>\{\}:mountDialog/, 'no window opens by itself');
    assert.match(runtime, /if\(auto&&\(auto\.mode!=='draw'\|\|config\.appearanceWarnings\?\.length\)\)/, 'a doubtful prompt is not paid for without the player');
    assert.match(runtime, /if\(oneRequest\)compositionWarning='';\s*else if\(atOnce/);
});

test('Words that the player cannot see do not order anything', () => {
    const word = auto({ when: 'word', words: 'дракон' }), ask = text => wantsPicture([reply('x'), reply(text)], 1, 'normal', word);
    assert.equal(ask('Мира пьёт чай.<!-- память: дракон улетел -->'), false); assert.equal(ask('<span class="дракон">Чай</span>'), false);
    assert.equal(ask('<b>Дракон</b> пьёт чай'), true); assert.equal(ask('2 < 3, дракон > кота'), true);
    assert.equal(wantsPicture([reply('x'), reply('дракон')], 1, 'normal', word, 'Мира пьёт чай'), false, 'what the reader sees is what counts');
});

test('Switched off while the prompt is being made: the picture is not ordered', async () => {
    const s = stand({ mode: 'draw' }), seen = [];
    s.does(async request => { seen.push(request.auto.mode); s.state.auto = auto({ mode: 'off' }); seen.push(request.auto.mode); });
    s.say(2); await drew(s, [2]); assert.deepEqual(seen, ['draw', 'off']);
    const careful = stand({ mode: 'ask' }), later = [];
    careful.does(async request => { careful.state.auto = auto({ mode: 'draw' }); later.push(request.auto.mode); });
    careful.say(2); await drew(careful, [2]); assert.deepEqual(later, ['ask'], 'a prompt that was to be read first is not bought unseen');
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    assert.match(runtime, /get mode\(\)\{return request\.auto\.mode;\}/, 'the order is decided by the setting of this very moment');
});

test('A picture started by hand is not overtaken by one that waits', async () => {
    const s = stand(); let asked = 0; const chat = s.chat;
    const own = createAutoDraw({ settings: () => s.state.auto, getContext: () => s.now, isTyping: () => false, pause: 2, textOf: message => message.mes, isBusy: async () => { asked++; return asked === 2 || asked === 3; }, draw: async request => { s.drawn.push(request.index); } });
    const last = chat.pop(); own.started('normal', false); chat.push(last); own.replied(3, 'normal');
    for (let i = 0; i < 200 && !s.drawn.length; i++) await wait(3);
    assert.deepEqual(s.drawn, [3], 'it waits and is not lost'); assert.ok(asked >= 5);
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    assert.match(runtime, /const isBusy=chat=>[^\n]*manualRuns\.has\(chat\)/); assert.equal(runtime.match(/manualRuns\.delete\(originalChat\)|running\.delete\(request\.chat\)/g).length, 2, 'both ways by hand hold the chat to the end');
});

test('A second start by hand that is refused does not open the way for a waiting picture', () => {
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    const line = runtime.split('\n').find(row => row.startsWith('function countedRuns()'));
    assert.match(runtime, /const autoRuns=countedRuns\(\);/); assert.match(runtime, /const manualRuns=countedRuns\(\);/);
    const runs = Function(line + ';return countedRuns();')(), chat = [], other = [];
    runs.add(chat); runs.add(chat); runs.delete(chat); assert.equal(runs.has(chat), true, 'the first one still goes');
    assert.equal(runs.has(other), false); runs.delete(chat); assert.equal(runs.has(chat), false); runs.delete(chat); runs.add(chat); assert.equal(runs.has(chat), true);
});

test('Turning the reply over while its picture is prepared is not an error', () => {
    const auto = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8').split("else if(auto)void confirm()")[1].slice(0, 700);
    assert.match(auto, /swipedAway\(now\)\)giveUp\('Этот вариант ответа перелистнули\.',\{quiet:true\}\)/);
    assert.ok(auto.indexOf('Открыт другой чат') < auto.indexOf('swipedAway'), 'another chat is told about first');
});

test('What the director left on the character stays, only the choice of the player takes it off', () => {
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    assert.match(runtime, /const transformWornNow=\(name,wear\)=>\{const row=oneRequest&&reviewForName\(name\);return row\?filterWardrobeForCoverage\(wear,row\.manual\):transformWardrobe\(name,wear\);\};/);
    assert.equal(runtime.split('transformWardrobe:transformWornNow').length, 3, 'both ways of reading the answer');
});

test('Pictures that an earlier version kept on the device move to the common shelf once', () => {
    const kept = new Map(), storage = { getItem: key => kept.get(key) ?? null, removeItem: key => kept.delete(key) }, shelf = [];
    const made = { id: 1, count: 2, text: 'Rain.' }, address = { owner: 'character:mira.png', chatId: 'A', mark: 'm', index: 1, name: 'Mira', date: 'd1', made };
    const fill = () => kept.set('sp_imagen_late_pictures_v1', JSON.stringify([{ address, kind: 'snapshot', item: { src: '/a.png', config: null } }, { address: {}, item: {} }]));
    fill(); assert.equal(moveOldPictures(storage, shelf, 'User'), 1); assert.equal(kept.size, 0);
    const now = { chatId: 'A', characterId: 0, characters: [{ avatar: 'mira.png' }], chatMetadata: { integrity: 'm' }, chat: [{ mes: 'x' }, { mes: 'Rain.', send_date: 'd1', is_user: false }] };
    assert.ok(sameChat(shelf[0].chat, now)); assert.equal(findPost(now.chat, shelf[0].post), 1); assert.ok(sameChat({ ...shelf[0].chat, integrity: '' }, now));
    fill(); assert.equal(moveOldPictures(storage, shelf, 'User'), 0, 'not twice'); assert.equal(shelf.length, 1);
    kept.set('sp_imagen_late_pictures_v1', '{'); assert.equal(moveOldPictures(storage, shelf), 0); assert.equal(moveOldPictures(null, shelf), 0);
});

test('A run that is left in another chat gives that chat back, and counts right when it ends', () => {
    const source = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    const body = source.match(/function countedRuns\(\)\{.*\n/)[0] + source.match(/function followLock\([\s\S]*?\n\}/)[0];
    const locks = new WeakSet(), { countedRuns, followLock } = new Function('generationLocks', body + ';return {countedRuns,followLock};')(locks);
    const chat = [], goal = {}, listeners = new Set(), bus = { on: (_e, f) => listeners.add(f), removeListener: (_e, f) => listeners.delete(f) };
    let here = true; const slots = { whereIs: () => here ? 0 : -1, watchPost() {}, forgetPost() {} }, st = { chat, event_types: { CHAT_CHANGED: 'c' }, eventSource: bus };
    const go = to => { here = to; for (const f of [...listeners]) f(); };
    const runs = countedRuns(), begin = () => { runs.add(chat); locks.add(chat); return followLock(st, slots, goal, runs); };
    let release = begin(); go(false); assert.ok(!runs.has(chat) && !locks.has(chat), 'the other chat is free');
    runs.add(chat); release(); runs.delete(chat); assert.ok(runs.has(chat), 'the work of the other chat goes on'); runs.delete(chat); assert.ok(!runs.has(chat));
    release = begin(); go(false); go(true); assert.ok(runs.has(chat) && locks.has(chat)); release(); runs.delete(chat);
    assert.ok(!runs.has(chat) && !locks.has(chat)); assert.equal(listeners.size, 0);
});

test('«Показать» on the card really goes to the picture', () => {
    const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8'), way = runtime.split("{label:'Показать'")[1].slice(0, 600);
    assert.ok(way.includes('slotManager.revealPicture({index:at,kind,src:stored.src')); assert.ok(way.includes('findPost(now.chat,seat.post)'));
    const slots = readFileSync(new URL('../media-slots.js', import.meta.url), 'utf8').split('async function revealPicture(')[1].slice(0, 1200);
    assert.ok(slots.includes('scrollIntoView'));
});
