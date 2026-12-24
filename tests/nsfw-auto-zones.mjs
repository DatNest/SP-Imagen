import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guessNsfwAreas, autoRegionAssignments, withAutoRegionAssignments } from '../appearance-mode-state.js';
import { prepareBodyAppearance } from '../legacy-body-migration.js';
import { partitionRegionalAppearance } from '../wardrobe-state.js';
import { skinAppearanceInstruction, insertSkinAppearance } from '../appearance-board.js';

// Invented record shaped like a real migrated entry: NSFW chips live only in
// the catalogue, no zone field was ever stored, skin uses explicit selections.
const record = () => ({
  name: 'Example', base: 'girl, Example, adult woman, short black hair, medium bust',
  appearanceFormat: 'tags',
  appearanceSkin: {
    tags: [{ id: 's1', text: 'freckles across shoulders' }, { id: 's2', text: 'small scar on stomach' }],
    selections: { always: [], upper_front: ['s1', 's2'], upper_back: ['s1'], lower_front: [], lower_back: [], arms: [], legs: [] },
    sections: []
  },
  appearanceCatalog: { modes: {
    base: { tags: [{ id: 'b1', text: 'girl' }], sections: [] },
    skin: { tags: [{ id: 's1', text: 'freckles across shoulders' }, { id: 's2', text: 'small scar on stomach' }], sections: [] },
    nsfw: { tags: [
      { id: 'n1', text: 'light pink nipples' },
      { id: 'n2', text: 'neat labia minora' },
      { id: 'n3', text: 'thin scar around one areola' },
      { id: 'n4', text: 'round butt with a small mole' },
      { id: 'n5', text: 'odd fragment' }
    ], sections: [] }
  } }
});

test('Keywords pick chest, lower front and rear areas', () => {
  assert.deepEqual(guessNsfwAreas('pale pink nipples'), ['nsfwChest']);
  assert.deepEqual(guessNsfwAreas('scars around both areolas'), ['nsfwChest']);
  assert.deepEqual(guessNsfwAreas('inner labia tapering into the upper vulvar folds'), ['nsfwLowerFront']);
  assert.deepEqual(guessNsfwAreas('compact scrotum'), ['nsfwLowerFront']);
  assert.deepEqual(guessNsfwAreas('fit butt'), ['nsfwLowerBack']);
  assert.deepEqual(guessNsfwAreas('светлые соски'), ['nsfwChest']);
  assert.deepEqual(guessNsfwAreas('пахнет ванилью'), []);
  assert.deepEqual(guessNsfwAreas('glass bead'), []);
  assert.deepEqual(guessNsfwAreas('prominent'), []);
});

test('Never-set zones are filled from the NSFW catalogue; unknown chips stay unsorted', () => {
  assert.deepEqual(autoRegionAssignments(record()), {
    nsfwChest: 'light pink nipples, thin scar around one areola',
    nsfwLowerFront: 'neat labia minora',
    nsfwLowerBack: 'round butt with a small mole'
  });
});

test('Generic genital wording joins lower front only when the character has lower-front chips', () => {
  const male = record();
  male.appearanceCatalog.modes.nsfw.tags = [{ id: 'n1', text: 'average penis' }, { id: 'n2', text: 'natural adult anatomy' }];
  assert.equal(autoRegionAssignments(male).nsfwLowerFront, 'average penis, natural adult anatomy');
  const chestOnly = record();
  chestOnly.appearanceCatalog.modes.nsfw.tags = [{ id: 'n1', text: 'small nipples' }, { id: 'n2', text: 'natural adult anatomy' }];
  assert.deepEqual(autoRegionAssignments(chestOnly), { nsfwChest: 'small nipples' });
});

test('Stored zones win: a cleared zone is not guessed and placed chips are not repeated', () => {
  const r = { ...record(), nsfwChest: '', nsfwLowerFront: 'odd fragment, neat labia minora' };
  assert.deepEqual(autoRegionAssignments(r), { nsfwLowerBack: 'round butt with a small mole' });
  const full = { ...record(), nsfwChest: 'a', nsfwLowerFront: 'b', nsfwLowerBack: 'c' };
  assert.equal(withAutoRegionAssignments(full), full);
  assert.deepEqual(autoRegionAssignments({ name: 'x', base: 'y' }), {});
});

test('The source record is never modified', () => {
  const r = record(), before = JSON.stringify(r);
  const next = withAutoRegionAssignments(prepareBodyAppearance(r));
  assert.equal(JSON.stringify(r), before);
  assert.equal(next.nsfwChest, 'light pink nipples, thin scar around one areola');
});

test('NSFW anatomy follows rating and confirmed clothing', () => {
  const e = withAutoRegionAssignments(prepareBodyAppearance(record()));
  const nude = { upper: 'uncovered', lower: 'uncovered' };
  assert.deepEqual(Object.keys(partitionRegionalAppearance(e, nude, 'nsfw').regions), ['upper_front', 'lower_front', 'lower_back']);
  assert.deepEqual(partitionRegionalAppearance(e, nude, 'sfw'), { regions: {}, legacy: {} });
  assert.deepEqual(Object.keys(partitionRegionalAppearance(e, { upper: 'uncovered', lower: 'covered' }, 'nsfw').regions), ['upper_front']);
  assert.deepEqual(Object.keys(partitionRegionalAppearance(e, { upper: 'covered', lower: 'covered' }, 'nsfw').regions), []);
});

// Same shape as prepareLibrary() in runtime.js builds for the director.
function prepared(coverage, mode = 'nsfw') {
  const e = withAutoRegionAssignments(prepareBodyAppearance(record()));
  const regional = partitionRegionalAppearance(e, coverage, mode);
  return new Map([['example', { base: e.base, name: e.name, aliases: [], ranges: [], selections: {}, appearanceFormat: 'tags', skinTags: e.appearanceSkin, regionTags: regional.regions, reviewCoverage: coverage }]]);
}
const nude = { upper: 'uncovered', lower: 'uncovered' };

test('Director is told which bare areas carry library anatomy', () => {
  const text = skinAppearanceInstruction(prepared(nude));
  assert.match(text, /example: upper_front, upper_back, lower_front, lower_back/);
});

test('Front framing inserts chest and lower-front anatomy next to skin marks', () => {
  const vis = '| girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front,lower_front]], standing';
  const out = insertSkinAppearance(vis, prepared(nude), vis);
  assert.match(out, /light pink nipples/);
  assert.match(out, /thin scar around one areola/);
  assert.match(out, /neat labia minora/);
  assert.match(out, /freckles across shoulders/);
  assert.doesNotMatch(out, /round butt/);
  assert.doesNotMatch(out, /odd fragment/);
});

test('Rear framing inserts only rear anatomy, never front anatomy', () => {
  const vis = '| girl, Example, [[NESS_VIS:example:full_back]] [[NESS_SKIN:example:upper_back,lower_back]], walking away';
  const out = insertSkinAppearance(vis, prepared(nude), vis);
  assert.match(out, /round butt with a small mole/);
  assert.match(out, /freckles across shoulders/);
  assert.doesNotMatch(out, /nipples|labia|areola/);
});

test('SFW keeps every NSFW detail out even when bare', () => {
  const vis = '| girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front,lower_front]], standing';
  const out = insertSkinAppearance(vis, prepared(nude, 'sfw'), vis);
  assert.match(out, /freckles across shoulders/);
  assert.doesNotMatch(out, /nipples|labia|areola|butt/);
});

test('Generation and the library editor both use the automatic zones', () => {
  const runtime = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
  assert.match(runtime, /const e=restyleEntry\(withAutoRegionAssignments\(prepareBodyAppearance\(entry\)\),/);
  const library = readFileSync(new URL('../library-runtime.js', import.meta.url), 'utf8');
  assert.match(library, /\.\.\.autoNsfwZones,\.\.\.readStoredRegionAssignments\(entry\)/);
  assert.match(library, /for\(const key of editor\.autoNsfwZones\|\|\[\]\)if\(!Object\.hasOwn\(entry,key\)\)entry\[key\]=String\(nsfw\[key\]\?\?''\);/);
});
