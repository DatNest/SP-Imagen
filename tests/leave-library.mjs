import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { untouchedCard, restoreLibraryRecord } from '../library-bulk-actions.js';
import { createDialogHeader, liftOverInput, unfoldDialog, keyOutsideFolded } from '../dialog-shell.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('Only a card with nothing written in it leaves without a question', () => {
    const fresh = { name: 'New', aliases: [], base: '' };
    assert.equal(untouchedCard(fresh, undefined, 'New'), true);
    assert.equal(untouchedCard({ ...fresh, name: ' ' }, {}, 'New'), true);
    assert.equal(untouchedCard({ ...fresh, appearanceCatalog: { base: { tags: [] } }, outfit: null }, undefined, 'New'), true);
    for (const written of [{ name: 'Rita' }, { base: 'red hair' }, { aliases: ['R'] }, { libraryPhoto: 'user/images/a.png' }, { appearanceCatalog: { base: { tags: ['x'] } } }])
        assert.equal(untouchedCard({ ...fresh, ...written }, undefined, 'New'), false, JSON.stringify(written));
    assert.equal(untouchedCard(fresh, { tagIds: ['t'] }, 'New'), false);
});

test('A dropped card returns to its saved state and touches nothing else', () => {
    const saved = { personas: { a: { name: 'A', base: 'x' } }, characters: { b: { name: 'B', base: 'y' }, c: { name: 'C', base: 'z' } }, organizer: { tags: [{ id: 't' }], characters: { b: { tagIds: ['t', 'gone'] } } } };
    const draft = structuredClone(saved);
    assert.equal(restoreLibraryRecord(draft, saved, 'c'), true);
    assert.equal(JSON.stringify(draft), JSON.stringify(saved), 'the order of the cards is kept');
    draft.characters.b.base = ''; draft.characters.c.base = 'edited'; draft.characters.fresh = { name: 'New' }; draft.organizer.characters.fresh = { tagIds: ['t'] };
    restoreLibraryRecord(draft, saved, 'b');
    assert.deepEqual(draft.characters.b, saved.characters.b); assert.notEqual(draft.characters.b, saved.characters.b);
    assert.deepEqual(draft.organizer.characters.b, { tagIds: ['t'] });
    assert.equal(restoreLibraryRecord(draft, saved, 'fresh'), false);
    assert.deepEqual(Object.keys(draft.characters), ['b', 'c']); assert.equal(draft.organizer.characters.fresh, undefined);
    assert.equal(draft.characters.c.base, 'edited');
    // Moved between the groups in the editor: it goes back to the saved one.
    draft.personas.b = draft.characters.b; delete draft.characters.b;
    restoreLibraryRecord(draft, saved, 'b');
    assert.equal(draft.personas.b, undefined); assert.equal(draft.characters.b.name, 'B');
});

test('A folded window opens for a question, tells the others and leaves the keys of the chat alone', () => {
    const events = [], inside = {}, overlay = { dataset: {} };
    const node = () => ({ setAttribute() {}, focus() {}, click() { this.onclick(); } });
    const buttons = [];
    const panel = { parentElement: overlay, setAttribute() {}, contains: target => target === inside, querySelector: selector => selector === '.ness-minimize' ? buttons[0] : null };
    let palettes = 0;
    const ui = { el: node, tip() {}, button: (text, parent, handler) => { const made = node(); made.onclick = handler; buttons.push(made); return made; } };
    createDialogHeader({ dispatchEvent: event => events.push(event.type) }, panel, 'T', '', '', ui, () => { palettes++; assert.equal(overlay.dataset.minimized, undefined, 'the palette is inside the window'); });
    unfoldDialog(panel); assert.deepEqual(events, [], 'an open window stays as it is');
    assert.equal(keyOutsideFolded(panel, { target: {} }), false);
    buttons[0].click(); assert.equal(overlay.dataset.minimized, 'true');
    assert.equal(keyOutsideFolded(panel, { target: {} }), true); assert.equal(keyOutsideFolded(panel, { target: inside }), false);
    unfoldDialog(panel); assert.equal(overlay.dataset.minimized, undefined);
    assert.deepEqual(events, ['spi-window-folded', 'spi-window-folded']);
    buttons[0].click(); buttons[1].onclick(); assert.equal(palettes, 1);
});

test('The studio steps aside for its folded window and always comes back', () => {
    const source = read('index.js'), hub = source.slice(source.indexOf('const openRuntimeChild = async opener'), source.indexOf('render(currentPage);\n    return close;'));
    assert.match(hub, /finally \{[\s\S]*stepAside\(\);/);
    assert.match(source, /if \(promptCenterOpen\) \{ unfoldButtons\(/);
    assert.match(read('wardrobe-window.js'), /if \(view\) \{ document\.querySelector\('\.spi-overlay\.spi-collapsed > \.spi-wardrobe \.spi-minimize'\)/);
    assert.match(read('style.css'), /\.spi-overlay\.spi-parked \{ display:none; \}/);
    const runtime = read('runtime.js');
    assert.match(runtime, /function confirmKeepingDraft[\s\S]{0,140}unfoldDialog\(panel\)/);
    assert.match(runtime, /discardAsked=true;unfoldDialog\(panel\)/);
});

test('A growing message pushes the folded window up, and nothing is watched after it is gone', () => {
    const real = globalThis.ResizeObserver, watched = [];
    globalThis.ResizeObserver = class { constructor(tell) { this.tell = tell; watched.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } };
    try {
        let height = 40.4, folded = true; const values = [];
        const form = { getBoundingClientRect: () => ({ height }) };
        const D = { documentElement: { style: { setProperty: (name, value) => values.push(name + value) } }, querySelector: selector => selector.startsWith('#form_sheld') ? form : folded ? {} : null };
        liftOverInput(D); height = 120; watched[0].tell(); watched[0].tell();
        assert.deepEqual(values, ['--spi-chat-input41px', '--spi-chat-input120px']);
        liftOverInput(D); assert.deepEqual(watched.map(x => x.on), [false, true]);
        folded = false; watched[1].tell(); assert.equal(watched[1].on, false);
        liftOverInput({ querySelector: () => null });
    } finally { globalThis.ResizeObserver = real; }
});
