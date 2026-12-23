// Mutate the library draft only; all persistence still uses the existing verified save.
export function bulkTagState(draft,selected,tagId){
 const ids=[...selected];const count=ids.filter(id=>draft.organizer.characters[id]?.tagIds?.includes(tagId)).length;
 return count===0?'none':count===ids.length?'all':'partial';
}
export function setBulkTag(draft,selected,tagId,add){
 if(!draft.organizer.tags.some(tag=>tag.id===tagId))return false;
 let changed=false;
 for(const id of selected){
  if(!Object.hasOwn(draft.personas,id)&&!Object.hasOwn(draft.characters,id))continue;
  const meta=draft.organizer.characters[id]||{},tags=new Set(meta.tagIds||[]);
  if(tags.has(tagId)===add)continue;
  if(add)tags.add(tagId);else tags.delete(tagId);
  draft.organizer.characters[id]={...meta,tagIds:[...tags]};changed=true;
 }
 return changed;
}
const hollow=value=>value===undefined||value===null||value===''||value===false||(typeof value==='object'&&Object.values(value).every(hollow));
/** A card nobody has written anything into: only the name it was created with, or none. */
export function untouchedCard(record,meta,defaultName){
 const {name='',...rest}=record||{};
 return ['',defaultName].includes(String(name).trim())&&hollow(rest)&&hollow(meta);
}
/** Return one record to its saved state; a record that was never saved is removed. */
export function restoreLibraryRecord(draft,saved,id){
 const group=['characters','personas'].find(key=>Object.hasOwn(saved[key]||{},id));
 if(!group){deleteLibraryRecords(draft,[id]);delete draft.organizer.characters[id];return false;}
 delete draft[group==='characters'?'personas':'characters'][id];
 draft[group][id]=JSON.parse(JSON.stringify(saved[group][id]));
 const meta={...saved.organizer?.characters?.[id]};
 // A tag deleted meanwhile does not come back with the card.
 if(meta.tagIds){meta.tagIds=meta.tagIds.filter(tagId=>draft.organizer.tags.some(tag=>tag.id===tagId));if(!meta.tagIds.length)delete meta.tagIds;}
 if(Object.keys(meta).length)draft.organizer.characters[id]=meta;else delete draft.organizer.characters[id];
 return true;
}
export function deleteLibraryRecords(draft,selected){
 let count=0;
 for(const id of selected){
  for(const group of ['personas','characters']){
   if(!Object.hasOwn(draft[group],id))continue;
   delete draft[group][id];delete draft.organizer.characters[id];count++;
  }
 }
 return count;
}
