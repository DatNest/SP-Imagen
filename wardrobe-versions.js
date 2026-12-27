// Every version of a hero has a wardrobe of its own. Here one is chosen, and things are taken from one to another.
import { MAX_OUTFITS, asVersion, closetId, collectionsFor, isCommonFor, lookPictures, normalizeOutfit, outfitPicture, outfitPictures, outfitsFor, ownsOutfit } from './wardrobe-closet.js';
import { isPaint } from './wardrobe-paint.js';
import { garmentFigure } from './garment-art.js';
import { showOnTop } from './top-layer.js';

export function createVersions(kit) {
    const { el, control, icon, plural, picture, closet, say } = kit;
    const labelOf = person => person.versions?.find(item => item.id === person.version)?.label || 'Основная';
    const looksOf = person => closet().looks.filter(look => look.pieces?.length && (isCommonFor(person, look) || ownsOutfit(person, look)));
    const partOf = look => look.kind || 'makeup';
    const outfitsOf = person => outfitsFor(closet(), person).filter(outfit => outfit.pieces.length || outfit.photo).sort((a, b) => b.createdAt - a.createdAt);
    const count = person => { const outfits = outfitsOf(person).length, looks = looksOf(person).length; return [outfits && plural(outfits, 'образ', 'образа', 'образов'), looks && 'на столике: ' + looks].filter(Boolean).join(', ') || 'пока пусто'; };
    const others = person => person.versions.filter(item => item.id !== person.version).map(item => asVersion(person, item.id));
    const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

    /** Beside the name: which wardrobe is open. A press shows all of them. */
    function plate(parent, person) {
        const node = el('button', 'spw-plate', '', parent); node.type = 'button'; node.dataset.key = 'version';
        node.append(icon('doors')); el('span', '', labelOf(person), node); node.append(icon('down'));
        node.setAttribute('aria-haspopup', 'dialog'); node.setAttribute('aria-label', 'Версия: ' + labelOf(person) + '. Открыть другой шкаф');
        node.addEventListener('click', () => cabinets(node, person));
        // The row is long: the plate must not hide behind its edge.
        requestAnimationFrame(() => { const past = node.getBoundingClientRect().right + 34 - parent.getBoundingClientRect().right; if (past > 0) parent.scrollLeft += past; });
    }
    const full = person => others(person).some(one => outfitsOf(one).length || looksOf(one).length);
    const offer = person => { const full = others(person).filter(one => outfitsOf(one).length || looksOf(one).length); return full.length ? full.map(labelOf).join(', ') : 'Там пока пусто'; };

    // The row of wardrobes ------------------------------------------------------

    /** In the wardrobe hangs the reference photo, without it the drawn picture, and without any the garment itself. */
    const hungPicture = (outfit, one) => { const all = outfitPictures(outfit, one); return all.photo || all.tryon || all.mannequin || Object.values(all).find(Boolean) || ''; };

    function cabinets(anchor, person) {
        const host = anchor.closest('.spi-wardrobe'), sheet = matchMedia('(max-width:700px)').matches, box = el('dialog', 'spw-menu spw-cabinets' + (sheet ? ' is-sheet' : ''), '', host), list = el('div', 'spw-menu-list', '', box);
        box.setAttribute('aria-label', 'Шкафы: ' + person.name);
        for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'paste']) box.addEventListener(type, event => event.stopPropagation());
        box.addEventListener('keydown', event => event.stopPropagation());
        box.addEventListener('click', event => { event.stopPropagation(); if (event.target === box) box.close(); });
        box.addEventListener('close', () => { box.remove(); anchor.setAttribute('aria-expanded', 'false'); kit.focus('version'); });
        el('strong', 'spw-menu-title', 'Шкафы: ' + person.name, list);
        const row = el('div', 'spw-cabinet-row', '', list);
        let chose = false;
        for (const item of person.versions) {
            const one = asVersion(person, item.id), current = item.id === person.version, hung = outfitsOf(one).slice(0, 3);
            const card = el('button', 'spw-cabinet' + (current ? ' is-open' : ''), '', row); card.type = 'button'; card.dataset.key = 'cabinet-' + item.id; card.setAttribute('aria-pressed', String(current));
            const body = el('span', 'spw-cabinet-body', '', card), inside = el('span', 'spw-cabinet-inside', '', body);
            // The newest one hangs in the middle: that is what a wardrobe left ajar shows.
            for (const outfit of hung.length > 2 ? [hung[1], hung[0], hung[2]] : hung) { const thing = el('span', 'spw-cabinet-thing', '', inside), src = hungPicture(outfit, one); if (src || !outfit.pieces[0]) { thing.classList.add('is-photo'); picture(thing, src); } else thing.append(garmentFigure(outfit.pieces[0])); }
            if (!hung.length) { const bare = el('span', 'spw-cabinet-bare', '', inside); bare.append(icon('hanger')); }
            for (const side of ['left', 'right']) el('span', 'spw-door is-' + side, '', body);
            const plaque = el('span', 'spw-cabinet-name', '', card), face = el('i', 'spw-face', '', plaque);
            if (one.icon) { const image = el('img', '', '', face); image.alt = ''; image.src = one.icon; } else face.textContent = item.label.slice(0, 1);
            const copy = el('span', '', '', plaque); el('b', '', item.label, copy); el('small', '', count(one), copy);
            card.addEventListener('click', async () => {
                if (chose) return;
                if (current) { box.close(); return; }
                if (!kit.chatOpen()) { hint.classList.add('is-error'); return; }
                chose = true;
                for (const other of row.children) { other.classList.toggle('is-open', other === card); other.setAttribute('aria-pressed', String(other === card)); }
                if (!calm()) await new Promise(done => setTimeout(done, 380));
                box.close(); await choose(person, item);
            });
        }
        const hint = el('p', 'spw-hint', kit.chatOpen() ? 'Картинки в этом чате будут с выбранной версией: её внешность и её вещи.' : 'Открой чат, чтобы выбрать версию для него.', list);
        if (others(person).some(one => outfitsOf(one).length || looksOf(one).length)) control(list, 'Взять вещи в «' + labelOf(person) + '»', () => { box.close(); take(person); }, { glyph: 'bag', key: 'cabinet-take' });
        if (sheet) { const no = el('button', 'spw-menu-no', 'Закрыть', list); no.type = 'button'; no.addEventListener('click', () => box.close()); }
        anchor.setAttribute('aria-expanded', 'true'); showOnTop(box);
        if (!sheet) { const at = anchor.getBoundingClientRect(); list.style.left = Math.max(10, Math.min(innerWidth - list.offsetWidth - 10, at.left)) + 'px'; list.style.top = at.bottom + 8 + 'px'; }
    }
    async function choose(person, item) {
        try { await kit.pinVersion(person.card, item.id); }
        catch (error) { say(String(error?.message || error), true); return; }
        kit.look(asVersion(person, item.id)); await kit.reload();
        say(person.name + ': в этом чате теперь версия «' + item.label + '».');
    }

    // Taking things ---------------------------------------------------------------

    const PARTS = [['outfits', 'Образы'], ['collections', 'Коллекции'], ['makeup', 'Мейк'], ['hair', 'Причёски'], ['nails', 'Маникюр']];
    const partsNow = () => [...PARTS, ...closet().shelves.map(shelf => [shelf.id, shelf.name]), ['pieces', 'Отдельные вещи']];

    function take(person, startId = '') {
        const { dialog, close, closed } = kit.shell('Взять вещи', 'spi-wardrobe spw-take', { back: true });
        kit.theme(dialog);
        const view = kit.view(), body = el('div', 'spw-take-body', '', dialog), foot = el('div', 'spw-take-foot', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        const child = { render: () => draw(), say: (text, error) => { status.textContent = text; status.classList.toggle('is-error', Boolean(error)); } };
        if (view) view.child = child;
        const full = others(person).filter(one => outfitsOf(one).length || looksOf(one).length);
        let from = asVersion(person, startId || (full[0] || others(person)[0]).version), to = person, part = 'outfits', into = 'new', busy = false;
        const chosen = new Set();
        void closed.then(() => { const now = kit.view(); if (now) { now.child = null; now.render(); kit.focus('version'); } });

        /** Things of the wardrobe that is taken from, as cards: { id, name, note, had, show, run }. */
        const things = kind => {
            const has = id => [...closet().outfits, ...closet().looks, ...closet().collections].some(item => item.owner === to.key && item.takenFrom === id);
            if (kind === 'outfits') return outfitsOf(from).map(outfit => ({ id: outfit.id, name: outfit.name, note: plural(outfit.pieces.length, 'вещь', 'вещи', 'вещей'), had: has(outfit.id), src: outfitPicture(outfit, from), art: outfit.pieces[0] }));
            if (kind === 'collections') return collectionsFor(closet(), from).map(item => { const inside = outfitsOf(from).filter(outfit => item.outfits.includes(outfit.id)); return { id: item.id, name: item.name, note: plural(inside.length, 'образ', 'образа', 'образов'), had: has(item.id), src: item.cover || outfitPicture(inside[0] || { tryOns: {}, photo: '' }, from), wide: true }; });
            if (kind === 'pieces') {
                const seen = new Set();
                return outfitsOf(from).flatMap(outfit => outfit.pieces.filter(piece => !isPaint(piece)).map(piece => ({ id: outfit.id + '|' + piece.id, name: piece.label, note: outfit.name, piece, art: piece, small: true }))).filter(item => { const words = item.piece.text || item.piece.label; return !seen.has(words) && seen.add(words); });
            }
            return looksOf(from).filter(look => partOf(look) === kind).map(look => ({ id: look.id, name: look.name, note: plural(look.pieces.length, 'деталь', 'детали', 'деталей'), had: has(look.id), src: lookPictures(look, from, closet().outfits).hung, look }));
        };
        const face = (parent, one, side) => {
            const node = el('span', 'spw-take-side is-' + side, '', parent), round = el('i', 'spw-face', '', node);
            if (one.icon) { const image = el('img', '', '', round); image.alt = ''; image.src = one.icon; } else round.textContent = labelOf(one).slice(0, 1);
            const copy = el('span', '', '', node); el('small', '', side === 'from' ? 'Откуда' : 'Куда', copy); el('b', '', labelOf(one), copy);
            return node;
        };
        function draw() {
            const top = body.querySelector('.spw-take-grid')?.scrollTop || 0, key = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : '';
            body.replaceChildren(); foot.replaceChildren();
            const way = el('div', 'spw-take-way', '', body);
            face(way, from, 'from');
            const turn = control(way, 'Поменять местами', () => { if (busy) return; [from, to] = [to, from]; into = 'new'; chosen.clear(); way.classList.add('is-turned'); child.say(''); draw(); }, { glyph: 'swap', iconOnly: true, className: 'spw-take-turn', key: 'take-swap' });
            turn.title = 'Наоборот: из «' + labelOf(to) + '» в «' + labelOf(from) + '»';
            face(way, to, 'to');
            {
                const rest = others(person).concat(person).filter(one => ![from.version, to.version].includes(one.version) && (outfitsOf(one).length || looksOf(one).length));
                const more = rest.length && el('div', 'spw-chips spw-take-more', '', body); if (more) el('small', '', 'Или из другой:', more);
                for (const one of rest) control(more, labelOf(one), () => { if (busy) return; from = one; chosen.clear(); draw(); }, { key: 'take-from-' + one.version });
            }
            const chips = el('div', 'spw-chips spw-take-parts', '', body); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Что взять');
            const full = partsNow().map(([id, label]) => [id, label, things(id)]).filter(([, , items]) => items.length);
            if (!full.some(([id]) => id === part)) part = full[0]?.[0] || 'outfits';
            for (const [id, label, items] of full) { const chip = control(chips, label, () => { part = id; draw(); body.querySelector('.spw-take-grid').scrollTop = 0; }, { key: 'take-part-' + id }); chip.setAttribute('aria-pressed', String(part === id)); el('small', '', String(items.length), chip); }
            const grid = el('div', 'spw-take-grid is-' + part, '', body), items = things(part);
            if (!items.length) { const bare = el('div', 'spw-take-bare', '', grid); bare.append(icon('doors')); el('strong', '', 'В шкафу «' + labelOf(from) + '» пока пусто', bare); el('span', '', 'Поменяй стороны стрелкой сверху или выбери другую версию.', bare); }
            for (const item of items) {
                const mark = part + '/' + item.id, card = el('button', 'spw-take-card' + (item.small ? ' is-small' : '') + (item.wide ? ' is-wide' : ''), '', grid); card.type = 'button'; card.dataset.key = 'take-' + mark; card.setAttribute('aria-pressed', String(chosen.has(mark)));
                const shot = el('span', 'spw-photo', '', card);
                if (item.src) picture(shot, item.src); else if (item.art) shot.append(garmentFigure(item.art)); else { shot.classList.add('is-words'); el('span', '', item.look?.pieces.map(piece => piece.label).join(', ') || '', shot); }
                el('span', 'spw-take-tick', '', shot).append(icon('check'));
                const copy = el('span', 'spw-title', '', card); el('strong', '', item.name, copy); el('small', '', item.had ? 'уже взято раньше' : item.note, copy);
                card.addEventListener('click', () => { if (busy) return; if (chosen.has(mark)) chosen.delete(mark); else chosen.add(mark); card.setAttribute('aria-pressed', String(chosen.has(mark))); drawFoot(); });
            }
            grid.scrollTop = top; drawFoot();
            if (key) dialog.querySelector('[data-key="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
        }
        function drawFoot() {
            foot.replaceChildren();
            const loose = [...chosen].some(mark => mark.startsWith('pieces/')), now = kit.wearing(to)?.outfit, own = now && closet().outfits.find(item => item.id === now.id && item.owner === to.key && !item.shared?.length);
            if (loose) {
                const where = el('div', 'spw-chips spw-take-into', '', foot); el('small', '', 'Отдельные вещи:', where);
                for (const [id, label] of [['new', 'в новый образ'], ...(own ? [['worn', 'в «' + own.name + '»']] : [])]) { const chip = control(where, label, () => { into = id; drawFoot(); }, { key: 'take-into-' + id }); chip.setAttribute('aria-pressed', String((own ? into : 'new') === id)); }
            }
            const go = control(foot, chosen.size ? 'Взять в «' + labelOf(to) + '»: ' + chosen.size : 'Отметь, что взять', () => void carry(own && into === 'worn' ? own.id : ''), { className: 'is-main', glyph: chosen.size ? 'bag' : '', key: 'take-go' });
            go.disabled = busy || !chosen.size;
        }
        /** Every copy has a file of its own: deleting one must not take the picture from the other. A lost file leaves the words. */
        const copyFile = async src => {
            if (!src) return '';
            const answer = await fetch(src);
            if (answer.status === 404) { lost++; return ''; }
            if (!answer.ok) throw new Error('фото не прочиталось, HTTP ' + answer.status);
            return kit.storeImage(await kit.shrinkPhoto(await answer.blob(), 1536));
        };
        let lost = 0;
        const copies = pieces => pieces.map(piece => ({ ...structuredClone(piece), id: closetId() }));
        async function carry(target) {
            if (busy) return;
            busy = true; drawFoot();
            const marks = [...chosen], done = new Map(), source = from, goal = to, mine = { owner: goal.key, ownerName: goal.name }, loose = [];
            const room = () => { if (closet().outfits.length >= MAX_OUTFITS) throw new Error('в гардеробе уже ' + MAX_OUTFITS + ' образов, удали лишние'); };
            // The clothes themselves, not the way another version looked in them.
            const outfitCopy = async id => {
                if (done.has(id)) return done.get(id);
                const old = closet().outfits.find(item => item.id === id); if (!old) return '';
                room();
                const photo = await copyFile(old.photo), photoBack = await copyFile(old.photoBack);
                const fresh = { ...structuredClone(old), ...mine, id: closetId(), photo, tryOns: {}, cover: 'photo', wornAt: 0, createdAt: Date.now() + done.size, takenFrom: id, pieces: copies(old.pieces) };
                delete fresh.shared; delete fresh.photoBack; if (photoBack) fresh.photoBack = photoBack;
                closet().outfits.push(fresh); done.set(id, fresh.id); return fresh.id;
            };
            let taken = 0; lost = 0;
            try {
                for (const mark of marks) {
                    const at = mark.indexOf('/'), kind = mark.slice(0, at), id = mark.slice(at + 1);
                    if (kind === 'outfits') { if (await outfitCopy(id)) taken++; }
                    else if (kind === 'collections') {
                        const old = closet().collections.find(item => item.id === id), inside = []; if (!old) continue;
                        for (const one of outfitsOf(source).filter(outfit => old.outfits.includes(outfit.id))) inside.push(await outfitCopy(one.id));
                        const fresh = { ...structuredClone(old), ...mine, id: closetId(), outfits: inside.filter(Boolean), front: done.get(old.front) || '', cover: '', before: '', shot: null, shotBefore: null, ideaDrawn: false, createdAt: Date.now(), takenFrom: id };
                        closet().collections.push(fresh); taken++;
                        for (const one of closet().outfits) if (inside.includes(one.id) && one.backdrop === old.id) one.backdrop = fresh.id;
                    } else if (kind === 'pieces') {
                        const [outfit, piece] = id.split('|'), found = closet().outfits.find(item => item.id === outfit)?.pieces.find(item => item.id === piece); if (found) loose.push(...copies([found]));
                    } else {
                        const old = closet().looks.find(item => item.id === id); if (!old) continue;
                        const all = lookPictures(old, null, closet().outfits), photo = await copyFile(all.photo), photoBack = await copyFile(old.photoBack);
                        const fresh = { ...structuredClone(old), ...mine, id: closetId(), photo, tryOns: {}, createdAt: Date.now() + taken, takenFrom: id, pieces: copies(old.pieces) };
                        for (const key of ['shared', 'cover', 'from', 'photoBack']) delete fresh[key];
                        if (photoBack) fresh.photoBack = photoBack;
                        closet().looks.push(fresh); taken++;
                    }
                    if (kind !== 'pieces') chosen.delete(mark);
                }
                if (loose.length) {
                    const home = target && closet().outfits.find(item => item.id === target);
                    if (home) home.pieces.push(...loose);
                    else { room(); closet().outfits.push(normalizeOutfit({ id: closetId(), ...mine, name: loose.length > 1 ? 'Взятые вещи' : loose[0].label, type: 'other', photo: '', tryOns: {}, cover: 'photo', partial: true, createdAt: Date.now() + done.size, wornAt: 0, pieces: loose })); }
                    taken += loose.length;
                }
                if (!calm() && dialog.isConnected) await fly(marks);
                chosen.clear();
                const told = 'Готово, в шкафу «' + labelOf(goal) + '» прибавилось: ' + taken + '. В шкафу «' + labelOf(source) + '» всё осталось на месте.' + (lost ? ' Файл фото не нашёлся (' + lost + '), взято только описание.' : '');
                child.say(told); if (!dialog.isConnected) say(told);
            } catch (error) {
                if (!taken) taken = done.size;
                const told = (taken ? 'Взято только ' + taken + '. Остальное не получилось: ' : 'Не получилось взять: ') + String(error?.message || error);
                child.say(told, true); if (!dialog.isConnected) say(told, true);
            }
            finally { busy = false; if (taken) kit.save(); if (dialog.isConnected) draw(); else kit.view()?.render(); }
        }
        /** The chosen cards go to the face of the version they are taken to. */
        async function fly(marks) {
            const goal = dialog.querySelector('.spw-take-side.is-to .spw-face')?.getBoundingClientRect(); if (!goal) return;
            const cards = marks.map(mark => dialog.querySelector('[data-key="' + CSS.escape('take-' + mark) + '"] .spw-photo')).filter(Boolean).slice(0, 8);
            await Promise.all(cards.map((node, at) => { const box = node.getBoundingClientRect(); return node.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (goal.left + goal.width / 2 - box.left - box.width / 2) + 'px,' + (goal.top + goal.height / 2 - box.top - box.height / 2) + 'px) scale(.12)', opacity: .2 }], { duration: 420, delay: at * 45, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' }).finished.catch(() => {}); }));
            dialog.querySelector('.spw-take-side.is-to .spw-face')?.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
        }
        draw();
        return { close };
    }
    return { plate, offer, full, take };
}
