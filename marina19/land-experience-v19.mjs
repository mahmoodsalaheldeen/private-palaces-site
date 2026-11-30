import {Planner12} from 'marina19/land-planner-v12.mjs';
import {sceneProjection} from 'marina19/planning-scene-v16.mjs';

const SIDE={north:'شمال',east:'شرق',south:'جنوب',west:'غرب'};
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const idOf=p=>String(p&&typeof p==='object'?(p.lot??p.id):p??'').trim().toUpperCase();
const parentOf=p=>Number(p?.parentLot??idOf(p).replace(/[AB]$/,''));
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],len=v=>Math.hypot(...v);
const signed=p=>p.reduce((n,a,i)=>n+cross(a,p[(i+1)%p.length]),0)/2;
const area=p=>Math.abs(signed(p));
const center=p=>p.length?p.reduce((s,q)=>[s[0]+q[0]/p.length,s[1]+q[1]/p.length],[0,0]):[0,0];
const bounds=p=>({minX:Math.min(...p.map(q=>q[0])),minY:Math.min(...p.map(q=>q[1])),maxX:Math.max(...p.map(q=>q[0])),maxY:Math.max(...p.map(q=>q[1]))});
const pointSegment=(p,a,b)=>{const v=sub(b,a),l=dot(v,v),t=l?Math.max(0,Math.min(1,dot(sub(p,a),v)/l)):0;return len(sub(p,[a[0]+v[0]*t,a[1]+v[1]*t]));};
function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
// Clip against the convex brochure symbol. The area is only used to attribute
// the annotation to source polygons; it never changes registered/net land area.
function intersection(subject,clip){let out=subject.map(p=>[...p]);const sign=Math.sign(signed(clip))||1;for(let i=0;i<clip.length&&out.length;i++){const a=clip[i],b=clip[(i+1)%clip.length],v=sub(b,a),input=out;out=[];for(let j=0;j<input.length;j++){const p=input[j],q=input[(j+1)%input.length],dp=sign*cross(v,sub(p,a)),dq=sign*cross(v,sub(q,a)),pin=dp>=-1e-9,qin=dq>=-1e-9;if(pin)out.push(p);if(pin!==qin){const t=dp/(dp-dq);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}}}return out;}
const round=n=>Math.round(n*1e5)/1e5;

const LOCATION_COLORS={"selected":{"fill":"#ffcf49","line":"#996600","label":"اختيارك"},"available":{"fill":"#268d69","line":"#1d6c52","label":"قصور متاحة"},"reserved":{"fill":"#f4cece","line":"#dba6ac","label":"قصور محجوزة"},"context":{"fill":"#f3f5f4","line":"#bdc8c1","label":"بقية القطع"}};
function locationStatus(plot,picked,getStatus){
 if(picked)return 'selected';
 if(plot.contextOnly||plot.section==='B')return 'context';
 const status=getStatus?.(plot);
 return status==='available'||status==='reserved'?status:'context';
}

function locationStatusLabel(plot,picked,getStatus){
 if(picked)return 'ضمن اختيارك';
 if(plot.contextOnly)return 'المخطط العام';
 return {available:'متاحة',reserved:'محجوزة',unavailable:'غير متاحة'}[getStatus?.(plot)]||'المخطط العام';
}

function locationFrame(points){
 const b=bounds(points),pad=Math.max(3,(b.maxX-b.minX)*.018);
 return [b.minX-pad,b.minY-pad,b.maxX-b.minX+2*pad,b.maxY-b.minY+2*pad];
}

function locationFocus(parcels,overview){
 const b=bounds(parcels.flatMap(p=>p.points)),w=b.maxX-b.minX,h=b.maxY-b.minY;
 const ratio=overview[2]/overview[3];
 const width=Math.min(overview[2],Math.max(w*1.45,h*1.8*ratio,100));
 const height=width/ratio;
 const x=Math.max(overview[0],Math.min((b.minX+b.maxX-width)/2,overview[0]+overview[2]-width));
 const y=Math.max(overview[1],Math.min((b.minY+b.maxY-height)/2,overview[1]+overview[3]-height));
 return [x,y,width,height];
}

function locationLegend(){
 return Object.values(LOCATION_COLORS).map(color=>`<span><i aria-hidden="true" style="background:${color.fill};border-color:${color.line}"></i>${color.label}</span>`).join('');
}

function connectLocationMap(container){
 const widget=container.querySelector('[data-location-map]');
 if(!widget)return;
 const svg=widget.querySelector('svg'),feedback=widget.querySelector('[data-location-feedback]');
 const detail=widget.querySelector('[data-location-detail]');
 const overview=widget.dataset.overview.split(' ').map(Number),focus=widget.dataset.selection.split(' ').map(Number);
 const options=[...widget.querySelectorAll('[data-location-choice]')];
 const selectedParcels=[...svg.querySelectorAll('[data-location-status="selected"]')];
 const pins=[...svg.querySelectorAll('[data-location-pin]')];
 let view=overview,active=null,drag=null,initialPinch=null;
 const pointers=new Map();

 function refreshPins(){
  const scale=svg.getScreenCTM()?.a;
  if(!scale)return;
  const occupied=[];
  const ordered=active?[...pins].sort((a,b)=>+(b.dataset.locationPin===active)-+(a.dataset.locationPin===active)):pins;
  for(const pin of ordered){
   const x=Number(pin.dataset.x),y=Number(pin.dataset.y);
   const near=occupied.some(other=>Math.abs(other[0]-x)*scale<40&&Math.abs(other[1]-y)*scale<20);
   pin.style.display=near?'none':'';
   if(!near)occupied.push([x,y]);
   pin.firstElementChild.setAttribute('transform',`scale(${1/scale})`);
  }
 }

 function setView(next,mode){
  const [left,top,width,height]=overview,[x,y,w,h]=next;
  view=[Math.max(left,Math.min(x,left+width-w)),Math.max(top,Math.min(y,top+height-h)),w,h];
  svg.setAttribute('viewBox',view.join(' '));
  widget.querySelector('[data-location-action="overview"]').setAttribute('aria-pressed',String(mode==='overview'));
  widget.querySelector('[data-location-action="selection"]')?.setAttribute('aria-pressed',String(mode==='selection'));
  refreshPins();
 }

 function zoom(factor,x=view[0]+view[2]/2,y=view[1]+view[3]/2){
  const width=Math.max(overview[2]/24,Math.min(overview[2],view[2]*factor));
  const scale=width/view[2];
  setView([x+(view[0]-x)*scale,y+(view[1]-y)*scale,width,view[3]*scale]);
 }

 function mapPoint(x,y){
  const matrix=svg.getScreenCTM();
  return matrix?new DOMPoint(x,y).matrixTransform(matrix.inverse()):{x:view[0]+view[2]/2,y:view[1]+view[3]/2};
 }

 function inspect(parcel){
  if(!parcel)return;
  const selected=parcel.dataset.locationStatus==='selected';
  active=selected?parcel.dataset.locationPlot:null;
  options.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.locationChoice===active)));
  feedback.textContent=parcel.dataset.locationLabel;
  detail.hidden=!selected;
  if(selected)detail.href=`#sx-plot-${active}`;
  refreshPins();
 }

 function engage(button){
  const action=button.dataset.locationAction;
  if(action==='overview'||action==='selection'){
   setView(action==='overview'?overview:focus,action);
   return;
  }
  if(action){zoom(action==='in'?.75:1/.75);return;}
  const plot=selectedParcels.find(p=>p.dataset.locationPlot===button.dataset.locationChoice);
  if(!plot)return;
  const vertices=plot.getAttribute('points').split(' ').map(p=>p.split(',').map(Number));
  setView(locationFocus([{points:vertices}],overview));
  inspect(plot);
 }

 widget.addEventListener('click',e=>{
  const button=e.target.closest('button[data-location-action],button[data-location-choice]');
  if(button)engage(button);
 });
 svg.addEventListener('keydown',e=>{
  const parcel=e.target.closest('[data-location-plot]');
  if(parcel&&(e.key==='Enter'||e.key===' ')){e.preventDefault();inspect(parcel);return;}
  if(e.target!==svg)return;
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  const direction=directions[e.key];
  if(direction){e.preventDefault();setView([view[0]+direction[0]*view[2]*.1,view[1]+direction[1]*view[3]*.1,view[2],view[3]]);}
  if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();zoom(e.key==='-'?1/.75:.75);}
  if(e.key==='Home'){e.preventDefault();setView(overview,'overview');}
 });
 svg.addEventListener('wheel',e=>{
  if(!e.ctrlKey&&!svg.contains(document.activeElement))return;
  e.preventDefault();
  const point=mapPoint(e.clientX,e.clientY);
  zoom(e.deltaY>0?1.17:1/1.17,point.x,point.y);
 },{passive:false});

 function pinch(){
  const [a,b]=pointers.values();
  return {distance:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 }

 svg.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.pointerType==='mouse')return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  svg.setPointerCapture(e.pointerId);
  if(pointers.size===1)drag={x:e.clientX,y:e.clientY,view,parcel:e.target.closest('[data-location-plot]'),moved:false};
  if(pointers.size===2){initialPinch=pinch();drag=null;}
 });
 svg.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===2&&initialPinch){
   const current=pinch();
   if(current.distance>0&&initialPinch.distance>0){const origin=mapPoint(current.x,current.y);zoom(initialPinch.distance/current.distance,origin.x,origin.y);}
   initialPinch=current;
   return;
  }
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  drag.moved=true;
  const scale=svg.getScreenCTM()?.a||1,[x,y,w,h]=drag.view;
  setView([x-dx/scale,y-dy/scale,w,h]);
 });
 function endPointer(e){
  if(!pointers.delete(e.pointerId))return;
  if(e.type==='pointerup'&&drag&&!drag.moved)inspect(drag.parcel);
  if(pointers.size<2)initialPinch=null;
  drag=null;
 }
 svg.addEventListener('pointerup',endPointer);
 svg.addEventListener('pointercancel',endPointer);
 refreshPins();
 if(typeof ResizeObserver==='undefined')return;
 const observer=new ResizeObserver(refreshPins);
 observer.observe(svg);
 return ()=>observer.disconnect();
}

export function createLandExperience(ctx){
 const E=ctx.esc||((s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
 const F=(n,d=2)=>finite(n)?(ctx.fmt?ctx.fmt(n,d):n.toLocaleString('en-US',{maximumFractionDigits:d})):'غير متوفر';
 const plots=()=>ctx.getPlots?.()||[];
 const brochurePlots=()=>ctx.getBrochurePlots?.()||[];
 const deeds=()=>{const v=ctx.getDeeds?.()||[];return Array.isArray(v)?v:v.parcels||[];};
 const symbols=()=>{const v=ctx.getSymbols?.()||[];return Array.isArray(v)?v:v.symbols||[];};
 const selected=()=>ctx.getSelected?.()||[];
 const findPlot=p=>typeof p==='object'?p:plots().find(q=>idOf(q)===idOf(p));
 const deedFor=p=>deeds().find(d=>Number(d.lot)===parentOf(p));
 const title=p=>p?.section?`القطعة ${parentOf(p)} · ${p.section}`:`القطعة ${idOf(p)}`;
 const symbolCache=new WeakMap();

 function electricityAssignments(){
  const ps=plots(),ss=symbols();
  const cached=symbolCache.get(ps);if(cached?.symbols===ss)return cached.rows;
  const rows=ss.map((s,i)=>{
   const poly=s.points||[],total=area(poly),sb=bounds(poly);if(poly.length<3||total<1e-8)return null;
   const hits=ps.filter(p=>p.points?.length>=3).flatMap(p=>{const b=bounds(p.points);if(b.maxX<sb.minX-.03||b.minX>sb.maxX+.03||b.maxY<sb.minY-.03||b.minY>sb.maxY+.03)return[];const shared=area(intersection(p.points,poly)),ratio=shared/total;return ratio>.002?[{id:idOf(p),ratio,area:shared}]:[];});
   let relation=hits.length>1?'shared':hits.length===1?'inside':'boundary';
   let ownerIds=hits.map(h=>h.id);
   if(!ownerIds.length){ownerIds=ps.filter(p=>s.neighborLots?.map(Number).includes(parentOf(p))).filter(p=>poly.some(q=>p.points.some((a,j)=>pointSegment(q,a,p.points[(j+1)%p.points.length])<.07))).map(idOf);}
   return{id:s.id||`electric-${i+1}`,code:`E${String(i+1).padStart(2,'0')}`,points:poly,center:center(poly),ownerIds,relation,overlaps:hits.map(h=>({id:h.id,shareOfSymbol:round(h.ratio)})),source:'brochure-symbol-geometry',dimensionsVerified:false};
  }).filter(Boolean);
  symbolCache.set(ps,{symbols:ss,rows});return rows;
 }
 function electricalFacts(p){
  const rooms=electricityAssignments().filter(s=>s.ownerIds.includes(idOf(p)));
  return{status:rooms.some(s=>s.relation==='shared')?'shared':rooms.some(s=>s.relation==='inside')?'inside':rooms.length?'boundary':'none',count:rooms.length,rooms,
   description:!rooms.length?'لا تظهر غرفة كهرباء ضمن هذه القطعة في المخطط':rooms.map(s=>s.relation==='shared'?`${s.code} على حد مشترك بين ${s.ownerIds.join(' و ')}`:s.relation==='inside'?`${s.code} ضمن حدود ${idOf(p)} في المخطط`:`${s.code} محاذية لحد ${s.ownerIds.join(' و ')}`).join('؛ '),
   note:rooms.length?'موضع الرمز بحسب المخطط؛ لا تُخصم مساحة إضافية من صافي الأرض، وأبعاد الغرفة التنفيذية غير متوفرة.':''};
 }
 function splitRoads(p,d){
  const parcel=p.metricParcel;if(!parcel)return[];
  return (parcel.edgeRules||[]).filter(r=>r.kind==='street').map(r=>{
   const candidates=(d?.boundaries||[]).filter(b=>b.kind==='street'&&Number(b.widthM)===Number(r.width));
   const matching=candidates.length===1?candidates[0]:candidates.find(b=>r.label&&b.descriptionAr===r.label);
   return {side:matching?.side||null,sideLabel:matching?SIDE[matching.side]:'واجهة على شارع',kind:'street',widthM:finite(r.width)?r.width:null,printedLengthM:null,description:matching?.descriptionAr||r.label||'شارع',source:'inherited-parent-deed',sectionBoundary:true};
  }).filter((r,i,a)=>a.findIndex(q=>q.side===r.side&&q.widthM===r.widthM&&q.description===r.description)===i);
 }
 function facts(input){
  const p=findPlot(input);if(!p)return null;const d=p.contextOnly?null:deedFor(p),m=p.measurementData;
  const boundaries=p.section?splitRoads(p,d):(d?.boundaries||[]).map(b=>({side:b.side,sideLabel:SIDE[b.side]||b.side,kind:b.kind,widthM:finite(b.widthM)?b.widthM:null,printedLengthM:finite(b.printedLengthM)?b.printedLengthM:null,description:b.descriptionAr||'',source:'deed-written-boundary',edgeIndex:b.edgeIndex}));
  const dimensions=p.section
   ?[{label:'طول القسم',value:m?.lengthM??p.lengthM},{label:'عمق القسم',value:m?.depthM??p.depthM}]
   :['north','south','east','west'].map(side=>{
    const deedLength=boundaries.find(b=>b.side===side)?.printedLengthM;
    const brochureLength=p[side+'_m'];
    if(finite(deedLength))return{side,label:SIDE[side],value:deedLength,source:'deed'};
    if(finite(brochureLength)||typeof brochureLength==='string')return{side,label:SIDE[side],value:brochureLength,source:'brochure'};
    return{side,label:SIDE[side],value:null,source:null};
   });
  const hasDeedDimensions=dimensions.some(d=>d.source==='deed');
  const hasBrochureDimensions=dimensions.some(d=>d.source==='brochure');
  const page=p.pdf_page?` · صفحة PDF ${p.pdf_page}`:'';
  const dimensionsSource=p.section?'جدول أبعاد القسم':hasDeedDimensions&&hasBrochureDimensions?'الصك وبروشور المشروع'+page:hasDeedDimensions?'الأطوال المكتوبة في الصك':hasBrochureDimensions?'جدول أبعاد بروشور المشروع'+page:'الأبعاد غير مؤكدة في المرجع المرفق';
  const dimensionNote=p.dimensionsIssue||dimensionsSource;
  return{id:idOf(p),parentLot:parentOf(p),section:p.section||null,title:title(p),areaSqm:Number(p.area_sqm),areaBasis:p.section?'approved-v18-table-net-area':p.contextOnly?'brochure-table-area':'registered-net-area',
   boundaries,streets:boundaries.filter(b=>b.kind==='street'),neighbors:boundaries.filter(b=>b.kind!=='street'),
   dimensions,dimensionsSource,deedAvailable:!!d,dimensionNote,
   electricity:electricalFacts(p),status:ctx.plotStatus?.(p)||null,selectable:ctx.canSelect?.(p)??true,
   targetBuiltAreaSqm:p.section?(m?.targetBuiltAreaSqm??null):null,traffic:{mode:'illustrative-two-way',description:'الأسهم تمثيل توضيحي باتجاهين، وليست مخطط الحارات المرورية.'}};
 }
 function dimensionMarkup(p){
  const f=facts(p);if(!f)return'';
  const available=f.dimensions.some(d=>d.value!==null&&d.value!==undefined);
  const mixed=f.dimensions.some(d=>d.source==='deed')&&f.dimensions.some(d=>d.source==='brochure');
  const grid=available?`<dl class="land-dimensions-v19">${f.dimensions.map(d=>{
   const value=finite(d.value)?d.value.toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:2}):d.value;
   const source=mixed&&d.source?`<small>${d.source==='deed'?'الصك':'البروشور'}</small>`:'';
   return `<div><dt>${E(d.label)}</dt><dd>${value==null?'غير موثّق':`<bdi>${E(value)}</bdi> م`}${source}</dd></div>`;
  }).join('')}</dl>`:'';
  return grid+`<p class="land-source-v19">${E(p.dimensionsIssue||f.dimensionsSource)}</p>`;
 }
 function detailsMarkup(p){const f=facts(p);if(!f)return'';const rows=f.boundaries;
  return `<section class="land-facts-v19" data-land-facts="${E(f.id)}"><h4>حول أرضك</h4>${rows.length?`<div class="land-boundaries-v19">${rows.map(b=>`<div><span class="land-side-v19">${E(b.sideLabel)}</span><div><strong>${b.kind==='street'?`شارع ${finite(b.widthM)?E(F(b.widthM,0))+' م':'بعرض غير متوفر'}`:'حد جار'}</strong><small>${E(b.description||'الحد بحسب الصك')}</small>${finite(b.printedLengthM)?`<span>طول الضلع <bdi>${E(F(b.printedLengthM))}</bdi> م</span>`:''}</div></div>`).join('')}</div>`:'<p>تفاصيل الشوارع والمجاورات غير متوفرة في الصك المرفق لهذا الرقم.</p>'}<div class="land-electricity-v19"><span class="electric-key-v19">E</span><div><strong>غرف الكهرباء</strong><p>${E(f.electricity.description)}</p>${f.electricity.note?`<small>${E(f.electricity.note)}</small>`:''}</div></div></section>`;
 }
 function comparisonMarkup(ids){
  const fs=[...new Set((ids||[]).map(idOf))].map(facts).filter(Boolean);if(fs.length<2)return'<p class="land-compare-empty-v19">اختر أرضين على الأقل لتظهر المقارنة.</p>';
  const valid=fs.filter(f=>finite(f.areaSqm)),min=valid.reduce((a,b)=>a.areaSqm<b.areaSqm?a:b),max=valid.reduce((a,b)=>a.areaSqm>b.areaSqm?a:b),diff=Math.round((max.areaSqm-min.areaSqm)*100)/100;
  const rows=[['صافي مساحة الأرض',f=>`${F(f.areaSqm)} م²`],['فرق المساحة عن أول قطعة',f=>{const v=Math.round((f.areaSqm-fs[0].areaSqm)*100)/100;return v===0?'—':`${v>0?'+':''}${F(v)} م²`;}],['عدد الواجهات على الشوارع',f=>f.streets.length?String(f.streets.length):'غير موثق'],...['north','south','east','west'].map(side=>[SIDE[side],f=>{const b=f.boundaries.filter(b=>b.side===side);return b.length?b.map(b=>`${b.kind==='street'?'شارع '+(finite(b.widthM)?F(b.widthM,0)+' م':'غير محدد العرض'):'جار'}${finite(b.printedLengthM)?' · ضلع '+F(b.printedLengthM)+' م':''}`).join('؛ '):f.section?'راجع شوارع القسم أدناه':'غير متوفر';}]),['الأطوال المعتمدة',f=>f.dimensions.map(d=>`${d.label}: ${finite(d.value)?F(d.value)+' م':'غير متوفر'}`).join('؛ ')],['الشوارع المطلة',f=>f.streets.map(s=>`${s.sideLabel}: ${finite(s.widthM)?F(s.widthM,0)+' م':s.description}`).join('؛ ')||'غير موثقة'],['غرف الكهرباء',f=>f.electricity.description],['مصدر الأبعاد',f=>f.dimensionsSource],['حالة الأرض',f=>({available:'متاحة',reserved:'محجوزة',unavailable:'غير متاحة'})[f.status]||'بحسب سجل المشروع']];
  const scenarios=[];
  scenarios.push(diff?`${max.title} أكبر من ${min.title} بمقدار ${F(diff)} م²، أي ${F(diff/min.areaSqm*100,1)}٪ من مساحة الأرض الأصغر.`:'المساحات متساوية؛ الفرق بين الاختيارات يظهر في الواجهات والحدود والمجاورات.');
  const roads=fs.filter(f=>f.streets.length);if(roads.length){const counts=[...new Set(roads.map(f=>f.streets.length))];scenarios.push(counts.length>1?`عدد الواجهات يختلف: ${roads.map(f=>`${f.title} على ${f.streets.length} واجهات`).join('، ')}.`:`القطع ذات البيانات المتوفرة متساوية في عدد الواجهات (${roads[0].streets.length})؛ قارن جهات الشوارع وعروضها في الجدول.`);}
  const electrical=fs.filter(f=>f.electricity.count);if(electrical.length)scenarios.push(`الكهرباء: ${electrical.map(f=>`${f.title}: ${f.electricity.description}`).join('؛ ')}. الرمز المشترك لا ينسب إلى إحدى القطعتين وحدها.`);
  if(fs.some(f=>f.section))scenarios.push('مقارنة الأقسام تعتمد أبعاد A/B ومساحاتها كما وردت؛ لا يُستنتج مستطيل جديد من حاصل الطول والعمق.');
  if(fs.some(f=>!f.deedAvailable&&!f.section))scenarios.push('للأطوال المنشورة في البروشور مرجع مستقل عن بيانات حدود الصك.');
  return `<div class="land-comparison-v19"><div class="land-comparison-intro-v19"><h3>مقارنة مرتبطة باختياراتك</h3><p>الفروق محسوبة من بيانات القطع المعروضة.</p></div><div class="land-compare-scroll-v19"><table><thead><tr><th>وجه المقارنة</th>${fs.map(f=>`<th>${E(f.title)}${f.section?'<small>قسم من قطعة أصلية</small>':''}</th>`).join('')}</tr></thead><tbody>${rows.map(([label,fn])=>`<tr><th scope="row">${E(label)}</th>${fs.map(f=>`<td>${E(fn(f))}</td>`).join('')}</tr>`).join('')}<tr><th>اختيارك</th>${fs.map(f=>`<td><button type="button" class="button land-compare-pick-v19" data-pick-compare="${E(f.id)}" ${f.selectable?'':'disabled'}>${f.selectable?'اختر هذه الأرض':'غير متاحة للاختيار'}</button></td>`).join('')}</tr></tbody></table></div><section class="land-comparison-scenarios-v19"><h4>ما الذي يختلف فعليًا؟</h4>${scenarios.map(s=>`<p>${E(s)}</p>`).join('')}</section></div>`;
 }

 function roadSegments(sites){
  const ps=plots(),segments=[];for(const site of sites||[]){const parcel=site.parcel||site.plan?.parcel,proj=sceneProjection(site,ps);if(!parcel?.points||!proj)continue;const c=center(parcel.points);for(const r of parcel.edgeRules||[]){if(r.kind!=='street'||!finite(r.width)||r.width<=0)continue;const a=proj.map(r.a),b=proj.map(r.b),l=len(sub(b,a));if(l<.3)continue;const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],mapCenter=proj.map(c);let u=sub(b,a).map(v=>v/l),normal=[-u[1],u[0]];if(dot(normal,sub(mapCenter,mid))>0)normal=normal.map(v=>-v);if(u[0]<0||(Math.abs(u[0])<1e-8&&u[1]<0))u=u.map(v=>-v);segments.push({a,b,u,normal,width:r.width,label:r.label||'',scale:proj.scale,siteId:site.id});}}return segments;
 }
 // Join collinear frontage portions before drawing the road. Internal land
 // seams never produce separate street bands or duplicate arrows.
 function continuousRoads(sites){const groups=[];for(const e of roadSegments(sites)){let g=groups.find(g=>g.width===e.width&&Math.abs(cross(g.u,e.u))<.035&&Math.abs(dot(g.normal,sub(e.a,g.a)))<.25&&dot(g.normal,e.normal)>.8&&(()=>{const t=[dot(e.a,g.u),dot(e.b,g.u)];return Math.min(...t)<=g.hi+1.5&&Math.max(...t)>=g.lo-1.5;})());if(!g){g={...e};const ts=[dot(e.a,e.u),dot(e.b,e.u)];g.lo=Math.min(...ts);g.hi=Math.max(...ts);groups.push(g);}else{const ts=[dot(e.a,g.u),dot(e.b,g.u)];g.lo=Math.min(g.lo,...ts);g.hi=Math.max(g.hi,...ts);}}return groups.map(g=>{const normalOffset=dot(g.a,g.normal);return {...g,a:[g.u[0]*g.lo+g.normal[0]*normalOffset,g.u[1]*g.lo+g.normal[1]*normalOffset],b:[g.u[0]*g.hi+g.normal[0]*normalOffset,g.u[1]*g.hi+g.normal[1]*normalOffset]};});}

 function overlayMarkup(sites,viewBox){
  const width=viewBox[2],unit=Math.max(.025,width/950),roads=continuousRoads(sites),selectedIds=new Set((sites||[]).flatMap(s=>s.lots||[]).map(idOf)),selectedRooms=electricityAssignments().filter(s=>s.ownerIds.some(id=>selectedIds.has(id)));
  const parts=[],extents=[];for(const road of roads){
   const shift=Math.max(unit*11,Math.min(road.width*road.scale*.25,width*.04)),band=Math.max(unit*13,shift*.8),extend=Math.max(unit*24,len(sub(road.b,road.a))*.12),a=[road.a[0]-road.u[0]*extend+road.normal[0]*shift,road.a[1]-road.u[1]*extend+road.normal[1]*shift],b=[road.b[0]+road.u[0]*extend+road.normal[0]*shift,road.b[1]+road.u[1]*extend+road.normal[1]*shift],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],angle=Math.atan2(road.u[1],road.u[0])*180/Math.PI,l=len(sub(b,a));
   const siteIds=new Set((sites||[]).flatMap(s=>s.lots||[]).map(idOf)),directions=[...new Set(plots().filter(p=>siteIds.has(idOf(p))).flatMap(p=>facts(p)?.streets||[]).filter(s=>s.widthM===road.width&&s.side).map(s=>s.sideLabel))];
   const label=`${directions.length===1?directions[0]+' · ':''}شارع بعرض ${F(road.width,0)} م`,textWidth=Math.max(unit*95,label.length*unit*6.5);extents.push(a,b,[mid[0]-textWidth/2,mid[1]-band],[mid[0]+textWidth/2,mid[1]+band]);
   const arrow=(x,y,dir)=>`<path d="M${round(x-dir*unit*9)} ${round(y-unit*2)}h${round(dir*unit*18)}m${round(-dir*unit*5)} ${round(-unit*4)}l${round(dir*unit*5)} ${round(unit*4)}l${round(-dir*unit*5)} ${round(unit*4)}"/>`;
   parts.push(`<g class="land-road-v19" data-street-width="${road.width}" transform="translate(${round(mid[0])} ${round(mid[1])}) rotate(${round(angle)})"><title>${E(road.label||label)} · حركة توضيحية باتجاهين</title><path class="road-band-v19" d="M${round(-l/2)} 0H${round(l/2)}" stroke-width="${round(band)}"/><path class="road-center-v19" d="M${round(-l/2)} 0H${round(l/2)}" stroke-width="${round(unit*.7)}" stroke-dasharray="${round(unit*4)} ${round(unit*5)}"/><g class="road-arrows-v19" stroke-width="${round(unit*1.3)}">${arrow(-l*.32,-band*.21,1)}${arrow(l*.32,band*.21,-1)}</g><g class="road-label-v19"><rect x="${round(-textWidth/2)}" y="${round(-unit*8)}" width="${round(textWidth)}" height="${round(unit*16)}" rx="${round(unit*3)}"/><text y="${round(unit*2.3)}" font-size="${round(unit*8)}">${E(label)}</text></g></g>`);
  }
  for(const s of selectedRooms){const x=s.center[0],y=s.center[1],size=unit*15;extents.push([x-size,y-size],[x+size,y+size]);parts.push(`<g class="land-electric-marker-v19" data-electric-room="${E(s.id)}" aria-label="${E(s.code+' '+s.ownerIds.join(' و '))}"><title>${E(s.code)} · ${s.relation==='shared'?'غرفة كهرباء على حد مشترك':'غرفة كهرباء بحسب المخطط'} · ${E(s.ownerIds.join(' و '))}</title><polygon points="${s.points.map(p=>p.map(round).join(',')).join(' ')}"/><rect x="${round(x-size/2)}" y="${round(y-size/2)}" width="${round(size)}" height="${round(size)}" rx="${round(unit*2)}"/><text x="${round(x)}" y="${round(y+unit*2.8)}" font-size="${round(unit*8)}">E</text></g>`);}
  return{markup:`<g class="land-overlay-v19" pointer-events="none">${parts.join('')}</g>`,extents,roads:roads.length,rooms:selectedRooms.length};
 }
 function enhanceScene(container,sites){
  if(!container?.querySelectorAll)return;const svgs=container.matches?.('svg')?[container]:[...container.querySelectorAll('svg.planning-scene-v16,svg[data-source-frame]')];
  const electricalLabel='غرفة كهرباء، موقعها بحسب المخطط؛ تحدد أبعادها التنفيذية لاحقًا.';
  for(const symbol of container.querySelectorAll('.scene-service-symbol')){symbol.setAttribute('aria-label',electricalLabel);const title=symbol.querySelector('title');if(title)title.textContent=electricalLabel;}
  for(const layer of container.querySelectorAll('.scene-services'))layer.setAttribute('aria-label','غرف الكهرباء بحسب المخطط');
  for(const svg of svgs){svg.querySelector('.land-overlay-v19')?.remove();const original=svg.getAttribute('data-v19-base-viewbox')||svg.getAttribute('viewBox'),vb=(original||'').split(/[ ,]+/).map(Number);if(vb.length!==4||vb.some(n=>!finite(n)))continue;svg.setAttribute('data-v19-base-viewbox',original);const actualSites=sites||ctx.getSites?.()||[],overlay=overlayMarkup(actualSites,vb);svg.insertAdjacentHTML('beforeend',overlay.markup);svg.classList.add('land-enhanced-v19');if(overlay.extents.length){const b=bounds([[vb[0],vb[1]],[vb[0]+vb[2],vb[1]+vb[3]],...overlay.extents]),pad=vb[2]*.008;svg.setAttribute('viewBox',[b.minX-pad,b.minY-pad,b.maxX-b.minX+pad*2,b.maxY-b.minY+pad*2].map(round).join(' '));svg.setAttribute('data-original-viewbox',svg.getAttribute('viewBox'));}svg.dataset.v19RoadCount=String(overlay.roads);svg.dataset.v19ElectricCount=String(overlay.rooms);}
  let legend=container.matches?.('svg')?null:container.querySelector('.land-scene-legend-v19');if(!legend&&!container.matches?.('svg')&&svgs.length){legend=document.createElement('p');legend.className='land-scene-legend-v19';legend.innerHTML='<span class="electric-key-v19">E</span> غرفة كهرباء <span>الأسهم تمثيل توضيحي باتجاهين؛ ليست حارات مرورية معتمدة.</span>';container.append(legend);}
 }
 function locationMapMarkup({print=false,focus=false}={}){
  const parcels=[...brochurePlots(),...plots()].filter(p=>p.points?.length>=3);
  if(!parcels.length)return '';
  const chosen=selected().filter(p=>p.points?.length>=3);
  const ids=new Set(chosen.map(idOf));
  const locationBase=ctx.getLocationBase?.();
  const points=parcels.flatMap(p=>p.points);
  const frame=locationBase?.frame||locationFrame(points);
  const focusFrame=chosen.length?locationFocus(chosen,frame):frame;
  const box=focus&&chosen.length?focusFrame:frame;
  const legend=locationLegend();
  const baseLayer=locationBase?.image?`<g pointer-events="none">${locationBase.image}</g>`:'';
  const controls=`<div class="location-toolbar"><div class="location-modes"><button type="button" data-location-action="overview" aria-pressed="true">المخطط الكامل</button>${chosen.length?'<button type="button" data-location-action="selection" aria-pressed="false">تقريب اختياراتي</button>':''}</div><div class="location-zoom" aria-label="التحكم في التكبير"><button type="button" data-location-action="in" aria-label="تكبير الخريطة">+</button><button type="button" data-location-action="out" aria-label="تصغير الخريطة">−</button></div></div>`;
  const parcelMarkup=parcels.map(p=>{
   const id=idOf(p),picked=ids.has(id), status=locationStatus(p,picked,ctx.plotStatus);
   const swatch=LOCATION_COLORS[status], name=title(p),dimensions=Number.isFinite(p.area_sqm)?`${F(p.area_sqm)} م²`:'';
   const label=[name,locationStatusLabel(p,picked,ctx.plotStatus),dimensions].filter(Boolean).join(' · ');
   const attributes=print?'':` data-location-label="${E(label)}"${picked?' role="button" tabindex="0" aria-label="'+E(label)+'"':''}`;
   const strokeWidth=print?(picked?2.6:status==='context'?.65:1.2):(picked?.9:status==='context'?.25:.45);
   return `<polygon data-location-plot="${E(id)}" data-location-status="${status}" points="${p.points.map(q=>q.map(round).join(',')).join(' ')}" fill="${swatch.fill}" stroke="${swatch.line}" stroke-width="${strokeWidth}" vector-effect="non-scaling-stroke"${attributes}><title>${E(label)}</title></polygon>`;
  }).join('');
  const labels=chosen.map(p=>{
   const id=idOf(p),[x,y]=(p.center||center(p.points)).map(round);
   return `<g data-location-pin="${E(id)}" data-x="${x}" data-y="${y}" transform="translate(${x} ${y})"><g transform="scale(${round(box[2]/1082)})"><path d="M-3 0H3L0 3Z" fill="#ffcf49" stroke="#996600"/><rect x="-18" y="-17" width="36" height="17" rx="3" fill="#ffcf49" stroke="#996600"/><text y="-5" text-anchor="middle" direction="ltr" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#392900">${E(id)}</text></g></g>`;
  }).join('');
  const dimensionAttrs=print?`width="1600" height="${Math.round(1600*box[3]/box[2])}" role="img"`:'role="group" tabindex="0"';
  const svg=`<svg class="location-svg-v21" xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(round).join(' ')}" ${dimensionAttrs} aria-label="مخطط القصور الخاصة${print?'':'، استخدم الأسهم للتحريك ومفاتيح الجمع والطرح للتكبير والتصغير'}"><rect x="${frame[0]}" y="${frame[1]}" width="${frame[2]}" height="${frame[3]}" fill="#fafbf9"/>${baseLayer}<g>${parcelMarkup}</g><g pointer-events="none">${labels}</g></svg>`;
  if(print)return svg;
  const chips=chosen.map(p=>`<button type="button" data-location-choice="${E(idOf(p))}" aria-pressed="false">القطعة <bdi>${E(idOf(p))}</bdi></button>`).join('');
  return `<div class="location-map-v21" data-location-map data-overview="${frame.map(round).join(' ')}" data-selection="${focusFrame.map(round).join(' ')}">${controls}<div class="location-viewport">${svg}</div><div class="location-legend" aria-label="مفتاح ألوان الخريطة">${legend}</div>${chips?`<div class="location-choices" aria-label="القطع المختارة">${chips}</div>`:''}<div class="location-status"><p data-location-feedback role="status"></p><a data-location-detail hidden>تفاصيل القطعة</a></div></div>`;
 }

 return{dimensionMarkup,detailsMarkup,comparisonMarkup,enhanceScene,locationMapMarkup,connectLocationMap,facts,electricityAssignments,continuousRoads};
}
