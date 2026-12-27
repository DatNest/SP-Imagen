import test from 'node:test';
import assert from 'node:assert/strict';
import { nameInText, nameFinder, sameName, samePerson, namePair, ownNameWords, wordFinder } from '../name-forms.js';
import { findNpcNames, isTown } from '../npc-finder.js';

test('A library name is found in every Russian case, and only whole', () => {
  for (const text of ['Он ждал Марка.', 'Она написала Марку.', 'С Марком было тихо.', 'Думала о Марке.', 'Марк пришёл.'])
    assert.equal(nameInText(text, 'Марк'), true, text);
  for (const text of ['Маркиз вошёл.', 'Это Маркус.', 'Почтовая марка на конверте.', 'Сменила марку кофе.'])
    assert.equal(nameInText(text, 'Марк'), false, text);
  for (const [name, text] of [['Ада', 'Позвонила Аде.'], ['Ада', 'Без Ады никак.'], ['Ада', 'Обняла Аду.'], ['Ада', 'Рядом с Адой.'],
    ['Глеб', 'Рядом с Глебом.'], ['Лев', 'Подошла ко Льву.'], ['Лев', 'Без Льва.'], ['Ратмел', 'Ждали Ратмла.'],
    ['Андрей', 'Позвала Андрея.'], ['Игорь', 'С Игорем.'], ['Дарина', 'О Дарине.'], ['Ваня', 'Скажи Ване.'],
    ['Агата-Роза', 'Позвали Агату-Розу.'], ['Марк Грей', 'Встретила Марка Грея.'], ['Пётр', 'Дала Петру ключи.']])
    assert.equal(nameInText(text, name), true, name + ': ' + text);
  assert.equal(nameInText('Адам улыбнулся.', 'Ада'), false);
  assert.equal(nameInText('вера в чудо', 'Вера'), true, 'the name as written is still found in any case, as before');
  assert.equal(nameInText('нет веры в чудо', 'Вера'), false, 'a changed ending needs a capital letter');
  assert.equal(nameInText('Mark smiled.', 'Mark'), true);
  assert.equal(nameInText("Mark's coat.", 'Mark'), true);
  assert.equal(nameInText('Marks on the wall.', 'Mark'), false);
  const find = nameFinder('Ада позвонила Глебу.');
  assert.deepEqual(['Ада', 'Глеб', 'Марк'].map(find), [true, true, false]);
});

test('Two spellings of one name are one person', () => {
  assert.equal(sameName('Марка', 'Марк'), true);
  assert.equal(sameName('Марк', 'Марк Грей'), true);
  assert.equal(sameName('Марк', 'Маркиз'), false);
  assert.equal(sameName('Ада', 'Адам'), false);
});

test('The people of the posts that the library does not know are found without a model', () => {
  const scene = [
    'ПОСТ 1, Вера:',
    '*Дверь открылась, и на пороге появился Тимур.* Тимур улыбнулся и снял шарф.',
    '— Привет, — тихо сказала Злата, не поднимая глаз.',
    '— Тимур, проходи.',
    '',
    '-----',
    '',
    'ПОСТ 2, Глеб:',
    'Глеб кивнул Тимуру. В Бостоне шёл снег.',
    'Текст на экране телефона — Ростислав, 12:30: я опаздываю',
  ].join('\n');
  const found = findNpcNames(scene, ['Вера', 'Глеб']);
  assert.deepEqual(found, ['Тимур', 'Злата']);
});

test('Ordinary words that start a sentence and act are nobody', () => {
  const scene = 'Дверь открылась. Время шло медленно. Она улыбнулась. Телефон зазвонил. Сердце забилось.\nThe door opened. She smiled. Rain fell.';
  assert.deepEqual(findNpcNames(scene, []), []);
});

test('A name that only starts sentences needs a capital in the middle of some sentence', () => {
  assert.deepEqual(findNpcNames('Ярослав вздохнул.', []), []);
  assert.deepEqual(findNpcNames('Ярослав вздохнул. Рядом с Ярославом стояла чашка.', []), ['Ярослав']);
  assert.deepEqual(findNpcNames('Then Silas smiled. "Hi," said Hazel.', []), ['Silas', 'Hazel']);
});

test('Library people in other cases, by first name or surname, are not NPCs', () => {
  const scene = 'Когда Марк вошёл, Грей кивнул. Потом Ада засмеялась.';
  assert.deepEqual(findNpcNames(scene, ['Марк Грей', 'Ада']), []);
});

test('People the HUD lists as present are found, the clothes part is not a person', () => {
  const scene = 'ПОСТ 1, Вера:\n[HUD_SUMMARY] 25.12 · 14:00 · Снег | Вера — кухня; Тимур — кухня | Одежда: Тимур: Серый свитер [/HUD_SUMMARY]\nВсе молчали.';
  assert.deepEqual(findNpcNames(scene, ['Вера']), ['Тимур']);
});

test('There is no limit on how many people are found', () => {
  const names = ['Тимур', 'Злата', 'Ярослав', 'Демид', 'Лиана', 'Эмиль', 'Нелли', 'Остап', 'Римма', 'Савва', 'Таисия', 'Филипп'];
  const scene = names.map(name => '— Привет, — сказал ' + name + '.').join('\n');
  assert.deepEqual(findNpcNames(scene, []), names);
});

test('The ✧ review offers the people of the posts as NPC cards, without a limit and without the chat itself', async () => {
  const fs = await import('node:fs');
  const { characterNameKeys } = await import('../character-identity.js');
  const source = fs.readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
  const from = source.indexOf('function parserNpcCards'), to = source.indexOf('// Per-review NPC decisions', from);
  const parserNpcCards = new Function('characterNameKeys', 'findNpcNames', 'samePerson', source.slice(from, to) + ';return parserNpcCards;')(characterNameKeys, findNpcNames, samePerson);
  const listed = ['Тимур', 'Злата', 'Ярослав', 'Демид', 'Лиана', 'Эмиль', 'Нелли', 'Остап', 'Римма', 'Савва'];
  const records = '[ВНЕШНОСТЬ]\n' + listed.map(name => name + ': 1girl, brown hair').join('\n') + '\n[/ВНЕШНОСТЬ]';
  const prose = 'ПОСТ 1, Рассказчик:\n— Садись, — сказал Филипп, и Таисия кивнула Марку, а Ульяна молча взяла чашку.';
  const library = new Map([['character_mark', { name: 'Марк Грей', aliases: [] }]]);
  const cards = parserNpcCards(records + '\n' + prose, library, ['Ульяна', 'Игрок']);
  assert.equal(cards.count, 12);
  assert.match(cards.text, /NPC: Савва\nAppearance: 1girl, brown hair/u);
  assert.match(cards.text, /NPC: Филипп(?:\n\n|$)/u);
  assert.match(cards.text, /NPC: Таисия(?:\n\n|$)/u);
  assert.doesNotMatch(cards.text, /Марк|Ульяна/u);
  assert.deepEqual(cards.acting, ['Филипп', 'Таисия']);
});

test('A man and a woman with one name are two people: «Евгений» and «Евгения»', () => {
  assert.equal(samePerson('Ян', 'Яна'), false, 'a name of two letters has no other forms at all');
  for (const [man, woman] of [['Евгений', 'Евгения'], ['Тихон', 'Тихона'], ['Станислав', 'Станислава'], ['Богдан', 'Богдана']]) {
    assert.equal(sameName(man, woman), true, 'in prose «' + woman + '» may be a case of «' + man + '»');
    assert.equal(samePerson(man, woman), false, man + ' / ' + woman);
    assert.equal(namePair(woman, man), true);
  }
  assert.equal(samePerson('Марку', 'Марк'), true);
  assert.equal(samePerson('Марк', 'Марк Грей'), true);
  assert.equal(namePair('Глеб', 'Глебо'), false);
  // The library knows Евгений, the posts show Евгения: she is offered, and he is not ticked by her name.
  const scene = 'Дверь открылась. Евгения улыбнулась и села. — Привет, — сказала Евгения.';
  assert.deepEqual(findNpcNames(scene, ['Евгений']), ['Евгения']);
  assert.equal(nameFinder(scene)('Евгений'), true, 'without the people found her name is still a form of his');
  assert.equal(nameFinder(scene, ['Евгения'])('Евгений'), false);
  assert.equal(wordFinder('Пришла Евгения Грей.', ['Евгения'])('Евгений'), false);
  assert.equal(nameFinder('Ждали Евгения. Евгения улыбнулась.', ['Евгения'])('Евгений'), false, 'a found name is skipped in every place');
});

test('A capital that only starts a sentence does not make an ordinary word a name', () => {
  assert.equal(nameInText('Веру в чудо она давно потеряла.', 'Вера'), false);
  assert.equal(nameInText('Надежды не осталось.', 'Надежда'), false);
  assert.equal(nameInText('*Розы стояли в вазе.*', 'Роза'), false);
  assert.equal(nameInText('Она вспомнила Веру.', 'Вера'), true);
  assert.equal(nameInText('Она посмотрела на *Марка*.', 'Марк'), true, 'italics are no stop');
  assert.equal(nameInText('Вера пришла.', 'Вера'), true, 'the name as written counts anywhere');
  assert.equal(wordFinder('Грея здесь не было.')('Грей'), false);
  assert.equal(wordFinder('Грей пришёл.')('Грей'), true);
  assert.equal(wordFinder('Позвали Грея.')('Грей'), true);
});

test('Two people of one family are two people, a title is not a name', () => {
  const hud = '[HUD_SUMMARY] 25.12 · 14:00 | Лев Грей — кухня; Ада | Одежда: Ада: платье [/HUD_SUMMARY]\nВсе молчали.';
  assert.deepEqual(findNpcNames(hud, ['Марк Грей']), ['Лев Грей', 'Ада']);
  assert.deepEqual(findNpcNames('Когда Грей вошёл, все замолчали.', ['Марк Грей']), []);
  assert.deepEqual(findNpcNames('"Stop," said Captain Hook.', []), ['Hook']);
  assert.deepEqual(findNpcNames('— Стой, — сказал Доктор Ватсон.', []), ['Ватсон']);
  assert.deepEqual(findNpcNames('Все ждали. Потом Принц улыбнулся, и Принц ушёл.', []), []);
  const own = ownNameWords([['p', ['Принц Остап']], ['q', ['Агент Римма']]]);
  assert.deepEqual([own.get('p'), own.get('q')], [['Остап'], ['Римма']]);
});

test('The HUD line without a date, a time and a weather lists the people; the weather alone is nobody', () => {
  assert.deepEqual(findNpcNames('[HUD_SUMMARY] Снег [/HUD_SUMMARY]\nТишина.', []), []);
  assert.deepEqual(findNpcNames('[HUD_SUMMARY] Ада — кухня; Тимур [/HUD_SUMMARY]', []), ['Ада', 'Тимур']);
  assert.deepEqual(findNpcNames('[HUD_SUMMARY] Тимур | Одежда: Тимур: свитер [/HUD_SUMMARY]', []), ['Тимур']);
  assert.deepEqual(findNpcNames('[HUD_SUMMARY] 14:00 | User — кухня; Злата [/HUD_SUMMARY]', []), ['Злата']);
});

test('A town the prose goes to or comes from is a place, not a person', () => {
  assert.deepEqual(findNpcNames('Они ехали в Бостон. Потом Бостон остался позади, и Демид вздохнул.', []), ['Демид']);
  assert.deepEqual(findNpcNames('Письмо пришло из Бостона. Потом Бостон затих, а Лиана кивнула.', []), ['Лиана']);
  assert.deepEqual(findNpcNames('Она вцепилась в Остапа. Потом Остап выдохнул.', []), ['Остап'], '«в Остапа» is a person');
});

test('Many names and a long scene stay quick', () => {
  const names = Array.from({ length: 200 }, (_, i) => 'Тимур' + 'абвгдежзиклмнопрстуфхцчшщ'[i % 25] + 'абвгдежзиклмнопрстуфхцчшщ'[Math.floor(i / 25)]);
  const scene = Array.from({ length: 600 }, (_, i) => 'Потом ' + names[i % 200] + 'а позвал Злата, и ' + names[(i * 7) % 200] + ' кивнул. ').join('');
  const start = performance.now();
  findNpcNames(scene, names.slice(0, 100));
  const find = nameFinder(scene);
  names.forEach(find);
  assert.ok(performance.now() - start < 3000, 'took ' + Math.round(performance.now() - start) + ' ms');
});

test('A word like «молча» or «улыбаясь» may stand between the person and the verb', () => {
  assert.deepEqual(findNpcNames('Все сели, и Остап молча поставил чашку. Потом Римма, улыбаясь, ушла, а Савва кивнув вышел.', []), ['Остап', 'Савва']);
});

test('A full library name is found by one of its words, unless two people share that word', () => {
  const people = [['mark', ['Марк Грей']], ['anna', ['Анна Грей']], ['lev', ['Лев Остров', 'Доктор Лев']], ['ada', ['Ада']], ['ada2', ['Ада Ветрова']]];
  const own = ownNameWords(people);
  assert.deepEqual(own.get('mark'), ['Марк']);
  assert.deepEqual(own.get('anna'), ['Анна']);
  assert.deepEqual(own.get('lev'), ['Лев', 'Остров']);
  assert.deepEqual(own.get('ada2'), ['Ветрова']);
  assert.equal(own.has('ada'), false);
  const ticked = text => { const found = wordFinder(text); return people.filter(([id]) => (own.get(id) || []).some(found)).map(([id]) => id); };
  assert.deepEqual(ticked('Она ждала Марка у двери.'), ['mark']);
  assert.deepEqual(ticked('Грей сегодня не пришёл.'), []);
  assert.deepEqual(ticked('С Анной было тихо, а Льву хотелось спать.'), ['anna', 'lev']);
  assert.deepEqual(ticked('Это была марка чая, остров вдали.'), []);
});

test('Towns, pronouns and ordinary words are nobody, in any case and in any place of a sentence', () => {
  const nobody = [
    'А для всех глаз в Сан-Франциско и Бостоне ответ был один.',
    'Они жили в Бостоне, Кембридже было тихо. Потом Кембридж проснулся, и Бостон утонул в огнях.',
    'Они приехали в Лондон, Большой зал сиял. Рядом, Третий терминал, Финансовый квартал.',
    'Он спросил прямо, Кому это нужно. — Кому, скажи?',
    'Он выдохнул: «Секунду, стой!» — Знаешь, я устал. — Подъем, дамы!',
    'Он знал, что Гильдия понимает всё: гильдия платила, и гильдия ждал.',
  ];
  for (const scene of nobody) assert.deepEqual(findNpcNames(scene, []), [], scene);
  assert.deepEqual(['Бостоне', 'Кембридж', 'Кому', 'Boston', 'Нью-Йорке', 'Тимур', 'Франциско'].map(isTown), [true, true, false, true, true, false, false]);
});

test('A person found in another case is offered in the nominative, once', () => {
  assert.deepEqual(findNpcNames('Рядом Тимур, Тимура увидел Глеб. — Стой, — окликнула Тимура Злата, и Злата улыбнулась. Потом Тимур кивнул.', ['Глеб']), ['Тимур', 'Злата']);
  // The library knows him: «Тимура» is not somebody new, though «Станислава» may be a woman.
  assert.deepEqual(findNpcNames('Она обернулась. — Стой, — окликнула Тимура.', ['Тимур']), []);
  assert.deepEqual(findNpcNames('Все ждали, и Станислава улыбнулась. Вошёл Станислав.', ['Станислав']), ['Станислава']);
  // Nobody acts here: something happens to them.
  for (const scene of ['Он видел, что Тимура трясло.', 'Он знал, что Тимуру кажется иначе.', 'Он знал, что Тимура ударил ветер.', 'Все ушли, Тимуру остаётся ждать.', '— Привет, — сказала Лиане.'])
    assert.deepEqual(findNpcNames(scene, []), [], scene);
  assert.deepEqual(findNpcNames('Все сели, а Никита улыбнулся. — Да, — ответил Савва.', []), ['Никита', 'Савва'], 'men in «-а»');
});

test('A removed town does not stop a prompt that names it, a removed person does', async () => {
  const fs = await import('node:fs');
  const { characterNameKeys, normalizeCharacterName } = await import('../character-identity.js');
  const source = fs.readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
  const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  const verify = new Function('characterNameKeys', 'normalizeCharacterName', 'isTown', cut('function npcNameVariants', 'function npcNamesOverlap') + cut('function verifyRejectedNpcNames', 'function createNpcCards') + ';return verifyRejectedNpcNames;')(characterNameKeys, normalizeCharacterName, isTown);
  assert.doesNotThrow(() => verify('Boston harbor at night', ['Бостон']));
  assert.throws(() => verify('Timur at the harbor', ['Тимур']), /исключённые NPC: Тимур/u);
});

test('Rare names, nicknames and namesakes are not lost', () => {
  const cases = [
    ['Все сели, и Злата пила чай, а Тимур берёт чашку.', ['Злата', 'Тимур']], ['Он знал, что Злата нравится ему.', ['Злата']],
    ['Все ждали, и Сатору улыбнулся, а Каору молча кивнул.', ['Сатору', 'Каору']], ['Все ждали, и Мэрилу засмеялась.', ['Мэрилу']],
    ['Все ждали, и Шота улыбнулся.', ['Шота']], ['Все ждали, и Юта кивнул. Рядом с Ютой было тепло.', ['Юта']],
    ['Все ждали, и Данте закурил.', ['Данте']], ['— Держи, — сказал Малыш. — Да, — буркнул Белый.', ['Малыш', 'Белый']],
    ['— Малыш, подожди. Она знала, что Малыш, конечно, ждёт.', []],
    ['— Да, — сказала Станислава. Все ждали, и Станислав кивнул.', ['Станислава', 'Станислав']],
    ['[HUD_SUMMARY] 25.12 · 14:00 | Станислава — кухня; Станислав — кухня [/HUD_SUMMARY]', ['Станислава', 'Станислав']],
    ['— Да, — спросила Богдана. Рядом был Богдан, и Богдан кивнул. С Богданой было тепло.', ['Богдана', 'Богдан']],
    ['Все ждали, и Вера улыбнулась. Она теряла веру.', ['Вера']],
  ];
  for (const [scene, names] of cases) assert.deepEqual(findNpcNames(scene, []), names, scene);
});
