// The window of the Studio. Its rules, the prompt and the words for the models live in studio-rules.js.
import { el, control, icon, zoomButton, pictureSet, shrinkPhoto } from './wardrobe-window.js';
import { openMenu, askDelete } from './wardrobe-menu.js';
import { waitingView } from './waiting-view.js';
import { createViewPill, cardLook } from './draw-view.js';
import { askVision, visionSettings, visionReady, jsonCandidates } from './wardrobe-vision.js';
import { generateTextCompletion, answerWasCut } from './text-api.js';
import { resolveCodePrompt } from './code-prompts.js';
import { resolveLibraryEntry } from './library-versions.js';
import { closetPeople, asVersion, outfitsFor } from './wardrobe-closet.js';
import { placeWords } from './place-artist.js';
import { savePicture } from './picture-save.js';
import {
    STUDIO_RATIOS, REF_ROLES, HERO_ROLES, normalizeStudio, blankHero, blankDraft, studioId, hasCyrillic, inTags, joinTags, assemblePrompt, promptText,
    referenceMessages, referenceTags, directorBrief, directorMessages, parseDirector, mergeDirector, youngHero, directorKey, draftSignature,
    draftHasContent, draftStamp, draftUnfinished, workClothes, workPlace,
} from './studio-rules.js';

const CUT = 'Ответ модели оборвался на лимите токенов. Увеличь лимит: SP Imagen → Режиссёр → «Токенов на ответ».';
const SUBJECT_NAMES = [['girl', 'Девушка'], ['boy', 'Парень'], ['other', 'Другое']];
const roleName = role => REF_ROLES.find(([key]) => key === role)?.[1] || '';
const when = at => { try { return new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

/**
 * `kit`: shell, theme, getState, saveState, getContext, viewImage, storeImage (data URL → path), storeWork (picture → path), dropImage,
 * cropPhotos, readLibrary (the whole library with its versions), closet (the wardrobe), outfitWords (outfit id, signal → English words or null),
 * generate (config, { signal, onStep } → { src }),
 * hangOutfit ({ owner, ownerName, words, src } → { outfit } | { twin } | { skin }), openWardrobe (person key),
 * keepPlace ({ name, about, src } → the new place), openPlace (place id).
 */
export function createStudio(kit) {
    const { shell, theme, getState, saveState, getContext, viewImage, storeImage, storeWork, dropImage, cropPhotos, readLibrary, closet, outfitWords, generate } = kit;
    const { hangOutfit, openWardrobe, keepPlace, openPlace } = kit;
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
    const refsFor = (role, hero = '') => d().refs.filter(ref => ref.role === role && (!HERO_ROLES.has(role) || ref.hero === hero));
    const refTags = (role, hero) => joinTags(...refsFor(role, hero).map(ref => ref.tags));
    const needsDirector = draft => Boolean(draft.wish.trim() || draft.refs.some(ref => ref.role === 'scene' || ref.role === 'poses')) && draft.directed !== directorKey(draft);
    const usablePrompt = () => { const prompt = d().prompt; return prompt && (prompt.edited || prompt.made === draftSignature(d()) && !needsDirector(d())) ? prompt : null; };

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
        const waiting = d().refs.filter(ref => (only ? ref.id === only : true) && ref.seen !== ref.role);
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
        const draft = d(), place = chosenPlace(), words = place ? placeWords(place) : null, key = directorKey(draft), cast = draft.heroes.map(hero => hero.id).join(' ');
        const heroes = draft.heroes.map(hero => {
            const entry = entryOf(hero), outfit = hero.outfit && outfitsOf(hero).find(item => item.id === hero.outfit);
            return { name: nameOf(hero), card: Boolean(hero.card), subject: entry ? String(entry.subject || '') : hero.subject, young: youngHero(hero, entry?.base), outfit: outfit?.name || '', outfits: outfitsOf(hero).map(item => item.name), looks: hero.looks, wear: hero.wear, pose: hero.pose };
        });
        const brief = directorBrief({
            wish: draft.wish, view: draft.view, heroes, places: placeList().map(item => item.name).filter(Boolean), library: people.map(person => person.name),
            place: place ? { name: place.name || 'Место', words: words?.english || '', said: words?.english ? '' : words?.text || '' } : draft.place.text.trim() ? { text: draft.place.text } : refsFor('place').length ? { text: refTags('place') } : null,
            refs: draft.refs.map(ref => ({ role: ref.role, tags: ref.tags, who: HERO_ROLES.has(ref.role) ? nameOf(draft.heroes.find(hero => hero.id === ref.hero) || {}) : '' })),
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
        if (needsDirector(draft)) return null;
        for (const hero of draft.heroes) {
            const entry = entryOf(hero), name = nameOf(hero);
            if (hero.card && !entry) throw new Error(libraryFailed ? 'Библиотека не открылась. Попробуй ещё раз.' : 'Героя «' + name + '» больше нет в библиотеке. Убери его из кадра или выбери заново.');
            let looks;
            if (entry) {
                looks = joinTags(cardLook(entry, frame || 'full body') ?? String(entry.base || ''), refTags('looks', hero.id));
                if (hasCyrillic(looks)) throw new Error('Внешность «' + name + '» в библиотеке написана по-русски, а NovelAI понимает английский. Переведи её в библиотеке.');
            } else {
                const own = inTags(hero.looks, hero.en.looks);
                if (own === null) return null;
                looks = joinTags(own, refTags('looks', hero.id));
            }
            let wear;
            if (hero.outfit) {
                step('Перевожу вещи образа');
                wear = await outfitWords(hero.outfit, signal);
                if (wear === null) throw new Error('Образа «' + name + '» больше нет в гардеробе. Выбери другой или опиши одежду словами.');
                wear = joinTags(wear, refTags('outfit', hero.id));
            } else {
                const own = inTags(hero.wear, hero.en.wear);
                if (own === null) return null;
                wear = joinTags(own, refTags('outfit', hero.id));
            }
            const pose = inTags(hero.pose, hero.en.pose);
            if (pose === null) return null;
            heroes.push({ name, subject: entry ? String(entry.subject || '').trim().toLowerCase() : hero.subject, looks, wear, pose, young: youngHero(hero, entry?.base) });
            // The clothes as the player or the director said them: the plain t-shirt of the young is not hers.
            cast.push({ card: hero.card, version: hero.version, name, wear, outfit: hero.outfit });
        }
        const place = chosenPlace(), words = place ? placeWords(place) : null;
        const own = place ? words.english || inTags(words.text, draft.en.placeCard) : inTags(draft.place.text, draft.en.place);
        if (own === null) return null;
        // The scene is the director's reading of the wish and the whole-picture references: with neither left, it goes too.
        const sceneFrom = draft.wish.trim() || draft.refs.some(ref => ref.role === 'scene' || ref.role === 'poses');
        const placeTags = joinTags(own, refTags('place'));
        const made = assemblePrompt({ heroes, scene: sceneFrom ? draft.scene : '', place: placeTags, view: frame });
        return { ...made, made: draftSignature(d()), edited: false, cast, placeTags };
    }
    async function makePrompt(signal, step) {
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
        if (ref) ref.seen = '';
        await describeRefs(signal, step, id);
        return 'Референс описан тегами.';
    });
    const draw = () => job('scene', 'Готовлю промпт', async (signal, step) => {
        const prompt = usablePrompt() || await makePrompt(signal, step);
        // Her prompt by hand goes out as she wrote it (Sasha's word, 02.01.2027).
        const sent = prompt, text = promptText(sent);
        if (!text.replace(/[|,\s]/g, '')) throw new Error('Рисовать пока нечего: напиши, что хочешь видеть, добавь героя или место.');
        if (hasCyrillic(text)) throw new Error('В промпте остались русские слова, NovelAI их не поймёт. Поправь промпт или нажми «Собрать заново».');
        // The fields as they are drawn: what is typed while the artist works is the next picture.
        const draft = d(), ratio = draft.ratio, names = draft.heroes.map(nameOf), fields = { ...structuredClone(draft), prompt: structuredClone(prompt) }, stamp = draftStamp(draft);
        step('Рисую');
        pending = fields;
        let result;
        try {
            result = await generate({ prompt: text, aspect_ratio: ratio, kind: 'snapshot', spImagenMini: { square: true }, spImagenNegative: sent.negative, spImagenLooks: [] },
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
        works().unshift({ id: studioId(), src, prompt: text, negative: sent.negative, ratio, at: Date.now(), names, draft: fields,
            cast: structuredClone(prompt.cast || []), place: { id: fields.place.id, tags: prompt.placeTags || '' }, stamp });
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
    async function dropWork(id) {
        const work = works().find(one => one.id === id);
        if (!work) return;
        studio().works = works().filter(one => one !== work); saveState();
        screen?.paintAll();
        dropUnused([work.src, ...(Array.isArray(work.draft?.refs) ? work.draft.refs.map(ref => ref?.src) : [])]);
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
        let view = 'home', leave = () => {};
        const shelled = shell('Студия', 'spi-wardrobe spi-studio', { back: () => view === 'room' ? showHome() : leave(), styles: true }), { dialog, closed } = shelled;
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
        const chip = (parent, { picture, title, note, clear, key }) => {
            const box = el('div', 'sps-chip', '', parent), face = el('span', 'sps-chip-face', '', box);
            if (picture) { const image = el('img', '', '', face); image.alt = ''; image.src = picture; image.onerror = () => image.remove(); } else face.append(icon('hanger'));
            const words = el('span', 'sps-chip-words', '', box); el('strong', '', title, words); if (note) el('small', '', note, words);
            control(box, 'Убрать: ' + title, clear, { glyph: 'cross', iconOnly: true, className: 'is-quiet', key });
            return box;
        };

        // What to draw ------------------------------------------------------------
        const wishBox = el('section', 'sps-part sps-wish', '', build);
        const wishArea = field(wishBox, { label: 'Что хочу видеть', value: d().wish, set: value => { d().wish = value; }, key: 'studio-wish', rows: 3,
            placeholder: 'Например: двое пьют кофе на балконе, закат, вид сбоку',
            hint: 'Можно написать только это: режиссёр заполнит пустые поля ниже тегами NovelAI. То, что ты заполнила сама, он не меняет, только переводит.' });
        const fillRow = el('div', 'sps-row', '', wishBox);
        const fillButton = control(fillRow, 'Заполнить за меня', fill, { glyph: 'idea', key: 'studio-fill', title: 'Один запрос к текстовой модели: пустые поля, перевод и сцена тегами NovelAI' });

        const heroesBox = el('section', 'sps-part', '', build), placeBox = el('section', 'sps-part', '', build), refsBox = el('section', 'sps-part', '', build);
        function pickHero(anchor) {
            void loadLibrary().then(() => anchor.isConnected && openMenu(anchor, 'Кто в кадре', [
                ...people.map(person => ({ label: person.name, note: (person.role === 'persona' ? 'Персона' : 'Из библиотеки') + (person.versions?.length > 1 ? ' · версий: ' + person.versions.length : ''), glyph: 'mirror', key: 'studio-pick-' + person.card,
                    run: () => { const hero = { ...blankHero(), card: person.card, version: person.version || 'main', name: person.name }; d().heroes.push(hero); changed(); paintHeroes(); focusHero(hero.id); } })),
                { label: 'Свой герой', note: 'Описать словами, без библиотеки', glyph: 'pencil', key: 'studio-pick-own', run: () => { const hero = blankHero(); d().heroes.push(hero); changed(); paintHeroes(); focusHero(hero.id, true); } },
            ]));
        }
        const focusHero = (id, typing = false) => {
            const card = heroesBox.querySelector('[data-id="' + CSS.escape(id) + '"]');
            card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            (typing ? card?.querySelector('input,textarea') : card?.querySelector('button'))?.focus({ preventScroll: true });
        };
        function heroCard(list, hero, index) {
            const person = personOf(hero), entry = entryOf(hero), name = nameOf(hero), young = youngHero(hero, entry?.base);
            const card = el('article', 'sps-hero', '', list); card.dataset.id = hero.id;
            const top = el('div', 'sps-hero-top', '', card), face = el('span', 'sps-face', '', top), picture = person?.icon || person?.photo;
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
                    run: () => { hero.version = item.id; if (hero.outfit && !outfitsOf(hero).some(outfit => outfit.id === hero.outfit)) hero.outfit = ''; changed(); paintHeroes(); } }))), { glyph: 'swap', iconOnly: true, key: 'studio-version-' + hero.id });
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
            if (outfit) chip(clothes, { picture: outfit.photo || Object.values(outfit.tryOns || {})[0] || '', title: outfit.name, note: 'Образ из гардероба', key: 'studio-outfit-clear-' + hero.id, clear: () => { hero.outfit = ''; changed(); paintHeroes(); } });
            else {
                field(clothes, { label: 'Одежда', value: hero.wear, set: value => { hero.wear = value; }, key: 'studio-wear-' + hero.id, placeholder: refsFor('outfit', hero.id).length ? 'Возьмётся с референса, можно дописать' : 'Пусто — режиссёр решит сам' });
                const own = outfitsOf(hero);
                if (own.length) {
                    const pick = control(clothes, 'Из гардероба', () => openMenu(pick, 'Образ для «' + name + '»', own.map(item => ({ label: item.name, note: item.pieces?.length ? item.pieces.length + ' вещ.' : '', glyph: 'hanger', key: 'studio-outfit-' + item.id,
                        run: () => { hero.outfit = item.id; changed(); paintHeroes(); } }))), { glyph: 'hanger', className: 'is-quiet', key: 'studio-outfit-pick-' + hero.id });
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
            head(placeBox, 'Место или фон');
            const place = chosenPlace();
            if (place) chip(placeBox, { picture: place.photo || '', title: place.name || 'Место', note: 'Из «Мест»', key: 'studio-place-clear', clear: () => { d().place.id = ''; changed(); paintPlace(); } });
            else {
                field(placeBox, { label: 'Своими словами', value: d().place.text, set: value => { d().place.text = value; }, key: 'studio-place', placeholder: refsFor('place').length ? 'Возьмётся с референса, можно дописать' : 'Пусто — по пожеланию, или фон решит художник' });
                const list = placeList().filter(item => item.name || item.photo);
                if (list.length) {
                    const pick = control(placeBox, 'Из «Мест»', () => openMenu(pick, 'Место', list.map(item => ({ label: item.name || 'Без названия', note: placeWords(item).text.slice(0, 80), glyph: 'pin', key: 'studio-place-' + item.id,
                        run: () => { d().place.id = item.id; changed(); paintPlace(); } }))), { glyph: 'pin', className: 'is-quiet', key: 'studio-place-pick' });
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
                const tags = el('p', 'sps-ref-tags' + (seen ? '' : ' is-new'), seen ? ref.tags : 'Ещё не описан: опишется сам перед промптом', card);
                tags.title = seen ? ref.tags : '';
                const foot = el('div', 'sps-ref-foot', '', card);
                control(foot, seen ? 'Описать заново' : 'Описать сейчас', () => look(ref.id), { glyph: 'eye', iconOnly: true, className: 'is-quiet', key: 'studio-ref-look-' + ref.id });
                const bin = control(foot, 'Удалить референс', () => askDelete(bin, { title: 'Удалить референс?', note: 'Картинка пропадёт из студии.', run: () => void dropRef(ref.id) }), { glyph: 'bin', iconOnly: true, className: 'is-danger', key: 'studio-ref-drop-' + ref.id });
            });
            const add = el('button', 'sps-ref-add', '', grid); add.type = 'button'; add.dataset.key = 'studio-ref-add';
            add.setAttribute('aria-label', 'Добавить референс');
            add.append(icon('plus')); el('strong', '', 'Референс', add);
            add.addEventListener('click', () => input.click());
            if (!all.length) el('p', 'sps-ref-hint', 'Фон, позы, одежда или внешность героя. Можно перетащить картинку сюда или вставить Ctrl+V.', grid);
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
                pill.addEventListener('click', () => { d().ratio = key; saveState(); paintRatios(); if (!shownWork()) paintFrame(); });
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
            if (last && !busy) control(go, 'Скачать', () => void savePicture(last.src, 'sp-imagen-studio'), { glyph: 'save', key: 'studio-save' });
            fillButton.disabled = Boolean(busy);
        }
        const paintPrompt = keep(() => {
            promptBody.replaceChildren();
            const prompt = d().prompt;
            if (!prompt) { el('p', 'spw-hint', 'Появится после «Заполнить за меня» или перед рисованием. Его можно поправить руками.', promptBody); paintStale(); return; }
            const area = (label, value, set, key) => {
                const box = el('label', 'spw-field', '', promptBody); el('span', '', label, box);
                const text = el('textarea', '', '', box); text.rows = 3; text.value = value; text.spellcheck = false; text.dataset.key = key;
                text.addEventListener('input', () => { set(text.value); prompt.edited = true; changed(); });
            };
            area('Сцена', prompt.base, value => { prompt.base = value; }, 'studio-prompt-base');
            prompt.people.forEach((one, index) => area(one.name || 'Герой ' + (index + 1), one.text, value => { one.text = value; }, 'studio-prompt-' + index));
            if (prompt.negative) el('p', 'spw-hint', 'В негатив добавится: ' + prompt.negative, promptBody);
            const foot = el('div', 'sps-row', '', promptBody);
            let asked = 0;
            const again = control(foot, 'Собрать заново', () => {
                if (d().prompt?.edited && performance.now() - asked > 4000) { asked = performance.now(); again.classList.add('is-asking'); again.querySelector('span').textContent = 'Правки пропадут. Собрать?'; return; }
                void rebuild();
            }, { glyph: 'swap', className: 'is-quiet', key: 'studio-rebuild' });
            paintStale();
        });
        function paintStale() {
            const prompt = d().prompt, fresh = usablePrompt();
            staleNote.textContent = !prompt ? 'Соберётся сам' : prompt.edited ? (prompt.made === draftSignature(d()) ? 'Поправлен руками' : 'Поправлен руками, а поля с тех пор менялись: «Собрать заново» возьмёт их') : fresh ? 'Собран, можно поправить' : 'Поля изменились: соберётся заново при рисовании';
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
            all.forEach(work => workTile(grid, work, 'room'));
        }
        /** A picture of the studio: a press shows it big, «⋯» holds everything else. */
        function workTile(grid, work, where) {
            const all = works(), tile = el('article', 'sps-work', '', grid), face = el('button', 'sps-work-face', '', tile);
            tile.dataset.id = work.id; tile.style.setProperty('--ratio', work.ratio.replace(':', ' / '));
            face.type = 'button'; face.dataset.key = 'studio-' + where + '-work-' + work.id; face.setAttribute('aria-label', 'Картинка ' + when(work.at) + (work.names.length ? ': ' + work.names.join(', ') : '') + ', открыть крупно');
            const image = el('img', '', '', face); image.alt = ''; image.src = work.src; image.loading = 'lazy'; image.onerror = () => tile.classList.add('is-lost');
            face.addEventListener('click', () => viewImage(face, work.src, 'Студия', pictureSet(all.map(one => ({ src: one.src, label: when(one.at) })), work.src)));
            if (where === 'home') {
                const words = el('div', 'sps-work-words', '', tile);
                el('strong', '', work.names.length ? work.names.join(', ') : 'Без героев', words);
                el('small', '', when(work.at), words);
            }
            const more = control(tile, 'Что сделать с картинкой', () => workMenu(more, work), { glyph: 'more', iconOnly: true, className: 'sps-work-more', key: 'studio-' + where + '-work-more-' + work.id });
            return tile;
        }
        function workMenu(anchor, work) {
            const clothes = workClothes(work), place = workPlace(work), kept = place.id ? placeList().find(item => item.id === place.id) : null;
            openMenu(anchor, when(work.at), [
                work.draft && { label: 'Изменить и нарисовать ещё', note: 'Поля, референсы и промпт станут как у неё', glyph: 'pencil', key: 'studio-work-take', run: () => reuse(anchor, work) },
                clothes.length && { label: 'Наряд в гардероб', note: clothes.length > 1 ? 'Выбери, чей: ' + clothes.map(one => one.name || 'свой герой').join(', ') : !clothes[0].name || clothes[0].name === 'Свой герой' ? 'Одежда своего героя' : 'Одежда «' + clothes[0].name + '»', glyph: 'hanger', key: 'studio-work-outfit', run: () => void outfitMenu(anchor, work, clothes) },
                kept ? { label: 'Место уже в «Местах»', note: '«' + (kept.name || 'Без названия') + '»: открыть карточку', glyph: 'pin', key: 'studio-work-place', run: () => openPlace(kept.id) }
                    : place.tags && { label: 'Место в «Места»', note: 'Картинка станет фоном нового места', glyph: 'pin', key: 'studio-work-place', run: () => void savePlace(work, place) },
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
            if (!anchor.isConnected) anchor = dialog.querySelector('.sps-work[data-id="' + CSS.escape(work.id) + '"] .sps-work-more');
            if (!anchor || !dialog.isConnected) return;
            openMenu(anchor, 'Чей это наряд', clothes.map((one, index) => {
                const base = one.card ? people.find(person => person.card === one.card) : null, name = base?.name || one.name || 'Свой герой', key = 'studio-outfit-to-' + index;
                if (one.outfit) return { label: name, note: 'Этот образ и так из гардероба', glyph: 'check', key, run: () => say('Одежда «' + name + '» и так была из гардероба: там она и лежит.') };
                if (one.card && !base) return { label: name, note: 'Карточки больше нет в библиотеке', glyph: 'mirror', key, run: () => say('Карточки «' + name + '» больше нет в библиотеке: гардероба у неё нет.', true) };
                if (!base) return { label: name, note: 'Свой герой без карточки: образ станет общим', glyph: 'hanger', key, run: () => void hang(null, one, work) };
                const versions = base.versions || [];
                if (versions.length < 2) return { label: name, note: 'В гардероб «' + name + '»', glyph: 'mirror', key, run: () => void hang(base, one, work) };
                return { label: name, note: 'Версий: ' + versions.length + '. Выбери, к какой', glyph: 'swap', key, run: () => openMenu(anchor, 'К какой версии «' + name + '»', versions.map(version => ({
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

        // The first screen: everything drawn, and a card for a new picture.
        function paintHome() {
            home.replaceChildren();
            const all = works(), draft = d(), open = draftUnfinished(draft, all);
            const top = el('div', 'sps-home-top', '', home);
            el('h3', '', 'Всё, что нарисовано в студии', top);
            el('small', '', all.length ? 'Картинок: ' + all.length : 'Пока пусто', top);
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
                const words = draft.wish.trim() || draft.heroes.map(nameOf).join(', ') || (draft.refs.length ? 'Референсов: ' + draft.refs.length : 'Место выбрано');
                el('small', '', words, card);
                el('span', 'sps-draft-go', busy ? busy.label + '…' : 'Продолжить', card);
                card.addEventListener('click', showRoom);
            }
            all.forEach(work => workTile(grid, work, 'home'));
        }
        function showHome() {
            view = 'home'; room.hidden = true; home.hidden = false; dialog.classList.add('is-home');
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
            if (view === 'home') { paintHome(); return; }
            if (wishArea.value !== d().wish) wishArea.value = d().wish;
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
