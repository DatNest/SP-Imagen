import test from 'node:test';
import assert from 'node:assert/strict';
import {auditLostTags,recoverLostTags,restoreStoredAssignments,deleteLostTag} from '../tag-recovery.js';
import {normalizeAppearanceCatalog} from '../appearance-board.js';
import {createLibraryStore,LIBRARY_FILE,BACKUP_FILE} from '../library-persistence.js';
import {readFileSync} from 'node:fs';

const make=(entry)=>({version:1,personas:{},characters:{a:entry}});
const catalog=()=>({tags:[{id:'old',text:'forgotten catalog tag'}],sections:[],modes:{
 base:{tags:[{id:'b1',text:'blue eyes'},{id:'b2',text:'unassigned hair'}],sections:[{id:'s1',title:'Original',before:0}]},
 skin:{tags:[{id:'s1',text:'small scar'}],sections:[]},nsfw:{tags:[],sections:[]}
}});
test('Audit compares archived fields, historical catalogues and backups by ID without changing current data',()=>{
 const data=make({name:'Current',base:'blue eyes',appearanceCatalog:catalog(),appearanceSkin:{tags:[{id:'s1',text:'small scar'}],selections:{arms:['s1']},sections:[]},
 legacyBodyArchive:{shoulderMarks:'small scar; lost tattoo',nudeUpper:'missing anatomical detail'}});
 const old=make({name:'Former name',base:'blue eyes, unassigned hair, old freckles',appearanceCatalog:{modes:{skin:{tags:[{id:'a',text:'blue eyes'}]},nsfw:{tags:[{id:'a',text:'old anatomy'}]}}}});
 old.characters.b={name:'Current',base:'wrong character tag'};
 const before=JSON.stringify(data),report=auditLostTags(data,[JSON.stringify(old),old,'bad json']);
 assert.equal(JSON.stringify(data),before);
 assert.equal(report.backupCount,1);assert.equal(report.skipped,1);
 const by=text=>report.rows.find(x=>x.text===text);
 assert.equal(by('forgotten catalog tag').status,'missing');assert.equal(by('forgotten catalog tag').needsMode,true);
 assert.equal(by('lost tattoo').mode,'skin');assert.equal(by('lost tattoo').status,'missing');
 assert.equal(by('small scar').status,'assigned');
 assert.equal(by('unassigned hair').status,'unassigned');
 assert.equal(by('old freckles').status,'missing');
 assert.equal(by('old anatomy').mode,'nsfw');
 assert.ok(by('blue eyes').locations.some(l=>l.mode==='base'&&l.assigned));
 assert.equal(by('wrong character tag'),undefined);
});
test('Recovery adds selected chips only and preserves IDs, source text, selections and unrelated metadata',()=>{
 const data=make({name:'Example',base:'blue eyes',appearanceCatalog:catalog(),appearanceSkin:{tags:[{id:'s1',text:'small scar'}],selections:{arms:['s1']},sections:[]},legacyBodyArchive:{shoulderMarks:'lost tattoo; ignored mark'},custom:{x:true}});
 const before=JSON.stringify(data),report=auditLostTags(data),row=report.rows.find(x=>x.text==='lost tattoo');
 const choice={id:row.id,identity:row.identity,mode:'skin'};
 const result=recoverLostTags(data,report,[choice,choice,{id:'a',identity:'unknown',mode:'skin'}]);
 assert.equal(result.added,1);assert.equal(JSON.stringify(data),before);
 const after=result.data.characters.a,original=data.characters.a;
 assert.deepEqual(after.appearanceSkin,original.appearanceSkin);assert.equal(after.base,original.base);assert.deepEqual(after.custom,original.custom);assert.deepEqual(after.legacyBodyArchive,original.legacyBodyArchive);
 assert.deepEqual(after.appearanceCatalog.modes.base,original.appearanceCatalog.modes.base);
 assert.deepEqual(after.appearanceCatalog.modes.skin.tags.slice(0,1),original.appearanceCatalog.modes.skin.tags);
 assert.equal(after.appearanceCatalog.modes.skin.tags[1].text,'lost tattoo');
 assert.equal(after.appearanceCatalog.modes.skin.sections[0].title,'Восстановленные');
 assert.equal(recoverLostTags(result.data,report,[choice]).added,0);
 assert.equal(auditLostTags(result.data).rows.find(x=>x.text==='lost tattoo').status,'unassigned');
});
test('An existing tag in another mode may be recovered deliberately but never duplicated in its existing mode',()=>{
 const data=make({name:'Example',base:'blue eyes',appearanceCatalog:catalog(),legacyBodyArchive:{shoulderMarks:'blue eyes'}});
 const report=auditLostTags(data),row=report.rows.find(x=>x.text==='blue eyes');
 assert.equal(row.status,'elsewhere');
 assert.equal(recoverLostTags(data,report,[{id:'a',identity:row.identity,mode:'base'}]).added,0);
 const result=recoverLostTags(data,report,[{id:'a',identity:row.identity,mode:'skin'}]);
 assert.equal(result.added,1);assert.equal(result.data.characters.a.base,'blue eyes');
});
test('Recovered chips survive normalisation and remain unassigned',()=>{
 const data=make({name:'Example',base:'blue eyes',legacyBodyArchive:{shinMarks:'old mark'}});
 const report=auditLostTags(data),row=report.rows[0];
 const result=recoverLostTags(data,report,[{id:row.id,identity:row.identity,mode:'skin'}]);
 const entry=result.data.characters.a,normalized=normalizeAppearanceCatalog(entry.appearanceCatalog,entry.base,entry.appearanceSkin,entry);
 assert.equal(normalized.modes.skin.tags[0].text,'old mark');assert.equal(entry.appearanceSkin,undefined);
});
test('Manual recovery history reads separate backup without writes and reports unreadable backup',async()=>{
 const raw=n=>JSON.stringify(make({name:'Example',base:n}));
 const envelope=(current,history)=>JSON.stringify({format:'sp-imagen-library-store-v1',current,history});
 const files=new Map([[LIBRARY_FILE,envelope(raw('new'),[raw('old')])],[BACKUP_FILE,envelope(raw('old'),[raw('older')])]]);
 const store=createLibraryStore({transport:{read:async name=>files.get(name)??null,write:async()=>{throw Error('must not write');}},locks:null});
 await store.refresh();
 assert.deepEqual(await store.recoveryHistory(),{history:[raw('old'),raw('older')],skipped:0});
 files.set(BACKUP_FILE,'broken');
 assert.deepEqual(await store.recoveryHistory(),{history:[raw('old')],skipped:1});
});
test('Recovery audit is opt-in in framing settings and restores through the ordinary draft',()=>{
 const src=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8');
 assert.match(src,/button\('Проверить потерянные теги',dialog.body/);
 assert.match(src,/dialog.finish\(\);void openTagRecovery\(\)/);
 assert.match(src,/draft=result.data;view.resetEditor\(\)/);
 assert.match(src,/const chosen=new Map\(\),modeByRow=new Map\(\)/);
 const open=src.slice(src.indexOf('async function openTagRecovery(){'),src.indexOf('const rulesButton='));
 assert.doesNotMatch(open,/saveMasterLibrary\(/);
});

test('An absent historical mode copy is reported even when the same tag is assigned in another historical mode',()=>{
 const data=make({name:'Example',base:'blue eyes',appearanceCatalog:catalog()});
 const previous=make({name:'Old name',base:'blue eyes',appearanceCatalog:{modes:{skin:{tags:[{id:'s',text:'blue eyes'}]}}}});
 const row=auditLostTags(data,[previous]).rows.find(x=>x.text==='blue eyes');
 assert.equal(row.status,'elsewhere');assert.equal(row.mode,'skin');assert.deepEqual(row.locations,[{mode:'base',assigned:true}]);
});
test('Recovery inserts into the existing empty recovery section before adjacent empty sections',()=>{
 const c=catalog();c.modes.skin.sections=[{id:'r',title:'Восстановленные',before:1},{id:'empty',title:'Empty',before:1}];
 const data=make({name:'Example',base:'blue eyes',appearanceCatalog:c,legacyBodyArchive:{shinMarks:'old mark; another old mark'}});
 const report=auditLostTags(data);
 const result=recoverLostTags(data,report,report.rows.filter(x=>x.mode==='skin'&&x.status==='missing').map(x=>({id:x.id,identity:x.identity,mode:'skin'})));
 assert.equal(result.added,2);
 assert.deepEqual(result.data.characters.a.appearanceCatalog.modes.skin.sections,[{id:'r',title:'Восстановленные',before:1},{id:'empty',title:'Empty',before:3}]);
});

test('Saving the recovery draft uses the preserving path instead of remigrating unrelated records',()=>{
 const src=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8');
 assert.match(src,/draft=result.data;view.resetEditor\(\);recoveryPending=true/);
 assert.match(src,/saveMasterLibrary\(draft,baseline,\{preserveUserFields:recoveryPending\|\|pendingEntryTransfer,amend:/);
});

test('Current catalogue-only entries are visible to the integrity audit without historical data',()=>{
 const c=catalog();c.tags=[];c.modes.nsfw.tags=[{id:'a1',text:'detail A'},{id:'a2',text:'detail B'}];
 const current=make({name:'Example',base:'blue eyes',appearanceCatalog:c,nsfwChest:'detail A'});
 const report=auditLostTags(current);
 assert.equal(report.rows.find(x=>x.text==='detail B').status,'unassigned');
 assert.equal(report.assignmentRepairs.length,0);
});
test('Recovery of an exact stored assignment is opt-in and preserves IDs and original catalogue',()=>{
 const c=catalog();c.modes.nsfw.tags=[{id:'a1',text:'detail A'},{id:'a2',text:'detail B'}];
 const current=make({name:'Example',base:'blue eyes',appearanceCatalog:c});
 const old=make({name:'Example',base:'blue eyes',nsfwChest:'detail A, detail B;'});
 const report=auditLostTags(current,[old]);
 assert.equal(report.assignmentRepairs.length,1);
 const result=restoreStoredAssignments(current,report);
 assert.equal(result.restored,1);
 assert.deepEqual(result.data.characters.a,{...current.characters.a,nsfwChest:'detail A, detail B;'});
 assert.equal(current.characters.a.nsfwChest,undefined);
 assert.equal(restoreStoredAssignments(result.data,report).restored,0);
});
test('Assignment recovery respects empty fields, conflicting backups and unrelated identities',()=>{
 const c=catalog();c.modes.nsfw.tags=[{id:'a1',text:'detail A'},{id:'a2',text:'detail B'}];
 const current=make({name:'Example',base:'blue eyes',appearanceCatalog:c});
 const old=make({name:'Example',base:'blue eyes',nsfwChest:'detail A'});
 assert.equal(auditLostTags(current,[old,make({name:'Example',base:'blue eyes',nsfwChest:''})]).assignmentRepairs.length,0);
 assert.equal(auditLostTags(current,[old,make({name:'Example',base:'blue eyes',nsfwChest:'detail B'})]).assignmentRepairs.length,0);
 assert.equal(auditLostTags(current,[make({name:'Other',base:'blue eyes',nsfwChest:'detail A'})]).assignmentRepairs.length,0);
 assert.equal(auditLostTags(current,[make({name:'Example',base:'blue eyes',nsfwChest:'missing text'})]).assignmentRepairs.length,0);
 current.characters.a.nsfwChest='';
 assert.equal(auditLostTags(current,[old]).assignmentRepairs.length,0);
});

test('Deleting a lost tag keeps the angles of the tags that stand after it in the text, also in versions',()=>{
 const base='blue eyes, old scar, long red hair;';
 const at=text=>({start:base.indexOf(text),end:base.indexOf(text)+text.length,text});
 const entry=()=>({name:'Example',base,
  appearanceRanges:[{...at('blue eyes'),region:'face',view:'front'},{...at('long red hair'),region:'hair',view:'any'}],
  appearanceSelections:{face:[at('blue eyes')],head:[at('long red hair')]}});
 const data=make({...entry(),versions:{v2:entry()}});
 const {data:next,removed}=deleteLostTag(data,{id:'a',identity:'old scar'});
 assert.equal(removed,true);
 for(const card of [next.characters.a,next.characters.a.versions.v2]){
  assert.equal(card.base,'blue eyes, long red hair;');
  assert.deepEqual(card.appearanceRanges.map(r=>[card.base.slice(r.start,r.end),r.region]),[['blue eyes','face'],['long red hair','hair']]);
  assert.deepEqual(card.appearanceSelections.head.map(r=>card.base.slice(r.start,r.end)),['long red hair']);
  assert.deepEqual(card.appearanceSelections.face.map(r=>card.base.slice(r.start,r.end)),['blue eyes']);
 }
 assert.equal(data.characters.a.base,base,'the original data is left as it was');
});
