import {createLandExperience} from 'marina19/land-experience-v19.mjs';
import {createHandbookExperience,styleData as handbookStyleData} from 'marina19/handbook-v19.mjs';
import {createSummaryExperience} from 'marina19/summary-experience-v19.mjs';
import {Planner13,MODEL_SIZES13} from 'marina19/land-planner-v13.mjs';
import {MODEL_SIZES16} from 'marina19/land-planner-v16.mjs';
import {Planner18} from 'marina19/land-planner-v18.mjs';
import {familyForSite} from 'marina19/land-units-v15.mjs';
import {buildLandUnits18} from 'marina19/land-units-v18.mjs';
import {planImageData} from 'marina19/plan-viewer-v15.mjs';
import {Planner12,MODEL_SIZES12} from 'marina19/land-planner-v12.mjs';
import {sceneMarkup} from 'marina19/planning-scene-v16.mjs';
import {Planner11,MODEL_SIZES,SETBACK_SOURCE,SUBDIVISION_SOURCE} from 'marina19/land-planner-v11.mjs';
import {plotStatus,canSelectPlot,availabilityCounts,AVAILABILITY_LABELS,AVAILABILITY_UPDATED} from 'marina19/availability-v15.mjs';
import {areaCents,allocation,centroid,zoomView} from 'marina19/geometry-v4.mjs';
import {planSubdivision} from 'marina19/geometry-v7.mjs';
import {conceptParcel,planConceptSubdivision} from 'marina19/parcel-concept-v8.mjs';
import {planModelAware} from 'marina19/model-aware-v9.mjs';
import {palaceIconMarkup,palaceFootprintPath} from 'marina19/palace-icons-v9.mjs';
import {initMotion} from 'marina19/v5-motion.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const asset=p=>globalThis.__ASSETS?.[p]||p,STORE='ehya-marina-v4',steps=['الأراضي','تصميم الأراضي','الطراز','مراجعة النماذج','دليل المواصفات الموحد','ملخصك','خطوتك القادمة','أسعار الوحدات'];
const PRICING_STEP=steps.length-1;
const divisions=[{id:'palace',name:'قصر بكامل الأرض',copy:'الأرض كاملة لقصرِك.',symbol:'▱'},{id:'one-villa',name:'قصر و فيلا',copy:'قصر وفيلا مستقلة.',symbol:'▱ ▫'},{id:'two-villas',name:'قصر و فيلتين',copy:'قصر وفيلتان مستقلتان.',symbol:'▱ ▫▫'}];
const colors=['#063f35','#bd9c68','#e1cdab'],spaceNames=['القصر','الفيلا الأولى','الفيلا الثانية'];
const freshState=()=>({version:19,step:0,pricingReturnStep:0,plot:null,division:null,style:null,model:null,favorites:[],compare:[],selectedLots:[],multiSelect:false,programs:{},activeSite:null,mergeGroups:[]});
let state=freshState();
let restoredVersion=19;
try{const c=JSON.parse(localStorage.getItem(STORE)||'null');if([4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19].includes(c?.version)){restoredVersion=c.version;if(c.version<19&&c.step===4)c.step=5;state={...state,...c,version:19};if(c.version===4)state.step=c.step===4?2:c.step===5?4:c.step}}catch{}
let inspectedPlot=null,restoredBlockedPlot=null;
const blockSection18=id=>/^(?:87[1-9]|880)[AB]$/.test(String(id));
let serviceSymbols=[],adjacency={};
let plots=[],brochurePlots=[],brochureIndex=new Map(),deeds=[],catalog,view=[198,140,1082,338],favoritesOnly=false,listMode=false,currentModel='A',currentFloor='ground',journeyIndex=0,previewStyle=null,journeyAlbum=[],toastTimer,lastTrigger,navigating=false,queuedNavigation=null;
let imageItems=[],imageIndex=0,imageScale=1,imageX=0,imageY=0,imageDrag=null;
const unitKey=v=>String(v??'').trim().toUpperCase().replace(/\s+/g,'');
const unitLabel=p=>p?.section?`${p.parentLot} ${p.section}`:String(p?.lot??'');
const unitTitle=p=>p?.section?`القسم ${p.section} من القطعة ${p.parentLot}`:`القطعة ${p?.lot??''}`;
const modelCode=m=>m?.code||m?.id||'—';
const modelsFor=(site=activePlanningSite(),c=configFor(site))=>catalog.models.filter(m=>(m.family||'old')===familyForSite(site,c));
const modelSummary=m=>m?.family==='new'?'أرض مرجعية 35 × 28.55م':`${fmt(m?.area,0)} م² مسطحات بناء`;
const modelImages=(m,site)=>m.floors.map(f=>({image:f.registeredImage||f.image,title:`${m.name}${site?.merged?' · مرجع التكوين الموسّع':m.family==='new'?' · مرجع للشكل':''} · ${f.name}`,plan:true,light:m.planTone==='light',monochrome:!!m.monochromePlans}));
const selectedPlot=()=>plots.find(p=>p.lot===state.plot&&canSelectPlot(p.lot)),selectedModel=()=>state.customDesign&&state.selectedLots.length>=2?{id:'CUSTOM',name:'تصميم خاص حسب الطلب',area:state.customArea||0}:catalog.models.find(m=>m.id===state.model),selectedStyle=()=>catalog.styles.find(s=>s.id===state.style);
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200)}
function save(){try{localStorage.setItem(STORE,JSON.stringify(state));$('#saved-status').textContent='تُحفظ اختياراتك على هذا الجهاز'}catch{$('#saved-status').textContent='الحفظ غير متاح؛ يمكنك تنزيل الملخص'}renderNav()}
function sanitize(){
 state.step=Math.max(0,Math.min(PRICING_STEP,Math.round(Number(state.step)||0)));
 state.pricingReturnStep=Math.max(0,Math.min(PRICING_STEP-1,Math.round(Number(state.pricingReturnStep)||0)));
 const previous=unitKey(state.plot),raw=Array.isArray(state.selectedLots)&&state.selectedLots.length?state.selectedLots:[previous];
 const lostParent=raw.some(v=>/^87[1-9]$|^880$/.test(unitKey(v)));
 state.selectedLots=[...new Set(raw.map(unitKey))].filter(id=>plots.some(p=>p.lot===id)&&canSelectPlot(id));
 if(previous&&!canSelectPlot(previous)){restoredBlockedPlot=inspectedPlot=previous;state.step=0}
 if(lostParent){state.step=0;restoredBlockedPlot='split-migration'}
 state.plot=state.selectedLots.includes(previous)?previous:state.selectedLots[0]||null;state.multiSelect=!!state.multiSelect||state.selectedLots.length>1;
 const grouped=new Set();state.mergeGroups=(Array.isArray(state.mergeGroups)?state.mergeGroups:[]).filter(g=>{if(!g||!Array.isArray(g.lots))return false;g.lots=[...new Set(g.lots.map(unitKey))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));if(g.lots.length<2||g.lots.some(n=>!state.selectedLots.includes(n)||grouped.has(n))||!Planner18.connected(plots.filter(p=>g.lots.includes(p.lot)),adjacency))return false;g.lots.forEach(n=>grouped.add(n));g.id='merge-'+g.lots.join('-');g.brief=String(g.brief||'').slice(0,500);delete g.targetArea;return true});
 state.programs=state.programs&&typeof state.programs==='object'&&!Array.isArray(state.programs)?state.programs:{};
 for(const[id,c]of Object.entries(state.programs)){if(!c||typeof c!=='object'){delete state.programs[id];continue}c.palaceModel=catalog.models.some(m=>m.id===c.palaceModel)?c.palaceModel:'A';c.flip=!!c.flip;c.palaceShare=Number.isFinite(c.palaceShare)?Math.max(.01,Math.min(.99,c.palaceShare)):null;c.rotation=[0,90,180,270].includes(c.rotation)?c.rotation:0;c.confirmed=!!c.confirmed&&(restoredVersion>=18||restoredVersion>=16&&!/(?:^|-)(?:87[1-9]|880)[AB](?:-|$)/.test(id));delete c.villaModels;delete c.position;delete c.villaSplit}
 state.style=catalog.styles.some(s=>s.id===state.style)?state.style:null;
 for(const k of ['favorites','compare'])state[k]=Array.isArray(state[k])?[...new Set(state[k].map(unitKey))].filter(n=>plots.some(p=>p.lot===n)&&(k!=='compare'||canSelectPlot(n))).slice(0,150):[];
 for(const k of ['custom','mergeLots','customDesign','customArea','customBrief','divisionPreviewModel'])delete state[k];
 const site=activePlanningSite(),c=configFor(site);state.activeSite=site?.id||null;state.division=c?.division||null;state.model=c?.palaceModel||null;if((restoredVersion<16||restoredVersion<18&&state.selectedLots.some(id=>/^(?:87[1-9]|880)[AB]$/.test(id)))&&state.step>1)state.step=1;
}

function needsArchitecture(){return allPlanningSites().some(s=>configFor(s)?.division!=='vacant')}
function allDivisionsChosen(){return allSitesComplete()}
function allModelsConfirmed(){return allSitesComplete()}
function renderNav(){const ready=allModelsConfirmed(),journeyStep=state.step===PRICING_STEP?state.pricingReturnStep:state.step,done=[selectedPlots().length>0,allDivisionsChosen(),(!needsArchitecture()||!!state.style),ready,ready,journeyStep>5,state.step===PRICING_STEP&&journeyStep===6,false];$('#step-nav').innerHTML=steps.map((name,i)=>`<button data-step="${i}" class="${state.step===i?'is-active active':''} ${done[i]?'is-done done':''}" ${state.step===i?'aria-current="step"':''}><span>0${i+1}</span>${name}</button>`).join('');$('#previous-step').hidden=state.step===0;$('#next-step').hidden=state.step===PRICING_STEP;$('#next-step').textContent=({4:'اعرض ملخصك',5:'خطوتك القادمة',6:'أسعار الوحدات'})[state.step]||'التالي';$('#next-step').disabled=navigating||(state.step<5&&!done[state.step]);$('#progress-copy').textContent=`الخطوة ${state.step+1} من ${steps.length}`;$$('[data-land-chip]').forEach(el=>{const ps=selectedPlots();el.textContent=ps.length?ps.map(p=>p.lot).join(' + '):'لم تُحدد الأرض بعد'})}
function applyStep(n,scroll){if(n===1&&state.step===0)state.activeSite=allPlanningSites().find(s=>!completeSite(s))?.id||activePlanningSite()?.id||null;if(n===PRICING_STEP&&state.step!==PRICING_STEP)state.pricingReturnStep=state.step;state.step=n;document.body.dataset.currentStep=String(n);$$('[id^="panel-"]').forEach(el=>el.hidden=el.id!==`panel-${n}`);if(n===0){renderPlotInfo();filterPlots()}if(n===1)renderDivision();if(n===2)renderStyles();if(n===3){currentModel=configFor()?.palaceModel||'A';currentFloor=modelInView().floors[0].id;modelPreviewOpen=true;renderModels()}if(n===4)handbook19.mount();if(n===5)renderSummary();if(n===6)summary19.renderNextSteps($('#next-steps-content'));if(n===PRICING_STEP){const frame=$('#pricing-guide');if(!frame.hasAttribute('src'))frame.src=asset('assets/pricing/units.html');}save();$('#announcement').textContent=`الخطوة ${n+1}: ${steps[n]}`;if(scroll){const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;$('#experience').scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});const h=$(`#panel-${n} h2`);if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}}

async function goStep(n,scroll=true){n=Math.max(0,Math.min(PRICING_STEP,Number(n)));if(journeyOpen)closeJourney(false);if((n===2||n===3)&&allSitesComplete()&&!needsArchitecture())n=4;const required=[selectedPlots().length>0,allDivisionsChosen(),(!needsArchitecture()||!!state.style),allModelsConfirmed(),allModelsConfirmed()];const missing=n===PRICING_STEP?-1:required.findIndex((yes,i)=>i<n&&!yes);if(missing>=0){toast(['اختر أرضك أولًا.','أكمل تخصيص كل أرض واعتمدها أولًا.','اختر الطراز أولًا.','اعتمد نموذجًا أولًا.','راجع نموذجك أولًا.'][missing]);n=missing}if(navigating)return new Promise(resolve=>{queuedNavigation?.resolve();queuedNavigation={n,scroll,resolve}});const old=$(`#panel-${state.step}`),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;if(!scroll||n===state.step||reduced||!old?.animate){applyStep(n,scroll);return}navigating=true;$('#experience').setAttribute('aria-busy','true');renderNav();try{await old.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-12px)'}],{duration:150,easing:'ease-in'}).finished;applyStep(n,scroll);await $(`#panel-${n}`).animate([{opacity:0,transform:'translateY(20px)'},{opacity:1,transform:'translateY(0)'}],{duration:420,easing:'cubic-bezier(.2,.75,.2,1)'}).finished}catch(error){applyStep(n,scroll)}finally{navigating=false;$('#experience').removeAttribute('aria-busy');renderNav();const pending=queuedNavigation;queuedNavigation=null;if(pending){if(pending.n!==state.step)await goStep(pending.n,pending.scroll);pending.resolve()}}}
document.addEventListener('click',async e=>{const t=e.target.closest('button[data-step],a[data-step]');if(t){e.preventDefault();await goStep(t.dataset.step)}const journey=e.target.closest('[data-open-journey]');if(journey){e.preventDefault();openJourney()}if(e.target.closest('.brand')){e.preventDefault();await goStep(0);window.scrollTo({top:0,behavior:'smooth'})}});
$('#next-step').onclick=()=>goStep(state.step+1);$('#previous-step').onclick=()=>{
 if(state.step===PRICING_STEP)return goStep(state.pricingReturnStep);
 return goStep(state.step===4&&!needsArchitecture()?1:state.step-1);
};
function setPlot(id){id=unitKey(id);const p=plots.find(p=>p.lot===id);
 if(!p){if(brochureIndex.has(id)){inspectedPlot=id;renderPlotInfo();}return false;}
 inspectedPlot=id;if(!canSelectPlot(id)){renderPlotInfo();return false}if(state.multiSelect){state.selectedLots=state.selectedLots.includes(id)?state.selectedLots.filter(n=>n!==id):[...state.selectedLots,id]}else state.selectedLots=[id];state.plot=state.selectedLots.includes(id)?id:state.selectedLots[0]||null;state.activeSite=String(state.plot);selectionChanged();return state.selectedLots.includes(id)}
function toggleFavorite(id){state.favorites=state.favorites.includes(id)?state.favorites.filter(n=>n!==id):[...state.favorites,id];save();renderPlotInfo();filterPlots()}
function comparisonIds(){return [...new Set([...state.compare,...state.selectedLots])].filter(id=>canSelectPlot(id))}
function toggleCompare(id){if(!canSelectPlot(id))return toast('هذه القطعة غير متاحة للاختيار.');state.compare=state.compare.includes(id)?state.compare.filter(n=>n!==id):[...state.compare,id];save();renderPlotInfo();updateMapSelection()}
function dimensions(p){return land19.dimensionMarkup(p)}
function targetBuiltArea18(site,c=configFor(site)){
 if(!site||site.merged||c?.division==='vacant'||site.sourceUnits?.length!==1)return null;
 const unit=site.sourceUnits[0],m=unit.measurementData;
 return unit.section&&m?.builtAreaStatus==='design-target'&&Number.isFinite(Number(m.targetBuiltAreaSqm))?Number(m.targetBuiltAreaSqm):null;
}
function targetMarkup18(site,c=configFor(site)){
 const n=targetBuiltArea18(site,c);return n===null?'':'<div class="built-target" data-built-target="'+n+'"><span>مسطحات البناء المستهدفة</span><strong dir="ltr">'+fmt(n,0)+' م²</strong><small>إجمالي جميع الأدوار · مستهدف للتصميم</small></div>';
}
function targetCopy18(site,c=configFor(site)){
 const n=targetBuiltArea18(site,c);return n===null?'':fmt(n,0)+' م² مستهدف لجميع الأدوار';
}

function renderPlotInfoBase(){const p=plots.find(p=>p.lot===inspectedPlot)||selectedPlot();if(!p){$('#plot-info').innerHTML='<div class="empty-state"><span class="eyebrow">اختيار الموقع</span><h3>أين تبدأ رحلتك؟</h3><p>اضغط أي قطعة لعرض بياناتها. تظهر القطع المختارة باللون الأصفر. القطع 871–880 مقسمة إلى A للقصور وB للفلل.</p></div>';return}const status=plotStatus(p),available=canSelectPlot(p),picked=state.selectedLots.includes(p.lot);$('#plot-info').innerHTML=`<span class="plot-meta">المنطقة ${p.zone} · ${p.section?'قسم من قطعة أصلية':'أراضي القصور'}</span><span class="plot-availability" data-status="${status}">${AVAILABILITY_LABELS[status]}</span><h3 class="plot-number">${unitTitle(p)}</h3><div class="plot-area" dir="ltr">${fmt(p.area_sqm)} <small>م²</small></div><p class="plot-meta">${p.section?`${p.section==='A'?'للـقصور الجديدة · جهة الشارع الرئيسي':'لفيلا واحدة أو أرض فضاء · الجهة الخلفية'}<br>الأطوال والأعماق والمساحة من ملف الأبعاد الجديد. الصك المستقل بعد الفرز.`:'صافي مساحة الأرض المسجلة؛ لا يُخصم منها رمز الخدمة مرة أخرى.'}</p>${dimensions(p)}${p.section?'<div class="built-target"><span>مسطحات البناء المستهدفة</span><strong dir="ltr">'+fmt(p.measurementData.targetBuiltAreaSqm,0)+' م²</strong><small>إجمالي جميع الأدوار · مستهدف للتصميم</small></div>':''}${available?`<div class="plot-actions"><button data-favorite="${p.lot}" aria-pressed="${state.favorites.includes(p.lot)}">${state.favorites.includes(p.lot)?'♥ في المفضلة':'♡ أضف للمفضلة'}</button><button data-compare="${p.lot}" aria-pressed="${state.compare.includes(p.lot)}">${state.compare.includes(p.lot)?'− إزالة المقارنة':'+ للمقارنة'}</button></div>`:''}<p class="plot-meta">${!available?status==='reserved'?'هذه الأرض محجوزة ولا يمكن اختيارها.':'هذه الأرض غير متاحة للاختيار.':picked?'ضمن اختياراتك. تابع لمراجعة التوزيع والنماذج.':'اختر هذا القسم بصورة مستقلة، أو فعّل اختيار عدة أراضٍ.'}</p>${available&&!picked?`<button class="button button-primary" data-add-land="${p.lot}">${state.multiSelect?'أضف إلى اختياراتك +':'اختر هذه الأرض ←'}</button>`:`<button class="button button-primary" data-step="1" ${available&&picked?'':'disabled'}>${available?'تابع لاختياراتك ←':AVAILABILITY_LABELS[status]}</button>`}`}

function renderPlotInfo(){
 const context=brochureIndex.get(inspectedPlot);
 if(context){
  const area=Number.isFinite(context.area_sqm)?`<div class="plot-area" dir="ltr">${fmt(context.area_sqm)} <small>م²</small></div><p class="plot-meta brochure-area-note">المساحة بحسب جدول البروشور</p>`:'';
  const zone=context.zone?`المنطقة ${context.zone} · `:'';
  const correction=context.numberingNote?`<p class="plot-meta">${esc(context.numberingNote)}</p>`:'';
  $('#plot-info').innerHTML=`<span class="plot-meta">${zone}المخطط العام</span><span class="plot-availability" data-status="context">للاطلاع</span><h3 class="plot-number">القطعة ${esc(context.lot)}</h3>${area}${dimensions(context)}${correction}<p class="plot-meta">هذه القطعة خارج نطاق الاختيار في رحلة القصور الخاصة.</p>`;
  return;
 }
 renderPlotInfoBase();const p=plots.find(p=>p.lot===inspectedPlot)||selectedPlot();if(p)$('#plot-info').insertAdjacentHTML('beforeend',land19.detailsMarkup(p));}

document.addEventListener('click',e=>{const b=e.target.closest('[data-add-land]');if(b)setPlot(b.dataset.addLand)});
document.addEventListener('click',e=>{const f=e.target.closest('[data-favorite]'),c=e.target.closest('[data-compare]');if(f)toggleFavorite(unitKey(f.dataset.favorite));if(c)toggleCompare(unitKey(c.dataset.compare))});
function brochureParcelMarkup(p){
 const number=esc(p.lot),coord=p.points.map(q=>q.join(',')).join(' ');
 return `<g class="land-unit"><polygon points="${coord}" class="plot-path" data-plot="${number}" data-status="context" role="button" tabindex="0" aria-label="بيانات القطعة ${number}"><title>القطعة ${number} · المخطط العام</title></polygon><text x="${p.center[0]}" y="${p.center[1]}" class="plot-label" data-label="${number}" data-status="context" direction="ltr">${number}</text></g>`;
}

function renderMap(){
 $('#plot-layer').innerHTML=brochurePlots.map(brochureParcelMarkup).join('')+plots.map(p=>{const status=plotStatus(p),label=AVAILABILITY_LABELS[status];return `<g class="land-unit ${p.section?'is-split-unit':''}"><polygon points="${p.points.map(x=>x.join(',')).join(' ')}" class="plot-path" data-plot="${p.lot}" data-parent-lot="${p.parentLot}" ${p.section?`data-section="${p.section}"`:''} data-status="${status}" role="button" tabindex="0" aria-disabled="${!canSelectPlot(p)}" aria-label="${unitTitle(p)}، ${label}، مساحة الأرض ${fmt(p.area_sqm)} متر مربع"><title>${unitTitle(p)} · ${label} · ${fmt(p.area_sqm)} م²${p.section?' · تقسيم مبدئي':''}</title></polygon><text x="${p.center[0]}" y="${p.center[1]}" class="plot-label" data-label="${p.lot}" data-status="${status}" direction="ltr" unicode-bidi="plaintext">${unitLabel(p)}</text></g>`}).join('');
 $('#plot-layer').addEventListener('keydown',e=>{const p=e.target.closest('[data-plot]');if(p&&(e.key==='Enter'||e.key===' ')){e.preventDefault();setPlot(p.dataset.plot)}});
 $('#map-availability').innerHTML=`<span><i aria-hidden="true" style="background:#ffcf49;border-color:#996600"></i>اختيارك</span><span><i aria-hidden="true" style="background:#268d69;border-color:#1d6c52"></i>قصور متاحة</span><span><i aria-hidden="true" style="background:#f4cece;border-color:#dba6ac"></i>قصور محجوزة</span><span><i aria-hidden="true" style="background:#f3f5f4;border-color:#bdc8c1"></i>بقية القطع</span>`;
 $('#map-symbol-layer').innerHTML=serviceSymbols.map(s=>`<g class="service-symbol"><title>غرفة كهرباء؛ موقعها بحسب المخطط، ولا تخصم مساحتها من الصافي مرة أخرى</title><polygon class="service-outline" points="${s.points.map(p=>p.join(',')).join(' ')}"/><path class="service-cross" d="${s.sourceMarkPath.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')}"/></g>`).join('');$('#map-symbol-layer').querySelectorAll('g').forEach((g,i)=>{const s=serviceSymbols[i];if(!s?.points?.length)return;const x=s.points.reduce((n,p)=>n+p[0],0)/s.points.length,y=s.points.reduce((n,p)=>n+p[1],0)/s.points.length;g.insertAdjacentHTML('beforeend',`<text x="${x}" y="${y}" class="electric-label19">E${String(i+1).padStart(2,'0')}</text>`)});renderSelectedLands();updateMapSelection();filterPlots();
}

function hidePlotTooltip(){$('#plot-tooltip').hidden=true}
function showPlotTooltip(el,x,y){if(!el||el.classList.contains('is-dim'))return hidePlotTooltip();const id=unitKey(el.dataset.plot),p=plots.find(p=>p.lot===id)||brochureIndex.get(id);if(!p)return;const tip=$('#plot-tooltip'),status=p.contextOnly?'context':plotStatus(p.lot);tip.textContent=unitTitle(p)+' · '+(p.contextOnly?'المخطط العام':AVAILABILITY_LABELS[status]);tip.dataset.status=status;tip.hidden=false;const r=$('#map-stage').getBoundingClientRect(),b=el.getBoundingClientRect();const left=(x??b.left+b.width/2)-r.left+14,top=(y??b.top)-r.top-46;tip.style.left=Math.max(8,Math.min(r.width-tip.offsetWidth-8,left))+'px';tip.style.top=Math.max(48,Math.min(r.height-tip.offsetHeight-42,top))+'px'}
$('#plot-layer').addEventListener('pointerover',e=>showPlotTooltip(e.target.closest('[data-plot]'),e.clientX,e.clientY));
$('#parcel-map').addEventListener('pointermove',e=>{if(!pointers.size)showPlotTooltip(e.target.closest('[data-plot]'),e.clientX,e.clientY)});
$('#plot-layer').addEventListener('pointerout',hidePlotTooltip);$('#parcel-map').addEventListener('pointerleave',hidePlotTooltip);
$('#plot-layer').addEventListener('focusin',e=>showPlotTooltip(e.target.closest('[data-plot]')));$('#plot-layer').addEventListener('focusout',hidePlotTooltip);$('#parcel-map').addEventListener('pointerdown',hidePlotTooltip);$('#parcel-map').addEventListener('wheel',hidePlotTooltip);document.addEventListener('keydown',e=>{if(e.key==='Escape')hidePlotTooltip()});
function updateMapSelection(){$$('.plot-path:not([data-status="context"])').forEach(el=>{const id=unitKey(el.dataset.plot);el.classList.toggle('is-selected',state.selectedLots.includes(id));el.classList.toggle('is-compared',state.compare.includes(id));el.setAttribute('aria-pressed',String(state.selectedLots.includes(id)))});$$('.plot-label').forEach(el=>el.classList.toggle('is-selected',state.selectedLots.includes(unitKey(el.dataset.label))));$('#compare-count').textContent=`${comparisonIds().length} قطع`;$('#compare-open').disabled=comparisonIds().length<2}
const digits=s=>s.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
function filtered(){
 const term=unitKey(digits($('#plot-search').value.trim()));
 const zone=$('#zone-filter').value,range=$('#area-filter').value;
 return [...plots,...brochurePlots].filter(p=>
  (!term||p.lot.includes(term))&&(!zone||p.zone===Number(zone))&&
  (!favoritesOnly||state.favorites.includes(p.lot))&&
  (!range||range==='small'&&p.area_sqm<1750||range==='medium'&&p.area_sqm>=1750&&p.area_sqm<=2000||range==='large'&&p.area_sqm>2000));
}

function filterPlots(){
 hidePlotTooltip();
 const ps=filtered(),ids=new Set(ps.map(p=>p.lot)),picked=new Set(state.selectedLots);
 $$('.plot-path').forEach(el=>{
  const id=unitKey(el.dataset.plot),visible=ids.has(id)||picked.has(id);
  el.classList.toggle('is-dim',!visible);
  el.setAttribute('tabindex',visible?'0':'-1');
  el.setAttribute('aria-hidden',String(!visible));
 });
 $$('.plot-label').forEach(el=>{
  const id=unitKey(el.dataset.label);
  el.classList.toggle('is-dim',!ids.has(id)&&!picked.has(id));
 });
 const counts=availabilityCounts(ps.filter(p=>!p.contextOnly));
 $('#map-results').textContent=`${ps.length} نتيجة من المخطط العام · ${counts.available} متاحة للاختيار في الرحلة · ${counts.reserved} محجوزة`;
 if(listMode){
  $('#plot-list').innerHTML=ps.length?ps.map(p=>{
   const status=p.contextOnly?'context':plotStatus(p),statusText=p.contextOnly?'للاطلاع':AVAILABILITY_LABELS[status];
   const favorite=state.favorites.includes(p.lot),selectable=!p.contextOnly&&canSelectPlot(p);
   const region=p.zone?'المنطقة '+p.zone:'المخطط العام',area=Number.isFinite(p.area_sqm)?fmt(p.area_sqm)+' م²':'—';
   return `<div class="plot-row ${picked.has(p.lot)?'is-selected':''}" data-status="${status}"><button type="button" data-list-plot="${esc(p.lot)}" aria-label="بيانات ${esc(unitTitle(p))}"><b>${esc(unitTitle(p))}</b><span>${region}</span><strong dir="ltr">${area}</strong><span class="row-status">${statusText}</span></button>${selectable?`<button type="button" data-favorite="${esc(p.lot)}" class="row-heart" aria-label="${favorite?'إزالة من':'إضافة إلى'} المفضلة، ${esc(unitTitle(p))}" aria-pressed="${favorite}">${favorite?'♥':'♡'}</button>`:''}</div>`;
  }).join(''):'<p class="empty-state">لا توجد قطع مطابقة. عدّل البحث أو المرشحات.</p>';
 }
 const term=unitKey(digits($('#plot-search').value.trim()));
 const exact=term?ps.filter(p=>p.lot===term||String(p.parentLot)===term):[];
 if(!listMode&&exact.length)fitPlots(exact);
 else if(!listMode&&term&&ps.length===1)fitPlots(ps);
}
$('#plot-list').addEventListener('click',e=>{const b=e.target.closest('[data-list-plot]');if(b)setPlot(b.dataset.listPlot)});$('#plot-search').oninput=filterPlots;$('#zone-filter').onchange=()=>{filterPlots();fitPlots(filtered())};$('#area-filter').onchange=filterPlots;$('#favorites-filter').onclick=()=>{favoritesOnly=!favoritesOnly;$('#favorites-filter').setAttribute('aria-pressed',String(favoritesOnly));filterPlots()};$('#map-toggle').onclick=()=>{listMode=!listMode;$('#map-toggle').setAttribute('aria-pressed',String(listMode));$('#map-toggle').textContent=listMode?'⌖ عرض الخريطة':'☷ عرض القائمة';$('#map-stage').hidden=listMode;$('#plot-list').hidden=!listMode;filterPlots()};
function setView(){view[0]=Math.max(-1700,Math.min(2500,view[0]));view[1]=Math.max(-1700,Math.min(2100,view[1]));$('#parcel-map').setAttribute('viewBox',view.join(' '));$('#map-scale').textContent=`${Math.round(1082/view[2]*100)}%`}
function svgPoint(x,y){const s=$('#parcel-map'),m=s.getScreenCTM();if(!m)return[view[0]+view[2]/2,view[1]+view[3]/2];const p=new DOMPoint(x,y).matrixTransform(m.inverse());return[p.x,p.y]}
function zoomAt(f,p){view=zoomView(view,f,p);setView()}
function fitPlots(ps){if(!ps.length)return;const xy=ps.flatMap(p=>p.points),xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,r=$('#parcel-map').getBoundingClientRect(),aspect=r.width/Math.max(1,r.height);let nw=w*1.35,nh=h*1.65;if(nw/nh<aspect)nw=nh*aspect;else nh=nw/aspect;view=[x+w/2-nw/2,y+h/2-nh/2,nw,nh];setView()}
$('#map-stage').addEventListener('keydown',e=>{
 if(e.target!==e.currentTarget)return;
 const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(direction){e.preventDefault();view[0]+=view[2]*.1*direction[0];view[1]+=view[3]*.1*direction[1];setView();return;}
 if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();zoomAt(e.key==='-'?1.4:.72,[view[0]+view[2]/2,view[1]+view[3]/2]);}
 if(e.key==='Home'){e.preventDefault();$('#zoom-reset').click();}
});
$('#zoom-in').onclick=()=>zoomAt(.72,[view[0]+view[2]/2,view[1]+view[3]/2]);$('#zoom-out').onclick=()=>zoomAt(1.4,[view[0]+view[2]/2,view[1]+view[3]/2]);$('#zoom-reset').onclick=()=>{view=[198,140,1082,338];setView()};
$('#parcel-map').addEventListener('wheel',e=>{e.preventDefault();const d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);zoomAt(Math.exp(Math.max(-160,Math.min(160,d))*.0025),svgPoint(e.clientX,e.clientY))},{passive:false});
const pointers=new Map();let mapDrag=null,pinch=null;
$('#parcel-map').addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;pointers.set(e.pointerId,[e.clientX,e.clientY]);$('#parcel-map').setPointerCapture(e.pointerId);if(pointers.size===1)mapDrag={x:e.clientX,y:e.clientY,plot:e.target.closest('[data-plot]')?.dataset.plot,moved:false};if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={distance:Math.hypot(a[0]-b[0],a[1]-b[1]),center:[(a[0]+b[0])/2,(a[1]+b[1])/2]};if(mapDrag)mapDrag.moved=true}});
$('#parcel-map').addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){const [a,b]=[...pointers.values()],dist=Math.hypot(a[0]-b[0],a[1]-b[1]),center=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(pinch&&dist>0){const from=svgPoint(...pinch.center),to=svgPoint(...center);view[0]-=to[0]-from[0];view[1]-=to[1]-from[1];setView();zoomAt(pinch.distance/dist,svgPoint(...center))}pinch={distance:dist,center};return}if(mapDrag){if(Math.hypot(e.clientX-mapDrag.x,e.clientY-mapDrag.y)>4)mapDrag.moved=true;if(mapDrag.moved){const a=svgPoint(...old),b=svgPoint(e.clientX,e.clientY);view[0]-=b[0]-a[0];view[1]-=b[1]-a[1];setView();$('#parcel-map').classList.add('dragging')}}});
function endPointer(e){pointers.delete(e.pointerId);if(e.type==='pointerup'&&mapDrag&&!mapDrag.moved&&mapDrag.plot)setPlot(mapDrag.plot);if(pointers.size===0){mapDrag=null;pinch=null;$('#parcel-map').classList.remove('dragging')}else{mapDrag={x:[...pointers.values()][0][0],y:[...pointers.values()][0][1],moved:true};pinch=null}}
$('#parcel-map').addEventListener('pointerup',endPointer);$('#parcel-map').addEventListener('pointercancel',endPointer);
$('#map-fullscreen').onclick=async()=>{const shell=$('#map-shell');if(document.fullscreenElement){await document.exitFullscreen();return}if(shell.classList.contains('map-expanded')){shell.classList.remove('map-expanded');return}try{if(shell.requestFullscreen)await shell.requestFullscreen();else shell.classList.add('map-expanded')}catch{shell.classList.add('map-expanded')}};document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#map-shell').classList.remove('map-expanded')});
$('#compare-open').onclick=()=>{const ids=comparisonIds();if(ids.length<2)return toast('اختر أرضين أو أضفهما للمقارنة.');$('#compare-grid').style.display='block';$('#compare-grid').innerHTML=land19.comparisonMarkup(ids);$('#compare-dialog').showModal()};$('#compare-grid').onclick=e=>{const b=e.target.closest('[data-pick-compare]');if(b&&(state.selectedLots.includes(unitKey(b.dataset.pickCompare))||setPlot(b.dataset.pickCompare))){$('#compare-dialog').close();goStep(0);fitPlots([selectedPlot()])}};$('#compare-close').onclick=()=>$('#compare-dialog').close();
const planningSiteCache=new Map(),sceneViews=new Map();
let mergePickerOpen=false,mergeDraft=new Set(),mergeDraftSite=null;
const hasPalace=c=>!!c?.division&&!['villas-only','villa-only','vacant'].includes(c.division);
function selectedPlots(){return plots.filter(p=>state.selectedLots.includes(p.lot)&&canSelectPlot(p.lot))}
function allPlanningSites(){const key=JSON.stringify([state.selectedLots,state.mergeGroups.map(g=>({id:g.id,lots:g.lots}))]);if(planningSiteCache.has(key))return planningSiteCache.get(key);const grouped=new Set(state.mergeGroups.flatMap(g=>g.lots)),sites=[];for(const p of selectedPlots()){if(grouped.has(p.lot))continue;sites.push(Planner18.singleSite(p,plots,deeds))}for(const g of state.mergeGroups){const raw=Planner18.mergedSite(g.lots,plots,deeds,adjacency);if(!raw)continue;raw.id=g.id;sites.push(raw)}sites.sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true}));planningSiteCache.set(key,sites);return sites}
function activePlanningSite(){return allPlanningSites().find(s=>s.id===state.activeSite)||allPlanningSites()[0]}
function configFor(site=activePlanningSite()){
 if(!site)return null;
 const c=state.programs[site.id]??={division:site.unitKind==='A'||site.merged&&site.unitKind!=='B'?'palace':site.unitKind==='B'?'villa-only':null,palaceModel:site.unitKind==='A'?'NA':'A',flip:false,palaceShare:null,rotation:0,confirmed:false};
 const allowed=site.unitKind==='A'?['palace']:site.unitKind==='B'?['villa-only','vacant']:site.merged?['palace']:[...divisions.map(d=>d.id),...(state.selectedLots.length>1?['villas-only','vacant']:[])];
 if(!allowed.includes(c.division)){c.division=site.unitKind==='A'||site.merged&&site.unitKind!=='B'?'palace':site.unitKind==='B'?'villa-only':null;c.confirmed=false}
 const family=familyForSite(site,c),valid=catalog.models.filter(m=>(m.family||'old')===family);
 if(valid.length&&!valid.some(m=>m.id===c.palaceModel)){c.palaceModel=valid.find(m=>modelCode(m)===(String(c.palaceModel).replace(/^N/,'')))?.id||valid[0].id;c.confirmed=false;c.palaceShare=null;c.rotation=0}
 return c;
}
function sitePlan(site=activePlanningSite(),override={}){const c=configFor(site);if(!site||!c?.division)return null;return Planner18.plan(site,{...c,...override,division:override.division||c.division,customDesign:false,mergedPalace:!!site.merged&&hasPalace({...c,...override})})}

function completeSite(site){const c=configFor(site),plan=sitePlan(site);return !!c?.confirmed&&!!plan?.canConfirm}
function allSitesComplete(){const sites=allPlanningSites();return sites.length>0&&sites.every(completeSite)}
function savePlanning(){state.division=configFor()?.division||null;state.model=configFor()?.palaceModel||null;save()}
function selectionChanged(){planningSiteCache.clear();state.mergeGroups=state.mergeGroups.filter(g=>g.lots.length>=2&&g.lots.every(n=>state.selectedLots.includes(n))&&Planner18.connected(plots.filter(p=>g.lots.includes(p.lot)),adjacency));planningSiteCache.clear();mergePickerOpen=false;mergeDraftSite=null;const site=activePlanningSite();state.activeSite=site?.id||null;for(const s of allPlanningSites())configFor(s);savePlanning();renderSelectedLands();renderPlotInfo();updateMapSelection();if(listMode)filterPlots()}

function renderSelectedLands(){const ps=selectedPlots();$('#multi-select-toggle').checked=state.multiSelect;$('#selected-lands').hidden=!ps.length;$('#selected-lands').innerHTML=ps.map(p=>`<button type="button" class="selected-land-chip" data-remove-land="${p.lot}" aria-label="إزالة ${unitTitle(p)}">${p.lot}<span aria-hidden="true">×</span></button>`).join('')+(ps.length?`<span class="selected-land-total">${ps.length} ${ps.length===1?'أرض':'أراضٍ'} · ${fmt(ps.reduce((n,p)=>n+p.area_sqm,0))} م² صافي</span>`:'');$('#selected-fit').hidden=ps.length<2;$('#merge-controls').hidden=ps.length<2;$('#merge-controls').innerHTML='<p class="fineprint">ستظهر الأراضي معًا في الخطوة التالية، مع تخصيص كل أرض أو دمج أراضٍ متجاورة لقصر خاص.</p>'}
$('#multi-select-toggle').onchange=()=>{state.multiSelect=$('#multi-select-toggle').checked;if(!state.multiSelect&&state.selectedLots.length>1)state.selectedLots=state.selectedLots.includes(state.plot)?[state.plot]:state.selectedLots.slice(0,1);selectionChanged()};
$('#selected-lands').onclick=e=>{const b=e.target.closest('[data-remove-land]');if(!b)return;state.selectedLots=state.selectedLots.filter(n=>n!==unitKey(b.dataset.removeLand));if(state.plot===unitKey(b.dataset.removeLand))state.plot=state.selectedLots[0]||null;inspectedPlot=state.plot;selectionChanged()};
$('#selected-fit').onclick=()=>{if(listMode)$('#map-toggle').click();$('#plot-search').value='';$('#zone-filter').value='';$('#area-filter').value='';favoritesOnly=false;$('#favorites-filter').checked=false;filterPlots();fitPlots(selectedPlots())};
function setPlanningTarget(id){if(!allPlanningSites().some(s=>s.id===id))return;state.activeSite=id;mergePickerOpen=false;mergeDraftSite=null;const c=configFor();currentModel=c?.palaceModel||'A';currentFloor=modelInView().floors[0].id;modelPreviewOpen=false;savePlanning();if(state.step===1)renderDivision();if(state.step===3)renderModels()}
function usageChoices(){
 const site=activePlanningSite(),multi=state.selectedLots.length>1,merge={id:'merge',name:'دمج الأراضي',copy:'دمج الأقسام المتجاورة بحدود مشتركة.',symbol:'▱▱'},vacant={id:'vacant',name:'أرض فضاء',copy:'احتفظ بها للتوسع أو الاستثمار.',symbol:'▱'};
 if(site?.unitKind==='A')return multi?[merge]:[];
 if(site?.unitKind==='B')return[{id:'villa-only',name:site.merged?'أرض للفلل':'أرض لفيلا واحدة',copy:'أرض فقط؛ مخططات الفلل غير متوفرة حاليًا.',symbol:'▫'},vacant,...(multi?[merge]:[])];
 return[...divisions,...(multi?[{id:'villas-only',name:'فيلتان',copy:'حصتا أرض متساويتان، دون قصر.',symbol:'▫ ▫'},merge,vacant]:[])];
}

function renderSiteTabs(hostId){$(hostId).innerHTML=allPlanningSites().map(s=>`<button type="button" data-edit-site="${s.id}" class="${activePlanningSite()?.id===s.id?'is-active':''}" aria-pressed="${activePlanningSite()?.id===s.id}">${esc(s.merged?s.lots.join(' + '):s.lots[0])}<span>${completeSite(s)?'✓':'○'}</span></button>`).join('')}
function sceneData(){return allPlanningSites().map(site=>({...site,plan:sitePlan(site)||{parts:[],labels:[],envelopes:[Planner11.envelope(site.parcel.points,site.parcel)],frame:Planner12.frame(site.parcel),sourceToRender:Planner12.sourceToRender(site,site.renderParcel),previewOnly:true},confirmed:completeSite(site)}))}
function renderSceneBase(hostId,mode='edit'){const host=$(hostId),data=sceneData(),key=hostId+':'+state.selectedLots.join(','),previous=sceneViews.get(key);host.innerHTML=sceneMarkup({id:hostId.slice(1)+'-svg',plots:selectedPlots(),allPlots:plots,sites:data,activeSite:activePlanningSite()?.id,mode,serviceSymbols,backgroundHref:asset('assets/masterplan-neutral-v13.svg')});const svg=host.querySelector('svg');if(!svg)return;if(previous)svg.setAttribute('viewBox',previous.join(' '));host.dataset.sceneKey=key;host.dataset.baseView=svg.getAttribute('data-base-view')||svg.getAttribute('viewBox');host.dataset.mode=mode;host.querySelectorAll('[data-site]').forEach(el=>{el.setAttribute('aria-current',String(el.getAttribute('data-site')===state.activeSite));el.classList.toggle('is-villas-only',data.find(s=>s.id===el.getAttribute('data-site'))?.plan?.division==='villas-only')})}
function renderScene(hostId,mode='edit'){renderSceneBase(hostId,mode);land19.enhanceScene($(hostId),allPlanningSites());}

function renderAllEditScenes(){renderScene('#planning-canvas');if(state.step===3)renderScene('#model-scene')}
function scenePoint(svg,x,y){const m=svg.getScreenCTM();if(!m)return[0,0];const p=new DOMPoint(x,y).matrixTransform(m.inverse());return[p.x,p.y]}
function changeSceneView(host,factor,point){const svg=host.querySelector('svg');if(!svg)return;const v=svg.getAttribute('viewBox').split(/[ ,]+/).map(Number),b=(host.dataset.baseView||'').split(/[ ,]+/).map(Number),min=(b[2]||v[2])*.12,max=(b[2]||v[2])*5,next=Math.max(min,Math.min(max,v[2]*factor)),f=next/v[2],p=point||[v[0]+v[2]/2,v[1]+v[3]/2],nv=[p[0]-(p[0]-v[0])*f,p[1]-(p[1]-v[1])*f,next,v[3]*f];svg.setAttribute('viewBox',nv.join(' '));sceneViews.set(host.dataset.sceneKey,nv)}
for(const hostId of ['#planning-canvas','#model-scene']){const host=$(hostId);let drag=null;host.addEventListener('wheel',e=>{const svg=host.querySelector('svg');if(!svg)return;e.preventDefault();changeSceneView(host,Math.exp(Math.max(-150,Math.min(150,e.deltaY))*.0025),scenePoint(svg,e.clientX,e.clientY))},{passive:false});host.addEventListener('pointerdown',e=>{if(e.button!==0)return;const svg=host.querySelector('svg');if(!svg)return;drag={x:e.clientX,y:e.clientY,last:[e.clientX,e.clientY],site:e.target.closest('[data-site]')?.getAttribute('data-site'),moved:false};svg.setPointerCapture(e.pointerId)});host.addEventListener('pointermove',e=>{if(!drag)return;const svg=host.querySelector('svg');if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;if(drag.moved&&svg){const a=scenePoint(svg,...drag.last),b=scenePoint(svg,e.clientX,e.clientY),v=svg.getAttribute('viewBox').split(/[ ,]+/).map(Number);v[0]-=b[0]-a[0];v[1]-=b[1]-a[1];svg.setAttribute('viewBox',v.join(' '));sceneViews.set(host.dataset.sceneKey,v)}drag.last=[e.clientX,e.clientY]});host.addEventListener('pointerup',()=>{const d=drag;drag=null;if(d?.site&&!d.moved)setPlanningTarget(d.site)});host.addEventListener('pointercancel',()=>drag=null);host.addEventListener('keydown',e=>{const target=e.target.closest('[data-site]');if(target&&(e.key==='Enter'||e.key===' ')){e.preventDefault();setPlanningTarget(target.getAttribute('data-site'))}})}
document.addEventListener('click',e=>{const edit=e.target.closest('[data-edit-site]');if(edit)setPlanningTarget(edit.dataset.editSite);const zoom=e.target.closest('[data-scene-zoom]');if(zoom){const host=$(zoom.dataset.host),svg=host.querySelector('svg');if(!svg)return;if(zoom.dataset.sceneZoom==='reset'){sceneViews.delete(host.dataset.sceneKey);renderScene(zoom.dataset.host,host.dataset.mode)}else changeSceneView(host,zoom.dataset.sceneZoom==='in'?.8:1.25)}});
function mergeCandidates(){const current=activePlanningSite();return selectedPlots().filter(p=>!state.mergeGroups.some(g=>g.id!==current?.id&&g.lots.includes(p.lot)))}
function renderMergePanel(){const site=activePlanningSite(),show=state.selectedLots.length>1&&mergePickerOpen;$('#merge-panel').hidden=!show;$('#merged-editor-state').hidden=!site?.merged;if(!show)return;if(mergeDraftSite!==site.id){mergeDraft=new Set(site.lots);mergeDraftSite=site.id}$('#merge-picks').innerHTML=mergeCandidates().map(p=>`<label><input type="checkbox" data-merge-lot="${p.lot}" ${mergeDraft.has(p.lot)?'checked':''}>${p.lot}</label>`).join('');$('#merge-create').textContent=site.merged?'تحديث الأراضي المدمجة':'دمج الأراضي المحددة';$('#merge-groups').innerHTML=state.mergeGroups.map(g=>`<span class="merge-group-badge">أراضٍ مدمجة · ${g.lots.join(' + ')}<button type="button" data-unmerge="${g.id}" aria-label="فك دمج ${g.lots.join(' و ')}">×</button></span>`).join('');updateMergeButton()}
function updateMergeButton(){const ids=$$('[data-merge-lot]:checked').map(el=>unitKey(el.dataset.mergeLot));mergeDraft=new Set(ids);const valid=ids.length>=2&&Planner18.connected(plots.filter(p=>ids.includes(p.lot)),adjacency);$('#merge-create').disabled=!valid;$('#merge-help').textContent=ids.length>=2&&!valid?'الدمج متاح للأراضي المتجاورة بحدود مشتركة فقط.':ids.length<2?'حدد أرضين متجاورتين على الأقل.':'الدمج متاح: A مع A للقصور الجديدة، B مع B للفلل، وA مع B لقصر بكامل الأرض.'}
$('#merge-picks').onchange=updateMergeButton;
$('#merge-create').onclick=()=>{const ids=$$('[data-merge-lot]:checked').map(el=>unitKey(el.dataset.mergeLot)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})),old=activePlanningSite();if(ids.length<2||ids.some(n=>!state.selectedLots.includes(n)||!canSelectPlot(n))||!Planner18.connected(plots.filter(p=>ids.includes(p.lot)),adjacency)||state.mergeGroups.some(g=>g.id!==old?.id&&g.lots.some(n=>ids.includes(n))))return;const geometry=Planner18.mergedSite(ids,plots,deeds,adjacency);if(!geometry)return toast('تعذر تكوين حدود دمج متصلة لهذه المجموعة. اختر أراضي أخرى.');const previous=state.mergeGroups.find(g=>g.id===old?.id),oldConfig=old?.merged?{...configFor(old)}:null,group={id:'merge-'+ids.join('-'),lots:ids,brief:previous?.brief||''};state.mergeGroups=state.mergeGroups.filter(g=>g.id!==old?.id);state.mergeGroups.push(group);if(oldConfig)state.programs[group.id]={...oldConfig,division:'palace',confirmed:false};state.activeSite=group.id;planningSiteCache.clear();mergeDraftSite=null;mergePickerOpen=false;configFor().confirmed=false;savePlanning();renderDivision()};
function unmergeGroup(id){const group=state.mergeGroups.find(g=>g.id===id);if(!group)return;state.mergeGroups=state.mergeGroups.filter(g=>g.id!==id);planningSiteCache.clear();state.activeSite=String(group.lots[0]);mergePickerOpen=false;mergeDraftSite=null;savePlanning();renderDivision()}
$('#merge-groups').onclick=e=>{const b=e.target.closest('[data-unmerge]');if(b)unmergeGroup(b.dataset.unmerge)};
$('#unmerge-active').onclick=()=>unmergeGroup(activePlanningSite()?.id);
$('#edit-merge-active').onclick=()=>{mergePickerOpen=true;mergeDraftSite=null;renderDivision()};
$('#merge-cancel').onclick=()=>{mergePickerOpen=false;mergeDraftSite=null;renderDivision()};
function invalidateActive(){const c=configFor();if(c)c.confirmed=false;savePlanning()}
function renderDivision(){const sites=allPlanningSites(),site=activePlanningSite();if(!site)return;const c=configFor(site),plan=sitePlan(site),family=familyForSite(site,c),choices=modelsFor(site,c),isB=site.unitKind==='B';renderSiteTabs('#planning-site-tabs');renderScene('#planning-canvas');$('#site-editor-title').textContent=site.title;$('#site-net-area').textContent=fmt(site.areaSqm)+' م² صافي';$('#site-progress').textContent=`${sites.filter(completeSite).length} من ${sites.length} مواقع مكتملة`;
 const uses=usageChoices();$('#usage-grid').hidden=site.merged&&!isB||!uses.length;$('#usage-title').hidden=site.merged&&!isB||!uses.length;$('#usage-title').textContent=site.unitKind==='A'?'القسم A مخصص لقصر جديد':'كيف تريد استخدام هذه الأرض؟';$('#usage-grid').innerHTML=uses.map(d=>`<button type="button" class="${d.id==='merge'?'usage-merge ':''}${d.id==='vacant'?'usage-vacant ':''}${d.id==='merge'?mergePickerOpen?'is-selected':'':c.division===d.id?'is-selected':''}" data-usage="${d.id}" aria-pressed="${d.id==='merge'?mergePickerOpen:c.division===d.id}"><strong>${esc(d.name)}</strong><small>${esc(d.copy)}</small></button>`).join('');
 $('#palace-picks-wrap').hidden=!hasPalace(c);$('#palace-model-picks').innerHTML=choices.filter(m=>['A','B','C'].includes(modelCode(m))).map(m=>`<button type="button" data-pick-palace="${m.id}" class="${c.palaceModel===m.id?'is-selected':''}" aria-pressed="${c.palaceModel===m.id}">${palaceIconMarkup(modelCode(m))}<b>${modelCode(m)}</b><small>${site.merged?'تكوين للدمج · مرجع للشكل':family==='new'?targetBuiltArea18(site,c)!==null?'قصر جديد · مستهدف 800م² بناء':'قصر جديد · مرجع للشكل':fmt(m.area,0)+' م² بناء'}</small></button>`).join('');$('#planning-extra-wrap').hidden=!!site.merged||family!=='old';$('#planning-extra-models').innerHTML=choices.filter(m=>!['A','B','C'].includes(modelCode(m))).map(m=>`<button type="button" data-pick-palace="${m.id}" class="${c.palaceModel===m.id?'is-selected':''}" aria-pressed="${c.palaceModel===m.id}">${esc(m.name)} · ${m.area} م²</button>`).join('');
 $('#switch-side').hidden=!['one-villa','two-villas'].includes(c.division)||site.merged;$('#switch-side').textContent=c.flip?'تبديل: القصر إلى جهة الشارع الرئيسي ↻':'تبديل جهتي القصر والفلل ↻';$('#recenter-palace').hidden=!hasPalace(c)||family==='new';renderInlinePlans(site,c);
 $('#site-area-details').innerHTML=(site.merged?'<p class="family-note">مسطح البناء يحدد بعد تصميم المجموعة المدمجة.</p>':site.unitKind==='A'?'<p class="family-note">اختر H أو الفناء أو المستطيل. المخططات الحالية مرجع للشكل حتى مطابقتها مع مستهدف البناء.</p>':'')+(plan?plan.values.map((v,i)=>`<div class="area-row"><span>${esc(plan.labels[i])}</span><b dir="ltr">${fmt(v/100)} م² أرض</b></div>`).join(''):'')+(!site.merged&&site.sourceUnits?.[0]?.section?dimensions(site.sourceUnits[0]):'')+targetMarkup18(site,c);
 const valid=!!plan?.canConfirm;$('#site-validation').className='site-validation '+(valid?'is-good':'is-error');$('#site-validation').textContent=!c.division?'اختر استخدام هذه الأرض.':c.division==='vacant'?'أرض فضاء محفوظة للتوسع أو الاستثمار، دون مبانٍ.':isB?'أرض مخصصة للفلل؛ لا تتوفر مخططات مبانٍ بعد. تظهر حدود البناء المبدئية بخط أسود متقطع.':family==='new'?'أيقونة تخطيطية تملأ نطاق الارتدادات؛ مخططات القصر الأصلية لا تتغير.':site.merged?valid?`تكوين ${modelCode(catalog.models.find(m=>m.id===c.palaceModel))} موسّع بنسبة موحدة ×${fmt(plan.footprintScale||1,2)} داخل الارتدادات المبدئية؛ يحتاج تطوير مخططات خاصة.`:'لم يُثبت استيعاب التكوين داخل حدود الدمج. جرّب نموذجًا آخر أو غيّر المجموعة.':c.division==='villas-only'?'حصتان صافيتان متساويتان للفلل؛ لا توجد مخططات مبانٍ حاليًا.':valid?family==='new'?'ملاءمة مبدئية من الصور المتاحة، على محاور الأرض ودون تصغير. الأبعاد والارتدادات تحتاج اعتمادًا.':'النموذج داخل حدود البناء المبدئية، على محاور الأرض ودون تصغير.':plan?.proposal?'يتوفر توزيع يزيد حصة القصر لاستيعاب النموذج. يمكنك معاينته واعتماده.':'لم يُثبت تموضع هذا النموذج. الاستعراض متاح؛ جرّب نموذجًا آخر أو دمج أرض مجاورة.';
 $('#apply-site-proposal').hidden=!plan?.proposal;$('#site-confirm').disabled=!valid;$('#site-confirm').textContent=completeSite(site)?allSitesComplete()?needsArchitecture()?'متابعة لاختيار الطراز':'متابعة إلى الملخص':'محفوظ ✓ · انتقل للأرض التالية':'اعتمد هذا الاختيار وانتقل للتالي';
 $('#custom-request-fields').hidden=!site.merged||isB;const group=state.mergeGroups.find(g=>g.id===site.id);$('#giant-palace-brief').value=group?.brief||'';
 $('#setback-details-v13').hidden=c.division==='vacant';$('#setback-rows').innerHTML=(plan?.envelopes||[]).flatMap((env,i)=>env.rules.filter(r=>Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>.5).map(r=>`<tr><td>${esc(plan.labels[i])}</td><td>${r.kind==='street'?`شارع ${r.width||'غير متحقق'}م`:'جار / حد داخلي'}</td><td>${fmt(r.metres,1)} م</td></tr>`)).join('');renderMergePanel();const mergedState=$('#merged-editor-state');mergedState.hidden=!site.merged;if(site.merged){mergedState.querySelector('strong').textContent=isB?'أراضٍ مدمجة للفلل':'دمج الأراضي · قصر واحد موسّع';mergedState.querySelector('p').textContent=isB?'أراضٍ متجاورة للفلل دون افتراض مخططات لها.':family==='new'?'اختر أحد القصور الجديدة بنفس نسبه على الأقسام A المتجاورة.':'اختر أحد النماذج السابقة على الأرض المدمجة، مع الحفاظ على نسبه.'}renderNav();
}

$('#usage-grid').onclick=e=>{const b=e.target.closest('[data-usage]');if(!b||!usageChoices().some(d=>d.id===b.dataset.usage))return;if(b.dataset.usage==='merge'){mergePickerOpen=!mergePickerOpen;mergeDraftSite=null;renderDivision();return}mergePickerOpen=false;const c=configFor();c.division=b.dataset.usage;c.palaceShare=null;c.rotation=0;invalidateActive();renderDivision()};
for (const hostId of ['#palace-model-picks', '#planning-extra-models']) {
 const host = $(hostId);
 const activate = button => {
  const id = button.dataset.pickPalace;
  const configuration = configFor();
  if (!modelsFor().some(model => model.id === id)) return;
  if (configuration.palaceModel !== id) {
   configuration.palaceModel = id;
   configuration.rotation = 0;
   invalidateActive();
   renderDivision();
  }
  host.querySelector(`[data-pick-palace="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
 };
 host.onclick = event => {
  const button = event.target.closest('[data-pick-palace]');
  if (button) activate(button);
 };
 host.addEventListener('keydown', event => moveChoice(event, '[data-pick-palace]', activate));
}
$('#switch-side').onclick=()=>{const c=configFor();c.flip=!c.flip;invalidateActive();renderDivision()};$('#recenter-palace').onclick=()=>{const c=configFor();c.rotation=0;invalidateActive();renderDivision()};
$('#apply-site-proposal').onclick=()=>{const plan=sitePlan(),c=configFor();if(!plan?.proposal)return;Object.assign(c,plan.proposal.config||{palaceShare:plan.proposal.share});invalidateActive();renderDivision()};
$('#site-confirm').onclick=()=>{if(allSitesComplete()){goStep(needsArchitecture()?2:4);return}const site=activePlanningSite(),plan=sitePlan(site);if(!plan?.canConfirm)return;configFor(site).confirmed=true;savePlanning();const next=allPlanningSites().find(s=>!completeSite(s));if(next)state.activeSite=next.id;mergePickerOpen=false;mergeDraftSite=null;savePlanning();renderDivision();if(!next)toast('اكتمل تخصيص الأراضي. راجعها معًا ثم تابع.')};
$('#giant-palace-brief').oninput=e=>{const g=state.mergeGroups.find(g=>g.id===state.activeSite);if(g){g.brief=e.target.value.slice(0,500);savePlanning()}};


let journeyOpen=false,galleryStyle='all',journeyReturnScroll=0,journeyReturnFocus=null;
function openJourney(push=true){if(!catalog||journeyOpen)return;journeyReturnScroll=window.scrollY;journeyReturnFocus=document.activeElement;galleryStyle=state.style||'all';journeyOpen=true;$('#experience').hidden=true;$('#journey-page').hidden=false;document.body.classList.add('is-journey');if(push)history.pushState({marinaJourney:true},'','#journey');journeyIndex=0;renderJourney();window.scrollTo({top:0,behavior:'instant'});$('#journey-back').focus({preventScroll:true})}
function closeJourney(useHistory=true){if(!journeyOpen)return;if(useHistory&&history.state?.marinaJourney){history.back();return}journeyOpen=false;if($('#image-dialog').open)$('#image-dialog').close();$('#journey-page').hidden=true;$('#experience').hidden=false;document.body.classList.remove('is-journey');if(location.hash==='#journey')history.replaceState(null,'',location.pathname+location.search);window.scrollTo({top:journeyReturnScroll,behavior:'instant'});journeyReturnFocus?.focus({preventScroll:true})}
$('#journey-back').onclick=()=>closeJourney();
window.addEventListener('popstate',()=>{if(restoredVersion<18&&state.selectedLots.some(blockSection18)&&!restoredBlockedPlot)toast('حُدثت مساحات البلوك الأول وفق الملف الجديد. راجع توزيع أقسامك واعتمدها مجددًا.');if(location.hash==='#journey')openJourney(false);else closeJourney(false)});


let modelPreviewOpen=false;
function modelInView(){return catalog.models.find(m=>m.id===currentModel)||modelsFor()[0]||catalog.models[0]}
function renderModelsBase(){const site=activePlanningSite(),c=configFor(site),choices=modelsFor(site,c),family=familyForSite(site,c);if(choices.length&&!choices.some(m=>m.id===currentModel))currentModel=c.palaceModel;const m=modelInView();renderSiteTabs('#model-site-tabs');renderScene('#model-scene');$('#model-review-context').textContent=site?site.title+' · '+(c?.division==='vacant'?'أرض فضاء':!hasPalace(c)?site.unitKind==='B'?'أرض للفلل':'فيلتان دون قصر':family==='new'?site.merged?'القصور الجديدة · مرجع للشكل':targetCopy18(site,c)||'القصور الجديدة · مرجع للشكل':'النماذج السابقة'):'';
 $('#model-switch').innerHTML=choices.filter(x=>['A','B','C'].includes(modelCode(x))).map(x=>`<button type="button" class="choice-card model-card ${x.id===currentModel?'is-viewing':''} ${x.id===c?.palaceModel?'is-selected':''}" data-model-view="${x.id}" aria-pressed="${x.id===currentModel}"><span class="model-letter">${modelCode(x)}</span><span><span class="choice-name">${esc(x.name)}</span><span class="choice-copy">${esc(x.shape)}</span><span class="model-card-area">${site?.merged?'مرجع للشكل · تصميم مدمج خاص':x.family==='new'?targetCopy18(site,c)||'مخططات مرجعية للشكل':fmt(x.area,0)+' م² بناء'}</span></span><span class="review-model-status">${x.id===c?.palaceModel?'معتمد':x.id===currentModel?'قيد المعاينة':''}</span></button>`).join('')||`<p class="family-note">${c?.division==='vacant'?'هذه الأرض محفوظة فضاء دون نموذج بناء.':'هذه الحصة مخصصة للفلل. ستُضاف مخططاتها عند توفرها.'}</p>`;
 $('#extra-model-switch').innerHTML=choices.filter(x=>!['A','B','C'].includes(modelCode(x))).map(x=>`<button type="button" class="choice-card ${x.id===currentModel?'is-viewing':''} ${x.id===c?.palaceModel?'is-selected':''}" data-model-view="${x.id}" aria-pressed="${x.id===currentModel}">${esc(x.name)} · ${x.area} م²</button>`).join('');$('#additional-models').hidden=!!site?.merged||family!=='old';$('#model-preview').hidden=!modelPreviewOpen||!choices.length;
 const candidate=site&&c?.division&&hasPalace(c)&&choices.some(x=>x.id===m.id)?sitePlan(site,{palaceModel:m.id,rotation:0}):null;$('#assign-reviewed-model').hidden=!candidate;$('#assign-reviewed-model').disabled=!!candidate&&!candidate.canConfirm&&!candidate.proposal;$('#assign-reviewed-model').textContent=candidate?.canConfirm?`اعتمد ${m.name} على ${site.title} ←`:'تطبيق توزيع يستوعب هذا النموذج ←';$('#model-fit-review').textContent=!candidate?'لا يوجد نموذج قصر لهذا الاستخدام.':candidate.canConfirm?family==='new'?'اختيار تخطيطي وفق نطاق الارتدادات؛ مخططات القصر الأصلية كما وردت.':site.merged?'تكوين موسّع بنفس النسب، يحتاج تطوير مخططات تفصيلية.':'النموذج قابل للتموضع ضمن الارتدادات المبدئية.':candidate.proposal?'يوجد توزيع بديل يستوعبه.':'استعراض متاح؛ يحتاج التموضع إلى أرض أكبر أو ترتيب آخر.';
 if(!modelPreviewOpen||!choices.length)return;$('#model-area-label').textContent=m.name+' · '+(site?.merged?'مرجع للتصميم المدمج':m.family==='new'?targetCopy18(site,c)||'مخططات مرجعية للشكل':modelSummary(m));$('#model-shape').textContent=m.shape;$('#model-area-note').textContent=site?.merged?'مخططات مرجعية للشكل؛ تطور مخططات خاصة للمجموعة المدمجة ويحدد مسطح البناء بعد تصميمها.':m.family==='new'?(targetBuiltArea18(site,c)!==null?'مستهدف القصر 800م² لإجمالي جميع الأدوار. المخططات الحالية مرجع للشكل حتى مطابقتها مع المستهدف. ':'المخططات الحالية مرجع للشكل. ')+'أرض المخططات المرجعية 35 × 28.55م؛ مساحة أرضك المختارة معروضة في مخطط التوزيع.':m.areaNote||'إجمالي مسطحات البناء لجميع الأدوار.';$('#floor-tabs').innerHTML=m.floors.map(f=>`<button type="button" class="tab-button ${f.id===currentFloor?'is-active':''}" data-floor="${f.id}" role="tab" aria-selected="${f.id===currentFloor}">${esc(f.name)}</button>`).join('');const floor=m.floors.find(f=>f.id===currentFloor)||m.floors[0];$('#plan-image').classList.toggle('is-light-plan',m.planTone==='light');$('#plan-image').classList.toggle('is-monochrome-plan',!!m.monochromePlans);$('#plan-image').src=planImageData(m,floor,asset);$('#plan-image').alt=`${m.name}، ${floor.name}`;$('#floor-details').innerHTML=(floor.details||[]).map(s=>`<li>${esc(s)}</li>`).join('');
}
function renderModels(){modelPreviewOpen=true;renderModelsBase();const sites=allPlanningSites(),style=selectedStyle();$('#review-overview19').innerHTML=`<div class="review-counts19"><div><strong>${new Set(selectedPlots().map(p=>p.parentLot||p.lot)).size}</strong><span>قطع أصلية مختارة</span></div><div><strong>${sites.length}</strong><span>مواقع بعد الدمج</span></div><div><strong>${esc(style?.name||'لم يحدد')}</strong><span>الطراز الموحد</span></div></div><div class="review-selected19"><div><span class="kicker">اختياراتك الحالية</span>${sites.map(site=>{const c=configFor(site),m=catalog.models.find(m=>m.id===c?.palaceModel);return `<article><h3>${esc(site.title)}</h3><p>${esc(hasPalace(c)?m?.name||'لم يحدد النموذج':c?.division==='vacant'?'أرض فضاء':'أرض للفلل')}</p><small>${esc(hasPalace(c)?m?.shape||'':'')} · ${fmt(site.areaSqm)} م² أرض</small></article>`}).join('')}</div>${style?`<figure><img src="${asset(styleSketch19(style.id))}" alt="سكتش الطراز المختار"><figcaption>${esc(style.name)} · الطراز الذي اخترته</figcaption></figure>`:''}</div>`;const c=configFor();if(currentModel===c?.palaceModel)$('#assign-reviewed-model').hidden=true;}

function previewModel(id){if(!modelsFor().some(m=>m.id===id))return;currentModel=id;currentFloor=modelInView().floors[0].id;modelPreviewOpen=true;renderModels()}
for (const hostId of ['#model-switch', '#extra-model-switch']) {
 const host = $(hostId);
 const inspect = button => {
  const id = button.dataset.modelView;
  previewModel(id);
  host.querySelector(`[data-model-view="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
 };
 host.onclick = event => {
  const button = event.target.closest('[data-model-view]');
  if (button) inspect(button);
 };
 host.addEventListener('keydown', event => moveChoice(event, '[data-model-view]', inspect));
}
$('#floor-tabs').onclick=e=>{const b=e.target.closest('[data-floor]');if(b){currentFloor=b.dataset.floor;renderModels()}};
$('#plan-stage').onclick=()=>{const m=modelInView();openImages(modelImages(m,activePlanningSite()),m.floors.findIndex(f=>f.id===currentFloor))};
$('#assign-reviewed-model').onclick=()=>{const site=activePlanningSite(),c=configFor(site);if(!modelsFor(site,c).some(m=>m.id===currentModel)||!hasPalace(c))return;const candidate=sitePlan(site,{palaceModel:currentModel,rotation:0});if(candidate?.canConfirm){c.palaceModel=currentModel;c.rotation=0;c.confirmed=true}else if(candidate?.proposal){Object.assign(c,candidate.proposal.config||{palaceShare:candidate.proposal.share});c.palaceModel=currentModel;c.confirmed=!!sitePlan(site).canConfirm}else return;savePlanning();renderModels()};

$('#journey-style-filter').onclick=e=>{const b=e.target.closest('[data-gallery-style]');if(b){galleryStyle=b.dataset.galleryStyle;journeyIndex=0;renderJourney()}};
function renderJourney(){const style=catalog.styles.find(s=>s.id===galleryStyle)||{id:'all',name:'جميع الطرز'};$('#journey-style-filter').innerHTML=[{id:'all',name:'جميع الصور'},...catalog.styles].map(s=>`<button type="button" data-gallery-style="${s.id}" class="tab-button ${galleryStyle===s.id?'is-active':''}" aria-pressed="${galleryStyle===s.id}">${s.name}</button>`).join('');journeyAlbum=[];const groups=catalog.journey.map(g=>({...g,items:g.items.filter(item=>style.id==='all'||item.styles?.includes(style.id))}));let sharedCount=0;$('#journey-nav').innerHTML=groups.map((g,i)=>`<button class="tab-button ${i===journeyIndex?'is-active':''}" data-journey="${i}" aria-controls="journey-group-${g.id}">${esc(g.name)}<span class="nav-count">${g.items.length}</span></button>`).join('');$('#journey-title').textContent=`رحلة القصر · ${style.name}`;$('#journey-intro').textContent=`تفاصيل ${style.name} من الوصول إلى الأجنحة والحديقة. اختر القسم الذي ترغب في استعراضه.`;$('#journey-grid').innerHTML=groups.map((g,groupIndex)=>{const cards=g.items.map(item=>{const i=journeyAlbum.length;journeyAlbum.push({image:item.image,title:`${item.name} · ${style.name}`});if(item.shared)sharedCount++;return `<article class="journey-card ${item.shared?'is-shared':''}"><button data-journey-image="${i}" aria-label="تكبير صورة ${esc(item.name)}"><img src="${asset(item.image)}" alt="${esc(item.name)} · ${esc(style.name)}" loading="lazy" decoding="async">${item.shared?'<span class="shared-badge">مشترك بين الطرز</span>':''}<span class="photo-open">عرض الصورة ↗</span></button><div class="journey-card-body"><h3>${esc(item.name)}</h3><p>${esc(item.description)}</p><small>رحلة القصر · صفحة ${item.sourcePage}</small></div></article>`}).join('');return `<section class="journey-group" id="journey-group-${g.id}" aria-labelledby="journey-heading-${g.id}"><header class="journey-group-heading"><div><span class="kicker">0${groupIndex+1} / ${esc(style.name)}</span><h3 id="journey-heading-${g.id}">${esc(g.name)}</h3><p>${esc(g.intro)}</p></div><span class="journey-group-count">${g.items.length} مشاهد</span></header><div class="journey-grid">${cards}</div></section>`}).join('')+`<section class="journey-group services-group"><header class="journey-group-heading"><div><span class="kicker">من التصميم إلى التسليم</span><h3>الأنظمة والخدمات</h3><p>تفاصيل تنسّق ضمن النطاق المعتمد، وتخدم الطرز الثلاثة.</p></div></header><div class="journey-grid">${(catalog.services||[]).map(s=>`<article class="journey-card service-info"><div class="journey-card-body"><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p><small>تحدد الخدمات المشمولة في نطاق المشروع المعتمد.</small></div></article>`).join('')}</div></section>`;$('#style-journey-status').textContent=`${journeyAlbum.length} صورة · ${sharedCount} مشتركة بين الطرز` ;$('#journey-count').textContent=`7 أقسام · ${style.name}`}
$('#journey-nav').onclick=e=>{const b=e.target.closest('[data-journey]');if(!b)return;journeyIndex=Number(b.dataset.journey);$$('#journey-nav button').forEach(el=>el.classList.toggle('is-active',el===b));$(`#journey-group-${catalog.journey[journeyIndex].id}`).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'})};$('#journey-grid').onclick=e=>{const b=e.target.closest('[data-journey-image]');if(b)openImages(journeyAlbum,Number(b.dataset.journeyImage))};
function summaryData(){
 const selected=selectedPlots();
 return{version:19,createdAt:new Date().toISOString(),areaBasis:'source-pdf-sections-and-brochure-net-no-second-deduction',subdivisionBasis:'source-pdf-area-share-within-original-masterplan-outline',
  sectionSource:{fileName:'احياء القصور -الرخاء3.pdf',page:1,dimensionsAreIndependentSourceValues:true,displayBoundaryIsSurvey:false},
  style:needsArchitecture()?selectedStyle()?.name||null:null,styleId:selectedStyle()?.id||null,guide:handbook19.getSnapshot(),
  plots:selected.map(p=>({id:p.lot,number:unitLabel(p),parentLot:p.parentLot,section:p.section||null,netAreaSqm:p.area_sqm,lengthM:p.section?p.measurementData.lengthM:null,depthM:p.section?p.measurementData.depthM:null,dimensionSource:p.section?'user-pdf-table':null,areaBasis:p.section?'user-pdf-table':'brochure-net',status:plotStatus(p),facts:land19.facts(p),preliminary:!!p.section})),
  totalNetAreaSqm:selected.reduce((n,p)=>n+areaCents(p.area_sqm),0)/100,
  sites:allPlanningSites().map(site=>{const c=configFor(site),p=sitePlan(site),g=state.mergeGroups.find(g=>g.id===site.id),m=hasPalace(c)?catalog.models.find(m=>m.id===c.palaceModel):null,target=targetBuiltArea18(site,c),unit=!site.merged?site.sourceUnits?.[0]:null;
   return{id:site.id,lots:site.lots,title:site.title,unitKind:site.unitKind,merged:site.merged,netAreaSqm:site.areaSqm,reportedLengthM:unit?.measurementData?.lengthM??null,reportedDepthM:unit?.measurementData?.depthM??null,
    usage:c.division==='vacant'?'أرض فضاء':site.unitKind==='B'?site.merged?'أرض للفلل':'أرض لفيلا واحدة':site.merged?'قصر موسّع على أراضٍ مدمجة':c.division==='villas-only'?'فيلتان دون قصر':divisions.find(d=>d.id===c.division)?.name,
    model:m?.id||null,modelName:m?.name||null,modelCode:m?modelCode(m):null,modelFamily:m?.family||null,modelAreaSqm:site.merged?null:m?.area??null,referenceLandAreaSqm:m?.referenceLandArea??null,
    targetBuiltAreaSqm:target,targetBuiltAreaStatus:target===null?null:'design-target',targetBuiltAreaBasis:target===null?null:'total-all-floors',mergedBuiltAreaStatus:site.merged?'to-be-designed':null,
    modelPlansReferenceOnly:!!site.merged||m?.family==='new',expandedMassing:!!p?.expandedMassing,uniformScale:p?.footprintScale||1,displayDimensionsM:p?.footprints?.[0]?.dimensions||null,schematicIcon:!!p?.schematicVisual,displayBasis:p?.schematicVisual?'schematic-setback-envelope':'physical-reference-dimensions',originalPlansUnchanged:true,
    actualModelFitStatus:p?.actualModelFitStatus||p?.modelFitStatus||null,footprintMeasurementBasis:m?.family==='new'?'schematic-display-original-plans-unchanged':'existing-model-dimensions',requestedBuiltAreaSqm:null,flip:c.flip,allocations:p?.values.map((n,i)=>({label:p.labels[i],netLandAreaSqm:n/100}))||[],confirmed:completeSite(site),fitStatus:p?.modelFitStatus||'unselected',villaPlansAvailable:false,customBrief:g?.brief||null,approved:false};
  }),notice:'مساحات وأبعاد أقسام البلوك الأول من ملف «احياء القصور -الرخاء3». تحكم المساحة رسم خط الفصل؛ الأطوال والأعماق بيانات مصدر مستقلة. '+(allPlanningSites().some(s=>targetBuiltArea18(s)!==null)?'مسطحات البناء المعروضة مستهدف لإجمالي الأدوار، والمخططات الحالية مرجع للشكل حتى المطابقة. ':'')+'يحدد مسطح بناء الأراضي المدمجة بعد تصميمها. المساحات صافية دون خصم خدمات إضافي. الفرز والدمج والارتدادات تحتاج مراجعة واعتمادًا، ومخططات الفلل غير متوفرة بعد.'};
}
function summaryText(){const d=summaryData();return['القصور الخاصة | ملخص اختياراتي',d.style?`الطراز الموحد: ${d.style}`:'أراضٍ فضاء دون مبانٍ',`الأراضي: ${d.plots.map(p=>p.number).join(' + ')}\nإجمالي المساحة الصافية: ${fmt(d.totalNetAreaSqm)} م²`,...d.sites.map(s=>[s.title,s.usage,s.merged?'مسطح البناء يحدد بعد تصميم المجموعة المدمجة.':'',s.model?s.merged?`تكوين ${s.modelCode} · مرجع لتصميم المجموعة المدمجة`:s.modelFamily==='new'?`القصر الجديد ${s.modelCode} · المخططات مرجع للشكل حتى المطابقة`:`النموذج السابق ${s.modelCode} · ${s.modelAreaSqm} م² مسطحات بناء`:s.usage==='أرض فضاء'?'دون مبانٍ، للتوسع أو الاستثمار':'أرض للفلل، مخططات المباني غير متوفرة',s.reportedLengthM!==null?`طول القطعة: ${fmt(s.reportedLengthM)} م\nعمق القطعة: ${fmt(s.reportedDepthM)} م`:'',...s.allocations.map(a=>`${a.label}: ${fmt(a.netLandAreaSqm)} م² صافي أرض`),s.targetBuiltAreaSqm!==null?`مسطحات البناء المستهدفة: ${fmt(s.targetBuiltAreaSqm,0)} م² · إجمالي جميع الأدوار`:'',s.customBrief||''].filter(Boolean).join('\n')),d.notice,'920033936 · sales@ehya.sa'].join('\n\n')}
function renderSummaryLegacy(){const d=summaryData();$('#summary-content').innerHTML=`<div class="summary-net-total"><strong>${fmt(d.totalNetAreaSqm)} م²</strong><span>إجمالي صافي الأراضي · ${esc(d.style||'أراضٍ فضاء')}</span></div><div id="summary-scene" class="summary-scene"></div><div class="scenario-review-cards">${d.sites.map(s=>`<article class="summary-card"><span>${s.merged?'أراضٍ مدمجة':s.unitKind==='A'||s.unitKind==='B'?'قسم قبل الفرز':'أرض مستقلة'}</span><h3>${esc(s.title)}</h3><strong>${esc(s.usage||'لم يحدد')}</strong><p>${s.model?s.merged?`تكوين ${s.modelCode} · تصميم مدمج خاص`:s.modelFamily==='new'?`القصر الجديد ${s.modelCode} · مخططات مرجعية للشكل`:`نموذج ${s.modelCode} · ${s.modelAreaSqm} م² بناء`:s.usage==='أرض فضاء'?'محفوظة للتوسع أو الاستثمار، دون مبانٍ':'أرض للفلل؛ المخططات لاحقًا'}</p>${s.reportedLengthM!==null?`<dl class="plot-dimensions source-dimensions"><div><dt>طول القطعة</dt><dd dir="ltr">${fmt(s.reportedLengthM)} م</dd></div><div><dt>عمق القطعة</dt><dd dir="ltr">${fmt(s.reportedDepthM)} م</dd></div></dl>`:''}${s.allocations.map(a=>`<div class="area-row"><span>${esc(a.label)}</span><b>${fmt(a.netLandAreaSqm)} م² أرض</b></div>`).join('')}${s.targetBuiltAreaSqm!==null?`<div class="built-target"><span>مسطحات البناء المستهدفة</span><strong dir="ltr">${fmt(s.targetBuiltAreaSqm,0)} م²</strong><small>إجمالي جميع الأدوار · مستهدف للتصميم</small></div>`:''}${s.merged?'<p class="family-note">مسطح البناء يحدد بعد تصميم المجموعة المدمجة.</p>':''}<button class="summary-edit" type="button" data-summary-site="${s.id}">تعديل هذا الاختيار</button></article>`).join('')}</div><p class="net-area-note">المساحات صافية؛ لا تخصم غرف الكهرباء مرة أخرى.</p><p class="fineprint">${esc(d.notice)}</p>`;renderScene('#summary-scene','review');$('#email-summary').href=`mailto:sales@ehya.sa?subject=${encodeURIComponent('القصور الخاصة | اختياراتي')}&body=${encodeURIComponent(summaryText())}`}

function renderSummary(){summary19.render($('#summary-content'));$('#email-summary').href=`mailto:sales@ehya.sa?subject=${encodeURIComponent('القصور الخاصة | اختياراتي')}&body=${encodeURIComponent(summaryText())}`;}


document.addEventListener('click',e=>{const b=e.target.closest('[data-summary-site]');if(b){state.activeSite=b.dataset.summarySite;goStep(1)}});
document.addEventListener('click',e=>{const p=e.target.closest('#summary-scene [data-site]');if(p){state.activeSite=p.getAttribute('data-site');goStep(1)}});
document.addEventListener('keydown',e=>{const p=e.target.closest('#summary-scene [data-site]');if(p&&(e.key==='Enter'||e.key===' ')){e.preventDefault();state.activeSite=p.getAttribute('data-site');goStep(1)}});

$('#copy-summary').onclick=async()=>{try{await navigator.clipboard.writeText(summaryText());toast('تم نسخ الملخص.')}catch{download('ملخص اختيارات القصور الخاصة.txt',summaryText(),'text/plain;charset=utf-8');toast('تم تنزيل نسخة نصية من الملخص.')}};
function download(name,data,type){const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
$('#download-summary').onclick=()=>summary19.exportPdf();$('#print-summary').onclick=()=>summary19.exportPdf();
$('#reset-choices').onclick=()=>$('#reset-dialog').showModal();$('#reset-cancel').onclick=()=>$('#reset-dialog').close();$('#reset-confirm').onclick=()=>{$('#reset-dialog').close();state=freshState();handbook19.reset();sceneViews.clear();mergePickerOpen=false;mergeDraftSite=null;previewStyle=null;inspectedPlot=null;planningSiteCache.clear();save();goStep(0);renderSelectedLands();updateMapSelection();toast('تم مسح اختيارات هذا المتصفح.')};
function openImages(items,index=0){lastTrigger=document.activeElement;imageItems=items;imageIndex=index;renderImage();$('#image-dialog').showModal()}
function renderImage(){const item=imageItems[imageIndex];$('#image-title').textContent=`${item.title} · ${imageIndex+1}/${imageItems.length}`;$('#dialog-image').src=asset(item.image);$('#dialog-image').alt=item.title;$('#dialog-image').classList.toggle('is-monochrome-plan',!!item.monochrome);$('#image-viewport').classList.toggle('plan',!!item.plan);$('#image-viewport').classList.toggle('is-light-plan',!!item.light);$('#image-prev').hidden=imageItems.length<2;$('#image-next').hidden=imageItems.length<2;imageScale=1;imageX=imageY=0;transformImage()}
function transformImage(){$('#dialog-image').style.transform=`translate(${imageX}px,${imageY}px) scale(${imageScale})`}
function zoomImage(f,x,y){const r=$('#image-viewport').getBoundingClientRect(),a=x??r.width/2,b=y??r.height/2,next=Math.max(1,Math.min(10,imageScale*f)),ratio=next/imageScale;imageX=a-(a-imageX)*ratio;imageY=b-(b-imageY)*ratio;imageScale=next;if(next===1)imageX=imageY=0;transformImage()}
function advanceImage(n){imageIndex=(imageIndex+n+imageItems.length)%imageItems.length;renderImage()}
$('#image-prev').onclick=()=>advanceImage(-1);$('#image-next').onclick=()=>advanceImage(1);$('#image-plus').onclick=()=>zoomImage(1.4);$('#image-minus').onclick=()=>zoomImage(1/1.4);$('#image-reset').onclick=()=>{imageScale=1;imageX=imageY=0;transformImage()};$('#image-close').onclick=()=>$('#image-dialog').close();$('#image-dialog').addEventListener('close',()=>lastTrigger?.focus());$('#image-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();advanceImage(1)}if(e.key==='ArrowRight'){e.preventDefault();advanceImage(-1)}if(e.key==='+'||e.key==='=')zoomImage(1.3);if(e.key==='-')zoomImage(1/1.3)});
$('#image-viewport').addEventListener('wheel',e=>{e.preventDefault();const r=e.currentTarget.getBoundingClientRect();zoomImage(Math.exp(-e.deltaY*.0025),e.clientX-r.left,e.clientY-r.top)},{passive:false});
const imagePointers=new Map();let imagePinch=null;
$('#image-viewport').addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;e.preventDefault();imagePointers.set(e.pointerId,[e.clientX,e.clientY]);e.currentTarget.setPointerCapture(e.pointerId);if(imagePointers.size===1)imageDrag={x:e.clientX,y:e.clientY,tx:imageX,ty:imageY};if(imagePointers.size===2){const[a,b]=[...imagePointers.values()];imagePinch={distance:Math.hypot(a[0]-b[0],a[1]-b[1]),center:[(a[0]+b[0])/2,(a[1]+b[1])/2]};imageDrag=null}});
$('#image-viewport').addEventListener('pointermove',e=>{if(!imagePointers.has(e.pointerId))return;imagePointers.set(e.pointerId,[e.clientX,e.clientY]);if(imagePointers.size===2){const[a,b]=[...imagePointers.values()],distance=Math.hypot(a[0]-b[0],a[1]-b[1]),center=[(a[0]+b[0])/2,(a[1]+b[1])/2],r=e.currentTarget.getBoundingClientRect();if(imagePinch&&imagePinch.distance>0){imageX+=center[0]-imagePinch.center[0];imageY+=center[1]-imagePinch.center[1];zoomImage(distance/imagePinch.distance,center[0]-r.left,center[1]-r.top)}imagePinch={distance,center};return}if(imageDrag){imageX=imageDrag.tx+e.clientX-imageDrag.x;imageY=imageDrag.ty+e.clientY-imageDrag.y;transformImage()}});
function endImagePointer(e){imagePointers.delete(e.pointerId);imagePinch=null;if(imagePointers.size===1){const p=[...imagePointers.values()][0];imageDrag={x:p[0],y:p[1],tx:imageX,ty:imageY}}else imageDrag=null}
$('#image-viewport').addEventListener('pointerup',endImagePointer);$('#image-viewport').addEventListener('pointercancel',endImagePointer);$('#image-dialog').addEventListener('close',()=>{imagePointers.clear();imagePinch=imageDrag=null});

function styleSketch19(id){return 'assets/styles/sketch-'+(id==='neoclassic'?'neo':id)+'-v3.webp'}
const land19=createLandExperience({getPlots:()=>plots,getBrochurePlots:()=>brochurePlots,getDeeds:()=>deeds,getSymbols:()=>serviceSymbols,getSelected:()=>selectedPlots(),getLocationBase:()=>{
 const image=$('#parcel-map > image');
 if(!image)return null;
 return {image:image.outerHTML,frame:['x','y','width','height'].map(attr=>Number(image.getAttribute(attr)))};
},getSites:()=>allPlanningSites(),fmt,esc,onSelect:setPlot,canSelect:canSelectPlot,plotStatus});
const handbook19=createHandbookExperience({container:$('#handbook-host19'),onChange:()=>{if(state.step===5)renderSummary()},onSummary:()=>goStep(5)});
const summary19=createSummaryExperience({getSummary:()=>summaryData(),getCatalog:()=>catalog,getSites:()=>allPlanningSites(),getGuide:()=>handbook19.getSnapshot(),getLand:()=>land19,asset,esc,fmt,onEditSite:id=>{state.activeSite=id;goStep(1)},onGuide:()=>goStep(4),openImages});

async function init(){try{const inline=$('#site-data'),data=inline?JSON.parse(inline.textContent):null;const loaded=data||await Promise.all(['assets/plots-corrected-v11.json','assets/catalog-v18.json','assets/deeds-reviewed-v11.json','assets/map-exclusions-v11.json','assets/plot-adjacency-v11.json','assets/block1-dimensions-v18.json'].map(url=>fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.json()}))).then(([map,catalog,deeds,symbols,adjacency,dimensions])=>({map,catalog,deeds,symbols,adjacency,dimensions}));catalog=loaded.catalog;
 brochurePlots=(loaded.brochureMap?.plots||[]).map(p=>({...p,numberingNote:loaded.brochureMap.numberingNotes[p.lot]}));
 brochureIndex=new Map(brochurePlots.map(p=>[p.lot,p]));
 catalog.styles.sort((a,b)=>['classic','neoclassic','modern'].indexOf(a.id)-['classic','neoclassic','modern'].indexOf(b.id));deeds=loaded.deeds?.parcels||[];serviceSymbols=loaded.symbols?.symbols||[];const inventory=buildLandUnits18(loaded.map.plots,deeds,loaded.adjacency,loaded.dimensions);plots=inventory.plots;adjacency=inventory.adjacency;sanitize();previewStyle=state.style;currentModel=configFor()?.palaceModel||'A';currentFloor=modelInView().floors[0].id;renderMap();renderPlotInfo();setView();goStep(state.step,false);initMotion();if(restoredBlockedPlot)toast(restoredBlockedPlot==='split-migration'?'تم تقسيم القطع 871–880. اختر القسم A أو B بدل اختيار القطعة القديمة.':'الأرض المحفوظة '+restoredBlockedPlot+' '+AVAILABILITY_LABELS[plotStatus(restoredBlockedPlot)]+' الآن.');if(location.hash==='#journey')openJourney(false)}catch(error){$('#panel-0').innerHTML='<div class="load-error"><h2>تعذر تحميل التجربة.</h2><p>افتح ملف HTML المستقل أو أعد تشغيل المعاينة.</p></div>';$('#next-step').disabled=true;console.error(error)}}
function renderInlinePlans(site, configuration) {
  const model = hasPalace(configuration) ? catalog.models.find(m => m.id === configuration.palaceModel) : null;
  const gallery = $('#planning-plans-gallery');
  const key = `${site.id}:${configuration.division}:${model?.id || ''}`;
  if (gallery.dataset.key === key) return;
  gallery.dataset.key = key;
  $('#planning-plans-context').textContent = [site.title, model?.name].filter(Boolean).join(' · ');

  const floors = model?.floors || [];
  const modelNote = site.merged
    ? 'توضح هذه المخططات شكل النموذج. تُعد مخططات خاصة للأراضي المدمجة بعد التصميم.'
    : model?.family === 'new' ? 'مخططات مرجعية للشكل، تُراجع حسب مساحة الأرض ومستهدف البناء.' : '';
  const villaNote = ['one-villa', 'two-villas'].includes(configuration.division) ? 'تُضاف مخططات الفلل بعد اعتمادها.' : '';
  const note = $('#planning-plans-note');
  note.textContent = [modelNote, villaNote].filter(Boolean).join(' ');
  note.hidden = !floors.length || !note.textContent;

  if (!floors.length) {
    const message = !configuration.division ? 'اختر استخدام الأرض لعرض مخططات النموذج هنا.'
      : configuration.division === 'vacant' ? 'الأرض محفوظة فضاء دون مخطط بناء.'
      : model ? 'مخططات هذا النموذج غير متوفرة في ملفات المشروع.' : 'تُضاف مخططات الفلل بعد اعتمادها.';
    gallery.innerHTML = `<p class="planning-plans-empty">${message}</p>`;
    return;
  }

  gallery.innerHTML = floors.map((floor, index) => `
    <button class="planning-floor" type="button" data-inline-floor="${index}" aria-label="تكبير مخطط ${esc(floor.name)}">
      <span class="planning-floor-art"><img class="${model.monochromePlans ? 'is-monochrome' : ''}" src="${esc(asset(floor.image || floor.registeredImage))}" alt="${esc(model.name + '، ' + floor.name)}" decoding="async"></span>
      <span class="planning-floor-label"><strong>${esc(floor.name)}</strong><span aria-hidden="true">⛶</span></span>
    </button>`).join('');
}

$('#planning-plans-gallery').addEventListener('click', event => {
  const button = event.target.closest('[data-inline-floor]');
  if (!button) return;
  const site = activePlanningSite();
  const configuration = configFor(site);
  const model = hasPalace(configuration) ? catalog.models.find(m => m.id === configuration.palaceModel) : null;
  if (model) openImages(modelImages(model, site), Number(button.dataset.inlineFloor));
});

const architectureStyles = handbookStyleData();
const styleGrid = $('#style-grid');

function architectureId(style) {
  return style.id === 'neo' ? 'neoclassic' : style.id;
}

function moveChoice(event, selector, activate) {
  const current = event.target.closest(selector);
  const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
  const key = event.key;
  if (!current || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return;
  const buttons = [...event.currentTarget.querySelectorAll(selector)];
  const index = buttons.indexOf(current);
  let next = index;
  if (key === 'Home') next = 0;
  else if (key === 'End') next = buttons.length - 1;
  else {
    const forward = key === 'ArrowDown' || key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    next = (index + (forward ? 1 : -1) + buttons.length) % buttons.length;
  }
  event.preventDefault();
  activate(buttons[next]);
}

function updateArchitectureSelection() {
  const buttons = [...styleGrid.querySelectorAll('[data-style]')];
  for (const [index, button] of buttons.entries()) {
    const selected = state.style === button.dataset.style;
    const card = button.closest('.marina-style-option');
    button.setAttribute('aria-checked', String(selected));
    button.tabIndex = selected || (!state.style && index === 0) ? 0 : -1;
    card.classList.toggle('is-selected', selected);
    card.querySelector('.marina-style-selected').hidden = !selected;
  }
  $('#style-selected').textContent = selectedStyle() ? 'طراز موحّد لجميع اختياراتك' : '';
}

function chooseStyle(id, preventScroll = true) {
  if (!catalog.styles.some(style => style.id === id)) return;
  if (state.style !== id) {
    state.style = id;
    previewStyle = id;
    save();
    updateArchitectureSelection();
  }
  styleGrid.querySelector(`[data-style="${CSS.escape(id)}"]`)?.focus({preventScroll});
}

function renderStyles() {
  if (!styleGrid.querySelector('.marina-style-option')) {
    styleGrid.innerHTML = architectureStyles.map(style => {
      const id = architectureId(style);
      const name = esc(catalog.styles.find(candidate => candidate.id === id)?.name || style.title);
      return `<div class="marina-style-option">
        <div class="marina-sketch-caption">
          <span class="marina-style-en" lang="en" dir="ltr">${esc(style.en)}</span>
          <div class="marina-style-heading">
            <h3><button type="button" class="marina-style-select" role="radio" data-style="${id}" aria-label="اختيار طراز ${name}" aria-describedby="marina-${id}-intro" aria-checked="false" tabindex="-1">${name}</button></h3>
            <span class="marina-style-selected" hidden><span aria-hidden="true">✓</span> الطراز المختار</span>
          </div>
          <p class="marina-style-intro" id="marina-${id}-intro">${esc(style.subtitle)}</p>
          <dl class="marina-style-features">${style.features.map(([title, description]) => `<div><dt>${esc(title)}</dt><dd>${esc(description)}</dd></div>`).join('')}</dl>
        </div>
        <div class="marina-sketch-frame">
          <img src="${esc(asset(styleSketch19(id)))}" alt="اسكتش الواجهة الأمامية لطراز ${name}" width="1774" height="887" decoding="async">
          <button type="button" class="marina-sketch-zoom" data-sketch-zoom="${id}" aria-label="فتح اسكتش طراز ${name}"><span aria-hidden="true">+</span> افتح الاسكتش</button>
        </div>
      </div>`;
    }).join('');
  }
  updateArchitectureSelection();
}

styleGrid.addEventListener('click', event => {
  const zoom = event.target.closest('[data-sketch-zoom]');
  if (zoom) {
    const images = architectureStyles.map(style => {
      const id = architectureId(style);
      return {id, image: styleSketch19(id), title: `اسكتش طراز ${style.title}`, plan: true, light: true, monochrome: true};
    });
    openImages(images, images.findIndex(image => image.id === zoom.dataset.sketchZoom));
    return;
  }
  const choice = event.target.closest('[data-style]');
  if (choice) chooseStyle(choice.dataset.style);
});

styleGrid.addEventListener('keydown', event => moveChoice(event, '[data-style]', button => chooseStyle(button.dataset.style, false)));

init();
