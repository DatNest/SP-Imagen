// The back side of clothes and hairstyles: how it is asked for and how the answer is read.
// The names of the things are known already, so the model only tells how the same things look from behind.
import { isNothing } from './nothing-on.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { generateTextCompletion } from './text-api.js';
import { cleanPieceText } from './wardrobe-closet.js';
import { cleanPaint, hasBack, isPaint } from './wardrobe-paint.js';
import { askVision, jsonCandidates, visionReady, visionSettings } from './wardrobe-vision.js';

/** The things that have a back side at all. */
export const withBack = pieces => (Array.isArray(pieces) ? pieces : []).filter(hasBack);
/** Those nobody has described from behind yet. An empty text is an answer: the thing is not seen from there. */
export const withoutWords = pieces => withBack(pieces).filter(piece => typeof piece.back !== 'string');

const FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else, one item for each number of the list:',
    '{"items":[{"n":1,"back":"long black satin dress with thin straps crossed between the shoulder blades and a back open to the waist above a row of small covered buttons and a trailing hem"},{"n":2,"back":""}]}',
    'The example only shows the form. Take none of its details.',
    'back: one phrase in English, as long as its details need and no longer. It starts with the colour, the material and the name of the thing. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or. Never mention the camera or the view itself: no "from behind", no "back view".',
].join('\n');

/** `imageDataUrl`: the photo of the back. Without it the model works the back out from the front. */
export function backMessages(pieces, { imageDataUrl = '', prompt = '', hint = '', tags = false } = {}) {
    const rows = pieces.map((piece, index) => (index + 1) + '. ' + (piece.slot === 'hair' ? 'hairstyle: ' : '') + piece.text), wish = String(hint || '').trim();
    const text = [
        String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_back, '',
        ...(imageDataUrl ? ['The image shows these things from behind. Describe what is really seen on it. If the image has several views, look at the one from behind. If a thing from the list is not on the image, leave its number out of the answer.']
            : ['There is no photo of the back. Work it out from the front: keep everything the description says about the length, the straps, the sleeves and the fastening, and give the back the cut such a thing usually has. Stay simple and believable, invent no bright details.']),
        ...(tags ? ['Where an exact Danbooru tag names a garment or its detail, use the words of that tag, with spaces and without underscores.'] : []),
        ...(wish ? ['The user adds: ' + wish] : []),
        '', 'THE THINGS', ...rows, '', FORMAT,
    ].join('\n');
    return [{ role: 'user', content: imageDataUrl ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: imageDataUrl } }] : text }];
}

/** Returns { id: words } for the things that were answered; '' stands for "not seen from behind". */
export function parseBacks(raw, pieces, byPhoto = true) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!Array.isArray(data?.items)) continue;
        const found = {};
        for (const item of data.items) {
            const piece = pieces[Number(item?.n) - 1];
            if (!piece || typeof item.back !== 'string' || Object.hasOwn(found, piece.id)) continue;
            const words = cleanPieceText(item.back.replace(/[,;]+/g, ' ').replace(/(?:\s+(?:as )?seen)?\s+from (?:behind|the back)\s*$/i, ''));
            // "None", "no lipstick visible": from behind there is nothing to see.
            found[piece.id] = isNothing(words) ? '' : isPaint(piece) ? cleanPaint(words) : words;
        }
        if (Object.keys(found).length) return found;
        throw new Error((byPhoto ? 'Модель не узнала на фото вещей из списка. Попробуй другой кадр' : 'Модель не описала ни одной вещи. Попробуй ещё раз') + ' или опиши спину словами.');
    }
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не описанием спины' + (answer ? ': «' + answer + '»' : '') + '. Попробуй ещё раз.');
}

/** One request. With a photo it goes to the model that looks at photos, without it to the text model. */
export async function describeBacks({ pieces, imageDataUrl = '', prompt = '', hint = '', tags = false, vision, textApi, context, signal, generate = generateTextCompletion }) {
    const messages = backMessages(pieces, { imageDataUrl, prompt, hint, tags });
    if (imageDataUrl) return parseBacks(await askVision({ messages, vision, textApi, context, signal, generate }), pieces);
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) throw new Error('Чтобы додумать спину, нужна текстовая модель. Подключи её в настройках SP Imagen или опиши спину словами.');
    let answer;
    try { answer = await generate(settings, messages, signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не описала спину: ' + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    return parseBacks(answer, pieces, false);
}

const folded = text => String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
/**
 * A new look at the front photo gives new things. The same ones (they keep their ids) keep the words for the back.
 * `other`: these are different clothes now, only what is called by the very same words keeps its back.
 */
export function keepBacks(before, after, other = false) {
    const known = new Map(before.filter(piece => typeof piece.back === 'string').map(piece => [piece.id, piece]));
    return after.map(piece => typeof piece.back !== 'string' && known.has(piece.id) && hasBack(piece) && (!other || folded(known.get(piece.id).text) === folded(piece.text)) ? { ...piece, back: known.get(piece.id).back } : piece);
}
/** The former list comes back. What was written about the back since then belongs to the same things and stays. */
export const withLiveBacks = (old, now) => old.map(piece => {
    const live = now.find(item => item.id === piece.id && item.text === piece.text);
    if (!live || live.back === piece.back) return piece;
    const { back, ...rest } = piece;
    return typeof live.back === 'string' ? { ...rest, back: live.back } : rest;
});
/** "Red dress" was rewritten to "blue dress": a back that still speaks of the red one is about another thing. More details in front do not harm it. */
export function staleBack(before, after, back) {
    const words = text => new Set((folded(text).match(/[\p{L}\p{N}]{3,}/gu) || []).filter(word => !/^(?:and|the|with|for|its|her|his|from|over)$/.test(word)));
    const now = words(after), behind = words(back);
    return Boolean(back) && [...words(before)].some(word => !now.has(word) && behind.has(word));
}
