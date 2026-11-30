import {Planner15,MODEL_SIZES15} from 'marina19/land-planner-v15.mjs';
import {Planner11} from 'marina19/land-planner-v11.mjs';
import {ClipperLib as CL} from 'marina19/clipper-v11.mjs';
import {familyForSite} from 'marina19/land-units-v15.mjs';

export const MODEL_SIZES16=MODEL_SIZES15;
const NEW_MODELS16=new Set(['NA','NB','NC']);
const cloneRings16=rings=>rings.map(r=>r.map(p=>[...p]));
const signedArea16=ring=>ring.reduce((n,a,i)=>{const b=ring[(i+1)%ring.length];return n+a[0]*b[1]-a[1]*b[0]},0)/2;
const positiveRing16=ring=>signedArea16(ring)<0?[...ring].reverse():ring;

// This is a display envelope at the requested edge distance. It does not add
// the former 3mm drawing safety pad and does not change the property's outline.
// The road evidence remains intact: main frontage 6m, neighbours 2m, and a side
// street retains its existing street-specific rule until that policy changes.
export function exactSetbackEnvelope16(part,parcel){
 const rules=Planner11.rulesFor(part,parcel),S=1e6;
 const integer=ring=>ring.map(p=>({X:Math.round(p[0]*S),Y:Math.round(p[1]*S)}));
 const decimal=ring=>ring.map(p=>[p.X/S,p.Y/S]);
 const masks=[];
 for(const rule of rules){
  if(Math.hypot(rule.b[0]-rule.a[0],rule.b[1]-rule.a[1])<1e-8)continue;
  const offset=new CL.ClipperOffset(2,.0001*S),paths=[];
  offset.AddPath(integer([rule.a,rule.b]),CL.JoinType.jtRound,CL.EndType.etOpenRound);
  offset.Execute(paths,Math.max(0,Number(rule.metres)||0)*S);
  masks.push(...paths.map(decimal).map(positiveRing16));
 }
 const clipper=new CL.Clipper(),output=[];clipper.StrictlySimple=true;
 clipper.AddPath(integer(positiveRing16(part)),CL.PolyType.ptSubject,true);
 if(masks.length)clipper.AddPaths(masks.map(integer),CL.PolyType.ptClip,true);
 clipper.Execute(CL.ClipType.ctDifference,output,CL.PolyFillType.pftNonZero,CL.PolyFillType.pftNonZero);
 const rings=output.map(decimal).filter(r=>r.length>=3&&Math.abs(signedArea16(r))>1e-6);
 return{rings,rules,area:rings.reduce((sum,r)=>sum+signedArea16(r),0),confirmed:false,
  approval:'requires-project-approval',displayPrecisionM:1/S,
  geometryBasis:'edge-distance-without-added-display-safety-padding',
  ruleBasis:'main-frontage-six-neighbours-two-existing-side-street-regime'};
}

const plannerCache16=new Map();
function plan16(site,config={}){
 const division=config.division||(site?.unitKind==='B'?'villa-only':'palace');
 const family=familyForSite(site,{...config,division});
 // Existing palaces, land-only villa selections and vacant land keep their
// previous planning semantics and their existing street setback evidence.
 if(family!=='new')return Planner15.plan(site,config);
 const cfg={...config,division};
 if(['one-villa','two-villas'].includes(division)&&!Number.isFinite(cfg.palaceShare))
  cfg.palaceShare=Math.max(.0001,Math.min(.9999,1000/site.areaSqm));
 const key=JSON.stringify([site.id,site.areaSqm,site.parcel,site.renderTransform,site.renderParcel,cfg]);
 if(plannerCache16.has(key))return plannerCache16.get(key);
 // Passing an explicit default share bypasses v15's model-dependent automatic
// increase. A physical proposal is retained separately for architectural review.
 const base=Planner15.plan(site,cfg),model=base.previewModel||cfg.palaceModel;
 if(!NEW_MODELS16.has(model))return base;
 const envelopes=base.parts.map(part=>exactSetbackEnvelope16(part,site.parcel));
 const palaceEnvelope=envelopes[0],hasEnvelope=!!palaceEnvelope?.rings.some(r=>Math.abs(signedArea16(r))>1e-6);
 const outer=palaceEnvelope?.rings.filter(r=>signedArea16(r)>0).sort((a,b)=>Math.abs(signedArea16(b))-Math.abs(signedArea16(a)))[0];
 const center=outer?Planner15.center(outer):null,frame=base.frame||Planner15.frame(site.parcel);
 const result={...base,version:16,status:'schematic-concept',modelFamily:'new',
  sourceToRender:base.sourceToRender,parts:base.parts,values:[...base.values],
  envelopes,rules:envelopes.map(e=>e.rules),
  schematicVisual:true,geometryBasis:'schematic-envelope-fill',originalPlansUnchanged:true,
  schematicFootprints:hasEnvelope?[{model,role:'palace',partIndex:0,
   envelopeRings:cloneRings16(palaceEnvelope.rings),frame,center,
   symbolic:true,geometryBasis:'schematic-envelope-fill',originalPlansUnchanged:true}]:[],
  footprints:[],fits:base.parts.map(()=>null),footprint:null,
  actualModelFitStatus:base.modelFitStatus,
  physicalReferenceFit:{status:base.modelFitStatus,dimensions:base.modelDimensions||null,
   referenceDimensions:MODEL_SIZES16[model]?[...MODEL_SIZES16[model]]:null,
   sourceMeasurement:'estimated-from-raster-reference',architecturalOutlineVerified:false},
  modelFitStatus:hasEnvelope?'schematic-preview':'no-buildable-envelope',
  physicalFitProposal:base.proposal||null,proposal:null,
  expandedMassing:false,requestedExpandedConcept:!!site.merged,
  footprintScale:null,maxSafeUniformScale:null,areaScalingFactor:null,
  referenceModelDimensions:MODEL_SIZES16[model]?[...MODEL_SIZES16[model]]:null,
  modelDimensions:null,automaticShareAdjustment:null,
  shareSource:['one-villa','two-villas'].includes(division)?
   Number.isFinite(config.palaceShare)?'explicit-fixed-palace-land':'fixed-near-1000-sqm-net-palace-land':base.shareSource,
  displayNoteAr:'الأيقونة تخطيطية تتكيف مع نطاق الارتدادات؛ المخططات الأصلية لا تتغير. الاعتماد هنا لتوزيع الأرض، وتُراجع ملاءمة المبنى قبل اعتماد التصميم.',
  approved:false,requiresProjectApproval:true};
 result.canConfirm=canConfirm16(result);
 if(plannerCache16.size>300)plannerCache16.clear();plannerCache16.set(key,result);
 return result;
}
function canConfirm16(plan){
 if(plan?.schematicVisual)return !!plan.landValid&&plan.modelFitStatus==='schematic-preview'&&plan.schematicFootprints?.length===1&&
  plan.schematicFootprints[0].symbolic===true&&plan.schematicFootprints[0].envelopeRings?.some(r=>Math.abs(signedArea16(r))>1e-6);
 return Planner15.canConfirm(plan);
}
export const Planner16=Object.freeze({...Planner15,plan:plan16,canConfirm:canConfirm16,exactEnvelope:exactSetbackEnvelope16});
