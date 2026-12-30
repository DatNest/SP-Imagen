// Drawings for waiting-view.js: every job of the wardrobe and of the dressing table has a little scene of its own.
// All of them are drawn on one sheet of 74 by 70; what moves in them is told in style.css by the names of the groups (.spi-wait-box).
// Without motion every scene stands in its finished state.

const SHIRT = 'M37 17 21 24l5 9 3-2v20h16V31l3 2 5-9z';
const DRESS = 'M28 15l4 7q5 3 10 0l4-7c4 1 5 3 5 6l-4 13 7 20H20l7-20-4-13c0-3 1-5 5-6z';
const STAR = 'M0-6l1.6 4.4L6 0 1.6 1.6 0 6-1.6 1.6-6 0l4.4-1.6z';
const SPARKLE = '<path class="is-cloth" d="M35 10q3 20 21 24-18 4-21 24-3-20-21-24 18-4 21-24z"/><path class="is-full" d="M59 8q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7z"/>';
const LIPS = '<path class="is-cloth" d="M21 38q9-8 13-6 3 1 6 0 4-2 13 6-7 9-16 9t-16-9z"/><path d="M21 38q8 2 16 1t16-1"/>';

// The hand of the manicure: four fingers and the same four nails under the polish.
const FINGERS = [[8, 38], [23, 30], [38, 27], [53, 33]];
const nail = ([x, y]) => `M${x + 2.5} ${y + 5}v-7a4 4 0 0 1 8 0v7q-4 3-8 0z`;
const HAND = FINGERS.map(([x, y]) => `<path class="is-cloth" d="M${x} 70V${y}a6.500 6.500 0 0 1 13 0v${70 - y}"/>`).join('')
    + FINGERS.map(at => `<path d="${nail(at)}"/>`).join('') + '<g>' + FINGERS.map(at => `<path class="is-full is-coat" d="${nail(at)}"/>`).join('') + '</g>';

const draw = {
    // A plait is braided lock by lock and tied with a bow.
    hair: '<path class="is-cloth" d="M6 69q1-19 20-23h22q19 4 20 23"/><path class="is-panel" d="M37 2c12 0 18 8 18 18 0 9-5 15-10 17H29c-5-2-10-8-10-17C19 10 25 2 37 2z"/><path class="is-cloth" d="M37 2c12 0 18 8 18 18 0 9-5 15-10 17H29c-5-2-10-8-10-17C19 10 25 2 37 2z"/><path d="M37 3v9M27 7q-3 13 5 24M47 7q3 13-5 24"/><g>'
        + '<g class="is-lock"><path class="is-panel" d="M37 25c9 1 12 7 9 12-2 3-6 4-9 4s-7-1-9-4c-3-5 0-11 9-12z"/><path class="is-cloth" d="M37 25c9 1 12 7 9 12-2 3-6 4-9 4s-7-1-9-4c-3-5 0-11 9-12z"/><path d="m29 32 8 5 8-5"/></g>'
        + '<g class="is-lock"><path class="is-panel" d="M37 37c8 1 11 6 8 11-2 3-5 4-8 4s-6-1-8-4c-3-5 0-10 8-11z"/><path class="is-cloth" d="M37 37c8 1 11 6 8 11-2 3-5 4-8 4s-6-1-8-4c-3-5 0-10 8-11z"/><path d="m30 44 7 4 7-4"/></g>'
        + '<g class="is-lock"><path class="is-panel" d="M37 48c7 1 9 5 7 9-2 3-5 3-7 3s-5 0-7-3c-2-4 0-8 7-9z"/><path class="is-cloth" d="M37 48c7 1 9 5 7 9-2 3-5 3-7 3s-5 0-7-3c-2-4 0-8 7-9z"/><path d="m31 54 6 4 6-4"/></g>'
        + '<path class="is-lock is-full is-bow" d="m37 63-9-5v10zM37 63l9-5v10z"/></g>',
    // The brush goes from nail to nail and leaves the polish.
    nails: HAND + '<g class="is-brush"><g transform="rotate(28)"><path class="is-full" d="M0 1c-3-3-3-6-2-9h4c1 3 1 6-2 9z"/><path class="is-panel" d="M-2-8h4v-5h-4z"/><path class="is-panel" d="M-3.500-13h7v-17h-7z"/><path class="is-cloth" d="M-3.500-13h7v-17h-7z"/></g></g>',
    // A category of one's own may hold anything: a box from which the stars fly out.
    own: `<g>${[27, 37, 47].map(x => `<g class="is-star"><path class="is-full" transform="translate(${x} ${x === 37 ? 12 : 22})" d="${STAR}"/></g>`).join('')}</g>`
        + '<path class="is-panel" d="M20 44h34v18a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3z"/><path class="is-cloth" d="M20 44h34v18a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3z"/><path d="M37 44v21"/><g class="is-lid"><path class="is-panel" d="M17 36h40v8H17z"/><path class="is-cloth" d="M17 36h40v8H17z"/><path d="M37 36v8"/></g>',
    // Clothes drop on a tailor's dummy, one after another.
    dummy: '<path class="is-cloth" d="M37 6a3 3 0 0 1 3 3v5c6 1 10 3 10 7 0 5-4 8-4 14 0 5 3 8 4 14H24c1-6 4-9 4-14 0-6-4-9-4-14 0-4 4-6 10-7V9a3 3 0 0 1 3-3z"/><path d="M37 49v13M26 66q11-8 22 0"/><g>'
        + `<g class="is-worn"><path class="is-panel" d="${DRESS}"/><path class="is-cloth" d="${DRESS}"/><path d="M27 34h20M33 38l-3 14M41 38l3 14"/></g>`
        + '<g class="is-worn is-next"><path class="is-panel" d="M29 14 20 19l-3 22h7l1 9h24l1-9h7l-3-22-9-5-8 9z"/><path class="is-cloth" d="M29 14 20 19l-3 22h7l1 9h24l1-9h7l-3-22-9-5-8 9z"/><path d="M37 23v27M41 31v.1M41 39v.1M24 41l1-14M50 41l-1-14"/></g></g>',
    // Curtains open, the sun rises over painted hills.
    backdrop: '<circle class="is-full is-sun" cx="37" cy="30" r="6"/><path class="is-panel" d="M9 60V48q12-13 25-2 13-13 31 4v10z"/><path class="is-cloth" d="M9 60V48q12-13 25-2 13-13 31 4v10z"/><g class="is-curtain"><path class="is-panel" d="M9 9h28v50q-14 4-28 0z"/><path class="is-cloth" d="M9 9h28v50q-14 4-28 0z"/><path d="M18 9v51M28 9v51"/></g><g class="is-curtain is-right"><path class="is-panel" d="M65 9H37v50q14 4 28 0z"/><path class="is-cloth" d="M65 9H37v50q14 4 28 0z"/><path d="M56 9v51M46 9v51"/></g><path d="M5 8h64"/>',
    // The clapper of a film: a scene is being thought out.
    scene: '<path class="is-cloth" d="M12 29h50v31a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3z"/><g><path class="is-said" d="M20 40h34"/><path class="is-said" d="M20 47h27"/><path class="is-said" d="M20 54h16"/></g><g class="is-clap"><path class="is-panel" d="M12 20h50v9H12z"/><path class="is-cloth" d="M12 20h50v9H12z"/><path d="m24 20-6 9M37 20l-6 9M50 20l-6 9M62 21l-5 8"/></g>',
};

// What a model with eyes does. `base`: the thing it looks at; over a real photo only `tool` is left.
const see = {
    // One thing is cut out of the picture.
    thing: { base: `<path class="is-cloth is-cut" d="${SHIRT}"/>`, tool: '<path d="M11 8h52v54H11z" stroke-width="1.500" stroke-dasharray="1 5"/><g class="is-scissors"><g class="is-blade"><path d="M4-1-12 4"/><circle class="is-panel" cx="-16" cy="6" r="4"/></g><g class="is-blade is-lower"><path d="M4 1-12-4"/><circle class="is-panel" cx="-16" cy="-6" r="4"/></g></g>' },
    // A dropper takes the shades: three drops lie under the face.
    makeup: { base: '<path d="M13 14q8 8 16 0M15 18l-2 3M21 20v4M27 18l2 3M45 14q8 8 16 0M47 18l-2 3M53 20v4M59 18l2 3"/><g transform="translate(9 9) scale(.75)">' + LIPS + '</g>',
        drops: '<circle class="is-full is-drop" cx="21" cy="60" r="6"/><circle class="is-full is-drop" cx="37" cy="60" r="6"/><circle class="is-full is-drop" cx="53" cy="60" r="6"/>',
        tool: '<g class="is-dropper"><g transform="rotate(38)"><path class="is-full" d="M0 0l-2-6h4z"/><path class="is-panel" d="M-3-6h6v-14h-6z"/><path d="M0-9v6"/><path class="is-full" d="M-5-20h10v-3H-5z"/><path class="is-panel" d="M-3.500-23c-2-10 9-10 7 0z"/><path class="is-cloth" d="M-3.500-23c-2-10 9-10 7 0z"/></g></g>' },
    // A comb goes down the hair.
    hair: { base: '<path d="M22 5q-7 10 0 20t0 20 0 20M32 5q-7 10 0 20t0 20 0 20M42 5q7 10 0 20t0 20 0 20M52 5q7 10 0 20t0 20 0 20"/>', tool: '<g class="is-comb"><path class="is-panel" d="M14 7a3 3 0 0 1 3-3h40a3 3 0 0 1 3 3v7H14z"/><path class="is-cloth" d="M14 7a3 3 0 0 1 3-3h40a3 3 0 0 1 3 3v7H14z"/><path d="M17 14v9M22 14v9M27 14v9M32 14v9M37 14v9M42 14v9M47 14v9M52 14v9M57 14v9"/></g>' },
    // A fan of sample tips is opened beside the hand.
    nails: { base: '', tool: '<g>' + [.2, .4, .6, .8, 1].map(shade => `<g class="is-tip"><path d="M37 42v20"/><path class="is-panel" d="M31.500 20c0-13 11-13 11 0v19q-5.500 4-11 0z"/><path class="is-full" fill-opacity="${shade}" d="M31.500 20c0-13 11-13 11 0v19q-5.500 4-11 0z"/></g>`).join('') + '</g><circle class="is-panel" cx="37" cy="62" r="3.500"/>' },
    // The corners of a viewfinder catch one detail after another.
    own: { base: SPARKLE, tool: '<g class="is-finder"><path stroke-width="3" d="M-15-8v-7h7M8-15h7v7M15 8v7H8M-8 15h-7V8"/><circle class="is-full" r="1.500"/></g>' },
    // A line of light goes over a portrait.
    person: { base: '<path class="is-cloth" d="M18 4h38a3 3 0 0 1 3 3v56a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z"/><circle cx="37" cy="27" r="10"/><path d="M20 65q1-19 17-19t17 19"/>', tool: '<g class="is-beam"><path class="is-full" stroke="none" fill-opacity=".3" d="M12-5h50V0H12z"/><path class="is-full" stroke="none" fill-opacity=".16" d="M12-10h50v5H12z"/><path class="is-full" stroke="none" fill-opacity=".07" d="M12-15h50v5H12z"/><path stroke-width="3" d="M9 0h56"/></g>' },
    // A lantern is carried about a room.
    place: { base: '<path class="is-cloth" d="M6 8h62v54H6z"/><path d="M6 48h62M14 17h16v19H14zM22 17v19M14 26h16M46 40h17M49 40v17M60 40v17"/>',
        tool: '<g class="is-lantern"><path d="M0 0v7"/><path d="M-5 12a5 5 0 0 1 10 0"/><path class="is-panel" d="M-7 12H7l2 18H-9z"/><path class="is-cloth" d="M-7 12H7l2 18H-9z"/><path class="is-full" stroke="none" d="M0 16q6 6 0 11-6-5 0-11z"/><path class="is-rays" d="m-14 14-5-3M-15 23h-6M14 14l5-3M15 23h6"/></g>' },
    // The back is seen in a second mirror.
    back: { base: '<path class="is-cloth" d="M12 14l3 6q4 2 8 0l3-6 4 5-4 13 6 22H6l6-22-4-13z"/><path class="is-panel" d="M57 8c9 0 14 11 14 25S66 58 57 58 43 47 43 33 48 8 57 8z"/><path class="is-cloth" d="M50 18q7 5 14 0l2 5-3 11 4 15H47l4-15-3-11z"/><path d="m53 24 8 4M61 24l-8 4M53 30l8 4M61 30l-8 4M57 58v7M50 66h14"/><path class="is-glint" stroke-width="3" d="m50 40 10-14"/>', tool: '' },
};

// A pencil draws what is being thought out.
const SHEET = '<path class="is-cloth" d="M18 7h38a3 3 0 0 1 3 3v52a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3z"/>';
const sketch = {
    makeup: '<path d="M22 20q6 6 12 0M40 20q6 6 12 0"/><g transform="translate(5.500 13) scale(.85)">' + LIPS + '</g>',
    hair: '<path d="M27 21q10-12 20 0M27 21q-8 8-3 17t-3 18M33 19q-6 11-1 19t-2 18M41 19q6 11 1 19t2 18M47 21q8 8 3 17t3 18"/>',
    nails: '<path d="M27 56V32c0-21 20-21 20 0v24M27 47q10-9 20 0"/><path class="is-full" d="m37 25 1.500 3.500L42 30l-3.500 1.500L37 35l-1.500-3.500L32 30l3.500-1.500z"/>',
    own: '<path d="M36 16q2 17 17 20-15 3-17 20-2-17-17-20 15-3 17-20z"/><path class="is-full" d="M51 14q1 5 5 6-4 1-5 6-1-5-5-6 4-1 5-6z"/>',
    place: '<path d="M23 37 37 24l14 13M27 34v18h20V34M20 52h34"/><path class="is-full" d="M34 52v-9h6v9z"/><circle cx="50" cy="17" r="4"/><path d="M20 19q3-4 6 0 3-4 6 0"/>',
};
const PENCIL = '<g class="is-pencil"><g transform="translate(-2 -22)"><path class="is-panel" d="m2 22 1.500-6L17 2.500a2.100 2.100 0 0 1 3 0l1.500 1.500a2.100 2.100 0 0 1 0 3L8 20.500z"/><path class="is-cloth" d="m2 22 1.500-6L17 2.500a2.100 2.100 0 0 1 3 0l1.500 1.500a2.100 2.100 0 0 1 0 3L8 20.500z"/><path d="m14.500 5 4.500 4.500"/></g></g>';

// The garment thought out from behind: the front of it turns away.
const GOWN = '<path d="M34 6a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400v3"/><path class="is-panel" d="M37 14 25 20l4 12-8 30h32l-8-30 4-12z"/><path class="is-cloth" d="M37 14 25 20l4 12-8 30h32l-8-30 4-12z"/>';
const turn = { front: GOWN + '<path d="m30 17 7 9 7-9M29 32h16"/>', back: GOWN + '<path d="M30 17q7 5 14 0M33 24l8 5M41 24l-8 5M33 31l8 5M41 31l-8 5M37 38v5M37 43l-4 6M37 43l4 6"/>' };

const prefixed = (prefix, scenes) => Object.fromEntries(Object.entries(scenes).map(([name, scene]) => [prefix + name, scene]));
/** Layers of a scene from the lowest one: { inside, className }. */
export const SCENES = Object.freeze({
    ...Object.fromEntries(Object.entries(draw).map(([name, inside]) => [name, [{ inside }]])),
    ...Object.fromEntries(Object.entries(prefixed('see-', see)).map(([name, { base, drops = '', tool }]) => [name, [{ inside: base + drops + tool }]])),
    ...Object.fromEntries(Object.entries(prefixed('sketch-', sketch)).map(([name, inside]) => [name, [{ inside: SHEET }, { inside, className: 'is-drawn' }, { inside: PENCIL }]])),
    back: [{ inside: turn.front, className: 'is-front' }, { inside: turn.back, className: 'is-back' }],
});
/** What moves over a real photo. An empty one: the photo itself is enough (the mirror of see-back). */
export const TOOLS = Object.freeze(Object.fromEntries(Object.entries(prefixed('see-', see)).map(([name, { tool }]) => [name, tool])));
