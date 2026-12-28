// People and picture styles kept by other picture extensions of the same SillyTavern.
// Read only: nothing there is changed or deleted. Pure rules: no DOM, no network, no SillyTavern globals.
import { characterNameKeys, normalizeCharacterName } from './character-identity.js';
import { sillyImage } from './wardrobe-import.js';

/** Three different extensions keep their settings under this one key, so they are told apart by what is inside. */
export const IMAGEN_KEY = 'inline_image_gen';
export const SLAY_KEY = 'slay_image_gen';
export const FORGE_KEY = 'BB-Comic-Forge';

export const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const list = value => Array.isArray(value) ? value : [];
export const table = value => plain(value) ? Object.entries(value).filter(([, item]) => plain(item)) : [];
export const line = value => (typeof value === 'string' || typeof value === 'number' ? String(value) : '').replace(/\s+/g, ' ').trim();
export const names = value => [...new Set((Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;\n]+/) : [value]).map(item => line(item)).filter(Boolean))];
/** The whole extension takes «Мира» and «Mira» for one person, and so does the move. */
export const personKey = name => characterNameKeys(name).at(-1) || '';
/** A short mark of a picture or a text. It stays the same when other records come and go. */
export function markOf(value) {
    const step = Math.max(1, Math.floor(value.length / 2000));
    let hash = 5381;
    for (let i = 0; i < value.length; i += step) hash = (hash * 33 ^ value.charCodeAt(i)) >>> 0;
    return hash.toString(36) + value.length.toString(36);
}

/** Slots that were never given a name. A card called "User" would catch every request. */
const NOBODY = /^(?:\{\{\s*(?:user|char)\s*\}\}|user|you|me|char|character|persona|npc|name|none|assistant|unnamed|пользователь|юзер|персонаж|персона|нпс|имя|без имени)\s*\d*$/i;
export const isSomebody = name => Boolean(normalizeCharacterName(name)) && !NOBODY.test(name);

/** Text for a card: one line, without the signs that divide the prompt of a picture. As long as it is: nothing is cut off. */
export function cardText(value) {
    const rows = (typeof value === 'string' || typeof value === 'number' ? String(value) : '').replace(/<think\b[^<>]*>[\s\S]*?<\/think\s*>/gi, ' ').replace(/<\/?[a-z][^<>]*>/gi, ' ')
        .replace(/\[\[|\]\]|\{\{|\}\}|[*_`#]{2,}|^\s*[-•*#]+\s+/gm, ' ')
        .split(/[\r\n]+/).map(row => row.trim()).filter(Boolean);
    return rows.map((row, index) => index < rows.length - 1 ? row + ('.!?,:'.includes(row.at(-1)) ? ' ' : ', ') : row).join('')
        .replace(/\s*[;|]+\s*/g, ', ').replace(/\s+/g, ' ').replace(/(?:,\s*){2,}/g, ', ').replace(/^[\s,.]+|[\s,]+$/g, '').trim();
}
/** Short pieces between commas are tags, sentences are not. */
export function textFormat(text) {
    const parts = String(text || '').split(',').map(part => part.trim()).filter(Boolean);
    const words = parts.reduce((sum, part) => sum + part.split(/\s+/).length, 0);
    return parts.length >= 3 && words / parts.length <= 4 && !/[.!?]\s+\p{Lu}/u.test(text) ? 'tags' : 'prose';
}
export const pictureOf = ref => sillyImage({ base64: [ref?.imageBase64, ref?.imageData, ref?.base64, ref?.avatarData].find(value => typeof value === 'string' && value), imagePath: [ref?.imagePath, ref?.path, ref?.image].find(value => typeof value === 'string' && value) });

export const TITLES = { nya: 'SillyWardrobe', silly: 'sillyimages', notso: 'notsosillynotsoimages', slay: 'SLAY Images', forge: 'BB Comic Forge' };
/** Whose settings lie under the shared key. */
export function ownerOf(settings, all) {
    if (['novelLibrary', 'charRef', 'npcReferences', 'refScope'].some(key => Object.hasOwn(settings, key))) return 'notso';
    return plain(all?.silly_wardrobe) || ['npcList', 'prefixes', 'avatarItems', 'extBlocksPromptBindings'].some(key => Object.hasOwn(settings, key)) ? 'nya' : 'silly';
}

/** Every set of slots SLAY keeps for one character: the working one and the saved packs. [{ refs, label }] */
export const slaySets = refs => [{ refs, label: '' }, ...list(refs?.packs).filter(pack => plain(pack?.refs)).map(pack => ({ refs: pack.refs, label: line(pack.name) }))];
/** The card a profile of Comic Forge belongs to: 'v2:["character","<file of the card>","<chat>"]', in older versions 'character:<file>:<name>'. */
export function forgeOwner(key, characters = {}) {
    let file = '';
    if (key.startsWith('v2:')) { try { const [kind, id] = JSON.parse(key.slice(3)); if (kind === 'character') file = String(id ?? ''); } catch { /* somebody else's key */ } }
    else file = Object.keys(characters).find(name => key.startsWith('character:' + name + ':') || key.startsWith('chat:character:' + name + ':')) || '';
    return Object.hasOwn(characters, file) ? characters[file] : '';
}

/**
 * [{ key, name, aliases, role: 'character' | 'persona', sources: [title], maybe, looks: [{ id, label, image, text }] }]
 * all: every extension's settings; characters: file of the card -> its name; personas: file of the avatar -> name; persona: who the user is now.
 * maybe: the list there also holds places and things, so nobody can tell a person for sure.
 */
export function importedPeople(all, { characters = {}, personas = {}, persona = '' } = {}) {
    const people = new Map(), byFile = (files, key) => {
        const file = String(key).replace(/^(?:avatar|persona|character):/, '');
        return Object.hasOwn(files, file) ? files[file] : '';
    };
    const add = (source, called, { role = 'character', aliases = [], slot = '', label = '', image = '', text = '', maybe = false }) => {
        const [name = '', ...others] = Array.isArray(called) ? called : [line(called)];
        const description = cardText(text);
        if (!isSomebody(name) || !image && !description) return;
        const key = personKey(name);
        if (!people.has(key)) people.set(key, { key, name, aliases: [], role, sources: [], maybe: true, looks: [] });
        const person = people.get(key);
        if (role === 'persona') person.role = role;
        if (!maybe) person.maybe = false;
        if (!person.sources.includes(TITLES[source])) person.sources.push(TITLES[source]);
        for (const alias of [...others, ...aliases]) if (isSomebody(alias) && normalizeCharacterName(alias) !== normalizeCharacterName(person.name) && !person.aliases.some(item => normalizeCharacterName(item) === normalizeCharacterName(alias))) person.aliases.push(alias);
        // One reference is often kept in several places: for every chat and once more for all of them.
        const twin = person.looks.find(look => image ? look.image === image : look.text === description);
        if (twin) { twin.text ||= description; twin.label ||= line(label); return; }
        const words = description && person.looks.find(look => look.text === description && !look.image);
        if (words) { words.image = image; return; }
        person.looks.push({ id: source + ':' + (slot || key.slice(0, 60)) + ':' + markOf(image || description), label: line(label), image, text: description });
    };
    /** Three slots: the character, the user, and the others. */
    const slots = (source, refs, { char = '', label = '' } = {}) => {
        if (!plain(refs)) return;
        const words = ref => [ref.novelDescription, ref.novelHair].filter(value => typeof value === 'string' && value.trim()).join(', ');
        const put = (ref, fallback, role) => {
            if (!plain(ref)) return;
            const called = names(ref.name).filter(isSomebody);
            // An unnamed slot of the user is called after whoever the user is today, so the name is no part of its mark.
            add(source, called.length ? called : [fallback], { role, slot: called.length || role !== 'persona' ? '' : '~user', label, image: pictureOf(ref), text: words(ref) });
        };
        put(refs.charRef, char, 'character');
        put(refs.userRef, persona, 'persona');
        for (const ref of list(refs.npcReferences)) put(ref, '', 'character');
    };

    const imagen = all?.[IMAGEN_KEY];
    if (plain(imagen)) {
        const source = ownerOf(imagen, all), library = plain(imagen.characterReferenceLibrary) ? imagen.characterReferenceLibrary : {};
        for (const [bucket, role, files] of [['characters', 'character', characters], ['users', 'persona', personas]])
            for (const [key, entry] of table(library[bucket])) {
                const primary = plain(entry.primary) ? entry.primary : {}, extra = list(entry.appearanceItems).filter(item => plain(item) && item.enabled !== false);
                const file = key.replace(/^(?:avatar|persona|name):/, ''), known = byFile(files, key) || (/^(?:avatar|persona):/.test(key) ? file.replace(/\.[^.]+$/, '') : /^name:/.test(key) ? file : '');
                // Older versions kept lists of pictures and of texts.
                const old = list(entry.references).find(item => pictureOf(item)) || {};
                const text = [primary.description, ...list(entry.descriptions).map(item => plain(item) ? item.description || item.text : item), ...extra.map(item => item.description)].filter(item => typeof item === 'string' && item.trim());
                add(source, line(entry.displayName) || known, { role, aliases: names(entry.triggerKeywords), image: pictureOf(primary) || pictureOf(old) || pictureOf(extra.find(item => pictureOf(item))), text: [...new Set(text)].join('\n') });
            }
        for (const npc of list(imagen.npcList)) if (plain(npc)) add(source, line(npc.name), { aliases: names(npc.aliases), image: pictureOf(npc), text: npc.appearance });
        for (const item of list(imagen.avatarItems)) if (plain(item)) add(source, line(item.name), { role: item.target === 'user' ? 'persona' : 'character', image: pictureOf(item), text: item.appearance, maybe: true });
        for (const book of [...list(imagen.lorebooks), { refs: imagen.additionalReferences }])
            for (const ref of list(book?.refs)) if (plain(ref)) add(source, line(ref.name), { image: pictureOf(ref), text: ref.description, maybe: true });
        slots(source, imagen);
        for (const [key, refs] of table(imagen.characterRefs)) slots(source, refs, { char: byFile(characters, key) });
        // An appearance saved in the library there: words only, the hair apart.
        for (const saved of list(imagen.novelLibrary)) if (plain(saved) && saved.kind === 'description') add(source, line(saved.name), { text: [saved.text, saved.hair].filter(value => typeof value === 'string' && value.trim()).join(', ') });
    }

    const slay = all?.[SLAY_KEY];
    if (plain(slay)) {
        for (const saved of list(slay.savedChars)) {
            if (saved?.kind === 'place') continue; // rooms and streets lie in the same list, see places-import.js
            const called = names(saved?.names ?? saved?.name);
            for (const look of list(saved?.looks)) if (plain(look)) add('slay', called, { label: look.label, image: pictureOf(look), text: look.desc || saved.desc });
        }
        for (const [char, refs] of table(slay.perCharacterRefs)) for (const set of slaySets(refs)) slots('slay', set.refs, { char, label: set.label });
        for (const [, refs] of table(slay.slayGroupRefs)) slots('slay', { userRef: refs.userRef });
        slots('slay', { userRef: slay.userRef, charRef: slay.charRef, npcReferences: slay.npcReferences });
        for (const item of list(slay.savedPortraits)) if (plain(item)) add('slay', names(item.name), { label: item.note, image: pictureOf(item) });
    }

    const forge = all?.[FORGE_KEY];
    if (plain(forge)) {
        const cast = (refs, char) => { for (const ref of list(refs)) if (plain(ref)) {
            const role = ref.id === 'user' ? 'persona' : 'character', called = names(ref.name).filter(isSomebody), own = ref.id === 'user' ? persona : ref.id === 'char' ? char : '';
            add('forge', called.length ? called : [own], { role, slot: called.length || role !== 'persona' ? '' : '~user', image: pictureOf(ref), text: ref.description });
        } };
        for (const [key, refs] of Object.entries(plain(forge.referenceProfiles) ? forge.referenceProfiles : {})) cast(refs, forgeOwner(key, characters));
        // The working copy is that of the chat opened last: whose it is, only its key can tell.
        cast(forge.references, forgeOwner(line(forge.activeReferenceProfileKey), characters));
    }
    return [...people.values()].sort((a, b) => Number(a.maybe) - Number(b.maybe));
}

// Styles ---------------------------------------------------------------------

const styleText = value => (typeof value === 'string' ? value : '').trim();
/** SLAY wraps a look into a long instruction for the role-play model. The artist needs only the look itself. */
function looksOnly(value) {
    const text = styleText(value);
    if (!/<image_gen|\bSTYLE:/i.test(text)) return text;
    return (/^[\t ]*STYLE:[\t ]*(.+)$/im.exec(text)?.[1] || '').replace(/^\{\{.*\}\}$/, '').trim();
}
/** "Avoid: x, y" at the end is a wish about what should not be there. */
export function splitAvoid(value) {
    const found = /(?:^|[\s,.;(])(?:avoid|negative(?:\s+prompt)?)\s*:/i.exec(value), trim = text => text.replace(/^[\s,.;:(]+|[\s,;:]+$/g, '');
    return found ? { value: trim(value.slice(0, found.index)), negative: trim(value.slice(found.index + found[0].length)).replace(/\)$/, '') } : { value, negative: '' };
}

/** What these extensions put there themselves: nobody has chosen it, so it is not offered. */
const STOCK = new Set(['185qb5vz', '19h2rww48', '1v7oparc9', 'chmafq5p']);
const isStock = text => STOCK.has(markOf(text));

/** Nya-Imagen keeps pieces of a style in lists of their own. The names are those its user sees. */
const STYLE_PIECES = [['prefixes', 'activePrefixId', 'Префикс'], ['suffixes', 'activeSuffixId', 'Суффикс'], ['novelaiPresets', 'activeNovelaiPresetId', 'Пресет NovelAI']];

/**
 * [{ id, name, value, negative, source, active, piece, same, image }]: `negative` is what the style asks to leave out,
 * `piece` names the list of a style that is not in the main one, `same` is the name of an earlier style with the very same text,
 * `image` is the picture its owner has put on it.
 */
export function importedStyles(all) {
    const styles = [], add = (source, { id, name, value, negative = '', active = false, piece = '', image = '' }) => {
        const whole = styleText(value);
        if (!whole) return;
        // A style may be nothing but bans. Then its text stays empty: among the wishes the bans would be drawn.
        const split = splitAvoid(whole), text = split.value, without = [split.negative, styleText(negative)].filter(Boolean).join(', ');
        if (!text && !without) return;
        const twin = styles.find(style => style.value === text && style.negative === without), picture = sillyImage({ imagePath: image }), mark = 'style:' + source + ':' + (piece ? piece + ':' : '') + (line(id) || markOf(text || without));
        let own = mark;
        for (let n = 2; styles.some(style => style.id === own); n++) own = mark + ':' + n;
        if (twin && picture) twin.image ||= picture;
        styles.push({ id: own, name: line(name) || (piece || 'Стиль') + ' ' + (styles.filter(style => style.piece === piece).length + 1), value: text, negative: without, source: TITLES[source], active, piece, same: twin?.name || '', image: picture });
    };
    const imagen = all?.[IMAGEN_KEY];
    if (plain(imagen)) {
        const source = ownerOf(imagen, all), negatives = list(imagen.negativePrompts).filter(plain);
        for (const style of list(imagen.styles).filter(plain).length ? list(imagen.styles) : list(imagen.stylePresets)) if (plain(style))
            add(source, { id: style.id, name: style.name, value: style.value ?? style.style, negative: negatives.find(item => line(item.name) && line(item.name) === line(style.name))?.value, active: Boolean(style.id) && style.id === imagen.activeStyleId });
        const library = list(imagen.novelLibrary).filter(plain);
        for (const style of library) if (style.kind === 'style')
            add(source, { id: style.id, name: style.name, value: style.text, negative: style.negative ?? library.find(item => item.kind === 'negative' && (item.id === 'negative:' + style.id || line(item.name) === line(style.name)))?.text, active: Boolean(style.id) && style.id === imagen.novelStyle, image: style.image });
    }
    const slay = all?.[SLAY_KEY];
    if (plain(slay)) {
        for (const style of list(slay.slayCustomStyles)) if (plain(style)) add('slay', { id: style.id, name: style.name, value: looksOnly(style.desc) || looksOnly(style.block), active: Boolean(style.id) && style.id === slay.slayStyleCustomId, image: style.cover });
        // The picked style is usually one of those above.
        if (typeof slay.slayStyle === 'string' && !styles.some(style => style.source === TITLES.slay && style.value === splitAvoid(looksOnly(slay.slayStyle)).value)) add('slay', { id: 'picked', name: slay.slayStyleName, value: looksOnly(slay.slayStyle), active: true });
    }
    const forge = all?.[FORGE_KEY];
    if (plain(forge)) {
        for (const style of list(forge.savedStyles)) if (plain(style)) add('forge', { id: style.id, name: style.label, value: style.prompt });
        for (const style of list(forge.tagStyles)) if (plain(style)) add('forge', { id: style.id, name: style.label, value: style.tags });
    }
    // The pieces come last: a real style must never be called a copy of a piece.
    if (plain(imagen)) for (const [key, picked, piece] of STYLE_PIECES) for (const item of list(imagen[key]).filter(plain))
        add(ownerOf(imagen, all), { id: item.id, name: item.name, value: item.value ?? (typeof item.tags === 'string' ? item.tags : ''), active: Boolean(item.id) && item.id === imagen[picked], piece });
    if (plain(slay) && !isStock(styleText(slay.novelPrefix))) add('slay', { id: 'prefix', name: 'Префикс SLAY', value: slay.novelPrefix, piece: 'Префикс' });
    if (plain(forge)) for (const preset of list(forge.illustrationPresets)) if (plain(preset) && styleText(preset.styleTags))
        add('forge', { id: preset.id, name: preset.label, value: preset.styleTags, negative: isStock(styleText(preset.negativePrompt)) ? '' : preset.negativePrompt, piece: 'Пресет иллюстрации' });
    return styles;
}

/**
 * Negatives that lie there by themselves: [{ id, name, value, source, tied }].
 * `tied` is the name of the style it already comes with. SP Imagen has no list of negatives, each one belongs to a style.
 */
export function importedNegatives(all, styles = importedStyles(all)) {
    const out = [], add = (source, { id = '', name = '', value }) => {
        const text = styleText(value).replace(/^(?:avoid|negative(?:\s+prompt)?)\s*:\s*/i, '');
        if (!text || isStock(text)) return;
        const twin = out.find(item => item.value === text);
        if (twin) { if (!line(twin.name)) twin.name = line(name); return; }
        out.push({ id: 'negative:' + source + ':' + markOf(text), name: line(name), value: text, source: TITLES[source], tied: styles.find(style => style.source === TITLES[source] && style.negative === text)?.name || '' });
    };
    const imagen = all?.[IMAGEN_KEY], slay = all?.[SLAY_KEY], forge = all?.[FORGE_KEY];
    if (plain(imagen)) {
        const source = ownerOf(imagen, all);
        for (const key of ['negativePrompts', 'novelaiNegativePresets']) for (const item of list(imagen[key])) if (plain(item)) add(source, item);
        for (const item of list(imagen.novelLibrary)) if (plain(item) && item.kind === 'negative') add(source, { name: item.name, value: item.text });
        add(source, { name: 'Негатив NovelAI', value: imagen.novelaiNegativePrompt });
        add(source, { name: 'Негатив NAISTERA', value: imagen.naisteraNegativePrompt });
    }
    if (plain(slay)) add('slay', { name: 'Негатив SLAY', value: slay.novelNegative });
    if (plain(forge)) {
        add('forge', { name: 'Негатив комиксов', value: forge.negativePrompt });
        for (const preset of list(forge.illustrationPresets)) if (plain(preset)) add('forge', { name: preset.label, value: preset.negativePrompt });
    }
    return out.map((item, at) => ({ ...item, name: item.name || 'Негатив ' + (at + 1) }));
}

/** The style of SP Imagen that is the same one. Styles without a text differ only in what they leave out. */
export const sameStyle = (style, existing) => existing.find(item => item.value === style.value && (style.value || String(item.preset?.settings?.negativePrompt || '').includes(style.negative)));
/** New styles for the list of SP Imagen: free names, nothing that is already there. */
export function freshStyles(picked, existing) {
    const taken = new Set(existing.map(style => style.name.toLocaleLowerCase()));
    return picked.filter(style => !style.same && !sameStyle(style, existing)).map(style => {
        let name = style.name;
        for (let n = 2; taken.has(name.toLocaleLowerCase()); n++) name = style.name + ' ' + n;
        taken.add(name.toLocaleLowerCase());
        return { ...style, name };
    });
}
