import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roughPieces } from '../wardrobe-import.js';
import { guessSlot } from '../wardrobe-story.js';
import { parseVisionOutfit } from '../wardrobe-vision.js';
import { onlyFace, tryOnPrompt } from '../wardrobe-closet.js';
import { hairColour } from '../wardrobe-hair.js';
import { planReferences, referenceInstruction } from '../image-references.js';
import { CODE_PROMPT_DEFAULTS } from '../code-prompts.js';

const cut = text => roughPieces(text).map(piece => [piece.slot, piece.text]);

test('Words of doubt and rare garments do not send a thing to the accessories', () => {
    for (const [slot, texts] of Object.entries({
        top: ['washed black or charcoal-gray T-shirt', 'silk pajama top', 'grey sweatshirt', 'чёрный топ', 'серая толстовка'],
        bottom: ['plaid pajama pants', 'boot-cut jeans', 'black sweatpants', 'пижамные штаны'],
        full: ['silk pajamas', 'pajama set with a shirt and shorts', 'dress without sleeves', 'yellow sundress', 'пижама', 'платье без рукавов'],
        acc: ['leather belt', 'silver necklace', 'стопка книг'], shoes: ['ankle boots'],
    })) for (const text of texts) assert.equal(guessSlot(text), slot, text);
});

test('A category the model names in its own words is understood, one from the list is trusted', () => {
    const slot = (asked, en) => parseVisionOutfit(JSON.stringify({ items: [{ slot: asked, en, ru: 'вещь' }] })).pieces[0].slot;
    for (const [asked, en, want] of [['shirt', 'oversized washed black T-shirt', 'top'], ['pants', 'loose plaid pajama pants', 'bottom'], ['tops', 'thing', 'top'], ['Dress', 'red slip', 'full'], ['one piece', 'thing', 'full'], ['footwear', 'thing', 'shoes'],
        ['hat', 'straw hat', 'head'], ['', 'denim jacket', 'outer'], ['accessories', 'thin silver chain', 'acc'], ['acc', 'leather belt', 'acc'], ['top', 'long dress', 'top'], ['constructor', 'odd thing', 'acc'], ['lipstick', 'glossy berry lipstick', 'makeup']]) assert.equal(slot(asked, en), want, asked + ' / ' + en);
});

test('A sentence about a garment stays with this garment, the impression alone is not a thing', () => {
    const story = 'Cozy, casual loungewear outfit with a soft grunge vibe. The top is an oversized black or grey T-shirt. On the front is a large graphic of a small fox, surrounded by tiny stars, with the word “Hello” across the chest. The bottoms are loose plaid pajama pants. They have a drawstring waist. On the left wrist is a silver watch. She also wears black-rimmed glasses.';
    const [shirt, pants, watch, glasses, ...rest] = roughPieces(story);
    assert.deepEqual([shirt.slot, pants.slot, watch.slot, glasses.slot, rest.length], ['top', 'bottom', 'acc', 'acc', 0]);
    assert.equal(shirt.text, 'oversized black or grey T-shirt with a large graphic of a small fox surrounded by tiny stars with the word “Hello” across the chest on the front');
    assert.equal(shirt.label, 'oversized black or grey T-shirt', 'the name for the chat stays short');
    assert.doesNotMatch(shirt.text, /,/, 'a comma would cut the thing in two');
    assert.deepEqual([pants.text, watch.text, glasses.text], ['loose plaid pajama pants with a drawstring waist', 'silver watch on the left wrist', 'black-rimmed glasses']);
    assert.deepEqual(cut('A black leather jacket. It has silver zippers. It is worn over a white T-shirt. The sleeves are rolled up.'), [['outer', 'black leather jacket with silver zippers'], ['top', 'white T-shirt with sleeves rolled up']]);
    assert.deepEqual(cut('Чёрная футболка. На груди принт с лисой, вокруг звёзды. Синие джинсы.'), [['top', 'Чёрная футболка и на груди принт с лисой и вокруг звёзды'], ['bottom', 'Синие джинсы']]);
    assert.deepEqual(cut('A red dress. A black bag. On the front is a gold buckle.'), [['full', 'red dress'], ['acc', 'black bag with a gold buckle on the front']]);
});

test('More words about a thing find that very thing', () => {
    assert.deepEqual(cut('The character wears a grey hoodie and blue jeans. The hoodie has a white logo. The jeans are ripped at the knees.'), [['top', 'grey hoodie with a white logo'], ['bottom', 'blue jeans ripped at the knees']]);
    assert.deepEqual(cut('A white shirt. Black jeans. A leather belt. The sleeves are rolled up.'), [['top', 'white shirt with sleeves rolled up'], ['bottom', 'Black jeans'], ['acc', 'leather belt']], 'a belt has no sleeves');
    assert.deepEqual(cut('- Top: white shirt\n- Sleeves: rolled up\n- Bottom: black skirt'), [['top', 'white shirt with sleeves rolled up'], ['bottom', 'black skirt']]);
    assert.deepEqual(cut('A long black dress. It has a pleated skirt and long sleeves. The skirt is slit on the left side.'), [['full', 'long black dress with a pleated skirt and long sleeves and skirt is slit on the left side']]);
    assert.deepEqual(cut('A red coat with a belt. The belt is black.'), [['outer', 'red coat with a belt and belt is black']]);
    // One more thing stays one more thing.
    assert.deepEqual(cut('A black dress. There is a silver necklace around the neck. On the shoulders is a red shawl. The dress is worn over white leggings.').map(piece => piece[0]), ['full', 'acc', 'acc', 'bottom']);
    assert.deepEqual(cut('A red skirt. It comes with a white blouse.'), [['bottom', 'red skirt'], ['top', 'white blouse']]);
    assert.deepEqual(cut('The sleeves are long.'), [['acc', 'sleeves are long']]);
});

test('What is not there is not a thing', () => {
    for (const [text, slot] of [['no shirt', 'acc'], ['без рубашки', 'acc'], ['skirt with no top', 'bottom'], ['юбка без пояса', 'bottom'], ['no-sleeve shirt', 'top'], ['blouse not tucked in', 'top']]) assert.equal(guessSlot(text), slot, text);
});

test('Nothing is lost where the words are about more than the mood', () => {
    assert.deepEqual(cut('Cozy vibe.').map(piece => piece[1]), ['Cozy vibe'], 'there is nothing else to keep');
    assert.equal(cut('Black leather outfit with a biker vibe. White boots.').length, 2);
    assert.deepEqual(cut('On the front is a large print.'), [['acc', 'On the front is a large print']], 'no garment before it');
    const long = 'A coat. ' + 'It has a wide hem, long. '.repeat(3000), start = Date.now(), [coat] = roughPieces(long);
    assert.equal(coat.text.match(/wide hem/g).length, 3000); assert.ok(Date.now() - start < 1500);
});

test('Make-up alone is drawn as a face and nothing below it', () => {
    const lips = { slot: 'makeup', text: 'glossy berry lipstick' }, eyes = { slot: 'makeup', text: 'smoky eyeshadow with blurred edges' }, nails = { slot: 'nails', text: 'red nails' };
    const base = 'adult woman, 170 cm tall, slim build, long wavy dark brown hair, green eyes, freckles, tattoo on left arm', draw = (pieces, entry = { subject: 'girl', base }) => tryOnPrompt({ entry, outfit: { partial: false }, pieces, near: true });
    const said = draw([lips, eyes]);
    assert.match(said, /extreme close-up of the face, only the face in the frame/); assert.match(said, /wavy dark brown hair, green eyes, freckles, glossy berry lipstick, smoky eyeshadow with blurred edges$/);
    assert.doesNotMatch(said, /shirt|portrait|\btall\b|build|tattoo|\blong\b|shoulders|neck/);
    const card = 'silver hair, blue eyes, strong shoulders', range = text => ({ start: card.indexOf(text), end: card.indexOf(text) + text.length, text, region: 'face', view: 'any' });
    assert.match(draw([lips], { subject: 'girl', base: card, appearanceRanges: [range('blue eyes')] }), /\| girl, blue eyes, silver hair, glossy/, 'the view of the library, and the colour of the hair on top');
    assert.match(draw([lips], { subject: 'girl', base: '1.2::freckles, tall::, red hair' }), /1\.2::freckles, tall::, red hair/, 'a weight is not torn');
    assert.match(draw([lips], { subject: 'girl', base: 'long_black_hair, large_breasts, wide_hips, blue_eyes' }), /\| girl, black hair, blue_eyes, glossy/, 'tags with underscores');
    assert.match(draw([lips], { subject: 'girl', base: 'Her hair is auburn and reaches her waist.' }), /\| girl, Her hair is auburn, glossy/);
    assert.match(tryOnPrompt({ entry: { subject: 'girl', base }, outfit: { partial: false }, pieces: [lips] }), /portrait, close-up[\s\S]*t-shirt/, 'a person of the wardrobe without clothes is still drawn dressed');
    assert.match(draw([lips], null), /\| other, glossy berry lipstick$/);
    // Hands, a neck and shoulders need a wider picture, clothes the whole figure.
    for (const more of [nails, { slot: 'makeup', text: 'gold glitter on the collarbones' }, { slot: 'makeup', text: 'glitter down the neck' }]) { assert.equal(onlyFace([lips, more]), false); assert.match(draw([lips, more]), /portrait, close-up[\s\S]*t-shirt/); }
    assert.match(draw([lips, { slot: 'top', text: 'black top' }]), /full body/); assert.equal(onlyFace([]), false);
    assert.deepEqual(['blue eyes and brown hair', 'black_hair', 'long ash blonde wavy hair', 'black and white hair', 'black shirt, tied hair', ''].map(hairColour), ['brown hair', 'black hair', 'ash blonde hair', 'black and white hair', '', '']);
    const told = near => referenceInstruction(planReferences({ looks: [{ name: 'Mira', names: ['Mira'], outfit: '', off: [], ...near }], outfits: [], people: [{ name: 'Mira', names: ['Mira'], portrait: 'data:image/png;base64,AAAA' }], pictured: ['Mira'], options: { sendPortraits: true, sendPhotos: true }, limit: 3 }));
    assert.match(told({ near: true }), /shows only the face from very near/); assert.doesNotMatch(told({ near: true }), /build/); assert.match(told({}), /Keep the face, hair and build/);
    const vanity = readFileSync(new URL('../vanity-window.js', import.meta.url), 'utf8'), index = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(vanity, /near = onlyFace\(english\(look\)\)[\s\S]*near \? '1:1' : undefined/); assert.match(index, /ratio='2:3'\)=>\(await generateImage\(\{prompt[^,]*,aspect_ratio:ratio/);
});

test('Descriptions are asked for in few exact words, without losing a detail', () => {
    for (const key of ['wardrobe_photo', 'wardrobe_back', 'makeup_photo', 'makeup_words', 'nails_photo', 'nails_words', 'hair_photo', 'hair_words', 'shelf_photo', 'shelf_words']) {
        assert.equal(/Shorten the wording and never the list of details/.test(CODE_PROMPT_DEFAULTS[key]), !key.startsWith('nails'), key + ': a manicure is the only thing told by its main details'); assert.equal(CODE_PROMPT_DEFAULTS[key].split('HOW TO WORD IT').length, 2, key);
        assert.equal(/before the name of the thing/.test(CODE_PROMPT_DEFAULTS[key]), key.startsWith('wardrobe'), key);
    }
});
