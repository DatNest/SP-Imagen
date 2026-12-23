// A reply has variants (swipes). While a picture is being drawn the player may turn to another one,
// but the picture still belongs to the variant it was made for.

/** Remember the variant before a paid request. */
export const noteVariant = message => ({ swipe: Number(message?.swipe_id) || 0, text: String(message?.mes ?? '') });

/** Where the notes of that variant live now: the post itself while it is on the screen, its saved copy when it is turned away. */
export function homeOf(message, made) {
    const shown = Number(message?.swipe_id) || 0, variants = message?.swipes;
    if (!made || !Array.isArray(variants) || (shown === made.swipe && message.mes === made.text)) return message;
    // Variants can be deleted meanwhile, so the text decides; an edited text leaves the number.
    let at = variants[made.swipe] === made.text ? made.swipe : variants.indexOf(made.text);
    if (at < 0) at = made.swipe;
    const saved = message.swipe_info?.[at];
    return at === shown || !saved || typeof saved !== 'object' ? message : saved;
}
