// Generated from modules/media_slots.js.
import { withOperationDeadline } from './operation-timeout.js';
import { readPostDraft, discardPostDraft, subscribePostDraftChanges, takeDraftOff } from './post-drafts.js';
import { saveSteps, sendChat, watchTavern } from './chat-save.js';
import { sceneOffFile } from './scene-off-file.js';
import { collectPostPrompts } from './post-prompt-state.js';
import { openExplanation } from './onboarding.js';
import { getRequestHeaders } from '../../../../script.js';
import * as tavernScript from '../../../../script.js';
import { spImagenOwnedImagePath, isReferencedInCurrentChat, deleteSpImagenOwnedFile, chatPictures, forgetPicture } from './gallery-file-cleanup.js';
import { createPostPictureCleanup, picturesInOtherChats } from './post-picture-cleanup.js';
import { isLocalGalleryImage } from './security-network.js';
import { mountPromptAreas } from './prompt-areas-view.js';
import { homeOf, noteVariant } from './reply-variant.js';
import { sameWords } from './picture-tags.js';
import { savePicture } from './picture-save.js';
import { stylePicture } from './style-pictures.js';
import { isFavorite } from './image-style-selection.js';
import { mountPictureZoom, sayScale } from './picture-zoom.js';
import { followShape, formatGlyph, FORMAT_HINTS } from './studio-view.js';
import { NEW_PICTURE, REPEATED, STEPS_CSS, stepsView } from './drawing-steps.js';
import { CHAT_LEFT, createDelivery, findPost, holdsPicture, markChat, markPost, packSwipe, sameChat } from './picture-delivery.js';
export async function installSpImagenMediaSlots(options) {
  'use strict';
  const { getExtension } = options || {};

  const host = window;
  if (!host?.SillyTavern?.getContext || !document.getElementById('chat')) {
    throw new Error('SP Imagen: контекст SillyTavern недоступен в текущем окне.');
  }
  const doc = document;
  // Tavern builds the whole context anew for every question; while the chat is painted it is asked once.
  let painting=false,contextNow=null;
  const context = () => painting ? contextNow ||= host.SillyTavern.getContext() : host.SillyTavern.getContext();
  const STORE = 'ness_media_slots_v2';
  const KINDS = Object.freeze(['snapshot','comic','story_page']); // Permanent built-in slots.
  const LABEL = new Proxy({snapshot:'Snapshot',comic:'Comic',story_page:'Story Page'},{
    get: (base,kind)=> typeof kind==='string'
      ? (getExtension?.()?.getGenerationProfileLabel?.(kind)||base[kind]||kind)
      : base[kind],
  });
  const validCustomId=id=>/^custom_[a-z0-9_-]{3,75}$/i.test(String(id||''));
  // While the chat is painted the kinds of pictures are the same for every post.
  let kindsNow=null;
  const painted=()=>{painting=false;kindsNow=contextNow=null;};
  const generationProfiles=()=>painting?kindsNow||=readProfiles():readProfiles();
  const readProfiles=()=>getExtension?.()?.getGenerationProfiles?.()||KINDS.map(k=>({id:k,name:LABEL[k],visible:true}));
  const availableKinds=slots=>[...new Set([...KINDS,...generationProfiles().map(x=>x.id).filter(validCustomId),...Object.keys(slots||{}).filter(validCustomId)])];
  const validKind=id=>KINDS.includes(id)||generationProfiles().some(x=>x.id===id&&validCustomId(id));
  // Every post with pictures costs time each time the chat is drawn, so the player chooses how many there are. null: all of them.
  const shownPosts = () => { const count = getExtension?.()?.picturePosts; return count === null ? Infinity : Number.isInteger(count) && count > 0 ? count : 10; };
  const revealed = new Set(); // older posts that were opened from the window of all pictures
  const CLEANUP_KEY = '__spImagenOwnedMediaSlotsCleanup';
  const mounted = new Map();
  const busy = new Set();
  const subscriptions = [];
  let openMenu = null;
  let promptPopup = null;
  let imageViewer = null;
  let guideDemo = null;
  let wand = null;

  const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));

  try { host[CLEANUP_KEY]?.(); } catch (_) {}


  const safeUrl = value => isLocalGalleryImage(value, host.location?.origin)
    && !/\[IMG:|\/error\.svg(?:\?|$)/i.test(value);
  // Preserve historical image references without making background network requests.
  // Old remote URLs must remain in chat data, but are NEVER assigned to an <img src>.
  const storedSource = value => typeof value === 'string' && value.length > 0 && value.length <= 55 * 1024 * 1024;
  const remoteImage = value => typeof value === 'string' && /^https?:\/\//i.test(value)
    && !safeUrl(value) && value.length < 8192;
  const openLegacyRemote = value => {
    if (!remoteImage(value)) return;
    if (!host.confirm('Это изображение хранится на внешнем сайте. Открытие передаст сайту твой IP-адрес и сведения браузера.\n\nОткрыть ссылку вручную?')) return;
    host.open(value, '_blank', 'noopener,noreferrer');
  };

  function slotsOf(message, create = false) {
    if (!message) return null;
    if (!message.extra) {
      if (!create) return null;
      message.extra = {};
    }
    let slots = message.extra[STORE];
    if ((!slots || typeof slots !== 'object' || Array.isArray(slots)) && create) {
      slots = {};
      message.extra[STORE] = slots;
    }
    if (!slots || typeof slots !== 'object' || Array.isArray(slots)) return null;
    if (create) {
      // Do not allocate empty custom slots for every RP post. Create a custom
      // slot only when that profile actually publishes an image.
      for (const kind of KINDS) {
        if (!slots[kind] || !Array.isArray(slots[kind].versions)) slots[kind] = { versions: [], selected: 0, collapsed: true };
      }
    }
    for (const kind of availableKinds(slots)) {
      const slot = slots[kind];
      if (!slot || !Array.isArray(slot.versions)) continue;
      // Never discard imported external versions: hiding a remote preview is
      // not permission to delete historical data from a user's saved chat.
      slot.selected = Math.max(0, Math.min(Math.trunc(Number(slot.selected)) || 0, Math.max(0, slot.versions.length - 1)));
      slot.collapsed = slot.collapsed !== false;
    }
    return slots;
  }

  function addVersion(slot, item) {
    if (!slot || !storedSource(item?.src) || slot.versions.some(version => version.src === item.src)) return false;
    slot.versions.push({ src: item.src, config: item.config || null, at: Number(item.at) || Date.now() });
    slot.selected = slot.versions.length - 1;
    slot.collapsed = false; // Show a newly generated image until the reader folds it.
    return true;
  }

  function migrateMessage(message) {
    const legacy = Array.isArray(message?.extra?.sp_imagen_embeds) ? message.extra.sp_imagen_embeds : [];
    const existing = slotsOf(message, false);
    if (!legacy.length && !existing) return false;
    const slots = slotsOf(message, true);
    let changed = false;
    for (const item of legacy) {
      if (!KINDS.includes(item?.kind) || !storedSource(item?.src)) continue;
      changed = addVersion(slots[item.kind], {
        src: item.src,
        config: item.config || null,
        at: Date.parse(item.generated_at) || Date.now(),
      }) || changed;
    }
    return changed;
  }

  function migrateTail() {
    painting=true;
    try { migrateLast(); } finally { painted(); }
  }
  function migrateLast() {
    const current = context();
    const chat = current?.chat;
    if (!Array.isArray(chat)) return;
    let changed = false;
    for (let index = Math.max(0, chat.length - shownPosts()); index < chat.length; index++) {
      changed = migrateMessage(chat[index]) || changed;
    }
    if (changed) void current.saveChat?.().catch(error => console.error('[SP Imagen] migration save', error));
  }

  const uiCss = `
    :host {
      --ms-panel: var(--SmartThemeBlurTintColor, Canvas);
      --ms-line: var(--SmartThemeBorderColor, currentColor);
      display: block !important;
      visibility: visible !important;
      box-sizing: border-box;
      min-inline-size: 0;
      color: inherit;
      font: inherit;
      line-height: 1.35;
    }
    :host([data-ms="post"]) { clear: both; }
    :host([data-ms="post"][hidden]), .gallery[hidden], .post-tools[hidden] { display: none !important; }
    :host([data-ms="floating"]), :host([data-ms="prompt-preview"]) {
      position: fixed !important;
      inset: var(--ms-top, 0px) auto auto var(--ms-left, 0px) !important;
      z-index: 2147482000 !important;
      inline-size: min(340px, var(--ms-max-width));
      max-block-size: var(--ms-max-height);
      overflow: auto;
      overscroll-behavior: contain;
      padding: 6px;
      border: 1px solid var(--ms-line);
      border-radius: 15px;
      background: var(--ms-panel);
      backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
      box-shadow: 0 4px 16px color-mix(in srgb, var(--SmartThemeShadowColor, CanvasText), transparent 70%);
    }
    :host([data-ms="prompt-preview"]) { --ms-panel: var(--SmartThemeBlurTintColor, #2c2734); color: var(--SmartThemeBodyColor, #f7edf7); inline-size: min(360px, var(--ms-max-width)); padding: 12px; }
    .prompt-title { font-weight: 700; margin: 0 0 8px; white-space: normal; }
    .prompt-text { display: block; white-space: pre-wrap; overflow-wrap: anywhere; max-block-size: min(40dvh, 320px);
      overflow: auto; font: 12px/1.5 ui-monospace, monospace; padding: 9px; border: 1px solid var(--ms-line);
      border-radius: 6px; background: color-mix(in srgb, var(--ms-panel) 65%, transparent); }
    .prompt-source-select { display:block;inline-size:100%;min-block-size:38px;margin-block:8px;padding:6px 8px;border:1px solid var(--ms-line);border-radius:8px;background:var(--ms-panel);color:inherit;font:inherit; }
    /* Safari paints a list of its own over these colours, and the letters get lost on it. */
    .prompt-source-select, .editor-style-row select {
      -webkit-appearance: none !important; appearance: none !important; padding-inline-end: 30px !important; text-overflow: ellipsis;
      background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(-45deg, transparent 50%, currentColor 50%) !important;
      background-position: right 17px center, right 12px center !important; background-size: 5px 5px !important; background-repeat: no-repeat !important;
    }
    .prompt-actions { display: flex; justify-content: flex-end; gap: 8px; margin-block-start: 9px; flex-wrap: wrap; }
    .prompt-actions button { border: 1px solid var(--ms-line); border-radius: 6px; padding: 7px 10px; }
    .prompt-inputs { display: grid; gap: 10px; margin-block-start: 10px; }
    .prompt-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 5px; min-inline-size: 0; }
    .prompt-field label { font-weight: 600; white-space: normal; }
    .prompt-field small { opacity: .8; white-space: normal; }
    .prompt-field textarea, .prompt-field input {
      inline-size: 100%; min-inline-size: 0; border: 1px solid var(--ms-line); border-radius: 8px;
      padding: 9px; background: color-mix(in srgb, var(--ms-panel) 72%, transparent); color: inherit; font: inherit;
    }
    .prompt-field textarea { min-block-size: 120px; resize: vertical; }
    .prompt-field input { min-block-size: 38px; }
    .prompt-note { margin: 8px 0 0; white-space: normal; font-size: 12px; opacity: .85; }
    :host([data-ms="editor-modal"]) {
      position: fixed !important;
      inset: var(--ms-editor-top, 0px) auto auto var(--ms-editor-left, 0px) !important;
      z-index: 2147482000 !important;
      inline-size: var(--ms-editor-width, 100vw) !important;
      block-size: var(--ms-editor-height, 100dvh) !important;
      min-inline-size: 0; max-inline-size: none;
      display: grid !important; place-items: center;
      padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right))
        max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
      background: rgba(10, 9, 16, .56); overflow: hidden;
    }
    .editor-window {
      position: relative; display: flex; flex-direction: column;
      inline-size: min(650px, 100%); min-inline-size: 0; max-block-size: 100%;
      overflow: hidden; color: var(--SmartThemeBodyColor, #f6eff7);
      background: var(--SmartThemeBlurTintColor, #282530);
      border: 1px solid var(--ms-line); border-radius: 14px;
      box-shadow: 0 16px 45px rgba(0, 0, 0, .32);
    }
    .editor-window .prompt-field textarea, .editor-window .prompt-field input,
    .editor-style-save-card input {
      color: var(--SmartThemeBodyColor, #f6eff7);
      background: color-mix(in srgb, var(--SmartThemeBlurTintColor, #282530) 90%, var(--SmartThemeBodyColor, #f6eff7) 10%);
      border: 1px solid var(--ms-line);
    }
    .editor-head, .editor-footer { display: flex; align-items: center; gap: 12px; padding: 12px 15px; flex: 0 0 auto; }
    .editor-head { justify-content: space-between; border-block-end: 1px solid var(--ms-line); }
    .editor-head strong { white-space: normal; }
    .editor-head .close-x { margin-inline-start: auto; inline-size: 36px; block-size: 36px;
      display: grid; place-items: center; border-radius: 7px; font-size: 24px; }
    .editor-head .close-x:hover, .editor-footer button:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
    .editor-body { min-block-size: 0; overflow: auto; overscroll-behavior: auto;
      padding: 14px 16px; scrollbar-width: thin; }
    .editor-footer { justify-content: flex-end; flex-wrap: wrap; border-block-start: 1px solid var(--ms-line); }
    .editor-footer button, .editor-save-style, .editor-style-save-panel button {
      padding: 9px 13px; min-block-size: 38px; border: 1px solid var(--ms-line);
      border-radius: 8px; background: color-mix(in srgb, currentColor 7%, transparent);
    }
    .editor-footer .editor-primary, .editor-style-save-panel .editor-primary {
      background: color-mix(in srgb, var(--SmartThemeQuoteColor, #b49ccc) 34%, transparent);
      font-weight: 600;
    }
    .editor-style-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .editor-style-row select { min-block-size: 40px; inline-size: 100%;
      color: inherit; background: var(--SmartThemeBlurTintColor, #282530);
      border: 1px solid var(--ms-line); border-radius: 7px; padding: 7px; }
    .editor-style-face { inline-size: 54px; block-size: 72px; flex: none; object-fit: cover; object-position: 50% 20%; border-radius: 8px; outline: 1px solid color-mix(in srgb, currentColor 14%, transparent); outline-offset: -1px; }
    .editor-style-face[hidden] { display: none; }
    .editor-style-row:has(.editor-style-face:not([hidden])) { flex-wrap: nowrap; }
    .editor-save-style { inline-size: 100%; text-align: center; }
    .editor-style-save-panel {
      position: absolute; z-index: 2; inset: 0; background: var(--SmartThemeBlurTintColor, #282530);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    }
    .editor-style-save-panel[hidden] { display: none !important; }
    .editor-style-save-card { display: grid; gap: 12px; inline-size: min(380px, 100%); }
    .editor-style-save-card h3 { margin: 0; font-size: 1rem; }
    .editor-style-save-card label { display: grid; gap: 6px; }
    .editor-style-save-card input { inline-size: 100%; min-block-size: 40px; padding: 8px;
      border: 1px solid var(--ms-line); border-radius: 7px; color: inherit;
      background: color-mix(in srgb, var(--ms-panel) 75%, transparent); }
    .editor-style-save-card .prompt-actions { margin-block-start: 0; }
    @media (max-width: 480px) {
      .editor-head, .editor-footer { padding: 9px 11px; }
      .editor-body { padding: 10px 12px; }
      .editor-footer button { flex: 1 1 auto; text-align: center; }
      .prompt-field textarea { min-block-size: 96px; }
    }
    .guide-saved { border: 1px dashed var(--ms-line); border-radius: 7px; font-size: 16px; }
    .guide-result { margin-block: 8px; }
    .guide-result p { white-space: normal; margin: 6px 4px; }
    :host([data-ms="image-viewer"]) {
      position: fixed !important; inset: 0 !important;
      inline-size: 100vw !important; block-size: 100dvh !important;
      z-index: 2147483200 !important; background: transparent !important;
      overflow: hidden !important; touch-action: none !important; overscroll-behavior: contain; outline: none !important;
    }
    .image-viewer-backdrop {
      display: grid; place-items: center; position: absolute; inset: 0;
      padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
        max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
      background: rgba(12, 9, 13, .88);
      cursor: zoom-out;
    }
    .image-viewer-stage {
      position: relative; display: grid; place-items: center;
      inline-size: fit-content; max-inline-size: 100%; max-block-size: 100%;
      min-inline-size: 0; min-block-size: 0;
      cursor: default;
    }
    /* The picture lies in the page itself: some phone browsers look for it there when it is pressed for long. */
    .image-viewer-stage ::slotted(.image-viewer-image) {
      display: block !important; inline-size: auto !important; block-size: auto !important; margin: 0 !important; padding: 0 !important; border: 0 !important;
      max-inline-size: min(100vw - max(12px, env(safe-area-inset-left)) - max(12px, env(safe-area-inset-right)), 1400px) !important; max-block-size: calc(100dvh - 48px) !important;
      object-fit: contain !important; border-radius: 6px !important;
      box-shadow: 0 12px 45px rgba(0,0,0,.35) !important; opacity: 1 !important; filter: none !important; pointer-events: auto !important;
      -webkit-touch-callout: default !important; -webkit-user-select: auto !important; user-select: auto !important;
      touch-action: none !important; cursor: zoom-in; outline: 1px solid rgb(255 255 255 / .1);
    }
    :host([data-zoomed]) .image-viewer-stage ::slotted(.image-viewer-image) { cursor: grab; }
    :host([data-zoomed]) .image-viewer-stage ::slotted(.image-viewer-image:active) { cursor: grabbing; }
    :host([data-zoomed]) .image-viewer-backdrop { cursor: default; }
    /* The buttons keep to the corners of the screen: an enlarged picture slides under them. */
    .image-viewer-close {
      position: fixed; top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)); z-index: 3;
      display: grid; place-items: center; inline-size: 44px; block-size: 44px;
      border-radius: 12px; border: 1px solid rgba(255,255,255,.6);
      background: rgba(18,14,18,.75); color: #fff; font-size: 27px;
      text-align: center;
    }
    .image-viewer-zoom {
      position: fixed; top: max(8px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); z-index: 3;
      display: flex; border: 1px solid rgba(255,255,255,.6); border-radius: 12px; overflow: hidden; background: rgba(18,14,18,.75);
    }
    .image-viewer-zoom button { display: grid; place-items: center; min-inline-size: 43px; block-size: 42px; color: #fff; font: 600 15px/1 system-ui,sans-serif; font-variant-numeric: tabular-nums; text-align: center; }
    .image-viewer-zoom button[data-zoom-value] { min-inline-size: 52px; }
    .image-viewer-zoom button[aria-disabled="true"] { color: rgba(255,255,255,.45); cursor: default; }
    .image-viewer-zoom svg { inline-size: 18px; block-size: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
    .image-viewer-close:focus-visible, .image-viewer-zoom button:focus-visible, .image-viewer-arrow:focus-visible, .image-viewer-action:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
    :host([data-zoomed]) :is(.image-viewer-arrow, .image-viewer-bar) { opacity: 0; visibility: hidden; }
    @media (hover: hover) { .image-viewer-close:hover, .image-viewer-zoom button:not([aria-disabled="true"]):hover { background: rgba(70,60,70,.95); } }
    @media (prefers-reduced-motion: no-preference) {
      .image-viewer-backdrop { animation: ms-viewer-in .16s ease-out; }
      .image-viewer-stage ::slotted(.image-viewer-image) { animation: ms-viewer-closer .2s cubic-bezier(.2,0,0,1); }
      :host([data-easing]) .image-viewer-stage ::slotted(.image-viewer-image) { transition: transform .22s cubic-bezier(.2,0,0,1) !important; }
      .image-viewer-arrow, .image-viewer-bar { transition: opacity .15s ease-out, visibility .15s; }
      .image-viewer-zoom button:active svg { scale: .8; }
    }
    @keyframes ms-viewer-in { from { opacity: 0; } }
    @keyframes ms-viewer-closer { from { scale: .96; } }
    .has-tools { grid-template-rows: minmax(0,1fr) auto; gap: 10px; }
    .has-tools .image-viewer-stage ::slotted(.image-viewer-image) { max-block-size: calc(100dvh - 104px) !important; min-inline-size: 200px !important; min-block-size: 120px !important; color: #fff !important; font: 500 15px/1.5 system-ui,sans-serif !important; }
    .image-viewer-arrow {
      position: absolute; top: calc(50% - 54px); display: grid; place-items: center;
      inline-size: 46px; block-size: 64px; border: 0; border-radius: 14px;
      background: rgba(18,14,18,.72); color: #fff; font-size: 32px; line-height: 1; cursor: pointer;
    }
    .image-viewer-arrow.is-back { left: 12px; } .image-viewer-arrow.is-next { right: 12px; }
    .image-viewer-arrow:disabled { visibility: hidden; }
    .image-viewer-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; max-inline-size: 100%; cursor: default; }
    .image-viewer-caption { padding-inline: 6px; color: #fff; font: 500 14px/1.4 system-ui,sans-serif; text-align: center; font-variant-numeric: tabular-nums; }
    .image-viewer-action {
      min-block-size: 44px; padding: 8px 18px; border: 1px solid rgba(255,255,255,.4); border-radius: 12px;
      background: rgba(18,14,18,.75); color: #fff; font: 600 14px/1.2 system-ui,sans-serif; cursor: pointer;
    }
    .image-viewer-action.is-danger { border-color: #ff9d9d; color: #ffb8b8; }
    @media (max-width: 430px) { .image-viewer-caption { flex: 1 0 100%; } }
    @media (hover: hover) { .image-viewer-arrow:hover, .image-viewer-action:hover { background: rgba(70,60,70,.95); } }
    *, *::before, *::after { box-sizing: border-box; }
    button {
      appearance: none;
      margin: 0;
      border: 0;
      padding: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: inherit;
      cursor: pointer;
      touch-action: manipulation;
      white-space: nowrap;
    }
    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: -2px;
    }
    button:disabled { opacity: .45; cursor: default; }
    .post-tools {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: center;
      padding: .5em .75em;
    }
    .generate, .tool, .option { border-radius: .4em; }
    .tool[data-drawing="true"] { position: relative; font-size: .8em; }
    .tool[data-drawing="true"]::after { content: ""; position: absolute; inset: 50% auto auto 50%; inline-size: 24px; block-size: 24px; box-sizing: border-box; margin: -12px; border: 2px solid color-mix(in srgb, currentColor 25%, transparent); border-block-start-color: currentColor; border-radius: 50%; pointer-events: none; }
    @media (prefers-reduced-motion: no-preference) { .tool[data-drawing="true"]::after { animation: ms-drawing .9s linear infinite; } }
    @keyframes ms-drawing { to { rotate: 1turn; } }
    .generate { opacity: .8; font-size: 1.25em; }
    .generate[aria-expanded="true"], .generate:focus-visible { opacity: 1; }
    .generate, .tool { min-inline-size: 32px; min-block-size: 32px; text-align: center; }
    .menu-empty {font-size:12px;line-height:1.45;opacity:.85;padding:8px;}
    .option.recovery-option {margin-block-end:4px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,currentColor 7%,transparent);font-size:13px;font-weight:550;}
    .option-row {display:flex;align-items:center;min-inline-size:0;gap:.25em;}
    .option-row>.option {flex:1 1 auto;min-inline-size:0;}
    .menu-help {flex:none;display:inline-grid;place-items:center;inline-size:30px;block-size:30px;padding:0;border:1px solid var(--ms-line);border-radius:50%;color:inherit;background:transparent;font-weight:700;cursor:pointer;}
    .menu-help:hover,.menu-help:focus-visible {background:var(--ms-panel);outline-offset:2px;}
    .text-mode-toggle {display:inline-flex;align-items:center;gap:5px;min-block-size:44px;
      padding:4px 7px;flex:none;white-space:nowrap;font-size:11px;cursor:pointer;
      border-radius:7px;border:1px solid var(--ms-line);user-select:none;}
    .text-mode-toggle input {position:absolute;inline-size:1px;block-size:1px;opacity:0;}
    .text-mode-toggle .text-track {inline-size:25px;block-size:15px;flex:none;position:relative;
      border-radius:99px;border:1px solid currentColor;opacity:.75;}
    .text-mode-toggle .text-track::after {content:'';position:absolute;inset-block-start:2px;inset-inline-start:2px;
      inline-size:9px;block-size:9px;border-radius:50%;background:currentColor;transition:transform 110ms ease;}
    .text-mode-toggle input:checked+.text-track::after {transform:translateX(10px);}
    .text-mode-toggle:focus-within {outline:2px solid currentColor;outline-offset:-2px;}
    @media (prefers-reduced-motion: reduce) {.text-mode-toggle .text-track::after {transition:none;}}
    .option.format-option { display:flex; align-items:center; gap:10px; padding:7px 9px; border-radius:10px; }
    .format-sign { display:grid; place-items:center; flex:none; inline-size:36px; block-size:36px; border-radius:9px;
      background:color-mix(in srgb,currentColor 9%,transparent); transition:background-color 140ms ease; }
    .format-words { display:grid; gap:1px; min-inline-size:0; }
    .format-words strong { font-weight:650; }
    .format-words small { font-size:12px; opacity:.72; }
    @media (hover: hover) {
      .format-option:hover .format-sign { background:color-mix(in srgb,var(--SmartThemeQuoteColor,currentColor) 30%,transparent); }
    }
    .option {
      display: block;
      inline-size: 100%;
      min-block-size: 36px;
      padding: .45em .65em;
      text-align: start;
      overflow-wrap: anywhere;
      white-space: normal;
    }
    @media (hover: hover) {
      .generate:hover { opacity: 1; }
      .tool:not(:disabled):hover, .option:hover {
        background: color-mix(in srgb, currentColor 12%, transparent);
      }
    }
    .gallery { display: grid; gap: .4em; margin-block: .25em .65em; }
    .card[data-collapsed="true"] { padding-block: .18em; }
    .heading { display:flex; width:100%; justify-content:space-between; align-items:center; gap:.6em; border-radius:.35em; padding:.35em .45em; font-weight:600; }
    .heading-meta { display:flex; gap:.65em; align-items:center; font-size:.9em; opacity:.85; }
    .heading-chevron { min-inline-size:1.1em; text-align:center; }
    .frame[hidden], .bar[hidden], .draft-status[hidden], .draft-icon[hidden], .post-tools>button[hidden] { display:none !important; }
    .card {
      min-inline-size: 0;
      padding: .45em;
      border: 1px solid var(--ms-line);
      border-radius: .65em;
      background: color-mix(in srgb, var(--ms-panel) 35%, transparent);
      font-size: .9em;
    }
    .frame {
      display: grid;
      inline-size: 100%;
      aspect-ratio: var(--shape, 2 / 3);
      max-block-size: 72vh;
      max-block-size: 72dvh;
      border-radius: .4em;
      overflow: hidden;
      background: color-mix(in srgb, currentColor 5%, transparent);
      cursor: zoom-in;
    }
    img { display: block; inline-size: 100%; block-size: 100%; min-block-size: 0; object-fit: contain; }
    .bar, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: .2em; }
    /* The Tavern's own swipe arrow of the last post lies over this corner: the bin must not be under it. */
    .bar { justify-content: space-between; padding-block-start: .35em; padding-inline-end: 26px; }
    .count { padding-inline: .15em; font-variant-numeric: tabular-nums; white-space: nowrap; }
    @media (pointer: coarse) {
      .generate, .tool { min-inline-size: 44px; min-block-size: 44px; }
      .option { min-block-size: 44px; }
    }
    ${STEPS_CSS}
  `;
  const sheet = typeof host.CSSStyleSheet?.prototype.replaceSync === 'function' && host.ShadowRoot
    && 'adoptedStyleSheets' in host.ShadowRoot.prototype ? new host.CSSStyleSheet() : null;
  sheet?.replaceSync(uiCss);

  function element(tag, className, label) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (label) node.textContent = label;
    if (tag === 'button') node.type = 'button';
    return node;
  }

  function component(role) {
    const node = element('ness-media-slots');
    node.dataset.ms = role;
    const root = node.attachShadow({ mode: 'open' });
    if (sheet) root.adoptedStyleSheets = [sheet];
    else root.append(element('style', '', uiCss));
    return { node, root };
  }

  function closeImageViewer() {
    const previous=imageViewer;
    imageViewer=null;
    previous?.zoom.destroy();
    previous?.node.remove();
    if(previous?.anchor?.isConnected)previous.anchor.focus({preventScroll:true});
  }
  function showImageViewer(anchor,src,label,gallery=null) {
    if(!safeUrl(src))return;
    closeToolsMenu();
    closeImageViewer();
    const {node,root}=component('image-viewer');
    node.setAttribute('role','dialog');
    node.setAttribute('aria-modal','true');
    node.setAttribute('aria-label','Просмотр изображения · '+label);
    // A press on the picture leaves the focus here: otherwise the keys would go to the chat below.
    node.tabIndex=-1;
    const backdrop=element('div','image-viewer-backdrop');
    const stage=element('div','image-viewer-stage');
    const image=element('img','image-viewer-image');
    image.src=src;image.alt=label;
    const close=element('button','image-viewer-close','×');
    close.title='Закрыть просмотр';close.setAttribute('aria-label','Закрыть просмотр изображения');
    close.addEventListener('click',closeImageViewer);
    // The second half of a double tap on the small picture lands here: it is not a wish to close.
    const opened=Date.now();
    backdrop.addEventListener('click',event=>{if(event.target===backdrop&&Date.now()-opened>350)closeImageViewer();});
    stage.append(element('slot'),close);backdrop.append(stage);root.append(backdrop);node.append(image);
    const zoom=addViewerZoom({node,root,backdrop,stage,image});
    if(gallery)addViewerTools({node,root,backdrop,stage,image,zoom},gallery);
    node.addEventListener('keydown',event=>{
      // The arrows also turn the answers of the chat: they stay in the viewer.
      if(/^Arrow/.test(event.key)){event.preventDefault();event.stopPropagation();return;}
      if(event.key!=='Tab')return;
      const nodes=[...root.querySelectorAll('button')].filter(button=>!button.disabled&&host.getComputedStyle(button).visibility!=='hidden'),now=nodes.indexOf(root.activeElement);
      event.preventDefault();event.stopPropagation();
      nodes[now<0&&event.shiftKey?nodes.length-1:(now+(event.shiftKey?-1:1)+nodes.length)%nodes.length]?.focus();
    });
    // Next to the SP Imagen windows: on phones the page body is a layer of its own, below them.
    (doc.documentElement||doc.body).append(node);imageViewer={node,anchor,zoom};
    close.focus({preventScroll:true});
  }

  // Fingers and the wheel do the same, the buttons are for a keyboard and for those who cannot pinch.
  function addViewerZoom({node,root,backdrop,stage,image}) {
    const bar=element('div','image-viewer-zoom');
    bar.setAttribute('role','group');bar.setAttribute('aria-label','Масштаб');
    const part=(title,action)=>{
      const button=element('button');button.title=title;button.setAttribute('aria-label',title);
      button.addEventListener('click',()=>{if(button.getAttribute('aria-disabled')!=='true')action();});
      bar.append(button);return button;
    };
    const less=part('Отдалить',()=>zoom.farther()),value=part('Показать целиком',()=>zoom.reset()),more=part('Приблизить',()=>zoom.closer());
    less.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12"/></svg>';
    more.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M10 4v12"/></svg>';
    value.dataset.zoomValue='';
    const paint=(scale,most)=>{
      value.textContent=sayScale(scale);value.setAttribute('aria-label','Масштаб '+sayScale(scale)+'. Показать целиком');
      less.setAttribute('aria-disabled',String(scale<=1));more.setAttribute('aria-disabled',String(scale>=most-.01||!image.naturalWidth));
      // The arrows and the caption step aside, the keyboard must not stay on them.
      if(scale>1&&root.activeElement?.closest?.('.image-viewer-arrow,.image-viewer-bar'))value.focus({preventScroll:true});
    };
    const zoom=mountPictureZoom({node,stage,image,host,onChange:paint});
    paint(1,4);backdrop.append(bar);
    return zoom;
  }

  // Arrows to the other pictures of the chat, and what can be done with this one.
  function addViewerTools({node,root,backdrop,stage,image,zoom},gallery) {
    const items=gallery.items.slice();let at=gallery.start,working=false;
    backdrop.classList.add('has-tools');
    const bar=element('div','image-viewer-bar'),caption=element('span','image-viewer-caption');
    caption.setAttribute('role','status');
    const arrow=(text,title,step)=>{
      const button=element('button','image-viewer-arrow '+(step<0?'is-back':'is-next'),text);
      button.title=title;button.setAttribute('aria-label',title);
      button.addEventListener('click',()=>move(step));return button;
    };
    const back=arrow('‹','Предыдущая картинка',-1),next=arrow('›','Следующая картинка',1);
    function draw(){
      const item=items[at];zoom.reset(false);
      if(safeUrl(item.src)){image.src=item.src;image.alt=item.label;}
      else{image.removeAttribute('src');image.alt='Эту картинку нельзя показать';}
      caption.textContent=item.label+(items.length>1?' · '+(at+1)+' из '+items.length:'');
      back.disabled=at===0;next.disabled=at===items.length-1;
    }
    function move(step){
      const to=at+step;if(to<0||to>=items.length)return;
      const focused=root.activeElement;at=to;draw();
      if(focused?.disabled)(back.disabled?next:back).focus({preventScroll:true});
    }
    image.addEventListener('error',()=>{image.alt='Файла этой картинки уже нет';});
    const drop=()=>{items.splice(at,1);if(!items.length){closeImageViewer();return;}at=Math.min(at,items.length-1);draw();};
    bar.append(caption);
    for(const action of gallery.actions||[]){
      const button=element('button','image-viewer-action'+(action.danger?' is-danger':''),action.title);
      button.addEventListener('click',async()=>{
        if(working)return;working=true;
        try{await action.run(items[at],closeImageViewer,drop);}
        catch(error){host.toastr?.error?.(String(error?.message||error),'SP Imagen');}
        finally{working=false;}
      });
      bar.append(button);
    }
    backdrop.append(back,next,bar);
    node.addEventListener('keydown',event=>{
      if(event.key==='ArrowLeft'||event.key==='ArrowRight')move(event.key==='ArrowLeft'?-1:1);
    });
    let from=null;
    stage.addEventListener('touchstart',event=>{from=event.touches.length===1&&zoom.scale===1?{x:event.touches[0].clientX,y:event.touches[0].clientY}:null;},{passive:true});
    stage.addEventListener('touchend',event=>{
      if(!from)return;
      const x=event.changedTouches[0].clientX-from.x,y=event.changedTouches[0].clientY-from.y;from=null;
      if(Math.abs(x)>48&&Math.abs(x)>Math.abs(y)*1.5)move(x<0?1:-1);
    },{passive:true});
    draw();
  }

  function closeToolsMenu(restoreFocus = false) {
    if (!openMenu) return;
    const { node, toggle } = openMenu;
    openMenu = null;
    node.remove();
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus && toggle.isConnected) toggle.focus({ preventScroll: true });
  }

  // All popovers use the same viewport-aware positioning and can flip above or to the sides.
  function positionPopup(node, anchor, options = {}) {
    const viewport = host.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const right = left + (viewport?.width ?? host.innerWidth);
    const bottom = top + (viewport?.height ?? host.innerHeight);
    const gap = 8;
    node.style.setProperty('--ms-max-width', Math.max(0, right - left - gap * 2) + 'px');
    node.style.setProperty('--ms-max-height', Math.max(0, bottom - top - gap * 2) + 'px');
    doc.body.append(node);
    const reference = anchor.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
    const placements = Array.isArray(options.prefer) && options.prefer.length ? options.prefer : ['bottom', 'top', 'right', 'left'];
    const candidates = {
      bottom: {
        x: clamp(reference.left, left + gap, right - rect.width - gap),
        y: reference.bottom + gap,
        fits: reference.bottom + gap + rect.height <= bottom - gap,
      },
      top: {
        x: clamp(reference.left, left + gap, right - rect.width - gap),
        y: reference.top - gap - rect.height,
        fits: reference.top - gap - rect.height >= top + gap,
      },
      right: {
        x: reference.right + gap,
        y: clamp(reference.top, top + gap, bottom - rect.height - gap),
        fits: reference.right + gap + rect.width <= right - gap,
      },
      left: {
        x: reference.left - gap - rect.width,
        y: clamp(reference.top, top + gap, bottom - rect.height - gap),
        fits: reference.left - gap - rect.width >= left + gap,
      },
    };
    let chosen = placements.map(key => candidates[key]).find(candidate => candidate?.fits) || candidates.bottom;
    let x = clamp(chosen.x, left + gap, right - rect.width - gap);
    let y = clamp(chosen.y, top + gap, bottom - rect.height - gap);
    node.style.setProperty('--ms-left', x + 'px');
    node.style.setProperty('--ms-top', y + 'px');
  }

  // Pictures being repeated: what stops them, and the prompt a stopped or failed attempt was made with, by the picture it repeats.
  const drawing = new Map(), attempts = new Map();
  function stopDrawing(lock) {
    drawing.get(lock)?.controller.abort(new Error('Остановлено.'));
  }
  const STOP_AFTER = 1000;
  function pressStop(lock) {
    if (performance.now() - (drawing.get(lock)?.since || 0) > STOP_AFTER) stopDrawing(lock);
  }
  const attemptKey = (kind, item) => `${context().chatId}|${kind}|${item?.src}`;
  const attemptOf = (kind, item) => attempts.get(attemptKey(kind, item)) || null;
  // A lock belongs to the post, not to its number: posts above may be deleted while the picture is drawn.
  const postIds = new WeakMap();
  let lastPost = 0;
  function lockOf(index, kind) {
    const { chat, chatId } = context(), message = chat?.[index];
    if (message && !postIds.has(message)) postIds.set(message, ++lastPost);
    return `${chatId}|${message ? postIds.get(message) : 'none'}|${kind}`;
  }

  // Posts whose picture is being drawn. The player may open another chat and come back: the Tavern reads the chat
  // from the disk again, and the same post is a new object then. `watched`: where a post stood, `moved`: what it is now.
  const watched = new Map(), moved = new WeakMap();
  const alive = message => { while (moved.has(message)) message = moved.get(message); return message; };
  const whereIs = message => context()?.chat?.indexOf(alive(message)) ?? -1;
  function watchPost(message) {
    const current = context(), known = watched.get(message = alive(message));
    if (known) known.runs++; // a new picture and a repeated one at once
    else watched.set(message, { runs: 1, chat: markChat(current), post: markPost(message, current.chat.indexOf(message)) });
  }
  function forgetPost(message) {
    const known = watched.get(message = alive(message));
    if (known && !--known.runs) watched.delete(message);
  }
  function followPosts() {
    const current = context();
    for (const [message, origin] of [...watched]) {
      if (current.chat?.includes(message)) continue;
      const at = sameChat(origin.chat, current) ? findPost(current.chat, origin.post) : -1;
      if (at < 0) continue;
      const found = current.chat[at], all = works.get(message);
      moved.set(message, found); watched.delete(message); watched.set(found, origin);
      if (postIds.has(message)) postIds.set(found, postIds.get(message)); // the lock stays the same
      if (!all) continue;
      works.delete(message); works.set(found, all);
      for (const work of all.values()) if (work.repeats) work.repeats = slotsOf(found)?.[work.kind]?.versions?.find(version => version.src === work.repeats.src) || null;
    }
  }

  // What is being drawn, by the post and the format. It is kept with the post itself, whose number may change.
  const works = new Map();
  let clockTimer = null;
  /** step null: the work is over. `repeats`: the version whose place is taken by the new one.
   *  `again`: a picture drawn again. A new one may be on its way for the same format, each has a square of its own. */
  function showWork(message, kind, step, stop = null, again = false) {
    if (!message) return;
    message = alive(message);
    const key = again ? kind + ' again' : kind, all = works.get(message) || new Map(), work = all.get(key);
    if (!step) { if (!all.delete(key)) return; if (!all.size) works.delete(message); }
    else {
      const slot = slotsOf(message)?.[kind];
      if (work) Object.assign(work, { step, stop });
      else all.set(key, { kind, route: again ? REPEATED : NEW_PICTURE, step, stop, since: Date.now(), swipe: Number(message.swipe_id) || 0, repeats: slot?.versions?.[slot.selected] || null });
      works.set(message, all);
    }
    clearInterval(clockTimer); clockTimer = null;
    if (works.size) clockTimer = setInterval(() => { for (const view of mounted.values()) for (const { sight } of view.works.values()) sight.tick(); }, 1000);
    const index = context()?.chat?.indexOf(message) ?? -1;
    if (index >= 0) paintPost(index);
  }
  function paintWorks(view) {
    const now = works.get(view.message), here = Number(view.message.swipe_id) || 0;
    for (const [key, shown] of view.works) {
      const work = now?.get(key);
      if (work === shown.work && work.swipe === here) continue;
      (shown.shell || shown.sight.node).remove(); view.works.delete(key);
    }
    const last = new Map(); // the lowest square under a card
    if (now) for (const [key, work] of now) {
      if (work.swipe !== here) continue; // drawn for another swipe of this post
      const kind = work.kind;
      let shown = view.works.get(key);
      if (!shown) view.works.set(key, shown = { work, sight: stepsView(doc, work), shell: null });
      shown.sight.update();
      const card = view.cards.get(kind), taken = card && [...view.works.values()].some(other => other !== shown && other.sight.node.parentNode === card.shelf);
      const over = card && !card.collapsed && card.item === work.repeats && !taken;
      // Over the old picture, or a row of its own: next to a folded card, or when there is no picture yet.
      if (over) { shown.shell?.remove(); shown.shell = null; if (shown.sight.node.parentNode !== card.shelf) card.shelf.append(shown.sight.node); }
      else {
        if (!shown.shell) { shown.shell = element('section', 'card is-work'); shown.shell.append(shown.sight.node); }
        else if (shown.sight.node.parentNode !== shown.shell) shown.shell.append(shown.sight.node);
        const above = last.get(kind) || card?.node;
        if (above ? above.nextSibling !== shown.shell : !shown.shell.parentNode) above ? above.after(shown.shell) : view.gallery.append(shown.shell);
        last.set(kind, shown.shell);
      }
    }
  }

  function closePromptPopup() {
    const previous = promptPopup;
    previous?.areas?.destroy();
    previous?.node.remove();
    promptPopup = null;
    if (previous?.type === 'editor' && previous.anchor?.isConnected) {
      previous.anchor.focus({preventScroll:true});
    }
  }

  function requestClosePromptPopup() {
    if (promptPopup?.type === 'editor') {
      if (promptPopup.closeStyleNaming?.()) return false;
      if (promptPopup.isDirty?.() && !host.confirm('Промпт или стиль изменены. Отменить правки и закрыть окно?')) return false;
    }
    closePromptPopup();
    return true;
  }

  function positionEditorModal(node) {
    const vp = host.visualViewport;
    node.style.setProperty('--ms-editor-left', `${vp?.offsetLeft ?? 0}px`);
    node.style.setProperty('--ms-editor-top', `${vp?.offsetTop ?? 0}px`);
    node.style.setProperty('--ms-editor-width', `${vp?.width ?? host.innerWidth}px`);
    node.style.setProperty('--ms-editor-height', `${vp?.height ?? host.innerHeight}px`);
    if (!node.isConnected) doc.body.append(node);
  }

  function showPromptPopup(anchor, prompt, label, sources = null) {
    closeToolsMenu();
    if (!requestClosePromptPopup()) return null;
    const { node, root } = component('prompt-preview');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', label);
    const title = element('div', 'prompt-title', label);
    const text = element('div', 'prompt-text', String(prompt || 'Промпт отсутствует.'));
    const actions = element('div', 'prompt-actions');
    const close = element('button', '', 'Закрыть');
    close.addEventListener('click', () => requestClosePromptPopup());
    actions.append(close);
    if(Array.isArray(sources)&&sources.length){
      const picker=element('select','prompt-source-select');
      picker.setAttribute('aria-label','Выбрать этап сохранённого промпта');
      for(const item of sources){
        const option=element('option','',item.label);option.value=item.id;picker.append(option);
      }
      picker.value=sources.find(item=>item.id==='final')?.id||sources[0].id;
      const selected=sources.find(item=>item.id===picker.value);
      text.textContent=selected?.text||'Промпт отсутствует.';
      picker.addEventListener('change',()=>{
       const current=sources.find(item=>item.id===picker.value);
       text.textContent=current?.text||'Промпт отсутствует.';
      });
      root.append(title,picker,text,actions);
    }else root.append(title,text,actions);
    positionPopup(node, anchor);
    promptPopup = { node, anchor, text, type: 'preview' };
    return text;
  }

  /** `attempt`: the edited prompt of a stopped or failed picture. It opens instead of the saved one. */
  function showPromptEditor(anchor, index, kind, saved, { previewOnly = false, attempt = null, item = null } = {}) {
    const config = attempt || saved;
    closeToolsMenu();
    if (!requestClosePromptPopup()) return null;
    const { node, root } = component('editor-modal');
    const label = `Промпт и стиль · ${LABEL[kind]}`;
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', label);

    const windowPanel = element('section', 'editor-window');
    const head = element('div', 'editor-head');
    const heading = element('strong', '', label);
    const closeX = element('button', 'close-x', '×');
    closeX.title = 'Закрыть';
    closeX.setAttribute('aria-label', 'Закрыть редактор');
    closeX.addEventListener('click', () => requestClosePromptPopup());
    head.append(heading, closeX);
    const body = element('div', 'editor-body');
    const inputs = element('div', 'prompt-inputs');

    const promptField = element('div', 'prompt-field');
    const promptLabel = element('label', '', 'Промпт картинки');
    const promptArea = doc.createElement('textarea');
    promptArea.value = String(config?.prompt || '');
    promptArea.spellcheck = false;
    const promptHelp = element('small', '', 'Исправляй детали сцены и текст. Для перегенерации не нужно заново обращаться к режиссёру.');
    promptField.append(promptLabel, promptArea, promptHelp);

    const extension = getExtension?.();
    const styles = () => extension?.listImageStyles?.() || [];
    const initialStyle = clone(config?.spImagenDirect?.style || {id:'', name:'Без стиля', value:''});
    let chosenStyle = clone(initialStyle), chosenPreset = null;
    const styleField = element('div', 'prompt-field');
    const styleLabel = element('label', '', 'Стиль только для этой картинки');
    const styleChoices = element('div', 'editor-style-row');
    const styleSelect = doc.createElement('select');
    styleSelect.setAttribute('aria-label', 'Выбрать стиль из сохранённых');
    const styleInput = doc.createElement('textarea');
    styleInput.value = String(initialStyle.value || '');
    styleInput.spellcheck = false;
    styleInput.placeholder = 'Например: warm colors, soft lineart, watercolor textures';
    const styleHelp = element('small', '', 'Сохранённый пресет применяет также модель, негатив и настройки. Свой текст сохраняет параметры этой картинки. Общий активный пресет не изменится.');
    const saveStyle = element('button', 'editor-save-style', '+ Добавить этот стиль в мои стили');
    saveStyle.disabled = previewOnly;

    function refreshStyles(selected = 'current') {
      const choices=[['current','Стиль этой картинки'],['none','Без стиля'],['manual','Свой текст'],...styles().map(style=>['saved:'+style.id,(isFavorite(style)?'★ ':'')+style.name])];
      const existing=new Map([...styleSelect.options].map(option=>[option.value,option]));
      for(const [position,[id,name]] of choices.entries()){
        let option=existing.get(id);if(!option){option=doc.createElement('option');option.value=id;}
        if(option.textContent!==name)option.textContent=name;
        if(styleSelect.children[position]!==option)styleSelect.insertBefore(option,styleSelect.children[position]||null);existing.delete(id);
      }
      for(const option of existing.values())option.remove();
      styleSelect.value = selected;
      if (styleSelect.selectedIndex < 0) styleSelect.value = 'manual';
    }
    refreshStyles();
    styleSelect.addEventListener('change', () => {
      if (styleSelect.value === 'current') chosenStyle = clone(initialStyle);
      else if (styleSelect.value === 'none') chosenStyle = {id:'', name:'Без стиля', value:''};
      else if (styleSelect.value.startsWith('saved:')) {
        chosenStyle = clone(styles().find(style => `saved:${style.id}` === styleSelect.value) || {id:'',name:'Без стиля',value:''});
        delete chosenStyle.picture; delete chosenStyle.favorite;
      } else return;
      chosenPreset=styleSelect.value.startsWith('saved:')?clone(chosenStyle.preset||null):null;
      styleInput.value = chosenStyle.value;
      showStyleFace();
    });
    styleInput.addEventListener('input', () => {
      chosenStyle = {id:'', name:'Свой стиль', value:styleInput.value};
      // Own text keeps the settings of this picture, as the hint under the field says: the model of the saved style no longer comes with it.
      chosenPreset = null;
      styleSelect.value = 'manual';
      showStyleFace();
    });
    // The picture the player has put on this style in «Стили».
    const styleFace = element('img', 'editor-style-face');
    styleFace.alt = ''; styleFace.hidden = true;
    styleFace.addEventListener('error', () => { styleFace.hidden = true; });
    function showStyleFace() {
      const id = styleSelect.value.startsWith('saved:') ? styleSelect.value.slice(6) : styleSelect.value === 'current' ? initialStyle.id : '';
      const path = stylePicture(id && styles().find(style => style.id === id));
      styleFace.hidden = !path;
      if (path) styleFace.src = '/' + path; else styleFace.removeAttribute('src');
    }
    showStyleFace();
    styleChoices.append(styleFace, styleSelect);
    styleField.append(styleLabel, styleChoices, styleInput, styleHelp, saveStyle);

    const note = element('p', 'prompt-note', previewOnly
      ? 'Учебный режим: изменение полей не отправляет запрос в NovelAI и не сохраняется.'
      : attempt ? 'Здесь твои правки из прошлой попытки, она не дошла до картинки.'
        : 'После перегенерации новая версия появится в галерее поста, сохранив обновлённые промпт и стиль.');
    note.setAttribute('role', 'status');
    inputs.append(promptField, styleField, note);
    if (attempt) {
      const original = element('button', 'editor-save-style', 'Вернуть промпт этой картинки');
      original.addEventListener('click', () => {
        attempts.delete(attemptKey(kind, item)); closePromptPopup();
        showPromptEditor(anchor, index, kind, saved, { previewOnly, item });
      });
      inputs.append(original);
    }
    body.append(inputs);

    const foot = element('div', 'editor-footer');
    const cancel = element('button', '', 'Отмена');
    const rerun = element('button', 'editor-primary', previewOnly ? 'Перегенерировать (пример)' : 'Перегенерировать');
    cancel.addEventListener('click', () => requestClosePromptPopup());
    foot.append(cancel, rerun);
    windowPanel.append(head, body, foot);

    const styleSaveLayer = element('div', 'editor-style-save-panel');
    styleSaveLayer.hidden = true;
    const styleSaveCard = element('section', 'editor-style-save-card');
    const styleSaveTitle = element('h3', '', 'Сохранить стиль в список');
    const nameLabel = element('label', '', 'Название нового стиля');
    const styleName = doc.createElement('input');
    styleName.type = 'text';
    styleName.placeholder = 'Например: Тёплая акварель';
    nameLabel.append(styleName);
    const styleSaveActions = element('div', 'prompt-actions');
    const styleSaveCancel = element('button', '', 'Отмена');
    const styleSaveConfirm = element('button', 'editor-primary', 'Сохранить стиль');
    styleSaveActions.append(styleSaveCancel, styleSaveConfirm);
    styleSaveCard.append(styleSaveTitle, nameLabel, styleSaveActions);
    styleSaveLayer.append(styleSaveCard);
    windowPanel.append(styleSaveLayer);
    root.append(windowPanel);

    const closeStyleNaming = () => {
      if (styleSaveLayer.hidden) return false;
      styleSaveLayer.hidden = true;
      saveStyle.focus({preventScroll:true});
      return true;
    };
    styleSaveCancel.addEventListener('click', closeStyleNaming);
    saveStyle.addEventListener('click', () => {
      if (!styleInput.value.trim()) {
        host.toastr?.warning?.('Сначала введи текст стиля.', 'SP Imagen');
        styleInput.focus(); return;
      }
      styleName.value = chosenStyle.name === 'Свой стиль' || chosenStyle.name === 'Без стиля'
        ? '' : (chosenStyle.name || '');
      styleSaveLayer.hidden = false;
      styleName.focus({preventScroll:true});
    });
    styleSaveConfirm.addEventListener('click', () => {
      try {
        if (previewOnly) return;
        const saved = extension?.saveImageStyle?.({name:styleName.value, value:styleInput.value,preset:chosenPreset||(config?.spImagenDirect?.settings?{provider:config.spImagenDirect.provider||'novelai',settings:config.spImagenDirect.settings}:undefined)});
        if (!saved) throw new Error('Сохранение стиля недоступно.');
        chosenStyle = clone(saved);chosenPreset=clone(saved.preset||null);
        refreshStyles(`saved:${saved.id}`); showStyleFace();
        styleSaveLayer.hidden = true;
        saveStyle.focus({preventScroll:true});
        host.toastr?.success?.('Стиль добавлен в раздел «Стили».', 'SP Imagen');
      } catch (error) { host.toastr?.error?.(String(error?.message || error), 'SP Imagen'); }
    });

    // The post, not its number: a post above may be deleted while the window is open, and the paid picture would go to the next one.
    const post = context().chat?.[index];
    const postNow = () => {
      const chat = context().chat || [], at = post ? chat.indexOf(post) : -1;
      if (at >= 0) return at;
      // Read from the disk again, the same post is a new object: its time and text tell it.
      const same = chat[index];
      if (post && same && same.send_date === post.send_date && sameWords(same.mes, post.mes)) return index;
      throw Object.assign(new Error('Этого поста больше нет на прежнем месте. Закрой окно и открой промпт у нужного поста заново.'), { gone: true });
    };
    const areasMap = clone(config?.spImagenAreas) || {};
    // In the guide nothing is asked from the library or the model.
    const areas = mountPromptAreas(promptArea, { map: areasMap, kind, doc, isLocked: () => running || previewOnly && 'Это пример из гайда, здесь ничего не меняется.',
      getTools: async () => previewOnly || guideDemo ? null : await extension?.promptTools?.(),
      facts: [config?.aspect_ratio], story: () => { let at = -1; try { at = postNow(); } catch {} return collectPostPrompts(at >= 0 ? context().chat[at] : null).parsedScene; } });
    let initialPrompt = promptArea.value;
    let initialStyleText = styleInput.value;
    let running = false, keptStyle = initialStyle;
    const lock = lockOf(index, kind);
    const isDirty = () => !running && (areas.dirty || promptArea.value !== initialPrompt || styleInput.value !== initialStyleText
      || String(chosenStyle.id || '') !== String(keptStyle.id || '')
      || String(chosenStyle.name || '') !== String(keptStyle.name || ''));
    const setRunning = value => {
      running = value;
      rerun.textContent = value ? 'Остановить' : 'Перегенерировать';
      cancel.textContent = value ? 'Свернуть' : 'Отмена';
      cancel.title = value ? 'Картинка дорисуется без этого окна' : '';
      promptArea.readOnly = styleInput.readOnly = value;
      styleSelect.disabled = saveStyle.disabled = value;
    };
    rerun.addEventListener('click', async event => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (previewOnly || guideDemo) {
        note.textContent = 'В обычном режиме появится новая версия картинки. Здесь это только пример, без генерации.';
        return;
      }
      if (running) { pressStop(lock); return; }
      const wait = areas.settle();
      if (wait) { note.textContent = wait; promptArea.addEventListener('input', () => { if (note.textContent === wait) note.textContent = ''; }, { once: true }); return; }
      try {
        const next = clone(config) || {};
        next.prompt = promptArea.value.trim();
        next.spImagenAreas = clone(areasMap);
        if (!next.prompt) throw new Error('Промпт не может быть пустым.');
        next.spImagenDirect ||= {version:1, provider:'novelai', settings:{}};
        next.spImagenDirect.style = {...clone(chosenStyle), value:styleInput.value.trim()};
        if(chosenPreset){next.spImagenDirect.provider=chosenPreset.provider;next.spImagenDirect.settings=clone(chosenPreset.settings);}
        // Asked before the note about the paid request: nothing is ordered for a post that is gone.
        const at = postNow();
        setRunning(true);
        note.textContent = 'Рисую новую версию. Остановить можно, но запрос уже отправлен: сервис может списать за него оплату.';
        await regenerate(at, kind, next);
        if (promptPopup?.node === node) closePromptPopup();
      } catch (error) {
        setRunning(false);
        // The edits are kept for the next time, so closing the window must not ask about losing them.
        if (attemptOf(kind, item)) { initialPrompt = promptArea.value; initialStyleText = styleInput.value; keptStyle = clone(chosenStyle); }
        // Nothing was ordered for a post that is gone: its words alone.
        note.textContent = error?.stopped ? 'Остановлено. Промпт на месте: поправь его и запусти снова.' : error?.gone ? String(error.message) : 'Картинка не получилась. ' + String(error?.message || error) + ' Промпт на месте, его можно поправить и отправить снова.';
        // The open editor says it itself.
        if (promptPopup?.node !== node) tellFailure(error);
      }
    });
    positionEditorModal(node);
    promptPopup = {node, anchor, text:promptArea, type:'editor', isDirty, closeStyleNaming, areas};
    closeX.focus({preventScroll:true});
    return promptArea;
  }

  function toggleToolsMenu(view) {
    const wasOpen = openMenu?.toggle === view.toggle;
    closeToolsMenu();
    if (!requestClosePromptPopup()) return;
    if (wasOpen) return;
    if (guideDemo?.view === view && guideDemo.clearOnStar) {
      guideDemo.marker?.remove();
      guideDemo.marker = null;
      guideDemo.clearOnStar = false;
    }

    // Reconcile the indicators on demand as well, e.g. after a restored browser backup.
    const live=context();
    if(live.chat?.[view.index]!==view.message)return;
    updatePostPromptIcon(view,slotsOf(view.message));
    updatePostDraftControls(view);
    const { node, root } = component('floating');
    if(guideDemo?.view!==view){
      const draft=readPostDraft(live,view.index);
      if(draft){
        const resume=element('button','option recovery-option','↪ Продолжить черновик');
        resume.addEventListener('click',()=>{
          closeToolsMenu(true);
          void executeCommand('sp_ness_resume_post',view);
        });
        root.append(resume);
      }
      if(promptSources(view,slotsOf(view.message)).length){
        const inspect=element('button','option recovery-option','▤ Сохранённые промпты');
        inspect.addEventListener('click',()=>{
          closeToolsMenu(true);
          if(context().chat?.[view.index]!==view.message)return;
          const actual=promptSources(view,slotsOf(view.message));
          if(actual.length)showPromptPopup(view.promptButton||view.toggle,actual[0].text,'Промпты этого RP-поста',actual);
        });
        root.append(inspect);
      }
    }
    const available=getExtension?.()?.getVisibleGenerationProfiles?.()||KINDS.map(id=>({id,name:LABEL[id]}));
    if(!available.length){const note=element('div','menu-empty','Включи хотя бы один профиль в настройках SP Imagen.');root.append(note);}
    for (const item of available) {
      const kind=item.id;
      if(!validKind(kind))continue;
      // Per-click lettering choice is ephemeral; this switch affects no saved RP text.
      // It has no listeners outside this menu and never writes chat settings.
      const toggleable = (item.builtIn !== false) && ['comic','story_page'].includes(item.baseKind||kind);
      const row = toggleable ? element('div','option-row') : root;
      const option = element('button', 'option format-option');
      const sign = element('span','format-sign');sign.append(formatGlyph(item.builtIn===false?'custom':(item.baseKind||kind),22));
      const words = element('span','format-words');
      words.append(element('strong','',item.name||LABEL[kind]),element('small','',FORMAT_HINTS[item.builtIn===false?'':(item.baseKind||kind)]||'Свой профиль'));
      option.append(sign,words);
      let showText = true;
      option.addEventListener('click', () => {
        closeToolsMenu(true);
        // Training uses the REAL profile menu but never runs a model or saves chat data.
        if (guideDemo?.view === view) {
          guideDemo.kind = kind;
          return;
        }
        if (context().chat?.[view.index] === view.message) {
          void executeCommand('sp_ness_generate_at', view, kind, showText);
        }
      });
      row.append(option);
      if(toggleable){
        const toggle=element('label','text-mode-toggle');
        toggle.title='Переключает наличие реплик и надписей только для следующей генерации.';
        const input=element('input');input.type='checkbox';input.checked=true;
        input.setAttribute('aria-label','Показывать текст на изображении · '+(item.name||LABEL[kind]));
        const track=element('span','text-track');
        const label=element('span','text-mode-label','Текст');
        input.addEventListener('change',()=>{
          showText=input.checked;
          label.textContent=showText?'Текст':'Без текста';
        });
        toggle.append(input,track,label);
        const textHelp=element('button','menu-help','?');
        textHelp.title='Что делает текст в комиксе';textHelp.setAttribute('aria-label','Справка: текст и пузыри');
        textHelp.addEventListener('click',event=>{event.stopPropagation();openExplanation('Текст в комиксе','«Текст» разрешает режиссёру использовать установленные в RP реплики и надписи. Каждый Speech bubble привязан к панели и персонажу, а точные слова повторяются в Text: в конце промпта. «Без текста» отключает пузыри и надписи только на этот запуск.');});
        row.append(toggle,textHelp);
        root.append(row);
      }
    }

    positionPopup(node, view.toggle, { prefer: ['top', 'bottom', 'right', 'left'] });
    view.toggle.setAttribute('aria-expanded', 'true');
    openMenu = { node, toggle: view.toggle };
    root.querySelector('button')?.focus({ preventScroll: true });
  }

  function eligible(message) {
    return message && !message.is_system && typeof message.mes === 'string' && message.mes.trim()
      && message.name !== 'GlassPhone' && !message.extra?.isSmsSilent && !message.extra?.sp_imagen_transport;
  }

  function mountPost(anchor, index, message) {
    const { node, root } = component('post');
    const tools = element('div', 'post-tools');
    const toggle = element('button', 'generate', '✧');
    toggle.title = 'Создать изображение';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-expanded', 'false');
    const gallery = element('div', 'gallery');
    const view = { node, root, anchor, index, message, tools, toggle, gallery, promptButton: null, draftButton:null, discardDraftButton:null, cards: new Map(), works: new Map() };
    toggle.addEventListener('click', () => toggleToolsMenu(view));
    tools.append(toggle);
    root.append(tools, gallery);
    anchor.parentElement.append(node);
    return view;
  }

  function galleryButton(label, title, action, disabled = false) {
    const button = element('button', 'tool', label);
    button.title = title;
    button.setAttribute('aria-label', title);
    button.disabled = disabled;
    button.addEventListener('click', () => void runAction(action));
    return button;
  }

  function card(index, kind, slot, locked) {
    const section = element('section', 'card'),heading=element('button','heading'),frame=element('button','frame'),shelf=element('div','shelf'),bar=element('div','bar');
    const name=element('span','heading-title'),meta=element('span','heading-meta'),headingCount=element('span','heading-count'),chevron=element('span','heading-chevron');
    meta.append(headingCount,chevron);heading.append(name,meta);
    heading.addEventListener('click',()=>void runAction(()=>toggleCollapse(index,kind)));
    let currentItem=null,media=null,source=null;
    frame.addEventListener('click',()=>{
      if(!currentItem)return;
      if(safeUrl(currentItem.src))showImageViewer(frame,currentItem.src,media?.alt||'');
      else openLegacyRemote(currentItem.src);
    });
    const navigation=element('div','actions'),actions=element('div','actions');
    const previous=galleryButton('←','Предыдущая версия',()=>choose(index,kind,-1)),count=element('span','count'),next=galleryButton('→','Следующая версия',()=>choose(index,kind,1));
    navigation.append(previous,count,next);
    const editorButton=galleryButton('📝','Открыть промпт и стиль этой картинки',()=>showPromptEditor(
      editorButton,index,kind,guideDemo?.view?.index===index?guideSampleConfig():currentItem?.config,
      {previewOnly:guideDemo?.view?.index===index,item:currentItem,attempt:guideDemo?.view?.index===index?null:attemptOf(kind,currentItem)}
    ));
    editorButton.classList.add('prompt-edit');
    const regen=galleryButton('↻','Повторить с текущим активным стилем',()=>drawing.has(lockOf(index,kind))?pressStop(lockOf(index,kind)):regenerate(index,kind)),
      download=galleryButton('↓','Скачать',()=>saveSelected(index,kind)),
      remove=galleryButton('🗑','Удалить из галереи',()=>deleteSelected(index,kind));
    actions.append(editorButton,regen,download,remove);bar.append(navigation,actions);shelf.append(frame);section.append(heading,shelf,bar);
    function update(slot,locked){
      const selected=slot.selected,item=slot.versions[selected];if(!item)return;
      const displayName=KINDS.includes(kind)?LABEL[kind]:generationProfiles().find(p=>p.id===kind)?.name||slot.label||item?.config?.profileName||LABEL[kind];
      const collapsed=slot.collapsed!==false,label=collapsed?'Развернуть':'Свернуть',position=(selected+1)+' / '+slot.versions.length;
      currentItem=item;section.dataset.collapsed=String(collapsed);heading.title=label+' изображение';
      heading.setAttribute('aria-label',label+' '+displayName);heading.setAttribute('aria-expanded',String(!collapsed));
      if(name.textContent!==displayName)name.textContent=displayName;
      if(headingCount.textContent!==position)headingCount.textContent=position;
      chevron.textContent=collapsed?'▸':'▾';frame.hidden=collapsed;shelf.hidden=collapsed;bar.hidden=collapsed;frame.dataset.aspect=item.config?.aspect_ratio||'2:3';
      if(source!==item.src)followShape(frame,null,frame.dataset.aspect);
      if(source!==item.src||!media){
        source=item.src;const safe=safeUrl(source);
        if(!media||((media.tagName==='IMG')!==Boolean(safe))){
          media?.remove();
          media=safe?element('img'):element('span','external-image-warning');frame.append(media);
          if(safe){media.loading='lazy';followShape(frame,media);}
        }
        if(safe)media.src=source;
        else media.textContent=remoteImage(source)?'Внешнее изображение скрыто · Нажми, чтобы открыть ссылку':'Недопустимый источник изображения · исходная запись сохранена';
      }
      if(safeUrl(source))media.alt=displayName+' · версия '+(selected+1);
      count.textContent=position;previous.disabled=selected===0;next.disabled=selected===slot.versions.length-1;
      editorButton.disabled=locked||!item.config;remove.disabled=locked;
      const running=locked&&drawing.has(lockOf(index,kind)),tip=running?'Остановить генерацию':'Повторить с текущим активным стилем';
      regen.disabled=!running&&(locked||!item.config);regen.textContent=running?'■':locked?'⏳':'↻';regen.dataset.drawing=String(running);
      if(regen.title!==tip){regen.title=tip;regen.setAttribute('aria-label',tip);}
    }
    update(slot,locked);return {node:section,shelf,update};
  }

  function newestSavedPrompt(slots) {
    let latest = null;
    for (const kind of availableKinds(slots)) {
      for (const version of slots?.[kind]?.versions || []) {
        if (typeof version.config?.prompt !== 'string' || !version.config.prompt.trim()) continue;
        if (!latest || Number(version.at || 0) > Number(latest.at || 0)) latest = { ...version, kind };
      }
    }
    return latest;
  }

  function promptSources(view,slots){
    const ctx=context();
    const draft=eligible(view.message)?readPostDraft(ctx,view.index):null;
    const saved=newestSavedPrompt(slots);
    const source=collectPostPrompts(view.message,draft,saved);
    const items=[];
    if(source.finalPrompt)items.push({id:'final',label:'Итоговый промпт',text:source.finalPrompt});
    if(source.directorRaw)items.push({id:'director',label:'Ответ режиссёра · JSON / HTML',text:source.directorRaw});
    if(source.parsedScene)items.push({id:'parsed',label:'Собранные RP-посты',text:source.parsedScene});
    return items;
  }

  function updatePostPromptIcon(view, slots) {
    const sources=promptSources(view,slots);
    if (!sources.length) {
      view.promptButton?.remove();
      view.promptButton = null;
      return;
    }
    if (!view.promptButton) {
      const button=element('button','tool prompt-saved','▤');
      button.title='Просмотреть сохранённые RP-посты, ответ режиссёра и итоговый промпт';
      button.setAttribute('aria-label',button.title);
      button.addEventListener('click',()=>{
        if(guideDemo?.view===view)return;
        const actual=promptSources(view,slotsOf(context().chat?.[view.index]));
        if(actual.length)showPromptPopup(button,actual[0].text,'Промпты этого RP-поста',actual);
      });
      view.tools.append(button);view.promptButton=button;
    }
    view.promptButton.title='Сохранено этапов: '+sources.length+'. Открыть промпты этого поста';
    view.promptButton.setAttribute('aria-label',view.promptButton.title);
    view.promptButton.hidden=guideDemo?.view===view;
  }

  function updatePostDraftControls(view) {
    const current=context();
    const draft=eligible(view.message) ? readPostDraft(current,view.index) : null;
    if(!draft){
      view.draftButton?.remove();view.draftButton=null;
      view.discardDraftButton?.remove();view.discardDraftButton=null;
      return;
    }
    const stage=draft.final?.config?.prompt?'готовый промпт':draft.review?'сцена и персонажи':'сбор сцены';
    if(!view.draftButton){
      const button=element('button','tool draft-resume','↪');
      button.addEventListener('click',()=>void executeCommand('sp_ness_resume_post',view));
      view.tools.insertBefore(button,view.toggle);view.draftButton=button;
    }
    view.draftButton.hidden=guideDemo?.view===view;
    view.draftButton.title='Продолжить · '+stage+' (без повторной подготовки сохранённых этапов)';
    view.draftButton.setAttribute('aria-label',view.draftButton.title);
    if(!view.discardDraftButton){
      const button=element('button','tool draft-discard','×');
      button.title='Удалить черновик этого RP-поста';
      button.setAttribute('aria-label',button.title);
      button.addEventListener('click',()=>void runAction(async()=>{
        if(guideDemo?.view===view)return;
        const live=context();
        if(live.chat?.[view.index]!==view.message)return;
        if(!host.confirm('Удалить сохранённый черновик этого поста? Картинки в галерее останутся.'))return;
        discardPostDraft(live,view.index);
      }));
      view.tools.append(button);view.discardDraftButton=button;
    }
    view.discardDraftButton.hidden=guideDemo?.view===view;
  }

  function updatePost(view, slots, chatId) {
    view.tools.hidden = !eligible(view.message);
    updatePostPromptIcon(view, slots);
    updatePostDraftControls(view);
    for (const kind of availableKinds(slots)) {
      const slot = slots?.[kind];
      const item = slot?.versions?.[slot.selected];
      const previous = view.cards.get(kind);
      if (!item) {
        previous?.node.remove();
        view.cards.delete(kind);
        continue;
      }
      const lock = lockOf(view.index, kind), locked = busy.has(lock), running = drawing.has(lock);
      const count = slot.versions.length;
      if (previous?.item === item && previous.selected === slot.selected && previous.count === count && previous.locked === locked && previous.running === running && previous.collapsed === (slot.collapsed!==false)) continue;
      const mountedCard=previous||card(view.index,kind,slot,locked);
      if(previous)mountedCard.update(slot,locked);
      else {
        const order=availableKinds(slots),nextKind=order.slice(order.indexOf(kind)+1).find(key=>view.cards.has(key));
        view.gallery.insertBefore(mountedCard.node, view.cards.get(nextKind)?.node ?? null);
      }
      Object.assign(mountedCard,{item,selected:slot.selected,count,locked,running,collapsed:slot.collapsed!==false});view.cards.set(kind,mountedCard);
    }
    paintWorks(view);
    view.gallery.hidden = !view.cards.size && !view.works.size;
    view.node.hidden = view.tools.hidden && view.gallery.hidden;
    if (view.tools.hidden && openMenu?.toggle === view.toggle) closeToolsMenu();
  }

  function unmountPost(view) {
    if (guideDemo?.view === view) endGuideDemo();
    if (openMenu?.toggle === view.toggle) closeToolsMenu();
    view.node.remove();
  }

  function paintPost(index){
    const current=context(),view=mounted.get(index);
    if(!view||!view.node.isConnected||!view.anchor.isConnected||view.message!==current.chat?.[index]){paint();return;}
    updatePost(view,slotsOf(view.message),current.chatId);
  }

  function onDraftChanged({chat,chatId,index,message}){
    const current=context();
    if(current.chat!==chat||current.chatId!==chatId||current.chat?.[index]!==message)return;
    paintPost(index);
  }

  function paint() {
    painting=true;
    try { paintPosts(); } finally { painted(); }
  }
  function paintPosts() {
    const current = context();
    const chat = current?.chat;
    const chatElement = doc.getElementById('chat');
    if (!Array.isArray(chat) || !chatElement) return;
    const first = Math.max(0, chat.length - shownPosts());
    for (const [index, view] of mounted) {
      if ((index >= first || revealed.has(view.message)) && view.node.isConnected && view.anchor.isConnected && view.message === chat[index]) continue;
      unmountPost(view);
      mounted.delete(index);
    }
    // One walk over the chat instead of a search through all of it for every post.
    const posts = new Map();
    for (const node of chatElement.querySelectorAll('.mes[mesid]')) if (!posts.has(node.getAttribute('mesid'))) posts.set(node.getAttribute('mesid'), node);
    const older = [...revealed].map(message => chat.indexOf(message)).filter(index => index >= 0 && index < first);
    for (const index of [...older, ...Array.from({ length: chat.length - first }, (_, at) => first + at)]) {
      const messageElement = posts.get(String(index));
      const anchor = messageElement?.querySelector('.mes_text');
      if (!anchor) continue;
      const message = chat[index];
      const slots = slotsOf(message);
      let view = mounted.get(index);
      if (view && view.anchor !== anchor) {
        unmountPost(view);
        mounted.delete(index);
        view = null;
      }
      if (!view) {
        if (!eligible(message) && !availableKinds(slots).some(kind => slots?.[kind]?.versions?.length)) continue;
        view = mountPost(anchor, index, message);
        mounted.set(index, view);
      }
      updatePost(view, slots, current.chatId);
    }
    postCleanup.remember();
  }

  // Guide UI is transient DOM only. No chat metadata, message extras, network calls or real generation.
  function guidePromptSources() {
    // A complete, harmless teaching example of the real three-stage pipeline.
    const parsed='Мира сидит у окна с чашкой чая. На ней голубая рубашка. Свет падает на стол.';
    const data={schema:'sp-imagen-slots-v1',aspect_ratio:'2:3',opening:'single cinematic illustration',scene:'sunlit cafe, medium shot, Mira sitting at a table beside a window',borders:'',bubbles:[],characters:[{subject:'girl',name:'Mira',appearance:'adult woman, blue eyes',wardrobe:'blue shirt',action:'holding a ceramic cup, looking out the window'}],lettering:[]};
    return [
      {id:'final',label:'Итоговый промпт',text:'1girl, '+data.opening+'; '+data.scene+' | girl, Mira, adult woman, blue eyes; blue shirt; holding a ceramic cup, looking out the window'},
      {id:'director',label:'Ответ режиссёра · JSON',text:JSON.stringify(data,null,2)},
      {id:'parsed',label:'Собранные RP-посты',text:parsed}
    ];
  }
  function guideSampleConfig() {
    return {
      prompt: guidePromptSources()[0].text,
      aspect_ratio: '2:3',
      image_size: '1K',
      spImagenDirect: { style: { id: '', name: 'Учебный стиль', value: 'warm colors, soft lineart' } },
    };
  }

  function guideResult(view) {
    // Prefer the actual gallery only if its saved version can open the editor.
    // Older images may have no saved config; give the tour a safe demo instead.
    if (view.cards.size && view.gallery.querySelector('.prompt-edit:not(:disabled)')) return view.gallery;
    if (!guideDemo.result) {
      const example = element('div', 'card guide-result');
      example.append(element('div', 'heading', 'Готовая картинка — учебный пример'));
      example.append(element('p', '', 'Здесь появится изображение после генерации.'));
      const actions = element('div', 'actions');
      const edit = element('button', 'tool prompt-edit', '📝');
      edit.title = 'Изменить промпт и стиль этой картинки';
      edit.setAttribute('aria-label', edit.title);
      edit.addEventListener('click', () => showPromptEditor(edit, view.index,
        guideDemo?.kind || 'snapshot', guideSampleConfig(), { previewOnly: true }));
      actions.append(edit, element('span', '', '←  1 / 1  →      ↻   ↓   🗑'));
      example.append(actions);
      view.root.append(example);
      guideDemo.result = example;
    }
    return guideDemo.result;
  }

  function endGuideDemo() {
    if (!guideDemo) return;
    const demo = guideDemo;
    guideDemo = null;
    closeToolsMenu();
    closePromptPopup();
    demo.marker?.remove();
    demo.resume?.remove();
    demo.result?.remove();
    if (demo.view?.promptButton) demo.view.promptButton.hidden = false;
    if (demo.view?.draftButton) demo.view.draftButton.hidden = false;
    if (demo.view?.discardDraftButton) demo.view.discardDraftButton.hidden = false;
    if (demo.extraMount && mounted.get(demo.view.index) === demo.view) {
      unmountPost(demo.view);
      mounted.delete(demo.view.index);
    }
  }

  function currentGuideView() {
    if (guideDemo && context().chat === guideDemo.chat && context().chatId === guideDemo.chatId
       && guideDemo.view.node.isConnected && context().chat?.[guideDemo.view.index] === guideDemo.view.message) {
      return guideDemo.view;
    }
    endGuideDemo();
    paint();
    let view = [...mounted.values()].reverse().find(candidate => eligible(candidate.message) && !candidate.tools.hidden);
    let extraMount = false;
    if (!view) {
      // A long conversation may have its newest visible RP message outside the usual ten-post gallery window.
      const current = context(), chatElement = doc.getElementById('chat');
      for (let index = (current.chat?.length || 0) - 1; index >= 0; index--) {
        const message = current.chat[index];
        if (!eligible(message)) continue;
        const anchor = chatElement?.querySelector(`.mes[mesid="${index}"] .mes_text`);
        if (!anchor) continue;
        view = mountPost(anchor, index, message);
        mounted.set(index, view);
        updatePost(view, slotsOf(message), current.chatId);
        extraMount = true;
        break;
      }
    }
    if (!view) return null;
    guideDemo = { view, chat: context().chat, chatId: context().chatId, marker: null,
      result: null, resume: null, kind: 'snapshot', clearOnStar: false, extraMount };
    if (view.promptButton) view.promptButton.hidden = true;
    if (view.draftButton) view.draftButton.hidden = true;
    if (view.discardDraftButton) view.discardDraftButton.hidden = true;
    return view;
  }

  function guideStep(section) {
    const view = currentGuideView();
    if (!view) return null;
    if(section!=='post-resume'&&guideDemo.resume){guideDemo.resume.remove();guideDemo.resume=null;}
    if (section === 'post-star') {
      closeToolsMenu(); closePromptPopup();
      return view.toggle;
    }
    if (section === 'post-formats' || section === 'post-formats-text') {
      if (openMenu?.toggle !== view.toggle) toggleToolsMenu(view);
      const root=openMenu?.node.shadowRoot;
      return section === 'post-formats-text'
        ? root?.querySelector('.text-mode-toggle') ?? root?.querySelector('.option') ?? null
        : root?.querySelector('.option') ?? null;
    }
    if (section === 'post-saved' || section === 'post-view' || section === 'post-stages') {
      if (!guideDemo.marker) {
        const marker = element('button', 'tool guide-saved', '▤');
        marker.title = 'Учебный значок сохранённого промпта';
        marker.setAttribute('aria-label', marker.title);
        marker.addEventListener('click', () => showPromptPopup(marker,
          guidePromptSources()[0].text, 'Учебный промпт · Snapshot', guidePromptSources()));
        view.tools.append(marker);
        guideDemo.marker = marker;
      }
      if (section === 'post-view' || section === 'post-stages') {
        const text=promptPopup?.text || showPromptPopup(guideDemo.marker, guidePromptSources()[0].text, 'Учебный промпт · Snapshot', guidePromptSources());
        return section==='post-stages' ? promptPopup?.node.shadowRoot?.querySelector('.prompt-source-select') || text : text;
      }
      closePromptPopup();
      return guideDemo.marker;
    }
    if (section === 'post-replace') {
      closePromptPopup(); closeToolsMenu();
      guideDemo.clearOnStar = true;
      return view.toggle;
    }
    if (section === 'post-cleared') {
      return openMenu?.node.shadowRoot?.querySelector('.option') ?? view.toggle;
    }
    if (section === 'post-result') {
      closeToolsMenu(); closePromptPopup();
      return guideResult(view);
    }
    if(section==='post-resume'){
      closeToolsMenu();closePromptPopup();
      if(!guideDemo.resume){
        const button=element('button','tool draft-resume guide-resume','↪');
        button.title='Продолжить · учебный пример (без генерации)';
        button.setAttribute('aria-label',button.title);
        button.addEventListener('click',()=>showPromptPopup(button,guidePromptSources()[0].text,'Учебный промпт · Snapshot',guidePromptSources()));
        view.tools.insertBefore(button,view.toggle);guideDemo.resume=button;
      }
      return guideDemo.resume;
    }
    if (section === 'post-edit') {
      closeToolsMenu(); closePromptPopup();
      const result = guideResult(view);
      const button = result.querySelector('.prompt-edit:not(:disabled)');
      return button;
    }
    if (section === 'post-editor') {
      // Coming back from a later step: the editor is closed by then.
      if (!promptPopup) guideResult(view).querySelector('.prompt-edit:not(:disabled)')?.click();
      return promptPopup?.node ?? null;
    }
    return view.toggle;
  }

  /** `made`: the variant of the reply the picture was drawn for, see reply-variant.js. */
  async function publish(index, kind, item, made = null, again = false) {
    if (!(validKind(kind)||validCustomId(kind)) || !safeUrl(item?.src)) throw new Error('Неверный слот или адрес изображения.');
    const current = context();
    const originalChat = current.chat, originalId = current.chatId;
    let message = originalChat?.[index];
    // A post that was hidden while its picture was drawn still gets it.
    if (!message || !(made ? typeof message.mes === 'string' : eligible(message))) throw new Error('Целевой RP-пост не найден.');
    // Posts above may be deleted while the file is being saved: the picture follows its own post.
    const place = () => context().chat === originalChat && context().chatId === originalId ? originalChat.indexOf(alive(message)) : -1;
    const left = (text, src) => Object.assign(new Error(text), { code: CHAT_LEFT, src });
    const extension = getExtension?.();
    // File saving is outside the text/image API deadlines. Give it a bounded
    // wait too, so a disconnected backend cannot indefinitely hold the lock.
    const storedSrc = typeof extension?.persistImageSource === 'function'
      ? await withOperationDeadline(
          () => extension.persistImageSource(item.src),
          60000,
          'Сохранение файла изображения не подтвердилось за 60 секунд. Проверь соединение и попробуй снова.',
          { code: 'SP_IMAGEN_FILE_TIMEOUT' }
        )
      : item.src;
    if (!safeUrl(storedSrc) || /^data:/i.test(storedSrc)) throw new Error('SP Imagen не смог сохранить PNG как файл SillyTavern. Встраивание большого base64 в чат запрещено, чтобы не расходовать память.');
    if (place() < 0) {
      throw left('Чат изменился до сохранения картинки.', storedSrc);
    }
    message = alive(message);
    const { home, swipe } = homeOf(message, made);
    const hadExtra = Boolean(home.extra);
    const previous = hadExtra && Object.hasOwn(home.extra, STORE)
      ? JSON.parse(JSON.stringify(home.extra[STORE])) : undefined;
    const draft = home.extra?.sp_imagen_post_draft_v1;
    const storedItem = { ...item, src: storedSrc, ...(swipe === undefined ? {} : { swipe }) };
    try {
      migrateMessage(home);
      const slots = slotsOf(home, true);
      if(!slots[kind]||!Array.isArray(slots[kind].versions))
        slots[kind]={versions:[],selected:0,collapsed:true};
      slots[kind].label=String(item?.config?.profileName||slots[kind].label||LABEL[kind]);
      addVersion(slots[kind], storedItem);
      showWork(message, kind, null, null, again); // the picture itself is here now, the chat goes on being saved
      if (swipe !== undefined && !again) delete home.extra.sp_imagen_post_draft_v1; // the work that this draft was kept for is done; a repeated picture has none
      // The picture and the end of its draft go in one save. A long chat is tens of megabytes.
      if (home === message && draft?.final?.config?.prompt && draft.final.config.prompt === item.config?.prompt) takeDraftOff(message);
      saveSteps.forget(); // the steps before go in this save as well
      paintPost(place());
      // A chat-save timeout is NOT proof of failure: the host's save promise
      // might still finish. Keep the image attached rather than rolling back
      // a potentially successful save or silently losing the generated file.
      try {
        await withOperationDeadline(
          () => sendChat(() => current.saveChat(), () => place() >= 0),
          45000,
          'SillyTavern не подтвердил сохранение чата за 45 секунд.',
          { code: 'SP_IMAGEN_CHAT_SAVE_TIMEOUT' }
        );
      } catch (error) {
        if (error?.code === 'SP_IMAGEN_CHAT_SAVE_TIMEOUT') {
          paintPost(place());
          return { ...storedItem, savePending: true };
        }
        throw error;
      }
      if (place() < 0) {
        throw left('Чат изменился во время сохранения галереи.', storedSrc);
      }
      paintPost(place());
      return storedItem;
    } catch (error) {
      // Confirmed save failures restore the previous state. Timeouts are
      // handled above because their final outcome is unknown.
      if (home.extra) {
        if (previous === undefined) delete home.extra[STORE];
        else home.extra[STORE] = previous;
        if (draft) home.extra.sp_imagen_post_draft_v1 = draft;
        if (!hadExtra && !Object.keys(home.extra).length) delete home.extra;
      }
      if (place() >= 0) saveSteps.soon(); // what had waited for this save is still to be written
      paint();
      throw error;
    }
  }

  // The shelf of finished pictures whose chat is not open now.
  const delivery = createDelivery({
    context,
    shelf: () => getExtension?.()?.waitingPictures ?? [],
    save: () => getExtension?.()?.saveWaitingPictures?.(),
    holds: (message, record) => holdsPicture(message, STORE, record.kind, record.item.src),
    publish: async (index, record, swipe) => {
      const stored = await publish(index, record.kind, record.item, swipe, record.again), current = context(), message = current.chat?.[index];
      // The draft was kept for this very picture.
      if (message && stored.swipe === undefined && !stored.savePending && readPostDraft(current, index)?.final?.config?.prompt === record.item.config?.prompt) discardPostDraft(current, index);
      else if (message && stored.swipe !== undefined && !stored.savePending && !record.again) discardPostDraft(current, index, homeOf(message, swipe).home); // the copy on the device, too
      return stored;
    },
    tell: (event, record, { index, swipe, error } = {}) => {
      if (event === 'here') host.toastr?.success?.(swipe === undefined ? 'Картинка, которую рисовали без тебя, уже у своего поста. Нажми, чтобы посмотреть.' : 'Картинка, которую рисовали без тебя, в свайпе №' + (swipe + 1) + ' своего поста: для него её и заказали.', 'SP Imagen',
        { timeOut: 9000, onclick: () => void revealPicture({ index, kind: record.kind, src: record.item.src, swipe: swipe ?? null }) });
      else if (event === 'gone') host.toastr?.warning?.('Пост, для которого рисовали картинку, удалён. Сама картинка цела: нажми, чтобы открыть её.', 'SP Imagen', { timeOut: 0, extendedTimeOut: 0, onclick: () => host.open(record.item.src, '_blank', 'noopener') });
      else host.toastr?.error?.('Готовая картинка ждёт этот чат, но не встала к посту: ' + String(error?.message || error) + ' SP Imagen попробует снова, когда откроешь чат.', 'SP Imagen', { timeOut: 12000 });
    },
  });
  /** Puts a drawn picture where it was ordered: to its post, or on the shelf when another chat is open ({ waiting: true }). */
  async function settle(message, kind, item, swipe, again = false) {
    const origin = watched.get(alive(message)), at = whereIs(message);
    let src = item.src;
    if (at >= 0) {
      try { return await publish(at, kind, item, swipe, again); }
      catch (error) { if (error?.code !== CHAT_LEFT || !origin) throw error; src = error.src; }
    } else if (!origin || context().chat?.length && sameChat(origin.chat, context())) throw new Error('Пост, для которого рисовалась картинка, удалён.');
    else src = await withOperationDeadline(() => getExtension().persistImageSource(src), 60000, 'Сохранение файла изображения не подтвердилось за 60 секунд. Проверь соединение и попробуй снова.', { code: 'SP_IMAGEN_FILE_TIMEOUT' });
    if (!safeUrl(src) || /^data:/i.test(src)) throw new Error('SP Imagen не смог сохранить картинку как файл SillyTavern.');
    delivery.put({ chat: origin.chat, post: origin.post, swipe: packSwipe(swipe), kind, again, item: { src, config: item.config || null, at: Date.now() } });
    showWork(message, kind, null, null, again);
    void delivery.deliver(); // the player may have come back while the file was being written
    return { waiting: true };
  }

  async function focus(index, kind) {
    paint();
    const view = mounted.get(index);
    return view ? view.cards.has(kind) : !doc.querySelector(`#chat .mes[mesid="${index}"]`);
  }

  async function choose(index, kind, delta) {
    const current = context();
    const slot = slotsOf(current.chat?.[index], false)?.[kind];
    if (!slot) return;
    const before = slot.selected;
    slot.selected = Math.max(0, Math.min(before + delta, slot.versions.length - 1));
    if (slot.selected === before) return;
    paintPost(index);
    saveSteps.soon(); // leafing through ten versions is not ten saves of the whole chat
  }

  async function toggleCollapse(index,kind) {
    const current = context();
    const slot = slotsOf(current.chat?.[index],false)?.[kind];
    if(!slot) return;
    slot.collapsed=slot.collapsed===false;
    paintPost(index);
    saveSteps.soon();
  }

  /** The files are erased only after the save of the chat without them has gone, not when SillyTavern gave it up. */
  async function sendGone(current, chat, chatId) {
    saveSteps.forget();
    if (!await sendChat(() => current.saveChat(), () => context().chat === chat && context().chatId === chatId)) throw new Error('Открыт другой чат, поэтому картинка не удалена. Вернись и удали её ещё раз.');
  }

  async function deleteSelected(index, kind) {
    const current = context();
    const slot = slotsOf(current.chat?.[index], false)?.[kind];
    if (!slot?.versions?.length) return;
    const lock = lockOf(index, kind);
    if (busy.has(lock)) throw new Error('Дождись завершения генерации перед удалением изображения.');
    const chat = current.chat, chatId = current.chatId, message = chat[index];
    const selected = slot.selected, selectedImage = slot.versions[selected];
    if (!selectedImage) return;
    const ownedPath = spImagenOwnedImagePath(selectedImage.src, host.location?.origin);
    const prompt = ownedPath
      ? 'Удалить версию '+(selected+1)+' из '+slot.versions.length+'? Изображение исчезнет из этой галереи, а его файл на сервере SillyTavern будет удалён, если он не используется больше нигде в текущем чате. Если этот же файл вставлен в другой чат, ссылка там перестанет работать. Это необратимо.'
      : 'Удалить версию '+(selected+1)+' из '+slot.versions.length+'? Запись исчезнет из галереи. Внешние или старые источники файлов не удаляются.';
    if (!host.confirm(prompt)) return;
    if (context().chat !== chat || context().chatId !== chatId || chat[index] !== message) return;
    busy.add(lock);
    const before = slot.versions.slice();
    const oldSelected = slot.selected;
    const legacy = Array.isArray(message.extra?.sp_imagen_embeds) ? message.extra.sp_imagen_embeds : null;
    const legacyBefore = legacy ? legacy.slice() : null;
    let undoSwipes = null;
    try {
      // Remove the legacy copy too, or migration would resurrect the deleted card.
      if (legacy) message.extra.sp_imagen_embeds = legacy.filter(item =>
        !(item?.kind === kind && item?.src === selectedImage.src));
      slot.versions.splice(selected, 1);
      slot.selected = Math.min(selected, Math.max(0, slot.versions.length - 1));
      // The other swipes hold copies of this list: without this the picture comes back as an empty frame.
      undoSwipes = forgetPicture(message, selectedImage.src, { swipesOnly: true });
      paintPost(index);
      try {
        await sendGone(current, chat, chatId);
      } catch (error) {
        slot.versions = before;
        slot.selected = oldSelected;
        if (legacyBefore) message.extra.sp_imagen_embeds = legacyBefore;
        undoSwipes?.();
        paintPost(index);
        throw error;
      }
      // Never delete an owned file still used by another version or RP message.
      // Other chat files are not available for inspection from this active session.
      if (!ownedPath) return;
      postCleanup.forget([selectedImage.src]);
      if (isReferencedInCurrentChat(chat, selectedImage.src)) {
        host.toastr?.info?.('Запись удалена. Файл оставлен на сервере: он всё ещё используется в текущем чате.', 'SP Imagen');
        return;
      }
      try {
        await deleteSpImagenOwnedFile(selectedImage.src, {
          origin: host.location?.origin,
          fetchImpl: host.fetch.bind(host),
          headers: getRequestHeaders(),
        });
        host.toastr?.success?.('Изображение удалено из галереи и файлов SillyTavern.', 'SP Imagen');
        getExtension?.()?.picturesDeleted?.();
      } catch (error) {
        // Do not restore a possibly deleted image when the network state is unknown.
        host.toastr?.warning?.('Запись в галерее удалена, но удаление файла не подтверждено: '+String(error?.message||error), 'SP Imagen');
      }
    } finally {
      busy.delete(lock);
      paintPost(index);
    }
  }

  function listPictures() {
    const profiles = generationProfiles();
    return chatPictures(context().chat).map(item => {
      const format = (KINDS.includes(item.kind) ? LABEL[item.kind] : profiles.find(p => p.id === item.kind)?.name) || item.name || 'Картинка';
      const place = 'Пост ' + (item.index + 1) + (item.swipe === null ? '' : ', свайп ' + (item.swipe + 1));
      return { ...item, format, place, label: place + ' · ' + format, local: Boolean(safeUrl(item.src)) };
    });
  }

  /** Delete pictures from every post and swipe of this chat, then their files. */
  async function deletePictures(sources) {
    const current = context(), chat = current.chat, chatId = current.chatId;
    if ([...busy].some(lock => lock.startsWith(chatId + '|'))) throw new Error('Сейчас рисуется картинка. Дождись её и повтори удаление.');
    const wanted = [...new Set(sources)], undo = [], removed = [];
    for (const source of wanted) {
      const steps = chat.map(message => forgetPicture(message, source)).filter(Boolean);
      if (steps.length) { undo.unshift(...steps); removed.push(source); }
    }
    if (!removed.length) return { removed: 0, erased: 0, kept: 0, outside: 0, failed: 0 };
    postCleanup.forget(removed);
    paint();
    try { await sendGone(current, chat, chatId); }
    catch (error) { for (const step of undo) step(); paint(); throw error; }
    const result = await eraseFiles(chat, removed);
    if (result.erased) getExtension?.()?.picturesDeleted?.();
    return { removed: removed.length, ...result };
  }

  async function eraseFiles(chat, sources) {
    const result = { erased: 0, kept: 0, outside: 0, failed: 0 };
    const erase = async source => {
      if (!spImagenOwnedImagePath(source, host.location?.origin)) { result.outside++; return; }
      if (isReferencedInCurrentChat(chat, source)) { result.kept++; return; }
      try {
        await deleteSpImagenOwnedFile(source, { origin: host.location?.origin, fetchImpl: host.fetch.bind(host), headers: getRequestHeaders() });
        result.erased++;
      } catch (error) { console.warn('[SP Imagen] picture file', error); result.failed++; }
    };
    for (let at = 0; at < sources.length; at += 4) await Promise.all(sources.slice(at, at + 4).map(erase));
    return result;
  }

  const postCleanup = createPostPictureCleanup({
    getContext: context,
    enabled: () => getExtension?.()?.cleanPostFiles === true,
    generating: () => doc.body.dataset.generating === 'true' || busy.size > 0,
    usedElsewhere: sources => picturesInOtherChats(sources, { context: context(), fetchImpl: host.fetch.bind(host), headers: getRequestHeaders() }),
    erase: eraseFiles,
    report: count => host.toastr?.info?.('Вместе с постом стёрты файлы картинок: ' + count, 'SP Imagen'),
  });

  /** Open this very picture under its post. */
  async function revealPicture({ index, kind, src, swipe }) {
    const current = context(), slot = slotsOf(current.chat?.[index], false)?.[kind];
    const at = slot?.versions?.findIndex(item => item.src === src) ?? -1;
    if (swipe !== null) host.toastr?.info?.('Эта картинка в другом свайпе. Листай свайпы этого поста, и она появится под ним.', 'SP Imagen', { timeOut: 9000 });
    if (swipe !== null || at < 0) return;
    revealed.add(current.chat[index]);
    const changed = slot.selected !== at || slot.collapsed !== false;
    slot.selected = at;
    slot.collapsed = false;
    paint();
    mounted.get(index)?.cards.get(kind)?.node.scrollIntoView({ block: 'center' });
    if (changed) saveSteps.soon();
  }

  async function saveSelected(index, kind) {
    const slot = slotsOf(context().chat?.[index])?.[kind];
    const item = slot?.versions?.[slot.selected];
    if (!item) return;
    if (!safeUrl(item.src)) {
      openLegacyRemote(item.src);
      return;
    }
    await savePicture(item.src, `ness-${kind}`, host);
  }

  function instruction(config) {
    return JSON.stringify(config).replace(/&/g, '\\u0026').replace(/'/g, '\\u0027').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  }

  async function regenerate(index, kind, overrideConfig = null) {
    const current = context();
    const chat = current.chat;
    const message = chat?.[index];
    const slot = slotsOf(message, false)?.[kind];
    const item = slot?.versions?.[slot.selected];
    const config = clone(overrideConfig || item?.config);
    if (!config) throw new Error('У этой версии не сохранён промпт.');
    // This gallery card's profile is authoritative, even for older saved
    // images that never stored a kind in their direct-generation snapshot.
    config.kind = kind;
    const extension = getExtension?.();
    if (!extension?.directGenerationEnabled?.(config,true,overrideConfig===null) || typeof extension.generateImage !== 'function') {
      throw new Error('Для повторной генерации проверь подключение выбранного провайдера в SP Imagen.');
    }
    const lock = lockOf(index, kind), attempt = attemptKey(kind, item);
    if (busy.has(lock)) throw new Error('Эта картинка уже генерируется.');
    const controller = new AbortController();
    const mark = noteVariant(message), entry = { controller, message, since: performance.now() };
    busy.add(lock); drawing.set(lock, entry); watchPost(message);
    const step = (id, stop = () => pressStop(lock)) => showWork(message, kind, id, stop, true);
    step('send');
    paintPost(index);
    try {
      // Repeat applies the active preset; explicit editor submission uses its saved or chosen preset.
      // Never await chat metadata before a paid NAI request: a stalled save must
      // not prevent sending the actual image prompt.
      const generated = await extension.generateImage(config, {
        reuseSnapshot: true,
        useActiveStyle: overrideConfig === null,
        signal: controller.signal,
        onStep: step,
      });
      drawing.delete(lock); // the picture is here: from now on it is only being saved
      step('save', null);
      // The post may stand elsewhere by now, or in a chat that is closed: a paid picture still belongs to it.
      // The last prompt goes to the file in the same save as the picture, not in one more after it.
      if (typeof generated.config?.prompt === 'string' && generated.config.prompt.trim() && context().chat === current.chat && context().chatId === current.chatId)
        // The metadata of now: after leaving the chat and coming back the same array holds the posts, but Tavern has a new metadata object.
        (context().chatMetadata.variables ||= {}).sp_imagen_last_final_image_prompt = generated.config.prompt;
      const stored = await settle(message, kind, generated, mark, true);
      attempts.delete(attempt);
      if (stored.waiting) { host.toastr?.success?.('Картинка готова. Она ждёт в том чате, где её заказали: открой его, и она встанет к своему посту.', 'SP Imagen', { timeOut: 9000 }); return; }
      if (stored.swipe !== undefined) host.toastr?.info?.('Картинка готова. Она в свайпе №' + (stored.swipe + 1) + ' этого поста: для него её и заказали.', 'SP Imagen', { timeOut: 9000 });
    } catch (error) {
      if (overrideConfig) attempts.set(attempt, clone(overrideConfig));
      if (!controller.signal.aborted) throw error;
      throw Object.assign(new Error('Генерация остановлена.' + (overrideConfig ? ' Промпт с правками откроется кнопкой 📝 под картинкой.' : '')), { stopped: true });
    } finally {
      busy.delete(lock); drawing.delete(lock);
      showWork(message, kind, null, null, true);
      const at = whereIs(message); forgetPost(message);
      if (at >= 0) paintPost(at);
    }
  }

  function tellFailure(error) {
    if (error?.told) return;
    if (error?.stopped) host.toastr?.info?.(error.message, 'SP Imagen');
    else host.toastr?.error?.(String(error?.message || error), 'SP Imagen');
  }
  async function runAction(action) {
    try { await action(); }
    catch (error) { tellFailure(error); }
  }

  // Only one image request may start from this chat at a time. Navigation,
  // help, and settings remain usable while the image request is running.
  // The Tavern keeps every chat in the same array, so the posts tell which chat a request belongs to.
  const pendingGenerations = new Set();
  async function executeCommand(command, view, kind, includeText = true) {
    const current = context();
    const request = view && { chat: current.chat, chatId: current.chatId, index: view.index, message: view.message, kind, includeText };
    if (request && current.chat[request.index] !== request.message) return;
    if (guideDemo && ['sp_ness_generate_at','sp_ness_resume_post'].includes(command)) return;
    const extension = getExtension?.();
    if (!extension?.installed || typeof extension.run !== 'function') {
      host.toastr?.error?.('SP Imagen не загружен.', 'SP Imagen');
      return;
    }
    const generated = view && ['sp_ness_generate_at','sp_ness_resume_post'].includes(command) ? view.message : null;
    if (generated && [...pendingGenerations].some(message => whereIs(message) >= 0)) {
      host.toastr?.info?.('Одна картинка этого чата уже делается. Закончи её или нажми «Остановить» в карточке внизу, потом начни следующую. Свёрнутое окно подготовки тоже считается.', 'SP Imagen', { preventDuplicates: true });
      return;
    }
    if (generated) pendingGenerations.add(generated);
    try { await runAction(() => extension.run(command, kind, request)); }
    finally {
      if (generated) {
        pendingGenerations.delete(generated);
        const at = whereIs(generated);
        if (at >= 0) paintPost(at);
      }
    }
  }

  function installMenuCommands(force = false) {
    const menu = doc.getElementById('extensionsMenu');
    if (!menu || !force && wand?.node.parentNode === menu) return;
    wand?.node.remove();
    // An older copy of SP Imagen that did not clean up must not leave a second pair.
    doc.getElementById('sp_imagen_wand_container')?.remove();
    // The same plain entries as the neighbours in the wand menu, so the theme of the Tavern draws them alike.
    const box = element('div', 'extension_container');
    box.id = 'sp_imagen_wand_container';
    wand = { node: box };
    const isNew = Boolean(getExtension?.()?.hasNew);
    // Solid like the icons beside them: the star of SP Imagen, and a T-shirt with that star cut out on its chest.
    const STAR = 'M12 1.5 14.8 9.2 22.5 12 14.8 14.8 12 22.5 9.2 14.8 1.5 12 9.2 9.2Z';
    const SHIRT = 'M8 3 3.4 5.6 1.4 10.2 5 11.7V21h14v-9.3l3.6-1.5-2-4.6L16 3c-.7 1.6-2.2 2.6-4 2.6S8.7 4.6 8 3Z'
      + 'M12 8.4 13.7 12.3 17.6 14 13.7 15.7 12 19.6 10.3 15.7 6.4 14 10.3 12.3Z';
    for (const [command, label, drawing] of [
      ['sp_imagen_menu', 'SP Imagen', STAR],
      ['sp_imagen_wardrobe', 'Гардероб', SHIRT],
    ]) {
      const entry = element('div', 'list-group-item flex-container flexGap5 interactable');
      entry.setAttribute('role', 'button');
      const sign = element('div', 'extensionsMenuExtensionButton');
      sign.setAttribute('aria-hidden', 'true');
      sign.style.alignSelf = 'center';
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '1.05em');
      svg.setAttribute('height', '1.05em');
      svg.style.display = 'block';
      const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', drawing);
      path.setAttribute('fill', 'currentColor');
      path.setAttribute('fill-rule', 'evenodd');
      svg.append(path);
      sign.append(svg);
      entry.append(sign, element('span', '', label));
      if (isNew && command === 'sp_imagen_menu') {
        const badge = element('b', '', 'NEW!');
        badge.style.cssText = 'font-size:.75em;color:var(--SmartThemeQuoteColor);align-self:center';
        entry.append(badge);
      }
      // Enter and the focus come from the Tavern itself (keyboard.js, the class interactable), as for the neighbours.
      entry.addEventListener('click', () => void executeCommand(command));
      box.append(entry);
    }
    menu.append(box);
  }

  function documentClick(event) {
    if (event.target.closest?.('#extensionsMenuButton')) installMenuCommands();
    const clicked = event.composedPath();
    if (openMenu && !clicked.includes(openMenu.node) && !clicked.includes(openMenu.toggle)) closeToolsMenu();
    if (promptPopup?.type === 'preview' && !clicked.includes(promptPopup.node) && !clicked.includes(promptPopup.anchor)) closePromptPopup();
  }

  function escapeMenu(event) {
    if(event.key==='Escape'&&imageViewer){event.preventDefault();event.stopImmediatePropagation();closeImageViewer();return;}
    if (event.key === 'Escape' && (openMenu || promptPopup)) {
      event.preventDefault();
      event.stopPropagation();
      closeToolsMenu(true);
      requestClosePromptPopup();
    }
  }

  function viewportChanged(event) {
    if (openMenu && event.target !== openMenu.node) closeToolsMenu();
    if (promptPopup?.type === 'editor') positionEditorModal(promptPopup.node);
    else if (promptPopup && event.target !== promptPopup.node) closePromptPopup();
  }

  function subscribe(name, handler) {
    const current = context();
    const event = current.event_types?.[name] || current.eventTypes?.[name];
    if (!event || !current.eventSource) return;
    current.eventSource.on(event, handler);
    subscriptions.push([current.eventSource, event, handler]);
  }

  installMenuCommands();
  subscribe('APP_READY', installMenuCommands);
  doc.addEventListener('click', documentClick, true);
  doc.addEventListener('keydown', escapeMenu, true);
  doc.addEventListener('scroll', viewportChanged, true);
  host.addEventListener('resize', viewportChanged);
  host.visualViewport?.addEventListener('resize', viewportChanged);
  host.visualViewport?.addEventListener('scroll', viewportChanged);
  const chatChanged = () => { revealed.clear(); endGuideDemo(); closeToolsMenu(); closePromptPopup(); closeImageViewer(); postCleanup.reset(); migrateTail(); installMenuCommands(); paint(); };
  const messageChanged = () => paint();
  // Chats saved by older versions carry the working copies of the scene: they go with the next save.
  const lighten = () => sceneOffFile(context()?.chatMetadata?.variables);
  subscribe('CHAT_CHANGED', lighten); lighten();
  watchTavern(() => tavernScript.isChatSaving === true);
  // Before anything is drawn: a post that has come back gets its work back.
  subscribe('CHAT_CHANGED', followPosts);
  subscribe('CHAT_CHANGED', chatChanged);
  subscribe('CHAT_CHANGED', () => {
    let away = 0;
    for (const [message, origin] of watched) if (!origin.told && !sameChat(origin.chat, context())) { origin.told = true; away++; }
    if (away) host.toastr?.info?.('Картинка дорисуется без тебя и подождёт в том чате, где её заказали.', 'SP Imagen', { timeOut: 7000 });
    void delivery.deliver();
  });
  for (const name of ['CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED', 'MORE_MESSAGES_LOADED']) {
    subscribe(name, messageChanged);
  }
  for (const name of ['MESSAGE_DELETED', 'MESSAGE_SWIPE_DELETED']) subscribe(name, postCleanup.deleted);
  subscribe('GENERATION_STARTED', postCleanup.generationStarted);
  subscribe('MESSAGE_RECEIVED', postCleanup.received);

  const unsubscribeDrafts=subscribePostDraftChanges(onDraftChanged);

  function dispose() {
    unsubscribeDrafts();
    postCleanup.reset();
    endGuideDemo();
    closeToolsMenu();
    closePromptPopup();
    closeImageViewer();
    doc.removeEventListener('click', documentClick, true);
    doc.removeEventListener('keydown', escapeMenu, true);
    doc.removeEventListener('scroll', viewportChanged, true);
    host.removeEventListener('resize', viewportChanged);
    host.visualViewport?.removeEventListener('resize', viewportChanged);
    host.visualViewport?.removeEventListener('scroll', viewportChanged);
    for (const [bus, event, handler] of subscriptions) {
      try { bus.removeListener?.(event, handler); } catch (_) {}
    }
    subscriptions.length = 0;
    clearInterval(clockTimer); works.clear(); watched.clear();
    for (const view of mounted.values()) unmountPost(view);
    mounted.clear();
    wand?.node.remove();
    delete host[CLEANUP_KEY];
  }

  const manager = {
    installed: true,
    version: 65,
    controlsRevision: 28,
    bundleVersion: '3.0.0',
    guideStep,
    endGuideDemo,
    viewImage: showImageViewer,
    showWork,
    watchPost,
    forgetPost,
    whereIs,
    settle,
    closeImage: closeImageViewer,
    listPictures,
    deletePictures,
    revealPicture,
    get supportedKinds(){return availableKinds();},
    publish,
    /** A picture of the gallery is being drawn again, or its editor is open. */
    busy: () => busy.size > 0 || Boolean(promptPopup),
    focus,
    refresh: paint,
    refreshMenu: () => installMenuCommands(true),
    migrate: async () => migrateTail(),
    dispose,
  };
  host[CLEANUP_KEY] = dispose;
  migrateTail();
  paint();
  void delivery.deliver(); // the chat may have been open before the gallery was ready
  return manager;
}
