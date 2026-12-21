import { activeLibraryForChat } from './library-versions.js';
import { PHONE_DIRECTOR_NAME, phoneDirectorPrompt } from './phone-director.js';
import { BRIDGE_KEY, createPhoneConnect, exposePhoneSettings, configurePhone } from './phone-adapter.js';
import { startQuickGuide, stopQuickGuide, makeGuideSteps, addFieldHelp } from './onboarding.js';
import { resolveImageStyle } from './image-style-selection.js';
import { mountMovablePresetSwitch } from './movable-preset-switch.js';
import { activeGenerationStyle, normalizeStylePresets, presetFromSettings, resolveGenerationPreset, publicGenerationSettings, selectPresetRatio } from './generation-presets.js';
import { PROFILE_KINDS, PROFILE_ASPECT_RATIOS, profileAspectRatio, normalizeProfileAspectRatio, PROFILE_SWITCHES, normalizeProfile, normalizeExtraRule, normalizeProfileStore, profileById, generationFormats, baseKindFor, migrateLegacyProfiles, promoteBuiltInProfiles, primaryProfileId, isStructuredDirectorPrompt, createCustomProfileExport, parseCustomProfileImport } from './profiles.js';
import { CODE_PROMPT_LABELS, CODE_PROMPT_DEFAULTS, resolveCodePrompt } from './code-prompts.js';
import { mountViewportOverlay } from './viewport-overlay.js';
import { applyNessTheme, loadNessTheme, activeNessThemeForEditor } from './theme-runtime.js';
import { eventSource, event_types, getRequestHeaders } from '../../../../script.js';
import { createLibraryStore, createLibraryFileTransport } from './library-persistence.js';
import { MASTER_LIBRARY_KEY, MASTER_BACKUP_KEY } from './shared-data.js';
import { createPromptJson, parsePromptJson, SP_IMAGEN_PROMPT_JSON_KEYS } from './prompt-json.js';
import { saveBase64AsFile } from '../../../utils.js';
import { createSpImagenRuntime } from './runtime.js';
import { createSpImagenLibraryRuntime } from './library-runtime.js';
import { installSpImagenMediaSlots } from './media-slots.js';
import { SP_IMAGEN_PROMPTS, SP_IMAGEN_RELEASE } from './official-prompts.js';
import { pageTextEnabled } from './page-text-mode.js';
import { experimentalProfileFor, experimentalDirectorPrompt, scrapbookDirectorPrompt, migrateScrapbookTemplates, SCRAPBOOK_PROFILE_MARKER, hasLoadedDirectorText } from './experimental-director.js';
import { decidePromptUpdate, DIRECTOR_MECHANICS_REVISION, directorSlots, directorUpdateMode, directorMechanicsWarnings, synchronizeDirectorProfiles, setDirectorUpdateMode, resetDirectorProfile } from './update-policy.js';
import { NAISTERA_MODELS, NAISTERA_ORIGIN, normalizeNaisteraSettings, validateNaisteraSettings, checkNaisteraConnection, generateNaistera, publicNaisteraSettings } from './naistera.js';
import { NOVELAI_MODELS, NOVELAI_MODEL_CHOICES, QUALITY_PRESETS, UC_PRESETS, ASPECT_POLICIES, V5_FULL_MODEL, MEDIUM_MODEL, novelAIModelControls, novelAIModelFromControls, NOVELAI_SAMPLERS, checkNovelAISubscription, defaultNovelAISettings, generateNovelAI, normalizeNovelAISettings, cfgValidationErrors } from './novelai.js';
import { TEXT_SAMPLING_FIELDS, defaultTextApiSettings, generateTextCompletion, listSillyTavernProfiles, normalizeTextApiSettings, reasoningRequestOptions, testSillyTavernProfile, testTextApi } from './text-api.js';
import { OFFICIAL_NOVELAI_ORIGIN, directTextOrigin, officialNovelAIEndpoint } from './security-network.js';
import { normalizeUniversalApiSettings, generateUniversalImage } from './universal-api.js';

const EXTENSION_KEY = 'spImagen';
const SP_IMAGEN_FOLDER = new URL('.',import.meta.url).pathname.split('/').filter(Boolean).pop();
// Change with every extension build. Including packaged hashes also detects changed shipped instructions.
const SP_IMAGEN_BUNDLE_VERSION = '2.9.104';
const PROFILE_LABELS = {
    sp_ness_snapshot_director: 'Snapshot',
    sp_ness_comic_director: 'Comic',
    sp_ness_story_page_director: 'Story Page',
};

let runtime;
let libraryRuntime;
let mediaSlots;
let initialized = false;
let initializing = false;
let initializationAttempts = 0;
let promptCenterOpen = false;
let hubChildOpen = false;
let activeHub = null;
// One modal lock shared by every top-level SP Imagen popup, including nested windows.
// Capture the original state once and restore only when the final modal is dismissed.
const expandedDialogs = new Set();
const originalBackgroundInert = new Map();
function syncModalBackground() {
    if (!expandedDialogs.size) {
        for (const [node, wasInert] of originalBackgroundInert) if (node.isConnected) node.inert = wasInert;
        originalBackgroundInert.clear();
        return;
    }
    for (const node of document.body.children) {
        if (!originalBackgroundInert.has(node)) originalBackgroundInert.set(node, node.inert);
        node.inert = true;
    }
}

const clone = value => JSON.parse(JSON.stringify(value));
const hash = async value => {
    const bytes = new TextEncoder().encode(String(value ?? ''));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
};

function context() {
    return SillyTavern.getContext();
}
const libraryStore=createLibraryStore({transport:createLibraryFileTransport({headers:getRequestHeaders}),legacy:()=>{
    const global=context()?.extensionSettings?.variables?.global||{};
    return {current:global[MASTER_LIBRARY_KEY],previous:global[MASTER_BACKUP_KEY]};
}});

// Import only persistent SP Imagen chat data from previous releases.
// The new namespace prevents collisions with old scripts; nothing is read from other extensions.
const migratedChats = new WeakSet();
function migratePreviousChatData(st = context()) {
    const chat = st?.chat;
    if (!chat || typeof chat !== 'object' || migratedChats.has(chat) || !st.chatMetadata) return;
    migratedChats.add(chat);
    const vars = st.chatMetadata.variables ||= {};
    let changed = false;
    for (const key of ['user_settings', 'skip_prompt_preview', 'chat_cast_ids', 'last_final_image_prompt', 'last_director_raw']) {
        const oldKey = `naicom_${key}`;
        const newKey = `sp_imagen_${key}`;
        if (vars[newKey] === undefined && vars[oldKey] !== undefined) {
            vars[newKey] = vars[oldKey];
            changed = true;
        }
    }
    if (changed) void Promise.resolve(st.saveMetadata?.()).catch(error => console.warn('[SP Imagen] migration save:', error));
}

function settings() {
    const root = context().extensionSettings;
    root[EXTENSION_KEY] ??= {};
    const value = root[EXTENSION_KEY];
    value.version ??= 1;
    value.promptBases ??= {};
    value.pendingPrompts ??= {};
    value.seenRelease ??= 0;
    value.novelai = normalizeNovelAISettings(value.novelai);
    value.naistera = normalizeNaisteraSettings(value.naistera);
    value.universalApi = normalizeUniversalApiSettings(value.universalApi);
    value.imageProvider = ['naistera','universal'].includes(value.imageProvider) ? value.imageProvider : 'novelai';
    normalizeStylePresets(value);
    value.textApi = normalizeTextApiSettings(value.textApi);
    value.prompts ??= {};
    value.builtInDirectorOverrides ??= {};
    value.codePrompts ??= {};
    value.customProfiles ??= [];
    value.activeProfiles ??= {};
    const migrated=migrateLegacyProfiles(value);
    const promoted=promoteBuiltInProfiles(value);
    const scrapbookUpdated=migrateScrapbookTemplates(value);
    if(migrated||promoted||scrapbookUpdated)context().saveSettingsDebounced?.();
    exposePhoneSettings(value);
    return value;
}

function saveSettings() {
    context().saveSettingsDebounced?.();
    refreshQuickStyleSwitch();
}

// A backup contains only bundled prompt slots. User-created profiles are never replaced.
function snapshotBundledPrompts(state = settings()) {
    return {
        createdAt: new Date().toISOString(),
        bundle: state.appliedBundleSignature || '',
        prompts: clone(state.prompts || {}),
        builtInDirectorOverrides: clone({...state.directorFactoryTexts,...state.builtInDirectorOverrides}),
        directorReviewedMechanics: clone(state.directorReviewedMechanics||{}),
        codePrompts: clone(state.codePrompts || {}),
    };
}
function validPromptSnapshot(backup) {
    return backup && typeof backup === 'object' && backup.prompts && typeof backup.prompts === 'object'
        && !Array.isArray(backup.prompts) && backup.codePrompts && typeof backup.codePrompts === 'object'
        && !Array.isArray(backup.codePrompts);
}
function saveManualPromptBackup() {
    const state = settings();
    state.promptBackups ??= {};
    state.promptBackups.manual = snapshotBundledPrompts(state);
    saveSettings();
}
function exchangePromptBackup(slot = 'manual') {
    const state = settings(), backups = state.promptBackups || {}, previous = backups[slot];
    if (!validPromptSnapshot(previous)) throw new Error('Резервной копии пока нет. Сначала сделай её.');
    const now = snapshotBundledPrompts(state);
    // Copy only bundled official and system prompt values. Never touch customProfiles or activeProfiles.
    state.prompts = clone(previous.prompts);
    state.builtInDirectorOverrides = clone(previous.builtInDirectorOverrides || {});
    state.directorReviewedMechanics=clone(previous.directorReviewedMechanics||{});
    for(const name of Object.keys(PROFILE_LABELS))if(directorSlots(name).some(k=>state.builtInDirectorOverrides[k])&&!Number.isInteger(state.directorReviewedMechanics[name]))state.directorReviewedMechanics[name]=0;
    state.codePrompts = clone(previous.codePrompts);
    for (const [name, shipped] of Object.entries(SP_IMAGEN_PROMPTS))
        if (typeof state.prompts[name] !== 'string' || !state.prompts[name].trim()) state.prompts[name] = shipped;
    state.promptBackups[slot] = now; // Swap: a second click reverses the action.
    saveSettings();
}
function resetAllBundledPrompts() {
    const state = settings();
    const defaults=Object.fromEntries(Object.keys(PROFILE_LABELS).map(name=>[name,loadedDirectorDefaults(name)]));
    if(!Object.entries(defaults).every(([name,texts])=>directorSlots(name).every(k=>texts[k])))throw Error('Не удалось загрузить все актуальные TXT. Обнови расширение и перезагрузи страницу.');
    state.promptBackups ??= {};
    state.promptBackups.manual = snapshotBundledPrompts(state);
    state.prompts = { ...SP_IMAGEN_PROMPTS };
    state.builtInDirectorOverrides = {};
    state.directorReviewedMechanics=Object.fromEntries(Object.keys(PROFILE_LABELS).map(name=>[name,DIRECTOR_MECHANICS_REVISION]));
    for(const name of Object.keys(PROFILE_LABELS))if(directorUpdateMode(state,name)==='keep')Object.assign(state.builtInDirectorOverrides,defaults[name]);
    state.codePrompts = {}; // Empty overrides resolve to packaged CODE_PROMPT_DEFAULTS.
    state.promptBases = {};
    state.pendingPrompts = {};
    state.seenRelease = SP_IMAGEN_RELEASE;
    saveSettings();
}
async function synchronizePrompts() {
    const state = settings();
    // Sync actual editable TXT defaults independently of legacy service prompts.
    const shipped=Object.fromEntries(Object.keys(PROFILE_LABELS).map(name=>[name,loadedDirectorDefaults(name)]));
    const directors=synchronizeDirectorProfiles(state,shipped,DIRECTOR_MECHANICS_REVISION,()=>{
        (state.promptBackups??={}).automatic=snapshotBundledPrompts(state);
    });
    const signature = SP_IMAGEN_BUNDLE_VERSION + ':'
        + await hash(JSON.stringify(SP_IMAGEN_PROMPTS) + '\n' + JSON.stringify(CODE_PROMPT_DEFAULTS));
    const shippedNames = Object.keys(SP_IMAGEN_PROMPTS);
    const exactDirectors = Object.keys(state.prompts).length === shippedNames.length
        && shippedNames.every(name => state.prompts[name] === SP_IMAGEN_PROMPTS[name]);
    const oldOverrides = Object.keys(state.codePrompts).length > 0;
    // A code/CSS-only release must not reset otherwise identical official
    // prompts or replace the user's last automatic backup. The version prefix
    // may change while the verified packaged prompt-content hash stays equal.
    const shippedHash = signature.slice(signature.indexOf(':') + 1);
    const installedHash = String(state.appliedBundleSignature || '').split(':').at(-1);
    const unchangedPrompts = installedHash === shippedHash && exactDirectors && !oldOverrides;
    if (unchangedPrompts) {
        if (state.appliedBundleSignature !== signature || directors.changed) {
            state.appliedBundleSignature = signature;
            await Promise.resolve(context().saveSettingsDebounced?.());
        }
        return;
    }
    const alreadyInstalled = Object.keys(state.prompts).length || Object.keys(state.codePrompts).length;
    state.promptBackups ??= {};
    if (alreadyInstalled && !directors.backedUp) state.promptBackups.automatic = snapshotBundledPrompts(state);
    state.prompts = { ...SP_IMAGEN_PROMPTS };
    // Service prompts always resolve directly from this release.
    state.codePrompts = {};
    state.promptBases = Object.fromEntries(await Promise.all(
        Object.entries(SP_IMAGEN_PROMPTS).map(async ([key, value]) => [key, await hash(value)])));
    state.pendingPrompts = {};
    state.seenRelease = SP_IMAGEN_RELEASE;
    state.appliedBundleSignature = signature;
    await Promise.resolve(context().saveSettingsDebounced?.());
}

async function getRuntime() {
    const loaded = runtime ??= createSpImagenRuntime({ getExtension: () => extensionApi, getMediaSlots: () => mediaSlots, libraryStore });
    if (typeof loaded.resumePost !== 'function' || typeof loaded.generateAt !== 'function')
        throw new Error('SP Imagen: модули обновились не полностью. Останови генерацию, обнови расширение целиком и перезагрузи страницу без кэша.');
    return loaded;
}

async function getLibraryRuntime() {
    const loaded=libraryRuntime ??= createSpImagenLibraryRuntime({ getExtension: () => extensionApi, libraryStore });
    if(loaded?.bundleVersion!==SP_IMAGEN_BUNDLE_VERSION)
        throw new Error('SP Imagen: несовместимая версия библиотеки. Не запускай генерацию и обнови расширение целиком, затем перезагрузи страницу без кэша.');
    return loaded;
}

function hasNew() {
    const state = settings();
    return state.seenRelease !== SP_IMAGEN_RELEASE || Object.keys(state.pendingPrompts).length > 0 || Object.keys(PROFILE_LABELS).some(name=>directorMechanicsWarnings(state,name).length>0);
}

function refreshNewIndicators() {
    const value = hasNew();
    document.querySelectorAll('[data-spi-new]').forEach(node => { node.hidden = !value; });
    document.querySelectorAll('[data-spi-prompts]').forEach(node => {
        node.textContent = `Профили${value ? '  NEW!' : ''}`;
    });
    mediaSlots?.refresh?.();
    mediaSlots?.refreshMenu?.();
}

function shell(title, className = '', options = {}) {
    const overlay = document.createElement('div');
    overlay.className = 'spi-overlay';
    const dialog = document.createElement('section');
    dialog.className = `spi-dialog ${className}`.trim();
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', title);
    const head = document.createElement('header');
    head.className = 'spi-dialog-head';
    const backButton = document.createElement('button');
    backButton.type = 'button';
    backButton.className = 'menu_button spi-back';
    backButton.textContent = '←';
    backButton.setAttribute('aria-label', 'Назад');
    backButton.hidden = !options.back;
    const heading = document.createElement('h2');
    heading.textContent = title;
    const minimizeButton = document.createElement('button');
    minimizeButton.type = 'button';
    minimizeButton.className = 'menu_button spi-minimize';
    minimizeButton.textContent = '−';
    minimizeButton.title = 'Свернуть окно';
    minimizeButton.setAttribute('aria-label', 'Свернуть окно');
    minimizeButton.setAttribute('aria-expanded', 'true');
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'menu_button spi-close';
    closeButton.textContent = '×';
    closeButton.title = 'Закрыть окно';
    closeButton.setAttribute('aria-label', 'Закрыть окно');
    head.append(backButton, heading, minimizeButton, closeButton);
    dialog.append(head);
    overlay.append(dialog);
    const previous = document.activeElement;
    const stopViewport = mountViewportOverlay(overlay);
    expandedDialogs.add(overlay);
    syncModalBackground();
    let closed = false;
    let collapsed = false;
    const setCollapsed = value => {
        if (closed || value === collapsed) return;
        collapsed = value;
        overlay.classList.toggle('spi-collapsed', value);
        dialog.setAttribute('aria-modal', value ? 'false' : 'true');
        minimizeButton.textContent = value ? '□' : '−';
        minimizeButton.title = value ? 'Развернуть окно' : 'Свернуть окно';
        minimizeButton.setAttribute('aria-label', minimizeButton.title);
        minimizeButton.setAttribute('aria-expanded', String(!value));
        if (value) expandedDialogs.delete(overlay);
        else expandedDialogs.add(overlay);
        syncModalBackground();
        minimizeButton.focus();
    };
    minimizeButton.addEventListener('click', () => setCollapsed(!collapsed));
    let resolveClosed;
    const closedPromise = new Promise(resolve => { resolveClosed = resolve; });
    const close = (reason = 'user') => {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        if (event_types.CHAT_CHANGED) eventSource.removeListener?.(event_types.CHAT_CHANGED, onChatChanged);
        expandedDialogs.delete(overlay);
        syncModalBackground();
        stopViewport();
        overlay.remove();
        if (reason !== 'chat') previous?.focus?.();
        options.onClose?.(reason);
        resolveClosed();
    };
    const onChatChanged = () => close('chat');
    if (event_types.CHAT_CHANGED) eventSource.on?.(event_types.CHAT_CHANGED, onChatChanged);
    closeButton.addEventListener('click', () => close());
    backButton.addEventListener('click', () => typeof options.back === 'function' ? options.back() : close());
    const onKey = event => {
        if (document.querySelector('.spi-onboarding,.spi-guide-explain-overlay')) return;
        if (overlay.inert || [...document.querySelectorAll('.spi-overlay')].at(-1) !== overlay) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); return; }
        if (event.key !== 'Tab') return;
        const nodes = [...dialog.querySelectorAll('button,textarea,input,select')].filter(node => !node.disabled && node.getClientRects().length);
        if (!nodes.length) return;
        const first = nodes[0], last = nodes.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    return { overlay, dialog, close, closed: closedPromise, heading, backButton, setCollapsed };
}

function button(label, parent, action, primary = false) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = `menu_button${primary ? ' interactable' : ''}`;
    node.textContent = label;
    node.addEventListener('click', action);
    parent.append(node);
    return node;
}

function shippedPrompt(name) {
    return SP_IMAGEN_PROMPTS[name] ?? '';
}

function builtInPromptSlot(name, includeText = true) {
    if (!Object.hasOwn(PROFILE_LABELS, name)) throw new Error('Неизвестный встроенный профиль.');
    const kind = name.replace(/^sp_ness_(snapshot|comic|story_page)_director$/, '$1');
    return { kind, slot: kind !== 'snapshot' && includeText === false ? name + '_no_text' : name };
}
function builtInPromptOverride(name, includeText = true) {
    const { slot } = builtInPromptSlot(name, includeText);
    const value = settings().builtInDirectorOverrides[slot];
    return typeof value === 'string' && value.trim() ? value : null;
}
function builtInPrompt(name, includeText = true) {
    const { kind } = builtInPromptSlot(name, includeText);
    const {slot}=builtInPromptSlot(name,includeText);
    return builtInPromptOverride(name, includeText) ?? (!hasLoadedDirectorText(kind,includeText)?settings().directorFactoryTexts?.[slot]:null) ?? experimentalDirectorPrompt(kind, { includeText });
}
function savePrompt(name, prompt, includeText = true) {
    const { slot } = builtInPromptSlot(name, includeText);
    if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Пустую инструкцию сохранить нельзя.');
    settings().builtInDirectorOverrides[slot] = prompt;
    saveSettings();
}
function loadedDirectorDefaults(name){
    const {kind}=builtInPromptSlot(name),out={};
    for(const slot of directorSlots(name)){
        const includeText=!slot.endsWith('_no_text');
        if(hasLoadedDirectorText(kind,includeText))out[slot]=experimentalDirectorPrompt(kind,{includeText});
    }
    return out;
}
function currentDirectorTexts(name){
    return Object.fromEntries(directorSlots(name).map(slot=>[slot,builtInPrompt(name,!slot.endsWith('_no_text'))]));
}
function resetDirectorToDefault(name){
    const state=settings(),defaults=loadedDirectorDefaults(name);
    if(!directorSlots(name).every(k=>defaults[k]))throw Error('Не удалось загрузить актуальные TXT. Обнови расширение и перезагрузи страницу.');
    (state.promptBackups??={}).automatic=snapshotBundledPrompts(state);
    const mode=directorUpdateMode(state,name);
    resetDirectorProfile(state,name);
    if(mode==='keep')Object.assign(state.builtInDirectorOverrides,defaults);
    saveSettings();refreshNewIndicators();
}
function profileIconButton(parent,label,icon,onClick){
    const node=button('',parent,onClick);node.classList.add('spi-profile-icon');
    node.title=label;node.setAttribute('aria-label',label);
    const glyph=document.createElement('i');glyph.className='fa-solid '+icon;glyph.setAttribute('aria-hidden','true');node.append(glyph);return node;
}
function profileSegment(parent,options,initial,onChange,label){
    const group=document.createElement('div');group.className='spi-profile-segment';group.setAttribute('role','group');group.setAttribute('aria-label',label);
    const nodes=options.map(([value,title])=>{const node=button(title,group,()=>{if(onChange(value)!==false)sync(value);});return [value,node];});
    function sync(value){for(const [v,node] of nodes)node.setAttribute('aria-pressed',String(v===value));}
    sync(initial);parent.append(group);return sync;
}
function profileUpdateHelp(parent){
    const wrap=document.createElement('div');wrap.className='spi-profile-update-help';
    const trigger=button('?',wrap,()=>setOpen(panel.hidden));trigger.classList.add('spi-profile-question');trigger.setAttribute('aria-label','Как работают обновления промпта');trigger.setAttribute('aria-expanded','false');
    const panel=document.createElement('div');panel.className='spi-profile-help-popover';panel.hidden=true;
    const heading=document.createElement('strong');heading.textContent='Обновление инструкций';panel.append(heading);
    for(const [title,description] of [
        ['Обновлять','При обновлении стандартного промпта или механики твоя инструкция заменяется актуальной. Предыдущий текст сохраняется в резервной копии.'],
        ['Сохранять свой','Твои инструкции не заменяются автоматически. Если изменится совместимость механики, появится предупреждение.'],
        ['Обновить до дефолта','Вручную заменить обе текстовые версии актуальными стандартными промптами. Настройка свитча сохраняется.']
    ]){const section=document.createElement('div'),h=document.createElement('b'),p=document.createElement('p');h.textContent=title;p.textContent=description;section.append(h,p);panel.append(section);}
    function setOpen(open){panel.hidden=!open;trigger.setAttribute('aria-expanded',String(open));}
    wrap.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')setOpen(true);});
    wrap.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setOpen(false);});
    wrap.addEventListener('keydown',e=>{if(e.key==='Escape'){setOpen(false);trigger.focus();}});
    wrap.append(panel);parent.append(wrap);
}
function openDirectorMechanicsWarning(name,refresh,includeText=true){
    const warnings=directorMechanicsWarnings(settings(),name);
    if(!warnings.length)return;
    const {dialog,close}=shell('SP Imagen · Изменилась механика','spi-director-warning');
    const body=document.createElement('div');body.className='spi-director-warning-body';
    const intro=document.createElement('p');intro.textContent='Твои инструкции сохранены. С момента последней проверки изменилось:';body.append(intro);
    const list=document.createElement('ul');for(const item of warnings){const li=document.createElement('li');li.textContent=item.description;list.append(li);}body.append(list);
    const note=document.createElement('p');note.textContent='Сделай резервную копию и проверь совместимость '+(directorSlots(name).length>1?'обеих версий инструкции':'инструкции')+' с актуальной механикой, чтобы избежать ошибок и слопа.';body.append(note);
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    button('Резервная копия',actions,()=>{saveManualPromptBackup();toastr.success('Копия сохранена.','SP Imagen');});
    button('Пересмотреть промпт',actions,()=>{close();openPromptWindow(name,includeText);});
    button('Закрыть',actions,close);
    button('Уже проверено',actions,()=>{if(!confirm('Подтвердить, что ты проверила совместимость инструкции с актуальной механикой?'))return;(settings().directorReviewedMechanics??={})[name]=DIRECTOR_MECHANICS_REVISION;saveSettings();refreshNewIndicators();refresh();close();},true);
    dialog.append(body,actions);
}

function downloadPromptJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
    } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}


function openCustomProfileTransfer(refresh=()=>{}){
    const {dialog,close}=shell('SP Imagen · Импорт своих профилей','spi-prompt-json');
    const intro=document.createElement('p');
    intro.textContent='Импорт добавляет независимые пользовательские профили с новыми ID. Встроенные режимы, существующие профили и галереи не меняются.';
    const upload=document.createElement('input');upload.type='file';upload.accept='.json,application/json';upload.hidden=true;
    const toolbar=document.createElement('div');toolbar.className='spi-dialog-actions spi-transfer-toolbar';
    const pick=button('Выбрать файл JSON',toolbar,()=>upload.click());
    const label=document.createElement('label');label.className='spi-json-label';
    const caption=document.createElement('span');caption.textContent='Или вставь JSON текстом';
    const area=document.createElement('textarea');area.className='spi-json-text';area.spellcheck=false;label.append(caption,area);
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    button('Отмена',actions,close);
    button('Проверить и импортировать',actions,()=>{
        try{
            if(area.value.length>1048576)throw Error('JSON больше 1 МБ.');
            const state=settings(),profiles=parseCustomProfileImport(area.value,state.customProfiles);
            if(!confirm('Добавить '+profiles.length+' профиль(ей)? Существующие не будут заменены.'))return;
            state.customProfiles.push(...profiles);saveSettings();mediaSlots?.refresh?.();refresh();close();
        }catch(error){status.textContent=String(error?.message||error);}
    },true);
    upload.onchange=async()=>{
        const file=upload.files?.[0];if(!file)return;pick.disabled=true;
        try{if(file.size>1048576)throw Error('Файл больше 1 МБ.');area.value=await file.text();status.textContent='Файл загружен. Проверь и импортируй.';}
        catch(error){status.textContent=String(error?.message||error);}
        finally{pick.disabled=false;upload.value='';}
    };
    dialog.append(intro,upload,toolbar,label,status,actions);
}
function downloadCustomProfiles(profiles,filename='SP_IMAGEN_custom_profiles.json'){
    try{downloadPromptJson(filename,createCustomProfileExport(profiles));}
    catch(error){window.alert(String(error?.message||error));}
}

function openPromptJsonTransfer() {
    const { dialog, close } = shell('SP Imagen · JSON промптов', 'spi-prompt-json');
    const intro = document.createElement('p');
    intro.textContent = 'Импорт создаёт три самостоятельных профиля на основе режиссёров Snapshot, Comic и Story Page. Встроенные инструкции остаются неизменными. Импортированные профили можно показывать по ✧ или скрывать.';
    const upload = document.createElement('input');
    upload.type = 'file';
    upload.accept = '.json,application/json';
    upload.hidden = true;
    upload.setAttribute('aria-label', 'Файл JSON промптов');
    const toolbar = document.createElement('div');
    toolbar.className = 'spi-dialog-actions spi-transfer-toolbar';
    const pick = button('Выбрать файл .json', toolbar, () => upload.click());
    button('Экспорт текущих', toolbar, () => downloadPromptJson('SP_IMAGEN_prompts.json', createPromptJson(builtInDirectorTemplates())));
    button('Шаблон JSON (test)', toolbar, () => downloadPromptJson('SP_IMAGEN_prompts_TEMPLATE.json', createPromptJson({}, { template: true })));
    const label = document.createElement('label');
    label.className = 'spi-json-label';
    const caption = document.createElement('span');
    caption.textContent = 'Или вставь JSON текстом';
    const area = document.createElement('textarea');
    area.className = 'spi-json-text';
    area.spellcheck = false;
    area.placeholder = '{\n  "format": "sp-imagen-prompts",\n  "version": 1,\n  "prompts": { … }\n}';
    label.append(caption, area);
    addFieldHelp(label, 'JSON промптов', 'Можно вставить содержимое JSON-файла или загрузить готовый файл выше. Не забудь сначала проверить структуру перед импортом.');
    const status = document.createElement('p');
    status.className = 'spi-status';
    status.setAttribute('role', 'status');
    const actions = document.createElement('div');
    actions.className = 'spi-dialog-actions';
    button('Закрыть', actions, close);
    button('Проверить и импортировать', actions, () => {
        try {
            const imported = parsePromptJson(area.value);
            const sample = SP_IMAGEN_PROMPT_JSON_KEYS.some(key => imported[key].trim() === 'test');
            if (sample) throw new Error('Шаблон с test нельзя включать в генерацию. Сначала заполни все три инструкции.');
            if (!confirm('Создать три пользовательские копии из JSON? Официальные режиссёры не изменятся. Новые копии нужно включить в «Мои промпты».')) return;
            const state = settings();
            const importedCopies = SP_IMAGEN_PROMPT_JSON_KEYS.map(key => {
                const kind = key.replace(/^sp_ness_(snapshot|comic|story_page)_director$/, '$1');
                const profile = normalizeProfile({
                    id:'custom_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9),
                    name:'Импорт · '+PROFILE_LABELS[key],kind, prompt:'',directorPrompt:imported[key],options:{}
                });
                if(!profile||!profile.directorPrompt.trim())throw new Error('Неверная инструкция '+PROFILE_LABELS[key]);
                return profile;
            });
            // Commit all three at once: malformed third item must not leave partial copies.
            state.customProfiles.push(...importedCopies);
            saveSettings();
            status.textContent = 'Созданы три пользовательские копии. Встроенные промпты не изменены. Открой «Мои промпты» и включи нужную копию.';
            refreshNewIndicators();
        } catch (error) { status.textContent = String(error?.message || error); }
    }, true);
    upload.onchange = async () => {
        const file = upload.files?.[0];
        if (!file) return;
        pick.disabled = true;
        try {
            if (file.size > 1048576) throw Error('Файл больше 1 МБ.');
            area.value = await file.text();
            status.textContent = area.value.trim() ? `Загружен ${file.name}. Проверь и импортируй.` : 'Файл пустой. Скачай шаблон JSON (test).';
        } catch (error) { status.textContent = String(error?.message || error); }
        finally { pick.disabled = false; upload.value = ''; }
    };
    dialog.append(intro, upload, toolbar, label, status, actions);
}

function builtInDirectorTemplates(){
    return Object.fromEntries(Object.keys(PROFILE_LABELS).map(key=>[key,builtInPrompt(key)]));
}
function openPhoneDirectorPrompt(){
    const {dialog,close}=shell('SP Imagen · '+PHONE_DIRECTOR_NAME+' (только чтение)','spi-prompt-window',{back:true});
    const area=document.createElement('textarea');area.value=phoneDirectorPrompt();area.readOnly=true;area.spellcheck=false;area.setAttribute('aria-label','Встроенный промпт телефона');
    const note=document.createElement('p');note.className='spi-status';note.textContent='Этот режиссёр работает только при запросе из телефона. Формат изображения передаёт телефон. Обычная генерация не переключается.';
    const actions=document.createElement('div');actions.className='spi-dialog-actions';button('Закрыть',actions,close,true);dialog.append(note,area,actions);
}
function openPromptWindow(name, includeText = true) {
    if (!Object.hasOwn(PROFILE_LABELS, name)) return toastr.error(`Профиль ${name} не найден.`, 'SP Imagen');
    const label = PROFILE_LABELS[name] + (includeText === false ? ' · Без текста' : '');
    const { dialog, close } = shell(`SP Imagen · ${label}`, 'spi-prompt-window', { back: true });
    const area = document.createElement('textarea');
    area.value = builtInPrompt(name, includeText); area.spellcheck = false;
    area.setAttribute('aria-label', `Инструкция встроенного режиссёра ${label}`);
    const note = document.createElement('p'); note.className='spi-status';
    note.textContent='Изменения сохраняются в этом встроенном профиле и применяются при следующих генерациях. Сохраняй формат ответа режиссёра.';
    const status = document.createElement('p'); status.className='spi-status'; status.setAttribute('role','status');
    const actions = document.createElement('div'); actions.className = 'spi-dialog-actions';
    button('Закрыть', actions, close);
    button('Сохранить', actions, () => {
        try {
            savePrompt(name, area.value, includeText);
            status.textContent = 'Сохранено. Новые генерации используют эту инструкцию.';
        } catch (error) { status.textContent = String(error?.message || error); }
    }, true);
    dialog.append(note, area, status, actions);
}

async function resolvePromptUpdate(name, useShipped) {
    const official = shippedPrompt(name);
    if (!official) return;
    const state = settings();
    if (useShipped) state.prompts[name] = official;
    state.promptBases[name] = await hash(official);
    delete state.pendingPrompts[name];
    saveSettings();
}

function openPromptCenter({ askUpdates = false, backToHub = false } = {}) {
    if (promptCenterOpen) return;
    promptCenterOpen = true;
    const state = settings();
    const pending = new Set(Object.keys(state.pendingPrompts));
    const { dialog, close, closed } = shell('SP Imagen · Профили', 'spi-prompt-center', {
        back: backToHub,
        onClose: reason => { promptCenterOpen = false; refreshNewIndicators(); if (backToHub && reason !== 'chat') openHub(); },
    });
    const copy = document.createElement('p');
    copy.textContent = 'Встроенные инструкции обновлены. Твои профили остаются отдельными.';
    const scroll=document.createElement('div');scroll.className='spi-profile-scroll';
    const heading=(title,parent)=>{const h=document.createElement('h3');h.textContent=title;parent.append(h);return h;};
    const helpButton=(holder,title,description)=>{
        holder.classList.add('spi-profile-help-row');
        return addFieldHelp(holder,title,description);
    };
    heading('Встроенные профили',scroll);
    const list=document.createElement('div');list.className='spi-prompt-list';
    const refreshBuiltinCards=[];
    for (const [key,label] of Object.entries(PROFILE_LABELS)) {
        const kind=key.replace(/^sp_ness_(snapshot|comic|story_page)_director$/,'$1');
        const row=document.createElement('div');row.className='spi-prompt-row spi-profile-card'+(pending.has(key)?' spi-conflict':'');
        const head=document.createElement('div');head.className='spi-profile-card-head';
        const title=document.createElement('strong');title.textContent=label;
        const visible=document.createElement('label');visible.className='spi-profile-visible';
        visible.title='Показывать профиль в меню генерации по звёздочке';
        const check=document.createElement('input');check.type='checkbox';check.checked=settings().visibleBuiltIns?.[kind]!==false;
        const span=document.createElement('span');span.textContent='✧ В меню';
        visible.append(check,span);
        check.onchange=()=>{settings().visibleBuiltIns[kind]=check.checked;saveSettings();mediaSlots?.refresh?.();};
        let includeText=true;
        const icons=document.createElement('div');icons.className='spi-profile-icons';
        const warning=profileIconButton(icons,'Изменилась механика','fa-triangle-exclamation',()=>openDirectorMechanicsWarning(key,refreshCard,includeText));warning.classList.add('spi-profile-warning');
        profileIconButton(icons,'Редактировать выбранную версию','fa-pencil',()=>openPromptWindow(key,includeText));
        profileIconButton(icons,'Создать копию выбранной версии','fa-copy',()=>openCustomProfileEditor(null,renderCustom,{
            name:'Копия · '+label+(includeText?'':' · Без текста'),kind,directorPrompt:builtInPrompt(key,includeText),aspectRatio:profileAspectRatio(settings(),kind),includeText,
            visible:true,parser:{posts:null,instructions:'',options:{}},
        }));
        head.append(title,icons);
        const versions=document.createElement('div');versions.className='spi-profile-versions';
        if(kind!=='snapshot')profileSegment(versions,[['text','С текстом'],['no_text','Без текста']],'text',v=>{includeText=v==='text';title.textContent=label+(includeText?'':' · Без текста');},'Текстовая версия для редактирования');
        versions.append(visible);
        row.append(head,versions);
        const aspect=select(PROFILE_ASPECT_RATIOS,profileAspectRatio(settings(),kind));
        formField(row,'Соотношение сторон',aspect,'Как в стиле — наследовать выбранный стиль. 🔒 — закрепить формат только за этим профилем, независимо от стиля.');
        aspect.onchange=()=>{const state=settings();state.builtInProfileAspectRatios??={};state.builtInProfileAspectRatios[kind]=normalizeProfileAspectRatio(aspect.value);saveSettings();};
        const update=document.createElement('div');update.className='spi-profile-update-block';
        const reset=button('↻ Обновить до дефолта',update,()=>{
            if(!confirm('Заменить '+(kind==='snapshot'?'текущую инструкцию':'обе инструкции — с текстом и без текста')+' актуальными стандартными промптами? Твои правки будут удалены из действующих инструкций. Перед заменой создастся резервная копия. Остальные настройки профиля не изменятся.'))return;
            try{resetDirectorToDefault(key);refreshCard();syncBackupButtons();toastr.success('Актуальные инструкции восстановлены.','SP Imagen');}catch(e){toastr.error(String(e.message||e),'SP Imagen');}
        });reset.classList.add('spi-profile-reset');
        const policyRow=document.createElement('div');policyRow.className='spi-profile-policy-row';
        const syncMode=profileSegment(policyRow,[['update','Обновлять'],['keep','Сохранять свой']],directorUpdateMode(settings(),key),v=>{
            const current=settings();if(directorUpdateMode(current,key)===v)return true;
            if(v==='keep'&&!confirm('Сохранять текущие инструкции при обновлении расширения? Механика продолжит обновляться. Если появятся ошибки или слоп, сделай резервную копию и адаптируй промпты.'))return false;
            try{setDirectorUpdateMode(current,key,v,currentDirectorTexts(key));saveSettings();refreshCard();refreshNewIndicators();return true;}catch(e){toastr.error(String(e.message||e),'SP Imagen');return false;}
        },'Обновление промптов');
        profileUpdateHelp(policyRow);update.append(policyRow);row.append(update);list.append(row);
        function refreshCard(){const current=settings();syncMode(directorUpdateMode(current,key));warning.hidden=!directorMechanicsWarnings(current,key).length;}
        refreshBuiltinCards.push(refreshCard);refreshCard();
    }
    const phoneRow=document.createElement('div');phoneRow.className='spi-prompt-row spi-profile-card';
    const phoneHead=document.createElement('div');phoneHead.className='spi-profile-card-head';
    const phoneTitle=document.createElement('strong');phoneTitle.textContent=PHONE_DIRECTOR_NAME;
    const phoneLabel=document.createElement('small');phoneLabel.textContent='Только телефон';phoneHead.append(phoneTitle,phoneLabel);
    const phoneHelp=document.createElement('p');phoneHelp.className='spi-profile-hint';phoneHelp.textContent='Встроенный режиссёр для фотографий, аватарок, мемов и стикеров телефона. В меню звёздочки не появляется.';
    const phoneActions=document.createElement('div');phoneActions.className='spi-dialog-actions spi-profile-card-actions';
    button('Просмотр',phoneActions,()=>openPhoneDirectorPrompt()).classList.add('spi-profile-action');
    phoneRow.append(phoneHead,phoneHelp,phoneActions);list.append(phoneRow);
    scroll.append(list);
    heading('Собственные профили генерации',scroll);
    const profileHint=document.createElement('p');profileHint.className='spi-profile-hint';
    profileHint.textContent='Каждый профиль — отдельная кнопка в меню ✧, собственные инструкции режиссёра, разбор данных и галерея. Галочка определяет, виден ли он при генерации.';
    scroll.append(profileHint);
    const customList=document.createElement('div');customList.className='spi-custom-profile-list';scroll.append(customList);
    const createActions=document.createElement('div');createActions.className='spi-dialog-actions spi-profile-create-actions';
    const profileCreate=button('＋ Создать свой профиль',createActions,()=>openCustomProfileEditor(null,renderCustom),true);
    profileCreate.classList.add('spi-create-custom-profile','spi-profile-add-button');
    const scrapbookCreate=button('＋ Scrapbook',createActions,()=>openCustomProfileEditor(null,renderCustom,{name:'Scrapbook',kind:'snapshot',directorPrompt:scrapbookDirectorPrompt(),visible:true,parser:{posts:null,instructions:'',options:{useDialogueSettings:false}}}));
    scrapbookCreate.classList.add('spi-profile-add-button','spi-scrapbook-create');
    button('Импорт JSON',createActions,()=>openCustomProfileTransfer(renderCustom)).classList.add('spi-profile-add-button');
    button('Экспорт своих профилей',createActions,()=>downloadCustomProfiles(normalizeProfileStore(settings()).profiles)).classList.add('spi-profile-add-button');
    const profileHelp=document.createElement('div');profileHelp.className='spi-profile-create-help';createActions.append(profileHelp);
    helpButton(profileHelp,'Создать собственный профиль',
        'Это отдельный режим генерации с собственным именем и полным промптом режиссёра. Можно начать с одного из встроенных шаблонов и переписать его целиком.\n\nВ «Настройке разбора» задаются число читаемых RP-постов, источники (сцена, библиотека, одежда, композиция) и дополнительные указания по разбору. Эти параметры используются только при выборе этого профиля. Галочка возле него показывает или скрывает профиль в меню ✧; сохранённые изображения не удаляются.');
    scroll.append(createActions);
    heading('Дополнительные правила для всех профилей',scroll);
    const rulesHint=document.createElement('p');rulesHint.className='spi-profile-hint';
    rulesHint.textContent='Здесь обычные инструкции, которые дословно добавляются в системный промпт режиссёра при любом выбранном профиле. Это не новые режимы генерации и не префиксы NAI5.';
    scroll.append(rulesHint);
    const rulesList=document.createElement('div');rulesList.className='spi-extra-rules-list';scroll.append(rulesList);
    const addActions=document.createElement('div');addActions.className='spi-dialog-actions';
    const addRow=document.createElement('div');addActions.append(addRow);
    const addButton=button('＋ Добавить промпт',addRow,()=>openExtraRuleEditor(null,renderCustom),true);
    addButton.classList.add('spi-prompt-add','spi-profile-add-button');
    helpButton(addRow,'Добавить дополнительный промпт',
        'Впиши название и текст правила. После сохранения оно будет добавляться ДОСЛОВНО в инструкции режиссёра для Snapshot, Comic, Story Page и всех собственных профилей.\n\nНапример: «Framing: always use a close or medium shot». Режиссёр получит эту инструкцию как написано и будет применять её к описанию сцены. Сам текст НЕ вставляется механически перед тегами 1girl/1boy в финальный промпт NAI5.\n\nМожно создавать несколько правил: все включённые работают вместе. Галочка возле каждого правила управляет его применением. «Изменить» меняет текст для следующих генераций; исходные режиссёры от этого не переписываются.');
    scroll.append(addActions);
    const renderCustom=()=>{
        const store=normalizeProfileStore(settings());
        const top=scroll.scrollTop,left=scroll.scrollLeft;
        const priorProfiles=new Map([...customList.children].map(row=>[row.dataset.profileId,row])),priorRules=new Map([...rulesList.children].map(row=>[row.dataset.ruleId,row]));let profilePosition=0,rulePosition=0;
        if(!store.profiles.length){const p=priorProfiles.get(undefined)||document.createElement('p');priorProfiles.delete(undefined);p.className='spi-status';p.textContent='Пока нет личных режимов генерации.';if(!p.parentNode)customList.append(p);}
        for(const profile of store.profiles.filter(p=>!experimentalProfileFor(p.id))){
            const previous=priorProfiles.get(profile.id),signature=JSON.stringify(profile);if(previous?.dataset.signature===signature){priorProfiles.delete(profile.id);if(customList.children[profilePosition]!==previous)customList.insertBefore(previous,customList.children[profilePosition]||null);profilePosition++;continue;}
            const row=document.createElement('div');row.className='spi-prompt-row spi-profile-card';row.dataset.profileId=profile.id;row.dataset.signature=signature;
            const head=document.createElement('div');head.className='spi-profile-card-head';
            const info=document.createElement('div');info.className='spi-profile-card-info';
            const title=document.createElement('strong');title.textContent=profile.name;
            const meta=document.createElement('small');meta.textContent=PROFILE_KINDS[profile.kind]+' · свой режиссёр · '+(profile.aspectRatio==='style'?'Как в стиле':'🔒 '+profile.aspectRatio);
            info.append(title,meta);
            const toggle=document.createElement('label');toggle.className='spi-profile-visible';toggle.title='Показывать профиль в меню генерации по звёздочке';
            const check=document.createElement('input');check.type='checkbox';check.checked=profile.visible;
            toggle.append(check,document.createTextNode('✧ В меню'));
            check.onchange=()=>{const target=settings().customProfiles.find(p=>p.id===profile.id);if(target){target.visible=check.checked;profile.visible=check.checked;row.dataset.signature=JSON.stringify(profile);saveSettings();mediaSlots?.refresh?.();}};
            head.append(info,toggle);
            const actions=document.createElement('div');actions.className='spi-dialog-actions spi-profile-card-actions';
            button('Изменить',actions,()=>openCustomProfileEditor(profile,renderCustom)).classList.add('spi-profile-action');
            button('Экспорт JSON',actions,()=>downloadCustomProfiles([profile],'SP_IMAGEN_'+(profile.name.replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,80)||'profile')+'.json')).classList.add('spi-profile-action');
            button('Удалить',actions,()=>{if(!confirm('Удалить профиль «'+profile.name+'»? Его старые изображения останутся в галерее.'))return;settings().customProfiles=settings().customProfiles.filter(p=>p.id!==profile.id);saveSettings();mediaSlots?.refresh?.();renderCustom();}).classList.add('spi-profile-action');
            const dup=document.createElement('div');actions.append(dup);
            button('Создать копию',dup,()=>openCustomProfileEditor(null,renderCustom,{...profile,id:'',name:'Копия · '+profile.name})).classList.add('spi-profile-action','spi-profile-action-copy');
            helpButton(dup,'Копия личного профиля','Создаёт НОВЫЙ независимый профиль на основе этой инструкции. Его можно изменить и показывать отдельно в меню ✧. Исходный профиль не изменяется, галереи у них раздельные.');
            row.append(head,actions);if(previous){previous.remove();priorProfiles.delete(profile.id);}customList.insertBefore(row,customList.children[profilePosition++]||null);
        }
        for(const row of priorProfiles.values())row.remove();
        if(!store.rules.length){const p=priorRules.get(undefined)||document.createElement('p');priorRules.delete(undefined);p.className='spi-status';p.textContent='Пока нет общих дополнительных правил.';if(!p.parentNode)rulesList.append(p);}
        for(const rule of store.rules){
            const previous=priorRules.get(rule.id),signature=JSON.stringify(rule);if(previous?.dataset.signature===signature){priorRules.delete(rule.id);if(rulesList.children[rulePosition]!==previous)rulesList.insertBefore(previous,rulesList.children[rulePosition]||null);rulePosition++;continue;}
            const row=document.createElement('div');row.className='spi-prompt-row spi-profile-card spi-profile-rule';row.dataset.ruleId=rule.id;row.dataset.signature=signature;
            const head=document.createElement('div');head.className='spi-profile-card-head';
            const title=document.createElement('strong');title.textContent=rule.name;
            const active=document.createElement('label');active.className='spi-profile-visible';active.title='Применять правило ко всем режиссёрам';
            const check=document.createElement('input');check.type='checkbox';check.checked=rule.enabled;
            active.append(check,document.createTextNode('Применять'));
            check.onchange=()=>{const r=settings().extraPrompts.find(x=>x.id===rule.id);if(r){r.enabled=check.checked;rule.enabled=check.checked;row.dataset.signature=JSON.stringify(rule);saveSettings();}};
            head.append(title,active);
            const actions=document.createElement('div');actions.className='spi-dialog-actions spi-profile-card-actions';
            button('Изменить',actions,()=>openExtraRuleEditor(rule,renderCustom)).classList.add('spi-profile-action');
            row.append(head,actions);if(previous){previous.remove();priorRules.delete(rule.id);}rulesList.insertBefore(row,rulesList.children[rulePosition++]||null);
        }
        for(const row of priorRules.values())row.remove();
        scroll.scrollTop=top;scroll.scrollLeft=left;
    };
    renderCustom();
    const footer = document.createElement('div');
    footer.className = 'spi-dialog-actions';
    button('Закрыть', footer, () => {
        if (!Object.keys(state.pendingPrompts).length) state.seenRelease = SP_IMAGEN_RELEASE;
        saveSettings(); close();
    }, true);
    const transfer = document.createElement('div');
    transfer.className = 'spi-dialog-actions spi-prompt-transfer';
    button('↥ ↧ Импорт / экспорт JSON', transfer, openPromptJsonTransfer);
    const backups = document.createElement('div'); backups.className = 'spi-dialog-actions spi-prompt-transfer';
    backups.style.flexWrap = 'wrap';
    const backupInfo = document.createElement('p'); backupInfo.className = 'spi-status';
    backupInfo.style.flexBasis = '100%';
    backupInfo.textContent = 'Сохраняй и восстанавливай копии инструкций. Экспорт встроенных профилей содержит их действующие инструкции. Личные профили управляются отдельно.';
    const backupButton = button('◇ Сделать резервную копию промптов', backups, () => {
        try { saveManualPromptBackup(); backupInfo.textContent = 'Копия сохранена. Кнопка обмена меняет старые и текущие промпты местами.'; syncBackupButtons(); }
        catch (error) { backupInfo.textContent = String(error?.message || error); }
    });
    const manualSwap = button('↔ Моя копия / текущие', backups, () => {
        try { exchangePromptBackup('manual'); backupInfo.textContent = 'Промпты обменяны с ручной копией. Повторное нажатие вернёт прежние.'; }
        catch (error) { backupInfo.textContent = String(error?.message || error); }
        syncBackupButtons();
    });
    const autoSwap = button('↔ До обновления / текущие', backups, () => {
        try { exchangePromptBackup('automatic'); backupInfo.textContent = 'Промпты обменяны с автоматической копией. Повторное нажатие отменит обмен.'; }
        catch (error) { backupInfo.textContent = String(error?.message || error); }
        syncBackupButtons();
    });
    const resetAll = button('↺ Сбросить все встроенные промпты', backups, () => {
        if (!confirm('Вернуть ВСЕ встроенные промпты из этой версии? Личные профили останутся нетронутыми. Текущие промпты сохранятся в ручную резервную копию.')) return;
        try{resetAllBundledPrompts();}catch(e){toastr.error(String(e.message||e),'SP Imagen');return;}
        backupInfo.textContent = 'Все встроенные промпты восстановлены. Предыдущую версию можно вернуть через «Моя копия / текущие».';
        syncBackupButtons();
    });
    resetAll.title = 'Восстановить стандартные системные инструкции. Личные профили не изменяются.';
    function syncBackupButtons() {
        const slots = settings().promptBackups || {};
        manualSwap.disabled = !validPromptSnapshot(slots.manual);
        autoSwap.disabled = !validPromptSnapshot(slots.automatic);
        for(const refresh of refreshBuiltinCards)refresh();
    }
    syncBackupButtons();
    // Maintenance controls are available on demand, not a wall of
    // competing buttons above the actual list of generation profiles.
    const maintenance=document.createElement('details');maintenance.className='spi-profile-maintenance';
    const maintenanceTitle=document.createElement('summary');
    maintenanceTitle.textContent='Управление · импорт и резервные копии';
    maintenance.append(maintenanceTitle,transfer,backups,backupInfo);

    if(pending.size)dialog.append(copy);
    dialog.append(maintenance,scroll,footer);
    return closed;
}
function openExtraRuleEditor(existing=null,refresh=()=>{}){
    const {dialog,close}=shell(existing?'SP Imagen · Изменить правило':'SP Imagen · Новый дополнительный промпт','spi-prompt-window spi-custom-profile-editor');
    const form=document.createElement('div');form.className='spi-custom-profile-form';
    const name=document.createElement('input');name.type='text';name.maxLength=100;name.value=existing?.name||'';name.placeholder='Например, Ракурсы';
    formField(form,'Название правила',name,'Видно только в списке правил; не добавляется в инструкции режиссёра.');
    const prompt=document.createElement('textarea');prompt.className='spi-custom-prompt';prompt.maxLength=20000;prompt.value=existing?.prompt||'';prompt.spellcheck=false;
    formField(form,'Дополнительный промпт · дословно',prompt,'Весь текст без перефразирования передаётся режиссёру при каждом активном формате. Сам по себе он не вставляется в начало NAI5.');
    const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=existing?.enabled!==false;
    formField(form,'Применять ко всем профилям',enabled,'Сними галочку, чтобы сохранить правило, не передавая его режиссёру.');
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    if(existing)button('Удалить правило',actions,()=>{if(!confirm('Удалить дополнительное правило «'+existing.name+'»?'))return;settings().extraPrompts=settings().extraPrompts.filter(x=>x.id!==existing.id);saveSettings();close();refresh();});
    button('Отмена',actions,close);
    button('Сохранить',actions,()=>{
        const rule=normalizeExtraRule({id:existing?.id||'rule_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8),name:name.value,prompt:prompt.value,enabled:enabled.checked});
        if(!rule){status.textContent='Заполни название и текст правила.';return;}
        const store=settings(),at=store.extraPrompts.findIndex(x=>x.id===rule.id);
        if(at>=0)store.extraPrompts[at]=rule;else store.extraPrompts.push(rule);
        saveSettings();close();refresh();
    },true);
    dialog.append(form,status,actions);
    if(!window.matchMedia?.('(pointer:coarse)').matches)name.focus({preventScroll:true});
}
function openCustomProfileEditor(existing=null,refresh=()=>{},template=null){
    const seed=existing||template||{},created=!existing;
    const {dialog,close}=shell(created?'SP Imagen · Новый профиль':'SP Imagen · Редактировать профиль','spi-prompt-window spi-custom-profile-editor');
    const form=document.createElement('div');form.className='spi-custom-profile-form';
    const name=document.createElement('input');name.type='text';name.maxLength=100;name.value=seed.name||'';name.placeholder='Например, Портрет в диалоге';
    formField(form,'Название профиля',name,'Так он будет называться в меню генерации и галерее.');
    const kind=select(PROFILE_KINDS,seed.kind||'snapshot');
    formField(form,'Базовый тип разбора',kind,'Определяет стандартное число постов и доступные настройки Comic/Story Page. Полная инструкция ниже — твоя собственная.');
    const aspect=select(PROFILE_ASPECT_RATIOS,normalizeProfileAspectRatio(seed.aspectRatio));
    formField(form,'Соотношение сторон',aspect,'Как в стиле — наследовать выбранный стиль. 🔒 — закрепить формат только за этим профилем, независимо от стиля.');
    const field=document.createElement('textarea');field.className='spi-custom-prompt spi-director-prompt';field.maxLength=100000;field.spellcheck=false;
    field.value=seed.directorPrompt||'';
    const textMode=select({yes:'С текстом',no:'Без текста'},seed.includeText===false?'no':'yes');
    formField(form,'Текст на картинке',textMode,'Для собственного Comic и Story Page. Режим без текста запрещает бабблы и надписи.');
    const syncTextMode=()=>{textMode.parentNode.hidden=kind.value==='snapshot';};kind.addEventListener('change',syncTextMode);syncTextMode();
    // Same source as the built-in profile and its «Копия» button: the user's edited
    // default (NSFW/intimacy fixes included), falling back to the factory TXT.
    const getTemplate=()=>builtInPrompt('sp_ness_'+kind.value+'_director',kind.value==='snapshot'||textMode.value!=='no');
    if(!field.value)field.value=getTemplate();
    const templateActions=document.createElement('div');templateActions.className='spi-dialog-actions';
    button('Взять шаблон выбранного типа',templateActions,()=>{if(field.value.trim()&&!confirm('Заменить введённый текст промпта шаблоном '+PROFILE_KINDS[kind.value]+'?'))return;field.value=getTemplate();});
    button('Начать с чистого листа',templateActions,()=>{if(field.value.trim()&&!confirm('Очистить весь текст собственной инструкции режиссёра?'))return;field.value='';field.focus();});
    if(seed.directorPrompt?.includes(SCRAPBOOK_PROFILE_MARKER))button('Обновить шаблон Scrapbook',templateActions,()=>{if(!confirm('Заменить инструкцию актуальным шаблоном Scrapbook?'))return;field.value=scrapbookDirectorPrompt();});
    form.append(templateActions);
    formField(form,'Полная инструкция собственного режиссёра',field,'Настрой инструкции своего режиссёра. Сохраняй структуру выбранного формата ответа.');
    const visible=document.createElement('input');visible.type='checkbox';visible.checked=seed.visible!==false;
    formField(form,'Показывать по ✧',visible,'Когда галочка выключена, профиль скрыт из меню генерации, но его прежние картинки сохраняются.');
    const advanced=document.createElement('details');advanced.className='spi-profile-advanced';advanced.open=false;
    const summary=document.createElement('summary');summary.textContent='Для опытных · настройка сбора и разбора данных';advanced.append(summary);
    const posts=document.createElement('input');posts.type='number';posts.min=1;posts.max=20;posts.step=1;posts.value=seed.parser?.posts??'';
    posts.placeholder='По общим настройкам';
    formField(advanced,'Сколько RP-постов читать · 1–20',posts,'Пусто — брать число из обычных настроек выбранного типа. Меняет реальное количество считываемых постов.');
    const parser=document.createElement('textarea');parser.className='spi-custom-prompt';parser.maxLength=10000;parser.value=seed.parser?.instructions||'';
    parser.placeholder='Например: выделяй жесты и текущее положение предметов; игнорируй пересказ прошлых событий.';
    formField(advanced,'Дополнительные инструкции разбору сцены',parser,'Этот текст дословно получает режиссёр. Он направляет извлечение деталей из уже собранных постов; механический сбор и очистка сохраняют настройки SP Imagen.');
    const fieldset=document.createElement('fieldset');fieldset.className='spi-profile-checks';
    const legend=document.createElement('legend');legend.textContent='Какие источники и настройки передавать';fieldset.append(legend);
    const switches={};
    for(const [key,[label,help]] of Object.entries(PROFILE_SWITCHES)){
        const row=document.createElement('label');row.className='spi-profile-check';
        const check=document.createElement('input');check.type='checkbox';check.checked=seed.parser?.options?.[key]!==false&&seed.options?.[key]!==false;
        const span=document.createElement('span');span.textContent=label;
        row.append(check,span);addFieldHelp(row,label,help);fieldset.append(row);switches[key]=check;
    }
    advanced.append(fieldset);form.append(advanced);
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    if(existing)button('Удалить профиль',actions,()=>{
        if(!confirm('Удалить профиль «'+existing.name+'»? Его старые изображения останутся в галерее.'))return;
        settings().customProfiles=settings().customProfiles.filter(x=>x.id!==existing.id);saveSettings();mediaSlots?.refresh?.();close();refresh();
    });
    button('Отмена',actions,close);
    button('Сохранить',actions,()=>{
        const postsValue=posts.value.trim(),number=postsValue===''?null:Number(postsValue);
        if(number!==null&&(!Number.isInteger(number)||number<1||number>20)){status.textContent='Количество постов: от 1 до 20.';return;}
        const profile=normalizeProfile({
            id:existing?.id||'custom_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8),
            name:name.value,kind:kind.value,directorPrompt:field.value,visible:visible.checked,aspectRatio:aspect.value,includeText:kind.value==='snapshot'||textMode.value!=='no',
            parser:{posts:number,instructions:parser.value,options:Object.fromEntries(Object.entries(switches).map(([k,el])=>[k,el.checked]))}
        });
        if(!profile){status.textContent='Заполни название и инструкцию режиссёра.';return;}
        const store=settings(),at=store.customProfiles.findIndex(x=>x.id===profile.id);
        if(at>=0)store.customProfiles[at]=profile;else store.customProfiles.push(profile);
        saveSettings();mediaSlots?.refresh?.();close();refresh();
    },true);
    dialog.append(form,status,actions);
    if(!window.matchMedia?.('(pointer:coarse)').matches)name.focus({preventScroll:true});
}
function openAllCodePrompts() {
    const {dialog,close}=shell('SP Imagen · Все системные промпты','spi-all-code-prompts');
    const intro=document.createElement('p');intro.textContent='Здесь все остальные системные инструкции, кроме профилей Snapshot, Comic и Story Page. Изменения действуют только внутри SP Imagen. Каждый текст можно вернуть к исходному.';
    const list=document.createElement('div');list.className='spi-code-prompt-list';
    for (const [key,label] of Object.entries(CODE_PROMPT_LABELS)) {
        const details=document.createElement('details');details.className='spi-code-prompt';
        const summary=document.createElement('summary');summary.textContent=label;details.append(summary);
        const area=document.createElement('textarea');area.value=resolveCodePrompt(settings().codePrompts,key);area.className='spi-code-prompt-area';area.spellcheck=false;
        const actions=document.createElement('div');actions.className='spi-dialog-actions';
        const status=document.createElement('span');status.className='spi-status';
        button('Вернуть исходный',actions,()=>{if(!confirm('Вернуть исходную инструкцию?'))return;delete settings().codePrompts[key];area.value=CODE_PROMPT_DEFAULTS[key];saveSettings();status.textContent='Восстановлено.';});
        button('Сохранить',actions,()=>{if(!area.value.trim()){status.textContent='Пустую инструкцию сохранить нельзя.';return;}settings().codePrompts[key]=area.value;saveSettings();status.textContent='Сохранено.';},true);
        details.append(area,actions,status);list.append(details);
    }
    const footer=document.createElement('div');footer.className='spi-dialog-actions';button('Закрыть',footer,close,true);
    dialog.append(intro,list,footer);
}

function formField(parent, labelText, control, note = '') {
    const label = document.createElement('label');
    label.className = 'spi-field';
    const title = document.createElement('span');
    title.textContent = labelText;
    label.append(title, control);
    if (note) { const small = document.createElement('small'); small.textContent = note; label.append(small); }
    addFieldHelp(label, labelText, note);
    parent.append(label);
    return control;
}

function input(value = '', type = 'text') {
    const node = document.createElement('input');
    node.type = type; node.value = value;
    return node;
}

function select(options, value) {
    const node = document.createElement('select');
    for (const [key, label] of Object.entries(options)) {
        const option = document.createElement('option'); option.value = key; option.textContent = label; node.append(option);
    }
    node.value = value;
    return node;
}

function openTextApiSettings({ back = false } = {}) {
    const draft = clone(settings().textApi || defaultTextApiSettings());
    const { dialog, close, closed } = shell('SP Imagen · Текстовая модель', 'spi-connection-window', { back });
    const grid = document.createElement('div'); grid.className = 'spi-form-grid';
    const status = document.createElement('p'); status.className = 'spi-status'; status.setAttribute('role', 'status');
    const actions = document.createElement('div'); actions.className = 'spi-dialog-actions';
    // Mount the complete dialog before any asynchronous profile discovery.
    dialog.append(grid, status, actions);
    const mode = select({ st: 'Профиль подключения SillyTavern', direct: 'Прямой OpenAI-совместимый API' }, draft.mode);
    formField(grid, 'Откуда брать модель', mode);
    const profile = document.createElement('select');
    const profileControl = formField(grid, 'Профиль SillyTavern', profile, 'Основной RP-чат не переключается.');
    const refreshProfilesButton = button('↻ Обновить профили', grid, () => void refreshProfiles());
    refreshProfilesButton.classList.add('spi-refresh-profiles');
    const endpoint = input(draft.endpoint); const endpointControl = formField(grid, 'Endpoint', endpoint, 'Адрес до /v1; SP Imagen добавит /chat/completions.');
    const model = input(draft.model); const modelControl = formField(grid, 'Модель', model, 'Точное ID модели вашего API.');
    const token = input(draft.apiKey, 'password'); token.autocomplete = 'off';
    const tokenWrap = document.createElement('div'); tokenWrap.className = 'spi-token-row'; tokenWrap.append(token);
    button('Показать', tokenWrap, () => { token.type = token.type === 'password' ? 'text' : 'password'; tokenWrap.lastElementChild.textContent = token.type === 'password' ? 'Показать' : 'Скрыть'; });
    const tokenControl = formField(grid, 'API-ключ', tokenWrap, 'Не попадает в экспорты SP Imagen.');
    const temperature = input(draft.temperature, 'number'); temperature.min = '0'; temperature.max = '2'; temperature.step = '0.01'; formField(grid, 'Temperature · прямой API', temperature);
    const sampling = {};
    const samplingNotes = {
      stTemperature:'Пусто — температура из выбранного пресета ST. Меньше — предсказуемее, больше — разнообразнее.',
      topP:'Пусто — из пресета ST или по умолчанию API. Ограничивает выбор вероятных токенов.',
      frequencyPenalty:'Пусто — наследовать. Уменьшает повторы слов. Для Chat Completion / совместимого API.',
      presencePenalty:'Пусто — наследовать. Поощряет новые темы. Для Chat Completion / совместимого API.',
    };
    for(const [key,limits] of Object.entries(TEXT_SAMPLING_FIELDS)){
      const control=input(draft[key]??'','number');
      control.min=String(limits.min);control.max=String(limits.max);control.step=String(limits.step);
      control.placeholder='Как в пресете / API';
      formField(grid,limits.label+(key==='stTemperature'?' · профиль ST':''),control,samplingNotes[key]);
      sampling[key]=control;
    }
    const maxTokens = input(draft.maxTokens, 'number'); maxTokens.min = '1000'; maxTokens.max = '100000'; maxTokens.step = '1000'; formField(grid, 'Максимум токенов', maxTokens);
    const streaming=input('','checkbox');streaming.checked=draft.streaming;
    formField(grid,'Streaming · потоковый ответ',streaming,'Режиссёр получает готовый результат после завершения потока.');
    const jsonMode=input('','checkbox');jsonMode.checked=draft.jsonMode;
    formField(grid,'JSON Mode · прямой API',jsonMode,'Включай только если модель поддерживает response_format: json_object. Для профилей SillyTavern настройка не применяется.');
    const jailbreak=input('','checkbox');jailbreak.checked=draft.jailbreak;
    formField(grid,'Jailbreak · дополнительная system-инструкция',jailbreak,'Необязательная собственная инструкция. Может повлиять на строгий формат HTML.');
    const jailbreakText=document.createElement('textarea');jailbreakText.className='spi-short-area';jailbreakText.value=draft.jailbreakText;
    const jailbreakControl=formField(grid,'Текст Jailbreak',jailbreakText,'Включается только галочкой.');
    const reasoningMode=select({inherit:'Как в профиле / по умолчанию',off:'Отключить (если модель поддерживает)',effort:'Уровень reasoning',budget:'Бюджет reasoning'},draft.reasoningMode);
    formField(grid,'Reasoning',reasoningMode);
    const reasoningProtocol=select({auto:'Определить по провайдеру',openrouter:'OpenRouter',openai:'OpenAI'},draft.reasoningProtocol);
    const protocolControl=formField(grid,'Протокол reasoning',reasoningProtocol,'Для нестандартного прокси укажи протокол вручную.');
    const reasoningEffort=select({minimal:'Minimal',low:'Low',medium:'Medium',high:'High',xhigh:'XHigh'},draft.reasoningEffort);
    const effortControl=formField(grid,'Уровень',reasoningEffort,'Доступные уровни зависят от конкретной модели.');
    const reasoningBudget=input(draft.reasoningBudget,'number');reasoningBudget.min='128';reasoningBudget.max='100000';reasoningBudget.step='128';
    const budgetControl=formField(grid,'Бюджет токенов',reasoningBudget,'Только прямой API OpenRouter.');
    const readDraft = () => {
      const overrides={};
      for(const [key,control] of Object.entries(sampling)){
        const limits=TEXT_SAMPLING_FIELDS[key],value=control.value.trim();
        if(control.validity.badInput||value!==''&&(!Number.isFinite(Number(value))||Number(value)<limits.min||Number(value)>limits.max))
          throw new Error(limits.label+': укажи число от '+limits.min+' до '+limits.max+' или оставь поле пустым.');
        overrides[key]=value===''?null:Number(value);
      }
      if(mode.value==='direct'&&reasoningMode.value==='inherit'&&(temperature.value.trim()===''||temperature.validity.badInput||Number(temperature.value)<0||Number(temperature.value)>2))
        throw new Error('Temperature: укажи число от 0 до 2.');
      return normalizeTextApiSettings({
      ...draft,...overrides,mode:mode.value,profileId:profile.value,endpoint:endpoint.value,apiKey:token.value,
      model:model.value,temperature:temperature.value===''?draft.temperature:Number(temperature.value),maxTokens:Number(maxTokens.value),
      streaming:streaming.checked,jsonMode:jsonMode.checked,jailbreak:jailbreak.checked,jailbreakText:jailbreakText.value,
      reasoningMode:reasoningMode.value,reasoningProtocol:reasoningProtocol.value,
      reasoningEffort:reasoningEffort.value,reasoningBudget:Number(reasoningBudget.value)
      });
    };
    const approveTarget = next => {
        if (next.mode !== 'direct') return next;
        const origin = directTextOrigin(next.endpoint);
        if (next.approvedOrigin !== origin) {
            const warning = 'Этот API-сервер получит твой ключ и отправляемые режиссёру данные.\n\nАдрес: '+origin
              +'\n\nРазрешить передачу ТОЛЬКО этому серверу? Отмена заблокирует запрос.';
            if (!window.confirm(warning)) throw new Error('Подключение к стороннему API не разрешено.');
            next.approvedOrigin = origin;
            draft.approvedOrigin = origin;
        }
        return next;
    };
    const refreshMode = () => {
        profileControl.parentElement.hidden = mode.value !== 'st';
        refreshProfilesButton.hidden = mode.value !== 'st';
        for (const control of [endpointControl, modelControl, tokenControl]) control.parentElement.hidden = mode.value !== 'direct';
        const directSampling=mode.value==='direct'&&reasoningMode.value==='inherit';
        temperature.parentElement.hidden=!directSampling;
        sampling.stTemperature.parentElement.hidden=mode.value!=='st';
        for(const key of ['topP','frequencyPenalty','presencePenalty'])
          sampling[key].parentElement.hidden=mode.value==='direct'&&!directSampling;
        jailbreakControl.parentElement.hidden=!jailbreak.checked;
        protocolControl.parentElement.hidden=reasoningMode.value==='inherit';
        effortControl.parentElement.hidden=reasoningMode.value!=='effort';
        budgetControl.parentElement.hidden=reasoningMode.value!=='budget';
    };
    for(const control of [mode,reasoningMode,jailbreak])control.addEventListener('change',refreshMode);
    const fillProfiles = (profiles, selected) => {
        const choices=[['','Выбери профиль'],...profiles.map(item=>[String(item.id),item.name])];
        // The saved choice is preserved if discovery fails or the profile was renamed.
        if(selected&&!profiles.some(item=>item.id===selected))choices.push([String(selected),'Сохранённый профиль ('+selected+')']);
        const existing=new Map([...profile.options].map(option=>[option.value,option]));
        for(const [position,[id,name]] of choices.entries()){
            let option=existing.get(id);if(!option){option=document.createElement('option');option.value=id;}
            if(option.textContent!==name)option.textContent=name;
            if(profile.children[position]!==option)profile.insertBefore(option,profile.children[position]||null);existing.delete(id);
        }
        for(const option of existing.values())option.remove();
        profile.value = selected || '';
    };
    let discoverRun = 0;
    let disposed = false;
    async function refreshProfiles() {
        const currentRun = ++discoverRun;
        refreshProfilesButton.disabled = true;
        status.textContent = 'Загружаю профили SillyTavern…';
        try {
            let timer;
            const timeout = new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('Не удалось получить список профилей за 8 секунд. Можно попробовать ещё раз или выбрать прямой API.')), 8000);
            });
            let profiles;
            try { profiles = await Promise.race([listSillyTavernProfiles(context()), timeout]); }
            finally { clearTimeout(timer); }
            if (disposed || currentRun !== discoverRun) return;
            fillProfiles(profiles, profile.value);
            status.textContent = profiles.length ? `Найдено профилей: ${profiles.length}.` : 'Список профилей пуст. Проверь Connection Manager SillyTavern или выбери прямой API.';
        } catch (error) {
            if (disposed || currentRun !== discoverRun) return;
            status.textContent = String(error?.message || error);
        } finally {
            if (!disposed && currentRun === discoverRun) refreshProfilesButton.disabled = false;
        }
    }
    fillProfiles([], draft.profileId);
    refreshMode();
    button('Проверить подключение', actions, async event => {
        const control = event.currentTarget; control.disabled = true; status.textContent = 'Проверяю подключение…';
        try {
            const next = approveTarget(readDraft());
            if (next.mode === 'st') { await testSillyTavernProfile(context(), next, undefined, resolveCodePrompt(settings().codePrompts,'text_profile_connection_test')); status.textContent = 'Выбранный профиль SillyTavern ответил.'; }
            else { const models = await testTextApi(next); status.textContent = models.length ? `Подключение работает. Моделей найдено: ${models.length}.` : 'Подключение ответило, но список моделей пуст.'; }
        } catch (error) { status.textContent = String(error?.message || error); }
        finally { control.disabled = false; }
    });
    button('Проверить параметры · 1 текстовый запрос',actions,async event=>{
      const control=event.currentTarget;control.disabled=true;
      status.textContent='Проверяю настройки реальным запросом к модели. Он может быть платным…';
      try {
       const next=approveTarget(readDraft());
       const response=await generateTextCompletion({...next,maxTokens:Math.max(1000,Math.min(2048,next.maxTokens))},
         [{role:'system',content:'Answer only OK.'},{role:'user',content:'OK'}],undefined,context());
       status.textContent='Ответ модели: '+response.slice(0,150);
      }catch(error){status.textContent='Режим не подтверждён: '+String(error?.message||error);}
      finally{control.disabled=false;}
    });
    button('Отмена', actions, close);
    button('Сохранить', actions, () => {
        let next;
        try { next = approveTarget(readDraft()); }
        catch(error){status.textContent=String(error?.message||error);return;}
        if (next.mode === 'st' && !next.profileId) { status.textContent = 'Выбери отдельный профиль SillyTavern.'; return; }
        if (next.mode === 'direct' && (!next.endpoint || !next.apiKey || !next.model)) { status.textContent = 'Заполни endpoint, API-ключ и модель.'; return; }
        if(next.jailbreak&&!next.jailbreakText.trim()){status.textContent='Jailbreak включён, но текст пуст.';return;}
        try{
         const profile=next.mode==='st'?context().ConnectionManagerRequestService?.getProfile?.(next.profileId):null;
         if(next.reasoningMode!=='inherit')reasoningRequestOptions(next,profile,next.mode==='st');
        }catch(error){status.textContent=String(error?.message||error);return;}
        settings().textApi = next; saveSettings(); close();
    }, true);
    void closed.then(() => { disposed = true; discoverRun++; });
    void refreshProfiles();
    return closed;
}

function openNovelAISettings({back=false,tab='connection'}={}){
    const window=shell('SP Imagen · Настройки генерации','spi-connection-window spi-style-window spi-novelai-tabs',{back});
    const tabs=document.createElement('div');tabs.className='spi-novelai-tabbar';tabs.setAttribute('role','tablist');
    const body=document.createElement('div');body.className='spi-novelai-tabbody';
    window.dialog.append(tabs,body);body.id='spi-novelai-tabpanel';body.setAttribute('role','tabpanel');
    let active='',connectionDirty=()=>false;
    const show=(next,force=false)=>{
        if(active===next)return;
        if(!force&&active!=='styles'&&connectionDirty()&&!confirm('Перейти без сохранения изменений подключения?'))return;
        active=next;body.replaceChildren();
        for(const [id,node] of controls){node.setAttribute('aria-selected',String(id===next));node.tabIndex=id===next?0:-1;}
        body.setAttribute('aria-labelledby','spi-novelai-tab-'+next);
        if(next==='styles')openStyleLibrary({host:{dialog:body,closed:window.closed}});
        else if(next==='universal')connectionDirty=renderUniversalApiConnection({dialog:body,close:window.close});
        else connectionDirty=renderNovelAIConnection({dialog:body,close:window.close,closed:window.closed,onSaved:()=>show('styles',true)});
    };
    const controls=new Map([['connection','Подключение'],['universal','Универсальный API'],['styles','Стили']].map(([id,label])=>{
        const node=button(label,tabs,()=>show(id));node.setAttribute('role','tab');node.id='spi-novelai-tab-'+id;node.setAttribute('aria-controls',body.id);return [id,node];
    }));
    tabs.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'connection':e.key==='End'?'styles':(['connection','universal','styles'][( ['connection','universal','styles'].indexOf(active)+(e.key==='ArrowRight'?1:2))%3]);show(next);controls.get(active)?.focus();}});
    show(tab,true);
    return window.closed;
}
function renderUniversalApiConnection({dialog,close}) {
    const state=settings();
    const saved=normalizeUniversalApiSettings(state.universalApi);
    const grid=document.createElement('div');grid.className='spi-form-grid';
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    dialog.append(grid,status,actions);
    const provider=select({novelai:'NovelAI',naistera:'NAISTERA',universal:'Универсальный API'},state.imageProvider);
    formField(grid,'Единое подключение для всех стилей',provider,'Провайдер выбирается здесь. Стили сохраняют только совместимые параметры генерации.');
    provider.addEventListener('change',()=>{state.imageProvider=provider.value;saveSettings();status.textContent='Подключение для всех стилей изменено.';});
    const field=(label,key,kind='text',description='')=>{
        const node=kind==='textarea'?document.createElement('textarea'):input(saved[key],kind);
        if(kind==='textarea'){node.value=saved[key];node.rows=key==='bodyTemplate'?8:3;node.spellcheck=false;}
        if(key==='apiKey')node.autocomplete='off';
        formField(grid,label,node,description);return node;
    };
    const endpoint=field('Полный адрес endpoint','endpoint','url','Например, https://example.com/v1/images/generations');
    const apiKey=field('API-ключ','apiKey','password');
    const model=field('Модель','model');
    const authHeader=field('Заголовок авторизации','authHeader','text','Обычно Authorization. Оставь пустым, если ключ передаётся иначе.');
    const authPrefix=field('Префикс ключа','authPrefix','text','Обычно Bearer с пробелом в конце.');
    const extraHeaders=field('Дополнительные заголовки (JSON)','extraHeaders','textarea');
    const bodyTemplate=field('Тело POST-запроса (JSON)','bodyTemplate','textarea','Переменные: {{prompt}}, {{style}}, {{model}}, {{aspectRatio}}, {{size}}.');
    const responsePath=field('Путь к base64 в ответе','responsePath','text','Например: data.0.b64_json. Оставь пустым, если ответ содержит изображение по URL или бинарно.');
    const imageUrlPath=field('Путь к URL изображения','imageUrlPath','text','Например: data.0.url. Если заполнен, используется вместо base64.');
    const values=()=>({endpoint:endpoint.value.trim(),apiKey:apiKey.value.trim(),model:model.value.trim(),authHeader:authHeader.value,authPrefix:authPrefix.value,extraHeaders:extraHeaders.value,bodyTemplate:bodyTemplate.value,responsePath:responsePath.value.trim(),imageUrlPath:imageUrlPath.value.trim()});
    let initial=JSON.stringify(saved);const dirty=()=>JSON.stringify(values())!==initial;
    button('Проверить связь',actions,async event=>{
        const control=event.currentTarget;
        control.disabled=true;
        status.textContent='Проверяю доступность endpoint…';
        try{
            const current=normalizeUniversalApiSettings(values());
            if(!current.endpoint)throw new Error('Сначала укажи адрес API.');
            let url;
            try{url=new URL(current.endpoint);}catch{throw new Error('Укажи полный адрес API, включая https://.');}
            if(!['http:','https:'].includes(url.protocol))throw new Error('Поддерживаются только HTTP и HTTPS адреса.');
            const controller=new AbortController();
            const timer=setTimeout(()=>controller.abort(),10000);
            let response;
            try{response=await fetch(url.href,{method:'OPTIONS',mode:'cors',cache:'no-store',signal:controller.signal});}
            finally{clearTimeout(timer);}
            if(response.status>=200&&response.status<300)status.textContent='Связь есть: сервер доступен (HTTP '+response.status+'). Ключ и поддержку генерации проверит только реальный запрос.';
            else if([401,403,405,404].includes(response.status))status.textContent='Сервер отвечает (HTTP '+response.status+'). Endpoint доступен, но проверка OPTIONS не подтверждает авторизацию или поддержку генерации.';
            else status.textContent='Сервер ответил: HTTP '+response.status+'. Проверь endpoint и настройки API.';
        }catch(error){
            status.textContent=error?.name==='AbortError'?'Время ожидания истекло. Сервер не ответил за 10 секунд.':error instanceof TypeError?'Не удалось получить ответ. Проверь адрес, CORS и доступность сервера.':String(error?.message||error);
        }finally{control.disabled=false;}
    });
    button('Сохранить настройки',actions,()=>{
        const next=normalizeUniversalApiSettings(values());
        if(!next.endpoint||!next.apiKey||!next.model){status.textContent='Заполни адрес API, ключ и модель.';return;}
        state.universalApi=next;saveSettings();initial=JSON.stringify(next);status.textContent='Настройки сохранены.';
    },true);
    button('Отмена',actions,close);
    return dirty;
}

function renderNovelAIConnection({dialog,close,onSaved}) {
    const state=settings();
    const grid=document.createElement('div');grid.className='spi-form-grid';
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    dialog.append(grid,status,actions);
    const tokenField=(label,value,description)=>{
        const token=input(value,'password');token.autocomplete='off';
        const wrap=document.createElement('div');wrap.className='spi-token-row';wrap.append(token);
        button('Показать',wrap,event=>{token.type=token.type==='password'?'text':'password';event.currentTarget.textContent=token.type==='password'?'Показать':'Скрыть';});
        formField(grid,label,wrap,description);return token;
    };
    const token=tokenField('API-токен NovelAI',state.novelai.apiKey,'Постоянный токен pst-. Отправляется только на официальный сервер.');
    const neverSpend=input('','checkbox');neverSpend.checked=state.novelai.neverSpendAnlas;
    formField(grid,'Ни в коем случае не тратить Anlas',neverSpend,'Глобальная защита NovelAI, не зависит от пресета.');
    const proxyToken=tokenField('Токен NAISTERA',state.naistera.apiKey,'Отдельное подключение; расходует квоту NAISTERA.');
    const check=async(event,proxy)=>{
        const control=event.currentTarget;control.disabled=true;status.textContent='Проверяю подключение…';
        try{
            if(proxy){const models=await checkNaisteraConnection({...state.naistera,apiKey:proxyToken.value.trim()});status.textContent='NAISTERA подключена. Модели: '+models.map(id=>NAISTERA_MODELS[id]||id).join(', ');}
            else{const sub=await checkNovelAISubscription({...state.novelai,apiKey:token.value.trim()});status.textContent='NovelAI подключён: '+(sub?.tier===3?'Opus':'уровень '+(sub?.tier??'?'));}
        }catch(error){status.textContent=String(error?.message||error);}finally{control.disabled=false;}
    };
    button('Проверить NovelAI',actions,e=>void check(e,false));
    button('Проверить NAISTERA',actions,e=>void check(e,true));
    const initial=JSON.stringify([token.value,proxyToken.value,neverSpend.checked]);
    const dirty=()=>initial!==JSON.stringify([token.value,proxyToken.value,neverSpend.checked]);
    button('Отмена',actions,close);
    button('Сохранить',actions,()=>{
        const root=settings();
        root.novelai.apiKey=token.value.trim();root.naistera.apiKey=proxyToken.value.trim();
        root.novelai.neverSpendAnlas=neverSpend.checked;
        saveSettings();onSaved();
    },true);
    return dirty;
}

function openStyleLibrary({ back = false, host = null } = {}) {
    const rootSettings = settings();
    let novelai = rootSettings.novelai;
    const { dialog, closed } = host || shell('SP Imagen · Стили', 'spi-style-window', { back });
    const layout = document.createElement('div'); layout.className = 'spi-style-layout';
    const library = document.createElement('section'); library.className = 'spi-style-library';
    const editor = document.createElement('section'); editor.className = 'spi-style-editor';
    const editorTitle = document.createElement('h3'); editorTitle.textContent = 'Редактор';
    const editorStatus = document.createElement('p'); editorStatus.className = 'spi-status';
    const name = input(''); const value = document.createElement('textarea');
    value.placeholder = 'Например: 0.5::artist:name::, soft warm light, delicate lineart';
    const nameField = formField(editor, 'Название', name);
    const valueField = formField(editor, 'Стиль-префикс', value);
    nameField.parentElement.hidden = true; valueField.parentElement.hidden = true;
    const section=(title,open=false)=>{
      const details=document.createElement('details');details.className='spi-preset-section';details.open=open;
      const summary=document.createElement('summary');summary.textContent=title;
      const body=document.createElement('div');body.className='spi-preset-grid';details.append(summary,body);editor.append(details);return body;
    };
    const promptGrid=section('Позитивный промпт',true);promptGrid.append(valueField.parentElement);
    const quality=select(QUALITY_PRESETS,'none');const qualityField=formField(promptGrid,'Quality tags',quality,'Автоматические теги качества могут мешать тексту на картинке.');
    const complexity=select({none:'Не задано',low:'Low',medium:'Medium',high:'High',ultra:'Ultra'},'none');const complexityField=formField(promptGrid,'Complexity',complexity);
    const transparent=input('','checkbox');const transparentField=formField(promptGrid,'Transparent BG',transparent,'Добавляет тег прозрачного фона (V5).');
    const negativeGrid=section('Негативный промпт');
    const uc=select(UC_PRESETS,'none');const ucField=formField(negativeGrid,'Undesired Content',uc,'Heavy и Human Focus могут мешать панелям и коллажам.');
    const presetGrid=section('Модель и формат');
    const aspect=select(ASPECT_POLICIES,'legacy');formField(presetGrid,'Соотношение сторон',aspect,'Ротация: форматы по очереди перед запросом к режиссёру.');
    const samplingGrid=section('Сэмплирование');
    const presetProvider=select({novelai:'NovelAI',naistera:'NAISTERA',universal:'Универсальный API'},rootSettings.imageProvider);
    const providerField=formField(presetGrid,'Подключение',presetProvider); providerField.hidden=true; presetProvider.disabled=true;
    const presetModel=select(NOVELAI_MODEL_CHOICES,V5_FULL_MODEL);
    const modelField=formField(presetGrid,'Model',presetModel);
    const presetMode=select({anime:'Anime',furry:'Furry'},'anime');
    const modeField=formField(presetGrid,'Mode',presetMode);
    const effort=select({medium:'Medium',high:'High'},'high');
    const effortField=formField(presetGrid,'Effort',effort);
    const proxyModel=select(NAISTERA_MODELS,'novelai-v5');
    const proxyModelField=formField(presetGrid,'Model',proxyModel);
    const resolution=select({small:'Small',normal:'Normal',big:'Big'},'normal');
    const resolutionField=formField(presetGrid,'Размер',resolution);
    const steps=input(23,'number');steps.min='1';steps.max='50';formField(samplingGrid,'Steps',steps);
    const cfg=input(7);cfg.inputMode='decimal';formField(samplingGrid,'CFG scale',cfg);
    const rescale=input(0);rescale.inputMode='decimal';formField(samplingGrid,'CFG rescale',rescale);
    const sampler=select(NOVELAI_SAMPLERS,'k_euler_ancestral');formField(samplingGrid,'Sampler',sampler);
    const seed=input(-1,'number');seed.min='-1';seed.max='4294967295';const seedField=formField(samplingGrid,'Seed',seed);
    const negative=document.createElement('textarea');negative.className='spi-style-negative';negative.placeholder='bad anatomy, low quality, ...';
    const negativeField=formField(editor,'Негативный промпт',negative);negativeGrid.append(negativeField.parentElement);
    const noise=select({native:'Native',karras:'Karras',exponential:'Exponential',polyexponential:'Polyexponential'},'karras');const noiseField=formField(samplingGrid,'Noise schedule',noise);
    const variety=input(0,'number');variety.min='0';variety.step='any';const varietyField=formField(samplingGrid,'Variety+ / Skip CFG sigma',variety,'V4.5: 0 — выключено.');
    const mediumNote=document.createElement('p');mediumNote.className='spi-status';mediumNote.textContent='Medium: 14 Steps, Euler Ancestral, фиксированный негатив NovelAI. Твой негатив сохранён, но не отправляется.';
    editor.append(mediumNote);
    const quick=input('', 'checkbox');quick.checked=rootSettings.quickStyleSwitch;formField(editor,'Плавающий переключатель пресетов',quick);quick.parentElement.classList.add('spi-quick-style-setting');
    quick.onchange=()=>{rootSettings.quickStyleSwitch=quick.checked;saveSettings();};
    editor.prepend(editorTitle);
    editor.append(editorStatus);
    const show=(control,on)=>{control.parentElement.hidden=!on;};
    function syncPresetFields(){
      const direct=presetProvider.value==='novelai',proxy=presetProvider.value==='naistera',universal=presetProvider.value==='universal',full=direct&&presetModel.value===V5_FULL_MODEL;
      samplingGrid.parentElement.hidden=universal;negativeGrid.hidden=universal;
      const medium=direct?novelAIModelFromControls(presetModel.value,effort.value)===MEDIUM_MODEL:proxyModel.value==='novelai-v5-medium';
      show(modelField,direct);show(modeField,direct);show(effortField,full);show(proxyModelField,proxy);
      show(resolutionField,direct);show(seedField,direct);
      for(const field of [steps,rescale,sampler])field.disabled=medium;
      negative.disabled=medium;uc.disabled=medium;mediumNote.hidden=!medium;
      show(qualityField,direct);show(ucField,direct);show(complexityField,direct&&presetModel.value.startsWith('nai-diffusion-5-'));show(transparentField,direct&&presetModel.value.startsWith('nai-diffusion-5-'));show(noiseField,direct&&presetModel.value.startsWith('nai-diffusion-4-5'));show(varietyField,direct&&presetModel.value.startsWith('nai-diffusion-4-5'));
      quality.querySelector?.('option[value="light"]') && (quality.querySelector('option[value="light"]').disabled=!presetModel.value.startsWith('nai-diffusion-5-'));
      uc.querySelector?.('option[value="furry"]') && (uc.querySelector('option[value="furry"]').disabled=presetModel.value==='nai-diffusion-4-5-curated');
    }
    function loadPreset(preset){
      const p=preset||presetFromSettings(rootSettings),v=p.settings;
      const activeProvider=rootSettings.imageProvider; presetProvider.value=activeProvider; const compatible=p.provider===activeProvider; aspect.value=v.aspectPolicy||'legacy';
      const source=compatible?v:presetFromSettings(rootSettings,activeProvider).settings;
      if(activeProvider==='novelai'){
       const controls=novelAIModelControls(source.model);presetModel.value=controls.model;effort.value=controls.effort;
       presetMode.value=source.mode||'anime';resolution.value=source.resolution||'normal';seed.value=source.seed??-1;quality.value=source.qualityPreset||'none';uc.value=source.ucPreset||'none';noise.value=source.noiseSchedule||'karras';variety.value=source.skipCfgAboveSigma||0;complexity.value=source.complexity||'none';transparent.checked=source.transparentBackground===true;
      }else if(activeProvider==='naistera')proxyModel.value=source.model;
      steps.value=source.steps??23;cfg.value=source.cfgScale??7;rescale.value=source.cfgRescale??0;sampler.value=source.sampler||'k_euler_ancestral';negative.value=source.negativePrompt||'';
      syncPresetFields();
    }
    function readPreset(previous){
      const provider=rootSettings.imageProvider,direct=provider==='novelai';
      const model=direct?novelAIModelFromControls(presetModel.value,effort.value):provider==='naistera'?proxyModel.value:rootSettings.universalApi.model;
      return provider==='universal'?{provider,settings:{aspectPolicy:aspect.value}}:presetFromSettings(rootSettings,provider,{...(previous?.provider===provider?previous.settings:{}),model,steps:Number(steps.value),cfgScale:cfg.value,cfgRescale:rescale.value,sampler:sampler.value,negativePrompt:negative.value,aspectPolicy:aspect.value,...(direct?{mode:presetMode.value,resolution:resolution.value,seed:Number(seed.value),qualityPreset:quality.value,ucPreset:uc.value,noiseSchedule:noise.value,skipCfgAboveSigma:Number(variety.value),complexity:complexity.value,transparentBackground:transparent.checked}:{})});
    }
    let selectedId = novelai.activeStyleId || novelai.styles[0]?.id || '';

    const persist = () => {
        rootSettings.novelai = novelai = normalizeNovelAISettings(novelai);
        saveSettings();
    };
    const current = () => novelai.styles.find(style => style.id === selectedId);
    let editorStyleId;
    const syncEditor = () => {
        const style = current();
        nameField.parentElement.hidden = !style; valueField.parentElement.hidden = !style;
        if (editorStyleId !== (style?.id || '')) {
            editorStyleId = style?.id || '';
            name.value = style?.name || ''; value.value = style?.value || '';
            loadPreset(style?.preset || presetFromSettings(rootSettings));
        }
        editorStatus.textContent = style ? (novelai.activeStyleId === style.id ? 'Активный стиль · автосохранение' : 'Выбран для редактирования · автосохранение') : 'Без пресета · базовые настройки · автосохранение';
    };
    const header = document.createElement('div'); header.className = 'spi-style-header';
    const heading = document.createElement('h3'); heading.textContent = 'Пресеты стилей'; header.append(heading);
    const controls = document.createElement('div'); controls.className = 'spi-style-controls'; header.append(controls);
    const rows = document.createElement('div'); rows.className = 'spi-style-rows';
    library.append(header, rows);
    const iconButton = (symbol, label, parent, action) => {
        const node = button(symbol, parent, action); node.classList.add('spi-style-icon');
        node.title = label; node.setAttribute('aria-label', label); return node;
    };
    const newStyle = iconButton('+', 'Новый стиль', controls, () => {
        const style = { id: `spi-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: `Стиль ${novelai.styles.length + 1}`, value: '', preset:clone(current()?.preset || activeStyle(novelai)?.preset || presetFromSettings(rootSettings)) };
        novelai.styles.push(style); selectedId = style.id; persist(); renderList(); syncEditor(); name.focus({preventScroll:true}); name.select();
        revealSelected();
    });
    newStyle.classList.add('spi-style-new');
    const noneStyleButton = iconButton('⊘', 'Без стиля', controls, () => {
        novelai.activeStyleId = ''; selectedId=''; persist(); syncListState(); syncEditor();
    });
    noneStyleButton.dataset.styleNone = '';
    const syncListState = () => {
        noneStyleButton.setAttribute('aria-pressed', String(!novelai.activeStyleId));
        for (const row of rows.querySelectorAll('.spi-style-row')) {
            const id = row.dataset.styleId;
            const active = novelai.activeStyleId === id;
            row.classList.toggle('spi-selected', selectedId === id);
            const control = row.querySelector('[data-style-activate]');
            if (control) {
                const symbol = active ? '●' : '○';
                if (control.textContent !== symbol) control.textContent = symbol;
                control.title = active ? 'Выключить стиль' : 'Сделать активным';
                control.setAttribute('aria-label', control.title);
                control.setAttribute('aria-pressed', String(active));
            }
        }
    };
    const revealSelected = () => {
        const row = [...rows.children].find(node => node.dataset.styleId === selectedId);
        if (!row) return;
        const rect = row.getBoundingClientRect(), bounds = rows.getBoundingClientRect();
        if (rect.bottom > bounds.bottom) rows.scrollTop += rect.bottom - bounds.bottom;
        else if (rect.top < bounds.top) rows.scrollTop -= bounds.top - rect.top;
    };
    const renderList = () => {
        const scrollTop = rows.scrollTop;
        const previous = new Map([...rows.children].map(row => [row.dataset.styleId, row]));
        let position = 0;
        for (const style of novelai.styles) {
            const id = style.id;
            let row = previous.get(id);
            if (!row) {
                row = document.createElement('div'); row.className = 'spi-style-row'; row.dataset.styleId = id;
                const activate = iconButton('○', 'Сделать активным', row, event => {
                    event.stopPropagation();
                    novelai.activeStyleId = novelai.activeStyleId === id ? '' : id; selectedId = id; persist(); syncListState(); syncEditor();
                });
                activate.dataset.styleActivate = '';
                const summary = document.createElement('button'); summary.type = 'button'; summary.className = 'menu_button spi-style-summary';
                summary.append(document.createElement('strong'), document.createElement('small'));
                summary.onclick = () => { if (selectedId === id) return; selectedId = id; syncListState(); syncEditor(); };
                row.append(summary);
                iconButton('⧉', 'Дублировать', row, event => {
                    event.stopPropagation();
                    const source = novelai.styles.find(item => item.id === id); if (!source) return;
                    const copy = { ...clone(source), id: `spi-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: `${source.name} — копия` };
                    novelai.styles.push(copy); selectedId = copy.id; persist(); renderList(); syncEditor(); revealSelected();
                });
                const remove = iconButton('', 'Удалить', row, event => {
                    event.stopPropagation();
                    const source = novelai.styles.find(item => item.id === id); if (!source || !confirm(`Удалить стиль «${source.name}»?`)) return;
                    novelai.styles = novelai.styles.filter(item => item.id !== id);
                    if (novelai.activeStyleId === id) novelai.activeStyleId = '';
                    if (selectedId === id) selectedId = novelai.styles[0]?.id || '';
                    persist(); renderList(); syncEditor();
                });
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                for (const [key, val] of Object.entries({viewBox:'0 0 24 24',width:'17',height:'17',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,val);
                const path = document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d','M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'); svg.append(path); remove.append(svg);
            }
            const title = row.querySelector('strong'), description = row.querySelector('small');
            const summary = row.querySelector('.spi-style-summary');
            summary.title = style.name;
            summary.setAttribute('aria-label', style.name);
            if (title.textContent !== style.name) title.textContent = style.name;
            if (description.textContent !== (style.value || 'Пустой стиль')) description.textContent = style.value || 'Пустой стиль';
            if (rows.children[position] !== row) rows.insertBefore(row, rows.children[position] || null);
            position++; previous.delete(id);
        }
        for (const row of previous.values()) row.remove();
        syncListState(); rows.scrollTop = scrollTop;
    };
    const saveEditor = () => {
        const style = current(); if (!style) return;
        style.name = name.value.trim() || style.name; style.value = value.value.trim(); persist();
        editorStatus.textContent = 'Сохранено автоматически.';
        const row = [...library.querySelectorAll('.spi-style-row')].find(node => node.dataset.styleId === style.id);
        if (!row) renderList(); else { const summary=row.querySelector('.spi-style-summary'); summary.title=style.name; summary.setAttribute('aria-label',style.name); row.querySelector('strong').textContent = style.name; row.querySelector('small').textContent = style.value || 'Пустой стиль'; }
    };
    const savePreset=()=>{
      const style=current(),previous=style?.preset||presetFromSettings(rootSettings);
      const next=readPreset(previous),v=next.settings;
      const errors=next.provider==='universal'?[]:cfgValidationErrors(v);
      if(next.provider!=='universal'&&(!Number.isInteger(v.steps)||v.steps<1||v.steps>50))errors.push('Steps: 1–50.');
      if(next.provider==='novelai'&&(!Number.isFinite(v.skipCfgAboveSigma)||v.skipCfgAboveSigma<0))errors.push('Skip CFG sigma: неотрицательное число.');
      if(next.provider==='novelai'&&(!Number.isInteger(v.seed)||v.seed< -1||v.seed>4294967295))errors.push('Seed: -1 или до 4294967295.');
      if(errors.length){editorStatus.textContent=errors.join(' ');return;}
      if(style){style.preset=next;persist();}
      else{
       if(next.provider==='novelai')Object.assign(novelai,v);else if(next.provider==='naistera')rootSettings.naistera={...rootSettings.naistera,...v};else rootSettings.universalApi.aspectPolicy=v.aspectPolicy||'legacy';
       persist();
      }
      editorStatus.textContent='Настройки пресета сохранены.';
    };
    presetProvider.onchange=null;
    for(const field of [presetModel,presetMode,effort,proxyModel,resolution,steps,cfg,rescale,sampler,seed,aspect,quality,uc,noise,variety,complexity,transparent]){
      field.addEventListener('change',()=>{syncPresetFields();savePreset();});
    }
    negative.addEventListener('input',savePreset);
    name.addEventListener('input', saveEditor); value.addEventListener('input', saveEditor);
    renderList(); syncEditor(); layout.append(library, editor);
    dialog.append(layout);
    return closed;
}

async function openLibrary() {
    migratePreviousChatData();
    return (await getLibraryRuntime()).openLibraryEditor();
}


const HUB_ICONS = Object.freeze({
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="8"/>',
    profiles: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    library: '<path d="M4 4h5v16H4zm5 0h5v16H9zm5 1 4-1 4 15-4 1zM4 8h5m0 0h5"/>',
    prompts: '<path d="M6 3h9l5 5v13H6zM15 3v6h5M9 13h8m-8 4h6"/>',
    last: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    generation: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
    text: '<path d="M4 5h16M4 10h12M4 15h16M4 20h10"/>',
    novelai: '<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z"/>',
    guide: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01"/>',
    arrow: '<path d="m9 6 6 6-6 6"/>',
});
function hubIcon(name) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'22',height:'22',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
    svg.innerHTML=HUB_ICONS[name];
    return svg;
}
function hubMenuAction(parent,{id,title,description,icon,featured=false,fresh=false},action){
    const node=button('',parent,action);
    node.classList.add('spi-hub-action');
    if(featured)node.classList.add('spi-hub-featured');
    node.dataset.spiAction=id;
    const glyph=document.createElement('span');glyph.className='spi-hub-icon';glyph.append(hubIcon(icon));
    const copy=document.createElement('span');copy.className='spi-hub-copy';
    const name=document.createElement('strong');name.textContent=title;
    if(fresh){const badge=document.createElement('span');badge.className='spi-hub-new';badge.textContent='NEW';name.append(badge);}
    const detail=document.createElement('small');detail.textContent=description;
    copy.append(name,detail);node.append(glyph,copy,hubIcon('arrow'));
    return node;
}
function hubMenuGroup(parent,label,featured=false){
    const section=document.createElement('section');section.className='spi-hub-group'+(featured?' spi-hub-grid':'');
    const heading=document.createElement('h3');heading.textContent=label;section.append(heading);parent.append(section);
    return section;
}

function openHub(page = 'home') {
    migratePreviousChatData();
    if (activeHub?.dialog.isConnected) {
        activeHub.setCollapsed(false);
        activeHub.dialog.querySelector('button:not([hidden])')?.focus();
        return activeHub.close;
    }
    let currentPage = page;
    const render = nextPage => {
        if(body.childElementCount&&currentPage===nextPage)return;
        currentPage = nextPage;
        body.replaceChildren();
        backButton.hidden = currentPage === 'home';
        heading.textContent = currentPage === 'home' ? 'SP Imagen' : 'SP Imagen · Настройки';
        if (currentPage === 'home') {
            const main=hubMenuGroup(body,'Творческая студия',true);
            const prompts=hubMenuAction(main,{id:'prompts',title:'Профили',description:'Режиссёры и форматы',icon:'profiles',featured:true,fresh:hasNew()},()=>void openPromptCenter({backToHub:true}));
            prompts.dataset.spiPrompts='';
            hubMenuAction(main,{id:'library',title:'Библиотека',description:'Внешность персонажей',icon:'library',featured:true},()=>void openRuntimeChild(openLibrary));
            const tools=hubMenuGroup(body,'Управление');
            hubMenuAction(tools,{id:'settings',title:'Настройки',description:'Модели и генерация',icon:'settings'},()=>render('settings'));
            hubMenuAction(tools,{id:'all-prompts',title:'Все промпты',description:'Системные инструкции',icon:'prompts'},openAllCodePrompts);
            hubMenuAction(tools,{id:'last-prompt',title:'Последний промпт',description:'Просмотр результата режиссёра',icon:'last'},openLastPrompt);
        } else if(currentPage==='connect'){
            heading.textContent='SP Imagen · Телефон';
            const section=hubMenuGroup(body,'Подключение');
            const help=document.createElement('p');help.textContent='Один раз подключи любой Кошка-телефон или Ness Fork. Телефон описывает снимок, SP Imagen составляет промпт и рисует с твоей библиотекой и стилем.';section.append(help);
            const steps=document.createElement('ol');steps.dataset.spiPhoneSteps='';
            for(const line of ['Настрой текстовую модель и художника в SP Imagen.','Нажми «Подключить телефон» ниже.','В настройках картинок телефона выбери профиль (по умолчанию «Phone — Social Media») и свой стиль.','Создавай фотографии как обычно. Для звёздочки ничего переключать обратно не нужно.']){const li=document.createElement('li');li.textContent=line;steps.append(li);}section.append(steps);
            const note=document.createElement('small');note.textContent='Кнопка выбирает SP Imagen в телефоне, сбрасывает ручную модель на авто и отключает Booru / внешний блок. Ключи и код телефона не меняются. Референсы-аватарки не поддерживаются; внешность берётся из библиотеки. Если телефон открыт, перезагрузи страницу после подключения.';section.append(note);
            const status=document.createElement('small');status.setAttribute('role','status');
            const connectButton=button('Подключить телефон',section,()=>{try{
                const st=context(),phone=st.extensionSettings.glassphone;
                const folder=SP_IMAGEN_FOLDER;
                if(!folder||!phone)throw Error('Сначала установи и открой настройки телефона.');
                if(!window.confirm('Выбрать SP Imagen для картинок телефона, сбросить ручную модель и отключить Booru / внешний блок?'))return;
                settings();configurePhone(phone,folder);st.saveSettingsDebounced?.();
                status.textContent='Подключено. Перезагрузи страницу и открой настройки картинок телефона.';
            }catch(error){status.textContent=String(error?.message||error);}},true);connectButton.dataset.spiPhoneConnect='';section.append(status);
        } else {
            const tools=hubMenuGroup(body,'Настройки студии');
            hubMenuAction(tools,{id:'generation',title:'Генерация',description:'Контекст и подготовка сцены',icon:'generation'},()=>void openRuntimeChild(()=>getRuntime().then(api=>api.openSettings())));
            hubMenuAction(tools,{id:'text-api',title:'Текстовая модель',description:'Подключение режиссёра',icon:'text'},()=>void openTextApiSettings({back:true}));
            hubMenuAction(tools,{id:'novelai',title:'Настройки NovelAI',description:'Художник и стили',icon:'novelai'},()=>void openNovelAISettings({back:true}));
            hubMenuAction(tools,{id:'connect',title:'Подключить телефон',description:'Кошка-телефон и Ness Fork',icon:'settings'},()=>render('connect'));
        }
        const quick=document.createElement('button');
        quick.type='button';quick.className='spi-guide-link spi-hub-guide';
        quick.append(hubIcon('guide'),document.createTextNode('Быстрый гайд'));
        quick.title='Небольшая экскурсия для первого знакомства с SP Imagen';
        quick.addEventListener('click',()=>void launchQuickGuide());
        body.append(quick);
        body.querySelector('button')?.focus();
    };
    const { overlay, dialog, close, heading, backButton, setCollapsed } = shell('SP Imagen', 'spi-hub', {
        back: () => render('home'),
        onClose: () => { activeHub = null; },
    });
    // Resolve the current chat palette to opaque colors, including custom SP Imagen colors.
    applyNessTheme(dialog,loadNessTheme()||activeNessThemeForEditor());
    activeHub = { dialog, close, setCollapsed, render };
    const body = document.createElement('nav');
    body.className = 'spi-hub-menu';
    body.setAttribute('aria-label', 'Разделы SP Imagen');
    dialog.append(body);
    const openRuntimeChild = async opener => {
        if (overlay.inert) return;
        overlay.inert = true;
        hubChildOpen = true;
        try { await opener(); }
        catch (error) { toastr.error(String(error?.message || error), 'SP Imagen'); }
        finally {
            hubChildOpen = false;
            if (overlay.isConnected) { overlay.inert = false; body.querySelector('button')?.focus(); }
        }
    };
    render(currentPage);
    return close;
}


// Navigation is part of the existing SP Imagen dialogs, not a parallel UI implementation.
// The guide never generates an image, sends a model request or saves user settings.
// Navigate actual SP Imagen screens. Keep the library mounted while introducing its fields.
async function showGuideSection(view) {
    if (view.startsWith('post-')) {
        if (view === 'post-star') {
            // Leave all editing dialogs using their normal close handlers before touring the chat.
            for (const overlay of [...document.querySelectorAll('.spi-overlay')].reverse()) {
                overlay.querySelector('.spi-close')?.click();
            }
            activeHub?.close?.();
        }
        return mediaSlots?.guideStep?.(view) ?? null;
    }
    const isLibrary = view === 'library' || view.startsWith('library-');
    const libraryOverlay = document.querySelector('#sp-imagen-review-overlay');
    if (isLibrary && libraryOverlay) {
        if (view === 'library') {
            // Only the actual Back control may leave a draft editor. Never discard or save it for the guide.
            libraryOverlay.querySelector('.ness-editor-back')?.click();
        } else if (view !== 'library-footer') {
            const api = await getLibraryRuntime();
            api.openFirstVisibleRecordForGuide();
        }
        const tabNames = {
            'library-appearance':'Внешность',
            'library-skin':'Внешность',
            'library-nsfw':'Внешность',
            'library-aliases':'Другие имена',
            'library-prompt':'Данные для промпта',
        };
        const tab = tabNames[view];
        if (tab) {
            const element = [...libraryOverlay.querySelectorAll('[role="tab"]')].find(node => node.textContent.trim() === tab);
            if(element?.getAttribute('aria-selected')!=='true')element?.click();
        }
        // The tour changes only which mode is visible. It never saves or
        // mutates the user's selected appearance tags.
        const modeLabel = view==='library-appearance'?'Ракурсы'
            :view==='library-skin'?'Под одеждой'
            :view==='library-nsfw'?'NSFW':null;
        if(modeLabel){
            const button=[...libraryOverlay.querySelectorAll('.ness-tagboard-modes button')]
              .find(node=>node.textContent.trim()===modeLabel);
            if(button?.getAttribute('aria-pressed')!=='true')button?.click();
        }
        return;
    }
    const novelaiWindow=document.querySelector('.spi-novelai-tabs');
    if(novelaiWindow&&['novelai','styles'].includes(view)){
        const tab=novelaiWindow.querySelector('#spi-novelai-tab-'+(view==='styles'?'styles':'connection'));
        if(tab?.getAttribute('aria-selected')!=='true')tab?.click();return;
    }
    // All previous feature panels are dismissed by their existing close handlers.
    const otherOverlays = [...document.querySelectorAll('.spi-overlay')].filter(node => !node.querySelector('.spi-hub'));
    for (const overlay of otherOverlays.reverse()) overlay.querySelector('.spi-close')?.click();
    if (libraryOverlay) {
        const closeLibrary=libraryOverlay.querySelector('.ness-close-dialog');
        closeLibrary?.click();
        if (libraryOverlay.isConnected) {
            if (!confirm('В библиотеке остались несохранённые изменения. Закрыть без сохранения и продолжить обучение?')) {
                throw new Error('Сначала сохрани библиотеку или закрой её вручную, чтобы продолжить обучение.');
            }
            closeLibrary?.click();
        }
    }
    await Promise.resolve();
    if (view === 'finish') return;
    openHub();
    if(view==='connect'){activeHub?.render('connect');return;}
    if (['settings','text-api','novelai','generation','styles'].includes(view)) activeHub?.render('settings');
    else activeHub?.render('home');
    if (view === 'home' || view === 'settings') return;
    if (view === 'prompts') openPromptCenter();
    else if (view === 'text-api') void openTextApiSettings().catch(error => console.warn('[SP Imagen] guide text API:',error));
    else if (view === 'novelai') void openNovelAISettings().catch(error => console.warn('[SP Imagen] guide NovelAI:',error));
    else if (view === 'styles') void openNovelAISettings({tab:'styles'}).catch(error => console.warn('[SP Imagen] guide styles:',error));
    else if (isLibrary) {
        const api = await getLibraryRuntime();
        void api.openLibraryEditor().catch(error => console.warn('[SP Imagen] guide library:',error));
        // Re-enter the requested subpage when navigating backwards from another feature.
        if(view!=='library'&&view!=='library-footer'){
            for(let attempt=0;attempt<14;attempt++){
                if(document.querySelector('#sp-imagen-review-overlay'))return showGuideSection(view);
                await new Promise(resolve=>setTimeout(resolve,55));
            }
        }
    } else if (view === 'generation') {
        if (!context().chatMetadata) return;
        const api = await getRuntime();
        void api.openSettings().catch(error => console.warn('[SP Imagen] guide settings:',error));
    }
}

function launchQuickGuide() {
    let hasCharacters = false;
    try {
        const api = libraryRuntime ?? createSpImagenLibraryRuntime({getExtension:()=>extensionApi,libraryStore});
        hasCharacters = api.utilities.libraryEntries(api.utilities.loadMasterLibrary()).length > 0;
    } catch (error) { console.warn('[SP Imagen] library guide availability:',error); }
    return startQuickGuide({ navigate: showGuideSection, steps: makeGuideSteps(hasCharacters), onExit: () => mediaSlots?.endGuideDemo?.() });
}

function openLastPrompt() {
    migratePreviousChatData();
    const variables = context().chatMetadata?.variables || {};
    const finalPrompt = String(variables.sp_imagen_last_final_image_prompt || '').trim();
    const directorOutput = String(variables.sp_imagen_last_director_raw || '').trim();
    const { dialog, close } = shell('SP Imagen · Последний промпт', 'spi-prompt-window');
    const toolbar = document.createElement('div');
    toolbar.className = 'spi-dialog-actions spi-last-prompt-toolbar';
    const selection = document.createElement('select');
    selection.setAttribute('aria-label', 'Что показать');
    for (const [value, label] of [['final', 'Итоговый промпт NovelAI'], ['director', 'Последний ответ режиссёра']]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        selection.append(option);
    }
    const area = document.createElement('textarea');
    area.readOnly = true;
    area.spellcheck = false;
    area.setAttribute('aria-label', 'Сохранённый текст промпта');
    const status = document.createElement('p');
    status.className = 'spi-status';
    status.setAttribute('role', 'status');
    const actions = document.createElement('div');
    actions.className = 'spi-dialog-actions';
    const show = () => {
        const value = selection.value === 'director' ? directorOutput : finalPrompt;
        area.value = value;
        status.textContent = value ? `${value.length.toLocaleString('ru-RU')} символов. Только просмотр.`
            : 'В этом чате такого промпта ещё нет. Он сохранится после следующего запроса.';
    };
    selection.addEventListener('change', show);
    toolbar.append(selection);
    addFieldHelp(toolbar, 'Что показать', 'Выбирай между готовым заданием для NovelAI и исходным ответом режиссёра. Это только просмотр и копирование, без новой генерации.');
    button('Скопировать', actions, async () => {
        if (!area.value) { status.textContent = 'Пока нечего копировать.'; return; }
        try {
            await navigator.clipboard.writeText(area.value);
            status.textContent = 'Промпт скопирован.';
        } catch {
            area.focus(); area.select();
            status.textContent = 'Выделила текст. Используй «Копировать» в меню телефона.';
        }
    });
    button('Закрыть', actions, close);
    dialog.append(toolbar, area, status, actions);
    show();
}

function getDirector(kind,{includeText=true}={}) {
    const builtin=experimentalProfileFor(kind);
    if(builtin){
        const name='sp_ness_'+builtin.kind+'_director';
        const override=builtInPromptOverride(name,includeText)??(!hasLoadedDirectorText(builtin.kind,includeText)?settings().directorFactoryTexts?.[builtInPromptSlot(name,includeText).slot]??null:null);
        // Reuse the existing user-authored director path so runtime uses the
        // saved prompt, with the appropriate JSON or legacy HTML parser.
        if(override!==null)return {name:builtin.name,prompt:override,source:'custom',baseKind:builtin.kind,structured:isStructuredDirectorPrompt(override)};
        return {name:builtin.name,prompt:experimentalDirectorPrompt(builtin.kind,{includeText}),source:'bundled',baseKind:builtin.kind,structured:true};
    }
    const personal=profileById(settings(),kind);
    if(personal)return {name:personal.name,prompt:personal.directorPrompt,source:'custom',baseKind:personal.kind,structured:isStructuredDirectorPrompt(personal.directorPrompt)};
    return null;
}

async function generateText(_kind, messages, signal) {
    return await generateTextCompletion(settings().textApi, messages, signal, context());
}

async function persistImageSource(source) {
    const value = String(source || '');
    const match = value.match(/^data:image\/(png|jpe?g|webp);base64,([a-z\d+/=]+)$/i);
    if (!match) return value;
    const extension = /^png$/i.test(match[1]) ? 'png' : /^webp$/i.test(match[1]) ? 'webp' : 'jpeg';
    return await saveBase64AsFile(match[2], 'sp-imagen', `image_${Date.now()}`, extension);
}

function activeStyle(novelai = settings().novelai) {
    return novelai.styles.find(style => style.id === novelai.activeStyleId) || null;
}

function directGenerationEnabled(config, reuseSnapshot = false, useActiveStyle = false) {
    const {settings:resolved}=resolveGenerationPreset(settings(),config,{reuseSnapshot,useActiveStyle});
    return Boolean(resolved.apiKey);
}

function listImageStyles() {
    return settings().novelai.styles.map(style => clone(style));
}

function saveImageStyle({name, value, preset}) {
    const title = String(name || '').trim().slice(0, 90);
    const description = String(value || '').trim().slice(0, 20000);
    if (!title) throw new Error('Укажи название нового стиля.');
    if (!description) throw new Error('Нельзя сохранить пустой стиль.');
    const state = settings();
    const duplicate = state.novelai.styles.some(style => style.name.toLocaleLowerCase() === title.toLocaleLowerCase());
    if (duplicate) throw new Error('Стиль с таким названием уже есть. Укажи другое название.');
    const style = {id: `spi-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: title, value: description, preset:preset?.settings?presetFromSettings(state,preset.provider,preset.settings):presetFromSettings(state,resolveGenerationPreset(state).provider,resolveGenerationPreset(state).settings)};
    // Never change activeStyleId here: saving a style from a single image must not
    // apply it to the user's other images or chats.
    state.novelai.styles.push(style);
    saveSettings();
    return {...style};
}

function snapshotGenerationConfig(config, kind='snapshot') {
    const state=settings(), saved=state.novelai;
    const {provider,settings:resolved}=resolveGenerationPreset(state);
    const publicSettings=publicGenerationSettings(provider,resolved);
    const profile=profileById(settings(),kind);
    if(profile?.parser?.options?.useNegativePrompt===false){publicSettings.negativePrompt='';publicSettings.ucPreset='none';}
    const style=profile?.parser?.options?.useArtStyle===false
        ? {id:'',name:'Без стиля',value:''}
        : clone(activeStyle(saved)||{id:'',name:'Без стиля',value:''});
    return {
        ...clone(config), kind,
        spImagenDirect: {version:1,provider,style,settings:clone(publicSettings)}
    };
}

function chooseGenerationRatio(state,kind,legacy,{advance=false}={}){
    const fixed=profileAspectRatio(state,kind);
    if(fixed!=='style')return fixed;
    const ratio=selectPresetRatio(state,legacy,{advance});
    if(advance&&resolveGenerationPreset(state).settings.aspectPolicy==='rotation')saveSettings();
    return ratio;
}

async function generateImage(config, { reuseSnapshot = false, useActiveStyle = false, signal } = {}) {
    const state=settings();
    const {provider,settings:requestSettings,snapshot}=resolveGenerationPreset(state,config,{reuseSnapshot,useActiveStyle});
    const saved=state.novelai;
    if(provider==='universal'){
        const profileId=config?.kind||config?.spImagenKind||context().chatMetadata?.variables?.sp_imagen_active_kind||'snapshot';
        const profile=profileById(state,profileId);
        const style=resolveImageStyle({activeStyle:activeStyle(saved),snapshotStyle:snapshot?.style,useActiveStyle,allowArtStyle:profile?.parser?.options?.useArtStyle!==false});
        const result=await generateUniversalImage({settings:state.universalApi,prompt:config.prompt,style:style.value,aspectRatio:config.aspect_ratio||'2:3',signal});
        return {src:result.src,config:{...config,spImagenDirect:{version:1,provider,style:clone(style),settings:{aspectPolicy:requestSettings.aspectPolicy||'legacy'}}}};
    }
    if (!requestSettings.apiKey) throw new Error('Проверь подключение '+(provider==='naistera'?'NAISTERA':'NovelAI')+' в SP Imagen.');
    const profileId = config?.kind || config?.spImagenKind || context().chatMetadata?.variables?.sp_imagen_active_kind || 'snapshot';
    const profile = profileById(settings(),profileId);
    // Fresh generation and repeats using the active style respect the profile lock.
    // Saved drafts and explicit historical snapshots keep their captured canvas.
    const fixedRatio=profileAspectRatio(state,profileId);
    if(fixedRatio!=='style'&&(!reuseSnapshot||useActiveStyle)){
        config={...config,aspect_ratio:fixedRatio};
    }else if(reuseSnapshot&&useActiveStyle){
        const origin=context();
        const api=await getRuntime();
        if(context().chat!==origin.chat||context().chatId!==origin.chatId)throw Error('Чат изменился до отправки изображения.');
        const baseKind=baseKindFor(state,profileId);
        const ratio=selectPresetRatio(state,api.utilities.loadGen2Settings().aspectRatio?.[baseKind]||'auto');
        if(['1:1','2:3','3:2','9:16','16:9'].includes(ratio)&&resolveGenerationPreset(state).settings.aspectPolicy!=='rotation')config={...config,aspect_ratio:ratio};
    }
    const style = resolveImageStyle({
        activeStyle:activeStyle(saved),
        snapshotStyle:snapshot?.style,
        useActiveStyle,
        allowArtStyle:profile?.parser?.options?.useArtStyle!==false,
    });
    if(provider==='naistera'){
        if(!snapshot&&profile?.parser?.options?.useNegativePrompt===false)requestSettings.negativePrompt='';
        const result=await generateNaistera({settings:requestSettings,prompt:config.prompt,style:style.value,aspectRatio:config.aspect_ratio||'2:3',signal});
        return {src:result.src,config:{...config,spImagenDirect:{version:1,provider,style:clone(style),settings:publicNaisteraSettings(result.settings),generatedSeed:result.seed}}};
    }
    if (!snapshot && profile?.parser?.options?.useNegativePrompt === false){requestSettings.negativePrompt='';requestSettings.ucPreset='none';}
    const result = await generateNovelAI({
        settings: requestSettings,
        prompt: config.prompt,
        profileId,
        baseLettering: config.structuredDirector===true || experimentalProfileFor(profileId)?.id.startsWith('custom_test_') || (!reuseSnapshot && !!experimentalProfileFor(profileId)),
        style: style.value,
        aspectRatio: config.aspect_ratio || requestSettings.novelaiAspectRatio || '2:3',
        signal,
    });
    const publicSettings = {
        model: result.settings.model, mode: result.settings.mode, neverSpendAnlas: result.settings.neverSpendAnlas,
        resolution: result.settings.resolution, steps: result.settings.steps,
        cfgScale: result.settings.cfgScale, cfgRescale: result.settings.cfgRescale,
        sampler: result.settings.sampler, noiseSchedule: result.settings.noiseSchedule,
        seed: -1, skipCfgAboveSigma: result.settings.skipCfgAboveSigma,
        negativePrompt: result.settings.negativePrompt,qualityPreset:result.settings.qualityPreset,ucPreset:result.settings.ucPreset,aspectPolicy:result.settings.aspectPolicy,complexity:result.settings.complexity,transparentBackground:result.settings.transparentBackground,
    };
    return {
        src: result.src,
        config: {
            ...config,
            spImagenDirect: { version: 1, provider: 'novelai', style: clone(style), settings: publicSettings, generatedSeed: result.seed },
        },
    };
}

async function run(command, kind, request = null) {
    migratePreviousChatData();
    const api = await getRuntime();
    const calls = {
        sp_imagen_menu: () => openHub(),
        sp_imagen_quick_guide: () => launchQuickGuide(),
        sp_ness_generate_at: () => api.generateAt(request),
        sp_ness_resume_post: () => api.resumePost(request),
        sp_ness_settings: () => api.openSettings(),
        sp_ness_library_editor: () => openLibrary(),
        sp_ness_prompt_editor: () => openPromptCenter(),
        sp_ness_manual_prepare: () => api.manualPrepare(),
        sp_ness_shared_review: () => api.reviewScene(),
        sp_ness_shared_library: () => api.prepareLibrary(),
        sp_ness_npc_prepare: () => api.prepareNpc(),
        sp_ness_snapshot_scene_parser: () => api.prepareRp(primaryProfileId('snapshot')),
        sp_ness_comic_scene_parser: () => api.prepareRp(primaryProfileId('comic')),
        sp_ness_story_page_scene_parser: () => api.prepareRp(primaryProfileId('story_page')),
        sp_ness_snapshot_render: () => api.renderImage(primaryProfileId('snapshot')),
        sp_ness_comic_render: () => api.renderImage(primaryProfileId('comic')),
        sp_ness_story_page_render: () => api.renderImage(primaryProfileId('story_page')),
    };
    const call = calls[command];
    if (!call) throw new Error(`SP Imagen: неизвестная команда ${command}${kind ? ` (${kind})` : ''}.`);
    return call();
}

let quickStyleRoot=null,quickStyleDrag=null;
function refreshQuickStyleSwitch(){
    if(!initialized||!document.body)return;
    const state=context().extensionSettings[EXTENSION_KEY];
    if(!state?.quickStyleSwitch){quickStyleDrag?.dispose();quickStyleDrag=null;quickStyleRoot?.remove();quickStyleRoot=null;return;}
    if(!quickStyleRoot?.isConnected){
        quickStyleDrag?.dispose();
        const root=document.createElement('div');root.className='spi-quick-style';root.id='spi-quick-style';
        const trigger=button('✦',root,()=>{list.hidden=!list.hidden;trigger.setAttribute('aria-expanded',String(!list.hidden));if(!list.hidden)drawQuickStyleList();});
        trigger.classList.add('spi-quick-style-trigger');trigger.title='Нажми для выбора пресета, перетащи для перемещения';trigger.setAttribute('aria-label','Быстро сменить пресет');trigger.setAttribute('aria-expanded','false');
        const list=document.createElement('div');list.className='spi-quick-style-list';list.hidden=true;root.append(list);
        root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();list.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();}});
        root.addEventListener('focusout',e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget)){list.hidden=true;trigger.setAttribute('aria-expanded','false');}});
        quickStyleRoot=root;document.body.append(root);
        quickStyleDrag=mountMovablePresetSwitch(root,trigger,list,{onClose:()=>{list.hidden=true;trigger.setAttribute('aria-expanded','false');}});
        if(expandedDialogs.size)syncModalBackground();
    }
    const selected=activeGenerationStyle(state);
    quickStyleRoot.querySelector('.spi-quick-style-trigger').textContent='✦ '+(selected?.name||'Без пресета');
    quickStyleDrag?.refresh();
    if(!quickStyleRoot.querySelector('.spi-quick-style-list').hidden)drawQuickStyleList();
}
function drawQuickStyleList(){
    const root=quickStyleRoot;if(!root)return;
    const list=root.querySelector('.spi-quick-style-list'),state=context().extensionSettings[EXTENSION_KEY];
    const trigger=root.querySelector('.spi-quick-style-trigger');
    list.replaceChildren();
    for(const style of [{id:'',name:'Без пресета',preset:presetFromSettings(state)},...state.novelai.styles]){
        const row=button('',list,()=>{
            const current=settings();
            if(style.id&&!current.novelai.styles.some(item=>item.id===style.id))return;
            current.novelai.activeStyleId=style.id;list.hidden=true;trigger.setAttribute('aria-expanded','false');saveSettings();trigger.focus();
        });
        row.className='menu_button spi-quick-style-option';row.setAttribute('aria-pressed',String(style.id===state.novelai.activeStyleId));
        const title=document.createElement('strong');title.textContent=style.name;
        const detail=document.createElement('small');const p=style.preset;
        const model=p?.settings?.model;
        detail.textContent=state.imageProvider==='universal'?'Универсальный API':state.imageProvider==='naistera'?'NAISTERA · '+(p?.provider==='naistera'?(NAISTERA_MODELS[model]||model):'общие настройки'):(p?.provider==='novelai'?(NOVELAI_MODELS[model]||'NovelAI')+' · '+(p?.settings?.mode==='furry'?'Furry':'Anime'):'NovelAI · общие настройки');
        row.append(title,detail);
    }
}
function settingsPanel() {
    if (document.getElementById('spi-extension-settings')) return;
    const mount = document.getElementById('extensions_settings2');
    if (!mount) return;
    const root = document.createElement('div');
    root.id = 'spi-extension-settings';
    root.className = 'extension_container spi-settings';
    root.innerHTML = `<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>SP Imagen <span class="spi-new" data-spi-new>NEW!</span></b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content"><div class="spi-actions"></div></div></div>`;
    const actions = root.querySelector('.spi-actions');
    button('Открыть SP Imagen', actions, () => openHub(), true);
    const guide = document.createElement('button'); guide.type = 'button'; guide.className = 'spi-guide-link'; guide.textContent = '💡 Быстрый гайд'; guide.addEventListener('click', launchQuickGuide); root.querySelector('.inline-drawer-content').append(guide);
    mount.append(root);
    refreshNewIndicators();
}

async function initialize() {
    migratePreviousChatData();
    if (initialized) { settingsPanel(); refreshQuickStyleSwitch(); mediaSlots?.refresh?.(); return; }
    if (initializing) return;
    initializing = true;
    try {
        settings(); // Expose the read-only compatibility projection before async startup.
        try{await libraryStore.refresh();}catch(error){console.warn('[SP Imagen] library storage:',error);toastr.warning('Хранилище библиотеки недоступно. Данные не перезаписаны.');}
        await synchronizePrompts();
        mediaSlots = await installSpImagenMediaSlots({ getExtension: () => extensionApi });
        if (mediaSlots?.bundleVersion !== SP_IMAGEN_BUNDLE_VERSION) {
            mediaSlots?.dispose?.();
            throw new Error('SP Imagen: обнаружена смешанная версия файлов галереи. Генерация остановлена. Обнови расширение целиком и перезагрузи страницу с отключённым кэшем.');
        }
        settingsPanel();
        refreshNewIndicators();
        initialized = true;
        refreshQuickStyleSwitch();
        if (Object.keys(settings().pendingPrompts).length) setTimeout(() => openPromptCenter({ askUpdates: true }), 800);
    } catch (error) {
        console.error('[SP Imagen]', error);
        initializationAttempts++;
        if (initializationAttempts < 3) setTimeout(() => void initialize(), 1500);
        else toastr.error(String(error?.message || error), 'SP Imagen');
    } finally {
        initializing = false;
    }
}

const extensionApi = {
    installed: true,
    version: SP_IMAGEN_BUNDLE_VERSION,
    get hasNew() { return hasNew(); },
    get hubChildOpen() { return hubChildOpen; },
    run,
    openHub,
    openLibrary,
    openPrompts: openPromptCenter,
    openLastPrompt,
    quickGuide: launchQuickGuide,
    persistImageSource,
    directGenerationEnabled,
    generateImage,
    snapshotGenerationConfig,
    chooseDirectorRatio: (legacy,kind)=>chooseGenerationRatio(settings(),kind,legacy,{advance:true}),
    listImageStyles,
    saveImageStyle,
    getDirector,
    getActiveProfile: kind => experimentalProfileFor(kind)||profileById(settings(),kind),
    getProfileBaseKind: kind => baseKindFor(settings(),kind),
    getGenerationProfiles: () => generationFormats(settings()),
    getVisibleGenerationProfiles: () => generationFormats(settings(),{visibleOnly:true}),
    getGenerationProfileLabel: kind => generationFormats(settings()).find(p=>p.id===kind)?.name||(Object.hasOwn(PROFILE_KINDS,kind)?PROFILE_KINDS[kind]+' · архив':'Свой профиль'),
    getGlobalDirectorRules: () => normalizeProfileStore(settings()).rules.filter(r=>r.enabled),
    getCodePrompt: key => resolveCodePrompt(settings().codePrompts,key),
    generateText,
};

// Publish a single module-independent compatibility entry point. The phone
// imports src/*, never a second copy of this UI or runtime.
globalThis[BRIDGE_KEY]=createPhoneConnect({
    getState:settings,getContext:context,
    readLibrary:async()=>{const origin=context();const raw=await libraryStore.refresh();if(context().chat!==origin.chat||context().chatId!==origin.chatId)throw Error('Чат изменился.');return activeLibraryForChat(raw?JSON.parse(raw):{personas:{},characters:{}},origin,message=>toastr.warning(message,'SP Imagen'));},
    generateText,generateImage,
    readWardrobe:async(endIndex)=>{const {utilities:u}=await getRuntime();const options=u.loadGen2Settings();return u.collectConfiguredRp('snapshot',options.wardrobe,options,endIndex,{chatOnly:true});},
    persistImage:async source=>{
        const match=String(source||'').match(/^data:image\/(png|jpe?g|webp);base64,([a-z\d+/=]+)$/i);
        if(!match)return source;
        const ext=/^png$/i.test(match[1])?'png':/^webp$/i.test(match[1])?'webp':'jpeg';
        return await saveBase64AsFile(match[2],'sp-imagen-phone','phone_'+Date.now()+'_'+crypto.randomUUID(),ext);
    },
});
eventSource.on(event_types.APP_READY, initialize);
if (event_types.CHAT_CHANGED) eventSource.on(event_types.CHAT_CHANGED, ()=>{stopQuickGuide();const list=quickStyleRoot?.querySelector('.spi-quick-style-list');if(list)list.hidden=true;quickStyleRoot?.querySelector('.spi-quick-style-trigger')?.setAttribute('aria-expanded','false');refreshQuickStyleSwitch();});
if (document.readyState !== 'loading') void initialize();
