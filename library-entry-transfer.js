import { validateLibraryVersions } from './library-versions.js';
// Portable single-record format. Local IDs and organizer data are deliberately excluded.
import { safeLibraryId, cloneLibrary } from './shared-data.js';
import { versionAppearance, versionEntries } from './library-versions.js';
import { keepPhotos, withoutPhotos } from './library-photo.js';
import { normalizeCharacterName } from './character-identity.js';

export const ENTRY_FORMAT='sp-imagen-library-entry';
const groups=['personas','characters'];
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(o,k)=>Object.hasOwn(o,k);
function checkTree(value,depth=0){
 if(depth>40)throw Error('Карточка слишком глубоко вложена.');
 if(value===null||typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value)))return;
 if(Array.isArray(value)){for(const item of value)checkTree(item,depth+1);return;}
 if(!isObject(value))throw Error('Карточка содержит недопустимое значение.');
 for(const [key,item] of Object.entries(value)){
  if(['__proto__','constructor','prototype'].includes(key))throw Error('Недопустимый ключ в карточке.');
  checkTree(item,depth+1);
 }
}
function checkArrayField(obj,key,check){
 if(own(obj,key)&&(!Array.isArray(obj[key])||!obj[key].every(check)))throw Error('Некорректное поле '+key+' в карточке.');
}
const tag=x=>isObject(x)&&typeof x.id==='string'&&typeof x.text==='string';
const section=x=>isObject(x)&&typeof x.id==='string'&&typeof x.title==='string';
const range=x=>isObject(x)&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start>=0&&x.end>x.start&&(x.text===undefined||typeof x.text==='string');
function checkCatalog(x){
 if(!isObject(x))throw Error('Некорректный каталог внешности.');
 checkArrayField(x,'tags',tag);checkArrayField(x,'sections',section);
}
function checkSelections(x,check){
 if(!isObject(x)||!Object.values(x).every(a=>Array.isArray(a)&&a.every(check)))throw Error('Некорректные привязки ракурсов.');
}
export function validateEntryData(entry){
 if(!isObject(entry)||typeof entry.name!=='string'||!entry.name.trim()||typeof entry.base!=='string'||!entry.base.trim())throw Error('В карточке нужны имя и постоянная внешность.');
 checkTree(entry);
 checkArrayField(entry,'aliases',x=>typeof x==='string');
 if(own(entry,'libraryIconData')&&(typeof entry.libraryIconData!=='string'||entry.libraryIconData.length>120000||!/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(entry.libraryIconData)))throw Error('Некорректная иконка карточки.');
 if(own(entry,'appearanceFormat')&&!['tags','prose'].includes(entry.appearanceFormat))throw Error('Некорректный формат внешности.');
 for(const key of ['promptName','subject','nsfwChest','nsfwLowerFront','nsfwLowerBack'])if(own(entry,key)&&typeof entry[key]!=='string')throw Error('Некорректное поле '+key+'.');
 checkArrayField(entry,'appearanceRanges',range);
 checkArrayField(entry,'appearanceSections',section);
 if(own(entry,'appearanceSelections'))checkSelections(entry.appearanceSelections,range);
 if(own(entry,'appearanceSkin')){
  const skin=entry.appearanceSkin;checkCatalog(skin);
  if(own(skin,'selections'))checkSelections(skin.selections,x=>typeof x==='string');
 }
 if(own(entry,'appearanceCatalog')){
  const catalog=entry.appearanceCatalog;checkCatalog(catalog);
  if(own(catalog,'modes')){
   if(!isObject(catalog.modes))throw Error('Некорректные режимы каталога.');
   for(const mode of Object.values(catalog.modes))checkCatalog(mode);
  }
 }
 validateLibraryVersions(entry,validateEntryData);
 return entry;
}
export function createEntryExport(group,entry){
 if(!groups.includes(group))throw Error('Неизвестный тип карточки.');
 validateEntryData(entry);
 const value={format:ENTRY_FORMAT,version:1,entryType:group==='personas'?'persona':'character',entry:cloneLibrary(withoutPhotos(entry))};
 return value;
}
export function parseEntryImport(raw){
 if(typeof raw!=='string')throw Error('Нужен JSON карточки.');
 let value;try{value=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Некорректный JSON карточки.');}
 if(!isObject(value)||value.format!==ENTRY_FORMAT||value.version!==1||!['persona','character'].includes(value.entryType))throw Error('Выбери JSON одной карточки SP Imagen, а не файл всей библиотеки.');
 checkTree(value);
 validateEntryData(value.entry);
 return {group:value.entryType==='persona'?'personas':'characters',entry:cloneLibrary(withoutPhotos(value.entry))};
}
// The only mutation is the final assignment. No automatic name matching,
// remapping of internal tag IDs, migration, or modification of organizer data.
export function applyEntryImport(draft,parsed,{targetId=null,newId=null,asVersion=false,versionId=null,versionLabel=null}={}){
 if(!groups.includes(parsed?.group))throw Error('Неизвестный тип карточки.');
 const entry=cloneLibrary(validateEntryData(parsed.entry));
 if(asVersion&&targetId===null)throw Error('Для альтернативной версии выбери существующую карточку.');
 let group,id;
 if(targetId!==null){
  if(typeof targetId!=='string'||!safeLibraryId(targetId))throw Error('Выбери существующего персонажа.');
  const matches=groups.filter(g=>own(draft[g],targetId));
  if(matches.length!==1)throw Error('Целевая карточка не найдена.');
  group=matches[0];id=targetId;
 }else{
  if(typeof newId!=='string'||!safeLibraryId(newId)||groups.some(g=>own(draft[g],newId))||own(draft.organizer?.characters||{},newId))throw Error('Не удалось создать уникальный ID карточки.');
  group=parsed.group;id=newId;
 }
 if(asVersion){
  const record=draft[group][id];
  const label=typeof versionLabel==='string'?versionLabel.trim():'';
  if(!label)throw Error('Укажи название альтернативной версии.');
  if(typeof versionId!=='string'||!/^[a-z][a-z0-9_]*$/.test(versionId)||['main','constructor','prototype','__proto__'].includes(versionId))throw Error('Некорректный ID новой версии.');
  if(own(record.versions||{},versionId))throw Error('Версия с таким ID уже существует.');
  const normalized=name=>String(name||'').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').trim();
  if(versionEntries(record).some(v=>normalized(v.label)===normalized(label)))throw Error('Версия с таким названием уже существует.');
  const next=cloneLibrary(record);
  next.versions={...(next.versions||{}),[versionId]:{label,appearance:versionAppearance(entry)}};
  validateEntryData(next);
  draft[group][id]=next;
  return {group,id,versionId};
 }
 // Somebody else's looks must not come with the face of the old card.
 const before=draft[group][id];
 if(before&&normalizeCharacterName(before.name)===normalizeCharacterName(entry.name))keepPhotos(before,entry);
 draft[group][id]=entry;
 return {group,id};
}
