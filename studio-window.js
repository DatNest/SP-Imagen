// The window of the Studio. Its rules, the prompt and the words for the models live in studio-rules.js.
import { el, control, icon, zoomButton, pictureSet, shrinkPhoto, plural } from './wardrobe-window.js';
import { openMenu, askDelete } from './wardrobe-menu.js';
import { waitingView } from './waiting-view.js';
import { createViewPill, cardLook, eyeless } from './draw-view.js';
import { askVision, visionSettings, visionReady, jsonCandidates } from './wardrobe-vision.js';
import { generateTextCompletion, answerWasCut } from './text-api.js';
import { resolveCodePrompt } from './code-prompts.js';
import { resolveLibraryEntry } from './library-versions.js';
import { closetPeople, asVersion, outfitsFor, outfitPicture, slotName, CLOSET_SLOTS } from './wardrobe-closet.js';
import { garmentFigure } from './garment-art.js';
import { thingFigure } from './paint-art.js';
import { facesAway, isPaint, PAINT_SLOTS } from './wardrobe-paint.js';
import { bareWords, bodyWords } from './wardrobe-bare.js';
import { bareCoverage } from './wardrobe-state.js';
import { placeWords } from './place-artist.js';
import { savePicture } from './picture-save.js';
import {
    STUDIO_RATIOS, REF_ROLES, HERO_ROLES, normalizeStudio, blankHero, blankDraft, studioId, hasCyrillic, inTags, joinTags, assemblePrompt, promptText,
    referenceMessages, referenceTags, directorBrief, directorMessages, parseDirector, mergeDirector, youngHero, directorKey, draftSignature,
    draftHasContent, draftStamp, draftUnfinished, workClothes, workPlace, workSeries, workTitle, placeOff, backdropTags, followCollection, showsBack,
} from './studio-rules.js';

const CUT = 'Ответ модели оборвался на лимите токенов. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ».';
const SUBJECT_NAMES = [['girl', 'Девушка'], ['boy', 'Парень'], ['other', 'Другое']];
const roleName = role => REF_ROLES.find(([key]) => key === role)?.[1] || '';
const when = at => { try { return new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

/**
 * `kit`: shell, theme, getState, saveState, getContext, viewImage, storeImage (data URL → path), storeWork (picture → path), dropImage,
 * cropPhotos, readLibrary (the whole library with its versions), closet (the wardrobe), outfitWords (outfit id, signal, { off, bare } → English words or null),
 * outfitPieces (outfit id → its pieces with the make-up of the dressing table),
 * generate (config, { signal, onStep } → { src }),
 * hangOutfit ({ owner, ownerName, words, src } → { outfit } | { twin } | { skin }), openWardrobe (person key),
 * keepPlace ({ name, about, src } → the new place), openPlace (place id),
 * preview (config → what NovelAI would get, or null), editPrompt (key of a system instruction).
 */
export function createStudio(kit) {
    const { shell, theme, getState, saveState, getContext, viewImage, storeImage, storeWork, dropImage, cropPhotos, readLibrary, closet, outfitWords, outfitPieces = () => [], generate } = kit;
    const { hangOutfit, openWardrobe, keepPlace, openPlace, keepBackdrop, preview, editPrompt } = kit;
    const studio = () => (getState().studio ??= normalizeStudio(null));
    const d = () => studio().draft, works = () => studio().works;
    let raw = {}, people = [], busy = null, screen = null, libraryFailed = false;
    // The fields being drawn: their references are in use before the picture is saved.
    let pending = null;
    // A picture being carried to the wardrobe or «Места»: a second press waits for the first.
    const carrying = new Set();

    async function loadLibrary() {
        try { raw = await readLibrary() || {}; libraryFailed = false; } catch (error) { console.warn('[SP Imagen] studio library:', error); raw = raw || {}; libraryFailed = true; }
        people = closetPeople({ library: raw, cards: { raw, pins: {} } }).filter(person => person.inLibrary);
    }
    const recordOf = card => raw.personas?.[card] || raw.characters?.[card] || null;
    const personOf = hero => { const base = hero.card && people.find(person => person.card === hero.card); return base ? asVersion(base, hero.version) : null; };
    const entryOf = hero => { const record = hero.card && recordOf(hero.card); return record ? resolveLibraryEntry(record, hero.version) : null; };
    const nameOf = hero => personOf(hero)?.name || hero.name || (hero.card ? 'Герой из библиотеки' : 'Свой герой');
    const outfitsOf = hero => { const person = personOf(hero); return person ? outfitsFor(closet(), person) : closet().outfits.filter(outfit => !outfit.owner); };
    const placeList = () => Array.isArray(getState().places) ? getState().places : [];
    const chosenPlace = () => d().place.id ? placeList().find(place => place.id === d().place.id) || null : null;
    /** The collections of the wardrobe that have a backdrop: any of them may stand behind a picture of the studio. */
    const backdropList = () => (closet()?.collections || []).filter(item => String(item.backdrop || '').trim());
    /** The backdrop of the fields after the words of its collection, as they are in the wardrobe now. true: they had changed. */
    const followBackdrop = () => { const behind = d().backdrop, item = behind && backdropList().find(one => one.id === behind.id); if (!followCollection(behind, item)) return false; saveState(); return true; };
    /** The face of a hero or a person of the library: their avatar, else their photo. */
    const faceOfPerson = person => person?.icon || person?.photo || '';
    const refsFor = (role, hero = '') => d().refs.filter(ref => ref.role === role && (!HERO_ROLES.has(role) || ref.hero === hero));
    const refTags = (role, hero) => joinTags(...refsFor(role, hero).map(ref => ref.tags));
    const needsDirector = draft => Boolean(draft.wish.trim() || draft.refs.some(ref => ref.role === 'scene' || ref.role === 'poses')) && draft.directed !== directorKey(draft);
    const usablePrompt = () => { const prompt = d().prompt; return prompt && (prompt.edited || prompt.made === draftSignature(d()) && !needsDirector(d())) ? prompt : null; };
    /** The request of one picture. With `exact` the words go out as written: the negative is hers alone. */
    const drawConfig = ({ text, ratio, negative, exact }) => ({ prompt: text, aspect_ratio: ratio, kind: 'snapshot', spImagenMini: { square: true }, spImagenNegative: negative, spImagenLooks: [],
        ...exact ? { spImagenExact: { negative } } : {} });
    /** What NovelAI would get from the prompt as it stands: with the style, the quality tags and the whole negative. */
    function fullPreview() {
        const prompt = d().prompt;
        if (!prompt || !preview) return null;
        const exact = prompt.exact;
        try { return preview(drawConfig({ text: exact ? exact.text : promptText(prompt), ratio: d().ratio, negative: exact ? exact.negative : prompt.negative, exact })); }
        catch (error) { return { error: String(error?.message || error) }; }
    }

    // The long work. One at a time: the director, the eyes and the artist share the fields.
    async function job(kind, label, run) {
        if (busy) { screen?.say('Студия ещё работает: «' + busy.label + '». Дождись или останови её.', true); return; }
        const controller = new AbortController();
        busy = { kind, label, since: Date.now(), controller };
        screen?.paintBusy();
        let news = '', failed = false;
        try { news = await run(controller.signal, text => { if (busy) { busy.label = text; screen?.paintBusy(); } }) || ''; }
        catch (error) { failed = error?.keep || !controller.signal.aborted; news = failed ? String(error?.message || error) : 'Остановлено.'; console[failed ? 'warn' : 'info']('[SP Imagen] studio:', error); }
        finally { busy = null; }
        if (screen) { screen.paintAll(); screen.say(news, failed); }
        else if (news) globalThis.toastr?.[failed ? 'error' : 'success']?.(news, 'SP Imagen · Студия');
    }

    /** The vision model describes the references it has not seen in their present role. */
    async function describeRefs(signal, step, only = null) {
        const waiting = d().refs.filter(ref => (only ? ref.id === only : !(ref.role === 'place' && placeOff(d()))) && ref.seen !== ref.role);
        let n = 0;
        for (const ref of waiting) {
            const role = ref.role, id = ref.id, who = HERO_ROLES.has(role) ? nameOf(d().heroes.find(hero => hero.id === ref.hero) || {}) : '';
            step('Смотрю на референс' + (waiting.length > 1 ? ' ' + ++n + ' из ' + waiting.length : ''));
            const response = await fetch(ref.src, { signal });
            if (!response.ok) throw new Error('Файла референса больше нет. Убери его и добавь заново.');
            const url = await shrinkPhoto(await response.blob());
            const since = Date.now();
            const answer = await askVision({ messages: referenceMessages({ prompt: resolveCodePrompt(getState().codePrompts, 'studio_reference'), src: url, role, who }), vision: getState().closet?.vision, textApi: getState().textApi, context: getContext(), signal });
            if (answerWasCut(since)) throw new Error(CUT);
            const tags = referenceTags(answer);
            if (!tags || hasCyrillic(tags)) throw new Error('Модель с глазами ответила не тегами по-английски. Попробуй ещё раз.');
            // Taken away or given another role meanwhile: the new role is described next time.
            const now = d().refs.find(one => one.id === id);
            if (!now || now.role !== role) continue;
            now.tags = tags; now.seen = role; saveState(); screen?.paintRefs();
        }
    }

    /** One request: the empty fields, the translation of the Russian ones and the scene in tags. */
    async function direct(signal, step) {
        await loadLibrary();
        await describeRefs(signal, step);
        step('Режиссёр заполняет поля');
        const draft = d(), off = placeOff(draft), place = off ? null : chosenPlace(), words = place ? placeWords(place) : null, key = directorKey(draft), cast = draft.heroes.map(hero => hero.id).join(' ');
        const behind = String(draft.backdrop?.text || '').trim(), behindTags = backdropTags(draft);
        const heroes = draft.heroes.map(hero => {
            const entry = entryOf(hero), outfit = hero.outfit && outfitsOf(hero).find(item => item.id === hero.outfit);
            return { name: nameOf(hero), card: Boolean(hero.card), subject: entry ? String(entry.subject || '') : hero.subject, young: youngHero(hero, entry?.base), outfit: outfit?.name || '', outfits: outfitsOf(hero).map(item => item.name), looks: hero.looks, wear: hero.wear, pose: hero.pose };
        });
        const brief = directorBrief({
            wish: draft.wish, title: draft.title, view: draft.view, heroes, places: placeList().map(item => item.name).filter(Boolean), library: people.map(person => person.name),
            backdrop: behind ? { english: behindTags || '', said: behind } : null, placeOff: off,
            place: off ? null : place ? { name: place.name || 'Место', words: words?.english || '', said: words?.english ? '' : words?.text || '' } : draft.place.text.trim() ? { text: draft.place.text } : refsFor('place').length ? { text: refTags('place') } : null,
            refs: draft.refs.filter(ref => !(off && ref.role === 'place')).map(ref => ({ role: ref.role, tags: ref.tags, who: HERO_ROLES.has(ref.role) ? nameOf(draft.heroes.find(hero => hero.id === ref.hero) || {}) : '' })),
        });
        const settings = visionSettings(null, getState().textApi);
        if (!visionReady(settings)) throw new Error('Режиссёру нужна текстовая модель: подключи её в настройках SP Imagen.');
        const since = Date.now();
        const answer = parseDirector(jsonCandidates(await generateTextCompletion(settings, directorMessages({ prompt: resolveCodePrompt(getState().codePrompts, 'studio_director'), brief }), signal, getContext())));
        if (answerWasCut(since)) throw new Error(CUT);
        if (!answer) throw new Error('Режиссёр ответил не так, как его просили. Попробуй ещё раз.');
        signal.throwIfAborted();
        // His answers go to heroes by their number: with heroes added or taken away meanwhile they would land on others.
        if (d().heroes.map(hero => hero.id).join(' ') !== cast) throw new Error('Пока режиссёр думал, героев в кадре стало другое число. Нажми ещё раз.');
        // Laid into the fields as they are now: what the player typed meanwhile stays hers.
        const next = mergeDirector(d(), answer, {
            library: people.map(person => ({ card: person.card, version: 'main', name: person.name, aliases: person.aliases })),
            outfitsOf, places: placeList(), placeSaid: place && !words?.english ? words?.text || '' : '',
        });
        if (directorKey(next) === key) next.directed = key;
        studio().draft = next; saveState();
        // The cards on screen held the old fields: typing into them would go nowhere.
        screen?.paintAll();
    }

    /** The prompt from the fields, by the code alone. null: something is in Russian and needs the director first. */
    async function assemble(signal, step) {
        await loadLibrary();
        const draft = d(), frame = draft.view || draft.autoView, heroes = [], cast = [];
        // The scene is the director's reading of the wish and the whole-picture references: with neither left, it goes too.
        const sceneFrom = draft.wish.trim() || draft.refs.some(ref => ref.role === 'scene' || ref.role === 'poses'), scene = sceneFrom ? draft.scene : '';
        if (needsDirector(draft)) return null;
        for (const hero of draft.heroes) {
            const entry = entryOf(hero), name = nameOf(hero);
            if (hero.card && !entry) throw new Error(libraryFailed ? 'Библиотека не открылась. Попробуй ещё раз.' : 'Героя «' + name + '» больше нет в библиотеке. Убери его из кадра или выбери заново.');
            let wear;
            if (hero.outfit) {
                step('Перевожу вещи образа');
                wear = await outfitWords(hero.outfit, signal, { off: hero.off, bare: !youngHero(hero, entry?.base) });
                if (wear === null) throw new Error('Образа «' + name + '» больше нет в гардеробе. Выбери другой или опиши одежду словами.');
                wear = joinTags(wear, refTags('outfit', hero.id));
            } else {
                const own = inTags(hero.wear, hero.en.wear);
                if (own === null) return null;
                wear = joinTags(own, refTags('outfit', hero.id));
            }
            const pose = inTags(hero.pose, hero.en.pose);
            if (pose === null) return null;
            // «Ракурсы» of the library: the front of the crop; the back too under a backless dress; only the back, without the eyes, when the hero turns away.
            const away = facesAway(pose) || draft.heroes.length === 1 && facesAway(scene);
            let looks;
            if (entry) {
                // The pieces still on, in the words of the wardrobe: a dress may say «открытая спина» only in its description from behind.
                const gone = new Set(hero.off || []), worn = hero.outfit ? outfitPieces(hero.outfit).filter(piece => !gone.has(piece.id)).flatMap(piece => [piece.text, piece.back]) : [];
                const open = [wear, pose, ...worn].some(showsBack);
                const seen = cardLook(entry, frame || 'full body', away || (open ? 'both' : false)) ?? String(entry.base || '');
                looks = joinTags(away ? eyeless(seen) : seen, refTags('looks', hero.id));
                if (hasCyrillic(looks)) throw new Error('Внешность «' + name + '» в библиотеке написана по-русски, а NovelAI понимает английский. Переведи её в библиотеке.');
            } else {
                const own = inTags(hero.looks, hero.en.looks);
                if (own === null) return null;
                looks = joinTags(own, refTags('looks', hero.id));
            }
            // A grown-up hero with nothing on, or with rings and bracelets alone: the marks «Под одеждой» and the NSFW of the card,
            // as in the wardrobe and the chat. An outfit says it by its pieces taken off, the words of a field by «nude», «topless».
            const young = youngHero(hero, entry?.base);
            let body = '';
            if (entry && !young) {
                if (hero.outfit) {
                    const gone = new Set(hero.off || []), all = outfitPieces(hero.outfit);
                    body = bareWords(entry, all, all.filter(piece => !gone.has(piece.id)), { behind: away });
                } else {
                    const open = bareCoverage(wear);
                    if (open) body = bodyWords(entry, { upper: open.upper === 'uncovered', lower: open.lower === 'uncovered' }, { behind: away, told: true });
                }
            }
            heroes.push({ name, subject: entry ? String(entry.subject || '').trim().toLowerCase() : hero.subject, looks, wear, body, pose, young });
            // The clothes as the player or the director said them: the plain t-shirt of the young is not hers.
            cast.push({ card: hero.card, version: hero.version, name, wear, outfit: hero.outfit, off: hero.outfit ? (hero.off || []).length : 0 });
        }
        // A backdrop of a collection stands instead of the place, unless the player wants both: then neither the place nor its references go.
        let placeTags = '';
        if (!placeOff(draft)) {
            const place = chosenPlace(), words = place ? placeWords(place) : null;
            const own = place ? words.english || inTags(words.text, draft.en.placeCard) : inTags(draft.place.text, draft.en.place);
            if (own === null) return null;
            placeTags = joinTags(own, refTags('place'));
        }
        const behind = backdropTags(draft);
        if (behind === null) return null;
        const made = assemblePrompt({ heroes, scene, place: joinTags(placeTags, behind), view: frame });
        return { ...made, made: draftSignature(d()), edited: false, cast, placeTags, backdropTags: behind };
    }
    async function makePrompt(signal, step) {
        if (followBackdrop()) screen?.paintPlace();
        await describeRefs(signal, step);
        let prompt = await assemble(signal, step);
        if (!prompt) { await direct(signal, step); prompt = await assemble(signal, step); }
        if (!prompt) throw new Error('Режиссёр перевёл не всё, что написано по-русски. Нажми «Заполнить за меня» ещё раз или напиши эти поля по-английски.');
        d().prompt = prompt; saveState(); screen?.paintPrompt();
        return prompt;
    }

    const fill = () => job('pen', 'Режиссёр заполняет поля', async (signal, step) => {
        await direct(signal, step);
        await makePrompt(signal, step);
        return 'Готово: поля заполнены, промпт собран. Можно поправить или сразу рисовать.';
    });
    const rebuild = () => job('pen', 'Собираю промпт', async (signal, step) => { await makePrompt(signal, step); return 'Промпт собран заново.'; });
    const look = id => job('look', 'Смотрю на референс', async (signal, step) => {
        const ref = d().refs.find(one => one.id === id);
        // The tags leave the screen while the model looks: nothing typed there meanwhile gets lost under its answer.
        if (ref) { ref.seen = ''; screen?.paintRefs(); }
        await describeRefs(signal, step, id);
        return 'Референс описан тегами.';
    });
    const draw = () => job('scene', 'Готовлю промпт', async (signal, step) => {
        // A prompt of the fields is built again every time: a card of the library, an outfit or a place may have changed since, the fields not.
        const prompt = d().prompt?.edited ? d().prompt : await makePrompt(signal, step);
        // Her prompt by hand goes out as she wrote it (Sasha's word, 02.01.2027).
        // «Править целиком»: the whole prompt and the negative as she wrote them, the style adds nothing.
        const sent = prompt, exact = sent.exact, text = exact ? exact.text.trim() : promptText(sent), negative = exact ? exact.negative : sent.negative;
        if (!text.replace(/[|,\s]/g, '')) throw new Error('Рисовать пока нечего: напиши, что хочешь видеть, добавь героя или место.');
        if (hasCyrillic(text)) throw new Error('В промпте остались русские слова, NovelAI их не поймёт. Поправь промпт или нажми «Собрать заново».');
        if (exact && hasCyrillic(negative)) throw new Error('В негативе русские слова, NovelAI их не поймёт. Поправь «Весь негатив».');
        // The fields as they are drawn: what is typed while the artist works is the next picture.
        const draft = d(), ratio = draft.ratio, names = draft.heroes.map(nameOf), fields = { ...structuredClone(draft), prompt: structuredClone(prompt) }, stamp = draftStamp(draft);
        step('Рисую');
        pending = fields;
        let result;
        try {
            result = await generate(drawConfig({ text, ratio, negative, exact }),
                { signal, onStep: part => step(part === 'process' ? 'Проявляю картинку' : 'Рисую') });
        } finally { if (!result) pending = null; }
        // Paid for already: the picture is kept even when «Остановить» came too late.
        step('Сохраняю');
        let src;
        try { src = await storeWork(result.src).catch(() => storeWork(result.src)); }
        catch (error) {
            pending = null;
            const lost = new Error('Картинка нарисована, но файл не сохранился: ' + String(error?.message || error) + '. Проверь, запущена ли Таверна, и нарисуй ещё раз.');
            lost.keep = true;
            throw lost;
        }
        // The fields go with the picture, references too: «Изменить» brings all of them back.
        works().unshift({ id: studioId(), src, prompt: text, negative, ratio, at: Date.now(), names, draft: fields,
            cast: structuredClone(prompt.cast || []), place: { id: placeOff(fields) ? '' : fields.place.id, tags: prompt.placeTags || '' },
            backdrop: { id: fields.backdrop?.id || '', said: String(fields.backdrop?.text || '').trim(), tags: prompt.backdropTags || '' }, stamp });
        pending = null;
        d().shown = works()[0].id;
        saveState();
        return 'Картинка готова и лежит в студии.';
    });

    async function addRefs(files) {
        const images = [...files].filter(file => /^image\//.test(file.type));
        if (!images.length) return;
        const cut = await cropPhotos(images, { multiple: true });
        if (!cut?.length) return;
        let added = 0;
        for (const file of cut) {
            try {
                const src = await storeImage(await shrinkPhoto(file, 1536));
                d().refs.push({ id: studioId(), src, role: 'scene', hero: '', tags: '', seen: '' }); added++;
            } catch (error) { screen?.say(String(error?.message || error), true); }
        }
        if (!added) return;
        saveState(); screen?.paintRefs(); screen?.paintStale();
        screen?.say(added > 1 ? 'Референсы добавлены. Отметь у каждого, что на нём.' : 'Референс добавлен. Отметь, что на нём: вся картинка, фон, позы, одежда или внешность героя.');
    }
    /** A file of the studio is shared: the fields and every picture that was drawn with it. */
    const inUse = src => d().refs.some(ref => ref.src === src) || (pending?.refs || []).some(ref => ref?.src === src) || works().some(work => work.src === src || (Array.isArray(work.draft?.refs) ? work.draft.refs : []).some(ref => ref?.src === src));
    const dropUnused = sources => { for (const src of new Set(sources)) if (src && !inUse(src)) void dropImage(src).catch(() => {}); };
    async function dropRef(id) {
        const ref = d().refs.find(one => one.id === id);
        if (!ref) return;
        d().refs = d().refs.filter(one => one !== ref); saveState();
        screen?.paintRefs(); screen?.paintHeroes(); screen?.paintPlace(); screen?.paintStale();
        dropUnused([ref.src]);
    }
    const dropWork = id => dropWorks([id]);
    /** Pictures go, one or a whole stack: their files go too, unless the fields or another picture still hold them. */
    function dropWorks(ids) {
        const gone = new Set(ids), out = works().filter(one => gone.has(one.id));
        if (!out.length) return;
        studio().works = works().filter(one => !gone.has(one.id)); saveState();
        screen?.paintAll();
        dropUnused(out.flatMap(work => [work.src, ...(Array.isArray(work.draft?.refs) ? work.draft.refs.map(ref => ref?.src) : [])]));
    }
    /** The fields become others; references nobody needs any more go with the old ones. */
    function replaceDraft(next) {
        const old = d().refs.map(ref => ref.src);
        studio().draft = next; saveState();
        dropUnused(old);
    }
    const freshDraft = () => replaceDraft({ ...blankDraft(), ratio: d().ratio });
    function takeSettings(id) {
        const work = works().find(one => one.id === id);
        if (!work?.draft) return false;
        const next = normalizeStudio({ draft: work.draft }).draft;
        for (const ref of next.refs) if (ref.hero && !next.heroes.some(hero => hero.id === ref.hero)) ref.hero = '';
        // The prompt is as fresh as the fields: changed fields build a new one, unless it was written by hand.
        if (next.prompt) next.prompt.made = draftSignature(next);
        next.shown = work.id;
        replaceDraft(next);
        return true;
    }

    function open() {
        // Repaired on open, but not under the work that is running: it holds these very objects.
        if (!busy && !carrying.size) getState().studio = normalizeStudio(getState().studio);
        // Two screens in one window: everything drawn («home») and the fields of one picture («room»). «Назад» goes from the fields to the pictures.
        // `folder`: the stack open on the first screen. `picking`: the pictures chosen to be deleted, while the player chooses.
        let view = 'home', folder = '', picking = null, leave = () => {};
        const shelled = shell('Студия', 'spi-wardrobe spi-studio', { back: () => view === 'room' ? showHome() : picking ? stopPicking() : folder ? closeFolder() : leave(), styles: true }), { dialog, closed } = shelled;
        leave = shelled.leave;
        theme(dialog);
        const home = el('div', 'sps-home', '', dialog), room = el('div', 'sps-room', '', dialog), build = el('div', 'sps-build', '', room), side = el('div', 'sps-side', '', room);
        const status = el('div', 'spw-status sps-status', '', dialog); status.setAttribute('role', 'status');
        const say = (text, error = false, undo = null) => {
            status.replaceChildren(); status.classList.toggle('is-error', error);
            if (text) el('span', '', text, status);
            if (undo) control(status, undo.label, undo.run, { className: 'is-quiet', key: 'studio-undo' });
        };
        const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.hidden = true; dialog.append(input);
        input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; void addRefs(files); });

        // Keeps the caret where it was when a part is drawn anew under the fingers.
        const keep = paint => () => {
            const held = dialog.contains(document.activeElement) ? document.activeElement : null, key = held?.dataset?.key, from = held?.selectionStart, to = held?.selectionEnd;
            paint();
            if (!key) return;
            const again = dialog.querySelector('[data-key="' + CSS.escape(key) + '"]');
            if (!again || again === held) return;
            again.focus({ preventScroll: true });
            if (typeof from === 'number' && 'setSelectionRange' in again) try { again.setSelectionRange(from, to); } catch { /* not a text field */ }
        };
        const changed = () => { saveState(); paintStale(); };
        const field = (parent, { label, value, set, key, hint = '', rows = 2, placeholder = '' }) => {
            const box = el('label', 'spw-field', '', parent); el('span', '', label, box);
            const area = el('textarea', '', '', box); area.rows = rows; area.value = value; area.placeholder = placeholder; area.dataset.key = key; area.spellcheck = false;
            area.addEventListener('input', () => { set(area.value); changed(); });
            if (hint) el('small', '', hint, box);
            return area;
        };
        const head = (parent, title, note) => { const top = el('div', 'sps-head', '', parent); el('h3', '', title, top); if (note) el('small', '', note, top); return top; };
        const chip = (parent, { picture, figure, title, note, clear, key }) => {
            const box = el('div', 'sps-chip', '', parent), face = el('span', 'sps-chip-face', '', box), rest = () => figure?.() || icon('hanger');
            if (picture) { const image = el('img', '', '', face); image.alt = ''; image.src = picture; image.onerror = () => image.replaceWith(rest()); } else face.append(rest());
            const words = el('span', 'sps-chip-words', '', box); el('strong', '', title, words); if (note) el('small', '', note, words);
            control(box, 'Убрать: ' + title, clear, { glyph: 'cross', iconOnly: true, className: 'is-quiet', key });
            return box;
        };

        // What to draw ------------------------------------------------------------
        const wishBox = el('section', 'sps-part sps-wish', '', build);
        // The name of the picture: hers, or the director's when she leaves it empty. It names the picture and its stack, the prompt does not get it.
        const titleBox = el('label', 'spw-field sps-title', '', wishBox); el('span', '', 'Название', titleBox);
        const titleLine = el('input', 'sps-name', '', titleBox); titleLine.type = 'text'; titleLine.value = d().title; titleLine.dataset.key = 'studio-title'; titleLine.spellcheck = false;
        titleLine.placeholder = 'Пусто — придумает режиссёр'; titleLine.autocomplete = 'off';
        titleLine.addEventListener('input', () => { d().title = titleLine.value; saveState(); });
        // Named after it was drawn: the picture of these very fields takes the name too, not only the next one.
        titleLine.addEventListener('change', () => {
            const shown = works().find(work => work.id === d().shown);
            if (!shown?.draft || !shown.stamp || shown.stamp !== draftStamp(d()) || shown.draft.title === d().title) return;
            shown.draft.title = d().title; saveState(); paintWorks();
        });
        const wishArea = field(wishBox, { label: 'Что хочу видеть', value: d().wish, set: value => { d().wish = value; }, key: 'studio-wish', rows: 3,
            placeholder: 'Например: двое пьют кофе на балконе, закат, вид сбоку',
            hint: 'Можно написать только это: режиссёр заполнит пустые поля ниже тегами NovelAI. То, что ты заполнила сама, он не меняет, только переводит.' });
        const fillRow = el('div', 'sps-row', '', wishBox);
        const fillButton = control(fillRow, 'Заполнить за меня', fill, { glyph: 'idea', key: 'studio-fill', title: 'Один запрос к текстовой модели: пустые поля, перевод и сцена тегами NovelAI' });
        if (editPrompt) control(fillRow, 'Инструкция режиссёра', () => editPrompt('studio_director'), { glyph: 'words', className: 'is-quiet', key: 'studio-director-prompt', title: 'Что режиссёр Студии получает вместе с полями. Твой текст остаётся после обновлений.' });

        const heroesBox = el('section', 'sps-part', '', build), placeBox = el('section', 'sps-part', '', build), refsBox = el('section', 'sps-part', '', build);
        function pickHero(anchor) {
            void loadLibrary().then(() => anchor.isConnected && openMenu(anchor, 'Кто в кадре', [
                ...people.map(person => ({ label: person.name, note: (person.role === 'persona' ? 'Персона' : 'Из библиотеки') + (person.versions?.length > 1 ? ' · версий: ' + person.versions.length : ''), glyph: 'mirror', key: 'studio-pick-' + person.card, picture: faceOfPerson(person),
                    run: () => { const hero = { ...blankHero(), card: person.card, version: person.version || 'main', name: person.name }; d().heroes.push(hero); changed(); paintHeroes(); focusHero(hero.id); } })),
                { label: 'Свой герой', note: 'Описать словами, без библиотеки', glyph: 'pencil', key: 'studio-pick-own', run: () => { const hero = blankHero(); d().heroes.push(hero); changed(); paintHeroes(); focusHero(hero.id, true); } },
            ]));
        }
        const focusHero = (id, typing = false) => {
            const card = heroesBox.querySelector('[data-id="' + CSS.escape(id) + '"]');
            card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            (typing ? card?.querySelector('input,textarea') : card?.querySelector('button'))?.focus({ preventScroll: true });
        };
        // What an outfit looks like in the menu and on its chip: its photo or a drawing of it, else a drawing of its first garment.
        const outfitFace = (outfit, person) => {
            const piece = outfit.pieces?.find(one => !isPaint(one)) || outfit.pieces?.[0], figure = piece ? () => isPaint(piece) ? thingFigure(piece) : garmentFigure(piece) : null;
            return { picture: outfitPicture(outfit, person), figure };
        };
        const unfolded = new Set(); // heroes whose pieces are open: a press draws the heroes anew
        /** The pieces of the chosen outfit, each with a tick: a press takes it off this picture only, the outfit in the wardrobe stays whole. */
        function pieceList(parent, hero, outfit) {
            const order = Object.keys({ ...CLOSET_SLOTS, ...PAINT_SLOTS }), rank = piece => { const at = order.indexOf(piece.slot); return at < 0 ? order.length : at; };
            const pieces = outfitPieces(outfit.id).map((piece, at) => [piece, at]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([piece]) => piece);
            if (!pieces.length) return;
            const gone = new Set(hero.off || []), taken = pieces.filter(piece => gone.has(piece.id)), shown = pieces.filter(piece => !gone.has(piece.id));
            const fold = el('details', 'spw-fold sps-pieces', '', parent), top = el('summary', '', '', fold), about = el('span', '', '', top);
            fold.open = unfolded.has(hero.id); top.dataset.key = 'studio-pieces-' + hero.id;
            fold.addEventListener('toggle', () => { if (fold.open) unfolded.add(hero.id); else unfolded.delete(hero.id); });
            el('strong', '', plural(pieces.length, 'вещь', 'вещи', 'вещей') + (taken.length ? ', снято ' + taken.length : ''), about);
            el('small', '', shown.map(piece => piece.label).join(', ') || 'всё снято', about).lang = 'ru';
            const list = el('ul', 'spw-pieces', '', fold);
            list.setAttribute('aria-label', 'Вещи образа. Нажми, чтобы снять или надеть');
            for (const piece of pieces) {
                const on = !gone.has(piece.id), flip = el('button', 'spw-piece', '', el('li', '', '', list));
                flip.type = 'button'; flip.dataset.key = 'studio-piece-' + hero.id + '-' + piece.id;
                flip.setAttribute('aria-pressed', String(on)); flip.title = on ? 'Снять на этой картинке' : 'Надеть обратно';
                const tile = el('span', 'spw-tile', '', flip); tile.setAttribute('aria-hidden', 'true');
                tile.append(isPaint(piece) ? thingFigure(piece) : garmentFigure(piece));
                el('span', 'spw-mark', '', tile).append(icon('check'));
                el('span', 'spw-piece-name', piece.label, flip).lang = 'ru';
                el('small', '', on ? PAINT_SLOTS[piece.slot] || slotName(closet(), piece.slot) : isPaint(piece) && PAINT_SLOTS[piece.slot] ? 'смыто' : 'снято', flip);
                flip.addEventListener('click', () => { hero.off = on ? [...(hero.off || []), piece.id] : (hero.off || []).filter(id => id !== piece.id); changed(); paintHeroes(); });
            }
        }
        function heroCard(list, hero, index) {
            const person = personOf(hero), entry = entryOf(hero), name = nameOf(hero), young = youngHero(hero, entry?.base);
            const card = el('article', 'sps-hero', '', list); card.dataset.id = hero.id;
            const top = el('div', 'sps-hero-top', '', card), face = el('span', 'sps-face', '', top), picture = faceOfPerson(person);
            if (picture) { const image = el('img', '', '', face); image.alt = ''; image.src = picture; } else el('b', '', (name.trim()[0] || '?').toUpperCase(), face);
            const who = el('div', 'sps-who', '', top);
            if (hero.card) {
                el('strong', '', name, who);
                const version = person?.versions?.find(item => item.id === (person.version || 'main'));
                el('small', '', person ? (person.versions?.length > 1 ? 'Версия: ' + (version?.label || 'Основная') : 'Из библиотеки') : libraryFailed ? 'Библиотека не открылась' : 'Нет в библиотеке', who);
            } else {
                const line = el('input', 'sps-name', '', who); line.type = 'text'; line.value = hero.name; line.placeholder = 'Имя'; line.dataset.key = 'studio-hero-name-' + hero.id; line.setAttribute('aria-label', 'Имя героя ' + (index + 1));
                line.addEventListener('input', () => { hero.name = line.value; changed(); });
                el('small', '', 'Свой герой', who);
            }
            const acts = el('div', 'sps-hero-acts', '', top);
            if (person?.versions?.length > 1) {
                const swap = control(acts, 'Другая версия', () => openMenu(swap, '«' + name + '»', person.versions.map(item => ({ label: item.label || 'Основная', note: item.id === (person.version || 'main') ? 'Сейчас' : '', glyph: 'swap', key: 'studio-version-' + item.id,
                    run: () => { hero.version = item.id; if (hero.outfit && !outfitsOf(hero).some(outfit => outfit.id === hero.outfit)) { hero.outfit = ''; hero.off = []; } changed(); paintHeroes(); } }))), { glyph: 'swap', iconOnly: true, key: 'studio-version-' + hero.id });
            }
            const bin = control(acts, 'Убрать «' + name + '» из кадра', () => askDelete(bin, { title: 'Убрать «' + name + '» из кадра?', note: 'Его поля в студии пропадут, карточка в библиотеке останется.', run: () => {
                d().heroes = d().heroes.filter(one => one !== hero);
                for (const ref of d().refs) if (ref.hero === hero.id) ref.hero = '';
                changed(); paintHeroes(); paintRefs();
            } }), { glyph: 'bin', iconOnly: true, className: 'is-danger', key: 'studio-hero-drop-' + hero.id });
            if (!hero.card) {
                const kinds = el('div', 'sps-pills', '', card); kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'Кто это');
                for (const [kind, label] of SUBJECT_NAMES) {
                    const pill = control(kinds, label, () => { hero.subject = hero.subject === kind ? '' : kind; changed(); paintHeroes(); }, { key: 'studio-kind-' + hero.id + '-' + kind });
                    pill.setAttribute('role', 'radio'); pill.setAttribute('aria-checked', String(hero.subject === kind));
                }
                field(card, { label: 'Внешность', value: hero.looks, set: value => { hero.looks = value; }, key: 'studio-looks-' + hero.id, placeholder: refsFor('looks', hero.id).length ? 'Возьмётся с референса, можно дописать' : 'Пусто — режиссёр опишет по пожеланию' });
            }
            const outfit = hero.outfit && outfitsOf(hero).find(item => item.id === hero.outfit);
            const clothes = el('div', 'sps-clothes', '', card);
            if (outfit) {
                chip(clothes, { ...outfitFace(outfit, person), title: outfit.name, note: 'Образ из гардероба', key: 'studio-outfit-clear-' + hero.id, clear: () => { hero.outfit = ''; hero.off = []; changed(); paintHeroes(); } });
                pieceList(clothes, hero, outfit);
            } else {
                field(clothes, { label: 'Одежда', value: hero.wear, set: value => { hero.wear = value; }, key: 'studio-wear-' + hero.id, placeholder: refsFor('outfit', hero.id).length ? 'Возьмётся с референса, можно дописать' : 'Пусто — режиссёр решит сам' });
                const own = outfitsOf(hero);
                if (own.length) {
                    const pick = control(clothes, 'Из гардероба', () => openMenu(pick, 'Образ для «' + name + '»', own.map(item => ({ label: item.name, note: item.pieces?.length ? plural(item.pieces.length, 'вещь', 'вещи', 'вещей') : 'не описан', glyph: 'hanger', key: 'studio-outfit-' + item.id, ...outfitFace(item, person),
                        run: () => { hero.outfit = item.id; hero.off = []; changed(); paintHeroes(); } }))), { glyph: 'hanger', className: 'is-quiet', key: 'studio-outfit-pick-' + hero.id });
                }
            }
            field(card, { label: 'Поза и действие', value: hero.pose, set: value => { hero.pose = value; }, key: 'studio-pose-' + hero.id, rows: 1, placeholder: refsFor('poses').length ? 'Возьмётся с референса поз' : 'Пусто — режиссёр решит сам' });
            if (young) el('p', 'spw-hint is-warn', 'Юный герой: ничего откровенного, а что не прикрыто, нарисуется в простых футболке и шортах.', card);
            if (hero.card && !person && !libraryFailed) el('p', 'spw-hint is-warn', 'Этой карточки больше нет в библиотеке: убери героя или выбери заново.', card);
        }
        const paintHeroes = keep(() => {
            heroesBox.replaceChildren();
            head(heroesBox, 'Герои', d().heroes.length ? '' : 'Можно без героев: пейзаж, предмет, животное');
            const list = el('div', 'sps-heroes', '', heroesBox);
            d().heroes.forEach((hero, index) => heroCard(list, hero, index));
            const add = control(heroesBox, 'Добавить героя', () => pickHero(add), { glyph: 'plus', key: 'studio-hero-add' });
        });
        const paintPlace = keep(() => {
            placeBox.replaceChildren();
            head(placeBox, 'Место и фон');
            followBackdrop();
            const place = chosenPlace(), off = placeOff(d()), spot = el('div', 'sps-place-part' + (off ? ' is-off' : ''), '', placeBox);
            const offNote = el('p', 'spw-hint', 'Место сейчас не рисуется, и референсы фона тоже: вместо них фон коллекции. Нужно и то и другое — поставь галочку «Вместе с местом».', spot);
            offNote.hidden = !off;
            // Her words of the backdrop may be wiped or typed again: the place wakes and sleeps with them, without a new paint.
            const wake = () => { const now = placeOff(d()); spot.classList.toggle('is-off', now); offNote.hidden = !now; };
            if (place) chip(spot, { picture: place.photo || '', figure: () => icon('pin'), title: place.name || 'Место', note: 'Из «Мест»', key: 'studio-place-clear', clear: () => { d().place.id = ''; changed(); paintPlace(); } });
            else {
                field(spot, { label: 'Своими словами', value: d().place.text, set: value => { d().place.text = value; }, key: 'studio-place', placeholder: refsFor('place').length ? 'Возьмётся с референса, можно дописать' : 'Пусто — по пожеланию, или фон решит художник' });
                const list = placeList().filter(item => item.name || item.photo);
                if (list.length) {
                    const pick = control(spot, 'Из «Мест»', () => openMenu(pick, 'Место', list.map(item => ({ label: item.name || 'Без названия', note: placeWords(item).text.slice(0, 80), glyph: 'pin', key: 'studio-place-' + item.id, picture: item.photo || '',
                        run: () => { d().place.id = item.id; changed(); paintPlace(); } }))), { glyph: 'pin', className: 'is-quiet', key: 'studio-place-pick' });
                }
            }
            // The backdrop of a collection: a copy of its words. What she changes here stays in this picture, the collection keeps its own.
            const behind = d().backdrop, part = el('div', 'sps-backdrop', '', placeBox);
            if (behind) {
                const live = backdropList().find(item => item.id === behind.id), kept = live || (closet()?.collections || []).find(item => item.id === behind.id);
                // Gone or emptied in the wardrobe: the words stay here, as they were.
                const note = live ? 'Фон коллекции гардероба' : kept ? 'У коллекции больше нет фона: слова остались здесь' : 'Коллекции больше нет: слова остались здесь';
                chip(part, { picture: live?.cover || behind.cover, figure: () => icon('picture'), title: kept?.name || behind.name || 'Фон коллекции', note, key: 'studio-backdrop-clear', clear: () => { d().backdrop = null; changed(); paintPlace(); } });
                let reset = null;
                field(part, { label: 'Слова фона', value: behind.text, set: value => { behind.text = value; wake(); if (reset) reset.hidden = value.trim() === behind.from.trim(); }, key: 'studio-backdrop-text', rows: 2, placeholder: 'Пусто — фона не будет, место вернётся',
                    hint: 'Правь как хочешь: это только для Студии, фон самой коллекции не меняется.' });
                const row = el('div', 'sps-row sps-backdrop-row', '', part), holder = el('label', 'spw-check', '', row), tick = el('input', '', '', holder);
                tick.type = 'checkbox'; tick.checked = behind.withPlace; tick.dataset.key = 'studio-backdrop-place';
                el('span', '', 'Вместе с местом', holder);
                holder.title = 'Обычно фон стоит вместо места. С галочкой в промпт уйдут оба: вдруг у тебя они сойдутся.';
                tick.addEventListener('change', () => { behind.withPlace = tick.checked; changed(); paintPlace(); });
                reset = control(row, 'Как в коллекции', () => { behind.text = behind.from; changed(); paintPlace(); }, { glyph: 'back', className: 'is-quiet', key: 'studio-backdrop-reset', title: 'Вернуть слова фона, какими они были в коллекции' });
                reset.hidden = behind.text.trim() === behind.from.trim();
            } else {
                const list = backdropList();
                if (list.length) {
                    const pick = control(part, 'Фон из коллекции', () => openMenu(pick, 'Фон из коллекции', list.map(item => ({ label: item.name || 'Коллекция', note: [item.ownerName, item.backdrop].filter(Boolean).join(' · ').slice(0, 90), glyph: 'picture', picture: item.cover || '', key: 'studio-backdrop-' + item.id,
                        run: () => { d().backdrop = { id: item.id, name: item.name || '', cover: item.cover || '', text: item.backdrop, from: item.backdrop, english: item.backdropEnglish || '', withPlace: false }; changed(); paintPlace(); } }))),
                        { glyph: 'picture', className: 'is-quiet', key: 'studio-backdrop-pick', title: 'Фон одной из коллекций гардероба. Он встанет вместо места' });
                }
            }
        });
        const paintRefs = keep(() => {
            refsBox.replaceChildren();
            head(refsBox, 'Референсы', 'Их видит только модель с глазами, NovelAI получает теги. У каждого своя роль.');
            const grid = el('div', 'sps-refs', '', refsBox), all = d().refs;
            all.forEach(ref => {
                const card = el('article', 'sps-ref', '', grid); card.dataset.id = ref.id;
                const frame = el('button', 'sps-ref-face', '', card); frame.type = 'button'; frame.dataset.key = 'studio-ref-open-' + ref.id;
                frame.setAttribute('aria-label', 'Открыть референс: ' + roleName(ref.role));
                const image = el('img', '', '', frame); image.alt = '';
                // The card follows its picture a little: from 3:4 to 4:3, so a wide one stays wide and a tall one tall.
                image.addEventListener('load', () => { if (image.naturalWidth && image.naturalHeight) frame.style.setProperty('--ratio', String(Math.min(4 / 3, Math.max(3 / 4, image.naturalWidth / image.naturalHeight)))); }, { once: true });
                image.src = ref.src;
                frame.addEventListener('click', () => viewImage(frame, ref.src, 'Референс', pictureSet(all.map(one => ({ src: one.src, label: roleName(one.role) })), ref.src)));
                const role = control(card, roleName(ref.role), () => openMenu(role, 'Что на референсе', REF_ROLES.map(([key, label, note]) => ({ label, note, glyph: key === ref.role ? 'check' : 'picture', key: 'studio-role-' + key,
                    run: () => { ref.role = key; if (!HERO_ROLES.has(key)) ref.hero = ''; else if (!ref.hero && d().heroes.length === 1) ref.hero = d().heroes[0].id; changed(); paintRefs(); paintHeroes(); paintPlace(); } }))), { glyph: 'down', className: 'sps-ref-role', key: 'studio-ref-role-' + ref.id });
                if (HERO_ROLES.has(ref.role)) {
                    const owner = d().heroes.find(hero => hero.id === ref.hero);
                    const whose = control(card, owner ? nameOf(owner) : 'Чей?', () => d().heroes.length ? openMenu(whose, roleName(ref.role), d().heroes.map(hero => ({ label: nameOf(hero), glyph: hero.id === ref.hero ? 'check' : 'mirror', key: 'studio-whose-' + hero.id,
                        run: () => { ref.hero = hero.id; changed(); paintRefs(); paintHeroes(); } }))) : say('Сначала добавь героя, чью одежду или внешность показывает референс.', true), { glyph: 'mirror', className: 'is-quiet' + (owner ? '' : ' is-asking'), key: 'studio-ref-whose-' + ref.id });
                }
                const seen = ref.seen === ref.role && ref.tags;
                if (seen) {
                    // The tags of the model are hers to change: they go into the prompt as she leaves them.
                    const tags = el('textarea', 'sps-ref-tags', '', card); tags.rows = 3; tags.value = ref.tags; tags.spellcheck = false; tags.dataset.key = 'studio-ref-tags-' + ref.id;
                    tags.setAttribute('aria-label', 'Теги референса «' + roleName(ref.role) + '», их можно поправить');
                    tags.addEventListener('input', () => { ref.tags = tags.value; changed(); });
                    // Emptied: the model looks at it again before the next prompt.
                    tags.addEventListener('change', () => { if (ref.tags.trim()) return; ref.tags = ''; ref.seen = ''; changed(); paintRefs(); });
                } else el('p', 'sps-ref-tags is-new', 'Ещё не описан: опишется сам перед промптом', card);
                const foot = el('div', 'sps-ref-foot', '', card);
                control(foot, seen ? 'Описать заново' : 'Описать сейчас', () => look(ref.id), { glyph: 'eye', iconOnly: true, className: 'is-quiet', key: 'studio-ref-look-' + ref.id });
                const bin = control(foot, 'Удалить референс', () => askDelete(bin, { title: 'Удалить референс?', note: 'Картинка пропадёт из студии.', run: () => void dropRef(ref.id) }), { glyph: 'bin', iconOnly: true, className: 'is-danger', key: 'studio-ref-drop-' + ref.id });
            });
            const add = el('button', 'sps-ref-add', '', grid); add.type = 'button'; add.dataset.key = 'studio-ref-add';
            add.setAttribute('aria-label', 'Добавить референс');
            add.append(icon('plus')); el('strong', '', 'Референс', add);
            add.addEventListener('click', () => input.click());
            if (!all.length) el('p', 'sps-ref-hint', 'Фон, позы, одежда или внешность героя. Можно перетащить картинку сюда или вставить Ctrl+V.', grid);
            else el('p', 'sps-ref-hint', 'Теги под картинкой можно поправить руками. Сотрёшь всё — модель посмотрит заново.', refsBox);
            if (editPrompt) control(refsBox, 'Как модель смотрит на референсы', () => editPrompt('studio_reference'), { glyph: 'words', className: 'is-quiet', key: 'studio-ref-prompt', title: 'Инструкция модели с глазами для референсов Студии. Твой текст остаётся после обновлений.' });
        });

        // The picture -------------------------------------------------------------
        const stage = el('section', 'sps-stage', '', side), frame = el('div', 'sps-frame', '', stage);
        const tools = el('div', 'sps-tools', '', stage), ratios = el('div', 'sps-ratios', '', tools), viewSpot = el('div', 'sps-view', '', tools);
        ratios.setAttribute('role', 'radiogroup'); ratios.setAttribute('aria-label', 'Размер картинки');
        const go = el('div', 'sps-go', '', stage);
        const promptBox = el('details', 'spw-fold sps-prompt', '', side), gallery = el('section', 'sps-works', '', side);
        const summary = el('summary', '', '', promptBox); summary.dataset.key = 'studio-prompt-fold';
        const summaryWords = el('span', '', '', summary); el('strong', '', 'Промпт для NovelAI', summaryWords); const staleNote = el('small', '', '', summaryWords);
        const promptBody = el('div', 'sps-prompt-body', '', promptBox);
        // The style may have changed with the ✦ button meanwhile: an unfolded prompt shows the request as it is now.
        promptBox.addEventListener('toggle', () => { if (promptBox.open) paintPrompt(); });

        function paintFrame() {
            const last = shownWork(), ratio = last ? last.ratio : d().ratio, [w, h] = ratio.split(':').map(Number);
            frame.style.setProperty('--ratio', w + ' / ' + h);
            frame.replaceChildren();
            if (last) {
                const open = el('button', 'sps-shot', '', frame); open.type = 'button'; open.dataset.key = 'studio-shot';
                open.setAttribute('aria-label', 'Последняя картинка, ' + when(last.at));
                const image = el('img', '', '', open); image.alt = ''; image.src = last.src;
                const show = () => viewImage(open, last.src, 'Студия', pictureSet(works().map(work => ({ src: work.src, label: when(work.at) })), last.src));
                open.addEventListener('click', show);
                zoomButton(frame, 'последняя картинка', show, { corner: true, key: 'studio-zoom' });
            } else {
                const empty = el('div', 'sps-empty', '', frame);
                el('span', 'sps-sweep', '', empty);
                el('strong', '', 'Здесь будет картинка', empty);
                el('small', '', 'Всё, что нарисуешь, останется в студии', empty);
            }
            waiting = null;
            if (busy) {
                waiting = { kind: busy.kind, view: waitingView(document, { kind: busy.kind, text: busy.label, since: busy.since }) };
                waiting.view.node.classList.add('spw-busy'); frame.append(waiting.view.node);
            }
        }
        let waiting = null;
        function paintRatios() {
            ratios.replaceChildren();
            for (const [key, label, words] of STUDIO_RATIOS) {
                const pill = el('button', 'sps-ratio', '', ratios); pill.type = 'button'; pill.dataset.key = 'studio-ratio-' + key;
                pill.setAttribute('role', 'radio'); pill.setAttribute('aria-checked', String(d().ratio === key)); pill.title = label + ': размер следующей картинки'; pill.setAttribute('aria-label', label + ' ' + words);
                const [w, h] = key.split(':').map(Number), box = el('span', 'sps-ratio-box', '', pill); box.style.setProperty('--w', String(w)); box.style.setProperty('--h', String(h));
                el('span', '', words, pill);
                pill.addEventListener('click', () => { d().ratio = key; saveState(); paintRatios(); if (!shownWork()) paintFrame(); if (promptBox.open) paintPrompt(); });
            }
        }
        function paintView() {
            viewSpot.replaceChildren(createViewPill(document, { value: d().view, auto: d().autoView ? { frame: d().autoView, why: 'так решил режиссёр' } : null, key: 'studio-view',
                pick: value => { d().view = value; changed(); paintView(); } }));
        }
        function paintGo() {
            go.replaceChildren();
            if (busy) control(go, 'Остановить', () => busy?.controller.abort(), { glyph: 'cross', className: 'is-main', key: 'studio-stop' });
            else control(go, 'Нарисовать', draw, { glyph: 'brush', className: 'is-main', key: 'studio-draw', title: 'Одна картинка NovelAI в активном стиле' });
            const last = shownWork();
            if (last && !busy) {
                control(go, 'Скачать', () => void savePicture(last.src, 'sp-imagen-studio'), { glyph: 'save', key: 'studio-save' });
                // Its clothes, place and backdrop: to the wardrobe, «Места» and a collection, without looking for «⋯».
                if (takeItems(go, last).some(Boolean)) { const take = control(go, 'Забрать', () => openMenu(take, 'Забрать с картинки', takeItems(take, last)), { glyph: 'bag', key: 'studio-take', title: 'Наряд в гардероб, место в «Места», фон в коллекцию' }); }
            }
            fillButton.disabled = Boolean(busy);
        }
        const paintPrompt = keep(() => {
            promptBody.replaceChildren();
            const prompt = d().prompt;
            if (!prompt) { el('p', 'spw-hint', 'Появится после «Заполнить за меня» или перед рисованием. Его можно поправить руками.', promptBody); paintStale(); return; }
            const area = (parent, label, value, set, key, rows = 3) => {
                const box = el('label', 'spw-field', '', parent); el('span', '', label, box);
                const text = el('textarea', '', '', box); text.rows = rows; text.value = value; text.spellcheck = false; text.dataset.key = key;
                text.addEventListener('input', () => { set(text.value); prompt.edited = true; changed(); paintFull(); });
                return box;
            };
            const full = el('section', 'sps-full', '', promptBody);
            if (prompt.exact) {
                // The whole prompt by hand: what is written here is what NovelAI gets.
                el('p', 'spw-hint', 'Уходит в NovelAI слово в слово: стиль, теги качества и негатив стиля больше не добавляются. Знак «|» отделяет героев от общей части.', promptBody);
                area(promptBody, 'Весь промпт', prompt.exact.text, value => { prompt.exact.text = value; }, 'studio-exact-text', 6);
                area(promptBody, 'Весь негатив', prompt.exact.negative, value => { prompt.exact.negative = value; }, 'studio-exact-negative', 3);
            } else {
                area(promptBody, 'Сцена', prompt.base, value => { prompt.base = value; }, 'studio-prompt-base');
                prompt.people.forEach((one, index) => area(promptBody, one.name || 'Герой ' + (index + 1), one.text, value => { one.text = value; }, 'studio-prompt-' + index));
            }
            promptBody.append(full);
            function paintFull() {
                full.replaceChildren();
                const seen = fullPreview();
                if (!seen) { el('p', 'spw-hint', 'Полный вид запроса есть только для NovelAI.', full); return; }
                if (seen.error) { el('p', 'spw-hint is-warn', 'Запрос пока не собрать: ' + seen.error, full); return; }
                const top = el('div', 'sps-full-head', '', full);
                el('strong', '', prompt.exact ? 'Так увидит NovelAI' : 'Что получит NovelAI', top);
                el('small', '', [prompt.exact ? 'без стиля' : seen.style ? 'стиль «' + seen.style + '»' : '', seen.model, seen.width ? seen.width + '×' + seen.height : ''].filter(Boolean).join(' · '), top);
                const part = (label, words, quiet = '', negative = false) => {
                    const row = el('div', 'sps-full-part' + (negative ? ' is-negative' : ''), '', full); el('span', '', label, row);
                    el('p', words ? '' : 'is-empty', words || quiet || 'Пусто', row);
                };
                // A hero with nothing written does not go out: the names follow those that do.
                const sent = prompt.exact ? [] : prompt.people.filter(one => one.text.trim()), who = index => sent[index]?.name || 'Герой ' + (index + 1);
                if (seen.characters.length > seen.limit) el('p', 'spw-hint is-warn', 'Героев ' + seen.characters.length + ', а ' + seen.model + ' берёт до ' + seen.limit + ': NovelAI такой запрос не примет. Убери лишних или выбери стиль с V5.', full);
                part('Общая часть', seen.base);
                seen.characters.forEach((words, index) => part(who(index), words));
                if (seen.medium) part('Негатив', '', 'У V5 Full Medium негатив ставит сам NovelAI, свой не уходит.', true);
                else {
                    part('Негатив', seen.negative, '', true);
                    seen.negativeCharacters.forEach((words, index) => { if (words) part('Негатив: ' + who(index), words, '', true); });
                }
                if (!prompt.exact) control(full, 'Править целиком', () => {
                    const now = fullPreview();
                    if (!now || now.error) return;
                    prompt.exact = { text: [now.base, ...now.characters].join(' | '), negative: now.negativeCharacters.some(Boolean) ? [now.negative, ...now.negativeCharacters].join(' | ') : now.negative };
                    prompt.edited = true; changed(); paintPrompt();
                    promptBody.querySelector('[data-key="studio-exact-text"]')?.focus({ preventScroll: true });
                }, { glyph: 'pencil', className: 'is-quiet', key: 'studio-exact-on', title: 'Весь запрос со стилем и негативом станет твоим текстом: что напишешь, то и уйдёт' });
            }
            paintFull();
            const foot = el('div', 'sps-row', '', promptBody);
            if (prompt.exact) control(foot, 'Вернуть по частям', () => { prompt.exact = null; changed(); paintPrompt(); }, { glyph: 'back', className: 'is-quiet', key: 'studio-exact-off', title: 'Снова сцена и герои отдельно, а стиль и негатив добавятся сами' });
            let asked = 0;
            const again = control(foot, 'Собрать заново', () => {
                if (d().prompt?.edited && performance.now() - asked > 4000) { asked = performance.now(); again.classList.add('is-asking'); again.querySelector('span').textContent = 'Правки пропадут. Собрать?'; return; }
                void rebuild();
            }, { glyph: 'swap', className: 'is-quiet', key: 'studio-rebuild' });
            paintStale();
        });
        function paintStale() {
            const prompt = d().prompt, fresh = usablePrompt();
            staleNote.textContent = !prompt ? 'Соберётся сам' : prompt.exact ? (prompt.made === draftSignature(d()) ? 'Свой промпт целиком: уйдёт слово в слово' : 'Свой промпт целиком, а поля с тех пор менялись: «Собрать заново» возьмёт их') : prompt.edited ? (prompt.made === draftSignature(d()) ? 'Поправлен руками' : 'Поправлен руками, а поля с тех пор менялись: «Собрать заново» возьмёт их') : fresh ? 'Собран, можно поправить' : 'Поля изменились: соберётся заново при рисовании';
            promptBox.classList.toggle('is-stale', Boolean(prompt && (!fresh || prompt.edited && prompt.made !== draftSignature(d()))));
        }
        const shownWork = () => d().shown ? works().find(work => work.id === d().shown) || null : null;
        function paintWorks() {
            gallery.replaceChildren();
            const all = works();
            head(gallery, 'Все картинки студии', all.length ? String(all.length) : 'Пока пусто');
            paintFrame(); paintGo();
            if (!all.length) return;
            const grid = el('div', 'sps-grid', '', gallery);
            for (const series of workSeries(all)) if (series.list.length > 1) stackTile(grid, series, 'room'); else workTile(grid, series.list[0], 'room');
        }
        /** A picture of the studio: a press shows it big, «⋯» holds everything else. */
        function workTile(grid, work, where, set = works()) {
            const tile = el('article', 'sps-work', '', grid), face = el('button', 'sps-work-face', '', tile);
            tile.dataset.id = work.id; tile.style.setProperty('--ratio', work.ratio.replace(':', ' / '));
            face.type = 'button'; face.dataset.key = 'studio-' + where + '-work-' + work.id;
            const image = el('img', '', '', face); image.alt = ''; image.src = work.src; image.loading = 'lazy'; image.onerror = () => tile.classList.add('is-lost');
            if (picking && where !== 'room') pickable(tile, face, [work.id], 'Картинка ' + when(work.at));
            else {
                face.setAttribute('aria-label', 'Картинка ' + when(work.at) + (work.names.length ? ': ' + work.names.join(', ') : '') + ', открыть крупно');
                face.addEventListener('click', () => viewImage(face, work.src, 'Студия', pictureSet(set.map(one => ({ src: one.src, label: when(one.at) })), work.src)));
            }
            if (where !== 'room') {
                const words = el('div', 'sps-work-words', '', tile);
                el('strong', '', where === 'folder' ? when(work.at) : workTitle(work), words);
                el('small', '', where === 'folder' ? work === set[0] ? 'Последняя' : '' : when(work.at), words);
            }
            if (!picking || where === 'room') {
                const more = control(tile, 'Что сделать с картинкой', () => workMenu(more, work), { glyph: 'more', iconOnly: true, className: 'sps-work-more', key: 'studio-' + where + '-work-more-' + work.id });
                editButton(tile, work, where + '-work-' + work.id);
            }
            return tile;
        }
        /** Pictures drawn again from the same fields: the newest on top, two more peeking from behind, and their number. */
        function stackTile(grid, { key, list }, where) {
            const [last, ...rest] = list, tile = el('article', 'sps-work sps-stack', '', grid), pile = el('div', 'sps-stack-pile', '', tile);
            tile.dataset.id = last.id;
            rest.slice(0, 2).forEach((work, index) => {
                const sheet = el('span', 'sps-stack-sheet', '', pile), image = el('img', '', '', sheet);
                sheet.style.setProperty('--at', String(index + 1)); sheet.setAttribute('aria-hidden', 'true');
                image.alt = ''; image.src = work.src; image.loading = 'lazy'; image.onerror = () => image.remove();
            });
            const face = el('button', 'sps-work-face', '', pile), image = el('img', '', '', face), count = plural(list.length, 'картинка', 'картинки', 'картинок');
            face.type = 'button'; face.dataset.key = 'studio-' + where + '-stack-' + key;
            image.alt = ''; image.src = last.src; image.loading = 'lazy'; image.onerror = () => tile.classList.add('is-lost');
            const badge = el('span', 'sps-stack-count', '', face); badge.append(icon('picture')); el('b', '', String(list.length), badge);
            if (picking && where !== 'room') pickable(tile, face, list.map(work => work.id), 'Стопка: ' + count);
            else {
                face.setAttribute('aria-label', 'Стопка: ' + count + ', ' + workTitle(last) + '. Открыть');
                face.addEventListener('click', () => openFolder(key));
            }
            if (where !== 'room') {
                const words = el('div', 'sps-work-words', '', tile);
                el('strong', '', workTitle(last), words);
                el('small', '', count + ' · ' + when(last.at), words);
            }
            if (!picking || where === 'room') {
                const more = control(tile, 'Что сделать со стопкой', () => openMenu(more, count, [
                    { label: 'Открыть стопку', note: 'Все перерисовки этой картинки', glyph: 'picture', key: 'studio-stack-open', run: () => openFolder(key) },
                    { label: 'Оставить только последнюю', note: 'Остальные ' + (list.length - 1) + ' удалятся', glyph: 'check', key: 'studio-stack-last', run: () => askDelete(more, { title: 'Оставить только последнюю?', note: plural(list.length - 1, 'картинка', 'картинки', 'картинок') + ' этой стопки удалится.', run: () => dropWorks(rest.map(work => work.id)) }) },
                    { label: 'Удалить всю стопку', glyph: 'bin', key: 'studio-stack-drop', run: () => askDelete(more, { title: 'Удалить всю стопку?', note: 'Все ' + count + ' пропадут из студии. Что уже перенесено в гардероб и «Места», останется там.', run: () => dropWorks(list.map(work => work.id)) }) },
                ]), { glyph: 'more', iconOnly: true, className: 'sps-work-more', key: 'studio-' + where + '-stack-more-' + key });
                editButton(tile, last, where + '-stack-' + key);
            }
            return tile;
        }
        /** The pencil under «⋯»: the fields of this picture come back at once, no menu on the way. Only a picture that keeps its fields. */
        function editButton(tile, work, key) {
            if (!work.draft) return null;
            const edit = control(tile, 'Изменить и нарисовать ещё', () => reuse(edit, work), { glyph: 'pencil', iconOnly: true, className: 'sps-work-edit', key: 'studio-' + key + '-edit', title: 'Изменить и нарисовать ещё: поля, референсы и промпт станут как у этой картинки' });
            return edit;
        }
        /** While the player chooses what to delete, a press marks a picture or a whole stack instead of opening it. */
        function pickable(tile, face, ids, label) {
            const on = ids.every(id => picking.has(id));
            tile.classList.add('is-picking'); tile.classList.toggle('is-picked', on);
            face.setAttribute('aria-pressed', String(on)); face.setAttribute('aria-label', label + (on ? ', выбрано' : ', выбрать'));
            el('span', 'spw-mark sps-pick-mark', '', face).append(icon('check'));
            face.addEventListener('click', () => { for (const id of ids) if (on) picking.delete(id); else picking.add(id); keep(paintHome)(); });
        }
        function openFolder(key) {
            if (view !== 'home') { view = 'home'; room.hidden = true; home.hidden = false; dialog.classList.add('is-home'); }
            folder = key; picking = null; paintHome(); home.scrollTop = 0;
            home.querySelector('[data-key="studio-folder-back"]')?.focus({ preventScroll: true });
        }
        function closeFolder() {
            const key = folder; folder = ''; picking = null; paintHome();
            home.querySelector('[data-key="' + CSS.escape('studio-home-stack-' + key) + '"]')?.focus({ preventScroll: true });
        }
        function stopPicking() { picking = null; paintHome(); home.querySelector('[data-key="studio-pick"]')?.focus({ preventScroll: true }); }
        /** The buttons of choosing: start it, or delete what is chosen, choose all of `ids`, stop. */
        function pickBar(parent, ids, { last = null } = {}) {
            const bar = el('div', 'sps-pick-bar', '', parent);
            if (!picking) {
                control(bar, 'Выбрать', () => { picking = new Set(); keep(paintHome)(); home.querySelector('[data-key="studio-pick-cancel"]')?.focus({ preventScroll: true }); }, { glyph: 'check', className: 'is-quiet', key: 'studio-pick', title: 'Отметить ненужные и удалить разом' });
                if (last) { const thin = control(bar, 'Оставить только последнюю', () => askDelete(thin, { title: 'Оставить только последнюю?', note: plural(ids.length - 1, 'картинка', 'картинки', 'картинок') + ' этой стопки удалится.', run: () => dropWorks(ids.filter(id => id !== last)) }), { glyph: 'bin', className: 'is-quiet', key: 'studio-keep-last' }); }
                return bar;
            }
            const chosen = ids.filter(id => picking.has(id)), all = chosen.length === ids.length;
            const drop = control(bar, chosen.length ? 'Удалить: ' + plural(chosen.length, 'картинка', 'картинки', 'картинок') : 'Отметь ненужные', () => askDelete(drop, {
                title: 'Удалить ' + plural(chosen.length, 'картинку', 'картинки', 'картинок') + '?', note: 'Они пропадут из студии. Что уже перенесено в гардероб и «Места», останется там.',
                run: () => { picking = null; dropWorks(chosen); },
            }), { glyph: 'bin', className: 'is-danger', key: 'studio-pick-drop' });
            drop.disabled = !chosen.length;
            control(bar, all ? 'Снять выбор' : 'Выбрать все', () => { if (all) picking.clear(); else for (const id of ids) picking.add(id); keep(paintHome)(); }, { glyph: all ? 'cross' : 'check', className: 'is-quiet', key: 'studio-pick-all' });
            control(bar, 'Готово', stopPicking, { className: 'is-quiet', key: 'studio-pick-cancel' });
            return bar;
        }
        /** One stack open: every picture of it, and the ways to thin it out. */
        function paintFolder(series) {
            const { list } = series, top = el('div', 'sps-home-top sps-folder-top', '', home);
            control(top, 'Все картинки', closeFolder, { glyph: 'back', className: 'is-quiet', key: 'studio-folder-back' });
            const words = el('div', 'sps-folder-words', '', top);
            el('h3', '', workTitle(list[0]), words);
            el('small', '', plural(list.length, 'картинка', 'картинки', 'картинок') + ' из одних и тех же полей и промпта', words);
            pickBar(home, list.map(work => work.id), { last: list[0].id });
            const grid = el('div', 'sps-home-grid', '', home);
            for (const work of list) workTile(grid, work, 'folder', list);
        }
        /** The backdrop of a picture: the one of a collection as she left it, else the words of its place. */
        const workBackdrop = work => {
            if (work.backdrop?.tags) return { id: work.backdrop.id, said: work.backdrop.said || work.backdrop.tags, tags: work.backdrop.tags };
            const place = workPlace(work), card = place.id ? placeList().find(item => item.id === place.id) : null;
            const said = card ? placeWords(card).text : String(work.draft?.place?.text || '').trim();
            return { id: '', said: said || place.tags, tags: place.tags };
        };
        /** What a picture gives away: its clothes to the wardrobe, its place to «Места», its backdrop to a collection. */
        function takeItems(anchor, work) {
            const clothes = workClothes(work), place = workPlace(work), kept = place.id ? placeList().find(item => item.id === place.id) : null, behind = workBackdrop(work);
            const fromWardrobe = clothes.length && clothes.every(one => one.outfit && !one.off);
            return [
                clothes.length && { label: 'Наряд в гардероб', note: fromWardrobe ? 'Одежда и так из гардероба' : clothes.length > 1 ? 'Выбери, чей: ' + clothes.map(one => one.name || 'свой герой').join(', ') : !clothes[0].name || clothes[0].name === 'Свой герой' ? 'Одежда своего героя' : 'Одежда «' + clothes[0].name + '»', glyph: 'hanger', key: 'studio-work-outfit', run: () => void outfitMenu(anchor, work, clothes) },
                kept ? { label: 'Место уже в «Местах»', note: '«' + (kept.name || 'Без названия') + '»: открыть карточку', glyph: 'pin', key: 'studio-work-place', run: () => openPlace(kept.id) }
                    : behind.tags && { label: 'Место в «Места»', note: 'Картинка станет фоном нового места', glyph: 'pin', key: 'studio-work-place', run: () => void savePlace(work, { id: '', tags: place.tags || behind.tags }) },
                keepBackdrop && behind.tags && { label: 'Фон в коллекцию', note: 'Слова фона станут фоном коллекции гардероба', glyph: 'picture', key: 'studio-work-backdrop', run: () => backdropMenu(anchor, work, behind) },
            ];
        }
        function workMenu(anchor, work) {
            openMenu(anchor, when(work.at), [
                ...takeItems(anchor, work),
                { label: 'Скачать', glyph: 'save', key: 'studio-work-save', run: () => void savePicture(work.src, 'sp-imagen-studio') },
                { label: 'Удалить', glyph: 'bin', key: 'studio-work-drop', run: () => askDelete(anchor, { title: 'Удалить картинку?', note: 'Она пропадёт из студии. Что уже перенесено в гардероб и «Места», останется там.', run: () => void dropWork(work.id) }) },
            ]);
        }
        /** The fields of a picture come back. Fields nobody drew yet are asked about first. */
        function reuse(anchor, work) {
            if (busy) { say('Студия ещё работает: дождись или останови её.', true); return; }
            const go = () => { if (!takeSettings(work.id)) return; showRoom(); say('Поля и промпт как у той картинки. «Нарисовать» повторит её, или поправь поля.'); };
            if (draftUnfinished(d(), works()) && draftStamp(d()) !== work.stamp) askDelete(anchor, { title: 'Заменить черновик?', note: 'В полях есть то, что ещё не нарисовано: оно пропадёт.', run: go });
            else go();
        }
        async function outfitMenu(anchor, work, clothes) {
            await loadLibrary();
            // The tile may have been painted anew meanwhile: its new button holds the menu.
            if (!anchor.isConnected) anchor = dialog.querySelector('.sps-work[data-id="' + CSS.escape(work.id) + '"] .sps-work-more') || dialog.querySelector('[data-key="studio-take"]');
            if (!anchor || !dialog.isConnected) return;
            openMenu(anchor, 'Чей это наряд', clothes.map((one, index) => {
                const base = one.card ? people.find(person => person.card === one.card) : null, name = base?.name || one.name || 'Свой герой', key = 'studio-outfit-to-' + index, picture = faceOfPerson(base);
                // A wardrobe outfit with some pieces taken off is another outfit: it may go in as a new one.
                if (one.outfit && !one.off) return { label: name, note: 'Этот образ и так из гардероба', glyph: 'check', key, picture, run: () => say('Одежда «' + name + '» и так была из гардероба: там она и лежит.') };
                const less = one.outfit ? ': новым образом, без снятых вещей' : '';
                if (one.card && !base) return { label: name, note: 'Карточки больше нет в библиотеке', glyph: 'mirror', key, run: () => say('Карточки «' + name + '» больше нет в библиотеке: гардероба у неё нет.', true) };
                if (!base) return { label: name, note: 'Свой герой без карточки: образ станет общим' + (less ? ', без снятых вещей' : ''), glyph: 'hanger', key, run: () => void hang(null, one, work) };
                const versions = base.versions || [];
                if (versions.length < 2) return { label: name, note: 'В гардероб «' + name + '»' + less, glyph: 'mirror', key, picture, run: () => void hang(base, one, work) };
                return { label: name, note: 'Версий: ' + versions.length + '. Выбери, к какой' + (less ? '. Новым образом, без снятых вещей' : ''), glyph: 'swap', key, picture, run: () => openMenu(anchor, 'К какой версии «' + name + '»', versions.map(version => ({
                    label: version.label || 'Основная', note: version.id === one.version ? 'Эта версия на картинке' : '', glyph: version.id === one.version ? 'check' : 'mirror', key: 'studio-outfit-version-' + version.id,
                    run: () => void hang(asVersion(base, version.id), one, work),
                }))) };
            }));
        }
        async function hang(person, one, work) {
            const who = person?.name || one.name || 'Свой герой', lock = 'outfit:' + work.id + ':' + (person?.key || one.card || one.name);
            if (carrying.has(lock)) return;
            carrying.add(lock);
            try {
                // A picture of one hero shows the outfit on them; a picture of several would show the others too.
                const result = await hangOutfit({ owner: person?.key || '', ownerName: person?.name || '', words: one.wear, src: work.names.length === 1 ? work.src : '' });
                if (result?.skin) say('Тут одна открытая кожа: такой наряд гардероб не хранит.', true);
                else if (result?.twin) say('Такой наряд ' + (person ? 'у «' + who + '»' : 'в общем гардеробе') + ' уже есть: «' + result.twin.name + '».');
                else if (result?.outfit) say('Наряд «' + result.outfit.name + '» теперь в гардеробе' + (person ? ' «' + who + '»' + (person.version && person.version !== 'main' ? ', у версии «' + (person.versions?.find(item => item.id === person.version)?.label || person.version) + '»' : '') : ', общий') + '.', false, { label: 'Открыть гардероб', run: () => openWardrobe(person?.key || '') });
                else say('В этой картинке нет слов об одежде.', true);
            } catch (error) { say(String(error?.message || error), true); }
            finally { carrying.delete(lock); }
        }
        async function savePlace(work, place) {
            const said = String(work.draft?.place?.text || '').trim(), lock = 'place:' + work.id;
            if (carrying.has(lock)) return;
            carrying.add(lock);
            try {
                say('Сохраняю место…');
                // Her own Russian words name it; the tags of the director would make a poor name.
                const made = await keepPlace({ name: hasCyrillic(said) && said.length <= 48 && !said.includes('\n') ? said : 'Место из студии', about: place.tags, src: work.src });
                const live = works().find(one => one.id === work.id) || work;
                live.place = { id: made.id, tags: place.tags }; saveState();
                say('Место «' + made.name + '» теперь в «Местах». Имя и описание можно поправить в карточке.', false, { label: 'Открыть карточку', run: () => openPlace(made.id) });
            } catch (error) { say(String(error?.message || error), true); }
            finally { carrying.delete(lock); }
        }
        /** Which collection gets the backdrop: a new one, or one of the wardrobe. A backdrop it has already is asked about first. */
        function backdropMenu(anchor, work, behind) {
            if (!anchor.isConnected) anchor = dialog.querySelector('.sps-work[data-id="' + CSS.escape(work.id) + '"] .sps-work-more') || dialog.querySelector('[data-key="studio-take"]');
            if (!anchor || !dialog.isConnected) return;
            const said = behind.said.trim(), all = closet()?.collections || [];
            openMenu(anchor, 'В какую коллекцию', [
                { label: 'Новая коллекция', note: 'Общая, с этим фоном. Наряды в неё добавишь в гардеробе', glyph: 'plus', key: 'studio-backdrop-to-new', run: () => void saveBackdrop(work, behind, '') },
                ...all.map(item => {
                    const now = String(item.backdrop || '').trim(), name = item.name || 'Коллекция';
                    const same = now === said, note = [item.ownerName, same ? 'Этот фон там уже стоит' : now ? 'Заменит фон: ' + now.slice(0, 60) : 'Фона пока нет'].filter(Boolean).join(' · ');
                    return { label: name, note, glyph: same ? 'check' : 'picture', picture: item.cover || '', key: 'studio-backdrop-to-' + item.id,
                        run: () => same ? say('У коллекции «' + name + '» этот фон уже стоит.')
                            : now ? askDelete(anchor, { title: 'Заменить фон «' + name + '»?', note: 'Сейчас там: «' + now + '».', yes: 'Да, заменить', run: () => void saveBackdrop(work, behind, item.id) })
                            : void saveBackdrop(work, behind, item.id) };
                }),
            ]);
        }
        function saveBackdrop(work, behind, id) {
            try {
                // A new collection is named as the picture, unless the picture has no name of its own.
                const title = workTitle(work), made = keepBackdrop({ id, text: behind.said || behind.tags, english: behind.tags, name: title === 'Без героев' ? 'Фон из студии' : title });
                say('Фон теперь у коллекции «' + made.name + '». Наряды этой коллекции будут рисоваться на нём.', false, { label: 'Открыть гардероб', run: () => openWardrobe(made.owner || '') });
            } catch (error) { say(String(error?.message || error), true); }
        }

        // The first screen: everything drawn, and a card for a new picture.
        function paintHome() {
            home.replaceChildren();
            const all = works(), draft = d(), open = draftUnfinished(draft, all), stacks = workSeries(all);
            if (picking) for (const id of picking) if (!all.some(work => work.id === id)) picking.delete(id);
            const opened = folder && stacks.find(one => one.key === folder);
            if (opened && opened.list.length > 1) { paintFolder(opened); return; }
            folder = '';
            const top = el('div', 'sps-home-top', '', home);
            el('h3', '', 'Всё, что нарисовано в студии', top);
            el('small', '', all.length ? 'Картинок: ' + all.length : 'Пока пусто', top);
            if (all.length) pickBar(home, all.map(work => work.id));
            const grid = el('div', 'sps-home-grid', '', home);
            const fresh = el('button', 'sps-new', '', grid); fresh.type = 'button'; fresh.dataset.key = 'studio-new';
            const mark = el('span', 'sps-new-mark', '', fresh); mark.append(icon('plus'));
            el('strong', '', 'Создать новое', fresh); el('small', '', 'Герои, одежда, место — или просто словами', fresh);
            fresh.addEventListener('click', () => {
                if (busy) { say('Студия ещё работает: дождись или останови её, потом начни новое.', true); return; }
                const go = () => { freshDraft(); showRoom(); };
                if (open) askDelete(fresh, { title: 'Начать с чистого листа?', note: 'В черновике есть то, что ещё не нарисовано: оно пропадёт. Продолжить его можно карточкой «Черновик».', run: go });
                else go();
            });
            if (open) {
                const card = el('button', 'sps-draft', '', grid); card.type = 'button'; card.dataset.key = 'studio-draft';
                const faces = el('span', 'sps-draft-faces', '', card);
                draft.heroes.slice(0, 3).forEach(hero => {
                    const face = el('span', 'sps-face', '', faces), person = personOf(hero), picture = person?.icon || person?.photo;
                    if (picture) { const image = el('img', '', '', face); image.alt = ''; image.src = picture; } else el('b', '', (nameOf(hero).trim()[0] || '?').toUpperCase(), face);
                });
                if (!draft.heroes.length) { const face = el('span', 'sps-face', '', faces); face.append(icon('pencil')); }
                el('strong', '', 'Черновик', card);
                const words = draft.title.trim() || draft.wish.trim() || draft.heroes.map(nameOf).join(', ') || (draft.refs.length ? 'Референсов: ' + draft.refs.length : draft.backdrop ? 'Фон выбран' : 'Место выбрано');
                el('small', '', words, card);
                el('span', 'sps-draft-go', busy ? busy.label + '…' : 'Продолжить', card);
                card.addEventListener('click', showRoom);
            }
            for (const series of stacks) if (series.list.length > 1) stackTile(grid, series, 'home'); else workTile(grid, series.list[0], 'home');
        }
        function showHome() {
            view = 'home'; folder = ''; picking = null; room.hidden = true; home.hidden = false; dialog.classList.add('is-home');
            paintHome();
            (home.querySelector('[data-key="studio-draft"]') || home.querySelector('[data-key="studio-new"]'))?.focus({ preventScroll: true });
        }
        function showRoom() {
            view = 'room'; home.hidden = true; room.hidden = false; dialog.classList.remove('is-home');
            paintAll(); promptBox.open = Boolean(d().prompt);
            room.scrollTop = 0; build.scrollTop = 0; side.scrollTop = 0;
        }
        // A new step only changes the words: the scene of waiting goes on as it was.
        const paintBusy = () => {
            if (busy && waiting?.kind === busy.kind && waiting.view.node.isConnected) waiting.view.set(busy.label);
            else { paintFrame(); paintGo(); }
            if (view === 'home') paintHomeBusy();
        };
        // Only the screen in sight: the hidden one is painted when it is opened. Hundreds of pictures stay quick.
        const paintAll = () => {
            // The work may end while the pictures are looked at: the hidden scene of waiting goes, its clock stops.
            if (view === 'home') { paintHome(); if (waiting && !busy) paintFrame(); return; }
            if (wishArea.value !== d().wish) wishArea.value = d().wish;
            if (titleLine.value !== d().title) titleLine.value = d().title;
            paintHeroes(); paintPlace(); paintRefs(); paintRatios(); paintView(); paintPrompt(); paintWorks();
        };
        /** Drawing goes on while the pictures are looked at: the card of the draft says so. */
        function paintHomeBusy() {
            const card = home.querySelector('.sps-draft-go');
            if (card) card.textContent = busy ? busy.label + '…' : 'Продолжить';
        }

        // Pictures dropped or pasted anywhere in the window become references of the fields.
        const toFields = files => { if (view === 'home') showRoom(); void addRefs(files); };
        dialog.addEventListener('dragover', event => { if ([...(event.dataTransfer?.types || [])].includes('Files')) { event.preventDefault(); dialog.classList.add('is-drop'); } });
        dialog.addEventListener('dragleave', event => { if (!dialog.contains(event.relatedTarget)) dialog.classList.remove('is-drop'); });
        dialog.addEventListener('drop', event => { if (!event.dataTransfer?.files?.length) return; event.preventDefault(); dialog.classList.remove('is-drop'); toFields([...event.dataTransfer.files]); });
        dialog.addEventListener('paste', event => { const files = [...(event.clipboardData?.files || [])]; if (files.some(file => /^image\//.test(file.type))) { event.preventDefault(); toFields(files); } });

        const mine = screen = { say, paintAll, paintBusy, paintRefs, paintHeroes, paintPlace, paintPrompt, paintStale, paintWorks, paintHome: () => { if (view === 'home') paintHome(); } };
        void closed.then(() => { if (screen === mine) screen = null; });
        // Drawing still goes on: its fields are shown. Otherwise the pictures first.
        if (busy) { showRoom(); say(busy.label + '…'); } else showHome();
        void loadLibrary().then(() => { if (screen === mine) { paintHeroes(); if (view === 'home') paintHome(); } });
        return closed;
    }

    return { open, line: () => { const all = getState().studio?.works; return Array.isArray(all) && all.length ? 'Картинок: ' + all.length : 'Картинка без чата'; } };
}
