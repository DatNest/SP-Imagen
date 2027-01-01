// A label under the post where the characters have come to a place nobody has kept yet: keep it, draw it at once,
// say that it is one of the kept places, or refuse. A small stage stands on it: the curtain opens when there is a picture.
// The label is only a view, see `offers` in places.js.

const node = (tag, className, text, parent) => { const made = document.createElement(tag); if (className) made.className = className; if (text) made.textContent = text; parent?.append(made); return made; };

/** The words and the buttons of a label. Each button: [what it does, its name, the hint, is it the main one]. */
export function placeLabel({ kind, name, home = '', photo = '', note = '', failed = false, draws = false, others = false }) {
    const where = home ? ' в «' + home + '»' : '';
    if (kind === 'new') return {
        title: 'Новое место: ' + name,
        text: draws ? (home ? 'Это внутри «' + home + '». ' : '') + 'Сохрани, чтобы на картинках оно не менялось.' : 'Модель назвала его, но не описала. Сохрани и опиши сама, тогда художник его нарисует.',
        acts: [draws && ['draw', 'Нарисовать', 'Сохранить место и сразу нарисовать его по описанию. Это одна картинка', true], ['keep', 'Сохранить' + where, 'Сохранить без картинки, её можно добавить потом', !draws], others && ['same', 'Это уже есть', 'Выбрать своё место: оно запомнит и это имя'], ['skip', 'Не нужно', 'Больше не предлагать это место в этом чате']].filter(Boolean),
    };
    if (kind === 'busy') return { title: name, text: (note || 'Рисую место') + '…', acts: [['stop', 'Остановить', 'Место останется сохранённым'], ['open', 'Открыть', 'Открыть карточку места']] };
    if (kind === 'same') return { title: 'Это «' + name + '»', text: 'Имя из поста запомнилось, герои теперь там.', acts: [['open', 'Открыть', 'Открыть карточку места'], ['apart', 'Отменить', 'Это другое место'], ['hide', 'Скрыть', 'Убрать эту плашку']] };
    return {
        title: name,
        text: failed ? note : photo ? 'Место сохранено' + where + ', картинка готова.' : 'Место сохранено' + (where || ' в «Местах»') + '.',
        acts: [draws && ['draw', failed ? 'Попробовать ещё' : photo ? 'Нарисовать ещё' : 'Нарисовать', 'Художник нарисует место по описанию. Это одна картинка', !photo], ['open', 'Открыть', 'Открыть карточку места', !draws && !photo], ['hide', 'Скрыть', 'Убрать эту плашку, место останется']].filter(Boolean),
    };
}

/** Is the label before the eyes now, with no window over it? */
export function labelSeen(key) {
    if (typeof document === 'undefined' || document.querySelector('.spi-overlay')) return false;
    const box = [...document.querySelectorAll('#chat .spp-turn')].find(label => label.dataset.turn === key)?.getBoundingClientRect(), view = box && document.getElementById('chat').getBoundingClientRect();
    return Boolean(box) && box.height > 0 && box.top >= view.top - 20 && box.top + 90 <= view.bottom;
}

/** `offers`: see places.js. `acts`: { draw, keep, same, skip, stop, open, apart, hide, view }, each gets the id of the card. */
export function paintPlaces(offers, acts, root = document.getElementById('chat')) {
    if (!root) return;
    const wanted = new Map(offers.map(offer => [offer.key, offer]));
    // Who was reading the end of the chat still sees its end, also when a picture has made a label taller.
    const low = (offers.length || root.querySelector('.spp-turn')) && root.scrollHeight - root.scrollTop - root.clientHeight < 60, tall = low && root.scrollHeight;
    const numberOf = label => label.closest('.mes')?.getAttribute('mesid'), spare = [];
    for (const old of root.querySelectorAll('.spp-turn')) {
        const offer = wanted.get(old.dataset.turn);
        if (!offer) { spare.push(old); continue; }
        // SillyTavern renumbers the posts after a deletion, so the number is compared too.
        if (numberOf(old) !== String(offer.index)) { old.remove(); continue; }
        wanted.delete(offer.key); fill(old, offer, acts);
    }
    for (const offer of wanted.values()) {
        // The offer of this post has become a card: the same label goes on, so the focus stays and the news is read aloud.
        const same = spare.findIndex(old => numberOf(old) === String(offer.index));
        if (same >= 0) { const [old] = spare.splice(same, 1); old.dataset.turn = offer.key; fill(old, offer, acts); continue; }
        let after = root.querySelector('.mes[mesid="' + offer.index + '"] .mes_text');
        if (!after) continue; // not loaded: «Места» show it all the same
        while (after.nextElementSibling?.matches('.spw-turn,.spp-turn')) after = after.nextElementSibling;
        const label = node('div', 'spp-turn');
        label.dataset.turn = offer.key; label.setAttribute('role', 'group');
        const stage = node('button', 'spp-mini is-closed', '', label); stage.type = 'button'; stage.disabled = true; stage.setAttribute('aria-hidden', 'true');
        node('span', 'spp-mini-scene', '', stage);
        for (const side of ['left', 'right']) node('span', 'spp-mini-curtain is-' + side, '', stage);
        node('span', 'spp-mini-valance', '', stage); node('span', 'spp-mini-lights', '', stage);
        const copy = node('div', 'spp-turn-copy', '', label); node('strong', '', '', copy); node('span', '', '', copy).setAttribute('role', 'status');
        node('div', 'spp-turn-acts', '', label);
        fill(label, offer, acts); after.after(label);
    }
    for (const old of spare) old.remove();
    if (low && root.scrollHeight > tall) root.scrollTop = root.scrollHeight;
}

function fill(label, offer, acts) {
    const state = JSON.stringify(offer);
    if (label.dataset.state === state) return;
    label.dataset.state = state;
    const { title, text, acts: buttons } = placeLabel(offer), { id, photo, kind, look } = offer, busy = kind === 'busy';
    label.classList.toggle('is-drawn', Boolean(photo)); label.classList.toggle('is-busy', busy); label.classList.toggle('is-failed', Boolean(offer.failed));
    label.setAttribute('aria-label', title);
    label.querySelector('.spp-turn-copy > strong').textContent = title;
    const words = label.querySelector('.spp-turn-copy > span'); if (words.textContent !== text) words.textContent = text;
    // English, for the artist: it is shown only when it is asked for.
    const copy = label.querySelector('.spp-turn-copy'); copy.querySelector('details')?.remove();
    if (look) { const more = node('details', '', '', copy); node('summary', '', 'Описание для художника', more); node('p', '', look, more); }
    const stage = label.querySelector('.spp-mini'), scene = stage.querySelector('.spp-mini-scene');
    if ((scene.firstChild?.getAttribute?.('src') || '') !== photo) { scene.replaceChildren(); if (photo) { const image = node('img', '', '', scene); image.alt = ''; image.src = photo; } }
    stage.disabled = !photo || busy; stage.onclick = event => { event.stopPropagation(); acts.view(id, stage); };
    if (photo) { stage.removeAttribute('aria-hidden'); stage.setAttribute('aria-label', 'Открыть картинку на весь экран: ' + offer.name); } else stage.setAttribute('aria-hidden', 'true');
    // One frame later, so that the curtain is seen opening and does not stand open at once.
    requestAnimationFrame(() => stage.classList.toggle('is-closed', !photo || busy));
    label.dataset.card = id || '';
    const row = label.querySelector('.spp-turn-acts'), held = row.contains(document.activeElement), set = JSON.stringify(buttons);
    if (row.dataset.set === set) return;
    row.dataset.set = set; row.replaceChildren();
    // Other buttons come up under the same finger: the second tap of a double one would stop the drawing it has just started.
    const shown = performance.now();
    for (const [act, name, hint, main] of buttons) {
        const button = node('button', main ? 'is-main' : ['skip', 'hide'].includes(act) ? 'is-quiet' : '', name, row);
        button.type = 'button'; button.title = hint; button.dataset.act = act;
        button.addEventListener('click', event => { event.stopPropagation(); if (performance.now() - shown < 400) return; void acts[act](label.dataset.card || undefined); });
    }
    if (held) row.firstChild?.focus({ preventScroll: true });
}
