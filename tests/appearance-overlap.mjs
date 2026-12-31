import test from 'node:test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {tagSimilarity,compatibleAssignments,findTagConflicts,duplicateWarningsEnabled,setDuplicateWarnings} from '../appearance-overlap.js';
import {normalizeAppearanceSelections,visibleAppearanceRanges,insertVisibleAppearance,createFinalAppearanceVisibility,removeDirectorHeightFromCharacterSections} from '../appearance-visibility.js';
import {parseBaseTags,insertSkinAppearance} from '../appearance-board.js';

test('Similarity ignores a generic shared noun but detects complete and meaningful partial matches',()=>{
 assert.equal(tagSimilarity('Shoulder freckles',' shoulder freckles '),'exact');
 assert.equal(tagSimilarity('shoulder freckles','freckles on shoulders'),'partial');
 assert.equal(tagSimilarity('freckles','freckles on shoulders'),'partial');
 assert.equal(tagSimilarity('short hair','black hair'),'');
 assert.equal(tagSimilarity('blue eyes','blue shirt'),'');
});
test('Compatible anatomy across modes warns while alternate front/back or disjoint regions do not',()=>{
 const a=(mode,preset,text='shoulder freckles')=>({mode,preset,text});
 assert.ok(compatibleAssignments(a('base','upper_front'),a('skin','upper_front')));
 assert.ok(compatibleAssignments(a('skin','lower_front'),a('nsfw','nsfwLowerFront')));
 assert.ok(!compatibleAssignments(a('skin','lower_front'),a('nsfw','nsfwLowerBack')));
 assert.ok(!compatibleAssignments(a('base','upper_back'),a('base','upper_front')));
 assert.ok(!compatibleAssignments(a('skin','upper_front'),a('skin','lower_front')));
 assert.ok(!compatibleAssignments(a('base','face'),a('skin','upper_front')));
 assert.equal(findTagConflicts('freckles on shoulders',a('skin','upper_front'),[a('base','upper_front'),a('base','upper_back'),a('nsfw','nsfwChest')]).length,2);
});
test('Warning preferences default on and can be restored',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 assert.equal(duplicateWarningsEnabled(storage),true);
 setDuplicateWarnings(storage,false);assert.equal(duplicateWarningsEnabled(storage),false);
 setDuplicateWarnings(storage,true);assert.equal(duplicateWarningsEnabled(storage),true);
});
test('Inheritance is opt-in, keeps original assignments and honors per-view exclusions',()=>{
 const base='freckles, brown eyes, red hair, pale skin;',tags=parseBaseTags(base);
 const direct={face:[tags[0],tags[1]],head:[tags[2]],always:[tags[3]],upper_front:[]};
 assert.deepEqual(visibleAppearanceRanges([],'upper_front',direct,true).map(x=>x.text),['pale skin']);
 const selections=normalizeAppearanceSelections(base,{...direct,inheritance_v1:[],exclude_upper_front:[tags[1]]});
 assert.deepEqual(visibleAppearanceRanges([],'upper_front',selections,true).map(x=>x.text),['freckles','red hair','pale skin']);
 assert.deepEqual(visibleAppearanceRanges([],'full_back',selections,true).map(x=>x.text),['pale skin']);
 assert.deepEqual(visibleAppearanceRanges([],'full_front',selections,true).map(x=>x.text),tags.map(x=>x.text));
 assert.deepEqual(selections.face,direct.face);
 const duplicate={...selections,upper_front:[tags[0]]};
 assert.deepEqual(visibleAppearanceRanges([],'upper_front',duplicate,true).map(x=>x.text),['freckles','red hair','pale skin']);
});
test('Same exact base and skin tag is injected once, without altering source data',()=>{
 const base='shoulder freckles, black hair;',tags=parseBaseTags(base);
 const records=new Map([['example',{base,ranges:[],selections:{upper_front:[tags[0]]},appearanceFormat:'tags',skinTags:{tags:[{id:'freckles',text:'shoulder freckles'},{id:'scar',text:'small scar'}],selections:{upper_front:['freckles','scar']}}}]]);
 const original='1girl | girl, Example, [[NESS_VIS:example:upper_front]], [[NESS_SKIN:example:upper_front]], shirt';
 const before=JSON.stringify([...records]);
 const result=insertSkinAppearance(insertVisibleAppearance(original,records),records,original);
 assert.equal(result.match(/shoulder freckles/g).length,1);
 assert.match(result,/small scar/);assert.equal(JSON.stringify([...records]),before);
});


test('Open-skin fragments deduplicate across skin and regional sources despite invisible formatting',()=>{
 const base='blue eyes, black hair;';
 const record={base,ranges:[],selections:{},appearanceFormat:'tags',
  skinTags:{tags:[{id:'skin',text:'shoulder freckles'}],selections:{upper_front:['skin']}},
  regionTags:{upper_front:'shoulder freck\u200Bles'},
  reviewCoverage:{upper:'uncovered',lower:'covered'}};
 const records=new Map([['example',record]]);
 const original='1girl | girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front]], shirt';
 const withSkin=insertSkinAppearance(original,records,original);
 const result=insertVisibleAppearance(withSkin,records);
 assert.equal(result.replace(/\u200B/g,'').match(/shoulder freckles/g)?.length,1);
});

test('Open-skin tags match base appearance despite zero-width characters and trailing separators',()=>{
 const base='skinTo\u200BTAIL: long thick muscular tail;, blue eyes;';
 const record={base,ranges:[],selections:{},appearanceFormat:'tags',
  skinTags:{tags:[{id:'tail',text:'skinToTAIL: long thick muscular tail'}],selections:{upper_front:['tail']}},
  regionTags:{},reviewCoverage:{upper:'uncovered',lower:'covered'}};
 const records=new Map([['example',record]]);
 const original='1girl | girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front]], shirt';
 const withSkin=insertSkinAppearance(original,records,original);
 const result=insertVisibleAppearance(withSkin,records);
 assert.equal(result.replace(/\u200B/g,'').match(/skinToTAIL: long thick muscular tail/g)?.length,1);
});


test('Height tags are kept out of final visibility expansion while body proportions remain',()=>{
 const base='180 cm, tall, above-average height, long legs, slim build, blue eyes;';
 const tags=parseBaseTags(base);
 const records=new Map([['example',{base,ranges:tags,selections:{full_front:tags},appearanceFormat:'tags'}]]);
 const finalRecords=createFinalAppearanceVisibility(records);
 const result=insertVisibleAppearance('1girl | girl, Example, [[NESS_VIS:example:full_front]], shirt',finalRecords);
 assert.doesNotMatch(result,/180 cm|above-average height/);assert.ok(!result.split(/[,; ]+/).includes('tall'));
 assert.match(result,/long legs/);assert.match(result,/slim build/);assert.match(result,/blue eyes/);
});

test('Height tags are filtered from base fallback and mixed numeric prose fragments',()=>{
 const base='height: 5\u00272\u0022, long legs, height is 158 cm, short stature, freckles;';
 const records=new Map([['example',{base,ranges:[],selections:{},appearanceFormat:'tags'}]]);
 const finalRecords=createFinalAppearanceVisibility(records);
 const result=insertVisibleAppearance('1girl | girl, Example, [[NESS_VIS:example:full_front]], shirt',finalRecords);
 assert.doesNotMatch(result,/5\u00272\u0022|158 cm|short stature/);
 assert.match(result,/long legs/);assert.match(result,/freckles/);
});


test('Structured director height context remains connected to the original library',async()=>{
 const runtime=await readFile(new URL('../runtime.js',import.meta.url),'utf8');
 assert.ok(runtime.includes('directorHeightInformation(reviewLibrary,approvedCast,'));
 assert.ok(runtime.includes("if(heightInformation)filteredSource['HEIGHT INFORMATION']=heightInformation;"));
 assert.ok(runtime.includes('const finalVisibility=createFinalAppearanceVisibility(visibility);'));
 assert.ok(runtime.includes('if(heightInformation)config.prompt=removeDirectorHeightFromCharacterSections(config.prompt);'));
});

test('Director height stays in source records but is excluded from final library insertion',()=>{
 const base='154 cm, {below average height}, long legs, slim build, blue eyes;';
 const tags=parseBaseTags(base);
 const records=new Map([['example',{base,ranges:tags,selections:{full_front:tags},appearanceFormat:'tags'}]]);
 const finalRecords=createFinalAppearanceVisibility(records);
 // The structured director still receives the original library record.
 assert.match(records.get('example').base,/154 cm/);
 assert.match(records.get('example').base,/below average height/);
 // Final marker expansion uses a separate, height-free view.
 assert.doesNotMatch(finalRecords.get('example').base,/154 cm|below average height/);
 const prompt='1girl | girl, Example, 154 cm, [[NESS_VIS:example:full_front]], shirt';
 const result=insertVisibleAppearance(prompt,finalRecords);
 assert.equal((result.match(/154 cm/g)||[]).length,1);
 assert.doesNotMatch(result,/below average height/);
 assert.match(result,/long legs/);
 assert.match(result,/slim build/);
 assert.match(result,/blue eyes/);
});


test('Height tags are removed from every character section, including characters without visibility markers',()=>{
 const prompt=`1girl | girl, Ji, 154 cm, below average height, long legs; wearing a coat
1boy | boy, Alex, 6'2", tall, broad shoulders; wearing a shirt`;
 const result=removeDirectorHeightFromCharacterSections(prompt);
 assert.doesNotMatch(result,/154 cm|below average height|6'2"|, tall,/);
 assert.match(result,/Ji, long legs; wearing a coat/);
 assert.match(result,/Alex, broad shoulders; wearing a shirt/);
});

test('Prose-format open-skin tags already present in fixed appearance are not inserted twice',()=>{
 const record={base:'A woman with freckles on shoulders and bright blue eyes;',ranges:[],selections:{},appearanceFormat:'prose',
  skinTags:{tags:[{id:'freckles',text:'freckles on shoulders'}],selections:{upper_front:['freckles']}},
  regionTags:{},reviewCoverage:{upper:'uncovered',lower:'covered'}};
 const records=new Map([['example',record]]);
 const prompt='1girl | girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front]], shirt';
 const withSkin=insertSkinAppearance(prompt,records,prompt);
 const result=insertVisibleAppearance(withSkin,records);
 assert.equal((result.match(/freckles on shoulders/gi)||[]).length,1);
});

test('Skin tags are never inserted into a region explicitly covered by clothing',()=>{
 const record={base:'blue eyes, black hair;',ranges:[],selections:{},appearanceFormat:'tags',
  skinTags:{tags:[{id:'tattoo',text:'shoulder tattoo'}],selections:{upper_front:['tattoo']}},
  regionTags:{},reviewCoverage:{upper:'covered',lower:'uncovered'}};
 const records=new Map([['example',record]]);
 const prompt='1girl | girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front]], shirt';
 const warnings=[];
 const result=insertSkinAppearance(prompt,records,prompt,{warnings});
 assert.doesNotMatch(result,/shoulder tattoo/);
 assert.ok(warnings.some(x=>x.includes('закрытых одеждой')));
});

test('Unknown wardrobe coverage preserves explicit director visibility decisions',()=>{
 const record={base:'blue eyes;',ranges:[],selections:{},appearanceFormat:'tags',
  skinTags:{tags:[{id:'scar',text:'shoulder scar'}],selections:{upper_front:['scar']}},
  regionTags:{},reviewCoverage:{upper:'unknown',lower:'unknown'}};
 const records=new Map([['example',record]]);
 const prompt='1girl | girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:upper_front]], shirt';
 const result=insertSkinAppearance(prompt,records,prompt);
 assert.match(result,/shoulder scar/);
});

test('Coverage filtering does not misclassify arms or legs as torso regions',()=>{
 const record={base:'blue eyes;',ranges:[],selections:{},appearanceFormat:'tags',
  skinTags:{tags:[{id:'arm',text:'arm freckles'},{id:'leg',text:'leg scar'}],selections:{arms:['arm'],legs:['leg']}},
  regionTags:{},reviewCoverage:{upper:'covered',lower:'covered'}};
 const records=new Map([['example',record]]);
 const prompt='1girl | girl, Example, [[NESS_VIS:example:full_front]] [[NESS_SKIN:example:arms,legs]], coat';
 const result=insertSkinAppearance(prompt,records,prompt);
 assert.match(result,/arm freckles/);
 assert.match(result,/leg scar/);
});
test('Words about hair or clothes with short or tall are no height and stay for the artist',()=>{
 const kept=text=>createFinalAppearanceVisibility(new Map([['x',{base:text,ranges:[],selections:{}}]])).get('x').base;
 for(const text of ['Her hair is short and messy','She has short','Brown hair is short','Hair is short','the skirt is short and pleated','a coat of short fur'])assert.equal(kept(text),text,text);
 for(const text of ['She is tall and slender','Ji is short','Tovi Ren is tall','she is of average height','a woman of average height','height: tall'])assert.equal(kept(text),'',text);
 // A capital letter is not yet a name: «Haircut», «Tail» and «Coat» stand at the start of a sentence too.
 for(const text of ['Haircut is short','Hairstyle is short','Tail is short','Fur is short','Coat is short','Stubble is short','She is of short'])assert.equal(kept(text),text,text);
 for(const text of ['The girl is tall','who is tall','Mira stands tall','Ji Woo is of average height'])assert.equal(kept(text),'',text);
});
