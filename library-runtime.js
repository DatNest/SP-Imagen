import { readLibraryPins, chosenLibraryVersion, versionEntries, resolveLibraryEntry, writeLibraryVersion, versionAppearance, setLibraryVersionIcon, validateLibraryVersions, saveLibraryPin } from './library-versions.js';
import { loadNessTheme, applyNessTheme, normalizeNessTheme, activeNessThemeForEditor, themeSettingsLocation, NESS_THEME_MODE_KEY, NESS_CUSTOM_THEME_KEY } from './theme-runtime.js';
import { duplicateWarningsEnabled, setDuplicateWarnings } from './appearance-overlap.js';
import { addFieldHelp } from './onboarding.js';
import { createDialogHeader, createOwnedDialogShell, mountOwnedDialog, unfoldDialog, keyOutsideFolded } from './dialog-shell.js';
import { NESS_FIELD_HELP, NESS_HELP_LABELS, NESS_THEME_LABELS, NESS_APPEARANCE_ALWAYS, NESS_APPEARANCE_PRESETS, NESS_APPEARANCE_RULES, MASTER_LIBRARY_KEY, MASTER_SNAPSHOT_KEY, MASTER_BACKUP_KEY, cloneLibrary, safeLibraryId } from './shared-data.js';
import { normalizeAppearanceRules, normalizeAppearanceRanges, normalizeAppearanceSelections, visibleAppearanceRanges } from './appearance-visibility.js';
import { createAppearanceBoard, normalizeSkinTags, normalizeAppearanceSections, normalizeAppearanceCatalog, moveBaseRanges, parseBaseTags, SKIN_PRESETS, NSFW_PRESETS } from './appearance-board.js';
import { openCharacterIconEditor } from './character-icon-editor.js';
import { LEGACY_BODY_FIELDS, prepareBodyAppearance } from './legacy-body-migration.js';
import { applyCommittedIcon } from './library-persistence.js';
import { forgottenPhotos, hasPhotos, libraryPhoto, setLibraryPhoto } from './library-photo.js';
import { addAppearance } from './appearance-photo.js';
import { cardPieces, newAliases, supplementCard } from './card-merge.js';
import { createPiecePicker } from './card-merge-view.js';
import { otherNames } from './move-people.js';
import { createPhotoStrip, freeLabel, openAppearanceChoice } from './library-photo-view.js';
import { auditLostTags, recoverLostTags, restoreStoredAssignments, deleteLostTag, RECOVERY_MODES } from './tag-recovery.js';
import { readStoredRegionAssignments, writeStoredRegionAssignments, autoRegionAssignments } from './appearance-mode-state.js';
import { bulkTagState, setBulkTag, deleteLibraryRecords, untouchedCard, restoreLibraryRecord } from './library-bulk-actions.js';
import { createEntryExport, parseEntryImport, applyEntryImport, validateEntryData } from './library-entry-transfer.js';
import { openTagLayoutWindow } from './tag-layout-view.js';
import { suggestFormsAll } from './name-forms.js';
import { subjectOf } from './npc-record.js';
// Generated from NESS_GEN2_STUDIO/modules.
export function createSpImagenLibraryRuntime({ getExtension, libraryStore } = {}){
const NESS_RECOVERED_BODY={
  "version": 1,
  "records": {
    "ness": {
      "name": "Несс",
      "aliases": [
        "Ness",
        "Несс",
        "Инес",
        "Анест",
        "Нест"
      ],
      "fields": {
        "nudeUpper": "\n      medium bust, pale pink nipples,\n      old pale thin ring-shaped scars around both areolas; \nsoft fleshy stomach, slight tummy,\nsmall lower belly pouch,\nsoft waist with gentle fullness\n    ",
        "nudeLower": "\nprominent, slightly elongated labia minora,\nsoft inner labia visibly protruding beyond the outer labia,\ninner labia tapering upward into the upper vulvar folds\n"
      }
    },
    "ji": {
      "name": "Джи",
      "aliases": [
        "Джи",
        "Анжеллис Каролайн",
        "Анжеллис",
        "Ji",
        "Angellice"
      ],
      "fields": {
        "nudeUpper": "\nsmall bust, AA cup, natural breast shape,\ndainty pale pink nipples\n  ",
        "nudeLower": "\nsmall dark segmented plates on pubic area,\nsmooth skin surrounding plates,\nplump mons pubis,\nfull rounded labia majora,\nsoft natural contours\n  "
      }
    },
    "yukio": {
      "name": "Юкио Окумура",
      "aliases": [
        "Yukio Okumura",
        "Юкио Окумура",
        "Yukio",
        "Юкио"
      ],
      "fields": {
        "nudeUpper": "\n      lean athletic torso, defined pectorals,\n      broad shoulders, narrow waist, flat stomach,\n      subtle abdominal definition, natural muscular proportions, rare beauty marks all over the body\n    ",
        "nudeLower": "\n      natural adult male anatomy, small-to-average-sized penis,\n      slightly upward curve with a couple of beauty marks\n      on foreskin, compact scrotum with one beauty mark,\n      non-exaggerated proportions\n    "
      }
    },
    "clark": {
      "name": "Кларк Кент",
      "aliases": [
        "Clark Kent",
        "Кларк Кент",
        "Clark",
        "Кларк"
      ],
      "fields": {
        "nudeUpper": "\n      massive beefy muscular upper body,\n      extremely broad shoulders, thick powerful neck,\n      huge full rounded pectorals, broad chest,\n      wide ribcage, thick upper arms, large rounded biceps,\n      thick forearms, solid dense torso, sturdy waist,\n      softly defined abdomen, slight lower belly softness,\n      smooth rounded muscle contours,\n      faint happy trail below navel, light underarm hair\n    ",
        "nudeLower": "\n      natural adult male anatomy,\n      slightly above-average penis size,\n      proportionate scrotum, natural relaxed proportions,\n      heavy beefy lower body, broad hips,\n      thick powerful thighs, large rounded quadriceps,\n      full muscular glutes, thick calves, heavy solid proportions\n    "
      }
    },
    "jimmy": {
      "name": "Джимми Олсен",
      "aliases": [
        "Jimmy Olsen",
        "Джимми Олсен",
        "Jimmy",
        "Джимми",
        "James Olsen",
        "Джеймс Олсен",
        "James Bartholomew Olsen"
      ],
      "fields": {
        "nudeUpper": "\n      slim youthful masculine torso, lean chest,\n      moderately defined shoulders, slender arms,\n      flat abdomen, subtle natural muscle definition\n    "
      }
    },
    "superman": {
      "name": "Супермен",
      "aliases": [
        "Superman",
        "Супермен",
        "Kal-El",
        "Кал-Эл",
        "Кал-Эль"
      ],
      "fields": {
        "nudeUpper": "\n      broad muscular chest, large defined pectorals,\n      thick muscular arms, broad shoulders, defined abdomen,\n      narrow muscular waist, heroic athletic proportions\n    ",
        "nudeLower": "\n      natural adult male anatomy, large athletic thighs,\n      strong legs, natural proportions\n    "
      }
    },
    "perry": {
      "name": "Перри Уайт",
      "aliases": [
        "Perry White",
        "Перри Уайт",
        "Perry",
        "Перри"
      ],
      "fields": {
        "nudeUpper": "\n      older masculine torso, broad chest, soft sturdy build,\n      moderate natural body hair on chest,\n      slightly softened abdomen, mature natural proportions\n    ",
        "nudeLower": "\n      natural adult male anatomy, mature proportions,\n      no exaggerated anatomy\n    "
      }
    },
    "cat": {
      "name": "Кэт Грант",
      "aliases": [
        "Cat Grant",
        "Кэт Грант",
        "Cat",
        "Кэт"
      ],
      "fields": {
        "nudeUpper": "\n      slender adult female upper body,\n      narrow gently sloping shoulders,\n      delicate collarbones, slim neck,\n      slender upper arms, narrow wrists,\n      proportionate feminine bust,\n      gently defined ribcage, narrow waist,\n      smooth natural abdominal contours,\n      subtle waist definition,\n      warm medium brown skin\n    ",
        "nudeLower": "\n      natural adult female anatomy,\n      slender feminine lower body,\n      gently rounded hips, slim pelvis,\n      long lean thighs, subtle natural curves,\n      softly rounded glutes, slender knees,\n      long tapered calves, narrow ankles,\n      elongated graceful leg proportions,\n      warm medium brown skin\n    "
      }
    },
    "denji": {
      "name": "Денджи",
      "aliases": [
        "Denji",
        "Денджи"
      ],
      "fields": {
        "nudeUpper": "\nlean athletic adult male torso,\nmoderately defined pectoral muscles,\nslightly visible ribcage,\nsubtle abdominal muscle definition,\nflat stomach, narrow waist,\nslim muscular arms,\nprominent collarbones,\nnatural masculine proportions,\nchainsaw starter cord protruding from sternum\n    ",
        "nudeLower": "\nnatural adult male anatomy,\nsmall-to-average-sized penis,\nslightly curved shaft,\nsubtle natural asymmetry,\nproportionate scrotum,\nnatural relaxed proportions,\nnarrow hips, slim pelvis,\nlean muscular thighs,\nslender knees, defined calves,\nnatural masculine lower body proportions\n    "
      }
    },
    "chainsaw_man": {
      "name": "Человек-бензопила",
      "aliases": [
        "Chainsaw Man",
        "Chainsawman",
        "Человек-бензопила",
        "Человек Бензопила"
      ],
      "fields": {
        "nudeUpper": "\nlean muscular adult male torso,\ndefined pectoral muscles,\nnarrow muscular abdomen,\nvisible ribcage contours,\nmoderately broad shoulders,\nslim muscular upper arms,\nhuman skin on torso,\nmechanical chainsaw forearms,\nchainsaw starter cord in center of chest\n    ",
        "nudeLower": "\nnatural adult male anatomy,\nsmall-to-average-sized penis,\nslightly curved shaft,\nsubtle natural asymmetry,\nproportionate scrotum,\nnatural relaxed proportions,\nnarrow hips, slim pelvis,\nlong lean muscular thighs,\ndefined knees, lean calves,\nhuman-shaped lower limbs,\nnatural masculine proportions\n    "
      }
    },
    "kishibe": {
      "name": "Кишибе",
      "aliases": [
        "Kishibe",
        "Кишибе",
        "岸辺"
      ],
      "fields": {
        "nudeUpper": "\nmature masculine torso,\nlean muscular chest,\nbroad shoulders, strong upper arms,\ndefined forearms, prominent tendons,\nnatural pectoral muscles,\nfirm abdomen, subtle muscle definition,\nslightly softened lower stomach,\nnatural body hair,\nlight chest hair, faint happy trail,\nweathered skin texture\n  ",
        "nudeLower": "\nnatural mature adult male anatomy,\naverage-sized penis,\nproportionate scrotum,\nnatural relaxed proportions,\nsubtle natural asymmetry,\nnarrow sturdy hips,\nlean muscular thighs,\ndefined quadriceps, strong calves,\nnatural body hair\n  "
      }
    },
    "haruki": {
      "name": "Харуки",
      "aliases": [
        "Харуки",
        "Haruki",
        "Хару"
      ],
      "fields": {
        "nudeUpper": "\nslim masculine torso,\nflat narrow chest,\nslender shoulders,\nlong narrow ribcage,\ndefined collarbones,\nvisible clavicles,\nsoft rib definition,\nslim abdomen,\nnarrow waist,\ngentle lower abdominal definition,\ndelicate elegant build,\n\nextensive black-and-gray tattoos from neck to hips,\ndense tattoo coverage across chest sides, ribs, stomach, and lower abdomen,\nsnake-themed and abstract tattoo motifs,\nornamental black-and-gray tattoo composition\n  ",
        "nudeLower": "\nnatural adult male anatomy,\nslender pelvis,\nnarrow hips,\nlean upper thighs,\nlong slim legs,\nsmall-to-average-sized penis,\nnatural relaxed proportions,\n\nblack-and-gray tattoo work continuing across lower abdomen,\nhips, and upper thighs\n  "
      }
    },
    "astra": {
      "name": "Астра Вайтон",
      "aliases": [
        "Astra",
        "Astra Vayton",
        "Астра",
        "Vayton"
      ],
      "fields": {
        "nudeUpper": "slender torso, pale skin, natural medium breasts, pink nipples, delicate collarbones, smooth skin",
        "nudeLower": "slender legs, natural female anatomy, pale skin, narrow hips, pussy, hairless pussy"
      }
    }
  }
};
async function activateNessProfile(){return true;}
async function routeImages(method,kind){const map={generateAt:'sp_ness_generate_at',prepareRp:'sp_ness_'+kind+'_scene_parser',openSettings:'sp_ness_settings'};return getExtension?.()?.run(map[method],kind);}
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
  popup=D.createElement('div');popup.className='ness-tooltip';if(id)popup.id=id;popup.setAttribute('role','tooltip');popup.textContent=(typeof text==='function'?text():text).replace(/([.!?])\s+(?=[А-ЯЁ«])/gu,'$1\n');applyNessTheme(popup,loadNessTheme());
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
 // Vertical lists already scroll natively; horizontal-only strips also accept wheel input.
 const wheelAlongX=node=>{
  node.addEventListener('wheel',event=>{
   if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey)return;
   if(Math.abs(event.deltaY)<=Math.abs(event.deltaX))return;
   if(node.scrollWidth<=node.clientWidth+1||node.scrollHeight>node.clientHeight+1)return;
   const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?node.clientWidth:1);
   const next=Math.max(0,Math.min(node.scrollWidth-node.clientWidth,node.scrollLeft+delta));
   if(next===node.scrollLeft)return;
   node.scrollLeft=next;event.preventDefault();
  },{passive:false});
 };
 return {el,clear,input,area,field,button,choice,checkbox,section,row,note,help,tip,wheelAlongX};
}

function createNessTabs(ui,parent,label,onSelect=()=>{}){
 const {el,button}=ui,bar=el('div',undefined,parent,'ness-tab-strip'),tabs=[];
 ui.wheelAlongX?.(bar);
 bar.setAttribute('role','tablist');bar.setAttribute('aria-label',label);
 const viewport=el('div',undefined,parent,'ness-tab-viewport');
 function select(index,focus=false){
  for(const [i,{tab,content}] of tabs.entries()){
   const active=i===index;
   tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;content.hidden=!active;
  }
  onSelect(index);
  if(focus)tabs[index].tab.focus();
 }
 return {bar,viewport,add(title){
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
 const head=el('div',undefined,box,'ness-child-head');el('h4',title,head);const close=button('×',head,undefined,'icon quiet');close.setAttribute('aria-label','Закрыть: '+title);
 const body=el('div',undefined,box,'ness-child-body'),actions=el('div',undefined,box,'ness-child-actions');let closed=false;
 function finish(){if(closed)return;closed=true;closeNessTooltip();D.removeEventListener('keydown',key,true);for(const [e,inert]of siblings)e.inert=inert;shade.remove();previous?.focus?.();onClose();}
 const key=e=>{if(document.querySelector('.spi-guide-explain-overlay,[data-ms=image-viewer]'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish();}else if(e.key==='Tab'){const nodes=[...box.querySelectorAll('button,input,textarea,select,summary')].filter(n=>!n.disabled&&!n.hidden&&n.getClientRects?.().length);if(!nodes.length)return;const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&D.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&D.activeElement===last){e.preventDefault();first.focus();}}};
 D.addEventListener('keydown',key,true);close.onclick=finish;shade.onclick=e=>{if(e.target===shade)finish();};close.focus();
 return {...ui,shade,box,body,actions,finish,get closed(){return closed;}};
}

// Module: alias_tags
function createAliasTags(D,values,onChange,nameOf=null,womanOf=null){
 const ui=createUiKit(D),element=ui.el('div',undefined,undefined,'ness-aliases');
 ui.el('span','Другие имена и псевдонимы',element,'ness-label');
 element.setAttribute('role','group');element.setAttribute('aria-label','Другие имена и псевдонимы');
 const chips=ui.el('div',undefined,element,'ness-alias-chips'),input=ui.input('');
 input.placeholder='Введи имя и нажми Enter';input.setAttribute('aria-label','Добавить псевдоним');input.setAttribute('enterkeyhint','done');input.setAttribute('autocomplete','off');element.appendChild(input);
 ui.help(element,'Другие имена и псевдонимы',input);
 let items=[...(values||[])];
 function render(){
  const views=['.ness-tab-viewport','.ness-editor-pages'].map(name=>element.closest?.(name)).filter(Boolean).map(node=>[node,node.scrollTop]);
  const existing=new Map([...chips.children].map(node=>[node.dataset.alias,node]));
  items.forEach((name,index)=>{
   let chip=existing.get(name);if(!chip){chip=ui.el('span',undefined,undefined,'ness-alias-chip');chip.dataset.alias=name;ui.el('span',name,chip);
    const remove=ui.button('×',chip,()=>{items=items.filter(value=>value!==name);render();onChange();},'icon quiet');remove.setAttribute('aria-label','Удалить псевдоним '+name);remove.title='Удалить '+name;}
   if(chips.children[index]!==chip)chips.insertBefore(chip,chips.children[index]||null);existing.delete(name);
  });for(const chip of existing.values())chip.remove();
  for(const [node,top] of views)node.scrollTop=top;
 }
 function add(text){
  const names=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);let changed=false;
  for(const name of names)if(!items.includes(name)){items.push(name);changed=true;}
  if(changed){render();onChange();}return changed;
 }
 function commit(){const text=input.value;input.value='';return add(text);}
 // Other cases of the name are never guessed (Nest, 29.12.2026): SP offers them, and the player taps the right ones.
 if(nameOf){
  const formsRow=ui.el('div',undefined,element,'ness-alias-forms'),formsNote=ui.el('p','',element,'ness-note ness-alias-forms-note');formsNote.hidden=true;
  const suggest=ui.button('Подсказать формы',formsRow,()=>{
   const name=String(nameOf()||'').trim(),woman=womanOf?.(),all=name?suggestFormsAll([name,...items],{woman}):[],forms=all.filter(form=>!items.includes(form));
   for(const node of [...formsRow.querySelectorAll('.ness-alias-form')])node.remove();
   formsNote.hidden=false;
   formsNote.textContent=!name?'Сначала впиши имя на первой вкладке.':!all.length?'Для «'+name+'» форм не придумать: впиши их вручную, если нужны.':!forms.length?'Все формы уже среди имён.':'Нажми те, что встречаются в чате: «Дару», «Дарой». SP узнаёт человека только по вписанным именам.';
   for(const form of forms){const offer=ui.button('+ '+form,formsRow,()=>{add(form);offer.remove();if(!formsRow.querySelector('.ness-alias-form'))formsNote.textContent='Все формы уже среди имён.';},'quiet ness-alias-form');offer.setAttribute('aria-label','Добавить форму '+form);}
  },'quiet ness-alias-suggest');
  suggest.setAttribute('aria-label','Подсказать другие падежи имени');
 }
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();commit();}};
 input.oninput=()=>{if(/[\r\n]/.test(input.value))commit();else onChange();};
 input.onpaste=e=>{const text=e.clipboardData?.getData('text/plain');if(text&&/[\r\n]/.test(text)){e.preventDefault();commit();add(text);}};
 render();return {element,input,commit,get values(){return items.slice();}};
}

// Module: virtual_list
// Keep only the visible rows plus a small scroll buffer in the DOM.
function createVirtualList(D,container,renderRow,{rowHeight=56,overscan=6,emptyText='Ничего не найдено.',columns=()=>1,mountRow=()=>{},keyOf=item=>item?.id??item,updateRow=()=>{}}={}){
 const ui=createUiKit(D),top=ui.el('div',undefined,container),rows=ui.el('div',undefined,container,'ness-library-virtual-rows'),bottom=ui.el('div',undefined,container);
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

// Module: dialogs
function createDialogShell(kind='review'){
 return createOwnedDialogShell(kind,{loadTheme:loadNessTheme,applyTheme:applyNessTheme});
}
function mountDialog(overlay,onChatChanged){
 return mountOwnedDialog(overlay,{onChatChanged,onCleanup:()=>{closeNessTooltip();closeNessTheme();}});
}

async function previewFinalPrompt(config, origin) {
 const {overlay,panel}=createDialogShell('prompt');
 const ui=createUiKit(document);createNessHeader(document,panel,'Итоговый промпт','Последняя проверка перед генерацией','NAI5');
 const scroll=ui.el('div',undefined,panel);scroll.setAttribute('data-review-scroll','');
 const tools=ui.el('div',undefined,scroll,'ness-prompt-toolbar');ui.el('span','✎ Готовое задание · можно редактировать',tools);
 ui.el('span',config.aspect_ratio+' · '+config.image_size,tools,'ness-badge');const counter=ui.el('span','',tools,'ness-badge');
 const field=ui.area('');field.setAttribute('data-final-prompt','');field.setAttribute('aria-label','Итоговый промпт');ui.field(scroll,'Итоговый промпт',field);
 const actions=ui.el('footer',undefined,panel);actions.setAttribute('data-review-actions','');
 const error=ui.el('p','',actions,'ness-error');error.setAttribute('data-error','');error.style.display='none';
 const cancel=ui.button('Отмена',actions),send=ui.button('Отправить в NAI5',actions,undefined,'primary');cancel.setAttribute('data-preview-cancel','');send.setAttribute('data-preview-send','');
 field.value=config.prompt;const updateCount=()=>{counter.textContent=field.value.length.toLocaleString('ru-RU')+' / 45 000 знаков';};field.oninput=updateCount;updateCount();
 const previousFocus=document.activeElement;
 let onChatSwitch=()=>{};
 const cleanupViewport=mountDialog(overlay,()=>onChatSwitch());
 return await new Promise(resolve=>{
  let closed=false;
  const close=result=>{
   if(closed)return;closed=true;
   document.removeEventListener('keydown',onKey,true);
   cleanupViewport();overlay.remove();previousFocus?.focus?.();resolve(result);
  };
  onChatSwitch=()=>close(false);
  const onKey=e=>{if(keyOutsideFolded(panel,e)||document.querySelector('.spi-guide-explain-overlay'))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(false);}};
  document.addEventListener('keydown',onKey,true);
  cancel.onclick=()=>close(false);
  panel.querySelector('.ness-close-dialog').onclick=()=>cancel.click();
  overlay.onclick=e=>{if(e.target===overlay)close(false);};
  send.onclick=()=>{
   if(closed)return;
   error.style.display='none';
   const now=SillyTavern.getContext();
   if(now.chat!==origin.chat||now.chatId!==origin.id||now.chat.length!==origin.count){error.textContent='Чат изменился. Отмени отправку и запусти профиль заново.';error.style.display='block';return;}
   const edited=field.value.trim();
   if(!edited){error.textContent='Промпт не может быть пустым.';error.style.display='block';return;}
   config.prompt=edited;
   close(true);
  };
 });
}


// Module: library_view
// Fixed, theme-neutral line icons. No external font or image dependencies.
const LIBRARY_ICONS={
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
 tools:'<path d="M14 6a5 5 0 0 0-6 6L3 17l4 4 5-5a5 5 0 0 0 6-6l-4 3-3-3z"/>',
 import:'<path d="M13 3H5v18h14v-9M13 3l6 6h-6zM12 10v7m-3-3 3 3 3-3"/>',
 export:'<path d="M13 3H5v18h14v-9M13 3l6 6h-6zM12 18v-7m-3 3 3-3 3 3"/>',
 save:'<path d="M4 3h14l3 3v15H3V3zM7 3v6h10V3M7 21v-8h10v8"/>',
 saved:'<path d="m5 12 4 4 10-10"/>',
 loading:'<path d="M12 3a9 9 0 1 1-9 9"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
 expand:'<path d="m6 9 6 6 6-6"/>',
 chat:'<path d="M4 4h16v12H9l-5 4zM8 9h8m-8 3h5"/>',
 clear:'<path d="m6 6 12 12M18 6 6 18"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 pencil:'<path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15z"/>',
 pin:'<path d="m16 3 5 5-4 3-1 5-8-8 5-1zM8 16l-5 5"/>',
};
function libraryIcon(node,key,label,withText=false){
 node.replaceChildren();
 const svg=node.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'19',height:'19',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 svg.innerHTML=LIBRARY_ICONS[key];node.appendChild(svg);
 if(withText){const text=node.ownerDocument.createElement('span');text.className='ness-library-action-label';text.textContent=label;node.appendChild(text);}
 node.title=label;node.setAttribute('aria-label',label);
}
function createLibraryView(D){
 const ui=createUiKit(D),{el,input,field,button,note}=ui,{overlay,panel}=createDialogShell('library');panel.setAttribute('data-view','list');
 const {badge:total}=createNessHeader(D,panel,'Библиотека','Персонажи и постоянные образы','SP Imagen');
 const tools=el('div',undefined,panel,'ness-library-tools'),filters=el('div',undefined,tools,'ness-library-filters');
 const search=field(filters,'⌕ Поиск',input('','search'));search.placeholder='Найти персонажа…';search.setAttribute('data-library-search','');search.setAttribute('aria-label','Поиск персонажей');
 const mobile=window.matchMedia?.('(max-width:767px), (pointer:coarse)');
 const searchField=search.parentElement;searchField.classList.add('ness-library-search-field');
 const searchToggle=button('',filters,undefined,'icon quiet ness-library-search-toggle');libraryIcon(searchToggle,'search','Поиск персонажей');searchToggle.setAttribute('aria-expanded','false');
 let searchOpen=false;
 const setSearchOpen=(open,focus=true)=>{searchOpen=Boolean(open);filters.dataset.searchOpen=String(searchOpen);searchField.hidden=Boolean(mobile?.matches&&!searchOpen);searchToggle.setAttribute('aria-expanded',String(searchOpen));if(searchOpen&&focus)search.focus({preventScroll:true});};
 setSearchOpen(false,false);
 searchToggle.onclick=()=>setSearchOpen(filters.dataset.searchOpen!=='true');
 // A pointer elsewhere folds the search field, but keeps its query.
 panel.addEventListener('click',e=>{if(!searchToggle.contains(e.target)&&!searchField.contains(e.target))setSearchOpen(false,false);});
 search.addEventListener('keydown',e=>{if(e.key==='Escape'&&filters.dataset.searchOpen==='true'){e.stopPropagation();setSearchOpen(false);}});
 search.addEventListener('input',()=>searchToggle.dataset.hasQuery=String(!!search.value));
 const add=button('+ Персонаж',filters,undefined,'primary ness-library-add');add.setAttribute('data-library-add','');
 const entryImport=button('Импорт карточки',filters,undefined,'quiet ness-library-entry-import');entryImport.setAttribute('data-library-entry-import','');ui.tip(entryImport,'Добавить или заменить только одну персону или персонажа из отдельного JSON. Остальные записи не изменятся.');
 const entryMove=button('Из других расширений',filters,undefined,'quiet ness-library-entry-move');entryMove.hidden=true;ui.tip(entryMove,'Перенести персонажей из SillyWardrobe, sillyimages, notsosillynotsoimages и SLAY Images. Там ничего не меняется.');
 const listLayout=el('div',undefined,filters,'ness-library-layout');listLayout.setAttribute('role','group');listLayout.setAttribute('aria-label','Вид списка персонажей');
 const layoutList=button('☰',listLayout,undefined,'quiet'),layoutGrid=button('▦',listLayout,undefined,'quiet');
 layoutList.title='Список';layoutList.setAttribute('aria-label','Список');layoutGrid.title='Карточки';layoutGrid.setAttribute('aria-label','Карточки');
 const tagTools=el('div',undefined,tools,'ness-tag-tools'),addTag=button('+ Тег',tagTools),tagStrip=el('div',undefined,tagTools,'ness-tag-strip');tagStrip.setAttribute('data-tag-filters','');
 const editTag=button('⋯',tagTools,undefined,'icon quiet');editTag.hidden=true;editTag.setAttribute('aria-label','Изменить выбранный тег');ui.tip(editTag,'Имя, цвет и удаление выбранного тега.');
 const tagEditor=el('div',undefined,tagTools,'ness-tag-editor');tagEditor.hidden=true;
 const tagName=field(tagEditor,'Название тега',input(''));tagName.placeholder='Новый тег';tagName.setAttribute('aria-label','Название тега');
 const tagColor=field(tagEditor,'Цвет тега',input('#c4b3db','color'));tagColor.parentNode.className+=' ness-tag-color-field';
 const applyTag=button('✓ Готово',tagEditor),deleteTag=button('Удалить',tagEditor,undefined,'danger'),cancelTag=button('×',tagEditor,undefined,'icon quiet');cancelTag.setAttribute('aria-label','Закрыть редактирование тега');
 const bulk=el('div',undefined,tagTools,'ness-library-bulk');bulk.hidden=true;const bulkActions=el('div',undefined,bulk,'ness-row');
 const bulkDelete=button('',bulkActions,undefined,'icon quiet ness-library-bulk-delete');libraryIcon(bulkDelete,'trash','Удалить выбранных персонажей');
 const bulkExport=button('',bulkActions,undefined,'icon quiet');libraryIcon(bulkExport,'export','Экспорт выбранной карточки JSON');bulkExport.hidden=true;
 const workspace=el('div',undefined,panel,'ness-library-workspace'),listpane=el('div',undefined,workspace,'ness-library-listpane');
 listpane.appendChild(tools); // Search and filters belong to the left library sidebar.
 const resultCount=el('p','',listpane,'ness-library-count'),list=el('div',undefined,listpane);list.setAttribute('data-library-list','');
 const form=el('div',undefined,workspace,'ness-library-editorpane');form.setAttribute('data-library-editor','');
  const actions=el('footer',undefined,panel,'ness-footer-library');actions.setAttribute('data-review-actions','');
 const footerLeft=el('div',undefined,actions,'ness-footer-left'),importButton=button('↥',footerLeft,undefined,'icon quiet'),exportButton=button('↧',footerLeft,undefined,'icon quiet');
 libraryIcon(importButton,'import','Импорт библиотеки');libraryIcon(exportButton,'export','Экспорт библиотеки');
 const cardScope=()=>panel.getAttribute('data-view')==='editor';
 function syncTransferScope(){
  const scope=cardScope()?'card':'library';
  for(const [control,verb] of [[importButton,'Импорт'],[exportButton,'Экспорт']]){
   const label=verb+(scope==='card'?' карточки персонажа':' библиотеки');
   control.dataset.transferScope=scope;control.title=label;control.setAttribute('aria-label',label);
  }
 }
 ui.tip(importButton,()=>cardScope()?'Заменить открытую карточку из JSON. ID, тип записи и групповые теги сохраняются.':'Импорт всей библиотеки из JSON. Файл загрузится в черновик; действующая библиотека изменится после сохранения.');
 ui.tip(exportButton,()=>cardScope()?'Экспорт только открытой карточки персонажа в JSON.':'Экспорт всей текущей библиотеки в JSON: записи, внешность, псевдонимы, теги и их цвета.');
 const upload=input('','file');upload.hidden=true;upload.accept='.json,application/json';upload.setAttribute('data-library-import','');footerLeft.appendChild(upload);
 const recoveryButton=button('◷',footerLeft,undefined,'icon quiet');recoveryButton.setAttribute('aria-label','Резервные копии библиотеки');ui.tip(recoveryButton,'История сохранений на сервере. Восстановление через черновик.');
 const message=el('p','',actions,'ness-status');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const close=button(getExtension?.()?.hubChildOpen?'← Назад':'Закрыть',actions),save=button('✓ Сохранить',actions,undefined,'primary');save.setAttribute('data-library-save','');
 function saveState(state){if(save.dataset.saveState!==state){save.dataset.saveState=state;libraryIcon(save,state==='busy'?'loading':state==='saved'?'saved':'save',state==='busy'?'Сохранение…':state==='saved'?'Все изменения сохранены':'Сохранить',true);}save.disabled=state==='busy';}
 saveState('saved');
 let editorDrawers=null;
 function mountActions(){
  syncTransferScope();
  const target=mobile?.matches?(panel.getAttribute('data-view')==='list'?filters:editorDrawers?.tools||panel):panel;
  if(actions.parentNode!==target)target.appendChild(actions);
 }
 const onMobile=()=>{setSearchOpen(searchOpen,false);editorDrawers?.sync();mountActions();};
 mobile?.addEventListener?.('change',onMobile);
 let listScroll=0;
 function resetEditor(){editorDrawers?.dispose();editorDrawers=null;panel.setAttribute('data-view','list');mountActions();ui.clear(form);list.scrollTop=listScroll;}
 function showEditor(drawers){if(panel.getAttribute('data-view')!=='editor')listScroll=list.scrollTop;editorDrawers?.dispose();editorDrawers=drawers;setSearchOpen(false,false);panel.setAttribute('data-view','editor');editorDrawers?.sync();mountActions();form.scrollTop=0;}
 const revealGuide=event=>{const target=event.detail?.target;if(!target)return;if(searchField.contains(target))setSearchOpen(true,false);editorDrawers?.reveal(target);};
 panel.addEventListener('spi-guide-reveal',revealGuide);
 const closeDrawers=()=>{editorDrawers?.close();setSearchOpen(false,false);};panel.addEventListener('spi-guide-fold',closeDrawers);
  function selection(n){bulkExport.hidden=n!==1;bulk.hidden=n===0;tagTools.dataset.bulk=String(n>0);bulkDelete.title='Удалить выбранных: '+n;bulkDelete.setAttribute('aria-label',bulkDelete.title);}
 function counts(all,visible){total.textContent=String(all);resultCount.textContent=visible===all?'Персонажей: '+all:'Найдено: '+visible+' из '+all;}
 resetEditor();return {...ui,overlay,panel,search,tools,tagStrip,bulk,bulkActions,bulkDelete,bulkExport,entryImport,entryMove,list,form,message,add,save,close,resetEditor,showEditor,selection,counts,saveState,isMobile:()=>Boolean(mobile?.matches),searchIsOpen:()=>searchOpen,closeSearch:()=>setSearchOpen(false,false),revealActions:()=>setTimeout(()=>editorDrawers?.reveal(actions)),disposeView:()=>{editorDrawers?.dispose();mobile?.removeEventListener?.('change',onMobile);panel.removeEventListener('spi-guide-reveal',revealGuide);panel.removeEventListener('spi-guide-fold',closeDrawers);},addTag,editTag,tagEditor,tagName,tagColor,applyTag,deleteTag,cancelTag,upload,importButton,exportButton,layoutList,layoutGrid,recoveryButton};
}

// Module: library_store





function libraryEntries(data){
 return [...Object.entries(data.personas).map(([id,entry])=>({id,group:'personas',entry})),...Object.entries(data.characters).map(([id,entry])=>({id,group:'characters',entry}))];
}
function validateMasterLibrary(input,{copy=true,preserveCurrent=false}={}){
 if(!input||input.version!==1||!input.personas||!input.characters||Array.isArray(input.personas)||Array.isArray(input.characters)||typeof input.personas!=='object'||typeof input.characters!=='object')throw Error('Неверный формат библиотеки: нужны version: 1, personas и characters.');
 const data=copy?cloneLibrary(input):input,ids=new Set();
 if(!preserveCurrent&&Object.hasOwn(data,'appearanceRules')){
  const rules=normalizeAppearanceRules(data.appearanceRules);
  if(Object.keys(rules).length)data.appearanceRules=rules;else delete data.appearanceRules;
 }
 for(const {id,entry} of libraryEntries(data)){
  if(!safeLibraryId(id)||ids.has(id))throw Error('Некорректный или повторяющийся ключ персонажа: '+id);
  ids.add(id);
  if(entry&&typeof entry==='object')validateLibraryVersions(entry,validateEntryData);
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||typeof entry.name!=='string'||!entry.name.trim()||typeof entry.base!=='string'||!entry.base.trim())throw Error('Заполни имя и постоянную внешность: '+id);
  if(entry.aliases!==undefined&&(!Array.isArray(entry.aliases)||entry.aliases.some(a=>typeof a!=='string')))throw Error('Неверный список имён персонажа: '+id);
  if(entry.libraryIconData!==undefined&&(typeof entry.libraryIconData!=='string'||entry.libraryIconData.length>120000||!/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(entry.libraryIconData)))throw Error('Некорректная иконка персонажа: '+id);
  if(entry.appearanceFormat!==undefined&&!['tags','prose'].includes(entry.appearanceFormat))throw Error('Неверный формат внешности для '+id+': нужны tags или prose.');
  // Current records are already structured. Loading must not rewrite the
  // user's ordering, divider positions, selections or custom appearance tags.
  const oldBody=Object.keys(LEGACY_BODY_FIELDS).some(k=>Object.hasOwn(entry,k));
  // Explicit legacy import keeps the established migration. An already saved
  // user's library is read without silently changing old or modern fields.
  const modern=entry.appearanceCatalog?.modes&&typeof entry.appearanceCatalog.modes==='object'&&(preserveCurrent||!oldBody);
  const migrated=!preserveCurrent?prepareBodyAppearance(entry):entry;
  if(migrated!==entry){Object.assign(entry,migrated);for(const key of Object.keys(LEGACY_BODY_FIELDS))if(!Object.hasOwn(migrated,key))delete entry[key];}
  if(!modern&&!preserveCurrent){
  if(Object.hasOwn(entry,'appearanceRanges')){
   const ranges=normalizeAppearanceRanges(entry.base,entry.appearanceRanges);
   if(ranges.length)entry.appearanceRanges=ranges;else delete entry.appearanceRanges;
  }
  if(Object.hasOwn(entry,'appearanceSelections'))entry.appearanceSelections=normalizeAppearanceSelections(entry.base,entry.appearanceSelections);
  if(Object.hasOwn(entry,'appearanceSections'))entry.appearanceSections=normalizeAppearanceSections(entry.appearanceSections,entry.base);
  if(Object.hasOwn(entry,'appearanceSkin'))entry.appearanceSkin=normalizeSkinTags(entry.appearanceSkin);
   if(Object.hasOwn(entry,'appearanceCatalog'))entry.appearanceCatalog=normalizeAppearanceCatalog(entry.appearanceCatalog,entry.base,entry.appearanceSkin,{
    nudeUpper:entry.nudeUpper,nudeLower:entry.nudeLower,
    ...Object.fromEntries(Object.keys(NSFW_PRESETS).map(k=>[k,entry[k]]))
  },entry.appearanceSections);
  }
 }
 const source=data.organizer||{},tags=[],tagIds=new Set(),names=new Map(),remap=new Map();
 // In v3 the organizer is already the saved user catalogue. Do not collapse
 // duplicate labels or regenerate tag IDs when merely loading a library.
 if(source.version===3&&Array.isArray(source.tags)&&source.characters&&typeof source.characters==='object'&&!Array.isArray(source.characters)){
  for(const tag of source.tags)if(!tag||!safeLibraryId(tag.id)||typeof tag.name!=='string'||!tag.name.trim())throw Error('Некорректный тег библиотеки.');
  // A file written by hand or by another version: without a known filter the list would stay empty, a string of tags would match by parts.
  const known=new Set(source.tags.map(tag=>tag.id));
  if(source.filterTagId!=='*'&&source.filterTagId!==''&&!known.has(source.filterTagId))source.filterTagId='*';
  for(const row of Object.values(source.characters))if(row&&typeof row==='object'&&row.tagIds!==undefined&&!Array.isArray(row.tagIds))row.tagIds=[];
  return data;
 }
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
function loadMasterLibrary(){
 const raw=masterLibraryRaw();
 if(!raw)return validateMasterLibrary({version:1,personas:{},characters:{}});
 try{return typeof raw==='string'?validateMasterLibrary(JSON.parse(raw),{copy:false,preserveCurrent:true}):validateMasterLibrary(raw,{preserveCurrent:true});}catch(e){throw Error('Не удалось прочитать библиотеку: '+String(e?.message||e));}
}

// Module: library_publish
function librarySnapshot(data){
 return 'PERSONAL CHARACTER IDENTITY LIBRARY — fixed appearance data; use only people visible in the scene. Copy retained descriptions verbatim. Optional marks and anatomy apply only when uncovered and visible.\n'+JSON.stringify(libraryEntries(data).map(({id,group,entry:{appearanceRanges,appearanceSelections,appearanceCatalog,libraryIconData,libraryPhoto,libraryPhotoShown,legacyBodyArchive,versions,...entry}})=>({id,type:group==='personas'?'persona':'character',...entry})),null,1);
}
async function saveMasterLibrary(input,expectedRaw,{preserveUserFields=false,openDraft='',amend=false}={}){
 const st=SillyTavern.getContext();
 if(!st?.extensionSettings||typeof st.saveSettingsDebounced!=='function')throw Error('Недоступно сохранение общих настроек SillyTavern.');
 if(masterLibraryRaw()!==expectedRaw)throw Error('Библиотека уже изменилась в другом окне. Закрой редактор и открой заново, чтобы не затереть изменения.');
 // For a surgical icon save, validate a clone but write back the exact
 // original user-defined catalogue and sections, byte for byte.
 const data=preserveUserFields?cloneLibrary(input):validateMasterLibrary(input,{preserveCurrent:true});
 if(!preserveUserFields)for(const {id,group,entry} of libraryEntries(data))data[group][id]=prepareBodyAppearance(entry);
 if(preserveUserFields)validateMasterLibrary(data,{preserveCurrent:true});
 // A no-op Save must not rewrite metadata or generate a new backup.
 if(typeof expectedRaw==='string'&&expectedRaw===JSON.stringify(data)){if(libraryStore)await libraryStore.commit(expectedRaw,expectedRaw);return {data,raw:expectedRaw};}
 const old=expectedRaw?(typeof expectedRaw==='string'?JSON.parse(expectedRaw):expectedRaw):null;
 data.savedAt=new Date().toISOString();data.catalogRevision=Math.max(Number(data.catalogRevision)||0,Number(old?.catalogRevision)||0)+1;
 st.extensionSettings.variables||={};const global=st.extensionSettings.variables.global||={};
 const keys=[MASTER_LIBRARY_KEY,MASTER_SNAPSHOT_KEY,MASTER_BACKUP_KEY],previous=new Map(keys.map(k=>[k,global[k]]));
 const serialized=JSON.stringify(data);
 const saves=()=>[libraryStore?.raw,...(libraryStore?.history||[])],before=saves();
 if(libraryStore)await libraryStore.commit(serialized,expectedRaw,{amend});
 const lost=libraryStore?forgottenPhotos(before,[...saves(),openDraft]):[];
 if(lost.length)void getExtension?.()?.libraryPhotos?.drop(lost);
 if(expectedRaw&&!amend)global[MASTER_BACKUP_KEY]=typeof expectedRaw==='string'?expectedRaw:JSON.stringify(expectedRaw);
 global[MASTER_LIBRARY_KEY]=serialized;global[MASTER_SNAPSHOT_KEY]=librarySnapshot(data);
 try{await st.saveSettingsDebounced();}
 catch(e){if(libraryStore){console.warn('[SP Imagen] legacy settings mirror:',e);return {data,raw:serialized};}if(global[MASTER_LIBRARY_KEY]===serialized)for(const [k,v] of previous){if(v===undefined)delete global[k];else global[k]=v;}throw e;}
 return {data,raw:serialized};
}
function newLibraryId(prefix,existing){
 let id;do{id=prefix+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);}while(existing.has(id));return id;
}

// Module: library_recovery
function restoreLibraryBodyFields(input){
 const source=NESS_RECOVERED_BODY;
 if(!Object.keys(source.records).length)return {data:input,changed:false,count:0};
 if(Number(input.bodyRecoveryVersion)>=source.version)return {data:input,changed:false,count:0};
 const data=cloneLibrary(input);
 const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim();
 let count=0,matched=false;
 for(const {id,entry} of libraryEntries(data)){
  const saved=source.records[id];if(!saved)continue;
  const names=[saved.name,...saved.aliases].map(norm),current=[entry.name,...(entry.aliases||[])].map(norm);
  if(!current.some(n=>n&&names.includes(n)))continue;
  matched=true;
  const skin=normalizeSkinTags(entry.appearanceSkin);
  for(const key of ['nudeUpper','nudeLower']){
   const part=key==='nudeUpper'?'upper_front':'lower_front';
   // Never reintroduce old hardcoded recovery data after that area was migrated.
   if((skin.selections[part]||[]).length||(skin.selections.always||[]).length)continue;
   const value=saved.fields[key];
   if(typeof value==='string'&&value.trim()&&(entry[key]===undefined||typeof entry[key]==='string'&&!entry[key].trim())){entry[key]=value;count++;}
  }
 }
 if(matched)data.bodyRecoveryVersion=source.version;
 return {data,changed:matched,count};
}

// Module: library_editor
let guideOpenFirstRecord = () => false;
const NEW_CARD_NAME='Новый персонаж';
async function openLibraryEditor(){
 if(typeof document==='undefined')throw Error('Редактор доступен только внутри SillyTavern.');
 if(document.querySelector('#sp-imagen-review-overlay'))throw Error('Сначала закрой уже открытое окно.');
 await libraryStore?.refresh();
 let baseline=masterLibraryRaw(),draft=loadMasterLibrary(),dirty=false,busy=false,saving=false,saveFailed=false,done=false,editor=null,discardAsked=false,editingTag=null,tagDraft=null,closeTagPicker=()=>{};
 // Opening a library after an extension update must never write to storage.
 const origin=SillyTavern.getContext(),originChat=origin.chat,originId=origin.chatId,selected=new Set();
 let appearanceHintPinned=false;
 let openedDrawer=''; // the compass or the wrench stays unfolded until its own button is pressed, also when the card is drawn anew
 try{appearanceHintPinned=window.localStorage?.getItem('sp-imagen-figure-pinned')==='1';}catch{}
 const view=createLibraryView(document);
 const {overlay,panel,el,clear,input,area,field,button,choice,section,search,bulkActions,list,form,message,save,close}=view;
 view.tools.addEventListener('wheel',event=>{
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||Math.abs(event.deltaY)<=Math.abs(event.deltaX))return;
  let node=event.target;while(node&&view.tools.contains(node)){if(/^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight+1&&((event.deltaY>0&&node.scrollTop<node.scrollHeight-node.clientHeight-1)||(event.deltaY<0&&node.scrollTop>1)))return;if(node===view.tools)break;node=node.parentElement;}
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?list.clientHeight:1);
  const next=Math.max(0,Math.min(list.scrollHeight-list.clientHeight,list.scrollTop+delta));
  if(next!==list.scrollTop){list.scrollTop=next;event.preventDefault();}
 },{passive:false});
 const labels={name:'Имя',base:'Постоянная внешность',promptName:'Имя для промпта',subject:'Тип персонажа для промпта'};
 const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim();
 const status=text=>{if(message.textContent!==text)message.textContent=text;message.dataset.compact=String(['Все изменения сохранены','Не сохранено','Библиотека SP Imagen сохранена.','Разметка сохранена.'].includes(text));};
 let revision=0,indexedRevision=-1,searchIndex=[],currentVisibleRecords=[];
 // The library saves itself a moment after every change, see saveQuietly.
 // held: the whole library was replaced by a copy or by a file, and that is confirmed by hand.
 let edits=0,quiet=null,quietTimer=null,amend=false,held=false,copied=0,took=(baseline?.length||0)/4000;
 // Few copies are kept, so automatic saves of one sitting add one in ten minutes and not one each.
 const samePart=()=>amend&&Date.now()-copied<600000;
 const savedNow=(raw,joined)=>{baseline=raw;if(!joined)copied=Date.now();};
 const changed=(indexChanged=false)=>{if(indexChanged===true)revision++;edits++;saveSoon();dirty=true;saveFailed=false;discardAsked=false;if(!busy)view.saveState('dirty');status('Не сохранено');};
 const setBusy=value=>{busy=value;for(const tag of ['input','textarea','select','button'])for(const e of panel.querySelectorAll(tag))e.disabled=value;view.saveState(saving?'busy':dirty||saveFailed?'dirty':'saved');save.disabled=value;editor?.visibility?.syncHistory?.();if(!value&&!done)editor?.photoStrip?.render();};
 function flushEditor(unfinished=false){
  if(!editor)return;
  if(editor.visibility.flushPending?.()===false)throw Error('Исправь текст тегов перед сохранением.');
  const {id,group,versionId,fields,aliases,kind,tagIds,visibility,appearanceFormat}=editor,root=draft[group][id],entry=resolveLibraryEntry(root,versionId);
  if(appearanceFormat.value!==(entry.appearanceFormat||'tags'))entry.appearanceFormat=appearanceFormat.value;
  for(const [key,e] of Object.entries(fields)){const value=key==='base'?visibility.base:e.value;if(value!==''||Object.hasOwn(entry,key))entry[key]=value;}
  // Rendering the editor is read-only. Only explicit appearance changes may
  // rewrite the saved tag IDs, section order or per-camera selections.
  if(editor.appearanceEdited()){
   const migrated=editor.bodyMigration;
   if(migrated?.legacyBodyArchive)entry.legacyBodyArchive=migrated.legacyBodyArchive;
   if(migrated)for(const key of Object.keys(LEGACY_BODY_FIELDS))if(!Object.hasOwn(migrated,key))delete entry[key];
   const {ranges,selections,skin,sections,catalog,nsfw}=visibility.value;
   if(nsfw){
    writeStoredRegionAssignments(entry,nsfw);
    // A shown automatic zone becomes the user's own once appearance is saved,
    // including one they emptied: '' must not be re-guessed on the next open.
    for(const key of editor.autoNsfwZones||[])if(!Object.hasOwn(entry,key))entry[key]=String(nsfw[key]??'');
   }
   if(skin.tags.length||skin.sections.length||entry.appearanceSkin)entry.appearanceSkin=skin;
   if(sections.length||entry.appearanceSections)entry.appearanceSections=sections;
   entry.appearanceCatalog=catalog;
   if(ranges.length)entry.appearanceRanges=ranges;else delete entry.appearanceRanges;
   if(Object.keys(selections).length)entry.appearanceSelections=selections;else delete entry.appearanceSelections;
  }
  aliases.commit();const names=aliases.values;
  if(JSON.stringify(names)!==JSON.stringify(entry.aliases||[]))entry.aliases=[...new Set(names)];
  if(!unfinished&&(!entry.name.trim()||!entry.base.trim()))throw Error(entry.name.trim()?'Внешность пока пустая. Запиши её или удали карточку корзиной.':'Впиши имя персонажа или удали карточку корзиной.');
  const old=draft.organizer.characters[id],retained=[...tagIds].filter(t=>draft.organizer.tags.some(tag=>tag.id===t));
  let meta=old;
  if(JSON.stringify(old?.tagIds||[])!==JSON.stringify(retained)){
   meta={...old};if(retained.length)meta.tagIds=retained;else delete meta.tagIds;
   if(!Object.keys(meta).length)meta=undefined;
  }
  if(meta)draft.organizer.characters[id]=meta;else delete draft.organizer.characters[id];
  const updated=writeLibraryVersion(root,versionId,entry);
  if(kind.value!==group){delete draft[group][id];draft[kind.value][id]=updated;editor.group=kind.value;}else draft[group][id]=updated;
  if(JSON.stringify(entry)!==JSON.stringify(editor.original)||JSON.stringify(old)!==JSON.stringify(meta)||kind.value!==group)changed(entry.name!==editor.original.name||JSON.stringify(entry.aliases)!==JSON.stringify(editor.original.aliases)||kind.value!==group);
  editor.original=cloneLibrary(entry);editor.clearAppearanceEdited();
 }
 // On a phone the line with the reason is folded away: without unfolding it a button looks dead.
 function tryFlush(unfinished=false){try{flushEditor(unfinished);return true;}catch(e){status(e.message);view.revealActions();return false;}}
 // A question before leaving. The cross, Escape and a changed chat all mean «stay».
 let leaveDialog=null;
 function askLeave(title,lines,stay,leave){
  if(done||panel.querySelector('[data-ness-child-dialog]'))return Promise.resolve(false);
  closeTagPicker();closeNessTooltip();unfoldDialog(panel);
  return new Promise(resolve=>{
   let answer=false;
   const dialog=createNessChildDialog(document,panel,{title,marker:'data-leave-question',onClose:()=>{leaveDialog=null;resolve(answer&&!done);}});leaveDialog=dialog;
   for(const line of lines)el('p',line,dialog.body,'ness-note');
   button(leave,dialog.actions,()=>{answer=true;dialog.finish();},'danger');
   button(stay,dialog.actions,dialog.finish,'primary').focus();
  });
 }
 // The open card cannot be saved as it is, but it must not lock the window: an untouched one goes away by itself, about the rest the player decides.
 async function letCardGo(){
  if(quiet)await quiet;
  if(!editor||busy||done||document.querySelector('[data-spi-tour]'))return false;
  const id=editor.id,reason=message.textContent,saved=loadMasterLibrary(),isNew=!Object.hasOwn(saved.characters,id)&&!Object.hasOwn(saved.personas,id);
  let untouched=false;
  // A photo on its way or being described is work too.
  if(isNew&&![...photoJobs.keys()].some(key=>key.startsWith(id+':')))try{flushEditor(true);untouched=untouchedCard(findDraftRecord(id),draft.organizer.characters[id],NEW_CARD_NAME);}catch{}
  if(!untouched&&!(await askLeave('Карточка не дописана',isNew?[reason.replace(' или удали карточку корзиной',''),'Карточка ещё не сохранена: допиши её или выйди без неё.']:[reason,'Ещё можно вернуть карточку к последнему сохранению.'],isNew?'Дописать':'Поправить',isNew?'Не сохранять карточку':'Отменить правки'))){
   if(!done){status(reason);view.revealActions();}
   return false;
  }
  if(!editor||editor.id!==id)return false;
  editor.visibility?.closeBoard?.();editor=null;closeTagPicker();closeNessTooltip();
  if(!restoreLibraryRecord(draft,saved,id)){selected.delete(id);recordTagScroll.delete(id);dropPortraits(id);}
  dirty=JSON.stringify(draft)!==JSON.stringify(saved);saveFailed=false;discardAsked=false;revision++;
  if(!dirty)pendingEntryTransfer=recoveryPending=held=false;
  view.resetEditor();view.saveState(dirty?'dirty':'saved');status(dirty?'Не сохранено':'Все изменения сохранены');renderList();
  return true;
 }
 const askUnsaved=()=>askLeave('Не удалось сохранить',[message.textContent,'Если закрыть библиотеку сейчас, последние правки пропадут.'],'Вернуться','Закрыть без сохранения');
 const warningStorage=()=>{try{return window.localStorage;}catch{return undefined;}};
 let tagWarnings=duplicateWarningsEnabled(warningStorage());
 const setTagWarnings=value=>{tagWarnings=Boolean(value);setDuplicateWarnings(warningStorage(),tagWarnings);};
 const portraits=new Map(); // drawn avatars by card and version, kept while the library is open
 const dropPortraits=id=>{for(const [key,work] of portraits)if(key.startsWith(id+':')){portraits.delete(key);work.job?.controller.abort();}}; // the card is gone, nobody waits for its picture
 const photoJobs=new Map(),uploadedPhotos=new Set(),uploads=new Set(); // photos being looked at, files that no save mentions yet, files on their way
 // A photo that is still on its way belongs to the draft too: saving or closing waits for it.
 async function photosArrived(){
  if(busy||done)return false;
  let whole=true;setBusy(true);status('Дожидаюсь фото…');
  while(uploads.size)for(const ok of await Promise.all(uploads))whole&&=ok;
  if(done)return false;
  setBusy(false);
  if(!whole)status('Фото не загрузилось. Остальное на месте, нажми ещё раз.');
  return whole;
 }
 // An icon is saved past the draft. The photos of the draft must outlive that, and be looked through again at the end.
 function keepDraftPhotos(){const text=JSON.stringify(draft);for(const path of forgottenPhotos([text],[]))uploadedPhotos.add(path);return text;}
 function dropUnsavedPhotos(){
  const unsaved=forgottenPhotos([JSON.stringify([...uploadedPhotos])],[libraryStore?.raw,...(libraryStore?.history||[])]);
  if(unsaved.length)void getExtension?.()?.libraryPhotos?.drop(unsaved);
 }
 let rulesDialog=null,deleteDialog=null,recoveryDialog=null,entryTransferDialog=null,recoveryPending=false,pendingEntryTransfer=false;
 async function openTagRecovery(){
  if(busy||done||recoveryDialog||!tryFlush())return;
  closeTagPicker();setBusy(true);
  try{
   await libraryStore?.refresh();
   if(done)return;
   if(masterLibraryRaw()!==baseline)throw Error('Библиотека изменилась. Открой редактор заново.');
   const old=origin.extensionSettings?.variables?.global?.[MASTER_BACKUP_KEY];
   const available=await libraryStore?.recoveryHistory?.()||{history:libraryStore?.history||[],skipped:0};
   if(done)return;
   const report=auditLostTags(draft,[...available.history,...(old?[old]:[])]);
   report.skipped+=available.skipped;
   setBusy(false);
   const dialog=createNessChildDialog(document,panel,{title:'Проверка потерянных тегов',marker:'data-tag-recovery',onClose:()=>{recoveryDialog=null;}});
   recoveryDialog=dialog;
   const totalsLine=el('p','',dialog.body,'ness-note');
   const updateTotals=()=>{
    const totals=Object.fromEntries(['missing','elsewhere','unassigned','assigned'].map(k=>[k,report.rows.filter(x=>x.status===k).length]));
    totalsLine.textContent='Отсутствуют: '+totals.missing+' · В другом режиме: '+totals.elsewhere+' · Без назначения: '+totals.unassigned+' · Уже назначены: '+totals.assigned;
   };
   updateTotals();
   el('p','Проверено копий: '+report.backupCount+(report.skipped?' · Не прочитано: '+report.skipped:'')+'. Старые удалённые теги тоже могут попасть в список. Ничего не выбрано автоматически.',dialog.body,'ness-note');
   if(report.assignmentRepairs.length){
    el('p','В копиях найдены прежние назначения: '+report.assignmentRepairs.length+'. Будут восстановлены только отсутствующие поля с уже существующими тегами. Неясные и явно очищенные поля не изменятся.',dialog.body,'ness-note');
    const restore=button('Восстановить прежние назначения ('+report.assignmentRepairs.length+')',dialog.body,()=>{
     if(busy||done)return;
     try{
      if(masterLibraryRaw()!==baseline)throw Error('Библиотека изменилась. Открой редактор заново.');
      const result=restoreStoredAssignments(draft,report);
      if(!result.restored){status('Назначения уже восстановлены или изменились.');return;}
      editor?.visibility?.closeBoard?.();editor=null;draft=result.data;view.resetEditor();recoveryPending=true;
      changed(true);renderTags();renderList();dialog.finish();
      status('Восстановлено назначений: '+result.restored+'. Нажми «Сохранить».');
     }catch(e){status(e.message);}
    },'quiet');
    restore.title='Восстановить сохранённые в резервной копии назначения без изменения текста и порядка тегов';
   }
   const controls=el('div',undefined,dialog.body,'ness-recovery-controls');
   const query=input('');query.placeholder='Имя или тег';query.setAttribute('aria-label','Поиск потерянных тегов');controls.appendChild(query);
   const filter=choice([['missing','Отсутствующие'],['elsewhere','В другом режиме'],['unassigned','Без назначения'],['assigned','Уже назначенные'],['all','Все результаты']],'missing');filter.setAttribute('aria-label','Состояние тегов');controls.appendChild(filter);
   const list=el('div',undefined,dialog.body,'ness-recovery-list');
   const chosen=new Map(),modeByRow=new Map(),deleteChosen=new Map();let page=0;
   const rowKey=row=>JSON.stringify([row.id,row.identity]);
   const labels={missing:'Отсутствует',elsewhere:'В другом режиме',unassigned:'Без назначения',assigned:'Уже назначен'};
   const apply=button('Восстановить (0)',dialog.actions,()=>{
    if(!chosen.size||busy||done)return;
    try{
     if(masterLibraryRaw()!==baseline)throw Error('Библиотека изменилась. Открой редактор заново.');
     const result=recoverLostTags(draft,report,[...chosen.values()]);
     if(!result.added){dialog.finish();status('Новые теги не добавлены.');return;}
     editor?.visibility?.closeBoard?.();editor=null;draft=result.data;view.resetEditor();recoveryPending=true;
     changed(true);renderTags();renderList();dialog.finish();
     status('Восстановлено тегов: '+result.added+'. Нажми «Сохранить». Предыдущая сохранённая библиотека останется в резервной копии.');
    }catch(e){error.textContent=e.message;error.hidden=false;}
   },'primary');
   const error=el('p','',dialog.body,'ness-note');error.hidden=true;error.setAttribute('role','alert');
   const removeSelected=button('🗑 Удалить выбранные (0)',dialog.actions,async()=>{
    if(!deleteChosen.size||busy||done)return;
    const rows=[...deleteChosen.values()];
    const names=rows.length===1?'тег «'+rows[0].text+'» у «'+rows[0].name+'»':rows.length+' тегов';
    if(!window.confirm('Удалить '+names+'? Теги будут убраны из каталогов и назначений во всех версиях соответствующих карточек. На их месте останется пусто. Изменения вступят в силу после сохранения библиотеки.'))return;
    try{
     if(masterLibraryRaw()!==baseline)throw Error('Библиотека изменилась. Открой редактор заново.');
     let next=draft,removed=0;
     for(const row of rows){const result=deleteLostTag(next,row);if(result.removed){next=result.data;removed++;}}
     if(!removed){status('Выбранные теги уже не найдены.');return;}
     editor?.visibility?.closeBoard?.();editor=null;draft=next;view.resetEditor();recoveryPending=true;
     for(const row of rows){const k=rowKey(row);deleteChosen.delete(k);chosen.delete(k);modeByRow.delete(k);}
     const removedKeys=new Set(rows.map(rowKey));
     report.rows=report.rows.filter(row=>!removedKeys.has(rowKey(row)));
     changed(true);renderTags();renderList();updateTotals();draw();
     status('Сохраняю удаление тегов…');
     const saved=await publishDraft(true);
     if(saved)status('Удалено и сохранено тегов: '+removed+'.');
    }catch(e){error.textContent=e.message;error.hidden=false;}
   },'danger quiet');
   const updateDeleteButton=()=>{
    removeSelected.disabled=!deleteChosen.size;
    removeSelected.textContent='🗑 Удалить выбранные ('+deleteChosen.size+')';
   };
   const update=()=>{
    const selectedCount=chosen.size;
    const readyCount=[...chosen.values()].filter(choice=>RECOVERY_MODES[choice.mode]).length;
    apply.disabled=!selectedCount||readyCount!==selectedCount;
    apply.textContent=selectedCount&&readyCount!==selectedCount
     ?'Выберите режим ('+readyCount+'/'+selectedCount+')'
     :'Восстановить ('+readyCount+')';
   };
   function draw(){
    clear(list);const q=query.value.trim().toLowerCase(),rows=report.rows.filter(row=>(filter.value==='all'||row.status===filter.value)&&(!q||(row.name+' '+row.text).toLowerCase().includes(q)));
    const size=60,max=Math.max(0,Math.ceil(rows.length/size)-1);page=Math.max(0,Math.min(page,max));
    if(!rows.length)el('p','Ничего не найдено.',list,'ness-note');
    let previous='';
    for(const row of rows.slice(page*size,(page+1)*size)){
     if(previous!==row.id){el('strong',row.name,list,'ness-recovery-person');previous=row.id;}
     const item=el('div',undefined,list,'ness-recovery-item'),k=rowKey(row),selectable=['missing','elsewhere'].includes(row.status);
     const heading=el('div',undefined,item,'ness-recovery-item-head');
     const deleteLabel=el('label',undefined,heading,'ness-tag-warning-setting');
     const deleteCheck=el('input',undefined,deleteLabel);deleteCheck.type='checkbox';deleteCheck.checked=deleteChosen.has(k);
     deleteCheck.setAttribute('aria-label','Выбрать тег для удаления: '+row.text);
     el('span',row.text,deleteLabel);
     deleteCheck.onchange=()=>{if(deleteCheck.checked)deleteChosen.set(k,row);else deleteChosen.delete(k);updateDeleteButton();};
     let check=null,modeSelect=null;
     if(selectable){
      const restoreLabel=el('label',undefined,heading,'ness-tag-warning-setting');
      check=el('input',undefined,restoreLabel);check.type='checkbox';check.checked=chosen.has(k);
      el('span','Восстановить',restoreLabel);
     }
     el('small',labels[row.status],heading,'ness-note');
     if(selectable){
      const initial=modeByRow.has(k)?modeByRow.get(k):row.needsMode?'':row.mode;
      modeSelect=choice([['','Выбрать режим'],...Object.entries(RECOVERY_MODES).filter(([mode])=>!row.locations.some(l=>l.mode===mode))],initial);
      modeSelect.setAttribute('aria-label','Режим восстановления: '+row.text);item.appendChild(modeSelect);
      const sync=()=>{
       modeByRow.set(k,modeSelect.value);
       if(check.checked)chosen.set(k,{id:row.id,identity:row.identity,mode:modeSelect.value});else chosen.delete(k);
       update();
      };
      check.onchange=sync;modeSelect.onchange=sync;
     }
     if(row.locations.length)el('small','Сейчас: '+row.locations.map(l=>RECOVERY_MODES[l.mode]+(l.assigned?' · назначен':' · без назначения')).join('; '),item,'ness-note');
     const source=el('details',undefined,item);el('summary','Источники ('+row.sources.length+')',source);
     for(const text of row.sources)el('small',text,source,'ness-recovery-source');

    }
    if(max>0){
     const nav=el('div',undefined,list,'ness-row');
     const prev=button('‹',nav,()=>{page--;draw();},'quiet');prev.disabled=page===0;
     el('span',(page+1)+' / '+(max+1),nav,'ness-note');
     const next=button('›',nav,()=>{page++;draw();},'quiet');next.disabled=page===max;
    }
    update();updateDeleteButton();
   }
   query.oninput=()=>{page=0;draw();};filter.onchange=()=>{page=0;draw();};
   button('Снять выбор восстановления',dialog.actions,()=>{chosen.clear();draw();},'quiet');
   button('Снять выбор удаления',dialog.actions,()=>{deleteChosen.clear();draw();},'quiet');
   button('Закрыть',dialog.actions,dialog.finish,'quiet');
   draw();
  }catch(e){status('Проверка не выполнена: '+e.message);}
  finally{if(busy)setBusy(false);}
 }

 const rulesButton=button('◈',view.addTag.parentNode,()=>{
  if(busy||done||rulesDialog||!tryFlush())return;
  closeTagPicker();
  const dialog=createNessChildDialog(document,panel,{title:'Правила ракурсов',marker:'data-appearance-rules',onClose:()=>{rulesDialog=null;}});
  rulesDialog=dialog;
  el('p','Режиссёр выбирает один ракурс на персонажа. Опиши, когда выбирать каждый вариант. «Вставлять всегда» применяется отдельно. Стандартные правила режиссёр получает на английском, твои — слово в слово.',dialog.body,'ness-note');
  const warningLabel=el('label',undefined,dialog.body,'ness-tag-warning-setting');
  const warningCheck=el('input',undefined,warningLabel);warningCheck.type='checkbox';warningCheck.checked=tagWarnings;
  el('span','Предупреждать о возможных повторениях тегов',warningLabel);
  el('p','Проверяет совпадения в пересекающихся ракурсах всех трёх режимов.',dialog.body,'ness-note');
  const inputs={};
  for(const [id,[label,standard]] of Object.entries(NESS_APPEARANCE_RULES)){
   const row=el('div',undefined,dialog.body,'ness-appearance-rule');
   const control=field(row,label,area(draft.appearanceRules?.[id]||standard));
   control.setAttribute('data-appearance-rule',id);inputs[id]=control;
   button('Вернуть стандартное',row,()=>{control.value=standard;},'quiet');
  }
  const recoveryLink=button('Проверить потерянные теги',dialog.body,()=>{dialog.finish();void openTagRecovery();},'quiet ness-tag-recovery-link');
  recoveryLink.title='Проверить старые поля, архивы и резервные копии';
  button('Отмена',dialog.actions,dialog.finish);
  button('Применить',dialog.actions,()=>{
   setTagWarnings(warningCheck.checked);
   const rules=normalizeAppearanceRules(Object.fromEntries(Object.entries(inputs).map(([id,control])=>[id,control.value])));
   if(JSON.stringify(rules)!==JSON.stringify(draft.appearanceRules||{})){
    if(Object.keys(rules).length)draft.appearanceRules=rules;else delete draft.appearanceRules;
    changed();status('Правила изменены.');
   }
   dialog.finish();
  },'primary');
 },'icon quiet ness-appearance-rules-trigger');
 rulesButton.title='Правила ракурсов';rulesButton.setAttribute('aria-label','Правила ракурсов');
 let filterScroll=0;
 function renderTags(){
  if(!view.tagStrip.hidden&&view.tagStrip.clientHeight)filterScroll=view.tagStrip.scrollTop;
  const stripScroll=filterScroll,left=view.tagStrip.scrollLeft;
  const active=document.activeElement?.getAttribute?.('data-tag-filter');
  view.tagStrip.hidden=!view.tagEditor.hidden;
  const existing=new Map([...view.tagStrip.children].map(node=>[node.getAttribute('data-tag-filter'),node]));let position=0;
  const selectedTag=draft.organizer.filterTagId;
  const bulkMode=selected.size>0;
  const addFilter=(id,name,color)=>{
   const assignable=bulkMode&&id!=='*'&&id!=='';
   const assignment=assignable?bulkTagState(draft,selected,id):'none';
   const all=assignment==='all',partial=assignment==='partial';
   let chip=existing.get(id);if(!chip){chip=el('button',undefined,undefined,'ness-tag-filter');chip.type='button';chip.setAttribute('data-tag-filter',id);}
   existing.delete(id);if(view.tagStrip.children[position]!==chip)view.tagStrip.insertBefore(chip,view.tagStrip.children[position]||null);position++;
   const label=assignable?(all?'✓ ':partial?'− ':'+ ')+name:name;if(chip.textContent!==label)chip.textContent=label;
   chip.setAttribute('aria-pressed',String(assignable?all:selectedTag===id));
   if(assignable){chip.dataset.assignment=all?'all':partial?'partial':'none';chip.title=all?'Убрать у всех выбранных': 'Назначить всем выбранным';}
   if(!assignable){delete chip.dataset.assignment;chip.title='';}
   if(color){chip.setAttribute('data-colored','');chip.style.setProperty('--ness-tag-color',color);}else{chip.removeAttribute('data-colored');chip.style.removeProperty('--ness-tag-color');}
   chip.onclick=()=>{
    if(busy)return;
    if(assignable){assignSelectedTag(id,!all);return;}
    if(bulkMode||draft.organizer.filterTagId===id)return;
    draft.organizer.filterTagId=id;changed();searchNow();
   };
  };
  if(!bulkMode){addFilter('*','Все');addFilter('','Без тегов');}
  for(const tag of draft.organizer.tags)addFilter(tag.id,tag.name,tag.color);
  for(const chip of existing.values())chip.remove();
  view.editTag.hidden=bulkMode||!view.tagEditor.hidden||!draft.organizer.tags.some(t=>t.id===selectedTag);
  if(!view.tagStrip.hidden){view.tagStrip.scrollTop=stripScroll;view.tagStrip.scrollLeft=left;}
  if(active!==null&&active!==undefined&&document.activeElement?.getAttribute?.('data-tag-filter')!==active)[...view.tagStrip.querySelectorAll('[data-tag-filter]')].find(node=>node.getAttribute('data-tag-filter')===active)?.focus?.({preventScroll:true});
 }
 function renderList(reset=false){
  const q=norm(search.value);
  const selectedTag=draft.organizer.filterTagId;
  if(indexedRevision!==revision){searchIndex=libraryEntries(draft).map(record=>({...record,searchText:norm([record.id,record.entry.name,...(record.entry.aliases||[])].join('\n'))}));indexedRevision=revision;}
  const entries=searchIndex.filter(({id,searchText})=>{
   const tags=draft.organizer.characters[id]?.tagIds||[];
   return (selectedTag==='*'||(selectedTag===''?tags.length===0:tags.includes(selectedTag)))&&(!q||searchText.includes(q));
  }).map(record=>({...record,entry:draft[record.group][record.id]})).filter(record=>record.entry);
  const top=list.scrollTop;
  view.selection(selected.size);view.counts(searchIndex.length,entries.length);renderTags();
  if(!reset&&list.clientHeight)list.scrollTop=top;
  virtualList.setItems(entries,{reset});
  // The guide follows the first record in the CURRENT filtered list, not the full catalogue.
  currentVisibleRecords = entries;
 }
 function openRecordTags(id,anchor){
  // Tags of a record may be chosen before its appearance is written.
  if(busy||!tryFlush(true))return;closeTagPicker();closeNessTooltip();
  const box=el('div',undefined,panel,'ness-record-tag-popover');box.setAttribute('role','dialog');box.setAttribute('aria-label','Теги записи');applyNessTheme(box,loadNessTheme());
  const heading=el('div',undefined,box,'ness-row');el('strong','Теги записи',heading);const quit=button('×',heading,()=>closeTagPicker(),'icon quiet');quit.setAttribute('aria-label','Закрыть выбор тегов');
  const choices=el('div',undefined,box,'ness-tag-choices');
  function paint(){const scroll=choices.scrollTop;const ids=new Set(draft.organizer.characters[id]?.tagIds||[]);const existing=new Map([...choices.children].map(node=>[node.getAttribute('data-record-tag'),node]));let position=0;
   if(!draft.organizer.tags.length&&!existing.has(null))el('p','Сначала создай тег кнопкой «+ Тег» над списком.',choices,'ness-note');
   for(const tag of draft.organizer.tags){let chip=existing.get(tag.id);if(!chip){chip=el('button',undefined,undefined,'ness-tag-filter');chip.type='button';chip.setAttribute('data-record-tag',tag.id);}existing.delete(tag.id);if(choices.children[position]!==chip)choices.insertBefore(chip,choices.children[position]||null);position++;chip.textContent=(ids.has(tag.id)?'✓ ':'+ ')+tag.name;chip.setAttribute('aria-pressed',String(ids.has(tag.id)));chip.setAttribute('data-colored','');chip.style.setProperty('--ness-tag-color',tag.color);
    chip.onclick=()=>{if(busy)return;if(ids.has(tag.id))ids.delete(tag.id);else ids.add(tag.id);draft.organizer.characters[id]={...draft.organizer.characters[id],tagIds:[...ids]};if(editor?.id===id)editor.tagIds=new Set(ids);changed();renderList();editor?.refreshMetaTags?.();paint();};
   }
   for(const [key,chip] of existing)if(key!==null||draft.organizer.tags.length)chip.remove();
   choices.scrollTop=scroll;
  }
  function outside(e){if(!box.contains(e.target)&&!anchor.contains(e.target))closeTagPicker();}
  function scroll(e){if(box.contains(e.target))return;if(anchor.isConnected)positionNessPopover(box,anchor,true);else closeTagPicker();}
  closeTagPicker=()=>{box.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('scroll',scroll,true);closeTagPicker=()=>{};};
  paint();positionNessPopover(box,anchor,true);document.addEventListener('pointerdown',outside,true);document.addEventListener('scroll',scroll,true);
 }

 // Version menus live outside virtualized rows. Reuse tag popover positioning,
 // close-on-outside, Escape and chat-switch cleanup without changing row heights.
 let versionAnchor=null,versionDialog=null;
 const pinFor=id=>readLibraryPins(SillyTavern.getContext())[id];
 const activeVersion=(id,entry)=>chosenLibraryVersion(entry,pinFor(id));
 const photoFace=(id,entry)=>{const path=libraryPhoto(resolveLibraryEntry(entry,activeVersion(id,entry)));return path?'/'+path:'';};
 const activeIcon=(id,entry)=>{const v=activeVersion(id,entry);return v==='main'?entry.libraryIconData:entry.versions[v].appearance.libraryIconData;};
 const findDraftRecord=id=>draft.personas[id]||draft.characters[id];
 const findDraftGroup=id=>Object.hasOwn(draft.personas,id)?'personas':'characters';
 function versionText(id,entry){
  const selected=activeVersion(id,entry),requested=pinFor(id);
  const label=versionEntries(entry).find(v=>v.id===selected)?.label||'Основная';
  return requested&&selected!==requested?'⚠ Основная · версия недоступна':selected==='main'?'Основная': '📌 '+label;
 }
 async function pinVersion(id,version){
  if(busy||done||!tryFlush())return;
  if(dirty&&!held&&!pendingEntryTransfer&&!recoveryPending&&!document.querySelector('[data-spi-tour]')&&!(await publishDraft(true)))return;
  const live=SillyTavern.getContext();if(live.chat!==originChat||live.chatId!==originId){status('Чат изменился.');return;}
  setBusy(true);
  try{
   await libraryStore?.refresh();
   if(done||SillyTavern.getContext().chat!==originChat||SillyTavern.getContext().chatId!==originId)return;
   if(masterLibraryRaw()!==baseline)throw Error('Библиотека изменилась. Открой её заново.');
   const storedLibrary=loadMasterLibrary(),stored=storedLibrary.personas[id]||storedLibrary.characters[id];
   if(!stored||version!=='main'&&chosenLibraryVersion(stored,version)!==version)throw Error('Сначала сохрани новую версию в библиотеке.');
   await saveLibraryPin(SillyTavern.getContext(),()=>SillyTavern.getContext(),id,version,stored);status(version==='main'?'Основная версия используется в этом чате.':'Версия закреплена в этом чате.');editor?.refreshVersion?.();
  }catch(e){if(!done)status(e.message);}
  finally{if(!done){setBusy(false);renderList();}}
 }
 function createVersion(id){
  if(busy||done||!tryFlush())return;closeTagPicker();
  const root=findDraftRecord(id);if(!root)return;
  const dialog=createNessChildDialog(document,panel,{title:'Новая версия · '+root.name,onClose:()=>{versionDialog=null;}});versionDialog=dialog;
  const title=field(dialog.body,'Название версии',input(''));title.placeholder='Например, Детство';
  const base=field(dialog.body,'Начать с',choice([['','Чистая внешность'],...versionEntries(root).map(v=>[v.id,'Копия · '+v.label])],''));
  const info=el('p','Имя, псевдонимы и теги общие. Внешность, разметка и аватарка принадлежат только этой версии.',dialog.body,'ness-note');
  button('Отмена',dialog.actions,dialog.finish);
  button('Создать',dialog.actions,()=>{
   const label=title.value.trim();if(!label){title.focus();return;}
   if(versionEntries(root).some(v=>norm(v.label)===norm(label))){info.textContent='Версия с таким названием уже есть.';title.focus();return;}
   const vid=newLibraryId('version',new Set(Object.keys(root.versions||{})));
   const appearance=base.value?versionAppearance(resolveLibraryEntry(root,base.value)):{base:''};
   root.versions={...root.versions,[vid]:{label,appearance}};
   dialog.finish();changed(true);editCharacter(id,findDraftGroup(id),vid);
  },'primary');
 }
 function deleteVersion(id,version){
  if(version==='main'||busy||done||!tryFlush())return;closeTagPicker();
  const root=findDraftRecord(id);if(!root?.versions?.[version])return;
  if(!window.confirm('Удалить версию «'+root.versions[version].label+'»? В чатах, где она закреплена, будет использоваться основная внешность. Вернуть её можно будет из резервных копий, кнопка ◷.'))return;
  amend=false; // what was before this goes to the copies
  if(editor?.id===id){editor.visibility?.closeBoard?.();editor=null;view.resetEditor();}
  delete root.versions[version];if(!Object.keys(root.versions).length)delete root.versions;
  changed(true);renderList();status('Версия удалена.');
 }
 function renameVersion(id,version){
  if(version==='main'||!tryFlush())return;closeTagPicker();
  const record=findDraftRecord(id),v=record?.versions?.[version];if(!v)return;
  const label=window.prompt('Название версии',v.label)?.trim();
  if(!label||versionEntries(record).some(x=>x.id!==version&&norm(x.label)===norm(label)))return;
  v.label=label;changed(true);renderList();editor?.refreshVersion?.();
 }
 function openVersions(id,anchor){
  if(versionAnchor===anchor){closeTagPicker();return;}
  if(busy||!tryFlush())return;closeTagPicker();closeNessTooltip();
  const entry=findDraftRecord(id);if(!entry)return;
  const box=el('div',undefined,panel,'ness-record-tag-popover ness-version-popover');box.setAttribute('role','dialog');box.setAttribute('aria-label','Версии '+entry.name);applyNessTheme(box,loadNessTheme());
  versionAnchor=anchor;anchor.setAttribute('aria-expanded','true');
  const head=el('div',undefined,box,'ness-row');el('strong','Версии · '+entry.name,head);const add=button('+',head,()=>createVersion(id),'icon quiet');add.title='Добавить версию';add.setAttribute('aria-label',add.title);
  const choices=el('div',undefined,box,'ness-version-choices');
  for(const ver of versionEntries(entry)){
   const row=el('div',undefined,choices,'ness-version-row'),resolved=resolveLibraryEntry(entry,ver.id);
   row.dataset.active=String(activeVersion(id,entry)===ver.id);
   const portrait=el('span',undefined,row,'ness-version-avatar');
   if(resolved.libraryIconData){const img=el('img',undefined,portrait);img.src=resolved.libraryIconData;img.alt='';}else portrait.textContent='✦';
   const label=el('div',undefined,row,'ness-version-label');el('strong',ver.label,label);el('small',activeVersion(id,entry)===ver.id?(ver.id==='main'?'По умолчанию':'Закреплено в чате'):'Дополнительная версия',label);
   const edit=button('',row,()=>editCharacter(id,findDraftGroup(id),ver.id),'icon quiet');libraryIcon(edit,'pencil','Редактировать '+ver.label);
   const pin=button('',row,()=>{closeTagPicker();void pinVersion(id,pinFor(id)===ver.id?'main':ver.id);},'icon quiet');libraryIcon(pin,activeVersion(id,entry)===ver.id?'saved':'pin',pinFor(id)===ver.id?'Открепить версию':'Использовать в этом чате');
   if(ver.id!=='main'){const more=button('⋯',row,()=>{closeTagPicker();const dlg=createNessChildDialog(document,panel,{title:ver.label,onClose:()=>{versionDialog=null;}});versionDialog=dlg;button('Переименовать',dlg.body,()=>{dlg.finish();renameVersion(id,ver.id);});button('Удалить версию',dlg.body,()=>{dlg.finish();deleteVersion(id,ver.id);},'danger');button('Закрыть',dlg.actions,dlg.finish);},'icon quiet');more.title='Управление версией';more.setAttribute('aria-label',more.title);}
  }
  if(pinFor(id)&&activeVersion(id,entry)!==pinFor(id))el('p','Закреплённая версия недоступна. Используется основная.',box,'ness-note');
  function outside(e){if(!box.contains(e.target)&&!anchor.contains(e.target))closeTagPicker();}
  function scroll(e){if(box.contains(e.target))return;if(anchor.isConnected)positionNessPopover(box,anchor,true);else closeTagPicker();}
  closeTagPicker=()=>{box.remove();anchor.setAttribute('aria-expanded','false');versionAnchor=null;document.removeEventListener('pointerdown',outside,true);document.removeEventListener('scroll',scroll,true);closeTagPicker=()=>{};};
  positionNessPopover(box,anchor,true);document.addEventListener('pointerdown',outside,true);document.addEventListener('scroll',scroll,true);
 }
 const recordTagScroll=new Map();
 const rowUpdates=new WeakMap();
 function renderLibraryRow({id,group,entry}){
  const cell=el('div',undefined,undefined,'ness-library-cell');
  const row=el('div',undefined,cell,'ness-library-item');row.setAttribute('data-active',String(editor?.id===id));
  const cb=el('input',undefined,row);cb.type='checkbox';cb.checked=selected.has(id);cb.disabled=busy;cb.setAttribute('data-library-id',id);cb.setAttribute('aria-label','Выбрать '+entry.name+' для действий');cb.onclick=e=>e?.stopPropagation?.();
  cb.onchange=()=>{if(cb.checked)selected.add(id);else selected.delete(id);view.selection(selected.size);renderTags();};
  const portrait=el('span',undefined,row,'ness-library-row-icon');portrait.setAttribute('aria-hidden','true');
  // Own icon first, then the face of the Tavern card with this name, then the first letter.
  const faceOf=()=>activeIcon(id,entry)||getExtension?.()?.libraryFace?.(entry.name,group)||photoFace(id,entry);
  const showFace=src=>{const letter=()=>{clear(portrait);portrait.textContent=[...String(entry.name||'').trim()][0]?.toUpperCase()||'✦';};if(!src)return letter();clear(portrait);const img=el('img',undefined,portrait);img.alt='';img.loading='lazy';img.decoding='async';img.onerror=letter;img.src=src;};
  const initialIcon=faceOf();showFace(initialIcon);
  const content=el('div',undefined,row,'ness-record-content'),open=el('button',undefined,content,'ness-record-open');open.type='button';open.disabled=busy;open.title='Редактировать '+entry.name;open.setAttribute('aria-label','Открыть '+entry.name);open.setAttribute('data-open-record',id);open.onclick=e=>{e?.stopPropagation?.();editCharacter(id,group);};
  row.onclick=e=>{if(!busy&&e?.target!==cb)editCharacter(id,group);};
  const title=el('span',undefined,open,'ness-record-title');const recordName=el('span',entry.name,title,'ness-record-name'),recordType=el('span',group==='personas'?'Персона':'Персонаж',title,'ness-record-type');
  const controls=el('span',undefined,row,'ness-version-controls');
  const versions=button('',controls,e=>{e?.stopPropagation?.();openVersions(id,versions);},'quiet ness-version-count');libraryIcon(versions,'layers','Версии '+entry.name);const versionCount=el('span',String(versionEntries(entry).length),versions);versions.setAttribute('aria-expanded','false');
  const plus=button('+',controls,e=>{e?.stopPropagation?.();createVersion(id);},'quiet ness-version-plus');plus.title='Создать версию внешности';plus.setAttribute('aria-label',plus.title);
  const tags=el('div',undefined,content,'ness-record-tags');
  const versionLabel=el('span',versionText(id,entry),tags,'ness-version-active');versionLabel.hidden=versionEntries(entry).length===1&&!pinFor(id);
  view.wheelAlongX(tags);
  tags.addEventListener('scroll',()=>{if(tags.isConnected&&tags.clientWidth)recordTagScroll.set(id,tags.scrollLeft);},{passive:true});
  const add=el('button','+',tags,'ness-tag-add');add.type='button';add.disabled=busy;add.setAttribute('aria-label','Назначить теги: '+entry.name);add.setAttribute('data-row-tags',id);add.onclick=e=>{e?.stopPropagation?.();openRecordTags(id,add);};
  let icon=initialIcon||'';
  rowUpdates.set(cell,next=>{
   group=next.group;entry=next.entry;
   row.setAttribute('data-active',String(editor?.id===id));cb.checked=selected.has(id);cb.disabled=busy;open.disabled=busy;add.disabled=busy;
   cb.setAttribute('aria-label','Выбрать '+entry.name+' для действий');open.title='Редактировать '+entry.name;open.setAttribute('aria-label','Открыть '+entry.name);add.setAttribute('aria-label','Назначить теги: '+entry.name);
   if(recordName.textContent!==entry.name)recordName.textContent=entry.name;
   recordType.textContent=group==='personas'?'Персона':'Персонаж';
   const nextIcon=faceOf();
   versionCount.textContent=String(versionEntries(entry).length);versions.disabled=busy;versions.title='Версии внешности · '+versionText(id,entry);versions.setAttribute('aria-label','Версии '+entry.name);plus.disabled=busy;versionLabel.textContent=versionText(id,entry);versionLabel.hidden=versionEntries(entry).length===1&&!pinFor(id);
   const letterChanged=!nextIcon&&portrait.textContent!==[...String(entry.name||'').trim()][0]?.toUpperCase();
   if(icon!==nextIcon||letterChanged){icon=nextIcon;showFace(icon);}
   const existing=new Map([...tags.children].filter(node=>node.dataset.tagId).map(node=>[node.dataset.tagId,node]));
   const ids=draft.organizer.characters[id]?.tagIds||[];let position=2;
   for(const tag of draft.organizer.tags.filter(t=>ids.includes(t.id))){
    let chip=existing.get(tag.id);if(!chip){chip=el('button',tag.name,undefined,'ness-tag-badge');chip.type='button';chip.dataset.tagId=tag.id;chip.onclick=e=>{e?.stopPropagation?.();openRecordTags(id,chip);};}
    if(chip.textContent!==tag.name)chip.textContent=tag.name;chip.style.setProperty('--ness-tag-color',tag.color);chip.disabled=busy;
    if(tags.children[position]!==chip)tags.insertBefore(chip,tags.children[position]||null);position++;existing.delete(tag.id);
   }
   for(const chip of existing.values())chip.remove();
  });
  return cell;
 }
 let listLayout='grid';try{if(window.localStorage?.getItem('sp-imagen-library-layout')==='list')listLayout='list';}catch{}
 const updateListLayout=()=>{view.layoutList.setAttribute('aria-pressed',String(listLayout==='list'));view.layoutGrid.setAttribute('aria-pressed',String(listLayout==='grid'));};
 const virtualList=createVirtualList(document,list,renderLibraryRow,{rowHeight:()=>window.matchMedia?.('(max-width:767px), (pointer:coarse)')?.matches?80:84,emptyText:'Здесь никого нет. Добавь персонажа или сбрось поиск и тег.',columns:()=>!window.matchMedia?.('(max-width:767px), (pointer:coarse)')?.matches&&listLayout==='grid'?Math.max(1,Math.min(3,Math.floor(list.clientWidth/300))):1,updateRow:(row,record)=>rowUpdates.get(row)?.(record),mountRow:(row,{id})=>{const tags=row.querySelector('.ness-record-tags');if(tags)tags.scrollLeft=recordTagScroll.get(id)||0;}});
 const selectListLayout=next=>{if(listLayout===next)return;closeTagPicker();listLayout=next;updateListLayout();try{window.localStorage?.setItem('sp-imagen-library-layout',next);}catch{}virtualList.refresh();};
 view.layoutList.onclick=()=>selectListLayout('list');view.layoutGrid.onclick=()=>selectListLayout('grid');updateListLayout();
 let searchTimer=null;
 function searchNow(){closeTagPicker();if(searchTimer!==null)clearTimeout(searchTimer);searchTimer=null;if(!done)renderList(true);}

 function editCharacter(id,group,requestedVersion){
  if(!tryFlush())return;editor?.visibility?.closeBoard?.();closeTagPicker();clear(form);group=findDraftGroup(id);const root=findDraftRecord(id);if(!root)return;const versionId=chosenLibraryVersion(root,requestedVersion??pinFor(id));let entry=resolveLibraryEntry(root,versionId);const fields={};
  const heading=el('div',undefined,form,'ness-editor-heading');
  const back=button('←',heading,()=>void leaveEditor(),'quiet ness-editor-back');back.title='К списку персонажей';back.setAttribute('aria-label',back.title);
  const identityCard=el('div',undefined,heading,'ness-editor-identity');
  const openIcon=drawFirst=>openCharacterIconEditor(document,panel,{
   draw:portraitWork(),drawFirst,onClosed:()=>{if(!done)photoStrip?.render();},
   createDialog:createNessChildDialog,initial:entry.libraryIconData||'',
   restoreCandidate:(()=>{
    if(entry.libraryIconData)return '';
    if(versionId!=='main')return ''; // Do not recover another version's portrait.
    const backup=SillyTavern.getContext()?.extensionSettings?.variables?.global?.[MASTER_BACKUP_KEY];
    try{
     const previous=typeof backup==='string'?JSON.parse(backup):backup;
     const candidate=(libraryStore?.history||[]).map(raw=>{try{const x=JSON.parse(raw);return (x.personas?.[id]||x.characters?.[id])?.libraryIconData;}catch{return '';}}).find(Boolean)||previous?.[group]?.[id]?.libraryIconData||'';
     return typeof candidate==='string'&&/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(candidate)?candidate:'';
    }catch{return '';}
   })(),
   onSave:async data=>{
    if(quiet)await quiet;
    if(pendingEntryTransfer)throw Error('Сначала сохрани импортированную карточку в библиотеке.');
    if(held)throw Error('Сначала нажми «Сохранить»: открыта копия библиотеки.');
    if(versionId!=='main'){
     if(!tryFlush())throw Error('Сначала исправь описание внешности.');
     const current=findDraftRecord(id),stored=baseline?(typeof baseline==='string'?JSON.parse(baseline):cloneLibrary(baseline)):null,storedRecord=stored?.personas?.[id]||stored?.characters?.[id];
     if(storedRecord?.versions?.[versionId]){
      setLibraryVersionIcon(storedRecord,versionId,data);
      const result=await saveMasterLibrary(stored,baseline,{preserveUserFields:true,openDraft:keepDraftPhotos()});baseline=result.raw;
      setLibraryVersionIcon(current,versionId,data);draft.savedAt=result.data.savedAt;draft.catalogRevision=result.data.catalogRevision;
     }else{
      const previous=resolveLibraryEntry(current,versionId).libraryIconData;
      setLibraryVersionIcon(current,versionId,data);changed();
      if(!(await publishDraft(true))){setLibraryVersionIcon(findDraftRecord(id),versionId,previous);throw Error('Не удалось сохранить аватарку новой версии.');}
     }
     entry=resolveLibraryEntry(findDraftRecord(id),versionId);
     if(data)editor.original.libraryIconData=data;else delete editor.original.libraryIconData;
     drawEmblem();renderList();status(dirty?'Аватарка версии сохранена. Остальные изменения пока не сохранены.':'Аватарка версии сохранена.');return;
    }
    const savedRaw=baseline;
    const original=entry.libraryIconData;
    const stored=savedRaw?(typeof savedRaw==='string'?JSON.parse(savedRaw):cloneLibrary(savedRaw)):null;
    const home=['personas','characters'].find(name=>stored?.[name]&&Object.hasOwn(stored[name],id));
    if(home){
     // Commit only this icon to the exact stored JSON. No pending tag/text edits
     // are silently saved and no other character's catalogue is normalized.
     setLibraryVersionIcon(stored[home][id],'main',data);
     const result=await saveMasterLibrary(stored,savedRaw,{preserveUserFields:true,openDraft:keepDraftPhotos()});
     baseline=result.raw;
     applyCommittedIcon(draft,id,data,result.data);
     if(data)entry.libraryIconData=data;
     else delete entry.libraryIconData;
     if(editor?.id===id){
      if(data)editor.original.libraryIconData=data;
      else delete editor.original.libraryIconData;
     }
    }else{
     // A brand-new unsaved record has no stable storage ID yet; persist it
     // through the existing Save pathway rather than dropping its icon.
     if(data)entry.libraryIconData=data;
     else delete entry.libraryIconData;
     // The draft may already hold another object than the one this editor was opened with.
     setLibraryVersionIcon(findDraftRecord(id),'main',data);changed();
     const saved=await publishDraft(true);
     if(!saved){
      setLibraryVersionIcon(findDraftRecord(id),'main',original);
      if(original!==undefined)entry.libraryIconData=original;
      else delete entry.libraryIconData;
      throw Error('Не удалось сохранить иконку нового персонажа. Проверь состояние библиотеки.');
     }
     entry=resolveLibraryEntry(draft[editor.group][id],versionId);
    }
    drawEmblem();
    status(dirty?'Иконка сохранена. Остальные изменения пока не сохранены.':'Иконка сохранена в библиотеке.');
   }
  });
  const emblem=button('✦',identityCard,()=>openIcon(false),'ness-editor-emblem');
  emblem.title='Иконка персонажа: нарисовать, выбрать или обрезать';
  emblem.setAttribute('aria-label','Изменить иконку персонажа');
  function drawEmblem(){
   clear(emblem);
   if(entry.libraryIconData){const img=el('img',undefined,emblem,'ness-editor-portrait');img.src=entry.libraryIconData;img.alt='';}
   else{
    const letter=()=>{clear(emblem);emblem.textContent=[...String(entry.name||'').trim()][0]?.toUpperCase()||'✦';},face=getExtension?.()?.libraryFace?.(entry.name,editor?.group)||(libraryPhoto(entry)?'/'+libraryPhoto(entry):'');
    if(face){const img=el('img',undefined,emblem,'ness-editor-portrait');img.alt='';img.onerror=letter;img.src=face;}else letter();
   }
  }
  drawEmblem();
  // The avatar is drawn by the artist of the chat. The work belongs to the card and its version, not to the small window.
  function portraitWork(){
   const artist=getExtension?.()?.libraryPortrait,key=id+':'+versionId;
   if(!artist)return null;
   if(!portraits.has(key))portraits.set(key,{list:[],job:null,error:'',angle:'face',wish:'',fresh:false,tell:null});
   const work=portraits.get(key),look=()=>resolveLibraryEntry(findDraftRecord(id),versionId),said=()=>String((editor?.photoKey===key?editor.visibility?.base:null)??look().base??'').trim(),bare='Сначала добавь внешность в карточку: художник рисует по ней.';
   return {
    state:()=>work,watch:tell=>{work.tell=tell;},about:artist.about,save:artist.save,
    open:(node,src)=>artist.open(node,work.list.map(item=>({src:item,label:'Портрет: '+look().name})),src),ready:()=>Boolean(said()),stop:()=>work.job?.controller.abort(),
    hasPhoto:()=>Boolean(libraryPhoto(look())),
    keepPhoto:photos?src=>void fetch(src).then(answer=>answer.blob()).then(blob=>putPhoto(new File([blob],'portrait.jpg',{type:blob.type}))).catch(e=>status('Большой портрет не сохранился: '+String(e?.message||e))):null,
    start:()=>{
     if(work.job||busy||done)return;
     if(!said())throw Error(bare); // a new version starts empty
     if(!tryFlush())throw Error('Карточка не сохраняется: '+message.textContent);
     const entry=cloneLibrary(look());
     if(!String(entry.base||'').trim())throw Error(bare);
     const controller=new AbortController(),job=work.job={controller,since:Date.now(),text:'Готовлю промпт'};work.error='';work.tell?.();
     const told=text=>{if(done||portraits.get(key)!==work)return;status(text);if(editor?.photoKey===key)editor.photoStrip?.render();}; // on a phone the line of the library is folded away, the strip is in sight
     const stopped=new Promise((_,fail)=>controller.signal.addEventListener('abort',()=>fail(Error('stop')),{once:true}));
     const words={words:'Перевожу пожелание',draw:'Рисую портрет',process:'Обрабатываю',save:'Готовлю картинку'};
     const drawing=artist.draw({entry,angle:work.angle,wish:work.wish,signal:controller.signal,onStep:step=>{if(work.job===job&&words[step]){job.text=words[step];work.tell?.();}}});
     void Promise.race([drawing,stopped]).then(src=>{
      work.job=null;work.list.push(src);work.fresh=true;
      if(work.tell)work.tell(src);else told('Портрет готов: '+entry.name+'.');
     },e=>{
      work.job=null;work.error=controller.signal.aborted?'':String(e?.message||e);
      if(work.tell)work.tell();else told(work.error?'Портрет не нарисован: '+work.error:'Рисование остановлено.');
     });
    },
   };
  }
  view.help(identityCard,'Иконка персонажа',emblem);
  const identity=el('div',undefined,identityCard,'ness-editor-identity-fields');
  const nameRow=el('div',undefined,identity,'ness-editor-name-row');
  fields.name=input(entry.name);fields.name.className+=' ness-editor-name-input';fields.name.setAttribute('aria-label','Имя персонажа');fields.name.placeholder='Имя персонажа';nameRow.appendChild(fields.name);
  const pencil=el('span','✎',nameRow,'ness-editor-name-pencil');pencil.setAttribute('aria-hidden','true');
  const kind=choice([['personas','Персона'],['characters','Персонаж']],group);kind.className+=' ness-editor-type-select';kind.setAttribute('aria-label','Тип записи');kind.onchange=()=>changed(true);identity.appendChild(kind);
  const recordTagHost=el('div',undefined,identityCard,'ness-editor-meta-tags');
  function renderHeaderTags(){
    const scroll=recordTagHost.scrollLeft;
    const existing=new Map([...recordTagHost.children].filter(node=>node.dataset.tagId).map(node=>[node.dataset.tagId,node]));
    const ids=draft.organizer.characters[id]?.tagIds||[];let position=0;
    for(const tag of draft.organizer.tags.filter(t=>ids.includes(t.id))){
      let chip=existing.get(tag.id);
      if(!chip){chip=button(tag.name,undefined,undefined,'quiet ness-editor-meta-tag');chip.dataset.tagId=tag.id;chip.title='Изменить теги записи';chip.onclick=()=>openRecordTags(id,chip);}
      if(chip.textContent!==tag.name)chip.textContent=tag.name;chip.style.setProperty('--ness-tag-color',tag.color);
      if(recordTagHost.children[position]!==chip)recordTagHost.insertBefore(chip,recordTagHost.children[position]||null);position++;existing.delete(tag.id);
    }
    for(const chip of existing.values())chip.remove();
    if(!recordTagHost.querySelector('.ness-editor-meta-add')){const plus=button('+',recordTagHost,undefined,'quiet ness-editor-meta-add');plus.title='Добавить тег записи';plus.setAttribute('aria-label','Добавить тег записи');plus.onclick=()=>openRecordTags(id,plus);}
    recordTagHost.scrollLeft=scroll;
  }
  renderHeaderTags();
  const toolbar=el('div',undefined,heading,'ness-editor-toolbar');
  const expand=button('',heading,undefined,'icon quiet ness-editor-expand');libraryIcon(expand,'expand','Данные персонажа');expand.setAttribute('aria-expanded','false');expand.onclick=()=>{const open=heading.dataset.expanded!=='true';heading.dataset.expanded=String(open);expand.setAttribute('aria-expanded',String(open));};
  const remove=button('',heading,()=>confirmDeleteRecords([id]),'icon quiet ness-editor-delete');libraryIcon(remove,'trash','Удалить персонажа');
  let runUndo=()=>{},runRedo=()=>{};
  const historyUndo=button('↶',toolbar,()=>runUndo(),'quiet ness-editor-history-button');
  historyUndo.title='Отменить изменение тегов';historyUndo.setAttribute('aria-label','Отменить изменение тегов');historyUndo.disabled=true;
  const historyRedo=button('↷',toolbar,()=>runRedo(),'quiet ness-editor-history-button');
  historyRedo.title='Повторить изменение тегов';historyRedo.setAttribute('aria-label','Повторить изменение тегов');historyRedo.disabled=true;

  const pages=el('div',undefined,form,'ness-editor-pages'); // the version, the photo and the tags: one scroll on a small screen
  const versionBar=el('div',undefined,pages,'ness-version-editor-bar');
  el('span','Версия внешности',versionBar,'ness-label');
  const versionSelect=choice(versionEntries(root).map(v=>[v.id,v.label]),versionId);versionSelect.setAttribute('aria-label','Редактируемая версия');versionBar.append(versionSelect);
  versionSelect.onchange=()=>{const next=versionSelect.value;if(!tryFlush()){versionSelect.value=versionId;return;}editCharacter(id,editor.group,next);};
  const addVersion=button('+',versionBar,()=>createVersion(id),'icon quiet');addVersion.title='Создать версию';addVersion.setAttribute('aria-label',addVersion.title);
  const pinned=button('',versionBar,()=>void pinVersion(id,pinFor(id)===versionId?'main':versionId),'quiet');
  const refreshVersion=()=>{const rec=findDraftRecord(id);if(!rec)return;pinned.textContent=pinFor(id)===versionId?'📌 Открепить':activeVersion(id,rec)===versionId?'✓ В этом чате':'📌 Закрепить';pinned.title='Выбор версии только для этого чата';for(const opt of versionSelect.options){const ver=versionEntries(rec).find(v=>v.id===opt.value);if(ver)opt.textContent=ver.label;}};
  refreshVersion();
  const manage=button('⋯',versionBar,()=>openVersions(id,manage),'icon quiet');manage.title='Управление версиями';manage.setAttribute('aria-label',manage.title);
  const photoKey=id+':'+versionId,photos=getExtension?.()?.libraryPhotos;
  const photoState=()=>photoJobs.get(photoKey)||null;
  // Written to the draft at once: a card without a text yet cannot be saved, but nothing is lost while it is open.
  const writePhoto=(path,shown)=>{
   setLibraryPhoto(findDraftRecord(id),versionId,path,shown);
   for(const target of [entry,editor?.original])if(target)setLibraryPhoto(target,'main',path,shown);
   changed();drawEmblem();
  };
  async function putPhoto(file){
    if(busy||done||photoState()?.stage==='saving')return;
    photoState()?.controller?.abort();photoJobs.set(photoKey,{stage:'saving'});photoStrip.render();
    let arrived,whole=true;const upload=new Promise(resolve=>{arrived=resolve;});uploads.add(upload);
    try{
     const path=await photos.store(await photos.prepare(file));uploadedPhotos.add(path);
     photoJobs.delete(photoKey);
     if(done||!findDraftRecord(id)){if(done)void photos.drop([path]);return;}
     // The window may show another card by now, or this one opened anew: the photo still belongs to this version.
     const shown=resolveLibraryEntry(findDraftRecord(id),versionId).libraryPhotoShown===true;
     if(editor?.photoKey===photoKey)editor.writePhoto(path,shown);
     else{setLibraryPhoto(findDraftRecord(id),versionId,path,shown);changed();}
     status('Фото добавлено. Теперь его можно описать.');renderList();
    }catch(e){whole=false;photoJobs.set(photoKey,{stage:'failed',error:String(e?.message||e)});}
    finally{uploads.delete(upload);arrived(whole);}
    if(!done)(editor?.photoKey===photoKey?editor.photoStrip:null)?.render();
  }
  const photoStrip=!photos?null:createPhotoStrip({ui:{el,button,clear},parent:pages,state:()=>({entry,job:photoState(),saving:photoState()?.stage==='saving'}),act:{
   artist:photos.artist,portraits:photos.portraits,
   avatar:()=>{
    if(!getExtension?.()?.libraryPortrait)return null;
    const work=portraits.get(id+':'+versionId),label=work?.job?'Рисую портрет…':work?.error?'Портрет не вышел. Почему?':work?.fresh?'Портрет готов. Посмотреть':entry.libraryIconData?'':'Нарисовать аватарку';
    return label?{label,news:Boolean(work?.job||work?.error||work?.fresh),open:()=>openIcon(true)}:null;
   },
   choose:async file=>{
    if(busy||done||photoState()?.stage==='saving')return;
    if(photos.crop){const cut=await photos.crop([file]);if(!cut?.length||busy||done||photoState()?.stage==='saving')return;file=cut[0];}
    await putPhoto(file);
   },
   remove:()=>{if(busy||photoState()?.stage==='saving')return;photoState()?.controller?.abort();photoJobs.delete(photoKey);writePhoto('',false);photoStrip.render();renderList();status('Фото убрано. Описание осталось.');},
   show:on=>{if(!busy)writePhoto(libraryPhoto(entry),on);},
   describe:()=>void describePhoto(''),
   stop:()=>{photoState()?.controller?.abort();},
   open:()=>openSeen(),
   zoom:()=>{const api=getExtension?.(),src='/'+libraryPhoto(entry),label='Фото: '+entry.name;if(api?.libraryPortrait)api.libraryPortrait.open(document.activeElement,[{src,label}],src);else api?.viewImage?.(document.activeElement,src,label);}
  }});
  async function describePhoto(hint){
   const path=libraryPhoto(findDraftRecord(id)&&resolveLibraryEntry(findDraftRecord(id),versionId));
   if(busy||done||!path||photoState()?.stage==='looking')return;
   const controller=new AbortController(),job={stage:'looking',controller,since:Date.now()};photoJobs.set(photoKey,job);
   const repaint=()=>{if(!done&&editor?.photoKey===photoKey)editor.photoStrip?.render();};
   repaint();
   try{
    const seen=await photos.describe(path,{hint,signal:controller.signal});
    if(photoJobs.get(photoKey)!==job)return;
    if(controller.signal.aborted)throw Error('stop');
    photoJobs.set(photoKey,{stage:'ready',seen});
   }catch(e){
    if(photoJobs.get(photoKey)!==job)return;
    if(controller.signal.aborted)photoJobs.delete(photoKey);else photoJobs.set(photoKey,{stage:'failed',error:String(e?.message||e)});
   }
   repaint();
   if(!done&&!busy&&photoState()?.seen&&editor?.photoKey===photoKey&&!panel.querySelector('[data-ness-child-dialog]')&&!overlay.inert)editor.openSeen();
  }
  function openSeen(){
   const seen=photoState()?.seen;
   if(!seen||busy||done||panel.querySelector('[data-ness-child-dialog]'))return;
   try{flushEditor(true);}catch(e){status(e.message);return;}
   const record=findDraftRecord(id),current=resolveLibraryEntry(record,versionId),name=String(current.name||'').trim()||'персонаж';
   const take=(version,make)=>{
    if(busy||done||!findDraftRecord(id))return;
    try{
     const before=cloneLibrary(findDraftRecord(id)),after=make(findDraftRecord(id)),holder=findDraftGroup(id);
     draft[holder][id]=after;photoJobs.delete(photoKey);
     // The form still shows the old text: it must not be written back over the new one.
     editor?.visibility?.closeBoard?.();editor=null;changed(true);editCharacter(id,holder,version);renderList();
     status('Внешность добавлена. ');saveSoon(300);
     const undo=button('Отменить',undefined,()=>{
      if(busy||done||!draft[holder]?.[id])return;
      editor?.visibility?.closeBoard?.();editor=null;draft[holder][id]=before;photoJobs.set(photoKey,{stage:'ready',seen});changed(true);editCharacter(id,holder,versionId);renderList();status('Вернула как было.');
     },'quiet ness-photo-undo');message.append(undo);
    }catch(e){status(e.message);}
   };
   const withSubject=(value,subject)=>subject?{...value,subject}:value;
   openAppearanceChoice({
    dialog:createNessChildDialog(document,panel,{title:'Что видно на фото · '+name}),seen,entry:current,
    format:String(current.base||'').trim()?current.appearanceFormat||'tags':photos.format(),labels:versionEntries(record).map(v=>v.label),again:hint=>void describePhoto(hint),
    add:(items,format,subject)=>take(versionId,root=>writeLibraryVersion(root,versionId,withSubject(addAppearance(prepareBodyAppearance(resolveLibraryEntry(root,versionId)),items,{format}),subject))),
    version:(items,format,subject,label)=>{
     const vid=newLibraryId('version',new Set(Object.keys(findDraftRecord(id).versions||{})));
     take(vid,root=>{
      const {libraryPhoto:path,libraryPhotoShown:shown,libraryIconData:icon}=resolveLibraryEntry(root,versionId);
      const fresh=addAppearance({base:'',...(path?{libraryPhoto:path}:{}),...(shown?{libraryPhotoShown:true}:{}),...(icon?{libraryIconData:icon}:{})},items,{format});
      const next={...root,versions:{...root.versions,[vid]:{label:freeLabel(versionEntries(root).map(v=>v.label),label),appearance:fresh}}};
      return subject?{...next,subject}:next;
     });
    }
   });
  }
  let syncDrawerTab=()=>{};
  const tabs=createNessTabs({el,button},pages,'Карточка персонажа',index=>syncDrawerTab(index));
  const appearance=tabs.add('Внешность');
  const formatStrip=el('div',undefined,appearance,'ness-format-strip');
  el('span','Формат',formatStrip,'ness-label');
  const formatSwitcher=el('div',undefined,formatStrip,'ness-format-switch');
  const appearanceFormat=choice([['tags','Теги'],['prose','Текст']],entry.appearanceFormat||'tags');
  appearanceFormat.className+=' ness-format-native';
  appearanceFormat.tabIndex=-1;appearanceFormat.setAttribute('aria-hidden','true');
  formatStrip.appendChild(appearanceFormat);
  const formatTags=button('Теги',formatSwitcher,undefined,'quiet');
  const formatText=button('Текст',formatSwitcher,undefined,'quiet');
  formatSwitcher.setAttribute('role','group');
  formatSwitcher.setAttribute('aria-label','Формат описания');
  const formatHelp=button('?',formatStrip,undefined,'icon quiet ness-mini-help');
  formatHelp.setAttribute('aria-label','Как работает формат описания');
  const formatTip=view.tip(formatHelp,'Теги: выбирай детали для каждого ракурса и открытого участка. Текст: редактируй описание целиком. Переключение не удаляет уже сохранённые назначения.');
  formatHelp.onclick=e=>{e.preventDefault();formatTip.toggle();};
  const pinHint=button('Подсказка',formatStrip,undefined,'quiet ness-figure-pin');
  pinHint.title='Закрепить визуальную схему тела рядом с тегами';
  pinHint.setAttribute('role','switch');
  pinHint.setAttribute('aria-label','Закреплённая подсказка по участку тела');
  const bulb=button('💡',formatStrip,undefined,'quiet ness-figure-bulb');
  bulb.title='Временно показать схему выбранного участка';
  bulb.setAttribute('aria-label','Открыть подсказку по ракурсу');
  pinHint.onclick=()=>inlineBoard.setHintPinned(!inlineBoard.getHintPinned());
  bulb.onclick=()=>inlineBoard.toggleHintPeek();
  function updateFormatButtons(){
   formatTags.setAttribute('aria-pressed',String(appearanceFormat.value==='tags'));
   formatText.setAttribute('aria-pressed',String(appearanceFormat.value==='prose'));
  }
  updateFormatButtons();
  const proseWrap=el('div',undefined,appearance,'ness-prose-editor');
  el('span','Описание внешности · через запятую',proseWrap,'ness-label');
  fields.base=area(entry.base);fields.base.className+=' ness-appearance';fields.base.setAttribute('aria-label','Внешность в текстовом формате');proseWrap.appendChild(fields.base);
  const recordTags=draft.organizer.characters[id]?.tagIds||[];
  const highlightTag=draft.organizer.tags.find(t=>t.id===draft.organizer.filterTagId&&recordTags.includes(t.id))||draft.organizer.tags.find(t=>recordTags.includes(t.id));
  // One inline highlight editor. No extra full-screen constructor or duplicated tag UI.
  let appearanceEdited=false;
  const markAppearanceEdited=()=>{appearanceEdited=true;changed();};
  const appearanceEntry=prepareBodyAppearance(entry);
  // Never-set NSFW zones show the same automatic split that generation uses,
  // so the user sees it and can correct it like a manual assignment.
  const autoNsfwZones=autoRegionAssignments(appearanceEntry);
  const nsfwState={...Object.fromEntries(Object.keys(NSFW_PRESETS).map(k=>[k,''])),...autoNsfwZones,...readStoredRegionAssignments(entry)};
  let appearanceState={
    base:fields.base.value,
    ranges:normalizeAppearanceRanges(fields.base.value,entry.appearanceRanges),
    selections:normalizeAppearanceSelections(fields.base.value,entry.appearanceSelections)
  };
  const inlineHost=el('div',undefined,appearance,'ness-inline-appearance-editor');
  const inlineBoard=createAppearanceBoard({
    ui:{el,button,clear,input,wheelAlongX:view.wheelAlongX},parent:inlineHost,
    initialSkin:appearanceEntry.appearanceSkin,
    initialSections:entry.appearanceSections,
    initialCatalog:appearanceEntry.appearanceCatalog,
    initialMode:'base',
    initialHelpPinned:appearanceHintPinned,
    readWarningPreference:()=>tagWarnings,writeWarningPreference:setTagWarnings,
    openWarningDialog:onClose=>createNessChildDialog(document,panel,{title:'Возможное повторение тега',marker:'data-appearance-duplicate',onClose}),
    onHelpChange:(pinned,peek)=>{
      appearanceHintPinned=pinned;
      pinHint.setAttribute('aria-checked',String(pinned));
      pinHint.setAttribute('aria-pressed',String(pinned));
      bulb.setAttribute('aria-expanded',String(pinned||peek));
      try{window.localStorage?.setItem('sp-imagen-figure-pinned',pinned?'1':'0');}catch{}
    },
    readBaseState:()=>appearanceState,
    writeBaseState:next=>{
      fields.base.value=next.base;
      appearanceState={
        base:next.base,
        ranges:normalizeAppearanceRanges(next.base,next.ranges),
        selections:normalizeAppearanceSelections(next.base,next.selections)
      };
      markAppearanceEdited();
    },
    readNsfwState:()=>nsfwState,
    writeNsfwState:state=>{for(const k of Object.keys(NSFW_PRESETS))if(Object.hasOwn(state,k))nsfwState[k]=String(state[k]||'');markAppearanceEdited();},
    changed:markAppearanceEdited,readOnly:()=>busy||done,
    onLayoutTags:getExtension?.()?.tagLayout?()=>{
     if(busy||done||panel.querySelector('[data-ness-child-dialog]'))return;
     closeTagPicker();let layout=null;
     const dialog=createNessChildDialog(document,panel,{title:'Разложить по ракурсам',marker:'data-tag-layout',onClose:()=>layout?.stop()});
     layout=openTagLayoutWindow({dialog,board:inlineBoard,api:getExtension().tagLayout,name:fields.name.value.trim(),format:appearanceFormat.value});
    }:null,
    onHistoryChange:(canUndo,canRedo)=>{historyUndo.disabled=busy||!canUndo;historyRedo.disabled=busy||!canRedo;},
    onLayoutChange:(layout,mode)=>{
      formatStrip.hidden=false;
      formatTags.setAttribute('aria-pressed',String(layout!=='text'));
      formatText.setAttribute('aria-pressed',String(layout==='text'));
      proseWrap.hidden=mode!=='base'||layout!=='text';
    }
  });
  // Move, rather than duplicate, the format selector and the original prose input.
  // One sticky tag toolbar across every appearance mode. Reuse the existing
  // history buttons, rather than mounting a second Undo/Redo pair.
  inlineBoard.historyHost.append(historyUndo,historyRedo);
  const headingBar=inlineBoard.element.querySelector('.ness-tagboard-header');
  const editorBody=inlineBoard.element.querySelector('.ness-tagboard-body');
  const toolBar=inlineBoard.element.querySelector('.ness-tagboard-tools');
  toolBar.insertBefore(formatStrip,inlineBoard.historyHost);
  const controls=toolBar.parentElement;
  const bookmarks=el('div',undefined,undefined,'ness-editor-bookmarks');heading.after(bookmarks);
  const navToggle=button('',bookmarks,undefined,'quiet ness-editor-bookmark');libraryIcon(navToggle,'compass','Разделы, режимы и ракурсы');
  const toolsToggle=button('',bookmarks,undefined,'quiet ness-editor-bookmark');libraryIcon(toolsToggle,'tools','Инструменты и сохранение');
  const navDrawer=el('div',undefined,undefined,'ness-editor-drawer ness-editor-drawer-nav');bookmarks.after(navDrawer);
  const toolsDrawer=el('div',undefined,undefined,'ness-editor-drawer ness-editor-drawer-tools');navDrawer.after(toolsDrawer);
  navDrawer.id='spi-editor-navigation';toolsDrawer.id='spi-editor-tools';
  navToggle.setAttribute('aria-controls',navDrawer.id);toolsToggle.setAttribute('aria-controls',toolsDrawer.id);
  let drawer='',appearanceActive=true;
  function setDrawer(next,keep=false){
   if(!keep)openedDrawer=next;
   if(drawer==='nav')inlineBoard.rememberRibbon();
   drawer=view.isMobile()?next:'';
   navDrawer.hidden=drawer!=='nav';toolsDrawer.hidden=drawer!=='tools';
   navToggle.setAttribute('aria-expanded',String(drawer==='nav'));toolsToggle.setAttribute('aria-expanded',String(drawer==='tools'));
   if(drawer==='nav')inlineBoard.restoreRibbon();
  }
  // With the keyboard up the unfolded panel gives way to the text (style.css): then its button brings it back and does not fold it.
  let covered=false;
  bookmarks.onpointerdown=()=>{covered=Boolean(drawer)&&!(drawer==='nav'?navDrawer:toolsDrawer).getClientRects().length;};
  const press=name=>{setDrawer(drawer===name&&!covered?'':name);covered=false;};
  navToggle.onclick=()=>press('nav');toolsToggle.onclick=()=>press('tools');
  syncDrawerTab=index=>{appearanceActive=index===0;controls.hidden=view.isMobile()&&!appearanceActive;toolBar.hidden=view.isMobile()&&!appearanceActive;};
  const syncDrawers=()=>{
   const mobile=view.isMobile();bookmarks.hidden=!mobile;
   if(mobile){navDrawer.append(tabs.bar,controls);toolsDrawer.prepend(toolBar);}
   else{pages.insertBefore(tabs.bar,tabs.viewport);inlineBoard.element.insertBefore(controls,headingBar);controls.prepend(toolBar);}
   syncDrawerTab(appearanceActive?0:1);setDrawer(openedDrawer,true);
  };
  const drawers={tools:toolsDrawer,sync:syncDrawers,close:()=>setDrawer(''),reveal:target=>{if(!view.isMobile())return;if(navDrawer.contains(target))setDrawer('nav');else if(toolsDrawer.contains(target))setDrawer('tools');else setDrawer('');},dispose:()=>{}};
  headingBar.hidden=true;
  inlineBoard.element.insertBefore(proseWrap,editorBody.parentElement);
  runUndo=()=>inlineBoard.undo();runRedo=()=>inlineBoard.redo();
  const visibility={
    setFormat(next){
      const format=next==='prose'?'prose':'tags';
      const baseMode=inlineBoard.getMode()==='base';
      const applied=baseMode?(inlineBoard.setAvailableFormat(format),true):inlineBoard.setModeLayout(format);
      proseWrap.hidden=!baseMode||format!=='prose';
      return applied;
    },
    get format(){return appearanceFormat.value;},
    get base(){return appearanceState.base;},
    syncHistory:()=>{historyUndo.disabled=busy||!inlineBoard.canUndo();historyRedo.disabled=busy||!inlineBoard.canRedo();inlineBoard.syncTools();},
    get value(){return {
      ranges:appearanceState.ranges,selections:appearanceState.selections,
      skin:inlineBoard.getSkin(),sections:inlineBoard.getSections(),
      catalog:inlineBoard.getCatalog(),nsfw:nsfwState
    };},
    flushPending:()=>{commitBase();return inlineBoard.flushPending();},unapplied:()=>inlineBoard.unapplied(),closeBoard:()=>{inlineBoard.closeBoard();drawers.dispose();},refresh:()=>inlineBoard.refresh()
  };
  let baseTyped=false,emptied=null;
  fields.base.oninput=()=>{baseTyped=true;markAppearanceEdited();};
  fields.base.onchange=()=>commitBase();
  function commitBase(){
    if(!baseTyped)return;
    baseTyped=false;
    const newBase=fields.base.value;
    if(newBase===appearanceState.base)return;
    // Cut, then pasted back: the angles come from the text that was there before the field was emptied.
    const before=emptied&&!appearanceState.base.trim()?emptied:appearanceState,oldBase=before.base;
    emptied=newBase.trim()?null:before;
    const remap=(list,allow)=>normalizeAppearanceRanges(newBase,moveBaseRanges(oldBase,newBase,list),allow);
    appearanceState={
      base:newBase,
      ranges:remap(before.ranges,false),
      selections:normalizeAppearanceSelections(newBase,Object.fromEntries(
        Object.entries(before.selections||{}).map(([id,list])=>[id,remap(list,true)])
      ))
    };
    inlineBoard.refresh(oldBase);
    markAppearanceEdited();
  }
  visibility.setFormat(appearanceFormat.value);
  function selectAppearanceFormat(next){
   commitBase();
   const baseMode=inlineBoard.getMode()==='base';
   if(next==='prose'&&baseMode)fields.base.value=parseBaseTags(appearanceState.base).map(t=>t.text).join(', ');
   if(!visibility.setFormat(next))return;
   if(!baseMode)return; // Changing the skin or NSFW text view never alters the base format.
   if(appearanceFormat.value===next)return;
   appearanceFormat.value=next;updateFormatButtons();markAppearanceEdited();
  }
  formatTags.onclick=()=>selectAppearanceFormat('tags');
  formatText.onclick=()=>selectAppearanceFormat('prose');
  const aliasesTab=tabs.add('Другие имена'),aliases=createAliasTags(document,entry.aliases||[],()=>changed(true),()=>fields.name?.value||entry.name,()=>{const kind=String(fields.subject?.value??entry.subject??'').trim().toLowerCase()||subjectOf(fields.base?.value??entry.base);return kind==='girl'?true:kind==='boy'?false:undefined;});aliasesTab.appendChild(aliases.element);
  const promptTab=tabs.add('Данные для промпта'),promptGrid=el('div',undefined,promptTab,'ness-grid');
  fields.promptName=field(promptGrid,labels.promptName,input(entry.promptName||''));fields.promptName.placeholder='Kian';
  fields.subject=field(promptGrid,labels.subject,input(entry.subject||''));fields.subject.placeholder='girl / boy / other';
  el('p','NovelAI V5: girl — женский персонаж, boy — мужской персонаж, other — другая или неопределённая категория. SP Imagen дополнительно поддерживает cat и dog для животных.',promptTab,'ness-note');
  el('p','Указывай категорию без числа. Например, boy и Kian дают «| boy, Kian, …», а количество 1boy добавляется автоматически. Поля необязательны.',promptTab,'ness-note');
  const subjectDocs=el('a','Документация NovelAI: категории персонажей',promptTab,'ness-note');subjectDocs.href='https://docs.novelai.net/en/image/multiplecharacters/';subjectDocs.target='_blank';subjectDocs.rel='noopener noreferrer';
  const extra=Object.entries(entry).filter(([key,v])=>!fields[key]&&!Object.hasOwn(NSFW_PRESETS,key)&&!Object.hasOwn(LEGACY_BODY_FIELDS,key)&&key!=='aliases'&&key!=='appearanceFormat'&&key!=='libraryIconData'&&key!=='libraryPhoto'&&typeof v==='string');if(extra.length){const box=tabs.add('Дополнительно');for(const [key,value] of extra)fields[key]=field(box,key,area(value));}
  for(const e of Object.values(fields))if(e!==fields.base)e.oninput=changed;fields.name.oninput=()=>changed(true);
  editor={id,group,versionId,photoKey,photoStrip,writePhoto,openSeen,refreshVersion,fields,kind,aliases,visibility,appearanceFormat,bodyMigration:appearanceEntry,autoNsfwZones:Object.keys(autoNsfwZones),tagIds:new Set(draft.organizer.characters[id]?.tagIds||[]),original:cloneLibrary(entry),refreshMetaTags:renderHeaderTags,appearanceEdited:()=>appearanceEdited,clearAppearanceEdited:()=>{appearanceEdited=false;}};
  view.showEditor(drawers);renderList();back.focus({preventScroll:true});
 }
 guideOpenFirstRecord = () => {
  if (done || busy) return false;
  if (editor) return true; // A newly created trial card is already open.
  // Respect the user’s search and tag filter. Never silently create a record.
  const first = currentVisibleRecords[0];
  if (!first) return false;
  if (editor?.id !== first.id) editCharacter(first.id, first.group);
  return true;
 };
 function showTagEditor(id=null){
  if(!tryFlush())return;closeTagPicker();editingTag=id;tagDraft=draft;deleteTagAsked=false;view.deleteTag.textContent='Удалить';view.tagEditor.hidden=false;view.tagName.value=draft.organizer.tags.find(t=>t.id===id)?.name||'';view.tagColor.value=draft.organizer.tags.find(t=>t.id===id)?.color||(loadNessTheme()?.accent || activeNessThemeForEditor().accent);view.deleteTag.hidden=!id;renderTags();view.tagName.focus({preventScroll:true});
 }
 /** True: the draft is another one now, and the editor of the tag is closed instead of changing a tag of it. */
 const tagChanged=()=>{if(tagDraft===draft)return false;view.tagEditor.hidden=true;editingTag=null;tagDraft=null;renderTags();renderList();status('Библиотека сменилась, пока был открыт тег. Открой его заново.');return true;};
 function applyTag(){
  if(busy)return;const name=view.tagName.value.trim();if(!name){status('Введи название тега.');return;}
  const duplicate=draft.organizer.tags.find(t=>norm(t.name)===norm(name));
  if(duplicate&&duplicate.id!==editingTag){status('Тег с таким именем уже есть. Выбери его в списке.');return;}
  // The library may have changed while the editor was open: a file or a copy put into the draft keeps the ids of its tags.
  if(tagChanged())return;
  if(editingTag&&!draft.organizer.tags.some(t=>t.id===editingTag)){view.tagEditor.hidden=true;editingTag=null;renderTags();renderList();status('Этого тега больше нет: библиотека сменилась. Создай его заново.');return;}
  if(editingTag){Object.assign(draft.organizer.tags.find(t=>t.id===editingTag),{name,color:view.tagColor.value});}else{editingTag=newLibraryId('tag',new Set(draft.organizer.tags.map(t=>t.id)));draft.organizer.tags.push({id:editingTag,name,color:view.tagColor.value});}
  view.tagEditor.hidden=true;changed();renderTags();renderList();
 }
 view.addTag.onclick=()=>showTagEditor();view.editTag.onclick=()=>showTagEditor(draft.organizer.filterTagId);view.applyTag.onclick=applyTag;view.tagName.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyTag();}};view.cancelTag.onclick=()=>{view.tagEditor.hidden=true;editingTag=null;renderTags();};
 let deleteTagAsked=false;view.deleteTag.onclick=()=>{if(tagChanged())return;if(!deleteTagAsked){deleteTagAsked=true;view.deleteTag.textContent='Удалить у всех?';return;}draft.organizer.tags=draft.organizer.tags.filter(t=>t.id!==editingTag);for(const meta of Object.values(draft.organizer.characters))meta.tagIds=(meta.tagIds||[]).filter(t=>t!==editingTag);editor?.tagIds.delete(editingTag);if(draft.organizer.filterTagId===editingTag)draft.organizer.filterTagId='*';view.tagEditor.hidden=true;editingTag=null;deleteTagAsked=false;view.deleteTag.textContent='Удалить';amend=false;changed();renderTags();renderList();};
 function assignSelectedTag(id,add){if(busy||!selected.size||!tryFlush())return;if(!setBulkTag(draft,selected,id,add))return;if(editor&&selected.has(editor.id))editor.tagIds=new Set(draft.organizer.characters[editor.id]?.tagIds||[]);changed();renderList();}
 function confirmDeleteRecords(ids){
  if(busy||done||!ids.length||panel.querySelector('[data-ness-child-dialog]'))return;
  const chosen=new Set(ids),records=libraryEntries(draft).filter(record=>chosen.has(record.id));
  if(!records.length)return;
  const dialog=createNessChildDialog(document,panel,{title:records.length===1?'Удалить персонажа?':'Удалить выбранных персонажей?',onClose:()=>{deleteDialog=null;}});deleteDialog=dialog;
  el('p',records.length===1?'Удалить «'+records[0].entry.name+'» из библиотеки навсегда?':'Удалить выбранных персонажей ('+records.length+') из библиотеки навсегда?',dialog.body,'ness-note');
  el('p','Удаление сохранится само. Вернуть можно из резервных копий, кнопка ◷.',dialog.body,'ness-note');
  button('Отмена',dialog.actions,dialog.finish);
  button('Продолжить',dialog.actions,()=>{
   if(busy||done)return;
   if(editor&&!chosen.has(editor.id)&&!tryFlush())return;
   closeTagPicker();closeNessTooltip();
   if(editor&&chosen.has(editor.id)){editor.visibility?.closeBoard?.();editor=null;}
   amend=false; // what was before this goes to the copies
   deleteLibraryRecords(draft,chosen);
   for(const {id} of records){selected.delete(id);recordTagScroll.delete(id);dropPortraits(id);}
   dialog.finish();if(!editor)view.resetEditor();changed(true);renderList();
   if(!editor)view.add.focus({preventScroll:true});
   status('Удалено: '+records.length+'.');
  },'danger');
 }
 view.bulkDelete.onclick=()=>confirmDeleteRecords([...selected]);
 view.bulkExport.onclick=()=>{if(selected.size===1)exportOneEntry([...selected][0]);};
 view.entryImport.onclick=()=>openEntryImport();
 view.entryMove.hidden=!getExtension?.()?.canMovePeople?.();
 view.entryMove.onclick=async()=>{
  if((uploads.size?!(await photosArrived()):busy||done)||!tryFlush())return;
  if(pendingEntryTransfer){status('Сначала сохрани импортированную карточку.');return;}
  if(held){status('Сначала нажми «Сохранить»: открыта копия библиотеки.');return;}
  // The other window writes to the same library, so nothing may wait unsaved here.
  if(dirty&&!(await publishDraft(false)))return;
  overlay.inert=true;
  try{await getExtension().openMover({part:'people',overLibrary:true});}
  catch(e){status(e.message);}
  finally{overlay.inert=false;}
  if(done)return;
  if(masterLibraryRaw()!==baseline){
   const known=libraryEntries(draft).length;
   draft=loadMasterLibrary();baseline=masterLibraryRaw();revision++;selected.clear();
   // An open card shows its old copy: it is opened anew.
   if(editor){const {id,group,versionId}=editor;editor.visibility?.closeBoard?.();editor=null;if(draft[group]?.[id])editCharacter(id,group,versionId);else view.resetEditor();}
   renderTags();renderList(true);
   const fresh=libraryEntries(draft).length-known;status(fresh>0?'Новых карточек: '+fresh+'.':'Библиотека обновлена.');
  }
  view.entryMove.focus({preventScroll:true});
 };
 const clearSelection=button('',bulkActions,()=>{selected.clear();renderList();},'icon quiet');libraryIcon(clearSelection,'clear','Снять выделение');
 const addToChat=button('',bulkActions,async()=>{
  if(busy||!tryFlush())return;const st=SillyTavern.getContext();if(st.chat!==originChat||st.chatId!==originId||!st.chatMetadata){status('Чат изменился. Открой библиотеку заново.');return;}
  const ids=[...selected],known=new Set(libraryEntries(loadMasterLibrary()).map(e=>e.id));if(ids.some(id=>!known.has(id))){status('Сначала сохрани новых персонажей.');return;}
  const vars=st.chatMetadata.variables||={},previous=vars.sp_imagen_chat_cast_ids;vars.sp_imagen_chat_cast_ids=[...new Set([...(Array.isArray(previous)?previous:[]),...ids])];setBusy(true);
  try{if(typeof st.saveMetadata!=='function')throw Error('Недоступно сохранение чата.');await st.saveMetadata();status('Добавлено в список чата: '+ids.length);}catch(e){vars.sp_imagen_chat_cast_ids=previous;status('Не удалось сохранить список: '+e.message);}finally{setBusy(false);}
 },'icon quiet');libraryIcon(addToChat,'chat','Добавить выбранных в этот чат');
 view.add.onclick=()=>{if(!tryFlush())return;const id=newLibraryId('character',new Set(libraryEntries(draft).map(e=>e.id)));draft.characters[id]={name:NEW_CARD_NAME,aliases:[],base:''};changed(true);editCharacter(id,'characters');};

 function exportOneEntry(id){
  if(busy||done||!tryFlush())return;
  try{
   const record=libraryEntries(draft).find(r=>r.id===id);if(!record)throw Error('Карточка не найдена.');
   const payload=createEntryExport(record.group,record.entry);
   const name=record.entry.name.replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,80)||'character';
   const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}));
   const a=el('a');a.href=url;a.download='SP_IMAGEN_'+name+'.json';
   try{document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
   status('Экспортирована карточка: '+record.entry.name+(hasPhotos(record.entry)?'. Фото остаётся на этом компьютере':''));
  }catch(e){status('Экспорт карточки не выполнен: '+e.message);}
 }
 function openEntryImport(targetId=''){
  if(busy||done||panel.querySelector('[data-ness-child-dialog]')||!tryFlush())return;
  const records=libraryEntries(draft),initialRecord=targetId?records.find(r=>r.id===targetId):null;
  if(targetId&&!initialRecord){status('Карточка не найдена.');return;}
  const dialog=createNessChildDialog(document,panel,{title:'Импорт одной карточки',onClose:()=>{entryTransferDialog=null;}});entryTransferDialog=dialog;
  el('p','Выбери JSON одной карточки SP Imagen или вставь его текст. Импорт всей библиотеки здесь недоступен.',dialog.body,'ness-note');
  const file=input('','file');file.hidden=true;file.accept='.json,application/json';dialog.body.appendChild(file);
  button('Выбрать JSON',dialog.body,()=>file.click());
  const source=field(dialog.body,'JSON карточки',area(''));source.placeholder='Вставь JSON…';
  const preview=el('p','',dialog.body,'ness-status');preview.setAttribute('role','status');preview.setAttribute('aria-live','polite');
  const target=field(dialog.body,'Получатель: существующий персонаж',choice([['','Выбери карточку…'],...records.map(r=>[r.id,r.entry.name+' · '+(r.group==='personas'?'Персона':'Персонаж')+' · '+r.id])],initialRecord?.id||''));
  el('p','Получатель всегда выбирается по содержимому JSON, а не по тому, чей редактор открыт. Проверь имя получателя перед заменой или добавлением версии. При отсутствии совпадения выбери карточку вручную.',dialog.body,'ness-note');
  el('p','«Дополнить» покажет, чего в выбранной карточке не хватает, и ничего в ней не сотрёт. Альтернативная версия сохраняет ID, имя, другие версии и теги получателя. Замена полностью перезаписывает выбранную карточку и вступит в силу после «Сохранить», остальное сохранится само.',dialog.body,'ness-note');
  const versionName=field(dialog.body,'Название новой альтернативной версии',input(''));versionName.value='Импорт';
  let parsed=null,readToken=0,manualTarget=false;
  button('Отмена',dialog.actions,dialog.finish);
  const add=button('Добавить как новую',dialog.actions,()=>apply('add'),'primary');
  const version=button('Создать альтернативную версию',dialog.actions,()=>apply('version'));
  const more=button('Дополнить выбранную',dialog.actions,()=>supplement(),'primary');
  const replace=button('Заменить выбранную',dialog.actions,()=>apply('replace'),'danger');
  const normName=name=>String(name||'').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').trim();
  const translit=name=>{
   const map={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ы:'y',э:'e',ю:'yu',я:'ya',ь:'',ъ:''};
   return [...normName(name)].map(c=>map[c]??c).join('').replace(/ph/g,'f').replace(/kh/g,'h').replace(/[\s._-]+/g,'');
  };
  const namesOf=entry=>[entry?.name,...(entry?.aliases||[]),entry?.promptName].filter(x=>typeof x==='string'&&x.trim());
  const sameName=(a,b)=>normName(a)===normName(b)||translit(a)===translit(b);
  const identityMatches=(a,b)=>namesOf(a).some(x=>namesOf(b).some(y=>sameName(x,y)));
  function matchRecord(entry){
   const sameType=records.filter(r=>r.group===parsed.group&&identityMatches(r.entry,entry));
   return sameType.length===1?sameType[0]:null;
  }
  function sync(){
   const existing=records.find(r=>r.id===target.value);
   const name=versionName.value.trim();
   const conflict=existing&&versionEntries(existing.entry).some(v=>sameName(v.label,name));
   add.disabled=!parsed;
   replace.disabled=more.disabled=!parsed||!existing;
   // One main button: what fits the chosen card.
   more.classList?.toggle('ness-primary',Boolean(existing));add.classList?.toggle('ness-primary',!existing);
   version.disabled=!parsed||!existing||!name||!!conflict;
   version.title=conflict?'Версия с таким названием уже существует. Введи другое название.':'Добавить внешность как новую альтернативную версию к выбранному персонажу.';
  }
  function inspect(){
   parsed=null;
   if(source.value.trim())try{
    parsed=parseEntryImport(source.value);
    const e=parsed.entry;
    const matched=matchRecord(e);
    if(!manualTarget)target.value=matched?.id||'';
    if(!versionName.dataset?.userEdited)versionName.value='Импорт · '+e.name;
    const selected=records.find(r=>r.id===target.value);
    preview.textContent='Из JSON: '+e.name+' · '+(parsed.group==='personas'?'Персона':'Персонаж')+(selected?' · Получатель: '+selected.entry.name:(matched?'':' · Совпадение не найдено. Для версии или замены выбери получателя.'));
   }catch(e){preview.textContent=e.message;}else preview.textContent='';
   sync();
  }
  source.oninput=()=>{readToken++;manualTarget=false;inspect();};
  target.onchange=()=>{manualTarget=true;inspect();};
  versionName.oninput=()=>{if(versionName.dataset)versionName.dataset.userEdited='1';sync();};
  file.onchange=async()=>{
   const selectedFile=file.files?.[0];file.value='';if(!selectedFile)return;
   const token=++readToken;parsed=null;source.value='';manualTarget=false;preview.textContent='Читаю карточку…';sync();
   try{

    const raw=await selectedFile.text();
    if(dialog.closed||token!==readToken)return;source.value=raw;inspect();
   }catch(e){if(!dialog.closed&&token===readToken){preview.textContent=e.message;sync();}}
  };
  // What the card lacks, piece by piece. Nothing in it is rewritten.
  function supplement(){
   const source=parsed,record=records.find(r=>r.id===target.value);
   if(busy||done||dialog.closed||!source||!record)return;
   if(!identityMatches(record.entry,source.entry)&&!window.confirm('Внимание: описание «'+source.entry.name+'» добавится в «'+record.entry.name+'». Это разные имена. Продолжить?'))return;
   dialog.finish();
   const window2=createNessChildDialog(document,panel,{title:'Дополнить · '+record.entry.name,onClose:()=>{entryTransferDialog=null;}});entryTransferDialog=window2;
   const picker=createPiecePicker({parent:window2.body,record:record.entry,version:editor?.id===record.id?editor.versionId:'main',items:cardPieces(source.entry),onChange:()=>{go.disabled=!picker.size();},
    aliases:newAliases([source.entry.name,...(source.entry.aliases||[])],record.entry,otherNames(draft,{id:record.id}))});
   button('Отмена',window2.actions,window2.finish);
   const go=button('Добавить',window2.actions,()=>{
    if(busy||done||!findDraftRecord(record.id))return;
    try{
     const chosen=picker.value(),group=findDraftGroup(record.id),next=supplementCard(findDraftRecord(record.id),{...chosen,photo:'',title:'Из файла'});validateEntryData(next);
     editor?.visibility?.closeBoard?.();closeTagPicker();editor=null;window2.finish();draft[group][record.id]=next;view.resetEditor();
     amend=false;changed(true);renderList();editCharacter(record.id,group,chosen.version);status('Карточка дополнена.');saveSoon(300);
    }catch(e){status(e.message);}
   },'primary');go.disabled=!picker.size();
  }
  function apply(mode){
   const replacing=mode==='replace',asVersion=mode==='version',record=records.find(r=>r.id===target.value);
   if(busy||done||dialog.closed||!parsed||((replacing||asVersion)&&!record))return;
   try{
    if(record&&(replacing||asVersion)&&!identityMatches(record.entry,parsed.entry)){
     const confirmation='Внимание: JSON «'+parsed.entry.name+'» импортируется в «'+record.entry.name+'». Это разные имена. Продолжить?';
     if(!window.confirm(confirmation))return;
    }
    if(replacing){
     const n=versionEntries(record.entry).length-1;
     const confirmation='Полностью заменить «'+record.entry.name+'» данными «'+parsed.entry.name+'»?'+(n?' Будут удалены '+n+' альтернативных версий внешности.':'')+' Действие заменит основную внешность и все данные карточки.';
     if(!window.confirm(confirmation))return;
    }
    const occupied=new Set([...libraryEntries(draft).map(r=>r.id),...Object.keys(draft.organizer.characters)]);
    const options=asVersion
     ?{targetId:record.id,asVersion:true,versionId:newLibraryId('version',new Set(Object.keys(record.entry.versions||{}))),versionLabel:versionName.value}
     :replacing?{targetId:record.id}:{newId:newLibraryId('character',occupied)};
    const result=applyEntryImport(draft,parsed,options);
    pendingEntryTransfer=true;
    editor?.visibility?.closeBoard?.();closeTagPicker();editor=null;selected.clear();dialog.finish();view.resetEditor();
    changed(true);renderList();editCharacter(result.id,result.group,result.versionId||'main');
    if(replacing)status('Карточка заменена в черновике. Нажми «Сохранить».');
    else if(held)status((asVersion?'Новая версия добавлена':'Карточка добавлена')+' в черновик. Нажми «Сохранить».');
    else void publishDraft(true).then(saved=>{if(saved&&!done)status(asVersion?'Новая версия добавлена и сохранена.':'Карточка добавлена и сохранена.');});
   }catch(e){if(!dialog.closed)preview.textContent=e.message;else status(e.message);}
  }
  sync();
 }
 const upload=view.upload;
 view.importButton.onclick=()=>{if(busy||done)return;if(editor)return openEntryImport(editor.id);upload.click();};
 upload.onchange=async()=>{if(editor){upload.value='';status('Открыта карточка. Для импорта всей библиотеки вернись к списку.');return;}if(busy||!upload.files?.[0]||!tryFlush())return;if(pendingEntryTransfer){upload.value='';status('Сначала сохрани импортированную карточку.');return;}setBusy(true);try{const value=validateMasterLibrary(JSON.parse((await upload.files[0].text()).replace(/^\uFEFF/,'')),{preserveCurrent:true}),had=libraryEntries(draft).length,comes=libraryEntries(value).length;if(had&&!window.confirm('Библиотека из файла ЗАМЕНИТ текущую целиком.\n\nСейчас персонажей: '+had+'. В файле: '+comes+'.\n\nПрежняя библиотека останется в резервных копиях (кнопка ◷). Чтобы добавить одного персонажа, открой его карточку или нажми «Импорт карточки».\n\nЗаменить?')){status('Импорт отменён, библиотека прежняя.');return;}editor?.visibility?.closeBoard?.();draft=value;held=true;editor=null;selected.clear();view.resetEditor();changed(true);renderTags();renderList();status('Библиотека заменена той, что в файле. Она сохранится при закрытии или кнопкой «Сохранить».');}catch(e){status('Импорт не выполнен: '+(e instanceof SyntaxError?'это не файл библиотеки SP Imagen.':e.message));}finally{upload.value='';setBusy(false);}};
 view.recoveryButton.onclick=async()=>{
  if(busy||!tryFlush())return;if(pendingEntryTransfer){status('Сначала сохрани импортированную карточку.');return;}setBusy(true);
  try{
   await libraryStore?.refresh();if(libraryStore&&libraryStore.raw!==baseline)throw Error('Библиотека изменилась. Открой редактор заново.');
   const dialog=createNessChildDialog(document,panel,{title:'Резервные копии библиотеки'}),versions=libraryStore?.history||[];
   if(!versions.length)el('p','Пока нет предыдущих сохранений.',dialog.body,'ness-note');
   // One copy that today's checks do not take must not hide the older ones and the button «Закрыть».
   for(const raw of versions){let data;try{data=validateMasterLibrary(JSON.parse(raw),{preserveCurrent:true});}catch(error){el('p','Эту копию не получилось прочитать: '+(error?.message||error),dialog.body,'ness-note');continue;}const row=el('div',undefined,dialog.body,'ness-row');el('span',(data.savedAt?new Date(data.savedAt).toLocaleString():'Без даты')+' · персонажей: '+libraryEntries(data).length+' · иконок: '+libraryEntries(data).filter(x=>x.entry.libraryIconData).length,row);
    button('В черновик',row,()=>{if(dirty&&!window.confirm('Заменить несохранённый черновик этой копией?'))return;editor?.visibility?.closeBoard?.();draft=data;held=true;editor=null;selected.clear();view.resetEditor();changed(true);renderTags();renderList();status('Резервная копия в черновике. Нажми «Сохранить» для восстановления.');dialog.finish();});
   }
   button('Закрыть',dialog.actions,dialog.finish);
  }catch(e){status(e.message);}finally{setBusy(false);}
 };
 view.exportButton.onclick=()=>{if(busy||done)return;if(editor)return exportOneEntry(editor.id);if(!tryFlush())return;try{const url=URL.createObjectURL(new Blob([JSON.stringify(validateMasterLibrary(draft,{preserveCurrent:true}),null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='SP_IMAGEN_LIBRARY.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){status(e.message);}};
 search.oninput=()=>{if(searchTimer!==null)clearTimeout(searchTimer);searchTimer=setTimeout(searchNow,140);};search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();searchNow();}};renderTags();renderList();
 status(libraryEntries(draft).length?'Все изменения сохранены':'Библиотека пуста. Добавь персонажей или импортируй JSON.');
 let onChatSwitch=()=>{};
 const previousFocus=document.activeElement,stopViewport=mountDialog(overlay,()=>onChatSwitch());virtualList.refresh();if(!window.matchMedia?.('(max-width:767px), (pointer:coarse)')?.matches)search.focus();
 async function leaveEditor(){
  if(busy||done)return false;
  if(!tryFlush()&&!(await letCardGo()))return false;
  if(dirty&&!pendingEntryTransfer&&!held&&!document.querySelector('[data-spi-tour]'))return await publishDraft(false);
  closeTagPicker();closeNessTooltip();editor?.visibility?.closeBoard?.();editor=null;view.resetEditor();renderList();return true;
 }
 async function publishDraft(keepEditor=false,byHand=false){
  clearTimeout(quietTimer);if(quiet){setBusy(true);await quiet;setBusy(false);}
  if((uploads.size?!(await photosArrived()):busy||done)||!tryFlush())return false;
  closeTagPicker();saving=true;saveFailed=false;setBusy(true);
  const joined=!byHand&&samePart()&&!held&&!recoveryPending&&!pendingEntryTransfer;
  try{
   const result=await saveMasterLibrary(draft,baseline,{preserveUserFields:recoveryPending||pendingEntryTransfer,amend:joined});draft=result.data;savedNow(result.raw,joined);held=false;recoveryPending=false;pendingEntryTransfer=false;amend=true;
   if(!keepEditor){editor?.visibility?.closeBoard?.();editor=null;view.resetEditor();}
   dirty=false;discardAsked=false;revision++;renderTags();
   try{await activateNessProfile('images');status(keepEditor?'Разметка сохранена.':'Библиотека SP Imagen сохранена.');}
   catch(e){status('Библиотека сохранена. Вернуться в Images не удалось: '+e.message);}
   return true;
  }catch(e){saveFailed=true;status('Не удалось сохранить: '+e.message);view.revealActions();return false;}
  // Closed in the middle of the save: only now it is known which files the library mentions.
  finally{saving=false;if(done)dropUnsavedPhotos();setBusy(false);renderList();}
 }
 // A big library on a slow phone takes longer to write: then it is written less often.
 function saveSoon(delay=1200){if(done)return;clearTimeout(quietTimer);quietTimer=setTimeout(()=>{quietTimer=null;void saveQuietly();},Math.max(delay,Math.min(took*3,10000)));}
 // A field that still has the cursor: the player has not finished. An emptied text is about to be written anew.
 const isTyping=()=>{const at=document.activeElement;return Boolean(at&&at!==search&&panel.contains(at)&&(at.tagName==='TEXTAREA'||at.tagName==='INPUT'&&!/^(?:checkbox|radio|range|color|file|button)$/.test(at.type)&&at.value.trim()));};
 /** Saves without locking the window. A half-written card, an import, a restored copy and the guide are left to the player. */
 async function saveQuietly(){
  if(done||!dirty||saveFailed||held||pendingEntryTransfer||recoveryPending||document.querySelector('[data-spi-tour]'))return;
  if(busy||quiet||uploads.size||overlay.inert||panel.querySelector('[data-ness-child-dialog],.ness-tag-duplicate-dialog[open]')||isTyping()){saveSoon();return;}
  try{flushEditor();}catch{return;}
  clearTimeout(quietTimer);quietTimer=null;
  let settled;quiet=new Promise(resolve=>{settled=resolve;});const at=edits,was=amend,joined=samePart(),since=performance.now();
  amend=true; // set before the write: something deleted meanwhile turns it off again and gets a copy of its own
  try{
   const result=await saveMasterLibrary(draft,baseline,{preserveUserFields:true,openDraft:keepDraftPhotos(),amend:joined});
   savedNow(result.raw,joined);took=performance.now()-since;draft.savedAt=result.data.savedAt;draft.catalogRevision=result.data.catalogRevision;
   if(edits!==at)saveSoon();
   else if(!done){
    dirty=false;if(!busy)view.saveState('saved');
    if(message.textContent==='Не сохранено')status('Все изменения сохранены');
    else if(message.querySelector('.ness-photo-undo'))message.firstChild.textContent='Внешность добавлена и сохранена. ';
   }
  }catch(e){if(!was)amend=false;if(!done){saveFailed=true;if(!busy)view.saveState('dirty');status('Не удалось сохранить: '+e.message);view.revealActions();}}
  finally{quiet=null;settled();if(done)dropUnsavedPhotos();}
 }
 // A text that is typed but not put into the tags yet is lost with the page too.
 const unapplied=()=>Boolean(editor?.visibility?.unapplied?.());
 const onHide=()=>{if(document.visibilityState==='hidden'&&(dirty||unapplied())&&!busy&&!done&&!held&&!pendingEntryTransfer&&!recoveryPending&&!document.querySelector('[data-spi-tour]')){try{flushEditor();}catch{return;}if(dirty)void publishDraft(true);}}; // an unfinished card is left alone
 const onUnload=e=>{if((dirty||unapplied())&&!done){e.preventDefault();e.returnValue='';}};
 document.addEventListener('visibilitychange',onHide);window.addEventListener('beforeunload',onUnload);
 return await new Promise(resolve=>{
  const finish=()=>{if(done)return;done=true;clearTimeout(quietTimer);
   document.removeEventListener('visibilitychange',onHide);window.removeEventListener('beforeunload',onUnload);
   for(const job of photoJobs.values())job.controller?.abort();
   for(const work of portraits.values())work.job?.controller.abort();
   if(!saving&&!quiet)dropUnsavedPhotos();
   editor?.visibility?.closeBoard?.();guideOpenFirstRecord=()=>false;rulesDialog?.finish();deleteDialog?.finish();recoveryDialog?.finish();entryTransferDialog?.finish();leaveDialog?.finish();versionDialog?.finish();closeTagPicker();if(searchTimer!==null)clearTimeout(searchTimer);virtualList.dispose();view.disposeView();document.removeEventListener('keydown',onKey,true);stopViewport();overlay.remove();previousFocus?.focus?.();resolve('Библиотека закрыта');};
  onChatSwitch=()=>finish(); // Discard stale modal state when the chat changes.
  async function closeLibrary(){if(uploads.size?!(await photosArrived()):busy||done)return;
   if(document.querySelector('[data-spi-tour]')){if(dirty&&!discardAsked){discardAsked=true;status('Сохрани изменения или нажми «Закрыть» ещё раз, чтобы отменить их.');return;}finish();return;}
   if(!tryFlush()&&!(await letCardGo()))return;
   if(dirty&&pendingEntryTransfer){if(!window.confirm('Закрыть библиотеку и отменить ВСЕ несохранённые изменения, включая импорт карточки? Чтобы сохранить, нажми «Отмена», затем «Сохранить».'))return;finish();return;}
   if(dirty&&held){if(await askLeave('Библиотека не сохранена',['Открыта резервная копия или библиотека из файла, но она ещё не сохранена. Чтобы вернуть её, останься и нажми «Сохранить».'],'Остаться','Закрыть без неё'))finish();return;}
   if(dirty&&!(await publishDraft(true))&&!(await askUnsaved()))return;
   finish();
  }
  close.onclick=()=>void(editor&&close.textContent.includes('Назад')?leaveEditor():closeLibrary());
  panel.querySelector('.ness-close-dialog').onclick=()=>void closeLibrary();
  // A window of SP Imagen over the library, such as the cutting of a photo, has the keys for itself.
  const onKey=e=>{if(overlay.inert||document.querySelector('.spi-guide-explain-overlay,.spi-over-library:not(.spi-collapsed)'))return;if(keyOutsideFolded(panel,e))return;if(e.key==='Escape'&&!rulesDialog&&!panel.querySelector('[data-ness-child-dialog]')){if(e.target===search&&view.searchIsOpen()){e.preventDefault();e.stopPropagation();view.closeSearch();return;}if(e.target?.closest?.('.ness-tagboard-search,.ness-tagboard-inline-add-input,.ness-tagboard-rename-input,.ness-tagboard-section-input,[data-group-name],.ness-tagboard-context-menu[open],.ness-tag-duplicate-dialog[open]'))return;e.preventDefault();e.stopPropagation();if(panel.querySelector('.ness-record-tag-popover'))closeTagPicker();else void closeLibrary();}};document.addEventListener('keydown',onKey,true);
  save.onclick=()=>publishDraft(view.isMobile()&&Boolean(editor),true);
 });
}

// Module: library_exports
return {bundleVersion: '3.0.0',openLibraryEditor,openFirstVisibleRecordForGuide:()=>guideOpenFirstRecord(),routeImages,utilities:{loadMasterLibrary,saveMasterLibrary,validateMasterLibrary,libraryEntries,masterLibraryRaw,restoreLibraryBodyFields}};

}
