// Requests with photos go one after another with a pause: a service may limit or even block
// somebody who sends a hundred photos in a row. The pause is the player's own number, see the wardrobe settings.
export const PHOTO_PAUSE = 5;

/** Seconds between two requests. Zero is a choice too, anything unreadable is not. */
export function cleanPause(value) {
    const seconds = value === null || value === undefined || String(value).trim() === '' ? NaN : Number(value);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : PHOTO_PAUSE;
}

/** How long the pauses alone will take, in words. */
export function pauseTime(requests, seconds) {
    const all = Math.max(0, requests - 1) * seconds;
    return !all ? '' : all < 60 ? Math.ceil(all) + ' сек.' : all < 3600 ? Math.round(all / 60) + ' мин.' : (all / 3600).toFixed(1).replace('.0', '').replace('.', ',') + ' ч.';
}

const some = names => names.slice(0, 3).map(name => '«' + name + '»').join(', ') + (names.length > 3 ? ' и ещё ' + (names.length - 3) : '');
/**
 * What to tell when the photos are over. good: how many are described; failed: [{ name, why }];
 * left: how many were not sent after two failures in a row; notes: other troubles, already in words.
 */
export function photoReport({ good = 0, failed = [], left = 0, notes = [] }) {
    if (!failed.length && !left && !notes.length) return { kind: 'success', title: 'Всё готово!', lines: ['Разобрано фото: ' + good + '.'] };
    // One reason is said once, with everybody it concerns.
    const reasons = new Map();
    for (const { name, why } of failed) reasons.set(why, [...(reasons.get(why) || []), name]);
    const lines = [...reasons].map(([why, names]) => some(names) + ': ' + why);
    if (left) lines.push('После двух ошибок подряд разбор остановлен. Не отправлено фото: ' + left + '.');
    if (good) lines.unshift('Разобрано фото: ' + good + (failed.length ? ', не получилось: ' + failed.length : '') + '.');
    return { kind: good ? 'warning' : 'error', title: good ? 'Готово, но не всё' : 'Ошибка: фото не разобраны', lines: [...lines, ...notes] };
}

/** `pause()`: seconds, asked anew all the time, so a changed setting works at once. */
export function createTurns({ pause, now = () => performance.now(), sleep = ms => new Promise(done => setTimeout(done, ms)) }) {
    let line = Promise.resolve(), last = -Infinity;
    /**
     * Runs `work` when everything before it is done and the pause after the last request is over.
     * `alive()`: false ends the waiting, the work still runs once to tidy up; it returns false when nothing was sent.
     * `tick(seconds)`: how long is left, 0 when the waiting is over.
     */
    function take(work, { alive = () => true, tick = () => {} } = {}) {
        const mine = line.then(async () => {
            let told = 0;
            for (;;) {
                const left = last + pause() * 1000 - now();
                if (left <= 0 || !alive()) break;
                const seconds = Math.ceil(left / 1000);
                if (seconds !== told) tick(told = seconds);
                await sleep(Math.min(left, 250));
            }
            if (told) tick(0);
            let sent = true;
            try { const result = await work(); sent = result !== false; return result; }
            finally { if (sent) last = now(); }
        });
        line = mine.catch(() => {});
        return mine;
    }
    return { take };
}
