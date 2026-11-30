// Model-aware conceptual land allocation. No default setbacks or garden-envelope constraints.
// All implementation names stay inside the IIFE for the offline concatenated bundle.
export const planModelAware=(()=>{
const cache=new WeakMap(),models={A:{dimensions:[21,24.7],shape:'H'},B:{dimensions:[21.6,26.1],shape:'courtyard'},C:{dimensions:[30,15],shape:'rectangle'},M700:{dimensions:[23,14],shape:'rectangle'},M500A:{dimensions:[19.4,12.2],shape:'rectangle'},M500B:{dimensions:[16.7,12.2],shape:'rectangle'}};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],cross=(a,b)=>a[0]*b[1]-a[1]*b[0],length=p=>Math.hypot(p[0],p[1]);
function signedArea(p){if(p.length<3)return 0;const o=p[0];let a=0;for(let i=1;i<p.length-1;i++)a+=cross(sub(p[i],o),sub(p[i+1],o));return a/2}
const area=p=>Math.abs(signedArea(p));
function centroid(p){const o=p[0];let x=0,y=0,s=0;for(let i=0;i<p.length;i++){const a=sub(p[i],o),b=sub(p[(i+1)%p.length],o),c=cross(a,b);s+=c;x+=(a[0]+b[0])*c;y+=(a[1]+b[1])*c}return Math.abs(s)>1e-14?[o[0]+x/(3*s),o[1]+y/(3*s)]:[...o]}
function range(p,k){let lo=Infinity,hi=-Infinity;for(const a of p){lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k])}return[lo,hi]}
function clean(p){const out=[];for(const q of p)if(!out.length||length(sub(q,out.at(-1)))>1e-9)out.push(q);if(out.length>1&&length(sub(out[0],out.at(-1)))<1e-9)out.pop();return out}
function edgeDistance(p,a,b){const e=sub(b,a),l2=dot(e,e),t=l2?Math.max(0,Math.min(1,dot(sub(p,a),e)/l2)):0;return length([p[0]-a[0]-e[0]*t,p[1]-a[1]-e[1]*t])}
function contains(p,poly,tol=1e-7){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i];if(edgeDistance(p,a,b)<=tol)return true;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside}return inside}
function segmentContained(a,b,poly){const e=sub(b,a),den=dot(e,e),ts=[0,1];for(let i=0;i<poly.length;i++){const c=poly[i],d=poly[(i+1)%poly.length],f=sub(d,c),div=cross(e,f),v=sub(c,a);if(Math.abs(div)>1e-10){const t=cross(v,f)/div,u=cross(v,e)/div;if(t>=-1e-9&&t<=1+1e-9&&u>=-1e-9&&u<=1+1e-9)ts.push(Math.max(0,Math.min(1,t)))}else if(Math.abs(cross(e,v))<=1e-7*length(e)){for(const q of [c,d]){const t=dot(sub(q,a),e)/den;if(t>0&&t<1)ts.push(t)}}}ts.sort((a,b)=>a-b);for(let i=1;i<ts.length;i++)if(ts[i]-ts[i-1]>1e-8){const t=(ts[i]+ts[i-1])/2;if(!contains([a[0]+t*e[0],a[1]+t*e[1]],poly))return false}return true}
function rectangleContained(rect,poly){return rect.every(p=>contains(p,poly))&&rect.every((p,i)=>segmentContained(p,rect[(i+1)%4],poly))}
function clipLinear(p,n,bound){const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],x=dot(n,a)-bound,y=dot(n,b)-bound,ia=x>=-1e-8,ib=y>=-1e-8;if(ia)out.push(a);if(ia!==ib){const t=x/(x-y);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}}return clean(out)}
function rectangle(center,r,s,w,d){return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>[center[0]+r[0]*w*x/2+s[0]*d*y/2,center[1]+r[1]*w*x/2+s[1]*d*y/2])}
function footprintRecord(modelId,c,r,s,scale=1){const m=models[modelId],[w,d]=m.dimensions;return{model:modelId,role:'palace',shape:m.shape,dimensions:[w,d],referenceDimensions:[w,d],renderedDimensions:[w*scale,d*scale],rectangle:rectangle(c,r,s,w*scale,d*scale),center:[...c],axisX:[...r],axisY:[...s],rotationDegrees:Math.atan2(r[1],r[0])*180/Math.PI,scale,symbolic:scale<1-1e-8,referenceOnly:true,setbacksApplied:false}}
function basisList(parcel){const p=parcel.points,sign=Math.sign(signedArea(p)),edges=p.map((a,i)=>{const e=sub(p[(i+1)%p.length],a),l=length(e);return{i,a,length:l,unit:e.map(v=>v/l)}}),roads=(parcel.streetEdges?.length?parcel.streetEdges.map(i=>edges[i]):edges).filter(Boolean).sort((a,b)=>b.length-a.length),out=[];for(const road of roads){if(out.some(b=>Math.abs(dot(b.along,road.unit))>.997))continue;const along=road.unit,sideEdge=edges.filter(e=>Math.abs(dot(e.unit,along))<.85).sort((a,b)=>b.length-a.length)[0];let side=sideEdge?[...sideEdge.unit]:[-along[1],along[0]];if(Math.sign(cross(along,side))!==sign)side=side.map(v=>-v);const det=cross(along,side);if(Math.abs(det)<.15)continue;const origin=road.a,local=p.map(q=>{const v=sub(q,origin);return[cross(v,side)/det,cross(along,v)/det]});out.push({origin,along:[...along],side,det,streetEdge:road.i,local});if(out.length===2)break}return out}
const world=(p,b)=>p.map(q=>[b.origin[0]+q[0]*b.along[0]+q[1]*b.side[0],b.origin[1]+q[0]*b.along[1]+q[1]*b.side[1]]);
function fitRectangle(poly,modelId,bases,preferred){
  const[w,d]=models[modelId].dimensions;if(area(poly)+1e-7<w*d)return null;
  if(preferred?.model===modelId&&!preferred.symbolic&&rectangleContained(preferred.rectangle,poly))return preferred;
  const origin=poly[0],p=poly.map(q=>sub(q,origin)),sign=Math.sign(signedArea(p)),directions=[];
  for(const b of bases)for(const u of [b.along,b.side])if(!directions.some(v=>Math.abs(dot(u,v))>.999999||Math.abs(dot(u,v))<1e-6))directions.push(u);
  for(const u of directions)for(const turned of [false,true]){
    const r=turned?[-u[1],u[0]]:u,s=[-r[1],r[0]],uv=p.map(q=>[dot(q,r),dot(q,s)]),[loX,hiX]=range(uv,0),[loY,hiY]=range(uv,1);
    if(hiX-loX+1e-7<w||hiY-loY+1e-7<d)continue;
    const toWorld=q=>[origin[0]+q[0]*r[0]+q[1]*s[0],origin[1]+q[0]*r[1]+q[1]*s[1]];
    const make=q=>{const c=toWorld(q),fit=footprintRecord(modelId,c,r,s);return rectangleContained(fit.rectangle,poly)?fit:null};
    let feasible=[[loX+w/2,loY+d/2],[hiX-w/2,loY+d/2],[hiX-w/2,hiY-d/2],[loX+w/2,hiY-d/2]];
    // Exact for convex polygons, conservative for concave polygons. No hull is substituted.
    for(let i=0;i<uv.length&&feasible.length;i++){const a=uv[i],e=sub(uv[(i+1)%uv.length],a),l=length(e);if(l<1e-10)continue;const n=[-sign*e[1]/l,sign*e[0]/l],support=Math.abs(n[0])*w/2+Math.abs(n[1])*d/2;feasible=clipLinear(feasible,n,dot(n,a)+support)}
    if(feasible.length){const c=area(feasible)>1e-10?centroid(feasible):feasible.reduce((a,q)=>[a[0]+q[0]/feasible.length,a[1]+q[1]/feasible.length],[0,0]),fit=make(c);if(fit)return fit}
    // Concavity may make the kernel empty although a valid rectangle exists elsewhere.
    const candidates=[],c=centroid(uv);candidates.push(c,[(loX+hiX)/2,(loY+hiY)/2]);
    for(const tx of [.5,.25,.75,0,1])for(const ty of [.5,.25,.75,0,1])candidates.push([loX+w/2+(hiX-loX-w)*tx,loY+d/2+(hiY-loY-d)*ty]);
    const important=uv.map((a,i)=>({a,l:length(sub(uv[(i+1)%uv.length],a))})).sort((a,b)=>b.l-a.l).slice(0,6);
    for(const {a}of important)for(const x of [-1,1])for(const y of [-1,1])candidates.push([a[0]+x*w/2,a[1]+y*d/2]);
    for(const q of candidates){if(q[0]<loX+w/2-1e-7||q[0]>hiX-w/2+1e-7||q[1]<loY+d/2-1e-7||q[1]>hiY-d/2+1e-7)continue;const fit=make(q);if(fit)return fit}
  }
  return null;
}
function symbolicPlacement(poly,modelId,basis){
  const origin=poly[0],r=basis.along,s=[-r[1],r[0]],uv=poly.map(q=>{const p=sub(q,origin);return[dot(p,r),dot(p,s)]}),[loX,hiX]=range(uv,0),[loY,hiY]=range(uv,1),candidates=[centroid(poly)];
  for(let i=0;i<11;i++)for(let j=0;j<11;j++){const x=loX+(hiX-loX)*(i+.5)/11,y=loY+(hiY-loY)*(j+.5)/11;candidates.push([origin[0]+r[0]*x+s[0]*y,origin[1]+r[1]*x+s[1]*y])}
  let best=null;
  for(const c of candidates){if(!contains(c,poly))continue;const clearance=Math.min(...poly.map((a,i)=>edgeDistance(c,a,poly[(i+1)%poly.length])));if(!best||clearance>best.clearance)best={center:c,clearance}}
  if(!best||best.clearance<=0)throw new Error('The conceptual palace polygon has no interior symbol position');
  const[w,d]=models[modelId].dimensions,scale=Math.min(.48,1.5*best.clearance/Math.hypot(w,d));const fit=footprintRecord(modelId,best.center,r,s,scale);
  if(!rectangleContained(fit.rectangle,poly))throw new Error('Symbol containment failed');return fit;
}
function clip(p,axis,cut,low=true){const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],ia=low?a[axis]<=cut:a[axis]>=cut,ib=low?b[axis]<=cut:b[axis]>=cut;if(ia)out.push(a);if(ia!==ib){const t=(cut-a[axis])/(b[axis]-a[axis]),q=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];q[axis]=cut;out.push(q)}}return clean(out)}
function intersects(a,b,c,d){const e=sub(b,a),f=sub(d,c),x=cross(e,sub(c,a)),y=cross(e,sub(d,a)),u=cross(f,sub(a,c)),v=cross(f,sub(b,c)),eps=1e-7*length(e),other=1e-7*length(f);if((x>eps&&y< -eps||x< -eps&&y>eps)&&(u>other&&v< -other||u< -other&&v>other))return true;if(Math.abs(x)<eps&&Math.abs(y)<eps){const l=length(e),r=e.map(v=>v/l),ta=dot(sub(c,a),r),tb=dot(sub(d,a),r);return Math.min(l,Math.max(ta,tb))-Math.max(0,Math.min(ta,tb))>1e-7}return false}
function simple(p){for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){if(j===i+1||i===0&&j===p.length-1)continue;if(intersects(p[i],p[(i+1)%p.length],p[j],p[(j+1)%p.length]))return false;if(length(sub(p[i],p[j]))<1e-8)return false}return true}
function compactness(p){const a=area(p),perimeter=p.reduce((s,q,i)=>s+length(sub(p[(i+1)%p.length],q)),0);return 4*Math.PI*a/(perimeter*perimeter)}
function contactForCell(parcel,b,cell){let total=0;const contacts=[];for(const i of parcel.streetEdges||[]){const a=b.local[i],q=b.local[(i+1)%b.local.length],e=sub(q,a);let lo=0,hi=1;for(const c of cell){if(Math.abs(e[c.axis])<1e-12){if(c.low?a[c.axis]>c.cut:a[c.axis]<c.cut){lo=1;hi=0;break}}else{const t=(c.cut-a[c.axis])/e[c.axis];if(c.low===(e[c.axis]>0))hi=Math.min(hi,t);else lo=Math.max(lo,t)}}lo=Math.max(lo,0);hi=Math.min(hi,1);if(hi-lo<=1e-8)continue;const len=length(sub(parcel.points[(i+1)%parcel.points.length],parcel.points[i]))*(hi-lo),segment=world([[a[0]+e[0]*lo,a[1]+e[1]*lo],[a[0]+e[0]*hi,a[1]+e[1]*hi]],b);total+=len;contacts.push({edgeIndex:i,length:len,segments:[segment]})}return{total,contacts}}
function candidateCuts(p,axis,b,modelId,preferred){const[lo,hi]=range(p,axis),span=hi-lo,values=Array.from({length:9},(_,i)=>lo+span*(.1+.1*i));for(const d of models[modelId].dimensions){const step=d/Math.abs(b.det);if(step<span)values.push(lo+step,hi-step)}if(preferred)for(const v of preferred.rectangle){const q=sub(v,b.origin),local=[cross(q,b.side)/b.det,cross(b.along,q)/b.det];if(local[axis]>lo+span*.03&&local[axis]<hi-span*.03)values.push(local[axis])}return values.sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>span*1e-7)}
function search(parcel,count,modelId,bases,preferred,needFit=true){
  const total=area(parcel.points),tol=total*1e-8;let best=null;
  function consider(local,cells,b,method,axis,cuts,splitSide){
    if(local.some(p=>p.length<3))return;const parts=local.map(p=>world(p,b)),areas=parts.map(area);if(areas.some(a=>a<=tol)||Math.abs(areas.reduce((s,a)=>s+a,0)-total)>tol*5)return;const q=parts.map(compactness),shape=3*(1-Math.min(...q))+(1-q.reduce((s,a)=>s+a,0)/count);if(best&&shape>best.score)return;
    const fronts=cells.map(c=>contactForCell(parcel,b,c));if((parcel.streetEdges?.length||0)>0&&fronts.some(f=>f.total<1e-5))return;const score=shape+.08*(1-Math.min(...fronts.map((f,i)=>Math.min(1,f.total/Math.sqrt(areas[i])))));if(best&&score>=best.score-1e-10)return;
    const palace=areas.reduce((a,n,i)=>n>areas[a]?i:a,0),fit=needFit?fitRectangle(parts[palace],modelId,bases,preferred):null;if(needFit&&!fit)return;if(local.some(p=>!simple(p)))return;
    best={parts,areas,fronts,b,method,axis,cuts:[...cuts],splitSide,score,palace,fit};
  }
  for(const b of bases)for(const axis of [0,1]){const cuts=candidateCuts(b.local,axis,b,modelId,preferred),halves=cuts.map(c=>[clip(b.local,axis,c),clip(b.local,axis,c,false)]);for(let i=0;i<cuts.length;i++){const c=cuts[i],low={axis,cut:c,low:true},high={axis,cut:c,low:false};if(count===2){consider(halves[i],[[low],[high]],b,'model-aware-parallel',axis,[c],null);continue}for(let j=i+1;j<cuts.length;j++)consider([halves[i][0],clip(halves[i][1],axis,cuts[j]),halves[j][1]],[[low],[high,{axis,cut:cuts[j],low:true}],[{axis,cut:cuts[j],low:false}]],b,'model-aware-parallel',axis,[c,cuts[j]],null);for(const side of [0,1]){const p=halves[i][side],whole=halves[i][1-side];if(p.length<3)continue;for(const second of candidateCuts(p,1-axis,b,modelId,null)){const splitCell=side===0?low:high,wholeCell=side===0?high:low;consider([whole,clip(p,1-axis,second),clip(p,1-axis,second,false)],[[wholeCell],[splitCell,{axis:1-axis,cut:second,low:true}],[splitCell,{axis:1-axis,cut:second,low:false}]],b,'model-aware-t',axis,[c,second],side)}}}}
  if(!best)return null;
  // Local cut refinement keeps the real selected-model fit as a hard candidate filter.
  for(let pass=0;pass<3;pass++){const snap={...best,cuts:[...best.cuts]},b=snap.b,[lo,hi]=range(b.local,snap.axis),step=(hi-lo)*.025/2**pass;for(let k=0;k<snap.cuts.length;k++)for(const sign of [-1,1]){const cuts=[...snap.cuts];cuts[k]+=sign*step;if(cuts[0]<=lo||cuts[0]>=hi||snap.method==='model-aware-parallel'&&cuts.length===2&&(cuts[1]<=cuts[0]||cuts[1]>=hi))continue;const axis=snap.axis,low={axis,cut:cuts[0],low:true},high={axis,cut:cuts[0],low:false},halves=[clip(b.local,axis,cuts[0]),clip(b.local,axis,cuts[0],false)];if(snap.method==='model-aware-parallel'){const parts=count===2?halves:[halves[0],clip(halves[1],axis,cuts[1]),clip(b.local,axis,cuts[1],false)],cells=count===2?[[low],[high]]:[[low],[high,{axis,cut:cuts[1],low:true}],[{axis,cut:cuts[1],low:false}]];consider(parts,cells,b,snap.method,axis,cuts,null)}else{const side=snap.splitSide,rest=halves[side],whole=halves[1-side],partCell=side===0?low:high,wholeCell=side===0?high:low;consider([whole,clip(rest,1-axis,cuts[1]),clip(rest,1-axis,cuts[1],false)],[[wholeCell],[partCell,{axis:1-axis,cut:cuts[1],low:true}],[partCell,{axis:1-axis,cut:cuts[1],low:false}]],b,snap.method,axis,cuts,side)}}}
  const order=best.parts.map((_,i)=>i).sort((a,b)=>best.areas[b]-best.areas[a]||a-b);return{parts:order.map(i=>best.parts[i]),areas:order.map(i=>best.areas[i]),frontages:order.map(i=>best.fronts[i].total),frontageContacts:order.map(i=>best.fronts[i].contacts),axisDirection:best.b.along,basis:{origin:best.b.origin,along:best.b.along,side:best.b.side,streetEdge:best.b.streetEdge},method:best.method,fit:best.fit};
}
return function planModelAware(parcel,count,modelId,options={}){
  if(!parcel?.points?.length||![1,2,3].includes(count)||!models[modelId])throw new TypeError('A parcel, count 1–3, and a known model ID are required');
  let saved=cache.get(parcel.points);if(!saved){saved=new Map();cache.set(parcel.points,saved)}const key=`${count}:${modelId}:${(parcel.streetEdges||[]).join(',')}`;if(saved.has(key))return saved.get(key);
  const bases=basisList(parcel);if(!bases.length)throw new Error('Parcel has no stable local boundary axis');const total=area(parcel.points);
  let base=options.basePlan;if(!base?.parts||base.parts.length!==count||base.parts.some(p=>!(area(p)>0))||Math.abs(base.parts.reduce((s,p)=>s+area(p),0)-total)>total*1e-6||base.parcel?.points!==parcel.points&&base.parts.some(p=>p.some(v=>!contains(v,parcel.points))))base=count===1?{parts:[parcel.points],areas:[total],method:'whole'}:search(parcel,count,modelId,bases,null,false);
  if(!base)throw new Error('No renderable base allocation was supplied or could be constructed');
  let chosen=base,fit=fitRectangle(base.parts[0],modelId,bases,null),changed=false;
  if(!fit&&count>1){const wholeFit=fitRectangle(parcel.points,modelId,bases,null);if(wholeFit){const improved=search(parcel,count,modelId,bases,wholeFit,true);if(improved){chosen=improved;fit=improved.fit;changed=true}}}
  const footprint=fit||symbolicPlacement(chosen.parts[0],modelId,bases[0]),result={status:'concept',source:parcel.source||'parcel',approximate:true,approved:false,parcel,modelId,parts:chosen.parts,areas:chosen.parts.map(area),frontages:chosen.frontages||base.frontages||[],frontageContacts:chosen.frontageContacts||base.frontageContacts||[],axisDirection:chosen.axisDirection||bases[0].along,basis:chosen.basis||{origin:bases[0].origin,along:bases[0].along,side:bases[0].side,streetEdge:bases[0].streetEdge},method:changed?chosen.method:`model-aware-${chosen.method||'base'}`,modelFitStatus:fit?'fits':'not-fit',footprint,symbolPlacement:fit?null:footprint,footprintFit:fit?[fit]:[],allocationAdjusted:changed,villaModelFitStatus:'not-established'};
  saved.set(key,result);return result;
};
})();
