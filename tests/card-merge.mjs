import test from 'node:test';
import assert from 'node:assert/strict';
import { BARE, cardPieces, comparePieces, newAliases, placeOf, supplementCard } from '../card-merge.js';
import { addAppearance, isKnown, knownLines, sameTag } from '../appearance-photo.js';
import { tagSimilarity, findTagConflicts } from '../appearance-overlap.js';
import { visibleAppearanceRanges } from '../appearance-visibility.js';
import { validateEntryData } from '../library-entry-transfer.js';
import { putPeople } from '../move-people.js';
import { personEntry, promptPeople, promptWithoutPeople } from '../prompt-import.js';
import { createLibraryStore } from '../library-persistence.js';

const card = (extra = {}) => ({ name: 'Nora', aliases: ['Norie'], base: 'black hair, green eyes, tall', appearanceFormat: 'tags', ...extra });
const texts = items => items.map(item => item.tag);

test('black_hair is the same tag as black hair, in any spelling', () => {
    for (const other of ['black_hair', 'Black  Hair', '{black hair}', '[[black_hair]]', '(black hair:1.2)', '1.3::black_hair::', 'black-hair'])
        assert.equal(sameTag(other), 'black hair', other);
    assert.notEqual(sameTag('black hair'), sameTag('dark hair'));
    assert.notEqual(sameTag('age: 25'), sameTag('age: 40')); assert.notEqual(sameTag('height: 180'), sameTag('height: 165'));
    assert.equal(tagSimilarity('black_hair', 'black hair'), 'exact');
    assert.ok(isKnown(knownLines({ base: 'black_hair, green_eyes' }), { tag: 'black hair', text: 'black hair' }));
    const base = 'black_hair, green eyes, black hair', at = text => ({ start: base.indexOf(text), end: base.indexOf(text) + text.length, text });
    assert.deepEqual(visibleAppearanceRanges([], 'face', { face: [at('black_hair'), at('green eyes'), at('black hair')] }).map(row => row.text), ['black_hair', 'green eyes']);
});

test('The warning about a repeat still comes when only the spelling differs', () => {
    const target = { mode: 'base', preset: 'face' };
    assert.equal(findTagConflicts('black_hair', target, [{ ...target, text: 'black hair' }]).length, 1);
    assert.equal(findTagConflicts('black hair', target, [{ ...target, text: 'black hair' }]).length, 0);
});

test('A description falls into pieces under the right headings', () => {
    const items = cardPieces({ appearanceFormat: 'tags', base: '1girl, solo, long_black_hair, green eyes, pale skin, tall, scar on cheek, tattoo on back, fox tail, long black hair' });
    assert.deepEqual(texts(items).sort(), ['fox tail', 'green eyes', 'long_black_hair', 'pale skin', 'scar on cheek', 'tall', 'tattoo on back'].sort());
    const of = tag => items.find(item => item.tag === tag);
    assert.equal(of('long_black_hair').section, 'Волосы'); assert.equal(of('green eyes').section, 'Лицо'); assert.equal(of('tall').section, 'Фигура');
    assert.deepEqual(of('tattoo on back').skin, ['upper_back']); assert.equal(of('scar on cheek').skin, null);
    assert.equal(placeOf('small tattoo').skin, null, 'nobody knows where it is, so it stays seen');
    assert.equal(placeOf('chest hair').section, 'Фигура');
    assert.equal(placeOf('длинные волосы').section, 'Волосы');
});

test('Sentences stay whole, a bare list in one sentence is taken apart', () => {
    assert.deepEqual(texts(cardPieces({ appearanceFormat: 'prose', base: 'She is tall, calm. Her hair is black. A scar crosses her cheek.' })).sort(), ['A scar crosses her cheek.', 'Her hair is black.', 'She is tall, calm.']);
    assert.equal(cardPieces({ appearanceFormat: 'prose', base: 'She has long black hair, green eyes, pale skin, and a small scar.' }).length, 4);
    for (const whole of ['She has long, wavy, dark brown hair, and pale skin.', 'Her eyes are green, but in the dusk, when tired, they look grey.']) assert.deepEqual(texts(cardPieces({ appearanceFormat: 'prose', base: whole })), [whole]);
    for (const empty of [null, undefined, {}, { base: '' }, { base: ' , ;' }, { appearanceFormat: 'prose' }]) assert.deepEqual(cardPieces(empty), []);
});

test('Repeats are marked, similar ones are shown but not chosen, new ones are chosen', () => {
    const items = comparePieces(cardPieces({ appearanceFormat: 'tags', base: 'black_hair, long black hair, Green Eyes, freckles' }), card());
    const of = tag => items.find(item => item.tag === tag);
    assert.equal(of('black_hair').known, true); assert.equal(of('Green Eyes').known, true);
    assert.equal(of('long black hair').known, false); assert.equal(of('long black hair').near, 'black hair'); assert.equal(of('long black hair').on, false);
    assert.equal(of('freckles').on, true);
    assert.ok(comparePieces(cardPieces({ appearanceFormat: 'tags', base: 'black hair, freckles' }), { base: '' }).every(item => item.on));
});

test('A card is supplemented: old text, versions and photo stay, repeats do not come twice', () => {
    const record = card({ libraryPhoto: 'user/images/sp-imagen-people/face_abcdef1.png', versions: { version_a: { label: 'Winter', appearance: { base: 'white hair' } } } }), before = structuredClone(record);
    const items = comparePieces(cardPieces({ appearanceFormat: 'tags', base: 'black_hair, freckles, tattoo on back' }), record);
    const next = supplementCard(record, { items, aliases: ['Norie', 'Eleonora', 'eleonora'], photo: 'user/images/sp-imagen-people/face_zzzzzz1.png' });
    assert.deepEqual(record, before, 'the source is not touched');
    assert.equal(next.base, 'black hair, green eyes, tall, freckles');
    assert.deepEqual(next.appearanceSkin.tags.map(tag => tag.text), ['tattoo on back']);
    assert.deepEqual(next.aliases, ['Norie', 'Eleonora']); assert.equal(next.libraryPhoto, before.libraryPhoto); assert.deepEqual(next.versions, before.versions);
    validateEntryData(next);
    const again = supplementCard(next, { items, aliases: ['Eleonora'] });
    assert.equal(again.base, next.base); assert.deepEqual(again.aliases, next.aliases); assert.equal(again.appearanceSkin.tags.length, 1);

    const version = supplementCard(record, { version: 'version_a', items, photo: 'user/images/sp-imagen-people/face_zzzzzz1.png' });
    assert.equal(version.base, before.base); assert.match(version.versions.version_a.appearance.base, /^white hair, .*freckles/);
    assert.equal(version.versions.version_a.appearance.libraryPhoto, 'user/images/sp-imagen-people/face_zzzzzz1.png');
    validateEntryData(version);
});

test('A card with angles set by hand shows the new lines in the right shots', () => {
    const base = 'black hair, tall', record = card({ base, appearanceSelections: { face: [{ start: 0, end: 10, text: 'black hair' }] } });
    const next = supplementCard(record, { items: cardPieces({ appearanceFormat: 'tags', base: 'freckles, slim' }) });
    const inFace = visibleAppearanceRanges(next.appearanceRanges || [], 'face', next.appearanceSelections, true).map(row => row.text);
    assert.ok(inFace.includes('freckles') && inFace.includes('black hair') && !inFace.includes('slim'));
    assert.ok(visibleAppearanceRanges([], 'full_front', next.appearanceSelections, true).some(row => row.text === 'slim'));
});

test('Sentences are added to a text card without broken punctuation, and stay chosen whole', () => {
    const record = { name: 'Bo', base: 'He is tall. His eyes are grey.', appearanceFormat: 'prose' };
    const next = supplementCard(record, { items: cardPieces({ appearanceFormat: 'prose', base: 'His hair is short, dark. He limps.' }) });
    assert.match(next.base, /^He is tall\. His eyes are grey\. /); assert.ok(!next.base.includes('.,'));
    assert.ok(next.base.includes('His hair is short, dark.')); validateEntryData(next);
    const repeat = comparePieces(cardPieces({ appearanceFormat: 'prose', base: 'His hair is short, dark. He limps.' }), next);
    assert.ok(repeat.every(item => item.known), JSON.stringify(repeat.map(item => [item.tag, item.known])));
});

test('Details for the bare body go to their own fields and never to a young card', () => {
    const { entry } = personEntry({ name: 'Nora', subject: 'girl', description: 'adult woman, black hair, pink nipples' });
    assert.ok(entry.nsfwChest);
    const items = comparePieces(cardPieces(entry), card()), bare = items.filter(item => item.area);
    assert.equal(bare.length, 1);
    const next = supplementCard(card(), { items });
    assert.ok(!next.base.includes('nipples')); assert.equal(next.nsfwChest, 'pink nipples');
    assert.equal(supplementCard(next, { items }).nsfwChest, 'pink nipples');
    const young = card({ base: '15 years old, black hair' });
    assert.ok(comparePieces(cardPieces(entry), young).every(item => !item.area));
    assert.equal(supplementCard(young, { items: bare }).nsfwChest, undefined);
});

test('Other names: only free ones, and nobody else loses theirs', () => {
    assert.deepEqual(newAliases(['Nora', 'Нора', 'Norie', 'El', 'el', '', null, '!!'], card()), ['El']);
    assert.deepEqual(newAliases(['El', 'Bob'], card(), new Set(['bob'])), ['El']);
    assert.deepEqual(newAliases(undefined, undefined), []);
});

test('The move supplements a card and brings the keywords, also with a new version', () => {
    const data = { personas: {}, characters: { a: card(), b: { name: 'Bob', aliases: [], base: 'red hair' } } };
    const person = (name, aliases) => ({ key: name.toLowerCase(), name, aliases, role: 'character', sources: ['SillyWardrobe'], looks: [] });
    let n = 0;
    const items = comparePieces(cardPieces({ appearanceFormat: 'tags', base: 'black_hair, freckles' }), data.characters.a).filter(item => item.on);
    const done = putPeople(data, [
        { person: person('Nora', ['El', 'Bob']), way: 'more', add: { version: 'main', items, aliases: ['El', 'Bob'], looks: ['l1', 'l2'] }, photo: '' },
        { person: person('Bob', ['Bobby', 'El']), look: { id: 'l3', label: '', text: 'blue eyes, short, thin' }, way: 'card' },
    ], prefix => prefix + '_' + ++n);
    assert.equal(data.characters.a.base, 'black hair, green eyes, tall, freckles');
    assert.deepEqual(data.characters.a.aliases, ['Norie', 'El'], 'Bob is somebody else');
    assert.deepEqual(data.characters.b.aliases, ['Bobby'], 'El is taken a moment ago');
    assert.equal(Object.keys(data.characters.b.versions).length, 1); assert.equal(data.characters.b.base, 'red hair');
    assert.equal(done.more, 1); assert.equal(done.names, 2); assert.ok(['l1', 'l2', 'l3', 'who:nora'].every(id => done.ids.includes(id)));
});

test('People of a prompt give pieces for a card that is already there', () => {
    const [person] = promptPeople('Draw a comic.\n\n[Nora (Norochka)] 1girl, black_hair, green eyes, freckles, tall, slim\n\nKeep it bright.');
    const items = comparePieces(cardPieces(personEntry(person).entry), card());
    assert.deepEqual(texts(items.filter(item => item.on)).sort(), ['freckles', 'slim']);
    assert.deepEqual(person.aliases, ['Norochka']);
});

test('The photo list keeps working as before', () => {
    const next = addAppearance({ base: 'red hair' }, [{ id: 'p1', tag: 'grey eyes', text: 'calm grey eyes', section: 'Лицо', views: ['face'], skin: null }]);
    assert.equal(next.base, 'red hair, grey eyes');
});

test('Automatic saves of one sitting take one place in the history', async () => {
    const files = new Map(), raw = n => JSON.stringify({ version: 1, personas: {}, characters: { a: { name: 'A', base: String(n) } } });
    const store = createLibraryStore({ transport: { read: async name => files.get(name) ?? null, write: async (name, text) => { files.set(name, text); } }, legacy: () => ({ current: raw(0) }), locks: null });
    await store.refresh();
    await store.commit(raw(1), raw(0));
    for (let n = 2; n < 12; n++) await store.commit(raw(n), raw(n - 1), { amend: true });
    assert.equal(store.raw, raw(11)); assert.deepEqual(store.history, [raw(0)], 'what was before the sitting is still there');
    await store.commit(raw(12), raw(11)); assert.deepEqual(store.history, [raw(11), raw(0)]);
});

test('Intimate details stay out when only the other side says that the person is young', () => {
    const items = [{ id: 'a', section: 'x', tag: '15 years old', text: '15 years old', area: '', views: [], skin: null }, { id: 'b', section: BARE, tag: 'pink nipples', text: 'pink nipples', area: 'nsfwChest', views: [], skin: null }];
    const adult = { name: 'Nora', aliases: [], base: 'green eyes', appearanceFormat: 'tags' };
    assert.deepEqual(comparePieces(items, adult).map(item => item.id), ['a']);
    assert.equal(supplementCard(adult, { items }).nsfwChest, undefined);
    assert.equal(comparePieces([{ ...items[0], tag: '25 years old' }, items[1]], adult).length, 2);
    // The main description says it, another version is supplemented.
    const winter = { ...adult, base: '15 years old', versions: { version_a: { label: 'Winter', appearance: { base: 'white hair', appearanceFormat: 'tags' } } } };
    assert.deepEqual(comparePieces([items[1]], { base: 'white hair' }, winter.base), []);
    assert.equal(supplementCard(winter, { version: 'version_a', items: [items[1]] }).versions.version_a.appearance.nsfwChest, undefined);
});

test('A rule below the looks stays in the prompt', () => {
    const rules = ['Both characters keep detailed eyes and glossy skin in every panel.', 'The face must never be covered by speech bubbles.'];
    const text = ['Nora: 1girl, long black hair, blue eyes, pale skin, tall', ...rules].join('\n'), people = promptPeople(text);
    assert.equal(people.length, 1); assert.equal(people[0].description, '1girl, long black hair, blue eyes, pale skin, tall');
    assert.equal(promptWithoutPeople(text, people).trim(), rules.join('\n'));
    assert.match(promptPeople('Nora: 1girl, tall,\nlong black hair, freckles all over her shoulders')[0].description, /freckles all over/);
});

test('A title with nobody left under it leaves the prompt, with somebody left it stays', () => {
    const looks = '1girl, long black hair, green eyes, pale skin, tall', a = '[Nora] ' + looks, b = '[Lena] ' + looks;
    for (const title of ['CHARACTERS:', '## Characters', '**Character list**', '[CHARACTERS]', 'Персонажи:', 'Внешность персонажей:'])
        assert.equal(promptWithoutPeople('Draw.\n\n' + title + '\n\n' + a + '\n\n' + b + '\n\nEnd.'), 'Draw.\n\nEnd.', title);
    const text = 'Draw.\n\nCHARACTERS:\n' + a + '\n\n' + b + '\n\nEnd.', all = promptPeople(text);
    assert.equal(all.length, 2);
    assert.equal(promptWithoutPeople(text, [all[0]]), 'Draw.\n\nCHARACTERS:\n\n' + b + '\n\nEnd.');
    assert.equal(promptWithoutPeople(text, [all[1]]), 'Draw.\n\nCHARACTERS:\n' + a + '\n\nEnd.');
    // The word inside a sentence or above an instruction is not a title of people.
    assert.equal(promptWithoutPeople('Characters:\nKeep two of them.\n\n' + a + '\n\nEnd.'), 'Characters:\nKeep two of them.\n\nEnd.');
    assert.equal(promptWithoutPeople(''), ''); assert.equal(promptWithoutPeople('Characters:\n'), 'Characters:');
});

test('A Russian stem inside another word does not choose the place of a mark', () => {
    const under = text => placeOf(text).section === "Под одеждой";
    const face = text => placeOf(text).views.includes('face');
    assert.ok(under('Родинка на лобке')); assert.ok(!face('Родинка на лобке'));
    assert.ok(under('Носит пирсинг в пупке')); assert.ok(!face('Носит пирсинг в пупке'));
    assert.ok(!under('Много шрамов'));
    for (const text of ['Шрам на носу', 'Пирсинг в носу', 'Шрам на лбу', 'Родинка над губой']) assert.ok(face(text), text);
    assert.ok(under('Шрам на ноге'));
    // A nail is on the hand, in every form of the word.
    for (const text of ['Шрам у ногтя', 'Ноготь со шрамом', 'Шрам под ногтями']) assert.deepEqual(placeOf(text), placeOf('Шрам на ладони'), text);
    assert.deepEqual(placeOf('Шрам на ногой'), placeOf('Шрам на ноге'));
    // Words without the stem at their start.
    for (const text of ['Шрам на переносице', 'Родинка над переносицей']) assert.ok(face(text), text);
    for (const [text, like] of [['Шрам между лопаток', 'Шрам на спине'], ['Тату на талии', 'Тату на бедре'], ['Тату вокруг талию', 'Тату на бедре'], ['Шрам на локоть', 'Шрам на руке'], ['Родинка на шейке', 'Родинка на шее']]) assert.deepEqual(placeOf(text), placeOf(like), text);
});
