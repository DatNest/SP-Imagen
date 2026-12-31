// The window «Образ» leafs through the outfits of the rail (idea of the author, 30.12.2026).
// The window lives in the DOM: here the wiring is read from the source, the live check is tools/flip.mjs of the stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strokeOf } from '../tab-swipe.js';

const source = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
const editor = source.slice(source.indexOf('    function openEditor(id, back = false) {'), source.indexOf('\n    }\n', source.indexOf('    function openEditor(id, back = false) {')));

test('The rail tells the window its order, the window leafs only through it', () => {
    assert.match(source, /function drawCards\(rail, who, outfits, shelf = ''\) \{\n[^\n]*\n[^\n]*\n\s*if \(view\) view\.order = outfits\.map\(outfit => outfit\.id\);/);
    assert.match(editor, /const order = view\.order\?\.includes\(id\) \? \[\.\.\.view\.order\] : \[id\]/);
    // A deleted outfit is skipped, a single one shows no arrows.
    assert.match(editor, /leafed = \(\) => order\.filter\(other => other === id \|\| find\(other\)\)/);
    assert.match(editor, /pager\.hidden = ids\.length < 2/);
});

test('Leafing keeps what closing keeps and starts the next outfit clean', () => {
    const flip = editor.slice(editor.indexOf('function flip(way)'), editor.indexOf('body.addEventListener(\'animationend\''));
    assert.ok(flip.indexOf('leave(next);') > -1 && flip.indexOf('leave(next);') < flip.indexOf('id = next'), 'the typed field and the new garment go to the outfit left behind');
    // An empty draft left behind is removed, and the redraw of that save already shows the next outfit: it must not close the window.
    assert.match(editor, /if \(next\) id = next;\n\s*save\(\);\n\s*return true;/);
    assert.match(flip, /id = next; back = false; undo = null; hint = ''; touched\.clear\(\);/);
    // A focused field gives its words to its own outfit before the id changes: the redraw would hand them to the next one.
    assert.ok(flip.indexOf('document.activeElement.blur()') > -1 && flip.indexOf('document.activeElement.blur()') < flip.indexOf('id = next'));
    // Not while the window is folded or under another one.
    assert.match(flip, /!onTop\(\)\) return;/);
    assert.match(editor, /if \(!leave\(\)\) view\?\.render\(\);/);
    // A job started before the window leafed on stays with its own outfit.
    assert.match(editor, /const was = id;\n\s*if \(await describe\(was, hint\) && replaced\.has\(was\) && was === id\)/);
    assert.match(editor, /const was = id; \/\/ the window may leaf on/);
});

test('The stroke in the window leafs outfits, the stroke of the wardrobe waits while the window is open', () => {
    assert.match(editor, /swipeTabs\(dialog, \{ inside: '\.spw-edit', turn: flip, ready: \(\) => Boolean\(view\) && view\.editor === mine && leafed\(\)\.length > 1 && onTop\(\) \}\)/);
    assert.match(source, /swipeTabs\(dialog, \{ inside: '\.spw-room,\.spv-host,\.spw-tabs', turn, ready: \(\) => Boolean\(view\) && roster\.length > 0 && !view\.editor/);
    // ← → in a field move the cursor.
    assert.match(editor, /event\.target\.closest\?\.\('input,textarea,select,\[contenteditable="true"\]/);
    // The same strokes as the tabs: not from the edge of the screen, not slow.
    assert.equal(strokeOf({ dx: -120, dy: 10, time: 200, from: 300, width: 390 }), 1);
    assert.equal(strokeOf({ dx: 120, dy: 10, time: 200, from: 10, width: 390 }), 0);
});
