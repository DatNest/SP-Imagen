// Turning a clothing photo into separate garments with a vision-capable text model.
// The photo goes only to the connection the user picked; nothing is retried automatically.
import { isSkin, realThing } from './nothing-on.js';
import { normalizeTextApiSettings, generateTextCompletion, isTokenLimit } from './text-api.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { CLOSET_SLOTS, CLOSET_TYPES, cleanPieceText, needsEnglish, normalizePiece, looksPartial } from './wardrobe-closet.js';
import { PAINT_SLOTS, fingerNails, isOwnSlot, isPaint, paintKind, spoken } from './wardrobe-paint.js';
import { guessSlot } from './wardrobe-story.js';

const plainWords = text => String(text || '').replace(/\s+/g, ' ').trim();
/** Always added after the instruction the user may edit: the wardrobe reads the answer by this form. `types`: categories the user has made. */
const answerFormat = types => [
    'ANSWER FORMAT',
    'Return one JSON object and nothing else:',
    '{"name":"outfit name in Russian","type":"casual","complete":true,"items":[{"slot":"top","en":"the garment in English, described as told above","ru":"то же по-русски"}]}',
    'type: one of ' + [...Object.keys(CLOSET_TYPES), ...types.map((type, index) => 'own' + (index + 1))].join(', ') + '.',
    ...(types.length ? ['The user has categories of their own: ' + types.map((type, index) => 'own' + (index + 1) + ' = ' + plainWords(type.name) + (type.about ? ' (' + plainWords(type.about) + ')' : '')).join('; ') + '. If the outfit clearly fits one of them, answer it and not a usual type. If none of them fits, choose a usual type.'] : []),
    'complete: true when the image shows a whole outfit, false when it shows only separate garments (for example just a jacket or just shoes).',
    'slot: one of ' + Object.keys(CLOSET_SLOTS).filter(slot => !Object.hasOwn(PAINT_SLOTS, slot)).join(', ') + '. outer = coats and jackets; full = dresses, jumpsuits, one-piece swimsuits; under = underwear, tights, stockings, socks; head = hats and hair accessories; acc = everything else.',
    'en: one phrase in English per garment. No commas, semicolons or brackets inside it: join details with "and". Name only this garment, never another one it touches. Do not use the words no, not, without, or. Never write "at the top": say upper edge.',
    'name and ru: in Russian, named as the instruction above says. If it says nothing about names, keep them short.',
    'Order items from the outermost and largest to the smallest.',
].join('\n');

/** Asked for here, and not in the text the user may edit: a prompt of one's own reads make-up too. */
const PAINT_FORMAT = [
    '',
    'MAKE-UP AND NAILS',
    'Besides the clothes, look at the make-up and the nails of the same person, even if the text above says to ignore the face. Add them to "items" as separate things:',
    '{"slot":"makeup","en":"glossy deep berry lipstick with a darker outline and soft blurred edges","short":"berry lipstick","ru":"ягодная глянцевая помада"}',
    'slot "makeup": one item for each of these that is clearly put on: lipstick, eyeliner, eyeshadow, false lashes, blush, highlighter, brows, face gems, face paint. slot "nails": one item for the fingernails, described as if they were taken off the hand: a set of false nail tips with their length, shape, finish, colour and design in a few words, at most five short details and only for the most complicated design, a drawing on a single one as "on one of them" and never on a finger, and one for painted toenails. Write the words nail tips once in the item, the program puts them on the hands by itself, and name no hands, fingers, cuticles or skin there.',
    'en: the effect (matte, satin, glossy, wet-look, liquid metal, metallic, shimmer, glitter, duochrome or any other), the colour and the name of the thing first, then "with" and its shape, place and details. For eyeshadow and lipstick always name the effect that can be seen. When the face is large enough: one item for each shade of eyeshadow with its place on the eye and how it is blended, the thickness, length and direction of the eyeliner wing, and how the edge of the lipstick looks. Face paint and character make-up: one item for each painted detail, named face paint, with its exact place, side, number and size: black face paint with a small rounded patch on the tip of the nose, white face paint with three tiny dots right under the lower lash line of both eyes. short: the same thing in 2 to 4 words for a picture where the face or the hand is small. Leave short empty when nobody would notice it from a few steps away.',
    'Describe only what is painted or glued on, never the face, its features, the skin, the colour of the eyes or the age. Natural-looking lips, eyes and nails are not items: if there is no visible make-up, add nothing. The colour of make-up and nails is the exact shade in two or three words before the name of the thing, never a bare red or pink: dusty greyish mauve eyeshadow and so on, any shade there is. For a skin-like shade write which beige it is: rosy beige, peach beige, caramel beige and so on.',
    '"complete" and "type" are still decided by the clothes alone. If the image shows only make-up or only nails, return only them and "complete": false.',
].join('\n');

/** Asked for by the player: NovelAI knows the exact tags best. The plain words stay for everything that has no tag. */
const TAG_FORMAT = [
    '',
    'DANBOORU TAGS',
    'Build "en" of every garment, shoe and accessory from the words of exact Danbooru clothing tags wherever such a tag exists: turtleneck sweater, off-shoulder dress, high-waist skirt, puffy sleeves, frilled collar, thighhighs. Write them with spaces, without underscores.',
    'Order: the colour together with the tag of the garment, then "with", then the tags of its cut, sleeves, neckline, pattern and trims joined by "and".',
    'What no tag says stays in plain words in the same phrase: the side, the place, the number, an uneven hem, a rare material. Never drop a detail because it has no tag, and never invent a tag.',
    'It is still one phrase for one garment, without commas. Example of the form: black ribbed turtleneck sweater with long sleeves and sleeves past wrists and a hem slanting from the left ribs down to the right hip',
].join('\n');

export function visionMessages(imageDataUrl, hint = '', prompt = '', makeup = true, tags = false, types = []) {
    const note = String(hint || '').trim();
    return [{
        role: 'user',
        content: [
            { type: 'text', text: (String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_photo) + '\n\n' + answerFormat(types) + (makeup ? '\n' + PAINT_FORMAT : '') + (tags ? '\n' + TAG_FORMAT : '') + (note ? '\nThe user adds: ' + note : '') },
            { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
    }];
}

export function jsonCandidates(raw) {
    const text = String(raw || '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ');
    const out = [];
    // Balanced objects, longest first: a model may add a preface with its own braces.
    for (let start = text.indexOf('{'); start >= 0 && out.length < 20; start = text.indexOf('{', start + 1)) {
        let depth = 0, quoted = false;
        for (let i = start; i < text.length; i++) {
            const char = text[i];
            if (quoted) { if (char === '\\') i++; else if (char === '"') quoted = false; continue; }
            if (char === '"') quoted = true;
            else if (char === '{') depth++;
            else if (char === '}' && --depth === 0) { out.push(text.slice(start, i + 1)); break; }
        }
    }
    return out.sort((a, b) => b.length - a.length);
}

/** A model that thinks in tags writes them as a list all the same: "black_dress, long_sleeves" → "black dress with long sleeves". */
export const tagPhrase = text => {
    const [first = '', ...rest] = String(text || '').replace(/(\w)_(?=\w)/g, '$1 ').split(/\s*[,;]+\s*/).filter(Boolean);
    return first + (rest.length ? (/\swith\s/i.test(first) ? ' and ' : ' with ') + rest.map(part => part.replace(/^(?:with|and)\s+/i, '')).join(' and ') : '');
};
// The names of shelves a model makes up when it does not take one from the list.
const SHELVES = Object.freeze(Object.fromEntries(Object.entries({
    acc: 'accessory accessories jewelry jewellery bag bags belt belts scarf scarves gloves glasses eyewear watch other', head: 'headwear headgear hat hats cap hair_accessory hair_accessories',
    under: 'underwear undergarment undergarments lingerie hosiery legwear socks stockings tights', outer: 'outerwear coat jacket', shoes: 'shoe footwear', hair: 'hairstyle haircut',
    full: 'dress one_piece onepiece full_body fullbody swimsuit swimwear jumpsuit', top: 'tops upper upper_body', bottom: 'bottoms lower lower_body', makeup: 'make_up', nails: 'nail manicure',
}).flatMap(([slot, names]) => names.split(' ').map(name => [name, slot]))));
/** "shirt" or "pants" instead of "top" and "bottom": the thing itself tells where it hangs, and not everything goes to the accessories. */
function shelfOf(asked, text) {
    const name = asked.replace(/[\s_-]+/g, '_');
    if (isOwnSlot(asked)) return asked;
    if (Object.hasOwn(SHELVES, name)) return SHELVES[name];
    const guess = guessSlot(text);
    return guess === 'acc' ? guessSlot(asked) : guess;
}
/** Returns {name,type,partial,pieces} or throws a message that is safe to show. `makeup`: whether it was asked for, `tags`: whether tags were, `types`: the same own categories. */
export function parseVisionOutfit(raw, makeup = true, tags = false, types = []) {
    for (const candidate of jsonCandidates(raw)) {
        let data;
        try { data = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch { continue; }
        if (!data || !Array.isArray(data.items)) continue;
        const seen = new Set(), pieces = [];
        for (const item of data.items) {
            const asked = String(item?.slot || '').trim().toLowerCase();
            const english = text => cleanPieceText(String(text || '').replace(/[,;]+/g, ' ')), named = english(tags ? tagPhrase(item?.en) : item?.en), text = realThing(named);
            if (named && (!text || isSkin(text))) continue; // "no shoes" and "bare torso" are not things
            // "acc" is the shelf for everything else: a lipstick there is still a lipstick.
            const listed = Object.hasOwn(CLOSET_SLOTS, asked), slot = listed && asked !== 'acc' ? asked : paintKind(text) || (listed ? asked : shelfOf(asked, text));
            const piece = normalizePiece({ slot, text: slot === 'nails' ? fingerNails(text) : text, label: item?.ru, ...(typeof item?.short === 'string' ? { brief: english(item.short) } : {}) });
            const key = piece?.text.toLowerCase();
            if (!piece || seen.has(key) || !makeup && isPaint(piece) || slot === 'hair') continue; // a hairstyle is taken to the dressing table on purpose, never by the way
            seen.add(key); pieces.push(piece);
        }
        if (!pieces.length) throw new Error('Модель не нашла на фото одежды. Попробуй другой кадр или добавь вещи вручную.');
        const type = String(data.type || '').trim().toLowerCase();
        // "own2", "own2 = Gothic" or the bare name of the category.
        const number = Number(/^own[\s_-]*(\d+)(?!\d)/.exec(type)?.[1]), mine = types[number - 1] || types.find(one => plainWords(one.name).toLowerCase() === type);
        const kind = Object.hasOwn(CLOSET_TYPES, type) ? type : mine?.id || 'other';
        return {
            name: String(data.name || '').replace(/\s+/g, ' ').trim(),
            type: kind,
            partial: data.complete === false || looksPartial(kind, pieces),
            pieces,
        };
    }
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не списком вещей' + (answer ? ': «' + answer + '»' : '') + '. Проверь, что она умеет смотреть картинки.');
}

/** The limit for a photo: the player's own number, otherwise the director's. */
export const visionTokens = (vision, textApi) => isTokenLimit(vision?.maxTokens) ? Number(vision.maxTokens) : normalizeTextApiSettings(textApi).maxTokens;
const VISION_PLACE = 'Гардероб → Настройки гардероба → «Токенов на ответ»';

/** The request settings for a photo: the director's own model or a separate connection. */
export function visionSettings(vision, textApi) {
    const base = normalizeTextApiSettings(textApi);
    // These options belong to the director's text format and can break a picture request.
    // The jailbreak goes along only when the player has ticked «Jailbreak в гардеробе и Студии».
    const jailbreak = base.jailbreak && base.jailbreakWardrobe && Boolean(base.jailbreakText.trim());
    const quiet = { streaming: false, jsonMode: false, jailbreak, jailbreakText: jailbreak ? base.jailbreakText : '', maxTokens: visionTokens(vision, textApi), waitMinutes: base.waitMinutes };
    // The hint about a cut answer names the field the number has come from.
    if (isTokenLimit(vision?.maxTokens)) quiet.limitPlace = VISION_PLACE;
    if (vision?.mode === 'st') return normalizeTextApiSettings({ ...quiet, mode: 'st', profileId: vision.profileId });
    if (vision?.mode === 'direct') return normalizeTextApiSettings({
        ...quiet, mode: 'direct', endpoint: vision.endpoint, approvedOrigin: vision.approvedOrigin, apiKey: vision.apiKey, model: vision.model,
    });
    return { ...base, ...quiet };
}

export function visionReady(settings) {
    return settings.mode === 'st' ? Boolean(settings.profileId) : Boolean(settings.endpoint && settings.apiKey && settings.model);
}

/** One request with a picture. The answer is the plain text of the model. */
export async function askVision({ messages, vision, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(vision, textApi);
    if (!visionReady(settings)) throw new Error('Не выбрано, какая модель смотрит на фото. Открой настройки гардероба.');
    if (settings.mode === 'st') {
        const service = context?.ConnectionManagerRequestService;
        const kind = (() => { try { return service?.validateProfile?.(service.getProfile(settings.profileId))?.selected; } catch { return undefined; } })();
        if (kind && kind !== 'openai') throw new Error('Этот профиль работает с обычным текстом и не принимает картинки. Выбери профиль Chat Completion.');
    }
    try { return await generate(settings, messages, signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        // SillyTavern hides the provider's reason in `cause`.
        const reason = String(error?.cause?.message || error?.message || error);
        const blind = /HTTP (?:400|404|415|422)\b|Bad Request|API request failed/.test(reason) ? ' Скорее всего, эта модель не принимает картинки: выбери другую в настройках гардероба.' : '';
        throw new Error('Модель не посмотрела фото: ' + reason + blind, { cause: error });
    }
}
export async function describeClothes({ imageDataUrl, hint = '', prompt = '', makeup = true, tags = false, types = [], ...ask }) {
    const asked = [...types]; // the list may change while the model is looking
    return parseVisionOutfit(await askVision({ messages: visionMessages(imageDataUrl, hint, prompt, makeup, tags, asked), ...ask }), makeup, tags, asked);
}

export const needsTranslation = pieces => pieces.some(piece => spoken(piece).some(needsEnglish));

/** One request for everything that is still in Russian. The result is stored, so the wording never changes again. */
export async function translateWords({ texts, prompt = '', tags = false, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) throw new Error('Вещи записаны по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen или впиши перевод вручную.');
    const answer = String(await generate(settings, [{
        role: 'user',
        content: (String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_translate)
            + (tags ? '\nWhere an exact Danbooru tag names a garment or its detail, use the words of that tag, with spaces and without underscores. Everything else stays in plain words.' : '')
            + '\nNo commas, semicolons or brackets inside a phrase. Return only a JSON array of strings, one for each input, in the same order.\n' + JSON.stringify(texts),
    }], signal, context)).replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ');
    let list = null;
    try { list = JSON.parse(answer.slice(answer.indexOf('['), answer.lastIndexOf(']') + 1)); } catch { /* reported below */ }
    if (!Array.isArray(list) || list.length !== texts.length || list.some(text => typeof text !== 'string' || !cleanPieceText(text) || needsEnglish(text)))
        throw new Error('Не получилось перевести вещи на английский. Попробуй ещё раз или впиши перевод вручную.');
    return list.map(text => cleanPieceText(text.replace(/[,;]+/g, ' ')));
}
