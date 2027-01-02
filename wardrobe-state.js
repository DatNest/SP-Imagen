import { wornKind } from './wardrobe-paint.js';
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
// "Two buttons at the top", "high-top sneakers", "dress shoes": the word is a place or a sort, not one more garment.
const notGarment=/\b(?:at|on|to|near|along|around|across)\s+the\s+(?:very\s+)?top\b|\btop(?=\s+(?:buttons?|edges?|half|hems?|bands?|rows?|parts?|sections?|seams?|straps?|buckles?|layers?)\b)|\btop[- ]?stitch\w*|\b(?:high|low|mid)[- ]tops?\b|\bdress(?=\s+(?:shoes?|boots?|socks?|shirts?|pants|trousers)\b)|\bsuit(?=\s+(?:jackets?|blazers?|vests?|pants|trousers)\b)/giu;
// A single classifier serves the review table and the structured wardrobe slot.
// Unrecognised text is kept, not silently deleted.
function garmentPart(source){
 const part=source.replace(notGarment,' ').trim()||source;
 if(emptyRecord.test(part))return 'empty';
 if(/\b(?:no|not|without|removed|except|or|maybe|unknown)\b|(?:снят|без\s|неизвест|или\s|не\s+надет)/iu.test(part))return 'unknown';
 // Lipstick and nail polish cover nothing and say nothing about the clothes.
 if(wornKind(part.replace(/\([^()]*\)\s*$/u,'')))return 'paint';
 if(both.test(part))return 'both';
 const a=upper.test(part),b=lower.test(part);
 if(a&&b)return 'both';
 if(a)return 'upper';
 if(b)return 'lower';
 if(accessory.test(part)&&!/\b(?:with|and|plus)\b|(?:\sи\s|\sс\s)/iu.test(part))return 'accessory';
 // "bronze bracelet with engraved leaves": after "with" come details of the same thing.
 const [head,...details]=part.split(/\s(?:with|с|со)\s/iu);
 if(details.length&&accessory.test(head)&&!/\b(?:and|plus)\b|\sи\s/iu.test(head)&&!/\b(?:garments?|clothes|clothing|attire|costume|kimono|sarong|sari)\b|(?:одежд|наряд|кимоно)/iu.test(details.join(' ')))return 'accessory';
 return 'unknown';
}
// Split only top-level wardrobe fields. Keep weighted and grouped phrases intact.
function pieces(value){
 const text=String(value||''),out=[];let from=0,depth=0,weighted=false;
 for(let i=0;i<text.length;i++){
  const char=text[i];
  if(char===':'&&text[i+1]===':'){weighted=!weighted;i++;continue;}
  if('{[('.includes(char))depth++;
  else if('}])'.includes(char))depth=Math.max(0,depth-1);
  if(!depth&&!weighted&&/[,;\n]/u.test(char)){
   out.push(text.slice(from,i));let end=i+1;
   while(end<text.length&&/[,;\n]/u.test(text[end]))end++;
   out.push(text.slice(i,end));from=end;i=end-1;
  }
 }
 out.push(text.slice(from));return out;
}
// «Nude», «completely naked», «nude except for her rings», «wearing only rings»: the person is bare, and what comes after it
// is only what stays on. «Nude lipstick» and «nude heels» are a colour: the word has to stand alone.
const BARE_HEAD='(?:(?:completely|fully|totally|entirely|stark|полностью|совсем|совершенно|абсолютно)\\s+)?(?:nude|naked|undressed|unclothed|no clothes|no clothing|без одежды|гол(?:ая|ый|ые)|обнаж[её]нн?(?:а|ая|ый|ые)?|раздет(?:а|ая|ый|ые)?)';
const bareRecord=new RegExp('^(?:'+BARE_HEAD+'(?:\\s+(?:except(?:\\s+for)?|but(?:\\s+for)?|apart\\s+from|save\\s+for|other\\s+than|кроме)\\s+(.+))?|(?:wearing\\s+only|only\\s+wearing|(?:wearing\\s+)?nothing\\s+(?:but|except(?:\\s+for)?))\\s+(.+))$','iu');
// The word alone is enough, wherever it stands: «nude under the sheets», «she is naked», «nude body» (Sasha's word, 02.01.2027).
// After «nude» only an end, a mark or such a word: any other word makes it a colour or a part of the body.
// «Nude cardigan», «nude lipstick», «nude-colored dress» are colours; «naked shoulders», «naked from the waist up», «голые ноги»,
// «голая по пояс», «раздета до белья» are not the whole body; «half-naked», «not nude» are not nudity at all.
const NUDE_AFTER='(?:except|but|apart|save|besides|other|under|underneath|beneath|in|on|at|by|with|without|and|or|while|as|body|figure|form|woman|girl|man|boy|state|pose|portrait|wrapped|covered|lying|sitting|standing|kneeling|posing|bathing|showering|swimming|sleeping|again|now|too)';
const NOT_WHOLE_RU='(?:по\\s+пояс|до(?!\\p{L})|спин|плеч|ног|рук|груд|живот|торс|бёдр|бедр|колен|ступн|пятк|ше[яиюе]|лопат|поясниц|локт)';
const anyNude=new RegExp('(?:^|[^\\p{L}-])(?:(?:nude|naked|nudity)(?![\\p{L}-])(?=\\s*(?:$|[^\\s\\p{L}\\d-]|'+NUDE_AFTER+'(?!\\p{L})))|(?:гол(?:ая|ый|ые|ой)|наг(?:ая|ой|ие)|обнаж[её]нн?(?:а|ая|ый|ые|ой)?|раздет(?:а|ая|ый|ые|ой)?)(?!\\p{L})(?!\\s+'+NOT_WHOLE_RU+'))','iu');
const NOT_NUDE=/(?:^|[^\p{L}])(?:not|never|no\s+longer|isn['’]?t|aren['’]?t|wasn['’]?t|не)\s+(?:(?:completely|fully|entirely|totally|quite|полностью|совсем)\s+)?(?:nude|naked|nudity|гол|наг|обнаж|раздет)/iu;
const BEDDING=/(?:^|[^\p{L}])(?:(?:bed\s*)?sheets?|blankets?|duvets?|quilts?|comforters?|bedding|bedclothes|bed\s*covers?|covers|простын\p{L}*|одеял\p{L}*|плед\p{L}*|покрывал\p{L}*)(?!\p{L})/iu;
/** The words say the whole person is bare: «nude» anywhere, as Sasha said. `_` of a tag is a space. */
const saysNude=text=>{const said=String(text||'').replace(/_/g,' ');return anyNude.test(said)&&!NOT_NUDE.test(said);};
/** The record says the person is bare: the words that stay on, or null when it does not say so. */
function bareRest(parts){
 let bare=false;const rest=[];
 for(const part of parts){
  const match=part.match(bareRecord);
  if(!match&&!emptyRecord.test(part)){if(saysNude(part))bare=true;else rest.push(part);continue;}
  bare=true;
  const after=match&&(match[1]||match[2]);
  if(after)rest.push(...after.split(/\s+(?:and|и)\s+/iu).map(x=>x.replace(/^(?:(?:an?|the|her|his|their)\s+)/iu,'').trim()).filter(Boolean));
 }
 return bare?rest:null;
}
export function wardrobeCoverage(value){
 const normalized=normalizeRecordedWardrobe(value);
 if(normalized===null)return {upper:'unknown',lower:'unknown'};
 if(normalized==='no clothing')return {upper:'uncovered',lower:'uncovered'};
 let u=false,l=false,uncertain=false;
 const all=pieces(normalized).filter((_,i)=>i%2===0).map(x=>x.trim()).filter(x=>x&&garmentPart(x)!=='paint');
 // "no clothing, red nails", "nude, rings, bracelets": the person is bare, the make-up and the jewellery stay on (Sasha's word, 02.01.2027).
 // Next to «nude» the bed is a place, not clothes: «lying under the sheets, nude» is a bare body (Sasha's word, 02.01.2027).
 // What is worn stays worn: «nude except for panties», «nude, towel around her hips», «nothing but a towel».
 const rest=bareRest(all),parts=rest?rest.filter(x=>!BEDDING.test(x)):all;
 if(rest&&!parts.length)return {upper:'uncovered',lower:'uncovered'};
 for(const part of parts){
  const k=garmentPart(part);
  u||=k==='upper'||k==='both';l||=k==='lower'||k==='both';
  // Next to «nude» a word that is no garment is a thing on the body, not a doubt: a choker, stockings.
  uncertain||=k==='unknown'&&!rest;
 }
 return {upper:u?'covered':uncertain||!parts.length?'unknown':'uncovered',lower:l?'covered':uncertain||!parts.length?'unknown':'uncovered'};
}
const TOPLESS=/^(?:(?:completely|fully)\s+)?(?:topless|shirtless|bare[- ]?chested|naked (?:from the waist up|to the waist)|гол(?:ая|ый)\s+по\s+пояс|топлесс?)$/iu,BOTTOMLESS=/^(?:bottomless|naked from the waist down)$/iu;
/**
 * The open halves of a person whose words say so themselves: «nude», «topless», «bottomless».
 * null when they do not: an empty field or a pair of jeans alone says nothing about the bare body.
 */
export function bareCoverage(value){
 const text=String(value??'').trim();
 if(!text)return null;
 const all=pieces(text).filter((_,i)=>i%2===0).map(x=>x.trim()).filter(Boolean);
 if(bareRest(all.filter(x=>garmentPart(x)!=='paint'))||emptyRecord.test(text))return wardrobeCoverage(text);
 const top=all.some(x=>TOPLESS.test(x)),bottom=all.some(x=>BOTTOMLESS.test(x));
 if(!top&&!bottom)return null;
 const worn=wardrobeCoverage(all.filter(x=>!TOPLESS.test(x)&&!BOTTOMLESS.test(x)).join(', ')||'unknown');
 return {upper:top?'uncovered':worn.upper==='covered'?'covered':'unknown',lower:bottom?'uncovered':worn.lower==='covered'?'covered':'unknown'};
}
export function normalizeCoverage(value={}){
 const allowed=new Set(['covered','uncovered','unknown']);
 return Object.fromEntries(['upper','lower'].map(part=>[part,allowed.has(value?.[part])?value[part]:'unknown']));
}
export function filterWardrobeForCoverage(value,coverage){
 const raw=String(value??'');
 if(!raw.trim())return raw;
 const c=normalizeCoverage(coverage);
 if(c.upper!=='uncovered'&&c.lower!=='uncovered')return raw;
 const tokens=pieces(raw);
 const removed=k=>k==='upper'&&c.upper==='uncovered'||k==='lower'&&c.lower==='uncovered'||k==='both'&&(c.upper==='uncovered'||c.lower==='uncovered');
 const kept=[];let changed=false,removedParent=false;
 // A recognised detail belonging to a removed garment should not recreate it.
 const detail=/^(?:ribbed cuffs?|crew neck|round neckline|v[- ]neck|button[- ]front|rolled[- ]up sleeves?|rolled sleeves?|long sleeves?|short sleeves?|sleeveless|pleated hem|cuffed hems?|расстегнутые пуговицы|закатанные рукава)$/iu;
 for(let i=0;i<tokens.length;i+=2){
  const part=tokens[i],trimmed=part.trim(),k=garmentPart(trimmed);
  if(!trimmed)continue;
  if(removed(k)){changed=true;removedParent=true;continue;}
  if(removedParent&&k==='unknown'&&detail.test(trimmed)){changed=true;continue;}
  if(k!=='unknown')removedParent=false;
  kept.push({part:trimmed,index:i});
 }
 if(!changed)return raw;
 return kept.map((item,j)=>j?(tokens[item.index-1]?.includes(';')?'; ':tokens[item.index-1]?.includes('\n')?'\n':', ')+item.part:item.part).join('');
}
export function deriveReviewMode(scene){
 // Local, conservative content label detection. Nudity or missing clothes
 // alone does not determine the rating. The user can correct the result.
 // Only a guess by the latest moment: a word in a much older post must not decide it. Nothing that is sent gets shorter.
 const recent=String(scene||'').slice(-16000);
 return /(?:^|[\s[\](])(?:NSFW|18\+|mature content|explicit content|adult content)(?=$|[\s:.,;\])])|(?:эротическ|интимн(?:ая|ой|ую)\s+сцен|sexual content|intimate scene)/iu.test(recent)?'nsfw':'sfw';
}
// The existing composition analysis may return a rating and explicitly observed
// coverage in the same response. Plain legacy category responses remain valid.
// A category written a little otherwise ("romance /  attraction") is still that category. A mood that is no category
// at all only loses the mood: the rating and the coverage of the same answer stay, the scene decides them, not the mood.
const moodKey=text=>String(text).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
function catalogMood(text,catalog){
 if(typeof text!=='string')return null;
 if(moodKey(text)==='none')return '';
 if(Object.hasOwn(catalog,text))return text;
 return Object.keys(catalog).find(name=>moodKey(name)===moodKey(text))??null;
}
export function parseReviewAssessment(raw,catalog={}){
 const answer=String(raw||'').trim();
 const plain=catalogMood(answer,catalog);
 if(plain!==null)return {mood:plain,rating:null,coverage:[]};
 const json=answer.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 let value;try{value=JSON.parse(json);}catch{
  // Some models say a word before the JSON or after it.
  const from=json.indexOf('{'),to=json.lastIndexOf('}');
  try{value=from>=0&&to>from?JSON.parse(json.slice(from,to+1)):null;}catch{return null;}
 }
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const mood=catalogMood(value.mood,catalog)??'';
 const said=typeof value.rating==='string'?value.rating.trim().toLowerCase():'';
 const rating=['sfw','nsfw'].includes(said)?said:null;
 const state=x=>typeof x==='string'?x.trim().toLowerCase():x;
 const coverage=(Array.isArray(value.coverage)?value.coverage:[]).filter(row=>typeof row?.name==='string'&&row.name.trim().length>0).map(row=>({name:row.name.trim(),...normalizeCoverage({upper:state(row.upper),lower:state(row.lower)})}));
 if(!mood&&rating===null&&!coverage.length&&value.mood===undefined)return null;
 return {mood,rating,coverage};
}
// Only explicit, named records are classified; no row is not a blank row.
export function readReviewedWardrobe(text){
 const result=new Map();
 let current=null;
 const flush=()=>{if(current){const value=normalizeRecordedWardrobe(current.parts.join('; ').trim());if(value!==null)result.set(current.name,value);current=null;}};
 for(const line of String(text||'').split(/\r?\n/)){
  // Most lines have no record; the search below is slow on a long one.
  const match=/outfit\s*[:：]/iu.test(line)&&line.trim().match(/^(.+?)[_\s-]+outfit\s*[:：]\s*(.*?)$/iu);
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
export function partitionRegionalAppearance(entry,coverage,mode='legacy'){
 const regions={},legacy={};
 if(mode==='sfw')return {regions,legacy};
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
