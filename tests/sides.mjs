// Clothes and hairstyles from two sides: what is stored, asked for, drawn and sent into a chat picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aboutSelf, awayForAll, backWords, backPieces, facesAway, hasBack, paintWords, spoken } from '../wardrobe-paint.js';
import { ON_MANNEQUIN, englishPieces, fromBehind, lookPictures, normalizeLook, normalizeOutfit, normalizePiece, outfitFiles, outfitPicture, rememberEnglish, sideOfKey, tryOnPrompt, untranslated } from '../wardrobe-closet.js';
import { backMessages, describeBacks, keepBacks, parseBacks, staleBack, withBack, withLiveBacks, withoutWords } from '../wardrobe-sides.js';
import { mannequinPrompt } from '../wardrobe-collections.js';
import { clothesFor } from '../prompt-wardrobe.js';
import { framePrompt, frameSlots, frameWardrobe } from '../frame-clothing.js';
import { swapLooks, planReferences, referenceInstruction, shownFromBehind, chosenViews, viewOfPerson } from '../image-references.js';

const file = name => 'user/images/sp-imagen-wardrobe/wear_' + name + '.jpeg';
const DRESS = 'long black satin dress with a deep neckline', DRESS_BACK = 'long black satin dress with a back open down to the waist and thin crossed straps';
const dress = { id: 'd', slot: 'full', text: DRESS, label: 'платье', back: DRESS_BACK }, tie = { id: 't', slot: 'acc', text: 'thin red tie', label: 'галстук', back: '' }, shoes = { id: 's', slot: 'shoes', text: 'black pumps', label: 'туфли' };
const lips = { id: 'l', slot: 'makeup', text: 'cherry lipstick', label: 'помада' }, bun = { id: 'h', slot: 'hair', text: 'high bun with curtain bangs', label: 'пучок', back: 'high bun with a braid going up from the nape' };

test('the back of a thing is kept, make-up has none', () => {
    assert.equal(normalizePiece(dress).back, DRESS_BACK);
    assert.equal(normalizePiece(tie).back, '', 'not seen from there is an answer too');
    assert.equal('back' in normalizePiece(shoes), false, 'nobody has described it');
    assert.equal(normalizePiece(bun).back, bun.back);
    assert.equal('back' in normalizePiece({ ...lips, back: 'x' }), false);
    assert.equal(hasBack({ slot: 'hair', text: 'wispy curtain bangs' }), false, 'a fringe is only in front');
    assert.deepEqual(withoutWords([dress, tie, shoes, lips, bun]).map(piece => piece.id), ['s']);
    assert.deepEqual(withBack([dress, lips]).map(piece => piece.id), ['d']);
    const look = normalizeLook({ id: 'x', kind: 'hair', pieces: [bun], photoBack: file('abcdef1'), cover: 'photo-back' });
    assert.equal(look.pieces[0].back, bun.back); assert.equal(lookPictures(look, null, []).hung, file('abcdef1'));
});

test('old outfits are read and shown as before', () => {
    const old = { id: 'o', name: 'A', type: 'other', photo: file('abcdef1'), tryOns: { a: file('abcdef2') }, cover: 'tryon', pieces: [{ id: 's', slot: 'shoes', text: 'black pumps', label: 'туфли' }] }, outfit = normalizeOutfit(old);
    assert.equal('photoBack' in outfit, false); assert.deepEqual(outfit.pieces, old.pieces);
    assert.equal(outfitPicture(outfit, { key: 'a' }), file('abcdef2')); assert.equal(outfitPicture(outfit, { key: 'b' }), file('abcdef1'));
    assert.deepEqual(outfitFiles(outfit), [file('abcdef1'), file('abcdef2')]);
});

test('pictures of both sides lie side by side, and all of them are files of the outfit', () => {
    const outfit = normalizeOutfit({ id: 'o', photo: file('abcdef1'), photoBack: file('abcdef2'), tryOns: { a: file('abcdef3'), [fromBehind('a')]: file('abcdef4'), [fromBehind(ON_MANNEQUIN)]: file('abcdef5') }, cover: 'tryon-back', pieces: [dress] });
    assert.equal(outfitPicture(outfit, { key: 'a' }), file('abcdef4')); assert.equal(outfitPicture(outfit, null), file('abcdef1'));
    assert.equal(outfitFiles(outfit).length, 5);
    assert.deepEqual(sideOfKey(fromBehind(ON_MANNEQUIN)), { key: ON_MANNEQUIN, back: true }); assert.deepEqual(sideOfKey('a'), { key: 'a', back: false });
    assert.equal(normalizeOutfit({ id: 'o', photoBack: 'https://example.com/x.jpg' }).photoBack, undefined, 'only files of the wardrobe');
});

test('Russian words for the back are translated once, like the rest', () => {
    const closet = { outfits: [{ pieces: [{ id: 'd', slot: 'full', text: 'red dress', label: 'платье', back: 'шнуровка на спине' }] }], looks: [], words: {} };
    assert.deepEqual(untranslated([{ pieces: closet.outfits[0].pieces }]), ['шнуровка на спине']);
    rememberEnglish(closet, [['шнуровка на спине', 'red dress with lacing on the back']]);
    assert.equal(closet.outfits[0].pieces[0].back, 'red dress with lacing on the back');
    assert.equal(englishPieces([{ id: 'd', slot: 'full', text: 'red dress', back: 'бант' }], { 'бант': 'bow' })[0].back, 'bow');
    assert.deepEqual(spoken(shoes).filter(Boolean), ['black pumps']);
});

test('drawn from behind: the words of that side, no eyes and no lipstick', () => {
    const entry = { subject: 'girl', base: 'long brown hair, green eyes, slim' }, outfit = { partial: false }, pieces = [dress, tie, shoes, lips];
    const back = tryOnPrompt({ entry, outfit, pieces, behind: true }), front = tryOnPrompt({ entry, outfit, pieces });
    assert.match(back, /full body, character showcase, solo, standalone, from behind, facing away, back view, /); assert.ok(back.includes(DRESS_BACK)); assert.ok(back.includes('black pumps'));
    assert.doesNotMatch(back, /neckline|tie|lipstick|green eyes|looking at viewer/);
    assert.match(front, /full body, character showcase, solo, standalone, -3::/); assert.ok(front.includes(DRESS) && front.includes('thin red tie') && front.includes('green eyes')); assert.ok(!front.includes(DRESS_BACK));
    assert.ok(tryOnPrompt({ entry, outfit, pieces: [bun], behind: true }).includes('braid going up from the nape'));
    assert.match(tryOnPrompt({ entry, outfit, pieces: [lips], behind: true }), /looking at viewer/, 'a lipstick has no other side');
    assert.deepEqual(backPieces([tie, lips]), []);
});

test('the mannequin turns its back, with a template of one\'s own too', () => {
    const outfit = { partial: false, pieces: [dress, tie, lips] }, turned = mannequinPrompt({ mannequin: {}, outfit, back: true });
    assert.match(turned, /from behind, back view/); assert.doesNotMatch(turned, /front view|neckline|tie/); assert.ok(turned.includes(DRESS_BACK));
    assert.match(mannequinPrompt({ template: 'my {{mannequin}} | other, {{clothes}}', mannequin: {}, outfit, back: true }), /^from behind, back view, my /);
    assert.match(mannequinPrompt({ mannequin: {}, outfit }), /front view/);
    assert.match(mannequinPrompt({ mannequin: {}, outfit, back: true, backdrop: 'neon street at night' }), /neon street/); assert.doesNotMatch(mannequinPrompt({ mannequin: {}, outfit, back: true, backdrop: 'neon street at night' }), /boutique light/);
});

test('which words show somebody from behind', () => {
    for (const text of ['walks away, seen from behind', 'walks away from the camera', 'seen from slightly behind', 'from behind, standing', 'back view of her at the window', 'she stands facing away', 'facing away from the viewer', 'with her back to the camera', 'shot from behind', 'viewed from the back', 'full body, from behind'])
        assert.ok(facesAway(text), text);
    for (const text of ['hugs him from behind', 'steps out from behind the curtain', 'seen from behind the counter', 'facing away from the window', 'leans her back to the wall', 'pulls a card from the back of the drawer', 'looks in the rear view mirror', 'grabs her from behind and laughs', ''])
        assert.ok(!facesAway(text), text);
});

const WEAR = [DRESS, 'thin red tie', 'black pumps', 'cherry lipstick'].join(', '), words = paintWords([dress, tie, shoes, lips, bun]);
const slots = (person, more = {}) => frameSlots({ opening: 'illustration', scene: 'a hall', single: true, words, ...more, characters: [{ name: 'A', appearance: '', wardrobe: WEAR, action: '', ...person }].concat(more.others || []) }).characters[0].wardrobe;
test('a chat picture gets the side that is seen', () => {
    assert.equal(slots({ action: 'seen from behind' }), DRESS_BACK + ', black pumps');
    assert.equal(slots({ appearance: '[[NESS_VIS:a:full_back]]' }), DRESS_BACK + ', black pumps');
    assert.ok(slots({ action: 'hugs him from behind' }).startsWith(DRESS));
    assert.ok(slots({ action: 'looks at Mark, who is seen from behind' }).startsWith(DRESS), 'these words are about somebody else');
    assert.ok(slots({ appearance: '[[NESS_VIS:a:full_front]]', action: 'seen from behind' }).startsWith(DRESS), 'the marker of the library is certain');
    assert.ok(slots({ action: 'seen from behind, looking back over her shoulder' }).includes('cherry lipstick'), 'the face is seen again');
    assert.ok(slots({}, { opening: 'illustration, from behind' }).startsWith(DRESS_BACK), 'the camera stands behind everybody');
    assert.ok(slots({}, { scene: 'a hall, seen from behind' }).startsWith(DRESS_BACK));
    assert.ok(slots({}, { scene: 'a man seen from behind', others: [{ name: 'B', appearance: '', wardrobe: '', action: '' }] }).startsWith(DRESS), 'with two people the scene may be about the other one');
    assert.ok(slots({ action: 'seen from behind' }, { single: false }).startsWith(DRESS), 'a page has one record for all panels');
    assert.equal(slots({ action: 'seen from behind' }, { fit: false }), WEAR);
    assert.equal(slots({ action: 'seen from behind' }, { opening: 'upper body' }), 'black satin dress with a back open down to the waist and thin crossed straps');
});
test('notes, hair and what nobody has described', () => {
    assert.equal(backWords(DRESS + ' (torn)', words), DRESS_BACK + ' (torn)'); assert.equal(backWords('black pumps', words), undefined); assert.equal(backWords('thin red tie', words), '');
    assert.equal(slots({ action: 'seen from behind', wardrobe: 'high bun with curtain bangs (wet)' }), bun.back + ' (wet)');
    assert.equal(slots({ action: 'seen from behind', wardrobe: 'blue coat' }), 'blue coat');
    // Another outfit has the same shirt with a described back, the one put on now has none.
    const shirt = { slot: 'top', text: 'white shirt' }; assert.equal(backWords('white shirt', paintWords([{ ...shirt, back: 'white shirt with a bow' }, shirt])), undefined);
    const comma = paintWords([{ slot: 'full', text: 'red dress, lace', back: 'red dress with lacing' }]);
    assert.equal(frameWardrobe('red dress, lace, boots', '', '', null, { behind: true, words: comma }), 'red dress with lacing, boots');
});
test('the finished prompt of a director without slots', () => {
    const prompt = 'illustration, a hall | girl, A, ' + WEAR + ', seen from behind | boy, B, blue coat, looks at her', out = framePrompt(prompt, { wardrobe: [WEAR, 'blue coat'], words });
    assert.ok(out.includes(DRESS_BACK)); assert.doesNotMatch(out, /red tie|lipstick|neckline/); assert.ok(out.includes('blue coat'));
    assert.ok(framePrompt(prompt.replace('seen from behind', 'smiles'), { wardrobe: [WEAR, 'blue coat'], words }).includes(DRESS));
});

test('the photo of the back goes to the image service when the back is seen', () => {
    const outfit = { id: 'o', photo: 'front.jpg', photoBack: 'back.jpg', partial: false, pieces: [dress, tie, shoes] }, ask = (look, one = outfit) => planReferences({ looks: [{ name: 'A', names: ['A'], outfit: 'o', off: [], ...look }], outfits: [one], people: [{ name: 'A', aliases: [], portrait: 'a.png' }], pictured: ['A'], options: { sendPhotos: true, sendPortraits: true }, limit: 5 });
    const [clothes, portrait] = ask({ behind: true });
    assert.equal(clothes.source, 'back.jpg'); assert.deepEqual(clothes.worn, [DRESS_BACK, 'black pumps']);
    assert.match(referenceInstruction([clothes, portrait]), /photographed from behind[\s\S]*the face stays hidden/);
    const { photoBack, ...bare } = outfit, [only] = ask({ behind: true }, bare);
    assert.equal(only.source, 'front.jpg'); assert.match(referenceInstruction([only]), /This image shows the front/);
    const usual = ask({}); assert.equal(usual[0].source, 'front.jpg'); assert.equal('side' in usual[0], false); assert.doesNotMatch(referenceInstruction(usual), /behind/);
    const made = 'illustration | girl, A, ' + DRESS_BACK + ' | boy, B, blue coat';
    assert.ok(shownFromBehind(made, ['A'], [dress])); assert.ok(!shownFromBehind(made, ['B'], [dress])); assert.ok(!shownFromBehind(made, ['C'], [dress]));
    assert.ok(shownFromBehind('x, from behind | girl, A, red dress', ['A'])); assert.ok(!shownFromBehind('x, from behind | girl, A, red dress', ['A'], [], false));
});

test('the request about the back and its answer', async () => {
    const pieces = [dress, tie, shoes, bun], [photo] = backMessages(pieces, { imageDataUrl: 'data:image/jpeg;base64,AA' }), [guess] = backMessages(pieces);
    assert.match(photo.content[0].text, /1\. long black satin dress[\s\S]*4\. hairstyle: high bun/); assert.equal(photo.content[1].image_url.url, 'data:image/jpeg;base64,AA');
    assert.match(guess.content, /There is no photo of the back/); assert.match(backMessages(pieces, { prompt: 'MINE', tags: true })[0].content, /^MINE[\s\S]*Danbooru/);
    assert.deepEqual(parseBacks('Sure: {"items":[{"n":1,"back":"black dress, open back; seen from behind"},{"n":"2","back":""},{"n":9,"back":"x"},{"n":3}]}', pieces), { d: 'black dress open back', t: '' });
    assert.throws(() => parseBacks('{"items":[]}', pieces), /не узнала/); assert.throws(() => parseBacks('I see a dress', pieces), /I see a dress/);
    const textApi = { mode: 'direct', endpoint: 'http://x', approvedOrigin: 'http://x', apiKey: 'test', model: 'm' };
    assert.deepEqual(await describeBacks({ pieces: [shoes], textApi, generate: async () => '{"items":[{"n":1,"back":"black pumps with slim heels"}]}' }), { s: 'black pumps with slim heels' });
    await assert.rejects(describeBacks({ pieces: [shoes], textApi: {}, generate: async () => '' }), /нужна текстовая модель/);
});

test('a new look at the front photo keeps the back of the same things', () => {
    const after = keepBacks([dress, tie], [{ id: 'd', slot: 'full', text: 'black dress' }, { id: 'n', slot: 'acc', text: 'belt' }]);
    assert.equal(after[0].back, DRESS_BACK); assert.equal('back' in after[1], false);
});

test('a plain thing told in the same words from both sides proves nothing', () => {
    const belt = { id: 'b', slot: 'acc', text: 'black leather belt', back: 'black leather belt' }, sneakers = { id: 'k', slot: 'shoes', text: 'white sneakers with red laces', back: 'white sneakers' };
    const front = 'a hall | girl, A, ' + DRESS + ', black leather belt, white sneakers with red laces, facing viewer';
    assert.ok(!shownFromBehind(front, ['A'], [dress, belt, sneakers]));
    assert.ok(shownFromBehind(front.replace(DRESS, DRESS_BACK), ['A'], [dress, belt, sneakers]));
});

test('with several people "Alice is seen from behind" turns only Alice', () => {
    const prompt = 'a hall, Alice is seen from behind, Boris looks at her | girl, Alice, red dress | boy, Boris, blue coat';
    assert.ok(!shownFromBehind(prompt, ['Boris'], []));
    assert.ok(shownFromBehind('a hall, both seen from behind | girl, Alice, red dress | boy, Boris, blue coat', ['Boris'], []));
    const coat = paintWords([{ slot: 'outer', text: 'blue coat', back: 'blue coat with a half belt' }]);
    assert.ok(framePrompt(prompt, { wardrobe: ['red dress', 'blue coat'], words: coat }).endsWith('blue coat'));
    assert.ok(framePrompt(prompt.replace('Alice is seen', 'view'), { wardrobe: ['red dress', 'blue coat'], words: coat }).endsWith('blue coat with a half belt'));
    assert.equal(awayForAll('a hall, from behind, night'), 'from behind'); assert.equal(awayForAll('a cat jumps out from behind, Alice hides'), '');
});

test('the marker of the library decides the side of the photo', () => {
    const plain = 'a hall | girl, A, red dress, smiles', words = 'a hall | girl, A, red dress, seen from behind';
    assert.ok(shownFromBehind(plain, ['A'], [], true, { marker: 'upper_back' })); assert.ok(!shownFromBehind(words, ['A'], [], true, { marker: 'full_front' })); assert.ok(shownFromBehind(words, ['A'], [], true, { marker: 'none' }));
});

test('the view the director chose is remembered even when the card has no traits for it', () => {
    const asked = 'a hall | girl, Alice, [[NESS_VIS:alice:full_back]]; red dress; walks | boy, Boris, [[NESS_VIS:boris]]; blue coat | girl, Vera, grey hair; coat';
    assert.deepEqual(chosenViews(asked), [{ name: 'Alice', preset: 'full_back' }]);
    assert.deepEqual(chosenViews('[[NESS_VIS:alice:full_back]]'), []); assert.deepEqual(chosenViews(null), []);
    const areas = { views: chosenViews(asked), people: [{ name: 'Alice', preset: '' }] }, two = ' | boy, Boris; blue coat';
    const behind = (prompt, map = areas, name = 'Alice', single = true) => shownFromBehind(prompt, [name], [], single, viewOfPerson(map, [name]));
    assert.ok(behind('a hall | girl, Alice; red dress; walks' + two)); assert.ok(!behind('a hall | girl, Alice; red dress' + two, areas, 'Boris'));
    assert.ok(behind('a page | girl, Alice; red dress' + two, areas, 'Alice', false));
    // The view is chosen in the editor: it has words in the prompt and is certain.
    assert.ok(!behind('a hall | girl, Alice; red dress; walks', { ...areas, people: [{ name: 'Alice', preset: 'full_front' }] }));
    // The prompt is rewritten by hand: its words are stronger than the former choice.
    assert.ok(!behind('a hall | girl, Alice; red dress; facing viewer' + two)); assert.ok(!behind('a hall, front view | girl, Alice; red dress'));
    const front = { views: [{ name: 'Alice', preset: 'full_front' }], people: [] };
    assert.ok(behind('a hall | girl, Alice; red dress; seen from behind', front)); assert.ok(behind('a hall, from behind | girl, Alice; red dress', front)); assert.ok(!behind('a hall | girl, Alice; red dress', front));
    assert.deepEqual(viewOfPerson(undefined, ['Alice']), { marker: '', hint: '' }); assert.deepEqual(viewOfPerson({ people: [null], views: 'x' }, ['Alice']), { marker: '', hint: '' });
});

test('clothes changed in a finished picture from behind are told from behind, whatever the card has', () => {
    const closet = { outfits: [{ id: 'd', owner: 'a', pieces: [dress, tie] }], looks: [], words: {} }, prompt = 'full body, a hall | girl, Alice; blue coat; walks';
    const put = (prompt, preset) => clothesFor({ closet, outfitId: 'd', prompt, map: { frame: 'full body', people: [{ name: 'Alice', preset: '', view: '', wear: 'blue coat' }], views: [{ name: 'Alice', preset }] }, index: 0, now: 'blue coat', fit: true }).text;
    assert.equal(put(prompt, 'full_back'), DRESS_BACK); assert.equal(put(prompt, 'full_front'), DRESS + ', thin red tie');
    assert.equal(put(prompt.replace('walks', 'facing viewer'), 'full_back'), DRESS + ', thin red tie');
    assert.equal(put(prompt.replace('walks', 'seen from behind'), 'full_front'), DRESS_BACK);
});

test('a scarf added by hand to a picture from behind does not take the dress off', () => {
    const outfit = { id: 'o', photo: 'f.jpg', pieces: [dress, shoes] }, was = DRESS_BACK + ', black pumps';
    const [look] = swapLooks([{ name: 'A', names: ['A'], outfit: 'o', off: [] }], { people: [{ name: 'A', was, wear: was + ', grey scarf' }] }, () => outfit);
    assert.deepEqual(look.off, []);
    assert.deepEqual(swapLooks([{ name: 'A', names: ['A'], outfit: 'o', off: [] }], { people: [{ name: 'A', was, wear: DRESS_BACK }] }, () => outfit)[0].off, ['s']);
});

test('whose back it is', () => {
    for (const text of ['she turns back to the viewer and smiles', 'looking back towards the camera', 'seen from behind glass', 'seen from the back row']) assert.ok(!facesAway(text), text);
    for (const text of ['stands with her back to the viewer', 'her bare back to the camera', 'back turned toward us', 'at the window, back to the viewer', 'Mira’s back is to the camera']) assert.ok(facesAway(text), text);
    assert.ok(!facesAway(aboutSelf('watching Boris facing away'))); assert.ok(facesAway(aboutSelf('watching the sea, facing away')));
    assert.ok(facesAway(aboutSelf('looks at the sea standing with her back to the viewer'))); assert.ok(facesAway(aboutSelf('She looks at Boris with her back to the camera')));
});

test('brackets and commas inside the words of a garment', () => {
    const words = paintWords([{ slot: 'full', text: 'black dress (velvet)', back: 'black velvet dress with a zip' }, { slot: 'top', text: 'grey shirt, lace hem', back: 'grey shirt with a seam' }]);
    assert.equal(backWords('black dress (velvet)', words), 'black velvet dress with a zip'); assert.equal(backWords('black dress (velvet) (torn)', words), 'black velvet dress with a zip (torn)');
    assert.equal(frameWardrobe('grey shirt, lace hem (torn)', '', '', null, { behind: true, words }), 'grey shirt with a seam, torn');
    const other = paintWords([{ slot: 'full', text: 'red dress, silver belt', back: 'red dress with a bow' }, { slot: 'full', text: 'black dress, silver belt' }]);
    assert.equal(frameWardrobe('black dress, silver belt', '', '', null, { behind: true, words: other }), 'black dress, silver belt');
});

test('another thing does not inherit the back of the former one', () => {
    const now = [{ id: 'h', slot: 'hair', text: 'two long loose braids' }];
    assert.equal('back' in keepBacks([bun], now, true)[0], false); assert.equal(keepBacks([bun], [{ id: 'h', slot: 'hair', text: bun.text }], true)[0].back, bun.back);
    assert.ok(staleBack('red silk dress', 'blue silk dress', 'red silk dress with a bow')); assert.ok(!staleBack('red dress', 'long red dress with lace', 'red dress with a bow')); assert.ok(!staleBack('red dres', 'red dress', 'red dress with a bow'));
    assert.equal(normalizeOutfit({ id: 'o', newPhoto: true }).newPhoto, true); assert.equal(normalizeLook({ id: 'o', newPhoto: true }).newPhoto, true); assert.equal('newPhoto' in normalizeOutfit({ id: 'o' }), false);
});

test('the former list comes back with the backs written since then', () => {
    const { back, ...bare } = dress, back2 = withLiveBacks([bare, shoes, tie], [{ ...dress, back: 'new words' }, { ...tie, back: 'a knot' }]);
    assert.deepEqual(back2.map(piece => piece.back), ['new words', undefined, 'a knot']);
    assert.equal(withLiveBacks([dress], [{ ...bare, text: 'blue dress' }])[0].back, DRESS_BACK, 'rewritten meanwhile: the old thing returns whole');
});
