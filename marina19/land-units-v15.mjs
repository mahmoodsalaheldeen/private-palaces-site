import {Planner11} from 'marina19/land-planner-v11.mjs';
import {Planner12} from 'marina19/land-planner-v12.mjs';

export const SPLIT_PARENT_LOTS15=Object.freeze(Array.from({length:10},(_,i)=>871+i));
export const NORTH_DEPTH_M15=28.55;
const clone=p=>p.map(q=>[...q]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];

export function unitId(value){
  const v=value&&typeof value==='object'?(value.id??value.lot):value;
  if(v===null||v===undefined)return '';
  const id=String(v).trim().toUpperCase();
  return /^\d+[AB]?$/.test(id)?id:'';
}
export function parentLotOf(value){
  if(value&&typeof value==='object'&&Number.isInteger(value.parentLot))return value.parentLot;
  const id=unitId(value);return id?Number(id.replace(/[AB]$/,'')):null;
}
export function familyForSite(site,cfg={}){
  const kind=site?.unitKind??(site?.section||'whole');
  if(kind==='B'||['vacant','villa-only','villas-only'].includes(cfg.division))return 'none';
  if(kind==='A')return 'new';
  if(site?.merged||kind==='mixed')return 'old';
  return ['one-villa','two-villas'].includes(cfg.division)?'new':'old';
}

// Street widths come from the deed map. The display shape stays the brochure
// polygon, including its service notches and corner chamfers. These are proposed
// units, not cadastral boundaries or approved subdivision instruments.
function parentReference(plot,all,deeds){
  const unverified=deeds.map(d=>({...d,verified:false}));
  const site=Planner12.singleSite({...plot,lot:Number(plot.lot)},all,unverified);
  const parcel={...site.parcel,points:clone(site.parcel.points)};
  const corner=Number(plot.lot)===871?{0:20,1:20,2:18,3:60,4:60}:Number(plot.lot)===880?{0:60,1:60,2:25,3:25,4:20}
    :Number(plot.lot)===876?{1:60,4:20}:Number(plot.lot)===877?{0:20,1:20,4:60,5:60}:null;
  if(corner){
    parcel.streetWidths={...corner};parcel.streetEdges=Object.keys(corner).map(Number);
    parcel.edgeRules=parcel.points.map((a,i)=>({a,b:parcel.points[(i+1)%parcel.points.length],index:i,
      kind:corner[i]?'street':'neighbor',width:corner[i]||null,
      label:corner[i]?`شارع بعرض ${corner[i]} م`:'حد جار',source:corner[i]?'deed-street-width-brochure-edge-correspondence':'brochure',confirmed:false}));
  }
  parcel.renderTransform={kind:'similarity',origin:[...parcel.origin],localOrigin:[0,0],scale:1/parcel.scale,rotation:0,displayApproximate:true};
  return parcel;
}
function childParcel(points,parent,areaSqm){
  const edgeRules=Planner11.rulesFor(points,parent).map(e=>({...e,confirmed:false}));
  return {...parent,points:clone(points),edgeRules,
    streetEdges:edgeRules.filter(e=>e.kind==='street').map(e=>e.index),
    streetWidths:Object.fromEntries(edgeRules.filter(e=>e.kind==='street').map(e=>[e.index,e.width])),
    streetLabels:Object.fromEntries(edgeRules.filter(e=>e.kind==='street').map(e=>[e.index,e.label])),
    areaSqm,source:'proposed-subdivision-of-brochure-source-polygon',approximate:true,verified:false,
    approved:false,netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0};
}

export function buildLandUnits(parentsInput,deedsInput=[],parentAdjacency={}){
  const parents=Array.isArray(parentsInput)?parentsInput:parentsInput?.plots||[];
  const deeds=Array.isArray(deedsInput)?deedsInput:deedsInput?.parcels||[];
  const original=parents.map(p=>({...p,lot:Number(p.lot)})),plots=[],splits=[];
  for(const parent of original){
    const parentLot=Number(parent.lot),base={...parent,id:String(parentLot),lot:String(parentLot),parentLot,section:null,unitKind:'whole',title:`القطعة ${parentLot}`};
    if(!SPLIT_PARENT_LOTS15.includes(parentLot)){plots.push(base);continue}
    const metric=parentReference(parent,original,deeds),frame=Planner12.frame(metric);
    if(frame.mainStreetWidth!==60)throw new Error(`North 60m frontage missing for ${parentLot}`);
    const threshold=dot(frame.origin,frame.v)+NORTH_DEPTH_M15;
    const north=Planner12.half(metric.points,frame.v,threshold,true),south=Planner12.half(metric.points,frame.v,threshold,false);
    if(north.length<3||south.length<3||Planner12.area(north)<=0||Planner12.area(south)<=0)throw new Error(`Invalid subdivision ${parentLot}`);
    const total=Math.round(parent.area_sqm*100),aCents=Math.round(total*Planner12.area(north)/Planner12.area(metric.points));
    const sourceDeed=deeds.find(d=>Number(d.lot)===parentLot);
    for(const [section,points,cents] of [['A',north,aCents],['B',south,total-aCents]]){
      const id=`${parentLot}${section}`,areaSqm=cents/100,parcel=childParcel(points,metric,areaSqm);
      const raw=points.map(p=>[p[0]/metric.scale+metric.origin[0],p[1]/metric.scale+metric.origin[1]]);
      const depths=points.map(p=>dot(sub(p,frame.origin),frame.v));
      plots.push({...base,id,lot:id,parentLot,section,unitKind:section,title:`القطعة ${parentLot} · ${section}`,
        label:id,area_sqm:areaSqm,parentNetArea:parent.area_sqm,parentAreaSqm:parent.area_sqm,
        points:raw,center:Planner12.center(raw),metricParcel:parcel,sourceParent:parent,
        depthM:section==='A'?NORTH_DEPTH_M15:Math.max(...depths)-Math.min(...depths),
        mainStreetWidth:section==='A'?60:20,frontageDirection:section==='A'?'north-main-street':'south-local-street',
        conceptFrontage:{roadLikeEdges:[...parcel.streetEdges],parkLikeEdges:[],uncertainEdges:[],source:'inherited-deed-street-widths-proposed-subdivision',approximate:true,vehicleAccessVerified:false},
        subdivision:{version:15,parentLot,section,northDepthM:NORTH_DEPTH_M15,
          northWidthM:parent.north_m,southWidthM:parent.south_m,
          areaBasis:'registered-net-area-allocated-by-clipped-source-polygon-area',
          cutBasis:'28.55m-orthogonal-depth-from-north-60m-frontage',
          metricBasis:'source-shape-preserving-uniform-net-area-calibration',
          sourceDeedVerified:sourceDeed?.verified===true,sourcePDF:sourceDeed?.sourcePDF||null,
          geometryApproximate:true,approved:false,requiresSurveyAndSubdivisionApproval:true,
          netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0}});
    }
    splits.push({parentLot,parentNetArea:parent.area_sqm,ids:[`${parentLot}A`,`${parentLot}B`],values:[aCents,total-aCents],northDepthM:NORTH_DEPTH_M15});
  }
  // Never inherit a parent adjacency blindly: two children must really share an
  // edge. Thus A+A/B+B and A+B are possible, but a point touch is not a merger.
  const adjacency=Object.fromEntries(plots.map(p=>[p.id,[]])),links=[];
  const sourceNeighbors=parentAdjacency.neighbors||parentAdjacency;
  for(let i=0;i<plots.length;i++)for(let j=i+1;j<plots.length;j++){
    const a=plots[i],b=plots[j];
    const candidate=a.parentLot===b.parentLot||sourceNeighbors?.[a.parentLot]?.some(n=>Number(n)===b.parentLot)||Planner11.sharedLength(a.points,b.points,.025)>.05;
    if(!candidate)continue;
    const length=Planner11.sharedLength(a.points,b.points,.025);
    if(length<=.05)continue;
    adjacency[a.id].push(b.id);adjacency[b.id].push(a.id);links.push({lots:[a.id,b.id],sharedLengthMapUnits:length});
  }
  return {plots,adjacency,neighbors:adjacency,links,splits,parents:original,
    metadata:{version:15,sourceParentCount:parents.length,unitCount:plots.length,splitParentLots:[...SPLIT_PARENT_LOTS15],
      northDepthM:NORTH_DEPTH_M15,netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0,approved:false}};
}
