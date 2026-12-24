// The dressing table asks a model: make-up read from a photo or invented from words.
// The answer is a list of separate things, the same ones that hang in the wardrobe as "makeup" and "nails".
import { generateTextCompletion } from './text-api.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { cleanPieceText, normalizePiece } from './wardrobe-closet.js';
import { isPaint, paintKind } from './wardrobe-paint.js';
import { askVision, jsonCandidates, visionReady, visionSettings } from './wardrobe-vision.js';

/** Always added after the instruction the user may edit: the table reads the answer by this form. */
const ANSWER_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"short name of the look in Russian","items":[{"slot":"makeup","en":"glossy deep berry lipstick with a darker outline and soft blurred edges","short":"berry lipstick","ru":"ягодная глянцевая помада"}]}',
    'slot: "makeup" for everything on the face, "nails" for fingernails and toenails.',
    'One item for each thing: lipstick, eyeliner, eyeshadow, mascara or lashes, blush, contour, bronzer, highlighter, brows, beauty marks, face gems, face paint, nails. Never two things in one item.',
    'en: one phrase in English: colour, finish and the name of the thing first, then "with" and its shape, place and details. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'short: the same thing in 2 to 4 words for a picture where the face or the hand is small. Leave it empty when nobody would notice it from a few steps away.',
    'ru: a short name of the same thing in Russian.',
    'For a skin-like shade write beige or rosy beige.',
].join('\n');

/** Returns { name, pieces } or throws a message that is safe to show. */
export function parseLook(raw, nothing) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!data || !Array.isArray(data.items)) continue;
        const seen = new Set(), pieces = [];
        for (const item of data.items) {
            const english = text => cleanPieceText(String(text || '').replace(/[,;]+/g, ' ')), text = english(item?.en);
            const asked = String(item?.slot || '').trim().toLowerCase(), slot = paintKind(text) || (isPaint({ slot: asked }) ? asked : '');
            // A dress or an earring on the photo does not belong on this table.
            const piece = slot ? normalizePiece({ slot, text, label: item?.ru, ...(typeof item?.short === 'string' ? { brief: english(item.short) } : {}) }) : null;
            const key = piece?.text.toLowerCase();
            if (!piece || seen.has(key)) continue;
            seen.add(key); pieces.push(piece);
        }
        if (!pieces.length) throw new Error(nothing);
        return { name: String(data.name || '').replace(/\s+/g, ' ').trim(), pieces };
    }
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не списком косметики' + (answer ? ': «' + answer + '»' : '') + '. Попробуй ещё раз.');
}

const instruction = (prompt, key) => (String(prompt || '').trim() || CODE_PROMPT_DEFAULTS[key]) + '\n\n' + ANSWER_FORMAT;

export function photoMessages(imageDataUrl, hint = '', prompt = '') {
    const note = String(hint || '').trim();
    return [{ role: 'user', content: [
        { type: 'text', text: instruction(prompt, 'makeup_photo') + (note ? '\n\nTHE WISH OF THE USER\nIt decides what to take from the image and what to leave out, and it is stronger than the rules above about the content. The answer format stays the same.\n' + note : '') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
    ] }];
}
export const wordsMessages = (wish, prompt = '') => [{ role: 'user', content: instruction(prompt, 'makeup_words') + '\n\nThe wish of the client:\n' + String(wish || '').trim() }];

export async function lookFromPhoto({ imageDataUrl, hint = '', prompt = '', ...ask }) {
    return parseLook(await askVision({ messages: photoMessages(imageDataUrl, hint, prompt), ...ask }), String(hint || '').trim() ? 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.' : 'Модель не увидела на фото ни макияжа, ни маникюра. Попробуй картинку покрупнее или опиши мейк словами.');
}
/** One text request, no picture is drawn. */
export async function lookFromWords({ wish, prompt = '', textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) throw new Error('Чтобы придумать мейк по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или положи косметику в ящик вручную.');
    let answer;
    try { answer = await generate(settings, wordsMessages(wish, prompt), signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не придумала мейк: ' + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    return parseLook(answer, 'Модель не назвала ни макияжа, ни ногтей. Опиши желание подробнее.');
}
