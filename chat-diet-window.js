// The window "Очистка чата": what SP Imagen keeps in the open chat, what of it is spare, and a copy before anything is taken off.
import { KINDS, chatFiles, chatLines, chatWeight, copyName, dropCopy, forgetDrafts, isChosen, makeCopy, samePosts, saveSurely, takeSpare, weighSpare } from './chat-diet.js';

const MB = 1024 * 1024;
export function weightText(bytes) {
    if (!bytes) return '0 КБ';
    if (bytes < 1024) return 'меньше 1 КБ';
    if (bytes < MB) return Math.round(bytes / 1024) + ' КБ';
    return (bytes / MB).toFixed(1).replace('.', ',') + ' МБ';
}
export const postsWord = count => {
    const ten = count % 10, hundred = count % 100;
    return count + ' ' + (ten === 1 && hundred !== 11 ? 'пост' : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? 'поста' : 'постов');
};
const STAYS = ' Начатую картинку можно будет закончить.';
/** The drafts as an addition to the row above, not one more setting of its own. */
const UNDER = 'И сами незаконченные картинки';
const TEXTS = {
    scenes: {
        title: 'Собранные посты у старых картинок',
        note: keep => 'Текст истории, который читал режиссёр: он и так есть в чате. Пропадёт только вкладка «Собранные RP-посты» в просмотре промптов.'
            + (keep ? ' У свежих картинок она останется, последних постов: ' + keep + '.' : ''),
    },
    doubles: { title: 'Повторы и остатки подготовки', note: () => 'Текст записан дважды или остался от уже готовой картинки.' },
    drafts: { title: 'Незаконченные картинки целиком', note: () => 'Подготовка, которая не дошла до рисунка. Продолжить её уже не получится, готовые картинки останутся.' },
};

/** Why the chat must not be touched now, in the words for the player. */
export function blockedReason(ctx, { working = false, page = globalThis.document } = {}) {
    if (!ctx?.chatId || !ctx.chat?.length) return 'Сначала открой чат.';
    if (working) return 'SP Imagen сейчас рисует. Дождись картинки и попробуй ещё раз.';
    const stop = page?.querySelector?.('#mes_stop');
    if (stop && stop.offsetParent !== null) return 'Сейчас пишется ответ. Дождись конца и попробуй ещё раз.';
    if (page?.querySelector?.('#chat .edit_textarea')) return 'В чате открыта правка сообщения. Сохрани её или отмени.';
    return '';
}

function saveToDisk(name, lines) {
    const link = document.createElement('a'), url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'application/jsonl' }));
    link.href = url; link.download = name.replace(/[\\/:*?"<>|]/g, '_') + '.jsonl';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * The whole work: a copy, a check of the copy, the cleaning, a check of the cleaned chat.
 * Returns { before, after, copy }. An error means that the chat is as it was.
 */
export async function cleanChat({ getContext, what, keep, backup, isWorking = () => false, step = () => {}, files = null, confirmFile = async () => true, saveFile = saveToDisk, reason = blockedReason, wait }) {
    const ctx = getContext(), chat = ctx.chat, chatId = ctx.chatId;
    const check = () => {
        const now = getContext();
        if (now.chat !== chat || now.chatId !== chatId) throw new Error('Открылся другой чат. Очистка не начиналась.');
        const why = reason(now, { working: isWorking(chat) });
        if (why) throw new Error(why);
    };
    check();
    files ||= chatFiles({ ctx });
    const before = chatWeight(ctx);
    let copy = '';
    if (backup) {
        step('Делаю копию, ' + weightText(before));
        const lines = chatLines(ctx);
        if (files.character) {
            try { copy = await makeCopy(files, chatId, lines); }
            catch (error) { throw new Error('Копия не получилась, поэтому чат не тронут. ' + String(error?.message || error)); }
        } else {
            copy = copyName(chatId);
            saveFile(copy, lines);
            if (!await confirmFile(copy)) throw new Error('Без копии чистка не началась. Чат не тронут.');
        }
        try {
            check();
            // Something was written to the chat meanwhile: the copy is already an old one.
            if (!samePosts(getContext().chat, lines)) throw new Error('Пока делалась копия, чат изменился. Чат не тронут, нажми ещё раз.');
        } catch (error) { throw new Error(error.message + (files.character ? await dropCopy(files, copy) : '')); }
    }
    step('Убираю лишнее');
    const done = takeSpare(chat, { what, keep });
    if (!done.changed.length) return { before, after: before, copy };
    const after = chatWeight(getContext()), putDrafts = forgetDrafts(getContext(), what.includes('drafts') ? done.changed : []);
    step('Сохраняю и проверяю чат');
    const save = tries => saveSurely({ getContext, files, chatId, ...(tries ? { tries } : {}), ...(wait ? { wait } : {}) });
    if (await save()) return { before, after, copy };
    done.undo(); putDrafts();
    const left = copy ? ' Копия «' + copy + '» осталась.' : '', now = getContext();
    if (now.chat !== chat || now.chatId !== chatId || now.chat[done.changed[0]] !== done.first) throw new Error('Чат открылся заново посреди очистки. Посмотри его вес ещё раз.' + left);
    // The file may be the cleaned one already, only the answer has not come.
    step('Возвращаю всё на место');
    if (await save(2)) throw new Error('Таверна не подтвердила сохранение. Всё убранное возвращено на место.' + left);
    throw new Error('Таверна не отвечает. На экране всё на месте, но в файле лишнее могло уже убраться. Проверь, запущена ли Таверна, и не закрывай страницу, пока чат не сохранится.' + left);
}

const make = (tag, className = '', text = '') => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; };
const shown = () => new Promise(resolve => setTimeout(resolve, 40));

export function createChatDiet({ shell, getContext, settings, save, isWorking, notify, onCleaned = () => {} }) {
    let busy = false;
    function open() {
        const window = shell('SP Imagen · Очистка чата', 'spi-diet', { back: true });
        const room = make('div', 'spd-room'), status = make('p', 'spi-status spd-status');
        status.setAttribute('role', 'status');
        window.dialog.append(room, status);
        const say = text => { status.textContent = text; };
        const empty = (title, text) => { const note = make('div', 'spd-empty'); note.append(make('strong', '', title), make('span', '', text)); room.replaceChildren(note); };

        async function draw(result = null) {
            const why = blockedReason(getContext(), { working: isWorking(getContext()?.chat) });
            if (why) { say(''); empty('Пока нельзя', why); return; }
            say('Взвешиваю чат…');
            await shown();
            if (!room.isConnected) return;
            const ctx = getContext(), chatId = ctx.chatId, keep = settings().scenesKept;
            const total = chatWeight(ctx), spare = weighSpare(ctx.chat, { keep });
            say('');
            const kinds = KINDS.filter(kind => spare[kind].bytes);
            const picked = new Set(kinds.filter(kind => kind !== 'drafts'));
            const head = make('div', 'spd-head');
            if (result) head.append(make('p', 'spd-done', 'Готово: ' + weightText(result.before) + ' → ' + weightText(result.after) + (!result.copy ? '.' : getContext().groupId ? '. Копия скачалась файлом.' : '. Копия «' + result.copy + '» лежит в списке чатов.')));
            if (!kinds.length) {
                empty(result ? 'Больше чистить нечего' : 'Чистить нечего', 'Чат весит ' + weightText(total) + ', лишнего от SP Imagen в нём нет.');
                room.prepend(head);
                return;
            }

            // The chat as a pile of sheets: every kind of the spare is a sheet as thick as it weighs. A chosen one slides out.
            const pile = make('div', 'spd-pile'); pile.setAttribute('aria-hidden', 'true');
            const spareBytes = kinds.reduce((sum, kind) => sum + spare[kind].bytes, 0);
            const sheet = (kind, bytes) => { const node = make('i', 'spd-sheet'); node.dataset.kind = kind; node.style.setProperty('--part', (bytes / total).toFixed(4)); return node; };
            const sheets = new Map(kinds.map(kind => [kind, sheet(kind, spare[kind].bytes)]));
            pile.append(...sheets.values(), sheet('story', Math.max(0, total - spareBytes)));
            const scale = make('div', 'spd-scale'), was = make('span', 'spd-was'), will = make('strong', 'spd-will'), less = make('small'), spareCopy = make('small');
            was.append(make('small', '', 'Сейчас'), make('b', '', weightText(total)));
            const after = make('span', 'spd-after'); after.append(make('small', '', 'Станет'), will);
            scale.append(was, after, less, spareCopy);
            const top = make('div', 'spd-top'); top.append(pile, scale);

            const list = make('div', 'spd-list'), boxes = new Map(), rows = new Map(), under = kinds.includes('doubles') && kinds.includes('drafts');
            for (const kind of kinds) {
                const row = make('label', 'spd-row'); row.dataset.kind = kind;
                const box = make('input'); box.type = 'checkbox'; box.checked = picked.has(kind);
                const words = make('span', 'spd-words');
                words.append(make('strong', '', under && kind === 'drafts' ? UNDER : TEXTS[kind].title), make('small', '', TEXTS[kind].note(keep)));
                const heavy = make('span', 'spd-weight'); heavy.append(make('b', '', (under && kind === 'drafts' ? 'ещё ' : '') + weightText(spare[kind].bytes)), make('small', '', postsWord(spare[kind].posts)));
                row.append(box, words, heavy); list.append(row); boxes.set(kind, box); rows.set(kind, row);
                box.addEventListener('change', () => { if (box.checked) picked.add(kind); else picked.delete(kind); sync(); });
            }
            if (under) {
                const set = make('div', 'spd-set'); rows.get('doubles').before(set);
                rows.get('drafts').classList.add('is-under'); set.append(rows.get('doubles'), rows.get('drafts'));
            }
            const rest = make('p', 'spd-rest', 'История, свайпы, картинки, готовые промпты и ответы режиссёра остаются как есть.');

            const copyRow = make('label', 'spd-row spd-copy'), copyBox = make('input'); copyBox.type = 'checkbox'; copyBox.checked = settings().chatCopy !== false;
            const copyWords = make('span', 'spd-words'), copyNote = make('small');
            copyWords.append(make('strong', '', 'Сначала сделать копию чата'), copyNote);
            const copyWeight = make('span', 'spd-weight'); copyWeight.append(make('b', '', 'Вес копии: ' + weightText(total)), make('small', '', 'Дополнительно займёт столько места в памяти устройства, пока копию не удалить. Таверна может сохранить ещё и свою автокопию такого же веса.'));
            copyRow.append(copyBox, copyWords, copyWeight);
            copyBox.addEventListener('change', () => { settings().chatCopy = copyBox.checked; save(); sync(); });

            const actions = make('div', 'spi-dialog-actions'), go = make('button', 'menu_button spi-primary spd-go'); go.type = 'button'; actions.append(go);
            function sync() {
                // A draft goes together with its second copy, so without the row above there is nothing to add.
                if (under) {
                    if (!picked.has('doubles')) picked.delete('drafts');
                    boxes.get('drafts').checked = picked.has('drafts'); boxes.get('drafts').disabled = !picked.has('doubles');
                    rows.get('doubles').querySelector('.spd-words small').textContent = TEXTS.doubles.note(keep) + (picked.has('drafts') ? '' : STAYS);
                }
                const what = [...picked];
                const off = kinds.filter(kind => isChosen(what, kind)).reduce((sum, kind) => sum + spare[kind].bytes, 0);
                for (const [kind, node] of sheets) node.dataset.out = String(isChosen(what, kind));
                will.textContent = weightText(total - off);
                less.textContent = off ? 'Легче на ' + weightText(off) : 'Ничего не выбрано';
                const group = Boolean(ctx.groupId);
                copyNote.textContent = !copyBox.checked ? 'Копии не будет: вернуть убранное не получится.'
                    : group ? 'Чат групповой, поэтому копия скачается файлом .jsonl.' : 'Ляжет отдельным чатом в список чатов этого персонажа. Чистка начнётся, только когда копия проверена.';
                copyWeight.hidden = !copyBox.checked;
                spareCopy.textContent = copyBox.checked ? 'Копия отдельно: ' + weightText(total) : 'Без копии';
                go.disabled = !off || busy;
                go.textContent = copyBox.checked ? 'Сделать копию и очистить' : 'Очистить без копии';
            }
            sync();
            go.addEventListener('click', async () => {
                if (busy) return;
                if (getContext().chatId !== chatId) { void draw(); return; }
                const what = KINDS.filter(kind => isChosen([...picked], kind)), backup = copyBox.checked;
                busy = true; room.inert = true; room.dataset.busy = 'true';
                let done = null;
                try {
                    done = await cleanChat({
                        getContext, what, keep, backup, isWorking,
                        step: text => { say(text + '…'); },
                        confirmFile: async name => globalThis.confirm('Файл «' + name + '.jsonl» скачался? Без него чистка не начнётся.'),
                    });
                    if (!room.isConnected) notify('success', 'Чат очищен: ' + weightText(done.before) + ' → ' + weightText(done.after) + '.');
                } catch (error) {
                    const text = String(error?.message || error);
                    if (room.isConnected) say(text); else notify('error', text);
                } finally { onCleaned(); busy = false; room.inert = false; delete room.dataset.busy; }
                if (done && room.isConnected) { await draw(done); const told = room.querySelector('.spd-done'); if (told) { told.tabIndex = -1; told.focus({ preventScroll: true }); told.scrollIntoView?.({ block: 'nearest' }); } }
            });
            room.replaceChildren(head, top, list, rest, copyRow, actions);
            if (!head.childElementCount) head.remove();
        }
        if (busy) empty('Чат чистится', 'Это займёт несколько секунд. Когда всё закончится, придёт сообщение.');
        else void draw().catch(error => say(String(error?.message || error)));
        return window.closed;
    }
    return { open };
}
