import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { favoritesFirst, isFavorite, toggleFavorite, resolveImageStyle } from '../image-style-selection.js';
import { normalizeNovelAISettings } from '../novelai.js';
import { presetFromSettings, normalizeStylePresets } from '../generation-presets.js';
import { bigStylePictures } from '../style-pictures.js';
import { dropStyles } from '../style-copies.js';
import { restoreQuickStyle, snapshotQuickStyle } from '../quick-style-editor.js';
import { phoneSettings } from '../phone-adapter.js';
import { makeDoc, mergeSettings } from '../full-copy.js';

const styles = n => Array.from({ length: n }, (_, i) => ({ id: 's' + i, name: 'Style ' + i, value: 'tag ' + i }));
const ids = list => list.map(style => style.id).join(' ');
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('Any number of styles may have a star; the last one starred is the first, the rest keep their order', () => {
    const list = styles(5);
    assert.equal(ids(favoritesFirst(list)), 's0 s1 s2 s3 s4');
    assert.equal(toggleFavorite(list, 's3'), true); assert.equal(ids(favoritesFirst(list)), 's3 s0 s1 s2 s4');
    toggleFavorite(list, 's1'); assert.equal(ids(favoritesFirst(list)), 's1 s3 s0 s2 s4');
    assert.equal(ids(list), 's0 s1 s2 s3 s4', 'the kept order does not change');
    assert.equal(toggleFavorite(list, 's1'), false); assert.equal(ids(favoritesFirst(list)), 's3 s0 s1 s2 s4');
    assert.equal(toggleFavorite(list, 'gone'), null);
    const many = styles(300); for (const style of many.slice(0, 100)) toggleFavorite(many, style.id);
    assert.equal(favoritesFirst(many).findIndex(style => !isFavorite(style)), 100); assert.equal(favoritesFirst(many)[0].id, 's99'); assert.equal(favoritesFirst(many).length, 300);
});

test('The star is kept with the style, and a strange value is not a star', () => {
    const list = styles(4); toggleFavorite(list, 's2'); list[0].favorite = 'yes'; list[1].favorite = -1; list[3].favorite = NaN;
    const kept = normalizeNovelAISettings(JSON.parse(JSON.stringify({ styles: list }))).styles;
    assert.deepEqual(kept.map(style => style.favorite), [undefined, undefined, 1, undefined]);
    const state = normalizeStylePresets({ imageProvider: 'novelai', novelai: normalizeNovelAISettings({ styles: kept }), naistera: {} });
    assert.equal(isFavorite(state.novelai.styles[2]), true);
});

test('The star goes neither to the artist nor into the posts, and ↺ of the short editor leaves it alone', () => {
    const style = { id: 'a', name: 'A', value: 'x', favorite: 2, picture: 'p' };
    for (const out of [resolveImageStyle({ activeStyle: style }), resolveImageStyle({ snapshotStyle: style }), resolveImageStyle({ activeStyle: style, useActiveStyle: true })]) assert.deepEqual(out, { id: 'a', name: 'A', value: 'x' });
    assert.match(read('index.js'), /delete style\.picture;delete style\.favorite;/); assert.match(read('media-slots.js'), /delete chosenStyle\.picture; delete chosenStyle\.favorite;/);
    const state = { imageProvider: 'novelai', novelai: normalizeNovelAISettings({ styles: styles(2) }) }, before = snapshotQuickStyle(state, 's1');
    toggleFavorite(state.novelai.styles, 's1'); restoreQuickStyle(state, 's1', before); assert.equal(isFavorite(state.novelai.styles[1]), true);
});

test('Cleaning the copies hands the star to the style that stays, and «Вернуть» takes it back', () => {
    const novelai = { styles: styles(3), activeStyleId: '' }; toggleFavorite(novelai.styles, 's2');
    const done = dropStyles(novelai, null, new Map([['s2', 's0']]));
    assert.equal(ids(favoritesFirst(novelai.styles)), 's0 s1'); assert.equal(isFavorite(novelai.styles[0]), true);
    done.undo(novelai); assert.equal(ids(novelai.styles), 's0 s1 s2'); assert.deepEqual(novelai.styles.map(isFavorite), [false, false, true]);
    // A star of its own is not replaced.
    toggleFavorite(novelai.styles, 's0'); const own = novelai.styles[0].favorite, again = dropStyles(novelai, null, new Map([['s2', 's0']]));
    assert.equal(novelai.styles[0].favorite, own); again.undo(novelai); assert.equal(novelai.styles[0].favorite, own);
});

test('Every list of styles shows the favourites first', () => {
    const list = styles(3).map((style, i) => ({ ...style, picture: 'user/images/sp-imagen-styles/look_abcdef' + i + '.png' })); toggleFavorite(list, 's2');
    assert.deepEqual(bigStylePictures(list, 's0').list.map(item => item.label), ['Style 2', 'Style 0', 'Style 1']); assert.equal(bigStylePictures(list, 's0').start, 1);
    assert.equal(ids(phoneSettings({ novelai: { styles: list } }).styles), 's2 s0 s1');
    const index = read('index.js');
    for (const part of [/for \(const style of favoritesFirst\(novelai\.styles\)\)/, /\.\.\.favoritesFirst\(state\.novelai\.styles\)\]/, /favoritesFirst\(settings\(\)\.novelai\.styles\)\.map\(style => clone/, /styles:favoritesFirst\(chat\.novelai\.styles\)/, /favoritesFirst\(state\.novelai\.styles\)\.map\(style=>/]) assert.match(index, part);
    // A new star changes the list of the floating button, also when it was put on in the window «Стили».
    assert.match(index, /map\(\(\{id,name,picture,favorite,preset\}\)=>\[id,name,picture,favorite,/);
    // A copy is a style of its own and comes without the star.
    assert.match(index, /delete copy\.favorite;/);
});

test('Of several deleted favourites the latest star stays, and a copy of everything keeps the stars', () => {
    const novelai = { styles: styles(4), activeStyleId: '' }; for (const id of ['s1', 's3', 's2']) toggleFavorite(novelai.styles, id);
    const done = dropStyles(novelai, null, new Map([['s1', 's0'], ['s2', 's0']]));
    assert.equal(ids(favoritesFirst(novelai.styles)), 's0 s3');
    done.undo(novelai); assert.equal(ids(favoritesFirst(novelai.styles)), 's2 s3 s1 s0'); assert.equal(isFavorite(novelai.styles[0]), false);
    const settings = { novelai: { styles: novelai.styles, activeStyleId: 's1' } }, doc = makeDoc({ settings });
    const back = mergeSettings({ novelai: { styles: [], activeStyleId: '' } }, doc.settings, ['styles']);
    assert.equal(ids(favoritesFirst(normalizeNovelAISettings(back.novelai).styles)), 's2 s3 s1 s0');
});

test('What is said after a press names the style, and only the rows that are seen slide', () => {
    const index = read('index.js');
    assert.match(index, /const named = '«' \+ novelai\.styles\.find\(item => item\.id === id\)\.name/);
    assert.match(index, /\(x \|\| y\) && \(seen\(was\) \|\| seen\(is\)\)/);
    assert.match(index, /if\(pencil\)reveal\(pencil\.parentElement\);else openAt\(\);/);
    assert.match(read('move-negatives.js'), /isFavorite\(style\) \? '★ '/);
});
