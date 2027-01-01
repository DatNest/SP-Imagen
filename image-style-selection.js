/** Style routing for new, ordinary-repeat and hand-edited image requests.
 * Snapshot settings (sampler/model/steps) are independent of style selection.
 * This module deliberately performs no storage, network, DOM or timer work.
 */
export const NO_IMAGE_STYLE=Object.freeze({id:'',name:'Без стиля',value:''});

/** A star on a style: any number of them, and every list shows them first. A bigger number was starred later and stands higher. */
export const isFavorite=style=>Number.isFinite(style?.favorite)&&style.favorite>0;
/** Only for showing: the kept order does not change, so a style without its star goes back to its own place. */
export const favoritesFirst=styles=>[...styles.filter(isFavorite).sort((a,b)=>b.favorite-a.favorite),...styles.filter(style=>!isFavorite(style))];
/** Puts the star on or takes it off. Says whether the style has it now; null: there is no such style. */
export function toggleFavorite(styles,id){
    const style=styles.find(item=>item.id===id);
    if(!style)return null;
    if(isFavorite(style)){delete style.favorite;return false;}
    style.favorite=Math.max(0,...styles.filter(isFavorite).map(item=>item.favorite))+1;
    return true;
}
export const STAR='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.4l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17.2l-5.38 2.85 1.03-6L3.3 9.8l6-.9z"/></svg>';
/** The same words and look for every star that can be pressed. */
export function paintStar(node,style){
    const on=isFavorite(style);
    node.setAttribute('aria-pressed',String(on));node.setAttribute('aria-label','Избранный стиль');
    node.title=on?'Убрать из избранных':'В избранные: стиль будет первым во всех списках';
}

// The picture and the star are only for the lists: they do not go into the posts.
const drawn=({picture,favorite,...style})=>style;

export function resolveImageStyle({activeStyle=null,snapshotStyle=null,useActiveStyle=false,allowArtStyle=true}={}){
    // An ordinary repeat opts into the currently selected global style.
    if(useActiveStyle)return allowArtStyle && activeStyle ? drawn(activeStyle) : {...NO_IMAGE_STYLE};
    // The image editor explicitly selects the style for this one image.
    // Backward compatibility: any saved snapshot style is authoritative.
    if(snapshotStyle)return drawn(snapshotStyle);
    return allowArtStyle && activeStyle ? drawn(activeStyle) : {...NO_IMAGE_STYLE};
}
