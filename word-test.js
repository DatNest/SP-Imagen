// Tests for the beginnings of words in Russian and English. The wardrobe goes through hundreds of them at once, and `\p{L}` with the flags
// `iu` costs a phone about ten times more than plain letters: every such expression is unfolded to all the letters of the world.
const LETTERS = 'a-zªµºß-öø-ÿĀ-ɏа-яѐ-ӿ';
/** The same expression with plain letters for `\p{L}`, inside of brackets too. */
export const plainLetters = source => source.replace(/\[(?:\\.|[^\]])*\]|\\p\{L\}/g, part => part[0] === '[' ? part.split('\\p{L}').join(LETTERS) : '[' + LETTERS + ']');
/** A word that begins with one of these: `'бант|bows?(?!\\p{L})'`. */
export const word = (source, flags = 'gi') => new RegExp(plainLetters('(?<![\\p{L}])(?:' + source + ')'), flags);

/** Answers to the same question are kept: a window drawn again asks about the same things. `keyOf` is everything the answer depends on. */
export function remembered(answer, keyOf, room = 4000) {
    const known = new Map();
    return (...asked) => {
        const key = keyOf(...asked);
        if (known.has(key)) return known.get(key);
        if (known.size >= room) known.clear();
        const said = answer(...asked);
        known.set(key, said);
        return said;
    };
}
