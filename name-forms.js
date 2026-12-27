/** A name in Russian prose changes its ending: «Марк» is also «Марка», «Марку», «Марком», «Марке».
 * The name is still matched whole: «Марк» never finds «Маркиз», «Ада» never finds «Адам».
 * A changed ending counts only with a capital letter in the middle of a sentence, so «марка» and «веры»
 * stay ordinary words, and so does «Веру в чудо она потеряла», where the capital only starts the sentence.
 * The name exactly as written is found in any case, as before.
 * Pure: no DOM, no network.
 */
import { normalizeCharacterName } from './character-identity.js';

const CONSONANT = 'бвгджзклмнпрстфхцчшщ';
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Like normalizeCharacterName, but the capital letters and the stops stay.
const fold = value => String(value ?? '').normalize('NFKC').replace(/ё/g, 'е').replace(/Ё/g, 'Е');
const foldKeepingCase = value => fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
const capital = char => Boolean(char) && char !== char.toLowerCase();

// The changed forms of one word of a name, as a piece of a regular expression, or null.
function wordForms(word) {
  // Latin, mixed, short and indeclinable names (Нико, Зое) have no other forms.
  if (!/^[а-я]+$/u.test(word) || word.length < 3) return null;
  const last = word.at(-1), stem = word.slice(0, -1);
  if (last === 'а' || last === 'я') return escape(stem) + '(?:а|я|ы|и|е|у|ю|ой|ою|ей|ею)';
  if (last === 'й') return escape(stem) + '(?:й|я|ю|ем|е|и)';
  if (last === 'ь') return escape(stem) + '(?:ь|я|ю|ем|е|и|ью)';
  if (!CONSONANT.includes(last)) return null;
  // A vowel that drops out: Лев → Льва, Ратмел → Ратмла.
  const stems = [word];
  if (word === 'лев') stems.push('льв');
  else if (word.length >= 5 && word.endsWith('ел')) stems.push(word.slice(0, -2) + 'л');
  return '(?:' + stems.map(value => escape(value) + '(?:а|у|ом|ем|е)').join('|') + ')';
}

// The pieces of every word of a folded name, or null when no word of it changes. Built once for each name:
// the same names are compared many times while the review opens. Only a cache: it forgets everything when it grows big.
const formsCache = new Map();
function formsOf(key) {
  if (!key) return null;
  if (!formsCache.has(key)) {
    if (formsCache.size > 5000) formsCache.clear();
    const words = key.split(' ');
    const pieces = words.map(word => wordForms(word) || escape(word));
    const changes = pieces.some((piece, index) => piece !== escape(words[index]));
    // Words of a folded name are split by single spaces, as in a folded text.
    formsCache.set(key, changes ? { pieces, test: new RegExp('(?:^| )(?:' + pieces.join(' ') + ')(?= |$)', 'iu') } : null);
  }
  return formsCache.get(key);
}

/** The regular expression of the changed forms of a name in a folded text, or null when it has none. Case is ignored. */
export function namePattern(name) {
  const forms = formsOf(normalizeCharacterName(name));
  return forms ? new RegExp('(?:^| )(' + forms.pieces.join(' ') + ')(?= |$)', 'giu') : null;
}

/** Whether the word at this place of the text starts a sentence or a heading. It is in the middle of one only
 * when a word or a comma is before it, maybe past quotes, dashes and the marks of italics. */
export function startsSentence(text, index) {
  for (let i = index - 1; i >= 0; i--) {
    const char = text[i];
    if (char === '\n') return true;
    if (/[ \t«»"“”„'’)\]—–\-*_~`\u00a0\u2000-\u200b\u202f\u205f\u2800\u3000]/u.test(char)) continue;
    return !/[\p{L}\p{N},]/u.test(char);
  }
  return true;
}

// The places of the words of a name in the raw text, so that the stops before them stay visible.
const rawPattern = pieces => new RegExp('(?<![\\p{L}\\p{N}])(' + pieces.join('[^\\p{L}\\p{N}]+') + ')(?![\\p{L}\\p{N}])', 'giu');

/** Finds names in one text. The text is folded once, however many names are asked about.
 * skip: words that are somebody else in this text, such as «Евгения» found acting while «Евгений» is asked about. */
export function nameFinder(text, skip = []) {
  const lower = ' ' + normalizeCharacterName(text) + ' ', raw = fold(text);
  const skipped = new Set(skip.map(normalizeCharacterName).filter(Boolean));
  const cache = new Map();
  const find = key => {
    if (lower.includes(' ' + key + ' ')) return true;
    const forms = formsOf(key);
    if (!forms) return false;
    for (const match of raw.matchAll(rawPattern(forms.pieces)))
      if (capital(match[1][0]) && !startsSentence(raw, match.index) && !skipped.has(normalizeCharacterName(match[1]))) return true;
    return false;
  };
  return name => {
    const key = normalizeCharacterName(name);
    if (!key) return false;
    if (!cache.has(key)) cache.set(key, find(key));
    return cache.get(key);
  };
}

/** Whether a name occurs in the text in any of its forms. */
export const nameInText = (text, name) => nameFinder(text)(name);

/** Whether the word is this single name in another case: «Тимура» of «Тимур», «Аду» of «Ада». Not the name itself. */
export function isFormOf(word, name) {
  const key = normalizeCharacterName(word), base = normalizeCharacterName(name);
  if (!key || key === base || base.includes(' ')) return false;
  return !key.includes(' ') && formsOf(base)?.test.test(key) === true;
}

/** Titles that stand beside a name and tell nothing about the person. */
export const TITLES = new Set(('мисс миссис мистер леди лорд сэр доктор профессор капитан господин госпожа мадам месье мадемуазель '
  + 'принц принцесса король королева граф графиня князь княгиня княжна герцог герцогиня барон баронесса император императрица '
  + 'царь царица агент детектив инспектор офицер шериф лейтенант сержант майор полковник генерал командир комиссар отец '
  + 'mr mrs ms miss mister lady lord sir dr doctor professor captain madam madame monsieur prince princess king queen duke '
  + 'duchess count countess baron baroness emperor empress agent detective inspector officer sheriff lieutenant sergeant major '
  + 'colonel general commander father').split(' '));

/** The single words that point to one person of the library: «Марк» and «Грей» of «Марк Грей».
 * A word shared by two people (a family name, two namesakes) points to nobody.
 * @param {Array<[string, string[]]>} people id and every name of a person
 * @returns {Map<string, string[]>} id → its own words, written as in the library */
export function ownNameWords(people) {
  const whole = new Set(), owners = new Map();
  for (const [, names] of people) for (const name of names) {
    const key = normalizeCharacterName(name);
    if (key) whole.add(key);
  }
  for (const [id, names] of people) for (const name of names) {
    const words = foldKeepingCase(name).split(' ');
    if (words.length < 2) continue;
    for (const word of words) {
      const key = normalizeCharacterName(word);
      if (key.length < 3 || TITLES.has(key) || !capital(word[0])) continue;
      if (!owners.has(key)) owners.set(key, { word, ids: new Set() });
      owners.get(key).ids.add(id);
    }
  }
  const result = new Map();
  for (const [key, { word, ids }] of owners) {
    // «Ада» of «Ада Грей» is no word of her own when «Ада» is somebody else's whole name.
    if (ids.size !== 1) continue;
    const [id] = ids;
    if (whole.has(key)) continue;
    if (!result.has(id)) result.set(id, []);
    result.get(id).push(word);
  }
  return result;
}

/** Finds a single word of a name in the text, only written with a capital letter, in any of its forms.
 * A changed form counts in the middle of a sentence only. skip: as in nameFinder. */
export function wordFinder(text, skip = []) {
  const raw = fold(text);
  const skipped = new Set(skip.map(normalizeCharacterName).filter(Boolean));
  const cache = new Map();
  return word => {
    const key = normalizeCharacterName(word);
    if (!key || key.includes(' ')) return false;
    if (!cache.has(key)) {
      const forms = wordForms(key);
      cache.set(key, [...raw.matchAll(rawPattern([forms ? '(?:' + escape(key) + '|' + forms + ')' : escape(key)]))].some(match => {
        const found = normalizeCharacterName(match[1]);
        return capital(match[1][0]) && !skipped.has(found) && (found === key || !startsSentence(raw, match.index));
      }));
    }
    return cache.get(key);
  };
}

// Whether the whole of one folded name, in some form, is a part of the other.
const within = (part, whole) => (' ' + whole + ' ').includes(' ' + part + ' ') || formsOf(part)?.test.test(whole) === true;

/** Whether two spellings name one person: the same name in another case («Марка» and «Марк»),
 * or one of them is a part of the other («Марк» and «Марк Грей»). Case is ignored. For a name found in prose. */
export function sameName(a, b) {
  const left = normalizeCharacterName(a), right = normalizeCharacterName(b);
  if (!left || !right) return false;
  return within(left, right) || within(right, left);
}

// «Станислава» is a case of «Станислав» in prose, and also a name of its own: «Евгения» and «Евгений», «Яна» and «Ян».
function pairOfWords(a, b) {
  if (a.length === b.length) return (a.at(-1) === 'й' && b === a.slice(0, -1) + 'я') || (b.at(-1) === 'й' && a === b.slice(0, -1) + 'я');
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return long === short + 'а' && CONSONANT.includes(short.at(-1));
}

/** Whether a word of one name and a word of the other are a man's and a woman's name: «Евгений» and «Евгения». */
export function namePair(a, b) {
  const left = normalizeCharacterName(a).split(' '), right = normalizeCharacterName(b).split(' ');
  return left.some(word => word && right.some(other => other && pairOfWords(word, other)));
}

/** Whether two names, both written as names and not as words of prose, name one person.
 * Like sameName, but «Евгения» is not «Евгений» and «Станислава» is not «Станислав». */
export const samePerson = (a, b) => !namePair(a, b) && sameName(a, b);
