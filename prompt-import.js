// Ready-made picture prompts of the ExtBlocks extension -> custom director profiles.
// Read only and pure: no DOM, no network, no SillyTavern globals. The prompt itself is never rewritten.
import { CUSTOM_PROFILE_TRANSFER_FORMAT, isStructuredDirectorPrompt } from './profiles.js';
import { NSFW_AREAS, guessNsfwAreas } from './appearance-mode-state.js';

export const EXTBLOCKS_KEY = 'ExtBlocks';
const MAX_BLOCKS = 50;

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) ? value : [];
const string = value => typeof value === 'string' ? value : '';
const squeeze = value => string(value).replace(/\s+/g, ' ').trim();

/* ---------- Macros a profile may use ---------- */

// Reading only: macros that change something ({{setvar}}, {{input}}…) are never passed on.
const MACRO = /\{\{\s*(?:user|char|charIfNotGroup|group|persona|description|personality|scenario|mesExamples|date|time|weekday|(?:getvar|getglobalvar|random|pick|roll)(?:::|:| )[^{}]*)\s*\}\}/gi;
const ANY_MACRO = /\{\{[^{}]{1,200}\}\}/g;

/** The same words ExtBlocks filled in: {{user}}, {{persona}}, {{description}}… Unknown ones stay as written. */
export function fillPromptMacros(text, resolve) {
    // {{// a note}} is a remark of the author: SillyTavern drops it too.
    return string(text).replace(/\{\{\s*\/\/[^{}]*\}\}/g, '').replace(MACRO, macro => {
        try { const value = resolve(macro); return typeof value === 'string' && value !== macro ? value : ''; }
        catch { return ''; }
    });
}
const foreignMacros = text => [...new Set((string(text).replace(MACRO, '').match(ANY_MACRO) || []).filter(macro => !/^\{\{\s*\/\//.test(macro)))];

/* ---------- People described right inside a prompt ---------- */

const TRAITS = [
    /\bhair(?:ed)?\b|\bblond|\bbrunett?e\b|волос|блондин|брюнет|шатен/i, /\beyes?\b|\beyed\b|глаз/i, /\bskin(?:ned)?\b|\bcomplexion\b|\bfreckle|кож[аиуе]|веснуш/i,
    /\btall\b|\bheight\b|\bslim\b|\bslender\b|\bmuscular\b|\bbuild\b|\bshoulders?\b|\bwaist\b|\bpetite\b|\d\s?cm\b|\d\s?см|рост|телослож|строен|худ[оа]|мускул/i,
    /\bface\b|\bjaw|\bcheekbones?\b|\blips\b|\bnose\b|лицо|скул|губ[ыа]|(?:^|[^а-яё])нос(?![а-яё])/i,
    /\b[1-9]?(?:girl|boy)s?\b|\b(?:fe)?male\b|\b(?:wo)?man\b|девушк|женщин|мужчин|парень/i,
];
const NOT_A_NAME = /\b(?:hair|eyes?|skin|face|body|appearance|characters?|cloth(?:es|ing)|outfits?|panels?|scenes?|style|text|output|rules?|examples?|samples?|format|notes?|important|dialogue|base|sections?|identity|camera|light(?:ing)?|background|pose|anatomy|tags?|prompt|image|step|negative|warning|expression|choose|anchor|n?sfw|good|bad|wrong|right|correct|incorrect|before|after|input|result|goal|task|age|height|weight|gender|sex|race|species|build|figure|features?|details?|quality|masterpiece|absurdres|highres|solo|wom[ae]n|m[ae]n|girls?|boys?|females?|males?|people|person|mood|palette|colou?rs?|composition|setting|location|medium|technique|textures?|focus|art(?:ist|work)?|anime|realistic|photo\w*|cinematic|beautiful|ultra|general)\b|(?:^|[^а-яё])(?:возраст|рост|вес|пол|раса|телосложение|фигура|цвет|общее|люди)(?![а-яё])|качеств|детал|описани|женщин|мужчин|девушк|внешност|персонаж|пример|важно|стил[ьяе]|одежд|волос|глаза|правил|формат|сцен|панел|поза|(?:^|[^а-яё])(?:фон|оос|тело|лицо|текст)(?![а-яё])/iu;
/** A line below the looks that tells the artist what to do. It is not about one person. */
const RULE = /\b(?:must|should|always|never|ensure|make sure|do not|don't|every|characters|panels?|speech|bubbles?|captions?|images?|pictures?|scenes?|shots?|frames?)\b|должн|всегда|никогда|кажд(?:ый|ая|ое|ом|ой)|нельзя|обязательно|персонаж|панел|кадр|сцен|картинк/iu;
const ORDER = /^(?:keep|use|describe|never|do not|don't|always|start|every|each|write|add|avoid|preserve|if|when|make|for|include|select|must|should|пиши|опиши|используй|всегда|никогда|добавляй|если|не)(?![\p{L}])/iu;
/** «WARNING:», «PALETTE:» — a word in capitals is a heading unless the text says who it is. */
const shouted = name => /\p{Lu}{3}/u.test(name) && name === name.toUpperCase();
const NAME = /^\p{L}[\p{L}\p{M}'’.\-]*(?: [\p{L}\p{M}'’.\-]+){0,4}$/u;

function personName(value) {
    const raw = squeeze(value).replace(/^[*_#\-•\s]+|[*_\s]+$/g, '');
    const inner = raw.match(/^(.+?)\s*\(([^()]{1,120})\)$/u);
    const parts = [...(inner ? [inner[1]] : [raw])].flatMap(part => part.split(/\s*[/|]\s*/)).concat(inner ? inner[2].split(/\s*[,/;|]\s*/) : []).map(squeeze).filter(Boolean);
    const [name, ...others] = parts;
    if (!name || name.length > 60 || !NAME.test(name) || !/^\p{Lu}/u.test(name) || NOT_A_NAME.test(name)) return null;
    const aliases = [];
    for (const other of others) if (other.length <= 60 && NAME.test(other) && !NOT_A_NAME.test(other) && other.toLowerCase() !== name.toLowerCase() && !aliases.includes(other)) aliases.push(other);
    return { name, aliases };
}
function looksLikeLooks(text) {
    if (text.length < 25 || ORDER.test(text) || (text.match(/[,;]/g) || []).length < 3) return false;
    const words = text.replace(/_/g, ' ');
    return TRAITS.filter(trait => trait.test(words)).length >= 2;
}
const COUNT = /(?:^|[\s,])1(?:girl|boy|other)\b/i;
function subjectOf(text) {
    const at = pattern => { const found = text.search(pattern); return found < 0 ? Infinity : found; };
    const girl = at(/\b1?girl\b|\bfemale\b|\bwoman\b|девушк|женщин/i), boy = at(/\b1?boy\b|\bmale\b|\bman\b|мужчин|парень/i);
    return girl === boy ? 'other' : girl < boy ? 'girl' : 'boy';
}
// «[Nora] 1girl, …», «Nora 1girl, …», «**Nora**: 1girl, …», «Nora (Норочка) — …», «Name: Nora», «### Nora». The text may continue on the next lines.
const HEADS = [
    /^[ \t]*\[([^\[\]\r\n:{}]{1,140})\][ \t]*[:—–-]?[ \t]*/u,
    /^[ \t]*(?:[-*•][ \t]+)?(?:character[ \t]+)?(?:name|имя)[ \t]*[:=][ \t]*([^\r\n:,;{}]{1,140})(?=[ \t]*(?:\r?$))/iu,
    /^[ \t]*#{1,6}[ \t]+([^\r\n:{}]{1,140}?)[ \t]*:?(?=[ \t]*(?:\r?$))/u,
    /^[ \t]*(?:\*\*|__)([^\r\n:*_{}]{1,140}?):?(?:\*\*|__)[ \t]*:?(?=[ \t]*(?:\r?$))/u,
    /^[ \t]*(?:[-•][ \t]+|\d{1,2}[.)][ \t]+)?(?:\*\*|__)?([\p{L}][^\r\n:,;.{}\[\]*()]{0,80}?(?:[ \t]*\([^()\r\n:]{1,120}\))?)(?:\*\*|__)?[ \t]*(?::(?:\*\*|__)?|[ \t][—–-][ \t])[ \t]*/u,
    /^[ \t]*(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,2})[ \t]*,?[ \t]+(?=(?:[\w.-]+[ \t]*,[ \t]*)?1(?:girl|boy|other)\b)/u,
];
function headOf(line) {
    // A name stands at the very beginning: a long line of spaces must not slow the search down.
    const start = line.slice(0, 400);
    for (const [index, pattern] of HEADS.entries()) {
        const match = start.match(pattern), person = match && personName(match[1]);
        // «Nora: …» looks like any other heading: such a person has to be confirmed unless the text says who it is.
        if (person) return { ...person, length: match[0].length, plain: index === PLAIN_HEAD };
    }
    return null;
}
const PLAIN_HEAD = 4;

// «Label: …» lines under a name. Looks belong to the person, clothes go to the outfit of the card, any other label ends the piece.
const LABEL = /^(?:\*\*|__)?([\p{L}][\p{L} /]{1,40}?)(?:\*\*|__)?[ \t]*[:=](?:\*\*|__)?[ \t]*/u;
const LOOKS_LABEL = /^(?:appearance|looks?|description|gender|sex|внешность|описание|пол)$/iu;
const TRAIT_LABEL = /^(?:hair(?:style| colou?r)?|eyes?(?: colou?r)?|skin(?: tone)?|face|body(?: type)?|build|figure|physique|height|weight|age|race|species|ethnicity|features?|distinctive features?|marks?|scars?|tattoos?|chest|breasts?|волосы|причёска|прическа|глаза|кожа|лицо|тело|телосложение|фигура|рост|вес|возраст|раса|особенности|приметы|шрамы|тату|татуировки|грудь)$/iu;
const OUTFIT_LABEL = /^(?:outfits?|cloth(?:es|ing)|wears?|wearing|attire|одежда|наряд)$/iu;

/**
 * People whose looks are written into the prompt.
 * @returns {{name:string,aliases:string[],subject:'girl'|'boy'|'other',description:string,outfit:string,sure:boolean,start:number,end:number}[]}
 * start/end cover the whole piece in the original text. sure: false — it may be a heading, let the person decide.
 */
export function promptPeople(value) {
    const text = string(value), lines = [], people = [], seen = new Set();
    for (let start = 0; start <= text.length;) {
        const stop = text.indexOf('\n', start), end = stop < 0 ? text.length : stop;
        lines.push({ start, end, text: text.slice(start, end) });
        if (stop < 0) break;
        start = stop + 1;
    }
    for (let i = 0; i < lines.length; i++) {
        const head = headOf(lines[i].text);
        if (!head) continue;
        const bullet = /^\s*[-*•]\s+/, pieces = [], outfit = [];
        // false — the line is not about this person and stays in the prompt, together with everything below it.
        const take = (value, first) => {
            const line = value.replace(bullet, '').trim(), label = line.match(LABEL), body = label ? line.slice(label[0].length).trim() : '';
            if (label && LOOKS_LABEL.test(label[1])) { if (body) pieces.push(/^(?:gender|sex|пол)$/iu.test(label[1]) ? body.replace(/[,;]?$/, ',') : body); return true; }
            if (label && OUTFIT_LABEL.test(label[1])) { if (body) outfit.push(body); return true; }
            if (label && TRAIT_LABEL.test(label[1])) { if (body) pieces.push(line.replace(/\*\*|__/g, '').replace(/[,;]?$/, ',')); return true; }
            if (label && !first || ORDER.test(line) || !first && RULE.test(line)) return first && !line;
            // Without a label only an unfinished list or a line about looks goes on.
            if (!first && pieces.length && !/,$/.test(pieces.at(-1)) && !TRAITS.some(trait => trait.test(line.replace(/_/g, ' ')))) return false;
            if (line) pieces.push(line);
            return true;
        };
        const own = lines[i].text.slice(head.length);
        if (own.trim() && !take(own, true)) continue;
        let last = i;
        for (let next = i + 1; next < lines.length; next++) {
            const line = lines[next].text.trim();
            // One empty line may separate a name from the looks.
            if (!line && next === i + 1 && !own.trim()) continue;
            if (!line || /^[<[#`|]/.test(line) || /^[-=_*~]{3,}$/.test(line) || headOf(lines[next].text) || !take(line, false)) break;
            last = next;
        }
        const description = squeeze(pieces.join(' ')).replace(/,$/, '');
        // Two people in one line cannot be told apart safely: they stay in the prompt.
        if ([...description.matchAll(/\[([^\[\]]{1,60})\]/g)].some(match => personName(match[1]))) continue;
        const key = head.name.toLowerCase();
        if (!looksLikeLooks(description) || seen.has(key)) continue;
        if (shouted(head.name) && !/^\s*\[/.test(lines[i].text) && !COUNT.test(description)) continue;
        seen.add(key);
        const sure = !head.plain || COUNT.test(description) || subjectOf(description) !== 'other' || TRAITS.at(-1).test(description);
        people.push({ name: head.name, aliases: head.aliases, subject: subjectOf(description), description, outfit: squeeze(outfit.join(', ')), sure, start: lines[i].start, end: lines[last].end });
        i = last;
    }
    return people;
}

// Parts that must not show through the clothes of an ordinary picture. Size and shape of the figure stay in the main description.
const INTIMATE = /\b(?:nipples?|areol(?:a|ae|as)|labia|labium|vulva|vulvar|clit(?:oris)?|pubic|genitals?|genitalia|pussy|vagina|vaginal|penis|cock|dick|glans|foreskin|testicles?|scrotum|anus|anal|asshole)\b|соск|ареол|вульв|половы[ех]|лобк|клитор|влагалищ|(?:^|[^а-яё])член(?![а-яё]{3})|мошонк|анус/i;
const YOUNG = new RegExp([
    String.raw`\b(?:child(?:ish|like)?|kid|toddler|teen(?:s|age|aged|ager)?|preteen|minor(?!\s+(?:scar|wound|injur|detail|freckle|burn|wrinkle|imperfection))|underage|loli|shota|schoolgirl|schoolboy|(?:high|middle|elementary|primary)[ -]?school(?:er)?(?![ -]*(?:teachers?|principal|coach|nurse|counsell?or|graduate|diploma)\b))\b`,
    String.raw`\bage[ds]?\s*[:=]?\s*(?:\d|1[0-7])\b(?![.,]?\d)`, String.raw`возраст[^\d]{0,4}(?:\d|1[0-7])(?!\d)`,
    String.raw`(?:^|[^\d.,])(?:\d|1[0-7])[ -]?(?:years?[ -]old|y\.?\/?o\b|лет(?![а-яё])|летн|года?(?![а-яё]))`,
    String.raw`\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[ -]years?[ -]old`,
    String.raw`(?:^|[^а-яё])(?:пят|шест|сем|восьм|восем|девят|десят|одиннадцат|двенадцат|тринадцат|четырнадцат|пятнадцат|шестнадцат|семнадцат)[а-яё]{0,2}[ -]?(?:лет|год)`,
    String.raw`реб[её]н|подрост|лолит|шот[аы](?![а-яё])|школьни`,
].join('|'), 'i');
/** «twenty-six», «двадцать шесть» end with a small number: the whole number counts. */
const GROWN = /\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -][a-z]+|(?:двадцат|тридцат|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят)[а-яё]{0,2}[ -][а-яё]+/gi;
// The past of a grown-up: «since her teenage years», «as a child», «с 15 лет», «с подросткового возраста». It says nothing about the age now.
// It is left out only when the text itself says the person is grown: a description with no age keeps every hint of youth.
const SMALL_EN = String.raw`(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)`;
const SMALL_RU = String.raw`(?:\d{1,2}(?:-?(?:ти|и|х))?|(?:пят|шест|сем|восьм|восем|девят|десят|одиннадцат|двенадцат|тринадцат|четырнадцат|пятнадцат|шестнадцат|семнадцат)[а-яё]{0,2})`;
const YOUTH_EN = String.raw`(?:teen(?:age)?[ -]?years|teens|teenhood|adolescence|childhood|(?:high|middle|elementary|primary)?[ -]?school[ -]?(?:days|years)|(?:high|middle|elementary|primary)[ -]?school)`;
const PAST = new RegExp([
    // «In her teens» may be now: only «since», «during» and the like are surely the past.
    String.raw`\b(?:ever\s+since|since|from|during|throughout|back\s+in)\s+(?:(?:her|his|their|my|our|the|its)\s+)?(?:(?:early|late|own)\s+)?${YOUTH_EN}\b`,
    String.raw`\bin\s+(?:her|his|their|my|our)\s+childhood\b`,
    String.raw`\b(?:as|when\s+(?:she|he|they|i|we)\s+(?:was|were))\s+(?:an?\s+)?(?:(?:little|young|small)\s+)?(?:teen(?:ager)?|child|kid|minor|schoolgirl|schoolboy|preteen|toddler)\b`,
    String.raw`\b(?:since|when|until|till|before|after)\s+(?:she|he|they|i|we)\s+(?:was|were|turned)\s+${SMALL_EN}(?:[ -]years?[ -]old)?\b`,
    String.raw`\b(?:since|from|at|until|till|before|after|by)\s+(?:the\s+)?age(?:\s+of)?\s+${SMALL_EN}\b`,
    String.raw`(?:^|[^а-яё])(?:с|со|до|после|в|начиная\s+с)\s+${SMALL_RU}[ -]?(?:лет|года?)(?![а-яё])`,
    String.raw`(?:^|[^а-яё])(?:с|со|в|во)\s+(?:подростков|детск|школьн|юношеск)[а-яё]*\s+(?:возраст|лет|год|пор)[а-яё]*`,
    String.raw`(?:^|[^а-яё])когда\s+(?:(?:она|он|они|я|мы)\s+)?был[аио]?\s+(?:ещё\s+|еще\s+)?(?:реб[её]нк|подростк|школьни|маленьк)[а-яё]*`,
    String.raw`(?:^|[^а-яё])(?:будучи|ещё|еще)\s+(?:реб[её]нком|подростком|школьни(?:цей|ком))`,
].join('|'), 'gi');
/** An age of eighteen or more, or «adult»: sure enough to count the late teens as grown. */
const ADULT_SURE = new RegExp([
    String.raw`\b(?:adult|mature|grown[ -]?up|middle[ -]aged|elderly)\b|взросл|зрел(?:ая|ый|ой|ого|ые|ым)|(?:^|[^а-яё])совершеннолетн`,
    String.raw`(?:^|[^\d.,])(?:1[89]|[2-9]\d)[ -]?(?:years?[ -]old|y\.?\/?o\b|лет(?![а-яё])|летн|года?(?![а-яё]))`,
    String.raw`\bage[ds]?\s*[:=]?\s*(?:1[89]|[2-9]\d)\b(?![.,]?\d)`, String.raw`возраст[^\d]{0,4}(?:1[89]|[2-9]\d)(?!\d)`,
    String.raw`\b(?:eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -][a-z]+)?[ -]years?[ -]old`,
    String.raw`(?:восемнадцат|девятнадцат|двадцат|тридцат|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят)[а-яё]{0,2}(?:[ -][а-яё]+)?[ -]?(?:лет|год)`,
    String.raw`\b(?:in\s+(?:her|his|their)\s+)?(?:20|30|40|50|60|70)s\b|\b(?:twenties|thirties|forties|fifties|sixties)\b`,
].join('|'), 'i');
/** Words of a grown person: enough to read the past as the past. */
const ADULT = new RegExp(ADULT_SURE.source + String.raw`|\b(?:woman|man|women|men|lady|gentleman|wife|husband)\b|женщин|мужчин`, 'i');
const LATE_TEENS = /\b(?:in\s+(?:her|his|their)\s+)?late[ -]teens\b/gi;
export const isYoung = text => {
    let words = String(text ?? '').replace(/_/g, ' ');
    if (ADULT.test(words)) words = words.replace(PAST, ' ');
    if (ADULT_SURE.test(words)) words = words.replace(LATE_TEENS, ' ');
    return YOUNG.test(words.replace(GROWN, ' '));
};

/**
 * A card for the library. Intimate details go to their own fields, which are used only when the body is bare.
 * hidden: how many of them were moved there; dropped: the person is too young for such details, so they are not kept at all.
 */
export function personEntry({ name, aliases = [], subject, description, outfit = '' }) {
    const clean = string(description).replace(/\[\[|\]\]|\{\{|\}\}/g, ' ').replace(/\s*[;|]+\s*/g, ', ');
    const tags = !/[.!?]\s+\p{Lu}/u.test(clean), pieces = (tags ? clean.split(',') : clean.match(/[^.!?]+(?:[.!?]+|$)/g) || []).map(squeeze).filter(Boolean);
    const areas = Object.fromEntries(Object.keys(NSFW_AREAS).map(key => [key, []])), base = [], young = isYoung(clean);
    let hidden = 0;
    for (const piece of pieces) {
        const words = piece.replace(/_/g, ' ');
        // SP Imagen counts the people of a picture itself.
        if (/^1(?:girl|boy|other)$/i.test(words)) continue;
        if (!INTIMATE.test(words)) { base.push(piece); continue; }
        hidden++;
        const found = guessNsfwAreas(words);
        for (const area of found.length ? found : ['nsfwLowerFront']) areas[area].push(piece);
    }
    const entry = { name, aliases: [...aliases], subject: ['girl', 'boy'].includes(subject) ? subject : 'other', base: base.join(tags ? ', ' : ' ').replace(/[\s,]+$/, ''), outfit: squeeze(outfit), appearanceFormat: tags ? 'tags' : 'prose' };
    if (!young) for (const [key, list] of Object.entries(areas)) if (list.length) entry[key] = list.join(', ');
    return { entry, hidden: young ? 0 : hidden, dropped: young ? hidden : 0 };
}

/**
 * A copy of the profile whose people come from the library.
 * people — those who move; all — everybody found in the prompt. Whoever stays in the text must still be allowed into the picture.
 */
export function profileWithLibrary(profile, people, all = people) {
    const parser = profile.parser || {};
    return {
        ...profile, name: profile.name + ' · библиотека', directorPrompt: promptWithoutPeople(profile.directorPrompt, people),
        parser: { ...parser, options: { ...parser.options, includeCharacters: true, includeWardrobe: true, checkCast: people.length >= all.length } },
    };
}
/** Profiles in the JSON form of SP Imagen take people from the library already. */
export const profilePeople = profile => isStructuredDirectorPrompt(profile?.directorPrompt) ? [] : promptPeople(profile?.directorPrompt);

/** «CHARACTERS:» on a line of its own with nobody left under it. \uE000 — somebody was here, \uE001 — somebody stays here. */
const EMPTY_TITLE = /(^|\n)[ \t#*_=[\]-]*(?:(?:main|fixed|reference|base)[ \t]+)?(?:characters?|cast|people|characters?[ \t]+(?:list|sheets?|descriptions?|appearances?|references?)|персонажи|герои|внешность(?:[ \t]+(?:персонажей|героев))?)[ \t:*_=[\]-]*\r?\n(?:\s*\uE000)+(?!\s*[\uE000\uE001])/giu;
/** The same prompt with those people cut out: their looks will come from the library. */
export function promptWithoutPeople(value, people = promptPeople(value)) {
    let text = string(value);
    const cut = new Set(people.map(person => person.start)), stay = promptPeople(value).filter(person => !cut.has(person.start)).map(({ start }) => ({ start, end: start, mark: '\uE001' }));
    for (const { start, end, mark = '\uE000' } of [...people, ...stay].sort((a, b) => b.start - a.start)) text = text.slice(0, start) + mark + text.slice(end);
    return text.replace(EMPTY_TITLE, '$1').replace(/[\uE000\uE001]/g, '').replace(/(?:[ \t]*\r?\n){3,}/g, '\n\n').trim();
}

/* ---------- ExtBlocks ---------- */

const isBlock = value => plain(value) && typeof value.name === 'string' && ['prompt', 'template', 'context', 'block_type', 'script', 'updater_name'].some(key => key in value);
const isSet = value => plain(value) && Array.isArray(value.global_blocks);

/** One block, a set, a list of either, or the settings of the extension. null — it is something else. */
function blocksOf(input) {
    if (isSet(input)) return list(input.global_blocks).filter(isBlock);
    if (isBlock(input)) return [input];
    if (plain(input) && Array.isArray(input.sets)) return input.sets.filter(isSet).flatMap(blocksOf);
    if (plain(input) && plain(input[EXTBLOCKS_KEY])) return blocksOf(input[EXTBLOCKS_KEY]);
    if (Array.isArray(input) && input.length && input.every(item => isBlock(item) || isSet(item))) return input.flatMap(blocksOf);
    return null;
}
export const isExtBlocks = input => blocksOf(input) !== null;

const drawsPictures = text => /data-iig-instruction|\[IMG:GEN\]|<(?:naicom|image_lite)\b/i.test(text);
// The frame of a template says «Comic Page» even around a portrait: tags are not looked at.
const kindOf = text => /\bcomics?\b|\bmanga\b|\bpanels?\b|комикс|манг[аиу]/i.test(text.replace(/<[^<>]*>/g, ' ').replace(/\b(?:no|not|never|without)(?: an?| any)? (?:comics?|manga|panels?)\b|(?:^|[^а-яё])(?:не|без) (?:комикс|манг|панел)[а-яё]*/gi, ' ')) ? 'comic' : 'snapshot';

function convertBlock(block) {
    const name = squeeze(block.name) || 'ExtBlocks', prompt = string(block.prompt).trim(), template = string(block.template).trim();
    const type = string(block.block_type) || 'generated';
    if (type !== 'generated') return { name, reason: 'это не блок генерации' };
    if (!prompt && !template) return { name, reason: 'в нём нет промпта' };
    const pictures = Math.max(0, ...[prompt, template].map(text => (text.match(/data-iig-instruction/gi) || []).length));
    if (!drawsPictures(prompt + '\n' + template)) return { name, reason: 'он не про картинки' };

    const pieces = [prompt], lost = [];
    if (template && !squeeze(prompt).includes(squeeze(template))) pieces.push((prompt ? 'OUTPUT TEMPLATE — answer in exactly this form:\n' : '') + template);
    const context = list(block.context).filter(plain), active = context.filter(item => !item.disabled);
    let extra = 0, answers = 0, posts = 0, keyword = false, previous = false, other = 0;
    for (const item of active) {
        if (item.type === 'text' && string(item.text).trim()) {
            if (item.role === 'assistant') answers++;
            else { pieces.push(string(item.text).trim()); extra++; }
        } else if (item.type === 'last_messages') {
            const number = value => Math.max(0, Math.trunc(Number(value)) || 0);
            if (number(item.messages_count)) posts = Math.max(posts, number(item.messages_count) + number(item.messages_offset));
        } else if (item.type === 'last_messages_keyword') keyword = true;
        else if (item.type === 'previous_block') previous = true;
        else if (item.type !== 'text') other++;
    }
    const directorPrompt = pieces.filter(Boolean).join('\n\n');
    const off = context.length - active.length, macros = foreignMacros(directorPrompt);
    if (previous) lost.push('прошлые картинки как пример для новой');
    if (off) lost.push('выключенные куски контекста: ' + off);
    if (answers) lost.push('готовые ответы от имени модели: ' + answers);
    if (keyword) lost.push('чтение постов до ключевого слова');
    if (other) lost.push('особые источники контекста: ' + other);
    if (posts > 20) lost.push('больше 20 постов: будет читаться 20');
    if (macros.length) lost.push('подстановки ' + macros.slice(0, 4).join(', ') + (macros.length > 4 ? ' и ещё ' + (macros.length - 4) : ''));
    if (pictures > 1) lost.push('несколько картинок за один ответ: SP Imagen ждёт одну');

    const profile = {
        name, kind: kindOf(directorPrompt), directorPrompt, visible: true, aspectRatio: 'style', includeText: true,
        parser: {
            posts: posts ? Math.min(20, posts) : null, instructions: '',
            // As in ExtBlocks: people and clothes come from the prompt and the posts, not from the library.
            options: { includeCharacters: false, includeWardrobe: false, useDialogueSettings: false, checkCast: false },
        },
    };
    return { name, profile, extra, lost, people: promptPeople(directorPrompt).map(person => person.name) };
}

/**
 * @returns {{items:{name:string,profile:object,extra:number,lost:string[],people:string[]}[],skipped:{name:string,reason:string}[]}}
 */
export function readExtBlocks(input) {
    const blocks = blocksOf(input);
    if (!blocks) throw Error('Это не блок ExtBlocks.');
    const items = [], skipped = [], seen = new Set();
    for (const block of blocks) {
        const result = convertBlock(block);
        if (!result.profile) { skipped.push(result); continue; }
        // The same block often lives in several sets.
        const key = result.name + '\n' + result.profile.directorPrompt;
        if (seen.has(key)) continue;
        seen.add(key);
        if (items.length < MAX_BLOCKS) items.push(result);
        else skipped.push({ name: result.name, reason: 'за один раз переносится не больше ' + MAX_BLOCKS });
    }
    return { items, skipped };
}

/** The usual transfer envelope, so that a profile from ExtBlocks passes the same checks as any other. */
export function extBlocksTransfer(items, taken = []) {
    const names = new Set(list(taken).map(name => squeeze(name).toLowerCase()));
    return {
        format: CUSTOM_PROFILE_TRANSFER_FORMAT, version: 1,
        profiles: items.map(({ profile }) => {
            let name = profile.name;
            for (let n = 2; names.has(name.toLowerCase()); n++) name = profile.name + ' ' + n;
            names.add(name.toLowerCase());
            return { ...profile, name };
        }),
    };
}

/** Pasted text or a file: an ExtBlocks object, a transfer of SP Imagen, or a clear explanation. */
export function readTransferText(raw) {
    const text = string(raw).replace(/^\uFEFF/, '').trim();
    if (!text) throw Error('Сначала выбери файл или вставь JSON.');
    let input;
    try { input = JSON.parse(text); }
    catch {
        throw Error(/^[{[]/.test(text) ? 'JSON повреждён или скопирован не целиком.' : 'Это обычный текст, а не JSON. Готовый промпт текстом можно вставить через «Создать свой профиль».');
    }
    if (isExtBlocks(input)) return { source: 'extblocks', ...readExtBlocks(input) };
    if (plain(input) && typeof input.fullPrompt !== 'undefined') throw Error('Это выгрузка готового запроса ExtBlocks. Нужен сам блок: в ExtBlocks у блока есть кнопка экспорта.');
    if (plain(input) && Array.isArray(input.items) && input.items.some(item => plain(item) && 'role' in item && 'type' in item)) throw Error('Это только контекст блока ExtBlocks. Нужен сам блок: в ExtBlocks у блока есть кнопка экспорта.');
    return { source: 'sp-imagen', input };
}
