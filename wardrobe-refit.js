// The standing wishes for the clothes that hang in the wardrobe already: written once, they reach all of them together.
// One text request instead of a new look at every photo. The model only says what to take off, reword or add; the rest is not touched.
import { CLOSET_SLOTS, cleanPieceText, normalizePiece } from './wardrobe-closet.js';
import { isPaint } from './wardrobe-paint.js';
import { realThing } from './nothing-on.js';
import { answerWasCut, generateTextCompletion } from './text-api.js';
import { jsonCandidates, tagPhrase, visionReady, visionSettings } from './wardrobe-vision.js';
import { staleBack } from './wardrobe-sides.js';

/** So many outfits go in one request: a longer list is read carelessly. */
export const REFIT_PORTION = 25;
const clothesOf = outfit => outfit.pieces.filter(piece => !isPaint(piece));
export const refittable = outfits => outfits.filter(outfit => clothesOf(outfit).length);
export const portions = outfits => Array.from({ length: Math.ceil(outfits.length / REFIT_PORTION) }, (_, at) => outfits.slice(at * REFIT_PORTION, (at + 1) * REFIT_PORTION));

export function refitMessages(outfits, wishes, tags = false) {
    const slots = Object.keys(CLOSET_SLOTS).filter(slot => !isPaint({ slot }));
    return [{ role: 'user', content: [
        'Below are ready descriptions of the outfits of one character. Bring every outfit in line with the wishes of the player and change nothing else.', '',
        wishes, '',
        'RULES',
        'remove: the numbers of the things the wishes forbid.',
        'change: the things the wishes want to be different. Keep every other detail of the description word for word.',
        'add: the things the wishes always want and the outfit lacks. If the outfit has such a thing already, add nothing. Add nothing the wishes do not ask for.',
        'A thing may have a second description, "from behind": the same thing seen from the back. If the wishes touch it as well, give its new words as "back". Leave "back" out when nothing changes there.',
        'Leave out of the answer every outfit that needs no change.', '',
        'ANSWER FORMAT',
        'Return one JSON object and nothing else. The example only shows the form:',
        '{"outfits":[{"n":1,"remove":[3],"change":[{"i":2,"en":"the whole new description in English","ru":"короткое название по-русски"}],"add":[{"slot":"acc","en":"the thing in English","ru":"то же по-русски"}]}]}',
        'n: the number of the outfit. i and remove: the numbers of its things. If no outfit needs a change, return {"outfits":[]}.',
        'slot: one of ' + slots.join(', ') + '. head = hats and hair accessories; acc = glasses, jewellery, bags and everything else.',
        'en: one phrase in English per thing. No commas, semicolons or brackets inside it: join details with "and". Do not use the words no, not, without, or.',
        ...(tags ? ['Where an exact Danbooru tag names a garment or its detail, use the words of that tag, with spaces and without underscores.'] : []), '',
        'THE OUTFITS',
        ...outfits.map((outfit, at) => (at + 1) + '. ' + JSON.stringify(outfit.name) + '\n' + clothesOf(outfit).map((piece, i) => '   ' + (i + 1) + ') [' + piece.slot + '] ' + piece.text + (piece.label && piece.label !== piece.text ? ' = ' + piece.label : '') + (piece.back ? '\n      from behind: ' + piece.back : '')).join('\n')),
    ].join('\n') }];
}

const english = text => realThing(cleanPieceText(tagPhrase(text)));
const many = value => Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
/** The list of outfits out of an answer, also when the model forgot the outer brackets. Null: there is no list in it. */
function outfitsOf(raw) {
    const parse = text => { try { return JSON.parse(text.replace(/,\s*([}\]])/g, '$1')); } catch { return null; } };
    const found = jsonCandidates(raw).map(parse).filter(Boolean), whole = found.find(data => Array.isArray(data.outfits));
    if (whole) return whole.outfits;
    const text = String(raw || '');
    // An answer cut in the middle has the name of the list and only a part of it: that is not an answer.
    if (/"outfits"/.test(text)) return null;
    const bare = parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1)), about = item => item && Number(item.n) > 0 && ['remove', 'change', 'add'].some(key => key in item);
    if (Array.isArray(bare) && bare.every(about)) return bare;
    const one = found.find(about);
    return one ? [one] : null;
}
/** Returns what is to change: [{ id, name, before, pieces, gone, changed, added, empty }]. `empty`: nothing would be left of the outfit, so it is not touched. */
export function parseRefit(raw, outfits) {
    const items = outfitsOf(raw), asked = new Map();
    // One outfit may come twice: what to take off here, what to add there.
    for (const item of items || []) {
        const outfit = outfits[Number(item?.n) - 1];
        if (!outfit) continue;
        const all = asked.get(outfit) || { remove: [], change: [], add: [] };
        for (const key of Object.keys(all)) all[key].push(...many(item[key]));
        asked.set(outfit, all);
    }
    if (items) return [...asked].flatMap(([outfit, item]) => {
        const clothes = clothesOf(outfit), at = number => clothes[Number(number) - 1];
        const gone = new Set(item.remove.map(at).filter(Boolean)), changed = new Map(), added = [];
        for (const one of item.change) {
            const piece = at(one?.i);
            if (!piece || gone.has(piece)) continue;
            const text = english(one.en) || piece.text, label = cleanPieceText(one.ru) || piece.label, { back: was, ...rest } = piece, words = was ? english(one.back) : '';
            const back = words || (typeof was === 'string' && !staleBack(piece.text, text, was) ? was : undefined), next = normalizePiece({ ...rest, text, label, ...(back === undefined ? {} : { back }) });
            if (next.text !== piece.text || next.label !== piece.label || next.back !== was) changed.set(piece, next);
        }
        const left = outfit.pieces.filter(piece => !gone.has(piece)).map(piece => changed.get(piece) || piece), known = new Set(left.map(piece => piece.text.toLowerCase()));
        for (const one of item.add) {
            const text = english(one?.en), slot = String(one?.slot || '').trim().toLowerCase();
            if (!text || known.has(text.toLowerCase())) continue;
            known.add(text.toLowerCase());
            added.push(normalizePiece({ slot: Object.hasOwn(CLOSET_SLOTS, slot) && !isPaint({ slot }) ? slot : 'acc', text, label: cleanPieceText(one.ru) || text }));
        }
        if (!gone.size && !changed.size && !added.length) return [];
        const pieces = [...left, ...added];
        return [{ id: outfit.id, name: outfit.name, before: JSON.stringify(outfit.pieces), pieces, empty: !clothesOf({ pieces }).length,
            gone: [...gone].map(piece => piece.label), changed: [...changed].map(([piece, next]) => [piece.label, next.label, next.text === piece.text && next.back !== piece.back ? 'сзади: ' + (next.back || 'опишется заново') : next.text]), added: added.map(piece => piece.label) }];
    });
    const answer = String(raw || '').replace(/\s+/g, ' ').trim();
    throw new Error('Модель ответила не списком изменений' + (answer ? ': «' + answer + '»' : '') + '. Образы не тронуты, попробуй ещё раз.');
}

/** `step(done, all)`: a portion is over. Returns { plan, read, all, problem }: what was answered before a failure is paid for and is not thrown away. */
export async function planRefit({ outfits, wishes, tags = false, textApi, context, signal, step = () => {}, generate = generateTextCompletion }) {
    const settings = visionSettings(null, textApi);
    if (!visionReady(settings)) throw new Error('Нужна текстовая модель. Подключи её в настройках SP Imagen.');
    // The clothes may change while the model is thinking: the plan is made for what it was shown.
    const parts = portions(structuredClone(refittable(outfits))), plan = [];
    let read = 0;
    for (const [at, part] of parts.entries()) {
        step(at, parts.length);
        if (signal?.aborted && !plan.length) throw new Error('Остановлено.');
        if (signal?.aborted) return { plan, read, all: parts.flat().length, problem: 'Остановлено.' };
        const since = Date.now();
        try {
            let answer;
            try { answer = await generate(settings, refitMessages(part, wishes, tags), signal, context); }
            catch (error) { throw new Error('Модель не ответила: ' + String(error?.cause?.message || error?.message || error), { cause: error }); }
            if (signal?.aborted) throw new Error('Остановлено');
            try { plan.push(...parseRefit(answer, part)); }
            catch (error) { throw answerWasCut(since) ? new Error('Ответ модели оборвался на лимите токенов. Увеличь: SP Imagen → Режиссёр → «Токенов на ответ».', { cause: error }) : error; }
            read += part.length;
        } catch (error) {
            const problem = signal?.aborted ? 'Остановлено.' : error.message;
            if (!plan.length) throw signal?.aborted ? new Error(problem) : error;
            return { plan, read, all: parts.flat().length, problem };
        }
    }
    return { plan, read, all: read, problem: '' };
}

/** Puts the plan on. What was changed by hand meanwhile stays the player's. Returns { done, kept, undo }: how many are in line now, the names of those left alone and the plan of the way back. */
export function applyRefit(closet, plan, busy = () => false) {
    let done = 0; const kept = [], undo = [];
    for (const item of plan) {
        const outfit = closet.outfits.find(one => one.id === item.id);
        if (!outfit || item.empty) continue;
        if (busy(outfit.id) || JSON.stringify(outfit.pieces) !== item.before) { kept.push(outfit.name); continue; }
        undo.push({ id: outfit.id, before: '', pieces: structuredClone(outfit.pieces) });
        outfit.pieces = structuredClone(item.pieces); done++;
        undo.at(-1).before = JSON.stringify(outfit.pieces);
    }
    return { done, kept, undo };
}
