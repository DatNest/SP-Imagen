import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaces, placeText } from '../places.js';
import { lookBefore, lastMark, placeNote } from '../place-story.js';
import { placeLabel } from '../place-post.js';

const post = (mes, user = false) => ({ name: user ? 'You' : 'Mira', is_user: user, mes });
const NEW = 'Тепло.\n<!--[place: new | Кухня Норы | A small kitchen with blue tiles]-->';
function stand(chat, { places = [], vars = {}, options, draw = async () => 'data:image/jpeg;base64,AA' } = {}) {
    const state = { places, placeOptions: options, closet: { options: {} } }, context = { chatId: 'c', chat, chatMetadata: { variables: vars }, saveMetadata: async () => { made.saved++; } };
    const made = { state, context, saved: 0, painted: 0, toasts: [], drawn: [] };
    made.kit = createPlaces({ getState: () => state, saveState: () => {}, getContext: () => context, prompt: () => 'P', choosePrompt: () => 'CHOOSE', picturePrompt: () => '', storeImage: async () => 'user/images/x.jpg',
        drawPlace: async (...args) => { made.drawn.push(args); return await draw(...args); }, toast: message => made.toasts.push(message), changed: () => { made.painted++; } });
    return made;
}

test('A new place is offered under its post, also the very first one', () => {
    const made = stand([post('Привет.'), post('Идём.', true), post(NEW)]), [offer, ...rest] = made.kit.offers();
    assert.equal(rest.length, 0);
    assert.deepEqual([offer.index, offer.kind, offer.name, offer.look, offer.draws, offer.others, offer.home], [2, 'new', 'Кухня Норы', 'A small kitchen with blue tiles', true, false, '']);
    // The line is a part of the post: a swipe takes the offer back.
    made.context.chat[2].mes = 'Ветер.'; assert.deepEqual(made.kit.offers(), []);
});

test('«Сохранить» makes the card once, and the label goes over to it', () => {
    const made = stand([post(NEW)]), id = made.kit.offerActs.keep();
    assert.equal(made.kit.offerActs.keep(), '', 'a second press finds nothing new');
    assert.equal(made.state.places.length, 1); assert.deepEqual([made.state.places[0].name, made.state.places[0].about, made.state.places[0].id], ['Кухня Норы', 'A small kitchen with blue tiles', id]);
    assert.deepEqual(made.kit.offers().map(item => [item.kind, item.id, item.draws]), [['kept', id, true]]);
    assert.equal(made.kit.now().place.id, id, 'the heroes are in it');
    made.kit.offerActs.hide(id); assert.deepEqual(made.kit.offers(), []); assert.equal(made.state.places.length, 1);
});

test('A new room of a location is kept inside it', () => {
    const made = stand([post('<!--[place: new | Университет › Спортзал | A gym]-->')], { places: [{ id: 'u', name: 'Университет', about: 'Campus', at: 1 }] });
    assert.deepEqual([made.kit.offers()[0].home, made.kit.offers()[0].name, made.kit.offers()[0].others], ['Университет', 'Спортзал', true]);
    made.kit.offerActs.keep(); assert.equal(made.state.places.at(-1).parent, 'u'); assert.equal(made.kit.offers()[0].home, 'Университет');
});

test('«Не нужно» is remembered by the chat, and the place still looks the same in the pictures', async () => {
    const made = stand([post(NEW)]);
    await made.kit.offerActs.skip();
    assert.deepEqual(made.kit.offers(), []); assert.equal(made.saved, 1); assert.equal(made.state.places.length, 0);
    assert.match(made.kit.brief().text, /^P\nThe author of the posts.*\nName: Кухня Норы\nWhat it looks like: A small kitchen with blue tiles$/s);
    made.context.chat.push(post('<!--[place: new | Чердак | An attic]-->')); assert.equal(made.kit.offers()[0].name, 'Чердак', 'another place is another question');
});

test('Nothing is offered when it is switched off, when the place is free, without a chat and for a kept place', () => {
    const chat = [post(NEW)];
    for (const options of [{ offer: false }, { mark: false }, { tell: false }]) assert.deepEqual(stand(chat, { options }).kit.offers().filter(item => item.kind === 'new'), [], JSON.stringify(options));
    assert.deepEqual(stand(chat, { vars: { sp_imagen_place: 'none' } }).kit.offers(), []);
    assert.deepEqual(stand(chat, { places: [{ id: 'k', name: 'Кухня Норы', about: 'x', at: 1 }] }).kit.offers(), []);
    const out = stand(chat); out.context.chatId = undefined; assert.deepEqual(out.kit.offers(), []);
    assert.deepEqual(stand([post('<!--[place: elsewhere]-->')]).kit.offers(), []); assert.deepEqual(stand([]).kit.offers(), []);
});

test('The places are switched off as a whole: no model and no artist hears of them, and the cards wait', () => {
    const kept = { id: 'k', name: 'Таверна', about: 'A tavern', photo: 'user/images/t.jpg', at: 1 }, chat = [post('Они в таверне.\n<!--[place: Таверна]-->'), post('Идём.', true), post(NEW)];
    for (const vars of [{}, { sp_imagen_place: 'k' }]) {
        const made = stand(chat, { places: [kept], options: { on: false }, vars });
        assert.deepEqual([made.kit.offers(), made.kit.note({ chat }), made.kit.brief(), made.kit.brief({ until: 0 }), made.kit.sample('k'), made.kit.now().place, made.kit.line()], [[], '', null, null, null, null, 'Выключены']);
        assert.equal(made.kit.offerActs.keep(), ''); assert.equal(made.state.places.length, 1);
        assert.equal(made.kit.scenery.list().length, 1, 'as a background of an outfit it is the choice of the player');
        made.state.placeOptions = { ...made.state.placeOptions, on: true };
        // A place chosen by hand just now is stronger than the line.
        assert.deepEqual(made.kit.offers().map(item => item.name), vars.sp_imagen_place ? [] : ['Кухня Норы']); assert.match(made.kit.note({ chat }), /Current place/); assert.ok(made.kit.brief({ until: 0 }).text); assert.ok(made.kit.sample('k'));
    }
});

test('Switched off, the old lines stay in the chat and do not go to the model', () => {
    const line = 'Сели.\n<!--[place: Таверна]-->', both = 'Сели.\n<!--[place: Таверна]\n[wear: Mira | coat | on]-->', ask = () => [{ role: 'assistant', content: line }, { role: 'assistant', content: both }, { role: 'user', content: [{ type: 'text', text: line }, { type: 'image_url' }] }, { role: 'assistant', content: null }, null];
    for (const [options, vars] of [[{ on: false }, {}], [{ mark: false }, {}], [{ tell: false }, {}], [{}, { sp_imagen_place: 'none' }]]) {
        const { kit, context } = stand([post(line)], { options, vars }), got = kit.sent(ask());
        assert.doesNotMatch(JSON.stringify(got), /\[place/); assert.equal(got[0].content, 'Сели.'); assert.match(got[1].content, /\[wear: Mira/); assert.equal(got.length, 5);
        assert.equal(kit.sent('A: ' + line), 'A: Сели.'); assert.equal(context.chat[0].mes, line);
    }
    assert.deepEqual(stand([post(line)]).kit.sent(ask()), ask(), 'while they are on, the model sees its own lines');
});

test('The label alone is switched off: the place is still known', () => {
    const chat = [post(NEW)], made = stand(chat, { places: [{ id: 'k', name: 'Таверна', about: 'A tavern', at: 1 }], options: { offer: false } });
    assert.deepEqual(made.kit.offers(), []); assert.match(made.kit.note({ chat }), /Кухня Норы/); assert.match(made.kit.brief().text, /blue tiles/);
});

test('A picture that is being drawn when the places are switched off is kept', async () => {
    let done; const made = stand([post(NEW)], { draw: () => new Promise(ready => { done = ready; }) }), drawing = made.kit.offerActs.draw();
    await new Promise(next => setTimeout(next, 5)); made.state.placeOptions = { on: false }; assert.deepEqual(made.kit.offers(), []);
    done('data:image/jpeg;base64,AA'); await drawing; assert.equal(made.state.places.length, 1); assert.deepEqual(made.kit.offers(), []);
});

test('«Нарисовать» without a service keeps the place and says why there is no picture', async () => {
    const made = stand([post(NEW)], { draw: async () => { throw Error('Нет ключа'); } });
    await made.kit.offerActs.draw();
    const [card] = made.kit.offers(); assert.deepEqual([card.kind, card.failed, card.note, card.photo], ['kept', true, 'Нет ключа', '']);
    assert.equal(made.state.places.length, 1); assert.match(made.drawn[0][0], /A small kitchen with blue tiles/);
});

test('The label of a kept place goes when the story has gone on, one that has failed stays', async () => {
    const made = stand([post(NEW)], { draw: async () => { throw Error('Нет ключа'); } }), id = made.kit.offerActs.keep();
    made.context.chat.push(post('Сядем.', true)); assert.equal(made.kit.offers().length, 1, 'a post of the player is not the story yet');
    made.context.chat.push(post('Сели.')); assert.deepEqual(made.kit.offers(), []); assert.equal(made.state.places[0].id, id);
    made.context.chat.push(post('<!--[place: new | Чердак | An attic]-->')); await made.kit.offerActs.draw();
    made.context.chat.push(post('Дальше.')); assert.deepEqual(made.kit.offers().map(item => [item.name, item.failed]), [['Чердак', true]]);
});

test('The card is left by its label when its post has gone, and not before', () => {
    const made = stand([post('Раз.'), post(NEW)]), id = made.kit.offerActs.keep();
    made.context.chat.shift(); assert.equal(made.kit.offers()[0].index, 0, 'the post has another number now');
    made.context.chat.pop(); assert.deepEqual(made.kit.offers(), []); assert.equal(made.state.places[0].id, id);
});

test('A line that only names an unkept place again keeps its looks', () => {
    const chat = [post(NEW), post('<!--[place: new | Чердак | An attic]-->'), post('<!--[place: Кухня Норы]-->')];
    assert.equal(lookBefore(chat, lastMark(chat)), 'A small kitchen with blue tiles'); assert.equal(stand(chat).kit.offers()[0].look, 'A small kitchen with blue tiles');
    assert.equal(lookBefore(chat, { name: 'Подвал', look: '', index: 2 }), ''); assert.equal(lookBefore(chat, null), '');
    // Without any looks there is nothing to draw and nothing to tell the director.
    const bare = stand([post('<!--[place: new | Подвал]-->')]); assert.equal(bare.kit.offers()[0].draws, false); assert.equal(bare.kit.brief(), null);
});

test('The director may name the unkept place back, and no picture of another place goes with it', () => {
    const made = stand([post(NEW)], { places: [{ id: 't', name: 'Таверна', about: 'Low room', at: 1 }] }), brief = made.kit.brief();
    assert.equal(brief.id, ''); assert.equal(brief.name, 'Кухня Норы'); assert.match(brief.text, /CHOOSE\n- Кухня Норы\n- Таверна$/);
    assert.equal(made.kit.brief({ choose: false }).text.includes('CHOOSE'), false);
    assert.equal(placeText({ fresh: { name: 'Кухня', look: '' } }, 'P'), '');
});

test('The note asks for the first place too, in one form only', () => {
    const made = stand([post('Привет.')]), note = made.kit.note({ chat: made.context.chat });
    assert.match(note, /It is not noted yet where the characters are\./); assert.match(note, /<!--\[place: new \| NAME \| LOOK\]-->/); assert.doesNotMatch(note, /<!--\[place: NAME\]-->|in this list/);
    assert.equal(stand([post('Привет.')], { options: { offer: false } }).kit.note({ chat: [] }), '', 'nobody has asked for places at all');
    assert.match(placeNote({ here: { name: 'Кухня', look: 'Blue', sure: 'mark' }, log: true, first: true }), /in this place: Кухня\.\nWhat it looks like: Blue[\s\S]*Place log/);
});

test('The label says what will happen', () => {
    const acts = offer => placeLabel({ name: 'Кухня', ...offer }).acts.map(([act]) => act);
    assert.deepEqual(acts({ kind: 'new', draws: true, others: true }), ['draw', 'keep', 'same', 'skip']); assert.deepEqual(acts({ kind: 'new' }), ['keep', 'skip']);
    assert.deepEqual(acts({ kind: 'busy' }), ['stop', 'open']); assert.deepEqual(acts({ kind: 'same' }), ['open', 'apart', 'hide']); assert.deepEqual(acts({ kind: 'kept', photo: 'x', draws: true }), ['draw', 'open', 'hide']);
    assert.equal(placeLabel({ kind: 'kept', name: 'Кухня', failed: true, note: 'Нет ключа', draws: true }).text, 'Нет ключа');
});

test('a chat without the line is not read through: its posts may be huge', () => {
    let read = 0;
    const post = { name: 'Mira', is_user: false, mes: 'Они шли вдоль берега.', get is_system() { read++; return false; } };
    const state = { places: [{ id: '1', name: 'Таверна', words: ['таверна'], about: '', photo: '', at: 1 }], closet: { options: {} } };
    const kit = createPlaces({ getState: () => state, saveState() {}, getContext: () => ({ chatId: 'c', chat: [post], chatMetadata: { variables: {} } }) });
    assert.deepEqual(kit.offers(), []);
    assert.equal(read, 0);
});
