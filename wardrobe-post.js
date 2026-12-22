// A small label under the post where someone changed clothes: pick an outfit, make a new one, or keep the old.
// The label is only a view. It is there exactly while the change is unanswered.

const HANGER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 5.2a2.2 2.2 0 1 1 3.3 1.9c-.9.5-1.3 1-1.3 1.9v.8"/><path d="M12 9.8 2.6 17c-.8.7-.4 2 .7 2h17.4c1.1 0 1.5-1.3.7-2z"/></svg>';

/** changes: [{ person: { key, name }, change: { index, text } }] */
export function paintChanges(changes, { onPick, onCreate, onKeep, root = document.getElementById('chat') }) {
    if (!root) return;
    const wanted = new Map(changes.map(item => [item.change.index + '|' + item.person.key + '|' + item.change.text, item]));
    for (const old of root.querySelectorAll('.spw-turn')) {
        const mes = old.closest('.mes');
        // SillyTavern renumbers messages after a deletion, so the number is compared too.
        if (wanted.has(old.dataset.turn) && mes?.getAttribute('mesid') === old.dataset.turn.split('|')[0]) wanted.delete(old.dataset.turn);
        else old.remove();
    }
    for (const [id, { person, change }] of wanted) {
        const text = root.querySelector('.mes[mesid="' + change.index + '"] .mes_text');
        if (!text) continue; // not loaded: the change still counts, the wardrobe window shows it
        const label = document.createElement('div');
        label.className = 'spw-turn'; label.dataset.turn = id;
        label.setAttribute('role', 'group'); label.setAttribute('aria-label', person.name + ': другая одежда');
        label.innerHTML = '<span class="spw-turn-hook">' + HANGER + '</span><span class="spw-turn-copy"><strong></strong><span></span></span><span class="spw-turn-acts"></span>';
        label.querySelector('strong').textContent = person.name + ': другая одежда';
        label.querySelector('.spw-turn-copy > span').textContent = change.text;
        const acts = label.querySelector('.spw-turn-acts');
        for (const [title, hint, act] of [
            ['Выбрать образ', 'Открыть гардероб и надеть готовый образ', onPick],
            ['Создать новый', 'Повесить эту одежду в гардероб и открыть её', onCreate],
            ['Оставить прежний', 'Не менять образ: одежда останется как была', onKeep],
        ]) {
            const button = document.createElement('button');
            button.type = 'button'; button.textContent = title; button.title = hint;
            button.addEventListener('click', event => { event.stopPropagation(); void act(person, change); });
            acts.append(button);
        }
        let place = text;
        while (place.nextElementSibling?.classList.contains('spw-turn')) place = place.nextElementSibling;
        place.after(label);
    }
}
