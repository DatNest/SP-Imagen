import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEntryExport,parseEntryImport} from '../library-entry-transfer.js';
import {resolveLibraryEntry,resolveLibraryForChat,versionAppearance,writeLibraryVersion,setLibraryVersionIcon,saveLibraryPin,readLibraryPins,validateLibraryVersions,libraryVersionSignature} from '../library-versions.js';
const record={name:'Aang',aliases:['Аанг'],promptName:'Aang',subject:'boy',base:'adult, tall',appearanceRanges:[{start:0,end:5}],libraryIconData:'main icon',versions:{child:{label:'Детство',appearance:{base:'child, short',libraryIconData:'child icon'}},teen:{label:'Позже',appearance:{base:'teenager'}}}};
const data={personas:{},characters:{aang:record}};
test('independent versions and stable identity',()=>{
 assert.equal(resolveLibraryEntry(record).base,'adult, tall');
 const child=resolveLibraryEntry(record,'child');
 assert.equal(child.base,'child, short');assert.equal(child.name,'Aang');assert.deepEqual(child.aliases,['Аанг']);
 assert.equal(child.libraryIconData,'child icon');assert.equal(child.appearanceRanges,undefined);assert.equal(child.versions,undefined);
 assert.equal(resolveLibraryEntry(record,'teen').libraryIconData,undefined);
 assert.equal(resolveLibraryForChat(data,{aang:'deleted'}).missing.length,1);
 assert.equal(resolveLibraryForChat(data,{aang:'deleted'}).data.characters.aang.base,record.base);
});
test('editing one version and its portrait leaves other versions untouched',()=>{
 const next=writeLibraryVersion(record,'child',{...resolveLibraryEntry(record,'child'),base:'short, black hair'});
 assert.equal(next.base,record.base);assert.equal(next.versions.teen.appearance.base,'teenager');
 assert.equal(next.versions.child.appearance.base,'short, black hair');
 setLibraryVersionIcon(next,'child','new portrait');assert.equal(next.libraryIconData,'main icon');assert.equal(next.versions.child.appearance.libraryIconData,'new portrait');
 assert.equal(versionAppearance(resolveLibraryEntry(record,'child')).name,undefined);
 assert.equal(writeLibraryVersion(next,'main',{...resolveLibraryEntry(next),base:'new main'}).versions.child.appearance.base,'short, black hair');
});
test('chat-specific pins with rollback and fallback',async()=>{
 const make=id=>({chat:[],chatId:id,chatMetadata:{variables:{}},saveMetadata:async()=>{}});
 const first=make('a'),second=make('b');
 await saveLibraryPin(first,()=>first,'aang','child',record);
 assert.equal(readLibraryPins(first).aang,'child');assert.deepEqual(readLibraryPins(second),{});
 await assert.rejects(saveLibraryPin(first,()=>second,'aang','teen',record));
 first.saveMetadata=async()=>{throw Error('failed');};
 await assert.rejects(saveLibraryPin(first,()=>first,'aang','teen',record));assert.equal(readLibraryPins(first).aang,'child');
 first.saveMetadata=async()=>{};await saveLibraryPin(first,()=>first,'aang','main',record);assert.deepEqual(readLibraryPins(first),{});
});
test('version validation and preparation consistency',()=>{
 const validate=e=>{assert.equal(typeof e.base,'string');assert.equal(e.name,'Aang');};
 validateLibraryVersions(record,validate);
 assert.throws(()=>validateLibraryVersions({...record,versions:{bad:{label:'bad',appearance:{name:'wrong',base:'x'}}}},validate));
 const a=resolveLibraryForChat(data,{aang:'child'}).data,b=resolveLibraryForChat(data,{}).data;
 assert.notEqual(libraryVersionSignature(a,['aang'],{aang:'child'}),libraryVersionSignature(b,['aang'],{}));
});

test('Single-card transfer preserves each version and portrait without exporting chat pins',()=>{
 const valid={name:'Example',base:'black hair',libraryIconData:'data:image/png;base64,iVBORw0KGgo=',versions:{other:{label:'Other',appearance:{base:'white hair',libraryIconData:'data:image/webp;base64,UklGRg=='}}}};
 const payload=createEntryExport('characters',valid),parsed=parseEntryImport(JSON.stringify(payload));
 assert.deepEqual(parsed.entry,valid);assert.equal(payload.sp_imagen_library_versions,undefined);
 assert.throws(()=>createEntryExport('characters',{...valid,versions:{x:{label:'x',appearance:{base:'x',libraryIconData:'https://example.org/a'}}}}));
});
test('Version popup is outside rows, toggles, and dismisses on outside interaction',()=>{
 const source=readFileSync(new URL('../library-runtime.js',import.meta.url),'utf8'),css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 const start=source.indexOf(' function openVersions(id,anchor)'),end=source.indexOf(' const recordTagScroll=',start);
 const handlers=new Map();
 function node(text='',parent=null){const n={textContent:text,parent,children:[],dataset:{},attrs:{},isConnected:true,setAttribute(k,v){this.attrs[k]=v;},contains(target){for(let t=target;t;t=t.parent)if(t===this)return true;return false;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.isConnected=false;}};parent?.children.push(n);return n;}
 const panel=node(),row=node('',panel),anchor=node('',row),other=node('',panel);
 const doc={addEventListener(k,v){handlers.set(k,v);},removeEventListener(k,v){if(handlers.get(k)===v)handlers.delete(k);}};
 const record={name:'Example',base:'black hair',versions:{alt:{label:'Alt',appearance:{base:'white hair'}}}};
 const factory=new Function('document','panel','record','node','versionEntries','resolveLibraryEntry', 
  'let busy=false,versionAnchor=null,closeTagPicker=()=>{};const tryFlush=()=>true,closeNessTooltip=()=>{},findDraftRecord=()=>record,el=(tag,text,parent)=>node(text,parent),button=(text,parent,fn)=>Object.assign(node(text,parent),{onclick:fn}),libraryIcon=()=>{},loadNessTheme=()=>null,applyNessTheme=()=>{},activeVersion=()=>"main",pinFor=()=>undefined,positionNessPopover=(box,anchor)=>{box.positionedAgainst=anchor;};'+source.slice(start,end)+'return {openVersions,close:()=>closeTagPicker()};');
 const ui=factory(doc,panel,record,node,entry=>[{id:'main',label:'Основная'},{id:'alt',label:'Alt'}],(entry,id)=>id==='main'?entry:entry.versions[id].appearance);
 ui.openVersions('example',anchor);
 assert.equal(panel.children.length,3);assert.equal(row.children.length,1);assert.equal(panel.children[2].positionedAgainst,anchor);assert.equal(anchor.attrs['aria-expanded'],'true');
 ui.openVersions('example',anchor);assert.equal(panel.children.length,2);assert.equal(anchor.attrs['aria-expanded'],'false');assert.equal(handlers.size,0);
 ui.openVersions('example',anchor);handlers.get('pointerdown')({target:other});assert.equal(panel.children.length,2);assert.equal(handlers.size,0);
 ui.openVersions('example',anchor);handlers.get('pointerdown')({target:anchor});assert.equal(panel.children.length,3);ui.close();
 assert.match(css,/\.ness-version-popover\{\s*position:fixed/);assert.match(source,/versionDialog\?\.finish\(\);closeTagPicker\(\)/);
});
