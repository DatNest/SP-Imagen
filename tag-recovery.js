import {normalizeAppearanceCatalog,parseBaseTags,normalizeSkinTags,NSFW_PRESETS,moveBaseRanges} from './appearance-board.js';
import {LEGACY_BODY_FIELDS,splitLegacyBodyTags,prepareBodyAppearance} from './legacy-body-migration.js';
import {normalizeAppearanceRanges,normalizeAppearanceSelections,visibleAppearanceRanges} from './appearance-visibility.js';
import {NESS_APPEARANCE_PRESETS} from './shared-data.js';
import {readStoredRegionAssignments,writeStoredRegionAssignments} from './appearance-mode-state.js';

export const RECOVERY_MODES={base:'Ракурсы',skin:'Под одеждой',nsfw:'NSFW'};
const modes=Object.keys(RECOVERY_MODES);
const key=s=>String(s||'').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g,'').trim().replace(/[,;\s]+$/,'').replace(/\s+/g,' ').toLowerCase();
const copy=x=>JSON.parse(JSON.stringify(x));
const records=data=>[...Object.entries(data?.personas||{}),...Object.entries(data?.characters||{})];
const find=(data,id)=>Object.hasOwn(data?.personas||{},id)?data.personas[id]:Object.hasOwn(data?.characters||{},id)?data.characters[id]:null;
const fields={thighMarks:'Отметины на бёдрах',kneeMarks:'Отметины на коленях',shinMarks:'Отметины на голенях',shoulderMarks:'Отметины на плечах',forearmMarks:'Отметины на предплечьях',nudeUpper:'Открытый верх',nudeLower:'Открытый низ'};
const intimate=/\b(?:nipples?|areol(?:a|ae|as)|labia|vulva(?:r)?|clitoris|genitals?|genitalia|pubic hair|pubic area|mons pubis|penis|testicles?|scrotum|anus|anal opening)\b/iu;
const textTags=value=>typeof value==='string'?parseBaseTags(value).map(t=>t.text):[];
const legacyMode=text=>intimate.test(text)?'nsfw':'skin';
function projection(record){
 const view=prepareBodyAppearance(record);
 return {view,catalog:normalizeAppearanceCatalog(view.appearanceCatalog,view.base||'',view.appearanceSkin,view,view.appearanceSections)};
}
function inventory(record){
 const {view,catalog}=projection(record),out=Object.fromEntries(modes.map(m=>[m,new Map()]));
 const mark=(mode,text,assigned=false)=>{
  const k=key(text);if(!k)return;
  out[mode].set(k,Boolean(out[mode].get(k)||assigned));
 };
 for(const mode of modes){
  for(const tag of catalog.modes[mode].tags)mark(mode,tag.text);
  for(const tag of record.appearanceCatalog?.modes?.[mode]?.tags||[])mark(mode,tag?.text);
 }
 const base=String(view.base||''),tags=parseBaseTags(base),ranges=normalizeAppearanceRanges(base,view.appearanceRanges),selections=normalizeAppearanceSelections(base,view.appearanceSelections);
 const configured=Object.values(selections).some(v=>v.length)||ranges.length>0;
 const selected=Object.keys(NESS_APPEARANCE_PRESETS).flatMap(id=>visibleAppearanceRanges(ranges,id,selections,true));
 for(const tag of tags)mark('base',tag.text,!configured||selected.some(r=>r.start<tag.end&&tag.start<r.end));
 const skin=normalizeSkinTags(view.appearanceSkin);
 const used=new Set(Object.values(skin.selections).flat());
 for(const tag of skin.tags)mark('skin',tag.text,used.has(tag.id));
 for(const tag of record.appearanceSkin?.tags||[])mark('skin',tag?.text);
 for(const value of Object.values(readStoredRegionAssignments(view)))for(const text of textTags(value))mark('nsfw',text,true);
 return out;
}
function sources(record,emit,source,backup=false){
 for(const field of Object.keys(LEGACY_BODY_FIELDS)){
  for(const [obj,label] of [[record,'старое поле'],[record.legacyBodyArchive,'архив миграции']]){
   const value=obj?.[field];if(typeof value!=='string')continue;
   for(const text of splitLegacyBodyTags(value))emit(text,legacyMode(text),source+label+' · '+fields[field]);
  }
 }
 for(const tag of record.appearanceCatalog?.tags||[])if(typeof tag?.text==='string')emit(tag.text,'base',source+'старый общий каталог',true);
 if(!backup)return;
 for(const mode of modes)for(const tag of record.appearanceCatalog?.modes?.[mode]?.tags||[])if(typeof tag?.text==='string')emit(tag.text,mode,source+RECOVERY_MODES[mode]);
 for(const text of textTags(record.base))emit(text,'base',source+'постоянная внешность');
 for(const tag of record.appearanceSkin?.tags||[])if(typeof tag?.text==='string')emit(tag.text,'skin',source+'открытая кожа');
 for(const [id,value] of Object.entries(readStoredRegionAssignments(record)))for(const text of textTags(value))emit(text,'nsfw',source+NSFW_PRESETS[id]);
}
// Restore only complete explicit assignments actually recorded in a backup.
 // Do not infer anatomy, use historical catalogue order as a substitute for
 // assignments, restore a deliberately cleared field, or overwrite current data.
function matchingRecord(current,previous){
 const names=new Set([current.name,...(Array.isArray(current.aliases)?current.aliases:[])].map(key).filter(Boolean));
 return [previous.name,...(Array.isArray(previous.aliases)?previous.aliases:[])].some(n=>names.has(key(n)));
}
function fieldMatchesCatalogue(record,value){
 const tags=record.appearanceCatalog?.modes?.nsfw?.tags;
 if(!Array.isArray(tags)||typeof value!=='string'||!value.trim())return false;
 const known=new Set(tags.map(t=>key(t?.text)).filter(Boolean));
 const values=textTags(value).map(key).filter(Boolean);
 return values.length>0&&values.every(text=>known.has(text));
}
function storedAssignmentRepairs(data,backups){
 const repairs=[];
 for(const [id,record] of records(data)){
  if(!record||typeof record!=='object')continue;
  const previous=backups.map(b=>find(b,id)).filter(old=>old&&matchingRecord(record,old));
  for(const field of Object.keys(NSFW_PRESETS)){
   if(Object.hasOwn(record,field))continue;
   const values=[...new Set(previous.filter(old=>Object.hasOwn(old,field)).map(old=>readStoredRegionAssignments(old)[field]))];
   if(values.length!==1||!fieldMatchesCatalogue(record,values[0]))continue;
   repairs.push({id,field,value:values[0]});
  }
 }
 return repairs;
}
export function restoreStoredAssignments(data,report){
 const next=copy(data);let restored=0;
 for(const {id,field,value} of report.assignmentRepairs||[]){
  const record=find(next,id);
  if(!record||!Object.hasOwn(NSFW_PRESETS,field)||Object.hasOwn(record,field)||!fieldMatchesCatalogue(record,value))continue;
  writeStoredRegionAssignments(record,{[field]:value});restored++;
 }
 return {data:next,restored};
}
export function auditLostTags(data,backups=[]){
 const parsed=[],seen=new Set();let skipped=0;
 for(const raw of backups){
  try{
   const serialized=typeof raw==='string'?raw:JSON.stringify(raw);
   if(!serialized||seen.has(serialized))continue;seen.add(serialized);
   const item=JSON.parse(serialized);
   if(item?.version!==1||!item.personas||!item.characters||typeof item.personas!=='object'||typeof item.characters!=='object'||Array.isArray(item.personas)||Array.isArray(item.characters))throw Error('backup');
   parsed.push(item);
  }catch{skipped++;}
 }
 const rows=[];
 for(const [id,record] of records(data)){
  if(!record||typeof record!=='object')continue;
  const inv=inventory(record),candidates=new Map();
  const emit=(text,mode,label,ambiguous=false)=>{
   const identity=key(text);if(!identity)return;
   let c=candidates.get(identity);
   if(!c){c={id,name:record.name||id,text,identity,sources:new Set(),suggested:new Set(),ambiguous:false};candidates.set(identity,c);}
   c.sources.add(label);if(!ambiguous)c.suggested.add(mode);else c.ambiguous=true;
  };
  sources(record,emit,'');
  // Current-only chips must be included even when no historical backup exists.
  for(const mode of modes)for(const tag of record.appearanceCatalog?.modes?.[mode]?.tags||[]){
   if(typeof tag?.text==='string'&&inv[mode].get(key(tag.text))===false)emit(tag.text,mode,'Текущий каталог · '+RECOVERY_MODES[mode]);
  }
  for(const [i,backup] of parsed.entries()){
   const old=find(backup,id);if(!old||typeof old!=='object')continue;
   const date=backup.savedAt?String(backup.savedAt).slice(0,10):'№'+(i+1);
   sources(old,emit,'Копия '+date+' · ',true);
  }
  for(const c of candidates.values()){
   const locations=modes.filter(m=>inv[m].has(c.identity)).map(m=>({mode:m,assigned:inv[m].get(c.identity)}));
   const suggestions=[...c.suggested];
   const missingModes=suggestions.filter(m=>!locations.some(l=>l.mode===m));
   const mode=missingModes.length===1?missingModes[0]:'';
   const status=!locations.length?'missing':missingModes.length?'elsewhere':locations.some(l=>!l.assigned&&suggestions.includes(l.mode))?'unassigned':locations.some(l=>l.assigned)?'assigned':'unassigned';
   rows.push({...c,sources:[...c.sources],suggested:suggestions,mode,locations,status,needsMode:!mode});
  }
 }
 return {rows,backupCount:parsed.length,skipped,assignmentRepairs:storedAssignmentRepairs(data,parsed)};
}
export function recoverLostTags(data,report,choices){
 const next=copy(data),byId=new Map(),seen=new Set();let added=0;
 const approved=new Map(report.rows.map(row=>[JSON.stringify([row.id,row.identity]),row]));
 for(const choice of choices){
  const row=approved.get(JSON.stringify([choice.id,choice.identity])),mode=choice.mode;
  if(!row||!modes.includes(mode)||!['missing','elsewhere'].includes(row.status))continue;
  const record=find(next,row.id);if(!record)continue;
  const k=JSON.stringify([row.id,mode,row.identity]);if(seen.has(k))continue;seen.add(k);
  let current=byId.get(row.id);
  if(!current){current={inventory:inventory(record),catalog:null};byId.set(row.id,current);}
  if(current.inventory[mode].has(row.identity))continue;
  if(!current.catalog){
   const raw=record.appearanceCatalog;
   current.catalog=raw?.modes&&modes.every(m=>Array.isArray(raw.modes[m]?.tags)&&Array.isArray(raw.modes[m]?.sections))?copy(raw):projection(record).catalog;
  }
  const target=current.catalog.modes[mode];
  let section=target.sections.find(s=>s.title==='Восстановленные');
  if(!section){
   const ids=new Set(target.sections.map(s=>s.id));let n=0,id;do{id='recovery'+(++n);}while(ids.has(id));
   section={id,title:'Восстановленные',before:target.tags.length};target.sections.push(section);
  }
  const ordered=[...target.sections].sort((a,b)=>a.before-b.before),index=ordered.indexOf(section);
  const position=ordered[index+1]?.before??target.tags.length;
  const used=new Set(target.tags.map(t=>t.id));let n=0,id;do{id='recovered'+(++n);}while(used.has(id));
  target.tags.splice(position,0,{id,text:row.text});
  for(const later of ordered.slice(index+1))later.before++;
  current.inventory[mode].set(row.identity,false);added++;
 }
 for(const [id,state] of byId)if(state.catalog)find(next,id).appearanceCatalog=state.catalog;
 return {data:next,added};
}

function removeMatchingText(value,identity){
 if(typeof value!=='string'||!value)return value;
 const parts=value.split(','),kept=parts.filter(part=>key(part)!==identity);
 return kept.length===parts.length?value:kept.map(part=>part.trim()).filter(Boolean).join(', ');
}
function removeFromRecord(record,identity){
 if(!record||typeof record!=='object')return false;
 let changed=false;
 const cleanObjectFields=obj=>{
  if(!obj||typeof obj!=='object')return;
  for(const field of [...Object.keys(LEGACY_BODY_FIELDS),'base']){
   if(typeof obj[field]!=='string')continue;
   const before=obj[field],next=removeMatchingText(before,identity);
   if(next===before)continue;
   obj[field]=next;changed=true;
   // The angles of the other tags are kept as places in this text: they move with it, or every tag after the removed one lost its angle.
   if(field==='base'){
    const remap=(list,allow)=>normalizeAppearanceRanges(next,moveBaseRanges(before,next,list),allow);
    if(Array.isArray(obj.appearanceRanges))obj.appearanceRanges=remap(obj.appearanceRanges,false);
    if(obj.appearanceSelections&&typeof obj.appearanceSelections==='object')obj.appearanceSelections=normalizeAppearanceSelections(next,Object.fromEntries(Object.entries(obj.appearanceSelections).map(([id,list])=>[id,Array.isArray(list)?remap(list,true):list])));
   }
  }
 };
 cleanObjectFields(record);cleanObjectFields(record.legacyBodyArchive);
 const catalog=record.appearanceCatalog;
 if(catalog&&typeof catalog==='object'){
  const filterTags=(tags,sections)=>{
   if(!Array.isArray(tags))return;
   const removedBefore=[];
   tags.forEach((tag,index)=>{if(key(tag?.text)===identity)removedBefore.push(index);});
   if(!removedBefore.length)return;
   const before=tags.length;
   if(Array.isArray(sections))for(const section of sections){
    const position=Number(section.before)||0;
    section.before=Math.max(0,position-removedBefore.filter(index=>index<position).length);
   }
   const kept=tags.filter(tag=>key(tag?.text)!==identity);
   tags.splice(0,tags.length,...kept);changed ||= before!==tags.length;
  };
  filterTags(catalog.tags,catalog.sections);
  for(const mode of modes)filterTags(catalog.modes?.[mode]?.tags,catalog.modes?.[mode]?.sections);
 }
 const skin=record.appearanceSkin;
 if(skin&&Array.isArray(skin.tags)){
  const removed=new Set(skin.tags.filter(tag=>key(tag?.text)===identity).map(tag=>tag.id));
  const before=skin.tags.length;skin.tags=skin.tags.filter(tag=>!removed.has(tag.id));changed ||= before!==skin.tags.length;
  if(skin.selections&&typeof skin.selections==='object')for(const [field,ids] of Object.entries(skin.selections)){
   if(!Array.isArray(ids))continue;
   const next=ids.filter(id=>!removed.has(id));if(next.length!==ids.length){skin.selections[field]=next;changed=true;}
  }
 }
 const assignments=readStoredRegionAssignments(record);let assignmentChanged=false;
 for(const [field,value] of Object.entries(assignments)){
  const next=removeMatchingText(value,identity);
  if(next!==value){assignments[field]=next;assignmentChanged=true;}
 }
 if(assignmentChanged){writeStoredRegionAssignments(record,assignments);changed=true;}
 return changed;
}
export function deleteLostTag(data,row){
 if(!row||!row.id||!row.identity)return {data,removed:false};
 const next=copy(data),root=find(next,row.id);if(!root)return {data,removed:false};
 let removed=removeFromRecord(root,row.identity);
 for(const version of Object.values(root.versions||{}))removed=removeFromRecord(version,row.identity)||removed;
 return {data:next,removed};
}
