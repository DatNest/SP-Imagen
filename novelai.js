import { stylePicture } from './style-pictures.js';
import { isFavorite } from './image-style-selection.js';
import { extractNovelAiPng, imageBlobDataUrl } from './zip-image.js';
import { OFFICIAL_NOVELAI_ORIGIN, officialNovelAIEndpoint, novelAIProxyBase, credentialRequestOptions } from './security-network.js';
import { NATIVE_PATH, PLAIN_PATH, askProxy, pictureOf, plainBody, proxyWords, refusalKind, textOf } from './novelai-proxy.js';
export const NOVELAI_MODELS = Object.freeze({
    'nai-diffusion-5-full': 'NAI V5 Full',
    'nai-diffusion-5-full-medium': 'NAI V5 Full Medium',
    'nai-diffusion-5-curated': 'NAI V5 Curated',
    'nai-diffusion-4-5-full': 'NAI V4.5 Full',
    'nai-diffusion-4-5-curated': 'NAI V4.5 Curated',
});

export const NOVELAI_SAMPLERS = Object.freeze({
    k_euler_ancestral: 'Euler Ancestral',
    k_euler: 'Euler',
    k_dpmpp_2m: 'DPM++ 2M',
    k_dpmpp_2m_sde: 'DPM++ 2M SDE',
    k_dpmpp_2s_ancestral: 'DPM++ 2S Ancestral',
    k_dpmpp_sde: 'DPM++ SDE',
});

/** The key of the way that is switched on: the account of NovelAI or a proxy. The two are never mixed. */
export const novelAIKey = settings => String((settings?.proxyOn === true ? settings.proxyKey : settings?.apiKey) || '').trim();

export const MEDIUM_MODEL = 'nai-diffusion-5-full-medium';
export const V5_FULL_MODEL = 'nai-diffusion-5-full';
export const NOVELAI_MODEL_CHOICES = Object.freeze(Object.fromEntries(Object.entries(NOVELAI_MODELS).filter(([id])=>id!==MEDIUM_MODEL)));
export function novelAIModelControls(model){
    return {model:model===MEDIUM_MODEL?V5_FULL_MODEL:model,effort:model===MEDIUM_MODEL?'medium':'high'};
}
export function novelAIModelFromControls(model,effort){
    return model===V5_FULL_MODEL&&effort==='medium'?MEDIUM_MODEL:model;
}
export function normalizeNovelAIMode(mode){return mode==='furry'?'furry':'anime';}
export function applyNovelAIMode(prompt,mode){
    // Furry mode is the documented dataset prefix, not an undocumented API flag.
    if(mode!=='furry')return prompt;
    return /^\s*fur dataset\s*,/i.test(prompt)?prompt:'fur dataset, '+prompt;
}
export const QUALITY_PRESETS={none:'Off',light:'Light',standard:'Standard'};
export const UC_PRESETS={none:'None',light:'Light',heavy:'Heavy',human:'Human Focus',furry:'Furry Focus'};
export const ASPECT_POLICIES={legacy:'Прежний формат чата',auto:'На выбор модели',rotation:'Ротация','1:1':'1:1 · квадрат','2:3':'2:3 · вертикальный','3:2':'3:2 · горизонтальный','9:16':'9:16 · высокий','16:9':'16:9 · широкий'};
export const normalizeAspectPolicy=v=>Object.hasOwn(ASPECT_POLICIES,v)?v:'legacy';
const PRESET_KEYS=['model','mode','resolution','steps','cfgScale','cfgRescale','sampler','noiseSchedule','seed','skipCfgAboveSigma','negativePrompt','qualityPreset','ucPreset','aspectPolicy','complexity','transparentBackground'];
export function sanitizeStylePreset(value){
    if(!value||typeof value!=='object'||!value.settings||typeof value.settings!=='object')return undefined;
    const provider=['naistera','universal'].includes(value.provider)?value.provider:'novelai';
    const settings={};
    for(const key of PRESET_KEYS)if(Object.hasOwn(value.settings,key))settings[key]=value.settings[key];
    return {provider,settings};
}
const DIMENSIONS = Object.freeze({
    small: { '1:1': [640, 640], '2:3': [512, 768], '3:2': [768, 512], '9:16': [448, 832], '16:9': [832, 448] },
    normal: { '1:1': [1024, 1024], '2:3': [832, 1216], '3:2': [1216, 832], '9:16': [768, 1344], '16:9': [1344, 768] },
    big: { '1:1': [1472, 1472], '2:3': [1024, 1536], '3:2': [1536, 1024], '9:16': [1088, 1920], '16:9': [1920, 1088] },
});

export function defaultNovelAISettings() {
    return {
        enabled: true,
        endpoint: OFFICIAL_NOVELAI_ORIGIN,
        apiKey: '',
        proxyOn: false,
        proxyEndpoint: '',
        proxyKey: '',
        proxyRoute: 'native',
        model: 'nai-diffusion-5-full',
        mode: 'anime',
        neverSpendAnlas: true,
        fitClothes: true,
        resolution: 'normal',
        steps: 23,
        cfgScale: 7,
        cfgRescale: 0,
        sampler: 'k_euler_ancestral',
        noiseSchedule: 'karras',
        seed: -1,
        skipCfgAboveSigma: 0,
        negativePrompt: '',
        qualityPreset:'none',ucPreset:'none',aspectPolicy:'legacy',complexity:'none',transparentBackground:false,
        styles: [],
        activeStyleId: '',
    };
}

// Accept decimal comma from localized input and older stored profiles, but never
// coerce a blank, null, boolean or malformed value to zero.
export function parseCfgNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    if (typeof value !== 'string') return NaN;
    const text = value.trim();
    if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) return NaN;
    return Number(text.replace(',', '.'));
}

function cfgInRange(value, max) {
    const n = parseCfgNumber(value);
    return Number.isFinite(n) && n >= 0 && n <= max;
}

export function cfgValidationErrors(settings) {
    const errors = [];
    if (!cfgInRange(settings.cfgScale, 10)) errors.push('CFG scale: от 0 до 10.');
    if (!cfgInRange(settings.cfgRescale, 1)) errors.push('CFG rescale: от 0 до 1.');
    return errors;
}

// Keep valid historical parameters on regeneration. Only a damaged historical
// CFG field may fall back to the current valid setting.
export function resolveSnapshotCfg(saved, snapshot) {
    const merged = { ...snapshot };
    for (const [key, max] of [['cfgScale', 10], ['cfgRescale', 1]]) {
        if (Object.hasOwn(merged, key) && !cfgInRange(merged[key], max) && cfgInRange(saved[key], max)) {
            merged[key] = parseCfgNumber(saved[key]);
        }
    }
    return merged;
}

export function normalizeNovelAISettings(value) {
    const defaults = defaultNovelAISettings();
    const input = value && typeof value === 'object' ? value : {};
    const settings = { ...defaults, ...input };
    settings.enabled = true;
    settings.neverSpendAnlas = settings.neverSpendAnlas !== false;
    settings.fitClothes = settings.fitClothes !== false;
    settings.endpoint = String(settings.endpoint || defaults.endpoint).trim().replace(/\/+$/, '');
    settings.apiKey = String(settings.apiKey || '').trim();
    settings.proxyOn = settings.proxyOn === true;
    for (const key of ['proxyEndpoint', 'proxyKey']) settings[key] = String(settings[key] || '').trim();
    settings.proxyRoute = settings.proxyRoute === 'plain' ? 'plain' : 'native';
    if (!Object.hasOwn(NOVELAI_MODELS, settings.model)) settings.model = defaults.model;
    settings.mode = normalizeNovelAIMode(settings.mode);
    settings.qualityPreset=Object.hasOwn(QUALITY_PRESETS,settings.qualityPreset)?settings.qualityPreset:'none';
    settings.ucPreset=Object.hasOwn(UC_PRESETS,settings.ucPreset)?settings.ucPreset:'none';
    settings.aspectPolicy=normalizeAspectPolicy(settings.aspectPolicy);
    settings.complexity=['none','low','medium','high','ultra'].includes(settings.complexity)?settings.complexity:'none';
    settings.transparentBackground=settings.transparentBackground===true;
    if (!Object.hasOwn(DIMENSIONS, settings.resolution)) settings.resolution = defaults.resolution;
    if (!Object.hasOwn(NOVELAI_SAMPLERS, settings.sampler)) settings.sampler = defaults.sampler;
    for (const key of ['steps', 'seed', 'skipCfgAboveSigma']) settings[key] = Number(settings[key]);
    for (const key of ['cfgScale', 'cfgRescale']) settings[key] = parseCfgNumber(settings[key]);
    settings.negativePrompt = String(settings.negativePrompt || '').trim();
    settings.styles = Array.isArray(settings.styles) ? settings.styles.map((style, index) => {
        const picture = stylePicture(style), preset = sanitizeStylePreset(style?.preset);
        return {
        id: String(style?.id || `spi-style-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`),
        name: String(style?.name || '').trim() || `Стиль ${index + 1}`,
        value: String(style?.value || '').trim(),
        ...(picture?{picture}:{}),
        ...(isFavorite(style)?{favorite:style.favorite}:{}),
        ...(preset?{preset}:{}),
        };
    }) : [];
    if (!settings.styles.some(style => style.id === settings.activeStyleId)) settings.activeStyleId = '';
    return settings;
}

function resolveRequestSettings(input) {
    const settings = normalizeNovelAISettings(input);
    const medium = settings.model === MEDIUM_MODEL;
    // A proxy does not spend the Anlas of the player: there the size and the steps are the ones they have set.
    if (settings.neverSpendAnlas && !settings.proxyOn) {
        settings.resolution = 'normal';
        settings.steps = settings.model.startsWith('nai-diffusion-4-5-') ? 28 : 23;
    }
    if (medium) {
        settings.steps = 14;
        settings.sampler = 'k_euler_ancestral';
        settings.cfgRescale = 0;
        settings.skipCfgAboveSigma = 0;
    }
    return settings;
}

function splitCharacterPrompts(prompt, baseLettering = false) {
    const source = String(prompt || '');
    // Test profiles store Text: at the end of the editable full prompt.
    // NovelAI expects that single block at the end of base_caption, not char_captions.
    const textAt = baseLettering ? source.search(/\r?\n[ \t]*\r?\nText:/u) : -1;
    const visual = textAt < 0 ? source : source.slice(0, textAt);
    const [base = '', ...characters] = visual.split(/\\?\|/u).map(part => part.trim());
    return { base: textAt < 0 ? base : base + source.slice(textAt), characters };
}

function validate(settings, aspectRatio) {
    const errors = [];
    if (!novelAIKey(settings)) errors.push(settings.proxyOn ? 'Укажи ключ прокси NovelAI.' : 'Укажи постоянный API-токен NovelAI.');
    if (!Object.hasOwn(NOVELAI_MODELS, settings.model)) errors.push('Выбери модель NovelAI.');
    if (!DIMENSIONS[settings.resolution]?.[aspectRatio]) errors.push('Выбери поддерживаемый размер и формат.');
    if (!Number.isInteger(settings.steps) || settings.steps < 1 || settings.steps > 50) errors.push('Steps: целое число от 1 до 50.');
    errors.push(...cfgValidationErrors(settings));
    if (!Number.isInteger(settings.seed) || settings.seed < -1 || settings.seed > 4294967295) errors.push('Seed: -1 или число до 4294967295.');
    if (!Object.hasOwn(NOVELAI_SAMPLERS, settings.sampler)) errors.push('Выбери sampler.');
    if (!settings.model.startsWith('nai-diffusion-5-') && !['native', 'karras', 'exponential', 'polyexponential'].includes(settings.noiseSchedule)) errors.push('Выбери noise schedule.');
    if (errors.length) throw new Error(errors.join(' '));
}

export function qualityTags(settings){
 if(settings.qualityPreset==='none')return '';
 if(settings.model.startsWith('nai-diffusion-5-'))return 'very aesthetic, '+(settings.qualityPreset==='light'?'amazing quality':'masterpiece')+', no text';
 return settings.model.endsWith('curated')?'location, masterpiece, no text, -0.8::feet::, rating:general':'location, very aesthetic, masterpiece, no text';
}
export function undesiredPresetTags(settings){
 const v5=settings.model.startsWith('nai-diffusion-5-'),curated=settings.model.endsWith('curated');
 const heavy=(v5||!curated?'lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page':'blurry, lowres, upscaled, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, halftone, multiple views, logo, too many watermarks, negative space, blank page');
 const light=v5?'lowres, bad hands, bad anatomy, artistic error, sepia, white haze, worst quality, very displeasing, jpeg artifacts, 0::ai-generated::':curated?'blurry, lowres, upscaled, artistic error, scan artifacts, jpeg artifacts, logo, too many watermarks, negative space, blank page':'lowres, artistic error, scan artifacts, worst quality, bad quality, jpeg artifacts, multiple views, very displeasing, too many watermarks, negative space, blank page';
 const furry='{worst quality}, distracting watermark, unfinished, bad quality, {widescreen}, upscale, {sequence}, {{grandfathered content}}, blurred foreground, chromatic aberration, sketch, everyone, [sketch background], simple, [flat colors], ych (character), outline, multiple scenes, [[horror (theme)]], comic';
 return settings.ucPreset==='heavy'?heavy:settings.ucPreset==='light'?light:settings.ucPreset==='human'?heavy+', @_@, mismatched pupils, glowing eyes, bad anatomy'+(!v5&&curated?', bad hands':''):settings.ucPreset==='furry'&&(v5||!curated)?furry:'';
}
function appendBaseQuality(base,tags){
 if(!tags)return base;
 const at=base.search(/\r?\n[ \t]*\r?\nText:/u);
 return at<0?[base,tags].filter(Boolean).join(', '):[base.slice(0,at),tags].filter(Boolean).join(', ')+base.slice(at);
}
function buildParameters(settings, prompt, negativePrompt, aspectRatio, profileId, baseLettering) {
    validate(settings, aspectRatio);
    const positive = splitCharacterPrompts(prompt, baseLettering ?? ['snapshot','comic','story_page','custom_test_snapshot','custom_test_comic','custom_test_story_page'].includes(profileId));
    const medium = settings.model === MEDIUM_MODEL;
    // V5 Full Medium has fixed Undesired Content in NovelAI itself.
    // Do not inject custom/Heavy tags such as 'multiple views' in its payload.
    positive.base=appendBaseQuality(positive.base,[qualityTags(settings),settings.model.startsWith('nai-diffusion-5-')&&settings.complexity!=='none'?settings.complexity+' complexity':'',settings.model.startsWith('nai-diffusion-5-')&&settings.transparentBackground?'transparent background':''].filter(Boolean).join(', '));
    const negative = splitCharacterPrompts(medium ? '' : [undesiredPresetTags(settings),negativePrompt].filter(Boolean).join(', '));
    const maxCharacters = settings.model.startsWith('nai-diffusion-5-') ? 22 : 6;
    if (Math.max(positive.characters.length, negative.characters.length) > maxCharacters) throw new Error(`Эта модель поддерживает до ${maxCharacters} отдельных секций персонажей.`);
    const caption = (base, characters) => ({
        base_caption: base,
        char_captions: characters.map(char_caption => ({ char_caption, centers: [{ x: 0.5, y: 0.5 }] })),
    });
    const [width, height] = DIMENSIONS[settings.resolution][aspectRatio];
    const seed = settings.seed < 0 ? Math.floor(Math.random() * 4294967296) : settings.seed;
    const parameters = {
        params_version: 4, width, height, steps: settings.steps, scale: settings.cfgScale,
        cfg_rescale: settings.cfgRescale, sampler: settings.sampler, noise_schedule: settings.noiseSchedule,
        seed, n_samples: 1, negative_prompt: negative.base, qualityToggle: false,
        ucPreset: medium ? 0 : settings.model.startsWith('nai-diffusion-5-') ? 4 : 3, deliberate_euler_ancestral_bug: false, prefer_brownian: true,
        skip_cfg_above_sigma: settings.skipCfgAboveSigma || null,
        v4_prompt: { caption: caption(positive.base, positive.characters), use_coords: false, use_order: true },
        v4_negative_prompt: {
            caption: caption(negative.base, Array.from({ length: Math.max(positive.characters.length, negative.characters.length) }, (_, index) => negative.characters[index] || '')),
            legacy_uc: false,
        },
    };
    if (settings.model.startsWith('nai-diffusion-5-')) { delete parameters.noise_schedule; delete parameters.skip_cfg_above_sigma; }
    if (medium) delete parameters.cfg_rescale;
    return { parameters, basePrompt: positive.base };
}

function requestUrl(settings) {
    // Reject tampered saved settings, then use the canonical URL.
    officialNovelAIEndpoint(settings.endpoint);
    return OFFICIAL_NOVELAI_ORIGIN + '/ai/generate-image';
}

/**
 * What the answer of NovelAI means and what to do about it. The words of the server only choose the hint:
 * they may repeat the key or the prompt, so they never reach the screen.
 */
export function novelAIProblem(status, said = '', drawing = true) {
    const text = String(said), code = ' (NovelAI ответил: ' + status + ')';
    if (status === 401) return 'NovelAI не принял токен. Скорее всего, он устарел или вписан не целиком. Создай в аккаунте NovelAI новый постоянный токен (он начинается с pst-) и вставь его в «Художник».' + code;
    if (status === 402 || /not enough anlas|insufficient (?:anlas|credits|training steps)/i.test(text)) return (/subscription/i.test(text) && !/anlas/i.test(text)
        ? 'Для этой картинки NovelAI нужна активная подписка. Проверь, не закончилась ли она.'
        : 'Кончились Anlas, или нет активной подписки NovelAI. Без Anlas рисуют подписка Opus, размер Normal и не больше 28 steps.') + code;
    if (status === 403) return 'NovelAI отказал в доступе. Проверь, что аккаунту доступна выбранная модель и что токен от него. Иногда так отвечает защита сайта: тогда помогает сменить или выключить VPN.' + code;
    if (status === 429 || /concurrent/i.test(text)) return (/concurrent/i.test(text)
        ? 'NovelAI уже рисует другую картинку с этого аккаунта, а вторую одновременно не берёт. Дождись её и повтори.'
        : 'Слишком частые запросы к NovelAI, или с этого аккаунта уже рисуется другая картинка. Подожди минуту и повтори.') + code;
    if (status === 400 || status === 422) return 'NovelAI не понял запрос: что-то в настройках не подходит выбранной модели. Проверь в стиле модель, размер, Steps, CFG и sampler, а если промпт очень длинный, сократи его.' + code;
    if (status === 404) return 'NovelAI не знает такой модели или адреса. Выбери в стиле другую модель.' + code;
    if (status === 409) return 'У NovelAI сбой при рисовании этой картинки. Повтори, а если не поможет, выбери другой seed или немного поменяй промпт.' + code;
    if (status >= 500) return 'Неполадка на стороне NovelAI, твои настройки ни при чём. Попробуй через несколько минут.' + code;
    return (drawing ? 'NovelAI не нарисовал картинку.' : 'Не удалось проверить подписку NovelAI.') + ' Проверь подписку и настройки в кабинете NovelAI.' + code;
}
/** A proxy has rules of its own, so its own words are shown, without the key and the prompt in them. */
export function proxyProblem(status, said = '', secrets = {}) {
    const words = proxyWords(said, secrets), kind = refusalKind(status, words);
    const hint = kind === 'plan' ? 'Ключ в порядке, но эта модель не входит в твой тариф прокси. Выбери в стиле другую модель.'
        : kind === 'model' ? 'Прокси не знает такую модель. Выбери в стиле другую.'
        : kind === 'long' ? 'Промпт для этого прокси слишком длинный. Сократи его или стиль.'
        : status === 401 ? 'Прокси не принял ключ. Нужен ключ именно от прокси, а не токен NovelAI.'
        : status === 403 ? 'Прокси отказал в доступе. Проверь ключ (нужен именно от прокси, а не токен NovelAI) и входит ли модель стиля в твой тариф.'
        : status === 402 ? 'На счёте прокси кончились деньги или кредиты.'
        : status === 404 || status === 405 ? 'По этому адресу картинки не рисуют, или прокси не знает такую модель. Проверь адрес и модель в стиле.'
        : status === 429 ? 'Слишком много запросов, или кончился лимит прокси. Подожди немного и повтори.'
        : status === 400 || status === 422 ? 'Прокси не подошло что-то из настроек стиля. Чаще всего это Steps больше 28, размер Big или модель.'
        : status >= 500 ? 'Неполадка на стороне прокси. Попробуй через несколько минут.' : 'Прокси не нарисовал картинку.';
    return hint + (words ? ' Ответ прокси: «' + words + '».' : '') + ' (Прокси ответил: ' + status + ')';
}
async function problemOf(response, drawing) {
    let said = '';
    try { said = (await response.text()).slice(0, 4000); } catch { /* the number is enough */ }
    return Object.assign(new Error(novelAIProblem(response.status, said, drawing)), { status: response.status });
}

async function fetchWithTimeout(url, options, timeoutMs, outerSignal) {
    const controller = new AbortController();
    const abort = () => controller.abort(outerSignal?.reason);
    if (outerSignal?.aborted) abort();
    else outerSignal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => controller.abort(new DOMException('Время ожидания NovelAI истекло.', 'TimeoutError')), timeoutMs);
    let answered = false;
    try {
        const response = await fetch(url, credentialRequestOptions({ ...options, signal: controller.signal }));
        answered = true;
        return response;
    }
    catch (error) {
        if (controller.signal.aborted && !outerSignal?.aborted) throw new Error('Время ожидания NovelAI истекло. Повтори запуск.');
        if (outerSignal?.aborted) throw error;
        // A browser TypeError (Failed to fetch) has no HTTP response. Never retry a billed image POST:
        // the server may already have accepted it before the connection was lost.
        if (error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(String(error?.message || error))) {
            const stage = /\/user\/subscription(?:\?|$)/.test(String(url)) ? 'проверки подписки' : 'генерации изображения';
            let host = 'сервером NovelAI';
            try { host = new URL(url).origin; } catch {}
            throw new Error('NovelAI: Failed to fetch на этапе ' + stage + ' (' + host + '). Браузер не получил HTTP-ответ. Проверь адрес API, сеть, VPN/прокси и CORS в Console → Network. Автоматического повторного списания Anlas не будет.', { cause: error });
        }
        throw error;
    } finally {
        clearTimeout(timer);
        // After the answer the picture is still coming: stopping has to work for it too.
        if (!answered) outerSignal?.removeEventListener('abort', abort);
    }
}

export async function checkNovelAISubscription(input, signal) {
    // The subscription belongs to the account: this question never goes to a proxy.
    const settings = { ...normalizeNovelAISettings(input), proxyOn: false };
    if (!settings.apiKey) throw new Error('Сначала укажи API-токен NovelAI.');
    officialNovelAIEndpoint(settings.endpoint);
    const url = new URL(requestUrl(settings));
    url.pathname = url.pathname.replace(/\/ai\/generate-image$/, '/user/subscription');
    const response = await fetchWithTimeout(url, { cache: 'no-store', headers: { Authorization: `Bearer ${settings.apiKey}`, Accept: 'application/json' } }, 15000, signal);
    if (!response.ok) throw await problemOf(response, false);
    return await response.json();
}

async function verifyFreeAccess(settings, signal) {
    const subscription = await checkNovelAISubscription(settings, signal);
    if (settings.resolution !== 'normal' || settings.steps > 28) throw new Error('Защита Anlas: бесплатная генерация требует Normal и не больше 28 steps.');
    if (subscription?.active !== true || subscription.tier !== 3 || !Number.isFinite(subscription.expiresAt) || subscription.expiresAt * 1000 <= Date.now()) {
        throw new Error('Защита Anlas требует активную подписку NovelAI Opus. Можно выключить защиту в настройках подключения.');
    }
    const usage = subscription.usage;
    const regular = usage?.isNegative === false && Number.isFinite(usage.percent) && usage.percent > 0;
    if (settings.model.startsWith('nai-diffusion-5-') && !regular) throw new Error('Защита Anlas: бесплатный лимит V5 исчерпан или его состояние неизвестно.');
}

const proxyHabits = new Map();
/** The address or the key has changed: what the proxy refused before is asked about again. */
export const forgetProxyHabits = () => proxyHabits.clear();
/** Medium has a fixed number of steps. On V5 Full the steps are those of the player, or the usual ones. */
const fullInsteadOfMedium = input => resolveRequestSettings({ ...input, model: V5_FULL_MODEL, steps: Number(input?.steps) === 14 ? defaultNovelAISettings().steps : input?.steps });
/**
 * A refusal costs nothing, so a proxy without the address of NovelAI is asked in the ordinary way, and one without Medium
 * draws with V5 Full. After a lost connection nothing is sent again: that picture may be paid for.
 */
async function drawThroughProxy({ input, settings: wanted, prompt, build, signal, onStep }) {
    if (!wanted.proxyKey) throw new Error('Укажи ключ прокси NovelAI.');
    const base = novelAIProxyBase(wanted.proxyEndpoint), owner = base + '\n' + wanted.proxyKey;
    const now = { plain: false, bare: false, noMedium: false, ...proxyHabits.get(owner) };
    const secrets = { keys: [wanted.proxyKey], prompt };
    onStep?.('draw');
    for (;;) {
        const settings = now.noMedium && wanted.model === MEDIUM_MODEL ? fullInsteadOfMedium(input) : wanted;
        const { parameters, basePrompt } = build(settings), plain = now.plain || settings.proxyRoute === 'plain';
        const url = base + (plain ? PLAIN_PATH : NATIVE_PATH);
        const body = plain ? plainBody((now.bare ? '' : 'novelai/') + settings.model, parameters) : { action: 'generate', model: settings.model, input: basePrompt || prompt, parameters };
        secrets.prompts = [body.prompt, body.input, body.negative_prompt, parameters.negative_prompt, ...parameters.v4_prompt.caption.char_captions.map(item => item.char_caption)];
        const answer = await askProxy(url, { key: settings.proxyKey, signal, body });
        // A page of a site instead of an answer: there is no such address here, and nothing was drawn.
        const page = answer.ok && /^\s*</.test(textOf(answer.bytes.slice(0, 64)));
        if (page && !plain) { now.plain = true; continue; }
        if (answer.ok) {
            onStep?.('process');
            const src = await pictureOf(answer.bytes, { url, signal, secrets });
            proxyHabits.set(owner, now);
            const notice = [settings !== wanted ? 'У этого прокси нет модели Medium, поэтому рисую на V5 Full.' : '',
                now.plain ? 'У этого прокси нет входа NovelAI, поэтому рисую через обычный адрес: все герои идут одним промптом.' : ''].filter(Boolean).join(' ');
            return { src, seed: parameters.seed, settings, ...(notice ? { notice } : {}) };
        }
        const said = textOf(answer.bytes), kind = refusalKind(answer.status, proxyWords(said, secrets));
        if (!plain && !kind && [404, 405].includes(answer.status)) now.plain = true;
        else if (plain && kind === 'model' && !now.bare) now.bare = true;
        else if (kind === 'model' && settings.model === MEDIUM_MODEL) { now.noMedium = true; now.bare = false; }
        else throw Object.assign(new Error(proxyProblem(answer.status, said, secrets)), { status: answer.status });
    }
}
/** What the proxy has for the player. Nothing is drawn. `null`: it does not show a list of its models. */
export async function novelAIProxyModels({ endpoint, key, signal }) {
    const answer = await askProxy(novelAIProxyBase(endpoint) + '/v1/models', { key, signal, timeoutMs: 15000 });
    if ([401, 403].includes(answer.status) || answer.status >= 500) throw new Error(proxyProblem(answer.status, textOf(answer.bytes), { keys: [key] }));
    let list = null;
    try { list = answer.ok ? JSON.parse(textOf(answer.bytes))?.data : null; } catch { /* a page instead of a list */ }
    if (!Array.isArray(list)) return null;
    const ids = list.filter(item => item?.is_available !== false).map(item => String(item?.id || '').split('/').pop());
    return Object.keys(NOVELAI_MODELS).filter(id => ids.includes(id));
}

/**
 * The words NovelAI would get for this picture, without a key and without sending anything:
 * the style, the mode and the quality tags in the common part, the characters after it, the whole negative.
 */
export function previewNovelAI({ settings: input, prompt, style = '', aspectRatio = '2:3', profileId, baseLettering }) {
    const settings = resolveRequestSettings(input);
    const combined = applyNovelAIMode([String(style || '').trim(), String(prompt || '').trim()].filter(Boolean).join(', '), settings.mode);
    const positive = splitCharacterPrompts(combined, baseLettering ?? ['snapshot','comic','story_page','custom_test_snapshot','custom_test_comic','custom_test_story_page'].includes(profileId));
    const v5 = settings.model.startsWith('nai-diffusion-5-'), medium = settings.model === MEDIUM_MODEL;
    positive.base = appendBaseQuality(positive.base, [qualityTags(settings), v5 && settings.complexity !== 'none' ? settings.complexity + ' complexity' : '', v5 && settings.transparentBackground ? 'transparent background' : ''].filter(Boolean).join(', '));
    const negative = splitCharacterPrompts(medium ? '' : [undesiredPresetTags(settings), settings.negativePrompt].filter(Boolean).join(', '));
    const [width, height] = DIMENSIONS[settings.resolution]?.[aspectRatio] || [];
    const negativeCharacters = Array.from({ length: Math.max(positive.characters.length, negative.characters.length) }, (_, index) => negative.characters[index] || '');
    // More heroes than the model takes: the request itself would be refused.
    return { base: positive.base, characters: positive.characters, negative: negative.base, negativeCharacters, model: NOVELAI_MODELS[settings.model] || settings.model, medium, width, height, limit: v5 ? 22 : 6 };
}

/** Sends the words as they are: no style, no quality or undesired tags, no complexity and no «fur dataset» of the style. */
export function exactNovelAISettings(input, negative) {
    return { ...input, mode: 'anime', qualityPreset: 'none', ucPreset: 'none', complexity: 'none', transparentBackground: false, negativePrompt: String(negative || '').trim() };
}

export async function generateNovelAI({ settings: input, prompt, style = '', aspectRatio = '2:3', profileId, baseLettering, signal, onStep }) {
    const settings = resolveRequestSettings(input);
    const combined = [String(style || '').trim(), String(prompt || '').trim()].filter(Boolean).join(', ');
    if (!combined) throw new Error('Промпт изображения пуст.');
    const fullPrompt = applyNovelAIMode(combined,settings.mode);
    const build = now => buildParameters(now, fullPrompt, now.negativePrompt, aspectRatio, profileId, baseLettering);
    if (settings.proxyOn) return await drawThroughProxy({ input, settings, prompt: fullPrompt, build, signal, onStep });
    const address = requestUrl(settings);
    const { parameters, basePrompt } = build(settings);
    if (settings.neverSpendAnlas) await verifyFreeAccess(settings, signal);
    onStep?.('draw');
    const response = await fetchWithTimeout(address, {
        method: 'POST',
        headers: { Authorization: `Bearer ${settings.apiKey}`, 'Content-Type': 'application/json', Accept: 'application/zip, application/octet-stream, application/json' },
        body: JSON.stringify({ action: 'generate', model: settings.model, input: basePrompt, parameters }),
    }, 600000, signal);
    if (!response.ok) throw await problemOf(response, true);
    onStep?.('process');
    const contentType = response.headers.get('content-type') || '';
    let src;
    if (/json/i.test(contentType)) {
        const data = await response.json();
        const image = data?.images?.[0]?.image ?? data?.images?.[0] ?? data?.data?.[0]?.b64_json;
        if (typeof image !== 'string' || !/^[A-Za-z\d+/=]+$/.test(image)) throw new Error('JSON NovelAI не содержит PNG в base64.');
        src = `data:image/png;base64,${image}`;
    } else {
        const png = await extractNovelAiPng(await response.arrayBuffer());
        src = await imageBlobDataUrl(png);
    }
    return { src, seed: parameters.seed, settings };
}
