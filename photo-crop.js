// «Обрезать фото»: a step between choosing a picture and using it. One frame or many; every frame becomes a picture of its own.
// A box is { x, y, w, h } in parts of the photo, from 0 to 1, so it does not depend on the size on the screen.
import { control, el, loadBitmap, plural } from './wardrobe-window.js';

const within = (value, from, to) => Math.min(to, Math.max(from, value));
const SVG = 'http://www.w3.org/2000/svg';

// Geometry -------------------------------------------------------------------------

export const boxBetween = (ax, ay, bx, by) => {
    const [l, r] = [ax, bx].map(v => within(v, 0, 1)).sort((a, b) => a - b), [t, b] = [ay, by].map(v => within(v, 0, 1)).sort((a, c) => a - c);
    return { x: l, y: t, w: r - l, h: b - t };
};
export const moveBox = (box, dx, dy) => ({ ...box, x: within(box.x + dx, 0, 1 - box.w), y: within(box.y + dy, 0, 1 - box.h) });
/** `side`: letters of the sides that move, such as "nw" or "e". The opposite side stays, and the box never turns inside out. */
export function resizeBox(box, side, dx, dy, least = { w: .02, h: .02 }) {
    let l = box.x, t = box.y, r = box.x + box.w, b = box.y + box.h;
    if (side.includes('w')) l = within(l + dx, 0, Math.max(0, r - least.w));
    if (side.includes('e')) r = within(r + dx, Math.min(1, l + least.w), 1);
    if (side.includes('n')) t = within(t + dy, 0, Math.max(0, b - least.h));
    if (side.includes('s')) b = within(b + dy, Math.min(1, t + least.h), 1);
    return { x: l, y: t, w: r - l, h: b - t };
}
/**
 * What is under the pointer: a side, a corner or the inside of the chosen box, then the nearest side of the others, then their inside, else ''.
 * All in pixels of the screen. The others are caught only a little from outside: there a new frame may begin.
 */
export function hitBox(boxes, chosen, px, py, width, height, reach) {
    const sides = (box, out) => {
        const l = box.x * width, t = box.y * height, r = l + box.w * width, b = t + box.h * height;
        // A small box keeps its middle for moving: outside the zone is whole, inside only a third.
        const ix = Math.min(reach, (r - l) / 3), iy = Math.min(reach, (b - t) / 3);
        if (px < l - out || px > r + out || py < t - out || py > b + out) return null;
        const side = (py < t + iy ? 'n' : py > b - iy ? 's' : '') + (px < l + ix ? 'w' : px > r - ix ? 'e' : '');
        return { side, far: Math.min(Math.abs(px - l), Math.abs(px - r), Math.abs(py - t), Math.abs(py - b)) };
    };
    const own = boxes[chosen] && sides(boxes[chosen], reach);
    if (own) return { at: chosen, side: own.side };
    let edge = null, inside = null;
    for (let at = boxes.length - 1; at >= 0; at--) {
        const hit = sides(boxes[at], reach / 3);
        if (hit?.side && (!edge || hit.far < edge.far)) edge = { at, ...hit };
        if (hit && !hit.side && !inside) inside = { at, side: '' };
    }
    return edge ? { at: edge.at, side: edge.side } : inside;
}

// The grid -------------------------------------------------------------------------

/** The colour of the paper: most of the edge of the photo has it. null for a photo with a real background. */
function paper(rgba, width, height) {
    const edge = [], bins = new Map();
    for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x);
    for (let y = 0; y < height; y++) edge.push(y * width, y * width + width - 1);
    for (const at of edge) { const key = [0, 1, 2].map(n => rgba[at * 4 + n] >> 4).join(), bin = bins.get(key) || [0, 0, 0, 0]; for (let n = 0; n < 3; n++) bin[n] += rgba[at * 4 + n]; bin[3]++; bins.set(key, bin); }
    const best = [...bins.values()].sort((a, b) => b[3] - a[3])[0], colour = best.slice(0, 3).map(v => v / best[3]);
    const same = edge.filter(at => away(rgba, at * 4, colour) < 36).length;
    return same > edge.length * .55 ? colour : null;
}
const away = (rgba, at, colour) => Math.abs(rgba[at] - colour[0]) + Math.abs(rgba[at + 1] - colour[1]) + Math.abs(rgba[at + 2] - colour[2]);
/** What is drawn at every point: on paper anything of another colour, so that a plain sleeve is not taken for a gap; elsewhere only the outlines. */
export function inkMap(rgba, width, height) {
    const ink = new Float32Array(width * height), diff = (a, b) => Math.abs(rgba[a] - rgba[b]) + Math.abs(rgba[a + 1] - rgba[b + 1]) + Math.abs(rgba[a + 2] - rgba[b + 2]), colour = paper(rgba, width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4, line = (x + 1 < width ? diff(at, at + 4) : 0) + (y + 1 < height ? diff(at, at + width * 4) : 0), other = colour ? away(rgba, at, colour) : 0;
        ink[y * width + x] = (line > 14 ? Math.min(line, 90) : 0) + (other > 30 ? Math.min(other, 90) : 0);
    }
    return { ink, width, height };
}
/** Separate things: { l, t, r, b, x, y } with the middle of their weight. */
function things({ ink, width, height }) {
    const seen = new Uint8Array(width * height), stack = [], out = [];
    for (let start = 0; start < ink.length; start++) {
        if (seen[start] || !ink[start]) continue;
        let l = width, t = height, r = 0, b = 0, sx = 0, sy = 0, count = 0; seen[start] = 1; stack.push(start);
        while (stack.length) {
            const at = stack.pop(), x = at % width, y = (at - x) / width; l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); sx += x; sy += y; count++;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy, next = ny * width + nx;
                if (nx >= 0 && ny >= 0 && nx < width && ny < height && !seen[next] && ink[next]) { seen[next] = 1; stack.push(next); }
            }
        }
        if (count > 3) out.push({ l, t, r, b, x: sx / count, y: sy / count });
    }
    return out;
}
function sums({ ink, width }, x0, x1, y0, y1, down) {
    const out = new Float64Array(down ? y1 - y0 : x1 - x0);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out[down ? y - y0 : x - x0] += ink[y * width + x];
    return out;
}
/** Lines between equal parts, each moved to the emptiest place nearby. The middle of an empty strip is better than its edge. */
export function cutLines(line, parts) {
    const size = line.length, cell = size / parts, reach = Math.floor(cell * .22), lines = [0], mean = line.reduce((a, b) => a + b, 0) / (size || 1);
    for (let n = 1; n < parts; n++) {
        const middle = Math.round(n * cell);
        let best = middle, least = Infinity;
        for (let at = Math.max(lines.at(-1) + 1, middle - reach); at <= Math.min(size - 1, middle + reach); at++) {
            let near = 0, count = 0;
            for (let k = Math.max(0, at - 3); k <= Math.min(size - 1, at + 3); k++) { near += line[k]; count++; }
            const cost = near / count + (mean * .15 + 1e-6) * Math.abs(at - middle) / (reach || 1); // on an empty photo only the distance counts
            if (cost < least) { least = cost; best = at; }
        }
        lines.push(best);
    }
    return [...lines, size];
}
/**
 * The photo cut into columns × rows. Every row finds its own columns, empty margins are taken off, an empty cell gives no box.
 * A thing goes whole to the cell where its middle is: a bag that hangs over the line is not cut in two.
 */
export function gridBoxes(map, columns, rows) {
    const { width, height } = map, cells = [], ys = cutLines(sums(map, 0, width, 0, height, true), rows), px = Math.ceil(width * .012), py = Math.ceil(height * .012);
    for (let row = 0; row < rows; row++) {
        const xs = cutLines(sums(map, 0, width, ys[row], ys[row + 1], false), columns);
        for (let column = 0; column < columns; column++) {
            const cell = { left: xs[column], right: xs[column + 1], top: ys[row], bottom: ys[row + 1], l: width, t: height, r: 0, b: 0 };
            cell.full = sums(map, cell.left, cell.right, cell.top, cell.bottom, false).reduce((all, v) => all + v, 0); cells.push(cell);
        }
    }
    const take = (cell, l, t, r, b) => { cell.l = Math.min(cell.l, l); cell.t = Math.min(cell.t, t); cell.r = Math.max(cell.r, r); cell.b = Math.max(cell.b, b); };
    for (const thing of things(map)) {
        const home = cells.find(cell => thing.x >= cell.left && thing.x < cell.right && thing.y >= cell.top && thing.y < cell.bottom);
        const over = home && Math.max(home.left - thing.l, thing.r - home.right, 0) < (home.right - home.left) * .3 && Math.max(home.top - thing.t, thing.b - home.bottom, 0) < (home.bottom - home.top) * .3;
        if (over) take(home, thing.l, thing.t, thing.r, thing.b);
        // Clothes that touch their neighbours, or a frame around the whole sheet: every cell takes its part.
        else for (const cell of cells) { const l = Math.max(cell.left, thing.l), t = Math.max(cell.top, thing.t), r = Math.min(cell.right, thing.r), b = Math.min(cell.bottom, thing.b); if (l < r && t < b) take(cell, l, t, r, b); }
    }
    const mean = cells.reduce((all, { full }) => all + full, 0) / cells.length;
    return cells.filter(({ full }) => !mean || full > mean * .04).map(cell => {
        const drawn = cell.r > cell.l && cell.b > cell.t, l = drawn ? Math.max(0, cell.l - px) : cell.left, t = drawn ? Math.max(0, cell.t - py) : cell.top, r = drawn ? Math.min(width, cell.r + px) : cell.right, b = drawn ? Math.min(height, cell.b + py) : cell.bottom;
        return { x: l / width, y: t / height, w: (r - l) / width, h: (b - t) / height };
    }).filter(box => box.w > 0 && box.h > 0); // a strip thinner than the grid
}

// Cutting --------------------------------------------------------------------------

const LARGEST = 2048; // every place that takes a photo makes it smaller than that anyway
async function cutOut(file, boxes) {
    const source = await loadBitmap(file), width = source.naturalWidth || source.width, height = source.naturalHeight || source.height, out = [];
    try {
        for (const [index, box] of boxes.entries()) {
            const x = Math.min(width - 1, Math.round(box.x * width)), y = Math.min(height - 1, Math.round(box.y * height));
            const w = Math.max(1, Math.min(width - x, Math.round(box.w * width))), h = Math.max(1, Math.min(height - y, Math.round(box.h * height))), scale = Math.min(1, LARGEST / Math.max(w, h));
            const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
            const paint = canvas.getContext('2d'); paint.fillStyle = '#fff'; paint.fillRect(0, 0, canvas.width, canvas.height); // transparent PNG
            paint.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
            const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', .94)); canvas.width = canvas.height = 0; // a phone keeps few big canvases
            if (!blob) throw new Error('Браузеру не хватило памяти на эту картинку. Попробуй картинку поменьше.');
            out.push(new File([blob], String(file.name || 'photo').replace(/\.[^.]*$/, '') + (boxes.length > 1 ? '-' + (index + 1) : '') + '.jpg', { type: 'image/jpeg' }));
        }
    } finally { source.close?.(); }
    return out;
}

// The window -----------------------------------------------------------------------

const GRIDS = [[2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3]];
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };
const SIDES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const pictures = count => plural(count, 'картинка', 'картинки', 'картинок');

/**
 * The two buttons of the window by their words. `on` answers for this photo only and goes to the next one, `take` ends with all of them.
 * boxes: how many frames every photo has; seen: which photos were on the screen; lost: this one could not be opened.
 */
export function footWords({ boxes, at, seen, multiple, lost = false }) {
    const framed = boxes.some(Boolean), all = pictures(boxes.reduce((sum, count) => sum + (count || 1), 0)), many = boxes.length > 1;
    if (!many) return { on: '', take: !framed ? 'Взять целиком' : multiple ? 'Готово: ' + all : 'Вырезать' };
    const last = at === boxes.length - 1;
    return {
        on: last ? '' : boxes[at] || lost ? 'Дальше' : 'Это фото целиком, дальше',
        take: !framed ? 'Все целиком: ' + boxes.length : last || seen.every(Boolean) ? 'Готово: ' + all : 'Остальные целиком',
    };
}

/**
 * cropPhotos(files, { multiple }): the pictures to use, or null when the window was closed. A photo without frames is given back untouched.
 * enabled(): the switch in the settings; when it is off, the files go on at once.
 */
export function createCropper({ shell, enabled = () => true }) {
    let raise = null; // brings the open window forward
    async function cropPhotos(list, { multiple = false } = {}) {
        const files = [...(list || [])], images = files.filter(file => file && (!file.type || file.type.startsWith('image/')));
        if (!images.length || !enabled()) return files; // whoever has asked says what is wrong with the file
        if (raise) { raise(); return null; }
        try { return await ask(multiple ? images : images.slice(0, 1), multiple); } finally { raise = null; }
    }
    /** The window is on the screen: what is pasted now is not for the windows under it. A folded one does not count. */
    cropPhotos.isOpen = () => Boolean(raise?.shown());
    return cropPhotos;

    function ask(files, multiple) {
        const photos = files.map(file => ({ file, boxes: [], lost: false, seen: false }));
        const { dialog, close, closed, leave, setGuard, setCollapsed } = shell('Обрезать фото', 'spi-wardrobe spi-wardrobe-options spi-crop', { back: true });
        dialog.parentElement?.classList.add('spi-over-library'); // the photo of a card is chosen in the library, and it lies above all the other windows
        const body = el('div', 'spw-options spq-body', '', dialog), status = el('p', 'spw-status', '', dialog); status.setAttribute('role', 'status');
        const say = (text, error) => { status.textContent = text; status.classList.toggle('is-error', Boolean(error)); };
        let answer = null, at = 0, chosen = -1, busy = false, url = '', map = null, ready = false; // ready: the picture on the screen is this photo, not the one before
        const now = () => photos[at];
        raise = () => { setCollapsed(false); say('Сначала закончи с этой картинкой, потом выбери следующую.', true); };
        raise.shown = () => !dialog.parentElement?.classList.contains('spi-collapsed');
        setGuard(() => answer !== null || busy || !photos.some(photo => photo.boxes.length) || confirm('Рамки уже стоят, а картинки ещё не взяты.\n\nЗакрыть окно?'));

        const left = el('div', 'spq-left', '', body), right = el('div', 'spq-right', '', body);
        const pager = el('div', 'spq-pager', '', left); pager.hidden = photos.length < 2;
        const back = control(pager, 'Предыдущее фото', () => show(at - 1), { className: 'is-quiet', key: 'crop-prev' }), where = el('strong', '', '', pager), next = control(pager, 'Следующее фото', () => show(at + 1), { className: 'is-quiet', key: 'crop-next' });
        for (const [node, sign] of [[back, '‹'], [next, '›']]) { node.setAttribute('aria-label', node.textContent); node.title = node.textContent; node.replaceChildren(el('span', '', sign)); }
        where.setAttribute('aria-live', 'polite');
        const stage = el('div', 'spq-stage', '', left), photo = el('div', 'spq-photo', '', stage), image = el('img', '', '', photo); image.alt = 'Фото, которое обрезается'; image.draggable = false;
        // Everything outside the frames is darker. A mask, so that two crossed frames stay light together.
        const shade = document.createElementNS(SVG, 'svg'), draw = (tag, values, parent) => { const node = document.createElementNS(SVG, tag); for (const [key, value] of Object.entries(values)) node.setAttribute(key, value); parent.append(node); return node; };
        for (const [key, value] of Object.entries({ viewBox: '0 0 1 1', preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'spq-shade' })) shade.setAttribute(key, value);
        const maskId = 'spq-' + Math.random().toString(36).slice(2, 9), mask = draw('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1, height: 1 }, shade);
        draw('rect', { width: 1, height: 1, mask: 'url(#' + maskId + ')' }, shade); photo.append(shade);
        const frames = el('div', 'spq-frames', '', photo), lost = el('p', 'spq-lost', 'Эту картинку не получилось открыть, обрезать её нельзя.', stage); lost.hidden = true;

        el('p', 'spq-lead', multiple ? 'Проведи по фото, чтобы обвести нужное. Каждая рамка станет отдельной картинкой.' : 'Проведи по фото, чтобы обвести нужное.', right);
        el('p', 'spw-hint', 'Рамку можно двигать и тянуть за края. Без рамки фото возьмётся целиком.', right);
        const grids = el('div', 'spq-grids', '', right); grids.hidden = !multiple;
        if (multiple) {
            el('strong', '', 'На фото сразу несколько? Раздели сеткой', grids);
            const row = el('div', 'spq-chips', '', grids); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Сетка');
            for (const [columns, rows] of GRIDS) {
                const chip = el('button', 'spq-chip', '', row); chip.type = 'button'; chip.dataset.key = 'crop-grid-' + columns + 'x' + rows; chip.setAttribute('aria-label', columns + ' в ряд, рядов: ' + rows);
                const cells = el('i', '', '', chip); cells.style.setProperty('--columns', columns); for (let n = 0; n < columns * rows; n++) el('b', '', '', cells);
                el('span', '', columns + ' × ' + rows, chip);
                chip.addEventListener('click', () => divide(columns, rows));
            }
        }
        const result = el('div', 'spq-result', '', right), resultHead = el('div', 'spq-result-head', '', result), total = el('strong', '', '', resultHead), wipe = control(resultHead, multiple ? 'Убрать рамки' : 'Убрать рамку', () => { now().boxes = []; chosen = -1; paint(); say(''); put.focus({ preventScroll: true }); }, { className: 'is-quiet', key: 'crop-clear' }),
            // Without a mouse or a finger a frame cannot be drawn, but it can be put and then moved with the arrows.
            put = control(resultHead, 'Поставить рамку', () => { if (busy || !ready) return; now().boxes = [{ x: .2, y: .2, w: .6, h: .6 }]; chosen = 0; paint(); choose(0, true); }, { className: 'is-quiet', key: 'crop-put' }), shelf = el('div', 'spq-shelf', '', result);

        const foot = el('div', 'spw-actions spw-foot', '', dialog);
        control(foot, 'Отмена', () => leave(), { className: 'is-quiet', key: 'crop-cancel' });
        foot.classList.toggle('is-many', photos.length > 1);
        let turned = 0; // On the last photo «Готово» stands where «Дальше» was: the second tap of a quick double one must not end everything.
        const main = control(foot, '', () => { if (performance.now() - turned > 450) void finish(); }, { className: 'is-main', key: 'crop-done' }), mainText = main.querySelector('span');
        const on = control(foot, '', () => { if (busy || performance.now() - turned < 250) return; turned = performance.now(); show(at + 1); pager.scrollIntoView({ block: 'nearest' }); if (on.hidden) main.focus({ preventScroll: true }); }, { className: 'is-main', key: 'crop-on' }), onText = on.querySelector('span');

        /** The sizes of a frame and of its small picture, without drawing them anew: a finger holds the node. */
        function place(index) {
            const box = now().boxes[index], frame = frames.children[index], hole = mask.children[index + 1];
            for (const [key, value] of Object.entries({ left: box.x, top: box.y, width: box.w, height: box.h })) frame.style[key] = value * 100 + '%';
            for (const [key, value] of Object.entries({ x: box.x, y: box.y, width: box.w, height: box.h })) hole?.setAttribute(key, value);
            preview(shelf.children[index]?.querySelector('i'), box);
        }
        function preview(small, box) {
            if (!small) return;
            const W = image.naturalWidth || 1, H = image.naturalHeight || 1, scale = Math.min(84 / (box.h * H || 1), 104 / (box.w * W || 1));
            Object.assign(small.style, { width: Math.max(4, box.w * W * scale) + 'px', height: Math.max(4, box.h * H * scale) + 'px', backgroundSize: W * scale + 'px ' + H * scale + 'px', backgroundPosition: -box.x * W * scale + 'px ' + -box.y * H * scale + 'px' });
        }
        function choose(index, focus = false) {
            chosen = index;
            [...frames.children].forEach((node, n) => { node.classList.toggle('is-chosen', n === index); node.setAttribute('aria-pressed', String(n === index)); });
            [...shelf.children].forEach((node, n) => node.classList.toggle('is-chosen', n === index));
            if (focus) frames.children[index]?.focus({ preventScroll: true });
        }
        function paint(fresh = false) {
            const { boxes } = now();
            frames.replaceChildren(); shelf.replaceChildren(); mask.replaceChildren(); draw('rect', { width: 1, height: 1, fill: '#fff' }, mask);
            shade.toggleAttribute('hidden', !boxes.length); photo.classList.toggle('is-fresh', fresh);
            for (const [index] of boxes.entries()) {
                const frame = el('button', 'spq-frame', '', frames); frame.type = 'button'; frame.style.setProperty('--n', index); frame.dataset.key = 'crop-frame-' + index;
                frame.setAttribute('aria-label', 'Рамка ' + (index + 1) + ' из ' + boxes.length + '. Стрелки двигают, с Shift меняют размер, Delete убирает'); if (multiple) el('span', '', String(index + 1), frame);
                for (const side of SIDES) el('i', 'is-' + side, '', frame);
                frame.addEventListener('focus', () => { if (chosen !== index) choose(index); });
                frame.addEventListener('keydown', event => byKeys(event, index));
                draw('rect', { fill: '#000' }, mask);
                const card = el('div', 'spq-card', '', shelf), face = el('button', 'spq-face', '', card); face.type = 'button'; face.setAttribute('aria-label', 'Показать рамку ' + (index + 1)); const small = el('i', '', '', face); small.style.backgroundImage = 'url("' + url + '")';
                face.addEventListener('click', () => { choose(index, true); stage.scrollIntoView({ block: 'nearest' }); });
                control(card, 'Убрать рамку ' + (index + 1), () => { drop(index); (shelf.children[Math.min(index, shelf.children.length - 1)]?.querySelector('.spq-face') || main).focus({ preventScroll: true }); }, { glyph: 'cross', iconOnly: true, className: 'spq-off', key: 'crop-off-' + index });
                place(index);
            }
            // Without frames the whole photo stands here: the window keeps its height and does not jump under a finger that draws the first one.
            if (!boxes.length) { const small = el('i', '', '', el('div', 'spq-face', '', el('div', 'spq-card', '', shelf))); small.style.backgroundImage = 'url("' + url + '")'; preview(small, WHOLE); }
            choose(Math.min(chosen, boxes.length - 1)); count();
        }
        function count() {
            const { boxes } = now(), words = footWords({ boxes: photos.map(item => item.boxes.length), at, seen: photos.map(item => item.seen), multiple, lost: now().lost });
            total.textContent = boxes.length ? multiple ? 'Из этого фото: ' + pictures(boxes.length) : 'Получится так' : 'Фото целиком'; wipe.hidden = !boxes.length; put.hidden = Boolean(boxes.length) || now().lost;
            mainText.textContent = words.take; onText.textContent = words.on; on.hidden = !words.on; main.classList.toggle('is-main', !words.on);
            where.textContent = 'Фото ' + (at + 1) + ' из ' + photos.length; back.disabled = !at; next.disabled = at === photos.length - 1;
        }
        const drop = index => { now().boxes.splice(index, 1); if (chosen >= index) chosen--; paint(); };

        let hold = null; // what the finger is doing
        function show(index) {
            if (busy || !photos[index]) return;
            at = index; now().seen = true; chosen = -1; map = null; ready = false; hold = null; say('');
            if (url) URL.revokeObjectURL(url);
            url = URL.createObjectURL(now().file); lost.hidden = !now().lost; photo.hidden = now().lost; image.src = url; paint();
        }
        image.addEventListener('load', () => { if (image.src !== url) return; ready = true; if (now().boxes.length) for (const index of now().boxes.keys()) place(index); else preview(shelf.querySelector('i'), WHOLE); }); // the small pictures need the real size
        image.addEventListener('error', () => { if (!image.src || image.src !== url) return; now().lost = true; ready = false; now().boxes = []; lost.hidden = false; photo.hidden = true; paint(); shelf.replaceChildren(); });

        function divide(columns, rows) {
            if (busy || !ready) return;
            if (!map) {
                const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight)), canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                const context = canvas.getContext('2d', { willReadFrequently: true }); context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
                map = inkMap(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
            }
            now().boxes = gridBoxes(map, columns, rows); chosen = -1; paint(true); say('Готово. Если рамка легла неровно, поправь её за край.');
        }

        // One finger or one mouse button at a time: it draws, moves or stretches.
        const spot = event => { const rect = photo.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width || 1, height: rect.height || 1 }; };
        const reachOf = event => event.pointerType === 'mouse' ? 9 : 20;
        stage.addEventListener('pointerdown', event => {
            if (hold || busy || !ready || event.button > 0) return;
            const p = spot(event), hit = hitBox(now().boxes, chosen, p.x, p.y, p.width, p.height, reachOf(event));
            event.preventDefault(); stage.setPointerCapture?.(event.pointerId); photo.classList.remove('is-fresh');
            hold = { id: event.pointerId, from: p, ...(hit ? { ...hit, box: { ...now().boxes[hit.at] } } : { fresh: true }) };
            if (hit) choose(hit.at, true); else { choose(-1); document.activeElement?.blur?.(); }
        });
        stage.addEventListener('pointermove', event => {
            if (!hold) { if (event.pointerType === 'mouse') { const p = spot(event), hit = hitBox(now().boxes, chosen, p.x, p.y, p.width, p.height, 9); stage.dataset.over = hit ? hit.side || 'in' : ''; } return; }
            if (event.pointerId !== hold.id) return;
            const p = spot(event), dx = (p.x - hold.from.x) / p.width, dy = (p.y - hold.from.y) / p.height;
            if (hold.fresh) {
                // A tap or a shaking finger is not a frame.
                if (Math.abs(p.x - hold.from.x) < 10 || Math.abs(p.y - hold.from.y) < 10) return;
                hold.fresh = false; hold.drawn = true; if (!multiple) now().boxes = [];
                hold.at = now().boxes.push(boxBetween(hold.from.x / p.width, hold.from.y / p.height, p.x / p.width, p.y / p.height)) - 1; chosen = hold.at; paint();
            }
            const { boxes } = now(), least = { w: 14 / p.width, h: 14 / p.height };
            boxes[hold.at] = hold.drawn ? boxBetween(hold.from.x / p.width, hold.from.y / p.height, p.x / p.width, p.y / p.height) : hold.side ? resizeBox(hold.box, hold.side, dx, dy, least) : moveBox(hold.box, dx, dy);
            place(hold.at);
        });
        const release = event => {
            if (!hold || event.pointerId !== hold.id) return;
            const { drawn, at: index } = hold, p = spot(event), box = now().boxes[index]; hold = null;
            // Drawn and brought back to nothing: no frame was wanted.
            if (drawn && box && (box.w * p.width < 12 || box.h * p.height < 12)) drop(index); else if (drawn) choose(index, true);
        };
        stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
        function byKeys(event, index) {
            const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
            if (!step && event.key !== 'Delete' && event.key !== 'Backspace') return;
            event.preventDefault(); event.stopPropagation(); // the arrows of the Tavern swipe messages
            if (busy || hold) return;
            if (!step) { drop(index); (frames.children[Math.min(index, frames.children.length - 1)] || main).focus({ preventScroll: true }); return; }
            const { boxes } = now(); boxes[index] = event.shiftKey ? resizeBox(boxes[index], 'se', step[0] * .01, step[1] * .01) : moveBox(boxes[index], step[0] * .01, step[1] * .01); place(index);
        }

        async function finish() {
            if (busy) return;
            busy = true; main.disabled = on.disabled = true; const out = [];
            try {
                for (const [index, item] of photos.entries()) {
                    if (!item.boxes.length) { out.push(item.file); continue; }
                    say(photos.length > 1 ? 'Вырезаю: фото ' + (index + 1) + ' из ' + photos.length + '…' : 'Вырезаю…');
                    try { out.push(...await cutOut(item.file, item.boxes)); }
                    catch (error) { throw new Error((photos.length > 1 ? 'Фото ' + (index + 1) + ': ' : '') + String(error?.message || error)); }
                }
                if (gone) return;
                answer = out; close();
            } catch (error) { say(String(error?.message || error), true); } finally { busy = false; main.disabled = on.disabled = false; }
        }
        // A picture dropped or pasted here must not go to the chat behind.
        for (const type of ['dragover', 'drop']) dialog.addEventListener(type, event => { if (event.dataTransfer?.types?.includes('Files')) { event.preventDefault(); event.stopPropagation(); } });
        let gone = false;
        show(0);
        return closed.then(() => { gone = true; if (url) URL.revokeObjectURL(url); return answer; });
    }
}
