// What is shown while a model works outside the chat. Every job has a scene of its own, so that one sees at a glance what is going on:
// hangers for a fitting, covers for a collection, a magnifier over a photo, a tag for a translation, a pencil for a scene that is written
// anew, a lipstick for a make-up. The rest of them (hair, nails, a dummy, what the model with eyes looks at) are drawn in waiting-scenes.js.
// The frame, the plate and the time are the same as at a picture in the chat (drawing-steps.js); the looks are in style.css, .spi-wait.
//
// The flowing frame is adapted to the colours of the theme:
// From Uiverse.io by pravusagar - https://uiverse.io/pravusagar/tidy-zebra-16
// MIT License, Copyright (c) pravusagar (Prabhusagar Mohapatra)
import { clock } from './drawing-steps.js';
import { SCENES, TOOLS } from './waiting-scenes.js';

const HOOK = '<path d="M19 6a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4v1"/>';
const CLOTHES = [
    '<path class="is-cloth" d="M22 12 10 18l4 10-6 24h28l-6-24 4-10z"/><path d="M14 28h16"/>',
    '<path class="is-cloth" d="M22 12 8 18 5 43h6v9h22v-9h6l-3-25z"/><path d="m16 15 6 9 6-9M22 24v28M26 32v.1M26 40v.1"/>',
    '<path class="is-cloth" d="M22 12 6 19l5 9 3-2v20h16V26l3 2 5-9z"/><path d="m17 15 5 5 5-5"/>',
    '<path d="M22 12 9 20h26z"/><path class="is-cloth" d="M14 20h16l7 28H7z"/><path d="m18 25-3 23M26 25l3 23"/>',
];
const POSTERS = [
    '<path class="is-cloth" d="M0 34 12 20l9 10 7-7 10 12v21H0z"/><circle cx="27" cy="13" r="4"/>',
    '<path class="is-cloth" d="M8 56V26a11 11 0 0 1 22 0v30z"/><path d="M4 56V26a15 15 0 0 1 30 0v30"/>',
    '<circle class="is-cloth" cx="19" cy="23" r="11"/><path d="M0 42q9-6 19 0t19 0"/>',
    '<path class="is-cloth" d="M19 9 9 30h7L7 46h24l-9-16h7z"/><path d="M19 46v7"/>',
];
const PENCIL = '<path class="is-cloth" d="m2 22 1.500-6L17 2.500a2.100 2.100 0 0 1 3 0l1.500 1.500a2.100 2.100 0 0 1 0 3L8 20.500z"/><path d="m14.500 5 4.500 4.500"/>';
const LIPS = '<path class="is-cloth" d="M4 16Q18 3 25 5q5 2 10 0 7-2 21 11-12 15-26 15T4 16z"/><path class="is-paint" stroke="none" d="M4 16Q18 3 25 5q5 2 10 0 7-2 21 11-12 15-26 15T4 16z"/><path d="M4 16q13 3 26 1t26-1"/>';
const LIPSTICK = '<path class="is-cloth" d="M8 16V6l8-4v14z"/><path class="is-cloth" d="M6 16h12v6H6zM4 22h16v16H4z"/>';
export const WAIT_KINDS = Object.freeze(['hangers', 'covers', 'look', 'words', 'pen', 'makeup', ...Object.keys(SCENES)]);

const SHEET = '0 0 74 70';
const svg = (doc, box, inside) => {
    const root = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    root.setAttribute('viewBox', box); root.setAttribute('fill', 'none'); root.setAttribute('stroke', 'currentColor');
    root.setAttribute('stroke-width', '2'); root.setAttribute('stroke-linecap', 'round'); root.setAttribute('stroke-linejoin', 'round');
    root.innerHTML = inside; // only the constants above
    return root;
};
const make = (doc, className, parent, text) => {
    const node = doc.createElement('span');
    node.className = className; if (text !== undefined) node.textContent = text; parent?.append(node);
    return node;
};
/** A window drawn again goes on from the same moment: nothing starts from the beginning. */
const goOn = (node, since) => node.style.setProperty('--since', Math.min(0, since - Date.now()) + 'ms');

/** The moving picture alone. `pictures`: real photos for the covers. */
export function waitingScene(doc, kind, { since = Date.now(), pictures = [] } = {}) {
    const scene = make(doc, 'spi-wait-scene');
    scene.dataset.kind = WAIT_KINDS.includes(kind) ? kind : 'words'; scene.setAttribute('aria-hidden', 'true'); goOn(scene, since);
    const turn = (node, at) => { node.style.setProperty('--turn', at); return node; };
    if (scene.dataset.kind === 'hangers') CLOTHES.forEach((cloth, at) => turn(make(doc, 'spi-wait-hanger', scene), at).append(svg(doc, '0 0 44 56', HOOK + cloth)));
    else if (scene.dataset.kind === 'covers') POSTERS.forEach((poster, at) => {
        const card = turn(make(doc, 'spi-wait-cover', scene), at), src = pictures.length ? pictures[at % pictures.length] : '';
        const drawn = () => svg(doc, '0 0 38 56', poster);
        if (src) { const image = doc.createElement('img'); image.alt = ''; image.decoding = 'async'; image.onerror = () => image.replaceWith(drawn()); image.src = src; card.append(image); } else card.append(drawn());
        make(doc, 'spi-wait-title', card);
    });
    else if (scene.dataset.kind === 'look') { make(doc, 'spi-wait-seen', scene).append(svg(doc, '0 0 44 56', HOOK + CLOTHES[2])); make(doc, 'spi-wait-lens', scene); }
    else if (scene.dataset.kind === 'pen') {
        const sheet = make(doc, 'spi-wait-sheet', scene);
        for (let line = 0; line < 3; line++) turn(make(doc, 'spi-wait-line', sheet), line);
        make(doc, 'spi-wait-pen', scene).append(svg(doc, '0 0 24 24', PENCIL));
    } else if (scene.dataset.kind === 'makeup') {
        make(doc, 'spi-wait-lips', scene).append(svg(doc, '0 0 60 34', LIPS));
        make(doc, 'spi-wait-lipstick', scene).append(svg(doc, '0 0 24 40', LIPSTICK));
    } else if (SCENES[scene.dataset.kind]) {
        scene.className += ' is-sheet';
        const box = make(doc, 'spi-wait-box', scene);
        for (const { inside, className = '' } of SCENES[scene.dataset.kind]) make(doc, className, box).append(svg(doc, SHEET, inside));
    } else { const tag = make(doc, 'spi-wait-tag', scene); make(doc, 'is-front', tag, 'Я'); make(doc, 'is-back', tag, 'A'); }
    return scene;
}

/** The time that goes by itself while the node is on the page. */
export function waitingTime(doc, since) {
    const time = make(doc, 'spi-wait-time'); time.setAttribute('aria-hidden', 'true');
    const tick = () => { time.textContent = clock(Date.now() - since); };
    const timer = setInterval(() => { if (time.isConnected) tick(); else clearInterval(timer); }, 1000);
    tick();
    return time;
}

/** The model looks at a real photo: the tool of this kind goes over that very photo. */
function overPhoto(doc, sheet, kind, photo) {
    const image = className => { const node = doc.createElement('img'); node.alt = ''; node.className = className; node.src = photo; sheet.append(node); return node; };
    const first = image('');
    if (kind === 'look') { image('is-near'); make(doc, 'spi-wait-lens', sheet); return first; }
    if (kind === 'see-back') { image('is-mirrored'); make(doc, 'spi-wait-mirror', sheet); return first; }
    const box = make(doc, 'spi-wait-box', sheet);
    // The drops of a dropper are pieces of the photo itself.
    if (kind === 'see-makeup') for (let at = 0; at < 3; at++) make(doc, 'spi-wait-drop', box).style.setProperty('--photo', 'url(' + JSON.stringify(first.src) + ')');
    // The same lines twice: the lower ones, wide and dark, keep the tool in sight on any photo.
    for (const className of ['is-under', '']) make(doc, className, box).append(svg(doc, SHEET, TOOLS[kind]));
    return first;
}

/** The whole square: it lies over the picture it is about. With `photo` the magnifier (or another tool) walks over that very photo.
 *  Returns { node, inside, set(text, count) }: the caller puts its own stop button into `inside`. */
export function waitingView(doc, { kind, text = '', count = '', since = Date.now(), photo = '', pictures = [] }) {
    const node = make(doc, 'spi-wait'), inside = make(doc, 'spi-wait-in', node), real = Boolean(photo) && (kind === 'look' || kind in TOOLS);
    node.dataset.kind = kind; goOn(node, since);
    if (real) {
        node.classList.add('is-photo');
        const sheet = make(doc, 'spi-wait-photo', inside); sheet.setAttribute('aria-hidden', 'true'); sheet.dataset.kind = kind;
        // The file is gone from the disk: the job will say so itself, the broken picture is not needed here.
        overPhoto(doc, sheet, kind, photo).onerror = () => { sheet.replaceWith(waitingScene(doc, kind, { since })); node.classList.remove('is-photo'); };
    } else inside.append(waitingScene(doc, kind, { since, pictures }));
    inside.append(waitingTime(doc, since));
    const plate = make(doc, 'spi-wait-plate', inside), now = make(doc, 'spi-wait-now', plate), small = make(doc, 'spi-wait-count', plate);
    const set = (words, step = '') => {
        const clean = String(words).replace(/…$/, '');
        if (now.textContent !== clean) now.replaceChildren(make(doc, '', null, clean));
        small.textContent = step; small.hidden = !step;
    };
    set(text, count);
    return { node, inside, set };
}

/** The same in one row, for the prompt window. It lives in a shadow root, where style.css does not reach, so it brings ROW_CSS along.
 *  `--hue` is the colour of the area it stands in. */
export function waitingRow(doc, { kind, text = '', count = '', since = Date.now() }) {
    const node = make(doc, 'wait'), inside = make(doc, 'wait-in', node), side = make(doc, 'wait-side', inside), plate = make(doc, 'wait-plate', inside);
    goOn(node, since);
    side.append(waitingScene(doc, kind, { since }), waitingTime(doc, since));
    make(doc, 'wait-now', plate, text); if (count) make(doc, 'wait-count', plate, count);
    return node;
}
export const ROW_CSS = `
.wait { --panel:var(--ness-bg,var(--SmartThemeBlurTintColor,Canvas)); position:relative; isolation:isolate; display:block; max-width:440px; overflow:hidden; padding:4px; border-radius:13px; }
.wait::before { content:''; position:absolute; z-index:-1; top:0; bottom:0; left:0; width:500%; background:linear-gradient(90deg,var(--hue),color-mix(in srgb,var(--hue) 45%,#fff),color-mix(in srgb,var(--hue) 45%,#000),color-mix(in srgb,var(--hue) 78%,#fff),color-mix(in srgb,var(--hue) 62%,#000),var(--hue)); animation:wait-flow 10s ease var(--since,0ms) infinite; }
.wait-in { display:flex; align-items:center; gap:12px; padding:9px 12px; border-radius:9px; background:var(--panel); }
@supports (color:rgb(from red r g b / 1)) { .wait-in { background:rgb(from var(--panel) r g b / .9); } }
.wait-side { flex:none; display:grid; justify-items:center; gap:3px; }
.spi-wait-time { font-size:13px; font-weight:600; line-height:1.2; font-variant-numeric:tabular-nums; }
.wait-plate { flex:1; display:grid; gap:1px; min-width:0; padding:7px 14px; border:1px solid color-mix(in srgb,var(--hue) 55%,transparent); border-radius:6px; background:radial-gradient(circle,var(--hue) 1.6px,transparent 2.2px) left 3px center / 8px 8px no-repeat,radial-gradient(circle,var(--hue) 1.6px,transparent 2.2px) right 3px center / 8px 8px no-repeat,color-mix(in srgb,var(--hue) 16%,transparent); text-align:center; }
.wait-now { font-weight:650; line-height:1.3; text-wrap:balance; }
.wait-count { color:var(--ink); font-size:13px; line-height:1.35; overflow-wrap:anywhere; }
.spi-wait-scene { position:relative; display:block; width:58px; height:50px; color:color-mix(in srgb,var(--hue) 82%,currentColor); }
.spi-wait-scene svg { display:block; width:100%; height:100%; overflow:visible; }
.spi-wait-scene .is-cloth { fill:var(--panel); }
.spi-wait-scene[data-kind=words]::before { content:''; position:absolute; top:0; left:calc(50% - .75px); width:1.5px; height:13px; background:currentColor; opacity:.6; }
.spi-wait-tag { position:absolute; top:9px; left:calc(50% - 17px); width:34px; height:40px; transform-style:preserve-3d; animation:wait-flip 3.6s ease-in-out var(--since,0ms) infinite; }
.spi-wait-tag > span { position:absolute; inset:0; display:grid; place-items:center; padding-top:7px; border:1.5px solid currentColor; border-radius:12px 12px 5px 5px; background:radial-gradient(circle at 50% 16%,currentColor 2px,transparent 2.6px),color-mix(in srgb,currentColor 20%,var(--panel)); font-size:20px; font-weight:700; line-height:1; -webkit-backface-visibility:hidden; backface-visibility:hidden; }
.spi-wait-tag > .is-back { transform:rotateY(180deg); }
.spi-wait-sheet { position:absolute; inset:4px 11px 0 9px; border:1.5px solid currentColor; border-radius:4px; background:color-mix(in srgb,currentColor 14%,transparent); }
.spi-wait-line { position:absolute; left:6px; top:calc(10px + var(--turn) * 10px); width:24px; height:2.5px; border-radius:2px; background:currentColor; transform-origin:0 50%; animation:wait-line-0 5s linear var(--since,0ms) infinite; }
.spi-wait-line:nth-child(2) { animation-name:wait-line-1; }
.spi-wait-line:nth-child(3) { width:15px; animation-name:wait-line-2; }
.spi-wait-pen { position:absolute; left:14px; top:-7px; width:23px; height:23px; transform:translate(17px,20px); animation:wait-pen 5s ease-in-out var(--since,0ms) infinite; }
@keyframes wait-flow { 50% { transform:translateX(-80%); } }
@keyframes wait-flip { 0%,30% { transform:rotateY(0); } 50%,80% { transform:rotateY(180deg); } 100% { transform:rotateY(360deg); } }
@keyframes wait-line-0 { 0%,4% { transform:scaleX(0); opacity:1; } 24%,90% { transform:scaleX(1); opacity:1; } 97%,100% { transform:scaleX(1); opacity:0; } }
@keyframes wait-line-1 { 0%,30% { transform:scaleX(0); opacity:1; } 50%,90% { transform:scaleX(1); opacity:1; } 97%,100% { transform:scaleX(1); opacity:0; } }
@keyframes wait-line-2 { 0%,56% { transform:scaleX(0); opacity:1; } 70%,90% { transform:scaleX(1); opacity:1; } 97%,100% { transform:scaleX(1); opacity:0; } }
@keyframes wait-pen { 0%,4% { transform:translate(2px,0); } 24% { transform:translate(26px,0); } 30% { transform:translate(2px,10px); } 50% { transform:translate(26px,10px); } 56% { transform:translate(2px,20px); } 70%,84% { transform:translate(17px,20px); } 100% { transform:translate(2px,0); } }
`;
