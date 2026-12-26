// Reference pictures for image models that can look at a photo: clothes from the wardrobe and portraits.
// Pure rules only: no DOM, no network, no SillyTavern globals.
import { characterNameKeys, normalizeCharacterName } from './character-identity.js';
import { awayForAll, facesAway, facesUs, hasClothes, isPaint, aboutSelf } from './wardrobe-paint.js';

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) ? value : [];
export const REFERENCES_SLOT = '{{references}}';

// What the connection can take -----------------------------------------------

function holdsSlot(value) {
    if (value === REFERENCES_SLOT) return true;
    return value && typeof value === 'object' ? Object.values(value).some(holdsSlot) : false;
}
/** Nano Banana of the first generation keeps three pictures apart, the newer ones and GPT Image many more. */
function pictureLimit(id) {
    if (/kontext/.test(id)) return 1;
    if (/gemini-2\.5-flash|nano-banana(?![-\s]?(?:\d|pro))/.test(id)) return 3;
    return 10;
}
const LOOKS_AT_PHOTOS = /gpt-image|chatgpt-image|nano-banana|gemini|kontext|seedream|qwen-image|flux[.-]?2/;

/**
 * How this connection takes reference pictures. The shape of the request template tells it,
 * so an existing connection needs no extra setting.
 * kind: '' — it cannot; 'gemini' | 'chat' | 'edits' | 'images' | 'slot' — the way to attach them.
 * known: the model is one of those that are certain to look at pictures.
 */
export function referenceRoute({ endpoint = '', bodyTemplate = '', model = '' } = {}) {
    const none = { kind: '', limit: 0, known: false, model };
    let body, url;
    try { body = JSON.parse(bodyTemplate); url = new URL(endpoint); } catch { return none; }
    if (!plain(body)) return none;
    const written = typeof body.model === 'string' && !body.model.includes('{{') ? body.model : model;
    let place = url.pathname;
    try { place = decodeURIComponent(place); } catch { /* a stray "%": the raw address is good enough */ }
    const id = (written + ' ' + place).toLowerCase();
    const route = kind => ({ kind, limit: pictureLimit(id), known: LOOKS_AT_PHOTOS.test(id), model: written });
    if (holdsSlot(body)) return route('slot');
    if (Array.isArray(body.contents)) return route('gemini');
    if (Array.isArray(body.messages)) return route('chat');
    const path = url.pathname.replace(/\/+$/, '');
    if (/dall-e/.test(id)) return none;
    if (/(?:^|\.)openrouter\.ai$/i.test(url.hostname) && /\/images(?:\/generations)?$/.test(path)) return route('images');
    if (/\/images\/(?:generations|edits)$/.test(path)) return route('edits');
    return none;
}

// Which pictures to send -----------------------------------------------------

/** Names of the people who are really drawn: the second field of every character section. */
export function picturedNames(prompt) {
    const visual = String(prompt || '').split(/\r?\n[ \t]*\r?\nText:\s*/u)[0];
    return [...visual.matchAll(/\|\s*(?:boy|girl|cat|dog|other)\s*,\s*([^,;|\r\n]+)/giu)].map(match => match[1].trim());
}
/**
 * Which view of every person the director has chosen, read before the markers give way to the words of the library.
 * A card without marked traits leaves no trace of it in the prompt.
 */
export function chosenViews(prompt) {
    return String(prompt || '').split(/\|(?=\s*(?:boy|girl|cat|dog|other)\s*,)/iu).slice(1).flatMap(section => {
        const preset = section.match(/\[\[NESS_VIS:[a-z][a-z0-9_]*:([a-z_]+)\]\]/i)?.[1].toLowerCase(), name = (section.split(/[,;]/u)[1] || '').trim();
        return preset && name ? [{ name, preset }] : [];
    });
}
/**
 * What is known about the view of this person in a finished picture. `marker`: its traits stand in the prompt, so it is certain.
 * `hint`: only the choice of the director. The prompt may have been rewritten since then, its own words are stronger.
 */
export function viewOfPerson(areas, names) {
    const of = rows => list(rows).find(row => plain(row) && samePerson(names, [row.name]))?.preset || '';
    return { marker: of(areas?.people), hint: of(areas?.views) };
}
/**
 * Whether the finished prompt shows this person from behind: words for that side stand among the clothes, or the picture says so itself.
 * `pieces`: what is worn, with the words for both sides. `single`: one picture, not a page with panels. `marker`: the view of the library, it knows the side for certain. `hint`: see viewOfPerson.
 */
export function shownFromBehind(prompt, names, pieces = [], single = true, { marker = '', hint = '' } = {}) {
    const visual = String(prompt || '').split(/\r?\n[ \t]*\r?\nText:\s*/u)[0], [camera, ...people] = visual.split(/\|(?=\s*(?:boy|girl|cat|dog|other)\s*,)/iu);
    const mine = people.find(section => samePerson(names, [section.split(/[,;]/u)[1] || '']));
    if (mine === undefined) return false;
    // A plain belt is told in the same words from both sides: they prove nothing.
    const text = fold(mine), fronts = pieces.map(piece => fold(piece.text));
    if (pieces.some(({ back }) => back && !fronts.some(front => front.includes(fold(back))) && text.includes(fold(back)))) return true;
    if (/_(?:back|front)$|^face$/.test(marker)) return marker.endsWith('_back');
    const does = aboutSelf(mine), alone = people.length === 1, chosen = hint.endsWith('_back');
    if (!single) return chosen;
    return facesAway(does) || !facesUs(does) && (facesAway(alone ? camera : awayForAll(camera)) || chosen && !(alone && facesUs(camera)));
}
export function samePerson(names, other) {
    const wanted = new Set(list(other).flatMap(characterNameKeys));
    return list(names).flatMap(characterNameKeys).some(key => wanted.has(key));
}
const fold = value => ' ' + normalizeCharacterName(value) + ' ';

/**
 * Outfits that really reached the wardrobe text of this picture. The user may have rewritten
 * a record in the review: then the photo would contradict the text and is not sent.
 * `records`: [name, text] pairs. Garments missing from the text count as taken off.
 */
export function closetLooks({ dressed, records }) {
    const looks = [];
    for (const { person, outfit, pieces } of list(dressed)) {
        if (!outfit.id) continue; // clothes from the story hang on no hanger
        const names = [person.name, ...list(person.aliases)];
        const record = [...records].find(([name]) => samePerson(names, [name]));
        if (!record) continue;
        const text = fold(record[1]), worn = pieces.filter(piece => [piece.text, piece.back].some(words => words && text.includes(fold(words)))); // seen from behind it has other words
        if (!hasClothes(worn)) continue; // the clothes are off: a photo of them would put them on again
        const kept = new Set(worn.map(piece => piece.id));
        const notes = Object.fromEntries(worn.filter(piece => piece.note && text.includes(fold(piece.note))).map(piece => [piece.id, piece.note]));
        looks.push({ name: person.name, names, outfit: outfit.id, off: outfit.pieces.filter(piece => !kept.has(piece.id)).map(piece => piece.id), ...(Object.keys(notes).length ? { notes } : {}) });
    }
    return looks;
}

/** The garment itself, "dress" in "long green dress with lace": whether these words still name it. */
const names = (text, piece) => {
    const noun = String(piece?.text || '').toLowerCase().split(/\s+(?:with|in|of|and|over|under)\s+|[,;(]/u)[0].match(/[\p{L}\p{N}]+(?=[^\p{L}\p{N}]*$)/u)?.[0];
    return Boolean(noun) && (String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).includes(noun);
};

/** Clothes changed in the finished prompt: the photo of the former ones would contradict the text. */
export function swapLooks(looks, areas, outfitOf = () => null) {
    const people = list(areas?.people).filter(plain), swapped = people.filter(person => person.look !== undefined);
    const all = [...list(looks).filter(look => !swapped.some(person => samePerson([look?.name, ...list(look?.names)], [person.name]))), ...swapped.map(person => person.look).filter(plain)];
    return all.map(look => {
        // The words were changed by hand: a garment that is not there any more is not worn on the photo either.
        const same = people.filter(person => samePerson([look?.name, ...list(look?.names)], [person.name])), [person] = same, outfit = same.length === 1 && person.was ? outfitOf(look.outfit) : null;
        if (!outfit) return look;
        const off = new Set(list(look.off)), notes = plain(look.notes) ? look.notes : {}, pieces = outfit.pieces.filter(piece => !off.has(piece.id)).map(piece => notes[piece.id] ? { ...piece, note: notes[piece.id] } : piece);
        const read = text => closetLooks({ dressed: [{ person: { name: look.name, aliases: look.names }, outfit, pieces }], records: [[person.name, text]] })[0];
        if (read(person.was)) return read(person.wear);
        // The words were not the ones of the wardrobe: cut by the framing, or named so by the director. Then the garments themselves are compared.
        const named = pieces.filter(piece => names(person.was, piece)), gone = named.filter(piece => !names(person.wear, piece));
        if (!gone.length) return look;
        return gone.length === named.length ? null : { ...look, off: [...off, ...gone.map(piece => piece.id)] };
    }).filter(Boolean);
}

/**
 * The list of pictures to load, clothes first: with a small limit they matter more than a portrait.
 * `looks` come from the picture settings, so a repeat uses the clothes the picture was made with.
 */
export function planReferences({ looks, outfits, people, pictured, options, limit, place = null }) {
    const plan = [];
    if (options.sendPhotos) for (const look of list(looks)) {
        const outfit = list(outfits).find(item => item.id === look?.outfit);
        const name = list(pictured).find(item => samePerson([look?.name, ...list(look?.names)], [item]));
        // Seen from behind: the photo of that side, or the usual one with a word about it.
        const behind = look?.behind === true, source = behind && outfit?.photoBack || outfit?.photo, say = piece => behind && piece.back || piece.text;
        if (!source || !name || plan.some(item => item.name === name)) continue;
        const off = new Set(list(look.off)), notes = plain(look.notes) ? look.notes : {};
        // The photo is a sample of the clothes, the face on it is somebody else's. Make-up goes in words.
        const clothes = outfit.pieces.filter(piece => !isPaint(piece)), worn = clothes.filter(piece => !off.has(piece.id) && !(behind && piece.back === ''));
        if (clothes.length && !worn.length) continue; // nothing on the photo is drawn: it would only put the clothes back on
        plan.push({
            kind: 'clothes', name, source, partial: outfit.partial, ...(behind ? { side: source === outfit.photoBack ? 'back' : 'front' } : {}),
            worn: worn.map(say),
            changed: worn.filter(piece => notes[piece.id]).map(piece => say(piece) + ': ' + notes[piece.id]),
            off: clothes.filter(piece => off.has(piece.id)).map(say),
        });
    }
    // A photo ticked on the library card goes even when portraits in general are off.
    for (const name of new Set(list(pictured))) {
        const found = list(people).filter(person => person.portrait && (options.sendPortraits || person.shown) && samePerson([person.name, ...list(person.aliases)], [name]));
        const mine = list(looks).filter(look => look && samePerson([look.name, ...list(look.names)], [name])), behind = mine.some(look => look.behind === true), near = !behind && mine.some(look => look.near === true);
        if (found.length === 1) plan.push({ kind: 'portrait', name, source: found[0].portrait, ...(behind ? { side: 'back' } : {}), ...(near ? { near: true } : {}) });
    }
    // The room comes last: with a small limit the people matter more.
    if (place?.source) plan.push({ kind: 'place', name: place.name, source: place.source });
    return plan.slice(0, Math.max(0, limit || 0));
}

const oneLine = value => String(value || '').replace(/\s+/g, ' ').trim();

/** Without a caption for every picture the models mix up whose clothes and whose face they see. */
export function referenceInstruction(plan) {
    if (!plan.length) return '';
    const lines = plan.map((item, index) => {
        const start = 'Reference image ' + (index + 1) + ': ', name = oneLine(item.name);
        if (item.kind === 'place') return start + 'the place of the scene' + (name ? ', ' + name : '') + '. Keep its layout, furniture, light sources, materials and colours recognisable, seen from the angle the description asks for. Time of day and weather come from the description. Ignore the people in this image. If the description is set in another place, ignore this image completely.';
        if (item.kind === 'portrait' && item.side) return start + 'portrait of ' + name + ', who is seen from behind in the new picture: the face stays hidden. Keep the hair and build recognisable. Ignore the clothes, pose and background of this image.';
        if (item.kind === 'portrait' && item.near) return start + 'portrait of ' + name + '. Keep the face and the colour of the hair recognisable. The new picture shows only the face from very near: ignore the framing, the body, the clothes, the pose and the background of this image.';
        if (item.kind === 'portrait') return start + 'portrait of ' + name + '. Keep the face, hair and build recognisable. Ignore the clothes, pose and background of this image.';
        return start + 'clothes that ' + name + ' wears' + (item.worn?.length ? ' (' + oneLine(item.worn.join('; ')) + ')' : '')
            + (item.side === 'back' ? ', photographed from behind, the way ' + name + ' is seen in the new picture' : '')
            + (item.side === 'front' ? '. This image shows the front, but in the new picture ' + name + ' is seen from behind: take the colours, fabric and cut from it and draw the back side as it is described. Ignore' : '. Reproduce the exact cut, colours, fabric, pattern and details. Ignore')
            + ' the person, face, pose and background of this image.'
            + (item.off?.length ? ' Not worn now, do not draw: ' + oneLine(item.off.join('; ')) + '.' : '')
            + (item.changed?.length ? ' Changed since the photo, draw it so: ' + oneLine(item.changed.join('; ')) + '.' : '')
            + (item.partial ? ' The other clothes come from the description.' : '');
    });
    return ['Draw one new picture of the scene described below, using the attached reference images.', ...lines,
        'If the description says that a garment is taken off, opened or covered, follow the description. Take the art style from the description, not from the reference images. Do not copy the reference images themselves into the picture.',
        'Scene:'].join('\n');
}

// Attaching --------------------------------------------------------------------

const splitData = source => { const match = String(source).match(/^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/); if (!match) throw new Error('Не удалось подготовить фото-образец.'); return { mime: match[1], data: match[2] }; };

/** Replaces the {{references}} value, or removes the field when there is nothing to send. */
export function fillSlot(value, images) {
    if (Array.isArray(value)) return value.flatMap(item => item === REFERENCES_SLOT ? images : [fillSlot(item, images)]);
    if (!plain(value)) return value;
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== REFERENCES_SLOT || images.length)
        .map(([key, item]) => [key, item === REFERENCES_SLOT ? [...images] : fillSlot(item, images)]));
}

/** Returns { url, body }: body is a JSON value or FormData. The given body is not changed. */
export function attachReferences({ kind, url, body, images }) {
    const next = structuredClone(body);
    if (kind === 'images') {
        next.input_references = [...list(next.input_references), ...images.map(image => ({ type: 'image_url', image_url: { url: image } }))];
    } else if (kind === 'gemini') {
        const turn = next.contents.findLast(item => plain(item) && item.role !== 'model');
        if (!turn) throw new Error('В шаблоне запроса нет сообщения, к которому можно приложить фото.');
        turn.parts = [...images.map(image => { const { mime, data } = splitData(image); return { inlineData: { mimeType: mime, data } }; }), ...list(turn.parts)];
    } else if (kind === 'chat') {
        const turn = next.messages.findLast(item => item?.role === 'user');
        if (!turn) throw new Error('В шаблоне запроса нет сообщения, к которому можно приложить фото.');
        turn.content = [...(Array.isArray(turn.content) ? turn.content : [{ type: 'text', text: String(turn.content ?? '') }]),
            ...images.map(image => ({ type: 'image_url', image_url: { url: image } }))];
    } else if (kind === 'edits') {
        // Pictures are accepted by the neighbouring address of the same server, as a form instead of JSON.
        const form = new FormData(), gpt = /gpt-image|chatgpt-image/i.test(String(next.model));
        for (const [key, value] of Object.entries(next)) {
            if (value === null || typeof value === 'object' || (gpt && key === 'response_format')) continue;
            form.append(key, String(value));
        }
        images.forEach((image, index) => {
            const { mime, data } = splitData(image), bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
            form.append(gpt || images.length > 1 ? 'image[]' : 'image', new Blob([bytes], { type: mime }), 'reference-' + (index + 1) + (mime === 'image/png' ? '.png' : '.jpg'));
        });
        const address = new URL(url);
        address.pathname = address.pathname.replace(/\/images\/generations\/*$/, '/images/edits');
        return { url: address.href, body: form };
    }
    return { url, body: next };
}
