// Drawings of make-up, manicures and hairstyles: what stands on the dressing table for as long as a thing has no miniature.
import { cosmeticOf, paintHead, shadeOf, shadesIn } from './wardrobe-paint.js';
import { remembered, word as anyWord } from './word-test.js';

// Drawings ---------------------------------------------------------------------
// Only constants and shades of our own table get into this markup. "out": the part that slides out when the thing is taken.

const THINGS = {
    own: '<g class="is-out"><path class="is-shade" d="M30 6l5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/><path class="is-light" d="M30 15v9"/></g><path class="is-metal" d="M11 46h38v6H11z"/><path class="is-case" d="M14 51h32v17a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z"/>',
    lips: '<g class="is-out"><path class="is-shade" d="M23 36V18l14-8v26z"/><path class="is-light" d="M26 20v14"/></g><path class="is-metal" d="M21 34h18v11H21z"/><path class="is-case" d="M18 44h24v25a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2z"/>',
    gloss: '<g class="is-out"><path class="is-case" d="M24 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v19H24z"/><path class="is-line" d="M30 26v14"/></g><path class="is-shade" d="M20 28h20v37a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6z"/><path class="is-light" d="M25 34v28"/>',
    liner: '<path class="is-stroke" d="M7 66q12-12 16-3 5 5 15-7"/><g class="is-out" transform="rotate(28 34 34)"><path class="is-case" d="M29 24h10v34a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z"/><path class="is-metal" d="M29 24h10l-2.500-8h-5z"/><path class="is-shade" d="m31.500 16 2.500-9 2.500 9z"/></g>',
    shadow: '<g class="is-out"><path class="is-case" d="M9 8h42a3 3 0 0 1 3 3v20H6V11a3 3 0 0 1 3-3z"/><path class="is-glass" d="M12 13h36v14H12z"/></g><path class="is-case" d="M6 33h48v33a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"/><path class="is-shade" d="M12 39h17v25H12z"/><path class="is-shade is-half" d="M32 39h16v11H32z"/><path class="is-shade is-pale" d="M32 53h16v11H32z"/>',
    lashes: '<g class="is-out"><path class="is-case" d="M25 5h10v18H25z"/><path class="is-line" d="M30 23v26"/><path class="is-bristle" d="M25 31h10M24.500 35h11M24.500 39h11M25 43h10M26 47h8"/></g><path class="is-case" d="M22 50h16v18a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z"/><path class="is-shade" d="M22 55h16v5H22z"/>',
    brows: '<path class="is-stroke" d="M8 62q14-13 36-6"/><g class="is-out" transform="rotate(-32 30 30)"><path class="is-case" d="M25.500 20h9v30h-9z"/><path class="is-shade" d="m25.500 20 4.500-10 4.500 10z"/><path class="is-bristle" d="M26 53h8M26 56h8M26 59h8"/><path class="is-line" d="M30 50v11"/></g>',
    cheeks: '<g class="is-out"><circle class="is-case" cx="30" cy="25" r="20"/><circle class="is-glass" cx="30" cy="25" r="15"/></g><circle class="is-case" cx="30" cy="50" r="21"/><circle class="is-shade" cx="30" cy="50" r="15.500"/><path class="is-light" d="M21 46q4-7 11-7"/>',
    gems: '<g class="is-shade is-out"><path d="m30 8 8 9-8 12-8-12z"/></g><path class="is-shade" d="m15 33 6 7-6 9-6-9zM45 33l6 7-6 9-6-9zM30 48l6 7-6 10-6-10z"/><path class="is-light" d="M26 17h8M12 40h6M42 40h6M27 55h6"/>',
    nails: '<g class="is-out"><path class="is-case" d="M24 6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v23H24z"/><path class="is-line" d="M30 29v17"/><path class="is-shade" d="M27.500 44h5l-1 9h-3z"/></g><path class="is-metal" d="M23 31h14v6H23z"/><path class="is-shade" d="M23 37h14c6 3 9 8 9 14v13a7 7 0 0 1-7 7H21a7 7 0 0 1-7-7V51c0-6 3-11 9-14z"/><path class="is-light" d="M20 50v13"/>',
    paint: '<path class="is-shade" d="M8 50q9-10 20-4t24-3v17q-12 9-23 3T8 66z"/><g class="is-out" transform="rotate(24 34 26)"><path class="is-case" d="M31 6h6v22h-6z"/><path class="is-metal" d="M30 28h8v5h-8z"/><path class="is-shade" d="M30 33h8q1 8-4 13-5-5-4-13z"/></g>',
};
THINGS.toes = THINGS.nails;
// A hairstyle hangs on a stand of a hairdresser, seen from behind. Nobody's face is drawn here either.
const NECK = '<path class="is-metal" d="M27 44h6v23h-6z"/><path class="is-case" d="M17 66h26q6 0 7 7H10q1-7 7-7z"/>', CAP = '<path class="is-shade is-half" d="M30 15c13 0 19 9 19 20 0 9-4 16-10 19H21c-6-3-10-10-10-19 0-11 6-20 19-20z"/>', COMBED = '<path class="is-light" d="M17 44q1-14 10-22M43 44q-1-14-10-22"/>';
Object.assign(THINGS, {
    bun: NECK + CAP + COMBED + '<g class="is-out"><circle class="is-shade" cx="30" cy="13" r="10.500"/><path class="is-light" d="M24 14q5-8 12-3M25 18q7 1 9-5"/></g>',
    tail: NECK + CAP + COMBED + '<g class="is-out"><path class="is-shade" d="M25 25c-7 12-8 27-3 44q8 5 16 0c5-17 4-32-3-44z"/><path class="is-light" d="M27 34q-4 15-1 30M33 34q4 15 1 30"/><path class="is-metal" d="M24 20h12v6H24z"/></g>',
    braid: NECK + CAP + COMBED + '<g class="is-out"><path class="is-shade" d="M30 21q11 3 10 11-2 6-10 7-8-1-10-7-1-8 10-11zM30 37q9 2 9 9-2 6-9 7-7-1-9-7 0-7 9-9zM30 51q7 2 7 7-2 5-7 6-5-1-7-6 0-5 7-7z"/><path class="is-light" d="m24 29 6 5 6-5M25 44l5 4 5-4"/><path class="is-metal" d="M26 62h8v4h-8z"/><path class="is-shade" d="m27 66-2 8h10l-2-8z"/></g>',
    loose: NECK + '<g class="is-out"><path class="is-shade" d="M30 12c14 0 20 10 20 22 0 13 4 20 3 32q-11 7-23 7T7 66c-1-12 3-19 3-32 0-12 6-22 20-22z"/><path class="is-light" d="M30 18v48M20 24q-4 20-4 40M40 24q4 20 4 40"/></g>',
    crop: NECK + '<g class="is-out"><path class="is-shade" d="M30 14c14 0 20 9 20 21 0 7-1 13-3 17q-17 6-34 0c-2-4-3-10-3-17 0-12 6-21 20-21z"/><path class="is-light" d="M30 20v31M20 25q-3 12-2 24M40 25q3 12 2 24"/></g>',
    bangs: NECK + '<path class="is-glass" d="M30 17c11 0 16 8 16 18 0 12-7 20-16 20s-16-8-16-20c0-10 5-18 16-18z"/><path class="is-shade" d="M30 10c14 0 21 10 21 24 0 9-1 15-4 20-2-4-1-12-3-20H16c-2 8-1 16-3 20-3-5-4-11-4-20 0-14 7-24 21-24z"/><g class="is-out"><path class="is-shade" d="M15 38c0-13 5-20 15-20s15 7 15 20q-15-7-30 0z"/><path class="is-light" d="M22 33q0-8 5-12M38 33q0-8-5-12M30 32V21"/></g>',
});

// The cut of a cosmetic -----------------------------------------------------------
// cosmeticOf() decides what replaces what on the face and is not touched here: these words change only the picture.

const word = source => anyWord(source, 'i');
const STICK = (cap, body) => '<g class="is-out">' + cap + '</g><path class="is-metal" d="M21 34h18v11H21z"/>' + body;
const SPARK = (x, y, r) => `<path class="is-spark" d="M${x} ${y - r}l${r * .28} ${r * .72} ${r * .72} ${r * .28}-${r * .72} ${r * .28}-${r * .28} ${r * .72}-${r * .28}-${r * .72}-${r * .72}-${r * .28} ${r * .72}-${r * .28}z"/>`;
/** Little drawings around 0 0, about 11 across: on the nails and on the face. */
const MOTIFS = {
    heart: '<path d="M0 5.500C-8-.5-5.500-6-2.500-5.500-.8-5.300 0-3.500 0-3.500S.8-5.300 2.500-5.500C5.500-6 8-.5 0 5.500z"/>',
    star: '<path d="M0-6 1.700-1.900 6-1.600 2.700 1.200 3.800 5.400 0 3.100-3.800 5.400-2.700 1.200-6-1.600-1.700-1.900z"/>',
    flower: [0, 72, 144, 216, 288].map(turn => `<ellipse cx="0" cy="-3.600" rx="2.200" ry="2.900" transform="rotate(${turn})"/>`).join('') + '<circle r="1.700" style="fill:#f0c64a"/>',
    butterfly: '<path d="M0 0C-3-6-8-5-6.500-1-6 1-3 1 0 0-4 1-5 5-2.500 5-1 5 0 2 0 0c0 2 1 5 2.500 5C5 5 4 1 0 0 3 1 6 1 6.500-1 8-5 3-6 0 0z"/>',
    bow: '<path d="M0-1C-3-5-7-5-7-2v4c0 3 4 3 7-1 3 4 7 4 7 1v-4c0-3-4-3-7 1zM-1 1l-3 6M1 1l3 6"/>',
    snow: '<path class="is-thin" d="M0-6V6M-5.200-3 5.200 3M-5.200 3 5.200-3M-2-5 0-3.200 2-5M-2 5 0 3.200 2 5"/>',
    moon: '<path d="M2-5.500A5.800 5.800 0 1 0 5 3.500 5 5 0 0 1 2-5.500z"/>',
    cherry: '<path class="is-thin" d="M-2.500 2C-2-2 1-5 4-6 3-3 3 0 3 2"/><circle cx="-2.800" cy="3.600" r="2.600"/><circle cx="3.200" cy="3.600" r="2.600"/>',
    drop: '<path d="M0-6C3-1.500 4.200.4 4.200 2.200a4.200 4.200 0 0 1-8.400 0C-4.200.4-3-1.500 0-6z"/>',
    flame: '<path d="M0-7C1-3 5-1 4.500 3 4 6 2 7 0 7s-4-1-4.500-4C-5 0-3-1-2.500-3-1-2-1-1-1 0 1-2 1-5 0-7z"/>',
    leaf: '<path d="M0-6C5-3 5 3 0 6-5 3-5-3 0-6z"/><path class="is-thin" d="M0-4V8"/>',
    cross: '<path d="M-1.300-6h2.600v3.500H5v2.600H1.300V6h-2.600V.1H-5v-2.600h3.700z"/>',
    gem: '<path d="M-3-4h6l3 3.300L0 6l-6-6.700z"/><path class="is-facet" d="M-6-.7H6M-2-.7 0 6 2-.7 0-4z"/>',
    pearl: '<circle r="3.600"/><circle cx="-1.200" cy="-1.200" r="1" style="fill:#fff"/>',
};
const FIGURES = [
    ['butterfly', 'бабоч|butterfl'], ['bow', 'бант|bows?(?!\\p{L})|ribbon'], ['snow', 'снеж|сн[её]жин|snow'], ['cherry', 'вишенк|вишн(?:и|ями)(?!\\p{L})|cherries|cherry (?:print|art|design)'], ['drop', 'капл|капель|слез|слёз|drops?(?!\\p{L})|droplet|tears?(?!\\p{L})|teardrop'],
    ['flame', 'плам|огон|огн|flames?|fire(?!\\p{L})'], ['moon', 'лун(?:а|ы|ой|у|ам)(?!\\p{L})|полумес|(?<!half[- ])moon|crescent'], ['star', 'зв[её]зд|stars?(?!\\p{L})|starry'], ['heart', 'серд|hearts?(?!\\p{L})'],
    ['flower', 'цвет(?:ы|ок|ами)(?!\\p{L})|цветоч|ромаш|розочк|роз(?:ы|ами)(?!\\p{L})|сакур|flower|floral|dais(?:y|ies)|blossom|sakura|roses(?!\\p{L})'], ['leaf', 'лист(?:ь|оч|ик)|(?<!(?:gold|silver|copper) )leaf|leaves|botanical'], ['cross', 'крест|cross(?:es)?(?!\\p{L})'],
].map(([name, source]) => [name, word(source)]);
const MARKS = ['star', 'heart', 'flower', 'butterfly', 'moon', 'drop', 'flame', 'snow', 'cross', 'leaf', 'cherry', 'bow'];

/** Drawings of the cuts. .is-two and .is-three: the second and the third colour of the description. */
const CUTS = {
    liquidlips: '<g class="is-out"><path class="is-case" d="M24 4h12v26H24z"/><path class="is-line" d="M30 30v12"/><path class="is-shade" d="M27.500 40h5l1.500 9-3 4h-2l-2-4z"/></g><path class="is-metal" d="M22 30h16v5H22z"/><path class="is-shade" d="M21 35h18v32a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4z"/><path class="is-light" d="M26 41v22"/>',
    lipliner: '<path class="is-swatch" d="M6 60c6-9 14-12 18-8 4-4 12-1 18 8-9 11-27 11-36 0zM6 60q18 5 36 0"/><g class="is-out" transform="rotate(34 38 26)"><path class="is-shade" d="M33 18h10v36H33z"/><path class="is-metal" d="M33 48h10v6H33z"/><path class="is-wood" d="M33 18h10l-3.500-9h-3z"/><path class="is-shade" d="m36.500 9 1.500-5 1.500 5z"/><path class="is-light" d="M36 23v20"/></g>',
    balm: '<g class="is-out"><ellipse class="is-metal" cx="30" cy="25" rx="21" ry="9"/><path class="is-light" d="M17 23q6-5 14-5"/></g><path class="is-case" d="M9 48v13c0 5 9 9 21 9s21-4 21-9V48z"/><ellipse class="is-metal" cx="30" cy="48" rx="21" ry="9"/><ellipse class="is-shade" cx="30" cy="48" rx="17" ry="6.500"/><path class="is-light" d="M20 48q5-4 11-3"/>',
    kohl: '<path class="is-smudge" d="M6 64q12-13 25-9t22-5"/><path class="is-stroke is-soft" d="M8 63q12-10 24-6t18-4"/><g class="is-out" transform="rotate(30 32 30)"><path class="is-shade" d="M27 18h10v36H27z"/><path class="is-metal" d="M27 46h10v5H27z"/><path class="is-wood" d="M27 18h10l-3.500-9h-3z"/><path class="is-shade" d="m30.500 9 1.500-4 1.500 4z"/><path class="is-light" d="M30 23v18"/></g>',
    graphic: '<path class="is-stroke is-slim" d="M6 56q16-16 30-8l18-16M10 68q18-8 28-2l14-10"/><circle class="is-shade" cx="46" cy="66" r="2.200"/><circle class="is-shade" cx="53" cy="63" r="1.700"/><g class="is-out" transform="rotate(-30 24 24)"><path class="is-case" d="M20 14h8v30h-8z"/><path class="is-metal" d="M20 14h8l-2-7h-4z"/><path class="is-shade" d="m22 7 2-6 2 6z"/></g>',
    duo: '<g class="is-out"><path class="is-case" d="M10 10h40a4 4 0 0 1 4 4v18H6V14a4 4 0 0 1 4-4z"/><path class="is-glass" d="M12 15h36v13H12z"/></g><path class="is-case" d="M6 34h48v30a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"/><path class="is-shade" d="M11 39h18v24H11z"/><path class="is-two" d="M31 39h18v24H31z"/><path class="is-light" d="M14 43l8-1M34 43l8-1"/>',
    trio: '<g class="is-out"><path class="is-case" d="M9 8h42a3 3 0 0 1 3 3v20H6V11a3 3 0 0 1 3-3z"/><path class="is-glass" d="M12 13h36v14H12z"/></g><path class="is-case" d="M6 33h48v33a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"/><path class="is-shade" d="M11 38h12v27H11z"/><path class="is-two" d="M24.500 38h11v27h-11z"/><path class="is-three" d="M37 38h12v27H37z"/><path class="is-light" d="M13.500 42h6M27 42h5M40 42h6"/>',
    smoky: '<path class="is-smudge" d="M4 60Q18 38 34 44t22-6Q48 66 30 68T4 60z"/><path class="is-shade is-half" d="M10 60q12-14 24-10t16-6Q42 62 28 63t-18-3z"/><g class="is-out" transform="rotate(26 34 26)"><path class="is-case" d="M31 2h6v26h-6z"/><path class="is-metal" d="M29.500 27h9v7h-9z"/><path class="is-shade" d="M29 34h10q3 8-1 14-4 3-8 0-4-6-1-14z"/></g>',
    shadowstick: '<path class="is-swatch is-fat" d="M8 62q12-12 24-7t20-7"/>' + '<g class="is-out" transform="rotate(26 32 28)"><path class="is-case" d="M25 24h14v34a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z"/><path class="is-metal" d="M25 20h14v7H25z"/><path class="is-shade" d="M27 20V9q5-7 10 0v11z"/><path class="is-light" d="M30 10v8"/></g>',
    falselashes: '<path class="is-case" d="M7 14h46a4 4 0 0 1 4 4v42a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z"/><path class="is-tray" d="M8 19h44v40H8z"/><g class="is-out"><path class="is-lash" d="M11 32q19 10 38 0M13 33l-3-7M18 35l-2-9M23.500 36.500l-1-10M30 37V26M36.500 36.500l1-10M42 35l2-9M47 33l3-7"/></g><path class="is-lash" d="M11 51q19 10 38 0M13 52l-3-7M18 54l-2-9M23.500 55.500l-1-10M30 56V45M36.500 55.500l1-10M42 54l2-9M47 52l3-7"/>',
    browgel: '<path class="is-swatch" d="M6 66q14-13 34-7"/><g class="is-out"><path class="is-case" d="M35 4h12v18H35z"/><path class="is-line" d="M41 22v24"/><path class="is-bristle" d="M37 30h8M36.500 34h9M36.500 38h9M37 42h8M38 46h6"/></g><path class="is-metal" d="M13 26h12v5H13z"/><path class="is-glassy" d="M11 31h16v21a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4z"/><path class="is-shade is-half" d="M13 39h12v12a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z"/>',
    bronzer: '<g class="is-out"><circle class="is-case" cx="30" cy="25" r="20"/><circle class="is-glass" cx="30" cy="25" r="15"/></g><circle class="is-metal" cx="30" cy="50" r="21"/><circle class="is-shade" cx="30" cy="50" r="17"/><path class="is-emboss" d="M30 44a6 6 0 1 0 .01 0M30 36v4M30 60v4M16 50h4M40 50h4M20 40l3 3M37 57l3 3M40 40l-3 3M23 57l-3 3"/>',
    highlighter: '<g class="is-out"><circle class="is-case" cx="30" cy="25" r="20"/><circle class="is-glass" cx="30" cy="25" r="15"/></g><circle class="is-case" cx="30" cy="50" r="21"/><path class="is-shade" d="M30 65C20 60 14 53 15 46q3-5 6-3 1-6 5-4 1-5 4-4 3-1 4 4 4-2 5 4 3-2 6 3c1 7-5 14-15 19z"/><path class="is-emboss" d="M30 63V38M28.500 62 21 43M31.500 62 39 43M27 61 16 48M33 61l11-13"/>' + SPARK(47, 36, 7) + SPARK(13, 63, 5),
    contour: '<g class="is-out" transform="rotate(-24 24 26)"><path class="is-case" d="M17 26h15v28a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z"/><path class="is-metal" d="M17 21h15v7H17z"/><path class="is-shade" d="M19 21V9l11-4v16z"/><path class="is-light" d="M22 10v9"/></g><path class="is-swatch is-fat" d="M27 67q14-1 26-17"/><path class="is-pale-swatch" d="M40 70q8-4 14-10"/>',
    foundation: '<g class="is-out"><path class="is-case" d="M22 4h16v9H22z"/><path class="is-metal" d="M26 13h8v6h-8z"/></g><path class="is-metal" d="M20 19h20v7H20z"/><path class="is-glassy" d="M15 26h30v41a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4z"/><path class="is-shade" d="M18 31h24v34a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3z"/><path class="is-light" d="M23 36v26"/>',
    concealer: '<g class="is-out"><path class="is-case" d="M31 4h12v24H31z"/><path class="is-line" d="M37 28v14"/><path class="is-shade" d="M34.500 40h5l1 9-3.500 4-3.500-4z"/></g><path class="is-metal" d="M12 28h13v5H12z"/><path class="is-shade" d="M11 33h15v33a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4z"/><path class="is-light" d="M15.500 38v24"/>',
    powder: '<g class="is-out"><circle class="is-puff" cx="30" cy="24" r="17"/><path class="is-ribbon" d="M14 21q16 7 32 0v6q-16 7-32 0z"/></g><path class="is-case" d="M8 48v12c0 6 10 10 22 10s22-4 22-10V48z"/><ellipse class="is-metal" cx="30" cy="48" rx="22" ry="9"/><ellipse class="is-shade" cx="30" cy="47.500" rx="18" ry="6.500"/>',
    dropblush: '<g class="is-out"><path class="is-case" d="M24 3h12v15H24z"/><path class="is-metal" d="M22 18h16v6H22z"/><path class="is-line" d="M30 24v18"/></g><path class="is-shade" d="M22 27h16c6 3 8 8 8 14v25a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V41c0-6 2-11 8-14z"/><path class="is-light" d="M20 44v20"/><path class="is-label" d="M25 47h16v12H25z"/>',
    glitter: '<path class="is-glassy" d="M13 36h34v28a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6z"/><path class="is-shade" d="M16 47q7-5 14 0t14 0v16a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5z"/><path class="is-dust" d="M21 54h.01M27 60h.01M33 53h.01M39 59h.01M24 64h.01M36 64h.01M40 52h.01M30 57h.01"/><g class="is-out"><path class="is-metal" d="M11 28h38v9H11z"/></g>' + SPARK(18, 15, 8) + SPARK(39, 11, 9) + SPARK(30, 21, 5),
    pearls: [[17, 18, 6], [40, 14, 8], [29, 33, 10], [47, 38, 6], [14, 45, 8], [36, 57, 9], [19, 65, 5]].map(([x, y, r]) => `<circle class="is-shade" cx="${x}" cy="${y}" r="${r}"/><circle class="is-shine" cx="${x - r * .32}" cy="${y - r * .32}" r="${r * .26}"/>`).join(''),
    freckles: '<path class="is-skin" d="M8 24q22-16 44 0c4 14 2 28-6 38q-16 10-32 0C6 52 4 38 8 24z"/><path class="is-bridge" d="M27 22q-2 14-3 22 6 5 12 0-1-8-3-22"/><path class="is-freckle" d="M14 36h.01M18 41h.01M20 34h.01M15 46h.01M23 30h.01M30 34h.01M29 40h.01M37 30h.01M40 35h.01M45 37h.01M41 42h.01M46 46h.01M38 47h.01M21 48h.01M31 28h.01"/>',
    mole: '<path class="is-skin" d="M8 24q22-16 44 0c4 14 2 28-6 38q-16 10-32 0C6 52 4 38 8 24z"/><path class="is-lips" d="M18 52c4-6 8-7 12-4 4-3 8-2 12 4-7 7-17 7-24 0z"/><path class="is-lipline" d="M18 52q12 3 24 0"/><circle class="is-shade" cx="43" cy="42" r="2.800"/>',
    lens: '<g class="is-out"><path class="is-glassy" d="M30 6a21 21 0 1 0 .01 0"/><circle class="is-shade" cx="30" cy="27" r="14.500"/><path class="is-iris" d="M30 13.500v7M30 33.500v7M16.500 27h7M36.500 27h7M20.500 17.500l5 5M34.500 31.500l5 5M39.500 17.500l-5 5M25.500 31.500l-5 5"/><circle class="is-pupil" cx="30" cy="27" r="6"/><circle class="is-shine" cx="25" cy="21" r="2.600"/></g><path class="is-case" d="M5 62a11 9 0 0 1 22 0v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM33 62a11 9 0 0 1 22 0v5a4 4 0 0 1-4 4H37a4 4 0 0 1-4-4z"/><path class="is-metal" d="M26 63h8v5h-8z"/>',
    spray: '<g class="is-out"><path class="is-dust is-mist" d="M10 12h.01M4 17h.01M11 20h.01M5 25h.01M16 16h.01"/></g><path class="is-case" d="M25 8h14v13H25z"/><path class="is-metal" d="M22 11h4v4h-4zM22 21h20v6H22z"/><path class="is-shade" d="M19 27h26v40a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z"/><path class="is-label" d="M24 42h16v15H24z"/><path class="is-light" d="M24 32v6"/>',
    jar: '<g class="is-out"><path class="is-metal" d="M10 22h40v13H10z"/><path class="is-light" d="M15 26v5"/></g><path class="is-glassy" d="M8 38h44v24a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z"/><path class="is-shade" d="M12 42h36v19a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z"/><path class="is-label" d="M20 48h20v11H20z"/>',
    patches: '<path class="is-shade" d="M8 26C20 14 44 14 54 30c2 8-6 12-12 8-8-6-18-6-26-2C8 40 4 32 8 26zM52 54C40 66 16 66 6 50c-2-8 6-12 12-8 8 6 18 6 26 2 8-4 12 4 8 10z"/><path class="is-light" d="M14 26q12-8 26-1M20 57q12 2 22-4"/>',
    blood: '<path class="is-shade" d="M12 10q18 7 36 0c3 8 1 14 0 20-1 5-5 5-6 0-1 8 0 22-4 24-5 0-4-12-5-18-1 14 1 30-4 32-5 0-3-20-5-32-2 6-1 12-5 12-4-1-3-12-4-18-2 3-5 1-5-4 0-6 0-10 2-16z"/><path class="is-light" d="M18 17v10M30 20v28"/>',
    warpaint: '<path class="is-skin" d="M8 24q22-16 44 0c4 14 2 28-6 38q-16 10-32 0C6 52 4 38 8 24z"/><path class="is-bridge" d="M27 24q-2 14-3 22 6 5 12 0-1-8-3-22"/><path class="is-swatch" d="M11 34l11 3M11 43l11 1M12 52l10-1M49 34l-11 3M49 43l-11 1M48 52l-10-1"/>',
    tattoo: '<path class="is-skin" d="M10 10h40q4 0 4 4v48q0 4-4 4H10q-4 0-4-4V14q0-4 4-4z"/><path class="is-stroke is-slim" d="M30 60C18 52 20 40 30 38s14-10 6-15-16 2-11 8"/><path class="is-shade" d="M21 45q-9 1-12-7 9-2 12 7zM36 37q4-8 13-6-3 9-13 6zM27 57q-9 4-14-3 7-6 14 3zM34 59q5-7 13-3-5 8-13 3z"/>',
};
const PICKS = Object.fromEntries(Object.entries({
    lips: { liquidlips: 'жидк\\p{L}* (?:\\p{L}+ ){0,2}помад|тинт|liquid (?:\\p{L}+ ){0,2}lip|lip (?:stain|cream|tint)', lips: 'помад|lipstick', lipliner: 'карандаш|контур|lip ?liner', balm: 'бальзам|гигиен|balm' },
    gloss: { balm: 'бальзам|balm', liquidlips: 'тинт|tint' },
    liner: { graphic: 'график|геометр|двойн|graphic|double|floating|geometric', kohl: 'карандаш|кайал|каял|растуш|смоки|дымч|kohl|pencil|smudg|smok' },
    shadow: { glitter: 'рассыпч|пигмент|loose|pigment|pressed glitter', smoky: 'смоки|дымч|растуш|smok|smudg', shadowstick: 'кремов|жидк|стик|карандаш|cream|liquid|stick|metal' },
    lashes: { lashes: 'туш(?:ь|ью|и)(?!\\p{L})|mascara', falselashes: 'накладн|пучк|наращ|ресниц|false|fake|faux|strip|cluster|extension|(?:eye ?)?lashes' },
    brows: { browgel: 'гел[ья]|мыл|ламинир|фиксир|прич[её]с|gel|soap|laminat|brushed|fluffy' },
    cheeks: { dropblush: '(?:жидк|кремов)\\p{L}* (?:\\p{L}+ ){0,2}(?:румян|хайлайт)|(?:liquid|cream|gel) (?:\\p{L}+ ){0,2}(?:blush|rouge)', cheeks: 'румян|blush|rouge', concealer: 'консилер|корректор|concealer|corrector', foundation: 'тональ|тон(?:ик|)(?!\\p{L})|кушон|foundation|skin tint|cushion|bb cream', powder: 'пудр|powder', highlighter: 'хайлайт|сияни|highlight|glow', contour: 'контур|скульпт|contour|sculpt', bronzer: 'бронзер|загар|bronzer|tan(?!\\p{L})' },
    gems: { glitter: 'бл[её]ст|глиттер|пайет|glitter|sequin|sparkle', pearls: 'жемчу|бусин|pearl|beads' },
    paint: { browgel: 'бров|(?:eye)?brows?(?!\\p{L})', freckles: 'веснуш|freckle', mole: 'родинк|мушк|beauty (?:mark|spot)|mole(?!\\p{L})|birthmark', lens: 'линз|радужк|lens|iris', spray: 'спрей|фиксатор|праймер|spray|primer|mist', concealer: 'консилер|корректор|concealer', foundation: 'тональн|foundation', powder: 'пудр|powder', patches: 'патч|patch', blood: 'кров|blood', tattoo: 'тату|узор|хн(?:а|ы|ой)(?!\\p{L})|tattoo|henna|ornament|swirl', pearls: 'жемчу|pearl', glitter: 'бл[её]ст|глиттер|glitter|sparkle', warpaint: 'полос|боев|лини|stripe|war ?paint|tribal|lines?(?!\\p{L})', jar: 'крем(?!\\p{L}*в)|маск|cream|moistur|mask' },
}).map(([kind, cuts]) => [kind, Object.entries(cuts).map(([name, source]) => [name, word(source)])]));

// The nails -------------------------------------------------------------------------
// Two false nails side by side, as the artist draws them for the table. The form, the length and the design are read from the words.

const FORMS = [
    ['squoval', 'сквовал|мягк\\p{L}* квадрат|(?:rounded|soft|short round) square|squoval'], ['coffin', 'балерин|гроб|coffin|ballerina'], ['almond', 'миндал|almond'], ['slant', 'скош|диагональн\\p{L}* (?:форм|край|срез)|slant|lipstick shape'], ['stiletto', 'стилет|остр|когт|пик(?:и|ами)(?!\\p{L})|stiletto|pointed|point(?!\\p{L})|claw|talon|sharp'],
    ['square', 'квадрат|square'], ['oval', 'овал|oval'], ['round', 'кругл|закругл|round'],
].map(([name, source]) => [name, word(source)]);
const LONG = [[66, 'очень длинн|экстра|сверхдлин|(?:extra|very|super|ultra|extremely)[- ]long|xxl'], [57, 'длинн|long(?!\\p{L})'], [44, 'средн|medium|mid-length'], [31, 'коротк|short']].map(([size, source]) => [size, word(source)]);
const FORM_LONG = { squoval: 42, square: 44, oval: 45, round: 38, almond: 51, coffin: 53, slant: 52, stiletto: 59 };
const DESIGNS = [
    ['ombre', 'омбре|градиент|растяж|деграде|ombr|gradient|fad(?:e|ing)|baby ?boomer'], ['aura', 'аур(?:а|ы|ой)(?!\\p{L})|aura'], ['marble', 'мрамор|marble'], ['cateye', 'кошач\\p{L}* глаз|магнит|cat[- ]?eye|magnetic|velvet'], ['chrome', 'хром|зеркал|втирк|металли|chrome|mirror|metallic'],
    ['holo', 'голограф|радуж|rainbow|перламутр|опал|русал|holo|iridescent|opal|pearlescent|mermaid|aurora'], ['foil', 'фольг|потал|foil|gold leaf|silver leaf|flakes?(?!\\p{L})'], ['leopard', 'леопард|анималист|зверин|leopard|cheetah|animal|cow print|tortoise|черепах'], ['check', 'клет|шахмат|check|plaid|tartan|gingham'],
    ['stripes', 'полос|лини(?:и|я|ями)(?!\\p{L})|геометр|stripe|lines?(?!\\p{L})|geometric'], ['dots', 'горош|точк|polka|dots?(?!\\p{L})'], ['swirl', 'волн|завит|swirl|wave|wavy|squiggle'], ['web', 'паутин|web(?!\\p{L})|cobweb|spider'], ['french', 'френч|французск|french|(?:white|black|red|pink|blue|gold(?:en)?|silver|green|colou?red) tips'],
    ['halfmoon', 'лунн\\p{L}* маник|half[- ]?moon|lunula'], ['glitter', 'бл[её]ст(?:к|оч)|глит+ер|шим+ер|glitter|shimmer|sparkl|sequin'], ['pearl', 'жемчужин|бусин|pearls(?!\\p{L})|beads'], ['gem', 'страз|камн|камеш|кристал|rhinestone|gems?(?!\\p{L})|crystals?|stones?(?!\\p{L})|jewel|diamond'],
].map(([name, source]) => [name, word(source)]);
const MATTE = word('мат(?:ов|т|ир)|matte|matt(?!\\p{L})'), CLEAR = word('прозрач|желе|стекл|clear(?! (?:top|gloss|coat))|transparent|jelly|glass|sheer|translucent'), BOTTLE = word('лак(?:а|у|ом|и)?(?!\\p{L})|(?:nail )?(?:polish|lacquer|varnish)(?!\\p{L})');
/** The colour of a design when its own is not named. */
const TINT = { french: '#fbf7f3', halfmoon: '#fbf7f3', ombre: '#fbf3ee', aura: '#fff0f2', marble: '#8f8a93', foil: '#d9ab45', leopard: '#3a2a22', check: '#fbf7f3', stripes: '#e0b85a', dots: '#fbf7f3', swirl: '#fbf7f3', web: '#26232a', glitter: '#fff3cf', pearl: '#f6efe6', gem: '#d9ecff', star: '#e9c05c', heart: '#d23f5c', flower: '#fbf7f3', butterfly: '#79aee2', bow: '#f3b3c6', snow: '#ffffff', moon: '#ecd489', cherry: '#c0202f', drop: '#e4f2ff', flame: '#ee7a2e', leaf: '#4f8a5c', cross: '#c9ced8' };
const FRENCH = word('френч|французск|french'), WITH = word('(?:with|со?)(?!\\p{L})'), TIPS = word('кончик|tips?(?!\\p{L})');
const WHITE = '#efe8e0', NUDE = ['#c99a80', '#ead9d6', '#e2809f', '#f0a183', '#efe8e0'], BED = '#eec5bb';
/** "No glitter", «без страз»: what is not there is not drawn. */
const there = piece => [piece?.label, piece?.text].map(text => String(text || '').replace(/(?<!\p{L})(?:no|without|free of)\s+(?:any\s+)?[\p{L}-]+(?:\s+(?:or|and|nor)\s+[\p{L}-]+)?/giu, ' ').replace(/(?<!\p{L})без\s+[\p{L}-]+(?:\s+и\s+[\p{L}-]+)?/giu, ' ')).join(' ; ');
const found = (list, text) => list.find(([, test]) => test.test(text))?.[0] || '';
/** The colours of a thing in their order. The description knows better, the name helps when it is silent. */
const coloursOf = piece => { for (const words of [piece?.text, piece?.label]) { const all = [...new Set(shadesIn(words).map(one => one.colour))]; if (all.length) return all; } return []; };
const everywhere = remembered(test => new RegExp(test.source, 'gi'), test => test.source);
/** The colour said right before a word: "gold stars". */
const nearest = (test, text, shades = shadesIn(text)) => {
    for (const hit of text.matchAll(everywhere(test))) { const own = shades.filter(one => one.end <= hit.index && hit.index - one.end < 16 && !/[,;]|(?<!\p{L})(?:and|with|on|и|со?|на)(?!\p{L})/iu.test(text.slice(one.end, hit.index))).at(-1)?.colour; if (own) return own; }
    return '';
};
const luma = hex => [1, 3, 5].reduce((sum, at, i) => sum + parseInt(hex.slice(at, at + 2), 16) * [.3, .59, .11][i], 0);

/** What is to be drawn for a manicure: only names and colours of our own tables. */
export function nailLook(piece) {
    const text = there(piece), form = found(FORMS, text), toes = cosmeticOf(piece) === 'toes', designs = [...DESIGNS, ...FIGURES].filter(([, test]) => test.test(text));
    const shades = shadesIn(text); let shade = shadeOf(piece), tip = '';
    if (designs.some(([name]) => name === 'french')) {
        // "Black French nails": the black is at the tips. "Nude French nails": the nail itself is nude.
        const said = coloursOf(piece); tip = nearest(TIPS, text, shades);
        if (!tip) { const own = nearest(FRENCH, text, shades); if (own === WHITE || !NUDE.includes(own)) tip = own; }
        shade = said.find(colour => colour !== tip) || BED;
    }
    // "Almond nails with gold stars": the gold belongs to the stars, the nail itself has no colour of its own.
    else if (designs.some(([, test]) => nearest(test, text, shades) === shade) && ![piece?.text, piece?.label].some(words => shadesIn(words).some(one => !WITH.test(String(words).slice(0, one.at))))) shade = BED;
    const list = designs.map(([name, test]) => {
        const near = nearest(test, text, shades);
        const tint = name === 'french' ? tip || TINT.french : near && near !== shade ? near : TINT[name];
        return { name, tint: tint !== shade ? tint : luma(shade) > 150 ? '#4a4048' : '#fbf7f3' };
    });
    return { form: form || 'oval', long: found(LONG, text) || FORM_LONG[form] || 45, shade, designs: list, toes, matte: MATTE.test(text), clear: CLEAR.test(text), bottle: !toes && !form && !list.length && !found(LONG, text) && BOTTLE.test(text) };
}
/** A dark line is not seen on a dark window: a pale one is laid under it. */
const halo = inside => inside.replace(/<path class="(is-(?:swatch|stroke)[^"]*)"( d="[^"]*")\/>/g, '<path class="$1 is-halo"$2/>$&');
const n = value => Math.round(value * 100) / 100;
/** The outline of a nail that stands on its root: x is the middle, w the width. */
function outline(form, x, w, top, base) {
    const r = w / 2, h = base - top, L = x - r, R = x + r, foot = base - Math.min(8, h * .3), root = `Q${n(R)} ${n(base)} ${n(x)} ${n(base)}Q${n(L)} ${n(base)} ${n(L)} ${n(foot)}Z`;
    const side = (y, c1x, c1y, c2x) => `L${n(L)} ${n(y)}C${n(x - c1x)} ${n(c1y)} ${n(x - c2x)} ${n(top)} ${n(x)} ${n(top)}C${n(x + c2x)} ${n(top)} ${n(x + c1x)} ${n(c1y)} ${n(R)} ${n(y)}`;
    const flat = (at, half, k) => `L${n(L)} ${n(at)}L${n(x - half)} ${n(top + k)}Q${n(x - half)} ${n(top)} ${n(x - half + k)} ${n(top)}H${n(x + half - k)}Q${n(x + half)} ${n(top)} ${n(x + half)} ${n(top + k)}L${n(R)} ${n(at)}`;
    const tip = { square: () => flat(foot, r - .4, 1.6), squoval: () => flat(foot, r - .2, 5.5), coffin: () => flat(top + h * .55, r * .52, 1.4), round: () => side(top + r * .95, r, top + r * .35, r * .56), oval: () => side(top + r * 1.8, r, top + r * .7, r * .55), almond: () => side(top + h * .62, r, top + h * .28, r * .42), stiletto: () => side(top + h * .64, r * .86, top + h * .38, r * .05),
        slant: () => `L${n(L)} ${n(top + h * .3)}Q${n(L)} ${n(top + h * .23)} ${n(L + 3)} ${n(top + h * .19)}L${n(R - 3.5)} ${n(top + .8)}Q${n(R)} ${n(top - .6)} ${n(R)} ${n(top + 3.5)}` }[form]();
    return `M${n(L)} ${n(foot)}${tip}L${n(R)} ${n(foot)}${root}`;
}
/** One nail with its design. `odd`: the second nail, its little things sit in other places. */
function nail(id, look, x, w, top, base, odd, form = look.form, small = false) {
    const h = base - top, L = x - w / 2, d = outline(form, x, w, top, base), at = share => n(base - h * share), box = `x="${n(L)}" y="${n(top)}" width="${n(w)}" height="${n(h)}"`;
    const spots = (many, size) => Array.from({ length: many }, (_, i) => [n(L + w * ((i * .618 + (odd ? .31 : .12)) % 1)), n(top + h * (i + (odd ? .3 : .6)) / many), n(size * (.7 + (i * .43 % .6)))]);
    let defs = `<clipPath id="${id}c"><path d="${d}"/></clipPath>`, inside = '', over = '';
    const slope = (key, stops, turn = 'x1="0" y1="0" x2="0" y2="1"') => { defs += `<linearGradient id="${id}${key}" ${turn}>${stops.map(([share, colour, seen = 1]) => `<stop offset="${share}" stop-color="${colour}" stop-opacity="${seen}"/>`).join('')}</linearGradient>`; return `<rect ${box} fill="url(#${id}${key})"/>`; };
    const lines = (path, tint, width) => `<path d="${path}" fill="none" stroke="${tint}" stroke-width="${width}"/>`;
    const ART = {
        ombre: tint => slope('o', [[0, tint], [.22, tint, .95], [.72, tint, 0]]),
        aura: tint => { defs += `<radialGradient id="${id}a"><stop stop-color="${tint}"/><stop offset=".45" stop-color="${tint}" stop-opacity=".7"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient>`; return `<ellipse cx="${x}" cy="${at(.48)}" rx="${n(w * .52)}" ry="${n(h * .36)}" fill="url(#${id}a)"/>`; },
        marble: tint => lines(`M${n(L - 1)} ${at(.86)}q${n(w * .4)} ${n(h * .1)} ${n(w * .5)} ${n(h * .24)}t${n(w * .6)} ${n(h * .2)}M${n(L + w * .5)} ${at(.62)}q${n(-w * .1)} ${n(h * .16)} ${n(-w * .55)} ${n(h * .26)}`, tint, 1.3) + `<g opacity=".5">${lines(`M${n(L)} ${at(.72)}q${n(w * .5)} ${n(h * .04)} ${n(w)} ${n(-h * .1)}M${n(L + w * .3)} ${at(.1)}q${n(w * .3)} ${n(-h * .14)} ${n(w * .8)} ${n(-h * .12)}`, tint, 2.6)}</g>`,
        cateye: () => slope('e', [[.28, '#fff', 0], [.5, '#fff', .78], [.72, '#fff', 0]], 'x1="0" y1=".1" x2="1" y2=".9"'),
        chrome: () => slope('m', [[0, '#fff', .75], [.2, '#000', .3], [.36, '#fff', .85], [.52, '#000', .06], [.7, '#000', .42], [.86, '#fff', .5], [1, '#000', .25]], 'x1="0" y1="0" x2="1" y2=".35"'),
        holo: () => slope('h', [[0, '#ff9ed2', .62], [.25, '#ffe9a0', .6], [.5, '#9df0d0', .62], [.75, '#9cc6ff', .64], [1, '#d4a4ff', .62]], 'x1="0" y1="0" x2="1" y2="1"'),
        foil: tint => `<g fill="${tint}">${spots(6, 4.2).map(([a, b, s], i) => `<path d="M${n(a - s)} ${b}l${n(s * .7)} ${n(-s)} ${n(s)} ${n(s * .4)} ${n(s * .5)} ${n(s * .8)}-${n(s * 1.1)} ${n(s * (i % 2 ? .7 : 1.1))}z"/>`).join('')}</g>`,
        leopard: tint => `<g fill="none" stroke="${tint}" stroke-width="1.800">${spots(9, 2.6).map(([a, b, s], i) => `<path d="M${n(a - s)} ${b}a${s} ${s} 0 0 1 ${n(s * 1.7)} ${n(-s * .6)}M${n(a + s)} ${n(b + s * .5)}a${s} ${s} 0 0 1 ${n(-s * (i % 2 ? 1.2 : 1.7))} ${n(s * .4)}"/>`).join('')}</g>`,
        check: tint => `<g opacity=".72">${lines([0, 1, 2].map(i => `M${n(L + w * (.18 + i * .32))} ${top}V${base}`).join('') + Array.from({ length: Math.ceil(h / 9) }, (_, i) => `M${n(L)} ${n(top + 5 + i * 9)}h${w}`).join(''), tint, 2.6)}</g>`,
        stripes: tint => lines((odd ? [.3, .42, .8] : [.24, .6, .72]).map(share => `M${n(L - 1)} ${at(share)}l${n(w + 2)} ${n(-w * .55)}`).join(''), tint, 1.7),
        dots: tint => `<g fill="${tint}">${Array.from({ length: Math.ceil(h / 7) }, (_, row) => [.24, .76].map(share => `<circle cx="${n(L + w * (share + (row % 2 ? .26 : 0)))}" cy="${n(top + 4 + row * 7)}" r="1.700"/>`).join('')).join('')}</g>`,
        swirl: tint => lines(`M${n(L - 1)} ${at(.2)}c${n(w * .5)} ${n(-h * .2)} ${n(w * .5)} ${n(h * .1)} ${n(w + 2)} ${n(-h * .12)}M${n(L - 1)} ${at(.5)}c${n(w * .4)} ${n(-h * .24)} ${n(w * .6)} ${n(h * .14)} ${n(w + 2)} ${n(-h * .1)}M${n(L - 1)} ${at(.76)}c${n(w * .5)} ${n(-h * .16)} ${n(w * .5)} ${n(h * .1)} ${n(w + 2)} ${n(-h * .06)}`, tint, 2.8),
        web: tint => lines([.1, .5, .95, 1.5].map(share => `M${n(L)} ${top}L${n(L + w)} ${n(top + w * share)}`).join('') + `M${n(L)} ${n(top + w * 1.7)}L${n(L)} ${top}` + [.42, .74, 1.05].map(share => `M${n(L + w * share)} ${n(top - 1)}q${n(-w * .06)} ${n(w * share * .62)} ${n(-w * share)} ${n(w * share * 1.05)}`).join(''), tint, 1),
        french: tint => { const y = top + h * (form === 'stiletto' ? .42 : form === 'almond' || form === 'coffin' ? .36 : .28); return `<path d="M${n(L - 1)} ${n(top - 2)}H${n(L + w + 1)}V${n(y + 4)}Q${n(x)} ${n(y - 5)} ${n(L - 1)} ${n(y + 4)}Z" fill="${tint}"/>`; },
        halfmoon: tint => `<ellipse cx="${x}" cy="${n(base)}" rx="${n(w * .36)}" ry="${n(Math.min(10, h * .22))}" fill="${tint}"/>`,
        glitter: tint => `<g fill="${tint}">${spots(small ? 6 : 20, 1.15).map(([a, b, s]) => `<circle cx="${a}" cy="${b}" r="${s}"/>`).join('')}</g><g fill="#fff">${spots(small ? 2 : 6, 2.1).map(([a, b, s]) => `<path d="M${a} ${n(b - s * 1.5)}l${n(s * .4)} ${n(s * 1.1)} ${n(s * 1.1)} ${n(s * .4)}-${n(s * 1.1)} ${n(s * .4)}-${n(s * .4)} ${n(s * 1.1)}-${n(s * .4)}-${n(s * 1.1)}-${n(s * 1.1)}-${n(s * .4)} ${n(s * 1.1)}-${n(s * .4)}z"/>`).join('')}</g>`,
    };
    const things = [];
    for (const { name, tint } of look.designs) if (ART[name]) inside += ART[name](tint); else things.push([name, tint]);
    // Up to three little things in a column, so that none covers another.
    const rows = things.length > 1 ? [.26, .52, .76] : odd ? [.3, .66] : [.44, .78];
    if (!small || w > 14) (things.length > 1 ? things.slice(0, 3) : things.length ? [things[0], things[0]] : []).forEach(([name, tint], i) => {
        const size = (things.length > 1 ? .82 : i ? .6 : 1.08) * w / 25, shift = things.length > 1 ? 0 : (i ? 1 : -1) * w * (odd ? -.1 : .1);
        over += `<g class="is-motif" transform="translate(${n(x + shift)} ${at(rows[i] * (h < 36 ? .9 : 1))}) scale(${n(size * (h < 36 ? .85 : 1))})" fill="${tint}" stroke="${tint}">${MOTIFS[name]}</g>`;
    });
    const shine = look.matte ? '' : `<path d="M${n(L + w * .24)} ${n(base - h * .16)}V${n(top + h * .46)}" fill="none" stroke="#fff" stroke-opacity=".62" stroke-width="${n(w * .1)}"/>`;
    return `<defs>${defs}<linearGradient id="${id}v" x2="1" y2="0"><stop stop-color="#fff" stop-opacity="${look.matte ? .1 : .3}"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-opacity=".3"/></linearGradient></defs>`
        + (look.clear ? `<path d="${d}" fill="#fff" fill-opacity=".55"/>` : '') + `<path d="${d}" fill="${look.shade}"${look.clear ? ' fill-opacity=".6"' : ''}/><g clip-path="url(#${id}c)">${inside}<rect ${box} fill="url(#${id}v)"/>${shine}${over}</g><path class="is-edge" d="${d}"/>`;
}
const STAND = '<path class="is-metal" d="M4 70h52a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2z"/>';
let drawn = 0;
function nailsArt(look) {
    const id = 'spn-' + ++drawn + '-';
    if (look.bottle) return THINGS.nails;
    if (look.toes) {
        // Five nails in a row and a little bottle: a pedicure without feet.
        const form = ['square', 'squoval', 'coffin'].includes(look.form) ? 'squoval' : 'round';
        return `<g class="is-out" transform="translate(15 -1) scale(.5)">${THINGS.nails}</g>` + [[10.5, 18, 46, 71], [25.5, 10.5, 52, 70], [36.500, 9.5, 54, 68.5], [46.500, 8.5, 55.5, 67], [55.200, 7.5, 57, 65.5]].map(([x, w, top, base], i) => nail(id + i, look, x, w, top, base, i % 2 === 1, form, i > 0)).join('');
    }
    const long = Math.max(look.long, ['almond', 'coffin', 'slant', 'stiletto'].includes(look.form) ? 38 : 0);
    return STAND + nail(id + 1, look, 16, 25, 70 - long, 70, false) + `<g class="is-out">${nail(id + 2, look, 44, 25, 70 - long, 70, true)}</g>`;
}
/** A mark on the face in the form of its own figure: a star, a heart, a tear. */
const markArt = name => `<path class="is-swatch is-fat" d="M7 67q12-8 23-2t23-3"/><g class="is-out is-mark" transform="translate(30 30) scale(3.700)">${MOTIFS[name]}</g>`;

/** The name of the drawing of a thing, '' for a figure painted on the face. */
export function paintCut(piece) {
    const kind = cosmeticOf(piece), text = there(piece);
    for (const words of [paintHead(piece?.text), String(piece?.label || ''), text]) { const cut = (PICKS[kind] || []).find(([, test]) => test.test(words))?.[0]; if (cut) return cut; }
    if (kind === 'paint') { const figure = MARKS.includes(found(FIGURES, text)) && found(FIGURES, text); if (figure) return 'mark:' + figure; }
    if (kind === 'shadow') { const many = coloursOf(piece).length; return many > 2 ? 'trio' : many > 1 ? 'duo' : kind; }
    return kind;
}
/** The usual colour of a thing whose colour is not named. */
const PLAIN = { foundation: '#dcb394', concealer: '#e6c3a6', powder: '#ecd2bd', highlighter: '#ecd6b4', contour: '#8a6248', mole: '#4a2f28', lens: '#5b8fc9', blood: '#9c1624', tattoo: '#37313c', warpaint: '#a62f34', glitter: '#e3bf6a', pearls: '#f3ece4', patches: '#d9b85e' };
/** A drawing of make-up, a manicure or a hairstyle: a picture for as long as there is no miniature. */
export function thingFigure(piece) {
    const kind = cosmeticOf(piece), look = kind === 'nails' || kind === 'toes' ? nailLook(piece) : null, cut = look ? kind : paintCut(piece), shade = coloursOf(piece).length ? shadeOf(piece) : PLAIN[cut] || TINT[cut.slice(5)] || shadeOf(piece);
    const inside = look ? nailsArt(look) : cut.startsWith('mark:') ? markArt(cut.slice(5)) : CUTS[cut] || THINGS[cut];
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), others = coloursOf(piece).filter(colour => colour !== shade), dull = MATTE.test(there(piece)) && kind !== 'nails';
    node.setAttribute('viewBox', '0 0 60 76'); node.setAttribute('class', 'spv-thing' + (dull ? ' is-matte' : '') + (kind === 'nails' ? ' is-stand' : '')); node.setAttribute('aria-hidden', 'true');
    // Only constants and colours of our own tables get here, never the words of the player.
    node.innerHTML = luma(shade) < 70 && !/is-skin/.test(inside) ? halo(inside) : inside;
    node.style.setProperty('--shade', look ? look.shade : shade);
    node.style.setProperty('--two', others[0] || shade); node.style.setProperty('--three', others[1] || others[0] || shade);
    return node;
}
