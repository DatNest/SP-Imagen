// Places the story returns to. Each one has a picture and words, so that the artist does not invent the same room anew every time.
import { control, el, icon, pictureSet, plural, shrinkPhoto, zoomButton } from './wardrobe-window.js';
import { askDelete, openMenu } from './wardrobe-menu.js';
import { waitingScene, waitingView } from './waiting-view.js';
import { cleanPause, createTurns, photoReport } from './photo-turns.js';
import { stripWear } from './wardrobe-story.js';
import { withoutPictures } from './picture-tags.js';
import { NAMELESS, aboutPlace, dropPicture, englishFirst, freeWords, inRussian, isLong, keepEnglish, placeInEnglish, placeInShort, placePictures, placePrompt, placeWords, setShort, shortIsOld, shortOf, shortenPlace, usePicture } from './place-artist.js';
import { lastMark, lookBefore, placeMark, placeNote, withoutPlaces } from './place-story.js';
import { labelSeen } from './place-post.js';
import { PATH, canGoInto, isLocation, parentOf, partsOf, pathName, resolveMark, topOf } from './place-tree.js';
import { addPicture, noteShape, tallPictures, wallPart, wallPicture } from './place-wall.js';
import { remembered } from './word-test.js';

const PLACE_KEY = 'sp_imagen_place', AT_KEY = 'sp_imagen_place_at', SKIP_KEY = 'sp_imagen_place_skip';
const list = value => Array.isArray(value) ? value : [];
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const fold = value => String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/<[^>]*>/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The words of the places are asked about after every reply, the posts are new each time and are not kept. */
const foldWord = remembered(fold, value => String(value || ''));
const testOf = remembered(word => new RegExp('(?:^| )' + foldWord(word).split(' ').map(forms).join(' ') + '(?= |$)', 'g'), foldWord);
/** A word in all its cases and nothing else: «причал» is also «причале», and never «причина». */
function forms(word) {
    if (!/^[а-я]+$/.test(word)) return /^[a-z]+$/.test(word) ? word + '(?:s|es)?' : word;
    const cut = (tail, ends) => word.slice(0, -tail.length) + '(?:' + ends + ')';
    const adjective = word.length > 4 && word.match(/(?:ый|ий|ой|ая|яя|ое|ее|ые|ие)$/)?.[0];
    if (adjective) return cut(adjective, 'ый|ий|ой|ая|яя|ое|ее|ые|ие|ого|его|ому|ему|ом|ем|ым|им|ую|юю|ою|ею|ей|ых|их|ыми|ими');
    const last = word.at(-1);
    if (word.length < 3) return word;
    if (last === 'а' || last === 'я') return cut(last, 'а|я|ы|и|е|у|ю|ой|ей|ою|ею|ам|ям|ами|ями|ах|ях|');
    if (last === 'о' || last === 'е') return cut(last, 'о|е|а|я|у|ю|ом|ем|ам|ям|ами|ями|ах|ях');
    if (last === 'ь' || last === 'й') return cut(last, 'ь|й|я|ю|и|е|ем|ей|ью|ям|ями|ях|ев');
    if ('ыиуюэ'.includes(last)) return word;
    const ends = '(?:а|я|у|ю|ом|ем|е|ы|и|ов|ев|ам|ям|ами|ями|ах|ях)';
    // A vowel that drops out: «замок» is «замка», «дворец» is «дворца».
    return '(?:' + word + ends + '?' + (word.length > 4 && /(?:ок|ек|ец)$/.test(word) ? '|' + word.slice(0, -2) + last + ends : '') + ')';
}
/** «Новое место» says nothing: a post with these words is not about it. */
const nameOf = place => { const name = String(place?.name || '').trim(); return name === NAMELESS ? '' : name; };
const phrases = place => (list(place.words).some(word => foldWord(word)) ? place.words : [nameOf(place)]).filter(word => foldWord(word));

/** Which place the last posts are about: the latest post that names one wins, in it the one with more words, then the one named last. */
export function recognise(places, posts, read = fold) {
    const known = places.map(place => ({ place, tests: phrases(place).map(word => ({ word, test: testOf(word) })) }));
    for (const post of [...posts].reverse()) {
        const text = read(post), found = [];
        for (const { place, tests } of known) {
            const hits = tests.map(({ word, test }) => ({ word, at: [...text.matchAll(test)].at(-1)?.index ?? -1 })).filter(hit => hit.at >= 0);
            if (hits.length) found.push({ place, words: hits.map(hit => hit.word), at: Math.max(...hits.map(hit => hit.at)) });
        }
        if (found.length) return found.sort((a, b) => b.words.length - a.words.length || b.at - a.at)[0];
    }
    return null;
}

// A post with the panels of other extensions may be a hundred thousand characters long, and the same posts are asked about after every event.
const readPosts = new WeakMap(), signs = new Map(); let signNumber = 0;
const kindOf = pool => {
    const text = pool.map(place => place.id + '\n' + phrases(place).join('\n')).join('\r');
    if (!signs.has(text)) { if (signs.size > 40) signs.clear(); signs.set(text, ++signNumber); }
    return signs.get(text);
};
/** The same answer as `recognise`, remembered with each post of the chat. `until`: the moment to stop at, then the answer is undefined: ask again. */
export function recogniseIn(pool, posts, until = Infinity) {
    const kind = kindOf(pool);
    for (let i = posts.length - 1; i >= 0; i--) {
        const post = posts[i]; if (!post) continue;
        let kept = readPosts.get(post);
        if (!kept || kept.mes !== post.mes) {
            if (performance.now() > until) return undefined;
            kept = { mes: post.mes, text: fold(withoutPictures(stripWear(post.mes))), hits: new Map() }; readPosts.set(post, kept);
        }
        let hit = kept.hits.get(kind);
        if (hit === undefined) {
            if (performance.now() > until) return undefined;
            const found = recognise(pool, [kept.text], text => text);
            hit = found ? { id: found.place.id, words: found.words, at: found.at } : null;
            if (kept.hits.size > 8) kept.hits.clear();
            kept.hits.set(kind, hit);
        }
        if (hit) return { place: pool.find(place => place.id === hit.id), words: [...hit.words], at: hit.at };
    }
    return null;
}

/**
 * What the director is told about the place, or '' when there is nothing to tell.
 * `home`: the location the place belongs to, `parts`: the parts of that location,
 * `fresh`: a part nobody has kept yet, or without a `place` a whole place nobody has kept yet,
 * `choices`: [{ name }] of every kept place, for the line that names where the picture happens, asked by `choose`.
 */
export function placeText({ place, words = [], mode, by, home = null, parts = [], fresh = null, choices = [] } = {}, prompt = '', choose = '') {
    const named = list(choices).map(item => String(item?.name || '').trim()).filter(Boolean), asked = String(choose).trim();
    const choice = named.length && asked && asked + '\n' + named.map(item => '- ' + item).join('\n');
    // Not kept yet, but the author of the posts has written down what it looks like: it stays the same from picture to picture already.
    if (!place && fresh?.name && fresh.look) return [String(prompt).trim(), 'The author of the posts has noted that the characters are in this place.', 'Name: ' + fresh.name, 'What it looks like: ' + fresh.look, choice].filter(Boolean).join('\n');
    const name = nameOf(place), about = aboutPlace(place);
    if (!name && !about) return '';
    const inside = Boolean(home) && home !== place, others = list(parts).filter(part => part !== place && (nameOf(part) || aboutPlace(part)));
    const brief = part => (nameOf(part) || NAMELESS) + (placeInShort(part) ? ': ' + placeInShort(part) : '');
    return [String(prompt).trim(),
        mode === 'own' ? 'The player has set this place for the chat by hand. If the RP posts have moved the characters elsewhere since then, the posts win: the story has gone on.' : by === 'mark' ? 'The author of the posts has noted that the characters are in this place.' : 'Recognised in the recent posts by: ' + words.map(word => JSON.stringify(word)).join(', ') + '. Being mentioned is not being there: check that the characters are in this place.',
        name && 'Name: ' + (inside && nameOf(home) ? nameOf(home) + PATH : '') + name, about ? 'What it looks like: ' + about : 'There is no description: keep what the posts say about it.',
        inside && 'It is a part of ' + (nameOf(home) || 'a larger place') + (placeInShort(home) ? '. The place as a whole: ' + placeInShort(home) : '.'),
        fresh?.name && 'The characters have come to a part of it that is not kept yet: ' + fresh.name + (fresh.look ? '. From the posts: ' + fresh.look : '.'),
        others.length && (inside ? 'Its other parts' : 'Its parts') + ', for a moment that happens in one of them:\n' + others.map(part => '- ' + brief(part)).join('\n'),
        choice].filter(Boolean).join('\n');
}

const foldedAway = node => Boolean(node.closest('.spi-collapsed,.spi-parked'));
const parted = text => text.split(',').map(word => word.trim()).filter(Boolean);

export function createPlaces({ shell, theme, getState, saveState: keepState, getContext, storeImage, dropImage = async () => {}, artist, prompt = () => '', choosePrompt = () => '', cropPhotos = async files => [...files],
    // `look(photo, words, signal)`: the model with eyes; `looksAtOnce()`: a new photo is described without a press, as in the wardrobe.
    look, looksAtOnce = () => false, drawPlace, picturePrompt = () => '', styleLine = () => {}, toast = () => {}, viewImage = () => {},
    // `changed()`: something under the posts of the chat has to be painted again.
    changed: repaintChat = () => {},
    // `wall`: the layer of the wallpaper, see place-wall.js.
    wall = null }) {
    const saveState = () => { keepState(); wallSoon(250); }, changed = () => { repaintChat(); wallSoon(); };
    // `on`: the switch of the places as a whole. Off, neither model nor the artist hears of them, and the cards wait.
    const options = () => { const { on = true, tell = true, mark = true, offer = true, wall = false } = getState().placeOptions || {}; return { on, tell, mark, offer, wall }; };
    const all = () => getState().places ??= [], find = id => all().find(place => place.id === id);
    // Requests outlive the window: { kind, label, controller, since } by the id of the place.
    const jobs = new Map(), former = new Map(), UNWANTED = new Error('Остановлено');
    /** What is open now: { draw, say, editor: { id, paint, say } }. */
    let screen = null;
    let fileInput = null; // held, so that a detached input is not collected before the choice is made
    const repaint = id => { if (screen?.editor?.id === id) screen.editor.paint(); else screen?.draw(); if (cards.some(item => item.id === id)) changed(); };
    /** The news of a place: in its own window, in the list, or beside the chat when everything is closed. */
    function tell(id, text, error = false) {
        const here = screen?.editor ? screen.editor.id === id && screen.editor : screen;
        if (here) here.say(here === screen && text ? (find(id)?.name || NAMELESS) + ': ' + text : text, error);
        // A window folded into its title shows no news either. A label on the screen has told it already.
        if (text && (!here || here.folded()) && !(cards.some(item => item.id === id) && labelSeen('card|' + id))) toast({ kind: error ? 'error' : 'success', title: '«' + (find(id)?.name || NAMELESS) + '»', lines: [text], key: 'place-' + id });
    }
    async function job(id, first, run, quiet = false) {
        if (jobs.has(id)) return {};
        const controller = new AbortController(), now = { ...first, controller, since: Date.now() };
        let ended; now.ended = new Promise(done => { ended = done; });
        jobs.set(id, now); tell(id, ''); repaint(id);
        const step = part => { Object.assign(now, part); repaint(id); };
        let news = '', failed = false;
        try { news = await run(controller.signal, step) || ''; }
        catch (error) { failed = !controller.signal.aborted; news = failed ? String(error?.message || error) : controller.signal.reason === UNWANTED ? '' : 'Остановлено.'; }
        finally { jobs.delete(id); ended(); }
        repaint(id); if (news && find(id) && (!quiet || screen?.editor?.id === id)) tell(id, news, failed);
        return { failed, news, good: !failed && !controller.signal.aborted && Boolean(news) };
    }
    const stop = (id, why) => jobs.get(id)?.controller.abort(why);
    /** The descriptions of a card, to come back to. */
    const wordsOf = (place, about = place.about) => ({ about, russian: place.russian, short: place.short, shortFrom: place.shortFrom });
    const setWords = (place, words) => { place.about = words.about; for (const key of ['russian', 'short', 'shortFrom']) if (words[key]) place[key] = words[key]; else delete place[key]; delete place.shortEnglish; };
    const askText = signal => ({ textApi: getState().textApi, context: getContext(), signal });
    /** The main things of a long description, written beside it. */
    const shorten = (id, quiet) => job(id, { kind: 'words', label: 'Выбираю главное' }, async signal => {
        const { about, short } = find(id), text = await shortenPlace({ text: about.trim(), ...askText(signal) }), now = find(id);
        if (!now || signal.aborted) return '';
        // Written by hand meanwhile: these words are the player's.
        if (String(now.short || '') !== String(short || '')) return 'Короткое описание уже есть, твоё осталось как было.';
        if (shortOf(now)) former.set(id, wordsOf(now));
        const changed = now.about.trim() !== about.trim(); setShort(now, text); if (changed) now.shortFrom = about.trim(); saveState();
        return 'Короткое описание готово. Полное осталось как было.';
    }, quiet);
    const lengthy = () => all().filter(place => !shortOf(place) && isLong(place.about) && !jobs.has(place.id)).map(place => place.id);
    let shortening = null;
    async function shortenAll() {
        if (shortening) return;
        const ids = lengthy(), mine = shortening = { stopped: false }; let done = 0, why = '';
        for (const id of ids) {
            if (mine.stopped) break;
            if (!find(id) || shortOf(find(id))) continue;
            mine.now = id; screen?.draw();
            const { good, news } = await shorten(id, true);
            if (good) done++; else { why = news; break; }
        }
        shortening = null; screen?.draw();
        const text = 'Сокращено описаний: ' + done + ' из ' + ids.length + '.' + (why ? ' ' + why : '');
        if (screen && !screen.editor && !screen.folded()) screen.say(text, Boolean(why) && !mine.stopped); else toast({ kind: why && !mine.stopped ? 'error' : 'success', title: 'Места', lines: [text], key: 'places' });
    }
    const stopShortening = () => { if (shortening) { shortening.stopped = true; stop(shortening.now); } };
    /** The model was looking at another picture: its answer is of no use, and nobody has stopped it by hand. */
    const lookAway = async id => { const now = jobs.get(id); if (now?.kind !== 'see-place') return; stop(id, UNWANTED); await now.ended; };
    /** The model looks at the picture that is on the place now. */
    const describe = (id, quiet) => job(id, { kind: 'see-place', label: 'Смотрю на место' }, async signal => {
        const place = find(id), photo = place.photo, was = place.about, name = place.name === NAMELESS ? '' : place.name;
        // Its own former answer is not what the player says.
        // A part of a location: the model knows what it is a part of, and the name of the whole is not a word of the part.
        const home = parentOf(all(), place), within = home ? { name: home.name || '', short: placeInShort(home) || '' } : null;
        const seen = await look(photo, { name, about: was.trim() && !inRussian(place) ? was : '', within }, signal), now = find(id);
        if (!now || signal.aborted) return '';
        const typed = now.about !== was, had = was.trim();
        if (typed && now.about.trim()) now.about = now.about.trimEnd() + '\n' + seen.about;
        else { if (had && !typed) former.set(id, wordsOf(now, was)); now.about = seen.about; if (seen.russian) now.russian = { of: seen.about, text: seen.russian }; else delete now.russian; setShort(now, seen.short); }
        if (!now.name.trim() || now.name === NAMELESS) now.name = seen.name || now.name;
        const words = list(now.words).length ? [] : freeWords(seen.words, [...all().filter(item => item !== now), ...(home?.name ? [{ words: [home.name] }] : [])]);
        if (words.length) now.words = words;
        saveState();
        return typed && now.about !== seen.about ? 'Описание готово, оно добавлено под твоими словами.' : had ? 'Описание обновлено.' : words.length ? 'Готово. Проверь слова: по ним место узнаётся в постах.' : 'Описание готово.';
    }, quiet);
    // Several photos at once: one request after another, with the pause of the wardrobe between them.
    const turns = createTurns({ pause: () => cleanPause(getState().closet?.options?.photoPause) });
    let queue = null;
    const queueText = () => queue.pause ? 'Описано ' + queue.done + ' из ' + queue.total + ', следующее фото через ' + queue.pause + ' с' : 'Описываю места: ' + Math.min(queue.done + 1, queue.total) + ' из ' + queue.total;
    function describeAll(ids) {
        const mine = queue ??= { ids: [], total: 0, done: 0, good: 0, failed: [], row: 0, left: 0, pause: 0, now: '', since: Date.now() };
        mine.ids.push(...ids); mine.total += ids.length;
        const over = () => {
            if (queue !== mine || mine.ids.length || mine.now) { if (queue === mine) screen?.draw(); return; }
            queue = null; screen?.draw();
            const { kind, title, lines } = photoReport(mine);
            if (!mine.good && !mine.failed.length && !mine.left) return;
            if (screen && !screen.editor && !screen.folded()) screen.say(lines.join(' '), kind !== 'success'); else toast({ kind, title, lines, key: 'places' });
        };
        for (const id of ids) void turns.take(async () => {
            if (!mine.ids.includes(id)) return false;
            mine.ids = mine.ids.filter(item => item !== id); mine.pause = 0;
            const place = find(id);
            // Somebody has written the words, or has taken the picture away, while it was waiting.
            if (!place?.photo || place.about.trim() || jobs.has(id)) { mine.total--; over(); return false; }
            mine.now = id;
            const { good, failed, news } = await describe(id, true);
            mine.now = ''; mine.done++;
            if (good) { mine.good++; mine.row = 0; }
            else if (failed) { mine.failed.push({ name: nameOf(find(id)) || 'фото ' + mine.done, why: news }); if (++mine.row > 1) { mine.left += mine.ids.length; mine.ids = []; } }
            over();
        }, { alive: () => mine.ids.includes(id) && Boolean(find(id)?.photo), tick: seconds => { mine.pause = seconds; for (const node of document.querySelectorAll('.spp-queue-text')) node.textContent = queueText(); } }).catch(error => console.warn('[SP Imagen] places queue:', error));
        screen?.draw();
    }
    const stopAll = () => { if (!queue) return; const { now } = queue; queue.ids = []; if (now) stop(now); else { queue = null; screen?.draw(); } };
    /** A file for a place. It may lie on the wallpaper of a big screen, so it is kept larger and finer than a sample for the artist. */
    async function keepPicture(blob) { const shape = {}, source = await shrinkPhoto(blob, 2560, .95, shape); return { src: await storeImage(source), shape }; }
    /** One picture at a time: a service often refuses the second one. `tall`: the same place once more, for the screen of a phone. */
    function drawPicture(id, { tall = false } = {}) {
        const other = [...jobs].find(([key, now]) => key !== id && now.draws);
        if (other) { const news = 'Сейчас рисуется «' + (find(other[0])?.name || NAMELESS) + '». Дождись её или останови.'; tell(id, news, true); return Promise.resolve({ failed: true, news }); }
        const drawing = { kind: 'sketch-place', label: tall ? 'Рисую для телефона' : 'Рисую место' };
        return job(id, { ...drawing, draws: true }, async (signal, step) => {
            const about = find(id).about.trim(), { text, english } = placeWords(find(id)); let words = english, note = '';
            if (!shortOf(find(id)) && isLong(text)) {
                // In a long description the artist loses its way. Without a text model it still gets everything.
                step({ kind: 'words', label: 'Выбираю главное' });
                try {
                    words = await shortenPlace({ text, ...askText(signal) });
                    const now = find(id);
                    if (!now || signal.aborted) return '';
                    if (!shortOf(now)) { setShort(now, words); now.shortFrom = about; saveState(); }
                } catch (error) {
                    if (signal.aborted || !english) throw error;
                    note = ' Сократить описание не вышло, художник получил его целиком: ' + String(error?.message || error);
                }
                step(drawing);
            }
            if (!words) {
                step({ kind: 'words', label: 'Перевожу описание' });
                words = await placeInEnglish({ text, ...askText(signal) });
                const now = find(id);
                if (!now || signal.aborted) return '';
                keepEnglish(now, text, words); saveState();
                step(drawing);
            }
            const { prompt: said, negative } = placePrompt(words, picturePrompt()), source = await drawPlace(said, negative, signal, tall ? { ratio: '9:16', like: id } : {});
            const { src: file, shape } = await keepPicture(await (await fetch(source)).blob()), now = find(id);
            if (!now) { await dropImage(file).catch(() => {}); return ''; }
            const more = placePictures(now).length;
            noteShape(now, file, shape);
            // The high one only stands by for the phone: the card and the samples keep the picture they have.
            if (tall) { addPicture(now, file); saveState(); return (shape.height > shape.width ? 'Вертикальная картинка готова: её возьмёт телефон.' : 'Картинка готова, но художник нарисовал её не вертикальной. Она лежит среди картинок места.') + note; }
            usePicture(now, file); saveState();
            return (more ? 'Картинка готова. Прежние остались в карточке места.' : 'Картинка готова.') + note;
        });
    }
    /** Some of the chosen files are not here. A line in the window would be gone with the first news of the model. */
    const lost = (text, error) => toast({ kind: 'error', title: 'Не все картинки сохранились', lines: [text, String(error?.message || error)], key: 'places-lost' });
    const vars = () => getContext()?.chatMetadata?.variables;
    const choice = () => vars()?.[PLACE_KEY] || 'auto';
    const tidy = () => { if (all().filter(englishFirst).length) saveState(); };
    // `until`: the post the picture is made for. What has been written after it is not known there yet.
    const upTo = until => list(getContext()?.chat).slice(0, Number.isInteger(until) && until >= 0 ? until + 1 : undefined);
    const seen = chat => all().length ? recogniseIn(all(), chat.filter(post => !post.is_system).slice(-4)) : null;
    /** Is the role-play model asked to note where the characters are? */
    const marks = () => { const { on, tell, mark } = options(); return on && tell && mark; };
    /**
     * { place, words, mode, by, fresh }: what stands behind the heroes now. The note of the model holds until the next one,
     * so a memory of another place changes nothing; the words help where there is no note. `fresh`: a place nobody has kept yet,
     * then `mark` is the line that has named it.
     */
    /**
     * A place chosen by hand holds until the story goes on: a note of the model in a later post wins.
     * `{ at, t }`: the last post when it was chosen. A choice of an older version has none and holds as before.
     */
    const chosenAt = (chat, own) => { const kept = vars()?.[AT_KEY]; return kept?.id === own.id && Number.isInteger(kept.at) ? kept.at : chat.length - 1; };
    const fullName = place => pathName(all(), place, nameOf);
    const now = (until, chat = upTo(until)) => {
        if (!options().on) return { place: null, words: [], mode: 'off' };
        const mode = choice(), places = all(), own = places.find(place => place.id === mode);
        if (mode === 'none') return { place: null, words: [], mode };
        const named = places.filter(nameOf), guess = (name, pool) => recognise(pool.filter(nameOf), [name])?.place || null;
        const latest = marks() && lastMark(chat);
        let start = null;
        if (latest && !(own && latest.index <= chosenAt(chat, own))) {
            // A second «Парковка» somewhere else: the one of the location they were in before this line.
            const before = lastMark(chat.slice(0, latest.index)), near = own ? topOf(places, own)?.id : before && topOf(places, resolveMark(before, named, { guess }).place)?.id;
            const { place, fresh } = resolveMark(latest, named, { guess, near });
            start = { place, fresh: fresh && { ...fresh, look: lookBefore(chat, latest) }, at: latest.index, mode: 'auto', by: 'mark', mark: latest };
        } else if (own) start = { place: own, fresh: null, at: chosenAt(chat, own), mode: 'own' };
        if (!start) return { place: null, words: [], ...seen(chat), mode: 'auto' };
        // Inside the location the words of the later posts move them: «вышли на парковку» is its own parking lot.
        let { place } = start, words = [];
        const home = place && topOf(places, place);
        if (home && isLocation(places, home) && !start.fresh) {
            const later = chat.slice(start.at + 1).filter(post => !post?.is_system).slice(-4);
            const hit = later.length ? recogniseIn(partsOf(places, home.id), later) || recogniseIn([home], later) : null;
            if (hit && hit.place !== place) { place = hit.place; words = hit.words; }
        }
        return { place, words, mode: start.mode, by: words.length ? 'words' : start.by, fresh: start.fresh, mark: start.mark };
    };
    const inChat = () => Boolean(getContext()?.chatId);
    // On the wallpaper of SillyTavern ------------------------------------------
    /** { place, photo } for the wallpaper of this chat: `place` is where they are, `from` whose picture it is; null: the background of the player.
     *  `until`: the moment to stop reading old posts at, then the answer is undefined: not known yet. */
    function behindChat(until = Infinity) {
        if (!options().on || !options().wall || !inChat() || choice() === 'none') return null;
        const here = now(); let { place } = here;
        // A room nobody has kept: a wrong picture would be worse than none. A new part of a location is in the location all the same.
        if (!place && here.fresh) return null;
        // The word itself stands in few posts: the heroes do not leave because nobody says «таверна» for a while.
        if (!place) { const held = recogniseIn(all(), list(getContext()?.chat).filter(post => post && !post.is_system).slice(-40, -4), until); if (held === undefined) return undefined; place = held?.place || null; }
        return place ? { place, from: [place, topOf(all(), place)].find(item => item?.photo) || null } : null;
    }
    let wallTimer = 0;
    function paintWall() {
        try {
            // Old posts are read a little at a time, so that a phone with huge posts never stumbles. What lies on the wallpaper waits.
            const behind = behindChat(performance.now() + 8);
            if (behind === undefined) { wallTimer = setTimeout(paintWall, 16); return; }
            const from = behind?.from, src = from && wallPicture(from, wall.tall()); void wall?.show(src ? { src, part: wallPart(from, src) } : null);
            screen?.wallNews?.();
        } catch (error) { console.warn('[SP Imagen] place wallpaper:', error); }
    }
    /** Many events come at once after a reply, and the card is saved on every letter. */
    function wallSoon(wait = 60) { if (wall) { clearTimeout(wallTimer); wallTimer = setTimeout(paintWall, wait); } }
    /** For the role-play model, before its reply. `log`: it may be asked for the hidden line. */
    const note = ({ chat, log = true } = {}) => {
        // Without a single place kept the line is asked for only to offer the first one.
        const first = marks() && options().offer;
        if (!options().on || !options().tell || !inChat() || !all().length && !first || choice() === 'none') return '';
        settleChoice(chat);
        const here = now(undefined, chat), { place, fresh, mode, by } = here;
        return placeNote({ here: place ? { name: fresh?.parent ? fullName(place) + PATH + fresh.name : fullName(place), look: fresh?.parent ? fresh.look : placeInShort(place), sure: mode === 'own' ? 'own' : by || 'words' } : fresh ? { ...fresh, sure: 'mark' } : null,
            names: all().map(fullName), log: log && marks(), first });
    };
    /** The request on its way to the role-play model: while it is not asked for the lines, the old ones would only teach it to write more. */
    const sent = prompt => marks() && choice() !== 'none' ? prompt : withoutPlaces(prompt);
    /** A choice made before the hand-picked place could give way to the story: from now on, it may. */
    function settleChoice(chat = list(getContext()?.chat)) {
        const bag = vars(), own = all().find(place => place.id === choice());
        if (bag && own && bag[AT_KEY]?.id !== own.id) bag[AT_KEY] = { id: own.id, at: chat.length - 1, t: Date.now() };
        // Posts were deleted after the choice: the next reply comes after the choice, so its mark may move the place.
        else if (bag && own && Number.isInteger(bag[AT_KEY]?.at)) { const posts = list(getContext()?.chat).length; if (bag[AT_KEY].at > posts - 1) bag[AT_KEY] = { ...bag[AT_KEY], at: Math.max(posts - 1, -1) }; }
    }
    const line = () => { const { place: here, fresh, mode } = now(); return mode === 'off' ? 'Выключены' : fresh ? 'Новое место: ' + fresh.name : here ? 'Сейчас: ' + fullName(here) : all().length ? plural(all().length, 'место', 'места', 'мест') + ' с картинкой' : 'Комнаты и улицы, которые не меняются'; };
    const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
    const chatPictures = () => {
        const out = [];
        for (const post of [...list(getContext()?.chat)].reverse()) for (const version of list(post?.extra?.ness_media_slots_v2?.snapshot?.versions)) if (version?.src && !out.includes(version.src)) out.push(version.src);
        return out;
    };

    // Under a post of the chat ------------------------------------------------
    // The story has come to a place nobody has kept: the same kind of label as for new clothes. The line is in the post, so a swipe takes the label back.

    /** What has been done from a label: it stays under its post until it is hidden or the story has gone on. */
    const cards = [];
    const put = item => cards.push(Object.assign(item, { length: list(getContext()?.chat).length }));
    /** The place the story has come to becomes a card: the model has written its looks already. */
    function hang({ name, look, parent = '' }) {
        const place = { id: newId(), name, words: [], about: look, photo: '', send: true, at: Date.now(), ...(parent && find(parent) && !parentOf(all(), find(parent)) ? { parent } : {}) };
        all().push(place); saveState();
        return place;
    }
    const skipName = fresh => (fresh.parent || '') + '|' + fold(fresh.name);
    /** The place to offer now: { post, index, fresh, said } or null. */
    function offered() {
        // Without a line in the chat there is nothing to offer, and the posts need not be read through: they may be huge.
        if (!options().offer || !marks() || !inChat() || !lastMark(list(getContext().chat))) return null;
        const { fresh, mark } = now();
        if (!fresh || !mark || list(vars()?.[SKIP_KEY]).includes(skipName(fresh))) return null;
        return { post: list(getContext().chat)[mark.index], index: mark.index, fresh, said: mark.name };
    }
    /** All the labels: { key, index, kind: 'new' | 'kept' | 'busy' | 'same', id, name, home, look, photo, note, failed, draws, others }. */
    function offers() {
        const chat = list(getContext()?.chat), out = [];
        if (!options().on) return out;
        for (const item of [...cards]) {
            const index = chat.indexOf(item.post), place = find(item.id), mark = index >= 0 && placeMark(item.post.mes);
            // Deleted, swiped away, another chat: the card itself stays in «Места».
            const over = !item.failed && !jobs.has(item.id) && chat.slice(item.length).some(post => post && !post.is_user && !post.is_system);
            if (!mark || !place || over || fold(mark.name) !== fold(item.said)) { cards.splice(cards.indexOf(item), 1); continue; }
            const busy = jobs.get(item.id), home = parentOf(all(), place);
            out.push({ key: 'card|' + item.id, index, kind: busy ? 'busy' : item.kind, id: item.id, name: place.name || NAMELESS, home: home ? home.name || NAMELESS : '', look: '', photo: place.photo || '', note: busy ? busy.label : item.note || '', failed: !busy && Boolean(item.failed), draws: Boolean(placeWords(place).text), others: false });
        }
        const offer = offered();
        if (offer) out.push({ key: 'new|' + skipName(offer.fresh), index: offer.index, kind: 'new', id: '', name: offer.fresh.name, home: offer.fresh.parent ? find(offer.fresh.parent)?.name || NAMELESS : '', look: offer.fresh.look, photo: '', note: '', failed: false, draws: Boolean(offer.fresh.look), others: all().length > 0 });
        return out;
    }
    const cardOf = id => cards.find(item => item.id === id);
    const offerActs = {
        keep() {
            const offer = offered(); if (!offer) { changed(); return ''; }
            const { id } = hang(offer.fresh);
            put({ post: offer.post, said: offer.said, id, kind: 'kept' });
            screen?.draw(); changed();
            return id;
        },
        /** One press: the card and its picture. `id`: the card is there already. */
        async draw(id = offerActs.keep()) {
            const item = cardOf(id); if (!item) return;
            item.note = ''; item.failed = false;
            const { failed, news } = await drawPicture(id);
            // The story may have gone on while it was drawn: the picture is to be seen all the same.
            Object.assign(item, { failed: Boolean(failed), note: failed ? news : '', length: list(getContext()?.chat).length });
            changed();
        },
        stop: id => stop(id),
        open: id => void open({ card: id }),
        view(id, anchor) { const place = find(id); if (!place?.photo) return; const set = pictureSet(placePictures(place).map(src => ({ src, label: place.name || NAMELESS })), place.photo), first = set.items[set.start]; viewImage(anchor, first.src, first.label, set); },
        hide(id) { const item = cardOf(id); if (item) cards.splice(cards.indexOf(item), 1); changed(); },
        async skip() {
            const offer = offered(), st = getContext(); if (!offer || !st?.chatMetadata) { changed(); return; }
            const bag = st.chatMetadata.variables ??= {}; bag[SKIP_KEY] = [...list(bag[SKIP_KEY]), skipName(offer.fresh)];
            changed();
            try { await st.saveMetadata?.(); } catch (error) { toast({ kind: 'error', title: 'Чат не сохранился', lines: [String(error?.message || error)], key: 'places' }); }
        },
        /** The same place under another name: the card learns the name, and the line of the post finds it from now on. */
        same: () => { const offer = offered(); if (offer) pickSame(offer); else changed(); },
        apart(id) {
            const item = cardOf(id), place = find(id); if (!item || !place) return;
            place.aka = list(place.aka).filter(name => !item.names.includes(name)); if (!place.aka.length) delete place.aka;
            saveState(); offerActs.hide(id); screen?.draw();
        },
    };
    function pickSame({ post, fresh, said }) {
        const { dialog, close } = shell('Какое это место?', 'spi-wardrobe spi-places spp-same', { back: true });
        theme(dialog);
        el('p', 'spw-hint', 'В посте оно названо «' + fresh.name + '». Выбери своё место: с этого поста герои будут там, а новое имя запомнится.', dialog);
        const side = el('div', 'spp-side', '', dialog), grid = el('div', 'spp-grid', '', side), near = fresh.parent;
        const order = place => topOf(all(), place)?.id === near ? 1 : 0;
        for (const place of [...all()].sort((a, b) => order(b) - order(a) || b.at - a.at)) {
            const card = el('div', 'spp-card', '', grid), face = el('button', 'spp-face', '', card), home = parentOf(all(), place);
            face.type = 'button'; face.dataset.key = 'same-' + place.id; face.setAttribute('aria-label', 'Это «' + (fullName(place) || NAMELESS) + '»');
            if (place.photo) { const image = el('img', '', '', face); image.alt = ''; image.src = place.photo; image.loading = 'lazy'; } else el('span', 'spp-words', inRussian(place) || place.about || place.name, face);
            const copy = el('span', 'spw-title', '', el('div', 'spw-label', '', card)); el('strong', '', place.name || NAMELESS, copy); if (home) el('small', '', 'Внутри «' + (home.name || NAMELESS) + '»', copy);
            face.addEventListener('click', () => {
                const item = find(place.id); close(); if (!item) return;
                const names = [...new Set([said, fresh.parent ? fresh.name : ''])].filter(name => name && !list(item.aka).includes(name));
                item.aka = [...list(item.aka), ...names]; saveState();
                const old = cardOf(item.id); if (old) cards.splice(cards.indexOf(old), 1);
                put({ post, said, id: item.id, kind: 'same', names }); screen?.draw(); changed();
            });
        }
    }

    function open({ card = '' } = {}) {
        tidy();
        const { dialog, closed } = shell('Места', 'spi-wardrobe spi-places', { back: true });
        theme(dialog);
        const room = el('div', 'spp-room', '', dialog), stage = el('section', 'spp-stage', '', room), side = el('section', 'spp-side', '', room), status = el('p', 'spw-status', '', dialog);
        status.setAttribute('role', 'status');
        const say = (text, error = false) => { status.textContent = text; status.classList.toggle('is-error', error); };
        const mine = screen = { draw: () => draw(), say, folded: () => foldedAway(dialog), editor: null };
        void closed.then(() => { if (screen === mine) screen = null; changed(); });

        // The stage: what stands behind the heroes in this chat.
        const frame = el('div', 'spp-frame', '', stage), scene = el('div', 'spp-scene', '', frame);
        for (const at of ['left', 'right']) el('span', 'spp-curtain is-' + at, '', frame);
        el('span', 'spp-valance', '', frame);
        const board = el('div', 'spp-board', '', stage), modes = el('div', 'spp-modes', '', stage);
        let shown = null;
        /** The location open as a folder, or null for all the places. */
        let inside = null;
        function drawScene(place, fresh) {
            scene.replaceChildren();
            // The place on the stage opens by a tap, like a picture in the wardrobe.
            const into = place ? el('button', 'spp-open', '', scene) : scene;
            if (place) { into.type = 'button'; into.dataset.key = 'stage-open'; into.title = 'Открыть место'; into.setAttribute('aria-label', 'Открыть место «' + (place.name || NAMELESS) + '»'); into.addEventListener('click', () => { if (all().some(item => item.id === place.id)) edit(place.id); }); }
            if (place?.photo) { const image = el('img', '', '', into); image.alt = ''; image.src = place.photo; }
            else { const bare = el('span', 'spp-bare', '', into); el('b', '', place ? place.name : fresh ? fresh.name : 'Сцена свободна', bare); el('small', '', place ? 'Только описание, без картинки' : fresh ? 'Картинки ещё нет' : 'Художник придумает место сам', bare); }
        }
        async function drawStage() {
            const here = now(), { fresh } = here, off = here.mode === 'off', id = off ? 'off' : (here.place?.id || fresh?.name || '') + '|' + (here.place?.photo || '');
            const title = off ? 'Места выключены' : fresh ? fresh.name : here.place ? here.place.name : here.mode === 'none' ? 'Без места' : 'Место не узнано';
            const why = off ? 'Фон каждый раз придумывает художник. Твои карточки на месте.' : here.mode === 'own' ? 'Выбрано тобой для этого чата' : here.mode === 'none' ? 'Художник придумывает фон сам' : fresh ? 'Герои пришли сюда по сюжету, а в «Местах» его ещё нет' : here.by && here.place ? 'Так отметила модель чата' : here.words.length ? 'Узнано в чате: ' + here.words.map(word => '«' + word + '»').join(', ') : 'В последних постах нет знакомых мест';
            const home = fresh?.parent ? find(fresh.parent) : here.place && parentOf(all(), here.place);
            board.replaceChildren(); el('strong', '', title, board); el('small', '', (home ? (home.name || NAMELESS) + ' · ' : '') + why, board);
            if (fresh) control(board, home ? 'Сохранить в «' + (home.name || NAMELESS) + '»' : 'Сохранить место', () => keep(fresh), { glyph: 'plus', className: 'is-main', key: 'place-keep', title: 'Карточка с названием и описанием, картинку можно добавить потом' });
            modes.replaceChildren(); modes.hidden = off; drawOptions();
            if (!off) for (const [mode, label, note] of [['auto', 'По сюжету', 'Место меняется вместе с историей'], ['none', 'Без места', 'Фон каждый раз новый']]) {
                const node = control(modes, label, () => choose(mode), { key: 'mode-' + mode, title: note }); node.setAttribute('aria-pressed', String(here.mode === mode));
            }
            if (shown === id) return;
            const first = shown === null; shown = id;
            // Switched off, the curtain stays down.
            if (off) { frame.classList.add('is-closed'); scene.replaceChildren(); return; }
            if (first || calm()) { drawScene(here.place, fresh); frame.classList.remove('is-closed'); return; }
            frame.classList.add('is-closed'); await new Promise(done => setTimeout(done, 340));
            if (shown !== id) return;
            drawScene(here.place, fresh); await new Promise(done => setTimeout(done, 90)); frame.classList.remove('is-closed');
        }
        const keep = fresh => { const { id } = hang(fresh); draw(); edit(id); };
        // The two switches stand in the open: one for the places, one for the label under the posts.
        const flip = (box, key, title, note) => {
            const label = el('label', 'spw-check', '', box), input = el('input', '', '', label); input.type = 'checkbox'; input.dataset.key = 'option-' + key; input.setAttribute('role', 'switch');
            const words = el('span', '', '', label); el('strong', '', title, words); const small = el('small', '', note, words);
            input.addEventListener('change', () => { getState().placeOptions = { ...options(), [key]: input.checked }; saveState(); draw(); });
            return Object.assign((checked, off = false, text = note) => { input.checked = checked; input.disabled = off; label.classList.toggle('is-off', off); if (small.textContent !== text) small.textContent = text; }, { label });
        };
        const switches = el('div', 'spp-switches', '', stage);
        const drawOn = flip(switches, 'on', 'Места', 'На картинках герои там, где идёт сюжет'), drawOffer = flip(switches, 'offer', 'Плашка «Новое место»', 'Под постом, когда герои пришли туда, чего здесь ещё нет'), drawWall = flip(switches, 'wall', 'Ставить картинку места на обои Таверны', '');
        const extra = el('details', 'spw-fold spp-options', '', stage), summary = el('summary', '', '', extra); summary.dataset.key = 'place-options';
        const head = el('span', '', '', summary); el('strong', '', 'Что знает модель чата', head); const briefly = el('small', '', '', head), choices = el('div', 'spp-choices', '', extra);
        /** What lies on the wallpaper now, in words. */
        const sayWall = mine.wallNews = () => {
            const set = options(), behind = set.wall ? behindChat(performance.now() + 8) : null;
            if (behind === undefined) { drawWall(true, false, 'Ищу место в постах чата…'); wallSoon(0); return; }
            drawWall(set.wall, false, !set.wall ? 'Герои пришли в другое место, и фон за чатом тоже сменился. Твой фон останется цел' : !inChat() || choice() === 'none' ? 'Включено. Здесь сейчас твой обычный фон'
                : behind?.from ? 'На обоях «' + (behind.from.name || NAMELESS) + '»' + (now().place ? '' : ', последнее место, которое назвали в чате') + (wall?.covered?.() ? '. Но чат в твоей теме Таверны непрозрачный и закрывает фон: сделай прозрачнее цвет «Фон чата» в настройках Таверны' : wall?.tall() && !tallPictures(behind.from).length ? '. Для телефона чётче вертикальная картинка: она рисуется в карточке места' : '') : behind ? 'Сейчас твой обычный фон: у «' + (behind.place.name || NAMELESS) + '» нет картинки' : 'Сейчас твой обычный фон: место не узнано или ещё не сохранено');
        };
        function drawOptions() {
            const set = options(), held = choices.contains(document.activeElement) ? document.activeElement.dataset.key : '', long = lengthy().length;
            briefly.textContent = set.tell ? 'Где герои' + (set.mark ? ', и сама отмечает переходы' : '') : 'О местах ничего';
            choices.replaceChildren();
            drawOn(set.on, false, set.on ? undefined : 'Выключены во всех чатах');
            drawOffer(set.offer && marks(), !marks(), marks() || !set.on ? undefined : 'Нужны обе галочки в «Что знает модель чата»: о новом месте сообщает она');
            drawOffer.label.hidden = drawWall.label.hidden = extra.hidden = !set.on;
            sayWall();
            flip(choices, 'tell', 'Рассказывать модели чата, где герои', 'Короткая заметка перед каждым ответом, чтобы в тексте было то же место.')(set.tell);
            flip(choices, 'mark', 'Модель сама отмечает переходы', 'Скрытая строчка в конце ответа, когда герои пришли в другое место. Без неё место узнаётся по словам.')(set.mark && set.tell, !set.tell);
            if (shortening) control(choices, 'Остановить сокращение', stopShortening, { key: 'shorten-stop' });
            else if (long) control(choices, 'Сократить длинные описания: ' + long, () => void shortenAll(), { glyph: 'words', key: 'shorten-all', title: 'Один запрос к текстовой модели на каждое. Полные описания останутся' });
            if (held) (choices.querySelector('[data-key="' + held + '"]') || summary).focus({ preventScroll: true });
        }
        async function choose(mode) {
            const st = getContext();
            if (!st?.chatMetadata || !st.chatId) { say('Открой чат: место выбирается отдельно в каждом чате.', true); return; }
            const bag = st.chatMetadata.variables ??= {}; if (mode === 'auto') delete bag[PLACE_KEY]; else bag[PLACE_KEY] = mode;
            if (all().some(item => item.id === mode)) bag[AT_KEY] = { id: mode, at: list(st.chat).length - 1, t: Date.now() }; else delete bag[AT_KEY];
            draw(); room.scrollTo?.({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
            const place = all().find(item => item.id === mode); say(place ? 'В этом чате теперь «' + place.name + '».' : mode === 'auto' ? 'Место снова меняется по сюжету.' : 'Фон свободный.');
            try { await st.saveMetadata?.(); } catch (error) { say('Чат не сохранился: ' + String(error?.message || error), true); }
        }

        function draw() {
            changed(); // the label under the post says the same
            void drawStage();
            const at = side.querySelector('.spp-grid')?.scrollTop || 0;
            const here = now(), key = dialog.contains(document.activeElement) ? document.activeElement.dataset.key : '';
            side.replaceChildren();
            el('h3', '', 'Декорации', side);
            if (queue) {
                const strip = el('div', 'spw-strip is-queue', '', side);
                strip.append(waitingScene(document, 'see-place', { since: queue.since })); strip.firstChild.classList.add('is-mini');
                el('span', 'spp-queue-text', queueText(), strip); control(strip, 'Остановить', stopAll, { key: 'queue-stop' });
            }
            // A location opens like a folder: the location itself, its parts, and a card for one more part.
            const places = all(), home = inside && find(inside) && !parentOf(places, find(inside)) ? find(inside) : null;
            if (!home) inside = null;
            const kept = home ? partsOf(places, home.id) : [];
            if (home) {
                const head = el('div', 'spp-folder', '', side);
                control(head, 'Все места', () => leave(home.id), { glyph: 'back', className: 'is-quiet', key: 'folder-back', title: 'Назад ко всем местам' });
                const copy = el('span', 'spp-folder-title', '', head); el('strong', '', home.name || NAMELESS, copy);
                el('small', '', kept.length ? plural(kept.length, 'место', 'места', 'мест') + ' внутри' : 'Добавь, что есть внутри: коридор, класс, двор', copy);
            }
            const grid = el('div', 'spp-grid' + (home ? ' is-inside' : ''), '', side);
            const add = el('button', 'spp-add', '', grid); add.type = 'button'; add.dataset.key = 'place-add'; add.setAttribute('aria-haspopup', 'dialog');
            add.append(icon('plus')); el('strong', '', home ? 'Место внутри' : 'Новое место', add); el('small', '', home ? 'Часть «' + (home.name || NAMELESS) + '»' : 'С картинкой или словами', add);
            const parent = home?.id || '', movable = home ? places.filter(place => !parentOf(places, place) && canGoInto(places, place, home)) : [];
            add.addEventListener('click', () => { const shots = chatPictures(); openMenu(add, home ? 'Место внутри «' + (home.name || NAMELESS) + '»' : 'Новое место', [
                { label: 'С картинкой', note: 'Можно несколько сразу: каждое станет местом, модель опишет их сама', glyph: 'camera', key: 'place-file', run: () => pick(files => void create(files, parent)) },
                shots.length && { label: 'Из картинок этого чата', note: 'Понравился фон? Сохрани его как место', glyph: 'picture', key: 'place-chat', run: () => fromChat(add, shots, parent) },
                { label: 'Словами', note: 'Опиши место, а художник его нарисует', glyph: 'words', key: 'place-words', run: () => { const place = { id: newId(), name: '', words: [], about: '', photo: '', send: true, at: Date.now(), ...(parent ? { parent } : {}) }; all().push(place); saveState(); edit(place.id, true); } },
                movable.length && { label: 'Перенести сюда', note: 'Уже сохранённое место станет частью «' + (home.name || NAMELESS) + '»', glyph: 'doors', key: 'place-move', run: () => moveInto(add, home, movable) },
            ]); });
            const listed = home ? [home, ...kept.sort((a, b) => b.at - a.at)] : places.filter(place => !parentOf(places, place)).sort((a, b) => b.at - a.at);
            for (const place of listed) {
                const parts = home ? [] : partsOf(places, place.id), group = parts.length > 0, whole = place === home;
                const inHere = Boolean(here.place) && (here.place.id === place.id || group && parentOf(places, here.place)?.id === place.id);
                const card = el('div', 'spp-card' + (inHere ? ' is-here' : '') + (group ? ' is-group' : '') + (whole ? ' is-whole' : ''), '', grid);
                // The parts peek out behind the location, like flats stacked behind the stage.
                if (group) {
                    const flats = el('span', 'spp-flats', '', card); flats.setAttribute('aria-hidden', 'true');
                    const faces = parts.filter(part => part.photo).slice(0, 2);
                    for (let at = 0; at < 2; at++) { const flat = el('span', 'spp-flat', '', flats); if (faces[at]) { const image = el('img', '', '', flat); image.alt = ''; image.src = faces[at].photo; image.loading = 'lazy'; } }
                }
                const face = el('button', 'spp-face', '', card);
                face.type = 'button'; face.dataset.key = 'place-' + place.id;
                // The first tap chooses it for the chat, the second one opens its card. Without a chat there is nothing to choose for. A location opens as a folder.
                const opens = () => !inChat() || here.mode === 'off' || choice() === place.id && here.mode === 'own';
                if (group) { face.title = 'Открыть: что внутри'; face.setAttribute('aria-label', 'Открыть «' + (place.name || NAMELESS) + '»: ' + plural(parts.length, 'место', 'места', 'мест') + ' внутри'); }
                else { face.title = opens() ? 'Открыть место' : 'Поставить на сцену в этом чате'; face.setAttribute('aria-pressed', String(here.place?.id === place.id)); }
                if (place.photo) { const image = el('img', '', '', face); image.alt = ''; image.src = place.photo; image.loading = 'lazy'; } else el('span', 'spp-words', inRussian(place) || place.about || place.name, face);
                const busy = jobs.get(place.id) || queue?.ids.includes(place.id) && { label: 'Ждёт очереди' };
                const where = here.place && here.place.id !== place.id ? 'Сейчас: ' + (here.place.name || NAMELESS) : here.mode === 'own' ? 'Выбрано' : 'Сейчас здесь';
                if (busy || inHere) el('span', 'spp-here' + (busy ? ' is-busy' : ''), busy ? busy.label + '…' : where, face);
                if (group) { const count = el('span', 'spp-count', '', face); count.setAttribute('aria-hidden', 'true'); count.append(icon('doors')); el('b', '', String(parts.length), count); }
                face.addEventListener('click', () => { if (group) enter(place.id); else if (opens()) edit(place.id); else void choose(place.id); });
                const label = el('div', 'spw-label', '', card), copy = el('span', 'spw-title', '', label); el('strong', '', place.name || 'Без названия', copy);
                el('small', '', group ? plural(parts.length, 'место', 'места', 'мест') + ' внутри' : whole ? 'Вся локация: где именно, решает сюжет' : list(place.words).length ? 'Слова: ' + place.words.join(', ') : nameOf(place) ? 'Узнаётся по названию' : 'Дай ему название или слова: по ним место узнаётся', copy);
                control(label, 'Изменить «' + place.name + '»', () => edit(place.id), { glyph: 'pencil', iconOnly: true, className: 'is-quiet', key: 'edit-' + place.id });
            }
            if (at) grid.scrollTop = at;
            if (key) dialog.querySelector('[data-key="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
        }
        /** Into a location and back; the focus goes where the eye is. */
        function enter(id) {
            inside = id; draw();
            const grid = side.querySelector('.spp-grid'); grid?.scrollTo?.({ top: 0 }); grid?.classList.add('is-entering');
            dialog.querySelector('[data-key="folder-back"]')?.focus({ preventScroll: true });
        }
        function leave(id) { inside = null; draw(); dialog.querySelector('[data-key="place-' + CSS.escape(id) + '"]')?.focus({ preventScroll: true }); }
        /** A kept place becomes a part of the open location. */
        function moveInto(anchor, home, movable) {
            openMenu(anchor, 'Перенести в «' + (home.name || NAMELESS) + '»', movable.map(place => ({ label: place.name || NAMELESS, note: inRussian(place) || place.about || 'Без описания', glyph: 'doors', key: 'move-' + place.id,
                run: () => { const item = find(place.id); if (!item || !canGoInto(all(), item, home)) return; item.parent = home.id; saveState(); draw(); say('«' + (item.name || NAMELESS) + '» теперь внутри «' + (home.name || NAMELESS) + '».'); } })));
        }
        /** The file goes only when no other place shows it. */
        const drop = src => { if (src && !all().some(place => placePictures(place).includes(src))) void dropImage(src).catch(() => {}); };
        const pick = done => { const input = fileInput = el('input'); input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.addEventListener('change', async () => { const cut = input.files?.length ? await cropPhotos([...input.files], { multiple: true }) : null; if (cut?.length) done(cut); }); input.click(); };
        /** One photo opens its card at once; of several each becomes a place, and they are described in turn. */
        async function create(files, parent = '') {
            const made = [], many = files.length > 1, start = Date.now(); let trouble = null;
            for (const [index, blob] of files.entries()) try {
                say(many ? 'Сохраняю картинки: ' + (index + 1) + ' из ' + files.length : 'Сохраняю картинку…');
                const { src, shape } = await keepPicture(blob);
                const place = { id: newId(), name: many ? NAMELESS : '', words: [], about: '', photo: src, send: true, at: start + files.length - index, ...(parent && find(parent) && !parentOf(all(), find(parent)) ? { parent } : {}) };
                noteShape(place, src, shape); all().push(place); made.push(place.id); saveState();
            } catch (error) { trouble = error; }
            const why = trouble ? String(trouble.message || trouble) : '';
            say(made.length ? '' : why, !made.length);
            if (trouble && (made.length || !dialog.isConnected)) lost('Добавлено мест: ' + made.length + ' из ' + files.length + '.', trouble);
            if (!made.length) return;
            if (dialog.isConnected) { draw(); if (!many) edit(made[0], true); }
            if (looksAtOnce()) { if (many) describeAll(made); else void describe(made[0]); }
        }
        function fromChat(anchor, shots, parent = '') {
            const box = openMenu(anchor, 'Картинки этого чата', []), grid = el('div', 'spp-shots'); box.querySelector('.spw-menu-list').append(grid); box.querySelector('.spw-menu-no') && box.querySelector('.spw-menu-list').append(box.querySelector('.spw-menu-no'));
            for (const src of shots) { const node = el('button', '', '', grid); node.type = 'button'; node.setAttribute('aria-label', 'Взять эту картинку'); const image = el('img', '', '', node); image.alt = ''; image.loading = 'lazy'; image.src = src; node.addEventListener('click', async () => { box.close(); try { await create([await (await fetch(src)).blob()], parent); } catch (error) { say(String(error?.message || error), true); } }); }
        }

        function edit(id, fresh = false) {
            const place = () => all().find(item => item.id === id), { dialog: panel, close, closed: gone } = shell(fresh ? NAMELESS : 'Место', 'spi-wardrobe spp-editor', { back: true, styles: true });
            theme(panel);
            const body = el('div', 'spp-edit', '', panel), news = el('p', 'spw-status', '', panel), left = el('div', 'spp-shot', '', body), right = el('div', 'spp-fields', '', body);
            news.setAttribute('role', 'status');
            const tellHere = (text, error = false) => { news.textContent = text; news.classList.toggle('is-error', error); if (text) news.scrollIntoView({ block: 'nearest' }); };
            const put = async files => {
                const photos = []; let trouble = null;
                for (const file of files) try { photos.push(await keepPicture(file)); } catch (error) { trouble = error; }
                try {
                    const photo = photos[0]?.src, item = place();
                    if (!photo) throw trouble;
                    if (!item) { photos.forEach(({ src }) => drop(src)); return; }
                    // The first of the new ones is shown, the others lie beside it.
                    for (const { src, shape } of photos) { usePicture(item, src); noteShape(item, src, shape); }
                    usePicture(item, photo); saveState(); await lookAway(id); paint();
                    if (trouble) lost('Добавлено картинок: ' + photos.length + ' из ' + files.length + '.', trouble);
                    if (place() && !place().about.trim() && place().photo === photo && looksAtOnce()) void describe(id);
                } catch (error) { tell(id, String(error?.message || error), true); }
            };
            function drawShot() {
                const held = left.contains(document.activeElement) ? document.activeElement.dataset.key : '', slid = left.querySelector('.spp-takes')?.scrollLeft || 0;
                left.replaceChildren(); const item = place(), busy = jobs.get(id), pictures = placePictures(item);
                const frameNode = el('div', 'spp-frame is-plain', '', left), inner = el('div', 'spp-scene', '', frameNode);
                if (item.photo) {
                    const image = el('img', '', '', inner); image.alt = item.name; measure(image, item.photo); image.src = item.photo;
                    if (!busy) zoomButton(frameNode, item.name || NAMELESS, anchor => { const set = pictureSet(pictures.map(src => ({ src, label: item.name || NAMELESS })), item.photo), first = set.items[set.start]; viewImage(anchor, first.src, first.label, set); }, { key: 'shot-zoom' });
                } else { const bare = el('span', 'spp-bare', '', inner); el('b', '', 'Без картинки', bare); el('small', '', 'Добавь свою или опиши место, и художник его нарисует', bare); }
                if (busy) {
                    const wait = waitingView(document, { kind: busy.kind, text: busy.label, since: busy.since, photo: busy.kind === 'see-place' ? item.photo : '' });
                    wait.node.classList.add('spw-busy'); frameNode.append(wait.node);
                    control(wait.inside, 'Остановить', () => stop(id), { className: 'is-quiet', key: 'shot-stop' });
                }
                if (pictures.length > 1) {
                    const takes = el('div', 'spp-takes', '', left); takes.setAttribute('role', 'group'); takes.setAttribute('aria-label', 'Картинки этого места');
                    pictures.forEach((src, at) => {
                        const take = el('button', '', '', takes), image = el('img', '', '', take); take.type = 'button'; take.dataset.key = 'take-' + at; image.alt = ''; measure(image, src); image.src = src; image.loading = 'lazy';
                        const high = tallPictures(item).includes(src); if (high) { take.classList.add('is-tall'); take.append(icon('phone')); }
                        take.setAttribute('aria-label', 'Картинка ' + (at + 1) + ' из ' + pictures.length + (high ? ', вертикальная' : '')); take.setAttribute('aria-pressed', String(src === item.photo));
                        take.addEventListener('click', () => { const now = place(); if (now.photo === src) return; void lookAway(id); usePicture(now, src); saveState(); paint(); });
                    });
                    takes.scrollLeft = slid;
                }
                const row = el('div', 'spw-actions', '', left), written = Boolean(item.about.trim());
                if (!busy) {
                    if (item.photo) control(row, written ? 'Описать заново' : 'Описать по фото', () => void describe(id), { glyph: 'eye', className: written ? '' : 'is-main', key: 'shot-look', title: 'Один запрос к модели, которая смотрит на фото в гардеробе' });
                    control(row, item.photo ? 'Нарисовать ещё' : 'Нарисовать', () => {
                        if (!placeWords(place()).text) { tellHere('Сначала напиши, что здесь есть: художник рисует по описанию.', true); about.focus(); return; }
                        drawPicture(id);
                    }, { glyph: 'brush', className: item.photo ? '' : 'is-main', key: 'shot-draw', title: 'Художник нарисует место по описанию, без людей. Это один запрос за картинку' });
                }
                control(row, item.photo ? 'Ещё картинки' : 'Добавить картинку', () => pick(put), { glyph: 'camera', key: 'shot-file', title: 'Можно выбрать несколько сразу' });
                if (item.photo && !busy) {
                    const off = control(row, 'Убрать картинку', () => askDelete(off, { title: 'Убрать эту картинку?', note: pictures.length > 1 ? 'Остальные картинки места останутся.' : 'Описание останется.', run: () => { const now = place(); if (!now?.photo) return; const gone = dropPicture(now); saveState(); drop(gone); paint(); } }), { glyph: 'bin', iconOnly: true, className: 'is-quiet spw-bin', key: 'shot-off' });
                    off.setAttribute('aria-haspopup', 'dialog');
                }
                drawPhone(item, busy);
                styleLine(left);
                if (held) (left.querySelector('[data-key="' + CSS.escape(held) + '"]') || left.querySelector('.spw-actions button'))?.focus({ preventScroll: true });
            }
            /** A picture kept before the shapes were noted: what it is, is seen when it opens. */
            const measure = (image, src) => image.addEventListener('load', () => {
                const item = place(); if (!item || image.naturalHeight <= image.naturalWidth || !placePictures(item).includes(src) || tallPictures(item).includes(src)) return;
                noteShape(item, src, { width: image.naturalWidth, height: image.naturalHeight }); saveState(); paint();
            }, { once: true });
            /** How the place will look behind the chat of a phone: only while the wallpaper is on. */
            function drawPhone(item, busy) {
                if (!options().on || !options().wall || !item.photo) return;
                const src = wallPicture(item, true), high = tallPictures(item).includes(src), box = el('div', 'spp-phone', '', left), screen = el('div', 'spp-phone-screen', '', box), copy = el('div', 'spp-phone-copy', '', box);
                const image = el('img', '', '', screen), aim = () => { image.style.objectPosition = wallPart(place(), src) + '% 50%'; }; image.alt = 'Обои на телефоне'; image.src = src; aim();
                el('strong', '', 'Обои на телефоне', copy);
                el('small', '', high ? placePictures(item).every(one => tallPictures(item).includes(one)) ? 'Вертикальная картинка. На компьютере будет видна только её середина: добавь и широкую, он возьмёт её.' : 'Вертикальная картинка. На компьютере останется широкая.' : 'Картинка широкая, и на телефон помещается только её часть, растянутая по высоте. Вертикальная поместится почти вся и будет чётче.', copy);
                // A picture of the phone's own shape has nothing worth moving.
                if (!high) {
                    const label = el('label', 'spp-phone-part', '', copy), part = el('input', '', '', label); el('span', '', 'Какую часть показать', label); label.prepend(label.lastChild);
                    part.type = 'range'; part.min = 0; part.max = 100; part.step = 1; part.value = wallPart(item); part.dataset.key = 'wall-part';
                    part.addEventListener('input', () => { const now = place(); if (!now) return; now.part = Number(part.value); aim(); saveState(); wallSoon(0); });
                }
                if (!busy) control(copy, high ? 'Другая вертикальная' : 'Нарисовать вертикальную', () => {
                    if (!placeWords(place()).text) { tellHere('Сначала напиши, что здесь есть: художник рисует по описанию.', true); about.focus(); return; }
                    drawPicture(id, { tall: true });
                }, { glyph: 'brush', key: 'wall-draw', title: 'То же место, вытянутое по экрану телефона. Это один запрос за картинку' });
            }
            const field = (label, note, node) => { const holder = el('label', 'spw-field', '', right); el('span', '', label, holder); holder.append(node); if (note) el('small', '', note, holder); return node; };
            const name = field('Название', '', el('input')); name.type = 'text'; name.value = place().name; name.placeholder = 'Например: таверна «Медный чайник»'; name.dataset.key = 'place-name'; name.addEventListener('input', () => { place().name = name.value; saveState(); });
            // A place of its own or a part of a location. A location keeps its parts, so it does not go into another one.
            const within = field('Где находится', '', el('select')), inner = partsOf(all(), id), homes = all().filter(item => !parentOf(all(), item) && canGoInto(all(), place(), item));
            within.dataset.key = 'place-within';
            for (const [value, text] of [['', 'Отдельное место'], ...homes.map(item => [item.id, 'Внутри «' + (item.name || NAMELESS) + '»'])]) el('option', '', text, within).value = value;
            within.value = parentOf(all(), place())?.id || ''; within.disabled = inner.length > 0 || !homes.length && !within.value;
            el('small', '', inner.length ? 'Внутри него ' + plural(inner.length, 'место', 'места', 'мест') + ': оно само локация.' : 'Коридор, класс или парковка могут быть частью большого места. Режиссёр будет знать, что это одна локация.', within.parentElement);
            const inward = control(within.parentElement, inner.length ? 'Что внутри: ' + plural(inner.length, 'место', 'места', 'мест') : 'Добавить места внутри', () => { inside = id; close(); }, { glyph: 'doors', className: 'is-quiet spp-inward', key: 'place-inside' });
            inward.hidden = Boolean(within.value);
            within.addEventListener('change', () => { const item = place(), into = find(within.value); if (into && canGoInto(all(), item, into)) item.parent = into.id; else delete item.parent; inward.hidden = Boolean(item.parent); saveState(); });
            const words = field('По каким словам узнавать', 'Через запятую. Окончания не важны: «таверна» найдёт и «в таверне».', el('input')); words.type = 'text'; words.value = list(place().words).join(', '); words.placeholder = 'таверна, медный чайник, очаг'; words.dataset.key = 'place-tags'; words.addEventListener('input', () => { place().words = parted(words.value); saveState(); });
            // Former names and the names of the posts («Это уже есть»): a wrong one has to be taken away somewhere.
            const names = el('div', 'spp-aka', '', right);
            function drawNames() {
                const known = list(place().aka); names.replaceChildren(); names.hidden = !known.length; if (!known.length) return;
                el('span', '', 'Ещё узнаётся как', names);
                for (const old of known) control(names, old, () => { const item = place(); item.aka = list(item.aka).filter(one => one !== old); if (!item.aka.length) delete item.aka; saveState(); drawNames(); (names.querySelector('button') || words).focus({ preventScroll: true }); }, { glyph: 'cross', key: 'aka-' + old, title: 'Забыть это имя' });
            }
            drawNames();
            const about = field('Что здесь есть', 'Главные приметы: свет, мебель, цвета. Модель пишет по-английски, так понимает художник. Сама можешь и по-русски.', el('textarea')); about.rows = 4; about.value = place().about; about.placeholder = 'Низкий потолок, большой очаг слева, медная посуда на стене, тёплый жёлтый свет'; about.dataset.key = 'place-about';
            const fit = () => { about.style.height = 'auto'; about.style.height = Math.max(96, about.scrollHeight + 2) + 'px'; };
            about.addEventListener('input', () => { place().about = about.value; saveState(); fit(); drawRussian(); drawShort(); }); queueMicrotask(() => { fit(); fitShort(); });
            // The artist reads English; what the model has written there can be read in Russian too.
            const russian = el('details', 'spp-russian', '', right); el('summary', '', 'Прочитать по-русски', russian).dataset.key = 'place-russian'; const inWords = el('p', '', '', russian); inWords.lang = 'ru';
            const drawRussian = () => { const text = inRussian(place()); russian.hidden = !text; inWords.textContent = text; };
            const undo = control(about.parentElement.parentElement, 'Вернуть прежнее описание', () => { const now = place(), last = wordsOf(now); setWords(now, former.get(id)); former.set(id, last); saveState(); paint(); }, { glyph: 'back', className: 'is-quiet spp-undo', key: 'place-undo' });
            const short = field('Коротко', 'Уходит художнику по кнопке «Нарисовать» и модели чата. Пусто: длинное описание сократится само перед рисованием.', el('textarea')); short.rows = 2; short.value = place().short || ''; short.placeholder = 'Самое главное: что за место, крупные вещи, цвета, свет'; short.dataset.key = 'place-short';
            const fitShort = () => { short.style.height = 'auto'; short.style.height = Math.max(64, short.scrollHeight + 2) + 'px'; };
            short.addEventListener('input', () => { setShort(place(), short.value); saveState(); fitShort(); drawShort(); });
            const old = el('p', 'spp-old', 'Полное описание изменилось, а короткое ещё прежнее.', right), cutter = el('div', 'spp-cutter', '', right);
            function drawShort() {
                const item = place(); if (!item) return;
                old.hidden = !shortIsOld(item);
                const held = cutter.contains(document.activeElement); cutter.replaceChildren(); cutter.hidden = !item.about.trim() || jobs.has(id);
                if (!cutter.hidden) { const go = control(cutter, shortOf(item) ? 'Сократить заново' : 'Сократить полное', () => void shorten(id), { glyph: 'words', className: 'is-quiet', key: 'place-shorten', title: 'Один запрос к текстовой модели. Полное описание останется' }); if (held) go.focus({ preventScroll: true }); }
                drawSend();
            }
            /** After a request or a change of the picture. The fields always hold what is saved, so nothing typed is lost. */
            function paint() {
                const item = place(); if (!item || !panel.isConnected) return;
                if (name.value !== item.name) name.value = item.name;
                // A comma typed just now is no word yet: the field is touched only when the words themselves are others.
                if (parted(words.value).join() !== list(item.words).join()) words.value = list(item.words).join(', ');
                if (about.value !== item.about) { about.value = item.about; fit(); }
                if (short.value !== (item.short || '')) { short.value = item.short || ''; fitShort(); }
                undo.hidden = !former.has(id); drawRussian(); drawShot(); drawShort();
            }
            const send = el('div', 'spp-send', '', right);
            function drawSend() {
                const item = place(), who = artist(), { on, tell: said } = options(), tell = on && said, told = !tell ? 'Модель чата: ничего, рассказ о месте выключен' : 'Модель чата: ' + (shortOf(item) ? 'короткое описание' : isLong(item.about) ? 'всё описание, оно длинное' : 'описание');
                send.replaceChildren(); el('strong', '', 'Кто что получает', send);
                const row = (on, text) => { const node = el('p', on ? 'is-on' : 'is-off', '', send); node.append(icon(on ? 'check' : 'cross')); el('span', '', text, node); };
                if (!on) row(false, 'Места выключены: в картинки чата не попадёт');
                else row(true, 'Режиссёр картинок: полное описание'); row(true, 'Художник (' + who.name + ') по «Нарисовать»: ' + (shortOf(item) || isLong(item.about) ? 'короткое описание' : 'описание')); row(tell, told);
                // A picture that can go is a switch, one that cannot is a line with the reason.
                if (!item.photo || !who.takes) { row(false, item.photo ? 'Картинка не уйдёт: этот художник не умеет брать образец места' : 'Картинка не добавлена'); return; }
                const label = el('label', 'spw-check', '', send), box = el('input', '', '', label); box.type = 'checkbox'; box.checked = item.send; box.dataset.key = 'place-send'; box.setAttribute('role', 'switch');
                el('span', '', 'Картинка как образец', label); box.addEventListener('change', () => { place().send = box.checked; saveState(); });
            }
            paint(); mine.editor = { id, paint, say: tellHere, folded: () => foldedAway(panel) };
            const foot = el('div', 'spw-actions spw-foot', '', right);
            const bin = control(foot, 'Удалить место', () => askDelete(bin, { title: 'Удалить «' + (place().name || 'место') + '»?', note: 'Место пропадёт во всех чатах.' + (partsOf(all(), id).length ? ' Места внутри останутся отдельными.' : ''), run: () => { stop(id, UNWANTED); const old = placePictures(place()); for (const part of partsOf(all(), id)) delete part.parent; if (inside === id) inside = null; getState().places = all().filter(item => item.id !== id); former.delete(id); old.forEach(drop); if (choice() === id) delete vars()[PLACE_KEY]; saveState(); close(); } }), { glyph: 'bin', className: 'is-danger', key: 'place-delete' });
            control(foot, 'Готово', () => close(), { className: 'is-main', key: 'place-done' });
            const called = fresh ? '' : nameOf(place());
            void gone.then(() => {
                if (mine.editor?.id === id) mine.editor = null;
                const item = place();
                // The hidden lines of the chats know it by the former name.
                if (item && called && nameOf(item) && nameOf(item) !== called) { item.aka = [...new Set([...list(item.aka), called])]; saveState(); }
                // An untouched new card should not stay on the shelf.
                if (item && !item.name.trim() && !item.photo && !item.about.trim() && !jobs.has(id)) { getState().places = all().filter(one => one !== item); saveState(); }
                else if (item && !item.name.trim()) { item.name = NAMELESS; saveState(); }
                if (dialog.isConnected) { draw(); dialog.querySelector('[data-key="edit-' + CSS.escape(id) + '"]')?.focus({ preventScroll: true }); }
            });
            // The model names the place of a photo itself: no need for a keyboard over it.
            if (fresh && !(place().photo && looksAtOnce())) name.focus();
        }
        draw();
        if (find(card)) edit(card);
        return closed;
    }
    /** For one picture: the words for the director and which place it was, null without one. */
    const brief = ({ until, choose = true } = {}) => {
        if (!options().on) return null;
        tidy();
        const here = now(until), places = all(), home = here.place && topOf(places, here.place);
        // Every kept place can be named back: the story may have gone on to another one, and its picture follows.
        // The chat model that writes the scene with its reply is not asked: the line would land in the story.
        const choices = choose ? places.filter(place => fullName(place)).map(place => ({ id: place.id, name: fullName(place) })) : [], { fresh } = here;
        // The place nobody has kept yet may be named back too; it has no picture of its own, so no picture goes to the artist.
        const own = !here.place && fresh?.look ? { id: '', name: fresh.name } : null;
        if (own && choices.length) choices.unshift(own);
        const text = placeText({ ...here, home: home && isLocation(places, home) ? home : null, parts: home ? partsOf(places, home.id) : [], choices }, prompt(), choose ? choosePrompt() : '');
        return text ? { text, ...(own || { id: here.place.id, name: fullName(here.place) }), choices } : null;
    };
    /** The picture that goes to the artist as a sample. Read when the picture is ordered: a repeat takes the place as it is now. */
    const sample = id => { const place = options().on && all().find(item => item.id === id); return place?.photo && place.send !== false ? { name: fullName(place) || place.name, source: place.photo } : null; };
    /** A place of another extension becomes a place here. `from` is its mark there. */
    const take = async ({ name, words = [], about = '', from = '', blob = null }) => {
        const { src = '', shape } = blob ? await keepPicture(blob) : {}, place = { id: newId(), name, words, about, photo: src, send: true, at: Date.now(), from };
        if (src) noteShape(place, src, shape);
        all().push(place); saveState();
        return place;
    };
    /** For the wardrobe: a kept place behind the outfits. `text` is what goes there: the short words when there are any. */
    const flat = text => String(text || '').replace(/\s+/g, ' ').trim();
    const behindText = place => shortOf(place) || String(place.about || '').trim() || nameOf(place);
    const scenery = {
        list: () => all().filter(behindText).map(place => ({ id: place.id, name: pathName(all(), place, item => nameOf(item) || NAMELESS).replace(PATH, ' · '), photo: place.photo || '', text: flat(behindText(place)), long: !shortOf(place) && isLong(place.about) })),
        /** { name, text, english, trouble }: of a long description only the main things are taken, that is one text request. */
        async take(id) {
            let trouble = '';
            if (find(id) && !shortOf(find(id)) && isLong(find(id).about)) { const { good, news } = await shorten(id, true); if (!good) trouble = news || 'Описание сейчас занято.'; }
            const place = find(id), text = place && behindText(place);
            if (!text) return null;
            return { name: nameOf(place) || NAMELESS, text: flat(text), english: flat([place.shortEnglish, place.english].find(kept => kept?.of === text)?.text), trouble };
        },
    };
    /** The place on the wallpaper now, '' while it is the background of the player. */
    const onWall = () => wall?.shown() ? behindChat(performance.now() + 30)?.from?.name || NAMELESS : '';
    return { open, line, wallpaper: () => wallSoon(), onWall, now, note, sent, offers, offerActs, scenery, brief, sample, take, artist, list: () => [...all()] };
}
