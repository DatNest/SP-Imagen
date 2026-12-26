// With one request the director finds the people in the posts itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeQuickMode, openCastRule } from '../quick-mode.js';
import { peopleLimit } from '../generation-presets.js';
import { characterNameKeys, findCharacter, normalizeCharacterName } from '../character-identity.js';
import { ownNameWords, samePerson } from '../name-forms.js';

const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
const piece = name => { const at = runtime.indexOf('function ' + name + '('); assert.ok(at > 0, name); return runtime.slice(at, runtime.indexOf('\n}', at) + 2); };
const PIECES = ['buildApprovedDirectorCast', 'libraryNamesOf', 'libraryNameIndex', 'libraryPerson', 'openCastGate', 'verifyApprovedDirectorCast', 'splitCastWardrobe', 'approvedWardrobeText',
    'npcCardRecords', 'npcNameVariants', 'npcNamesOverlap', 'sameNpc', 'npcHasLooks', 'mergeNpcNames', 'rejectedNpcNames', 'mergeNpcSuggestions'];
const { buildApprovedDirectorCast, openCastGate, verifyApprovedDirectorCast, approvedWardrobeText, rejectedNpcNames, mergeNpcSuggestions } = Function('findCharacter', 'normalizeCharacterName', 'characterNameKeys', 'ownNameWords', 'samePerson',
    PIECES.map(piece).join('\n') + ';return {' + PIECES.join(',') + '};')(findCharacter, normalizeCharacterName, characterNameKeys, ownNameWords, samePerson);
const library = new Map([['character_mira', { name: 'Мира', promptName: 'Mira', aliases: [] }], ['character_oren', { name: 'Oren', aliases: ['Ори'] }]]);
const prompt = (...names) => '3girls, tavern | ' + names.map(name => 'girl, ' + name + ', brown hair').join(' | ');

test('The director chooses the people by itself until the player says otherwise', () => {
    assert.equal(normalizeQuickMode(null).openCast, true); assert.equal(normalizeQuickMode({ openCast: false }).openCast, false);
    assert.equal(normalizeQuickMode(null).oneRequest, false, 'nothing else is switched on by it');
});

test('The rule asks to look for people, to complete their looks and to respect the player', () => {
    const rule = openCastRule(6);
    for (const words of [/find everybody who is physically present/, /one person, a pair or the whole group/, /At most 6 characters/, /exception to the ban on invented traits/, /Never contradict the posts/, /USER-EXCLUDED NPCS/, /only mentioned, remembered, written to or heard/, /user asks to show somebody/]) assert.match(rule, words);
    assert.match(openCastRule(), /At most 16 characters/);
});

test('The director hears how many people the image model takes', () => {
    const state = (imageProvider, model) => ({ imageProvider, novelai: { model, styles: [] }, naistera: {}, universalApi: {} });
    assert.equal(peopleLimit(state('novelai', 'nai-diffusion-4-5-full')), 6);
    assert.equal(peopleLimit(state('novelai', 'nai-diffusion-5-medium')), 16);
    assert.equal(peopleLimit(state('universal', 'nai-diffusion-4-5-full')), 16);
    const naistera = model => ({ imageProvider: 'naistera', naistera: { model }, novelai: { styles: [] }, universalApi: {} });
    assert.equal(peopleLimit(naistera('novelai-v4.5')), 6); assert.equal(peopleLimit(naistera('novelai-v5-medium')), 16);
});

test('Anybody may come except those who were taken out', () => {
    const cast = buildApprovedDirectorCast(['character_mira'], library, '');
    assert.throws(() => verifyApprovedDirectorCast(prompt('Mira', 'Greta'), cast), /Greta/, 'a strict list stays strict');
    const free = openCastGate(cast, library, []); assert.equal(free.active, false);
    verifyApprovedDirectorCast(prompt('Mira', 'Greta', 'guard'), free);
    const without = openCastGate(cast, library, ['character_oren']); assert.deepEqual(without.out, ['Oren']);
    verifyApprovedDirectorCast(prompt('Mira', 'Greta'), without);
    assert.throws(() => verifyApprovedDirectorCast(prompt('Mira', 'Oren'), without), /Oren/);
    assert.equal(openCastGate(cast, library, ['character_mira']).active, false, 'who is ticked is not taken out');
    assert.equal(openCastGate(cast, library, undefined).active, false, 'a draft of an earlier version');
});

test('Whoever was taken out does not come back under a shorter or a longer name', () => {
    const people = new Map([['stone', { name: 'Марк Кременский', promptName: 'Mark Kremensky', aliases: [] }], ['mira', { name: 'Мира', promptName: 'Mira', aliases: [] }], ['ada', { name: 'Ада Подгорная', promptName: 'Ada Podgornaya', aliases: [] }]]);
    const answer = (ticked, out, npc = '') => (...names) => verifyApprovedDirectorCast(prompt(...names), openCastGate(buildApprovedDirectorCast(ticked, people, npc), people, out));
    assert.throws(() => answer(['mira'], ['stone'])('Mira', 'Mark'), /Mark/);
    assert.throws(() => answer(['mira'], ['stone'])('Mira', 'Марк'), /Марк/);
    assert.throws(() => answer(['stone'], ['mira'])('Mira Kremenskaya'), /Mira Kremenskaya/);
    answer(['mira'], ['stone'])('Mira', 'Greta', 'innkeeper');
    answer(['ada'], ['mira'])('Ada Podgornaya', "Mira's mother", 'old woman');
    answer(['mira'], ['stone'], 'NPC: Mark')('Mira', 'Mark'); // the player has written this card
});

test('A person found by name gets the looks of the paid request, and what the player wrote stays', () => {
    const looks = 'NPC: Gleb (Глеб)\nAppearance: tall man, grey beard';
    assert.equal(mergeNpcSuggestions('NPC: Глеб', looks, ['Глеб']), looks);
    assert.equal(mergeNpcSuggestions('NPC: Глеб', 'NPC: Глеб Орлов\nAppearance: tall man', ['Глеб']), 'NPC: Глеб Орлов\nAppearance: tall man');
    assert.equal(mergeNpcSuggestions('NPC: Глеб\nAppearance: red hair', looks, ['Глеб']), 'NPC: Глеб\nAppearance: red hair');
    assert.equal(mergeNpcSuggestions(looks, 'NPC: Глеб', []), looks, 'a bare name never replaces the looks');
    assert.equal(mergeNpcSuggestions('', looks, ['Глеб']), '', 'a removed person does not return');
    assert.equal(mergeNpcSuggestions('NPC: Евгений', 'NPC: Евгения\nAppearance: young woman', []), 'NPC: Евгений\n\nNPC: Евгения\nAppearance: young woman');
});

test('A card with a surname added is still the same person, not a removed one', () => {
    assert.deepEqual(rejectedNpcNames(['Глеб'], 'NPC: Глеб Орлов'), []);
    assert.deepEqual(rejectedNpcNames(['Глеб', 'Евгений'], 'NPC: Евгения'), ['Глеб', 'Евгений']);
});

test('A name found in the posts is neither a library character nor a proof for the director', () => {
    assert.match(runtime, /const libraryCast=openCast\?buildApprovedDirectorCast\(v\.sp_imagen_present_ids,reviewLibrary,''\):approvedCast;/);
    assert.match(runtime, /sp_imagen_open_cast===true\?npcCardRecords\(npcCards\)\.map\(row=>row\.raw\)\.filter\(npcHasLooks\)/);
});

test('A picture that starts by itself with NPCs switched off gets no cards of found people', () => {
    assert.match(runtime, /const noNpcs=Boolean\(auto\)&&!auto\.npcs;\s+const keptNpc=noNpcs\?'':/);
    assert.match(runtime, /const initialNpc=!noNpcs&&/);
});

test('The window, the request and a saved draft use the same choice', () => {
    assert.match(runtime, /let openCast=auto\?auto\.npcs:choosesCast&&\(resumeReview\?resumeReview\.openCast===true:/);
    assert.match(runtime, /openCast\?\{openCast:true,castOut:castOut\(\)\}/);
    assert.match(runtime, /savedReview\.openCast\?openCastGate\(cast,directory,savedReview\.castOut\):cast/);
    assert.equal(approvedWardrobeText('Mira_outfit: red coat\nGreta_outfit: apron', { active: true, resolve: name => name !== 'Mira' }), 'Greta_outfit: apron');
});
