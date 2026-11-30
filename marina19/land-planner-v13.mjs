import {Planner12,MODEL_SIZES12} from 'marina19/land-planner-v12.mjs';
import {Planner11} from 'marina19/land-planner-v11.mjs';

export const MODEL_SIZES13=MODEL_SIZES12;
export const Planner13=(()=>{
  const EPS=1e-8,MARGIN=.004;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],mul=(p,n)=>p.map(x=>x*n);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],norm=p=>Math.hypot(...p);
  const area=p=>Planner12.area(p),signed=p=>Planner12.signed(p),center=p=>Planner12.center(p);
  const positive=p=>(signed(p)<0?[...p].reverse():p).map(q=>[...q]);
  const turn=n=>[0,90,180,270].includes((Number(n)%360+360)%360)?(Number(n)%360+360)%360:0;
  function axes(frame,rotation){const t=rotation*Math.PI/180,c=Math.cos(t),s=Math.sin(t);return{r:add(mul(frame.u,c),mul(frame.v,s)),s:add(mul(frame.u,-s),mul(frame.v,c))}}
  function rectangle(c,r,s,w,d){return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(c,add(mul(r,x*w/2),mul(s,y*d/2))))}
  function geometryContext(site,rotation){
    const part=positive(site.parcel.points),frame=Planner12.frame(site.parcel),{r,s}=axes(frame,rotation),env=Planner11.envelope(part,site.parcel);
    const xs=part.map(p=>p[0]),ys=part.map(p=>p[1]),bbox={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
    const fallback=[...env.rings.filter(p=>area(p)>1e-5).map(center),center(part),...(site.memberCenters||[])];
    // Fixed candidate locations preserve monotonicity during the uniform-scale search.
    const us=part.map(p=>dot(p,frame.u)),vs=part.map(p=>dot(p,frame.v)),lo=[Math.min(...us),Math.min(...vs)],hi=[Math.max(...us),Math.max(...vs)];
    for(let i=0;i<=12;i++)for(let j=0;j<=12;j++)fallback.push(add(mul(frame.u,lo[0]+(hi[0]-lo[0])*i/12),mul(frame.v,lo[1]+(hi[1]-lo[1])*j/12)));
    return{site,part,frame,r,s,rotation,env,bbox,fallback,target:center(part)};
  }
  function fitUniform(context,model,scale){
    const base=MODEL_SIZES13[model];if(!base||!(scale>=1))return null;
    const {part,frame,r,s,env,bbox}=context,[w,d]=base.map(n=>n*scale),sign=Math.sign(signed(part));
    let domain=[[bbox.minX,bbox.minY],[bbox.maxX,bbox.minY],[bbox.maxX,bbox.maxY],[bbox.minX,bbox.maxY]];
    for(let i=0;i<part.length&&domain.length;i++){
      const a=part[i],b=part[(i+1)%part.length],delta=sub(b,a),l=norm(delta);if(l<1e-7)continue;
      const n=[-delta[1]/l*sign,delta[0]/l*sign],support=w/2*Math.abs(dot(n,r))+d/2*Math.abs(dot(n,s));
      domain=Planner12.half(domain,n,dot(n,a)+(env.rules[i]?.metres||0)+MARGIN+support,false);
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
    const points=positive(site.parcel.points),envelope=Planner11.envelope(points,site.parcel),frame=Planner12.frame(site.parcel);
    return{version:13,site,parcel:site.parcel,division:config.division||'palace',parts:[points],values:[Math.round(site.areaSqm*100)],labels:[label],
      areas:[area(points)],ratios:[1],frontages:[envelope.rules.filter(e=>e.kind==='street').reduce((n,e)=>n+norm(sub(e.b,e.a)),0)],
      footprints:[],fits:[null],footprint:null,envelopes:[envelope],rules:[envelope.rules],frame,cuts:[],
      previewModel:config.palaceModel||null,modelFitStatus:'not-applicable',status,proposal:null,palaceShare:1,requestedPalaceShare:null,
      shareSource:'whole-net-land',flip:false,rotation:turn(config.rotation),landValid:site.areaSqm>0&&area(points)>EPS,
      landWarnings:site.parcel.approximate?[{code:'approximate-parcel-boundaries',blocking:false,messageAr:'حدود مخطط تقريبية تحتاج المطابقة والاعتماد.'}]:[],
      advisories:[],villaBuildingsAssumed:false,netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0,
      approved:false,requiresProjectApproval:true,setbacksApplied:true,approximate:true,
      customRequested:false,customEligible:false,expandedMassing:false,footprintScale:null,
      sourceToRender:Planner12.sourceToRender(site,site.renderParcel||site.brochureParcel||null)};
  }
  const cache=new Map();
  function plan(site,config={}){
    if(config.division!=='vacant'&&!config.mergedPalace)return Planner12.plan(site,config);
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
    result.baseModelDimensions=MODEL_SIZES13[model]?[...MODEL_SIZES13[model]]:null;
    result.enlargementPolicy='90-percent-of-available-uniform-increase-above-original';
    result.enlargementNoteAr='توسع كتلي تصوري موحد يحافظ على نسب النموذج؛ تُستخدم 90% من الزيادة الممكنة فوق الحجم الأصلي ويُترك 10% من هذه الزيادة هامشًا للتنسيق. المخططات التفصيلية والمساحات المعدلة تحتاج تصميمًا واعتمادًا.';
    if(!result.mergedPalaceEligible||result.division!=='palace'||!['A','B','C'].includes(model)){
      result.modelFitStatus='not-fit';result.reason=!result.mergedPalaceEligible?'connected-merged-site-required':result.division!=='palace'?'merged-palace-requires-whole-land':'merged-palace-supports-A-B-C';
    }else{
      const context=geometryContext(site,result.rotation),base=fitUniform(context,model,1);
      if(!base){result.modelFitStatus='not-fit';result.reason='original-full-size-model-does-not-fit';result.maxSafeUniformScale=null}
      else{
        const [w,d]=MODEL_SIZES13[model],rs=context.part.map(p=>dot(p,context.r)),ss=context.part.map(p=>dot(p,context.s));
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
    return Planner12.canConfirm(result);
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
  return{plan,canConfirm,mergedSite,fitUniform,frame:Planner12.frame,singleSite:Planner12.singleSite,sourceToRender:Planner12.sourceToRender};
})();
