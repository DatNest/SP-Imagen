import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeRecordedWardrobe,wardrobeCoverage,readReviewedWardrobe} from '../wardrobe-state.js';
import {boundedWardrobe,parseLabeledWardrobeRows} from '../wardrobe-literal.js';
import {extractCardWardrobe} from '../wardrobe-card.js';
test('Explicit empty record is distinct from missing or unknown source',()=>{
 assert.equal(normalizeRecordedWardrobe(''), 'no clothing');
 assert.equal(normalizeRecordedWardrobe('нет'), 'no clothing');
 assert.equal(normalizeRecordedWardrobe(undefined), null);
 assert.equal(normalizeRecordedWardrobe('unknown'),null);
 assert.deepEqual(wardrobeCoverage(undefined),{upper:'unknown',lower:'unknown'});
 assert.equal(readReviewedWardrobe('Alex_outfit:').get('Alex'),'no clothing');
 assert.equal(readReviewedWardrobe('').size,0);
});
test('Accessories are not torso clothing; complete garment lists determine coverage',()=>{
 assert.deepEqual(wardrobeCoverage('olive velvet wrist scrunchie, brown leather wristwatch, gold earrings'),{upper:'uncovered',lower:'uncovered'});
 assert.deepEqual(wardrobeCoverage('blue shirt, wristwatch'),{upper:'covered',lower:'uncovered'});
 assert.deepEqual(wardrobeCoverage('blue jeans, bracelet'),{upper:'uncovered',lower:'covered'});
 assert.deepEqual(wardrobeCoverage('red dress'),{upper:'covered',lower:'covered'});
 assert.deepEqual(wardrobeCoverage('unspecified ceremonial wear'),{upper:'unknown',lower:'unknown'});
 assert.deepEqual(wardrobeCoverage('shirt, unidentified garment'),{upper:'covered',lower:'unknown'});
});
test('Complete named literal, labelled and card records can explicitly clear a prior outfit',()=>{
 assert.deepEqual(boundedWardrobe('[LOOK:Alex][/LOOK]',{start:'[LOOK:{{имя}}]',end:'[/LOOK]'}).pairs,[['Alex','']]);
 assert.deepEqual(boundedWardrobe('[LOOK:Alex]unfinished',{start:'[LOOK:{{имя}}]',end:'[/LOOK]'}).pairs,[]);
 assert.deepEqual(parseLabeledWardrobeRows('Alex | Clothes: | Place: home'),[['Alex','']]);
 assert.deepEqual(extractCardWardrobe('[start]⟦ОДЕЖДА:Alex⟧⟦/ОДЕЖДА⟧[end]',{enabled:true,start:'[start]',end:'[end]'},'Alex'),[['Alex','']]);
});
test('Runtime carries the recorded empty state through history, review, and prepared context',()=>{
 const s=readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
 assert.match(s,/if\(name\)pairs\.push\(\[name,outfit\]\)/);
 assert.match(s,/if\(who&&recorded!==null\)pairs\.push/);
 assert.match(s,/if\(canonical&&recorded!==null\)byCharacter\.set/);
 assert.match(s,/if\(!wardrobe\.has\(canonical\)\)wardrobe\.set/);
 assert.match(s,/const confirmedWardrobe=readReviewedWardrobe/);
 assert.match(s,/Confirmed wardrobe coverage/);
});

test('Multi-line wardrobe does not classify an omitted continuation as empty',()=>{
 const rows=readReviewedWardrobe('Alex_outfit: watch\nblue shirt\nRita_outfit:');
 assert.equal(rows.get('Alex'),'watch; blue shirt');
 assert.deepEqual(wardrobeCoverage(rows.get('Alex')),{upper:'covered',lower:'uncovered'});
 assert.equal(rows.get('Rita'),'no clothing');
 assert.deepEqual(wardrobeCoverage('unidentified ceremonial garment with watch'),{upper:'unknown',lower:'unknown'});
});
