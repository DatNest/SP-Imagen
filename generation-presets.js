import {normalizeNovelAISettings,sanitizeStylePreset,resolveSnapshotCfg,normalizeAspectPolicy} from './novelai.js';
import {normalizeNaisteraSettings} from './naistera.js';
import {normalizeUniversalApiSettings} from './universal-api.js';

const directKeys=['model','mode','resolution','steps','cfgScale','cfgRescale','sampler','noiseSchedule','seed','skipCfgAboveSigma','negativePrompt','qualityPreset','ucPreset','aspectPolicy','complexity','transparentBackground'];
const proxyKeys=['model','steps','cfgScale','cfgRescale','sampler','negativePrompt','aspectPolicy'];
const providerOf=value=>['naistera','universal'].includes(value)?value:'novelai';
const publicFields=(provider,settings)=>provider==='universal'?{aspectPolicy:settings.aspectPolicy}:Object.fromEntries((provider==='naistera'?proxyKeys:directKeys).map(k=>[k,settings[k]]));
export const activeGenerationStyle=state=>state.novelai.styles.find(s=>s.id===state.novelai.activeStyleId)||null;
export function presetFromSettings(state,provider=state.imageProvider,overrides={}){
 provider=providerOf(provider);
 const source={...state[provider],...overrides};
 // Do not run full style normalization for every preset.
 delete source.styles;delete source.activeStyleId;
 const normalized=provider==='naistera'?normalizeNaisteraSettings(source):provider==='universal'?normalizeUniversalApiSettings(source):normalizeNovelAISettings(source);
 return {provider,settings:publicFields(provider,normalized)};
}
export function normalizeStylePresets(state){
 state.quickStyleSwitch=state.quickStyleSwitch!==false;
 state.novelai.styles=state.novelai.styles.map(style=>{
  const saved=sanitizeStylePreset(style.preset);
  return {...style,preset:saved?presetFromSettings(state,saved.provider,saved.settings):presetFromSettings(state)};
 });
 return state;
}
/**
 * One model for every style of the current connection, and for drawing without a style. Everything else in the styles stays.
 * Returns how many styles changed.
 */
export function setModelForAllStyles(state,model){
 const provider=providerOf(state.imageProvider);
 if(provider==='universal'||!model)return 0;
 let changed=0;
 state[provider]={...state[provider],model};
 state.novelai.styles=state.novelai.styles.map(style=>{
  if(!style.preset||providerOf(style.preset.provider)!==provider||style.preset.settings?.model===model)return style;
  changed++;
  return {...style,preset:{...style.preset,settings:{...style.preset.settings,model}}};
 });
 return changed;
}
export function resolveGenerationPreset(state,config,{reuseSnapshot=false,useActiveStyle=false}={}){
 const snapshot=reuseSnapshot&&!useActiveStyle?config?.spImagenDirect:null;
 const style=activeGenerationStyle(state);
 const selected=style?.preset;
 const provider=providerOf(state.imageProvider);
 const current=state?.[provider]||{};
 const captured=snapshot&&providerOf(snapshot.provider)===provider?snapshot.settings||{}:{};
 const styled=selected&&providerOf(selected.provider)===provider?selected.settings||{}:{};
 const override=snapshot?{...captured,...(provider==='novelai'?{mode:captured.mode||'anime',qualityPreset:captured.qualityPreset||'none',ucPreset:captured.ucPreset||'none',complexity:captured.complexity||'none',transparentBackground:captured.transparentBackground===true}:{})}:styled;
 const merged={...current,...resolveSnapshotCfg(current,override),apiKey:current?.apiKey||''};
 if(provider==='novelai'){
  // Neither a style nor an old picture chooses where the key goes.
  merged.endpoint=current.endpoint;merged.enabled=true;
  for(const key of ['proxyOn','proxyEndpoint','proxyKey','proxyRoute'])merged[key]=current[key];
  // Safety is global, never changed by a style or by historical image metadata.
  merged.neverSpendAnlas=current.neverSpendAnlas;
  delete merged.styles;delete merged.activeStyleId;
 }
 const settings=provider==='naistera'?normalizeNaisteraSettings(merged):provider==='universal'?normalizeUniversalApiSettings({...state?.universalApi,...override}):normalizeNovelAISettings(merged);
 return {provider,settings,snapshot};
}
/** How many people one picture may have: the answer of the director holds 16, NovelAI before V5 takes 6, also through NAISTERA. */
export const peopleLimit=state=>{
    const {provider,settings}=resolveGenerationPreset(state);
    return (provider==='novelai'&&!String(settings.model).startsWith('nai-diffusion-5-'))||(provider==='naistera'&&settings.model==='novelai-v4.5')?6:16;
};
/** The framing by name, a switch of the director window. `page`: comics and stories have one more switch. */
export const namesFrame=(state,page=false)=>state?.frameByDirector!==false&&(!page||state?.frameOnPages!==false);
// Every NAISTERA model is NovelAI too. Other services keep the clothes as the director wrote them.
export const fitsClothesToFrame=state=>providerOf(state?.imageProvider)!=='universal'&&state?.novelai?.fitClothes!==false;
export function publicGenerationSettings(provider,settings){
 return {...publicFields(provider,settings),...(provider==='novelai'?{neverSpendAnlas:settings.neverSpendAnlas}:{})};
}

const ROTATION_RATIOS=['2:3','3:2','1:1','9:16','16:9'];
export function selectPresetRatio(state,legacyRatio='auto',{advance=false}={}){
 const style=activeGenerationStyle(state),{settings}=resolveGenerationPreset(state);
 const policy=normalizeAspectPolicy(settings.aspectPolicy);
 if(policy==='legacy')return legacyRatio;
 if(policy!=='rotation')return policy;
 const id=style?.id||'base:'+ (style?.preset?.provider||state.imageProvider);
 const positions=state.ratioRotation??={};
 const current=Number.isSafeInteger(positions[id])&&positions[id]>=0?positions[id]%ROTATION_RATIOS.length:0;
 if(advance)positions[id]=(current+1)%ROTATION_RATIOS.length;
 return ROTATION_RATIOS[current];
}
