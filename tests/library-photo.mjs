import { insertVisibleAppearance } from '../appearance-visibility.js';
import { applyEntryImport, createEntryExport, parseEntryImport } from '../library-entry-transfer.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { forgottenPhotos, libraryPhoto, ownedPhotoPath, photoShown, setLibraryPhoto, withoutPhotos } from '../library-photo.js';
import { UNDER_CLOTHES, addAppearance, isKnown, knownLines, parseAppearance } from '../appearance-photo.js';
import { resolveLibraryEntry, writeLibraryVersion, libraryVersionSignature } from '../library-versions.js';
import { artistNote, forNewVersion, freeLabel } from '../library-photo-view.js';
import { planReferences } from '../image-references.js';
import { readFileSync } from 'node:fs';

const one = 'user/images/sp-imagen-people/face_abc123def.jpeg', two = 'user/images/sp-imagen-people/face_zzz123def.jpeg';
test('Every version has a photo of its own, and only our files are accepted', () => {
    const card = { name: 'Mira', base: 'x', versions: { v: { label: 'Winter', appearance: { base: 'y' } } } };
    setLibraryPhoto(card, 'main', one, true); setLibraryPhoto(card, 'v', two, false);
    assert.equal(libraryPhoto(resolveLibraryEntry(card, 'v')), two);
    assert.equal(photoShown(resolveLibraryEntry(card, 'v')), false);
    assert.equal(photoShown(resolveLibraryEntry(card, 'main')), true);
    setLibraryPhoto(card, 'v', '', true);
    assert.deepEqual(Object.keys(card.versions.v.appearance), ['base']);
    assert.throws(() => setLibraryPhoto(card, 'main', 'https://example.com/a.png', true));
    for (const path of ['user/images/x/face_abc123def.jpeg', '../' + one, one + '?x', 5, null]) assert.equal(ownedPhotoPath(path), '');
    assert.equal(JSON.stringify(withoutPhotos(card)).includes('sp-imagen-people'), false);
    assert.equal(libraryPhoto(card), one);
});
test('A file is forgotten only when no save mentions it', () => {
    assert.deepEqual(forgottenPhotos([JSON.stringify({ a: one, b: two })], [JSON.stringify({ a: one }), undefined]), [two]);
    assert.deepEqual(forgottenPhotos([one], [null, one]), []);
});

const answer = 'Sure! ' + JSON.stringify({ subject: 'girl', items: [
    { part: 'hair', where: '', tag: 'long ash hair', text: 'long ash hair in loose waves', ru: 'пепельные волосы' }, { part: 'face', where: '', tag: 'grey eyes', text: 'calm grey eyes', ru: 'серые глаза' },
    { part: 'hairstyle', where: '', tag: 'side braid', text: 'a side braid', ru: 'коса' }, { part: 'mark', where: 'chest', tag: 'rose tattoo', text: 'a small rose tattoo', ru: 'тату' },
    { part: 'mark', where: 'face', tag: 'nose ring', text: 'a thin nose ring piercing', ru: 'пирсинг носа' }, { part: 'body', where: '', tag: 'wearing a red dress', text: 'wearing a red dress', ru: 'платье' }] });
test('The answer: clothes and hairstyle are not ticked, a piercing is', () => {
    const seen = parseAppearance(answer), on = tag => seen.items.find(item => item.tag === tag)?.on;
    assert.equal(seen.subject, 'girl');
    assert.deepEqual([on('long ash hair'), on('side braid'), on('nose ring'), Boolean(on('wearing a red dress'))], [true, false, true, false]);
    assert.equal(seen.items.find(item => item.tag === 'rose tattoo').section, UNDER_CLOTHES);
    assert.throws(() => parseAppearance('I cannot help'));
});
test('New lines are added after the old text and nothing comes twice', () => {
    const seen = parseAppearance(answer), picked = seen.items.filter(item => item.on), fresh = addAppearance({ base: '' }, picked);
    assert.match(fresh.base, /long ash hair/); assert.doesNotMatch(fresh.base, /rose tattoo/);
    assert.ok(fresh.appearanceSkin.tags.some(tag => tag.text === 'rose tattoo'));
    const old = { name: 'Mira', base: 'grey eyes, tall' }, more = addAppearance(old, picked);
    assert.ok(more.base.startsWith('grey eyes, tall, ')); assert.equal(more.base.match(/grey eyes/g).length, 1); assert.equal(old.base, 'grey eyes, tall');
    assert.ok(isKnown(knownLines(old), seen.items.find(item => item.tag === 'grey eyes')));
    const card = writeLibraryVersion({ name: 'Mira', base: 'x', versions: {} }, 'main', more);
    assert.equal(card.base, more.base);
});
test('A version gets a free name', () => { assert.equal(freeLabel(['Основная', 'По фото', 'по фото 2']), 'По фото 3'); });
test('A ticked photo goes to the artist, an unticked one stays', () => {
    const go = (shown, sendPortraits) => planReferences({ looks: [], outfits: [], people: [{ name: 'Mira', aliases: [], portrait: '/' + one, shown }], pictured: ['Mira'], options: { sendPhotos: false, sendPortraits }, limit: 4 }).length;
    assert.deepEqual([go(true, false), go(false, false), go(false, true)], [1, 0, 1]);
    assert.match(artistNote({ kind: '', provider: 'novelai' }, { shown: true }), /NovelAI: фото он не принимает/);
    assert.match(artistNote({ kind: 'chat' }, { shown: true }), /уходит/);
});
test('The library: the photo stays out of the prompt snapshot, the other window writes only to a saved library', () => {
    const source = readFileSync(new URL('../library-runtime.js', import.meta.url), 'utf8'), move = source.slice(source.indexOf('view.entryMove.onclick'), source.indexOf('function openEntryImport'));
    assert.ok(move.indexOf('publishDraft(false)') > 0 && move.indexOf('publishDraft(false)') < move.indexOf('openMover('));
    assert.match(move, /finally\{overlay\.inert=false;\}/);
    assert.match(source, /if\(overlay\.inert\|\|document\.querySelector\('\.spi-guide-explain-overlay,\.spi-over-library:not\(\.spi-collapsed\)'\)\)return;/);
    for (const name of ['library-photo.js', 'library-photo-view.js', 'appearance-photo.js', 'people-import.js', 'move-people.js', 'move-window.js']) assert.doesNotMatch(readFileSync(new URL('../' + name, import.meta.url), 'utf8'), /\(\?<[=!]/, 'older Safari cannot read lookbehind: ' + name);
});
test('A new version keeps what the old one already knew, but not what was refused', () => {
    const items = [{ id: 'a', on: true, tag: 'green eyes', text: 'green eyes' }, { id: 'b', on: true, tag: 'freckles', text: 'freckles' }, { id: 'c', on: false, tag: 'pearl earrings', text: 'pearl earrings' }];
    const known = new Set(['green eyes']);
    assert.deepEqual(forNewVersion(items, new Set(['b']), known).map(x => x.id), ['a', 'b']);
    assert.deepEqual(forNewVersion(items, new Set(), known).map(x => x.id), ['a']);
    assert.deepEqual(forNewVersion(items, new Set(['c']), new Set()).map(x => x.id), ['c']);
});
test('An edited copy of the same card keeps its photos, another person does not inherit the face', () => {
    const card = () => ({ name: 'Mira', aliases: [], base: 'green eyes', libraryPhoto: one, libraryPhotoShown: true, versions: { winter: { label: 'Зима', appearance: { base: 'red hair', libraryPhoto: one } } } });
    const file = JSON.stringify(createEntryExport('characters', card()));
    assert.doesNotMatch(file, /libraryPhoto/);
    const draft = { personas: {}, characters: { mira: card() } };
    applyEntryImport(draft, parseEntryImport(file), { targetId: 'mira' });
    assert.equal(draft.characters.mira.libraryPhoto, one); assert.equal(draft.characters.mira.libraryPhotoShown, true);
    assert.equal(draft.characters.mira.versions.winter.appearance.libraryPhoto, one);
    applyEntryImport(draft, parseEntryImport(file.replace('"Mira"', '"Bo"')), { targetId: 'mira' });
    assert.equal(draft.characters.mira.libraryPhoto, undefined); assert.equal(draft.characters.mira.versions.winter.appearance.libraryPhoto, undefined);
});
test('A new photo is not a new appearance, in no version', () => {
    const data = photo => ({ personas: {}, characters: { mira: { name: 'Mira', base: 'x', ...photo, versions: { winter: { label: 'Зима', appearance: { base: 'y', ...photo } } } } } });
    assert.equal(libraryVersionSignature(data({}), ['mira']), libraryVersionSignature(data({ libraryPhoto: one, libraryPhotoShown: true }), ['mira']));
});
test('Photos of the open draft outlive an icon save', () => {
    const raw = JSON.stringify({ libraryPhoto: one });
    assert.deepEqual(forgottenPhotos([raw], ['{}']), [one]);
    assert.deepEqual(forgottenPhotos([raw], ['{}', raw]), []);
    const source = readFileSync(new URL('../library-runtime.js', import.meta.url), 'utf8');
    assert.equal(source.split('openDraft:keepDraftPhotos()').length, 4);
    assert.match(source, /finally\{saving=false;if\(done\)dropUnsavedPhotos\(\);/);
});
test('Sentences of the head view are divided for Scrapbook as well', () => {
    const card = addAppearance({ base: '' }, parseAppearance(answer).items.filter(item => item.on), { format: 'prose' });
    const records = new Map([['mira', { ...card, name: 'Mira', ranges: card.appearanceRanges, selections: card.appearanceSelections }]]);
    const prompt = insertVisibleAppearance('| girl, Mira, [[NESS_VIS:mira:head]]; coat', records, { headOnly: true });
    assert.match(prompt, /calm grey eyes, /);
    assert.doesNotMatch(prompt, /calm grey eyes long/);
});
test('A refused button says why, on a phone as well', () => {
    const file = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8'), source = file('library-runtime.js');
    assert.match(source, /catch\(e\)\{status\(e\.message\);view\.revealActions\(\);return false;\}/);
    // The click that asked for the reason would fold it again at once.
    assert.match(source, /revealActions:\(\)=>setTimeout\(/);
    assert.match(source.slice(source.indexOf('function openRecordTags(')), /^[^}]*?if\(busy\|\|!tryFlush\(true\)\)return;/);
    // Safari on iPhone ignores the min-height of a list.
    assert.match(file('style.css'), /select\.ness-editor-type-select \{ height:44px!important;/);
    assert.match(file('appearance-board.js'), /else\{bottomPlus\?\.remove\(\);bottomPlus=null;\}/);
});
