/**
 * Loose clothes hide the figure. An artist told «very thin waist, wide hips» draws the clothes tight on them,
 * however many times it is told «oversized». Under a loose top the words of the chest, the waist, the stomach and the hips leave the prompt,
 * under loose long trousers the words of the hips and the legs. The card itself is never changed: only the words sent with these clothes.
 */
// «свободной рукой» is a free hand: the Russian «свободный» and «широкий» count only next to the name of the clothes.
const LOOSE = /\b(?:over-?sized?|baggy|loose(?:[- ]fit(?:ting)?)?|slouchy|boxy|roomy|relaxed[- ]fit|wide[- ]leg(?:ged)?|palazzo|harem|boyfriend|(?:one|two|three|several|a few|many) sizes? (?:too )?(?:big|large)|too (?:big|large))\b|оверсайз|мешковат|безразмерн|на (?:размер|два размера|несколько размеров) больше|(?:^|[^а-яё])(?:свободн|широк)[а-яё]*\s+(?:[а-яё-]+\s+)?(?:худи|толстовк|свитер|свитшот|кофт|рубашк|футболк|блуз|туник|куртк|пиджак|джемпер|пальто|штан|брюк|джинс|джоггер|карго|комбинезон|одежд|наряд)/i;
/** The same clothes worn so that the waist or the figure shows. Tight cuffs or hands tucked into pockets change nothing. */
const SHAPED = /\b(?:tight|fitted|form[- ]fitting|figure[- ]hugging|bodycon|skin[- ]?tight)\b(?! (?:cuffs?|sleeves?|collar|hood|neckline|drawstrings?|ankles?|wrists?|hem)\b)|\b(?:half[- ]|front[- ])?tucked\b(?!(?: in| into)? (?:(?:her|his|their|the|its|both|an?) )?(?:pockets?|sleeves?|hands?|hood)\b)|\b(?:belted|cinched|tied (?:at|around) (?:the )?waist)\b|облегающ|в обтяжку|обтягивающ|заправлен|с поясом/i;
/** A top worn open shows what is under it: «open oversized cardigan over a tight tank top». An open collar or open toes do not count. */
const OPEN = /\b(?:open(?![- ](?:collar(?:ed)?|neck(?:ed|line)?|toed?|back(?:ed)?|shoulders?|sleeves?|knit|weave|work)\b)|wide open|unzipped|unbuttoned|undone|draped)\b|нараспашку|расст[её]гнут|накинут/i;
/** Whatever leaves the midriff open: an oversized top can be cropped. */
const MIDRIFF = /\b(?:crop(?:ped)?(?: top)?|midriff|navel|bare (?:waist|stomach|belly)|belly button)\b|укороч|кроп|открыт[а-яё]* живот/i;
const TOP = /\b(?:hood(?:ie|y)s?|sweat ?shirts?|sweaters?|jumpers?|pullovers?|cardigans?|shirts?|t-?shirts?|tees?|tops?(?! (?:bun|knot|of|hat)\b)|blouses?|tunics?|jackets?|coats?|parkas?|windbreakers?|bombers?|blazers?|flannels?|jerseys?|turtlenecks?|ponchos?|kimonos?)\b|худи|толстовк|свитер|свитшот|кофт|рубашк|футболк|блуз|туник|куртк|пиджак|джемпер|водолазк|пальто/i;
const BOTTOM = /\b(?:pants|trousers|jeans|sweatpants|joggers|slacks|cargos?|chinos|culottes|track ?pants|bottoms)\b|штан|брюк|джинс|джоггер|карго|кюлот|шаровар/i;
/** Clothes over the whole body: they cover the legs too. */
const WHOLE = /\b(?:jumpsuits?|boiler ?suits?|coveralls|overalls|dungarees|onesies?)\b|комбинезон/i;
/** Loose clothes that do not cover the legs. */
const SHORT = /\b(?:shorts|skirts?|mini|hot ?pants)\b|шорт|юбк|мини/i;
const GENERIC = /\b(?:clothes|clothing|outfit|attire|garments?)\b|одежд|наряд/i;
/** A bare «oversized» or «baggy fit» in a list of tags speaks of the clothes before it. */
const BARE = /^(?:\s|very|slightly|super|extremely|comically|clearly|fit|fitting|style|look|silhouette|cut|clothes|clothing|outfit|очень|слегка|стиль|крой|силуэт)*$/i;

const HAIR = /\b(?:hair|haired|braids?|ponytails?|pigtails?|bangs|fringe|strands|locks|curls|tresses|bun|plaits?)\b|волос|чёлк|челк|прядь|пряди|кос[аыуе](?:[^а-яё]|$)/i;
const WAIST = /\b(?:waist(?:line|ed)?|wasp|hourglass|curvy|curvaceous|voluptuous|pear[- ]shaped|midsection|tummy|belly|stomach|abs|abdomen|navel|six[- ]pack)\b|(?:^|[^а-яё])(?:тали[яиюей]|живот|пресс|песочн)/i;
const CHEST = /\b(?:breasts?|breasted|bust|busty|chest|cleavage|boobs?|tits|pecs|pectorals?|flat[- ]chested)\b|(?:^|[^а-яё])(?:груд[ьиюя]|бюст)/i;
const HIPS =/\b(?:hips?|hipped|pelvis|butt|buttocks|ass|booty|glutes|rear end)\b|(?:^|[^а-яё])(?:бёдр|бедр|ягодиц|попа|попк)/i;
const LEGS = /\b(?:legs?|legged|thighs?|thigh gap|calf|calves|knees?|shins?)\b|(?:^|[^а-яё])(?:ног(?!т)|ножк|икр|колен)/i;

const plain = text => String(text || '').replace(/[_]+/g, ' ');

/** Tags of a list at the top level: commas inside brackets and inside the weights `1.2::…::` do not divide. */
function topParts(text) {
    const out = [];
    let depth = 0, weight = false, part = '';
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === ':' && text[i + 1] === ':') { weight = !weight; part += '::'; i++; continue; }
        if ('([{'.includes(char)) depth++; else if (')]}'.includes(char)) depth = Math.max(0, depth - 1);
        if (char === ',' && !depth && !weight) { out.push(part); part = ''; } else part += char;
    }
    return [...out, part];
}

const every = re => new RegExp(re.source, 'gi');
const BETWEEN = /\b(?:over|under|with|without|at|in|on|around|into|onto|of|from|to|by|beneath|underneath|above|below|across|against|near|while)\b|(?:^|\s)(?:с|под|над|на|в|и|или|поверх|из|у)(?:\s|$)/i;
/**
 * Does a loose word stand next to these clothes: up to four words before their name («oversized black knit sweater»)
 * or two after it («shirt worn loose», «hoodie two sizes too big»). «a shirt with a bow tie hanging loose» is no loose shirt.
 */
function close(said, words, thing) {
    return [...said.matchAll(every(words))].some(word => {
        const ahead = thing.index >= word.index;
        const gap = (ahead ? said.slice(word.index + word[0].length, thing.index) : said.slice(thing.index + thing[0].length, word.index)).trim();
        // «worn loose over grey jeans», «hanging loose at the shirt collar»: a preposition leads to some other thing.
        // «oversized hoodie and fitted jeans»: other clothes in between take the word for themselves.
        if (BETWEEN.test(gap) || TOP.test(gap) || BOTTOM.test(gap) || WHOLE.test(gap) || SHORT.test(gap)) return false;
        // After the clothes «and» begins the next thing: «hoodie and fitted jeans». Before them it joins colours: «black and white hoodie».
        if (!ahead && /(?:^|\s)(?:and|or|и|или)(?:\s|$)/i.test(gap)) return false;
        return (gap ? gap.split(/\s+/).length : 0) <= (ahead ? 4 : 2);
    });
}
/** Some clothes of these names are loose, and not tucked or fitted at the same time. `top`: and not worn open either. */
function nearLoose(said, names, top = false) {
    return [...said.matchAll(every(names))].some(thing => close(said, LOOSE, thing) && !close(said, SHAPED, thing) && !(top && close(said, OPEN, thing)));
}

/** What one piece of clothing covers loosely: { top, bottom, midriff }. `slot`: the place of the wardrobe, when known. */
function pieceCover(text, slot = '') {
    const said = plain(text), hair = HAIR.test(said), named = TOP.test(said) || BOTTOM.test(said) || WHOLE.test(said);
    // «cropped hair» opens no midriff.
    const cover = { top: false, bottom: false, midriff: MIDRIFF.test(said) && (!hair || named) };
    if (!said.trim() || hair && !named || !named && SHAPED.test(said)) return cover;
    const short = SHORT.test(said) && !BOTTOM.test(said.replace(/\bcargo\b/gi, ''));
    if (slot) {
        // The piece is the clothes itself: a loose word anywhere in it is enough, unless it names the clothes and stands away from them.
        const upper = slot === 'top' || slot === 'outer';
        if (!(named ? nearLoose(said, TOP, upper) || nearLoose(said, BOTTOM) || nearLoose(said, WHOLE, upper) : LOOSE.test(said) && !(upper && OPEN.test(said)))) return cover;
        if (upper) cover.top = true;
        else if (slot === 'bottom') cover.bottom = !short;
        else if (slot === 'full') { cover.top = true; cover.bottom = !short && (WHOLE.test(said) || BOTTOM.test(said)); }
        return cover;
    }
    if (nearLoose(said, TOP, true) || nearLoose(said, WHOLE, true)) cover.top = true;
    if (!short && (nearLoose(said, BOTTOM) || nearLoose(said, WHOLE))) cover.bottom = true;
    return cover;
}

/**
 * What the clothes cover loosely. `clothes`: pieces of the wardrobe { slot, text }, or the words of a prompt about the clothes.
 * A loose top worn with something that leaves the midriff open covers no waist.
 */
export function looseCover(clothes) {
    const cover = { top: false, bottom: false };
    let midriff = false;
    if (Array.isArray(clothes)) {
        for (const piece of clothes) {
            if (!piece || !['outer', 'full', 'top', 'bottom'].includes(piece.slot)) continue;
            const one = pieceCover(piece.text, piece.slot);
            cover.top ||= one.top; cover.bottom ||= one.bottom; midriff ||= one.midriff;
        }
    } else {
        let last = null, shown = false;
        for (const raw of topParts(plain(clothes))) {
            const tag = raw.replace(/\[\[[^\]]*\]\]/g, ' ').trim();
            if (!tag) continue;
            const one = pieceCover(tag);
            midriff ||= one.midriff;
            const kind = TOP.test(tag) && !HAIR.test(tag) ? 'top' : WHOLE.test(tag) ? 'whole' : BOTTOM.test(tag) && !SHORT.test(tag) ? 'bottom' : SHORT.test(tag) ? 'short' : null;
            if (one.top || one.bottom) { cover.top ||= one.top; cover.bottom ||= one.bottom; }
            else if (LOOSE.test(tag) && !SHAPED.test(tag) && !HAIR.test(tag) && BARE.test(tag.replace(LOOSE, ' ').replace(GENERIC, ' '))) {
                // «black hoodie, oversized»: the bare word belongs to the clothes before it; «oversized clothes» to all of them.
                const to = GENERIC.test(tag) ? 'whole' : last;
                if (to === 'top' && !shown || to === 'whole') cover.top = true;
                if (to === 'bottom' || to === 'whole') cover.bottom = true;
            }
            if (kind) { last = kind; shown = OPEN.test(tag); }
        }
    }
    if (midriff) cover.top = false;
    return cover;
}

/** Is this tag of the card about the figure that the loose clothes hide. Hair is never: «waist-length hair» stays. */
export function hiddenByLoose(tag, cover) {
    const said = plain(tag);
    if (!cover || !said.trim() || HAIR.test(said)) return false;
    if (cover.top && (WAIST.test(said) || CHEST.test(said) || HIPS.test(said))) return true;
    if (cover.bottom && (HIPS.test(said) || LEGS.test(said))) return true;
    return false;
}

/**
 * The words of the card without those about the figure under the loose clothes. Prose is kept whole: a sentence speaks of more than one thing.
 * A list where nothing is hidden comes back as it was, to the letter.
 */
export function withoutHiddenFigure(text, cover, { prose = false } = {}) {
    const source = String(text ?? '');
    if (prose || !cover || (!cover.top && !cover.bottom) || !source.trim()) return source;
    const parts = topParts(source);
    // A group in brackets with a comma inside speaks of more than the figure: it stays whole.
    const kept = parts.filter(part => part.includes(',') || !hiddenByLoose(part, cover));
    if (kept.length === parts.length) return source;
    return kept.map(part => part.trim()).filter(Boolean).join(', ');
}
