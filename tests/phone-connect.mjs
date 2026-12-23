import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PHONE_PROFILE,BRIDGE_KEY,phoneSettings,exposePhoneSettings,configurePhone,createPhoneConnect,phoneRatio} from '../phone-adapter.js';
import {normalizeNovelAISettings,defaultNovelAISettings} from '../novelai.js';
import {normalizeNaisteraSettings} from '../naistera.js';
import {normalizeStylePresets,presetFromSettings} from '../generation-presets.js';
import {generateImageWithRetry} from '../src/pipeline.js';
import {resolveActiveProvider,validateSettings} from '../src/providers.js';
import {getSettings} from '../src/settings.js';
import {saveImageToFile} from '../src/utils.js';

const make=()=>normalizeStylePresets({imageProvider:'novelai',novelai:normalizeNovelAISettings({...defaultNovelAISettings(),apiKey:'PRIVATE_TOKEN',styles:[{id:'one',name:'One',value:'watercolor'},{id:'two',name:'Two',value:'ink'}],activeStyleId:'one'}),naistera:normalizeNaisteraSettings({apiKey:'PROXY_PRIVATE'}),customProfiles:[]});
const output=(characters=[])=>JSON.stringify({schema:'sp-imagen-slots-v1',aspect_ratio:'1:1',opening:'illustration',scene:'close-up, bed, morning light',borders:'',characters,bubbles:[],lettering:[]});
test('Phone reads live profiles and style names but never receives actual API credentials',()=>{
 const state=make();exposePhoneSettings(state);
 assert.equal(state.apiKey,'SP_IMAGEN_LOCAL_BRIDGE');
 assert.equal(state.connectionProfiles[0].id,PHONE_PROFILE);
 assert.equal(state.styles[1].name,'Two');
 assert.ok(!JSON.stringify(phoneSettings(state)).includes('PRIVATE'));
 assert.ok(!Object.keys(state).includes('apiKey'));
 const saved=JSON.parse(JSON.stringify(state));assert.equal(saved.apiKey,undefined);assert.equal(saved.novelai.apiKey,'PRIVATE_TOKEN');
 state.customProfiles.push({id:'custom_my_phone',name:'My phone',kind:'snapshot',directorPrompt:'my prompt'});
 assert.ok(state.connectionProfiles.some(p=>p.id==='custom_my_phone'));
 const phone={imageCfgKey:'other',imgTagMode:true,imageGenBlockKey:'external',imageGenModel:'stale',keep:123};
 configurePhone(phone,'SP-Imagen');assert.equal(phone.imageCfgKey,'spImagen');assert.equal(phone.imageGenExtension,'SP-Imagen');assert.equal(phone.imgTagMode,false);assert.equal(phone.imageGenBlockKey,'');assert.equal(phone.imageGenModel,'');assert.equal(phone.imageGenProfileId,PHONE_PROFILE);assert.equal(phone.keep,123);
 phone.imageGenProfileId='custom_my_phone';configurePhone(phone,'SP-Imagen');assert.equal(phone.imageGenProfileId,'custom_my_phone');
});
test('Both modular interfaces use the same director; selected style and ratio are request-local',async()=>{
 const state=make();state.novelai.styles[1].preset=presetFromSettings(state,'naistera',{model:'novelai-v4.5',cfgScale:8});
 const origin={chat:[],chatId:'test'},calls=[];
 const api=createPhoneConnect({getState:()=>state,getContext:()=>origin,readLibrary:async()=>({characters:{aang:{name:'Aang',aliases:['Аанг'],base:'blue arrow tattoo',subject:'boy'},other:{name:'Clark',base:'black hair'}}}),generateText:async(id,messages)=>{calls.push({id,messages});return output([{subject:'boy',name:'Aang',appearance:'[[NESS_VIS:aang:head]]',wardrobe:'pajamas',action:'holding a mug'}]);},generateImage:async(config,options)=>{calls.push({config,options});return {src:'data:image/png;base64,abc'};},persistImage:async()=>'/user/images/sp-imagen-phone/phone.png'});
 globalThis[BRIDGE_KEY]=api;
 try{
  const req={...getSettings(),activeStyleId:'two',spiDirectorId:PHONE_PROFILE};
  assert.doesNotThrow(()=>validateSettings(req));assert.equal(resolveActiveProvider(req).supportsReferences(req),false);
  assert.equal(await generateImageWithRetry('Aang selfie from yesterday',null,null,{providerSettings:req,aspectRatio:'9:16'}),'data:image/png;base64,abc');
  assert.match(calls[0].messages[1].content,/Aang selfie from yesterday/);assert.doesNotMatch(calls[0].messages[1].content,/Clark/);
  assert.match(calls[1].config.prompt,/blue arrow tattoo/);assert.doesNotMatch(calls[1].config.prompt,/NESS_VIS/);
  assert.equal(calls[1].config.aspect_ratio,'9:16');assert.equal(calls[1].config.spImagenDirect.provider,'naistera');assert.equal(calls[1].config.spImagenDirect.style.value,'ink');assert.equal(calls[1].options.reuseSnapshot,true);
  assert.equal(calls[1].config.spImagenDirect.settings.apiKey,undefined);
  assert.equal(state.novelai.activeStyleId,'one');
  await resolveActiveProvider(req).generate({prompt:'Aang selfie',style:null,options:{providerSettings:req,aspectRatio:'1:1'}});
  assert.equal(calls.length,4);assert.match(await saveImageToFile('x'),/sp-imagen-phone/);
 }finally{delete globalThis[BRIDGE_KEY];}
});
const chat=[];
test('Phone pictures leave out clothes below the frame, with either kind of director',async()=>{
 const wear='blue coat with silver buttons, black boots';
 for(const slots of [true,false]){
  const state=make();state.customProfiles=[{id:'custom_plain',name:'Plain',kind:'snapshot',directorPrompt:'Write one image prompt.',visible:true}];
  let sent='';
  const api=createPhoneConnect({getState:()=>state,getContext:()=>({chat:chat,chatId:'a'}),readLibrary:async()=>({}),
   readWardrobe:async()=>({wardrobe:new Map([['Rita',wear]])}),
   generateText:async()=>slots?output([{subject:'girl',name:'Rita',appearance:'brown hair',wardrobe:wear,action:'waving'}]).replace(/"scene":"[^"]*"/,'"scene":"cafe, waist-up shot"'):JSON.stringify({prompt:'1girl, cafe, waist-up shot | girl, Rita, brown hair; '+wear+'; waving',aspect_ratio:'2:3',image_size:'1K'}),
   generateImage:async config=>{sent=config.prompt;return {src:'ok'};}});
  await api.generate('Rita waving',null,null,{providerSettings:{...api.getSettings(),...(slots?{}:{spiDirectorId:'custom_plain'})},wardrobeMode:'rp'});
  assert.match(sent,/blue coat with silver buttons; waving/);assert.doesNotMatch(sent,/boots/);
  state.novelai.fitClothes=false;
  await api.generate('Rita waving',null,null,{providerSettings:{...api.getSettings(),...(slots?{}:{spiDirectorId:'custom_plain'})},wardrobeMode:'rp'});
  assert.match(sent,/black boots/);
 }
});
test('No paid image call after malformed director output, cancellation, invalid profile or changed chat',async()=>{
 const state=make(),ctx={chat:[],chatId:'a'};let paid=0,mode='bad';
 const api=createPhoneConnect({getState:()=>state,getContext:()=>ctx,readLibrary:async()=>({}),generateText:async()=>{if(mode==='changed')ctx.chatId='b';return mode==='bad'?'invalid':output();},generateImage:async()=>{paid++;return {src:'ok'};}});
 const settings=api.getSettings();
 await assert.rejects(api.generate('scene',null,null,{providerSettings:settings}));
 mode='changed';await assert.rejects(api.generate('scene',null,null,{providerSettings:settings}),/Чат изменился/);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(api.generate('scene',null,null,{providerSettings:settings,signal:ctrl.signal}),{name:'AbortError'});
 await assert.rejects(api.generate('scene',null,null,{providerSettings:{...settings,spiDirectorId:'custom_deleted'}}),/удалён/);
 await assert.rejects(api.generate('scene',null,null,{providerSettings:{}}),/другого генератора/);
 assert.equal(paid,0);
 assert.equal(phoneRatio('4:3'),'3:2');
});
test('Connect is opt-in phone settings, separate file storage, no chat gallery publication',()=>{
 const src=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 assert.match(src,/configurePhone\(phone,folder\)/);assert.match(src,/'sp-imagen-phone'/);
 assert.match(src,/window.confirm\('Выбрать SP Imagen/);
 const bridge=readFileSync(new URL('../phone-adapter.js',import.meta.url),'utf8');
 assert.doesNotMatch(bridge,/chatMetadata|\.publish\(|\.saveMetadata\(/);
});


import {phoneDirectorProfile,phoneDirectorPrompt,PHONE_DIRECTOR_NAME} from '../phone-director.js';
import {generationFormats,baseKindFor,profileById} from '../profiles.js';
test('Phone-only default is a shipped director and never a post menu/gallery profile',()=>{
 const state=make(),p=phoneDirectorProfile('9:16');
 assert.equal(p.id,PHONE_PROFILE);assert.equal(p.name,PHONE_DIRECTOR_NAME);
 assert.equal(p.builtIn,true);assert.equal(p.externalOnly,true);assert.equal(p.structured,true);
 assert.equal(phoneSettings(state).connectionProfiles[0].name,PHONE_DIRECTOR_NAME);
 for(const visibleOnly of [true,false])assert.ok(!generationFormats(state,{visibleOnly}).some(p=>p.id===PHONE_PROFILE));
 assert.equal(profileById(state,PHONE_PROFILE),null);assert.equal(baseKindFor(state,PHONE_PROFILE),null);
 assert.match(phoneDirectorPrompt('9:16'),/aspect_ratio "9:16"/);
 for(const phrase of ['photographer','recipient','Stick','Memes','Catalog item','characters: []','NESS_VIS','exact supplied caption'])assert.ok(p.directorPrompt.toLowerCase().includes(phrase.toLowerCase()),phrase);
 const src=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 assert.match(src,/phoneLabel\.textContent='[^']*телефона'/);
 assert.match(src,/area\.value=phoneDirectorPrompt\(\)/);
});
test('Phone default sends its own asset prompt, not Snapshot chronology; neutral facade avoids forced Booru',async()=>{
 const state=make(),ctx={chat:[],chatId:'test'};let sys,cfg;
 const api=createPhoneConnect({getState:()=>state,getContext:()=>ctx,readLibrary:async()=>({}),generateText:async(id,m)=>{assert.equal(id,PHONE_PROFILE);sys=m[0].content;return output();},generateImage:async(c)=>{cfg=c;return {src:'ok'};}});
 assert.equal(api.getSettings().apiType,'sp-imagen');
 await api.generate('Catalog item only: mug',null,null,{providerSettings:api.getSettings(),aspectRatio:'9:16'});
 assert.match(sys,/PHONE — SOCIAL MEDIA DIRECTOR/);
 assert.doesNotMatch(sys,/Create one cinematic still near the latest established state/);
 assert.match(sys,/aspect_ratio "9:16"/);
 assert.equal(cfg.kind,PHONE_PROFILE);assert.equal(cfg.aspect_ratio,'9:16');assert.equal(state.novelai.activeStyleId,'one');
});


test('Phone canonicalizes singular subject aliases and exact library subjects without relaxing the shared director contract',async()=>{
 const state=make(),ctx={chat:[],chatId:'phone-subject-test'};let cfg,system,user,paid=0,mode='aliases';
 const actor=(subject,name,appearance='short hair')=>({subject,name,appearance,wardrobe:'sweater',action:'standing'});
 const api=createPhoneConnect({getState:()=>state,getContext:()=>ctx,
  readLibrary:async()=>({characters:{rita:{name:'Rita',promptName:'Rita',base:'brown hair',subject:'1girl'},fox:{name:'Fox',base:'orange fur',subject:'other'}}}),
  generateText:async(id,m)=>{system=m[0].content;user=m[1].content;
   return output(mode==='aliases'?[actor('adult man','Alex'),actor('1girl','Rita')]:mode==='library'?[actor('fox','Fox')]:[actor('3girls','Unknown')]);},
  generateImage:async(c)=>{cfg=c;paid++;return {src:'ok'};}});
 const options={providerSettings:api.getSettings()};
 await api.generate('Alex and Rita photo',null,null,options);
 assert.match(system,/subject MUST be exactly one lowercase value/);
 assert.match(user,/prompt name: Rita; subject: girl;/);
 assert.match(cfg.prompt,/^1boy, 1girl,/);
 assert.match(cfg.prompt,/\| girl, Rita/);
 mode='library';await api.generate('Fox portrait',null,null,options);assert.match(cfg.prompt,/^1other,/);
 mode='invalid';await assert.rejects(api.generate('Unknown portrait',null,null,options),/subject.*3girls/);assert.equal(paid,2);
});


test('Phone wardrobe preview is free of model calls; actual generation re-reads current source and selects only visible clothing',async()=>{
 const state=make(),ctx={chat:[{mes:'older'},{mes:'latest'}],chatId:'live-wardrobe'};
 let wear='blue sweater, black trousers',answer='[[PHONE_OUTFIT:1]]',reads=0,modelCalls=0,paid=0,config;
 const master={personas:{ji:{name:'Джи',promptName:'Ji',base:'brown hair',subject:'girl'}}};
 const api=createPhoneConnect({getState:()=>state,getContext:()=>ctx,readLibrary:async()=>master,
  readWardrobe:async index=>{assert.equal(index,1);reads++;return {wardrobe:new Map([['Джи',wear],['NPC','hat']])};},
  generateText:async()=>{modelCalls++;return output([{subject:'girl',name:'Ji',appearance:'brown hair',wardrobe:answer,action:'smiling'}]);},
  generateImage:async c=>{config=c;paid++;return {src:'ok'};}});
 const preview=await api.previewWardrobe({scene:'Ji portrait',subjects:['Ji','Unknown']});
 assert.deepEqual(preview.rows,[{name:'Джи',outfit:wear}]);
 assert.deepEqual(preview.missing,['Unknown']);
 assert.equal(modelCalls,0);assert.equal(paid,0);
 wear='green cardigan, red trousers';
 const options={providerSettings:api.getSettings(),wardrobeScene:'Ji portrait'};
 await api.generate('Ji portrait',null,null,{...options,wardrobeMode:'rp'});
 assert.match(config.prompt,/green cardigan/);assert.doesNotMatch(config.prompt,/red trousers|blue sweater|PHONE_OUTFIT/);
 answer='[[PHONE_OUTFIT:1]], white scarf';
 await api.generate('Ji portrait',null,null,{...options,wardrobeMode:'merge'});
 assert.match(config.prompt,/green cardigan, white scarf/);
 answer='pink hoodie';const prior=reads;
 await api.generate('Ji portrait',null,null,{...options,wardrobeMode:'description'});
 assert.equal(reads,prior);assert.match(config.prompt,/pink hoodie/);
 await assert.rejects(api.generate('Ji portrait',null,null,{...options,useLatestOutfit:true}),/нет в актуальной/);
 assert.equal(paid,3);
});
