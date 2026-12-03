import {normalizeCharacterName,characterNameKeys,findCharacter} from './character-identity.js';
// Match names in the actual scene or explicit pictured-subject hints, not captions,
// photographer instructions or the entire RP. A wardrobe never adds a cast member.
export function phoneWardrobeRows(wardrobe,master,scene,subjects=[]){
 const dir=new Map(Object.entries({...master?.personas,...master?.characters}));
 const normalized=' '+normalizeCharacterName(scene)+' ';
 const explicit=new Set(subjects.flatMap(characterNameKeys));
 const rows=[];
 for(const [name,outfit] of wardrobe||[]){
  const entry=findCharacter(dir,{name})?.record;
  const keys=[name,entry?.name,entry?.promptName,...(entry?.aliases||[])].flatMap(characterNameKeys);
  if(!keys.some(k=>k.length>=2&&(explicit.has(k)||normalized.includes(' '+k+' '))))continue;
  rows.push({name:entry?.name||name,outfit:String(outfit).slice(0,4000)});
 }
 return rows;
}
