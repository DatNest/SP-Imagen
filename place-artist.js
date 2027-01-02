// A place from a photo, and a picture of a place from its words: the requests, the answers and the prompt.
// Only rules: no DOM, no SillyTavern globals, nothing is saved here. The window is in places.js.
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { askVision, jsonCandidates, visionReady, visionSettings } from './wardrobe-vision.js';
import { answerWasCut, generateTextCompletion } from './text-api.js';
import { needsEnglish } from './wardrobe-closet.js';

/** A card without a name gets this one, so it says nothing about the place. */
export const NAMELESS = 'Новое место';
const plain = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const named = place => { const name = plain(place?.name); return name === NAMELESS ? '' : name; };

// A photo becomes words ------------------------------------------------------------

/** An artist loses its way in a long description: this one holds only what makes the place itself. */
const IN_SHORT = 'the same place in one or two English sentences of fifteen to thirty words: what kind of place it is, its largest and most telling things and where they stand, the main colours and the light. No people or animals, no small things, no names, no lettering.';
/** Always added after the instruction the player may edit: the card reads the answer by this form. */
const ANSWER_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"Гостиная с камином","words":["гостиная","камин"],"en":"the description of the place in English","short":"the same place in short, in English","ru":"то же описание по-русски"}',
    'name: a short name of this place in Russian, two to four words.',
    'words: two to five Russian nouns or short phrases in the dictionary form by which a story would call this very place or a thing only this place has. Never a word that fits any place: комната, дом, улица, стена, окно, свет.',
    'en: the whole description in English, as plain sentences, without quotation marks and vertical bars.',
    'short: ' + IN_SHORT,
    'ru: the same description in Russian, detail for detail.',
    // Always added, also under a prompt of the player's own: the card keeps only the place.
    'ONLY THE PLACE: people and animals are not a part of it. Whoever is in the image, leave them out of every field: no person, body, face, clothes, pose or action, not even "a woman at the counter" or "a crowd". Describe the place as if it were empty, and do not guess what somebody covers.',
].join('\n');

/** `name` and `about`: what the player has written already. `within`: the larger place this one is a part of, { name, short }. */
export function placeMessages(imageDataUrl, { name = '', about = '', prompt = '', within = null } = {}) {
    const home = plain(within?.name || ''), whole = String(within?.short || '').trim();
    const said = [home && 'This place is a part of a larger place, «' + home + '»' + (whole ? ': ' + whole : '') + '. Describe and name only this part, as people inside would call this very part (for example «Класс естествознания» inside «Университет»), and give it words of this part only, never the name or the words of the larger place.',
        plain(name) && 'The player calls this place: ' + plain(name), String(about || '').trim() && 'The player says about it, keep this in the description: ' + String(about).trim()].filter(Boolean);
    return [{ role: 'user', content: [
        { type: 'text', text: [String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.place_photo, ANSWER_FORMAT, said.join('\n')].filter(Boolean).join('\n\n') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
    ] }];
}

/** English with a Russian sign quoted in it is English all the same: only the quoted word goes. '' when the answer is not English. */
function englishOnly(said) {
    const count = kind => (said.match(kind) || []).length;
    if (!/[a-z]{3}/i.test(said) || count(/\p{Script=Cyrillic}/gu) * 2 > count(/[a-z]/gi)) return '';
    return said.replace(/["'«“„(]*\p{Script=Cyrillic}[\p{Script=Cyrillic}\d\s-]*["'»”“)]*/gu, ' ').replace(/ {2,}/g, ' ').replace(/ +([.,;:])/g, '$1').trim();
}
/** Returns { name, words, about, short, russian } or throws a message that is safe to show. `about` and `short` are English, as the artist needs them; `russian` is `about` for the player to read. */
export function parsePlace(raw) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!data || typeof data !== 'object') continue;
        const text = value => typeof value === 'string' ? value.trim() : '', ru = text(data.ru), en = englishOnly(text(data.en)), about = en || ru;
        if (!/\p{L}{3}/u.test(about)) continue;
        const rows = Array.isArray(data.words) ? data.words : text(data.words).split(','), seen = new Set(), words = [];
        for (const row of rows) for (const word of plain(row).split(',').map(part => part.trim())) {
            const key = word.toLocaleLowerCase('ru');
            if (/\p{L}{2}/u.test(word) && !seen.has(key)) { seen.add(key); words.push(word); }
        }
        return { name: plain(data.name).replace(/[.\s]+$/, ''), words, about, short: englishOnly(text(data.short)), russian: en && needsEnglish(ru) ? ru : '' };
    }
    const answer = plain(raw);
    throw new Error('Модель ответила не описанием места' + (answer ? ': «' + answer + '»' : '') + '. Проверь, что она умеет смотреть картинки.');
}

export async function describePlace({ imageDataUrl, name = '', about = '', prompt = '', within = null, ...ask }) {
    const since = Date.now(), answer = await askVision({ messages: placeMessages(imageDataUrl, { name, about, prompt, within }), ...ask });
    try { return parsePlace(answer); }
    catch (error) { throw answerWasCut(since) ? new Error('Ответ модели оборвался на лимите токенов, поэтому описание не прочиталось. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ» или то же поле в настройках гардероба.') : error; }
}
/** Is there a model that can be asked about a photo without the player choosing one first? */
export const canDescribe = (vision, textApi) => visionReady(visionSettings(vision, textApi));

/** A word another place answers to would bring both of them: it stays with the first one. */
export function freeWords(words, others) {
    const key = word => plain(word).toLocaleLowerCase('ru').replace(/ё/g, 'е'), taken = new Set(others.flatMap(place => Array.isArray(place?.words) ? place.words : []).map(key));
    return words.filter(word => !taken.has(key(word)));
}

// Words become a picture -----------------------------------------------------------

/** More words than an artist can follow at once. */
export const isLong = text => plain(text).split(' ').length > 60;
/** The short description, when there is one: it goes to the artist and to the role-play model. The director reads the whole. */
export const shortOf = place => String(place?.short || '').trim();
/** The whole description has been changed since the short one was made of it. */
export const shortIsOld = place => Boolean(shortOf(place)) && typeof place.shortFrom === 'string' && place.shortFrom !== String(place.about || '').trim();
export function setShort(place, text) {
    if (String(text || '').trim()) { place.short = text; place.shortFrom = String(place.about || '').trim(); }
    else { delete place.short; delete place.shortFrom; }
    delete place.shortEnglish;
}

/** What the picture is drawn from: { text, english }. `english` is empty while the words are still to be translated. */
export function placeWords(place) {
    const short = shortOf(place), kept = place?.shortEnglish;
    if (!short) return wholeWords(place);
    return { text: short, english: !needsEnglish(short) ? plain(short) : kept?.of === short ? plain(kept.text) : '' };
}
/** Keeps the translation beside the words it was made of. */
export function keepEnglish(place, text, english) { place[text === shortOf(place) ? 'shortEnglish' : 'english'] = { of: text, text: english }; }
function wholeWords(place) {
    const about = String(place?.about || '').trim(), name = named(place), kept = place?.english, ready = text => kept?.of === text && plain(kept.text) || '';
    if (about && ready(about)) return { text: about, english: plain(kept.text) };
    // A Russian name beside an English description is not worth a request.
    const text = [about && needsEnglish(name) && !needsEnglish(about) ? '' : name, about].filter(Boolean).join('\n');
    return { text, english: !text || needsEnglish(text) ? ready(text) : plain(text) };
}

/** The Russian of an English description, while nobody has changed that description. */
export const inRussian = place => place?.russian?.of === String(place?.about || '').trim() && plain(place.russian.text) ? place.russian.text : '';
/** For the director: English where it is known already, else as it is written. */
export function aboutPlace(place) {
    const about = String(place?.about || '').trim();
    return about && needsEnglish(about) && wholeWords(place).english || about;
}
/** For the role-play model: it writes the story, not the inventory. */
export const placeInShort = place => { const short = shortOf(place); return short ? needsEnglish(short) && placeWords(place).english || short : aboutPlace(place); };
/** The first cards kept the Russian text of the model in the field and hid the English one. They change places. True when the card has changed. */
export function englishFirst(place) {
    const about = String(place?.about || '').trim(), text = place?.english?.of === about ? plain(place.english.text) : '';
    if (!text || !named(place) || !needsEnglish(about) || needsEnglish(text)) return false;
    place.russian = { of: text, text: about }; place.about = text; delete place.english;
    return true;
}

const NO_NAME = ' If the name of the place is a proper name, keep only what kind of place it is, so that nobody writes the name into the picture. Answer with the English description and nothing else, in plain sentences.\n\n';
export const placeInEnglish = ({ text, ...ask }) => askInEnglish({ ...ask,
    unready: 'Место описано по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen или опиши место по-английски.',
    content: 'Translate this description of a place into English for an illustrator. Keep every detail, add nothing.' + NO_NAME + text });
/** The whole description stays where it is: this one is written beside it. */
export const shortenPlace = ({ text, ...ask }) => askInEnglish({ ...ask,
    unready: 'Чтобы сократить описание, подключи текстовую модель в настройках SP Imagen или напиши коротко сама.',
    content: 'Describe for an illustrator ' + IN_SHORT + ' Add nothing that is not in the text.' + NO_NAME + text });
async function askInEnglish({ content, unready, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) throw new Error(unready);
    const since = Date.now(); let answer;
    try {
        answer = await generate(settings, [{ role: 'user', content }], signal, context);
    } catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не справилась с описанием места: ' + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    const english = String(answer || '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').replace(/```[a-z]*/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^["'«“]+|["'»”]+$/g, '').trim();
    if (answerWasCut(since)) throw new Error('Ответ модели оборвался на лимите токенов. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ».');
    if (!/[a-z]{3}/i.test(english) || needsEnglish(english)) throw new Error('Текстовая модель ответила не описанием по-английски. Попробуй ещё раз или опиши место по-английски.');
    return english;
}

/** Nobody is on the picture of a place: the heroes come later. */
export const NO_PEOPLE = 'people, person, 1girl, 1boy, crowd, text, watermark, signature';
export function placePrompt(english, template = '') {
    // A vertical bar would begin a character of the scene there.
    const words = plain(english).replace(/\s*\|\s*/g, ', ').replace(/[.,;\s]+$/, ''), own = String(template || '').trim() || CODE_PROMPT_DEFAULTS.place_picture;
    const text = own.includes('{{place}}') ? own : own + ', {{place}}';
    return { prompt: text.replaceAll('{{place}}', () => words).replace(/\s*[\r\n]+\s*/g, ' '), negative: own === CODE_PROMPT_DEFAULTS.place_picture ? NO_PEOPLE : '' };
}

// The pictures of one place ----------------------------------------------------------

const list = value => Array.isArray(value) ? value.filter(src => typeof src === 'string' && src) : [];
/** Every picture of a place in the order they came; `place.photo` is the one that is used. */
export function placePictures(place) {
    const all = [...new Set(list(place?.photos))];
    return !place?.photo || all.includes(place.photo) ? all : [place.photo, ...all];
}
/** Puts a picture on the place. The former ones stay beside it: a drawn one never pushes out a photo. */
export function usePicture(place, src) {
    const all = placePictures(place);
    if (!all.includes(src)) all.push(src);
    place.photo = src;
    if (all.length > 1) place.photos = all; else delete place.photos;
}
/** Takes the shown picture away, its neighbour comes instead. Returns the file nobody needs in this place any more. */
export function dropPicture(place) {
    const all = placePictures(place), gone = place.photo, at = all.indexOf(gone), rest = all.filter(src => src !== gone);
    place.photo = rest[Math.min(at, rest.length - 1)] || '';
    if (rest.length > 1) place.photos = rest; else delete place.photos;
    if (Array.isArray(place.talls)) { place.talls = place.talls.filter(src => src !== gone); if (!place.talls.length) delete place.talls; }
    return gone;
}
