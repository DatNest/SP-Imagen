
/** Where the character sections and the unquoted Text: labels begin. */
function promptMarks(text){
    const actors=[...text.matchAll(/\|\s*(?:girl|boy|cat|dog|other)\s*,/giu)].map(m=>m.index);
    let inQuote=false,escaped=false;
    const textMarks=[];
    for(let i=0;i<text.length;i++){
        const c=text[i];
        if(escaped){escaped=false;continue;}
        if(c==='\\'){escaped=true;continue;}
        if(c==='"'){inQuote=!inQuote;continue;}
        if(!inQuote&&text.startsWith('Text:',i)&&(i===0||/[\s;.]/u.test(text[i-1])))textMarks.push(i);
    }
    return {actors,textMarks};
}

/** A longer piece without quotes is a description that lost its place, not lettering. It is left for the format guard. */
const MAX_LETTERING=400;
/**
 * Prompts made for ExtBlocks end the section of every speaker with their own «Text: …».
 * SP Imagen prints from one Text: at the very end, so those lines are moved there word for word.
 * A prompt that already has the right form comes back untouched.
 */
export function collectLettering(value){
    const text=String(value??''),{actors,textMarks}=promptMarks(text);
    if(!textMarks.length||(textMarks.length===1&&(!actors.length||textMarks[0]>actors.at(-1))))return text;
    const lines=[],own=[];
    let visual='',at=0;
    for(const [index,mark] of textMarks.entries()){
        const end=Math.min(textMarks[index+1]??text.length,actors.find(actor=>actor>mark)??text.length);
        const words=text.slice(mark+5,end).trim();
        // Not lettering alone: another section begins inside. The guard refuses such a prompt, as it always did.
        if(words.includes('|'))return text;
        // Quoted words, one or several, may be followed by the rest of the description.
        const said=[];let rest=words,match;
        while((match=rest.match(/^[\s,;]*(?:"([^"]+)"|«([^»]+)»|“([^”]+)”)/u))){said.push((match[1]??match[2]??match[3]).trim());rest=rest.slice(match[0].length);}
        rest=rest.replace(/^[\s,;.]+/u,'').trim();
        if(said.length&&!/[а-яё]/iu.test(rest)){
            if(/["«“]/u.test(rest))return text;
        }else{
            if(words.length>MAX_LETTERING||/(?:^|[^\p{L}])(?:panel|speech bubble|панель)\s*\d/iu.test(words))return text;
            // «Да, red coat, smiling»: where the line ends is a guess, and a guess would be printed.
            if(/[а-яё]/iu.test(words)&&/,\s*[a-z][^а-яё]*$/iu.test(words))return text;
            said.splice(0,said.length,words);rest='';
        }
        lines.push(...said.filter(Boolean));own.push(said.length);
        visual+=text.slice(at,mark).replace(/[\s,;]+$/u,'')+(rest?', '+rest:'')+' ';
        at=end;
    }
    visual=(visual+text.slice(at)).trim();
    // The model may add the common list itself: then every line is already there.
    const tail=own.at(-1)||0,last=lines.slice(lines.length-tail).flatMap(line=>line.split(/\r?\n/u)).map(line=>line.trim()).filter(Boolean),before=lines.slice(0,lines.length-tail);
    const printed=before.length&&last.length>=before.length&&before.every(line=>last.includes(line))&&textMarks.at(-1)>(actors.at(-1)??-1)&&/\n\s*$/u.test(text.slice(0,textMarks.at(-1)))?last:lines;
    return printed.length?visual+'\n\nText: '+printed.join('\n\n'):visual;
}

/**
 * Pure, single-pass format guard for the director's FINAL prompt.
 * Never repair, reorder, split, translate, or rewrite any character/lettering.
 * This only validates block placement before a paid image request.
 */
export function validateImagePromptLayout(value,kind='comic') {
    const text=String(value??'');
    if(!text.trim())throw new Error('Итоговый промпт пуст.');
    const {actors,textMarks}=promptMarks(text);
    const firstActor=actors[0]??-1;
    if(textMarks.length>1)throw new Error('В промпте несколько блоков Text:. Нужен ровно один, в самом конце после персонажей.');
    const textAt=textMarks[0]??-1;
    if(textAt>=0&&firstActor>=0&&textAt<actors.at(-1))
        throw new Error('Блок Text: расположен ДО описаний персонажей. Перемести его в самый конец после последней секции | персонажа.');
    if(textAt>=0&&!text.slice(textAt+5).trim())
        throw new Error('Блок Text: пуст. Убери метку или добавь текст для печати.');
    // Speech bubble descriptions belong to BASE, before the first character separator.
    // Restrict matching to real structural labels instead of ordinary prose.
    const bubbles=[...text.matchAll(/(?:^|[;\s])Speech bubble\s+\d+\s*:/giu)].map(m=>m.index+(m[0].startsWith('Speech')?0:1));
    if(firstActor>=0&&bubbles.some(at=>at>firstActor&&(textAt<0||at<textAt)))
        throw new Error('Speech bubble N находится ПОСЛЕ секции персонажа. Все описания пузырей должны стоять в BASE перед первым | персонажа.');
    if(textAt>=0&&bubbles.some(at=>at>textAt))
        throw new Error('Speech bubble N оказался внутри Text:. В Text: должны быть только печатные слова.');
    return text;
}

/** Final image prompt normalization and consistent comic lettering. */
export function normalizeImagePrompt(value,{parseLettering=true}={}) {
    const text = String(value || '');
    let description = '', quoted = false, escaped = false, textAt = -1;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (escaped) { description += c; escaped = false; continue; }
        if (c === '\\') { description += c; escaped = true; continue; }
        if (c === '"') { quoted = !quoted; description += c; continue; }
        if (parseLettering && !quoted && text.startsWith('Text:', i) && (i === 0 || /[\s;.]/.test(text[i - 1]))) { textAt = i; break; }
        if (c === '|' && (quoted || !/^[ \t]*(?:girl|boy|cat|dog|other)\b/.test(text.slice(i + 1)))) description += '—';
        else description += c;
    }
    if (textAt < 0) return description;
    const unwrap = s => s.replace(/^\(\s*("[\s\S]*")\s*\)$/, '$1');
    const fragments = s => s.split(/\r?\n[ \t]*\r?\n/).map(x => unwrap(x.trim()));
    let annotation = unwrap(fragments(text.slice(textAt + 5).trim()).join('\n\n'));
    annotation = fragments(annotation).map(part => {
        let s = part;
        for (const [left, right] of [['"', '"'], ['«', '»'], ['“', '”']])
            if (s.startsWith(left) && s.endsWith(right) && s.length >= 2) {
                s = s.slice(left.length, -right.length);
                break;
            }
        return s.replace(/\|/g, '—');
    }).join('\n\n');
    return description.trimEnd() + '\n\nText: ' + annotation;
}

const countWords = text => (String(text || '').trim().match(/\S+/gu) || []).length;
const textEnd = /\r?\n\s*\r?\nText:\s*/gu;

function wholeShortPhrase(value, limit) {
    const text = String(value || '').trim();
    if (!text) return '';
    const hasDanglingTail = /[.!?…][\s»”"]+[\p{L}\p{N}]/u.test(text) && !/[.!?…][»”"]?$/.test(text);
    if (countWords(text) <= limit && !hasDanglingTail) return text;
    // Only complete sentences actually returned by the director are eligible.
    // Never cut a phrase at word N and create "Это значит, что" fragments.
    const sentences = text.match(/[^.!?…]+[.!?…]+(?:[»”"])?/gu) || [];
    for (const part of sentences) {
        const candidate = part.trim();
        if (candidate && countWords(candidate) <= limit) return candidate;
    }
    return '';
}

function parseBubbles(base) {
    const marker = /(?:^|;\s*)Speech bubble\s+\d+\s*:/giu;
    const pos = base.search(marker);
    if (pos < 0) return null;
    const prefix = base.slice(0, pos).replace(/\s*;\s*$/, '').trimEnd();
    const entries = [];
    const raw = base.slice(pos);
    const pattern = /Speech bubble\s+\d+\s*:\s*([\s\S]*?)(?=(?:;\s*Speech bubble\s+\d+\s*:)|$)/giu;
    for (const item of raw.matchAll(pattern)) {
        const body = item[1].trim().replace(/;\s*$/, '');
        const speech = body.match(/^(.*?)\bsaying\s+"((?:\\.|[^"\\])*)"\s*$/iu);
        if (!speech) continue;
        entries.push({ description: speech[1].trim().replace(/[;,\s]+$/, ''), words: speech[2].replace(/\\"/g, '"') });
    }
    return { prefix, entries };
}

/**
 * Keep selected bubble text and the terminal Text: exactly in sync.
 * Limits are ceilings, not quotas; drop long un-splittable lines instead of truncating.
 * No new LLM request and no rewriting of the original words.
 */
export function limitComicDialogue(prompt, kind, settings) {
    if (kind !== 'comic' && kind !== 'story_page') return String(prompt || '');
    const dialogue = settings?.dialogue || settings || {};
    const maxLines = kind === 'comic' ? dialogue.comicLines : dialogue.storyLines;
    const maxWords = kind === 'comic' ? dialogue.comicWords : dialogue.storyWords;
    if (!Number.isInteger(maxLines) || !Number.isInteger(maxWords)) return String(prompt || '');

    const full = String(prompt || '');
    const last = [...full.matchAll(textEnd)].at(-1);
    const visual = last ? full.slice(0, last.index) : full;
    const tail = last ? full.slice(last.index + last[0].length) : '';
    const firstCharacter = visual.search(/\s\|\s*(?:girl|boy|cat|dog|other)\s*,/iu);
    const base = firstCharacter < 0 ? visual : visual.slice(0, firstCharacter);
    const actors = firstCharacter < 0 ? '' : visual.slice(firstCharacter);
    const parsed = parseBubbles(base);
    const foundMarkers = [...base.matchAll(/Speech bubble\s+\d+\s*:/giu)].length;
    if (!foundMarkers) return full; // Object lettering is not spoken dialogue.
    if (!parsed || parsed.entries.length !== foundMarkers ||
        /Speech bubble\s+\d+\s*:/iu.test(actors) || !last) {
        console.warn('[SP Imagen] Dialogue limits skipped: bubble format or location is ambiguous. Review Text:.');
        return full;
    }
    const bubbles = parsed.entries, replacements = [];
    for (let index = 0; index < bubbles.length; index++) {
        const b = bubbles[index];
        const shortened = wholeShortPhrase(b.words, maxWords);
        if (maxLines > 0 && !shortened) {
            console.warn('[SP Imagen] Dialogue limits skipped: a line cannot be shortened without changing the words.');
            return full;
        }
        replacements.push(index < maxLines ? shortened : null);
    }
    if (replacements.every((words, i) => words === bubbles[i].words)) return full;

    // Preserve other printed text fragments verbatim, in their original positions.
    // If bubble-to-Text matching is ambiguous, never delete anything.
    const fragments = tail.split(/\r?\n\s*\r?\n/u).map(s => s.trim()).filter(Boolean);
    const values = bubbles.map(x => x.words.trim());
    const frequencies = new Map(), expected = new Map();
    for (const line of fragments) frequencies.set(line, (frequencies.get(line) || 0) + 1);
    for (const line of values) expected.set(line, (expected.get(line) || 0) + 1);
    if (values.some(line => frequencies.get(line) !== expected.get(line))) {
        console.warn('[SP Imagen] Dialogue limits skipped: Text: fragments cannot be matched unambiguously.');
        return full;
    }
    let bubbleIndex = 0;
    const printed = [];
    for (const line of fragments) {
        if (bubbleIndex < bubbles.length && line === values[bubbleIndex]) {
            const replacementText = replacements[bubbleIndex++];
            if (replacementText) printed.push(replacementText);
        } else if (values.includes(line)) {
            console.warn('[SP Imagen] Dialogue limits skipped: speech bubble order is ambiguous.');
            return full;
        } else {
            printed.push(line);
        }
    }
    if (bubbleIndex !== bubbles.length) return full;
    let resultBase = parsed.prefix;
    const selected = bubbles.flatMap((b, index) => {
        const words = replacements[index];
        return words ? [{...b, words}] : [];
    });
    if (selected.length) {
        const serialized = selected.map((b, index) =>
            'Speech bubble ' + (index + 1) + ': ' +
            b.description.replace(/[;, \t]+$/u, '') + ', saying ' + JSON.stringify(b.words));
        resultBase += '; ' + serialized.join('; ');
    }
    const result = (resultBase + actors).trimEnd();
    return printed.length ? result + '\n\nText: ' + printed.join('\n\n') : result;
}
