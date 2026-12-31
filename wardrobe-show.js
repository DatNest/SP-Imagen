// Collections of the photo wardrobe: garment bags on the rail, the page of a collection,
// its cover, and the mannequin. The rules are in wardrobe-collections.js; the window itself,
// the jobs and the hangers come from wardrobe-window.js through `kit`.
import { untilStopped } from './operation-timeout.js';
import { MAX_COLLECTIONS, NEW_COLLECTION, ON_MANNEQUIN, backdropFor, backdropsFor, closetId, collectionHues, collectionOutfits, collectionsFor, fromBehind, needsEnglish, normalizeCollection, roomReady, roomWords, outfitPicture, outfitsFor, ownsOutfit } from './wardrobe-closet.js';
import { backPieces, hasClothes, hasFar, isPaint, paintHead, youngWear } from './wardrobe-paint.js';
import { autoFrame, autoReason, createViewPill } from './draw-view.js';
import { bareParts, stripped } from './wardrobe-bare.js';
import { reworded, sameThing } from './thing-words.js';
import { miniForArtist } from './mini-styles.js';
import { repeatCover, roomChanged, COLOURS, FACES, GLANCE, MANNEQUIN, backdropIdea, backdropInEnglish, coverIdea, coverPrompt, facePictures, facePlace, grownOnly, keepPast, lessThings, mannequinFor, mannequinPrompt, normalizeMannequin, outfitColours, pastScenes, personAt, promptStamp, randomOutfit, ribbons, slitSlide, turnCover } from './wardrobe-collections.js';

// wall, hair, dress, skin
const SAMPLE = [['#7fa3bd', '#efe9e2', '#dcecf5', '#f0cdb8'], ['#4a3a63', '#6d2740', '#a32a45', '#e2b190'], ['#8ea67d', '#53382a', '#3f6a45', '#c98f68'], ['#d9a9b6', '#2c2023', '#e06f92', '#f1cfb9'], ['#b98a5a', '#1f1a1c', '#e8c35c', '#8a5a40']];

// The figure of the preview ---------------------------------------------------

let drawn = 0; // gradients need their own ids: two figures may be on the page
const BODY = { female: { s: 25, w: 13, h: 22, b: 21 }, male: { s: 31, w: 19, h: 19, b: 26 }, unisex: { s: 27, w: 16, h: 19, b: 22 } };
const SIZE = { child: [.64, 1.4], teen: [.85, 1.13], adult: [1, 1], old: [.96, 1.02] };

/** Only constants get into this markup. */
export function mannequinFigure(raw) {
    const look = normalizeMannequin(raw), { s, w, h, b } = BODY[look.figure], [scale, head] = SIZE[look.age], id = 'spw-fig-' + (++drawn), old = look.age === 'old';
    const main = MANNEQUIN.colour[look.colour][2], glass = look.material === 'glass';
    const half = m => `C ${m * 5} 47 ${m * (s - 6)} 46 ${m * s} 53 C ${m * (s + 1)} 60 ${m * (b + 1)} 68 ${m * b} 76 C ${m * (b - 2)} 86 ${m * w} 90 ${m * w} 99 C ${m * (w + 1)} 109 ${m * h} 113 ${m * h} 126`;
    const leg = m => `M ${m * h} 124 C ${m * (h + .5)} 152 ${m * (h - 4)} 166 ${m * (h - 6)} 181 C ${m * (h - 4)} 199 ${m * (h - 9)} 214 ${m * (h - 9)} 229 L ${m * (h - 7)} 236 L ${m * (h - 15)} 236 C ${m * (h - 16)} 205 ${m * 3} 172 ${m * 1.4} 134 L 0 124 Z`;
    const torso = `M 0 37 L 4 37 L 4.4 45 ${half(1)} L 0 137 L ${-h} 126 C ${-h} 113 ${-w - 1} 109 ${-w} 99 C ${-w} 90 ${-b + 2} 86 ${-b} 76 C ${-b - 1} 68 ${-s - 1} 60 ${-s} 53 C ${-s + 6} 46 -5 47 -4.4 45 L -4 37 Z`;
    const arm = m => `M ${m * (s - 3.5)} 55 C ${m * (s + 5)} 76 ${m * (s + 3)} 92 ${m * (s + 7)} 131`;
    const parts = `<path d="${torso}"/><path d="${leg(1)}"/><path d="${leg(-1)}"/>`;
    const limbs = `<path d="${arm(1)}"/><path d="${arm(-1)}"/>`;
    const face = `<g transform="translate(${old ? 4 : 0} ${old ? 3 : 0}) translate(0 37) scale(${head}) translate(0 -37)"><path d="M 0 5 C 9 5 11 13 10 21 C 9 30 4 36 0 36 C -4 36 -9 30 -10 21 C -11 13 -9 5 0 5 Z"/></g>`;
    const over = {
        matte: '', velvet: `<rect x="-60" y="0" width="120" height="240" fill="url(#${id}-soft)"/>`,
        gloss: '<path d="M -8 54 C -13 66 -9 82 -7 96 C -6 110 -13 118 -14 134 C -14 160 -11 178 -12 200" stroke="#fff" stroke-width="3.4" stroke-linecap="round" fill="none" opacity=".75"/><path d="M -5 12 C -7 17 -7 22 -5 27" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".75"/>',
        porcelain: '<path d="M -7 55 C -11 68 -8 84 -6 98" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".7"/><path d="M 4 60 l 5 9 l -3 8 l 6 7 m -6 -7 l -7 6 M -12 128 l 6 9 l -4 10 m 4 -10 l 8 4 M 12 160 l -5 9 l 3 9 M -4 14 l 4 6 l -2 6" stroke="#222" stroke-width=".7" fill="none" opacity=".45"/>',
        glitter: Array.from({ length: 150 }, (_, n) => `<circle cx="${(n * 37 % 71) - 35}" cy="${8 + n * 83 % 228}" r="${.5 + n % 3 * .38}" fill="${n % 4 ? '#fff' : '#ffe6a8'}" opacity="${.45 + n % 5 * .13}"/>`).join(''),
        wood: Array.from({ length: 12 }, (_, n) => `<path d="M ${-36 + n * 6.4} 0 C ${-32 + n * 6.4} 60 ${-41 + n * 6.4} 120 ${-34 + n * 6.4} 240" stroke="#2a1608" stroke-width="${n % 3 ? .7 : 1.4}" fill="none" opacity=".34"/>`).join(''),
        glass: '<path d="M -8 54 C -13 66 -9 82 -7 96 C -6 110 -13 118 -14 134 C -14 160 -11 178 -12 200" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".6"/>',
        metal: Array.from({ length: 58 }, (_, n) => `<path d="M -40 ${6 + n * 4} H 40" stroke="${n % 2 ? '#fff' : '#000'}" stroke-width=".7" opacity=".2"/>`).join(''),
    }[look.material];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 140 262'); svg.setAttribute('class', 'spw-figure'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Манекен: ' + Object.keys(MANNEQUIN).map(key => MANNEQUIN[key][look[key]][0].toLowerCase()).join(', '));
    svg.innerHTML = `<defs><linearGradient id="${id}-body"><stop offset="0" stop-color="#000" stop-opacity="${look.material === 'matte' ? .16 : .34}"/><stop offset=".38" stop-color="#fff" stop-opacity="${look.material === 'metal' ? .5 : .14}"/><stop offset="1" stop-color="#000" stop-opacity="${look.material === 'matte' ? .22 : .42}"/></linearGradient>
<linearGradient id="${id}-soft"><stop offset=".2" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#000" stop-opacity=".34"/><stop offset=".8" stop-color="#fff" stop-opacity=".28"/></linearGradient>
<clipPath id="${id}-clip">${parts}${face}</clipPath></defs>
<ellipse cx="70" cy="250" rx="34" ry="5.5" fill="#000" opacity=".28"/><path d="M 70 150 V 247" stroke="#8b8b92" stroke-width="2.4"/><ellipse cx="70" cy="247" rx="25" ry="4.5" fill="#8b8b92"/><ellipse cx="70" cy="245.6" rx="25" ry="4.5" fill="#b9b9c0"/>
<g transform="translate(70 ${242 - 238 * scale}) scale(${scale})"><g opacity="${glass ? .5 : 1}">
<g fill="none" stroke="${main}" stroke-width="7.4" stroke-linecap="round">${limbs}</g><g fill="none" stroke="#000" stroke-width="7.4" stroke-linecap="round" opacity=".16">${limbs}</g>
<g fill="${main}">${parts}${face}</g></g>
<g clip-path="url(#${id}-clip)"><rect x="-50" y="0" width="100" height="240" fill="url(#${id}-body)"/>${over}</g>
<g fill="none" stroke="#000" stroke-width=".9" opacity=".32"><path d="M ${-w} 99 Q 0 104 ${w} 99 M ${-s + 7} 50 Q ${-s + 8} 58 ${-s + 2} 64 M ${s - 7} 50 Q ${s - 8} 58 ${s - 2} 64 M ${-h + 5} 181 h 9 M ${h - 14} 181 h 9 M -4 40 Q 0 42 4 40"/></g></g>`;
    return svg;
}

/** A field that is as high as its words, also in browsers that cannot do it themselves. */
export function growing(node) {
    const grow = () => { if (CSS.supports('field-sizing', 'content')) return; node.style.height = 'auto'; if (node.scrollHeight) node.style.height = node.scrollHeight + 2 + 'px'; };
    node.rows = 1; node.grow = grow; node.addEventListener('input', grow); requestAnimationFrame(grow);
    // One line of words: Enter ends it, as in a simple field.
    node.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); node.blur(); } });
    return node;
}

export function createShow(kit) {
    const { el, control, icon, askTwice, plural, picture, picturesOf, zoomable, enlarge, tag, busyNote, workLine, watchStops, shell, theme, closet, find, say, jobs } = kit;
    const places = new Map(); // file → { focus, ratio }: where the person is on it
    // Where the user is on the "Коллекции" tab.
    let bag = '', inside = '', picking = false, colour = '', needle = '', scrolled = 0;

    const get = id => closet().collections.find(item => item.id === id);
    const outfitsOf = (item, who) => collectionOutfits(closet(), who, item).sort((a, b) => b.createdAt - a.createdAt);
    const look = () => normalizeMannequin(closet().mannequin);
    const count = number => number ? plural(number, 'образ', 'образа', 'образов') : 'пока пусто';

    function create(who) {
        if (closet().collections.length >= MAX_COLLECTIONS) { say('Коллекций уже ' + MAX_COLLECTIONS + '. Удали лишние.', true); return null; }
        const item = normalizeCollection({ id: closetId('c'), owner: who?.key || '', ownerName: who?.name || '', name: NEW_COLLECTION, createdAt: Date.now() });
        closet().collections.push(item); kit.save();
        return item;
    }
    async function remove(id) {
        const item = get(id);
        if (!item) return;
        jobs.get(id)?.controller.abort();
        closet().collections = closet().collections.filter(other => other.id !== id);
        if (inside === id) inside = ''; if (bag === id) bag = '';
        kit.save();
        await Promise.allSettled([item.cover, item.before].filter(Boolean).map(kit.dropImage));
        say('Коллекция «' + item.name + '» удалена. Наряды остались на вешалках.');
    }
    /** The last cover but one is kept: a drawing costs money and may come out worse. */
    async function setCover(id, path, shot = null) {
        const item = get(id);
        if (!item) { await kit.dropImage(path).catch(() => {}); return; }
        const old = turnCover(item, path, shot); kit.save();
        if (old) await kit.dropImage(old).catch(() => {});
    }

    // Backdrop ---------------------------------------------------------------

    const translating = new Map();

    /** The place behind one outfit (`own`) or behind a collection. */
    const roomIn = (id, own) => own ? find(id)?.place : get(id)?.place;
    const changing = new Map(), forget = key => changing.get(key)?.stop.abort();
    /** The words behind the collection are not the ones its place and the wish to it ask for. */
    const staleRoom = item => Boolean(item?.place) && (!roomReady(item.place) || roomWords(item.place).text !== item.backdrop);
    function settleRoom(id) {
        const item = get(id); if (!staleRoom(item) || !roomReady(item.place)) return false;
        const { text, english } = roomWords(item.place), had = setBackdrop(item, text); item.backdropEnglish = english; kit.saveState();
        return had;
    }
    /** The field is really left. Another app in front is not that. The finger that has left it may still be on a button, so nothing moves for a moment. */
    const whenLeft = (node, run) => node.addEventListener('blur', () => setTimeout(() => { const now = document.activeElement; if (now !== node && !(now?.dataset?.key && now.dataset.key === node.dataset.key)) void run(); }, 250));
    /** The wish goes into the words of the place: one text request for every new wish, however many pictures wait for it. True: a scene of the cover is over. */
    async function changeRoom(id, own, signal) {
        const key = (own ? 'o ' : 'c ') + id;
        for (;;) {
            const { wish, text } = roomIn(id, own) || {}, same = () => { const room = roomIn(id, own); return room?.wish === wish && room.text === text; };
            if (roomReady(roomIn(id, own))) return !own && settleRoom(id);
            let now = changing.get(key);
            if (now?.wish !== wish || now.text !== text) {
                now?.stop.abort();
                const stop = new AbortController();
                now = { wish, text, stop, answer: untilStopped(roomChanged({ text, wish, textApi: kit.textApi(), context: kit.context(), signal: stop.signal }), stop.signal) };
                const mine = now; changing.set(key, mine); const over = () => { if (changing.get(key) === mine) changing.delete(key); }; mine.answer.then(over, over);
            }
            let changed;
            try { changed = await untilStopped(now.answer, signal); }
            catch (error) { if (signal?.aborted || same()) throw error; continue; }
            if (!same()) continue;
            const room = roomIn(id, own);
            if (!roomReady(room)) { room.applied = wish; room.changed = changed; kit.saveState(); }
        }
    }
    /** What the artist gets. Russian words are translated once and kept. `open`: the collection that was open when the drawing began. */
    async function backdropWords(outfit, who, signal, open) {
        let item = backdropFor(closet(), who, outfit, open);
        if (!item) return '';
        // The wish to the place was written a moment ago: a picture without it would be paid for nothing.
        if (item.place || !item.own) { await changeRoom(item.id, Boolean(item.own), signal); item = backdropFor(closet(), who, find(outfit.id) || outfit, open); if (!item) return ''; }
        const { id, backdrop } = item;
        // The words belong to a collection or to the outfit itself.
        const live = () => { if (!item.own) return get(id); const now = find(id); return now && (item.place ? now.place && { backdrop: roomWords(now.place).text, backdropEnglish: roomWords(now.place).english } : { backdrop: now.behind, backdropEnglish: now.behindEnglish }); };
        if (!needsEnglish(backdrop)) return backdrop;
        if (item.backdropEnglish) return item.backdropEnglish;
        const key = id + '|' + backdrop, stopped = () => { if (signal?.aborted) throw new Error('Остановлено'); };
        // Another picture is already translating these words: two answers would give two different walls.
        while (translating.has(key)) { await untilStopped(translating.get(key), signal).catch(() => {}); stopped(); }
        const ready = live();
        if (ready?.backdrop === backdrop && ready.backdropEnglish) return ready.backdropEnglish;
        const request = backdropInEnglish({ text: backdrop, textApi: kit.textApi(), context: kit.context(), signal });
        translating.set(key, request);
        let text;
        try { text = await request; } finally { translating.delete(key); }
        stopped();
        // A collection may stand in a place too: only the outfit's own place is found among the outfits.
        if (live()?.backdrop === backdrop) { if (item.own && item.place) { const { place } = find(id); if (place.text === backdrop) place.english = text; } else if (item.own) find(id).behindEnglish = text; else { const { place } = get(id); get(id).backdropEnglish = text; if (place && !place.wish && place.text === backdrop) place.english = text; } kit.saveState(); }
        return text;
    }
    /** A small choice of the backdrop: of any collection, a plain one, or own words for this outfit. */
    function drawBackdrop(parent, outfit, who, key) {
        const all = backdropsFor(closet(), who, outfit), now = backdropFor(closet(), who, outfit, inside);
        const own = outfit.backdrop === 'own';
        const row = el('label', 'spw-behind', '', parent); el('span', '', 'Фон', row);
        const pick = el('select', '', '', row); pick.dataset.key = 'behind-' + key; pick.disabled = jobs.has(outfit.id);
        for (const item of all) el('option', '', '«' + item.name + '»', pick).value = item.id;
        el('option', '', 'Обычный', pick).value = 'none';
        el('option', '', 'Свой, словами…', pick).value = 'own';
        const taken = outfit.backdrop === 'place' && outfit.place, rooms = kit.scenery.list(), kept = [...(taken && !rooms.some(room => room.id === taken.id) ? [taken] : []), ...rooms];
        if (kept.length) { const group = el('optgroup', '', '', pick); group.label = 'Из «Мест»'; for (const room of kept) el('option', '', room.name, group).value = 'place:' + room.id; }
        pick.value = own ? 'own' : taken ? 'place:' + taken.id : now?.id || 'none'; pick.title = now ? now.backdrop : 'Простой ровный фон';
        pick.addEventListener('change', () => {
            const live = find(outfit.id), chosen = pick.value; if (!live) return;
            picked.set(outfit.id, chosen);
            if (chosen.startsWith('place:')) { void fromPlace(outfit.id, chosen.slice(6)); return; }
            live.backdrop = chosen; kit.save();
            if (live.backdrop === 'own') [...document.querySelectorAll('[data-key="behind-own-' + key + '"]')].at(-1)?.focus({ preventScroll: true });
        });
        if (taken) {
            const box = el('div', 'spw-behind-own', '', parent), wish = growing(el('textarea', '', '', box));
            wish.dataset.key = 'behind-wish-' + key; wish.value = taken.wish || ''; wish.disabled = pick.disabled; wish.placeholder = 'Что изменить: дождь, мрачно'; wish.setAttribute('aria-label', 'Что изменить в этом месте');
            const said = room => room?.wish && roomReady(room) ? room.changed : '', result = el('small', '', said(taken), box); result.hidden = !result.textContent; result.dataset.key = 'behind-said-' + key; result.dataset.of = outfit.id;
            // The window may have been drawn anew meanwhile.
            const tellSaid = text => { const node = [...document.querySelectorAll('[data-key="behind-said-' + CSS.escape(key) + '"]')].at(-1); if (node?.dataset.of === outfit.id) { node.textContent = text; node.hidden = !text; } };
            // Written down with every letter: the button beside it is often pressed without leaving the field.
            wish.addEventListener('input', () => { const room = roomIn(outfit.id, true); if (!room) return; room.wish = flat(wish.value); kit.saveState(); });
            whenLeft(wish, async () => {
                if (!roomReady(roomIn(outfit.id, true))) {
                    tellSaid('Переписываю фон…');
                    try { await changeRoom(outfit.id, true); } catch (error) { say(String(error?.message || error), true); }
                }
                tellSaid(said(roomIn(outfit.id, true)));
            });
        }
        if (!own) return;
        const box = el('div', 'spw-behind-own', '', parent), words = growing(el('textarea', '', '', box));
        words.dataset.key = 'behind-own-' + key; words.value = outfit.behind || ''; words.disabled = pick.disabled;
        words.setAttribute('aria-label', 'Какой фон'); words.placeholder = 'Например: вечерняя улица, тёплый свет витрин';
        // Written down with every letter: the button beside it is often pressed without leaving the field.
        words.addEventListener('input', () => { const live = find(outfit.id); if (!live) return; live.behind = words.value; live.behindEnglish = ''; kit.saveState(); });
        el('small', '', 'Только для этого образа. По-русски можно, переведётся один раз. Пусто: обычный фон.', box);
    }
    const flat = text => String(text || '').replace(/\s+/g, ' ').trim();
    /** A place behind one outfit. A choice made while the words were on their way is stronger. */
    const picked = new Map();
    async function fromPlace(id, room) {
        if (kit.scenery.list().find(item => item.id === room)?.long) say('Выбираю главное из длинного описания места…');
        const got = await kit.scenery.take(room), live = find(id);
        if (!live || picked.get(id) !== 'place:' + room) { if (!String(picked.get(id)).startsWith('place:')) say(''); return; }
        if (!got) { say('У этого места нет описания. Открой его в «Местах» и напиши, что там есть.', true); kit.render(); return; }
        // The same place once more: what was changed in it is still wanted.
        const again = live.place?.id === room && live.place.text === got.text ? live.place : {}; if (live.place?.id !== room) forget('o ' + id);
        live.backdrop = 'place'; live.place = { ...again, id: room, name: got.name, text: got.text, english: got.english || again.english || '' }; kit.save();
        say('За образом теперь «' + got.name + '».' + (got.trouble ? ' Описание взято целиком: ' + got.trouble : ''));
    }
    /** What is leafed through while something is made for a collection: the pictures of its own outfits. */
    const coversOf = (id, who) => [...new Set(outfitsOf(get(id), who).map(outfit => outfitPicture(outfit, who)).filter(Boolean))].slice(0, 4);
    /** Returns the words that were written down, or nothing. */
    async function inventBackdrop(id, who, wish, previous) {
        let written = '';
        await kit.job(id, 'Придумываю фон…', async signal => {
            const { name, idea, backdrop } = get(id);
            const text = await backdropIdea({ prompt: kit.prompt('wardrobe_backdrop'), name, wish, previous, idea, outfits: outfitsOf(get(id), who), heat: closet().options.coverHeat, textApi: kit.textApi(), context: kit.context(), signal });
            if (signal.aborted) throw new Error('Остановлено');
            const item = get(id);
            // Words typed meanwhile are more important than the answer.
            if (!item) return;
            if (item.backdrop !== backdrop) { say('Фон остался тот, что вписан вручную.'); return; }
            written = text; setBackdrop(item, text); kit.saveState();
            say('Фон придуман. Он встанет за нарядами этой коллекции.');
        }, { kind: 'backdrop' });
        return written;
    }

    // Drawing ----------------------------------------------------------------

    async function person(who) {
        const library = await kit.readLibrary(), entry = library.personas?.[who.card || who.key] || library.characters?.[who.card || who.key];
        if (!entry) throw new Error('Нужна внешность: добавь ' + who.name + ' в библиотеку или выбери манекен.');
        return entry;
    }
    /** The saved scene, unless the prompt of the cover has changed since then. */
    const sceneFor = item => item?.idea && item.ideaFrom === promptStamp(kit.prompt('wardrobe_cover')) ? item.idea : '';
    /** The scene is over: it is remembered only to make the next one different. */
    const retire = item => { item.past = keepPast(item.past, item.idea); item.idea = item.ideaFrom = ''; item.ideaDrawn = false; };
    /** The words of the backdrop that go into the scene of the cover: only if the player has asked for it. */
    const behindCover = item => item?.coverBackdrop ? item.backdrop : '';
    /** New words of the backdrop. A scene that was invented by the old ones is over; true: there was one. */
    const setBackdrop = (item, text) => {
        const had = item.coverBackdrop && item.backdrop !== text && Boolean(item.idea);
        item.backdrop = text; item.backdropEnglish = '';
        if (had) retire(item);
        return had;
    };
    // Collections whose scene is being invented now, the request itself, and the outfit an invented scene was made for.
    const thinking = new Set(), painting = new Set(), requests = new Map(), fronts = new Map();
    /** New words while the model thinks: the old request is over, another one goes with the new words. */
    const rethink = id => requests.get(id)?.abort();
    let told = '';
    const tell = text => { told = text; say(text); };
    /** "The cover is ready" must not stand under the next one. */
    const hush = () => { if (told && [...document.querySelectorAll('.spi-wardrobe .spw-status')].some(node => node.textContent === told)) say(''); told = ''; };
    const wearable = (id, who) => outfitsOf(get(id), who).filter(outfit => !outfit.pieces.length || hasClothes(outfit.pieces));
    /** `last`: the outfit of the cover that hangs now. A random one is another one, as long as there is a choice. */
    const frontOf = (pool, outfitId, last = '') => {
        const chosen = pool.find(outfit => outfit.id === outfitId && outfit.pieces.length) || randomOutfit(pool, last);
        if (!chosen) throw new Error('Положи в коллекцию хотя бы один образ с описанием вещей.');
        return chosen;
    };
    /** One text request. The scene always follows the words as they are at the end, never the ones from before. */
    async function inventScene(id, pool, outfit, signal, young = false) {
        thinking.add(id); kit.refresh();
        try {
            for (let first = true; ; first = false) {
                if (signal.aborted) throw new Error('Остановлено');
                if (get(id)?.coverBackdrop) await changeRoom(id, false, signal);
                const { name, wish } = get(id) || {}, backdrop = behindCover(get(id)), prompt = kit.prompt('wardrobe_cover');
                if (!get(id)) return '';
                if (!first) kit.step(id, 'Придумываю по новым словам', kit.jobs.get(id)?.count);
                const request = new AbortController(), stop = () => request.abort();
                signal.addEventListener('abort', stop, { once: true }); requests.set(id, request);
                let idea = '';
                try { idea = await untilStopped(coverIdea({ prompt, name, wish, backdrop: backdrop && get(id).backdropEnglish || backdrop, outfits: pool, outfit, past: pastScenes(closet().collections, id), heat: closet().options.coverHeat, young, textApi: kit.textApi(), context: kit.context(), signal: request.signal }), request.signal); }
                catch (error) { if (signal.aborted || !request.signal.aborted) throw error; }
                finally { signal.removeEventListener('abort', stop); requests.delete(id); }
                if (signal.aborted) throw new Error('Остановлено');
                if (request.signal.aborted) continue;
                // Half a word is not a wish: the answer waits until the field is left, instead of one more request for every pause.
                const typed = kit.view()?.child?.typing?.(id);
                if (typed) { kit.step(id, 'Жду, пока допишешь', kit.jobs.get(id)?.count); await untilStopped(typed, signal); kit.view()?.child?.keep?.(id); }
                const item = get(id);
                if (!item) return '';
                if (item.wish !== wish || item.name !== name || behindCover(item) !== backdrop || item.coverBackdrop && staleRoom(item)) continue;
                retire(item); Object.assign(item, { idea, ideaFrom: promptStamp(prompt) }); kit.saveState();
                return idea;
            }
        } finally { thinking.delete(id); }
    }
    /** Only the scene: it can be read before a picture is spent on it. */
    const thinkScene = (id, { who, outfitId, onMannequin = false }) => { hush(); return kit.job(id, 'Придумываю сцену', async signal => {
        const young = !onMannequin && Boolean(who?.young);
        const pool = wearable(id, who), outfit = frontOf(pool, outfitId, get(id).shot?.outfit);
        if (!await inventScene(id, pool, outfit, signal, young)) return;
        fronts.set(id, outfit.id);
        tell('Сцена готова. Картинка ещё не рисовалась.');
    }, { kind: 'scene' }); };
    /** A cover drawn again is a new cover. `scene`: only another picture by this very scene, nothing is invented. */
    const drawCover = (id, { who, onMannequin, outfitId, scene = '' }) => { hush(); return kit.job(id, scene || !get(id).ideaDrawn && sceneFor(get(id)) ? 'Готовлю промпт' : 'Придумываю сцену', async signal => {
        const entry = onMannequin ? null : await person(who);
        const pool = wearable(id, who), ready = scene || (get(id).ideaDrawn ? '' : sceneFor(get(id)));
        // A scene that is waiting for its picture was invented for a certain outfit.
        const chosen = frontOf(pool, outfitId || (ready && !scene ? fronts.get(id) : ''), get(id).shot?.outfit);
        const outfit = await kit.inEnglish(chosen.id, signal);
        if (!outfit || !get(id)) return;
        // The words may have changed while the clothes were being translated.
        if (!scene && get(id).coverBackdrop) { await changeRoom(id, false, signal); if (!get(id)) return; }
        const idea = scene || (get(id).ideaDrawn ? '' : sceneFor(get(id))) || await inventScene(id, pool, outfit, signal, !onMannequin && Boolean(who?.young));
        if (!idea) return;
        if (!scene) fronts.set(id, outfit.id); // another scene may be waiting for its own picture
        const onStep = kit.drawingSteps(id, 'Рисую обложку');
        painting.add(id); signal.addEventListener('abort', () => painting.delete(id), { once: true });
        try {
        onStep('draw'); kit.refresh(); // the new scene is shown in the window
        const model = onMannequin ? 'mannequin' : who.name;
        const source = await kit.drawImage(coverPrompt({ entry, mannequin: onMannequin ? look() : null, outfit, idea }), signal,
            { name: model, names: onMannequin ? [model] : [who.name, ...who.aliases], outfit: outfit.id, off: [] }, onStep);
        onStep('save');
        const file = await kit.keepDrawn(source);
        if (get(id)?.idea === idea) { get(id).ideaDrawn = true; fronts.delete(id); }
        await setCover(id, file, { idea, outfit: outfit.id, who: onMannequin ? '' : who.key });
        tell('Обложка готова. На ней «' + outfit.name + '».');
        } finally { painting.delete(id); }
    }, { kind: 'covers', count: 'шаг 1 из 4', pictures: coversOf(id, who) }); };
    const drawMannequin = (id, who, open = inside, back = false, without = new Set(), view = '') => kit.job(id, 'Готовлю промпт', async signal => {
        if (!find(id)?.pieces.length) throw new Error('Сначала опиши вещи: рисовать пока нечего.');
        if (!hasClothes(find(id).pieces)) throw new Error('Здесь только макияж, а у манекена нет лица. Выбери героя вместо манекена.');
        let outfit = await kit.inEnglish(id, signal, piece => !isPaint(piece) && !without.has(piece.id));
        if (!outfit) return;
        const off = outfit.pieces.filter(piece => without.has(piece.id)).map(piece => piece.id);
        outfit = lessThings(outfit, without);
        if (!hasClothes(outfit.pieces)) throw new Error('Для манекена не осталось ни одной вещи: отметь хотя бы одну.');
        if (back && !backPieces(outfit.pieces).some(piece => !isPaint(piece))) throw new Error('Сзади из этого ничего не видно, рисовать нечего.');
        const backdrop = await backdropWords(outfit, who, signal, open);
        const mini = miniForArtist(closet(), 'dummy'), onStep = kit.drawingSteps(id, back ? 'Рисую манекен сзади' : 'Рисую на манекене');
        const source = await kit.drawImage(mannequinPrompt({ template: kit.prompt('wardrobe_mannequin'), mannequin: look(), outfit, backdrop, back, view }), signal, { ...(back ? { behind: true } : {}), name: 'mannequin', names: ['mannequin'], outfit: id, off, ...(mini ? { mini } : {}) }, onStep);
        onStep('save');
        const path = await kit.keepDrawn(source);
        outfit = find(id);
        if (!outfit) { await kit.dropImage(path).catch(() => {}); return; }
        const key = back ? fromBehind(ON_MANNEQUIN) : ON_MANNEQUIN, old = outfit.tryOns[key];
        outfit.tryOns[key] = path; kit.save();
        if (old) await kit.dropImage(old).catch(() => {});
        say('Готово: «' + outfit.name + '» на манекене' + (back ? ', вид сзади.' : '.'));
    }, { kind: 'dummy', count: 'шаг 1 из 4' });

    // Covers on the rail --------------------------------------------------------

    /** Turns a picture to the person. Every file is looked at once, on a copy of 48 by 72 points; nothing leaves the browser.
     *  `art` is given for the picture that fills the card: its slit follows the person too. */
    function aim(image, src, { wide = 1, at = .5, art = null } = {}) {
        const turn = () => {
            // A known file is turned before it loads, so that nothing moves when the window is drawn again.
            if (!places.has(src)) {
                if (!image.naturalWidth) return;
                const ratio = image.naturalWidth / image.naturalHeight; let focus = .5;
                try {
                    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
                    [canvas.width, canvas.height] = GLANCE;
                    pen.fillStyle = '#808080'; pen.fillRect(0, 0, ...GLANCE); pen.drawImage(image, 0, 0, ...GLANCE);
                    focus = personAt(pen.getImageData(0, 0, ...GLANCE).data);
                } catch { /* the middle will do */ }
                places.set(src, { focus, ratio });
            }
            const { focus, ratio } = places.get(src);
            image.style.objectPosition = facePlace(focus, ratio, wide, at) + '% 20%';
            art?.style.setProperty('--slide', slitSlide(focus, ratio) + '%');
        };
        turn();
        image.addEventListener('load', turn, { once: true });
    }
    /** Lays the pictures out: one fills the card, several make the look that the player has chosen. */
    function lay(art, photos, look, broken) {
        const several = photos.length > 1, cuts = several && look === 'ribbons' ? ribbons(photos.length) : [];
        art.replaceChildren(); art.classList.toggle('is-bare', !photos.length);
        if (several) art.dataset.face = look; else delete art.dataset.face;
        // With an even number of parts the slit of a closed card would show a seam: it moves to the middle of a part.
        art.style.setProperty('--slide', several && look !== 'fan' && photos.length % 2 === 0 ? 50 / photos.length + '%' : '0%');
        if (!photos.length) art.append(icon('hanger'));
        if (several && look === 'fan') picture(el('b', 'spw-haze', '', art), photos[0]);
        // The front picture of the fan is the last one on the page: it lies above the others.
        for (const [n, src] of (several && look === 'fan' ? [...photos].reverse() : photos).entries()) {
            const part = several ? el('i', '', '', art) : art, image = picture(part, src), cut = cuts[n];
            if (cut) Object.assign(part.style, { left: cut.left + '%', width: cut.width + '%', clipPath: cut.clip });
            aim(image, src, cut ? { wide: cut.width / 100, at: cut.at } : several && look === 'strips' ? { wide: 1 / photos.length } : { art: src === photos[0] ? art : null });
            image.addEventListener('error', () => broken(src), { once: true });
        }
    }
    /** The cover fills the whole card. Until there is one, the outfits do. A lost file gives way to the next picture. */
    function paintFace(parent, item, who, most) {
        const art = el('span', 'spw-art', '', parent), lost = new Set();
        const own = () => {
            const look = closet().options.face, pictureOf = outfit => { const src = outfitPicture(outfit, who); return lost.has(src) ? '' : src; };
            lay(art, facePictures(look === 'fan' ? item : {}, outfitsOf(item, who), pictureOf, most), look, src => { lost.add(src); own(); });
        };
        if (!item.cover) { own(); return; }
        const cover = picture(art, item.cover);
        aim(cover, item.cover, { art }); cover.addEventListener('error', own, { once: true });
    }
    /** The cover first, then the outfits: one collection to leaf through on the whole screen. */
    function albumOf(item, who) {
        return [{ src: item.cover, label: item.name + ' · обложка' }, ...outfitsOf(item, who).map(outfit => ({ src: outfitPicture(outfit, who), label: outfit.name }))].filter(one => one.src);
    }
    /** A small card with drawn figures, to choose a look in the settings. */
    function sampleFace(parent, look) {
        const figure = ([wall, hair, dress, skin]) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="${wall}"/><path d="M24 40a16 18 0 0 1 32 0v34H24z" fill="${hair}"/><path d="M36 50h8v12h-8z" fill="${skin}"/><ellipse cx="40" cy="41" rx="10" ry="12" fill="${skin}"/><path d="M30 38q10-9 20 0v-7H30z" fill="${hair}"/><path d="M27 60h26l-5 24 14 36H18l14-36z" fill="${dress}"/></svg>`);
        lay(el('span', 'spw-art', '', parent), SAMPLE.map(figure), look, () => {});
    }
    function entitle(title, name) {
        title.textContent = title.title = name;
        title.dataset.size = name.length > 26 ? 'small' : name.length > 12 ? 'middle' : 'large';
    }
    /** The title right on the cover, as on a magazine. Long names get smaller letters. */
    function headline(parent, name, note) {
        const box = el('div', 'spw-headline', '', parent), title = el('h3', '', '', box);
        entitle(title, name);
        return el('small', 'spw-home', note, box);
    }
    function dice(parent, who, outfits, options = {}) {
        const node = control(parent, options.label || 'Надеть случайный', () => kit.wearRandom(who, outfits()), { glyph: 'dice', key: 'dice', ...options });
        node.disabled = !outfits().some(outfit => outfit.pieces.length);
        return node;
    }
    function drawBags(side, who) {
        const items = collectionsFor(closet(), who).sort((a, b) => b.createdAt - a.createdAt);
        if (!items.length) {
            const empty = el('div', 'spw-bags-empty', '', side);
            const hook = el('span', 'spw-hook', '', empty); hook.append(icon('hanger'));
            el('strong', '', 'Собери первую коллекцию', empty);
            el('p', '', 'Это подборка нарядов: «Зима», «Академия», «Бал». У коллекции есть обложка, а случайный образ из неё надевается одной кнопкой.', empty);
            control(empty, 'Новая коллекция', () => begin(who), { glyph: 'plus', className: 'is-main', key: 'bag-new' });
            return;
        }
        if (!items.some(item => item.id === bag)) bag = items[0].id;
        const rail = el('div', 'spw-bags', '', side), nodes = new Map();
        const pull = id => {
            bag = id;
            for (const [key, { node, face, more }] of nodes) {
                const on = key === id;
                node.classList.toggle('is-open', on); face.setAttribute('aria-expanded', String(on)); more.inert = !on;
                face.title = on ? 'Открыть коллекцию' : '';
            }
            const target = nodes.get(id)?.node;
            // The bag grows for a moment: it is brought into view when it has its width.
            setTimeout(() => target?.isConnected && target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }), 340);
        };
        for (const item of items) {
            const outfits = outfitsOf(item, who), node = el('article', 'spw-bag', '', rail);
            el('span', 'spw-hook', '', node).append(icon('hanger'));
            const cloth = el('div', 'spw-bag-cloth', '', node), face = el('button', 'spw-bag-face', '', cloth);
            face.type = 'button'; face.dataset.key = 'bag-' + item.id;
            face.setAttribute('aria-label', 'Коллекция «' + item.name + '», ' + count(outfits.length));
            paintFace(face, item, who);
            const side = el('span', 'spw-bag-side', '', face), title = dye(el('b', 'spw-home', '', side), item.id); el('span', '', item.name, title); el('small', '', String(outfits.length), side);
            const more = el('div', 'spw-bag-more', '', cloth);
            dye(headline(more, item.name, count(outfits.length) + (item.owner ? '' : ' · общая')), item.id).append(icon('back'));
            // The picture itself opens the collection; everything else is behind one button with its names written out.
            kit.binButton(more, 'Удалить коллекцию «' + item.name + '»', 'bag-bin-' + item.id, () => ({ title: 'Удалить «' + item.name + '»?', note: 'Пропадут коллекция и её обложка. Сами образы останутся.', run: () => void remove(item.id) }));
            const album = albumOf(item, who), dots = control(more, 'Что сделать с коллекцией «' + item.name + '»', () => kit.openMenu(dots, '«' + item.name + '»', [
                { label: 'Открыть', note: count(outfits.length), glyph: 'hanger', key: 'bag-open', run: () => enter(item.id) },
                outfits.some(outfit => outfit.pieces.length) && { label: 'Надеть случайный образ', glyph: 'dice', key: 'bag-dice', run: () => kit.wearRandom(who, outfits) },
                album.length && { label: 'Посмотреть крупно', glyph: 'zoom', key: 'bag-zoom', run: () => enlarge(dots, album, album[0].src) },
                { label: 'Изменить', note: 'Название, обложка, общий фон', glyph: 'pencil', key: 'bag-edit', run: () => openCollection(item.id, who) },
            ]), { glyph: 'more', iconOnly: true, title: 'Ещё', key: 'bag-dots-' + item.id });
            dots.setAttribute('aria-haspopup', 'dialog');
            busyNote(cloth, item.id);
            face.addEventListener('click', () => bag === item.id ? enter(item.id) : pull(item.id));
            nodes.set(item.id, { node, face, more });
        }
        const fresh = el('article', 'spw-bag is-new', '', rail);
        el('span', 'spw-hook', '', fresh).append(icon('hanger'));
        const start = el('button', 'spw-bag-cloth', '', fresh); start.type = 'button'; start.dataset.key = 'bag-new';
        start.append(icon('plus')); el('span', '', 'Новая коллекция', start);
        start.addEventListener('click', () => begin(who));
        for (const [key, { node, face, more }] of nodes) { node.classList.toggle('is-open', key === bag); face.setAttribute('aria-expanded', String(key === bag)); more.inert = key !== bag; if (key === bag) face.title = 'Открыть коллекцию'; }
        if (scrolled) rail.scrollLeft = scrolled; // even zero makes the browser lay everything out
        rail.addEventListener('scroll', () => { scrolled = rail.scrollLeft; }, { passive: true });
    }
    function begin(who) {
        const item = create(who);
        if (!item) return;
        bag = item.id; scrolled = 0;
        openCollection(item.id, who, true);
    }
    function enter(id) { inside = id; picking = false; colour = ''; needle = ''; kit.render(); kit.focus('shelf-back'); document.querySelector('.spi-wardrobe .spw-shelf')?.scrollIntoView({ block: 'nearest' }); }
    function leave() { const id = inside; inside = ''; picking = false; kit.render(); kit.focus('bag-' + id); }

    // Which collections an outfit is in: with many outfits nobody remembers what has been added already.
    const homes = (outfit, who, except = '') => collectionsFor(closet(), who).filter(item => item.id !== except && item.outfits.includes(outfit.id));
    /** A collection has the same colour everywhere: on the hangers, on its cover, inside it and in the editor. */
    let dyed = '', known = null; // the same rows are painted many times: counted once until the collections change
    const huesNow = () => { const items = closet().collections, now = items.map(item => item.id + '|' + item.owner).join('\n'); if (!known || now !== dyed) { dyed = now; known = collectionHues(items); } return known; };
    const dye = (node, id, hues = huesNow()) => { node.style.setProperty('--spw-hue', String(hues.get(id) ?? 270)); return node; };
    /** On a hanger a pill leads to its collection. Inside a collection only the others are named. */
    function pills(parent, outfit, items) {
        if (!items.length) return;
        const row = el('div', 'spw-homes', '', parent), hues = huesNow();
        for (const item of items) {
            const pill = dye(el('button', 'spw-home', '', row), item.id, hues);
            pill.type = 'button'; pill.dataset.key = 'home-' + outfit.id + '-' + item.id;
            pill.title = 'Открыть коллекцию «' + item.name + '»'; pill.setAttribute('aria-label', 'Коллекция «' + item.name + '», открыть');
            el('span', '', item.name, pill);
            pill.addEventListener('click', () => toCollection(item.id));
        }
    }
    function toCollection(id) { bag = id; kit.toShelf(); enter(id); }

    // The page of a collection --------------------------------------------------

    function drawInside(side, who, item) {
        const outfits = outfitsOf(item, who);
        const head = el('header', 'spw-shelf', '', side);
        control(head, 'Все коллекции', leave, { glyph: 'back', iconOnly: true, key: 'shelf-back' });
        const cover = el('button', 'spw-shelf-cover', '', head);
        cover.type = 'button'; cover.dataset.key = 'shelf-cover'; cover.title = 'Название и обложка'; cover.setAttribute('aria-label', 'Название и обложка');
        paintFace(cover, item, who, closet().options.face === 'fan' ? 1 : 3);
        cover.addEventListener('click', () => openCollection(item.id, who));
        const copy = el('div', 'spw-shelf-copy', '', head), note = jobs.get(item.id);
        el('h3', '', item.name, copy); dye(el('small', 'spw-home', '', copy), item.id).append(note ? note.label : count(outfits.length) + (item.owner ? '' : ' · общая'));
        const acts = el('div', 'spw-actions', '', head);
        if (picking) {
            control(acts, 'Готово', () => { picking = false; needle = ''; kit.render(); kit.focus('shelf-photo'); }, { glyph: 'check', className: 'is-main', key: 'shelf-done' });
            drawPicker(side, who, item, copy.querySelector('small'));
            return;
        }
        const shown = () => { const words = needle.trim().toLocaleLowerCase(); return outfits.filter(outfit => (!colour || colours.get(outfit.id).has(colour)) && (!words || kit.wordsOf(outfit).includes(words))); };
        const colours = new Map(outfits.map(outfit => [outfit.id, outfitColours(outfit)])), present = Object.keys(COLOURS).filter(id => outfits.some(outfit => colours.get(outfit.id).has(id)));
        if (colour && !present.includes(colour)) colour = '';
        dice(acts, who, shown, { className: 'is-main', key: 'shelf-dice', title: 'Надеть случайный образ из тех, что видны ниже' });
        control(acts, 'Изменить', () => openCollection(item.id, who), { glyph: 'pencil', title: 'Название и обложка', key: 'shelf-edit' });

        if (who?.inLibrary) {
            const on = closet().options.tryNew, flip = el('button', 'spw-send spw-try-new', '', side);
            flip.type = 'button'; flip.dataset.key = 'shelf-try'; flip.setAttribute('role', 'switch'); flip.setAttribute('aria-checked', String(on));
            el('span', 'spw-send-print', '', flip).append(icon('brush'));
            const note = el('span', 'spw-send-copy', '', flip);
            el('strong', '', 'Сразу рисовать новые фото на герое', note);
            el('small', '', 'Действует во всех коллекциях. ' + (item.backdrop ? 'Здесь фон такой: ' + item.backdrop : 'Здесь обычный фон, свой задаётся в «Изменить»') + '. Каждое фото: одна картинка и описание вещей', note);
            el('span', 'spw-send-knob', '', flip).setAttribute('aria-hidden', 'true');
            flip.addEventListener('click', () => { const { options } = closet(); options.tryNew = !options.tryNew; kit.saveState(); kit.render(); });
        }
        const rail = el('div', 'spw-rail');
        if (outfits.length > 3 && present.length > 1 || outfits.length > 7 || needle || colour) {
            const bar = el('div', 'spw-bar', '', side), dots = el('div', 'spw-chips spw-dots', '', bar);
            dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', 'Цвет одежды');
            if (present.length > 1) for (const id of present) {
                const dot = control(dots, COLOURS[id][0], () => { colour = colour === id ? '' : id; kit.render(); }, { key: 'colour-' + id });
                dot.setAttribute('aria-pressed', String(colour === id)); dot.style.setProperty('--spw-dot', COLOURS[id][1]);
            }
            if (outfits.length > 7 || needle) kit.searchField(bar, needle, value => { needle = value; fill(); });
        }
        side.append(rail);
        const fill = () => {
            rail.replaceChildren();
            const add = el('div', 'spw-card spw-add', '', rail), photo = el('button', 'spw-hang', '', add);
            photo.type = 'button'; photo.dataset.key = 'shelf-photo';
            el('span', 'spw-hook', '', photo).append(icon('hanger'));
            const pocket = el('span', 'spw-photo', '', photo); pocket.append(icon('plus'));
            el('strong', '', 'Добавить образ', pocket); el('small', '', 'Новый или из гардероба', pocket);
            el('small', 'spw-mouse', 'Фото можно перетащить сюда или вставить Ctrl+V', pocket);
            photo.setAttribute('aria-haspopup', 'dialog');
            photo.addEventListener('click', () => kit.openMenu(photo, 'Образ в коллекцию', [
                { label: 'Из гардероба', note: 'Отметить готовые или убрать лишние', glyph: 'hanger', key: 'shelf-pick', run: () => { picking = true; needle = ''; kit.render(); kit.focus('shelf-done'); } },
                { label: 'С фото', note: 'Можно сразу несколько, вещи опишутся сами', glyph: 'camera', key: 'shelf-files', run: () => kit.pickFiles({ multiple: true }, files => kit.addPhotos(files, who)) },
                { label: 'Словами', note: 'Напишешь, что надето, фото не нужно', glyph: 'words', key: 'shelf-words', run: () => kit.addWords(who, item.id) },
                kit.mix().count(who) > 1 && { label: 'Из моих вещей', note: 'Юбка из одного образа, обувь из другого', glyph: 'hanger', key: 'shelf-mix', run: () => kit.mix().create(who, item.id) },
            ]));
            const list = shown();
            kit.drawCards(rail, who, list, item.id);
            if (!list.length && outfits.length) el('p', 'spw-hint spw-nothing', 'Ничего не нашлось.', rail);
        };
        fill();
    }
    /** A tap puts the outfit in or takes it out at once: there is nothing to save. */
    function drawPicker(side, who, item, counter) {
        const all = [...outfitsFor(closet(), who)].sort((a, b) => b.createdAt - a.createdAt);
        const bar = el('div', 'spw-bar', '', side);
        el('p', 'spw-hint', all.length ? 'Отметь образы для «' + item.name + '». Один образ может быть в нескольких коллекциях.' : 'На вешалках пока ничего нет. Повесь первое фото на вкладке «Образы».', bar);
        const grid = el('div', 'spw-move-grid spw-rail spw-pick');
        if (all.length > 11 || needle) kit.searchField(bar, needle, value => { needle = value; fill(); });
        side.append(grid);
        const fill = () => {
            const words = needle.trim().toLocaleLowerCase();
            grid.replaceChildren();
            for (const outfit of all.filter(outfit => !words || kit.wordsOf(outfit).includes(words))) {
                const cell = el('div', 'spw-move-cell', '', grid), card = el('button', 'spw-move-card', '', cell), src = outfitPicture(outfit, who);
                card.type = 'button'; card.dataset.key = 'pick-' + outfit.id; card.setAttribute('aria-pressed', String(item.outfits.includes(outfit.id)));
                const photo = el('span', 'spw-photo', '', card);
                if (src) { picture(photo, src); zoomable(cell, outfit.name, () => picturesOf(outfit), src, { corner: true, key: 'pick-zoom-' + outfit.id }); } else tag(photo, outfit);
                el('span', 'spw-mark', '', card).append(icon('check'));
                el('strong', '', outfit.name, card);
                const others = homes(outfit, who, item.id);
                if (others.length) { const row = el('span', 'spw-homes', '', card); for (const other of others) { const pill = el('span', 'spw-home', '', row); dye(pill, other.id); el('span', '', other.name, pill); } }
                card.addEventListener('click', () => {
                    const live = get(item.id);
                    if (!live) return;
                    const on = !live.outfits.includes(outfit.id);
                    live.outfits = on ? [...live.outfits, outfit.id] : live.outfits.filter(id => id !== outfit.id);
                    item = live; card.setAttribute('aria-pressed', String(on));
                    counter.textContent = count(outfitsOf(live, who).length); kit.saveState();
                });
            }
            if (!grid.childElementCount && all.length) el('p', 'spw-hint spw-nothing', 'Ничего не нашлось.', grid);
        };
        fill();
    }

    // The window of a collection: name, owner, cover -------------------------------

    function choices(parent, title, key, value, options, done) {
        const row = el('div', 'spw-choice', '', parent); el('span', '', title, row);
        const group = el('div', 'spw-chips', '', row); group.setAttribute('role', 'group'); group.setAttribute('aria-label', title);
        for (const [id, text, dot = '', blocked = false] of options) {
            const node = control(group, text, () => done(id), { key: key + '-' + id });
            node.setAttribute('aria-pressed', String(id === value)); node.disabled = blocked;
            if (dot) { node.classList.add('has-dot'); node.style.setProperty('--spw-dot', dot); }
        }
        return group;
    }
    /** `outfit`: what will be put on it. Revealing clothes are shown on grown-up mannequins only. */
    function mannequinOptions(parent, outfit, changed) {
        const now = mannequinFor(look(), outfit), grown = grownOnly(outfit);
        for (const [key, title] of [['figure', 'Фигура'], ['age', 'Возраст'], ['colour', 'Цвет'], ['material', 'Материал']])
            choices(parent, title, 'dummy-' + key, now[key], Object.entries(MANNEQUIN[key]).map(([id, value]) => [id, value[0], value[2] || '', grown && ['child', 'teen'].includes(id)]), id => {
                closet().mannequin = { ...now, [key]: id }; kit.saveState(); changed();
            });
        if (grown) el('p', 'spw-hint', outfit?.bare ? 'Одежда убрана с картинки, поэтому манекен только взрослый.' : 'В образе есть бельё, купальник или открытые вещи, поэтому манекен только взрослый.', parent);
    }
    /** Redraws a child window without losing the focus and the place. */
    function keepPlace(dialog, body, draw) {
        const key = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : '', caret = document.activeElement?.selectionStart, top = body.scrollTop, rows = [...body.querySelectorAll('[data-scroll]')].map(node => [node.dataset.scroll, node.scrollLeft]);
        draw();
        body.scrollTop = top;
        for (const [id, left] of rows) { const node = body.querySelector('[data-scroll="' + id + '"]'); if (node) node.scrollLeft = left; }
        const node = key && dialog.querySelector('[data-key="' + CSS.escape(key) + '"]');
        if (node) { node.focus({ preventScroll: true }); if (node.type === 'textarea') node.setSelectionRange(caret, caret); }
    }
    function childWindow(title, className, backKey) {
        const { dialog, close, closed } = shell(title, 'spi-wardrobe ' + className, { back: true, styles: true });
        theme(dialog);
        const body = el('div', 'spw-edit', '', dialog), work = el('div', 'spw-work', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        const view = kit.view(), child = { work, render: () => {}, say: (text, error) => { status.textContent = text; status.classList.toggle('is-error', Boolean(error)); } };
        view.child = child;
        // Without this the browser would leave the chat and open a dropped file.
        for (const type of ['dragover', 'drop']) dialog.addEventListener(type, event => { if (event.dataTransfer?.types?.includes('Files')) { event.preventDefault(); event.stopPropagation(); if (type === 'drop' && child.file) void kit.cropped([...event.dataTransfer.files].slice(0, 1), false, ([file]) => child.file(file)); } });
        const paste = event => {
            if (kit.cropping() || /^(?:input|textarea)$/i.test(event.target?.tagName || '')) return;
            const file = [...(event.clipboardData?.files || [])].find(item => item.type.startsWith('image/'));
            if (file && child.file) { event.preventDefault(); event.stopPropagation(); void kit.cropped([file], false, ([cut]) => child.file(cut)); }
        };
        document.addEventListener('paste', paste, true);
        void closed.then(() => { document.removeEventListener('paste', paste, true); child.leave?.(); if (kit.view()) { kit.view().child = null; kit.render(); if (!kit.view().editor) kit.focus(backKey); else [...document.querySelectorAll('.spi-wardrobe-editor [data-key="' + CSS.escape(backKey) + '"]')].at(-1)?.focus({ preventScroll: true }); } });
        return { dialog, body, close, closed, child };
    }

    function openCollection(id, who, fresh = false) {
        if (!get(id) || !kit.view() || kit.view().child) return;
        const { dialog, body, close, closed, child } = childWindow('Коллекция', 'spi-wardrobe-editor', inside ? 'shelf-edit' : 'bag-' + id);
        let onMannequin = !who?.inLibrary, outfitId = '', settled = !fresh, picked = false;
        const left = el('div', 'spw-edit-photo', '', body), right = el('div', 'spw-edit-form', '', body);
        const field = (parent, text, node, key, note = '') => { const wrap = el('label', 'spw-field', '', parent); el('span', '', text, wrap); node.dataset.key = key; wrap.append(node); if (note) el('small', '', note, wrap); return node; };

        // The fields are made once: a job that ends must not redraw them under the user's hands.
        const top = el('div', 'spw-two', '', right);
        const name = field(top, 'Название', el('input'), 'col-name'); name.type = 'text'; name.placeholder = 'Например: Зимняя сказка'; name.value = fresh ? '' : get(id).name;
        const owner = field(top, 'Чья коллекция', el('select'), 'col-owner'), roster = kit.view().roster || [];
        for (const [key, text] of [['', 'Общая, для всех'], ...roster.map(item => [item.key, item.name])]) el('option', '', text, owner).value = key;
        owner.value = roster.find(item => ownsOutfit(item, get(id)))?.key || '';
        /** What «Только картинка» repeats: the scene, the outfit and the person of the cover that is seen now. What was chosen by hand in this window wins. */
        const again = () => {
            const item = get(id), shot = item?.cover ? item.shot : null;
            if (!shot) return null;
            return { ...repeatCover(shot, { who, onMannequin, outfitId, picked, roster: kit.view()?.roster || [], wearable: person => wearable(id, person) }), scene: shot.idea };
        };
        // Another name or wish needs another scene. Only the text changes: a redrawn button would lose the click that caused it.
        const cost = el('p', 'spw-hint'), repeat = el('p', 'spw-hint');
        let changed = false, able = false, later = null;
        /** The scene on the screen is over. It is redrawn a moment later: the click that has left the field must still find its button. */
        const noScene = had => {
            changed ||= had; rethink(id); hush(); price();
            clearTimeout(later); later = setTimeout(() => { if (dialog.isConnected && able && !thinking.has(id)) keepPlace(dialog, body, paintScene); }, 400);
        };
        const price = () => { const item = get(id), more = again(); repeat.hidden = !more; repeat.textContent = more ? '«Только картинка»: ' + more.note + '.' : ''; cost.textContent = (sceneFor(item) && !item.ideaDrawn ? 'Сцена уже придумана: уйдёт одна генерация картинки.' : item.ideaDrawn && item.idea ? 'Текстовая модель придумает новую сцену, непохожую на прежние, потом рисуется одна картинка.' : 'Текстовая модель посмотрит на все образы и придумает сцену, потом рисуется одна картинка.') + ' Название пишет сам гардероб, поэтому буквы не поедут.'; };
        const commit = () => {
            const item = get(id);
            if (!item) return;
            const next = name.value.replace(/\s+/g, ' ').trim();
            if (next && next !== item.name) { const had = Boolean(item.idea); item.name = next; retire(item); settled = true; kit.saveState(); noScene(had); }
        };
        name.addEventListener('input', () => { const title = left.querySelector('.spw-headline h3'); if (title) entitle(title, name.value.trim() || NEW_COLLECTION); });
        name.addEventListener('change', commit);
        name.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); name.blur(); } });
        owner.addEventListener('change', () => { const item = get(id), next = roster.find(row => row.key === owner.value); item.owner = next?.key || ''; item.ownerName = next?.name || ''; settled = true; kit.saveState();
            // The hangers follow the collection: otherwise it would vanish from the rail together with this window.
            if (next && next.key !== who?.key) { who = next; onMannequin = !who.inLibrary; outfitId = ''; kit.showPerson(who.key); }
            const hidden = item.outfits.length - outfitsOf(item, who).length;
            repaint(); say((next ? 'Коллекция теперь у ' + next.name + '.' : 'Коллекция теперь общая.') + (hidden > 0 ? ' Не видно образов: ' + hidden + '. Это личные образы других героев, они остались в коллекции и видны у своих хозяев.' : '')); });

        const paper = el('section', 'spw-draw is-cover', '', right);
        el('h3', '', 'Что на обложке', paper);
        const wish = field(paper, 'Пожелание (необязательно)', growing(el('textarea')), 'col-wish'); wish.placeholder = 'Например: заснеженный лес и золотой свет'; wish.value = get(id).wish;
        const keepWish = () => { const item = get(id), next = wish.value.replace(/\s+/g, ' ').trim(); if (item && next !== item.wish) { const had = Boolean(item.idea); item.wish = next; retire(item); kit.saveState(); noScene(had); } };
        wish.addEventListener('change', keepWish);
        const scene = el('div', 'spw-scene', '', paper), setup = el('div', 'spw-draw-set', '', paper);

        // One quiet background makes the pictures of the outfits look like one series.
        const fold = el('details', 'spw-fold spw-wall-fold', '', right), foldHead = el('summary', '', '', fold), about = el('span', '', '', foldHead); foldHead.dataset.key = 'col-wall';
        el('strong', '', 'Общий фон для нарядов', about); const nowWall = el('small', '', '', about);
        const tellWall = () => { const { backdrop: text, place } = get(id) || {}; nowWall.textContent = place ? '«' + place.name + '»' + (place.wish ? ': ' + place.wish : '') : text || 'Обычный. Можно задать один фон на всю коллекцию'; }; tellWall(); fold.addEventListener('toggle', tellWall);
        const wall = el('section', 'spw-draw spw-wall', '', fold), rooms = el('div', 'spw-scenery', '', wall);
        const behind = field(wall, 'Какой фон', el('textarea'), 'col-behind', 'Опиши место, свет, время суток, настроение: так и нарисуется. По-русски можно, переведётся один раз. Встанет за нарядами, когда рисуешь их на герое или на манекене. Пусто — обычный фон.');
        behind.rows = 3; behind.placeholder = 'Например: размытый осенний парк, тёплый свет сзади, вечер'; behind.value = get(id).backdrop;
        const behindNote = behind.parentElement.querySelector('small'), twist = field(wall, 'Что изменить', growing(el('textarea')), 'col-twist'); twist.placeholder = 'Например: дождь, мрачно, холодный свет';
        fold.addEventListener('toggle', () => twist.grow());
        let asked = '', made = '', typed = false, turn = 0;
        const changedRooms = new Map();
        const words = () => flat(behind.value), roomNow = () => get(id)?.place;
        /** Ready words, not typed ones: of a place, or the former ones. */
        const putBehind = (text, english = '', place = null) => {
            const item = get(id); if (!item) return;
            typed = false; asked = made = ''; behind.value = text; settled = true;
            forget('c ' + id); if (item.place?.wish && roomReady(item.place)) changedRooms.set(item.place.id, item.place);
            const had = setBackdrop(item, text); item.backdropEnglish = english; if (place) item.place = place; else delete item.place;
            twist.value = place?.wish || ''; kit.saveState(); if (item.coverBackdrop) noScene(had);
            offer(); twist.grow(); tellWall();
        };
        async function moveTo(room, button) {
            keepBehind(); const mine = ++turn, here = roomNow();
            if (here?.id === room.id) { putBehind(here.before || ''); say(words() ? 'Прежний фон вернулся.' : 'Фон снова обычный.'); return; }
            const was = words(); if (room.long) say('Выбираю главное из длинного описания места…');
            button.setAttribute('aria-busy', 'true');
            const got = await kit.scenery.take(room.id); button.removeAttribute('aria-busy');
            // Another place was pressed, or other words were written meanwhile: they win.
            if (mine !== turn) return;
            if (!get(id) || get(id).backdrop !== was || words() !== was) { say(''); return; }
            if (!got) { say('У этого места нет описания. Открой его в «Местах» и напиши, что там есть.', true); return; }
            const before = here ? here.before : was;
            // Pressed away by accident: what was changed in it comes back too, without another request.
            const had = changedRooms.get(room.id), again = had?.text === got.text ? { wish: had.wish, applied: had.applied, changed: had.changed } : {};
            putBehind(again.changed || got.text, again.changed ? '' : got.english, { id: room.id, name: got.name, text: got.text, english: got.english, ...(before ? { before } : {}), ...again });
            say('За нарядами теперь «' + got.name + '».' + (got.trouble ? ' Описание взято целиком: ' + got.trouble : ''));
        }
        twist.addEventListener('input', () => { const room = roomNow(); if (room) { room.wish = flat(twist.value); settled = true; kit.saveState(); } });
        /** The field is left: the words of the place change, or come back when the wish is gone. */
        let failed = '';
        const keepTwist = async () => {
            const item = get(id), room = item?.place; if (!room) return;
            const shown = words(); tellWall();
            if (roomReady(room)) { if (staleRoom(item)) { const had = settleRoom(id); behind.value = item.backdrop; if (had) noScene(had); } return; }
            failed = '';
            behind.setAttribute('aria-busy', 'true'); say('Переписываю фон…');
            try {
                const had = await changeRoom(id, false);
                if (roomNow() !== room || !roomReady(room)) return;
                if (!typed && words() === shown) behind.value = get(id).backdrop;
                say(room.wish ? 'Фон переписан.' : ''); if (had && !thinking.has(id)) noScene(had);
            } catch (error) { if (roomNow() === room) { failed = room.wish || ''; say(String(error?.message || error), true); } }
            finally { behind.removeAttribute('aria-busy'); tellWall(); }
        };
        whenLeft(twist, keepTwist);
        function drawRooms() {
            const saved = kit.scenery.list(), here = roomNow(), list = here && !saved.some(room => room.id === here.id) ? [{ ...here, photo: '' }, ...saved] : saved, sign = JSON.stringify(list.map(room => [room.id, room.name, room.photo]));
            rooms.hidden = !list.length;
            if (rooms.dataset.sign !== sign) {
                rooms.dataset.sign = sign; rooms.replaceChildren();
                el('span', '', 'Взять из «Мест»', rooms); const strip = el('div', '', '', rooms); strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Место за нарядами');
                for (const { id: key, name: called, photo } of list) {
                    const button = el('button', '', '', strip), face = el('span', '', '', button); button.type = 'button'; button.dataset.key = 'col-room-' + key;
                    if (photo) { const image = el('img', '', '', face); image.alt = ''; image.loading = 'lazy'; image.src = photo; } else face.append(icon('picture'));
                    el('span', '', called, button); button.title = called;
                    button.addEventListener('click', () => { const room = kit.scenery.list().find(item => item.id === key) || roomNow(); if (room?.id === key) void moveTo(room, button); });
                }
            }
            for (const button of rooms.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.key === 'col-room-' + here?.id));
        }
        behind.addEventListener('input', () => { typed = true; offer(); });
        const keepBehind = () => { if (!typed) return; typed = false; const item = get(id), next = behind.value.replace(/\s+/g, ' ').trim(); if (item && next !== item.backdrop) { const had = setBackdrop(item, next); if (item.place) { forget('c ' + id); say(''); } delete item.place; settled = true; kit.saveState(); if (item.coverBackdrop) noScene(had); offer(); } };
        behind.addEventListener('change', keepBehind);
        behind.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); behind.blur(); } });
        const wallActs = el('div', 'spw-actions', '', wall);
        const invent = control(wallActs, 'Придумать', async () => {
            commit(); keepWish(); keepBehind(); settled = true;
            const now = get(id).backdrop, again = Boolean(made) && now === made;
            // The words in the field are the wish, unless they are the last answer of the model.
            if (!again) asked = now;
            made = await inventBackdrop(id, who, asked || get(id)?.wish || '', again ? made : '') || made;
            offer();
        }, { glyph: 'idea', key: 'col-behind-idea', title: 'Один запрос к текстовой модели. С пустым полем она придумает фон сама, а к твоим словам допишет детали' });
        const mine = control(wallActs, 'Вернуть мои слова', () => {
            const item = get(id);
            if (!item || jobs.has(id)) return;
            typed = false; behind.value = asked; const had = setBackdrop(item, asked); made = ''; kit.saveState(); if (item.coverBackdrop) noScene(had); offer(); invent.focus({ preventScroll: true });
        }, { className: 'is-quiet', key: 'col-behind-mine' });
        const both = el('label', 'spw-check', '', wall), onCover = el('input', '', '', both), bothCopy = el('span', '', '', both);
        onCover.type = 'checkbox'; onCover.dataset.key = 'col-behind-cover'; onCover.checked = get(id).coverBackdrop;
        el('strong', '', 'Учитывать фон в обложке', bothCopy);
        el('small', '', 'Место, свет и настроение отсюда получит модель, которая придумывает сцену обложки. Если они спорят с пожеланием, главнее пожелание. Только для этой коллекции.', bothCopy);
        onCover.addEventListener('change', () => {
            keepBehind();
            const item = get(id);
            if (!item) return;
            const had = Boolean(item.idea && item.backdrop);
            item.coverBackdrop = onCover.checked; settled = true;
            if (had) retire(item);
            kit.saveState(); if (item.backdrop) noScene(had);
        });
        /** The button says what will become of the words in the field. */
        const offer = () => {
            const now = behind.value.replace(/\s+/g, ' ').trim(), again = Boolean(made) && now === made;
            invent.querySelector('span').textContent = again ? 'Другой вариант' : now ? 'Дополнить мои слова' : 'Придумать';
            mine.hidden = !(again && asked); mine.disabled = jobs.has(id); drawRooms();
            // A place has one thing to say about it: what to change. The rest is for the own words.
            const room = roomNow(); twist.parentElement.hidden = !room; wallActs.hidden = behindNote.hidden = Boolean(room);
            if (room && document.activeElement !== twist && twist.value !== (room.wish || '')) { twist.value = room.wish || ''; twist.grow(); }
        };

        child.file = async file => {
            if (!file || jobs.has(id)) return;
            const before = settled; settled = true;
            try { say('Ставлю обложку…'); await setCover(id, await kit.storeImage(await kit.shrinkPhoto(file, 1280))); say('Обложка на месте.'); }
            catch (error) { settled = before; say(String(error?.message || error), true); }
        };
        const draw = (how = {}) => { commit(); keepWish(); keepBehind(); settled = true; void drawCover(id, { who, onMannequin, outfitId, ...how }); };
        const think = async () => {
            commit(); keepWish(); keepBehind(); settled = true; changed = false;
            const over = thinkScene(id, { who, outfitId, onMannequin });
            scene.querySelector('.spw-scene-wait button')?.focus({ preventScroll: true });
            await over;
            if (dialog.isConnected && document.activeElement === document.body) scene.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
        };
        /** What stands under the wish always says whether something is going on now. */
        function paintScene() {
            const item = get(id);
            clearTimeout(later); scene.replaceChildren(); queueMicrotask(() => watchStops(child.work));
            if (!item) return;
            if (thinking.has(id)) { changed = false; busyNote(el('div', 'spw-scene-wait', '', scene), id); return; }
            const busy = jobs.has(id), ready = sceneFor(item);
            if (ready) {
                changed = false;
                const said = el('div', 'spw-said is-raw', '', scene); el('small', '', item.ideaDrawn ? (item.cover && item.shot?.idea === item.idea ? 'Сцена этой обложки' : 'Прошлая сцена, сейчас на обложке другая картинка') : 'Придуманная сцена, картинки по ней ещё нет', said); el('p', '', item.idea, said).lang = 'en';
            } else if (painting.has(id)) el('p', 'spw-hint', 'Эта обложка дорисуется по прежним словам, новые войдут в следующую. Не нужна — останови.', scene);
            else el('p', 'spw-hint', changed ? 'Слова поменялись, прежняя сцена не подходит. Пока ничего не запущено.' : item.idea ? 'Промпт обложки изменился, прежняя сцена не подходит.' : 'Можно сначала придумать только сцену и прочитать её, а картинку тратить потом.', scene);
            const acts = el('div', 'spw-actions', '', scene);
            // The scene of the cover itself is repeated by «Только картинка», right under the cover.
            if (ready && item.ideaDrawn) { if (!item.cover || item.shot?.idea !== item.idea) askTwice(control(acts, 'Нарисовать эту же сцену', () => {}, { glyph: 'brush', className: 'is-quiet', key: 'col-same', title: 'Ещё одна картинка по этой сцене, без текстовой модели' }), 'Нарисовать 1 картинку?', () => draw({ scene: item.idea })).disabled = busy; }
            else if (ready) askTwice(control(acts, 'Нарисовать по этой сцене', () => {}, { glyph: 'brush', className: 'is-main', key: 'col-scene-draw' }), 'Нарисовать 1 картинку?', () => draw()).disabled = busy;
            control(acts, ready ? 'Придумать другую сцену' : 'Придумать сцену', () => void think(), { glyph: 'idea', className: ready ? 'is-quiet' : '', key: 'col-idea', title: 'Один запрос к текстовой модели, картинка не тратится' }).disabled = busy;
        }
        function paint() {
            const item = get(id);
            if (!item) { close(); return; }
            const busy = jobs.has(id);
            able = false;
            invent.disabled = busy;
            if (!typed) behind.value = item.backdrop;
            offer();
            left.replaceChildren(); setup.replaceChildren(); scene.replaceChildren();
            const stage = el('div', 'spw-bag is-open is-still', '', left), cloth = el('div', 'spw-bag-cloth', '', stage), face = el('div', 'spw-bag-face', '', cloth);
            paintFace(face, item, who);
            dye(headline(el('div', 'spw-bag-more', '', cloth), name.value.trim() || NEW_COLLECTION, count(outfitsOf(item, who).length)), item.id);
            const album = albumOf({ ...item, name: name.value.trim() || NEW_COLLECTION }, who);
            if (album.length) zoomable(cloth, album[0].label, () => album, album[0].src, { key: 'col-zoom' });
            busyNote(cloth, id);
            // Right under the cover: on a phone nobody scrolls past all the settings to draw once more.
            const go = el('div', 'spw-draw-go is-near', '', left);
            const acts = el('div', 'spw-actions', '', left);
            control(acts, item.cover ? 'Другая картинка' : 'Своя картинка', () => kit.pickFiles({}, ([file]) => child.file(file)), { glyph: 'camera', key: 'col-file', title: 'Можно перетащить сюда или вставить Ctrl+V' }).disabled = busy;
            if (item.before) control(acts, 'Вернуть прежнюю', () => { const live = get(id); [live.cover, live.before, live.shot, live.shotBefore] = [live.before, live.cover, live.shotBefore, live.shot]; kit.save(); }, { className: 'is-quiet', key: 'col-before' }).disabled = busy;
            else if (item.cover) control(acts, 'Убрать', () => { const live = get(id); live.before = live.cover; live.shotBefore = live.shot; live.cover = ''; live.shot = null; kit.save(); }, { className: 'is-quiet', key: 'col-none' }).disabled = busy;

            const seen = item.cover ? [] : outfitsOf(item, who).filter(outfit => outfitPicture(outfit, who));
            if (seen.length > 1 && closet().options.face === 'fan') {
                const strip = el('div', 'spw-choice', '', left); el('span', '', 'Какой образ впереди', strip);
                const row = el('div', 'spw-strip-row', '', strip); row.dataset.scroll = 'front'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Какой образ впереди');
                const front = seen.find(outfit => outfit.id === item.front) || seen[0];
                for (const outfit of seen) {
                    const chip = el('button', 'spw-mini', '', row); chip.type = 'button'; chip.dataset.key = 'col-front-' + outfit.id; chip.title = outfit.name;
                    chip.setAttribute('aria-pressed', String(outfit === front));
                    picture(el('span', 'spw-photo', '', chip), outfitPicture(outfit, who)); el('span', '', outfit.name, chip);
                    chip.addEventListener('click', () => { const live = get(id); if (!live) return; live.front = outfit.id; settled = true; kit.save(); });
                }
            }
            if (seen.length > 1) el('p', 'spw-hint', 'Обложки пока нет, карточка собрана из образов. Вид «' + FACES[closet().options.face][0] + '» меняется в настройках гардероба.', left);

            const outfits = outfitsOf(item, who).filter(outfit => outfit.pieces.length);
            if (!outfits.length) {
                go.remove(); wish.parentElement.hidden = true;
                el('p', 'spw-hint', 'Сначала положи в коллекцию образы с описанием вещей. Свою картинку можно поставить уже сейчас.', setup);
                return;
            }
            wish.parentElement.hidden = false;
            if (who?.inLibrary) choices(setup, 'Кто на обложке', 'col-who', onMannequin ? 'dummy' : 'person', [['person', who.name], ['dummy', 'Манекен']], value => { onMannequin = value === 'dummy'; picked = true; repaint(); });
            else el('p', 'spw-hint', 'На обложке будет манекен. Чтобы нарисовать героя, добавь его внешность в библиотеку.', setup);
            const strip = el('div', 'spw-choice', '', setup); el('span', '', 'В каком образе', strip);
            const row = el('div', 'spw-strip-row', '', strip); row.dataset.scroll = 'outfits'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'В каком образе');
            if (!outfits.some(outfit => outfit.id === outfitId)) outfitId = '';
            for (const outfit of [null, ...outfits]) {
                const chip = el('button', 'spw-mini', '', row); chip.type = 'button'; chip.dataset.key = 'col-outfit-' + (outfit?.id || 'any'); chip.title = outfit?.name || 'Каждый раз другой';
                chip.setAttribute('aria-pressed', String(outfitId === (outfit?.id || '')));
                const photo = el('span', 'spw-photo', '', chip), src = outfit && outfitPicture(outfit, who);
                if (src) picture(photo, src); else photo.append(icon(outfit ? 'hanger' : 'dice'));
                el('span', '', outfit?.name || 'Случайный', chip);
                chip.addEventListener('click', () => { outfitId = outfit?.id || ''; repaint(); });
            }
            if (onMannequin) {
                const fold = el('details', 'spw-prompt spw-dummy', '', setup), head = el('summary', '', '', fold), now = mannequinFor(look(), find(outfitId));
                el('span', '', 'Какой манекен', head); el('small', '', Object.keys(MANNEQUIN).map(key => MANNEQUIN[key][now[key]][0].toLowerCase()).join(', '), head);
                fold.open = dummyOpen; fold.addEventListener('toggle', () => { dummyOpen = fold.open; });
                const inner = el('div', 'spw-dummy-set', '', fold); inner.append(mannequinFigure(now));
                mannequinOptions(el('div', 'spw-dummy-opts', '', inner), find(outfitId), repaint);
            }
            able = true; paintScene();
            const button = askTwice(control(go, item.cover ? 'Нарисовать заново' : 'Нарисовать обложку', () => {}, { glyph: 'brush', className: 'is-main', key: 'col-draw' }), 'Нарисовать 1 картинку?', () => draw());
            button.disabled = busy;
            if (again()) {
                go.classList.add('is-pair');
                askTwice(control(go, 'Только картинка', () => {}, { glyph: 'picture', key: 'col-again', title: 'Ещё одна картинка по той же сцене, без текстовой модели' }), 'Нарисовать 1 картинку?', () => { const { note, ...how } = again() || {}; if (how.scene) draw(how); }).disabled = busy;
            }
            price(); go.append(cost, repeat);
        }
        const repaint = () => { keepPlace(dialog, body, paint); workLine(child.work, id); };
        child.render = repaint;

        const foot = el('div', 'spw-actions spw-foot', '', right);
        const gone = control(foot, 'Удалить коллекцию', () => kit.askDelete(gone, { title: 'Удалить «' + (get(id)?.name || '') + '»?', note: 'Пропадут коллекция и её обложка. Сами образы останутся.', run: () => { settled = true; void remove(id); close(); } }), { glyph: 'bin', className: 'is-danger', key: 'col-delete' });
        control(foot, fresh ? 'Дальше: добавить образы' : 'Готово', () => { settled = true; close(); }, { className: 'is-main', key: 'col-done' });
        const plain = node => node.value.replace(/\s+/g, ' ').trim();
        let released = null;
        /** Words that are being typed right now and are not saved yet: a promise that ends together with them. */
        child.typing = which => {
            const item = which === id && get(id), now = document.activeElement;
            if (!item || !(now === wish && plain(wish) !== item.wish || now === name && plain(name) && plain(name) !== item.name || item.coverBackdrop && (now === behind && plain(behind) !== item.backdrop || now === twist && staleRoom(item)))) return null;
            return new Promise(done => { released = done; for (const end of ['blur', 'change']) now.addEventListener(end, () => done(), { once: true }); });
        };
        child.keep = which => { if (which === id) { commit(); keepWish(); keepBehind(); } };
        child.leave = () => { commit(); keepWish(); released?.(); keepBehind(); clearTimeout(later); if (staleRoom(get(id)) && get(id).place.wish !== failed) void keepTwist(); };
        void closed.then(() => {
            const item = get(id);
            // An abandoned empty draft should not hang on the rail.
            if (item && !settled && !item.outfits.length && !item.cover) { closet().collections = closet().collections.filter(other => other.id !== id); if (bag === id) bag = ''; kit.save(); }
            // The next thing after a new collection is to fill it.
            else if (item && fresh && !item.outfits.length && kit.view()) enter(id);
        });
        repaint();
        if (fresh) name.focus({ preventScroll: true });
    }

    // The window of the mannequin -----------------------------------------------------

    /** One window for every picture of an outfit: on whom, from which side, before what. The hero or the mannequin is remembered until the page is reloaded. */
    let drawOn = 'hero', dummyOpen = false, thingsOpen = true;
    // What was left in or out by hand in this window: hero and outfit → thing → { drawn, off }. What is worn in the chat does not change.
    // `off`: whether it was taken off in the chat at that moment. Once that changes, the newer word counts and the pick is forgotten.
    const drawPicks = new Map();
    // «Ракурс» chosen by hand for an outfit of a hero: '' is «Авто». Forgotten with the page, like the picks.
    const drawViews = new Map();
    function openDraw(id, backKey, back = false) {
        if (!find(id) || !kit.view() || kit.view().child) return;
        const { dialog, body, close, child } = childWindow('Нарисовать образ', 'spi-wardrobe-editor spw-draw-window', backKey);
        let who = kit.person();
        const mine = () => (who?.key || '') + '\n' + id; // a common outfit is ticked for every hero apart
        body.classList.add('spw-draw-room');
        const hero = () => Boolean(who?.inLibrary) && drawOn === 'hero', slot = () => hero() ? back ? fromBehind(who.key) : who.key : back ? fromBehind(ON_MANNEQUIN) : ON_MANNEQUIN;
        const drawn = outfit => outfit?.tryOns[slot()];
        let figure = false, had = drawn(find(id)); // the drawing is shown until something is changed
        // The thing that is being rewritten: { id, was, typed }. What is typed outlives a redraw, `was` is the way back.
        let editing = null, commit = () => {}, painting = false;
        /** The things this very picture may show, as they are ticked now. */
        function things() {
            const outfit = find(id), whole = hero() ? kit.drawable(who, id) : { pieces: outfit.pieces.filter(piece => !isPaint(piece)), off: kit.drawable(who, id).off }, picks = drawPicks.get(mine());
            const taken = piece => { const off = whole.off.has(piece.id), pick = picks?.get(piece.id); return pick && pick.off === off ? pick.drawn : !off; };
            const without = new Set(whole.pieces.filter(piece => !taken(piece)).map(piece => piece.id));
            // From behind only what is seen from there is offered; if nothing is, the drawing itself says so.
            const seen = back ? whole.pieces.filter(piece => backPieces([piece]).length) : whole.pieces;
            const left = whole.pieces.filter(taken), young = hero() && Boolean(who?.young);
            const plain = young && youngWear(left).plain;
            return { all: seen, on: seen.filter(piece => !without.has(piece.id)), without, off: whole.off, plain, naked: hero() && stripped(whole.pieces, left), bare: !hero() || plain ? '' : young ? youngHint(bareParts(whole.pieces, youngWear(left).pieces), who?.boy) : bareHint(bareParts(whole.pieces, left)) };
        }
        /** The same for a young person: plain clothes come instead of what is left out, a boy may stay with a bare torso. */
        function youngHint({ upper, lower, chest, all, none }, boy) {
            if (all || none) return (all ? 'Снято всё' : 'В образе нет одежды') + '. Герой юный, поэтому на картинке будут простые белая майка и шорты.';
            const vest = upper && !chest && !boy;
            if (!vest && !lower) return upper ? 'Верх снят: мальчик будет с голым торсом.' : '';
            return 'Герой юный, поэтому вместо снятого ' + (vest && lower ? 'будут простые белая майка и шорты' : vest ? 'верха будет простая белая майка' : 'низа будут простые шорты') + (upper && boy ? ', торс останется голым' : '') + '.';
        }
        /** What the artist is told of a grown-up person whose top or bottom is left out. */
        function bareHint({ upper, lower, chest, hips, open: coat, all, none }) {
            if (all || none) return (all ? 'Снято всё' : 'В образе нет одежды') + ', поэтому персонаж будет обнажён. Из карточки добавятся теги «Под одеждой» и NSFW, если они там есть.';
            if (!upper && !lower) return '';
            const what = upper && lower ? 'Верх и низ сняты' : upper ? 'Верх снят' : 'Низ снят', intimate = upper && !chest || lower && !hips;
            const told = upper && lower && !chest && !hips && !coat ? ['герой будет без одежды']
                : [upper ? (chest ? 'сверху останется бельё' : coat ? 'под верхней одеждой будет голое тело' : 'кофта не дорисуется') : '', lower ? (hips ? 'снизу останется бельё' : 'штаны не дорисуются') : ''].filter(Boolean);
            return what + ': ' + told.join(', ') + '. Из карточки добавятся теги «Под одеждой»' + (intimate ? ' и NSFW' : '') + ', если они там есть.';
        }
        /** The words of one thing. They are saved where the thing lies, so the outfit in the wardrobe and in the chat has them at once. */
        function thingWords(parent, piece) {
            const box = el('div', 'spw-draw-words', '', parent), live = () => kit.stored.get(id, piece), home = kit.stored.home(id, piece), typed = editing.typed, table = Boolean(piece.look), paint = isPaint(piece);
            const field = (label, node, key, value, note = '') => { const wrap = el('label', 'spw-field', '', box); el('span', '', label, wrap); wrap.append(node); if (note) el('small', '', note, wrap); node.dataset.key = 'draw-' + key + '-' + piece.id; node.value = typed[key] ?? value(live()); node.addEventListener('input', () => { typed[key] = node.value; tell(); }); fields.push([node, key, value]); return node; };
            const fields = [], area = () => growing(el('textarea')), tile = parent.querySelector('.spw-tile'), mark = tile?.querySelector('.spw-mark');
            field('Название', area(), 'label', item => item.label);
            field(paint && hasFar(piece.slot) ? 'Подробно, для портрета' : 'Описание для художника', area(), 'text', item => item.text, 'Можно по-русски: переведётся само перед картинкой.');
            if (paint && hasFar(piece.slot)) field('Издалека', area(), 'brief', item => item.brief ?? paintHead(item.text)).placeholder = 'не рисуется';
            // Seen from behind the artist gets these words instead of the description.
            if (back && !paint) field('Как выглядит сзади', area(), 'back', item => item.back || '').placeholder = 'Не описано, возьмётся описание спереди';
            if (!paint) { const slot = kit.partChoice(box, live().slot); slot.setAttribute('aria-label', 'Часть образа'); slot.dataset.key = 'draw-slot-' + piece.id; slot.addEventListener('change', () => { typed.slot = slot.value; keep(); repaint(); }); }
            const told = el('p', 'spw-hint spw-draw-told', '', box);
            const acts = el('div', 'spw-actions', '', box), undo = control(acts, 'Вернуть как было', () => { forget(); editing.former = null; kit.stored.put(id, piece, editing.was); child.say('Вернулось как было.'); repaint(); }, { className: 'is-quiet', key: 'draw-undo' });
            const former = control(acts, 'Оставить прежнее описание', () => { if (!editing.former) return; const { text, back, brief } = editing.former; forget(); editing.former = null; kit.stored.put(id, piece, { ...live(), text, back, brief }); repaint(); }, { className: 'is-quiet', key: 'draw-former' });
            control(acts, 'Готово', () => { keep(); editing = null; repaint(); }, { className: 'is-main', glyph: 'check', key: 'draw-edit-done' });
            /** What the player sees while typing: the drawing follows the words, and the line under them says where they go. */
            function tell() {
                const item = live(); if (!item) return;
                const next = reworded(item, typed, { table })?.piece || item;
                tile?.show({ ...piece, ...next }); if (mark) tile.append(mark); parent.querySelector('.spw-piece-name').textContent = next.label;
                undo.hidden = sameThing(next, editing.was); former.hidden = !editing.former;
                told.textContent = editing.former ? 'Название новое, поэтому и описание взято из него. Прежнее было: «' + editing.former.text + '».' : table ? 'Вещь со столика, «' + home.name + '». Поменяется и там, и у всех образов с ней.' : 'Сохраняется в образе «' + home.name + '»' + (kit.wearing(who)?.outfit.id === id ? ', он сейчас надет в чате.' : '.');
            }
            const forget = () => { for (const key of Object.keys(typed)) delete typed[key]; };
            function keep() {
                const item = editing && live(); if (!item || !Object.keys(typed).length) return;
                const change = reworded(item, typed, { table }); forget();
                if (change) {
                    editing.former = change.named ? structuredClone(item) : null; kit.stored.put(id, piece, change.piece);
                    if (change.turned) child.say('Описание сзади было про прежнюю вещь, поэтому снято.');
                }
                for (const [node, , value] of fields) { node.value = value(live()); node.grow?.(); }
                tell();
            }
            // The browser says nothing of words that stood in the field before it was drawn anew, so the way out of the field counts as well.
            for (const [node] of fields) for (const type of ['change', 'blur']) node.addEventListener(type, () => { if (!painting) keep(); });
            commit = keep;
            tell();
        }
        function thingList(parent, { all, on, without, off, plain, bare }) {
            const fold = el('details', 'spw-fold', '', parent), head = el('summary', '', '', fold), about = el('span', '', '', head); head.dataset.key = 'draw-things';
            el('strong', '', 'Что рисовать: ' + (on.length === all.length ? 'всё' : on.length + ' из ' + all.length), about);
            el('small', '', on.map(piece => piece.label).join(', ') || 'ничего не отмечено', about);
            fold.open = thingsOpen; fold.addEventListener('toggle', () => { thingsOpen = fold.open; });
            const set = (list, value) => { const picks = drawPicks.get(mine()) || new Map(); for (const piece of list) picks.set(piece.id, { drawn: value, off: off.has(piece.id) }); drawPicks.set(mine(), picks); repaint(); };
            if (plain) el('p', 'spw-hint', 'Герой юный, поэтому без одежды не рисуется: на картинке будут простые белая футболка и шорты.', parent);
            else if (bare) el('p', 'spw-hint', bare, parent);
            const grid = el('div', 'spw-draw-list', '', fold); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Что рисовать на этой картинке');
            for (const piece of all) {
                const taken = !without.has(piece.id), row = el('div', 'spw-draw-thing', '', grid), node = el('button', 'spw-piece', '', row), item = kit.stored.get(id, piece);
                node.type = 'button'; node.dataset.key = 'draw-thing-' + piece.id; node.setAttribute('aria-pressed', String(taken)); node.title = taken ? 'Не рисовать' : 'Рисовать';
                el('span', 'spw-mark', '', kit.tile(node, piece, who)).append(icon('check'));
                el('span', 'spw-piece-name', piece.label, node).lang = 'ru';
                node.addEventListener('click', () => set([piece], !taken));
                if (!item) continue;
                const opened = editing?.id === piece.id, pen = control(row, 'Изменить: ' + piece.label, () => {
                    editing = opened ? null : { id: piece.id, was: structuredClone(item), typed: {} }; child.say(''); repaint();
                    if (!opened) dialog.querySelector('.spw-draw-words')?.scrollIntoView({ block: 'nearest' });
                }, { glyph: opened ? 'check' : 'pencil', iconOnly: true, className: 'is-quiet', key: 'draw-edit-' + piece.id });
                pen.setAttribute('aria-expanded', String(opened));
                if (opened) thingWords(row, piece);
            }
            const foot = el('div', 'spw-draw-list-foot', '', fold); el('small', '', 'Галочки только для этой картинки. Карандаш меняет саму вещь, и в образе тоже.', foot);
            if (on.length < all.length) control(foot, 'Отметить всё', () => set(all, true), { className: 'is-quiet', key: 'draw-things-all' });
        }
        const turnTo = () => { had = drawn(find(id)); figure = false; repaint(); };
        function paint() {
            const outfit = find(id);
            if (!outfit) { close(); return; }
            // A card made in the library just now gives the same person another key.
            who = kit.view()?.roster?.find(item => item.key === who?.key) || kit.person() || who;
            const chosen = things(), ready = drawn(outfit), busy = jobs.has(id), onHero = hero(), cover = (onHero ? 'tryon' : 'mannequin') + (back ? '-back' : ''), title = outfit.name + ': ' + (onHero ? who.name : 'манекен') + (back ? ', сзади' : '');
            if (ready !== had) { had = ready; figure = false; }
            body.replaceChildren();
            // The picture, whom and how to draw beside it, then the buttons. The long list of things is under them: nobody scrolls past it to draw.
            el('h3', 'spw-draw-name', outfit.name, body);
            const left = el('div', 'spw-draw-pic', '', body), set = el('div', 'spw-draw-set', '', body), acts = el('div', 'spw-draw-acts', '', body), pickBox = el('div', 'spw-draw-things', '', body), more = el('div', 'spw-draw-more', '', body);
            const choice = text => { const row = el('div', 'spw-choice', '', set); el('span', '', text, row); return row; };
            const whom = el('div', 'spw-source-pick is-two', '', choice('На ком')); whom.setAttribute('role', 'group'); whom.setAttribute('aria-label', 'На ком рисуем');
            for (const [value, text] of [['hero', who?.name || 'Герой'], ['dummy', 'Манекен']]) {
                const node = control(whom, text, () => { drawOn = value; turnTo(); }, { title: text, key: 'draw-on-' + value }); node.setAttribute('aria-pressed', String((value === 'hero') === onHero));
                if (value === 'hero' && !who?.inLibrary) { node.disabled = true; node.title = 'Нужна внешность героя в библиотеке'; }
            }
            const shown = ready && !figure, stage = el('div', 'spw-stage' + (shown ? ' is-drawn' : onHero ? ' is-waiting' : ''), '', left);
            if (shown) { picture(stage, ready, title); zoomable(stage, title, () => picturesOf(outfit), ready, { key: 'draw-zoom' }); }
            else if (onHero) { const src = outfitPicture(outfit, who); if (src) picture(stage, src, ''); else stage.append(icon('hanger')); el('span', '', 'Ещё не нарисовано', stage); }
            else stage.append(mannequinFigure(mannequinFor(look(), lessThings(outfit, chosen.without))));
            busyNote(stage, id);
            if (hasClothes(outfit.pieces)) kit.sideSwitch(choice('С какой стороны'), back, value => { back = value; turnTo(); }, 'draw-side');
            if (outfit.pieces.length) drawBackdrop(set, outfit, who, 'draw');
            // «Авто» goes by the lowest thing that is drawn: without shoes nobody needs the feet.
            const auto = autoFrame(chosen.on, chosen.naked ? 'nude' : ''), view = drawViews.get(mine()) || '', frameNow = () => { const { on, naked } = things(); return view || autoFrame(on, naked ? 'nude' : ''); }; // the words may change until the press
            if (outfit.pieces.length && (onHero || hasClothes(outfit.pieces))) pickBox.append(createViewPill(document, { value: view, auto: { frame: auto, why: autoReason(auto) }, key: 'draw-view', pick: value => { if (value) drawViews.set(mine(), value); else drawViews.delete(mine()); turnTo(); } }));
            if (chosen.all.length) thingList(pickBox, chosen);
            // On a person everything may be left out (the hint says what comes then); an empty mannequin is nothing to draw.
            const go = el('div', 'spw-draw-go is-near', '', acts), nothing = chosen.all.length > 0 && !chosen.on.length && !chosen.naked;
            if (!outfit.pieces.length) el('p', 'spw-hint is-warn', 'Вещи не описаны, рисовать пока нечего. Открой «Изменить» и опиши их.', go);
            else {
                // The price stands on the button itself, so it does not have to ask once more.
                const paintIt = control(go, busy ? 'Рисую…' : ready ? 'Нарисовать заново' : 'Нарисовать', () => { paintIt.disabled = true; void (onHero ? kit.tryOn(who, id, undefined, back, chosen.without, frameNow()) : drawMannequin(id, who, undefined, back, chosen.without, frameNow())); }, { glyph: 'brush', className: 'is-main', key: 'draw-go' });
                paintIt.disabled = busy || nothing; if (!busy) el('small', '', nothing ? 'отметь хотя бы одну вещь' : '1 картинка', paintIt);
            }
            if (ready && outfit.photo) {
                const on = outfit.cover === cover;
                control(go, on ? 'Вернуть фото на вешалку' : 'Повесить на вешалку', () => { const live = find(id); live.cover = on ? 'photo' : cover; kit.save(); say(on ? 'На вешалке снова фото.' : 'На вешалке теперь эта картинка. Само фото одежды осталось.'); }, { glyph: 'hanger', key: 'draw-hang' });
            }
            if (!onHero) {
                const rest = lessThings(outfit, chosen.without), now = mannequinFor(look(), rest), fold = el('details', 'spw-fold', '', more), head = el('summary', '', '', fold), about = el('span', '', '', head); head.dataset.key = 'draw-dummy';
                el('strong', '', 'Какой манекен', about); el('small', '', Object.keys(MANNEQUIN).map(key => MANNEQUIN[key][now[key]][0].toLowerCase()).join(', '), about);
                fold.open = dummyOpen; fold.addEventListener('toggle', () => { dummyOpen = fold.open; });
                mannequinOptions(el('div', 'spw-dummy-opts', '', fold), rest, () => { figure = true; repaint(); });
                if (outfit.pieces.length) kit.miniStyles.line(more, 'dummy');
            }
            if (back) { const box = el('section', 'spw-draw', '', more); el('h3', '', 'Что видно сзади', box); kit.backTools(box, outfit, 'draw-back'); }
            if (!who?.inLibrary && who) { const line = el('p', 'spw-hint', 'Чтобы рисовать на ' + who.name + ', нужна внешность в библиотеке.', more); line.after(control(more, 'Добавить в библиотеку', kit.openLibrary, { key: 'to-library' })); }
        }
        const repaint = () => { commit = () => {}; painting = true; try { keepPlace(dialog, body, paint); } finally { painting = false; } workLine(child.work, id); };
        child.render = repaint; repaint();
        // Closed in the middle of a word: the field reports it before it goes.
        child.leave = () => commit();
        // An iPhone leaves the cursor in the field when a button is pressed, and the field reports nothing: the words are saved before any button does its work.
        dialog.addEventListener('click', event => { if (!event.target.closest?.('label')) commit(); }, true);
    }

    return {
        openDraw, openCollection, homes, pills, dye, toCollection, backdropWords, drawBackdrop, sampleFace,
        opened: () => inside, back: leave,
        /** New photos hung while a collection is open belong to it. */
        takeFrom(id, outfit) {
            const item = get(id); if (!item?.outfits.includes(outfit.id)) return;
            item.outfits = item.outfits.filter(other => other !== outfit.id); kit.save(); say('«' + outfit.name + '»: убран из «' + item.name + '», но остался в гардеробе.');
        },
        adopt: (outfit, id) => { const item = id && get(id); if (item && !item.outfits.includes(outfit.id)) item.outfits.push(outfit.id); },
        reset: () => { inside = ''; picking = false; colour = ''; needle = ''; scrolled = 0; },
        draw: (side, who) => {
            const item = inside && collectionsFor(closet(), who).find(one => one.id === inside);
            if (!item) { inside = ''; picking = false; drawBags(side, who); } else drawInside(side, who, item);
        },
    };
}
