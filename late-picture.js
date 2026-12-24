// Earlier versions of this branch kept the pictures that wait for their chat on the device itself.
// Now they wait in the settings of the player, see picture-delivery.js. What is still lying in the old place moves there once.
import { packSwipe, textKey } from './picture-delivery.js';

const KEY = 'sp_imagen_late_pictures_v1';

/** Adds the old pictures to `shelf` and returns how many there were. `userName`: old records keep the name of the author only. */
export function moveOldPictures(storage, shelf, userName = '') {
    let list = [];
    try { list = JSON.parse(storage?.getItem(KEY) || '[]'); } catch { return 0; }
    const paid = (Array.isArray(list) ? list : []).filter(entry => entry?.address?.chatId && entry.item?.src && !shelf.some(record => record?.item?.src === entry.item.src));
    for (const { address, kind, item } of paid) shelf.push({
        id: 'old-' + textKey(item.src), at: Date.now(), kind, again: false, item,
        chat: { id: address.chatId, owner: String(address.owner || '').replace(/^character:/, ''), integrity: address.mark || '' },
        post: { at: address.index, date: address.date, user: Boolean(userName) && address.name === userName, key: textKey(address.made?.text) },
        swipe: packSwipe(address.made),
    });
    storage?.removeItem?.(KEY);
    return paid.length;
}
