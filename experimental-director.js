import { dropNothing } from './nothing-on.js';
import { frameSlots } from './frame-clothing.js';
import { gatherLooseBubbles, isThought } from './loose-bubbles.js';
import { SP_IMAGEN_PROMPTS } from './official-prompts.js';
/** Built-in one-call JSON director. JS assembles all final NovelAI section separators. */
export const EXPERIMENTAL_DIRECTOR_IDS=Object.freeze({custom_test_snapshot:'snapshot',custom_test_comic:'comic',custom_test_story_page:'story_page'});
const TITLES={snapshot:'Snapshot',comic:'Comic',story_page:'Story Page'};
const SUBJECTS=['boy','girl','cat','dog','other'];
const RATIOS=new Set(['1:1','2:3','3:2','9:16','16:9']);
const fail=reason=>{throw new Error('Режиссёр: '+reason+'.');};
const check=(valid,reason)=>{if(!valid)fail(reason);};
export const isExperimentalDirectorId=id=>Object.hasOwn(EXPERIMENTAL_DIRECTOR_IDS,String(id||''));
export function experimentalProfileFor(id){
 if(!isExperimentalDirectorId(id)&&!Object.hasOwn(TITLES,id))return null;
 const kind=EXPERIMENTAL_DIRECTOR_IDS[id]||id;
 return {id,name:TITLES[kind],kind,structured:true,visible:true,parser:{posts:null,instructions:'',options:{
  includeScene:true,includeCharacters:true,includeWardrobe:true,includeComposition:true,useDialogueSettings:true,useArtStyle:true,useNegativePrompt:true
 }}};
}
const VISUAL_DENSITY="Use compact, precise tags and short natural-language phrases. Preserve all relevant visual specifics, supplied library markers and exact printed words.";
const ACTION_TAGS="ACTION TAGS\nEnd each interacting character's action field with applicable NovelAI Action Tags, separated by commas. Use Action Tags exclusively for interactions between living characters. Describe interactions with objects, props and surroundings using regular visual tags or short phrases.\nUse paired source#action and target#action for directional interactions, or mutual#action in both participants' entries for reciprocal interactions.\nExamples: source#hug / target#hug; mutual#hug / mutual#hug.\nMatch tags to established visible interactions, participant roles and physical contact. Specify interaction partners and relevant panels through concise natural-language descriptions. Use each applicable Action Tag once per character. Reserve # exclusively for Action Tag syntax.";
const WARDROBE_FIDELITY="CURRENT WARDROBE contains authoritative, ready-to-use garment descriptions. Copy every visible English clothing fragment verbatim, preserving wording, order, punctuation, weights and emphasis syntax. Translate Russian or other non-English clothing fragments faithfully into English, preserving every visible detail, order and emphasis syntax. Omit only complete fragments outside the visible crop, concealed by other garments or taken off in the RP posts. Describe established changes in garment state and movement in action. CURRENT WARDROBE is what each character wore before this moment: when the RP posts of this moment clearly show a character taking garments off or already undressed, follow the posts, omit those garments and write nude when no clothing is left; keep the make-up, nails, hairstyle and accessories that stay on. Never undress a minor: dress them in plain clothes instead. Source fidelity takes priority over conciseness.";
const JSON_SYNTAX='JSON SYNTAX\nReturn one complete valid JSON object. Use double quotes for keys and string delimiters. Escape internal double quotes, backslashes and control characters according to JSON syntax. Keep printed words on one line and preserve their punctuation after decoding. Use standard arrays, objects and numbers. Verify syntax and completeness before returning.';
const CORE=[
 'Direct one expressive illustration from the supplied roleplay. Plan the entire image coherently and return one JSON object matching the structure and descriptive approach of the SAMPLE. Maximize distinct visual information per token in all descriptive fields. '+VISUAL_DENSITY,
 'JSON schema:',
 '{"schema":"sp-imagen-slots-v1","aspect_ratio":"2:3","opening":"single illustration, overall medium","scene":"continuous scene, camera, visible setting, participants’ relative positions and central shared interaction","borders":"empty unless a frame is explicitly requested","bubbles":{{BUBBLES_EXAMPLE}},"characters":[{"subject":"boy","name":"character or library Prompt name","appearance":"[[NESS_VIS:actual_id:upper_front]] or exact established visible traits","wardrobe":"current clothes","action":"body poses, expressions, gestures, gaze, hand and prop details, clothing/hair movement and individual action"}],"lettering":{{LETTERING_EXAMPLE}}}',
 'Use the supplied schema and standard JSON strings. Include every field and use empty arrays where appropriate.',
 'opening: single illustration and relevant visual tags. The extension calculates subject counts.{{OPENING_RULE}}',
 'scene: stage the complete visual composition. Establish one camera view, visible setting, participants’ relative positions, and the central action or interaction connecting them in the same physical space. Keep clear spatial anchors for the characters and their shared interaction.{{PANEL_RULE}}',
 'borders: empty for an ordinary Snapshot.',
 'characters: one entry per physically present participant. subject is boy, girl, cat, dog or other. appearance uses the authoritative library NESS_VIS marker and NESS_SKIN marker when supplied. wardrobe: '+WARDROBE_FIDELITY+' action contains each character’s detailed body pose, facial expression, hand gesture, eye-line, clothing and hair movement, and handling of props. Reference the position established in scene to anchor the individual action. In every character entry, explicitly specify a gaze target within the scene: another participant, an object, an event, or a visible direction of attention. Describe established closed eyes where appropriate. Describe visible details rather than poetic surplus.{{CHARACTER_RULE}}',
 ACTION_TAGS,
 '{{BUBBLE_RULE}}',
 '{{LETTERING_RULE}}',
 'Follow the RP chronology, current scene and composition wishes. Keep all visual descriptions in English. {{PRINTED_WORD_RULE}}',
 'Output only the filled out JSON object.{{ASSEMBLY_RULE}}'
].join('\n\n');
const PAGE=[
 'Create one {{PAGE_KIND}} from the last {{POST_COUNT}} RP posts. Return one JSON object matching the SAMPLE. Maximize visual information per token, retaining essential panel and speaker anchors. Use precise tags and minimal phrases. State each visual fact once, except required panel and character anchors. Preserve appearance, wardrobe, weights, library markers, Action Tags and exact printed text.',
 'SOURCE AND CONTINUITY\nUse established RP events, current clothing and its visible state, character identities, and composition requests. Preserve continuity of anatomy, contact, props, and relative positions. Write visual descriptions in English and reproduce selected visible text verbatim in its original language.',
 'PAGE AND PANELS\n{{PAGE_RULE}} Use varied framing, purposeful crops and clear reading order.\nopening: page type, panel count and relevant scene tags. Format opening as: {{PAGE_LABEL}}; 3 panels: splash panel, 2 inset panels. Use established Danbooru tags or professional comic panel types, distinct from camera framing. In scene, write Panel N: panel type, framing, description; in character actions, repeat Panel N: panel type.\nscene: one string. Describe shared setting and lighting once; then consecutive Panel N: entries separated by semicolons. Per panel: type, placement, camera framing, named participant positions and key visual beat. Keep staging spatially coherent across panels. Mention background changes only when visible.{{BEAT_RULE}} Give each panel a distinct action, reaction or detail.',
 'PAGE DESIGN\nborders: mandatory non-empty compact tag sequence for borders, gutters, page surface and relevant ornaments. Keep page graphics separate from scenery, clear of faces, hands and balloons.',
 'CHARACTERS\ncharacters: one entry per distinct visible participant, in order of first appearance. subject: boy, girl, cat, dog or other. name: exact character or library Prompt name. appearance: use the supplied NESS_VIS and NESS_SKIN markers where applicable; otherwise give established visible identifying traits. wardrobe: '+WARDROBE_FIDELITY+' action: Per visible panel: panel number and type, relative position, one action (maximum two compatible simultaneous actions), facial expression and gaze target. Include only visible details; closed eyes where appropriate. Retain applicable Action Tags.',
 ACTION_TAGS,
 '{{TEXT_POLICY}}',
 'OUTPUT\nUse all SAMPLE fields with their shown JSON types; use empty arrays for absent entries. Keep text and speech bubble tags, cast counts, Text: and pipe separators out of descriptive fields. Return valid JSON only.'
].join('\n\n');
const SNAPSHOT=[
 'Create one cinematic still near the latest established state from the last {{POST_COUNT}} RP posts. Keep the visible setting, camera, lighting and participants’ relative positions clear in scene, with a central shared interaction. Use the character actions for precise poses, expressions, gaze and gestures within that single instant. For ordinary scenes, compose one continuous illustration with a unified camera perspective and all visible participants sharing the same physical space; avoid split-screen, diptychs or separate character views. Preserve the existing intimacy exceptions.',
 'Set borders to an empty string unless the scene explicitly requests an illustrated frame. If an actual note/sign/screen is visually important, put its exact words in lettering.'
].join('\n\n');
/**
 * Preserve the shipped NSFW/INTIMACY paragraphs verbatim for experimental
 * profiles. They are extracted from the original official prompts, not copied
 * into a new editable duplicate or rewritten by the experimental director.
 */
export function experimentalLegacyIntimacy(kind){
 const source=SP_IMAGEN_PROMPTS['sp_ness_'+kind+'_director'];
 if(typeof source!=='string')return '';
 const begin=source.indexOf('NSFW / INTIMACY CONTINUITY:');
 if(begin<0)return '';
 const end=kind==='snapshot'
  ?source.indexOf('\nAPPEARANCE AND WARDROBE — SOURCE FIDELITY',begin)
  :source.indexOf('\nOUTPUT CONTRACT',begin);
 if(end<=begin)return '';
 return source.slice(begin,end).trimEnd().replace("\nUse concise, affirmative visual descriptions and applicable NovelAI Action Tags to communicate each character's role.",'');
}
const ORDINALS=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'];
/** Remove only technical numbered-list prefixes, never artistic scene content. */
export function normalizeExperimentalSceneLabels(text){
 return String(text).replace(/(^|;\s*|\n+)(\d{1,2})[.)]\s+(?=\S)/gu,
  (full,prefix,index)=>prefix+(ORDINALS[Number(index)-1]||'another')+' panel: ');
}
// A complete page example uses the same schema and active text policy as the director.
function snapshotSample(includeText,ratio='2:3'){
 return JSON.stringify({
  schema:'sp-imagen-slots-v1',aspect_ratio:ratio,
  opening:'single cinematic illustration, slice of life, romantic atmosphere',
  scene:'Cozy cafe interior, sunny afternoon, warm natural window light; eye-level medium two-shot, Alex seated on the left facing Rita on the right, small wooden table between them, holding hands beside two ceramic mugs, handwritten chalkboard menu in the background, soft window reflections',
  borders:'',bubbles:[],
  characters:[
   {subject:'boy',name:'Alex',appearance:'adult man, dark hair, brown eyes',wardrobe:'blue cable-knit wool sweater, ribbed cuffs, crew neck',action:'eyes on Rita, leaning forward, relaxed shoulders, gentle smile, right hand clasping her left hand on the table, mutual#holding hands'},
   {subject:'girl',name:'Rita',appearance:'adult woman, short brown hair, round glasses',wardrobe:'cream button-front cardigan, scalloped collar, pearl buttons',action:"looking into Alex's eyes, slightly tilted head, warm smile, rosy cheeks, left hand clasping his right hand, right hand holding a ceramic mug, mutual#holding hands"}
  ],
  lettering:includeText?[{panel:1,design:'small handwritten inscription on the background chalkboard, white chalk lettering',words:'Coffee'}]:[]
 },null,2);
}
function pageSample(kind,includeText,maxLines,maxWords,ratio='2:3') {
 const first=includeText&&maxLines>0, second=first&&kind==='story_page'&&maxLines>1;
 const story=kind==='story_page';
 return JSON.stringify({
  schema:'sp-imagen-slots-v1',aspect_ratio:ratio,
  opening:story?'story page; 2 panels: splash panel, inset panel':'comic page; 2 panels: splash panel, inset panel',
  scene:story?'Sunny cafe, warm window light; Panel 1: splash panel, upper 3/4, three-quarter two-shot, Alex left offering daisies to Rita right; Panel 2: inset panel, overlapping lower right, over-the-shoulder close-up, Rita embracing Alex with bouquet':'Sunny day, sunlit window; Panel 1: splash panel, upper 3/4, chest-up two-shot, Alex left, Rita right, embrace; Panel 2: inset panel, overlapping lower corner, over-the-shoulder close-up of Rita',
  borders:story?'Irregular sepia ink borders, torn-paper inset, ivory gutters, textured cream margins, daisy ornaments':'Irregular sepia ink borders, rounded splash corners, torn-paper inset, textured ivory gutters and margins, corner flourishes',
  bubbles:first?[
   {panel:1,speaker:'Alex',design:'white balloon above Alex, charcoal outline',words:story&&maxWords>=2?'Это тебе.':'Привет!'},
   ...(second?[{panel:2,speaker:'Rita',design:'cream balloon beside Rita, sepia outline',words:maxWords>=2?'Какая прелесть!':'Спасибо!'}]:[])
  ]:[],
  characters:[
   {subject:'boy',name:'Alex',appearance:'adult man, dark hair, brown eyes',wardrobe:'blue cable-knit wool sweater, ribbed cuffs, crew neck',action:story?'Panel 1: splash panel, left of Rita, offering daisies, nervous smile, eyes on Rita; Panel 2: inset panel, facing Rita, receiving embrace, target#hug':'Panel 1: splash panel, left of Rita, embracing her waist, '+(first?'speaking to Rita, ':'')+'gentle smile, looking at her, mutual#hug'},
   {subject:'girl',name:'Rita',appearance:'adult woman, short brown hair, round glasses',wardrobe:'cream button-front cardigan, scalloped collar, pearl buttons',action:story?'Panel 1: splash panel, right of Alex, reaching for bouquet, surprised smile, eyes on bouquet; Panel 2: inset panel, hugging Alex, holding daisies, delighted smile, eyes on Alex, source#hug':'Panel 1: splash panel, right of Alex, hugging him, attentive expression, looking at him; Panel 2: inset panel, facing Alex, warm smile, looking into his eyes, mutual#hug'}
  ],
  lettering:[]
 },null,2);
}
export function directorRatioInstruction(kind,ratio){
 if(!RATIOS.has(ratio))return '';
 const shape=ratio==='1:1'?'square':['3:2','16:9'].includes(ratio)?'horizontal':'vertical';
 return '\n\nCURRENT IMAGE FORMAT: Set aspect_ratio to '+ratio+' and compose for a '+shape+' canvas. '+(kind==='scrapbook'?'Adapt face-focused close crops to this canvas. Use one shared illustration if together, two distinct close-up panels if apart; use only small graphic overlays.':kind==='snapshot'?'Keep all participants in one continuous scene, adapting camera distance, crop and spatial staging to fit the canvas; ordinary scenes must not split into separate views. Preserve existing intimacy exceptions.':'Adapt the page layout and panel framing to fit the canvas.');
}
function legacyExperimentalDirectorPrompt(kind,{includeText=true,postCount=2,maxLines=2,maxWords=10,aspectRatio='auto'}={}){
 check(Object.values(EXPERIMENTAL_DIRECTOR_IDS).includes(kind),'Неизвестный формат');
 const page=kind!=='snapshot', allowBubbles=page&&includeText&&maxLines>0;
 const ratio=RATIOS.has(aspectRatio)?aspectRatio:'2:3';
 if(page){
  const textRules=includeText?[
   'DIALOGUE AND LETTERING',
   allowBubbles
    ?'bubbles: select up to '+maxLines+' complete, relevant spoken lines of up to '+maxWords+' words each. Both limits apply to the entire page, across all panels combined. Select only complete lines fitting both limits; fewer lines or an empty array are valid. Preserve exact words and punctuation. Use one entry per line in reading order; panel: corresponding integer panel number; speaker: exact name from characters; design: enclosed speech balloon near the speaker, with clear comic-appropriate shape, outline, position and readable lettering, clear of faces and actions; words: verbatim line without added quotes or speaker labels. Use [] when no suitable speech exists. Describe speaking actions in the relevant character entries.'
    :'bubbles: [].',
   'lettering: visible writing on actual objects; panel: corresponding integer panel number; design: object and placement; words: exact inscription. Use [] when absent. Keep all printed words in bubbles or lettering.'
  ].join('\n'):'TEXT DISABLED\nbubbles and lettering MUST both be empty arrays. Use visual acting and composition instead of readable text, captions or speech balloons.';
  const pageRules=PAGE
   .replace('{{PAGE_KIND}}',kind==='comic'?'comic page':'sequential story page')
   .replace('{{PAGE_LABEL}}',kind==='comic'?'comic page':'story page')
   .replace('{{POST_COUNT}}',String(postCount))
   .replace('{{PAGE_RULE}}',kind==='comic'?'Show 2–5 complementary views of one established instant.':'Show 2–5 panels covering 2–4 established beats in chronological reading order.')
   .replace('{{BEAT_RULE}}',kind==='story_page'?' Reflect established changes in actions, expressions, positions and surroundings as events progress.':'')
   .replace('{{TEXT_POLICY}}',textRules);
  const legacy=experimentalLegacyIntimacy(kind);
  return pageRules+(legacy?'\n\n'+legacy:'')+'\n\n'+JSON_SYNTAX+'\n\nSAMPLE:\n'+pageSample(kind,includeText,maxLines,maxWords,ratio)+'\n\nReturn one valid JSON object.';
 }
 const choice=SNAPSHOT.replaceAll('{{POST_COUNT}}',String(postCount));
 const core=CORE.replace('"aspect_ratio":"2:3"','"aspect_ratio":"'+ratio+'"')
  .replace('{{OPENING_RULE}}','')
  .replace('{{PANEL_RULE}}','')
  .replace('{{CHARACTER_RULE}}','')
  .replace('{{ASSEMBLY_RULE}}','')
  .replace('{{BUBBLES_EXAMPLE}}','[]')
  .replace('{{LETTERING_EXAMPLE}}',includeText
   ?'[{"panel":1,"design":"visible note, sign or screen location","words":"exact visible inscription"}]':'[]')
  .replace('{{BUBBLE_RULE}}','')
  .replace('{{LETTERING_RULE}}',includeText
   ?'lettering: exact visible words on a physical object. Preserve original wording and punctuation.':'')
  .replace('{{PRINTED_WORD_RULE}}',includeText?'Keep visible written words in their original language.':'')
  .replace(/\n{3,}/gu,'\n\n');
 const legacy=experimentalLegacyIntimacy(kind);
 const intimacy=legacy?'\n\nFor established adult intimacy, use these original scene and character guidelines:\n'+legacy:'';
 return core+'\n\n'+choice+intimacy+'\n\n'+JSON_SYNTAX+'\n\nSAMPLE:\n'+snapshotSample(includeText,ratio)+'\n\nFINAL: output only one valid JSON object matching the SAMPLE structure. Silently verify artistic consistency, chronology, identities and syntax.';
}
/** Editable factory directors. TXT files are loaded once per extension startup.
 * Keep the original generator as a fallback and for legacy Scrapbook migration.
 * The TXT files are the authoritative editable factory content. */
const DIRECTOR_TEXT_FILES=Object.freeze({
 snapshot:'snapshot.txt',
 comic:'comic.txt',
 comic_no_text:'comic-no-text.txt',
 story_page:'story-page.txt',
 story_page_no_text:'story-page-no-text.txt'
});
async function loadDirectorTextFiles(){
 const pairs=await Promise.all(Object.entries(DIRECTOR_TEXT_FILES).map(async ([key,file])=>{
  try{
   const url=new URL('./directors/'+file,import.meta.url);
   let text;
   if(url.protocol==='file:'&&typeof process!=='undefined'&&process.versions?.node){
    const {readFile}=await import('node:fs/promises');
    text=await readFile(url,'utf8');
   }else{
    const response=await fetch(url,{cache:'no-cache'});
    if(!response.ok)throw Error('HTTP '+response.status);
    text=await response.text();
   }
   text=text.trim();
   if(!text.includes('sp-imagen-slots-v1')||/^\s*<!doctype html|^\s*<html\b/i.test(text))throw Error('Invalid director template');
   return [key,text];
  }catch(error){
   console.warn('[SP Imagen] Could not load director '+file+'; using bundled fallback.',error);
   return [key,null];
  }
 }));
 return Object.fromEntries(pairs);
}
const EDITABLE_DIRECTOR_TEXTS=await loadDirectorTextFiles();
export const hasLoadedDirectorText=(kind,includeText=true)=>Boolean(EDITABLE_DIRECTOR_TEXTS[kind==='snapshot'?'snapshot':kind+(includeText?'':'_no_text')]);

export function experimentalDirectorPrompt(kind,{includeText=true,postCount=2,maxLines=2,maxWords=10,aspectRatio='auto'}={}){
 const options={includeText,postCount,maxLines,maxWords,aspectRatio};
 const key=kind==='snapshot'?'snapshot':kind+(includeText?'':'_no_text');
 const template=EDITABLE_DIRECTOR_TEXTS[key];
 if(!template||(kind==='snapshot'&&!includeText))return legacyExperimentalDirectorPrompt(kind,options);
 const baseline=legacyExperimentalDirectorPrompt(kind,{includeText});
 const configured=legacyExperimentalDirectorPrompt(kind,options);
 // Unmodified templates retain exactly the previous dynamic factory behaviour.
 if(template===baseline)return configured;
 // Preserve custom prose and samples. Update only the selected ratio and,
 // when the original sample was retained, its original dynamic example.
 const oldSample=baseline.match(/\n\nSAMPLE:\n([\s\S]*?)\n\n(?:FINAL:|Return one valid JSON object\.)/u)?.[1];
 const newSample=configured.match(/\n\nSAMPLE:\n([\s\S]*?)\n\n(?:FINAL:|Return one valid JSON object\.)/u)?.[1];
 let result=template;
 if(oldSample&&newSample&&result.includes(oldSample))result=result.replace(oldSample,()=>newSample);
 if(RATIOS.has(aspectRatio))result=result.replace(/("aspect_ratio"\s*:\s*")[^"]+(")/gu,(_,before,after)=>before+aspectRatio+after);
 result+='\n\nCURRENT GENERATION SETTINGS (override any example/default limits): Use the last '+postCount+' RP posts. '
  +(includeText?'Maximum '+maxLines+' speech lines, '+maxWords+' words per line.':'bubbles and lettering must both be empty arrays.');
 if(kind==='snapshot')result+=' Snapshot bubbles must be an empty array.';
 return result;
}

function stringField(obj,key,{empty=false}={}){
 const v=obj?.[key];check(typeof v==='string'&&(empty||v.trim()),'Поле '+key+' пусто');
 return v.trim();
}
function noSyntax(value,field){
 check(!/(\|\s*(?:boy|girl|cat|dog|other)\s*,|\bSpeech bubble\s+\d+\s*:|\bText\s*:)/iu.test(value),'В поле '+field+' попали служебные маркеры промпта');
 check(!value.includes('|'),'В поле '+field+' недопустим разделитель |');
}
export {parseJSON as parseDirectorJson};
function parseJSON(raw){
 let s=String(raw??'').trim();
 if(s.startsWith(String.fromCharCode(96,96,96))){
  s=s.replace(new RegExp('^'+String.fromCharCode(96,96,96)+'(?:json)?\\s*\\r?\\n','iu'),'');
  s=s.replace(new RegExp('\\r?\\n'+String.fromCharCode(96,96,96)+'\\s*$','u'),'').trim();
 }
 try{return {data:JSON.parse(s),repaired:false};}catch(cause){
  // Repair only trailing commas and literal control characters inside strings.
  let out='',quoted=false,escaped=false;
  for(let j=0;j<s.length;j++){
   const ch=s[j];
   if(quoted){
    if(escaped){out+=ch;escaped=false;continue;}
    if(ch==='\\'){out+=ch;escaped=true;continue;}
    if(ch==='"'){out+=ch;quoted=false;continue;}
    out+=ch.charCodeAt(0)<32?JSON.stringify(ch).slice(1,-1):ch;
   }else{
    if(ch==='"'){quoted=true;out+=ch;continue;}
    if(ch===','&&/^\s*[}\]]/u.test(s.slice(j+1))&&/[^\s,\[{:]$/u.test(out.trimEnd()))continue;
    out+=ch;
   }
  }
  if(!quoted&&out!==s)try{return {data:JSON.parse(out),repaired:true};}catch{}
  throw new Error('В ответе повреждённый JSON.',{cause});
 }
}
const boundary=s=>String(s).trim().replace(/[;\s]+$/u,'');
// Only explicitly numbered panels have a safe insertion boundary. Keep older
// free-form scenes intact rather than guessing where a panel begins or ends.
function numberedPanels(scene) {
 const marks=[...scene.matchAll(/(?:^|;\s*|\n+)Panel\s+(\d{1,2}):\s*/giu)];
 if(!marks.length||marks.some((m,i)=>Number(m[1])!==i+1))return null;
 const intro=boundary(scene.slice(0,marks[0].index));
 const panels=marks.map((m,i)=>({
  panel:i+1,
  description:boundary(scene.slice(m.index+m[0].length,marks[i+1]?.index??scene.length))
 }));
 return panels.every(p=>p.description)?{intro,panels}:null;
}
function pagePrintedItems(bubbles,lettering) {
 let bubbleNumber=0,letterNumber=0;
 return [
  ...lettering.map(x=>({...x,type:'lettering'})),
  ...bubbles.map(x=>({...x,type:'bubble'}))
 ].sort((a,b)=>a.panel-b.panel||Number(a.type==='bubble')-Number(b.type==='bubble'))
  .map(x=>({...x,number:x.type==='bubble'?++bubbleNumber:++letterNumber}));
}

/**
 * Deterministic recovery for unambiguous slot-schema mistakes.
 * Never invent dialogue, border artwork, appearance or model text.
 */
export function normalizeExperimentalDirectorSlots(source){
 check(source&&typeof source==='object'&&!Array.isArray(source),'Ожидается объект JSON');
 const data={...source};
 let repaired=false;
 const note=()=>{repaired=true;};
 const bubbleShape=item=>item&&typeof item==='object'&&!Array.isArray(item)
  &&typeof item.words==='string'&&typeof item.speaker==='string'&&typeof item.design==='string'
  &&item.panel!==undefined;
 const frameShape=item=>typeof item==='string'||item&&typeof item==='object'
  &&!Array.isArray(item)&&typeof item.design==='string'
  &&item.words===undefined&&item.speaker===undefined;
 const frameText=items=>items.map(item=>typeof item==='string'?item.trim():
  (item.panel!==undefined?'panel '+item.panel+': ':'')+item.design.trim()).filter(Boolean).join('; ');
 if(Array.isArray(data.borders)){
  if(data.borders.length===0){data.borders='';note();}
  else if(data.borders.every(bubbleShape)){
   check(data.bubbles===undefined||Array.isArray(data.bubbles),'В поле bubbles некорректный тип');
   const existing=data.bubbles||[];
   const keys=new Set(existing.map(item=>JSON.stringify([item?.panel,item?.speaker,item?.design,item?.words])));
   data.bubbles=[...existing];
   for(const item of data.borders){
    const key=JSON.stringify([item.panel,item.speaker,item.design,item.words]);
    if(!keys.has(key)){data.bubbles.push(item);keys.add(key);}
   }
   data.borders=typeof data.panel_borders==='string'?data.panel_borders:
    typeof data.border_design==='string'?data.border_design:'';
   note();
  }else if(data.borders.every(frameShape)){data.borders=frameText(data.borders);note();}
  else fail('Массив borders смешивает рамки и реплики. Укажи однозначные поля');
 }
 if(data.borders===undefined){
  data.borders=typeof data.panel_borders==='string'?data.panel_borders:
   typeof data.border_design==='string'?data.border_design:'';
  note();
 }
 if(data.bubbles===undefined){
  data.bubbles=Array.isArray(data.speech_bubbles)?data.speech_bubbles:[];
  note();
 }
 if(data.lettering===undefined){
  data.lettering=Array.isArray(data.signs)?data.signs:[];
  note();
 }
 // A page number written as a string, and a sign written as bare words: ["14"]. Neither is worth a paid answer.
 const panelOf=item=>{
  const number=typeof item.panel==='string'&&item.panel.match(/^\s*(?:panel\s*)?(\d+)\s*$/iu)?.[1];
  return number?{...item,panel:Number(number)}:item;
 };
 const plainObject=item=>item&&typeof item==='object'&&!Array.isArray(item);
 const tidy=items=>items.map(item=>{
  if(!plainObject(item))return item;
  const next=panelOf(item);if(next!==item)note();return next;
 });
 if(Array.isArray(data.bubbles))data.bubbles=tidy(data.bubbles);
 for(const field of ['bubbles','lettering'])if(data[field]===null){data[field]=[];note();}
 if(['string','number'].includes(typeof data.lettering)||plainObject(data.lettering)&&(data.lettering.words||data.lettering.text)){data.lettering=[data.lettering];note();}
 else if(plainObject(data.lettering)&&!Object.keys(data.lettering).length){data.lettering=[];note();}
 if(Array.isArray(data.lettering)){
  const scene=String(data.scene||''),marks=numberedPanels(scene)?.panels||[];
  // The panel whose description names the sign: «the door of room 14». Without panels there is one picture.
  const holds=(text,words)=>new RegExp('(?<![\\p{L}\\p{N}])'+words.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','iu').test(text);
  const signs=[],bareSeen=new Set();
  for(const item of tidy(data.lettering)){
   const bare=!plainObject(item),source=bare?{words:item}:item;
   const raw=[source.words,source.text].find(value=>['string','number'].includes(typeof value)&&String(value).trim());
   // A sign in two lines is still one sign.
   const words=raw===undefined?'':String(raw).trim().replace(/\s*[\r\n]+\s*/gu,' ');
   // Something else in place of the words is still reported by the check of the answer.
   if(!words&&!bare){signs.push(item);continue;}
   const design=[source.design,source.object,source.placement,source.location].find(value=>typeof value==='string'&&value.trim())||'';
   const panel=source.panel??(marks.length?marks.find(mark=>holds(mark.description,words))?.panel:1);
   if(!bare&&words===String(source.words??'').trim()&&design===source.design&&panel===source.panel){signs.push(item);continue;}
   note();
   if(bare&&bareSeen.has(words))continue;
   if(bare)bareSeen.add(words);
   // Nobody knows where it belongs: the picture is drawn without this sign.
   if(!words||panel===undefined){console.warn('[SP Imagen] a sign without a place is left out:',words);continue;}
   signs.push({...(bare?{}:source),panel,design:design||'as described in this panel',words});
  }
  data.lettering=signs;
 }
 return {data,repaired};
}

export function parseExperimentalDirector(raw,{kind='comic',includeText=true,maxLines=null,maxWords=null,resolveAppearance=null,transformWardrobe=null,resolveSubject=null,fitClothes=false,chosenFrame='',framing=true,paintWords=null,ownWords=''}={}){
 const base=EXPERIMENTAL_DIRECTOR_IDS[kind]||kind;
 check(['snapshot','comic','story_page'].includes(base),'Неизвестный профиль');
 const parsed=parseJSON(raw);
 const normalized=normalizeExperimentalDirectorSlots(parsed.data);
 normalized.repaired ||= parsed.repaired;
 // Lines written into the descriptions would be drawn as letters without a sense.
 const loose=base==='snapshot'?{data:normalized.data,moved:0}:gatherLooseBubbles(normalized.data,{print:includeText});
 normalized.repaired ||= loose.moved>0;
 const {data}=loose;
 check(data&&typeof data==='object'&&!Array.isArray(data)&&data.schema==='sp-imagen-slots-v1','Требуется JSON со schema sp-imagen-slots-v1');
 check(RATIOS.has(data.aspect_ratio),'Неверный aspect_ratio');
 const rawOpening=dropNothing(stringField(data,'opening'),{own:ownWords,tails:true})||stringField(data,'opening');
 // Subject counts come only from the actual character entries.
 const directorOpening=rawOpening.split(/([,;])/u).filter((part,i,all)=>!/^\s*\d+\s*(?:boys?|girls?|cats?|dogs?|others?)\s*$/iu.test(part)&&!(i>0&&i%2===1&&/^\s*\d+\s*(?:boys?|girls?|cats?|dogs?|others?)\s*$/iu.test(all[i-1]))).join('').replace(/^[\s,;]+|[\s,;]+$/gu,'').trim()||'illustration',directorScene=normalizeExperimentalSceneLabels(dropNothing(stringField(data,'scene'),{own:ownWords,tails:true})||stringField(data,'scene')),borders=stringField(data,'borders',{empty:true});
 // Page framing is part of the director contract, not an optional decoration.
 // Never silently compile a frameless Comic or Story Page, or invent missing artwork.
 check(base==='snapshot'||Boolean(boundary(borders)),'В поле borders отсутствует описание рамок и фона страницы');
 for(const [field,value] of [['opening',directorOpening],['scene',directorScene],['borders',borders]])noSyntax(value,field);
 if(resolveAppearance){
  const tooWide=/\b(?:full[- ]body|full[- ]length|long shot|wide (?:shot|establishing shot)|establishing shot|(?:knee|thigh|hip)[- ]up|head[- ]to[- ]toe)\b/i;
  const close=/\b(?:close[- ]?up|head[- ]and[- ]shoulders|bust(?:[- ]shot)?|chest[- ]up|waist[- ]up|head[- ]to[- ]waist|half[- ]body)\b/i;
  check(!tooWide.test(directorOpening+' '+directorScene),'Scrapbook: режиссёр выбрал слишком широкий ракурс');
  const panelScenes=directorScene.match(/Panel\s+\d+:[\s\S]*?(?=;\s*Panel\s+\d+:|$)/gi);
  check(panelScenes?.length?panelScenes.every(p=>close.test(p)):close.test(directorScene),'Scrapbook: в каждой сцене должен быть указан крупный план, бюст или кадр по пояс');
 }
 check(!/\b\d+\s*(?:boys?|girls?|cats?|dogs?|others?)\b/iu.test(directorOpening),'Количество участников должно быть отдельным тегом');
 check(Array.isArray(data.characters)&&data.characters.length<=16,'characters должен быть массивом до 16 участников');
 const allowBubbles=base!=='snapshot'&&includeText;
 if(allowBubbles)check(Array.isArray(data.bubbles),'bubbles должен быть массивом');
 if(includeText)check(Array.isArray(data.lettering)&&data.lettering.length<=16,'lettering должен быть массивом до 16 записей');
 const directed=data.characters.map((actor,i)=>{
  check(actor&&typeof actor==='object'&&!Array.isArray(actor),'Некорректный персонаж #'+(i+1));
  const subject=resolveSubject?resolveSubject(actor,i):actor.subject;
  check(SUBJECTS.includes(subject),'Неизвестный subject у персонажа #'+(i+1));
  if(subject!==actor.subject)normalized.repaired=true;
  const name=stringField(actor,'name'),appearance=dropNothing(stringField(actor,'appearance',{empty:true}),{own:ownWords,tails:true});
  const originalWardrobe=stringField(actor,'wardrobe',{empty:true}),action=dropNothing(stringField(actor,'action',{empty:true}),{own:ownWords,tails:true});
  // "No clothing" of the wardrobe record tells the director a fact, the artist would read it as clothing.
  const wardrobe=dropNothing(transformWardrobe?String(transformWardrobe(name,originalWardrobe)??''):originalWardrobe,{own:ownWords,none:true});
  for(const [field,value] of [['name',name],['appearance',appearance],['wardrobe',originalWardrobe],['wardrobe',wardrobe],['action',action]])noSyntax(value,field);
  check(!/[,;]/u.test(name),'Имя персонажа содержит разделитель');
  return {subject,name,frame:framing?actor.frame:'',appearance:resolveAppearance?resolveAppearance(name,appearance):appearance,wardrobe,action};
 });
 // The director is asked to leave out what the framing hides, but nothing guarantees it.
 const {opening,scene,characters}=!fitClothes&&!chosenFrame?{opening:directorOpening,scene:directorScene,characters:directed}
  :frameSlots({opening:directorOpening,scene:directorScene,characters:directed,single:base==='snapshot',strict:Boolean(resolveAppearance),frame:framing?data.frame:'',chosen:chosenFrame,fit:fitClothes,words:paintWords});
 check(new Set(characters.map(x=>x.subject+':'+x.name.toLocaleLowerCase())).size===characters.length,'Один персонаж продублирован');
 const readPrinted=(item,i,field)=>{
  check(item&&typeof item==='object'&&!Array.isArray(item),'Некорректный '+field+' #'+(i+1));
  check(Number.isInteger(item.panel)&&item.panel>=1&&item.panel<=10,'Некорректный номер панели '+field+' #'+(i+1));
  const words=stringField(item,'words');
  check(!/[\r\n|]/u.test(words),'words должен содержать одну строку без структурных символов');
  return words;
 };
 const limit=Number.isInteger(maxLines)?Math.max(0,Math.min(8,maxLines)):8;
 const candidates=(allowBubbles?data.bubbles:[]);
 const eligible=candidates.filter(item=>!Number.isInteger(maxWords)||typeof item?.words!=='string'||(item.words.match(/\S+/gu)||[]).length<=maxWords);
 const selected=eligible.slice(0,limit);
 if(selected.length!==candidates.length)normalized.repaired=true;
 // The limits are a setting of the player: what they have left out is told, not swallowed.
 const unprinted=candidates.filter(item=>!selected.includes(item)).map(item=>String(item?.words||'').trim()).filter(Boolean);
 const bubbles=selected.map((item,i)=>{
  const words=readPrinted(item,i,'bubbles'),speaker=stringField(item,'speaker'),design=stringField(item,'design');
  noSyntax(speaker,'speaker');noSyntax(design,'bubble.design');
  return {panel:item.panel,speaker,design,words};
 });
 const lettering=(includeText?data.lettering:[]).map((item,i)=>{
  const words=readPrinted(item,i,'lettering'),design=stringField(item,'design');
  noSyntax(design,'lettering.design');
  return {panel:item.panel,design,words};
 });
 const count=SUBJECTS.map(subject=>[subject,characters.filter(x=>x.subject===subject).length])
  .filter(([,n])=>n).map(([subject,n])=>n+subject+(n===1?'':'s')).join(', ');
 const printedItems=pagePrintedItems(bubbles,lettering);
 const numbered=base==='snapshot'?null:numberedPanels(scene);
 const panels=numbered?.panels;
 const panelLocal=panels&&printedItems.every(x=>x.panel<=panels.length);
 const prefix=[[count,opening].filter(Boolean).join(', ')];
 if(panelLocal&&printedItems.length) {
  const tags=['text',...(bubbles.some(x=>!isThought(x.design))?['speech bubble']:[]),...(bubbles.some(x=>isThought(x.design))?['thought bubble']:[])];
  const openingTags=new Set(opening.split(/[,;]/u).map(x=>x.trim().toLowerCase()));
  const missing=tags.filter(tag=>!openingTags.has(tag)&&!openingTags.has(tag+'s'));
  if(missing.length)prefix.push(missing.join(', '));
 }
 if(borders)prefix.push('panel borders: '+borders);
 const letterText=(x,i)=>'Lettering '+i+': within panel '+x.panel+', on the actual object, '+boundary(x.design)+', saying '+JSON.stringify(x.words);
 const legacyBubble=(x,i)=>'Speech bubble '+i+': In panel '+x.panel+', a visible, outlined comic speech bubble beside '+boundary(x.speaker)+"'s face containing "+JSON.stringify(x.words)+'; '+boundary(x.design)+"; the attached tail points to "+boundary(x.speaker)+"'s mouth";
 const panelBubble=x=>'Speech bubble '+x.number+': In panel '+x.panel+', '+boundary(x.design)+", tail to "+boundary(x.speaker)+", saying "+JSON.stringify(x.words);
 const baseText=(panelLocal
  ?[...prefix,numbered.intro,...panels.map(p=>[
   'Panel '+p.panel+': '+p.description,
   ...printedItems.filter(x=>x.panel===p.panel).map(x=>x.type==='bubble'?panelBubble(x):letterText(x,x.number))
  ].join('; '))]
  :[...prefix,scene,...lettering.map((x,i)=>letterText(x,i+1)),...bubbles.map((x,i)=>legacyBubble(x,i+1))]
 ).map(boundary).filter(Boolean).join('; ');
 const sameName=(a,b)=>a.trim().toLocaleLowerCase()===b.trim().toLocaleLowerCase();
 // Somebody who only thinks keeps the mouth closed.
 const cueOf=(name,panel)=>bubbles.some(b=>b.panel===panel&&sameName(b.speaker,name)&&!isThought(b.design))?'speaking, speech bubble':'thinking, thought bubble';
 const sections=characters.map(x=>{
  const unique=characters.filter(a=>sameName(a.name,x.name)).length===1;
  const spokenPanels=panelLocal&&unique?[...new Set(printedItems.filter(b=>b.type==='bubble'&&sameName(b.speaker,x.name)).map(b=>b.panel))]:[];
  const cues=spokenPanels.map(n=>{const label=panels?.[n-1]?.description.match(/^([a-z -]+ panel),/i)?.[1];return 'Panel '+n+': '+(label?label+', ':'')+cueOf(x.name,n);});
  const action=boundary(x.action);
  // Preserve the action description; place generated balloon cues before trailing Action Tags.
  const trailing=action.match(/(?:^|,\s*|;\s*)((?:source|target|mutual)#[^,;\r\n]+(?:,\s*(?:source|target|mutual)#[^,;\r\n]+)*)$/iu);
  let body=trailing?boundary(action.slice(0,trailing.index)):action;
  // Reuse an existing numbered action entry instead of repeating its panel label.
  const remaining=[];
  for(let i=0;i<cues.length;i++){
   const n=spokenPanels[i];
   const re=new RegExp('(^|;\\s*)(Panel '+n+':[^;]*)','iu');
   if(re.test(body))body=body.replace(re,(_,prefix,entry)=>prefix+entry+', '+cueOf(x.name,n));
   else remaining.push(cues[i]);
  }
  return '| '+x.subject+', '+x.name
   +(x.appearance?', '+boundary(x.appearance):'')
   +(x.wardrobe?'; '+boundary(x.wardrobe):'')
   +(body?'; '+body:'')
   +(remaining.length?'; '+remaining.join('; '):'')
   +(trailing?(remaining.length?'; ':body?', ':'; ')+trailing[1]:'');
 });
 // Exact words are copied once, in the same panel reading order as the visual items.
 const printed=printedItems.map(x=>x.words);
 const prompt=[baseText,...sections].filter(Boolean).join(' ')+(printed.length?'\n\nText: '+printed.join('\n\n'):'');
 return {config:{prompt,aspect_ratio:data.aspect_ratio,image_size:'1K'},repaired:normalized.repaired,experimental:true,unprinted,slots:{opening,borders,characters,frame:framing&&base==='snapshot'?data.frame:''}};
}

export const SCRAPBOOK_PROFILE_MARKER='SCRAPBOOK COMPOSITION';
function scrapbookTemplate(legacy=false){
 const source=legacyExperimentalDirectorPrompt('snapshot',{includeText:false});
 const sample=(separate)=>JSON.stringify({
  schema:'sp-imagen-slots-v1',aspect_ratio:separate?'3:2':'2:3',
  opening:legacy?(separate?'scrapbook photo collage; 2 panels: vertical panel, vertical panel;':'scrapbook photograph, chest-up two-shot'):(separate?'diptych illustration; 2 panels: vertical panel, vertical panel;':'single illustration, tight head-and-shoulders two-shot'),
  scene:legacy?(separate?'Panel 1: vertical panel, left photo, chest-up, Alex by office window; Panel 2: vertical panel, right photo, chest-up, Rita at cafe; a few marker star and mug doodles on paper margins':'Sunlit cafe, chest-up two-shot, Alex left, Rita right, smiling together; tiny marker hearts and coffee stickers at photo corners'):(separate?'Panel 1: vertical panel, left, head-and-shoulders close-up, Alex by office window, tiny marker cloud doodle; Panel 2: vertical panel, right, head-and-shoulders close-up, Rita at cafe, tiny coffee sticker':'Sunlit cafe, tight head-and-shoulders two-shot, Alex left, Rita right, smiling together; two tiny marker hearts beside their heads'),
  borders:legacy?(separate?'two taped photographs, textured scrapbook paper, narrow margins':'taped photo corners, textured scrapbook paper'):(separate?'simple panel division':''),
  bubbles:[],
  characters:[
   {subject:'boy',name:'Alex',appearance:'adult man, dark hair, brown eyes',wardrobe:'blue cable-knit wool sweater, ribbed cuffs, crew neck',action:separate?'Panel 1: vertical panel, holding mug, thoughtful, eyes on window':'left of Rita, gentle smile, eyes on Rita'},
   {subject:'girl',name:'Rita',appearance:'adult woman, short brown hair, round glasses',wardrobe:'cream button-front cardigan, scalloped collar, pearl buttons',action:separate?'Panel 2: vertical panel, reading book, amused smile, eyes on book':'right of Alex, smiling, eyes on Alex'}
  ],lettering:[]
 },null,2);
 const start=source.indexOf('Create one cinematic still near the latest established state');
 const end=source.indexOf('\n\nFor established adult intimacy',start);
 if(start<0||end<0)throw Error('Snapshot template boundaries missing');
 let text=source.slice(0,start)+
  (legacy?'SCRAPBOOK COMPOSITION\nShow the latest established moment. Prioritize bust, chest-up or waist-up close framing and visible expressions. If participants share the same physical scene, compose one continuous photograph. If the two principal participants are apart, use two distinct photo panels, one per participant, each with their actual setting, action, expression and gaze. Never imply contact across locations. Adapt layout to the selected canvas. Use professional panel types; write page type; 2 panels: types; then Panel N: type, framing, position and key beat in scene. Repeat Panel N: type in relevant character actions. For one photo omit panel labels. Add sparse handwritten marker doodles or small scrapbook stickers that reflect the established event or mood; choose freely, keep faces and hands clear. Make decorations visibly attached to the photo or paper, not physical objects in the scene. Use compact tag sequences; no speech balloons or captions. Use borders for photo edges, tape, paper and ornaments. Keep appearance and wardrobe intact. Preserve existing intimacy exceptions.\n\n':"SCRAPBOOK COMPOSITION\nShow the latest established moment as a close character illustration. Default to tight head-and-shoulders or face-focused chest-up framing, with expressions prominent; widen only as needed for established gestures or existing intimacy exceptions. If participants share the same physical scene, use one continuous illustration. If the two principal participants are apart, use two distinct close-up panels, one per participant, each with their actual setting, action, expression and gaze. Never imply contact across locations. Adapt layout to the selected canvas. Use professional panel types; write page type; 2 panels: types; then Panel N: type, framing, position and key beat in scene. Repeat Panel N: type in relevant character actions. For one illustration omit panel labels. Add a few small hand-drawn marker doodles or sticker-like accents directly over the illustration, inspired by the established event or mood; choose freely. Keep faces, expressions and important gestures clear. Decorations are flat graphic overlays, not physical objects in the scene. The artwork fills the canvas with its real setting; no album page, paper backdrop, photo mount, tape, ornamental frames or margins. For two panels use only a simple division. Use compact tag sequences; no speech balloons or captions. Keep appearance and wardrobe intact. Preserve existing intimacy exceptions.\n\n")+source.slice(end+2);
 // Replace ordinary Snapshot-only constraints, leaving the inherited source block untouched.
 text=text.replace('"opening":"single illustration, overall medium"',legacy?'"opening":"scrapbook photograph or photo collage, panel count and types when separated"':'"opening":"close character illustration, panel count and types when separated"').replace('"scene":"continuous scene, camera, visible setting, participants’ relative positions and central shared interaction"',legacy?'"scene":"one shared photo or two separate photo panels, close framing, setting, positions, scrapbook decorations"':'"scene":"one shared close illustration or two close-up panels, real settings, positions, sparse graphic doodles"').replace('"borders":"empty unless a frame is explicitly requested"',legacy?'"borders":"photo edges, paper, tape and decorative accents"':'"borders":"empty for one illustration, simple panel division for two"').replace('opening: single illustration and relevant visual tags. The extension calculates subject counts.',legacy?'opening: scrapbook photograph or scrapbook photo collage; panel count and types when separated. The extension calculates subject counts.':'opening: close character illustration; panel count and types when separated. The extension calculates subject counts.')
 .replace('scene: stage the complete visual composition. Establish one camera view, visible setting, participants’ relative positions, and the central action or interaction connecting them in the same physical space. Keep clear spatial anchors for the characters and their shared interaction.','scene: stage the composition according to SCRAPBOOK COMPOSITION, keeping locations and participant positions clear.')
 .replace('borders: empty for an ordinary Snapshot.',legacy?'borders: concise scrapbook photo edges, paper, tape and decorative accents.':'borders: empty for one illustration; simple panel division for two. Doodles belong in scene.');
 const sampleAt=text.indexOf('SAMPLE:\n'),finalAt=text.indexOf('\n\nFINAL:',sampleAt);
 if(sampleAt<0||finalAt<0)throw Error('Snapshot sample missing');
 return text.slice(0,sampleAt)+'SAMPLE (together):\n'+sample(false)+'\n\nSAMPLE (apart):\n'+sample(true)+text.slice(finalAt);
}

const SCRAPBOOK_CLOSE_PROMPT="SCRAPBOOK COMPOSITION\nCreate an expressive close character illustration of the latest established RP moment. Preserve identities, emotional reactions, current clothing, physical location, lighting and visible interaction. All descriptive fields are English. Return one valid JSON object using the schema shown below.\n\nFRAMING — STRICT, NO EXCEPTIONS\nDefault to tight head-and-shoulders or face-focused chest-up framing. The entire head, hair and silhouette of the face must be readable. Choose the closest framing that communicates the moment:\n- Head-and-shoulders: complete head, neck, shoulders; the bottom edge crops the shoulders or upper chest.\n- Chest-up: complete head and upper chest; the bottom edge crops the chest.\n- Waist-up: only when an essential established gesture cannot fit a tighter crop; the bottom edge crops the waist.\nThe waist is the absolute lower limit. Never show a full-body, knee-up, thigh-up, hip-focused, long shot, wide establishing shot or distant small character. This applies to every participant and panel, regardless of pose, action, composition wishes, canvas ratio or additional directions. Fit the event to the crop, not the crop to the event. Faces should occupy a prominent portion of the illustration. Use cropped gestures and facial reactions to convey events extending outside the frame.\n\nLIBRARY APPEARANCE — HEAD ONLY\nFor each marked library character, use exactly one [[NESS_VIS:ACTUAL_ID:head]] marker in appearance, using the supplied real ID. The head preset is mandatory for every Scrapbook crop, including chest-up and waist-up. Never select other presets or copy full fixed appearance. Do not add body proportions, height, torso, hips, leg or other non-head library details. Do not emit NESS_SKIN markers or copy exposed-body descriptions. If no marker is supplied for a character, select only established head, face, hair and identity traits from the available description. Do not invent missing traits.\n\nWARDROBE — CROP FIRST\nCopy only current clothing fragments actually visible inside the selected crop. For head-and-shoulders use headwear, glasses, earrings, neckwear, collar, neckline and visible shoulder fabric. For chest-up also retain visible upper garment details; for waist-up retain visible torso fabric and sleeves, only as far as the crop. Preserve wording, order, emphasis and weights of retained English fragments; translate retained non-English fragments faithfully. Omit concealed layers and all off-frame details, including lower garments, shoes and accessories beyond the bottom edge. Do not describe the entire outfit. Keep wardrobe empty when no clothing is visible. Apply the same restriction to scene and action: off-frame body parts and garments must not be mentioned as visual details.\n\nLAYOUT\nIf participants are physically together, use one continuous close illustration with clear relative positions. If they are apart, use two distinct close-up panels, one per principal participant, with actual locations, expressions and gaze. Never imply contact across locations. Adapt to the selected canvas by arranging close crops, not by widening the camera. For separate panels specify page type, panel count and types in opening; then Panel N: type, framing, position and beat in scene, repeating Panel N: type in relevant actions. For one illustration omit panel labels.\n\nAdd a few small hand-drawn marker doodles or sticker-like accents directly over the illustration, inspired by the established mood. They are flat graphic overlays, not physical objects. Keep faces, expressions and visible gestures clear. The artwork fills the canvas with its real setting; no album page, paper backdrop, photo mount, tape, ornamental frames or margins. Borders are empty for one illustration, or a simple panel division for two. No readable text, captions or speech balloons.\n\nOUTPUT CONTRACT\nschema must be \"sp-imagen-slots-v1\". aspect_ratio must be one of \"1:1\", \"2:3\", \"3:2\", \"9:16\", \"16:9\" and must respect current generation settings. Include all fields shown in the examples. opening gives the close composition and relevant visual tags; the extension calculates subject counts. scene gives the explicit crop, real setting, lighting and relative positions. characters has one entry per distinct visible participant, subject is boy, girl, cat, dog or other, name is the exact library Prompt name or established NPC name, appearance follows HEAD ONLY, wardrobe follows CROP FIRST, action describes only visible expression, gaze, head position and in-frame gestures. For established visible character interactions, use applicable paired NovelAI Action Tags at the end of action (source#action / target#action or mutual#action for reciprocal interactions). Do not use Action Tags for objects or off-frame actions. bubbles and lettering must both be empty arrays. Do not add pipes, subject counts, Text: or speech bubble labels to descriptive fields. Follow RP chronology; do not invent events, outfits, identities, or scenery. Return valid JSON only.\n\nSAMPLE (together):\n{\n  \"schema\": \"sp-imagen-slots-v1\",\n  \"aspect_ratio\": \"2:3\",\n  \"opening\": \"single illustration, tight head-and-shoulders two-shot\",\n  \"scene\": \"Sunlit cafe, tight head-and-shoulders two-shot, Alex left, Rita right, shoulders cropped by the lower edge, warm window light; two small marker hearts beside their heads\",\n  \"borders\": \"\",\n  \"bubbles\": [],\n  \"characters\": [\n    {\n      \"subject\": \"boy\",\n      \"name\": \"Alex\",\n      \"appearance\": \"adult man, dark hair, brown eyes\",\n      \"wardrobe\": \"blue cable-knit wool sweater, crew neck\",\n      \"action\": \"left of Rita, gentle smile, eyes on Rita\"\n    },\n    {\n      \"subject\": \"girl\",\n      \"name\": \"Rita\",\n      \"appearance\": \"adult woman, short brown hair, round glasses\",\n      \"wardrobe\": \"cream button-front cardigan, scalloped collar\",\n      \"action\": \"right of Alex, smiling, eyes on Alex\"\n    }\n  ],\n  \"lettering\": []\n}\n\nSAMPLE (apart):\n{\n  \"schema\": \"sp-imagen-slots-v1\",\n  \"aspect_ratio\": \"3:2\",\n  \"opening\": \"diptych illustration; 2 panels: vertical panel, vertical panel\",\n  \"scene\": \"Panel 1: vertical panel, left, head-and-shoulders close-up, Alex by office window, tiny marker cloud doodle; Panel 2: vertical panel, right, head-and-shoulders close-up, Rita at cafe, tiny coffee sticker\",\n  \"borders\": \"simple panel division\",\n  \"bubbles\": [],\n  \"characters\": [\n    {\n      \"subject\": \"boy\",\n      \"name\": \"Alex\",\n      \"appearance\": \"adult man, dark hair, brown eyes\",\n      \"wardrobe\": \"blue cable-knit wool sweater, crew neck\",\n      \"action\": \"Panel 1: vertical panel, thoughtful, eyes on window\"\n    },\n    {\n      \"subject\": \"girl\",\n      \"name\": \"Rita\",\n      \"appearance\": \"adult woman, short brown hair, round glasses\",\n      \"wardrobe\": \"cream button-front cardigan, scalloped collar\",\n      \"action\": \"Panel 2: vertical panel, amused smile, eyes downward\"\n    }\n  ],\n  \"lettering\": []\n}\n\nFINAL: Before returning, silently check each crop, head marker, wardrobe fragment and action. Remove everything beyond the chosen crop. The library preset is always head. Never output a full-body composition. Return exactly one complete JSON object.";
export function scrapbookDirectorPrompt({legacy=false}={}){return legacy?scrapbookTemplate(true):SCRAPBOOK_CLOSE_PROMPT;}
let scrapbookLegacyTemplate,scrapbookPreviousTemplate;
export function migrateScrapbookTemplates(state){
 const profiles=state?.customProfiles;
 if(!Array.isArray(profiles))return false;
 let changed=false;
 for(const profile of profiles){
  if(!profile||typeof profile.directorPrompt!=='string'||!profile.directorPrompt.includes(SCRAPBOOK_PROFILE_MARKER))continue;
  scrapbookLegacyTemplate??=scrapbookTemplate(true);
  scrapbookPreviousTemplate??=scrapbookTemplate(false);
  if(profile.directorPrompt!==scrapbookLegacyTemplate&&profile.directorPrompt!==scrapbookPreviousTemplate)continue;
  profile.directorPrompt=scrapbookDirectorPrompt();changed=true;
 }
 return changed;
}
