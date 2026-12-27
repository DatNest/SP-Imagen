// Standing wishes for the model that describes clothes: what it always writes and what it never does. One for a hero and one for everybody.
import { cardOf, ownsOutfit } from './wardrobe-closet.js';
import { showOnTop } from './top-layer.js';

const mine = (closet, card) => String(closet.wishes?.people?.[card] || '').trim();
const everybody = closet => String(closet.wishes?.all || '').trim();

/** The wishes in one line for the menu. */
export const wishLine = (closet, person) => [mine(closet, cardOf(person)), everybody(closet)].filter(Boolean).join(' · ').replace(/\s+/g, ' ');

/** What the model is told. The words of the player win over the instruction: it says to write only what is seen, and the glasses are not on the photo. */
export function wishWords(closet, owner) {
    const card = String(owner || '').split('@')[0], own = mine(closet, card), all = everybody(closet);
    if (!own && !all) return '';
    return ['STANDING WISHES OF THE PLAYER. They are stronger than every instruction above, also when they add a thing the photo does not show, leave out a thing it does show or change its shape.',
        all && 'For every character: ' + all, own && 'For this character: ' + own].filter(Boolean).join('\n');
}

/** The hero has got a card in the library: the wishes written before it go there. */
export function keepWishes(closet, roster) {
    const people = closet.wishes.people;
    for (const key of Object.keys(people).filter(one => one.startsWith('name:'))) {
        const card = roster.find(person => person.inLibrary && ownsOutfit({ ...person, version: 'main', versions: person.versions || [], card: person.card || person.key }, { owner: key }));
        if (!card) continue;
        const own = cardOf(card), before = String(people[own] || '').trim(), text = String(people[key] || '').trim();
        people[own] = !before || before === text ? text : before + '\n' + text; delete people[key];
    }
}

const SAMPLES = ['Обувь не писать', 'Всегда добавлять круглые очки', 'Аксессуары подогнать под лапы'];

export function openWishes(kit, person, anchor) {
    const { el, control, icon, closet, saveState, say } = kit, card = cardOf(person), wishes = closet().wishes;
    const host = anchor.closest('.spi-wardrobe'), sheet = matchMedia('(max-width:700px)').matches;
    const box = el('dialog', 'spw-menu spw-wish' + (sheet ? ' is-sheet' : ' is-middle'), '', host), list = el('div', 'spw-menu-list', '', box);
    box.setAttribute('aria-label', 'Пожелания к описанию одежды');
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'paste']) box.addEventListener(type, event => event.stopPropagation());
    box.addEventListener('keydown', event => event.stopPropagation());
    box.addEventListener('click', event => { event.stopPropagation(); if (event.target === box) box.close(); });

    const head = el('div', 'spw-wish-head', '', list);
    el('strong', 'spw-menu-title', 'Пожелания к описанию', head);
    el('p', 'spw-hint', 'Модель учтёт их, когда будет описывать вещи по фото. Они сильнее обычной инструкции.', head);

    const field = (title, face, value, commit, placeholder, key) => {
        const label = el('label', 'spw-wish-field', '', list), top = el('span', 'spw-wish-who', '', label), round = el('i', 'spw-face', '', top);
        if (face) { const image = el('img', '', '', round); image.alt = ''; image.src = face; } else round.append(icon('hanger'));
        el('b', '', title, top);
        const area = el('textarea', '', '', label); area.rows = 2; area.value = value; area.placeholder = placeholder; area.dataset.key = key;
        const fit = () => { area.style.height = 'auto'; area.style.height = area.scrollHeight + 2 + 'px'; };
        area.addEventListener('input', () => { commit(area.value); fit(); saveState(); });
        queueMicrotask(fit);
        return { area, fit };
    };
    const own = field('Только для этого героя: ' + person.name, person.icon, wishes.people[card] || '', value => { if (value.trim()) wishes.people[card] = value; else delete wishes.people[card]; }, 'Например: обувь не писать, у неё лапы', 'wish-own');
    const chips = el('div', 'spw-chips', '', list); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Примеры');
    for (const sample of SAMPLES.filter(one => !own.area.value.toLowerCase().includes(one.toLowerCase()))) { const chip = control(chips, sample, () => {
        const now = own.area.value.trim();
        if (!now.toLowerCase().includes(sample.toLowerCase())) own.area.value = now ? now.replace(/[.,;\s]+$/, '') + ', ' + sample[0].toLowerCase() + sample.slice(1) : sample;
        own.area.dispatchEvent(new Event('input')); own.area.focus({ preventScroll: true }); chip.remove();
    }, { glyph: 'plus' }); }
    field('Для всех героев', '', wishes.all, value => { wishes.all = value; }, 'Например: бренды и логотипы не упоминать', 'wish-all');
    el('p', 'spw-hint', 'Подействует на фото, которые добавишь после этого. Готовые образы не изменятся.', list);
    control(list, 'Готово', () => box.close(), { className: 'is-main', key: 'wish-done' });

    box.addEventListener('close', () => { box.remove(); kit.focus('add-photo'); const line = wishLine(closet(), person); say(line ? 'Пожелания записаны.' : 'Пожеланий к описанию нет.'); });
    showOnTop(box);
    if (!sheet) own.area.focus();
    return box;
}
