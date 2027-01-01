// A reply has variants (swipes), and SillyTavern swaps message.extra on every turn. While a picture is being drawn
// the player may turn to another variant, but the picture still belongs to the one it was made for.
import { withoutPictures } from './picture-tags.js';

/** Remember the variant before a paid request. */
export const noteVariant = message => ({ id: Number(message?.swipe_id) || 0, text: String(message?.mes ?? ''), count: message?.swipes?.length || 1 });

/**
 * Where the notes of that variant live now: the post itself while it is on the screen, its saved copy when it is turned away.
 * `swipe` is its number, only when another variant is on the screen.
 */
export function homeOf(message, made) {
    const variants = message?.swipes;
    if (!made || !Array.isArray(variants) || !variants.length) return { home: message };
    // Variants can be deleted meanwhile, so the text decides; an edited text leaves the number.
    let known = variants[made.id] === made.text ? made.id : variants.indexOf(made.text);
    // Another extension has put the address of its picture into the text meanwhile: the words are the same.
    if (known < 0) {
        const words = withoutPictures(made.text), same = text => withoutPictures(text) === words;
        if (words.trim()) known = same(variants[made.id]) ? made.id : variants.findIndex(same);
    }
    const at = known >= 0 ? known : variants.length >= made.count ? made.id : -1;
    if (at < 0 || at === (Number(message.swipe_id) || 0)) return { home: message };
    message.swipe_info = Array.isArray(message.swipe_info) ? message.swipe_info : [];
    const home = message.swipe_info[at] ||= { send_date: message.send_date, extra: {} };
    return { home, swipe: at };
}
