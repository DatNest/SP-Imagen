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

/** Always added after the instruction the player may edit: the card reads the answer by this form. */
const ANSWER_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"Гостиная с камином","words":["гостиная","камин"],"ru":"описание места по-русски","en":"the same description in English"}',
    'name: a short name of this place in Russian, two to four words.',
    'words: two to five Russian nouns or short phrases in the dictionary form by which a story would call this very place or a thing only this place has. Never a word that fits any place: комната, дом, улица, стена, окно, свет.',
    'ru: the whole description in Russian, as plain sentences.',
    'en: the same description in English, detail for detail, without quotation marks and vertical bars.',
].join('\n');

/** `name` and `about`: what the player has written already. */
export function placeMessages(imageDataUrl, { name = '', about = '', prompt = '' } = {}) {
    const said = [plain(name) && 'The player calls this place: ' + plain(name), String(about || '').trim() && 'The player says about it, keep this in the description: ' + String(about).trim()].filter(Boolean);
    return [{ role: 'user', content: [
        { type: 'text', text: [String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.place_photo, ANSWER_FORMAT, said.join('\n')].filter(Boolean).join('\n\n') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
    ] }];
}

/** Returns { name, words, about, english } or throws a message that is safe to show. */
export function parsePlace(raw) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!data || typeof data !== 'object') continue;
        const text = value => typeof value === 'string' ? value.trim() : '', ru = text(data.ru), en = text(data.en), about = ru || en;
        if (!/\p{L}{3}/u.test(about)) continue;
        const rows = Array.isArray(data.words) ? data.words : text(data.words).split(','), seen = new Set(), words = [];
        for (const row of rows) for (const word of plain(row).split(',').map(part => part.trim())) {
            const key = word.toLocaleLowerCase('ru');
            if (/\p{L}{2}/u.test(word) && !seen.has(key)) { seen.add(key); words.push(word); }
        }
        return { name: plain(data.name).replace(/[.\s]+$/, ''), words, about, english: /[a-z]{3}/i.test(en) && !needsEnglish(en) ? en : '' };
    }
    const answer = plain(raw);
    throw new Error('Модель ответила не описанием места' + (answer ? ': «' + answer + '»' : '') + '. Проверь, что она умеет смотреть картинки.');
}

export async function describePlace({ imageDataUrl, name = '', about = '', prompt = '', ...ask }) {
    const since = Date.now(), answer = await askVision({ messages: placeMessages(imageDataUrl, { name, about, prompt }), ...ask });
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

/** What the picture is drawn from: { text, english }. `english` is empty while the words are still to be translated. */
export function placeWords(place) {
    const about = String(place?.about || '').trim(), name = named(place), kept = place?.english, ready = text => kept?.of === text && plain(kept.text) || '';
    // The model that has seen the photo has said the same in English at once.
    if (about && ready(about)) return { text: about, english: plain(kept.text) };
    // A Russian name beside an English description is not worth a request.
    const text = [about && needsEnglish(name) && !needsEnglish(about) ? '' : name, about].filter(Boolean).join('\n');
    return { text, english: !text || needsEnglish(text) ? ready(text) : plain(text) };
}

export async function placeInEnglish({ text, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) throw new Error('Место описано по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen или опиши место по-английски.');
    const since = Date.now(); let answer;
    try {
        answer = await generate(settings, [{ role: 'user', content: 'Translate this description of a place into English for an illustrator. Keep every detail, add nothing. If the name of the place is a proper name, keep only what kind of place it is, so that nobody writes the name into the picture. Answer with the English description and nothing else, in plain sentences.\n\n' + text }], signal, context);
    } catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не перевела описание места: ' + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    const english = String(answer || '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').replace(/```[a-z]*/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^["'«“]+|["'»”]+$/g, '').trim();
    if (answerWasCut(since)) throw new Error('Перевод описания оборвался на лимите токенов. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ».');
    if (!/[a-z]{3}/i.test(english) || needsEnglish(english)) throw new Error('Текстовая модель ответила не переводом. Попробуй ещё раз или опиши место по-английски.');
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
    return gone;
}
