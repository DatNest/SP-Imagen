/* SP Imagen: isolated, same-origin regex worker. */
(function wardrobeRegexWorker(){
 const regex=rule=>new RegExp(rule.pattern,[...new Set((rule.flags||'')+'g')].join(''));
 const group=(m,key)=>/^\d+$/.test(key)?m[Number(key)]:m.groups?.[key];
 function preserve(text,rules){
  const items=[];let tokenCode=0xe000;const occupied=text+rules.map(r=>r.label||'').join('');
  for(const r of rules)for(const m of text.matchAll(regex(r))){
   if(!m[0].length)continue;const content=r.group?group(m,r.group):m[0];if(content===undefined)throw Error('Не найдена группа исключения: '+r.group);
   const a=m.index,b=a+m[0].length;
   if(a===b||items.some(x=>a<x.b&&b>x.a))continue;
   while(tokenCode<=0xf8ff&&occupied.includes(String.fromCharCode(tokenCode)))tokenCode++;
   if(tokenCode>0xf8ff)throw Error('Не удалось зарезервировать маркер сохранения');
   items.push({a,b,content:String(content),label:r.label||'',token:String.fromCharCode(tokenCode++)});if(items.length>1000)throw Error('Слишком много извлечённых фрагментов');
  }
  items.sort((a,b)=>a.a-b.a);for(let i=items.length-1;i>=0;i--){const m=items[i];text=text.slice(0,m.a)+m.token+text.slice(m.b);}return {text,items};
 }
 function cleanup(text,rules){for(const r of rules)text=text.replace(regex(r),'');return text;}
 function wardrobe(text,rules){
  const pairs=[];
  for(const r of rules){const ranges=[];
   for(const m of text.matchAll(regex(r))){const name=group(m,r.nameGroup),outfit=group(m,r.outfitGroup);
    if(name===undefined||outfit===undefined)throw Error('В выражении нет указанных групп имени/одежды');
    if(String(name).trim()){pairs.push([String(name),String(outfit)]);ranges.push([m.index,m.index+m[0].length]);}
    if(pairs.length>1000)throw Error('Слишком много совпадений');
   }
   for(let i=ranges.length-1;i>=0;i--){const [a,b]=ranges[i];text=text.slice(0,a)+' '+text.slice(b);}
  }
  return {text,pairs};
 }
 
 // Bounded standard JS replacement. Matching runs off the chat thread.
 // Cap output before joining the chunks, including contextual substitutions.
 const MAX_REPLACE_TEXT=1000000;
 function substitute(replacement,match,captures,offset,input,groups){
  const parts=[];let size=0;
  const add=part=>{size+=part.length;if(size>MAX_REPLACE_TEXT)throw Error('Замена создаёт слишком большой текст.');parts.push(part);};
  for(let i=0;i<replacement.length;i++){
   const ch=replacement[i],next=replacement[i+1];
   if(ch!=='$'||next===undefined){add(ch);continue;}
   if(next==='$'){add('$');i++;continue;}
   if(next==='&'){add(match);i++;continue;}
   if(next==='`'){add(input.slice(0,offset));i++;continue;}
   if(next==="'"){add(input.slice(offset+match.length));i++;continue;}
   if(next==='<'&&groups!==undefined){
    const end=replacement.indexOf('>',i+2);
    if(end!==-1){add(groups[replacement.slice(i+2,end)]??'');i=end;continue;}
   }
   if(/[0-9]/.test(next)){
    const second=replacement[i+2];const pair=second!==undefined&&/[0-9]/.test(second)?Number(next+second):0;
    if(pair>0&&pair<=captures.length){add(captures[pair-1]??'');i+=2;continue;}
    const one=Number(next);if(one>0&&one<=captures.length){add(captures[one-1]??'');i++;continue;}
   }
   add('$');
  }
  return parts.join('');
 }
 function replaceText(text,rules){
  if(typeof text!=='string'||text.length>MAX_REPLACE_TEXT)throw Error('Текст слишком большой для замены.');
  if(!Array.isArray(rules)||rules.length>8)throw Error('Слишком много правил замены.');
  for(const r of rules){
   if(r.enabled===false)continue;
   if(typeof r.pattern!=='string'||!r.pattern.length||typeof r.replacement!=='string')throw Error('Некорректное правило замены.');
   let size=text.length;
   const bounded=(match,value)=>{size+=value.length-match.length;if(size>MAX_REPLACE_TEXT)throw Error('Замена создаёт слишком большой текст.');return value;};
   if(r.mode==='literal'){
    text=text.replaceAll(r.pattern,match=>bounded(match,r.replacement));
   }else if(r.mode==='regex'){
    const expression=new RegExp(r.pattern,r.flags);
    text=text.replace(expression,(match,...args)=>{
     const groups=typeof args.at(-1)==='object'?args.pop():undefined,input=args.pop(),offset=args.pop();
     return bounded(match,substitute(r.replacement,match,args,offset,input,groups));
    });
   }else throw Error('Неизвестный способ замены.');
  }
  return text;
 }
 self.onmessage=event=>{try{
  const {text,rule,operation}=event.data;let result;
  if(operation==='replace')result={text:replaceText(text,rule.rules||[])};
  else if(operation==='preserve')result=preserve(text,rule.rules);
  else if(operation==='process'){result=preserve(text,rule.exceptions||[]);result.text=cleanup(result.text,rule.patterns||[]);}
  else if(operation==='cleanup')result={text:cleanup(text,rule.rules||[rule]),pairs:[]};
  else result=wardrobe(text,rule.rules||[rule]);
  self.postMessage(result);
 }catch(e){self.postMessage({error:String(e?.message||e)});}};
 // Loaded: the time for the search starts now, not while a slow phone is still fetching this file.
 self.postMessage({spReady:true});
})();
