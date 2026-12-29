import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyClosetToWardrobe, closetNote, closetPeople, dressedPeople, ensureCloset, markWorn, normalizeOutfit, setWorn, visiblePieces, wornOutfit } from '../wardrobe-closet.js';
import { anchorNow, chatDates, cleanNote, cleanPieceText, extraMark, guessSlot, matchGarment, settleAnchors, stripWear, wearIn } from '../wardrobe-story.js';
import { closetLooks, planReferences, referenceInstruction } from '../image-references.js';
import { readReviewedWardrobe } from '../wardrobe-state.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const mira = { key: 'c1', name: 'Мира Лес', aliases: ['Mira'], active: true };
const office = normalizeOutfit({ id: 'office', owner: 'c1', name: 'Офис', photo: 'user/images/sp-imagen-wardrobe/wear_abc12345.jpeg', pieces: [
    { id: 'a', slot: 'outer', text: 'black tailored blazer', label: 'чёрный пиджак' },
    { id: 'b', slot: 'top', text: 'white cotton shirt', label: 'белая рубашка' },
    { id: 'c', slot: 'bottom', text: 'grey pencil skirt', label: 'серая юбка' }] });
const state = { closet: { outfits: [office] } };
const closet = ensureCloset(state);
let clock = 0;
const post = (mes, extra = {}) => ({ name: 'Мира', mes, send_date: '2026-01-01T00:00:' + String(clock++).padStart(4, '0'), ...extra });
const wear = (...rows) => rows.map(row => '<!--[wear: ' + row + ']-->').join('\n');
const put = (chat, extra = {}) => ({ c1: { id: 'office', off: [], at: anchorNow(chat), ...extra } });
const now = (chat, worn, story = {}) => wornOutfit(closet, worn, mira, { chat, follow: true, ...story });
const shown = value => visiblePieces(value).map(piece => piece.label + (piece.note ? ' (' + piece.note + ')' : ''));

test('"$$", "&nbsp;" and blanks that only look like spaces are spaces in the hidden line', () => {
    const chat = [post('Утро.')], worn = put(chat);
    for (const gap of ['$$', '&nbsp;', '&#160;', '\u00a0', '\u2800', '\u3164', '\u200b', ' $$ ']) {
        const mark = '<!--[wear:' + gap + 'Mira' + gap + '|' + gap + 'чёрный' + gap + 'пиджак' + gap + '|' + gap + 'off]-->';
        const message = post('Она сняла пиджак.\n' + mark);
        assert.deepEqual(wearIn(message).events.map(event => [event.name, event.kind, event.garment]), [['Mira', 'off', 'чёрный пиджак']], JSON.stringify(gap));
        assert.deepEqual(shown(now([...chat, message], worn)), ['белая рубашка', 'серая юбка'], 'the blazer is off: ' + JSON.stringify(gap));
        assert.equal(stripWear('Она сняла пиджак.\n' + mark), 'Она сняла пиджак.', 'the line is hidden: ' + JSON.stringify(gap));
    }
    // Only the hidden line is read so: the dollars of the story stay as they were.
    assert.equal(stripWear('Цена $$ 5. <!--[wear: Mira | пиджак | off]-->'), 'Цена $$ 5.');
    assert.equal(stripWear('Цена $$ 5.'), 'Цена $$ 5.');
});

test('The hidden line is removed in every form a model may write it', () => {
    const good = ['<!--[wear: Mira | shirt | torn]-->', '<!-- wear: Mira | shirt | torn -->', '<!--[WEAR : Mira | shirt | torn]', '<!--\n[wear: Mira | shirt | torn]\n[wear: Mira | skirt | wet]\n-->', '<!--[wear: Mira | shirt | torn'];
    for (const mark of good) {
        assert.equal(stripWear('Текст.\n' + mark), 'Текст.', mark);
        assert.equal(wearIn({ mes: 'Текст.\n' + mark }).events[0].note, 'torn', mark);
    }
    assert.equal(wearIn({ mes: good[3] }).events.length, 2);
    assert.equal(stripWear('Раз.\n<!--[wear: Mira | shirt | torn]\nДва. Три.'), 'Раз.\nДва. Три.', 'a cut comment does not swallow the next lines');
    for (const text of ['<!-- tel:log --> wear: a', 'He will wear: a | b | c', '<!-- note -->', '']) assert.equal(stripWear(text), text);
    assert.equal(stripWear(undefined), '');
    const one = '<!--[wear: Mira | shirt | torn]-->';
    assert.equal(stripWear('Раз.\n\n\n\nДва.\n' + one), 'Раз.\n\n\n\nДва.', 'blank lines of the author stay');
    assert.equal(stripWear('Раз.\n' + one + '\nДва.'), 'Раз.\nДва.');
    assert.equal(stripWear('Раз.\n' + one + 'Два.'), 'Раз.\nДва.');
    assert.equal(stripWear('Раз ' + one + ' два.'), 'Раз два.');
    const long = '<!--' + '[wear: '.repeat(20000);
    const start = Date.now(); stripWear(long); assert.ok(Date.now() - start < 1500, 'no runaway on a broken text');
});

test('Half-written and quoted forms change nothing', () => {
    for (const row of ['Mira | shirt', 'Mira', '| shirt | torn', 'NAME | GARMENT | CONDITION', 'Mira | new | ', 'Mira | shirt | ()'])
        assert.deepEqual(shown(now([post('x ' + wear(row))], put([]))), ['чёрный пиджак', 'белая рубашка', 'серая юбка'], row);
    assert.equal(wearIn({ mes: '<think>' + wear('Mira | shirt | torn') + '</think> Привет' }).events.length, 0, 'thinking aloud is not a change');
});

test('Conditions follow the story and go away with their message', () => {
    const chat = [post('Привет')], worn = put(chat);
    chat.push(post('Треск. ' + wear('Мира Лес | белая рубашка | порван рукав')), post('Жарко. ' + wear('Mira | чёрный пиджак | off')));
    assert.deepEqual(shown(now(chat, worn)), ['белая рубашка (порван рукав)', 'серая юбка']);
    assert.deepEqual(shown(now(chat, worn, { until: 1 })), ['чёрный пиджак', 'белая рубашка (порван рукав)', 'серая юбка'], 'a picture of an older post');
    assert.deepEqual(shown(now(chat, worn, { follow: false })), ['чёрный пиджак', 'белая рубашка', 'серая юбка']);
    chat[1].is_system = true;
    assert.equal(shown(now(chat, worn))[0], 'белая рубашка (порван рукав)', 'a hidden message still counts');
    chat.push(post(wear('Mira | white shirt | ok', 'Mira | чёрный пиджак | on')));
    assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка', 'серая юбка']);
    chat.length = 1;
    assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка', 'серая юбка']);
});

test('A swipe takes its change back, also while the next one is being written', () => {
    const chat = [post('Привет')], worn = put(chat);
    const reply = post('А ' + wear('Mira | белая рубашка | мокрая'));
    Object.assign(reply, { swipes: [reply.mes, 'Б'], swipe_id: 0 });
    chat.push(reply);
    assert.match(shown(now(chat, worn))[1], /мокрая/);
    reply.swipe_id = 2;
    assert.doesNotMatch(shown(now(chat, worn))[1], /мокрая/);
    Object.assign(reply, { mes: 'Б', swipe_id: 1 });
    assert.doesNotMatch(shown(now(chat, worn))[1], /мокрая/);
});

test('Only changes after dressing count, a new swipe of the same reply does', () => {
    const chat = [post('Привет'), post('Старое ' + wear('Mira | белая рубашка | порвана'))], worn = put(chat);
    assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка', 'серая юбка']);
    Object.assign(chat[1], { mes: 'Другое ' + wear('Mira | белая рубашка | в вине'), send_date: 'later' });
    assert.equal(shown(now(chat, worn))[1], 'белая рубашка (в вине)');
});

test('The place in the chat survives deleted messages', () => {
    const chat = [post('0'), post('1'), post('2'), post('3')], worn = put(chat);
    chat.push(post(wear('Mira | серая юбка | мокрая')));
    chat.splice(1, 1); // an old message in the middle
    assert.equal(shown(now(chat, worn))[2], 'серая юбка (мокрая)');
    assert.equal(settleAnchors(worn, chat), true);
    assert.equal(worn.c1.at.i, 2);
    assert.equal(settleAnchors(worn, chat), false);
    assert.equal(shown(now(chat, worn))[2], 'серая юбка (мокрая)');
    chat.length = 1; // the end is cut together with the place itself
    assert.equal(settleAnchors(worn, chat), true);
    chat.push(post(wear('Mira | серая юбка | порвана')));
    assert.equal(shown(now(chat, worn))[2], 'серая юбка (порвана)');
    assert.equal(settleAnchors(undefined, chat), false);
    assert.equal(settleAnchors({ a: null, b: 'x', c: { id: 'q' } }, []), false);
});

test('An answered line stays answered when the same message grows', () => {
    const chat = [post('0')], before = put(chat);
    chat.push(post('Она вышла. ' + wear('Mira | new | красное платье')));
    const dressed = put(chat), kept = { c1: { ...before.c1, kept: anchorNow(chat) } };
    // "Continue": the text grows and the date is new.
    Object.assign(chat[1], { mes: chat[1].mes + ' Дождь. ' + wear('Mira | белая рубашка | мокрая'), send_date: 'continued' });
    for (const worn of [dressed, kept]) {
        settleAnchors(worn, chat);
        assert.equal(now(chat, worn).change, null);
        assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка (мокрая)', 'серая юбка']);
    }
    // A line corrected by hand is a new line, its neighbour is not.
    chat[1].mes = chat[1].mes.replace('мокрая', 'порвана');
    assert.deepEqual(shown(now(chat, dressed)), ['чёрный пиджак', 'белая рубашка (порвана)', 'серая юбка']);
});

test('The place is not lost after a swipe or when its own message is deleted', () => {
    const chat = [post('0'), post('1'), post('2')], worn = put(chat);
    Object.assign(chat[2], { mes: 'другой свайп ' + wear('Mira | белая рубашка | порвана'), send_date: 'swiped' });
    settleAnchors(worn, chat);
    chat.push(post('3'));
    let before = chatDates(chat); chat.shift(); settleAnchors(worn, chat, before);
    assert.equal(shown(now(chat, worn))[1], 'белая рубашка (порвана)');

    const long = [post('0'), post('1'), post('2')], own = put(long);
    long.push(post(wear('Mira | белая рубашка | порвана')), post('4'), post('5'));
    for (const index of [2, 1, 0]) { before = chatDates(long); long.splice(index, 1); settleAnchors(own, long, before); assert.equal(shown(now(long, own))[1], 'белая рубашка (порвана)', 'deleted ' + index); }
    const cut = [post('0'), post('1 ' + wear('Mira | серая юбка | мокрая')), post('2'), post('3')], other = put(cut);
    before = chatDates(cut); cut.length = 2; settleAnchors(other, cut, before);
    assert.equal(shown(now(cut, other))[2], 'серая юбка', 'what was before the outfit stays before it');
    before = chatDates(cut); cut.length = 0; settleAnchors(other, cut, before);
    cut.push(post(wear('Mira | серая юбка | порвана')));
    assert.equal(shown(now(cut, other))[2], 'серая юбка (порвана)');
});

test('Common adjectives do not make one garment another', () => {
    const list = (...labels) => normalizeOutfit({ id: 'x', pieces: labels.map((label, i) => ({ id: 'p' + i, slot: 'acc', text: label, label })) }).pieces;
    const found = (name, ...labels) => matchGarment(name, list(...labels))?.label ?? null;
    for (const [name, own] of [['чёрная кожаная куртка', 'чёрные кожаные ботинки'], ['black leather jacket', 'black leather boots'], ['leather belt', 'black trousers with leather belt'], ['coat over white shirt', 'white shirt'], ['thin gold chain', 'thin gold ring']])
        assert.equal(found(name, own), null, name);
    for (const [name, own] of [['чёрную куртку', 'чёрная кожаная куртка'], ['skirt', 'grey pencil skirt'], ['white shirt', 'white dress shirt'], ['брюки', 'чёрные брюки с ремнём'], ['сарафан', 'льняной сарафан'], ['тонкое кольцо', 'тонкое золотое кольцо'], ['белую рубашку', 'белая рубашка'], ['red dress', 'long red silk dress']])
        assert.equal(found(name, own), own, name);
    const evening = ensureCloset({ closet: { outfits: [{ id: 'e', pieces: [{ id: '1', slot: 'shoes', text: 'black leather boots' }, { id: '2', slot: 'full', text: 'long red silk dress' }] }] } });
    const read = wornOutfit(evening, { c1: { id: 'e', off: [] } }, mira, { chat: [post(wear('Mira | new | black leather jacket, long red silk skirt'))], follow: true });
    assert.equal(read.change?.pieces.length, 2);
});

test('Brackets, long phrases and plain words of a model are understood', () => {
    const mes = 'Да. <!--[wear: Mira | new | shirt [white], skirt]-->';
    assert.equal(stripWear(mes), 'Да.');
    assert.equal(wearIn({ mes }).events[0].garments.length, 2);
    assert.equal(wearIn({ mes: '<!--[wear: Mira | shirt | torn][wear: Mira | skirt | wet]-->' }).events.length, 2);
    assert.equal(stripWear('А <!--[wear: Mira | shirt | torn\nБ. <!-- x -->'), 'А\nБ. <!-- x -->');
    for (const word of ['off', 'сняла', 'снята полностью', 'taken off, on the floor', 'сняли']) assert.equal(wearIn({ mes: wear('Mira | shirt | ' + word) }).events[0].kind, 'off', word);
    for (const word of ['off-shoulder', 'снята с одного плеча', 'off one shoulder']) assert.equal(wearIn({ mes: wear('Mira | shirt | ' + word) }).events[0].kind, 'note', word);
    const chat = [post('0')], worn = put(chat);
    chat.push(post(wear('Mira | пиджак | off', 'Mira | всё | мокрое')));
    assert.deepEqual(shown(now(chat, worn)), ['белая рубашка (мокрое)', 'серая юбка (мокрое)']);
    chat.push(post(wear('Mira | everything | off')));
    assert.deepEqual(shown(now(chat, worn)), []);
    chat.push(post(wear('Mira | everything | on')));
    assert.equal(shown(now(chat, worn)).length, 3);
    const long = cleanPieceText('coat '.repeat(31) + '(soft wool, warm)');
    assert.equal(long.split('(').length, long.split(')').length);
});

test('Names with signs, namesakes and people who have left', () => {
    const odd = { ...mira, name: 'Mira [AU] | modern', aliases: [] };
    const note = closetNote(dressedPeople({ closet, worn: { c1: { id: 'office', off: [] } }, people: [odd] }), { log: true });
    const listed = note.split('\n')[1].split(' is wearing')[0];
    assert.doesNotMatch(listed, /[|[\]]/);
    assert.equal(wornOutfit(closet, { c1: { id: 'office', off: [] } }, odd, { chat: [post(wear(listed + ' | белая рубашка | порвана'))], follow: true }).notes.get('b'), 'порвана');

    const library = { characters: { one: { name: 'Mira' }, two: { name: 'Mira' }, three: { name: 'Mira Volk', aliases: ['Mira'] } }, personas: { old: { name: 'Alice' }, me: { name: 'Beth' } } };
    const people = closetPeople({ library, present: [{ name: 'Mira' }, { name: 'Beth', role: 'persona' }] });
    assert.deepEqual(people.filter(person => person.active).map(person => person.key).sort(), ['me', 'one', 'two']);
    const names = (worn, extra = {}, favourites = {}) => dressedPeople({ closet: ensureCloset({ closet: { outfits: [{ ...office, owner: '' }], favourites } }), worn, people, ...extra }).map(row => row.person.key);
    assert.deepEqual(names({ two: { id: 'office', off: [] } }), ['two']);
    assert.deepEqual(names({ 'name:mira': { id: 'office', off: [] } }).length, 1, 'one scene name, one line');
    assert.deepEqual(names({}, {}, { two: 'office' }), ['two'], 'a favourite of a namesake works');
    const alice = { old: { id: 'office', off: [] } };
    assert.deepEqual(names(alice), [], 'the persona is switched off');
    assert.deepEqual(names(alice, { scene: 'Alice вошла' }), ['old']);
    assert.deepEqual(names(alice, { everyone: true }), ['old']);
});

test('A favourite after a deleted outfit does not inherit older changes', () => {
    const chat = [post(wear('Mira | белая рубашка | порвана')), post('1')];
    const shelf = ensureCloset({ closet: { outfits: [office], favourites: { c1: 'office' } } });
    const read = wornOutfit(shelf, { c1: { id: 'gone', off: [], at: anchorNow(chat) } }, mira, { chat, follow: true });
    assert.equal(read.auto, true); assert.equal(read.notes.size, 0);
});

test('A garment touched by hand beats the past and yields to the future', () => {
    const chat = [post('0')];
    let worn = put(chat);
    chat.push(post(wear('Mira | белая рубашка | порвана', 'Mira | чёрный пиджак | off')));
    const touch = (id, change) => { worn = setWorn(worn, mira, markWorn(now(chat, worn), id, change, anchorNow(chat))); };
    touch('b', { note: '' }); touch('a', { off: false });
    assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка', 'серая юбка']);
    touch('c', { note: 'в краске' });
    chat.push(post(wear('Mira | белая рубашка | мокрая')));
    assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка (мокрая)', 'серая юбка (в краске)']);
    // Data of the first version had only the "off" list.
    assert.deepEqual(shown(now(chat, { c1: { id: 'office', off: ['a'] } }))[0], 'белая рубашка (мокрая)');
});

test('Changing clothes replaces the outfit until the user decides', () => {
    const chat = [post('0')];
    let worn = put(chat);
    chat.push(post(wear('Mira | new | синяя шёлковая пижама, белые тапочки')), post(wear('Mira | пижама | залита кофе')));
    const changed = now(chat, worn);
    assert.equal(changed.change.index, 1);
    assert.deepEqual(shown(changed), ['синяя шёлковая пижама (залита кофе)', 'белые тапочки']);
    assert.equal(changed.change.pieces[1].slot, 'shoes');

    const dressed = dressedPeople({ closet, worn, people: [mira], story: { chat, follow: true } });
    const wardrobe = new Map([['Мира Лес', 'black blazer']]);
    applyClosetToWardrobe(wardrobe, dressed);
    assert.equal(wardrobe.get('Мира Лес'), 'синяя шёлковая пижама (залита кофе), белые тапочки');
    assert.deepEqual(closetLooks({ dressed, records: wardrobe }), [], 'the photo of the old outfit is not sent');

    const kept = { c1: { ...worn.c1, kept: anchorNow(chat) } };
    assert.equal(now(chat, kept).change, null);
    assert.equal(shown(now(chat, kept)).length, 3);
    chat.push(post(wear('Mira | new | красное платье')));
    assert.equal(now(chat, kept).change.text, 'красное платье', 'the next change is a new question');
    worn = put(chat);
    assert.equal(now(chat, worn).change, null, 'dressing answers the question');
});

test('The same clothes again are the outfit, undressing takes everything off', () => {
    const chat = [post('0')], worn = put(chat);
    chat.push(post(wear('Mira | new | полотенце')), post(wear('Mira | new | белую рубашку, серую юбку')));
    assert.equal(now(chat, worn).change, null);
    assert.deepEqual(shown(now(chat, worn)), ['белая рубашка', 'серая юбка']);
    chat.push(post(wear('Mira | new | nothing')));
    assert.deepEqual(shown(now(chat, worn)), []);
    const people = { closet, worn, people: [mira], story: { chat, follow: true } };
    // Everything off: the person is undressed in the picture, the chat does not dress them again (decision of 30.12.2026).
    assert.deepEqual(dressedPeople(people).map(row => [row.pieces.length, row.naked]), [[0, true]]);
    assert.match(closetNote(dressedPeople({ ...people, bare: true }), { log: true }), /Мира Лес has taken everything off; not worn now: чёрный пиджак, белая рубашка, серая юбка/);
    chat.push(post(wear('Mira | белая рубашка | on')));
    assert.deepEqual(shown(now(chat, worn)), ['белая рубашка']);
});

test('Clothes that are not in the outfit are added and can be removed', () => {
    const chat = [post('0')];
    let worn = put(chat);
    chat.push(post(wear('Mira | бежевое пальто | on')), post(wear('Mira | бежевое пальто | мокрое')));
    const [extra] = now(chat, worn).extras;
    assert.deepEqual([extra.label, extra.note, extra.slot], ['бежевое пальто', 'мокрое', 'outer']);
    const removed = setWorn(worn, mira, markWorn(now(chat, worn), extraMark(extra), { off: true, note: '' }, anchorNow(chat)));
    assert.deepEqual(now(chat, removed).extras, []);
    chat.push(post(wear('Mira | пальто | off')));
    assert.deepEqual(now(chat, worn).extras, []);
});

test('Garments are recognised in another case, but never guessed', () => {
    const find = name => matchGarment(name, office.pieces)?.id;
    assert.equal(find('белую рубашку'), 'b');
    assert.equal(find('рубашка'), 'b');
    assert.equal(find('White Cotton Shirt'), 'b');
    assert.equal(find('серой юбкой'), 'c');
    assert.equal(find('шляпа'), undefined);
    assert.equal(matchGarment('платок', [{ id: '1', label: 'красное платье', text: 'red dress' }]), null);
    const two = [{ id: '1', label: 'белая рубашка', text: 'white shirt' }, { id: '2', label: 'чёрная рубашка', text: 'black shirt' }];
    assert.equal(matchGarment('рубашка', two), null);
    assert.equal(matchGarment('', two), null);
    assert.deepEqual(['чёрные ботинки', 'red dress', 'jeans', 'cotton panties', 'ожерелье', 'синяя пижама', 'silk pajamas', 'pyjamas'].map(guessSlot), ['shoes', 'full', 'bottom', 'under', 'acc', 'full', 'full', 'full']);
});

test('Other people and strangers do not change the outfit', () => {
    const chat = [post('0')], worn = put(chat);
    chat.push(post(wear('Рита | белая рубашка | порвана')));
    assert.deepEqual(shown(now(chat, worn)), ['чёрный пиджак', 'белая рубашка', 'серая юбка']);
});

test('A condition stays inside one garment of the prompt', () => {
    assert.equal(cleanNote(' (torn, | wet) <b>: \n'), 'torn, wet b');
    const chat = [post('0')], worn = put(chat);
    chat.push(post(wear('Mira | белая рубашка | torn sleeve, wet')));
    const dressed = dressedPeople({ closet, worn, people: [mira], story: { chat, follow: true } }), wardrobe = new Map();
    applyClosetToWardrobe(wardrobe, dressed);
    const text = 'black tailored blazer, white cotton shirt (torn sleeve, wet), grey pencil skirt';
    assert.equal(wardrobe.get('Мира Лес'), text);
    assert.equal(readReviewedWardrobe('Мира Лес_outfit: ' + text).get('Мира Лес'), text);

    const looks = closetLooks({ dressed, records: wardrobe });
    assert.deepEqual(looks[0].notes, { b: 'torn sleeve, wet' });
    const plan = planReferences({ looks, outfits: [office], people: [], pictured: ['Mira'], options: { sendPhotos: true }, limit: 5 });
    assert.match(referenceInstruction(plan), /Changed since the photo, draw it so: white cotton shirt: torn sleeve, wet\./);
    const edited = closetLooks({ dressed, records: [['Мира Лес', 'white cotton shirt']] });
    assert.equal(edited[0].notes, undefined, 'the user removed the condition in the review');
});

test('The model is asked only when it should be', () => {
    const dressed = dressedPeople({ closet, worn: put([]), people: [mira] });
    assert.match(closetNote(dressed, { log: true }), /<!--\[wear: NAME \| GARMENT \| CONDITION\]-->/);
    assert.doesNotMatch(closetNote(dressed), /wear:/);
    assert.equal(closetNote([], { log: true }), '');
    assert.equal(ensureCloset({ closet: { options: { track: 'weird' } } }).options.track, 'marker');
    const records = new Map([['Мира Лес', 'white shirt (torn)']]);
    assert.equal(applyClosetToWardrobe(records, dressed, { keepRecords: true })[0].record, 'white shirt (torn)');
});

test('The story is connected to the chat, the pictures and the window', () => {
    const index = read('index.js'), runtime = read('runtime.js'), view = read('wardrobe-window.js');
    assert.match(index, /\['quiet','impersonate'\]\.includes\(type\)/);
    assert.match(index, /addHook\(stripWear/);
    for (const name of ['MESSAGE_SWIPED', 'MESSAGE_EDITED', 'MESSAGE_RECEIVED', 'GENERATION_STOPPED']) assert.match(index, new RegExp("'" + name + "'"));
    assert.match(runtime, /const raw = stripScene\(stripWear\(m\.mes\)\);/);
    assert.match(runtime, /until:last/);
    assert.match(runtime, /CLOTHING CONDITION RECORDS/);
    assert.doesNotMatch(view, /wornOutfit\(closet\(\), wornState\(\), \w+\)/, 'every place of the window knows the story');
});

test('nails and fingernails are the same polish for the story, toenails are not', () => {
    for (const worn of ['black nails', 'black fingernails', 'black finger nails']) {
        const piece = { id: 'n', slot: 'nails', text: worn, label: 'чёрный лак' }, toes = { id: 't', slot: 'nails', text: 'white toenails', label: 'белый педикюр' };
        for (const said of ['black nails', 'black fingernails', 'black finger nails', 'nails', 'fingernails']) assert.equal(matchGarment(said, [piece, toes])?.id, 'n', worn + ' / ' + said);
        assert.equal(matchGarment('white toenails', [piece, toes])?.id, 't'); assert.equal(matchGarment('red gloves', [piece, toes]), null);
    }
});
