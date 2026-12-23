// The [HUD] block of TavernOS HUD -> its short [HUD_SUMMARY].
// The scene is shortened when it is collected: the player sees and edits exactly what the director gets, not the whole JSON.
// A direct API request is checked once more before sending, because it never passes the HUD, which shortens its own blocks.
// Pure: no DOM, no network. A block that cannot be read stays as it is: nothing is lost silently.

const HUD_SETTINGS = 'tavernOS_hud';
const OPEN = /\[\s*HUD\s*\]/i;
const BLOCK = /\[\s*HUD\s*\]((?:(?!\[\s*HUD\s*\])[\s\S])*?)\[\s*[\/\\]\s*HUD\s*\]/gi;
// The model forgot the closing tag, but the fence of the data is closed.
const FENCED = /\[\s*HUD\s*\](\s*```[a-z]*\s*\{(?:(?!\[\s*HUD\s*\])[\s\S])*?\}\s*```)/gi;
const EMPTY = /^(?:|empty|none|null|undefined|n\/a|nc|no change|нет|пусто|-|—)$/i;

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// «|» separates the parts of a summary, square brackets are its tags.
const words = value => {
    const text = (Array.isArray(value) ? value.filter(item => typeof item !== 'object').join('; ') : ['string', 'number'].includes(typeof value) ? String(value) : '')
        .replace(/\s+/g, ' ').replace(/\|/g, '/').replace(/\[/g, '(').replace(/\]/g, ')').trim();
    return EMPTY.test(text) ? '' : text;
};
// The short codes of the current HUD, the names of older ones.
const pick = (from, ...keys) => { for (const key of keys) { const text = plain(from) ? words(from[key]) : ''; if (text) return text; } return ''; };

function read(inner) {
    const from = inner.indexOf('{'), to = inner.lastIndexOf('}');
    if (from < 0 || to < from) return null;
    try { const data = JSON.parse(inner.slice(from, to + 1)); return plain(data) ? data : null; }
    catch { return null; }
}

/** The line of one block, or null when this is not the data of a HUD. */
export function hudSummary(inner, userName = '') {
    const data = read(String(inner ?? ''));
    if (!data) return null;
    const scene = [data.sc, data.scene].find(plain) || data, people = data.cs ?? data.characters, user = data.us ?? data.user;
    const everyone = (Array.isArray(people) ? people : plain(people) ? [people] : []).map(person => ({ name: pick(person, 'N', 'Имя', 'name'), person }));
    if (plain(user)) everyone.push({ name: words(userName) || 'User', person: user });
    const known = everyone.filter(row => row.name).map(({ name, person }) => ({ name, place: pick(person, 'L', 'Место'), wear: pick(person, 'C', 'Одежда') }));
    const parts = [
        [pick(scene, 'Dt', 'Дата'), pick(scene, 'T', 'Время'), pick(scene, 'Wt', 'Wth', 'Погода')].filter(Boolean).join(' · '),
        known.map(({ name, place }) => place ? name + ' — ' + place : name).join('; '),
    ];
    const dressed = known.filter(row => row.wear).map(({ name, wear }) => name + ': ' + wear).join('; ');
    if (dressed) parts.push('Одежда: ' + dressed);
    const line = parts.filter(Boolean).join(' | ');
    return line ? '[HUD_SUMMARY] ' + line + ' [/HUD_SUMMARY]' : null;
}

/** The player asked the HUD to leave old blocks out without a summary. */
export const hudSummaryOff = settings => plain(settings) && (settings.hudSummaryCut === true || Array.isArray(settings.summaryFields) && !settings.summaryFields.length);

export function shortenHud(text, { userName = '', off = false } = {}) {
    if (typeof text !== 'string' || !OPEN.test(text)) return text;
    const short = (block, inner) => { const line = hudSummary(inner, userName); return line === null ? block : off ? '' : line; };
    return text.replace(BLOCK, short).replace(FENCED, short);
}

const optionsOf = context => ({ userName: context?.name1, off: hudSummaryOff(context?.extensionSettings?.[HUD_SETTINGS]) });

/** The text of a post for the scene. */
export const shortenHudScene = (text, context) => shortenHud(text, optionsOf(context));

/** Messages of a direct request; the given ones are not changed. */
export function shortenHudMessages(messages, context) {
    const options = optionsOf(context);
    return messages.map(message => {
        const content = message?.content;
        if (typeof content === 'string') return { ...message, content: shortenHud(content, options) };
        if (Array.isArray(content)) return { ...message, content: content.map(part => typeof part?.text === 'string' ? { ...part, text: shortenHud(part.text, options) } : part) };
        return message;
    });
}
