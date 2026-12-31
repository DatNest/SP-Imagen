/**
 * Square character icons for the shared library.
 * The cropped data URL belongs to the library record; no remote dependencies,
 * prompt injection, additional settings keys or separate storage are needed.
 * `draw`: the artist of the chat draws the picture; the work itself lives in the library window, so it goes on when this one is closed.
 */
import { openExplanation } from './onboarding.js';
import { waitingView } from './waiting-view.js';

export function openCharacterIconEditor(D, panel, {createDialog, initial='', restoreCandidate='', onSave, draw=null, drawFirst=false, onClosed=()=>{}}){
 let saving=false,image=null, imageObjectURL='', offsetX=0, offsetY=0, drag=null, drawn='', mode='', asPhoto=false, coming=null;
 const dialog=createDialog(D,panel,{title:'Иконка персонажа',marker:'data-character-icon',onClose:()=>{
  draw?.watch(null);if(draw&&mode==='draw')Object.assign(draw.state(),{fresh:false,error:''}); // seen: the card no longer calls
  D.removeEventListener('paste',onPaste,true);
  if(imageObjectURL)URL.revokeObjectURL(imageObjectURL);
  onClosed();
 }});
 const {el,button,clear,input}=dialog;
 el('p','Выбери изображение. Перетаскивай его, чтобы изменить кадр, и настрой масштаб.',dialog.body,'ness-note ness-character-icon-lead');
 const tabs=el('div',undefined,dialog.body,'ness-character-icon-tabs');
 const source=el('div',undefined,dialog.body,'ness-character-icon-source');
 const preview=el('div',undefined,dialog.body,'ness-character-icon-preview');
 const canvas=el('canvas',undefined,preview,'ness-character-icon-canvas');
 canvas.width=272;canvas.height=272;canvas.setAttribute('aria-label','Квадратная область обрезки');
 const zoomLabel=el('label',undefined,preview,'ness-character-icon-zoom');
 el('span','Масштаб',zoomLabel);
 const zoom=input('1','range');zoom.min='1';zoom.max='4';zoom.step='0.02';zoom.value='1';zoomLabel.appendChild(zoom);
 const cropHelp=button('?',preview,()=>openExplanation('Масштаб и обрезка','Перемещай картинку внутри квадрата пальцем или мышью, а масштаб регулируй ползунком. Сохраняется выбранный квадратный кадр. Изображение можно загрузить файлом, вставить из буфера или по прямой ссылке; для внешней ссылки нужен доступ CORS.'),'quiet ness-character-icon-help');
 cropHelp.title='Помощь по обрезке';cropHelp.setAttribute('aria-label','Помощь по обрезке и масштабу');
 // The square cuts the picture: the whole one opens over the window and goes to the device of the player.
 const whole=el('div',undefined,preview,'ness-character-icon-whole');whole.hidden=true;canvas.after(whole);
 const wholeButton=(text,name,action)=>{const node=button(text,whole,action);node.dataset.act=name;return node;};
 const wide=wholeButton('На весь экран','portrait-open',()=>draw.open(wide,drawn));
 const save=wholeButton('Скачать','portrait-save',async()=>{
  if(save.disabled)return;save.disabled=true;status('');
  try{await draw.save(drawn);}catch(e){status('Не удалось скачать: '+String(e?.message||e));}finally{save.disabled=false;}
 });
 // The icon is small; the drawn picture itself may stay in the card as its photo.
 const keep=el('label',undefined,preview,'ness-character-icon-keep'),keepBox=el('input',undefined,keep),keepText=el('span',undefined,keep);keepBox.type='checkbox';keep.hidden=true;
 keepBox.onchange=()=>{asPhoto=keepBox.checked;};
 if(restoreCandidate&&!initial){
  const restore=button('↶ Восстановить иконку из предыдущей копии',dialog.body,()=>load(restoreCandidate),'quiet');
  restore.title='Восстановление только по нажатию; исходные данные не меняются до сохранения.';
 }
 const message=el('p','',dialog.body,'ness-note ness-character-icon-status');message.setAttribute('role','status');
 const status=text=>message.textContent=text;
 function paint(canvasTarget=canvas){
  if(!image)return;
  const ctx=canvasTarget.getContext('2d');if(!ctx)return;
  const size=canvasTarget.width;
  const scale=Math.max(size/image.naturalWidth,size/image.naturalHeight)*Number(zoom.value);
  const w=image.naturalWidth*scale,h=image.naturalHeight*scale,k=size/canvas.width;
  const x=Math.max(-(w-size)/2,Math.min((w-size)/2,offsetX*k));
  const y=Math.max(-(h-size)/2,Math.min((h-size)/2,offsetY*k));
  ctx.clearRect(0,0,size,size);
  ctx.drawImage(image,(size-w)/2+x,(size-h)/2+y,w,h);
 }
 function load(url,objectURL=false,fromArtist=false){
  drawn=fromArtist?url:'';whole.hidden=!drawn;keep.hidden=!drawn||!draw?.keepPhoto;
  if(!keep.hidden){keepBox.checked=asPhoto;keepText.textContent=draw.hasPhoto()?'Поставить большой портрет вместо фото персонажа':'Сохранить и большой портрет, в «Фото персонажа»';}
  if(imageObjectURL){URL.revokeObjectURL(imageObjectURL);imageObjectURL='';}
  if(objectURL)imageObjectURL=url;
  image=null;preview.hidden=true;status('Загружаю изображение…');
  const next=coming=new Image();next.crossOrigin='anonymous';
  next.onload=()=>{
   if(dialog.closed||coming!==next)return; // another picture was asked for meanwhile
   if(!next.naturalWidth||!next.naturalHeight||next.naturalWidth*next.naturalHeight>48000000){status('Слишком большое или повреждённое изображение.');return;}
   image=next;offsetX=0;offsetY=0;zoom.value='1';preview.hidden=false;paint();status('');
  };
  next.onerror=()=>coming===next&&status('Не удалось загрузить изображение. Для внешних ссылок сервер должен разрешать CORS.');
  next.src=url;
 }
 function useFile(file){
  if(!file)return;
  if(!/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type)||file.size>12*1024*1024){status('Нужен PNG, JPG, WebP, GIF или AVIF размером до 12 МБ.');return;}
  load(URL.createObjectURL(file),true);
 }
 const shapes={
  draw:['m4 20 1.200-4.600L15.800 4.800a1.700 1.700 0 0 1 2.400 0l1 1a1.700 1.700 0 0 1 0 2.400L8.600 18.800z','m13.500 7 3.500 3.500','M18 15.500v5','M15.500 18h5'],
  file:['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z','M14 2v6h6','M12 18v-7','m-3 3 3-3 3 3'],
  paste:['M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2','M9 2h6v4H9z','M12 10v8','m-3-3 3 3 3-3'],
  link:['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71','M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71']
 };
 function icon(key,target){
  const svg=D.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('aria-hidden','true');
  for(const d of shapes[key]){const path=D.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.appendChild(path);}
  target.appendChild(svg);
 }
 async function paste(){
  try{
   if(!navigator.clipboard?.read)throw Error('Буфер обмена недоступен в браузере.');
   const items=await navigator.clipboard.read();
   for(const item of items){const type=item.types.find(t=>/^image\/(png|jpeg|webp|gif|avif)$/i.test(t));if(type){useFile(await item.getType(type));return;}}
   status('В буфере обмена нет изображения.');
  }catch(e){status('Не удалось вставить: '+e.message+'. Попробуй Ctrl+V.');}
 }
 // «Нарисовать» ------------------------------------------------------------
 let drawView=null;
 const pick=src=>{load(src,false,true);renderDraw();};
 function renderDraw(){
  if(mode!=='draw'||dialog.closed)return;
  const now=draw.state(),job=now.job;
  if(job&&drawView?.job===job){drawView.wait.set(job.text);return;}
  const typing=D.activeElement===drawView?.wish,at=typing?drawView.wish.selectionStart:0;
  clear(source);drawView={job,wait:null,wish:null};
  const box=el('div',undefined,source,'ness-portrait');
  if(job){
   const wait=waitingView(D,{kind:'sketch-makeup',text:job.text,since:job.since});drawView.wait=wait;box.appendChild(wait.node);
   button('Остановить',box,()=>draw.stop(),'quiet');
   el('p','Это окошко можно закрыть: портрет дорисуется и подождёт здесь, пока открыта библиотека.',box,'ness-note');
  }else{
   const crops=el('div',undefined,box,'ness-portrait-crops');crops.setAttribute('role','group');crops.setAttribute('aria-label','Какие теги взять из карточки');
   for(const [key,title,why] of [['face','Лицо','теги «Только лицо»'],['head','Голова','теги «Голова целиком»']]){
    const node=button('',crops,()=>{now.angle=key;for(const other of crops.children)other.setAttribute('aria-pressed',String(other===node));},'quiet');
    el('b',title,node);el('small',why,node);node.setAttribute('aria-pressed',String(now.angle===key));
   }
   const label=el('label',undefined,box,'ness-portrait-wish');el('span','Пожелание, если есть',label);
   const wish=el('textarea',undefined,label,'ness-input');wish.rows=2;wish.placeholder='Например: лёгкая улыбка, ночной город';wish.value=now.wish;wish.oninput=()=>{now.wish=wish.value;};drawView.wish=wish;
   if(typing){wish.focus({preventScroll:true});wish.setSelectionRange(at,at);}
   const go=button(now.list.length?'Нарисовать ещё':'Нарисовать портрет',box,()=>{try{status('');draw.start();}catch(e){now.error=String(e?.message||e);renderDraw();}},'primary');go.dataset.act='draw-portrait';
   const about=draw.about();el('p','Рисует '+about.artist+(about.style?', стиль «'+about.style+'»':'')+'. Внешность берётся из этой карточки.',box,'ness-note');
   if(now.error){const node=el('p',now.error,box,'ness-note ness-portrait-error');node.setAttribute('role','alert');}
  }
  if(now.list.length>1||now.list.length&&!drawn){
   const row=el('div',undefined,box,'ness-portrait-drawn');row.setAttribute('role','group');row.setAttribute('aria-label','Нарисованные портреты');
   now.list.forEach((src,index)=>{const node=button('',row,()=>pick(src),'quiet'),img=el('img',undefined,node);img.alt='';img.src=src;node.setAttribute('aria-label','Портрет '+(index+1)+' из '+now.list.length);node.setAttribute('aria-pressed',String(src===drawn));});
  }
 }
 draw?.watch(fresh=>{if(dialog.closed)return;if(fresh&&mode==='draw'){pick(fresh);preview.scrollIntoView?.({block:'nearest'});}else{if(fresh)status('Портрет готов, он во вкладке «Нарисовать».');renderDraw();}});

 const tabButtons={};
 function selectTab(next){
  mode=next;drawView=null;clear(source);source.classList.toggle('is-draw',mode==='draw');
  for(const [key,node] of Object.entries(tabButtons))node.setAttribute('aria-pressed',String(key===mode));
  if(mode==='draw'){
   const {list,fresh}=draw.state();
   if(list.length&&!drawn&&!image&&(fresh||!initial))load(list.at(-1),false,true);
   renderDraw();
  }else if(mode==='file'){
   const file=input('','file');file.hidden=true;file.accept='image/png,image/jpeg,image/webp,image/gif,image/avif';source.appendChild(file);
   button('Выбрать файл',source,()=>file.click(),'primary');
   file.onchange=()=>useFile(file.files?.[0]);
  }else if(mode==='paste'){
   button('Вставить из буфера обмена',source,paste,'primary');
   el('p','Можно также нажать Ctrl+V в этом окне.',source,'ness-note');
  }else{
   const url=input('','url');url.placeholder='https://example.com/image.png';
   url.setAttribute('aria-label','Прямая ссылка на изображение');source.appendChild(url);
   const apply=()=>{try{const parsed=new URL(url.value);if(!['http:','https:'].includes(parsed.protocol))throw Error('Нужна ссылка http(s).');load(parsed.href);}catch(e){status('Некорректная ссылка: '+e.message);}};
   button('Вставить ссылку',source,apply,'primary');
   url.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply();}};
  }
 }
 for(const [key,label,short] of [...(draw?[['draw','Нарисовать портрет','Нарисовать']]:[]),['file','Импорт файла','Файл'],['paste','Вставить из буфера','Вставить'],['link','Прямая ссылка','Ссылка']]){
  const tab=button('',tabs,()=>selectTab(key),'quiet ness-character-icon-tab');
  tab.setAttribute('aria-label',label);tab.title=label;tabButtons[key]=tab;icon(key,tab);el('small',short,tab);
 }
 function onPaste(e){
  if(dialog.closed||!dialog.box.contains(D.activeElement))return;
  const file=[...(e.clipboardData?.files||[])].find(item=>item.type.startsWith('image/'));
  if(file){e.preventDefault();useFile(file);}
 }
 D.addEventListener('paste',onPaste,true);
 canvas.onpointerdown=e=>{if(!image)return;e.preventDefault();drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:offsetX,dy:offsetY};canvas.setPointerCapture?.(e.pointerId);};
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const bounds=canvas.getBoundingClientRect(),factor=bounds.width?canvas.width/bounds.width:1;
  offsetX=drag.dx+(e.clientX-drag.x)*factor;offsetY=drag.dy+(e.clientY-drag.y)*factor;
  paint();
 };
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
 zoom.oninput=()=>paint();
 button('Удалить иконку',dialog.actions,async()=>{
  if(saving)return;
  saving=true;
  try{await onSave('');dialog.finish();}
  catch(e){status('Не удалось сохранить иконку: '+String(e?.message||e));}
  finally{saving=false;}
 },'quiet');
 button('Сохранить иконку',dialog.actions,async()=>{
  if(saving)return;
  if(!image){status('Сначала загрузи изображение.');return;}
  try{
   let data='';
   for(const [size,quality] of [[224,.82],[192,.7],[160,.58]]){
    const target=D.createElement('canvas');target.width=size;target.height=size;paint(target);
    data=target.toDataURL('image/webp',quality);
    // Safari gives a PNG for WebP and forgets the quality: then a JPEG, on white for a picture with transparent places.
    if(!data.startsWith('data:image/webp')&&data.length>120000){const flat=D.createElement('canvas');flat.width=flat.height=size;const ctx=flat.getContext('2d');if(ctx){ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.drawImage(target,0,0);data=flat.toDataURL('image/jpeg',quality);}}
    if(data.length<=120000)break;
   }
   if(data.length>120000)throw Error('Слишком большая иконка.');
   saving=true;
   const big=drawn&&asPhoto&&draw?.keepPhoto?drawn:'';
   await onSave(data);dialog.finish();
   if(big)draw.keepPhoto(big);
  }catch(e){status('Не удалось сохранить: '+e.message);}
  finally{saving=false;}
 },'primary');
 preview.hidden=true;
 const work=draw?.state();
 if(initial&&!work?.fresh)load(initial);
 selectTab(draw&&(drawFirst||work.job||work.fresh||draw.ready())?'draw':'file');
}