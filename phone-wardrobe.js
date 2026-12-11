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


// The existing RP parser supplies the source of truth. This layer only selects
// the source for the requested photo and matches the director's visible actors.
export function phoneWardrobeMode(options={}){
 return ['description','rp','merge'].includes(options.wardrobeMode)?options.wardrobeMode:options.useLatestOutfit===true?'rp':'description';
}
export function phoneOutfitFragments(outfit){
 const parts=[];let start=0,depth=0;
 const text=String(outfit||'');
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if('([{'.includes(ch))depth++;
  else if(')]}'.includes(ch))depth=Math.max(0,depth-1);
  else if(!depth&&',;\n'.includes(ch)){const part=text.slice(start,i).trim();if(part)parts.push(part);start=i+1;}
 }
 const tail=text.slice(start).trim();if(tail)parts.push(tail);
 return parts;
}
const fold=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const sameName=(a,b)=>{const keys=characterNameKeys(a);return characterNameKeys(b).some(k=>keys.includes(k));};
export function phoneWardrobeCandidates(wardrobe,master,scene,subjects=[]){
 const dir=new Map(Object.entries({...master?.personas,...master?.characters}));
 return phoneWardrobeRows(wardrobe,master,scene,subjects).map(row=>{
  const match=findCharacter(dir,{name:row.name});
  return {...row,aliases:[match?.record?.name,match?.record?.promptName,...(match?.record?.aliases||[])].filter(Boolean),fragments:phoneOutfitFragments(row.outfit)};
 });
}
export function phoneWardrobeForActor(rows,name){
 const matches=rows.filter(r=>[r.name,...(r.aliases||[])].some(n=>sameName(n,name)));
 return matches.length===1?matches[0]:null;
}
// Select only visible fragments from the exact actor's source record, never
// automatically insert a whole outfit. Older directors may use exact excerpts.
export function resolvePhoneWardrobe(rows,name,value,mode){
 const wear=String(value??'').trim();
 const row=phoneWardrobeForActor(rows,name);
 const marker=/\[\[PHONE_OUTFIT:([^\]]+)\]\]/giu;
 if(!row||mode==='description'){
  if(/\[\[PHONE_OUTFIT:/iu.test(wear))throw Error('Гардероб телефона: нет однозначной записи для '+name+'.');
  return wear;
 }
 if(!wear)return '';
 const pieces=[];let last=0;
 for(const m of wear.matchAll(marker)){
  if(mode==='rp'&&wear.slice(last,m.index).replace(/[\s,;]/g,''))throw Error('Гардероб телефона: лишнее описание одежды у '+name+'.');
  if(mode==='merge')pieces.push(wear.slice(last,m.index));
  const spec=m[1].trim().toLowerCase();
  if(spec!=='none'){
   if(!/^\d+(?:\s*,\s*\d+)*$/.test(spec))throw Error('Гардероб телефона: неверная ссылка на одежду '+name+'.');
   const indices=[...new Set(spec.split(',').map(Number))];
   if(indices.some(n=>n<1||n>row.fragments.length))throw Error('Гардероб телефона: неизвестный элемент одежды '+name+'.');
   pieces.push(indices.map(n=>row.fragments[n-1]).join(', '));
  }
  last=m.index+m[0].length;
 }
 if(last){
  const tail=wear.slice(last);
  if(mode==='rp'&&tail.replace(/[\s,;]/g,''))throw Error('Гардероб телефона: лишнее описание одежды у '+name+'.');
  if(mode==='merge')pieces.push(tail);
  const result=pieces.join(mode==='rp'?', ':'').replace(/^[\s,;]+|[\s,;]+$/gu,'');
  if(/\[\[PHONE_OUTFIT:/iu.test(result))throw Error('Гардероб телефона: некорректная ссылка у '+name+'.');
  return result;
 }
 if(/\[\[PHONE_OUTFIT:/iu.test(wear))throw Error('Гардероб телефона: некорректная ссылка у '+name+'.');
 if(mode==='merge')return wear;
 const source=fold(row.outfit);
 if(fold(wear)===source||phoneOutfitFragments(wear).every(part=>source.includes(fold(part))))return wear;
 // Natural-language records in another language need translation by the director;
 // a literal comparison cannot verify semantic equivalence in that case.
 if(/[^\u0000-\u024f]/u.test(row.outfit))return wear;
 throw Error('Гардероб телефона: режиссёр указал одежду '+name+', которой нет в актуальной записи RP. Картинка не отправлена. Повтори или выбери «Из RP с учётом описания».');
}
