// Standing wishes for the model that describes clothes: what it always writes and what it never does. One for a hero and one for everybody.
import { cardOf, ownsOutfit } from './wardrobe-closet.js';
import { applyRefit, planRefit, portions, refittable } from './wardrobe-refit.js';
import { showOnTop } from './top-layer.js';

const mine = (closet, card) => String(closet.wishes?.people?.[card] || '').trim();
const everybody = closet => String(closet.wishes?.all || '').trim();

/** The card of the library an owner written down by a name belongs to, whatever version of it is chosen now. */
const cardFor = (roster, owner) => {
    const found = roster.find(person => person.inLibrary && ownsOutfit({ ...person, version: 'main', versions: person.versions || [], card: person.card || person.key }, { owner }));
    return found ? cardOf(found) : '';
};

/** The wishes in one line for the menu. */
export const wishLine = (closet, person) => [mine(closet, cardOf(person)), everybody(closet)].filter(Boolean).join(' · ').replace(/\s+/g, ' ');

/** What the model is told. `hung`: about clothes that are described already, there is no photo to speak of. The words of the player win over the instruction: it says to write only what is seen, and the glasses are not on the photo. */
export function wishWords(closet, owner, roster = [], hung = false) {
    // Clothes from another extension hang under a name, the wishes are kept with the card of that name.
    const card = String(owner || '').split('@')[0], own = mine(closet, card) || card.startsWith('name:') && mine(closet, cardFor(roster, card)) || '', all = everybody(closet);
    if (!own && !all) return '';
    return [hung ? 'STANDING WISHES OF THE PLAYER. They may add a thing an outfit lacks, take a thing away or change its shape.' : 'STANDING WISHES OF THE PLAYER. They are stronger than every instruction above, also when they add a thing the photo does not show, leave out a thing it does show or change its shape.',
        all && 'For every character: ' + all, own && 'For this character: ' + own].filter(Boolean).join('\n');
}

/** The clothes these wishes are about: of all versions of the hero, or, without a hero, the common ones. */
export function wishedOutfits(closet, person, roster = []) {
    if (!person) return closet.outfits.filter(outfit => !outfit.owner);
    const card = cardOf(person), his = owner => owner.split('@')[0] === card || owner.startsWith('name:') && cardFor(roster, owner) === card;
    return closet.outfits.filter(outfit => outfit.owner && his(outfit.owner));
}

/**
 * What to take from a new photo on the dressing table and what to leave out: every hero has their own words for every shelf.
 * The untidy bun of one hero must not come out on the head of another.
 */
export const photoWish = (closet, person, shelf) => { const all = closet.wishes?.photos || {}, card = cardOf(person), own = Object.hasOwn(all, card) ? all[card] : null, text = own && Object.hasOwn(own, shelf) ? own[shelf] : ''; return typeof text === 'string' ? text : ''; };
export function setPhotoWish(closet, person, shelf, text) {
    const all = closet.wishes.photos, card = cardOf(person), own = Object.hasOwn(all, card) ? all[card] : (all[card] = {});
    if (text.trim()) own[shelf] = text; else delete own[shelf];
    if (!Object.keys(own).length) delete all[card];
}
/**
 * Words about one photo go only with the photo that is chosen right after them: the untidy bun of one hairstyle must not come out on every next one.
 * What is wanted for all new photos of a hero is written apart, and only the player puts it there.
 */
const EVERY = 'every:';
export const everyPhotoWish = (closet, person, shelf) => photoWish(closet, person, EVERY + shelf);
export const setEveryPhotoWish = (closet, person, shelf, text) => setPhotoWish(closet, person, EVERY + shelf, text);
/** What a new photo is read with: the words for all of them and its own. */
export const wordsForPhoto = (closet, person, shelf, own = '') => [...new Set([everyPhotoWish(closet, person, shelf), own].map(text => String(text || '').trim()).filter(Boolean))].join(', ');
export function dropShelfWishes(closet, shelf) { for (const own of Object.values(closet.wishes.photos)) { delete own[shelf]; delete own[EVERY + shelf]; } }
/** The words from the days when one wish went to everybody. Whose they were is not known, so they go to nobody until the player says. */
const COMMON = { makeup: 'lookWish', hair: 'hairWish', nails: 'nailWish' }, shelfIn = (closet, id) => (closet.shelves || []).find(shelf => shelf.id === id);
export const commonPhotoWish = (closet, shelf) => String((Object.hasOwn(COMMON, shelf) ? closet[COMMON[shelf]] : shelfIn(closet, shelf)?.wish) || '').trim();
export function dropCommonPhotoWish(closet, shelf) { if (Object.hasOwn(COMMON, shelf)) closet[COMMON[shelf]] = ''; else if (shelfIn(closet, shelf)) shelfIn(closet, shelf).wish = ''; }

/** The hero has got a card in the library: the wishes written before it go there. */
export function keepWishes(closet, roster) {
    const people = closet.wishes.people, photos = closet.wishes.photos || {};
    for (const key of Object.keys(photos).filter(one => one.startsWith('name:'))) {
        const own = cardFor(roster, key);
        if (own) { photos[own] = { ...photos[key], ...photos[own] }; delete photos[key]; }
    }
    for (const key of Object.keys(people).filter(one => one.startsWith('name:'))) {
        const own = cardFor(roster, key);
        if (!own) continue;
        const before = String(people[own] || '').trim(), text = String(people[key] || '').trim();
        people[own] = !before || before === text ? text : before + '\n' + text; delete people[key];
    }
}

const SAMPLES = ['Обувь не писать', 'Всегда добавлять круглые очки', 'Аксессуары подогнать под лапы'];

/** `person`: null for clothes of everybody. */
export function openWishes(kit, person, anchor) {
    let work = null, again = null;
    const { el, control, icon, closet, saveState, say } = kit, card = cardOf(person), wishes = closet().wishes;
    const host = anchor.closest('.spi-wardrobe'), sheet = matchMedia('(max-width:700px)').matches;
    const box = el('dialog', 'spw-menu spw-wish' + (sheet ? ' is-sheet' : ' is-middle'), '', host), list = el('div', 'spw-menu-list', '', box);
    box.setAttribute('aria-label', 'Пожелания ко всем фото');
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'paste']) box.addEventListener(type, event => event.stopPropagation());
    box.addEventListener('keydown', event => event.stopPropagation());
    box.addEventListener('click', event => { event.stopPropagation(); if (event.target === box && !work && !box.classList.contains('is-plan')) box.close(); }); // a stray tap must not throw away an answer that is paid for

    const head = el('div', 'spw-wish-head', '', list);
    el('strong', 'spw-menu-title', 'Пожелания ко всем фото', head);
    el('p', 'spw-hint', person ? 'Напиши один раз. Дальше это само уходит с каждым новым фото этого героя и сильнее обычной инструкции.' : 'Напиши один раз. Дальше это само уходит с каждым новым фото и сильнее обычной инструкции.', head);

    const field = (title, face, value, commit, placeholder, key) => {
        const label = el('label', 'spw-wish-field', '', list), top = el('span', 'spw-wish-who', '', label), round = el('i', 'spw-face', '', top);
        if (face) { const image = el('img', '', '', round); image.alt = ''; image.src = face; } else round.append(icon('hanger'));
        el('b', '', title, top);
        const area = el('textarea', '', '', label); area.rows = 2; area.value = value; area.placeholder = placeholder; area.dataset.key = key;
        const fit = () => { area.style.height = 'auto'; area.style.height = area.scrollHeight + 2 + 'px'; };
        area.addEventListener('input', () => { commit(area.value); fit(); saveState(); sync(); });
        queueMicrotask(fit);
        return { area, fit };
    };
    if (person) {
        const own = field('Только для этого героя: ' + person.name, person.icon, wishes.people[card] || '', value => { if (value.trim()) wishes.people[card] = value; else delete wishes.people[card]; }, 'Например: обувь не писать, у неё лапы', 'wish-own');
        const chips = el('div', 'spw-chips', '', list); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Примеры');
        for (const sample of SAMPLES.filter(one => !own.area.value.toLowerCase().includes(one.toLowerCase()))) { const chip = control(chips, sample, () => {
            const now = own.area.value.trim();
            if (!now.toLowerCase().includes(sample.toLowerCase())) own.area.value = now ? now.replace(/[.,;\s]+$/, '') + ', ' + sample[0].toLowerCase() + sample.slice(1) : sample;
            own.area.dispatchEvent(new Event('input')); own.area.focus({ preventScroll: true }); chip.remove();
        }, { glyph: 'plus' }); }
    }
    const all = field('Для всех героев', '', wishes.all, value => { wishes.all = value; }, 'Например: бренды и логотипы не упоминать', 'wish-all');
    // The clothes that hang there already. All of them at once: nobody should open every outfit for the same words.
    const ready = el('div', 'spw-refit', '', list), own = () => refittable(wishedOutfits(closet(), person, kit.roster?.() || [])), busy = id => Boolean(kit.busy?.(id));
    // A photo that is being looked at takes the wishes along by itself.
    const clothes = () => own().filter(outfit => !busy(outfit.id));
    const words = () => wishWords(closet(), person ? cardOf(person) : '', [], true);
    function sync() { again?.(); }
    let shownAt = 0;
    function offer(told = '', back = null) {
        ready.replaceChildren(); again = null; box.classList.remove('is-plan');
        const count = clothes().length, common = person && closet().outfits.some(outfit => !outfit.owner) ? ' Общую одежду эта заметка не меняет: её носят все.' : '';
        shownAt = Date.now();
        if (!kit.textApi) return;
        if (!count) { if (told || common) el('small', '', told || 'Готовых образов только этого героя пока нет.' + common, ready); return; }
        const go = control(ready, 'Поправить готовые образы: ' + count, () => void look(), { glyph: 'hanger', key: 'wish-refit' }), note = el('small', '', '', ready), status = el('p', 'spw-hint', told, ready); status.setAttribute('role', 'status');
        if (back?.length) control(ready, 'Вернуть как было', () => {
            const { done, kept } = applyRefit(closet(), back, busy);
            saveState(); kit.changed?.();
            offer('Вернула прежние вещи, образов: ' + done + '.' + left(kept)); ready.querySelector('button')?.focus({ preventScroll: true });
        }, { key: 'wish-undo' });
        again = () => {
            const asks = portions(clothes()).length;
            go.disabled = !words();
            note.textContent = words() ? (asks === 1 ? 'Один текстовый запрос' : 'Текстовых запросов: ' + asks) + ', фото не отправляются. Сначала покажу, что изменится.' + common : 'Сначала напиши пожелание.';
        };
        again();
    }
    const left = kept => kept.length ? ' Не тронула, их уже поменяли или сейчас разбирают по фото: ' + kept.join(', ') + '.' : '';
    async function look() {
        if (work || Date.now() - shownAt < 400) return; // the second half of a double tap on the former button
        const mine = work = new AbortController();
        ready.replaceChildren(); again = null;
        const status = el('p', 'spw-hint', 'Читаю образы…', ready); status.setAttribute('role', 'status');
        control(ready, 'Остановить', () => mine.abort(), { key: 'wish-stop' }).focus({ preventScroll: true });
        // The chat was changed: the window is taken away without a word, and nobody waits for the answer.
        const gone = setInterval(() => { if (!box.isConnected) mine.abort(); }, 300);
        try {
            const found = await planRefit({ outfits: clothes(), wishes: words(), tags: closet().options.tagWords, textApi: kit.textApi(), context: kit.context(), signal: mine.signal,
                step: (done, all) => { if (!box.isConnected) mine.abort(); else if (all > 1) status.textContent = 'Читаю образы: запрос ' + (done + 1) + ' из ' + all + '…'; } });
            if (!box.isConnected) return;
            if (found.plan.length) show(found); else offer('Все готовые образы уже такие, как в пожеланиях.');
        } catch (error) {
            if (!box.isConnected) return;
            offer(mine.signal.aborted ? 'Остановлено, образы не тронуты.' : String(error?.message || error));
        } finally { clearInterval(gone); if (work === mine) work = null; }
        ready.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); ready.scrollIntoView?.({ block: 'nearest' });
    }
    function show({ plan, read, all, problem }) {
        ready.replaceChildren(); again = null; box.classList.add('is-plan'); // only the list and its two buttons stay in the window
        const able = plan.filter(item => !item.empty);
        el('strong', '', able.length ? 'Что изменится' : 'Менять нечего', ready);
        if (problem) el('small', '', 'Прочитано образов: ' + read + ' из ' + all + '. ' + problem + ' Это можно применить, остальные поправишь следующим нажатием.', ready);
        const rows = el('div', 'spw-refit-list', '', ready); rows.tabIndex = 0; rows.setAttribute('role', 'group'); rows.setAttribute('aria-label', 'Что изменится в образах');
        for (const item of plan) {
            const row = el('div', 'spw-refit-one' + (item.empty ? ' is-kept' : ''), '', rows); el('b', '', item.name, row);
            if (item.empty) { el('small', '', 'Не трону: от образа ничего не осталось бы', row); continue; }
            for (const name of item.gone) el('small', 'is-gone', '− ' + name, row);
            for (const [was, now, text] of item.changed) el('small', '', was + ' → ' + (now === was ? text : now), row);
            for (const name of item.added) el('small', 'is-new', '+ ' + name, row);
        }
        if (able.length) el('small', '', 'Уже нарисованные картинки останутся прежними.', ready);
        const acts = el('div', 'spw-actions', '', ready);
        if (able.length) control(acts, 'Применить', () => {
            if (!box.classList.contains('is-plan')) return;
            const { done, kept, undo } = applyRefit(closet(), plan, busy);
            saveState(); kit.changed?.();
            offer('Готово, поправлено образов: ' + done + '.' + left(kept), undo);
            ready.querySelector('button')?.focus({ preventScroll: true });
        }, { className: 'is-main', key: 'wish-apply' });
        control(acts, able.length ? 'Не менять' : 'Понятно', () => { offer(able.length ? 'Образы не тронуты.' : ''); ready.querySelector('button')?.focus({ preventScroll: true }); }, { key: 'wish-leave' });
    }
    offer(); shownAt = 0;
    control(list, 'Готово', () => box.close(), { className: 'is-main', key: 'wish-done' });

    box.addEventListener('close', () => { work?.abort(); box.remove(); kit.done?.(); kit.focus('add-photo'); say(wishLine(closet(), person) ? 'Пожелания записаны.' : 'Пожеланий к описанию нет.'); });
    showOnTop(box);
    if (!sheet) (box.querySelector('[data-key=wish-own]') || all.area).focus();
    return box;
}
