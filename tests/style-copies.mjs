import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closestLeft, dropStyles, findCopies, markTags, pinnedStyles, readTags, spareCopies } from '../style-copies.js';
import { defaultCloset } from '../wardrobe-closet.js';
import { miniPin, setMiniPin } from '../mini-styles.js';

const preset = (more = {}) => ({ provider: 'novelai', settings: { model: 'nai-diffusion-5-full', steps: 23, sampler: 'k_euler', cfgScale: 7, cfgRescale: 0, seed: -1, noiseSchedule: 'karras', skipCfgAboveSigma: 0, qualityPreset: 'none', ucPreset: 'none', complexity: 'none', transparentBackground: false, negativePrompt: 'blurry', aspectPolicy: 'legacy', ...more } });
let n = 0;
const style = (value, more = {}, settings = {}) => ({ id: 's' + ++n, name: 'Имя ' + n, value, preset: preset(settings), ...more });
const PICTURE = 'user/images/sp-imagen-styles/look_abcdef12.jpg', OTHER = 'user/images/sp-imagen-styles/look_abcdef34.jpg';
const texts = tags => tags.map(tag => tag.text);

test('the same to the letter: names, pictures and commas at the ends do not matter, everything else does', () => {
    const a = style('ink, soft light, watercolor'), same = style(' ink,soft light ,  watercolor, ', { picture: PICTURE });
    const model = style(a.value, {}, { model: 'nai-diffusion-4-5-full' }), negative = style(a.value, {}, { negativePrompt: 'blurry, text' }), order = style('soft light, ink, watercolor'), written = style('Ink, soft_light, watercolor');
    const all = [a, same, model, negative, order, written], { copies } = findCopies(all);
    assert.equal(copies.length, 1); assert.deepEqual(copies[0].members.map(item => item.id), [a.id, same.id]);
    assert.equal(spareCopies(all), 1); assert.equal(spareCopies([]), 0); assert.equal(spareCopies([a]), 0);
    // A setting that this model does not take is not a difference, and the editor does not show it either.
    assert.equal(spareCopies([a, style(a.value, {}, { noiseSchedule: 'native', skipCfgAboveSigma: 5 })]), 1);
    assert.equal(spareCopies([style('x', {}, { model: 'nai-diffusion-4-5-full' }), style('x', {}, { model: 'nai-diffusion-4-5-full', noiseSchedule: 'native' })]), 0);
    // Medium does not send the negative, but these are the words of the player: they are not lost in silence.
    const medium = { model: 'nai-diffusion-5-full-medium' };
    assert.equal(spareCopies([style('x', {}, medium), style('x', {}, { ...medium, steps: 9, sampler: 'k_dpmpp_2m' })]), 1);
    assert.equal(spareCopies([style('x', {}, medium), style('x', {}, { ...medium, negativePrompt: 'face' })]), 0);
});

test('of the same ones the one with a real name stays, then the chosen, the pinned and the one with a picture', () => {
    const list = more => ['Стиль 3', 'Акварель — копия', 'Акварель'].map((name, at) => style('ink, gold', { name, ...(more?.[at] || {}) }));
    const keep = (styles, options) => { const id = findCopies(styles, options).copies[0].keep; return styles.findIndex(item => item.id === id); };
    let all = list(); assert.equal(keep(all), 2);
    assert.equal(keep(all, { active: all[1].id }), 2);
    all = all.slice(0, 2); assert.equal(keep(all), 0); assert.equal(keep(all, { active: all[1].id }), 1); assert.equal(keep(all, { pinned: { [all[1].id]: ['Маникюр'] } }), 1);
    assert.equal(keep(all, { active: all[0].id, pinned: { [all[1].id]: ['Маникюр'] } }), 0);
    all = list([{}, { picture: PICTURE }]).slice(0, 2); assert.equal(keep(all), 1);
    all = [style('a, b', { name: 'Первый' }), style('a, b', { name: 'Второй' })]; assert.equal(keep(all), 0);
});

test('one tag of difference is found and named', () => {
    const plain = style('ink, soft light, watercolor'), adult = style('ink, adult character, soft light, watercolor');
    let { copies, families } = findCopies([plain, adult]);
    assert.equal(copies.length, 0); assert.equal(families.length, 1); assert.equal(families[0].common, 3);
    let [one, two] = families[0].members;
    assert.deepEqual([one.original, one.style.id, one.extra, one.missing], [true, plain.id, [], []]); assert.deepEqual([two.original, texts(two.extra), two.missing], [false, ['adult character'], []]);
    // One instead of another, and another weight of the same tag.
    [one, two] = findCopies([style('ink, gold, red'), style('ink, gold, blue')]).families[0].members;
    assert.deepEqual([one.extra, texts(two.extra), texts(two.missing)], [[], ['blue'], ['red']]);
    [one, two] = findCopies([style('1.2::ink::, gold'), style('1.4::ink::, gold')]).families[0].members;
    assert.deepEqual([texts(two.missing), texts(two.extra)], [['1.2::ink::'], ['1.4::ink::']]);
    // Two tags are already another style; so are two styles with one word in common, and an empty one.
    for (const pair of [['a, b, c', 'a, b, c, d, e'], ['a, b, c, d', 'a, b, x, y'], ['ink, red', 'ink, blue'], ['red', 'blue'], ['', 'ink'], ['', '']])
        assert.equal(findCopies(pair.map((value, at) => style(value, {}, { steps: 20 + at }))).families.length, 0, pair.join(' | '));
});

test('the same tags with other settings, another negative or another order are shown, not deleted', () => {
    const a = style('ink, gold'), b = style('ink, gold', {}, { model: 'nai-diffusion-5-full-medium', negativePrompt: 'blurry, face' });
    const [one, two] = findCopies([a, b]).families[0].members;
    // Medium has its own steps and sampler: only what both of them take is compared.
    assert.deepEqual(two.settings, [{ key: 'model', value: 'nai-diffusion-5-full-medium', was: 'nai-diffusion-5-full' }]); assert.deepEqual(one.settings, []);
    assert.deepEqual([texts(two.negative.extra), two.negative.missing, two.order], [['face'], [], false]);
    const { copies, families } = findCopies([style('ink, gold'), style('gold, ink')]);
    assert.equal(copies.length, 0); assert.deepEqual(families[0].members.map(item => item.order), [false, true]);
    // The other order is told also when somebody else in the family differs in a tag.
    assert.deepEqual(findCopies([style('ink, gold'), style('gold, ink'), style('ink, gold, red')]).families[0].members.map(item => [item.order, texts(item.extra)]), [[false, []], [true, []], [false, ['red']]]);
});

test('a family of three shows for everyone what differs from the original, copies of a member are counted', () => {
    const base = style('ink, gold, soft light'), twin = style('ink, gold, soft light'), adult = style('ink, gold, soft light, adult character'), rain = style('ink, gold, soft light, rain'), alone = style('photo, city');
    const { copies, families } = findCopies([base, adult, twin, alone, rain]);
    assert.equal(copies.length, 1); assert.equal(families.length, 1); assert.deepEqual(families[0].members.map(item => [item.style.id, item.twins, texts(item.extra), texts(item.missing)]), [
        [base.id, 1, [], []], [adult.id, 0, ['adult character'], []], [rain.id, 0, ['rain'], []]]);
    const [first, second] = families[0].members;
    assert.equal(closestLeft(first, families[0], () => true), adult.id); assert.equal(closestLeft(second, families[0], item => item !== first), rain.id); assert.equal(closestLeft(second, families[0], () => false), '');
});

test('one original in every family: without the added tag, or with more tags of its own; the player may choose another', () => {
    const first = (styles, options) => { const { members } = findCopies(styles, options).families[0]; assert.deepEqual(members.map(item => item.original), members.map((_, at) => !at)); return styles.findIndex(item => item.id === members[0].style.id); };
    const plain = style('ink, gold, soft light'), adult = style('ink, gold, soft light, 7::adult characters::', {}, { cfgScale: 9 });
    assert.equal(first([adult, plain]), 1); assert.equal(first([plain, adult]), 0);
    // The added tag makes a branch, whatever else is chosen, pinned or named.
    assert.equal(first([{ ...adult, picture: PICTURE }, { ...plain, name: 'Стиль 2' }], { active: adult.id, pinned: { [adult.id]: ['Маникюр'] } }), 1);
    // Everybody has a tag of their own: the longer one, then the one in the middle of the family.
    assert.equal(first([style('a b, c, d'), style('a b, c, e, f')].concat(style('a b, c, d, f'))), 1);
    assert.equal(first([style('a, b, c, red'), style('a, b, c, blue'), style('a, b, blue, green')]), 1);
    // The same tags: fewer words in the negative, then a real name, then the chosen one, then the order of the list.
    assert.equal(first([style('ink, gold', {}, { negativePrompt: 'blurry, face' }), style('ink, gold')]), 1);
    assert.equal(first([style('ink, gold', { name: 'Стиль 4' }), style('ink, gold', {}, { steps: 30 })]), 1);
    const pair = [style('ink, gold'), style('ink, gold', {}, { steps: 30 })]; assert.equal(first(pair), 0); assert.equal(first(pair, { active: pair[1].id }), 1);
    // Another original: the same family, the differences are told from it.
    const family = findCopies([plain, adult]).families[0], key = family.members[1].key, [one, two] = family.around(key).members;
    assert.deepEqual([one.style.id, one.original, one.extra, one.settings], [adult.id, true, [], []]);
    assert.deepEqual([two.style.id, texts(two.missing), two.extra, two.settings], [plain.id, ['7::adult characters::'], [], [{ key: 'cfgScale', value: 7, was: 9 }]]);
    assert.equal(first([plain, adult], { chosen: new Set([key]) }), 1); assert.equal(first([plain, adult], { chosen: new Set(['gone']) }), 0);
    // A setting that only one of them has is told when the model is the same, or the difference would be a riddle.
    const old = style('ink, gold'); delete old.preset.settings.aspectPolicy;
    assert.deepEqual(findCopies([style('ink, gold'), old]).families[0].members[1].settings, [{ key: 'aspectPolicy', value: undefined, was: 'legacy' }]);
});

test('a branch says everything that differs: the order next to a new tag, another weight, the negative, the way of writing', () => {
    const branch = (base, other, a = {}, b = {}) => { const item = findCopies([style(base, {}, a), style(other, {}, b)]).families[0].members[1]; return { extra: texts(item.extra), missing: texts(item.missing), weights: item.weights.map(({ tag, was }) => [tag.text, was.text]), order: item.order, ban: item.negative.order, written: item.written }; };
    const same = { extra: [], missing: [], weights: [], order: false, ban: false, written: false };
    assert.deepEqual(branch('ink, gold, red', 'gold, ink, red, rain'), { ...same, extra: ['rain'], order: true });
    assert.deepEqual(branch('ink, gold, red', 'ink, rain, gold, red'), { ...same, extra: ['rain'] });
    assert.deepEqual(branch('1.2::ink::, gold', '1.4::ink::, gold'), { ...same, extra: ['1.4::ink::'], missing: ['1.2::ink::'], weights: [['1.4::ink::', '1.2::ink::']] });
    assert.deepEqual(branch('ink, gold', 'ink, gold', { negativePrompt: 'blurry, text' }, { negativePrompt: 'text, blurry' }), { ...same, ban: true });
    assert.deepEqual(branch('ink, soft light', 'Ink, soft_light'), { ...same, written: true });
});

test('weights, brackets, numbers and long styles are read right', () => {
    assert.deepEqual(texts(readTags('1.2::detailed eyes, year 2024::, {{ink}}, [gold, red], 0.5::artist:name::, -3::hands::, plain. Warm light.').tags),
        ['1.2::detailed eyes::', '1.2::year 2024::', '{{ink}}', '[gold]', '[red]', '0.5::artist:name::', '-3::hands::', 'plain', 'Warm light']);
    assert.deepEqual(readTags('').tags, []); assert.deepEqual(readTags(undefined).tags, []);
    const text = '1.2::ink, Adult_character::, gold', marked = markTags(text, new Set([readTags('1.2::adult character::').tags[0].key]));
    assert.equal(marked.map(part => part.text).join(''), text); assert.deepEqual(marked.filter(part => part.mark).map(part => part.text), ['Adult_character']);
    const long = Array.from({ length: 9000 }, (_, at) => 'tag ' + at).join(', '), { families } = findCopies([style(long), style(long + ', adult character')]);
    assert.deepEqual(texts(families[0].members[1].extra), ['adult character']);
});

test('deleting: the chosen style, the pins and the picture go over to the one that stays, and all of it can be undone', () => {
    const [a, b, c, d] = [style('ink, gold'), style('ink, gold', { picture: PICTURE }), style('ink, gold', { picture: OTHER }), style('photo')], closet = defaultCloset();
    const novelai = { styles: [a, b, c, d], activeStyleId: b.id, apiKey: 'x' }; setMiniPin(closet, 'nails', { style: c.id }); setMiniPin(closet, 'bag', { style: b.id }); setMiniPin(closet, 'dummy', { style: d.id });
    assert.deepEqual(pinnedStyles(closet)[c.id], ['Маникюр']);
    const done = dropStyles(novelai, closet, new Map([[b.id, a.id], [c.id, a.id]]));
    assert.deepEqual(novelai.styles.map(item => item.id), [a.id, d.id]); assert.equal(novelai.activeStyleId, a.id); assert.equal(novelai.styles[0].picture, PICTURE);
    assert.deepEqual(['nails', 'bag', 'dummy'].map(kind => miniPin(closet, kind).style), [a.id, a.id, d.id]); assert.equal(closet.mini.style, a.id);
    // The settings are written anew after every save: the way back must not lean on the old objects.
    const live = JSON.parse(JSON.stringify(novelai)); live.styles.push({ id: 'new', name: 'Новый', value: '' });
    done.undo(live, closet);
    assert.deepEqual(live.styles.map(item => item.id), [a.id, b.id, c.id, d.id, 'new']); assert.equal(live.activeStyleId, b.id); assert.equal(live.styles[0].picture, undefined); assert.equal(live.styles[1].picture, PICTURE);
    assert.deepEqual(['nails', 'bag', 'dummy'].map(kind => miniPin(closet, kind).style), [c.id, b.id, d.id]);
    // Nobody to take the place: the chat is left without a style, as after an ordinary deleting.
    const lonely = { styles: [d], activeStyleId: d.id }; dropStyles(lonely, null, new Map([[d.id, '']])); assert.deepEqual(lonely, { styles: [], activeStyleId: '' });
});

test('the button stands in the window of styles, and every deleting is saved and told to the other windows', () => {
    const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8'), view = readFileSync(new URL('../style-copies-window.js', import.meta.url), 'utf8');
    assert.match(index, /library\.append\(header, copies\.node, rows\)/); assert.match(index, /pictures\.paint\(\); copies\.refresh\(\);/);
    assert.match(index, /saved:\(\)=>\{const state=settings\(\);state\.novelai=normalizeNovelAISettings\(state\.novelai\);saveSettings\(\);stylesChangedOutside\(\);\}/);
    assert.match(view, /if \(mark\(\) !== seen\)/, 'styles changed meanwhile are looked at again');
    assert.match(view, /'Оригинал'/); assert.match(view, /make\('ol', 'spc-branches'/); assert.match(view, /'Сделать оригиналом'/); assert.match(view, /'spc-lead', parent, action\);.*return node; \};/, 'the button is given back, or it could not be hidden');
    // The files wait for the window to close, or there would be nothing to bring back.
    assert.match(view, /void closed\.then\([^\n]*dropFiles/); assert.equal(view.split('dropFiles(').length, 3);
});
