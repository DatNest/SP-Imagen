import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// regexWardrobe from runtime.js with a fake worker and a fake clock.
const source = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
const start = source.indexOf('async function regexWardrobe(');
const code = source.slice(start, source.indexOf('function htmlWardrobe(', start)).replace("new URL('./regex-worker.js',import.meta.url)", "'regex-worker.js'");

async function run({ boot, answer }) {
    let now = 0; const timers = [];
    const setTimeout = (fn, ms) => { const t = { at: now + ms, fn }; timers.push(t); return t; };
    const clearTimeout = t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };
    class FakeWorker { constructor() { boot(this, setTimeout); } postMessage() { answer(this, setTimeout); } terminate() {} }
    const box = { setTimeout, clearTimeout, window: { Worker: FakeWorker }, globalThis: {}, Error, Promise };
    vm.createContext(box);
    vm.runInContext(code + '\nthis.go=regexWardrobe;', box);
    let out = 'pending';
    box.go('text', {}, 'wardrobe').then(value => { out = value; }, error => { out = error.message; });
    for (let i = 0; i < 40; i++) {
        const goal = now + 1000;
        for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > goal) break; timers.shift(); now = t.at; t.fn(); }
        now = goal; await new Promise(done => setImmediate(done));
    }
    return out;
}

test('A slow phone that loads the regex worker for two seconds still gets the answer', async () => {
    const out = await run({ boot: (w, later) => later(() => w.onmessage({ data: { spReady: true } }), 2000), answer: (w, later) => later(() => w.onmessage({ data: { text: 'ok' } }), 2010) });
    assert.deepEqual(JSON.parse(JSON.stringify(out)), { text: 'ok' });
});

test('A regex that hangs after the worker loaded still stops in 1.5 s with the old words', async () => {
    const out = await run({ boot: (w, later) => later(() => w.onmessage({ data: { spReady: true } }), 50), answer: () => {} });
    assert.match(out, /слишком долго/);
});

test('A worker that never loads says so, not that the regex is too slow', async () => {
    const out = await run({ boot: () => {}, answer: () => {} });
    assert.match(out, /не запустился/);
});

test('The worker says it is ready once it has loaded', () => {
    const worker = readFileSync(new URL('../regex-worker.js', import.meta.url), 'utf8');
    assert.match(worker, /self\.postMessage\(\{spReady:true\}\)/);
});
