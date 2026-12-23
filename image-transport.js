/** SP Imagen: parse model output as data only. Never insert model HTML into the DOM. */
import { collectLettering } from './image-prompt.js';

const CONTRACT_ERROR = 'Ответ режиссёра не содержит полноценный HTML-блок с одним img и JSON-инструкцией. Исходный ответ сохранён в sp_imagen_last_director_raw.';

function decodeAttribute(value) {
    return String(value).replace(/&(#(?:x[\da-f]+|\d+)|quot|apos|lt|gt|amp);/gi, (match, entity) => {
        const known = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' };
        const key = entity.toLowerCase();
        if (Object.hasOwn(known, key)) return known[key];
        if (!key.startsWith('#')) return match;
        const point = key.startsWith('#x') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
        return Number.isInteger(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
    });
}

function parseJsonInstruction(value) {
    const json = String(value);
    try { return { config: JSON.parse(json), repaired: false }; }
    catch (error) {
        // Only repair escaping inside a fully closed envelope; never invent missing prompt data.
        const shape = json.match(/^\s*\{\s*"prompt"\s*:\s*"([\s\S]*)"\s*,\s*"aspect_ratio"\s*:\s*"(\d{1,4}\s*[:x×/]\s*\d{1,4})"\s*,\s*"image_size"\s*:\s*"(512(?:px)?|0\.5K|[124]K)"\s*\}\s*$/i);
        if (!shape) throw new Error('Повреждённый или обрезанный JSON режиссёра. Исходный ответ сохранён в sp_imagen_last_director_raw.', { cause: error });
        const body = shape[1];
        let escaped = '';
        for (let index = 0; index < body.length; index++) {
            const char = body[index];
            if (char === '\\') {
                const next = body[index + 1];
                if (next && /["\\/bfnrt]/.test(next)) { escaped += char + next; index++; }
                else if (next === 'u' && /^[0-9a-f]{4}$/i.test(body.slice(index + 2, index + 6))) { escaped += body.slice(index, index + 6); index += 5; }
                else escaped += '\\\\';
            } else if (char === '"') escaped += '\\"';
            else if (char.charCodeAt(0) < 32) escaped += JSON.stringify(char).slice(1, -1);
            else escaped += char;
        }
        try {
            return { config: { prompt: JSON.parse('"' + escaped + '"'), aspect_ratio: shape[2], image_size: shape[3] }, repaired: true };
        } catch { throw new Error('Не удалось восстановить строку JSON без потери содержимого. Исходный ответ сохранён.'); }
    }
}

const RATIOS = ['1:1', '2:3', '3:2', '9:16', '16:9'];
/** «4:5» or «21:9» of a foreign prompt becomes the closest canvas SP Imagen can order. */
function closestRatio(value) {
    const match = String(value ?? '').trim().match(/^(\d{1,4}(?:\.\d+)?)\s*[:x×/]\s*(\d{1,4}(?:\.\d+)?)$/i);
    const wanted = match ? Number(match[1]) / Number(match[2]) : 0;
    if (!wanted || !Number.isFinite(wanted)) return value;
    const distance = ratio => { const [w, h] = ratio.split(':').map(Number); return Math.abs(Math.log(wanted) - Math.log(w / h)); };
    return RATIOS.reduce((best, ratio) => distance(ratio) < distance(best) ? ratio : best);
}
/** Prompts written for other extensions add fields of their own. The picture is described by the same three. */
function adaptConfig(config) {
    if (!config || typeof config !== 'object' || Array.isArray(config) || typeof config.prompt !== 'string') return config;
    const style = typeof config.style === 'string' ? config.style.trim() : '';
    return {
        prompt: collectLettering(style && config.prompt.trim() ? style.replace(/[\s,;.]+$/, '') + ', ' + config.prompt : config.prompt),
        aspect_ratio: config.aspect_ratio === undefined ? '2:3' : closestRatio(config.aspect_ratio),
        // The size is chosen by the settings of the artist.
        image_size: config.image_size === undefined || /^(?:512(?:px)?|0\.5K|1K|2K|4K)$/i.test(config.image_size) ? '1K' : config.image_size,
    };
}
function validateImageConfig(result) {
    const config = result.config = adaptConfig(result.config);
    if (!config || typeof config !== 'object' || Array.isArray(config)
        || Object.keys(config).sort().join(',') !== 'aspect_ratio,image_size,prompt'
        || typeof config.prompt !== 'string' || !config.prompt.trim()
        || !RATIOS.includes(config.aspect_ratio) || config.image_size !== '1K') {
        throw new Error('В ответе режиссёра отсутствует корректный prompt, aspect_ratio или image_size. Исходный ответ сохранён.');
    }
    return result;
}

/** An apostrophe («Nora's coat») inside '{…}' would end the attribute too early. Only a closed instruction is touched. */
function protectApostrophes(text) {
    const opening = /data-iig-instruction\s*=\s*'(?=\s*\{)/gi;
    let result = '', at = 0;
    for (let match; (match = opening.exec(text));) {
        const start = match.index + match[0].length;
        let depth = 0, quoted = false, end = -1;
        for (let i = start; i < text.length; i++) {
            const c = text[i];
            if (quoted && c === '\\') { i++; continue; }
            if (c === '"') quoted = !quoted;
            else if (!quoted && c === '{') depth++;
            else if (!quoted && c === '}' && --depth === 0) { end = i + 1; break; }
        }
        if (end < 0 || !/^\s*'/.test(text.slice(end, end + 20))) continue;
        result += text.slice(at, start) + text.slice(start, end).replaceAll("'", '&#39;');
        at = opening.lastIndex = end;
    }
    return result + text.slice(at);
}
/** ExtBlocks prompts put the picture into a frame with a short caption. Both are dropped: only the instruction is used. */
function onlyFrame(rest) {
    if (/<\s*(?:script|style|iframe|object|embed)\b/i.test(rest)) return false;
    const words = rest.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/?[a-z][\w-]*(?:"[^"]*"|'[^']*'|[^'">])*>/gi, ' ').replace(/\s+/g, ' ').trim();
    return !/data-iig-instruction|\[IMG:GEN\]/i.test(words);
}

export function parseImageHtml(raw) {
    let text = protectApostrophes(String(raw ?? '').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi, ' ').trim());
    if (/^```/.test(text)) text = text.replace(/^```(?:html|xml|json)?[^\S\r\n]*\r?\n?/i, '').replace(/\s*```\s*$/, '').trim();
    // Some models return only the JSON payload. The same schema is validated below.
    if (text.startsWith('{') && text.endsWith('}')) return validateImageConfig(parseJsonInstruction(text));
    const envelopes = [...text.matchAll(/<(naicom|image_lite)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
    // A few text models omit the optional outer wrapper, and other prompts name it differently.
    // Accept that case only when the answer is one complete img, alone or in its frame.
    const inner = envelopes.length === 1 ? envelopes[0][2].trim() : envelopes.length === 0 ? text : '';
    if (!inner) throw new Error(CONTRACT_ERROR);
    const images = [...inner.matchAll(/<img\b(?:"[^"]*"|'[^']*'|[^'">])*\/?>/gi)];
    if (images.length !== 1 || !onlyFrame(inner.replace(images[0][0], ' ').replace(/<\/img\s*>/gi, ' '))) throw new Error(CONTRACT_ERROR);
    const attrs = {};
    const rawTag = images[0][0].slice(4).replace(/\/?>\s*$/, '');
    const attrPattern = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    for (const match of rawTag.matchAll(attrPattern)) {
        const key = match[1].toLowerCase();
        if (Object.hasOwn(attrs, key)) throw new Error('Повторяющийся HTML-атрибут режиссёра: ' + key);
        attrs[key] = decodeAttribute(match[2] ?? match[3]);
    }
    if (attrs.src !== '[IMG:GEN]' || !attrs['data-iig-instruction']) {
        throw new Error('В HTML режиссёра отсутствует data-iig-instruction или src="[IMG:GEN]". Исходный ответ сохранён.');
    }
    return validateImageConfig(parseJsonInstruction(attrs['data-iig-instruction']));
}
