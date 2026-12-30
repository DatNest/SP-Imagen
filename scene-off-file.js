// While a picture is being prepared, the collected posts stand in the variables of the chat, and that is the way
// {{getvar::…}} sees them. They are needed by this picture only, but every save wrote all three copies into the
// first line of the chat: megabytes, over and over. Now they stay in the memory: JSON does not see such fields.
// The scene itself is kept at its post and in the draft (post-prompt-state.js, post-drafts.js).
const WORKING = ['sp_imagen_parsed_scene', 'sp_imagen_npc_request_scene', 'sp_imagen_tracker_scene'];

/** Call before writing them. What is written later stays out of the file too. */
export function sceneOffFile(variables) {
    if (!variables || typeof variables !== 'object') return variables;
    for (const name of WORKING) Object.defineProperty(variables, name, { value: variables[name], writable: true, configurable: true, enumerable: false });
    return variables;
}
