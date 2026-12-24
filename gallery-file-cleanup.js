/**
 * Deletion is intentionally limited to images generated and stored by SP Imagen.
 * Never delete arbitrary user files, external URLs, legacy data URLs or images
 * used elsewhere in the currently loaded chat.
 */
export function spImagenOwnedImagePath(source, pageOrigin) {
  if (typeof source !== 'string' || source.length > 2048) return null;
  const raw = source.trim();
  if (!raw || /[?#\\\u0000-\u001f]/.test(raw) || /%[0-9a-f]{2}/i.test(raw)) return null;
  let path = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.origin !== String(pageOrigin || '') || url.username || url.password) return null;
      path = url.pathname;
    } catch { return null; }
  } else if (/^[a-z][\w+.-]*:/i.test(raw) || raw.startsWith('//')) {
    return null;
  }
  path = path.replace(/^\/+/, '');
  return /^user\/images\/sp-imagen\/image_\d{10,17}\.(?:png|webp|jpe?g)$/i.test(path) ? path : null;
}

const STORE = 'ness_media_slots_v2';
const object = value => value && typeof value === 'object' ? value : null;

/**
 * SillyTavern copies the whole picture list of a post into every new swipe, so one picture
 * lives in several places. The first holder is the post as it is shown now.
 */
function pictureHolders(message) {
  const holders = [{ extra: object(message?.extra), swipe: null }];
  if (Array.isArray(message?.swipe_info)) for (const [swipe, info] of message.swipe_info.entries()) {
    const extra = object(info?.extra);
    if (extra && extra !== message.extra) holders.push({ extra, swipe });
  }
  return holders.filter(holder => holder.extra);
}

/** Every picture of the chat once, newest post first. swipe is set when the post shows another swipe now. */
export function chatPictures(chat) {
  const found = new Map();
  if (!Array.isArray(chat)) return [];
  for (let index = chat.length - 1; index >= 0; index--) {
    const here = [];
    const add = (src, kind, swipe, item, slot) => {
      if (typeof src !== 'string' || !src || found.has(src)) return;
      const picture = { src, kind, index, swipe, at: Number(item?.at) || Date.parse(item?.generated_at) || 0, name: slot?.label || item?.config?.profileName || '', aspect: item?.config?.aspect_ratio || '', style: item?.config?.spImagenDirect?.style?.id || '' };
      found.set(src, picture);
      here.push(picture);
    };
    for (const { extra, swipe } of pictureHolders(chat[index])) {
      const other = swipe === chat[index].swipe_id ? null : swipe;
      for (const [kind, slot] of Object.entries(object(extra[STORE]) || {}))
        for (const item of Array.isArray(slot?.versions) ? slot.versions : []) add(item?.src, kind, other, item, slot);
      for (const item of Array.isArray(extra.sp_imagen_embeds) ? extra.sp_imagen_embeds : []) add(item?.src, item?.kind, other, item);
    }
    // The map keeps the order of posts; inside one post the newest picture comes first.
    here.sort((a, b) => b.at - a.at);
    for (const picture of here) { found.delete(picture.src); found.set(picture.src, picture); }
  }
  return [...found.values()];
}

/** Remove one picture from the post and all its swipes. Returns the way back for a failed save. */
export function forgetPicture(message, source, { swipesOnly = false } = {}) {
  const undo = [];
  const cut = (rows, matches) => {
    for (let at = rows.length - 1; at >= 0; at--) if (matches(rows[at])) {
      const [row] = rows.splice(at, 1);
      undo.unshift(() => rows.splice(at, 0, row));
    }
  };
  for (const { extra, swipe } of pictureHolders(message)) {
    if (swipesOnly && swipe === null) continue;
    for (const slot of Object.values(object(extra[STORE]) || {})) {
      if (!Array.isArray(slot?.versions)) continue;
      const shown = slot.versions[slot.selected], selected = slot.selected;
      const before = slot.versions.length;
      cut(slot.versions, item => item?.src === source);
      if (slot.versions.length === before) continue;
      const same = slot.versions.indexOf(shown);
      slot.selected = same >= 0 ? same : Math.max(0, Math.min(Number(selected) || 0, slot.versions.length - 1));
      undo.push(() => { slot.selected = selected; });
    }
    if (Array.isArray(extra.sp_imagen_embeds)) cut(extra.sp_imagen_embeds, item => item?.src === source);
  }
  return undo.length ? () => { for (const step of undo) step(); } : null;
}

export function isReferencedInCurrentChat(chat, source, excluded = null) {
  if (!Array.isArray(chat) || !source) return false;
  for (let i = 0; i < chat.length; i++) {
    const message = chat[i];
    if (!message) continue;
    if (typeof message.mes === 'string' && message.mes.includes(source)) return true;
    if (Array.isArray(message.swipes) && message.swipes.some(text => typeof text === 'string' && text.includes(source))) return true;
    // A picture may be kept only by a swipe that is not shown now.
    for (const { extra, swipe } of pictureHolders(message)) {
      if (swipe === null) continue;
      if (Object.values(object(extra[STORE]) || {}).some(slot => Array.isArray(slot?.versions) && slot.versions.some(item => item?.src === source))) return true;
      if (Array.isArray(extra.sp_imagen_embeds) && extra.sp_imagen_embeds.some(item => item?.src === source)) return true;
    }
    for (const [kind, slot] of Object.entries(message.extra?.ness_media_slots_v2 || {})) {
      for (const image of Array.isArray(slot?.versions) ? slot.versions : []) {
        if (image?.src !== source) continue;
        if (excluded && excluded.index === i && excluded.kind === kind && excluded.item === image) continue;
        return true;
      }
    }
    if (Array.isArray(message.extra?.sp_imagen_embeds) &&
        message.extra.sp_imagen_embeds.some(item => item?.src === source &&
          !(excluded && excluded.index === i && excluded.legacyRemoved === true))) return true;
  }
  return false;
}

/**
 * Call after saving chat removal, not before: failed chat saves must never
 * leave retained chat references pointing at a removed file.
 * No external provider is contacted: this is SillyTavern's own same-origin API.
 */
export async function deleteSpImagenOwnedFile(source, { origin, fetchImpl, headers }) {
  const path = spImagenOwnedImagePath(source, origin);
  if (!path) return { deleted: false, reason: 'unmanaged' };
  const response = await fetchImpl('/api/images/delete', {
    method: 'POST',
    credentials: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers,
    body: JSON.stringify({ path }),
  });
  if (response.status === 404) return { deleted: true, missing: true };
  if (!response.ok) throw new Error('Файл SP Imagen не удалён с сервера (HTTP '+response.status+').');
  return { deleted: true };
}
