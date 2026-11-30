import {planSubdivision} from 'marina19/geometry-v7.mjs';

// Brochure concepts only. All helpers are scoped for the standalone/offline bundle.
export const {conceptParcel,planConceptSubdivision}=(()=>{
const preparationCache=new WeakMap(),planCache=new WeakMap(),TAU4=4*Math.PI;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],cross=(a,b)=>a[0]*b[1]-a[1]*b[0],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],norm=p=>Math.hypot(p[0],p[1]);
function signedArea(p){if(p.length<3)return 0;const o=p[0];let sum=0;for(let i=1;i<p.length-1;i++)sum+=cross(sub(p[i],o),sub(p[i+1],o));return sum/2}
const area=p=>Math.abs(signedArea(p));
function center(p){const o=p[0];let x=0,y=0,s=0;for(let i=0;i<p.length;i++){const a=sub(p[i],o),b=sub(p[(i+1)%p.length],o),c=cross(a,b);s+=c;x+=(a[0]+b[0])*c;y+=(a[1]+b[1])*c}return Math.abs(s)>1e-16?[o[0]+x/(3*s),o[1]+y/(3*s)]:[...o]}
function clean(p,tol=1e-10){const out=[];for(const v of p)if(!out.length||norm(sub(v,out.at(-1)))>tol)out.push([...v]);if(out.length>1&&norm(sub(out[0],out.at(-1)))<=tol)out.pop();return out}
function extent(p,k){let lo=Infinity,hi=-Infinity;for(const q of p){lo=Math.min(lo,q[k]);hi=Math.max(hi,q[k])}return[lo,hi]}
function convex(p){const sign=Math.sign(signedArea(p));for(let i=0;i<p.length;i++)if(sign*cross(sub(p[(i+1)%p.length],p[i]),sub(p[(i+2)%p.length],p[(i+1)%p.length]))< -1e-8)return false;return true}
function edgesOf(points,lot){const c=center(points);return points.map((a,i)=>{const b=points[(i+1)%points.length],delta=sub(b,a),length=norm(delta);return{lot,i,a,b,delta,length,unit:delta.map(v=>v/length),center:c,minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),minY:Math.min(a[1],b[1]),maxY:Math.max(a[1],b[1])}})}
function preparation(allPlots){let cached=preparationCache.get(allPlots);if(cached)return cached;const rows=new Map(),edges=[];for(const plot of allPlots){const points=clean(plot.points),own=edgesOf(points,plot.lot);rows.set(plot.lot,{plot,points,edges:own});edges.push(...own)}cached={rows,edges,parcels:new Map()};preparationCache.set(allPlots,cached);return cached}
function sharedCoverage(edge,allEdges){
  const intervals=[],neighbors=new Set(),gap=.015;
  if(edge.length<.000001)return{fraction:0,neighbors:[]};
  for(const other of allEdges){
    if(other.lot===edge.lot||other.length<.000001||Math.abs(dot(edge.unit,other.unit))<.999)continue;
    if(other.maxX<edge.minX-gap||other.minX>edge.maxX+gap||other.maxY<edge.minY-gap||other.minY>edge.maxY+gap)continue;
    if(Math.abs(cross(edge.unit,sub(other.a,edge.a)))>gap||Math.abs(cross(edge.unit,sub(other.b,edge.a)))>gap)continue;
    // A true boundary neighbor lies on the opposite side; a nearby corner does not qualify.
    if(cross(edge.unit,sub(edge.center,edge.a))*cross(edge.unit,sub(other.center,edge.a))>=0)continue;
    const a=dot(sub(other.a,edge.a),edge.unit),b=dot(sub(other.b,edge.a),edge.unit),lo=Math.max(0,Math.min(a,b)),hi=Math.min(edge.length,Math.max(a,b));
    if(hi-lo>.001){intervals.push([lo,hi]);neighbors.add(other.lot)}
  }
  intervals.sort((a,b)=>a[0]-b[0]);let total=0,lo=null,hi=null;
  for(const p of intervals){if(lo===null){[lo,hi]=p}else if(p[0]<=hi+.001)hi=Math.max(hi,p[1]);else{total+=hi-lo;[lo,hi]=p}}
  if(lo!==null)total+=hi-lo;
  return{fraction:Math.min(1,total/edge.length),neighbors:[...neighbors].sort((a,b)=>a-b)};
}
function streetGroups(indices,lengths,n){const free=new Set(indices),groups=[];let start=indices.find(i=>!free.has((i-1+n)%n));if(start===undefined)return indices.length?[{edges:[...indices],length:indices.reduce((s,i)=>s+lengths[i],0)}]:[];let current=null;for(let k=0;k<n;k++){const i=(start+k)%n;if(free.has(i)){if(!current){current={edges:[],length:0};groups.push(current)}current.edges.push(i);current.length+=lengths[i]}else current=null}return groups}
function conceptParcel(plot,allPlots){
  if(!plot||!Array.isArray(plot.points)||!Array.isArray(allPlots))throw new TypeError('A brochure plot and the full plot array are required');
  const prepared=preparation(allPlots),known=prepared.parcels.get(plot.lot);if(known)return known;
  const row=prepared.rows.get(plot.lot)||{points:clean(plot.points),edges:edgesOf(clean(plot.points),plot.lot)},mapArea=area(row.points);
  if(!(mapArea>0)||!(Number(plot.area_sqm)>0))throw new TypeError('The brochure polygon and registered area must be positive');
  const xs=extent(row.points,0),ys=extent(row.points,1),origin=[xs[0],ys[0]],scale=Math.sqrt(Number(plot.area_sqm)/mapArea),points=row.points.map(p=>[(p[0]-origin[0])*scale,(p[1]-origin[1])*scale]);
  const coverage=row.edges.map(e=>sharedCoverage(e,prepared.edges)),lengths=row.edges.map(e=>e.length),neighbors=[...new Set(coverage.flatMap(c=>c.neighbors))].sort((a,b)=>a-b);
  // Exterior edges are candidates, not surveyed street declarations. Ignore tiny drawing stubs.
  const exteriorEdges=row.edges.filter((e,i)=>e.length>=.015&&coverage[i].fraction<.5).map(e=>e.i),exteriorSet=new Set(exteriorEdges),profile=plot.conceptFrontage;
  const profileIndices=key=>Array.isArray(profile?.[key])?[...new Set(profile[key])].filter(i=>Number.isInteger(i)&&exteriorSet.has(i)):[];
  const roadLikeEdges=profileIndices('roadLikeEdges'),parkLikeEdges=profileIndices('parkLikeEdges'),uncertainEdges=profileIndices('uncertainEdges'),hasRoadProfile=roadLikeEdges.length>0;
  const streetEdges=hasRoadProfile?roadLikeEdges:exteriorEdges,groups=streetGroups(streetEdges,lengths,points.length),exteriorGroups=streetGroups(exteriorEdges,lengths,points.length);
  const perimeter=points.reduce((s,p,i)=>s+norm(sub(points[(i+1)%points.length],p)),0),reference={northM:Number(plot.north_m),southM:Number(plot.south_m),eastM:Number(plot.east_m),westM:Number(plot.west_m)},boundarySum=Object.values(reference).reduce((s,n)=>s+(Number.isFinite(n)?n:0),0);
  const parcel={lot:plot.lot,points,streetEdges,exteriorEdges,roadLikeEdges,parkLikeEdges,uncertainEdges,streetLabels:Object.fromEntries(streetEdges.map(i=>[i,hasRoadProfile?'واجهة شارع مرجّحة من خريطة البروشور':'حد خارجي مرجّح من مخطط البروشور'])),source:'brochure',approximate:true,verified:false,areaSqm:Number(plot.area_sqm),scale,origin,orientation:'source-drawing-axes',convex:convex(points),geometryRepair:null,shapePreserved:true,sourceVertexCount:plot.points.length,streetInference:{type:hasRoadProfile?'map-inferred-road-frontages':'exterior-candidates',method:hasRoadProfile?'map-color-inference-and-neighbor-exclusion':'opposite-neighbor-segment-coverage',source:hasRoadProfile?(profile.source||'map-color-inference'):'brochure-neighbor-coverage',approximate:true,tentative:true,vehicleAccessVerified:false,neighborLots:neighbors,parallelCosine:.999,lineGapMapUnits:.015,tinyEdgeMapUnits:.015,edgeCoverage:coverage.map((c,i)=>({edgeIndex:i,sharedFraction:c.fraction,neighborLots:c.neighbors})),groups:groups.map(g=>({edgeIndices:g.edges,lengthM:g.length*scale})),exteriorGroups:exteriorGroups.map(g=>({edgeIndices:g.edges,lengthM:g.length*scale}))},approxMetricComparison:{scaleMethod:'uniform-area',referenceBoundaryLengthsM:reference,drawnPerimeterM:perimeter,referenceBoundarySumM:boundarySum,relativePerimeterDifference:boundarySum?(perimeter-boundarySum)/boundarySum:null,dimensionsUsedToDistortShape:false}};
  prepared.parcels.set(plot.lot,parcel);return parcel;
}
function clip(p,axis,cut,low=true){const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],insideA=low?a[axis]<=cut:a[axis]>=cut,insideB=low?b[axis]<=cut:b[axis]>=cut;if(insideA)out.push(a);if(insideA!==insideB){const t=(cut-a[axis])/(b[axis]-a[axis]),q=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];q[axis]=cut;out.push(q)}}return clean(out)}
function properIntersection(a,b,c,d,eps=1e-8){const ab=sub(b,a),cd=sub(d,c),c1=cross(ab,sub(c,a)),c2=cross(ab,sub(d,a)),a1=cross(cd,sub(a,c)),a2=cross(cd,sub(b,c));if(c1*c2< -eps*eps&&a1*a2< -eps*eps)return true;if(Math.abs(c1)<eps&&Math.abs(c2)<eps){const l=norm(ab);if(l<eps)return false;const u=ab.map(v=>v/l),x=dot(sub(c,a),u),y=dot(sub(d,a),u);return Math.min(l,Math.max(x,y))-Math.max(0,Math.min(x,y))>eps}return false}
function simple(p){for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){if(j===i+1||i===0&&j===p.length-1)continue;if(properIntersection(p[i],p[(i+1)%p.length],p[j],p[(j+1)%p.length]))return false;for(const a of [p[i],p[(i+1)%p.length]])for(const b of [p[j],p[(j+1)%p.length]])if(norm(sub(a,b))<1e-8)return false}return true}
function bases(parcel){const p=parcel.points,all=edgesOf(p,parcel.lot),roads=parcel.streetEdges.map(i=>all[i]).sort((a,b)=>b.length-a.length),out=[],sign=Math.sign(signedArea(p));for(const road of roads){if(out.some(b=>Math.abs(dot(b.along,road.unit))>.997))continue;const along=road.unit,sideEdge=all.filter(e=>Math.abs(dot(e.unit,along))<.85).sort((a,b)=>b.length-a.length)[0];let side=sideEdge?[...sideEdge.unit]:[-along[1],along[0]];if(Math.sign(cross(along,side))!==sign)side=side.map(v=>-v);const det=cross(along,side);if(Math.abs(det)<.15)continue;const origin=road.a,local=p.map(q=>{const v=sub(q,origin);return[cross(v,side)/det,cross(along,v)/det]});out.push({origin,along:[...along],side,det,streetEdge:road.i,local});if(out.length===3)break}return out}
const world=(p,b)=>p.map(q=>[b.origin[0]+q[0]*b.along[0]+q[1]*b.side[0],b.origin[1]+q[0]*b.along[1]+q[1]*b.side[1]]);
function cutsFor(p,axis){const[lo,hi]=extent(p,axis),span=hi-lo,values=Array.from({length:11},(_,i)=>lo+span*(.08+.084*i));const sorted=edgesOf(p,0).sort((a,b)=>b.length-a.length).slice(0,5);for(const e of sorted)for(const v of [e.a[axis],e.b[axis]])if(v>lo+span*.06&&v<hi-span*.06)values.push(v);return values.sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>span*1e-8)}
function frontage(parcel,b,cell){let total=0;const contacts=[];for(const i of parcel.streetEdges){const a=b.local[i],q=b.local[(i+1)%b.local.length],delta=sub(q,a);let lo=0,hi=1;for(const c of cell){const av=a[c.axis],dv=delta[c.axis];if(Math.abs(dv)<1e-12){if(c.low?av>c.cut:av<c.cut){lo=1;hi=0;break}}else{const t=(c.cut-av)/dv;if(c.low===dv>0)hi=Math.min(hi,t);else lo=Math.max(lo,t)}}lo=Math.max(0,lo);hi=Math.min(1,hi);if(hi-lo<=1e-8)continue;const length=norm(sub(parcel.points[(i+1)%parcel.points.length],parcel.points[i]))*(hi-lo),segment=world([[a[0]+delta[0]*lo,a[1]+delta[1]*lo],[a[0]+delta[0]*hi,a[1]+delta[1]*hi]],b);total+=length;contacts.push({edgeIndex:i,length,segments:[segment]})}return{total,contacts}}
function quality(p){const a=area(p),perimeter=p.reduce((s,v,i)=>s+norm(sub(p[(i+1)%p.length],v)),0);return{area:a,q:TAU4*a/(perimeter*perimeter)}}
function localPlan(parcel,count){
  const total=area(parcel.points),tol=total*1e-8,basisList=bases(parcel);let best=null;
  function consider(parts,cells,b,method,axis,cuts,splitSide){
    if(parts.some(p=>p.length<3))return;const q=parts.map(p=>quality(world(p,b)));if(q.some(x=>x.area<=tol)||Math.abs(q.reduce((s,x)=>s+x.area,0)-total)>tol*4)return;
    const shape=3*(1-Math.min(...q.map(x=>x.q)))+(1-q.reduce((s,x)=>s+x.q,0)/count);if(best&&shape>best.score)return;
    const fronts=cells.map(c=>frontage(parcel,b,c)),missing=fronts.filter(f=>f.total<=1e-5).length,score=shape+missing*4+.08*(1-Math.min(...fronts.map((f,i)=>Math.min(1,f.total/Math.sqrt(q[i].area)))));
    if(best&&score>=best.score-1e-10)return;if(parts.some(p=>!simple(p)))return;
    best={parts,cells,fronts,q,b,method,axis,cuts:[...cuts],splitSide,score,missing};
  }
  for(const b of basisList)for(const axis of [0,1]){
    const values=cutsFor(b.local,axis),halves=values.map(c=>[clip(b.local,axis,c),clip(b.local,axis,c,false)]);
    for(let i=0;i<values.length;i++){
      const c=values[i],low={axis,cut:c,low:true},high={axis,cut:c,low:false};
      if(count===2){consider(halves[i],[[low],[high]],b,'local-parallel',axis,[c],null);continue}
      for(let j=i+1;j<values.length;j++){const highCut={axis,cut:values[j],low:false},middleCut={axis,cut:values[j],low:true};consider([halves[i][0],clip(halves[i][1],axis,values[j]),halves[j][1]],[[low],[high,middleCut],[highCut]],b,'local-parallel',axis,[c,values[j]],null)}
      for(const splitSide of [0,1]){const remainder=halves[i][splitSide],whole=halves[i][1-splitSide];if(remainder.length<3)continue;for(const second of cutsFor(remainder,1-axis)){const a={axis:1-axis,cut:second,low:true},d={axis:1-axis,cut:second,low:false},wholeCell=splitSide===0?high:low,splitCell=splitSide===0?low:high;consider([whole,clip(remainder,1-axis,second),clip(remainder,1-axis,second,false)],[[wholeCell],[splitCell,a],[splitCell,d]],b,'local-t',axis,[c,second],splitSide)}}
    }
  }
  if(!best)throw new Error(`No connected concept partition found for brochure lot ${parcel.lot}`);
  for(let pass=0;pass<4;pass++){
    const snapshot={...best,cuts:[...best.cuts]},b=snapshot.b,[lo,hi]=extent(b.local,snapshot.axis),step=(hi-lo)*.03/2**pass;
    for(let k=0;k<snapshot.cuts.length;k++)for(const sign of [-1,1]){const cs=[...snapshot.cuts];cs[k]+=step*sign;if(cs[0]<=lo||cs[0]>=hi||snapshot.method==='local-parallel'&&cs.length>1&&(cs[1]<=cs[0]||cs[1]>=hi))continue;const axis=snapshot.axis,low={axis,cut:cs[0],low:true},high={axis,cut:cs[0],low:false},halves=[clip(b.local,axis,cs[0]),clip(b.local,axis,cs[0],false)];if(snapshot.method==='local-parallel'){const parts=count===2?halves:[halves[0],clip(halves[1],axis,cs[1]),clip(b.local,axis,cs[1],false)],cells=count===2?[[low],[high]]:[[low],[high,{axis,cut:cs[1],low:true}],[{axis,cut:cs[1],low:false}]];consider(parts,cells,b,snapshot.method,axis,cs,null)}else{const side=snapshot.splitSide,remainder=halves[side],whole=halves[1-side],splitCell=side===0?low:high,wholeCell=side===0?high:low;consider([whole,clip(remainder,1-axis,cs[1]),clip(remainder,1-axis,cs[1],false)],[[wholeCell],[splitCell,{axis:1-axis,cut:cs[1],low:true}],[splitCell,{axis:1-axis,cut:cs[1],low:false}]],b,snapshot.method,axis,cs,side)}}
  }
  const order=best.parts.map((_,i)=>i).sort((a,b)=>best.q[b].area-best.q[a].area||a-b),parts=order.map(i=>world(best.parts[i],best.b));
  return{parts,areas:parts.map(area),frontages:order.map(i=>best.fronts[i].total),frontageContacts:order.map(i=>best.fronts[i].contacts),method:best.method,axisDirection:best.b.along,basis:{origin:best.b.origin,along:best.b.along,side:best.b.side,streetEdge:best.b.streetEdge},streetConnection:best.missing?'partial-concept':'all-parts-connected',score:best.score};
}
function planConceptSubdivision(plot,allPlots,count){
  if(![1,2,3].includes(count))throw new RangeError('Concept subdivision count must be 1, 2, or 3');
  const parcel=conceptParcel(plot,allPlots);let cached=planCache.get(parcel);if(!cached){cached=new Map();planCache.set(parcel,cached)}if(cached.has(count))return cached.get(count);
  let result=null;
  // A small convex outline can reuse the footprint-capable engine. Curved/concave source
  // outlines remain untouched and use the connected local clipping search below.
  if(parcel.convex&&parcel.points.length<=12&&parcel.streetEdges.length<=6&&(count===1||parcel.streetInference.groups.length>1)){
    const lengthAt=i=>norm(sub(parcel.points[(i+1)%parcel.points.length],parcel.points[i]));
    const groups=parcel.streetInference.groups,referenceEdges=groups.length>1?groups.map(g=>g.edgeIndices.reduce((a,b)=>lengthAt(a)>=lengthAt(b)?a:b)):parcel.streetEdges.slice().sort((a,b)=>lengthAt(b)-lengthAt(a)).slice(0,3);
    const reference=planSubdivision(parcel.points,referenceEdges,count);if(reference.status==='planned')result={...reference,method:`reference-fit-${reference.method}`,modelFitStatus:'reference-footprint-fits'};
  }
  if(!result){if(count===1){const b=bases(parcel)[0],f=frontage(parcel,b,[]);result={parts:[parcel.points],areas:[area(parcel.points)],frontages:[f.total],frontageContacts:[f.contacts],method:'whole',axisDirection:b?.along||null,basis:b?{origin:b.origin,along:b.along,side:b.side,streetEdge:b.streetEdge}:null,streetConnection:'all-parts-connected',modelFitStatus:'not-established',footprintFit:[]}}else result={...localPlan(parcel,count),modelFitStatus:'not-established',footprintFit:[]}}
  result={...result,status:'concept',source:'brochure',approximate:true,approved:false,parcel,reason:null};cached.set(count,result);return result;
}
return{conceptParcel,planConceptSubdivision};
})();
