import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {presetSwitchBounds,normalizeSwitchPosition,resolveSwitchPosition,mountMovablePresetSwitch} from '../movable-preset-switch.js';

test('Normalized coordinates stay on screen after orientation and button-width changes',()=>{
 const landscape=presetSwitchBounds({x:0,y:0,width:900,height:400},{width:180,height:32});
 const p=normalizeSwitchPosition(9999,-300,landscape);
 assert.deepEqual(p,{x:1,y:0});
 const portrait=presetSwitchBounds({x:0,y:0,width:320,height:650},{width:125,height:32});
 assert.deepEqual(resolveSwitchPosition(p,portrait),{x:187,y:8});
 const shifted=presetSwitchBounds({x:10,y:100,width:300,height:180},{width:125,height:32});
 assert.deepEqual(resolveSwitchPosition(p,shifted),{x:177,y:108});
});

function fixture(){
 const element=()=>Object.assign(new EventTarget(),{style:{},dataset:{}});
 const root=element(),trigger=element(),list=element(),host=element();
 host.innerWidth=320;host.innerHeight=640;
 let stored=null,writes=0,closed=0,clicks=0;
 host.localStorage={getItem:()=>stored,setItem:(k,v)=>{stored=v;writes++;}};
 trigger.getBoundingClientRect=()=>({left:parseFloat(root.style.left)||0,top:parseFloat(root.style.top)||0,width:120,height:32});
 trigger.setPointerCapture=()=>{};trigger.hasPointerCapture=()=>false;
 const send=(type,values={})=>{const e=new Event(type,{cancelable:true});Object.assign(e,values);trigger.dispatchEvent(e);return e;};
 const drag=more=>mountMovablePresetSwitch(root,trigger,list,{host,onClose:()=>closed++,...more});
 return {root,trigger,list,host,send,drag,get stored(){return stored;},get writes(){return writes;},get closed(){return closed;}};
}
test('Tap is not a drag; touch drag saves once, does not select and survives remount',()=>{
 const f=fixture(),control=f.drag();
 const p={pointerId:1,button:0,isPrimary:true,clientX:200,clientY:200};
 f.send('pointerdown',p);f.send('pointerup',p);
 assert.equal(f.writes,0);assert.equal(f.send('click',{detail:1}).defaultPrevented,false);
 f.send('pointerdown',p);f.send('pointermove',{...p,clientX:20,clientY:500});
 f.send('pointerup',p);assert.equal(f.closed,1);assert.equal(f.writes,1);
 assert.equal(f.send('click',{detail:1}).defaultPrevented,true);
 assert.equal(f.send('click',{detail:0}).defaultPrevented,false);
 const left=f.root.style.left,top=f.root.style.top;
 assert.equal(f.root.dataset.menuAbove,'true');
 control.dispose();const remount=f.drag();
 assert.equal(f.root.style.left,left);assert.equal(f.root.style.top,top);
 f.host.innerWidth=240;f.host.dispatchEvent(new Event('resize'));
 assert.ok(parseFloat(f.root.style.left)<=112);
 remount.dispose();
});
test('Canceled drag restores the previous position without saving',()=>{
 const f=fixture(),control=f.drag(),left=f.root.style.left,top=f.root.style.top;
 const p={pointerId:1,button:0,isPrimary:true,clientX:200,clientY:200};
 f.send('pointerdown',p);f.send('pointermove',{...p,clientX:0,clientY:0});
 f.send('pointercancel',p);
 assert.equal(f.writes,0);assert.equal(f.root.style.left,left);assert.equal(f.root.style.top,top);
 control.dispose();
});
test('The button gets its caption before its place is measured',()=>{
 const source=readFileSync(new URL('../index.js',import.meta.url),'utf8'),mount=source.slice(source.indexOf('function mountStyleSwitch('));
 const painted=mount.indexOf('    paint();'),placed=mount.indexOf('mountMovablePresetSwitch(');
 assert.ok(painted>0&&painted<placed,'otherwise a long name hangs over the edge of the screen');
});
test('A lazy switch does not ask for sizes until it is told to',()=>{
 const f=fixture();let asked=0;const rect=f.trigger.getBoundingClientRect;f.trigger.getBoundingClientRect=()=>{asked++;return rect();};
 const control=f.drag({lazy:true,start:()=>({x:100,y:200})});
 assert.equal(asked,0);control.refresh();assert.equal(f.root.style.left,'100px');assert.equal(f.root.style.top,'200px');control.dispose();
});
test('A switch with its own place starts at its corner, keeps its own memory and follows a drag made in another window',()=>{
 const f=fixture(),store=new Map([['sp-imagen-quick-style-position-v1','{"x":0,"y":0}']]);
 f.host.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
 const control=f.drag({place:'wardrobe',start:size=>({x:300-size.width,y:600-size.height})});
 assert.equal(f.root.style.left,'180px');assert.equal(f.root.style.top,'568px');
 f.host.innerHeight=300;f.host.dispatchEvent(new Event('resize'));
 assert.equal(f.root.style.top,'260px','stays on the screen');
 f.host.innerHeight=640;
 store.set('sp-imagen-quick-style-position-v1-wardrobe','{"x":0,"y":0}');control.refresh();
 assert.equal(f.root.style.left,'8px');assert.equal(f.root.style.top,'8px');
 const p={pointerId:1,button:0,isPrimary:true,clientX:20,clientY:20};
 f.send('pointerdown',p);f.send('pointermove',{...p,clientX:900,clientY:20});f.send('pointerup',{...p,clientX:900,clientY:20});
 assert.equal(JSON.parse(store.get('sp-imagen-quick-style-position-v1-wardrobe')).x,1);
 assert.equal(store.get('sp-imagen-quick-style-position-v1'),'{"x":0,"y":0}');
 control.dispose();
});
test('A switch steps over the line of a job and returns to its place afterwards',()=>{
 const f=fixture();let line=null;
 const control=f.drag({start:()=>({x:100,y:500}),avoid:()=>line});
 assert.equal(f.root.style.top,'500px');
 line={left:0,right:360,top:510,bottom:560,height:50};control.refresh();
 assert.equal(f.root.style.top,510-8-f.trigger.getBoundingClientRect().height+'px');assert.equal(f.root.style.left,'100px');
 // Hidden, the line has no size: nothing to step over.
 line={left:0,right:0,top:0,bottom:0,height:0};control.refresh();assert.equal(f.root.style.top,'500px');
 line={left:0,right:360,top:100,bottom:150,height:50};control.refresh();assert.equal(f.root.style.top,'500px');
 control.dispose();
});
test('The button leaves the buttons of the title line alone',()=>{
 const line=free=>({left:0,right:320,top:0,bottom:56,height:56,free});
 const put=free=>{const f=fixture(),control=f.drag({start:()=>({x:200,y:10}),head:()=>line(free)}),at=[parseFloat(f.root.style.left),parseFloat(f.root.style.top)];control.dispose();return at;};
 assert.deepEqual(put({left:60,right:220}),[92,10],'into the gap after the title');
 assert.deepEqual(put({left:150,right:220}),[192,64],'under the line when the gap is too narrow');
 const f=fixture(),control=f.drag({start:()=>({x:200,y:300}),head:()=>line({left:60,right:220})});
 assert.equal(parseFloat(f.root.style.top),300);control.dispose();
});
