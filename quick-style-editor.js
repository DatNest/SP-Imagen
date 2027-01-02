// The short editor of one style inside the floating button. The full one lives in «Стили» and works with the same data.
import {NOVELAI_MODELS,ASPECT_POLICIES,MEDIUM_MODEL,cfgValidationErrors} from './novelai.js';
import {NAISTERA_MODELS} from './naistera.js';
import {presetFromSettings} from './generation-presets.js';
import {mountStylePictureBox} from './style-pictures.js';
import {toggleFavorite,isFavorite,paintStar,STAR} from './image-style-selection.js';

const NAMES={novelai:'NovelAI',naistera:'NAISTERA',universal:'Универсальный API'};
const styleOf=(state,id)=>id?state.novelai.styles.find(style=>style.id===id)||null:null;
/** «Без пресета» has the empty id: its settings are the ones of the connection. */
export const quickStyleExists=(state,id)=>!id||Boolean(styleOf(state,id));

/** What the fields show. A style kept for another artist shows the settings of the present one, like the full editor. */
export function readQuickStyle(state,id){
 const style=styleOf(state,id),provider=presetFromSettings(state).provider;
 const own=style?.preset?.provider===provider,settings=own?style.preset.settings:presetFromSettings(state).settings;
 return {id:style?.id||'',name:style?.name||'',value:style?.value||'',provider,settings,otherProvider:style?.preset&&!own?NAMES[style.preset.provider]||'':''};
}

/** Saves the name and the tags at once. An empty name is not kept: the button would have nothing to say. */
export function writeQuickStyleText(state,id,{name,value}){
 const style=styleOf(state,id);
 if(!style)return false;
 if(name!==undefined)style.name=String(name).trim()||style.name;
 if(value!==undefined)style.value=String(value).trim();
 return true;
}

/** Changes only the given settings; everything the short editor does not show stays. Returns what is wrong, or an empty string. */
export function writeQuickStyleSettings(state,id,changes){
 const style=styleOf(state,id);
 if(id&&!style)return 'Этот стиль уже удалён.';
 const {provider,settings}=readQuickStyle(state,id);
 const next=presetFromSettings(state,provider,{...settings,...changes}),v=next.settings;
 if(provider!=='universal'){
  const errors=cfgValidationErrors(v);
  if(!Number.isInteger(v.steps)||v.steps<1||v.steps>50)errors.unshift('Steps: целое число от 1 до 50.');
  if(errors.length)return errors.join(' ');
 }
 if(style)style.preset=next;
 else state[provider==='universal'?'universalApi':provider]={...state[provider==='universal'?'universalApi':provider],...v};
 return '';
}

/** A copy to come back to: the style as it was when the editor opened. */
export function snapshotQuickStyle(state,id){
 const style=styleOf(state,id);
 return JSON.parse(JSON.stringify(style?{name:style.name,value:style.value,preset:style.preset}:{base:presetFromSettings(state)}));
}
export function restoreQuickStyle(state,id,saved){
 const style=styleOf(state,id),copy=JSON.parse(JSON.stringify(saved));
 if(style){style.name=copy.name;style.value=copy.value;if(copy.preset)style.preset=copy.preset;else delete style.preset;return true;}
 if(id||!copy.base)return false;
 const key=copy.base.provider==='universal'?'universalApi':copy.base.provider;
 state[key]={...state[key],...copy.base.settings};
 return true;
}

/** A style to begin with: no tags yet, the settings are the ones the next picture would be drawn with. It is not in the list. */
export function newQuickStyle(state){
 const styles=state.novelai.styles,taken=new Set(styles.map(style=>style.name));
 let number=styles.length+1;while(taken.has('Стиль '+number))number++;
 const {provider,settings}=readQuickStyle(state,state.novelai.activeStyleId);
 return {id:'spi-style-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),name:'Стиль '+number,value:'',preset:JSON.parse(JSON.stringify({provider,settings}))};
}

/**
 * Keeps a new style out of the list while there is nothing in it: a look inside leaves no empty «Стиль 12» behind.
 * `view()` is the settings with the new style among the others; `settle()` puts it into the real list or takes it back out.
 */
export function holdQuickStyle(state,draft){
 const id=draft.id,own=style=>JSON.stringify(snapshotQuickStyle({novelai:{styles:[style]}},id)),start=own(draft);
 let added=false;
 const view=()=>added?state():{...state(),novelai:{...state().novelai,styles:[...state().novelai.styles,draft]}};
 const empty=()=>{const style=styleOf(view(),id);return Boolean(style)&&!style.picture&&!isFavorite(style)&&own(style)===start;};
 return {view,empty,added:()=>added,settle(force=false){
  const {styles,activeStyleId}=state().novelai;
  if(!added){if(force||!empty()){styles.push(draft);added=true;}}
  // The settings may hold a copy by now, so that one is taken. A style deleted elsewhere is not brought back.
  else if(!force&&empty()&&activeStyleId!==id){draft=styles.splice(styles.findIndex(style=>style.id===id),1)[0];added=false;}
 }};
}

/**
 * Draws the editor into `host`. `state()` gives the settings of the extension, `save()` keeps them,
 * `back()` returns to the list, `done()` closes the panel, `more(id)` opens the full editor, `resized()` asks to place the panel again.
 * `draft`: a new style from newQuickStyle(); it gets into the list with the first thing typed, and is turned on by its own button.
 * `picture`: what mountStylePictureBox needs to keep the picture of the style; without it there is no picture here.
 */
export function drawQuickStyleEditor(host,id,{state:real,save:keep,back,done,more,resized,picture=null,draft=null}){
 const make=(tag,className='',text='')=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
 const press=(text,className,action)=>{const node=make('button','menu_button '+className,text);node.type='button';node.addEventListener('click',action);return node;};
 const hold=draft?holdQuickStyle(real,draft):null,state=hold?hold.view:real,save=()=>{hold?.settle();keep();};
 const start=snapshotQuickStyle(state(),id);let repainted=false;
 const head=make('div','spi-quick-edit-head'),body=make('div','spi-quick-edit-body'),foot=make('div','spi-quick-edit-foot');
 // A press on an empty place keeps the keys here: Ctrl+V puts a picture.
 body.tabIndex=-1;
 const status=make('p','spi-quick-edit-status');status.setAttribute('role','status');
 const say=(text,wrong=false)=>{if(status.textContent!==text)status.textContent=text;status.toggleAttribute('data-wrong',wrong);};
 const usual=()=>hold&&state().novelai.activeStyleId!==id?(hold.added()?'Сохранён в списке. «Включить» — и следующая картинка будет в этом стиле.':'Впиши теги, и стиль появится в списке сам.'):'Сохраняется само. '+(state().novelai.activeStyleId===id?(id?'Этот стиль сейчас включён.':'Сейчас рисует без пресета.'):(state().novelai.activeStyleId?'Сейчас включён другой стиль.':'Сейчас рисует без пресета.'));

 const goBack=press('‹','spi-quick-edit-back',()=>back());goBack.title='К списку стилей';goBack.setAttribute('aria-label',goBack.title);
 const title=make('strong','',hold?'Новый стиль':id?'Правка стиля':'Без пресета');
 const undo=press('↺','spi-quick-edit-undo',()=>{
  if(!restoreQuickStyle(state(),id,start))return;
  save();fill();undo.hidden=true;say(hold&&!hold.added()?'Снова пусто, в списке этого стиля нет.':id?(repainted?'Название, теги и настройки снова прежние. Картинка осталась новой.':'Стиль снова такой, каким был до правки.'):'Настройки снова такие, какими были до правки.');goBack.focus({preventScroll:true});
 });
 undo.title=hold?'Очистить новый стиль':id?'Вернуть стиль, каким он был до правки':'Вернуть настройки, какими они были до правки';undo.setAttribute('aria-label',undo.title);undo.hidden=true;
 const star=id?press('','spi-star',()=>{
  const on=toggleFavorite(state().novelai.styles,id);
  if(on===null){say('Этот стиль уже удалён.',true);return;}
  save();paintStar(star,styleOf(state(),id));say(hold&&!hold.added()?usual():on?'В избранных: теперь первый во всех списках.':'Убран из избранных, стоит на своём месте.');
 }):null;
 if(star){star.innerHTML=STAR;paintStar(star,styleOf(state(),id));}
 head.append(goBack,title,undo,...(star?[star]:[]),hold?press('Включить','spi-quick-edit-done',use):press('Готово','spi-quick-edit-done',()=>done()));

 function use(){
  // Turned on with nothing in it, the style would only take the tags of the previous one away.
  if(hold.empty()){say('Пока пусто. Впиши теги или название.',true);value.focus();return;}
  if(!quickStyleExists(state(),id)){say('Этот стиль уже удалён.',true);return;}
  save();real().novelai.activeStyleId=id;keep();done();
 }
 const field=(label,control,wide=true)=>{
  const row=make('label','spi-quick-edit-field'+(wide?' spi-quick-edit-wide':''));
  row.append(make('span','',label),control);body.append(row);return control;
 };
 const area=(rows,placeholder)=>{const node=make('textarea');node.rows=rows;node.placeholder=placeholder;node.spellcheck=false;return node;};
 const choice=options=>{const node=make('select');for(const [value,label] of Object.entries(options)){const option=make('option','',label);option.value=value;node.append(option);}return node;};
 const line=mode=>{const node=make('input');node.type='text';node.autocomplete='off';if(mode)node.inputMode=mode;return node;};

 const face=id&&picture?mountStylePictureBox(document,{zones:[head,body,foot],place:box=>body.append(box)},{...picture,brief:true,sized:()=>resized(),
  styles:()=>state().novelai.styles,current:()=>styleOf(state(),id),change:(key,path)=>{if(path)hold?.settle(true);try{const kept=picture.change(key,path);if(kept!==false)repainted=true;return kept;}finally{if(hold){save();say(usual());}}}}):null;
 const from=hold?state().novelai.styles.find(style=>style.id===state().novelai.activeStyleId&&style.preset?.provider===draft.preset.provider)?.name:'';
 const provider=readQuickStyle(state(),id).provider,drawn=provider!=='universal',note=make('p','spi-quick-edit-note');
 const name=id?field('Название',line()):null;
 const value=id?field('Стиль: теги, художники',area(5,'Например: 0.5::artist:name::, soft warm light')):null;
 body.append(note);
 const negative=drawn?field('Негативный промпт',area(3,'bad anatomy, low quality, ...')):null;
 const fixed=make('small','','У Medium негатив и шаги задаёт сам NovelAI. Твои значения сохранены и вернутся с другой моделью.');
 negative?.parentElement.append(fixed);
 const model=drawn?field('Модель',choice(provider==='naistera'?NAISTERA_MODELS:NOVELAI_MODELS)):null;
 const aspect=field('Соотношение сторон',choice(ASPECT_POLICIES));
 const steps=drawn?field('Steps',line('numeric'),false):null;
 const cfg=drawn?field('CFG scale',line('decimal'),false):null;
 const saving=make('small','spi-quick-edit-wide','Включено «не тратить Anlas»: Steps сейчас всегда 23, а у моделей V4.5 — 28.');
 saving.hidden=true;body.append(saving);

 const medium=()=>drawn&&[MEDIUM_MODEL,'novelai-v5-medium'].includes(model.value);
 const lock=()=>{if(!drawn)return;const on=medium();negative.disabled=steps.disabled=on;fixed.hidden=!on;saving.hidden=on||provider!=='novelai'||state().novelai.proxyOn===true||!state().novelai.neverSpendAnlas;};
 function fill(){
  const now=readQuickStyle(state(),id),v=now.settings;
  if(name)name.value=now.name;
  if(value)value.value=now.value;
  note.hidden=!now.otherProvider&&!(hold&&drawn);
  note.textContent=now.otherProvider?'Настройки этого стиля сохранены для '+now.otherProvider+', а рисует '+NAMES[now.provider]+'. Если поменять что-то ниже, стиль запомнит настройки для '+NAMES[now.provider]+'.':hold&&drawn?'Модель, негатив и шаги взяты '+(from?'у стиля «'+from+'»':'из настроек без пресета')+'. Ниже их можно поменять.':'';
  aspect.value=v.aspectPolicy||'legacy';
  if(drawn){negative.value=v.negativePrompt||'';model.value=v.model;steps.value=v.steps??23;cfg.value=v.cfgScale??7;for(const node of [steps,cfg])node.removeAttribute('aria-invalid');}
  lock();resized();
 }
 const kept=()=>{save();undo.hidden=false;say(usual());};
 // A name rubbed out letter by letter would otherwise leave its first letter as the name.
 const text=()=>{if(writeQuickStyleText(state(),id,{name:name.value.trim()||start.name,value:value.value}))kept();else say('Этот стиль уже удалён.',true);};
 const change=(changes,control)=>{
  const wrong=writeQuickStyleSettings(state(),id,changes);
  if(control)control.toggleAttribute('aria-invalid',false);
  if(wrong){control?.setAttribute('aria-invalid','true');say(wrong,true);return;}
  note.hidden=true;kept();
 };
 name?.addEventListener('input',text);value?.addEventListener('input',text);
 negative?.addEventListener('input',()=>change({negativePrompt:negative.value}));
 model?.addEventListener('change',()=>{change({model:model.value});lock();resized();});
 aspect.addEventListener('change',()=>change({aspectPolicy:aspect.value}));
 steps?.addEventListener('input',()=>change({steps:steps.value.trim()===''?NaN:Number(steps.value)},steps));
 cfg?.addEventListener('input',()=>change({cfgScale:cfg.value},cfg));

 const all=press('Все настройки','spi-quick-edit-all',()=>{if(hold){hold.settle(true);keep();}more(id);});all.title='Открыть этот стиль в окне «Стили»';
 body.append(all);foot.append(status);
 host.replaceChildren(head,body,foot);
 // The keyboard of a phone takes half of the panel: the field that is typed in stays in sight.
 new ResizeObserver(()=>{
  const node=document.activeElement;if(!body.contains(node))return;
  const box=body.getBoundingClientRect(),own=node.getBoundingClientRect();
  if(own.top<box.top+26||own.height>box.height-36)body.scrollTop+=own.top-box.top-26;
  else if(own.bottom>box.bottom-10)body.scrollTop+=own.bottom-box.bottom+10;
 }).observe(body);
 say(usual());fill();face?.paint();
 return {
  // On a phone the keyboard would cover the panel before it is seen.
  focus:()=>{if(hold&&!window.matchMedia?.('(pointer:coarse)').matches){name.focus({preventScroll:true});name.select();}else goBack.focus({preventScroll:true});},
  alive:()=>quickStyleExists(state(),id),fresh:()=>Boolean(hold&&!hold.added()),refresh:()=>{face?.paint();if(star)paintStar(star,styleOf(state(),id));}};
}
