import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEntryExport,parseEntryImport,applyEntryImport,ENTRY_FORMAT} from '../library-entry-transfer.js';
import {createSpImagenLibraryRuntime} from '../library-runtime.js';
import {MASTER_LIBRARY_KEY,MASTER_BACKUP_KEY} from '../shared-data.js';
import {versionEntries} from '../library-versions.js';
const card={name:'Example',base:'black hair, blue eyes',aliases:['Alias'],promptName:'Example',subject:'girl',appearanceFormat:'tags',libraryIconData:'data:image/png;base64,iVBORw0KGgo=',appearanceSelections:{head:[{start:0,end:10,text:'black hair'}]},appearanceCatalog:{tags:[{id:'b1',text:'black hair'}],sections:[{id:'s1',title:'Head',before:0}],modes:{base:{tags:[{id:'b1',text:'black hair'}],sections:[]},skin:{tags:[],sections:[]},nsfw:{tags:[],sections:[]}}},appearanceSkin:{tags:[{id:'skin1',text:'freckles'}],sections:[],selections:{arms:['skin1']}},customField:{keep:true}};
const original=()=>({version:1,personas:{ness:{...structuredClone(card),name:'Ness',aliases:['Ness']}},characters:{clark:{name:'Clark',base:'dark hair',aliases:['Clark'],appearanceCatalog:{tags:[],sections:[]}},other:{name:'Other',base:'brown hair',shoulderMark:'legacy value'}},organizer:{version:3,tags:[{id:'t1',name:'Group',color:'#112233'}],characters:{clark:{tagIds:['t1'],custom:'local'}},filterTagId:'t1'},appearanceRules:{head:'Local rule'},catalogRevision:9,privateLibraryField:true});
const payload=()=>JSON.stringify(createEntryExport('personas',card));
test('Single-card export preserves complete record and no external IDs or library fields',()=>{
 const data=JSON.parse(payload());
 assert.deepEqual(data,{format:ENTRY_FORMAT,version:1,entryType:'persona',entry:card});
 const parsed=parseEntryImport('\uFEFF'+payload());assert.equal(parsed.group,'personas');assert.deepEqual(parsed.entry,card);
 parsed.entry.aliases.push('Changed');assert.deepEqual(card.aliases,['Alias']);
});
test('Add creates only a new record in source group, preserving inner tag IDs',()=>{
 const draft=original(),before=structuredClone(draft);
 const parsed=parseEntryImport(payload());
 assert.deepEqual(applyEntryImport(draft,parsed,{newId:'character_new'}),{group:'personas',id:'character_new'});
 assert.deepEqual(draft.personas.character_new,card);delete draft.personas.character_new;
 assert.deepEqual(draft,before);
});
test('Replace across types retains target ID, group, organizer, unrelated records and settings',()=>{
 const draft=original(),before=structuredClone(draft);
 const parsed=parseEntryImport(payload());
 assert.deepEqual(applyEntryImport(draft,parsed,{targetId:'clark'}),{group:'characters',id:'clark'});
 assert.deepEqual(draft.characters.clark,card);
 before.characters.clark=structuredClone(card);assert.deepEqual(draft,before);
 parsed.entry.name='Changed';assert.equal(draft.characters.clark.name,'Example');
});

test('Importing as an alternative version keeps the existing identity, versions and organizer metadata',()=>{
 const draft=original(),before=structuredClone(draft);
 const parsed=parseEntryImport(payload());
 const result=applyEntryImport(draft,parsed,{targetId:'clark',asVersion:true,versionId:'version_new',versionLabel:'Avatar era'});
 assert.deepEqual(result,{group:'characters',id:'clark',versionId:'version_new'});
 assert.equal(draft.characters.clark.name,before.characters.clark.name);
 assert.equal(draft.characters.clark.base,before.characters.clark.base);
 assert.deepEqual(draft.characters.clark.aliases,before.characters.clark.aliases);
 assert.deepEqual(draft.organizer,before.organizer);
 assert.deepEqual(draft.characters.clark.versions.version_new.appearance.base,parsed.entry.base);
 assert.equal(Object.hasOwn(draft.characters.clark.versions.version_new.appearance,'name'),false);
 assert.equal(Object.hasOwn(draft.characters.clark.versions.version_new.appearance,'aliases'),false);
 assert.throws(()=>applyEntryImport(draft,parsed,{targetId:'clark',asVersion:true,versionId:'another',versionLabel:' Avatar era '}),/уже существует/);
 assert.equal(Object.hasOwn(draft.characters.clark.versions,'another'),false);
});
test('Invalid imports and colliding or missing targets never change the draft',()=>{
 const draft=original(),before=structuredClone(draft);
 const parsed=parseEntryImport(payload());
 for(const opts of [{newId:'ness'},{newId:'clark'},{newId:'constructor'},{targetId:'missing'},{targetId:'__proto__'},{}])assert.throws(()=>applyEntryImport(draft,parsed,opts));
 for(const raw of ['{',JSON.stringify(draft),JSON.stringify({format:ENTRY_FORMAT,version:2,entryType:'persona',entry:card}),JSON.stringify({format:ENTRY_FORMAT,version:1,entryType:'unknown',entry:card}),JSON.stringify({format:ENTRY_FORMAT,version:1,entryType:'persona',entry:{...card,base:''}}),JSON.stringify({format:ENTRY_FORMAT,version:1,entryType:'persona',entry:{...card,appearanceSkin:{selections:{arms:7}}}}),payload().replace('"keep":true','"__proto__":{"bad":true}'), ' '.repeat(100)])assert.throws(()=>parseEntryImport(raw));
 assert.deepEqual(draft,before);
});
test('Explicit single-card save preserves unrelated legacy records and makes exact backup',async()=>{
 const helpers=createSpImagenLibraryRuntime({}).utilities;
 const before=original(),raw=JSON.stringify(before),draft=structuredClone(before);
 const global={[MASTER_LIBRARY_KEY]:raw};let saves=0;
 const previous=globalThis.SillyTavern;globalThis.SillyTavern={getContext:()=>({extensionSettings:{variables:{global}},saveSettingsDebounced:async()=>{saves++;}})};
 try{
  applyEntryImport(draft,parseEntryImport(payload()),{targetId:'clark'});
  assert.equal(global[MASTER_LIBRARY_KEY],raw);
  const saved=await helpers.saveMasterLibrary(draft,raw,{preserveUserFields:true});
  assert.equal(saves,1);assert.equal(global[MASTER_BACKUP_KEY],raw);
  const result=JSON.parse(saved.raw);assert.deepEqual(result.characters.clark,card);
  assert.deepEqual(result.characters.other,before.characters.other);assert.deepEqual(result.personas,before.personas);assert.deepEqual(result.organizer,before.organizer);assert.deepEqual(result.appearanceRules,before.appearanceRules);
 }finally{globalThis.SillyTavern=previous;}
});
test('Card transfer is separate from master import and pending transfer requires explicit save',()=>{
 const source=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8');
 assert.match(source,/view\.entryImport\.onclick=\(\)=>openEntryImport/);
 assert.match(source,/const result=applyEntryImport\(draft,parsed,options\);/);
 assert.match(source,/button\('Создать альтернативную версию'/);
 assert.match(source,/preserveUserFields:recoveryPending\|\|pendingEntryTransfer/);
 assert.match(source,/if\(dirty&&!pendingEntryTransfer&&!held&&!document\.querySelector/);
 assert.match(source,/if\(dirty&&pendingEntryTransfer\)\{if\(!window\.confirm/);
});

test('The same footer icons route to the current card or the full library, without duplicate editor buttons',()=>{
 const source=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8');
 const lines=source.split('\n');
 const handlers=['view.importButton.onclick=','view.exportButton.onclick='].map(prefix=>lines.find(l=>l.trim().startsWith(prefix)).trim()).join('\n');
 const events=[],view={importButton:{},exportButton:{}},upload={click(){events.push('library-import');}};
 const create=new Function('view','upload','events', 'let busy=false,done=false,editor=null;const openEntryImport=id=>events.push("card-import:"+id),exportOneEntry=id=>events.push("card-export:"+id),tryFlush=()=>{events.push("library-export");return false;};'+handlers+'return {setEditor(value){editor=value;},setBusy(value){busy=value;}};');
 const state=create(view,upload,events);
 view.importButton.onclick();view.exportButton.onclick();
 state.setEditor({id:'clark'});view.importButton.onclick();view.exportButton.onclick();
 state.setEditor({id:'ness'});view.importButton.onclick();view.exportButton.onclick();
 state.setEditor(null);view.importButton.onclick();view.exportButton.onclick();
 state.setBusy(true);view.importButton.onclick();view.exportButton.onclick();
 assert.deepEqual(events,['library-import','library-export','card-import:clark','card-export:clark','card-import:ness','card-export:ness','library-import','library-export']);
 assert.match(source,/control\.dataset\.transferScope=scope/);
 assert.match(source,/const cardScope=\(\)=>panel\.getAttribute\('data-view'\)==='editor'/);
 assert.match(source,/function mountActions\(\)\{\s*syncTransferScope\(\)/);
 assert.match(source,/upload\.onchange=async\(\)=>\{if\(editor\)\{upload\.value='';status/);
 assert.doesNotMatch(source,/const entryActions=el\('div',undefined,promptTab/);
});
test('Import from an open editor selects matching JSON character instead of overwriting editor owner',()=>{
 const src=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8');
 const fn=src.slice(src.indexOf(' function openEntryImport('),src.indexOf(' const upload=view.upload;'));
 function harness(draft){
  const events=[],nodes=[],dialog={body:{},actions:{},closed:false,finish(){this.closed=true;}};
  const make=(label='')=>{const node={label,value:'',disabled:false,dataset:{},appendChild(){},setAttribute(){},click(){this.onclick?.();}};nodes.push(node);return node;};
  dialog.body=make('body');dialog.actions=make('actions');
  const create=new Function('draft','dialog','make','events','parseEntryImport','applyEntryImport','versionEntries',
   'let busy=false,done=false,editor=null,entryTransferDialog=null,pendingEntryTransfer=false,held=false,amend=false;const panel={querySelector:()=>null},document={},window={confirm:msg=>{events.push("confirm:"+msg);return true;}},tryFlush=()=>true,status=text=>events.push(text),libraryEntries=d=>["personas","characters"].flatMap(group=>Object.entries(d[group]).map(([id,entry])=>({id,group,entry}))),createNessChildDialog=(doc,p,opts)=>{events.push(opts.title);return dialog;},el=(tag,text)=>{const n=make(tag);n.textContent=text;return n;},input=()=>make("file"),area=()=>make("textarea"),field=(p,label,n)=>{n.label=label;return n;},choice=(opts,value)=>{const n=make("select");n.value=value;return n;},button=(label,p,onclick)=>{const n=make(label);n.onclick=onclick;return n;},newLibraryId=type=>type==="version"?"version_new":"character_new",closeTagPicker=()=>{},selected={clear(){}},view={resetEditor(){}},changed=()=>{},renderList=()=>{},publishDraft=async keep=>{events.push("published:"+keep);return true;},editCharacter=(id,group,version)=>events.push("opened:"+id+":"+group+":"+version);'+fn+'return openEntryImport;');
  return {events,nodes,open:create(draft,dialog,make,events,parseEntryImport,applyEntryImport,versionEntries)};
 }
 const draft=original(),before=structuredClone(draft),h=harness(draft);
 h.open('clark');
 assert.ok(h.events.includes('Импорт одной карточки'));
 assert.ok(h.nodes.some(n=>n.label==='Добавить как новую'));
 const source=h.nodes.find(n=>n.label==='JSON карточки');
 const target=h.nodes.find(n=>n.label==='Получатель: существующий персонаж');
 const version=h.nodes.find(n=>n.label==='Создать альтернативную версию');
 const replacement=h.nodes.find(n=>n.label==='Заменить выбранную');
 assert.equal(target.value,'clark');
 source.value=JSON.stringify(createEntryExport('characters',{name:'Other',base:'green eyes, dark hair',promptName:'Other',subject:'girl'}));
 source.oninput();
 assert.equal(target.value,'other','The JSON name overrides the previously opened editor');
 assert.equal(version.disabled,false);
 assert.equal(replacement.disabled,false);
 version.click();
 assert.equal(draft.characters.clark.base,before.characters.clark.base);
 assert.equal(draft.characters.clark.versions,undefined);
 assert.equal(draft.characters.other.base,before.characters.other.base);
 assert.equal(draft.characters.other.versions.version_new.appearance.base,'green eyes, dark hair');
 assert.ok(h.events.includes('opened:other:characters:version_new'));
 assert.ok(h.events.includes('published:true'),'A new version is saved at once');
 assert.ok(!h.events.some(v=>v.startsWith('confirm:')),'Same-name match needs no warning');
});
test('Import with no matching name requires explicit recipient and confirms destructive replacement',()=>{
 const src=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8');
 assert.match(src,/if\(!manualTarget\)target\.value=matched\?\.id\|\|''/);
 assert.match(src,/Будут удалены/);
 assert.match(src,/альтернативных версий/);
 assert.match(src,/if\(!window\.confirm\(confirmation\)\)return/);
});
import {readStoredRegionAssignments,writeStoredRegionAssignments} from '../appearance-mode-state.js';
test('Shared assignment persistence and entry export preserve explicit clears and exact strings',()=>{
 const entry=structuredClone(card);
 writeStoredRegionAssignments(entry,{nsfwChest:'detail A, detail B;',nsfwLowerFront:''});
 assert.deepEqual(readStoredRegionAssignments(entry),{nsfwChest:'detail A, detail B;'});
 writeStoredRegionAssignments(entry,{nsfwChest:''});
 const roundTrip=parseEntryImport(JSON.stringify(createEntryExport('personas',entry))).entry;
 assert.deepEqual(readStoredRegionAssignments(roundTrip),{nsfwChest:''});
 assert.deepEqual(roundTrip.appearanceCatalog,card.appearanceCatalog);
});
