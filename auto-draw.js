// Starts a picture right after a reply of the main model. It only decides when: the work itself
// is the same as after a press of ✧, with the same card and the same stop button.
import { wantsPicture } from './quick-mode.js';

/**
 * `settings()`: the normalized choice of the player. `draw(request)`: one picture, resolves when it is done.
 * `isBusy(chat)`: something of SP Imagen is running or a window is open. `isTyping()`: SillyTavern is still writing.
 */
export function createAutoDraw({ settings, getContext, draw, isBusy, isTyping, isStory = () => true, pause = 400, onError = () => {} }) {
    let queue = [], running = false, stopped = false, timer = null;
    const forget = () => { queue = []; if (timer !== null) { clearTimeout(timer); timer = null; } };
    const alive = item => {
        const now = getContext();
        return now.chat === item.chat && now.chatId === item.chatId && item.chat.includes(item.message) && item.message.mes === item.text;
    };
    const look = () => { if (timer === null && !running && queue.length) timer = setTimeout(() => { timer = null; void step(); }, pause); };
    async function step() {
        if (running || !queue.length) return;
        running = true;
        try {
            // Several replies in a row (a group, a continued reply) are finished first.
            if (isTyping() || await isBusy(queue[0].chat)) return;
            const item = queue.shift();
            if (!item) return;
            const auto = settings();
            // Asked again: while it waited, the reply could be deleted or the setting switched off.
            if (!alive(item) || !wantsPicture(item.chat, item.chat.indexOf(item.message), item.type, auto) || !await isStory(item.message) || !alive(item)) return;
            const index = item.chat.indexOf(item.message);
            await draw({ chat: item.chat, chatId: item.chatId, index, message: item.message, auto: { mode: auto.mode, npcs: auto.npcs } });
        } catch (error) {
            // Stopped by the player: the pictures that wait behind it are not wanted either.
            if (error?.told) forget(); else onError(error);
        } finally { running = false; look(); }
    }
    return {
        started(type, dryRun) { if (!dryRun && type !== 'quiet') stopped = false; },
        /** The reply was cut off by the player: half a sentence is not a scene. */
        halted() { stopped = true; },
        replied(index, type) {
            const now = getContext(), chat = now.chat, message = chat?.[Number(index)];
            if (stopped || !message || settings().mode === 'off') return;
            // A continued reply comes again with a longer text: the last one counts.
            queue = queue.filter(item => item.message !== message);
            queue.push({ chat, chatId: now.chatId, message, text: message.mes, type: String(type || 'normal') });
            look();
        },
        /** Another extension corrected the reply (a translation, a cleanup) while it waited. */
        edited(index) { const message = getContext().chat?.[Number(index)]; for (const item of queue) if (item.message === message) item.text = message.mes; },
        forget,
        get waiting() { return queue.length; },
    };
}
