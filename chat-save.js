// Every save sends the whole chat, and a long one is tens of megabytes. Five things taken off one after another
// used to send it five times. Now the first tap is saved at once and those right after it all together.
// One picture used to send it a dozen times, a step after a step: see saveSteps at the end.

const PAUSE = 700;

let tavernSaves = () => false;
/** The gallery tells how to see that SillyTavern is saving a chat at this moment (isChatSaving of script.js). */
export function watchTavern(isSaving) { tavernSaves = isSaving; }
/**
 * SillyTavern gives up a save that has waited a second for another one, and does not say so. A long chat on a phone
 * is saved for longer than that, and a picture that is told to be saved would not be in the file. So the save is
 * asked for again until it has really gone. `wanted()`: it is still needed. Returns whether it has gone.
 */
export async function sendChat(save, wanted = () => true) {
    for (;;) {
        await save();
        // After a save that has gone nobody is saving; after one given up the other is still on its way.
        if (!tavernSaves()) return true;
        while (tavernSaves()) { if (!wanted()) return false; await new Promise(done => setTimeout(done, 100)); }
        if (!wanted()) return false;
    }
}

/** `failed(message)`: the chat was not saved. `atOnce: false`: the first tap waits for the pause too, for a window that ends with a save anyway. `again: false`: a new change does not put the save off. */
export function createChatSaver({ getContext, failed, pause = PAUSE, atOnce = true, again = true }) {
    let changed = null, timer = 0, running = null, last = -Infinity, turn = 0;
    const hidden = () => { if (document.visibilityState === 'hidden') void flush(); };
    const leave = () => void flush();
    const deaf = () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', leave); };
    /** What waits is saved now: the window is closed, or the page goes to the background and may not come back. */
    async function flush() {
        clearTimeout(timer);
        // SillyTavern gives up a save that waits for another one for too long.
        while (running && changed) await running;
        if (!changed) return running;
        const was = changed, st = getContext();
        changed = null;
        deaf();
        // Another chat is open already, or this one is being read anew. SillyTavern empties the chat in memory first
        // and reads the file after that: saved in between, an empty chat would take the place of the whole story.
        // So an empty one is never saved from here.
        const open = now => now?.chatId === was.id && (!was.vars || now.chatMetadata?.variables === was.vars) && Boolean(now.chat?.length);
        if (!open(st)) return;
        const mine = turn;
        running = (async () => {
            try { await sendChat(() => st.saveMetadata?.(), () => mine === turn && open(getContext())); }
            catch (error) { if (getContext()?.chatId === was.id) failed(String(error?.message || error)); }
            running = null;
        })();
        return running;
    }
    /** The chat has been changed. */
    function soon() {
        const st = getContext();
        if (!st?.chatId) return;
        const alone = atOnce && !changed && !running && performance.now() - last > pause;
        last = performance.now();
        if (!changed) { document.addEventListener('visibilitychange', hidden); window.addEventListener('pagehide', leave); }
        const waits = Boolean(changed) && !again;
        changed = { id: st.chatId, vars: st.chatMetadata?.variables };
        if (waits) return;
        clearTimeout(timer);
        if (alone) leave(); else timer = setTimeout(leave, pause);
    }
    /** Somebody else saves the chat right now. Returns the save that is on its way: SillyTavern would give up the next one. */
    function forget() {
        clearTimeout(timer); turn++;
        if (changed) { changed = null; deaf(); }
        return running;
    }
    return { soon, flush, forget };
}

/**
 * The steps of one picture: the scene, the choice of the player, the answer of the director, the final prompt.
 * They come one right after another, and each of them used to send the whole chat, some of them twice. Now they
 * share a save. Nothing is lost between: a draft is written to the browser at once (post-drafts.js).
 */
export const saveSteps = createChatSaver({
    getContext: () => globalThis.SillyTavern?.getContext?.(), atOnce: false, again: false, pause: 1500,
    failed: message => console.warn('[SP Imagen] Чат не сохранился; черновик остался в браузере:', message),
});
