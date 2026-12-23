// Independent director profiles + globally active extra director rules.
import { EXPERIMENTAL_DIRECTOR_IDS } from './experimental-director.js';
// Built-in Snapshot / Comic / Story Page remain immutable post-generation choices.
// Phone — Social Media is a shipped external-only profile in phone-director.js;
// it must never enter generationFormats or the post gallery registry.
export const PROFILE_KINDS=Object.freeze({snapshot:'Snapshot',comic:'Comic',story_page:'Story Page'});
export const BUILTIN_KINDS=Object.freeze(Object.keys(PROFILE_KINDS));
export const PROFILE_ASPECT_RATIOS=Object.freeze({style:'Как в стиле','1:1':'🔒 1:1 · квадрат','2:3':'🔒 2:3 · вертикальный','3:2':'🔒 3:2 · горизонтальный','9:16':'🔒 9:16 · высокий','16:9':'🔒 16:9 · широкий'});
export const normalizeProfileAspectRatio=value=>Object.hasOwn(PROFILE_ASPECT_RATIOS,value)?value:'style';
export function profileAspectRatio(state,id){
 const builtin=EXPERIMENTAL_DIRECTOR_IDS[id]||id;
 if(Object.hasOwn(PROFILE_KINDS,builtin))return normalizeProfileAspectRatio(state?.builtInProfileAspectRatios?.[builtin]);
 return normalizeProfileAspectRatio(profileById(state,id)?.aspectRatio);
}

export const PROFILE_SWITCHES=Object.freeze({
  includeScene:['События из чата','Передать режиссёру подготовленную сцену из RP-постов.'],
  includeCharacters:['Внешность из библиотеки','Передать выбранных персонажей и их видимую внешность.'],
  includeWardrobe:['Текущая одежда','Передать текущий гардероб и состояние одежды.'],
  includeComposition:['Пожелания к композиции','Передать композиционные пожелания из подготовки.'],
  checkCast:['Только отмеченные участники','Рисовать только тех, кто отмечен при подготовке. Выключи, если герои описаны прямо в инструкции профиля.'],
  useDialogueSettings:['Лимиты реплик','Для Comic / Story Page использовать лимиты реплик из настроек генерации.'],
  useArtStyle:['Стиль NovelAI','Применять выбранный стиль NovelAI.'],
  useNegativePrompt:['Негативный промпт','Применять текущий негативный промпт.'],
});
const DEFAULT_OPTIONS=Object.freeze(Object.fromEntries(Object.keys(PROFILE_SWITCHES).map(key=>[key,true])));
const safeId=id=>/^custom_[a-z0-9_-]{3,75}$/i.test(String(id||''));
const safeRuleId=id=>/^rule_[a-z0-9_-]{3,75}$/i.test(String(id||''));
export function normalizeProfile(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||!safeId(input.id))return null;
  const name=String(input.name||'').trim();
  const directorPrompt=String(input.directorPrompt||'');
  if(!name||!directorPrompt.trim())return null;
  const kind=Object.hasOwn(PROFILE_KINDS,input.kind)?input.kind:'snapshot';
  const parser=input.parser&&typeof input.parser==='object'?input.parser:{};
  const posts=parser.posts==null||parser.posts===''?null:Number(parser.posts);
  if(posts!==null&&(!Number.isInteger(posts)||posts<1||posts>20))return null;
  return {
    id:String(input.id),name,kind,
    directorPrompt,
    visible:input.visible!==false,
    aspectRatio:normalizeProfileAspectRatio(input.aspectRatio),
    includeText:kind==='snapshot'||input.includeText!==false,
    parser:{
      posts,
      instructions:String(parser.instructions||''),
      options:Object.fromEntries(Object.keys(DEFAULT_OPTIONS).map(k=>[k,parser.options?.[k]!==false&&input.options?.[k]!==false])),
    },
  };
}
export function normalizeExtraRule(input){
  if(!input||typeof input!=='object'||!safeRuleId(input.id))return null;
  const name=String(input.name||'').trim(),prompt=String(input.prompt||'');
  if(!name||!prompt.trim())return null;
  return {id:String(input.id),name,prompt,enabled:input.enabled!==false};
}
export function normalizeProfileStore(state){
  const seen=new Set(),profiles=[];
  for(const value of Array.isArray(state?.customProfiles)?state.customProfiles:[]){
    const p=normalizeProfile(value);
    if(p&&!seen.has(p.id)){seen.add(p.id);profiles.push(p);}
  }
  const rules=[],ruleSeen=new Set();
  for(const value of Array.isArray(state?.extraPrompts)?state.extraPrompts:[]){
    const r=normalizeExtraRule(value);
    if(r&&!ruleSeen.has(r.id)){ruleSeen.add(r.id);rules.push(r);}
  }
  const builtins=Object.fromEntries(BUILTIN_KINDS.map(k=>[k,state?.visibleBuiltIns?.[k]!==false]));
  return {profiles,rules,builtins};
}
export function profileById(state,id){
  return normalizeProfileStore(state).profiles.find(p=>p.id===id)||null;
}
export function generationFormats(state,{visibleOnly=false}={}){
  const {profiles,builtins}=normalizeProfileStore(state);
  return [
    ...Object.entries(EXPERIMENTAL_DIRECTOR_IDS).filter(([,k])=>!visibleOnly||builtins[k]).map(([id,k])=>({id,name:PROFILE_KINDS[k],baseKind:k,builtIn:true,structured:true,visible:builtins[k]})),
    ...profiles.filter(p=>!Object.hasOwn(EXPERIMENTAL_DIRECTOR_IDS,p.id)&&(!visibleOnly||p.visible)).map(p=>({id:p.id,name:p.name,baseKind:p.kind,builtIn:false,structured:isStructuredDirectorPrompt(p.directorPrompt),visible:p.visible})),
  ];
}
export const primaryProfileId=kind=>Object.keys(EXPERIMENTAL_DIRECTOR_IDS).find(id=>EXPERIMENTAL_DIRECTOR_IDS[id]===kind)||kind;
export const isStructuredDirectorPrompt=prompt=>String(prompt||'').includes('sp-imagen-slots-v1');
// The former test slots are now the primary slots. Do not rename or move stored images.
export function promoteBuiltInProfiles(state){
 if(!state||!Object.hasOwn(state,'experimentalModeEnabled'))return false;
 if(state.experimentalModeEnabled===true){state.visibleBuiltIns??={};for(const kind of BUILTIN_KINDS)state.visibleBuiltIns[kind]=true;}
 delete state.experimentalModeEnabled;return true;
}
export function baseKindFor(state,kind){return BUILTIN_KINDS.includes(kind)?kind:EXPERIMENTAL_DIRECTOR_IDS[kind]||profileById(state,kind)?.kind||null;}
export function filterProfileSources(source,profile){
  if(!profile)return source;
  const options=profile.parser.options;
  return Object.fromEntries(Object.entries(source).map(([key,value])=>{
    const option={'RP POSTS':'includeScene','FIXED CHARACTER APPEARANCE':'includeCharacters','CURRENT WARDROBE':'includeWardrobe','COMPOSITION WISHES':'includeComposition'}[key];
    return [key,option&&!options[option]?'':value];
  }));
}
export function directorProfileGuidance(state,profile=null){
  const rules=normalizeProfileStore(state).rules.filter(r=>r.enabled&&r.prompt.trim());
  const pieces=[];
  if(profile?.parser?.instructions?.trim())
    pieces.push('\n\nCUSTOM PROFILE — SCENE PARSING INSTRUCTIONS\n'+profile.parser.instructions+'\nUse these directions to select and interpret established RP information; never fabricate scene facts, clothing, identity or text.');
  if(rules.length)
    pieces.push('\n\nADDITIONAL DIRECTOR RULES — APPLY TO EVERY GENERATION PROFILE\n'+
      rules.map(r=>r.prompt).join('\n\n')+
      '\nApply these additional instructions while composing the scene and final image prompt. Preserve their wording as supplied here; do not reproduce the instruction text itself inside the NovelAI prompt unless it is explicitly an image tag. The image prompt must still begin with subject-count tags and preserve its required output contract.');
  return pieces.join('');
}
// Migrate v2.9.6 personal "Add Prompt" entries to separate global rules.
// Keep copied directors as independent generation choices without losing drafts.
export function migrateLegacyProfiles(state){
  if(!state||typeof state!=='object')return false;
  state.customProfiles??=[];state.extraPrompts??=[];state.visibleBuiltIns??={};
  if(!Array.isArray(state.customProfiles))state.customProfiles=[];
  if(!Array.isArray(state.extraPrompts))state.extraPrompts=[];
  let changed=false;
  const selected=new Set(Object.values(state.activeProfiles||{}).filter(Boolean));
  const retained=[];
  for(const item of state.customProfiles){
    if(!item||typeof item!=='object'){changed=true;continue;}
    if(!String(item.directorPrompt||'').trim()&&String(item.prompt||'').trim()){
      const id='rule_'+String(item.id||'').replace(/^custom_/,'').replace(/[^a-z0-9_-]/gi,'').slice(0,65);
      if(safeRuleId(id)&&!state.extraPrompts.some(p=>p.id===id)){
        state.extraPrompts.push({id,name:String(item.name||'Правило'),prompt:item.prompt,enabled:selected.has(item.id)});
      }
      changed=true;
      continue;
    }
    if(String(item.directorPrompt||'').trim()){
      const updated={...item};
      if(updated.visible===undefined){updated.visible=true;changed=true;}
      if(!updated.parser){
        updated.parser={posts:null,instructions:String(updated.prompt||'')};
        changed=true;
      }
      retained.push(updated);
    }else{changed=true;}
  }
  if(changed)state.customProfiles=retained;
  return changed;
}

/** Portable, custom-only director profiles. Never transfer local IDs, credentials,
 * chat state, galleries, libraries, global rules or built-in directors. */
export const CUSTOM_PROFILE_TRANSFER_FORMAT='sp-imagen-custom-profiles';
export function createCustomProfileExport(profiles){
 const items=(Array.isArray(profiles)?profiles:[]).map(normalizeProfile)
  .filter(p=>p&&!Object.hasOwn(EXPERIMENTAL_DIRECTOR_IDS,p.id))
  .map(({id,...profile})=>profile);
 if(!items.length)throw Error('Нет пользовательских профилей для экспорта.');
 return {format:CUSTOM_PROFILE_TRANSFER_FORMAT,version:1,profiles:items};
}
export function parseCustomProfileImport(raw,existing=[],makeId=()=> 'custom_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10)){
 const input=typeof raw==='string'?JSON.parse(raw.replace(/^\uFEFF/,'')):raw;
 if(!input||input.format!==CUSTOM_PROFILE_TRANSFER_FORMAT||input.version!==1||!Array.isArray(input.profiles)||!input.profiles.length||input.profiles.length>50)throw Error('Нужен JSON пользовательских профилей SP Imagen (1–50 записей).');
 const used=new Set([...Object.keys(EXPERIMENTAL_DIRECTOR_IDS),...(Array.isArray(existing)?existing:[]).map(p=>p?.id)]);
 // Validate the entire transfer before any state is changed.
 const validated=input.profiles.map((item,i)=>{
  if(!item||typeof item!=='object'||Array.isArray(item)||Object.hasOwn(EXPERIMENTAL_DIRECTOR_IDS,item.id)||!Object.hasOwn(PROFILE_KINDS,item.kind)||typeof item.name!=='string'||typeof item.directorPrompt!=='string')throw Error('Некорректный пользовательский профиль № '+(i+1));
  const parser=item.parser;
  if(parser!=null&&(typeof parser!=='object'||Array.isArray(parser)))throw Error('Некорректный разбор профиля № '+(i+1));
  if(parser?.instructions!=null&&typeof parser.instructions!=='string')throw Error('Некорректные инструкции разбора профиля № '+(i+1));
  if(parser?.options!=null&&(typeof parser.options!=='object'||Array.isArray(parser.options)))throw Error('Некорректные параметры разбора профиля № '+(i+1));
  const profile=normalizeProfile({id:'custom_import_check',name:item.name,kind:item.kind,directorPrompt:item.directorPrompt,visible:item.visible,aspectRatio:item.aspectRatio,includeText:item.includeText,parser});
  if(!profile)throw Error('Некорректный пользовательский профиль № '+(i+1));
  return profile;
 });
 return validated.map(profile=>{
  let id;
  for(let attempt=0;attempt<100;attempt++){const candidate=makeId();if(safeId(candidate)&&!used.has(candidate)){id=candidate;break;}}
  if(!id)throw Error('Не удалось выделить новый ID профиля.');
  used.add(id);return {...profile,id};
 });
}
