// «Кадр» in the preparation window: how much of the people the picture shows.
// Every choice is the same small figure behind another crop, so the picture explains itself.
import { FRAMES, frameName } from './frame-clothing.js';

const CHOICES = Object.freeze([
    ['', 'Режиссёр решит', '0 0 90 120', 'Режиссёр выберет кадр по сцене.'],
    ['portrait', 'Портрет', '29 3 32 42.7', 'Лицо и плечи.'],
    ['upper body', 'По пояс', '21 2 48 64', 'От пояса и выше.'],
    ['cowboy shot', 'По бедро', '11.6 1 66.8 89', 'До середины бедра.'],
    ['full body', 'В рост', '0 0 90 120', 'Вся фигура, с головы до обуви.'],
]);
const NAMES = Object.freeze({ ...Object.fromEntries(CHOICES.filter(([id]) => id).map(([id, name]) => [id, name.toLowerCase()])), detail: 'деталь' });
/** The framing of a person in words. A page has one for every panel: {"1":"upper body","2":"detail"}. */
export function frameWords(frame) {
    const all = frame && typeof frame === 'object' ? Object.values(frame).map(one => one?.frame ?? one) : [frame];
    return [...new Set(all.map(one => NAMES[frameName(one)]).filter(Boolean))].join(', ');
}
const SHAPES = Object.freeze([
    ['hair', 'M45 6c-7 0-11 5-11 12 0 8-2 12-4 16h30c-2-4-4-8-4-16 0-7-4-12-11-12z'],
    ['skin', 'M42 26h6v7h-6zM45 10.5c4.500 0 7.500 3.500 7.500 8.500S49 28 45 28s-7.500-4-7.500-9 3-8.500 7.500-8.500z'],
    ['hair', 'M37 18c0-6 3-9 8-9s8 3 8 9c-3-.5-6-2-8-4.500-2 2.500-5 4-8 4.500z'],
    ['face', 'M40.800 19.500q1.300 1 2.600 0M46.600 19.500q1.300 1 2.600 0M43.200 23.700q1.800 1.300 3.600 0'],
    ['skin', 'M38 82h5.500v22H38zM46.500 82H52v22h-5.500zM26.500 60h4v5h-4zM59.500 60h4v5h-4z'],
    ['wear', 'M40 32h10l8 3c2 1 3 2 3.500 4L64 60h-5.500L55 45v11l6 32c-10 3-22 3-32 0l6-32V45l-3.500 15H26l2.500-21c.5-2 1.500-3 3.500-4z'],
    ['belt', 'M35 55.500h20V59H35z'],
    ['boots', 'M37 97h7.500v16H33.500c0-3 1-4 3.500-5zM45.500 97H53v11c2.500 1 3.500 2 3.500 5h-11z'],
]);
const SVG = 'http://www.w3.org/2000/svg';
let serial = 0;

/** The small figure behind a crop. The wardrobe shows the same one in «Ракурс». */
export function frameFigure(document, box, director) { return figure(document, box, director); }
function figure(document, box, director) {
    const svg = document.createElementNS(SVG, 'svg');
    for (const [name, value] of [['viewBox', box], ['preserveAspectRatio', 'xMidYMax meet'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(name, value);
    for (const [part, d] of SHAPES) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', d); path.setAttribute('class', 'spf-' + part); svg.append(path);
    }
    // The director holds the viewfinder: two crops that move towards each other.
    if (director) for (const [name, x, y, width, height] of [['near', 24, 3, 42, 47], ['far', 13, 1.5, 64, 89]]) {
        const crop = document.createElementNS(SVG, 'rect');
        for (const [key, value] of Object.entries({ x, y, width, height, rx: 4, class: 'spf-crop spf-' + name })) crop.setAttribute(key, value);
        svg.append(crop);
    }
    return svg;
}

/** `value`: a name from FRAMES or '' for the director. `fits`: clothes outside the crop leave the prompt. */
export function createFramePicker(document, { value = '', fits = false } = {}) {
    const root = document.createElement('fieldset'), legend = document.createElement('legend'), row = document.createElement('div'), hint = document.createElement('p');
    const group = 'spi-frame-' + ++serial;
    let current = Object.hasOwn(FRAMES, value) ? value : '';
    root.className = 'spi-frames'; legend.textContent = 'Кадр'; row.className = 'spi-frames-row';
    hint.className = 'spi-frames-hint'; hint.setAttribute('role', 'status');
    const explain = () => {
        const [name, , , text] = CHOICES.find(([id]) => id === current);
        hint.textContent = text + (name && name !== 'full body' && fits ? ' Обувь в промпт не попадёт, если она не нужна для позы.' : '');
    };
    for (const [id, title, box] of CHOICES) {
        const label = document.createElement('label'), input = document.createElement('input'), view = document.createElement('span'), name = document.createElement('span');
        label.className = 'spi-frame'; input.type = 'radio'; input.name = group; input.value = id; input.checked = id === current;
        view.className = 'spi-frame-view'; view.append(figure(document, box, !id)); name.className = 'spi-frame-name'; name.textContent = title;
        input.onchange = () => { if (input.checked) { current = id; explain(); } };
        label.append(input, view, name); row.append(label);
    }
    root.append(legend, row, hint); explain();
    return { root, get value() { return current; } };
}
