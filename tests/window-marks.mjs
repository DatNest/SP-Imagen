import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { windowMarks, watchWindows } from '../window-marks.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const list = (...names) => ({ contains: name => names.includes(name) });
const studio = (...names) => ({ id: '', dataset: {}, classList: list('spi-overlay', ...names), children: [] });
const review = (dialog, { minimized, asking } = {}) => ({
    id: 'sp-imagen-review-overlay', dataset: minimized ? { minimized: 'true' } : {}, classList: list(),
    children: [{ id: 'sp-imagen-review-panel', dataset: { dialog }, children: asking ? [{ classList: list('ness-save-confirm') }] : [] }],
});

test('The page knows which windows are open, folded, waiting and asking', () => {
    assert.equal(windowMarks([]), '');
    assert.equal(windowMarks([studio()]), 'open');
    assert.equal(windowMarks([studio(), studio('spi-collapsed')]), 'open folded');
    assert.equal(windowMarks([review('library')]), 'open');
    assert.equal(windowMarks([review('prompt')]), 'open waiting');
    assert.equal(windowMarks([review('review')]), 'open waiting');
    assert.equal(windowMarks([review('review', { minimized: true })]), 'folded');
    assert.equal(windowMarks([review('prompt', { asking: true })]), 'open waiting asking');
    assert.equal(windowMarks([studio('spi-collapsed'), review('prompt')]), 'open folded waiting');
    assert.equal(windowMarks([{ id: 'sp-imagen-review-overlay', dataset: {}, classList: list(), children: [] }]), 'open');
});

test('Without a watcher in the browser nothing breaks', () => {
    assert.equal(typeof watchWindows({ documentElement: {}, body: {}, defaultView: {} }), 'function');
});

test('No rule of ours makes a new message restyle the whole chat', () => {
    for (const name of ['style.css', 'shared-ui-css.js']) {
        const css = read(name).replace(/\/\*[\s\S]*?\*\//g, '');
        assert.deepEqual(css.match(/(?:^|[\s,}{])(?:html|body|:root|#chat|#sheld|\.mes)[^\s,{>+~]*:has\([^{]*/g) || [], [], name);
    }
});

test('An unfolded window comes over the windows opened after it and keeps its scrolling', () => {
    const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    const text = source.slice(source.indexOf('function raiseWindow('), source.indexOf('function syncModalBackground('));
    const raise = new Function(text + 'return raiseWindow;')();
    const row = [];
    const make = (name, state = '') => ({
        name, inside: [], querySelectorAll() { return this.inside; },
        matches: () => state !== 'folded' && state !== 'page',
        get nextElementSibling() { return row[row.indexOf(this) + 1] || null; },
        after(node) { row.splice(row.indexOf(node), 1); row.splice(row.indexOf(this) + 1, 0, node); for (const part of node.inside) part.scrollTop = 0; },
    });
    const names = () => row.map(node => node.name).join(' ');
    const wardrobe = make('wardrobe'), menu = make('menu'), other = make('other', 'folded'), page = make('page', 'page');
    wardrobe.inside = [{ scrollTop: 240, scrollLeft: 0 }, { scrollTop: 0, scrollLeft: 0 }];
    row.push(wardrobe, menu, other, page);
    raise(wardrobe);
    assert.equal(names(), 'menu wardrobe other page');
    assert.equal(wardrobe.inside[0].scrollTop, 240);
    // Nothing stands over it: the page is not touched.
    raise(wardrobe);
    assert.equal(names(), 'menu wardrobe other page');
    // Every window is unfolded through it, and a menu that steps aside looks again at the preset buttons.
    assert.match(source, /expandedDialogs\.add\(overlay\); raiseWindow\(overlay\);/);
    assert.match(source, /syncModalBackground\(\);\s+layerStyleSwitches\(\);\s+\};\s+function stepAside/);
});
