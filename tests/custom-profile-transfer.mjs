import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustomProfileExport,parseCustomProfileImport} from '../profiles.js';
import {scrapbookDirectorPrompt,parseExperimentalDirector} from '../experimental-director.js';
import {resolveScrapbookAppearance,insertVisibleAppearance} from '../appearance-visibility.js';

const custom={id:'custom_original',name:'Scrapbook',kind:'snapshot',directorPrompt:scrapbookDirectorPrompt(),visible:false,parser:{posts:3,instructions:'Only current scene',options:{includeWardrobe:false,useDialogueSettings:false}}};
test('Custom profile JSON excludes reserved profiles and local data; imports independent editable copies',()=>{
 const exported=createCustomProfileExport([custom,{...custom,id:'custom_test_snapshot',name:'Default'},{...custom,id:'snapshot'}]);
 assert.equal(exported.profiles.length,1);
 assert.equal(Object.hasOwn(exported.profiles[0],'id'),false);
 assert.equal(exported.profiles[0].visible,false);
 assert.equal(exported.profiles[0].parser.posts,3);
 assert.equal(exported.profiles[0].parser.options.includeWardrobe,false);
 const ids=['custom_original','custom_test_snapshot','custom_imported'];
 const imported=parseCustomProfileImport(JSON.stringify(exported),[custom],()=>ids.shift());
 assert.equal(imported[0].id,'custom_imported');
 assert.equal(imported[0].directorPrompt,custom.directorPrompt);
 assert.deepEqual(imported[0].parser,exported.profiles[0].parser);
 assert.throws(()=>parseCustomProfileImport({...exported,profiles:[exported.profiles[0],{...exported.profiles[0],kind:'unknown'}]}),/Некорректный/);
 assert.throws(()=>parseCustomProfileImport({...exported,profiles:[{...exported.profiles[0],id:'custom_test_comic'}]}),/Некорректный/);
});

const range=(base,text)=>({start:base.indexOf(text),end:base.indexOf(text)+text.length,text});
const base='adult man, black hair, blue eyes, muscular torso, long legs';
const records=new Map([['clark',{name:'Clark Kent',aliases:['Кларк'],base,selections:{
 always:[range(base,'adult man'),range(base,'long legs')],
 head:[range(base,'black hair'),range(base,'blue eyes')],
 full_front:[range(base,'muscular torso'),range(base,'long legs')]
}}]]);
test('Scrapbook forces the head preset, including omitted and wrong markers, without global body tags',()=>{
 for(const raw of ['[[NESS_VIS:clark:full_front]]','[[NESS_VIS:clark]]','muscular torso','']){
  const marker=resolveScrapbookAppearance('Кларк',raw,records);
  assert.equal(marker,'[[NESS_VIS:clark:head]]');
  const prompt=insertVisibleAppearance('| boy, Clark Kent, '+marker+'; blue collar',records,{headOnly:true});
  assert.match(prompt,/black hair, blue eyes/);
  assert.doesNotMatch(prompt,/muscular torso|long legs|adult man/);
 }
 assert.throws(()=>resolveScrapbookAppearance('Other','[[NESS_VIS:clark:head]]',records),/однозначно/);
 assert.throws(()=>insertVisibleAppearance('| boy, Clark Kent, [[NESS_VIS:clark:head]];',new Map([['clark',{base,name:'Clark Kent'}]]),{headOnly:true}),/Голова целиком/);
});

test('Scrapbook parser accepts its examples and rejects full-body or unspecified panel crops',()=>{
 const prompt=scrapbookDirectorPrompt();
 for(const match of prompt.matchAll(/SAMPLE \((?:together|apart)\):\n([\s\S]*?)\n\n/g)){
  const data=JSON.parse(match[1]);
  const options={kind:'snapshot',includeText:false,resolveAppearance:(name,appearance)=>appearance};
  assert.ok(parseExperimentalDirector(JSON.stringify(data),options).config.prompt);
  assert.throws(()=>parseExperimentalDirector(JSON.stringify({...data,opening:'full-body illustration'}),options),/слишком широкий/);
  assert.throws(()=>parseExperimentalDirector(JSON.stringify({...data,scene:'sunlit room'}),options),/крупный план/);
 }
});
