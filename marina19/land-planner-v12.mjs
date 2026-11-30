import {Planner11,MODEL_SIZES} from 'marina19/land-planner-v11.mjs';

// Palace dimensions only. A villa is a land portion; no villa building is assumed.
export const MODEL_SIZES12=Object.freeze(Object.fromEntries(Object.entries(MODEL_SIZES).map(([id,size])=>[id,Object.freeze([...size])])));
export const Planner12=(()=>{
  const EPS=1e-8,FIT_MARGIN=.004,MIN_VILLA_CENTS=20000;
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
    const dimensions=MODEL_SIZES12[model];if(!dimensions||part.length<3)return null;
    const [w,d]=dimensions,{r,s}=axes(f,rotation),rules=Planner11.rulesFor(part,parcel),xs=part.map(p=>p[0]),ys=part.map(p=>p[1]);
    let domain=[[Math.min(...xs),Math.min(...ys)],[Math.max(...xs),Math.min(...ys)],[Math.max(...xs),Math.max(...ys)],[Math.min(...xs),Math.max(...ys)]];
    const sign=Math.sign(signed(part));
    for(let i=0;i<part.length&&domain.length;i++){
      const a=part[i],b=part[(i+1)%part.length],delta=sub(b,a),l=norm(delta);if(l<1e-7)continue;
      const inward=[-delta[1]/l*sign,delta[0]/l*sign],support=w/2*Math.abs(dot(inward,r))+d/2*Math.abs(dot(inward,s));
      domain=half(domain,inward,dot(inward,a)+(rules[i]?.metres||0)+FIT_MARGIN+support,false);
    }
    const candidates=domain.length&&area(domain)>1e-12?[center(domain)]:[];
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
      modelDimensions:MODEL_SIZES12[cfg.palaceModel]?[...MODEL_SIZES12[cfg.palaceModel]]:null,
      sourceToRender:sourceToRender(site,site.renderParcel||site.brochureParcel||null)};
    result.canConfirm=canConfirm(result);if(cache.size>300)cache.clear();cache.set(key,result);return result;
  }
  function canConfirm(plan){return !!plan?.landValid&&(plan.status==='land-only'||plan.customRequested&&plan.customEligible||plan.modelFitStatus==='fits')}
  return{plan,frame,canConfirm,fitPalace,sourceToRender,singleSite,area,signed,center,half,areaCut,minimumVillaLandSqm:200};
})();
