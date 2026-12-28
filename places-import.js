// Places kept by other picture extensions of the same SillyTavern.
// Read only: nothing there is changed or deleted. Pure rules: no DOM, no network, no SillyTavern globals.
import { IMAGEN_KEY, SLAY_KEY, TITLES, cardText, isSomebody, line, list, markOf, names, ownerOf, pictureOf, plain, slaySets, table } from './people-import.js';

const fold = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/**
 * [{ id, name, words, about, image, source, maybe }]
 * words: every name the place is called by. maybe: the list there holds people as well, so the player decides.
 */
export function importedPlaces(all) {
    // A book may hold thousands of records and the menu counts them when it opens: every look-up goes by a key.
    const places = [], twins = new Map();
    const add = (source, called, { label = '', image = '', about = '', maybe = false }) => {
        const words = called.filter(isSomebody), text = cardText(about);
        if (!words.length || !image && !text) return;
        // The same room stands in the slots, in every pack and in the library once more.
        const key = image || '\n' + fold(words[0]) + '\n' + text, twin = twins.get(key);
        if (twin) {
            twin.about ||= text; twin.maybe &&= maybe;
            for (const word of words) if (!twin.words.some(known => fold(known) === fold(word))) twin.words.push(word);
            return;
        }
        const place = { id: 'place:' + source + ':' + markOf(image || text), name: words[0], label: line(label), words, about: text, image, source: TITLES[source], maybe };
        places.push(place); twins.set(key, place);
    };

    const slay = all?.[SLAY_KEY];
    if (plain(slay)) {
        // The library first: only there every picture has a name of its own.
        for (const saved of list(slay.savedChars)) if (plain(saved) && saved.kind === 'place')
            for (const look of list(saved.looks)) if (plain(look)) add('slay', names(saved.names ?? saved.name), { label: look.label, image: pictureOf(look), about: line(look.desc) || saved.desc });
        const slots = refs => { for (const ref of list(refs?.locReferences)) if (plain(ref)) add('slay', names(ref.name), { image: pictureOf(ref), about: ref.desc }); };
        for (const [, refs] of [...table(slay.perCharacterRefs), ...table(slay.slayGroupRefs)]) for (const set of slaySets(refs)) slots(set.refs);
        slots(slay);
    }
    const imagen = all?.[IMAGEN_KEY];
    if (plain(imagen)) {
        const source = ownerOf(imagen, all);
        for (const book of [...list(imagen.lorebooks), { refs: imagen.additionalReferences }])
            for (const ref of list(book?.refs)) if (plain(ref)) add(source, names(ref.name), { image: pictureOf(ref), about: ref.description, maybe: true });
    }
    // One place with several pictures becomes several places, and each needs a name to be told from the others.
    const taken = new Map();
    for (const place of places) {
        const key = fold(place.name), n = (taken.get(key) || 0) + 1; taken.set(key, n);
        place.title = place.name + (place.label ? ' · ' + place.label : n > 1 ? ' ' + n : '');
    }
    return places.map(({ label, name, title, ...place }) => ({ ...place, name: title })).sort((a, b) => Number(a.maybe) - Number(b.maybe));
}

/**
 * What a place is recognised by here. The same word on two places would always bring the first of them,
 * so a word that is taken already stays with its owner.
 */
export function freeWords(place, existing) {
    const taken = new Set(existing.flatMap(other => list(other.words).length ? other.words : [other.name]).map(fold));
    return place.words.filter(word => !taken.has(fold(word)));
}
/** Whether it is here already: moved from there, or simply called the same. '' | 'moved' | 'named' */
export function placesHere(existing) {
    const marks = new Set(existing.map(other => other.from).filter(Boolean)), called = new Set(existing.map(other => fold(other.name)));
    return place => marks.has(place.id) ? 'moved' : called.has(fold(place.name)) ? 'named' : '';
}
export const placeHere = (place, existing) => placesHere(existing)(place);
