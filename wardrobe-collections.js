// Collections of the photo wardrobe: colours, a random outfit, the cover and the mannequin.
// Pure rules and one text request: no DOM, no SillyTavern globals.
import { dropNothing } from './nothing-on.js';
import { generateTextCompletion } from './text-api.js';
import { CODE_PROMPT_DEFAULTS } from './code-prompts.js';
import { jsonCandidates, visionReady, visionSettings } from './wardrobe-vision.js';
import { backdropLine, farPieces, needsEnglish, wornText } from './wardrobe-closet.js';
import { restyleEntry } from './wardrobe-hair.js';
import { NO_FACE, frameClothes, isDrawView, straight } from './draw-view.js';
import { backPieces, hasClothes, isPaint, undressed, wornNails, youngWear } from './wardrobe-paint.js';
import { bareThings, bareWords, youngWords } from './wardrobe-bare.js';
import { isYoung } from './prompt-import.js';
import { looseCover, withoutHiddenFigure } from './loose-fit.js';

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
    const all = list(outfit?.pieces), pieces = hasClothes(all) ? all.filter(piece => !isPaint(piece)) : all, large = pieces.filter(piece => ['full', 'outer', 'top', 'bottom'].includes(piece.slot));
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
export function turnCover(item, path, shot = null) {
    // "Убрать" has already put the good cover aside: it must survive the next one.
    const old = item.cover ? item.before : '';
    if (item.cover) { item.before = item.cover; item.shotBefore = item.shot || null; }
    item.cover = path; item.shot = shot;
    return old;
}

/**
 * Who and what «Только картинка» draws, and the words about it. `shot` is what the cover was made of; the rest is the window as it is now:
 * the open person, the choice «Кто на обложке» (`picked`: made by hand) and the outfit chosen by hand. What was chosen by hand wins.
 * Nothing chosen in «В каком образе» means «Случайный» there and here: every picture takes another outfit.
 */
export function repeatCover(shot, { who, onMannequin, outfitId, picked, roster, wearable }) {
    const find = (person, key) => wearable(person).find(outfit => outfit.id === key && outfit.pieces.length);
    const kept = shot.who ? roster.find(person => person.key === shot.who) : null;
    let own = picked || shot.who === null, person = !own && kept || who;
    // An outfit of the open person that the one on the cover does not have: then the open person is meant.
    if (outfitId && !find(person, outfitId) && person !== who) { own = true; person = who; }
    // Without a card in the library there is nobody to draw.
    const dummy = own ? onMannequin : !shot.who || !person?.inLibrary, outfit = outfitId ? find(person, outfitId) : null;
    const model = dummy ? (onMannequin ? '' : 'на манекене') : person !== who || onMannequin || shot.who && person.key !== shot.who ? 'герой: ' + person.name : '';
    const lost = !own && shot.who && !kept?.inLibrary ? '. Героя с этой обложки больше нет в библиотеке' : '';
    const note = 'та же сцена' + (outfit ? ', образ «' + outfit.name + '»' : ', случайный образ') + (model ? ', ' + model : '') + lost
        + (outfit ? '' : '. Нужен определённый — выбери его в «В каком образе»');
    return { who: person, onMannequin: dummy, outfitId: outfit?.id || '', note };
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
export const grownOnly = outfit => outfit?.type === 'beach' || outfit?.bare === true || list(outfit?.pieces).some(piece => {
    if (isPaint(piece)) return false;
    const words = piece.text + ' ' + piece.label;
    return GROWN.test(words) || GROWN_RU.test(words) || (piece.slot === 'under' && !/\b(?:socks?|tights)\b|носк|гольф|колгот/i.test(words));
});
/** The outfit without the things that are not drawn this time. `bare`: nothing on the body is left, so the mannequin is a grown-up one. */
export const lessThings = (outfit, without) => { const pieces = list(outfit?.pieces).filter(piece => !without.has(piece.id)); return { ...outfit, pieces, ...(undressed(list(outfit?.pieces), pieces) ? { bare: true } : {}) }; };
export const mannequinFor = (raw, outfit) => { const look = normalizeMannequin(raw); return ['child', 'teen'].includes(look.age) && grownOnly(outfit) ? { ...look, age: 'adult' } : look; };

export function mannequinWords(raw) {
    const look = normalizeMannequin(raw), word = key => MANNEQUIN[key][look[key]][1];
    return 'one elegant ' + word('figure') + ' ' + word('age') + ' display mannequin in ' + word('colour') + ', ' + word('material') + ', smooth faceless sculpted head';
}
/** A garment for the text model. False nails belong to the dressing table: in a scene they are nails. */
const inWords = piece => oneLine(wornNails(piece));
const clothesOf = (outfit, painted = true) => wornText({ ...outfit, partial: false }, farPieces(outfit.pieces.filter(piece => painted || !isPaint(piece))));

/** Light named in the backdrop. "Light blue" and "light snow" are not light. */
const OWN_LIGHT = /\b(?:(?:side|back|rim|moon|sun|candle|lamp|spot|flood|street|torch|under)[ -]?light\w*|lighting|lights|lit|\w+ light(?=$|[,.;]| (?:from|on|at|behind|through|of|and)\b)|glow\w*|neon|sunset|sunrise|dusk|dawn|twilight|golden hour|night\w*|shadows?|low[ -]key|chiaroscuro)\b/i;
/** The user may edit the text. What the picture cannot do without is added even if the slot is gone. */
/** `view`: the «Ракурс» of the drawing window. The whole figure is the old picture, a closer one takes the place of "full body" and of the clothes it cuts off. */
export function mannequinPrompt({ template = '', mannequin, outfit, backdrop = '', back = false, view = '' }) {
    const turned = back ? backPieces(outfit.pieces.filter(piece => !isPaint(piece))) : [];
    const frame = isDrawView(view) && view !== 'full body' ? view : '';
    const body = mannequinWords(mannequinFor(mannequin, outfit)), clothes = frameClothes(clothesOf(turned.length ? { ...outfit, pieces: turned } : outfit, false), frame); // a faceless head wears no make-up
    let text = String(template || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_mannequin;
    const ours = text === CODE_PROMPT_DEFAULTS.wardrobe_mannequin;
    if (frame) text = /\bfull[ -]body\b/i.test(text) ? text.replace(/\bfull[ -]body\b/gi, frame) : frame + ', ' + text;
    const behind = backdropLine(backdrop);
    // The camera of our own text is straight too; a text edited by the player keeps the camera of the player.
    if (ours) text = text.replace(/\s*\|/, () => (', ' + straight(backdrop)).replace(/, $/, '') + ' |');
    if (back) text = /\bfront view\b/i.test(text) ? text.replace(/\bfront view\b/gi, 'from behind, back view') : 'from behind, back view, ' + text;
    // Our boutique light would argue with the light of the backdrop. A text edited by the user stays as it is.
    if (ours && OWN_LIGHT.test(behind)) text = text.replace('soft boutique light, ', '').replace('soft shadow on the floor, ', '');
    if (behind && !text.includes('{{backdrop}}')) text = text.includes('|') ? text.replace(/\s*\|/, ', {{backdrop}} |') : text + ', {{backdrop}}';
    if (!text.includes('{{mannequin}}')) text = '{{mannequin}}, ' + text;
    if (!text.includes('{{clothes}}')) text += (text.includes('|') ? ', ' : ' | other, mannequin, ') + '{{clothes}}';
    return text.replaceAll('{{backdrop}}', () => behind || 'plain seamless backdrop').replaceAll('{{mannequin}}', () => body).replaceAll('{{clothes}}', () => clothes).replace(/\s*[\r\n]+\s*/g, ' ');
}

// Cover ----------------------------------------------------------------------

const IDEA_FORM = 'Answer with the description only, in English, in one line of comma-separated phrases. Do not use the | character.';
// The technical half of the cover request. It is added to any text of the prompt, also to an edited one.
// A model asked for "the best cover" gives the same first thought every time: a low camera, an arch above and a raised arm.
// So it sketches several unlike covers, and which of them is drawn is decided here, by chance.
const SKETCHES = 6;
const coverForm = number => [
    'HOW TO WORK',
    'First sketch ' + SKETCHES + ' covers for this collection that share nothing with each other. Each has its own place, its own camera angle, its own pose with its own position of BOTH arms and legs, and its own main object or none at all. Sitting, lying, walking, turning away, leaning, crouching, jumping are as good as standing.',
    'What the brief only allows (a frame, animals, things to touch or hold) is an option and not a checklist. Each of these may appear in one or two of the sketches. A raised arm that holds on to something overhead may appear in one of them at most.',
    'Then finish sketch number ' + number + ' and only it. Take nothing from the others.',
    '',
    'HOW TO ANSWER',
    'Return one JSON object and nothing else: {"sketches":["place, camera, pose and arms, main object in a few words", "... ' + SKETCHES + ' of them"],"idea":"the uniting idea in one sentence","scene":"the finished prompt for the artist"}',
    '"scene" goes straight into an image model such as NovelAI. Write it in English, in one line, as comma-separated danbooru tags and short precise phrases: a tag where a fitting one exists, a phrase for everything else.',
    'Order of "scene": camera angle and framing; the pose with the position of both arms; the place and the backdrop; light; colour palette; mood; artistic movement and compositional technique. A frame, objects and animals are named only if this very cover has them.',
    'The model is the only person in the picture, and the pose is never sexual. Leave the names of magazines out of "scene": they turn into lettering. Do not use the | character or double quotes inside it.',
    'Make it as long as the image needs.',
].join('\n');
/** Scenes that have been drawn, the newest last, all of them. Without them every collection gets the favourite cover of the model again. */
export const keepPast = (past, scene) => { const text = oneLine(scene); return text ? [...list(past).filter(item => item !== text), text] : list(past); };
export function pastScenes(collections, id) {
    const all = list(collections), own = all.find(item => item.id === id);
    const others = all.filter(item => item.id !== id).sort((a, b) => a.createdAt - b.createdAt).map(item => item.idea || list(item.past).at(-1));
    return [...new Set([...others.filter(Boolean), ...list(own?.past), own?.idea].filter(Boolean))];
}

function paletteOf(outfits) {
    const count = new Map();
    for (const outfit of list(outfits)) for (const id of outfitColours(outfit)) count.set(id, (count.get(id) || 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => ({ gold: 'gold', brown: 'warm beige' })[id] || id);
}
/** Without a text model: the name of the collection and its colours still say something about it. */
export function plainIdea({ name, wish = '', backdrop = '', outfits }) {
    if (needsEnglish(oneLine(backdrop))) throw new Error('Фон коллекции записан по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen, впиши фон по-английски или выключи «Учитывать фон в обложке». Картинка не рисовалась.');
    const palette = paletteOf(outfits), wanted = [oneLine(wish), backdropLine(backdrop)].filter(Boolean).join(', ');
    if (needsEnglish(wanted)) throw new Error('Пожелание записано по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen или впиши пожелание по-английски. Картинка не рисовалась.');
    if (wanted) return [wanted, palette.length ? palette.join(' and ') + ' clothes' : ''].filter(Boolean).join(', ');
    const theme = needsEnglish(name) ? '' : oneLine(name);
    return [theme && 'theme of ' + theme, palette.length ? palette.join(' and ') + ' colour palette' : '', 'sculptural set with draped fabric', 'dramatic studio light', 'confident calm pose'].filter(Boolean).join(', ');
}

// Only with a wish, and the last thing the model reads: six unlike sketches would otherwise carry the cover away from it.
const COVER_WISH = [
    'THE WISH OF THE CLIENT DECIDES. It is stronger than every rule above.',
    'Everything the client names is in ALL the sketches and in the finished "scene", in English and in plain sight: the place, buildings, objects, light, time of day, colours, style, mood. Do not soften it and do not replace it with something grander.',
    'The sketches differ only in what the wish leaves open: the corner of that place, the camera, the pose, the other objects.',
].join('\n');
// The player keeps the mood of the whole collection in the words of its backdrop.
const COVER_BACKDROP = [
    'THE BACKDROP OF THE COLLECTION is described by the client, and the cover belongs to the same world. It is stronger than every rule above, also than the ones that ask for unlike places.',
    'Its place, light, time of day, weather, colours and mood are in ALL the sketches and in the finished "scene", in English. The sketches differ in the corner of that place, the camera, the pose and the objects.',
    'It was written for calm pictures of clothes. If it names only a plain wall or a colour, keep the colour, the light and the mood, and build the cover out of them.',
];
// After the wish: no wish makes the scene of a young person sensual.
const YOUNG_COVER = 'THE MODEL ON THE COVER IS UNDER 18. This is stronger than everything above, also than the wish. The scene is wholesome and everyday, as in a family catalogue: no sensual, seductive or suggestive pose, no bed, bedroom, bath or boudoir, nothing about underwear or bare skin.';
export function ideaMessages({ prompt = '', name, wish = '', backdrop = '', outfits, outfit, past = [], young = false, number = 1 + Math.floor(Math.random() * SKETCHES) }) {
    const say = item => oneLine(item.name) + ': ' + item.pieces.map(inWords).join('; ');
    const described = list(outfits).filter(item => item.pieces.length), drawn = list(past).map(oneLine).filter(Boolean);
    return [{ role: 'user', content: [
        String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_cover, '', coverForm(number), '',
        'COLLECTION NAME: ' + oneLine(name), ...(oneLine(wish) ? ['WISH OF THE CLIENT: ' + oneLine(wish)] : []),
        ...(oneLine(backdrop) ? ['BACKDROP OF THE COLLECTION: ' + oneLine(backdrop)] : []),
        'ON THE COVER: ' + say(outfit), 'ALL OUTFITS OF THE COLLECTION:', ...described.map(item => '- ' + say(item)),
        ...(drawn.length ? ['', 'COVERS THAT ALREADY EXIST, of this collection and of others:', ...drawn.map(item => '- ' + item),
            'None of the sketches may look like any of them. Take another place, another camera angle, another pose and position of the arms, another main object. Whatever hangs, arches or flies in them does not come back.'
            + (oneLine(wish) || oneLine(backdrop) ? ' Only what the client names in the ' + [oneLine(wish) && 'wish', oneLine(backdrop) && 'backdrop'].filter(Boolean).join(' and in the ') + ' stays, however often it has been drawn.' : '')] : []),
        ...(oneLine(backdrop) ? ['', ...COVER_BACKDROP, ...(oneLine(wish) ? ['Where the wish and the backdrop disagree, the wish wins.'] : [])] : []),
        ...(oneLine(wish) ? ['', COVER_WISH] : []),
        ...(young ? ['', YOUNG_COVER] : []),
    ].join('\n') }];
}
export function cleanIdea(answer) {
    const text = String(answer ?? '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').replace(/^\s*```\w*|```\s*$/g, ' ').replace(/[*_#"“”]+/g, ' ').replace(/[{}[\]<>]/g, ' ');
    return oneLine(text).replace(/^(?:description|cover|scene)\s*:\s*/i, '').replace(/[\s,.;]+$/, '');
}
/** The scene out of the JSON answer. An answer cut off in the middle or written in plain words is still good. */
export function sceneOf(answer) {
    for (const json of jsonCandidates(answer)) {
        try {
            const data = JSON.parse(json), scene = data?.scene ?? data?.prompt ?? data?.description;
            if (typeof scene === 'string' && scene.trim()) return scene;
            if (Array.isArray(scene) && scene.length) return scene.join(', ');
        } catch { /* the next one */ }
    }
    const text = String(answer ?? '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ');
    const cut = text.match(/"scene"\s*:\s*"((?:[^"\\]|\\.)*)/);
    // Cut off before the scene: the sketches alone are not a prompt.
    if (!cut && /"(?:sketches|idea)"\s*:/.test(text)) return '';
    return cut ? cut[1].replace(/\\[nrt]/g, ' ').replace(/\\(.)/g, '$1') : answer;
}
/** The answer has ended inside the scene: half a scene is never drawn silently. Some connections do not tell about it themselves.
 *  A closed bracket at the end means a forgotten quote: the scene itself is whole. */
export const sceneCut = answer => {
    const text = String(answer ?? '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ');
    return sceneOf(text) !== text && /"scene"\s*:\s*"(?:[^"\\]|\\.)*\\?$/.test(text) && !/\}\s*(?:```\s*)?$/.test(text);
};
/** "Sorry, I cannot..." instead of a scene. Only for plain words: a scene in the asked form is not guessed about. */
const refused = answer => sceneOf(answer) === answer && /\b(?:sorry|apologi[sz]e|as an ai|i(?:'m| am) (?:unable|not able)|i (?:can(?:no|')?t|cannot|won't|will not)|here is a (?:poem|story))\b/i.test(String(answer).replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').replace(/’/g, "'"));
/** Which text of the prompt has invented a scene: after a change of the prompt the old scene is not used again. */
export function promptStamp(text) {
    let hash = 5381;
    for (const char of String(text || '')) hash = (hash * 33 ^ char.codePointAt(0)) >>> 0;
    return hash.toString(36);
}
/** The director works at a low temperature to be exact. An invention needs its own one; null: as the director has it. */
export const inventive = (settings, heat) => heat === null || heat === undefined ? settings : { ...settings, temperature: heat, stTemperature: heat };
export async function coverIdea({ prompt, name, wish, backdrop, outfits, outfit, past, heat, young = false, textApi, context, signal, generate = generateTextCompletion }) {
    const settings = inventive(visionSettings(null, textApi), heat);
    if (!visionReady(settings)) return plainIdea({ name, wish, backdrop, outfits });
    let answer;
    try { answer = await generate(settings, ideaMessages({ prompt, name, wish, backdrop, outfits, outfit, past, young }), signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не придумала сцену: ' + String(error?.cause?.message || error?.message || error) + ' Картинка не рисовалась.', { cause: error });
    }
    if (sceneCut(answer)) throw new Error('Ответ модели оборвался на середине сцены. Картинка не рисовалась. Попробуй ещё раз, а если повторится, увеличь «Токенов на ответ» у режиссёра.');
    const idea = dropNothing(cleanIdea(sceneOf(answer)), { own: [wish, backdrop].join('\n'), tails: true });
    if (idea.length < 12 || needsEnglish(idea) || refused(answer)) throw new Error('Текстовая модель ответила не то. Картинка не рисовалась, попробуй ещё раз.');
    return idea;
}

// Backdrop: one simple background for every outfit of a collection --------------

async function askBackdrop(content, { textApi, context, signal, generate, heat = null }) {
    let answer;
    try { answer = await generate(inventive(visionSettings(null, textApi), heat), [{ role: 'user', content }], signal, context); }
    catch (error) {
        if (signal?.aborted) throw error;
        throw new Error('Текстовая модель не ответила про фон: ' + String(error?.cause?.message || error?.message || error), { cause: error });
    }
    const text = backdropLine(cleanIdea(answer).replace(/^backdrop\s*:\s*/i, ''));
    if (!/[a-z]{3}/i.test(text) || needsEnglish(text) || refused(answer)) throw new Error('Текстовая модель ответила не то. Попробуй ещё раз или впиши фон по-английски.');
    return text;
}
// Added to any text of the prompt, also to an edited one: what the user has described is not up for a vote.
const WISH_RULES = [
    'THE WISH OF THE CLIENT DECIDES. It is stronger than every rule above, also than the ones about a simple, calm or studio backdrop.',
    'Keep everything the client names: the place, buildings, objects, the light with its colours and direction, the time of day, the blur, the mood. Do not soften it. Add no studio, no haze, no fog and no gradient unless the client asks for them.',
    'Light that falls on the characters stays, described as light only. You may add what helps to draw the same picture: depth, colours, weather, texture. Leave out clothes, faces and poses.',
].join('\n');
/** One text request. `previous`: the last invented backdrop when the user asks for another one. */
export async function backdropIdea({ prompt = '', name, wish = '', previous = '', idea = '', outfits, heat = null, textApi, context, signal, generate = generateTextCompletion }) {
    if (!visionReady(visionSettings(null, textApi))) {
        if (oneLine(wish)) throw new Error('Чтобы придумать фон по пожеланию, подключи текстовую модель в настройках SP Imagen. Или впиши готовый фон по-английски.');
        const palette = paletteOf(outfits).slice(0, 2);
        return 'plain seamless ' + (palette.length ? 'backdrop in soft muted ' + palette.join(' and ') : 'pale grey backdrop') + ', soft studio light';
    }
    const described = list(outfits).filter(item => item.pieces.length), wanted = Boolean(oneLine(wish));
    return askBackdrop([
        String(prompt || '').trim() || CODE_PROMPT_DEFAULTS.wardrobe_backdrop, IDEA_FORM, '',
        'COLLECTION NAME: ' + oneLine(name), ...(oneLine(wish) ? ['WISH OF THE CLIENT: ' + oneLine(wish)] : []),
        ...(oneLine(idea) && !wanted ? ['SCENE OF THE COVER: ' + oneLine(idea)] : []),
        ...(oneLine(previous) ? [(wanted ? 'ALREADY OFFERED, DRAW THE SAME WISH IN ANOTHER WAY: ' : 'ALREADY OFFERED, INVENT A DIFFERENT ONE: ') + oneLine(previous)] : []),
        ...(described.length ? ['OUTFITS:', ...described.map(item => '- ' + item.pieces.map(inWords).join('; '))] : []),
        ...(wanted ? ['', WISH_RULES] : []),
    ].join('\n'), { textApi, context, signal, generate, heat });
}
export async function backdropInEnglish({ text, textApi, context, signal, generate = generateTextCompletion }) {
    if (!visionReady(visionSettings(null, textApi))) throw new Error('Фон коллекции записан по-русски, а художник понимает английский. Подключи текстовую модель в настройках SP Imagen или впиши фон по-английски.');
    return askBackdrop('Translate this description of a picture background into English for an illustrator. Keep every detail, also the light on the characters, the time of day and the mood. Add nothing. ' + IDEA_FORM + '\n\n' + oneLine(text), { textApi, context, signal, generate });
}

/** The same place in another light: what the wish speaks about is replaced, not added, so that two weathers do not argue on one picture. */
export async function roomChanged({ text, wish, textApi, context, signal, generate = generateTextCompletion }) {
    if (!visionReady(visionSettings(null, textApi))) throw new Error('Чтобы изменить фон из «Мест», подключи текстовую модель в настройках SP Imagen или убери пожелание.');
    return askBackdrop([
        'Rewrite this description of a place, the background of a picture, for an illustrator. The client wants some things in it to be different.',
        'THE WISH DECIDES. Everything in the description that disagrees with it goes away completely: the old light, weather, time of day, season, colours, mood. Write only how it is now, never how it was, and no "instead of" or "no longer".',
        'When the wish is about light, weather, time or mood, let it reach the whole place: the windows, the surfaces, the air and the corners.',
        'When the wish is about one thing, a colour or an object, change that thing only: the light and the mood stay exactly as described, add no shadows and no new mood.',
        'All that the wish does not touch stays: what kind of place it is, its largest things and where they stand. It must be recognised as the same place.',
        'About as long as the description. No people, no clothes, no lettering. ' + IDEA_FORM,
        '', 'DESCRIPTION: ' + oneLine(text), 'WISH OF THE CLIENT: ' + oneLine(wish),
    ].join('\n'), { textApi, context, signal, generate });
}

/** The name is written by the wardrobe itself, so the picture must stay without letters. */
// Where the person is on a picture -------------------------------------------------

export const GLANCE = [48, 72];
/** The plain backdrop, poured in from the edges like with a magic wand: a warm wall or a sunset is not skin. */
function backdropOf(pixels) {
    const [w, h] = GLANCE, wall = new Uint8Array(w * h), queue = [];
    const pour = at => { if (!wall[at]) { wall[at] = 1; queue.push(at); } };
    for (let x = 0; x < w; x++) pour(x);
    for (let y = 1; y < h >> 1; y++) { pour(y * w); pour(y * w + w - 1); }
    while (queue.length) {
        const from = queue.pop(), x = from % w;
        for (const to of [x ? from - 1 : -1, x < w - 1 ? from + 1 : -1, from - w, from + w]) {
            if (to < 0 || to >= w * h) continue;
            if ([0, 1, 2].reduce((sum, c) => sum + Math.abs(pixels[from * 4 + c] - pixels[to * 4 + c]), 0) <= 10) pour(to);
        }
    }
    return wall;
}
/** Skin of any depth. */
function isSkin(r, g, b) {
    const cb = 128 - .169 * r - .331 * g + .5 * b, cr = 128 + .5 * r - .419 * g - .081 * b;
    return r > 80 && r > g && g > b - 10 && cb > 77 && cb < 128 && cr > 132 && cr < 175;
}
/** Finds the person on a picture shrunk to GLANCE, as a share of its width: 0 is the left edge, 1 the right one.
 *  The face and the shoulders are looked for first; without any skin (a mannequin, clothes on a hanger) the most noticeable thing is. */
export function personAt(pixels) {
    const [w, h] = GLANCE, skin = new Float64Array(w), things = new Float64Array(w), wall = backdropOf(pixels);
    let found = 0;
    for (let y = 1; y < h * .4; y++) {
        const at = (x, c) => pixels[(y * w + x) * 4 + c], usual = [0, 1, 2].map(c => Array.from({ length: w }, (_, x) => at(x, c)).sort((a, b) => a - b)[w >> 1]);
        for (let x = 0; x < w; x++) {
            if (!wall[y * w + x] && isSkin(at(x, 0), at(x, 1), at(x, 2))) { skin[x]++; found++; }
            for (let c = 0; c < 3; c++) things[x] += Math.abs(at(x, c) - usual[c]);
        }
    }
    const columns = found > w * h * .006 ? skin : things, wide = Math.round(w * (columns === skin ? .18 : .3));
    let best = 0, focus = .5;
    for (let from = 0; from + wide <= w; from++) {
        let sum = 0, moment = 0;
        for (let x = from; x < from + wide; x++) { sum += columns[x]; moment += columns[x] * (x + .5); }
        // Of two equal places the one nearer to the middle is right more often.
        const score = sum * (1 - .4 * Math.abs((from + wide / 2) / w - .5));
        if (score > best) { best = score; focus = moment / sum / w; }
    }
    return focus;
}
const CARD = .72; // width to height of an open card
/** object-position that turns a picture to the person. `wide`: the part of the card's width that the picture gets,
 *  `at`: where in this part the person has to be, `ratio`: width to height of the picture. */
export function facePlace(focus, ratio, wide = 1, at = .5) {
    const share = CARD * wide / ratio;
    return share >= 1 ? 50 : +(Math.min(1, Math.max(0, (focus - at * share) / (1 - share))) * 100).toFixed(1);
}
/** How far the picture of a closed card slides, in per cent of its width: the narrow slit has to show the person, not the wall. */
export function slitSlide(focus, ratio) {
    const share = CARD / ratio, x = share >= 1 ? focus : (focus - facePlace(focus, ratio) / 100 * (1 - share)) / share;
    return +(Math.min(.38, Math.max(-.38, .5 - x)) * 100).toFixed(1);
}

// The card of a collection without a cover -------------------------------------------

export const FACES = Object.freeze({
    strips: ['Полосы', 'Все образы стоят рядом, до пяти.'],
    fan: ['Веер', 'Один образ впереди, остальные выглядывают из-за него. Какой впереди, выбирают в «Изменить» у коллекции.'],
    ribbons: ['Ленты', 'Образы лежат полосами наискосок, до пяти.'],
});
/** The pictures in their order: the newest first, for the fan the chosen outfit before all. The same file is not shown twice. */
export function facePictures(item, outfits, pictureOf, most = 5) {
    const front = item.front && outfits.find(outfit => outfit.id === item.front && pictureOf(outfit));
    return [...new Set((front ? [front, ...outfits] : outfits).map(pictureOf).filter(Boolean))].slice(0, most);
}
/** Diagonal ribbons in per cent of the card, and where a face at the usual height is inside each of them. */
export function ribbons(count) {
    const LEAN = 24, SEAM = .5, FACE = .3, step = (100 + LEAN) / count;
    return Array.from({ length: count }, (_, n) => {
        const from = n * step + SEAM, to = (n + 1) * step - SEAM, left = Math.max(0, from - LEAN), right = Math.min(100, to), width = right - left;
        const at = x => +((x - left) / width * 100).toFixed(2) + '%', middle = (Math.max(0, from - LEAN * FACE) + Math.min(100, to - LEAN * FACE)) / 2;
        return { left: +left.toFixed(2), width: +width.toFixed(2), at: +((middle - left) / width).toFixed(3), clip: `polygon(${at(from)} 0, ${at(to)} 0, ${at(to - LEAN)} 100%, ${at(from - LEAN)} 100%)` };
    });
}

// A scene is kept for the collection and may have been invented for a grown-up: on a young person its sensual parts are left out.
const SENSUAL = /\b(?:sensual\w*|seduct\w*|sultr\w*|sexy|sexual\w*|erotic\w*|provocativ\w*|alluring|lust\w*|flirt\w*|suggestiv\w*|intimate|boudoir|bedrooms?|beds?|bedsheets?|sheets|pillows?|lingerie|underwear|negligees?|nightgowns?|bathtubs?|bathrooms?|bathing|showers?|nude|naked|topless|bottomless|cleavage|reclin\w*|lounging|undress\w*|kiss\w*|moan\w*|arous\w*|parted lips|bit(?:es|ing)? (?:her|his|their) lips?|bare (?:skin|shoulders?|legs?|back|chest|body))\b|чувствен|соблазн|эрот|сексу|будуар|постел|кроват|бель[её]|белья|ванн|душ(?![а-яё])|обнаж|голы[йем]|голая/i;
const YOUNG_SCENE = 'wholesome, casual everyday pose';
/** The parts of a scene that are fine for a young person, and a wholesome pose. The parts are split at commas and full stops, brackets kept. */
export function youngScene(idea) {
    // No lookbehind: older Safari cannot read it, and the whole wardrobe would not open.
    const parts = (String(idea || '').match(/[^,.;]+[,.;]*/g) || []).map(part => part.trim()).filter(part => part && !SENSUAL.test(part));
    return [parts.join(' ').replace(/[\s,.;]+$/, ''), YOUNG_SCENE].filter(Boolean).join(', ');
}
export function coverPrompt({ entry: card = null, mannequin = null, outfit: whole, idea: scene = '' }) {
    const entry = restyleEntry(card, whole?.pieces);
    // On a person: a young one is never drawn in underwear alone or without clothes, a grown-up one in an outfit without clothes
    // (a watch, a belt, stockings) is drawn as such, with the card. The mannequin has its own rules.
    const young = !mannequin && isYoung(String(card?.base || '')), all = list(whole?.pieces), worn = young ? youngWear(all).pieces : all;
    const dress = mannequin ? '' : young ? (youngWear(all).plain ? 'plain white t-shirt, plain knee-length shorts' : youngWords(card, all, worn)) : bareWords(card, all, worn);
    const outfit = dress ? { ...whole, pieces: bareThings(worn) } : { ...whole, pieces: worn }, idea = young ? youngScene(scene) : scene;
    const subject = /^(?:girl|boy|cat|dog|other)$/i.test(String(entry?.subject || '').trim()) ? entry.subject.trim().toLowerCase() : '';
    // Loose clothes on the cover too: without the words of the waist and the legs under them.
    const appearance = withoutHiddenFigure(oneLine(entry?.base).replace(/[\s,]+$/, ''), looseCover(outfit.pieces), { prose: entry?.appearanceFormat === 'prose' });
    const who = mannequin ? ['other', mannequinWords(mannequinFor(mannequin, outfit))] : [subject || 'other', appearance];
    // The scene names the camera itself. The usual framing is only for a scene that says nothing about it.
    const framed = /\b(?:full[- ]body|upper[- ]body|cowboy shot|portrait|close[- ]?up|(?:long|wide|medium|low|high|dutch|bird'?s|worm'?s)[- ](?:eye[- ])?(?:full[- ])?(?:angle|shot|view)|from (?:above|below|behind|the side|side))\b/i.test(idea);
    return [mannequin ? NO_FACE : 'solo', !mannequin && subject && subject !== 'other' ? '1' + subject : '',
        'high-end fashion editorial composition', framed ? '' : mannequin ? 'three-quarter view' : 'cowboy shot', 'one strong focal point', 'clean image without any lettering', oneLine(idea)].filter(Boolean).join(', ')
        + ' | ' + [...who, clothesOf(outfit, !mannequin), dress].filter(Boolean).join(', ');
}
