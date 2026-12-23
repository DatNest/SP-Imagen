// Starts a picture right after a reply of the main model. It only decides when: the work itself
// is the same as after a press of ✧, with the same card and the same stop button.
import { wantsPicture } from './quick-mode.js';
import { noteVariant } from './reply-variant.js';

/**
 * `settings()`: the normalized choice of the player. `draw(request)`: one picture, resolves when it is done.
 * `isBusy(chat)`: something of SP Imagen is running or a window is open. `isTyping()`: SillyTavern is still writing.
 */
export function createAutoDraw({ settings, getContext, draw, isBusy, isTyping, textOf = message => message.mes, pause = 400, onError = () => {} }) {
    // `begun`: what SillyTavern has started writing. Other extensions show old replies anew with the same event: that is not a new reply.
    let queue = [], running = false, stopped = false, timer = null, begun = null, oldStream = null;
    const forget = () => { queue = []; begun = null; if (timer !== null) { clearTimeout(timer); timer = null; } };
    const alive = item => {
        const now = getContext();
        return now.chat === item.chat && now.chatId === item.chatId && item.chat.includes(item.message) && noteVariant(item.message).swipe === item.swipe;
    };
    const look = () => { if (timer === null && !running && queue.length) timer = setTimeout(() => { timer = null; void step(); }, pause); };
    async function step() {
        if (running || !queue.length) return;
        running = true;
        try {
            // Several replies in a row (a group, a continued reply) are finished first.
            let busy = isTyping();
            if (!busy) try { busy = await isBusy(queue[0].chat); } catch (error) { queue.shift(); throw Object.assign(error, { only: true }); } // never the same mistake for ever
            if (busy) return;
            const item = queue.shift();
            if (!item) return;
            const auto = settings();
            // Asked again: while it waited, the reply could be deleted or the setting switched off.
            if (!alive(item)) return;
            const seen = String(await textOf(item.message) || '');
            if (!alive(item) || !wantsPicture(item.chat, item.chat.indexOf(item.message), item.type, auto, seen)) return;
            // Meanwhile the player may have started a picture by hand: that one goes first.
            if (await isBusy(item.chat)) { if (alive(item)) queue.unshift(item); return; }
            const index = item.chat.indexOf(item.message);
            // Read again right before the order: switched off in the meantime means that nothing is bought.
            const mode = () => { const now = settings().mode; return now === 'off' || auto.mode === 'draw' ? now : auto.mode; };
            await draw({ chat: item.chat, chatId: item.chatId, index, message: item.message, auto: { get mode() { return mode(); }, npcs: auto.npcs, get waiting() { return queue.length; } } });
        } catch (error) {
            // Stopped by the player, or the service does not answer: the pictures behind it are not ordered either.
            // The card stays and says so, otherwise the next one would hide the reason and pay for the same mistake.
            if (!error?.quiet && !error?.only) queue = [];
            if (!error?.told) onError(error);
        } finally { running = false; look(); }
    }
    return {
        started(type, dryRun) {
            if (dryRun || type === 'quiet' || type === 'impersonate') return;
            const now = getContext(), chat = now.chat || [];
            stopped = false; oldStream = now.streamingProcessor || null;
            begun = { chat, from: chat.length - 1, last: chat.at(-1), same: ['swipe', 'continue', 'append', 'appendFinal'].includes(type) };
        },
        /** The reply was cut off by the player: half a sentence is not a scene. */
        halted() { stopped = true; },
        replied(index, type) {
            const now = getContext(), chat = now.chat, message = chat?.[Number(index)], stream = now.streamingProcessor === oldStream ? null : now.streamingProcessor;
            if (!begun || begun.chat !== chat || Number(index) < begun.from || (message === begun.last && !begun.same)) return;
            begun = null;
            // A stream that broke by itself is reported like a finished reply, too.
            if (stopped || stream?.isStopped || stream?.abortController?.signal?.aborted || !message || settings().mode === 'off') return;
            // A continued reply comes again with a longer text: the last one counts.
            queue = queue.filter(item => item.message !== message);
            queue.push({ chat, chatId: now.chatId, message, swipe: noteVariant(message).swipe, type: String(type || 'normal') });
            look();
        },
        forget,
        get waiting() { return queue.length; },
    };
}
