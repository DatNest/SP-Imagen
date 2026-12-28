// An outfit put together from the things of the outfits that hang here already: the skirt of one, the shoes of another.
// Things are copied with their descriptions, the old outfits stay as they are, and no model is asked.
import { CLOSET_SLOTS, closetId, looksPartial, outfitPicture, outfitsFor } from './wardrobe-closet.js';
import { isPaint } from './wardrobe-paint.js';
import { garmentFigure } from './garment-art.js';

const SLOTS = Object.keys(CLOSET_SLOTS);
const place = slot => { const at = SLOTS.indexOf(slot); return at < 0 ? SLOTS.length : at; };
const plain = text => String(text || '').toLocaleLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
/** The same words mean the same thing, whatever outfit it hangs in. */
export const thingWords = piece => plain(piece.text || piece.label);

/**
 * Every garment of these outfits once, the newest first: [{ key, slot, piece, outfit, names, outfits }].
 * `outfit`: where it was seen, `names` and `outfits`: every outfit that has it. The picture of an outfit of this one thing is the picture of the thing.
 * Make-up, hair and nails are not here: they are put together on the dressing table.
 */
export function mixThings(outfits) {
    const things = new Map();
    for (const outfit of [...outfits].sort((a, b) => b.createdAt - a.createdAt)) for (const piece of outfit.pieces) {
        if (isPaint(piece)) continue;
        const key = thingWords(piece), had = things.get(key);
        if (!had) { things.set(key, { key, slot: piece.slot, piece, outfit, names: [outfit.name], outfits: [outfit] }); continue; }
        if (!had.names.includes(outfit.name)) had.names.push(outfit.name);
        if (!had.outfits.includes(outfit)) had.outfits.push(outfit);
        // The copy that knows how the thing looks from behind is the better one.
        if (typeof had.piece.back !== 'string' && typeof piece.back === 'string') had.piece = { ...piece, slot: had.slot };
    }
    return [...things.values()];
}
/** The chosen things as the pieces of an outfit, dressed from the coat to the bag. */
export const mixPieces = things => [...things].sort((a, b) => place(a.slot) - place(b.slot)).map(thing => ({ ...structuredClone(thing.piece), slot: thing.slot, id: closetId('p') }));
/** The name of an outfit nobody has named. */
export function mixName(things) {
    const names = [...things].sort((a, b) => place(a.slot) - place(b.slot)).map(thing => thing.piece.label);
    return names.slice(0, 2).join(' + ') + (names.length > 2 ? ' и ещё ' + (names.length - 2) : '');
}
/** The category most of the things come from. */
export function mixType(things) {
    const count = new Map();
    for (const { outfit } of things) count.set(outfit.type, (count.get(outfit.type) || 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || 'other';
}
// Two pairs of shoes are not worn at once. Hats with earrings, stockings with a bra and bags with belts are.
const ONE = new Set(['outer', 'full', 'top', 'bottom', 'shoes']);
/** What of the outfit gives its place to the chosen things. A dress takes the place of a top and a skirt, and the other way round. */
export function mixGone(pieces, things) {
    const fresh = new Set(things.map(thing => thing.slot));
    if (fresh.has('top') || fresh.has('bottom')) fresh.add('full');
    else if (fresh.has('full')) { fresh.add('top'); fresh.add('bottom'); }
    return pieces.filter(piece => ONE.has(piece.slot) && fresh.has(piece.slot));
}
/** New shoes stand where the old ones stood, the rest comes to the end. */
export function mixInto(pieces, gone, fresh) {
    const left = [...fresh], out = [];
    for (const piece of pieces) {
        if (!gone.has(piece.id)) { out.push(piece); continue; }
        for (let at = left.findIndex(item => item.slot === piece.slot); at >= 0; at = left.findIndex(item => item.slot === piece.slot)) out.push(...left.splice(at, 1));
    }
    // Nothing goes after the make-up of the photo: clothes stay together.
    const end = out.findIndex(isPaint);
    out.splice(end < 0 ? out.length : end, 0, ...left);
    return out;
}

const SOME = 12, PORTION = 60;

export function createMix(kit) {
    const { el, control, icon, plural, picture, closet, find, say } = kit;
    const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
    const sources = (person, target) => (person ? outfitsFor(closet(), person) : closet().outfits).filter(outfit => outfit.id !== target);
    const count = (person, target = '') => mixThings(sources(person, target)).length;
    // A window closed by accident keeps what was marked, until the page is reloaded.
    const kept = new Map();

    /** `target`: the outfit that takes the things, without it they become a new one. `done`: what to do with the result. */
    function open({ person, target = '', done }) {
        const { dialog, close, closed } = kit.shell(target ? 'Взять из другого образа' : 'Образ из моих вещей', 'spi-wardrobe spw-mix', { back: true });
        kit.theme(dialog);
        const place = (target || 'new') + '|' + (person?.key || ''), state = kept.get(place) || { chosen: new Map(), stay: new Set(), name: '' };
        kept.set(place, state);
        const { chosen, stay } = state;
        const body = el('div', 'spw-mix-body', '', dialog), top = el('div', 'spw-mix-top', '', body), chips = el('div', 'spw-chips spw-mix-parts', '', body), list = el('div', 'spw-mix-list', '', body);
        const tray = el('div', 'spw-mix-tray', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Часть образа');
        let things = [], part = '', needle = '', more = null, title = null, search = null;
        const child = { render: () => { read(); draw(); }, say: (text, error) => { status.textContent = text; status.classList.toggle('is-error', Boolean(error)); } };
        const view = kit.view(); if (view) view.child = child;
        void closed.then(() => { more?.disconnect(); if (!chosen.size && !state.name) kept.delete(place); const now = kit.view(); if (now?.child === child) now.child = null; });

        const read = () => {
            things = mixThings(sources(person, target));
            const has = new Set((find(target)?.pieces || []).map(thingWords));
            for (const thing of things) thing.had = has.has(thing.key);
            for (const key of has) chosen.delete(key);
        };
        const picked = () => [...chosen.values()];
        const gone = () => mixGone(find(target)?.pieces || [], picked());
        const matching = () => { const words = plain(needle); return things.filter(thing => !words || [thing.piece.label, thing.piece.text, ...thing.names].some(text => plain(text).includes(words))); };

        if (!target) {
            const named = el('label', 'spw-field', '', top); el('span', '', 'Название образа', named);
            title = el('input', '', '', named); title.type = 'text'; title.value = state.name; title.dataset.key = 'mix-name';
            title.addEventListener('input', () => { state.name = title.value; });
        }

        /** The outfit with a picture tells more than the newest one: an outfit put together of things has no picture yet. */
        const seen = (thing, alone) => thing.outfits.find(outfit => (outfit.pieces.length === 1) === alone && outfitPicture(outfit, person));
        /** What the thing looks like: its own picture, or the drawing of such a garment. */
        function shot(parent, thing) {
            const drawing = () => { parent.classList.add('is-drawn'); parent.append(garmentFigure({ ...thing.piece, slot: thing.slot })); };
            const alone = seen(thing, true), src = alone && outfitPicture(alone, person);
            if (!src) { drawing(); return; }
            picture(parent, src).addEventListener('error', () => { parent.querySelector('.spw-lost')?.remove(); drawing(); }, { once: true });
        }
        function card(grid, thing) {
            const cell = el('div', 'spw-mix-cell', '', grid), node = el('button', 'spw-take-card is-small', '', cell);
            node.type = 'button'; node.dataset.key = 'mix-' + thing.key; node.setAttribute('aria-pressed', String(chosen.has(thing.key))); node.disabled = thing.had;
            const photo = el('span', 'spw-photo', '', node); shot(photo, thing);
            el('span', 'spw-take-tick', '', photo).append(icon('check'));
            const copy = el('span', 'spw-title', '', node); el('strong', '', thing.piece.label, copy).lang = 'ru';
            el('small', '', thing.had ? 'уже в этом образе' : thing.names.length > 1 ? 'в ' + plural(thing.names.length, 'образе', 'образах', 'образах') : 'из «' + thing.outfit.name + '»', copy);
            node.addEventListener('click', () => toggle(thing, photo));
            // Whose drawing it is, one sees best on the outfit itself.
            const outfit = seen(thing, false), src = outfit && !seen(thing, true) && outfitPicture(outfit, person);
            if (!src) return;
            const from = el('button', 'spw-mix-from', '', cell); from.type = 'button'; from.title = 'Посмотреть образ «' + outfit.name + '»'; from.setAttribute('aria-label', from.title);
            picture(from, src).addEventListener('error', () => from.remove(), { once: true });
            from.addEventListener('click', () => kit.enlarge(from, kit.picturesOf(outfit), src));
        }
        function draw() {
            const at = body.scrollTop, active = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : '';
            more?.disconnect(); more = null;
            const found = matching(), groups = SLOTS.map(slot => [slot, found.filter(thing => thing.slot === slot)]).filter(([, items]) => items.length);
            if (part && !groups.some(([slot]) => slot === part)) part = '';
            if (!search && things.length >= SOME) search = kit.searchField(top, needle, value => { needle = value; draw(); body.scrollTop = Math.min(body.scrollTop, chips.offsetTop); });
            chips.replaceChildren(); chips.hidden = groups.length < 2;
            for (const [slot, label, size] of [['', 'Всё', found.length], ...groups.map(([slot, items]) => [slot, CLOSET_SLOTS[slot], items.length])]) {
                const chip = control(chips, label, () => { part = slot; draw(); toList(); }, { key: 'mix-part-' + slot }); chip.setAttribute('aria-pressed', String(part === slot)); el('small', '', String(size), chip);
            }
            list.replaceChildren();
            if (!groups.length) {
                const bare = el('div', 'spw-take-bare', '', list); bare.append(icon('hanger'));
                el('strong', '', things.length ? 'Ничего не нашлось' : 'Вещей пока нет', bare);
                el('span', '', things.length ? 'Поищи другим словом: ищу в названиях, описаниях и образах.' : 'Сначала повесь образы с фото или словами, и их вещи появятся здесь.', bare);
            }
            const single = groups.length === 1;
            for (const [slot, items] of groups) {
                if (part && part !== slot) continue;
                const whole = part === slot || single, box = el('section', 'spw-mix-part', '', list); el('h3', '', CLOSET_SLOTS[slot], box);
                const grid = el('div', 'spw-mix-grid', '', box);
                if (!whole) {
                    // One more would take as much room as the button.
                    const shown = items.length > SOME ? items.slice(0, SOME) : items;
                    for (const thing of shown) card(grid, thing);
                    if (shown.length < items.length) control(box, 'Показать все: ' + items.length, () => { part = slot; draw(); toList(); }, { className: 'is-quiet', key: 'mix-all-' + slot });
                    continue;
                }
                let hung = 0;
                const next = control(box, '', () => hang(), { className: 'is-quiet', key: 'mix-more' });
                const hang = () => { for (const thing of items.slice(hung, hung + PORTION)) card(grid, thing); hung = Math.min(items.length, hung + PORTION); next.hidden = hung >= items.length; next.querySelector('span').textContent = 'Показать ещё: ' + (items.length - hung); };
                hang();
                if (typeof IntersectionObserver === 'function' && !next.hidden) { more = new IntersectionObserver(seen => { if (seen.some(entry => entry.isIntersecting)) { hang(); if (next.hidden) more?.disconnect(); } }, { root: body, rootMargin: '300px' }); more.observe(next); }
            }
            drawTray(); body.scrollTop = at;
            if (active && !dialog.contains(document.activeElement)) dialog.querySelector('[data-key="' + CSS.escape(active) + '"]')?.focus({ preventScroll: true });
        }
        /** Another part of the outfit begins from its first thing. */
        const toList = () => { if (body.scrollTop > chips.offsetTop) body.scrollTop = chips.offsetTop; };
        function toggle(thing, photo) {
            const on = !chosen.has(thing.key);
            if (on) chosen.set(thing.key, { ...thing, piece: structuredClone(thing.piece) }); else chosen.delete(thing.key);
            dialog.querySelector('[data-key="' + CSS.escape('mix-' + thing.key) + '"]')?.setAttribute('aria-pressed', String(on));
            child.say(''); drawTray();
            const put = on && !calm() && tray.querySelector('[data-thing="' + CSS.escape(thing.key) + '"]');
            if (!put || !photo) return;
            // The thing comes from its card to the tray.
            put.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            const from = photo.getBoundingClientRect(), to = put.getBoundingClientRect();
            put.animate([{ transform: 'translate(' + (from.left + from.width / 2 - to.left - to.width / 2) + 'px,' + (from.top + from.height / 2 - to.top - to.height / 2) + 'px) scale(' + (from.width / to.width).toFixed(2) + ')', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
        }
        function drawTray() {
            const active = tray.contains(document.activeElement) ? document.activeElement.dataset.key : '', left = tray.querySelector('.spw-mix-lay')?.scrollLeft || 0;
            tray.replaceChildren();
            const items = picked().sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)), old = gone(), leaves = old.filter(piece => !stay.has(piece.id));
            if (title) title.placeholder = items.length ? mixName(items) : 'Например: прогулка у моря';
            const row = el('div', 'spw-mix-row', '', tray), lay = el('div', 'spw-mix-lay', '', row);
            lay.setAttribute('role', 'group'); lay.setAttribute('aria-label', 'Уже выбрано');
            if (!items.length) el('p', 'spw-hint', target ? 'Нажми на вещь, и она появится здесь. Старый образ не изменится, вещь копируется.' : 'Нажимай на вещи, и образ соберётся здесь. Старые образы не изменятся, вещи копируются.', lay);
            for (const thing of items) {
                const node = el('button', 'spw-mix-put', '', lay); node.type = 'button'; node.dataset.thing = thing.key; node.dataset.key = 'mix-out-' + thing.key;
                node.title = 'Убрать: ' + thing.piece.label; node.setAttribute('aria-label', node.title);
                shot(el('span', 'spw-photo', '', node), thing); el('span', 'spw-mix-off', '', node).append(icon('cross'));
                node.addEventListener('click', () => toggle(thing));
            }
            if (items.length > 1) control(row, 'Очистить', () => { chosen.clear(); stay.clear(); draw(); }, { className: 'is-quiet', key: 'mix-clear' });
            if (old.length) {
                const box = el('div', 'spw-mix-old', '', tray); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Что было в образе'); el('small', '', 'Вместо того, что было:', box);
                for (const piece of old) {
                    const out = !stay.has(piece.id), chip = control(box, piece.label, () => { if (out) stay.add(piece.id); else stay.delete(piece.id); drawTray(); }, { key: 'mix-stay-' + piece.id, title: out ? 'Оставить в образе' : 'Убрать из образа' });
                    chip.setAttribute('aria-pressed', String(out)); el('small', '', out ? 'уйдёт' : 'останется', chip);
                }
            }
            const size = plural(items.length, 'вещь', 'вещи', 'вещей');
            const go = control(tray, !items.length ? 'Отметь вещи' : target ? (leaves.length ? 'Заменить: ' : 'Добавить: ') + size : 'Собрать образ: ' + size, () => finish(items, new Set(leaves.map(piece => piece.id))), { className: 'is-main', glyph: items.length ? 'hanger' : '', key: 'mix-go' });
            go.disabled = !items.length;
            lay.scrollLeft = left;
            if (active) (tray.querySelector('[data-key="' + CSS.escape(active) + '"]') || go).focus({ preventScroll: true });
        }
        let ended = false;
        function finish(items, out) {
            if (!items.length || ended) return; // two quick presses are one outfit
            let after = null;
            try { after = done({ things: items, pieces: mixPieces(items), gone: out, name: state.name.replace(/\s+/g, ' ').trim() || mixName(items) }); }
            catch (error) { child.say(String(error?.message || error), true); return; }
            ended = true; chosen.clear(); stay.clear(); state.name = '';
            // The window under this one tells what has happened.
            void closed.then(() => after?.()); close();
        }
        read();
        // What was marked last time may have been rewritten or thrown away since then.
        for (const key of [...chosen.keys()]) { const now = things.find(thing => thing.key === key); if (now) chosen.set(key, { ...now, piece: structuredClone(now.piece) }); else chosen.delete(key); }
        draw();
        return { close };
    }

    /** A new outfit on the rail. `bag`: the collection it belongs to from the start. */
    const create = (person, bag = '') => open({ person, done: ({ things, pieces, name }) => {
        const filter = kit.type(), outfit = kit.newOutfit(person, { name, type: filter || mixType(things), pieces });
        outfit.partial = looksPartial(outfit.type, outfit.pieces); kit.adopt(outfit, bag); kit.save();
        return () => { kit.hung(outfit); say('«' + outfit.name + '» висит в гардеробе: ' + plural(pieces.length, 'вещь', 'вещи', 'вещей') + '. Нажми на образ, чтобы надеть.'); };
    } });
    return { open, create, count };
}
