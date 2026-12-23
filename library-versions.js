// A version is a complete independent appearance, never a shallow patch.
import { withoutPhotos } from './library-photo.js';
export const LIBRARY_VERSION_KEY='sp_imagen_library_versions';
const identityKeys=['name','aliases','promptName','subject'];
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const clone=v=>JSON.parse(JSON.stringify(v));
const safeId=id=>typeof id==='string'&&/^[a-z][a-z0-9_]*$/.test(id)&&!['constructor','prototype','__proto__','main'].includes(id);
export function versionEntries(record){
 return [{id:'main',label:'Основная'},...Object.entries(record?.versions||{}).map(([id,v])=>({id,label:v.label}))];
}
export function readLibraryPins(context){
 const pins=context?.chatMetadata?.variables?.[LIBRARY_VERSION_KEY];
 return plain(pins)?pins:{};
}
export function chosenLibraryVersion(record,pin){
 return typeof pin==='string'&&pin!=='main'&&own(record?.versions||{},pin)?pin:'main';
}
export function versionAppearance(entry){
 return clone(Object.fromEntries(Object.entries(entry).filter(([k])=>k!=='versions'&&!identityKeys.includes(k))));
}
export function resolveLibraryEntry(record,version='main'){
 const actual=chosenLibraryVersion(record,version);
 if(actual==='main'){const {versions,...entry}=record;return clone(entry);}
 const shared=Object.fromEntries(identityKeys.filter(k=>own(record,k)).map(k=>[k,record[k]]));
 return clone({...record.versions[actual].appearance,...shared});
}
export function writeLibraryVersion(record,version,entry){
 if(version==='main')return {...clone(entry),...(own(record,'versions')?{versions:record.versions}:{})};
 if(chosenLibraryVersion(record,version)!==version)throw Error('Версия внешности больше не существует.');
 const next={...record,versions:{...record.versions,[version]:{...record.versions[version],appearance:versionAppearance(entry)}}};
 for(const k of identityKeys){if(own(entry,k))next[k]=clone(entry[k]);else delete next[k];}
 return next;
}
export function setLibraryVersionIcon(record,version,icon){
 if(version==='main'){if(icon)record.libraryIconData=icon;else delete record.libraryIconData;return;}
 if(chosenLibraryVersion(record,version)!==version)throw Error('Версия внешности больше не существует.');
 const appearance=record.versions[version].appearance;
 if(icon)appearance.libraryIconData=icon;else delete appearance.libraryIconData;
}
export function validateLibraryVersions(record,validateEntry){
 if(!own(record,'versions'))return;
 if(!plain(record.versions))throw Error('Некорректный список версий внешности.');
 for(const [id,v] of Object.entries(record.versions)){
  if(!safeId(id)||!plain(v)||typeof v.label!=='string'||!v.label.trim()||!plain(v.appearance))throw Error('Некорректная версия внешности: '+id);
  if(['versions',...identityKeys,'__proto__','prototype','constructor'].some(k=>own(v.appearance,k)))throw Error('Версия не может переопределять общую личность.');
  validateEntry(resolveLibraryEntry(record,id));
 }
}
export function resolveLibraryForChat(data,pins={}){
 const missing=[],resolved={...data};
 for(const group of ['personas','characters']){
  resolved[group]=Object.fromEntries(Object.entries(data[group]||{}).map(([id,entry])=>{
   const requested=own(pins,id)?pins[id]:'main',actual=chosenLibraryVersion(entry,requested);
   if(requested!==actual&&requested!=='main')missing.push({id,name:entry.name,version:requested});
   return [id,resolveLibraryEntry(entry,actual)];
  }));
 }
 return {data:resolved,missing};
}
export async function saveLibraryPin(context,readContext,id,version,record){
 if(readContext().chat!==context.chat||readContext().chatId!==context.chatId||!context.chatMetadata||typeof context.saveMetadata!=='function')throw Error('Чат изменился или недоступно сохранение.');
 if(version!=='main'&&chosenLibraryVersion(record,version)!==version)throw Error('Сначала сохрани эту версию в библиотеке.');
 const vars=context.chatMetadata.variables??={},previous=vars[LIBRARY_VERSION_KEY],next={...readLibraryPins(context)};
 if(version==='main')delete next[id];else next[id]=version;
 vars[LIBRARY_VERSION_KEY]=next;
 try{await context.saveMetadata();}catch(e){if(vars[LIBRARY_VERSION_KEY]===next){if(previous===undefined)delete vars[LIBRARY_VERSION_KEY];else vars[LIBRARY_VERSION_KEY]=previous;}throw e;}
}
const notified=new WeakMap();
export function activeLibraryForChat(data,context,notify=()=>{}){
 const {data:active,missing}=resolveLibraryForChat(data,readLibraryPins(context));
 if(context?.chat&&typeof context.chat==='object'){
  const previous=notified.get(context.chat)||new Set(),current=new Set(missing.map(x=>x.id+':'+x.version));
  for(const item of missing)if(!previous.has(item.id+':'+item.version))notify('Версия «'+item.name+'» недоступна. Используется основная внешность.');
  notified.set(context.chat,current);
 }
 return active;
}
export function libraryVersionSignature(data,ids,pins={}){
 const records={...data.personas,...data.characters};
 return JSON.stringify([...new Set(ids||[])].sort().map(id=>{
  if(!records[id])return [id,null];
  const {libraryIconData,...appearance}=withoutPhotos(records[id]);
  return [id,pins[id]||'main',appearance];
 }));
}
