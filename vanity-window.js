// "Столик", a tab of the wardrobe: looks of make-up, hairstyles and manicures that live apart from the clothes.
// A look is put on at once in this chat, over any clothes, or pinned to outfits and goes on together with them.
// The rules are in wardrobe-paint.js and wardrobe-closet.js; jobs, files and controls come from wardrobe-window.js through `kit`.
import { FACE_KEY, NAILS_NEGATIVE, NEW_HAIR, NEW_LOOK, NEW_NAILS, NEW_OWN, WORN_KEY, closetId, englishOf, englishPieces, faceOf, fromBehind, lookPictures, normalizeLook, normalizeShelf, outfitFiles, outfitPicture, outfitsFor, ownersOf, ownsOutfit, needsEnglish, cleanHow, onlyFace, setFace, setWorn, slotName, storedChoice, tryOnPrompt, otherName } from './wardrobe-closet.js';
import { AS_OUTFIT, PAINT_SLOTS, WASHED, aboutNails, addThings, cleanPaint, cosmeticOf, hasFar, hasSlot, isOwnSlot, isPaint, nailWords, newcomers, paintHead, paintKind, paintOutfit, paintSources, placeOf, spoken } from './wardrobe-paint.js';
import { hairInCard } from './wardrobe-hair.js';
import { keepBacks, staleBack, withBack, withLiveBacks } from './wardrobe-sides.js';
import { lookFromPhoto, lookFromWords, shelfWords } from './vanity-model.js';
import { worded } from './paint-note.js';
import { chatMinis, dropThing, findThing, hasBag, keepThings, miniOf, oneOfEach, thingKey } from './vanity-bag.js';
import { createBag } from './vanity-bag-view.js';
import { thingFigure } from './paint-art.js';
import { autoReason, createViewPill, hairFrame } from './draw-view.js';
import { miniForArtist } from './mini-styles.js';
import { hairLength } from './wardrobe-paint.js';
import { askDelete, binButton, leafButton, openMenu, rise } from './wardrobe-menu.js';
import { rewrite } from './thing-words.js';
import { commonPhotoWish, dropCommonPhotoWish, dropShelfWishes, everyPhotoWish, photoWish, setEveryPhotoWish, setPhotoWish, wordsForPhoto } from './wardrobe-wishes.js';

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
    makeup: { icon: 'lipstick', off_icon: 'off', acc: 'мейк', other: 'Взять из другого мейка', fresh: NEW_LOOK, none: 'Столик пока пустой', pin: 'и мейк включится сам. Поправишь помаду здесь, она поменяется во всех.', washed: ': смыто.', drawn: 'с этим мейком', tab: 'Мейки', make: 'Собрать свой', inside: 'Из чего мейк', bag: 'Косметичка', withThis: 'Новый мейк с этим', here: 'этого мейка', bagEmpty: 'Здесь соберётся вся косметика изо всех мейков, общая для всех героев. Отдельную помаду или тушь можно положить с фото или словами.', photo: 'Мейк с фото', about: 'Фото, арт или схема макияжа. Модель разберёт их на отдельные средства', words: 'Какой мейк придумать', idea: 'Например: готичный, тёмные губы, серебро на веках', wish: 'Например: без родинки под глазом, помаду сделай темнее',
        things: ['средство', 'средства', 'средств'], on: 'Надеть', off: 'Снять', worn: 'Надето', own: 'Чей это мейк', common: 'Общий, для всех', others: 'Мейки других героев', shelf: 'Мейки на столике', ready: 'Мейк готов!', look: 'Смотрю на макияж…', invent: 'Придумываю мейк…', undo: 'Вернуть прежнюю косметику', undone: 'Прежняя косметика вернулась.',
        label: 'Например: вишнёвая матовая помада', text: 'Оттенок, блеск, форма, где именно', busy: 'makeup',
        empty: 'Добавь референс: фото, арт или схему макияжа. Можно и просто описать словами. Модель разложит мейк на вещи: помада, тени, стрелки, румяна. Потом его можно нанести сейчас или закрепить за образами. А чтобы выбрать всё самой, нажми «Собрать свой».', samples: [['makeup', 'berry lipstick'], ['makeup', 'gold eyeshadow'], ['makeup', 'peach blush'], ['makeup', 'black mascara']] },
    hair: { icon: 'comb', off_icon: 'off', acc: 'причёску', what: 'причёска', other: 'Взять из другой причёски', fresh: NEW_HAIR, none: 'Причёсок пока нет', pin: 'и причёска включится сама.', washed: ': причёска снова как в карточке.', drawn: 'с этой причёской', whole: true, tab: 'Причёски', inside: 'Из чего причёска', photo: 'Причёска с фото', about: 'Фото или арт. Модель опишет, как уложены волосы, а их цвет останется своим', words: 'Какую причёску придумать', idea: 'Например: высокий пучок, выпали пряди, чёрная лента', wish: 'Например: только косу, без цветов в волосах',
        things: ['часть', 'части', 'частей'], on: 'Надеть', off: 'Снять', worn: 'Надето', own: 'Чья это причёска', common: 'Общая, для всех', others: 'Причёски других героев', shelf: 'Причёски на столике', ready: 'Причёска готова!', look: 'Смотрю на причёску…', invent: 'Придумываю причёску…', undo: 'Вернуть прежнюю причёску', undone: 'Прежняя причёска вернулась.',
        label: 'Например: лёгкая чёлка-шторка', text: 'Кудри или прямые, что на плечах, что за спиной, длина', busy: 'hair',
        empty: 'Добавь фото или арт с причёской либо опиши её словами. Она заменит укладку из карточки героя, а цвет волос останется его собственным. Саму карточку это не меняет.', samples: [['hair', 'high bun'], ['hair', 'low ponytail'], ['hair', 'side braid'], ['hair', 'curtain bangs']] },
    nails: { icon: 'polish', off_icon: 'off', acc: 'маникюр', what: 'маникюр', other: 'Взять из другого маникюра', fresh: NEW_NAILS, none: 'Маникюра пока нет', pin: 'и маникюр включится сам. Поправишь лак здесь, он поменяется во всех.', washed: ': лак снят.', drawn: 'с этим маникюром', whole: true, tab: 'Маникюр', inside: 'Из чего маникюр', photo: 'Маникюр с фото', about: 'Фото, арт или образцы. Модель опишет длину, форму, цвет и рисунок', words: 'Какой маникюр придумать', idea: 'Например: длинный миндаль, тёмная вишня, тонкие золотые линии', wish: 'Например: только цвет, без рисунка, длину покороче',
        things: ['часть', 'части', 'частей'], on: 'Надеть', off: 'Снять', worn: 'Надето', own: 'Чей это маникюр', common: 'Общий, для всех', others: 'Маникюр других героев', shelf: 'Маникюр на столике', ready: 'Маникюр готов!', look: 'Смотрю на ногти…', invent: 'Придумываю маникюр…', undo: 'Вернуть прежний маникюр', undone: 'Прежний маникюр вернулся.',
        label: 'Например: вишнёвый лак', text: 'Длина, форма, цвет, рисунок', busy: 'nails',
        empty: 'Добавь фото рук, арт или образцы лака либо опиши маникюр словами. Он живёт отдельно от мейка: сегодня красные ногти с одним макияжем, завтра с другим. Можно накрасить сейчас или закрепить за образами.', samples: [['nails', 'cherry nails'], ['nails', 'gold nails'], ['nails', 'black nails'], ['nails', 'pearl nails']] },
};
/** The words of a category the player has made. Its name stands wherever the usual shelves have their own words. */
const ownPart = ({ name }) => ({
    icon: 'gem', off_icon: 'off', acc: 'карточку', other: 'Взять из другой карточки', fresh: NEW_OWN, none: 'Здесь пока пусто', pin: 'и это включится само. Поправишь здесь, поменяется во всех.', washed: ': снято.', drawn: 'с этим', tab: name, make: 'Собрать свою', inside: 'Что внутри', bag: 'Все вещи', withThis: 'Новая карточка с этим', here: 'этой карточки', bagEmpty: 'Здесь соберутся все вещи изо всех карточек этой категории, общие для всех героев. Новую можно положить с фото или словами.',
    about: 'Фото или арт. Модель возьмёт с него только «' + name + '»', words: 'Что придумать', idea: 'Опиши, что хочешь увидеть', wish: 'Например: только на левой руке',
    things: ['вещь', 'вещи', 'вещей'], on: 'Надеть', off: 'Снять', worn: 'Надето', own: 'Чья это карточка', common: 'Общая, для всех', others: 'Карточки других героев', shelf: 'Карточки: ' + name, ready: 'Карточка готова!', look: 'Смотрю на фото…', invent: 'Придумываю…', undo: 'Вернуть прежний список', undone: 'Прежний список вернулся.',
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
    let adds = []; // what the menu of the first card offers
    let flipped = ''; // the look whose picture on the card was just changed: its button turns once
    const draft = { label: '', text: '' }; // a thing described by hand and not put in yet
    let making = false; // the hero sits before the mirror and a look is put together, instead of the shelf with ready looks
    let bare = false; // nothing is chosen for the new look yet, so there is no look yet either
    let born = ''; // the look begun at the mirror: left empty, it does not stay on the shelf
    let seated = false, landed = '', called = '', aside = false; // the hero has just sat down; the thing just put on the table; the field to come into view; the words of a thing are unfolded
    const painted = new Map(); // file of a portrait -> the things it was drawn with
    let orphans = null; // { name, keys }: things of a deleted look that have stayed in the bag
    let shownWho = ''; // the person and the chat the table was open for
    const heard = new Map(); // look -> the wish its description was made with, once the wish has been changed after it
    const halfTyped = new Map(); // the same → what is typed there and not sent yet: it waits for its own hero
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
    const mine = (who, kind = '') => looks().filter(look => (!look.owner && (!who?.version || who.version === 'main') || who && ownsOutfit(who, look)) && (!kind || partOf(look) === kind)).sort((a, b) => b.createdAt - a.createdAt);
    const slotsOf = look => isOwnSlot(partOf(look)) ? hasSlot(look, partOf(look)) ? [partOf(look)] : [] : Object.keys(PAINT_SLOTS).filter(slot => hasSlot(look, slot));
    /** The reference: its own photo, or the photo of the outfit the make-up was taken from. */
    const referenceOf = look => lookPictures(look, null, closet().outfits).photo;
    /** What stands for the look, as on a hanger: the reference, until the player puts the portrait there. */
    const pictureOf = (look, who) => lookPictures(look, who, closet().outfits).hung;
    const pinnedTo = look => closet().outfits.filter(outfit => Object.values(outfit.paint || {}).includes(look.id));
    const redraw = () => view?.render();
    const what = look => { const slots = slotsOf(look); return !slots.length ? 'пока пусто' : isOwnSlot(partOf(look)) ? plural(look.pieces.length, ...wordsFor(look).things) : partOf(look) !== 'makeup' ? wordsFor(look).what : slots.length > 1 ? 'макияж и ногти' : slots[0] === 'nails' ? 'ногти' : 'макияж'; };
    /** The things of a look with their notes, in English as far as it is known. The look itself keeps the thing and the note apart. */
    const english = look => englishPieces(look.pieces.map(worded), closet().words);
    const russian = look => [...new Set(english(look).flatMap(spoken).filter(needsEnglish))];
    /** The things and their notes as one line to compare. A translation is not a change. */
    const listed = pieces => JSON.stringify(pieces.map(piece => [thingKey({ slot: piece.slot, text: cleanPaint(englishOf(piece.text, closet().words)) }), piece.how || '']).sort());
    const hasThing = (look, key) => Boolean(look?.pieces.some(piece => thingKey(piece) === key));
    const bagged = kind => hasBag(kind);
    const bag = createBag(kit, {
        part: () => part, vars, words: () => wordsOf(part), asks: (kind, way) => asks(kind, way), wish: kind => wordsForPhoto(closet(), view?.who(), kind), inLook: hasThing, toggle: (look, thing) => toggleThing(look, thing), wear: (look, things) => layOut(look, things),
        begin: thing => { sitDown(); layOut(null, [thing]); },
        open: id => { standUp(); const look = get(id), person = view?.who(); if (look && look.owner && !(person && ownsOutfit(person, look))) { redraw(); say('«' + look.name + '» есть только у: ' + ownersOf(look).map(one => one.name).filter(Boolean).join(', ') + '.'); return; } choose(id); redraw(); },
        extra: look => look && looks().some(other => other !== look && partOf(other) === partOf(look) && other.pieces.length) && { label: wordsFor(look).other, note: 'Без запроса к модели', glyph: 'lipstick', key: 'more-look', run: () => { item = 'from'; called = 'opened'; redraw(); } },
        field: (...row) => view.field(...row), focus: key => view?.focus(key), render: redraw, stops: () => view?.stops(),
    });

    /**
     * The real picture of one thing, '' while there is none and its drawing stands for it. Cosmetics have miniatures.
     * A manicure or a hairstyle of one thing is shown by the picture of its look: the reference or what the artist has drawn.
     */
    function thingPicture(piece, person, look = piece.look && get(piece.look)) {
        // The note of a look is added to the words of what is worn, and the miniature is known by the plain ones.
        const own = look?.pieces.find(one => one.id === piece.id) || piece;
        if (bagged(own.slot)) return miniOf(closet(), vars(), own)?.file || '';
        return look?.pieces.length === 1 ? pictureOf(look, person) : '';
    }
    function thingFace(parent, look, piece, person) {
        if (bagged(piece.slot)) return bag.face(parent, piece);
        const box = el('span', 'spv-pic', '', parent), src = thingPicture(piece, person, look);
        if (!src) { box.append(thingFigure(piece)); return box; }
        const node = el('img', 'spv-mini', '', box); node.alt = ''; node.loading = 'lazy'; node.decoding = 'async'; node.src = src;
        node.addEventListener('error', () => node.replaceWith(thingFigure(piece)), { once: true });
        return box;
    }

    // What is on the face ------------------------------------------------------

    /** `ids`: { makeup, hair, nails }, any of them. The person keeps the clothes, whatever they are. `clean`: whose marks made by hand go as well. */
    async function put(who, ids, clean = []) {
        const st = kit.context();
        if (!st?.chatMetadata || !st.chatId) { say('Открой чат: столик работает отдельно в каждом чате.', true); return false; }
        const now = st.chatMetadata.variables ??= {};
        now[FACE_KEY] = setFace(now[FACE_KEY], who, ids, kit.here());
        // A lipstick once unticked in the wardrobe is put on anew.
        const entry = storedChoice(now[WORN_KEY], who), fresh = new Set([...clean, ...Object.values(ids).flatMap(id => get(id)?.pieces.map(piece => piece.id) || [])]);
        if (entry && (Object.keys(entry.marks || {}).some(id => fresh.has(id)) || (entry.off || []).some(id => fresh.has(id))))
            now[WORN_KEY] = setWorn(now[WORN_KEY], who, { ...entry, off: (entry.off || []).filter(id => !fresh.has(id)), marks: Object.fromEntries(Object.entries(entry.marks || {}).filter(([id]) => !fresh.has(id))) });
        kit.refresh(); kit.onWornChange(); kit.saveChatSoon();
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
    function toShelf(id) { if (part === id) return; standUp(); part = id; orphans = null; chosen = ''; item = ''; asking = ''; shown = ''; }
    function choose(id) { chosen = id; item = ''; shown = ''; open = true; if (get(id)) part = partOf(get(id)); turned = ['back', 'photo-back'].includes(get(id)?.cover); }
    /** The hero before the mirror. Without an id a new look is begun: it comes into being with the first thing put on. */
    function sitDown(id = '') { sweepDraft(id); if (id) choose(id); making = seated = true; bare = !id; item = asking = shown = ''; orphans = null; bag.reset(); }
    function standUp() { sweepDraft(); making = bare = false; item = ''; bag.reset(); }
    function sweepDraft(keep = '') {
        if (born && born === keep) return; const look = born ? get(born) : null; born = '';
        if (!look || look.pieces.length || look.photo || look.wish || pinnedTo(look).length || Object.keys(look.tryOns).length || jobs.has(look.id)) return;
        closet().looks = looks().filter(other => other !== look); if (chosen === look.id) chosen = ''; if (undo?.id === look.id) undo = null; kit.saveQuietly();
    }
    const unnamed = look => [NEW_LOOK, NEW_HAIR, NEW_NAILS, NEW_OWN].includes(look.name);
    /** Only nails are left in it: it is a manicure now. The make-up is back: it is make-up again. Returns what to tell the player. */
    function rehome(look) {
        if (partOf(look) === 'hair' || isOwnSlot(partOf(look)) || !look.pieces.length) return '';
        const nails = look.pieces.every(piece => piece.slot === 'nails'), nameless = unnamed(look);
        if (nails === (partOf(look) === 'nails')) return '';
        if (nails) look.kind = 'nails'; else delete look.kind;
        if (nameless) look.name = wordsFor(look).fresh;
        if (chosen === look.id && !bare) part = partOf(look);
        return ' Карточка теперь на полке «' + wordsFor(look).tab + '».';
    }
    /** A bun, a braid and the length are seen from behind, a fringe alone is not. */
    const sided = look => partOf(look) === 'hair' && (Boolean(look.photoBack) || withBack(look.pieces).length > 0);
    /** `other`: it was invented anew, so the back of the former one says nothing about it. */
    const settle = (id, seen, first, other = false) => {
        const look = get(id);
        if (!look) return null;
        if (look.pieces.length) undo = { id, pieces: look.pieces };
        const former = look.pieces, notes = new Map(other ? [] : look.pieces.filter(piece => piece.how).map(piece => [piece.id, piece.how]));
        const same = kit.keepIds(look.pieces, seen.pieces);
        look.pieces = keepBacks(look.pieces, same, other || look.newPhoto); delete look.newPhoto;
        // The note of the player stays with its thing when the photo is read anew.
        for (const piece of look.pieces) if (notes.has(piece.id)) piece.how = notes.get(piece.id);
        // A miniature that has been drawn is paid for: its thing stays in the bag. Other things of the former list were only words.
        const here = chatMinis(kit.context()?.chatMetadata?.variables).files;
        if (bagged(partOf(look))) keepThings(closet(), former.filter(piece => (closet().minis?.[thingKey(piece)] || here[thingKey(piece)]) && !closet().bagOff?.includes(thingKey(piece))), look.createdAt);
        item = ''; // what was taken off or smudged in a chat stays so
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
        if ((get(id)?.ask || '') === hint) heard.delete(id); else heard.set(id, hint); // changed while the model was looking
        redraw();
    }, { kind: 'see-' + wordsFor(get(id)).busy, photo: referenceOf(get(id)) });
    const invent = id => job(id, wordsFor(get(id)).invent, async signal => {
        const asked = get(id)?.wish, first = !get(id)?.pieces.length;
        const seen = await lookFromWords({ wish: asked, nails: nailsToo(get(id)), ...asks(partOf(get(id)), 'words'), textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        settle(id, seen, first, true);
    }, { kind: 'sketch-' + wordsFor(get(id)).busy });
    /** Another photo for a look that is ready: the list of what was found waits for the player's choice. The photo itself is not kept. */
    const moreFromPhoto = (id, file, hint) => job(id, wordsFor(get(id)).look, async signal => {
        const kind = partOf(get(id)), seen = await lookFromPhoto({ imageDataUrl: await kit.shrinkPhoto(file, 896), hint, nails: hasSlot(get(id), 'nails'), ...asks(kind, 'photo'), vision: closet().vision, textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        if (get(id)) offer(id, seen.pieces, 'С другого фото', true);
    }, { kind: 'see-' + wordsFor(get(id)).busy });
    /** `all`: everything is ticked from the start. */
    function offer(id, pieces, from, all) {
        const found = newcomers(get(id).pieces, normalizeLook({ id: 'new', kind: partOf(get(id)), pieces: pieces.map(({ id: old, ...piece }) => piece) }).pieces).map(row => row.piece);
        item = '';
        if (!found.length) { arrived.delete(id); say(from + ': всё это уже есть.'); if (!kit.windowOpen()) kit.toast({ title: '«' + get(id).name + '»', lines: ['На новом фото то же самое, добавить нечего.'], key: 'wardrobe' }); return; }
        arrived.set(id, { found, picked: new Set(all ? found.map(piece => piece.id) : []), from });
        open = true; say(from + ': отметь, что взять.');
        if (!kit.windowOpen()) kit.toast({ title: '«' + get(id).name + '»: можно добавить', lines: [found.map(piece => piece.label).join(', ')], key: 'wardrobe' });
    }
    const wishOf = (kind, person) => photoWish(closet(), person, kind);
    /** `own`: the words written for exactly these photos. They go into their cards and are not kept for the next ones. */
    async function fromPhotos(who, files, own = '') {
        if (!files.length) return;
        const kind = part, ask = wordsForPhoto(closet(), who, kind, own);
        let first = true; // the photo that is being read is in the mirror, the others wait on the shelf
        for (const file of files) {
            let look;
            try {
                const photo = await kit.storeImage(await kit.shrinkPhoto(file));
                look = create(who, { kind, photo, ask }, first && !making); first = false; kit.save();
            } catch (error) { say(String(error?.message || error), true); continue; }
            if (!closet().options.autoDescribe) continue;
            // One after another, with the pause from the settings of the wardrobe: some services refuse several requests at once.
            const { id } = look; queue.add(id); redraw();
            void kit.turns.take(() => queue.delete(id) && get(id) && !get(id).pieces.length ? describe(id) : false, { alive: () => Boolean(get(id)) && queue.has(id) }).catch(error => console.warn('[SP Imagen] make-up queue:', error)).finally(() => { if (queue.delete(id)) redraw(); });
        }
        // No photo has come in: the words wait for another try.
        if (own && !first && wishOf(kind, who) === own) { setPhotoWish(closet(), who, kind, ''); if (asking === 'ask') asking = ''; kit.saveQuietly(); }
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
        const made = create(look.owner ? { key: look.owner, name: look.ownerName } : null, { kind: 'nails', name: nameOf(look, 'nails'), from: look.id, pieces: copies(look, 'nails'), ...(look.shared ? { shared: look.shared } : {}) });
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
    /** `on`: this person has it too, the others keep it. The last one gone, it is common again. */
    function share(look, person, on) {
        const rest = ownersOf(look).filter(({ key }) => !ownsOutfit(person, { owner: key })), [first, ...others] = on ? [...rest, { key: person.key, name: person.name }] : rest;
        look.owner = first?.key || ''; look.ownerName = first?.name || '';
        if (others.length) look.shared = others; else delete look.shared;
    }
    /** A hairstyle that is only a photo so far may be pinned too: it begins to work as soon as it is described. */
    function pin(outfit, look, on) {
        const pins = { ...(outfit.paint || {}) };
        for (const [slot, id] of Object.entries(pins)) if (id === look.id) delete pins[slot];
        const slots = slotsOf(look);
        if (on) for (const slot of slots.length ? slots : partOf(look) === 'hair' ? ['hair'] : []) pins[slot] = look.id;
        if (Object.keys(pins).length) outfit.paint = pins; else delete outfit.paint;
    }
    /** One press on a thing of the bag: into the look or out of it. */
    function toggleThing(look, thing) {
        const live = look && get(look.id), lying = live?.pieces.find(piece => thingKey(piece) === thing.key);
        if (!lying) { layOut(look, [thing]); return; }
        // A thing that comes back with one more press needs no other way back, unless a note goes with it.
        undo = lying.how ? { id: live.id, pieces: live.pieces, gone: lying, at: live.pieces.indexOf(lying), prev: null } : null;
        live.pieces = live.pieces.filter(piece => piece !== lying); if (item === lying.id) item = ''; keepThings(closet(), [lying], live.createdAt);
        const moved = rehome(live); kit.save(); say('Убрано: ' + thing.piece.label.toLowerCase() + '. В косметичке осталось.' + moved);
    }
    /** Things of the bag put before the hero. Without a look a new one begins with them. */
    function layOut(look, things) {
        const kind = look ? partOf(look) : part, fresh = things.filter(thing => !hasThing(look && get(look.id), thing.key)).flatMap(({ piece: { how, ...piece } }) => normalizeLook({ id: 'new', kind, pieces: [{ ...piece, id: undefined }] }).pieces);
        if (!fresh.length) { redraw(); return; }
        let live = look && get(look.id); const replaced = [];
        const former = live?.pieces;
        if (!live) { live = create(view?.who()); born = live.id; bare = false; }
        for (const piece of fresh) {
            // Shades of eyeshadow are worn together. A second lipstick takes the place of the first.
            const place = cosmeticOf(piece) === 'shadow' ? '' : placeOf(piece), out = place ? live.pieces.filter(old => old.slot === piece.slot && placeOf(old) === place) : [];
            live.pieces = out.length ? addThings(live.pieces, [piece]) : [...live.pieces, piece]; replaced.push(...out);
        }
        undo = replaced.length ? { id: live.id, pieces: former || [] } : null;
        keepThings(closet(), replaced, live.createdAt); landed = fresh.at(-1).id; if (unnamed(live)) live.name = fresh[0].label;
        kit.save(); say(fresh.map(piece => piece.label).join(', ') + ': теперь в «' + live.name + '».' + (replaced.length ? ' Вместо: ' + replaced.map(old => old.label.toLowerCase()).join(', ') + '.' : ''));
    }
    /** One thing of a look, from the list of what is worn. The last one takes the card with it. Cosmetics stay in the bag. */
    async function lose(id, pieceId) {
        const look = get(id), gone = look?.pieces.find(piece => piece.id === pieceId);
        if (!gone) return;
        if (look.pieces.length < 2) { await remove(id); return; }
        look.pieces = look.pieces.filter(piece => piece.id !== pieceId); if (undo?.id === id) undo = null;
        const kept = keepThings(closet(), [gone], look.createdAt).length > 0, moved = rehome(look);
        kit.save(); say('«' + gone.label + '»: удалено из «' + look.name + '».' + (kept ? ' В косметичке осталось.' : '') + moved);
    }
    async function remove(id, whole = false) {
        const look = get(id);
        if (!look) return;
        jobs.get(id)?.controller.abort(); queue.delete(id); arrived.delete(id);
        for (const outfit of pinnedTo(look)) pin(outfit, look, false);
        closet().looks = looks().filter(other => other.id !== id);
        if (chosen === id) chosen = '';
        if (undo?.id === id) undo = null;
        // The cosmetics do not vanish with the look. Of a category that goes itself nothing stays.
        const hidden = new Set(closet().bagOff), kept = whole ? [] : keepThings(closet(), look.pieces.filter(piece => !hidden.has(thingKey(piece))), look.createdAt); closet().bagOff = closet().bagOff.filter(key => findThing(closet(), key)); orphans = kept.length ? { name: look.name, kind: partOf(look), keys: kept } : null;
        kit.save();
        const left = (await Promise.allSettled(outfitFiles(look).map(dropFile))).some(result => result.status === 'rejected');
        say(left ? 'Со столика убрано, но файл картинки остался на диске.' : '«' + look.name + '» убран со столика.' + (kept.length ? ' Вещи из него остались: ' + kept.length + '.' : ''));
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
        const files = looks().filter(one => one.kind === id).map(look => remove(look.id, true)); closet().bag = closet().bag.filter(piece => piece.slot !== id); if (!undo && !orphans) bag.sweep();
        closet().shelves = closet().shelves.filter(other => other.id !== id);
        dropShelfWishes(closet(), id);
        if (part === id) toShelf('makeup');
        kit.save(); await Promise.all(files); say('Категория «' + shelf.name + '» удалена.');
    }
    // «Ракурс» of a hairstyle chosen by hand, look → frame. '' is «Авто»: the length of the hair decides. Forgotten with the page.
    const hairViews = new Map(), hairView = (person, look) => (person?.key || '') + '\n' + look.id; // one card may belong to two heroes
    const portrait = (who, id, behind = false, view = '') => job(id, 'Готовлю промпт', async signal => {
        const library = await kit.readLibrary(), entry = library.personas?.[who.card || who.key] || library.characters?.[who.card || who.key];
        if (!entry) throw new Error('Для портрета нужна внешность: добавь ' + who.name + ' в библиотеку.');
        if (!get(id)?.pieces.length) throw new Error('Пока пусто: рисовать нечего.');
        if (russian(get(id)).length) await kit.translate(russian(get(id)), signal);
        const look = get(id);
        if (!look) return;
        const hands = partOf(look) === 'nails', drawnWith = look.pieces.map(({ slot, text, how }) => ({ slot, text, how })), near = onlyFace(english(look)), mini = miniForArtist(closet(), hands ? 'nails' : 'looks'), onStep = kit.drawingSteps(id, behind ? 'Рисую вид со спины' : hands ? 'Рисую маникюр' : 'Рисую портрет');
        const source = await kit.drawImage(tryOnPrompt({ entry, outfit: { partial: false }, pieces: english(look), behind, near, view }), signal,
            // The photo of the person is not sent with the hands: the face on it would come back.
            { ...(behind ? { behind: true, name: who.name, names: [who.name, ...who.aliases], outfit: '', off: [] } : hands ? { name: 'hands', names: ['hands'], outfit: '', off: [], negative: NAILS_NEGATIVE } : { name: who.name, names: [who.name, ...who.aliases], outfit: '', off: [], ...(near ? { near } : {}) }), ...(mini ? { mini } : {}) }, onStep,
            // A tall picture of a face alone is filled up with the neck.
            near ? '1:1' : undefined);
        onStep('save');
        const path = await kit.keepDrawn(source), live = get(id), key = behind ? fromBehind(who.key) : who.key;
        if (!live) { await kit.dropImage(path); return; }
        const old = live.tryOns[key];
        live.tryOns[key] = path; painted.set(path, drawnWith); if (chosen === id) { shown = behind ? 'back' : 'portrait'; turned = behind; }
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
            const said = making && chosen === look.id ? side.querySelector('.spv-caption') : null; if (said) said.textContent = caption(who(), look);
            for (const node of host.querySelectorAll('[data-sketch="' + CSS.escape(look.id) + '"]')) node.querySelector('.spv-kit')?.replaceWith(thingsFigure(look.pieces));
            for (const piece of look.pieces) { const node = byKey('thing-' + piece.id); if (!node) continue; node.querySelector('.spv-pic')?.remove(); node.prepend(thingFace(node, look, piece, who())); node.querySelector('.spv-thing-name').textContent = piece.label; node.querySelector('.spv-how')?.remove(); if (piece.how) el('span', 'spv-how', piece.how, node).lang = 'ru'; }
        }

        /** The mirror with its bulbs. `warm`: how many pairs of them glow already, from below. */
        function drawFrame(parent, lit, fresh, warm = 0) {
            const frame = el('div', 'spv-mirror' + (lit ? ' is-lit' : '') + (fresh ? ' is-new' : ''), '', parent);
            for (let n = 0; n < 10; n++) { const bulb = el('span', 'spv-bulb' + (n % 5 >= 5 - warm ? ' is-warm' : ''), '', frame); bulb.style.setProperty('--n', n); bulb.setAttribute('aria-hidden', 'true'); }
            return el('div', 'spv-glass', '', frame);
        }
        function drawMirror(person, look) {
            side.replaceChildren();
            if (person) drawNow(person);
            const lit = Boolean(person && look && isOn(person, look)), fresh = lit && litNow === false;
            litNow = lit;
            // Above the mirror: it turns everything below.
            const back = Boolean(look) && turned && sided(look);
            if (look && sided(look)) kit.sideSwitch(side, back, value => { turned = value; shown = ''; item = ''; open = true; render(); }, 'look-side');
            const glass = drawFrame(side, lit, fresh);
            const hands = Boolean(look) && partOf(look) === 'nails';
            const all = lookPictures(look, person, closet().outfits), drawn = back ? all.back : all.portrait;
            const views = (back ? [['photo-back', 'Референс', all.photoBack], ['back', 'Рисунок', drawn]] : [['photo', 'Референс', all.photo], ['portrait', hands ? 'Рисунок' : 'Портрет', drawn], ['tryon', 'Примерка', all.tryon], ['other', hands ? 'Рисунок' : otherName(look, all.other, roster(), 'Портрет'), all.other]]).filter(([, , src]) => src);
            const now = views.find(([id]) => id === shown) || views.find(([, , src]) => src === all.hung) || (back ? views.at(-1) : views[0]);
            if (look) glass.dataset.sketch = look.id;
            glass.classList.toggle('is-whole', Boolean(look) && ['hair', 'nails'].includes(partOf(look)));
            if (now) {
                face(glass, look, now[2], look.name + ': ' + now[1].replace(/^./u, first => first.toLowerCase()));
                if (now[0] === 'other' && !hands) el('span', 'spv-caption', now[1], glass);
                zoomable(glass, look.name, () => views.map(([, label, src]) => ({ src, label: look.name + ' · ' + label.replace(/^./u, first => first.toLowerCase()) })), now[2], { key: 'zoom-look' });
            } else if (back) { glass.classList.add('is-back'); glass.append(icon('comb')); el('span', '', 'Сзади картинки ещё нет', glass); }
            else if (look) face(glass, look, ''); else glass.append(icon(wordsOf(part).icon));
            if (look) busyNote(glass, look.id);
            if (views.length > 1) leafButton(glass, views, now, id => { shown = id; render(); byKey('leaf-look')?.focus({ preventScroll: true }); }, 'leaf-look');
            if (!look || !person) return;
            const acts = drawActs(side, person, look, lit, drawn, back);
            coverSwitch(side, acts, look, all, hands);
        }
        /**
         * What the card of the look shows on the shelf: one button beside the mirror, every press puts the next picture there.
         * It used to lie at the bottom of «⋯», where nobody found it.
         */
        function coverSwitch(side, acts, look, all, hands) {
            const covers = [['photo', 'Референс', all.photo], ['portrait', hands ? 'Рисунок' : 'Портрет', all.portrait], ['back', 'Вид сзади', all.back], ['tryon', 'Примерка', all.tryon], ['photo-back', 'Фото сзади', all.photoBack]].filter(([, , src]) => src);
            // One file under two names is one picture: else a press would put the same one back and seem dead.
            covers.splice(0, covers.length, ...covers.filter(([, , src], index) => covers.findIndex(other => other[2] === src) === index));
            if (covers.length < 2) return;
            const at = covers.findIndex(([, , src]) => src === all.hung), [id, name, src] = covers[Math.max(at, 0)], [next, nextName] = covers[(Math.max(at, 0) + 1) % covers.length];
            const button = el('button', 'spv-cover' + (flipped === look.id ? ' is-flipped' : ''), '');
            flipped = '';
            button.type = 'button'; button.dataset.key = 'look-cover'; button.dataset.cover = id;
            button.title = 'Нажми, и на карточке будет: ' + nextName.toLowerCase();
            button.setAttribute('aria-label', 'На карточке: ' + name.toLowerCase() + '. Нажми, чтобы поставить: ' + nextName.toLowerCase());
            const thumb = el('span', 'spv-cover-thumb', '', button), picture = el('img', '', '', thumb);
            picture.src = src; picture.alt = ''; picture.decoding = 'async';
            const words = el('span', 'spv-cover-words', '', button);
            el('small', '', 'На карточке', words); el('b', '', name, words);
            button.append(icon('swap'));
            button.addEventListener('click', () => {
                const live = get(look.id); if (!live) return;
                if (next === 'photo') delete live.cover; else live.cover = next;
                shown = ''; flipped = look.id; kit.save();
                byKey('look-cover')?.focus({ preventScroll: true });
                say('На карточке теперь ' + nextName.toLowerCase() + '.' + (next !== 'photo' && all.photo ? ' Референс остался.' : ''));
            });
            // Right under the mirror: on a phone the grid puts it beside the mirror.
            const mirror = side.querySelector(':scope > .spv-mirror');
            side.insertBefore(button, mirror ? mirror.nextSibling : acts);
        }
        /** What is done with the whole look: put on in this chat, drawn. */
        function drawActs(parent, person, look, lit, drawn, back = false) {
            const acts = el('div', 'spv-acts', '', parent), words = wordsFor(look), hands = partOf(look) === 'nails';
            if (!look.pieces.length) return acts;
            if (lit) control(acts, words.off, () => { const { sources } = faceNow(person); void wash(person, slotsOf(look).filter(slot => sources[slot].look === look)); }, { glyph: words.off_icon, className: 'is-main', key: 'put' });
            else control(acts, words.on, async () => { if (await put(person, Object.fromEntries(slotsOf(look).map(slot => [slot, look.id])))) say(person.name + ': теперь «' + look.name + '», с любой одеждой.'); }, { glyph: words.icon, className: 'is-main', key: 'put', title: 'В этом чате, поверх любой одежды' });
            if (!person.inLibrary) control(acts, 'Добавить в библиотеку', () => void kit.openLibrary().then(load), { key: 'to-library', title: 'Для портрета нужна внешность персонажа' });
            else {
                const paint = control(acts, back ? drawn ? 'Со спины заново' : 'Нарисовать со спины' : 'Нарисовать', () => {}, { glyph: 'brush', key: back ? 'portrait-back' : 'portrait', title: back ? 'Коса, пучок и длина лучше видны сзади. Портрет останется. Тратит одну генерацию' : hands ? 'Только руки, крупно, без лица. Тратит одну генерацию' : 'Как ' + person.name + ' выглядит с ' + words.drawn.slice(2) + '. Тратит одну генерацию' });
                // Hair down to the tailbone is cut by a portrait: the player may step back or come nearer. «Авто» is drawn as the pill says it.
                const auto = partOf(look) === 'hair' ? hairFrame(hairLength(english(look), { floor: 'floor-length hair', long: 'long hair' }[person.hairCard] || '')) : '';
                askTwice(paint, 'Нарисовать 1 картинку?', () => void portrait(person, look.id, back, hairViews.get(hairView(person, look)) || auto)); paint.disabled = jobs.has(look.id);
                if (partOf(look) === 'hair') {
                    parent.insertBefore(createViewPill(document, { value: hairViews.get(hairView(person, look)) || '', auto: { frame: auto, why: autoReason(auto, true) }, key: 'hair-view', pick: value => { if (value) hairViews.set(hairView(person, look), value); else hairViews.delete(hairView(person, look)); render(); } }), acts);
                }
                // A face in the style spoils a manicure at once, so there the style is always named.
                kit.miniStyles.line(parent, hands ? 'nails' : 'looks', { always: hands });
            }
            return acts;
        }
        /** Whose face it is, or that the things have changed since the portrait was drawn. */
        const caption = (person, look) => { const src = lookPictures(look, person, closet().outfits).portrait, before = src && painted.get(src); return before && listed(before) !== listed(look.pieces) ? 'До правок' : person?.name || 'Герой'; };
        /** The hero before the mirror, and on the table what is chosen for them. */
        function drawSeat(person, look) {
            side.replaceChildren();
            const seat = el('div', 'spv-seat' + (seated ? ' is-new' : ''), '', side), lit = Boolean(person && look && isOn(person, look)), fresh = lit && litNow === false; litNow = lit; seated = false;
            const glass = drawFrame(seat, lit, fresh, look?.pieces.length || 0), name = person?.name || 'Герой', all = lookPictures(look, person, closet().outfits), hero = person ? kit.portraitOf(person) : '', src = all.portrait || hero;
            const letter = () => el('span', 'spv-letter', [...name][0].toUpperCase());
            if (src) {
                const shot = picture(glass, src, all.portrait ? name + ': ' + look.name : name); glass.classList.toggle('is-hero', !all.portrait);
                if (!all.portrait) shot.addEventListener('error', () => { glass.querySelector('.spw-lost')?.replaceWith(letter()); glass.querySelector('.spw-zoom')?.remove(); }, { once: true });
                const views = [[all.portrait, 'портрет'], [all.photo, 'референс'], [hero, name]].filter(([one]) => one).map(([one, label]) => ({ src: one, label: (look ? look.name + ' · ' : '') + label }));
                zoomable(glass, name, () => views, src, { key: 'zoom-look' });
            } else glass.append(letter());
            if (all.portrait && !painted.has(all.portrait)) painted.set(all.portrait, look.pieces.map(({ slot, text, how }) => ({ slot, text, how })));
            el('span', 'spv-caption', caption(person, look), glass);
            if (look) busyNote(glass, look.id);
            const top = el('div', 'spv-top', '', seat);
            if (!look?.pieces.length) el('p', 'spv-top-none', 'Пока пусто. Нажми на вещь, и она встанет сюда.', top);
            else {
                const cells = el('div', 'spv-cells', '', top); cells.dataset.scroll = 'seat'; cells.setAttribute('role', 'group'); cells.setAttribute('aria-label', wordsFor(look).inside);
                for (const piece of look.pieces) drawCell(cells, look, piece, true);
            }
            if (look && person) drawActs(seat, person, look, lit, all.portrait);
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
            if (shelf) { const gone = control(acts, 'Удалить категорию', () => askDelete(gone, { title: 'Удалить «' + shelf.name + '»?', note: count ? 'Вместе с ней пропадут её карточки: ' + count + '.' : 'Карточек в ней нет.', run: () => void removeShelf(shelf.id) }), { glyph: 'bin', className: 'is-danger', key: 'shelf-remove' }); }
        }

        /** Everything that makes a new card except the photo: the photo is taken by the first card of the shelf. */
        function drawAdd(person) {
            const words = wordsOf(part), own = isOwnSlot(part), box = el('div', 'spv-add', '', table), row = el('div', 'spw-actions', '', box); adds = [];
            const toggle = (name, label, glyph, note) => adds.push({ name, label, glyph, note, key: 'add-' + name });
            const foreign = person ? looks().filter(look => partOf(look) === part && look.owner && !ownsOutfit(person, look) && look.pieces.length) : [];
            const worn = part === 'hair' || own ? [] : takeable(person, part), mixed = part === 'nails' ? mine(person, 'makeup').filter(look => ready(look, ['nails']).length) : [], said = everyPhotoWish(closet(), person, part).trim(), old = said ? '' : commonPhotoWish(closet(), part);
            if (!bagged(part)) adds.push({ label: 'Собрать самой', note: 'Пустая карточка, без модели', glyph: 'pencil', key: 'wish-hand', run: () => { asking = ''; create(person); item = 'new'; kit.save(); byKey('new-label')?.focus({ preventScroll: true }); byKey('new-label')?.scrollIntoView({ block: 'center' }); } });
            if (worn.length) toggle('outfits', 'С образа', 'hanger', 'Уже прочитано с фото одежды: ' + worn.length); else if (asking === 'outfits') asking = '';
            if (mixed.length) toggle('mixed', 'Из мейка', 'lipstick', 'Мейки, где уже есть ногти: ' + mixed.length); else if (asking === 'mixed') asking = '';
            if (foreign.length) toggle('others', 'От другого героя', 'mirror', 'Одна карточка на нескольких: ' + foreign.length); else if (asking === 'others') asking = '';
            toggle('ask', 'С фото и пожеланием', 'camera', 'Слова уйдут только с этим фото');
            toggle('every', 'Пожелание ко всем новым', 'pencil', 'Уйдёт с каждым новым фото этого героя');
            if (queue.size) control(row, 'Остановить очередь: ' + queue.size, () => { queue.clear(); redraw(); say('Остальные фото не разбираю. Они остались на столике.'); }, { className: 'is-quiet', key: 'queue-stop' });
            if (asking === 'ask' || asking === 'every') {
                const shelf = part, every = asking === 'every', acts = el('div', 'spw-actions'), key = every ? 'photos-every' : 'photos-ask';
                wishField(box, every ? 'Что брать со всех новых фото, а что нет' + (person ? '. Герой: ' + person.name : '') : 'Что взять с фото, которое сейчас выберешь, а что нет', key, every ? everyPhotoWish(closet(), person, shelf) : wishOf(shelf, person), value => (every ? setEveryPhotoWish : setPhotoWish)(closet(), person, shelf, value));
                el('p', 'spw-hint', every ? 'Уйдёт с каждым новым фото' + (person ? ' этого героя' : '') + ', пока не уберёшь. То, что уже на полке, не меняется.' : 'Запишется в карточку выбранного фото, а если выберешь несколько, то каждого из них. С другими фото не уйдёт.', box);
                box.append(acts);
                if (!every) control(acts, 'Выбрать фото', () => kit.pickFiles({ multiple: true }, files => void fromPhotos(person, files, wishOf(shelf, person))), { glyph: 'camera', className: 'is-main', key: 'ask-pick' });
                control(acts, every ? 'Готово' : 'Закрыть', () => { asking = ''; render(); }, { className: every ? '' : 'is-quiet', key: 'ask-done' });
            } else if (said) {
                const line = el('div', 'spv-gone is-tall', '', box);
                el('span', 'spv-said', 'Ко всем новым фото' + (person ? ' (' + person.name + ')' : '') + ': «' + said + '»', line).lang = 'ru';
                control(line, 'Изменить', () => { asking = 'every'; render(); byKey('photos-every')?.focus({ preventScroll: true }); }, { glyph: 'pencil', className: 'is-quiet', key: 'said-edit' });
                control(line, 'Убрать', () => { setEveryPhotoWish(closet(), person, part, ''); kit.save(); say('Пожелание убрано. С новыми фото оно не уйдёт.'); render(); }, { glyph: 'cross', className: 'is-quiet', key: 'said-drop' });
            }
            const left = asking ? '' : wishOf(part, person).trim();
            if (left) {
                // Written and not sent with any photo, or kept from the version where it went with every one: it must not lie unseen.
                const line = el('div', 'spv-gone is-tall', '', box), shelf = part;
                el('span', 'spv-said', 'Пожелание ждёт фото: «' + left + '»', line).lang = 'ru';
                control(line, 'Выбрать фото', () => { asking = 'ask'; render(); byKey('photos-ask')?.scrollIntoView({ block: 'nearest' }); byKey('ask-pick')?.focus({ preventScroll: true }); }, { glyph: 'camera', className: 'is-quiet', key: 'left-pick' });
                control(line, 'Ко всем новым', () => { setEveryPhotoWish(closet(), person, shelf, wordsForPhoto(closet(), person, shelf, left)); setPhotoWish(closet(), person, shelf, ''); kit.save(); say('Уйдёт с каждым новым фото, пока не уберёшь.'); render(); }, { className: 'is-quiet', key: 'left-every' });
                control(line, 'Убрать', () => { setPhotoWish(closet(), person, shelf, ''); kit.save(); say('Пожелание убрано.'); render(); }, { glyph: 'cross', className: 'is-quiet', key: 'left-drop' });
            }
            if (old && !asking) {
                const gone = el('div', 'spv-gone is-tall', '', box);
                el('span', '', 'Раньше это пожелание шло со всеми фото у всех героев: «' + old + '». Теперь само никуда не уходит. Если оно было к одному фото, убери его здесь и напиши у самой карточки.', gone).lang = 'ru';
                control(gone, 'Убрать', () => { dropCommonPhotoWish(closet(), part); kit.save(); render(); }, { key: 'old-wish-drop' });
                control(gone, 'Ко всем новым' + (person ? ': ' + person.name : ''), () => { setEveryPhotoWish(closet(), person, part, old); dropCommonPhotoWish(closet(), part); kit.save(); say('Уйдёт со всеми новыми фото' + (person ? ', герой: ' + person.name : '') + '.'); render(); }, { className: 'is-quiet', key: 'old-wish-keep' });
            }
            if (!row.childElementCount) row.remove();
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
            } else if (asking === 'others') {
                el('p', 'spw-hint', 'Нажми, и карточка появится и у героя ' + person.name + '. Она одна на всех: поправишь здесь, поменяется у каждого.', box);
                const strip = el('div', 'spw-strip-row', '', box); strip.dataset.scroll = 'others'; strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', words.others);
                for (const look of foreign) { const chip = miniLook(strip, look, null, 'other-' + look.id, () => { const live = get(look.id); if (!live) return; share(live, person, true); choose(live.id); asking = ''; kit.save(); say('«' + live.name + '» теперь и у героя ' + person.name + '.'); }); el('small', 'spv-of', ownersOf(look).map(one => one.name).filter(Boolean).join(', '), chip.children[1]); }
            } else if (asking === 'mixed') {
                el('p', 'spw-hint', 'В этих мейках уже есть ногти. Сделаю для них отдельную карточку, а сам мейк не изменится.', box);
                const strip = el('div', 'spw-strip-row', '', box); strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Взять ногти из мейка');
                for (const look of mixed) miniLook(strip, look, person, 'nails-' + look.id, () => { const made = takeNails(get(look.id)); choose(made.id); render(); });
            }
            if (['outfits', 'others', 'mixed'].includes(asking)) control(el('div', 'spw-actions', '', box), 'Готово', () => { asking = ''; render(); }, { key: 'add-close' });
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
            const pocket = el('span', 'spv-small', '', photo); pocket.append(icon('plus')); el('strong', '', 'Добавить', pocket); el('small', '', 'С фото, словами…', pocket);
            photo.setAttribute('aria-haspopup', 'dialog');
            const pickOne = name => () => { asking = name; render(); const form = host.querySelector('.spv-add'); form?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); form?.querySelector('textarea,button')?.focus({ preventScroll: true }); };
            photo.addEventListener('click', () => openMenu(photo, words.fresh, [
                { label: 'С фото', note: 'Можно сразу несколько', glyph: 'camera', key: 'add-files', run: () => kit.pickFiles({ multiple: true }, files => void fromPhotos(person, files)) },
                { label: 'Словами', note: 'Опиши, а модель придумает', glyph: 'words', key: 'add-words', run: pickOne('words') },
                ...adds.map(one => ({ ...one, run: one.run || pickOne(one.name) })),
            ]));
            for (const one of list) {
                const card = el('button', 'spv-card', '', shelf), pins = pinnedTo(one).length; card.type = 'button'; card.dataset.key = 'look-' + one.id;
                card.setAttribute('aria-pressed', String(one === look));
                const small = el('span', 'spv-small', '', card); small.dataset.sketch = one.id; face(small, one, pictureOf(one, person));
                if (person && isOn(person, one, sources)) el('span', 'spw-worn', wordsFor(one).worn, small);
                el('strong', '', one.name, card);
                el('small', '', jobs.has(one.id) ? 'готовлю…' : queue.has(one.id) ? 'в очереди' : what(one) + (pins ? ' · ' + plural(pins, 'образ', 'образа', 'образов') : ''), card);
                // On a phone the mirror is above the shelf, and the buttons for what is chosen are under the mirror.
                card.addEventListener('click', () => { if (chosen !== one.id) { choose(one.id); render(); } rise(room); });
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
            if (!back) for (const piece of look.pieces) drawCell(cells, look, piece);
            const more = el('button', 'spv-cell is-add', '', cells); more.type = 'button'; more.dataset.key = 'thing-new'; more.append(icon('plus')); el('span', 'spv-thing-name', 'Положить своё', more);
            more.setAttribute('aria-expanded', String(item === 'new')); more.addEventListener('click', () => { item = item === 'new' ? '' : 'new'; render(); if (item) byKey('new-label')?.focus({ preventScroll: true }); });
            if (arrived.has(look.id)) drawArrived(tray, look);
            if (!back) { if (item === 'new') drawNew(tray, look); else drawOpened(tray, look); drawSteps(tray, look); }
            const front = el('button', 'spv-front', '', drawer); front.type = 'button'; front.dataset.key = 'drawer'; front.setAttribute('aria-expanded', String(open)); front.title = open ? 'Задвинуть ящик' : 'Выдвинуть ящик';
            const plate = el('span', 'spv-plate', '', front); el('strong', '', words.inside, plate); el('small', '', look.pieces.length ? words.whole ? look.pieces.map(piece => piece.label).join(', ') : plural(look.pieces.length, ...words.things) : 'пусто', plate);
            el('span', 'spv-knob', '', front).setAttribute('aria-hidden', 'true');
            // Not drawn anew: the same drawer has to slide.
            front.addEventListener('click', () => { open = !open; drawer.classList.toggle('is-open', open); slide.inert = !open; front.setAttribute('aria-expanded', String(open)); front.title = open ? 'Задвинуть ящик' : 'Выдвинуть ящик'; });
        }
        /** One thing of a look: a press opens its words. `near`: it stands before the mirror, the cross is always there. */
        function drawCell(parent, look, piece, near = false) {
            const spot = el('div', 'spv-spot' + (near && landed === piece.id ? ' is-new' : ''), '', parent), cell = el('button', 'spv-cell', '', spot); cell.type = 'button'; cell.dataset.key = 'thing-' + piece.id;
            thingFace(cell, look, piece, who());
            el('span', 'spv-thing-name', piece.label, cell).lang = 'ru'; if (piece.how) el('span', 'spv-how', piece.how, cell).lang = 'ru'; cell.setAttribute('aria-expanded', String(item === piece.id)); cell.title = near ? 'Написать примечание, поправить' : 'Посмотреть и поправить';
            cell.addEventListener('click', () => { item = item === piece.id ? '' : piece.id; if (near && item) called = 'opened'; render(); });
            if (jobs.has(look.id) || !near && (item !== piece.id || look.pieces.length < 2)) return;
            control(spot, 'Убрать только это: ' + piece.label, () => takeOut(look, piece), { glyph: 'cross', iconOnly: true, className: 'spv-out', key: near ? 'out-' + piece.id : 'cell-drop', title: 'Убрать только это' });
        }
        /** What is opened: one thing or another look to take from. */
        function drawOpened(parent, look) {
            if (item === 'from') return drawFrom(parent, look);
            const piece = look.pieces.find(one => one.id === item);
            if (piece) drawThing(parent, look, piece);
        }
        /** What the model and other cards may do with the whole list. `near`: before the mirror, where the bag takes photos itself. `brief`: only what a card without its list needs. */
        function drawSteps(parent, look, { near = false, brief = false } = {}) {
            const steps = el('div', 'spw-actions', '', parent), words = wordsFor(look), busy = jobs.has(look.id);
            if (undo?.id === look.id && !undo.gone && !busy) control(steps, words.undo, () => { const live = get(look.id); live.pieces = withLiveBacks(undo.pieces, live.pieces); undo = null; const moved = rehome(live); kit.save(); say(wordsFor(live).undone + moved); }, { className: 'is-quiet', key: 'undo-look' });
            if (!look.pieces.length && !busy && !queue.has(look.id)) {
                if (referenceOf(look)) control(steps, 'Посмотреть на фото', () => void describe(look.id), { glyph: 'eye', className: 'is-main', key: 'look-again' });
                else if (look.wish) control(steps, 'Придумать ещё раз', () => void invent(look.id), { glyph: 'pencil', className: 'is-main', key: 'look-again' });
            }
            if (!brief && look.pieces.length && !busy && !queue.has(look.id) && !arrived.has(look.id)) {
                // The whole description once more, as an outfit has it. It stands in sight and not behind the pencil.
                if (referenceOf(look)) control(steps, 'Посмотреть на фото заново', () => void describe(look.id), { glyph: 'eye', key: 'look-anew', title: 'Модель опишет всё заново. Один запрос, прежнее можно вернуть' });
                if (look.wish) control(steps, 'Придумать заново', () => void invent(look.id), { glyph: 'pencil', key: 'wish-anew', title: 'По твоим словам: «' + look.wish + '». Один запрос, прежнее можно вернуть' });
                if (!near) control(steps, 'Добавить с другого фото', () => { const kind = partOf(look), person = who(); kit.pickFiles({}, ([file]) => { if (file) void moreFromPhoto(look.id, file, wordsForPhoto(closet(), person, kind)); }); }, { glyph: 'camera', key: 'more-photo', title: 'Один запрос к модели. Она покажет список, а ты отметишь, что взять' });
                if (!near && looks().some(other => other !== look && partOf(other) === partOf(look) && other.pieces.length)) control(steps, words.other, () => { item = item === 'from' ? '' : 'from'; render(); }, { glyph: 'plus', key: 'more-look', title: 'Без запроса к модели' }).setAttribute('aria-expanded', String(item === 'from'));
            }
            if (!steps.childElementCount) steps.remove();
        }
        /** The inside of a ready look in one glance. A press on a thing seats the hero before the mirror with this look. */
        function drawInside(person, look) {
            const box = el('div', 'spv-inside', '', table), row = el('div', 'spv-bits', '', box), change = id => { sitDown(look.id); item = id; if (id) called = 'opened'; render(); toTop(id); };
            row.setAttribute('role', 'group'); row.setAttribute('aria-label', wordsFor(look).inside);
            for (const piece of look.pieces) {
                const bit = el('button', 'spv-bit', '', row); bit.type = 'button'; bit.dataset.key = 'thing-' + piece.id; bit.title = 'Поправить у зеркала';
                thingFace(bit, look, piece, person);
                el('span', 'spv-thing-name', piece.label, bit).lang = 'ru'; if (piece.how) el('span', 'spv-how', piece.how, bit).lang = 'ru';
                bit.addEventListener('click', () => change(piece.id));
            }
            if (arrived.has(look.id)) drawArrived(box, look);
            drawSteps(box, look, { brief: true });
            if (!look.pieces.length && !jobs.has(look.id) && !queue.has(look.id)) control(el('div', 'spw-actions', '', box), 'Собрать вручную', () => change(''), { glyph: 'pencil', key: 'look-fix', title: person ? person.name + ' сядет перед зеркалом с этим набором' : '' });
        }
        /** The right side while the hero sits before the mirror: the name, the opened thing, the bag. */
        function drawMaking(person, look) {
            const head = el('div', 'spv-making', '', table), words = wordsOf(part);
            el('h3', '', (person?.name || 'Герой') + ' перед зеркалом', head);
            if (!look) el('p', 'spw-hint', 'Выбирай вещи из косметички. К каждой можно написать примечание, а потом накрасить и нарисовать портрет.', head);
            else {
                const row = el('div', 'spv-naming', '', head), name = fieldOf(row, 'Название', el('input'), 'look-name', look.name); name.type = 'text'; name.placeholder = words.fresh;
                name.addEventListener('change', () => { const live = get(look.id), next = name.value.replace(/\s+/g, ' ').trim() || words.fresh; if (live && next !== live.name) { live.name = next; kit.saveQuietly(); } });
                control(row, 'Готово', () => { const { id } = look; standUp(); if (get(id)) choose(id); render(); toTop('look-' + id); if (get(id)) say('«' + get(id).name + '» на полке готовых.'); }, { glyph: 'check', key: 'make-done', title: 'Вернуться к готовым. Всё уже сохранено' });
                drawGone(look);
                const opened = el('div', 'spv-opened', '', table); if (arrived.has(look.id)) drawArrived(opened, look); drawPhotoWish(opened, look); drawOpened(opened, look); drawSteps(opened, look, { near: true });
                if (!opened.childElementCount) opened.remove();
            }
            bag.draw(table, look);
        }
        const toTop = key => { room.scrollTop = table.scrollTop = 0; byKey(key)?.focus({ preventScroll: true }); byKey(key)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
        const fieldOf = (parent, label, node, key, value) => { const wrap = el('label', 'spw-field', '', parent); el('span', '', label, wrap); wrap.append(node); node.dataset.key = key; node.value = value; return node; };
        /** What another photo has: a tick at every thing, and what it takes the place of. */
        function drawArrived(parent, look) {
            const waiting = arrived.get(look.id), rows = newcomers(look.pieces, waiting.found), box = el('div', 'spv-edit spv-arrived', '', parent), list = el('div', 'spv-arrived-list', '', box);
            box.prepend(el('h3', '', waiting.from));
            if (!rows.length) { arrived.delete(look.id); box.remove(); return; }
            let go;
            const count = () => { const n = rows.filter(row => waiting.picked.has(row.piece.id)).length; go.disabled = !n; go.querySelector('span').textContent = n ? 'Взять: ' + n : 'Отметь, что взять'; };
            for (const { piece, replaces } of rows) {
                const row = el('label', 'spv-arrived-row', '', list), tick = el('input', '', '', row); tick.type = 'checkbox'; tick.checked = waiting.picked.has(piece.id); tick.dataset.key = 'came-' + piece.id;
                bag.face(row, piece); const copy = el('span', '', '', row); el('strong', '', piece.label, copy);
                el('small', '', replaces.length ? 'заменит: ' + replaces.map(old => old.label).join(', ') : 'добавится', copy);
                tick.addEventListener('change', () => { if (tick.checked) waiting.picked.add(piece.id); else waiting.picked.delete(piece.id); count(); });
            }
            const acts = el('div', 'spw-actions', '', box);
            go = control(acts, 'Взять', () => {
                // Only what is seen in the list: the drawer may have got the same thing since then.
                const live = get(look.id), picked = live ? newcomers(live.pieces, waiting.found).map(row => row.piece).filter(piece => waiting.picked.has(piece.id)) : [];
                if (!live || !picked.length) return;
                undo = { id: look.id, pieces: live.pieces }; live.pieces = addThings(live.pieces, picked); keepThings(closet(), undo.pieces.filter(old => !live.pieces.includes(old)), live.createdAt); arrived.delete(look.id); item = '';
                const moved = rehome(live);
                kit.save(); say('Новое: ' + picked.map(piece => piece.label).join(', ') + '.' + moved);
            }, { className: 'is-main', key: 'came-go' });
            control(acts, 'Не надо', () => { arrived.delete(look.id); render(); }, { className: 'is-quiet', key: 'came-no' });
            count();
        }
        function drawFrom(parent, look) {
            const near = new Set(mine(who(), partOf(look))), others = looks().filter(other => partOf(other) === partOf(look) && other.id !== look.id && other.pieces.length).sort((a, b) => near.has(b) - near.has(a) || b.createdAt - a.createdAt), box = el('div', 'spv-edit', '', parent);
            el('h3', '', 'Откуда взять', box);
            const strip = el('div', 'spw-strip-row', '', box); strip.dataset.scroll = 'from'; strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Откуда взять');
            for (const other of others) {
                miniLook(strip, other, who(), 'from-' + other.id, () => { offer(look.id, get(other.id).pieces, 'Из «' + other.name + '»', false); render(); });
            }
            if (!others.length) el('p', 'spw-hint', 'Больше ничего нет.', strip);
            control(el('div', 'spw-actions', '', box), 'Закрыть', () => { item = ''; render(); }, { className: 'is-quiet', key: 'from-close' });
        }
        /** The words for the photo of this very card, in sight under its name: nobody looks for them in a drawer. */
        function drawPhotoWish(parent, look) {
            if (!referenceOf(look)) return;
            const said = look.ask?.trim(), waits = jobs.has(look.id) || queue.has(look.id);
            if (item !== 'ask') {
                const line = el('div', 'spv-own' + (said ? ' is-said' : ''), '', parent);
                control(line, said ? 'Пожелание к этому фото: «' + said + '»' : 'Пожелание к этому фото', () => { item = 'ask'; render(); byKey('ask-text')?.focus({ preventScroll: true }); byKey('ask-text')?.scrollIntoView({ block: 'nearest' }); }, { glyph: 'pencil', className: 'is-quiet spv-ask', key: 'look-ask', title: 'Что взять с этого фото, а что оставить. На другие карточки не действует' });
                if (look.pieces.length && heard.has(look.id) && heard.get(look.id).trim() !== (said || '')) el('p', 'spw-hint', 'Описание пока прежнее: пожелание сработает, когда нажмёшь на него и посмотришь на фото заново.', line);
                return;
            }
            const box = el('div', 'spv-edit', '', parent), shown = el('div', 'spw-actions');
            wishField(box, 'Пожелание только к этому фото', 'ask-text', look.ask || '', value => { const live = get(look.id); if (!live) return; if (!heard.has(look.id)) heard.set(look.id, live.ask || ''); if (value.trim()) live.ask = value; else delete live.ask; });
            el('p', 'spw-hint', look.pieces.length ? 'Описание изменится, когда модель посмотрит на фото заново. Это один запрос, прежнее можно вернуть.' : 'Один запрос к модели.', box);
            box.append(shown);
            control(shown, look.pieces.length ? 'Посмотреть на фото заново' : 'Посмотреть на фото', () => { item = ''; void describe(look.id); }, { glyph: 'eye', className: 'is-main', key: 'ask-go' }).disabled = waits;
            control(shown, 'Закрыть', () => { item = ''; render(); }, { className: 'is-quiet', key: 'ask-close' });
        }
        function drawThing(parent, look, piece) {
            const edit = el('div', 'spv-edit', '', parent), live = () => get(look.id)?.pieces.find(one => one.id === piece.id), noted = hasFar(piece.slot);
            let box = edit;
            if (noted) {
                el('h3', '', piece.label, edit).lang = 'ru';
                const how = fieldOf(edit, 'Примечание только для ' + wordsFor(look).here, el('input'), 'how-' + piece.id, piece.how || ''); how.type = 'text'; how.placeholder = isOwnSlot(piece.slot) ? 'Например: повёрнуто влево' : 'Например: в форме стрелы';
                how.addEventListener('change', () => { const now = live(), next = cleanHow(how.value); if (!now || next === (now.how || '')) return; if (next) now.how = next; else delete now.how; how.value = next; saved(); });
                el('p', 'spw-hint', 'Художник получит вещь вместе с примечанием. Сама вещь в косметичке и в других мейках не изменится.', edit);
                const fold = el('details', 'spw-fold', '', edit), brief = el('summary', '', '', fold); fold.open = aside; brief.dataset.key = 'thing-words'; brief.addEventListener('click', () => { aside = !fold.open; });
                el('strong', '', 'Название и описание', el('span', '', '', brief)); box = el('div', 'spv-edit', '', fold);
            }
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
                const former = thingKey(now); now.text = next; delete now.brief; if (bagged(now.slot)) {
                    bag.rename(former, thingKey(now));
                    if (oneOfEach(get(look.id), thingKey(now))) { if (!live()) item = ''; saved(); say('Такая вещь здесь уже есть, оставила одну.'); queueMicrotask(render); return; }
                }
                text.value = held = next; if (far) far.value = paintHead(next); saved();
            });
            far?.addEventListener('change', () => { const now = live(), next = cleanPaint(far.value.replace(/[|\s]+/g, ' ').trim()); if (!now || next === (now.brief ?? paintHead(now.text))) return; now.brief = next; far.value = next; saved(); });
            el('p', 'spw-hint', 'Художник понимает английский. Русские слова переведутся сами перед первой картинкой.', box);
            const row = el('div', 'spw-actions', '', edit);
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
            now.pieces = now.pieces.filter(one => one.id !== piece.id); item = ''; const kept = keepThings(closet(), [undo.gone], now.createdAt).length > 0;
            const moved = rehome(now); kit.save(); say(moved ? 'Остались только ногти.' + moved : 'Убрано: ' + piece.label.toLowerCase() + '.' + (kept ? ' В косметичке осталось.' : ' Остальное на месте.'));
            byKey('put-back')?.focus({ preventScroll: true });
        }
        function putBack(look) {
            const now = get(look.id), { gone, at, prev } = undo;
            if (!now.pieces.some(one => one.id === gone.id)) now.pieces = [...now.pieces.slice(0, at), gone, ...now.pieces.slice(at)];
            undo = prev; const moved = rehome(now); kit.save(); say('Вернулось: ' + gone.label.toLowerCase() + '.' + moved);
        }
        /** The chosen card by its name, with what is done to the whole of it. While one thing in the drawer is chosen, the bin is about that thing: this is what the hand means. */
        function drawHead(look) {
            const head = el('div', 'spv-head', '', table), more = view?.more || false; el('h3', '', look.name, head);
            const one = open && !bagged(part) && look.pieces.length > 1 && !jobs.has(look.id) && look.pieces.find(piece => piece.id === item);
            if (one) control(head, 'Убрать это', () => takeOut(look, one), { glyph: 'cross', className: 'is-quiet is-danger', key: 'head-drop', title: 'Убрать: ' + one.label });
            binButton(head, 'Удалить «' + look.name + '»', 'look-remove', () => ({ title: 'Удалить «' + (get(look.id)?.name || look.name) + '»?', note: 'Пропадут карточка и её картинка.' + (look.owner && ownersOf(look).length < 2 ? '' : ' Она есть и у других героев, у них пропадёт тоже.') + (bagged(partOf(look)) ? ' Вещи останутся в косметичке.' : ''), run: () => void remove(look.id) }));
            const dots = control(head, 'Что сделать с «' + look.name + '»', () => openMenu(dots, '«' + look.name + '»', [
                bagged(part) && !jobs.has(look.id) && !queue.has(look.id) && { label: look.pieces.length ? 'Изменить состав' : 'Собрать вручную', note: 'У зеркала, из косметички', glyph: 'mirror', key: 'look-fix', run: () => { sitDown(look.id); item = ''; render(); toTop(''); } },
                { label: 'Название и владельцы', note: 'Там же можно сменить фото', glyph: 'pencil', key: 'look-about', run: () => { if (view) view.more = true; render(); byKey('look-name')?.focus({ preventScroll: true }); } },
            ]), { glyph: 'more', iconOnly: true, className: 'is-quiet', key: 'look-dots', title: 'Ещё' });
            dots.setAttribute('aria-haspopup', 'dialog');
            if (more) control(head, 'Готово', () => { if (view) view.more = false; render(); }, { key: 'about-done' });
            drawGone(look);
            if (more) drawMore(look);
        }
        /** What was taken out comes back from here. */
        function drawGone(look) {
            if (undo?.id === look.id && undo.gone && !jobs.has(look.id)) {
                const line = el('div', 'spv-gone', '', table); el('span', '', 'Убрано: ' + undo.gone.label.toLowerCase(), line).lang = 'ru';
                control(line, 'Вернуть', () => putBack(look), { glyph: 'plus', key: 'put-back' });
            }
        }
        /** Everyone it fits. It stays one card: a word changed for one of them changes for all. */
        function drawOwners(box, look) {
            const live = () => get(look.id), field = el('div', 'spw-field spv-owners', '', box), title = el('span', '', wordsFor(look).own, field), chips = el('div', 'spw-chips');
            title.id = 'spv-own-' + look.id; chips.setAttribute('role', 'group'); chips.setAttribute('aria-labelledby', title.id);
            const has = one => ownsOutfit(one, live()), people = [...roster()].sort((a, b) => has(b) - has(a) || (b.active === true) - (a.active === true)), near = () => people.filter(one => has(one) || one.active); let word = '', every = people.length <= 11;
            const mark = () => { for (const chip of chips.children) if ('who' in chip.dataset) { const one = people.find(other => other.key === chip.dataset.who); chip.setAttribute('aria-pressed', String(one ? has(one) : !live().owner)); } };
            const fill = () => {
                chips.replaceChildren();
                if (!word) control(chips, wordsFor(look).common, () => { const now = live(); if (!now) return; now.owner = now.ownerName = ''; delete now.shared; kit.saveQuietly(); mark(); }, { key: 'owner-all' }).dataset.who = '';
                for (const one of word ? people.filter(other => other.name.toLocaleLowerCase().includes(word)) : every ? people : near()) control(chips, one.name, () => { const now = live(); if (!now) return; share(now, one, !has(one)); kit.saveQuietly(); mark(); }, { key: 'owner-' + one.key }).dataset.who = one.key;
                mark();
                if (!word && people.length > 11 && people.length > near().length) {
                    // Folded again from the top as well: the list may be a hundred names long.
                    const fold = control(chips, every ? 'Свернуть' : 'Все герои: ' + people.length, () => { every = !every; fill(); const next = byKey('owner-every'); next?.focus({ preventScroll: true }); next?.scrollIntoView({ block: 'nearest' }); }, { glyph: every ? 'cross' : 'plus', className: 'is-quiet', key: 'owner-every' });
                    fold.setAttribute('aria-expanded', String(every)); if (every) chips.prepend(fold);
                }
            };
            if (people.length > 11) { const find = kit.searchField(field, '', value => { word = value.trim().toLocaleLowerCase(); fill(); }); find.placeholder = 'Найти героя'; find.dataset.key = 'owner-search'; find.setAttribute('aria-label', 'Найти героя'); }
            field.append(chips); fill();
            el('small', '', 'Можно отметить нескольких: карточка одна, копий не будет.', field);
        }
        function drawMore(look) {
            const box = el('div', 'spv-edit spv-about-look', '', table), live = () => get(look.id);
            const name = fieldOf(box, 'Название', el('input'), 'look-name', look.name); name.type = 'text';
            name.addEventListener('change', () => { const next = name.value.replace(/\s+/g, ' ').trim() || wordsFor(look).fresh; if (!live() || next === live().name) return; live().name = next; kit.saveQuietly(); for (const node of [byKey('look-' + look.id), host.querySelector('.spv-head')]) { const strong = node?.querySelector('strong,h3'); if (strong) strong.textContent = next; } });
            drawOwners(box, look);
            const busy = jobs.has(look.id) || queue.has(look.id), row = el('div', 'spw-actions', '', box);
            control(row, look.photo ? 'Заменить фото' : 'Добавить фото', () => kit.pickFiles({}, async ([file]) => {
                try {
                    const photo = await kit.storeImage(await kit.shrinkPhoto(file)), now = live();
                    if (!now) { await kit.dropImage(photo); return; }
                    const old = now.photo; now.photo = photo; shown = 'photo'; turned = false; if (old) now.newPhoto = true; kit.save();
                    if (old) await dropFile(old).catch(() => {});
                    if (!now.pieces.length && closet().options.autoDescribe) void describe(look.id); else say('Фото заменено. Состав прежний.' + (now.ask ? ' Пожелание «' + now.ask.trim() + '» теперь относится к новому фото.' : ''));
                } catch (error) { say(String(error?.message || error), true); }
            }), { glyph: 'camera', key: 'look-photo' }).disabled = busy;
        }

        function paint() {
            const person = who(), { sources } = person ? faceNow(person) : { sources: {} };
            const here = JSON.stringify([person?.key || '', kit.context?.()?.chatId ?? '']);
            if (here !== shownWho) {
                // The words typed for one hero wait for them and do not turn up under another.
                if (shownWho) halfTyped.set(shownWho, { wish, label: draft.label, text: draft.text, bag: bag.typed() });
                const own = halfTyped.get(here); if (shownWho || own) { wish = own?.wish || ''; draft.label = own?.label || ''; draft.text = own?.text || ''; bag.typed(own?.bag || {}); }
                if (shownWho) { chosen = ''; item = ''; litNow = undefined; orphans = null; bag.leave(); sweepDraft(); bare = making; }
                shownWho = here;
            }
            if (isOwnSlot(part) && !shelfOf(part)) toShelf('makeup');
            if (making && !bagged(part)) standUp();
            const list = mine(person, part);
            if (making && !list.some(one => one.id === chosen)) bare = true;
            const look = bare ? null : list.find(one => one.id === chosen) || Object.values(sources).map(source => source.look).find(one => one && list.includes(one)) || list[0] || null;
            if (look && look.id !== chosen) choose(look.id);
            room.classList.toggle('is-making', making);
            if (making) drawSeat(person, look); else drawMirror(person, look);
            table.replaceChildren(); drawParts(person); drawWay();
            if (orphans && orphans.kind === part) drawOrphans();
            if (making) { drawMaking(person, look); settleView(); lineOf(look); return; }
            drawShelf(person, list, look); drawAdd(person);
            if (!look) {
                const empty = el('div', 'spv-empty', '', table), words = wordsOf(part);
                el('h3', '', words.none, empty);
                el('p', 'spw-hint', words.empty, empty);
                const things = el('div', 'spv-samples', '', empty); things.setAttribute('aria-hidden', 'true');
                for (const [slot, text] of words.samples) things.append(thingFigure({ slot, text }));
            } else { drawHead(look); drawPhotoWish(table, look); if (part === 'hair') drawSwap(person, look); if (bagged(part)) drawInside(person, look); else drawDrawer(look); drawPins(person, look); }
            lineOf(look);
        }
        const lineOf = look => workLine(work, [look?.id, ...looks().map(one => one.id), bag.job()]);
        /** What has just come is brought into view, after the window has put its own scroll back. */
        function settleView() {
            const target = landed ? byKey('thing-' + landed) : null, opened = called ? table.querySelector('.spv-opened > .spv-edit') : null; landed = called = '';
            if (target || opened) requestAnimationFrame(() => { if (target?.isConnected) { const strip = target.closest('.spv-cells'); if (strip.scrollWidth > strip.clientWidth) strip.scrollLeft = target.parentElement.offsetLeft - strip.clientWidth / 2; else target.scrollIntoView({ block: 'nearest' }); } if (opened?.isConnected) showUnder(opened); });
        }
        /** On a phone the seat covers the top of the list: the opened thing has to come out from under it. */
        function showUnder(box) {
            const phone = /auto|scroll/.test(getComputedStyle(room).overflowY), list = phone ? room : table, seat = phone && side.querySelector('.spv-seat'), whole = list.getBoundingClientRect(), { top } = box.getBoundingClientRect();
            const floor = Math.max(whole.top, seat && getComputedStyle(seat).position === 'sticky' ? seat.getBoundingClientRect().bottom : 0) + 12;
            if (top < floor || top > whole.bottom - 190) list.scrollTop += top - floor;
        }
        /** Two screens: the ready looks, and the hero before the mirror for whom a new one is put together. */
        function drawWay() {
            if (!bagged(part)) return;
            const pick = el('div', 'spw-source-pick is-two spv-way', '', table); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Что показать');
            for (const [way, label, glyph] of [[false, 'Готовые', wordsOf(part).icon], [true, wordsOf(part).make, 'mirror']])
                control(pick, label, () => { if (making === way) return; if (way) sitDown(); else standUp(); render(); toTop(way ? 'way-make' : 'way-looks'); }, { glyph, key: way ? 'way-make' : 'way-looks', title: way ? 'Герой садится перед зеркалом, а ты выбираешь ему вещи из косметички' : '' }).setAttribute('aria-pressed', String(making === way));
        }
        function drawOrphans() {
            const line = el('div', 'spv-gone', '', table), { keys, name } = orphans; el('span', '', 'Вещи из «' + name + '» остались в косметичке: ' + keys.length, line).lang = 'ru';
            const gone = control(line, 'Убрать и их', () => askDelete(gone, { title: 'Удалить вещи из «' + name + '»?', note: 'Из косметички ' + (keys.length === 1 ? 'пропадёт 1 вещь' : 'пропадут вещи: ' + keys.length) + ', вместе с миниатюрами.', run: () => { for (const key of keys) dropThing(closet(), key); orphans = null; kit.save(); say('Вещи из «' + name + '» тоже убраны.'); } }), { glyph: 'bin', key: 'orphans-drop' });
        }
        function render() {
            const active = host.contains(document.activeElement) ? document.activeElement : null, key = active?.dataset.key, caret = active?.selectionStart, typing = active?.value, half = active?.dataset.half;
            // What is being typed is kept before the field is drawn again.
            if (active && /^(?:INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && active.type !== 'checkbox') {
                // Half a word is not the skin of a chat yet: pictures are being drawn with it. Such a field only carries its words over.
                if (half === undefined) { active.dispatchEvent(new Event('change')); unsaved = null; } else active.dataset.held = '';
            }
            // Before the mirror the bag stays under the finger, whatever comes or goes above it.
            const bagAt = making && !called ? byKey('bag-title')?.getBoundingClientRect().top : undefined;
            const tops = [room, side, table].map(node => node.scrollTop), rows = [...host.querySelectorAll('.spv-shelf,[data-scroll]')].map(node => [node.dataset.scroll || 'shelf', node.scrollLeft]);
            redrawPeople(); paint();
            [room, side, table].forEach((node, n) => { if (tops[n]) node.scrollTop = tops[n]; }); // even zero makes the browser lay everything out
            const bagNow = bagAt === undefined ? undefined : byKey('bag-title')?.getBoundingClientRect().top;
            if (bagNow !== undefined && Math.abs(bagNow - bagAt) > 1) for (const node of [room, table]) if (/auto|scroll/.test(getComputedStyle(node).overflowY)) node.scrollTop += bagNow - bagAt;
            for (const [name, left] of rows) { const node = host.querySelector(name === 'shelf' ? '.spv-shelf' : '[data-scroll="' + name + '"]'); if (node && left) node.scrollLeft = left; }
            const back = byKey(key); back?.focus({ preventScroll: true });
            if (half !== undefined) {
                if (back?.dataset.half === half) { back.value = typing; if (unsaved === active) unsaved = back; }
                else { unsaved = null; delete active.dataset.held; active.dispatchEvent(new Event('change')); }
            }
            // Saved words are tidy, but the space before the next word is still being typed.
            if (back && /^(?:text|textarea)$/.test(back.type) && back.value !== typing && back.value === String(typing).replace(/\s+/g, ' ').trim()) back.value = typing;
            if (back && typeof caret === 'number' && /^(?:text|search|textarea)$/.test(back.type)) back.setSelectionRange(caret, caret);
        }
        // Escape closes the window without a "change" event of the field being typed in.
        let unsaved = null;
        const typed = event => { unsaved = event.type === 'input' ? event.target : null; };
        host.addEventListener('input', typed); host.addEventListener('change', typed);
        view = { render, more: false, who, field: fieldOf, stops: () => lineOf(get(chosen)), focus: key => byKey(key)?.focus({ preventScroll: true }) };
        if (!undo && !orphans) bag.sweep();
        return { render, drop: files => void (making ? bag.readPhotos(files) : fromPhotos(who(), files, asking === 'ask' ? wishOf(part, who()) : '')), leave: () => { const last = unsaved; unsaved = null; last?.dispatchEvent(new Event('change')); host.removeEventListener('input', typed); host.removeEventListener('change', typed); view = null; if (born && !get(born)?.pieces.length) sweepDraft(); host.replaceChildren(); } };
    }

    return {
        /** A hairstyle of another extension. `from` is its mark there, so that it is not offered again. */
        takeHair: (person, { name = '', photo = '', text = '', from = '', addedAt = 0 }) => create(person, { kind: 'hair', name, photo, from, pieces: text ? [{ slot: 'hair', text, label: name || text }] : [], ...(addedAt ? { createdAt: addedAt } : {}) }, false),
        /** A thing of a look rewritten in another window. The miniature and the bag follow its new words. */
        reword: (id, pieceId, piece) => {
            const look = get(id), item = look?.pieces.find(one => one.id === pieceId); if (!item) return;
            const former = thingKey(item); rewrite(item, piece);
            if (bagged(item.slot) && former !== thingKey(item)) bag.rename(former, thingKey(item));
        },
        pictureOf, mount, get, lose, take, pin, adopt, mine, slotsOf, thingPicture, works: id => bag.works(id), takeable: outfit => ready(outfit),
        /** The window is closed, whatever tab was open: next time the table begins with the ready looks. */
        closed: () => { undo = null; orphans = null; bag.leave(); standUp(); },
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
