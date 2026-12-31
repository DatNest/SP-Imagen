// Places inside places: a location (a university) and its parts (a corridor, a classroom, the parking lot behind it).
// One level only: a part has no parts of its own. A place with no parts is a place as before.
// Pure rules only: no DOM, no network, no SillyTavern globals.
import { NOWHERE, placeMark } from './place-story.js';

const list = value => Array.isArray(value) ? value : [];
/** Between the location and its part, in the lists the models read and in the window. */
export const PATH = ' › ';
// The models write it as they like: «›», «>» or «→». A guillemet closes a quoted name: «Таверна «Медный чайник» у реки».
const SPLIT = /\s*(?:›|→|>)\s*/;
const same = value => String(value ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The location a part belongs to, or null. A lost or nested parent makes the place a location of its own. */
export function parentOf(places, place) {
    const id = place?.parent;
    if (!id || id === place.id) return null;
    const top = list(places).find(item => item?.id === id);
    return top && !top.parent ? top : null;
}
export const topOf = (places, place) => parentOf(places, place) || place || null;
export const partsOf = (places, id) => id ? list(places).filter(item => item?.parent === id && item.id !== id) : [];
export const isLocation = (places, place) => Boolean(place) && !parentOf(places, place) && partsOf(places, place.id).length > 0;
/** May this place go inside `into`? Only a place without parts of its own, and only into a place that is not a part itself. */
export function canGoInto(places, place, into) {
    if (!place || !into || place.id === into.id) return false;
    return !partsOf(places, place.id).length && !parentOf(places, into);
}

/** «Университет › Парковка». `nameOf` says what a place is called: '' for one that has no name yet. */
export function pathName(places, place, nameOf = item => String(item?.name || '').trim()) {
    const top = parentOf(places, place), own = nameOf(place);
    return [top && nameOf(top), own].filter(Boolean).join(PATH);
}
export const splitPath = name => String(name ?? '').split(SPLIT).map(part => part.trim()).filter(Boolean);

const named = (pool, name) => {
    const key = same(name);
    if (!key) return [];
    const found = pool.filter(place => same(place.name) === key);
    return found.length ? found : pool.filter(place => list(place.aka).some(old => same(old) === key));
};

/**
 * The card a hidden line means: { place, fresh }.
 * `fresh`: a place nobody has kept yet, { name, look, parent } — `parent` when it is a new part of a kept location;
 * then `place` is that location, for the heroes are in it all the same.
 * `near`: the location the story was in before, so that «Парковка» is its own parking lot and not another one.
 * `guess(name, pool)`: by the words, for a name written a little differently.
 */
export function resolveMark(mark, places, { guess = () => null, near = null } = {}) {
    const steps = splitPath(mark?.name), pool = list(places), whole = String(mark?.name || '').trim();
    if (!steps.length || !mark.fresh && NOWHERE.test(whole)) return { place: null, fresh: null };
    const part = steps.at(-1), look = String(mark?.look || '');
    // A kept place whose own name has an arrow in it: «Кафе -> Бар».
    if (steps.length > 1) { const kept = named(pool, whole); if (kept.length) return { place: kept.find(item => near && topOf(pool, item)?.id === near) || kept[0], fresh: null }; }
    if (steps.length > 1) {
        const [top] = named(pool.filter(place => !parentOf(pool, place)), steps[0]);
        if (top) {
            const parts = partsOf(pool, top.id), [found] = named(parts, part);
            if (found) return { place: found, fresh: null };
            const guessed = !mark.fresh && guess(part, [top, ...parts]);
            if (guessed) return { place: guessed, fresh: null };
            return { place: top, fresh: { name: part, look, parent: top.id } };
        }
    }
    const found = named(pool, part);
    // Two places of one name: the one of the location they were in.
    const place = found.find(item => near && topOf(pool, item)?.id === near) || found[0] || (!mark.fresh && guess(part, pool)) || null;
    // A new place that is no part of a kept one keeps its whole name.
    return { place, fresh: place ? null : { name: steps.length > 1 ? whole : part, look, parent: '' } };
}

/**
 * What the director has said about the place of its picture: { id } of a kept place, { none: true } when the moment
 * happens somewhere else, or null when it has said nothing that can be read: then the place found before stands.
 * `choices`: [{ id, name }] as the director was given them.
 */
export function pickedPlace(raw, choices) {
    const mark = placeMark(raw);
    if (!mark) return null;
    if (mark.fresh || NOWHERE.test(mark.name.trim())) return { none: true };
    const key = same(mark.name), whole = list(choices).find(item => same(item.name) === key);
    if (whole) return { id: whole.id };
    // Only the part, without its location: it counts when one place alone is called so.
    const tail = same(splitPath(mark.name).at(-1)), tails = list(choices).filter(item => same(splitPath(item.name).at(-1)) === tail);
    return tails.length === 1 ? { id: tails[0].id } : null;
}
