// A note to one thing inside one look: "blue eyeshadow" lies in the common bag, "in the shape of an arrow" belongs to this look only.
// The artist gets both as one phrase, the bag and the other looks keep the plain thing. Pure text rules: no DOM, no network.
import { isOwnSlot, paintHead, paintKind } from './wardrobe-paint.js';

const russian = text => /\p{Script=Cyrillic}/u.test(text);
/** Words the rules of the make-up take for the beginning of a detail: the name of the thing ends before them. */
const PLACE = /^(?:in|on|at|with|over|under|across|along|around|from|above|below|past|beyond|up|down|onto|into|between|near|towards?)\b/i;
/** What joins the name by itself, without "with". */
const JOINS = /^(?:to|without)\b/i;
/** A single word about the look of it stands before the name: "matte blue eyeshadow", not "with matte". */
const PLAIN = /^(?:(?:very|slightly|more|less|much|a bit|a little) )?(?:matte|satin|sheer|glossy|shiny|metallic|thin|thick|bold|soft|subtle|light|dark|bright|pale|deep|warm|cool|cold|wide|narrow|long|short|wet|dry|heavy|faint|sharp|clean|messy|neat|natural|intense|opaque|translucent|(?:light|dark|bright|pal|deep|warm|cool|thinn|thick|bold|soft|sharp|wid|narrow|long|short|heavi|glossi|shini|sheer)er)$/i;
const PRESSED = /^(?:[a-z]+ly )?[a-z-]+(?:ed|ing|wn|pt|nt)\b/i;

/** "Shaped like an arrow" after the name would hide the name from the rules that look for it. */
export const plainShape = text => String(text ?? '').replace(/\b(?:shaped|drawn|formed|painted) (?:like|as|into) (?=an? |the |[a-z]+s\b)/gi, 'in the shape of ');

/** "glossy blue eyeshadow with soft edges" + "in the shape of an arrow" → "glossy blue eyeshadow in the shape of an arrow with soft edges". */
export function withNote(text, how, slot = 'makeup') {
    const words = String(text ?? '').trim(), note = String(how ?? '').trim();
    if (!words || !note) return words;
    // Russian words end where they end: the whole phrase is translated as one.
    if (russian(words)) return words + ' ' + note;
    const head = paintHead(words), rest = words.slice(head.length);
    if (russian(note)) return head + ' ' + note + rest;
    const said = plainShape(note).replace(/^(?:like|as) (?=an? |the |[a-z]+s\b)/i, 'in the shape of ').replace(/^(?:like|as) (?=\w)/i, 'in the style of ')
        .replace(/^(?:no|not any) (?=\w)/i, 'without ').replace(/^not (?=(?:in|on|at|over|under|along|around|above|below|near) )/i, 'with nothing ').replace(/^(only|just|exactly|mostly) (in|on|at|over|under|along|around|above|below|near) /i, '$2 $1 ');
    if (/^(?:[\w-]+ )?[\w-]*shaped$/i.test(said)) return said + ' ' + words;
    if (PLAIN.test(said)) return said + ' ' + words;
    const added = PLACE.test(said) || JOINS.test(said) ? said : PRESSED.test(said) ? (isOwnSlot(slot) ? '' : 'with the colour ') + said : 'with ' + said;
    const whole = head + ' ' + added + (/^with /i.test(added) ? rest.replace(/^ with /i, ' and ') : rest);
    // Whatever was typed, the lipstick stays a lipstick for everything that reads the prompt later.
    return isOwnSlot(slot) || paintKind(whole) === paintKind(words) ? whole : words + (JOINS.test(said) ? ' ' : / with /i.test(words) ? ' and ' : ' with ') + said;
}

/** The thing as this look wears it. Without a note it is the very same object. */
export function worded(piece) {
    if (!piece?.how) return piece;
    const { how, ...rest } = piece, text = withNote(piece.text, how, piece.slot);
    // From afar the shape is still worth saying. An empty short description is the player's own "not seen from there".
    const brief = piece.brief === '' ? '' : withNote(typeof piece.brief === 'string' ? piece.brief : paintHead(piece.text), how, piece.slot);
    return { ...rest, text, brief, label: (piece.label + ' ' + how).trim() };
}
