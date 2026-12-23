// The finished prompt by areas: nothing may be lost, moved or left behind by accident.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExperimentalDirector } from '../experimental-director.js';
import { validateImagePromptLayout } from '../image-prompt.js';
import { splitPrompt, scenePieces, personPieces, cutPiece, replacePrinted, removePerson, mentions, sceneRequest, applyScene } from '../prompt-areas.js';

const slots = {
    schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'single illustration, wide shot', scene: 'snowy bridge at dusk; lanterns glow, Mira leans to Oren', borders: '',
    characters: [
        { subject: 'girl', name: 'Mira', appearance: 'brown hair, green eyes', wardrobe: 'red coat; white scarf', action: 'smiling, source#hug' },
        { subject: 'boy', name: 'Oren', appearance: 'grey eyes', wardrobe: 'black jacket', action: 'surprised, target#hug' },
        { subject: 'girl', name: 'Tess', appearance: 'short hair', wardrobe: 'blue dress', action: 'waving' },
    ], bubbles: [], lettering: [],
};
const build = (extra = {}, kind = 'snapshot') => parseExperimentalDirector(JSON.stringify({ ...slots, ...extra }), { kind, includeText: true });
const known = { opening: slots.opening, borders: '' };
const words = (text, piece) => text.slice(piece.from, piece.to);

test('Every area is found and nothing between them is hidden', () => {
    const text = build().config.prompt, parts = splitPrompt(text);
    assert.deepEqual(parts.people.map(person => [person.subject, person.name]), [['girl', 'Mira'], ['boy', 'Oren'], ['girl', 'Tess']]);
    assert.equal(parts.printed, null);
    assert.equal(text.slice(parts.base.from, parts.base.to) + parts.people.map(person => text.slice(person.from, person.to)).join(''), text);
    assert.deepEqual(scenePieces(text, known).map(piece => [piece.kind, words(text, piece)]), [
        ['opening', '1boy, 2girls, single illustration, wide shot'], ['scene', 'snowy bridge at dusk; lanterns glow, Mira leans to Oren']]);
    const pieces = personPieces(text, parts.people[0], { preset: 'head', view: 'brown hair, green eyes', wear: 'red coat; white scarf' });
    assert.deepEqual(pieces.map(piece => [piece.kind, words(text, piece)]), [['view', 'brown hair, green eyes'], ['wear', 'red coat; white scarf'], ['action', 'smiling, source#hug']]);
});

test('An older picture gets the camera view from the library, an unknown one is not guessed', () => {
    const text = build().config.prompt, person = splitPrompt(text).people[0];
    const [view] = personPieces(text, person, {}, { face: 'green eyes', head: 'brown hair, green eyes', full_front: 'brown hair, green eyes, long legs' });
    assert.equal(view.preset, 'head'); assert.equal(words(text, view), 'brown hair, green eyes');
    assert.deepEqual(personPieces(text, person, {}, { face: 'blue eyes' }).map(piece => piece.kind), ['whole']);
    assert.deepEqual(personPieces(text, person, { wear: 'red coat; white scarf' }).map(piece => piece.kind), ['looks', 'wear', 'action']);
    assert.equal(personPieces(text, person, { preset: 'full_front', view: 'brown hair, green eyes' }, { head: 'brown hair, green eyes' })[0].preset, 'full_front', 'the remembered view wins over the same words of another one');
});

test('A character leaves with the head count and the shared action', () => {
    const text = removePerson(build().config.prompt, 1);
    assert.match(text, /^2girls, single illustration/); assert.doesNotMatch(text, /1boy|black jacket|#hug/);
    assert.match(text, /\| girl, Mira, .*smiling \| girl, Tess/);
    assert.equal(mentions(text, 'Oren', ['Mira', 'Tess']).length, 1, 'the scene still names him');
    assert.match(removePerson(text, 0), /^1girl, single illustration/);
    validateImagePromptLayout(text, 'snapshot');
    const alone = removePerson(removePerson(removePerson(text, 0), 0), 0);
    assert.match(alone, /^single illustration/); assert.doesNotMatch(alone, /\|/);
});

test('In a comic the balloons and the printed words of a removed character go too', () => {
    const { config } = build({
        opening: '2 panels, comic page', borders: 'thin ink lines; cream gutters', scene: 'evening; Panel 1: wide panel, bridge; Panel 2: close-up panel, hands',
        bubbles: [{ panel: 1, speaker: 'Mira', design: 'round balloon', words: 'Идём; скорее' }, { panel: 1, speaker: 'Oren', design: 'square balloon', words: 'Стой' }, { panel: 2, speaker: 'Mira', design: 'small balloon', words: 'Нет' }],
        lettering: [{ panel: 2, design: 'paper note', words: 'Hi' }],
    }, 'comic');
    const kinds = scenePieces(config.prompt, { opening: '2 panels, comic page', borders: 'thin ink lines; cream gutters' }).map(piece => piece.kind + piece.panel);
    assert.deepEqual(kinds, ['opening0', 'tags0', 'borders0', 'scene0', 'scene1', 'bubble1', 'bubble1', 'scene2', 'lettering2', 'bubble2']);
    const text = removePerson(config.prompt, 0);
    assert.doesNotMatch(text, /Идём|Нет|Mira/); assert.match(text, /Speech bubble 1: In panel 1, square balloon/); assert.match(text, /\n\nText: Стой\n\nHi$/);
    validateImagePromptLayout(text, 'comic');
    const sign = '1girl, comic page; Panel 1: bridge; Panel 2: hands; Lettering 1: within panel 1, on the actual object, wooden sign, saying "Hi" | girl, Mira';
    assert.equal(scenePieces(sign).at(-1).panel, 1, 'a sign after all the panels belongs to its own panel');
    const quiet = removePerson(build({ opening: 'comic page', borders: 'ink', scene: 'Panel 1: bridge', bubbles: [{ panel: 1, speaker: 'Mira', design: 'round', words: 'Да' }] }, 'comic').config.prompt, 0);
    assert.doesNotMatch(quiet, /Text:|speech bubble/i); validateImagePromptLayout(quiet, 'comic');
});

test('A cut piece leaves no double separators', () => {
    const text = build().config.prompt, person = splitPrompt(text).people[0], at = part => { const from = text.indexOf(part); return cutPiece(text, from, from + part.length); };
    assert.match(at('red coat; white scarf'), /green eyes; smiling, source#hug \| boy/);
    assert.match(at('smiling, source#hug'), /white scarf \| boy, Oren/);
    assert.match(at('single illustration, wide shot'), /^1boy, 2girls, snowy bridge/);
    assert.equal(cutPiece('a, b', 3, 4), 'a'); assert.equal(cutPiece('a, b\n\nText: x', 3, 4), 'a\n\nText: x');
    assert.ok(person);
});

test('Only the scene is written again', () => {
    const text = build().config.prompt, [system, user] = sceneRequest(text, { mood: 'Joy', techniques: 'open composition', wish: 'from above', map: known });
    assert.match(system.content, /"scene"/); assert.doesNotMatch(system.content, /"panels"/); assert.match(user.content, /Joy: open composition\nfrom above/); assert.match(user.content, /red coat/);
    const next = applyScene(text, '```json\n{"scene":"5girls, single illustration, view from above; snowy bridge"}\n```', known);
    assert.equal(next, '1boy, 2girls, single illustration, view from above; snowy bridge ' + text.slice(splitPrompt(text).base.to));
    for (const bad of ['no', '{}', '{"scene":""}', '{"scene":"a | girl, New"}', '{"scene":"Text: hi"}', '{"scene":"[[NESS_VIS:a:b]]"}']) assert.throws(() => applyScene(text, bad, known), /Промпт не изменён/);
});

test('A comic keeps its borders, balloons and panel numbers', () => {
    const map = { opening: 'comic page', borders: 'ink; paper' };
    const text = build({ ...map, scene: 'rain; Panel 1: bridge; far hills; Panel 2: hands', bubbles: [{ panel: 1, speaker: 'Mira', design: 'round', words: 'Да' }] }, 'comic').config.prompt;
    assert.match(sceneRequest(text, { map })[0].content, /"1":.*"2":/);
    const next = applyScene(text, JSON.stringify({ scene: 'comic page, fog', panels: { 1: 'Panel 1: low angle bridge', 2: 'macro hands' } }), map);
    assert.match(next, /^1boy, 2girls, comic page, fog; text, speech bubble; panel borders: ink; paper; Panel 1: low angle bridge; Speech bubble 1: .*"Да"; Panel 2: macro hands \| girl, Mira/);
    validateImagePromptLayout(next, 'comic');
    assert.throws(() => applyScene(text, JSON.stringify({ scene: 'x', panels: { 1: 'y' } }), map), /панель 2/);
});

test('A plain prompt without characters is still one scene, and a strange one does not break anything', () => {
    assert.deepEqual(scenePieces('a quiet lake, morning').map(piece => piece.kind), ['scene']);
    for (const odd of ['', '|', '| girl,', 'Text:', '"unclosed ; | girl, A', 'a; ; ;b', '| girl, A | girl, A']) { splitPrompt(odd); scenePieces(odd); removePerson(odd, 0); mentions(odd, 'A'); }
    assert.equal(splitPrompt('1girl, lake | 1girl, Mira, hat').people[0].name, 'Mira');
    const twins = removePerson('2girls, lake; Speech bubble 1: In panel 1, round, tail to A, saying "hi" | girl, A | girl, A', 0);
    assert.match(twins, /^1girl/); assert.match(twins, /saying "hi"/, 'the other one still speaks');
});

test('Another composition keeps the tags that announce the words in a comic', () => {
    const text = build({ opening: 'comic page', borders: 'ink', scene: 'Panel 1: bridge', bubbles: [{ panel: 1, speaker: 'Mira', design: 'round', words: 'Да' }] }, 'comic').config.prompt;
    const next = applyScene(text, '{"scene":"comic page, fog","panels":{"1":"low angle bridge"}}', { opening: 'comic page', borders: 'ink' });
    assert.match(next, /fog; text, speech bubble; panel borders: ink; Panel 1: low angle bridge/); validateImagePromptLayout(next, 'comic');
    assert.doesNotMatch(sceneRequest(text, { map: { opening: 'comic page' } })[1].content.split('CHARACTER SECTIONS')[0], /text, speech bubble/);
});

test('A single quote mark, a short name in a balloon, a title in a name', () => {
    const tall = '2girls, bridge; Lettering 1: within panel 1, sign, saying "Hi" | girl, Mira, 5\'9" tall | girl, Tess Grey, red hair\n\nText: Hi';
    assert.ok(splitPrompt(tall).printed); assert.match(removePerson(tall, 1), /\n\nText: Hi$/); assert.match(removePerson(tall, 0), /Tess Grey, red hair\n\nText: Hi$/);
    const short = '2girls, comic page; text, speech bubble; Panel 1: bridge; Speech bubble 1: In panel 1, round, tail to Grey, saying "Yes" | girl, Mira, tall | girl, Tess Grey, red hair\n\nText: Yes';
    assert.doesNotMatch(removePerson(short, 1), /Yes|bubble/i);
    const words = (text, name, others) => mentions(text, name, others).map(item => text.slice(item.from, item.to));
    assert.deepEqual(words('The Stranger near The door, Stranger', 'The Stranger'), ['The Stranger', 'Stranger']);
    assert.deepEqual(words('Tess waves, Grey smiles', 'Tess Grey', ['Anna Grey']), ['Tess']);
});

test('A balloon changed by hand is printed with the same words', () => {
    const bubble = (speaker, words) => ({ panel: 1, speaker, design: 'round', words });
    const text = build({ opening: 'comic page', borders: 'ink', scene: 'Panel 1: bridge', bubbles: [bubble('Mira', 'Да'), bubble('Oren', 'Да'), bubble('Mira', 'Нет')], lettering: [{ panel: 1, design: 'sign', words: 'Hi' }] }, 'comic').config.prompt;
    const pieces = scenePieces(text).filter(piece => ['bubble', 'lettering'].includes(piece.kind)), list = value => value.split('Text: ')[1]?.split('\n\n') || [];
    const say = (i, words) => replacePrinted(text, pieces[i], text.slice(pieces[i].from, pieces[i].to).replace(/"[^"]*"/, JSON.stringify(words)));
    assert.deepEqual(list(text), ['Hi', 'Да', 'Да', 'Нет'], 'signs are printed first');
    assert.deepEqual(list(say(2, 'Он сказал "стой"')), ['Hi', 'Да', 'Он сказал "стой"', 'Нет'], 'the second of two equal lines');
    assert.deepEqual(list(say(0, 'Bakery')), ['Bakery', 'Да', 'Да', 'Нет']);
    for (const i of [0, 1, 2, 3]) validateImagePromptLayout(say(i, 'Смотри; дракон!'), 'comic');
    assert.deepEqual(list(removePerson(say(1, 'Смотри'), 0)), ['Hi', 'Да'], 'her corrected line goes with her');
    const without = replacePrinted(text, pieces[2], ''); assert.deepEqual(list(without), ['Hi', 'Да', 'Нет']);
    assert.match(without, /Lettering 1: .*Speech bubble 1: .*Speech bubble 2: /); assert.doesNotMatch(without, /Speech bubble 3/); validateImagePromptLayout(without, 'comic');
    assert.equal(without.match(/speaking, speech bubble/g).length, 1, 'only Mira still speaks');
    let silent = text; for (let i = 0; i < 4; i++) silent = replacePrinted(silent, scenePieces(silent).find(piece => ['bubble', 'lettering'].includes(piece.kind)), '');
    assert.doesNotMatch(silent, /Text:|speech bubble|lettering/i); validateImagePromptLayout(silent, 'comic');
});
