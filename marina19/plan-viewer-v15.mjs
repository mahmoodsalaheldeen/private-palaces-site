// The registered SVG files embed the supplied PNG bytes unchanged. Every new
// floor shares a single physical display frame and a uniform scale only.
export const PLAN_VIEWBOX_V15=Object.freeze([-4,-3.7,41,34.3]);
export const PLAN_VIEW_SIZE_V15=Object.freeze([1640,1372]);
const escapePlan=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function planImageData(model,floor,asset=p=>p){
 if(!floor)return'';
 return asset(floor.registeredImage||floor.image||'');
}
export function planMarkup(model,floor,asset=p=>p){
 if(!floor)return'';
 const title=escapePlan([model?.name,floor.name].filter(Boolean).join(' · ')),r=floor.registration;
 if(!r)return '<img class="plan-image" src="'+escapePlan(planImageData(model,floor,asset))+'" alt="'+title+'">';
 const [w,h]=r.sourceImageSize,matrix=r.matrix.map(Number).join(' '),box=(r.viewBox||PLAN_VIEWBOX_V15).join(' ');
 return '<svg xmlns="http://www.w3.org/2000/svg" class="registered-plan-v15" viewBox="'+box+'" width="1640" height="1372" preserveAspectRatio="xMidYMid meet" role="img" aria-label="'+title+'" data-image-registration="uniform-parcel-border"><rect x="-4" y="-3.7" width="41" height="34.3" fill="#fff"/><image width="'+w+'" height="'+h+'" transform="matrix('+matrix+')" href="'+escapePlan(asset(floor.image))+'"/></svg>';
}
export function planImageItems(model,asset=p=>p,{titlePrefix='',titleSuffix=''}={}){
 return(model?.floors||[]).map(f=>({image:planImageData(model,f,asset),title:titlePrefix+(model.name||'')+titleSuffix+' · '+f.name,plan:true,light:model.planTone==='light',monochrome:!!model.monochromePlans,registered:!!f.registration}));
}
