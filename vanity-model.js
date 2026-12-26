// The dressing table asks a model: make-up, a manicure or a hairstyle read from a photo or invented from words.
// The answer is a list of separate things, the same ones that hang in the wardrobe as "makeup", "nails" and "hair".
import { realThing } from './nothing-on.js';
import { generateTextCompletion } from './text-api.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { cleanPieceText, normalizePiece } from './wardrobe-closet.js';
import { aboutNails, fingerNails, isOwnSlot, isPaint, nailWords, paintKind } from './wardrobe-paint.js';
import { askVision, jsonCandidates, visionReady, visionSettings } from './wardrobe-vision.js';

/** Always added after the instruction the user may edit: the table reads the answer by this form. */
const makeupFormat = nails => [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"name of the look in Russian","items":[{"slot":"makeup","en":"glossy deep berry lipstick with a darker outline and soft blurred edges","short":"berry lipstick","ru":"ягодная глянцевая помада"}]}',
    nails ? 'slot: "makeup" for everything on the face, "nails" for fingernails and toenails. The nails belong to this list too, unless the wish leaves them out.' : 'slot: always "makeup". Only the face: the nails have a list of their own, leave them out.',
    'One item for each thing: lipstick, eyeliner, eyeshadow, mascara or lashes, blush, contour, bronzer, highlighter, brows, beauty marks, face gems, face paint' + (nails ? ', nails' : '') + '. Never two things in one item.',
    'Eyeshadow of several shades: one item for each shade, always with its place on the eye and how it is blended there. Eyeliner: its thickness, length and the direction of the wing. Lipstick: how its edge looks and whether it goes beyond the contour.',
    'Face paint and character make-up: one item for each painted detail, named face paint, with its exact place, side, number and size: black face paint with a small rounded patch on the tip of the nose, white face paint with three tiny dots right under the lower lash line of both eyes.',
    'en: one phrase in English: the effect (matte, satin, glossy, wet-look, liquid metal, metallic, shimmer, glitter, duochrome or any other), the colour and the name of the thing first, then "with" and its shape, place and details. For eyeshadow and lipstick always name the effect that can be seen. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'short: the same thing in 2 to 4 words for a picture where the face or the hand is small, with the effect when it catches the eye: liquid silver eyeshadow. Leave it empty when nobody would notice it from a few steps away. Of several shades of eyeshadow only the most noticeable one gets it.',
    'name and ru: in Russian, named as the instruction above says. If it says nothing about names, keep them short.',
    'The colour in en is the exact shade in two or three words and stands before the name of the thing: dusty greyish mauve eyeshadow, cold blue-based cherry lipstick and so on, any shade there is. Never a bare red, pink, brown or purple. For a skin-like shade write which beige it is: rosy beige, peach beige, caramel beige and so on.',
].join('\n');

const NAILS_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"name of the manicure in Russian","items":[{"slot":"nails","en":"long almond glossy sheer smoky lilac nail tips with a milky edge and thin gold lines on one of them","ru":"дымчато-сиреневый миндаль с золотом"}]}',
    'The example only shows the form. Take none of its details.',
    'The first item is the whole manicure. The second one is only for the toenails, leave it out when there are none: begin its details after the word toenails. No other items.',
    'The words nail tips are written once in an item, as the name of the whole: they are false nails on a stand, and the program puts them on the hands by itself. After it say "on one of them", "at the base", "at the end", "the back side". Never name hands, fingers, fingertips, cuticles or skin.',
    'en: one short phrase in English: the length, the shape, the finish and the main colour first, then the words nail tips, then "with" and the details joined by "and". Only the details that are seen first, a few words for each: none for a plain manicure, one or two for a usual one, five for the most complicated design and never more. What the wish of the player names stays all the same. A gradient is one detail: a gradient from milky white at the base to navy at the end. No commas, semicolons or brackets inside it. Do not use the words no, not, without, or.',
    'name and ru: in Russian, named as the instruction above says. If it says nothing about names, keep them short.',
    'The colour in en is the exact shade in two or three words and stands before the words nail tips: brown-toned raspberry nail tips and so on, any shade there is. Never a bare red, pink, brown or purple. For a skin-like shade write which beige it is: rosy beige, peach beige, caramel beige and so on.',
].join('\n');
const HAIR_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"name of the hairstyle in Russian","items":[{"slot":"hair","en":"high bun of small tight curls with a long curly tail falling out of it in front over the right shoulder down to the chest and sleek flat-combed sides and two thin chin-length spiral ringlets in front of the ears and baby hairs in small waves at the temples","ru":"высокий пучок с кудрявым хвостом"},{"slot":"hair","en":"wispy curtain bangs","ru":"лёгкая чёлка-шторка"}]}',
    'The example only shows the form. Take none of its details.',
    'The first item is the whole hairstyle with all of its parts, baby hairs and loose strands too. The second one is only for the fringe, leave it out when there is no fringe. No other items.',
    'en: one phrase in English, as long as its details need and no longer. It starts with the main part of the hairstyle, together with its number and the shape of its strands: high bun of small tight curls, crown of two thick loose braids, low sleek ponytail, long loose wavy hair. Then "with" and everything else: the other parts and how they are joined, how the rest of the hair lies (sleek or loose, combed or tousled), where each part hangs and how far down it reaches, the parting, the loose strands, the small hairs, ribbons, pins. For everything that hangs always say what lies in front of which shoulder and what goes behind the back: long loose hair in big soft curls with one half brought forward over the left shoulder down to the waist and the rest falling behind the back. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'name and ru: in Russian, named as the instruction above says. If it says nothing about names, keep them short, ru with the main parts of the hairstyle.',
].join('\n');
const SHELF_FORMAT = [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"name of the whole in Russian","items":[{"en":"small black crescent moon tattoo with thin lines on the left collarbone","short":"small moon tattoo","ru":"маленький полумесяц"}]}',
    'The item above only shows the form. One item for each separate thing of the category, never two things in one item.',
    'en: one phrase in English: colour, material or finish and the name of the thing first, then "with" and its shape, size and details, then where it is on the body and on which side. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
    'short: the same thing in 2 to 5 words for a picture where it is small, together with its place. Leave it empty when nobody would notice it from a few steps away.',
    'name and ru: in Russian, named as the instruction above says. If it says nothing about names, keep them short.',
].join('\n');
/** What the model is told about a category: the words of the player, or its name alone. */
export const categoryWords = shelf => { const about = String(shelf?.about || '').replace(/\s+/g, ' ').trim(); return about ? shelf.name + ' (' + about + ')' : String(shelf?.name || ''); };
/**
 * "A dragon on the shoulder" does not say that it is a tattoo: a thing described by hand gets the name of its category.
 * A short explanation says it better than the name. A long one is an instruction for the model and must not get into the picture.
 * English words go to the artist as they are typed.
 */
export function shelfWords(text, shelf) {
    const words = String(text ?? '').trim(), about = String(shelf?.about || '').split(/[.,:;()\n]/)[0].trim(), lower = words.toLowerCase();
    const name = about && about.split(/\s+/).length <= 4 ? about : String(shelf?.name || '').trim();
    if (!words || !name || !/[а-яё]/i.test(words) && /[a-z]/i.test(words)) return words;
    const stems = (name + ' ' + shelf.name).toLowerCase().split(/[^\p{L}]+/u).filter(word => word.length > 2).map(word => word.slice(0, Math.max(3, word.length - 2)));
    return stems.some(stem => lower.includes(stem)) ? words : name + ' — ' + words;
}
/** Everything that differs between the shelves of the table. */
const PARTS = {
    makeup: { format: makeupFormat, list: 'списком косметики', other: 'Тут только ногти. Добавь это на полке «Маникюр».', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не увидела на фото макияжа. Попробуй картинку покрупнее или опиши мейк словами. Маникюр читается на своей полке.',
        unnamed: 'Модель не назвала макияжа. Опиши желание подробнее.', unready: 'Чтобы придумать мейк по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или положи косметику в ящик вручную.', failed: 'Текстовая модель не придумала мейк: ' },
    nails: { format: () => NAILS_FORMAT, list: 'описанием маникюра', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не разглядела ногти. Попробуй картинку, где руки крупнее, или опиши маникюр словами.',
        unnamed: 'Модель не назвала маникюр. Опиши желание подробнее.', unready: 'Чтобы придумать маникюр по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или опиши ногти в ящике вручную.', failed: 'Текстовая модель не придумала маникюр: ' },
    hair: { format: () => HAIR_FORMAT, list: 'описанием причёски', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не разглядела причёску. Попробуй картинку покрупнее или опиши её словами.',
        unnamed: 'Модель не назвала причёску. Опиши желание подробнее.', unready: 'Чтобы придумать причёску по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или опиши причёску в ящике вручную.', failed: 'Текстовая модель не придумала причёску: ' },
};

const infoOf = (part, shelf) => PARTS[part] || {
    format: () => SHELF_FORMAT, list: 'списком', wished: 'С таким пожеланием модель ничего не взяла с фото. Поправь пожелание или попробуй картинку покрупнее.', unseen: 'Модель не нашла на фото ничего для категории «' + (shelf?.name || '') + '». Попробуй картинку покрупнее или объясни категорию подробнее: карандаш рядом с ней.',
    unnamed: 'Модель ничего не назвала. Опиши желание подробнее.', unready: 'Чтобы придумать по словам, нужна текстовая модель. Подключи её в настройках SP Imagen или опиши всё вручную.', failed: 'Текстовая модель не ответила: ',
};
/**
 * Returns { name, pieces } or throws a message that is safe to show. `part`: 'makeup', 'nails', 'hair' or the id of an own category.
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
            const english = text => cleanPieceText(String(text || '').replace(/[,;]+/g, ' ')), text = realThing(english(item?.en));
            let asked = String(item?.slot || '').trim().toLowerCase();
            // "fingernails", "manicure", or no word at all on the shelf where everything is nails.
            if (/nail|manicure|pedicure/.test(asked) || !asked && part === 'nails') asked = 'nails';
            const kind = paintKind(text) || (isPaint({ slot: asked }) ? asked : '');
            // A dress or an earring on the photo does not belong on this table, a braid does not belong among the lipsticks.
            // "Silver gems" among the nails are not the gems of a face.
            const slot = isOwnSlot(part) ? part : part === 'nails' ? kind === 'nails' || asked === 'nails' ? 'nails' : '' : (kind === 'hair') === (part === 'hair') ? kind : '';
            const list = part === 'makeup' && slot === 'nails' && nails !== true ? spare : pieces;
            const said = words => slot === 'nails' ? fingerNails(part === 'nails' ? nailWords(words) : words) : words;
            const piece = slot && text ? normalizePiece({ slot, text: said(text), label: item?.ru, ...(typeof item?.short === 'string' ? { brief: said(realThing(english(item.short))) } : {}) }) : null;
            const key = piece?.text.toLowerCase();
            if (!piece || seen.has(key)) continue;
            seen.add(key); list.push(piece);
        }
        if (!pieces.length && nails === 'alone') pieces.push(...spare);
        if (!pieces.length) throw new Error(spare.length ? infoOf(part).other : nothing);
        return { name: String(data.name || '').replace(/\s+/g, ' ').trim(), pieces };
    }
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не ' + infoOf(part).list + (answer ? ': «' + answer + '»' : '') + '. Попробуй ещё раз.');
}

function instruction(prompt, part, way, nails, shelf) {
    const text = String(prompt || '').trim() || CODE_PROMPT_DEFAULTS[(isOwnSlot(part) ? 'shelf' : part) + '_' + way], end = '\n\n' + infoOf(part, shelf).format(nails);
    if (!isOwnSlot(part)) return text + end;
    // An edited text may have lost the place for the category. The model must know it all the same.
    return (text.includes('{{category}}') ? text.replaceAll('{{category}}', () => categoryWords(shelf)) : text + '\n\nTHE CATEGORY\n' + categoryWords(shelf)) + end;
}

export function photoMessages(imageDataUrl, hint = '', prompt = '', part = 'makeup', nails = aboutNails(hint), shelf = null) {
    const note = String(hint || '').trim();
    return [{ role: 'user', content: [
        { type: 'text', text: instruction(prompt, part, 'photo', nails, shelf) + (note ? '\n\nTHE WISH OF THE USER\nIt decides what to take from the image and what to leave out, and it is stronger than the rules above about the content. The answer format stays the same.\n' + note : '') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
    ] }];
}
export const wordsMessages = (wish, prompt = '', part = 'makeup', nails = aboutNails(wish), shelf = null) => [{ role: 'user', content: instruction(prompt, part, 'words', nails, shelf) + '\n\nThe wish of the client:\n' + String(wish || '').trim() }];

/** `extra`: more for the model, in the words of the program. `nails`: this make-up was read together with the nails before, so they are read again. */
export async function lookFromPhoto({ imageDataUrl, hint = '', prompt = '', part = 'makeup', nails = false, shelf = null, extra = '', ...ask }) {
    const both = nails === true || aboutNails(hint), messages = photoMessages(imageDataUrl, hint, prompt, part, both, shelf);
    // The common bag asks about one thing, not about a whole face.
    if (extra) messages[0].content[0].text += '\n\n' + extra;
    return parseLook(await askVision({ messages, ...ask }), infoOf(part, shelf)[String(hint || '').trim() ? 'wished' : 'unseen'], part, both || nails);
}
/** One text request, no picture is drawn. `nails` as above. */
export async function lookFromWords({ wish, prompt = '', part = 'makeup', nails = false, shelf = null, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi), both = nails === true || aboutNails(wish);
    if (!visionReady(settings)) throw new Error(infoOf(part, shelf).unready);
    let answer;
    try { answer = await generate(settings, wordsMessages(wish, prompt, part, both, shelf), signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error(infoOf(part, shelf).failed + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    return parseLook(answer, infoOf(part, shelf).unnamed, part, both || nails);
}
