// A thing whose name or description the player has rewritten. Only the rules are here, no windows.
import { normalizePiece } from './wardrobe-closet.js';
import { isPaint } from './wardrobe-paint.js';
import { staleBack } from './wardrobe-sides.js';

const FIELDS = ['label', 'text', 'slot', 'brief', 'back'];
const squeeze = value => String(value ?? '').replace(/\s+/g, ' ').trim();

/**
 * `values`: what stands in the fields, only those that were touched. Returns the new thing, or null when nothing has changed.
 * `named`: the description was left alone under a new name and is the name now. `turned`: the words about the back were of the former thing.
 */
export function reworded(item, values, { table = false } = {}) {
    const next = { ...item };
    for (const key of FIELDS) if (values[key] !== undefined) next[key] = key === 'slot' ? values.slot : squeeze(values[key]);
    if (!next.label && !next.text) return null;
    if (table && !next.text) next.text = item.text; // on the table the name is only for the player
    if (!next.label) next.label = values.text !== undefined && next.text !== item.text ? next.text : item.label;
    // A renamed garment must not keep the old English phrase: the picture would show the old one.
    const named = !table && next.label !== item.label && (!next.text || next.text === item.text) && item.text !== item.label;
    if (named || !next.text) next.text = next.label;
    const other = next.text !== item.text;
    // Another lipstick now: the short words of the old one would paint the lips in its colour.
    if (other && values.brief === undefined) delete next.brief;
    const turned = other && values.back === undefined && (named ? typeof item.back === 'string' : staleBack(item.text, next.text, item.back));
    if (turned) delete next.back;
    if (values.back !== undefined && !next.back) delete next.back; // an empty field: nobody has described it
    const piece = normalizePiece(next);
    if (!piece || JSON.stringify(piece) === JSON.stringify(normalizePiece(item))) return null;
    return { piece, named, turned };
}
export const sameThing = (one, other) => FIELDS.every(key => one[key] === other[key]);
/** Puts the words into the thing that lies in the wardrobe: the object stays the same, and what is not about words stays with it. */
export function rewrite(item, piece) {
    for (const key of FIELDS) if (piece[key] === undefined) delete item[key]; else item[key] = piece[key];
    return item;
}
