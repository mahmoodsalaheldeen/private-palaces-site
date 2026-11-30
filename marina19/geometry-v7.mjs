// Conceptual subdivision of a convex deed polygon in metre coordinates.
// Standalone: no imports, display transforms, official-area substitutions, or legal frontage rules.
export const planSubdivision=(()=>{
const PI4=4*Math.PI;
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const length=a=>Math.hypot(a[0],a[1]);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

function signedPolygonArea(points){
  if(points.length<3)return 0;
  const o=points[0];let sum=0;
  for(let i=1;i<points.length-1;i++)sum+=cross(minus(points[i],o),minus(points[i+1],o));
  return sum/2;
}
const polygonArea=points=>Math.abs(signedPolygonArea(points));
function polygonCentroid(points){
  const o=points[0];let x=0,y=0,sum=0;
  for(let i=0;i<points.length;i++){
    const a=minus(points[i],o),b=minus(points[(i+1)%points.length],o),c=cross(a,b);
    x+=(a[0]+b[0])*c;y+=(a[1]+b[1])*c;sum+=c;
  }
  return Math.abs(sum)>1e-18?[o[0]+x/(3*sum),o[1]+y/(3*sum)]:[...o];
}
function isConvexPolygon(points,tolerance=1e-8){
  if(points.length<3)return false;
  const area=signedPolygonArea(points),sign=Math.sign(area);if(!sign)return false;
  for(let i=0;i<points.length;i++){
    const a=points[i],edge=minus(points[(i+1)%points.length],a),edgeLength=length(edge);
    if(edgeLength<=tolerance)return false;
    for(const p of points)if(sign*cross(edge,minus(p,a))< -tolerance*edgeLength)return false;
  }
  return true;
}
function clean(points,tolerance){
  const out=[];
  for(const p of points)if(!out.length||length(minus(p,out[out.length-1]))>tolerance)out.push(p);
  if(out.length>1&&length(minus(out[0],out[out.length-1]))<=tolerance)out.pop();
  return out;
}
function clipHalfPlane(points,axis,cut,low=true,tolerance=1e-10){
  const out=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const insideA=low?a[axis]<=cut:a[axis]>=cut,insideB=low?b[axis]<=cut:b[axis]>=cut;
    if(insideA)out.push(a);
    if(insideA!==insideB){const t=(cut-a[axis])/(b[axis]-a[axis]),p=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];p[axis]=cut;out.push(p)}
  }
  return clean(out,tolerance);
}
function extent(points,axis){let lo=Infinity,hi=-Infinity;for(const p of points){lo=Math.min(lo,p[axis]);hi=Math.max(hi,p[axis])}return[lo,hi]}
function quality(points){
  const area=polygonArea(points);let perimeter=0,diameter2=0;
  for(let i=0;i<points.length;i++){
    perimeter+=length(minus(points[(i+1)%points.length],points[i]));
    for(let j=i+1;j<points.length;j++){const dx=points[i][0]-points[j][0],dy=points[i][1]-points[j][1];diameter2=Math.max(diameter2,dx*dx+dy*dy)}
  }
  return{area,compactness:PI4*area/(perimeter*perimeter),widthQuality:area/diameter2};
}

/** Actual positive-length contact with the supplied original street edges only. */
function streetFrontage(part,original,streetEdges,tolerance=1e-7){
  const contacts=[];let total=0;
  for(const edgeIndex of streetEdges){
    const a=original[edgeIndex],b=original[(edgeIndex+1)%original.length],delta=minus(b,a),edgeLength=length(delta),unit=[delta[0]/edgeLength,delta[1]/edgeLength],intervals=[];
    for(let i=0;i<part.length;i++){
      const p=part[i],q=part[(i+1)%part.length];
      if(Math.abs(cross(unit,minus(p,a)))>tolerance||Math.abs(cross(unit,minus(q,a)))>tolerance)continue;
      const tp=(p[0]-a[0])*unit[0]+(p[1]-a[1])*unit[1],tq=(q[0]-a[0])*unit[0]+(q[1]-a[1])*unit[1];
      const lo=Math.max(0,Math.min(tp,tq)),hi=Math.min(edgeLength,Math.max(tp,tq));
      if(hi-lo>tolerance)intervals.push([lo,hi]);
    }
    intervals.sort((a,b)=>a[0]-b[0]);const merged=[];
    for(const interval of intervals){const last=merged[merged.length-1];if(last&&interval[0]<=last[1]+tolerance)last[1]=Math.max(last[1],interval[1]);else merged.push([...interval])}
    let contactLength=0;const segments=[];
    for(const [lo,hi]of merged){contactLength+=hi-lo;segments.push([[a[0]+unit[0]*lo,a[1]+unit[1]*lo],[a[0]+unit[0]*hi,a[1]+unit[1]*hi]])}
    if(contactLength>tolerance){contacts.push({edgeIndex,length:contactLength,segments});total+=contactLength}
  }
  return{total,contacts};
}
function basesFor(points,streets,tolerance){
  const bases=[],n=points.length;
  for(const edgeIndex of streets){
    const origin=points[edgeIndex],edge=minus(points[(edgeIndex+1)%n],origin),along=edge.map(v=>v/length(edge)),sides=[];
    // Traverse adjacent collinear fragments without changing the original edge indices.
    for(const direction of [-1,1])for(let step=0;step<n-1;step++){
      const current=direction<0?(edgeIndex-step+n)%n:(edgeIndex+1+step)%n,next=(current+direction+n)%n;
      const v=minus(points[next],points[current]),norm=length(v);
      if(norm>tolerance&&Math.abs(cross(along,v))/norm>.08){sides.push(v.map(x=>x/norm));break}
    }
    if(sides.length===2){const mean=[sides[0][0]+sides[1][0],sides[0][1]+sides[1][1]],norm=length(mean);if(norm>tolerance)sides.push(mean.map(x=>x/norm))}
    for(const side of sides){
      const det=cross(along,side);if(Math.abs(det)<.08)continue;
      const transformed=points.map(p=>{const d=minus(p,origin);return[cross(d,side)/det,cross(along,d)/det]});
      // Avoid duplicate bases while keeping the deterministic original-edge order.
      if(bases.some(b=>Math.abs(cross(b.along,along))<1e-8&&b.along[0]*along[0]+b.along[1]*along[1]>.999999&&Math.abs(cross(b.side,side))<1e-8&&b.side[0]*side[0]+b.side[1]*side[1]>.999999))continue;
      bases.push({origin,along,side,det,streetEdge:edgeIndex,transformed});
    }
  }
  return bases;
}
function levels(points,axis,physicalOffsets=[]){
  const[lo,hi]=extent(points,axis),span=hi-lo;
  const values=Array.from({length:11},(_,i)=>lo+span*(.08+i*.084));
  for(const p of points)if(p[axis]>lo+span*.06&&p[axis]<hi-span*.06)values.push(p[axis]);
  for(const d of physicalOffsets)if(d>0&&d<span){values.push(lo+d,hi-d)}
  values.sort((a,b)=>a-b);return values.filter((v,i)=>!i||v-values[i-1]>span*1e-7);
}
function fromBasis(poly,b){return poly.map(p=>[b.origin[0]+p[0]*b.along[0]+p[1]*b.side[0],b.origin[1]+p[0]*b.along[1]+p[1]*b.side[1]])}
function clipConstraint(poly,normal,bound,tolerance){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],a=normal[0]*p[0]+normal[1]*p[1]-bound,b=normal[0]*q[0]+normal[1]*q[1]-bound,insideA=a>=-tolerance,insideB=b>=-tolerance;
    if(insideA)out.push(p);
    if(insideA!==insideB){const t=a/(a-b);out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])}
  }
  return clean(out,tolerance);
}
// Exact fixed-orientation rectangle containment via convex Minkowski erosion.
// It checks the drawn footprint only: no setback, access, parking or approval is implied.
const palaceModels=[{model:'A',dimensions:[21,24.7]},{model:'B',dimensions:[21.6,26.1]},{model:'C',dimensions:[30,15]}];
const villaModels=[{model:'villa-16.7x12.2',dimensions:[16.7,12.2]},{model:'villa-19.4x12.2',dimensions:[19.4,12.2]}];
function fitFootprint(part,role,basis,tolerance,context){
  const models=role==='palace'?palaceModels.filter(m=>!context.palaceModel||m.model===context.palaceModel):villaModels;
  const origin=part[0],poly=part.map(p=>minus(p,origin)),sign=Math.sign(signedPolygonArea(poly)),constraints=[];
  // All original outer lines constrain every footprint, including original street setbacks
  // that can extend across a new internal parcel boundary.
  for(const outer of context.outer){const local=minus(outer.a,origin);constraints.push({normal:outer.normal,bound:outer.normal[0]*local[0]+outer.normal[1]*local[1]+outer.setbackM})}
  for(let i=0;i<part.length;i++){
    const a=part[i],b=part[(i+1)%part.length],edge=minus(b,a),norm=length(edge);
    const outer=context.outer.some(o=>Math.abs(cross(o.unit,minus(a,o.a)))<=tolerance*5&&Math.abs(cross(o.unit,minus(b,o.a)))<=tolerance*5);
    if(!outer){const normal=[-sign*edge[1]/norm,sign*edge[0]/norm],local=minus(a,origin);constraints.push({normal,bound:normal[0]*local[0]+normal[1]*local[1]+context.internalSetbackM})}
  }
  let buildable=poly;
  for(const {normal,bound}of constraints){buildable=clipConstraint(buildable,normal,bound,tolerance);if(!buildable.length)return null}
  const area=polygonArea(buildable);
  // Source layout gaps are an optional asymmetric envelope, not assumed/legal setbacks.
  // Apply them to the palace only; the rectangle still represents the building body.
  const layoutGaps=role==='palace'?context.layoutGapsM:null;
  const directions=[basis.along,basis.side].filter((u,i,all)=>!all.slice(0,i).some(v=>Math.abs(cross(u,v))<1e-8||Math.abs(u[0]*v[0]+u[1]*v[1])<1e-8));
  for(const {model,dimensions}of models){
    if(area+ tolerance<dimensions[0]*dimensions[1])continue;
    for(const base of directions)for(const rotated of [false,true]){
      const r=rotated?[-base[1],base[0]]:base,w=dimensions[0],d=dimensions[1],s=[-r[1],r[0]],projections=buildable.map(p=>[p[0]*r[0]+p[1]*r[1],p[0]*s[0]+p[1]*s[1]]);
      const xlo=-w/2-(layoutGaps?.left??0),xhi=w/2+(layoutGaps?.right??0),ylo=-d/2-(layoutGaps?.top??0),yhi=d/2+(layoutGaps?.bottom??0);
      const envelopeOffsets=layoutGaps?[[xlo,ylo],[xhi,ylo],[xhi,yhi],[xlo,yhi]].map(([x,y])=>[r[0]*x+s[0]*y,r[1]*x+s[1]*y]):null;
      const ex=extent(projections,0),ey=extent(projections,1);if(ex[1]-ex[0]+tolerance<xhi-xlo||ey[1]-ey[0]+tolerance<yhi-ylo)continue;
      let feasible=buildable;
      for(const {normal,bound}of constraints){
        const minimumOffset=envelopeOffsets?Math.min(...envelopeOffsets.map(p=>normal[0]*p[0]+normal[1]*p[1])):-(Math.abs(normal[0]*r[0]+normal[1]*r[1])*w/2+Math.abs(normal[0]*s[0]+normal[1]*s[1])*d/2);
        feasible=clipConstraint(feasible,normal,bound-minimumOffset,tolerance);if(!feasible.length)break;
      }
      if(!feasible.length)continue;
      const center=polygonArea(feasible)>tolerance*tolerance?polygonCentroid(feasible):feasible.reduce((v,p)=>[v[0]+p[0]/feasible.length,v[1]+p[1]/feasible.length],[0,0]);
      const rectangle=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>[origin[0]+center[0]+r[0]*w*x/2+s[0]*d*y/2,origin[1]+center[1]+r[1]*w*x/2+s[1]*d*y/2]);
      const layoutEnvelope=layoutGaps?envelopeOffsets.map(p=>[origin[0]+center[0]+p[0],origin[1]+center[1]+p[1]]):null;
      // Independently recheck corners after conversion back to potentially large deed coordinates.
      if((layoutEnvelope||rectangle).some(p=>part.some((a,i)=>sign*cross(minus(part[(i+1)%part.length],a),minus(p,a))< -tolerance*20*length(minus(part[(i+1)%part.length],a)))))continue;
      return{role,model,dimensions:[w,d],rectangle,layoutEnvelope,layoutGapsM:layoutGaps?{...layoutGaps}:null,layoutReferenceOnly:!!layoutGaps,origin:[...origin],centerLocal:[...center],center:[origin[0]+center[0],origin[1]+center[1]],feasibleCenterPolygonLocal:feasible.map(p=>[...p]),feasibleCenterPolygon:feasible.map(p=>[origin[0]+p[0],origin[1]+p[1]]),buildablePolygon:buildable.map(p=>[origin[0]+p[0],origin[1]+p[1]]),axisX:[...r],axisY:[...s],rotationDegrees:Math.atan2(r[1],r[0])*180/Math.PI,setbacksApplied:context.setbacksApplied,setbacks:{streetM:context.streetSetbackM,neighborM:context.neighborSetbackM,internalM:context.internalSetbackM}};
    }
  }
  return null;
}
function failure(reason){return{status:'needs-review',parts:[],areas:[],frontages:[],frontageContacts:[],footprintFit:[],axisDirection:null,basis:null,method:null,score:null,reason}}

/**
 * count is the total number of resulting parcels (1 palace; 2 palace+villa; 3 palace+2 villas).
 * No requested/fixed area ratios are used. The local search optimizes actual metre-space shape.
 * `planned` means a geometric concept, never an approved subdivision or building footprint.
 * options.palaceModel can restrict fit to A, B (including both projecting lobbies), or C.
 * Optional streetSetbackM/neighborSetbackM/internalSetbackM must be supplied together.
 * Absent values mean footprint-only (zero offsets, setbacksApplied:false), not a setback assertion.
 * Optional layoutGapsM {left,right,top,bottom} is a palace-only source layout envelope,
 * returned separately from its building rectangle and marked layoutReferenceOnly:true.
 */
return function planSubdivision(input,streetEdges,count,options={}){
  if(![1,2,3].includes(count))return failure('unsupported-count');
  if(!Array.isArray(input)||input.length<3||input.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])))return failure('invalid-polygon');
  const points=input.map(p=>[p[0],p[1]]);
  if(points.length>3&&points[0][0]===points[points.length-1][0]&&points[0][1]===points[points.length-1][1])points.pop();
  const x=extent(points,0),y=extent(points,1),scale=Math.max(x[1]-x[0],y[1]-y[0]);
  const tolerance=Math.max(scale*1e-8,1e-8),area=polygonArea(points),areaTolerance=Math.max(area*1e-9,1e-10);
  if(!scale||area<=areaTolerance||!isConvexPolygon(points,tolerance))return failure('non-convex-or-degenerate-polygon');
  if(!Array.isArray(streetEdges)||!streetEdges.length)return failure('street-edges-required');
  const streets=[...new Set(streetEdges)];
  if(streets.some(i=>!Number.isInteger(i)||i<0||i>=points.length))return failure('invalid-street-edge');
  if(!options||typeof options!=='object'||options.palaceModel&&!palaceModels.some(m=>m.model===options.palaceModel))return failure('invalid-model-option');
  const setbackKeys=['streetSetbackM','neighborSetbackM','internalSetbackM'],setbacksApplied=setbackKeys.some(k=>options[k]!==undefined);
  if(setbacksApplied&&setbackKeys.some(k=>!Number.isFinite(options[k])||options[k]<0))return failure('incomplete-or-invalid-setback-reference');
  const gapKeys=['left','right','top','bottom'],layoutGapsM=options.layoutGapsM===undefined?null:options.layoutGapsM;
  if(options.layoutGapsM!==undefined&&(!layoutGapsM||typeof layoutGapsM!=='object'||gapKeys.some(k=>!Number.isFinite(layoutGapsM[k])||layoutGapsM[k]<0)))return failure('incomplete-or-invalid-layout-gaps-reference');
  const sign=Math.sign(signedPolygonArea(points)),context={palaceModel:options.palaceModel||null,setbacksApplied,layoutGapsM,streetSetbackM:options.streetSetbackM??0,neighborSetbackM:options.neighborSetbackM??0,internalSetbackM:options.internalSetbackM??0};
  context.outer=points.map((a,i)=>{const edge=minus(points[(i+1)%points.length],a),norm=length(edge);return{a,unit:edge.map(v=>v/norm),normal:[-sign*edge[1]/norm,sign*edge[0]/norm],setbackM:streets.includes(i)?context.streetSetbackM:context.neighborSetbackM}});
  const bases=basesFor(points,streets,tolerance);if(!bases.length)return failure('no-stable-street-basis');
  if(count===1){let fit=null;for(const b of bases){fit=fitFootprint(points,'palace',b,tolerance,context);if(fit)break}if(!fit)return failure('no-fitting-palace-footprint');const frontage=streetFrontage(points,points,streets,tolerance);return{status:'planned',parts:[points],areas:[area],frontages:[frontage.total],frontageContacts:[frontage.contacts],footprintFit:[fit],axisDirection:null,basis:null,method:'whole',score:0,reason:null}}
  let best=null,hadStreetConnectedCandidate=false;
  function consider(localParts,basis,method,axis,cuts,splitSide){
    if(localParts.length!==count||localParts.some(p=>p.length<3))return;
    const localAreas=localParts.map(p=>polygonArea(p)*Math.abs(basis.det));
    if(localAreas.some(a=>a<=areaTolerance)||Math.abs(localAreas.reduce((a,b)=>a+b,0)-area)>areaTolerance*5)return;
    const parts=localParts.map(p=>fromBasis(p,basis)),qualities=parts.map(quality);
    const minCompact=Math.min(...qualities.map(q=>q.compactness)),meanCompact=qualities.reduce((s,q)=>s+q.compactness,0)/count,minWidth=Math.min(...qualities.map(q=>q.widthQuality));
    const frontages=parts.map(p=>streetFrontage(p,points,streets,tolerance));
    if(frontages.some(f=>f.total<=tolerance*10))return;
    hadStreetConnectedCandidate=true;
    // Footprints filter every street-connected candidate, not only a compactness winner.
    const palace=qualities.reduce((best,q,i)=>q.area>qualities[best].area?i:best,0),footprintFit=[];
    for(let i=0;i<parts.length;i++){const fit=fitFootprint(parts[i],i===palace?'palace':'villa',basis,tolerance,context);if(!fit)return;footprintFit.push(fit)}
    // Worst-shape quality has priority among feasible candidates. No area-share target is used.
    const shapeScore=3*(1-minCompact)+(1-meanCompact)+.8*(.5-minWidth);
    const frontageQuality=Math.min(...frontages.map((f,i)=>clamp(f.total/Math.sqrt(qualities[i].area),0,1)));
    const score=shapeScore+.12*(1-frontageQuality);
    if(best&&score>=best.score-1e-10)return;
    best={parts,qualities,frontages,footprintFit,basis,method,axis,cuts:[...cuts],splitSide,score};
  }
  function search(footprintAware=false){for(const b of bases){
    const p=b.transformed;
    const maxSetback=Math.max(context.streetSetbackM,context.neighborSetbackM,context.internalSetbackM),offsets=footprintAware?[...new Set([...palaceModels.filter(m=>!context.palaceModel||m.model===context.palaceModel),...villaModels].flatMap(m=>m.dimensions))].map(d=>(d+2*maxSetback)/Math.abs(b.det)):[];
    for(const axis of [0,1]){
      const candidates=levels(p,axis,offsets);
      const splits=candidates.map(c=>[clipHalfPlane(p,axis,c,true,tolerance),clipHalfPlane(p,axis,c,false,tolerance)]);
      if(count===2){for(let i=0;i<candidates.length;i++)consider(splits[i],b,'parallel',axis,[candidates[i]],null);continue}
      for(let i=0;i<candidates.length-1;i++)for(let j=i+1;j<candidates.length;j++){
        const middle=clipHalfPlane(splits[i][1],axis,candidates[j],true,tolerance);
        consider([splits[i][0],middle,splits[j][1]],b,'parallel',axis,[candidates[i],candidates[j]],null);
      }
      // T: one half remains whole; the other half is split along the second affine coordinate.
      // A rear parcel without an actual supplied street contact is rejected in consider().
      for(let i=0;i<candidates.length;i++)for(const splitSide of [0,1]){
        const remainder=splits[i][splitSide],whole=splits[i][1-splitSide];if(remainder.length<3)continue;
        for(const second of levels(remainder,1-axis,offsets))consider([whole,clipHalfPlane(remainder,1-axis,second,true,tolerance),clipHalfPlane(remainder,1-axis,second,false,tolerance)],b,'t',axis,[candidates[i],second],splitSide);
      }
    }
  }}
  search();if(!best)search(true);
  if(!best)return failure(hadStreetConnectedCandidate?'no-footprint-fitting-subdivision-found':'no-street-connected-subdivision-found');
  // Refine the selected topology locally in projection coordinates, without fixed area percentages.
  const b=best.basis,[lo,hi]=extent(b.transformed,best.axis),span=hi-lo;
  for(let pass=0;pass<5;pass++){
    const snapshot={...best,cuts:[...best.cuts]},step=span*.035/2**pass;
    for(let index=0;index<snapshot.cuts.length;index++)for(const offset of [-step,step]){
      const cuts=[...snapshot.cuts];cuts[index]+=offset;
      if(snapshot.method==='parallel'){
        if(cuts[0]<=lo+tolerance||cuts[cuts.length-1]>=hi-tolerance||cuts.length===2&&cuts[1]-cuts[0]<=tolerance)continue;
        const low=clipHalfPlane(b.transformed,snapshot.axis,cuts[0],true,tolerance),high=clipHalfPlane(b.transformed,snapshot.axis,cuts[0],false,tolerance);
        const pieces=count===2?[low,high]:[low,clipHalfPlane(high,snapshot.axis,cuts[1],true,tolerance),clipHalfPlane(b.transformed,snapshot.axis,cuts[1],false,tolerance)];
        consider(pieces,b,'parallel',snapshot.axis,cuts,null);
      }else{
        const halves=[clipHalfPlane(b.transformed,snapshot.axis,cuts[0],true,tolerance),clipHalfPlane(b.transformed,snapshot.axis,cuts[0],false,tolerance)],remainder=halves[snapshot.splitSide],whole=halves[1-snapshot.splitSide];
        consider([whole,clipHalfPlane(remainder,1-snapshot.axis,cuts[1],true,tolerance),clipHalfPlane(remainder,1-snapshot.axis,cuts[1],false,tolerance)],b,'t',snapshot.axis,cuts,snapshot.splitSide);
      }
    }
  }
  const order=best.parts.map((_,i)=>i).sort((i,j)=>best.qualities[j].area-best.qualities[i].area||i-j);
  const parts=order.map(i=>best.parts[i]),areas=parts.map(polygonArea),frontageData=order.map(i=>best.frontages[i]);
  if(Math.abs(areas.reduce((s,a)=>s+a,0)-area)>areaTolerance*8||parts.some(p=>!isConvexPolygon(p,tolerance)))return failure('numeric-validation-failed');
  return{status:'planned',parts,areas,frontages:frontageData.map(f=>f.total),frontageContacts:frontageData.map(f=>f.contacts),footprintFit:order.map(i=>best.footprintFit[i]),axisDirection:[...b.along],basis:{origin:[...b.origin],along:[...b.along],side:[...b.side],streetEdge:b.streetEdge},method:best.method,score:best.score,reason:null};
};
})();
