import test from 'node:test';
import assert from 'node:assert/strict';
import { exactNameFinder, exactWordFinder, formsInText, suggestForms, suggestFormsAll } from '../name-forms.js';
import { appearanceRequest, cleanTags, formQuestions, inLibrary, mawsPeople, mawsPerson, parseNpcCard, postsAbout } from '../npc-record.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';

test('A library name counts only as the player wrote it: another case is a question, not a match', () => {
  const find = exactNameFinder('Она ждала Дару, а Марк Грей молчал.');
  assert.equal(find('Дара'), false);
  assert.equal(find('Дару'), true, 'an alias written by the player is found');
  assert.equal(find('марк грей'), true);
  const word = exactWordFinder('Это была марка чая. Марк пришёл.');
  assert.equal(word('Марк'), true);
  assert.equal(exactWordFinder('Это была марка чая.')('Марк'), false);
  assert.equal(exactWordFinder('Она ждала Марка.')('Марк'), false, 'no ending is guessed any more');
});

test('Forms of a name are offered for the player to tick, every word together', () => {
  assert.deepEqual(suggestForms('Дара'), ['Дары', 'Даре', 'Дару', 'Дарой']);
  assert.deepEqual(suggestForms('Ольга'), ['Ольги', 'Ольге', 'Ольгу', 'Ольгой']);
  assert.deepEqual(suggestForms('Лукерия'), ['Лукерии', 'Лукерию', 'Лукерией']);
  // A woman's surname on a consonant stays, Russian surnames change like adjectives, a vowel may drop away.
  assert.deepEqual(suggestForms('Анна Грей'), ['Анны Грей', 'Анне Грей', 'Анну Грей', 'Анной Грей']);
  assert.deepEqual(suggestForms('Анна Каренина'), ['Анны Карениной', 'Анне Карениной', 'Анну Каренину', 'Анной Карениной']);
  assert.deepEqual(suggestForms('Алексей Каренин'), ['Алексея Каренина', 'Алексею Каренину', 'Алексеем Карениным', 'Алексее Каренине']);
  assert.deepEqual(suggestForms('Лукерия Вяземская'), ['Лукерии Вяземской', 'Лукерию Вяземскую', 'Лукерией Вяземской']);
  assert.deepEqual(suggestForms('Пётр'), ['Петра', 'Петру', 'Петром', 'Петре']);
  // The card says who it is: a woman's name that ends in a consonant or another vowel does not change.
  assert.deepEqual(suggestForms('Эстер Холм', { woman: true }), []);
  // An English main name and a Russian one among the others; a form already written is not changed again («Ивана» is not «Иваны»).
  assert.deepEqual(suggestFormsAll(['Ivan Holm', 'Иван', 'Ивана']), ['Ивана', 'Ивану', 'Иваном', 'Иване']);
  assert.deepEqual(suggestFormsAll(['Esther Holm', 'Эстер'], { woman: true }), []);
  assert.deepEqual(suggestFormsAll([]), []);
  assert.deepEqual(suggestForms('Ноэми', { woman: true }), []);
  assert.deepEqual(suggestForms('Любовь', { woman: true }), ['Любови', 'Любовью']);
  assert.deepEqual(suggestForms('Эстер Холм'), ['Эстера Холма', 'Эстеру Холму', 'Эстером Холмом', 'Эстере Холме']);
  assert.deepEqual(suggestForms('Никита Грей', { woman: false }), ['Никиты Грея', 'Никите Грею', 'Никиту Грея', 'Никитой Греем', 'Никите Грее']);
  assert.deepEqual(suggestForms('Анна Каренина', { woman: true }), ['Анны Карениной', 'Анне Карениной', 'Анну Каренину', 'Анной Карениной']);
  assert.deepEqual(suggestForms('Лев'), ['Льва', 'Льву', 'Львом', 'Льве']);
  assert.deepEqual(suggestForms('Марк Грей'), ['Марка Грея', 'Марку Грею', 'Марком Греем', 'Марке Грее']);
  assert.ok(suggestForms('Игорь').includes('Игорем') && suggestForms('Игорь').includes('Игорью'), 'both kinds of «-ь» are offered');
  assert.deepEqual(suggestForms('Агата-Роза')[2], 'Агату-Розу');
  assert.deepEqual(suggestForms('Esther'), []);
  assert.deepEqual(suggestForms('Нико'), []);
  assert.deepEqual(suggestForms(''), []);
});

test('The words that look like another case of a library name are asked about once a person, unless the player said no', () => {
  const library = [['c1', { name: 'Дара', aliases: [] }], ['c2', { name: 'Марк Грей', aliases: ['Марк'] }], ['c3', { name: 'Тимур', aliases: ['Тимура'] }]];
  const scene = 'Она ждала Дару. Потом позвала Марка, а Тимура не было. Дару обняли.';
  assert.deepEqual(formQuestions(scene, library), [{ id: 'c1', name: 'Дара', words: ['Дару'] }, { id: 'c2', name: 'Марк Грей', words: ['Марка'] }]);
  assert.deepEqual(formQuestions(scene, library, ['c1|Дару', 'c2|Марка']), []);
  // Many forms of one name are one question, and a «нет» to one word leaves the others asked.
  assert.deepEqual(formQuestions('Она ждала Дару. Он шёл с Дарой, и Даре стало смешно. Без Дары скучно.', library, ['c1|Даре']), [{ id: 'c1', name: 'Дара', words: ['Дару', 'Дарой', 'Дары'] }]);
  assert.deepEqual(formsInText('Дару обняли.', 'Дара'), [], 'a capital that only starts a sentence proves nothing');
  // Somebody else of the library with that whole name is that person.
  assert.deepEqual(formQuestions('Рядом стояла Яна.', [['ian', { name: 'Ян' }], ['yana', { name: 'Яна' }]]), []);
  // A woman's consonant surname does not change: «Холма» is somebody else, her «Норы» is still asked.
  const her = [['n1', { name: 'Нора Холм', aliases: ['Нора'], subject: 'girl' }], ['e1', { name: 'Эстер Холм', base: 'adult woman, red hair' }]];
  assert.deepEqual(formQuestions('Отец Холма ждал Нору. Эстера нигде не было.', her), [{ id: 'n1', name: 'Нора Холм', words: ['Нору'] }]);
  // The same words on a man's card are asked.
  assert.deepEqual(formQuestions('Отец Холма ждал.', [['m1', { name: 'Ян Холм', subject: 'boy' }]]), [{ id: 'm1', name: 'Ян Холм', words: ['Холма'] }]);
  // A blank that only looks like a space.
  assert.deepEqual(formQuestions('Он ждал Ивана\u2800Холма.', [['i1', { name: 'Иван Холм', subject: 'boy' }]]), [{ id: 'i1', name: 'Иван Холм', words: ['Ивана Холма', 'Ивана', 'Холма'] }]);
});

test('An NPC card is read into looks and clothes', () => {
  assert.deepEqual(parseNpcCard('NPC: Дара\nAppearance: girl, red hair\nClothing: raincoat'), { name: 'Дара', appearance: 'girl, red hair', clothing: 'raincoat' });
  assert.deepEqual(parseNpcCard('Appearance: girl, adult,\nfreckles\nОдежда: шарф'), { name: '', appearance: 'girl, adult, freckles', clothing: 'шарф' });
  assert.deepEqual(parseNpcCard('Высокая женщина с седой косой.'), { name: '', appearance: 'Высокая женщина с седой косой.', clothing: '' });
  assert.deepEqual(parseNpcCard(''), { name: '', appearance: '', clothing: '' });
});

const maws = {
  maws_engine_universal_v1: {
    enabled: true,
    timeline: {
      1: { data: { npcs: [{ name: 'Старый', fixed: 'boy' }] } },
      2: { data: {
        people: [{ id: 'MAWS_CHAT_CHARACTER', name: 'Лея' }],
        npcs: [{ id: 'ONISIM', name: 'Онисим', sourceName: 'Смотритель', fixed: 'boy, adult, grey hair, beard', short: 'смотритель маяка' },
          { id: 'X', name: 'Скрытый', fixed: 'girl', hidden: true }, { id: 'Y', name: 'Слитый', fixed: 'girl', mergedInto: 'ONISIM' }],
        scene: { present: ['Лея', 'Онисим'] } } },
    },
    ledger: [{ kind: 'npcCandidate', person: 'DARA', name: 'Дара', fixed: 'girl, adult, red hair' },
      { kind: 'npcCandidate', person: 'BO', name: 'Бо', fixed: 'boy' }, { kind: 'npcDismiss', key: 'BO' }],
  },
};

test('MAWS is only read: the newest record, the hidden and merged skipped, a candidate is only offered', () => {
  const before = JSON.stringify(maws);
  const { people, present } = mawsPeople(maws);
  assert.deepEqual(people.map(row => [row.name, row.tags, row.confirmed]),
    [['Лея', '', true], ['Онисим', 'boy, adult, grey hair, beard', true], ['Дара', 'girl, adult, red hair', false]]);
  assert.deepEqual(present, ['Лея', 'Онисим']);
  assert.equal(mawsPerson(maws, 'Смотритель').name, 'Онисим', 'the name of the text finds the person');
  assert.equal(mawsPerson(maws, 'Бо'), null, 'a candidate the player dismissed in MAWS is not offered');
  assert.equal(JSON.stringify(maws), before, 'nothing of MAWS is changed');
  for (const strange of [null, {}, { maws_engine_universal_v1: 'x' }, { maws_engine_universal_v1: { timeline: 5, ledger: {} } },
    { maws_engine_universal_v1: { timeline: { 3: { data: { npcs: 'x', scene: { present: 'Лея' } } } } } },
    { maws_engine_universal_v1: { timeline: { 3: { data: { npcs: [null, 5, { name: 7, fixed: [] }] } } } } }])
    assert.deepEqual(mawsPeople(strange), { people: [], present: [] });
  assert.deepEqual(mawsPeople({ maws_engine_avatar_v1: { timeline: { 0: { data: { npcs: [{ name: 'Ада', fixed: 'girl' }] } } } } }).people.map(row => row.name), ['Ада'], 'old chats keep the old key');
});

test('A person of the library is found by name or alias, in English spelling too', () => {
  const library = [['e', { name: 'Эстер', aliases: [] }], ['m', { name: 'Марк Грей', aliases: ['Марку'] }]];
  assert.equal(inLibrary('Esther', library), 'e');
  assert.equal(inLibrary('Марку', library), 'm');
  assert.equal(inLibrary('Марка', library), null);
  assert.equal(inLibrary('', library), null);
});

test('The request for the looks carries the wishes over the canon, and the posts whole', () => {
  const chat = [{ name: 'Рассказчик', mes: 'Рина вошла. У неё акулий хвост.' }, { name: 'Игрок', mes: 'Привет.' }, { is_system: true, mes: 'Рина' },
    { name: 'Рассказчик', mes: 'Все смотрели на Рину.' }];
  const posts = postsAbout(chat, 'Рина');
  assert.match(posts, /ПОСТ 1, Рассказчик:\nРина вошла/u);
  assert.match(posts, /ПОСТ 4, Рассказчик:\nВсе смотрели на Рину\./u, 'another case of the name finds the post');
  assert.doesNotMatch(posts, /Привет|ПОСТ 3/u);
  const request = appearanceRequest({ name: 'Рина', fandom: 'Some Anime', wishes: 'таймскип, взрослая; акулий хвост', posts, current: 'girl' });
  assert.match(request, /Fandom: Some Anime/u);
  assert.match(request, /Player wishes \(they override the canon[^\n]*\n таймскип|Player wishes \(they override the canon[^\n]*\nтаймскип/u);
  assert.match(request, /Tags already written by the player[^\n]*\ngirl/u);
  assert.match(appearanceRequest({ name: 'Дара' }), /original character[\s\S]*No posts describe this person/u);
  const prompt = CODE_PROMPT_DEFAULTS.npc_looks;
  assert.match(prompt, /Player wishes override the canon/u);
  assert.match(prompt, /no clothes/u);
  assert.equal(CODE_PROMPT_LABELS.npc_looks, 'Библиотека: внешность NPC тегами');
});

test('The answer of the model becomes one line of tags', () => {
  assert.equal(cleanTags('Appearance: girl, adult,\nred hair'), 'girl, adult, red hair');
  assert.equal(cleanTags('```\n1girl, shark tail\n```'), '1girl, shark tail');
  assert.equal(cleanTags('"girl, freckles"'), 'girl, freckles');
  assert.equal(cleanTags(''), '');
});

test('Newcomers of the scene: NPC cards and MAWS people the library does not know, never the player or a declined one', async () => {
  const { newcomers } = await import('../npc-record.js');
  const people = [['c1', { name: 'Дара', aliases: ['Дару'] }]];
  const cards = [{ name: 'Онисим', raw: 'NPC: Онисим\nAppearance: old man\nClothing: coat' }, { name: 'Дару', raw: 'NPC: Дару' }, { name: 'Юля', raw: 'NPC: Юля' }, { name: 'NPC', raw: 'NPC: NPC' }];
  const rows = newcomers({ cards, maws: mawsPeople(maws), people, skip: ['Лея'], declined: ['Юля'] });
  assert.deepEqual(rows.map(row => [row.name, row.from, row.tags, row.clothing]), [['Онисим', 'card', 'boy, adult, grey hair, beard', 'coat']]);
  const fromMaws = newcomers({ cards: [], maws: mawsPeople(maws), people, skip: [] });
  assert.deepEqual(fromMaws.map(row => [row.name, row.from]), [['Лея', 'maws'], ['Онисим', 'maws']], 'only people of the MAWS scene');
  assert.deepEqual(newcomers(), []);
});

test('The sex of the card, the aliases, the clothes of the HUD', async () => {
  const { subjectOf, aliasList, hudClothes } = await import('../npc-record.js');
  assert.equal(subjectOf('1girl, red hair'), 'girl');
  assert.equal(subjectOf('man, beard'), 'boy');
  assert.equal(subjectOf('adult woman, long hair'), 'girl');
  assert.equal(subjectOf('young adult man, beard'), 'boy');
  assert.equal(subjectOf('girl, boy'), '');
  assert.equal(subjectOf('red hair, girlish'), '');
  assert.deepEqual(aliasList('Дару, с Дарой; Дара,\nДару', 'Дара'), ['Дару', 'с Дарой']);
  const scene = 'текст\n[HUD_SUMMARY] 1 мая · 10:00 | Онисим — маяк | Одежда: Лея: dress; Онисим: grey coat, boots [/HUD_SUMMARY]\n[HUD_SUMMARY] 2 мая | Одежда: Онисим: raincoat [/HUD_SUMMARY]';
  assert.equal(hudClothes(scene, 'Онисим'), 'raincoat', 'the newest summary');
  assert.equal(hudClothes(scene, 'Лея'), 'dress');
  assert.equal(hudClothes(scene, 'Дара'), '');
  assert.equal(hudClothes('', 'Дара'), '');
});

test('A case form written as an alias needs a capital letter; a word of a long name in another case is asked about', async () => {
  const { exactPersonFinder } = await import('../name-forms.js');
  assert.equal(exactPersonFinder('Она потеряла веру в чудо.')(['Вера', 'Веру']), false, '«веру» is a word, not Вера');
  assert.equal(exactPersonFinder('Он обнял Веру.')(['Вера', 'Веру']), true);
  assert.equal(exactPersonFinder('Новая марка чая.')(['Марк Грей', 'Марка']), false);
  assert.equal(exactPersonFinder('эй, малыш')(['Дара', 'малыш']), true, 'an alias of its own is found in any case');
  assert.equal(exactPersonFinder('дара пришла')(['Дара']), true, 'the name itself is found in any case, as before');
  assert.deepEqual(formQuestions('Она посмотрела на Грея, потом позвала Марка.', [['m', { name: 'Марк Грей', aliases: [] }]]), [{ id: 'm', name: 'Марк Грей', words: ['Марка', 'Грея'] }]);
  assert.deepEqual(formsInText('Он видел Марка. Грея там не было.', 'Марк Грей'), [], 'a stop parts two words');
  assert.equal(postsAbout([{ name: 'A', mes: 'Её веру в чудо никто не понял.' }, { name: 'B', mes: 'Он ждал Веру.' }], 'Вера', ['Веру']).includes('ПОСТ 1'), false);
});

test('The newcomers skip a word of a library name and a name in brackets; the clothes end at another field', async () => {
  const { newcomers, hudClothes } = await import('../npc-record.js');
  const people = [['m', { name: 'Марк Грей', aliases: [] }], ['o', { name: 'Онисим', aliases: [] }]];
  assert.deepEqual(newcomers({ cards: [{ name: 'Марк', raw: 'NPC: Марк' }, { name: 'Смотритель (Онисим)', raw: 'NPC: Смотритель (Онисим)' }, { name: 'Юна', raw: 'NPC: Юна' }], people }).map(row => row.name), ['Юна']);
  assert.equal(hudClothes('[HUD_SUMMARY] 1 мая | Одежда: Онисим (смотритель): coat [/HUD_SUMMARY]', 'Онисим'), 'coat');
  assert.deepEqual(parseNpcCard('NPC: Онисим\nAppearance: grey hair\nClothing: coat\nRole: маяк'), { name: 'Онисим', appearance: 'grey hair', clothing: 'coat' });
  assert.equal(cleanTags('<think>hm</think>Here are the tags:\n- 1girl\n- red hair'), '1girl, red hair');
  assert.equal(cleanTags('1. 1girl\n2. freckles'), '1girl, freckles');
  assert.deepEqual(suggestForms('ДАРА'), ['ДАРЫ', 'ДАРЕ', 'ДАРУ', 'ДАРОЙ']);
});
