import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ON_MANNEQUIN, normalizeCollection, roomReady, backdropFor, backdropsFor, collectionOutfits, collectionsFor, ensureCloset, normalizeOutfit, outfitPicture, repairOutfits, tryOnPrompt } from '../wardrobe-closet.js';
import { roomChanged, FACES, GLANCE, MANNEQUIN, backdropIdea, backdropInEnglish, cleanIdea, coverIdea, coverPrompt, facePictures, facePlace, grownOnly, ideaMessages, mannequinFor, mannequinPrompt, normalizeMannequin, outfitColours, personAt, plainIdea, randomOutfit, ribbons, slitSlide, turnCover } from '../wardrobe-collections.js';
import { parseVisionOutfit, visionMessages } from '../wardrobe-vision.js';
import { CODE_PROMPT_DEFAULTS, CODE_PROMPT_LABELS } from '../code-prompts.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const file = name => 'user/images/sp-imagen-wardrobe/wear_' + name + '.jpeg';
const outfit = (id, pieces = [], extra = {}) => normalizeOutfit({ id, name: id, pieces: pieces.map(([slot, text, label], n) => ({ id: id + n, slot, text, label: label || text })), ...extra });
const mira = { key: 'mira', name: 'Mira', aliases: [] }, rita = { key: 'rita', name: 'Rita', aliases: [] };

test('A damaged list of collections is repaired and points only at living outfits', () => {
    const state = { closet: { outfits: [{ id: 'a' }, { id: 'b', owner: 'mira' }], collections: [null, 5, { name: 'no id' }, { id: 'c1', name: '  Зима \n тут ', outfits: ['a', 'gone', 'a', 7, 'b'], cover: file('abcdef1'), before: 'https://example.com/x.png' }, { id: 'c1', name: 'twin' }, { id: 'c2', owner: 'rita', cover: 'user/images/other/x.png' }] } };
    const closet = repairOutfits(ensureCloset(state));
    assert.deepEqual(closet.collections.map(item => [item.id, item.name, item.outfits, item.cover, item.before]), [['c1', 'Зима тут', ['a', 'b'], file('abcdef1'), ''], ['c2', 'Новая коллекция', [], '', '']]);
    assert.deepEqual(ensureCloset({ closet: { collections: 'x' } }).collections, []);
    assert.deepEqual([collectionsFor(closet, mira).map(item => item.id), collectionsFor(closet, rita).map(item => item.id), collectionsFor(closet, undefined).map(item => item.id)], [['c1'], ['c1', 'c2'], ['c1']]);
    // A shared collection shows everyone only what they can wear.
    assert.deepEqual([collectionOutfits(closet, mira, closet.collections[0]).length, collectionOutfits(closet, rita, closet.collections[0]).length], [2, 1]);
});

test('The hanger shows the chosen picture, and a mannequin only when nothing else is there', () => {
    const look = (cover, photo, tryOns) => outfitPicture(normalizeOutfit({ id: 'x', cover, photo, tryOns }), mira);
    const photo = file('photo01'), fitted = file('fitted1'), dummy = file('dummy01');
    assert.equal(look('photo', photo, { mira: fitted, [ON_MANNEQUIN]: dummy }), photo);
    assert.equal(look('tryon', photo, { mira: fitted, [ON_MANNEQUIN]: dummy }), fitted);
    assert.equal(look('mannequin', photo, { mira: fitted, [ON_MANNEQUIN]: dummy }), dummy);
    assert.equal(look('mannequin', photo, {}), photo);
    assert.equal(look('photo', '', { [ON_MANNEQUIN]: dummy }), dummy);
    assert.equal(look('photo', '', {}), '');
});

test('Colours come from the clothes, not from the buttons', () => {
    const colours = (...pieces) => [...outfitColours(outfit('x', pieces))].sort();
    assert.deepEqual(colours(['outer', 'long black wool coat with gold buttons and white lining']), ['black']);
    assert.deepEqual(colours(['full', 'dress', 'Тёмно-синее платье с белым воротником']), ['blue']);
    assert.deepEqual(colours(['top', 'burgundy knit sweater'], ['bottom', 'dark grey trousers'], ['acc', 'gold ring']), ['grey', 'red']);
    assert.deepEqual(colours(['acc', 'серебряные серёжки']), ['grey']);
    assert.deepEqual(colours(['acc', 'pearl earrings', 'серёжки']), ['white']);
    assert.deepEqual(colours(['top', 'striped shirt', 'полосатая рубашка']), []);
    assert.equal(outfitColours(undefined).size, 0);
});

test('A random outfit is another one and is always described', () => {
    const all = [outfit('a', [['top', 'shirt']]), outfit('empty'), outfit('b', [['top', 'coat']])];
    for (const roll of [0, .3, .6, .999, 1]) {
        assert.equal(randomOutfit(all, 'a', () => roll).id, 'b');
        assert.notEqual(randomOutfit(all, '', () => roll).id, 'empty');
    }
    assert.equal(randomOutfit([all[0]], 'a').id, 'a');
    assert.equal(randomOutfit([all[1]]), null); assert.equal(randomOutfit(undefined), null);
});

test('The mannequin prompt keeps the figure and the clothes whatever the user writes', () => {
    const coat = outfit('x', [['outer', 'green parka'], ['bottom', 'beige trousers']]), figure = { figure: 'male', age: 'old', colour: 'gold', material: 'glitter' };
    const text = mannequinPrompt({ mannequin: figure, outfit: coat });
    assert.match(text, /masculine elderly and slightly stooped display mannequin in gold, covered all over in fine sparkling glitter/);
    assert.match(text, /\| other, mannequin, green parka, beige trousers$/); assert.equal(text.split('|').length, 2); assert.doesNotMatch(text, /\{\{/);
    for (const template of ['a dark attic', 'a dark attic | other', '{{clothes}} in an attic', '{{mannequin}}\nin an attic']) {
        const own = mannequinPrompt({ template, mannequin: figure, outfit: coat });
        assert.match(own, /attic/); assert.match(own, /display mannequin in gold/); assert.match(own, /green parka, beige trousers/); assert.doesNotMatch(own, /\{\{|\n/);
    }
    // "$&" in a description is a word, not a command of replace().
    assert.match(mannequinPrompt({ mannequin: {}, outfit: outfit('y', [['top', "shirt with $& and $' print"]]) }), /shirt with \$& and \$' print$/);
    assert.deepEqual(normalizeMannequin({ figure: 'toString', age: 'constructor', colour: 5 }), { figure: 'female', age: 'adult', colour: 'ivory', material: 'matte' });
    for (const group of Object.values(MANNEQUIN)) for (const [label, words] of Object.values(group)) assert.ok(label && /^[a-z -]+$/.test(words), words);
    assert.ok(CODE_PROMPT_LABELS.wardrobe_mannequin && CODE_PROMPT_LABELS.wardrobe_cover && CODE_PROMPT_DEFAULTS.wardrobe_cover);
});

test('Underwear and swimwear never go on a child or a teenage mannequin', () => {
    const closed = [[['under', 'black lace bralette']], [['full', 'red one-piece swimsuit']], [['full', 'dress', 'прозрачное платье']], [['top', 'satin corset with laces']], [['acc', 'чулки в сетку']], [['under', 'cotton slip']], [['top', 'top', 'лифчик']]];
    for (const pieces of closed) for (const age of ['child', 'teen']) {
        const item = outfit('x', pieces);
        assert.equal(grownOnly(item), true, pieces[0].join());
        assert.equal(mannequinFor({ age }, item).age, 'adult');
        for (const prompt of [mannequinPrompt({ mannequin: { age }, outfit: item }), coverPrompt({ mannequin: { age }, outfit: item })]) { assert.match(prompt, /feminine adult display/); assert.doesNotMatch(prompt, /child-size|teenager/); }
    }
    assert.equal(grownOnly(outfit('x', [['top', 'shorts']], { type: 'beach' })), true);
    for (const pieces of [[['outer', 'red coat'], ['under', 'white wool socks']], [['under', 'белые колготки']], [['top', 'striped t-shirt'], ['bottom', 'denim shorts']]]) {
        assert.equal(grownOnly(outfit('x', pieces)), false, pieces[0].join());
        assert.equal(mannequinFor({ age: 'child' }, outfit('x', pieces)).age, 'child');
    }
    // A figure chosen for one outfit is checked again for every other one.
    assert.match(read('wardrobe-show.js'), /mannequinFor\(look\(\), outfit\)/);
});

test('The cover: one scene by the text model, no letters, the clothes stay whole', async () => {
    const gown = outfit('gown', [['full', 'pale blue satin gown']]), all = [gown, outfit('empty'), outfit('coat', [['outer', 'white coat']])];
    const textApi = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' };
    let asked = '';
    const ask = answer => coverIdea({ name: 'Зимняя | сказка', wish: 'лес\nи снег', outfits: all, outfit: gown, textApi, generate: async (settings, messages) => { asked = messages[0].content; return answer; } });
    assert.equal(await ask('<think>a | b</think>```\nScene: "Snowy forest | tall pines,\n soft light."\n```'), 'Snowy forest tall pines, soft light');
    assert.match(asked, /COLLECTION NAME: Зимняя сказка\nWISH OF THE CLIENT: лес и снег\nON THE COVER: gown: pale blue satin gown/); assert.match(asked, /- coat: white coat/); assert.doesNotMatch(asked, /empty/);
    for (const bad of ['', 'ok', 'Заснеженный лес и дворец']) await assert.rejects(ask(bad), /Картинка не рисовалась/);
    await assert.rejects(coverIdea({ name: 'x', outfits: all, outfit: gown, textApi, generate: async () => { throw new Error('HTTP 500'); } }), /не придумала сцену: HTTP 500/);
    // Without a text model the cover is still possible.
    assert.match(await coverIdea({ name: 'Winter', outfits: all, outfit: gown, textApi: {}, generate: () => assert.fail('no request') }), /theme of Winter, .*blue/);
    assert.doesNotMatch(plainIdea({ name: 'Зима', outfits: [] }), /[а-я]|theme/i);
    assert.match(plainIdea({ name: 'Winter', wish: 'clock tower, red sidelight', outfits: all }), /^clock tower, red sidelight, .*clothes$/);
    assert.throws(() => plainIdea({ name: 'Winter', wish: 'башня', outfits: all }), /не рисовалась/, 'no money for a picture without the wish');
    const scene = 'a'.repeat(300) + ', ' + 'b'.repeat(300) + ', ' + 'c'.repeat(3000);
    assert.equal(cleanIdea(scene), scene);
    const prompt = coverPrompt({ entry: { subject: 'Girl', base: 'red hair,\ngreen eyes, ' }, outfit: gown, idea: 'snowy | forest' });
    assert.equal(prompt.split('|').length, 2); assert.match(prompt, /^solo, 1girl, .*without any lettering, snowy forest \| girl, red hair, green eyes, pale blue satin gown$/);
    assert.match(coverPrompt({ mannequin: {}, outfit: gown }), /^-9::face::, .* \| other, one elegant feminine adult display mannequin .*pale blue satin gown$/);
});

test('One backdrop of a collection goes to every picture of its outfits', () => {
    const closet = repairOutfits(ensureCloset({ closet: {
        outfits: [{ id: 'a' }, { id: 'n', backdrop: 'none' }, { id: 'z', backdrop: 'c2' }, { id: 'gone', backdrop: 'deleted' }, { id: 'free' }],
        collections: [{ id: 'c0', outfits: ['a', 'free'] }, { id: 'c1', backdrop: ' pale\n blue ', outfits: ['a', 'n', 'z', 'gone'] }, { id: 'c2', backdrop: 'gold', outfits: ['a', 'z'] }, { id: 'c3', owner: 'rita', backdrop: 'red', outfits: ['a', 'free'] }],
    } }));
    const from = (id, open, who = mira) => backdropFor(closet, who, closet.outfits.find(item => item.id === id), open)?.id || null;
    assert.equal(closet.collections[1].backdrop, 'pale blue');
    assert.deepEqual([from('a'), from('a', 'c2'), from('a', 'c0'), from('z'), from('z', 'c1'), from('n', 'c1'), from('gone'), from('free')], ['c1', 'c2', 'c1', 'c2', 'c2', null, 'c1', null]);
    assert.equal(from('free', '', rita), 'c3', 'the collection of another person is not used');
    assert.equal(backdropsFor(closet, mira, closet.outfits[0]).length, 2);

    // An outfit that lies in no collection can take the backdrop of any of them, or have its own words.
    const free = closet.outfits.find(item => item.id === 'free');
    assert.deepEqual(backdropsFor(closet, mira, free).map(item => item.id), ['c1', 'c2']);
    assert.deepEqual(backdropsFor(closet, mira, closet.outfits.find(item => item.id === 'z')).map(item => item.id), ['c1', 'c2']);
    free.backdrop = 'c2'; assert.equal(from('free'), 'c2'); assert.equal(from('free', 'c0'), 'c2');
    free.backdrop = 'c3'; assert.equal(from('free'), null, 'not of another person');
    free.backdrop = 'own'; assert.equal(from('free'), null, 'no words yet: the plain backdrop');
    free.behind = 'night street'; free.behindEnglish = 'x';
    assert.deepEqual(backdropFor(closet, mira, free, 'c0'), { id: 'free', own: true, backdrop: 'night street', backdropEnglish: 'x' });
    const long = 'word '.repeat(900).trim(), kept = normalizeOutfit({ id: 'k', backdrop: 'own', behind: ' ' + long + '\n', behindEnglish: 'y' });
    assert.deepEqual([kept.backdrop, kept.behind, kept.behindEnglish], ['own', long, 'y'], 'kept whole');
    assert.equal('behind' in normalizeOutfit({ id: 'k', behind: '  ' }), false);

    const entry = { subject: 'girl', base: 'red hair' }, coat = outfit('x', [['outer', 'green parka']]);
    const tried = backdrop => tryOnPrompt({ entry, outfit: coat, pieces: coat.pieces, backdrop });
    assert.equal(tried(), '1girl, full body, character showcase, solo, standalone, -3::foreshortening, dynamic camera angle, bird eye view, worm eye view, dramatic camera angle::, simple background | girl, red hair, green parka');
    assert.equal(tried(' pale blue | snow,\n'), '1girl, full body, character showcase, solo, standalone, -3::foreshortening, dynamic camera angle, bird eye view, worm eye view, dramatic camera angle::, pale blue snow | girl, red hair, green parka');
    assert.match(mannequinPrompt({ mannequin: {}, outfit: coat }), /, plain seamless backdrop, /);
    for (const template of ['', '{{mannequin}} in a shop, {{clothes}}', 'a shop | other, {{clothes}}', '{{backdrop}} | {{clothes}}']) {
        const text = mannequinPrompt({ template, mannequin: {}, outfit: coat, backdrop: 'pale $& blue | snow' });
        assert.match(text, /pale \$& blue snow/); assert.doesNotMatch(text, /plain seamless|\{\{/); assert.ok(text.split('|').length <= 2, text);
        if (text.includes('|')) assert.match(text.split('|')[0], /pale \$& blue snow/, 'the backdrop belongs to the scene');
    }
    assert.doesNotMatch(mannequinPrompt({ template: 'a shop', mannequin: {}, outfit: coat }), /backdrop/, 'an own template is not changed without need');
});

test('The light of the backdrop is not argued with on the mannequin', () => {
    const coat = outfit('x', [['outer', 'green parka']]), drawn = (backdrop, template = '') => mannequinPrompt({ template, mannequin: {}, outfit: coat, backdrop });
    for (const own of ['red and blue side lighting, blurred clock tower', 'park at sunset', 'warm light from behind', 'neon street', 'soft light', 'rim light']) assert.doesNotMatch(drawn(own), /boutique light|soft shadow on/, own);
    for (const plain of ['', 'pale blue, light snow', 'light blue wall', 'brick wall']) assert.match(drawn(plain), /soft boutique light, .+ soft shadow on the floor/, plain);
    assert.match(drawn('neon street', 'soft boutique light, {{mannequin}}, {{backdrop}} | {{clothes}}'), /^soft boutique light/, 'an own template is not changed');
});

test('The backdrop is invented by one request or typed by hand', async () => {
    const textApi = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' }, outfits = [outfit('gown', [['full', 'pale blue satin gown']])];
    let asked = '', times = 0;
    const answer = text => async (settings, messages) => { times++; asked = messages[0].content; return text; };
    assert.equal(await backdropIdea({ name: 'Зима', wish: 'снег', previous: 'grey wall', idea: 'ice hall', outfits, textApi, generate: answer('Backdrop: "Pale blue | gradient, soft light."') }), 'Pale blue gradient, soft light');
    assert.match(asked, /COLLECTION NAME: Зима\nWISH OF THE CLIENT: снег\nALREADY OFFERED, DRAW THE SAME WISH IN ANOTHER WAY: grey wall\nOUTFITS:\n- pale blue satin gown\n\nTHE WISH OF THE CLIENT DECIDES/); assert.equal(times, 1);
    // An edited prompt that wants a plain wall does not beat the words of the user either.
    await backdropIdea({ prompt: 'Only a white studio.', name: 'x', wish: 'башня с часами', outfits, textApi, generate: answer('clock tower') }); assert.match(asked, /^Only a white studio\.[^]+stronger than every rule above/);
    await backdropIdea({ name: 'Зима', previous: 'grey wall', idea: 'ice hall', outfits, textApi, generate: answer('pale blue') }); assert.match(asked, /SCENE OF THE COVER: ice hall\nALREADY OFFERED, INVENT A DIFFERENT ONE: grey wall/);
    await backdropIdea({ name: 'Зима', outfits: [], textApi, generate: answer('pale blue') }); assert.doesNotMatch(asked, /WISH OF|SCENE OF|ALREADY|OUTFITS:/); assert.match(asked, /simple studio backdrop/);
    for (const bad of ['', '...', 'Голубой фон']) await assert.rejects(backdropIdea({ name: 'x', outfits, textApi, generate: answer(bad) }), /ответила не то/);
    await assert.rejects(backdropIdea({ name: 'x', outfits, textApi, generate: async () => { throw new Error('HTTP 500'); } }), /HTTP 500/);
    assert.equal(await backdropIdea({ name: 'x', outfits, textApi, generate: answer('soft fog, '.repeat(60) + 'the end') }), 'soft fog, '.repeat(60) + 'the end');
    assert.equal(await backdropInEnglish({ text: 'красный', textApi, generate: answer('red') }), 'red');
    // Without a text model: colours of the clothes, but a wish is never silently ignored.
    const silent = () => assert.fail('no request');
    assert.equal(await backdropIdea({ name: 'x', outfits, textApi: {}, generate: silent }), 'plain seamless backdrop in soft muted blue, soft studio light');
    for (const wish of ['снег', 'a clock tower at sunset']) await assert.rejects(backdropIdea({ name: 'x', wish, outfits, textApi: {}, generate: silent }), /подключи текстовую модель/, 'words are never replaced by a grey wall');
    await assert.rejects(backdropInEnglish({ text: 'снег', textApi: {}, generate: silent }), /впиши фон по-английски/);
});

test('A picture is turned to the person, wherever the person stands', () => {
    const [w, h] = GLANCE;
    // A plain picture: a wall, a head with shoulders at `x`, and optionally a bright window.
    const scene = ({ x = null, skin = [236, 188, 160], wall = [90, 120, 150], window = null, body = null }) => {
        const pixels = new Uint8ClampedArray(w * h * 4);
        for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
            const near = x !== null && Math.abs(px - x * w) < 4 && py > 8 && py < 22, dress = x !== null && Math.abs(px - x * w) < 7 && py >= 22;
            const colour = near ? skin : dress ? body || [60, 60, 130] : window !== null && Math.abs(px - window * w) < 6 && py > 5 && py < 30 ? [250, 250, 240] : wall;
            pixels.set([...colour, 255], (py * w + px) * 4);
        }
        return pixels;
    };
    for (const skin of [[250, 222, 205], [236, 188, 160], [176, 120, 88], [96, 60, 42]]) for (const x of [.15, .4, .5, .85])
        assert.ok(Math.abs(personAt(scene({ x, skin, window: x < .5 ? .8 : .2 })) - x) < .06, skin + ' at ' + x);
    assert.ok(Math.abs(personAt(scene({ x: .75, wall: [214, 160, 130], skin: [250, 222, 205] })) - .75) < .1, 'a wall of the colour of skin is not a person');
    assert.ok(Math.abs(personAt(scene({ x: .25, skin: [235, 235, 235] })) - .25) < .1, 'a mannequin has no skin');
    assert.ok(Math.abs(personAt(scene({})) - .5) < .5, 'an empty picture breaks nothing');

    // The person has to get into the visible part from any place, and the picture never leaves its frame.
    for (const focus of [0, .1, .5, .8, 1]) for (const wide of [1, .5, .33, .2]) for (const ratio of [2 / 3, 1, 1.5]) for (const at of [.3, .5, .7]) {
        const place = facePlace(focus, ratio, wide, at) / 100, share = Math.min(1, .72 * wide / ratio), left = place * (1 - share);
        assert.ok(place >= 0 && place <= 1); assert.ok(focus >= left - .001 && focus <= left + share + .001, [focus, wide, ratio, at].join());
    }
    assert.equal(facePlace(.9, 2 / 3), 50, 'a whole upright picture has nothing to turn');
    // The slit of a closed card is 82 of 340 px: it stays on the picture, and the person is in it unless the picture ends there.
    for (const focus of [0, .1, .3, .5, .75, 1]) for (const ratio of [2 / 3, 1, 1.5]) {
        const share = Math.min(1, .72 / ratio), x = (focus - facePlace(focus, ratio) / 100 * (1 - share)) / share, slit = .5 - slitSlide(focus, ratio) / 100;
        assert.ok(slit - .1206 >= -.001 && slit + .1206 <= 1.001, 'no empty edge'); assert.ok(Math.abs(x - slit) <= .1206, [focus, ratio].join());
    }
});

test('The player chooses how a collection without a cover looks', () => {
    assert.deepEqual(Object.keys(FACES), ['strips', 'fan', 'ribbons']);
    assert.equal(ensureCloset({}).options.face, 'strips');
    for (const face of Object.keys(FACES)) assert.equal(ensureCloset({ closet: { options: { face } } }).options.face, face, 'the choice is saved');
    for (const face of ['', 'toString', null, 7]) assert.equal(ensureCloset({ closet: { options: { face } } }).options.face, 'strips');
    const view = read('wardrobe-window.js'), show = read('wardrobe-show.js'), css = read('style.css');
    assert.match(view, /closet\(\)\.options = \{[^}]*track: track\.value, face, photoPause: seconds, coverHeat: [^}]*\}/, 'saving the settings keeps the look');
    for (const face of Object.keys(FACES)) assert.ok(css.includes('[data-face=' + face + '] > i'), face);

    const outfits = ['new', 'mid', 'bare', 'old'].map(id => ({ id })), src = outfit => outfit.id === 'bare' ? '' : outfit.id === 'old' ? 'mid.png' : outfit.id + '.png';
    assert.deepEqual(facePictures({}, outfits, src), ['new.png', 'mid.png'], 'the same file is not shown twice');
    assert.deepEqual(facePictures({ front: 'mid' }, outfits, src), ['mid.png', 'new.png']);
    for (const front of ['bare', 'taken out', '']) assert.equal(facePictures({ front }, outfits, src)[0], 'new.png');
    assert.deepEqual(facePictures({ front: 'mid' }, outfits, src, 1), ['mid.png']); assert.deepEqual(facePictures({}, [], src), []);
    const closet = repairOutfits(ensureCloset({ closet: { outfits: [{ id: 'a' }], collections: [{ id: 'c', outfits: ['a'], front: 'a' }, { id: 'd', front: 5 }] } }));
    assert.deepEqual(closet.collections.map(item => item.front), ['a', ''], 'the outfit in front is saved');

    for (const n of [2, 3, 4, 5]) {
        const list = ribbons(n);
        // The corners of the card on the card itself: every ribbon starts where the last one ended, from edge to edge.
        const on = list.map(x => x.clip.match(/-?[\d.]+(?=% (?:0|100%))/g).map(p => x.left + p * x.width / 100));
        assert.ok(on[0][0] <= 1 && on[0][3] <= 0 && on.at(-1)[1] >= 100 && on.at(-1)[2] >= 99, 'no empty corner');
        on.slice(1).forEach((x, i) => { assert.ok(Math.abs(x[0] - on[i][1] - 1) < .05); assert.ok(Math.abs(x[3] - on[i][2] - 1) < .05); });
        assert.ok(list.every(x => x.left >= 0 && x.left + x.width <= 100.01 && x.at > 0 && x.at < 1));
    }
    assert.match(show, /cover\.addEventListener\('error', own/, 'a lost cover gives way to the pictures');
    for (const gone of ['spw-fan', 'spw-patch', 'spw-zip']) { assert.ok(!show.includes(gone), gone); assert.ok(!css.includes(gone), gone); }
});

test('Collections cost nothing without a second click and never delete clothes', () => {
    const show = read('wardrobe-show.js'), view = read('wardrobe-window.js');
    assert.equal(show.match(/kit\.drawImage\(/g).length, 2);
    assert.match(show, /'Нарисовать 1 картинку\?', \(\) => draw\(\)\)/); // An outfit is drawn with one press: the price is written on that button.
    assert.match(show, /'draw-go' \}\);\n\s+paintIt\.disabled = busy \|\| nothing; if \(!busy\) el\('small', '', nothing \? 'отметь хотя бы одну вещь' : '1 картинка', paintIt\);/);
    const remove = show.slice(show.indexOf('async function remove('), show.indexOf('async function setCover('));
    assert.doesNotMatch(remove, /outfits\s*=|removeOutfit/);
    assert.match(view, /for \(const item of closet\(\)\.collections\) item\.outfits = item\.outfits\.filter/);
    assert.match(view, /mover \|\| view\?\.child \|\| !event\.dataTransfer/);
    for (const name of ['wardrobe-show.js', 'wardrobe-collections.js']) assert.doesNotMatch(read(name), /\(\?<[=!]/, 'older Safari cannot read lookbehind');
});

test('What arrives late stays with the collection it was meant for', () => {
    const show = read('wardrobe-show.js'), view = read('wardrobe-window.js');
    const make = view.slice(view.indexOf('function newOutfit('), view.indexOf('function lookLater(')), photos = view.slice(view.indexOf('async function addPhotos('), view.indexOf('function foreignRails('));
    assert.doesNotMatch(make, /adopt/, 'moved outfits and clothes from the story go to no collection');
    assert.ok(photos.indexOf('show.opened()') > 0 && photos.indexOf('show.opened()') < photos.indexOf('for (const'), 'the collection is remembered before the first upload');
    assert.match(photos, /show\.adopt\(outfit, bag\)/);
    // The backdrop on the screen is the one that is drawn, whatever is opened meanwhile.
    assert.match(view, /tryOn = \(person, id, open = show\.opened\(\), back = false, without = null, view = ''\)/); assert.match(show, /drawMannequin = \(id, who, open = inside, back = false, without = new Set\(\), view = ''\)/);
    // Typed words are kept before the rail is drawn again.
    assert.ok(show.indexOf('child.leave?.()') > 0 && show.indexOf('child.leave?.()') < show.indexOf('kit.render(); if (!kit.view().editor)'));
});

test('A cover that was put aside survives the next one', () => {
    const item = { cover: '', before: 'good' };
    assert.equal(turnCover(item, 'new'), ''); assert.deepEqual(item, { cover: 'new', before: 'good', shot: null });
    assert.equal(turnCover(item, 'newer'), 'good'); assert.deepEqual(item, { cover: 'newer', before: 'new', shot: null, shotBefore: null });
    const first = { cover: '', before: '' }; assert.equal(turnCover(first, 'a'), ''); assert.deepEqual(first, { cover: 'a', before: '', shot: null });
});

test('Underwear, nightwear and swimwear in other words are for adult mannequins too', () => {
    for (const [text, label] of [['black lace bodysuit', 'кружевное боди'], ['satin nightgown', 'ночная сорочка'], ['blue swim trunks', 'плавки'], ['one-piece swimwear', 'купальный костюм'], ['white monokini', 'монокини'], ['lace teddy', 'боди'], ['cotton briefs', 'трусы'], ['x', 'ночная рубашка']])
        assert.equal(grownOnly(outfit('x', [['full', text, label]])), true, text);
    for (const [text, label] of [['teddy coat', 'плюшевая шуба'], ['white cotton shirt', 'белая сорочка'], ['warm padded jumpsuit', 'тёплый комбинезон'], ['fitted bodice dress', 'платье'], ['short boxy jacket', 'куртка']])
        assert.equal(grownOnly(outfit('x', [['full', text, label]])), false, text);
});

test('Denim is blue only when no other colour is named', () => {
    const of = (text, label = '') => [...outfitColours(outfit('x', [['full', text, label]]))].sort();
    assert.deepEqual(of('black skinny jeans', 'чёрные джинсы'), ['black']); assert.deepEqual(of('denim jacket', 'джинсовка'), ['blue']);
    assert.deepEqual(of('small sweater', 'малая кофта'), []); assert.deepEqual(of('silk dress', 'алая юбка'), ['red']);
});

test('The backdrop of a collection goes into the scene of its cover only when the player asks for it', async () => {
    const outfit = { id: 'a', name: 'Set', type: 'casual', pieces: [{ id: '1', slot: 'full', text: 'blue linen dress', label: 'платье', on: true }] };
    const say = extra => ideaMessages({ name: 'Autumn', outfits: [outfit], outfit, past: ['old stairs, low angle'], number: 1, ...extra })[0].content;
    const without = say({}), both = say({ backdrop: 'rainy pier at dusk', wish: 'a red umbrella' }), alone = say({ backdrop: 'rainy pier at dusk' });
    assert.ok(!/BACKDROP OF THE COLLECTION/.test(without));
    assert.ok(alone.includes('BACKDROP OF THE COLLECTION: rainy pier at dusk'));
    assert.ok(alone.includes('Only what the client names in the backdrop stays') && !/the wish wins/i.test(alone));
    assert.ok(both.includes('names in the wish and in the backdrop stays') && both.includes('the wish wins'));
    // The wish is still the last word.
    assert.ok(both.indexOf('THE WISH OF THE CLIENT DECIDES') > both.indexOf('THE BACKDROP OF THE COLLECTION'));

    const plainWords = { name: 'Autumn', outfits: [outfit], outfit, textApi: {}, context: null };
    assert.match(await coverIdea({ ...plainWords, backdrop: 'rainy pier | dusk' }), /rainy pier dusk/, 'without a text model the words go as they are');
    await assert.rejects(coverIdea({ ...plainWords, backdrop: 'старый причал' }), /Учитывать фон в обложке/);

    const saved = value => repairOutfits(ensureCloset({ closet: { outfits: [], collections: [{ id: 'c1', name: 'A', backdrop: 'pier', coverBackdrop: value }] } })).collections[0].coverBackdrop;
    assert.deepEqual([saved(true), saved(undefined), saved('yes')], [true, false, false]);

    const view = readFileSync(new URL('../wardrobe-show.js', import.meta.url), 'utf8');
    assert.match(view, /behindCover\(item\) !== backdrop \|\| item\.coverBackdrop && staleRoom\(item\)\) continue;/, 'words changed while the model was thinking: once more');
    assert.equal(view.match(/\.backdropEnglish = ''/g).length, 1, 'every change of the backdrop goes through setBackdrop and ends the old scene');
});

test('Clothes are described with Danbooru tags only when the player asks for it, and a list of tags stays one garment', () => {
    const text = (...rest) => visionMessages('data:x', '', '', ...rest)[0].content[0].text;
    assert.ok(!/DANBOORU/i.test(text(true)));
    assert.ok(/DANBOORU TAGS/.test(text(true, true)) && /DANBOORU TAGS/.test(text(false, true)));
    const read = (en, tags) => parseVisionOutfit(JSON.stringify({ name: 'Образ', type: 'casual', complete: true, items: [{ slot: 'top', en, ru: 'водолазка' }] }), true, tags).pieces.map(piece => piece.text);
    assert.deepEqual(read('black_turtleneck, long_sleeves, tight sleeves', true), ['black turtleneck with long sleeves and tight sleeves']);
    assert.deepEqual(read('black turtleneck with long sleeves, tight sleeves', true), ['black turtleneck with long sleeves and tight sleeves']);
    assert.deepEqual(read('black turtleneck with long sleeves', true), read('black turtleneck with long sleeves', false));
    assert.deepEqual([ensureCloset({}).options.tagWords, ensureCloset({ closet: { options: { tagWords: true } } }).options.tagWords], [false, true]);
    const view = readFileSync(new URL('../wardrobe-window.js', import.meta.url), 'utf8');
    assert.match(view, /closet\(\)\.options = \{[^}]*tagWords: tagWords\.checked/, 'the settings keep the choice');
});

test('A place stands behind one outfit, the words of the player wait beside it', () => {
    const kept = normalizeOutfit({ id: 'k', backdrop: 'place', behind: 'мой фон', place: { id: 'p1', name: 'Таверна', text: ' A low tavern ', english: '', more: 1 } });
    assert.deepEqual(kept.place, { id: 'p1', name: 'Таверна', text: 'A low tavern', english: '' });
    const closet = { outfits: [kept], collections: [] };
    assert.deepEqual(backdropFor(closet, { key: 'c1' }, kept), { id: 'k', own: true, place: true, backdrop: 'A low tavern', backdropEnglish: '' });
    assert.equal(backdropFor(closet, { key: 'c1' }, { ...kept, backdrop: 'own' }).backdrop, 'мой фон');
    assert.equal(backdropFor(closet, { key: 'c1' }, { ...kept, place: undefined }), null);
    for (const place of [undefined, null, 'x', {}, { text: ' ' }, { text: 5 }]) assert.equal('place' in normalizeOutfit({ id: 'k', place }), false);
});

test('What the player wants otherwise goes into the words of the place, and only while it is answered', () => {
    const room = { id: 'p1', name: 'Таверна', text: 'Sunny tavern', english: '', wish: 'дождь', applied: 'дождь', changed: 'Rainy tavern' };
    const behind = place => backdropFor({ outfits: [], collections: [] }, { key: 'c1' }, normalizeOutfit({ id: 'k', backdrop: 'place', place })).backdrop;
    assert.equal(behind(room), 'Rainy tavern'); assert.equal(behind({ ...room, wish: '' }), 'Sunny tavern'); assert.equal(behind({ ...room, wish: 'снег' }), 'Sunny tavern');
    assert.deepEqual([roomReady(room), roomReady({ ...room, wish: '' }), roomReady({ ...room, wish: 'снег' }), roomReady({ ...room, changed: '' }), roomReady(undefined)], [true, true, false, false, true]);
    assert.deepEqual(normalizeCollection({ id: 'c', backdrop: 'Rainy tavern', place: { ...room, before: 'мой фон', extra: 1 } }).place, { ...room, before: 'мой фон' });
    assert.equal('place' in normalizeCollection({ id: 'c', backdrop: '', place: room }), false);
});
test('The request throws the old light away and keeps the place', async () => {
    let sent = ''; const textApi = { mode: 'direct', endpoint: 'http://127.0.0.1:1/v1', apiKey: 'k', model: 'm', approvedOrigin: 'http://127.0.0.1:1' };
    const text = await roomChanged({ text: 'Sunny tavern,\nhearth on the left', wish: 'дождь,\nмрачно', textApi, generate: async (_, messages) => { sent = messages[0].content; return 'Backdrop: gloomy tavern | rain'; } });
    assert.equal(text, 'gloomy tavern rain'); assert.match(sent, /goes away completely/); assert.ok(sent.endsWith('DESCRIPTION: Sunny tavern, hearth on the left\nWISH OF THE CLIENT: дождь, мрачно'));
    await assert.rejects(roomChanged({ text: 'x', wish: 'y', textApi, generate: async () => 'Не могу' }), /ответила не то/);
    await assert.rejects(roomChanged({ text: 'x', wish: 'y', textApi: {} }), /подключи текстовую модель/);
});
