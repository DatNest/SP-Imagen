import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { nailLook, paintCut, thingFigure } from '../paint-art.js';
import { cosmeticOf, shadesIn } from '../wardrobe-paint.js';

const N = (text, label = '') => nailLook({ slot: 'nails', label, text }), M = (text, label = '') => paintCut({ slot: 'makeup', label, text });
const names = look => look.designs.map(one => one.name).join(' '), tint = (look, name) => look.designs.find(one => one.name === name)?.tint;

test('The form of a nail is read in both languages', () => {
    const rows = { square: ['short square red nails', 'Квадратные ногти'], squoval: ['soft square nude nails', 'Мягкий квадрат'], round: ['short round pink nails', 'Круглые'], oval: ['oval nails', 'Овал', 'cherry nails'], almond: ['long almond-shaped nails', 'Миндаль', 'миндалевидные'], coffin: ['ballerina nails', 'coffin nails', 'Балерина'], stiletto: ['long pointed nails', 'black claws', 'Стилеты', 'острые когти'], slant: ['slanted lipstick shape nails', 'Скошенные'] };
    for (const [form, texts] of Object.entries(rows)) for (const text of texts) { assert.equal(N(text).form, form, text); assert.equal(N('', text).form, form, text); }
});

test('The length is read from the words, and otherwise the form has its own', () => {
    assert.ok(N('extra long coffin nails').long > N('long coffin nails').long); assert.ok(N('long coffin nails').long > N('coffin nails').long);
    assert.ok(N('short oval nails').long < N('oval nails').long); assert.equal(N('', 'Короткие').long, N('short nails').long); assert.equal(N('', 'Очень длинные').long, N('extra long nails').long);
});

test('The design and its own colour', () => {
    const rows = { 'almond navy nails with gold stars': 'star', 'red polka dot nails': 'dots', 'cat-eye nails': 'cateye', 'silver chrome nails': 'chrome', 'pink ombre nails': 'ombre', 'white marble nails': 'marble', 'nails with rhinestones': 'gem', 'black nails with gold leaf': 'foil', 'half-moon nails': 'halfmoon', 'nails with cherries': 'cherry', 'cherry nails': '', 'matte black nails': '', 'nude nails without glitter': '', 'nude nails, no rhinestones': '' };
    for (const [text, design] of Object.entries(rows)) assert.equal(names(N(text)), design, text);
    for (const [label, design] of Object.entries({ 'В горошек': 'dots', 'Кошачий глаз': 'cateye', 'Омбре': 'ombre', 'Нюд без страз': '', 'С бабочками': 'butterfly', 'Паутинка': 'web', 'Блёстки': 'glitter' })) assert.equal(names(N('', label)), design, label);
    const navy = N('almond navy nails with gold stars'); assert.equal(navy.shade, '#37589f'); assert.equal(tint(navy, 'star'), '#d0a240');
    assert.equal(tint(N('square nude nails with black stripes', 'stripes'), 'stripes'), '#26232a');
    // The gold belongs to the stars and not to the nail.
    assert.notEqual(N('almond nails with gold stars').shade, '#d0a240'); assert.notEqual(N('', 'Миндаль с золотыми звёздами').shade, '#d0a240');
    // A design is never of the colour of its nail: it would not be seen.
    for (const text of ['white polka dot nails', 'red nails with red hearts', 'gold nails with stripes', 'caramel leopard nails']) { const look = N(text); for (const one of look.designs) assert.notEqual(one.tint, look.shade, text); }
});

test('French: the named colour is at the tips', () => {
    const dark = '#26232a', nude = '#c99a80';
    assert.equal(tint(N('black French nails'), 'french'), dark); assert.notEqual(N('black French nails').shade, dark);
    assert.equal(N('nude nails with red French tips').shade, nude); assert.equal(tint(N('nude nails with red French tips'), 'french'), '#c0202f');
    assert.equal(N('nude French nails').shade, nude); assert.notEqual(tint(N('nude French nails'), 'french'), nude);
    const white = N('', 'Белый френч со стразами'); assert.equal(names(white), 'french gem'); assert.notEqual(white.shade, tint(white, 'french'));
});

test('A polish is a bottle, toenails are toenails', () => {
    assert.equal(N('red nail polish').bottle, true); assert.equal(N('', 'Красный лак').bottle, true); assert.equal(N('short red nails').bottle, false); assert.equal(N('almond nails with red polish').bottle, false);
    assert.equal(N('cherry red toenails').toes, true); assert.equal(N('cherry red toenails').bottle, false);
});

test('Cosmetics have their own drawings, and the kind of a thing stays as it was', () => {
    const rows = { 'matte brown lipstick': 'lips', 'liquid matte lipstick': 'liquidlips', 'mauve lip liner': 'lipliner', 'pink lip balm': 'balm', 'black winged eyeliner': 'liner', 'smudged brown kohl': 'kohl', 'graphic blue eyeliner': 'graphic', 'thick black mascara': 'lashes', 'long black false lashes': 'falselashes', 'brown brows brushed up with gel': 'browgel', 'rose gold eyeshadow': 'shadow', 'pink eyeshadow melting into lilac': 'duo', 'smoky grey eyeshadow': 'smoky', 'soft peach blush': 'cheeks', 'liquid coral blush': 'dropblush', 'warm bronzer': 'bronzer', 'champagne highlighter': 'highlighter', 'brown contour': 'contour', 'beige foundation': 'foundation', 'light concealer': 'concealer', 'gold glitter': 'glitter', 'silver rhinestones': 'gems', 'soft brown freckles': 'freckles', 'small black beauty mark': 'mole', 'red contact lenses': 'lens', 'red heart under the eye': 'mark:heart', 'silver star on the cheek': 'mark:star', 'black war paint stripes': 'warpaint', 'white face paint': 'paint' };
    for (const [text, cut] of Object.entries(rows)) assert.equal(M(text), cut, text);
    for (const [label, cut] of Object.entries({ 'Помада': 'lips', 'Жидкая помада': 'liquidlips', 'Карандаш для губ': 'lipliner', 'Тушь': 'lashes', 'Накладные ресницы': 'falselashes', 'Румяна': 'cheeks', 'Хайлайтер': 'highlighter', 'Веснушки': 'freckles', 'Родинка': 'mole', 'Дымчатые тени': 'smoky', 'Сердечко': 'mark:heart' })) assert.equal(M('', label), cut, label);
    assert.equal(cosmeticOf({ slot: 'makeup', text: 'liquid matte lipstick' }), 'lips'); assert.equal(cosmeticOf({ slot: 'makeup', text: 'champagne highlighter' }), 'cheeks');
});

test('Every shade of a text in its order', () => {
    assert.deepEqual(shadesIn('pink eyeshadow melting into lilac, then gold').map(one => one.colour), ['#e2809f', '#ab8fd0', '#d0a240']);
    assert.deepEqual(shadesIn('black cherry lipstick').map(one => one.colour), ['#8f1730']); assert.deepEqual(shadesIn(''), []); assert.deepEqual(shadesIn(null), []);
});

test('Nothing of the words of the player gets into the markup, and every drawing is whole', () => {
    const made = []; globalThis.document = { createElementNS: () => { const node = { attrs: {}, set: {}, setAttribute(key, value) { this.attrs[key] = value; }, style: { setProperty(key, value) { node.set[key] = value; } } }; made.push(node); return node; } };
    try {
        const bad = '"><img src=x onerror=alert(1)> evilword';
        const designs = 'french ombre aura marble cat-eye chrome holo foil leopard check stripes dots swirl web half-moon glitter pearls rhinestones hearts stars flowers butterflies bows snowflakes moon cherries drops flames leaves crosses';
        for (const form of ['square', 'squoval', 'round', 'oval', 'almond', 'coffin', 'stiletto', 'slanted']) for (const length of ['short', '', 'extra long']) thingFigure({ slot: 'nails', label: bad, text: length + ' ' + form + ' red nails with ' + designs + bad });
        for (const text of ['red toenails with ' + designs, 'red nail polish', '', bad]) thingFigure({ slot: 'nails', label: bad, text });
        for (const text of ['lipstick', 'eyeshadow', 'black kohl', 'red heart', 'black star', 'foundation', 'tattoo', 'lenses', '', bad]) for (const slot of ['makeup', 'hair']) thingFigure({ slot, label: bad, text });
        thingFigure({}); thingFigure({ slot: 'nails' }); thingFigure({ slot: 'makeup', text: null, label: null });
        for (const node of made) {
            assert.equal(typeof node.innerHTML, 'string'); assert.ok(node.innerHTML.length > 20); assert.doesNotMatch(node.innerHTML, /evilword|onerror|<img|NaN|undefined|Infinity/); assert.match(node.set['--shade'], /^#[0-9a-f]{6}$/);
            assert.equal((node.innerHTML.match(/<g[ >]/g) || []).length, (node.innerHTML.match(/<\/g>/g) || []).length);
        }
        // Two pictures on one page never share the names of their gradients.
        const ids = made.flatMap(node => [...node.innerHTML.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id)); assert.equal(new Set(ids).size, ids.length);
    } finally { delete globalThis.document; }
});

test('The rules of the drawings are in the styles', () => {
    const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8'), art = readFileSync(new URL('../paint-art.js', import.meta.url), 'utf8');
    for (const name of new Set([...art.matchAll(/class="([a-z -]+)"/g)].flatMap(([, all]) => all.split(' ')))) assert.ok(new RegExp('\\.' + name + '(?![\\w-])').test(css), name);
    assert.doesNotMatch(art, /stroke-dasharray|drop-shadow/);
});

test('A very long description of a manicure is drawn at once, «со» parts the nail from its stars', () => {
    const start = performance.now(); N('stars '.repeat(4000)); assert.ok(performance.now() - start < 1500);
    assert.notEqual(N('white nails with black stars', 'Белые со звёздами').designs.find(one => one.name === 'star').tint, N('red nails with stars').designs.find(one => one.name === 'star').tint);
});
