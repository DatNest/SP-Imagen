import { extractNovelAiPng, imageBlobDataUrl } from './zip-image.js';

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
function dimensions(ratio) {
    return ({'1:1':'1024x1024','2:3':'832x1216','3:2':'1216x832','9:16':'768x1344','16:9':'1344x768'})[ratio] || '1024x1024';
}
function asDataUrl(bytes, mime) {
    let binary = '';
    const chunk = 0x8000;
    for (let i=0;i<bytes.length;i+=chunk) binary += String.fromCharCode(...bytes.subarray(i,i+chunk));
    return 'data:' + (mime || 'image/png') + ';base64,' + btoa(binary);
}
async function imageUrlToDataUrl(url, signal) {
    const response = await fetch(url, {signal, cache:'no-store'});
    if (!response.ok) throw new Error('Не удалось получить изображение: HTTP ' + response.status);
    const blob = await response.blob();
    if (!/^image\//i.test(blob.type)) throw new Error('Ссылка ответа не ведёт к изображению.');
    return asDataUrl(new Uint8Array(await blob.arrayBuffer()), blob.type);
}
export async function generateUniversalImage({settings: input,prompt,style='',aspectRatio='2:3',signal}) {
    const s=normalizeUniversalApiSettings(input);
    if (!s.endpoint.trim() || !s.apiKey.trim() || !s.model.trim()) throw new Error('Заполни адрес API, ключ и модель в настройках универсального подключения.');
    let endpoint;
    try { endpoint = new URL(s.endpoint); } catch { throw new Error('Укажи полный адрес API, включая https://.'); }
    if (!['http:','https:'].includes(endpoint.protocol)) throw new Error('Поддерживаются только HTTP и HTTPS адреса.');
    let extra;
    try { extra=JSON.parse(s.extraHeaders || '{}'); } catch { throw new Error('Дополнительные заголовки должны быть корректным JSON-объектом.'); }
    if (!extra || typeof extra !== 'object' || Array.isArray(extra)) throw new Error('Дополнительные заголовки должны быть JSON-объектом.');
    let template;
    try { template=JSON.parse(s.bodyTemplate); } catch { throw new Error('Шаблон тела запроса должен быть корректным JSON.'); }
    const vars={prompt:[style.trim(),prompt.trim()].filter(Boolean).join(', '),style,model:s.model,aspectRatio,size:dimensions(aspectRatio)};
    const body=interpolate(template,vars);
    const headers={'Content-Type':'application/json','Accept':'application/json, image/*',...extra};
    if (s.authHeader.trim()) headers[s.authHeader.trim()]=s.authPrefix+s.apiKey;
    let response;
    try {
        response=await fetch(endpoint.href,{method:'POST',headers,body:JSON.stringify(body),signal,cache:'no-store'});
    } catch(error) {
        if (signal?.aborted) throw error;
        if (error instanceof TypeError) throw new Error('Не удалось подключиться к API. Проверь адрес, CORS и доступность сервера.');
        throw error;
    }
    if (!response.ok) {
        let detail='';
        try { const data=await response.clone().json(); detail=String(data?.error?.message || data?.error || data?.message || '').slice(0,700); } catch {}
        throw new Error('API ответил HTTP '+response.status+(detail?': '+detail:'')+'.');
    }
    const type=response.headers.get('content-type')||'';
    if (type.startsWith('image/')) return {src:asDataUrl(new Uint8Array(await response.arrayBuffer()),type),seed:null,settings:s};
    if (/zip|octet-stream/i.test(type)) {
        const png=await extractNovelAiPng(await response.arrayBuffer());
        return {src:await imageBlobDataUrl(png),seed:null,settings:s};
    }
    if (/text\/plain/i.test(type)) {
        const raw=(await response.text()).trim();
        const match=raw.match(/^data:(image\/[\\w.+-]+);base64,(.+)$/s);
        const encoded=match?match[2]:raw;
        if (/^[A-Za-z0-9+/=\\r\\n]+$/.test(encoded)) return {src:match?raw:'data:image/png;base64,'+encoded.replace(/\\s/g,''),seed:null,settings:s};
        throw new Error('API вернул текст вместо изображения.');
    }
    if (!/json/i.test(type)) throw new Error('API вернул неподдерживаемый тип ответа: '+type);
    let data;
    try { data=await response.json(); } catch { throw new Error('API вернул некорректный JSON.'); }
    const imageUrl=readPath(data,s.imageUrlPath);
    if (typeof imageUrl==='string' && imageUrl) return {src:await imageUrlToDataUrl(imageUrl,signal),seed:null,settings:s};
    let encoded=readPath(data,s.responsePath);
    if (Array.isArray(encoded)) encoded=encoded[0];
    if (encoded && typeof encoded==='object') encoded=encoded.b64_json || encoded.image || encoded.data;
    if (typeof encoded!=='string' || !encoded.trim()) throw new Error('В ответе API не найдено изображение. Проверь путь к base64 или URL в настройках.');
    const match=encoded.match(/^data:(image\/[\w.+-]+);base64,(.+)$/s);
    const base64=match?match[2]:encoded;
    if (!/^[A-Za-z0-9+/=\r\n]+$/.test(base64)) throw new Error('Поле ответа не содержит base64 изображения.');
    return {src:match?encoded:'data:image/png;base64,'+base64.replace(/\s/g,''),seed:null,settings:s};
}
