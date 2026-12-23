// The photo of a library card: one small file per appearance version. Pure rules: no DOM, no network.
export const PEOPLE_FOLDER = 'sp-imagen-people';
const PHOTO = 'user/images/sp-imagen-people/face_[a-z0-9]{6,40}[.](?:png|webp|jpe?g)';
const WHOLE = new RegExp('^' + PHOTO + '$', 'i');

/** Only files this extension has made: a path from somebody else's card must not lead anywhere. */
export function ownedPhotoPath(source) {
    if (typeof source !== 'string') return '';
    const path = source.trim().replace(/^[/]+/, '');
    return WHOLE.test(path) ? path : '';
}
export const libraryPhoto = entry => ownedPhotoPath(entry?.libraryPhoto);
/** The artist sees the photo only when the user has ticked it on this very card. */
export const photoShown = entry => entry?.libraryPhotoShown === true && Boolean(libraryPhoto(entry));

/** `version` as in library-versions.js. An empty path takes the photo off. */
export function setLibraryPhoto(record, version, path, shown) {
    const holder = version === 'main' ? record : record.versions?.[version]?.appearance;
    if (!holder) throw Error('Версия внешности больше не существует.');
    const photo = ownedPhotoPath(path);
    if (path && !photo) throw Error('Таверна вернула неизвестный путь к файлу.');
    if (photo) holder.libraryPhoto = photo; else delete holder.libraryPhoto;
    if (photo && shown) holder.libraryPhotoShown = true; else delete holder.libraryPhotoShown;
}

/** A file on this computer means nothing in a card sent to somebody else. */
export function withoutPhotos(entry) {
    const { libraryPhoto: photo, libraryPhotoShown: shown, ...rest } = entry;
    if (!rest.versions) return rest;
    return { ...rest, versions: Object.fromEntries(Object.entries(rest.versions).map(([id, version]) => {
        const { libraryPhoto: own, libraryPhotoShown: seen, ...appearance } = version.appearance || {};
        return [id, { ...version, appearance }];
    })) };
}
/** An edited copy of the same card has no photos in it, because files are not exported. They stay with the card. */
export function keepPhotos(before, entry) {
    for (const version of ['main', ...Object.keys(entry.versions || {})]) {
        const old = version === 'main' ? before : before?.versions?.[version]?.appearance;
        if (libraryPhoto(old)) setLibraryPhoto(entry, version, old.libraryPhoto, photoShown(old));
    }
    return entry;
}
export const hasPhotos = entry => Boolean(libraryPhoto(entry)) || Object.values(entry?.versions || {}).some(version => libraryPhoto(version?.appearance));

const photosIn = raws => new Set(raws.flatMap(raw => String(raw || '').match(new RegExp(PHOTO, 'gi')) || []));
/**
 * Files nobody remembers any more. The library keeps its last saves, and a card restored from them
 * must get its photo back, so a file lives as long as one of the saves mentions it.
 */
export function forgottenPhotos(before, after) {
    const kept = photosIn(after);
    return [...photosIn(before)].filter(path => !kept.has(path));
}
