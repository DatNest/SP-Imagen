// Theme integration for SP Imagen dialogs.
// Follow the active SillyTavern theme by default; use fixed colors only when
// the user explicitly chooses a custom SP Imagen palette.
import { NESS_THEME_DEFAULTS } from './shared-data.js';

const THEME_MODE_KEY = 'sp_imagen_ui_theme_mode';
const CUSTOM_THEME_KEY = 'sp_ness_ui_theme_v1';

const ACTIVE_THEME_TOKENS = Object.freeze({
    bg: 'var(--SmartThemeBlurTintColor, #1c1d23)',
    surface: 'color-mix(in srgb, var(--SmartThemeBlurTintColor, #24252d) 89%, var(--SmartThemeBodyColor, #edeaf1) 11%)',
    input: 'color-mix(in srgb, var(--SmartThemeBlurTintColor, #17181e) 92%, #000 8%)',
    border: 'var(--SmartThemeBorderColor, #3b3b46)',
    text: 'var(--SmartThemeBodyColor, #edeaf1)',
    muted: 'var(--SmartThemeEmColor, #a8a4b4)',
    accent: 'var(--SmartThemeQuoteColor, #c4b3db)',
    danger: 'var(--SmartThemeWarnColor, #df9d9f)',
});

export function normalizeNessTheme(value) {
    const theme = { ...NESS_THEME_DEFAULTS };
    for (const key of Object.keys(theme)) {
        if (/^#[0-9a-f]{6}$/i.test(value?.[key] || '')) theme[key] = value[key];
    }
    return theme;
}

export function loadNessTheme() {
    try {
        const global = globalThis.SillyTavern?.getContext?.()?.extensionSettings?.variables?.global;
        // Legacy custom colors should not override the active chat's theme
        // unless the user opts into SP Imagen's own palette in this release.
        if (global?.[THEME_MODE_KEY] !== 'custom') return null;
        const value = global[CUSTOM_THEME_KEY];
        return normalizeNessTheme(typeof value === 'string' ? JSON.parse(value) : value);
    } catch {
        return null;
    }
}

const SILLYTAVERN_COLOR_PROPERTIES = [
    '--SmartThemeBlurTintColor',
    '--SmartThemeBodyColor',
    '--SmartThemeBorderColor',
    '--SmartThemeQuoteColor',
    '--SmartThemeEmColor',
    '--SmartThemeWarnColor',
];

// One window asks for the colors of the page several times in a row, and after every change
// of the page the first answer costs a restyle of the whole chat. Nothing changes them in between.
let page = null;
function pageColors(doc) {
    const ask = globalThis.getComputedStyle;
    if (page?.doc === doc && page.ask === ask) return page;
    const body = ask(doc.body), root = ask(doc.documentElement), read = style => Object.fromEntries(SILLYTAVERN_COLOR_PROPERTIES.map(name => [name, style.getPropertyValue(name).trim()]));
    page = { doc, ask, body: read(body), root: read(root), scheme: body.colorScheme };
    setTimeout(() => { page = null; });
    return page;
}

function matchBodyScopedTheme(target) {
    // Viewport overlays intentionally live under <html> (not transformed <body>).
    // Some user themes put their CSS variables on body only. Carry those values
    // into the overlay so its colors still match the active chat's CSS theme.
    const doc = target?.ownerDocument;
    if (!doc?.body || !doc?.documentElement || typeof globalThis.getComputedStyle !== 'function') return;
    const { body, root } = pageColors(doc);
    for (const property of SILLYTAVERN_COLOR_PROPERTIES) {
        const bodyValue = body[property], rootValue = root[property];
        const wanted = bodyValue && bodyValue !== rootValue ? bodyValue : '';
        if (target.style.getPropertyValue(property) === wanted) continue;
        if (wanted) target.style.setProperty(property, wanted);
        else target.style.removeProperty(property);
    }
}


function parseCssRgb(value) {
    const source = String(value || '').trim();
    const hex = source.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const digits = hex[1].length === 3 ? [...hex[1]].map(c => c+c).join('') : hex[1];
        return [0,2,4].map(i => parseInt(digits.slice(i,i+2),16));
    }
    const rgb = source.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (rgb) return rgb.slice(1,4).map(Number);
    const srgb = source.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
    if (srgb) return srgb.slice(1,4).map(v=>Math.round(Number(v)*255));
    return null;
}
function relativeLuminance(rgb) {
    const channel = n => {const v=Math.min(255,Math.max(0,n))/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
    return rgb ? .2126*channel(rgb[0])+.7152*channel(rgb[1])+.0722*channel(rgb[2]) : null;
}
function contrastRatio(a,b) {
    const first=relativeLuminance(a),second=relativeLuminance(b);
    if(first===null||second===null)return 0;
    return (Math.max(first,second)+.05)/(Math.min(first,second)+.05);
}
// Respect readable theme colors; substitute a contrasting neutral only where needed.
// This changes rendered tokens without altering the user's saved palette.
export function readableNessColor(background,preferred='',secondary=false) {
    const bg=parseCssRgb(background),existing=parseCssRgb(preferred);
    if (!bg) return preferred || (secondary?'#d4d0d3':'#f8f6f2');
    if (existing && contrastRatio(bg,existing)>=4.5) return preferred;
    const dark=secondary?'#55515a':'#212026';
    const light=secondary?'#d4d0d3':'#f8f6f2';
    const preferredDark=contrastRatio(bg,parseCssRgb(dark))>=contrastRatio(bg,parseCssRgb(light));
    const choice=preferredDark?dark:light;
    if(contrastRatio(bg,parseCssRgb(choice))>=4.5)return choice;
    return contrastRatio(bg,[0,0,0])>=contrastRatio(bg,[255,255,255])?'#000000':'#ffffff';
}
const CONTRAST_SURFACES = Object.freeze({
    bg: 'var(--ness-bg)',
    surface: 'var(--ness-surface)',
    input: 'var(--ness-input)',
    accent: 'var(--ness-accent)',
    'library-card': 'color-mix(in srgb,var(--ness-bg) 84%,#754632)',
    'library-pane': 'color-mix(in srgb,var(--ness-bg) 88%,#643c31)',
    'library-list': 'color-mix(in srgb,var(--ness-bg) 89%,#523126)',
    'library-mode': 'color-mix(in srgb,var(--ness-bg) 76%,#754237)',
    'library-active': 'color-mix(in srgb,var(--ness-accent) 52%,#c88478)',
    'library-format': 'color-mix(in srgb,color-mix(in srgb,var(--ness-accent) 52%,#c88478) 34%,var(--ness-bg))',
    'library-chosen': 'color-mix(in srgb,color-mix(in srgb,var(--ness-accent) 52%,#c88478) 20%,var(--ness-bg))',
    'library-cream': 'color-mix(in srgb,var(--ness-text) 86%,#f2d7b3)',
});
/** Colors that follow from one palette: [property, value]. */
function measureReadableColors(doc, variables) {
    // The dialog shell can be themed before mounting. Resolve variables using
    // attached probes so themes scoped to the body are represented correctly.
    // Every read after a change makes the browser restyle the whole page, seconds with
    // a long chat on a phone. So all the probes are put up first and then read together.
    const holder = doc.createElement('span'), probe = css => { const node = doc.createElement('span'); node.style.cssText = css; holder.appendChild(node); return node; };
    holder.style.cssText = 'position:fixed;left:-9999px;top:-9999px;pointer-events:none;visibility:hidden;';
    for (const [key, value] of variables) holder.style.setProperty(key, value);
    const words = probe('background-color:var(--ness-bg);color:var(--ness-text)'), quiet = probe('color:var(--ness-muted)');
    const surfaces = Object.entries(CONTRAST_SURFACES).map(([key, expression]) => [key, probe('background-color:' + expression)]);
    const read = node => globalThis.getComputedStyle(node), found = [];
    doc.body.appendChild(holder);
    try {
        const bg = read(words).backgroundColor, originalText = read(words).color, originalMuted = read(quiet).color, known = Boolean(parseCssRgb(bg));
        const text = readableNessColor(bg, originalText), muted = readableNessColor(bg, originalMuted, true);
        if (known && text !== originalText) { found.push(['--ness-text', text]); holder.style.setProperty('--ness-text', text); }
        if (known && muted !== originalMuted) found.push(['--ness-muted', muted]);
        for (const [key, node] of surfaces) {
            const color = read(node).backgroundColor;
            if (!parseCssRgb(color)) continue;
            found.push(['--ness-contrast-' + key, readableNessColor(color, originalText)]);
            if (key === 'input') found.push(['--ness-contrast-input-muted', readableNessColor(color, originalMuted, true)]);
        }
        if (known) found.push(['color-scheme', relativeLuminance(parseCssRgb(bg)) > .25 ? 'light' : 'dark']);
        return found;
    } finally {
        holder.remove();
    }
}
// The palette rarely changes and every window asks for it several times.
const readable = new Map();
function applyReadableNessColors(target) {
    const doc = target?.ownerDocument;
    if (!doc?.body || typeof globalThis.getComputedStyle !== 'function') return;
    const names = [...SILLYTAVERN_COLOR_PROPERTIES, ...Object.keys(NESS_THEME_DEFAULTS).map(key => '--ness-' + key)];
    const variables = names.map(key => [key, target.style.getPropertyValue(key)]).filter(([, value]) => value);
    const { body, scheme } = pageColors(doc), key = JSON.stringify([variables, body, scheme]);
    let found = readable.get(key);
    if (!found) {
        found = measureReadableColors(doc, variables);
        if (readable.size > 20) readable.clear();
        readable.set(key, found);
    }
    for (const [name, value] of found) if (target.style.getPropertyValue(name) !== value) target.style.setProperty(name, value);
}

export function applyNessTheme(panel, theme) {
    const palette = theme ? normalizeNessTheme(theme) : ACTIVE_THEME_TOKENS;
    const targets = [panel];
    if (panel?.id === 'sp-imagen-review-panel' && panel.parentElement?.id === 'sp-imagen-review-overlay') {
        targets.push(panel.parentElement);
    }
    for (const target of targets) {
        if (!target?.style) continue;
        if (!theme) matchBodyScopedTheme(target);
        for (const [key, value] of Object.entries(palette)) {
            const name = `--ness-${key}`;
            if (target.style.getPropertyValue(name) !== value) target.style.setProperty(name, value);
        }
        applyReadableNessColors(target);
    }
}

function hexFromRgb(value, fallback) {
    if (!value || typeof value !== 'string') return fallback;
    const valueHex = value.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i);
    if (valueHex) {
        const v = valueHex[1];
        return ('#' + (v.length === 3 ? [...v].map(x => x + x).join('') : v)).toLowerCase();
    }
    const m = value.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)/i);
    if (!m) return fallback;
    return '#' + m.slice(1, 4).map(n => Math.min(255, Math.max(0, Math.round(Number(n)))).toString(16).padStart(2, '0')).join('');
}

export function activeNessThemeForEditor(D = globalThis.document) {
    const result = { ...NESS_THEME_DEFAULTS };
    const source = D?.body || D?.documentElement;
    if (!source || typeof globalThis.getComputedStyle !== 'function') return result;
    const colors = D.body && D.documentElement ? pageColors(D).body : null, computed = colors ? null : globalThis.getComputedStyle(source);
    const mapping = {
        bg: '--SmartThemeBlurTintColor',
        surface: '--SmartThemeBlurTintColor',
        input: '--SmartThemeBlurTintColor',
        border: '--SmartThemeBorderColor',
        text: '--SmartThemeBodyColor',
        muted: '--SmartThemeEmColor',
        accent: '--SmartThemeQuoteColor',
        danger: '--SmartThemeWarnColor',
    };
    for (const [key, property] of Object.entries(mapping)) {
        result[key] = hexFromRgb(colors ? colors[property] : computed.getPropertyValue(property), result[key]);
    }
    return result;
}

export function themeSettingsLocation() {
    const st = globalThis.SillyTavern?.getContext?.();
    if (!st?.extensionSettings || typeof st.saveSettingsDebounced !== 'function') {
        throw Error('Сохранение настроек интерфейса недоступно.');
    }
    st.extensionSettings.variables ||= {};
    st.extensionSettings.variables.global ||= {};
    return { st, global: st.extensionSettings.variables.global };
}

export const NESS_THEME_MODE_KEY = THEME_MODE_KEY;
export const NESS_CUSTOM_THEME_KEY = CUSTOM_THEME_KEY;
