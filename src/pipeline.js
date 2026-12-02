import { bridge } from './bridge.js';
export const generateImageWithRetry=(prompt,style,onStatus,options)=>bridge().generate(prompt,style,onStatus,options);
