// How a picture travels to a proxy with the models of NovelAI and back.
import { extractNovelAiPng, imageBlobDataUrl } from './zip-image.js';
import { credentialRequestOptions, hideSecrets } from './security-network.js';
import { isAppleTouch } from './picture-save.js';
import { imageUrlToDataUrl, mimeOf } from './universal-api.js';

export const NATIVE_PATH = '/ai/generate-image';
export const PLAIN_PATH = '/v1/images/generations';

/** The words of a refusal, without the key and the prompt in them. `prompts`: the pieces it was sent in. */
export function proxyWords(said, secrets = {}) {
    let words = '';
    try { const data = JSON.parse(said); words = [data?.error?.message, data?.error, data?.message, data?.detail, data?.detail?.[0]?.msg].find(text => typeof text === 'string' && text.trim()) || ''; } catch { /* a page instead of an answer */ }
    for (const prompt of [secrets.prompt, ...(secrets.prompts || [])]) words = hideSecrets(words, { keys: secrets.keys, prompt });
    return words.trim().replace(/[.\s]+$/, '');
}
/** The words are surer than the number: some proxies answer 403 to a model they do not have, and the key is good. */
export function refusalKind(status, words) {
    if (/\b(?:higher|another|upgrade|current|your) (?:plan|tier)\b|\bnot (?:included|available) in\b.*\bplan\b/i.test(words)) return 'plan';
    // A busy or unpaid model is still there.
    if (status < 500 && ![401, 402, 429].includes(status) && /\bmodel\b/i.test(words) && /not exist|not supported|unsupported|unknown|not found|no such|not available|invalid model/i.test(words)) return 'model';
    if (status < 500 && /\bbytes\b|\btoo long\b|maximum (?:context )?length|too many (?:characters|tokens)/i.test(words)) return 'long';
    return '';
}

const TEXT_BLOCK = /\r?\n[ \t]*\r?\nText:/u;
/** One prompt for everybody. The words for the balloons stay the last: NovelAI reads them only there. */
function together(base, characters) {
    const at = base.search(TEXT_BLOCK), scene = at < 0 ? base : base.slice(0, at);
    return [scene, ...characters].map(part => part.trim().replace(/[,\s]+$/, '')).filter(Boolean).join(', ') + (at < 0 ? '' : base.slice(at));
}
/** The same picture asked for in the ordinary way: this address has no places for separate characters. */
export function plainBody(model, parameters) {
    const words = part => together(part.caption.base_caption, part.caption.char_captions.map(item => item.char_caption));
    const negative = words(parameters.v4_negative_prompt);
    return {
        model, prompt: words(parameters.v4_prompt), ...(negative ? { negative_prompt: negative } : {}),
        size: parameters.width + 'x' + parameters.height, n: 1, steps: parameters.steps, scale: parameters.scale,
        ...(parameters.cfg_rescale > 0 ? { cfg_rescale: parameters.cfg_rescale } : {}), sampler: parameters.sampler,
        ...(parameters.noise_schedule ? { noise_schedule: parameters.noise_schedule } : {}),
        seed: parameters.seed, response_format: 'b64_json',
    };
}

/**
 * The older way to send a request. Browsers of an iPhone are said to drop a long fetch more easily than this one.
 * It cannot forbid a redirect beforehand, so an answer from another server is refused.
 */
export function sendByXhr(url, { method = 'GET', headers = {}, body = null, signal, timeoutMs = 0 } = {}) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) { reject(signal.reason); return; }
        const request = new XMLHttpRequest(), stop = () => request.abort();
        let answered = false;
        request.onreadystatechange = () => { if (request.readyState === 2) answered = true; };
        const end = (settle, value) => { signal?.removeEventListener('abort', stop); settle(value); };
        request.open(method, url, true);
        request.responseType = 'arraybuffer';
        request.timeout = timeoutMs;
        for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
        request.onload = () => {
            if (request.responseURL && new URL(request.responseURL).origin !== new URL(url).origin) {
                end(reject, new Error('Безопасность: прокси перенаправил запрос на другой сервер. Впиши сразу конечный адрес прокси.')); return;
            }
            try {
                const empty = [204, 205, 304].includes(request.status);
                end(resolve, new Response(empty ? null : request.response, { status: request.status, headers: { 'content-type': request.getResponseHeader('content-type') || '' } }));
            } catch (error) { end(reject, error); }
        };
        request.onerror = () => end(reject, Object.assign(new TypeError('Load failed'), { answered }));
        request.ontimeout = () => end(reject, new DOMException('Time is over', 'TimeoutError'));
        request.onabort = () => end(reject, signal?.reason ?? new DOMException('Stopped', 'AbortError'));
        signal?.addEventListener('abort', stop, { once: true });
        request.send(body);
    });
}

/** There is no answer, or it broke off. A late break is not a wrong address, so the two are told apart. */
function silence(url, seconds, drawing, answered) {
    const { origin, pathname } = new URL(url);
    if (!drawing || seconds < 5 && !answered) return 'Прокси не ответил (' + origin + '). Проверь адрес, интернет и VPN. Бывает и так, что прокси не пускает запросы из браузера (CORS) или перенаправляет на другой адрес: тогда впиши конечный.';
    return 'Связь с прокси оборвалась через ' + seconds + ' с, картинка не дошла (' + origin + '). Пока она рисуется, не сворачивай браузер и не гаси экран. Сама SP Imagen не повторяет: картинка могла уже нарисоваться и списаться.'
        + (pathname.endsWith(NATIVE_PATH) ? ' Если так каждый раз, открой «Художник» и поставь «Как отправлять»: «Обычный адрес».' : '');
}

/** Sends one request and reads its whole answer. It is never repeated after a lost connection: it may be paid for already. */
export async function askProxy(url, { key, body, signal, timeoutMs = 600000 }) {
    const controller = new AbortController(), stop = () => controller.abort(signal.reason), began = Date.now();
    let answered = false;
    if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true });
    const timer = setTimeout(() => controller.abort(new DOMException('Time is over', 'TimeoutError')), timeoutMs);
    const options = {
        method: body ? 'POST' : 'GET', signal: controller.signal,
        // A picture in JSON, not an archive: that is how the proxies describe it, and every browser gives it to the page.
        headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
    };
    try {
        const response = isAppleTouch() && typeof XMLHttpRequest === 'function'
            ? await sendByXhr(url, { ...options, timeoutMs: timeoutMs + 5000 })
            : await fetch(url, credentialRequestOptions(options));
        answered = true;
        return { status: response.status, ok: response.ok, bytes: new Uint8Array(await response.arrayBuffer()) };
    } catch (error) {
        if (signal?.aborted) throw error;
        if (controller.signal.aborted || error?.name === 'TimeoutError') throw new Error('Прокси молчит уже ' + Math.round(timeoutMs / 1000) + ' с. Попробуй позже.' + (body ? ' Сама SP Imagen не повторяет: картинка могла уже нарисоваться и списаться.' : ''), { cause: error });
        if (error instanceof TypeError || /failed to fetch|networkerror|load failed|network connection/i.test(String(error?.message || error))) throw new Error(silence(url, Math.round((Date.now() - began) / 1000), Boolean(body), answered || error.answered === true), { cause: error });
        throw error;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
    }
}

const begins = (bytes, ...marks) => marks.every((mark, index) => bytes[index] === mark);
export const textOf = bytes => new TextDecoder().decode(bytes);
/** The answer is known by its first bytes: proxies are not careful about what they call it. */
export async function pictureOf(bytes, { url, signal, secrets = {} }) {
    if (begins(bytes, 0x50, 0x4b)) return await imageBlobDataUrl(await extractNovelAiPng(bytes));
    if (begins(bytes, 0x89, 0x50, 0x4e, 0x47)) return await imageBlobDataUrl(bytes);
    const text = textOf(bytes);
    let data = null;
    try { data = JSON.parse(text); } catch { /* not an answer with a picture */ }
    const first = data?.images?.[0] ?? data?.data?.[0];
    const found = [first?.image, first?.b64_json, first?.url, first].find(item => typeof item === 'string' && item.trim())?.trim() || '';
    if (/^(?:data:image\/|https?:\/\/)/i.test(found)) return await imageUrlToDataUrl(found, url, signal);
    // PNG, JPEG and WebP in base64. Anything else would be saved as a broken picture.
    if (/^(?:iVBORw0KGgo|\/9j\/|UklGR)[A-Za-z\d+/=\s]*$/.test(found)) return 'data:' + mimeOf(found) + ';base64,' + found.replace(/\s/g, '');
    const words = proxyWords(text, secrets);
    throw new Error('Прокси ответил, но картинки в ответе нет.' + (words ? ' Ответ прокси: «' + words + '».' : ''));
}
