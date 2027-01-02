import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tryOnPrompt, withoutWeights } from '../wardrobe-closet.js';
import { mannequinPrompt } from '../wardrobe-collections.js';
import { DRAW_VIEWS, FRAME_WORDS, autoFrame, cardLook, eyeless, frameClothes, hairFrame, isDrawView } from '../draw-view.js';
import { hairLength } from '../wardrobe-paint.js';

const source = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

// A made-up card whose words are marked for the angles of «Ракурсы».
function card() {
    const parts = [
        ['green eyes', 'face', 'front'], ['freckles', 'face', 'front'], ['long red hair', 'hair', 'any'],
        ['dragon tattoo on back', 'upper', 'back'], ['slim waist', 'upper', 'front'],
        ['tattoo on thigh', 'legs', 'any'], ['long legs', 'legs', 'any'],
    ];
    let base = '';
    const ranges = [];
    for (const [text, region, view] of parts) {
        if (base) base += ', ';
        ranges.push({ start: base.length, end: base.length + text.length, text, region, view });
        base += text;
    }
    return { name: 'Test', subject: 'girl', base, appearanceRanges: ranges, appearanceSelections: {} };
}
const dress = { id: 'd', slot: 'full', text: 'red dress' };
const boots = { id: 'b', slot: 'shoes', text: 'black ankle boots' };
const draw = (pieces, more = {}) => tryOnPrompt({ entry: card(), outfit: { partial: false }, pieces, worn: true, ...more });
const person = prompt => prompt.split(' | ')[1];

test('Every «Ракурс» but «Авто» is a crop of «Кадр», with its words for the artist', () => {
    assert.deepEqual(DRAW_VIEWS.map(([frame]) => frame), ['', 'portrait', 'upper body', 'cowboy shot', 'full body']);
    for (const [frame] of DRAW_VIEWS.slice(1)) { assert.ok(isDrawView(frame)); assert.ok(FRAME_WORDS[frame].startsWith(frame)); }
    assert.equal(isDrawView(''), false);
    assert.equal(isDrawView('wide shot'), false);
    assert.equal(isDrawView('toString'), false);
});

test('«Авто» is as tall as the lowest thing: no shoes, no feet in the picture', () => {
    assert.equal(autoFrame([dress, boots]), 'full body');
    assert.equal(autoFrame([dress]), 'cowboy shot');
    assert.equal(autoFrame([{ slot: 'bottom', text: 'blue jeans' }, { slot: 'top', text: 'white blouse' }]), 'cowboy shot');
    assert.equal(autoFrame([{ slot: 'top', text: 'white blouse' }]), 'upper body');
    assert.equal(autoFrame([{ slot: 'acc', text: 'gold necklace' }]), 'upper body');
    assert.equal(autoFrame([{ slot: 'under', text: 'black stockings' }]), 'full body');
    assert.equal(autoFrame([{ slot: 'under', text: 'lace panties' }]), 'cowboy shot');
    assert.equal(autoFrame([{ slot: 'full', text: 'floor-length evening gown' }]), 'full body');
    // The words of the player are often Russian.
    assert.equal(autoFrame([{ slot: 'under', text: 'чёрные чулки' }]), 'full body');
    assert.equal(autoFrame([{ slot: 'full', text: 'платье в пол' }]), 'full body');
    assert.equal(autoFrame([{ slot: 'under', text: 'кружевные трусики' }]), 'cowboy shot');
    // A naked body is drawn whole, without the bottom from the hips.
    assert.equal(autoFrame([{ slot: 'top', text: 'white blouse' }], 'nude'), 'full body');
    assert.equal(autoFrame([{ slot: 'top', text: 'white blouse' }], 'bottomless'), 'cowboy shot');
    // Make-up alone keeps the old choice of tryOnPrompt.
    assert.equal(autoFrame([{ slot: 'makeup', text: 'red lipstick' }]), '');
    assert.equal(autoFrame([]), '');
    // A tattoo of an own category of the table is not clothes: alone it keeps the old choice, by its place.
    const ankle = { id: 't', slot: 'own_tattoos', text: 'small rose tattoo on the ankle' };
    assert.equal(autoFrame([ankle]), '');
    assert.equal(autoFrame([ankle, { slot: 'top', text: 'white blouse' }]), 'upper body');
    assert.match(draw([ankle], { view: autoFrame([ankle]) }), /full body/);
});

test('From the front the artist gets no tag of the back, from behind no tag of the face', () => {
    const front = person(draw([dress, boots], { view: 'full body' })), back = person(draw([dress, boots], { view: 'full body', behind: true }));
    assert.match(front, /freckles/); assert.match(front, /green eyes/); assert.doesNotMatch(front, /dragon tattoo/);
    assert.match(back, /dragon tattoo on back/); assert.doesNotMatch(back, /freckles|green eyes/);
    // Without a chosen view the whole figure takes the same tags.
    assert.doesNotMatch(person(draw([dress, boots])), /dragon tattoo/);
});

test('A closer crop leaves out the legs of the card and the shoes', () => {
    const waist = draw([dress, boots], { view: 'upper body' }), thighs = draw([dress, boots], { view: 'cowboy shot' });
    assert.ok(waist.startsWith('1girl, upper body, character showcase, solo, standalone, '));
    assert.doesNotMatch(person(waist), /long legs|tattoo on thigh|boots/);
    assert.match(person(waist), /red dress/);
    assert.ok(thighs.startsWith('1girl, cowboy shot, character showcase, solo, standalone, '));
    assert.doesNotMatch(person(thighs), /boots/);
    assert.match(person(thighs), /red dress/);
    assert.doesNotMatch(waist + thighs, /full body/);
});

test('A card without angles of its own keeps its whole description', () => {
    const plain = { name: 'Plain', subject: 'girl', base: 'green eyes, dragon tattoo on back, long legs' };
    assert.equal(cardLook(plain, 'portrait'), null);
    const prompt = tryOnPrompt({ entry: plain, outfit: { partial: false }, pieces: [dress], worn: true, view: 'upper body' });
    assert.match(person(prompt), /green eyes, dragon tattoo on back, long legs/);
});

test('Prose cards keep their sentences when only some of them are seen', () => {
    const text = ['She has green eyes.', 'A dragon tattoo covers her back.'];
    const base = text.join(' '), entry = { name: 'Prose', subject: 'girl', appearanceFormat: 'prose', base,
        appearanceRanges: [{ start: 0, end: text[0].length, text: text[0], region: 'face', view: 'front' }, { start: text[0].length + 1, end: base.length, text: text[1], region: 'upper', view: 'back' }], appearanceSelections: {} };
    assert.equal(cardLook(entry, 'portrait'), 'She has green eyes');
    assert.equal(cardLook(entry, 'upper body', true), 'A dragon tattoo covers her back');
});

test('Frames cut clothes only below them; the whole figure keeps everything', () => {
    assert.equal(frameClothes('red dress, black ankle boots', 'full body'), 'red dress, black ankle boots');
    assert.equal(frameClothes('red dress, black ankle boots', ''), 'red dress, black ankle boots');
    assert.doesNotMatch(frameClothes('red dress, black ankle boots', 'cowboy shot'), /boots/);
});

test('The mannequin is drawn closer only when asked, and its user template keeps its words', () => {
    const outfit = { partial: false, pieces: [dress, boots] };
    const whole = mannequinPrompt({ mannequin: null, outfit }), near = mannequinPrompt({ mannequin: null, outfit, view: 'cowboy shot' });
    assert.match(whole, /full body/); assert.match(whole, /boots/);
    assert.doesNotMatch(near, /full body/); assert.match(near, /cowboy shot, front view/); assert.doesNotMatch(near, /boots/);
    assert.equal(mannequinPrompt({ mannequin: null, outfit, view: 'full body' }), whole);
    assert.match(mannequinPrompt({ template: 'mannequin in a shop | {{clothes}}', mannequin: null, outfit, view: 'upper body' }), /^.*upper body, .*mannequin in a shop/);
});

test('Hair down to the tailbone is drawn whole, and the player may choose another crop', () => {
    const long = { id: 'h', slot: 'hair', text: 'loose hair down to the tailbone' };
    for (const words of ['loose hair down to the tailbone', 'hair past her bottom', 'long braid over her lower back', 'волосы до копчика', 'butt-length hair'])
        assert.equal(hairLength([{ slot: 'hair', text: words }], ''), 'floor', words);
    // "The bottom of the shoulder blades" is not the bottom.
    assert.notEqual(hairLength([{ slot: 'hair', text: 'hair reaching to the bottom of her shoulder blades' }], ''), 'floor');
    assert.equal(hairFrame('floor'), 'full body'); assert.equal(hairFrame('long'), 'upper body'); assert.equal(hairFrame(''), 'portrait');
    const auto = tryOnPrompt({ entry: card(), outfit: { partial: false }, pieces: [long] }), near = tryOnPrompt({ entry: card(), outfit: { partial: false }, pieces: [long], view: 'portrait' });
    assert.ok(auto.startsWith('solo, 1girl, full body, standing, '));
    assert.match(auto, /plain long trousers/);
    assert.ok(near.startsWith('solo, 1girl, portrait, close-up, '));
    assert.doesNotMatch(person(near), /long legs|tattoo on thigh|plain long trousers/);
    const bun = { id: 'u', slot: 'hair', text: 'high bun' };
    assert.ok(tryOnPrompt({ entry: { subject: 'girl', base: 'green eyes' }, outfit: { partial: false }, pieces: [bun] }).startsWith('solo, 1girl, portrait, close-up, '));
});

test('The hands go to the artist only where they are seen', () => {
    const bun = { id: 'u', slot: 'hair', text: 'high bun' }, floor = { id: 'f', slot: 'hair', text: 'loose hair down to the tailbone' };
    const lips = { id: 'm', slot: 'makeup', text: 'red lipstick' }, nails = { id: 'n', slot: 'nails', text: 'red glossy nails' };
    // A card without angles of its own: its words about the hands leave a portrait.
    const plain = { subject: 'girl', base: 'green eyes, short black hair, slender hands, long fingers, small old scar on left palm, slim build' };
    const say = (pieces, more = {}, entry = plain) => person(tryOnPrompt({ entry, outfit: { partial: false }, pieces, ...more }));
    assert.doesNotMatch(say([bun]), /hands|fingers|palm/);
    assert.match(say([bun]), /green eyes, black hair, slim build/);
    assert.match(say([floor]), /slender hands, long fingers, small old scar on left palm/);
    assert.match(say([bun], { view: 'upper body' }), /slender hands/);
    assert.doesNotMatch(say([lips], { worn: true }), /hands|palm/);
    // A manicure brings the words of the hands back, once, and no pose: the player decides, not the prompt.
    const raised = tryOnPrompt({ entry: plain, outfit: { partial: false }, pieces: [lips, nails], worn: true });
    assert.match(raised, /^solo, 1girl, portrait, close-up, looking at viewer/);
    assert.doesNotMatch(raised, /hand near face/);
    assert.equal(person(raised).match(/slender hands/g)?.length, 1);
    assert.match(person(raised), /small old scar on left palm/);
    // «Портрет» chosen by hand is the same.
    const chosen = tryOnPrompt({ entry: plain, outfit: { partial: false }, pieces: [lips, nails], worn: true, view: 'portrait' });
    assert.match(chosen, /^solo, 1girl, portrait, close-up, looking at viewer/);
    assert.match(person(chosen), /slender hands/);
    // A pedicure brings no hands.
    const toes = { id: 'p', slot: 'nails', text: 'red glossy toenails' };
    assert.doesNotMatch(person(tryOnPrompt({ entry: plain, outfit: { partial: false }, pieces: [lips, toes], worn: true, view: 'portrait' })), /hands|palm/);
    // A bracket or a weight around several tags stays closed when the hands leave it.
    const grouped = { subject: 'girl', base: 'short black hair, {green eyes, slender hands}, 1.3::scarred palms, long fingers::, (thin wrists:1.2), slim build' };
    assert.equal(person(tryOnPrompt({ entry: grouped, outfit: { partial: false }, pieces: [bun] })).split(', high bun')[0], 'girl, black hair, {green eyes}, slim build');
    assert.match(say([lips, nails], { worn: true }, grouped), /\{slender hands\}, 1\.3::scarred palms, long fingers::, \(thin wrists:1\.2\)/);
    // Russian words for the hands, but not «рукав» or a word that only holds the letters.
    const russian = { subject: 'girl', base: 'зелёные глаза, тонкие руки, шрам на ладони, структурные волосы, стройная' };
    assert.equal(say([bun], {}, russian).split(', high bun')[0], 'girl, зелёные глаза, структурные волосы, стройная');
    // A card with angles: «Только руки» speaks for the hands with a manicure; a portrait otherwise has none.
    const marked = (() => {
        const parts = [['green eyes', 'face'], ['black hair', 'hair'], ['slender hands', 'hands'], ['scar on left palm', 'hands'], ['slim waist', 'upper']];
        let base = ''; const ranges = [];
        for (const [text, region] of parts) { if (base) base += ', '; ranges.push({ start: base.length, end: base.length + text.length, text, region, view: 'any' }); base += text; }
        return { subject: 'girl', base, appearanceRanges: ranges, appearanceSelections: {} };
    })();
    assert.doesNotMatch(say([bun], {}, marked), /hands|palm/);
    assert.match(person(tryOnPrompt({ entry: marked, outfit: { partial: false }, pieces: [lips, nails], worn: true })), /slender hands, scar on left palm/);
    // Prose drops whole sentences about the hands.
    const prose = { subject: 'girl', appearanceFormat: 'prose', base: 'She has green eyes and short hair. Her hands are slender, with a scar on the left palm. She is slim.' };
    assert.doesNotMatch(say([bun], {}, prose), /hands|palm/);
    assert.match(say([bun], {}, prose), /She has green eyes\. She is slim/);
});

test('The windows pass the chosen crop on; the manicure has no person and no «Ракурс»', () => {
    const show = source('wardrobe-show.js'), window = source('wardrobe-window.js'), vanity = source('vanity-window.js');
    assert.match(show, /kit\.tryOn\(who, id, undefined, back, chosen\.without, frameNow\(\)\)/);
    assert.match(show, /drawMannequin\(id, who, undefined, back, chosen\.without, frameNow\(\)\)/);
    assert.match(show, /mannequinPrompt\(\{[^}]*view \}\)/);
    // «Ракурс» stands right above «Что рисовать».
    assert.ok(show.indexOf("pickBox.append(createViewPill(") < show.indexOf('if (chosen.all.length) thingList(pickBox, chosen);'));
    assert.match(window, /view: view \|\| autoFrame\(worn, bare\)/);
    assert.match(vanity, /if \(partOf\(look\) === 'hair'\) \{/);
    assert.match(vanity, /portrait\(person, look\.id, back, hairViews\.get\(hairView\(person, look\)\) \|\| auto\)/);
    // «Авто» of a hairstyle is drawn as the pill says, and only a hairstyle has one.
    assert.match(vanity, /const auto = partOf\(look\) === 'hair' \? hairFrame\(/);
    assert.doesNotMatch(vanity, /partOf\(look\) === 'nails'[^\n]*createViewPill/);
    assert.match(source('style.css'), /\.spi-wardrobe \.spw-view-list\[hidden\] \{ display:none; \}/);
});

test('Clothes are drawn straight, without a bent perspective, in every crop but a portrait', () => {
    const coat = [{ id: 'a', slot: 'outer', text: 'long black coat' }, { id: 'b', slot: 'shoes', text: 'black boots' }], entry = { name: 'Oren', base: 'short black hair', subject: 'boy' };
    const ask = more => tryOnPrompt({ entry, outfit: { partial: false }, pieces: coat, ...more });
    for (const view of ['', 'full body', 'cowboy shot', 'upper body']) for (const behind of [false, true]) {
        const said = ask({ view, behind });
        assert.ok(said.startsWith('1boy, ' + (view || 'full body') + ', character showcase, solo, standalone, '), view);
        assert.ok(said.includes('-3::foreshortening, dynamic camera angle, bird eye view, worm eye view, dramatic camera angle::'), view);
        assert.equal(said.includes('from behind'), behind);
    }
    assert.ok(!ask({ view: 'portrait' }).includes('foreshortening'));
    assert.ok(!tryOnPrompt({ entry, outfit: { partial: false }, pieces: [{ id: 'c', slot: 'makeup', text: 'red lipstick' }] }).includes('foreshortening'));
    // An artist that does not know the weights must not read the banned words as a wish.
    const plain = withoutWeights(ask({}));
    assert.match(plain, /eye level view, natural proportions, /); assert.doesNotMatch(plain, /::|bird eye|foreshortening|dramatic/);
});
test('Our own mannequin is seen straight too, a text of the player keeps the camera of the player', () => {
    const outfit = { pieces: [{ id: 'a', slot: 'full', text: 'green dress' }] };
    for (const back of [false, true]) { const said = mannequinPrompt({ outfit, back }); assert.match(said.split('|')[0], /-3::foreshortening, dynamic camera angle, bird eye view, worm eye view, dramatic camera angle:: $/); assert.match(said.split('|')[1], /green dress/); }
    assert.doesNotMatch(mannequinPrompt({ outfit, template: 'my doll from above | {{clothes}}' }), /foreshortening/);
});
test('A mannequin has no face, and only the face is forbidden; another artist reads plain words', () => {
    const said = mannequinPrompt({ outfit: { pieces: [{ id: 'a', slot: 'full', text: 'green dress' }] } });
    assert.ok(said.startsWith('-9::face::, one elegant ')); assert.doesNotMatch(said, /no humans|body, hands/);
    assert.ok(withoutWeights(said).startsWith('no humans, one elegant ')); assert.doesNotMatch(withoutWeights(said), /::/);
});
test('An angle that the player asks for in the backdrop is not forbidden', () => {
    const entry = { name: 'Oren', base: 'short black hair', subject: 'boy' }, pieces = [{ id: 'a', slot: 'outer', text: 'long black coat' }], ask = backdrop => tryOnPrompt({ entry, outfit: { partial: false }, pieces, backdrop, view: 'full body' });
    for (const said of ['city roof, view from above', 'stairs, low angle', 'plaza, bird\'s-eye view', 'hall, dutch_angle']) { assert.ok(!ask(said).includes('-3::'), said); assert.ok(!mannequinPrompt({ outfit: { pieces }, backdrop: said }).includes('-3::'), said); }
    for (const said of ['', 'snowy stone arch, cold blue light', 'light from the window above the bed']) assert.ok(ask(said).includes('-3::foreshortening'), said);
});

test('A backless dress shows the back the card describes: both angles once, in the order of the card', () => {
    const parts = ['green eyes', 'long black hair', 'scars on back', 'slim waist'];
    const base = parts.join(', '), at = [];
    let from = 0;
    for (const part of parts) { at.push([from, from + part.length]); from += part.length + 2; }
    const range = (index, region, view) => ({ start: at[index][0], end: at[index][1], text: parts[index], region, view });
    const entry = { name: 'Side', subject: 'girl', base, appearanceSelections: {},
        appearanceRanges: [range(0, 'face', 'front'), range(1, 'hair', 'any'), range(2, 'upper', 'back'), range(3, 'upper', 'front')] };
    assert.equal(cardLook(entry, 'upper body'), 'green eyes, long black hair, slim waist');
    assert.equal(cardLook(entry, 'upper body', true), 'long black hair, scars on back');
    assert.equal(cardLook(entry, 'upper body', 'both'), 'green eyes, long black hair, scars on back, slim waist', 'the hair both sides share is said once');
    assert.equal(cardLook({ name: 'Plain', base: 'scars on back' }, 'upper body', 'both'), null);
    assert.equal(eyeless('green eyes, long black hair, scars on back'), 'long black hair, scars on back');
});

test('Two angles whose words overlap are joined by the text of the card, not cut in the middle', () => {
    const base = 'freckles on shoulders and back, long hair';
    const front = { start: 0, end: 21, text: base.slice(0, 21), region: 'upper', view: 'front' };
    const back = { start: 12, end: 30, text: base.slice(12, 30), region: 'upper', view: 'back' };
    const hair = { start: 32, end: 41, text: 'long hair', region: 'hair', view: 'any' };
    const entry = { name: 'Overlap', subject: 'girl', base, appearanceSelections: {}, appearanceRanges: [front, back, hair] };
    assert.equal(cardLook(entry, 'upper body', 'both'), 'freckles on shoulders and back, long hair');
    assert.equal(eyeless(''), '');
    assert.equal(eyeless(null), '');
    assert.equal(eyeless('blue eyes, long hair with blue eyes, hair over eyes'), 'long hair with blue eyes, hair over eyes', 'only a tag of its own goes');
});
