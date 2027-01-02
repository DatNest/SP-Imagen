import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    normalizeStudio, blankHero, blankDraft, inTags, splitTags, joinTags, safeTags, youngClothes, assemblePrompt, promptText,
    referenceMessages, referenceTags, directorBrief, parseDirector, mergeDirector, youngHero, YOUNG_NEGATIVE,
    draftHasContent, draftStamp, draftUnfinished, draftSignature, workClothes, workPlace, workSeries, workTitle, placeOff, backdropTags, takeBackdrop, showsBack,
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
    assert.deepEqual(workClothes(work), [{ card: 'c1', version: 'v2', name: 'Tovi', wear: 'red coat', outfit: '', off: 0 }]);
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

test('a whole prompt by hand stays with the draft, and a broken one is dropped', () => {
    const studio = normalizeStudio({ draft: { prompt: { base: 'a', people: [], exact: { text: 'my words | 1girl', negative: 'lowres' } } } });
    assert.deepEqual(studio.draft.prompt.exact, { text: 'my words | 1girl', negative: 'lowres' });
    assert.equal(normalizeStudio({ draft: { prompt: { base: 'a', people: [], exact: { negative: 'x' } } } }).draft.prompt.exact, null);
    assert.equal(normalizeStudio({ draft: { prompt: { base: 'a', people: [] } } }).draft.prompt.exact, null);
    // A change of the whole prompt is a new picture to draw, the old one is not «already drawn».
    const one = normalizeStudio({ draft: { wish: 'x', prompt: { base: 'a', people: [], exact: { text: 'one', negative: '' } } } }).draft;
    const two = normalizeStudio({ draft: { wish: 'x', prompt: { base: 'a', people: [], exact: { text: 'two', negative: '' } } } }).draft;
    assert.notEqual(draftStamp(one), draftStamp(two));
});

test('the Studio shows the whole request and lets the tags of a reference be changed', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /textarea', 'sps-ref-tags'/);
    assert.match(source, /editPrompt\('studio_reference'\)/);
    assert.match(source, /editPrompt\('studio_director'\)/);
    assert.match(source, /spImagenExact: \{ negative \}/);
    const client = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(client, /preview:config=>previewRequest\(config\)/);
    assert.match(client, /editPrompt:key=>openAllCodePrompts\(\{open:key\}\)/);
});

test('pieces taken off in the studio stay with the hero, and only while an outfit is chosen', () => {
    const studio = normalizeStudio({ draft: { heroes: [
        { id: 'a', name: 'A', outfit: 'o1', off: ['p1', 'p1', '', 5, 'p2'] },
        { id: 'b', name: 'B', outfit: '', off: ['p1'] },
        { id: 'c', name: 'C', outfit: 'o2', off: 'p1' },
    ] } });
    assert.deepEqual(studio.draft.heroes.map(hero => hero.off), [['p1', 'p2'], [], []]);
    assert.deepEqual(blankHero().off, []);
    // An older draft without the field is the same draft: its prompt is not made stale by the update.
    const old = normalizeStudio({ draft: { heroes: [{ id: 'a', name: 'A', outfit: 'o1' }] } }).draft;
    const none = normalizeStudio({ draft: { heroes: [{ id: 'a', name: 'A', outfit: 'o1', off: [] }] } }).draft;
    const some = normalizeStudio({ draft: { heroes: [{ id: 'a', name: 'A', outfit: 'o1', off: ['p1'] }] } }).draft;
    assert.equal(draftStamp(old), draftStamp(none));
    assert.notEqual(draftStamp(none), draftStamp(some), 'a piece off is a new picture to draw');
});

test('the studio sends what is left of the outfit and shows every outfit with its picture', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /outfitWords\(hero\.outfit, signal, \{ off: hero\.off, bare: !youngHero\(hero, entry\?\.base\) \}\)/);
    assert.match(source, /\.\.\.outfitFace\(item, person\)/);
    const client = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
    assert.match(client, /outfitWords:async\(id,signal,\{off=\[\],bare=true\}=\{\}\)=>/);
    assert.match(client, /outfitPieces:id=>/);
});

test('pictures drawn again from the same fields go in one stack, the newest first', () => {
    const work = (id, at, more = {}) => ({ id, at, stamp: 's1', prompt: 'p', negative: 'n', ratio: '2:3', names: ['A'], ...more });
    const series = workSeries([work('c', 3), work('x', 5, { prompt: 'other' }), work('a', 1), work('b', 2), work('old1', 0, { stamp: '' }), work('old2', 0, { stamp: '' }), work('wide', 4, { ratio: '16:9' })]);
    assert.deepEqual(series.map(one => one.list.map(item => item.id)), [['c', 'b', 'a'], ['x'], ['old1'], ['old2'], ['wide']]);
    assert.deepEqual(workSeries(null), []);
    assert.equal(workTitle({ draft: { wish: '  two cats\nat night' }, names: ['A'] }), 'two cats');
    assert.equal(workTitle({ draft: { wish: ' ' }, names: ['A', 'B'] }), 'A, B');
    assert.equal(workTitle({ names: [] }), 'Без героев');
});

test('what the director wrote into an empty field he may write anew; what the player wrote stays hers', () => {
    const answer = pose => ({ view: '', scene: 'x', place: { pick: '', tags: 'a roof' }, heroes: [{ n: 1, pick: '', name: '', type: '', young: false, looks: 'long hair', outfit: '', wear: 'a dress', pose }] });
    let draft = normalizeStudio({ draft: { ...blankDraft(), heroes: [{ ...blankHero(), id: 'h1' }] } }).draft;
    draft = mergeDirector(draft, answer('standing, eyes open'));
    assert.equal(draft.heroes[0].pose, 'standing, eyes open');
    assert.equal(draft.place.text, 'a roof');
    draft = normalizeStudio({ draft }).draft;
    assert.equal(draft.heroes[0].auto.pose, 'standing, eyes open', 'kept through a reload');
    draft = mergeDirector(draft, answer('lying, eyes closed'));
    assert.equal(draft.heroes[0].pose, 'lying, eyes closed');
    assert.equal(draft.heroes[0].looks, 'long hair');
    draft.heroes[0].pose = 'sitting';
    draft = mergeDirector(draft, answer('running'));
    assert.equal(draft.heroes[0].pose, 'sitting');
    draft.heroes[0].pose = 'сидит';
    draft = mergeDirector(draft, answer('sitting down'));
    assert.equal(draft.heroes[0].pose, 'сидит');
    assert.deepEqual(draft.heroes[0].en.pose, { from: 'сидит', to: 'sitting down' });
    assert.equal(draftSignature(normalizeStudio({ draft: { ...blankDraft(), heroes: [{ ...blankHero(), id: 'h', pose: 'p' }] } }).draft),
        draftSignature(normalizeStudio({ draft: { ...blankDraft(), heroes: [{ ...blankHero(), id: 'h', pose: 'p', auto: { pose: 'p' } }] } }).draft), 'who wrote it does not make a prompt stale');
});

test('the studio builds the prompt of the fields anew before every picture', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /const prompt = d\(\)\.prompt\?\.edited \? d\(\)\.prompt : await makePrompt\(signal, step\);/);
});

test('a backdrop of a collection stands instead of the place, and her words stay with the picture', () => {
    const chosen = { id: 'c1', name: 'Rain', cover: 'c.png', text: 'дождливая улица', from: 'дождливая улица', english: 'rainy street, night', withPlace: false };
    let draft = normalizeStudio({ draft: { ...blankDraft(), place: { id: '', text: 'a cafe' }, backdrop: chosen } }).draft;
    assert.deepEqual(draft.backdrop, chosen);
    assert.equal(placeOff(draft), true);
    assert.equal(backdropTags(draft), 'rainy street, night', 'the English of the collection while her words are its own');
    draft.backdrop.withPlace = true;
    assert.equal(placeOff(draft), false);
    // Her own words: the English of the collection no longer fits, they go as tags or through the director.
    draft.backdrop.text = 'misty harbour';
    assert.equal(backdropTags(draft), 'misty harbour');
    draft.backdrop.text = 'туманная гавань';
    assert.equal(backdropTags(draft), null);
    draft = mergeDirector(draft, { view: '', scene: '', title: '', backdrop: 'misty harbor', place: { pick: '', tags: '' }, heroes: [] });
    assert.equal(backdropTags(draft), 'misty harbor');
    draft.backdrop.text = '  ';
    assert.equal(backdropTags(draft), '');
    // Broken or empty ones are none; an old draft has none.
    assert.equal(normalizeStudio({ draft: { backdrop: 'x' } }).draft.backdrop, null);
    assert.equal(normalizeStudio({ draft: { backdrop: { id: '', text: ' ' } } }).draft.backdrop, null);
    assert.equal(normalizeStudio({ draft: {} }).draft.backdrop, null);
    assert.equal(draftHasContent(normalizeStudio({ draft: { backdrop: chosen } }).draft), true);
});

test('with a backdrop instead of the place the director leaves the place alone', () => {
    const answer = { view: '', scene: 'x', title: '', backdrop: '', place: { pick: 'Park', tags: 'a park' }, heroes: [] };
    const off = mergeDirector(normalizeStudio({ draft: { ...blankDraft(), backdrop: { id: 'c1', text: 'rain', from: 'rain' } } }).draft, answer);
    assert.equal(off.place.text, '');
    const both = mergeDirector(normalizeStudio({ draft: { ...blankDraft(), backdrop: { id: 'c1', text: 'rain', from: 'rain', withPlace: true } } }).draft, answer);
    assert.equal(both.place.text, 'a park');
    const brief = directorBrief({ wish: 'w', heroes: [], backdrop: { said: 'дождь', english: '' }, placeOff: true });
    assert.match(brief, /BACKDROP: .*"backdrop"/);
    assert.match(brief, /PLACE: \(not used/);
    assert.match(directorBrief({ wish: 'w', heroes: [], backdrop: { said: 'rain', english: 'rain, night' } }), /BACKDROP: .*rain, night/);
});

test('the signature of an old draft stays, a backdrop makes a new one', () => {
    const plainDraft = normalizeStudio({ draft: { ...blankDraft(), wish: 'w' } }).draft;
    const sign = draftSignature(plainDraft);
    assert.equal(draftSignature({ ...plainDraft, title: 'Name' }), sign, 'a name does not make the prompt stale');
    const behind = { ...plainDraft, backdrop: { id: 'c', text: 'rain', from: 'rain', english: '', withPlace: false, name: '', cover: '' } };
    assert.notEqual(draftSignature(behind), sign);
    assert.notEqual(draftSignature({ ...behind, backdrop: { ...behind.backdrop, withPlace: true } }), draftSignature(behind));
});

test('the director names the picture, the player may name it herself', () => {
    const answer = title => ({ view: '', scene: 'x', title, backdrop: '', place: { pick: '', tags: '' }, heroes: [] });
    let draft = normalizeStudio({ draft: { ...blankDraft(), wish: 'кафе' } }).draft;
    draft = mergeDirector(draft, answer('Утро в кафе'));
    assert.equal(draft.title, 'Утро в кафе');
    draft = normalizeStudio({ draft }).draft;
    draft = mergeDirector(draft, answer('Вечер в кафе'));
    assert.equal(draft.title, 'Вечер в кафе', 'his own name he may give anew');
    draft.title = 'Моё';
    draft = mergeDirector(draft, answer('Другое'));
    assert.equal(draft.title, 'Моё');
    draft = mergeDirector(draft, answer(''));
    assert.equal(draft.title, 'Моё');
    assert.equal(parseDirector(['{"title": "  «Утро  в кафе»  ", "heroes": []}']).title, 'Утро в кафе');
    assert.equal(parseDirector(['{"title": 5, "heroes": []}']).title, '');
    assert.match(directorBrief({ wish: 'w', heroes: [] }), /TITLE: \(empty/);
    assert.match(directorBrief({ wish: 'w', title: 'Моё', heroes: [] }), /TITLE: "Моё"/);
    assert.equal(workTitle({ draft: { title: '  Моё   имя ', wish: 'w' }, names: ['A'] }), 'Моё имя');
    assert.match(CODE_PROMPT_DEFAULTS.studio_director, /"title": ""/);
    assert.match(CODE_PROMPT_DEFAULTS.studio_director, /"backdrop": ""/);
});

test('a backdrop of the studio goes to a collection, or to a new common one', () => {
    const closet = { collections: [{ id: 'c1', owner: 'p', name: 'Old', backdrop: 'old words', backdropEnglish: 'old', coverBackdrop: true, idea: 'the idea', past: [], place: 'x' }] };
    const item = takeBackdrop(closet, { id: 'c1', text: 'дождь', english: 'rain, night' });
    assert.equal(item, closet.collections[0]);
    assert.equal(item.backdrop, 'дождь');
    assert.equal(item.backdropEnglish, 'rain, night');
    assert.equal(item.idea, '');
    assert.deepEqual(item.past, ['the idea']);
    assert.equal('place' in item, false);
    const made = takeBackdrop(closet, { text: 'sea', english: 'морe', name: 'Море' });
    assert.equal(closet.collections.length, 2);
    assert.equal(made.owner, '');
    assert.equal(made.name, 'Море');
    assert.equal(made.backdropEnglish, '', 'Russian is not English');
    assert.throws(() => takeBackdrop(closet, { id: 'gone', text: 'x' }), /больше нет/);
    assert.throws(() => takeBackdrop(closet, { text: ' ' }), /нет слов/);
    const saved = normalizeStudio({ works: [{ src: 'a.png', backdrop: { id: 'c1', said: 'дождь', tags: 'rain' }, draft: { place: { id: 'pl1', text: '' }, backdrop: { id: 'c1', text: 'дождь', from: 'дождь' } } }] }).works[0];
    assert.deepEqual(saved.backdrop, { id: 'c1', said: 'дождь', tags: 'rain' });
    assert.deepEqual(workPlace(saved), { id: '', tags: '' }, 'the place of the fields was not drawn');
    saved.draft.backdrop.withPlace = true;
    assert.equal(workPlace(saved).id, 'pl1');
});

test('the studio window shows faces in its menus and takes a picture apart', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /key: 'studio-pick-' \+ person\.card, picture: faceOfPerson\(person\)/);
    assert.match(source, /key: 'studio-place-' \+ item\.id, picture: item\.photo/);
    assert.match(source, /key: 'studio-take'/);
    assert.match(source, /dataset.key = 'studio-title'/);
    assert.match(source, /if \(!placeOff\(draft\)\) \{/);
});

test('the backdrop follows its collection, unless she changed its words; empty words give the place back', async () => {
    const { followCollection } = await import('../studio-rules.js');
    const copy = () => normalizeStudio({ draft: { backdrop: { id: 'c1', name: 'A', cover: 'a.png', text: 'дождь', from: 'дождь', english: 'rain' } } }).draft.backdrop;
    let behind = copy();
    assert.equal(followCollection(behind, { backdrop: 'дождь', backdropEnglish: 'rain', name: 'A', cover: 'a.png' }), false);
    assert.equal(followCollection(behind, { backdrop: 'снег', backdropEnglish: 'snow', name: 'B', cover: 'b.png' }), true);
    assert.deepEqual([behind.text, behind.from, behind.english, behind.name, behind.cover], ['снег', 'снег', 'snow', 'B', 'b.png']);
    behind = copy(); behind.text = 'моё';
    followCollection(behind, { backdrop: 'снег', backdropEnglish: 'snow' });
    assert.deepEqual([behind.text, behind.from], ['моё', 'снег'], 'her words stay, «Как в коллекции» gives the new ones');
    behind = copy();
    assert.equal(followCollection(behind, { backdrop: '' }), false);
    assert.equal(followCollection(behind, undefined), false);
    assert.equal(behind.text, 'дождь');
    const draft = normalizeStudio({ draft: { backdrop: { id: 'c1', text: '  ', from: 'дождь' } } }).draft;
    assert.equal(placeOff(draft), false);
    draft.backdrop.text = 'дождь';
    assert.equal(placeOff(draft), true);
});

test('an open back brings the words of the back from the library, a hero turned away only them', () => {
    for (const said of ['backless black dress', 'open-back gown', 'low back dress', 'dress with back cutout', 'showing her bare back', 'платье с открытой спиной', 'глубокий вырез на спине', 'топ без спинки'])
        assert.ok(showsBack(said), said);
    for (const said of ['bareback', 'back of the room', 'looking back over the shoulder', 'black dress, long sleeves', 'спинка стула', '']) assert.ok(!showsBack(said), said);
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /const open = \[wear, pose, \.\.\.worn\]\.some\(showsBack\)/);
    assert.match(source, /cardLook\(entry, frame \|\| 'full body', away \|\| \(open \? 'both' : false\)\)/);
    assert.match(source, /looks = joinTags\(away \? eyeless\(seen\) : seen/);
});

test('the pencil of a picture stands under «⋯» and opens its fields at once, the menu no longer holds it', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    const menu = source.slice(source.indexOf('function workMenu('), source.indexOf('function reuse('));
    assert.ok(menu.length > 0);
    assert.doesNotMatch(menu, /Изменить и нарисовать ещё/);
    assert.match(source, /editButton\(tile, work, where \+ '-work-' \+ work\.id\)/);
    assert.match(source, /editButton\(tile, last, where \+ '-stack-' \+ key\)/);
    assert.match(source, /if \(!work\.draft\) return null;/);
    assert.match(source, /control\(tile, 'Изменить и нарисовать ещё', \(\) => reuse\(edit, work\)/);
    const style = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
    assert.match(style, /\.spw-btn\.sps-work-edit \{ inset-block-start:44px; \}/);
});

test('a scene that does not reach the prompt does not turn the hero away either', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /scene = sceneFrom \? draft\.scene : '';/);
    assert.match(source, /draft\.heroes\.length === 1 && facesAway\(scene\)/);
    assert.match(source, /assemblePrompt\(\{ heroes, scene, place:/);
    assert.doesNotMatch(source, /facesAway\(draft\.scene\)/);
    for (const text of ['rubbing her lower back', '', null, 'open back of the room']) assert.equal(showsBack(text), false, String(text));
    assert.equal(showsBack('Open-Back Gown'), true);
    assert.equal(showsBack('ПЛАТЬЕ С ОТКРЫТОЙ СПИНОЙ'), true);
    assert.equal(showsBack('open_back'), true);
});

test('the bare body of a grown-up hero stands after the clothes; a young one never gets it', () => {
    const made = assemblePrompt({ heroes: [{ name: 'A', subject: 'girl', looks: 'long hair', wear: 'nude, rings, bracelets', body: 'nude, scar across chest, adult anatomy', pose: 'standing' }] });
    assert.equal(made.people[0].text, 'girl, long hair, nude, rings, bracelets, scar across chest, adult anatomy, standing');
    const young = assemblePrompt({ heroes: [{ name: 'B', subject: 'girl', looks: 'short hair', wear: 'red dress', body: 'nude, scar across chest, adult anatomy', pose: 'sitting', young: true }] });
    assert.ok(!/nude|scar across chest|adult anatomy/.test(young.people[0].text), young.people[0].text);
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /if \(entry && !young\) \{/);
    assert.match(source, /body = bareWords\(entry, all, all\.filter\(piece => !gone\.has\(piece\.id\)\), \{ behind: away \}\);/);
    assert.match(source, /const open = bareCoverage\(wear\);/);
    assert.match(source, /looks, wear, body, pose, young \}/);
});

test('a work that ends while the pictures are looked at takes its hidden scene of waiting away', () => {
    const source = readFileSync(new URL('../studio-window.js', import.meta.url), 'utf8');
    assert.match(source, /if \(view === 'home'\) \{ paintHome\(\); if \(waiting && !busy\) paintFrame\(\); return; \}/);
});
