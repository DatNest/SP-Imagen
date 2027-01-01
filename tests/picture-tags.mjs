// Posts that hold pictures of other extensions are posts: the words are read, the instruction of the picture is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onlyPicture, sameWords, withoutPictures } from '../picture-tags.js';
import { findPost, markPost, openSwipe, packSwipe } from '../picture-delivery.js';
import { homeOf, noteVariant } from '../reply-variant.js';
import { postsAbout } from '../npc-record.js';
import { stripScene } from '../reply-scene.js';
import { stripWear } from '../wardrobe-story.js';

const JSON_OF = prompt => JSON.stringify({ style: 'anime', prompt, aspect_ratio: '1:1', image_size: '1K' });
const pic = (src = '[IMG:GEN]', prompt = 'a coat on a chair', more = '') => `<img ${more}data-iig-instruction='${JSON_OF(prompt)}' src="${src}">`;
const A = 'Mira sits down at the window.', B = 'The rain goes on.';
const squeeze = text => text.replace(/\s+/g, ' ').trim();

const source = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
// Cut by the next declaration: the regular expressions inside hold brackets.
const carrier = source.slice(source.indexOf('function getCarrierRpText('), source.indexOf('function getVisibleRpText('));
const read = Function('stripScene', 'stripWear', 'onlyPicture', 'withoutPictures', carrier + '\nreturn getCarrierRpText;')(stripScene, stripWear, onlyPicture, withoutPictures);
const post = mes => ({ name: 'Mira', mes });

test('a post with a picture inside is a post, in every state of the picture', () => {
    for (const src of ['[IMG:GEN]', '/user/images/Mira/one.png', 'data:image/gif;base64,R0lGODlhAQAB', '/scripts/extensions/third-party/x/error.svg', ''])
        for (const keep of [false, true]) assert.equal(squeeze(read(post(`${A}\n\n${pic(src)}\n\n${B}`), keep)), A + ' ' + B, src);
});

test('the instruction never reaches the scene, whatever the quotes are', () => {
    const odd = [
        pic('[IMG:GEN]', "Nora's coat, the friends' table"),
        pic('[IMG:GEN]', 'she says "hi" > he nods {not json} <b>bold</b>'),
        `<img data-iig-instruction="{ "style": "anime", "prompt": "a red lamp" }" src="[IMG:GEN]">`,
        `<img data-iig-instruction="${JSON_OF('a red lamp').replace(/"/g, '&quot;')}" src="/user/images/a.png" loading="lazy" decoding="async">`,
        `<img data-iig-instruction='{"prompt":"broken "quote here","style":"x"}' src="[IMG:GEN]">`,
        `<img data-iig-instruction='{"prompt": no quotes at all}' src="[IMG:GEN]">`,
        `<IMG class="a" alt='b > c' src="[IMG:GEN]" data-iig-instruction = '${JSON_OF('a red lamp')}' />`,
        `<video controls data-iig-instruction='${JSON_OF('a red lamp')}' src="/user/images/a.mp4">no video here</video>`,
        `[IMG:GEN:${JSON_OF('a [red] lamp')}]`, '[IMG:✓:/user/images/a.png]', '[IMG:ERROR:no money]', '[VID:GEN]', '<img src="[IMG:GEN]" alt="x">',
    ];
    for (const tag of odd) {
        assert.equal(squeeze(withoutPictures(`${A}\n${tag}\n${B}`)), A + ' ' + B, tag);
        assert.equal(squeeze(withoutPictures(`${A} ${tag} ${B} ${pic()} End.`)), `${A} ${B} End.`, 'two: ' + tag);
    }
});

test('a tag cut off in the middle takes its own line only', () => {
    assert.equal(squeeze(withoutPictures(`${A}\n<img data-iig-instruction='{"style":"anime","prompt":"a long`)), A);
    assert.equal(squeeze(withoutPictures(`${A}\n<img data-iig-instruction='{"style":"anime","prompt":"a long\n\n${B}`)), A + ' ' + B);
    assert.equal(squeeze(withoutPictures(`${A}\n<img data-iig-instruction='{"prompt":"a lo\n${pic()}\n${B}`)), A + ' ' + B);
});

test('text without pictures comes back untouched', () => {
    for (const text of ['', A, 'She wrote <img src="/a.png"> and {braces}', '[HUD: one] [IMG]', null, undefined]) assert.equal(withoutPictures(text), String(text ?? ''));
    assert.equal(read(post(A)), A);
});

test('a message that is only a picture is still no post', () => {
    for (const mes of [pic(), `<div class="frame">${pic('/a.png')}<div>Вечер у окна</div></div>`, `<style>.a{color:red}</style><div>${pic()}</div>`, '[IMG:GEN]', `<figure>${pic()}<figcaption>Rain</figcaption></figure>`])
        assert.equal(read(post(mes)), '', mes);
});

test('the button under a short reply in a frame draws it, under a bare picture it does not', () => {
    const short = `<div style="color:red">«Да», — кивнула она.${pic()}</div>`;
    assert.equal(read(post(short)), '');
    assert.match(read(post(short), false, true), /кивнула/);
    for (const mes of [pic(), `<div>${pic('/a.png')}</div>`, `<style>.a{color:red}</style><div>&nbsp;${pic()}</div>`, '[IMG:GEN]']) for (const keep of [false, true]) assert.equal(read(post(mes), keep, true), '', mes);
});

test('the post is read with the number the function really has', () => {
    const collect = source.slice(source.indexOf('async function collectConfiguredRp('), source.indexOf('const tagless=') + 3000);
    assert.match(collect, /^[^\n]*endIndex=null/);
    assert.match(collect, /getCarrierRpText\(m,[^;]*,i===endIndex\)/);
});

test('what a player writes in brackets stays', () => {
    for (const text of ['[Img: закат над морем] Она молчит.', '[IMG: a sunset]', '[VID: a party]']) assert.equal(withoutPictures(text), text);
});

test('a short answer beside a picture and a whole reply in a frame are posts', () => {
    assert.match(read(post(`Да.\n${pic()}`)), /Да\./);
    assert.match(read(post(`<font color="red">Да.</font> ${pic()}`)), /Да\./);
    assert.match(read(post(`<div style="color:red">${A} She waits for a long time and says nothing at all to him.${pic()}</div>`)), /She waits/);
});

test('a long post with many pictures is read at once', () => {
    const long = ('word '.repeat(2000) + pic()).repeat(40) + "<img data-iig-instruction='{" + ' "'.repeat(20000) + `\n<img data-iig-instruction='{"p":"x `.repeat(5000), from = performance.now();
    assert.ok(!withoutPictures(long).includes('iig'));
    assert.ok(performance.now() - from < 1500);
});

test('the same post when its picture is ready: an address and new attributes change nothing', () => {
    const before = `${A}\n${pic()}\n${B}`, after = `${A}\n${pic('/user/images/one.png', 'a coat on a chair', 'loading="lazy" ')}\n${B}`;
    assert.ok(sameWords(before, after));
    assert.ok(!sameWords(before, after.replace('rain', 'snow')));
    const chat = [{ name: 'Mira', mes: 'Other', send_date: 'x' }, { name: 'Mira', mes: before, send_date: '' }], mark = markPost(chat[1], 1);
    assert.equal(findPost([chat[1], { ...chat[1], mes: after }].slice(1), mark), 0);
    assert.equal(openSwipe(packSwipe({ id: 1, count: 2, text: before }), { swipes: ['Other', after] }).text, after);
    // The variant was turned away and another one deleted: only the words can tell it.
    const message = { mes: 'Now', swipe_id: 1, swipes: [after, 'Now'], swipe_info: [] };
    assert.equal(homeOf(message, { id: 2, count: 3, text: before }).swipe, 0);
    assert.deepEqual(noteVariant({ mes: before }), { id: 0, text: before, count: 1 });
});

test('a record made before this version still finds its post', async () => {
    const { textKey } = await import('../picture-delivery.js'), mes = `${A}\n${pic()}`;
    assert.equal(findPost([{ name: 'Mira', mes, send_date: '' }], { at: 0, date: '', user: false, key: textKey(mes) }), 0);
});

test('a person named only in the picture is not in the post', () => {
    assert.equal(postsAbout([post(`${A}\n${pic('[IMG:GEN]', 'Oren with red hair')}`)], 'Oren'), '');
    assert.ok(!postsAbout([post(`Oren nods.\n${pic('[IMG:GEN]', 'Oren with red hair')}`)], 'Oren').includes('red hair'));
});
