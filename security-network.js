/**
 * SP Imagen outbound request safeguards.
 * Credential-bearing requests are intentionally limited to authenticated
 * provider endpoints and must never follow HTTP redirects.
 */
export const OFFICIAL_NOVELAI_ORIGIN = 'https://image.novelai.net';

function parsedEndpoint(raw, name) {
    let url;
    try { url = new URL(String(raw || '').trim()); }
    catch { throw new Error(name + ': укажи полный корректный адрес сервера.'); }
    if (!['https:', 'http:'].includes(url.protocol)
        || url.username || url.password || url.search || url.hash
        || /[\u0000-\u001f\u007f\\]/.test(String(raw || ''))) {
        throw new Error(name + ': адрес не должен содержать логин, пароль, параметры, фрагменты или обратные слеши.');
    }
    return url;
}

/** The NovelAI bearer must never leave the single, official HTTPS origin. */
export function officialNovelAIEndpoint(raw) {
    const url = parsedEndpoint(raw, 'NovelAI');
    if (url.protocol !== 'https:' || url.origin !== OFFICIAL_NOVELAI_ORIGIN
        || !['/', '/ai/generate-image'].includes(url.pathname)) {
        throw new Error('Безопасность: токен NovelAI разрешено отправлять только на https://image.novelai.net. Удали сторонний endpoint.');
    }
    return OFFICIAL_NOVELAI_ORIGIN;
}

/**
 * A proxy that speaks the language of NovelAI: the address before /ai/generate-image. It has a key of its own,
 * the token of the NovelAI account never goes there.
 */
export function novelAIProxyBase(raw) {
    let text = String(raw || '').trim();
    if (!text) throw new Error('Впиши адрес прокси.');
    if (!/^[a-z][a-z\d+.-]*:\/\//i.test(text)) {
        const host = text.match(/^(\[[^\]]*\]|[^/:]*)/)[0];
        text = (isHomeHost(host) ? 'http://' : 'https://') + text;
    }
    const url = parsedEndpoint(text, 'Прокси NovelAI');
    if (url.protocol !== 'https:' && !isHomeHost(url.hostname)) throw new Error('Адрес прокси должен начинаться с https://, иначе ключ уйдёт без шифрования.');
    if (/(?:^|\.)novelai\.net$/i.test(url.hostname)) throw new Error('Это адрес самого NovelAI. Для него выбери «Официальный».');
    // An address copied for another kind of request leads to the same server.
    return url.origin + url.pathname.replace(/\/{2,}/g, '/').replace(/\/$/, '').replace(/\/(?:v\d+(?:\/.*)?|ai\/generate-image)$/i, '');
}

/**
 * Direct OpenAI-compatible endpoints are optional user-owned provider addresses.
 * HTTP is allowed only for browser-local servers; all remote API calls require HTTPS.
 */
export function directTextOrigin(raw) {
    const url = parsedEndpoint(raw, 'Текстовый API');
    const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname.toLowerCase());
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))
        throw new Error('Безопасность: внешний API должен использовать HTTPS. HTTP разрешён только для localhost/127.0.0.1/[::1].');
    if (/\/(?:\.\.|%2e%2e)(?:\/|$)/i.test(url.pathname))
        throw new Error('Текстовый API: некорректный путь.');
    return url.origin;
}

/** Origin explicitly confirmed by the user in the connection dialog. */
export function requireTrustedDirectEndpoint(endpoint, approvedOrigin) {
    const origin = directTextOrigin(endpoint);
    if (origin !== String(approvedOrigin || '')) {
        throw new Error('Безопасность: адрес API не подтверждён. Открой настройки текстовой модели и разреши именно этот сервер, прежде чем отправлять ключ или текст.');
    }
    return origin;
}

export function credentialRequestOptions(options = {}) {
    return {
        ...options,
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
    };
}

/** This computer or the home network: plain http is usual there. */
export function isHomeHost(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (host.includes(':')) return host === '::1' || /^f[cd]|^fe[89ab]|^::ffff:/.test(host);
    return host === 'localhost' || /\.(?:localhost|local|lan|home|internal)$/.test(host) || !host.includes('.')
        || /^(?:0|10|127)\.|^192\.168\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host);
}

/**
 * The link to a picture that an image service has sent. It may lead to any site, that is how the services work,
 * but not into the home network of the player, unless the service itself lives there.
 */
export function pictureLink(link, endpoint, pageOrigin = globalThis.location?.origin) {
    const from = new URL(endpoint);
    let url;
    try { url = new URL(String(link).trim(), from); } catch { throw new Error('Сервис прислал неправильную ссылку на картинку.'); }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Сервис прислал неправильную ссылку на картинку.');
    const own = item => isHomeHost(item.hostname) || item.origin === pageOrigin;
    if (own(url) && !own(from)) throw new Error('Безопасность: сервис прислал ссылку, которая ведёт на твой компьютер или в домашнюю сеть. SP Imagen её не открывает.');
    return url.href;
}

/** What the number of an error usually means and what the player can do about it. */
export function httpHint(status) {
    if (status === 401 || status === 403) return ' Сервис не принял ключ: проверь, что он вписан целиком и подходит к этому адресу.';
    if (status === 402) return ' На счёте сервиса кончились деньги или кредиты.';
    if (status === 404 || status === 405) return ' По этому адресу ничего нет или такой модели не знают: проверь адрес (часто забывают /v1) и название модели.';
    if (status === 429) return ' Слишком много запросов или кончился лимит. Подожди немного и повтори.';
    if (status >= 500) return ' Это неполадка на стороне сервиса. Попробуй чуть позже.';
    return '';
}

/** The words of a service are shown to the player, but without the key and without the prompt it repeats. */
export function hideSecrets(text, { keys = [], prompt = '' } = {}) {
    let out = String(text ?? '');
    for (const key of keys) { const value = String(key ?? '').trim(); if (value.length > 5) out = out.split(value).join('•••'); }
    const said = String(prompt || '').trim();
    if (said.length > 30) for (const form of [said, JSON.stringify(said).slice(1, -1)]) out = out.split(form).join('…');
    return out.replace(/\b(Bearer|Basic)\s+[\w.~+/=-]{8,}/gi, '$1 •••').replace(/\b(?:sk-|pst-|AIza)[\w-]{12,}/g, '•••');
}

/** Never silently load externally hosted chat/gallery images as tracking pixels. */
export function isLocalGalleryImage(source, pageOrigin) {
    if (typeof source !== 'string' || !source || source.length > 55 * 1024 * 1024) return false;
    if (/^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(source)) return true;
    if (/^data:|^blob:|^javascript:|^\/\/|\\/.test(source)) return false;
    try {
        const base = new URL(String(pageOrigin || globalThis.location?.origin || ''));
        const url = new URL(source, base);
        return (base.protocol === 'https:' || base.protocol === 'http:')
            && url.origin === base.origin
            && (url.protocol === 'https:' || url.protocol === 'http:')
            && !url.username && !url.password;
    } catch { return false; }
}
