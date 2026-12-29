import { shortenHudMessages } from './hud-summary.js';
import { unspaced } from './spacer.js';
import { directTextOrigin, requireTrustedDirectEndpoint, credentialRequestOptions, hideSecrets, httpHint } from './security-network.js';

export function defaultTextApiSettings() {
    return { mode: 'st', profileId: '', endpoint: '', approvedOrigin: '', apiKey: '', model: '', temperature: 0.2, stTemperature: null, topP: null, frequencyPenalty: null, presencePenalty: null, maxTokens: 16000, waitMinutes: 3, streaming: false, jsonMode: false, jailbreak: false, jailbreakText: '', jailbreakWardrobe: false, reasoningMode: 'inherit', reasoningProtocol: 'auto', reasoningEffort: 'medium', reasoningBudget: 4096 };
}

/** Any whole number the player has chosen: the extension has no ceiling of its own. */
export const isTokenLimit = value => String(value ?? '').trim() !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 1;

/** Minutes to wait for an answer: any number above zero, fractions too. null means as long as it takes. */
export const isWait = value => String(value ?? '').trim() !== '' && Number.isFinite(Number(value)) && Number(value) > 0;
// A browser timer cannot be longer and would fire at once: such a wait has no end.
const LONGEST_TIMER = 2 ** 31 - 1;

/** The only deadline of a request to the text model. Stopping by hand works at once, even if the connection does not listen. */
async function withinWait(settings, signal, run) {
    signal?.throwIfAborted();
    const controller = new AbortController(), wait = settings.waitMinutes === null ? Infinity : settings.waitMinutes * 60000;
    let timer, stop;
    const ended = new Promise((_, reject) => {
        const end = reason => { controller.abort(reason); reject(reason); };
        stop = () => end(signal.reason);
        signal?.addEventListener('abort', stop, { once: true });
        if (wait <= LONGEST_TIMER) timer = setTimeout(() => end(Object.assign(new Error('Модель не ответила за ' + String(settings.waitMinutes).replace('.', ',') + ' мин. Запрос отменён. Ждать дольше: SP Imagen → Режиссёр → «Ждать ответ, минут».'), { code: 'SP_IMAGEN_WAIT' })), wait);
    });
    try { return await Promise.race([run(controller.signal), ended]); }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
}

// An answer that ran into the limit is still used, but the player is told where the limit lives.
let tellCut = null;
export const onCutAnswer = handler => { tellCut = handler; };
const wasCut = data => /^(?:length|max_tokens|max_output_tokens|model_length)$/i.test(String(data?.choices?.[0]?.finish_reason ?? data?.stop_reason ?? data?.candidates?.[0]?.finishReason ?? ''));
const limitPlace = settings => settings.limitPlace || 'SP Imagen → Режиссёр → «Токенов на ответ»';
let cutAt = 0;
/** Has an answer been cut since that moment? Then a broken form is the fault of the limit, not of the model. */
export const answerWasCut = since => cutAt >= since;
function reportCut(settings) {
    cutAt = Date.now();
    const text = 'Ответ модели оборвался: закончился лимит, ' + settings.maxTokens + ' токенов. Увеличить: ' + limitPlace(settings) + '.';
    console.warn('[SP Imagen] ' + text);
    try { tellCut?.(text); } catch { /* the answer matters more than the message */ }
}
const spentError = settings => new Error('Модель потратила весь лимит, ' + settings.maxTokens + ' токенов, а до ответа не дошла. Увеличить: ' + limitPlace(settings) + '.');

// Optional numeric overrides: blank is inherited, not zero.
export const TEXT_SAMPLING_FIELDS = Object.freeze({
    stTemperature: {min:0,max:2,step:0.01,label:'Temperature'},
    topP: {min:0,max:1,step:0.01,label:'Top P'},
    frequencyPenalty: {min:-2,max:2,step:0.01,label:'Frequency penalty'},
    presencePenalty: {min:-2,max:2,step:0.01,label:'Presence penalty'},
});
function optionalSamplingNumber(value,limits) {
    if (value === null || value === undefined || typeof value === 'string' && !value.trim()) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const n=Number(value);
    return Number.isFinite(n) && n>=limits.min && n<=limits.max ? n : null;
}
export function normalizeTextApiSettings(value) {
    const input = value && typeof value === 'object' ? value : {};
    const settings = { ...defaultTextApiSettings(), ...input };
    settings.mode = settings.mode === 'direct' ? 'direct' : 'st';
    settings.profileId = String(settings.profileId || '');
    settings.endpoint = String(settings.endpoint || '').trim().replace(/\/+$/, '');
    settings.apiKey = String(settings.apiKey || '').trim();
    settings.approvedOrigin = String(settings.approvedOrigin || '').trim();
    settings.model = String(settings.model || '').trim();
    settings.temperature = Number(settings.temperature);
    for (const [field,limits] of Object.entries(TEXT_SAMPLING_FIELDS)) settings[field]=optionalSamplingNumber(settings[field],limits);
    if (!Number.isFinite(settings.temperature) || settings.temperature < 0 || settings.temperature > 2) settings.temperature = 0.2;
    settings.maxTokens = isTokenLimit(settings.maxTokens) ? Number(settings.maxTokens) : 16000;
    settings.waitMinutes = settings.waitMinutes === null ? null : isWait(settings.waitMinutes) ? Number(settings.waitMinutes) : 3;
    settings.streaming = settings.streaming === true;
    settings.jsonMode = settings.jsonMode === true;
    settings.jailbreak = settings.jailbreak === true;
    settings.jailbreakText = String(settings.jailbreakText || '');
    // The wardrobe and the vanity get the same text only when the player asks for it.
    settings.jailbreakWardrobe = settings.jailbreakWardrobe === true;
    if (!['inherit','off','effort','budget'].includes(settings.reasoningMode)) settings.reasoningMode = 'inherit';
    if (!['auto','openrouter','openai','none'].includes(settings.reasoningProtocol)) settings.reasoningProtocol = 'auto';
    if (!['minimal','low','medium','high','xhigh'].includes(settings.reasoningEffort)) settings.reasoningEffort = 'medium';
    settings.reasoningBudget = isTokenLimit(settings.reasoningBudget) ? Number(settings.reasoningBudget) : 4096;
    return settings;
}

let connectionServicePromise;
async function connectionService(context) {
    if (context?.ConnectionManagerRequestService) return context.ConnectionManagerRequestService;
    if (!connectionServicePromise) connectionServicePromise = import('../../shared.js').then(module => module.ConnectionManagerRequestService || null).catch(() => null);
    return await connectionServicePromise;
}

export async function listSillyTavernProfiles(context) {
    const service = await connectionService(context);
    const source = await Promise.resolve(service?.getSupportedProfiles?.() || context?.extensionSettings?.connectionManager?.profiles || []);
    return (Array.isArray(source) ? source : []).map(profile => typeof profile === 'string'
        ? { id: profile, name: profile }
        : { id: String(profile?.id || ''), name: String(profile?.name || profile?.id || 'Профиль') }).filter(profile => profile.id);
}

// Provider-specific reasoning transport. Never silently send an OpenRouter
// object to OpenAI or pretend unsupported models accept adjustable thinking.
export function reasoningProtocolFor(settings, profile = null) {
    if (settings.reasoningProtocol !== 'auto') return settings.reasoningProtocol;
    const api=String(profile?.api||'').toLowerCase();
    const origin=String(profile?.['api-url']||settings.endpoint||'');
    let host='';
    try{host=new URL(origin).hostname.toLowerCase();}catch{}
    if(api.includes('openrouter')||host==='openrouter.ai'||host.endsWith('.openrouter.ai'))return 'openrouter';
    if(api==='openai'||host==='api.openai.com')return 'openai';
    return 'none';
}

export function reasoningRequestOptions(settings, profile = null, forST = false) {
    const mode = settings.reasoningMode;
    if (mode === 'inherit') return {};
    const protocol = reasoningProtocolFor(settings,profile);
    if (protocol === 'none') throw new Error('У выбранного подключения неизвестный формат reasoning. Выбери OpenRouter/OpenAI вручную или «Как в профиле».');
    if (mode === 'budget' && (protocol !== 'openrouter' || forST))
        throw new Error('Лимит токенов reasoning поддержан только для прямого OpenRouter API. В профиле ST используй уровень или его собственные настройки.');
    if (protocol === 'openrouter') {
        if (forST) return {reasoning_effort: mode === 'off' ? 'none' : settings.reasoningEffort};
        if (mode === 'off') return {reasoning:{enabled:false}};
        if (mode === 'budget') return {reasoning:{max_tokens:settings.reasoningBudget}};
        return {reasoning:{effort:settings.reasoningEffort}};
    }
    if (mode === 'budget') throw new Error('OpenAI Chat Completions не поддерживает ручной reasoning budget в этом формате. Используй усилие.');
    // OpenAI's support for "none" and xhigh depends on model version.
    // Pass exact requested effort: the API can reject unsupported values explicitly.
    const effort=mode === 'off' ? 'none' : settings.reasoningEffort;
    // For OpenAI reasoning chat models the output ceiling is max_completion_tokens.
    // ST forwards request overrides to its chat-completion backend.
    return forST
        ? {reasoning_effort:effort,max_tokens:undefined,max_completion_tokens:settings.maxTokens}
        : {reasoning_effort:effort};
}

function withManualJailbreak(settings,messages) {
    if (!settings.jailbreak) return messages;
    const extra=settings.jailbreakText.trim();
    if (!extra) throw new Error('Jailbreak включён, но его текст пуст. Введи инструкцию либо выключи галочку.');
    const list=messages.slice();
    const position=list[0]?.role==='system'?1:0;
    list.splice(position,0,{role:'system',content:extra});
    return list;
}

async function collectSillyTavernStream(response) {
    if (typeof response !== 'function') throw new Error('SillyTavern не предоставила потоковый ответ. Отключи Streaming для этого профиля.');
    let text='';
    for await (const chunk of response()) {
        if(typeof chunk?.text==='string') text=chunk.text; // ST sends cumulative text
    }
    if(!text.trim()) throw new Error('Поток завершился без итогового текста режиссёра.');
    return text.trim();
}

// Send only explicit per-request overrides. The ST service merges them last,
// after loading the connection profile's preset, without switching the RP chat.
export function samplingRequestOptions(settings, profileKind = '') {
    const s=normalizeTextApiSettings(settings), result={};
    // Keep the existing direct-API reasoning compatibility rule.
    if(s.mode==='direct' && s.reasoningMode!=='inherit')return result;
    const temp=s.mode==='st'?s.stTemperature:s.temperature;
    if(temp!==null)result.temperature=temp;
    if(s.topP!==null)result.top_p=s.topP;
    // OpenAI-style penalties are not interchangeable with textgen rep_pen.
    if(s.mode==='direct'||profileKind==='openai'){
        if(s.frequencyPenalty!==null)result.frequency_penalty=s.frequencyPenalty;
        if(s.presencePenalty!==null)result.presence_penalty=s.presencePenalty;
    }
    return result;
}
async function generateWithSillyTavernProfile(context, settings, messages, signal) {
    if (!settings.profileId) throw new Error('Режиссёр не подключён. Открой SP Imagen → Режиссёр и выбери профиль SillyTavern или впиши свой API.');
    const service = await connectionService(context);
    if (!service?.sendRequest) throw new Error('Менеджер профилей SillyTavern недоступен. Выбери «Прямой API».');
    const profile=service.getProfile?.(settings.profileId);
    // Profile managers preserve their native instruct formatting for text completions.
    // Model-specific overrides are supported only for chat completion profiles.
    const selectedApi=profile&&service.validateProfile?.(profile);
    if(settings.reasoningMode!=='inherit'&&selectedApi?.selected!=='openai')
        throw new Error('Ручное reasoning через профиль ST поддержано только для Chat Completion. Выбери «Как в профиле» или прямой API.');
    const overrides={...samplingRequestOptions(settings,selectedApi?.selected),...reasoningRequestOptions(settings,profile,true)};
    // Presets of SillyTavern let OpenRouter drop the middle of a long request without a word. The text goes whole, or the service says it is too long.
    if(selectedApi?.source==='openrouter')overrides.middleout='off';
    // The whole answer says whether it was cut; SillyTavern itself takes the text out of it.
    const whole = !settings.streaming && selectedApi?.selected==='openai' && typeof context?.extractMessageFromData==='function';
    const response = await service.sendRequest(settings.profileId, withManualJailbreak(settings,messages), settings.maxTokens, {
        stream:settings.streaming, signal, extractData: !whole, includePreset: true, includeInstruct: true,
    },overrides);
    if(settings.streaming)return await collectSillyTavernStream(response);
    const content = typeof response === 'string' ? response : whole ? context.extractMessageFromData(response,'openai') : response?.content ?? response?.text;
    if (whole && wasCut(response)) {
        if (typeof content !== 'string' || !content.trim()) throw spentError(settings);
        reportCut(settings);
    }
    if (typeof content !== 'string' || !content.trim()) throw new Error('Профиль SillyTavern вернул пустой ответ.');
    return content.trim();
}

function chatUrl(endpoint) {
    if (/\/chat\/completions$/i.test(endpoint)) return endpoint;
    return `${endpoint}/chat/completions`;
}

function modelsUrl(endpoint) {
    try {
        const url = new URL(chatUrl(endpoint));
        url.pathname = url.pathname.replace(/\/chat\/completions$/i, '/models');
        return url.href;
    } catch { return `${endpoint}/models`; }
}

async function fetchWithTimeout(url, options, timeoutMs, outerSignal) {
    const controller = new AbortController();
    const abort = () => controller.abort(outerSignal?.reason);
    if (outerSignal?.aborted) abort();
    else outerSignal?.addEventListener('abort', abort, { once: true });
    const timer = timeoutMs === null ? undefined : setTimeout(() => controller.abort(), timeoutMs);
    try { return await fetch(url, credentialRequestOptions({ ...options, signal: timeoutMs === null ? outerSignal : controller.signal })); } // the player's signal also stops the text of an answer that has begun
    catch (error) {
        if (controller.signal.aborted && !outerSignal?.aborted) throw new Error('Текстовый API не ответил вовремя.');
        if (outerSignal?.aborted) throw error;
        if (error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(String(error?.message || error))) {
            let host = 'текстовому API';
            try { host = new URL(url).origin; } catch {}
            throw new Error('Сервер режиссёра не ответил (' + host + '). Проверь адрес и интернет. Если всё верно, значит, этот сервис не пускает запросы из браузера (CORS): подключи его через профиль SillyTavern.', { cause: error });
        }
        throw error;
    } finally { clearTimeout(timer); outerSignal?.removeEventListener('abort', abort); }
}

function validate(settings) {
    if (!settings.endpoint) throw new Error('Укажи endpoint текстового API.');
    if (!settings.apiKey) throw new Error('Укажи API-ключ текстовой модели.');
    if (!settings.model) throw new Error('Укажи модель текстового API.');
    requireTrustedDirectEndpoint(settings.endpoint, settings.approvedOrigin);
}

async function collectDirectStream(response, settings) {
    if (!response.body?.getReader) throw new Error('Текстовый API не вернул поток SSE. Отключи Streaming.');
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let buffer='',result='',wasDone=false,cut=false;
    const consume=packet=>{
        for(const line of packet.split(/\r?\n/)){
            if(!line.startsWith('data:'))continue;
            const payload=line.slice(5).trim();
            if(payload==='[DONE]'){wasDone=true;continue;}
            if(!payload)continue;
            let data;
            try{data=JSON.parse(payload)}catch{throw new Error('Провайдер вернул повреждённый SSE-фрагмент.');}
            if(data?.error)throw new Error('Ошибка текстового API при streaming: '+hideSecrets(typeof data.error==='string'?data.error:data.error.message||'ошибка без описания',{keys:[settings.apiKey]}));
            if(wasCut(data))cut=true;
            const delta=data?.choices?.[0]?.delta?.content;
            if(typeof delta==='string')result+=delta;
            else if(Array.isArray(delta)){
                for(const p of delta)if(typeof p?.text==='string')result+=p.text;
            } else if(typeof data?.choices?.[0]?.text==='string')result+=data.choices[0].text;
        }
    };
    try{
        while(!wasDone){
            const next=await reader.read();
            buffer+=decoder.decode(next.value||new Uint8Array(),{stream:!next.done}).replace(/\r\n/g,'\n');
            let split;
            while((split=buffer.indexOf('\n\n'))!==-1){
                const packet=buffer.slice(0,split);buffer=buffer.slice(split+2);
                consume(packet);
            }
            if(next.done)break;
        }
        if(!wasDone&&buffer.trim())consume(buffer);
    }finally{try{await reader.cancel()}catch{}reader.releaseLock?.();}
    if(cut&&!result.trim())throw spentError(settings);
    if(cut)reportCut(settings);
    if(!result.trim())throw new Error('Streaming завершился без итогового текста. Возможно, модель потратила лимит на reasoning.');
    return result.trim();
}

export async function generateTextCompletion(input, messages, signal, context = globalThis.SillyTavern?.getContext?.()) {
    const settings = normalizeTextApiSettings(input);
    const answer = await withinWait(settings, signal, async stop => settings.mode === 'st' ? await generateWithSillyTavernProfile(context, settings, messages, stop) : await generateDirectly(settings, messages, stop, context));
    // The jailbreak may make the model write "$$" instead of the spaces in its answer too. The request stays as it was,
    // only the answer is read with plain spaces: otherwise the chosen mood, and with it the rating, did not match anything.
    return typeof answer === 'string' ? unspaced(answer) : answer;
}

async function generateDirectly(settings, messages, signal, context) {
    validate(settings);
    const options={...samplingRequestOptions(settings),...reasoningRequestOptions(settings)};
    // A direct request never passes TavernOS HUD, which shortens its own blocks in the others.
    const payload={model:settings.model,messages:withManualJailbreak(settings,shortenHudMessages(messages,context)),
        stream:settings.streaming,...options};
    if(settings.reasoningMode!=='inherit'&&reasoningProtocolFor(settings)==='openai')
        payload.max_completion_tokens=settings.maxTokens;
    else payload.max_tokens=settings.maxTokens;
    // OpenRouter must not drop the middle of a long request by itself.
    if(/(?:^|\.)openrouter\.ai$/i.test(new URL(settings.endpoint).hostname))payload.transforms=[];
    // Explicit opt-in for compatible direct Chat Completions endpoints only.
    if(settings.jsonMode&&messages.some(m=>m.role==='system'&&String(m.content).includes('sp-imagen-slots-v1')))payload.response_format={type:'json_object'};
    const url=chatUrl(settings.endpoint);
    requireTrustedDirectEndpoint(settings.endpoint, settings.approvedOrigin);
    const optionsFetch={
        method:'POST',
        headers:{Authorization:`Bearer ${settings.apiKey}`,'Content-Type':'application/json',Accept:settings.streaming?'text/event-stream':'application/json'},
        body:JSON.stringify(payload)
    };
    if(settings.streaming){
        // The signal stays in force until the entire stream is consumed, not
        // just until the HTTP headers arrive. Never auto-retry billed requests.
        const response=await fetch(url,credentialRequestOptions({...optionsFetch,signal}));
        if(!response.ok)throw new Error(`Текстовый API: ошибка HTTP ${response.status}.` + httpHint(response.status));
        return await collectDirectStream(response, settings);
    }
    const response=await fetchWithTimeout(url,optionsFetch,null,signal);
    if(!response.ok) {
        throw new Error(`Текстовый API: ошибка HTTP ${response.status}.` + httpHint(response.status));
    }
    let data;
    try { data = await response.json(); } catch { throw new Error('Текстовый API вернул нечитаемый JSON.'); }
    const content = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.output_text;
    if (wasCut(data)) {
        if (typeof content !== 'string' || !content.trim()) throw spentError(settings);
        reportCut(settings);
    }
    if (typeof content !== 'string' || !content.trim()) throw new Error('Текстовый API не вернул текст. Если модель потратила все токены на reasoning, увеличь максимум токенов.');
    return content.trim();
}

export async function testSillyTavernProfile(context, input, signal, systemPrompt = 'Проверка подключения. Ответь только OK.') {
    const settings = normalizeTextApiSettings(input);
    return await withinWait(settings, signal, stop => generateWithSillyTavernProfile(context, settings, [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: 'OK' },
    ], stop));
}

export async function testTextApi(input, signal) {
    const settings = normalizeTextApiSettings(input);
    if (!settings.endpoint || !settings.apiKey) throw new Error('Укажи endpoint и API-ключ.');
    requireTrustedDirectEndpoint(settings.endpoint, settings.approvedOrigin);
    const response = await fetchWithTimeout(modelsUrl(settings.endpoint), {
        cache: 'no-store', headers: { Authorization: `Bearer ${settings.apiKey}`, Accept: 'application/json' },
    }, 15000, signal);
    if (!response.ok) {
        throw new Error(`Текстовый API: ошибка HTTP ${response.status}.` + httpHint(response.status));
    }
    const data = await response.json();
    const models = Array.isArray(data?.data) ? data.data.map(item => String(item?.id || '')).filter(Boolean) : [];
    return models;
}
