// The NPC part of «Подготовка»: new NPCs of the scene offered «В библиотеку», the questions «Дару — это Дара?»,
// and the window that writes one NPC into the library (Nest, 29.12.2026). The rules are in npc-record.js.
import { appearanceRequest, aliasList, formQuestions, looksParts, newcomers, parseLooks, postsAbout, subjectOf, tidyLooks } from './npc-record.js';
import { suggestFormsAll } from './name-forms.js';

const STORE = 'sp-imagen-npc-record';
const remembered = () => { try { return JSON.parse(globalThis.localStorage?.getItem(STORE) || '{}') || {}; } catch { return {}; } };
const remember = value => { try { globalThis.localStorage?.setItem(STORE, JSON.stringify({ ...remembered(), ...value })); } catch {} };
// A letter on a coloured disc tells one newcomer from another at a glance; the colour stays with the name.
const hue = name => [...String(name)].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) % 360, 7);
const initial = name => (String(name).trim().match(/\p{L}/u)?.[0] || '?').toLocaleUpperCase();

/**
 * The offers above the NPC cards. `read()` gives { scene, people, cards, maws, skip, declinedNames, declinedForms };
 * the answers go to onRecord(row), onDismiss(name), onAlias(question), onNotSame(question). refresh() draws anew.
 */
export function createNpcOffers({ ui, parent, read, onRecord, onDismiss, onAlias, onNotSame }) {
    const { el, button } = ui;
    const element = el('div', undefined, parent, 'ness-npc-offers');
    element.setAttribute('aria-live', 'polite');
    const seen = new Set();
    // The words the player struck out, kept while the block is drawn anew after a tick or another answer.
    const struck = new Map();
    let busy = false;

    function refresh() {
        const state = read();
        const questions = formQuestions(state.scene, state.people, state.declinedForms);
        const rows = newcomers({ cards: state.cards, maws: state.maws, people: state.people, skip: state.skip, declined: state.declinedNames });
        element.replaceChildren();
        element.hidden = !questions.length && !rows.length;
        // The first scene of an old library asks about many people at once (nine in a real chat): one press for all.
        const choices = new Map();
        if (questions.length > 1) {
            const head = el('div', undefined, element, 'ness-npc-forms-head');
            el('p', 'Похоже на другие падежи имён из библиотеки. Проверь слова: лишнее можно снять нажатием.', head, 'ness-npc-offers-head');
            const all = button('Да, всё верно · ' + questions.length, head, () => answer(all, async () => {
                const failed = [];
                for (const question of questions) {
                    try { await onAlias(choices.get(question)()); }
                    catch (error) { failed.push(question.name + ': ' + String(error?.message || error)); }
                }
                if (failed.length) throw Error('Не записалось: ' + failed.join('; '));
            }), 'quiet ness-npc-yes');
            all.setAttribute('aria-label', 'Записать отмеченные слова всех ' + questions.length + ' вопросов как другие имена');
        }
        for (const question of questions) {
            const key = 'q|' + question.id;
            const line = el('div', undefined, element, 'ness-npc-question');
            if (!seen.has(key)) { line.classList.add('ness-npc-enter');seen.add(key); }
            // Every word of the scene is a chip, all on: a press takes one off when it is somebody else.
            if (!struck.has(question.id)) struck.set(question.id, new Set());
            const off = struck.get(question.id);
            for (const word of [...off]) if (!question.words.includes(word)) off.delete(word);
            if (off.size >= question.words.length) off.clear();
            const pair = el('div', undefined, line, 'ness-npc-pair');
            for (const word of question.words) {
                const chip = button('«' + word + '»', pair, () => {
                    if (off.has(word)) off.delete(word); else if (off.size < question.words.length - 1) off.add(word); else return;
                    chip.setAttribute('aria-pressed', String(!off.has(word)));
                }, 'quiet ness-npc-word');
                chip.setAttribute('aria-pressed', String(!off.has(word)));
                if (question.words.length > 1) chip.title = 'Нажми, если это слово про кого-то другого';
                else chip.disabled = true;
            }
            const tail = el('p', undefined, line, 'ness-npc-tail');
            el('span', 'Это ', tail);
            el('b', question.name, tail, 'ness-npc-known');
            el('span', ' из библиотеки?', tail);
            const picked = () => ({ ...question, words: question.words.filter(word => !off.has(word)), skipped: [...off] });
            choices.set(question, picked);
            const answers = el('div', undefined, line, 'ness-npc-answers');
            const yes = button('Да', answers, () => answer(yes, () => onAlias(picked())), 'quiet ness-npc-yes');
            yes.setAttribute('aria-label', 'Да, это ' + question.name + ': записать отмеченные слова как другие имена');
            yes.title = 'Отмеченные слова лягут в «Другие имена» карточки, и SP будет узнавать их само';
            const no = button('Нет, другой человек', answers, () => answer(no, () => onNotSame(question)), 'quiet');
            no.title = 'Больше не спрашивать про эти слова в этом чате; появится NPC «' + question.words[0] + '»';
        }
        if (rows.length) {
            const head = el('p', rows.length === 1 ? 'Новый человек в сцене. В библиотеке его ещё нет:' : 'Новые люди в сцене. В библиотеке их ещё нет:', element, 'ness-npc-offers-head');
            head.id = 'ness-npc-offers-head';
        }
        for (const row of rows) {
            const key = 'n|' + row.name;
            const line = el('div', undefined, element, 'ness-npc-newcomer');
            if (!seen.has(key)) { line.classList.add('ness-npc-enter');seen.add(key); }
            const disc = el('span', initial(row.name), line, 'ness-npc-disc');
            disc.style.setProperty('--npc-hue', String(hue(row.name)));disc.setAttribute('aria-hidden', 'true');
            const who = el('div', undefined, line, 'ness-npc-who');
            el('strong', row.name, who);
            el('small', row.from === 'maws' ? (row.confirmed ? 'есть в MAWS' : 'предложен MAWS') : row.tags ? 'карточка NPC · внешность есть в MAWS' : row.appearance ? 'карточка NPC · с внешностью' : 'карточка NPC', who);
            const record = button('В библиотеку', line, () => { if (!busy) onRecord(row); }, 'quiet ness-npc-record');
            record.setAttribute('aria-label', 'Записать ' + row.name + ' в библиотеку');
            const skip = button('×', line, () => answer(skip, () => onDismiss(row.name)), 'icon quiet ness-npc-skip');
            skip.setAttribute('aria-label', 'Не предлагать ' + row.name + ' в этом чате');skip.title = 'Не предлагать в этом чате';
        }
    }
    async function answer(control, run) {
        if (busy) return;
        busy = true;control.disabled = true;
        try { await run(); }
        catch (error) { globalThis.toastr?.warning?.(String(error?.message || error), 'SP Imagen'); }
        finally { busy = false;refresh(); }
    }
    refresh();
    return { element, refresh };
}

/**
 * The window «Записать NPC». `dialog`: a child window of the review; `seed`: {name, tags, appearance, clothing, from, confirmed};
 * `api`: { prompt(), ask(messages, options, signal), jailbreak(), wasCut(since), save(person), hang(id, name, text) };
 * `chat`: the posts; onSaved(result) when the card is written; onLayout(result) for «Разложить по ракурсам».
 */
export function openNpcRecordWindow({ dialog, seed, api, chat = [], onSaved = () => {}, onLayout = () => {} }) {
    const { el, button, input, area, body, actions } = dialog;
    const saved = remembered();
    let controller = null, before = null, written = null;
    dialog.box.classList.add('ness-npc-window');

    el('p', 'Карточка ляжет в библиотеку, и дальше SP сам подтянет внешность, когда человек в сцене. Длинной внешности не нужно: хватит того, что его отличает, и каждую черту один раз.', body, 'ness-note ness-npc-lead');
    const form = el('div', undefined, body, 'ness-npc-form');

    const nameBox = el('label', undefined, form, 'ness-field');
    el('span', 'Имя', nameBox, 'ness-label');
    const name = input(seed.name || '');nameBox.appendChild(name);name.setAttribute('autocomplete', 'off');

    const aliasBox = el('div', undefined, form, 'ness-field ness-npc-aliases');
    const aliasLabel = el('label', undefined, aliasBox);
    el('span', 'Другие имена и псевдонимы', aliasLabel, 'ness-label');
    const aliases = input('');aliasLabel.appendChild(aliases);
    aliases.placeholder = 'Через запятую: прозвище, фамилия, «Дару»';aliases.setAttribute('autocomplete', 'off');
    const formsRow = el('div', undefined, aliasBox, 'ness-alias-forms');
    const formsNote = el('p', '', aliasBox, 'ness-note ness-alias-forms-note');formsNote.hidden = true;
    const suggest = button('Подсказать формы', formsRow, showForms, 'quiet ness-alias-suggest');
    suggest.setAttribute('aria-label', 'Подсказать другие падежи имени');
    function showForms() {
        for (const node of [...formsRow.querySelectorAll('.ness-alias-form')]) node.remove();
        const who = name.value.trim(), have = aliasList(aliases.value, who), kind = type.value || subjectOf(looks.value), all = who ? suggestFormsAll([who, ...have], { woman: kind ? kind === 'girl' : undefined }) : [], forms = all.filter(form => !have.includes(form));
        formsNote.hidden = false;
        formsNote.textContent = !who ? 'Сначала впиши имя.' : !all.length ? 'Для «' + who + '» форм не придумать: впиши их вручную, если нужны.' : !forms.length ? 'Все формы уже среди имён.' : 'Нажми те, что встречаются в чате. SP узнаёт человека только по вписанным именам.';
        for (const form of forms) {
            const offer = button('+ ' + form, formsRow, () => { aliases.value = [...aliasList(aliases.value, who), form].join(', ');offer.remove();if (!formsRow.querySelector('.ness-alias-form')) formsNote.textContent = 'Все формы уже среди имён.';checkExtra(); }, 'quiet ness-alias-form');
            offer.setAttribute('aria-label', 'Добавить форму ' + form);
        }
    }

    // A canon character: the model knows the looks from the canon, the player's wishes change them.
    const fandomLine = el('label', undefined, form, 'ness-tag-layout-switch');
    const fandomCheck = el('input', undefined, fandomLine);fandomCheck.type = 'checkbox';
    el('span', 'Персонаж из фандома: аниме, игры, книги, сериала', fandomLine);
    const fandom = input('');fandom.placeholder = 'Откуда он, например название тайтла';fandom.setAttribute('aria-label', 'Фандом');fandom.hidden = true;form.appendChild(fandom);
    fandomCheck.onchange = () => { fandom.hidden = !fandomCheck.checked;if (fandomCheck.checked) fandom.focus();sync(); };

    const wishBox = el('label', undefined, form, 'ness-field');
    el('span', 'Мои правки', wishBox, 'ness-label');
    const wishes = area('');wishes.rows = 2;wishBox.appendChild(wishes);
    wishes.placeholder = 'Таймскип: ей уже 25. Уши русалки, акулий хвост.';
    el('p', 'Сильнее канона и постов: модель напишет внешность с ними.', wishBox, 'ness-note');

    const looksBox = el('div', undefined, form, 'ness-field ness-npc-looks');
    const looksLabel = el('label', undefined, looksBox);
    el('span', 'Внешность', looksLabel, 'ness-label');
    // «1boy» and the name have fields of their own (Nest, 29.12.2026): out of the looks, so the prompt does not say them twice.
    const first = tidyLooks(seed.tags || seed.appearance || '', { names: [seed.name || ''] });
    const looks = area(first.looks);looks.rows = 3;looksLabel.appendChild(looks);
    looks.placeholder = 'adult woman, slim build, freckles, long wavy red hair, green eyes';
    const from = el('p', '', looksBox, 'ness-note ness-npc-from');
    from.textContent = seed.tags ? (seed.confirmed === false ? 'Взято из MAWS. Он сам предложил этого человека, проверь теги.' : 'Взято из MAWS.') : seed.appearance ? 'Взято из карточки NPC.' : 'Пусто: впиши вручную или собери по постам.';
    // «boy» and the name typed into the looks by hand: told, and taken off only on the player's press (Sasha, 29.12.2026).
    const extra = el('div', undefined, looksBox, 'ness-npc-extra');extra.hidden = true;
    const extraText = el('p', '', extra, 'ness-note');
    const shown = () => [name.value.trim(), ...aliasList(aliases.value, name.value.trim()), tag.value.trim()];
    const clean = button('Убрать', extra, () => {
        const tidy = tidyLooks(looks.value, { names: shown() });
        before = { looks: looks.value, type: type.value, tag: tag.value };
        looks.value = tidy.looks;if (tidy.type && !type.value) type.value = tidy.type;
        status('', '');sync();
    }, 'quiet ness-npc-clean');clean.setAttribute('aria-label', 'Убрать из внешности тип, имя и повторы');
    function checkExtra() {
        // Counted, not a set: «freckles, freckles» keeps one, and the second is told too.
        const left = new Map();
        for (const part of looksParts(tidyLooks(looks.value, { names: shown() }).looks)) left.set(part, (left.get(part) || 0) + 1);
        const gone = [...new Set(looksParts(looks.value).filter(part => {
            const count = left.get(part) || 0;
            if (count) left.set(part, count - 1);
            return !count;
        }))];
        extra.hidden = !gone.length;
        if (gone.length) extraText.textContent = 'Уже есть в полях выше или повторяется: ' + gone.map(part => '«' + part + '»').join(', ') + '.';
    }
    const gather = el('div', undefined, looksBox, 'ness-npc-gather');
    const ask = button('', gather, () => void collect(), 'quiet ness-npc-ask');
    const undo = button('↶ Как было', gather, () => { if (before === null) return;looks.value = before.looks;type.value = before.type;tag.value = before.tag;before = null;status('', '');sync(); }, 'quiet ness-npc-undo');undo.hidden = true;
    const jailLine = el('label', undefined, gather, 'ness-tag-layout-switch ness-npc-jail');
    const jailCheck = el('input', undefined, jailLine);jailCheck.type = 'checkbox';
    jailCheck.checked = typeof saved.jailbreak === 'boolean' ? saved.jailbreak : Boolean(api.jailbreak?.().on);
    el('span', 'jailbreak', jailLine);jailLine.title = 'Отправить jailbreak из «Режиссёр» вместе с запросом';
    jailCheck.onchange = () => remember({ jailbreak: jailCheck.checked });
    const state = el('div', undefined, looksBox, 'ness-npc-state');state.setAttribute('role', 'status');state.hidden = true;

    // Who and the name for the prompt: «| boy, kurogane akira, <looks>». The model fills them, the player corrects them.
    // Above the looks, in the order of the prompt: the type, the name, then the looks.
    const identity = el('div', undefined, form, 'ness-npc-identity');form.insertBefore(identity, looksBox);
    const typeBox = el('label', undefined, identity, 'ness-field');
    el('span', 'Тип', typeBox, 'ness-label');
    const type = el('select', undefined, typeBox, 'ness-input');type.setAttribute('aria-label', 'Тип персонажа для промпта');
    for (const [value, text] of [['', 'Не указан'], ['girl', 'Девушка · girl'], ['boy', 'Парень · boy'], ['other', 'Другое · other']]) {
        const option = el('option', text, type);option.value = value;
    }
    type.value = first.type || subjectOf(first.looks);
    const tagBox = el('label', undefined, identity, 'ness-field');
    el('span', 'Имя для промпта', tagBox, 'ness-label');
    const tag = input('');tagBox.appendChild(tag);tag.setAttribute('autocomplete', 'off');tag.setAttribute('aria-label', 'Имя для промпта');
    tag.placeholder = 'kurogane akira';
    for (const field of [looks, name, aliases, tag]) field.addEventListener('input', checkExtra);
    el('p', 'Идут в промпт перед внешностью, во внешность их писать не нужно. Имя для промпта — тег героя из фандома, у своего персонажа пусто.', identity, 'ness-note ness-npc-identity-note');

    const shelfLine = el('label', undefined, form, 'ness-tag-layout-switch');
    const shelf = el('input', undefined, shelfLine);shelf.type = 'checkbox';shelf.checked = saved.shelf !== false;
    el('span', 'Метка «NPC» в библиотеке', shelfLine);
    shelf.onchange = () => remember({ shelf: shelf.checked });

    const error = el('p', '', body, 'ness-error');error.hidden = true;
    const cancel = button('Отмена', actions, () => dialog.finish(), 'quiet');
    const save = button('Записать', actions, () => void write(), 'primary');

    function status(kind, text) {
        state.hidden = !text;state.dataset.kind = kind || 'note';state.replaceChildren();
        if (!text) return;
        el('p', text, state, 'ness-tag-layout-message');
        if (kind === 'wait') el('span', undefined, state, 'ness-tag-layout-wait').setAttribute('aria-hidden', 'true');
    }
    function sync() {
        const asking = Boolean(controller);
        ask.textContent = asking ? 'Остановить' : fandomCheck.checked ? '✦ Собрать по канону и постам' : '✦ Собрать по постам';
        ask.setAttribute('aria-label', asking ? 'Остановить запрос' : 'Собрать внешность моделью');
        undo.hidden = before === null || asking;
        for (const node of [name, aliases, looks, type, tag, wishes, fandom, fandomCheck, jailCheck, save, clean]) node.disabled = asking;
        checkExtra();
    }

    async function collect() {
        if (controller) { controller.abort();return; }
        const who = name.value.trim();
        if (!who) { status('fail', 'Сначала впиши имя.');name.focus();return; }
        if (fandomCheck.checked && !fandom.value.trim()) { status('fail', 'Впиши, откуда персонаж: название аниме, игры, книги или сериала.');fandom.focus();return; }
        const posts = postsAbout(chat, who, aliasList(aliases.value, who));
        const count = (posts.match(/^ПОСТ \d+, /gmu) || []).length;
        const many = count % 10 === 1 && count % 100 !== 11 ? ' пост' : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? ' поста' : ' постов';
        const messages = [{ role: 'system', content: api.prompt() }, { role: 'user', content: appearanceRequest({ name: who, fandom: fandomCheck.checked ? fandom.value : '', wishes: wishes.value, posts, current: looks.value }) }];
        controller = new AbortController();
        const since = Date.now();
        status('wait', posts ? 'Модель читает ' + count + many + ' про «' + who + '»' + (fandomCheck.checked ? ' и вспоминает канон' : '') + '…' : fandomCheck.checked ? 'Постов про «' + who + '» нет: модель пишет по канону…' : 'Постов про «' + who + '» нет: модель пишет по твоим правкам…');sync();
        let raw = '';
        try {
            raw = await api.ask(messages, { jailbreak: jailCheck.checked }, controller.signal);
        } catch (failure) {
            const stopped = controller.signal.aborted;controller = null;
            if (dialog.closed) return;
            const said = String(failure?.message || failure);
            status(stopped ? '' : 'fail', stopped ? 'Остановлено. Внешность не тронута.' : 'Ответ от модели не пришёл. ' + (/не вернул текст|пуст(ой|ое)? ответ|без итогового текста|empty/i.test(said) ? 'Возможно, цензура.' + (jailCheck.checked ? '' : ' Можно отметить jailbreak и повторить.') : said));
            sync();return;
        }
        controller = null;
        if (dialog.closed) return;
        const got = parseLooks(raw, { name: who, aliases: aliasList(aliases.value, who), canon: fandomCheck.checked });
        const tags = got.looks;
        if (!tags) {
            status('fail', api.wasCut?.(since) ? 'Ответ модели оборвался: не хватило лимита токенов. Увеличь «Токенов на ответ» в «Режиссёр» и повтори.' : 'Модель ответила пусто. Возможно, цензура.' + (jailCheck.checked ? '' : ' Можно отметить jailbreak и повторить.'));
            sync();return;
        }
        before = { looks: looks.value, type: type.value, tag: tag.value };looks.value = tags;
        if (got.subject) type.value = got.subject;
        if (got.promptName) tag.value = got.promptName;
        status('done', 'Готово. Поправь, если что-то не так.' + (api.wasCut?.(since) ? ' Ответ мог оборваться на лимите токенов: проверь конец.' : ''));sync();
    }

    const fail = (text, field) => { error.textContent = text;error.hidden = false;error.scrollIntoView?.({ block: 'nearest' });field?.focus(); };
    async function write() {
        error.hidden = true;
        const who = name.value.trim(), others = aliasList(aliases.value, who), promptName = tag.value.trim();
        // What the player typed by hand is saved as typed: nothing of it is taken off without being seen (Sasha, 29.12.2026).
        const tags = looks.value.trim();
        if (!who) { fail('Впиши имя.', name);return; }
        if (!tags) { fail('Впиши внешность: хотя бы пару черт, или нажми «Собрать по постам».', looks);return; }
        save.disabled = true;cancel.disabled = true;
        try {
            written = await api.save({ name: who, aliases: others, base: tags, subject: type.value || tidyLooks(tags).type || subjectOf(tags), promptName, shelf: shelf.checked });
        } catch (failure) {
            if (dialog.closed) return;
            save.disabled = false;cancel.disabled = false;fail(String(failure?.message || failure));return;
        }
        // The card is in the library even when the window was closed meanwhile: the review learns of it all the same.
        const told = onSaved(written) || {};
        if (dialog.closed) return;
        finished(told);
    }

    // After the card: the clothes of the scene as an outfit, then the tags by angles. Both only on the player's press.
    function finished(told) {
        body.replaceChildren();actions.replaceChildren();
        const done = el('div', undefined, body, 'ness-npc-done');
        el('span', '✓', done, 'ness-npc-done-mark').setAttribute('aria-hidden', 'true');
        const words = el('div', undefined, done);
        el('strong', written.name + ' в библиотеке', words);
        el('p', 'Галочка в «Участниках» уже стоит.' + (told.removedCard ? ' Карточка NPC с тем же именем убрана, чтобы человек не попал в кадр дважды.' : ''), words, 'ness-note');
        const clothes = String(seed.clothing || '').trim();
        const wear = el('div', undefined, body, 'ness-npc-wear');
        const rest = el('div', undefined, body, 'ness-npc-next');
        const close = button('Готово', actions, () => dialog.finish(), 'primary');
        if (clothes) {
            const on = written.subject === 'girl' ? 'на ней' : written.subject === 'boy' ? 'на нём' : 'на персонаже';
            el('span', 'Сейчас ' + on + ':', wear, 'ness-label');
            const text = area(clothes);text.rows = 2;text.setAttribute('aria-label', 'Одежда сейчас');wear.appendChild(text);
            el('p', 'Записать в гардероб как наряд? Он наденется сам, пока не выберешь другой.', wear, 'ness-note');
            const answers = el('div', undefined, wear, 'ness-npc-answers');
            const wearError = el('p', '', wear, 'ness-error');wearError.hidden = true;
            const yes = button('Записать в наряд', answers, () => {
                if (!text.value.trim()) { wearError.textContent = 'Впиши, что на персонаже, или нажми «Не надо».';wearError.hidden = false;text.focus();return; }
                try {
                    const made = api.hang(written.id, written.name, text.value);
                    wear.replaceChildren();
                    el('p', made === 'skin' ? 'Это не одежда, а открытое тело: наряд не нужен.' : made ? 'Наряд «' + made.name + '» в гардеробе.' : 'Такой наряд уже есть.', wear, 'ness-note ness-npc-said');
                    then();
                } catch (failure) { wearError.textContent = String(failure?.message || failure);wearError.hidden = false; }
            }, 'quiet ness-npc-yes');
            button('Не надо', answers, () => { wear.replaceChildren();then(); }, 'quiet');
            yes.focus();
        } else { wear.remove();then(); }
        function then() {
            rest.replaceChildren();
            el('p', 'Теги можно разложить по ракурсам: что видно спереди, сзади, на портрете. Это отдельный запрос к модели.', rest, 'ness-note');
            const lay = button('✦ Разложить по ракурсам', rest, () => { dialog.finish();onLayout(written); }, 'quiet ness-tag-layout-open');
            lay.focus();
            close.textContent = 'Не сейчас';
        }
    }

    sync();
    if (!name.value) name.focus(); else looks.focus();
    return { stop: () => controller?.abort() };
}
