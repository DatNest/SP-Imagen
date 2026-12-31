// The small file Tavern starts SP Imagen with.
// Tavern opens only after the files of every extension have come, one extension after another and without a time limit. SP Imagen has about
// 150 of them, so one file stuck on a slow cloud server kept the whole Tavern closed. Tavern waits for this file alone, and for the rest
// through the hook `activate`, which it gives no more than 5 seconds. Whatever comes later joins an open Tavern.
// Nothing is imported here on purpose: every static import would bring the endless waiting back.
const LATE = 8000, LOST = 75000;
const NO_STYLE = 'Не загрузилось оформление SP Imagen. Обнови страницу.';
const say = (kind, text, options) => globalThis.toastr?.[kind]?.(text, 'SP Imagen', options);

// Tavern would wait for the styles from the manifest without a limit too.
const styles = new Promise(done => {
    const link = document.createElement('link');
    link.id = 'sp-imagen-css'; link.rel = 'stylesheet'; link.type = 'text/css'; link.href = new URL('./style.css', import.meta.url).href;
    link.onload = () => done(true); link.onerror = () => done(false);
    document.head.append(link);
});

// Tavern may be still closed or already open when this is said, so nothing is promised about it.
let waiting = null, working = false;
const tell = (kind, text, options) => { if (waiting) globalThis.toastr?.clear?.(waiting); waiting = text ? say(kind, text, options) : null; };
const late = setTimeout(() => tell('info', 'Сервер отвечает медленно, SP Imagen ещё загружается. Как только загрузится, появится само.', { timeOut: 10000 }), LATE);
// Browsers drop a stuck file after about a minute and that is an error, told below. Where they do not, SP Imagen would just be missing without a word.
const lost = setTimeout(() => tell('warning', working ? NO_STYLE : 'Сервер так и не отдал файлы SP Imagen. Обнови страницу, когда связь станет лучше.', { timeOut: 15000 }), LOST);
const arrived = () => { clearTimeout(late); clearTimeout(lost); tell(); };

const code = import('./index.js').then(() => { working = true; });
const started = Promise.all([code, styles]).then(([, dressed]) => {
    arrived();
    if (!dressed) say('warning', NO_STYLE, { timeOut: 15000 });
}, error => {
    arrived();
    console.error('[SP Imagen] did not load:', error);
    say('error', 'SP Imagen не загрузился. Самой Таверне это не мешает. Обнови страницу. Если не поможет, обнови SP Imagen в списке расширений.', { timeOut: 15000 });
});

/** Tavern calls it (manifest.json, hooks) and waits, so that on a good server everything starts in the same order as before. */
export const activate = () => started;
