import { bridge } from './bridge.js';
import { PHONE_MODEL } from '../phone-adapter.js';
export function validateSettings(settings){if(settings?.spiConnect!==true)throw Error('Выбери SP Imagen через кнопку подключения в SP Imagen.');if(!bridge().getSettings().apiKey)throw Error('Настрой художника в SP Imagen.');}
const provider={supportsReferences:()=>false,collectReferences:async()=>[],fetchModels:async()=>[PHONE_MODEL],generate:({prompt,style,options})=>bridge().generate(prompt,style,null,options)};
export const resolveActiveProvider=settings=>settings?.spiConnect===true?provider:null;
