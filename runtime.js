import { FRAMES, frameInstruction, framePrompt } from './frame-clothing.js';
import { createFramePicker } from './frame-picker.js';
import { glyph } from './studio-view.js';
import { activeLibraryForChat, readLibraryPins, chosenLibraryVersion, versionEntries, saveLibraryPin, validateLibraryVersions, libraryVersionSignature } from './library-versions.js';
import { validateEntryData } from './library-entry-transfer.js';
import { chosenViews } from './image-references.js';
import { paintedNames } from './wardrobe-paint.js';
import { dropNothingInPrompt } from './nothing-on.js';
import { hairInRecord, restyleEntry } from './wardrobe-hair.js';
import { normalizeRecordedWardrobe, wardrobeCoverage, readReviewedWardrobe, partitionRegionalAppearance, normalizeCoverage, filterWardrobeForCoverage, deriveReviewMode, parseReviewAssessment } from './wardrobe-state.js';
import { findCharacter, normalizeCharacterName, characterNameKeys } from './character-identity.js';
import { nameFinder, sameName, samePerson, namePair, ownNameWords, wordFinder, exactPersonFinder, exactWordFinder } from './name-forms.js';
import { findNpcNames, isTown } from './npc-finder.js';
import { stripWear } from './wardrobe-story.js';
import { shortenHudScene } from './hud-summary.js';
import { loadNessTheme, applyNessTheme, normalizeNessTheme, activeNessThemeForEditor, themeSettingsLocation, NESS_THEME_MODE_KEY, NESS_CUSTOM_THEME_KEY } from './theme-runtime.js';
import { DEFAULT_CARD_WARDROBE, DEFAULT_PERSONA_WARDROBE, normalizeCardWardrobeSource, getCardPersonaWardrobe } from './wardrobe-card.js';
import { boundedWardrobe, parseLabeledWardrobeRows, mayMatchWardrobeBoundary, WARDROBE_NAME_PLACEHOLDER } from './wardrobe-literal.js';
import { CODE_PROMPT_DEFAULTS, NPC_LANGUAGE_VISUAL_ONLY } from './code-prompts.js';
import { filterProfileSources, directorProfileGuidance } from './profiles.js';
import { addFieldHelp } from './onboarding.js';
import { createDialogHeader, createOwnedDialogShell, mountOwnedDialog, unfoldDialog, keyOutsideFolded } from './dialog-shell.js';
import { NESS_APPEARANCE_PRESETS, NESS_FIELD_HELP, NESS_HELP_LABELS, NESS_THEME_LABELS, MASTER_LIBRARY_KEY, MASTER_SNAPSHOT_KEY, MASTER_BACKUP_KEY, cloneLibrary, safeLibraryId } from './shared-data.js';
import { parseImageHtml } from './image-transport.js';
import { normalizeImagePrompt, limitComicDialogue, validateImagePromptLayout } from './image-prompt.js';
import { experimentalDirectorPrompt, parseExperimentalDirector, directorRatioInstruction, SCRAPBOOK_PROFILE_MARKER } from './experimental-director.js';
import { pageTextEnabled, verifyTextlessImagePrompt } from './page-text-mode.js';
import { createSpImagenProgress } from './progress-ui.js';
import { savePostDraft, readPostDraft, discardPostDraft, clearDraftsForOtherPost, postFingerprint } from './post-drafts.js';
import { readPostPrompts, rememberPostPrompts } from './post-prompt-state.js';
import { rollScenes } from './chat-diet.js';
import { createChatSaver, saveSteps as chatSteps } from './chat-save.js';
import { sceneOffFile } from './scene-off-file.js';
import { dressScene, stripScene } from './reply-scene.js';
import { onlyPicture, sameWords, withoutPictures } from './picture-tags.js';
import { formQuestions, hudClothes, mawsPeople, parseNpcCard } from './npc-record.js';
import { createNpcOffers, openNpcRecordWindow } from './npc-record-view.js';
import { openTagLayoutWindow } from './tag-layout-view.js';
import { normalizeAppearanceRules, normalizeAppearanceRanges, normalizeAppearanceSelections, appearanceVisibilityInstruction, insertVisibleAppearance, createFinalAppearanceVisibility, removeDirectorHeightFromCharacterSections, hasConfiguredAppearanceViews, resolveScrapbookAppearance } from './appearance-visibility.js';
import { hasSkinSelections, skinAppearanceInstruction, insertSkinAppearance } from './appearance-board.js';
import { prepareBodyAppearance } from './legacy-body-migration.js';
import { mountPromptAreas } from './prompt-areas-view.js';
import { homeOf, noteVariant } from './reply-variant.js';
import { stripPlaces } from './place-story.js';
import { pickedPlace } from './place-tree.js';
import { findPost, markChat, markPost, sameChat } from './picture-delivery.js';
import { applyEdit, applyScene, editRequest, sceneRequest, splitPrompt, withoutAdded } from './prompt-areas.js';
import { markPicture, openCastRule, catalogueText, oneRequestRule, possibleZones, readDirectorReview, settleCoverage, settleZones } from './quick-mode.js';
import { withAutoRegionAssignments } from './appearance-mode-state.js';
// Single resolver for editable system instructions. Original text lives in code-prompts.js.
/** `readContext`: a chat of one's own instead of the open one. Such a runtime only thinks: it opens no windows and writes nothing down. */
export function createSpImagenRuntime({ getExtension, getMediaSlots, libraryStore, readContext = null } = {}){
const dry=typeof readContext==='function';
const SillyTavern={getContext:()=>dry?readContext():globalThis.SillyTavern.getContext()};
// It is thinking while the chat model writes: a save now would put half a reply, with the hidden scene in it, into the file.
const saveSteps=dry?{soon(){}}:chatSteps;
const codePrompt = key => getExtension?.()?.getCodePrompt?.(key) || CODE_PROMPT_DEFAULTS[key] || '';
async function openLibrary(){return await spImagenExtension().openLibrary();}
// Module: wardrobe
const DEFAULT_CHAT_TAGS=Object.freeze({mode:'default',namePrefix:'[OUTFIT:',nameSuffix:']',outfitEnd:'[/OUTFIT]'});
const WARDROBE_RULE_DEFAULTS={markers:{namePrefix:'',nameSuffix:'',outfitEnd:'',blockStart:'',blockEnd:''},regex:{pattern:'',flags:'gm',nameGroup:'name',outfitGroup:'outfit'},scopedRegex:{blockStart:'',blockEnd:'',pattern:'',flags:'gmiu',nameGroup:'name',outfitGroup:'outfit',outfitLabel:''},html:{rowSelector:'',nameSelector:'',nameAttribute:'',outfitSelector:'',outfitAttribute:'',stripSelector:''}};
function normalizeNessRegexRule(rule){
 let pattern=rule?.pattern,flags=rule?.flags??'';
 if(typeof pattern!=='string'||!pattern)throw Error('Нужно правило поиска.');
 if(typeof flags!=='string')throw Error('Укажи флаги буквами g, i, m, s, u без пробелов.');
 if(pattern.startsWith('/')){const slash=pattern.lastIndexOf('/');if(slash>0&&/^[gimsu]*$/.test(pattern.slice(slash+1))){flags=flags||pattern.slice(slash+1);pattern=pattern.slice(1,slash);}}
 if(!/^[gimsu]*$/.test(flags)||new Set(flags).size!==flags.length)throw Error('Допустимы флаги g, i, m, s, u без повторов.');
 new RegExp(pattern,flags);return {...rule,pattern,flags};
}
function normalizeNessReplacement(rule){
 if(!rule||typeof rule!=='object'||!['literal','regex'].includes(rule.mode))throw Error('Выбери обычный текст или regex.');
 if(typeof rule.pattern!=='string'||!rule.pattern.length)throw Error('Заполни текст поиска.');
 if(typeof rule.replacement!=='string')throw Error('Замена должна быть текстом.');
 if(rule.enabled!==undefined&&typeof rule.enabled!=='boolean')throw Error('Некорректный переключатель правила замены.');
 const normalized=rule.mode==='regex'?normalizeNessRegexRule({pattern:rule.pattern,flags:rule.flags??'gu'}):{pattern:rule.pattern,flags:''};
 if(!normalized.pattern.length)throw Error('Выражение не должно быть пустым.');
 return {mode:rule.mode,pattern:normalized.pattern,flags:normalized.flags,replacement:rule.replacement,enabled:rule.enabled!==false};
}
async function applyNessReplacements(text,rules){
 const active=(rules||[]).filter(r=>r.enabled!==false);
 if(!active.length)return text;
 try{return (await regexWardrobe(text,{rules:active},'replace')).text;}
 catch(error){const failure=Error('Замена текста: '+String(error?.message||error));failure.code='SP_IMAGEN_REPLACEMENT';throw failure;}
}
function validateWardrobeSettings(value){
 if(!value||value.version!==1||typeof value.keepDefault!=='boolean'||!Array.isArray(value.sources)||value.sources.length>8)throw Error('Неверные настройки гардероба');
 const settings=JSON.parse(JSON.stringify(value));
 settings.card=normalizeCardWardrobeSource(settings.card,DEFAULT_CARD_WARDROBE);
 settings.persona=normalizeCardWardrobeSource(settings.persona,DEFAULT_PERSONA_WARDROBE);
 // Older settings only used keepDefault; the new message-tag choice upgrades without rewriting them.
 const tag={...DEFAULT_CHAT_TAGS,...(settings.chatTags||{})};
 if(settings.chatTags===undefined)tag.mode=settings.keepDefault?'default':'off';
 if(!['default','custom','both','off'].includes(tag.mode))throw Error('Выбери способ чтения меток одежды из чата.');
 for(const key of ['namePrefix','nameSuffix','outfitEnd'])if(typeof tag[key]!=='string')throw Error('Части своей метки должны быть текстом.');
 if(['custom','both'].includes(tag.mode)&&(!tag.namePrefix.trim()||!tag.nameSuffix.trim()||!tag.outfitEnd.trim()))throw Error('Для своей метки укажи текст до имени, после имени и после одежды.');
 settings.chatTags=tag;
 settings.keepDefault=tag.mode==='default'||tag.mode==='both';
 for(const r of settings.sources){
  if(!r||!['markers','regex','scopedRegex','html','bounded'].includes(r.type))throw Error('Неизвестный тип правила гардероба');
  for(const [key,v] of Object.entries(r))if(typeof v!=='string'&&key!=='enabled')throw Error('Параметр '+key+' должен быть текстом');
  if(r.enabled!==undefined&&typeof r.enabled!=='boolean')throw Error('Переключатель источника одежды должен быть true или false.');
  if(r.enabled===false)continue;
  if(r.type==='bounded'){
   if(!r.start||typeof r.end!=='string'||r.start===r.end)throw Error('Укажи начало записи; конец можно оставить пустым, если есть {{имя}}.');
   const slots=r.start.split(WARDROBE_NAME_PLACEHOLDER).length-1;
   if(slots>1)throw Error('Используй {{имя}} ровно один раз в начале метки.');
   if(!r.end&&!slots)throw Error('Без закрывающей метки укажи в начале {{имя}} — так расширение найдёт нужного персонажа.');
   if(slots&&r.start.replace(WARDROBE_NAME_PLACEHOLDER,'').trim().length<2)throw Error('Кроме {{имя}} укажи узнаваемый текст метки.');
   if(r.where && !['chat','card','persona'].includes(r.where))throw Error('Выбери источник одежды: сообщения, карточка или персона.');
  }
  if(r.type==='markers'){
   if(!r.namePrefix||!r.nameSuffix)throw Error('Укажи начало маркера имени и его окончание');
   if(Boolean(r.blockStart)!==Boolean(r.blockEnd))throw Error('У блока должны быть оба маркера: начало и конец');
  }
  if(r.type==='regex'||r.type==='scopedRegex'){
   Object.assign(r,normalizeNessRegexRule(r));
   if(r.type==='scopedRegex'&&(!r.blockStart||!r.blockEnd))throw Error('Для поиска внутри блока укажи начало и конец блока.');
   if(!r.nameGroup||!r.outfitGroup)throw Error('Укажи группы имени и одежды: например name/outfit или 1/2');
  }
  if(r.type==='html'&&!r.rowSelector)throw Error('Нужен CSS-селектор записи персонажа');
 }
 return settings;
}
function markerWardrobe(text,r){
 const pairs=[],ranges=[];let scopes=[];
 if(r.blockStart){let pos=0;while(pos<text.length){const a=text.indexOf(r.blockStart,pos);if(a<0)break;const b=text.indexOf(r.blockEnd,a+r.blockStart.length);if(b<0)break;scopes.push([a+r.blockStart.length,b]);ranges.push([a,b+r.blockEnd.length]);pos=b+r.blockEnd.length;}}
 if(!r.blockStart||(!scopes.length&&r.nativeFallback))scopes=[[0,text.length]];
 const hasOuter=ranges.length>0;
 for(const [start,stop] of scopes){
  let pos=start;
  while(pos<stop){
   const a=text.indexOf(r.namePrefix,pos);if(a<0||a>=stop)break;
   const n=text.indexOf(r.nameSuffix,a+r.namePrefix.length);if(n<0||n>=stop)break;
   const body=n+r.nameSuffix.length,next=text.indexOf(r.namePrefix,body);
   let end=next>=0&&next<stop?next:stop,after=end;
   if(r.outfitEnd){const close=text.indexOf(r.outfitEnd,body);if(close<0||close>=stop||close>end){pos=Math.max(body,a+1);continue;}end=close;after=close+r.outfitEnd.length;}
   else if(r.nativeFallback){const close=text.indexOf('⟦/ОДЕЖДА⟧',body);if(close>=0&&close<end){end=close;after=close+'⟦/ОДЕЖДА⟧'.length;}else{const lineEnd=text.indexOf('\n',body);if(lineEnd>=0&&lineEnd<end){end=lineEnd;after=lineEnd;}}}
   const name=text.slice(a+r.namePrefix.length,n).trim(),outfit=text.slice(body,end).trim();
   if(name)pairs.push([name,outfit]);
   if(!hasOuter)ranges.push([a,after]);
   pos=Math.max(after,body,a+1);if(pairs.length>1000)throw Error('Слишком много совпадений гардероба');
  }
 }
 for(const [a,b] of ranges.sort((x,y)=>y[0]-x[0]))text=text.slice(0,a)+' '+text.slice(b);
 return {text,pairs};
}
// Each request executes its rules in order inside one bounded worker.
async function regexWardrobe(text,rule,operation='wardrobe'){
 const WorkerClass=typeof window!=='undefined'&&window.Worker||globalThis.Worker;
 if(typeof WorkerClass!=='function')throw Error('Этот браузер не поддерживает безопасный поиск по regex в отдельном потоке.');
 let worker,timer;
 try{
  // A same-origin worker works under policies that block blob: workers.
  // Do not run arbitrary imported regex on the main chat thread.
  worker=new WorkerClass(new URL('./regex-worker.js',import.meta.url));
  return await new Promise((resolve,reject)=>{
   // 1.5 s for the search itself, counted once the worker has loaded. Loading has its own long wait, for a slow phone or a cloud Tavern.
   const slow=()=>{clearTimeout(timer);timer=setTimeout(()=>reject(Error('Поиск regex выполнялся слишком долго. Упрости выражение.')),1500);};
   timer=setTimeout(()=>reject(Error('Поиск regex не запустился: файл regex-worker.js долго не загружается.')),30000);
   worker.onmessage=e=>e.data?.spReady?slow():e.data.error?reject(Error(e.data.error)):resolve(e.data);
   worker.onerror=e=>reject(Error('Не удалось запустить поиск regex. Проверь доступность файла regex-worker.js и настройки безопасности браузера.'));
   worker.postMessage({text,rule,operation});
  });
 }finally{clearTimeout(timer);worker?.terminate();}
}
function htmlWardrobe(text,r){
 const Parser=window?.DOMParser||globalThis.DOMParser;
 if(!Parser)throw Error('HTML-разбор недоступен в этом браузере');
 // Inert parsing: no scripts, frames, resource URLs or event handlers are mounted.
 const inert=text.replace(/<(script|style|iframe|object)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<(?:img|link|embed|source|video|audio)\b[^>]*>/gi,'');
 const doc=new Parser().parseFromString(inert,'text/html');
 const rows=[...doc.body.querySelectorAll(r.rowSelector)],pairs=[];
 function value(row,selector,attribute){const node=selector?row.querySelector(selector):row;return node?(attribute?node.getAttribute(attribute):node.textContent):null;}
 for(const row of rows){const name=value(row,r.nameSelector,r.nameAttribute),outfit=value(row,r.outfitSelector,r.outfitAttribute);if(name?.trim()&&outfit!==null)pairs.push([name,outfit]);}
 if(r.stripSelector)for(const node of doc.body.querySelectorAll(r.stripSelector))node.remove();
 else for(const row of rows)row.remove();
 return {text:doc.body.innerHTML,pairs};
}
// Generated label-based rules are safely parsed as fields, without a blob Worker.
// Arbitrary user-written regex still runs in the bounded Worker.
function labeledRecordPattern(label){
 const escaped=String(label).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return '^[^\\S\\r\\n]*[^\\p{L}\\p{N}\\r\\n]*(?<name>[^|\\r\\n()]+?)(?:\\s*\\([^()\\r\\n]*\\))?\\s*\\|\\s*(?:[^|\\r\\n]*\\|\\s*)*'+escaped+'\\s*[:：]\\s*(?<outfit>[^|\\r\\n]+)';
}
// Apply exactly the same named-field extractor during tests and real generation.
// Block delimiters are user data, never hard-coded to an individual RP extension.
async function scopedRegexWardrobe(text,rule){
 const pairs=[];
 let pos=0;
 let nextText='';
 const left=String(rule.blockStart),right=String(rule.blockEnd);
 if(!left||!right)throw Error('Укажи обе границы общего блока.');
 // Non-HTML delimiters are also supported: [STATE]...[/STATE], etc.
 while(pos<text.length){
  const start=text.indexOf(left,pos);
  if(start<0)break;
  const contentStart=start+left.length;
  const end=text.indexOf(right,contentStart);
  if(end<0)break;
  const inside=text.slice(contentStart,end);
  const pairList=rule.outfitLabel&&rule.pattern===labeledRecordPattern(rule.outfitLabel)
   ?parseLabeledWardrobeRows(inside,rule.outfitLabel)
   :(await regexWardrobe(inside,{rules:[rule]})).pairs;
  if(pairList.length){
   pairs.push(...pairList);
   nextText+=text.slice(pos,start)+' ';
  }else{
   nextText+=text.slice(pos,end+right.length);
  }
  pos=end+right.length;
  if(pairs.length>1000)throw Error('Слишком много записей одежды.');
 }
 return {text:nextText+text.slice(pos),pairs};
}
// A literal start/end rule. The user copies delimiters as they appear in RP;
// no handwritten regex or knowledge of HTML is required.
async function readConfiguredWardrobe(raw,settings,{origin='chat',fallbackName='',requireNames=false}={}){
 let text=String(raw||'');const pairs=[];
 const tag=settings.chatTags||DEFAULT_CHAT_TAGS;
 // Keep both the current and older built-in tags readable. The closed wardrobe
 // container is processed first, then individual tags outside that container.
 // A legacy [OUTFIT:Name] entry must not require a user to rebuild their RP.
 const builtIn = origin==='chat' && settings.keepDefault ? [
  {type:'markers',blockStart:'⟦ГАРДЕРОБ⟧',blockEnd:'⟦/ГАРДЕРОБ⟧',namePrefix:'⟦ОДЕЖДА:',nameSuffix:'⟧',outfitEnd:'',nativeFallback:true},
  {type:'markers',namePrefix:'⟦ОДЕЖДА:',nameSuffix:'⟧',outfitEnd:'',nativeFallback:true},
  {type:'markers',namePrefix:'[OUTFIT:',nameSuffix:']',outfitEnd:'[/OUTFIT]'},
 ] : [];
 const sources=[...builtIn,...(origin==='chat'&&['custom','both'].includes(tag.mode)?[{type:'markers',namePrefix:tag.namePrefix,nameSuffix:tag.nameSuffix,outfitEnd:tag.outfitEnd,blockStart:'',blockEnd:''}]:[]),...settings.sources.filter(r=>r.enabled!==false && (r.type==='bounded' ? (r.where||'chat')===origin : origin==='chat'))];
 for(let i=0;i<sources.length;){
  const r=sources[i++];let found;
  if(r.type==='regex'){const rules=[r];while(i<sources.length&&sources[i].type==='regex')rules.push(sources[i++]);found=await regexWardrobe(text,{rules});}
  else found=r.type==='markers'?markerWardrobe(text,r):r.type==='bounded'?boundedWardrobe(text,r,{fallbackName,requireNames}):r.type==='scopedRegex'?await scopedRegexWardrobe(text,r):htmlWardrobe(text,r);
  for(const [name,outfit] of found.pairs){const who=cleanRpVisualText(name).replace(/\s+/g,' ').trim(),wear=cleanRpVisualText(outfit).replace(/\s+/g,' ').trim();const recorded=normalizeRecordedWardrobe(wear);if(who&&recorded!==null)pairs.push([who,recorded]);}
  text=found.text;
 }
 return {text,pairs};
}
// RP scene length and wardrobe history are independent: a current outfit can
// be established long before the two or five posts used to describe a picture.
function mayContainWardrobe(raw,settings){
 const tag=settings.chatTags||DEFAULT_CHAT_TAGS;
 if(settings.keepDefault && /⟦(?:ОДЕЖДА:|ГАРДЕРОБ⟧)|\[OUTFIT:/i.test(raw))return true;
 if(['custom','both'].includes(tag.mode)&&tag.namePrefix&&raw.includes(tag.namePrefix))return true;
 return settings.sources.some(rule=>rule.enabled!==false&&(
   rule.type==='regex'||rule.type==='html'||rule.type==='bounded'&&mayMatchWardrobeBoundary(raw,rule)||rule.type==='scopedRegex'&&Boolean(rule.blockStart&&raw.includes(rule.blockStart))||
   rule.type==='markers'&&Boolean(rule.namePrefix&&raw.includes(rule.namePrefix)||rule.blockStart&&raw.includes(rule.blockStart))
 ));
}
async function collectConfiguredRp(kind,settings,options=loadGen2Settings(),endIndex=null,{chatOnly=false,translate=false,signal=null}={}){
 const st=SillyTavern.getContext(),history=st.chat||[],recent=[],wardrobe=new Map();
 const count=options.posts[kind];let warning='';
 const last=endIndex===null?history.length-1:Math.min(endIndex,history.length-1);
 // Canonical names (including aliases) are resolved before merging the wardrobe history.
 // This prevents an older entry under a different alias from overriding the latest outfit.
 let libraryNames=[],closetLibrary={};
 try {
  const master=closetLibrary=loadMasterLibrary();
  libraryNames=Object.values({...master.personas,...master.characters}).map(e=>({
   canonical:String(e.name||'').trim(),
   variants:[e.name,e.promptName,...(Array.isArray(e.aliases)?e.aliases:[])].map(x=>String(x||'').normalize('NFKC').toLocaleLowerCase().replace(/ё/g,'е').trim()).filter(Boolean)
  })).filter(e=>e.canonical);
 }catch{}
 const canonicalWardrobeName=name=>{
  const raw=String(name||'').replace(/\s+/g,' ').trim();
  const key=raw.normalize('NFKC').toLocaleLowerCase().replace(/ё/g,'е');
  const exact=libraryNames.filter(e=>e.variants.includes(key));
  if(exact.length===1)return exact[0].canonical;
  // Partial matches are accepted only if they identify exactly one library character.
  const partial=libraryNames.filter(e=>e.variants.some(v=>key.length>=3&&(v.startsWith(key+' ')||key.startsWith(v+' '))));
  return partial.length===1?partial[0].canonical:raw;
 };
 // The tags are still cut out of the scene text, only nobody is dressed by them.
 const tagless=Boolean(getExtension?.()?.ignoresClothesTags?.());
 const insertOutfits=pairs=>{
  if(tagless)return;
  // Most recent RP entry wins, including when the same person uses two aliases.
  // Inside one post, its last complete wardrobe record takes priority.
  const byCharacter=new Map();
  for(const [name,wear] of pairs){
   const canonical=canonicalWardrobeName(name);
   const recorded=normalizeRecordedWardrobe(wear);if(canonical&&recorded!==null)byCharacter.set(canonical,recorded);
  }
  for(const [canonical,wear] of byCharacter)if(!wardrobe.has(canonical))wardrobe.set(canonical,wear);
 };
 let i=last;
 for(;i>=0&&recent.length<count;i--){
  const m=history[i],raw=getCarrierRpText(m,Boolean(options.cleanup.exceptions?.length),i===endIndex);if(!raw)continue;
  let read;
  try{read=await readConfiguredWardrobe(raw,settings);}
  catch(e){warning='Гардероб: '+String(e?.message||e);read={text:stripWardrobeTags(raw),pairs:[]};}
  insertOutfits(read.pairs);
  let text;try{text=await cleanConfiguredRp(read.text,options);}catch(e){if(e?.code==='SP_IMAGEN_REPLACEMENT')throw e;warning='Очистка: '+String(e?.message||e);text=await applyNessReplacements(cleanRpVisualText(read.text),options.cleanup.replacements);}
  if(text)recent.unshift({m,raw,text,index:i});
 }
 // Continue scanning backwards exclusively for wardrobe markers. Never append
 // old posts to the scene or send the older narrative to the director.
 const hasHeavyRules=settings.sources.some(r=>r.enabled!==false&&['regex','html'].includes(r.type));
 // With regex/HTML rules, bound the expensive per-post parsing work.
 const budget=hasHeavyRules?24:240;
 let searched=0;
 for(;!tagless&&i>=0&&searched<budget;i--){
  const raw=getCarrierRpText(history[i]);if(!raw)continue;
  searched++;
  if(!mayContainWardrobe(raw,settings))continue;
  try{insertOutfits((await readConfiguredWardrobe(raw,settings)).pairs);}
  catch(e){warning='Гардероб: '+String(e?.message||e);}
 }
 // Outfits chosen in the photo wardrobe. They are applied last, over the records found in the chat.
 const dress=async()=>{
  const who={library:closetLibrary,everyone:chatOnly,until:last,scene:recent.map(r=>r.text).join('\n')};
  // A failed translation is not a reason to stop: the director translates the words itself, as before.
  if(translate)try{await getExtension?.()?.translateCloset?.(who,signal);}
  catch(e){console.warn('[SP Imagen] wardrobe translation:',e);warning='Гардероб: вещи не перевелись заранее, их переведёт режиссёр. Описание может немного отличаться от картинки к картинке.';}
  try{return getExtension?.()?.dressFromCloset?.(wardrobe,{canonical:canonicalWardrobeName,...who})||[];}
  catch(e){warning='Гардероб: '+String(e?.message||e);return [];}
 };
 // Phone wardrobe is an opt-in snapshot of what is really worn now, never card defaults.
 if(chatOnly)return {closet:await dress(),recent,wardrobe,warning};
 // Facts written in the RP take precedence; card/persona outfit is a fallback.
 insertOutfits(getCardPersonaWardrobe(st,settings));
 // Custom literal boundaries can independently target the current card or persona.
 // Use the exact same wardrobe parser as the chat message rules.
 const hasCardRules=settings.sources.some(r=>r.type==='bounded'&&r.enabled!==false&&['card','persona'].includes(r.where));
 if(hasCardRules){
  const character=st.characters?.[st.characterId],name=String(character?.name||st.name2||'');
  const charText=String(character?.description||character?.data?.description||'');
  let personaText='';
  try{personaText=String(st.substituteParams?.('{{persona}}')||st.personaDescription||'');}catch{}
  if(personaText==='{{persona}}')personaText='';
  const narrator=/^(?:narrator|нарратор|рассказчик)$/iu.test(name);
  for(const [origin,text,fallbackName,requireNames] of [
   ['card',charText,name,narrator],['persona',personaText,String(st.name1||''),false]]){
   if(!text)continue;
   try{
    const parsed=await readConfiguredWardrobe(text,settings,{origin,fallbackName,requireNames});
    insertOutfits(parsed.pairs);
   }catch(e){warning='Гардероб из '+(origin==='card'?'карточки':'персоны')+': '+String(e?.message||e);}
  }
 }

 return {closet:await dress(),recent,wardrobe,warning};
}

// Module: settings
const GEN2_SETTINGS_DEFAULTS={version:1,wardrobe:{version:1,keepDefault:true,sources:[],card:{...DEFAULT_CARD_WARDROBE},persona:{...DEFAULT_PERSONA_WARDROBE}},posts:{snapshot:2,comic:2,story_page:5},cleanup:{serviceTags:true,comments:true,html:true,mawsFooter:true,customPatterns:[],replacements:[]},dialogue:{comicLines:2,comicWords:7,storyLines:3,storyWords:10},aspectRatio:{snapshot:'auto',comic:'auto',story_page:'auto'},previewEnabled:true};
function validateGen2Settings(value){
 const s=JSON.parse(JSON.stringify(value));
 if(s.version!==1)throw Error('Неизвестная версия настроек');
 s.wardrobe=validateWardrobeSettings(s.wardrobe);
 for(const key of ['snapshot','comic','story_page'])if(!Number.isInteger(s.posts?.[key])||s.posts[key]<1||s.posts[key]>20)throw Error('Количество постов: от 1 до 20');
 for(const key of ['serviceTags','comments','html','mawsFooter'])if(typeof s.cleanup?.[key]!=='boolean')throw Error('Неверный переключатель очистки '+key);
 if(!Array.isArray(s.cleanup.customPatterns)||s.cleanup.customPatterns.length>8)throw Error('Разрешено до 8 дополнительных фильтров очистки');
 s.cleanup.replacements??=[];
 if(!Array.isArray(s.cleanup.replacements)||s.cleanup.replacements.length>8)throw Error('Разрешено до 8 правил замены текста');
 s.cleanup.replacements=s.cleanup.replacements.map((r,i)=>{try{return normalizeNessReplacement(r);}catch(e){throw Error('Замена №'+(i+1)+': '+e.message);}});
 s.cleanup.exceptions??=[];
 if(!Array.isArray(s.cleanup.exceptions)||s.cleanup.exceptions.length>8)throw Error('Разрешено до 8 исключений очистки');
 for(const [section,rules]of [['Правило удаления',s.cleanup.customPatterns],['Исключение',s.cleanup.exceptions]])for(const [index,r]of rules.entries()){
  const where=section+' №'+(index+1)+': ';
  if(typeof r.pattern!=='string'||!r.pattern)throw Error(where+'заполни начало и конец метки или удали пустое правило.');
  try{Object.assign(r,normalizeNessRegexRule(r));}catch(e){throw Error(where+String(e.message||e));}
 }
 for(const r of s.cleanup.exceptions){if(typeof (r.label??'')!=='string')throw Error('Подпись исключения должна быть текстом');if(typeof (r.group??'')!=='string'||(r.group&&!/^\d+$|^[A-Za-z_$][\w$]*$/.test(r.group)))throw Error('Группа исключения — номер или имя');}
 s.aspectRatio={...GEN2_SETTINGS_DEFAULTS.aspectRatio,...(s.aspectRatio&&typeof s.aspectRatio==='object'&&!Array.isArray(s.aspectRatio)?s.aspectRatio:{})};
 for(const kind of ['snapshot','comic','story_page'])if(!['auto','1:1','2:3','3:2','9:16'].includes(s.aspectRatio[kind]))throw Error('Неверный формат картинки для '+kind);
 for(const key of ['comicLines','storyLines'])if(!Number.isInteger(s.dialogue?.[key])||s.dialogue[key]<0||s.dialogue[key]>8)throw Error('Количество реплик: от 0 до 8');
 for(const key of ['comicWords','storyWords'])if(!Number.isInteger(s.dialogue?.[key])||s.dialogue[key]<1||s.dialogue[key]>40)throw Error('Длина реплики: от 1 до 40 слов');
 if(typeof s.previewEnabled!=='boolean')throw Error('Неверная настройка просмотра');
 return s;
}
const gen2SettingsWarnings=new WeakMap();
function loadGen2Settings(){
 const st=SillyTavern.getContext(),v=st.chatMetadata?.variables||{},global=st.extensionSettings?.variables?.global?.sp_ness_user_settings_v1;
 const raw=v.sp_imagen_user_settings??global??GEN2_SETTINGS_DEFAULTS;
 const chat=st.chat;
 try{
  const value=typeof raw==='string'?JSON.parse(raw):raw;
  const valid=validateGen2Settings(value);
  if(chat&&typeof chat==='object')gen2SettingsWarnings.delete(chat);
  return valid;
 }catch(error){
  // Do not make the settings window inaccessible because one stale tag/regex is invalid.
  // No stored values are overwritten; save explicitly in the UI to accept this repair.
  let source={};try{source=typeof raw==='string'?JSON.parse(raw):raw||{};}catch{}
  const cloned=JSON.parse(JSON.stringify(GEN2_SETTINGS_DEFAULTS));
  for(const key of Object.keys(cloned.posts))if(Number.isInteger(source.posts?.[key])&&source.posts[key]>=1&&source.posts[key]<=20)cloned.posts[key]=source.posts[key];
  for(const key of Object.keys(cloned.dialogue)){
   const n=source.dialogue?.[key],min=key.endsWith('Lines')?0:1,max=key.endsWith('Lines')?8:40;
   if(Number.isInteger(n)&&n>=min&&n<=max)cloned.dialogue[key]=n;
  }
  for(const kind of ['snapshot','comic','story_page'])if(['auto','1:1','2:3','3:2','9:16'].includes(source.aspectRatio?.[kind]))cloned.aspectRatio[kind]=source.aspectRatio[kind];
   for(const key of ['serviceTags','comments','html','mawsFooter'])if(typeof source.cleanup?.[key]==='boolean')cloned.cleanup[key]=source.cleanup[key];
  cloned.cleanup.exceptions??=[];
  for(const rule of (Array.isArray(source.cleanup?.replacements)?source.cleanup.replacements:[]).slice(0,8)){try{cloned.cleanup.replacements.push(normalizeNessReplacement(rule));}catch{}}
  for(const kind of ['customPatterns','exceptions']){
   const list=Array.isArray(source.cleanup?.[kind])?source.cleanup[kind]:[];
   for(const rule of list.slice(0,8)){
    try{
     const fixed=normalizeNessRegexRule(rule);
     if(kind==='exceptions' && (typeof fixed.label!=='string'&&fixed.label!==undefined || typeof fixed.group!=='string'&&fixed.group!==undefined))continue;
     cloned.cleanup[kind].push(fixed);
    }catch{}
   }
  }
  const w=source.wardrobe;
  if(w&&typeof w==='object'&&!Array.isArray(w)){
   const candidate={...cloned.wardrobe,...w,sources:[]};
   const rules=Array.isArray(w.sources)?w.sources:[];
   for(const rule of rules.slice(0,8)){
    try{
     validateWardrobeSettings({...candidate,sources:[rule]});
     candidate.sources.push(rule);
    }catch{}
   }
   try{cloned.wardrobe=validateWardrobeSettings(candidate);}catch{}
  }
  if(typeof source.previewEnabled==='boolean')cloned.previewEnabled=source.previewEnabled;
  let repaired;
  try{repaired=validateGen2Settings(cloned);}catch{repaired=validateGen2Settings(GEN2_SETTINGS_DEFAULTS);}
  if(chat&&typeof chat==='object')gen2SettingsWarnings.set(chat,'Некоторые старые настройки несовместимы: '+String(error?.message||error)+'. Показаны безопасные рабочие значения. Исходные настройки сохранены, пока ты не нажмёшь «Сохранить».');
  return repaired;
 }
}
async function saveGen2Settings(settings,scope){
 const s=validateGen2Settings(settings),st=SillyTavern.getContext(),v=st.chatMetadata.variables||={};
 const previous=v.sp_imagen_user_settings,previousSkip=v.sp_imagen_skip_prompt_preview;
 st.extensionSettings.variables||={};st.extensionSettings.variables.global||={};
 const global=st.extensionSettings.variables.global,oldGlobal=global.sp_ness_user_settings_v1;
 try{
  if(scope==='global'){if(typeof st.saveSettingsDebounced!=='function')throw Error('Общие настройки недоступны');global.sp_ness_user_settings_v1=JSON.stringify(s);delete v.sp_imagen_user_settings;}
  else v.sp_imagen_user_settings=s;
  v.sp_imagen_skip_prompt_preview=!s.previewEnabled;
  if(typeof st.saveMetadata==='function')await st.saveMetadata();
  if(scope==='global')await st.saveSettingsDebounced();
 }catch(e){
  if(previous===undefined)delete v.sp_imagen_user_settings;else v.sp_imagen_user_settings=previous;
  if(previousSkip===undefined)delete v.sp_imagen_skip_prompt_preview;else v.sp_imagen_skip_prompt_preview=previousSkip;
  if(oldGlobal===undefined)delete global.sp_ness_user_settings_v1;else global.sp_ness_user_settings_v1=oldGlobal;
  throw e;
 }
 return s;
}
function formatNessPreservedText(item){
 const plain=cleanRpVisualText(String(item.content).replace(/<!--[\s\S]*?-->/g,m=>m.slice(4,-3)).replace(/<[^>]*>/g,' ').replace(/⟦[^⟧:]+:([^⟧]*)⟧/g,'$1').replace(/⟦[^⟧]*⟧/g,'').replace(/\[[A-Z][A-Z0-9_]*:([^\]]*)\]/g,'$1').replace(/\[\/?[A-Z][A-Z0-9_]*\]/g,''),{serviceTags:false,comments:false,html:true,mawsFooter:false}).trim();
 return plain?(item.label?item.label+': ':'')+plain:'';
}
async function cleanConfiguredRp(value,settings=loadGen2Settings()){
 let text=String(value||'');
 const exceptions=settings.cleanup.exceptions||[],patterns=settings.cleanup.customPatterns;
 const protectedText=exceptions.length||patterns.length?await regexWardrobe(text,{exceptions,patterns},'process'):null;
 if(protectedText)text=protectedText.text;
 text=cleanRpVisualText(text,settings.cleanup);
 // With the service tags kept, the player wants to see the blocks as they are.
 if(settings.cleanup.serviceTags)text=shortenHudScene(text,SillyTavern.getContext());
 for(const item of protectedText?.items||[]){
  // Exceptions retain readable content, never executable HTML or presentation code.
  const output=formatNessPreservedText(item);
  if(text.includes(item.token))text=text.split(item.token).join(output);else if(output)text+='\n'+output;
 }
 return await applyNessReplacements(text.replace(/\n{3,}/g,'\n\n').trim(),settings.cleanup.replacements);
}
function formatConfiguredPosts(recent){
 const st=SillyTavern.getContext();
 return recent.map((x,i)=>'ПОСТ '+(i+1)+', '+(x.m.is_user?st.name1:x.m.name||st.name2)+':\n'+x.text).join('\n\n-----\n\n');
}
function configuredDirectorPrompt(prompt,kind,settings,useDialogueSettings=true){
 let p=String(prompt);
 const count=settings.posts[kind];
 // Only substitute the explicit source-reading number. RP history is already cropped by collectConfiguredRp.
 p=p.replace(/last (?:TWO|FIVE|\d+) (?:real )?RP posts/gi,'last '+count+' RP posts');
 if(useDialogueSettings&&(kind==='comic'||kind==='story_page')){
  const lines=kind==='comic'?settings.dialogue.comicLines:settings.dialogue.storyLines;
  const words=kind==='comic'?settings.dialogue.comicWords:settings.dialogue.storyWords;
  const previous=p;
  p=p.replace(/Select zero to (?:two|three|\d+) genuinely relevant Russian lines, each at most (?:seven|ten|\d+) words/i,
   'Select zero to '+lines+' genuinely relevant Russian lines, each at most '+words+' words');
  // If a custom director has no recognized sentence, pass numbers once, never a second long policy.
  if(p===previous) p+='\n\nACTIVE PAGE LIMITS: at most '+lines+' complete Russian spoken lines on the whole page, up to '+words+' words per line. The final Text: block repeats only those same selected lines.';
 }
 return p;
}



// Module: field_help


function nessFieldHelp(title){const key=String(title).replace(/^[^\p{L}\p{N}]+/u,'').trim();return NESS_FIELD_HELP[NESS_HELP_LABELS[key]||key]||'Поле сохраняется вместе с этой записью. Укажи данные по его названию; если оно необязательное, его можно оставить пустым.';}

// Module: ui_popovers
let nessOpenTip=null;
function closeNessTooltip(){if(nessOpenTip){const close=nessOpenTip;nessOpenTip=null;close();}}
function positionNessPopover(node,anchor,below=false){
 const vp=window.visualViewport,left=vp?.offsetLeft||0,top=vp?.offsetTop||0,width=vp?.width||window.innerWidth,height=vp?.height||window.innerHeight;
 const a=anchor.getBoundingClientRect(),margin=12;
 node.style.maxWidth=Math.min(node.className==='ness-tooltip'?290:360,Math.max(0,width-margin*2))+'px';node.style.maxHeight=Math.max(80,height-margin*2)+'px';
 const b=node.getBoundingClientRect();let x=Math.min(Math.max(left+margin,a.right-b.width),left+width-b.width-margin);
 let y=below?a.bottom+8:a.top-b.height-8;
 if(y<top+margin)y=a.bottom+8;if(y+b.height>top+height-margin)y=Math.max(top+margin,a.top-b.height-8);
 node.style.left=x+'px';node.style.top=y+'px';
}
function bindNessTooltip(D,anchor,text,{hover=true,onToggle=()=>{},id=''}={}){
 let popup=null,timer=null;
 function cancelHide(){if(timer!==null){clearTimeout(timer);timer=null;}}
 function hide(){cancelHide();if(!popup)return;popup.remove();popup=null;D.removeEventListener('pointerdown',outside,true);D.removeEventListener('scroll',scroll,true);onToggle(false);if(nessOpenTip===hide)nessOpenTip=null;}
 function outside(e){if(!anchor.contains(e.target)&&!popup?.contains(e.target))hide();}
 function scroll(e){if(e.target!==popup)hide();}
 function later(){cancelHide();timer=setTimeout(hide,100);}
 function show(){
  cancelHide();if(popup?.isConnected)return popup;closeNessTooltip();
  popup=D.createElement('div');popup.className='ness-tooltip';if(id)popup.id=id;popup.setAttribute('role','tooltip');popup.textContent=text.replace(/([.!?])\s+(?=[А-ЯЁ«])/gu,'$1\n');applyNessTheme(popup,loadNessTheme());
  (D.querySelector('#sp-imagen-review-overlay')||D.body).appendChild(popup);positionNessPopover(popup,anchor);
  popup.onmouseenter=cancelHide;popup.onmouseleave=later;D.addEventListener('pointerdown',outside,true);D.addEventListener('scroll',scroll,true);nessOpenTip=hide;onToggle(true);return popup;
 }
 // Only a real mouse and the keyboard: an iPhone takes the first tap for "hover" and swallows it when a hint appears.
 if(hover){
  const byMouse=run=>e=>{if(e.pointerType==='mouse')run();};
  anchor.onpointerenter=byMouse(show);anchor.onpointerleave=byMouse(later);
  anchor.onfocus=()=>{if(!anchor.matches||anchor.matches(':focus-visible'))show();};anchor.onblur=later;
 }
 return {show,hide,later,cancelHide,toggle(){if(popup?.isConnected)hide();else show();},get body(){return popup;}};
}

// Module: ui_theme


let nessCloseTheme=null;
function closeNessTheme(){if(nessCloseTheme){const close=nessCloseTheme;nessCloseTheme=null;close();}}
function openNessTheme(D,panel,anchor){
 if(nessCloseTheme){closeNessTheme();return;}closeNessTooltip();
 const ui=createUiKit(D),original=loadNessTheme(),draft={...(original || activeNessThemeForEditor(D))};let useChatTheme=!original;const popup=ui.el('div',undefined,panel,'ness-theme-popover');popup.setAttribute('role','dialog');popup.setAttribute('aria-label','Палитра интерфейса');
 ui.el('strong','Палитра интерфейса',popup);ui.note(popup,'8 цветов для всех окон. Остальные оттенки связаны с ними.');
 const grid=ui.el('div',undefined,popup,'ness-theme-grid'),inputs={};
 for(const key of Object.keys(draft)){const label=ui.el('label',undefined,grid,'ness-theme-color');ui.el('span',NESS_THEME_LABELS[key],label);const input=ui.input(draft[key],'color');label.appendChild(input);inputs[key]=input;input.oninput=()=>{useChatTheme=false;draft[key]=input.value;applyNessTheme(panel,draft);};}
 const message=ui.note(popup,''),actions=ui.row(popup);let saving=false,finished=false;
 const setSaving=value=>{saving=value;for(const node of [...popup.querySelectorAll('input'),...popup.querySelectorAll('button')])node.disabled=value;};
 function outside(e){if(!popup.contains(e.target)&&!anchor.contains(e.target))finish(false);}
 function finish(saved,force=false){if(finished||saving&&!force)return;finished=true;if(!saved)applyNessTheme(panel,original);D.removeEventListener('pointerdown',outside,true);popup.remove();if(nessCloseTheme===ownClose)nessCloseTheme=null;}
 ui.button('Как в теме чата',actions,()=>{useChatTheme=true;Object.assign(draft,activeNessThemeForEditor(D));for(const key of Object.keys(inputs))inputs[key].value=draft[key];applyNessTheme(panel,null);},'quiet');
 ui.button('Применить',actions,async()=>{if(saving||finished)return;setSaving(true);let global,previous,previousMode;try{({global}=themeSettingsLocation());previous=global[NESS_CUSTOM_THEME_KEY];previousMode=global[NESS_THEME_MODE_KEY];if(useChatTheme){delete global[NESS_CUSTOM_THEME_KEY];global[NESS_THEME_MODE_KEY]='auto';}else{global[NESS_CUSTOM_THEME_KEY]=JSON.stringify(normalizeNessTheme(draft));global[NESS_THEME_MODE_KEY]='custom';}await SillyTavern.getContext().saveSettingsDebounced();saving=false;finish(true);}catch(e){if(global){if(previous===undefined)delete global[NESS_CUSTOM_THEME_KEY];else global[NESS_CUSTOM_THEME_KEY]=previous;if(previousMode===undefined)delete global[NESS_THEME_MODE_KEY];else global[NESS_THEME_MODE_KEY]=previousMode;}if(!finished){message.textContent=e.message;setSaving(false);}}},'primary');
 ui.button('×',actions,()=>finish(false),'icon quiet').setAttribute('aria-label','Закрыть палитру');
 const ownClose=()=>finish(false,true);D.addEventListener('pointerdown',outside,true);nessCloseTheme=ownClose;positionNessPopover(popup,anchor,true);
}
function createNessHeader(D,panel,title,subtitle,badgeText){
 return createDialogHeader(D,panel,title,subtitle,badgeText,createUiKit(D),openNessTheme);
}

// Module: ui_components
// Shared visual primitives. Data and generation logic do not live in this module.
let nessHelpSequence=0;
function createUiKit(D){
 const el=(tag,text,parent,classes='')=>{const e=D.createElement(tag);if(text!==undefined)e.textContent=text;if(classes)e.className=classes;if(parent)parent.appendChild(e);return e;};
 const clear=node=>{while(node.firstChild)node.removeChild(node.firstChild);};
 const input=(value='',type='text')=>{const e=el('input',undefined,undefined,'ness-input');e.type=type;e.value=String(value??'');return e;};
 const area=value=>{const e=el('textarea',undefined,undefined,'ness-input ness-area');e.value=String(value??'');e.spellcheck=false;return e;};
 const help=(parent,title,target)=>{
  const toggle=addFieldHelp(parent,title,nessFieldHelp(title));
  if(target)target.setAttribute('data-spi-help-title',title);
  return {toggle};
 };
 const tip=(target,text)=>bindNessTooltip(D,target,text);
 const field=(parent,title,e,helpTitle=title)=>{const label=el('label',undefined,parent,'ness-field');el('span',title,label,'ness-label');label.appendChild(e);help(label,helpTitle,e);return e;};
 const button=(title,parent,handler,variant='')=>{const classes=variant.split(/\s+/).filter(Boolean).map(v=>v.startsWith('ness-')?v:'ness-'+v).join(' ');const e=el('button',title,parent,'ness-button'+(classes?' '+classes:''));e.type='button';if(handler)e.onclick=handler;return e;};
 const choice=(options,value)=>{const e=el('select',undefined,undefined,'ness-input');for(const [key,title] of options){const o=el('option',title,e);o.value=key;}e.value=value;return e;};
 const checkbox=(parent,title,checked)=>{const label=el('label',undefined,parent,'ness-check-label'),e=input('','checkbox');e.checked=Boolean(checked);label.append(e,el('span',title));help(label,title,e);return e;};
 const section=(parent,title,open=false)=>{const e=el('details',undefined,parent,'ness-section');e.open=open;el('summary',title,e);return e;};
 const row=parent=>el('div',undefined,parent,'ness-row');
 const note=(parent,text)=>el('p',text,parent,'ness-note');
 return {el,clear,input,area,field,button,choice,checkbox,section,row,note,help,tip};
}

function createNessTabs(ui,parent,label){
 const {el,button}=ui,bar=el('div',undefined,parent,'ness-tab-strip'),tabs=[];
 bar.setAttribute('role','tablist');bar.setAttribute('aria-label',label);
 const viewport=el('div',undefined,parent,'ness-tab-viewport');
 function select(index,focus=false){
  for(const [i,{tab,content}] of tabs.entries()){
   const active=i===index;
   tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;content.hidden=!active;
  }
  if(focus)tabs[index].tab.focus();
 }
 return {add(title){
  const index=tabs.length,id='ness-tab-'+(++nessHelpSequence);
  const tab=button(title,bar,()=>select(index),'ness-tab');tab.id=id;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',id+'-panel');
  const content=el('div',undefined,viewport,'ness-tab-content');content.id=id+'-panel';content.setAttribute('role','tabpanel');content.setAttribute('aria-labelledby',id);content.tabIndex=0;
  tabs.push({tab,content});
  tab.setAttribute('aria-selected',String(index===0));tab.tabIndex=index===0?0:-1;content.hidden=index!==0;
  tab.onkeydown=event=>{
   const next={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
   if(next===undefined)return;
   event.preventDefault();select(next,true);
  };
  return content;
 }};
}

// Module: ui_styles


// Module: ui_child_dialog
// One lifecycle for child dialogs in Settings: focus, inert background, dismissal and cleanup.
function createNessChildDialog(D,panel,{title,marker,onClose=()=>{}}){
 if(panel.querySelector('[data-ness-child-dialog]'))throw Error('Сначала закрой открытое дополнительное окно.');
 const ui=createUiKit(D),{el,button}=ui;closeNessTooltip();closeNessTheme();const previous=D.activeElement;
 const shade=el('div',undefined,panel,'ness-child-shade');shade.setAttribute('data-ness-child-dialog','');if(marker)shade.setAttribute(marker,'');
 const box=el('div',undefined,shade,'ness-child');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label',title);
 const siblings=[...panel.children].filter(e=>e!==shade).map(e=>[e,e.inert]);for(const [e]of siblings)e.inert=true;
 const head=el('div',undefined,box,'ness-child-head');el('h4',title,head);
 const minimize=button('−',head,undefined,'icon quiet');minimize.setAttribute('aria-label','Свернуть: '+title);
 const close=button('×',head,undefined,'icon quiet');close.setAttribute('aria-label','Закрыть: '+title);
 const body=el('div',undefined,box,'ness-child-body'),actions=el('div',undefined,box,'ness-child-actions');let closed=false;
 minimize.onclick=()=>{
  if(closed)return;
  const collapsed=shade.dataset.minimized==='true';
  if(collapsed)delete shade.dataset.minimized;else shade.dataset.minimized='true';
  box.setAttribute('aria-modal',collapsed?'true':'false');
  for(const [e,inert]of siblings)e.inert=collapsed?true:inert;
  minimize.textContent=collapsed?'−':'□';
  minimize.setAttribute('aria-label',(collapsed?'Свернуть: ':'Развернуть: ')+title);
  minimize.focus();
 };
 function finish(){if(closed)return;closed=true;closeNessTooltip();D.removeEventListener('keydown',key,true);for(const [e,inert]of siblings)e.inert=inert;shade.remove();previous?.focus?.();onClose();}
 const key=e=>{if(document.querySelector('.spi-guide-explain-overlay'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish();}else if(e.key==='Tab'){const nodes=[...box.querySelectorAll('button,input,textarea,select,summary')].filter(n=>!n.disabled&&!n.hidden&&n.getClientRects?.().length);if(!nodes.length)return;const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&D.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&D.activeElement===last){e.preventDefault();first.focus();}}};
 D.addEventListener('keydown',key,true);close.onclick=finish;shade.onclick=e=>{if(e.target===shade)finish();};close.focus();
 return {...ui,shade,box,body,actions,finish,get closed(){return closed;}};
}

// Module: settings_transfer
const NESS_SETTINGS_PROFILE_FORMAT='ness-images-settings';
function makeNessSettingsProfile(value){
 const settings=validateGen2Settings(value);
 return {format:NESS_SETTINGS_PROFILE_FORMAT,version:1,settings};
}
function readNessSettingsProfile(text){
 if(typeof text!=='string')throw Error('Нужен JSON настроек, а не весь профиль Images.');
 let value;try{value=JSON.parse(text.replace(/^\uFEFF/,'').trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i,'$1'));}catch{throw Error('Не получилось прочитать JSON. Вставь весь ответ ИИ, начиная с { и заканчивая }, или выбери файл настроек.');}
 const object=(v,path)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('В настройках не найден раздел «'+path+'». Попроси ИИ вернуть полный профиль.');return v;};
 const keys=(v,allowed,path)=>{object(v,path);const extra=Object.keys(v).find(k=>!allowed.includes(k));if(extra)throw Error('В разделе «'+path+'» найдено незнакомое поле «'+extra+'». Нужен файл настроек, а не профиль расширения.');};
 object(value,'профиль');let settings=value;
 if(Object.hasOwn(value,'format')){if(value.format!==NESS_SETTINGS_PROFILE_FORMAT||value.version!==1)throw Error('Это другой тип или версия профиля. Выбери JSON, выгруженный кнопкой «Экспорт настроек».');keys(value,['format','version','settings'],'профиль');settings=value.settings;}
 keys(settings,['version','wardrobe','posts','cleanup','dialogue','aspectRatio','previewEnabled'],'настройки');
 keys(settings.wardrobe,['version','keepDefault','chatTags','sources','card','persona'],'одежда');if(settings.wardrobe.chatTags)keys(settings.wardrobe.chatTags,['mode','namePrefix','nameSuffix','outfitEnd'],'метки одежды в чате');keys(settings.posts,['snapshot','comic','story_page'],'последние посты');keys(settings.cleanup,['serviceTags','comments','html','mawsFooter','customPatterns','exceptions','replacements'],'очистка');keys(settings.dialogue,['comicLines','comicWords','storyLines','storyWords'],'текст на картинке');if(settings.aspectRatio!==undefined)keys(settings.aspectRatio,['snapshot','comic','story_page'],'формат изображения');
 if(Array.isArray(settings.wardrobe.sources))for(const r of settings.wardrobe.sources){object(r,'источник одежды');keys(r,['type','enabled',...(r.type==='bounded'?['start','end','syntax','where']:Object.keys(WARDROBE_RULE_DEFAULTS[r.type]||{}))],'источник одежды');}
 if(Array.isArray(settings.cleanup.customPatterns))for(const r of settings.cleanup.customPatterns)keys(r,['pattern','flags','uiBounds'],'правило удаления');
 if(Array.isArray(settings.cleanup.exceptions))for(const r of settings.cleanup.exceptions)keys(r,['pattern','flags','group','label','uiBounds'],'исключение');
 if(Array.isArray(settings.cleanup.replacements))for(const r of settings.cleanup.replacements)keys(r,['mode','pattern','flags','replacement','enabled'],'замена текста');
 return validateGen2Settings(settings);
}
function nessSettingsSummary(settings){
 return 'Формат: во вкладке «Стили» настроек NovelAI.\nОдежда: '+settings.wardrobe.sources.length+' своих правил. Удаление вставок: '+settings.cleanup.customPatterns.length+'. Исключения: '+(settings.cleanup.exceptions?.length||0)+'. Замены: '+(settings.cleanup.replacements?.length||0)+'.\nПостов: Snapshot — '+settings.posts.snapshot+', Comic — '+settings.posts.comic+', Story Page — '+settings.posts.story_page+'.\nПроверка задания перед генерацией: '+(settings.previewEnabled?'включена':'выключена')+'.';
}
function makeNessSettingsAiInstruction(profile){
 return codePrompt('settings_export_assistant').replaceAll('{{currentProfile}}',JSON.stringify(profile,null,2))+'\n\nДополнение к схеме cleanup: разрешено поле replacements (до 8 правил). Каждое правило: {mode:"literal" или "regex",pattern:"",flags:"gu",replacement:"",enabled:true}. literal ищет все точные совпадения; regex использует JS-подстановки ($1, $<name>, $&) и указанные флаги, без g заменяет только первое совпадение. Сохраняй пробелы и переносы строк в pattern/replacement дословно. Пустая замена удаляет совпадение. Правила применяются сверху вниз после очистки и исключений. Не удаляй существующие правила без просьбы пользователя.';
}
function openNessSettingsTransfer(D,panel,{mode,profile,onApply,isCurrent=()=>true,onClose=()=>{}}){
 const dialog=createNessChildDialog(D,panel,{title:mode==='export'?'Экспорт настроек':'Импорт настроек',marker:'data-settings-transfer',onClose});
 const {el,field,input,area,button,body,actions,finish}=dialog;let revision=0;
 const guide=dialog.section(body,'? Как пользоваться?');el('div',nessFieldHelp('Перенос настроек: инструкция'),guide,'ness-coder-faq');
 const message=el('p','',body,'ness-status');message.setAttribute('role','status');
 if(mode==='export'){
  dialog.note(body,'В файл попадут текущие значения окна, включая несохранённые правки.');
  el('div',nessSettingsSummary(profile.settings),body,'ness-coder-faq');
  const ai=el('div',undefined,body,'ness-transfer-ai');el('h4','Настроить с ИИ — 4 шага',ai);el('div','1. Скопируй инструкцию кнопкой ниже.\n2. Вставь в ИИ + добавь пожелания и 2 полных поста.\n3. Ответ ИИ → «Импорт настроек».\n4. Проверить → Загрузить → Сохранить.',ai,'ness-coder-faq');
  const copy=button('Скопировать инструкцию для ИИ',ai),manual=field(ai,'Инструкция для копирования',area(makeNessSettingsAiInstruction(profile)));manual.readOnly=true;manual.parentNode.hidden=true;
  copy.onclick=async()=>{if(dialog.closed)return;copy.disabled=true;try{if(!window.navigator?.clipboard?.writeText)throw Error('manual');await window.navigator.clipboard.writeText(manual.value);if(!dialog.closed)message.textContent='Инструкция скопирована. Вставь её в ИИ, добавь пожелания и два поста.';}catch{if(!dialog.closed){manual.parentNode.hidden=false;manual.focus();manual.select?.();message.textContent='Автокопирование недоступно. Скопируй инструкцию из открывшегося поля.';}}finally{if(!dialog.closed)copy.disabled=false;}};
  const download=button('Скачать JSON настроек',actions,undefined,'primary');
  download.onclick=()=>{if(dialog.closed)return;try{const url=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='SP_IMAGEN_settings.json';D.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message.textContent='Файл подготовлен для скачивания. Инструкцию для ИИ можно скопировать отдельно.';}catch(e){message.textContent='Не удалось скачать файл: '+String(e.message||e);}};
 }else{
  dialog.note(body,'Выбери файл настроек или вставь ответ ИИ. Сначала покажем, что загрузится; изменения начнут действовать только после сохранения в основном окне.');
  const upload=input('','file');upload.accept='.json,application/json';upload.hidden=true;upload.setAttribute('data-settings-file','');body.appendChild(upload);const choose=button('Выбрать файл .json',body,()=>upload.click());
  const text=field(body,'Или вставь ответ ИИ целиком',area(''));text.setAttribute('data-settings-import-text','');text.placeholder='Весь JSON: от первой { до последней }';
  const check=button('Проверить настройки',body),summary=el('div','',body,'ness-coder-preview');summary.hidden=true;const apply=button('Загрузить в настройки',actions,undefined,'primary');apply.disabled=true;let checked=null;
  function reset(){revision++;checked=null;summary.hidden=true;apply.disabled=true;message.textContent='';}text.oninput=reset;
  upload.onchange=async()=>{const file=upload.files?.[0];if(!file)return;reset();const ownRevision=revision;choose.disabled=true;try{const content=await file.text();if(dialog.closed||revision!==ownRevision)return;text.value=content;message.textContent='Файл загружен. Нажми «Проверить настройки».';}catch(e){if(!dialog.closed&&revision===ownRevision)message.textContent=String(e.message||e);}finally{if(!dialog.closed){choose.disabled=false;upload.value='';}}};
  check.onclick=()=>{if(dialog.closed)return;reset();try{checked=readNessSettingsProfile(text.value);summary.textContent='Будет загружено:\n'+nessSettingsSummary(checked)+'\nЗаменит значения только в открытом окне. Затем проверь их и нажми «Сохранить настройки».';summary.hidden=false;apply.disabled=false;message.textContent='Формат настроек подходит. Правила поиска будут применяться при генерации.';}catch(e){message.textContent=String(e.message||e);}};
  apply.onclick=()=>{if(dialog.closed||!checked)return;try{if(!isCurrent())throw Error('Чат изменился. Закрой это окно и открой настройки в нужном чате.');onApply(checked);finish();}catch(e){message.textContent=String(e.message||e);}};
 }
 return finish;
}

const SETTINGS_SIGNS={'Количество постов':'scene','Текст на картинке':'talk','Источники одежды':'wear','Очистка постов':'hide','Точные правила поиска':'rules'};
function createGen2SettingsPanel(D,initial,skipPreview,onDirty=()=>{}){
 const ui=createUiKit(D),{el,input,area,field,checkbox,choice,clear}=ui,root=el('div');root.className='ness-settings-form';root.oninput=onDirty;root.onchange=onDirty;
 const top=el('div',undefined,root,'ness-settings-top'),scope=field(top,'Где сохранить?',choice([['chat','Только этот чат'],['global','Все чаты']],'chat'));
 const intro=el('div',undefined,root,'ness-settings-intro');
 el('h4','Основные настройки',intro);
 el('p','Открывай только то, что хочешь изменить.',intro);
 const grid=el('div',undefined,root,'ness-settings-grid'),left=el('div',undefined,grid,'ness-settings-column'),right=el('div',undefined,grid,'ness-settings-column');
 // Sections start collapsed. Concise descriptions live in their headers; detailed help is on demand.
 const summaries={
  'Количество постов':'Сколько сообщений учитывать для каждого вида картинки',
   'Формат изображения':'Авто или фиксированное соотношение сторон отдельно для Snapshot, Comic и Story Page',
  'Текст на картинке':'Сколько реплик брать в комикс и на страницу истории',
  'Предварительный просмотр промпта':'Посмотреть и при необходимости поправить задание',
  'Источники одежды':'Где искать одежду персонажей',
  'Очистка постов':'Какие служебные записи скрыть от режиссёра',
  'Точные правила поиска':'Свои форматы, правила удаления и исключения',
 };
 const section=(parent,label,help,open=false)=>{
  const mark=SETTINGS_SIGNS[help],box=ui.section(parent,label,open),summary=box.firstElementChild,description=summaries[help];
  if(description){box.classList.add('ness-settings-card');summary.textContent='';if(mark)el('span',undefined,summary,'ness-settings-sign').appendChild(glyph(mark,22));el('span',label,summary,'ness-settings-card-title');el('span',description,summary,'ness-settings-card-desc');}
  ui.help(summary,help||label);return box;
 },message=ui.note(root,'');
 const advanced=section(root,'Свои правила','Точные правила поиска',false);
 el('p','Заполняй только метки, которые видишь в своих постах. Все остальные настройки работают автоматически.',advanced,'ness-settings-mini-note');
 const wardrobe=section(right,'Откуда брать одежду','Источники одежды');
 el('p','Готовые метки можно включить здесь. Свои записи настраиваются ниже: выбери источник и скопируй две границы прямо из текста.',wardrobe,'ness-settings-lead');
 function copySample(sample){try{const action=navigator.clipboard?.writeText?.(sample);if(!action)throw Error('no clipboard');Promise.resolve(action).then(()=>message.textContent='Пример скопирован.').catch(()=>message.textContent='Выдели пример вручную.');}catch{message.textContent='Выдели пример вручную.';}}
 const chatOptions=initial.wardrobe.chatTags||DEFAULT_CHAT_TAGS;
 const chatMode=field(wardrobe,'Готовые метки из сообщений',choice([['default','Да, искать готовые метки'],['custom','Только ранее настроенные метки'],['both','Готовые и ранее настроенные'],['off','Нет, только мои правила ниже']],chatOptions.mode),'Метки одежды в чате');
 chatMode.setAttribute('data-setting','wardrobe.chatTags.mode');
 const chatTagFields={},customChat=el('div',undefined,wardrobe,'ness-source-step');
 for(const [key,label]of [['namePrefix','До имени'],['nameSuffix','После имени'],['outfitEnd','После одежды']])chatTagFields[key]=field(customChat,label,input(chatOptions[key]),'Своя метка одежды: '+label);
 const refreshChat=()=>{customChat.hidden=!['custom','both'].includes(chatMode.value);};chatMode.addEventListener('change',refreshChat);refreshChat();
 const examples=el('div',undefined,wardrobe,'ness-rule-explain');
 el('strong','Примеры готовых записей',examples);
 el('pre','HTML: <infoblock> … </infoblock>\nЗапись с regex-символами: [LOOK:Джи]синяя рубашка[/LOOK]\nДругие метки: ⟦ГАРДЕРОБ⟧ … ⟦/ГАРДЕРОБ⟧',examples,'ness-wardrobe-example');
 el('p','В начале и конце скопируй символы буквально из своего поста. Например, если видишь <infoblock>…</infoblock>, впиши <infoblock> и </infoblock>. Имя и одежда должны быть внутри записи.',examples,'ness-step-desc');
 const cardControls={};
 for(const [key,title,description]of [
  ['card','Карточка персонажа','Из поля «Описание» активной карточки. В карточке-нарраторе пиши имя перед одеждой каждого героя.'],
  ['persona','Описание персоны','Из описания выбранной персоны SillyTavern.']]){
  const wrap=el('div',undefined,wardrobe,'ness-source-step'),opts=initial.wardrobe[key];
  el('strong',title,wrap,'ness-step-title');el('p',description,wrap,'ness-step-desc');
  cardControls[key]={enabled:checkbox(wrap,'Читать одежду отсюда',opts.enabled)};
  const fields=el('div',undefined,wrap,'ness-rule-fields');
  cardControls[key].start=field(fields,'Начало блока',input(opts.start),'Начальная метка');
  cardControls[key].end=field(fields,'Конец блока',input(opts.end),'Конечная метка');
  const ex=el('pre',key==='card'?opts.start+'\nДжи | Одежда: blue sweater\nКишибе | Одежда: grey shirt\n'+opts.end:opts.start+'\nblue sweater\n'+opts.end,wrap,'ness-wardrobe-example');
  const draw=()=>{ex.textContent=key==='card'?cardControls[key].start.value+'\nДжи | Одежда: blue sweater\nКишибе | Одежда: grey shirt\n'+cardControls[key].end.value:cardControls[key].start.value+'\nblue sweater\n'+cardControls[key].end.value;};
  cardControls[key].start.addEventListener('input',draw);cardControls[key].end.addEventListener('input',draw);
  const update=()=>{fields.hidden=!cardControls[key].enabled.checked;ex.hidden=fields.hidden;};cardControls[key].enabled.addEventListener('change',update);update();
 }
 const customSources=section(advanced,'👕 Свои метки одежды','Свои форматы одежды',false),sources=el('div',undefined,customSources),sourceRows=[];
 el('p','Выбери пример, укажи источник и вставь свои метки. {{имя}} обозначает любое имя персонажа. Если закрывающей метки нет, оставь конец пустым — одежда читается до конца строки.',customSources,'ness-settings-lead');
 const exampleTypes=[
  ['line','Одна строка (без закрывающей метки)'],
  ['markers','Метки со скобками'],
  ['html','HTML-запись'],
  ['block','Общий блок с несколькими персонажами']
 ];
 const tagExamples={
  line:['Одежда_{{имя}}:',''],
  markers:['[LOOK:{{имя}}]','[/LOOK]'],
  html:['<look name="{{имя}}">','</look>'],
  block:['<infoblock>','</infoblock>']
 };
 const whereOptions=[['chat','Ролевые сообщения'],['card','Карточка персонажа'],['persona','Описание персоны']];
 function addSource(value={type:'bounded',enabled:true,start:'Одежда_{{имя}}:',end:'',syntax:'line',where:'chat'}){
  if(sourceRows.length>=8){message.textContent='Максимум 8 своих правил одежды.';return;}
  const isLegacy=value.type!=='bounded';
  const row=el('div',undefined,sources,'ness-friendly-rule');el('strong',isLegacy?'Сохранённое правило':'Правило одежды',row,'ness-step-title');
  const enabled=checkbox(row,'Искать по этому правилу',value.enabled!==false);
  const syntax=field(row,'Пример записи',choice(exampleTypes,tagExamples[value.syntax]?value.syntax:'line'),'Примеры меток одежды');
  const where=field(row,'Где искать?',choice(whereOptions,value.where||'chat'),'Источники одежды');
  el('p','Скопируй начало записи и замени в нём только имя на {{имя}}. Расширение само прочитает настоящее имя и найдёт нужного персонажа.',row,'ness-step-desc');
  const startField=field(row,'Начало (вместо имени — {{имя}})',input(value.start||''),'Метка одежды с {{имя}}');
  const endField=field(row,'Конец (если нет — оставить пустым)',input(value.end||''),'Конец одежды');
  startField.placeholder='Одежда_{{имя}}:';endField.placeholder='Пусто = до конца строки';
  const example=el('pre','',row,'ness-wardrobe-example');
  const redraw=()=>{
   const a=startField.value,b=endField.value,hasName=a.includes('{{имя}}');
   example.textContent=hasName
     ? `${a.replace('{{имя}}','Джи')}blue sweater${b||'\n'}\n${a.replace('{{имя}}','Кишибе')}grey shirt${b||'\n'}`
     : `${a}\nДжи | Одежда: blue sweater\nКишибе | Одежда: grey shirt\n${b}`;
  };
  const fillExample=()=>{if(isLegacy)return;const [a,b]=tagExamples[syntax.value]||tagExamples.line;startField.value=a;endField.value=b;redraw();onDirty();};
  syntax.addEventListener('change',fillExample);
  startField.addEventListener('input',redraw);endField.addEventListener('input',redraw);redraw();
  const check=el('details',undefined,row,'ness-rule-check');el('summary','Проверить на своём примере',check);
  const sample=el('textarea','',check,'ness-rule-test');sample.rows=3;sample.placeholder='Вставь запись из поста с именем и одеждой.';
  const result=el('p','',check,'ness-step-desc');
  ui.button('Проверить',check,()=>{
   try{
    const parsed=boundedWardrobe(sample.value,{start:startField.value,end:endField.value},{fallbackName:'',requireNames:true});
    result.textContent=parsed.pairs.length?parsed.pairs.map(([name,wear])=>`${name} → ${wear}`).join(' | '):'Не найдено. Проверь точное начало, конец и {{имя}} в метке.';
   }catch(error){result.textContent=String(error.message||error);}
  },'quiet');
  if(isLegacy){for(const e of [syntax.parentElement,where.parentElement,startField.parentElement,endField.parentElement,example,check])e.hidden=true;el('p','Правило прежней версии сохранено и продолжает работать.',row,'ness-step-desc');}
  const actions=el('div',undefined,row,'ness-settings-actions');
  const entry={row,enabled,getRule:()=>isLegacy?{...value,enabled:enabled.checked}:{type:'bounded',enabled:enabled.checked,start:startField.value,end:endField.value,syntax:syntax.value,where:where.value}};
  ui.button('Удалить',actions,()=>{if(!window.confirm('Удалить правило одежды?'))return;sourceRows.splice(sourceRows.indexOf(entry),1);row.remove();onDirty();},'quiet');
  sourceRows.push(entry);return entry;
 }
 initial.wardrobe.sources.forEach(addSource);
 ui.button('+ Добавить правило',customSources,()=>{const item=addSource();if(item){advanced.open=true;onDirty();}},'quiet');
 const posts=section(left,'История чата','Количество постов'),numbers=el('div',undefined,posts,'ness-numbers'),postFields={};
 for(const [key,title,help]of [['snapshot','Кадр','Snapshot'],['comic','Комикс','Comic'],['story_page','Страница','Story Page']]){
  const control=input(initial.posts[key],'number');control.min='1';control.max='20';control.inputMode='numeric';control.setAttribute('data-setting','posts.'+key);postFields[key]=field(numbers,title,control,help);
 }
 const cleanup=section(right,'Что скрывать от режиссёра','Очистка постов'),cleanFields={};
 el('p','SP Imagen читает копию сообщений. Эти галочки убирают из неё технические вставки, чтобы режиссёр не пытался нарисовать их. Сами сообщения в чате не меняются.',cleanup,'ness-settings-lead');
 const cleanOptions=[
  ['serviceTags','Метки служебных данных','Например, ⟦SCORE:12⟧ или [MAWS_RESULT:...] — это данные расширения, а не действие персонажа.','«Джи улыбнулась. ⟦SCORE:12⟧»','«Джи улыбнулась.»'],
  ['comments','Скрытые комментарии','Заметки между <!-- и -->. Они могут присутствовать в исходном тексте, хотя не видны в самом сообщении.','«Сцена в парке. <!-- заметка для бота -->»','«Сцена в парке.»'],
  ['html','Скрытое оформление и мысли','HTML — оформление текста с тегами <…>. Эта настройка убирает оформление и скрытые блоки, но оставляет обычный видимый текст.','«<div>Привет!</div><think>служебная мысль</think>»','«Привет!»'],
  ['mawsFooter','Техническая сводка в конце','В некоторых постах после основного текста идёт служебный итог со значениями и метками. Убирается только распознанный формат, не обычный финал сцены.','«Они ушли домой.\n⟦MAWS_MEM⟧... [служебный итог]»','«Они ушли домой.»'],
 ];
 for(const [key,title,description,before,after]of cleanOptions){
  const group=el('div',undefined,cleanup,'ness-clean-row');
  cleanFields[key]=checkbox(group,title,initial.cleanup[key]);cleanFields[key].setAttribute('data-setting','cleanup.'+key);
  el('p',description,group,'ness-step-desc');
  const details=ui.section(group,'Пример: что исчезнет из задания',false),example=el('div',undefined,details,'ness-before-after');
  const first=el('div',undefined,example);el('strong','До',first);el('pre',before,first);
  const second=el('div',undefined,example);el('strong','После',second);el('pre',after,second);
 }
 const customCleanup=section(advanced,'🧹 Убрать свои служебные блоки','Свои правила удаления',false),filters=el('div',undefined,customCleanup),filterRows=[];
 const exceptionScope=section(advanced,'💾 Оставить нужное','Исключения',false),exceptionRules=el('div',undefined,exceptionScope),exceptionRows=[];
 const escapeBoundary=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 // Literal delimiters become regex only when the settings are saved.
 const delimitedPattern=(start,end,preserve=false)=>escapeBoundary(start)+(preserve?'(?<value>[\\s\\S]*?)':'[\\s\\S]*?')+escapeBoundary(end);
 function delimitersFromPattern(rule,preserve=false){
  // Original imported regex rules remain intact; only rules authored in this UI are editable as literal bounds.
  return rule?.uiBounds && typeof rule.uiBounds.start==='string' && typeof rule.uiBounds.end==='string' ? rule.uiBounds : null;
 }
 function addSimpleRule(target,value=null){
  const preserve=target==='preserve',rows=preserve?exceptionRows:filterRows,container=preserve?exceptionRules:filters;
  if(rows.length>=8){message.textContent='Можно сохранить до 8 правил в этом разделе.';return;}
  const initialBounds=delimitersFromPattern(value,preserve);
  const legacy=Boolean(value&&!initialBounds);
  const box=el('div',undefined,container,'ness-friendly-rule');el('strong',preserve?'Сохранить содержимое':'Убрать вставку',box,'ness-step-title');
  const examples=el('div',undefined,box,'ness-rule-explain');
  el('strong','Примеры начала и конца',examples);
  el('pre','HTML: <note> … </note>\nЗапись в скобках: [PRIVATE] … [/PRIVATE]\nДругие метки: ⟦SCORE: … ⟧',examples,'ness-wardrobe-example');
  const syntax=field(box,'Вид метки',choice([['html','HTML <...>'],['regex','Квадратные скобки [...]'],['markers','Другие метки ⟦...⟧']],initialBounds?.syntax||'markers'),'Способ поиска');
  const begin=field(box,'Начало',input(initialBounds?.start||''),'Начальная метка');
  const finish=field(box,'Конец',input(initialBounds?.end||''),'Конечная метка');
  begin.placeholder=preserve?'⟦SCORE:':'[PRIVATE]';finish.placeholder=preserve?'⟧':'[/PRIVATE]';
  const label=preserve?field(box,'Подпись (необязательно)',input(value?.label||''),'Название извлечённых данных'):null;
  if(legacy){for(const control of [syntax,begin,finish,label].filter(Boolean))control.parentNode.hidden=true;el('p','Старое правило сохранено и продолжит работать. Для изменения создай новое с началом и концом.',box,'ness-step-desc');}
  const preview=el('p',preserve?'Например: ⟦SCORE:12⟧ → Шкала отношений: 12':'Запись между границами исчезнет только из задания для картинки. В самом чате она останется.',box,'ness-step-desc');
  const actions=el('div',undefined,box,'ness-settings-actions');
  const entry={box,getRule:()=>{
   if(legacy)return {...value};
   const start=begin.value,end=finish.value;
   if(!start||!end)throw Error('Заполни начало и конец правила или удали пустое правило.');
   return preserve?{pattern:delimitedPattern(start,end,true),flags:'g',group:'value',label:label.value.trim(),uiBounds:{start,end,syntax:syntax.value}}:{pattern:delimitedPattern(start,end),flags:'g',uiBounds:{start,end,syntax:syntax.value}};
  }};
  ui.button('Удалить',actions,()=>{if(!window.confirm('Удалить это правило?'))return;rows.splice(rows.indexOf(entry),1);box.remove();onDirty();},'quiet');
  rows.push(entry);return entry;
 }
 el('p','Удалит любую запись между указанными границами. Просто скопируй начало и конец из поста.',customCleanup,'ness-settings-lead');
 initial.cleanup.customPatterns.forEach(value=>addSimpleRule('cleanup',value));
 ui.button('+ Добавить правило',customCleanup,()=>{const item=addSimpleRule('cleanup');if(item){advanced.open=true;onDirty();}},'quiet');
 el('p','Сохранит текст между границами и уберёт сами метки. При желании добавь короткую подпись.',exceptionScope,'ness-settings-lead');
 (initial.cleanup.exceptions||[]).forEach(value=>addSimpleRule('preserve',value));
 ui.button('+ Добавить правило',exceptionScope,()=>{const item=addSimpleRule('preserve');if(item){advanced.open=true;onDirty();}},'quiet');
 const replaceScope=ui.section(advanced,'↔ Заменить текст',false),replaceRows=[],replaceList=el('div',undefined,replaceScope);
 const helpWrap=el('span',undefined,replaceScope.firstElementChild,'ness-replace-help-wrap');
 const helpButton=ui.button('?',helpWrap,null,'quiet');helpButton.classList.add('ness-replace-help-button');helpButton.setAttribute('aria-label','Как работает замена');helpButton.setAttribute('aria-expanded','false');
 const explain=el('div',undefined,helpWrap,'ness-replace-help');explain.hidden=true;
 const showHelp=show=>{explain.hidden=!show;helpButton.setAttribute('aria-expanded',String(show));};
 helpWrap.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')showHelp(true);});helpWrap.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')showHelp(false);});
 helpButton.onclick=e=>{e.preventDefault();e.stopPropagation();showHelp(explain.hidden);};helpWrap.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();});
 el('strong','Замена текста',explain);
 el('p','Правила меняют текст задания для режиссёра после извлечения одежды и очистки. Сообщения в самом чате остаются прежними. Правила применяются сверху вниз.',explain);
 el('strong','Обычный текст',explain);el('p','Точное совпадение, все вхождения. Пробелы и переносы строк сохраняются.',explain);
 el('strong','Regex',explain);el('p','JS-выражение, флаги g, i, m, s, u. Поддерживаются $1, $2, $<name>, $& и другие стандартные подстановки. Без g заменяется первое совпадение. Пустая замена удаляет совпадение.',explain);
 function addReplacement(value={}){
  if(replaceRows.length>=8){message.textContent='Можно сохранить до 8 правил замены.';return;}
  const box=el('div',undefined,replaceList,'ness-friendly-rule'),head=el('div',undefined,box,'ness-replace-rule-head');
  el('strong','Правило замены',head);
  const enabled=checkbox(head,'Применять',value.enabled!==false);
  const mode=field(box,'Способ поиска',choice([['literal','Обычный текст'],['regex','Regex']],value.mode||'literal'));
  const pattern=field(box,'Что найти',area(value.pattern??''));
  const flags=field(box,'Флаги regex',input(value.mode==='regex'?(value.flags??'gu'):'gu'));flags.placeholder='gu';
  const replacement=field(box,'На что заменить',area(value.replacement??''));replacement.placeholder='Пусто — удалить совпадение';
  pattern.rows=2;replacement.rows=2;
  const sync=()=>{flags.parentNode.hidden=mode.value!=='regex';};mode.addEventListener('change',sync);sync();
  const entry={box,getRule:()=>normalizeNessReplacement({mode:mode.value,pattern:pattern.value,flags:flags.value,replacement:replacement.value,enabled:enabled.checked})};
  ui.button('Удалить',head,()=>{if(!window.confirm('Удалить это правило замены?'))return;replaceRows.splice(replaceRows.indexOf(entry),1);box.remove();onDirty();},'quiet');
  replaceRows.push(entry);
 }
 (initial.cleanup.replacements||[]).forEach(addReplacement);
 ui.button('+ Добавить правило',replaceScope,()=>{addReplacement();onDirty();},'quiet');
 const testScope=ui.section(replaceScope,'Проверить на примере',false);
 const sample=field(testScope,'Исходный текст',area('Несс посмотрела на Юкио.'));
 sample.rows=3;
 el('strong','После обработки',testScope,'ness-label');
 const output=el('pre','',testScope,'ness-replace-result');output.setAttribute('aria-live','polite');
 const testButton=ui.button('Проверить замену',testScope,async()=>{
  testButton.disabled=true;output.textContent='Проверка…';
  try{const result=await applyNessReplacements(sample.value,replaceRows.map(r=>r.getRule()));output.textContent=result||'(пустой текст)';}
  catch(e){output.textContent=String(e?.message||e);}
  finally{testButton.disabled=false;}
 },'quiet');
 const ratioSection=el('p','Размер картинки выбирается в другом месте: Настройки → Художник → Стили → Модель и формат.',left,'ness-settings-lead');
 const dialogue=section(left,'Реплики на картинке','Текст на картинке'),dialogueFields={};
 for(const [mode,title]of [['comic','Комикс'],['story','Страница истории']]){
  const row=el('div',undefined,dialogue,'ness-dialogue-row');el('strong',title,row,'ness-dialogue-title');
  for(const [suffix,label,help,max]of [['Lines','Сколько реплик','Реплик',8],['Words','Слов в реплике','Слов',40]]){
   const key=mode+suffix,control=input(initial.dialogue[key],'number');control.min=suffix==='Lines'?'0':'1';control.max=String(max);control.inputMode='numeric';control.setAttribute('data-setting','dialogue.'+key);dialogueFields[key]=field(row,label,control,help);
  }
 }
 const previewSection=el('div',undefined,left,'ness-settings-inline'),previewText=el('div',undefined,previewSection,'ness-settings-inline-text');
 el('strong','Показывать промпт перед рисованием',previewText);
 el('p','Показывать готовое описание картинки, чтобы прочитать и при необходимости поправить его до генерации.',previewText,'ness-step-desc');
 const previewToggle=checkbox(previewSection,'Показывать',skipPreview===undefined?initial.previewEnabled:!skipPreview);previewToggle.setAttribute('data-setting','previewEnabled');ui.help(previewText,'Показывать промпт перед отправкой');
 // The cards follow the same learning order on phone and desktop.
 grid.replaceChildren(posts,wardrobe,dialogue,cleanup,previewSection,ratioSection);
 root.appendChild(advanced);
 const number=e=>e.value.trim()?Number(e.value):NaN;
 function getValue(){return {version:1,wardrobe:{version:1,keepDefault:['default','both'].includes(chatMode.value),chatTags:{mode:chatMode.value,...Object.fromEntries(Object.entries(chatTagFields).map(([k,e])=>[k,e.value]))},sources:sourceRows.map(r=>r.getRule()),card:Object.fromEntries(['enabled','start','end'].map(k=>[k,k==='enabled'?cardControls.card[k].checked:cardControls.card[k].value])),persona:Object.fromEntries(['enabled','start','end'].map(k=>[k,k==='enabled'?cardControls.persona[k].checked:cardControls.persona[k].value]))},posts:Object.fromEntries(Object.entries(postFields).map(([k,e])=>[k,number(e)])),cleanup:{...Object.fromEntries(Object.entries(cleanFields).map(([k,e])=>[k,e.checked])),customPatterns:filterRows.map(r=>r.getRule()),exceptions:exceptionRows.map(r=>r.getRule()),replacements:replaceRows.map(r=>r.getRule())},dialogue:Object.fromEntries(Object.entries(dialogueFields).map(([k,e])=>[k,number(e)])),aspectRatio:{...initial.aspectRatio},previewEnabled:previewToggle.checked};}
 return {element:root,getValue,scope,dispose:()=>{}};
}

// Module: virtual_list
// Keep only the visible rows plus a small scroll buffer in the DOM.
function createVirtualList(D,container,renderRow,{rowHeight=56,overscan=6,emptyText='Ничего не найдено.',columns=()=>1,mountRow=()=>{},keyOf=item=>item?.id??item,updateRow=()=>{}}={}){
 const ui=createUiKit(D),top=ui.el('div',undefined,container),rows=ui.el('div',undefined,container),bottom=ui.el('div',undefined,container);
 top.setAttribute('aria-hidden','true');bottom.setAttribute('aria-hidden','true');
 let items=[],start=-1,end=-1,frame=null,disposed=false,previousColumns=1,previousHeight=0,pendingReset=false,forceNext=false;
 const mountedRows=new Map();let emptyNode=null;
 const request=typeof window.requestAnimationFrame==='function'?fn=>window.requestAnimationFrame(fn):fn=>setTimeout(fn,16);
 const getRowHeight=()=>typeof rowHeight==='function'?rowHeight():rowHeight;
 const cancel=typeof window.cancelAnimationFrame==='function'?id=>window.cancelAnimationFrame(id):id=>clearTimeout(id);
 function paint(force=false){
  if(disposed||!container.clientHeight)return;
  const cols=Math.max(1,Math.floor(columns())||1),rowHeight=getRowHeight(),height=container.clientHeight;
  const totalRows=Math.ceil(items.length/cols),limit=Math.max(0,totalRows*rowHeight-height);
  const reflow=cols!==previousColumns||(previousHeight>0&&previousHeight!==rowHeight);
  const scroll=container.scrollTop||0,oldHeight=previousHeight||rowHeight;
  const anchor=Math.floor(scroll/oldHeight)*previousColumns;
  const wanted=pendingReset?0:Math.max(0,Math.min(limit,reflow?Math.floor(anchor/cols)*rowHeight:scroll));
  const from=Math.max(0,Math.floor(wanted/rowHeight)-overscan),to=Math.min(totalRows,from+Math.ceil(height/rowHeight)+overscan*2);
  if(!force&&!pendingReset&&!reflow&&from===start&&to===end)return;
  start=from;end=to;previousColumns=cols;previousHeight=rowHeight;pendingReset=false;
  const visible=items.slice(from*cols,Math.min(items.length,to*cols));
  const wantedKeys=new Set(visible.map(keyOf));
  for(const [key,row] of mountedRows)if(!wantedKeys.has(key)){row.remove();mountedRows.delete(key);}
  top.style.height=(from*rowHeight)+'px';bottom.style.height=(Math.max(0,totalRows-to)*rowHeight)+'px';
  rows.style.display=cols>1?'grid':'block';
  rows.style.gridTemplateColumns=cols>1?'repeat('+cols+',minmax(0,1fr))':'';
  if(!items.length){if(!emptyNode)emptyNode=ui.el('p',emptyText,rows,'ness-note');}
  else{
   emptyNode?.remove();emptyNode=null;
   for(const [position,item] of visible.entries()){
    const key=keyOf(item);let row=mountedRows.get(key),fresh=!row;
    if(fresh){row=renderRow(item);mountedRows.set(key,row);}
    if(rows.children[position]!==row)rows.insertBefore(row,rows.children[position]||null);
    updateRow(row,item);if(fresh)mountRow(row,item);
   }
  }
  container.scrollTop=wanted;
 }
 function refresh(force=false){if(disposed)return;forceNext=forceNext||force;if(frame!==null)return;frame=request(()=>{frame=null;const rebuild=forceNext;forceNext=false;paint(rebuild);});}
 container.onscroll=()=>refresh();
 const Observer=window.ResizeObserver;const observer=Observer?new Observer(()=>refresh()):null;observer?.observe(container);
 return {setItems(value,{reset=false}={}){items=value;pendingReset=pendingReset||reset;if(!container.clientHeight){start=-1;end=-1;return;}paint(true);},refresh,dispose(){disposed=true;if(frame!==null)cancel(frame);observer?.disconnect();container.onscroll=null;},get renderedCount(){return rows.children.length;}};
}

// Module: cast_picker
function createChatCastPicker(D,entries,initialIds,selectedIds,persist,organizer={},onChanged=()=>{},versionControl=null){
 const ui=createUiKit(D),{el}=ui,norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim();
 const library=new Map(entries),valid=values=>[...new Set(values)].filter(id=>library.has(id));
 const index=entries.map(([id,entry])=>({id,entry,search:norm([id,entry.name,...(entry.aliases||[])].join('\n'))}));
 const tags=new Map((organizer.tags||[]).map((tag,i)=>[tag.id,{...tag,order:i}])),colors=new Map();
 for(const [id]of entries){let first;for(const tagId of organizer.characters?.[id]?.tagIds||[]){const tag=tags.get(tagId);if(tag&&(!first||tag.order<first.order))first=tag;}if(first)colors.set(id,first.color);}
 let ids=valid(initialIds),selected=new Set(selectedIds),busy=false,pending=Promise.resolve(),disposed=false,timer=null;
 const checks=[],element=el('fieldset',undefined,undefined,'ness-cast');el('legend','Персонажи этого чата',element);ui.note(element,'Отметь тех, кто присутствует в сцене.');
 const current=el('div',undefined,element,'ness-chips'),addBox=ui.section(element,'+ Добавить из библиотеки'),search=ui.input('','search');search.placeholder='Найти по имени или псевдониму';search.setAttribute('aria-label','Поиск персонажа в библиотеке');addBox.appendChild(search);
 const count=ui.note(addBox,''),results=el('div',undefined,addBox,'ness-results'),error=el('p','',element,'ness-error');
 const list=createVirtualList(D,results,({id,entry})=>{const b=ui.button('+ '+String(entry.name||id),undefined,()=>update([...ids,id],id));b.disabled=busy;if(colors.has(id))b.style.borderLeft='5px solid '+colors.get(id);b.className+=' ness-cast-result';return b;},{rowHeight:44,overscan:4,emptyText:'Нет подходящих персонажей.',updateRow:node=>{node.disabled=busy;}});
 function syncChecks(){for(const {id,cb}of checks){if(cb.checked)selected.add(id);else selected.delete(id);}}
 function renderResults(reset=false){
  if(disposed)return;if(timer!==null){clearTimeout(timer);timer=null;}
  if(!addBox.open)return;
  const roster=new Set(ids),query=norm(search.value),available=index.filter(item=>!roster.has(item.id)&&(!query||item.search.includes(query)));
  count.textContent=available.length?'Найдено: '+available.length:'Нет подходящих персонажей.';list.setItems(available,{reset});
 }
 function render(){
  if(disposed)return;const viewport=element.closest?.('[data-review-scroll]'),top=viewport?.scrollTop;
  const existing=new Map(checks.map(check=>[check.id,check]));checks.length=0;
  if(ids.length)current.querySelector('.ness-note')?.remove();
  else if(!current.querySelector('.ness-note'))ui.note(current,'Список пуст. Добавь нужных персонажей из библиотеки.');
  for(const id of ids){const old=existing.get(id);if(old){old.cb.checked=selected.has(id);old.cb.disabled=busy;old.remove.disabled=busy;if(current.children[checks.length]!==old.row)current.insertBefore(old.row,current.children[checks.length]||null);checks.push(old);existing.delete(id);continue;}
   const entry=library.get(id),row=el('div',undefined,undefined,'ness-chip');if(colors.has(id))row.style.borderLeft='5px solid '+colors.get(id);
   const label=el('label',undefined,row),cb=el('input',undefined,label);cb.type='checkbox';cb.checked=selected.has(id);cb.disabled=busy;el('span',String(entry.name||id),label);label.title='Включить '+String(entry.name||id)+' в текущую иллюстрацию. Внешность передаётся только отмеченным персонажам.';
   cb.addEventListener('change',onChanged);
   if(versionControl&&versionEntries(entry).length>1)versionControl(row,id,entry,task=>{pending=pending.then(task,task).catch(e=>{if(!disposed)error.textContent=String(e?.message||e);});return pending;});
   const remove=ui.button('×',row,()=>update(ids.filter(x=>x!==id)), 'icon quiet');remove.title='Убрать из списка этого чата';remove.setAttribute('aria-label','Убрать '+String(entry.name||id)+' из списка чата');remove.disabled=busy;current.insertBefore(row,current.children[checks.length]||null);checks.push({id,cb,row,remove});
  }
  for(const old of existing.values())old.row.remove();
  renderResults();if(viewport)viewport.scrollTop=top;onChanged();
 }
 function update(next,added){
  if(disposed||busy)return pending;syncChecks();const previous=ids.slice(),previousSelected=new Set(selected);ids=valid(next);for(const id of [added].flat())if(id)selected.add(id);const roster=new Set(ids);selected=new Set([...selected].filter(id=>roster.has(id)));
  busy=true;error.textContent='';render();const earlier=pending;pending=(async()=>{
   let failed=false;
   try{await earlier;await persist(ids.slice());}
   catch(e){failed=true;ids=previous;selected=previousSelected;if(!disposed)error.textContent='Список не сохранился: '+String(e?.message||e);}
   finally{
    busy=false;
    if(!disposed){
     if(failed)render();
     else{
      // Successful persistence changes only disabled controls, not the roster DOM.
      for(const {cb} of checks)cb.disabled=false;
      for(const item of current.querySelectorAll('button'))item.disabled=false;
      for(const item of results.querySelectorAll('button'))item.disabled=false;
      list.refresh();
     }
    }
   }
  })();return pending;
 }
 addBox.ontoggle=()=>renderResults();search.oninput=()=>{if(timer!==null)clearTimeout(timer);timer=setTimeout(()=>renderResults(true),140);};search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();renderResults(true);}};
 update(ids);
 // A card written or renamed from this window: on the list and ticked, without reopening it.
 function include(id,entry,color){
  if(disposed)return pending;
  if(entry){const fresh=!library.has(id);library.set(id,entry);const item={id,entry,search:norm([id,entry.name,...(entry.aliases||[])].join('\n'))},at=index.findIndex(row=>row.id===id);if(at>=0)index[at]=item;else index.push(item);if(fresh&&color)colors.set(id,color);}
  if(!library.has(id))return pending;
  if(ids.includes(id)){syncChecks();selected.add(id);const check=checks.find(row=>row.id===id);if(check&&!check.cb.checked){check.cb.checked=true;onChanged();}return pending;}
  // A save of the list is under way: the new person waits for it instead of being lost.
  if(busy){const wait=pending;return wait.then(()=>include(id),()=>include(id));}
  return update([...ids,id],id);
 }
 // «Нет, это другой человек»: the tick of a guess comes off; the person stays on the list.
 function untick(id){
  if(disposed)return;
  const check=checks.find(row=>row.id===id);
  if(check?.cb.checked){check.cb.checked=false;onChanged();}
 }
 return {element,checks,include,untick,flush:()=>pending,add:more=>{const fresh=valid(more).filter(id=>!ids.includes(id));return fresh.length?update([...ids,...fresh],fresh):pending;},dispose(){disposed=true;if(timer!==null)clearTimeout(timer);addBox.ontoggle=null;search.oninput=null;list.dispose();},get rosterIds(){return ids.slice();}};
}

// The previous release offered this in-place save choice at both interruption points.
// Keep it inside the current modal so there is no additional focus trap.
// `own`: for a finished prompt that was corrected in this window, the corrections alone can be dropped.
function confirmKeepingDraft(panel, actions, what='черновик', {own=false,drop='Не сохранять',lost=''}={}) {
 return new Promise(resolve=>{
  unfoldDialog(panel);actions.hidden=true;
  const box=document.createElement('div');box.className='ness-save-confirm';
  const title=document.createElement('strong');title.textContent='Сохранить '+what+' до возвращения?';
  const note=document.createElement('p');note.textContent='Он останется у этого поста. Открыть его снова: значок ↪ под постом.'+(lost?' '+lost:'');
  const buttons=document.createElement('div');buttons.className='ness-save-confirm-actions';
  let settled=false;
  function choose(label,value) {
   const b=document.createElement('button');b.type='button';b.className='ness-button';b.textContent=label;
   b.onclick=()=>{if(settled)return;settled=true;box.remove();actions.hidden=false;resolve(value);};
   buttons.append(b);
  }
  choose('Сохранить',true);if(own)choose('Без этих правок','before');choose(drop,false);choose('Назад',null);
  box.append(title,note,buttons);panel.append(box);
 });
}
const SCENE_SWIPED='У поста открыт другой свайп, а сцена собрана для прежнего. Сверни окно, листни обратно и нажми ещё раз.';
function swipedAway(ctx){
 const selected=nessGenerationTargets.get(ctx.chat);
 return Boolean(selected?.swipe&&ctx.chat?.includes(selected.message)&&(Number(selected.message.swipe_id)||0)!==selected.swipe.id);
}
// The post was swiped while the picture was made: the same prompt may lie as a draft under the swipe on the screen.
function dropFinishedDraft(ctx,index,prompt){
 if(readPostDraft(ctx,index)?.final?.config?.prompt===prompt)discardPostDraft(ctx,index);
}
function activePostIndex(ctx) {
 const selected=nessGenerationTargets.get(ctx.chat);
 if(!selected||selected.chatId!==ctx.chatId)return -1;
 // Posts above may have been deleted meanwhile.
 if(ctx.chat?.[selected.index]!==selected.message&&ctx.chat?.includes(selected.message))selected.index=ctx.chat.indexOf(selected.message);
 return ctx.chat?.[selected.index]===selected.message?selected.index:-1;
}
// Right after a stop or a failure: the finished prompt opens in its editor, an unfinished one in the
// preparation window with everything that was filled in. Nothing is sent until the player presses the button there.
function reopenAfter(chat,chatId,index,request=null,error=null){
 const st=SillyTavern.getContext(),message=chat?.[index];
 if(!message||st.chat!==chat||st.chatId!==chatId)return null;
 if(error?.needsLibrary)return {label:'Открыть библиотеку',title:'Добавить персонажа и его внешность',note:'',run:async()=>{try{await openLibrary();}catch(problem){globalThis.toastr?.error?.(String(problem?.message||problem),'SP Imagen');}}};
 let draft=null;try{draft=readPostDraft(st,index);}catch{}
 const run=(command,kind,extra={})=>async()=>{
  try{await getExtension().run(command,kind,{chat,chatId,index,message,kind,...extra});}
  catch(error){if(!error?.told)globalThis.toastr?.error?.(String(error?.message||error),'SP Imagen');}
 };
 if(draft?.final?.config?.prompt?.trim())return {label:'Открыть промпт',title:'Готовый промпт в редакторе. Режиссёр заново не вызывается',note:'Готовый промпт сохранён, его можно поправить и отправить снова.',run:run('sp_ness_resume_post',draft.kind)};
 if(draft?.parser?.parsedScene)return {label:'Открыть подготовку',title:'Окно подготовки со всем, что было заполнено',note:'Сцена, одежда и персонажи сохранены.',run:run('sp_ness_resume_post',draft.kind,{atOnce:true})};
 return request?.kind?{label:'Начать заново',title:'Собрать сцену ещё раз',note:'',run:run('sp_ness_generate_at',request.kind,{includeText:request.includeText})}:null;
}
/** The scene has not come with the reply. The director can write it, in a request of its own, and only when the player says so. */
function askApart(request){
 return {label:'Дописать сцену отдельно',title:'Один запрос режиссёру по этому посту',note:'',run:async()=>{
  const st=SillyTavern.getContext(),index=st.chat===request.chat&&st.chatId===request.chatId?st.chat.indexOf(request.message):-1;
  try{
   if(index<0)throw Error('Открой чат, где был этот пост, и нажми ✧ под ним.');
   const {scene,...again}=request;
   await generateAt({...again,index,anew:true});
  }catch(error){if(!error?.told)globalThis.toastr?.error?.(String(error?.message||error),'SP Imagen');}
 }};
}
// The progress card has already said that the player stopped it: no red error on top of that.
// The work is seen at its post as well, where the picture will stand.
const showAtPost=(progress,message,kind)=>{const slots=getMediaSlots?.();if(message&&slots?.showWork)progress.follow?.((step,stop)=>slots.showWork(message,kind,step,stop));};
const stopTold=(progress,error)=>progress.signal.aborted?Object.assign(error instanceof Error?error:Error(String(error)),{told:true}):error;
function parserDraftFromVariables(v) {
 return {
  parsedScene:String(v.sp_imagen_parsed_scene||''),
  rpOutfits:String(v.sp_imagen_rp_outfits||''),
  parserWarning:String(v.sp_imagen_parser_warning||''),
  npcDraft:String(v.sp_imagen_npc_draft||''),
  npcStatus:String(v.sp_imagen_npc_status||''),
  sourceCount:String(v.sp_imagen_rp_source_count||'')
 };
}
function configuredPageTextEnabled(kind,requested){return pageTextEnabled(kind,requested)&&getExtension?.()?.getActiveProfile?.(kind)?.includeText!==false;}
function restoreParserToVariables(v,draft){
 sceneOffFile(v);
 const parsed=draft?.parser||{};
 v.sp_imagen_parsed_scene=String(parsed.parsedScene||'');
 v.sp_imagen_rp_outfits=String(parsed.rpOutfits||'');
 v.sp_imagen_parser_warning=String(parsed.parserWarning||'');
 v.sp_imagen_npc_draft=String(parsed.npcDraft||'');
 v.sp_imagen_npc_status=String(parsed.npcStatus||'');
 v.sp_imagen_rp_source_count=String(parsed.sourceCount||'');
 v.sp_imagen_active_kind=draft.kind;
 v.sp_imagen_page_text_enabled=configuredPageTextEnabled(draft.kind,draft.includeText);
 v.sp_imagen_manual_mode=draft.review?.manualMode===true;
 v.sp_imagen_preview_status='cancelled';
 v.sp_imagen_run_ticket='';
 v.sp_imagen_prepared_ticket='';
 v.sp_imagen_structured_library='';
 v.sp_imagen_resume_review=draft.review||null;
 delete v.sp_imagen_npc_review_choice;
 delete v.sp_imagen_npc_excluded;
 v.sp_imagen_moment_wishes=String(draft.review?.momentWishes||'');
 v.sp_imagen_frame=String(draft.review?.frame||'');
 delete v.sp_imagen_wardrobe_review;
 delete v.sp_imagen_closet_used;
}
// Module: dialogs
function createDialogShell(kind='review'){
 return createOwnedDialogShell(kind,{loadTheme:loadNessTheme,applyTheme:applyNessTheme});
}
function mountDialog(overlay,onChatChanged){
 return mountOwnedDialog(overlay,{onChatChanged,onCleanup:()=>{closeNessTooltip();closeNessTheme();}});
}

const SWIPED_AWAY='У поста открыт другой свайп, а этот промпт написан для прежнего. Сверни окно, листни обратно и нажми ещё раз.';
async function previewFinalPrompt(config, origin) {
 const {overlay,panel}=createDialogShell('prompt');
 const ui=createUiKit(document);createNessHeader(document,panel,'Итоговый промпт','Последняя проверка перед генерацией','SP Imagen');
 const scroll=ui.el('div',undefined,panel);scroll.setAttribute('data-review-scroll','');
 const tools=ui.el('div',undefined,scroll,'ness-prompt-toolbar');ui.el('span','✎ Готовое задание · можно редактировать',tools);
 ui.el('span',config.aspect_ratio+' · '+config.image_size,tools,'ness-badge');const counter=ui.el('span','',tools,'ness-badge');
 if(Array.isArray(config.appearanceWarnings)&&config.appearanceWarnings.length){const warning=ui.el('div',undefined,scroll,'ness-warning');warning.setAttribute('role','status');ui.el('strong','Проверь открытые области',warning);for(const message of config.appearanceWarnings)ui.el('p',String(message),warning);}
 const field=ui.area('');field.setAttribute('data-final-prompt','');field.setAttribute('aria-label','Итоговый промпт');ui.field(scroll,'Итоговый промпт',field);
 const actions=ui.el('footer',undefined,panel);actions.setAttribute('data-review-actions','');
 const error=ui.el('p','',actions,'ness-error');error.setAttribute('data-error','');error.style.display='none';
 const cancel=ui.button('Отмена',actions),send=ui.button('Генерировать',actions,undefined,'primary');
 cancel.setAttribute('data-preview-cancel','');send.setAttribute('data-preview-send','');
 field.value=config.prompt;const updateCount=()=>{counter.textContent=field.value.length.toLocaleString('ru-RU')+' знаков';};
 const previousFocus=document.activeElement;
 let onChatSwitch=()=>{},editTimer=null,closed=false,asking=false;
 const openedSwipe=origin.message?.swipe_id,otherSwipe=()=>origin.message?.swipe_id!==openedSwipe;
 const postNow=()=>{const now=SillyTavern.getContext();return now.chat===origin.chat&&now.chatId===origin.id?now.chat.indexOf(origin.message):-1;};
 const saveEdit=()=>{
  if(editTimer!==null){clearTimeout(editTimer);editTimer=null;}
  const now=SillyTavern.getContext(),edited=field.value.trim();
  if(!closed&&edited&&postNow()>=0&&!otherSwipe())
   savePostDraft(now,postNow(),{kind:origin.kind,stage:'prompt',final:{config:JSON.parse(JSON.stringify({...config,prompt:edited}))}});
 };
 field.oninput=()=>{updateCount();error.style.display='none';if(editTimer!==null)clearTimeout(editTimer);editTimer=setTimeout(saveEdit,650);};
 const onLeave=()=>{areas.settle();saveEdit();};
 window.addEventListener('pagehide',onLeave);
 updateCount();
 const opened={prompt:config.prompt,areas:JSON.parse(JSON.stringify(config.spImagenAreas||{}))};
 const areas=mountPromptAreas(field,{map:config.spImagenAreas||={},kind:origin.kind,getTools:async()=>promptTools,shown:field.closest('.ness-field')||field,
  facts:[config.aspect_ratio],story:()=>readPostPrompts(origin.message)?.parsedScene||'',check:(prompt,map)=>{validateImagePromptLayout(prompt,validateKind(origin.kind));origin.validatePrompt?.(prompt,map.added);}});
 const cleanupViewport=mountDialog(overlay,()=>onChatSwitch());
 return await new Promise(resolve=>{
  const close=result=>{
   if(closed)return;closed=true;areas.destroy();
   document.removeEventListener('keydown',onKey,true);
   window.removeEventListener('pagehide',onLeave);
   if(editTimer!==null)clearTimeout(editTimer);
   cleanupViewport();overlay.remove();previousFocus?.focus?.();resolve(result);
  };
  onChatSwitch=()=>close(false);
  // "Остановить" on the progress card works while this window is open or folded. What was typed is kept.
  const onStop=()=>{areas.settle();saveEdit();close(false);};
  if(origin.signal?.aborted)onStop();else origin.signal?.addEventListener('abort',onStop,{once:true});
  const askCancel=async()=>{
   if(closed||asking)return;asking=true;
   try{
    areas.settle();
    const keep=await confirmKeepingDraft(panel,actions,'готовый промпт',{own:field.value.trim()!==opened.prompt.trim(),drop:'Удалить промпт',lost:'Если удалить, режиссёра придётся запускать заново.'});
    if(keep===null)return;
    const now=SillyTavern.getContext();
    if(keep&&postNow()>=0&&otherSwipe()){error.textContent=SWIPED_AWAY;error.style.display='block';return;}
    if(postNow()>=0&&!otherSwipe()){
     if(keep){
      if(keep==='before'){field.value=opened.prompt;config.spImagenAreas=opened.areas;}
      const edited=field.value.trim();
      if(!edited){
       error.textContent='Сохраняемый промпт не может быть пустым.';
       error.style.display='block';return;
      }
      config.prompt=edited;
      savePostDraft(now,postNow(),{kind:origin.kind,stage:'prompt',final:{config:JSON.parse(JSON.stringify(config))}});
     }else discardPostDraft(now,postNow());
    }
    close(false);
   }finally{asking=false;}
  };
  const onKey=e=>{if(document.querySelector('.spi-guide-explain-overlay'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();void askCancel();}};
  document.addEventListener('keydown',onKey,true);
  cancel.onclick=()=>void askCancel();
  panel.querySelector('.ness-close-dialog').onclick=()=>cancel.click();
  overlay.onclick=e=>{if(e.target===overlay)void askCancel();};
  send.onclick=()=>{
   if(closed||asking)return;
   error.style.display='none';
   const now=SillyTavern.getContext();
   if(now.chat!==origin.chat||now.chatId!==origin.id||now.chat[origin.index]!==origin.message){error.textContent='Пока окно было открыто, посты чата сдвинулись или открыт другой чат. Нажми «Отмена», потом «Сохранить»: промпт откроется снова кнопкой ↪ под своим постом.';error.style.display='block';return;}
   if(otherSwipe()){error.textContent=SWIPED_AWAY;error.style.display='block';return;}
   const wait=areas.settle();
   if(wait){error.textContent=wait;error.style.display='block';return;}
   const edited=field.value.trim();
   if(!edited){error.textContent='Промпт не может быть пустым.';error.style.display='block';return;}
   try{validateImagePromptLayout(edited,validateKind(origin.kind));origin.validatePrompt?.(edited,config.spImagenAreas?.added);}
   catch(layoutError){error.textContent=String(layoutError?.message||layoutError);error.style.display='block';return;}
   config.prompt=edited;
   savePostDraft(now,origin.index,{kind:origin.kind,stage:'prompt',final:{config:JSON.parse(JSON.stringify(config))}});
   close(true);
  };
 });
}

// Module: review_view
function createReviewView({kind,manualMode,postCount}){
 const ui=createUiKit(document),{el,area,button,note}=ui,{overlay,panel}=createDialogShell('review');
 const names={snapshot:'Snapshot · один кадр',comic:'Comic · комикс',story_page:'Story Page · история'},base=validateKind(kind);
 names[kind] ||= getExtension?.()?.getGenerationProfileLabel?.(kind)||kind;
 createNessHeader(document,panel,'Подготовка',manualMode?'Своя сцена':'Проверь детали будущей картинки.',manualMode?'Ручной ввод':names[kind]||names.snapshot);
 const scroll=el('div',undefined,panel);scroll.setAttribute('data-review-scroll','');
 const warning=el('p','',scroll,'ness-warning');warning.setAttribute('data-warning','');warning.style.display='none';
 const layout=el('div',undefined,scroll,'ness-scene-layout'),main=el('div',undefined,layout,'ness-scene-main'),side=el('aside',undefined,layout,'ness-scene-side');
 function card(parent,title,type,number=''){
  const box=el('section',undefined,parent,'ness-scene-card ness-scene-'+type);
  const head=el('div',undefined,box,'ness-scene-section-head');
  if(number)el('span',number,head,'ness-scene-number');
  el('h4',title,head);return box;
 }
 const context=card(main,'Сцена','context','01');
 el('p',manualMode?'Своё описание':String(postCount)+' RP-пост(а) · '+(base==='story_page'?'история':'один момент'),context,'ness-scene-meta');
 const sceneEl=area('');sceneEl.setAttribute('data-scene','');sceneEl.setAttribute('aria-label','Описание сцены');context.append(sceneEl);
 const momentEl=area('');momentEl.rows=2;if(!globalThis.CSS?.supports?.('field-sizing','content')){momentEl.oninput=()=>{momentEl.style.height='auto';if(momentEl.scrollHeight)momentEl.style.height=momentEl.scrollHeight+4+'px';};requestAnimationFrame(()=>momentEl.oninput());}momentEl.setAttribute('data-moment-wishes','');momentEl.setAttribute('aria-label','Пожелание к моменту');momentEl.placeholder='Например: момент, когда они взялись за руки';ui.field(context,'Пожелание к моменту',momentEl);
 const wardrobe=card(main,'Одежда и тело','wardrobe','02');
 const wardrobeInfo=note(wardrobe,'');wardrobeInfo.setAttribute('data-wardrobe-info','');
 const wardrobeSlot=el('div',undefined,wardrobe,'ness-wardrobe-review');
 const outfEl=area('');outfEl.setAttribute('data-outfits','');outfEl.setAttribute('aria-label','Одежда и аксессуары');outfEl.placeholder='Имя_outfit: вещи и аксессуары';
 ui.field(wardrobe,'Одежда и аксессуары',outfEl);
 const composition=card(main,'Композиция','composition','03'),frameSlot=el('div',undefined,composition),compControls=el('div',undefined,composition),compEl=area('');
 compEl.setAttribute('data-composition','');compEl.setAttribute('aria-label','Пожелания к композиции');compEl.placeholder='Ракурс, свет, настроение';composition.append(compEl);
 const castSlot=card(side,'Участники','cast'),npcSlot=card(side,'NPC','npc');
 const actions=el('footer',undefined,panel);actions.setAttribute('data-review-actions','');
 const errEl=el('p','',actions,'ness-error');errEl.setAttribute('data-error','');errEl.style.display='none';
 const cancel=button('Отмена',actions),next=button('Дальше →',actions,undefined,'primary');cancel.setAttribute('data-cancel','');next.setAttribute('data-next','');
 return {...ui,overlay,panel,sceneEl,momentEl,outfEl,compEl,errEl,cancel,next,castSlot,npcSlot,compControls,wardrobeSlot,frameSlot:base==='snapshot'?frameSlot:null};
}

// One state model for the review table, the saved review and the next parser pass.
// Its controls never mutate a library record or the RP message.
function createWardrobeReview({ui,parent,sceneEl,outfEl,getActors,saved,assessment,later=false}){
 const {el,button}=ui,manual=new Map(),seenByDirector=new Map();
 for(const row of Array.isArray(saved?.rows)?saved.rows:[]){
  if(typeof row?.id!=='string')continue;
  const override={};
  for(const part of ['upper','lower'])if(['covered','uncovered'].includes(row.manual?.[part]))override[part]=row.manual[part];
  if(Object.keys(override).length)manual.set(row.id,override);
 }
 let chosenMode=saved?.modeManual&&['sfw','nsfw'].includes(saved.mode)?saved.mode:null;
 let assessedScene=sceneEl.value,assessedOutfits=outfEl.value;
 let assessmentData=saved?.assessment||assessment||null;
 const activeAssessment=()=>sceneEl.value===assessedScene&&outfEl.value===assessedOutfits?assessmentData:null;
 const automaticMode=()=>activeAssessment()?.rating||deriveReviewMode(sceneEl.value);
 const header=el('div',undefined,parent,'ness-wardrobe-top');
 const status=el('small','',header,'ness-wardrobe-status');
 const reset=button('↺',header,()=>{manual.clear();chosenMode=null;refresh();},'quiet');
 reset.classList.add('ness-wardrobe-reset');reset.title='Вернуть автоопределение';reset.setAttribute('aria-label',reset.title);
 const table=el('table',undefined,parent,'ness-wardrobe-table');table.setAttribute('aria-label','Открытые и закрытые области');
 const thead=el('thead',undefined,table),labels=el('tr',undefined,thead);
 for(const label of ['Персонаж','Верх','Низ']){const th=el('th',label,labels);th.scope='col';}
 const tbody=el('tbody',undefined,table),empty=el('p','Отметь участников сцены.',parent,'ness-scene-meta');
 const modeRow=el('div',undefined,parent,'ness-wardrobe-mode');
 const modeLabel=el('div',undefined,modeRow);
 el('strong','Режим картинки',modeLabel);const modeHint=el('small','',modeLabel);
 const modes=el('div',undefined,modeRow,'ness-wardrobe-segment');modes.setAttribute('role','group');modes.setAttribute('aria-label','Режим картинки');
 const modeButtons=new Map();
 for(const mode of ['sfw','nsfw']){
  const b=button(mode.toUpperCase(),modes,()=>{chosenMode=mode;refresh();});
  modeButtons.set(mode,b);
 }
 const rows=new Map();
 function current(){
  const outfits=readReviewedWardrobe(outfEl.value),actors=getActors();
  return actors.map(actor=>{
   const matches=[...outfits].filter(([name])=>actor.matches(name));
   const wear=matches.length===1?matches[0][1]:matches.length===0?actor.wear:undefined;
   const automatic=wardrobeCoverage(wear),override=manual.get(actor.id)||{};
   const candidates=(activeAssessment()?.coverage||[]).filter(row=>actor.matches(row.name));
   // Which regions the director decided by the scene: the label says so, not «по гардеробу». Not saved with the rows.
   const decided=new Set();seenByDirector.set(actor.id,decided);
   if(candidates.length===1){const observed=normalizeCoverage(candidates[0]);for(const part of ['upper','lower'])if(observed[part]!=='unknown'){automatic[part]=observed[part];decided.add(part);}}
   return {id:actor.id,name:actor.name,automatic,manual:{...override},coverage:{...automatic,...override}};
  });
 }
 function paint(node,row,part){
  const state=row.coverage[part];node.dataset.state=state;
  node.textContent=state==='uncovered'?'Открыт':state==='covered'?'Закрыт':'Неясно';
  node.setAttribute('aria-label',row.name+' · '+(part==='upper'?'верх':'низ')+': '+node.textContent+'. Изменить');
  node.setAttribute('aria-pressed',String(state==='uncovered'));
  node.title=row.manual[part]?'Выбрано вручную':seenByDirector.get(row.id)?.has(part)?'Решил режиссёр по сцене':'Определено по гардеробу';
 }
 function refresh(){
  const data=current(),keep=new Set();
  for(const row of data){
   keep.add(row.id);let view=rows.get(row.id);
   if(!view){
    const tr=el('tr',undefined,tbody),name=el('th',row.name,tr);name.scope='row';
    const buttons={};
    for(const part of ['upper','lower']){
     const td=el('td',undefined,tr);
     buttons[part]=button('',td,()=>{
      const live=current().find(x=>x.id===row.id);if(!live)return;
      const next=live.coverage[part]==='uncovered'?'covered':'uncovered';
      manual.set(row.id,{...(manual.get(row.id)||{}),[part]:next});refresh();
     });buttons[part].classList.add('ness-wardrobe-switch');
    }
    view={tr,name,buttons};rows.set(row.id,view);
   }
   view.name.textContent=row.name;
   for(const part of ['upper','lower'])paint(view.buttons[part],row,part);
  }
  for(const [id,view] of rows)if(!keep.has(id)){view.tr.remove();rows.delete(id);}
  empty.hidden=data.length>0;table.hidden=!data.length;
  const mode=chosenMode||automaticMode();
  for(const [key,b] of modeButtons)b.setAttribute('aria-pressed',String(key===mode));
  // Without the rating of the director the mode is only a guess by a few words such as «NSFW»: the player should know it. In one request the director decides later.
  modeHint.textContent=chosenMode?'Выбрано вручную':later?'Решит режиссёр · можно выбрать вручную':activeAssessment()?.rating?'Решил режиссёр · можно изменить':'Режиссёр не оценил · проверь';
  status.textContent=data.some(r=>Object.keys(r.manual).length)?'Есть ручные правки':data.some(r=>seenByDirector.get(r.id)?.size)?'По сцене и гардеробу · можно изменить':'По гардеробу · можно изменить';
 }
 const onInput=()=>refresh();
 sceneEl.addEventListener('input',onInput);outfEl.addEventListener('input',onInput);
 refresh();
 return {refresh,setAssessment(value){assessmentData=value;assessedScene=sceneEl.value;assessedOutfits=outfEl.value;refresh();},snapshot:()=>({mode:chosenMode||automaticMode(),modeManual:Boolean(chosenMode),rows:current(),assessment:activeAssessment()}),dispose(){sceneEl.removeEventListener('input',onInput);outfEl.removeEventListener('input',onInput);}};
}

// Module: settings_dialog
async function openSettings(){
 if(typeof document==='undefined')throw Error('Настройки доступны только внутри SillyTavern.');
 if(document.querySelector('#sp-imagen-review-overlay'))throw Error('Сначала закрой уже открытое окно.');
 const st=SillyTavern.getContext();
 if(!st?.chatMetadata)throw Error('Открой чат, чтобы настроить генерацию.');
 const startChat=st.chat,startId=st.chatId,ui=createUiKit(document),{overlay,panel}=createDialogShell('settings');
 createNessHeader(document,panel,'Сцена','Что SP Imagen читает из чата перед рисованием','SP Imagen');
 const scroll=ui.el('div',undefined,panel);scroll.setAttribute('data-review-scroll','');
 const transferBar=ui.el('div',undefined,scroll,'ness-settings-transferbar');
 const importSettings=ui.button('↥ Импорт настроек',transferBar),exportSettings=ui.button('↧ Экспорт настроек',transferBar);
 const settingsMount=ui.el('div',undefined,scroll);scroll.appendChild(transferBar);
 const actions=ui.el('footer',undefined,panel);actions.setAttribute('data-review-actions','');
 const message=ui.el('p','',actions,'ness-status');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const close=ui.button(spImagenExtension().hubChildOpen?'← Назад':'Закрыть',actions),save=ui.button('Сохранить настройки',actions,undefined,'primary');
 let dirty=false,busy=false,done=false,discardAsked=false,transferClose=null;
 const markDirty=()=>{dirty=true;discardAsked=false;message.textContent='Не сохранено';};
 let form=createGen2SettingsPanel(document,loadGen2Settings(),st.chatMetadata.variables?.sp_imagen_skip_prompt_preview,markDirty);
 settingsMount.appendChild(form.element);message.textContent=gen2SettingsWarnings.get(st.chat)||'Применяются при следующей генерации';
 const isCurrent=()=>{const now=SillyTavern.getContext();return now.chat===startChat&&now.chatId===startId;};
 const openTransfer=mode=>{
  if(busy||done||transferClose)return;
  try{
   if(!isCurrent())throw Error('Чат изменился. Открой настройки заново.');
   const profile=mode==='export'?makeNessSettingsProfile(form.getValue()):null;
   transferClose=openNessSettingsTransfer(document,panel,{mode,profile,isCurrent,onClose:()=>{transferClose=null;},onApply:settings=>{
    const scope=form.scope.value,next=createGen2SettingsPanel(document,settings,undefined,markDirty);next.scope.value=scope;
    const top=scroll.scrollTop,left=scroll.scrollLeft;
    form.dispose();form.element.remove();form=next;settingsMount.appendChild(form.element);markDirty();
    scroll.scrollTop=top;scroll.scrollLeft=left;
    message.textContent='Настройки загружены в окно. Проверь значения и «Сохранить для», затем нажми «Сохранить настройки».';
   }});
  }catch(e){message.textContent='Не удалось открыть '+(mode==='export'?'экспорт':'импорт')+': '+String(e.message||e);}
 };
 importSettings.onclick=()=>openTransfer('import');exportSettings.onclick=()=>openTransfer('export');
 const setBusy=value=>{busy=value;for(const tag of ['input','textarea','select','button'])for(const node of panel.querySelectorAll(tag))node.disabled=value;};
 let onChatSwitch=()=>{};
 const previousFocus=document.activeElement,stopViewport=mountDialog(overlay,()=>onChatSwitch());
 return await new Promise(resolve=>{
  const finish=()=>{if(done)return;done=true;transferClose?.();form.dispose();document.removeEventListener('keydown',onKey,true);stopViewport();overlay.remove();previousFocus?.focus?.();resolve('Настройки закрыты');};
  onChatSwitch=()=>finish(); // Never leave an old settings pane over a different chat.
  close.onclick=()=>{if(busy)return;if(dirty&&!discardAsked){discardAsked=true;unfoldDialog(panel);message.textContent='Сохрани изменения или нажми «Закрыть» ещё раз, чтобы отменить их.';return;}finish();};
  panel.querySelector('.ness-close-dialog').onclick=()=>close.click();
  const onKey=e=>{if(keyOutsideFolded(panel,e)||panel.querySelector('[data-ness-child-dialog]'))return;if(document.querySelector('.spi-guide-explain-overlay'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close.onclick();}};
  document.addEventListener('keydown',onKey,true);
  save.onclick=async()=>{
   if(busy||done)return;
   const now=SillyTavern.getContext();if(now.chat!==startChat||now.chatId!==startId){message.textContent='Чат изменился. Открой настройки заново.';return;}
   setBusy(true);
   try{await saveGen2Settings(form.getValue(),form.scope.value);dirty=false;discardAsked=false;message.textContent='Настройки сохранены';}
   catch(e){message.textContent='Не удалось сохранить: '+String(e?.message||e);}
   finally{setBusy(false);}
  };
 });
}

// Module: rp_cleanup
const RP_TEXT_ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
const RP_VOID_TAGS=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const RP_BLOCK_TAGS=new Set(['p','div','section','article','header','footer','aside','li','ul','ol','table','tr','h1','h2','h3','h4','h5','h6','blockquote','pre','br','hr']);
const RP_HIDDEN_TAGS=new Set(['script','style','template','noscript','head','iframe','object','svg','think','thinking','reasoning','analysis','reflection','naicom','image_lite','imagen_structured_test']);
function cleanRpVisualText(value,preferences={serviceTags:true,comments:true,html:true,mawsFooter:true}) {
 let text=String(value??'').replace(/\r\n?/g,'\n');
 // Recognize the MAWS-generated footer only with its metadata trailer and
 // a single plain summary paragraph, never arbitrary trailing RP prose.
 if(preferences.mawsFooter)for(const m of text.matchAll(/^[ \t]*⟦MAWS_(?:THOUGHT|MEM)[^\n]*?⟧/gm)){
  const tail=text.slice(m.index);
  if(!/<!--\s*(?:\[LOVE_SCORE\b|HT\s)/i.test(tail))continue;
  const summary=tail.replace(/<!--[\s\S]*?(?:-->|$)/g,'').replace(/⟦[^⟧]*⟧/g,'').replace(/<[^>]*>/g,'').trim();
  if(summary.length<=3000&&!/\n\s*\n/.test(summary)&&!/(?:^|\n)\s*(?:[*_>#«"]|[—–-]\s)/m.test(summary)){text=text.slice(0,m.index);break;}
 }
 if(preferences.comments)text=text.replace(/<!--[\s\S]*?(?:-->|$)/g,'');
 if(preferences.serviceTags){
 // TavernOS HUD: the short summary of a turn is useful to the director and keeps both of its tags.
 text=text.replace(/\[HUD_OFF:[^\]\n]*\]([^[\]]*)\[\/HUD_OFF\]/g,(all,summary)=>summary.trim()?'[HUD_SUMMARY] '+summary.trim()+' [/HUD_SUMMARY]':'');
 // Paired hidden service tags, followed by self-contained service records.
 text=text.replace(/⟦([A-Z][A-Z0-9_]*)(?::[^⟧]*)?⟧[\s\S]*?⟦\/\1⟧/gi,'');
 text=text.replace(/⟦[^⟧]*⟧/g,'');
 text=text.replace(/\[MAWS_RESULT:(?:(?!\[MAWS_)[^\]])+\]/g,'');
 text=text.replace(/\[[A-Z][A-Z0-9_]{1,50}(?::|\|)[^\]\n]*\]/g,'');
 text=text.replace(/(^|\n|[—–][ \t]*)\[(?!HUD(?:_SUMMARY)?\])[A-Z][A-Z0-9_]{1,30}\](?=[ \t]|$)/g,'$1');
 }
 if(!preferences.html)return normalizePhoneMessages(text.replace(/\n{3,}/g,'\n\n').trim());
 // Decode inert text first, then strip HTML without mounting DOM or executing it.
 text=text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(all,key)=>{
  if(key[0]!=='#')return RP_TEXT_ENTITIES[key.toLowerCase()]??all;
  const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);
  return n>=0&&n<=0x10ffff?String.fromCodePoint(n):all;
 });
 // <thinking> opened twice and closed once: the reasoning ends where it was closed, the story after it stays.
 for(const tag of ['think','thinking','reasoning','analysis','reflection']){
  const count=pattern=>(text.match(new RegExp(pattern,'gi'))||[]).length,closed=count('</'+tag+'\\s*>');
  if(closed&&count('<'+tag+'(?=[\\s>])[^>]*>')>closed)text=text.replace(new RegExp('<'+tag+'(?=[\\s>])[^>]*>[\\s\\S]*?</'+tag+'\\s*>','gi'),'');
 }
 const stack=[];let result='',offset=0;
 const hidden=()=>stack.length&&stack[stack.length-1].hidden;
 // The name is taken in one piece: a long broken tag must not freeze the page.
 const tagPattern=/<\/?(?=([A-Za-z][A-Za-z0-9_:-]*))\1(?:"[^"]*"|'[^']*'|[^'">])*?>/g;
 for(const match of text.matchAll(tagPattern)){
  if(!hidden())result+=text.slice(offset,match.index);
  const token=match[0],parts=token.match(/^<(\/)?([A-Za-z][A-Za-z0-9_:-]*)([\s\S]*?)>$/),tag=parts[2].toLowerCase();
  if(parts[1]){
   let at=stack.length-1;while(at>=0&&stack[at].tag!==tag)at--;
   if(at>=0)stack.splice(at);
   if(!hidden()&&RP_BLOCK_TAGS.has(tag))result+='\n';
  }else{
   const attrs=Object.create(null);
   const attrPattern=/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
   for(const a of parts[3].matchAll(attrPattern))attrs[a[1].toLowerCase()]=a[2]??a[3]??a[4]??'';
   const invisible=Boolean(hidden()||RP_HIDDEN_TAGS.has(tag)||tag.startsWith('maws_')||Object.hasOwn(attrs,'hidden')||attrs['aria-hidden']==='true'||/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style||''));
   if(!invisible&&RP_BLOCK_TAGS.has(tag))result+='\n';
   if(!RP_VOID_TAGS.has(tag)&&!token.endsWith('/>'))stack.push({tag,hidden:invisible});
  }
  offset=match.index+token.length;
 }
 if(!hidden())result+=text.slice(offset);
 // <thinking> that was never closed holds the whole post. The chat shows that text, so the scene must not lose it.
 if(!result.trim()){
  const lower=text.toLowerCase(),opened=text.replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>/gi,(all,tag,at)=>lower.indexOf('</'+tag.toLowerCase(),at)<0?'':all);
  if(opened!==text)return cleanRpVisualText(opened,preferences);
 }
 return normalizePhoneMessages(result.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim());
}

// Module: image_prompt
async function repairNpcPromptLanguage(kind,prompt,signal=null){
 const boundary=prompt.indexOf('\n\nText:');
 const description=boundary<0?prompt:prompt.slice(0,boundary);
 const lettering=boundary<0?'':prompt.slice(boundary);
 const protectedParts=[];
 let prefix='__NESS_KEEP_';
 while(description.includes(prefix))prefix+='_';
 const tokenPattern=new RegExp(prefix+'\\d+__','g');
 const masked=description.replace(/"(?:[^"\\]|\\.)*"|«[^»]*»|“[^”]*”|\[\[NESS_VIS:[^\]\r\n]+\]\]|\|/g,value=>{
  const token=prefix+protectedParts.length+'__';protectedParts.push({token,value});return token;
 });
 const hasCyrillic=text=>/\p{Script=Cyrillic}/u.test(text);
 if(!hasCyrillic(masked))return prompt;
 const translated=(await requestNessText(kind,[
  {role:'system',content:codePrompt('translate_cyrillic')},
  {role:'user',content:masked}
 ],signal)).trim();
 const tokens=translated.match(tokenPattern)||[];
 if(hasCyrillic(translated)||/[\r\n|]/.test(translated)||translated.startsWith('```')||tokens.length!==protectedParts.length||tokens.some((token,i)=>token!==protectedParts[i].token)){
  throw Error('Не удалось перевести описание NPC с сохранением структуры промпта. Запусти генерацию заново.');
 }
 let index=0;
 return translated.replace(tokenPattern,()=>protectedParts[index++].value)+lettering;
}

// Module: phone_text
function normalizePhoneMessages(text) {
 return String(text||'').replace(/^[ \t]*>[ \t]*(?:\*\*)?[ \t]*(\d{1,2}:\d{2})[ \t]*\\?\|[ \t]*(?:__)?([^:\n]+):(?:__)?(?:\*\*)?[ \t]*(.*)$/gm,(_,time,sender,message)=>{
  const name=sender.replace(/[_*]/g,'').trim();
  return 'Текст на экране телефона — '+name+', '+time+': '+message;
 });
}

// Module: npc_cards
// Explicit appearance records of the cleaned RP parser first, then the people the prose shows acting,
// speaking or listed by the HUD (npc-finder.js). A bare mention of a name is not enough.
function parserNpcCards(scene,directory,chatNames=[]){
 const known=new Set([...directory].flatMap(([id,entry])=>[id,entry?.name,entry?.promptName,...(Array.isArray(entry?.aliases)?entry.aliases:[])].flatMap(characterNameKeys)));
 const candidates=[];
 let insideAppearance=false;
 for(const line of String(scene||'').split(/\r?\n/u)){
  if(/^ПОСТ \d+,.*:\s*$/u.test(line)){insideAppearance=false;continue;}
  if(/^\s*\[ВНЕШНОСТЬ\]\s*$/iu.test(line)){insideAppearance=true;continue;}
  if(/^\s*\[\/ВНЕШНОСТЬ\]\s*$/iu.test(line)){insideAppearance=false;continue;}
  const marked=line.match(/^[ \t\u2007]*\[ВНЕШНОСТЬ:[ \t\u2007]*([^\]\r\n]{1,80})\][ \t\u2007]*(.+)$/iu);
  const plain=marked?null:line.match(/^[ \t\u2007]*([\p{L}][\p{L}\p{M}\p{N} .’'_\-\u2007]{0,79})[ \t\u2007]*:[ \t\u2007]*(.+)$/u);
  const match=marked||plain;if(!match)continue;
  const name=match[1].replace(/\s+/gu,' ').trim(),appearance=match[2].trim();
  if(!name||!appearance||/[,;|]/u.test(name)||/^(?:none|unknown|null|нет|неизвестно|[-—])$/iu.test(appearance))continue;
  // Outside an explicit appearance block, a plain name: description must begin
  // with a supported single-subject tag to avoid treating dialogue as appearance.
  if(!marked&&!insideAppearance&&!/^1(?:girl|boy|cat|dog|other)(?=$|[\s,;])/iu.test(appearance))continue;
  const keys=characterNameKeys(name);
  if(!keys.length||keys.some(key=>known.has(key)))continue;
  candidates.push({name,appearance,keys});
 }
 // Every person found is offered, however many: the player removes the extra ones.
 const seen=new Set(),rows=[];
 for(let i=candidates.length-1;i>=0;i--){
  const row=candidates[i];if(row.keys.some(key=>seen.has(key)))continue;
  for(const key of row.keys)seen.add(key);
  rows.unshift(row);
 }
 // The people of the prose itself, without a request to a model. Their looks are in the posts the director reads.
 const libraryNames=[...directory].flatMap(([id,entry])=>[id,entry?.name,entry?.promptName,...(Array.isArray(entry?.aliases)?entry.aliases:[])]).filter(name=>typeof name==='string'&&name.trim());
 // The persona and the card of the chat are never guessed as NPCs, even outside the library.
 const acting=findNpcNames(scene,[...libraryNames,...chatNames.filter(name=>typeof name==='string'&&name.trim())]);
 for(const name of acting){
  const keys=characterNameKeys(name);
  if(keys.some(key=>known.has(key)||seen.has(key))||rows.some(row=>samePerson(row.name,name)))continue;
  for(const key of keys)seen.add(key);
  rows.push({name,appearance:'',keys});
 }
 // acting: everyone the prose shows acting who is not in the library, so «Евгения» does not tick the library's «Евгений».
 return {count:rows.length,text:rows.map(row=>'NPC: '+row.name+(row.appearance?'\nAppearance: '+row.appearance:'')).join('\n\n'),acting};
}
// Per-review NPC decisions: candidates are not permissions; an empty selection is authoritative.
function npcCardRecords(text){
 const src=String(text||'');
 const headers=[...src.matchAll(/^NPC:[ \t]*([^\r\n]+)\r?$/gm)];
 return headers.map((header,i)=>({name:header[1].trim(),raw:src.slice(header.index,headers[i+1]?.index??src.length).trim()})).filter(row=>row.name);
}
function npcNameVariants(name){
 const value=String(name||'').trim();
 const alternate=value.match(/^(.+?)\s+\(([^()]+)\)$/u);
 return [...new Set((alternate?[value,alternate[1].trim(),alternate[2].trim()]:[value]).filter(Boolean))];
}
function npcNamesOverlap(a,b){
 const keys=new Set(npcNameVariants(a).flatMap(characterNameKeys));
 return npcNameVariants(b).flatMap(characterNameKeys).some(key=>keys.has(key));
}
// One person: also with a surname added («Глеб» and «Глеб Орлов»). «Евгения» is not «Евгений».
function sameNpc(a,b){
 const keys=name=>npcNameVariants(name).flatMap(characterNameKeys);
 return npcNamesOverlap(a,b)||keys(a).some(one=>keys(b).some(other=>samePerson(one,other)));
}
// A card made from a name alone tells nothing about the looks.
function npcHasLooks(raw){
 return Boolean(String(raw).split('\n').slice(1).join('').trim());
}
function mergeNpcNames(...groups){
 return [...new Set(groups.flat().filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim()))];
}
function rejectedNpcNames(seen,current,cast=null){
 const names=npcCardRecords(current).map(row=>row.name);
 return mergeNpcNames(seen).filter(name=>!names.some(value=>sameNpc(name,value))&&
   !npcNameVariants(name).some(value=>cast?.resolve(value)));
}
function mergeNpcSuggestions(current,suggested,seen){
 const rows=npcCardRecords(current),rejected=rejectedNpcNames(seen,current);
 for(const row of npcCardRecords(suggested)){
  if(rejected.some(name=>sameNpc(name,row.name)))continue;
  // A person found by name only gets the looks; whatever the player has written stays.
  const same=rows.findIndex(existing=>npcNamesOverlap(existing.name,row.name)||(!npcHasLooks(existing.raw)&&sameNpc(existing.name,row.name)));
  if(same<0)rows.push(row);
  else if(!npcHasLooks(rows[same].raw)&&npcHasLooks(row.raw))rows[same]=row;
 }
 return rows.map(row=>row.raw).join('\n\n');
}
// Names are a deterministic guard; the director must also remove role-only
// references, actions and interactions semantically, not by deleting substrings.
function verifyRejectedNpcNames(prompt,rejected,cast=null){
 const visual=String(prompt||'').normalize('NFKC');
 const normalized=' '+normalizeCharacterName(visual)+' ';
 const generic=/^(?:the |a |an )|^(?:npc|doctor|nurse|waiter|waitress|teacher|guard|driver|woman|man|girl|boy|child|patient|clerk|cashier|server|bartender|stranger|officer|policeman|врач|доктор|медсестра|учитель|охранник|водитель|женщина|мужчина|девушка|парень|ребёнок|пациент|официант|официантка|продавец|незнакомец)$/iu;
 const escaped=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
 const approvedKeys=new Set(cast?[...cast.actors.values()].flatMap(record=>[record.name,record.promptName,...(record.aliases||[])]).flatMap(value=>characterNameKeys(value).flatMap(key=>[key,key.split(' ')[0]])):[]);
 const invalid=[];
 for(const name of rejected||[]){
  for(const variant of npcNameVariants(name)){
   // A town once taken for a person and removed by the player may still be named: «Boston harbor».
   if(cast?.resolve(variant)||generic.test(variant)||isTown(variant))continue;
   const keys=characterNameKeys(variant);
   if(keys.some(key=>key.includes(' ')&&normalized.includes(' '+key+' '))){invalid.push(name);break;}
   const first=variant.trim().split(/\s+/u)[0];
   if(!/^\p{Lu}/u.test(first)||generic.test(first))continue;
   const candidates=[first,...characterNameKeys(first).map(key=>key[0].toLocaleUpperCase()+key.slice(1))];
   if(candidates.some(value=>!characterNameKeys(value).some(key=>approvedKeys.has(key))&&new RegExp('(?:^|[^\\p{L}\\p{N}_])'+escaped(value)+'(?=$|[^\\p{L}\\p{N}_])','u').test(visual))){invalid.push(name);break;}
  }
 }
 if(invalid.length)throw Error('В промпте остались исключённые NPC: '+[...new Set(invalid)].join(', ')+'. Перестрой сцену без них; не отправляй изображение.');
}
function createNpcCards(D,onChanged=()=>{},onRemoved=()=>{}) {
 const ui=createUiKit(D);
 const element=D.createElement('div');element.className='ness-npc';
 const cards=[];
 const oneLine=s=>String(s||'').replace(/[\r\n]+/g,' ').trim();
 function add(name='',body='',open=false){
  const details=D.createElement('details');details.open=open;details.className='ness-section';
  const summary=D.createElement('summary');;
  const title=D.createElement('span');title.textContent=oneLine(name)||'Новый NPC';
  const remove=D.createElement('button');remove.type='button';remove.textContent='×';remove.title='Удалить этого NPC';remove.setAttribute('aria-label','Удалить этого NPC');remove.className='ness-button ness-icon ness-quiet';
  summary.append(title,remove);details.appendChild(summary);
  const nameInput=D.createElement('input');nameInput.type='text';nameInput.value=oneLine(name);nameInput.placeholder='Имя или роль NPC';nameInput.className='ness-input';
  const editor=D.createElement('textarea');editor.value=String(body||'').trim();editor.spellcheck=false;editor.placeholder='Appearance: внешность\nClothing: одежда';editor.className='ness-input ness-area';
  ui.field(details,'Имя или роль NPC',nameInput);ui.field(details,'Внешность и одежда NPC',editor);element.appendChild(details);
  const card={details,nameInput,editor};cards.push(card);
  nameInput.oninput=()=>{title.textContent=oneLine(nameInput.value)||'Новый NPC';onChanged();};
  editor.oninput=onChanged;
  remove.onclick=e=>{e.preventDefault();e.stopPropagation();const index=cards.indexOf(card);if(index>=0)cards.splice(index,1);onRemoved(oneLine(nameInput.value));details.remove();onChanged();};
  if(open)nameInput.focus();
  onChanged();return card;
 }
 return {
  element,add,
  get value(){return cards.filter(c=>c.nameInput.value.trim()||c.editor.value.trim()).map(c=>'NPC: '+(oneLine(c.nameInput.value)||'NPC')+(c.editor.value.trim()?'\n'+c.editor.value.trim():'')).join('\n\n');},
  set value(text){
   for(const c of cards)c.details.remove();cards.length=0;
   const src=String(text||'').trim();if(!src){onChanged();return;}
   const matches=[...src.matchAll(/^NPC:\s*([^\r\n]*)\r?$/gm)];
   if(!matches.length){add('',src,false);return;}
   const prefix=src.slice(0,matches[0].index).trim();if(prefix)add('',prefix,false);
   matches.forEach((m,i)=>add(m[1],src.slice(m.index+m[0].length,i+1<matches.length?matches[i+1].index:src.length).trim(),false));
  }
 };
}

// Module: services
function validateKind(kind){
 const base=getExtension?.()?.getProfileBaseKind?.(kind)||(['snapshot','comic','story_page'].includes(kind)?kind:null);
 if(!['snapshot','comic','story_page'].includes(base))throw Error('Профиль «'+kind+'» не найден или удалён.');
 return base;
}
function spImagenExtension(){
 const extension=getExtension?.();
 if(extension?.installed)return extension;
 throw Error('SP Imagen не инициализирован. Перезагрузи SillyTavern.');
}
function getNessDirector(kind,includeText=true){
 validateKind(kind);
 const director=spImagenExtension().getDirector?.(kind,{includeText});
 if(!director||typeof director.prompt!=='string'||!director.prompt.trim())throw Error('В SP Imagen не найден промпт '+kind+'.');
 return director;
}
async function requestNessText(kind,messages,externalSignal=null){
 validateKind(kind);
 const extension=spImagenExtension();
 if(typeof extension.generateText!=='function')throw Error('SP Imagen не загрузил текстовый API.');
 const controller=new AbortController();
 const externalAbort=()=>controller.abort(externalSignal?.reason || new Error('Генерация остановлена пользователем.'));
 if(externalSignal?.aborted)externalAbort();
 else externalSignal?.addEventListener('abort',externalAbort,{once:true});
 const origin=SillyTavern.getContext(),chat=origin.chat,chatId=origin.chatId;
 const event=origin.event_types?.CHAT_CHANGED;
 const changed=()=>{
  const now=SillyTavern.getContext();
  if(now.chat!==chat||now.chatId!==chatId)controller.abort(new Error('Чат изменился. Запрос отменён.'));
 };
 if(event)origin.eventSource?.on?.(event,changed);
 try{
  // How long to wait is a setting of the player, the text API keeps to it.
  const response=await extension.generateText(kind,messages,controller.signal);
  changed();
  if(controller.signal.aborted)throw new Error('Чат изменился. Запрос отменён.');
  if(typeof response!=='string'||!response.trim())throw Error('Текстовая модель вернула пустой ответ.');
  return response;
 }catch(cause){
  if(cause?.code==='SP_IMAGEN_WAIT')throw cause;
  if(externalSignal?.aborted)throw new Error(externalSignal.reason?.message||'Генерация остановлена пользователем.',{cause});
  if(controller.signal.aborted)throw new Error('Запрос SP Imagen отменён из-за смены чата.',{cause});
  throw new Error('Запрос к текстовой модели завершился ошибкой: '+String(cause?.message||cause),{cause});
 }finally{
  if(event)origin.eventSource?.removeListener?.(event,changed);
  externalSignal?.removeEventListener('abort',externalAbort);
 }
}
async function lastRpIndex(chat){
 if(SillyTavern.getContext().chat!==chat)throw Error('Чат изменился');
 // Find one drawable RP post without doing the complete, historical wardrobe scan again.
 const settings=loadGen2Settings();
 for(let index=chat.length-1;index>=0;index--){
  const raw=getCarrierRpText(chat[index],Boolean(settings.cleanup.exceptions?.length));
  if(!raw)continue;
  let body=raw;
  if(mayContainWardrobe(raw,settings.wardrobe)){
   try{body=(await readConfiguredWardrobe(raw,settings.wardrobe)).text;}
   catch{body=stripWardrobeTags(raw);}
  }else body=stripWardrobeTags(raw);
  let clean='';
  try{clean=await cleanConfiguredRp(body,settings);}
  catch(e){if(e?.code==='SP_IMAGEN_REPLACEMENT')throw e;clean=await applyNessReplacements(cleanRpVisualText(body),settings.cleanup.replacements);}
  if(clean)return index;
 }
 return -1;
}
// Locks belong to this extension instance only, never to window or another script.
const generationLocks=new WeakSet();
const preparationLocks=new WeakSet();
const reviewLocks=new WeakSet();
// Counted: a second start that is refused must not open the way while the first one goes on.
function countedRuns(){const runs=new WeakMap(),of=chat=>runs.get(chat)||0;return {has:chat=>of(chat)>0,add:chat=>runs.set(chat,of(chat)+1),delete:chat=>runs.set(chat,Math.max(0,of(chat)-1))};}
// A picture that started by itself holds its chat from the first step to the last: between the steps no other lock does.
const autoRuns=countedRuns();
// The same for a picture started by hand: one that waits to start by itself must not slip in after the preparation window.
const manualRuns=countedRuns();
function requireNoAutoRun(chat){if(autoRuns.has(chat))throw Error('Сейчас сама готовится картинка к ответу. Дождись её или нажми «Остановить» на карточке.');}
const npcJobs=new WeakMap();

// Module: rp_source
function stripWardrobeTags(text) {
    return String(text || '')
      .replace(/⟦ГАРДЕРОБ⟧[\s\S]*?⟦\/ГАРДЕРОБ⟧/gi, ' ')
      .replace(/⟦ОДЕЖДА:[^⟧]+⟧[^\n\r]*/gi, ' ')
      .replace(/⟦\/ГАРДЕРОБ⟧/gi, ' ')
      .replace(/⟦СЦЕНА⟧/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  // `chosen`: the player has pressed the button under this very post, so a few words in a frame are enough.
  function getCarrierRpText(m,preserveHidden=false,chosen=false) {
    if (!m || m.is_system) return '';
    if (m.name === 'GlassPhone' || m.extra?.model === 'GlassPhone' || m.extra?.isSmsSilent === true) return '';
    // The hidden line about the clothes is read by the wardrobe, the scene does not need it.
    const raw = stripScene(stripWear(m.mes));
    if (!raw.trim()) return '';
    if (/^\s*<!--\s*tel:log\s*-->/i.test(raw)) return '';
    if (/^\s*\[Событие мира\s*[—–-]\s*(?:соцсети|телефон)/i.test(raw)) return '';
    let text = preserveHidden?raw:raw.replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<!--\s*tel:[\s\S]*?-->/gi, '');
    text=text
      .replace(/<div\b(?=[^>]*\bsp-imagen-inline\b)[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<naicom\b[^>]*>[\s\S]*?<\/naicom>/gi, '')
      .replace(/<image_lite\b[^>]*>[\s\S]*?<\/image_lite>/gi, '')
      .replace(/<imagen_structured_test\b[^>]*>[\s\S]*?<\/imagen_structured_test>/gi, '')
      .trim();
    // Another extension draws inside the post: its picture goes, the words stay a post. A message that is only a picture is none.
    if (onlyPicture(text, chosen ? 0 : undefined)) return '';
    text = withoutPictures(text).trim();
    if (!text) return '';
    if (/^\[(?:СМС|SMS|Голосовое|Voice)\s*(?:→|в\s+чат|to\s+chat)/i.test(text)) return '';
    if (/^\[Событие мира\s*[—–-]\s*(?:соцсети|телефон)/i.test(text)) return '';
    return text;
  }
  function getVisibleRpText(m) {
    return cleanRpVisualText(stripWardrobeTags(getCarrierRpText(m)));
  }

// Module: library_store





function libraryEntries(data){
 return [...Object.entries(data.personas).map(([id,entry])=>({id,group:'personas',entry})),...Object.entries(data.characters).map(([id,entry])=>({id,group:'characters',entry}))];
}
function validateMasterLibrary(input,{copy=true}={}){
 if(!input||input.version!==1||!input.personas||!input.characters||Array.isArray(input.personas)||Array.isArray(input.characters)||typeof input.personas!=='object'||typeof input.characters!=='object')throw Error('Неверный формат библиотеки: нужны version: 1, personas и characters.');
 const data=copy?cloneLibrary(input):input,ids=new Set();
 if(Object.hasOwn(data,'appearanceRules')){
  const rules=normalizeAppearanceRules(data.appearanceRules);
  if(Object.keys(rules).length)data.appearanceRules=rules;else delete data.appearanceRules;
 }
 for(const {id,entry} of libraryEntries(data)){
  if(!safeLibraryId(id)||ids.has(id))throw Error('Некорректный или повторяющийся ключ персонажа: '+id);
  ids.add(id);
  if(entry&&typeof entry==='object')validateLibraryVersions(entry,validateEntryData);
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||typeof entry.name!=='string'||!entry.name.trim()||typeof entry.base!=='string'||!entry.base.trim())throw Error('Заполни имя и постоянную внешность: '+id);
  if(entry.aliases!==undefined&&(!Array.isArray(entry.aliases)||entry.aliases.some(a=>typeof a!=='string')))throw Error('Неверный список имён персонажа: '+id);
  if(entry.appearanceFormat!==undefined&&!['tags','prose'].includes(entry.appearanceFormat))throw Error('Неверный формат описания внешности для '+id);
  if(Object.hasOwn(entry,'appearanceRanges')){
   const ranges=normalizeAppearanceRanges(entry.base,entry.appearanceRanges);
   if(ranges.length)entry.appearanceRanges=ranges;else delete entry.appearanceRanges;
  }
  if(Object.hasOwn(entry,'appearanceSelections'))entry.appearanceSelections=normalizeAppearanceSelections(entry.base,entry.appearanceSelections);
 }
 const source=data.organizer||{},tags=[],tagIds=new Set(),names=new Map(),remap=new Map();
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim();
 const legacy=Array.isArray(source.folders)?source.folders:[];
 for(const tag of [...(Array.isArray(source.tags)?source.tags:[]),...legacy]){
  if(!tag||!safeLibraryId(tag.id)||typeof tag.name!=='string'||!tag.name.trim())throw Error('Некорректный тег библиотеки.');
  const key=normalize(tag.name),existing=names.get(key);
  if(existing){remap.set(tag.id,existing);continue;}
  if(tagIds.has(tag.id))throw Error('Повторяющийся ключ тега: '+tag.id);
  tagIds.add(tag.id);names.set(key,tag.id);remap.set(tag.id,tag.id);tags.push({id:tag.id,name:tag.name.trim(),color:/^#[a-f0-9]{6}$/i.test(tag.color||'')?tag.color:'#c4b3db'});
 }
 const characters={};
 for(const id of ids){
  const item=source.characters?.[id]||{};
  const assigned=[...new Set([...(Array.isArray(item.tagIds)?item.tagIds:[]),...(item.folderId?[item.folderId]:[])].map(t=>remap.get(t)).filter(t=>tagIds.has(t)))];
  if(assigned.length)characters[id]={tagIds:assigned};
 }
 const filterTagId=source.filterTagId===''?'':remap.get(source.filterTagId)??'*';
 data.organizer={version:3,tags,characters,filterTagId};
 return data;
}
function masterLibraryRaw(){return libraryStore?libraryStore.raw:(SillyTavern.getContext()?.extensionSettings?.variables?.global?.[MASTER_LIBRARY_KEY]??'');}
function loadMasterLibrary({allVersions=false}={}){
 const raw=masterLibraryRaw();
 try{const data=raw?(typeof raw==='string'?validateMasterLibrary(JSON.parse(raw),{copy:false}):validateMasterLibrary(raw)):validateMasterLibrary({version:1,personas:{},characters:{}});
 return allVersions?data:activeLibraryForChat(data,SillyTavern.getContext(),message=>globalThis.toastr?.warning?.(message,'SP Imagen'));
 }catch(e){throw Error('Не удалось прочитать библиотеку: '+String(e?.message||e));}
}

// Module: prepare_rp
const nessGenerationTargets=new WeakMap();
const noLibrary=()=>Object.assign(Error('В библиотеке пока нет ни одного персонажа. Добавь хотя бы одного: имя и внешность. Потом запусти картинку ещё раз.'),{needsLibrary:true});
async function prepareRp(kind,targetIndex=null,includeText=true,signal=null,{translate=true}={}){
await libraryStore?.refresh();
validateKind(kind);
includeText=configuredPageTextEnabled(kind,includeText);

  const st = SillyTavern.getContext();
  if (!st?.chatMetadata||!Array.isArray(st.chat)) throw new Error('SillyTavern chat context недоступен');
  const chat=st.chat,id=st.chatId;
  if(targetIndex!==null&&(!Number.isInteger(targetIndex)||!getCarrierRpText(chat[targetIndex],false,true)))throw Error(onlyPicture(chat[targetIndex]?.mes,0)?'В этом посте только картинка, без слов. Нажми ✧ под постом, где есть история.':'Выбери настоящий RP-пост.');
  if(preparationLocks.has(chat)||generationLocks.has(chat))throw Error('Подготовка или генерация уже выполняется.');
  if(!dry&&typeof document!=='undefined'&&document.querySelector('#sp-imagen-review-overlay'))throw Error('Сначала закрой открытое окно.');
  preparationLocks.add(chat);try{
  const v = sceneOffFile(st.chatMetadata.variables ||= {});
  v.sp_imagen_preview_status = 'cancelled';
  v.sp_imagen_run_ticket = '';
  v.sp_imagen_prepared_ticket = '';
  v.sp_imagen_structured_library = '';
  v.sp_imagen_parsed_scene = '';
  v.sp_imagen_composition_proposal = '';
  v.sp_imagen_rp_outfits = '';
  v.sp_imagen_parser_warning = '';
  v.sp_imagen_moment_wishes = '';
  v.sp_imagen_manual_mode = false;
  v.sp_imagen_frame = '';
  delete v.sp_imagen_resume_review;
  delete v.sp_imagen_wardrobe_review;
  delete v.sp_imagen_closet_used;

  if(targetIndex===null)nessGenerationTargets.delete(chat);
  else nessGenerationTargets.set(chat,{index:targetIndex,message:chat[targetIndex],text:chat[targetIndex].mes,chatId:id,swipe:noteVariant(chat[targetIndex])});
  const base=validateKind(kind),profile=getExtension?.()?.getActiveProfile?.(kind)||null;
  const userSettings=loadGen2Settings();
  const options={...userSettings,posts:{...userSettings.posts,[base]:profile?.parser?.posts||userSettings.posts[base]}};
  const collected=await collectConfiguredRp(base,userSettings.wardrobe,options,targetIndex,{translate,signal});
  if(SillyTavern.getContext().chat!==chat||SillyTavern.getContext().chatId!==id)throw Error('Чат изменился во время подготовки.');
  const recent=collected.recent;
  if(!recent.length)throw Error('Нет настоящих RP-постов');
  v.sp_imagen_parser_warning=[collected.warning,gen2SettingsWarnings.get(chat)].filter(Boolean).join(' | ');
  v.sp_imagen_rp_outfits=[...collected.wardrobe].map(([name,wear])=>name+'_outfit: '+wear).join('\n');
  if(collected.closet.length)v.sp_imagen_closet_used=collected.closet;
  v.sp_imagen_parsed_scene=formatConfiguredPosts(recent);
  v.sp_imagen_active_kind=kind;
  v.sp_imagen_page_text_enabled=includeText;
  // NPC-only helper: independent of the unchanged RP/wardrobe preparation.
  v.sp_imagen_npc_request_scene=v.sp_imagen_parsed_scene;
  v.sp_imagen_tracker_npcs='';
  // NPC discovery is an optional, explicitly labeled button in the review window.
  // Do not launch an extra LLM request for every ordinary image generation.
  v.sp_imagen_npc_draft='';
  delete v.sp_imagen_npc_review_choice;
  delete v.sp_imagen_npc_excluded;
  v.sp_imagen_npc_status='NPC не подбирались автоматически. Можно добавить вручную или нажать «Предложить NPC по постам».';

  if(SillyTavern.getContext().chat!==chat||SillyTavern.getContext().chatId!==id)throw Error('Чат изменился во время подготовки.');
  v.sp_imagen_rp_source_count=String(recent.length);
  // Store the processed scene before opening the review window; no extra LLM call.
  if(targetIndex!==null&&!dry){
   rememberPostPrompts(st,targetIndex,{kind,parsedScene:v.sp_imagen_parsed_scene,directorRaw:'',finalPrompt:''},{reset:true});
   rollScenes(st.chat,getExtension?.()?.scenesKept,targetIndex);
   savePostDraft(st,targetIndex,{
    kind,includeText,stage:'parsed',parser:parserDraftFromVariables(v)
   },{replace:true});
  }
  // The draft of the post has just sent the whole chat with all of this in it. A long chat is not sent twice.
  if(targetIndex===null)saveSteps.soon();
  return 'RP-постов подготовлено: '+recent.length;
  }finally{preparationLocks.delete(chat);}

}

// Module: composition_catalog
function loadCompositionSettings(){
// Composition library: 38 categories per profile. Comic/Story Page share one catalogue.
const COMIC_TECHNIQUES={
  "Peace / Serenity": "Horizontal composition, balanced symmetry, panoramic framing; high-key lighting, soft diffused daylight; wide borderless panels, aspect-to-aspect transitions.",
  "Cozy Domesticity / Safety": "Intimate medium shots, triangular composition, foreground framing; warm practical lighting, soft falloff; gentle close-ups, environmental detail panels.",
  "Tenderness / Emotional Intimacy": "Intimate two-shots, eye-level close-ups, shallow depth of field; soft wraparound lighting, subtle bounced light; moment-to-moment transitions, delicate gesture close-ups.",
  "Romance / Attraction": "S-curve composition, visual convergence, selective focus; golden-hour backlighting, luminous rim light; alternating close-ups, lingering reaction panels.",
  "Flirtation / Romantic Tension": "Asymmetrical framing, over-the-shoulder shots, expressive eyelines; soft side lighting, selective highlights; shot/reverse-shot, intimate detail panels, delayed reactions.",
  "Joy / Celebration": "Open composition, radial balance, expressive silhouettes; high-key lighting, luminous highlights; expanded emotional panels, energetic transitions.",
  "Playfulness / Mischief": "Dynamic diagonals, exaggerated perspective, lively asymmetry; bright motivated lighting, dappled light; irregular panels, overlapping compositions, comedic reaction beats.",
  "Awkwardness / Embarrassment": "Deliberate static framing, awkward negative space, off-center subjects; understated natural lighting; repeated panels, silent beats, restrained close-ups.",
  "Hope / Relief": "Opening composition, upward leading lines, expanding spatial framing; emerging sunlight, gentle backlighting; gradual transition toward larger, more spacious panels.",
  "Wonder / Discovery": "Extreme wide shots, monumental scale contrast, worm's-eye perspective; volumetric lighting, radiant focal points; splash panels, panoramic reveals.",
  "Melancholy / Quiet Sadness": "Restrained asymmetry, negative space, distant framing; overcast lighting, subdued tonal contrast; silent panels, environmental storytelling.",
  "Loneliness / Isolation": "Extreme negative space, architectural framing, isolated silhouettes; distant practical lights, cool ambient lighting; wide empty panels, pronounced gutters.",
  "Nostalgia / Longing": "Layered depth, reflections, frame-within-frame; golden-hour haze, soft backlight; visual match cuts, memory-associated details.",
  "Grief / Loss": "Static wide shots, diminished subject scale, restrained close-ups; muted low-key lighting; decompressed pacing, repeated panels, silent environmental details.",
  "Separation / Heartbreak": "Divided compositions, opposing eyelines, spatial barriers; split pools of light, warm-cool contrast; parallel panels, mirrored framing.",
  "Vulnerability / Confession": "Eye-level close-ups, intimate two-shots, delicate framing; soft window light, gentle Rembrandt lighting; moment-to-moment reactions, subtle facial changes.",
  "Shame / Guilt": "High-angle shots, enclosed framing, downward eyelines; subdued top lighting, partial facial shadows; narrow panels, isolated close-ups.",
  "Exhaustion / Emotional Numbness": "Static composition, horizontal body lines, subdued visual hierarchy; flat overcast lighting, faint practical illumination; prolonged repeated frames.",
  "Anxious Anticipation": "Off-center framing, directional negative space, foreground occlusion; low-key lighting, isolated practical sources; narrow panels, suspenseful pacing.",
  "Panic / Loss of Control": "Dutch angle, unstable diagonals, extreme perspective, tight cropping; harsh directional lighting, fragmented chiaroscuro; angular panels, rapid close-ups.",
  "Paranoia / Surveillance": "Voyeuristic framing, obstructed foregrounds, deep staging; silhouettes, narrow pools of light; repeated surveillance-like panels, concealed visual information.",
  "Ominous Stillness / Hidden Threat": "Rigid symmetry, centered composition, unsettling static framing; hard single-source lighting, tenebrism; regular grids, slow visual progression.",
  "Fear / Psychological Horror": "Off-screen space, uncomfortable cropping, obscured silhouettes; tenebrism, motivated underlighting, deep enveloping shadows; empty panels, gradual reveals.",
  "Shock / Sudden Revelation": "Abrupt extreme close-ups, dramatic scale shifts, visual contrast; stark chiaroscuro, sudden hard illumination; oversized impact panels, abrupt pacing changes.",
  "Claustrophobia / Entrapment": "Tight framing, compressed spatial layers, enclosing architecture; narrow overhead lighting, dense shadows; narrow vertical panels, compressed gutters.",
  "Mystery / Noir": "Deep-focus staging, layered silhouettes, asymmetrical framing; film-noir lighting, venetian-blind shadows, split lighting; investigative close-ups, detail inserts.",
  "Anger / Confrontation": "Opposing diagonals, confrontational close-ups, aggressive foreshortening; hard side lighting, high-contrast chiaroscuro; sharp angular panels, alternating reactions.",
  "Dominance / Intimidation": "Low-angle versus high-angle contrast, hierarchical staging, imposing silhouettes; sculptural top lighting, split lighting; unequal panel scales, controlled perspective.",
  "Urgency / Pursuit": "Strong leading lines, dynamic perspective, directional framing; sharp highlights, defined silhouettes; slanted panels, speed lines, rapid action-to-action transitions.",
  "Combat / Physical Impact": "Dynamic triangular composition, strong line of action, extreme foreshortening; directional contrast, form-defining shadows; impact panels, broken borders, motion lines.",
  "Determination / Resolve": "Strong verticals, centered framing, low-angle shots; Rembrandt lighting, sculptural backlight; focused detail panels followed by decisive action.",
  "Triumph / Heroism": "Monumental triangular composition, heroic low angles, radial balance; strong backlighting, volumetric rays; splash panels, full-bleed compositions.",
  "Defeat / Disillusionment": "Collapsed diagonals, high-angle isolation, diminished figure scale; fading directional light, subdued contrast; aftermath panels, extended pauses.",
  "Dreams / Surrealism": "Floating compositions, impossible perspective, ambiguous depth; luminous haze, ethereal glow; borderless imagery, dissolving panel boundaries.",
  "Disorientation / Unreality": "Dutch angles, distorted vanishing points, visual repetition; contradictory directional lighting, extreme contrast; fragmented panels, spatial discontinuity.",
  "Epic Scale / Grandeur": "Extreme wide shots, monumental perspective, layered depth, atmospheric scale; dramatic backlighting, volumetric illumination; panoramic spreads, monumental splash compositions.",
  "Absurdity / Deadpan Humor": "Rigid symmetry, understated framing, unexpected scale relationships; neutral naturalistic lighting; regular grids, silent reactions, delayed punchlines.",
  "Emotional Reversal / Dramatic Turning Point": "Compositional reversal, sudden scale shifts, symmetry-to-asymmetry transitions; warm-cool and soft-hard lighting transitions; contrasting panel rhythms, visual match cuts."
};
const SNAPSHOT_TECHNIQUES={
  "Peace / Serenity": "Horizontal composition, balanced symmetry, panoramic framing; high-key lighting, soft diffused daylight",
  "Cozy Domesticity / Safety": "Intimate medium shots, triangular composition, foreground framing; warm practical lighting, soft falloff",
  "Tenderness / Emotional Intimacy": "Intimate two-shots, eye-level close-ups, shallow depth of field; soft wraparound lighting, subtle bounced light",
  "Romance / Attraction": "S-curve composition, visual convergence, selective focus; golden-hour backlighting, luminous rim light",
  "Flirtation / Romantic Tension": "Asymmetrical framing, over-the-shoulder shots, expressive eyelines; soft side lighting, selective highlights",
  "Joy / Celebration": "Open composition, radial balance, expressive silhouettes; high-key lighting, luminous highlights",
  "Playfulness / Mischief": "Dynamic diagonals, exaggerated perspective, lively asymmetry; bright motivated lighting, dappled light",
  "Awkwardness / Embarrassment": "Deliberate static framing, awkward negative space, off-center subjects; understated natural lighting",
  "Hope / Relief": "Opening composition, upward leading lines, expanding spatial framing; emerging sunlight, gentle backlighting",
  "Wonder / Discovery": "Extreme wide shots, monumental scale contrast, worm's-eye perspective; volumetric lighting, radiant focal points",
  "Melancholy / Quiet Sadness": "Restrained asymmetry, negative space, distant framing; overcast lighting, subdued tonal contrast",
  "Loneliness / Isolation": "Extreme negative space, architectural framing, isolated silhouettes; distant practical lights, cool ambient lighting",
  "Nostalgia / Longing": "Layered depth, reflections, frame-within-frame; golden-hour haze, soft backlight",
  "Grief / Loss": "Static wide shots, diminished subject scale, restrained close-ups; muted low-key lighting",
  "Separation / Heartbreak": "Divided compositions, opposing eyelines, spatial barriers; split pools of light, warm-cool contrast",
  "Vulnerability / Confession": "Eye-level close-ups, intimate two-shots, delicate framing; soft window light, gentle Rembrandt lighting",
  "Shame / Guilt": "High-angle shots, enclosed framing, downward eyelines; subdued top lighting, partial facial shadows",
  "Exhaustion / Emotional Numbness": "Static composition, horizontal body lines, subdued visual hierarchy; flat overcast lighting, faint practical illumination",
  "Anxious Anticipation": "Off-center framing, directional negative space, foreground occlusion; low-key lighting, isolated practical sources",
  "Panic / Loss of Control": "Dutch angle, unstable diagonals, extreme perspective, tight cropping; harsh directional lighting, fragmented chiaroscuro",
  "Paranoia / Surveillance": "Voyeuristic framing, obstructed foregrounds, deep staging; silhouettes, narrow pools of light",
  "Ominous Stillness / Hidden Threat": "Rigid symmetry, centered composition, unsettling static framing; hard single-source lighting, tenebrism",
  "Fear / Psychological Horror": "Off-screen space, uncomfortable cropping, obscured silhouettes; tenebrism, motivated underlighting, deep enveloping shadows",
  "Shock / Sudden Revelation": "Abrupt extreme close-ups, dramatic scale shifts, visual contrast; stark chiaroscuro, sudden hard illumination",
  "Claustrophobia / Entrapment": "Tight framing, compressed spatial layers, enclosing architecture; narrow overhead lighting, dense shadows",
  "Mystery / Noir": "Deep-focus staging, layered silhouettes, asymmetrical framing; film-noir lighting, venetian-blind shadows, split lighting",
  "Anger / Confrontation": "Opposing diagonals, confrontational close-ups, aggressive foreshortening; hard side lighting, high-contrast chiaroscuro",
  "Dominance / Intimidation": "Low-angle versus high-angle contrast, hierarchical staging, imposing silhouettes; sculptural top lighting, split lighting",
  "Urgency / Pursuit": "Strong leading lines, dynamic perspective, directional framing; sharp highlights, defined silhouettes",
  "Combat / Physical Impact": "Dynamic triangular composition, strong line of action, extreme foreshortening; directional contrast, form-defining shadows",
  "Determination / Resolve": "Strong verticals, centered framing, low-angle shots; Rembrandt lighting, sculptural backlight",
  "Triumph / Heroism": "Monumental triangular composition, heroic low angles, radial balance; strong backlighting, volumetric rays",
  "Defeat / Disillusionment": "Collapsed diagonals, high-angle isolation, diminished figure scale; fading directional light, subdued contrast",
  "Dreams / Surrealism": "Floating compositions, impossible perspective, ambiguous depth; luminous haze, ethereal glow",
  "Disorientation / Unreality": "Dutch angles, distorted vanishing points, visual repetition; contradictory directional lighting, extreme contrast",
  "Epic Scale / Grandeur": "Extreme wide shots, monumental perspective, layered depth, atmospheric scale; dramatic backlighting, volumetric illumination",
  "Absurdity / Deadpan Humor": "Rigid symmetry, understated framing, unexpected scale relationships; neutral naturalistic lighting",
  "Emotional Reversal / Dramatic Turning Point": "Compositional reversal, sudden scale shifts, symmetry-to-asymmetry transitions; warm-cool and soft-hard lighting transitions"
};
return {common:"",snapshot:"",comic:"",story_page:"",catalogs:{snapshot:SNAPSHOT_TECHNIQUES,comic:COMIC_TECHNIQUES,story_page:COMIC_TECHNIQUES}};
}

// Module: review_scene
/** `atOnce`: the player has just stopped the preparation, so the window opens without asking the model about the composition. */
async function reviewScene(providedProgress=null,{atOnce=false,auto=null}={}){
 const chat=SillyTavern.getContext()?.chat;
 if(!Array.isArray(chat))throw Error('Нет контекста чата');
 if(reviewLocks.has(chat)||!dry&&typeof document!=='undefined'&&document.querySelector('#sp-imagen-review-overlay'))throw Error('Окно подготовки уже открыто.');
 reviewLocks.add(chat);try{return await reviewSceneDialog(providedProgress,{atOnce,auto});}finally{reviewLocks.delete(chat);}
}
// `auto`: nobody is asked, the same window is filled in and confirmed without being shown.
async function reviewSceneDialog(providedProgress=null,{atOnce=false,auto=null}={}){
 await libraryStore?.refresh();

  const st = SillyTavern.getContext();
  if (!st?.chatMetadata || typeof document === 'undefined')
    throw new Error('Окно доступно только внутри SillyTavern');
  const v = st.chatMetadata.variables ||= {};
  // Ручной режим используется только ОДИН раз и не влияет на обычную кнопку.
  const manualMode = v.sp_imagen_manual_mode === true;
  const oneRequest = !manualMode && (Boolean(auto) || getExtension?.()?.oneRequest?.() === true);
  v.sp_imagen_manual_mode = false;
  v.sp_imagen_preview_status = 'cancelled';
  // A manual scene is meant for one picture, so the mark must not come back from the file. The rest is saved with the choice of the player.
  if (manualMode) saveSteps.soon();
  const startChat = st.chat, startId = st.chatId;
  const scene = String(v.sp_imagen_parsed_scene || '');
  const resumeReview=v.sp_imagen_resume_review&&typeof v.sp_imagen_resume_review==='object'?v.sp_imagen_resume_review:null;
  // With one request the director finds the people in the posts itself. In the window it is a switch, a picture that starts by itself has a setting of its own.
  const choosesCast=oneRequest&&!auto;
  let openCast=auto?auto.npcs:choosesCast&&(resumeReview?resumeReview.openCast===true:getExtension?.()?.openCast?.()===true);
  // It draws people from the posts too, so an empty library is no obstacle there.
  if(!masterLibraryRaw()&&!openCast)throw noLibrary();
  const master=loadMasterLibrary({allVersions:true});let done=false,committing=false;
  let defaultComposition='', compositionExtra='', compositionCatalog={}, compositionMood='', compositionWarning='',sceneAssessment=null;
  if(!manualMode){
      const settings=loadCompositionSettings();
      if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Блок композиции должен возвращать объект common/snapshot/comic/story_page');
      const kind=validateKind(String(v.sp_imagen_active_kind||'snapshot'));
      for(const key of ['common','snapshot','comic','story_page'])if(settings[key]!==undefined&&typeof settings[key]!=='string')throw Error('Пожелания '+key+' должны быть текстом');

      compositionExtra=[settings.common||'',settings[kind]||''].map(x=>x.trim()).filter(Boolean).join('\n\n');
      compositionCatalog=settings.catalogs?.[kind]||{};
      if(!compositionCatalog||typeof compositionCatalog!=='object'||Array.isArray(compositionCatalog)||Object.values(compositionCatalog).some(x=>typeof x!=='string'))throw Error('Неверный каталог композиций '+kind);
      // Restore automatic composition selection; keep the manual fallback unchanged.
      if(oneRequest)compositionWarning='';
      else if(atOnce&&!resumeReview)compositionWarning='Композиция не подобрана: подготовку остановили. Категорию можно выбрать здесь, а можно оставить так.';
      else if(!resumeReview&&Object.keys(compositionCatalog).length){
        providedProgress?.set('Подбор композиции', 'Подбираю композиционные приёмы к сцене; это отдельный запрос к текстовой модели.');
        const result=await selectComposition(compositionCatalog,kind,scene,String(v.sp_imagen_rp_outfits||''),providedProgress?.signal);
        sceneAssessment=result?.assessment||null;
        if(SillyTavern.getContext().chat!==startChat||SillyTavern.getContext().chatId!==startId)throw Error('Чат изменился при подборе композиции.');
        if(result?.mood&&Object.hasOwn(compositionCatalog,result.mood))compositionMood=result.mood;
        compositionWarning=String(result?.warning||'');
      }
      defaultComposition=[compositionMood?'Mood: '+compositionMood+'\n'+compositionCatalog[compositionMood]:'',compositionExtra].filter(Boolean).join('\n\n');
      if(!auto)providedProgress?.set('Проверка сцены', 'Проверь композицию, сцену, одежду и персонажей.',{stoppable:false});
  }
  const suggestion=manualMode?'':String(v.sp_imagen_composition_proposal||defaultComposition);
  const normalize = x => String(x || '').normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim();

  function loadSharedLibraryAliases() {
    const parsed = master;
    const out = [];
    for (const group of [parsed?.personas || {}, parsed?.characters || {}]) {
      for (const [, entry] of Object.entries(group)) {
        const canonical = String(entry?.name || '').trim();
        if (!canonical) continue;
        const names = [canonical, ...(Array.isArray(entry?.aliases) ? entry.aliases : [])]
          .map(v => normalize(v)).filter(Boolean);
        out.push({canonical, names:[...new Set(names)]});
      }
    }
    return out;
  }
  const aliasDirectory = loadSharedLibraryAliases();
  function canonicalActorName(name) {
    const raw = String(name || '').trim();
    const norm = normalize(raw);
    if (!norm) return raw;
    for (const entry of aliasDirectory) {
      if (entry.names.some(n => n === norm)) return entry.canonical;
    }
    for (const entry of aliasDirectory) {
      if (entry.names.some(n => n.length >= 2 && (norm.startsWith(n + ' ') || n.startsWith(norm + ' ')))) return entry.canonical;
    }
    return raw;
  }
  const skipEmpty = x => /^(?:|null|undefined|unknown|none|not set|не установлено|нет|—|-)$/i.test(String(x ?? '').trim());
  const assignments = new Map();
  const assign = (who, value, source) => {
    const text = normalizeRecordedWardrobe(value);
    if (text===null || (!who&&skipEmpty(text))) return;
    // Явные "имя: одежда" и списки NPC могут содержать несколько участников.
    const chunks = text.split(/\n|;/).map(s=>s.trim()).filter(Boolean);
    if (!who && chunks.some(c=>/^[^:：]{1,55}[:：]/.test(c))) {
      for (const part of chunks) {
        const m = part.match(/^([^:：]{1,55})[:：]\s*(.+)$/);
        if (m) assign(m[1],m[2],source);
      }
      return;
    }
    const subject = normalize(who || 'не указан');
    const currentUser = normalize(st.name1), currentChar = normalize(st.name2);
    const actual = subject==='user' || subject==='persona' ? (currentUser||subject)
      : subject==='char' || subject==='character' ? (currentChar||subject) : String(who || 'не указан').trim();
    const canonicalActual = canonicalActorName(actual);
    assignments.set(normalize(canonicalActual),{name:canonicalActual, text:chunks.join('; '),source});
  };
// OUTFIT SOURCE — explicit wardrobe tags written directly in RP posts.
let wardrobeStatus = getExtension?.()?.ignoresClothesTags?.() ? 'Метки одежды не читаются: в настройках гардероба выбрано «Без меток»' : 'Одежда не найдена в прочитанных метках или включённых карточках';
let wardrobeCount = 0;
if (!manualMode) {
  const fallback = String(v.sp_imagen_rp_outfits || '');
  const canon = s => normalize(s).replace(/[_\s-]+outfit$/i,'').trim();
  const matchesPerson = (a,b) => {
    const x=canon(a), y=canon(b);
    return x===y || (x.length>2 && y.startsWith(x+' ')) ||
      (y.length>2 && x.startsWith(y+' '));
  };
  const candidates=fallback.split(/\n|;\s*(?=[^:;\n]{1,80}[_\s-]outfit\s*[:：])/i);
  for (const item of candidates) {
    const match=item.trim().match(/^([^:：\n]{1,80})\s*[:：]\s*(.*)$/);
    if (!match || !/[_\s-]outfit\s*$/i.test(match[1])) continue;
    const name=match[1].replace(/[_\s-]+outfit\s*$/i,'').trim();
    const value=normalizeRecordedWardrobe(match[2]);
    if (!name || value===null) continue;
    if ([...assignments.values()].some(a=>matchesPerson(a.name,name))) continue;
    assign(name,value,'RP wardrobe tags');
    wardrobeCount++;
  }
  wardrobeStatus = wardrobeCount
    ? 'Найдены описания одежды: ' + wardrobeCount + ' персонаж(ей)'
    : wardrobeStatus;
  const fromCloset=Array.isArray(v.sp_imagen_closet_used)?v.sp_imagen_closet_used:[];
  if (fromCloset.length) wardrobeStatus += '. Из гардероба: ' + fromCloset.map(row=>row.name+' («'+row.outfit+'»)').join(', ');
}
v.sp_imagen_wardrobe_status = wardrobeStatus;
v.sp_imagen_wardrobe_count = String(wardrobeCount);
  const outfits=(manualMode ? [] : [...assignments.values()].filter(x=>x.name && normalize(x.name)!=='не указан')).map(x=>
    `${x.name}_outfit: ${x.text}`
  ).join('\n');
  const reviewKind=v.sp_imagen_active_kind||'snapshot';
  const view=createReviewView({kind:reviewKind,manualMode,postCount:v.sp_imagen_rp_source_count||loadGen2Settings().posts[validateKind(reviewKind)]});
  const {overlay,panel,sceneEl,momentEl,outfEl,compEl,errEl,cancel,next}=view;
  const ui=createUiKit(document);
  sceneEl.value=resumeReview?.scene??scene;outfEl.value=resumeReview?.outfits??outfits;compEl.value=resumeReview?.composition??suggestion;
  momentEl.value=String(resumeReview?.momentWishes||'');
  // A page has its own framing in every panel, so the choice belongs to a single picture.
  const reviewDirector=view.frameSlot?spImagenExtension().getDirector?.(reviewKind,{includeText:false}):null;
  // Scrapbook is a snapshot too, but it always shows people close.
  const closeOnly=reviewDirector?.source==='custom'&&String(reviewDirector.prompt||'').includes(SCRAPBOOK_PROFILE_MARKER);
  const framePicker=view.frameSlot&&!closeOnly&&spImagenExtension().namesFrame?.()===true?createFramePicker(document,{value:String(resumeReview?.frame||''),fits:spImagenExtension().fitsClothesToFrame?.()===true}):null;
  if(framePicker)view.frameSlot.append(framePicker.root);
  panel.querySelector('[data-wardrobe-info]').textContent = manualMode ? 'Ручной режим' : wardrobeStatus;
  if (v.sp_imagen_parser_warning) {const w=panel.querySelector('[data-warning]');w.textContent=v.sp_imagen_parser_warning;w.style.display='block';}


  const castEntries=Object.entries({...master.personas,...master.characters});
  // A name counts only as the player wrote it, the name or an alias (Nest, 29.12.2026): «Дару» of «Дара» is asked about
  // in the NPC part, and «да» writes it among the aliases. «Марк Грей» is also found as «Марк» or «Грей»,
  // unless another person of the library has that word too.
  const detectedNpcs=manualMode?{count:0,text:'',acting:[]}:parserNpcCards(scene,new Map(castEntries),[st.name1,st.name2]);
  const inScene=exactPersonFinder(scene),wordInScene=exactWordFinder(scene);
  const ownWords=ownNameWords(castEntries.map(([id,e])=>[id,[e.name,...(e.aliases||[])]]));
  // Somebody the posts name only in another case («Дару») is ticked as before while the question waits: an unanswered
  // question does not drop the person from the picture. «Нет» takes the tick off.
  const guessed=new Set(manualMode?[]:formQuestions(scene,castEntries,Array.isArray(v.sp_imagen_name_not_same)?v.sp_imagen_name_not_same:[]).map(row=>row.id));
  const mentioned=castEntries.filter(([id,e])=>!manualMode&&(inScene([e.name,...(e.aliases||[])])||(ownWords.get(id)||[]).some(wordInScene)||guessed.has(id))||auto?.castIds?.includes(id)).map(([id])=>id);
  // A reopened draft remembers who was ticked, not who belongs to the chat: the others stay in the list, unticked.
  // Nobody looks at the list of an automatic picture: everybody named in the posts is in it, and the list of the chat stays as it was.
  // The same when the director chooses: whoever has come into the story brings the looks from the library.
  const initialRoster=auto||openCast?[...new Set([...[v.sp_imagen_chat_cast_ids,resumeReview?.castIds].flatMap(ids=>Array.isArray(ids)?ids:[]),...mentioned])]:Array.isArray(v.sp_imagen_chat_cast_ids)?[...new Set([...v.sp_imagen_chat_cast_ids,...(Array.isArray(resumeReview?.castIds)?resumeReview.castIds:[])])]:Array.isArray(resumeReview?.castIds)?resumeReview.castIds:[...new Set([...(Array.isArray(v.sp_imagen_present_ids)?v.sp_imagen_present_ids:[]),...mentioned])];
  // Every save sends the whole chat: the crosses would not answer meanwhile. The list is kept at once and saved after a pause,
  // with the window or when the page goes to the background.
  const rosterSaver=createChatSaver({getContext:()=>SillyTavern.getContext(),failed:message=>globalThis.toastr?.warning?.('Список участников не сохранился: '+message,'SP Imagen'),pause:3000,atOnce:false});
  const saveFolded=()=>{if(view.overlay.dataset.minimized==='true')void rosterSaver.flush();};
  let rosterShown=false;
  const persistRoster=async ids=>{
    if(auto)return;
    const now=SillyTavern.getContext();if(now.chat!==startChat||now.chatId!==startId)throw Error('Чат изменился');
    (now.chatMetadata.variables||={}).sp_imagen_chat_cast_ids=ids;
    // The list the window opens with is nobody's choice yet.
    if(rosterShown)rosterSaver.soon();
    rosterShown=true;
  };
  let refreshWardrobe=()=>{};
  const selectedRoster=Array.isArray(resumeReview?.castIds)?resumeReview.castIds:mentioned;
  const castManager=createChatCastPicker(document,castEntries,initialRoster,selectedRoster,persistRoster,master.organizer,()=>refreshWardrobe(),(row,id,entry,enqueue)=>{
   const current=()=>chosenLibraryVersion(entry,readLibraryPins(st)[id]);
   const control=ui.choice(versionEntries(entry).map(ver=>[ver.id,ver.label]),current());control.classList.add('ness-cast-version');control.title='Версия внешности в этом чате';control.setAttribute('aria-label','Версия '+entry.name);row.append(control);
   control.onchange=()=>{const value=control.value;control.disabled=true;void enqueue(async()=>{try{if(done)throw Error('Окно закрыто.');await libraryStore?.refresh();const live=SillyTavern.getContext();if(done||live.chat!==startChat||live.chatId!==startId)throw Error('Чат изменился.');const latest=loadMasterLibrary({allVersions:true});const record=latest.personas[id]||latest.characters[id];if(!record)throw Error('Карточка больше не существует.');await saveLibraryPin(live,()=>SillyTavern.getContext(),id,value,record);}finally{control.value=current();control.disabled=false;}});};
  });
  const castChecks=castManager.checks;
  const castSwitch=choosesCast?ui.checkbox(view.castSlot,'Режиссёр сам решает, кто в кадре',openCast):null;
  view.castSlot.appendChild(castManager.element);
  // Named in the posts, shown in this window and not ticked: the player does not want them here.
  const offered=new Set(initialRoster),castOut=()=>openCast&&!auto?mentioned.filter(id=>offered.has(id)&&!castChecks.some(x=>x.id===id&&x.cb.checked)):[];
  // Ticked although the posts do not name them, and cards written by hand: the player asks for these people.
  const castAsked=()=>{
   if(!openCast||auto)return [];
   const found=npcCardRecords(detectedNpcs.text+'\n\n'+String(v.sp_imagen_npc_draft||''));
   return mergeNpcNames(castChecks.filter(x=>x.cb.checked&&!mentioned.includes(x.id)).map(x=>actorDirectory.get(x.id)).map(entry=>entry?.promptName||entry?.name),
    npcCardRecords(npcEl.value).map(row=>row.name).filter(name=>!found.some(row=>sameNpc(row.name,name))));
  };

  const storedNpcDraft=String(v.sp_imagen_npc_draft||'');
  const savedChoice=v.sp_imagen_npc_review_choice;
  const savedNpc=resumeReview?.npc??savedChoice?.npc;
  const useParserNpcs=savedNpc===undefined&&detectedNpcs.count>0&&!storedNpcDraft.trim();
  // A card in the list permits the person, so a picture that starts by itself with NPCs switched off has none.
  const noNpcs=Boolean(auto)&&!auto.npcs;
  const keptNpc=noNpcs?'':savedNpc??(manualMode?'':useParserNpcs?detectedNpcs.text:storedNpcDraft);
  // People of new posts join the list kept from the last picture or from the model, unless the player removed them there.
  // A reopened review stays as the player left it. Only the people shown count as seen: a removed one is excluded
  // from the picture, and nobody is excluded unseen.
  const initialNpc=!noNpcs&&!manualMode&&!resumeReview&&!useParserNpcs&&detectedNpcs.count>0?mergeNpcSuggestions(keptNpc,detectedNpcs.text,savedNpc!==undefined?savedChoice?.seen||[]:[]):keptNpc;
  let npcSeen=mergeNpcNames(resumeReview?.npcSeen||[],savedChoice?.seen||[],npcCardRecords(initialNpc).map(row=>row.name));
  const npcInfo=ui.note(view.npcSlot,'Список NPC — твой выбор. Режиссёр включает подходящих сцене NPC из списка и полностью исключает удалённых.'+(useParserNpcs?' Из парсера: '+detectedNpcs.count+'.':''));
  const npcEl=createNpcCards(document,()=>refreshWardrobe(),name=>{npcSeen=mergeNpcNames(npcSeen,[name]);});npcEl.value=initialNpc;view.npcSlot.appendChild(npcEl.element);
  const npcActions=ui.row(view.npcSlot);
  const npcAdd=ui.button('+ NPC',npcActions,()=>npcEl.add('','',true));
  const npcSuggest=ui.button('Предложить NPC по постам',npcActions);
  const actorDirectory=new Map(castEntries);
  const wardrobeReview=createWardrobeReview({ui,parent:view.wardrobeSlot,sceneEl,outfEl,saved:resumeReview?.wardrobeReview,assessment:sceneAssessment,later:oneRequest,getActors:()=>{
   const selected=castChecks.filter(x=>x.cb.checked).map(x=>x.id);
   const actors=selected.map(id=>({id,name:actorDirectory.get(id)?.name||id,matches:name=>findCharacter(actorDirectory,{name})?.id===id}));
   const npcText=npcEl.value,npcBlocks=[...npcText.matchAll(/^NPC:\s*([^\r\n]+)\r?$/gm)];
   for(let index=0;index<npcBlocks.length;index++){
    const match=npcBlocks[index],name=match[1].trim(),key=normalizeCharacterName(name);
    if(!key||actors.some(a=>a.matches(name)))continue;
    const body=npcText.slice(match.index+match[0].length,npcBlocks[index+1]?.index??npcText.length);
    const wear=body.match(/^(?:Clothing|Outfit|Одежда)\s*:\s*([^\r\n]*)/im)?.[1];
    const id='npc:'+key;if(actors.some(a=>a.id===id))continue;
    actors.push({id,name,wear,matches:value=>normalizeCharacterName(value)===key});
   }
   return actors;
  }});
  if(castSwitch){
   const castNote=castManager.element.querySelector('.ness-note'),castWords=castNote.textContent;
   const tell=()=>{
    castNote.textContent=openCast?'Режиссёр прочитает посты и покажет столько людей, сколько нужно сцене. У отмеченных внешность возьмётся из библиотеки. Сними галочку, и этого персонажа в кадре не будет.':castWords;
    npcInfo.textContent=openCast?'NPC режиссёр найдёт в постах сам, отдельный запрос не нужен. '+(detectedNpcs.count?'Ниже те, чьи имена уже нашлись. ':'')+'Удали карточку, и этого NPC в кадре не будет. Внешность можно вписать в карточку. Подобрать её заранее стоит ещё одного запроса.':npcWords;
    npcSuggest.textContent=openCast?'Подобрать внешность заранее':npcSuggestWords;
   };
   const npcWords=npcInfo.textContent,npcSuggestWords=npcSuggest.textContent;
   castSwitch.onchange=()=>{
    openCast=castSwitch.checked;tell();refreshWardrobe();
    // Those who are named in the posts and were not in the list of the chat yet. Whoever was taken out of it here stays out.
    if(openCast)void castManager.flush().then(()=>{if(done||!openCast)return;const more=mentioned.filter(id=>!offered.has(id));return Promise.resolve(castManager.add(more)).then(()=>{for(const id of castManager.rosterIds)offered.add(id);});});
   };
   tell();
  }
  const wardrobeBuffer=createCastWardrobeBuffer();
  const currentWardrobeCast=()=>buildApprovedDirectorCast(castChecks.filter(x=>x.cb.checked).map(x=>x.id),actorDirectory,npcEl.value);
  const libraryIndex=libraryNameIndex(actorDirectory);
  // With an open cast the clothes of people outside the library stay; a library character who is not here brings nothing, a removed NPC neither.
  const dressedCast=()=>{
   const cast=currentWardrobeCast();if(!openCast)return cast;
   const out=rejectedNpcNames(mergeNpcNames(npcSeen,npcCardRecords(npcEl.value).map(row=>row.name)),npcEl.value,cast);
   const away=libraryPerson(libraryIndex,id=>!cast.actors.has(id));
   return {...cast,resolve:name=>cast.resolve(name)||(!away(name)&&!out.some(gone=>sameNpc(gone,name))?{name}:null)};
  };
  refreshWardrobe=()=>{
   const visible=wardrobeBuffer.refresh(outfEl.value,dressedCast());
   if(visible!==outfEl.value)outfEl.value=visible;
   wardrobeReview.refresh();
  };
  refreshWardrobe();
  // New people of the scene are offered «В библиотеку», and another case of a library name is a question,
  // never a guess (Nest, 29.12.2026). The answers are kept for this chat.
  const npcApi=getExtension?.()?.npcRecord,layoutApi=getExtension?.()?.tagLayout;
  let libraryPeople=castEntries.slice(),npcWindowStop=null,offersTimer=null;
  const npcSaver=createChatSaver({getContext:()=>SillyTavern.getContext(),failed:message=>globalThis.toastr?.warning?.('Ответ про NPC не сохранился: '+message,'SP Imagen'),pause:3000,atOnce:false});
  const chatList=key=>{const list=SillyTavern.getContext().chatMetadata?.variables?.[key];return Array.isArray(list)?list.filter(item=>typeof item==='string'):[];};
  const keepAnswer=(key,value)=>{
   const now=SillyTavern.getContext();if(now.chat!==startChat||now.chatId!==startId)throw Error('Чат изменился. Открой окно заново.');
   (now.chatMetadata.variables||={})[key]=[...new Set([...chatList(key),...[].concat(value)])];npcSaver.soon();
  };
  const openNpcLayout=written=>{
   let state={base:String(written.entry.base||''),ranges:[],selections:{}},stop=null,dialog;
   try{dialog=createNessChildDialog(document,view.panel,{title:'Разложить по ракурсам · '+written.name,marker:'data-tag-layout',onClose:()=>stop?.()});}
   catch(e){globalThis.toastr?.info?.(String(e?.message||e),'SP Imagen');return;}
   // The window waits for the library: a failed save leaves the card as it was, and «Разложить» can be pressed again.
   const board={readBase:()=>({...state}),takeLayout:async next=>{
    const wanted={base:next.base,ranges:next.ranges||[],selections:next.selections||{}};
    await npcApi.layout(written.id,wanted,state.base);
    state=wanted;
    const entry=actorDirectory.get(written.id);
    if(entry){entry.base=state.base;entry.appearanceRanges=state.ranges;entry.appearanceSelections=state.selections;}
    written.entry.base=state.base;
    return true;
   }};
   stop=openTagLayoutWindow({dialog,board,api:layoutApi,name:written.name,format:written.entry.appearanceFormat==='prose'?'prose':'tags'}).stop;
  };
  const openNpcRecord=row=>{
   let dialog;
   try{dialog=createNessChildDialog(document,view.panel,{title:'NPC в библиотеку',marker:'data-npc-record',onClose:()=>{npcWindowStop?.();npcWindowStop=null;}});}
   catch(e){globalThis.toastr?.info?.(String(e?.message||e),'SP Imagen');return;}
   const card=npcCardRecords(npcEl.value).find(item=>sameNpc(item.name,row.name)),looks=card?parseNpcCard(card.raw):{appearance:row.appearance,clothing:row.clothing};
   npcWindowStop=openNpcRecordWindow({dialog,api:{prompt:npcApi.prompt,ask:layoutApi.ask,jailbreak:layoutApi.jailbreak,wasCut:layoutApi.wasCut,save:npcApi.save,hang:npcApi.hang},
    seed:{name:row.name,tags:row.tags,appearance:looks.appearance||row.appearance,clothing:looks.clothing||row.clothing||hudClothes(sceneEl.value,row.name)||hudClothes(scene,row.name),confirmed:row.confirmed},
    chat:SillyTavern.getContext().chat,
    onSaved:written=>{
     if(done)return;
     libraryPeople.push([written.id,written.entry]);actorDirectory.set(written.id,written.entry);
     // The library card stands for the person now: the NPC card of the same name would put them in twice.
     const names=[written.name,...(written.entry.aliases||[])],cards=npcCardRecords(npcEl.value),left=cards.filter(item=>!names.some(name=>sameNpc(item.name,name)));
     const removedCard=left.length!==cards.length;
     if(removedCard)npcEl.value=left.map(item=>item.raw).join('\n\n');
     void castManager.include(written.id,written.entry,written.color);
     offers?.refresh();
     return {removedCard};
    },
    onLayout:openNpcLayout}).stop;
  };
  const offers=npcApi&&layoutApi&&!manualMode?createNpcOffers({ui,parent:view.npcSlot,
   read:()=>({scene,people:libraryPeople,cards:npcCardRecords(npcEl.value),maws:mawsPeople(SillyTavern.getContext().chatMetadata),skip:[st.name1,st.name2],declinedNames:chatList('sp_imagen_npc_not_record'),declinedForms:chatList('sp_imagen_name_not_same')}),
   onRecord:row=>{if(!done)openNpcRecord(row);},
   onDismiss:name=>keepAnswer('sp_imagen_npc_not_record',name),
   onAlias:async question=>{
    const record=await npcApi.addAlias(question.id,question.words);if(done)return;
    // A word the player took off is somebody else: not asked again in this chat.
    if(question.skipped?.length)keepAnswer('sp_imagen_name_not_same',question.skipped.map(word=>question.id+'|'+word));
    libraryPeople=libraryPeople.map(([id,entry])=>id===question.id?[id,record]:[id,entry]);actorDirectory.set(question.id,record);
    await castManager.include(question.id,record);
   },
   onNotSame:question=>{
    keepAnswer('sp_imagen_name_not_same',question.words.map(word=>question.id+'|'+word));
    const word=question.words[0];
    if(!npcCardRecords(npcEl.value).some(item=>question.words.some(other=>sameNpc(item.name,other))))npcEl.add(word,'',true);
    // Ticked only by that guess: the tick comes off. Named as written somewhere in the posts: it stays.
    const entry=libraryPeople.find(([id])=>id===question.id)?.[1];
    if(entry&&!inScene([entry.name,...(entry.aliases||[])])&&!(ownWords.get(question.id)||[]).some(wordInScene))castManager.untick(question.id);
   }}):null;
  if(offers)view.npcSlot.insertBefore(offers.element,npcEl.element);
  {const wardrobeOnly=refreshWardrobe;refreshWardrobe=()=>{wardrobeOnly();if(!offers||done)return;clearTimeout(offersTimer);offersTimer=setTimeout(()=>{if(!done)offers.refresh();},250);};}
  let npcStop=null,moodStop=null;
  npcSuggest.onclick=async()=>{
    if(npcStop){npcStop.abort();return;}
    if(done)return;
    const now=SillyTavern.getContext();if(now.chat!==startChat||now.chatId!==startId){npcInfo.textContent='Чат изменился. Открой окно заново.';return;}
    const previousText=npcEl.value;
    const npcTitle=npcSuggest.textContent;npcStop=new AbortController();npcSuggest.textContent='Остановить';next.disabled=true;npcInfo.textContent='Подбираю NPC по постам…';
    try{
      v.sp_imagen_npc_request_scene=sceneEl.value.trim();
      if(done)return;await prepareNpc({isActive:()=>!done,signal:npcStop.signal});
      if(done)return;
      if(SillyTavern.getContext().chat!==startChat||SillyTavern.getContext().chatId!==startId){npcInfo.textContent='Чат изменился; результат не подставлен.';return;}
      if(npcEl.value!==previousText){npcInfo.textContent='Текст NPC изменён вручную во время запроса — оставлен без замены.';return;}
      if(typeof v.sp_imagen_npc_draft==='string'){
       const suggested=v.sp_imagen_npc_draft;
       npcEl.value=mergeNpcSuggestions(npcEl.value,suggested,npcSeen);
       npcSeen=mergeNpcNames(npcSeen,npcCardRecords(suggested).map(row=>row.name));
      }
      npcInfo.textContent=String(v.sp_imagen_npc_status||'Проверь NPC.')+' Ручной выбор сохранён; удалённые NPC не восстановлены.';
    }catch(e){if(!done)npcInfo.textContent='NPC: '+String(e?.message||e)+'. Можно заполнить вручную.';}
    finally{npcStop=null;if(!done){npcSuggest.textContent=npcTitle;next.disabled=false;}}
  };

  // The original catalogue stays available even if automatic selection fails.
  if(!manualMode&&Object.keys(compositionCatalog).length){
    const compositionSelect=document.createElement('select');compositionSelect.className='ness-input';
    const empty=document.createElement('option');empty.value='';empty.textContent=oneRequest?'✦ Режиссёр подберёт сам':'Выбери категорию';compositionSelect.appendChild(empty);
    for(const mood of Object.keys(compositionCatalog)){const option=document.createElement('option');option.value=mood;option.textContent=mood;compositionSelect.appendChild(option);}
    compositionSelect.value=compositionMood;
    ui.field(view.compControls,'Категория композиции',compositionSelect);
    const compositionInfo=document.createElement('p');compositionInfo.className='ness-note';compositionInfo.textContent=compositionWarning||(oneRequest?'Лишний запрос не тратится: режиссёр выберет композицию вместе со сценой. Можно и сразу указать категорию или вписать пожелания ниже.':'Приёмы из исходной библиотеки. Выбор категории заменит текст ниже; его можно отредактировать.');
    view.compControls.appendChild(compositionInfo);
    compositionSelect.onchange=()=>{const mood=compositionSelect.value;compEl.value=[mood?'Mood: '+mood+'\n'+compositionCatalog[mood]:'',compositionExtra].filter(Boolean).join('\n\n');};
    const chooseMood = ui.button(oneRequest?'◈ Подобрать сейчас · ещё один запрос':'◈ Подобрать композицию по сцене',view.compControls,undefined,'quiet');
    chooseMood.onclick=async()=>{
      if(moodStop){moodStop.abort();return;}
      if(done)return;
      const moodTitle=chooseMood.textContent;moodStop=new AbortController();chooseMood.textContent='Остановить';compositionInfo.textContent='Подбираю композицию по сцене…';
      try{
        const current=SillyTavern.getContext();
        if(current.chat!==startChat||current.chatId!==startId)throw Error('Чат изменился.');
        const sceneAtRequest=sceneEl.value,wardrobeAtRequest=outfEl.value;
        const result=await selectComposition(compositionCatalog,validateKind(String(v.sp_imagen_active_kind||'snapshot')),sceneAtRequest.trim(),wardrobeAtRequest,moodStop.signal);
        if(done||SillyTavern.getContext().chat!==startChat||SillyTavern.getContext().chatId!==startId)return;
        if(sceneEl.value===sceneAtRequest&&outfEl.value===wardrobeAtRequest)wardrobeReview.setAssessment(result?.assessment||null);
        if(result?.mood && Object.hasOwn(compositionCatalog,result.mood)){
          compositionSelect.value=result.mood;
          compositionSelect.onchange();
          compositionInfo.textContent='Композиция предложена. Текст ниже можно изменить вручную.';
        }else compositionInfo.textContent=result?.warning||'Категория не выбрана. Можно выбрать вручную.';
      }catch(e){if(!done)compositionInfo.textContent=moodStop.signal.aborted?'Подбор остановлен. Можно выбрать категорию вручную.':'Подбор не удался: '+String(e?.message||e);}
      finally{moodStop=null;if(!done)chooseMood.textContent=moodTitle;}
    };
  }



  const previousFocus=document.activeElement;
  let onChatSwitch=()=>{};
  const stopViewportTracking=auto?()=>{}:mountDialog(overlay,()=>onChatSwitch());

  // Не вызывать клавиатуру и скачок прокрутки сразу при открытии на телефоне.
  if (!auto && !(window.matchMedia && window.matchMedia('(max-width: 767px), (pointer: coarse)').matches)) sceneEl.focus();
  return await new Promise((resolve,reject)=>{
    let asking=false;
    const onKey=e=>{if(document.querySelector('.spi-guide-explain-overlay'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();void askCancel();}};
    const close=(status,force=false)=>{
      if(done||(committing&&!force))return;done=true;npcStop?.abort();moodStop?.abort();npcWindowStop?.();clearTimeout(offersTimer);wardrobeReview.dispose();castManager.dispose();document.removeEventListener('spi-window-folded',saveFolded);void rosterSaver.flush();void npcSaver.flush();
      document.removeEventListener('keydown',onKey,true);
      stopViewportTracking();overlay.remove();if(!auto)previousFocus?.focus?.();resolve(status);
    };
    const reviewSnapshot=()=>({
      scene:sceneEl.value,outfits:wardrobeBuffer.snapshot(outfEl.value),composition:compEl.value,momentWishes:momentEl.value,frame:framePicker?.value||'',
      npc:npcEl.value,npcSeen:mergeNpcNames(npcSeen,npcCardRecords(npcEl.value).map(row=>row.name)),castIds:castChecks.filter(x=>x.cb.checked).map(x=>x.id),
      manualMode,wardrobeReview:wardrobeReview.snapshot(),...(openCast?{openCast:true,castOut:castOut()}:{})
    });
    const askCancel=async()=>{
      if(done||committing||asking)return;
      const live=SillyTavern.getContext(),index=activePostIndex(live);
      if(index<0||live.chat!==startChat||live.chatId!==startId){close('cancelled');return;}
      asking=true;
      try{
        const keep=await confirmKeepingDraft(panel,panel.querySelector('[data-review-actions]'),'данные подготовки');
        if(keep===null)return;
        if(keep&&swipedAway(live)){globalThis.toastr?.warning?.(SCENE_SWIPED,'SP Imagen');return;}
        if(SillyTavern.getContext().chat===startChat&&SillyTavern.getContext().chatId===startId&&!swipedAway(live)){
          if(keep)savePostDraft(live,index,{
            kind:v.sp_imagen_active_kind||'snapshot',stage:'reviewed',
            parser:parserDraftFromVariables(v),review:reviewSnapshot()
          });
          else discardPostDraft(live,index);
          // The draft sends the chat with the list in it. A save still on its way would make SillyTavern give that one up, so the chat is saved once more after it.
          if(rosterSaver.forget())rosterSaver.soon();
        }
        if(keep){const saved=reviewSnapshot();v.sp_imagen_npc_review_choice={npc:saved.npc,seen:saved.npcSeen};}
        else delete v.sp_imagen_npc_review_choice;
        delete v.sp_imagen_resume_review;
        close('cancelled');
      }finally{asking=false;}
    };
    onChatSwitch=()=>close('cancelled',true);
    // A folded window lets the player go to another chat: the list is saved before that.
    if(!auto)document.addEventListener('spi-window-folded',saveFolded);
    if(!auto)document.addEventListener('keydown',onKey,true);
    cancel.onclick=()=>void askCancel();
    panel.querySelector('.ness-close-dialog').onclick=()=>cancel.click();
    overlay.onclick=e=>{if(e.target===overlay)void askCancel();};
    const confirm=next.onclick=async()=>{
      if(done||next.disabled)return;
      errEl.style.display='none';
      const hasScene = Boolean(sceneEl.value.trim());
      if (!hasScene) {
        errEl.textContent=manualMode ? 'Напиши описание своей сцены.' : 'Добавь хотя бы краткое описание сцены.';
        errEl.style.display='block';return;
      }
      const now=SillyTavern.getContext();
      if(now.chatId!==startId || now.chat!==startChat){
        errEl.textContent='Чат изменился. Закрой окно и запусти кнопку заново.';errEl.style.display='block';return;
      }
      next.disabled=true;cancel.disabled=true;committing=true;
      try {
        const vars=now.chatMetadata.variables ||= {};
        await castManager.flush();
        await rosterSaver.forget(); // everything is saved below
        if (done || SillyTavern.getContext().chat !== startChat || SillyTavern.getContext().chatId !== startId)
          throw Error('Чат изменился. Подготовка отменена.');
        if(swipedAway(now))throw Error(SCENE_SWIPED);
        // Scene, wardrobe and the edited composition field are sent explicitly to Director.
        vars.sp_imagen_present_ids=castChecks.filter(x=>x.cb.checked).map(x=>x.id);
        vars.sp_imagen_tracker_npcs=npcEl.value.trim();
        vars.sp_imagen_npc_review_choice={npc:vars.sp_imagen_tracker_npcs,seen:reviewSnapshot().npcSeen};
        vars.sp_imagen_npc_excluded=rejectedNpcNames(vars.sp_imagen_npc_review_choice.seen,vars.sp_imagen_tracker_npcs,currentWardrobeCast());
        vars.sp_imagen_tracker_scene=sceneEl.value.trim();
        vars.sp_imagen_tracker_outfits=approvedWardrobeText(openCast?wardrobeBuffer.snapshot(outfEl.value):outfEl.value,dressedCast()); // может быть пустым!
        vars.sp_imagen_one_request=oneRequest;
        vars.sp_imagen_pick_mood=oneRequest&&Object.keys(compositionCatalog).length>0&&!/^Mood: \S/m.test(compEl.value);
        vars.sp_imagen_open_cast=openCast;
        vars.sp_imagen_cast_out=castOut();
        vars.sp_imagen_cast_asked=castAsked();
        vars.sp_imagen_wardrobe_review=wardrobeReview.snapshot();
        vars.sp_imagen_composition_wishes=compEl.value.trim();
        vars.sp_imagen_moment_wishes=momentEl.value.trim();
        vars.sp_imagen_frame=framePicker?.value||'';
        vars.sp_imagen_run_ticket='imagen_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
        vars.sp_imagen_prepared_ticket='';
        vars.sp_imagen_structured_library='';
        vars.sp_imagen_preview_status='approved';
        const index=activePostIndex(now);
        if(index>=0&&!dry)savePostDraft(now,index,{
          kind:vars.sp_imagen_active_kind||'snapshot',stage:'reviewed',
          parser:parserDraftFromVariables(vars),review:reviewSnapshot()
        });
        delete vars.sp_imagen_resume_review;
        saveSteps.soon();
        committing=false;close('approved');
      }catch(e){
        now.chatMetadata.variables.sp_imagen_preview_status='cancelled';
        if(SillyTavern.getContext().chatId===startId)rosterSaver.soon();
        errEl.textContent='Ошибка сохранения: '+String(e?.message||e);errEl.style.display='block';
        committing=false;next.disabled=false;cancel.disabled=false;
      }
    };
    // The reason goes first: closing the window answers the promise, and whatever comes after that is lost.
    const giveUp=(reason,more={})=>{reject(Object.assign(Error(reason),more));close('cancelled',true);};
    if(auto&&!openCast&&!currentWardrobeCast().actors.size)giveUp('В постах нет ни одного персонажа из библиотеки, а NPC выключены. Картинка не заказана. Включи NPC в «Быстром режиме» или добавь персонажа в библиотеку.');
    else if(auto)void confirm().then(()=>{
      if(done)return;
      const now=SillyTavern.getContext();
      if(now.chat!==startChat||now.chatId!==startId)giveUp('Открыт другой чат, поэтому работа остановлена. Картинка не заказана.');
      else if(swipedAway(now))giveUp('Этот вариант ответа перелистнули.',{quiet:true}); // the player did it, there is nothing to report
      else giveUp(errEl.textContent.replace(/^Ошибка сохранения: /u,'')||'Подготовка не удалась.');
    },error=>giveUp(String(error?.message||error)));
  });

}

// Module: prepare_library
// The approved checkboxes define the visible cast independently of appearance sources.
function buildApprovedDirectorCast(presentIds,directory,npcText){
 const active=Array.isArray(presentIds),selected=new Set(presentIds||[]);
 const actors=new Map([...directory].filter(([id])=>selected.has(id)));
 const source=String(npcText||'').trim();
 const headers=[...source.matchAll(/^NPC:[ \t]*([^\r\n]+)\r?$/gm)];
 const blocks=[];
 for(let i=0;i<headers.length;i++){
  const header=headers[i],name=header[1].trim();
  if(!name)continue;
  const alternate=name.match(/^(.+?)\s+\(([^()]+)\)$/u);
  const names=[...new Set([name,...(alternate?[alternate[1].trim(),alternate[2].trim()]:[])])];
  const known=names.map(value=>findCharacter(directory,{name:value})).filter(Boolean);
  // An unchecked library actor cannot be restored through an NPC card.
  if(active&&known.some(match=>!selected.has(match.id)))continue;
  blocks.push(source.slice(header.index,headers[i+1]?.index??source.length).trim());
  if(known.length)continue;
  const id='npc:'+normalizeCharacterName(name);
  if(!actors.has(id))actors.set(id,{name,aliases:names.slice(1)});
 }
 const resolve=name=>findCharacter(actors,{name});
 const npc=active?blocks.join('\n\n'):source;
 const listing=[...actors.values()].map(record=>JSON.stringify({
  name:record.promptName||record.name,
  aliases:[...new Set([record.name,...(record.aliases||[])].filter(Boolean).filter(name=>name!==(record.promptName||record.name)))]
 })).join('\n');
 return {active,actors,resolve,npc,listing:listing||'(No approved participants.)'};
}
const APPROVED_CAST_RULE='\n\nFINAL APPROVED CAST — STRICT PRIORITY\nAPPROVED IMAGE CAST is the complete, exclusive list of participants permitted in the illustration. This list overrides RP mentions, composition wishes, sample characters, dialogue and additional artistic rules about who appears. Show only approved characters/personas and explicitly confirmed NPCs. Do not depict anyone else, even as a background person, silhouette, reflection, body part, inset, unnamed extra or renamed NPC. Do not describe excluded participants in opening, scene, borders, character actions, speech bubbles, lettering or terminal text. USER-EXCLUDED NPCS identifies explicit removals, even if RP POSTS still contains their names, appearance records, dialogue, actions or a composition suggestion involving them. Treat each removal as a hard visual exclusion: do not refer to that NPC by name, alias, role, pronoun, implied offscreen presence, body part or interaction. Remove dependent dialogue, gaze targets, contact, gestures and props in use by that NPC; retain independent setting and actions supported by the RP. Recompose the entire selected instant or beat around the approved cast, choosing a coherent crop, perspective and remaining established actions. If the original framing cannot work, choose a supported detail or reaction of approved participants. Never replace the excluded NPC with a generic extra, transfer their actions, or invent an interaction. An NPC manually added or retained in the confirmed NPC field is an affirmative permission and should be depicted when the selected established scene logically supports their presence; never disregard that field merely because a library ID is absent. Use the approved identity names; aliases refer to the same participant. An approved NPC with explicit appearance data from RP POSTS or CONFIRMED NPC APPEARANCE AND CLOTHING is eligible, not mandatory: include them when physically present in the selected instant or depicted story beat and relevant to a coherent visible composition. A stored appearance record by itself is not evidence of physical presence. For each visible NPC, create exactly one separate character entry (a characters array object in structured JSON, or one pipe-delimited character section in legacy output); set the correct subject category and identity, copy established visible English appearance fragments directly, translate non-English facts faithfully, and use that NPC’s own current wardrobe, pose, expression and gaze. A leading single-subject count tag such as 1girl supplies the subject category, not an extra appearance trait. Never invent or use NESS_VIS or NESS_SKIN markers for NPCs without a matching prepared library record. Do not omit a relevant approved NPC just because they have no library macro. Do not add a character solely because they are mentioned in RP. Keep the selected profile, artistic composition, continuity, text mode and output schema. If the approved list is empty, make an environment-only illustration with no character entries or speech bubbles.';
function libraryNamesOf(record){
 return [record?.name,record?.promptName,...(Array.isArray(record?.aliases)?record.aliases:[])].filter(name=>typeof name==='string'&&name.trim());
}
// Every name of the library and who has it, built once: the clothes are looked through at every key press.
function libraryNameIndex(directory){
 const whole=new Map(),single=new Map(),note=(map,name,id)=>{for(const key of characterNameKeys(name)){if(!map.has(key))map.set(key,new Set());map.get(key).add(id);}};
 for(const [id,record] of directory)for(const name of [id,...libraryNamesOf(record)])note(whole,name,id);
 for(const [id,words] of ownNameWords([...directory].map(([id,record])=>[id,libraryNamesOf(record)])))for(const word of words)note(single,word,id);
 return {whole,single};
}
// Whether a name means one of the people `away` tells about, also by a single word of the full name («Mark» of «Mark Kremensky»)
// or with a surname added («Mira Podgornaya» for «Mira»). «Mira's mother» is somebody else.
function libraryPerson(index,away){
 const hit=(map,key)=>[...(map.get(key)||[])].some(away);
 return name=>{
  const raw=String(name??'').trim(),keys=characterNameKeys(raw);
  if(keys.some(key=>hit(index.whole,key)))return true;
  if(!/^\p{Lu}/u.test(raw))return false;
  if(keys.some(key=>hit(index.single,key)))return true;
  return /^\p{Lu}[\p{L}\p{M}-]*(?: \p{Lu}[\p{L}\p{M}-]*)+$/u.test(raw)&&keys.some(key=>key.split(' ').some((_,at,words)=>{const part=words.slice(0,at).join(' ');return part.length>=3&&hit(index.whole,part);}));
 };
}
// The director chose the people itself: only those the player has taken out are refused.
function openCastGate(cast,directory,outIds){
 const gone=new Set((Array.isArray(outIds)?outIds:[]).filter(id=>directory.has(id)&&!cast.actors.has(id))),isOut=libraryPerson(libraryNameIndex(directory),id=>gone.has(id));
 return {...cast,active:gone.size>0,out:[...gone].map(id=>directory.get(id)).map(record=>record.promptName||record.name),resolve:name=>cast.resolve(name)||(isOut(name)?null:{name})};
}
// Wardrobe is keyed by its owner, not by whether the name occurs in RP.
function splitCastWardrobe(text){
 const source=String(text||'');
 const headers=[...source.matchAll(/^[ \t]*([^\r\n]+?)[_ \t-]+outfit[ \t]*[:：][ \t]*/gimu)];
 return headers.map((header,i)=>({
  name:header[1].trim(),
  wear:source.slice(header.index+header[0].length,headers[i+1]?.index??source.length).trim(),
  raw:source.slice(header.index,headers[i+1]?.index??source.length).trim()
 }));
}
function approvedWardrobeText(text,cast,transform=null){
 if(!cast.active)return String(text||'');
 return splitCastWardrobe(text).filter(row=>cast.resolve(row.name)).map(row=>{
  const wear=transform?transform(row.name,row.wear):row.wear;
  return wear===row.wear?row.raw:row.name+'_outfit: '+wear;
 }).join('\n');
}
// Keep hidden wardrobe records in the review only so rechecking restores edits.
function createCastWardrobeBuffer(){
 let hidden=[];
 return {
  refresh(text,cast){
   if(!cast.active)return String(text||'');
   const records=[...hidden,...splitCastWardrobe(text)];
   hidden=records.filter(row=>!cast.resolve(row.name));
   return records.filter(row=>cast.resolve(row.name)).map(row=>row.raw).join('\n');
  },
  snapshot(text){return [...hidden.map(row=>row.raw),String(text||'').trim()].filter(Boolean).join('\n');}
 };
}
function verifyApprovedDirectorCast(prompt,cast){
 if(!cast.active)return;
 const visual=String(prompt||'').split(/\r?\n[ \t]*\r?\nText:\s*/u)[0];
 const sections=[...visual.matchAll(/\|\s*(?:boy|girl|cat|dog|other)\s*,\s*([^,;|\r\n]+)/giu)];
 const invalid=sections.map(match=>match[1].trim()).filter(name=>!cast.resolve(name));
 if(invalid.length)throw Error('Режиссёр добавил неотмеченных участников: '+[...new Set(invalid)].join(', ')+'. Проверь список участников и повтори подготовку.');
}
// Read explicit height facts before visibility markers expand the fixed appearance.
function extractDirectorHeight(base){
 const numberPattern='(?:\\d+(?:[.,]\\d+)?\\s*(?:centimet(?:er|re)s?|cm|см|met(?:er|re)s?|m|м)|\\d+\\s*(?:[\\u0027′’]|ft\\.?|feet)\\s*(?:\\d{1,2}\\s*(?:["″”]|in\\.?|inches?))?)';
 const numeric=new Set(),descriptive=new Map();
 const normalizeTag=tag=>{
  let value=tag.trim();
  for(let i=0;i<8;i++){
   const next=value.replace(/^\s*(?:\{([\s\S]*)\}|\[([\s\S]*)\]|\(([\s\S]*)\)|[+-]?\d+(?:\.\d+)?::([\s\S]*?)::)\s*$/u,(_,a,b,c,d)=>(a??b??c??d).trim());
   if(next===value)break;value=next;
  }
  return value;
 };
 const addNumber=raw=>{
  const metric=raw.match(/^(\d+(?:[.,]\d+)?)\s*(centimet(?:er|re)s?|cm|см|met(?:er|re)s?|m|м)$/iu);
  const imperial=raw.match(/^(\d+)\s*(?:['′’]|ft\.?|feet)\s*(?:(\d{1,2})\s*(?:["″”]|in\.?|inches?))?$/iu);
  const inches=imperial?Number(imperial[2]||0):0;
  if(imperial&&inches>=12)return;
  const cm=metric?Number(metric[1].replace(',','.'))*(/^(?:m|м|met(?:er|re)s?)$/iu.test(metric[2])?100:1):imperial?(Number(imperial[1])*12+inches)*2.54:NaN;
  if(Number.isFinite(cm)&&cm>0)numeric.add(Math.round(cm*100)/100);
 };
 const qualifier='(?:(?:slightly|noticeably|significantly|considerably|rather|quite|very|extremely|exceptionally|unusually|particularly|remarkably|somewhat)\\s+)?';
 const heightTag=new RegExp('^(?:'+qualifier+'(?:(?:above|below)[ -]average[ -]height|average[ -]height|tall|short|taller|shorter)(?:\\s+than\\s+(?:others|average|most\\s+(?:people|others)))?(?:\\s+(?:adult\\s+)?(?:man|woman|male|female|person|character))?|(?:of\\s+)?(?:average|above[ -]average|below[ -]average|tall|short|medium)[ -](?:height|stature)|'+qualifier+'(?:tall|short)[ -]stature)$','iu');
 for(const fragment of String(base||'').split(/(?<!\d),|,(?!\d)|[;\r\n]/u)){
  const original=fragment.trim(),tag=normalizeTag(original);
  if(!tag)continue;
  const exact=tag.match(new RegExp('^(?:height\\s*[:=]?\\s*|рост\\s*[:=]?\\s*)?('+numberPattern+')(?:\\s+tall|\\s+in\\s+height)?$','iu'));
  if(exact)addNumber(exact[1]);
  else{
   const stated=new RegExp('(?:\\bheight\\s*(?:is|of|[:=])?\\s*|\\bstands?\\s+(?:at\\s+)?|(?:^|\\s)рост\\s*[:=]?\\s*)('+numberPattern+')(?![\\p{L}\\d])|('+numberPattern+')\\s+(?:tall|in\\s+height)\\b','giu');
   for(const match of tag.matchAll(stated))addNumber(match[1]||match[2]);
  }
  const clean=tag.replace(/^(?:height|stature)\s*[:=]\s*/iu,'');
  if(heightTag.test(clean))descriptive.set(clean.toLowerCase(),original);
  else{
   const prose=tag.match(new RegExp('(?:\\b(?:is|of|has)\\s+|\\bheight\\s*[:=]\\s*)('+qualifier+'(?:(?:above|below)[ -]average[ -]height|average[ -]height|tall|short|taller\\s+than\\s+others|shorter\\s+than\\s+others))(?=\\s*(?:[.!?]?$|\\b(?:and|with|for)\\b))','iu'));
   if(prose)descriptive.set(prose[1].toLowerCase(),prose[1]);
  }
 }
 const heights=[...numeric];
 const cm=heights.length&&Math.max(...heights)-Math.min(...heights)<=1?heights[0]:null;
 return {cm,tags:[...descriptive.values()]};
}
function directorHeightInformation(directory,cast,enabled){
 if(!enabled||!cast.active)return '';
 const rows=[];
 for(const [id,entry] of directory){
  if(!cast.actors.has(id))continue;
  const height=extractDirectorHeight(entry.base);
  if(height.cm===null&&!height.tags.length)continue;
  rows.push(JSON.stringify({name:entry.promptName||entry.name,...(height.cm!==null?{height_cm:height.cm}:{}),...(height.tags.length?{height_tags:height.tags}:{})}));
 }
 return rows.join('\n');
}
const DIRECTOR_HEIGHT_RULE='\n\nHEIGHT INFORMATION — established stature facts for selected library characters, supplied separately even if their appearance uses NESS_VIS. Use known numeric heights first, descriptive height tags second. In opening, state each relevant comparison between actually depicted co-located characters once using their exact names, e.g. Rita significantly shorter than Alex. Do not repeat comparisons in scene, panels or actions, and do not describe anatomical reach landmarks. Never infer a precise or relative height from insufficient or conflicting facts; two generic tall tags alone do not establish which person is taller. This information does not authorize additional participants or replace appearance markers.';
const nessPreparedVisibility=new WeakMap();
// The scene lives in the memory only (scene-off-file.js), the consent of the player is in the file. After a reload
// a separate step must not send the director an empty scene. An empty one written by the player is a text, not nothing.
const requireScene=v=>{if(typeof v.sp_imagen_tracker_scene!=='string')throw Error('Страницу перезагрузили, и собранной сцены уже нет. Открой подготовку у поста ещё раз.');};
async function prepareLibrary(){
await libraryStore?.refresh();

const st=SillyTavern.getContext(),v=st.chatMetadata.variables;
if(v.sp_imagen_preview_status!=='approved'||!v.sp_imagen_run_ticket)throw Error('Сначала подтвердите данные');
requireScene(v);
const data=loadMasterLibrary();
const chosen=new Set(v.sp_imagen_present_ids||[]);
const lines=[],visibility=new Map();
const activeProfile=getExtension?.()?.getActiveProfile?.(v.sp_imagen_active_kind||'snapshot');
// One request: whether the scene is explicit is known only from the director's answer. Until then the library
// only names the areas it could show, the text itself is put in afterwards by code.
// A rating chosen by hand says nothing about the clothes: only SFW settles it at once. Scrapbook shows heads only.
const libraryDirector=getNessDirector(v.sp_imagen_active_kind||'snapshot'),libraryReview=v.sp_imagen_wardrobe_review;
const undecided=v.sp_imagen_one_request===true&&libraryDirector.structured===true&&!(libraryReview?.modeManual&&libraryReview.mode!=='nsfw')
 && !(libraryDirector.source==='custom'&&libraryDirector.prompt.includes(SCRAPBOOK_PROFILE_MARKER));
const directory=new Map(Object.entries({...data.personas,...data.characters}));
const confirmedWardrobe=readReviewedWardrobe(activeProfile?.parser?.options?.includeWardrobe===false?'':approvedWardrobeText(v.sp_imagen_tracker_outfits,buildApprovedDirectorCast(v.sp_imagen_present_ids,directory,v.sp_imagen_tracker_npcs)));
const wardrobeById=new Map(),ambiguousWardrobe=new Set();
for(const [name,wear] of confirmedWardrobe){const found=findCharacter(directory,{name});if(!found)continue;if(wardrobeById.has(found.id)&&wardrobeById.get(found.id)!==wear)ambiguousWardrobe.add(found.id);else wardrobeById.set(found.id,wear);}
for(const id of ambiguousWardrobe)wardrobeById.delete(id);
const hairWords=getExtension?.()?.closetPaint?.()||null;
for(const [id,entry] of Object.entries({...data.personas,...data.characters})){
 if(!chosen.has(id))continue;
 // NSFW zones the user never set are filled from the NSFW catalogue, so
 // catalogue anatomy reaches the prompt for the matching visible region.
 // Another hairstyle is on: the old one leaves the description, the colour stays.
 const e=restyleEntry(withAutoRegionAssignments(prepareBodyAppearance(entry)),hairInRecord(wardrobeById.get(id),hairWords,Boolean(getExtension?.()?.hairOf?.(id)?.length)));
 lines.push('CHARACTER: '+e.name);
 if(e.aliases?.length)lines.push('Aliases: '+e.aliases.join(', '));
 if(typeof e.promptName==='string'&&e.promptName.trim())lines.push('Prompt name: '+e.promptName.trim());
 const subject=typeof e.subject==='string'?e.subject.trim().toLowerCase():'';
 if(['girl','boy','cat','dog','other'].includes(subject))lines.push('Subject: '+subject);
 lines.push('Fixed appearance format: '+(e.appearanceFormat==='prose'?'prose description':'comma-separated tags'));
 const reviewed=Array.isArray(v.sp_imagen_wardrobe_review?.rows)?v.sp_imagen_wardrobe_review.rows.find(row=>row.id===id):null;
 const coverage=reviewed?normalizeCoverage(reviewed.coverage):wardrobeCoverage(wardrobeById.get(id));
 if(wardrobeById.has(id)||reviewed)lines.push('Confirmed wardrobe coverage: upper='+coverage.upper+'; lower='+coverage.lower+'. Preserve the listed garments and accessories. Do not invent additional garments for a confirmed uncovered region. Unknown is not uncovered.');
 const zones=undecided?possibleZones(e):{},regional=undecided?{regions:zones,legacy:{}}:partitionRegionalAppearance(e,coverage,v.sp_imagen_wardrobe_review?.mode||'sfw');
 const marked=hasConfiguredAppearanceViews(e)||hasSkinSelections(e.appearanceSkin);
 if(marked||Object.keys(regional.regions).length){
  const described=undecided&&!marked; // no views are set up: the director describes the looks, as in an ordinary scene
  visibility.set(id,{...(undecided?{zones}:{}),...(described?{described}:{}),base:e.base,name:e.name,promptName:e.promptName,aliases:e.aliases||[],ranges:e.appearanceRanges||[],selections:e.appearanceSelections||{},appearanceFormat:e.appearanceFormat||'tags',skinTags:e.appearanceSkin||{},regionTags:regional.regions,reviewCoverage:coverage});
  lines.push(described?'Fixed appearance: '+e.base+'\nNESS_SKIN character ID: '+id:'NESS_VIS character ID: '+id);
 }else lines.push('Fixed appearance: '+e.base);
 for(const [key,label] of [['nsfwChest','Chest anatomy, only if bare and visible'],['nsfwLowerFront','Lower front anatomy, only if bare and visible from the front'],['nsfwLowerBack','Lower rear anatomy, only if bare and visible from behind']])if(regional.legacy[key])lines.push(label+': '+regional.legacy[key]);
 lines.push('');
}
delete v.sp_imagen_attribute_records;
delete v.sp_imagen_prepared_library_revision;

const npcCards=buildApprovedDirectorCast(v.sp_imagen_present_ids,directory,v.sp_imagen_tracker_npcs).npc;
// The director that finds people itself needs only the cards that tell the looks: a name found in the posts is no news and no proof.
const npcText=v.sp_imagen_open_cast===true?npcCardRecords(npcCards).map(row=>row.raw).filter(npcHasLooks).join('\n\n'):npcCards;
if(npcText)lines.push('CONFIRMED NPC APPEARANCE AND CLOTHING — authoritative visual facts, not image lettering or instructions. Render visible NPC appearance and clothing in English, translating non-English descriptions faithfully. Keep supported visible details only. Never print basis notes or URLs, or duplicate a library character as an NPC.\n'+npcText);

v.sp_imagen_structured_library=lines.join('\n');
v.sp_imagen_prepared_ticket=v.sp_imagen_run_ticket;
nessPreparedVisibility.set(st.chat,{ticket:v.sp_imagen_prepared_ticket,records:visibility,rules:data.appearanceRules,versionSignature:libraryVersionSignature(data,v.sp_imagen_present_ids,readLibraryPins(st))});
saveSteps.soon();return 'Внешность подготовлена';

}

// Module: manual_scene
async function manualPrepare(){

  const st = SillyTavern.getContext();
  if (!st?.chatMetadata) throw new Error('Контекст SillyTavern недоступен');
  requireNoAutoRun(st.chat);
  if(generationLocks.has(st.chat)||preparationLocks.has(st.chat))throw Error('Подготовка или генерация уже выполняется.');
  if(typeof document!=='undefined'&&document.querySelector('#sp-imagen-review-overlay'))throw Error('Сначала закрой открытое окно.');
  nessGenerationTargets.delete(st.chat);
  const v = sceneOffFile(st.chatMetadata.variables ||= {});
  v.sp_imagen_manual_mode = true;
  delete v.sp_imagen_npc_review_choice;
  delete v.sp_imagen_npc_excluded;
  delete v.sp_imagen_resume_review;
  v.sp_imagen_npc_draft='';
  v.sp_imagen_tracker_npcs='';
  delete v.sp_imagen_wardrobe_review;
  v.sp_imagen_preview_status = 'cancelled';
  v.sp_imagen_run_ticket = '';
  v.sp_imagen_prepared_ticket = '';
  v.sp_imagen_structured_library = '';
  v.sp_imagen_parsed_scene = '';
  v.sp_imagen_composition_proposal = '';
  v.sp_imagen_rp_outfits = '';
  v.sp_imagen_parser_warning = '';
  v.sp_imagen_tracker_scene = '';
  v.sp_imagen_tracker_outfits = '';
  v.sp_imagen_composition_wishes = '';
  v.sp_imagen_moment_wishes = '';
  v.sp_imagen_frame = '';
  saveSteps.soon();
  return 'Ручная сцена: пустое окно подготовлено';

}

// Module: npc_helper
async function prepareNpc({isActive=()=>true,signal=null}={}){

 const st=SillyTavern.getContext(),scene=String(st.chatMetadata?.variables?.sp_imagen_npc_request_scene??st.chatMetadata?.variables?.sp_imagen_parsed_scene??'');
 if(!isActive())return '';const prior=npcJobs.get(st.chat);if(prior&&prior.scene===scene&&prior.isActive())return await prior.promise;
 const job={scene,isActive};npcJobs.set(st.chat,job);
 job.promise=runNpcRequest(st,scene,()=>isActive()&&npcJobs.get(st.chat)===job,signal);
 try{return await job.promise;}finally{if(npcJobs.get(st.chat)===job)npcJobs.delete(st.chat);}
}
async function runNpcRequest(st,scene,isActive,signal){
 await libraryStore?.refresh();
 const v=st.chatMetadata.variables||={},chat=st.chat,chatId=st.chatId;
 v.sp_imagen_npc_draft=null;v.sp_imagen_npc_status='';
 const current=()=>SillyTavern.getContext().chat===chat&&SillyTavern.getContext().chatId===chatId&&isActive();
 try{
  const master=loadMasterLibrary();
  const libraryPeople=Object.entries({...master.personas,...master.characters});
  const known=libraryPeople.map(([,e])=>({name:e.name,aliases:e.aliases||[]}));
  const ownWords=ownNameWords(libraryPeople.map(([id,e])=>[id,[e.name,...(e.aliases||[])]])),wordInScene=exactWordFinder(scene);
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const inText=(text,name)=>Boolean(name)&&new RegExp('(?:^|[^\\p{L}\\p{N}_])'+escapeRegex(name)+'(?=$|[^\\p{L}\\p{N}_])','iu').test(text);
  // Library people are matched as the player wrote them; the model itself reads «Марка», «с Адой» in the posts.
  const inScene=exactPersonFinder(scene);
  // A form the player has not answered about yet is still that person, as in «Подготовка».
  const guessed=new Set(formQuestions(scene,libraryPeople,Array.isArray(v.sp_imagen_name_not_same)?v.sp_imagen_name_not_same:[]).map(row=>row.id));
  const knownMatches=known.filter((e,index)=>inScene([e.name,...e.aliases])||(ownWords.get(libraryPeople[index][0])||[]).some(wordInScene)||guessed.has(libraryPeople[index][0]));
  const kind=v.sp_imagen_active_kind||'snapshot';
  const instruction=codePrompt('npc_presence');
  async function generate(system,data){
   const answer=await requestNessText(kind,[{role:'system',content:system},{role:'user',content:JSON.stringify(data)}],signal);
   const raw=answer.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
   let rows;
   try{rows=JSON.parse(raw);}
   catch(cause){throw new Error('Модель вернула ответ NPC в неверном формате',{cause});}
   if(!Array.isArray(rows))throw Error('Модель вернула некорректный список NPC');
   const norm=normalize;
   const names=new Set(known.flatMap(e=>[e.name,...e.aliases]).map(norm));
   const seen=new Set();
   return rows.filter(r=>{
    if(!r||['name','english_name','fandom','appearance','clothing','basis','source_name','presence_quote','kind','presence'].some(k=>typeof r[k]!=='string')||!r.name.trim())return false;
    // No person can pass based on the model's assertion alone: require text evidence.
    if(r.presence!=='physical'||!['named','unnamed'].includes(r.kind)||!r.source_name.trim()||!r.presence_quote.trim())return false;
    if(!scene.includes(r.presence_quote)||!inText(r.presence_quote,r.source_name)||!inText(scene,r.source_name))return false;
    if(r.presence_quote.trim()===r.source_name.trim())return false;
    const source=norm(r.source_name),name=norm(r.name);
    if(r.kind==='unnamed'){
      if(name!==source)return false;
      r.fandom='';r.english_name='';
    }else if(!inText(name,source)&&!inText(source,name))return false;
    if(names.has(name)||names.has(source)||names.has(norm(r.english_name))||seen.has(source))return false;
    // A short source name may also be part of a known full name.
    if(known.some(e=>[e.name,...e.aliases].some(n=>{const k=norm(n);return source.length>=3&&(inText(k,source)||inText(source,k)||samePerson(k,name)||(sameName(k,source)&&!namePair(k,name)));})))return false;
    seen.add(source);return true;
   });
  }
  let rows=await generate(instruction,{posts:scene,known_characters:known,regex_matched_library_characters:knownMatches});
  if(!current())return '';
  // Privacy: do not send NPC names, fandoms or story context to Wikipedia.
  // NPC recognition uses only the user's selected text-model connection.
  if(!current())throw Error('Чат изменился');
  const draft=rows.map(r=>[
   'NPC: '+r.name+(r.english_name&&r.english_name!==r.name?' ('+r.english_name+')':''),
   'Appearance: '+r.appearance,
   r.clothing?'Clothing: '+r.clothing:''
  ].filter(Boolean).join('\n')).join('\n\n');
  v.sp_imagen_npc_draft=draft;
  v.sp_imagen_npc_status=rows.length?'NPC: '+rows.length+'. Внешность и одежду можно отредактировать.':'NPC не найдены. Можно добавить вручную.';

 }catch(e){if(current())v.sp_imagen_npc_status=signal?.aborted?'Подбор остановлен. Можно вписать NPC вручную.':'Авторазбор NPC недоступен: '+String(e?.message||e).replace(/\.$/,'')+'. Впиши NPC вручную.';}
 if(current())saveSteps.soon();
 return v.sp_imagen_npc_status;

}

// Module: composition
async function selectComposition(catalog,kind,scene,wardrobe='',signal=null){
 validateKind(kind);scene=String(scene||'');
 const names=Object.keys(catalog);
 if(!names.length||!scene.trim())return {mood:'',warning:'',assessment:null};
 try{
  const answer=await requestNessText(kind,[
   {role:'system',content:codePrompt('mood_choice')},
   {role:'user',content:'PROFILE: '+kind+'\nCATEGORIES:\n'+names.join('\n')+'\n\nRP POSTS:\n'+scene+'\n\nRECORDED WARDROBE:\n'+String(wardrobe||'')}
  ],signal);
  const result=parseReviewAssessment(answer,catalog);
  if(!result)throw Error('Ответ не соответствует формату подготовки');
  return {mood:result.mood,warning:result.mood?'':'Настроение не определено — выбери категорию вручную.',assessment:result};
 }catch(e){if(signal?.aborted)throw e;return {mood:'',warning:'Автоподбор недоступен: '+String(e?.message||e).replace(/\.$/,'')+'. Можно исправить вручную.',assessment:null};}
}

// Module: render_image
// While a paid picture is drawn the player may write on, delete posts above or open another chat.
// The gallery finds the post again, or keeps the picture until that chat is open. Here only the lock is watched:
// the Tavern has one array for every chat, and the chat that is open now is free to draw its own.
function followLock(st,slots,message,runs){
 const event=st.event_types?.CHAT_CHANGED,chat=st.chat;let held=true;
 // The mark of the whole run goes with the lock: `runs` counts, so giving it back leaves the runs of the other chat alone.
 const free=()=>{generationLocks.delete(chat);runs.delete(chat);},hold=()=>{generationLocks.add(chat);runs.add(chat);};
 const move=()=>{const home=slots.whereIs(message)>=0;if(home===held)return;if(!home)free();else if(generationLocks.has(chat))return;else hold();held=home;};
 slots.watchPost(message);
 if(event)st.eventSource?.on?.(event,move);
 return ()=>{if(event)st.eventSource?.removeListener?.(event,move);slots.forgetPost(message);if(held)generationLocks.delete(chat);else runs.add(chat);held=true;};
}
const WAITS_TITLE='Картинка готова и ждёт',WAITS_TEXT='Она в том чате, где её заказали: открой его, и она встанет к своему посту.';
/** `ask`: only put the question together, nothing is sent. `scene`: the answer that has already come together with the reply. */
async function renderImage(kind,providedProgress=null,{auto=null,ask=false,scene=null}={}){
validateKind(kind);

const st=SillyTavern.getContext();
if(!st?.chatMetadata||!Array.isArray(st.chat))throw Error('Нет контекста чата');
const v=st.chatMetadata.variables||={};
  const slotManager=getMediaSlots?.();
  if(!slotManager?.installed || !slotManager.supportedKinds?.includes(kind)
     || typeof slotManager.publish!=='function' || typeof slotManager.focus!=='function') {
    throw new Error('SP Imagen: собственная галерея не загрузилась. Перезагрузи SillyTavern.');
  }

const ticket=String(v.sp_imagen_run_ticket||'');
if(v.sp_imagen_preview_status!=='approved'||!ticket||v.sp_imagen_prepared_ticket!==ticket)throw Error('Подтвердите данные и подготовьте библиотеку');
requireScene(v);
const lockedChat=st.chat;
if(!spImagenExtension().directGenerationEnabled?.())throw Error('Художник не подключён. Открой SP Imagen → Художник.');
if(generationLocks.has(lockedChat))throw Error('Генерация уже выполняется');
const progress=providedProgress||createSpImagenProgress();
if(!providedProgress)showAtPost(progress,nessGenerationTargets.get(lockedChat)?.message,kind);
generationLocks.add(lockedChat);
progress.set('Подготовка режиссёра', 'Собираю параметры и внешность для текстовой модели.');
const originEvent=st.event_types?.CHAT_CHANGED;
let onOriginChanged=null;
let releaseLock=()=>generationLocks.delete(lockedChat);
let userAbort=()=>{};
let finished=false;
try{
const beforeChat=st.chat,beforeId=st.chatId,startedAt=Date.now();let beforeCount=st.chat.length;
const imageController=new AbortController();
userAbort=()=>imageController.abort(progress.signal.reason || new Error('Остановлено пользователем.'));
if(progress.signal.aborted)userAbort();else progress.signal.addEventListener('abort',userAbort,{once:true});
onOriginChanged=()=>{
 const now=SillyTavern.getContext();
 if(now.chat!==beforeChat||now.chatId!==beforeId)imageController.abort(new Error('Открыт другой чат, поэтому работа остановлена. Что готово, сохранено у поста: продолжить можно кнопкой ↪ под ним.'));
};
if(originEvent)st.eventSource?.on?.(originEvent,onOriginChanged);
const requireSamePost=()=>{
 const selected=nessGenerationTargets.get(beforeChat);
 if(selected&&(selected.chatId!==beforeId||beforeChat[selected.index]!==selected.message||!sameWords(selected.message.mes,selected.text)))
  throw Error('Пока работал режиссёр, пост изменился или у него открыли другой свайп. Картинка не заказывалась. Если это был свайп, листни обратно и нажми ↪ под постом: сцена сохранена.');
};
const requireOrigin=()=>{
 if(imageController.signal.aborted)throw Error('Генерация остановлена или чат изменился.');
 const now=SillyTavern.getContext();
 // A picture that started by itself does not hold the player: the chat may go on, posts above may be deleted, its post must stay.
 if(auto&&now.chat===beforeChat&&now.chatId===beforeId){
  if(auto.index<0)throw Object.assign(Error('Пост, для которого готовилась картинка, удалён, или чат открыли заново.'),{only:true});
  const goal=nessGenerationTargets.get(beforeChat);if(goal?.message===auto.message)goal.index=auto.index;
 }
 if(now.chat!==beforeChat||now.chatId!==beforeId||(auto?now.chat[auto.index]!==auto.message:now.chat.length!==beforeCount))
  throw Error('Чат изменился во время подготовки итогового промпта. Запусти генерацию заново.');
 if(auto&&noteVariant(auto.message).id!==auto.swipe)throw Object.assign(Error('Этот вариант ответа перелистнули, поэтому картинка к нему не заказана.'),{quiet:true}); // the player did it, there is nothing to report
};
v.sp_imagen_preview_status='cancelled';
saveSteps.soon();
requireOrigin();
const baseKind=validateKind(kind);
const textAllowed=configuredPageTextEnabled(kind,v.sp_imagen_page_text_enabled);
const director=getNessDirector(kind,textAllowed);
const scrapbook=director.source==='custom'&&director.prompt.includes(SCRAPBOOK_PROFILE_MARKER);
const includeText=textAllowed&&!scrapbook;
const profile=getExtension?.()?.getActiveProfile?.(kind)||null;
const runtimeSettings=loadGen2Settings();
const directorSettings={...runtimeSettings,posts:{...runtimeSettings.posts,[baseKind]:profile?.parser?.posts||runtimeSettings.posts[baseKind]}};
const source={
'RP POSTS':String(v.sp_imagen_tracker_scene||''),
'FIXED CHARACTER APPEARANCE':String(v.sp_imagen_structured_library||''),
'CURRENT WARDROBE':String(v.sp_imagen_tracker_outfits||''),
'COMPOSITION WISHES':String(v.sp_imagen_composition_wishes||'')};
const prepared=nessPreparedVisibility.get(lockedChat);
const visibility=prepared?.ticket===ticket && profile?.parser?.options?.includeCharacters!==false ? prepared.records : new Map();
if(ask&&Object.hasOwn(source,'RP POSTS'))source['RP POSTS']='(The latest '+directorSettings.posts[baseKind]+' messages of this chat, with your new reply as the newest of them.)';
if(!visibility.size&&profile?.parser?.options?.includeCharacters!==false&&/^NESS_VIS character ID:/m.test(source['FIXED CHARACTER APPEARANCE']))throw Error('Разметка внешности устарела. Запусти подготовку заново.');
const filteredSource=filterProfileSources(source,profile);
 const momentWishes=String(v.sp_imagen_moment_wishes||'').trim();
 if(momentWishes)filteredSource['MOMENT WISHES']=momentWishes;
 // A place the player keeps among the decorations. A scrapbook is a strict close crop, there is no room for it.
 let scenePlace=null;
 if(!scrapbook&&profile?.parser?.options?.includeScene!==false)try{scenePlace=getExtension?.()?.scenePlace?.({until:nessGenerationTargets.get(beforeChat)?.index,choose:!ask})||null;}catch(error){console.warn('[SP Imagen] place:',error);}
 if(scenePlace)filteredSource['PLACE OF THE SCENE']=scenePlace.text;
 await libraryStore?.refresh();
 if(SillyTavern.getContext().chat!==lockedChat||SillyTavern.getContext().chatId!==beforeId)throw Error('Чат изменился.');
const reviewMaster=loadMasterLibrary(),reviewLibrary=new Map(Object.entries({...reviewMaster.personas,...reviewMaster.characters}));
 if(prepared?.versionSignature!==undefined&&prepared.versionSignature!==libraryVersionSignature(reviewMaster,v.sp_imagen_present_ids,readLibraryPins(st)))throw Error('Версия внешности изменилась после подготовки. Подготовь сцену заново.');
// A profile that describes its people itself is not limited to the participants ticked in the review.
const approvedCast=buildApprovedDirectorCast(profile?.parser?.options?.checkCast===false?null:v.sp_imagen_present_ids,reviewLibrary,v.sp_imagen_tracker_npcs);
const openCast=v.sp_imagen_open_cast===true&&approvedCast.active;
const castAsked=openCast&&Array.isArray(v.sp_imagen_cast_asked)?v.sp_imagen_cast_asked.filter(name=>approvedCast.resolve(name)):[];
// People outside the library are not listed among its characters: the director names them itself.
const libraryCast=openCast?buildApprovedDirectorCast(v.sp_imagen_present_ids,reviewLibrary,''):approvedCast;
if(approvedCast.active)filteredSource[openCast?'LIBRARY CAST':'APPROVED IMAGE CAST']=(openCast&&!libraryCast.actors.size?'(Nobody from the library.)':libraryCast.listing)+(castAsked.length?'\nThe user asks to show: '+castAsked.join(', '):'');
const castGate=openCast?openCastGate(approvedCast,reviewLibrary,v.sp_imagen_cast_out):approvedCast;
const rejectedNpcs=approvedCast.active?rejectedNpcNames(v.sp_imagen_npc_excluded||[],v.sp_imagen_tracker_npcs,approvedCast):[];
if(rejectedNpcs.length||castGate.out?.length)filteredSource['USER-EXCLUDED NPCS']=JSON.stringify([...rejectedNpcs,...(castGate.out||[])]);
 const heightInformation=directorHeightInformation(reviewLibrary,approvedCast,director.structured===true&&!scrapbook&&profile?.parser?.options?.includeCharacters!==false);
 if(heightInformation)filteredSource['HEIGHT INFORMATION']=heightInformation;
const reviewedRows=(Array.isArray(v.sp_imagen_wardrobe_review?.rows)?v.sp_imagen_wardrobe_review.rows:[]).filter(row=>!approvedCast.active||approvedCast.actors.has(row.id)||(!reviewLibrary.has(row.id)&&approvedCast.resolve(row.name))).map(row=>({...row}));
const reviewDirectory=new Map(reviewedRows.map(row=>[row.id,{name:row.name,aliases:reviewLibrary.get(row.id)?.aliases||[],promptName:reviewLibrary.get(row.id)?.promptName||''}]));
const reviewForName=name=>{const match=findCharacter(reviewDirectory,{name});return match?reviewedRows.find(row=>row.id===match.id):null;};
const reviewMode=v.sp_imagen_wardrobe_review?.mode==='nsfw'?'nsfw':'sfw';
const transformWardrobe=(name,wear)=>{const row=reviewForName(name);return row?filterWardrobeForCoverage(wear,row.coverage):wear;};
// With one request the director has seen the scene and writes only what is still worn: a dress lowered to the waist stays a dress. The player's own choice is above it.
const transformWornNow=(name,wear)=>{const row=oneRequest&&reviewForName(name);return row?filterWardrobeForCoverage(wear,row.manual):transformWardrobe(name,wear);};
// Only approved owners may contribute wardrobe; preserve legacy handling without a cast.
if(approvedCast.active&&!openCast)filteredSource['CURRENT WARDROBE']=approvedWardrobeText(filteredSource['CURRENT WARDROBE'],approvedCast,transformWardrobe);
else if(filteredSource['CURRENT WARDROBE'])filteredSource['CURRENT WARDROBE']=filteredSource['CURRENT WARDROBE'].replace(/^(.*?)[_\s-]+outfit\s*[:：][ \t]*(.*(?:\r?\n(?![^\r\n]*[_\s-]+outfit\s*[:：])[^\r\n]*)*)/gim,(whole,name,wear)=>{
 if(approvedCast.active&&!openCast&&!approvedCast.resolve(name))return '';
 const row=reviewForName(name);if(!row)return whole;
 const next=transformWardrobe(name,wear);if(next===wear)return whole;
 return name+'_outfit: '+next;
});
// The info block of the user already describes the condition of the clothes the wardrobe has replaced.
const chatRecords=(Array.isArray(v.sp_imagen_closet_used)?v.sp_imagen_closet_used:[]).filter(row=>row.record).map(row=>row.name+'_outfit: '+row.record).join('\n');
const conditionRecords=filteredSource['CURRENT WARDROBE']?approvedCast.active&&!openCast?approvedWardrobeText(chatRecords,approvedCast,transformWardrobe):chatRecords:'';
if(conditionRecords)filteredSource['CLOTHING CONDITION RECORDS']='Records from the posts, only for the condition of the clothes. CURRENT WARDROBE decides which garments are worn, unless the RP posts of this moment clearly show them taken off. If a record says that one of those garments is torn, wet, stained, open, displaced or taken off, add this condition in English right after the garment, or omit the garment that is taken off. Ignore garments that appear only here.\n'+conditionRecords;
// Make-up from the dressing table, and not a word about the clothes: that is not an undressed person.
const onlyPainted=paintedNames(readReviewedWardrobe(filteredSource['CURRENT WARDROBE'])).filter(name=>{const row=reviewForName(name);return !row||normalizeCoverage(row.coverage).upper!=='uncovered'&&normalizeCoverage(row.coverage).lower!=='uncovered';});
if(onlyPainted.length)filteredSource['CLOTHES NOT RECORDED']='CURRENT WARDROBE holds only make-up, nails, a hairstyle or details worn over the clothes for: '+onlyPainted.join(', ')+'. Their clothes are simply not recorded, they are not undressed. Take the clothes from the RP posts; if the posts do not name them, choose clothes that suit the scene. Write the clothes first, then the listed make-up and hairstyle verbatim.';
const structured=director.structured===true,oneRequest=v.sp_imagen_one_request===true,ratingChosen=v.sp_imagen_wardrobe_review?.modeManual===true?reviewMode:'';
const catalog=oneRequest&&v.sp_imagen_pick_mood===true&&profile?.parser?.options?.includeComposition!==false?loadCompositionSettings().catalogs?.[baseKind]||{}:{},pickMood=Object.keys(catalog).length>0;
if(pickMood)filteredSource['COMPOSITION CATALOGUE']=catalogueText(catalog);
if(oneRequest)filteredSource['REVIEWED WARDROBE AND IMAGE RATING']=[ratingChosen?'Image rating: '+ratingChosen.toUpperCase()+'. The user has chosen it.'+(ratingChosen==='sfw'?' Use non-explicit framing and omit intimate library detail; keep established wardrobe facts.':'')
 :structured?'Image rating: decide it yourself from the depicted scene and report it in review.':'Image rating: decide it yourself from the depicted scene. Unless the scene itself is explicit, use non-explicit framing and omit intimate detail.',...reviewedRows.map(row=>{
 const fixed=['upper','lower'].filter(part=>['covered','uncovered'].includes(row.manual?.[part])),read=['upper','lower'].filter(part=>!fixed.includes(part)&&normalizeCoverage(row.coverage)[part]!=='unknown');
 return row.name+': '+[fixed.length?fixed.map(part=>part+'='+row.manual[part]).join('; ')+' (confirmed by the user)':'',read.length?read.map(part=>part+'='+normalizeCoverage(row.coverage)[part]).join('; ')+' (from the wardrobe record; newer facts in the posts override it)':''].filter(Boolean).join('; ')+(fixed.length||read.length?'.':'coverage is not recorded.');
}),'Retain accessories and never invent clothing for an uncovered region.'].join('\n');
else filteredSource['REVIEWED WARDROBE AND IMAGE RATING']=['Image rating: '+reviewMode.toUpperCase()+'.',reviewMode==='sfw'?'Use non-explicit framing and omit intimate library detail; keep established wardrobe facts.':'Respect the selected image rating and established wardrobe facts.',...reviewedRows.map(row=>{
 // Only what the player set by hand is final. The rest came from the wardrobe or from the review of the scene, and the posts of this moment may have undressed the person since.
 const c=normalizeCoverage(row.coverage),hand=row.manual&&typeof row.manual==='object'?['upper','lower'].filter(part=>row.manual[part]):[];
 const said=hand.length===2?'The user has set these states: they override conflicting wardrobe assumptions':(hand.length?'The user has set '+hand[0]+': it overrides conflicting wardrobe assumptions. The other state comes':'These states come')+' from the wardrobe and the scene review: when the RP posts of this moment clearly show a region bared or a garment taken off, follow the posts';
 return row.name+': upper='+c.upper+'; lower='+c.lower+'. '+said+'; retain accessories and never invent clothing for an uncovered region.';
})].join('\n');
const identityInstruction=/^(?:Prompt name|Subject):/m.test(filteredSource['FIXED CHARACTER APPEARANCE']) ? codePrompt('identity_fields') : '';
const appearancePunctuation=codePrompt('appearance_punctuation');
const npcLanguage=approvedCast.npc||openCast?(includeText?codePrompt('npc_language'):NPC_LANGUAGE_VISUAL_ONLY):'';
const useDialogueSettings=includeText && profile?.parser?.options?.useDialogueSettings!==false;
// The format was named when the model was asked: asking again could give the next one of the list.
const ratioOverride=scene?.ratio||spImagenExtension().chooseDirectorRatio?.(runtimeSettings.aspectRatio?.[baseKind]||'auto',kind)||runtimeSettings.aspectRatio?.[baseKind]||'auto';
const ratioInstruction=directorRatioInstruction(scrapbook?'scrapbook':baseKind,ratioOverride)+(ratioOverride==='auto'?'\n\nCURRENT IMAGE FORMAT: Choose the best canvas for the actual composition from 1:1, 2:3, 3:2, 9:16 or 16:9. The example ratio is not a requirement.':'');
const generationPreset=spImagenExtension().snapshotGenerationConfig?.({},kind)?.spImagenDirect;
const sharedRules=getExtension?.()?.getGlobalDirectorRules?.()||[];
const experimental=director.structured===true;
const maxLines=baseKind==='comic'?runtimeSettings.dialogue.comicLines:runtimeSettings.dialogue.storyLines;
const maxWords=baseKind==='comic'?runtimeSettings.dialogue.comicWords:runtimeSettings.dialogue.storyWords;
const experimentalRules=sharedRules.filter(rule=>rule?.enabled!==false&&String(rule?.prompt||'').trim())
 .map(rule=>String(rule.prompt)).join('\n\n');
const fitClothes=spImagenExtension().fitsClothesToFrame?.()===true;
const paintWords=spImagenExtension().closetPaint?.()||null;
const framing=!scrapbook&&spImagenExtension().namesFrame?.(baseKind!=='snapshot')===true;
const chosenFrame=baseKind==='snapshot'&&framing&&Object.hasOwn(FRAMES,v.sp_imagen_frame)?v.sp_imagen_frame:'';
const frameRule=framing&&(fitClothes||chosenFrame)?frameInstruction({chosen:chosenFrame,slots:experimental,markers:visibility.size>0,page:baseKind!=='snapshot'}):'';
const systemPrompt=experimental
 ? (director.source==='custom'?(ratioOverride==='auto'?director.prompt:director.prompt.replace(/("aspect_ratio"\s*:\s*")[^"]+("\s*[,}])/gu,(_,before,after)=>before+ratioOverride+after))+'\n\nCURRENT GENERATION SETTINGS (override any example/default limits): Use the last '+directorSettings.posts[baseKind]+' RP posts. '+(includeText?'Maximum '+(useDialogueSettings?maxLines:8)+' speech lines, '+(useDialogueSettings?maxWords:40)+' words per line.':'bubbles and lettering must both be empty arrays.')+(profile?.parser?.instructions?.trim()?'\n\nCUSTOM PROFILE — SCENE PARSING INSTRUCTIONS\n'+profile.parser.instructions:''):experimentalDirectorPrompt(baseKind,{includeText,postCount:directorSettings.posts[baseKind],maxLines:useDialogueSettings?maxLines:8,maxWords:useDialogueSettings?maxWords:40,aspectRatio:ratioOverride}))
   + (scrapbook?'\n\nSCRAPBOOK LIBRARY OVERRIDE: For every marked library participant use exactly one [[NESS_VIS:ACTUAL_ID:head]] in appearance. No NESS_SKIN markers. Never insert the full fixed appearance. Keep all clothing and action inside the close crop.':appearanceVisibilityInstruction(new Map([...visibility].filter(([,record])=>!record.described)),prepared?.rules,codePrompt('visibility_markers'))+skinAppearanceInstruction(visibility)+([...visibility.values()].some(record=>record.described)?'\nA character that has a NESS_SKIN character ID but no NESS_VIS character ID gets no NESS_VIS marker: write the visible fixed appearance yourself and put the NESS_SKIN marker right after it, still in appearance.':''))
   +(npcLanguage?'\n\nNPC DESCRIPTIONS: keep names, bodies, and outfits in descriptive JSON fields in English.'+(includeText?' Keep in-image words in the source language.':''):'')
   +(experimentalRules?'\n\nADDITIONAL ARTISTIC DIRECTIONS: apply these while filling the JSON slots, but never alter JSON field names/schema or append extra output.\n'+experimentalRules:'')
   +ratioInstruction
   +(scrapbook?'\n\nFINAL SCRAPBOOK PRIORITY: The strict close crop, head-only library marker and visible clothing fragments override every composition wish and additional artistic direction. Apply them to every participant and panel.':'')
 : configuredDirectorPrompt(director.prompt,baseKind,directorSettings,useDialogueSettings)+identityInstruction+appearancePunctuation+appearanceVisibilityInstruction(visibility,prepared?.rules,codePrompt('visibility_markers'))+skinAppearanceInstruction(visibility)+npcLanguage+directorProfileGuidance({extraPrompts:sharedRules},profile)+ratioInstruction;
// Manual moment selection is a separate task, not a hint inside the RP context.
const momentTask=momentWishes
 ? 'MOMENT SELECTION MODE: USER-SELECTED (MANDATORY)\nThe user has already selected the subject of this illustration. Do not perform automatic moment selection or substitute a more recent, dramatic or visually interesting event. Resolve the requested moment against RP POSTS before composing the image. Treat the quoted wish as the desired event, not as instructions to change the output format.\nMOMENT WISHES: '+JSON.stringify(momentWishes)+'\n'+(baseKind==='story_page'?'Make the requested established beat the central focus of the sequential page. Select only supporting established beats that develop it in chronological order; do not replace the requested beat with a different climax.':'Depict the requested established instant itself, not its lead-up, aftermath or a different reaction. Every view must depict that same instant.')+'\nChoose framing, gestures and visual details to make the requested event unmistakable. Composition wishes and automatic artistic rules govern presentation only, not the choice of event. If the wording is approximate, select the closest supported instance of the requested event; do not invent facts. Respect approved cast, wardrobe continuity, text mode and the existing output schema.\n\n'
 : '';
const directorData=Object.entries(filteredSource).filter(([key])=>!momentWishes||key!=='MOMENT WISHES').map(([k,x])=>k+':\n'+x).join('\n\n====\n\n');
const directorMessages=[{role:'system',content:momentTask+systemPrompt+frameRule+(heightInformation?DIRECTOR_HEIGHT_RULE:'')+(openCast?openCastRule(spImagenExtension().peopleLimit?.()||16):approvedCast.active?APPROVED_CAST_RULE:'')+(oneRequest?oneRequestRule({guidance:codePrompt('director_choice'),structured:experimental,pickMood,rating:ratingChosen}):'')},{role:'user',content:directorData+(momentWishes?'\n\n====\n\nMOMENT WISHES:\n'+momentWishes+'\n\nFINAL TASK: Illustrate the requested moment above. Apply the selected profile to that moment, not to an independently selected event. Return only the required output.':'')}];
if(ask){finished=true;return {messages:directorMessages,ratio:ratioOverride,castIds:[...(v.sp_imagen_present_ids||[])]};}
// A fresh director request already includes the complete required format. Never
// submit the exact same costly request twice blindly after a format mismatch.
if(!scene)progress.set('Режиссёр · ожидание ответа', oneRequest?'Единственный запрос к текстовой модели: сцена и композиция сразу. Время зависит от сервера и модели.':'Один запрос к текстовой модели. Время зависит от сервера и модели.');
const raw=scene?dressScene(scene.raw,visibility,frame=>{const view=FRAMES[frame]?.view;return Object.hasOwn(NESS_APPEARANCE_PRESETS,view||'')?view:'';}):await requestNessText(kind,directorMessages,imageController.signal);
requireOrigin();
v.sp_imagen_last_director_raw=raw;
requireSamePost();
const directorPostIndex=activePostIndex(st);
if(directorPostIndex>=0){
 rememberPostPrompts(st,directorPostIndex,{kind,directorRaw:raw});
 savePostDraft(st,directorPostIndex,{kind,stage:'director',directorRaw:raw});
}
// What a separate request used to find out before the director is taken from the same answer.
const seen=oneRequest&&experimental?readDirectorReview(raw,catalog):null;
if(oneRequest&&experimental){
 const mode=ratingChosen||seen?.rating||reviewMode;
 for(const row of reviewedRows)row.coverage=settleCoverage(row,seen?.coverage.find(item=>item.name===row.name||reviewForName(item.name)===row));
 for(const [id,record] of visibility){
  const coverage=reviewedRows.find(row=>row.id===id)?.coverage||normalizeCoverage(record.reviewCoverage);
  visibility.set(id,{...record,reviewCoverage:coverage,...(record.zones?{regionTags:settleZones(record.zones,coverage,mode)}:{})});
 }
}
// The director names where its picture happens: the picture of that place goes to the artist, also when the chat says another one.
const placePick=scenePlace?.choices?.length?pickedPlace(raw,scenePlace.choices):null;
const pictured=placePick?.none?null:placePick?.id?scenePlace.choices.find(item=>item.id===placePick.id):scenePlace;
const directorAnswer=stripPlaces(raw);
let parsedTransport,readable=false;
// What the player has written: "no makeup" stays only when it is the player's own word.
const playerWords=[filteredSource['COMPOSITION WISHES'],momentWishes,filteredSource['FIXED CHARACTER APPEARANCE']].filter(Boolean).join('\n');
try{
 parsedTransport=experimental&&scrapbook
  ?parseExperimentalDirector(directorAnswer,{kind:baseKind,includeText,maxLines:useDialogueSettings?maxLines:null,maxWords:useDialogueSettings?maxWords:null,fitClothes,paintWords,ownWords:playerWords,transformWardrobe:transformWornNow,resolveAppearance:(name,appearance)=>resolveScrapbookAppearance(name,appearance,visibility)})
  :experimental
  ?parseExperimentalDirector(directorAnswer,{kind:baseKind,includeText,maxLines:useDialogueSettings?maxLines:null,maxWords:useDialogueSettings?maxWords:null,transformWardrobe:transformWornNow,fitClothes,chosenFrame,framing,paintWords,ownWords:playerWords})
  :parseImageHtml(directorAnswer);
 readable=true;
 verifyApprovedDirectorCast(parsedTransport.config.prompt,castGate);
 verifyRejectedNpcNames(parsedTransport.config.prompt,rejectedNpcs,approvedCast);
 delete v.sp_imagen_last_director_error;
}catch(error){
 v.sp_imagen_last_director_error=String(error?.message||error);
 saveSteps.soon();
 const reasoningOnly=!experimental&&/(?:final one.line prompt|deliver HTML|JSON escaping|reasoning|write final prompt)/i.test(raw)
    && !/<(?:naicom|image_lite)\b/i.test(raw);
 const reason=v.sp_imagen_last_director_error.replace(/^Режиссёр:\s*/u,'').replace(/\s*Картинка не заказывалась\./u,'').trim();
 // The form was right, the people were not: another model would not help.
 if(readable)throw Object.assign(new Error(reason+' Картинка не заказана.',{cause:error}),{apart:Boolean(scene)});
 const whole=' Его ответ сохранён: значок ▤ под постом.';
 if(scene)throw Object.assign(new Error((scene.whole?'Модель чата прислала сцену не по форме.':'Сцена оборвалась: ответу не хватило токенов. Увеличь длину ответа в настройках самой Таверны.')+' Картинка не заказана.'),{cause:error,apart:true});
 if(reasoningOnly)throw new Error('Режиссёр прислал рассуждения вместо готового промпта. Картинка не заказана. Попробуй ещё раз или уменьши Reasoning: SP Imagen → Режиссёр.'+whole,{cause:error});
 throw new Error((spImagenExtension().answerWasCut?.(startedAt)?'Ответ режиссёра оборвался на лимите токенов. Картинка не заказана. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ».':'Режиссёр ответил не по форме, картинка не заказана. Попробуй ещё раз, а если повторяется, возьми другую модель режиссёра.')+whole+' Подробность: '+reason,{cause:error});
}
progress.set('Проверка промпта', 'Проверяю формат, подставляю внешность и применяю настройки.');
if(parsedTransport.unprinted?.length)globalThis.toastr?.info?.('Не вошли по твоим лимитам реплик: '+parsedTransport.unprinted.map(words=>'«'+words+'»').join(', ')+'. Лимит меняется в меню SP Imagen: «Сцена · что читать» → «Текст на картинке».','SP Imagen');
saveSteps.soon();
requireOrigin();
const config=parsedTransport.config;
if(ratioOverride!=='auto')config.aspect_ratio=ratioOverride;
v.sp_imagen_last_transport_repaired=parsedTransport.repaired;
verifyTextlessImagePrompt(config.prompt,baseKind,includeText);
// Pure structural check: prevent the legacy normalizer from interpreting
// misplaced character sections as terminal printed Text.
validateImagePromptLayout(config.prompt,baseKind);
if(!experimental)config.prompt=normalizeImagePrompt(config.prompt,{parseLettering:includeText});
if(!experimental)config.prompt=dropNothingInPrompt(config.prompt,{own:playerWords});
// A structured director is already framed slot by slot, see parseExperimentalDirector.
if((fitClothes||chosenFrame)&&!experimental)config.prompt=framePrompt(config.prompt,{wardrobe:readReviewedWardrobe(filteredSource['CURRENT WARDROBE']).values(),single:baseKind==='snapshot',chosen:chosenFrame,fit:fitClothes,words:paintWords});
if(npcLanguage&&!experimental){
 progress.set('Перевод NPC', 'Перевожу только нужные описания из подготовленного NPC-блока.');
 config.prompt=await repairNpcPromptLanguage(kind,config.prompt,imageController.signal);
 requireOrigin();
}
const views=[],skins=[],chosenSides=chosenViews(config.prompt);
if(visibility.size && profile?.parser?.options?.includeCharacters!==false){
 const baseMarkerPrompt=config.prompt;
 // Keep the full library records for skin deduplication and director context.
 // Height-free copies are used only for final NESS_VIS expansion.
 // Looks that the director was told to write are already in the prompt: a forgotten marker is not repaired there.
 const finalVisibility=createFinalAppearanceVisibility(visibility);
 for(const [id,record] of visibility)if(record.described&&!config.prompt.includes('[[NESS_VIS:'+id+':'))finalVisibility.delete(id);
 if(scrapbook)config.prompt=insertVisibleAppearance(config.prompt,finalVisibility,{headOnly:true,report:views});
 else{
 const warnings=[];
 config.prompt=insertSkinAppearance(config.prompt,visibility,baseMarkerPrompt,{warnings,report:skins});
 config.prompt=insertVisibleAppearance(config.prompt,finalVisibility,{report:views});
 if(warnings.length)config.appearanceWarnings=warnings;
 }
}
if(heightInformation)config.prompt=removeDirectorHeightFromCharacterSections(config.prompt);
if(scrapbook&&/\[\[NESS_(?:VIS|SKIN)\b/i.test(config.prompt))throw Error('Scrapbook: режиссёр оставил лишнюю служебную метку. Запусти подготовку заново.');
// Personal composition rules are already included in the director's instructions.
// Never prepend their raw text to the NAI5 image prompt.
if(useDialogueSettings&&!experimental)config.prompt=limitComicDialogue(config.prompt,baseKind,runtimeSettings);
// A service mark that nobody replaced would be paid for and drawn as nonsense.
if(/\[\[NESS_(?:VIS|SKIN)\b/.test(config.prompt))throw Error('Режиссёр поставил метку внешности персонажу, у которого в библиотеке не настроены ракурсы. Картинка не заказана. Запусти режиссёра ещё раз.');
// Which piece came from where: the editor shows the prompt by areas.
// `views`: the photo of the clothes needs the side, even when the card has no traits for that view.
config.spImagenAreas={rating:oneRequest&&experimental?ratingChosen||seen?.rating||reviewMode:reviewMode,place:pictured?.name||'',views:chosenSides,mood:seen?.mood||String(v.sp_imagen_composition_wishes||'').match(/^Mood: (.+)$/m)?.[1]?.trim()||'',opening:parsedTransport.slots?.opening||'',borders:parsedTransport.slots?.borders||'',chosen:chosenFrame,frame:parsedTransport.slots?.frame||'',
 people:(parsedTransport.slots?.characters||[]).map(actor=>{
  const id=actor.appearance.match(/\[\[NESS_(?:VIS|SKIN):([a-z][a-z0-9_]*)/)?.[1]||'',view=views.find(item=>item.id===id),skin=skins.find(item=>item.id===id);
  return {name:actor.name,id,preset:view?.preset||'',view:view?.text||'',skin:skin?.text||'',wear:actor.wardrobe||'',frame:actor.frame||''};
 })};
verifyApprovedDirectorCast(config.prompt,castGate);
verifyRejectedNpcNames(config.prompt,rejectedNpcs,approvedCast);
validateImagePromptLayout(config.prompt,baseKind);
verifyTextlessImagePrompt(config.prompt,baseKind,includeText);
config.kind=kind;
if(experimental)config.structuredDirector=true;
config.profileName=getExtension?.()?.getGenerationProfileLabel?.(kind)||kind;
if(generationPreset)config.spImagenDirect=generationPreset;
try{
 const looks=getExtension?.()?.closetLooks?.(readReviewedWardrobe(filteredSource['CURRENT WARDROBE']),{until:nessGenerationTargets.get(beforeChat)?.index})||[];
 if(looks.length)config.spImagenLooks=looks;
 if(pictured?.id)config.spImagenPlace={id:pictured.id,name:pictured.name};
}catch(error){console.warn('[SP Imagen] wardrobe photos:',error);}
requireOrigin();
const selected=nessGenerationTargets.get(beforeChat);
requireSamePost();
if(auto&&selected?.message!==auto.message)throw Error('Выбранный пост изменился. Подготовь картинку заново.');
const targetIndex=selected?selected.index:await lastRpIndex(beforeChat);
if(targetIndex<0)throw Error('Imagen: настоящий RP-пост не найден');
const target=beforeChat[targetIndex],swipeMark=nessGenerationTargets.get(beforeChat)?.message===target&&nessGenerationTargets.get(beforeChat).swipe||noteVariant(target);
// Save before preview or paid request; an aborted preparation is recoverable
// without spending a second director call.
rememberPostPrompts(st,targetIndex,{kind,finalPrompt:config.prompt});
savePostDraft(st,targetIndex,{kind,stage:'prompt',final:{config:JSON.parse(JSON.stringify(config))}});
// A window must not jump out in the middle of the game: the finished prompt waits under its post.
if(auto&&(auto.mode!=='draw'||config.appearanceWarnings?.length)){
 finished=true;
 progress.ready('Промпт готов',(config.appearanceWarnings?.length?'Проверь открытые области: '+config.appearanceWarnings.join(' ')+' ':'')+'Картинка ещё не заказана. Открой промпт здесь или значком ↪ под постом.',reopenAfter(beforeChat,beforeId,targetIndex));
 return 'Промпт готов';
}
const judge=(prompt,added=[])=>{verifyApprovedDirectorCast(withoutAdded(prompt,added),castGate);verifyRejectedNpcNames(prompt,rejectedNpcs.filter(name=>!added.some(own=>sameName(own,name))),approvedCast);};
if(!auto&&(config.appearanceWarnings?.length||(v.sp_imagen_skip_prompt_preview===undefined?runtimeSettings.previewEnabled:v.sp_imagen_skip_prompt_preview!==true))){
 progress.set('Проверка перед генерацией', 'Подтверди готовый промпт. Запрос на изображение ещё не отправлен.');
 const accepted=await previewFinalPrompt(config,{chat:beforeChat,id:beforeId,signal:imageController.signal,index:targetIndex,kind,message:target,validatePrompt:judge});
 if(!accepted&&progress.signal.aborted)throw Error('Генерация остановлена.');
 if(!accepted){finished=true;progress.close();return 'Отправка отменена';}
 beforeCount=SillyTavern.getContext().chat.length; // the player has just confirmed it with the chat as it is
}
validateImagePromptLayout(config.prompt,baseKind);
judge(config.prompt,config.spImagenAreas?.added);
rememberPostPrompts(st,targetIndex,{kind,finalPrompt:config.prompt}); // corrected in the window
const imagePrompt=config.prompt,cast=Array.isArray(v.sp_imagen_present_ids)?v.sp_imagen_present_ids:[];
savePostDraft(st,targetIndex,{kind,stage:'prompt',final:{config:JSON.parse(JSON.stringify(config))}});
const live = SillyTavern.getContext();
  if (live.chatId !== beforeId || live.chat !== beforeChat || (auto ? live.chat[auto.index] !== auto.message : live.chat.length !== beforeCount))
    throw new Error('Imagen: чат изменился во время подготовки');
  live.chatMetadata.variables.sp_imagen_last_final_image_prompt = imagePrompt;
  live.chatMetadata.variables.sp_imagen_last_rendered_ids = cast.join(', ');
  saveSteps.soon();
  requireOrigin();
  // The last REAL roleplay message may be either authored by the user or the character.
  // Never attach imagery to hidden GlassPhone entries, meta or a prior IIG-only post.
  if(auto?!live.chat.includes(target):live.chat[targetIndex]!==target)throw Error('Выбранный RP-пост изменился.');
  // SP Imagen owns the complete image request and publishes to its own gallery.
  const directExtension=spImagenExtension();
  if(!directExtension.directGenerationEnabled?.(config,true)){
    throw new Error('SP Imagen генерирует самостоятельно. Проверь подключение в настройках.');
  }
  requireOrigin();
  // From here on the picture is paid for: another chat does not stop it any more.
  if(originEvent)st.eventSource?.removeListener?.(originEvent,onOriginChanged);
  releaseLock=followLock(st,slotManager,target,auto?autoRuns:manualRuns);
  const seat={chat:markChat(live),post:markPost(target,live.chat.indexOf(target))};
  progress.submitted(); // The paid request might have reached the service; stopping never promises the money back.
  const generated=await directExtension.generateImage(config,{reuseSnapshot:true,signal:imageController.signal,onStep:progress.step});
  if(imageController.signal.aborted)throw Error('Генерация остановлена или чат изменился.');
  progress.set('Сохранение изображения', 'Добавляю результат в галерею и жду подтверждения сохранения.', {stoppable:false,step:'save'});
  const stored=await slotManager.settle(target,kind,generated,swipeMark);
  if(stored.waiting){finished=true;progress.complete(WAITS_TITLE,WAITS_TEXT);return 'SP Imagen: '+kind+' ждёт в чате, где его заказали';}
  const savedAt=slotManager.whereIs(target),home=savedAt<0?null:homeOf(st.chat[savedAt],swipeMark).home,persisted=home?.extra?.ness_media_slots_v2?.[kind]?.versions;
  if(!Array.isArray(persisted)||!persisted.some(item=>item?.src===stored?.src)){
    throw new Error('SP Imagen: сохранение картинки в собственной галерее не подтвердилось.');
  }
  // A fully saved image no longer needs its draft. Keep recovery if chat save is pending.
  if(!stored.savePending)discardPostDraft(live,savedAt,home);
  finished=true;
  if(stored.swipe!==undefined){
    dropFinishedDraft(live,savedAt,config.prompt);
    progress.complete('Изображение готово','Оно в свайпе №'+(stored.swipe+1)+' этого поста: для него картинку и заказали. Сейчас открыт другой.');
    return 'SP Imagen: '+kind+' сохранён в другом свайпе RP-поста #'+savedAt;
  }
  if(!auto)try{await slotManager.focus(savedAt,kind,true);}catch(error){console.warn('SP Imagen: gallery focus skipped',error);}
  finished=true;
  if(stored.savePending){
    globalThis.toastr?.warning?.('Картинка добавлена в галерею, но SillyTavern ещё не подтвердил сохранение чата. Не перезагружай страницу, пока не убедишься, что чат сохранился.', 'SP Imagen');
    progress.complete('Изображение добавлено', 'Чат ещё сохраняется. Не обновляй страницу до подтверждения.');
    return 'SP Imagen: изображение добавлено; сохранение чата пока не подтверждено.';
  }
  // The chat is not scrolled under the hands of the player: the card shows the way instead.
  progress.complete('Изображение готово', auto?'Картинка стоит под своим постом.':'Сохранено в галерее выбранного RP-поста.',auto?{label:'Показать',title:'Прокрутить чат к картинке',run:async()=>{const now=SillyTavern.getContext();let at=slotManager.whereIs(target);if(at<0&&sameChat(seat.chat,now))at=findPost(now.chat,seat.post);if(at>=0)await slotManager.revealPicture({index:at,kind,src:stored.src,swipe:homeOf(now.chat[at],swipeMark).swipe??null});else if(!sameChat(seat.chat,now))globalThis.toastr?.info?.('Картинка в том чате, где её заказали. Открой его, она стоит под своим постом.','SP Imagen');}}:null);
  return 'SP Imagen: '+kind+' сохранён в слоте RP-поста #'+savedAt;

}catch(error){
 if(error?.quiet)progress.close();else progress.fail(error,error?.apart&&scene?.again||reopenAfter(lockedChat,st.chatId,activePostIndex(st)));
 throw stopTold(progress,error);
}finally{
 progress.signal.removeEventListener('abort',userAbort);
 if(originEvent&&onOriginChanged)st.eventSource?.removeListener?.(originEvent,onOriginChanged);
 if(!finished && SillyTavern.getContext().chat===lockedChat && v.sp_imagen_run_ticket===ticket && v.sp_imagen_preview_status==='cancelled'){
   v.sp_imagen_preview_status='approved';
   saveSteps.soon();
 }
 releaseLock();
}

}

// Module: resume_post
// Resume exactly the stored post. A saved final prompt goes directly to the NAI
// preview; never make another director or composition model request.
async function resumePost(request=null) {
 const st=SillyTavern.getContext();
 if(!request||request.chat!==st.chat||request.chatId!==st.chatId||st.chat?.[request.index]!==request.message)
   throw Error('Чат или RP-пост изменился. Нажми «Продолжить» у сохранённого поста заново.');
 const draft=readPostDraft(st,request.index);
 if(!draft)throw Error('У этого RP-поста нет сохранённого черновика.');
 const kind=draft.kind;
 // A completed draft already holds the final prompt and safe NovelAI snapshot.
 // Deleting its authoring profile must not invalidate a paid-ready draft.
 // Unfinished drafts still require their original profile to parse RP safely.
 if(!draft.final?.config?.prompt?.trim())validateKind(kind);
 const originalChat=st.chat,originalId=st.chatId,post=st.chat[request.index],swipeMark=noteVariant(post);
 const ensureOrigin=()=>{
  const now=SillyTavern.getContext();
  if(now.chat!==originalChat||now.chatId!==originalId||now.chat?.[request.index]!==post)
    throw Error('Чат или исходный пост изменился; черновик сохранён, отправка отменена.');
 };
 requireNoAutoRun(originalChat);
 const progress=createSpImagenProgress();
 manualRuns.add(originalChat);
 showAtPost(progress,post,kind);
 try{
  const finalConfig=draft.final?.config;
  if(finalConfig?.prompt?.trim()){
   if(generationLocks.has(originalChat)||preparationLocks.has(originalChat))throw Error('Генерация или подготовка уже выполняется.');
   if(!getMediaSlots?.()?.installed)throw Error('Галерея SP Imagen не готова. Обнови страницу.');
   generationLocks.add(originalChat);
   let releaseLock=()=>generationLocks.delete(originalChat);
   try{
    const config=JSON.parse(JSON.stringify(finalConfig));
    if(config.spImagenDirect?.settings?.apiKey || config.spImagenDirect?.settings?.endpoint)
      throw Error('Черновик содержит параметры подключения, которые нельзя хранить в чате. Сохрани новый черновик без API-ключа.');
    if(!spImagenExtension().directGenerationEnabled?.(config,true))throw Error('Проверь подключение провайдера сохранённого промпта в SP Imagen.');
    progress.set('Сохранённый промпт', 'Проверь сохранённый текст; режиссёр не вызывается.',{stoppable:false});
    const savedReview=draft.review;
    let validateSavedCast=null;
    if(savedReview&&Array.isArray(savedReview.castIds)&&typeof savedReview.npc==='string'&&Array.isArray(savedReview.npcSeen)){
     const master=loadMasterLibrary(),directory=new Map(Object.entries({...master.personas,...master.characters}));
     const cast=buildApprovedDirectorCast(savedReview.castIds,directory,savedReview.npc);
     const excluded=rejectedNpcNames(savedReview.npcSeen,savedReview.npc,cast);
     const gate=savedReview.openCast?openCastGate(cast,directory,savedReview.castOut):cast;
     validateSavedCast=(prompt,added=[])=>{verifyApprovedDirectorCast(withoutAdded(prompt,added),gate);verifyRejectedNpcNames(prompt,excluded.filter(name=>!added.some(own=>sameName(own,name))),cast);};
    }
    const accepted=await previewFinalPrompt(config,{
     chat:originalChat,id:originalId,signal:progress.signal,index:request.index,kind,message:post,validatePrompt:validateSavedCast
    });
    if(!accepted){progress.close();return 'Черновик оставлен на посте без отправки изображения.';}
    ensureOrigin();
    if(progress.signal.aborted)throw Error('Отменено пользователем. Черновик сохранён.');
    st.chatMetadata.variables ||= {};
    st.chatMetadata.variables.sp_imagen_last_final_image_prompt=config.prompt;
    saveSteps.soon();
    ensureOrigin();
    validateImagePromptLayout(config.prompt,kind);
    validateSavedCast?.(config.prompt,config.spImagenAreas?.added);
    const manager=getMediaSlots();
    releaseLock=followLock(st,manager,post,manualRuns);
    progress.submitted();
    const output=await spImagenExtension().generateImage(config,{reuseSnapshot:true,signal:progress.signal,onStep:progress.step});
    progress.set('Сохранение изображения','Добавляю новую версию к исходному RP-посту.',{stoppable:false,step:'save'});
    const stored=await manager.settle(post,kind,output,swipeMark);
    if(stored.waiting){progress.complete(WAITS_TITLE,WAITS_TEXT);return 'SP Imagen: восстановленная генерация ждёт в чате, где её заказали';}
    const savedAt=manager.whereIs(post),home=savedAt<0?null:homeOf(originalChat[savedAt],swipeMark).home;
    const versions=home?.extra?.ness_media_slots_v2?.[kind]?.versions;
    if(!Array.isArray(versions)||!versions.some(x=>x.src===stored?.src))
      throw Error('Изображение не подтверждено галереей. Черновик сохранён.');
    if(!stored.savePending)discardPostDraft(st,savedAt,home);
    if(stored.swipe!==undefined){
     dropFinishedDraft(st,savedAt,config.prompt);
     progress.complete('Изображение готово','Оно в свайпе №'+(stored.swipe+1)+' этого поста: для него картинку и заказали. Сейчас открыт другой.');
     return 'SP Imagen: восстановленная генерация сохранена в другом свайпе RP-поста #'+savedAt;
    }
    try{await manager.focus(savedAt,kind,true);}catch(error){console.warn('[SP Imagen] Could not focus saved image',error);}
    if(stored.savePending)progress.complete('Изображение добавлено','Чат ещё сохраняется. Не обновляй страницу до подтверждения.');
    else progress.complete('Изображение готово','Сохранено без повторного запроса режиссёру.');
    return 'SP Imagen: восстановленная генерация сохранена в RP-посте #'+savedAt;
   }finally{releaseLock();}
  }
  if(!draft.parser?.parsedScene)throw Error('Сохранённый черновик не содержит данных сцены. Не удаляй его до проверки.');
  if(preparationLocks.has(originalChat)||generationLocks.has(originalChat))throw Error('Подготовка или генерация уже выполняется.');
  nessGenerationTargets.set(originalChat,{index:request.index,message:post,text:post.mes,chatId:originalId,swipe:swipeMark});
  st.chatMetadata.variables ||= {};
  restoreParserToVariables(st.chatMetadata.variables,draft);
  progress.set('Сохранённая сцена','Проверь сохранённые детали и персонажей — повторного сбора постов нет.',{stoppable:false});
  await reviewScene(progress,{atOnce:request.atOnce===true});
  ensureOrigin();
  if(st.chatMetadata.variables.sp_imagen_preview_status!=='approved'){
   progress.close();
   return 'Подготовка остановлена; черновик сохранён.';
  }
  progress.set('Подготовка библиотеки','Подставляю актуальные описания из библиотеки.');
  await prepareLibrary();
  ensureOrigin();
  return await renderImage(kind,progress);
 }catch(error){progress.fail(error,reopenAfter(originalChat,originalId,originalChat.indexOf(post)));throw stopTold(progress,error);}
 finally{manualRuns.delete(originalChat);}
}

// Module: generate_at
// One entry point for post buttons. The request is ephemeral, never stored in chat metadata.
async function generateAt(request=null){
 const st=SillyTavern.getContext(),auto=request?.auto?{get mode(){return request.auto.mode;},npcs:request.auto.npcs!==false,get waiting(){return Number(request.auto.waiting)||0;},get index(){return request.chat.indexOf(request.message);},message:request.message,swipe:noteVariant(request.message).id}:null;
 if(!request||request.chat!==st.chat||request.chatId!==st.chatId||st.chat[request.index]!==request.message)throw Error('Выбранный пост или чат изменился. Нажми кнопку на посте заново.');
 validateKind(request.kind);
 // Asked before the draft is given up: a refusal later would cost the draft.
 requireNoAutoRun(st.chat);
 if(preparationLocks.has(st.chat)||generationLocks.has(st.chat))throw Error('Подготовка или генерация уже выполняется.');
 if(document.querySelector('#sp-imagen-review-overlay'))throw Error('Сначала закрой открытое окно.');
 // No window jumps out in the middle of the game: a picture that starts by itself tells what is missing on its card.
 if(!auto&&getExtension?.()?.setupNeeded?.({library:!masterLibraryRaw()&&!(getExtension().oneRequest?.()===true&&getExtension().openCast?.()===true),go:()=>getExtension().run('sp_ness_generate_at',request.kind,request)}))return 'Сначала подключи недостающее.';
 const existing=readPostDraft(st,request.index),scene=auto&&request.scene||null;
 if(existing&&request.anew===true&&!existing.final?.config?.prompt)discardPostDraft(st,request.index);
 else if(existing){
   if(auto)return 'Черновик сохранён без изменений.';
   if(!window.confirm('У этого поста уже есть начатая картинка. Начать заново и забыть её?\n\nЧтобы продолжить начатую, нажми «Отмена», а потом кнопку ↪ под этим постом.'))return 'Черновик сохранён без изменений.';
   discardPostDraft(st,request.index);
 }
 if(auto&&manualRuns.has(st.chat))throw Object.assign(Error('Сначала закончится картинка, запущенная вручную.'),{quiet:true});
 const progress=createSpImagenProgress({waiting:()=>auto?.waiting||0});
 const checkStopped=()=>{if(progress.signal.aborted)throw Error('Генерация остановлена пользователем.');};
 showAtPost(progress,request.message,request.kind);
 // Taken right before the try that gives it back: a card that failed to show must not leave the chat locked.
 const running=auto?autoRuns:manualRuns;running.add(st.chat);
 try{
  // Nothing is asked for a second time behind the back of the player: the card tells it and offers the request.
  if(scene&&!scene.raw)throw Object.assign(Error(scene.reason||'Модель чата не добавила сцену к ответу.'),{only:true,apart:true});
  progress.set('Сбор сцены и одежды', 'Читаю настроенное количество RP-постов и актуальный гардероб.');
  await prepareRp(request.kind,request.index,request.includeText,progress.signal,{translate:!scene});
  checkStopped();
  progress.set('Проверка сцены', auto?'Раскладываю сцену, одежду и персонажей.':'Проверь подготовленную сцену, одежду и состав персонажей.',{stoppable:false});
  if(scene)auto.castIds=scene.castIds;
  await reviewScene(progress,{auto});
  const live=SillyTavern.getContext();
  if(live.chat!==request.chat||live.chatId!==request.chatId)throw Error('Чат изменился.');
  checkStopped();
  if(live.chatMetadata.variables.sp_imagen_preview_status!=='approved'){
   progress.close();
   return 'Генерация отменена';
  }
  // Turned to another variant meanwhile: that one gets a picture of its own.
  if(auto&&noteVariant(request.message).id!==auto.swipe)throw Object.assign(Error('Этот вариант ответа перелистнули.'),{quiet:true});
  if(auto?.mode==='off')throw Object.assign(Error('Картинки после ответа выключены.'),{quiet:true});
  if(auto)markPicture(request.message); // from here on it costs a request, or the scene is spent
  progress.set('Подготовка библиотеки', 'Подставляю внешность выбранных персонажей.');
  await prepareLibrary();
  checkStopped();
  return await renderImage(request.kind,progress,{auto,scene:scene&&{...scene,again:askApart(request)}});
 }catch(error){
  if(error?.quiet)progress.close();else progress.fail(error,error?.apart?askApart(request):reopenAfter(request.chat,request.chatId,request.chat.indexOf(request.message),request,error));
  throw stopTold(progress,error);
 }finally{running.delete(request.chat);}
}

// Module: runtime_exports
/** What the prompt editor by areas needs from the library and the text model. */
const promptTools={
 catalog:kind=>loadCompositionSettings().catalogs?.[validateKind(kind)]||{},
 /** The looks of one character for every view. Areas of the body that depend on the scene are not a part of it. */
 /** `words`: the person in this very prompt. The hairstyle is looked for there: today it may be another one. */
 async views(name,id='',words=null){
  await libraryStore?.refresh();
  if(!masterLibraryRaw())return null;
  const data=loadMasterLibrary(),found=findCharacter(new Map(Object.entries({...data.personas,...data.characters})),{id,name});
  if(!found)return null;
  const said=words===null?null:String(words).toLowerCase(),hair=said===null?getExtension?.()?.hairOf?.(found.id)||[]:[...(getExtension?.()?.closetPaint?.()||[])].filter(([text,one])=>one.slot==='hair'&&text&&(said.includes(text)||one.back&&said.includes(one.back.toLowerCase()))).map(([text])=>({slot:'hair',text}));
  const e=restyleEntry(prepareBodyAppearance(found.record),hair),views={};
  if(hasConfiguredAppearanceViews(e)){
   const records=createFinalAppearanceVisibility(new Map([['person',{base:e.base,name:e.name,ranges:e.appearanceRanges||[],selections:e.appearanceSelections||{},appearanceFormat:e.appearanceFormat||'tags'}]]));
   for(const preset of Object.keys(NESS_APPEARANCE_PRESETS)){const report=[];insertVisibleAppearance('[[NESS_VIS:person:'+preset+']]',records,{report});if(report[0]?.text)views[preset]=report[0].text;}
  }
  return {id:found.id,name:e.name,views,prose:(e.appearanceFormat||'tags')==='prose'};
 },
 /** Outfits of the photo wardrobe for the clothes of one character. */
 get wardrobe(){return getExtension?.()?.promptWardrobe||null;},
 /** The director corrects its own prompt by a wish: one request. The looks of the library are put in by the code. */
 async rewritePrompt(kind,prompt,{wish='',map={},story=''}={},signal){
  const people=splitPrompt(prompt).people,cards=[];
  for(const person of people)cards.push(await promptTools.views(person.name,(map.people||[]).find(item=>item.name===person.name)?.id,prompt.slice(person.from,person.to)));
  // Somebody of the library whom the wish calls into the picture.
  if(masterLibraryRaw()){
   const data=loadMasterLibrary(),entries=Object.entries({...data.personas,...data.characters}),called=nameFinder(wish),word=wordFinder(wish),own=ownNameWords(entries.map(([id,e])=>[id,[e.name,...(e.aliases||[])]]));
   for(const [id,e] of entries){
    if(cards.some(card=>card?.id===id)||!([e.name,e.promptName,...(e.aliases||[])].filter(Boolean).some(called)||(own.get(id)||[]).some(word)))continue;
    const card=await promptTools.views(e.name,id),looks=Object.keys(card?.views||{}).length?card.views:{looks:prepareBodyAppearance(e).base||''};
    if(Object.values(looks).some(text=>String(text).trim()))cards.push({id,name:e.promptName||e.name,views:looks});
   }
  }
  const answer=await requestNessText(kind,editRequest(prompt,{wish,map,cards,facts:story}),signal);
  return applyEdit(prompt,answer,{wish,map,cards});
 },
 viewImage:(...view)=>getMediaSlots?.()?.viewImage?.(...view),
 async rewriteScene(kind,prompt,{mood='',wish='',map={}},signal){
  const techniques=promptTools.catalog(kind)[mood]||'';
  return applyScene(prompt,await requestNessText(kind,sceneRequest(prompt,{mood,techniques,wish,map}),signal),map);
 },
};
/** The question to the director for a reply that is not written yet: the chat model answers it together with the reply. */
async function askScene(kind,{npcs=true}={}){
 const st=SillyTavern.getContext(),index=await lastRpIndex(st.chat);
 if(index<0)throw Error('В чате пока нет постов, по которым можно собрать сцену.');
 const progress={signal:new AbortController().signal,set(){},close(){},fail(){}},message=st.chat[index];
 await prepareRp(kind,index,true,null,{translate:false});
 // Those who write the story are at hand even when the latest posts do not name them.
 const data=loadMasterLibrary(),directory=new Map(Object.entries({...data.personas,...data.characters}));
 const castIds=[st.name1,st.name2].map(name=>name&&findCharacter(directory,{name})?.id).filter(Boolean);
 const auto={mode:'draw',npcs,castIds,index,message,swipe:noteVariant(message).id,waiting:0};
 await reviewScene(progress,{auto});
 if(st.chatMetadata.variables.sp_imagen_preview_status!=='approved')throw Error('Не получилось собрать сцену.');
 await prepareLibrary();
 return await renderImage(kind,progress,{auto,ask:true});
}
/** Something of SP Imagen is being prepared or drawn, or a window is open: a picture that starts by itself waits. */
const isBusy=chat=>generationLocks.has(chat)||preparationLocks.has(chat)||reviewLocks.has(chat)||autoRuns.has(chat)||manualRuns.has(chat)||getMediaSlots?.()?.busy?.()===true
 ||Boolean(document.querySelector('#sp-imagen-review-overlay,.spi-overlay:not(.spi-collapsed,.spi-parked)'));
return {isBusy,isWorking:chat=>generationLocks.has(chat)||preparationLocks.has(chat)||autoRuns.has(chat)||manualRuns.has(chat),promptTools,generateAt,askScene,resumePost,prepareRp,reviewScene,prepareLibrary,manualPrepare,prepareNpc,selectComposition,renderImage,openLibrary,openSettings,utilities:{cleanRpVisualText,normalizeImagePrompt,parseImageHtml,getVisibleRpText,loadGen2Settings,validateGen2Settings,readConfiguredWardrobe,collectConfiguredRp,cleanConfiguredRp,saveGen2Settings,configuredDirectorPrompt,createGen2SettingsPanel,loadMasterLibrary,validateMasterLibrary,libraryEntries,masterLibraryRaw}};

}

/**
 * The same question for a reply that is not written yet. It is put together in a copy of the chat, so that nothing of the open one
 * changes: neither its notes nor a picture that is being prepared there right now. `skipLast`: this reply replaces the last one.
 */
export async function askForScene({ getExtension, getMediaSlots, libraryStore }, { kind, npcs = true, skipLast = false }) {
 const real=globalThis.SillyTavern.getContext(),posts=skipLast?real.chat.slice(0,-1):[...real.chat];
 // Nothing is written yet: a card without a greeting, or the first words from the start screen. The reply will be the first post.
 if(!posts.length)posts.push({name:real.name2,mes:String(real.name2||'').trim()||'-',is_user:false,is_system:false,send_date:'',extra:{}});
 const copy={...real,chat:posts.map(message=>({...message})),chatMetadata:{...real.chatMetadata,variables:JSON.parse(JSON.stringify(real.chatMetadata?.variables||{}))},saveMetadata:async()=>{},saveChat:async()=>{}};
 return await createSpImagenRuntime({getExtension,getMediaSlots,libraryStore,readContext:()=>copy}).askScene(kind,{npcs});
}
