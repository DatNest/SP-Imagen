// An existing, complete wardrobe record and a missing record have different meanings.
// Keep the original user-authored garment text; classification is metadata only.
const emptyRecord=/^(?:none|no clothes|no clothing|nothing|naked|nude|unclothed|без одежды|нет одежды|ничего|нет|голый|голая|обнаж[её]н(?:а)?)$/iu;
const unknownRecord=/^(?:unknown|not set|unspecified|null|undefined|не указано|не указан|не установлено|неизвестно|[—–-])$/iu;
export function normalizeRecordedWardrobe(value){
 if(typeof value!=='string')return null;
 const s=value.trim();
 if(unknownRecord.test(s))return null;
 return !s||emptyRecord.test(s)?'no clothing':s;
}
const upper=/\b(?:shirts?|blouses?|sweaters?|cardigans?|hoodies?|jackets?|coats?|tops?|turtlenecks?|bras?|bustiers?|corsets?|vests?|blazers?|tank tops?|undershirts?|tunics?)\b|(?:рубашк|футболк|кофт|свитер|жилет|куртк|блуз|майк|пиджак|лифчик|бюстгальтер|туник)/iu;
const lower=/\b(?:trousers?|pants|jeans|shorts|skirts?|leggings|tights|briefs|panties|boxers?|underpants|swim trunks|loincloth)\b|(?:брюк|штан|джинс|шорт|юбк|легинс|колгот|трус)/iu;
const both=/\b(?:dress(?:es)?|robes?|jumpsuits?|overalls|bodysuits?|swimsuits?|bikinis?|leotards?|onesies?|gowns?|uniforms?|suits?|outfits?|towels?|blankets?|sheets?)\b|(?:плать|халат|комбинезон|купальник|костюм|полотенц|одеял|простын)/iu;
const accessory=/\b(?:wrist[ -]?watch(?:es)?|watch(?:es)?|scrunchies|scrunchie|earrings?|necklaces?|bracelets?|rings?|glasses|eyeglasses|spectacles|hair[ -]?(?:ties?|clips?|pins?)|chokers?|pendants?|wristbands?|anklets?|shoes|boots|socks|sandals|slippers|hats?|caps?|gloves|belts?)\b|(?:час[ыаов]|резинк|серьг|браслет|кольц|очк|заколк|кулон|ожерель|чокер|носк|ботин|туфл|перчатк)/iu;
export function wardrobeCoverage(value){
 const normalized=normalizeRecordedWardrobe(value);
 if(normalized===null)return {upper:'unknown',lower:'unknown'};
 if(normalized==='no clothing')return {upper:'uncovered',lower:'uncovered'};
 let u=false,l=false,uncertain=false;
 const parts=normalized.split(/[,;\n]+/u).map(x=>x.trim()).filter(Boolean);
 for(const part of parts){
  if(emptyRecord.test(part))continue;
  // Free-form negatives, layers and alternatives cannot be reliably classified.
  if(/\b(?:no|not|without|removed|except|or|maybe|unknown)\b|(?:снят|без\s|неизвест|или\s|не\s+надет)/iu.test(part)){uncertain=true;continue;}
  if(both.test(part)){u=true;l=true;continue;}
  const a=upper.test(part),b=lower.test(part);
  if(a||b){u||=a;l||=b;continue;}
  if(!accessory.test(part)||/\b(?:with|and|plus)\b|(?:\sи\s|\sс\s)/iu.test(part))uncertain=true;
 }
 return {upper:u?'covered':uncertain||!parts.length?'unknown':'uncovered',lower:l?'covered':uncertain||!parts.length?'unknown':'uncovered'};
}
// Only explicit, named records are classified; no row is not a blank row.
export function readReviewedWardrobe(text){
 const result=new Map();
 let current=null;
 const flush=()=>{if(current){const value=normalizeRecordedWardrobe(current.parts.join('; ').trim());if(value!==null)result.set(current.name,value);current=null;}};
 for(const line of String(text||'').split(/\r?\n/)){
  const match=line.match(/^\s*(.+?)[_\s-]+outfit\s*[:：]\s*(.*?)\s*$/iu);
  if(match){flush();current={name:match[1].trim(),parts:[match[2]]};}
  else if(current&&line.trim())current.parts.push(line.trim());
 }
 flush();return result;
}


// The coverage classification does not create appearance tags. It decides
// which existing user-authored region data is eligible for the visibility pass.
// Unknown coverage keeps the existing legacy director path.
export const REGIONAL_FIELDS=Object.freeze({
 upper_front:'nsfwChest',
 lower_front:'nsfwLowerFront',
 lower_back:'nsfwLowerBack'
});
export function partitionRegionalAppearance(entry,coverage){
 const regions={},legacy={};
 for(const [part,key] of Object.entries(REGIONAL_FIELDS)){
  const value=entry?.[key];
  if(typeof value!=='string'||!value.trim())continue;
  const state=part==='upper_front'?coverage?.upper:coverage?.lower;
  if(state==='uncovered')regions[part]=value;
  else if(state!=='covered')legacy[key]=value;
 }
 return {regions,legacy};
}
export function hasRegionalSelections(record){
 return Object.keys(REGIONAL_FIELDS).some(key=>typeof record?.regionTags?.[key]==='string'&&record.regionTags[key].trim());
}
export function formatRegionalParts(record,parts){
 return [...new Set(parts)].filter(part=>Object.hasOwn(REGIONAL_FIELDS,part))
  .map(part=>record?.regionTags?.[part]).filter(v=>typeof v==='string'&&v.trim())
  .map(v=>v.trim().replace(/[,;\s]+$/u,'')).join(', ');
}
