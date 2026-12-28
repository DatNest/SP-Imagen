// The colour of a collection, the things of one drawing, the folded rows of chips.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { collectionHues } from '../wardrobe-closet.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const some = (count, owner = 'mira', mark = 'c') => Array.from({ length: count }, (_, n) => ({ id: mark + '-' + n * 7919, owner }));

test('Collections of one person differ in colour while there are free colours', () => {
    for (const mark of ['c', 'x', 'зима']) {
        const hues = [...collectionHues(some(12, 'mira', mark)).values()];
        assert.equal(new Set(hues).size, 12, mark);
        const few = [...collectionHues(some(4, 'mira', mark)).values()];
        for (const a of few) for (const b of few) if (a !== b) { const gap = Math.abs(a - b); assert.ok(Math.min(gap, 360 - gap) > 30, mark + ': ' + few); }
    }
    assert.equal(collectionHues(some(100)).size, 100, 'more collections than colours is not an error');
    assert.equal(collectionHues([]).size, 0);
});

test('A new collection and a stranger do not repaint the old ones, a common one differs from everybody', () => {
    const mine = some(6), before = collectionHues(mine);
    const after = collectionHues([...mine, ...some(5, 'lev', 'l'), { id: 'new', owner: 'mira' }]);
    for (const { id } of mine) assert.equal(after.get(id), before.get(id));
    const shared = collectionHues([...some(5, 'mira'), ...some(5, 'lev', 'l'), { id: 'common', owner: '' }]);
    assert.ok(![...some(5, 'mira'), ...some(5, 'lev', 'l')].some(({ id }) => shared.get(id) === shared.get('common')));
});

test('One colour everywhere: hangers, the rail, the cover, the page and the editor take it from the same place', () => {
    const show = read('wardrobe-show.js'), view = read('wardrobe-window.js');
    assert.equal((show + view).match(/setProperty\('--spw-hue'/g).length, 1, 'only dye() paints');
    for (const part of [/dye\(el\('b', 'spw-home'/, /dye\(headline\(more/, /dye\(el\('small', 'spw-home', '', copy\)/, /dye\(pill, other\.id\)/]) assert.match(show, part);
    assert.match(view, /show\.pills\(card, outfit, homes\)/); assert.match(view, /show\.dye\(chip, item\.id\)/);
});

test('What is left out of a drawing goes to the artist as left out, and the outfit itself is not touched', () => {
    const show = read('wardrobe-show.js'), view = read('wardrobe-window.js');
    assert.match(show, /kit\.tryOn\(who, id, undefined, back, chosen\.without, frameNow\(\)\) : drawMannequin\(id, who, undefined, back, chosen\.without, frameNow\(\)\)/);
    assert.match(view, /pieces\.filter\(piece => !\(without \|\| off\)\.has\(piece\.id\)\)/, 'without a choice the chat decides, as before');
    assert.ok(show.includes("outfit: id, off, ...(mini ? { mini } : {}) }, onStep)"), 'the photo of the clothes knows about it too');
    assert.match(show, /pick\.off === off \? pick\.drawn : !off/, 'a thing taken off in the chat later is a newer word');
    const list = show.slice(show.indexOf('function thingList'), show.indexOf('const turnTo'));
    assert.ok(list.length > 200 && !/kit\.save|saveState|\.pieces = /.test(list));
});

test('A long row of chips never hides what is chosen', () => {
    const view = read('wardrobe-window.js');
    assert.match(view, /chips\.length <= FEW\) return/); assert.match(view, /FEW = 3/);
    assert.match(view, /getAttribute\('aria-pressed'\) === 'true'\) touched\.add\(chip\.dataset\.key\)/); assert.match(view, /const keep = open \|\| stays\(chip\) \|\| room-- > 0/);
    assert.match(read('style.css'), /\.spw-btn\[hidden\] \{ display:none; \}/);
});

test('things left out of one picture never leave anybody undressed', async () => {
    const { needsPlain, undressed, youngWear } = await import('../wardrobe-paint.js');
    const { lessThings, mannequinFor } = await import('../wardrobe-collections.js');
    const { tryOnPrompt } = await import('../wardrobe-closet.js');
    const thing = (id, slot, text) => ({ id, slot, text, label: text }), dress = thing('d', 'full', 'long green dress'), shoes = thing('s', 'shoes', 'black shoes'), socks = thing('k', 'under', 'white socks'), bra = thing('b', 'under', 'black lace bra');
    assert.equal(undressed([dress, shoes], [shoes]), true); assert.equal(undressed([dress, shoes], [dress]), false);
    assert.equal(undressed([shoes], [shoes]), false, 'an outfit of shoes alone was never dressed');
    assert.equal(needsPlain([dress, shoes, socks], [shoes, socks]), true); assert.equal(needsPlain([dress, bra], [bra]), false);
    const card = { name: 'M', subject: 'girl', base: 'brown hair' }, said = more => tryOnPrompt({ entry: card, outfit: { partial: false }, pieces: [shoes], worn: true, ...more });
    assert.match(said({ plain: true }), /black shoes, plain white t-shirt, plain knee-length shorts/); assert.doesNotMatch(said({}), /t-shirt/);
    // Somebody young: no underwear alone, whether it was unticked, taken off in the chat or is the whole outfit.
    assert.deepEqual(youngWear([bra, shoes]), { pieces: [shoes], plain: true }); assert.deepEqual(youngWear([bra]), { pieces: [], plain: true }); assert.deepEqual(youngWear([dress, bra]), { pieces: [dress, bra], plain: false });
    assert.match(said({ pieces: [], plain: true }), /brown hair, plain white t-shirt, plain knee-length shorts/);
    assert.match(said({ pieces: [], plain: true, behind: true }), /from behind/);
    const look = { figure: 'female', age: 'child', colour: 'ivory', material: 'matte' }, outfit = { pieces: [dress, shoes] };
    assert.equal(mannequinFor(look, lessThings(outfit, new Set())).age, 'child'); assert.equal(mannequinFor(look, lessThings(outfit, new Set(['d']))).age, 'adult');
    assert.equal(outfit.pieces.length, 2, 'the outfit itself is left alone');
});

test('a photo of clothes none of which are drawn is not sent', async () => {
    const { planReferences } = await import('../image-references.js');
    const outfit = { id: 'o', photo: 'a.png', partial: false, pieces: [{ id: 'd', slot: 'full', text: 'green dress' }, { id: 's', slot: 'shoes', text: 'black shoes' }] };
    const plan = off => planReferences({ looks: [{ name: 'Mira', names: ['Mira'], outfit: 'o', off }], outfits: [outfit], people: [], pictured: ['Mira'], options: { sendPhotos: true }, limit: 4 });
    const count = off => { const made = plan(off); return (Array.isArray(made) ? made : made.plan).length; };
    assert.equal(count(['d']), 1); assert.equal(count(['d', 's']), 0);
});

test('only what is drawn is translated, and the chosen style has a frame on any theme', async () => {
    const { readFileSync } = await import('node:fs'), read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    assert.match(read('wardrobe-window.js'), /outfitInEnglish\(id, signal, wanted = \(\) => true\)/);
    assert.match(read('wardrobe-show.js'), /kit\.inEnglish\(id, signal, piece => !isPaint\(piece\) && !without\.has\(piece\.id\)\)/);
    // A theme may paint every button itself: the tint alone is lost then.
    assert.match(read('style.css'), /\.spi-quick-style-option\[aria-pressed=true\] \{ outline:2px solid var\(--st-accent\)!important/);
});
