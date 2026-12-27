// All pictures of the open chat in one window: look, find the post, delete.
// Nothing is requested here: the list comes from the chat itself.
import { followShape, glyph } from './studio-view.js';
import { savePicture } from './picture-save.js';

const make = (tag, className = '', text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
};

/** 1 картинка, 2 картинки, 5 картинок */
export function plural(count, one, few, many) {
    const tens = count % 100, last = count % 10;
    if (tens > 10 && tens < 20) return many;
    return last === 1 ? one : last > 1 && last < 5 ? few : many;
}
export const pictureCount = count => count + ' ' + plural(count, 'картинка', 'картинки', 'картинок');

export function deleteQuestion(count) {
    const one = count === 1;
    return (one ? 'Удалить картинку?' : 'Удалить ' + pictureCount(count) + '?')
        + ' ' + (one ? 'Она исчезнет' : 'Они исчезнут') + ' из всех постов и свайпов этого чата, и '
        + (one ? 'её файл сотрётся' : 'их файлы сотрутся') + ' с сервера Таверны. Вернуть будет нельзя.'
        + ' Если у чата есть копия или ветка, там останется пустое место.';
}

export function deleteReport({ removed, erased, kept, failed, outside }) {
    const parts = ['Удалено: ' + pictureCount(removed) + '.'];
    if (erased === removed) parts.push(removed === 1 ? 'Файл тоже стёрт.' : 'Файлы тоже стёрты.');
    if (kept) parts.push('Файл оставлен, потому что на него ссылается текст поста: ' + kept + '.');
    if (outside) parts.push('Хранятся не в папке SP Imagen, стёрта только запись: ' + outside + '.');
    if (failed) parts.push('Сервер не подтвердил удаление файла: ' + failed + '.');
    return parts.join(' ');
}

/**
 * slots: () => the gallery manager of the posts (null until the chat is ready)
 * jump: async index => shows the post
 */
export function createPictureGallery({ shell, slots, jump, notify, onChange = () => {} }) {
    const list = () => slots()?.listPictures?.() || [];

    async function remove(sources) {
        if (!sources.length || !window.confirm(deleteQuestion(sources.length))) return false;
        try {
            const result = await slots().deletePictures(sources);
            const report = deleteReport(result);
            notify(result.failed ? 'warning' : 'success', report);
            return result.removed > 0 && report;
        } catch (error) {
            notify('error', String(error?.message || error));
            return false;
        } finally { onChange(); }
    }

    /** One big picture with the arrows to all the others. */
    function view(anchor, src, { leave = () => {}, changed = () => {} } = {}) {
        const manager = slots();
        if (!manager) return;
        const items = list().filter(item => item.local);
        const start = items.findIndex(item => item.src === src);
        if (start < 0) return;
        manager.viewImage(anchor, src, items[start].label, {
            items, start,
            actions: [
                { title: 'Скачать', run: async item => { await savePicture(item.src, 'sp-imagen'); } },
                { title: 'К посту', run: async (item, close) => { close(); leave(); await jump(item); } },
                { title: 'Удалить', danger: true, run: async (item, close, drop) => { if (await remove([item.src])) { drop(); changed(); } } },
            ],
        });
    }

    function open({ back = false } = {}) {
        const window = shell('SP Imagen · Картинки', 'spi-pictures', { back });
        const picked = new Set();
        const top = make('div', 'spp-top'), total = make('p', 'spp-total');
        total.setAttribute('role', 'status');
        const all = make('button', 'menu_button spp-all');
        all.type = 'button';
        top.append(total, all);
        const grid = make('div', 'spp-grid');
        const bar = make('div', 'spp-bar'), chosen = make('strong'), clear = make('button', 'menu_button', 'Снять выбор'), erase = make('button', 'menu_button spi-primary');
        for (const node of [clear, erase]) node.type = 'button';
        bar.append(chosen, clear, erase);
        window.dialog.append(top, grid, bar);
        let items = [];

        function sync() {
            for (const tile of grid.querySelectorAll('.spp-tile')) {
                const on = picked.has(tile.dataset.src), check = tile.querySelector('.spp-check');
                tile.dataset.picked = String(on);
                check.setAttribute('aria-pressed', String(on));
            }
            const every = items.length > 0 && picked.size === items.length;
            all.textContent = every ? 'Снять выбор' : 'Выбрать все';
            all.hidden = !items.length;
            bar.hidden = !picked.size;
            clear.hidden = every;
            chosen.textContent = 'Выбрано: ' + picked.size;
            erase.textContent = 'Удалить ' + picked.size;
        }
        function tile(item) {
            const node = make('figure', 'spp-tile');
            node.dataset.src = item.src;
            const open = make('button', 'spp-open');
            open.type = 'button';
            open.setAttribute('aria-label', 'Открыть картинку: ' + item.label);
            const empty = text => { open.disabled = true; open.replaceChildren(glyph('frame', 26), make('small', '', text)); };
            followShape(node, null, item.aspect);
            if (item.local) {
                const image = make('img');
                followShape(node, image, item.aspect);
                image.loading = 'lazy';
                image.decoding = 'async';
                image.alt = '';
                image.src = item.src;
                image.addEventListener('error', () => empty('Файла уже нет'), { once: true });
                open.append(image);
            } else empty('Ссылка на чужой сайт');
            open.addEventListener('click', () => view(open, item.src, { leave: () => window.close(), changed: () => draw() }));
            const check = make('button', 'spp-check');
            check.type = 'button';
            check.setAttribute('aria-label', 'Выбрать: ' + item.label);
            check.append(make('span'));
            check.addEventListener('click', () => { if (!picked.delete(item.src)) picked.add(item.src); sync(); });
            const caption = make('figcaption', '', item.place);
            caption.append(make('small', '', item.format));
            node.append(open, check, caption);
            return node;
        }
        function draw(report = '') {
            items = list();
            for (const src of [...picked]) if (!items.some(item => item.src === src)) picked.delete(src);
            total.textContent = [report, items.length ? (report ? 'Осталось: ' + pictureCount(items.length) + '.' : pictureCount(items.length) + ' в этом чате') : ''].filter(Boolean).join(' ');
            if (items.length) grid.replaceChildren(...items.map(tile));
            else {
                const note = make('div', 'spp-empty');
                note.append(glyph('frame', 40), make('strong', '', 'В этом чате пока нет картинок'), make('span', '', 'Нажми ✧ под любым постом и выбери формат'));
                grid.replaceChildren(note);
            }
            grid.dataset.empty = String(!items.length);
            sync();
        }
        /** The keyboard goes on from a picture that is seen now: the list never jumps to its beginning. */
        const stay = () => {
            const edge = window.dialog.querySelector('.spi-dialog-head')?.getBoundingClientRect().bottom || 0;
            const ready = [...grid.querySelectorAll('.spp-open:not(:disabled)')];
            (ready.find(node => node.getBoundingClientRect().bottom > edge) || ready.at(-1) || window.dialog.querySelector('.spi-close'))?.focus({ preventScroll: true });
        };
        all.addEventListener('click', () => {
            if (picked.size === items.length) picked.clear();
            else for (const item of items) picked.add(item.src);
            sync();
        });
        clear.addEventListener('click', () => { picked.clear(); sync(); stay(); });
        erase.addEventListener('click', async () => {
            erase.disabled = clear.disabled = true;
            const done = await remove([...picked]);
            erase.disabled = clear.disabled = false;
            if (!window.dialog.isConnected) return;
            draw(done || '');
            if (done) stay();
        });
        draw();
        return window.closed;
    }
    return { open, view, count: () => list().length };
}
