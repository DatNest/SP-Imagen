// Lines the director has written into the descriptions are printed, not drawn as gibberish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gatherLooseBubbles, takeBalloons } from '../loose-bubbles.js';
import { parseExperimentalDirector } from '../experimental-director.js';
import { splitPrompt, removePerson, scenePieces } from '../prompt-areas.js';

const page = (extra = {}) => ({
    schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: '2 panels, dim room, moonlight', borders: 'one thin slanted seam',
    scene: 'Vertical page of two unequal panels; Panel 1: Focus frame, waist-up view of Mira on the right before the sink, glancing down, small white comic speech bubble to the left of her head with crisp black Russian text reading "Тихо, оба."; '
        + 'Panel 2: Main frame, low shot, on the left Oren in snow leopard form sits in the moonlight, on the right Bo squeezes between the legs of Mira and glares at Oren, a small sharp-edged white comic thought bubble above Bo with crisp black Russian text reading "Попробуй только сунься.", in the upper corner sits a small chibi version of Oren seething, accompanied by a white cloud-shaped comic thought bubble with trailing dots rising from the leopard and crisp black Russian text reading "Я не проиграю... Этому обрубку?!"',
    bubbles: [], lettering: [],
    characters: [
        { subject: 'girl', name: 'Mira', appearance: 'red hair', wardrobe: 'black hoodie', action: 'Panel 1: Focus frame, looking down, speaking dryly with a small white comic speech bubble reading "Тихо, оба."; Panel 2: Main frame, legs only, still' },
        { subject: 'other', name: 'Oren', appearance: 'snow leopard', wardrobe: '', action: 'Panel 2: Main frame, on the left, glaring right at Bo' },
        { subject: 'cat', name: 'Bo', appearance: 'black lynx', wardrobe: '', action: 'Panel 2: Main frame, squeezing between the calves, ears forward, a small white comic thought bubble above his head reading "Попробуй только сунься."' },
        { subject: 'boy', name: 'chibi version of Oren', appearance: 'chibi, blonde hair', wardrobe: 'black suit', action: 'Panel 2: upper corner, puffed cheeks, glaring at Bo, white cloud-shaped comic thought bubble beside him reading "Я не проиграю... Этому обрубку?!"' },
    ], ...extra,
});
const run = (data, options = {}) => parseExperimentalDirector(JSON.stringify(data), { kind: 'comic', includeText: true, ...options });

test('Lines written into the scene are printed from Text:, each one once in the descriptions', () => {
    const { config: { prompt }, unprinted } = run(page());
    assert.match(prompt, /\n\nText: Тихо, оба\.\n\nПопробуй только сунься\.\n\nЯ не проиграю\.\.\. Этому обрубку\?!$/);
    assert.match(prompt, /; text, speech bubble, thought bubble; /); assert.deepEqual(unprinted, []);
    for (const words of ['Тихо, оба.', 'Попробуй только сунься.', 'Я не проиграю... Этому обрубку?!']) assert.equal(prompt.split(words).length - 1, 2, words);
    assert.match(prompt, /Speech bubble 1: In panel 1, small white comic speech bubble to the left of her head, tail to Mira, saying "Тихо, оба\."/);
    assert.match(prompt, /Speech bubble 2: [^;]*tail to Bo, saying/); assert.match(prompt, /Speech bubble 3: [^;]*tail to chibi version of Oren, saying/);
    const people = prompt.slice(prompt.indexOf('| girl'), prompt.indexOf('\n\nText:'));
    assert.doesNotMatch(people, /[А-я"]/); assert.match(people, /speaking dryly, speaking, speech bubble; Panel 2/);
    assert.match(people, /ears forward, thinking, thought bubble/); assert.doesNotMatch(people, /cat, Bo[^|]*speaking/);
    assert.doesNotMatch(prompt, /,\s*[,;]|;\s*;|reading|Russian text/);
});
test('What already stands in bubbles is not printed twice, and signs stay where they are', () => {
    const data = page({ bubbles: [{ panel: 1, speaker: 'Mira', design: 'round balloon', words: 'Тихо, оба.' }] }), { prompt } = run(data).config;
    assert.equal(prompt.split('\n\nText: ')[1].split('\n\n').length, 3); assert.match(prompt, /round balloon, tail to Mira/);
    const sign = page({ scene: 'Page; Panel 1: shop, a wooden sign reading "Coffee"; Panel 2: street', characters: [{ subject: 'girl', name: 'Mira', appearance: '', wardrobe: '', action: 'Panel 1: reading a note saying "Later"' }] });
    assert.equal(gatherLooseBubbles(sign).moved, 0); assert.equal(gatherLooseBubbles(sign).data, sign);
});
test('Without text the balloons leave the descriptions, the limits of the player are kept and told', () => {
    const silent = run(page(), { includeText: false }).config.prompt; assert.doesNotMatch(silent, /[А-я]|bubble|Text:/);
    const short = run(page(), { maxLines: 2, maxWords: 7 }); assert.deepEqual(short.unprinted, ['Я не проиграю... Этому обрубку?!']);
    assert.doesNotMatch(short.config.prompt, /обрубку/);
});
test('Odd descriptions: quotes of every kind, two lines in one balloon, a panel of a balloon alone', () => {
    assert.deepEqual(takeBalloons('Panel 1: speech bubble reading «Да»; Panel 2: hands').found.map(x => [x.panel, x.words]), [[1, 'Да']]);
    assert.match(takeBalloons('Panel 1: speech bubble reading «Да»; Panel 2: hands').text, /^Panel 1: speech bubble; Panel 2: hands$/);
    assert.equal(takeBalloons('Mira, a small, round, white speech bubble saying “Hi” above her, night').text, 'Mira, night');
    assert.equal(takeBalloons('Mira, a speech bubble with "One" and "Two", night').found[0].words, 'One Two');
    assert.equal(takeBalloons('Panel 1: a speech bubble reading "Hi", Mira at the window').text, 'Panel 1: Mira at the window');
    for (const value of ['', null, undefined, 'no quotes', 'balloon floats over the town', '"', 'speech bubble "']) assert.equal(takeBalloons(value).text, String(value || ''));
    for (const odd of [null, {}, { characters: [] }, { characters: [null], scene: 'x' }, { characters: [{}], scene: 5 }]) assert.equal(gatherLooseBubbles(odd).moved, 0);
});
test('Quotes of every kind, a line without quotes, a balloon of signs alone', () => {
    const words = value => takeBalloons(value).found.map(item => item.words);
    assert.deepEqual(words("Mira's face, a speech bubble near Oren's head reading 'Don't, оба.', night"), ["Don't, оба."]);
    assert.deepEqual(words('a speech bubble reading "Он сказал «да»", night'), ['Он сказал «да»']);
    assert.deepEqual(words('a speech bubble saying „Тихо“, night'), ['Тихо']);
    const bare = takeBalloons('Panel 1: Mira, a white speech bubble reading Тихо, оба., soft light; Panel 2: hands'); assert.deepEqual(bare.found[0].words, 'Тихо, оба.');
    assert.equal(bare.text, 'Panel 1: Mira, soft light; Panel 2: hands');
    assert.deepEqual(words('Mira, a speech bubble reading "?!"'), ['?!']);
    assert.match(run(page({ scene: 'Page; Panel 1: Mira, a speech bubble reading "?!"; Panel 2: hands' })).config.prompt, /Text: \?!/);
    assert.deepEqual(words('a speech bubble above the open book reading "Да"'), ['Да']);
    assert.deepEqual(words('an empty speech bubble above, he holds a sign reading "Bar"'), []);
    assert.equal(takeBalloons('a speech bubble reading "Да" with Mira glancing away').text.includes('with Mira glancing away'), true);
    assert.equal(takeBalloons("Mira's hand near Oren's cup").text, "Mira's hand near Oren's cup");
});
test('A short line is not lost inside a longer one, and the scene knows the panel better', () => {
    const data = page({ bubbles: [{ panel: 1, speaker: 'Mira', design: 'round', words: 'Вода холодная.' }], scene: 'Page; Panel 1: Mira, a speech bubble reading "Да."; Panel 2: hands' });
    data.characters = [{ ...data.characters[0], action: 'Panel 4: a speech bubble reading "Да."' }];
    const moved = gatherLooseBubbles(data).data.bubbles; assert.deepEqual(moved.map(x => [x.panel, x.words]), [[1, 'Вода холодная.'], [1, 'Да.']]);
    const numbered = page({ scene: 'Page; Panel 1: Mira, Speech bubble 1: white balloon, saying "Да."; Panel 2: hands' }); assert.match(run(numbered).config.prompt, /Speech bubble 1: In panel 1, white balloon, tail to Mira, saying "Да\."/);
});
test('A thought goes away together with its owner and its mark', () => {
    const { prompt } = run(page()).config, i = splitPrompt(prompt).people.findIndex(person => person.name === 'Bo'), next = removePerson(prompt, i);
    const text = typeof next === 'string' ? next : next.text; assert.doesNotMatch(text, /Попробуй/); assert.match(text, /Тихо, оба/);
    assert.equal(scenePieces(prompt).filter(piece => piece.kind === 'tags').length, 1);
});
