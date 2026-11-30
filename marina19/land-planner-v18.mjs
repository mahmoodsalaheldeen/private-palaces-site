import {Planner16} from 'marina19/land-planner-v16.mjs';
import {Planner11} from 'marina19/land-planner-v11.mjs';
import {Planner12} from 'marina19/land-planner-v12.mjs';
import {ClipperLib as CL} from 'marina19/clipper-v11.mjs';
import {unitId,parentLotOf} from 'marina19/land-units-v15.mjs';

// A source-edge cut may land between the old clipper's 0.001 map-unit grid
// points. Unioning many such cuts on that grid could invent a negative sliver
// and reject a valid connected group. Keep the same source seam tolerance and
// the hole safeguards, but use the original merge offset's 1e-6 grid throughout.
export const Planner18=(()=>{
 const S=1e6,clone=p=>p.map(q=>[...q]);
 const positive=p=>Planner11.signed(p)<0?clone(p).reverse():clone(p);
 const integer=p=>p.map(q=>({X:Math.round(q[0]*S),Y:Math.round(q[1]*S)}));
 const decimal=p=>p.map(q=>[q.X/S,q.Y/S]);
 function union(subject){
  const c=new CL.Clipper(),out=[];c.StrictlySimple=true;
  c.AddPaths(subject.map(integer),CL.PolyType.ptSubject,true);
  c.Execute(CL.ClipType.ctUnion,out,CL.PolyFillType.pftNonZero,CL.PolyFillType.pftNonZero);
  return out.map(decimal).filter(p=>p.length>=3&&Math.abs(Planner11.signed(p))>1e-10);
 }
 function parentsOf(all){
  const parents=new Map();
  for(const p of all){const parent=p.sourceParent||p;parents.set(parentLotOf(p),{...parent,lot:parentLotOf(p)})}
  return [...parents.values()];
 }
 function unionParts(members){
  const selected=new Map(members.map(p=>[unitId(p),p])),consumed=new Set(),parts=[];
  for(const plot of members){
   const id=unitId(plot);if(consumed.has(id))continue;
   const sibling=plot.section?selected.get(parentLotOf(plot)+(plot.section==='A'?'B':'A')):null;
   const source=plot.sourceParent;
   // Selecting both complete halves selects precisely their original parent.
   // Use that unchanged source outline directly rather than introduce two new
   // cut intersections into the union's integer grid. Source notches stay intact.
   if(sibling&&source?.points?.length&&sibling.sourceParent===source&&
    plot.subdivision?.version===18&&sibling.subdivision?.version===18&&
    Math.round((plot.area_sqm+sibling.area_sqm)*100)===Math.round(source.area_sqm*100)){
    parts.push(positive(source.points));consumed.add(id);consumed.add(unitId(sibling));
   }else{parts.push(positive(plot.points));consumed.add(id)}
  }
  return parts;
 }
 function mergedSite(ids,all,deeds=[],adjacency={}){
  const lots=[...new Set(ids.map(unitId).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  const members=lots.map(id=>all.find(p=>unitId(p)===id));
  if(lots.length<2||members.some(p=>!p)||!Planner16.connected(members,adjacency))return null;
  const raw=unionParts(members);
  let rings=union(raw);
  // An actual excluded/enclosed property stays a hole and cannot be acquired
  // by merging its surrounding neighbours. Reject before any seam closure.
  if(rings.some(p=>Planner11.signed(p)<-1e-10))return null;
  const origin=[Math.min(...raw.flatMap(p=>p.map(q=>q[0]))),Math.min(...raw.flatMap(p=>p.map(q=>q[1])))];
  const totalCents=members.reduce((n,p)=>n+Math.round(p.area_sqm*100),0);
  const drawn=raw.reduce((n,p)=>n+Planner16.area(p),0),scale=Math.sqrt(totalCents/100/drawn);
  if(!(drawn>0)||!Number.isFinite(scale))return null;
  if(rings.filter(p=>Planner11.signed(p)>0).length!==1){
   const grow=new CL.ClipperOffset(2,.01),grown=[];
   grow.AddPaths(raw.map(integer),CL.JoinType.jtMiter,CL.EndType.etClosedPolygon);
   grow.Execute(grown,.015*S);
   const joined=union(grown.map(decimal)),shrink=new CL.ClipperOffset(2,.01),closed=[];
   shrink.AddPaths(joined.map(integer),CL.JoinType.jtMiter,CL.EndType.etClosedPolygon);
   shrink.Execute(closed,-.015*S);rings=closed.map(decimal);
  }
  if(rings.some(p=>Planner11.signed(p)<-1e-10)||rings.filter(p=>Planner11.signed(p)>0).length!==1)return null;
  const renderPoints=rings.find(p=>Planner11.signed(p)>0);
  const map=p=>[(p[0]-origin[0])*scale,(p[1]-origin[1])*scale],points=positive(renderPoints).map(map);
  const sourceRules=[],deedList=Array.isArray(deeds)?deeds:deeds?.parcels||[];
  for(const plot of members){
   const p=plot.metricParcel||Planner12.singleSite({...plot,lot:parentLotOf(plot)},parentsOf(all),deedList.map(d=>({...d,verified:false}))).parcel;
   const toRaw=q=>[q[0]/p.scale+p.origin[0],q[1]/p.scale+p.origin[1]];
   for(const rule of p.edgeRules||[])if(rule.kind==='street')
    sourceRules.push({...rule,a:map(toRaw(rule.a)),b:map(toRaw(rule.b))});
  }
  const edgeRules=points.map((a,index)=>{
   const b=points[(index+1)%points.length],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   const v=[b[0]-a[0],b[1]-a[1]],len=Math.hypot(...v);
   const road=sourceRules.filter(e=>{
    const w=[e.b[0]-e.a[0],e.b[1]-e.a[1]],l=Math.hypot(...w);
    return l>1e-6&&len>1e-6&&Math.abs((v[0]*w[1]-v[1]*w[0])/len/l)<.005&&Planner11.distance(mid,e.a,e.b)<.08;
   }).sort((a,b)=>(b.width||0)-(a.width||0))[0];
   return road?{...road,a,b,index,confirmed:false}:
    {a,b,index,kind:'neighbor',width:null,label:'حد خارجي',source:'brochure-merged-units',confirmed:false};
  });
  const unitKind=members.every(p=>p.section==='A')?'A':members.every(p=>p.section==='B')?'B':members.every(p=>!p.section)?'whole':'mixed';
  const transform={kind:'similarity',origin,scale:1/scale,rotation:0,localOrigin:[0,0],displayApproximate:true};
  const parcel={points,edgeRules,streetEdges:edgeRules.filter(e=>e.kind==='street').map(e=>e.index),
   streetWidths:Object.fromEntries(edgeRules.filter(e=>e.kind==='street').map(e=>[e.index,e.width])),
   source:'merged-source-land-units',approximate:true,areaSqm:totalCents/100,renderTransform:transform};
  return {id:'merge-'+lots.join('-'),title:'الأراضي '+lots.join(' + '),lots,
   parentLots:[...new Set(members.map(parentLotOf))],areaSqm:totalCents/100,
   parcel,merged:true,mergedPalace:unitKind!=='B',section:['A','B'].includes(unitKind)?unitKind:null,unitKind,sourceUnits:members,
   memberCenters:members.map(p=>map(Planner16.center(p.points))),renderTransform:transform,
   renderParcel:{points:clone(renderPoints),source:'merged-brochure-units',approximate:true},
   netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0,customDesign:false,
   mergedConstructionAreaPolicy:'determine-after-custom-design-no-automatic-sum'};
 }
 return Object.freeze({...Planner16,mergedSite});
})();
