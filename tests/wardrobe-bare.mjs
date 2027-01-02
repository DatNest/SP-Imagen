import test from 'node:test';
import assert from 'node:assert/strict';
import { bareParts, bareWords, stripped, youngWords } from '../wardrobe-bare.js';
import { youngWear } from '../wardrobe-paint.js';
import { isYoung } from '../prompt-import.js';
import { tryOnPrompt } from '../wardrobe-closet.js';
import { coverPrompt, ideaMessages, youngScene } from '../wardrobe-collections.js';

const coat = { id: 'c', slot: 'outer', label: 'черное пальто', text: 'black long coat' };
const sweater = { id: 's', slot: 'top', label: 'свитер', text: 'brown knit sweater' };
const trousers = { id: 't', slot: 'bottom', label: 'брюки', text: 'black wide trousers' };
const boots = { id: 'b', slot: 'shoes', label: 'ботинки', text: 'black boots' };
const panties = { id: 'p', slot: 'under', label: 'трусики', text: 'white lace panties' };
const bra = { id: 'r', slot: 'under', label: 'бюстгальтер', text: 'white lace bra' };
const socks = { id: 'k', slot: 'under', label: 'носки', text: 'grey socks' };
const outfit = [coat, sweater, trousers, boots];

const card = {
    name: 'Тест', subject: 'boy', base: 'adult man, white hair, grey eyes',
    appearanceSkin: {
        tags: [{ id: 'scar_chest', text: 'scar across chest' }, { id: 'scar_back', text: 'scar on lower back' }, { id: 'tattoo_leg', text: 'snake tattoo on thigh' }, { id: 'freckles', text: 'freckled shoulders' }],
        selections: { upper_front: ['scar_chest'], lower_back: ['scar_back'], legs: ['tattoo_leg'], always: ['freckles'] },
    },
    nsfwChest: 'defined pecs, small nipples',
    nsfwLowerFront: 'adult anatomy',
    nsfwLowerBack: 'firm buttocks',
};

test('only the sweater left: the lower part is bare, the upper is not', () => {
    assert.deepEqual(bareParts(outfit, [sweater, boots]), { upper: false, lower: true, chest: false, hips: false, open: false, all: false, none: false });
    const words = bareWords(card, outfit, [sweater, boots]);
    assert.match(words, /\bbottomless\b/);
    assert.match(words, /snake tattoo on thigh/);
    assert.match(words, /adult anatomy/);
    assert.match(words, /freckled shoulders/, 'the marks for every open part come too');
    assert.doesNotMatch(words, /pecs|scar across chest|topless|\bnude\b/);
});

test('only the coat left: the coat is worn on the bare body, trousers are not drawn', () => {
    const words = bareWords(card, outfit, [coat]);
    assert.match(words, /^open clothes, bare chest, nothing underneath, bottomless\b/);
    assert.match(words, /defined pecs, small nipples/);
    assert.match(words, /scar across chest/);
    assert.match(words, /adult anatomy/);
    assert.doesNotMatch(words, /\bnude\b|topless/);
    // The sleeves and the back of the coat hide the arms and the back; from behind the coat looks as always.
    const back = bareWords(card, [coat, sweater], [coat], { behind: true });
    assert.equal(back, '');
    assert.deepEqual(bareParts([coat, sweater, trousers], [coat, trousers]), { upper: true, lower: false, chest: false, hips: false, open: true, all: false, none: false });
    // A coat and jeans with no top described: nothing was taken off, nothing is said.
    assert.equal(bareWords(card, [coat, trousers], [coat, trousers]), '');
    // Plate mail and an apron close over the chest themselves.
    assert.equal(bareParts([{ id: 'a', slot: 'outer', text: 'steel breastplate' }, sweater], [{ id: 'a', slot: 'outer', text: 'steel breastplate' }]).upper, false);
    assert.equal(bareParts([{ id: 'a', slot: 'outer', label: 'фартук' }, sweater], [{ id: 'a', slot: 'outer', label: 'фартук' }]).upper, false);
});

test('nothing on the body: nude, both parts of the card, a man is a man', () => {
    const words = bareWords(card, outfit, [boots]);
    assert.match(words, /^nude\b/);
    assert.match(words, /defined pecs, small nipples/);
    assert.match(words, /scar across chest/);
    assert.match(words, /adult anatomy/);
    const top = bareWords(card, [sweater, trousers], [trousers]);
    assert.match(top, /^topless male\b/);
    assert.match(bareWords({ ...card, subject: 'girl' }, [sweater, trousers], [trousers]), /^topless\b(?! male)/);
    assert.match(bareWords({ base: 'tall man, short hair' }, [sweater, trousers], [trousers]), /^topless male\b/, 'no subject: the description tells');
    assert.match(bareWords({ base: 'woman, mandarin dress lover' }, [sweater, trousers], [trousers]), /^topless\b(?! male)/);
});

test('from behind: the back of the card, not the front', () => {
    const words = bareWords(card, outfit, [boots], { behind: true });
    assert.match(words, /firm buttocks/);
    assert.match(words, /scar on lower back/);
    assert.doesNotMatch(words, /pecs|adult anatomy|scar across chest/);
});

test('underwear that stays on hides the anatomy, not the marks; socks hide nothing', () => {
    const words = bareWords(card, [...outfit, panties, bra], [panties, bra, boots]);
    assert.doesNotMatch(words, /nude|topless|bottomless|pecs|adult anatomy/);
    assert.match(words, /scar across chest/);
    assert.match(words, /snake tattoo on thigh/);
    assert.match(bareWords(card, [...outfit, socks], [socks, sweater]), /bottomless.*adult anatomy/);
    // A thing of the underwear nobody can name is taken to hide everything.
    assert.doesNotMatch(bareWords(card, [...outfit, { id: 'x', slot: 'under', label: 'что-то', text: 'silk thing' }], [{ id: 'x', slot: 'under', text: 'silk thing' }]), /adult anatomy|pecs/);
});

test('a part the outfit never covered is not bare: a saved sweater alone gets no words', () => {
    assert.equal(bareWords(card, [sweater, boots], [sweater, boots]), '');
    assert.equal(bareWords(card, outfit, outfit), '');
});

test('a card without the marks and NSFW still says the part is bare; empty cards do not break', () => {
    assert.equal(bareWords({ base: 'woman' }, outfit, [sweater]), 'bottomless');
    assert.equal(bareWords(null, outfit, [sweater]), 'bottomless');
});

test('NSFW zones that were never set come from the NSFW catalogue, as in the scenes', () => {
    const auto = { base: 'woman', subject: 'girl', appearanceCatalog: { modes: { nsfw: { tags: [{ text: 'pink nipples' }, { text: 'shaved pubic area' }] } } } };
    const words = bareWords(auto, outfit, [boots]);
    assert.match(words, /pink nipples/);
    assert.match(words, /shaved pubic area/);
});

test('a young person: shorts for the bottom, a girl gets a tank top, a boy may stay with a bare torso', () => {
    const girl = { subject: 'girl', base: 'teenage girl' }, boy = { subject: 'boy', base: 'teenage boy' };
    assert.equal(youngWords(girl, outfit, [sweater]), 'plain knee-length shorts');
    assert.equal(youngWords(girl, [sweater, trousers], [trousers]), 'plain white tank top');
    assert.equal(youngWords(girl, outfit, [boots]), 'plain white tank top, plain knee-length shorts');
    assert.equal(youngWords({ base: 'child' }, [sweater, trousers], [trousers]), 'plain white tank top', 'not plainly a boy: covered as a girl');
    assert.equal(youngWords(girl, [sweater, trousers, bra], [trousers, bra]), '', 'a bra that stays on is enough');
    assert.equal(youngWords(boy, [sweater, trousers], [trousers]), '');
    assert.equal(youngWords(boy, outfit, [boots]), 'plain knee-length shorts');
    assert.equal(youngWords(girl, outfit, outfit), '');
    // Nothing of the card ever comes for a young person.
    assert.doesNotMatch(youngWords({ ...card, subject: 'girl' }, outfit, [boots]), /pecs|anatomy|scar|nude|less/);
});

test('the try-on prompt carries the words after the clothes', () => {
    const prompt = tryOnPrompt({ entry: card, outfit: { pieces: [sweater] }, pieces: [sweater], worn: true, bare: bareWords(card, outfit, [sweater]) });
    const person = prompt.split(' | ')[1];
    assert.match(person, /sweater.*bottomless.*adult anatomy/);
    assert.equal(tryOnPrompt({ entry: card, outfit: { pieces: [sweater] }, pieces: [sweater], worn: true }).includes('bottomless'), false);
});

test('everything left out: naked as it is for a grown-up, a tank top and shorts for any young person', () => {
    const coatAndJeans = [coat, trousers, boots];
    assert.equal(bareParts(coatAndJeans, []).all, true);
    assert.match(bareWords(card, coatAndJeans, []), /^nude, .*defined pecs, small nipples.*adult anatomy/, 'also a part the outfit never covered');
    assert.match(bareWords(card, coatAndJeans, [], { behind: true }), /^nude, .*firm buttocks/);
    const prompt = tryOnPrompt({ entry: card, outfit: { pieces: [] }, pieces: [], worn: true, behind: true, bare: bareWords(card, coatAndJeans, [], { behind: true }) });
    assert.match(prompt, /from behind/, 'the bare back is something to draw');
    assert.match(prompt.split(' | ')[1], /^boy, adult man, white hair, nude\b/);
    assert.equal(youngWords({ subject: 'boy' }, coatAndJeans, []), 'plain white tank top, plain knee-length shorts');
    assert.equal(youngWords({ subject: 'girl' }, coatAndJeans, []), 'plain white tank top, plain knee-length shorts');
    // An outfit that had no clothes, only make-up, is not "taken off".
    const lips = { id: 'l', slot: 'makeup', text: 'red lipstick' };
    assert.equal(bareWords(card, [lips], []), '');
    assert.equal(youngWords({ subject: 'girl' }, [lips], []), '');
});

test('only make-up or a hairstyle left of an outfit: the bare body instead of the plain t-shirt of a close view', () => {
    const lips = { id: 'l', slot: 'makeup', label: 'помада', text: 'red lipstick' }, hair = { id: 'h', slot: 'hair', label: 'пучок', text: 'messy bun' };
    const words = bareWords(card, [...outfit, lips], [lips]);
    const face = tryOnPrompt({ entry: card, outfit: { pieces: [lips] }, pieces: [lips], worn: true, bare: words });
    assert.match(face, /red lipstick, nude\b/);
    assert.doesNotMatch(face, /t-shirt/);
    const bun = tryOnPrompt({ entry: card, outfit: { pieces: [hair] }, pieces: [hair], worn: true, bare: bareWords(card, [...outfit, hair], [hair]) });
    assert.match(bun, /messy bun, nude\b/);
    assert.doesNotMatch(bun, /t-shirt|trousers/);
    // Make-up of an outfit that never had clothes keeps the plain t-shirt, as before.
    assert.match(tryOnPrompt({ entry: card, outfit: { pieces: [lips] }, pieces: [lips], worn: true }), /plain white t-shirt/);
    // A young girl with only her hairstyle left: a tank top and shorts, never the card.
    const girl = { subject: 'girl', base: 'teenage girl, messy bun' };
    const young = tryOnPrompt({ entry: girl, outfit: { pieces: [hair] }, pieces: [hair], worn: true, bare: youngWords(girl, [...outfit, hair], [hair]) });
    assert.match(young, /plain white tank top, plain knee-length shorts/);
});

test('a watch or a belt left on: the body is still bare, wherever the belt was put', () => {
    const watch = { id: 'w', slot: 'acc', label: 'часы', text: 'silver wristwatch' };
    const belt = { id: 'e', slot: 'acc', label: 'ремень', text: 'black leather belt' };
    const beltLow = { id: 'e2', slot: 'bottom', label: 'Ремень', text: 'leather belt on jeans' };
    const beltRu = { id: 'e3', slot: 'bottom', label: 'кожаный ремень на джинсах', text: 'кожаный ремень на джинсах' };
    const tie = { id: 'n', slot: 'top', label: 'галстук', text: 'red necktie' };
    for (const left of [[watch], [belt], [watch, belt], [beltLow], [beltRu], [tie, beltLow], [watch, boots]]) {
        const words = bareWords(card, [...outfit, watch, belt, beltLow, beltRu, tie], left);
        assert.match(words, /^nude, /, left.map(piece => piece.text).join(' + '));
        assert.match(words, /defined pecs, small nipples.*adult anatomy/);
    }
    // The jeans themselves with their belt stay jeans.
    const jeans = { id: 'j', slot: 'bottom', label: 'Джинсы с ремнём', text: 'blue jeans with a leather belt' };
    assert.match(bareWords(card, [sweater, jeans], [jeans]), /^topless male\b/);
    // Only the sweater and a belt among the bottoms: the trousers are gone.
    assert.match(bareWords(card, [sweater, trousers, beltLow], [sweater, beltLow]), /^bottomless\b/);
    // A young girl with only a watch and a belt: plain clothes, never the card.
    const girl = { subject: 'girl', base: 'teenage girl' };
    assert.equal(youngWords(girl, [sweater, trousers, beltLow, watch], [beltLow, watch]), 'plain white tank top, plain knee-length shorts');
    assert.equal(youngWords({ subject: 'boy', base: 'teenage boy' }, [sweater, trousers, beltLow], [sweater, beltLow]), 'plain knee-length shorts');
    // A young person's lingerie is not kept by a belt among the bottoms.
    assert.deepEqual(youngWear([beltLow, panties]), { pieces: [beltLow], plain: true });
    assert.deepEqual(youngWear([trousers, panties]), { pieces: [trousers, panties], plain: false });
    // An outfit of a hat alone had nothing to take off.
    const hat = { id: 'h', slot: 'head', text: 'straw hat' };
    assert.equal(stripped([hat], []), false);
    assert.equal(stripped([beltLow, watch], []), false);
    assert.equal(stripped([bra, panties], []), true);
});

test('"young adult" is a grown-up, a teen is young', () => {
    for (const base of ['young adult woman', 'young adult man, 19 years old', 'young_adult', 'young woman', 'молодая девушка', 'girl, 18 years old', 'twenty-five years old', 'university student, 20']) assert.equal(isYoung(base), false, base);
    for (const base of ['teen', 'teenage girl', '17 years old', 'young teen', 'подросток', 'школьница', '15 лет']) assert.equal(isYoung(base), true, base);
    // A young adult gets the words of a grown-up.
    assert.match(bareWords({ subject: 'girl', base: 'young adult woman', nsfwChest: 'zzchest' }, [sweater, trousers], [trousers]), /^topless, zzchest/);
});

test('weights and brackets of the card stay whole, a girl in a man\'s jacket is no man', () => {
    const marked = { ...card, appearanceSkin: { tags: [{ id: 'a', text: '(scar, faint:1.2)' }, { id: 'b', text: '1.3::freckles, moles::' }, { id: 'c', text: 'scar' }], selections: { legs: ['a', 'b', 'c'] } }, nsfwLowerFront: 'scar' };
    const words = bareWords(marked, [sweater, trousers], [sweater]);
    assert.match(words, /\(scar, faint:1\.2\)/);
    assert.match(words, /1\.3::freckles, moles::/);
    assert.equal(words.match(/(?:^|, )scar(?=,|$)/g).length, 1, 'the same tag once');
    assert.match(bareWords({ base: "girl in a man's jacket" }, [sweater, trousers], [trousers]), /^topless(?! male)/);
    assert.match(bareWords({ base: 'young man' }, [sweater, trousers], [trousers]), /^topless male/);
});

test('accessories, shoes, a hat and the own categories of the table never count as clothes', () => {
    const left = [
        { id: 'a1', slot: 'acc', label: 'Сумка', text: 'small leather handbag' }, { id: 'a2', slot: 'shoes', text: 'red heels' },
        { id: 'a3', slot: 'head', text: 'straw hat' }, { id: 'a4', slot: 'own_wings01', text: 'black feathered wings' },
        { id: 'a5', slot: 'acc', label: 'Другое', text: 'long silk gloves' },
    ];
    assert.match(bareWords(card, [...outfit, ...left], left), /^nude, /);
    assert.equal(youngWords({ subject: 'girl' }, [...outfit, ...left], left), 'plain white tank top, plain knee-length shorts');
});

test('an outfit without clothes: naked as it is, a young person covered, a coat or a sweater alone dressed as usual', () => {
    const watch = { id: 'w', slot: 'acc', text: 'silver wristwatch' }, belt = { id: 'e', slot: 'bottom', label: 'Ремень', text: 'black leather belt on jeans' };
    const stockings = { id: 'st', slot: 'under', text: 'black thigh-high stockings' };
    assert.equal(bareParts([watch, belt], [watch, belt]).none, true);
    assert.match(bareWords(card, [watch, belt], [watch, belt]), /^nude, /);
    assert.match(bareWords(card, [stockings], [stockings]), /^nude, /);
    assert.equal(bareWords(card, [coat], [coat]), '', 'a coat alone is a coat');
    assert.equal(bareWords(card, [sweater], [sweater]), '', 'a sweater alone is a sweater');
    assert.equal(bareWords(card, [bra, panties], [bra, panties]), '', 'lingerie is drawn as lingerie');
    assert.equal(youngWords({ subject: 'boy' }, [watch, belt], [watch, belt]), 'plain white tank top, plain knee-length shorts');
    // On a bare body the belt is only a belt.
    const prompt = tryOnPrompt({ entry: card, outfit: { pieces: [watch, belt] }, pieces: [watch, belt], worn: true, bare: bareWords(card, [watch, belt], [watch, belt]) });
    assert.match(prompt, /black leather belt, /);
    assert.doesNotMatch(prompt, /jeans/);
    assert.match(tryOnPrompt({ entry: card, outfit: { pieces: [belt] }, pieces: [belt], worn: true }), /belt on jeans/, 'dressed, the words stay whole');
});

test('the cover of a collection: no underwear alone for a young person, no clothes invented for an outfit without them', () => {
    const lingerie = { id: 'o', pieces: [bra, panties] }, things = { id: 'a', pieces: [{ id: 'w', slot: 'acc', text: 'silver wristwatch' }, { id: 'e', slot: 'bottom', text: 'black leather belt on jeans' }] };
    const teen = { subject: 'girl', base: 'teenage girl, 15 years old' }, grown = { subject: 'girl', base: 'young adult woman', nsfwChest: 'zzchest' };
    const who = (entry, outfit, mannequin = null) => coverPrompt({ entry, outfit, mannequin, idea: 'street' }).split(' | ')[1];
    assert.equal(who(teen, lingerie), 'girl, teenage girl, 15 years old, plain white t-shirt, plain knee-length shorts');
    assert.match(who(teen, things), /silver wristwatch, black leather belt, plain white t-shirt, plain knee-length shorts$/);
    assert.match(who(grown, lingerie), /black lace bra, white lace panties$|white lace bra, white lace panties$/);
    assert.match(who(grown, things), /silver wristwatch, black leather belt, nude, zzchest$/);
    assert.match(who(grown, { id: 'k', pieces: [coat, sweater, trousers] }), /black long coat, brown knit sweater, black wide trousers$/);
});

test('plain clothes of a young person: the belt is only a belt there too', () => {
    const belt = { id: 'e', slot: 'bottom', label: 'Ремень', text: 'black leather belt on jeans' };
    const prompt = tryOnPrompt({ entry: { subject: 'girl', base: 'teenage girl' }, outfit: { pieces: [belt] }, pieces: [belt], worn: true, plain: true });
    assert.match(prompt, /black leather belt, plain white t-shirt, plain knee-length shorts/);
    assert.doesNotMatch(prompt, /jeans/);
});

test('the scene of a cover for a young person: no sensual parts, the scene model is told the age', () => {
    const scene = 'a candlelit boudoir with silk sheets, she lounges seductively on the bed. Soft golden window light, warm cream palette, vintage mirror in the corner';
    assert.equal(youngScene(scene), 'Soft golden window light, warm cream palette, vintage mirror in the corner, wholesome, casual everyday pose');
    assert.equal(youngScene('постель и будуар, мягкий свет'), 'мягкий свет, wholesome, casual everyday pose');
    const teen = { subject: 'girl', base: 'teenage girl, 15 years old' }, grown = { subject: 'girl', base: 'adult woman' }, look = { id: 'k', pieces: [coat, sweater, trousers] };
    assert.doesNotMatch(coverPrompt({ entry: teen, outfit: look, idea: scene }), /boudoir|sheets|seductive|bed/);
    assert.match(coverPrompt({ entry: grown, outfit: look, idea: scene }), /boudoir/, 'a grown-up keeps the scene');
    assert.match(coverPrompt({ entry: null, mannequin: {}, outfit: look, idea: scene }), /boudoir/, 'the mannequin keeps the scene');
    const ask = young => ideaMessages({ name: 'Night', outfits: [look], outfit: { name: 'Look', ...look }, young, number: 1 })[0].content;
    assert.match(ask(true), /UNDER 18/);
    assert.doesNotMatch(ask(false), /UNDER 18/);
});

test('older Safari can read the files of these rules: no lookbehind', async () => {
    const { readFileSync } = await import('node:fs');
    for (const name of ['wardrobe-bare.js', 'prompt-import.js', 'wardrobe-paint.js', 'wardrobe-collections.js']) assert.doesNotMatch(readFileSync(new URL('../' + name, import.meta.url), 'utf8'), /\(\?<[=!]/, name);
    assert.equal(isYoung('несовершеннолетняя, с 12 лет поёт'), true);
    assert.equal(isYoung('совершеннолетняя, с 12 лет поёт'), false);
});

test('«nude, rings, bracelets» is a bare body: the marks under the clothes and the anatomy, from the front and from behind (Sasha, 02.01.2027)', async () => {
    const { wardrobeCoverage, bareCoverage } = await import('../wardrobe-state.js');
    const { bodyWords } = await import('../wardrobe-bare.js');
    const both = { upper: 'uncovered', lower: 'uncovered' };
    for (const text of ['nude', 'nude, rings, bracelets', 'completely nude, rings, bracelets', 'nude except for rings and bracelets', 'nude, wearing only silver rings and bracelets', 'fully naked, a silver necklace', 'nude, choker, stockings', 'голая, кольца, браслеты', 'no clothing, red nails']) {
        assert.deepEqual(wardrobeCoverage(text), both, text);
        assert.deepEqual(bareCoverage(text), both, text);
    }
    // «Nothing but a towel» is a towel; «nude lipstick» and «nude heels» are a colour; an empty field or jeans say nothing about a bare body.
    assert.deepEqual(bareCoverage('nothing but a towel'), { upper: 'covered', lower: 'covered' });
    for (const text of ['nude lipstick, black dress', 'nude heels, jeans', 'black dress', '', null, 'jeans', 'rings, bracelets']) assert.equal(bareCoverage(text), null, String(text));
    assert.deepEqual(bareCoverage('topless, jeans'), { upper: 'uncovered', lower: 'covered' });
    assert.deepEqual(bareCoverage('bottomless, oversized shirt'), { upper: 'covered', lower: 'uncovered' });
    const front = bodyWords(card, { upper: true, lower: true });
    for (const word of ['nude', 'scar across chest', 'snake tattoo on thigh', 'freckled shoulders', 'defined pecs, small nipples', 'adult anatomy']) assert.ok(front.includes(word), word + ' — ' + front);
    assert.ok(!front.includes('firm buttocks') && !front.includes('scar on lower back'), front);
    const back = bodyWords(card, { upper: true, lower: true }, { behind: true });
    for (const word of ['scar on lower back', 'firm buttocks']) assert.ok(back.includes(word), word + ' — ' + back);
    assert.ok(!back.includes('small nipples') && !back.includes('adult anatomy'), back);
    assert.equal(bodyWords(card, { upper: false, lower: false }), '');
    assert.equal(bodyWords(card, null), '');
    assert.equal(bodyWords(card, { upper: true, lower: false }).includes('adult anatomy'), false);
});

test('the words of a studio field already say «nude»: the body words do not say it a second time', async () => {
    const { bodyWords } = await import('../wardrobe-bare.js');
    const told = bodyWords(card, { upper: true, lower: true }, { told: true });
    assert.ok(!told.split(', ').includes('nude'), told);
    assert.ok(told.includes('defined pecs, small nipples') && told.includes('scar across chest'), told);
    assert.ok(!bodyWords(card, { upper: true, lower: false }, { told: true }).split(', ').some(tag => /^topless/.test(tag)));
});

test('the word «nude» alone is enough, wherever it stands; a colour is not nudity (Sasha, 02.01.2027)', async () => {
    const { bareCoverage } = await import('../wardrobe-state.js');
    const both = { upper: 'uncovered', lower: 'uncovered' };
    for (const text of ['nude under the sheets, rings', 'she is naked, bracelets', 'nude body, gold anklet', 'rings, bracelets, otherwise nude', 'NAKED, choker', 'stark naked', 'nudity, silver rings', 'nude_body', 'полностью голая, кольца', 'обнажённая, браслеты'])
        assert.deepEqual(bareCoverage(text), both, text);
    for (const text of ['nude lipstick, black dress', 'nude heels, jeans', 'nude bra, jeans', 'nude-colored dress', 'nude stockings, skirt, blouse', 'nude tone top, shorts', 'half-naked', 'semi-nude'])
        assert.notDeepEqual(bareCoverage(text), both, text);
    assert.deepEqual(bareCoverage('naked to the waist, jeans'), { upper: 'uncovered', lower: 'covered' });
    assert.deepEqual(bareCoverage('голая по пояс, джинсы'), { upper: 'uncovered', lower: 'covered' });
});

test('next to «nude» the bed is no clothes, but what is worn stays worn', async () => {
    const { bareCoverage, wardrobeCoverage } = await import('../wardrobe-state.js');
    const both = { upper: 'uncovered', lower: 'uncovered' }, dressed = { upper: 'covered', lower: 'covered' };
    assert.deepEqual(bareCoverage('lying under the sheets, nude, rings'), both);
    assert.deepEqual(bareCoverage('nude, under a blanket'), both);
    assert.deepEqual(bareCoverage('голая, под одеялом'), both);
    // A worn thing is honoured: panties stay on, a towel stays on.
    assert.deepEqual(wardrobeCoverage('nude except for panties'), { upper: 'uncovered', lower: 'covered' });
    assert.deepEqual(bareCoverage('nude, black panties, rings'), { upper: 'uncovered', lower: 'covered' });
    assert.deepEqual(wardrobeCoverage('nude, towel around her hips'), dressed);
    assert.deepEqual(wardrobeCoverage('nothing but a towel'), dressed);
    assert.deepEqual(wardrobeCoverage('nude lipstick, black dress'), dressed);
    // The bed alone, with no «nude», is still a cover: nothing is said about the body under it.
    assert.deepEqual(wardrobeCoverage('lying under the sheets'), dressed);
});

test('«nude» only when it means the body: not a colour, not a part, not «not nude»', async () => {
    const { bareCoverage } = await import('../wardrobe-state.js');
    const bare = ['she is naked, bracelets', 'nude body, gold anklet', 'rings, bracelets, otherwise nude', 'nude_body', 'nude (rings, bracelets)', 'completely nude.', 'nude in the bath', 'обнажённая, браслеты', 'нагая, кольца'];
    for (const text of bare) assert.deepEqual(bareCoverage(text), { upper: 'uncovered', lower: 'uncovered' }, text);
    const not = ['nude cardigan, jeans', 'nude trench coat, white shirt, trousers', 'nude stockings, skirt, blouse', 'naked shoulders, black dress', 'голые ноги, платье', 'голая спина, платье', 'раздета до белья, бельё', 'not nude, black dress', 'no longer naked, wrapped in a towel', 'не голая, в халате', 'half-naked', 'semi-nude', 'denuded trees'];
    for (const text of not) assert.equal(bareCoverage(text), null, text);
});
