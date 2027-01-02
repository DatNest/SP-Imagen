import { activeLibraryForChat, readLibraryPins, resolveLibraryForChat, saveLibraryPin } from './library-versions.js';
import { createPlaces } from './places.js';
import { createWall } from './place-wall.js';
import { createStudio } from './studio-window.js';
import { takeBackdrop } from './studio-rules.js';
import { canDescribe, describePlace } from './place-artist.js';
import { PHONE_DIRECTOR_NAME, phoneDirectorPrompt } from './phone-director.js';
import { untilStopped } from './operation-timeout.js';
import { BRIDGE_KEY, createPhoneConnect, exposePhoneSettings, configurePhone } from './phone-adapter.js';
import { startQuickGuide, stopQuickGuide, makeGuideSteps, addFieldHelp } from './onboarding.js';
import { resolveImageStyle, favoritesFirst, isFavorite, toggleFavorite, paintStar, STAR } from './image-style-selection.js';
import { mountMovablePresetSwitch } from './movable-preset-switch.js';
import { drawQuickStyleEditor, newQuickStyle } from './quick-style-editor.js';
import { activeGenerationStyle, normalizeStylePresets, presetFromSettings, setModelForAllStyles, resolveGenerationPreset, publicGenerationSettings, selectPresetRatio, fitsClothesToFrame, namesFrame, peopleLimit } from './generation-presets.js';
import { PROFILE_KINDS, PROFILE_ASPECT_RATIOS, profileAspectRatio, normalizeProfileAspectRatio, PROFILE_SWITCHES, normalizeProfile, normalizeExtraRule, normalizeProfileStore, profileById, generationFormats, baseKindFor, migrateLegacyProfiles, promoteBuiltInProfiles, primaryProfileId, isStructuredDirectorPrompt, createCustomProfileExport, parseCustomProfileImport } from './profiles.js';
import { EXTBLOCKS_KEY, fillPromptMacros, readExtBlocks, readTransferText, extBlocksTransfer, profilePeople, personEntry, profileWithLibrary, isYoung } from './prompt-import.js';
import { nameOfPieces, onlySkin, roughPieces } from './wardrobe-import.js';
import { NSFW_AREAS } from './appearance-mode-state.js';
import { cardPieces, newAliases, supplementCard } from './card-merge.js';
import { createPiecePicker } from './card-merge-view.js';
import { otherNames } from './move-people.js';
import { inLibrary } from './npc-record.js';
import { textFormat } from './people-import.js';
import { normalizeAppearanceRanges, normalizeAppearanceSelections } from './appearance-visibility.js';
import { applyEntryImport } from './library-entry-transfer.js';
import { findCharacter, buildCharacterDirectory, normalizeCharacterName } from './character-identity.js';
import { versionEntries } from './library-versions.js';
import { CODE_PROMPT_LABELS, CODE_PROMPT_DEFAULTS, resolveCodePrompt, userCodePrompts } from './code-prompts.js';
import { normalizeQuickMode, describeAuto } from './quick-mode.js';
import { createAutoDraw } from './auto-draw.js';
import { moveOldPictures } from './late-picture.js';
import { mountViewportOverlay } from './viewport-overlay.js';
import { liftOverInput, windowsChanged } from './dialog-shell.js';
import { watchWindows } from './window-marks.js';
import { applyNessTheme, loadNessTheme, activeNessThemeForEditor, themeSettingsLocation, NESS_THEME_MODE_KEY, NESS_CUSTOM_THEME_KEY } from './theme-runtime.js';
import { createSpImagenProgress } from './progress-ui.js';
import { eventSource, event_types, getRequestHeaders } from '../../../../script.js';
import { createLibraryStore, createLibraryFileTransport } from './library-persistence.js';
import { MASTER_LIBRARY_KEY, MASTER_BACKUP_KEY } from './shared-data.js';
import { createPromptJson, parsePromptJson, SP_IMAGEN_PROMPT_JSON_KEYS } from './prompt-json.js';
import { saveBase64AsFile } from '../../../utils.js';
import { askForScene, createSpImagenRuntime } from './runtime.js';
import { createReplyScene, trimShown } from './reply-scene.js';
import { sendChat } from './chat-save.js';
import { ROW_CSS, waitingRow } from './waiting-view.js';
import { createSpImagenLibraryRuntime } from './library-runtime.js';
import { installSpImagenMediaSlots } from './media-slots.js';
import { SP_IMAGEN_PROMPTS, SP_IMAGEN_RELEASE } from './official-prompts.js';
import { pageTextEnabled } from './page-text-mode.js';
import { experimentalProfileFor, experimentalDirectorPrompt, scrapbookDirectorPrompt, migrateScrapbookTemplates, SCRAPBOOK_PROFILE_MARKER, hasLoadedDirectorText } from './experimental-director.js';
import { decidePromptUpdate, DIRECTOR_MECHANICS_REVISION, directorSlots, directorUpdateMode, directorMechanicsWarnings, synchronizeDirectorProfiles, setDirectorUpdateMode, resetDirectorProfile } from './update-policy.js';
import { NAISTERA_MODELS, NAISTERA_ORIGIN, normalizeNaisteraSettings, validateNaisteraSettings, checkNaisteraConnection, generateNaistera, publicNaisteraSettings } from './naistera.js';
import { novelAIKey, NOVELAI_MODELS, NOVELAI_MODEL_CHOICES, QUALITY_PRESETS, UC_PRESETS, ASPECT_POLICIES, V5_FULL_MODEL, MEDIUM_MODEL, novelAIModelControls, novelAIModelFromControls, NOVELAI_SAMPLERS, checkNovelAISubscription, defaultNovelAISettings, generateNovelAI, previewNovelAI, exactNovelAISettings, normalizeNovelAISettings, cfgValidationErrors, forgetProxyHabits, novelAIProxyModels } from './novelai.js';
import { TEXT_SAMPLING_FIELDS, answerWasCut, defaultTextApiSettings, generateTextCompletion, isTokenLimit, isWait, listSillyTavernProfiles, onCutAnswer, normalizeTextApiSettings, reasoningRequestOptions, testSillyTavernProfile, testTextApi } from './text-api.js';
import { OFFICIAL_NOVELAI_ORIGIN, directTextOrigin, officialNovelAIEndpoint, novelAIProxyBase, isHomeHost, isLocalGalleryImage } from './security-network.js';
import { normalizeUniversalApiSettings, generateUniversalImage, universalReferences, universalEndpoint, universalProblem, UNIVERSAL_PRESETS } from './universal-api.js';
import { closetLooks, picturedNames, planReferences, referenceInstruction, shownFromBehind, swapLooks, viewOfPerson } from './image-references.js';
import { clothesFor, outfitChoices } from './prompt-wardrobe.js';
import { chatDates, settleAnchors, stripWear } from './wardrobe-story.js';
import { withoutPictures } from './picture-tags.js';
import { paintChanges } from './wardrobe-post.js';
import { paintPlaces } from './place-post.js';
import { isPaint, paintWords, paintOutfit, stripped } from './wardrobe-paint.js';
import { worded } from './paint-note.js';
import { MAX_OUTFITS, closetId, looksPartial, normalizeOutfit, CLOSET_FOLDER, WORN_KEY, FACE_KEY, ensureCloset, closetPeople as everybody, moveWornToVersions, dressedPeople, englishPieces, avatarLooks, avatarPrompt, needsEnglish, outfitPicture, untranslated, wornText, applyClosetToWardrobe, closetNote, followedBy, ownedClosetPath, withoutWeights } from './wardrobe-closet.js';
import { characterNameKeys } from './character-identity.js';
import { createToasts } from './spi-toast.js';
import { translateWords } from './wardrobe-vision.js';
import { createWardrobe, shrinkPhoto, pictureSet } from './wardrobe-window.js';
import { savePicture } from './picture-save.js';
import { createCropper } from './photo-crop.js';
import { NOW as STYLE_NOW, OWN as OWN_STYLE, isPinned, miniPin, stateWithPin } from './mini-styles.js';
import { createMover } from './move-window.js';
import { PEOPLE_FOLDER, ownedPhotoPath } from './library-photo.js';
import { STYLES_FOLDER, freedStylePictures, mountStylePictures, ownedStylePicture, setStylePicture, styleFace, stylePicture, bigStylePictures, styleZoomButton } from './style-pictures.js';
import { chatPictures } from './gallery-file-cleanup.js';
import { describePerson } from './appearance-photo.js';
import { afterPress, choiceCards, glyph, formatGlyph, FORMAT_HINTS, paintStudio } from './studio-view.js';
import { createPictureGallery } from './picture-gallery.js';
import { blockedReason, createChatDiet } from './chat-diet-window.js';
import { createFullCopy } from './full-copy-window.js';
import { BEFORE_FILE } from './full-copy.js';
import { createStyleCopies } from './style-copies-window.js';
import { forgetDrafts, scenesKept, takeSpare, weighSpare } from './chat-diet.js';
onCutAnswer(text=>globalThis.toastr?.warning(text,'SP Imagen',{timeOut:20000,extendedTimeOut:10000,preventDuplicates:true}));

const EXTENSION_KEY = 'spImagen';
const SP_IMAGEN_FOLDER = new URL('.',import.meta.url).pathname.split('/').filter(Boolean).pop();
// Change with every extension build. Including packaged hashes also detects changed shipped instructions.
const SP_IMAGEN_BUNDLE_VERSION = '3.0.0';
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
/** An unfolded window comes over the windows opened after it: otherwise it stays under the menu it was called from. */
function raiseWindow(overlay) {
    let last = null;
    for (let node = overlay.nextElementSibling; node; node = node.nextElementSibling) if (node.matches('.spi-overlay:not(.spi-collapsed)')) last = node;
    if (!last) return;
    // A node that is moved forgets how far it was scrolled.
    const scrolled = [...overlay.querySelectorAll('*')].filter(node => node.scrollTop || node.scrollLeft).map(node => [node, node.scrollTop, node.scrollLeft]);
    last.after(overlay);
    for (const [node, top, left] of scrolled) { node.scrollTop = top; node.scrollLeft = left; }
}
function syncModalBackground() {
    hideChat(expandedDialogs.size > 0);
    if (!expandedDialogs.size) {
        for (const [node, wasInert] of originalBackgroundInert) if (node.isConnected) node.inert = wasInert;
        originalBackgroundInert.clear();
        return;
    }
    for (const node of document.body.children) {
        if (node.id === 'sheld') continue;
        if (!originalBackgroundInert.has(node)) originalBackgroundInert.set(node, node.inert);
        node.inert = true;
    }
}
// The chat is not made inert: that restyles every post of it, at every window opened and closed. The window covers it,
// `aria-hidden` hides it from a screen reader, and the focus is sent back by hand.
function hideChat(hide) {
    const chat = document.getElementById('sheld');
    if (!chat || hide === chat.hasAttribute('data-spi-behind')) return;
    if (hide && chat.contains(document.activeElement)) document.activeElement.blur();
    chat.toggleAttribute('data-spi-behind', hide);
    if (hide) chat.setAttribute('aria-hidden', 'true'); else chat.removeAttribute('aria-hidden');
}
document.addEventListener?.('focusin', event => {
    if (!expandedDialogs.size || !event.target?.closest?.('#sheld')) return;
    const from = event.relatedTarget, dialog = [...expandedDialogs].at(-1).querySelector('.spi-dialog');
    if (from?.isConnected && from.closest?.('.spi-overlay')) from.focus({ preventScroll: true });
    // That button may have been switched off or hidden meanwhile.
    if (dialog && document.activeElement === event.target) { dialog.tabIndex = -1; dialog.focus({ preventScroll: true }); }
    if (document.activeElement === event.target) event.target.blur?.();
}, true);

const clone = value => JSON.parse(JSON.stringify(value));

// Small SHA-256 fallback for browser contexts where Web Crypto is unavailable.
function sha256Fallback(input) {
    const constants = [
        0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
        0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
        0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
        0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
        0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
        0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
        0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
        0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
    ];
    const state = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLength = input.length * 8;
    const paddedLength = Math.ceil((input.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLength);
    padded.set(input);
    padded[input.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
    view.setUint32(paddedLength - 4, bitLength >>> 0);
    const words = new Uint32Array(64);
    const rotateRight = (value, bits) => (value >>> bits) | (value << (32 - bits));

    for (let offset = 0; offset < paddedLength; offset += 64) {
        for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4);
        for (let i = 16; i < 64; i++) {
            const x = words[i - 15], y = words[i - 2];
            const s0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
            const s1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
            words[i] = (words[i - 16] + s0 + words[i - 7] + s1) >>> 0;
        }

        let [a,b,c,d,e,f,g,h] = state;
        for (let i = 0; i < 64; i++) {
            const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
            const choice = (e & f) ^ (~e & g);
            const temp1 = (h + sum1 + choice + constants[i] + words[i]) >>> 0;
            const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
            const majority = (a & b) ^ (a & c) ^ (b & c);
            const temp2 = (sum0 + majority) >>> 0;
            h = g; g = f; f = e; e = (d + temp1) >>> 0;
            d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
        }

        state[0] = (state[0] + a) >>> 0; state[1] = (state[1] + b) >>> 0;
        state[2] = (state[2] + c) >>> 0; state[3] = (state[3] + d) >>> 0;
        state[4] = (state[4] + e) >>> 0; state[5] = (state[5] + f) >>> 0;
        state[6] = (state[6] + g) >>> 0; state[7] = (state[7] + h) >>> 0;
    }

    return state.map(word => word.toString(16).padStart(8, '0')).join('');
}

const hash = async value => {
    const bytes = new TextEncoder().encode(String(value ?? ''));
    const subtle = globalThis.crypto?.subtle;
    if (subtle && typeof subtle.digest === 'function') {
        const digest = await subtle.digest('SHA-256', bytes);
        return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    }
    return sha256Fallback(bytes);
};

function context() {
    return SillyTavern.getContext();
}
const userFiles=createLibraryFileTransport({headers:getRequestHeaders});
const libraryStore=createLibraryStore({transport:userFiles,legacy:()=>{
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
    if (value.picturePosts !== null && !(Number.isInteger(value.picturePosts) && value.picturePosts > 0)) value.picturePosts = PICTURE_POSTS;
    value.scenesKept = scenesKept(value.scenesKept);
    value.chatCopy ??= true;
    value.prompts ??= {};
    value.builtInDirectorOverrides ??= {};
    value.codePrompts ??= {};
    value.customProfiles ??= [];
    value.activeProfiles ??= {};
    value.quick = normalizeQuickMode(value.quick);
    ensureCloset(value);
    const migrated=migrateLegacyProfiles(value);
    const promoted=promoteBuiltInProfiles(value);
    const scrapbookUpdated=migrateScrapbookTemplates(value);
    if(migrated||promoted||scrapbookUpdated)context().saveSettingsDebounced?.();
    exposePhoneSettings(value);
    settled.add(value);
    return value;
}
// Tavern builds its whole context anew for every question. Within one burst of work the settings are the same object.
let stored = null;
function storedNow() {
    if (!stored) { stored = context().extensionSettings; queueMicrotask(() => { stored = null; }); }
    return stored[EXTENSION_KEY];
}
// States that `settings()` has already put in order. A restored copy is another object and goes through it again.
const settled = new WeakSet();
/** For those who only read, and do it many times for one post: `settings()` rebuilds every style each time. */
function settingsNow() {
    const value = storedNow();
    return settled.has(value) ? value : settings();
}

/** The wardrobe alone. Its window asks for it hundreds of times per drawing, and `settings()` puts every style in order each time. */
function closetNow() {
    const value = storedNow();
    return value?.closet ? ensureCloset(value) : settings().closet;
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
    // A code/CSS-only release must not reset otherwise identical official
    // prompts or replace the user's last automatic backup. The version prefix
    // may change while the verified packaged prompt-content hash stays equal.
    const shippedHash = signature.slice(signature.indexOf(':') + 1);
    const installedHash = String(state.appliedBundleSignature || '').split(':').at(-1);
    const unchangedPrompts = installedHash === shippedHash && exactDirectors;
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
    // Untouched service prompts resolve directly from this release; edited ones stay as the user left them.
    state.codePrompts = userCodePrompts(state.codePrompts);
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
    if (!value) document.querySelectorAll('[data-spi-prompts] .spi-hub-new').forEach(node => node.remove());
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
    heading.textContent = title.replace('SP Imagen · ', '');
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
    // The page goes to the background first: then the browser restyles it once, together with the colors.
    expandedDialogs.add(overlay);
    syncModalBackground();
    applyNessTheme(dialog, loadNessTheme() || activeNessThemeForEditor());
    let closed = false;
    let collapsed = false;
    // The windows that draw have the presets at hand: at first in the lower corner of the window, then where the player drags it.
    const styles = options.styles ? mountStyleSwitch(overlay, { place: 'wardrobe', lazy: true, start: size => {
        const box = dialog.getBoundingClientRect();
        // On a phone the messages of the window take the whole lower line.
        return { x: box.right - size.width - 14, y: box.bottom - size.height - (box.width <= 620 ? 64 : 14) };
    }, avoid: () => dialog.querySelector(':scope > .spw-work')?.getBoundingClientRect(), head: () => {
        // «Свернуть», «Закрыть» and «Назад» must stay within reach: only the gap after the title is free.
        const { left, right, top, bottom, height } = head.getBoundingClientRect(), words = document.createRange(); words.selectNodeContents(heading);
        return { left, right, top, bottom, height, free: { left: words.getBoundingClientRect().right, right: minimizeButton.getBoundingClientRect().left } };
    } }) : null;
    if (styles) {
        applyNessTheme(styles.root, loadNessTheme() || activeNessThemeForEditor());
        // Called when the window is laid out, and after a turn of the phone or its keyboard.
        // While something is typed, the keyboard leaves too little room for a button over the field.
        // The window is compared with itself: with two apps on the screen it is low all the time, and that is not a keyboard.
        let tall = 0, wide = 0;
        const typing = () => styles.root.toggleAttribute('data-typing', !styles.root.contains(document.activeElement) && Boolean(document.activeElement?.matches('textarea,input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file])')) && dialog.clientHeight < tall * .75);
        const seen = new ResizeObserver(() => {
            if (wide !== dialog.clientWidth) { wide = dialog.clientWidth; tall = 0; }
            tall = Math.max(tall, dialog.clientHeight);
            styles.settle(); typing();
        });
        seen.observe(dialog);
        // The line of a job comes and goes: the button makes room for it.
        queueMicrotask(() => { const line = dialog.querySelector(':scope > .spw-work'); if (line) seen.observe(line); });
        // The field may be left without any change of the size: the button has to come back then too.
        dialog.addEventListener('focusin', typing);
        dialog.addEventListener('focusout', typing);
        styles.forget = () => seen.disconnect();
    }
    layerStyleSwitches();
    const setCollapsed = value => {
        if (closed || value === collapsed) return;
        collapsed = value;
        overlay.classList.toggle('spi-collapsed', value);
        dialog.setAttribute('aria-modal', value ? 'false' : 'true');
        minimizeButton.textContent = value ? '□' : '−';
        minimizeButton.title = value ? 'Развернуть окно' : 'Свернуть окно';
        minimizeButton.setAttribute('aria-label', minimizeButton.title);
        minimizeButton.setAttribute('aria-expanded', String(!value));
        if (value) { expandedDialogs.delete(overlay); liftOverInput(); }
        else { expandedDialogs.add(overlay); raiseWindow(overlay); }
        syncModalBackground();
        minimizeButton.focus();
        styles?.close(); layerStyleSwitches();
        windowsChanged();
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
        styles?.forget(); styles?.dispose();
        overlay.remove();
        layerStyleSwitches();
        // The button may have been dragged in the window that has just closed.
        if (styles) requestAnimationFrame(() => { for (const item of styleSwitches) if (item !== quickStyle) item.settle(); });
        if (reason !== 'chat') previous?.focus?.();
        options.onClose?.(reason);
        resolveClosed();
        activeHub?.refresh?.();
        windowsChanged();
    };
    const onChatChanged = () => close('chat');
    if (event_types.CHAT_CHANGED) eventSource.on?.(event_types.CHAT_CHANGED, onChatChanged);
    // A window with fields that are not saved yet may refuse to go, see leaveConnection.
    let guard = null;
    const leave = () => { if (dialog.contains(document.activeElement) && document.activeElement !== dialog) document.activeElement.blur?.(); if (!guard || guard()) close(); };
    closeButton.addEventListener('click', leave);
    backButton.addEventListener('click', () => typeof options.back === 'function' ? options.back() : leave());
    const onKey = event => {
        if (document.querySelector('.spi-onboarding,.spi-guide-explain-overlay,[data-ms="image-viewer"]')) return;
        // Keys pressed in the chat do not belong to a folded window.
        if (overlay.inert || (collapsed ? !dialog.contains(event.target) : [...document.querySelectorAll('.spi-overlay:not(.spi-collapsed,.spi-parked)')].at(-1) !== overlay)) return;
        // This Escape has already closed something above the window, such as the big picture.
        if (event.key === 'Escape' && event.defaultPrevented) return;
        if (event.key === 'Escape' && styles?.back()) { event.preventDefault(); event.stopImmediatePropagation(); return; }
        if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); leave(); return; }
        if (event.key !== 'Tab' || collapsed) return;
        const nodes = [...overlay.querySelectorAll('button,textarea,input,select')].filter(node => !node.disabled && node.getClientRects().length);
        if (!nodes.length) return;
        const first = nodes[0], last = nodes.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    dialog.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target?.tagName === 'BUTTON') event.stopPropagation(); });
    // The keyboard goes into the new window, not on through the one behind it.
    requestAnimationFrame(() => {
        if (closed || dialog.contains(document.activeElement) || document.querySelector('[data-spi-tour]')) return;
        dialog.tabIndex = -1; dialog.focus({ preventScroll: true });
    });
    overlay.addEventListener('click', event => { if (event.target === overlay) leave(); });
    return { overlay, dialog, close, closed: closedPromise, heading, backButton, setCollapsed, leave, setGuard: value => { guard = value; } };
}
/** Asks before typed text goes away with its window. Returns a function that says "this is saved now". */
function guardText(setGuard, read) {
    let kept = read();
    setGuard(() => read() === kept || confirm('Текст изменён, но не сохранён.\n\nЗакрыть окно без сохранения?'));
    return () => { kept = read(); };
}
/** The guide says "save" while its card lies over the button, so on "Далее" it is saved for the player. Everywhere else the player is asked. */
function leaveConnection(dirty, save, status) {
    if (!dirty()) return true;
    const touring = Boolean(document.querySelector('[data-spi-tour]'));
    if (touring && save()) return true;
    return confirm((touring && status() ? 'Подключение пока не сохранилось: ' + status() + '\n\n' : 'Подключение изменено, но не сохранено.\n\n') + 'Закрыть окно без сохранения?');
}

function button(label, parent, action, primary = false) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = `menu_button${primary ? ' interactable spi-primary' : ''}`;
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
    let pinned=false;const trigger=button('?',wrap,()=>{pinned=!pinned;setOpen(pinned);});trigger.classList.add('spi-profile-question');trigger.setAttribute('aria-label','Как работают обновления промпта');trigger.setAttribute('aria-expanded','false');
    const panel=document.createElement('div');panel.className='spi-profile-help-popover';panel.hidden=true;
    const heading=document.createElement('strong');heading.textContent='Обновление инструкций';panel.append(heading);
    for(const [title,description] of [
        ['Обновлять','При обновлении стандартного промпта или механики твоя инструкция заменяется актуальной. Предыдущий текст сохраняется в резервной копии.'],
        ['Сохранять свой','Твои инструкции не заменяются автоматически. Если изменится совместимость механики, появится предупреждение.'],
        ['Обновить до дефолта','Вручную заменить обе текстовые версии актуальными стандартными промптами. Настройка свитча сохраняется.']
    ]){const section=document.createElement('div'),h=document.createElement('b'),p=document.createElement('p');h.textContent=title;p.textContent=description;section.append(h,p);panel.append(section);}
    function setOpen(open){panel.hidden=!open;trigger.setAttribute('aria-expanded',String(open));}
    wrap.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')setOpen(true);});
    wrap.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!pinned)setOpen(false);});
    wrap.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=false;setOpen(false);trigger.focus();}});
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


/** A set of ExtBlocks may hold dozens of long prompts. */
function openCustomProfileTransfer(refresh=()=>{}){
    const {dialog,close,heading}=shell('SP Imagen · Импорт своих профилей','spi-prompt-json spi-profile-import');
    const title=heading.textContent;
    const make=(tag,className,text='')=>{const node=document.createElement(tag);node.className=className;if(text)node.textContent=text;return node;};
    const count=(n,one,few,many)=>n+' '+(n%10===1&&n%100!==11?one:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?few:many);
    const source=make('div','spi-import-step'),review=make('div','spi-import-step');review.hidden=true;
    const intro=make('p','','Подойдёт файл профилей SP Imagen или блок ExtBlocks с промптом для картинок. Импорт только добавляет новые профили: встроенные режимы, твои профили и галереи не меняются.');
    const upload=document.createElement('input');upload.type='file';upload.accept='.json,application/json';upload.hidden=true;upload.setAttribute('aria-label','Файл JSON с профилем или блоком ExtBlocks');
    const toolbar=make('div','spi-dialog-actions spi-transfer-toolbar');
    const pick=button('Выбрать файл JSON',toolbar,()=>upload.click());
    // ExtBlocks keeps its blocks in the settings of the same SillyTavern, even while it is switched off.
    let local={items:[],skipped:[]};
    try{const stored=context().extensionSettings?.[EXTBLOCKS_KEY];if(stored)local=readExtBlocks(stored);}catch(error){console.warn('[SP Imagen] ExtBlocks:',error);}
    if(local.items.length)button('Из ExtBlocks этой Таверны · '+local.items.length,toolbar,()=>showBlocks({items:local.items,skipped:[]}));
    const label=make('label','spi-json-label'),caption=make('span','','Или вставь JSON текстом');
    const area=make('textarea','spi-json-text');area.spellcheck=false;label.append(caption,area);
    const status=make('p','spi-status');status.setAttribute('role','status');
    const actions=make('div','spi-dialog-actions');
    button('Отмена',actions,close);
    const add=profiles=>{
        settings().customProfiles.push(...profiles);saveSettings();mediaSlots?.refresh?.();refresh();close();
        toastr.success((profiles.length===1?'Профиль «'+profiles[0].name+'» добавлен':'Добавлено: '+count(profiles.length,'профиль','профиля','профилей'))+'. Уже в меню ✧.','SP Imagen');
    };
    button('Проверить',actions,()=>{
        status.textContent='';
        try{

            const read=readTransferText(area.value);
            if(read.source==='extblocks'){showBlocks(read);return;}
            const profiles=parseCustomProfileImport(read.input,settings().customProfiles);
            if(confirm('Добавить '+count(profiles.length,'профиль','профиля','профилей')+'? Существующие не будут заменены.'))add(profiles);
        }catch(error){status.textContent=String(error?.message||error);}
    },true);
    upload.onchange=async()=>{
        const file=upload.files?.[0];if(!file)return;pick.disabled=true;status.textContent='';
        try{

            area.value=await file.text();
            const read=readTransferText(area.value);
            if(read.source==='extblocks'&&dialog.isConnected)showBlocks(read);
            else status.textContent='Файл загружен. Нажми «Проверить».';
        }catch(error){status.textContent=String(error?.message||error);}
        finally{pick.disabled=false;upload.value='';}
    };
    source.append(intro,upload,toolbar,label,status,actions);
    function showBlocks({items,skipped}){
        if(!items.length){status.textContent='Переносить нечего. '+skipped.slice(0,5).map(row=>'«'+row.name+'»: '+row.reason).join('; ')+(skipped.length>5?'; и ещё '+(skipped.length-5):'')+'.';return;}
        const chosen=new Set(items);
        const lead=make('p','','Промпт переносится слово в слово. Внешность и одежда берутся из самого промпта и из постов, как в ExtBlocks, поэтому библиотека и гардероб у профиля выключены. Включить их можно потом в «Изменить».');
        const rows=make('div','spi-import-list');
        for(const item of items){
            const row=make(items.length>1?'label':'div','spi-import-block');
            if(items.length>1){
                const check=document.createElement('input');check.type='checkbox';check.checked=true;
                check.onchange=()=>{if(check.checked)chosen.add(item);else chosen.delete(item);sync();};row.append(check);
            }
            const body=make('div','spi-import-body'),{profile}=item;
            body.append(make('strong','',item.name),make('small','',[PROFILE_KINDS[profile.kind],profile.parser.posts?'читает '+count(profile.parser.posts,'пост','поста','постов'):'постов — по общим настройкам',count(profile.directorPrompt.length,'символ','символа','символов')].join(' · ')));
            if(item.people.length)body.append(make('p','','Герои прямо в промпте: '+item.people.join(', ')+'.'));
            if(item.lost.length)body.append(make('p','spi-import-lost','Не переносится: '+item.lost.join('; ')+'.'));
            row.append(body);rows.append(row);
        }
        const note=make('p','spi-import-note',(skipped.length?'Пропущено: '+skipped.slice(0,8).map(row=>'«'+row.name+'» — '+row.reason).join('; ')+(skipped.length>8?'; и ещё '+(skipped.length-8):'')+'. ':'')+'Подключение к текстовой модели и запуск после каждого ответа остаются в ExtBlocks. Здесь картинка создаётся по ✧, а модель берётся из настроек SP Imagen.');
        const move=make('label','spi-import-block spi-import-move'),moveCheck=document.createElement('input');moveCheck.type='checkbox';moveCheck.checked=true;
        const moveText=make('div','spi-import-body');moveText.append(make('strong','','Перенести героев в библиотеку'),make('p','','Следующим шагом покажу, кто описан в промпте. Перенесённых уберу из текста, чтобы внешность не повторялась. Это можно сделать и потом, кнопкой на карточке профиля.'));move.append(moveCheck,moveText);
        const problem=make('p','spi-status');problem.setAttribute('role','status');
        const buttons=make('div','spi-dialog-actions');
        button('Назад',buttons,()=>{review.hidden=true;source.hidden=false;heading.textContent=title;pick.focus();});
        const confirmButton=button('',buttons,()=>{
            try{
                const store=settings().customProfiles,added=parseCustomProfileImport(extBlocksTransfer(items.filter(item=>chosen.has(item)),store.map(profile=>profile?.name)),store);
                const next=!move.hidden&&moveCheck.checked?added.filter(profile=>profilePeople(profile).length):[];
                add(added);
                // One profile after another: each has people of its own.
                if(next.length)void (async()=>{for(const [index,profile] of next.entries())if(await openPromptPeople(profile,refresh,next.length>1?(index+1)+' из '+next.length:'')!=='next')break;})();
            }catch(error){problem.textContent=String(error?.message||error);}
        },true);
        const sync=()=>{confirmButton.textContent=items.length===1?'Добавить профиль':'Добавить\u00a0·\u00a0'+chosen.size;confirmButton.disabled=!chosen.size;move.hidden=![...chosen].some(item=>item.people.length);};sync();
        review.replaceChildren(lead,rows,move,note,problem,buttons);
        source.hidden=true;review.hidden=false;heading.textContent='Перенос из ExtBlocks';confirmButton.focus({preventScroll:true});
    }
    dialog.append(source,review);
}
/**
 * People written into the prompt of a profile become cards of the library and leave the text: they are taken from the library from now on.
 * Resolves when the window is closed: 'next' by its own buttons, '' by the cross, Escape or another chat.
 */
async function openPromptPeople(profile,refresh=()=>{},step=''){
    const people=profilePeople(profile);if(!people.length)return;
    let answer='';const onward=()=>{answer='next';close();};
    const {dialog,close,overlay,closed,heading}=shell('SP Imagen · Герои в библиотеку','spi-prompt-json spi-profile-import');
    if(step)heading.textContent+=' · '+step;
    const make=(tag,className,text='')=>{const node=document.createElement(tag);node.className=className;if(text)node.textContent=text;return node;};
    const box=make('div','spi-import-step'),status=make('p','spi-status');status.setAttribute('role','status');
    const lead=make('p','','Герои из профиля «'+profile.name+'». Отмеченные уйдут из текста промпта: внешность будет браться из библиотеки, а одежда — из гардероба. При подготовке картинки отметь, кто есть в сцене.');
    const rows=make('div','spi-import-list'),actions=make('div','spi-dialog-actions');
    const where=make('label','spi-import-where');where.append(make('span','','Что сделать с профилем'));
    const target=select({here:'Убрать героев прямо из него',copy:'Оставить его, а рядом сделать копию без героев'},'here');where.append(target);
    box.append(lead,rows,where,status,actions);dialog.append(box);
    button(step?'Пропустить':'Отмена',actions,onward);
    let api,master;
    try{api=(await getLibraryRuntime()).utilities;await libraryStore?.refresh();master=api.loadMasterLibrary();}
    catch(error){status.textContent=String(error?.message||error);await closed;return answer;}
    if(!overlay.isConnected)return answer;
    const directory=buildCharacterDirectory(master),label='ExtBlocks · '+profile.name,me=normalizeCharacterName(context().name1);
    const recordOf=(data,id)=>data.characters[id]||data.personas[id],groupOf=(data,id)=>Object.hasOwn(data.characters,id)?'characters':'personas';
    const picks=people.map(person=>{
        const made=personEntry(person),known=findCharacter(directory,{name:person.name});
        const row=make('div','spi-import-block'),head=make('label','spi-import-person'),check=document.createElement('input');check.type='checkbox';check.checked=Boolean(made.entry.base||known)&&person.sure;check.disabled=!made.entry.base&&!known;
        const body=make('div','spi-import-body'),text=make('p','spi-import-looks',made.entry.base||'Описания внешности не нашлось.');
        head.append(check,make('strong','',person.name));body.append(head,text);
        // All of this leaves the prompt, so all of it can be read, on a phone too.
        if(made.entry.base.length>140){const whole=make('button','spi-import-more','Показать целиком');whole.type='button';whole.setAttribute('aria-expanded','false');whole.onclick=()=>{const open=text.classList.toggle('is-open');whole.textContent=open?'Свернуть':'Показать целиком';whole.setAttribute('aria-expanded',String(open));};body.append(whole);}
        if(made.entry.outfit)body.append(make('small','','Одежда ляжет в гардероб: '+made.entry.outfit));
        if(!person.sure)body.append(make('small','','Возможно, это не герой, а заголовок. Отметь, если герой.'));
        const child=Boolean(known)&&isYoung(String(recordOf(master,known.id)?.base||'')),dropped=made.dropped||(child?made.hidden:0);
        if(made.hidden&&!child)body.append(make('small','','Интимные детали ('+made.hidden+') лягут в раздел NSFW карточки и в обычные картинки не попадут.'));
        if(dropped)body.append(make('small','','Интимные детали ('+dropped+') не переносятся: герой описан как несовершеннолетний.'));
        const pick={person,made,known,check,choice:null,picker:null};
        if(known){
            const record=recordOf(master,known.id),taken=versionEntries(record).some(version=>normalizeCharacterName(version.label)===normalizeCharacterName(label));
            const others=otherNames(master,{id:known.id},people.filter(other=>other!==person)),names=newAliases(person.aliases,record,others);
            pick.choice=select({keep:'Оставить карточку «'+known.record.name+'» как есть',more:'Дополнить карточку',...(taken||!made.entry.base?{}:{version:'Добавить в неё как версию внешности'})},'keep');pick.choice.setAttribute('aria-label','Что сделать: '+person.name+' уже есть в библиотеке');
            pick.choice.onchange=()=>{
                pick.picker?.root.remove();pick.picker=null;
                if(pick.choice.value==='more')pick.picker=createPiecePicker({parent:body,record,items:cardPieces(made.entry),aliases:names});
            };
            body.append(make('small','','Уже есть в библиотеке.'),pick.choice);
            // The text leaves the prompt, so what the card lacks is offered at once and not lost silently.
            pick.choice.value='more';pick.choice.onchange();
            if(!pick.picker.offered()){pick.choice.value='keep';pick.choice.onchange();body.append(make('small','','Всё из промпта в карточке уже есть.'));}
        }
        check.onchange=()=>sync();row.append(body);rows.append(row);
        return pick;
    });
    const save=button('',actions,async()=>{
        const chosen=picks.filter(pick=>pick.check.checked),here=target.value==='here',before={directorPrompt:profile.directorPrompt,parser:profile.parser};save.disabled=true;status.textContent='';
        try{
            // The library may have changed while the window was open: read it again right before writing.
            await libraryStore?.refresh();
            const baseline=api.masterLibraryRaw(),draft=api.loadMasterLibrary(),used=new Set([...api.libraryEntries(draft).map(row=>row.id),...Object.keys(draft.organizer?.characters||{})]);
            const newId=(prefix,ids)=>{let id;do{id=prefix+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);}while(ids.has(id));ids.add(id);return id;};
            let cards=0,versions=0,more=0;const updated=new Set(),clothes=[];
            for(const {person,made,known,choice,picker} of chosen){
                const id=known?.id||newId('character',used);
                if(made.entry.outfit)clothes.push([id,person.name,made.entry.outfit]);
                if(known&&choice.value==='keep')continue;
                if(known&&choice.value==='more'){
                    if(!picker?.size())continue;
                    const group=groupOf(draft,known.id),record=recordOf(draft,known.id);if(!record)throw Error('Карточку «'+known.record.name+'» только что удалили. Закрой окно и открой его снова.');
                    draft[group][known.id]=supplementCard(record,{...picker.value(),aliases:newAliases(picker.value().aliases,record,otherNames(draft,{id:known.id})),photo:'',title:'Из ExtBlocks'});more++;continue;
                }
                const group=me&&[person.name,...person.aliases].some(name=>normalizeCharacterName(name)===me)?'personas':'characters',parsed={group,entry:made.entry};
                if(known){
                    // A card of a young person gets no intimate details with a new version either.
                    if(isYoung(String(recordOf(draft,known.id)?.base||'')))parsed.entry=Object.fromEntries(Object.entries(made.entry).filter(([key])=>!Object.hasOwn(NSFW_AREAS,key)));
                    applyEntryImport(draft,parsed,{targetId:known.id,asVersion:true,versionId:newId('version',new Set()),versionLabel:updated.has(known.id)?person.name+' · '+label:label});updated.add(known.id);versions++;
                    const record=recordOf(draft,known.id),names=newAliases(person.aliases,record,otherNames(draft,{id:known.id},people.filter(other=>other!==person)));
                    if(names.length)record.aliases=[...(record.aliases||[]),...names];
                }else{applyEntryImport(draft,parsed,{newId:id});cards++;}
            }
            const store=settings().customProfiles,copy=profileWithLibrary(profile,chosen.map(pick=>pick.person),people);
            if(!copy.directorPrompt)throw Error('В этом промпте только герои: без них профиль остался бы пустым. Сними отметку хотя бы с одного или допиши в профиль, что рисовать.');
            // Checked before the library is written, so that nothing is left half done.
            const [added]=parseCustomProfileImport(extBlocksTransfer([{profile:copy}],store.map(item=>item?.name)),store),own=store.find(item=>item.id===profile.id);
            if(here&&(!own||own.directorPrompt!==before.directorPrompt))throw Error('Профиль изменился, пока это окно было открыто. Закрой его и открой снова.');
            if(cards||versions||more)await api.saveMasterLibrary(draft,baseline,{preserveUserFields:true});
            const refreshAll=()=>{saveSettings();mediaSlots?.refresh?.();refresh();};
            const {closet}=settings();let hung=0,full=0;
            for(const [owner,ownerName,text] of clothes){
                // Only open skin ("shirtless"): no outfit at all, and not an accessory named so.
                if(onlySkin(text))continue;
                const pieces=roughPieces(text),list=pieces.length?pieces:[{slot:'acc',text,label:text}],words=JSON.stringify(list.map(piece=>piece.text));
                if(closet.outfits.some(outfit=>outfit.owner===owner&&JSON.stringify(outfit.pieces.map(piece=>piece.text))===words))continue;
                if(closet.outfits.length>=MAX_OUTFITS){full++;continue;}
                closet.outfits.push(normalizeOutfit({id:closetId(),owner,ownerName,name:nameOfPieces(list)||'Из промпта',pieces:list,partial:looksPartial('other',list),createdAt:Date.now()}));hung++;
            }
            if(here){own.directorPrompt=added.directorPrompt;own.parser=added.parser;}else store.push(added);
            refreshAll();
            const words=[cards&&'новых карточек: '+cards,more&&'дополнено: '+more,versions&&'версий внешности: '+versions].filter(Boolean).join(', ');
            const done=make('div','spi-import-done');done.append(make('strong','',here?'Из промпта убрано героев: '+chosen.length:'Профиль «'+added.name+'» добавлен'));
            done.append(make('p','',(words?'В библиотеке '+words+'. ':'Карточки в библиотеке не менялись. ')+(here?'Текст профиля стал короче: внешность он теперь берёт из карточек. В самом ExtBlocks всё осталось как было.':'Прежний профиль остался с героями в тексте.')));
            if(hung)done.append(make('p','','В гардеробе новых нарядов: '+hung+'. Надеть их можно там же.'));
            if(full)done.append(make('p','','Не поместилось в гардероб нарядов: '+full+'. Там уже '+MAX_OUTFITS+', удали лишние.'));
            const buttons=make('div','spi-dialog-actions');
            if(here)button('Вернуть героев в промпт',buttons,()=>{
                // The editor of profiles replaces the object while this window is folded.
                const now=settings().customProfiles.find(item=>item.id===profile.id);
                if(!now||now.directorPrompt!==added.directorPrompt){toastr.warning('Профиль с тех пор изменился или удалён, поэтому прежний текст не вернулся.','SP Imagen');return;}
                now.directorPrompt=before.directorPrompt;now.parser=before.parser;refreshAll();onward();toastr.info('Промпт профиля «'+now.name+'» снова как был. То, что уже перенесено, осталось.','SP Imagen');
            });
            button(step?'Дальше':'Готово',buttons,onward,true);
            box.replaceChildren(done,buttons);buttons.lastElementChild.focus({preventScroll:true});
        }catch(error){status.textContent=String(error?.message||error);sync();}
    },true);
    const sync=()=>{const count=picks.filter(pick=>pick.check.checked).length;save.textContent='Перенести\u00a0·\u00a0'+count;save.disabled=!count;};sync();
    await closed;return answer;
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
    const { dialog, leave, setGuard } = shell(`SP Imagen · ${label}`, 'spi-prompt-window', { back: true });
    const area = document.createElement('textarea');
    area.value = builtInPrompt(name, includeText); area.spellcheck = false;
    area.setAttribute('aria-label', `Инструкция встроенного режиссёра ${label}`);
    const note = document.createElement('p'); note.className='spi-status';
    note.textContent='Изменения сохраняются в этом встроенном профиле и применяются при следующих генерациях. Сохраняй формат ответа режиссёра.';
    const status = document.createElement('p'); status.className='spi-status'; status.setAttribute('role','status');
    const actions = document.createElement('div'); actions.className = 'spi-dialog-actions';
    const textSaved = guardText(setGuard, () => area.value);
    button('Закрыть', actions, leave);
    button('Сохранить', actions, () => {
        try {
            savePrompt(name, area.value, includeText); textSaved();
            status.textContent = 'Сохранено. Новые генерации используют эту инструкцию.' + (directorUpdateMode(settings(), name) === 'update' ? ' Сейчас у профиля стоит «Обновлять»: когда выйдет новая стандартная инструкция, она заменит твою, а твоя останется в резервной копии. Чтобы этого не было, выбери «Сохранять свой».' : '');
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
    if (promptCenterOpen) { unfoldButtons('.spi-overlay.spi-collapsed > .spi-prompt-center .spi-minimize').at(-1)?.click(); return; }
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
        const info=document.createElement('div');info.className='spi-profile-card-info';
        const title=document.createElement('strong');title.textContent=label;
        const about=document.createElement('small');about.textContent=FORMAT_HINTS[kind]||'';info.append(title,about);
        const visible=document.createElement('label');visible.className='spi-profile-visible';
        visible.title='Показывать профиль в меню генерации по звёздочке';
        const check=document.createElement('input');check.type='checkbox';check.checked=settings().visibleBuiltIns?.[kind]!==false;
        check.setAttribute('aria-label','В меню ✧: '+label);
        const span=document.createElement('span');span.textContent='В меню ✧';
        visible.append(span,check);
        check.onchange=()=>{settings().visibleBuiltIns[kind]=check.checked;saveSettings();mediaSlots?.refresh?.();};
        let includeText=true;
        const icons=document.createElement('div');icons.className='spi-profile-icons';
        const warning=profileIconButton(icons,'Изменилась механика','fa-triangle-exclamation',()=>openDirectorMechanicsWarning(key,refreshCard,includeText));warning.classList.add('spi-profile-warning');
        profileIconButton(icons,'Редактировать выбранную версию','fa-pencil',()=>openPromptWindow(key,includeText));
        profileIconButton(icons,'Создать копию выбранной версии','fa-copy',()=>openCustomProfileEditor(null,renderCustom,{
            name:'Копия · '+label+(includeText?'':' · Без текста'),kind,directorPrompt:builtInPrompt(key,includeText),aspectRatio:profileAspectRatio(settings(),kind),includeText,
            visible:true,parser:{posts:null,instructions:'',options:{}},
        }));
        const face=document.createElement('span');face.className='spi-profile-face';face.append(formatGlyph(kind,26));
        head.append(face,info,visible);
        const versions=document.createElement('div');versions.className='spi-profile-versions';
        if(kind!=='snapshot')profileSegment(versions,[['text','С текстом'],['no_text','Без текста']],'text',v=>{includeText=v==='text';title.textContent=label+(includeText?'':' · Без текста');},'Текстовая версия для редактирования');
        versions.append(icons);
        row.append(head,versions);
        const more=document.createElement('details');more.className='spi-fold spi-profile-more';
        const moreTitle=document.createElement('summary');moreTitle.textContent='Размер и обновления';
        const moreNote=document.createElement('small');moreTitle.append(moreNote);more.append(moreTitle);
        const describe=()=>{moreNote.textContent=(aspect.selectedOptions?.[0]?.textContent||'')+' · '+(directorUpdateMode(settings(),key)==='keep'?'свой текст':'обновляется само');};
        const aspect=select(PROFILE_ASPECT_RATIOS,profileAspectRatio(settings(),kind));
        formField(more,'Соотношение сторон',aspect,'Как в стиле — наследовать выбранный стиль. 🔒 — закрепить формат только за этим профилем, независимо от стиля.');
        aspect.onchange=()=>{const state=settings();state.builtInProfileAspectRatios??={};state.builtInProfileAspectRatios[kind]=normalizeProfileAspectRatio(aspect.value);saveSettings();describe();};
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
        profileUpdateHelp(policyRow);update.append(policyRow);more.append(update);row.append(more);list.append(row);
        function refreshCard(){const current=settings();syncMode(directorUpdateMode(current,key));describe();warning.hidden=!directorMechanicsWarnings(current,key).length;}
        refreshBuiltinCards.push(refreshCard);refreshCard();
    }
    const phoneRow=document.createElement('div');phoneRow.className='spi-prompt-row spi-profile-card';
    const phoneHead=document.createElement('div');phoneHead.className='spi-profile-card-head';
    const phoneTitle=document.createElement('strong');phoneTitle.textContent=PHONE_DIRECTOR_NAME;
    const phoneFace=document.createElement('span');phoneFace.className='spi-profile-face';phoneFace.append(formatGlyph('phone',26));
    const phoneInfo=document.createElement('div');phoneInfo.className='spi-profile-card-info';
    const phoneLabel=document.createElement('small');phoneLabel.textContent='Фото, аватарки и мемы для телефона';phoneInfo.append(phoneTitle,phoneLabel);phoneHead.append(phoneFace,phoneInfo);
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
        'Это отдельный режим генерации с собственным именем и полным промптом режиссёра. Можно начать с одного из встроенных шаблонов и переписать его целиком.\n\nВ «Настройке разбора» задаются число читаемых RP-постов, источники (сцена, библиотека, одежда, композиция) и дополнительные указания по разбору. Эти параметры используются только при выборе этого профиля. Галочка возле него показывает или скрывает профиль в меню ✧; сохранённые изображения не удаляются.\n\nВ инструкции работают подстановки {{user}}, {{char}}, {{persona}} и {{description}}.\n\nГотовый промпт из ExtBlocks переносится через «Импорт JSON».');
    const importHint=document.createElement('p');importHint.className='spi-profile-hint';
    importHint.textContent='Поддерживается перенос из ExtBlocks: «Импорт JSON» принимает готовый промпт для картинок, файлом или прямо из ExtBlocks этой Таверны.';
    scroll.append(createActions,importHint);
    heading('Дополнительные правила для всех профилей',scroll);
    const rulesHint=document.createElement('p');rulesHint.className='spi-profile-hint';
    rulesHint.textContent='Здесь обычные инструкции, которые дословно добавляются в системный промпт режиссёра при любом выбранном профиле. Это не новые режимы генерации и не префиксы NAI5.';
    scroll.append(rulesHint);
    const rulesList=document.createElement('div');rulesList.className='spi-extra-rules-list';scroll.append(rulesList);
    const addActions=document.createElement('div');addActions.className='spi-dialog-actions';
    const addRow=document.createElement('div');addActions.append(addRow);
    const addButton=button('＋ Добавить промпт',addRow,()=>openExtraRuleEditor(null,renderCustom));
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
            check.setAttribute('aria-label','В меню ✧: '+profile.name);
            toggle.append(document.createTextNode('В меню ✧'),check);
            check.onchange=()=>{const target=settings().customProfiles.find(p=>p.id===profile.id);if(target){target.visible=check.checked;profile.visible=check.checked;row.dataset.signature=JSON.stringify(profile);saveSettings();mediaSlots?.refresh?.();}};
            const face=document.createElement('span');face.className='spi-profile-face';face.append(formatGlyph('custom',26));
            head.append(face,info,toggle);
            const actions=document.createElement('div');actions.className='spi-dialog-actions spi-profile-card-actions';
            button('Изменить',actions,()=>openCustomProfileEditor(profile,renderCustom)).classList.add('spi-profile-action');
            button('Экспорт JSON',actions,()=>downloadCustomProfiles([profile],'SP_IMAGEN_'+(profile.name.replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,80)||'profile')+'.json')).classList.add('spi-profile-action');
            button('Удалить',actions,()=>{if(!confirm('Удалить профиль «'+profile.name+'»? Его старые изображения останутся в галерее.'))return;settings().customProfiles=settings().customProfiles.filter(p=>p.id!==profile.id);saveSettings();mediaSlots?.refresh?.();renderCustom();}).classList.add('spi-profile-action');
            const people=profilePeople(profile);
            if(people.length){const move=button('Герои в библиотеку · '+people.length,actions,()=>void openPromptPeople(profile,renderCustom));move.classList.add('spi-profile-action');move.title='Перенести в библиотеку: '+people.map(person=>person.name).join(', ');}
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
            active.append(document.createTextNode('Применять'),check);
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
    });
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
    const {dialog,close,leave,setGuard}=shell(existing?'SP Imagen · Изменить правило':'SP Imagen · Новый дополнительный промпт','spi-prompt-window spi-custom-profile-editor');
    const form=document.createElement('div');form.className='spi-custom-profile-form';
    const name=document.createElement('input');name.type='text';name.value=existing?.name||'';name.placeholder='Например, Ракурсы';
    formField(form,'Название правила',name,'Видно только в списке правил; не добавляется в инструкции режиссёра.');
    const prompt=document.createElement('textarea');prompt.className='spi-custom-prompt';prompt.value=existing?.prompt||'';prompt.spellcheck=false;
    formField(form,'Дополнительный промпт · дословно',prompt,'Весь текст без перефразирования передаётся режиссёру при каждом активном формате. Сам по себе он не вставляется в начало NAI5.');
    const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=existing?.enabled!==false;
    formField(form,'Применять ко всем профилям',enabled,'Сними галочку, чтобы сохранить правило, не передавая его режиссёру.');
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    guardText(setGuard,()=>JSON.stringify([name.value,prompt.value,enabled.checked]));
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
    const {dialog,close,setGuard}=shell(created?'SP Imagen · Новый профиль':'SP Imagen · Редактировать профиль','spi-prompt-window spi-custom-profile-editor');
    const form=document.createElement('div');form.className='spi-custom-profile-form';
    const name=document.createElement('input');name.type='text';name.value=seed.name||'';name.placeholder='Например, Портрет в диалоге';
    formField(form,'Название профиля',name,'Так он будет называться в меню генерации и галерее.');
    const kind=select(PROFILE_KINDS,seed.kind||'snapshot');
    formField(form,'Базовый тип разбора',kind,'Определяет стандартное число постов и доступные настройки Comic/Story Page. Полная инструкция ниже — твоя собственная.');
    const aspect=select(PROFILE_ASPECT_RATIOS,normalizeProfileAspectRatio(seed.aspectRatio));
    formField(form,'Соотношение сторон',aspect,'Как в стиле — наследовать выбранный стиль. 🔒 — закрепить формат только за этим профилем, независимо от стиля.');
    const field=document.createElement('textarea');field.className='spi-custom-prompt spi-director-prompt';field.spellcheck=false;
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
    const parser=document.createElement('textarea');parser.className='spi-custom-prompt';parser.value=seed.parser?.instructions||'';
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
    guardText(setGuard,()=>JSON.stringify([...form.querySelectorAll('input,textarea,select')].map(node=>node.type==='checkbox'?node.checked:node.value)));
    button('Отмена',actions,()=>close());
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
/** `open`: the key of one instruction to show unfolded, as the Studio asks for its own. */
function openAllCodePrompts({open=''}={}) {
    const {dialog,leave,setGuard}=shell('SP Imagen · Все системные промпты','spi-all-code-prompts'),areas=new Map();
    setGuard(()=>[...areas].every(([key,area])=>area.value===resolveCodePrompt(settings().codePrompts,key))||confirm('Текст изменён, но не сохранён.\n\nЗакрыть окно без сохранения?'));
    const intro=document.createElement('p');intro.textContent='Здесь все остальные системные инструкции, кроме профилей Snapshot, Comic и Story Page. Изменения действуют только внутри SP Imagen. Свой текст сохраняется после перезагрузки и обновления, вернуть исходный можно в любой момент.';
    const list=document.createElement('div');list.className='spi-code-prompt-list';
    for (const [key,label] of Object.entries(CODE_PROMPT_LABELS)) {
        const details=document.createElement('details');details.className='spi-code-prompt';
        const summary=document.createElement('summary');summary.textContent=label;details.append(summary);
        const mark=()=>{const own=settings().codePrompts?.[key];details.dataset.changed=String(typeof own==='string'&&own!==CODE_PROMPT_DEFAULTS[key]);};mark();
        const area=document.createElement('textarea');area.value=resolveCodePrompt(settings().codePrompts,key);area.className='spi-code-prompt-area';area.spellcheck=false;areas.set(key,area);
        const actions=document.createElement('div');actions.className='spi-dialog-actions';
        const status=document.createElement('span');status.className='spi-status';
        button('Вернуть исходный',actions,()=>{if(!confirm('Вернуть исходную инструкцию?'))return;delete settings().codePrompts[key];area.value=CODE_PROMPT_DEFAULTS[key];saveSettings();mark();status.textContent='Восстановлено.';});
        button('Сохранить',actions,()=>{if(!area.value.trim()){status.textContent='Пустую инструкцию сохранить нельзя.';return;}if(area.value===CODE_PROMPT_DEFAULTS[key])delete settings().codePrompts[key];else settings().codePrompts[key]=area.value;saveSettings();mark();status.textContent='Сохранено.';},true);
        details.append(area,actions,status);list.append(details);
        if(key===open)details.open=true;
    }
    const footer=document.createElement('div');footer.className='spi-dialog-actions';button('Закрыть',footer,leave);
    dialog.append(intro,list,footer);
    if(open)requestAnimationFrame(()=>list.querySelector('details[open]')?.scrollIntoView({block:'start'}));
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

/** «Кадр» of the director window. It is not a part of the connection, so it works at once, without «Сохранить». */
function directorFraming() {
    const box = document.createElement('section'), title = document.createElement('h4'), now = document.createElement('small');
    box.className = 'spi-framing'; title.textContent = 'Кадр'; now.textContent = 'меняется сразу'; title.append(now); box.append(title);
    const row = (label, note, key) => {
        const toggle = input('', 'checkbox'); toggle.checked = settings()[key] !== false;
        formField(box, label, toggle, note); toggle.closest('.spi-field').dataset.spiFraming = key;
        toggle.addEventListener('change', () => { settings()[key] = toggle.checked; saveSettings(); show(); });
        return toggle;
    };
    const main = row('Режиссёр называет кадр', 'Портрет, по пояс, по бедро или в рост. Тогда в промпт NovelAI и NAISTERA не попадает обувь, которой не видно. А в «Подготовке» кадр можно выбрать самостоятельно.', 'frameByDirector');
    const pages = row('В комиксах и историях тоже', 'Планы панелей остаются разными. Обувь уходит, только если её не видно ни в одной панели.', 'frameOnPages');
    const idle = document.createElement('p'); idle.className = 'spi-status'; idle.textContent = settings().imageProvider === 'universal'
        ? 'Сейчас картинки рисует свой сервис. Режиссёра о кадре не спросят, работает только выбор в «Подготовке».'
        : 'Сейчас выключена «Одежда по кадру» в «Художнике». Режиссёра о кадре не спросят, работает только выбор в «Подготовке».';
    box.append(idle);
    const show = () => {
        const fits = fitsClothesToFrame(settings());
        pages.closest('.spi-field').hidden = !main.checked || !fits; idle.hidden = !main.checked || fits;
    };
    show(); return box;
}

function openTextApiSettings({ back = false } = {}) {
    const draft = clone(settings().textApi || defaultTextApiSettings());
    const { dialog, close, closed, setGuard } = shell('SP Imagen · Режиссёр', 'spi-connection-window', { back });
    const grid = document.createElement('div'); grid.className = 'spi-form-grid';
    const status = document.createElement('p'); status.className = 'spi-status'; status.setAttribute('role', 'status');
    const actions = document.createElement('div'); actions.className = 'spi-dialog-actions';
    // Mount the complete dialog before any asynchronous profile discovery.
    dialog.append(grid, status, actions);
    const mode = select({ st: 'Профиль подключения SillyTavern', direct: 'Прямой OpenAI-совместимый API' }, draft.mode);
    const source = choiceCards(mode, [
        { value: 'st', title: 'Профиль Таверны', text: 'Подключение, которое уже настроено в SillyTavern', glyph: 'scene' },
        { value: 'direct', title: 'Свой API', text: 'Адрес, модель и ключ отдельно от чата', glyph: 'director' },
    ], 'Откуда брать модель');
    addFieldHelp(source.head, 'Откуда брать модель');
    grid.append(source.root);
    const fine = document.createElement('details'); fine.className = 'spi-fold';
    const fineTitle = document.createElement('summary'); fineTitle.textContent = 'Тонкая настройка ответа';
    const fineNote = document.createElement('small'); fineNote.textContent = 'Температура, потоковый ответ, рассуждения. Можно не трогать';
    fineTitle.append(fineNote);
    const tune = document.createElement('div'); tune.className = 'spi-form-grid';
    fine.append(fineTitle, tune); grid.after(directorFraming(), fine);
    const profile = document.createElement('select');
    const profileControl = formField(grid, 'Профиль SillyTavern', profile, 'Основной RP-чат не переключается.');
    const refreshProfilesButton = button('↻ Обновить профили', grid, () => void refreshProfiles());
    refreshProfilesButton.classList.add('spi-refresh-profiles');
    const endpoint = input(draft.endpoint); const endpointControl = formField(grid, 'Endpoint', endpoint, 'Не подключается или модель не находится? Допиши в конце адреса /v1, чтобы получилось как https://example.com/v1. Остальное SP Imagen добавит сам.');
    const model = input(draft.model); const modelControl = formField(grid, 'Модель', model, 'Точное название (ID) модели у твоего сервиса. Кнопка «Проверить подключение» покажет список.');
    const foundModels = document.createElement('select'); foundModels.hidden = true; foundModels.className = 'spi-found-models'; foundModels.setAttribute('aria-label', 'Найденные модели'); model.after(foundModels);
    foundModels.addEventListener('change', () => { if (foundModels.value) model.value = foundModels.value; });
    const token = input(draft.apiKey, 'password'); token.autocomplete = 'off';
    const tokenWrap = document.createElement('div'); tokenWrap.className = 'spi-token-row'; tokenWrap.append(token);
    button('Показать', tokenWrap, () => { token.type = token.type === 'password' ? 'text' : 'password'; tokenWrap.lastElementChild.textContent = token.type === 'password' ? 'Показать' : 'Скрыть'; });
    const tokenControl = formField(grid, 'API-ключ', tokenWrap, 'Не попадает в экспорты SP Imagen.');
    const temperature = input(draft.temperature, 'number'); temperature.min = '0'; temperature.max = '2'; temperature.step = '0.01'; formField(tune, 'Temperature · прямой API', temperature);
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
      formField(tune,limits.label+(key==='stTemperature'?' · профиль ST':''),control,samplingNotes[key]);
      sampling[key]=control;
    }
    const maxTokens = input(normalizeTextApiSettings(draft).maxTokens, 'number'); maxTokens.min = '1'; maxTokens.step = '1'; maxTokens.inputMode = 'numeric'; formField(grid, 'Токенов на ответ', maxTokens, 'Сколько модель может написать за один ответ, вместе с рассуждениями. Действует на промпты картинок, переводы, обложки коллекций и разбор фото. Ответ обрывается? Увеличь. Модель отклоняет запрос? Уменьши: у неё есть свой предел.');
    const wait = input(normalizeTextApiSettings(draft).waitMinutes ?? '', 'number'); wait.min = '0'; wait.step = 'any'; wait.inputMode = 'decimal'; wait.placeholder = 'Сколько понадобится';
    formField(grid, 'Ждать ответ, минут', wait, 'Если модель не успеет, запрос отменится и ответ пропадёт. Долго думает? Увеличь. Пусто: ждать, пока не ответит или пока не остановишь.');
    const streaming=input('','checkbox');streaming.checked=draft.streaming;
    formField(tune,'Streaming · потоковый ответ',streaming,'Режиссёр получает готовый результат после завершения потока.');
    const jsonMode=input('','checkbox');jsonMode.checked=draft.jsonMode;
    formField(tune,'JSON Mode · прямой API',jsonMode,'Включай только если модель поддерживает response_format: json_object. Для профилей SillyTavern настройка не применяется.');
    const jailbreak=input('','checkbox');jailbreak.checked=draft.jailbreak;
    // The jailbreak and what is built onto it lie in one card: the main switch, its text, then the additions on a branch.
    const jailbreakSet=document.createElement('div');jailbreakSet.className='spi-field-set';tune.append(jailbreakSet);
    formField(jailbreakSet,'Jailbreak · дополнительная system-инструкция',jailbreak,'Необязательная собственная инструкция. Может повлиять на строгий формат HTML.');
    const jailbreakText=document.createElement('textarea');jailbreakText.className='spi-short-area';jailbreakText.value=draft.jailbreakText;
    const jailbreakControl=formField(jailbreakSet,'Текст Jailbreak',jailbreakText,'Включается только галочкой.');
    const jailbreakWardrobe=input('','checkbox');jailbreakWardrobe.checked=draft.jailbreakWardrobe===true;
    formField(jailbreakSet,'Jailbreak в гардеробе и Студии',jailbreakWardrobe,'Тот же текст уйдёт в запросы гардероба, столика, библиотеки и Студии: вещи, мейк и внешность персонажа по фото, мейк по словам, перевод вещей, спина, сцена и фон обложки, режиссёр Студии и её референсы. Работает только вместе с Jailbreak выше. Выключено: они идут без него. Некоторые модели из-за лишней инструкции хуже описывают фото.');
    jailbreakWardrobe.parentElement.classList.add('is-under');
    const reasoningMode=select({inherit:'Как в профиле / по умолчанию',off:'Отключить (если модель поддерживает)',effort:'Уровень reasoning',budget:'Бюджет reasoning'},draft.reasoningMode);
    formField(tune,'Reasoning',reasoningMode);
    const reasoningProtocol=select({auto:'Определить по провайдеру',openrouter:'OpenRouter',openai:'OpenAI'},draft.reasoningProtocol);
    const protocolControl=formField(tune,'Протокол reasoning',reasoningProtocol,'Для нестандартного прокси укажи протокол вручную.');
    const reasoningEffort=select({minimal:'Minimal',low:'Low',medium:'Medium',high:'High',xhigh:'XHigh'},draft.reasoningEffort);
    const effortControl=formField(tune,'Уровень',reasoningEffort,'Доступные уровни зависят от конкретной модели.');
    const reasoningBudget=input(draft.reasoningBudget,'number');reasoningBudget.min='1';reasoningBudget.step='1';
    const budgetControl=formField(tune,'Бюджет токенов',reasoningBudget,'Только прямой API OpenRouter.');
    const readDraft = () => {
      if([temperature,...Object.values(sampling)].some(node=>!node.checkValidity()))fine.open=true;
      const overrides={};
      for(const [key,control] of Object.entries(sampling)){
        const limits=TEXT_SAMPLING_FIELDS[key],value=control.value.trim();
        if(control.validity.badInput||value!==''&&(!Number.isFinite(Number(value))||Number(value)<limits.min||Number(value)>limits.max))
          throw new Error(limits.label+': укажи число от '+limits.min+' до '+limits.max+' или оставь поле пустым.');
        overrides[key]=value===''?null:Number(value);
      }
      if(mode.value==='direct'&&reasoningMode.value==='inherit'&&(temperature.value.trim()===''||temperature.validity.badInput||Number(temperature.value)<0||Number(temperature.value)>2))
        throw new Error('Temperature: укажи число от 0 до 2.');
      if(!isTokenLimit(maxTokens.value))throw new Error('Токенов на ответ: укажи целое число больше нуля.');
      if(wait.validity.badInput||wait.value.trim()&&!isWait(wait.value))throw new Error('Ждать ответ: укажи число минут больше нуля или оставь поле пустым.');
      if(reasoningMode.value==='budget'&&!isTokenLimit(reasoningBudget.value))throw new Error('Бюджет токенов: укажи целое число больше нуля.');
      return normalizeTextApiSettings({
      ...draft,...overrides,mode:mode.value,profileId:profile.value,endpoint:endpoint.value,apiKey:token.value,
      model:model.value,temperature:temperature.value===''?draft.temperature:Number(temperature.value),maxTokens:Number(maxTokens.value),waitMinutes:wait.value.trim()?Number(wait.value):null,
      streaming:streaming.checked,jsonMode:jsonMode.checked,jailbreak:jailbreak.checked,jailbreakText:jailbreakText.value,jailbreakWardrobe:jailbreakWardrobe.checked,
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
        // Visible all the time, grey while the jailbreak itself is off: it is not sent then.
        jailbreakWardrobe.disabled=!jailbreak.checked;
        protocolControl.parentElement.hidden=reasoningMode.value==='inherit';
        effortControl.parentElement.hidden=reasoningMode.value!=='effort';
        budgetControl.parentElement.hidden=reasoningMode.value!=='budget';
    };
    for(const control of [mode,reasoningMode,jailbreak])control.addEventListener('change',refreshMode);
    mode.addEventListener('change',()=>{status.textContent='';if(mode.value==='st')void refreshProfiles();});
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
        if (mode.value === 'st') status.textContent = 'Загружаю профили SillyTavern…';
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
            status.textContent = mode.value !== 'st' ? '' : profiles.length ? `Найдено профилей: ${profiles.length}.` : 'Список профилей пуст. Проверь Connection Manager SillyTavern или выбери прямой API.';
        } catch (error) {
            if (disposed || currentRun !== discoverRun) return;
            status.textContent = String(error?.message || error);
        } finally {
            if (!disposed && currentRun === discoverRun) refreshProfilesButton.disabled = false;
        }
    }
    fillProfiles([], draft.profileId);
    refreshMode();
    const leaving = new AbortController();
    button('Проверить подключение', actions, async event => {
        const control = event.currentTarget; control.disabled = true; status.textContent = 'Проверяю подключение…';
        try {
            const next = approveTarget(readDraft());
            if (next.mode === 'st') { await testSillyTavernProfile(context(), next, leaving.signal, resolveCodePrompt(settings().codePrompts,'text_profile_connection_test')); status.textContent = 'Выбранный профиль SillyTavern ответил.'; }
            else {
                const models = await testTextApi(next, leaving.signal);
                foundModels.replaceChildren(...['', ...models].map(id => { const option = document.createElement('option'); option.value = id; option.textContent = id || 'Выбрать из найденных: ' + models.length; return option; }));
                foundModels.hidden = !models.length; foundModels.value = models.includes(model.value.trim()) ? model.value.trim() : '';
                status.textContent = models.length ? `Подключение работает. Моделей найдено: ${models.length}. Список под полем «Модель».` : 'Подключение ответило, но список моделей пуст.';
            }
        } catch (error) { status.textContent = String(error?.message || error); }
        finally { control.disabled = false; }
    });
    button('Проверить параметры · 1 текстовый запрос',actions,async event=>{
      const control=event.currentTarget;control.disabled=true;
      status.textContent='Проверяю настройки реальным запросом к модели. Он может быть платным…';
      try {
       const next=approveTarget(readDraft());
       const response=await generateTextCompletion(next,
         [{role:'system',content:'Answer only OK.'},{role:'user',content:'OK'}],leaving.signal,context());
       status.textContent='Ответ модели: '+response.slice(0,150);
      }catch(error){status.textContent='Режим не подтверждён: '+String(error?.message||error);}
      finally{control.disabled=false;}
    });
    button('Отмена', actions, () => close());
    const save = () => {
        let next;
        if (mode.value === 'st' && !profile.value) { status.textContent = 'Выбери отдельный профиль SillyTavern.'; return false; }
        if (mode.value === 'direct' && (!endpoint.value.trim() || !token.value.trim() || !model.value.trim())) { status.textContent = 'Заполни адрес (Endpoint), API-ключ и модель.'; return false; }
        try { next = approveTarget(readDraft()); }
        catch(error){status.textContent=String(error?.message||error);return false;}
        if(next.jailbreak&&!next.jailbreakText.trim()){status.textContent='Jailbreak включён, но текст пуст.';return false;}
        try{
         const profile=next.mode==='st'?context().ConnectionManagerRequestService?.getProfile?.(next.profileId):null;
         if(next.reasoningMode!=='inherit')reasoningRequestOptions(next,profile,next.mode==='st');
        }catch(error){status.textContent=String(error?.message||error);return false;}
        settings().textApi = next; saveSettings(); return true;
    };
    button('Сохранить', actions, () => { if (save()) close(); }, true);
    const asText = () => { try { return JSON.stringify({ ...readDraft(), approvedOrigin: '' }); } catch { return ''; } }, untouched = asText();
    setGuard(() => leaveConnection(() => asText() !== untouched, save, () => status.textContent));
    void closed.then(() => { disposed = true; discoverRun++; leaving.abort(); });
    void refreshProfiles();
    return closed;
}

function openNovelAISettings({back=false,tab=settings().imageProvider==='universal'?'universal':'connection',style}={}){
    const window=shell('SP Imagen · Художник','spi-connection-window spi-style-window spi-novelai-tabs',{back});
    const root=settings(),ready=key=>key?'Ключ сохранён':'Нужен ключ';
    const novelWay=nai=>{
        if(!nai.proxyOn)return ready(nai.apiKey);
        try{return novelAIKey(nai)?'Через прокси · '+new URL(novelAIProxyBase(nai.proxyEndpoint)).host:'Прокси: нужен ключ';}catch{return 'Прокси: нужен адрес';}
    };
    const provider=select({novelai:'NovelAI',naistera:'NAISTERA',universal:'Универсальный API'},root.imageProvider);
    const artists=choiceCards(provider,[
        {value:'novelai',title:'NovelAI',text:novelWay(root.novelai),glyph:'artist'},
        {value:'naistera',title:'NAISTERA',text:ready(root.naistera.apiKey),glyph:'artist'},
        {value:'universal',title:'Свой сервис',text:root.universalApi?.model||'Любой API для картинок',glyph:'custom'},
    ],'Кто рисует картинки');
    const atOnce=document.createElement('small');atOnce.textContent='меняется сразу';artists.head.append(atOnce);
    addFieldHelp(artists.head,'Единое подключение для всех стилей','Выбор действует сразу и для всех стилей. Стили сохраняют только совместимые параметры генерации.');
    provider.addEventListener('change',()=>{
        const state=settings(),target=provider.value==='universal'?'universal':'connection';
        // NovelAI and NAISTERA share the tab, and the fields in it are different.
        if(active==='connection'&&target==='connection'){
            if(connectionDirty()&&!confirm('Перейти без сохранения изменений подключения?')){provider.value=state.imageProvider;return;}
            active='';show(target,true);
        }else if(active!=='styles')show(target);
        // Unsaved changes were kept: the window stays, and so does the artist.
        if(active!=='styles'&&active!==target){provider.value=state.imageProvider;return;}
        state.imageProvider=provider.value;saveSettings();
        // It may be switched by a saved connection and not by a press, so the cards are lit again too.
        artists.sync();paintTabs();body.querySelector('.spi-nai-idle')?.remove();
        // The open style shows and saves the fields of its artist, so the editor starts again with the new one.
        if(active==='styles'){active='';show('styles',true);}
    });
    const tabs=document.createElement('div');tabs.className='spi-novelai-tabbar';tabs.setAttribute('role','tablist');
    const body=document.createElement('div');body.className='spi-novelai-tabbody';
    window.dialog.append(artists.root,tabs,body);body.id='spi-novelai-tabpanel';body.setAttribute('role','tabpanel');
    let active='',connectionDirty=()=>false;
    window.setGuard(()=>active==='styles'||leaveConnection(connectionDirty,()=>connectionDirty.save(),()=>body.querySelector('.spi-status[role="status"]')?.textContent));
    // The first tab is the connection of the chosen artist. The other one is not offered: its fields change nothing here.
    const offered=()=>[...controls.keys()].filter(id=>id==='styles'||id===active||id===(settings().imageProvider==='universal'?'universal':'connection'));
    const paintTabs=()=>{const now=offered();for(const [id,node] of controls){node.hidden=!now.includes(id);node.setAttribute('aria-selected',String(id===active));node.tabIndex=id===active?0:-1;}};
    const show=(next,force=false)=>{
        if(active===next)return;
        if(!force&&active!=='styles'&&connectionDirty()&&!confirm('Перейти без сохранения изменений подключения?'))return;
        active=next;body.replaceChildren();
        const saved=settings();
        artists.setText('novelai',novelWay(saved.novelai));artists.setText('naistera',ready(saved.naistera.apiKey));artists.setText('universal',saved.universalApi?.model||'Любой API для картинок');
        paintTabs();
        body.setAttribute('aria-labelledby','spi-novelai-tab-'+next);
        if(next==='styles'){openStyleLibrary({host:{dialog:body,closed:window.closed},style});style=undefined;}
        else if(next==='universal')connectionDirty=renderUniversalApiConnection({dialog:body,close:window.close,idle:saved.imageProvider==='universal'?'':saved.imageProvider==='naistera'?'NAISTERA':'NovelAI',toNovelAI:({endpoint,apiKey,model})=>{
            const state=settings(),base=novelAIProxyBase(endpoint),id=model.split('/').pop();
            Object.assign(state.novelai,{proxyOn:true,proxyEndpoint:base,proxyKey:apiKey});
            if(Object.hasOwn(NOVELAI_MODELS,id))state.novelai.model=id;
            state.imageProvider=provider.value='novelai';saveSettings();artists.sync();
            show('connection',true);window.dialog.scrollTop=body.scrollTop=0;
        },onSaved:()=>{
            artists.setText('universal',root.universalApi.model);
            if(root.imageProvider==='universal')return 'Настройки сохранены.';
            const ready=Boolean(root.imageProvider==='naistera'?root.naistera?.apiKey:novelAIKey(root.novelai)),name=root.imageProvider==='naistera'?'NAISTERA':'NovelAI';
            if(ready)return 'Настройки сохранены. Рисует пока '+name+'. Чтобы рисовал этот сервис, нажми карточку «Свой сервис» вверху окна.';
            provider.value='universal';provider.dispatchEvent(new Event('change',{bubbles:true}));
            return 'Настройки сохранены. Теперь картинки рисует этот сервис.';
        }});
        else connectionDirty=renderNovelAIConnection({artist:provider.value,dialog:body,close:window.close,closed:window.closed,onSaved:()=>show('styles',true)});
    };
    const controls=new Map([['connection','Ключи'],['universal','Свой сервис'],['styles','Стили']].map(([id,label])=>{
        const node=button(label,tabs,()=>show(id));node.setAttribute('role','tab');node.id='spi-novelai-tab-'+id;node.setAttribute('aria-controls',body.id);return [id,node];
    }));
    tabs.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const ids=offered(),next=e.key==='Home'?ids[0]:e.key==='End'?ids.at(-1):ids[(ids.indexOf(active)+(e.key==='ArrowRight'?1:ids.length-1))%ids.length];show(next);controls.get(active)?.focus();}});
    show(tab,true);
    return window.closed;
}
/** Asks a server whether it is there. Nothing is drawn and no key is sent. */
async function askServer(address){
    let url;
    try{url=new URL(address);}catch{throw new Error('Укажи полный адрес API, включая https://.');}
    if(!['http:','https:'].includes(url.protocol))throw new Error('Поддерживаются только HTTP и HTTPS адреса.');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{return await fetch(url.href,{method:'OPTIONS',mode:'cors',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});}
    catch(error){throw error?.name==='AbortError'?new Error('Время ожидания истекло. Сервер не ответил за 10 секунд.'):error instanceof TypeError?new Error('Не удалось получить ответ. Проверь адрес, CORS и доступность сервера.'):error;}
    finally{clearTimeout(timer);}
}
function renderUniversalApiConnection({dialog,close,idle='',toNovelAI=null,onSaved=()=>'Настройки сохранены.'}) {
    const state=settings();
    const saved=normalizeUniversalApiSettings(state.universalApi);
    const grid=document.createElement('div');grid.className='spi-form-grid';
    const status=document.createElement('p');status.className='spi-status';status.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='spi-dialog-actions';
    dialog.append(grid,status,actions);
    const preset=select({'':'Выбери, если настраиваешь с нуля',...Object.fromEntries(Object.entries(UNIVERSAL_PRESETS).map(([id,item])=>[id,item.label]))},'');
    formField(grid,'Готовая заготовка',preset,'Заполнит адрес, модель и шаблон запроса. Останется вписать ключ.');
    const fine=document.createElement('details');fine.className='spi-fold';
    const fineTitle=document.createElement('summary');fineTitle.textContent='Как отправлять запрос';
    const fineNote=document.createElement('small');fineNote.textContent='Заголовки, тело запроса и где искать картинку в ответе. Заготовка заполняет это сама';
    fineTitle.append(fineNote);const tune=document.createElement('div');tune.className='spi-form-grid';fine.append(fineTitle,tune);grid.after(fine);
    const field=(label,key,kind='text',description='')=>{
        const node=kind==='textarea'?document.createElement('textarea'):input(saved[key],kind);
        if(kind==='textarea'){node.value=saved[key];node.rows=key==='bodyTemplate'?8:3;node.spellcheck=false;}
        if(key==='apiKey')node.autocomplete='off';
        formField(['endpoint','apiKey','model'].includes(key)?grid:tune,label,node,description);return node;
    };
    const endpoint=field('Полный адрес endpoint','endpoint','url','Нужен весь адрес целиком: https://example.com/v1/images/generations. Не подключается или модель не находится? Проверь, есть ли внутри /v1: его часто забывают. Если в адресе есть имя модели, напиши на его месте {{model}}.');
    const openLine=document.createElement('p');openLine.className='spi-open-line';openLine.setAttribute('role','status');
    openLine.textContent='Адрес начинается с http://, поэтому ключ и промпты пойдут через интернет без шифрования. Если сервис умеет https://, лучше вписать его.';
    const checkLine=()=>{let open=false;try{const url=new URL(endpoint.value.trim());open=url.protocol==='http:'&&!isHomeHost(url.hostname);}catch{}openLine.hidden=!open;};
    endpoint.addEventListener('input',checkLine);endpoint.after(openLine);checkLine();
    const apiKey=field('API-ключ','apiKey','password');
    const model=field('Модель','model');
    const authHeader=field('Заголовок авторизации','authHeader','text','Обычно Authorization. Оставь пустым, если ключ передаётся иначе.');
    const authPrefix=field('Префикс ключа','authPrefix','text','Обычно Bearer с пробелом в конце.');
    const extraHeaders=field('Дополнительные заголовки (JSON)','extraHeaders','textarea');
    const bodyTemplate=field('Тело POST-запроса (JSON)','bodyTemplate','textarea','Переменные: {{prompt}}, {{style}}, {{model}}, {{aspectRatio}}, {{size}}. Для необычных сервисов: "{{references}}" на месте списка фото-образцов.');
    const responsePath=field('Путь к base64 в ответе','responsePath','text','Например: data.0.b64_json. Если оставить пустым, SP Imagen поищет картинку в ответе сам.');
    const imageUrlPath=field('Путь к URL изображения','imageUrlPath','text','Например: data.0.url. Если заполнен, используется вместо base64.');
    const values=()=>({endpoint:endpoint.value.trim(),apiKey:apiKey.value.trim(),model:model.value.trim(),authHeader:authHeader.value,authPrefix:authPrefix.value,extraHeaders:extraHeaders.value,bodyTemplate:bodyTemplate.value,responsePath:responsePath.value.trim(),imageUrlPath:imageUrlPath.value.trim()});
    const fields={endpoint,apiKey,model,authHeader,authPrefix,extraHeaders,bodyTemplate,responsePath,imageUrlPath};
    const photos=document.createElement('p');photos.className='spi-status spi-photo-route';grid.after(photos);
    const showRoute=()=>{
        const next=values(),route=universalReferences(next);
        photos.textContent=!next.endpoint?'':route.kind?'Фото-образцы: подключение их отправит, до '+route.limit+' за раз.'+(route.known?'':' Умеет ли эта модель смотреть на фото, проверь у сервиса.')+' Включаются в настройках гардероба.'
            :'Фото-образцы: с таким запросом не отправляются, картинка рисуется по описанию.';
    };
    const originOf=value=>{try{return new URL(universalEndpoint(value)).origin;}catch{return '';}};
    preset.addEventListener('change',()=>{
        const chosen=UNIVERSAL_PRESETS[preset.value];if(!chosen)return;
        const before=originOf(values());
        for(const [key,value] of Object.entries(chosen.values))fields[key].value=value;
        // A key of one service must not travel to another one.
        const moved=apiKey.value&&before!==originOf(values());if(moved)apiKey.value='';
        status.textContent='Заполнено: '+chosen.label+'. '+(chosen.values.endpoint?'':'Впиши адрес и модель. ')+(moved?'Ключ прежнего сервиса убран, впиши новый. ':'')+'До сохранения действуют прежние настройки.';
        showRoute();
    });
    for(const node of [endpoint,model,bodyTemplate])node.addEventListener('input',showRoute);
    showRoute();
    if(idle){const note=document.createElement('p');note.className='spi-status spi-nai-idle';note.textContent='Сейчас рисует '+idle+', и эти поля на него не влияют. Чтобы рисовал свой сервис, нажми его карточку выше.';grid.before(note);}
    if(toNovelAI){
        // A model of NovelAI behind a proxy: as an artist of its own it has the negative prompt, the steps and the sampler.
        const offer=document.createElement('div');offer.className='spi-nai-offer';
        const words=document.createElement('p');words.textContent='Это модель NovelAI. Подключи её через карточку «NovelAI», и заработают все её настройки: негатив, Steps, CFG, sampler. Прокси должен понимать запросы самого NovelAI.';offer.append(words);
        button('Перенести в NovelAI',offer,()=>{
            const now=values();
            if(!now.endpoint||!now.apiKey){status.textContent='Сначала впиши адрес и ключ прокси.';return;}
            try{toNovelAI(now);}catch(error){status.textContent=String(error?.message||error);}
        });
        const look=()=>{offer.hidden=!/nai-diffusion/i.test(model.value);};
        model.addEventListener('input',look);preset.addEventListener('change',look);look();grid.before(offer);
    }
    let initial=JSON.stringify(saved);const dirty=()=>JSON.stringify(normalizeUniversalApiSettings({...values(),aspectPolicy:saved.aspectPolicy}))!==initial;
    button('Проверить связь',actions,async event=>{
        const control=event.currentTarget;
        control.disabled=true;
        status.textContent='Проверяю доступность endpoint…';
        try{
            const current=normalizeUniversalApiSettings(values());
            if(!current.endpoint)throw new Error('Сначала укажи адрес API.');
            const problem=universalProblem(current);if(problem)throw new Error(problem);
            const response=await askServer(universalEndpoint(current));
            if(response.status>=200&&response.status<300)status.textContent='Связь есть: сервер доступен (HTTP '+response.status+'). Ключ и поддержку генерации проверит только реальный запрос.';
            else if([401,403,405,404].includes(response.status))status.textContent='Сервер отвечает (HTTP '+response.status+'). Endpoint доступен, но проверка OPTIONS не подтверждает авторизацию или поддержку генерации.';
            else status.textContent='Сервер ответил: HTTP '+response.status+'. Проверь endpoint и настройки API.';
        }catch(error){
            status.textContent=String(error?.message||error);
        }finally{control.disabled=false;}
    });
    button('Отмена',actions,()=>close());
    const save=()=>{
        // The format is not a field here: the floating button may have changed it while this window was folded.
        const next=normalizeUniversalApiSettings({...values(),aspectPolicy:settings().universalApi.aspectPolicy});saved.aspectPolicy=next.aspectPolicy;
        if(!next.endpoint||!next.apiKey||!next.model){status.textContent='Заполни адрес API, ключ и модель.';return false;}
        const problem=universalProblem(next);if(problem){status.textContent=problem;return false;}
        state.universalApi=next;saveSettings();initial=JSON.stringify(next);status.textContent=onSaved();return true;
    };
    button('Сохранить настройки',actions,save,true);
    return Object.assign(dirty,{save});
}

/** The keys of the chosen artist alone: the fields of the other one change nothing for the player here. */
function renderNovelAIConnection({dialog,close,onSaved,artist='novelai'}) {
    const state=settings(),naistera=artist==='naistera';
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
    const row=node=>node.closest('.spi-field');
    let proxyOn=state.novelai.proxyOn===true;
    // Not a <label>: a press on its words would press the first button.
    const way=document.createElement('div'),wayTitle=document.createElement('span'),ways=document.createElement('div'),wayNote=document.createElement('small');
    way.className='spi-field';wayTitle.textContent='Откуда NovelAI';ways.className='spi-profile-segment spi-nai-way';ways.setAttribute('role','group');ways.setAttribute('aria-label','Откуда NovelAI');
    way.append(wayTitle,ways,wayNote);grid.append(way);
    const official=button('Официальный',ways,()=>{proxyOn=false;paintWay();}),proxied=button('Прокси, свой адрес',ways,()=>{proxyOn=true;paintWay();});
    const token=tokenField('API-токен NovelAI',state.novelai.apiKey,'Постоянный токен pst-. Отправляется только на официальный сервер.');
    const proxyAddress=input(state.novelai.proxyEndpoint);proxyAddress.inputMode='url';proxyAddress.autocomplete='off';proxyAddress.spellcheck=false;proxyAddress.placeholder='https://api.example.com';
    formField(grid,'Адрес прокси',proxyAddress,'Только сам адрес, без хвоста: остальное SP Imagen допишет сама.');
    const proxyKey=tokenField('Ключ прокси',state.novelai.proxyKey,'Ключ от прокси, а не токен NovelAI. На этот адрес уходят ключ и промпты.');
    let proxyRoute=state.novelai.proxyRoute==='plain'?'plain':'native';
    const route=document.createElement('div'),routeTitle=document.createElement('span'),routes=document.createElement('div'),routeNote=document.createElement('small');
    route.className='spi-field';routeTitle.textContent='Как отправлять';routes.className='spi-profile-segment spi-nai-way';routes.setAttribute('role','group');routes.setAttribute('aria-label','Как отправлять');
    route.append(routeTitle,routes,routeNote);grid.append(route);
    const nativeRoute=button('Как в NovelAI',routes,()=>{proxyRoute='native';paintWay();}),plainRoute=button('Обычный адрес',routes,()=>{proxyRoute='plain';paintWay();});
    const neverSpend=input('','checkbox');neverSpend.checked=state.novelai.neverSpendAnlas;
    formField(grid,'Ни в коем случае не тратить Anlas',neverSpend,'Глобальная защита NovelAI, не зависит от пресета.');
    const proxyToken=tokenField('Токен NAISTERA',state.naistera.apiKey,'Токен из бота NAISTERA. Картинки расходуют её квоту.');
    const fitClothes=input('','checkbox');fitClothes.checked=state.novelai.fitClothes;
    formField(grid,'Одежда по кадру',fitClothes,'Убирает из промпта одежду, которой не видно в кадре: например, ботинки в портрете по пояс. Если героя видно со спины, берёт описание вещей и причёски сзади. Для NovelAI и NAISTERA.');
    let checkNovel;
    function paintWay(){
        official.setAttribute('aria-pressed',String(!proxyOn));proxied.setAttribute('aria-pressed',String(proxyOn));
        wayNote.textContent=proxyOn?'Модель, негатив, Steps, CFG и sampler работают как обычно, они во вкладке «Стили». Защита Anlas на прокси не действует: лимиты у него свои.':'Твой аккаунт на novelai.net.';
        way.hidden=naistera;row(proxyToken).hidden=!naistera;
        for(const node of [proxyAddress,proxyKey])row(node).hidden=naistera||!proxyOn;
        route.hidden=naistera||!proxyOn;nativeRoute.setAttribute('aria-pressed',String(proxyRoute!=='plain'));plainRoute.setAttribute('aria-pressed',String(proxyRoute==='plain'));
        routeNote.textContent=proxyRoute==='plain'?'Запасной путь, /v1/images/generations. Все герои идут одним промптом: в сцене на двоих внешность и одежда могут перепутаться.':'У каждого героя свои внешность и одежда. Если прокси так не умеет, SP Imagen сама перейдёт на обычный адрес.';
        for(const node of [token,neverSpend])row(node).hidden=naistera||proxyOn;
        if(checkNovel)checkNovel.textContent=proxyOn?'Проверить прокси':'Проверить NovelAI';
    }
    const check=async(event,proxy)=>{
        const control=event.currentTarget;control.disabled=true;status.textContent='Проверяю подключение…';
        try{
            if(proxy){const models=await checkNaisteraConnection({...state.naistera,apiKey:proxyToken.value.trim()});status.textContent='NAISTERA подключена. Модели: '+models.map(id=>NAISTERA_MODELS[id]||id).join(', ');}
            else if(proxyOn){
                const base=novelAIProxyBase(proxyAddress.value),key=proxyKey.value.trim();
                if(!key)throw new Error('Впиши ключ прокси.');
                const models=await novelAIProxyModels({endpoint:base,key});
                if(models?.length)status.textContent='Прокси отвечает. Модели NovelAI: '+models.map(id=>NOVELAI_MODELS[id].replace('NAI ','')).join(', ')+'.'+(models.includes(MEDIUM_MODEL)?'':' Medium у него нет, вместо него будет V5 Full.')+' Ключ проверит первая картинка.';
                else if(models)status.textContent='Прокси отвечает, но моделей NovelAI в его списке нет. Проверь, входят ли они в твой тариф.';
                else{const answer=await askServer(base+(proxyRoute==='plain'?'/v1/images/generations':'/ai/generate-image'));status.textContent='Прокси отвечает (HTTP '+answer.status+'), но списка моделей не показывает. Ключ и модель проверит первая картинка.';}
            }
            else{const sub=await checkNovelAISubscription({...state.novelai,apiKey:token.value.trim()});status.textContent='NovelAI подключён: '+(sub?.tier===3?'Opus':'уровень '+(sub?.tier??'?'));}
        }catch(error){status.textContent=String(error?.message||error);}finally{control.disabled=false;}
    };
    if(naistera)button('Проверить NAISTERA',actions,e=>void check(e,true));
    else checkNovel=button('Проверить NovelAI',actions,e=>void check(e,false));
    paintWay();
    const values=()=>JSON.stringify([token.value,proxyToken.value,neverSpend.checked,fitClothes.checked,proxyOn,proxyAddress.value,proxyKey.value,proxyRoute]),initial=values();
    const dirty=()=>initial!==values();
    button('Отмена',actions,()=>close());
    const save=()=>{
        const root=settings();let address=proxyAddress.value.trim();
        if(naistera){root.naistera.apiKey=proxyToken.value.trim();root.novelai.fitClothes=fitClothes.checked;saveSettings();return true;}
        if(proxyOn){
            try{address=novelAIProxyBase(address);}catch(error){status.textContent=String(error?.message||error);return false;}
            if(!proxyKey.value.trim()){status.textContent='Впиши ключ прокси.';return false;}
        }
        Object.assign(root.novelai,{proxyOn,proxyEndpoint:address,proxyKey:proxyKey.value.trim(),proxyRoute});forgetProxyHabits();
        root.novelai.apiKey=token.value.trim();
        root.novelai.neverSpendAnlas=neverSpend.checked;root.novelai.fitClothes=fitClothes.checked;
        saveSettings();return true;
    };
    button('Сохранить',actions,()=>{if(save())onSaved();},true);
    return Object.assign(dirty,{save});
}

/** Every open list of styles: a folded window must not bring back what the floating button has changed since. */
const stylesChangedOutside = own => { for (const node of document.querySelectorAll('.spi-style-layout')) if (node !== own) node.dispatchEvent(new Event('spi-styles-changed')); };
function openStyleLibrary({ back = false, host = null, style: wanted } = {}) {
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
    const noNegative=document.createElement('p');noNegative.className='spi-status';noNegative.textContent='Свой сервис получает только стиль и промпт, отдельного негатива у него нет. Запреты впиши словами в сам стиль. Рисуешь моделью NovelAI через прокси? Нажми карточку «NovelAI», во вкладке «Ключи» выбери «Прокси»: там негатив работает.';negativeGrid.append(noNegative);
    const noise=select({native:'Native',karras:'Karras',exponential:'Exponential',polyexponential:'Polyexponential'},'karras');const noiseField=formField(samplingGrid,'Noise schedule',noise);
    const variety=input(0,'number');variety.min='0';variety.step='any';const varietyField=formField(samplingGrid,'Variety+ / Skip CFG sigma',variety,'V4.5: 0 — выключено.');
    const mediumNote=document.createElement('p');mediumNote.className='spi-status';mediumNote.textContent='Medium: 14 Steps, Euler Ancestral, фиксированный негатив NovelAI. Твой негатив сохранён, но не отправляется.';
    editor.append(mediumNote);
    const quick=input('', 'checkbox');quick.checked=rootSettings.quickStyleSwitch;formField(editor,'Плавающий переключатель пресетов: в чате и в гардеробе',quick);quick.parentElement.classList.add('spi-quick-style-setting');
    quick.onchange=()=>{rootSettings.quickStyleSwitch=quick.checked;saveSettings();};
    editor.prepend(editorTitle);
    editor.append(editorStatus);
    const show=(control,on)=>{control.parentElement.hidden=!on;};
    function syncPresetFields(){
      const direct=presetProvider.value==='novelai',proxy=presetProvider.value==='naistera',universal=presetProvider.value==='universal',full=direct&&presetModel.value===V5_FULL_MODEL;
      samplingGrid.parentElement.hidden=universal;show(negative,!universal);noNegative.hidden=!universal;
      const medium=direct?novelAIModelFromControls(presetModel.value,effort.value)===MEDIUM_MODEL:proxy&&proxyModel.value==='novelai-v5-medium';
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
    let selectedId = wanted ?? (novelai.activeStyleId || favoritesFirst(novelai.styles)[0]?.id || '');

    const persist = () => {
        rootSettings.novelai = novelai = normalizeNovelAISettings(novelai);
        saveSettings();
        if (layout.isConnected) stylesChangedOutside(layout);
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
        pictures.paint();
        editorStatus.textContent = style ? (novelai.activeStyleId === style.id ? 'Активный стиль · автосохранение' : 'Выбран для редактирования · автосохранение') : 'Без пресета · базовые настройки · автосохранение';
    };
    const header = document.createElement('div'); header.className = 'spi-style-header';
    const heading = document.createElement('h3'); heading.textContent = 'Пресеты стилей'; header.append(heading);
    const controls = document.createElement('div'); controls.className = 'spi-style-controls'; header.append(controls);
    const rows = document.createElement('div'); rows.className = 'spi-style-rows';
    const copies = styleCopies.line(() => novelai.styles);
    library.append(header, copies.node, rows);
    // A field that has been left may have made a copy or a style of its own.
    editor.addEventListener('change', () => copies.refresh());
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
    // A quiet helper: five quick taps on the heading show or hide it.
    const modelForAll = iconButton('⇉', 'Модель открытого стиля поставить всем стилям', controls, () => {
        const model = readPreset(current()?.preset).settings.model;
        const label = (rootSettings.imageProvider === 'naistera' ? NAISTERA_MODELS : NOVELAI_MODELS)[model] || model;
        if (!confirm('Поставить модель «' + label + '» ' + (novelai.styles.length ? 'всем стилям (' + novelai.styles.length + ') и рисованию без стиля' : 'рисованию без стиля') + '?\n\nТеги, негатив и остальные настройки стилей не изменятся.')) return;
        rootSettings.novelai = novelai;
        const changed = setModelForAllStyles(rootSettings, model);
        novelai = rootSettings.novelai; persist();
        editorStatus.textContent = 'Модель «' + label + '» стоит у всех стилей.';
        toastr.success('Модель «' + label + '» стоит у всех стилей. Изменено: ' + changed + '.', 'SP Imagen');
    });
    const showModelForAll = () => { modelForAll.hidden = rootSettings.modelForAllStyles !== true || rootSettings.imageProvider === 'universal'; };
    showModelForAll();
    let taps = 0, lastTap = 0;
    heading.addEventListener('click', event => {
        taps = event.timeStamp - lastTap < 700 ? taps + 1 : 1; lastTap = event.timeStamp;
        if (taps < 5) return;
        taps = 0; rootSettings.modelForAllStyles = rootSettings.modelForAllStyles !== true; saveSettings(); showModelForAll();
        toastr.info(rootSettings.modelForAllStyles !== true ? 'Кнопка ⇉ спрятана.' : modelForAll.hidden ? 'Кнопка ⇉ включена. Она появится, когда рисует NovelAI или NAISTERA.' : 'Кнопка ⇉ включена: модель открытого стиля ставится всем.', 'SP Imagen');
    });
    const pictures = mountStylePictures({ layout, rows, controls, before: promptGrid.parentElement }, { ...stylePictureFiles, styles: () => novelai.styles, current, tiles: on => { if (on !== undefined) { rootSettings.styleTiles = on; saveSettings(); } return rootSettings.styleTiles === true; },
        change: (id, path) => {
            novelai = rootSettings.novelai;
            const free = setStylePicture(novelai.styles, id, path);
            if (!free) return false;
            persist(); pictures.paint(); void stylePictureFiles.drop(free);
            if (!layout.isConnected) stylesChangedOutside(); // saved after this window was closed
            return true;
        } });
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
        for (const style of favoritesFirst(novelai.styles)) {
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
                const star = iconButton('', 'Избранный стиль', row, event => {
                    event.stopPropagation();
                    const on = toggleFavorite(novelai.styles, id); if (on === null) return;
                    const before = new Map([...rows.children].map(node => [node, node.getBoundingClientRect()]));
                    persist(); renderList(); star.focus({ preventScroll: true });
                    // The editor under this line may be open at another style, so the name is said.
                    const named = '«' + novelai.styles.find(item => item.id === id).name + '»';
                    editorStatus.textContent = named + (on ? ' в избранных: теперь первый во всех списках.' : ' больше не в избранных и стоит на своём месте.');
                    // The rows slide to their new places: otherwise the style would simply vanish from under the finger.
                    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                    // Only those that are seen: a long list has hundreds. Tiles go sideways too.
                    const box = rows.getBoundingClientRect(), seen = rect => rect.bottom > box.top && rect.top < box.bottom, now = [...before].map(([node, was]) => [node, was, node.getBoundingClientRect()]);
                    for (const [node, was, is] of now) {
                        const x = was.left - is.left, y = was.top - is.top;
                        if ((x || y) && (seen(was) || seen(is))) node.animate([{ translate: x + 'px ' + y + 'px' }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.2,0,0,1)' });
                    }
                });
                star.innerHTML = STAR; star.classList.add('spi-star');
                iconButton('⧉', 'Дублировать', row, event => {
                    event.stopPropagation();
                    const source = novelai.styles.find(item => item.id === id); if (!source) return;
                    const copy = { ...clone(source), id: `spi-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: `${source.name} — копия` };
                    delete copy.favorite;
                    novelai.styles.push(copy); selectedId = copy.id; persist(); renderList(); syncEditor(); revealSelected();
                });
                const remove = iconButton('', 'Удалить', row, event => {
                    event.stopPropagation();
                    const source = novelai.styles.find(item => item.id === id); if (!source || !confirm(`Удалить стиль «${source.name}»?`)) return;
                    const before = novelai.styles;
                    novelai.styles = novelai.styles.filter(item => item.id !== id);
                    void stylePictureFiles.drop(freedStylePictures(before, novelai.styles));
                    if (novelai.activeStyleId === id) novelai.activeStyleId = '';
                    if (selectedId === id) selectedId = favoritesFirst(novelai.styles)[0]?.id || '';
                    persist(); renderList(); syncEditor();
                });
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                for (const [key, val] of Object.entries({viewBox:'0 0 24 24',width:'17',height:'17',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,val);
                const path = document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d','M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'); svg.append(path); remove.append(svg);
            }
            paintStar(row.querySelector('.spi-star'), style);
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
        syncListState(); pictures.paint(); copies.refresh(); rows.scrollTop = scrollTop;
    };
    const saveEditor = () => {
        const style = current(); if (!style) return;
        style.name = name.value.trim() || style.name; style.value = value.value.trim(); persist();
        editorStatus.textContent = 'Сохранено автоматически.';
        const row = [...library.querySelectorAll('.spi-style-row')].find(node => node.dataset.styleId === style.id);
        if (!row) renderList(); else { const summary=row.querySelector('.spi-style-summary'); summary.title=style.name; summary.setAttribute('aria-label',style.name); row.querySelector('strong').textContent = style.name; row.querySelector('small').textContent = style.value || 'Пустой стиль'; pictures.paint(); }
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
    if (wanted !== undefined) revealSelected();
    layout.addEventListener('spi-styles-changed', () => {
        novelai = rootSettings.novelai;
        if (selectedId && !current()) selectedId = novelai.activeStyleId || favoritesFirst(novelai.styles)[0]?.id || '';
        editorStyleId = undefined; renderList(); syncEditor();
    });
    return closed;
}

// Every SP Imagen window that is folded into the corner; the last one is the newest.
const unfoldButtons = selector => [...document.querySelectorAll(selector)];
const FOLDED_LIBRARY = '#sp-imagen-review-overlay[data-minimized="true"] > [data-dialog="library"] .ness-minimize';
const FOLDED_WINDOWS = '#sp-imagen-review-overlay[data-minimized="true"] .ness-minimize, .spi-overlay.spi-collapsed:not(.spi-parked) .spi-minimize';

async function openLibrary() {
    const folded = unfoldButtons(FOLDED_LIBRARY).at(-1);
    if (folded) { folded.click(); return; }
    migratePreviousChatData();
    return (await getLibraryRuntime()).openLibraryEditor();
}


// Photo wardrobe. The worn outfit lives in the chat, the outfits live in the extension settings.
const CLOSET_PROMPT_KEY='sp_imagen_wardrobe',PLACE_PROMPT_KEY='sp_imagen_place_note';
let closetLibraryCache={raw:'',data:{}};
function closetLibrary(){
    const raw=libraryStore.raw;
    if(raw!==closetLibraryCache.raw)closetLibraryCache={raw,data:raw?JSON.parse(raw):{}};
    return closetLibraryCache.data;
}
/** Whose wardrobe is open follows the version of the library that is chosen in the chat. */
const closetCards=()=>({raw:closetLibrary(),pins:readLibraryPins(context())});
const closetPeople=what=>everybody({...what,cards:closetCards()});
function presentPeople(st=context()){
    const face=avatar=>avatar&&avatar!=='none'?'/thumbnail?type=avatar&file='+encodeURIComponent(avatar):'';
    const people=[];
    if(st.chatId){
        const group=st.groupId?(st.groups||[]).find(item=>item.id===st.groupId):null;
        const characters=group?(st.characters||[]).filter(item=>(group.members||[]).includes(item.avatar)):[st.characters?.[st.characterId]];
        for(const item of characters)if(item?.name)people.push({name:item.name,role:'character',icon:face(item.avatar)});
    }
    const persona=document.querySelector('#user_avatar_block .avatar-container.selected')?.dataset?.avatarId;
    if(st.name1)people.push({name:st.name1,role:'persona',icon:persona?'/thumbnail?type=persona&file='+encodeURIComponent(persona):''});
    return people;
}
function dressedNow({library=closetLibrary(),scene='',everyone=false,bare=false,chat=context().chat,until}={}){
    const closet=closetNow();
    if(!closet.outfits.length&&!closet.looks.length)return [];
    const vars=context().chatMetadata?.variables;
    return dressedPeople({closet,scene,everyone,bare,story:{chat,until,follow:followedBy(closet.options)==='marker',face:closet.options.trackFace?null:false,paint:vars?.[FACE_KEY]},worn:vars?.[WORN_KEY],
        people:closetPeople({library,present:presentPeople(),outfits:[...closet.outfits,...closet.looks]})});
}
/** The same people with the words the artist gets: every Russian phrase has one stored translation. */
const inEnglish=dressed=>dressed.map(row=>({...row,pieces:englishPieces(row.pieces,closetNow().words)}));
/** The short words for make-up and nails and the words for the back of clothes and hair: the director copies the detailed ones, the framing decides which are used. */
const closetPaint=()=>{
    const told=rows=>rows.flatMap(row=>englishPieces(row.pieces,closet.words)),closet=closetNow();
    // Two people in the same dress: the one whose back is described comes last and wins.
    return paintWords([...told([...closet.outfits,...closet.looks.map(look=>({pieces:look.pieces.map(worded)}))]),...told(dressedNow({everyone:true})).sort((a,b)=>(typeof a.back==='string')-(typeof b.back==='string'))]);
};
/** The hairstyle a person of the library has on in this chat. */
const hairOf=id=>inEnglish(dressedNow({everyone:true}).filter(row=>(row.person.card||row.person.key)===id)).flatMap(row=>row.pieces.filter(piece=>piece.slot==='hair'));
/** Before a picture: translate what has no translation yet. Usually there is nothing to do and no request. */
let translating=Promise.resolve();
const translateCloset=(who,signal)=>translateDressed(()=>dressedNow(who),signal);
function translateDressed(dressed,signal){
    // One at a time: two pictures started together must not get two different translations.
    translating=translating.catch(()=>{}).then(async()=>{
        signal?.throwIfAborted();
        const texts=untranslated(dressed(),settings().closet.words);
        if(!texts.length)return;
        await wardrobe.translate(texts,signal);
    });
    return untilStopped(translating,signal);
}
/** Clothes for one finished prompt. What is worn in the chat stays as it is. */
const promptWardrobe={
    people:()=>closetPeople({library:closetLibrary(),present:presentPeople(),outfits:settings().closet.outfits}),
    list:async({name,id})=>{await libraryStore.refresh().catch(()=>{});return outfitChoices({closet:settings().closet,people:promptWardrobe.people(),name,id});},
    async dress({outfitId,kind,...rest},signal){
        await translateDressed(()=>settings().closet.outfits.filter(outfit=>outfit.id===outfitId).map(outfit=>paintOutfit(outfit,null,settings().closet.looks)),signal);
        return clothesFor({...rest,outfitId,closet:settings().closet,people:promptWardrobe.people(),fit:fitsClothesToFrame(settings()),single:baseKindFor(settings(),kind)==='snapshot'});
    },
};
let closetLog=true;
function refreshClosetNote(type){
    try{
        const st=context(),{options,shelves}=closetNow();
        // Service requests of other extensions and "write for me" must not be asked for a hidden line.
        if(typeof type==='string')closetLog=!['quiet','impersonate'].includes(type);
        const log=followedBy(options)==='marker';
        // The reply that is about to be replaced must not tell its own future.
        const replaced=['swipe','regenerate'].includes(type)&&st.chat?.length&&!st.chat.at(-1).is_user;
        const chat=replaced?st.chat.slice(0,-1):st.chat||[];
        const scene=chat.slice(-4).map(message=>message.name+' '+withoutPictures(stripWear(message.mes))).join(' ');
        const note=options.tellModel&&st.chatId?closetNote(dressedNow({bare:log,chat,scene}),{log:log&&closetLog,face:options.trackFace,shelves}):'';
        // Position 1 is "in chat". Two messages deep, so that the latest post stays the freshest text.
        st.setExtensionPrompt?.(CLOSET_PROMPT_KEY,note,1,2,false,0);
        refreshPlaceNote(chat);
    }catch(error){console.warn('[SP Imagen] wardrobe note:',error);}
}
/** Where the characters are, for the reply that is about to be written. */
function refreshPlaceNote(chat){
    try{context().setExtensionPrompt?.(PLACE_PROMPT_KEY,places.note({chat,log:closetLog}),1,2,false,0);}
    catch(error){console.warn('[SP Imagen] place note:',error);}
}
/** Under the post where someone changed clothes, until the user has decided what to wear. */
function paintClothesChanges(){
    try{
        const changes=context().chatId?dressedNow({everyone:true}).filter(row=>row.change):[];
        paintChanges(changes,{
            onPick:person=>wardrobe.open({person:person.key}),
            onCreate:person=>wardrobe.open({person:person.key,create:true}),
            onKeep:person=>wardrobe.keep(person),
        });
    }catch(error){console.warn('[SP Imagen] clothes in the chat:',error);}
}
/** Under the post where the characters have come to a place nobody has kept yet. */
function paintNewPlaces(){
    try{paintPlaces(context().chatId?places.offers():[],places.offerActs);}
    catch(error){console.warn('[SP Imagen] new place in the chat:',error);}
}
function refreshCloset(){refreshClosetNote();paintClothesChanges();paintNewPlaces();places.wallpaper();}
// Dates of the messages as they were at the last event: after a deletion they tell what has gone.
let chatSeen={id:'',dates:[]};
function followClothes({deleted=false}={}){
    if(!initialized)return;
    const st=context(),chat=st.chat||[];
    if(st.chatId&&st.chatMetadata){const raw=closetLibrary();moveWornToVersions(st.chatMetadata.variables??={},readLibraryPins(st),card=>Object.keys((raw.personas?.[card]||raw.characters?.[card])?.versions||{}),closetNow().favourites);}
    if(chat.length||deleted)for(const key of [WORN_KEY,FACE_KEY])settleAnchors(st.chatMetadata?.variables?.[key],chat,deleted&&chatSeen.id===st.chatId?chatSeen.dates:null);
    chatSeen={id:st.chatId,dates:chatDates(chat)};
    refreshCloset();wardrobe.update();
}
/** A stopped swipe goes back silently and redraws the post, the buttons under it must return. */
function repaintAfterReply(){
    let left=25;
    const look=()=>{if(document.body.dataset.swiping&&left-->0)setTimeout(look,200);else if(initialized)followClothes();};
    setTimeout(look,300);
}
// Pictures for image models that can look at a photo. Off by default, see the wardrobe settings.
function referenceTarget(){
    const state=settings();
    if(state.imageProvider!=='universal')return {provider:state.imageProvider,kind:'',limit:0,known:false,model:''};
    return {provider:'universal',...universalReferences(state.universalApi)};
}
/** The Tavern's own small picture for a name without an icon. Two cards with one name: no picture. */
function tavernFace(name,role){
    try{
        return withPortrait({name:String(name||''),aliases:[],role,inLibrary:false,icon:''}).portrait
            .replace(/^\/characters\//,'/thumbnail?type=avatar&file=').replace(/^\/User Avatars\//,'/thumbnail?type=persona&file=');
    }catch{return '';}
}
/** The card or persona picture is larger than the library icon; the icon is the reserve. */
function withPortrait(person){
    const st=context(),names=new Set([person.name,...person.aliases].flatMap(characterNameKeys));
    const same=name=>characterNameKeys(name).some(key=>names.has(key));
    const cards=(st.characters||[]).filter(item=>item?.avatar&&item.avatar!=='none'&&same(item.name)).map(item=>'/characters/'+encodeURIComponent(item.avatar));
    const personas=Object.entries(st.powerUserSettings?.personas||{}).filter(([,name])=>same(name)).map(([file])=>'/User Avatars/'+encodeURIComponent(file));
    const found=person.role==='persona'&&personas.length?personas:cards.length?cards:personas;
    // Several cards with one name: nobody knows which face is right.
    const big=found.length===1?found[0]:'';
    return {...person,portrait:person.shown?'/'+person.photo:big||(person.inLibrary?person.icon:'')};
}
async function loadReferences(config,pictured,signal){
    const {closet}=settings(),target=referenceTarget();
    if(!target.kind)return null;
    const names=pictured||picturedNames(config.prompt);
    // The place is not a person: its picture goes by its own switch.
    const place=config.spImagenPlace?.id?places.sample(config.spImagenPlace.id):null;
    if(!names.length&&!place)return null;
    // The version pinned in this chat has its own photo.
    const library=closetLibrary(),faces=closet.options.sendPortraits||JSON.stringify(library).includes('"libraryPhotoShown":true');
    if(!closet.options.sendPhotos&&!faces&&!place)return null;
    const people=faces?closetPeople({library:resolveLibraryForChat(library,readLibraryPins(context())).data,present:presentPeople(),outfits:closet.outfits}).map(withPortrait):[];
    const english=id=>{const outfit=closet.outfits.find(item=>item.id===id);return outfit?{...outfit,pieces:englishPieces(paintOutfit(outfit,null,closet.looks).pieces,closet.words)}:null;};
    // Somebody seen from behind needs the photo of that side.
    const looks=swapLooks(config.spImagenLooks,config.spImagenAreas,english).map(look=>look.behind||shownFromBehind(config.prompt,[look.name,...(look.names||[])],english(look.outfit)?.pieces||[],baseKindFor(settings(),config.kind)==='snapshot',viewOfPerson(config.spImagenAreas,[look.name,...(look.names||[])]))?{...look,behind:true}:look);
    const plan=planReferences({looks,outfits:closet.outfits,people,pictured:names,options:closet.options,limit:target.limit,place});
    const ready=[],lost=[];
    for(const item of plan){
        try{
            const response=await fetch(item.source,{credentials:'same-origin',signal});
            if(!response.ok)throw Error('HTTP '+response.status);
            ready.push({item,image:await shrinkPhoto(await response.blob())});
        }catch(error){
            if(signal?.aborted)throw error;
            lost.push((item.kind==='place'?'место ':item.kind==='portrait'?'портрет ':'одежда ')+item.name);
        }
    }
    if(lost.length)toastr.warning('Не открылось фото-образец: '+lost.join(', ')+'. Рисую без него, по описанию.','SP Imagen');
    return ready.length?{images:ready.map(row=>row.image),instruction:referenceInstruction(ready.map(row=>row.item))}:null;
}
async function storeLibraryPhoto(image){
    const match=String(image).match(/^data:image\/jpeg;base64,([a-z\d+/=]+)$/i);
    if(!match)throw Error('Не удалось подготовить фото.');
    const path=ownedPhotoPath(await saveBase64AsFile(match[1],PEOPLE_FOLDER,'face_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),'jpeg'));
    if(!path)throw Error('Таверна вернула неизвестный путь к файлу.');
    return path;
}
const dropLibraryPhotos=async paths=>{for(const path of paths)try{await dropClosetImage(path);}catch(error){console.warn('SP Imagen: a photo file was not deleted',error);}};
const libraryPhotoFormat=()=>settings().imageProvider==='universal'?'prose':'tags';
/** One request to the model that looks at photos in the wardrobe. */
async function describeLibraryPhoto(source,{hint='',signal}={}){
    let imageDataUrl;
    try{
        const response=await fetch(/^data:/.test(source)?source:'/'+ownedPhotoPath(source),{credentials:'same-origin',signal});
        if(!response.ok)throw Error('HTTP '+response.status);
        imageDataUrl=await shrinkPhoto(await response.blob(),896);
    }catch(error){if(signal?.aborted)throw error;throw Error('Файл фото не открылся. Выбери фото заново.');}
    const state=settings();
    return await describePerson({imageDataUrl,hint,signal,prompt:resolveCodePrompt(state.codePrompts,'appearance_photo'),vision:state.closet.vision,textApi:state.textApi,context:context()});
}
async function dropClosetImage(source){
    const path=ownedClosetPath(source)||ownedPhotoPath(source)||ownedStylePicture(source);
    if(!path)return;
    const response=await fetch('/api/images/delete',{method:'POST',credentials:'same-origin',redirect:'error',headers:getRequestHeaders(),body:JSON.stringify({path})});
    if(!response.ok&&response.status!==404)throw Error('HTTP '+response.status);
}
// Every picture from outside may be cut first; the switch is in the settings of the wardrobe.
const cropPhotos=createCropper({shell,enabled:()=>settings().closet?.options?.cropPhotos!==false});
const stylePictureFiles={
    crop:cropPhotos,
    prepare:blob=>shrinkPhoto(blob),
    store:async image=>{
        const match=String(image).match(/^data:image\/jpeg;base64,([a-z\d+/=]+)$/i);
        if(!match)throw Error('Не удалось подготовить картинку.');
        const path=ownedStylePicture(await saveBase64AsFile(match[1],STYLES_FOLDER,'look_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),'jpeg'));
        if(!path)throw Error('Таверна вернула неизвестный путь к файлу.');
        return path;
    },
    drop:dropLibraryPhotos,
    failed:text=>toastr.error(text,'SP Imagen'),
    chat:()=>chatPictures(context().chat),
    zoom:(node,list,start)=>{const set=pictureSet(list,list[start].src),now=set.items[set.start];bigPicture(node,now.src,now.label,set);},
};
const styleCopies=createStyleCopies({
    shell,settings,dropFiles:stylePictureFiles.drop,
    labels:{provider:{novelai:'NovelAI',naistera:'NAISTERA',universal:'Универсальный API'},model:{...NAISTERA_MODELS,...NOVELAI_MODELS},mode:{anime:'Anime',furry:'Furry'},resolution:{small:'Small',normal:'Normal',big:'Big'},aspectPolicy:ASPECT_POLICIES,sampler:NOVELAI_SAMPLERS,qualityPreset:QUALITY_PRESETS,ucPreset:UC_PRESETS,complexity:{none:'не задано',low:'Low',medium:'Medium',high:'High',ultra:'Ultra'}},
    saved:()=>{const state=settings();state.novelai=normalizeNovelAISettings(state.novelai);saveSettings();stylesChangedOutside();},
    zoom:(node,id)=>{const {list,start}=bigStylePictures(settings().novelai.styles,id);if(list.length)stylePictureFiles.zoom(node,list,start);},
});
const toasts=createToasts({theme:node=>applyNessTheme(node,loadNessTheme()||activeNessThemeForEditor())});
// Any picture on the whole screen, with zoom: the same view as under the posts.
const bigPicture=(...view)=>mediaSlots?.viewImage?.(...view);
/** What miniatures of the dressing table may be drawn with, and whether a picture costs anything. */
function pictureSources({style=STYLE_NOW,model='',value='',negative=''}={}){
    const chat=settings(),state=stateWithPin(chat,{style,value,negative}),{provider,settings:now}=resolveGenerationPreset(state,{}),novel=provider==='novelai',used=novel&&Object.hasOwn(NOVELAI_MODELS,model)?model:now.model;
    const active=activeStyle(chat.novelai),said=provider==='universal'?'':resolveGenerationPreset(chat,{}).settings.negativePrompt||'';
    return {provider,styles:favoritesFirst(chat.novelai.styles).map(({id,name,picture,favorite})=>({id,name,picture,favorite})),
        // The style of the chat, the words this pin is drawn with, and whether the artist reads a negative prompt at all.
        now:active?{name:active.name,value:active.value,picture:active.picture,negative:said}:null,value:style===OWN_STYLE?value:activeStyle(state.novelai)?.value||'',negative:style===OWN_STYLE?negative:provider==='universal'?'':now.negativePrompt||'',deaf:novel&&used===MEDIUM_MODEL,
        models:novel?Object.entries(NOVELAI_MODELS).map(([id,name])=>({id,name})):[],
        model:used,modelName:NOVELAI_MODELS[used]||'',proxy:novel&&now.proxyOn===true,free:novel&&!now.proxyOn&&now.neverSpendAnlas!==false,limited:novel&&!now.proxyOn&&String(used).startsWith('nai-diffusion-5-')};
}
const wardrobe=createWardrobe({
    shell,theme:dialog=>applyNessTheme(dialog,loadNessTheme()||activeNessThemeForEditor()),
    getState:settings,getCloset:closetNow,saveState:saveSettings,getContext:context,presentPeople,faceOf:tavernFace,portraitOf:person=>withPortrait(person).portrait||person.icon,openLibrary,
    readLibrary:async()=>{const raw=await libraryStore.refresh();return raw?activeLibraryForChat(JSON.parse(raw),context(),message=>toastr.warning(message,'SP Imagen')):{};},
    drawImage:async(prompt,signal,{negative='',mini=null,...look},onStep,ratio='2:3')=>(await generateImage({prompt:settings().imageProvider==='universal'?withoutWeights(prompt):prompt,aspect_ratio:ratio,kind:'snapshot',spImagenLooks:[look],...(negative?{spImagenNegative:negative}:{}),...(mini?{spImagenMini:mini}:{})},{signal,pictured:[look.name],onStep})).src,
    pictureSources,referenceTarget,openConnection:()=>openNovelAISettings({back:true,tab:'universal'}),
    storeImage:async source=>{
        const match=String(source).match(/^data:image\/jpeg;base64,([a-z\d+/=]+)$/i);
        if(!match)throw Error('Не удалось подготовить картинку.');
        return await saveBase64AsFile(match[1],CLOSET_FOLDER,'wear_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),'jpeg');
    },
    dropImage:dropClosetImage,cropPhotos,
    approveOrigin:(endpoint,approved)=>{
        const origin=directTextOrigin(endpoint);
        if(origin!==approved&&!window.confirm('Этот сервер получит твой ключ, фото одежды и фото персонажей, которые ты попросишь описать.\n\nАдрес: '+origin+'\n\nРазрешить передачу только этому серверу?'))throw Error('Подключение не разрешено.');
        return origin;
    },
    listProfiles:()=>listSillyTavernProfiles(context()),
    onWornChange:refreshCloset,
    openMover:options=>mover.open(options),
    toast:message=>toasts.show(message),viewImage:bigPicture,
    scenery:{list:()=>places.scenery.list(),take:id=>places.scenery.take(id)},
    cards:closetCards,
    pinVersion:async(card,version)=>{const raw=closetLibrary();await saveLibraryPin(context(),context,card,version,raw.personas?.[card]||raw.characters?.[card]);refreshCloset();},
});
const places=createPlaces({
    shell,theme:dialog=>applyNessTheme(dialog,loadNessTheme()||activeNessThemeForEditor()),
    getState:settings,saveState:saveSettings,getContext:context,viewImage:bigPicture,
    storeImage:async source=>await saveBase64AsFile(source.split(',')[1],CLOSET_FOLDER,'wear_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),'jpeg'),
    dropImage:dropClosetImage,cropPhotos,
    prompt:()=>resolveCodePrompt(settings().codePrompts,'scene_place'),choosePrompt:()=>resolveCodePrompt(settings().codePrompts,'place_choice'),picturePrompt:()=>resolveCodePrompt(settings().codePrompts,'place_picture'),
    toast:message=>toasts.show(message),styleLine:parent=>wardrobe.styleLine(parent,'places'),changed:()=>{if(initialized)paintNewPlaces();},
    wall:createWall({document,onTurn:()=>{if(initialized)places.wallpaper();}}),
    // The same switch and the same model as for the photos of the wardrobe.
    looksAtOnce:()=>{const state=settings();return state.closet.options.autoDescribe&&canDescribe(state.closet.vision,state.textApi);},
    look:async(photo,words,signal)=>{
        const response=await fetch(photo,{credentials:'same-origin',signal});
        if(!response.ok)throw Error('Файл картинки не открылся. Выбери её заново.');
        const state=settings();
        return await describePlace({imageDataUrl:await shrinkPhoto(await response.blob()),...words,signal,prompt:resolveCodePrompt(state.codePrompts,'place_photo'),vision:state.closet.vision,textApi:state.textApi,context:context()});
    },
    // `square` keeps the shape asked for here: a profile that is always vertical has no say.
    // `like`: the place as it looks already, for an artist who takes pictures.
    drawPlace:async(prompt,negative,signal,{ratio='3:2',like=''}={})=>{const state=settings();const config={prompt:state.imageProvider==='universal'?withoutWeights(prompt):prompt,aspect_ratio:ratio,kind:'snapshot',spImagenLooks:[],...(like?{spImagenPlace:{id:like}}:{}),spImagenMini:{...miniPin(state.closet,'places'),square:true},...(negative?{spImagenNegative:negative}:{})};return (await generateImage(config,{signal,pictured:[]})).src;},
    artist:()=>{const state=settings();return {takes:state.imageProvider==='universal'&&Boolean(universalReferences(state.universalApi).kind),name:state.imageProvider==='universal'?state.universalApi.model||'свой сервис':state.imageProvider==='novelai'?'NovelAI':'NAISTERA'};},
});
// A background chosen in SillyTavern lies under the picture of the place: without a word it would look as if the press did nothing.
document.addEventListener('click',event=>{
    const tile=event.target.closest?.('#Backgrounds .bg_example');
    if(!tile||event.target.closest('.jg-menu,.mobile-only-menu-toggle')||!initialized)return;
    const name=places.onWall();
    if(name)toasts.show({kind:'success',title:'Фон выбран',lines:['Сейчас его закрывает картинка места «'+name+'». Выключить: SP Imagen → Места → «Ставить картинку места на обои Таверны».'],key:'place-wall'});
});
// The Studio: a picture outside any chat. Its pictures lie with the wardrobe and go into its copy.
const storeStudioFile=async source=>{
    let value=String(source||'');
    if(!/^data:/i.test(value)){const response=await fetch(value,{credentials:'same-origin'});if(!response.ok)throw Error('Картинка не сохранилась: HTTP '+response.status);const blob=await response.blob();value=await new Promise((done,fail)=>{const reader=new FileReader();reader.onload=()=>done(String(reader.result));reader.onerror=()=>fail(reader.error);reader.readAsDataURL(blob);});}
    const match=value.match(/^data:image\/(png|jpe?g|webp);base64,([a-z\d+/=]+)$/i);
    if(!match)throw Error('Не удалось сохранить картинку.');
    return await saveBase64AsFile(match[2],CLOSET_FOLDER,'wear_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),/^png$/i.test(match[1])?'png':/^webp$/i.test(match[1])?'webp':'jpeg');
};
const studio=createStudio({
    shell,theme:dialog=>applyNessTheme(dialog,loadNessTheme()||activeNessThemeForEditor()),
    getState:settings,saveState:saveSettings,getContext:context,viewImage:bigPicture,cropPhotos,dropImage:dropClosetImage,
    storeImage:storeStudioFile,storeWork:storeStudioFile,
    readLibrary:async()=>{const raw=await libraryStore.refresh();return raw?JSON.parse(raw):{};},
    closet:()=>settings().closet,
    // The words of an outfit as a prompt takes them: with its make-up, translated where it is still Russian.
    // `off`: the pieces taken off in the studio. Every piece of clothing off is a bare hero, as in the pictures of the chat, unless `bare` is false (a young hero).
    outfitWords:async(id,signal,{off=[],bare=true}={})=>{
        const gone=new Set(off),find=()=>settings().closet.outfits.find(item=>item.id===id),whole=()=>{const outfit=find();return outfit?paintOutfit(outfit,null,settings().closet.looks):null;};
        const painted=()=>{const outfit=whole();return outfit&&{...outfit,pieces:outfit.pieces.filter(piece=>!gone.has(piece.id))};};
        if(!find())return null;
        await translateDressed(()=>[painted()].filter(Boolean),signal);
        const outfit=find();
        if(!outfit)return null;
        const all=whole().pieces,left=painted().pieces,words=englishPieces(left,settings().closet.words),said=wornText({...outfit,partial:false},words);
        if(bare&&stripped(all,left))return['no clothing',said].filter(Boolean).join(', ');
        // A half outfit gets a plain other half. Not when the player took a top or a bottom off: that half stays as she left it.
        return all.some(piece=>gone.has(piece.id)&&['top','bottom','full'].includes(piece.slot))?said:wornText(outfit,words);
    },
    // The pieces of an outfit the studio shows: its own and the make-up from the dressing table, as the wardrobe shows them.
    outfitPieces:id=>{const outfit=settings().closet.outfits.find(item=>item.id===id);return outfit?paintOutfit(outfit,null,settings().closet.looks).pieces:[];},
    generate:(config,options)=>generateImage(config,options),
    preview:config=>previewRequest(config),
    editPrompt:key=>openAllCodePrompts({open:key}),
    // The clothes of a studio picture become an outfit. The picture goes with it as a copy: deleting one does not take the other.
    hangOutfit:async({owner='',ownerName='',words='',src=''})=>{
        const text=String(words||'').trim();if(!text)return null;
        if(onlySkin(text))return {skin:true};
        const closet=ensureCloset(settings());
        const pieces=roughPieces(text),list=pieces.length?pieces:[{slot:'acc',text,label:text}],same=JSON.stringify(list.map(piece=>piece.text));
        const twin=closet.outfits.find(outfit=>(outfit.owner||'')===owner&&JSON.stringify(outfit.pieces.map(piece=>piece.text))===same);
        if(twin)return {twin};
        if(closet.outfits.length>=MAX_OUTFITS)throw Error('В гардеробе уже '+MAX_OUTFITS+' нарядов: удали лишние.');
        const picture=owner&&src?await storeStudioFile(src).catch(error=>{console.warn('[SP Imagen] studio outfit picture:',error);return '';}):'';
        const outfit=normalizeOutfit({id:closetId(),owner,ownerName,name:nameOfPieces(list)||'Из студии',pieces:list,partial:looksPartial('other',list),createdAt:Date.now(),...(picture?{tryOns:{[owner]:picture},cover:'tryon'}:{})});
        ensureCloset(settings()).outfits.push(outfit);
        saveSettings();refreshCloset();
        return {outfit};
    },
    openWardrobe:person=>void wardrobe.open(person?{person}:{}),
    keepPlace:async({name,about,src})=>{
        const response=await fetch(src,{credentials:'same-origin'});
        if(!response.ok)throw Error('Файла картинки больше нет.');
        return await places.take({name,about,blob:await response.blob()});
    },
    openPlace:id=>void places.open({card:id}),
    // The backdrop of a studio picture goes to a collection of the wardrobe, or to a new common one.
    keepBackdrop:({id='',text='',english='',name=''})=>{
        const item=takeBackdrop(ensureCloset(settings()),{id,text,english,name});
        saveSettings();refreshCloset();
        return {id:item.id,name:item.name,owner:item.owner||''};
    },
});
// "Переезд в SP": what other picture extensions of this SillyTavern have saved.
const importStyle=style=>{
    const {negative='',...rest}=style;
    // A service without a separate negative field reads the wish from the style itself.
    return !negative||settings().imageProvider!=='universal'?style:{...rest,value:(style.value?style.value.replace(/[.\s]+$/,'')+'. ':'')+'Avoid: '+negative};
};
const mover=createMover({
    viewImage:bigPicture,
    shell,theme:dialog=>applyNessTheme(dialog,loadNessTheme()||activeNessThemeForEditor()),
    getState:settings,saveState:saveSettings,getContext:context,wardrobe:wardrobe.moving,
    library:{
        peek:closetLibrary,
        open:async()=>{
            const {utilities}=await getLibraryRuntime();
            await libraryStore.refresh();
            return {data:utilities.loadMasterLibrary(),raw:utilities.masterLibraryRaw()};
        },
        // Cards that are not moved are written back exactly as they were.
        save:async(data,raw)=>{await (await getLibraryRuntime()).utilities.saveMasterLibrary(data,raw,{preserveUserFields:true});refreshCloset();},
        newId:(prefix,taken)=>{let id;do{id=prefix+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);}while(taken.has(id));return id;},
    },
    photos:{prepare:async blob=>await shrinkPhoto(blob),store:storeLibraryPhoto,drop:dropLibraryPhotos,describe:describeLibraryPhoto,format:libraryPhotoFormat},
    places:{list:places.list,take:places.take,takesPictures:()=>places.artist().takes},
    styles:{
        list:()=>settings().novelai.styles,compose:importStyle,
        // A picture out of another extension, kept like any other picture of a style.
        picture:async(id,blob)=>{
            const path=await stylePictureFiles.store(await stylePictureFiles.prepare(blob)),free=setStylePicture(settings().novelai.styles,id,path);
            if(!free){void stylePictureFiles.drop([path]);throw Error('Такого стиля уже нет.');}
            saveSettings();stylesChangedOutside();void stylePictureFiles.drop(free);
        },
        // `can`: a service of the player's own has no field for it. `deaf`: the model takes the text and does not look at it.
        negatives:()=>{
            const state=settings();
            return favoritesFirst(state.novelai.styles).map(style=>{
                const {provider,settings:own}=style.preset||presetFromSettings(state);
                return {id:style.id,name:style.name,picture:style.picture,favorite:style.favorite,negative:String(own?.negativePrompt||''),can:provider!=='universal',deaf:provider==='novelai'?own?.model===MEDIUM_MODEL:own?.model==='novelai-v5-medium'};
            });
        },
        /** Returns what stood there: the same call with it brings everything back. */
        setNegatives:changes=>{
            const state=settings(),before=[];
            for(const {id,negative} of changes){
                const style=state.novelai.styles.find(item=>item.id===id),preset=style&&(style.preset||presetFromSettings(state));
                if(!style||preset.provider==='universal')continue;
                before.push({id,negative:String(preset.settings?.negativePrompt||'')});
                style.preset={...preset,settings:{...preset.settings,negativePrompt:negative}};
            }
            saveSettings();stylesChangedOutside();
            return before;
        },
        add:styles=>{
            const ids=[];
            const state=settings(),{provider}=resolveGenerationPreset(state);
            for(const style of styles){
                const own=String(state[provider]?.negativePrompt||'').trim();
                const preset=presetFromSettings(state,provider,style.negative&&provider!=='universal'?{negativePrompt:[own,style.negative].filter(Boolean).join(', ')}:{});
                ids.push(`spi-style-${Date.now()}-${Math.random().toString(36).slice(2,8)}`);
                state.novelai.styles.push({id:ids.at(-1),name:style.name,value:style.value,preset});
            }
            saveSettings();stylesChangedOutside();
            return ids;
        },
    },
});

const pictures=createPictureGallery({
    shell,slots:()=>mediaSlots,notify:(kind,message)=>toastr[kind](message,'SP Imagen'),
    onChange:()=>activeHub?.refresh?.(),
    jump:async item=>{
        activeHub?.close?.();
        await context().executeSlashCommandsWithOptions?.('/chat-jump '+item.index);
        // The Tavern scrolls smoothly to the top of the post, the picture itself is lower.
        await new Promise(resolve=>setTimeout(resolve,700));
        await mediaSlots?.revealPicture?.(item);
    },
});

const PICTURE_POSTS=10; // on a slow phone 50 posts with pictures open more than twice as long
const PICTURE_POSTS_LABEL='Показывать картинки под последними постами';
const CLEAN_FILES_LABEL='Стирать файлы картинок вместе с постом';
function setCleanPostFiles(on){
    const state=settings();
    state.cleanPostFiles=on;state.cleanPostFilesAsked=true;saveSettings();
    // From this moment the pictures of the open chat are remembered.
    mediaSlots?.refresh?.();
}
/** One line for the menu: what is switched on. */
function quickSummary(){
    const {oneRequest,auto}=settings().quick;
    const own=auto.mode==='off'?'':(auto.mode==='draw'?'рисует сам после ответа':'готовит промпт сам после ответа')+(auto.scene==='reply'?', без отдельного запроса':'');
    return own?own[0].toUpperCase()+own.slice(1):oneRequest?'Один запрос по кнопке ✧':'Выключен: картинки только по кнопке ✧';
}
/** Saved at once, like every switch in the menu. */
function openQuickMode(){
    const {dialog}=shell('SP Imagen · Быстрый режим','spi-connection-window spi-quick',{back:true});
    const change=edit=>{edit(settings().quick);settings();saveSettings();refresh();};
    const part=(title,text)=>{const node=document.createElement('section');node.className='spq-part';const h=document.createElement('h3');h.textContent=title;const p=document.createElement('p');p.textContent=text;node.append(h,p);dialog.append(node);return node;};

    const one=part('Один запрос на картинку','Обычно композицию подбирает отдельный запрос, а сцену пишет режиссёр вторым. Здесь режиссёр делает и то и другое сразу. Внешность, одежду и сборку промпта по-прежнему делает код.');
    const track=document.createElement('div');track.className='spq-track';track.setAttribute('aria-hidden','true');
    for(const [name,cls] of [['Композиция','spq-text'],['Сцена','spq-text'],['Картинка','spq-picture']]){const chip=document.createElement('span');chip.className=cls;chip.textContent=name;track.append(chip);}
    const count=document.createElement('p');count.className='spq-count';count.setAttribute('role','status');
    one.append(track,count);
    const single=input('','checkbox');formField(one,'Один запрос и для кнопки ✧',single,'Окно «Подготовка» откроется без ожидания, композицию режиссёр выберет вместе со сценой. SFW или NSFW и открытые области он тоже определит сам, если не выбрать их в окне.');
    single.addEventListener('change',()=>change(quick=>{quick.oneRequest=single.checked;}));
    const people=input('','checkbox');formField(one,'Режиссёр сам решает, кто в кадре',people,'Он прочитает посты, найдёт всех, кто там есть, и NPC тоже, и покажет столько людей, сколько нужно сцене. Отдельный запрос за NPC не нужен. Если выключить, в кадре будут только те, кого отметишь в «Подготовке». Для одной картинки это меняется прямо там.');
    people.addEventListener('change',()=>change(quick=>{quick.openCast=people.checked;}));

    const after=part('Сразу после ответа','Картинка начинается сама, как только модель дописала ответ. Окна не открываются, писать дальше можно не дожидаясь.');
    const mode=select({off:'Выключено',ask:'Готовить промпт',draw:'Рисовать сразу'},'off');
    const cards=choiceCards(mode,[
        {value:'off',title:'Выключено',text:'Только по кнопке ✧ под постом',glyph:'hide'},
        {value:'ask',title:'Готовить промпт',text:'Промпт ждёт под постом, картинка по твоей кнопке',glyph:'director'},
        {value:'draw',title:'Рисовать сразу',text:'Картинка сама появляется в посте',glyph:'frame'},
    ],'Что делать после ответа');
    const price=document.createElement('p');price.className='spq-price';price.setAttribute('role','status');
    const grid=document.createElement('div');grid.className='spi-form-grid spq-grid';
    const who=select({apart:'Режиссёр',reply:'Вместе с ответом'},'apart');
    const whoCards=choiceCards(who,[
        {value:'apart',title:'Режиссёр отдельно',text:'Ответ готов, и по нему уходит ещё один запрос. Модель можно выбрать свою',glyph:'director'},
        {value:'reply',title:'Вместе с ответом',text:'Модель чата дописывает сцену в том же ответе. Второго запроса нет',glyph:'story_page'},
    ],'Кто пишет сцену');
    who.addEventListener('change',()=>change(quick=>{quick.auto.scene=who.value;}));
    const whoNote=document.createElement('p');whoNote.className='spq-more';whoNote.textContent='Сцена спрятана в конце ответа, в посте её не видно. Ответ станет длиннее примерно на тысячу токенов: проверь длину ответа в настройках Таверны, иначе сцена оборвётся. Не пришла или оборвалась: на карточке будет кнопка «Дописать сцену отдельно», сам второй запрос не уйдёт.';
    const whoBox=document.createElement('div');whoBox.className='spq-who';whoBox.append(whoCards.root,whoNote);
    after.append(cards.root,whoBox,price,grid);
    mode.addEventListener('change',()=>change(quick=>{quick.auto.mode=mode.value;}));
    const when=formField(grid,'Когда начинать',select({every:'По счёту ответов',word:'По словам в ответе'},'every'));
    when.addEventListener('change',()=>change(quick=>{quick.auto.when=when.value;}));
    const every=input('1','number');every.min='1';every.step='1';every.inputMode='numeric';
    formField(grid,'Через сколько ответов',every,'1 означает после каждого. Счёт идёт от прошлой автоматической картинки этого чата.');
    every.addEventListener('change',()=>change(quick=>{quick.auto.every=Number(every.value);}));
    const words=document.createElement('textarea');words.rows=2;words.placeholder='обнял, фото, дракон';
    formField(grid,'Слова через запятую',words,'Хватит любого из них. Часть слова тоже подходит: «обня» найдёт и «обнял», и «обняла».');
    words.addEventListener('input',()=>change(quick=>{quick.auto.words=words.value;}));
    const formats=generationFormats(settings(),{visibleOnly:true});
    const kind=formField(grid,'Профиль картинки',select(Object.fromEntries(formats.map(item=>[item.id,item.name])),''));
    kind.closest('.spi-field')?.classList.add('spq-wide');
    kind.addEventListener('change',()=>change(quick=>{quick.auto.kind=kind.value;}));
    const swipes=input('','checkbox');formField(grid,'И на новых свайпах',swipes,'Каждый новый вариант ответа получит свою картинку. «Регенерировать» удаляет прежний ответ вместе с картинкой, поэтому там картинка будет и без этой галочки.');
    swipes.addEventListener('change',()=>change(quick=>{quick.auto.swipes=swipes.checked;}));
    const npcs=input('','checkbox');formField(grid,'Разрешить NPC',npcs,'Люди, которых нет в библиотеке, попадут в кадр, если по постам они там. Если выключить, в кадре будут только герои библиотеки, чьё имя есть в постах, а ответ с кем-то ещё отклонится.');
    npcs.addEventListener('change',()=>change(quick=>{quick.auto.npcs=npcs.checked;}));
    const row=control=>control.closest('.spi-field');
    function refresh(){
        const {oneRequest,openCast,auto}=settings().quick;
        single.checked=oneRequest;people.checked=openCast;row(people).hidden=!oneRequest;track.dataset.one=String(oneRequest);
        count.textContent=oneRequest?'Кнопка ✧: 1 запрос к текстовой модели и 1 картинка':'Кнопка ✧: 2 запроса к текстовой модели и 1 картинка';
        mode.value=auto.mode;cards.sync();who.value=auto.scene;whoCards.sync();whoBox.hidden=auto.mode==='off';whoNote.hidden=auto.scene!=='reply';price.textContent=describeAuto(auto,{group:Boolean(context().groupId)});
        grid.hidden=auto.mode==='off';when.value=auto.when;
        if(document.activeElement!==every)every.value=String(auto.every);
        if(document.activeElement!==words)words.value=auto.words;
        row(every).hidden=auto.when!=='every';row(words).hidden=auto.when!=='word';
        const line=document.querySelector('[data-spi-action="quick"] .spi-hub-copy small');if(line)line.textContent=quickSummary();
        kind.value=autoKind();swipes.checked=auto.swipes;npcs.checked=auto.npcs;
    }
    every.addEventListener('blur',refresh);
    refresh();
}
/** The chosen profile, or the first visible one when it was deleted or hidden. */
function autoKind(){
    const formats=generationFormats(settings(),{visibleOnly:true}),chosen=settings().quick.auto.kind;
    return formats.some(item=>item.id===chosen)?chosen:formats[0]?.id||'';
}
const autoDraw=createAutoDraw({
    settings:()=>settings().quick.auto,getContext:context,
    isTyping:()=>Boolean(document.body.dataset.generating||document.body.dataset.swiping),
    isBusy:async chat=>(await getRuntime()).isBusy(chat),
    textOf:async message=>(await getRuntime()).utilities.getVisibleRpText(message),
    draw:async request=>{
        const kind=autoKind();
        if(!kind)throw Error('Нет ни одного видимого профиля картинки. Включи его в «Профилях».');
        // Asked together with the reply: what came with it, or the reason why nothing did.
        const came=replyScene.take(request.message);
        if(!came&&settings().quick.auto.scene!=='reply')return await (await getRuntime()).generateAt({...request,kind,includeText:true});
        const reason=came?.error?'Сцену не удалось попросить вместе с ответом: '+String(came.error?.message||came.error).replace(/[.\s]+$/u,'')+'.':came?'':'Этот ответ начали писать раньше, чем включили сцену вместе с ответом.';
        return await (await getRuntime()).generateAt({...request,kind:came?.kind||kind,includeText:true,scene:{reason,castIds:came?.castIds||[],ratio:came?.ratio||'',...(came?.scene||{})}});
    },
    // The progress card has already told what went wrong.
    onError:error=>console.warn('[SP Imagen] picture after a reply:',error),
});
const SCENE_PROMPT_KEY='sp_imagen_reply_scene';
/** The scene of the picture written by the chat model at the end of its reply. */
let replyShown=null;
const replyScene=createReplyScene({
    settings:()=>settings().quick.auto,getContext:context,
    prepare:async({type,chat})=>{
        const kind=autoKind();
        if(!kind)throw Error('нет ни одного видимого профиля картинки');
        const replaced=['swipe','regenerate'].includes(type)&&!chat.at(-1)?.is_user;
        const result=await askForScene({getExtension:()=>extensionApi,getMediaSlots:()=>mediaSlots,libraryStore},{kind,npcs:settings().quick.auto.npcs,skipLast:replaced});
        return {...result,kind};
    },
    // The task stands four messages deep, so that the story stays closest to the reply; one line at the very end reminds of it.
    setPrompt:(task,reminder)=>{const st=context();st.setExtensionPrompt?.(SCENE_PROMPT_KEY,task,1,4,false,0);st.setExtensionPrompt?.(SCENE_PROMPT_KEY+'_end',reminder,1,0,false,0);},
    watch:what=>{
        const shown=document.querySelector('.spi-scene-coming');
        if(!what){shown?.remove();replyShown?.observer.disconnect();replyShown=null;return;}
        const block=[...document.querySelectorAll('#chat .mes')].at(-1)?.querySelector('.mes_block'),words=block?.querySelector('.mes_text');
        // Called before the text is painted: nobody sees the hidden part.
        if(words&&replyShown?.words!==words){
            replyShown?.observer.disconnect();
            const observer=new MutationObserver(()=>trimShown(words));observer.observe(words,{childList:true,subtree:true,characterData:true});replyShown={words,observer};
        }
        if(shown||what!=='scene')return;
        if(block){
            // The row brings its own styles, so it lives in a shadow root here as well.
            const host=document.createElement('div'),style=document.createElement('style');host.className='spi-scene-coming';host.setAttribute('role','status');
            style.textContent=ROW_CSS+'@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important}}';
            host.attachShadow({mode:'open'}).append(style,waitingRow(document,{kind:'pen',text:'Ответ готов, дописывается сцена для картинки'}));block.append(host);
        }
    },
    redraw:(index,message)=>context().updateMessageBlock?.(index,message),
    onError:error=>console.warn('[SP Imagen] scene with the reply:',error),
});
let sceneTidy=null;
/** Once SillyTavern is quiet: while it writes, the scene is still on its way. */
function tidySceneLater(){
    clearTimeout(sceneTidy);
    sceneTidy=setTimeout(()=>{
        // A post drawn anew under the typing hand would lose what has been typed.
        if(document.body.dataset.generating||document.body.dataset.swiping||document.getElementById('curEditTextarea')){tidySceneLater();return;}
        if(!replyScene.tidy())return;
        // SillyTavern silently gives up a save that waits for another one: the hidden scene would stay in the file.
        const st=context(),{chat,chatId}=st;
        void sendChat(()=>st.saveChat?.(),()=>context().chat===chat&&context().chatId===chatId).catch(error=>console.warn('[SP Imagen] scene with the reply:',error));
    },600);
}
function addPictureFilesSwitch(body){
    const section=hubMenuGroup(body,'Картинки');
    const posts=input(settings().picturePosts??'','number');posts.min='1';posts.step='1';posts.inputMode='numeric';posts.placeholder='Под всеми';
    formField(section,PICTURE_POSTS_LABEL,posts,'Сколько последних постов показывают картинки и кнопку ✧. Обычно 10. Чем больше, тем дольше открывается чат, на телефоне особенно. Пустое поле значит «под всеми». Сами картинки не пропадают: все они в окне «Все картинки чата».');
    posts.closest('.spi-field').dataset.spiPicturePosts='';
    posts.addEventListener('change',()=>{
        const text=posts.value.trim(),count=Number(text);
        // A number field gives an empty text for letters too: that is not a wish to see everything.
        if(posts.validity?.badInput||text&&!(Number.isInteger(count)&&count>0)){posts.value=settings().picturePosts??'';toastr.warning('Нужно целое число больше нуля или пустое поле.','SP Imagen');return;}
        settings().picturePosts=text?count:null;saveSettings();mediaSlots?.refresh?.();
    });
    const toggle=input('','checkbox');toggle.checked=settings().cleanPostFiles===true;
    formField(section,CLEAN_FILES_LABEL,toggle,'Удаляешь пост или свайп, и файлы его картинок стираются навсегда. Если картинка есть ещё и в ветке этого чата, файл останется.');
    toggle.closest('.spi-field').dataset.spiCleanFiles='';
    toggle.addEventListener('change',()=>setCleanPostFiles(toggle.checked));
}
const diet=createChatDiet({
    shell,getContext:context,settings,save:saveSettings,
    isWorking:chat=>runtime?.isWorking?.(chat)===true,
    notify:(kind,message)=>toastr[kind](message,'SP Imagen'),
    onCleaned:()=>mediaSlots?.refresh?.(),
});
// The whole extension in one file, and back. SillyTavern keeps the settings of SP Imagen in three places, all of them are here.
const SCENE_SETTINGS_KEY='sp_ness_user_settings_v1';
const fullCopy=createFullCopy({
    shell,notify:(kind,message)=>toastr[kind](message,'SP Imagen'),
    here:{
        version:SP_IMAGEN_BUNDLE_VERSION,
        read:async()=>{
            const {global}=themeSettingsLocation(),data=clone(settings());
            const theme={mode:global[NESS_THEME_MODE_KEY]??null,value:global[NESS_CUSTOM_THEME_KEY]??null},scene=global[SCENE_SETTINGS_KEY]??null;
            let library='',trouble='';
            try{library=await libraryStore.refresh();}catch(error){trouble=String(error?.message||error);}
            return {settings:data,library,trouble,theme,scene};
        },
        write:values=>{
            const {global}=themeSettingsLocation(),put=(key,value)=>{if(value===null||value===undefined)delete global[key];else global[key]=value;};
            context().extensionSettings[EXTENSION_KEY]=clone(values.settings);settings();
            if('theme' in values){put(NESS_THEME_MODE_KEY,values.theme?.mode);put(NESS_CUSTOM_THEME_KEY,values.theme?.value);}
            if('scene' in values)put(SCENE_SETTINGS_KEY,values.scene);
        },
        saveLibrary:async raw=>{
            const {global}=themeSettingsLocation(),before=libraryStore.raw;
            await libraryStore.restore(raw);
            if(before&&before!==raw)global[MASTER_BACKUP_KEY]=before;
            global[MASTER_LIBRARY_KEY]=raw;
        },
        // SillyTavern swallows its own failure to save, so the file is asked whether the mark has reached it.
        save:async()=>{
            // Asked for only here: a SillyTavern without this function must not lose the whole extension.
            const mark=closetId(),{saveSettings:saveTavernSettings=()=>context().saveSettingsDebounced?.()}=await import('../../../../script.js');
            for(let tries=0;tries<3;tries++){
                if(tries)await new Promise(resolve=>setTimeout(resolve,1000*tries));
                context().extensionSettings[EXTENSION_KEY].savedMark=mark;
                try{
                    await saveTavernSettings();
                    const response=await fetch('/api/settings/get',{method:'POST',credentials:'same-origin',cache:'no-store',headers:getRequestHeaders(),body:'{}'});
                    if(response.ok&&JSON.parse((await response.json()).settings)?.extension_settings?.[EXTENSION_KEY]?.savedMark===mark)return true;
                }catch(error){console.warn('[SP Imagen] full copy:',error);}
            }
            return false;
        },
        keepBefore:async text=>{await userFiles.write(BEFORE_FILE,text);if(await userFiles.read(BEFORE_FILE)!==text)throw Error('Не удалось сохранить нынешнее состояние, поэтому ничего не изменилось. Попробуй ещё раз.');},
        readBefore:()=>userFiles.read(BEFORE_FILE),
        profiles:async()=>{try{return (await listSillyTavernProfiles(context())).map(profile=>String(profile.id));}catch{return null;}},
        storePicture:(data,folder,name,ending)=>saveBase64AsFile(data,folder,name,ending),
        // The chat itself is not touched, so it may be closed or empty.
        blocked:()=>wardrobe.busy()?'В гардеробе ещё идёт работа с фото. Дождись её или останови.':blockedReason({chatId:'any',chat:[{}]},{working:runtime?.isWorking?.(context().chat)===true}),
        made:value=>{settings().copyMadeAt=value;saveSettings();},
        madeAt:()=>settings().copyMadeAt,
    },
});
const SCENES_KEPT_LABEL='Хранить собранные посты у последних картинок';
function addChatDiet(body,openChild){
    const section=hubMenuGroup(body,'Очистка');
    hubMenuAction(section,{id:'diet',title:'Очистить чат от лишнего',description:'Сколько весит чат и что из него можно убрать',icon:'diet'},()=>void openChild(()=>diet.open()));
    const scenes=input(settings().scenesKept??'','number');scenes.min='0';scenes.step='1';scenes.inputMode='numeric';scenes.placeholder='У всех';
    formField(section,SCENES_KEPT_LABEL,scenes,'К каждой картинке записывается текст истории, который читал режиссёр, и чат от этого быстро тяжелеет. Обычно он хранится у трёх последних постов с картинками. Пустое поле значит «у всех». Картинки, промпты и ответы режиссёра остаются в любом случае.');
    scenes.closest('.spi-field').dataset.spiScenesKept='';
    scenes.addEventListener('change',()=>{
        const text=scenes.value.trim(),count=Number(text);
        if(scenes.validity?.badInput||text&&!(Number.isInteger(count)&&count>=0)){scenes.value=settings().scenesKept??'';toastr.warning('Нужно целое число или пустое поле.','SP Imagen');return;}
        settings().scenesKept=text?count:null;saveSettings();
    });
}
/** Shown once in a lifetime, after the first picture deleted together with its file. */
function offerPictureCleanup(){
    const state=settings();
    if(state.cleanPostFilesAsked||state.cleanPostFiles)return;
    state.cleanPostFilesAsked=true;saveSettings();
    setTimeout(()=>{
        // The big picture lies above every window.
        mediaSlots?.closeImage?.();
        const {dialog,close}=shell('SP Imagen · Стирать файлы вместе с постом?','spi-offer');
        const text=line=>{const node=document.createElement('p');node.textContent=line;dialog.append(node);return node;};
        text('Картинка удалена вместе с файлом. Но если удалить целый пост, файлы его картинок останутся в папке Таверны и будут занимать место. SP Imagen может стирать их сам.');
        text('Стёртое не вернуть. Но если картинка есть ещё и в ветке этого чата, файл останется.');
        const actions=document.createElement('div');actions.className='spi-dialog-actions';dialog.append(actions);
        const yes=button('Да, стирать',actions,()=>{setCleanPostFiles(true);close();toastr.success('Включено. Поменять можно в настройках SP Imagen.','SP Imagen');},true);
        button('Нет, оставлять',actions,()=>close());
        const where=text('Передумать можно в любой момент: меню SP Imagen → Настройки → «'+CLEAN_FILES_LABEL+'».');where.className='spi-offer-where';
        yes.focus();
    },350);
}

/** What the main menu shows: only things that are already set or saved, nothing is requested. */
function studioState() {
    const root=settings(),st=context(),text=root.textApi||{},nai=root.novelai||{};
    const direct=text.mode==='direct';
    let profile=null;
    if(!direct&&text.profileId)try{profile=st.ConnectionManagerRequestService?.getProfile?.(text.profileId);}catch{}
    const directorReady=direct?Boolean(text.endpoint&&text.apiKey&&text.model):Boolean(text.profileId);
    const provider=root.imageProvider,own=root.universalApi||{};
    const artistReady=provider==='universal'?Boolean(own.endpoint&&own.apiKey&&own.model):provider==='naistera'?Boolean(root.naistera?.apiKey):Boolean(novelAIKey(nai)&&(!nai.proxyOn||nai.proxyEndpoint));
    const artist=provider==='universal'?(own.model||'Свой сервис'):provider==='naistera'?'NAISTERA':'NovelAI';
    const style=activeStyle(nai)?.name;
    const formats=generationFormats(root,{visibleOnly:true}).map(item=>({kind:item.builtIn?item.baseKind:'custom',name:item.name})),names=new Map(generationFormats(root).map(item=>[item.id,item.name]));
    const shots=[],chat=st.chat||[];
    for(let index=chat.length-1;index>=0&&shots.length<5;index--){
        for(const [kind,slot] of Object.entries(chat[index]?.extra?.ness_media_slots_v2||{})){
            const shown=slot?.versions?.[slot.selected],src=shown?.src;
            if(shots.length<5&&isLocalGalleryImage(src,location.origin))shots.push({src,aspect:shown.config?.aspect_ratio||'',label:(names.get(kind)||PROFILE_KINDS[kind]||'Картинка')+' · пост '+(index+1)});
        }
    }
    let library={},wear=[],made=[];
    try{library=closetLibrary();}catch{}
    try{
        const rows=dressedNow({everyone:true}).filter(item=>item.person.active!==false);
        // Make-up over the clothes of the chat has no outfit of its own.
        wear=rows.filter(item=>item.outfit.id);made=rows.map(item=>({name:item.person.name,looks:[...new Set(item.pieces.map(piece=>piece.look).filter(Boolean))].map(id=>root.closet.looks.find(look=>look.id===id)?.name).filter(Boolean)})).filter(item=>item.looks.length);
    }catch{}
    const known=Object.keys(library?.characters||{}).length+Object.keys(library?.personas||{}).length;
    const here=presentPeople(st),count=root.closet?.outfits?.length||0;
    return {
        shots,formats,people:here,move:mover.offer(),
        allText:pictures.count()>1?'Все картинки чата: '+pictures.count():shots.length?'Все картинки чата':'',
        styleText:style?'Сейчас: '+style:nai.styles?.length?'Сейчас без стиля. Готовых: '+nai.styles.length:'Манера рисунка для всех картинок',
        libraryText:known?'Внешность записана: '+known:'Запиши внешность, чтобы лица не менялись',
        // The dressing table is a tab of the wardrobe: what is on the face is told here too.
        wearText:wear.length||made.length?[...new Set([...wear.map(item=>item.person.name),...made.map(item=>item.name)])].slice(0,2).map(name=>name+': '+[wear.find(item=>item.person.name===name)?.outfit.name,...(made.find(item=>item.name===name)?.looks||[])].filter(Boolean).join(', ')).join(' · '):count?'Вещей: '+count+', сейчас ни на ком':'Добавь одежду по фото',
        // The same picture as on the hanger, not always the photo.
        wearPictures:wear.map(item=>{const outfit=root.closet.outfits.find(one=>one.id===item.outfit.id);return outfit&&outfitPicture(outfit,item.person);}).filter(Boolean),
        stages:[
            {id:'scene',glyph:'scene',title:'Сцена',value:'Что читать из чата',ready:true,hint:'Сколько постов читать и откуда брать одежду'},
            {id:'director',glyph:'director',title:'Режиссёр',value:directorReady?(direct?text.model:profile?.name||'Профиль Таверны'):'Подключить',ready:directorReady,hint:'Текстовая модель: читает сцену и описывает кадр'},
            {id:'artist',glyph:'artist',title:'Художник',value:artistReady?artist:'Подключить '+(provider==='universal'?'свой сервис':artist),ready:artistReady,hint:'Сервис, который рисует картинку, и его стиль'},
        ],
    };
}
/** What the first picture still needs. Returns true when the window is shown instead of starting. `go` starts again. */
function setupNeeded({library=false,go=null}={}){
    const look=()=>{
        const {stages}=studioState(),ready=id=>stages.find(stage=>stage.id===id)?.ready===true;
        return [
            {title:'Режиссёр',note:'Текстовая модель. Она читает сцену и пишет промпт',ready:ready('director'),open:()=>openTextApiSettings()},
            {title:'Художник',note:'Сервис, который рисует: NovelAI, NAISTERA или свой',ready:ready('artist'),open:()=>openNovelAISettings()},
            {title:'Библиотека',note:'Внешность героя, чтобы лицо не менялось',ready:!library||Boolean(libraryStore.raw),open:async()=>{
                // The library is not one of the stacked windows: without this the keys would go to the one behind it.
                overlay.inert=true;
                try{await openLibrary();}finally{overlay.inert=false;}
            }},
        ];
    };
    // A broken saved value must not stand between the player and the picture: then the usual messages do their work.
    try{if(look().every(item=>item.ready))return false;}catch(error){console.warn('[SP Imagen] setup check:',error);return false;}
    const {overlay,dialog,close}=shell('SP Imagen · Что ещё нужно','spi-setup');
    const intro=document.createElement('p'),list=document.createElement('div'),actions=document.createElement('div');
    list.className='spi-setup-list';actions.className='spi-dialog-actions';dialog.append(intro,list,actions);
    const draw=()=>{
        const items=look(),left=items.filter(item=>!item.ready).length;
        intro.textContent=left?'Для первой картинки нужны три вещи. Осталось: '+left+'. Нажми на то, что ещё не готово.':'Всё готово, можно рисовать.';
        list.replaceChildren(...items.map(item=>{
            const row=document.createElement('button'),mark=document.createElement('span'),words=document.createElement('span'),title=document.createElement('strong'),note=document.createElement('small');
            row.type='button';row.className='spi-setup-row';row.dataset.ready=String(item.ready);mark.className='spi-setup-mark';mark.textContent=item.ready?'✓':'!';
            title.textContent=item.title;note.textContent=item.ready?'Готово':item.note;words.append(title,note);row.append(mark,words);
            row.addEventListener('click',async()=>{try{await item.open();}catch(error){toastr.error(String(error?.message||error),'SP Imagen');}if(dialog.isConnected)draw();});
            return row;
        }));
        actions.replaceChildren();
        button('Закрыть',actions,()=>close());
        if(!left&&go)button('Создать картинку',actions,()=>{close();void Promise.resolve(go()).catch(error=>{if(!error?.told)toastr.error(String(error?.message||error),'SP Imagen');});},true);
    };
    draw();return true;
}
const studioSeen=new WeakMap();
function decorateHub(body,page,openChild){
    let state;
    // The menu itself must open even when some saved value is broken.
    try{state=studioState();}catch(error){console.warn('SP Imagen: menu details are unavailable',error);return;}
    const sign=page+JSON.stringify(state);
    if(studioSeen.get(body)===sign)return;
    studioSeen.set(body,sign);
    paintStudio(body,page,state,{
        view:(anchor,shot)=>pictures.view(anchor,shot.src),
        all:()=>void openChild(()=>pictures.open({back:true})),
        move:part=>void openChild(()=>mover.open({part})),
        forget:()=>{mover.forget();decorateHub(body,page,openChild);},
        go:id=>id==='scene'?void openChild(()=>getRuntime().then(api=>api.openSettings())):id==='director'?void openTextApiSettings({back:true}):void openNovelAISettings({back:true}),
    });
}

const HUB_ICONS = Object.freeze({
    quick:'<path d="M13.5 2.5 5 13.5h6l-1.500 8L18.500 10h-6z"/>',
    places: '<path d="M3 20.5V5.500M21 20.500V5.500M3 5.500c5 1.600 13 1.600 18 0"/><path d="M6 17.500l4-5 3 3.200 2-2 3 3.800z"/><circle cx="15.300" cy="10.300" r="1.300"/>',
    wardrobe: '<path d="M10 5.2a2.2 2.2 0 1 1 3.3 1.9c-.9.5-1.3 1-1.3 1.9v.8"/><path d="M12 9.8 2.6 17c-.8.7-.4 2 .7 2h17.4c1.1 0 1.5-1.3.7-2z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="8"/>',
    styles: '<path d="M19.500 3.500c-4 1.700-8.200 5.300-10 9l2.500 2.500c3.700-1.800 6.800-6.700 7.500-11.500z"/><path d="M8.300 13.600c-2.400 0-3.300 1.600-3.500 3.200-.1 1.200-.7 2.200-1.800 2.900 4 1.200 8.200.2 8.200-3.400"/>',
    profiles: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    library: '<path d="M4 4h5v16H4zm5 0h5v16H9zm5 1 4-1 4 15-4 1zM4 8h5m0 0h5"/>',
    prompts: '<path d="M6 3h9l5 5v13H6zM15 3v6h5M9 13h8m-8 4h6"/>',
    last: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    generation: '<path d="M4 5.5h16v10.5h-9L6.5 20v-4H4z"/><path d="M8 9.2h8M8 12.3h5"/>',
    text: '<path d="M4 9.5h16V20H4zM4 9.5 5 5.2l15-1.7.4 3.4z"/><path d="M9 4.8 11 8.8M14.2 4.2l2 4"/>',
    novelai: '<path d="M12 3.5c-5 0-8.5 3.6-8.5 8.2 0 4.8 3.8 8.8 8.3 8.8 1.4 0 2.1-.9 2.1-1.9 0-1.4-1.2-1.7-1.2-2.8 0-.9.7-1.5 1.8-1.5h2.2c2.300 0 3.800-1.600 3.800-3.900 0-4-3.700-6.900-8.500-6.900z"/><path d="M7.600 11.500h.01M10 7.900h.01M14.300 7.900h.01"/>',
    move: '<path d="M4 13.500V19a1.500 1.500 0 0 0 1.500 1.500h13A1.500 1.500 0 0 0 20 19v-5.500"/><path d="M12 3.500v11M7.500 10.200l4.500 4.500 4.500-4.500"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    copy: '<path d="M5.500 8.500h13A1.500 1.500 0 0 1 20 10v8.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500V10a1.500 1.500 0 0 1 1.500-1.500z"/><path d="M9 8.500V6a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 6v2.500M8 8.500V20M16 8.500V20"/>',
    diet: '<path d="M14.500 3.500 11 10.500M7.500 9.800l7.200 3.600c.8 2.600-.2 5.300-1.700 7.100L4 16.600c1.700-1.700 2.800-4 3.500-6.800z"/><path d="m8.200 18.400 1.300-2.700M18 6.500h3M17 10h3.500"/>',
    guide: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01"/>',
    studio: '<path d="M4 4.5h16v10H4zM12 2.5v2M8 14.5 5.5 21.5M16 14.5l2.5 7M12 14.5v4"/><path d="m12 6.8.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"/>',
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
        // The studio stands aside for a folded window of its own: open that one.
        const folded = activeHub.parked() && unfoldButtons(FOLDED_WINDOWS).at(-1);
        if (folded) { folded.click(); return activeHub.close; }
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
        heading.textContent = currentPage === 'home' ? 'SP Imagen' : 'Настройки';
        if (currentPage === 'home') {
            const main=hubMenuGroup(body,'Творческая студия',true);
            const prompts=hubMenuAction(main,{id:'prompts',title:'Профили',description:'Форматы картинок',icon:'profiles',featured:true,fresh:hasNew()},()=>void openPromptCenter({backToHub:true}));
            prompts.dataset.spiPrompts='';
            hubMenuAction(main,{id:'styles',title:'Стили',description:'Манера рисунка',icon:'styles',featured:true},()=>void openNovelAISettings({back:true,tab:'styles'}));
            hubMenuAction(main,{id:'library',title:'Библиотека',description:'Внешность персонажей',icon:'library',featured:true},()=>void openRuntimeChild(openLibrary));
            hubMenuAction(main,{id:'wardrobe',title:'Гардероб',description:'Одежда, мейк, причёски',icon:'wardrobe',featured:true},()=>void openRuntimeChild(()=>wardrobe.open()));
            hubMenuAction(main,{id:'places',title:'Места',description:places.line(),icon:'places',featured:true},()=>void openRuntimeChild(()=>places.open()));
            hubMenuAction(main,{id:'studio',title:'Студия',description:studio.line(),icon:'studio',featured:true},()=>void openRuntimeChild(()=>studio.open()));
            const tools=hubMenuGroup(body,'Управление');
            hubMenuAction(tools,{id:'settings',title:'Настройки',description:'Модели и генерация',icon:'settings'},()=>render('settings'));
            hubMenuAction(tools,{id:'all-prompts',title:'Все промпты',description:'Системные инструкции',icon:'prompts'},openAllCodePrompts);
            hubMenuAction(tools,{id:'last-prompt',title:'Последний промпт',description:'Просмотр результата режиссёра',icon:'last'},openLastPrompt);
        } else if(currentPage==='connect'){
            heading.textContent='Телефон';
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
            hubMenuAction(tools,{id:'generation',title:'Сцена · что читать',description:'Сколько постов читать, откуда одежда и реплики',icon:'generation'},()=>void openRuntimeChild(()=>getRuntime().then(api=>api.openSettings())));
            hubMenuAction(tools,{id:'text-api',title:'Режиссёр · текстовая модель',description:'Подключение режиссёра',icon:'text'},()=>void openTextApiSettings({back:true}));
            hubMenuAction(tools,{id:'quick',title:'Быстрый режим',description:quickSummary(),icon:'quick'},()=>openQuickMode());
            hubMenuAction(tools,{id:'novelai',title:'Художник · кто рисует',description:'Художник и стили',icon:'novelai'},()=>void openNovelAISettings({back:true}));
            hubMenuAction(tools,{id:'move',title:'Перенести из других расширений',description:'Наряды, персонажи, места и стили',icon:'move'},()=>void openRuntimeChild(()=>mover.open()));
            hubMenuAction(tools,{id:'copy',title:'Скачать копию',description:'Вся SP Imagen одним файлом. Здесь же восстановить',icon:'copy'},()=>void openRuntimeChild(()=>fullCopy.open()));
            hubMenuAction(tools,{id:'connect',title:'Подключить телефон',description:'Кошка-телефон и Ness Fork',icon:'phone'},()=>render('connect'));
            addPictureFilesSwitch(body);
            addChatDiet(body,openRuntimeChild);
        }
        const quick=document.createElement('button');
        quick.type='button';quick.className='spi-guide-link spi-hub-guide';
        quick.append(hubIcon('guide'),document.createTextNode('Быстрый гайд'));
        quick.title='Короткая экскурсия: быстрый старт или любой раздел на выбор';
        quick.addEventListener('click',()=>void launchQuickGuide());
        body.append(quick);
        decorateHub(body,currentPage,openRuntimeChild);
        body.querySelector('button')?.focus();
    };
    const { overlay, dialog, close, heading, backButton, setCollapsed } = shell('SP Imagen', 'spi-hub', {
        back: () => render('home'),
        onClose: () => { activeHub = null; document.removeEventListener?.('spi-window-folded', stepAside); },
    });
    // Resolve the current chat palette to opaque colors, including custom SP Imagen colors.
    applyNessTheme(dialog,loadNessTheme()||activeNessThemeForEditor());
    // While every other window is folded, the studio steps aside too: the chat behind them works.
    const parked = () => overlay.classList.contains('spi-parked');
    const park = value => {
        if (parked() === value) return;
        overlay.classList.toggle('spi-parked', value);
        if (value) expandedDialogs.delete(overlay);
        else if (overlay.isConnected && !overlay.classList.contains('spi-collapsed')) expandedDialogs.add(overlay);
        syncModalBackground();
        layerStyleSwitches();
    };
    function stepAside() {
        if (!overlay.isConnected) return;
        const others = [...document.querySelectorAll('.spi-overlay,#sp-imagen-review-overlay')].filter(node => node !== overlay);
        park(others.length > 0 && others.every(node => node.matches('.spi-collapsed,[data-minimized="true"]')));
    }
    document.addEventListener?.('spi-window-folded', stepAside);
    activeHub = { dialog, close, setCollapsed, render, parked };
    const body = document.createElement('nav');
    body.className = 'spi-hub-menu';
    body.setAttribute('aria-label', 'Разделы SP Imagen');
    dialog.append(body);
    // Settings change in the windows above this one: refresh when they close or the focus comes back.
    activeHub.refresh = afterPress(dialog, () => decorateHub(body, currentPage, openRuntimeChild));
    dialog.addEventListener?.('focusin', activeHub.refresh);
    const openRuntimeChild = async opener => {
        if (overlay.inert) return;
        overlay.inert = true;
        hubChildOpen = true;
        try { await opener(); }
        catch (error) { toastr.error(String(error?.message || error), 'SP Imagen'); }
        finally {
            hubChildOpen = false;
            stepAside();
            // The places may have been switched or chosen anew behind this window.
            const placesLine = body.querySelector('[data-spi-action="places"] .spi-hub-copy small'); if (placesLine) placesLine.textContent = places.line();
            if (overlay.isConnected) { overlay.inert = false; decorateHub(body, currentPage, openRuntimeChild); body.querySelector('button')?.focus(); }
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
        if (view === 'post-star' || document.querySelector('.spi-overlay')) {
            // Leave all editing dialogs using their normal close handlers before touring the chat.
            // The steps after the post open windows again: «Назад» has to close them too.
            for (const overlay of [...document.querySelectorAll('.spi-overlay')].reverse()) {
                overlay.querySelector('.spi-close')?.click();
                if (overlay.isConnected && !overlay.querySelector('.spi-hub')) throw Object.assign(new Error('В открытом окне остались несохранённые изменения. Допиши их и сохрани, потом нажми кнопку ещё раз.'), { stay: true });
            }
            activeHub?.close?.();
        }
        return mediaSlots?.guideStep?.(view) ?? null;
    }
    // The practice buttons under the post belong only to the steps about the post.
    mediaSlots?.endGuideDemo?.();
    const closetTab=()=>{
        // The steps point at the hangers, the mirror or the dressing table: from the other tabs the guide goes to the right one.
        const closet=document.querySelector('.spi-wardrobe:not(.spi-wardrobe-options)');
        const press=key=>{const node=closet?.querySelector('[data-key="'+key+'"]');if(node?.getAttribute('aria-pressed')==='false')node.click();return node;};
        const found=press(view==='wardrobe-table'?'tab-table':'tab-outfits');
        if(found&&view==='wardrobe-table'){press('part-makeup');press('way-looks');}
        return Boolean(found);
    };
    const inCloset=view==='wardrobe'||view==='wardrobe-table';
    if(inCloset&&document.querySelector('.spi-wardrobe:not(.spi-wardrobe-options)')){closetTab();return;}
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
    for (const overlay of otherOverlays.reverse()) {
        overlay.querySelector('.spi-close')?.click();
        if (overlay.isConnected) throw Object.assign(new Error('В открытом окне остались несохранённые изменения. Допиши их и сохрани, потом нажми кнопку ещё раз.'), { stay: true });
    }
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
    else if (view === 'wardrobe') void wardrobe.open().catch(error => console.warn('[SP Imagen] guide wardrobe:',error));
    else if (view === 'wardrobe-table') {
        void wardrobe.open().catch(error => console.warn('[SP Imagen] guide wardrobe:',error));
        // The tabs are drawn when the people have been read.
        for (let n = 0; n < 40 && !closetTab(); n++) await new Promise(resolve => setTimeout(resolve, 50));
    }
    else if (view === 'pictures') pictures.open();
    else if (view === 'text-api') void openTextApiSettings().catch(error => console.warn('[SP Imagen] guide text API:',error));
    else if (view === 'novelai') void openNovelAISettings({tab:'connection'}).catch(error => console.warn('[SP Imagen] guide NovelAI:',error));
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
    return startQuickGuide({ navigate: showGuideSection, steps: makeGuideSteps(hasCharacters), onExit: () => mediaSlots?.endGuideDemo?.(), icon: name => name==='post'?glyph('custom'):name==='pictures'?glyph('frame'):hubIcon(name) });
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
    for (const [value, label] of [['final', 'Итоговый промпт'], ['director', 'Последний ответ режиссёра']]) {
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
    if(personal)return {name:personal.name,prompt:fillPromptMacros(personal.directorPrompt,macro=>context().substituteParams?.(macro)),source:'custom',baseKind:personal.kind,structured:isStructuredDirectorPrompt(personal.directorPrompt)};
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
    const {provider,settings:resolved}=resolveGenerationPreset(settings(),config,{reuseSnapshot,useActiveStyle});
    return Boolean(provider==='novelai'?novelAIKey(resolved):resolved.apiKey);
}

function listImageStyles() {
    return favoritesFirst(settings().novelai.styles).map(style => clone(style));
}

function saveImageStyle({name, value, preset}) {
    const title = String(name || '').trim();
    const description = String(value || '').trim();
    if (!title) throw new Error('Укажи название нового стиля.');
    if (!description) throw new Error('Нельзя сохранить пустой стиль.');
    const state = settings();
    const duplicate = state.novelai.styles.some(style => style.name.toLocaleLowerCase() === title.toLocaleLowerCase());
    if (duplicate) throw new Error('Стиль с таким названием уже есть. Укажи другое название.');
    const style = {id: `spi-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: title, value: description, preset:preset?.settings?presetFromSettings(state,preset.provider,preset.settings):presetFromSettings(state,resolveGenerationPreset(state).provider,resolveGenerationPreset(state).settings)};
    // Never change activeStyleId here: saving a style from a single image must not
    // apply it to the user's other images or chats.
    state.novelai.styles.push(style);
    saveSettings();stylesChangedOutside();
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
    delete style.picture;delete style.favorite;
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

/** What a proxy could not do as asked is told once, not under every picture. */
const toldNotices=new Set();
/** The settings a picture is asked with: the same for drawing and for showing what NovelAI would get. */
function planRequest(config,{reuseSnapshot=false,useActiveStyle=false}={}){
    // Every kind of miniature may have a style and a model of its own; those of the bag are always square.
    const {spImagenMini:mini,spImagenExact:exact,...rest}=config;config=rest;
    const state=mini?stateWithPin(settings(),mini):settings(),pinned=isPinned(state,mini),ownWords=mini?.style===OWN_STYLE;
    const {provider,settings:requestSettings,snapshot}=resolveGenerationPreset(state,config,{reuseSnapshot,useActiveStyle});
    if(mini&&provider==='novelai'&&Object.hasOwn(NOVELAI_MODELS,mini.model))requestSettings.model=mini.model;
    if(ownWords&&provider!=='universal')requestSettings.negativePrompt=String(mini.negative||'').trim();
    // A picture of the wardrobe may add its own words to the negative prompt of the style: the hands of a manicure.
    // They join the common part, before the first «|»: the parts after it belong to characters of a scene.
    if(config.spImagenNegative&&provider!=='universal'){
        const negative=String(requestSettings.negativePrompt||''),cut=negative.search(/\\?\|/u),common=cut<0?negative:negative.slice(0,cut);
        requestSettings.negativePrompt=[common.trim(),config.spImagenNegative].filter(Boolean).join(', ')+(cut<0?'':' '+negative.slice(cut));
    }
    const profileId=config?.kind||config?.spImagenKind||context().chatMetadata?.variables?.sp_imagen_active_kind||'snapshot';
    const profile=profileById(settings(),profileId);
    const style=resolveImageStyle({activeStyle:activeStyle(state.novelai),snapshotStyle:snapshot?.style,useActiveStyle,allowArtStyle:pinned||profile?.parser?.options?.useArtStyle!==false});
    const noNegative=!snapshot&&!ownWords&&profile?.parser?.options?.useNegativePrompt===false;
    // The whole prompt written by the player: it goes out as it is, the style adds nothing (the Studio, «Править целиком»).
    const exactly=provider==='novelai'&&exact&&typeof exact==='object';
    return {config,mini,state,pinned,ownWords,provider,requestSettings:exactly?exactNovelAISettings(requestSettings,exact.negative):requestSettings,snapshot,profileId,profile,
        style:exactly?{id:'',name:'Свой промпт целиком',value:''}:style,noNegative:noNegative&&!exactly,exactly};
}
/** Whether «Text:» of the prompt stays in the common part (the profiles of the director) instead of going to a character. */
function letteringAtBase(config,profileId,reuseSnapshot=false){
    return config.structuredDirector===true || experimentalProfileFor(profileId)?.id.startsWith('custom_test_') || (!reuseSnapshot && !!experimentalProfileFor(profileId));
}
/** What NovelAI would get for this config, with nothing sent. null: the picture does not go to NovelAI. */
function previewRequest(config){
    const plan=planRequest(config);
    if(plan.provider!=='novelai')return null;
    const request=plan.noNegative?{...plan.requestSettings,negativePrompt:'',ucPreset:'none'}:plan.requestSettings;
    return {...previewNovelAI({settings:request,prompt:plan.config.prompt,style:plan.style.value,aspectRatio:plan.config.aspect_ratio||request.novelaiAspectRatio||'2:3',profileId:plan.profileId,baseLettering:letteringAtBase(plan.config,plan.profileId)}),style:plan.style.name||'',exactly:plan.exactly};
}
async function generateImage(config, { reuseSnapshot = false, useActiveStyle = false, signal, pictured = null, onStep } = {}) {
    const plan=planRequest(config,{reuseSnapshot,useActiveStyle});
    const {mini,state,pinned,ownWords,provider,requestSettings,snapshot}=plan;config=plan.config;
    const saved=state.novelai;
    if(provider==='universal'){
        const profileId=config?.kind||config?.spImagenKind||context().chatMetadata?.variables?.sp_imagen_active_kind||'snapshot';
        const profile=profileById(state,profileId);
        const style=resolveImageStyle({activeStyle:activeStyle(saved),snapshotStyle:snapshot?.style,useActiveStyle,allowArtStyle:pinned||profile?.parser?.options?.useArtStyle!==false});
        const references=await loadReferences(config,pictured,signal);
        const result=await generateUniversalImage({settings:state.universalApi,prompt:config.prompt,style:style.value,aspectRatio:config.aspect_ratio||'2:3',references,signal,onStep});
        return {src:result.src,config:{...config,spImagenDirect:{version:1,provider,style:clone(style),settings:{aspectPolicy:requestSettings.aspectPolicy||'legacy'}}}};
    }
    if (!(provider==='novelai'?novelAIKey(requestSettings):requestSettings.apiKey)) throw new Error('Проверь подключение '+(provider==='naistera'?'NAISTERA':'NovelAI')+' в SP Imagen.');
    const profileId = config?.kind || config?.spImagenKind || context().chatMetadata?.variables?.sp_imagen_active_kind || 'snapshot';
    const profile = profileById(settings(),profileId);
    // Fresh generation and repeats using the active style respect the profile lock.
    // Saved drafts and explicit historical snapshots keep their captured canvas.
    const fixedRatio=mini?.square?'style':profileAspectRatio(state,profileId);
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
    // The same style the preview of the Studio shows: both come from planRequest.
    const style = plan.style;
    if(provider==='naistera'){
        if(!snapshot&&!ownWords&&profile?.parser?.options?.useNegativePrompt===false)requestSettings.negativePrompt='';
        const result=await generateNaistera({settings:requestSettings,prompt:config.prompt,style:style.value,aspectRatio:config.aspect_ratio||'2:3',signal,onStep});
        return {src:result.src,config:{...config,spImagenDirect:{version:1,provider,style:clone(style),settings:publicNaisteraSettings(result.settings),generatedSeed:result.seed}}};
    }
    if (plan.noNegative){requestSettings.negativePrompt='';requestSettings.ucPreset='none';}
    const result = await generateNovelAI({
        settings: requestSettings,
        prompt: config.prompt,
        profileId,
        baseLettering: letteringAtBase(config,profileId,reuseSnapshot),
        style: style.value,
        aspectRatio: config.aspect_ratio || requestSettings.novelaiAspectRatio || '2:3',
        signal,
        onStep,
    });
    if(result.notice&&!toldNotices.has(result.notice)){toldNotices.add(result.notice);toastr.info(result.notice,'SP Imagen');}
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
        sp_imagen_wardrobe: () => wardrobe.open(),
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

/** The floating button with the presets: one in the chat and one in every wardrobe window that draws. */
const styleSwitches=new Set();
let quickStyle=null;
function refreshQuickStyleSwitch(){
    if(!initialized||!document.body)return;
    const on=context().extensionSettings[EXTENSION_KEY]?.quickStyleSwitch;
    if(!on||!quickStyle?.root.isConnected){quickStyle?.dispose();quickStyle=null;}
    if(on&&!quickStyle){
        quickStyle=mountStyleSwitch(document.body);quickStyle.root.id='spi-quick-style';
        if(expandedDialogs.size)syncModalBackground();
    }
    for(const item of styleSwitches)item.refresh();
    wardrobe.restyled();
}
/** Under another window the button of the lower one is hidden. */
function layerStyleSwitches(){
    if(!styleSwitches.size)return;
    const top=[...document.querySelectorAll('.spi-overlay:not(.spi-collapsed,.spi-parked)')].at(-1);
    for(const item of styleSwitches)if(item!==quickStyle)item.root.toggleAttribute('data-under',Boolean(top)&&item.root.parentElement!==top);
}
function mountStyleSwitch(parent,options={}){
    const root=document.createElement('div');root.className='spi-quick-style';
    let drawn='',said='',editing=null;
    const show=open=>{
        const edited=editing;editing=null;delete root.dataset.editing;
        list.hidden=!open;trigger.setAttribute('aria-expanded',String(open));
        // Themes may be half transparent: over the chat the panel needs solid colours. In a window they are set by the window.
        if(open&&parent===document.body)applyNessTheme(root,loadNessTheme()||activeNessThemeForEditor());
        if(open){drawn=quickStyleRows();drawQuickStyleList(list,()=>{show(false);trigger.focus();},edit,add);}
        // The name on the button and its place waited for the end of the editing.
        if(edited){if(!open)list.replaceChildren();paint();drag.refresh();}
    };
    const live=()=>context().extensionSettings[EXTENSION_KEY];
    // The style is edited right here, in the same panel.
    const edit=(id,draft=null)=>{
        editing={id,provider:live().imageProvider};root.dataset.editing='';
        const editor=drawQuickStyleEditor(list,id,{
            draft,state:live,save:()=>{saveSettings();stylesChangedOutside();},back:toList,done:()=>{show(false);trigger.focus();},resized:()=>drag.refresh(),
            more:style=>{show(false);void openNovelAISettings({back:parent!==document.body,tab:'styles',style});},
            // The panel may be closed before the file is saved: the style gets its picture all the same.
            picture:{...stylePictureFiles,change:(style,path)=>{
                const free=setStylePicture(live().novelai.styles,style,path);
                if(!free)return false;
                saveSettings();stylesChangedOutside();void stylePictureFiles.drop(free);
                return true;
            }},
        });
        editing.editor=editor;editor.focus();
    };
    const add=()=>{const style=newQuickStyle(live());edit(style.id,style);};
    const toList=()=>{
        const id=editing?.id;show(true);
        const pencil=[...list.querySelectorAll('.spi-quick-style-edit')].find(node=>node.dataset.style===id);
        // The style may be gone by now: then the list opens as usual.
        if(pencil)reveal(pencil.parentElement);else openAt();
        (pencil||list.querySelector('.spi-quick-style-new'))?.focus({preventScroll:true});
    };
    /** One step back: from the editor to the list, from the list to the button. */
    const back=()=>{if(list.hidden)return false;if(editing)toList();else{show(false);trigger.focus();}return true;};
    const reveal=row=>{if(row)list.scrollTop=row.offsetTop-(list.clientHeight-row.offsetHeight)/2;};
    // A long list opens at the preset that is on, and with favourites at them: that is what the stars are for.
    const openAt=()=>{
        const row=list.querySelector('[aria-pressed=true]')?.parentElement,star='.spi-quick-style-star';
        if(row&&!row.querySelector(star)&&list.querySelector(star))list.scrollTop=0;else reveal(row);
    };
    const trigger=button('',root,()=>{show(list.hidden);if(!list.hidden)openAt();}),caption=document.createElement('span');trigger.append(caption);
    trigger.classList.add('spi-quick-style-trigger');trigger.title='Нажми, чтобы выбрать, поправить или добавить пресет, перетащи для перемещения';
    const list=document.createElement('div');list.className='spi-quick-style-list';list.tabIndex=-1;show(false);root.append(list);
    // The big picture and the cutting of a photo lie over the panel, and the panel is still there when they are closed.
    const viewed=node=>Boolean(node?.closest?.('[data-ms="image-viewer"],.spi-over-library'));
    const outside=event=>{if(!list.hidden&&!root.contains(event.target)&&!viewed(event.target))show(false);};
    root.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&back()){e.preventDefault();e.stopPropagation();}
        // Keys typed into the fields are not commands for the chat.
        else if(editing&&e.target.matches('input,textarea,select'))e.stopPropagation();
        // The Tavern presses its buttons on Enter by itself: together with the browser it would be two presses.
        else if(e.key==='Enter'&&e.target.tagName==='BUTTON')e.stopPropagation();
    });
    root.addEventListener('focusout',e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget)&&!viewed(e.relatedTarget))show(false);});
    // A finger outside the list closes it: on phones the focus does not move.
    document.addEventListener('pointerdown',outside,true);
    parent.append(root);
    // Settings are saved all the time, also by the work in the background: only a real change touches the page.
    const paint=()=>{
        const state=context().extensionSettings[EXTENSION_KEY],name=activeGenerationStyle(state)?.name||'Без пресета',now=state.quickStyleSwitch+name;
        if(now===said)return false;
        said=now;root.hidden=!state.quickStyleSwitch;
        if(parent!==document.body)parent.classList.toggle('has-style-switch',!root.hidden);
        caption.textContent='✦ '+name;trigger.setAttribute('aria-label','Быстро сменить пресет. Сейчас: '+name);
        return true;
    };
    // The name first: the place depends on the width of the button.
    paint();
    const drag=mountMovablePresetSwitch(root,trigger,list,{...options,onClose:()=>show(false)});
    const item={
        root,back,settle:()=>drag.refresh(),close:()=>{const open=!list.hidden;show(false);return open;},
        refresh(){
            if(editing){
                // Nothing is redrawn under the typing hand, unless the style itself is gone or another artist draws now.
                if(!live().quickStyleSwitch)show(false);
                else if(editing.editor&&!editing.editor.alive())show(true);
                else if(editing.provider!==live().imageProvider)editing.editor?.fresh()?add():edit(editing.id);
                else editing.editor?.refresh();
                return;
            }
            if(paint())drag.refresh();
            // A list redrawn under the finger would lose the press.
            if(!list.hidden&&drawn!==quickStyleRows())show(true);
        },
        dispose(){styleSwitches.delete(item);document.removeEventListener('pointerdown',outside,true);drag.dispose();root.remove();},
    };
    styleSwitches.add(item);
    return item;
}
const quickStyleRows=()=>{const state=context().extensionSettings[EXTENSION_KEY];return JSON.stringify([state.imageProvider,state.novelai.activeStyleId,state.novelai.styles.map(({id,name,picture,favorite,preset})=>[id,name,picture,favorite,preset?.provider,preset?.settings?.model,preset?.settings?.mode])]);};
function drawQuickStyleList(list,done,edit,add){
    const state=context().extensionSettings[EXTENSION_KEY],top=list.scrollTop;
    list.replaceChildren();
    const faces=state.novelai.styles.some(stylePicture);
    for(const style of [{id:'',name:'Без пресета',preset:presetFromSettings(state)},...favoritesFirst(state.novelai.styles)]){
        const line=document.createElement('div');line.className='spi-quick-style-row';list.append(line);
        const row=button('',line,()=>{
            const current=settings();
            if(style.id&&!current.novelai.styles.some(item=>item.id===style.id))return;
            current.novelai.activeStyleId=style.id;done();saveSettings();stylesChangedOutside();
        });
        row.className='menu_button spi-quick-style-option';row.setAttribute('aria-pressed',String(style.id===state.novelai.activeStyleId));
        const title=document.createElement('strong');title.textContent=style.name;row.title=style.name;
        if(isFavorite(style)){const star=document.createElement('span');star.className='spi-quick-style-star';star.innerHTML=STAR;star.setAttribute('role','img');star.setAttribute('aria-label','Избранный');title.prepend(star);}
        const detail=document.createElement('small');const p=style.preset;
        const model=p?.settings?.model;
        detail.textContent=state.imageProvider==='universal'?'Универсальный API':state.imageProvider==='naistera'?'NAISTERA · '+(p?.provider==='naistera'?(NAISTERA_MODELS[model]||model):'общие настройки'):(p?.provider==='novelai'?(NOVELAI_MODELS[model]||'NovelAI')+' · '+(p?.settings?.mode==='furry'?'Furry':'Anime'):'NovelAI · общие настройки');
        if(faces)row.append(styleFace(document,style,style.id?undefined:'⊘'));
        row.append(title,detail);
        if(stylePicture(style))line.append(styleZoomButton(document,style,node=>{const {list:all,start}=bigStylePictures(context().extensionSettings[EXTENSION_KEY].novelai.styles,style.id);if(all.length)stylePictureFiles.zoom(node,all,start);}));
        const pencil=button('',line,()=>edit(style.id));pencil.classList.add('spi-quick-style-edit');pencil.dataset.style=style.id;
        pencil.title=style.id?'Править стиль':'Править настройки без пресета';pencil.setAttribute('aria-label',pencil.title+(style.id?' «'+style.name+'»':''));
        pencil.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5"/></svg>';
    }
    // Always in sight under the list, however long it is.
    const foot=document.createElement('div');foot.className='spi-quick-style-foot';list.append(foot);
    const fresh=button('',foot,add);fresh.classList.add('spi-quick-style-new');
    fresh.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Новый стиль';
    list.scrollTop=top;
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
        watchWindows();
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
        if (moveOldPictures(localStorage, extensionApi.waitingPictures, SillyTavern.getContext().name1)) saveSettings();
        refreshQuickStyleSwitch();
        // Hidden lines stay hidden even where SillyTavern shows tags as text.
        const formatter=context().messageFormatter;
        if(typeof formatter?.addHook==='function'){
            formatter.addHook(stripWear,{stage:formatter.stage?.BEFORE_REGEX||'beforeRegex'});
            // SP Imagen may come when the chat is already on the screen (start.js): such posts were painted without the line above.
            for(const node of document.querySelectorAll('#chat .mes')){
                const index=Number(node.getAttribute('mesid')),message=context().chat?.[index],text=node.querySelector('.mes_text')?.textContent||'';
                if(!message||!text.includes('<!--')||stripWear(text)===text||node.querySelector('#curEditTextarea'))continue;
                context().updateMessageBlock?.(index,message);
                if(event_types.MESSAGE_UPDATED)void eventSource.emit(event_types.MESSAGE_UPDATED,index);
            }
        }
        tidySceneLater();
        followClothes();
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
    libraryFace:(name,group)=>tavernFace(name,group==='personas'?'persona':'character'),
    run,
    openHub,
    openLibrary,
    openMover:options=>mover.open(options),
    canMovePeople:()=>mover.hasPeople(),
    // The photo of a library card.
    libraryPhotos:{
        crop:cropPhotos,
        prepare:async blob=>await shrinkPhoto(blob),
        store:storeLibraryPhoto,
        drop:dropLibraryPhotos,
        describe:describeLibraryPhoto,
        artist:referenceTarget,
        portraits:()=>settings().closet.options.sendPortraits,
        // NovelAI is drawn from tags, the models that read sentences do better with phrases.
        format:libraryPhotoFormat,
    },
    // The avatar of a library card drawn by the artist of the chat (Nest, 29.12.2026). `entry` comes from the open card, with the edits not saved yet.
    libraryPortrait:{
        open:(node,list,src)=>{const set=pictureSet(list,src),now=set.items[set.start];bigPicture(node,now.src,now.label,set);},
        save:src=>savePicture(src,'sp-imagen'),
        about:()=>{const now=pictureSources();return {artist:{novelai:'NovelAI',naistera:'NAISTERA'}[now.provider]||settings().universalApi.model||'свой сервис',style:now.now?.name||''};},
        draw:async({entry,angle,wish='',signal,onStep})=>{
            // Every phrase by itself: a translated one comes back without commas.
            const inEnglish=async(text,what)=>{
                const parts=String(text).split(/[,;\n]+/).map(part=>part.trim()).filter(Boolean),russian=[...new Set(parts.filter(needsEnglish))];
                if(!russian.length)return text;
                onStep?.('words');
                const english=await translateWords({texts:russian,signal,prompt:resolveCodePrompt(settings().codePrompts,'wardrobe_translate'),textApi:settings().textApi,context:context()}).catch(error=>{
                    if(signal?.aborted)throw error;
                    const why=String(error?.message||error);
                    throw Error('Не получилось перевести '+what+'. Проверь текстовую модель в «Режиссёр» или напиши по-английски.'+(/^(?:Вещи записаны|Не получилось перевести вещи)/.test(why)?'':' Причина: '+why));
                });
                if(signal?.aborted)throw Error('Остановлено');
                return parts.map(part=>needsEnglish(part)?english[russian.indexOf(part)]:part).join(', ');
            };
            let looks=avatarLooks(entry,angle);
            // Only the English words tell the face from the figure: a translated card is sorted once more.
            if(needsEnglish(looks))looks=avatarLooks({base:await inEnglish(looks,'внешность')},angle);
            if(!looks)throw Error('В карточке ни слова о лице и волосах, художнику не по чему рисовать. Добавь их и попробуй ещё раз.');
            const prompt=avatarPrompt({entry,looks,wish:await inEnglish(wish,'пожелание')}),name=String(entry.name||'').trim();
            const config={prompt:settings().imageProvider==='universal'?withoutWeights(prompt):prompt,aspect_ratio:'1:1',kind:'snapshot',spImagenMini:{style:STYLE_NOW,square:true},
                spImagenLooks:[{name,names:[name,...(entry.aliases||[])],outfit:'',off:[],near:true}]};
            const result=await generateImage(config,{signal,pictured:[name],onStep});
            onStep?.('save');
            // The very file of the artist: the player may look at it closely and take it away. «Фото персонажа» makes its own smaller copy.
            return /^data:image\/(?:png|jpeg|webp);base64,/i.test(result.src)?result.src:await shrinkPhoto(await (await fetch(result.src)).blob(),4096);
        },
    },
    // Tags of a library card laid out by angles: the director's connection or a profile of SillyTavern, the jailbreak by its own tick.
    tagLayout:{
        prompt:()=>resolveCodePrompt(settings().codePrompts,'tag_layout'),
        profiles:async()=>await listSillyTavernProfiles(context()),
        director:()=>{const api=normalizeTextApiSettings(settings().textApi);return {mode:api.mode,profileId:api.profileId,model:api.model};},
        jailbreak:()=>{const api=normalizeTextApiSettings(settings().textApi);return {on:api.jailbreak,text:api.jailbreakText};},
        // The same text goes everywhere a jailbreak is sent: whether it is sent stays the choice of «Режиссёр».
        saveJailbreak:text=>{settings().textApi={...settings().textApi,jailbreakText:String(text||'')};context().saveSettingsDebounced?.();},
        // An answer cut by the player's own token limit is said as that, not taken for a refusal.
        wasCut:since=>answerWasCut(since),
        ask:async(messages,{profileId='',jailbreak=false}={},signal)=>{
            const api=normalizeTextApiSettings(settings().textApi);
            const chosen=profileId?{...api,mode:'st',profileId}:api;
            return await generateTextCompletion({...chosen,jailbreak:Boolean(jailbreak)},messages,signal,context());
        },
    },
    // An NPC of a scene written into the library from «Подготовка» (Nest, 29.12.2026). Nobody is written twice:
    // a name or alias the library has already is said, not doubled.
    npcRecord:{
        prompt:()=>resolveCodePrompt(settings().codePrompts,'npc_looks'),
        save:async({name,aliases=[],base,subject='',promptName='',shelf=true})=>{
            const {utilities}=await getLibraryRuntime();await libraryStore.refresh();
            const draft=utilities.loadMasterLibrary(),raw=utilities.masterLibraryRaw(),people=utilities.libraryEntries(draft).map(row=>[row.id,row.entry]);
            const who=String(name||'').trim(),text=String(base||'').trim();
            if(!who)throw Error('Впиши имя.');if(!text)throw Error('Впиши внешность.');
            const same=inLibrary(who,people);
            if(same){const known=String((draft.personas[same]||draft.characters[same])?.name||same).trim();throw Error('«'+who+'» уже есть в библиотеке'+(known.toLowerCase()===who.toLowerCase()?'.':': это '+known+'.'));}
            const taken=new Set(people.map(([id])=>id));let id;do{id='character_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);}while(taken.has(id));
            // Short phrases by commas are tags, two or three of them too; sentences stay prose.
            // «short spiky black hair with blonde streaks» is one phrase of the looks, not a sentence.
            const parts=text.split(',').map(part=>part.trim()).filter(Boolean),short=parts.every(part=>part.split(/\s+/).length<=8)&&!/[.!?](?:\s|$)/u.test(text);
            const tag=String(promptName||'').trim();
            const entry={name:who,aliases:[],base:text,appearanceFormat:textFormat(text)==='tags'||short?'tags':'prose',...(subject?{subject}:{}),...(tag?{promptName:tag}:{})};
            entry.aliases=newAliases(aliases,entry,otherNames(draft,{id}));
            draft.characters[id]=entry;
            if(shelf){
                const org=draft.organizer&&typeof draft.organizer==='object'?draft.organizer:(draft.organizer={version:3,tags:[],characters:{},filterTagId:'*'});
                if(!Array.isArray(org.tags))org.tags=[];if(!org.characters||typeof org.characters!=='object')org.characters={};
                let tag=org.tags.find(item=>String(item?.name||'').trim().toLowerCase()==='npc');
                if(!tag){let tagId;do{tagId='tag_npc_'+Math.random().toString(36).slice(2,8);}while(org.tags.some(item=>item?.id===tagId));tag={id:tagId,name:'NPC',color:'#9cc5b4'};org.tags.push(tag);}
                org.characters[id]={tagIds:[tag.id]};
            }
            await utilities.saveMasterLibrary(draft,raw,{preserveUserFields:true});refreshCloset();
            const color=shelf?draft.organizer.tags.find(item=>String(item?.name||'').trim().toLowerCase()==='npc')?.color:'';
            return {id,name:who,subject,entry:{...entry},color};
        },
        // «Да, это она»: the words of the posts become more names of the card.
        addAlias:async(id,words)=>{
            const {utilities}=await getLibraryRuntime();await libraryStore.refresh();
            const draft=utilities.loadMasterLibrary(),raw=utilities.masterLibraryRaw(),record=draft.personas[id]||draft.characters[id];
            if(!record)throw Error('Этой карточки в библиотеке уже нет.');
            const asked=[].concat(words).map(word=>String(word||'').trim()).filter(Boolean);
            const names=newAliases(asked,record,otherNames(draft,{id}));
            if(!names.length)throw Error(asked.map(word=>'«'+word+'»').join(', ')+(asked.length>1?' уже имена':' уже имя')+' другого человека в библиотеке.');
            record.aliases=[...(Array.isArray(record.aliases)?record.aliases:[]),...names];
            await utilities.saveMasterLibrary(draft,raw,{preserveUserFields:true});refreshCloset();
            return {...record};
        },
        // The clothes of the scene as an outfit of the new card; the first outfit is worn by itself.
        hang:(owner,ownerName,text)=>{
            const words=String(text||'').trim();if(!words)return null;
            if(onlySkin(words))return 'skin';
            const closet=ensureCloset(settings());
            const pieces=roughPieces(words),list=pieces.length?pieces:[{slot:'acc',text:words,label:words}],same=JSON.stringify(list.map(piece=>piece.text));
            if(closet.outfits.some(outfit=>outfit.owner===owner&&JSON.stringify(outfit.pieces.map(piece=>piece.text))===same))return null;
            if(closet.outfits.length>=MAX_OUTFITS)throw Error('В гардеробе уже '+MAX_OUTFITS+' нарядов: удали лишние.');
            const outfit=normalizeOutfit({id:closetId(),owner,ownerName,name:nameOfPieces(list)||'Из сцены',pieces:list,partial:looksPartial('other',list),createdAt:Date.now()});
            closet.outfits.push(outfit);
            if(!closet.favourites[owner])closet.favourites[owner]=outfit.id;
            saveSettings();refreshCloset();
            return outfit;
        },
        // The angles of the card laid out in its own window: written straight into the library.
        layout:async(id,next,base)=>{
            const {utilities}=await getLibraryRuntime();await libraryStore.refresh();
            const draft=utilities.loadMasterLibrary(),raw=utilities.masterLibraryRaw(),record=draft.personas[id]||draft.characters[id];
            if(!record)throw Error('Этой карточки в библиотеке уже нет.');
            if(String(record.base||'')!==String(base||''))throw Error('Карточку поменяли в библиотеке. Разложи её там.');
            record.base=next.base;
            const ranges=normalizeAppearanceRanges(next.base,next.ranges),selections=normalizeAppearanceSelections(next.base,next.selections);
            if(ranges.length)record.appearanceRanges=ranges;else delete record.appearanceRanges;
            if(Object.keys(selections).length)record.appearanceSelections=selections;else delete record.appearanceSelections;
            await utilities.saveMasterLibrary(draft,raw,{preserveUserFields:true});refreshCloset();
        },
    },
    openPrompts: openPromptCenter,
    openLastPrompt,
    quickGuide: launchQuickGuide,
    persistImageSource,
    // Finished pictures of chats that were closed while they were being drawn.
    get waitingPictures(){const state=settings();return Array.isArray(state.waitingPictures)?state.waitingPictures:(state.waitingPictures=[]);},
    saveWaitingPictures:()=>context().saveSettingsDebounced?.(),
    directGenerationEnabled,
    generateImage,
    snapshotGenerationConfig,
    fitsClothesToFrame: () => fitsClothesToFrame(settingsNow()),
    oneRequest: () => settingsNow().quick.oneRequest,
    openCast: () => settingsNow().quick.openCast,
    peopleLimit: () => peopleLimit(settings()),
    promptTools: async () => (await getRuntime()).promptTools,
    namesFrame: page => namesFrame(settings(), page),
    chooseDirectorRatio: (legacy,kind)=>chooseGenerationRatio(settings(),kind,legacy,{advance:true}),
    listImageStyles,
    saveImageStyle,
    getDirector,
    getActiveProfile: kind => experimentalProfileFor(kind)||profileById(settings(),kind),
    get cleanPostFiles(){return settingsNow().cleanPostFiles===true;},
    get picturePosts(){return settingsNow().picturePosts;},
    get scenesKept(){return settingsNow().scenesKept;},
    picturesDeleted: offerPictureCleanup,
    getProfileBaseKind: kind => baseKindFor(settings(),kind),
    getGenerationProfiles: () => generationFormats(settingsNow()),
    getVisibleGenerationProfiles: () => generationFormats(settingsNow(),{visibleOnly:true}),
    answerWasCut,
    setupNeeded,
    getGenerationProfileLabel: kind => generationFormats(settingsNow()).find(p=>p.id===kind)?.name||(Object.hasOwn(PROFILE_KINDS,kind)?PROFILE_KINDS[kind]+' · архив':'Свой профиль'),
    getGlobalDirectorRules: () => normalizeProfileStore(settings()).rules.filter(r=>r.enabled),
    getCodePrompt: key => resolveCodePrompt(settingsNow().codePrompts,key),
    generateText,
    // Remembered with the picture, so that a repeat uses the clothes it was made with.
    hairOf,
    closetLooks: (records,{until}={}) => closetLooks({dressed:inEnglish(dressedNow({everyone:true,until})),records}),
    closetPaint,
    scenePlace:where=>places.brief(where),
    translateCloset,
    promptWardrobe,
    viewImage: bigPicture,
    // "Without tags" in the photo wardrobe: clothes are read neither from the posts nor from the card.
    ignoresClothesTags: () => closetNow().options.priority==='only',
    dressFromCloset: (records,{canonical,library,scene,everyone,until}={}) => applyClosetToWardrobe(records,inEnglish(dressedNow({library,scene,everyone,until})),{priority:settings().closet.options.priority,canonical,keepRecords:followedBy(settings().closet.options)==='chat'}),
};

// For the extensions that clean chats: they ask here and need not know how SP Imagen keeps its data.
// measure(chat): { scenes, doubles, drafts }, each { bytes, posts }. trim(chat): takes the spare off the given messages
// and returns { bytes, changed, undo }. Saving and a copy are the work of the one who calls.
globalThis.SPImagenChatWeight=Object.freeze({
    version:1,
    measure:(chat=context().chat)=>weighSpare(chat,{keep:settings().scenesKept}),
    trim:(chat=context().chat,{what=['scenes','doubles']}={})=>{
        const done=takeSpare(chat,{what,keep:settings().scenesKept}),now=context();
        if(what.includes('drafts')&&now.chat===chat)forgetDrafts(now,done.changed);
        return done;
    },
    isWorking:(chat=context().chat)=>runtime?.isWorking?.(chat)===true,
});

// Publish a single module-independent compatibility entry point. The phone
// imports src/*, never a second copy of this UI or runtime.
globalThis[BRIDGE_KEY]=createPhoneConnect({
    getState:settings,getContext:context,
    readLibrary:async()=>{const origin=context();const raw=await libraryStore.refresh();if(context().chat!==origin.chat||context().chatId!==origin.chatId)throw Error('Чат изменился.');return activeLibraryForChat(raw?JSON.parse(raw):{personas:{},characters:{}},origin,message=>toastr.warning(message,'SP Imagen'));},
    generateText,generateImage,createProgress:createSpImagenProgress,closetPaint,
    closetLooks:records=>closetLooks({dressed:inEnglish(dressedNow({everyone:true})),records}),
    readWardrobe:async(endIndex,{translate=false,signal=null}={})=>{const {utilities:u}=await getRuntime();const options=u.loadGen2Settings();return u.collectConfiguredRp('snapshot',options.wardrobe,options,endIndex,{chatOnly:true,translate,signal});},
    persistImage:async source=>{
        const match=String(source||'').match(/^data:image\/(png|jpe?g|webp);base64,([a-z\d+/=]+)$/i);
        if(!match)return source;
        const ext=/^png$/i.test(match[1])?'png':/^webp$/i.test(match[1])?'webp':'jpeg';
        return await saveBase64AsFile(match[2],'sp-imagen-phone','phone_'+Date.now()+'_'+Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,10),ext);
    },
});
eventSource.on(event_types.APP_READY, initialize);
// Recomputed right before a request too: the persona or the library may have changed since.
if(event_types.GENERATION_AFTER_COMMANDS)eventSource.on(event_types.GENERATION_AFTER_COMMANDS,async(type,_options,dryRun)=>{if(!initialized||dryRun)return;refreshClosetNote(String(type||'normal'));await replyScene.before(String(type||'normal'),dryRun);});
// A picture right after a reply, see «Быстрый режим». Nothing happens while it is switched off.
if(event_types.GENERATION_STARTED)eventSource.on(event_types.GENERATION_STARTED,(type,_options,dryRun)=>autoDraw.started(type,dryRun));
if(event_types.GENERATION_STOPPED)eventSource.on(event_types.GENERATION_STOPPED,()=>autoDraw.halted());
// Before the other extensions: none of them should see the hidden scene in the post.
if(event_types.MESSAGE_RECEIVED)eventSource[typeof eventSource.makeFirst==='function'?'makeFirst':'on'](event_types.MESSAGE_RECEIVED,index=>replyScene.received(index));
if(event_types.CHAT_COMPLETION_PROMPT_READY)eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY,data=>{if(!data?.dryRun&&Array.isArray(data?.chat))replyScene.sent(data.chat);});
if(event_types.GENERATE_AFTER_COMBINE_PROMPTS)eventSource.on(event_types.GENERATE_AFTER_COMBINE_PROMPTS,data=>{if(data&&!data.dryRun&&data.prompt)data.prompt=replyScene.sent(data.prompt);});
// The places are switched off: the old hidden lines about them stay in the chat and do not go to the model.
if(event_types.CHAT_COMPLETION_PROMPT_READY)eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY,data=>{if(initialized&&!data?.dryRun&&Array.isArray(data?.chat))places.sent(data.chat);});
if(event_types.GENERATE_AFTER_COMBINE_PROMPTS)eventSource.on(event_types.GENERATE_AFTER_COMBINE_PROMPTS,data=>{if(initialized&&data&&!data.dryRun&&data.prompt)data.prompt=places.sent(data.prompt);});
if(event_types.STREAM_TOKEN_RECEIVED)eventSource.on(event_types.STREAM_TOKEN_RECEIVED,text=>replyScene.streaming(text));
for(const name of ['GENERATION_ENDED','GENERATION_STOPPED'])if(event_types[name])eventSource.on(event_types[name],()=>{replyScene.ended();tidySceneLater();});
if(event_types.CHARACTER_MESSAGE_RENDERED)eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED,()=>tidySceneLater());
if(event_types.MESSAGE_SWIPED)eventSource.on(event_types.MESSAGE_SWIPED,()=>tidySceneLater());
if(event_types.CHARACTER_MESSAGE_RENDERED)eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED,(index,type)=>{if(initialized)autoDraw.replied(index,type);});
if(event_types.CHAT_CHANGED)eventSource.on(event_types.CHAT_CHANGED,()=>{autoDraw.forget();replyScene.forget();tidySceneLater();});
if(event_types.PERSONA_CHANGED)eventSource.on(event_types.PERSONA_CHANGED,()=>followClothes());
if(event_types.MESSAGE_DELETED)eventSource.on(event_types.MESSAGE_DELETED,()=>followClothes({deleted:true}));
for(const name of ['GENERATION_ENDED','GENERATION_STOPPED'])if(event_types[name])eventSource.on(event_types[name],repaintAfterReply);
for(const name of ['CHAT_CHANGED','MESSAGE_RECEIVED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MORE_MESSAGES_LOADED'])if(event_types[name])eventSource.on(event_types[name],()=>followClothes());
if (event_types.CHAT_CHANGED) eventSource.on(event_types.CHAT_CHANGED, ()=>{stopQuickGuide();quickStyle?.close();refreshQuickStyleSwitch();});
if (document.readyState !== 'loading') void initialize();
