const STYLE_LABELS={classic:'كلاسيك',neoclassic:'نيوكلاسيك',neo:'نيوكلاسيك',modern:'مودرن'};
const STYLE_COPY={classic:[['الأقواس والأعمدة','حضور أكبر للأقواس والأعمدة والتيجان المزخرفة.'],['الزخارف','حليات حجرية وتفاصيل منحوتة حول الفتحات.'],['الكرانيش','كرانيش متدرجة وإفريز بارز وتفاصيل أغنى عند التتويج.']],neoclassic:[['التناظر','جناحان متوازنان ومدخل وسطي واضح.'],['الأقواس','قوس مركزي ممتد وفتحات مقوسة بإيقاع منتظم.'],['الإطارات والكرانيش','إطارات رشيقة وكرانيش محددة دون كثافة زخرفية.']],modern:[['الخطوط المستقيمة','فتحات مستطيلة وتكوين واضح بخطوط أفقية ورأسية.'],['بساطة الواجهة','حذف الأقواس والكرانيش والحليات الزخرفية.'],['الكتل والظلال','إبراز التراجعات وعمق الفتحات بدل الزخرفة.']]};
const NEXT_STEPS=[['حجز الأرض','نموذج حجز باسمك لمدة محددة.'],['عقد بيع الأرض','توقيع العقد وإفراغ الأرض باسمك.'],['عقد التطوير','على النموذج المبدئي والطراز المختار.'],['اعتماد التصاميم','خلال ٦٠ يومًا من نفاذ عقد التطوير: التصميم النهائي والتعديلات المطلوبة واعتماد نطاقها.'],['التنفيذ','بإشراف إحياء، بمراحل واضحة.'],['التسليم','قصرِك جاهز بمحضر تسليم.']];
const CONTRACT_DOCUMENTS = [{"name":"نموذج حجز أرض","path":"assets/contracts/land-reservation.pdf","url":"https://marina-palaces-guide.reup-9007.chatgpt.site/assets/contracts/land-reservation.pdf"},{"name":"عقد بيع أرض","path":"assets/contracts/land-sale.pdf","url":"https://marina-palaces-guide.reup-9007.chatgpt.site/assets/contracts/land-sale.pdf"},{"name":"عقد تطوير مبنى سكني","path":"assets/contracts/residential-development.pdf","url":"https://marina-palaces-guide.reup-9007.chatgpt.site/assets/contracts/residential-development.pdf"},{"name":"محضر اعتماد التصاميم","path":"assets/contracts/design-approval.pdf","url":"https://marina-palaces-guide.reup-9007.chatgpt.site/assets/contracts/design-approval.pdf"}];

function contractMarkup(index, asset) {
 const item = CONTRACT_DOCUMENTS[index];
 if (!item) return '';
 const href = asset(item.path);
 const embedded = href.startsWith('data:application/pdf');
 const label = safe(item.name);
 const address = safe(href);
 const open = embedded ? '' : '<a class="sx-contract-link" target="_blank" rel="noopener" aria-label="فتح ' + label + ' في علامة تبويب جديدة" href="' + address + '">فتح ' + label + '<span class="sx-contract-format" aria-hidden="true" dir="ltr">PDF</span></a>';
 const download = '<a class="sx-contract-link" data-contract-download aria-label="تنزيل ' + label + ' PDF" href="' + address + '" download="' + label + '.pdf">' + (embedded ? 'تنزيل ' + label : 'تنزيل PDF') + '</a>';
 return '<div class="sx-contract-actions">' + open + download + '</div>';
}
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const array=v=>Array.isArray(v)?v:[];
const finite=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const num=v=>finite(v)?Number(v).toLocaleString('en-US',{maximumFractionDigits:2}):'غير متوفر';
const isolate=v=>'\u2066'+String(v)+'\u2069';
const noteCategory=v=>({general:'عام',floors:'الأرضيات',walls:'الجدران',ceilings:'الأسقف',foundations:'التأسيسات'}[v]||String(v||'عام'));
const styleKey=id=>id==='neo'?'neoclassic':id;
const sketchFile=id=>'assets/styles/sketch-'+({neoclassic:'neo',neo:'neo'}[id]||id)+'-v3.webp';
const modelFor=(catalog,site)=>array(catalog.models).find(m=>m.id===site.model);
const floorsFor=(catalog,site)=>array(modelFor(catalog,site)?.floors);
const codeCell = text => ({ text, code: true });
const codeFamily = code => code.replace(/\d+$/, '');
const arabicList = values => array(values).filter(Boolean).join('، ');
const cell = (label, width) => ({ label, width });

const INDEX_COLUMNS = [cell('الرمز', 9), cell('المواصفة', 29), cell('الوصف المختصر', 62)];
const DETAIL_COLUMNS = [cell('الرمز', 9), cell('المواصفة ونطاقها', 26), cell('التفاصيل', 43), cell('مواضع الاستخدام وحدود البند', 22)];
const SELECTED_COLUMNS = [cell('الرمز', 14), cell('التأسيس المختار', 86)];
const ROOM_COLUMNS = [cell('الفراغ', 23), cell('الأرضيات والوزرات', 10), cell('الجدران', 7), cell('الأسقف', 7), cell('الإنارة', 8), cell('الأبواب والنوافذ', 9), cell('الصحية والأسطح', 11), cell('التكييف والارتفاع', 12), cell('تجهيزات أخرى', 13)];
const ROOM_FAMILIES = [['F', 'B'], ['W'], ['C'], ['L'], ['D', 'N'], ['S', 'K', 'BA'], ['AC', 'HT']];
const ROOM_FLOORS = [
 ['الدور الأرضي', 'R01', 'R16'],
 ['الدور الأول', 'R17', 'R22'],
 ['الملحق العلوي', 'R23', 'R28'],
];
const codeComparator = new Intl.Collator('en', { numeric: true });

function getSpecificationTables(guide, selected) {
 const foundations = array(guide.foundations);
 const categories = array(guide.categories);
 const specifications = categories.flatMap(category => array(category.groups).flatMap(group => array(group.items)));
 const selectedCodes = new Set(array(selected).map(item => item.code));
 const groups = array(guide.codebook?.prefixDefinitions).map(family => ({
  title: family.title,
  category: family.category,
  items: [...specifications, ...foundations]
   .filter(item => codeFamily(item.code) === family.prefix)
   .sort((a, b) => codeComparator.compare(a.code, b.code)),
 })).filter(group => group.items.length);
 const categorizedCodes = new Set(groups.flatMap(group => group.items.map(item => item.code)));
 const uncategorized = [...specifications, ...foundations].filter(item => !categorizedCodes.has(item.code));
 if (uncategorized.length) groups.push({ title: 'بنود إضافية', category: 'other', items: uncategorized });

 const foundationCodes = new Set(foundations.map(item => item.code));
 const scope = item => foundationCodes.has(item.code)
  ? (selectedCodes.has(item.code) ? 'تأسيس إضافي · اخترته' : 'تأسيس إضافي')
  : arabicList(item.tags);
 const index = groups.map(group => ({
  title: group.title,
  rows: group.items.map(item => [codeCell(item.code), item.title, item.summary]),
 }));
 const detail = [...categories.map(category => [category.id, category.title]), ['other', 'بنود إضافية']]
  .map(([id, title]) => ({ title, groups: groups.filter(group => group.category === id).map(group => ({
   title: group.title,
   rows: group.items.map(item => [
    codeCell(item.code), [item.title, scope(item)].filter(Boolean).join('\n'),
    array(item.details).map(detail => '• ' + detail).join('\n'),
    [arabicList(item.where), item.boundary].filter(Boolean).join('\n'),
   ]),
  })) })).filter(category => category.groups.length);

 const knownRoomFamilies = new Set(ROOM_FAMILIES.flat());
 const roomRow = room => [
  { text: room.title, secondary: room.id },
  ...ROOM_FAMILIES.map(families => codeCell(array(room.specCodes).filter(code => families.includes(codeFamily(code))).join('\n'))),
  codeCell(array(room.specCodes).filter(code => !knownRoomFamilies.has(codeFamily(code))).join('\n')),
 ];
 const rooms = array(guide.rooms);
 const roomGroups = ROOM_FLOORS.map(([title, first, last]) => ({
  title,
  rows: rooms.filter(room => codeComparator.compare(room.id, first) >= 0 && codeComparator.compare(room.id, last) <= 0).map(roomRow),
 })).filter(group => group.rows.length);
 const otherRooms = rooms.filter(room => !ROOM_FLOORS.some(([, first, last]) => codeComparator.compare(room.id, first) >= 0 && codeComparator.compare(room.id, last) <= 0));
 if (otherRooms.length) roomGroups.push({ title: 'فراغات إضافية', rows: otherRooms.map(roomRow) });
 return { index, detail, rooms: roomGroups };
}

function renderSpecificationTable(columns, groups, label) {
 const renderCell = value => {
  const data = typeof value === 'object' && value !== null ? value : { text: value };
  const lines = String(data.text || '—').split('\n');
  return `<td${data.code ? ' class="sx-spec-code" dir="ltr"' : ''}>${lines.map(line => safe(line)).join('<br>')}${data.secondary ? `<small dir="ltr">${safe(data.secondary)}</small>` : ''}</td>`;
 };
 return `<div class="sx-spec-table-wrap" tabindex="0" role="region" aria-label="${safe(label)}"><table class="sx-spec-table" dir="rtl" aria-label="${safe(label)}"><colgroup>${columns.map(column => `<col style="width:${column.width}%">`).join('')}</colgroup><thead><tr>${columns.map(column => `<th scope="col">${safe(column.label)}</th>`).join('')}</tr></thead>${groups.map(group => `<tbody>${group.title ? `<tr class="sx-spec-table-group"><th scope="rowgroup" colspan="${columns.length}">${safe(group.title)}</th></tr>` : ''}${group.rows.map(row => `<tr>${row.map(renderCell).join('')}</tr>`).join('')}</tbody>`).join('')}</table></div>`;
}

function renderGuideTables(guide, selected) {
 const tables = getSpecificationTables(guide, selected);
 const scrollHint = '<p class="sx-spec-scroll-hint">مرّر الجدول أفقيًا لقراءة باقي الأعمدة.</p>';
 return `<p class="sx-spec-intro">${safe(guide.intro || '')}</p><div class="sx-spec-chapter"><h4>فهرس أكواد المواصفات</h4>${renderSpecificationTable(INDEX_COLUMNS, tables.index, 'فهرس أكواد المواصفات')}</div><div class="sx-spec-chapter"><h4>جداول المواصفات التفصيلية</h4>${scrollHint}${tables.detail.map(category => `<details class="sx-accordion" open><summary><strong>${safe(category.title)}</strong><span>${category.groups.reduce((count, group) => count + group.rows.length, 0)} بندًا</span></summary><div>${renderSpecificationTable(DETAIL_COLUMNS, category.groups, category.title)}</div></details>`).join('')}</div><div class="sx-spec-chapter"><h4>مواصفات الفراغات حسب الدور</h4><p class="sx-note">${safe(guide.roomNote || '')}</p>${scrollHint}${renderSpecificationTable(ROOM_COLUMNS, tables.rooms, 'مواصفات الفراغات حسب الدور')}</div>`;
}

async function paintGuideTables(painter, guide, selected) {
 const tables = getSpecificationTables(guide, selected);
 await painter.newPage('فهرس أكواد المواصفات');
 await painter.text(guide.intro || '', 23, '#60766B');
 await painter.matrix(INDEX_COLUMNS, tables.index, { title: 'فهرس أكواد المواصفات', size: 22, verticalPadding: 7 });

 await painter.newPage('جداول المواصفات التفصيلية');
 for (const [index, category] of tables.detail.entries()) {
  if (index === 0) await painter.heading(category.title);
  else await painter.newPage(category.title);
  await painter.matrix(DETAIL_COLUMNS, category.groups, { title: category.title, size: 21, verticalPadding: 8 });
 }
 await painter.newPage('مواصفات الفراغات حسب الدور');
 await painter.text(guide.roomNote || '', 23, '#60766B');
 await painter.matrix(ROOM_COLUMNS, tables.rooms, { title: 'مواصفات الفراغات حسب الدور', size: 19, highlightCodes: false, verticalPadding: 7 });
}

function selectedFoundationRows(selected) {
 return [{ rows: array(selected).map(item => [codeCell(item.code), item.title]) }];
}

export function createSummaryExperience(ctx){
 let host=null,guide=null,guidePromise=null,busy=false,disconnectLocationMap;
 const asset=p=>ctx.asset?ctx.asset(p):p;
 let summaryNavObserver;
 function updateSummaryNavigation(container) {
  summaryNavObserver?.disconnect();
  const links = [...container.querySelectorAll('.sx-nav a[data-sx-scroll]')];
  const sections = links.map(link => container.querySelector('#sx-' + link.dataset.sxScroll));
  const highlight = index => links.forEach((link, i) => {
   if (index === i) link.setAttribute('aria-current', 'location');
   else link.removeAttribute('aria-current');
  });
  highlight(0);
  sections.forEach(section => { section.tabIndex = -1; });
  if (typeof IntersectionObserver !== 'function') return;
  summaryNavObserver = new IntersectionObserver(() => {
   let active = 0;
   sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= 165) active = i; });
   highlight(active);
  }, { rootMargin: '-165px 0px -60% 0px' });
  sections.forEach(section => summaryNavObserver.observe(section));
 }

 const summary=()=>ctx.getSummary?.()||{plots:[],sites:[]};
 const snapshot=()=>{const raw=ctx.getGuide?.()||{selected:[],notes:[]};return {...raw,selected:array(raw.selected).map(f=>{const reference=array(guide?.foundations).find(r=>r.code===f.code)||{};return {...reference,...f,details:array(f.details).length?f.details:array(f.includes).length?f.includes:array(reference.details),boundary:f.boundary||reference.boundary||''}}),notes:array(raw.notes).map(n=>({...n,category:noteCategory(n.category)}))}};
 const catalog=()=>ctx.getCatalog?.()||{models:[]};
 const publicStyle=d=>STYLE_LABELS[styleKey(d.styleId)]||d.style||'لم يحدد';
 const date=d=>new Date(d.createdAt||Date.now()).toLocaleDateString('ar-SA-u-ca-gregory',{year:'numeric',month:'long',day:'numeric'});
 async function loadGuide(){if(guide)return guide;if(!guidePromise)guidePromise=fetch(asset('assets/handbook/catalog.json')).then(r=>{if(!r.ok)throw Error('تعذر تحميل المواصفات');return r.json()}).then(d=>guide=d).catch(e=>{guidePromise=null;throw e});return guidePromise;}
 function mapMarkup(options){try{return ctx.getLand?.()?.locationMapMarkup?.(options)||'<p class="sx-empty">خريطة المواقع غير متاحة في هذه اللحظة.</p>'}catch{return '<p class="sx-empty">تعذر إظهار خريطة المواقع.</p>'}}
 function getFacts(p){if(p.facts)return p.facts;try{return ctx.getLand?.()?.facts?.(p)||null}catch{return null}}
 function factsRows(p){
  const f=getFacts(p),rows=[];
  const add=(a,b)=>{if(b!==undefined&&b!==null&&b!=='')rows.push([a,String(b)])};
  add('المساحة الصافية',finite(p.netAreaSqm)?num(p.netAreaSqm)+' م²':undefined);
  if(finite(p.lengthM))add('طول القطعة',num(p.lengthM)+' م');if(finite(p.depthM))add('عمق القطعة',num(p.depthM)+' م');
  if(!f){add('الشوارع والحدود','بيانات تفصيلية غير متوفرة');return rows}
  const boundaries=array(f.boundaries||f.sides||f.edges);
  boundaries.forEach(b=>{if(typeof b==='string')add('الحدود',b);else add(b.sideLabel||b.directionLabel||b.direction||b.side||b.label||'حد القطعة',[finite(b.printedLengthM??b.lengthM??b.length)?num(b.printedLengthM??b.lengthM??b.length)+' م':null,b.neighborLabel||b.neighbor||b.adjacent||b.description].filter(v=>v!=null).join(' · ')||'الطول غير متوفر')});
  array(f.dimensions).forEach(b=>{if(b.label&&finite(b.value)&&!boundaries.some(a=>a.side===b.side&&finite(a.printedLengthM)))add(b.label,num(b.value)+' م')});
  const streets=array(f.streets||f.roads||f.frontages);
  streets.forEach(s=>{if(typeof s==='string')add('الشارع',s);else add('شارع '+(s.sideLabel||s.directionLabel||s.direction||s.side||s.label||''),[finite(s.widthM??s.width)?'عرض '+num(s.widthM??s.width)+' م':null,s.name,s.trafficLabel||s.trafficDirection||s.traffic||'تمثيل توضيحي باتجاهين'].filter(Boolean).join(' · '))});
  if(typeof f.electricityRoom==='boolean')add('غرفة الكهرباء',f.electricityRoom?'توجد غرفة كهرباء':'لا توجد غرفة كهرباء');
  else if(f.electricityRoom&&typeof f.electricityRoom==='object')add('غرفة الكهرباء',[f.electricityRoom.label,f.electricityRoom.location,f.electricityRoom.areaSqm!=null?num(f.electricityRoom.areaSqm)+' م²':null].filter(Boolean).join(' · ')||'توجد غرفة كهرباء');
  else if(typeof f.hasElectricityRoom==='boolean')add('غرفة الكهرباء',f.hasElectricityRoom?'توجد غرفة كهرباء':'لا توجد غرفة كهرباء');
  if(f.electricity){add('غرفة الكهرباء',f.electricity.description||({inside:'توجد غرفة كهرباء داخل القطعة',shared:'غرفة كهرباء مشتركة',boundary:'غرفة كهرباء على الحد',none:'لا توجد غرفة كهرباء'}[f.electricity.status]));if(array(f.electricity.rooms).length)add('رمز غرفة الكهرباء',f.electricity.rooms.map(r=>r.code||r.id).join('، '));if(f.electricity.note)add('نطاق غرفة الكهرباء',f.electricity.note)}
  if(f.traffic?.description)add('اتجاهات الحركة',f.traffic.description);
  if(f.dimensionNote||f.dimensionsSource)add('مصدر الأبعاد',f.dimensionNote||f.dimensionsSource);
  if(f.notice)add('توضيح',f.notice);if(f.trafficNotice)add('حركة المرور',f.trafficNotice);
  return rows;
 }
 function factTable(p){return '<table class="sx-facts"><tbody>'+factsRows(p).map(([a,b])=>'<tr><th>'+safe(a)+'</th><td>'+safe(b)+'</td></tr>').join('')+'</tbody></table>'}
 function section(id,title,body,sub=''){return `<section class="sx-section" id="sx-${id}"><header><span class="sx-kicker">ملف قصرك</span><h3>${safe(title)}</h3>${sub?'<p>'+safe(sub)+'</p>':''}</header>${body}</section>`}
 function plansMarkup(d){return array(d.sites).map(s=>{const m=modelFor(catalog(),s),floors=floorsFor(catalog(),s);return `<article class="sx-site"><div class="sx-site-heading"><div><span class="sx-kicker">${safe(s.title||array(s.lots).join(' + '))}</span><h4>${safe(s.modelName||m?.name||s.usage||'لم يحدد نموذج')}</h4><p>${safe(s.usage||'')}${s.merged?' · مجموعة مدمجة':''}</p></div><button type="button" data-sx-edit="${safe(s.id)}">مراجعة اختياري</button></div><div class="sx-site-meta"><span>${array(s.lots).length} ${array(s.lots).length===1?'قطعة':'قطع'}</span><span>${num(s.netAreaSqm)} م² أرض</span><span>${safe(publicStyle(d))}</span></div>${floors.length?`<p class="sx-note">${safe(s.merged?'المخططات مرجع للشكل؛ تطوّر مخططات خاصة للمجموعة المدمجة.':s.modelPlansReferenceOnly?'المخططات الحالية مرجع للشكل، وتُراجع مطابقتها للأرض والتصميم النهائي.':m.areaNote||'المخططات الخاصة بالنموذج الذي اخترته.')}</p><div class="sx-plans">${floors.map((f,n)=>`<button class="sx-plan" type="button" data-sx-plan="${safe(s.id)}" data-sx-floor="${n}"><span>${safe(f.name)}</span><img loading="lazy" src="${asset(f.registeredImage||f.image)}" alt="${safe(m.name+' - '+f.name)}"><small>افتح المخطط</small></button>`).join('')}</div>`:'<p class="sx-empty">'+safe(s.usage==='أرض فضاء'?'هذه الأرض محفوظة فضاء دون مخطط بناء.':'مخططات الفيلا غير متوفرة حاليًا؛ تُضاف عند اعتمادها.')+'</p>'}${s.usage&&/فيلا|فيلت|فلل/.test(s.usage)&&floors.length?'<p class="sx-note">مخططات الفلل التابعة غير متوفرة حاليًا. المعروض أعلاه مخططات القصر المختار.</p>':''}</article>`}).join('')}
 function specificationsMarkup(){return guide?renderGuideTables(guide,snapshot().selected):'<p class="sx-empty">جارٍ تحميل تفاصيل المواصفات…</p>'}
 function selectionsMarkup(){const g=snapshot();return section('foundations','تأسيساتك المختارة',array(g.selected).length?renderSpecificationTable(SELECTED_COLUMNS,selectedFoundationRows(g.selected),'التأسيسات المختارة'):'<p class="sx-empty">لم تختر تأسيسات إضافية حتى الآن.</p>')+section('notes','ملاحظاتك',array(g.notes).length?'<ol class="sx-notes">'+g.notes.map(n=>`<li><span>${safe(typeof n.category==='string'?n.category:'عام')}</span><p>${safe(n.text)}</p></li>`).join('')+'</ol>':'<p class="sx-empty">لم تسجل ملاحظات حتى الآن.</p>')}
 function deliveryMarkup(){const d=guide?.delivery;if(!d)return '';return section('delivery',d.title||'نطاق التسليم',`<p>${safe(d.intro)}</p><div class="sx-delivery"><div><h4>ضمن الباقة الأساسية</h4><ul>${array(d.included).map(t=>'<li>'+safe(t)+'</li>').join('')}</ul></div><div><h4>اختيارات مستقلة</h4><ul>${array(d.independent).map(t=>'<li>'+safe(t)+'</li>').join('')}</ul></div></div><p class="sx-note">${safe(d.closing)} يُثبت نطاق التسليم النهائي في ملخص النموذج والعقد.</p>`)}
 async function render(container){disconnectLocationMap?.();host=container;host.classList.add('summary-experience-v19');let d=summary(),g=snapshot();const selectedPlots=array(d.plots);const style=styleKey(d.styleId||'');const modelNames=[...new Set(array(d.sites).map(s=>s.modelName||modelFor(catalog(),s)?.name).filter(Boolean))];
  host.innerHTML=`<div class="sx-toolbar"><div><span class="sx-kicker">اختياراتك في مكان واحد</span><h2>ملف قصرك</h2></div><button type="button" class="sx-download" data-sx-pdf>تحميل ملف قصرك PDF</button><span class="sx-status" role="status" aria-live="polite"></span></div><nav class="sx-nav" aria-label="أقسام ملخصك">${[['cover','اختياراتك'],['land','أراضيك'],['plans','مخططاتك'],['style','طرازك'],['specs','مواصفاتك'],['foundations','تأسيساتك'],['notes','ملاحظاتك']].map(([id,t])=>`<a href="#sx-${id}" data-sx-scroll="${id}">${t}</a>`).join('')}</nav><section class="sx-cover" id="sx-cover"><div class="sx-cover-copy"><span class="sx-kicker">القصور الخاصة</span><h3>قصرِك، كما اخترته.</h3><p class="sx-lots">${selectedPlots.length?'القطع '+('<bdi dir="ltr">'+safe(selectedPlots.map(p=>p.number||p.id).join(' + '))+'</bdi>'):'لم تحدد أرضًا بعد'}</p><p>${safe(modelNames.join('، ')||'لم يحدد نموذج')}<br>الطراز: ${safe(publicStyle(d))}</p><div class="sx-cover-stats"><span><b>${selectedPlots.length}</b> قطع مختارة</span><span><b>${array(d.sites).length}</b> مواقع بعد الدمج</span><span><b>${num(d.totalNetAreaSqm)}</b> م² إجمالي الأرض</span></div><p class="sx-date">${safe(date(d))}</p><img class="sx-brand" src="${asset('assets/styles/logos-green.png')}" alt="شعارات إحياء والرخاء والقصور الخاصة"></div><div class="sx-cover-sketch">${style&&STYLE_LABELS[style]?`<img src="${asset(sketchFile(style))}" alt="سكتش الطراز ${safe(publicStyle(d))}">`:'<span>اختر طراز قصرِك لاستعراض سكتشه هنا.</span>'}<p>سكتش تعريفي للطراز المختار</p></div></section>${section('land','أراضيك وموقعها',`<div class="sx-location-map">${mapMarkup()}</div><div class="sx-land-cards">${selectedPlots.map(p=>`<article id="sx-plot-${safe(p.number||p.id)}"><h4>القطعة ${safe(p.number||p.id)}</h4>${factTable(p)}</article>`).join('')||'<p class="sx-empty">لم تحدد أراضي حتى الآن.</p>'}</div>`)}${section('plans','مخططاتك المختارة',plansMarkup(d))}${section('style','طرازك',style&&STYLE_LABELS[style]?`<div class="sx-style"><img src="${asset(sketchFile(style))}" alt="${safe(publicStyle(d))}"><div><h4>${safe(publicStyle(d))}</h4><dl>${array(STYLE_COPY[style]).map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')}</dl></div></div><p class="sx-note">الطراز يعبّر عن الواجهة؛ المواصفات الأساسية موحدة. تُراجع الواجهة النهائية وفق النموذج واشتراطات موقع المشروع.</p>`:'<p class="sx-empty">لم يحدد الطراز.</p>')}${section('specs','مواصفات قصرِك',specificationsMarkup())}${selectionsMarkup()}${deliveryMarkup()}<div class="sx-final"><p>كل اختيار في هذا الملف مستمد من رحلتك الحالية.</p><button type="button" data-sx-guide>العودة إلى دليل المواصفات</button><button type="button" class="sx-download" data-sx-pdf>تحميل ملف قصرك PDF</button></div>`;
  disconnectLocationMap=ctx.getLand?.()?.connectLocationMap?.(host);
  updateSummaryNavigation(container);
  host.onclick=e=>{const b=e.target.closest('[data-sx-pdf],[data-sx-edit],[data-sx-plan],[data-sx-guide],[data-sx-scroll]');if(!b)return;if(b.hasAttribute('data-sx-pdf'))exportPdf();else if(b.dataset.sxEdit)ctx.onEditSite?.(b.dataset.sxEdit);else if(b.dataset.sxPlan){const s=array(summary().sites).find(s=>s.id===b.dataset.sxPlan),m=modelFor(catalog(),s||{});if(m)ctx.openImages?.(m.floors.map(f=>({image:f.registeredImage||f.image,title:m.name+' - '+f.name,plan:true,light:m.planTone==='light',monochrome:!!m.monochromePlans})),Number(b.dataset.sxFloor)||0)}else if(b.hasAttribute('data-sx-guide'))ctx.onGuide?.();else if(b.dataset.sxScroll){
   e.preventDefault();
   const section = host.querySelector('#sx-' + b.dataset.sxScroll);
   if (!section) return;
   host.querySelector('.sx-nav [aria-current="location"]')?.removeAttribute('aria-current');
   b.setAttribute('aria-current', 'location');
   section.focus({preventScroll:true});
   section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
  }};
  if(!guide)try{await loadGuide();if(host===container&&container.isConnected)await render(container)}catch{container.querySelector('#sx-specs .sx-empty').textContent='تعذر تحميل التفاصيل؛ أعد فتح الملخص للمحاولة مجددًا.'}
 }

 async function exportPdf(){
  if(busy)return;busy=true;const status=t=>{host?.querySelectorAll('.sx-status').forEach(n=>n.textContent=t);host?.querySelectorAll('[data-sx-pdf]').forEach(b=>b.disabled=busy)};status('جارٍ إعداد ملف قصرك…');
  try{await loadGuide();await document.fonts.ready;const {PDFDocument,PDFString}=await import('marina19/vendor/pdf-lib.mjs');const pdf=await PDFDocument.create();const d=summary(),g=snapshot(),c=catalog();pdf.setTitle('ملف قصرك - القصور الخاصة');pdf.setAuthor('إحياء والرخاء');pdf.setSubject('اختيارات العميل والمواصفات المعتمدة في الدليل');
   const painter=createPdfPainter(pdf,{PDFString,logo:asset('assets/styles/logos-green.png'),title:'ملف قصرك',subtitle:array(d.plots).map(p=>p.number||p.id).join(' + ')});
   await painter.init();
   await painter.heading('ملف قصرك',true);await painter.text('القصور الخاصة',32,'#B2965D');await painter.gap(15);
   await painter.text('القطع: '+isolate(array(d.plots).map(p=>p.number||p.id).join(' + ')||'لم تحدد أرضًا'));
   await painter.text('النماذج: '+([...new Set(array(d.sites).map(s=>s.modelName||modelFor(c,s)?.name).filter(Boolean))].join('، ')||'لم يحدد نموذج'));
   await painter.text('الطراز: '+publicStyle(d));await painter.text('إجمالي صافي الأرض: '+num(d.totalNetAreaSqm)+' م²');await painter.text(date(d));
   const style=styleKey(d.styleId||'');if(STYLE_LABELS[style])await painter.image(asset(sketchFile(style)),340);
   await painter.text('رسوم تعريفية للطراز. يعتمد التصميم النهائي وفق النموذج واشتراطات موقع المشروع.',23,'#60766B');
   await painter.newPage('ملخص اختياراتك');
   await painter.table([['عدد القطع المختارة',String(array(d.plots).length)],['المواقع بعد الدمج',String(array(d.sites).length)],['إجمالي صافي الأرض',num(d.totalNetAreaSqm)+' م²'],['الطراز الموحد',publicStyle(d)]]);
   await painter.newPage('موقع الأراضي المختارة');
   await painter.markupImage(mapMarkup({print:true}),340);
   await painter.text('الأصفر لاختيارك · الأخضر للقصور المتاحة · الوردي للقصور المحجوزة · الرمادي لبقية القطع',23,'#4d685d');
   if(array(d.plots).length){await painter.heading('تفاصيل محيط الاختيار');await painter.markupImage(mapMarkup({print:true,focus:true}),385);}
   for(const p of array(d.plots)){await painter.heading('القطعة '+(p.number||p.id));await painter.table(factsRows(p));}
   for(const s of array(d.sites)){const m=modelFor(c,s);await painter.newPage(s.title||'الموقع المختار');await painter.text('القطع: '+isolate(array(s.lots).join(' + ')));await painter.text('الاستخدام: '+(s.usage||'لم يحدد'));await painter.text('النموذج: '+(s.modelName||m?.name||'لا يوجد نموذج بناء'));await painter.text('مساحة الأرض: '+num(s.netAreaSqm)+' م²');await painter.text('الطراز: '+publicStyle(d));if(s.targetBuiltAreaSqm!=null)await painter.text('مسطحات البناء المستهدفة لجميع الأدوار: '+num(s.targetBuiltAreaSqm)+' م²');if(s.merged)await painter.text('تُطور مخططات خاصة للمجموعة المدمجة ويحدد مسطح البناء بعد تصميمها.',24,'#60766B');
    if(m){for(const f of array(m.floors)){await painter.newPage((s.modelName||m.name)+' - '+f.name);await painter.text((s.title||'')+' · '+f.name,25,'#60766B');await painter.image(asset(f.registeredImage||f.image),1100);await painter.text(s.modelPlansReferenceOnly||s.merged?'مخطط مرجعي للشكل؛ تُراجع المطابقة مع الأرض والتصميم النهائي.':m.areaNote||'مخطط النموذج المختار.',23,'#60766B');}}
    else await painter.text(s.usage==='أرض فضاء'?'أرض فضاء دون مبانٍ.':'مخططات الفيلا غير متوفرة حاليًا.');
    if(m&&/فيلا|فيلت|فلل/.test(s.usage||''))await painter.text('مخططات الفلل التابعة غير متوفرة حاليًا؛ المخططات السابقة تخص القصر المختار.',24,'#60766B');
   }
   await painter.newPage('طرازك: '+publicStyle(d));if(STYLE_LABELS[style]){await painter.image(asset(sketchFile(style)),360);for(const[a,b]of STYLE_COPY[style]){await painter.heading(a);await painter.text(b)}}await painter.text('الاختلاف في الواجهة. المواصفات الأساسية موحدة للطرز الثلاثة، وتراجع الواجهة النهائية وفق اشتراطات الموقع.',24,'#60766B');
   await paintGuideTables(painter,guide,g.selected);
   await painter.newPage('تأسيساتك المختارة');
   if(g.selected.length)await painter.matrix(SELECTED_COLUMNS,selectedFoundationRows(g.selected),{title:'تأسيساتك المختارة'});
   else await painter.text('لم تختر تأسيسات إضافية.');
   await painter.newPage('ملاحظاتك');if(!array(g.notes).length)await painter.text('لم تسجل ملاحظات.');for(let i=0;i<array(g.notes).length;i++){const n=g.notes[i];await painter.heading('ملاحظة '+(i+1)+' - '+n.category);await painter.text(n.text)}
   await painter.newPage('نطاق التسليم');await painter.text(guide.delivery?.intro||'');await painter.heading('ضمن الباقة الأساسية');for(const t of array(guide.delivery?.included))await painter.text('• '+t);await painter.heading('اختيارات مستقلة');for(const t of array(guide.delivery?.independent))await painter.text('• '+t);await painter.text('يُثبت نطاق التسليم النهائي في ملخص النموذج والعقد.',24,'#60766B');
   await painter.newPage('خطواتك القادمة');for(let i=0;i<NEXT_STEPS.length;i++){await painter.heading((i+1)+' - '+NEXT_STEPS[i][0]);await painter.text(NEXT_STEPS[i][1]);const item=CONTRACT_DOCUMENTS[i];if(item)await painter.link('فتح '+item.name,item.url)}await painter.text('تُعتمد التصاميم والملاحظات ونطاق التعديلات خلال ٦٠ يومًا من نفاذ عقد التطوير، وما يُطلب بعدها يُراجع ضمن أمر تغيير.',24,'#60766B');await painter.finish();
   const bytes=await pdf.save();const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download='ملف قصرك - القصور الخاصة - '+array(d.plots).map(p=>p.number||p.id).join('-')+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);busy=false;status('تم إعداد ملف قصرك وتنزيله.');return {bytes,pageCount:pdf.getPageCount()};
  }catch(e){busy=false;status('تعذر إعداد الملف: '+(e?.message||'حاول مجددًا.'));throw e}
 }
 function renderNextSteps(container){
  if(!container.firstElementChild)container.innerHTML='<ol class="sx-next" role="list" aria-label="مراحل الرحلة بالترتيب">'+NEXT_STEPS.map(([a,b],i)=>`<li><span aria-hidden="true">${i+1}</span><div><h3>${a}</h3><p>${b}</p>${contractMarkup(i,asset)}</div></li>`).join('')+'</ol><p class="sx-note">تُعتمد التصاميم والملاحظات ونطاق التعديلات خلال ٦٠ يومًا من نفاذ عقد التطوير، وما يُطلب بعدها يُراجع ضمن أمر تغيير.</p>';
 }
 return {render,exportPdf,renderNextSteps};
}

function createPdfPainter(pdf,opts){
 const W=1240,H=1754,M=88,END=1610;let canvas,c,y=0,page=0,logo,pdfCodeFont,codePositions=[],pageLinks=[];
 const font=(n=26,bold=false)=>(bold?'600 ':'400 ')+n+'px "IBM Plex Sans Arabic", "Plex", "Arial", sans-serif';
 async function loadImage(src){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>res(img);img.onerror=()=>rej(Error('تعذر تحميل إحدى صور الملف'));img.src=src})}
 function line(text,size=26,color='#143F35',bold=false){c.font=font(size,bold);c.fillStyle=color;c.direction='rtl';c.textAlign='right';c.textBaseline='top';c.fillText(text,W-M,y);y+=size*1.7}
 function wrapped(text,size=26,max=W-2*M){c.font=font(size);const out=[];for(const para of String(text??'').split('\n')){let line='';for(const word of para.split(/\s+/)){let next=line?line+' '+word:word;if(c.measureText(next).width>max&&line){out.push(line);line=word}else line=next}out.push(line)}return out;}
 async function flush(){if(!canvas)return;c.fillStyle='#60766B';c.font=font(20);c.textAlign='left';c.direction='ltr';c.fillText(String(page),M,H-70);c.textAlign='right';c.direction='rtl';c.fillText('القصور الخاصة · ملف قصرك',W-M,H-70);const jpg=canvas.toDataURL('image/jpeg',.92);const img=await pdf.embedJpg(jpg);const p=pdf.addPage([595.28,841.89]);p.drawImage(img,{x:0,y:0,width:595.28,height:841.89});for(const code of codePositions){p.drawText(code.text,{font:pdfCodeFont,opacity:0,size:code.size*595.28/W,x:code.x*595.28/W,y:841.89-(code.y+code.size)*841.89/H});}for (const entry of pageLinks) {
   const { width, height } = p.getSize();
   const rect = [entry.left * width / W, height - entry.bottom * height / H,
    entry.right * width / W, height - entry.top * height / H];
   const annotation = pdf.context.obj({
    Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0],
    A: { S: 'URI', URI: opts.PDFString.of(entry.url) },
   });
   p.node.addAnnot(pdf.context.register(annotation));
  }
  await new Promise(r=>setTimeout(r,0))}
 async function newPage(title=''){await flush();page++;codePositions=[];pageLinks=[];canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;c=canvas.getContext('2d');c.fillStyle='#FFFFFF';c.fillRect(0,0,W,H);y=M;if(logo)c.drawImage(logo,M,60,370,67);c.font=font(25,true);c.textAlign='right';c.direction='rtl';c.fillStyle='#07554E';c.fillText(opts.title,W-M,72);c.font=font(18);c.fillStyle='#60766B';c.fillText(isolate(opts.subtitle||''),W-M,112);c.strokeStyle='#E5B516';c.lineWidth=4;c.beginPath();c.moveTo(M,155);c.lineTo(W-M,155);c.stroke();y=190;if(title)await heading(title,true)}
 async function ensure(height){if(y+height>END)await newPage()}
 async function text(value,size=26,color='#143F35'){for(const t of wrapped(value,size)){await ensure(size*1.7);line(t,size,color)}}
 async function link(value, url) {
  const size = 23;
  for (const row of wrapped(value, size)) {
   await ensure(size * 1.7);
   const top = y;
   line(row, size, '#07554e', true);
   const right = W - M;
   const left = right - c.measureText(row).width;
   c.fillRect(left, top + size * 1.18, right - left, 1.5);
   pageLinks.push({ url, left, right, top, bottom: y });
  }
 }
 async function heading(value,big=false){const size=big?38:29;const lines=wrapped(value,size);await ensure(lines.length*size*1.7+36);y+=20;for(const t of lines)line(t,size,'#07554E',true);y+=9}
 async function image(src,maxHeight=800){let img;try{img=await loadImage(src)}catch{await text('تعذر تحميل صورة المخطط في هذه النسخة. راجعها في الموقع.',24,'#8B642A');return}const scale=Math.min((W-2*M)/img.width,maxHeight/img.height),w=img.width*scale,h=img.height*scale;await ensure(h+30);c.drawImage(img,(W-w)/2,y,w,h);y+=h+26}
 async function markupImage(markup,maxHeight){const dom=new DOMParser().parseFromString(markup,'text/html'),svg=dom.querySelector('svg');if(!svg){await text('خريطة المواقع غير متاحة في هذه النسخة.',24,'#60766B');return}svg.setAttribute('xmlns','http://www.w3.org/2000/svg');const url=URL.createObjectURL(new Blob([svg.outerHTML],{type:'image/svg+xml'}));try{await image(url,maxHeight)}finally{URL.revokeObjectURL(url)}}
 async function table(rows){for(const[label,value]of rows){const lines=wrapped(String(value),25,750),h=Math.max(58,lines.length*40+22);await ensure(h+3);c.fillStyle='#F1F5F1';c.fillRect(W-M-230,y,230,h);c.fillStyle='#07554E';c.font=font(24,true);c.direction='rtl';c.textAlign='right';c.textBaseline='top';c.fillText(String(label),W-M-15,y+12);c.fillStyle='#143F35';c.font=font(25);lines.forEach((l,i)=>c.fillText(l,W-M-255,y+12+i*40));c.strokeStyle='#D8E2DC';c.lineWidth=1;c.beginPath();c.moveTo(M,y+h);c.lineTo(W-M,y+h);c.stroke();y+=h+3}y+=14}
 async function matrix(columns, groups, { title = '', size = 23, highlightCodes = true, verticalPadding = 10 } = {}) {
  const overallWidth = W - 2 * M;
  const padding = 10;
  const lineHeight = Math.ceil(size * 1.45);
  const widths = columns.map(column => column.width * overallWidth / 100);
  const measure = row => {
   const cells = row.map((value, index) => {
    const data = typeof value === 'object' && value !== null ? value : { text: value };
    return { ...data, lines: wrapped(data.text || '—', size, widths[index] - padding * 2 - 3) };
   });
   const height = Math.max(...cells.map(cell => cell.lines.length * lineHeight + (cell.secondary ? lineHeight : 0))) + verticalPadding * 2;
   return { cells, height };
  };
  const header = measure(columns.map(column => column.label));
  const bandHeight = lineHeight + verticalPadding * 1.5;
  function write(text, x, top, { bold = false, code = false, color = '#143F35', textSize = size, searchable = false } = {}) {
   c.font = font(textSize, bold);
   c.direction = code ? 'ltr' : 'rtl';
   c.textAlign = code ? 'center' : 'right';
   c.textBaseline = 'top';
   c.fillStyle = color;
   c.fillText(text, x, top);
   if (searchable && /^[A-Z]+\d+$/.test(text)) {
    codePositions.push({ text, x: x - c.measureText(text).width / 2, y: top, size: textSize });
   }
  }
  function drawRow(row, isHeader = false, alternate = false) {
   let right = W - M;
   row.cells.forEach((cell, index) => {
    const width = widths[index];
    const left = right - width;
    c.fillStyle = isHeader ? '#064237' : cell.code && highlightCodes ? '#FAF1D7' : alternate ? '#F3F7F5' : '#FFFFFF';
    c.fillRect(left, y, width, row.height);
    c.strokeStyle = isHeader ? '#235C50' : '#D8E2DC';
    c.lineWidth = 1;
    c.strokeRect(left, y, width, row.height);
    const x = cell.code ? left + width / 2 : right - padding;
    cell.lines.forEach((line, lineIndex) => write(line, x, y + verticalPadding + lineIndex * lineHeight, {
     bold: isHeader || cell.code || !!cell.secondary,
     code: !!cell.code,
     color: isHeader ? '#FFFFFF' : line === '—' ? '#81978B' : '#143F35',
     searchable: !!cell.code,
    }));
    if (cell.secondary) write(cell.secondary, right - padding - 23, y + verticalPadding + cell.lines.length * lineHeight, { code: true, color: '#60766B', textSize: size - 2, searchable: true });
    right = left;
   });
   y += row.height;
  }
  function drawBand(label) {
   if (!label) return;
   c.fillStyle = '#E6EFEB';
   c.fillRect(M, y, overallWidth, bandHeight);
   write(label, W - M - padding, y + verticalPadding / 2, { bold: true, color: '#064237' });
   y += bandHeight;
  }
  let headerDrawn = false;
  for (const group of groups) {
   if (!group.rows.length) continue;
   const rows = group.rows.map(measure);
   const groupHeight = group.title ? bandHeight : 0;
   if (y + (headerDrawn ? 0 : header.height) + groupHeight + rows[0].height > END) {
    await newPage(title ? title + ' (تابع)' : '');
    headerDrawn = false;
   }
   if (!headerDrawn) {
    drawRow(header, true);
    headerDrawn = true;
   }
   drawBand(group.title);
   for (const [index, row] of rows.entries()) {
    if (y + row.height > END) {
     await newPage(title ? title + ' (تابع)' : '');
     drawRow(header, true);
     drawBand(group.title);
    }
    drawRow(row, false, index % 2 === 1);
   }
  }
  y += 18;
 }
 return {async init(){pdfCodeFont=await pdf.embedFont('Helvetica');try{logo=await loadImage(opts.logo)}catch{}await newPage()},newPage,text,link,heading,image,markupImage,table,matrix,async gap(n){await ensure(n);y+=n},finish:flush};
}
