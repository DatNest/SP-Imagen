// Collections of the photo wardrobe: colours, a random outfit, the cover and the mannequin.
// Pure rules and one text request: no DOM, no SillyTavern globals.
import { generateTextCompletion } from './text-api.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { visionReady, visionSettings } from './wardrobe-vision.js';
import { backdropLine, needsEnglish, wornText } from './wardrobe-closet.js';

const list = value => Array.isArray(value) ? value : [];
const oneLine = value => String(value ?? '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

// Colours --------------------------------------------------------------------

/** id: [label, dot, words in the description, words in the Russian name]. */
export const COLOURS = Object.freeze({
    black: ['Чёрное', '#1d1d20', /\b(?:black|ebony|onyx|jet)\b/, /черн/],
    white: ['Светлое', '#f3eee4', /\b(?:white|ivory|cream|creamy|pearl|off-white)\b/, /бел(?:ый|ая|ое|ые|ого|о-)|кремов|молочн|айвори/],
    grey: ['Серое', '#8d8f96', /\b(?:gr[ae]y|silver|silvery|charcoal|graphite)\b/, /(?:^|[^а-я])сер(?:ый|ая|ое|ые|ого|о-)|серебр|графит/],
    red: ['Красное', '#b3242f', /\b(?:red|burgundy|crimson|scarlet|maroon|wine|ruby)\b/, /красн|бордов|(?:^|[^а-я])ал(?:ый|ая|ое|ые)(?:[^а-я]|$)|винн|рубинов|багров/],
    pink: ['Розовое', '#e59ab4', /\b(?:pink|rose|blush|fuchsia|magenta|coral)\b/, /розов|фукси|коралл|пудров/],
    gold: ['Жёлтое', '#d2a63c', /\b(?:gold|golden|yellow|mustard|amber|orange)\b/, /желт|золот|горчич|оранж|янтар/],
    brown: ['Бежевое', '#9a7350', /\b(?:brown|beige|tan|camel|khaki|chocolate|taupe|sand|bronze|caramel)\b/, /коричн|беж|шоколадн|песочн|хаки|карамел|бронз/],
    green: ['Зелёное', '#4f7d52', /\b(?:green|olive|emerald|mint|sage|jade)\b/, /зелен|оливк|изумруд|мятн|шалфей/],
    blue: ['Синее', '#3f68a8', /\b(?:blue|navy|teal|turquoise|cyan|azure|indigo)\b/, /син(?:ий|яя|ее|ие|его)|голуб|бирюз|индиго/],
    purple: ['Фиолетовое', '#7d5aa6', /\b(?:purple|violet|lilac|lavender|plum|mauve)\b/, /фиолет|сирен|лилов|лаванд|сливов/],
});

/** Denim is blue unless another colour is named. */
const DENIM = /\b(?:denim|jeans)\b|джинс/;
/** Colours of the large garments. Buttons and trims come after "with" and do not make a dress golden. */
export function outfitColours(outfit) {
    const pieces = list(outfit?.pieces), large = pieces.filter(piece => ['full', 'outer', 'top', 'bottom'].includes(piece.slot));
    const found = new Set();
    for (const piece of large.length ? large : pieces) {
        const text = String(piece.text || '').toLowerCase().split(/ with | trimmed /)[0], label = String(piece.label || '').toLowerCase().replace(/ё/g, 'е').split(/ с(?:о)? /)[0];
        const own = Object.entries(COLOURS).filter(([, [, , english, russian]]) => english.test(text) || russian.test(label) || russian.test(text.replace(/ё/g, 'е'))).map(([id]) => id);
        for (const id of own.length || !DENIM.test(text + ' ' + label) ? own : ['blue']) found.add(id);
    }
    return found;
}

// Random outfit --------------------------------------------------------------

/** Never the outfit that is worn already, and never one the picture knows nothing about. */
export function randomOutfit(outfits, current = '', random = Math.random) {
    const ready = list(outfits).filter(outfit => outfit.pieces.length), other = ready.filter(outfit => outfit.id !== current);
    const pool = other.length ? other : ready;
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] || null;
}

/** Puts a new cover on a collection. Returns the file nobody needs any more. */
export function turnCover(item, path) {
    // "Убрать" has already put the good cover aside: it must survive the next one.
    const old = item.cover ? item.before : '';
    if (item.cover) item.before = item.cover;
    item.cover = path;
    return old;
}

// Mannequin ------------------------------------------------------------------

/** id: [label, words for the artist, colour of the preview]. */
export const MANNEQUIN = Object.freeze({
    figure: { female: ['Женский', 'feminine'], male: ['Мужской', 'masculine'], unisex: ['Унисекс', 'androgynous'] },
    age: { child: ['Ребёнок', 'child-size'], teen: ['Подросток', 'teenager-size'], adult: ['Взрослый', 'adult'], old: ['Пожилой', 'elderly and slightly stooped'] },
    colour: {
        white: ['Белый', 'white', '#eceae6'], ivory: ['Кремовый', 'warm ivory', '#dcc9ab'], black: ['Чёрный', 'black', '#2b2b30'], silver: ['Серебряный', 'silver', '#a9adb5'], gold: ['Золотой', 'gold', '#c79a3d'],
        rose: ['Розовый', 'dusty rose', '#cf95a0'], wine: ['Винный', 'deep burgundy', '#6e2433'], green: ['Изумрудный', 'emerald green', '#2f6b55'], blue: ['Синий', 'midnight blue', '#33496f'], lilac: ['Лиловый', 'pale lilac', '#a996c4'],
    },
    material: {
        matte: ['Матовый', 'with a smooth matte finish'], gloss: ['Глянцевый', 'with a high-gloss lacquered finish'], glitter: ['С блёстками', 'covered all over in fine sparkling glitter'], porcelain: ['Фарфор', 'made of glazed porcelain with a fine crackle'],
        wood: ['Дерево', 'made of stained polished wood with visible grain'], glass: ['Стекло', 'made of translucent frosted glass'], velvet: ['Бархат', 'upholstered in soft velvet'], metal: ['Металл', 'made of brushed metal'],
    },
});
const MANNEQUIN_DEFAULT = Object.freeze({ figure: 'female', age: 'adult', colour: 'ivory', material: 'matte' });
export const normalizeMannequin = raw => Object.fromEntries(Object.entries(MANNEQUIN_DEFAULT).map(([key, value]) => [key, Object.hasOwn(MANNEQUIN[key], raw?.[key]) ? raw[key] : value]));

/** Underwear and revealing things are shown on grown-up mannequins only. */
const GROWN = /\b(?:lingerie|under(?:wear|pants|garments?)|bras?|bralettes?|briefs|boxers|knickers|pant(?:y|ies)|thong|g-string|bikinis?|monokini|tankini|swim\w*|bodysuits?|teddy(?! (?:bear|coat|jacket|fleece))|night(?:gown|dress|shirt)s?|chemise|camisoles?|slip dress|nude|naked|corsets?|bustier|garters?|suspenders|fishnet|stockings?|negligee|nightie|babydoll|sheer|see-through|transparent|latex|harness|bodystocking|micro|topless|cleavage)\b/i;
const GROWN_RU = /бель[её]|лифчик|бюстгальт|трус(?:ы|ик|ов|ах|ам)|плавк|боди(?![а-яё])|стринг|монокини|танкини|бикини|ночн[а-яё]+ (?:сорочк|рубаш)|комбинаци|пеньюар|обнаж[её]н|корсет|бюстье|подвязк|чул(?:ки|ок)|прозрачн|просвечива|латекс|портупе|купальн|декольте/i;
export const grownOnly = outfit => outfit?.type === 'beach' || list(outfit?.pieces).some(piece => {
    const words = piece.text + ' ' + piece.label;
    return GROWN.test(words) || GROWN_RU.test(words) || (piece.slot === 'under' && !/\b(?:socks?|tights)\b|носк|гольф|колгот/i.test(words));
});
export const mannequinFor = (raw, outfit) => { const look = normalizeMannequin(raw); return ['child', 'teen'].includes(look.age) && grownOnly(outfit) ? { ...look, age: 'adult' } : look; };

export function mannequinWords(raw) {
    const look = normalizeMannequin(raw), word = key => MANNEQUIN[key][look[key]][1];
    return 'one elegant ' + word('figure') + ' ' + word('age') + ' display mannequin in ' + word('colour') + ', ' + word('material') + ', smooth faceless sculpted head';
}
const clothesOf = outfit => wornText({ ...outfit, partial: false }, outfit.pieces);

/** The user may edit the text. What the picture cannot do without is added even if the slot is gone. */
export function mannequinPrompt({ template = '', mannequin, outfit, backdrop = '' }) {
    const body = mannequinWords(mannequinFor(mannequin, outfit)), clothes = clothesOf(outfit);
    let text = String(template || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_mannequin;
    const behind = backdropLine(backdrop);
    if (behind && !text.includes('{{backdrop}}')) text = text.includes('|') ? text.replace(/\s*\|/, ', {{backdrop}} |') : text + ', {{backdrop}}';
    if (!text.includes('{{mannequin}}')) text = '{{mannequin}}, ' + text;
    if (!text.includes('{{clothes}}')) text += (text.includes('|') ? ', ' : ' | other, mannequin, ') + '{{clothes}}';
    return text.replaceAll('{{backdrop}}', () => behind || 'plain seamless backdrop').replaceAll('{{mannequin}}', () => body).replaceAll('{{clothes}}', () => clothes).replace(/\s*[\r\n]+\s*/g, ' ');
}

// Cover ----------------------------------------------------------------------

const MAX_LISTED = 40;
const IDEA_FORM = 'Answer with the description only, in English, in one line of comma-separated phrases. Do not use the | character.';

function paletteOf(outfits) {
    const count = new Map();
    for (const outfit of list(outfits)) for (const id of outfitColours(outfit)) count.set(id, (count.get(id) || 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => ({ gold: 'gold', brown: 'warm beige' })[id] || id);
}
/** Without a text model: the name of the collection and its colours still say something about it. */
export function plainIdea({ name, outfits }) {
    const palette = paletteOf(outfits);
    const theme = needsEnglish(name) ? '' : oneLine(name);
    return [theme && 'theme of ' + theme, palette.length ? palette.join(' and ') + ' colour palette' : '', 'sculptural set with draped fabric', 'dramatic studio light', 'confident calm pose'].filter(Boolean).join(', ');
}

export function ideaMessages({ prompt = '', name, wish = '', outfits, outfit }) {
    const say = item => oneLine(item.name) + ': ' + item.pieces.map(piece => oneLine(piece.text).slice(0, 90)).slice(0, 6).join('; ');
    const described = list(outfits).filter(item => item.pieces.length);
    return [{ role: 'user', content: [
        String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_cover, IDEA_FORM, '',
        'COLLECTION NAME: ' + oneLine(name), ...(oneLine(wish) ? ['WISH OF THE CLIENT: ' + oneLine(wish).slice(0, 400)] : []),
        'ON THE COVER: ' + say(outfit), 'ALL OUTFITS OF THE COLLECTION:', ...described.slice(0, MAX_LISTED).map(item => '- ' + say(item)),
    ].join('\n') }];
}
export function cleanIdea(answer) {
    const text = String(answer ?? '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').replace(/^\s*```\w*|```\s*$/g, ' ').replace(/[*_#"“”]+/g, ' ').replace(/[{}[\]<>]/g, ' ');
    const line = oneLine(text).replace(/^(?:description|cover|scene)\s*:\s*/i, '').replace(/[\s,.;]+$/, '');
    if (line.length <= 700) return line;
    return line.slice(0, 700).replace(/,[^,]*$/, '');
}
export async function coverIdea({ prompt, name, wish, outfits, outfit, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) return plainIdea({ name, outfits });
    let answer;
    try { answer = await generate(settings, ideaMessages({ prompt, name, wish, outfits, outfit }), signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не придумала сцену: ' + String(error?.cause?.message || error?.message || error).slice(0, 220) + ' Картинка не рисовалась.', { cause: error });
    }
    const idea = cleanIdea(answer);
    if (idea.length < 12 || needsEnglish(idea)) throw new Error('Текстовая модель ответила не то. Картинка не рисовалась, попробуй ещё раз.');
    return idea;
}

// Backdrop: one simple background for every outfit of a collection --------------

async function askBackdrop(content, { textApi, context, signal, generate }) {
    let answer;
    try { answer = await generate(visionSettings(null, textApi), [{ role: 'user', content }], signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не ответила про фон: ' + String(error?.cause?.message || error?.message || error).slice(0, 220), { cause: error });
    }
    const line = backdropLine(cleanIdea(answer).replace(/^backdrop\s*:\s*/i, '')), text = line.length > 300 ? line.slice(0, 300).replace(/,[^,]*$/, '') : line;
    if (!/[a-z]{3}/i.test(text) || needsEnglish(text)) throw new Error('Текстовая модель ответила не то. Попробуй ещё раз или впиши фон по-английски.');
    return text;
}
/** One text request. `previous`: the last invented backdrop when the user asks for another one. */
export async function backdropIdea({ prompt = '', name, wish = '', previous = '', idea = '', outfits, textApi, context, signal, generate = generateTextCompletion }) {
    if (!visionReady(visionSettings(null, textApi))) {
        if (oneLine(wish)) throw new Error('Чтобы придумать фон по пожеланию, подключи текстовую модель в настройках SP Imagen. Или впиши готовый фон по-английски.');
        const palette = paletteOf(outfits).slice(0, 2);
        return 'plain seamless ' + (palette.length ? 'backdrop in soft muted ' + palette.join(' and ') : 'pale grey backdrop') + ', soft studio light';
    }
    const described = list(outfits).filter(item => item.pieces.length);
    return askBackdrop([
        String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_backdrop, IDEA_FORM, '',
        'COLLECTION NAME: ' + oneLine(name), ...(oneLine(wish) ? ['WISH OF THE CLIENT: ' + oneLine(wish).slice(0, 400)] : []),
        ...(oneLine(idea) ? ['SCENE OF THE COVER: ' + oneLine(idea).slice(0, 700)] : []), ...(oneLine(previous) ? ['ALREADY OFFERED, INVENT A DIFFERENT ONE: ' + oneLine(previous)] : []),
        ...(described.length ? ['OUTFITS:', ...described.slice(0, MAX_LISTED).map(item => '- ' + item.pieces.map(piece => oneLine(piece.text).slice(0, 90)).slice(0, 6).join('; '))] : []),
    ].join('\n'), { textApi, context, signal, generate });
}
export async function backdropInEnglish({ text, textApi, context, signal, generate = generateTextCompletion }) {
    if (!visionReady(visionSettings(null, textApi))) throw new Error('Фон коллекции записан по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen или впиши фон по-английски.');
    return askBackdrop('Translate this description of a picture background into English for an illustrator. Keep every detail, add nothing. ' + IDEA_FORM + '\n\n' + oneLine(text), { textApi, context, signal, generate });
}

/** The name is written by the wardrobe itself, so the picture must stay without letters. */
export function coverPrompt({ entry = null, mannequin = null, outfit, idea = '' }) {
    const subject = /^(?:girl|boy|cat|dog|other)$/i.test(String(entry?.subject || '').trim()) ? entry.subject.trim().toLowerCase() : '';
    const appearance = oneLine(entry?.base).replace(/[\s,]+$/, '');
    const who = mannequin ? ['other', mannequinWords(mannequinFor(mannequin, outfit))] : [subject || 'other', appearance];
    return [mannequin ? 'no humans' : 'solo', !mannequin && subject && subject !== 'other' ? '1' + subject : '',
        'high-end fashion editorial composition', mannequin ? 'three-quarter view' : 'cowboy shot', 'one strong focal point', 'calm uncluttered lower part of the frame', 'clean image without any lettering', oneLine(idea)].filter(Boolean).join(', ')
        + ' | ' + [...who, clothesOf(outfit)].filter(Boolean).join(', ');
}
