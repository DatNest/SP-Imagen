import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizeStudio, blankHero, blankDraft, inTags, splitTags, joinTags, safeTags, youngClothes, assemblePrompt, promptText,
    referenceMessages, referenceTags, directorBrief, parseDirector, mergeDirector, youngHero, YOUNG_NEGATIVE,
    draftHasContent, draftStamp, draftUnfinished, workClothes, workPlace,
} from '../studio-rules.js';
import { jsonCandidates } from '../wardrobe-vision.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';

test('a broken or old studio becomes an empty one', () => {
    const studio = normalizeStudio({ draft: { heroes: [null, { name: 'Tovi' }], refs: [{ role: 'x' }, { src: 'a.png', role: 'nope' }], ratio: '5:4' }, works: [{}, { src: 'w.png', ratio: '16:9' }] });
    assert.equal(studio.draft.heroes.length, 2);
    assert.equal(studio.draft.heroes[1].name, 'Tovi');
    assert.deepEqual(studio.draft.refs.map(ref => ref.role), ['scene']);
    assert.equal(studio.draft.ratio, '2:3');
    assert.deepEqual(studio.works.map(work => work.ratio), ['16:9']);
    assert.deepEqual(normalizeStudio(null).draft, { ...blankDraft(), place: { id: '', text: '' } });
});

test('Russian words need the translation of exactly these words', () => {
    assert.equal(inTags('sitting, smile'), 'sitting, smile');
    assert.equal(inTags('сидит на диване'), null);
    assert.equal(inTags('сидит на диване', { from: 'сидит на диване', to: 'sitting on couch' }), 'sitting on couch');
    assert.equal(inTags('стоит', { from: 'сидит на диване', to: 'sitting on couch' }), null);
    assert.equal(inTags('  '), '');
});

test('tags keep their weights and brackets and never repeat', () => {
    assert.deepEqual(splitTags('(scar, faint:1.2), 1.3::red hair, long::, smile'), ['(scar, faint:1.2)', '1.3::red hair, long::', 'smile']);
    assert.equal(joinTags('smile, Smile', 'a | b', ''), 'smile, a b');
});

test('a young hero is always dressed and nothing adult stays', () => {
    assert.equal(safeTags('smile, nude, bra, bracelet, glasses, lingerie'), 'smile, bracelet, glasses');
    assert.equal(youngClothes(''), 'plain white t-shirt, plain knee-length shorts');
    assert.equal(youngClothes('lingerie'), 'plain white t-shirt, plain knee-length shorts');
    assert.equal(youngClothes('blue hoodie, jeans, sneakers'), 'blue hoodie, jeans, sneakers');
    // Swimwear and a bare belly are no clothes for a young hero either.
    assert.equal(youngClothes('bikini, barefoot'), 'barefoot, plain white t-shirt, plain knee-length shorts');
    assert.equal(safeTags('school swimsuit, leotard, bare midriff, thighhighs, navel'), 'thighhighs');
    const prompt = assemblePrompt({ heroes: [{ name: 'Tovi', subject: 'girl', looks: 'child, short hair', wear: '', pose: 'sitting, seductive', young: true }, { name: 'Ren', subject: 'boy', looks: 'adult man', wear: 'suit', pose: 'standing' }], scene: 'park, nsfw, sunset' });
    assert.equal(prompt.base, '1girl, 1boy, park, sunset');
    assert.equal(prompt.people[0].text, 'girl, child, short hair, plain white t-shirt, plain knee-length shorts, sitting');
    assert.equal(prompt.negative, YOUNG_NEGATIVE);
});

test('grown-ups keep what the player asked for', () => {
    const prompt = assemblePrompt({ heroes: [{ name: 'Ren', subject: 'boy', looks: 'adult man', wear: 'topless, jeans', pose: 'standing' }], scene: 'beach', place: 'sand, sea', view: 'upper body' });
    assert.equal(prompt.base, '1boy, upper body, beach, sand, sea');
    assert.equal(prompt.people[0].text, 'boy, adult man, topless, jeans, standing');
    assert.equal(prompt.negative, '');
    assert.equal(promptText(prompt), '1boy, upper body, beach, sand, sea | boy, adult man, topless, jeans, standing');
    assert.equal(promptText(assemblePrompt({ scene: 'empty room, scenery' })), 'empty room, scenery');
});

test('many heroes are counted as NovelAI counts them, with no limit of our own', () => {
    const heroes = Array.from({ length: 8 }, (_, index) => ({ name: 'H' + index, subject: index < 7 ? 'girl' : 'other' }));
    const prompt = assemblePrompt({ heroes });
    assert.equal(prompt.base, '6+girls, 1other');
    assert.equal(prompt.people.length, 8);
});

test('the reference goes to the vision model with its role', () => {
    const [message] = referenceMessages({ prompt: 'marked as {{role}}', src: 'data:image/jpeg;base64,AA', role: 'outfit', who: 'Tovi' });
    assert.match(message.content[0].text, /marked as THE OUTFIT/);
    assert.match(message.content[0].text, /THE OUTFIT of Tovi/);
    assert.equal(message.content[1].image_url.url, 'data:image/jpeg;base64,AA');
    assert.equal(referenceTags('<think>hm</think>Tags: red_dress, high heels\n- pearl necklace'), 'red dress, high heels, pearl necklace');
});

test('the brief tells what is filled, what is empty and what may be picked', () => {
    const brief = directorBrief({
        wish: 'двое на пляже', view: '', places: ['Beach house'], library: ['Tovi Ren'],
        heroes: [{ name: 'Tovi Ren', card: true, subject: 'girl', outfits: ['Summer'], wear: '', pose: 'сидит' }, { name: '', card: false, looks: '', wear: 'red dress', pose: '' }],
        refs: [{ role: 'poses', tags: 'sitting, standing' }, { role: 'place', tags: '' }],
    });
    assert.match(brief, /WISH OF THE PLAYER: "двое на пляже"/);
    assert.match(brief, /Places the player has.*"Beach house"/);
    assert.match(brief, /1\. From the library "Tovi Ren", girl; wear: \(empty\)\. Outfits .*"Summer"; pose: "сидит"/);
    assert.match(brief, /2\. Own hero \(no name\); looks: \(empty\); wear: "red dress"; pose: \(empty\)/);
    assert.match(brief, /- the poses: sitting, standing/);
    assert.doesNotMatch(brief, /the place:/);
});

test('the director fills the empty fields and translates, the player keeps hers', () => {
    const draft = { ...blankDraft(), wish: 'Тови и новенькая на пляже' };
    draft.heroes = [{ ...blankHero(), card: 'c1', name: 'Tovi Ren', pose: 'сидит на песке', wear: 'my own dress' }];
    const raw = 'Sure! {"view":"full body","scene":"beach, sunset","place":{"pick":"","tags":"sand, sea"},"heroes":[{"n":1,"pose":"sitting on sand","wear":"bikini","outfit":"Summer"},{"n":2,"name":"Mira","type":"girl","looks":"long black hair","wear":"white sundress","pose":"standing"}],}';
    const answer = parseDirector(jsonCandidates(raw));
    const next = mergeDirector(draft, answer, { outfitsOf: () => [{ id: 'o1', name: 'Summer' }] });
    assert.equal(next.scene, 'beach, sunset');
    assert.equal(next.autoView, 'full body');
    assert.equal(next.place.text, 'sand, sea');
    const [tovi, mira] = next.heroes;
    assert.equal(tovi.wear, 'my own dress');
    assert.equal(tovi.outfit, '', 'her own words are not replaced by an outfit');
    assert.equal(tovi.pose, 'сидит на песке');
    assert.equal(inTags(tovi.pose, tovi.en.pose), 'sitting on sand');
    assert.equal(mira.name, 'Mira');
    assert.equal(mira.subject, 'girl');
    assert.equal(mira.looks, 'long black hair');
    assert.equal(draft.heroes.length, 1, 'the old draft stays as it was');
});

test('an empty place takes a place the player has; a chosen one stays', () => {
    const answer = parseDirector(['{"scene":"","place":{"pick":"beach house","tags":"x"},"heroes":[]}']);
    assert.equal(mergeDirector(blankDraft(), answer, { places: [{ id: 'p1', name: 'Beach House' }] }).place.id, 'p1');
    const chosen = { ...blankDraft(), place: { id: 'p2', text: '' } };
    assert.equal(mergeDirector(chosen, answer, { places: [{ id: 'p1', name: 'Beach House' }] }).place.id, 'p2');
    const withRef = { ...blankDraft(), refs: [{ id: 'r', src: 'a', role: 'place', hero: '', tags: 'forest', seen: '' }] };
    assert.equal(mergeDirector(withRef, answer).place.text, '', 'the place of a reference is not overwritten by words');
});

test('the director may bring a hero from the library by name', () => {
    const answer = parseDirector(['{"heroes":[{"n":1,"pick":"Tovi"}]}']);
    const next = mergeDirector(blankDraft(), answer, { library: [{ card: 'c9', version: 'v2', name: 'Tovi Ren', aliases: ['Tovi'] }] });
    assert.equal(next.heroes[0].card, 'c9');
    assert.equal(next.heroes[0].version, 'v2');
    assert.equal(parseDirector(['not json']), null);
});

test('youth comes from the card, the own words or the director', () => {
    assert.equal(youngHero({ looks: '' }, '15 years old, short hair'), true);
    assert.equal(youngHero({ looks: 'teenage boy' }), true);
    assert.equal(youngHero({ looks: 'adult woman', young: true }), true);
    assert.equal(youngHero({ looks: 'adult woman' }, 'tall'), false);
});

test('the studio prompts have their texts', () => {
    for (const key of ['studio_director', 'studio_reference']) {
        assert.ok(CODE_PROMPT_LABELS[key]);
        assert.ok(CODE_PROMPT_DEFAULTS[key].length > 200);
    }
    assert.match(CODE_PROMPT_DEFAULTS.studio_reference, /\{\{role\}\}/);
});

test('a picture remembers who wore what and where, for the wardrobe and «Места»', () => {
    const [work] = normalizeStudio({ works: [{ src: 'w.png', cast: [{ card: 'c1', version: 'v2', name: 'Tovi', wear: 'red coat' }, { name: 'Own', wear: '' }, null], place: { tags: 'rooftop, night' } }] }).works;
    assert.deepEqual(workClothes(work), [{ card: 'c1', version: 'v2', name: 'Tovi', wear: 'red coat', outfit: '' }]);
    assert.deepEqual(workPlace(work), { id: '', tags: 'rooftop, night' });
    // An older picture: its fields say it, Russian words only through their translation.
    const [old] = normalizeStudio({ works: [{ src: 'o.png', draft: { heroes: [{ name: 'A', wear: 'синее платье', en: { wear: { from: 'синее платье', to: 'blue dress' } } }, { name: 'B', wear: 'свитер' }, { name: 'C', outfit: 'o1' }], place: { text: 'парк' }, en: {} } }] }).works;
    assert.deepEqual(workClothes(old).map(one => [one.name, one.wear, one.outfit]), [['A', 'blue dress', ''], ['C', '', 'o1']]);
    assert.deepEqual(workPlace(old), { id: '', tags: '' });
    const [picked] = normalizeStudio({ works: [{ src: 'p.png', draft: { place: { id: 'pl1', text: '' } } }] }).works;
    assert.equal(workPlace(picked).id, 'pl1');
});

test('the draft is unfinished only when its fields hold something not drawn yet', () => {
    const studio = normalizeStudio({});
    assert.equal(draftHasContent(studio.draft), false);
    assert.equal(draftUnfinished(studio.draft, []), false);
    studio.draft.wish = 'two friends at a cafe';
    assert.equal(draftUnfinished(studio.draft, []), true);
    const works = [{ stamp: draftStamp(studio.draft) }];
    assert.equal(draftUnfinished(studio.draft, works), false);
    // «Создать новое» keeps the size anyway: another size alone loses nothing.
    studio.draft.ratio = '1:1';
    assert.equal(draftUnfinished(studio.draft, works), false);
    // A prompt written by hand is hers: it would be lost.
    studio.draft.prompt = { base: 'cafe, two friends', people: [{ name: 'A', text: 'girl' }], negative: '', made: '', edited: false };
    const drawn = [{ stamp: draftStamp(studio.draft) }];
    studio.draft.prompt.people[0].text = 'girl, red scarf';
    assert.equal(draftUnfinished(studio.draft, drawn), true);
    studio.draft.prompt = null;
    studio.draft.refs.push({ id: 'r', src: 'r.png', role: 'scene', hero: '', tags: '', seen: '' });
    assert.equal(draftUnfinished(studio.draft, works), true);
    // The same fields after a save and a new load.
    const again = normalizeStudio(JSON.parse(JSON.stringify({ draft: studio.draft, works: [] })));
    assert.equal(draftStamp(again.draft), draftStamp(studio.draft));
});
