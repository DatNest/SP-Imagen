// Cards made out of people found in other extensions. Pure rules: no DOM, no network.
import { characterNameKeys } from './character-identity.js';
import { freeLabel } from './library-photo-view.js';
import { libraryPhoto, setLibraryPhoto } from './library-photo.js';
import { resolveLibraryEntry } from './library-versions.js';
import { personKey, textFormat } from './people-import.js';
import { newAliases, supplementCard } from './card-merge.js';

const records = data => ['personas', 'characters'].flatMap(group => Object.entries(data?.[group] || {}).map(([id, entry]) => ({ id, group, entry })));
const keysOf = entry => [entry.name, entry.promptName, ...(Array.isArray(entry.aliases) ? entry.aliases : [])].flatMap(characterNameKeys);
/** Every name of every card, read once: there may be hundreds of both. */
function directory(data) {
    const found = new Map();
    for (const item of records(data)) if (item.entry && typeof item.entry === 'object') for (const key of new Set(keysOf(item.entry))) found.set(key, [...(found.get(key) || []), item]);
    return found;
}

/** The card this person already has: by the name first, then by another name. */
export function cardOf(data, person, cards = directory(data)) {
    const all = cards.get(person.key) || [], group = person.role === 'persona' ? 'personas' : 'characters';
    const same = all.filter(({ entry }) => personKey(entry.name) === person.key);
    return same.find(item => item.group === group) || same[0] || all[0] || null;
}
export const cardsOf = (data, people) => { const cards = directory(data); return new Map(people.map(person => [person.key, cardOf(data, person, cards)])); };

/** Names that already belong to somebody else: to the other cards and to the people who move at the same time. */
export function otherNames(data, target, people = []) {
    return new Set([...records(data).filter(item => item.id !== target?.id).flatMap(item => keysOf(item.entry || {})), ...people.map(person => person.key || personKey(person.name))]);
}

/** Who has been moved once is not a newcomer, even if the card has got another name since or was deleted. */
export const whoMark = person => 'who:' + person.key;
/** People who have nothing here yet. Those that may be places are not counted: nobody knows. */
export function newcomers(people, data, moved) {
    const cards = cardsOf(data, people);
    return people.filter(person => !person.maybe && !cards.get(person.key) && !moved.has(whoMark(person)) && person.looks.some(look => !moved.has(look.id)));
}

/**
 * ready: [{ person, look, way: 'card' | 'photo' | 'more', entry: null | { base, appearanceFormat, … }, photo, subject, add }]
 * `add` belongs to 'more', the card that is supplemented: { version, items, aliases, looks: [ids] }.
 * `entry` holds an appearance that a model has described; without it the text of the look is used.
 * Changes `data` and returns what has happened. A card with a text of its own never loses it.
 */
export function putPeople(data, ready, newId) {
    const done = { cards: 0, versions: 0, photos: 0, more: 0, names: 0, russian: 0, ids: [] }, made = new Map();
    // Everybody's place is found before anything is added: a new card must not catch the next person by another name.
    const homes = cardsOf(data, ready.map(item => item.person)), wanted = new Map(ready.map(({ person }) => [person.key, person]));
    const taken = new Set(records(data).flatMap(item => keysOf(item.entry || {})));
    const busyNames = (target, person) => otherNames(data, target, ready.map(item => item.person).filter(other => other.key !== person.key));
    for (const { person, look, way, entry, photo, subject, add } of ready) {
        const target = made.get(person.key) || homes.get(person.key);
        if (way === 'more') {
            if (!target) continue;
            const names = newAliases(add.aliases, target.entry, busyNames(target, person)), had = libraryPhoto(resolveLibraryEntry(target.entry, add.version));
            const next = supplementCard(target.entry, { ...add, aliases: names, photo, title: 'Из ' + person.sources[0] });
            data[target.group][target.id] = target.entry = next;
            done.more++; done.names += names.length; if (photo && !had) done.photos++;
            // A photo that has not opened may be offered again.
            done.ids.push(...add.looks.filter(id => id !== look?.id || look.text || photo), whoMark(person));
            continue;
        }
        if (way === 'photo') {
            if (!target || !photo || libraryPhoto(target.entry)) continue;
            setLibraryPhoto(target.entry, 'main', photo, false);
            // The description of this look is still there to be taken.
            done.photos++; done.ids.push(look.id + (look.text ? ':photo' : ''), whoMark(person));
            continue;
        }
        const appearance = entry ? { ...entry } : { base: look.text, appearanceFormat: textFormat(look.text) };
        if (!String(appearance.base || '').trim()) continue;
        if (photo) appearance.libraryPhoto = photo;
        if (/[а-яё]{3}/i.test(appearance.base)) done.russian++;
        if (target) {
            const labels = ['Основная', ...Object.values(target.entry.versions || {}).map(version => version.label)];
            const id = newId('version', new Set(Object.keys(target.entry.versions || {})));
            // A version is a whole appearance of its own; the name belongs to the card.
            target.entry.versions = { ...target.entry.versions, [id]: { label: freeLabel(labels, look.label || 'Из ' + person.sources[0]), appearance } };
            done.versions++;
            const names = newAliases(person.aliases, target.entry, busyNames(target, person));
            if (names.length) { target.entry.aliases = [...(target.entry.aliases || []), ...names]; done.names += names.length; }
        } else {
            const free = person.aliases.filter(alias => { const keys = characterNameKeys(alias); return !keys.some(key => taken.has(key) || key !== person.key && wanted.has(key)); });
            const group = person.role === 'persona' ? 'personas' : 'characters', id = newId('character', new Set(records(data).map(item => item.id)));
            data[group][id] = { name: person.name, aliases: free, ...appearance, ...(subject ? { subject } : {}) };
            for (const key of keysOf(data[group][id])) taken.add(key);
            made.set(person.key, { id, group, entry: data[group][id] });
            done.cards++;
        }
        done.ids.push(look.id, whoMark(person));
    }
    done.ids = [...new Set(done.ids)];
    return done;
}
