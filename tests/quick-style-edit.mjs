import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeNovelAISettings,defaultNovelAISettings,MEDIUM_MODEL,V5_FULL_MODEL} from '../novelai.js';
import {normalizeNaisteraSettings} from '../naistera.js';
import {normalizeUniversalApiSettings} from '../universal-api.js';
import {normalizeStylePresets,resolveGenerationPreset,presetFromSettings} from '../generation-presets.js';
import {readQuickStyle,writeQuickStyleText,writeQuickStyleSettings,snapshotQuickStyle,restoreQuickStyle,quickStyleExists,newQuickStyle,holdQuickStyle} from '../quick-style-editor.js';
import {mountMovablePresetSwitch} from '../movable-preset-switch.js';

const make=(provider='novelai')=>normalizeStylePresets({
 imageProvider:provider,
 novelai:normalizeNovelAISettings({...defaultNovelAISettings(),apiKey:'KEY',model:V5_FULL_MODEL,negativePrompt:'base negative',styles:[{id:'one',name:'One',value:'watercolor'},{id:'two',name:'Two',value:'ink'}],activeStyleId:'one'}),
 naistera:normalizeNaisteraSettings({apiKey:'PROXY'}),universalApi:normalizeUniversalApiSettings({model:'own'}),
});

test('The name and the tags are saved whole, an empty name keeps the old one',()=>{
 const s=make(),long='tag, '.repeat(4000)+'end';
 assert.equal(writeQuickStyleText(s,'one',{name:' Акварель ',value:long}),true);
 assert.deepEqual([s.novelai.styles[0].name,s.novelai.styles[0].value],['Акварель',long]);
 writeQuickStyleText(s,'one',{name:'  '});assert.equal(s.novelai.styles[0].name,'Акварель');
 writeQuickStyleText(s,'one',{value:''});assert.equal(s.novelai.styles[0].value,'');
 assert.equal(s.novelai.styles[1].value,'ink');
 assert.equal(writeQuickStyleText(s,'gone',{name:'x'}),false);
});

test('A change of one setting reaches the picture and leaves the hidden ones alone',()=>{
 const s=make();
 s.novelai.styles[0].preset=presetFromSettings(s,'novelai',{mode:'furry',qualityPreset:'light',seed:77,steps:20});
 assert.equal(writeQuickStyleSettings(s,'one',{negativePrompt:'no noise',cfgScale:'5,5'}),'');
 const {settings}=resolveGenerationPreset(s);
 assert.deepEqual([settings.negativePrompt,settings.cfgScale,settings.mode,settings.qualityPreset,settings.seed,settings.steps],['no noise',5.5,'furry','light',77,20]);
 assert.equal(s.novelai.styles[1].preset.settings.negativePrompt,'base negative');assert.equal(s.novelai.negativePrompt,'base negative');
 assert.equal('apiKey' in s.novelai.styles[0].preset.settings,false,'the key never gets into a style');
});

test('Wrong numbers are named and not saved',()=>{
 const s=make(),before=JSON.stringify(s);
 for(const steps of [NaN,0,51,2.5])assert.match(writeQuickStyleSettings(s,'one',{steps}),/Steps/);
 for(const cfgScale of ['','abc','11'])assert.match(writeQuickStyleSettings(s,'one',{cfgScale}),/CFG/);
 assert.match(writeQuickStyleSettings(s,'gone',{steps:10}),/удалён/);
 assert.equal(JSON.stringify(s),before);
});

test('Without a preset the settings of the connection change, the key and the styles stay',()=>{
 for(const provider of ['novelai','naistera']){
  const s=make(provider),styles=JSON.stringify(s.novelai.styles),key=s[provider].apiKey;
  assert.equal(writeQuickStyleSettings(s,'',{negativePrompt:'mine',steps:19}),'');
  assert.deepEqual([s[provider].negativePrompt,s[provider].steps,s[provider].apiKey],['mine',19,key]);
  assert.equal(JSON.stringify(s.novelai.styles),styles);
 }
 const s=make('universal');assert.equal(writeQuickStyleSettings(s,'',{aspectPolicy:'2:3'}),'');
 assert.equal(s.universalApi.aspectPolicy,'2:3');assert.equal(s.universalApi.model,'own');
 assert.equal(writeQuickStyleSettings(s,'one',{aspectPolicy:'1:1'}),'');assert.deepEqual(s.novelai.styles[0].preset,{provider:'universal',settings:{aspectPolicy:'1:1'}});
});

test('A style kept for another artist says so, and its text can be edited without losing those settings',()=>{
 const s=make();s.imageProvider='naistera';
 assert.equal(readQuickStyle(s,'one').otherProvider,'NovelAI');
 const kept=JSON.stringify(s.novelai.styles[0].preset);
 writeQuickStyleText(s,'one',{name:'New',value:'oil'});assert.equal(JSON.stringify(s.novelai.styles[0].preset),kept);
 writeQuickStyleSettings(s,'one',{steps:12});assert.equal(s.novelai.styles[0].preset.provider,'naistera');assert.equal(readQuickStyle(s,'one').otherProvider,'');
});

test('Everything can be put back as it was',()=>{
 const s=make(),style=()=>JSON.stringify(s.novelai.styles[0]),before=style(),saved=snapshotQuickStyle(s,'one');
 writeQuickStyleText(s,'one',{name:'X',value:''});writeQuickStyleSettings(s,'one',{model:MEDIUM_MODEL,negativePrompt:''});
 assert.notEqual(style(),before);assert.equal(restoreQuickStyle(s,'one',saved),true);assert.equal(style(),before);
 const base=snapshotQuickStyle(s,'');writeQuickStyleSettings(s,'',{negativePrompt:'z'});restoreQuickStyle(s,'',base);assert.equal(s.novelai.negativePrompt,'base negative');assert.equal(s.novelai.apiKey,'KEY');
 s.novelai.styles.shift();assert.equal(restoreQuickStyle(s,'one',saved),false);
 assert.equal(quickStyleExists(s,'one'),false);assert.equal(quickStyleExists(s,''),true);
});

test('The editor stays on the screen when the phone keyboard leaves half of it',()=>{
 const element=()=>Object.assign(new EventTarget(),{style:{},dataset:{}}),root=element(),trigger=element(),list=element(),host=element();
 host.innerWidth=320;host.innerHeight=640;host.localStorage={getItem:()=>null,setItem(){}};
 trigger.getBoundingClientRect=()=>({left:parseFloat(root.style.left)||0,top:parseFloat(root.style.top)||0,width:120,height:36});
 Object.defineProperty(list,'offsetHeight',{get:()=>Math.min(500,parseFloat(list.style.maxHeight))});
 const control=mountMovablePresetSwitch(root,trigger,list,{host});
 assert.equal(list.style.width,'264px');
 root.dataset.editing='';
 for(const height of [640,300]){
  host.innerHeight=height;control.refresh();
  const top=parseFloat(root.style.top)+parseFloat(list.style.top),left=parseFloat(root.style.left)+parseFloat(list.style.left);
  assert.ok(top>=8&&top+list.offsetHeight<=height-8,'height '+height);
  assert.ok(left>=8&&left+parseFloat(list.style.width)<=312);assert.equal(list.style.width,'304px');
 }
 delete root.dataset.editing;control.refresh();assert.equal(list.style.top,'');assert.equal(list.style.width,'264px');
 control.dispose();
});

test('The button does not hide while its own editor is typed in, and an open list of styles hears about the change',()=>{
 const src=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 assert.match(src,/data-typing', !styles\.root\.contains\(document\.activeElement\) &&/);
 assert.match(src,/save:\(\)=>\{saveSettings\(\);stylesChangedOutside\(\);\}/);
 assert.match(src,/done\(\);saveSettings\(\);stylesChangedOutside\(\);/);
});

test('Styles that come from anywhere reach a folded window with styles, Enter presses a button once',()=>{
 const src=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 const part=(from,to)=>{const start=src.indexOf(from);assert.ok(start>=0,from);return src.slice(start,src.indexOf(to,start));};
 assert.match(part('const persist = () => {','const current'),/stylesChangedOutside\(layout\)/);
 assert.match(part('add:styles=>{','const pictures=createPictureGallery'),/saveSettings\(\);stylesChangedOutside\(\);/);
 assert.match(part('function saveImageStyle(','function snapshotGenerationConfig'),/saveSettings\(\);stylesChangedOutside\(\);/);
 assert.match(part('function renderUniversalApiConnection(','function renderNovelAIConnection'),/aspectPolicy:settings\(\)\.universalApi\.aspectPolicy/);
 assert.match(part('function mountStyleSwitch(','const quickStyleRows'),/e\.key==='Enter'&&e\.target\.tagName==='BUTTON'\)e\.stopPropagation\(\)/);
});

test('A new style takes the settings that draw now, has no tags and a name of its own',()=>{
 const s=make();s.novelai.styles[0].preset=presetFromSettings(s,'novelai',{negativePrompt:'mine',steps:20});
 const fresh=newQuickStyle(s);
 assert.deepEqual([fresh.name,fresh.value,fresh.preset.settings.negativePrompt,fresh.preset.settings.steps],['Стиль 3','','mine',20]);
 assert.equal(s.novelai.styles.length,2,'it is not in the list yet');assert.equal('apiKey' in fresh.preset.settings,false);
 fresh.preset.settings.steps=1;assert.equal(s.novelai.styles[0].preset.settings.steps,20,'the settings are a copy');
 s.novelai.styles[1].name='Стиль 3';assert.equal(newQuickStyle(s).name,'Стиль 4');
 s.novelai.activeStyleId='';assert.equal(newQuickStyle(s).preset.settings.negativePrompt,'base negative');
 s.novelai.activeStyleId='one';s.imageProvider='naistera';assert.equal(newQuickStyle(s).preset.provider,'naistera','settings of another artist are of no use');
});

test('A new style gets into the list with the first thing typed and leaves it when nothing is left',()=>{
 const s=make(),draft=newQuickStyle(s),id=draft.id,hold=holdQuickStyle(()=>s,draft),count=()=>s.novelai.styles.filter(style=>style.id===id).length;
 hold.settle();assert.equal(count(),0);assert.equal(quickStyleExists(hold.view(),id),true,'the editor sees it all the same');
 writeQuickStyleText(hold.view(),id,{name:draft.name,value:'  '});hold.settle();assert.equal(count(),0,'spaces are nothing');
 writeQuickStyleText(hold.view(),id,{value:'ink'});hold.settle();hold.settle();assert.equal(count(),1);
 // Settings are put in order now and then: the styles are other objects after that.
 normalizeStylePresets(s);
 writeQuickStyleText(hold.view(),id,{value:''});hold.settle();assert.equal(count(),0);
 assert.equal(writeQuickStyleSettings(hold.view(),id,{steps:12}),'');hold.settle();assert.equal(s.novelai.styles.at(-1).preset.settings.steps,12);
 assert.notEqual(writeQuickStyleSettings(hold.view(),id,{steps:99}),'');assert.equal(s.novelai.styles.at(-1).preset.settings.steps,12);
 assert.deepEqual(s.novelai.styles.map(style=>style.id),['one','two',id]);assert.equal(s.novelai.activeStyleId,'one','it is turned on only by its button');
});

test('A new style is kept for its picture, its star or while it draws, and a deleted one does not come back',()=>{
 const begin=()=>{const s=make(),draft=newQuickStyle(s);return {s,id:draft.id,hold:holdQuickStyle(()=>s,draft),at:()=>s.novelai.styles.find(style=>style.id===draft.id)};};
 let it=begin();it.hold.settle(true);it.at().picture='user/images/x.png';it.hold.settle();assert.ok(it.at());delete it.at().picture;it.hold.settle();assert.equal(it.at(),undefined);
 it=begin();it.hold.view().novelai.styles.at(-1).favorite=5;it.hold.settle();assert.ok(it.at());
 it=begin();it.hold.settle(true);it.s.novelai.activeStyleId=it.id;it.hold.settle();assert.ok(it.at());
 it=begin();writeQuickStyleText(it.hold.view(),it.id,{value:'ink'});it.hold.settle();it.s.novelai.styles.pop();it.hold.settle();
 assert.equal(it.at(),undefined);assert.equal(quickStyleExists(it.hold.view(),it.id),false);assert.equal(it.s.novelai.styles.length,2);
});

test('A name rubbed out letter by letter comes back whole, and the list has room for the line under it',()=>{
 const quick=readFileSync(new URL('../quick-style-editor.js',import.meta.url),'utf8'),move=readFileSync(new URL('../movable-preset-switch.js',import.meta.url),'utf8');
 assert.match(quick,/name:name\.value\.trim\(\)\|\|start\.name/);assert.match(move,/v\.height\*\.42\+50,Math\.max\(above,below\)/);
});
