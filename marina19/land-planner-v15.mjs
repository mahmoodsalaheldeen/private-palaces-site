import {Planner11,MODEL_SIZES} from 'marina19/land-planner-v11.mjs';
import {Planner12} from 'marina19/land-planner-v12.mjs';
import {Planner13} from 'marina19/land-planner-v13.mjs';
import {ClipperLib as CL} from 'marina19/clipper-v11.mjs';
import {unitId,parentLotOf,familyForSite} from 'marina19/land-units-v15.mjs';

export const MODEL_SIZES15=Object.freeze({...MODEL_SIZES,NA:Object.freeze([31,20.55]),NB:Object.freeze([31,20.55]),NC:Object.freeze([30,15])});
export const NEW_MODEL_MEASUREMENT15=Object.freeze({basis:'estimated-from-raster-reference',architecturalOutlineVerified:false,approved:false,referenceSiteDimensionsM:[35,28.55]});

// Version-pinned v12/v13 geometry engines with an isolated model dictionary and
// caches. Existing modules stay immutable; new reference estimates never alias
// the old A/B/C dimensions. Zero added fit margin is numerical boundary contact,
// not permission to shrink buildings or relax an applied setback.
const Internal15=(()=>{
  const EPS=1e-8,FIT_MARGIN=0,MIN_VILLA_CENTS=20000;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],mul=(a,n)=>a.map(x=>x*n);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],cross=(a,b)=>a[0]*b[1]-a[1]*b[0],norm=a=>Math.hypot(...a);
  const unit=a=>{const l=norm(a);return l>EPS?a.map(x=>x/l):null};
  const signed=p=>{if(p.length<3)return 0;const o=p[0];let a=0;for(let i=1;i<p.length-1;i++)a+=cross(sub(p[i],o),sub(p[i+1],o));return a/2};
  const area=p=>Math.abs(signed(p));
  const center=p=>Planner11.center(p);
  const positive=p=>(signed(p)<0?[...p].reverse():p).map(q=>[...q]);
  function clean(p){const out=[];for(const q of p)if(!out.length||norm(sub(q,out.at(-1)))>1e-9)out.push(q);if(out.length>1&&norm(sub(out[0],out.at(-1)))<=1e-9)out.pop();return out}
  function half(p,n,threshold,low=true){
    const out=[];
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length],x=dot(a,n)-threshold,y=dot(b,n)-threshold;
      const ia=low?x<=EPS:x>=-EPS,ib=low?y<=EPS:y>=-EPS;
      if(ia)out.push([...a]);
      if(ia!==ib){const t=x/(x-y);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}
    }
    return clean(out);
  }
  function areaCut(p,n,fraction){
    const values=p.map(q=>dot(q,n)),target=area(p)*fraction;let lo=Math.min(...values),hi=Math.max(...values);
    for(let i=0;i<62;i++){const mid=(lo+hi)/2;if(area(half(p,n,mid,true))<target)lo=mid;else hi=mid}
    return (lo+hi)/2;
  }
  function rawEdges(parcel){
    if(Array.isArray(parcel.edgeRules)&&parcel.edgeRules.length===parcel.points.length)return parcel.edgeRules;
    return Planner11.rulesFor(parcel.points,parcel);
  }
  function frame(parcel){
    if(!parcel?.points?.length||parcel.points.length<3)throw new TypeError('A parcel polygon is required');
    const points=parcel.points,edges=rawEdges(parcel).map((e,i)=>({...e,index:i,a:points[i],b:points[(i+1)%points.length],length:norm(sub(points[(i+1)%points.length],points[i]))}));
    const roads=edges.filter(e=>e.kind==='street'&&e.length>.01),mainWidth=Math.max(0,...roads.map(e=>Number(e.width)||0));
    const selected=new Set((roads.length?roads.filter(e=>!mainWidth||e.width===mainWidth):[...edges].sort((a,b)=>b.length-a.length).slice(0,1)).map(e=>e.index));
    const compatible=(a,b)=>{const u=unit(sub(a.b,a.a)),v=unit(sub(b.b,b.a));return u&&v&&dot(u,v)>.94};
    const n=points.length,start=[...selected].find(i=>!selected.has((i-1+n)%n)||!compatible(edges[(i-1+n)%n],edges[i]))??[...selected][0];
    const groups=[];let current=null,previous=null;
    for(let k=0;k<n;k++){
      const i=(start+k)%n,e=edges[i];
      if(!selected.has(i)){current=null;previous=null;continue}
      if(!current||!previous||!compatible(previous,e)){current={indices:[],length:0};groups.push(current)}
      current.indices.push(i);current.length+=e.length;previous=e;
    }
    groups.sort((a,b)=>b.length-a.length||a.indices[0]-b.indices[0]);
    let chosen=groups[0],a=edges[chosen.indices[0]].a,b=edges[chosen.indices.at(-1)].b,u=unit(sub(b,a));
    if(!u){const e=edges[chosen.indices[0]];a=e.a;b=e.b;u=unit(sub(b,a))}
    if(u[0]<-EPS||Math.abs(u[0])<=EPS&&u[1]<0){u=mul(u,-1);[a,b]=[b,a]}
    const midpoint=mul(add(a,b),.5),c=center(points);let v=[-u[1],u[0]];
    if(dot(v,sub(c,midpoint))<0)v=mul(v,-1);
    const origin=[...a],us=points.map(q=>dot(sub(q,origin),u)),vs=points.map(q=>dot(sub(q,origin),v));
    return {origin,u,v,widthAxis:u,depthAxis:v,frontageEdges:[...chosen.indices],frontageAnchors:[[...a],[...b]],
      frontageLength:norm(sub(b,a)),mainStreetWidth:mainWidth||null,
      basis:'main-frontage-width-and-inward-orthogonal-depth',frontageVerified:roads.length>0&&chosen.indices.every(i=>edges[i].confirmed===true),
      bounds:{minU:Math.min(...us),maxU:Math.max(...us),minV:Math.min(...vs),maxV:Math.max(...vs)},
      width:Math.max(...us)-Math.min(...us),depth:Math.max(...vs)-Math.min(...vs)};
  }
  function axes(f,rotation){const t=rotation*Math.PI/180,c=Math.cos(t),s=Math.sin(t);return{r:add(mul(f.u,c),mul(f.v,s)),s:add(mul(f.u,-s),mul(f.v,c))}}
  function rectangle(c,r,s,w,d){return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(c,add(mul(r,x*w/2),mul(s,y*d/2))))}
  function rotationValue(value){const n=Number(value)||0;return [0,90,180,270].includes((n%360+360)%360)?(n%360+360)%360:0}
  function fitPalace(part,parcel,model,f=frame(parcel),rotation=0){
    const dimensions=MODEL_SIZES15[model];if(!dimensions||part.length<3)return null;
    const [w,d]=dimensions,{r,s}=axes(f,rotation),rules=Planner11.rulesFor(part,parcel),xs=part.map(p=>p[0]),ys=part.map(p=>p[1]);
    let domain=[[Math.min(...xs),Math.min(...ys)],[Math.max(...xs),Math.min(...ys)],[Math.max(...xs),Math.max(...ys)],[Math.min(...xs),Math.max(...ys)]];
    const sign=Math.sign(signed(part));
    for(let i=0;i<part.length&&domain.length;i++){
      const a=part[i],b=part[(i+1)%part.length],delta=sub(b,a),l=norm(delta);if(l<1e-7)continue;
      const inward=[-delta[1]/l*sign,delta[0]/l*sign],support=w/2*Math.abs(dot(inward,r))+d/2*Math.abs(dot(inward,s));
      domain=half(domain,inward,dot(inward,a)+(rules[i]?.metres||0)+FIT_MARGIN+support,false);
    }
    const candidates=domain.length?[area(domain)>1e-12?center(domain):domain.reduce((c,p)=>[c[0]+p[0]/domain.length,c[1]+p[1]/domain.length],[0,0])]:[];
    // A concave source may have a feasible component outside its convex kernel.
    // Any fallback must still pass the independent, full-size boundary test.
    if(!candidates.length){
      const env=Planner11.envelope(part,parcel);
      for(const ring of env.rings)if(area(ring)>1e-6)candidates.push(center(ring));
      candidates.push(center(part));
    }
    for(const c of candidates){
      const rect=rectangle(c,r,s,w,d);
      if(!Planner11.validRectangle(rect,part,rules))continue;
      return {model,role:'palace',partIndex:0,rectangle:rect,center:c,dimensions:[w,d],renderedDimensions:[w,d],
        canonicalRotation:rotation,rotationDegrees:Math.atan2(r[1],r[0])*180/Math.PI,
        widthAxis:r,depthAxis:s,scale:1,symbolic:false,setbacksApplied:true,
        footprintBasis:'conservative-dimensioned-envelope',actualArchitecturalOutlineVerified:false,
        centering:domain.length?'feasible-center-region-centroid':'verified-feasible-component-center',feasibleCenters:domain};
    }
    return null;
  }
  function buildParts(poly,f,division,share,flip,villaSplit){
    if(division==='palace')return{parts:[positive(poly)],cuts:[],ratios:[1]};
    if(division==='villas-only'){
      const t=areaCut(poly,f.v,.5),front=positive(half(poly,f.v,t,true)),back=positive(half(poly,f.v,t,false));
      return{parts:[front,back],cuts:[{kind:'rows',normal:f.v,value:t,direction:f.u}],ratios:[.5,.5]};
    }
    const t=areaCut(poly,f.v,flip?1-share:share),palace=positive(half(poly,f.v,t,!flip)),villas=positive(half(poly,f.v,t,flip));
    const cuts=[{kind:'rows',normal:f.v,value:t,direction:f.u}];
    if(division==='one-villa')return{parts:[palace,villas],cuts,ratios:[share,1-share]};
    const u=areaCut(villas,f.u,villaSplit),left=positive(half(villas,f.u,u,true)),right=positive(half(villas,f.u,u,false));
    cuts.push({kind:'villa-side-by-side',normal:f.u,value:u,direction:f.v});
    return{parts:[palace,left,right],cuts,ratios:[share,(1-share)*villaSplit,(1-share)*(1-villaSplit)]};
  }
  function allocate(cents,weights){
    const sum=weights.reduce((s,n)=>s+n,0),raw=weights.map(n=>cents*n/sum),values=raw.map(Math.floor);
    const order=raw.map((n,i)=>({i,f:n-values[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
    for(let n=cents-values.reduce((s,x)=>s+x,0),k=0;n>0;n--,k++)values[order[k%order.length].i]++;
    return values;
  }
  function landCheck(values,division){const villaIndices=division==='palace'?[]:division==='villas-only'?[0,1]:division==='one-villa'?[1]:[1,2];return values.every(n=>n>0)&&villaIndices.every(i=>values[i]>=MIN_VILLA_CENTS)}
  function shareRange(site,division,villaSplit){
    const total=Math.round(site.areaSqm*100),remainder=division==='two-villas'?Math.max(MIN_VILLA_CENTS/villaSplit,MIN_VILLA_CENTS/(1-villaSplit)):MIN_VILLA_CENTS;
    return {min:.0001,max:Math.min(.9999,1-remainder/total)};
  }
  function findShare(site,cfg,f,target){
    const division=cfg.division,model=cfg.palaceModel,range=shareRange(site,division,cfg.villaSplit);if(range.max<=range.min)return null;
    const poly=positive(site.parcel.points),memo=new Map(),evaluate=q=>{
      const key=q.toFixed(12);if(memo.has(key))return memo.get(key);
      const b=buildParts(poly,f,division,q,cfg.flip,cfg.villaSplit),values=allocate(Math.round(site.areaSqm*100),b.parts.map(area));
      const fit=landCheck(values,division)?fitPalace(b.parts[0],site.parcel,model,f,cfg.rotation):null;
      const result=fit?{share:q,fit,values}:null;memo.set(key,result);return result;
    };
    const preferred=Math.max(range.min,Math.min(range.max,target));let best=evaluate(preferred);
    if(best)return best;
    const samples=[range.min,range.max,preferred];
    for(let i=0;i<=100;i++)samples.push(range.min+(range.max-range.min)*i/100);
    const sorted=[...new Set(samples)].sort((a,b)=>a-b),valid=[];
    for(const q of sorted){const result=evaluate(q);if(result)valid.push(result)}
    if(!valid.length)return null;
    valid.sort((a,b)=>Math.abs(a.share-preferred)-Math.abs(b.share-preferred)||a.share-b.share);best=valid[0];
    // Refine continuously between the nearest feasible sample and the requested share.
    let yes=best.share,no=preferred;
    for(let i=0;i<30;i++){const mid=(yes+no)/2;if(evaluate(mid))yes=mid;else no=mid}
    return evaluate(yes)||best;
  }
  function sourceToRender(site,targetParcel=null){
    const parcel=site?.parcel||site;
    if(parcel?.renderTransform)return parcel.renderTransform;
    if(site?.renderTransform)return site.renderTransform;
    if(parcel?.origin?.length===2&&Number(parcel.scale)>0){const scale=1/parcel.scale,origin=[...parcel.origin];return{kind:'similarity',scale,rotation:0,origin,localOrigin:[0,0],anchors:{local:[[0,0],[1,0]],map:[origin,[origin[0]+scale,origin[1]]]},displayApproximate:!!parcel.approximate}}
    if(!targetParcel?.points?.length||!parcel?.points?.length)return null;
    const from=frame(parcel),to=frame(targetParcel),a=center(parcel.points),b=center(targetParcel.points),scale=Math.sqrt(area(targetParcel.points)/(site.areaSqm||area(parcel.points)));
    const rotation=(Math.atan2(to.u[1],to.u[0])-Math.atan2(from.u[1],from.u[0]))*180/Math.PI;
    return{kind:'similarity',scale,rotation,origin:b,localOrigin:a,anchors:{local:[a,add(a,from.u)],map:[b,add(b,mul(to.u,scale))]},displayApproximate:true,source:'centroid-and-main-frontage-alignment-for-display'};
  }
  function singleSite(plot,all,deeds=[]){
    const site=Planner11.singleSite(plot,all,deeds);
    // A local deed polygon does not carry its location in the brochure. Attach
    // the actual raw display reference explicitly, without modifying either source.
    const reference=Planner11.singleSite(plot,all,deeds.map(d=>d.lot===plot.lot?{...d,verified:false}:d)).parcel;
    site.renderParcel={points:plot.points.map(p=>[...p]),streetEdges:[...reference.streetEdges],
      streetWidths:{...reference.streetWidths},streetLabels:{...reference.streetLabels},
      source:'brochure-render-reference',approximate:true};
    return site;
  }
  const cache=new Map();
  function plan(site,config={}){
    if(!site?.parcel?.points?.length||!(Number(site.areaSqm)>0))throw new TypeError('A site with a positive registered area and parcel polygon is required');
    const division=config.division||'palace';if(!['palace','one-villa','two-villas','villas-only'].includes(division))throw new RangeError('Unknown land division');
    const cfg={division,palaceModel:config.palaceModel||'A',flip:!!config.flip,rotation:rotationValue(config.rotation),villaSplit:Number.isFinite(config.villaSplit)?Math.max(.001,Math.min(.999,config.villaSplit)):.5,
      customDesign:!!config.customDesign,palaceShare:Number.isFinite(config.palaceShare)?Math.max(.0001,Math.min(.9999,config.palaceShare)):null};
    const key=JSON.stringify([site.id,site.areaSqm,site.parcel.points,site.parcel.streetEdges,site.parcel.streetWidths,site.parcel.edgeRules,
      site.parcel.origin,site.parcel.scale,site.parcel.renderTransform,site.renderTransform,site.renderParcel,site.brochureParcel,cfg]);if(cache.has(key))return cache.get(key);
    const f=frame(site.parcel),poly=positive(site.parcel.points),totalCents=Math.round(site.areaSqm*100),landOnly=division==='villas-only';
    const customEligible=!!site.merged&&site.lots?.length>=2&&site.lots.length<=3,custom=cfg.customDesign&&!landOnly;
    let share=division==='palace'?1:landOnly?.5:cfg.palaceShare??.65,proposal=null,shareSource=cfg.palaceShare===null?'computed-default':'explicit';
    if(!landOnly&&!custom&&division!=='palace'&&cfg.palaceShare===null){const found=findShare(site,cfg,f,.65);if(found)share=found.share}
    const built=buildParts(poly,f,division,share,cfg.flip,cfg.villaSplit),parts=built.parts,values=allocate(totalCents,parts.map(area)),landValid=landCheck(values,division);
    const envelopes=parts.map(p=>Planner11.envelope(p,site.parcel)),frontages=envelopes.map(e=>e.rules.filter(r=>r.kind==='street').reduce((n,r)=>n+norm(sub(r.b,r.a)),0));
    const palace=!landOnly&&!custom?fitPalace(parts[0],site.parcel,cfg.palaceModel,f,cfg.rotation):null;
    if(!landOnly&&!custom&&division!=='palace'&&cfg.palaceShare!==null&&(!palace||!landValid)){
      const found=findShare(site,cfg,f,share);
      if(found)proposal={share:found.share,palaceShare:found.share,flip:cfg.flip,rotation:cfg.rotation,values:found.values,model:cfg.palaceModel,
        reason:!landValid?'minimum-villa-land-area':'palace-envelope-needs-a-different-land-share',modelFitStatus:'fits',applied:false};
    }
    const landWarnings=[];
    if(!landValid)landWarnings.push({code:'villa-land-under-200-sqm',minimumSqm:200,messageAr:'كل حصة أرض فيلا يجب ألا تقل عن 200 م².'});
    frontages.forEach((length,i)=>{if(division!=='palace'&&length<12)landWarnings.push({code:'frontage-under-12m-review',partIndex:i,frontageM:length,blocking:false,messageAr:'واجهة الحصة تحتاج مراجعة اشتراطات الفرز والمداخل؛ لا يعني ذلك عدم ملاءمة نموذج القصر.'})});
    if(site.parcel.approximate)landWarnings.push({code:'approximate-parcel-boundaries',blocking:false,messageAr:'حدود الأرض تقريبية من المخطط وتحتاج مطابقة مساحية.'});
    const labels=landOnly?['الفيلا الأولى','الفيلا الثانية']:division==='palace'?['القصر']:division==='one-villa'?['القصر','الفيلا']:['القصر','الفيلا الأولى','الفيلا الثانية'];
    const modelFitStatus=landOnly?'not-applicable':custom?'custom-design-request':palace?'fits':'not-fit';
    const footprints=palace?[palace]:[],fits=parts.map((_,i)=>i===0&&!landOnly?palace:null);
    const result={version:12,site,parcel:site.parcel,division,parts,values,labels,areas:parts.map(area),ratios:parts.map(p=>area(p)/area(poly)),frontages,
      footprints,fits,footprint:palace,envelopes,rules:envelopes.map(e=>e.rules),frame:f,cuts:built.cuts,
      previewModel:cfg.palaceModel,modelFitStatus,status:landOnly?'land-only':custom?'custom-design-request':division==='palace'?'whole':'concept',
      proposal,palaceShare:share,requestedPalaceShare:cfg.palaceShare,shareSource,flip:cfg.flip,rotation:cfg.rotation,
      landValid,landWarnings,advisories:landWarnings.filter(w=>w.blocking!==true),customEligible,customRequested:custom,
      villaBuildingsAssumed:false,netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0,
      approved:false,requiresProjectApproval:true,setbacksApplied:true,approximate:true,
      modelDimensions:MODEL_SIZES15[cfg.palaceModel]?[...MODEL_SIZES15[cfg.palaceModel]]:null,
      sourceToRender:sourceToRender(site,site.renderParcel||site.brochureParcel||null)};
    result.canConfirm=canConfirm(result);if(cache.size>300)cache.clear();cache.set(key,result);return result;
  }
  function canConfirm(plan){return !!plan?.landValid&&(plan.status==='land-only'||plan.customRequested&&plan.customEligible||plan.modelFitStatus==='fits')}
  return{plan,frame,canConfirm,fitPalace,sourceToRender,singleSite,area,signed,center,half,areaCut,minimumVillaLandSqm:200};
})();

const Expanded15=(()=>{
  const EPS=1e-8,MARGIN=.004;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],mul=(p,n)=>p.map(x=>x*n);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],norm=p=>Math.hypot(...p);
  const area=p=>Internal15.area(p),signed=p=>Internal15.signed(p),center=p=>Internal15.center(p);
  const positive=p=>(signed(p)<0?[...p].reverse():p).map(q=>[...q]);
  const turn=n=>[0,90,180,270].includes((Number(n)%360+360)%360)?(Number(n)%360+360)%360:0;
  function axes(frame,rotation){const t=rotation*Math.PI/180,c=Math.cos(t),s=Math.sin(t);return{r:add(mul(frame.u,c),mul(frame.v,s)),s:add(mul(frame.u,-s),mul(frame.v,c))}}
  function rectangle(c,r,s,w,d){return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(c,add(mul(r,x*w/2),mul(s,y*d/2))))}
  function geometryContext(site,rotation){
    const part=positive(site.parcel.points),frame=Internal15.frame(site.parcel),{r,s}=axes(frame,rotation),env=Planner11.envelope(part,site.parcel);
    const xs=part.map(p=>p[0]),ys=part.map(p=>p[1]),bbox={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
    const fallback=[...env.rings.filter(p=>area(p)>1e-5).map(center),center(part),...(site.memberCenters||[])];
    // Fixed candidate locations preserve monotonicity during the uniform-scale search.
    const us=part.map(p=>dot(p,frame.u)),vs=part.map(p=>dot(p,frame.v)),lo=[Math.min(...us),Math.min(...vs)],hi=[Math.max(...us),Math.max(...vs)];
    for(let i=0;i<=12;i++)for(let j=0;j<=12;j++)fallback.push(add(mul(frame.u,lo[0]+(hi[0]-lo[0])*i/12),mul(frame.v,lo[1]+(hi[1]-lo[1])*j/12)));
    return{site,part,frame,r,s,rotation,env,bbox,fallback,target:center(part)};
  }
  function fitUniform(context,model,scale){
    const base=MODEL_SIZES15[model];if(!base||!(scale>=1))return null;
    const {part,frame,r,s,env,bbox}=context,[w,d]=base.map(n=>n*scale),sign=Math.sign(signed(part));
    let domain=[[bbox.minX,bbox.minY],[bbox.maxX,bbox.minY],[bbox.maxX,bbox.maxY],[bbox.minX,bbox.maxY]];
    for(let i=0;i<part.length&&domain.length;i++){
      const a=part[i],b=part[(i+1)%part.length],delta=sub(b,a),l=norm(delta);if(l<1e-7)continue;
      const n=[-delta[1]/l*sign,delta[0]/l*sign],support=w/2*Math.abs(dot(n,r))+d/2*Math.abs(dot(n,s));
      domain=Internal15.half(domain,n,dot(n,a)+(env.rules[i]?.metres||0)+MARGIN+support,false);
    }
    const exactDomain=domain.length>2&&area(domain)>1e-10,candidates=exactDomain?[center(domain)]:context.fallback;
    let best=null;
    for(const c of candidates){
      const rect=rectangle(c,r,s,w,d);if(!Planner11.validRectangle(rect,part,env.rules))continue;
      const score=norm(sub(c,context.target));
      if(!best||score<best.score){best={center:c,rectangle:rect,score};if(exactDomain)break}
    }
    if(!best)return null;
    return{role:'palace',partIndex:0,model,rectangle:best.rectangle,center:best.center,
      baseDimensions:[...base],dimensions:[w,d],renderedDimensions:[w,d],scale,symbolic:false,enlarged:scale>1+1e-7,
      canonicalRotation:context.rotation,rotationDegrees:Math.atan2(r[1],r[0])*180/Math.PI,widthAxis:r,depthAxis:s,
      setbacksApplied:true,footprintBasis:'uniformly-enlarged-conservative-dimensioned-envelope',actualArchitecturalOutlineVerified:false,
      centering:exactDomain?'feasible-center-region-centroid':'nearest-verified-feasible-component-center',feasibleCenters:domain,
      conceptualEnlargement:true};
  }
  function makeBase(site,config,status,label){
    const points=positive(site.parcel.points),envelope=Planner11.envelope(points,site.parcel),frame=Internal15.frame(site.parcel);
    return{version:13,site,parcel:site.parcel,division:config.division||'palace',parts:[points],values:[Math.round(site.areaSqm*100)],labels:[label],
      areas:[area(points)],ratios:[1],frontages:[envelope.rules.filter(e=>e.kind==='street').reduce((n,e)=>n+norm(sub(e.b,e.a)),0)],
      footprints:[],fits:[null],footprint:null,envelopes:[envelope],rules:[envelope.rules],frame,cuts:[],
      previewModel:config.palaceModel||null,modelFitStatus:'not-applicable',status,proposal:null,palaceShare:1,requestedPalaceShare:null,
      shareSource:'whole-net-land',flip:false,rotation:turn(config.rotation),landValid:site.areaSqm>0&&area(points)>EPS,
      landWarnings:site.parcel.approximate?[{code:'approximate-parcel-boundaries',blocking:false,messageAr:'حدود مخطط تقريبية تحتاج المطابقة والاعتماد.'}]:[],
      advisories:[],villaBuildingsAssumed:false,netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0,
      approved:false,requiresProjectApproval:true,setbacksApplied:true,approximate:true,
      customRequested:false,customEligible:false,expandedMassing:false,footprintScale:null,
      sourceToRender:Internal15.sourceToRender(site,site.renderParcel||site.brochureParcel||null)};
  }
  const cache=new Map();
  function plan(site,config={}){
    if(config.division!=='vacant'&&!config.mergedPalace)return Internal15.plan(site,config);
    if(!site?.parcel?.points?.length||!(Number(site.areaSqm)>0))throw new TypeError('A positive-area site and parcel polygon are required');
    const key=JSON.stringify([site.id,site.lots,site.merged,site.areaSqm,site.parcel,site.renderTransform,site.renderParcel,site.brochureParcel,site.memberCenters,config]);
    if(cache.has(key))return cache.get(key);
    if(config.division==='vacant'){
      const result=makeBase(site,{...config,division:'vacant'},'vacant','أرض فضاء');
      result.previewModel=null;result.modelDimensions=null;result.canConfirm=canConfirm(result);cache.set(key,result);return result;
    }
    const model=config.palaceModel||'A',result=makeBase(site,{...config,division:config.division||'palace'},'expanded-concept','القصر');
    result.expandedMassing=true;result.previewModel=model;
    result.mergedPalaceEligible=!!site.merged&&site.lots?.length>=2;
    result.originalBuiltArea=Number.isFinite(config.originalBuiltArea)?config.originalBuiltArea:null;
    result.baseModelDimensions=MODEL_SIZES15[model]?[...MODEL_SIZES15[model]]:null;
    result.enlargementPolicy='90-percent-of-available-uniform-increase-above-original';
    result.enlargementNoteAr='توسع كتلي تصوري موحد يحافظ على نسب النموذج؛ تُستخدم 90% من الزيادة الممكنة فوق الحجم الأصلي ويُترك 10% من هذه الزيادة هامشًا للتنسيق. المخططات التفصيلية والمساحات المعدلة تحتاج تصميمًا واعتمادًا.';
    if(!result.mergedPalaceEligible||result.division!=='palace'||!['A','B','C','NA','NB','NC'].includes(model)){
      result.modelFitStatus='not-fit';result.reason=!result.mergedPalaceEligible?'connected-merged-site-required':result.division!=='palace'?'merged-palace-requires-whole-land':'merged-palace-supports-A-B-C';
    }else{
      const context=geometryContext(site,result.rotation),base=fitUniform(context,model,1);
      if(!base){result.modelFitStatus='not-fit';result.reason='original-full-size-model-does-not-fit';result.maxSafeUniformScale=null}
      else{
        const [w,d]=MODEL_SIZES15[model],rs=context.part.map(p=>dot(p,context.r)),ss=context.part.map(p=>dot(p,context.s));
        let lo=1,hi=Math.min((Math.max(...rs)-Math.min(...rs))/w,(Math.max(...ss)-Math.min(...ss))/d,Math.sqrt(Math.max(0,context.env.area)/(w*d)));
        hi=Math.max(1,hi);let maxFit=base;
        for(let i=0;i<32;i++){const mid=(lo+hi)/2,candidate=fitUniform(context,model,mid);if(candidate){lo=mid;maxFit=candidate}else hi=mid}
        const chosenScale=1+.9*(lo-1),chosen=fitUniform(context,model,chosenScale)||maxFit;
        result.maxSafeUniformScale=lo;result.scaleSearch='fixed-canonical-angle-with-continuous-convex-feasibility-and-verified-concave-fallback';
        result.scaleSearchIsGlobalProof=false;result.footprintScale=chosen.scale;result.areaScalingFactor=chosen.scale**2;
        result.footprints=[chosen];result.fits=[chosen];result.footprint=chosen;result.modelDimensions=[...chosen.dimensions];
        result.modelFitStatus='fits';result.reason=null;
      }
    }
    result.canConfirm=canConfirm(result);if(cache.size>200)cache.clear();cache.set(key,result);return result;
  }
  function canConfirm(result){
    if(result?.status==='vacant')return !!result.landValid;
    if(result?.expandedMassing)return !!result.landValid&&!!result.mergedPalaceEligible&&result.division==='palace'&&result.modelFitStatus==='fits'&&result.footprints?.length===1;
    return Internal15.canConfirm(result);
  }
  function mergedSite(ids,all,deeds=[],adjacency={}){
    const lots=[...new Set(ids.map(Number))].sort((a,b)=>a-b),members=all.filter(p=>lots.includes(p.lot));
    if(lots.length<2||members.length!==lots.length||!Planner11.connected(members,adjacency))return null;
    // Do not turn an unselected enclosed property into merged land by discarding a hole.
    const rawRings=Planner11.clip(members.map(p=>positive(p.points)));
    if(rawRings.some(p=>signed(p)<-1e-5))return null;
    const site=Planner11.sites(lots,all,deeds,true,adjacency)[0];if(!site)return null;
    const origin=[Math.min(...members.flatMap(p=>p.points.map(q=>q[0]))),Math.min(...members.flatMap(p=>p.points.map(q=>q[1])))];
    const totalCents=members.reduce((n,p)=>n+Math.round(p.area_sqm*100),0),sumDrawn=members.reduce((n,p)=>n+area(p.points),0),metricScale=Math.sqrt((totalCents/100)/sumDrawn);
    site.id='merge-'+lots.join('-');site.title='الأراضي '+lots.join(' + ');site.areaSqm=totalCents/100;site.parcel.areaSqm=site.areaSqm;
    site.memberCenters=members.map(p=>{const c=center(p.points);return[(c[0]-origin[0])*metricScale,(c[1]-origin[1])*metricScale]});
    site.parcel.renderTransform={origin,scale:1/metricScale,rotation:0,localOrigin:[0,0]};site.customDesign=false;site.mergedPalace=true;
    return site;
  }
  return{plan,canConfirm,mergedSite,fitUniform,frame:Internal15.frame,singleSite:Internal15.singleSite,sourceToRender:Internal15.sourceToRender};
})();

const clone15=p=>p.map(q=>[...q]);
const positive15=p=>Internal15.signed(p)<0?clone15(p).reverse():clone15(p);
function originalParents15(all){
  const parents=new Map();
  for(const p of all){const parent=p.sourceParent||p;parents.set(parentLotOf(p),{...parent,lot:parentLotOf(p)})}
  return [...parents.values()];
}
function deeds15(value){return Array.isArray(value)?value:value?.parcels||[]}
function classify15(members){return members.every(p=>p.section==='A')?'A':members.every(p=>p.section==='B')?'B':members.every(p=>!p.section)?'whole':'mixed'}
function singleSite15(plot,all=[plot],deeds=[]){
  if(!plot||!unitId(plot))throw new TypeError('A land-unit identifier is required');
  const id=unitId(plot),section=plot.section||null;
  const site=plot.metricParcel?{id,title:plot.title||`القطعة ${id}`,lots:[id],areaSqm:plot.area_sqm,parcel:{...plot.metricParcel,points:clone15(plot.metricParcel.points)},merged:false,
    renderParcel:{points:clone15(plot.points),source:'brochure-subdivision-render-reference',approximate:true}}
    :Planner12.singleSite({...plot,lot:parentLotOf(plot)},originalParents15(all),deeds15(deeds));
  return {...site,id,title:plot.title||`القطعة ${id}`,lots:[id],parentLots:[parentLotOf(plot)],section,unitKind:section||'whole',
    sourceUnits:[plot],subdivision:plot.subdivision||null,netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0};
}
function connected15(items,adjacency={}){
  if(!Array.isArray(items)||new Set(items.map(unitId)).size<2)return false;
  const adj=adjacency.neighbors||adjacency,seen=new Set([unitId(items[0])]);
  let changed=true;
  while(changed){changed=false;for(const p of items){const id=unitId(p);if(seen.has(id))continue;
    if(items.some(q=>seen.has(unitId(q))&&(adj?.[unitId(q)]?.map(unitId).includes(id)||Planner11.sharedLength(p.points,q.points,.025)>.05))){seen.add(id);changed=true}
  }}
  return seen.size===new Set(items.map(unitId)).size;
}
function mergedSite15(ids,all,deeds=[],adjacency={}){
  const lots=[...new Set(ids.map(unitId).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  const members=lots.map(id=>all.find(p=>unitId(p)===id));
  if(lots.length<2||members.some(p=>!p)||!connected15(members,adjacency))return null;
  const raw=members.map(p=>positive15(p.points));
  let rings=Planner11.clip(raw);
  if(rings.some(p=>Internal15.signed(p)<-1e-5))return null;
  const origin=[Math.min(...raw.flatMap(p=>p.map(q=>q[0]))),Math.min(...raw.flatMap(p=>p.map(q=>q[1])))];
  const totalCents=members.reduce((n,p)=>n+Math.round(p.area_sqm*100),0),drawn=raw.reduce((n,p)=>n+Internal15.area(p),0),scale=Math.sqrt(totalCents/100/drawn);
  // The brochure has submillimetre display seams. Close only that source
  // tolerance; do not join separated sites or absorb an unselected hole.
  if(rings.filter(p=>Internal15.signed(p)>0).length!==1){
    const S=1e6,int=p=>p.map(q=>({X:Math.round(q[0]*S),Y:Math.round(q[1]*S)})),float=p=>p.map(q=>[q.X/S,q.Y/S]);
    const grow=new CL.ClipperOffset(2,.01),grown=[];grow.AddPaths(raw.map(int),CL.JoinType.jtMiter,CL.EndType.etClosedPolygon);grow.Execute(grown,.015*S);
    const joined=Planner11.clip(grown.map(float)),shrink=new CL.ClipperOffset(2,.01),closed=[];
    shrink.AddPaths(joined.map(int),CL.JoinType.jtMiter,CL.EndType.etClosedPolygon);shrink.Execute(closed,-.015*S);rings=closed.map(float);
  }
  if(rings.some(p=>Internal15.signed(p)<-1e-5)||rings.filter(p=>Internal15.signed(p)>0).length!==1)return null;
  const map=p=>[(p[0]-origin[0])*scale,(p[1]-origin[1])*scale],points=positive15(rings.find(p=>Internal15.signed(p)>0)).map(map);
  const sourceRules=[];
  for(const plot of members){
    const p=plot.metricParcel||Planner12.singleSite({...plot,lot:parentLotOf(plot)},originalParents15(all),deeds15(deeds).map(d=>({...d,verified:false}))).parcel;
    const toRaw=q=>[q[0]/p.scale+p.origin[0],q[1]/p.scale+p.origin[1]];
    for(const rule of p.edgeRules||[])if(rule.kind==='street')sourceRules.push({...rule,a:map(toRaw(rule.a)),b:map(toRaw(rule.b))});
  }
  const edgeRules=points.map((a,index)=>{const b=points[(index+1)%points.length],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const v=[b[0]-a[0],b[1]-a[1]],len=Math.hypot(...v);
    const road=sourceRules.filter(e=>{const w=[e.b[0]-e.a[0],e.b[1]-e.a[1]],l=Math.hypot(...w);return l>1e-6&&len>1e-6&&Math.abs((v[0]*w[1]-v[1]*w[0])/len/l)<.005&&Planner11.distance(mid,e.a,e.b)<.08}).sort((a,b)=>(b.width||0)-(a.width||0))[0];
    return road?{...road,a,b,index,confirmed:false}:{a,b,index,kind:'neighbor',width:null,label:'حد خارجي',source:'brochure-merged-units',confirmed:false};
  });
  const unitKind=classify15(members),transform={kind:'similarity',origin,scale:1/scale,rotation:0,localOrigin:[0,0],displayApproximate:true};
  const parcel={points,edgeRules,streetEdges:edgeRules.filter(e=>e.kind==='street').map(e=>e.index),
    streetWidths:Object.fromEntries(edgeRules.filter(e=>e.kind==='street').map(e=>[e.index,e.width])),
    source:'merged-source-land-units',approximate:true,areaSqm:totalCents/100,renderTransform:transform};
  return {id:'merge-'+lots.join('-'),title:'الأراضي '+lots.join(' + '),lots,parentLots:[...new Set(members.map(parentLotOf))],areaSqm:totalCents/100,
    parcel,merged:true,mergedPalace:unitKind!=='B',section:['A','B'].includes(unitKind)?unitKind:null,unitKind,sourceUnits:members,
    memberCenters:members.map(p=>map(Internal15.center(p.points))),renderTransform:transform,
    renderParcel:{points:clone15(rings.find(p=>Internal15.signed(p)>0)),source:'merged-brochure-units',approximate:true},
    netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0,customDesign:false};
}
function canonicalModel15(model,family){
  if(family==='none')return null;
  const id=String(model|| (family==='new'?'NA':'A'));
  return family==='new'?({A:'NA',B:'NB',C:'NC'}[id]||id):({NA:'A',NB:'B',NC:'C'}[id]||id);
}
function mark15(result,family){
  result.version=15;result.modelFamily=family;result.unitKind=result.site.unitKind||'whole';
  result.netAreaAlreadyExcludesServices=true;result.additionalServiceAreaDeductedSqm=0;
  if(family==='new'){
    result.modelMeasurement={...NEW_MODEL_MEASUREMENT15};
    for(const f of result.footprints||[]){f.measurementBasis=NEW_MODEL_MEASUREMENT15.basis;f.actualArchitecturalOutlineVerified=false;f.approved=false}
  }
  result.canConfirm=canConfirm15(result);return result;
}
function landOnly15(site,division){
  const base=Planner13.plan(site,{division:'vacant'});
  return {...base,version:15,division,status:division==='vacant'?'vacant':'villa-land',
    labels:[division==='vacant'?'أرض فضاء':'أرض للفلل'],previewModel:null,modelDimensions:null,
    intendedVillaLandCount:division==='vacant'?0:(site.sourceUnits?.filter(p=>p.section==='B').length||1),
    footprints:[],footprint:null,modelFitStatus:'not-applicable'};
}
function plan15(site,config={}){
  if(!site?.parcel?.points?.length||!(site.areaSqm>0))throw new TypeError('A positive-area site and parcel polygon are required');
  const kind=site.unitKind||site.section||'whole';
  const division=config.division||(kind==='B'?'villa-only':'palace');
  const family=familyForSite(site,{...config,division});
  if(division==='vacant'||division==='villa-only'){
    const result=landOnly15(site,division);
    if(kind==='A'){result.landValid=false;result.reason='north-A-is-reserved-for-new-palace-models'}
    return mark15(result,'none');
  }
  if(kind==='B'||kind==='A'&&division!=='palace'){
    const result=landOnly15(site,'villa-only');result.landValid=false;result.reason=kind==='B'?'south-B-has-no-palace-models':'north-A-palace-only';
    return mark15(result,'none');
  }
  const palaceModel=canonicalModel15(config.palaceModel,family),cfg={...config,division,palaceModel};
  if(family==='new'&&!['NA','NB','NC'].includes(palaceModel)){
    const result=landOnly15(site,'villa-only');result.landValid=false;result.reason='new-palace-model-NA-NB-NC-required';return mark15(result,'new');
  }
  if(site.merged){
    const result=Expanded15.plan(site,{...cfg,mergedPalace:true});return mark15(result,family);
  }
  if(family==='old')return mark15(Planner13.plan(site,cfg),'old');
  // On an ordinary whole plot, target roughly 1000m² of net palace land. The
  // proposal search enlarges that portion only when full-size geometry needs it.
  const automaticShare=!Number.isFinite(config.palaceShare)&&['one-villa','two-villas'].includes(division);
  if(automaticShare)cfg.palaceShare=Math.max(.0001,Math.min(.9999,1000/site.areaSqm));
  let result=Internal15.plan(site,cfg);
  if(automaticShare&&result.proposal){
    const proposed=result.proposal;
    result={...Internal15.plan(site,{...cfg,palaceShare:proposed.palaceShare}),requestedPalaceShare:null,
      shareSource:'near-1000-sqm-increased-to-fit-estimated-model',automaticShareAdjustment:{...proposed,applied:true},proposal:null};
  }else if(automaticShare)result={...result,requestedPalaceShare:null,shareSource:'near-1000-sqm-net-palace-land'};
  return mark15(result,'new');
}
function canConfirm15(result){
  if(!result?.landValid)return false;
  if(['vacant','villa-land'].includes(result.status))return true;
  if(result.expandedMassing)return !!result.mergedPalaceEligible&&result.division==='palace'&&result.modelFitStatus==='fits'&&result.footprints?.length===1;
  return Internal15.canConfirm(result);
}
export const Planner15=Object.freeze({plan:plan15,canConfirm:canConfirm15,singleSite:singleSite15,mergedSite:mergedSite15,connected:connected15,
  frame:Internal15.frame,sourceToRender:Internal15.sourceToRender,area:Internal15.area,center:Internal15.center,
  fitPalace:Internal15.fitPalace,minimumVillaLandSqm:200});
