/** Finds the people of the posts who are not in the library, without a request to a model.
 * A capitalised word is a person only when the prose treats it as one: it does something
 * («Марк улыбнулся», «Mark smiled»), says something («— Привет, — сказал Марк»), is spoken to
 * («— Марк, подожди») or is listed as present by the HUD. A word that acts or is spoken to also needs
 * a capital in the middle of some sentence («Дверь открылась» and «— Привет, …» start sentences only),
 * and no preposition before it («В Бостоне шёл снег»).
 * Phone messages are left out: the one who writes is not in the room.
 * Pure: no DOM, no network.
 */
import { normalizeCharacterName, characterNameKeys } from './character-identity.js';
import { sameName, samePerson, startsSentence, TITLES } from './name-forms.js';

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
  + 'август сентябрь октябрь ноябрь декабрь').split(' '));

// Somebody does something right after the name: a verb, maybe after a word or two. One person, so the verb is
// singular: «Регенты молчали» and «Уши горели» are not one person.
const ACTS_RU = /^[ \t]+(?:(?:[а-яё]+о|[а-яё]{2,}(?:ча|ясь|аясь|вшись|нув)|не|уже|снова|опять|тоже|же|вдруг|лишь|только|всё|все|ещё|еще|сразу|наконец)[ \t]+){0,2}[а-яё]{2,}(?:л|ла|ло|лся|лась|лось|нес|нёс|ет|ёт|ит|ется|ётся|ится)(?![\p{L}\p{N}])/u;
const ACTS_EN = /^[ \t]+(?:[a-z]+ly[ \t]+)?(?:[a-z]{2,}ed|said|says|asks|smiles|nods|looks|turns|laughs|whispers|sighs|grins|walks|steps|leans|shrugs|frowns|sits|stands|stood|sat|took|takes|gave|gives|came|comes|went|goes|felt|feels|knew|knows|saw|sees|ran|runs|held|holds|told|tells|thought|thinks|began|begins|stays|waits|reaches|pulls|pushes|grabs|puts|lets)(?![\p{L}\p{N}])/u;
// Somebody says something: «— Привет, — сказал Марк», «"Hi," said Mark».
const SAYS_RU = /[—–][ \t]*(?:[а-яё]+о[ \t]+)?[а-яё]{2,}(?:л|ла|ло|лся|лась|нес|нёс)[ \t]+$/u;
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
    const row = found.get(key) || { name, strong: false, acts: false, middle: false, order: found.size };
    row.strong ||= strong; row.middle ||= middle;
    found.set(key, row);
    return row;
  };
  for (const name of hudPeople(String(scene ?? ''))) note(name, true, true);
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
    const middle = titled || !startsSentence(text, at);
    words.push({ word, middle });
    const wordBefore = before.match(WORD_BEFORE)?.[1]?.toLowerCase().replace(/ё/g, 'е');
    if (!titled && (FROM_PLACE.has(wordBefore) || (INTO_PLACE.has(wordBefore) && /[^aeiouyаеёиоуыэюяьй]$/iu.test(word)))) places.push(word);
    const says = SAYS_RU.test(before) || SAYS_EN.test(before);
    const spoken = SPOKEN_BEFORE.test(before) && SPOKEN_AFTER.test(after);
    // A Latin word in Russian prose is mostly a brand or a place («костюм Savile Row сидел»): it acts only by an English verb.
    const acts = LATIN.test(word) ? ACTS_EN.test(after) : ACTS_RU.test(after);
    // Being spoken to is weaker than saying something: «— Привет, …» and «"Hi,"» start the same way.
    const subject = !wordBefore || BEFORE_SUBJECT.has(wordBefore);
    if (says) note(word, true, middle);
    else if (spoken || (acts && subject)) { const row = note(word, false, middle); if (row) row.acts = true; }
  }
  for (const row of found.values()) {
    // A word that only starts sentences may still be a name, if it has a capital somewhere in the middle.
    if (!row.strong && !row.middle) row.middle = words.some(item => item.middle && sameName(item.word, row.name));
    // «Они ехали в Бостон. Потом Бостон остался позади»: the town does something, yet it is a place.
    row.place = !row.strong && places.some(word => sameName(word, row.name));
  }
  const people = [...found.values()].filter(row => row.strong || (row.acts && row.middle && !row.place)).sort((a, b) => a.order - b.order);
  const result = [];
  for (const row of people) {
    if (isKnown(row.name) || result.some(name => samePerson(name, row.name))) continue;
    result.push(row.name);
  }
  return result;
}
