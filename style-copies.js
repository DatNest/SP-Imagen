// Copies among the styles: which are the same to the letter, and which differ in one tag or only in the settings.
// Nothing is chosen here for the player except which of the identical ones stays; the window is in style-copies-window.js.
import { MINI_KINDS, miniPin, setMiniPin } from './mini-styles.js';
import { ownedStylePicture, stylePicture } from './style-pictures.js';
import { isFavorite } from './image-style-selection.js';

const SIGNS = /(::|[,;|\n{}[\]]|\.(?=\s|$))/;
const WEIGHT = /(?:^|\s)(-?(?:\d+(?:\.\d+)?|\.\d+))\s*$/;
const squeeze = text => String(text ?? '').trim().replace(/\s+/g, ' ');
/** Danbooru writes adult_character, people write Adult character: one tag. */
const plainTag = text => squeeze(text.replace(/_/g, ' ')).toLowerCase();

/** The text cut into tags, each with the weight and the brackets it stands under. `parts` keep the text as it is written. */
export function readTags(text) {
    const parts = String(text ?? '').split(SIGNS), tags = [], of = new Map();
    let weight = '', depth = 0;
    parts.forEach((part, at) => {
        if (at % 2) {
            if (part === '{' || part === ']') depth++; else if (part === '}' || part === '[') depth--;
            if (part === '::') {
                const number = parts[at - 1].match(WEIGHT), pure = number && !parts[at - 1].slice(0, number.index).trim();
                // "year 2024::" closes a weight that is open; a number alone, or one after no weight at all, opens the next one.
                weight = number && (pure || !weight) ? String(Number(number[1])) : '';
            }
            return;
        }
        let said = part;
        if (parts[at + 1] === '::') {
            const number = part.match(WEIGHT);
            if (number && (!part.slice(0, number.index).trim() || !weight)) said = part.slice(0, number.index);
        }
        if (!said.trim()) return;
        const strong = weight === '1' ? '' : weight, shown = squeeze(said);
        const tag = { key: [plainTag(said), strong, depth].join('\u0001'), text: (depth > 0 ? '{'.repeat(depth) : '['.repeat(-depth)) + (strong ? strong + '::' + shown + '::' : shown) + (depth > 0 ? '}'.repeat(depth) : ']'.repeat(-depth)) };
        tags.push(tag); of.set(at, tag);
    });
    return { parts, tags, of };
}
/** The text for the screen, cut so that the tags with these keys can be marked. */
export function markTags(text, keys) {
    const { parts, of } = readTags(text), list = [];
    parts.forEach((part, at) => {
        const mark = keys.has(of.get(at)?.key), [, before, said, after] = mark ? part.match(/^(\s*)(.*?)(\s*)$/s) : ['', part, '', ''];
        for (const [text, on] of [[before, false], [said, true], [after, false]]) {
            const last = list.at(-1);
            if (!text) continue;
            if (last && last.mark === on) last.text += text; else list.push({ text, mark: on });
        }
    });
    return list;
}

const count = tags => { const all = new Map(); for (const tag of tags) { const now = all.get(tag.key); if (now) now.n++; else all.set(tag.key, { n: 1, text: tag.text }); } return all; };
/** What the first has over the second. */
function over(first, second) {
    const list = [];
    for (const [key, { n, text }] of first) for (let extra = n - (second.get(key)?.n || 0); extra > 0; extra--) list.push({ key, text });
    return list;
}

// The settings ----------------------------------------------------------------------
export const SETTING_NAMES = Object.freeze({ provider: 'Подключение', model: 'Модель', mode: 'Mode', resolution: 'Размер', aspectPolicy: 'Соотношение сторон', steps: 'Steps', cfgScale: 'CFG', cfgRescale: 'CFG rescale', sampler: 'Sampler', seed: 'Seed', qualityPreset: 'Quality tags', ucPreset: 'Undesired Content', complexity: 'Complexity', transparentBackground: 'Transparent BG', noiseSchedule: 'Noise schedule', skipCfgAboveSigma: 'Variety+' });
/** Only what this model really takes: a difference that the editor does not even show would be a riddle. */
function takes(key, model) {
    const v5 = model.startsWith('nai-diffusion-5-');
    if (key === 'noiseSchedule' || key === 'skipCfgAboveSigma') return !v5;
    if (key === 'complexity' || key === 'transparentBackground') return v5;
    return !(/^nai-diffusion-5-full-medium$/.test(model) && ['steps', 'sampler', 'cfgRescale', 'ucPreset'].includes(key));
}
function settingsOf(style) {
    const { provider = 'novelai', settings = {} } = style.preset || {}, all = { provider };
    for (const key of Object.keys(SETTING_NAMES)) if (key !== 'provider' && Object.hasOwn(settings, key) && (provider !== 'novelai' || takes(key, String(settings.model || '')))) all[key] = settings[key];
    return all;
}

/** Commas at the ends and spaces around them say nothing. Everything else is a difference: an artist reads the order too. */
const letter = text => squeeze(text).replace(/\s*,[\s,]*/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');
const negativeOf = style => String(style.preset?.settings?.negativePrompt || '');
const exactKey = style => JSON.stringify([letter(style.value), letter(negativeOf(style)), Object.entries(settingsOf(style))]);
/** How many styles would go if every set of identical ones kept one. Cheap: it is asked on every change of the list. */
export const spareCopies = styles => styles.length - new Set(styles.map(exactKey)).size;

/** «Стиль 7», «Портрет — копия», «Портрет (2)»: such a name was not thought up by the player. */
const PLAIN_NAME = /^стиль\s*\d*$|копия(?:\s*\d+)?\)?$|\(\d+\)$/i;

/** Which kinds of miniatures hold this style: { id: [name of the kind] }. */
export function pinnedStyles(closet) {
    const held = {};
    for (const [kind, { name }] of Object.entries(MINI_KINDS)) (held[miniPin(closet, kind).style] ??= []).push(name);
    return held;
}

function facts(style) {
    const { tags } = readTags(style.value), negative = readTags(negativeOf(style)).tags;
    return { style, tags, all: count(tags), ban: negative, negative: count(negative), settings: settingsOf(style) };
}
/** One tag more, one tag instead of another, one weight; or the same tags with other settings. */
function near(a, b) {
    if (!a.tags.length || !b.tags.length || Math.abs(a.tags.length - b.tags.length) > 1) return false;
    const mine = over(a.all, b.all), other = over(b.all, a.all);
    if (mine.length > 1 || other.length > 1) return false;
    const common = a.tags.length - mine.length;
    // "ink, red" and "ink, blue" have one word in common, and that is not a copy yet.
    return !mine.length && !other.length || common >= (mine.length && other.length && mine[0].key.split('\u0001')[0] !== other[0].key.split('\u0001')[0] ? 2 : 1);
}

/**
 * { copies, families }.
 * copies: [{ key, members, keep }] are the same to the letter, `keep` is the one to stay unless the player says otherwise.
 * families: [{ members: [{ key, style, twins, tags, original, extra, missing, weights: [{ tag, was }], negative: { extra, missing, order },
 *   settings: [{ key, value, was }], order, written }], common, around }],
 * one style of every set of copies. The first member is the original, and the others tell what differs from it.
 * chosen: the keys of the styles that the player has made originals.
 */
export function findCopies(styles, { active = '', pinned = {}, chosen = new Set() } = {}) {
    const sets = new Map();
    for (const style of styles) { const key = exactKey(style); if (sets.has(key)) sets.get(key).push(style); else sets.set(key, [style]); }
    // The name first: everything else goes over to the one that stays, and a name does not.
    const worth = style => [!PLAIN_NAME.test(style.name), style.id === active, Boolean(pinned[style.id]), Boolean(stylePicture(style))];
    const best = members => members.reduce((now, style) => { const a = worth(now), b = worth(style), at = a.findIndex((value, i) => value !== b[i]); return at >= 0 && b[at] ? style : now; });
    const groups = [...sets].map(([key, members]) => ({ key, members, keep: best(members).id }));
    const known = groups.map(group => ({ ...facts(group.members.find(style => style.id === group.keep)), group }));

    const family = known.map((_, at) => at), root = at => { while (family[at] !== at) at = family[at]; return at; };
    for (let a = 0; a < known.length; a++) for (let b = a + 1; b < known.length; b++) if (near(known[a], known[b])) family[root(b)] = root(a);
    const together = new Map();
    known.forEach((item, at) => { const key = root(at); if (together.has(key)) together.get(key).push(item); else together.set(key, [item]); });
    return {
        copies: groups.filter(group => group.members.length > 1),
        families: [...together.values()].filter(list => list.length > 1).map(list => describe(list, list.find(item => chosen.has(item.group.key)), worth)),
    };
}
const shared = maps => { let all = 0; for (const [key, { n }] of maps[0]) all += Math.min(n, ...maps.slice(1).map(map => map.get(key)?.n || 0)); return all; };
/** Whether everything the first has is in the second too, and the second has more. */
const inside = (first, second) => !over(first.all, second.all).length && over(second.all, first.all).length > 0;
/**
 * The original of a family is the style without the added tag. When everybody has a tag of their own, it is the one with
 * more tags; then the one closest to all the others, then the one with fewer words in the negative.
 */
function originalOf(list, worth) {
    const plain = list.filter(item => !list.some(other => other !== item && inside(other, item)));
    const far = item => list.reduce((sum, other) => sum + over(item.all, other.all).length + over(other.all, item.all).length, 0);
    const rank = item => [item.tags.length, -far(item), -[...item.negative.values()].reduce((sum, { n }) => sum + n, 0), ...worth(item.style).map(Number)];
    return (plain.length ? plain : list).map(item => ({ item, rank: rank(item) })).reduce((now, next) => { const at = now.rank.findIndex((value, i) => value !== next.rank[i]); return at >= 0 && next.rank[at] > now.rank[at] ? next : now; }).item;
}
/** What differs from the original. A setting only one of them has counts when the model is the same: with another model it is simply not there. */
function settingsApart(mine, base) {
    const same = mine.provider === base.provider && mine.model === base.model, has = key => [mine, base].filter(all => Object.hasOwn(all, key)).length;
    return Object.keys(SETTING_NAMES).filter(key => (has(key) === 2 || same && has(key) === 1) && JSON.stringify(mine[key]) !== JSON.stringify(base[key])).map(key => ({ key, value: mine[key], was: base[key] }));
}
/** Whether the tags both of them have stand in another order: an artist reads the order too. */
function shuffled(mine, base, apart) {
    const other = new Set(apart.map(tag => tag.key)), row = tags => tags.filter(tag => !other.has(tag.key)).map(tag => tag.key).join('\u0002');
    return row(mine) !== row(base);
}
/** The same tag with another weight is not a tag that has gone. */
const weighed = (extra, missing) => extra.map(tag => [tag, missing.find(item => item.key.split('\u0001')[0] === tag.key.split('\u0001')[0])]).filter(([, was]) => was).map(([tag, was]) => ({ tag, was }));
function describe(list, original, worth) {
    const base = original || originalOf(list, worth);
    return {
        common: shared(list.map(item => item.all)),
        // The first is the original, the rest are its branches in the order of the list.
        members: [base, ...list.filter(item => item !== base)].map(item => {
            const extra = over(item.all, base.all), missing = over(base.all, item.all), negative = { extra: over(item.negative, base.negative), missing: over(base.negative, item.negative) }, settings = settingsApart(item.settings, base.settings);
            const order = shuffled(item.tags, base.tags, [...extra, ...missing]); negative.order = shuffled(item.ban, base.ban, [...negative.extra, ...negative.missing]);
            return {
                key: item.group.key, style: item.style, twins: item.group.members.length - 1, tags: item.tags.length, original: item === base, extra, missing, weights: weighed(extra, missing), negative, settings, order,
                // Capital letters, a line under the words, another sign between them: nothing else is left to differ.
                written: item !== base && !order && !negative.order && ![extra, missing, negative.extra, negative.missing, settings].some(list => list.length),
            };
        }),
        /** The same family around another original, chosen by the player. */
        around: key => describe(list, list.find(item => item.group.key === key), worth),
    };
}
/** The closest one of the family that stays: whoever used the deleted style gets this one. */
export function closestLeft(member, family, left) {
    const mine = facts(member.style), stay = family.members.filter(item => item !== member && left(item));
    return (stay.find(item => near(mine, facts(item.style))) || stay[0])?.style.id || '';
}

/**
 * Deletes styles. `gone`: Map of the id to the id that stays instead of it, or ''.
 * What was chosen in the chat or pinned to miniatures moves there, and so do the picture and the star when the one that stays has none.
 * Returns { styles, undo }: the deleted ones and the way back.
 */
export function dropStyles(novelai, closet, gone) {
    const before = novelai.styles, active = novelai.activeStyleId, styles = before.filter(style => gone.has(style.id)), moved = [], stars = [], pins = [];
    for (const style of styles) {
        const heir = before.find(item => item.id === gone.get(style.id) && !gone.has(item.id)), picture = stylePicture(style);
        if (heir && picture && !stylePicture(heir)) { heir.picture = picture; moved.push([heir.id, picture]); }
        if (heir && isFavorite(style) && (!isFavorite(heir) || stars.some(([id, star]) => id === heir.id && star < style.favorite))) { heir.favorite = style.favorite; stars.push([heir.id, style.favorite]); }
    }
    novelai.styles = before.filter(style => !gone.has(style.id));
    if (gone.has(active)) novelai.activeStyleId = gone.get(active);
    const now = novelai.activeStyleId;
    if (closet) for (const kind of Object.keys(MINI_KINDS)) {
        const { style } = miniPin(closet, kind), heir = gone.get(style);
        if (heir) { setMiniPin(closet, kind, { style: heir }); pins.push([kind, style, heir]); }
    }
    const order = before.map(style => style.id);
    return { styles, undo(live, box) {
        const here = new Map(live.styles.map(style => [style.id, style])), back = new Map(styles.map(style => [style.id, style]));
        for (const [id, picture] of moved) if (here.get(id) && ownedStylePicture(here.get(id).picture) === picture) delete here.get(id).picture;
        for (const [id, star] of stars) if (here.get(id)?.favorite === star) delete here.get(id).favorite;
        live.styles = [...order.map(id => here.get(id) || back.get(id)).filter(Boolean), ...live.styles.filter(style => !order.includes(style.id))];
        if (live.activeStyleId === now) live.activeStyleId = active;
        if (box) for (const [kind, style, heir] of pins) if (miniPin(box, kind).style === heir) setMiniPin(box, kind, { style });
    } };
}
