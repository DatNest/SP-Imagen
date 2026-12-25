// The dressing table asks a model: make-up, a manicure or a hairstyle read from a photo or invented from words.
// The answer is a list of separate things, the same ones that hang in the wardrobe as "makeup", "nails" and "hair".
import { generateTextCompletion } from './text-api.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { cleanPieceText, normalizePiece } from './wardrobe-closet.js';
import { aboutNails, isPaint, nailWords, paintKind } from './wardrobe-paint.js';
import { askVision, jsonCandidates, visionReady, visionSettings } from './wardrobe-vision.js';

/** Always added after the instruction the user may edit: the table reads the answer by this form. */
const makeupFormat = nails => [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"short name of the look in Russian","items":[{"slot":"makeup","en":"glossy deep berry lipstick with a darker outline and soft blurred edges","short":"berry lipstick","ru":"ягодная глянцевая помада"}]}',
    nails ? 'slot: "makeup" for everything on the face, "nails" for fingernails and toenails. The nails belong to this list too, unless the wish leaves them out.' : 'slot: always "makeup". Only the face: the nails have a list of their own, leave them out.',
    'One item for each thing: lipstick, eyeliner, eyeshadow, mascara or lashes, blush, contour, bronzer, highlighter, brows, beauty marks, face gems, face paint' + (nails ? ', nails' : '') + '. Never two things in one item.',
    'en: one phrase in English: colour, finish and the name of the thing first, then "with" and its shape, place and details. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'short: the same thing in 2 to 4 words for a picture where the face or the hand is small. Leave it empty when nobody would notice it from a few steps away.',
    'ru: a short name of the same thing in Russian.',
    'For a skin-like shade write beige or rosy beige.',
].join('\n');

const NAILS_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"short name of the manicure in Russian","items":[{"slot":"nails","en":"long almond glossy cherry red nails with thin gold lines and a small gem on the ring fingers","short":"long cherry red nails","ru":"вишнёвый миндаль с золотом"}]}',
    'The first item is the whole manicure. The second one is only for the toenails, leave it out when there are none: begin its details after the word toenails. No other items.',
    'en: one phrase in English: the length, the shape, the finish and the colour first, then the word nails, then "with" and the design. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'short: the same in 2 to 4 words for a picture where the hand is small. Leave it empty when nobody would notice it from a few steps away.',
    'ru: a short name of the same thing in Russian.',
    'For a skin-like shade write beige or rosy beige.',
].join('\n');
const HAIR_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"short name of the hairstyle in Russian","items":[{"slot":"hair","en":"high messy bun with loose strands around the face and a black velvet ribbon","short":"high messy bun","ru":"высокий небрежный пучок"},{"slot":"hair","en":"wispy curtain bangs","short":"curtain bangs","ru":"лёгкая чёлка-шторка"}]}',
    'The first item is the whole hairstyle. The second one is only for the fringe, leave it out when there is no fringe. No other items.',
    'en: one phrase in English: the hairstyle first (bun, ponytail, braid, long loose waves, bob cut), then "with" and its details: strands, ribbons, pins. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'short: the same in 2 to 4 words for a picture where the head is small.',
    'ru: a short name of the same thing in Russian.',
].join('\n');
/** Everything that differs between the shelves of the table. */
const PARTS = {
    makeup: { format: makeupFormat, list: 'списком косметики', other: 'Тут только ногти. Добавь это на полке «Маникюр».', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не увидела на фото макияжа. Попробуй картинку покрупнее или опиши мейк словами. Маникюр читается на своей полке.',
        unnamed: 'Модель не назвала макияжа. Опиши желание подробнее.', unready: 'Чтобы придумать мейк по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или положи косметику в ящик вручную.', failed: 'Текстовая модель не придумала мейк: ' },
    nails: { format: () => NAILS_FORMAT, list: 'описанием маникюра', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не разглядела ногти. Попробуй картинку, где руки крупнее, или опиши маникюр словами.',
        unnamed: 'Модель не назвала маникюр. Опиши желание подробнее.', unready: 'Чтобы придумать маникюр по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или опиши ногти в ящике вручную.', failed: 'Текстовая модель не придумала маникюр: ' },
    hair: { format: () => HAIR_FORMAT, list: 'описанием причёски', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не разглядела причёску. Попробуй картинку покрупнее или опиши её словами.',
        unnamed: 'Модель не назвала причёску. Опиши желание подробнее.', unready: 'Чтобы придумать причёску по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или опиши причёску в ящике вручную.', failed: 'Текстовая модель не придумала причёску: ' },
};

/**
 * Returns { name, pieces } or throws a message that is safe to show. `part`: 'makeup', 'nails' or 'hair'.
 * `nails`: make-up may bring nails along, because the player named them or this look already has them.
 * 'alone': only when there is nothing else. The request is paid for, and an empty card can become a manicure.
 */
export function parseLook(raw, nothing, part = 'makeup', nails = true) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!data || !Array.isArray(data.items)) continue;
        const seen = new Set(), pieces = [], spare = [];
        for (const item of data.items) {
            const english = text => cleanPieceText(String(text || '').replace(/[,;]+/g, ' ')), text = english(item?.en);
            let asked = String(item?.slot || '').trim().toLowerCase();
            // "fingernails", "manicure", or no word at all on the shelf where everything is nails.
            if (/nail|manicure|pedicure/.test(asked) || !asked && part === 'nails') asked = 'nails';
            const kind = paintKind(text) || (isPaint({ slot: asked }) ? asked : '');
            // A dress or an earring on the photo does not belong on this table, a braid does not belong among the lipsticks.
            // "Silver gems" among the nails are not the gems of a face.
            const slot = part === 'nails' ? kind === 'nails' || asked === 'nails' ? 'nails' : '' : (kind === 'hair') === (part === 'hair') ? kind : '';
            const list = part === 'makeup' && slot === 'nails' && nails !== true ? spare : pieces;
            const said = part === 'nails' ? nailWords : words => words;
            const piece = slot && text ? normalizePiece({ slot, text: said(text), label: item?.ru, ...(typeof item?.short === 'string' ? { brief: said(english(item.short)) } : {}) }) : null;
            const key = piece?.text.toLowerCase();
            if (!piece || seen.has(key)) continue;
            seen.add(key); list.push(piece);
        }
        if (!pieces.length && nails === 'alone') pieces.push(...spare);
        if (!pieces.length) throw new Error(spare.length ? PARTS[part].other : nothing);
        return { name: String(data.name || '').replace(/\s+/g, ' ').trim(), pieces };
    }
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не ' + PARTS[part].list + (answer ? ': «' + answer + '»' : '') + '. Попробуй ещё раз.');
}

const instruction = (prompt, part, way, nails) => (String(prompt || '').trim() || CODE_PROMPT_DEFAULTS[part + '_' + way]) + '\n\n' + PARTS[part].format(nails);

export function photoMessages(imageDataUrl, hint = '', prompt = '', part = 'makeup', nails = aboutNails(hint)) {
    const note = String(hint || '').trim();
    return [{ role: 'user', content: [
        { type: 'text', text: instruction(prompt, part, 'photo', nails) + (note ? '\n\nTHE WISH OF THE USER\nIt decides what to take from the image and what to leave out, and it is stronger than the rules above about the content. The answer format stays the same.\n' + note : '') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
    ] }];
}
export const wordsMessages = (wish, prompt = '', part = 'makeup', nails = aboutNails(wish)) => [{ role: 'user', content: instruction(prompt, part, 'words', nails) + '\n\nThe wish of the client:\n' + String(wish || '').trim() }];

/** `nails`: this make-up was read together with the nails before, so they are read again. */
export async function lookFromPhoto({ imageDataUrl, hint = '', prompt = '', part = 'makeup', nails = false, ...ask }) {
    const both = nails === true || aboutNails(hint);
    return parseLook(await askVision({ messages: photoMessages(imageDataUrl, hint, prompt, part, both), ...ask }), PARTS[part][String(hint || '').trim() ? 'wished' : 'unseen'], part, both || nails);
}
/** One text request, no picture is drawn. `nails` as above. */
export async function lookFromWords({ wish, prompt = '', part = 'makeup', nails = false, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi), both = nails === true || aboutNails(wish);
    if (!visionReady(settings)) throw new Error(PARTS[part].unready);
    let answer;
    try { answer = await generate(settings, wordsMessages(wish, prompt, part, both), signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error(PARTS[part].failed + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    return parseLook(answer, PARTS[part].unnamed, part, both || nails);
}
