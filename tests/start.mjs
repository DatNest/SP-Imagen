import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const tick = () => new Promise(done => setTimeout(done));

/** start.js with an invented page: `main` is what the import of index.js gives. */
async function start(main) {
    const said = [], cleared = [], links = [], timers = [];
    const page = {
        document: { createElement: () => ({}), head: { append: link => links.push(link) } },
        globalThis: { toastr: { ...Object.fromEntries(['info', 'warning', 'error'].map(kind => [kind, text => { said.push([kind, text]); return kind; }])), clear: what => cleared.push(what) } },
        setTimeout: run => timers.push(run) && timers.length, clearTimeout: id => { timers[id - 1] = null; },
        console: { error() {} }, load: () => main,
    };
    const code = read('start.js').replace("import('./index.js')", 'load()').replace('import.meta.url', "'http://tavern/scripts/extensions/third-party/SP-Imagen/start.js'").replace('export const activate', 'const activate');
    const activate = new Function(...Object.keys(page), code + '\nreturn activate;')(...Object.values(page));
    return { activate, said, cleared, link: links[0], late: () => timers[0]?.(), lost: () => timers[1]?.() };
}

test('Tavern waits only for the small file, the rest goes through the hook', () => {
    const manifest = JSON.parse(read('manifest.json')), code = read('start.js');
    assert.equal(manifest.js, 'start.js');
    assert.equal(manifest.css, undefined, 'Tavern waits for the css of the manifest without a limit');
    assert.match(code, new RegExp('export const ' + manifest.hooks.activate + ' ='));
    assert.doesNotMatch(code, /^\s*import\s+(?:[^(]|$)|^\s*export\s[^;]*\sfrom\s/m, 'a static import brings the endless waiting back');
    assert.doesNotMatch(code, /^await /m);
});

test('A good server: the hook ends when both the code and the styles are here, and nothing is said', async () => {
    const page = await start(Promise.resolve({}));
    let ready = false; page.activate().then(() => { ready = true; });
    await tick(); assert.equal(ready, false, 'the styles are not here yet');
    assert.equal(page.link.href, 'http://tavern/scripts/extensions/third-party/SP-Imagen/style.css');
    page.link.onload(); await tick();
    assert.equal(ready, true); page.late(); page.lost(); assert.deepEqual(page.said, []);
});

test('A slow server is told about once, and the note goes away by itself', async () => {
    let come; const page = await start(new Promise(done => { come = done; }));
    page.link.onload(); page.late();
    assert.equal(page.said.length, 1); assert.match(page.said[0][1], /ещё загружается/);
    come({}); await page.activate();
    assert.deepEqual(page.cleared, ['info']); assert.equal(page.said.length, 1);
});

test('A file stuck for good is told about, and SP Imagen may still come after that', async () => {
    let come; const page = await start(new Promise(done => { come = done; }));
    page.link.onload(); page.late(); page.lost();
    assert.deepEqual(page.said.map(([kind]) => kind), ['info', 'warning']); assert.match(page.said[1][1], /Обнови страницу/);
    for (const [, text] of page.said) assert.doesNotMatch(text, /можно пользоваться/, 'Tavern may be still closed');
    come({}); await page.activate(); assert.deepEqual(page.cleared, ['info', 'warning']);
    const bare = await start(Promise.resolve({})); await tick(); bare.lost();
    assert.match(bare.said[0][1], /оформление/, 'only the styles are stuck');
});

test('Posts painted before SP Imagen came lose the hidden lines, an open edit is not touched', () => {
    const code = read('index.js'), at = code.indexOf('formatter.addHook(stripWear'), part = code.slice(at, code.indexOf('followClothes();', at));
    assert.match(part, /updateMessageBlock\?\.\(index,message\)/); assert.match(part, /#curEditTextarea/); assert.match(part, /tidySceneLater\(\);/);
});

test('A file that did not come: the player is told what to do, Tavern gets no error', async () => {
    const page = await start(Promise.reject(new Error('no file')));
    await page.activate();
    assert.equal(page.said[0][0], 'error'); assert.match(page.said[0][1], /Обнови страницу/);
    const bare = await start(Promise.resolve({})); bare.link.onerror(); await bare.activate();
    assert.equal(bare.said[0][0], 'warning'); assert.match(bare.said[0][1], /оформление/);
});
