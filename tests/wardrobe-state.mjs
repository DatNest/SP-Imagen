import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeRecordedWardrobe,wardrobeCoverage,readReviewedWardrobe,filterWardrobeForCoverage,deriveReviewMode,parseReviewAssessment} from '../wardrobe-state.js';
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
test('A detailed description keeps its own kind',()=>{
 const is=(text,upper,lower)=>assert.deepEqual(wardrobeCoverage(text),{upper,lower},text);
 for(const t of ['wide aged bronze bracelet with engraved leaves around the left wrist','black leather boots with silver buckles at the top','white high-top shoes with red laces','tall black boots with laces from the ankle to the top of the shaft','black felt hat with a wide brim and a grey ribbon','polished black dress shoes','браслет с гравировкой'])is(t,'uncovered','uncovered');
 is('grey wool pencil skirt with a slit at the back and two buttons at the top','uncovered','covered');
 is('blue jeans with a drawstring at the top edge and top-stitched pockets','uncovered','covered');
 is('navy suit trousers','uncovered','covered');is('white dress shirt','covered','uncovered');
 // Real second garments and unknown ones are still noticed.
 is('shirt with jeans','covered','covered');is('skirt and top','covered','covered');is('red top','covered','uncovered');is('dress','covered','covered');is('grey suit','covered','covered');
 is('necklace and unidentified thing','unknown','unknown');is('belt with ceremonial garment','unknown','unknown');
 assert.equal(filterWardrobeForCoverage('red top, grey skirt with two buttons at the top, black boots with buckles at the top',{upper:'uncovered',lower:'covered'}),'grey skirt with two buttons at the top, black boots with buckles at the top');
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

import {partitionRegionalAppearance,formatRegionalParts} from '../wardrobe-state.js';
import {skinAppearanceInstruction,insertSkinAppearance} from '../appearance-board.js';
test('Local region selection uses existing library data and coverage without inventing tags',()=>{
 const entry={nsfwChest:'region A',nsfwLowerFront:'region B',nsfwLowerBack:'region C'};
 const original=JSON.stringify(entry);
 assert.deepEqual(partitionRegionalAppearance(entry,{upper:'covered',lower:'uncovered'}),{regions:{lower_front:'region B',lower_back:'region C'},legacy:{}});
 assert.deepEqual(partitionRegionalAppearance(entry,{upper:'unknown',lower:'covered'}),{regions:{},legacy:{nsfwChest:'region A'}});
 assert.deepEqual(partitionRegionalAppearance(entry,wardrobeCoverage('watch')).regions,{upper_front:'region A',lower_front:'region B',lower_back:'region C'});
 assert.equal(JSON.stringify(entry),original);
 const record={regionTags:partitionRegionalAppearance(entry,wardrobeCoverage('watch')).regions,skinTags:{}};
 assert.equal(formatRegionalParts(record,['upper_front','upper_front','legs']),'region A');
 const records=new Map([['alex',record]]);
 assert.match(skinAppearanceInstruction(records),/alex: upper_front, lower_front, lower_back/);
 assert.equal(insertSkinAppearance('Alex, [[NESS_SKIN:alex:upper_front,lower_back]], watch',records),'Alex, region A, region C; watch');
 assert.equal(insertSkinAppearance('Alex, [[NESS_SKIN:alex:none]], watch',records),'Alex, watch');
 assert.equal(insertSkinAppearance('Alex, watch',records),'Alex, watch');
});
test('Regional data still uses the established visibility replacement, never the final NAI layout',()=>{
 const s=readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
 assert.match(s,/regionTags:regional\.regions/);
 assert.match(s,/if\(regional\.legacy\[key\]\)lines\.push/);
 assert.match(s,/config\.prompt=insertSkinAppearance\(config\.prompt,visibility,baseMarkerPrompt,\{warnings,report:skins\}\)/);
});

test('Review changes filter only the structured garment field and preserve accessories',()=>{
 assert.equal(filterWardrobeForCoverage('blue shirt, watch, dark jeans',{upper:'uncovered',lower:'covered'}),'watch, dark jeans');
 assert.equal(filterWardrobeForCoverage('blue shirt, watch, dark jeans',{upper:'covered',lower:'covered'}),'blue shirt, watch, dark jeans');
 assert.equal(filterWardrobeForCoverage('unknown outfit, watch',{upper:'uncovered',lower:'uncovered'}),'unknown outfit, watch');
 assert.equal(filterWardrobeForCoverage('unidentified ceremonial garment, watch',{upper:'uncovered',lower:'uncovered'}),'unidentified ceremonial garment, watch');
 assert.equal(deriveReviewMode('Adult content: scene'), 'nsfw');
 assert.equal(deriveReviewMode('A person is changing clothes.'), 'sfw');
 assert.deepEqual(partitionRegionalAppearance({nsfwChest:'region A'},{upper:'uncovered'},'sfw'),{regions:{},legacy:{}});
});
test('Review uses per-generation state, without a third rating button or global preference',()=>{
 const s=readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
 assert.match(s,/wardrobeReview:wardrobeReview\.snapshot\(\)/);
 assert.match(s,/vars\.sp_imagen_wardrobe_review=wardrobeReview\.snapshot\(\)/);
 assert.match(s,/delete v\.sp_imagen_wardrobe_review/);
 assert.match(s,/for\(const mode of \['sfw','nsfw'\]\)/);
 assert.match(s,/transformWardrobe:transformWornNow,resolveAppearance/);
});

test('Current-scene assessment extends the existing composition request and accepts older category replies',()=>{
 const catalog={Calm:'soft light'};
 assert.deepEqual(parseReviewAssessment('Calm',catalog),{mood:'Calm',rating:null,coverage:[]});
 assert.deepEqual(parseReviewAssessment(JSON.stringify({mood:'Calm',rating:'sfw',coverage:[{name:'Alex',upper:'covered',lower:'unknown'}]}),catalog),{mood:'Calm',rating:'sfw',coverage:[{name:'Alex',upper:'covered',lower:'unknown'}]});
 assert.equal(parseReviewAssessment('invalid',catalog),null);
 assert.equal(filterWardrobeForCoverage('{{blue sweater}}, ribbed cuffs, crew neck, watch',{upper:'uncovered',lower:'covered'}),'watch');
});

import {insertVisibleAppearance} from '../appearance-visibility.js';
test('Confirmed review, regional assignment, marker compilation and preview diagnostics are independent',()=>{
 const coverage={upper:'uncovered',lower:'covered'};
 const source={nsfwChest:'region A',nsfwLowerFront:'region B'};
 const regional=partitionRegionalAppearance(source,coverage,'nsfw');
 const records=new Map([['alex',{name:'Alex',base:'brown hair',regionTags:regional.regions,reviewCoverage:coverage,skinTags:{}}]]);
 const compile=(raw)=>{const warnings=[];const prompt=insertVisibleAppearance(insertSkinAppearance(raw,records,raw,{warnings}),records);return {prompt,warnings};};
 const missing=compile('1boy | boy, Alex, [[NESS_VIS:alex:upper_front]], watch');
 assert.equal(missing.prompt.includes('region A'),false);
 assert.equal(missing.warnings.length,1);
 const invisible=compile('1boy | boy, Alex, [[NESS_VIS:alex:upper_front]], [[NESS_SKIN:alex:none]], watch');
 assert.equal(invisible.prompt.includes('region A'),false);
 assert.equal(invisible.warnings.length,1);
 const visible=compile('1boy | boy, Alex, [[NESS_VIS:alex:upper_front]], [[NESS_SKIN:alex:upper_front]], watch');
 assert.equal(visible.prompt.match(/region A/g).length,1);
 assert.equal(visible.prompt.includes('region B'),false);
 assert.deepEqual(visible.warnings,[]);
 assert.equal(compile('1boy | boy, Alex, [[NESS_VIS:alex:head]], [[NESS_SKIN:alex:none]], watch').warnings.length,0);
 assert.deepEqual(partitionRegionalAppearance(source,coverage,'sfw'),{regions:{},legacy:{}});
 const rt=readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
 assert.match(rt,/reviewCoverage:coverage/);
 assert.match(rt,/if\(!auto&&\(config\.appearanceWarnings\?\.length\|\|/);
});
test('Ordinary exposed-skin markings recover only from explicit coverage and matching framing',()=>{
 const record={name:'Alex',base:'brown hair',reviewCoverage:{upper:'uncovered',lower:'covered'},skinTags:{tags:[{id:'mark',text:'small shoulder scar'}],selections:{upper_front:['mark']}}};
 const records=new Map([['alex',record]]);
 const compile=raw=>insertVisibleAppearance(insertSkinAppearance(raw,records,raw),records);
 assert.match(compile('1boy | boy, Alex, [[NESS_VIS:alex:upper_front]], watch'),/small shoulder scar/);
 assert.doesNotMatch(compile('1boy | boy, Alex, [[NESS_VIS:alex:head]], watch'),/small shoulder scar/);
 assert.doesNotMatch(compile('1boy | boy, Alex, [[NESS_VIS:alex:upper_front]], [[NESS_SKIN:alex:none]], watch'),/small shoulder scar/);
});
