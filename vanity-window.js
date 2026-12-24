// "Косметический столик": looks of make-up and nails that live apart from the clothes.
// A look is put on at once in this chat, over any clothes, or pinned to outfits and goes on together with them.
// The rules are in wardrobe-paint.js and wardrobe-closet.js; jobs, files and controls come from wardrobe-window.js through `kit`.
import { FACE_KEY, NEW_LOOK, WORN_KEY, closetId, closetPeople, faceOf, normalizeLook, outfitPicture, outfitsFor, ownsOutfit, needsEnglish, setFace, setWorn, storedChoice, tryOnPrompt } from './wardrobe-closet.js';
import { AS_OUTFIT, PAINT_SLOTS, WASHED, cleanPaint, cosmeticOf, hasSlot, isPaint, paintHead, paintKind, paintSources, shadeOf } from './wardrobe-paint.js';
import { lookFromPhoto, lookFromWords } from './vanity-model.js';

// Drawings ---------------------------------------------------------------------
// Only constants and shades of our own table get into this markup. "out": the part that slides out when the thing is taken.

const THINGS = {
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
const WISHES = ['без родинок', 'без пирсинга', 'без страз', 'без бровей', 'только губы', 'только глаза'];
const wishParts = text => String(text || '').split(/[,;\n]/).map(part => part.trim()).filter(Boolean);
export function toggleWish(text, phrase) {
    const parts = wishParts(text), same = part => part.toLowerCase() === phrase;
    if (parts.some(same)) return parts.filter(part => !same(part)).join(', ');
    const own = String(text || '').trim().replace(/[,;]+$/, '');
    return own ? own + ', ' + phrase : phrase;
}

export function createVanity(kit) {
    const { el, control, icon, askTwice, plural, picture, zoomable, busyNote, workLine, shell, theme, closet, jobs, job, say } = kit;
    let view = null, showing = '', chosen = '', shown = '', open = true, item = '', asking = '', wish = '', lastChat, needle = '';
    let undo = null; // { id, pieces }: the list a new answer has replaced
    const queue = new Set(); // photos that wait for their turn

    const looks = () => closet().looks;
    const get = id => looks().find(look => look.id === id);
    const vars = () => kit.context()?.chatMetadata?.variables;
    const chatOpen = () => { const st = kit.context(); return Boolean(st?.chatMetadata && st.chatId); };
    const choiceOf = who => faceOf(vars()?.[FACE_KEY], who)?.choice || null;
    const mine = who => looks().filter(look => !look.owner || who && ownsOutfit(who, look)).sort((a, b) => b.createdAt - a.createdAt);
    const slotsOf = look => Object.keys(PAINT_SLOTS).filter(slot => hasSlot(look, slot));
    /** The reference: its own photo, or the photo of the outfit the make-up was taken from. */
    const referenceOf = look => look?.photo || look?.from && closet().outfits.find(outfit => outfit.id === look.from)?.photo || '';
    /** What stands for the look, as on a hanger: the reference, until the player puts the portrait there. */
    const pictureOf = (look, who) => { const drawn = who && look?.tryOns[who.key]; return look?.cover === 'portrait' && drawn || referenceOf(look) || drawn || ''; };
    const pinnedTo = look => closet().outfits.filter(outfit => Object.values(outfit.paint || {}).includes(look.id));
    const redraw = () => view?.render();
    const what = look => { const slots = slotsOf(look); return slots.length > 1 ? 'макияж и ногти' : slots[0] === 'nails' ? 'ногти' : slots.length ? 'макияж' : 'пока пусто'; };
    const russian = look => [...new Set(look.pieces.flatMap(piece => [piece.text, piece.brief]).filter(needsEnglish))];

    // What is on the face ------------------------------------------------------

    /** `ids`: { makeup, nails }, one or both. The person keeps the clothes, whatever they are. */
    async function put(who, ids) {
        const st = kit.context();
        if (!st?.chatMetadata || !st.chatId) { say('Открой чат: мейк наносится отдельно в каждом чате.', true); return false; }
        const now = st.chatMetadata.variables ??= {}, chat = st.chatId;
        now[FACE_KEY] = setFace(now[FACE_KEY], who, ids, kit.here());
        // A lipstick once unticked in the wardrobe is put on anew.
        const entry = storedChoice(now[WORN_KEY], who), fresh = new Set(Object.values(ids).flatMap(id => get(id)?.pieces.map(piece => piece.id) || []));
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
    const isOn = (who, look, sources = faceNow(who).sources) => { const slots = slotsOf(look); return slots.length > 0 && slots.every(slot => sources[slot].from === 'now' && sources[slot].look === look); };

    // Looks --------------------------------------------------------------------

    function create(who, extra = {}, show = true) {
        const look = normalizeLook({ id: closetId('m'), owner: who?.key || '', ownerName: who?.name || '', name: NEW_LOOK, createdAt: Date.now(), ...extra });
        looks().push(look); if (show) choose(look.id);
        return look;
    }
    function choose(id) { chosen = id; item = ''; shown = ''; open = true; }
    const settle = (id, seen, first) => {
        const look = get(id);
        if (!look) return null;
        if (look.pieces.length) undo = { id, pieces: look.pieces };
        look.pieces = seen.pieces; item = '';
        if (first && look.name === NEW_LOOK && seen.name) look.name = seen.name;
        kit.save();
        return look;
    };
    const told = look => { const text = '«' + look.name + '»: ' + plural(look.pieces.length, 'средство', 'средства', 'средств') + '.'; say(text); if (!view) kit.toast({ title: 'Мейк готов!', lines: [text], key: 'wardrobe' }); };
    const describe = id => job(id, 'Смотрю на макияж…', async signal => {
        const photo = referenceOf(get(id)), hint = get(id)?.ask || '', first = !get(id)?.pieces.length;
        const seen = await lookFromPhoto({ imageDataUrl: await kit.photoData(photo), hint, prompt: kit.prompt('makeup_photo'), vision: closet().vision, textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        if (get(id) && referenceOf(get(id)) !== photo) throw new Error('Фото сменилось, пока модель смотрела. Разбери его ещё раз.');
        const look = settle(id, seen, first);
        if (look) told(look);
    }, { kind: 'look', photo: referenceOf(get(id)) });
    const invent = id => job(id, 'Придумываю мейк…', async signal => {
        const asked = get(id)?.wish, first = !get(id)?.pieces.length;
        const seen = await lookFromWords({ wish: asked, prompt: kit.prompt('makeup_words'), textApi: kit.textApi(), context: kit.context(), signal });
        if (signal.aborted) throw new Error('Остановлено');
        const look = settle(id, seen, first);
        if (look) told(look);
    }, { kind: 'pen' });
    async function fromPhotos(who, files) {
        let first = true; // the photo that is being read is in the mirror, the others wait on the shelf
        for (const file of files) {
            let look;
            try {
                const photo = await kit.storeImage(await kit.shrinkPhoto(file));
                look = create(who, { photo, ask: closet().lookWish }, first); first = false; kit.save();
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
    /** Make-up read from the photo of an outfit gets its own place here. The outfit keeps wearing it, now from the table. */
    function take(outfit) {
        const look = create(outfit.owner ? { key: outfit.owner, name: outfit.ownerName } : null, { name: outfit.name, from: outfit.id, pieces: outfit.pieces.filter(isPaint).map(({ id, ...piece }) => piece) });
        pin(outfit, look, true); kit.save();
        say('«' + look.name + '» на столике. Его можно надеть с любой одеждой.');
        return look;
    }
    const takeable = who => (who ? outfitsFor(closet(), who) : closet().outfits).filter(outfit => outfit.pieces.some(isPaint) && !looks().some(look => look.from === outfit.id));
    /** The photo of an outfit is about to be deleted: the make-up read from it keeps it as its own. true: do not delete the file. */
    function adopt(outfitId, photo) {
        const look = photo && looks().find(one => one.from === outfitId && !one.photo);
        if (!look) return false;
        look.photo = photo; kit.save();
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
        jobs.get(id)?.controller.abort(); queue.delete(id);
        for (const outfit of pinnedTo(look)) pin(outfit, look, false);
        closet().looks = looks().filter(other => other.id !== id);
        if (chosen === id) chosen = '';
        if (undo?.id === id) undo = null;
        kit.save();
        const left = (await Promise.allSettled([look.photo, ...Object.values(look.tryOns)].filter(Boolean).map(kit.dropImage))).some(result => result.status === 'rejected');
        say(left ? 'Мейк удалён, но файл картинки остался на диске.' : '«' + look.name + '» убран со столика.');
    }
    const portrait = (who, id) => job(id, 'Готовлю промпт', async signal => {
        const library = await kit.readLibrary(), entry = library.personas?.[who.key] || library.characters?.[who.key];
        if (!entry) throw new Error('Для портрета нужна внешность: добавь ' + who.name + ' в библиотеку.');
        if (!get(id)?.pieces.length) throw new Error('В ящике пусто: рисовать пока нечего.');
        if (russian(get(id)).length) await kit.translate(russian(get(id)), signal);
        const look = get(id);
        if (!look) return;
        const onStep = kit.drawingSteps(id, 'Рисую портрет');
        const source = await kit.drawImage(tryOnPrompt({ entry, outfit: { partial: false }, pieces: look.pieces }), signal, { name: who.name, names: [who.name, ...who.aliases], outfit: '', off: [] }, onStep);
        onStep('save');
        const path = await kit.keepDrawn(source), live = get(id);
        if (!live) { await kit.dropImage(path); return; }
        const old = live.tryOns[who.key];
        live.tryOns[who.key] = path; if (chosen === id) shown = 'portrait';
        kit.save();
        if (old) await kit.dropImage(old).catch(() => {});
        say('Портрет готов.');
    }, { kind: 'makeup', count: 'шаг 1 из 4' });

    // The window ---------------------------------------------------------------

    const isOpen = () => Boolean(view);
    async function openTable({ person = '', look = '' } = {}) {
        if (view) { document.querySelector('.spi-overlay.spi-collapsed > .spi-vanity .spi-minimize')?.click(); return view.closed; }
        if (lastChat !== kit.context()?.chatId) { lastChat = kit.context()?.chatId; showing = ''; chosen = ''; }
        if (person) showing = person;
        kit.repair(); item = ''; asking = ''; needle = '';
        if (look) choose(look);
        const { dialog, closed } = shell('Косметический столик', 'spi-wardrobe spi-vanity', { back: true, styles: true });
        theme(dialog);
        const people = el('div', 'spw-people', '', dialog);
        people.setAttribute('role', 'group'); people.setAttribute('aria-label', 'Кого красим');
        const room = el('div', 'spv-room', '', dialog), side = el('section', 'spv-side', '', room), table = el('section', 'spv-table', '', room);
        const work = el('div', 'spw-work', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        let roster = [], loaded = false, litNow; // the bulbs come on once, not at every redraw
        const who = () => roster.find(one => one.key === showing) || roster[0] || null;
        const byKey = key => key ? dialog.querySelector('[data-key="' + CSS.escape(key) + '"]') : null;

        /** The picture of a look, or its cosmetics while there is no picture. */
        const face = (parent, look, src, alt = look.name) => { parent.classList.toggle('is-outfit', Boolean(src) && !look.photo && src === referenceOf(look)); if (src) picture(parent, src, alt); else parent.append(look.pieces.length ? thingsFigure(look.pieces) : icon('lipstick')); };
        /** After a word was changed: the shades everywhere, without drawing the window again under the finger. */
        function recolour(look) {
            for (const node of dialog.querySelectorAll('[data-sketch="' + CSS.escape(look.id) + '"]')) node.querySelector('.spv-kit')?.replaceWith(thingsFigure(look.pieces));
            for (const piece of look.pieces) { const node = byKey('thing-' + piece.id); if (!node) continue; node.querySelector('.spv-thing')?.replaceWith(thingFigure(piece)); node.querySelector('.spv-thing-name').textContent = piece.label; }
        }

        function drawPeople() {
            people.replaceChildren();
            for (const one of roster) {
                const { sources } = faceNow(one), look = sources.makeup.look || sources.nails.look;
                const chip = el('button', 'spw-person' + (look ? ' is-dressed' : ''), '', people);
                chip.type = 'button'; chip.dataset.key = 'face-' + one.key; chip.setAttribute('aria-pressed', String(one === who()));
                const round = el('span', 'spw-face', '', chip);
                if (one.icon) { const image = el('img', '', '', round); image.alt = ''; image.src = one.icon; image.addEventListener('error', () => { image.replaceWith(one.name.slice(0, 1).toUpperCase()); }, { once: true }); }
                else round.textContent = one.name.slice(0, 1).toUpperCase();
                const copy = el('span', 'spw-person-copy', '', chip);
                el('strong', '', one.name, copy); el('small', '', look ? look.name : sources.makeup.from === 'own' || sources.nails.from === 'own' ? 'с фото образа' : one.active ? 'в этом чате' : 'без мейка', copy);
                chip.addEventListener('click', () => { showing = one.key; chosen = ''; item = ''; render(); });
            }
        }

        function drawMirror(person, look) {
            side.replaceChildren();
            const lit = Boolean(person && look && isOn(person, look)), fresh = lit && litNow === false;
            litNow = lit;
            const frame = el('div', 'spv-mirror' + (lit ? ' is-lit' : '') + (fresh ? ' is-new' : ''), '', side);
            for (let n = 0; n < 10; n++) { const bulb = el('span', 'spv-bulb', '', frame); bulb.style.setProperty('--n', n); bulb.setAttribute('aria-hidden', 'true'); }
            const glass = el('div', 'spv-glass', '', frame);
            const drawn = look && person && look.tryOns[person.key], views = [['photo', 'Референс', referenceOf(look)], ['portrait', 'Портрет', drawn]].filter(([, , src]) => src);
            const now = views.find(([id]) => id === shown) || views.find(([, , src]) => src === pictureOf(look, person)) || views[0];
            if (look) glass.dataset.sketch = look.id;
            if (now) {
                face(glass, look, now[2], look.name + ': ' + now[1].toLowerCase());
                zoomable(glass, look.name, () => views.map(([, label, src]) => ({ src, label: look.name + ' · ' + label.toLowerCase() })), now[2], { key: 'zoom-look' });
            } else if (look) face(glass, look, ''); else glass.append(icon('lipstick'));
            if (look) busyNote(glass, look.id);
            if (views.length > 1) {
                const swap = el('div', 'spw-source-pick spv-swap', '', side); swap.setAttribute('role', 'group'); swap.setAttribute('aria-label', 'Что в зеркале');
                swap.style.gridTemplateColumns = 'repeat(' + views.length + ',minmax(0,1fr))';
                for (const [id, label] of views) control(swap, label, () => { shown = id; render(); }, { key: 'mirror-' + id }).setAttribute('aria-pressed', String(id === now[0]));
            }
            if (!look || !person) { if (person) drawNow(person); return; }
            const acts = el('div', 'spv-acts', '', side);
            if (look.pieces.length) {
                if (lit) control(acts, 'Смыть', () => void wash(person, slotsOf(look)), { glyph: 'drop', className: 'is-main', key: 'put' });
                else control(acts, 'Накрасить сейчас', async () => { if (await put(person, Object.fromEntries(slotsOf(look).map(slot => [slot, look.id])))) say(person.name + ': теперь «' + look.name + '», с любой одеждой.'); }, { glyph: 'lipstick', className: 'is-main', key: 'put', title: 'В этом чате, поверх любой одежды' });
                if (!person.inLibrary) control(acts, 'Добавить в библиотеку', () => void kit.openLibrary().then(load), { key: 'to-library', title: 'Для портрета нужна внешность персонажа' });
                else {
                    const paint = control(acts, drawn ? 'Нарисовать заново' : 'Нарисовать портрет', () => {}, { glyph: 'brush', key: 'portrait', title: 'Как ' + person.name + ' выглядит с этим мейком. Тратит одну генерацию' });
                    askTwice(paint, 'Нарисовать 1 картинку?', () => void portrait(person, look.id)); paint.disabled = jobs.has(look.id);
                }
                if (drawn && referenceOf(look)) {
                    const back = look.cover === 'portrait';
                    control(acts, back ? 'Вернуть референс на полку' : 'Портрет на полку', () => {
                        const live = get(look.id); if (!live) return;
                        if (back) delete live.cover; else live.cover = 'portrait';
                        shown = ''; kit.save(); say(back ? 'На полке снова референс.' : 'На полке теперь портрет. Референс остался.');
                    }, { className: 'is-quiet', key: 'look-cover', title: 'Что показывать на карточке мейка' });
                }
            }
            drawNow(person);
        }
        /** Two lines: what is on the face and on the nails right now, and where it has come from. */
        function drawNow(person) {
            const { outfit, sources } = faceNow(person), box = el('div', 'spv-now', '', side);
            el('h3', '', 'Сейчас: ' + person.name, box);
            for (const [slot, label] of Object.entries(PAINT_SLOTS)) {
                const { from, look } = sources[slot], row = el('div', 'spv-line', '', box), copy = el('span', '', '', row);
                el('small', '', label, copy);
                el('strong', '', look ? look.name : from === 'own' ? 'Как на фото образа' : from === 'washed' ? 'Смыто' : 'Не со столика', copy);
                el('small', '', from === 'now' ? 'с любой одеждой' : from === 'outfit' || from === 'own' ? 'вместе с образом «' + outfit.name + '»' : from === 'washed' ? 'пока не вернёшь' : 'как написано в чате', copy);
                if (from === 'washed') control(row, 'Вернуть', () => void put(person, { [slot]: AS_OUTFIT }), { className: 'is-quiet', key: 'back-' + slot });
                else if (from) control(row, 'Смыть: ' + label.toLowerCase(), () => void wash(person, [slot]), { glyph: 'cross', iconOnly: true, className: 'is-quiet', key: 'wash-' + slot, title: 'Смыть' });
            }
        }
        /** One layer at a time: under the look put on now there may be the one of the outfit. */
        async function wash(person, slots) {
            const { outfit, sources } = faceNow(person), ids = Object.fromEntries(slots.map(slot => [slot, sources[slot].from === 'now' ? AS_OUTFIT : WASHED]));
            if (!await put(person, ids)) return;
            const after = faceNow(person).sources, under = slots.some(slot => ['outfit', 'own'].includes(after[slot].from));
            say(under ? 'Теперь как у образа «' + outfit.name + '».' : person.name + ': смыто.');
        }

        /** The words of the wish and the usual ones to press. `set` keeps the text at every letter. */
        function wishField(parent, title, key, value, set) {
            const text = fieldOf(parent, title, el('textarea'), key, value); text.rows = 2; text.placeholder = 'Например: без родинки под глазом, помаду сделай темнее';
            const chips = el('div', 'spw-chips', '', parent); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Частые пожелания');
            const mark = () => { const parts = wishParts(text.value).map(part => part.toLowerCase()); for (const chip of chips.children) chip.setAttribute('aria-pressed', String(parts.includes(chip.dataset.phrase))); };
            for (const phrase of WISHES) control(chips, phrase, () => { text.value = toggleWish(text.value, phrase); set(text.value); kit.saveQuietly(); mark(); }, { key: key + '-' + WISHES.indexOf(phrase) }).dataset.phrase = phrase;
            text.addEventListener('input', () => { set(text.value); mark(); }); text.addEventListener('change', () => kit.saveQuietly()); mark();
        }

        function drawAdd(person) {
            const box = el('div', 'spv-add', '', table), row = el('div', 'spw-actions', '', box);
            const toggle = (name, label, glyph) => { const node = control(row, label, () => { asking = asking === name ? '' : name; render(); if (asking === 'words') byKey('wish')?.focus({ preventScroll: true }); }, { glyph, key: 'add-' + name }); node.setAttribute('aria-expanded', String(asking === name)); return node; };
            control(row, 'Мейк с фото', () => kit.pickFiles({ multiple: true }, files => void fromPhotos(person, files)), { glyph: 'camera', key: 'add-photo', title: 'Фото, арт или схема макияжа. Модель разберёт их на отдельные средства' });
            toggle('words', 'Описать словами', 'words'); toggle('ask', 'Пожелания к фото', 'pencil');
            const ready = takeable(person);
            if (ready.length) toggle('outfits', 'С образов: ' + ready.length, 'hanger'); else if (asking === 'outfits') asking = '';
            if (queue.size) control(row, 'Остановить очередь: ' + queue.size, () => { queue.clear(); redraw(); say('Остальные фото не разбираю. Они остались на столике.'); }, { className: 'is-quiet', key: 'queue-stop' });
            if (asking === 'ask') {
                wishField(box, 'Что взять с фото, а что нет', 'photos-ask', closet().lookWish, value => { closet().lookWish = value; });
                el('p', 'spw-hint', 'Учту для каждого фото, которое добавишь после этого. Мейкам на полке это не меняет.', box);
                control(el('div', 'spw-actions', '', box), 'Готово', () => { asking = ''; render(); }, { key: 'ask-done' });
            } else if (closet().lookWish.trim()) el('p', 'spw-hint spv-said', 'Для новых фото: «' + closet().lookWish.trim() + '».', box);
            if (asking === 'words') {
                const field = el('label', 'spw-field', '', box); el('span', '', 'Какой мейк придумать', field);
                const text = el('textarea', 'spv-wish', '', field); text.dataset.key = 'wish'; text.value = wish; text.rows = 2; text.placeholder = 'Например: готичный, тёмные губы, серебро на веках, острые ногти';
                const go = el('div', 'spw-actions', '', box);
                const start = control(go, 'Придумать', () => { const words = wish.trim(); if (!words) { text.focus(); return; } wish = ''; asking = ''; fromWords(person, words); }, { className: 'is-main', glyph: 'pencil', key: 'wish-go' });
                control(go, 'Собрать самой', () => { asking = ''; create(person); item = 'new'; kit.save(); }, { className: 'is-quiet', key: 'wish-hand', title: 'Пустой ящик: положишь косметику своими словами' });
                start.disabled = !wish.trim(); text.addEventListener('input', () => { wish = text.value; start.disabled = !wish.trim(); });
                el('p', 'spw-hint', 'Один запрос к текстовой модели, картинка не рисуется.', box);
            } else if (asking === 'outfits') {
                el('p', 'spw-hint', 'На фото этих образов есть макияж. Отложи его на столик, и он подойдёт к любой одежде.', box);
                const strip = el('div', 'spw-strip-row', '', box); strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Взять макияж с образа');
                for (const outfit of ready) mini(strip, outfit, person, 'take-' + outfit.id, () => { const look = take(outfit); choose(look.id); render(); });
            }
        }
        function mini(strip, outfit, person, key, action) {
            const chip = el('button', 'spw-mini', '', strip); chip.type = 'button'; chip.dataset.key = key; chip.title = outfit.name;
            const photo = el('span', 'spw-photo', '', chip), src = outfitPicture(outfit, person);
            if (src) picture(photo, src); else photo.append(icon('hanger'));
            el('span', '', outfit.name, chip); chip.addEventListener('click', action);
            return chip;
        }

        function drawShelf(person, list, look) {
            const sources = person && faceNow(person).sources, shelf = el('div', 'spv-shelf', '', table); shelf.setAttribute('role', 'group'); shelf.setAttribute('aria-label', 'Мейки на столике');
            for (const one of list) {
                const card = el('button', 'spv-card', '', shelf), pins = pinnedTo(one).length; card.type = 'button'; card.dataset.key = 'look-' + one.id;
                card.setAttribute('aria-pressed', String(one === look));
                const small = el('span', 'spv-small', '', card); small.dataset.sketch = one.id; face(small, one, pictureOf(one, person));
                if (person && isOn(person, one, sources)) el('span', 'spw-worn', 'Нанесён', small);
                el('strong', '', one.name, card);
                el('small', '', jobs.has(one.id) ? 'готовлю…' : queue.has(one.id) ? 'в очереди' : what(one) + (pins ? ' · ' + plural(pins, 'образ', 'образа', 'образов') : ''), card);
                card.addEventListener('click', () => { if (chosen !== one.id) { choose(one.id); render(); } });
            }
        }

        function drawDrawer(look) {
            const drawer = el('div', 'spv-drawer' + (open ? ' is-open' : ''), '', table), slide = el('div', 'spv-slide', '', drawer), tray = el('div', 'spv-tray', '', slide);
            slide.inert = !open;
            const busy = jobs.has(look.id), cells = el('div', 'spv-cells', '', tray);
            for (const piece of look.pieces) {
                const cell = el('button', 'spv-cell', '', cells); cell.type = 'button'; cell.dataset.key = 'thing-' + piece.id; cell.append(thingFigure(piece));
                el('span', 'spv-thing-name', piece.label, cell).lang = 'ru'; cell.setAttribute('aria-expanded', String(item === piece.id)); cell.title = 'Посмотреть и поправить';
                cell.addEventListener('click', () => { item = item === piece.id ? '' : piece.id; render(); });
            }
            const more = el('button', 'spv-cell is-add', '', cells); more.type = 'button'; more.dataset.key = 'thing-new'; more.append(icon('plus')); el('span', 'spv-thing-name', 'Положить своё', more);
            more.setAttribute('aria-expanded', String(item === 'new')); more.addEventListener('click', () => { item = item === 'new' ? '' : 'new'; render(); if (item) byKey('new-label')?.focus({ preventScroll: true }); });
            if (item === 'ask' && referenceOf(look)) drawAsk(tray, look); else if (item === 'new') drawNew(tray, look); else { const piece = look.pieces.find(one => one.id === item); if (piece) drawThing(tray, look, piece); }
            const steps = el('div', 'spw-actions', '', tray);
            if (undo?.id === look.id && !busy) control(steps, 'Вернуть прежнюю косметику', () => { const live = get(look.id); live.pieces = undo.pieces; undo = null; kit.save(); say('Прежняя косметика вернулась.'); }, { className: 'is-quiet', key: 'undo-look' });
            if (!look.pieces.length && !busy && !queue.has(look.id)) {
                if (referenceOf(look)) control(steps, 'Посмотреть на фото', () => void describe(look.id), { glyph: 'eye', className: 'is-main', key: 'look-again' });
                else if (look.wish) control(steps, 'Придумать ещё раз', () => void invent(look.id), { glyph: 'pencil', className: 'is-main', key: 'look-again' });
            }
            if (referenceOf(look) && item !== 'ask' && !busy && !queue.has(look.id)) control(steps, look.ask?.trim() ? 'Пожелание: «' + look.ask.trim() + '»' : 'Пожелание к фото', () => { item = 'ask'; render(); byKey('ask-text')?.focus({ preventScroll: true }); }, { glyph: 'pencil', className: 'is-quiet spv-ask', key: 'look-ask', title: 'Что взять с этого фото, а что оставить' });
            if (!steps.childElementCount) steps.remove();
            const front = el('button', 'spv-front', '', drawer); front.type = 'button'; front.dataset.key = 'drawer'; front.setAttribute('aria-expanded', String(open)); front.title = open ? 'Задвинуть ящик' : 'Выдвинуть ящик';
            const plate = el('span', 'spv-plate', '', front); el('strong', '', look.name, plate); el('small', '', look.pieces.length ? plural(look.pieces.length, 'средство', 'средства', 'средств') : 'пусто', plate);
            el('span', 'spv-knob', '', front).setAttribute('aria-hidden', 'true');
            // Not drawn anew: the same drawer has to slide.
            front.addEventListener('click', () => { open = !open; drawer.classList.toggle('is-open', open); slide.inert = !open; front.setAttribute('aria-expanded', String(open)); front.title = open ? 'Задвинуть ящик' : 'Выдвинуть ящик'; });
        }
        const fieldOf = (parent, label, node, key, value) => { const wrap = el('label', 'spw-field', '', parent); el('span', '', label, wrap); wrap.append(node); node.dataset.key = key; node.value = value; return node; };
        function drawAsk(parent, look) {
            const box = el('div', 'spv-edit', '', parent), row = () => el('div', 'spw-actions', '', box);
            wishField(box, 'Что взять с этого фото, а что нет', 'ask-text', look.ask || '', value => { const live = get(look.id); if (!live) return; if (value.trim()) live.ask = value; else delete live.ask; });
            el('p', 'spw-hint', look.pieces.length ? 'Косметика в ящике составится заново, прежнюю можно вернуть. Один запрос к модели.' : 'Один запрос к модели.', box);
            const acts = row();
            control(acts, look.pieces.length ? 'Разобрать заново' : 'Разобрать фото', () => { item = ''; void describe(look.id); }, { glyph: 'eye', className: 'is-main', key: 'ask-go' }).disabled = jobs.has(look.id) || queue.has(look.id);
            control(acts, 'Закрыть', () => { item = ''; render(); }, { className: 'is-quiet', key: 'ask-close' });
        }
        function drawThing(parent, look, piece) {
            const box = el('div', 'spv-edit', '', parent), live = () => get(look.id)?.pieces.find(one => one.id === piece.id);
            const label = fieldOf(box, 'Название для тебя', el('input'), 'label-' + piece.id, piece.label); label.type = 'text';
            const text = fieldOf(box, 'Подробно, для портрета', el('textarea'), 'text-' + piece.id, piece.text); text.rows = 2;
            const far = fieldOf(box, 'Коротко, издалека', el('input'), 'far-' + piece.id, piece.brief ?? paintHead(piece.text)); far.type = 'text'; far.placeholder = 'не рисуется';
            const saved = () => { kit.saveQuietly(); const now = get(look.id); if (now) recolour(now); };
            label.addEventListener('change', () => { const now = live(), next = label.value.replace(/\s+/g, ' ').trim(); if (!now || !next || next === now.label) { if (now) label.value = now.label; return; } now.label = next; saved(); });
            text.addEventListener('change', () => {
                const now = live(), next = cleanPaint(text.value.replace(/[|\s]+/g, ' ').trim());
                if (!now || !next || next === now.text) { if (now) text.value = now.text; return; }
                // Another shade now: the short words of the old one would paint the lips in its colour.
                now.text = next; delete now.brief; text.value = next; far.value = paintHead(next); saved();
            });
            far.addEventListener('change', () => { const now = live(), next = cleanPaint(far.value.replace(/[|\s]+/g, ' ').trim()); if (!now || next === (now.brief ?? paintHead(now.text))) return; now.brief = next; far.value = next; saved(); });
            el('p', 'spw-hint', 'Художник понимает английский. Русские слова переведутся сами перед первой картинкой.', box);
            const row = el('div', 'spw-actions', '', box);
            control(row, 'Готово', () => { item = ''; render(); }, { key: 'thing-done' });
            control(row, 'Выбросить', () => { const now = get(look.id); undo = { id: look.id, pieces: now.pieces }; now.pieces = now.pieces.filter(one => one.id !== piece.id); item = ''; kit.save(); }, { className: 'is-danger', key: 'thing-drop' });
        }
        const draft = { label: '', text: '' };
        function drawNew(parent, look) {
            const box = el('div', 'spv-edit', '', parent);
            const label = fieldOf(box, 'Что это', el('input'), 'new-label', draft.label); label.type = 'text'; label.placeholder = 'Например: вишнёвая матовая помада';
            const text = fieldOf(box, 'Подробно, если хочется', el('textarea'), 'new-text', draft.text); text.rows = 2; text.placeholder = 'Оттенок, блеск, форма, где именно';
            label.addEventListener('input', () => { draft.label = label.value; }); text.addEventListener('input', () => { draft.text = text.value; });
            const add = () => {
                const words = (draft.text || draft.label).trim();
                if (!words) { label.focus(); return; }
                const [piece] = normalizeLook({ id: 'new', pieces: [{ slot: paintKind(words) || paintKind(draft.label) || 'makeup', text: words, label: draft.label || words }] }).pieces;
                get(look.id).pieces.push(piece); draft.label = draft.text = ''; item = ''; kit.save();
            };
            label.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); draft.label = label.value; add(); } });
            control(el('div', 'spw-actions', '', box), 'Положить в ящик', add, { className: 'is-main', key: 'new-add' });
        }

        /** Which outfits it goes on with. A tap pins, a second tap takes the pin out. */
        function drawPins(person, look) {
            if (!look.pieces.length) return;
            const all = (person ? outfitsFor(closet(), person) : closet().outfits).filter(outfit => outfit.pieces.length || outfit.photo), box = el('div', 'spv-pins', '', table);
            el('h3', '', 'Закрепить за образами', box);
            if (!all.length) { el('p', 'spw-hint', 'Образов пока нет. Повесь их в гардеробе, и мейк можно будет закрепить за ними.', box); return; }
            el('p', 'spw-hint', 'Наденешь такой образ, и мейк включится сам. Поправишь помаду здесь, она поменяется во всех.', box);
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
                        drawPeople(); drawMirror(who(), now);
                        say(on ? '«' + live.name + '» теперь с этим мейком.' : '«' + live.name + '»: мейк откреплён.');
                    });
                    chip.setAttribute('aria-pressed', String(has(outfit)));
                }
                if (!list.length) el('p', 'spw-hint', 'Ничего не нашлось.', strip);
            };
            if (all.length > 11) kit.searchField(box, needle, value => { needle = value; fill(); });
            box.append(strip); fill();
        }
        function drawMore(look) {
            const fold = el('details', 'spw-prompt spv-more', '', table), head = el('summary', '', '', fold); head.dataset.key = 'more'; el('span', '', 'Название, чей, фото', head);
            fold.open = view?.more || false; fold.addEventListener('toggle', () => { if (view) view.more = fold.open; });
            const box = el('div', 'spv-edit', '', fold), live = () => get(look.id);
            const name = fieldOf(box, 'Название', el('input'), 'look-name', look.name); name.type = 'text';
            name.addEventListener('change', () => { const next = name.value.replace(/\s+/g, ' ').trim() || NEW_LOOK; if (!live() || next === live().name) return; live().name = next; kit.saveQuietly(); for (const node of [byKey('look-' + look.id), byKey('drawer')]) { const strong = node?.querySelector('strong'); if (strong) strong.textContent = next; } });
            const owner = el('select'); for (const [key, label] of [['', 'Общий, для всех'], ...roster.map(one => [one.key, one.name])]) el('option', '', label, owner).value = key;
            fieldOf(box, 'Чей это мейк', owner, 'look-owner', roster.find(one => ownsOutfit(one, look))?.key || '');
            owner.addEventListener('change', () => { const next = roster.find(one => one.key === owner.value); live().owner = next?.key || ''; live().ownerName = next?.name || ''; kit.saveQuietly(); });
            const busy = jobs.has(look.id) || queue.has(look.id), row = el('div', 'spw-actions', '', box);
            control(row, look.photo ? 'Заменить фото' : 'Добавить фото', () => kit.pickFiles({}, async ([file]) => {
                try {
                    const photo = await kit.storeImage(await kit.shrinkPhoto(file)), now = live();
                    if (!now) { await kit.dropImage(photo); return; }
                    const old = now.photo; now.photo = photo; shown = 'photo'; kit.save();
                    if (old) await kit.dropImage(old).catch(() => {});
                    if (!now.pieces.length && closet().options.autoDescribe) void describe(look.id); else say('Фото заменено. Косметика в ящике прежняя.');
                } catch (error) { say(String(error?.message || error), true); }
            }), { glyph: 'camera', key: 'look-photo' }).disabled = busy;
            if (referenceOf(look) && look.pieces.length) control(row, 'Посмотреть на фото заново', () => void describe(look.id), { glyph: 'eye', key: 'look-anew', title: 'Один запрос к модели. Прежнюю косметику можно вернуть' }).disabled = busy;
            if (look.wish && look.pieces.length) control(row, 'Придумать заново', () => void invent(look.id), { glyph: 'pencil', key: 'wish-anew', title: look.wish }).disabled = busy;
            askTwice(control(row, 'Убрать со столика', () => {}, { className: 'is-danger', key: 'look-remove' }), 'Точно убрать мейк?', () => void remove(look.id));
        }

        function paint() {
            const person = who(), list = mine(person), { sources } = person ? faceNow(person) : { sources: {} };
            const look = list.find(one => one.id === chosen) || list.find(one => one === sources.makeup?.look) || list.find(one => one === sources.nails?.look) || list[0] || null;
            if (look && look.id !== chosen) choose(look.id);
            drawPeople(); drawMirror(person, look); table.replaceChildren(); drawAdd(person);
            if (!look) {
                const empty = el('div', 'spv-empty', '', table);
                el('h3', '', 'Столик пока пустой', empty);
                el('p', 'spw-hint', 'Добавь референс: фото, арт или схему макияжа. Можно и просто описать словами. Модель разложит мейк по ящику: помада, тени, стрелки, лак. Потом его можно нанести сейчас или закрепить за образами.', empty);
                const things = el('div', 'spv-samples', '', empty); things.setAttribute('aria-hidden', 'true');
                for (const [slot, text] of [['makeup', 'berry lipstick'], ['makeup', 'gold eyeshadow'], ['makeup', 'peach blush'], ['nails', 'cherry nails']]) things.append(thingFigure({ slot, text }));
            } else { drawShelf(person, list, look); drawDrawer(look); drawPins(person, look); drawMore(look); }
            workLine(work, look && jobs.has(look.id) ? look.id : looks().find(one => jobs.has(one.id))?.id);
        }
        function render() {
            const active = dialog.contains(document.activeElement) ? document.activeElement : null, key = active?.dataset.key, caret = active?.selectionStart;
            // What is being typed is kept before the field is drawn again.
            if (active && /^(?:INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) active.dispatchEvent(new Event('change'));
            const tops = [room, side, table].map(node => node.scrollTop), rows = [...dialog.querySelectorAll('.spv-shelf,[data-scroll]')].map(node => [node.dataset.scroll || 'shelf', node.scrollLeft]);
            if (roster.length) { room.hidden = false; paint(); } else if (loaded) nobody();
            [room, side, table].forEach((node, n) => { node.scrollTop = tops[n]; });
            for (const [name, left] of rows) { const node = dialog.querySelector(name === 'shelf' ? '.spv-shelf' : '[data-scroll="' + name + '"]'); if (node && left) node.scrollLeft = left; }
            const back = byKey(key); back?.focus({ preventScroll: true });
            if (back && typeof caret === 'number' && /^(?:text|search|textarea)$/.test(back.type)) back.setSelectionRange(caret, caret);
        }
        function nobody() {
            room.hidden = true; people.replaceChildren();
            const empty = el('div', 'spw-nobody', '', people);
            el('p', '', 'Пока некого красить. Открой чат с персонажем или добавь персонажа в библиотеку.', empty);
            control(empty, 'Открыть библиотеку', () => void kit.openLibrary().then(load), { key: 'library' });
        }
        async function load() {
            let library = {};
            try { library = await kit.readLibrary(); } catch (error) { say('Библиотека не прочиталась: ' + String(error?.message || error), true); }
            if (!view) return;
            roster = closetPeople({ library, present: kit.presentPeople(), outfits: [...closet().outfits, ...looks()] }).map(one => one.icon ? one : { ...one, icon: kit.faceOf(one.name, one.role) });
            if (!roster.some(one => one.key === showing)) showing = (roster.find(one => one.active && one.role === 'character') || roster[0])?.key || '';
            loaded = true; render();
        }

        for (const type of ['dragover', 'drop']) dialog.addEventListener(type, event => {
            if (!event.dataTransfer?.types?.includes('Files')) return;
            event.preventDefault(); event.stopPropagation();
            if (type === 'drop') void fromPhotos(who(), [...event.dataTransfer.files]);
        });
        const paste = event => {
            if (/^(?:input|textarea)$/i.test(event.target?.tagName || '')) return;
            const files = [...(event.clipboardData?.files || [])].filter(file => file.type.startsWith('image/'));
            if (!files.length) return;
            event.preventDefault(); event.stopPropagation(); void fromPhotos(who(), files);
        };
        document.addEventListener('paste', paste, true);
        view = { render, closed, more: false, say: (text, error) => { status.textContent = text; status.classList.toggle('is-error', Boolean(error)); } };
        // Escape closes the window without a "change" event of the field being typed in.
        let unsaved = null;
        dialog.addEventListener('input', event => { unsaved = event.target; }); dialog.addEventListener('change', () => { unsaved = null; });
        void closed.then(() => { document.removeEventListener('paste', paste, true); unsaved?.dispatchEvent(new Event('change')); view = null; undo = null; kit.refresh(); });
        await load();
        return closed;
    }

    return {
        open: openTable, isOpen, get, take, pin, adopt, mine, slotsOf, takeable: outfit => outfit.pieces.some(isPaint) && !looks().some(look => look.from === outfit.id),
        render: redraw, say: (text, error) => view?.say(text, error),
        /** One line for the wardrobe: what is on the face and where it is from. */
        line: person => {
            const { sources } = faceNow(person), names = [...new Set(Object.values(sources).map(source => source.look?.name).filter(Boolean))];
            return names.length ? '«' + names.join('», «') + '»' : Object.values(sources).some(source => source.from === 'own') ? 'как на фото образа' : 'отдельно от одежды';
        },
    };
}
