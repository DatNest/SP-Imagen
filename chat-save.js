// Every save sends the whole chat, and a long one is tens of megabytes. Five things taken off one after another
// used to send it five times. Now the first tap is saved at once and those right after it all together.

const PAUSE = 700;

/** `failed(message)`: the chat was not saved. `atOnce: false`: the first tap waits for the pause too, for a window that ends with a save anyway. */
export function createChatSaver({ getContext, failed, pause = PAUSE, atOnce = true }) {
    let changed = null, timer = 0, running = null, last = -Infinity;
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
        if (st?.chatId !== was.id || st.chatMetadata?.variables !== was.vars || !st.chat?.length) return;
        running = (async () => {
            try { await st.saveMetadata?.(); }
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
        changed = { id: st.chatId, vars: st.chatMetadata?.variables }; clearTimeout(timer);
        if (alone) leave(); else timer = setTimeout(leave, pause);
    }
    /** Somebody else saves the chat right now. Returns the save that is on its way: SillyTavern would give up the next one. */
    function forget() {
        clearTimeout(timer);
        if (changed) { changed = null; deaf(); }
        return running;
    }
    return { soon, flush, forget };
}
