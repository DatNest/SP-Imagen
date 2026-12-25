// "Столик", a tab of the wardrobe: looks of make-up, hairstyles and manicures that live apart from the clothes.
// A look is put on at once in this chat, over any clothes, or pinned to outfits and goes on together with them.
// The rules are in wardrobe-paint.js and wardrobe-closet.js; jobs, files and controls come from wardrobe-window.js through `kit`.
import { FACE_KEY, NAILS_NEGATIVE, NEW_HAIR, NEW_LOOK, NEW_NAILS, NEW_OWN, WORN_KEY, closetId, englishPieces, faceOf, fromBehind, lookPictures, normalizeLook, normalizeShelf, outfitFiles, outfitPicture, outfitsFor, ownsOutfit, needsEnglish, onlyFace, setFace, setWorn, slotName, storedChoice, tryOnPrompt } from './wardrobe-closet.js';
import { AS_OUTFIT, PAINT_SLOTS, WASHED, aboutNails, addThings, cleanPaint, cosmeticOf, hasFar, hasSlot, isOwnSlot, isPaint, nailWords, newcomers, paintHead, paintKind, paintOutfit, paintSources, shadeOf, spoken } from './wardrobe-paint.js';
import { hairInCard } from './wardrobe-hair.js';
import { keepBacks, staleBack, withBack, withLiveBacks } from './wardrobe-sides.js';
import { lookFromPhoto, lookFromWords, shelfWords } from './vanity-model.js';

// Drawings ---------------------------------------------------------------------
// Only constants and shades of our own table get into this markup. "out": the part that slides out when the thing is taken.

const THINGS = {
    own: '<g class="is-out"><path class="is-shade" d="M30 6l5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/><path class="is-light" d="M30 15v9"/></g><path class="is-metal" d="M11 46h38v6H11z"/><path class="is-case" d="M14 51h32v17a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z"/>',
    lips: '<g class="is-out"><path class="is-shade" d="M23 36V18l14-8v26z"/><path class="is-light" d="M26 20v14"/></g><path class="is-metal" d="M21 34h18v11H21z"/><path class="is-case" d="M18 44h24v25a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2z"/>',
    gloss: '<g class="is-out"><path class="is-case" d="M24 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v19H24z"/><path class="is-line" d="M30 26v14"/></g><path class="is-shade" d="M20 28h20v37a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6z"/><path class="is-light" d="M25 34v28"/>',
    liner: '<path class="is-stroke" d="M7 66q12-12 16-3 5 5 15-7"/><g class="is-out" transform="rotate(28 34 34)"><path class="is-case" d="M29 24h10v34a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z"/><path class="is-metal" d="M29 24h10l-2.500-8h-5z"/><path class="is-shade" d="m31.500 16 2.500-9 2.500 9z"/></g>',
    shadow: '<g class="is-out"><path class="is-case" d="M9 8h42a3 3 0 0 1 3 3v20H6V11a3 3 0 0 1 3-3z"/><path class="is-glass" d="M12 13h36v14H12z"/></g><path class="is-case" d="M6 33h48v33a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"/><path class="is-shade" d="M12 39h17v25H12z"/><path class="is-shade is-half" d="M32 39h16v11H32z"/><path class="is-shade is-pale" d="M32 53h16v11H32z"/>',
    lashes: '<g class="is-out"><path class="is-case" d="M25 5h10v18H25z"/><path class="is-line" d="M30 23v26"/><path class="is-bristle" d="M25 31h10M24.500 35h11M24.500 39h11M25 43h10M26 47h8"/></g><path class="is-case" d="M22 50h16v18a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z"/><path class="is-shade" d="M22 55h16v5H22z"/>',
    brows: '<path class="is-stroke" d="M8 62q14-13 36-6"/><g class="is-out" transform="rotate(-32 30 30)"><path class="is-case" d="M25.500 20h9v30h-9z"/><path class="is-shade" d="m25.500 20 4.500-10 4.500 10z"/><path class="is-bristle" d="M26 53h8M26 56h8M26 59h8"/><path class="is-line" d="M30 50v11"/></g>',
    cheeks: '<g class="is-out"><circle class="is-case" cx="30" cy="25" r="20"/><circle class="is-glass" cx="30" cy="25" r="15"/></g><circle class="is-case" cx="30" cy="50" r="21"/><circle class="is-shade" cx="30" cy="50" r="15.500"/><path class="is-light" d="M21 46q4-7 11-7"/>',
    gems: '<g class="is-shade is-out"><path d="m30 8 8 9-8 12-8-12z"/></g><path class="is-shade" d="m15 33 6 7-6 9-6-9zM45 33l6 7-6 9-6-9zM30 48l6 7-6 10-6-10z"/><path class="is-light" d="M26 17h8M12 40h6M42 40h6M27 55h6"/>',
    nails: '<g class="is-out"><path class="is-case" d="M24 6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v23H24z"/><path class="is-line" d="M30 29v17"/><path class="is-shade" d="M27.500 44h5l-1 9h-3z"/></g><path class="is-metal" d="M23 31h14v6H23z"/><path class="is-shade" d="M23 37h14c6 3 9 8 9 14v13a7 7 0 0 1-7 7H21a7 7 0 0 1-7-7V51c0-6 3-11 9-14z"/><path class="is-light" d="M20 50v13"/>',
    paint: '<path class="is-shade" d="M8 50q9-10 20-4t24-3v17q-12 9-23 3T8 66z"/><g class="is-out" transform="rotate(24 34 26)"><path class="is-case" d="M31 6h6v22h-6z"/><path class="is-metal" d="M30 28h8v5h-8z"/><path class="is-shade" d="M30 33h8q1 8-4 13-5-5-4-13z"/></g>',
};
THINGS.toes = THINGS.nails;
// A hairstyle hangs on a stand of a hairdresser, seen from behind. Nobody's face is drawn here either.
const NECK = '<path class="is-metal" d="M27 44h6v23h-6z"/><path class="is-case" d="M17 66h26q6 0 7 7H10q1-7 7-7z"/>', CAP = '<path class="is-shade is-half" d="M30 15c13 0 19 9 19 20 0 9-4 16-10 19H21c-6-3-10-10-10-19 0-11 6-20 19-20z"/>', COMBED = '<path class="is-light" d="M17 44q1-14 10-22M43 44q-1-14-10-22"/>';
Object.assign(THINGS, {
    bun: NECK + CAP + COMBED + '<g class="is-out"><circle class="is-shade" cx="30" cy="13" r="10.500"/><path class="is-light" d="M24 14q5-8 12-3M25 18q7 1 9-5"/></g>',
    tail: NECK + CAP + COMBED + '<g class="is-out"><path class="is-shade" d="M25 25c-7 12-8 27-3 44q8 5 16 0c5-17 4-32-3-44z"/><path class="is-light" d="M27 34q-4 15-1 30M33 34q4 15 1 30"/><path class="is-metal" d="M24 20h12v6H24z"/></g>',
    braid: NECK + CAP + COMBED + '<g class="is-out"><path class="is-shade" d="M30 21q11 3 10 11-2 6-10 7-8-1-10-7-1-8 10-11zM30 37q9 2 9 9-2 6-9 7-7-1-9-7 0-7 9-9zM30 51q7 2 7 7-2 5-7 6-5-1-7-6 0-5 7-7z"/><path class="is-light" d="m24 29 6 5 6-5M25 44l5 4 5-4"/><path class="is-metal" d="M26 62h8v4h-8z"/><path class="is-shade" d="m27 66-2 8h10l-2-8z"/></g>',
    loose: NECK + '<g class="is-out"><path class="is-shade" d="M30 12c14 0 20 10 20 22 0 13 4 20 3 32q-11 7-23 7T7 66c-1-12 3-19 3-32 0-12 6-22 20-22z"/><path class="is-light" d="M30 18v48M20 24q-4 20-4 40M40 24q4 20 4 40"/></g>',
    crop: NECK + '<g class="is-out"><path class="is-shade" d="M30 14c14 0 20 9 20 21 0 7-1 13-3 17q-17 6-34 0c-2-4-3-10-3-17 0-12 6-21 20-21z"/><path class="is-light" d="M30 20v31M20 25q-3 12-2 24M40 25q3 12 2 24"/></g>',
    bangs: NECK + '<path class="is-glass" d="M30 17c11 0 16 8 16 18 0 12-7 20-16 20s-16-8-16-20c0-10 5-18 16-18z"/><path class="is-shade" d="M30 10c14 0 21 10 21 24 0 9-1 15-4 20-2-4-1-12-3-20H16c-2 8-1 16-3 20-3-5-4-11-4-20 0-14 7-24 21-24z"/><g class="is-out"><path class="is-shade" d="M15 38c0-13 5-20 15-20s15 7 15 20q-15-7-30 0z"/><path class="is-light" d="M22 33q0-8 5-12M38 33q0-8-5-12M30 32V21"/></g>',
});

const svg = (box, className, inside) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', box); node.setAttribute('class', className); node.setAttribute('aria-hidden', 'true');
    node.innerHTML = inside;
    return node;
};
export function thingFigure(piece) {
    const node = svg('0 0 60 76', 'spv-thing', THINGS[cosmeticOf(piece)]);
    node.style.setProperty('--shade', shadeOf(piece));
    return node;
}
/** A look without a picture: its own cosmetics laid out together. Nobody's face is drawn here. */
export function thingsFigure(pieces) {
    const node = document.createElement('span'), all = pieces.filter(isPaint).slice(0, 6);
    node.className = 'spv-kit'; node.setAttribute('aria-hidden', 'true');
    node.style.setProperty('--cols', all.length < 3 ? Math.max(1, all.length) : all.length < 5 ? 2 : 3);
    node.append(...all.map(thingFigure));
    return node;
}

/** One press adds these words to the wish, the next one takes them back. */
const WISHES = { makeup: ['без родинок', 'без пирсинга', 'без страз', 'без бровей', 'только губы', 'только глаза'], hair: ['без украшений', 'без чёлки', 'только чёлка', 'длину оставить свою'], nails: ['только цвет', 'без рисунка', 'без страз', 'длину покороче'] };
/** What differs between the shelves of the table, in words. */
const PARTS = {
    makeup: { icon: 'lipstick', off_icon: 'drop', acc: 'мейк', other: 'Взять из другого мейка', fresh: NEW_LOOK, none: 'Столик пока пустой', pin: 'и мейк включится сам. Поправишь помаду здесь, она поменяется во всех.', washed: ': смыто.', drawn: 'с этим мейком', tab: 'Мейки', inside: 'Косметичка', photo: 'Мейк с фото', about: 'Фото, арт или схема макияжа. Модель разберёт их на отдельные средства', words: 'Какой мейк придумать', idea: 'Например: готичный, тёмные губы, серебро на веках', wish: 'Например: без родинки под глазом, помаду сделай темнее',
        things: ['средство', 'средства', 'средств'], on: 'Накрасить сейчас', off: 'Смыть', worn: 'Нанесён', own: 'Чей это мейк', common: 'Общий, для всех', drop: 'Точно удалить мейк?', shelf: 'Мейки на столике', ready: 'Мейк готов!', look: 'Смотрю на макияж…', invent: 'Придумываю мейк…', undo: 'Вернуть прежнюю косметику', undone: 'Прежняя косметика вернулась.',
        label: 'Например: вишнёвая матовая помада', text: 'Оттенок, блеск, форма, где именно', busy: 'makeup',
        empty: 'Добавь референс: фото, арт или схему макияжа. Можно и просто описать словами. Модель разложит мейк по ящику: помада, тени, стрелки, румяна. Потом его можно нанести сейчас или закрепить за образами.', samples: [['makeup', 'berry lipstick'], ['makeup', 'gold eyeshadow'], ['makeup', 'peach blush'], ['makeup', 'black mascara']] },
    hair: { icon: 'comb', off_icon: 'cross', acc: 'причёску', what: 'причёска', other: 'Взять из другой причёски', fresh: NEW_HAIR, none: 'Причёсок пока нет', pin: 'и причёска включится сама.', washed: ': причёска снова как в карточке.', drawn: 'с этой причёской', whole: true, tab: 'Причёски', inside: 'Из чего причёска', photo: 'Причёска с фото', about: 'Фото или арт. Модель опишет, как уложены волосы, а их цвет останется своим', words: 'Какую причёску придумать', idea: 'Например: высокий пучок, выпали пряди, чёрная лента', wish: 'Например: только косу, без цветов в волосах',
        things: ['часть', 'части', 'частей'], on: 'Причесать сейчас', off: 'Вернуть как в карточке', worn: 'Уложена', own: 'Чья это причёска', common: 'Общая, для всех', drop: 'Точно удалить причёску?', shelf: 'Причёски на столике', ready: 'Причёска готова!', look: 'Смотрю на причёску…', invent: 'Придумываю причёску…', undo: 'Вернуть прежнюю причёску', undone: 'Прежняя причёска вернулась.',
        label: 'Например: лёгкая чёлка-шторка', text: 'Кудри или прямые, что на плечах, что за спиной, длина', busy: 'hair',
        empty: 'Добавь фото или арт с причёской либо опиши её словами. Она заменит укладку из карточки героя, а цвет волос останется его собственным. Саму карточку это не меняет.', samples: [['hair', 'high bun'], ['hair', 'low ponytail'], ['hair', 'side braid'], ['hair', 'curtain bangs']] },
    nails: { icon: 'polish', off_icon: 'drop', acc: 'маникюр', what: 'маникюр', other: 'Взять из другого маникюра', fresh: NEW_NAILS, none: 'Маникюра пока нет', pin: 'и маникюр включится сам. Поправишь лак здесь, он поменяется во всех.', washed: ': лак снят.', drawn: 'с этим маникюром', whole: true, tab: 'Маникюр', inside: 'Из чего маникюр', photo: 'Маникюр с фото', about: 'Фото, арт или образцы. Модель опишет длину, форму, цвет и рисунок', words: 'Какой маникюр придумать', idea: 'Например: длинный миндаль, тёмная вишня, тонкие золотые линии', wish: 'Например: только цвет, без рисунка, длину покороче',
        things: ['часть', 'части', 'частей'], on: 'Накрасить ногти', off: 'Снять лак', worn: 'Нанесён', own: 'Чей это маникюр', common: 'Общий, для всех', drop: 'Точно удалить маникюр?', shelf: 'Маникюр на столике', ready: 'Маникюр готов!', look: 'Смотрю на ногти…', invent: 'Придумываю маникюр…', undo: 'Вернуть прежний маникюр', undone: 'Прежний маникюр вернулся.',
        label: 'Например: вишнёвый лак', text: 'Длина, форма, цвет, рисунок', busy: 'nails',
        empty: 'Добавь фото рук, арт или образцы лака либо опиши маникюр словами. Он живёт отдельно от мейка: сегодня красные ногти с одним макияжем, завтра с другим. Можно накрасить сейчас или закрепить за образами.', samples: [['nails', 'cherry nails'], ['nails', 'gold nails'], ['nails', 'black nails'], ['nails', 'pearl nails']] },
};
/** The words of a category the player has made. Its name stands wherever the usual shelves have their own words. */
const ownPart = ({ name }) => ({
    icon: 'gem', off_icon: 'cross', acc: 'карточку', other: 'Взять из другой карточки', fresh: NEW_OWN, none: 'Здесь пока пусто', pin: 'и это включится само. Поправишь здесь, поменяется во всех.', washed: ': снято.', drawn: 'с этим', tab: name, inside: 'Что внутри',
    about: 'Фото или арт. Модель возьмёт с него только «' + name + '»', words: 'Что придумать', idea: 'Опиши, что хочешь увидеть', wish: 'Например: только на левой руке',
    things: ['вещь', 'вещи', 'вещей'], on: 'Надеть сейчас', off: 'Убрать', worn: 'Надето', own: 'Чья это карточка', common: 'Общая, для всех', drop: 'Точно удалить?', shelf: 'Карточки: ' + name, ready: 'Карточка готова!', look: 'Смотрю на фото…', invent: 'Придумываю…', undo: 'Вернуть прежний список', undone: 'Прежний список вернулся.',
    label: 'Как это назвать', text: 'Цвет, форма, размер, где именно', busy: 'own',
    empty: 'Добавь фото или арт либо опиши словами. Это подойдёт к любой одежде: можно надеть сейчас или закрепить за образами.', samples: [],
});
const wishParts = text => String(text || '').split(/[,;\n]/).map(part => part.trim()).filter(Boolean);
export function toggleWish(text, phrase) {
    const parts = wishParts(text), same = part => part.toLowerCase() === phrase;
    if (parts.some(same)) return parts.filter(part => !same(part)).join(', ');
    const own = String(text || '').trim().replace(/[,;]+$/, '');
    return own ? own + ', ' + phrase : phrase;
}

export function createVanity(kit) {
    const { el, control, icon, askTwice, plural, picture, zoomable, busyNote, workLine, closet, jobs, job, say } = kit;
    let view = null, part = 'makeup', chosen = '', shown = '', turned = false, open = true, item = '', asking = '', wish = '', needle = '';
    const category = { name: '', about: '' }; // the form of an own category
    const draft = { label: '', text: '' }; // a thing described by hand and not put in yet
    let shownWho = ''; // the person and the chat the table was open for
    let undo = null; // { id, pieces }: the list a new answer has replaced. With { gone, at, prev }: one thing was taken out
    const queue = new Set(); // photos that wait for their turn
    /** Things found on another photo or in another look: { found, picked, from }, until the player decides. They outlive the window. */
    const arrived = new Map();

    const looks = () => closet().looks;
    const get = id => looks().find(look => look.id === id);
    const vars = () => kit.context()?.chatMetadata?.variables;
    const chatOpen = () => { const st = kit.context(); return Boolean(st?.chatMetadata && st.chatId); };
    const choiceOf = who => faceOf(vars()?.[FACE_KEY], who)?.choice || null;
    const shelfOf = id => closet().shelves.find(shelf => shelf.id === id) || null, slotLabel = slot => slotName(closet(), slot);
    const wordsOf = kind => PARTS[kind] || ownPart(shelfOf(kind) || { name: slotLabel(kind) });
    const partOf = look => look?.kind && (Object.hasOwn(PARTS, look.kind) || isOwnSlot(look.kind)) ? look.kind : 'makeup', wordsFor = look => wordsOf(partOf(look));
    /** What the model needs to know about a shelf: `way` is 'photo' or 'words'. */
    const asks = (kind, way) => ({ part: kind, shelf: shelfOf(kind), prompt: kit.prompt((isOwnSlot(kind) ? 'shelf' : kind) + '_' + way) });
    const mine = (who, kind = '') => looks().filter(look => (!look.owner || who && ownsOutfit(who, look)) && (!kind || partOf(look) === kind)).sort((a, b) => b.createdAt - a.createdAt);
    const slotsOf = look => isOwnSlot(partOf(look)) ? hasSlot(look, partOf(look)) ? [partOf(look)] : [] : Object.keys(PAINT_SLOTS).filter(slot => hasSlot(look, slot));
    /** The reference: its own photo, or the photo of the outfit the make-up was taken from. */
    const referenceOf = look => lookPictures(look, null, closet().outfits).photo;
    /** What stands for the look, as on a hanger: the reference, until the player puts the portrait there. */
    const pictureOf = (look, who) => lookPictures(look, who, closet().outfits).hung;
    const pinnedTo = look => closet().outfits.filter(outfit => Object.values(outfit.paint || {}).includes(look.id));
    const redraw = () => view?.render();
    const what = look => { const slots = slotsOf(look); return !slots.length ? 'пока пусто' : isOwnSlot(partOf(look)) ? plural(look.pieces.length, ...wordsFor(look).things) : partOf(look) !== 'makeup' ? wordsFor(look).what : slots.length > 1 ? 'макияж и ногти' : slots[0] === 'nails' ? 'ногти' : 'макияж'; };
    const russian = look => [...new Set(look.pieces.flatMap(spoken).filter(needsEnglish))];

    // What is on the face ------------------------------------------------------

    /** `ids`: { makeup, hair, nails }, any of them. The person keeps the clothes, whatever they are. `clean`: whose marks made by hand go as well. */
    async function put(who, ids, clean = []) {
        const st = kit.context();
        if (!st?.chatMetadata || !st.chatId) { say('Открой чат: столик работает отдельно в каждом чате.', true); return false; }
        const now = st.chatMetadata.variables ??= {}, chat = st.chatId;
        now[FACE_KEY] = setFace(now[FACE_KEY], who, ids, kit.here());
        // A lipstick once unticked in the wardrobe is put on anew.
        const entry = storedChoice(now[WORN_KEY], who), fresh = new Set([...clean, ...Object.values(ids).flatMap(id => get(id)?.pieces.map(piece => piece.id) || [])]);
        if (entry && (Object.keys(entry.marks || {}).some(id => fresh.has(id)) || (entry.off || []).some(id => fresh.has(id))))
            now[WORN_KEY] = setWorn(now[WORN_KEY], who, { ...entry, off: (entry.off || []).filter(id => !fresh.has(id)), marks: Object.fromEntries(Object.entries(entry.marks || {}).filter(([id]) => !fresh.has(id))) });
        kit.refresh(); kit.onWornChange();
        try { await st.saveMetadata?.(); }
        catch (error) { if (kit.context().chatId === chat) say('Чат не сохранился: ' + String(error?.message || error), true); }
        return true;
    }
    /** What is on: { wear, outfit, sources }. `outfit` is the stored one, without the table. */
    function faceNow(who) {
        const wear = kit.wearing(who), outfit = wear && kit.find(wear.outfit.id) || null;
        return { wear, outfit, sources: paintSources(outfit, choiceOf(who), looks()) };
    }
    /** One kind of things on a person: what was chosen, what is there after the story, and whether the story or a tap has touched it. */
    function slotNow(who, slot, { outfit } = faceNow(who), actual = kit.faceWorn(who)) {
        const chosenPieces = paintOutfit(outfit || { pieces: [] }, choiceOf(who), looks()).pieces.filter(piece => piece.slot === slot), now = actual.filter(piece => piece.slot === slot);
        const same = now.length === chosenPieces.length && now.every(piece => chosenPieces.some(other => other.id === piece.id));
        return { now, chosenPieces, moved: !same, touched: !same || now.some(piece => piece.note) };
    }
    /** What the story and the taps have done to it is over: from this place of the chat it is as it was chosen. */
    async function restore(who, slot) {
        const { sources } = faceNow(who), { now, chosenPieces } = slotNow(who, slot), { from, look } = sources[slot];
        if (await put(who, { [slot]: from === 'now' ? look.id : from === 'washed' ? WASHED : AS_OUTFIT }, [...now, ...chosenPieces].map(piece => piece.id))) say(who.name + ': ' + (isOwnSlot(slot) ? '«' + slotLabel(slot) + '»' : slotLabel(slot).toLowerCase()) + ' как было.');
    }
    /** Older make-up with nails is on as long as the face is painted with it: the nails may be from another card. */
    const isOn = (who, look, sources = faceNow(who).sources) => { const all = slotsOf(look), slots = all.includes(partOf(look)) ? [partOf(look)] : all; return slots.length > 0 && slots.every(slot => sources[slot]?.from === 'now' && sources[slot].look === look); };

    // Looks --------------------------------------------------------------------

    function create(who, extra = {}, show = true) {
        const look = normalizeLook({ id: closetId('m'), kind: part, owner: who?.key || '', ownerName: who?.name || '', name: '', createdAt: Date.now(), ...extra });
        looks().push(look); if (show) choose(look.id);
        return look;
    }
    function toShelf(id) { if (part === id) return; part = id; chosen = ''; item = ''; asking = ''; shown = ''; }
    function choose(id) { chosen = id; item = ''; shown = ''; open = true; if (get(id)) part = partOf(get(id)); turned = ['back', 'photo-back'].includes(get(id)?.cover); }
    const unnamed = look => [NEW_LOOK, NEW_HAIR, NEW_NAILS, NEW_OWN].includes(look.name);
    /** Only nails are left in it: it is a manicure now. The make-up is back: it is make-up again. Returns what to tell the player. */
    function rehome(look) {
        if (partOf(look) === 'hair' || isOwnSlot(partOf(look)) || !look.pieces.length) return '';
        const nails = look.pieces.every(piece => piece.slot === 'nails'), nameless = unnamed(look);
        if (nails === (partOf(look) === 'nails')) return '';
        if (nails) look.kind = 'nails'; else delete look.kind;
        if (nameless) look.name = wordsFor(look).fresh;
        if (chosen === look.id) part = partOf(look);
        return ' Карточка теперь на полке «' + wordsFor(look).tab + '».';
    }
    /** A bun, a braid and the length are seen from behind, a fringe alone is not. */
    const sided = look => partOf(look) === 'hair' && (Boolean(look.photoBack) || withBack(look.pieces).length > 0);
    /** `other`: it was invented anew, so the back of the former one says nothing about it. */
    const settle = (id, seen, first, other = false) => {
        const look = get(id);
        if (!look) return null;
        if (look.pieces.length) undo = { id, pieces: look.pieces };
        const same = kit.keepIds(look.pieces, seen.pieces);
        look.pieces = keepBacks(look.pieces, same, other || look.newPhoto); delete look.newPhoto; item = ''; // what was taken off or smudged in a chat stays so
        if (first && unnamed(look) && seen.name) look.name = seen.name;
        const moved = rehome(look);
        kit.save(); told(look, moved);
    };
    const told = (look, moved) => { const text = '«' + look.name + '»: ' + (wordsFor(look).whole ? 'описание готово' : plural(look.pieces.length, ...wordsFor(look).things)) + '.' + moved; say(text); if (!kit.windowOpen()) kit.toast({ title: wordsFor(look).ready, lines: [text], key: 'wardrobe' }); };
    const nailsToo = look => hasSlot(look, 'nails') || !look?.pieces.length && 'alone';
    const describe = id => job(id, wordsFor(get(id)).look, async signal => {
        const photo = referenceOf(get(id)), hint = get(id)?.ask || '', first = !get(id)?.pieces.length;
        const seen = await lookFromPhoto({ imageDataUrl: await kit.photoData(photo), hint, nails: nailsToo(get(id)), ...asks(partOf(get(id)), 'photo'), vision: closet().vision, textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        if (get(id) && referenceOf(get(id)) !== photo) throw new Error('Фото сменилось, пока модель смотрела. Разбери его ещё раз.');
        settle(id, seen, first);
    }, { kind: 'see-' + wordsFor(get(id)).busy, photo: referenceOf(get(id)) });
    const invent = id => job(id, wordsFor(get(id)).invent, async signal => {
        const asked = get(id)?.wish, first = !get(id)?.pieces.length;
        const seen = await lookFromWords({ wish: asked, nails: nailsToo(get(id)), ...asks(partOf(get(id)), 'words'), textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        settle(id, seen, first, true);
    }, { kind: 'sketch-' + wordsFor(get(id)).busy });
    /** Another photo for a look that is ready: the list of what was found waits for the player's choice. The photo itself is not kept. */
    const moreFromPhoto = (id, file) => job(id, wordsFor(get(id)).look, async signal => {
        const kind = partOf(get(id)), seen = await lookFromPhoto({ imageDataUrl: await kit.shrinkPhoto(file, 896), hint: wishOf(kind), nails: hasSlot(get(id), 'nails'), ...asks(kind, 'photo'), vision: closet().vision, textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        if (get(id)) offer(id, seen.pieces, 'С другого фото', true);
    }, { kind: 'see-' + wordsFor(get(id)).busy });
    /** `all`: everything is ticked from the start. */
    function offer(id, pieces, from, all) {
        const found = newcomers(get(id).pieces, normalizeLook({ id: 'new', kind: partOf(get(id)), pieces: pieces.map(({ id: old, ...piece }) => piece) }).pieces).map(row => row.piece);
        item = '';
        if (!found.length) { arrived.delete(id); say(from + ': всё это в ящике уже есть.'); if (!kit.windowOpen()) kit.toast({ title: '«' + get(id).name + '»', lines: ['На новом фото то же самое, добавить нечего.'], key: 'wardrobe' }); return; }
        arrived.set(id, { found, picked: new Set(all ? found.map(piece => piece.id) : []), from });
        open = true; say(from + ': отметь, что положить в ящик.');
        if (!kit.windowOpen()) kit.toast({ title: '«' + get(id).name + '»: можно добавить', lines: [found.map(piece => piece.label).join(', ')], key: 'wardrobe' });
    }
    const WISH = { makeup: 'lookWish', hair: 'hairWish', nails: 'nailWish' }, wishOf = kind => (isOwnSlot(kind) ? shelfOf(kind)?.wish : closet()[WISH[kind]]) || '', setWish = (kind, text) => { if (!isOwnSlot(kind)) closet()[WISH[kind]] = text; else if (shelfOf(kind)) shelfOf(kind).wish = text; };
    async function fromPhotos(who, files) {
        const kind = part;
        let first = true; // the photo that is being read is in the mirror, the others wait on the shelf
        for (const file of files) {
            let look;
            try {
                const photo = await kit.storeImage(await kit.shrinkPhoto(file));
                look = create(who, { kind, photo, ask: wishOf(kind) }, first); first = false; kit.save();
            } catch (error) { say(String(error?.message || error), true); continue; }
            if (!closet().options.autoDescribe) continue;
            // One after another, with the pause from the settings of the wardrobe: some services refuse several requests at once.
            const { id } = look; queue.add(id); redraw();
            void kit.turns.take(() => queue.delete(id) && get(id) && !get(id).pieces.length ? describe(id) : false, { alive: () => Boolean(get(id)) && queue.has(id) }).catch(error => console.warn('[SP Imagen] make-up queue:', error)).finally(() => { if (queue.delete(id)) redraw(); });
        }
        redraw();
    }
    function fromWords(who, text) {
        const look = create(who, { wish: text }); kit.save();
        void invent(look.id);
    }
    const nameOf = (source, kind) => kind === 'nails' ? source.name + ', маникюр' : source.name;
    const copies = (source, kind) => source.pieces.filter(piece => piece.slot === kind).map(({ id, ...piece }) => piece);
    /** Whether this is already on its shelf. Older make-up holds the nails of the outfit too. */
    const isTaken = (source, kind) => looks().some(look => look.from === source.id && (partOf(look) === kind || hasSlot(look, kind)));
    const ready = (source, kinds = ['makeup', 'nails']) => kinds.filter(kind => hasSlot(source, kind) && !isTaken(source, kind));
    /** Make-up and nails read from the photo of an outfit get their own places here. The outfit keeps wearing them, now from the table. */
    function take(outfit, kinds) {
        const owner = outfit.owner ? { key: outfit.owner, name: outfit.ownerName } : null;
        const made = ready(outfit, kinds).map(kind => { const look = create(owner, { kind, name: nameOf(outfit, kind), from: outfit.id, pieces: copies(outfit, kind) }); pin(outfit, look, true); return look; });
        if (!made.length) return null;
        kit.save(); say(made.map(look => '«' + look.name + '»').join(' и ') + ' на столике. Подойдёт к любой одежде.');
        return made[0];
    }
    /** The nails of an older make-up get a card of their own. The make-up itself stays as it was. */
    function takeNails(look) {
        const made = create(look.owner ? { key: look.owner, name: look.ownerName } : null, { kind: 'nails', name: nameOf(look, 'nails'), from: look.id, pieces: copies(look, 'nails') });
        kit.save(); say('«' + made.name + '» на полке. Мейк остался прежним.');
        return made;
    }
    const takeable = (who, kind) => (who ? outfitsFor(closet(), who) : closet().outfits).filter(outfit => ready(outfit, [kind]).length);
    /** Two looks may stand on one photo: the file goes only with the last of them. */
    const dropFile = path => looks().some(look => outfitFiles(look).includes(path)) ? Promise.resolve() : kit.dropImage(path);
    /** The photo of an outfit is about to be deleted: the make-up and the nails read from it keep it as their own. true: do not delete the file. */
    function adopt(outfitId, photo) {
        const heirs = photo ? looks().filter(one => one.from === outfitId && !one.photo) : [];
        if (!heirs.length) return false;
        for (const look of heirs) look.photo = photo;
        kit.save();
        return true;
    }
    function pin(outfit, look, on) {
        const pins = { ...(outfit.paint || {}) };
        for (const [slot, id] of Object.entries(pins)) if (id === look.id) delete pins[slot];
        if (on) for (const slot of slotsOf(look)) pins[slot] = look.id;
        if (Object.keys(pins).length) outfit.paint = pins; else delete outfit.paint;
    }
    async function remove(id) {
        const look = get(id);
        if (!look) return;
        jobs.get(id)?.controller.abort(); queue.delete(id); arrived.delete(id);
        for (const outfit of pinnedTo(look)) pin(outfit, look, false);
        closet().looks = looks().filter(other => other.id !== id);
        if (chosen === id) chosen = '';
        if (undo?.id === id) undo = null;
        kit.save();
        const left = (await Promise.allSettled(outfitFiles(look).map(dropFile))).some(result => result.status === 'rejected');
        say(left ? 'Со столика убрано, но файл картинки остался на диске.' : '«' + look.name + '» убран со столика.');
    }
    /** `id`: the category that is changed, or nothing for a new one. Returns the id of the shelf to show. */
    function saveShelf(id, name, about) {
        const words = { name: name.replace(/\s+/g, ' ').trim(), about: about.trim() }, live = shelfOf(id);
        if (live) { Object.assign(live, words); kit.save(); say('Категория «' + live.name + '» сохранена.'); return id; }
        const same = [...Object.keys(PARTS), ...closet().shelves.map(shelf => shelf.id)].find(kind => wordsOf(kind).tab.toLocaleLowerCase() === words.name.toLocaleLowerCase());
        if (same) { say('Категория «' + wordsOf(same).tab + '» уже есть, вот она.'); return same; }
        const made = normalizeShelf({ id: closetId('own_'), ...words }); closet().shelves.push(made); kit.save();
        say('Категория «' + made.name + '» готова. Добавь в неё первую карточку.');
        return made.id;
    }
    async function removeShelf(id) {
        const shelf = shelfOf(id); if (!shelf) return;
        // The cards and the category go at once, the files of the pictures after them.
        const files = looks().filter(one => one.kind === id).map(look => remove(look.id));
        closet().shelves = closet().shelves.filter(other => other.id !== id);
        if (part === id) toShelf('makeup');
        kit.save(); await Promise.all(files); say('Категория «' + shelf.name + '» удалена.');
    }
    const portrait = (who, id, behind = false) => job(id, 'Готовлю промпт', async signal => {
        const library = await kit.readLibrary(), entry = library.personas?.[who.key] || library.characters?.[who.key];
        if (!entry) throw new Error('Для портрета нужна внешность: добавь ' + who.name + ' в библиотеку.');
        if (!get(id)?.pieces.length) throw new Error('В ящике пусто: рисовать пока нечего.');
        if (russian(get(id)).length) await kit.translate(russian(get(id)), signal);
        const look = get(id);
        if (!look) return;
        const hands = partOf(look) === 'nails', near = onlyFace(look.pieces), onStep = kit.drawingSteps(id, behind ? 'Рисую вид со спины' : hands ? 'Рисую маникюр' : 'Рисую портрет');
        const source = await kit.drawImage(tryOnPrompt({ entry, outfit: { partial: false }, pieces: look.pieces, behind, near }), signal,
            // The photo of the person is not sent with the hands: the face on it would come back.
            behind ? { behind: true, name: who.name, names: [who.name, ...who.aliases], outfit: '', off: [] } : hands ? { name: 'hands', names: ['hands'], outfit: '', off: [], negative: NAILS_NEGATIVE } : { name: who.name, names: [who.name, ...who.aliases], outfit: '', off: [], ...(near ? { near } : {}) }, onStep,
            // A tall picture of a face alone is filled up with the neck.
            near ? '1:1' : undefined);
        onStep('save');
        const path = await kit.keepDrawn(source), live = get(id), key = behind ? fromBehind(who.key) : who.key;
        if (!live) { await kit.dropImage(path); return; }
        const old = live.tryOns[key];
        live.tryOns[key] = path; if (chosen === id) { shown = behind ? 'back' : 'portrait'; turned = behind; }
        kit.save();
        if (old) await kit.dropImage(old).catch(() => {});
        say(behind ? 'Вид со спины готов.' : hands ? 'Маникюр нарисован.' : 'Портрет готов.');
    }, { kind: wordsFor(get(id)).busy, count: 'шаг 1 из 4' });

    // The window ---------------------------------------------------------------

    /**
     * The tab of the wardrobe. `people` are drawn by the window, everything else is ours.
     * { host, work, person, entryOf, openLibrary, redrawPeople, reload } — the window, the chosen person and the card of that person.
     */
    function mount({ host, work, person: who, entryOf, people: roster, redrawPeople, reload: load }) {
        host.classList.add('spi-vanity');
        const room = el('div', 'spv-room', '', host), side = el('section', 'spv-side', '', room), table = el('section', 'spv-table', '', room);
        let litNow; // the bulbs come on once, not at every redraw
        item = ''; asking = ''; needle = '';
        const byKey = key => key ? host.querySelector('[data-key="' + CSS.escape(key) + '"]') : null;

        /** The picture of a look, or its cosmetics while there is no picture. */
        const face = (parent, look, src, alt = look.name) => { parent.classList.toggle('is-outfit', Boolean(src) && src !== look.photo && src !== look.photoBack && !Object.values(look.tryOns).includes(src)); if (src) picture(parent, src, alt); else parent.append(look.pieces.length ? thingsFigure(look.pieces) : icon(wordsFor(look).icon)); };
        /** After a word was changed: the shades everywhere, without drawing the window again under the finger. */
        function recolour(look) {
            for (const node of host.querySelectorAll('[data-sketch="' + CSS.escape(look.id) + '"]')) node.querySelector('.spv-kit')?.replaceWith(thingsFigure(look.pieces));
            for (const piece of look.pieces) { const node = byKey('thing-' + piece.id); if (!node) continue; node.querySelector('.spv-thing')?.replaceWith(thingFigure(piece)); node.querySelector('.spv-thing-name').textContent = piece.label; }
        }

        function drawMirror(person, look) {
            side.replaceChildren();
            if (person) drawNow(person);
            const lit = Boolean(person && look && isOn(person, look)), fresh = lit && litNow === false;
            litNow = lit;
            // Above the mirror: it turns everything below.
            const back = Boolean(look) && turned && sided(look);
            if (look && sided(look)) kit.sideSwitch(side, back, value => { turned = value; shown = ''; item = ''; open = true; render(); }, 'look-side');
            const frame = el('div', 'spv-mirror' + (lit ? ' is-lit' : '') + (fresh ? ' is-new' : ''), '', side);
            for (let n = 0; n < 10; n++) { const bulb = el('span', 'spv-bulb', '', frame); bulb.style.setProperty('--n', n); bulb.setAttribute('aria-hidden', 'true'); }
            const glass = el('div', 'spv-glass', '', frame);
            const hands = Boolean(look) && partOf(look) === 'nails';
            const all = lookPictures(look, person, closet().outfits), drawn = back ? all.back : all.portrait;
            const views = (back ? [['photo-back', 'Референс', all.photoBack], ['back', 'Рисунок', drawn]] : [['photo', 'Референс', all.photo], ['portrait', hands ? 'Рисунок' : 'Портрет', drawn], ['tryon', 'Примерка', all.tryon]]).filter(([, , src]) => src);
            const now = views.find(([id]) => id === shown) || views.find(([, , src]) => src === all.hung) || (back ? views.at(-1) : views[0]);
            if (look) glass.dataset.sketch = look.id;
            glass.classList.toggle('is-whole', Boolean(look) && ['hair', 'nails'].includes(partOf(look)));
            if (now) {
                face(glass, look, now[2], look.name + ': ' + now[1].toLowerCase());
                zoomable(glass, look.name, () => views.map(([, label, src]) => ({ src, label: look.name + ' · ' + label.toLowerCase() })), now[2], { key: 'zoom-look' });
            } else if (back) { glass.classList.add('is-back'); glass.append(icon('comb')); el('span', '', 'Сзади картинки ещё нет', glass); }
            else if (look) face(glass, look, ''); else glass.append(icon(wordsOf(part).icon));
            if (look) busyNote(glass, look.id);
            if (views.length > 1) {
                const swap = el('div', 'spw-swap spv-swap', '', side); swap.setAttribute('role', 'group'); swap.setAttribute('aria-label', 'Что в зеркале');
                for (const [id, label] of views) control(swap, label, () => { shown = id; render(); }, { key: 'mirror-' + id }).setAttribute('aria-pressed', String(id === now[0]));
            }
            if (!look || !person) return;
            const words = wordsFor(look);
            const acts = el('div', 'spv-acts', '', side);
            if (look.pieces.length) {
                if (lit) control(acts, words.off, () => { const { sources } = faceNow(person); void wash(person, slotsOf(look).filter(slot => sources[slot].look === look)); }, { glyph: words.off_icon, className: 'is-main', key: 'put' });
                else control(acts, words.on, async () => { if (await put(person, Object.fromEntries(slotsOf(look).map(slot => [slot, look.id])))) say(person.name + ': теперь «' + look.name + '», с любой одеждой.'); }, { glyph: words.icon, className: 'is-main', key: 'put', title: 'В этом чате, поверх любой одежды' });
                if (!person.inLibrary) control(acts, 'Добавить в библиотеку', () => void kit.openLibrary().then(load), { key: 'to-library', title: 'Для портрета нужна внешность персонажа' });
                else {
                    const paint = control(acts, back ? drawn ? 'Со спины заново' : 'Нарисовать со спины' : drawn ? 'Нарисовать заново' : hands ? 'Нарисовать маникюр' : 'Нарисовать портрет', () => {}, { glyph: 'brush', key: back ? 'portrait-back' : 'portrait', title: back ? 'Коса, пучок и длина лучше видны сзади. Портрет останется. Тратит одну генерацию' : hands ? 'Только руки, крупно, без лица. Тратит одну генерацию' : 'Как ' + person.name + ' выглядит с ' + words.drawn.slice(2) + '. Тратит одну генерацию' });
                    askTwice(paint, 'Нарисовать 1 картинку?', () => void portrait(person, look.id, back)); paint.disabled = jobs.has(look.id);
                }
            }
            // The picture in the mirror goes to the shelf; the one that lies there already gives its place to the other.
            const [next] = !now ? [] : now[2] !== all.hung ? now : back ? all.photo ? ['photo'] : [] : views.find(([id]) => (now[0] === 'photo') !== (id === 'photo')) || [];
            if (next) control(acts, { photo: 'Вернуть референс на полку', portrait: hands ? 'Рисунок на полку' : 'Портрет на полку', back: 'Вид со спины на полку', 'photo-back': 'Фото сзади на полку', tryon: 'Примерку на полку' }[next], () => {
                const live = get(look.id); if (!live) return;
                if (next === 'photo') delete live.cover; else live.cover = next;
                shown = ''; kit.save(); say(next === 'photo' ? 'На полке снова референс.' : 'На полке теперь ' + ({ portrait: hands ? 'рисунок.' : 'портрет.', back: 'вид со спины.', 'photo-back': 'фото сзади.' }[next] || 'примерка.') + (all.photo ? ' Референс остался.' : ''));
            }, { glyph: 'picture', key: 'look-cover', title: 'Какую картинку показывать на карточке' });
        }
        /** What the card says about the hair and what will be drawn instead. Before the press, not after it. */
        function drawSwap(person, look) {
            if (!person || !look.pieces.length) return;
            const entry = entryOf(person), box = el('div', 'spv-swapped', '', table);
            if (!entry) { el('p', 'spw-hint', 'Карточки героя в библиотеке нет, поэтому причёска просто добавится к описанию.', box); return; }
            const { before, after } = hairInCard(entry, englishPieces(look.pieces, closet().words)), row = (label, text) => { const line = el('div', 'spv-swap-line', '', box); el('small', '', label, line); el('span', '', text, line); };
            if (!before) { el('p', 'spw-hint', 'В карточке о волосах ничего нет, причёска просто добавится.', box); return; }
            row('В карточке', before);
            row('Станет', [after, look.pieces.map(piece => piece.label).join(', ')].filter(Boolean).join(', '));
            el('small', '', 'Сама карточка не меняется.', box);
        }
        /** What is on right now: the make-up, the hairstyle, the nails, each with what the story has done to it. */
        function drawNow(person) {
            const state = faceNow(person), { outfit, sources } = state, actual = kit.faceWorn(person), box = el('details', 'spw-fold spv-now', '', side), head = el('summary', '', '', box);
            // Folded until the player opens it. The press is remembered, for all people and chats.
            box.open = closet().foldFace === false; head.dataset.key = 'now-fold';
            head.addEventListener('click', () => { closet().foldFace = box.open; kit.saveQuietly(); });
            const about = el('span', '', '', head), brief = [], told = [];
            el('strong', '', 'Сейчас: ' + person.name, about);
            for (const [slot, label] of [...Object.entries(PAINT_SLOTS), ...closet().shelves.map(shelf => [shelf.id, shelf.name])]) {
                const mine = isOwnSlot(slot);
                if (mine && !sources[slot]?.from && !actual.some(piece => piece.slot === slot)) continue; // an own category is told about only when something of it is on
                const { from, look } = sources[slot], hair = slot === 'hair', { now, moved, touched } = slotNow(person, slot, state, actual), row = el('div', 'spv-line', '', box);
                el('small', '', label, row);
                const copy = el('span', '', '', row);
                const name = look ? look.name : from === 'own' ? hair ? 'Из образа' : 'Как на фото образа' : from === 'washed' ? hair ? 'Как в карточке' : mine ? 'Снято' : 'Смыто' : hair ? 'как в карточке' : 'как в чате';
                el('strong', from || moved ? '' : 'is-none', !moved ? name : now.length ? now.map(piece => piece.label).join(', ') : hair ? 'По сюжету как в карточке' : mine ? 'Снято по сюжету' : 'Смыто по сюжету', copy);
                if (moved ? now.length : from) brief.push(moved ? now.map(piece => piece.label).join(', ') : name);
                if (moved && !now.length) told.push(hair ? 'причёска как в карточке' : mine ? label + ': снято' : slot === 'nails' ? 'лак смыт' : 'макияж смыт');
                told.push(...now.filter(piece => piece.note).map(piece => hair && !/волос|прич|hair/i.test(piece.note) ? 'волосы: ' + piece.note : slot === 'nails' && !/ногт|лак|nail/i.test(piece.note) ? 'ногти: ' + piece.note : piece.note));
                if (moved || from === 'outfit' || from === 'own') el('small', '', moved ? 'было: ' + name : 'вместе с образом «' + outfit.name + '»', copy);
                for (const piece of now) if (piece.note) el('span', 'spw-note', piece.label + ': ' + piece.note, copy);
                if (touched) control(row, 'Вернуть как было', () => void restore(person, slot), { className: 'spv-restore', key: 'restore-' + slot, title: 'Отметки сюжета до этого места больше не считаются' });
                else if (from === 'washed') control(row, 'Вернуть', () => void put(person, { [slot]: AS_OUTFIT }), { className: 'is-quiet', key: 'back-' + slot });
                else if (from) control(row, (hair || mine ? 'Убрать: ' : 'Смыть: ') + label.toLowerCase(), () => void wash(person, [slot]), { glyph: 'cross', iconOnly: true, className: 'is-quiet', key: 'wash-' + slot, title: hair ? 'Вернуть как в карточке' : mine ? 'Убрать' : 'Смыть' });
            }
            // The folded line says the main thing: what is on and what the story has done to it.
            el('small', '', [...new Set(brief)].join(' · ') || 'ничего со столика', about).lang = 'ru';
            if (told.length) el('span', 'spw-note', 'По сюжету: ' + [...new Set(told)].join('; '), about).lang = 'ru';
        }
        /** One layer at a time: under the look put on now there may be the one of the outfit. */
        async function wash(person, slots) {
            if (!slots.length) { render(); return; } // the story has taken it off meanwhile
            const { outfit, sources } = faceNow(person), ids = Object.fromEntries(slots.map(slot => [slot, sources[slot]?.from === 'now' ? AS_OUTFIT : WASHED]));
            if (!await put(person, ids)) return;
            const after = faceNow(person).sources, under = slots.some(slot => ['outfit', 'own'].includes(after[slot]?.from));
            say(under ? 'Теперь как у образа «' + outfit.name + '».' : person.name + (slots.length > 1 ? ': смыто.' : wordsOf(slots[0]).washed));
        }

        /** The words of the wish and the usual ones to press. `set` keeps the text at every letter. */
        function wishField(parent, title, key, value, set) {
            const text = fieldOf(parent, title, el('textarea'), key, value); text.rows = 2; text.placeholder = wordsOf(part).wish;
            const chips = el('div', 'spw-chips', '', parent); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Частые пожелания');
            const mark = () => { const parts = wishParts(text.value).map(part => part.toLowerCase()); for (const chip of chips.children) chip.setAttribute('aria-pressed', String(parts.includes(chip.dataset.phrase))); };
            const usual = WISHES[part] || []; chips.hidden = !usual.length;
            for (const phrase of usual) control(chips, phrase, () => { text.value = toggleWish(text.value, phrase); set(text.value); kit.saveQuietly(); mark(); }, { key: key + '-' + usual.indexOf(phrase) }).dataset.phrase = phrase;
            text.addEventListener('input', () => { set(text.value); mark(); }); text.addEventListener('change', () => kit.saveQuietly()); mark();
        }

        /** The shelves of the table, the player's own ones after the usual three. */
        function drawParts(person) {
            const pick = el('div', 'spw-source-pick spv-parts', '', table); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Что на столике');
            for (const id of [...Object.keys(PARTS), ...closet().shelves.map(shelf => shelf.id)]) {
                const node = control(pick, wordsOf(id).tab, () => { if (part === id) return; toShelf(id); render(); }, { key: 'part-' + id }), count = mine(person, id).length;
                node.setAttribute('aria-pressed', String(part === id)); if (count) el('small', '', String(count), node);
            }
            const form = name => { asking = asking === name ? '' : name; if (asking) { const shelf = name === 'shelf' && shelfOf(part); category.name = shelf ? shelf.name : ''; category.about = shelf ? shelf.about : ''; } render(); if (asking) byKey('shelf-name')?.focus({ preventScroll: true }); };
            control(pick, 'Добавить свою категорию', () => form('shelf-new'), { glyph: 'plus', iconOnly: true, className: 'spv-more-parts', key: 'shelf-add', title: 'Своя категория: татуировки, очки, крылья, что угодно' }).setAttribute('aria-expanded', String(asking === 'shelf-new'));
            const shelf = shelfOf(part);
            if (shelf && asking !== 'shelf' && asking !== 'shelf-new') {
                const line = el('div', 'spv-about', '', table);
                el('span', 'spw-hint', shelf.about ? 'Для модели: «' + shelf.about + '»' : 'Модель знает только название: «' + shelf.name + '». Можно объяснить подробнее.', line);
                control(line, 'Изменить категорию', () => form('shelf'), { glyph: 'pencil', className: 'is-quiet', key: 'shelf-edit' });
            }
            if (asking === 'shelf-new' || shelf && asking === 'shelf') drawCategory(asking === 'shelf' ? shelf : null);
            else if (asking === 'shelf') asking = '';
        }
        function drawCategory(shelf) {
            const box = el('div', 'spv-edit spv-category', '', table), count = shelf ? looks().filter(look => look.kind === shelf.id).length : 0;
            el('h3', '', shelf ? 'Категория «' + shelf.name + '»' : 'Новая категория', box);
            const name = fieldOf(box, 'Название', el('input'), 'shelf-name', category.name); name.type = 'text'; name.placeholder = 'Например: Татуировки';
            const about = fieldOf(box, 'Объяснение для модели, если нужно', el('textarea'), 'shelf-about', category.about); about.rows = 2; about.placeholder = 'Например: татуировки на теле, рисунок, цвет, размер и место';
            el('p', 'spw-hint', 'Если оставить пустым, модель получит само название. Писать можно по-русски.', box);
            const acts = el('div', 'spw-actions', '', box);
            const go = control(acts, shelf ? 'Сохранить' : 'Создать', () => save(), { className: 'is-main', key: 'shelf-save' });
            const save = () => { if (!category.name.trim()) { name.focus(); return; } const id = saveShelf(shelf?.id, category.name, category.about); toShelf(id); asking = ''; render(); };
            const ready = () => { go.disabled = !category.name.trim(); };
            name.addEventListener('input', () => { category.name = name.value; ready(); }); about.addEventListener('input', () => { category.about = about.value; }); ready();
            name.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); save(); } });
            control(acts, 'Отмена', () => { asking = ''; render(); }, { className: 'is-quiet', key: 'shelf-cancel' });
            if (shelf) askTwice(control(acts, 'Удалить категорию', () => {}, { glyph: 'bin', className: 'is-danger', key: 'shelf-remove' }), count ? 'Удалить вместе с карточками: ' + count + '?' : 'Точно удалить?', () => void removeShelf(shelf.id));
        }

        /** Everything that makes a new card except the photo: the photo is taken by the first card of the shelf. */
        function drawAdd(person) {
            const words = wordsOf(part), own = isOwnSlot(part), box = el('div', 'spv-add', '', table), row = el('div', 'spw-actions', '', box);
            const toggle = (name, label, glyph) => { const node = control(row, label, () => { asking = asking === name ? '' : name; render(); }, { glyph, key: 'add-' + name, className: 'is-quiet' }); node.setAttribute('aria-expanded', String(asking === name)); return node; };
            const worn = part === 'hair' || own ? [] : takeable(person, part), mixed = part === 'nails' ? mine(person, 'makeup').filter(look => ready(look, ['nails']).length) : [], said = wishOf(part).trim();
            control(row, 'Собрать самой', () => { asking = ''; create(person); item = 'new'; kit.save(); byKey('new-label')?.focus({ preventScroll: true }); byKey('new-label')?.scrollIntoView({ block: 'center' }); }, { glyph: 'plus', className: 'is-quiet', key: 'wish-hand', title: 'Пустая карточка: опишешь всё своими словами, без модели' });
            if (worn.length) toggle('outfits', 'С образов: ' + worn.length, 'hanger').title = 'Взять то, что уже прочитано с фото одежды'; else if (asking === 'outfits') asking = '';
            if (mixed.length) toggle('mixed', 'Из мейков: ' + mixed.length, 'lipstick').title = 'В этих мейках уже есть ногти'; else if (asking === 'mixed') asking = '';
            toggle('ask', 'Пожелания к фото', 'pencil');
            if (queue.size) control(row, 'Остановить очередь: ' + queue.size, () => { queue.clear(); redraw(); say('Остальные фото не разбираю. Они остались на столике.'); }, { className: 'is-quiet', key: 'queue-stop' });
            if (asking === 'ask') {
                wishField(box, 'Что взять с фото, а что нет', 'photos-ask', wishOf(part), value => setWish(part, value));
                el('p', 'spw-hint', 'Учту для каждого фото, которое добавишь после этого. То, что уже на полке, не меняется.', box);
                control(el('div', 'spw-actions', '', box), 'Готово', () => { asking = ''; render(); }, { key: 'ask-done' });
            } else if (said) el('p', 'spw-hint spv-said', 'Для новых фото: «' + said + '».', box);
            if (asking === 'words') {
                const field = el('label', 'spw-field', '', box); el('span', '', words.words, field);
                const text = el('textarea', 'spv-wish', '', field); text.dataset.key = 'wish'; text.value = wish; text.rows = 2; text.placeholder = words.idea;
                const go = el('div', 'spw-actions', '', box);
                const start = control(go, 'Придумать', () => { const asked = wish.trim(); if (!asked) { text.focus(); return; } wish = ''; asking = ''; fromWords(person, asked); }, { className: 'is-main', glyph: 'pencil', key: 'wish-go' });
                control(go, 'Отмена', () => { asking = ''; render(); }, { className: 'is-quiet', key: 'wish-no' });
                start.disabled = !wish.trim(); text.addEventListener('input', () => { wish = text.value; start.disabled = !wish.trim(); });
                el('p', 'spw-hint', 'Один запрос к текстовой модели, картинка не рисуется.', box);
            } else if (asking === 'outfits') {
                el('p', 'spw-hint', 'На фото этих образов есть ' + (part === 'nails' ? 'маникюр' : 'макияж') + '. Отложи его на столик, и он подойдёт к любой одежде.', box);
                const strip = el('div', 'spw-strip-row', '', box), kind = part; strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Взять с образа');
                for (const outfit of worn) mini(strip, outfit, person, 'take-' + outfit.id, () => { const look = take(outfit, [kind]); if (look) choose(look.id); render(); });
            } else if (asking === 'mixed') {
                el('p', 'spw-hint', 'В этих мейках уже есть ногти. Сделаю для них отдельную карточку, а сам мейк не изменится.', box);
                const strip = el('div', 'spw-strip-row', '', box); strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Взять ногти из мейка');
                for (const look of mixed) miniLook(strip, look, person, 'nails-' + look.id, () => { const made = takeNails(get(look.id)); choose(made.id); render(); });
            }
        }
        function mini(strip, outfit, person, key, action) {
            const chip = el('button', 'spw-mini', '', strip); chip.type = 'button'; chip.dataset.key = key; chip.title = outfit.name;
            const photo = el('span', 'spw-photo', '', chip), src = outfitPicture(outfit, person);
            if (src) picture(photo, src); else photo.append(icon('hanger'));
            el('span', '', outfit.name, chip); chip.addEventListener('click', action);
            return chip;
        }

        function miniLook(strip, look, person, key, action) {
            const chip = el('button', 'spw-mini', '', strip); chip.type = 'button'; chip.dataset.key = key; chip.title = look.name;
            const photo = el('span', 'spw-photo', '', chip), src = pictureOf(look, person);
            if (src) picture(photo, src); else photo.append(thingsFigure(look.pieces));
            el('span', '', look.name, chip); chip.addEventListener('click', action);
            return chip;
        }

        function drawShelf(person, list, look) {
            const sources = person && faceNow(person).sources, shelf = el('div', 'spv-shelf', '', table); shelf.setAttribute('role', 'group'); shelf.setAttribute('aria-label', wordsOf(part).shelf);
            // A new one begins on the shelf itself, as a new outfit does on the rail.
            const words = wordsOf(part), add = el('div', 'spv-new', '', shelf), photo = el('button', 'spv-card', '', add); photo.type = 'button'; photo.dataset.key = 'add-photo'; photo.title = words.about;
            const pocket = el('span', 'spv-small', '', photo); pocket.append(icon('camera')); el('strong', '', words.fresh, pocket); el('small', '', 'С фото, можно сразу несколько', pocket);
            photo.addEventListener('click', () => kit.pickFiles({ multiple: true }, files => void fromPhotos(person, files)));
            control(add, 'Словами', () => { asking = asking === 'words' ? '' : 'words'; render(); if (asking) byKey('wish')?.focus({ preventScroll: true }); }, { glyph: 'plus', className: 'is-quiet', key: 'add-words', title: words.fresh + ': опиши, а модель придумает' }).setAttribute('aria-expanded', String(asking === 'words'));
            for (const one of list) {
                const card = el('button', 'spv-card', '', shelf), pins = pinnedTo(one).length; card.type = 'button'; card.dataset.key = 'look-' + one.id;
                card.setAttribute('aria-pressed', String(one === look));
                const small = el('span', 'spv-small', '', card); small.dataset.sketch = one.id; face(small, one, pictureOf(one, person));
                if (person && isOn(person, one, sources)) el('span', 'spw-worn', wordsFor(one).worn, small);
                el('strong', '', one.name, card);
                el('small', '', jobs.has(one.id) ? 'готовлю…' : queue.has(one.id) ? 'в очереди' : what(one) + (pins ? ' · ' + plural(pins, 'образ', 'образа', 'образов') : ''), card);
                card.addEventListener('click', () => { if (chosen !== one.id) { choose(one.id); render(); } });
            }
        }

        function drawDrawer(look) {
            const drawer = el('div', 'spv-drawer' + (open ? ' is-open' : ''), '', table), slide = el('div', 'spv-slide', '', drawer), tray = el('div', 'spv-tray', '', slide);
            slide.inert = !open;
            const words = wordsFor(look), busy = jobs.has(look.id), back = turned && sided(look);
            if (back) {
                // The other side of the same things: only its words and where to get them from.
                const box = el('div', 'spv-edit spv-back', '', tray); el('h3', '', 'Как это выглядит сзади', box);
                kit.backFields(box, look); kit.backTools(tray, look, 'look-back');
                if (look.photoBack && !busy) askTwice(control(tray.querySelector('.spw-backs .spw-actions'), 'Убрать фото сзади', () => {}, { glyph: 'cross', className: 'is-quiet', key: 'look-back-drop' }), 'Точно убрать?', () => void kit.removeBackPhoto(look.id));
            }
            const cells = back ? el('div') : el('div', 'spv-cells', '', tray);
            if (!back) for (const piece of look.pieces) {
                const spot = el('div', 'spv-spot', '', cells), cell = el('button', 'spv-cell', '', spot); cell.type = 'button'; cell.dataset.key = 'thing-' + piece.id; cell.append(thingFigure(piece));
                el('span', 'spv-thing-name', piece.label, cell).lang = 'ru'; cell.setAttribute('aria-expanded', String(item === piece.id)); cell.title = 'Посмотреть и поправить';
                cell.addEventListener('click', () => { item = item === piece.id ? '' : piece.id; render(); });
                if (item === piece.id && look.pieces.length > 1 && !busy) control(spot, 'Убрать только это: ' + piece.label, () => takeOut(look, piece), { glyph: 'cross', iconOnly: true, className: 'spv-out', key: 'cell-drop', title: 'Убрать только это' });
            }
            const more = el('button', 'spv-cell is-add', '', cells); more.type = 'button'; more.dataset.key = 'thing-new'; more.append(icon('plus')); el('span', 'spv-thing-name', 'Положить своё', more);
            more.setAttribute('aria-expanded', String(item === 'new')); more.addEventListener('click', () => { item = item === 'new' ? '' : 'new'; render(); if (item) byKey('new-label')?.focus({ preventScroll: true }); });
            if (arrived.has(look.id)) drawArrived(tray, look);
            if (back) { /* the fields above are all there is */ } else if (item === 'from') drawFrom(tray, look); else if (item === 'ask' && referenceOf(look)) drawAsk(tray, look); else if (item === 'new') drawNew(tray, look); else { const piece = look.pieces.find(one => one.id === item); if (piece) drawThing(tray, look, piece); }
            const steps = el('div', 'spw-actions', '', back ? null : tray);
            if (undo?.id === look.id && !undo.gone && !busy) control(steps, words.undo, () => { const live = get(look.id); live.pieces = withLiveBacks(undo.pieces, live.pieces); undo = null; const moved = rehome(live); kit.save(); say(wordsFor(live).undone + moved); }, { className: 'is-quiet', key: 'undo-look' });
            if (!look.pieces.length && !busy && !queue.has(look.id)) {
                if (referenceOf(look)) control(steps, 'Посмотреть на фото', () => void describe(look.id), { glyph: 'eye', className: 'is-main', key: 'look-again' });
                else if (look.wish) control(steps, 'Придумать ещё раз', () => void invent(look.id), { glyph: 'pencil', className: 'is-main', key: 'look-again' });
            }
            if (look.pieces.length && !busy && !queue.has(look.id) && !arrived.has(look.id)) {
                // The whole description once more, as an outfit has it. It stands in sight and not behind the pencil.
                if (referenceOf(look)) control(steps, 'Посмотреть на фото заново', () => void describe(look.id), { glyph: 'eye', key: 'look-anew', title: 'Модель опишет всё заново. Один запрос, прежнее можно вернуть' });
                if (look.wish) control(steps, 'Придумать заново', () => void invent(look.id), { glyph: 'pencil', key: 'wish-anew', title: 'По твоим словам: «' + look.wish + '». Один запрос, прежнее можно вернуть' });
                control(steps, 'Добавить с другого фото', () => kit.pickFiles({}, ([file]) => void moreFromPhoto(look.id, file)), { glyph: 'camera', key: 'more-photo', title: 'Один запрос к модели. Она покажет список, а ты отметишь, что взять' });
                if (looks().some(other => other !== look && partOf(other) === partOf(look) && other.pieces.length)) control(steps, words.other, () => { item = item === 'from' ? '' : 'from'; render(); }, { glyph: 'plus', key: 'more-look', title: 'Без запроса к модели' }).setAttribute('aria-expanded', String(item === 'from'));
            }
            if (referenceOf(look) && item !== 'ask' && !busy && !queue.has(look.id)) control(steps, look.ask?.trim() ? 'Пожелание: «' + look.ask.trim() + '»' : 'Пожелание к фото', () => { item = 'ask'; render(); byKey('ask-text')?.focus({ preventScroll: true }); }, { glyph: 'pencil', className: 'is-quiet spv-ask', key: 'look-ask', title: 'Что взять с этого фото, а что оставить' });
            if (!steps.childElementCount) steps.remove();
            const front = el('button', 'spv-front', '', drawer); front.type = 'button'; front.dataset.key = 'drawer'; front.setAttribute('aria-expanded', String(open)); front.title = open ? 'Задвинуть ящик' : 'Выдвинуть ящик';
            const plate = el('span', 'spv-plate', '', front); el('strong', '', words.inside, plate); el('small', '', look.pieces.length ? words.whole ? look.pieces.map(piece => piece.label).join(', ') : plural(look.pieces.length, ...words.things) : 'пусто', plate);
            el('span', 'spv-knob', '', front).setAttribute('aria-hidden', 'true');
            // Not drawn anew: the same drawer has to slide.
            front.addEventListener('click', () => { open = !open; drawer.classList.toggle('is-open', open); slide.inert = !open; front.setAttribute('aria-expanded', String(open)); front.title = open ? 'Задвинуть ящик' : 'Выдвинуть ящик'; });
        }
        const fieldOf = (parent, label, node, key, value) => { const wrap = el('label', 'spw-field', '', parent); el('span', '', label, wrap); wrap.append(node); node.dataset.key = key; node.value = value; return node; };
        /** What another photo has: a tick at every thing, and what it takes the place of. */
        function drawArrived(parent, look) {
            const waiting = arrived.get(look.id), rows = newcomers(look.pieces, waiting.found), box = el('div', 'spv-edit spv-arrived', '', parent), list = el('div', 'spv-arrived-list', '', box);
            box.prepend(el('h3', '', waiting.from));
            if (!rows.length) { arrived.delete(look.id); box.remove(); return; }
            let go;
            const count = () => { const n = rows.filter(row => waiting.picked.has(row.piece.id)).length; go.disabled = !n; go.querySelector('span').textContent = n ? 'Положить в ящик: ' + n : 'Отметь, что положить'; };
            for (const { piece, replaces } of rows) {
                const row = el('label', 'spv-arrived-row', '', list), tick = el('input', '', '', row); tick.type = 'checkbox'; tick.checked = waiting.picked.has(piece.id); tick.dataset.key = 'came-' + piece.id;
                row.append(thingFigure(piece)); const copy = el('span', '', '', row); el('strong', '', piece.label, copy);
                el('small', '', replaces.length ? 'заменит: ' + replaces.map(old => old.label).join(', ') : 'добавится', copy);
                tick.addEventListener('change', () => { if (tick.checked) waiting.picked.add(piece.id); else waiting.picked.delete(piece.id); count(); });
            }
            const acts = el('div', 'spw-actions', '', box);
            go = control(acts, 'Положить в ящик', () => {
                // Only what is seen in the list: the drawer may have got the same thing since then.
                const live = get(look.id), picked = live ? newcomers(live.pieces, waiting.found).map(row => row.piece).filter(piece => waiting.picked.has(piece.id)) : [];
                if (!live || !picked.length) return;
                undo = { id: look.id, pieces: live.pieces }; live.pieces = addThings(live.pieces, picked); arrived.delete(look.id); item = '';
                const moved = rehome(live);
                kit.save(); say('В ящике новое: ' + picked.map(piece => piece.label).join(', ') + '.' + moved);
            }, { className: 'is-main', key: 'came-go' });
            control(acts, 'Не надо', () => { arrived.delete(look.id); render(); }, { className: 'is-quiet', key: 'came-no' });
            count();
        }
        function drawFrom(parent, look) {
            const others = mine(who(), partOf(look)).filter(other => other.id !== look.id && other.pieces.length), box = el('div', 'spv-edit', '', parent);
            el('h3', '', 'Откуда взять', box);
            const strip = el('div', 'spw-strip-row', '', box); strip.dataset.scroll = 'from'; strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Откуда взять');
            for (const other of others) {
                miniLook(strip, other, who(), 'from-' + other.id, () => { offer(look.id, get(other.id).pieces, 'Из «' + other.name + '»', false); render(); });
            }
            if (!others.length) el('p', 'spw-hint', 'У этого героя больше ничего нет.', strip);
            control(el('div', 'spw-actions', '', box), 'Закрыть', () => { item = ''; render(); }, { className: 'is-quiet', key: 'from-close' });
        }
        function drawAsk(parent, look) {
            const box = el('div', 'spv-edit', '', parent), row = () => el('div', 'spw-actions', '', box);
            wishField(box, 'Что взять с этого фото, а что нет', 'ask-text', look.ask || '', value => { const live = get(look.id); if (!live) return; if (value.trim()) live.ask = value; else delete live.ask; });
            el('p', 'spw-hint', look.pieces.length ? 'Содержимое ящика составится заново, прежнее можно вернуть. Один запрос к модели.' : 'Один запрос к модели.', box);
            const acts = row();
            control(acts, look.pieces.length ? 'Разобрать заново' : 'Разобрать фото', () => { item = ''; void describe(look.id); }, { glyph: 'eye', className: 'is-main', key: 'ask-go' }).disabled = jobs.has(look.id) || queue.has(look.id);
            control(acts, 'Закрыть', () => { item = ''; render(); }, { className: 'is-quiet', key: 'ask-close' });
        }
        function drawThing(parent, look, piece) {
            const box = el('div', 'spv-edit', '', parent), live = () => get(look.id)?.pieces.find(one => one.id === piece.id);
            const label = fieldOf(box, 'Название для тебя', el('input'), 'label-' + piece.id, piece.label); label.type = 'text';
            const text = fieldOf(box, hasFar(piece.slot) ? 'Подробно, для портрета' : 'Описание для художника', el('textarea'), 'text-' + piece.id, piece.text); text.rows = 2;
            // Hair and nails are told in full in every picture: there is nothing to shorten.
            const far = hasFar(piece.slot) ? fieldOf(box, 'Коротко, издалека', el('input'), 'far-' + piece.id, piece.brief ?? paintHead(piece.text)) : null;
            if (far) { far.type = 'text'; far.placeholder = 'не рисуется'; }
            const saved = () => { kit.saveQuietly(); const now = get(look.id); if (now) recolour(now); };
            label.addEventListener('change', () => { const now = live(), next = label.value.replace(/\s+/g, ' ').trim(); if (!now || !next || next === now.label) { if (now) label.value = now.label; return; } now.label = next; saved(); });
            let held = text.value; // the words may have been translated while the field stood untouched
            text.addEventListener('change', () => {
                if (text.value === held) return;
                const now = live(), next = cleanPaint(text.value.replace(/[|\s]+/g, ' ').trim());
                if (!now || !next || next === now.text) { if (now) text.value = now.text; return; }
                // Another shade now: the short words of the old one would paint the lips in its colour.
                if (staleBack(now.text, next, now.back)) { undo = { id: look.id, pieces: structuredClone(get(look.id).pieces) }; delete now.back; say('Описание сзади было про прежнюю причёску, поэтому снято.'); }
                now.text = next; delete now.brief; text.value = held = next; if (far) far.value = paintHead(next); saved();
            });
            far?.addEventListener('change', () => { const now = live(), next = cleanPaint(far.value.replace(/[|\s]+/g, ' ').trim()); if (!now || next === (now.brief ?? paintHead(now.text))) return; now.brief = next; far.value = next; saved(); });
            el('p', 'spw-hint', 'Художник понимает английский. Русские слова переведутся сами перед первой картинкой.', box);
            const row = el('div', 'spw-actions', '', box);
            control(row, 'Готово', () => { item = ''; render(); }, { key: 'thing-done' });
            if (look.pieces.length > 1) control(row, 'Убрать только это', () => takeOut(look, piece), { glyph: 'cross', className: 'is-danger', key: 'thing-drop' });
            else control(row, 'Убрать', () => takeOut(look, piece), { glyph: 'cross', className: 'is-danger', key: 'thing-drop' });
        }
        function drawNew(parent, look) {
            const box = el('div', 'spv-edit', '', parent);
            const label = fieldOf(box, 'Что это', el('input'), 'new-label', draft.label); label.type = 'text'; label.placeholder = wordsFor(look).label;
            const text = fieldOf(box, 'Подробно, если хочется', el('textarea'), 'new-text', draft.text); text.rows = 2; text.placeholder = wordsFor(look).text;
            label.addEventListener('input', () => { draft.label = label.value; }); text.addEventListener('input', () => { draft.text = text.value; });
            const add = () => {
                const words = (draft.text || draft.label).trim();
                if (!words) { label.focus(); return; }
                const nails = partOf(look) === 'nails';
                const [piece] = normalizeLook({ id: 'new', kind: partOf(look), pieces: [{ slot: partOf(look) !== 'makeup' ? partOf(look) : [paintKind(words), paintKind(draft.label)].find(slot => slot && slot !== 'hair') || (aboutNails(words) ? 'nails' : 'makeup'), text: nails ? nailWords(words) : shelfOf(partOf(look)) ? shelfWords(words, shelfOf(partOf(look))) : words, label: draft.label || words }] }).pieces;
                if (!piece) { label.focus(); return; } // only commas and dots
                const live = get(look.id); live.pieces.push(piece);
                const moved = rehome(live); if (moved) say('Это ногти.' + moved);
                if (undo?.id === look.id) undo = { ...undo, pieces: [...undo.pieces, piece] };
                draft.label = draft.text = ''; item = ''; kit.save();
            };
            label.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); draft.label = label.value; add(); } });
            control(el('div', 'spw-actions', '', box), 'Положить в ящик', add, { className: 'is-main', key: 'new-add' });
        }

        /** Which outfits it goes on with. A tap pins, a second tap takes the pin out. */
        function drawPins(person, look) {
            if (!look.pieces.length) return;
            const all = (person ? outfitsFor(closet(), person) : closet().outfits).filter(outfit => outfit.pieces.length || outfit.photo), box = el('div', 'spv-pins', '', table);
            el('h3', '', 'Закрепить за образами', box);
            if (!all.length) { el('p', 'spw-hint', 'Образов пока нет. Повесь их на вкладке «Образы», и ' + wordsFor(look).acc + ' можно будет закрепить за ними.', box); return; }
            el('p', 'spw-hint', 'Наденешь такой образ, ' + wordsFor(look).pin, box);
            const has = outfit => Object.values(outfit.paint || {}).includes(look.id), order = new Map(all.map(outfit => [outfit.id, has(outfit)]));
            const strip = el('div', 'spw-strip-row'); strip.dataset.scroll = 'pins'; strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Закрепить за образами');
            const fill = () => {
                const word = needle.trim().toLocaleLowerCase(); strip.replaceChildren();
                const list = all.filter(outfit => !word || kit.wordsOf(outfit).includes(word)).sort((a, b) => Number(order.get(b.id)) - Number(order.get(a.id)) || b.createdAt - a.createdAt);
                for (const outfit of list) {
                    const chip = mini(strip, outfit, person, 'pin-' + outfit.id, () => {
                        const live = kit.find(outfit.id), now = get(look.id);
                        if (!live || !now) return;
                        const on = !has(live); pin(live, now, on); kit.saveQuietly(); chip.setAttribute('aria-pressed', String(on));
                        redrawPeople(); drawMirror(who(), now);
                        say('«' + live.name + '»: «' + now.name + '» ' + (on ? 'включается вместе с образом.' : 'больше не закреплено.'));
                    });
                    chip.setAttribute('aria-pressed', String(has(outfit)));
                }
                if (!list.length) el('p', 'spw-hint', 'Ничего не нашлось.', strip);
            };
            if (all.length > 11) kit.searchField(box, needle, value => { needle = value; fill(); });
            box.append(strip); fill();
        }
        /** One thing goes, the rest of the card stays. What has gone can be put back, one after another. */
        function takeOut(look, piece) {
            const now = get(look.id), at = now?.pieces.findIndex(one => one.id === piece.id) ?? -1;
            if (at < 0) return;
            undo = { id: look.id, pieces: now.pieces, gone: now.pieces[at], at, prev: undo?.id === look.id && undo.gone ? undo : null };
            now.pieces = now.pieces.filter(one => one.id !== piece.id); item = '';
            const moved = rehome(now); kit.save(); say(moved ? 'В ящике остались только ногти.' + moved : 'Убрано: ' + piece.label.toLowerCase() + '. Остальное на месте.');
            byKey('put-back')?.focus({ preventScroll: true });
        }
        function putBack(look) {
            const now = get(look.id), { gone, at, prev } = undo;
            if (!now.pieces.some(one => one.id === gone.id)) now.pieces = [...now.pieces.slice(0, at), gone, ...now.pieces.slice(at)];
            undo = prev; const moved = rehome(now); kit.save(); say('Снова в ящике: ' + gone.label.toLowerCase() + '.' + moved);
        }
        /** The chosen card by its name, with what is done to the whole of it. While one thing in the drawer is chosen, the bin is about that thing: this is what the hand means. */
        function drawHead(look) {
            const head = el('div', 'spv-head', '', table), more = view?.more || false; el('h3', '', look.name, head);
            control(head, 'Название, чей, фото', () => { if (view) view.more = !more; render(); }, { glyph: 'pencil', iconOnly: true, className: 'is-quiet', key: 'more', title: 'Изменить название, владельца и фото' }).setAttribute('aria-expanded', String(more));
            const one = open && look.pieces.length > 1 && !jobs.has(look.id) && look.pieces.find(piece => piece.id === item);
            if (one) control(head, 'Убрать это', () => takeOut(look, one), { glyph: 'cross', className: 'is-quiet is-danger', key: 'head-drop', title: 'Убрать из ящика: ' + one.label });
            else askTwice(control(head, 'Удалить ' + wordsFor(look).acc, () => {}, { glyph: 'bin', className: 'is-quiet is-danger', key: 'look-remove', title: 'Удалить «' + look.name + '» целиком' }), wordsFor(look).drop, () => void remove(look.id));
            if (undo?.id === look.id && undo.gone && !jobs.has(look.id)) {
                const line = el('div', 'spv-gone', '', table); el('span', '', 'Убрано: ' + undo.gone.label.toLowerCase(), line).lang = 'ru';
                control(line, 'Вернуть', () => putBack(look), { glyph: 'plus', key: 'put-back' });
            }
            if (more) drawMore(look);
        }
        function drawMore(look) {
            const box = el('div', 'spv-edit spv-about-look', '', table), live = () => get(look.id);
            const name = fieldOf(box, 'Название', el('input'), 'look-name', look.name); name.type = 'text';
            name.addEventListener('change', () => { const next = name.value.replace(/\s+/g, ' ').trim() || wordsFor(look).fresh; if (!live() || next === live().name) return; live().name = next; kit.saveQuietly(); for (const node of [byKey('look-' + look.id), host.querySelector('.spv-head')]) { const strong = node?.querySelector('strong,h3'); if (strong) strong.textContent = next; } });
            const owner = el('select'); for (const [key, label] of [['', wordsFor(look).common], ...roster().map(one => [one.key, one.name])]) el('option', '', label, owner).value = key;
            fieldOf(box, wordsFor(look).own, owner, 'look-owner', roster().find(one => ownsOutfit(one, look))?.key || '');
            owner.addEventListener('change', () => { const next = roster().find(one => one.key === owner.value); live().owner = next?.key || ''; live().ownerName = next?.name || ''; kit.saveQuietly(); });
            const busy = jobs.has(look.id) || queue.has(look.id), row = el('div', 'spw-actions', '', box);
            control(row, look.photo ? 'Заменить фото' : 'Добавить фото', () => kit.pickFiles({}, async ([file]) => {
                try {
                    const photo = await kit.storeImage(await kit.shrinkPhoto(file)), now = live();
                    if (!now) { await kit.dropImage(photo); return; }
                    const old = now.photo; now.photo = photo; shown = 'photo'; turned = false; if (old) now.newPhoto = true; kit.save();
                    if (old) await dropFile(old).catch(() => {});
                    if (!now.pieces.length && closet().options.autoDescribe) void describe(look.id); else say('Фото заменено. В ящике всё прежнее.');
                } catch (error) { say(String(error?.message || error), true); }
            }), { glyph: 'camera', key: 'look-photo' }).disabled = busy;
        }

        function paint() {
            const person = who(), { sources } = person ? faceNow(person) : { sources: {} };
            const here = JSON.stringify([person?.key || '', kit.context?.()?.chatId ?? '']);
            if (here !== shownWho) { if (shownWho) { chosen = ''; item = ''; litNow = undefined; } shownWho = here; }
            if (isOwnSlot(part) && !shelfOf(part)) toShelf('makeup');
            const list = mine(person, part), look = list.find(one => one.id === chosen) || Object.values(sources).map(source => source.look).find(one => one && list.includes(one)) || list[0] || null;
            if (look && look.id !== chosen) choose(look.id);
            drawMirror(person, look); table.replaceChildren(); drawParts(person); drawShelf(person, list, look); drawAdd(person);
            if (!look) {
                const empty = el('div', 'spv-empty', '', table), words = wordsOf(part);
                el('h3', '', words.none, empty);
                el('p', 'spw-hint', words.empty, empty);
                const things = el('div', 'spv-samples', '', empty); things.setAttribute('aria-hidden', 'true');
                for (const [slot, text] of words.samples) things.append(thingFigure({ slot, text }));
            } else { drawHead(look); if (part === 'hair') drawSwap(person, look); drawDrawer(look); drawPins(person, look); }
            workLine(work, look && jobs.has(look.id) ? look.id : looks().find(one => jobs.has(one.id))?.id);
        }
        function render() {
            const active = host.contains(document.activeElement) ? document.activeElement : null, key = active?.dataset.key, caret = active?.selectionStart;
            // What is being typed is kept before the field is drawn again.
            if (active && /^(?:INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && active.type !== 'checkbox') { active.dispatchEvent(new Event('change')); unsaved = null; }
            const tops = [room, side, table].map(node => node.scrollTop), rows = [...host.querySelectorAll('.spv-shelf,[data-scroll]')].map(node => [node.dataset.scroll || 'shelf', node.scrollLeft]);
            redrawPeople(); paint();
            [room, side, table].forEach((node, n) => { node.scrollTop = tops[n]; });
            for (const [name, left] of rows) { const node = host.querySelector(name === 'shelf' ? '.spv-shelf' : '[data-scroll="' + name + '"]'); if (node && left) node.scrollLeft = left; }
            const back = byKey(key); back?.focus({ preventScroll: true });
            if (back && typeof caret === 'number' && /^(?:text|search|textarea)$/.test(back.type)) back.setSelectionRange(caret, caret);
        }
        // Escape closes the window without a "change" event of the field being typed in.
        let unsaved = null;
        const typed = event => { unsaved = event.type === 'input' ? event.target : null; };
        host.addEventListener('input', typed); host.addEventListener('change', typed);
        view = { render, more: false };
        return { render, drop: files => void fromPhotos(who(), files), leave: (closed = false) => { const last = unsaved; unsaved = null; last?.dispatchEvent(new Event('change')); host.removeEventListener('input', typed); host.removeEventListener('change', typed); view = null; if (closed) undo = null; host.replaceChildren(); } };
    }

    return {
        mount, get, take, pin, adopt, mine, slotsOf, takeable: outfit => ready(outfit),
        /** The shelves in their order, for a stroke of the finger from one tab to another. */
        get shelves() { return [...Object.keys(PARTS), ...closet().shelves.map(shelf => shelf.id)]; }, shelf: () => part, toShelf,
        /** One line under the name of a person: what is on from the table. */
        line: person => {
            const { sources } = faceNow(person), names = [...new Set(Object.values(sources).map(source => source.look?.name).filter(Boolean))];
            return names.length ? names.join(', ') : Object.values(sources).some(source => source.from === 'own') ? 'с фото образа' : person.active ? 'в этом чате' : 'ничего со столика';
        },
        dressed: person => Object.values(faceNow(person).sources).some(source => source.look),
    };
}
