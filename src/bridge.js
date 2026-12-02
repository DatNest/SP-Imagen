import { BRIDGE_KEY } from '../phone-adapter.js';
export function bridge(){const api=globalThis[BRIDGE_KEY];if(!api)throw Error('SP Imagen ещё не загрузился. Перезагрузи SillyTavern.');return api;}
