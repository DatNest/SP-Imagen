// A style of its own for every kind of miniature: chosen once, it stays, whatever style the chat has at the moment.
// The rules are here, the window is in mini-styles-window.js. What is sent with them is decided in index.js.

const plain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const words = value => typeof value === 'string' ? value : '';

/** `faceless`: nobody is on such a picture, so every word of a style about a face spoils it. */
export const MINI_KINDS = Object.freeze({
    nails: { name: 'Маникюр', about: 'Два ногтя на подставке, без рук и лица', glyph: 'polish', faceless: true },
    bag: { name: 'Вещи в косметичке', about: 'Помада, тени и свои категории крупно', glyph: 'lipstick', faceless: false },
    dummy: { name: 'Одежда на манекене', about: 'Манекен без лица', glyph: 'hanger', faceless: true },
    looks: { name: 'Портреты со столика', about: 'Мейк, причёски и свои категории на герое', glyph: 'comb', faceless: false },
    places: { name: 'Места', about: 'Комнаты и улицы без людей', glyph: 'picture', faceless: true },
});
/** Besides these a pin holds the id of a saved style. */
export const NOW = 'now', NONE = 'none', OWN = 'own';

/** closet.miniStyles: { kind: { style, model, value, negative } }. The words are kept as they were typed, whatever their length. */
export function normalizeMiniStyles(raw) {
    const from = plain(raw) ? raw : {};
    return Object.fromEntries(Object.keys(MINI_KINDS).map(kind => {
        const pin = plain(from[kind]) ? from[kind] : {};
        return [kind, { style: words(pin.style) || NOW, model: words(pin.model), value: words(pin.value), negative: words(pin.negative) }];
    }));
}
/** The bag has kept its style and model in closet.mini since it appeared, and an older version still reads them there. */
export function miniPin(closet, kind) {
    const pin = normalizeMiniStyles(closet?.miniStyles)[kind];
    return kind === 'bag' ? { ...pin, style: words(closet?.mini?.style) || NOW, model: words(closet?.mini?.model) } : pin;
}
export function setMiniPin(closet, kind, part) {
    const next = { ...miniPin(closet, kind), ...part };
    closet.miniStyles = { ...normalizeMiniStyles(closet.miniStyles), [kind]: next };
    if (kind === 'bag') Object.assign(closet.mini ??= {}, { style: next.style, model: next.model });
    return next;
}
/** What goes with the request. Null: nothing is pinned, the picture is drawn exactly like any other one. */
export function miniForArtist(closet, kind) {
    const pin = miniPin(closet, kind);
    return pin.style === NOW && !pin.model ? null : pin;
}

const MINE = 'spi-own-mini';
/** The settings as if this style were the chosen one. A style that has been deleted is the chosen one again. */
export function stateWithPin(state, pin) {
    const { styles, activeStyleId } = state.novelai, style = pin?.style || NOW;
    const chosen = activeStyleId => ({ ...state, novelai: { ...state.novelai, activeStyleId } });
    if (style === NONE) return chosen('');
    if (style === OWN) {
        // Only the words are the player's; the model, the size and the rest stay those of the chosen style.
        const now = styles.find(item => item.id === activeStyleId), value = words(pin.value).trim(), negative = words(pin.negative).trim();
        const mine = { id: MINE, name: 'Свой для миниатюр', value: state.imageProvider === 'universal' ? withAvoid(value, negative) : value, ...(now?.preset ? { preset: now.preset } : {}) };
        return { ...state, novelai: { ...state.novelai, styles: [...styles, mine], activeStyleId: MINE } };
    }
    return style !== NOW && styles.some(item => item.id === style) ? chosen(style) : state;
}
/** Chosen by hand for this kind: a profile that draws the chat without a style has no say here. */
export const isPinned = (state, pin) => Boolean(pin) && pin.style !== NOW && (pin.style === NONE || pin.style === OWN || state.novelai.styles.some(style => style.id === pin.style));
/** A service without a field for the negative prompt reads the wish in the style itself. */
export const withAvoid = (value, negative) => negative ? (value ? value.replace(/[.\s]+$/, '') + '. ' : '') + 'Avoid: ' + negative : value;

// Words that bring a person -------------------------------------------------------

const PERSON = /\b(?:\d+\+?\s?(?:girl|boy|other)s?|solo|girls?|boys?|wom[ae]n|females?|males?|lady|ladies|m[ae]n|person|people|humans?|characters?|portraits?|headshots?|selfie|fac(?:e|es|ial)|eye(?:s|d|lash(?:es)?|lids?|brows?)?|lash(?:es)?|iris(?:es)?|pupils?|lips?|lipstick|mouths?|teeth|tongue|noses?|cheek(?:s|bones?)?|blush(?:ing)?|freckles|smil(?:e|es|ing)|expressions?|looking (?:at|away|back|up|down|to)\b.*|gaze|hair|bangs|hands?|fingers?|skin|bod(?:y|ies)|figures?|breasts?|cleavage|thighs?|legs?|waist|shoulders?|make-?up)\b/i;
const PERSON_RU = /(?:^|[^а-яё])(?:лиц[аоуе]м?|портрет[а-яё]*|глаз(?:а|ами|ах)?|губ(?:ы|ами|ах)?|ресниц[а-яё]*|бров[а-яё]*|рот|нос|ще?к[иа]|волос[а-яё]*|кож[аеиу]й?|девушк[а-яё]*|женщин[а-яё]*|парень|мужчин[а-яё]*|человек[а-яё]*|персонаж[а-яё]*|тел[оа]|рук[иа]|пальц[а-яё]*|улыбк[а-яё]*|взгляд[а-яё]*)(?![а-яё])/i;
/** A way to draw and a height of the camera, not a part of a body. */
const CRAFT = /\bhand[- ]?(?:drawn|painted|made|crafted|inked|colou?red|lettered|stitched)\b|\beye[- ](?:level|catching)\b/gi;
/** "no humans" and "faceless" are on our side, and the name of an artist is only a name. */
const HARMLESS = /^\s*(?:(?:no|without)\b|faceless\b|(?:artist|by)\s*[: ]|(?:без|нет)(?![а-яё]))/i;
const PIECE = /(::|[,;|\n{}[\]()]|\.(?=\s|$))/;
/** The style cut into words and signs. `bad`: these words call a person in. What stands under a minus is forbidden already. */
function pieces(text) {
    let weight = 1;
    const parts = String(text ?? '').split(PIECE);
    return parts.map((part, at) => {
        if (part === '::') { if (!opens(parts, at)) weight = 1; return { part, bad: false }; }
        if (at % 2) return { part, bad: false };
        const number = parts[at + 1] === '::' ? part.match(/(?:^|\s)(-?(?:\d+(?:\.\d+)?|\.\d+))\s*$/) : null, said = number ? part.slice(0, number.index) : part;
        const bad = weight > 0 && !HARMLESS.test(said) && (PERSON.test(said.replace(/_/g, ' ').replace(CRAFT, ' ')) || PERSON_RU.test(said));
        if (number) weight = Number(number[1]);
        return { part, bad, said, number: number ? number[0] : '' };
    });
}
const opens = (parts, at) => /(?:^|\s)-?(?:\d+(?:\.\d+)?|\.\d+)\s*$/.test(parts[at - 1] || '');
/** What in the style may draw a face where nobody should be. */
export const personWords = text => [...new Set(pieces(text).filter(({ bad }) => bad).map(({ said }) => said.trim()))];
/** The same style without these words; brackets and weights that held nothing else go with them. */
export function withoutPerson(text) {
    let left = cut(text);
    // Signs that stood between two words may bring them together: looked through again, so that nothing is left to warn about.
    for (let turn = 0; turn < 5 && personWords(left).length; turn++) left = cut(left);
    return left;
}
function cut(text) {
    let left = pieces(text).map(({ part, bad, number }) => bad ? number : part).join('');
    for (let before = ''; before !== left;) {
        before = left;
        left = left.replace(/(?<![\d.])-?(?:\d+(?:\.\d+)?|\.\d+)::[\s,;]*::/g, '').replace(/\{[\s,;]*\}|\[[\s,;]*\]|\([\s,;]*\)/g, '')
            .replace(/([,;])(?:[ \t]*[,;])+/g, '$1').replace(/(::|[{[(])[ \t]*[,;][ \t]*/g, (all, sign, at) => sign !== '::' || /\d$/.test(before.slice(Math.max(0, at - 1), at)) ? sign : all).replace(/[ \t]*[,;][ \t]*(?=[}\])]|::)/g, '');
    }
    return left.replace(/\.(?:\s*\.)+/g, '.').replace(/[ \t]+(?=[,;])/g, '').replace(/\n[,;][ \t]*/g, '\n').replace(/^[\s,;.]+|[\s,;]+$/g, '').replace(/[ \t]{2,}/g, ' ');
}
