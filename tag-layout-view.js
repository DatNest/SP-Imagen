// The window «Разложить по ракурсам» of a library card: which tags, which model, the jailbreak, the answer.
// The rules are in tag-layout.js. A request goes only on the player's press, and never again by itself.
import { applyLayout, cardTags, emptyViews, layoutMessages, parseLayout, unplacedTags, viewLabel } from './tag-layout.js';

const STORE = 'sp-imagen-tag-layout';
const remembered = () => { try { return JSON.parse(globalThis.localStorage?.getItem(STORE) || '{}') || {}; } catch { return {}; } };
const remember = value => { try { globalThis.localStorage?.setItem(STORE, JSON.stringify(value)); } catch {} };
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
const tagsWord = n => n + ' ' + plural(n, 'тег', 'тега', 'тегов');

/**
 * `dialog`: a child window of the library, `board`: the tag board of the card (readBase, takeLayout, showPreset),
 * `api`: getExtension().tagLayout, `name`: the name of the card, `format`: tags or prose.
 * A card written from a scene has no board on screen (no `showPreset`): the layout goes into the library at once.
 */
export function openTagLayoutWindow({ dialog, board, api, name = '', format = 'tags' }) {
    const { el, button, body, actions } = dialog;
    const saved = remembered();
    let wantAll = saved.all === true, all = wantAll, add = saved.add === true, profileId = String(saved.profileId || ''), useProfile = saved.useProfile === true && Boolean(profileId);
    const jail = api.jailbreak();
    let sendJail = typeof saved.jailbreak === 'boolean' ? saved.jailbreak : jail.on, jailText = jail.text, controller = null, retry = null, saving = false;
    dialog.box.classList.add('ness-tag-layout');
    const onBoard = typeof board.showPreset === 'function';

    el('p', onBoard
        ? 'Модель прочитает теги и скажет, где на теле виден каждый. По её ответу теги сами лягут в нужные ракурсы. Сами теги не меняются, а всё сделанное отменяет ↶ на доске.'
        : 'Модель прочитает теги и скажет, где на теле виден каждый. По её ответу теги сами лягут в нужные ракурсы карточки. Посмотреть и поправить их можно потом в библиотеке.', body, 'ness-note ness-tag-layout-lead');

    // Which tags.
    const which = el('div', undefined, body, 'ness-tag-layout-group');
    el('span', 'Какие теги', which, 'ness-label');
    const pick = el('div', undefined, which, 'ness-tag-layout-pick');
    pick.setAttribute('role', 'radiogroup');pick.setAttribute('aria-label', 'Какие теги раскладывать');
    const onlyNew = button('', pick, () => { wantAll = false; sync(); }, 'quiet ness-tag-layout-option');
    const everything = button('', pick, () => { wantAll = true; sync(); }, 'quiet ness-tag-layout-option');
    for (const option of [onlyNew, everything]) option.setAttribute('role', 'radio');
    const whichNote = el('p', '', which, 'ness-note');

    // What is missing.
    const fill = el('label', undefined, body, 'ness-tag-layout-switch');
    const fillCheck = el('input', undefined, fill);fillCheck.type = 'checkbox';fillCheck.checked = add;
    el('span', 'Дописать недостающее', fill);
    const fillNote = el('p', '', body, 'ness-note ness-tag-layout-under');
    fillCheck.onchange = () => { add = fillCheck.checked; sync(); };

    // Which model.
    const model = el('div', undefined, body, 'ness-tag-layout-group');
    el('span', 'Модель', model, 'ness-label');
    const models = el('div', undefined, model, 'ness-tag-layout-pick');
    models.setAttribute('role', 'radiogroup');models.setAttribute('aria-label', 'Какой моделью раскладывать');
    const asDirector = button('Как у режиссёра', models, () => { useProfile = false; sync(); }, 'quiet ness-tag-layout-option');
    const asProfile = button('Профиль Таверны', models, () => { useProfile = true; sync(); profiles.focus(); }, 'quiet ness-tag-layout-option');
    for (const option of [asDirector, asProfile]) option.setAttribute('role', 'radio');
    const profiles = el('select', undefined, model, 'ness-input ness-tag-layout-profiles');
    profiles.setAttribute('aria-label', 'Профиль подключения Таверны');
    const modelNote = el('p', '', model, 'ness-note');
    profiles.onchange = () => { profileId = profiles.value; sync(); };
    let profileList = [];
    void api.profiles().then(list => { profileList = Array.isArray(list) ? list : []; }, () => { profileList = []; }).then(() => { if (!dialog.closed) fillProfiles(); });
    function fillProfiles() {
        profiles.replaceChildren();
        const empty = el('option', profileList.length ? 'Выбери профиль' : 'Профилей подключения нет', profiles);empty.value = '';
        for (const item of profileList) { const option = el('option', item.name, profiles);option.value = item.id; }
        if (profileId && !profileList.some(item => item.id === profileId)) profileId = '';
        profiles.value = profileId;sync();
    }

    // The jailbreak.
    const jailBox = el('div', undefined, body, 'ness-tag-layout-group ness-tag-layout-jail');
    const jailLine = el('label', undefined, jailBox, 'ness-tag-layout-switch');
    const jailCheck = el('input', undefined, jailLine);jailCheck.type = 'checkbox';jailCheck.checked = sendJail;
    el('span', 'Отправить jailbreak', jailLine);
    jailCheck.onchange = () => { sendJail = jailCheck.checked; sync(); };
    const jailMore = el('details', undefined, jailBox, 'ness-tag-layout-jail-text');
    const jailSummary = el('summary', '', jailMore);
    const jailArea = el('textarea', undefined, jailMore, 'ness-input ness-area');
    jailArea.value = jailText;jailArea.spellcheck = false;jailArea.rows = 5;
    jailArea.placeholder = 'Здесь пусто. Впиши свой jailbreak: в SP Imagen готового нет.';
    jailArea.setAttribute('aria-label', 'Текст jailbreak');
    const jailRow = el('div', undefined, jailMore, 'ness-tag-layout-jail-row');
    el('p', 'Сохранённый текст уходит везде, где включён jailbreak. Включается он в «Режиссёр».', jailRow, 'ness-note');
    const jailSave = button('Сохранить', jailRow, () => { api.saveJailbreak(jailArea.value);jailText = jailArea.value;sync();jailSave.textContent = 'Сохранено';setTimeout(() => { jailSave.textContent = 'Сохранить'; }, 1400); }, 'quiet');
    jailArea.oninput = () => sync();
    if (!jailText.trim()) jailMore.open = sendJail;

    // What happened.
    const result = el('div', undefined, body, 'ness-tag-layout-result');
    result.setAttribute('aria-live', 'polite');result.hidden = true;

    const close = button('Закрыть', actions, () => dialog.finish(), 'quiet');
    const run = button('Разложить', actions, () => void start(), 'primary');

    function sync() {
        const state = board.readBase(), tags = cardTags(state), loose = unplacedTags(state), empty = emptyViews(state);
        all = wantAll || !loose.length && tags.length > 0;
        onlyNew.textContent = 'Только неразложенные · ' + loose.length;
        everything.textContent = 'Все заново · ' + tags.length;
        onlyNew.disabled = !loose.length || Boolean(controller);everything.disabled = !tags.length || Boolean(controller);
        onlyNew.setAttribute('aria-checked', String(!all));everything.setAttribute('aria-checked', String(all));
        whichNote.textContent = !tags.length ? 'В карточке пока нет тегов внешности.'
            : all ? 'Каждый тег ляжет туда, куда скажет модель. Тег, который она пропустит, останется, где был.'
            : !loose.length ? 'Все теги уже стоят хотя бы в одном ракурсе.'
            : 'Теги, которые ты уже разложила, останутся как есть.';
        fillNote.textContent = add
            ? (empty.length ? 'Пусто сейчас: ' + empty.map(viewLabel).join(', ') + '. ' : '') + 'Модель допишет только то, что следует из карточки, например как волосы лежат на спине. Новые теги встанут в конец списка.'
            : 'Модель только раскладывает: новых тегов не будет.';
        asDirector.setAttribute('aria-checked', String(!useProfile));asProfile.setAttribute('aria-checked', String(useProfile));
        profiles.hidden = !useProfile;
        const director = api.director();
        const directorName = director.mode === 'direct' ? 'свой адрес' + (director.model ? ', ' + director.model : '') : profileList.find(item => item.id === director.profileId)?.name || 'профиль из «Режиссёр»';
        modelNote.textContent = useProfile ? (profileId ? 'Остальные настройки запроса — как у режиссёра.' : 'Выбери, каким профилем отправить.') : 'Сейчас это ' + directorName + '.';
        const changed = jailArea.value !== jailText;
        jailSave.disabled = !changed;
        jailSummary.textContent = jailText.trim() ? 'Текст jailbreak' + (changed ? ' · не сохранён' : '') : 'Текст jailbreak · пусто' + (changed ? ', не сохранён' : '');
        const jailEmpty = sendJail && !jailArea.value.trim();
        jailCheck.disabled = Boolean(controller);
        if (jailEmpty) jailMore.open = true;
        const busy = Boolean(controller), wanted = all ? tags.length : loose.length;
        run.disabled = saving || (busy ? false : !wanted || (useProfile && !profileId) || jailEmpty || changed && sendJail);
        run.textContent = busy ? 'Остановить' : 'Разложить' + (wanted ? ' ' + tagsWord(wanted) : '');
        run.title = jailEmpty ? 'Jailbreak отмечен, но его текст пуст' : changed && sendJail ? 'Сначала сохрани текст jailbreak' : '';
        for (const node of [fillCheck, profiles, asDirector, asProfile, jailArea]) node.disabled = busy;
        remember({ all: wantAll, add, profileId, useProfile, jailbreak: sendJail });
    }

    async function start(again = null) {
        if (saving) return;
        if (controller) { controller.abort(); return; }
        const state = board.readBase(), every = cardTags(state);
        const tags = again?.tags || (all ? every : unplacedTags(state)), adding = again ? again.add : add;
        if (!tags.length) return;
        retry = null;controller = new AbortController();
        show('wait', 'Модель раскладывает ' + tagsWord(tags.length) + '…');sync();
        let raw = '';
        const since = Date.now();
        try {
            raw = await api.ask(layoutMessages({ tags, all: every, missing: emptyViews(state), add: adding, prompt: api.prompt(), name }), { profileId: useProfile ? profileId : '', jailbreak: sendJail }, controller.signal);
        } catch (error) {
            const stopped = controller.signal.aborted;controller = null;
            if (dialog.closed) return;
            if (stopped) { show('', 'Остановлено. Теги не тронуты.');sync();return; }
            // An empty answer is a refusal as often as not; a wrong key or a fallen connection is said as it is.
            const said = String(error?.message || error);
            retry = { tags, add: adding };show('fail', 'Ответ от модели не пришёл. ' + (/не вернул текст|пуст(ой|ое)? ответ|без итогового текста|empty/i.test(said) ? 'Возможно, цензура.' + (sendJail ? '' : ' Можно отметить jailbreak и повторить.') : said));sync();return;
        }
        controller = null;
        if (dialog.closed) return;
        const layout = parseLayout(raw, tags);
        if (!layout) {
            retry = { tags, add: adding };
            show('fail', api.wasCut?.(since)
                ? 'Ответ модели оборвался: не хватило лимита токенов, теги не тронуты. Увеличь «Токенов на ответ» в «Режиссёр» (или в своём профиле) и повтори.'
                : 'Ответ от модели не пришёл. Возможно, цензура.' + (sendJail ? '' : ' Можно отметить jailbreak и повторить.'));
            sync();return;
        }
        // The answer is for the card as it was asked about: a card changed meanwhile is not laid out by it.
        const now = board.readBase();
        if (now.base !== state.base) { retry = null;show('fail', 'Карточку поменяли, пока модель думала. Теги не тронуты: нажми «Разложить» ещё раз.');sync();return; }
        const done = applyLayout(now, layout, { format });
        // A card of the library is written there before the window says so; the board of the library takes it at once.
        let took;
        saving = true;sync();
        try { took = await board.takeLayout(done.state); }
        catch (failure) { saving = false;if (dialog.closed) return;retry = null;show('fail', 'Раскладка не записалась: ' + String(failure?.message || failure));sync();return; }
        saving = false;
        if (dialog.closed) return;
        if (!took) { show('fail', 'Карточка сейчас недоступна для правки.');sync();return; }
        retry = done.skipped.length ? { tags: layout.skipped, add: false } : null;
        show('done', done);sync();
    }

    function show(kind, value) {
        result.hidden = !kind && !value;result.replaceChildren();result.dataset.kind = kind || 'note';
        if (!result.hidden) setTimeout(reveal, 0);
        if (kind !== 'done') {
            el('p', String(value), result, 'ness-tag-layout-message');
            if (kind === 'wait') el('span', undefined, result, 'ness-tag-layout-wait').setAttribute('aria-hidden', 'true');
            if (kind === 'fail' && retry?.tags.length) button('Повторить', result, () => void start(retry), 'quiet ness-tag-layout-retry');
            return;
        }
        const done = value;
        el('p', plural(done.placed, 'Разложен ', 'Разложено ', 'Разложено ') + tagsWord(done.placed) + (done.added.length ? ', дописано ' + done.added.length : '') + (onBoard ? '. Нажми ракурс, чтобы посмотреть.' : '. Карточка в библиотеке.'), result, 'ness-tag-layout-message');
        const views = el('div', undefined, result, 'ness-tag-layout-views');
        for (const [id, count] of Object.entries(done.views)) {
            if (!count) continue;
            const chip = onBoard ? button('', views, () => { board.showPreset(id); dialog.finish(); }, 'quiet ness-tag-layout-view') : el('span', undefined, views, 'ness-button ness-quiet ness-tag-layout-view');
            el('span', viewLabel(id), chip);el('b', String(count), chip);
            if (onBoard) chip.title = 'Открыть «' + viewLabel(id) + '» на доске';
        }
        if (done.added.length) {
            const list = el('p', undefined, result, 'ness-tag-layout-added');
            el('span', 'Дописано: ', list);el('span', done.added.join(', '), list);
        }
        if (done.skipped.length) {
            const list = el('p', undefined, result, 'ness-tag-layout-skipped');
            el('span', 'Не разложены, модель их пропустила: ', list);el('span', done.skipped.join(', '), list);
            button('Повторить для ' + tagsWord(done.skipped.length), result, () => void start(retry), 'quiet ness-tag-layout-retry');
        }
        close.textContent = 'Готово';
    }
    // The answer comes under everything: it is brought into view, not left below the fold.
    const reveal = () => result.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });

    sync();
    // The library calls it when the window closes in any way: an answer nobody waits for is not paid for longer.
    return { stop: () => controller?.abort() };
}
