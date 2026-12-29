import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenByLoose, looseCover, withoutHiddenFigure } from '../loose-fit.js';
import { tryOnPrompt } from '../wardrobe-closet.js';
import { coverPrompt } from '../wardrobe-collections.js';
import { insertVisibleAppearance } from '../appearance-visibility.js';

const BASE = 'adult woman, green eyes, very long black hair reaching waist, long neck, slender build, hourglass figure, {medium breasts}, {{very thin waist}}, wide hips, long slender legs, 1.2::thick thighs::, 164 cm tall';
const card = { name: 'Тест', subject: 'girl', base: BASE };
const piece = (slot, text) => ({ id: slot + ':' + text, slot, label: 'вещь', text });
const figure = text => String(text).split('|').pop().split(/[,;]/).map(tag => tag.trim()).filter(tag => /waist|hips|hourglass|legs|thighs|breasts/i.test(tag) && !/hair/i.test(tag));

test('a loose top covers the waist, loose long trousers the legs', () => {
    assert.deepEqual(looseCover([piece('top', 'grey oversized hoodie'), piece('bottom', 'black leggings')]), { top: true, bottom: false });
    assert.deepEqual(looseCover([piece('top', 'white tank top'), piece('bottom', 'baggy jeans')]), { top: false, bottom: true });
    assert.deepEqual(looseCover([piece('outer', 'oversized puffer jacket')]), { top: true, bottom: false });
    assert.deepEqual(looseCover([piece('full', 'baggy denim overalls')]), { top: true, bottom: true });
    assert.deepEqual(looseCover([piece('full', 'oversized t-shirt dress')]), { top: true, bottom: false });
});

test('loose clothes that show the figure cover nothing', () => {
    // Cropped, tucked or belted: the waist is seen. Baggy shorts leave the legs bare.
    assert.deepEqual(looseCover([piece('top', 'oversized cropped hoodie')]), { top: false, bottom: false });
    assert.deepEqual(looseCover([piece('top', 'oversized shirt tucked into jeans')]), { top: false, bottom: false });
    assert.deepEqual(looseCover([piece('outer', 'oversized jacket'), piece('top', 'white crop top')]), { top: false, bottom: false });
    assert.deepEqual(looseCover([piece('bottom', 'baggy cargo shorts')]), { top: false, bottom: false });
    assert.deepEqual(looseCover([piece('top', 'black turtleneck sweater'), piece('bottom', 'long black skirt')]), { top: false, bottom: false });
    // Shoes, hair and accessories are no clothes of the figure.
    assert.deepEqual(looseCover([piece('shoes', 'oversized sneakers'), piece('acc', 'loose belt')]), { top: false, bottom: false });
});

test('the words of a prompt: the clothes are found by their names, a bare «oversized» belongs to the clothes before it', () => {
    assert.deepEqual(looseCover('oversized black hoodie, baggy jeans, sitting'), { top: true, bottom: true });
    assert.deepEqual(looseCover('black hoodie, oversized, skinny jeans'), { top: true, bottom: false });
    assert.deepEqual(looseCover('blue jeans, baggy'), { top: false, bottom: true });
    assert.deepEqual(looseCover('oversized clothes'), { top: true, bottom: true });
    assert.deepEqual(looseCover('loose hair, tight black dress'), { top: false, bottom: false });
    assert.deepEqual(looseCover('white shirt, loose tie'), { top: false, bottom: false });
    assert.deepEqual(looseCover('white crop top, oversized jacket, baggy jeans'), { top: false, bottom: true });
    assert.deepEqual(looseCover('мешковатое худи, свободные штаны'), { top: true, bottom: true });
});

test('only the words of the figure leave, hair stays even when it reaches the waist', () => {
    const top = { top: true, bottom: false }, bottom = { top: false, bottom: true };
    assert.equal(hiddenByLoose('very long black hair reaching waist', top), false);
    assert.equal(hiddenByLoose('waist-length hair', top), false);
    assert.equal(hiddenByLoose('{{very thin waist}}', top), true);
    assert.equal(hiddenByLoose('long slender legs', top), false);
    assert.equal(hiddenByLoose('long slender legs', bottom), true);
    assert.equal(hiddenByLoose('wide hips', bottom), true);
    assert.equal(hiddenByLoose('{medium breasts}', top), true);
    assert.equal(withoutHiddenFigure(BASE, top), 'adult woman, green eyes, very long black hair reaching waist, long neck, slender build, long slender legs, 1.2::thick thighs::, 164 cm tall');
    assert.equal(withoutHiddenFigure(BASE, bottom), 'adult woman, green eyes, very long black hair reaching waist, long neck, slender build, hourglass figure, {medium breasts}, {{very thin waist}}, 164 cm tall');
});

test('nothing loose, prose or nothing hidden: the words come back to the letter', () => {
    const odd = 'adult woman ,  green eyes,slender build';
    assert.equal(withoutHiddenFigure(odd, { top: true, bottom: true }), odd);
    assert.equal(withoutHiddenFigure(BASE, { top: false, bottom: false }), BASE);
    const prose = 'She has an hourglass figure and a very thin waist.';
    assert.equal(withoutHiddenFigure(prose, { top: true, bottom: true }, { prose: true }), prose);
    // A group in brackets with a comma inside speaks of more than the figure: it stays whole.
    assert.equal(withoutHiddenFigure('{thin waist, long neck}, green eyes', { top: true, bottom: false }), '{thin waist, long neck}, green eyes');
});

test('the wardrobe: the try-on and the cover of a collection leave out the figure under loose clothes', () => {
    const loose = [piece('top', 'oversized grey hoodie'), piece('bottom', 'loose grey sweatpants')];
    assert.deepEqual(figure(tryOnPrompt({ entry: card, outfit: { pieces: loose }, pieces: loose, worn: true })), []);
    assert.deepEqual(figure(tryOnPrompt({ entry: card, outfit: { pieces: loose }, pieces: loose, worn: true, view: 'upper body' })), []);
    const leggings = [piece('top', 'oversized grey hoodie'), piece('bottom', 'black leggings')];
    assert.deepEqual(figure(tryOnPrompt({ entry: card, outfit: { pieces: leggings }, pieces: leggings, worn: true })), ['long slender legs', '1.2::thick thighs::']);
    const fitted = [piece('top', 'black turtleneck sweater'), piece('bottom', 'long black skirt')];
    assert.deepEqual(figure(tryOnPrompt({ entry: card, outfit: { pieces: fitted }, pieces: fitted, worn: true })), ['hourglass figure', '{medium breasts}', '{{very thin waist}}', 'wide hips', 'long slender legs', '1.2::thick thighs::']);
    assert.deepEqual(figure(coverPrompt({ entry: card, outfit: { pieces: loose } })), []);
    assert.equal(coverPrompt({ entry: card, outfit: { pieces: loose } }).includes('very long black hair reaching waist'), true);
});

test('the chat: the clothes after the marker of the person decide, another person is not touched', () => {
    const records = new Map([
        ['a', { base: BASE, name: 'Первая', ranges: [], selections: {}, appearanceFormat: 'tags' }],
        ['b', { base: 'adult woman, wide hips, very thin waist', name: 'Вторая', ranges: [], selections: {}, appearanceFormat: 'tags' }],
    ]);
    const out = insertVisibleAppearance('two girls | girl, Первая, [[NESS_VIS:a:full_front]], oversized black hoodie, baggy jeans | girl, Вторая, [[NESS_VIS:b:full_front]], tight red dress', records);
    const [, first, second] = out.split('|');
    assert.deepEqual(figure(first), []);
    assert.equal(first.includes('very long black hair reaching waist'), true);
    assert.deepEqual(figure(second), ['wide hips', 'very thin waist']);
    // The chosen tags of an angle are filtered the same way.
    const start = BASE.indexOf('{{very thin waist}}'), hair = BASE.indexOf('very long black hair reaching waist');
    const chosen = new Map([['a', { base: BASE, name: 'Первая', ranges: [], appearanceFormat: 'tags', selections: { upper_front: [
        { start: hair, end: hair + 35, text: 'very long black hair reaching waist' },
        { start, end: start + 19, text: '{{very thin waist}}' },
    ] } }]]);
    const upper = insertVisibleAppearance('| girl, [[NESS_VIS:a:upper_front]], oversized hoodie', chosen);
    assert.equal(upper.includes('very thin waist'), false);
    assert.equal(upper.includes('very long black hair reaching waist'), true);
    assert.equal(insertVisibleAppearance('| girl, [[NESS_VIS:a:upper_front]], white blouse', chosen).includes('{{very thin waist}}'), true);
});

test('the chest leaves under a loose top too, and stays under a fitted one or with loose trousers alone', () => {
    const top = { top: true, bottom: false }, bottom = { top: false, bottom: true };
    for (const tag of ['{medium breasts}', 'large breasts', 'small bust', 'flat chest', 'deep cleavage', 'broad muscular chest']) assert.equal(hiddenByLoose(tag, top), true, tag);
    assert.equal(hiddenByLoose('{medium breasts}', bottom), false);
    assert.equal(hiddenByLoose('chest-length hair', top), false);
});

test('details of the clothes do not make them fitted: tight cuffs, hands tucked into pockets', () => {
    assert.deepEqual(looseCover([piece('top', 'oversized hoodie with tight cuffs')]), { top: true, bottom: false });
    assert.deepEqual(looseCover('oversized grey hoodie, hands tucked into the pockets'), { top: true, bottom: false });
    assert.deepEqual(looseCover('hands tucked in pockets of an oversized hoodie'), { top: true, bottom: false });
    assert.deepEqual(looseCover([piece('top', 'tight black hoodie')]), { top: false, bottom: false });
    assert.deepEqual(looseCover([piece('top', 'oversized shirt, front tucked')]), { top: false, bottom: false });
    // A free hand is not a loose jacket.
    assert.deepEqual(looseCover('свободной рукой держит куртку'), { top: false, bottom: false });
    assert.deepEqual(looseCover('широкие джинсы'), { top: false, bottom: true });
});

test('the chat: clothes before the marker count, a person written without a marker gets the same', () => {
    const records = new Map([['a', { base: BASE + ',', name: 'Первая', ranges: [], selections: {}, appearanceFormat: 'tags' }]]);
    // A hoodie alone: the waist and the chest leave, the legs stay.
    const before = insertVisibleAppearance('| girl, oversized hoodie, [[NESS_VIS:a:full_front]], sitting', records);
    assert.deepEqual(figure(before), ['long slender legs', '1.2::thick thighs::']);
    // The director forgot the marker: the card is put after the name, without the figure under the loose clothes and without «undefined».
    const lost = insertVisibleAppearance('scene | girl, Первая, oversized black hoodie, baggy jeans', records);
    assert.equal(lost.includes('undefined'), false);
    assert.equal(lost.includes('green eyes'), true);
    assert.deepEqual(figure(lost), []);
    const dressed = insertVisibleAppearance('scene | girl, Первая, white blouse', records);
    assert.equal(dressed.includes('undefined'), false);
    assert.equal(dressed.includes('{{very thin waist}}'), true);
});

test('a loose word away from the clothes, or about the hair, covers nothing', () => {
    assert.deepEqual(looseCover('wearing a black tuxedo jacket over a white dress shirt with an untied black bow tie hanging loose around his open collar'), { top: false, bottom: false });
    assert.deepEqual(looseCover('thick black hair in a messy top bun with loose wavy strands framing her face'), { top: false, bottom: false });
    assert.deepEqual(looseCover('wearing an unbuttoned dark coat over a stretched oversized black knit sweater with long sleeves'), { top: true, bottom: false });
    assert.deepEqual(looseCover('white shirt worn loose over grey jeans'), { top: true, bottom: false });
    assert.deepEqual(looseCover('black hoodie two sizes too big'), { top: true, bottom: false });
    // Cropped hair opens no midriff.
    assert.deepEqual(looseCover('close-cropped black hair, oversized grey hoodie'), { top: true, bottom: false });
    assert.deepEqual(looseCover([piece('top', 'grey hoodie, oversized fit')]), { top: true, bottom: false });
});

test('colours with «and» stay with their clothes, other clothes in between take the loose word', () => {
    assert.deepEqual(looseCover('oversized black and white striped hoodie'), { top: true, bottom: false });
    assert.deepEqual(looseCover('oversized hoodie and fitted jeans'), { top: true, bottom: false });
    assert.deepEqual(looseCover('baggy shorts and a tee'), { top: false, bottom: false });
});

test('a loose top worn open shows the figure under it, an open collar does not', () => {
    assert.deepEqual(looseCover('open oversized cardigan over a tight tank top, jeans'), { top: false, bottom: false });
    assert.deepEqual(looseCover('oversized hoodie unzipped, sports bra, leggings'), { top: false, bottom: false });
    assert.deepEqual(looseCover('oversized jacket draped over shoulders, bodycon dress'), { top: false, bottom: false });
    assert.deepEqual(looseCover('свободная рубашка нараспашку, топ'), { top: false, bottom: false });
    assert.deepEqual(looseCover('unzipped hoodie, oversized'), { top: false, bottom: false });
    assert.deepEqual(looseCover('open oversized cardigan over an oversized t-shirt'), { top: true, bottom: false });
    assert.deepEqual(looseCover('oversized open-collar shirt'), { top: true, bottom: false });
    assert.deepEqual(looseCover([piece('outer', 'open oversized cardigan'), piece('top', 'fitted tank top')]), { top: false, bottom: false });
    assert.deepEqual(looseCover([piece('outer', 'oversized cardigan'), piece('top', 'fitted tank top')]), { top: true, bottom: false });
});
