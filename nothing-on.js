// What is not there is not named. An image model reads "no makeup" as "makeup", so such words never reach it:
// a face without make-up is a face about which nothing is said.
// Pure rules only: no DOM, no network, no SillyTavern globals.

// The first line of a kind is the whole of it, the second one is a single thing of it.
const KINDS = {
    makeup: ['make[- ]?up|cosmetics|макияжа?|мейка?|мейкапа?|косметики', 'lipstick|lip[- ]?gloss|lip[- ]?liner|mascara|eye[- ]?liner|eye[- ]?shadows?|blush|foundation|face[- ]?paint|помады|туши|теней|румян|подводки|стрелок'],
    nails: ['(?:nail[- ])?polish|nail (?:varnish|lacquer|paint)|varnish|manicure|лака(?: на ногтях)?|покрытия|маникюра?', 'nail ?-?art|(?:(?:false|fake|artificial|press[ -]?on|stick[ -]?on|glue[ -]?on) )?nail[ -]?tips|(?:false|fake|artificial|press[ -]?on|stick[ -]?on|glue[ -]?on) nails|дизайна ногтей|типсов|накладных ногтей'],
    hair: ['hair ?-?(?:do|style|styling)|прич[её]ски|укладки', 'hair ?-?(?:accessor(?:y|ies)|ornaments?|decorations?)|украшений в волосах'],
    clothes: ['cloth(?:es|ing)|clothing items?|garments?|outfit|attire|apparel|одежды', 'accessor(?:y|ies)|jewel(?:le)?ry|аксессуаров|украшений'],
};
const ANY = Object.values(KINDS).flat().join('|');
const NO = '(?:(?:is |are |she is |he is |she\'s |he\'s )?(?:not? wearing|wearing no)(?: any)?|(?:she |he )?(?:isn\'t|isn’t) wearing(?: any)?|(?:she |he )?(?:has|have|wears?) no|(?:with )?no (?:traces?|signs?|hint) of(?: any)?|free (?:of|from)(?: any)?|with no|with(?:out| zero)(?: any| an?)?|no|zero|нет|без|никакого|никакой|никаких)';
const SORT = '(?:(?:visible|noticeable|other|extra|additional|special|particular|actual|heavy|bright|current|всякого|всякой|видимого|видимой|другой|какого-либо|какой-либо) )*';
const TAIL = '(?: (?:at all|on|worn|visible|applied|left|yet|now|any ?more|whatsoever|(?:on|to) (?:(?:the|her|his|their) )?(?:face|cheeks|lips|eyes|eyelids|nails|fingernails|hands|body|hair)|вообще|совсем))*';
const LIST = SORT + '(' + ANY + ')(?:(?: ?/ ?| (?:or|and|nor|и|или|ни) )(?:no |without |без )?' + SORT + '(?:' + ANY + '))*' + TAIL;
const ABSENT = new RegExp('^(?:(?:(?:a |the |her |his )?(?:completely |totally |fully )?(?:bare|clean|natural|plain) (?:face|lips|eyes|nails|fingernails|skin|hair) )(?:and )?)?' + NO + ' ' + LIST + '$', 'i');
const FREE = /^(?:(?:completely |totally )?make-?up[- ]free|bare[- ]?faced|(?:(?:a|her|his) )?bare face|without make-?up on|unpainted (?:finger)?nails|unpolished (?:finger)?nails|не ?накраш[а-яё]*(?: (?:лицо|ногти|губы))?)$/i;
/** "Без стрелок" is said about "стрелки". */
const NAMED = { помады: 'помада', туши: 'тушь', теней: 'тени', румян: 'румяна', подводки: 'подводка', стрелок: 'стрелки' };
// The other way round: "makeup: none", "makeup removed", "макияжа нет".
const TURNED = [
    ['makeup', /^(?:the |her |his |all )?(?:make[- ]?up|макияжа?|мейка?|косметики) ?(?:[:=—–-] ?|is |was |has been )?(?:completely |fully |entirely |полностью )?(?:none|no|absent|gone|off|(?:removed|washed off|wiped off)(?: completely)?|нет|отсутствует|снят|смыт)$/i],
    ['nails', /^(?:the |her |his )?(?:(?:nail[- ])?polish|manicure|nails|лака?|маникюра?|ногти) ?(?:[:=—–-] ?|is |was |has been )?(?:completely |fully |полностью )?(?:none|no|absent|gone|off|removed|нет|отсутствует|снят|ст[её]рт)$/i],
    ['hair', /^(?:hair ?-?(?:do|style|styling)?|прич[её]ск[аи]|укладк[аи]) ?(?:[:=—–-] ?|is )?(?:none|no|absent|нет|отсутствует)$/i],
    ['clothes', /^(?:cloth(?:es|ing)|outfit|wardrobe|одежд[аы]) ?(?:[:=—–-] ?|is )?(?:none|no|absent|нет|отсутствует)$/i],
];
/** Neither absent nor there: "almost no makeup left". It changes nothing, and the word "no" must not be drawn. */
const FAINT = new RegExp('^(?:almost|nearly|practically|почти) ' + NO + ' ' + LIST + '$', 'i');
const NONE = /^(?:none|nothing(?: at all| on)?|(?:not wearing anything|wearing nothing)(?: at all)?|n\/a|nil|нет|ничего)$/i;
const ENDING = new RegExp('\\s+(?:(?:but|and)\\s+)?(?:with no|with(?:out| zero)(?: any)?|wearing no|not wearing(?: any)?|and no|but no|без)\\s+' + LIST + '$', 'i');
// "A girl without makeup on a bridge": only before a word that goes on about something else, so "makeup remover" stays.
const MIDDLE = new RegExp('\\s+(?:with no|with(?:out| zero)(?: any)?|wearing no|not wearing(?: any)?|без)\\s+' + SORT + '(' + [...KINDS.makeup, KINDS.nails[0], KINDS.hair[0]].join('|') + ')(?: (?:on|at all)(?= (?:in|at|by|under|near|while|and) ))?(?=\\s+(?:on|in|at|by|under|near|against|beside|behind|among|and|with|while|looking|standing|sitting|на|в|у|под|и|с)\\s)', 'gi');
const TAIL_START = /^(?:(?:but|and)\s+)?(?:with no|with(?:out| zero)(?: any)?|wearing no|not wearing(?: any)?|and no|but no|no|без)\s+/i;
// Only about a face or nails that are asked about: "bare" alone says nothing by itself.
const BARE = { makeup: /^(?:bare|(?:a |her |his )?(?:completely )?(?:bare|clean|natural|unmade) ?-?face(?:d)?|голое лицо|чистое лицо)$/i, nails: /^(?:bare|unpainted|unpolished|(?:her |his )?bare (?:finger)?nails|голые ногти)$/i };

/** Without the emphasis of NovelAI: "{{no makeup}}", "1.2::no makeup::". */
const plain = text => String(text ?? '').replace(/-?\d*\.?\d+::|::|[{}[\]()]/g, ' ').replace(/_/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.!]+$/g, '');

/** null, or what is said to be absent: { kind, whole }. `whole`: all of the make-up and not one lipstick. */
export function absent(text) {
    const words = plain(text);
    if (!words) return null;
    if (FREE.test(words)) return { kind: /nail|ногт/i.test(words) ? 'nails' : 'makeup', whole: true };
    const turned = TURNED.find(([, test]) => test.test(words));
    if (turned) return { kind: turned[0], whole: true };
    const thing = ABSENT.exec(words)?.[1];
    if (!thing) return null;
    for (const [kind, [all, one]] of Object.entries(KINDS)) {
        if (new RegExp('^(?:' + all + ')$', 'i').test(thing)) return { kind, whole: true };
        if (new RegExp('^(?:' + one + ')$', 'i').test(thing)) return { kind, whole: false, thing: NAMED[thing.toLowerCase()] || thing };
    }
    return null;
}
/** "Almost no makeup". */
export const isFaint = text => FAINT.test(plain(text));
/** "Nothing", "no clothes": the whole person is meant and not an earring. */
export const isBare = text => { const found = absent(text); return NONE.test(plain(text)) || found?.kind === 'clothes' && found.whole; };
/** The whole phrase only says that there is nothing. */
export const isNothing = text => NONE.test(plain(text)) || Boolean(absent(text));

// Open skin is not a thing to wear: "bare tattooed torso", "shirtless", "обнажённый торс", "босиком" say only what is not on.
// The body itself is drawn from the card, so nothing is lost when such words do not become a garment.
const BODY = '(?:torso|chest|back|shoulders?|stomach|belly|abs|midriff|upper body|body|skin|legs?|thighs?|feet|arms?|breasts?)';
const BODY_RU = '(?:торс|грудь|грудью|спин[аау]|плеч[иаоу]|живот|пресс|тело|телом|ног[иау]|бёдра|бедра|ступн[иья]|рук[иау])';
const BARE_WORD = '(?:bare|naked|nude|exposed|uncovered)';
// Whole words only: "голубая" is a colour and not "голая".
const ENDS_RU = '(?:ый|ая|ое|ые|ой|ую|ым|ыми|ого|ом|ых|а|о|ы)?';
const BARE_RU = '(?:обнаж[её]нн?' + ENDS_RU + '|гол' + ENDS_RU + '|открыт' + ENDS_RU + ')';
const SKIN = [
    /^(?:(?:completely|fully|totally|entirely)\s+)?(?:shirtless|topless|bottomless|bare[- ]?chested|bare[- ]?backed|bare[- ]?legged|bare[- ]?foot(?:ed)?|half[- ]naked|naked from the waist (?:up|down)|naked to the waist)$/i,
    /^(?:(?:совсем|полностью)\s+)?(?:босиком|бос(?:ой|ая|ые|о)(?:\s+ноги)?|топлесс?|(?:гол|обнаж[её]нн?)[а-яё]*\s+по\s+пояс|по\s+пояс\s+(?:гол|обнаж[её]нн?)[а-яё]*|(?:гол|обнаж[её]нн?)[а-яё]*\s+ниже\s+пояса)$/i,
    // "No shirt", "without shoes", "без рубашки": what is not there is never a garment. "No-show socks" are socks.
    /^(?:no(?![- ]show)|without|без)\s+\S/i,
];
// Only a body part with its own words: "a dress with a bare back", "jeans and bare feet", "купальник с открытой грудью" are clothes.
const BODY_SKIN = [
    new RegExp('^(?:(?:a|the|her|his|their)\\s+)?(?:[\\w-]+\\s+){0,3}' + BARE_WORD + '\\s+(?:[\\w-]+\\s+){0,3}' + BODY + '$', 'i'),
    new RegExp('^(?:[\\w-]+\\s+){0,3}' + BODY + '\\s+(?:is\\s+|are\\s+)?(?:left\\s+)?' + BARE_WORD + '$', 'i'),
    new RegExp('^(?:[а-яё-]+\\s+){0,3}' + BARE_RU + '\\s+(?:[а-яё-]+\\s+){0,3}' + BODY_RU + '$', 'i'),
    new RegExp('^(?:[а-яё-]+\\s+){0,3}' + BODY_RU + '\\s+' + BARE_RU + '$', 'i'),
];
const LINK = /(?:^|\s)(?:with|and|showing|revealing|exposing|under|over|in|on|plus|&|\+|с|со|и|под|над|на|в|во|из|поверх)(?=\s|$)/i;
const BODY_ONLY = [new RegExp('^(?:(?:a|the|her|his|their)\\s+)?(?:[\\w-]+\\s+){0,2}' + BODY + '$', 'i'), new RegExp('^(?:[а-яё-]+\\s+){0,2}' + BODY_RU + '$', 'i')];
/** A part of the body named in place of a garment: "torso | bare". */
export const isBodyPart = text => { const words = plain(text).toLowerCase(); return Boolean(words) && !LINK.test(words) && BODY_ONLY.some(test => test.test(words)); };
/** The words only say that a part of the body is uncovered: they are not a garment. */
export const isSkin = text => {
    const words = plain(text).toLowerCase();
    return Boolean(words) && (SKIN.some(test => test.test(words)) || !LINK.test(words) && BODY_SKIN.some(test => test.test(words)));
};
/** The same about one place that was asked about: "makeup: bare", "nails: none". */
export const nothingOf = (slot, text) => isNothing(text) || Boolean(BARE[slot]?.test(plain(text)));

/** One thing out of a model's list. '' when it is not a thing at all: "no shoes", "none"; "smoky eyes without lipstick" are smoky eyes. */
export function realThing(text) {
    const words = String(text ?? '').trim().replace(ENDING, '');
    if (nothingOf('makeup', words) || /^bare (?:lips|eyes|skin)$/i.test(words) || /^(?:no(?! show)|not|without|нет|без)\s/i.test(words)) return '';
    return words;
}

/** Commas, semicolons and line breaks outside of brackets, weights and printed words in quotes. */
function phrases(text) {
    const out = [];
    let from = 0, depth = 0, weighted = false, quoted = false;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === '"') quoted = !quoted;
        if (quoted) continue;
        if (char === ':' && text[i + 1] === ':') { weighted = !weighted; i++; continue; }
        if ('{[('.includes(char)) depth++;
        else if ('}])'.includes(char)) depth = Math.max(0, depth - 1);
        if (depth || weighted || !/[,;\n]/.test(char) && !(char === '.' && /\s/.test(text[i + 1] || ''))) continue;
        let end = i + 1;
        while (end < text.length && /[,;\s]/.test(text[end])) end++;
        out.push(text.slice(from, i), text.slice(i, end));
        from = end; i = end - 1;
    }
    out.push(text.slice(from));
    return out;
}
/** Kinds the player has said it about: these words are the player's own and stay. */
const saidBy = own => {
    const words = plain(own).toLowerCase();
    const turned = phrases(plain(own)).map(text => absent(text)?.kind).filter(Boolean);
    return new Set([...turned, ...Object.entries(KINDS).filter(([kind, names]) => new RegExp('(?:^|[^a-zа-яё])' + NO + ' ' + SORT + '(?:' + names.join('|') + ')(?![a-zа-яё])', 'i').test(words) || (kind === 'makeup' && /make-?up[- ]free|bare[- ]?face|не ?накраш/i.test(words))).map(([kind]) => kind)]);
};
// The words between one pair of brackets or of a weight, without printed words.
const GROUP = /([{[(]|-?\b\d*\.?\d+::)([^{}[\]():"]*)([}\])]|::)/g;

/**
 * Takes "no makeup", "no clothing" and the like out of a list of phrases. `own`: words of the player, `none`: "none" is an empty answer here.
 * `tails`: also "a girl without makeup". Not for the clothes: there a thing is known by its exact words.
 */
export function dropNothing(text, { own = '', none = false, tails = false } = {}) {
    const source = String(text ?? ''), parts = phrases(source);
    let kept = null, result = '', separator = '', cut = false;
    const said = found => (kept ||= saidBy(own)).has(found.kind);
    const inside = part => {
        if (part.includes('"')) return part;
        let next = part.replace(GROUP, (all, open, words, close) => { const left = dropNothing(words, { own, none, tails }); return left === words ? all : left.trim() ? open + left + close : ''; });
        const tail = tails && ENDING.exec(next.trimEnd()), found = tail && absent('no ' + tail[0].trim().replace(TAIL_START, ''));
        if (found && tail.index && !said(found)) next = next.slice(0, tail.index);
        if (tails) next = next.replace(MIDDLE, (all, thing) => { const kind = absent('no ' + thing); return kind && !said(kind) ? '' : all; });
        if (next === part) return part;
        cut = true;
        return next.replace(/ {2,}/g, ' ').trimEnd();
    };
    for (let i = 0; i < parts.length; i += 2) {
        const found = absent(parts[i]) || isFaint(parts[i]) && absent(plain(parts[i]).replace(/^\S+ /, ''));
        const drop = found ? !said(found) : none && NONE.test(plain(parts[i]));
        if (drop) { cut = true; if (!result || /[;.\n]/.test(parts[i + 1] || '')) separator = result ? parts[i + 1] : ''; continue; }
        result += (result ? separator : '') + inside(parts[i]); separator = parts[i + 1] || '';
    }
    // The gap before the next "|" is a part of the last phrase.
    return cut ? result + (result && !/\s$/.test(result) ? /\s*$/.exec(parts.at(-1))[0] : '') : source;
}
/** The same for a finished prompt: the scene and every person apart, the printed text is left alone. */
export function dropNothingInPrompt(prompt, options) {
    const source = String(prompt ?? ''), end = source.search(/\r?\n[ \t]*\r?\nText:/), visual = end < 0 ? source : source.slice(0, end);
    return visual.split('|').map(section => dropNothing(section, options)).join('|') + (end < 0 ? '' : source.slice(end));
}
