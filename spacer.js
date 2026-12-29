// Some models write "$$", "&nbsp;" or a blank that only looks like a space (an invisible mark, the empty braille cell)
// instead of the spaces: a jailbreak may ask for it, so that a filter of the provider does not read the words.
// Pure rules only: no DOM, no network, no SillyTavern globals.

// In the hidden lines of the story every one of them is a space, the joiner between two letters too.
const IN_STORY = /\$\$|&(?:nbsp|ensp|emsp|thinsp);|&#(?:160|x0*a0);|[\u200b-\u200d\u2060\ufeff\u2800\u3164]/giu;
// In an answer of the director the joiner stays: it holds the parts of one emoji together in a speech bubble.
// Only pairs of dollars are spaces, one pair or a few: "$$$" on the sign of a shop stays as it is.
const IN_ANSWER = /(?<!\$)(?:\$\$)+(?!\$)|&(?:nbsp|ensp|emsp|thinsp);|&#(?:160|x0*a0);|[\u00a0\u200b\u200c\u2060\ufeff\u2800\u3164]/giu;

/** Each becomes as many spaces as it has characters, so every place in the text stays where it was. */
export const spaced = text => String(text).replace(IN_STORY, found => ' '.repeat(found.length));

/** An answer of the text model with plain spaces: "Romance$$/$$Attraction" is "Romance / Attraction" again. */
export const unspaced = text => String(text).replace(IN_ANSWER, ' ');
