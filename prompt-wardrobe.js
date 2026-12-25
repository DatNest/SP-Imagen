// Clothes from the photo wardrobe for one finished prompt. Pure rules: no DOM, no network, no
// SillyTavern globals. What somebody wears in the chat is not touched, only the text of this picture.
import { isNothing } from './nothing-on.js';
import { englishPieces, outfitPicture, ownsOutfit, typeName, untranslated, wornText } from './wardrobe-closet.js';
import { closetLooks, samePerson, viewOfPerson } from './image-references.js';
import { FRAMES, frameSlots, tagged } from './frame-clothing.js';
import { hasClothes, paintOutfit, paintWords, wornKind } from './wardrobe-paint.js';
import { normalizeCharacterName } from './character-identity.js';
import { knownPerson, personPieces, scenePieces, splitPrompt } from './prompt-areas.js';

const fold = text => String(text || '').toLocaleLowerCase('ru').replace(/ё/g, 'е');

/** Whose section this is: the name itself says more than an alias, and two possible owners are nobody. */
function personOf(people, name, id = '') {
    const same = people.filter(person => samePerson([person.name, ...person.aliases], [name]));
    const exact = same.filter(person => normalizeCharacterName(person.name) === normalizeCharacterName(name));
    return same.find(person => id && person.key === id) || exact[0] || (same.length === 1 ? same[0] : null);
}

/**
 * Everything that hangs in the wardrobe and has a description: the clothes of this person first,
 * then the shared ones, then those of the others.
 */
export function outfitChoices({ closet, people, name, id = '' }) {
    const person = personOf(people, name, id), owners = new Map();
    // Hundreds of outfits belong to a few people: each owner is looked for once.
    const ownerOf = outfit => { if (!owners.has(outfit.owner)) owners.set(outfit.owner, people.find(item => ownsOutfit(item, outfit)) || null); return owners.get(outfit.owner); };
    return closet.outfits.filter(outfit => outfit.pieces.length).map(outfit => paintOutfit(outfit, null, closet.looks)).map(outfit => {
        const mine = Boolean(person && ownsOutfit(person, outfit)), owner = mine ? person : outfit.owner ? ownerOf(outfit) : null;
        const whose = mine ? '' : outfit.owner ? owner?.name || outfit.ownerName || 'другой персонаж' : 'общий';
        const wears = outfit.pieces.map(piece => piece.label || piece.text);
        return {
            id: outfit.id, name: outfit.name || 'Без названия', whose, order: mine ? 0 : outfit.owner ? 2 : 1, picture: outfitPicture(outfit, outfit.owner ? owner : person), wears,
            partial: Boolean(outfit.partial), translate: untranslated([outfit], closet.words).length > 0,
            search: fold([outfit.name, whose, typeName(closet, outfit.type), ...wears, ...outfit.pieces.map(piece => piece.text)].join(' ')),
        };
    }).sort((a, b) => a.order - b.order);
}
/** Every word of the search has to be somewhere: in the name, in the owner or in a garment. */
export const matches = (choice, search) => fold(search).split(/\s+/u).every(word => choice.search.includes(word));

// These marks divide the prompt itself, inside of a garment they would tear it apart.
const harmless = text => text.replace(/\btext\s*:/giu, 'text ').replace(/[|"#]+/gu, ' ').replace(/\s+/gu, ' ').trim();
const NOTHING_ON = /^(?:(?:completely|fully|totally|entirely) )?(?:nude|naked|undressed|unclothed|no cloth(?:es|ing))$/iu;
const plainWords = text => text.replace(/-?\d*\.?\d+::|::|[{}[\]]/gu, ' ').replace(/\s+([,;])/gu, '$1').replace(/\s+/gu, ' ').trim();
const whole = text => [['{', '}'], ['[', ']']].every(([open, close]) => text.split(open).length === text.split(close).length) && text.split('::').length % 2 === 1;
/** The outfit together with what it leaves on. Emphasis, {{…}} or 1.2::…::, is dropped when a garment inside of it goes. */
function dressOver(outfit, pieces, now) {
    if (!outfit.partial && hasClothes(pieces)) {
        // Another dress, the same face: the make-up of the picture stays when the outfit brings none of its own.
        const kept = plainWords(now).split(',').map(part => part.trim()).filter(part => { const kind = wornKind(part); return kind && !pieces.some(piece => piece.slot === kind); });
        return [wornText(outfit, pieces), ...kept].join(', ');
    }
    // Only the make-up is put on somebody who wears nothing: the words of the prompt stay, "no clothing" is not written into it.
    if (NOTHING_ON.test(now.trim()) && !hasClothes(pieces)) return [isNothing(now) ? '' : now.trim(), wornText({ ...outfit, partial: false }, pieces)].filter(Boolean).join(', ');
    const before = NOTHING_ON.test(now.trim()) ? 'no clothing' : now, text = wornText(outfit, pieces, before), bare = wornText(outfit, pieces, plainWords(before));
    return whole(text) && plainWords(text) === plainWords(bare) ? text : bare;
}

/**
 * The clothes of person number `index` written anew from an outfit.
 * `now`: the words that stand there. Separate garments, a coat for example, keep what they do not replace.
 * `fit`: leave out what this framing does not show, the same rule as for a new picture.
 * Returns { text, look, cut }: `look` tells which photo belongs to these clothes.
 */
export function clothesFor({ closet, people = [], outfitId, prompt, map = {}, index, now = '', fit = false, single = true }) {
    const outfit = paintOutfit(closet.outfits.find(item => item.id === outfitId), null, closet.looks), drawn = splitPrompt(prompt), who = drawn.people[index];
    if (!outfit?.pieces.length) throw Error('Этого наряда уже нет в гардеробе. Одежда не изменена.');
    if (!who) throw Error('Этого персонажа уже нет в промпте.');
    // The hairstyle of a finished picture is a part of the appearance, and only the clothes are changed here.
    const pieces = englishPieces(outfit.pieces.filter(piece => piece.slot !== 'hair'), closet.words).map(piece => ({ ...piece, text: harmless(piece.text) }));
    const full = dressOver(outfit, pieces, now).trim();
    let text = full;
    if (fit) {
        const text0 = drawn.text, characters = drawn.people.map((person, i) => {
            const saved = knownPerson(map, person, drawn.people) || {}, parts = personPieces(text0, person, saved), view = parts.find(part => part.kind === 'view')?.preset;
            return { name: person.name, hint: view ? '' : viewOfPerson(map, [person.name]).hint, frame: saved.frame, appearance: view ? '[[NESS_VIS:person:' + view + ']]' : '', wardrobe: '', action: parts.filter(part => ['action', 'extra', 'whole'].includes(part.kind)).map(part => text0.slice(part.from, part.to)).join(', ') };
        });
        // What a balloon or a sign says is not about the camera: "a full body workout".
        const scene = scenePieces(text0, map).filter(piece => ['opening', 'scene'].includes(piece.kind)).map(piece => text0.slice(piece.from, piece.to)).join('; ');
        // The choice of the player counts while the prompt still says it: the scene may have been rewritten by hand.
        const chosen = single && Object.hasOwn(FRAMES, map.chosen || '') && tagged(scene, map.chosen) ? map.chosen : '';
        const framed = words => frameSlots({ opening: map.opening || '', scene, chosen, frame: single ? map.frame : '', characters: characters.map((item, i) => i === index ? { ...item, wardrobe: words } : item), single, words: paintWords(pieces) }).characters[index].wardrobe.trim();
        text = framed(full);
        // Only shoes, and the picture ends at the waist: there is nothing to change.
        if (!text || !framed(pieces.map(piece => piece.text).join(', '))) throw Error('В этом кадре из наряда ничего не видно, поэтому одежда не изменена.');
    }
    const person = personOf(people, who.name);
    const [look] = closetLooks({ dressed: [{ person: { name: who.name, aliases: person ? [person.name, ...person.aliases].filter((alias, i, all) => alias !== who.name && all.indexOf(alias) === i) : [] }, outfit, pieces }], records: [[who.name, full]] });
    return { text, look: look || null, cut: text !== full };
}
