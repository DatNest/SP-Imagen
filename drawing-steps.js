// What happens to a picture right now, shown where the picture will stand: over the old version or as a small square of its own.
// Only real steps are named. How much is left nobody knows, so there are no percents.
//
// The flowing frame and the ring (.work::before, .work-in, .work-ring) are adapted to the colours of the theme:
// From Uiverse.io by pravusagar - https://uiverse.io/pravusagar/tidy-zebra-16
// MIT License, Copyright (c) pravusagar (Prabhusagar Mohapatra)
export const STEPS = Object.freeze({
    prompt: 'Готовлю промпт',
    send: 'Передаю промпт',
    draw: 'Рисую картинку',
    process: 'Обрабатываю',
    save: 'Сохраняю',
});
export const NEW_PICTURE = Object.freeze(['prompt', 'draw', 'process', 'save']);
export const REPEATED = Object.freeze(['send', 'draw', 'process', 'save']);

export const clock = ms => { const all = Math.max(0, Math.floor(ms / 1000)); return Math.floor(all / 60) + ':' + String(all % 60).padStart(2, '0'); };

/** What is going on right now and which step of the way it is. */
export function stepNow(route, step) {
    const at = Math.max(0, route.indexOf(step));
    return { text: STEPS[route[at]], count: `шаг ${at + 1} из ${route.length}` };
}

export const STEPS_CSS = `
    /* The square lies in the same cell as the picture: a low picture gives it as much height as the plate needs. */
    .shelf { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
    .shelf > * { grid-area: 1 / 1; }
    .shelf[hidden] { display: none; }
    .work { --hue: var(--SmartThemeQuoteColor, #e18a24); position: relative; isolation: isolate; display: grid; min-inline-size: 0; padding: 8px; overflow: hidden; border-radius: 12px; }
    /* A wide strip of colour goes past behind the panel: moving it is cheap even for a weak phone. */
    .work::before {
      content: ""; position: absolute; z-index: -1; top: 0; bottom: 0; left: 0; width: 500%; pointer-events: none;
      background: linear-gradient(90deg, var(--hue), color-mix(in srgb, var(--hue) 45%, #fff), color-mix(in srgb, var(--hue) 45%, #000), color-mix(in srgb, var(--hue) 78%, #fff), color-mix(in srgb, var(--hue) 62%, #000), var(--hue));
    }
    .work-in {
      --panel: var(--SmartThemeBlurTintColor, #22222a);
      display: flex; align-items: center; gap: 14px; min-inline-size: 0; padding: 12px; border-radius: 8px;
      background: var(--panel); box-shadow: 0 4px 8px rgba(0, 0, 0, .1);
    }
    /* A theme may have a see-through panel: the text would be lost on the bright strip, so the panel sets its own density. */
    @supports (color: rgb(from red r g b / 1)) { .work-in { background: rgb(from var(--panel) r g b / .86); } }
    .work-side { flex: none; display: grid; justify-items: center; gap: 6px; }
    .work-time { font-size: 14px; font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; }
    .work-ring { position: relative; flex: none; display: grid; place-items: center; inline-size: 88px; block-size: 88px; }
    .work-ring::before {
      content: ""; position: absolute; inset: 0; box-sizing: border-box; border: 6px solid color-mix(in srgb, var(--hue) 24%, transparent);
      border-top-color: var(--hue); border-radius: 50%;
    }
    .work-copy { display: grid; flex: 1; gap: 10px; min-inline-size: 0; justify-items: center; }
    /* The plate under a picture in a museum: what it is, and two pins that hold it. */
    .work-plate {
      box-sizing: border-box; display: grid; gap: 1px; inline-size: 100%; max-inline-size: 230px; padding: 8px 18px; text-align: center;
      border: 1px solid color-mix(in srgb, var(--hue) 55%, transparent); border-radius: 6px;
      background:
        radial-gradient(circle, var(--hue) 1.6px, transparent 2.2px) left 4px center / 8px 8px no-repeat,
        radial-gradient(circle, var(--hue) 1.6px, transparent 2.2px) right 4px center / 8px 8px no-repeat,
        color-mix(in srgb, var(--hue) 14%, transparent);
    }
    .work-now { font-size: 15px; font-weight: 650; line-height: 1.3; overflow-wrap: break-word; }
    .work-count { font-size: 12px; line-height: 1.35; opacity: .85; }
    .work-stop { min-block-size: 32px; padding: 4px 12px; border: 1px solid color-mix(in srgb, currentColor 45%, transparent); border-radius: 9px; font-weight: 600; }
    .work-stop[hidden] { display: none; }
    .work-canvas { flex: none; inline-size: 46px; block-size: 46px; overflow: visible; color: var(--hue); }
    .work-canvas .sheet { fill: color-mix(in srgb, currentColor 12%, transparent); stroke: currentColor; stroke-width: 2.4; }
    .work-canvas .line { fill: none; stroke: currentColor; stroke-width: 2.8; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; }
    .work-canvas .paint { fill: currentColor; opacity: 0; }
    .work-canvas .shine { fill: #fff; opacity: 0; }
    .work:not([data-step="prompt"], [data-step="send"]) .paint { opacity: .5; }
    .work:not([data-step="prompt"], [data-step="send"]) .paint.far { opacity: .28; }
    .work[data-step="save"] .sheet { stroke-width: 6; }
    /* Over the old picture: it is hidden, so that nobody takes it for the new one. */
    .shelf > .work {
      z-index: 1; align-self: stretch; border-radius: .4em; background: color-mix(in srgb, var(--SmartThemeBlurTintColor, #22222a) 86%, transparent);
      -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px);
    }
    .shelf > .work .work-in { flex-direction: column; justify-content: center; gap: 18px; }
    .shelf > .work .work-side { gap: 10px; }
    .shelf > .work .work-time { font-size: 16px; }
    .shelf > .work .work-copy { flex: none; inline-size: 100%; }
    .card.is-work { container-type: inline-size; padding: 0; }
    .card.is-work .work { border-radius: .55em; }
    .card.is-work .work-in { gap: 10px; padding: 10px; }
    .card.is-work .work-ring { inline-size: 72px; block-size: 72px; }
    .card.is-work .work-canvas { inline-size: 38px; block-size: 38px; }
    /* Too narrow for two columns: the ring stands above the plate, so that no word is torn. */
    @container (max-width: 250px) {
      .card.is-work .work-in { flex-direction: column; }
      .card.is-work .work-copy { inline-size: 100%; }
    }
    /* Two columns on a phone: the pins give their place to the words, and the plate keeps its height from step to step. */
    @container (min-width: 250.1px) and (max-width: 330px) {
      .card.is-work .work-plate { padding-inline: 8px; background: color-mix(in srgb, var(--hue) 14%, transparent); }
      .card.is-work .work-now { font-size: 14px; }
    }
    @media (pointer: coarse) { .work-stop { min-block-size: 44px; } }
    @media (hover: hover) { .work-stop:hover { background: color-mix(in srgb, currentColor 12%, transparent); } }
    @media (prefers-reduced-motion: no-preference) {
      .work-canvas .paint { transition: opacity .4s ease-out; }
      .work-canvas .sheet { transition: stroke-width .25s ease-out; }
      :is([data-step="prompt"], [data-step="send"]) .line { animation: ms-sketch 2.2s ease-in-out infinite; }
      [data-step="draw"] .paint { animation: ms-paint 2.6s ease-in-out infinite; }
      [data-step="draw"] .paint.far { animation-delay: .5s; }
      [data-step="process"] .shine { animation: ms-shine 1.3s ease-in-out infinite; }
      .work { animation: ms-work-in .2s ease-out; }
      .work-now > span { display: block; animation: ms-step .3s cubic-bezier(.2, 0, 0, 1); }
      .work::before { animation: ms-flow 10s ease infinite; }
      .work-ring::before { animation: ms-ring 1s linear infinite; }
    }
    @keyframes ms-sketch { 0% { stroke-dashoffset: 1; } 60%, 100% { stroke-dashoffset: 0; } }
    @keyframes ms-paint { 0% { clip-path: inset(0 100% 0 0); } 65%, 100% { clip-path: inset(0); } }
    @keyframes ms-shine { 0% { opacity: 0; translate: -40px 0; } 40% { opacity: .55; } 100% { opacity: 0; translate: 60px 0; } }
    @keyframes ms-work-in { from { opacity: 0; } }
    @keyframes ms-step { from { opacity: 0; transform: translateY(8px); } }
    @keyframes ms-flow { 50% { transform: translateX(-80%); } }
    @keyframes ms-ring { to { transform: rotate(1turn); } }
`;

const SVG = 'http://www.w3.org/2000/svg';
/** A small canvas inside the ring: a pencil sketch, then paint, then varnish, then a frame. */
function canvas(doc) {
    const add = (parent, tag, marks) => { const node = doc.createElementNS(SVG, tag); for (const [key, value] of Object.entries(marks)) node.setAttribute(key, value); parent.append(node); return node; };
    const root = doc.createElementNS(SVG, 'svg');
    root.setAttribute('viewBox', '0 0 76 76'); root.setAttribute('class', 'work-canvas'); root.setAttribute('aria-hidden', 'true');
    add(root, 'rect', { class: 'sheet', x: 3, y: 3, width: 70, height: 70, rx: 10 });
    add(root, 'path', { class: 'paint far', d: 'M6 52 L27 29 L42 46 L52 36 L70 55 V63 Q70 70 63 70 H13 Q6 70 6 63 Z' });
    add(root, 'circle', { class: 'paint', cx: 54, cy: 21, r: 7 });
    add(root, 'path', { class: 'paint', d: 'M6 62 Q24 50 40 59 T70 58 V63 Q70 70 63 70 H13 Q6 70 6 63 Z' });
    add(root, 'path', { class: 'line', pathLength: 1, d: 'M6 52 L27 29 L42 46 L52 36 L70 55' });
    add(root, 'circle', { class: 'line', pathLength: 1, cx: 54, cy: 21, r: 7 });
    add(root, 'path', { class: 'line', pathLength: 1, d: 'M6 62 Q24 50 40 59 T70 58' });
    add(root, 'path', { class: 'shine', d: 'M24 6 H36 L24 70 H12 Z' });
    return root;
}

/** One small square with the plate of the current step. work: { route, step, since, stop }. */
export function stepsView(doc, work) {
    const make = (tag, className) => { const node = doc.createElement(tag); if (className) node.className = className; return node; };
    const node = make('div', 'work'), inside = make('div', 'work-in'), side = make('div', 'work-side'), ring = make('div', 'work-ring'), copy = make('div', 'work-copy'), plate = make('div', 'work-plate'), now = make('div', 'work-now'), count = make('div', 'work-count'), time = make('span', 'work-time'), stop = make('button', 'work-stop');
    // Only the name of a new step is read aloud, not every second.
    node.setAttribute('role', 'status'); time.setAttribute('aria-hidden', 'true');
    stop.type = 'button'; stop.textContent = 'Остановить';
    stop.addEventListener('click', event => { event.stopPropagation(); work.stop?.(); });
    plate.append(now, count); copy.append(plate, stop); ring.append(canvas(doc)); side.append(ring, time); inside.append(side, copy); node.append(inside);
    let shown = '';
    const tick = () => { time.textContent = clock(Date.now() - work.since); };
    const update = () => {
        stop.hidden = !work.stop;
        if (shown !== work.step) {
            shown = node.dataset.step = work.step;
            const step = stepNow(work.route, work.step), text = make('span');
            text.textContent = step.text; now.replaceChildren(text); count.textContent = step.count;
        }
        tick();
    };
    update();
    return { node, update, tick };
}
