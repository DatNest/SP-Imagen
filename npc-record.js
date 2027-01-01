/** An NPC of a chat becomes a person of the library (Nest's idea, 29.12.2026).
 * The looks come from MAWS when it keeps them, or from the NPC card of the review, or from a request by the posts,
 * or from the player's own hands. Clothes come from the card or the HUD. Pure: no DOM, no network.
 */
import { normalizeCharacterName, characterNameKeys } from './character-identity.js';
import { exactPersonFinder, formsInText, ownNameWords } from './name-forms.js';
import { withoutPictures } from './picture-tags.js';

const text = value => typeof value === 'string' ? value.trim() : '';
const oneLine = value => text(value).replace(/\s*[\r\n]+\s*/g, ' ');

/** Looks and clothes of one card of the review: «Appearance: …», «Clothing: …», or a free text that is the looks. */
export function parseNpcCard(raw) {
  const lines = String(raw ?? '').split(/\r?\n/u);
  let name = '', appearance = [], clothing = [], other = [], into = other;
  for (const line of lines) {
    const header = line.match(/^\s*NPC\s*:\s*(.*)$/iu);
    if (header && !name) { name = header[1].trim(); continue; }
    const looks = line.match(/^\s*(?:Appearance|Внешность)\s*:\s*(.*)$/iu);
    const wear = line.match(/^\s*(?:Clothing|Outfit|Одежда)\s*:\s*(.*)$/iu);
    if (looks) { into = appearance; if (looks[1].trim()) into.push(looks[1].trim()); continue; }
    if (wear) { into = clothing; if (wear[1].trim()) into.push(wear[1].trim()); continue; }
    // Another field of the card («Role: смотритель») ends the clothes: it is no garment. «Hair: long» stays with the looks.
    if (into === clothing && /^\s*\p{L}[\p{L} ]{1,23}:\s/u.test(line + ' ')) into = other;
    if (line.trim()) into.push(line.trim());
  }
  if (!appearance.length && other.length) appearance = other;
  // Tags on several lines stay tags: «girl», «freckles» → «girl, freckles». Prose lines join as prose.
  const join = lines => lines.join(lines.some(line => line.includes(',')) || lines.every(line => !/[.!?]$/u.test(line) && line.split(' ').length < 5) ? ', ' : ' ')
    .replace(/,\s*,/gu, ',');
  return { name, appearance: join(appearance), clothing: join(clothing) };
}

const mawsStore = meta => {
  const store = meta?.maws_engine_universal_v1 ?? meta?.maws_engine_avatar_v1;
  return store && typeof store === 'object' && !Array.isArray(store) ? store : null;
};

/** The people MAWS keeps in this chat, only read: a copy of what it wrote, never its own objects.
 * confirmed: the player added the person to MAWS. A candidate MAWS only offers may have looks a model made up.
 * Anything strange gives nothing: SP then gathers the looks itself. */
export function mawsPeople(meta) {
  try {
    const store = mawsStore(meta);
    if (!store) return { people: [], present: [] };
    const timeline = store.timeline && typeof store.timeline === 'object' ? store.timeline : {};
    const last = Object.keys(timeline).filter(key => /^\d+$/u.test(key)).map(Number).sort((a, b) => b - a)[0];
    const data = last === undefined ? null : timeline[last]?.data;
    const people = [], keys = new Set();
    const add = (row, confirmed) => {
      if (!row || typeof row !== 'object' || row.hidden === true || row.mergedInto) return;
      const name = oneLine(row.name);
      const tags = oneLine(row.fixed);
      const key = normalizeCharacterName(name);
      if (!key || keys.has(key)) return;
      keys.add(key);
      people.push({ name, sourceName: oneLine(row.sourceName), tags, confirmed, role: oneLine(row.short) });
    };
    for (const list of [data?.people, data?.npcs]) if (Array.isArray(list)) for (const row of list) add(row, true);
    const ledger = Array.isArray(store.ledger) ? store.ledger : [];
    const dismissed = new Set(ledger.filter(row => row?.kind === 'npcDismiss')
      .flatMap(row => [row.key, row.person, row.name]).filter(value => typeof value === 'string').map(normalizeCharacterName));
    for (const row of ledger) if (row?.kind === 'npcCandidate'
      && !dismissed.has(normalizeCharacterName(row.person)) && !dismissed.has(normalizeCharacterName(row.name))) add(row, false);
    const present = Array.isArray(data?.scene?.present) ? data.scene.present.map(oneLine).filter(Boolean) : [];
    return { people, present };
  } catch {
    return { people: [], present: [] };
  }
}

/** The MAWS record of this name, by its name or the name the text used. */
export function mawsPerson(meta, name) {
  const keys = new Set(characterNameKeys(name));
  return mawsPeople(meta).people.find(row => [row.name, row.sourceName].some(value => value && characterNameKeys(value).some(key => keys.has(key)))) || null;
}

/** Whether a name is somebody of the library: the name or an alias, exactly, in any spelling of letters. */
export function inLibrary(name, people) {
  const keys = new Set(characterNameKeys(name));
  if (!keys.size) return null;
  for (const [id, entry] of people) {
    for (const value of [entry?.name, entry?.promptName, ...(Array.isArray(entry?.aliases) ? entry.aliases : [])])
      if (typeof value === 'string' && characterNameKeys(value).some(key => keys.has(key))) return id;
  }
  return null;
}

/** Words of the posts that look like another case of a library name and are not its alias yet: one question
 * per person, «Дару, Дарой — это Дара из библиотеки?», with every such word of the scene (a real chat gave up to six
 * forms of one name in four posts). declined: words the player answered «нет» in this chat, as `id|word`. */
// The last answer: the review asks again after every tick and every key of an NPC card, with the same posts.
let lastQuestions = null;
const isWoman = entry => {
  const kind = typeof entry?.subject === 'string' ? entry.subject.trim().toLowerCase() : '';
  return kind ? kind === 'girl' : subjectOf(entry?.base) === 'girl';
};
// A woman's name or surname that ends in a consonant does not change: «Холма» is her father, not «Эстер Холм».
function herForm(word, name) {
  const own = normalizeCharacterName(name).split(' ');
  return normalizeCharacterName(word).split(' ').every(piece => own.includes(piece) || !own.some(base => /[бвгджзклмнпрстфхцчшщй]$/u.test(base) && piece.startsWith(base)));
}

export function formQuestions(scene, people, declined = []) {
  const women = new Set(people.filter(([, entry]) => isWoman(entry)).map(([id]) => id));
  const text = String(scene ?? ''), sign = JSON.stringify([people.map(([id, entry]) => [id, entry?.name, entry?.promptName, entry?.aliases]), declined, [...women]]);
  if (lastQuestions?.text === text && lastQuestions.sign === sign) return lastQuestions.result.map(row => ({ ...row, words: [...row.words] }));
  const no = new Set(declined.map(value => normalizeCharacterName(value)));
  const namesOf = entry => [entry?.name, ...(Array.isArray(entry?.aliases) ? entry.aliases : [])].filter(value => typeof value === 'string' && value.trim());
  // Somebody else of the library with that whole name is that person, not a question: «Яна» beside «Ян».
  const whole = new Map();
  for (const [id, entry] of people) for (const value of [...namesOf(entry), entry?.promptName]) if (typeof value === 'string')
    for (const key of characterNameKeys(value)) if (!whole.has(key)) whole.set(key, id);
  // «Марка» of «Марк Грей» is a question too: the word «Марк» alone already finds him.
  const words = ownNameWords(people.map(([id, entry]) => [id, namesOf(entry)]));
  const result = [], folded = normalizeCharacterName(text);
  // Most of a big library is not in the scene: a name whose first letters are nowhere is not searched for at all.
  // Two letters, one for a short name: «Лев» is «Льва».
  const maybe = name => { const first = normalizeCharacterName(name).split(' ')[0];return Boolean(first) && folded.includes(first.slice(0, first.length > 3 ? 2 : 1)); };
  for (const [id, entry] of people) {
    const names = namesOf(entry);
    const own = new Set(names.map(normalizeCharacterName)), found = [], seen = new Set();
    for (const name of [...names, ...(words.get(id) || [])].filter(maybe)) for (const word of formsInText(text, name)) {
      const key = normalizeCharacterName(word);
      if (own.has(key) || seen.has(key) || no.has(normalizeCharacterName(id + '|' + word))) continue;
      seen.add(key);
      if (characterNameKeys(word).some(other => whole.has(other))) continue;
      if (women.has(id) && !herForm(word, name)) continue;
      found.push(word);
    }
    if (found.length) result.push({ id, name: entry.name, words: found });
  }
  lastQuestions = { text, sign, result };
  return result.map(row => ({ ...row, words: [...row.words] }));
}

/** The request that writes the looks of one NPC: the type, the name tag and the looks, each in its own line.
 * The player's own wishes beat the canon: a time skip makes an adult, ears and a tail are added. */
export function appearanceRequest({ name, fandom = '', wishes = '', posts = '', current = '' }) {
  const parts = [
    'NPC: ' + oneLine(name),
    fandom.trim() ? 'Fandom: ' + oneLine(fandom) + ' (a canon character: use what you know of the canon looks)' : 'Not from a fandom: an original character of this roleplay.',
    wishes.trim() ? 'Player wishes (they override the canon and the posts; an age given here replaces the canon age):\n' + wishes.trim() : '',
    current.trim() ? 'Looks already written by the player (keep what they say, emphasis included, unless a wish changes them; a feature said here and by you is one phrase):\n' + current.trim() : '',
    posts.trim() ? 'Posts where this person appears:\n' + posts.trim() : 'No posts describe this person.'
  ].filter(Boolean);
  return parts.join('\n\n');
}

/** The posts that name this person, whole, newest last. Nothing is cut: the player's limit is the token setting. */
export function postsAbout(chat, name, aliases = []) {
  const names = [name, ...aliases].map(normalizeCharacterName).filter(Boolean);
  if (!names.length || !Array.isArray(chat)) return '';
  const rows = [];
  chat.forEach((message, index) => {
    if (!message || message.is_system) return;
    const body = withoutPictures(message.mes);
    // «Её вера крепла» is no post about Вера: a changed form counts with a capital letter only.
    const forms = exactPersonFinder(body)([name, ...aliases]) || names.some(key => formsInText(body, key).length);
    if (forms) rows.push('ПОСТ ' + (index + 1) + ', ' + oneLine(message.name || '') + ':\n' + body.trim());
  });
  return rows.join('\n\n');
}

/** NPCs of this scene that the library does not know yet, to be offered «В библиотеку».
 * cards: the NPC cards of the review ({name, raw}); maws: what mawsPeople gave; skip: the player and the character card;
 * declined: names the player answered «не надо» in this chat. MAWS people are offered only when its scene has them. */
export function newcomers({ cards = [], maws = { people: [], present: [] }, people = [], skip = [], declined = [] } = {}) {
  const shut = new Set([...skip, ...declined].flatMap(characterNameKeys));
  const result = [];
  const same = (a, b) => characterNameKeys(a).some(key => characterNameKeys(b).includes(key));
  // «Марк» is «Марк Грей» of the library when no one else there has that word; «Смотритель (Онисим)» is «Онисим».
  const words = new Set([...ownNameWords(people.map(([id, entry]) => [id, [entry?.name, ...(Array.isArray(entry?.aliases) ? entry.aliases : [])].filter(value => typeof value === 'string')]))
    .values()].flat().map(normalizeCharacterName));
  const variants = name => { const pair = name.match(/^(.+?)\s+\(([^()]+)\)$/u);return pair ? [name, pair[1].trim(), pair[2].trim()] : [name]; };
  const known = name => !characterNameKeys(name).length || variants(name).some(value => characterNameKeys(value).some(key => shut.has(key))
    || inLibrary(value, people) || words.has(normalizeCharacterName(value)));
  const fromMaws = name => maws.people.find(row => [row.name, row.sourceName].some(value => value && same(value, name))) || null;
  for (const card of cards) {
    const name = oneLine(card?.name);
    if (!name || /^npc$/iu.test(name) || known(name) || result.some(row => same(row.name, name))) continue;
    const looks = parseNpcCard(card.raw), record = fromMaws(name);
    result.push({ name, from: 'card', confirmed: true, tags: record?.tags || '', appearance: looks.appearance, clothing: looks.clothing });
  }
  for (const shown of maws.present || []) {
    const record = fromMaws(shown);
    if (!record || known(record.name) || (record.sourceName && known(record.sourceName))) continue;
    if (result.some(row => same(row.name, record.name) || record.sourceName && same(row.name, record.sourceName))) continue;
    result.push({ name: record.name, from: 'maws', confirmed: record.confirmed, tags: record.tags, appearance: '', clothing: '' });
  }
  return result;
}

/** What the HUD says this person wears now: the newest [HUD_SUMMARY] of the scene, its part «Одежда: Имя: …; Имя2: …». */
export function hudClothes(scene, name) {
  const blocks = [...String(scene || '').matchAll(/\[HUD_SUMMARY\]([\s\S]*?)\[\/HUD_SUMMARY\]/gu)];
  const keys = new Set(characterNameKeys(name));
  if (!keys.size) return '';
  for (const block of blocks.reverse()) {
    const part = block[1].split('|').map(piece => piece.trim()).find(piece => /^Одежда\s*:/u.test(piece));
    if (!part) continue;
    for (const item of part.replace(/^Одежда\s*:\s*/u, '').split(/;\s*/u)) {
      const split = item.indexOf(':');
      if (split < 1) continue;
      // «Онисим (смотритель): coat» is Онисим too.
      const who = item.slice(0, split).trim(), bare = who.replace(/\s*\([^()]*\)\s*$/u, '').trim();
      if ([who, bare].some(value => characterNameKeys(value).some(key => keys.has(key)))) return item.slice(split + 1).trim();
    }
  }
  return '';
}

/** girl / boy for NovelAI from the tags of the looks; nothing when the tags do not say. */
export function subjectOf(tags) {
  const words = String(tags || '').toLowerCase().split(/\s*,\s*/u).map(word => word.replace(/^\d+/u, '').trim())
    // «adult woman», «young man»: the age before the word does not hide it.
    .map(word => word.replace(/^(?:(?:young|adult|old|older|mature|elderly|middle-aged|teen|teenage|little)\s+)+/u, ''));
  const girl = words.some(word => /^(girl|woman|female|lady)$/u.test(word)), boy = words.some(word => /^(boy|man|male)$/u.test(word));
  return girl === boy ? '' : girl ? 'girl' : 'boy';
}

/** Aliases written by the player: by commas or lines, each once, never the name itself. */
export function aliasList(value, name = '') {
  const own = normalizeCharacterName(name), seen = new Set(), list = [];
  for (const part of String(value || '').split(/[,;\r\n]+/u)) {
    const alias = part.trim(), key = normalizeCharacterName(alias);
    if (!key || key === own || seen.has(key)) continue;
    seen.add(key);list.push(alias);
  }
  return list;
}

/** The answer of the model: tags in one line, without a header or quotes. */
export function cleanTags(answer) {
  let value = String(answer ?? '').trim();
  // A thinking model may send its thoughts first; a chatty one a line before the tags and list marks.
  value = value.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/giu, '').trim();
  value = value.replace(/^```[a-z]*\s*|\s*```$/giu, '').trim();
  value = value.replace(/^(?:appearance|tags|внешность)\s*:\s*/iu, '');
  const lines = value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  if (lines.length > 1 && /:$/u.test(lines[0])) lines.shift();
  return lines.map(line => line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/u, '')).filter(Boolean).join(', ').replace(/\s*,\s*(?:,\s*)+/gu, ', ').replace(/^["«]|["»]$/gu, '').trim();
}

/** Parts of the looks by commas; a comma inside {{…}}, (…) or […] does not split. */
export function looksParts(text) {
  const parts = [];let depth = 0, part = '';
  for (const char of String(text ?? '')) {
    if ('{[('.includes(char)) depth++;
    else if ('}])'.includes(char)) depth = Math.max(0, depth - 1);
    if (char === ',' && !depth) { parts.push(part);part = ''; } else part += char;
  }
  parts.push(part);
  return parts.map(value => value.trim()).filter(Boolean);
}

const bare = value => String(value ?? '').replace(/[{}]/gu, '').replace(/_/gu, ' ').replace(/\s+/gu, ' ').trim().toLowerCase();
const typeWord = value => {
  const word = bare(value).replace(/^\d+\s*/u, '');
  return /^(?:girls?|women|woman|female)$/u.test(word) ? 'girl' : /^(?:boys?|men|man|male)$/u.test(word) ? 'boy' : /^others?$/u.test(word) ? 'other' : '';
};
// The «Type:» line may say more than one word: «boy (adult man)».
const typeOfLine = value => {
  const line = bare(value);
  // \b knows no Cyrillic: the Russian words of a model that answers in Russian are looked for apart.
  return /\b(?:girl|woman|female)\b|девушк|женщин|девочк/u.test(line) ? 'girl' : /\b(?:boy|man|male)\b|парень|парн[яюе]|мужчин|мальчик/u.test(line) ? 'boy'
    : /\bother\b|друго[ей]/u.test(line) ? 'other' : '';
};

const braces = value => (String(value).match(/[{}]/gu) || []).length;

/**
 * The looks without what has fields of its own (Nest, 29.12.2026): «1boy» and «boy» go into the type, the name
 * and the name tag are said by the card, so they are not written twice in the prompt. The fandom stays: it is the
 * copyright tag of a canon character, and the library has no field of its own for it.
 * A phrase written twice stays once, the stressed one of the two. Every {{stress}} stays (Sasha, 29.12.2026):
 * the player takes off what is too much, the code does not.
 */
export function tidyLooks(looks, { names = [] } = {}) {
  const own = new Set(names.map(bare).filter(Boolean));
  const place = new Map(), kept = [];let type = '';
  for (const part of looksParts(looks)) {
    const kind = typeWord(part);
    if (kind) { type ||= kind;continue; }
    const key = bare(part);
    if (!key || key === 'solo' || own.has(key)) continue;
    if (place.has(key)) {
      // «grey eyes, {{grey eyes}}»: the stress is the meaning of the second one.
      const at = place.get(key);
      if (braces(part) > braces(kept[at])) kept[at] = part;
      continue;
    }
    place.set(key, kept.length);kept.push(part);
  }
  return { looks: kept.join(', '), type };
}

/**
 * The answer of the model by fields: «Type:», «Name tag:» and «Looks:» lines.
 * An answer without them (a prompt the player wrote over) is all looks.
 * → { subject: 'girl' | 'boy' | 'other' | '', promptName, looks }
 */
export function parseLooks(answer, { name = '', aliases = [], canon = true } = {}) {
  const text = String(answer ?? '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/giu, '').replace(/^\s*```[a-z]*\s*|\s*```\s*$/giu, '').trim();
  const got = { type: null, tag: null, looks: null }, rest = [];let into = null;
  for (const line of text.split(/\r?\n/u)) {
    // A model that answers in Russian may say the labels in Russian too.
    const label = line.match(/^\s*[*_•-]*\s*(type|name\s*tag|looks|appearance|тип|тег\s+имени|имя\s+для\s+промпта|внешность)\s*[*_]*\s*:\s*[*_]*\s*(.*)$/iu);
    if (label) {
      into = /^(?:type|тип)$/iu.test(label[1]) ? 'type' : /^(?:name|тег|имя)/iu.test(label[1]) ? 'tag' : 'looks';
      got[into] = got[into] === null ? label[2] : got[into] + '\n' + label[2];
      continue;
    }
    if (into === 'looks') got.looks += '\n' + line;
    else if (into && line.trim()) rest.push(line);
  }
  // «Type:» and «Name tag:» given and the looks below them without their label: those lines are the looks.
  const said = got.looks === null ? (into ? rest.join('\n') : text) : got.looks.trim() ? got.looks : rest.join('\n');
  let tag = String(got.tag ?? '').trim().replace(/^["«']|["»']$/gu, '').replace(/_/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (/^(?:none|no|n\/?a|empty|-+|—|original|original character)$/iu.test(tag)) tag = '';
  // An original character has no tag of a canon: the card says its name. The tag the model gave is still out of the looks.
  const named = tag;
  if (!canon || (tag && bare(tag) === bare(name))) tag = '';
  const tidy = tidyLooks(cleanTags(said), { names: [name, ...aliases, named] });
  const subject = typeOfLine(got.type ?? '') || tidy.type || subjectOf(tidy.looks);
  return { subject, promptName: tag, looks: tidy.looks };
}
