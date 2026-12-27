/** Finds the people of the posts who are not in the library, without a request to a model.
 * A capitalised word is a person only when the prose treats it as one: it does something
 * («Марк улыбнулся», «Mark smiled»), says something («— Привет, — сказал Марк»), is spoken to
 * («— Марк, подожди») or is listed as present by the HUD. A word that acts or is spoken to also needs
 * a capital in the middle of some sentence («Дверь открылась» and «— Привет, …» start sentences only),
 * and no preposition before it («В Бостоне шёл снег»).
 * The one who acts is named in the nominative: «Тимура увидел Марк» tells about Тимур, not about «Тимура».
 * Phone messages are left out: the one who writes is not in the room.
 * Pure: no DOM, no network.
 */
import { normalizeCharacterName, characterNameKeys } from './character-identity.js';
import { sameName, samePerson, namePair, isFormOf, startsSentence, TITLES } from './name-forms.js';

const NAME = /(?<![\p{L}\p{N}])\p{Lu}[\p{Ll}\p{M}]+(?:-\p{Lu}[\p{Ll}\p{M}]+)?(?![\p{L}\p{N}])/gu;
const LATIN = /^\p{Script=Latin}/u;
// Words that start a sentence with a capital and act, but are nobody.
const NOBODY = new Set(('он она оно они я ты мы вы его ее их им ей ему мне меня тебе тебя вас нас нам вам себя кто что это этот эта эти '
  + 'тот та те то все весь вся каждый каждая никто ничто ничего некто кто то что то здесь там тут потом затем тогда сейчас теперь '
  + 'вдруг наконец но и а да нет ну ах ох эй ой ай ведь же вот так как где куда когда если хотя пусть может можно нужно надо '
  + 'боже бог господи господь черт мама папа мистер миссис мисс сэр мадам госпожа господин '
  + 'he she it they i we you his her hers him them their theirs the a an this that these those someone somebody everyone everybody '
  + 'nobody no one something nothing then now when where if but and or so yes oh god mom dad mum mr mrs ms miss sir madam '
  + 'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october '
  + 'november december понедельник вторник среда четверг пятница суббота воскресенье январь февраль март апрель май июнь июль '
  + 'август сентябрь октябрь ноябрь декабрь '
  // Pronouns and question words in every case: «— Кому?».
  + 'кого кому кем ком чего чему чем чьи чей чья чье никого никому никем ничему ничем нечего некого некому кого то кому то '
  + 'мной мною тобой тобою нами вами ними ними нему ней нее ним них собой собою себе сам сама само сами самого самому '
  + 'того тому тем том той ту тех этого этому этим этом этой эту этих всего всему всем всех всеми всю всей каждого каждому каждой '
  + 'мой моя мое мои моего моему моей мою твой твоя твое твои твоего твоему твоей твою наш наша наше наши ваш ваша ваше ваши '
  + 'свой своя свое свои своего своему своей свою какой какая какое какие какого какому какую такой такая такое такие который '
  + 'которая которые сколько столько почему зачем отчего откуда куда насколько неужели разве '
  + 'один одна одно одни одного одному два две три четыре пять оба обе другие другого другому остальные многие '
  // What people say at the start of a line: «— Секунду, …», «— Знаешь, …».
  + 'привет здравствуй здравствуйте пока прощай спасибо пожалуйста извини извините прости простите слушай слушайте смотри смотрите '
  + 'стой стойте подожди подождите погоди погодите постой давай давайте хватит секунду секундочку минуту минутку момент ладно хорошо '
  + 'отлично конечно верно правильно точно ясно понятно понял поняла значит знаешь знаете видишь видите помнишь представь поверь '
  + 'скажи скажите пойдем пошли идем иди идите уходи беги вставай подъем тихо тише спокойно осторожно внимание стоп быстро '
  + 'уверен уверена жив жива готов готова серьезно неправда честно просто кстати впрочем возможно наверное наверно видимо '
  + 'похоже кажется боги проклятье проклятие ура ого угу ага эх фу тсс алло '
  + 'whom whose who what which why how well okay ok sure yeah yep nope hey hello hi thanks thank please '
  + 'sorry wait look listen come stop another other others both each every all some any none here there').split(' '));
// Somebody may be called so, but mostly these are ordinary words: such a one is a person only when it says something
// («— Держи, — сказал Малыш») or the HUD lists it. «— Малыш, подожди» may be said to anybody.
const MAYBE_NOBODY = new Set(('первый первая второй вторая третий третья четвертый пятый последний последняя следующий следующая другой другая '
  + 'дамы господа ребята парни девочки мальчики девушка девушки парень мужчина женщина мальчик девочка ребенок малыш малышка '
  + 'детка милая милый дорогая дорогой любимая любимый солнце солнышко зайка котенок крошка дружище приятель брат братишка '
  + 'сестра сестренка сынок дочка дочь сын отец мать папочка мамочка бабушка дедушка дядя тетя идиот идиотка дурак дура придурок '
  + 'ублюдок сволочь мерзавец дьявол правда right fine baby babe honey darling sweetheart dear ladies gentlemen guys boys girls '
  + 'dude man one two three first second third last next').split(' '));
// Real places that nobody is called by, in any case: «Кембридже». Towns that are also names (Остин, Сидней, Питер, Бруклин) are not here.
const TOWNS = [...('бостон кембридж лондон париж берлин мюнхен гамбург вена прага варшава краков будапешт венеция неаполь турин мадрид '
  + 'барселона лиссабон амстердам брюссель цюрих женева осло стокгольм хельсинки копенгаген дублин эдинбург глазго манчестер ливерпуль '
  + 'оксфорд афины стамбул токио киото сеул пекин шанхай гонконг бангкок сингапур дубай каир чикаго сиэтл детройт майами '
  + 'манхэттен гарлем бронкс квинс голливуд вегас филадельфия вашингтон балтимор '
  + 'калифорния техас аляска торонто монреаль ванкувер мехико москва петербург казань сочи новосибирск '
  + 'екатеринбург киев минск рига таллин вильнюс тбилиси ереван баку алматы америка европа азия африка австралия россия англия британия '
  + 'шотландия ирландия франция германия италия испания португалия греция турция япония китай корея канада мексика бразилия индия '
  + 'boston cambridge berlin madrid tokyo seoul chicago seattle detroit miami manhattan hollywood vegas '
  + 'harvard гарвард oxford moscow america europe england scotland ireland france germany italy spain japan china canada mexico').split(' '), 'лос анджелес', 'лас вегас', 'нью йорк', 'сан франциско', 'сан диего', 'санкт петербург'];
const TOWN_SET = new Set(TOWNS);
/** Whether this word is a real town, in any case. Only its last word changes: «в Нью-Йорке», «в Сан-Франциско». */
export function isTown(word) {
  const key = normalizeCharacterName(word), cut = key.lastIndexOf(' ') + 1, start = key.slice(0, cut), end = key.slice(cut);
  return TOWN_SET.has(key) || TOWNS.some(town => town.lastIndexOf(' ') + 1 === cut && town.startsWith(start) && isFormOf(end, town.slice(cut)));
}

// Somebody does something right after the name: a verb, maybe after a word or two. One person, so the verb is
// singular: «Регенты молчали» and «Уши горели» are not one person.
// Never neuter: «Марка трясло» and «Кембридже стемнело» say nothing about a subject.
const ACTS_RU = /^[ \t]+(?:(?:[а-яё]+о|[а-яё]{2,}(?:ча|ясь|аясь|вшись|нув)|не|уже|снова|опять|тоже|же|вдруг|лишь|только|всё|все|ещё|еще|сразу|наконец)[ \t]+){0,2}([а-яё]{2,}(?:л|ла|лся|лась|нес|нёс|ет|ёт|ит|ется|ётся|ится))(?![\p{L}\p{N}])/u;
// Nouns that only look like such a verb: «Большой зал», «Третий терминал», «Бостоне ответ». Words that are verbs too
// are not here: «Ада пила чай», «Марк берёт чашку».
const NOT_ACTS = new Set(('зал квартал терминал канал портал материал сигнал журнал финал вокзал капитал персонал потенциал ритуал идеал '
  + 'бокал овал подвал провал обвал скандал криминал оригинал арсенал интервал карнавал вал шквал причал привал мемориал филиал '
  + 'пол стол гол укол протокол угол пепел ангел отдел предел раздел тыл мотоцикл цикл дьявол узел котел '
  + 'школа скала шкала сила могила стрела игла смола пчела метла мгла хвала похвала скула юла вилла '
  + 'ответ кабинет билет портрет скелет пистолет браслет балет привет совет свет цвет букет буфет пакет туалет комитет университет '
  + 'факультет секрет сюжет бюджет паркет предмет запрет рассвет лет нет силуэт корсет жилет омлет памфлет авторитет приоритет '
  + 'иммунитет интернет планшет макет кювет лимит визит кредит аппетит магнит гранит монолит бандит фаворит транзит дефицит '
  + 'профицит кит щит хватит').split(' '));
// Verbs that tell what happens to somebody: «Марку кажется», «Аде остаётся ждать». The person is not in the nominative.
const HAPPENS = new Set(('кажется хочется нравится приходится придется снится удается доводится достается хватает чудится мерещится '
  + 'думается верится спится надоест остается становится').split(' '));
const ACTS_EN = /^[ \t]+(?:[a-z]+ly[ \t]+)?(?:[a-z]{2,}ed|said|says|asks|smiles|nods|looks|turns|laughs|whispers|sighs|grins|walks|steps|leans|shrugs|frowns|sits|stands|stood|sat|took|takes|gave|gives|came|comes|went|goes|felt|feels|knew|knows|saw|sees|ran|runs|held|holds|told|tells|thought|thinks|began|begins|stays|waits|reaches|pulls|pushes|grabs|puts|lets)(?![\p{L}\p{N}])/u;
// Somebody says something: «— Привет, — сказал Марк», «"Hi," said Mark».
const SAYS_RU = /[—–][ \t]*(?:[а-яё]+о[ \t]+)?([а-яё]{2,}(?:л|ла|лся|лась|нес|нёс))[ \t]+$/u;
const SAYS_EN = /(?:^|[,.!?"”'’ \t])(?:said|asked|whispered|replied|muttered|added|called|shouted|answered|says|asks|whispers|replies)[ \t]+$/u;
// Somebody is spoken to at the start of a line of speech: «— Марк, подожди». Not after a comma:
// «в Бостоне, Кембридже, Нью-Йорке» is a list of places.
const SPOKEN_BEFORE = /(?:(?:^|\n)[ \t]*[—–-][ \t]*|[«"“„][ \t]*)$/u;
const SPOKEN_AFTER = /^[ \t]*[,!?]/u;

// The one who acts comes after a stop, a comma or one of these words. After any other word the name
// belongs to something or is a place: «лидер Регентов застыл», «на улицах Бостона рухнули», «В Бостоне шёл снег».
const BEFORE_SUBJECT = new Set(('и а но да или либо что чтобы как когда пока если хотя пусть где куда откуда потом затем тогда теперь '
  + 'сейчас только лишь уже ещё еще вдруг наконец снова опять тут там здесь даже тоже же ведь вот вон зато однако поэтому вскоре '
  + 'сначала сперва and but then when while as so if though because since until after before now still just also only '
  + 'even suddenly finally').split(' '));
const WORD_BEFORE = /(?:^|[^\p{L}\p{N}])(\p{L}+)[ \t]+$/u;
// A place, not a person: «из Бостона» in any form, «в Бостон» and «in Boston» as written.
// «в Марка» is a person («вцепилась в Марка»), so after «в» only a word that ends with a consonant counts, unchanged.
const FROM_PLACE = new Set(['из', 'изо']);
const INTO_PLACE = new Set(['в', 'во', 'in']);

// A capital right after a word or a comma. After a quote or a dash it may be only the start of a line of speech:
// «он выдохнул: «Секунду, Ада!»». «Он обернулся — Марк стоял там» is still the middle of a sentence.
const INSIDE = /[\p{L}\p{N}]\)?(?:,?[ \t]+|[ \t]+[—–][ \t]+)$/u;

// Men whose names end like a woman's. For another «-а» or «-я» beside a man's verb there is a doubt:
// «Шота встал» is a man, «Марка ударил ветер» is not about somebody called «Марка».
const MEN = new Set(('никита илья фома савва лука кузьма данила гаврила добрыня миша саша паша гоша леша алеша гриша тиша яша юра дима '
  + 'тема рома сева слава вова петя ваня костя митя витя федя сеня женя коля толя боря сережа леня степа филя гена жора валера сема '
  + 'кеша антоша андрюша кирюша илюша никитка лева эзра акира джошуа иона микола').split(' '));
// Nobody is «сказал Марка» or «улыбнулся Марка»: beside these verbs a word in «-а» is the one who speaks.
const TELLS = /^(?:сказал|ответил|произнес|прошептал|пробормотал|прошипел|буркнул|выдохнул|крикнул|воскликнул|добавил|заметил|хмыкнул|фыркнул)/u;
// …but these have an object: «Марка боялся весь двор».
const OF_WHOM = /^(?:боял|опасал|стеснял|касал|коснул|держал|слушал|дождал|добил|лишил|хватил)/u;
const plain = value => String(value).toLowerCase().replace(/ё/g, 'е');
const consonantAnd = ending => new RegExp('[бвгджзклмнпрстфхцчшщ]' + ending + '$', 'u');
const ENDS_U = consonantAnd('у'), ENDS_E = consonantAnd('е'), ENDS_UE = /[уюе]$/u, ENDS_A = /[^аоуыэюя][ая]$/u;
// Whether this word may be the subject of this verb: 'yes', 'no', or 'maybe'. A verb of the present tense tells little.
function agrees(word, verb) {
  const name = plain(word), act = plain(verb);
  if (HAPPENS.has(act)) return ENDS_UE.test(name) ? 'no' : 'yes';
  if (!/(?:л|лся|нес)$/u.test(act) || !ENDS_A.test(name) || MEN.has(name) || TELLS.test(act)) return 'yes';
  return act.endsWith('лся') && !OF_WHOM.test(act) ? 'yes' : 'maybe';
}

const HEADER = /^ПОСТ \d+,.*:\s*$/u;
const PHONE = /^Текст на экране телефона — /u;
const APPEARANCE = /^\s*\[\/?ВНЕШНОСТЬ[^\]]*\]/iu;
const HUD = /\[HUD_SUMMARY\]([\s\S]*?)\[\/HUD_SUMMARY\]/gu;

// The people the HUD lists in its summary: «date · time · weather | Марк — кухня; Ада | Одежда: …» (hud-summary.js).
// Without a date, a time and a weather the people come first, so a part alone is people only when it shows
// a place or the clothes of someone: «Снег» alone is the weather.
function hudPeople(text) {
  const people = [];
  for (const [, inner] of text.matchAll(HUD)) {
    const all = inner.split(' | ').map(part => part.trim());
    const dressed = all.find(part => /^Одежда:/u.test(part)) || '';
    const parts = all.filter(part => part && !/^Одежда:/u.test(part));
    const list = parts.length >= 2 ? parts[1] : parts[0] || '';
    const items = list.split('; ').map(item => item.split(' — ')[0].trim());
    if (parts.length < 2 && !list.includes(' — ') && !items.some(name => dressed.includes(name + ': '))) continue;
    // Without the name of the persona the HUD writes «User».
    for (const name of items) if (name !== 'User' && /^[\p{Lu}][\p{L}\p{M}'’-]*(?: [\p{Lu}][\p{L}\p{M}'’-]*){0,2}$/u.test(name)) people.push(name);
  }
  return people;
}

// A title in capitals is not prose: «Анатомия Выбора у Воды». A sentence ends with a stop, a title does not.
function heading(line) {
  const words = line.match(/\p{L}+/gu) || [];
  if (words.length < 2 || /[.!?…»"”]\s*$/u.test(line)) return false;
  return words.filter(word => /^\p{Lu}/u.test(word)).length / words.length >= 0.6;
}

// The prose the people act in: without post headers, phone messages, records, titles and markup.
function prose(scene) {
  return String(scene ?? '').replace(HUD, ' ').split(/\r?\n/u)
    .filter(line => !HEADER.test(line) && !PHONE.test(line) && !APPEARANCE.test(line) && !/^\s*-{3,}\s*$/u.test(line) && !heading(line))
    .join('\n').replace(/[*_~`]+/g, '')
    // Some chats put blank Braille signs or no-break spaces between words.
    .replace(/[\u00a0\u2000-\u200b\u202f\u205f\u2800\u3000]/gu, ' ');
}

/** The names of the people of the posts that the library does not know, in order of their first mention.
 * known: names and aliases of the library. Each found name is in the form the prose used it as a subject. */
export function findNpcNames(scene, known = []) {
  const knownNames = known.map(normalizeCharacterName).filter(Boolean);
  const knownParts = [...new Set(knownNames.flatMap(name => name.includes(' ') ? name.split(' ').filter(part => part.length >= 3) : []))];
  const knownKeys = new Set(known.flatMap(characterNameKeys));
  // In another case, the same name in Latin letters, or a single word of a full name: «Марк» of «Марк Грей».
  // «Лев Грей» is not «Марк Грей», though both are Грей. «Евгения» is not «Евгений»: she acts, so she is named as a name.
  const isKnown = name => characterNameKeys(name).some(key => knownKeys.has(key)) || knownNames.some(other => samePerson(name, other))
    || (!normalizeCharacterName(name).includes(' ') && knownParts.some(part => samePerson(name, part)));
  const text = prose(scene);
  const found = new Map();
  const note = (name, strong, middle) => {
    const key = normalizeCharacterName(name);
    if (!key || NOBODY.has(key) || TITLES.has(key) || key.length < 2) return;
    const row = found.get(key) || { name, strong: false, acts: false, middle: false, own: false, doubts: 0, order: found.size };
    row.strong ||= strong; row.middle ||= middle;
    found.set(key, row);
    return row;
  };
  // The HUD writes every name as a name.
  for (const name of hudPeople(String(scene ?? ''))) { const row = note(name, true, true); if (row) row.own = true; }
  // Every capitalised word, and where it stands.
  const words = [], places = [];
  let title = null;
  for (const match of text.matchAll(NAME)) {
    const word = match[0], at = match.index, after = text.slice(at + word.length, at + word.length + 60);
    // A title stands in front of the name and takes nothing from it: «сказал Доктор Ватсон», «said Captain Hook».
    if (TITLES.has(normalizeCharacterName(word))) { title = { end: at + word.length, before: text.slice(Math.max(0, at - 40), at) }; continue; }
    const titled = title && /^[ \t]+$/u.test(text.slice(title.end, at));
    const before = titled ? title.before : text.slice(Math.max(0, at - 40), at);
    title = null;
    const middle = titled || INSIDE.test(before) && !startsSentence(text, at);
    words.push({ word, middle });
    const wordBefore = before.match(WORD_BEFORE)?.[1]?.toLowerCase().replace(/ё/g, 'е');
    if (!titled && (FROM_PLACE.has(wordBefore) || (INTO_PLACE.has(wordBefore) && /[^aeiouyаеёиоуыэюяьй]$/iu.test(word)))) places.push(word);
    const said = before.match(SAYS_RU)?.[1];
    // «— сказала Лиане», «— ответил Марку»: they are told something. Whoever is really called Данте or Сатору also does something.
    const speaks = !said ? '' : ENDS_E.test(plain(word)) || ENDS_U.test(plain(word)) ? 'no' : agrees(word, said);
    const says = speaks === 'yes' || (!said && SAYS_EN.test(before));
    const spoken = SPOKEN_BEFORE.test(before) && SPOKEN_AFTER.test(after);
    // A Latin word in Russian prose is mostly a brand or a place («костюм Savile Row сидел»): it acts only by an English verb.
    const verb = LATIN.test(word) ? '' : after.match(ACTS_RU)?.[1] || '';
    const agreed = verb && !NOT_ACTS.has(plain(verb)) ? agrees(word, verb) : 'no';
    const acts = LATIN.test(word) ? ACTS_EN.test(after) : agreed === 'yes';
    // Being spoken to is weaker than saying something: «— Привет, …» and «"Hi,"» start the same way.
    const subject = !wordBefore || BEFORE_SUBJECT.has(wordBefore);
    if (says) { const row = note(word, true, middle); if (row && said && TELLS.test(plain(said))) row.own = true; }
    else if (spoken || (acts && subject)) { const row = note(word, false, middle); if (row) { row.acts = true; if (!spoken && /ла(?:сь)?$/u.test(verb)) row.own = true; } }
    else if (speaks === 'maybe' || (agreed === 'maybe' && subject)) { const row = note(word, false, middle); if (row) row.doubts++; }
  }
  const written = new Map();
  for (const word of text.match(/(?<![\p{L}\p{N}-])\p{Ll}[\p{L}\p{M}]*/gu) || []) { const key = plain(word); written.set(key, (written.get(key) || 0) + 1); }
  const inside = new Map(), seen = new Set(words.map(item => plain(item.word))), towns = [...new Set(places)];
  for (const item of words) if (item.middle) inside.set(item.word, (inside.get(item.word) || 0) + 1);
  // «Богданой», «Богданы» are written only of a woman called «Богдана», never of «Богдан».
  const declines = name => ENDS_A.test(plain(name)) && ['ы', 'и', 'ой', 'ей'].some(ending => seen.has(plain(name).slice(0, -1) + ending));
  const baseOf = row => {
    if (row.own || !/^\p{Script=Cyrillic}+$/u.test(row.name)) return '';
    return [...inside.keys(), ...[...found.values()].filter(other => other.strong || other.acts).map(other => other.name)]
      .find(word => word !== row.name && !NOBODY.has(normalizeCharacterName(word)) && isFormOf(row.name, word)) || '';
  };
  const people = [];
  for (const row of found.values()) {
    if (declines(row.name)) row.own = true;
    row.base = baseOf(row);
    // «Марка ударил ветер» once is about Марк. «Шота встал» again and again, or «с Шотой», is about Шота.
    if (!row.strong && !row.acts) row.acts = !row.base && row.doubts > 0 && (row.own || row.doubts > 1);
    if (row.strong) { people.push(row); continue; }
    const key = normalizeCharacterName(row.name);
    // «Большой», «Старый»: hardly a name.
    if (!row.acts || MAYBE_NOBODY.has(key) || /ый$/u.test(key)) continue;
    let capitals = 0;
    for (const [word, count] of inside) if (sameName(word, row.name)) capitals += count;
    // A word that only starts sentences may still be a name, if it has a capital somewhere in the middle.
    if (!row.middle && !capitals) continue;
    // «Они ехали в Бостон. Потом Бостон остался позади»: the town does something, yet it is a place.
    if (isTown(row.name) || towns.some(word => sameName(word, row.name))) continue;
    // The same word is written small more often than with a capital inside a sentence: «Гильдия», «Незнакомка».
    if ((written.get(plain(row.name)) || 0) > capitals) continue;
    people.push(row);
  }
  people.sort((a, b) => a.order - b.order);
  const result = [];
  for (const row of people) {
    // «Тимура» beside «Тимур» is one man, unless she does something herself: «Станислава улыбнулась».
    const name = row.base || row.name;
    // «Тимура» of the posts is «Тимур» of the library, although «Станислава» may be a name of its own.
    if (isKnown(name) || (!row.own && [...knownNames, ...knownParts].some(other => !other.includes(' ') && namePair(name, other) && isFormOf(name, other)))
      || result.some(other => samePerson(other, name))) continue;
    result.push(name);
  }
  return result;
}
