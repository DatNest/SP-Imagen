// Pure update decisions. Kept separate so migration behavior is regression-tested.
export function decidePromptUpdate({ exists, currentHash, previousOfficialHash, shippedHash }) {
    if (!exists) return 'install';
    if (!previousOfficialHash) return currentHash === shippedHash ? 'adopt' : 'conflict';
    if (previousOfficialHash === shippedHash) return 'none';
    return currentHash === previousOfficialHash ? 'update' : 'conflict';
}


// Append a revision and a concrete description when the director's output
// contract or generation mechanics change incompatibly. CSS, optional settings
// and ordinary wording changes do not require a mechanics revision.
export const DIRECTOR_MECHANICS_HISTORY=Object.freeze([
    {revision:1,description:'Базовая механика: JSON-слоты, разделение BASE и вводов персонажей, сборка панелей и Action Tags.'},
]);
export const DIRECTOR_MECHANICS_REVISION=DIRECTOR_MECHANICS_HISTORY.at(-1).revision;
export const directorSlots=name=>name==='sp_ness_snapshot_director'?[name]:[name,name+'_no_text'];
const present=value=>typeof value==='string'&&value.trim().length>0;
export function directorUpdateMode(state,name){
    const mode=state.directorUpdateModes?.[name];
    return mode==='keep'||mode==='update'?mode:directorSlots(name).some(k=>present(state.builtInDirectorOverrides?.[k]))?'keep':'update';
}
export function directorMechanicsWarnings(state,name,history=DIRECTOR_MECHANICS_HISTORY){
    if(directorUpdateMode(state,name)!=='keep')return [];
    const reviewed=state.directorReviewedMechanics?.[name];
    if(!Number.isInteger(reviewed))return [];
    return history.filter(item=>item.revision>reviewed);
}
export function synchronizeDirectorProfiles(state,shipped,revision=DIRECTOR_MECHANICS_REVISION,beforeReplace=()=>{}){
    state.builtInDirectorOverrides??={};state.directorUpdateModes??={};
    state.directorReviewedMechanics??={};state.directorFactoryTexts??={};
    let changed=false,backedUp=false;
    const backup=()=>{if(!backedUp){beforeReplace();backedUp=true;}};
    for(const [name,texts] of Object.entries(shipped)){
        const slots=directorSlots(name);
        if(!slots.every(k=>present(texts[k])))continue;
        const mode=directorUpdateMode(state,name);
        if(state.directorUpdateModes[name]!==mode){state.directorUpdateModes[name]=mode;changed=true;}
        const reviewed=state.directorReviewedMechanics[name];
        if(!Number.isInteger(reviewed)){state.directorReviewedMechanics[name]=revision;changed=true;}
        const known=slots.every(k=>present(state.directorFactoryTexts[k]));
        const factoryChanged=known&&slots.some(k=>state.directorFactoryTexts[k]!==texts[k]);
        const mechanicsChanged=Number.isInteger(reviewed)&&reviewed<revision;
        if(mode==='keep'){
            for(const k of slots)if(!present(state.builtInDirectorOverrides[k])){
                state.builtInDirectorOverrides[k]=state.directorFactoryTexts[k]||texts[k];changed=true;
            }
        }else if(factoryChanged||mechanicsChanged){
            backup();
            for(const k of slots)delete state.builtInDirectorOverrides[k];
            state.directorReviewedMechanics[name]=revision;changed=true;
        }
        for(const k of slots)if(state.directorFactoryTexts[k]!==texts[k]){state.directorFactoryTexts[k]=texts[k];changed=true;}
    }
    return {changed,backedUp};
}
export function setDirectorUpdateMode(state,name,mode,effective,revision=DIRECTOR_MECHANICS_REVISION){
    if(mode!=='keep'&&mode!=='update')throw Error('Неизвестный режим обновления');
    const slots=directorSlots(name);
    state.directorUpdateModes??={};state.directorReviewedMechanics??={};state.builtInDirectorOverrides??={};
    const previous=directorUpdateMode(state,name);
    if(mode==='keep'&&previous!=='keep'){
        if(!slots.every(k=>present(effective[k])))throw Error('Не удалось сохранить обе версии инструкции');
        for(const k of slots)state.builtInDirectorOverrides[k]=effective[k];
        state.directorReviewedMechanics[name]=revision;
    }
    if(mode==='update'&&previous!=='update')state.directorReviewedMechanics[name]=revision;
    state.directorUpdateModes[name]=mode;
}
export function resetDirectorProfile(state,name,revision=DIRECTOR_MECHANICS_REVISION){
    state.builtInDirectorOverrides??={};
    for(const k of directorSlots(name))delete state.builtInDirectorOverrides[k];
    (state.directorReviewedMechanics??={})[name]=revision;
}
