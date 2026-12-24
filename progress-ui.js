/** A picture ordered in one chat may still be drawn while another chat orders its own: the older card stands above the newer one. */
function stackCards() {
    let lift = 0;
    for (const card of [...document.querySelectorAll('.spi-generation-progress')].reverse()) {
        // A wide screen holds the card by its bottom, a narrow one by its top.
        card.style.marginBottom = lift ? lift + 'px' : ''; card.style.marginTop = lift ? -lift + 'px' : '';
        lift += card.offsetHeight + 8;
    }
}
/** SP Imagen generation progress: real stages, no invented percentages or fake pause. */
export function createSpImagenProgress() {
    const controller = new AbortController();
    if (typeof document === 'undefined' || !document.body) {
        return { signal: controller.signal, set() {}, submitted() {}, step() {}, follow() {}, complete() {}, fail() {}, close() {} }; // no page, nothing to press
    }
    // A completed/error card from a previous run must not impersonate this run.
    document.querySelectorAll('.spi-generation-progress[data-finished="true"]').forEach(node => node.remove());
    const root = document.createElement('section');
    root.className = 'spi-generation-progress';
    root.setAttribute('aria-label', 'Ход генерации SP Imagen');
    const heading = document.createElement('strong');
    const detail = document.createElement('p');
    const elapsed = document.createElement('small');
    // One real elapsed clock powers both the desktop card and a small mobile pill.
    const compact = document.createElement('button');
    compact.type = 'button';
    compact.className = 'spi-generation-progress-toggle';
    const compactClock = document.createElement('span');
    compactClock.className = 'spi-generation-progress-clock';
    compactClock.textContent = '◷';
    compactClock.setAttribute('aria-hidden', 'true');
    const compactTime = document.createElement('span');
    compactTime.className = 'spi-generation-progress-compact-time';
    const compactStage = document.createElement('span');
    compactStage.className = 'spi-generation-progress-compact-stage';
    const compactArrow = document.createElement('span');
    compactArrow.className = 'spi-generation-progress-arrow';
    compactArrow.textContent = '⌄';
    compactArrow.setAttribute('aria-hidden', 'true');
    compact.append(compactClock, compactTime, compactStage, compactArrow);
    const body = document.createElement('div');
    body.className = 'spi-generation-progress-body';
    const actions = document.createElement('div');
    actions.className = 'spi-generation-progress-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Остановить';
    cancel.title = 'Останавливает работу на любом шаге. Если запрос на картинку уже ушёл, сервис может всё равно списать оплату.';
    cancel.disabled = false;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Закрыть';
    close.hidden = true;
    close.onclick = () => destroy();
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'spi-generation-again';
    again.hidden = true;
    actions.append(cancel, close, again);
    body.append(heading, detail, elapsed, actions);
    root.append(compact, body);
    root.dataset.mobileExpanded = 'false';
    compact.setAttribute('aria-expanded', 'false');
    compact.onclick = () => {
        const expanded = root.dataset.mobileExpanded !== 'true';
        root.dataset.mobileExpanded = String(expanded);
        compact.setAttribute('aria-expanded', String(expanded));
        updateTime();
    };
    const start = Date.now();
    let ended = false;
    let dispatched = false;
    let timer = null;
    // The same work shown at the post: the step it is on, and whether it can be stopped there. null: it is over.
    let follower = null, place = 'prompt', stopHere = true;
    const tell = () => follower?.(place, stopHere && !controller.signal.aborted ? () => cancel.onclick() : null);
    const leave = () => { const gone = follower; follower = null; gone?.(null); };
    const updateTime = () => {
        if (ended) return;
        const seconds = Math.floor((Date.now() - start) / 1000);
        const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
        elapsed.textContent = `Прошло ${time}`;
        compactTime.textContent = time;
        compact.setAttribute('aria-label', `${compactStage.textContent}. Прошло ${time}. ${root.dataset.mobileExpanded === 'true' ? 'Скрыть подробности' : 'Показать подробности'}.`);
    };
    function destroy() {
        ended = true; leave();
        if (timer !== null) clearInterval(timer);
        sizes?.disconnect(); root.remove(); stackCards();
    }
    const set = (stage, description = '', { stoppable = true, step = place } = {}) => {
        if (ended || root.dataset.finished === 'true') return;
        heading.textContent = stage;
        compactStage.textContent = stage;
        detail.textContent = description;
        cancel.hidden = !stoppable;
        place = step; stopHere = stoppable; tell();
        updateTime();
    };
    cancel.onclick = () => {
        if (ended || controller.signal.aborted) return;
        controller.abort(new Error('Генерация остановлена пользователем.'));
        cancel.disabled = true;
        set('Остановка…', 'Ожидаю завершения текущего локального шага.', { stoppable: false });
    };
    const finish = (stage, description, failed) => {
        if (ended || root.dataset.finished === 'true') return;
        heading.textContent = stage;
        compactStage.textContent = stage;
        detail.textContent = description;
        // A failure stays readable without requiring an extra mobile tap.
        if (failed) {
            root.dataset.mobileExpanded = 'true';
            compact.setAttribute('aria-expanded', 'true');
        }
        updateTime(); leave();
        root.dataset.finished = 'true';
        root.classList.toggle('spi-generation-failed', failed);
        cancel.hidden = true;
        close.hidden = false;
        if (timer !== null) { clearInterval(timer); timer = null; }
        if (!failed) setTimeout(destroy, 4500);
    };
    const submitted = () => {
        dispatched = true;
        set('Генерация изображения', 'Жду картинку от сервиса. Остановить можно, но этот запрос уже отправлен: сервис может списать за него оплату.', { step: 'draw' });
    };
    // Mount outside theme-transformed body containers, as other SP Imagen dialogs do.
    (document.documentElement || document.body).appendChild(root);
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(stackCards) : null;
    sizes?.observe(root); // the text of a card changes its height
    timer = setInterval(updateTime, 1000);
    set('Подготовка иллюстрации', 'Собираю данные из выбранных постов.');
    return {
        signal: controller.signal,
        set,
        submitted,
        /** For generateImage: the service has answered, the picture is being taken out of the answer. */
        step: id => { if (id === 'process') set('Обработка картинки', 'Сервис ответил, забираю картинку.', { step: 'process' }); },
        /** listener(step, stop): called at once and at every change, and with null at the end. */
        follow: listener => { if (ended || root.dataset.finished === 'true') return; leave(); follower = listener; tell(); },
        complete: (stage = 'Изображение готово', description = 'Картинка передана в галерею.') => finish(stage, description, false),
        /** `reopen`: { label, title, run }, the prompt or the scene this work can go on from. */
        fail: (error, reopen = null) => {
            if (ended || root.dataset.finished === 'true') return;
            const stopped = controller.signal.aborted;
            if (reopen) {
                again.hidden = false; again.textContent = reopen.label; again.title = reopen.title || '';
                again.onclick = () => { destroy(); void reopen.run(); };
            }
            finish(stopped ? 'Генерация остановлена' : 'Не удалось завершить генерацию', stopped
                ? [dispatched ? 'Запрос на картинку уже ушёл, сервис может списать за него оплату.' : '', reopen?.note || ''].filter(Boolean).join(' ') || 'Картинка не заказывалась.'
                : String(error?.message || error).slice(0, 500), true);
        },
        close: destroy,
    };
}
