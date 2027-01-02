import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closetPeople, defaultCloset, dressedPeople, ensureCloset, normalizeLook, normalizePiece, ownersOf, ownsOutfit, rememberEnglish, repairOutfits, setFace, untranslated } from '../wardrobe-closet.js';
import { framePaint, paintKind, paintOutfit, paintWords } from '../wardrobe-paint.js';
import { withNote, worded } from '../paint-note.js';
import { CHAT_MINIS, bagThings, changeThing, dropThing, findThing, keepThings, lostMinis, miniOf, miniPrompt, miniSpot, minisLeft, moveMini, normalizeMini, putThing, skinWords, thingKey, toneWords, oneOfEach } from '../vanity-bag.js';

const P = (id, text, label = text, extra = {}) => ({ id, slot: 'makeup', text, label, ...extra });
const FILE = name => '/user/images/sp-imagen-wardrobe/wear_' + name + '.jpeg';
const look = (id, owner, pieces, extra = {}) => normalizeLook({ id, owner, ownerName: owner && owner.replace('character_', ''), name: id, createdAt: { one: 1, two: 2 }[id] || 0, pieces, ...extra });
const closet = () => ({ ...defaultCloset(), looks: [look('one', 'character_eva', [P('a', 'blue eyeshadow', 'синие тени'), P('b', 'cherry lipstick', 'вишнёвая помада')]), look('two', 'character_lev', [P('c', 'Blue  eyeshadow', 'синие тени'), P('d', 'black mascara', 'тушь'), { id: 'n', slot: 'nails', text: 'red nails', label: 'лак' }])] });
const eva = { key: 'character_eva', name: 'Eva', aliases: [], role: 'character', active: true, inLibrary: true };
const lev = { key: 'character_lev', name: 'Lev', aliases: [], role: 'character', active: true, inLibrary: true };

test('The bag holds every thing of every look once, for everybody', () => {
    const things = bagThings(closet(), 'makeup');
    assert.deepEqual(things.map(thing => thing.key).sort(), ['makeup|black mascara', 'makeup|blue eyeshadow', 'makeup|cherry lipstick']);
    assert.deepEqual(findThing(closet(), 'makeup|blue eyeshadow').looks.map(one => one.id), ['one', 'two']);
    assert.ok(!things.some(thing => thing.piece.slot === 'nails'), 'a manicure is one whole');
});

test('A thing is put in by itself, once, and taken out without breaking looks', () => {
    const box = closet(), first = putThing(box, { slot: 'makeup', text: 'coral lipstick', label: 'коралловая' });
    assert.equal(first.fresh, true); assert.equal(putThing(box, { slot: 'makeup', text: 'Coral lipstick', label: 'другая' }).fresh, false); assert.equal(box.bag.length, 1);
    assert.equal(putThing(box, { slot: 'nails', text: 'red nails', label: 'лак' }), null); assert.equal(putThing(box, { slot: 'makeup', text: ' , ', label: '' }), null);
    const undo = dropThing(box, 'makeup|blue eyeshadow');
    assert.ok(!bagThings(box, 'makeup').some(thing => thing.key === 'makeup|blue eyeshadow')); assert.equal(box.looks[0].pieces.length, 2, 'the look keeps it');
    assert.equal(bagThings(box, 'makeup', true).length, 1); undo(); assert.equal(bagThings(box, 'makeup', true).length, 0);
    dropThing(box, first.key)(); assert.equal(box.bag.length, 1, 'a thing of its own comes back too');
});

test('What leaves the last look stays in the bag; what others have does not double', () => {
    const box = closet(), [gone] = box.looks.splice(0, 1);
    assert.deepEqual(keepThings(box, gone.pieces), ['makeup|cherry lipstick']);
    assert.equal(bagThings(box, 'makeup').length, 3);
});

test('Other words for a thing change it in every look', () => {
    const box = closet(), next = changeThing(box, 'makeup|blue eyeshadow', { label: 'морские тени', text: 'teal eyeshadow' });
    assert.equal(next, 'makeup|teal eyeshadow'); assert.deepEqual(box.looks.map(one => one.pieces[0].text), ['teal eyeshadow', 'teal eyeshadow']);
});

test('The bag survives a repair and a translation', () => {
    const state = { closet: { ...closet(), bag: [P('x', 'алая помада'), P('x', 'алая помада'), { id: 'z', slot: 'top', text: 'shirt' }, null], bagOff: ['makeup|алая помада', 5], minis: { 'makeup|a': { file: 'https://evil/x.png' }, 'makeup|b': { file: FILE('abcdef1'), tone: 'light-warm' } }, mini: { tone: 'green', model: 4 } } };
    const box = repairOutfits(ensureCloset(state));
    assert.equal(box.bag.length, 1); assert.deepEqual(box.bagOff, ['makeup|алая помада']); assert.deepEqual(Object.keys(box.minis), ['makeup|b']); assert.deepEqual(box.mini, normalizeMini());
    rememberEnglish(box, [['алая помада', 'scarlet lipstick']]);
    assert.equal(box.bag[0].text, 'scarlet lipstick'); assert.deepEqual(box.bagOff, ['makeup|scarlet lipstick']);
    assert.deepEqual(ensureCloset({ closet: { looks: [] } }).bag, [], 'an older wardrobe gets an empty bag');
});

test('A note belongs to one look: the artist gets the whole phrase, the bag the plain thing', () => {
    const box = closet(); box.looks[0].pieces[0].how = 'in the shape of an arrow'; box.looks[1].pieces[0].how = 'only on the outer corners';
    const worn = id => paintOutfit({ pieces: [] }, { makeup: id }, box.looks).pieces[0];
    assert.equal(worn('one').text, 'blue eyeshadow in the shape of an arrow'); assert.equal(worn('one').label, 'синие тени in the shape of an arrow'); assert.equal(worn('one').how, undefined);
    assert.equal(worn('two').text, 'Blue eyeshadow on only the outer corners');
    assert.equal(bagThings(box, 'makeup').filter(thing => /blue/i.test(thing.key)).length, 1); assert.equal(findThing(box, 'makeup|blue eyeshadow').piece.how, undefined);
    assert.equal(box.looks[0].pieces[0].text, 'blue eyeshadow', 'nothing stored has changed');
    const known = paintWords(box.looks.flatMap(one => one.pieces.map(worded)));
    assert.equal(framePaint('blue eyeshadow in the shape of an arrow', { view: 'face', words: known }), 'blue eyeshadow in the shape of an arrow');
    assert.match(framePaint('blue eyeshadow in the shape of an arrow', { view: 'full_front', sure: true, words: known }), /arrow/, 'the arrow is seen from afar as well');
});

test('The note stands next to the name and never hides it', () => {
    assert.equal(withNote('matte blue eyeshadow with soft edges', 'in the shape of an arrow'), 'matte blue eyeshadow in the shape of an arrow with soft edges');
    for (const how of ['shaped like an arrow', 'like an arrow', 'arrow-shaped', 'drawn as an arrow', 'blended to the brows', 'silver edge', 'with a silver edge', 'up to the brows', 'as a thin line', 'without shimmer', 'tiny stars', 'only on the lid', 'smudged'])
        for (const text of ['blue eyeshadow', 'glossy berry lipstick with a dark outline', 'black eyeliner softly smudged along the lash line']) {
            const out = withNote(text, how); assert.equal(paintKind(out), 'makeup', out); assert.ok(out.length > text.length, out);
        }
    assert.equal(withNote('синие тени', 'в форме стрелы'), 'синие тени в форме стрелы');
    assert.equal(withNote('blue eyeshadow with shimmer', 'в форме стрелы'), 'blue eyeshadow в форме стрелы with shimmer');
    const plain = P('a', 'blue eyeshadow'); assert.equal(worded(plain), plain); assert.equal(worded({ ...plain, brief: '', how: 'x' }).brief, '');
    assert.equal(normalizePiece({ slot: 'makeup', text: 'blue eyeshadow', how: 'в форме стрелы, с блёстками' }).how, 'в форме стрелы и с блёстками');
    assert.equal(normalizePiece({ slot: 'nails', text: 'red nails', how: 'x' }).how, undefined);
});

test('A Russian note is translated once, with its thing, and is not forgotten among hundreds of phrases', () => {
    const box = closet(); box.looks[0].pieces[0].how = 'в форме стрелы';
    const chosen = setFace({}, eva, { makeup: 'one' }, 0), dressed = () => dressedPeople({ closet: box, people: [eva], everyone: true, story: { chat: [], paint: chosen } });
    const [phrase] = untranslated(dressed(), box.words); assert.equal(phrase, 'blue eyeshadow в форме стрелы');
    rememberEnglish(box, [[phrase, 'blue eyeshadow shaped like an arrow']]);
    for (let n = 0; n < 400; n++) rememberEnglish(box, [['фраза ' + n, 'phrase ' + n]]);
    ensureCloset({ closet: box });
    assert.equal(box.words[phrase], 'blue eyeshadow in the shape of an arrow'); assert.ok(Object.keys(box.words).length <= 301);
    assert.deepEqual(untranslated(dressed(), box.words), []); assert.equal(box.looks[0].pieces[0].text, 'blue eyeshadow');
});

test('One look belongs to several people', () => {
    const both = look('one', 'character_eva', [P('a', 'peach blush')], { shared: [{ key: 'character_lev', name: 'Lev' }, { key: 'character_eva' }, { key: 5 }, null] });
    assert.deepEqual(ownersOf(both).map(one => one.key), ['character_eva', 'character_lev']); assert.ok(ownsOutfit(eva, both) && ownsOutfit(lev, both));
    assert.ok(!ownsOutfit({ key: 'x', name: 'Ada', aliases: [] }, both)); assert.equal(normalizeLook({ id: 'q', shared: both.shared, pieces: [] }).shared, undefined, 'a common one is everybody\'s');
    assert.deepEqual(closetPeople({ outfits: [both] }).map(one => one.key), ['character_eva', 'character_lev'], 'nobody of the owners is lost');
});

test('A miniature shows one place and never a whole face', () => {
    const spots = [['blue eyeshadow', 'eye'], ['black mascara', 'eye'], ['cherry lipstick', 'lips'], ['nude lip liner', 'lips'], ['clear lip gloss', 'lips'], ['peach blush', 'cheek'], ['champagne highlighter on the tip of the nose', 'nose'], ['champagne highlighter on the cheekbones and the nose', 'cheek'], ['soft brown brows', 'brow'], ['tiny beauty mark under the left eye', 'eye'], ['black face paint with a small patch on the tip of the nose', 'nose'], ['silver face gems', 'cheek']];
    for (const [text, spot] of spots) { assert.equal(miniSpot(P('a', text)), spot, text); const { prompt } = miniPrompt(P('a', text), 'fair light skin'); assert.ok(prompt.includes(text) && prompt.includes('fair light skin') && !/\bface focus|portrait|full body/.test(prompt), prompt); assert.equal(prompt.split('|').length, 2); }
    assert.match(miniPrompt(P('a', 'black mascara'), '').prompt, /one open eye/);
    const own = text => ({ id: 'a', slot: 'own_tattoo1', text });
    assert.equal(miniSpot(own('small moon tattoo on the left forearm')), 'arm'); assert.equal(miniSpot(own('black feathered wings')), 'thing'); assert.match(miniPrompt(own('black feathered wings'), 'x').prompt, /^no humans/);
});

test('One tone for all; the skin of a chat has pictures of its own', () => {
    const box = closet(), vars = { [CHAT_MINIS]: { skin: 'grey', files: {} } }, blue = P('a', 'blue eyeshadow'), key = thingKey(blue);
    box.minis[key] = { file: FILE('common1'), tone: 'light-neutral' };
    assert.deepEqual(miniOf(box, {}, blue), { file: FILE('common1'), stale: false, chat: false });
    box.mini = normalizeMini({ tone: 'deep', under: 'warm' }); assert.equal(miniOf(box, {}, blue).stale, true, 'it stays, and says that the tone was another one'); assert.match(toneWords(box.mini), /very dark.*warm/);
    const things = bagThings(box, 'makeup');
    assert.deepEqual([minisLeft(box, {}, things).missing.length, minisLeft(box, {}, things).stale.length], [2, 1]); assert.equal(minisLeft(box, vars, things).missing.length, 3);
    vars[CHAT_MINIS].files[key] = { file: FILE('chat001'), skin: 'grey' };
    assert.equal(miniOf(box, vars, blue).file, FILE('chat001')); assert.equal(miniOf(box, {}, blue).file, FILE('common1'), 'other chats do not see it');
    assert.equal(skinWords('grey'), 'grey skin'); assert.equal(skinWords('blue skin with | freckles'), 'blue skin with freckles');
});

test('A picture goes with its thing and is deleted only when the thing is nowhere', () => {
    const box = closet(), from = 'makeup|cherry lipstick', to = changeThing(box, from, { text: 'dark cherry lipstick' }); box.minis[from] = { file: FILE('cherry1'), tone: 'light-neutral' };
    moveMini(box, {}, from, to); assert.deepEqual(box.minis[to], { file: FILE('cherry1'), tone: '' }); assert.deepEqual(lostMinis(box), []);
    dropThing(box, to); assert.deepEqual(lostMinis(box), [], 'hidden in the bag, still worn in a look');
    box.looks.shift(); assert.deepEqual(lostMinis(box), [FILE('cherry1')]); assert.deepEqual(box.minis, {});
});

test('Pictures are drawn one by one, and the window keeps its settings', () => {
    const view = readFileSync(new URL('../vanity-bag-view.js', import.meta.url), 'utf8'), index = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(view, /while \(queue\.length\)/); assert.doesNotMatch(view, /Promise\.all\(/); assert.match(index, /const \{spImagenMini:mini,(?:[\w:]+,)*\.\.\.rest\}=config/);
});

test('What the live check has caught stays fixed', () => {
    const view = readFileSync(new URL('../vanity-bag-view.js', import.meta.url), 'utf8'), table = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), room = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    // A note is translated in the common list, not in the look: every portrait has to look there.
    assert.match(table, /const english = look => englishPieces\(look\.pieces\.map\(worded\), closet\(\)\.words\)/); assert.match(table, /tryOnPrompt\(\{[^\n]*pieces: english\(look\)/);
    assert.match(room, /told = \(\) => englishPieces\(pick\(\), closet\(\)\.words\)/); assert.match(room, /tryOnPrompt\(\{ entry, outfit, pieces: told\(\)/);
    // A thing whose Russian words had been translated before was skipped by the queue.
    assert.match(view, /if \(findThing\(closet\(\), raw\)\) moveMini\(closet\(\), table\.vars\(\), raw, changeThing\(closet\(\), raw, \{ text: said, same: true \}\), true\)/);
});

test('Ready looks and the mirror are two screens', () => {
    const table = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), part = (from, to) => table.slice(table.indexOf(from), table.indexOf(to));
    const ready = part('function drawInside(', 'function drawMaking('), making = part('function drawMaking(', 'const toTop = ');
    assert.ok(ready.length > 100 && making.length > 100);
    assert.doesNotMatch(ready, /bag\.draw/, 'no cosmetics among the ready looks'); assert.match(making, /bag\.draw\(table, look\)/); assert.match(making, /drawOpened\(opened, look\)/);
    // Nothing is created until the first thing is chosen, and an emptied one does not stay on the shelf.
    assert.doesNotMatch(part('function sitDown(', 'function standUp('), /create\(/); assert.match(part('function sweepDraft(', 'const unnamed ='), /look\.pieces\.length \|\| look\.photo \|\| look\.wish \|\| pinnedTo\(look\)\.length/);
    assert.match(table, /closed: \(\) => \{ undo = null; orphans = null; bag\.leave\(\); standUp\(\); \}/);
});

test('What the review has found stays fixed', () => {
    // A thing picked for a new look keeps its place in the bag.
    const box = closet(), order = () => bagThings(box, 'makeup').map(thing => thing.key), before = order();
    box.looks.push(look('three', 'character_eva', [P('z', 'cherry lipstick', 'вишнёвая помада')], { createdAt: 99 })); assert.deepEqual(order(), before);
    // Translated: the miniature goes along, common and of this chat, and is not called outdated. The short words stay.
    const ru = closet(), vars = { [CHAT_MINIS]: { skin: 'grey', files: {} } }; ru.looks[0].pieces.push(P('r', 'алая помада', 'алая', { brief: '' }));
    const from = 'makeup|алая помада', to = 'makeup|scarlet lipstick'; ru.minis[from] = { file: FILE('ruby01'), tone: 'light-neutral' }; vars[CHAT_MINIS].files[from] = { file: FILE('chat01'), skin: 'grey' };
    assert.equal(rememberEnglish(ru, [['алая помада', 'scarlet lipstick']], vars), true);
    assert.deepEqual(ru.minis, { [to]: { file: FILE('ruby01'), tone: 'light-neutral' } }); assert.deepEqual(miniOf(ru, vars, { slot: 'makeup', text: 'scarlet lipstick' }), { file: FILE('chat01'), stale: false, chat: true });
    assert.equal(rememberEnglish(ru, [['алая помада', 'scarlet lipstick']], vars), false);
    const next = changeThing(ru, to, { text: 'deep scarlet lipstick', same: true }); assert.equal(findThing(ru, next).piece.brief, ''); changeThing(ru, next, { text: 'plum lipstick' }); assert.equal(findThing(ru, 'makeup|plum lipstick').piece.brief, undefined);
    // A file that is not ours is never shown.
    vars[CHAT_MINIS].files[to] = { file: 'https://example.com/a.png', skin: 'grey' }; assert.equal(miniOf(ru, vars, { slot: 'makeup', text: 'scarlet lipstick' }).file, FILE('ruby01'));
    // A note in English to a thing of an own category.
    assert.equal(withNote('round glasses', 'cracked', 'own_glasses1'), 'round glasses cracked');
    const table = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), room = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    assert.match(table, /Object\.keys\(look\.tryOns\)\.length/); assert.match(table, /bag\.leave\(\); sweepDraft\(\); bare = making/); assert.match(table, /if \(chosen === look\.id && !bare\) part = partOf\(look\)/);
    assert.match(room, /putAway\(\); vanity\.closed\(\)/); assert.match(room, /russianWords\(\{ pieces: englishPieces\(\(painted\(id\)/);
});

test('An English note joins the thing as a phrase', () => {
    const with_ = how => withNote('blue eyeshadow', how);
    assert.equal(with_('without shimmer'), 'blue eyeshadow without shimmer'); assert.equal(with_('as a thin line'), 'blue eyeshadow in the shape of a thin line');
    assert.equal(with_('to the temples'), 'blue eyeshadow to the temples'); assert.equal(with_('not on the lower lid'), 'blue eyeshadow with nothing on the lower lid'); assert.equal(with_('no shimmer'), 'blue eyeshadow without shimmer');
    assert.equal(with_('matte'), 'matte blue eyeshadow'); assert.equal(with_('slightly darker'), 'slightly darker blue eyeshadow'); assert.equal(with_('tiny stars'), 'blue eyeshadow with tiny stars'); assert.equal(with_('glitter'), 'blue eyeshadow with glitter');
    for (const how of ['without shimmer', 'as a thin line', 'to the temples', 'matte', 'darker', 'like flames']) assert.equal(paintKind(with_(how)), 'makeup', how);
});

test('A thing changed into words that are there already is one thing', () => {
    const box = closet(); box.looks[0].pieces = [P('a', 'blue eyeshadow'), P('b', 'teal eyeshadow'), P('c', 'red lipstick')];
    assert.equal(changeThing(box, 'makeup|teal eyeshadow', { text: 'blue eyeshadow' }), 'makeup|blue eyeshadow');
    assert.deepEqual(box.looks[0].pieces.map(piece => piece.text), ['blue eyeshadow', 'red lipstick']);
    // Two notes are two different things on the face.
    box.looks[0].pieces = [{ ...P('a', 'blue eyeshadow'), how: 'on the lower lid' }, { ...P('b', 'teal eyeshadow'), how: 'on the upper lid' }];
    changeThing(box, 'makeup|teal eyeshadow', { text: 'blue eyeshadow' }); assert.equal(box.looks[0].pieces.length, 2);
    box.looks[0].pieces = [P('a', 'blue eyeshadow'), P('b', 'teal eyeshadow')]; box.bagOff = ['makeup|blue eyeshadow'];
    changeThing(box, 'makeup|teal eyeshadow', { text: 'blue eyeshadow' }); assert.deepEqual(box.bagOff, [], 'what was visible stays visible');
});

test('What the second look at the table has found stays fixed', () => {
    const view = readFileSync(new URL('../vanity-bag-view.js', import.meta.url), 'utf8'), table = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8');
    // The style and the model of the bag are chosen in the common window now, and a redraw is not a choice there either.
    assert.match(view, /kit\.miniStyles\.line\(inside, 'bag', \{ always: true \}\)/); const styles = readFileSync(new URL('../mini-styles-window.js', import.meta.url), 'utf8');
    for (const part of ['style', 'model']) assert.ok(styles.includes("node.value === miniPin(closet(), kind)." + part + ") return;"), part + ': a redraw is not a choice');
    assert.match(view, /return left \? 'left' : 'late';/); assert.match(view, /raw !== key && run\.made\.has\(/);
    assert.match(table, /'Убрать и их', \(\) => askDelete\(/); assert.match(table, /keepThings\(closet\(\), former\.filter\(/);
});

test('Words of a neighbour typed in one look leave one thing there', () => {
    const one = look('one', 'character_eva', [P('a', 'blue eyeshadow'), P('b', 'blue eyeshadow'), P('c', 'red lipstick')]);
    assert.equal(oneOfEach(one, 'makeup|blue eyeshadow'), true); assert.deepEqual(one.pieces.map(piece => piece.id), ['a', 'c']); assert.equal(oneOfEach(one, 'makeup|blue eyeshadow'), false);
    const two = look('two', '', [P('a', 'blue eyeshadow'), { ...P('b', 'blue eyeshadow'), how: 'on the lower lid' }]);
    assert.equal(oneOfEach(two, 'makeup|blue eyeshadow'), true); assert.deepEqual(two.pieces.map(piece => piece.id), ['b'], 'the one with a note stays');
});
