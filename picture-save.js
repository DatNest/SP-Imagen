// Saving a picture to the device of the player.
// On an iPhone or iPad a download lands in "Files", so the share sheet is offered instead: it has "Save Image".

const ENDINGS = { 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** An iPad calls itself a Mac, only the touch screen gives it away. */
export function isAppleTouch(nav = globalThis.navigator) {
    return /iPad|iPhone|iPod/.test(nav?.userAgent || '') || (nav?.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

/** Returns 'shared', 'cancelled' or 'downloaded'. */
export async function savePicture(src, name, host = globalThis) {
    const response = await host.fetch(src);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const blob = await response.blob(), file = name + '.' + (ENDINGS[blob.type] || 'png');
    // The share sheet exists only on https pages and on the device itself. Everywhere else the file is downloaded.
    if (isAppleTouch(host.navigator) && typeof host.navigator.canShare === 'function' && typeof host.File === 'function') {
        const files = [new host.File([blob], file, { type: blob.type || 'image/png' })];
        try {
            if (host.navigator.canShare({ files })) { await host.navigator.share({ files }); return 'shared'; }
        } catch (error) {
            if (error?.name === 'AbortError') return 'cancelled';
        }
    }
    const url = host.URL.createObjectURL(blob), link = host.document.createElement('a');
    link.href = url; link.download = file;
    host.document.body.appendChild(link); link.click(); link.remove();
    host.setTimeout(() => host.URL.revokeObjectURL(url), 60000);
    return 'downloaded';
}
