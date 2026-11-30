import {buildLandUnits} from 'marina19/land-units-v15.mjs';
import {Planner11} from 'marina19/land-planner-v11.mjs';
import {Planner12} from 'marina19/land-planner-v12.mjs';

// The user-approved PDF supplies independent reported dimensions and net areas.
// The net-area shares govern the illustrated cut; no new surveyed vertices are
// asserted, and no length x depth rectangle is substituted for an irregular lot.
export const {buildLandUnits18}=(()=>{
 const clone=p=>p.map(q=>[...q]),cents=n=>Math.round(Number(n)*100);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
 function splitAtArea(points,frame,ratio){
  const projections=points.map(p=>dot(p,frame.v));let lo=Math.min(...projections),hi=Math.max(...projections);
  const target=Planner12.area(points)*ratio;
  for(let i=0;i<64;i++){
   const mid=(lo+hi)/2;
   if(Planner12.area(Planner12.half(points,frame.v,mid,true))<target)lo=mid;else hi=mid;
  }
  const threshold=(lo+hi)/2;
  return [Planner12.half(points,frame.v,threshold,true),Planner12.half(points,frame.v,threshold,false)];
 }
 function parcelFor(points,parent,areaSqm){
  const edgeRules=Planner11.rulesFor(points,parent).map(e=>({...e,confirmed:false}));
  return {...parent,points:clone(points),edgeRules,areaSqm,
   streetEdges:edgeRules.filter(e=>e.kind==='street').map(e=>e.index),
   streetWidths:Object.fromEntries(edgeRules.filter(e=>e.kind==='street').map(e=>[e.index,e.width])),
   streetLabels:Object.fromEntries(edgeRules.filter(e=>e.kind==='street').map(e=>[e.index,e.label])),
   source:'illustrated-masterplan-subdivision-at-user-pdf-net-area-share',
   approximate:true,verified:false,approved:false,
   netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0};
 }
 function buildLandUnits18(parents,deeds=[],parentAdjacency={},dimensions){
  if(!Array.isArray(dimensions?.units)||dimensions.units.length!==20)
   throw new TypeError('The reviewed twenty-unit PDF dimension table is required');
  const inventory=buildLandUnits(parents,deeds,parentAdjacency),byId=new Map();
  for(const row of dimensions.units){
   const id=String(row?.unitId||''),lot=Number(row?.parentLot),section=row?.section;
   if(!/^87[1-9][AB]$|^880[AB]$/.test(id)||id!==lot+section||byId.has(id))
    throw new TypeError('Unique valid PDF section identifiers are required');
   if(![row.lengthM,row.depthM,row.areaNetSqm,row.targetBuiltAreaSqm].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0))
    throw new TypeError('Positive numeric PDF measurements are required for '+id);
   if(row.targetBuiltAreaSqm!==(section==='A'?800:500)||row.builtAreaBasis!=='total-all-floors'||row.builtAreaStatus!=='design-target')
    throw new TypeError('The approved total-floor construction target is required for '+id);
   byId.set(id,row);
  }
  const updatedSplits=[];
  for(let lot=871;lot<=880;lot++){
   const a=inventory.plots.find(p=>p.lot===lot+'A'),b=inventory.plots.find(p=>p.lot===lot+'B');
   const ma=byId.get(lot+'A'),mb=byId.get(lot+'B');
   if(!a||!b||!ma||!mb)throw new TypeError('Missing reviewed PDF sections for '+lot);
   const total=cents(a.parentNetArea),aValue=cents(ma.areaNetSqm),bValue=cents(mb.areaNetSqm);
   if(aValue+bValue!==total||aValue<100000||aValue<=bValue||bValue<=0)
    throw new RangeError('Invalid PDF net-area allocation for '+lot);
   const source=a.sourceParent,template=a.metricParcel;
   if(!source?.points?.length||!template?.origin?.length||!(template.scale>0))
    throw new TypeError('Missing original masterplan transform for '+lot);
   const parentPoints=source.points.map(p=>[(p[0]-template.origin[0])*template.scale,(p[1]-template.origin[1])*template.scale]);
   const parentRules=Planner11.rulesFor(parentPoints,{...template,points:parentPoints,edgeRules:[...a.metricParcel.edgeRules,...b.metricParcel.edgeRules]});
   const parent={...template,points:parentPoints,areaSqm:total/100,edgeRules:parentRules,
    streetEdges:parentRules.filter(e=>e.kind==='street').map(e=>e.index),
    streetWidths:Object.fromEntries(parentRules.filter(e=>e.kind==='street').map(e=>[e.index,e.width]))};
   const frame=Planner12.frame(parent);
   if(frame.mainStreetWidth!==60)throw new RangeError('Main frontage evidence missing for '+lot);
   const parts=splitAtArea(parentPoints,frame,aValue/total);
   for(const [plot,measurement,part,value] of [[a,ma,parts[0],aValue],[b,mb,parts[1],bValue]]){
    if(part.length<3||Planner12.area(part)<=0)throw new RangeError('Invalid illustrated child boundary '+plot.lot);
    const parcel=parcelFor(part,parent,value/100);
    const raw=part.map(p=>[p[0]/template.scale+template.origin[0],p[1]/template.scale+template.origin[1]]);
    plot.area_sqm=value/100;plot.points=raw;plot.center=Planner12.center(raw);plot.metricParcel=parcel;
    plot.measurementData=JSON.parse(JSON.stringify(measurement));plot.dimensionSource='user-pdf-table';
    plot.lengthM=measurement.lengthM;plot.frontagePrintedM=measurement.lengthM;plot.depthM=measurement.depthM;
    plot.targetBuiltAreaSqm=measurement.targetBuiltAreaSqm;
    plot.builtAreaBasis='total-all-floors';plot.builtAreaStatus='design-target';
    delete plot.widthM;
    for(const key of ['north_m','south_m','east_m','west_m'])delete plot[key];
    plot.conceptFrontage={...plot.conceptFrontage,roadLikeEdges:[...parcel.streetEdges],uncertainEdges:[],
     source:'inherited-deed-streets-at-user-pdf-net-area-share',approximate:true};
    const subdivision={...plot.subdivision,version:18,
     areaBasis:'user-pdf-table-net-area-preserving-registered-parent-total',
     dimensionBasis:'independent-reported-length-and-depth-from-user-pdf',
     cutBasis:'user-pdf-net-area-share-projected-on-unchanged-masterplan-parent-outline',
     reportedDepthIsNotCutDistance:true,
     sourceReferenceFileName:measurement.sourceFileName,sourceReferencePage:measurement.sourcePage,
     sourceReferenceSHA256:dimensions.source?.sha256||null,
     displayBoundaryIsSurvey:false,sourceDimensionUnitId:measurement.unitId,
     geometryApproximate:true,approved:false,requiresSurveyAndSubdivisionApproval:true,
     netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0};
    for(const key of ['northDepthM','northWidthM','southWidthM','cutDepthA'])delete subdivision[key];
    plot.subdivision=subdivision;
   }
   updatedSplits.push({parentLot:lot,parentNetArea:total/100,ids:[lot+'A',lot+'B'],values:[aValue,bValue],
    cutBasis:'user-pdf-net-area-share',displayBoundaryIsSurvey:false});
  }
  const adjacency=Object.fromEntries(inventory.plots.map(p=>[p.id,[]])),links=[];
  for(let i=0;i<inventory.plots.length;i++)for(let j=i+1;j<inventory.plots.length;j++){
   const a=inventory.plots[i],b=inventory.plots[j],length=Planner11.sharedLength(a.points,b.points,.025);
   if(length<=.05)continue;
   adjacency[a.id].push(b.id);adjacency[b.id].push(a.id);links.push({lots:[a.id,b.id],sharedLengthMapUnits:length});
  }
  const metadata={...inventory.metadata,version:18,dimensionBasis:'user-pdf-table',
   minimumSectionAAreaSqm:1000,sectionAAlwaysLarger:true,
   displayBoundaryBasis:'unchanged-masterplan-parent-outlines-at-user-pdf-net-area-shares',displayBoundariesAreSurvey:false,
   reportedDepthIsNotCutDistance:true,sourceRegisteredAreasPreserved:true,
   constructionAreaBasis:'total-all-floors',constructionAreaStatus:'design-target',
   mergedConstructionAreaPolicy:'determine-after-custom-design-no-automatic-sum',
   netAreaAlreadyExcludesServices:true,additionalServiceAreaDeductedSqm:0};
  delete metadata.northDepthM;
  return {...inventory,adjacency,neighbors:adjacency,links,splits:updatedSplits,dimensions,metadata};
 }
 return {buildLandUnits18};
})();
