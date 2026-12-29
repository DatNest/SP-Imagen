import { extractNovelAiPng, imageBlobDataUrl } from './zip-image.js';
import { attachReferences, fillSlot, referenceRoute } from './image-references.js';
import { hideSecrets, httpHint, pictureLink } from './security-network.js';

const DEFAULTS = Object.freeze({
    endpoint: '',
    apiKey: '',
    model: '',
    authHeader: 'Authorization',
    authPrefix: 'Bearer ',
    extraHeaders: '{}',
    bodyTemplate: '{\n  "model": "{{model}}",\n  "prompt": "{{prompt}}",\n  "size": "{{size}}",\n  "n": 1,\n  "response_format": "b64_json"\n}',
    responsePath: 'data.0.b64_json',
    imageUrlPath: '',
    aspectPolicy: 'legacy',
});
/** Ready request shapes. Only the key is left to fill in. */
export const UNIVERSAL_PRESETS = Object.freeze({
    openai: {
        label: 'ChatGPT Image (OpenAI)',
        values: {
            endpoint: 'https://api.openai.com/v1/images/generations', model: 'gpt-image-2.6-sunburst',
            authHeader: 'Authorization', authPrefix: 'Bearer ', extraHeaders: '{}',
            bodyTemplate: JSON.stringify({ model: '{{model}}', prompt: '{{prompt}}', size: '{{size}}', n: 1 }, null, 2),
            responsePath: 'data.0.b64_json', imageUrlPath: '',
        },
    },
    gemini: {
        label: 'Nano Banana (Google Gemini)',
        values: {
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{{model}}:generateContent', model: 'gemini-nano-banana-3',
            authHeader: 'x-goog-api-key', authPrefix: '', extraHeaders: '{}',
            bodyTemplate: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: '{{prompt}}' }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '{{aspectRatio}}' } } }, null, 2),
            responsePath: '', imageUrlPath: '', // the number of the part varies, the picture is found by itself
        },
    },
    openrouter: {
        label: 'OpenRouter',
        values: {
            endpoint: 'https://openrouter.ai/api/v1/images', model: 'openai/gpt-image-2.6-sunburst',
            authHeader: 'Authorization', authPrefix: 'Bearer ', extraHeaders: '{}',
            bodyTemplate: JSON.stringify({ model: '{{model}}', prompt: '{{prompt}}', aspect_ratio: '{{aspectRatio}}' }, null, 2),
            responsePath: 'data.0.b64_json', imageUrlPath: '',
        },
    },
    chat: {
        label: 'Прокси с адресом /chat/completions',
        values: {
            endpoint: '', model: '',
            authHeader: 'Authorization', authPrefix: 'Bearer ', extraHeaders: '{}',
            bodyTemplate: JSON.stringify({ model: '{{model}}', messages: [{ role: 'user', content: '{{prompt}}' }], modalities: ['image', 'text'], image_config: { aspect_ratio: '{{aspectRatio}}' } }, null, 2),
            responsePath: '', imageUrlPath: '',
        },
    },
});
/** The address may name the model: .../models/{{model}}:generateContent */
export function universalEndpoint(value) {
    const s = normalizeUniversalApiSettings(value);
    return s.endpoint.trim().replaceAll('{{model}}', s.model.trim().split('/').map(encodeURIComponent).join('/'));
}
/** What is wrong with the settings themselves. Empty: a request can be made. */
export function universalProblem(value) {
    const s = normalizeUniversalApiSettings(value);
    let url;
    try { url = new URL(universalEndpoint(s)); } catch { return 'Адрес неполный. Он должен начинаться с https://, например https://example.com/v1/images/generations.'; }
    if (!['http:', 'https:'].includes(url.protocol)) return 'Адрес должен начинаться с https:// или http://.';
    const plain = text => { const data = JSON.parse(text); return data && typeof data === 'object' && !Array.isArray(data); };
    try { if (!plain(s.extraHeaders || '{}')) throw new Error(); } catch { return 'В «Дополнительных заголовках» ошибка: там должен быть JSON в фигурных скобках. Если они не нужны, оставь {}.'; }
    try { if (!plain(s.bodyTemplate)) throw new Error(); } catch { return 'В «Теле POST-запроса» ошибка в JSON: проверь кавычки, запятые и скобки. Проще выбрать готовую заготовку вверху.'; }
    return '';
}
/** How the current connection takes reference pictures, see referenceRoute. */
export function universalReferences(value) {
    const s = normalizeUniversalApiSettings(value);
    return referenceRoute({ endpoint: universalEndpoint(s), bodyTemplate: s.bodyTemplate, model: s.model.trim() });
}
export function normalizeUniversalApiSettings(value = {}) {
    const s = value && typeof value === 'object' ? value : {};
    return Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, String(s[key] ?? DEFAULTS[key])]));
}
function readPath(value, path) {
    if (!path) return value;
    return path.split('.').reduce((current, part) => current == null ? undefined : current[Array.isArray(current) && /^\d+$/.test(part) ? Number(part) : part], value);
}
function interpolate(value, vars) {
    if (typeof value === 'string') return value.replace(/\{\{(prompt|style|model|aspectRatio|size)\}\}/g, (_, key) => String(vars[key] ?? ''));
    if (Array.isArray(value)) return value.map(item => interpolate(item, vars));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, interpolate(item, vars)]));
    return value;
}
function dimensions(ratio, model = '') {
    // The first GPT Image generation knows only three sizes and refuses any other.
    if (/gpt-image-1|chatgpt-image/i.test(model)) return ({'1:1':'1024x1024','3:2':'1536x1024','16:9':'1536x1024'})[ratio] || '1024x1536';
    return ({'1:1':'1024x1024','2:3':'832x1216','3:2':'1216x832','9:16':'768x1344','16:9':'1344x768'})[ratio] || '1024x1024';
}
function asDataUrl(bytes, mime) {
    let binary = '';
    const chunk = 0x8000;
    for (let i=0;i<bytes.length;i+=chunk) binary += String.fromCharCode(...bytes.subarray(i,i+chunk));
    return 'data:' + (mime || 'image/png') + ';base64,' + btoa(binary);
}
/** The usual places of a picture in an answer: the number of the part differs from answer to answer. */
function findPicture(data) {
    for (const part of data?.candidates?.flatMap?.(item => item?.content?.parts || []) || []) {
        const file = part?.inlineData || part?.inline_data;
        if (file?.data && !part.thought) return file.data;
    }
    const message = data?.choices?.[0]?.message;
    for (const item of [...(Array.isArray(message?.images) ? message.images : []), ...(Array.isArray(message?.content) ? message.content : [])]) {
        const url = item?.image_url?.url || (typeof item?.image_url === 'string' ? item.image_url : '');
        if (url) return url;
    }
    if (typeof message?.content === 'string') {
        const link = message.content.match(/!\[[^\]]*\]\(\s*(data:image\/[^)\s]+|https?:\/\/[^)\s]+)/) || message.content.match(/^\s*(data:image\/\S+)\s*$/);
        if (link) return link[1];
    }
    const first = data?.data?.[0];
    return first?.b64_json || first?.url || '';
}
/** A refusal comes as an ordinary successful answer with words instead of a picture. */
function spokenAnswer(data) {
    const words = [data?.promptFeedback?.blockReason, ...(Array.isArray(data?.candidates) ? data.candidates : []).flatMap(item => [...(Array.isArray(item?.content?.parts) ? item.content.parts : []).filter(part => !part?.thought).map(part => part?.text), item?.finishReason === 'STOP' ? '' : item?.finishReason]),
        data?.choices?.[0]?.message?.refusal, data?.choices?.[0]?.message?.content].filter(text => typeof text === 'string' && text.trim());
    return words.join(' ').replace(/\s+/g, ' ').trim().slice(0, 300);
}
const BASE64 = /^[A-Za-z0-9+/=\r\n]+$/;
export const mimeOf = base64 => base64.startsWith('/9j/') ? 'image/jpeg' : base64.startsWith('UklGR') ? 'image/webp' : 'image/png';
const KEPT = /^image\/(?:png|jpe?g|webp)$/i;
/** Only PNG, JPEG and WebP are stored. Another picture is redrawn as PNG: it is already paid for. */
async function storable(src) {
    const [, mime = '', base64 = ''] = src.match(/^data:([^;,]*)[^,]*,(.*)$/s) || [];
    if (KEPT.test(mime)) return src;
    if (/^image\//i.test(mime) && !/svg/i.test(mime) && typeof createImageBitmap === 'function' && typeof document === 'object') try {
        const bytes = Uint8Array.from(atob(base64.replace(/\s/g, '')), char => char.charCodeAt(0));
        const picture = await createImageBitmap(new Blob([bytes], { type: mime })), canvas = document.createElement('canvas');
        canvas.width = picture.width; canvas.height = picture.height;
        canvas.getContext('2d').drawImage(picture, 0, 0); picture.close?.();
        return canvas.toDataURL('image/png');
    } catch { /* the message below */ }
    throw new Error('Сервис прислал картинку в формате, который нельзя сохранить (' + (mime || 'неизвестный') + '). Нужен PNG, JPEG или WebP.');
}
export async function imageUrlToDataUrl(link, endpoint, signal) {
    if (/^data:image\//i.test(link)) return await storable(link);
    // The key, the cookies and the address of the Tavern do not go to the site of the picture. A redirect is usual here and allowed.
    const response = await fetch(pictureLink(link, endpoint), {signal, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer'});
    if (!response.ok) throw new Error('Не удалось получить изображение: HTTP ' + response.status);
    const blob = await response.blob();
    if (!/^image\//i.test(blob.type)) throw new Error('Ссылка ответа не ведёт к изображению.');
    return await storable(asDataUrl(new Uint8Array(await blob.arrayBuffer()), blob.type));
}
export async function generateUniversalImage({settings: input,prompt,style='',aspectRatio='2:3',references=null,signal,onStep}) {
    const s=normalizeUniversalApiSettings(input);
    if (!s.endpoint.trim() || !s.apiKey.trim() || !s.model.trim()) throw new Error('Заполни адрес API, ключ и модель в настройках универсального подключения.');
    let endpoint;
    try { endpoint = new URL(universalEndpoint(s)); } catch { throw new Error('Укажи полный адрес API, включая https://.'); }
    if (!['http:','https:'].includes(endpoint.protocol)) throw new Error('Поддерживаются только HTTP и HTTPS адреса.');
    let extra;
    try { extra=JSON.parse(s.extraHeaders || '{}'); } catch { throw new Error('Дополнительные заголовки должны быть корректным JSON-объектом.'); }
    if (!extra || typeof extra !== 'object' || Array.isArray(extra)) throw new Error('Дополнительные заголовки должны быть JSON-объектом.');
    let template;
    try { template=JSON.parse(s.bodyTemplate); } catch { throw new Error('Шаблон тела запроса должен быть корректным JSON.'); }
    const route=universalReferences(s), images=route.kind?(references?.images||[]).slice(0,route.limit):[];
    const words=[style.trim(),prompt.trim()].filter(Boolean).join(', ');
    const vars={prompt:images.length?references.instruction+'\n'+words:words,style,model:s.model,aspectRatio,size:dimensions(aspectRatio,s.model)};
    // The slot is filled before the prompt, so that a prompt can never be mistaken for it.
    let body=interpolate(fillSlot(template,images),vars), address=endpoint.href;
    if (images.length && route.kind!=='slot') ({url:address,body}=attachReferences({kind:route.kind,url:address,body,images}));
    const form=body instanceof FormData;
    const headers={'Content-Type':'application/json','Accept':'application/json, image/*',...extra};
    // The browser writes the form type itself, together with its boundary.
    if (form) for (const key of Object.keys(headers)) if (key.toLowerCase()==='content-type') delete headers[key];
    if (s.authHeader.trim()) headers[s.authHeader.trim()]=s.authPrefix+s.apiKey;
    const secrets={keys:[s.apiKey,...Object.values(extra)],prompt:words};
    let response;
    onStep?.('draw');
    try {
        // A redirect would carry the key and the prompt to another server.
        response=await fetch(address,{method:'POST',headers,body:form?body:JSON.stringify(body),signal,cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
    } catch(error) {
        if (signal?.aborted) throw error;
        if (error instanceof TypeError) throw new Error('Сервис картинок не ответил. Проверь адрес и интернет. Бывает и так, что сервис не пускает запросы из браузера (CORS). Если сервер перенаправляет на другой адрес, впиши сразу конечный: с https:// и точно таким же концом, как в его инструкции.');
        throw error;
    }
    if (!response.ok) {
        let detail='';
        try { const data=await response.clone().json(); detail=hideSecrets([data?.error?.message,data?.error,data?.message].find(text=>typeof text==='string'&&text)||'',secrets); } catch {}
        const hint=images.length&&[400,404,405,413,415,422].includes(response.status)?' Вместе с запросом ушли фото-образцы ('+images.length+'). Если модель их не принимает, выключи их в настройках гардероба.':'';
        const native=[400,422].includes(response.status)&&/\/ai\/generate-image\/?$/.test(endpoint.pathname)?' Это адрес самого NovelAI, запросы у него свои. Выбери карточку «NovelAI», нажми «Прокси, свой адрес» и впиши этот адрес и ключ туда.':'';
        throw new Error('Сервис картинок ответил ошибкой HTTP '+response.status+(detail?': '+detail.replace(/[.\s]+$/,''):'')+'.'+(native||hint||httpHint(response.status)));
    }
    onStep?.('process');
    const type=response.headers.get('content-type')||'';
    if (type.startsWith('image/')) return {src:await storable(asDataUrl(new Uint8Array(await response.arrayBuffer()),type.split(';')[0].trim())),seed:null,settings:s};
    if (/zip|octet-stream/i.test(type)) {
        const png=await extractNovelAiPng(await response.arrayBuffer());
        return {src:await imageBlobDataUrl(png),seed:null,settings:s};
    }
    if (/text\/plain/i.test(type)) {
        const raw=(await response.text()).trim();
        const match=raw.match(/^data:(image\/[\w.+-]+);base64,(.+)$/s);
        const encoded=match?match[2]:raw;
        if (/^[A-Za-z0-9+/=\r\n]+$/.test(encoded)) return {src:await storable(match?raw:'data:'+mimeOf(encoded)+';base64,'+encoded.replace(/\s/g,'')),seed:null,settings:s};
        throw new Error('API вернул текст вместо изображения.');
    }
    if (!/json/i.test(type)) throw new Error('API вернул неподдерживаемый тип ответа: '+type);
    let data;
    try { data=await response.json(); } catch { throw new Error('API вернул некорректный JSON.'); }
    const imageUrl=readPath(data,s.imageUrlPath);
    if (typeof imageUrl==='string' && imageUrl) return {src:await imageUrlToDataUrl(imageUrl,endpoint,signal),seed:null,settings:s};
    let encoded=readPath(data,s.responsePath);
    if (Array.isArray(encoded)) encoded=encoded[0];
    if (encoded && typeof encoded==='object') encoded=encoded.b64_json || encoded.image || encoded.data;
    if (typeof encoded!=='string' || !/^(?:data:image\/|[A-Za-z0-9+/=\r\n]+$)/.test(encoded.trim())) {
        const found=findPicture(data);
        if (/^https?:/i.test(found)) return {src:await imageUrlToDataUrl(found,endpoint,signal),seed:null,settings:s};
        if (found) encoded=found;
    }
    if (typeof encoded!=='string' || !encoded.trim()) {
        const answer=hideSecrets(spokenAnswer(data),secrets);
        throw new Error(answer?'Модель ответила словами, а не картинкой: «'+answer+'»':'В ответе API не найдено изображение. Проверь путь к base64 или URL в настройках.');
    }
    const match=encoded.match(/^data:(image\/[\w.+-]+);base64,(.+)$/s);
    const base64=match?match[2]:encoded;
    if (!BASE64.test(base64)) throw new Error('Поле ответа не содержит base64 изображения.');
    return {src:await storable(match?encoded:'data:'+mimeOf(base64)+';base64,'+base64.replace(/\s/g,'')),seed:null,settings:s};
}
