import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freedStylePictures, ownedStylePicture, picturesForStyle, setStylePicture, styleLetter, stylePicture, bigStylePictures } from '../style-pictures.js';
import { normalizeNovelAISettings } from '../novelai.js';
import { normalizeStylePresets, setModelForAllStyles } from '../generation-presets.js';
import { restoreQuickStyle, snapshotQuickStyle } from '../quick-style-editor.js';
import { resolveImageStyle } from '../image-style-selection.js';
import { chatPictures } from '../gallery-file-cleanup.js';

const file = n => 'user/images/sp-imagen-styles/look_abcdef' + n + '.jpeg';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Only pictures made by this extension are accepted', () => {
    assert.equal(ownedStylePicture('/' + file(1)), file(1));
    for (const bad of [null, 5, '', 'https://example.test/' + file(1), 'user/images/sp-imagen-styles/../look_abcdef1.jpeg', 'user/images/other/look_abcdef1.jpeg', file(1) + '?x', 'user/images/sp-imagen-styles/look_abcdef1.svg'])
        assert.equal(ownedStylePicture(bad), '');
});
test('A picture survives every tidying of the settings, a wrong one does not', () => {
    const state = normalizeStylePresets({ imageProvider: 'novelai', novelai: normalizeNovelAISettings({ styles: [{ id: 'a', name: 'A', value: 'x', picture: '/' + file(1) }, { id: 'b', name: 'B', value: 'y', picture: 'https://example.test/a.png' }] }) });
    setModelForAllStyles(state, 'nai-diffusion-5-full-medium');
    state.novelai = normalizeNovelAISettings(state.novelai);
    assert.equal(state.novelai.styles[0].picture, file(1));
    assert.ok(!('picture' in state.novelai.styles[1]));
});
test('A file is freed only when the last style that shows it lets it go', () => {
    const styles = [{ id: 'a', picture: file(1) }, { id: 'copy', picture: file(1) }, { id: 'c' }];
    assert.deepEqual(setStylePicture(styles, 'a', file(2)), []);
    assert.deepEqual(setStylePicture(styles, 'copy', ''), [file(1)]);
    assert.ok(!('picture' in styles[1]));
    assert.deepEqual(setStylePicture(styles, 'a', file(2)), [], 'the same file put again is not deleted');
    assert.equal(setStylePicture(styles, 'gone', file(3)), null);
    assert.throws(() => setStylePicture(styles, 'c', 'user/images/other/x.png'));
    assert.deepEqual(freedStylePictures(styles, styles.slice(1)), [file(2)]);
});
test('The undo of the quick editor leaves the picture alone', () => {
    const state = { imageProvider: 'universal', universalApi: {}, novelai: { styles: [{ id: 'a', name: 'A', value: 'x' }], activeStyleId: '' } }, before = snapshotQuickStyle(state, 'a');
    setStylePicture(state.novelai.styles, 'a', file(1));
    restoreQuickStyle(state, 'a', before);
    assert.equal(stylePicture(state.novelai.styles[0]), file(1));
});
test('The picture does not go into the posts or to the artist', () => {
    const activeStyle = { id: 'a', name: 'A', value: 'x', picture: file(1) };
    for (const options of [{ activeStyle }, { activeStyle, useActiveStyle: true }, { snapshotStyle: activeStyle }]) assert.deepEqual(resolveImageStyle(options), { id: 'a', name: 'A', value: 'x' });
    assert.equal(activeStyle.picture, file(1), 'the style itself is not touched');
    const index = read('index.js'), from = index.indexOf('function snapshotGenerationConfig(');
    assert.match(index.slice(from, from + 1200), /delete style\.picture;/);
    assert.match(read('media-slots.js'), /delete chosenStyle\.picture;/);
});
test('Pictures of the chat: those drawn in this style come first', () => {
    const version = (n, id) => ({ src: '/user/images/sp-imagen/image_' + n + '.png', at: n, config: { spImagenDirect: { style: { id } } } });
    const list = chatPictures([{ extra: { ness_media_slots_v2: { snapshot: { versions: [version(1, 'a'), version(2, 'b'), version(3, '')] } } } }]);
    const { list: sorted, own } = picturesForStyle(list, 'a');
    assert.deepEqual([sorted.map(item => item.at), own], [[1, 3, 2], 1]);
    assert.equal(picturesForStyle(list, '').own, 0);
});
test('The letter in place of a picture', () => {
    assert.deepEqual(['акварель', '  «3D»', '✦✦', '', undefined, '<img>'].map(styleLetter), ['А', '3', '✦', '✦', '✦', 'I']);
});
test('The editor of one picture shows the picture of the style chosen now', () => {
    assert.match(read('media-slots.js'), /refreshStyles\(`saved:\$\{saved\.id\}`\); showStyleFace\(\);/);
});
test('The panel of the floating button keeps the picture with the same box as the window', () => {
    const quick = read('quick-style-editor.js'), index = read('index.js'), box = read('style-pictures.js');
    assert.match(quick, /mountStylePictureBox\(document,\{zones:\[head,body,foot\]/);
    assert.match(index, /picture:\{\.\.\.stylePictureFiles,change:\(style,path\)=>\{\s*const free=setStylePicture\(live\(\)\.novelai\.styles,style,path\);/);
    // A picture dropped on our window must not wake the import of characters of the Tavern.
    assert.match(box, /'dragover', event => \{ if \(files\(event\)\) \{ event\.preventDefault\(\); event\.stopPropagation\(\);/);
});

test('The big view opens at the pressed style, and a copy with the same file keeps its own name', () => {
    const file = n => 'user/images/sp-imagen-styles/look_abcdef' + n + '.jpeg';
    const styles = [{ id: 'a', name: 'First', picture: file(1) }, { id: 'b', name: 'Bare' }, { id: 'c', name: 'Copy', picture: file(1) }, { id: 'd', name: 'Other', picture: file(2) }];
    assert.deepEqual(bigStylePictures(styles, 'c'), { list: [{ src: '/' + file(1), label: 'Copy' }, { src: '/' + file(2), label: 'Other' }], start: 0 });
    assert.deepEqual([bigStylePictures(styles, 'd').list.length, bigStylePictures(styles, 'd').start], [3, 2]);
    for (const id of ['b', 'gone', '']) assert.deepEqual(bigStylePictures(styles, id).list, []);
});
