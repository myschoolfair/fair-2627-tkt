/* Administration interface. In demo mode it stores changes on this device only.
   Live mode checks Firebase email/password AND a server-controlled Firestore admin role. */
(function(){
'use strict';
const C=window.FAIR_CONFIG, LIVE=!!C.firebase?.enabled;
const root=document.getElementById('view');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tabs=['overview',...(C.eventControl?.enabled?['event']:[]),'projects','survey','supervisor','data'];
const questionTypes={rating:'5-star rating',select:'Single choice',multi:'Multiple choice',short:'Short answer',paragraph:'Paragraph'};
let db=null,projects=[],survey=[],ratings=[],feedback=[],supervisorRatings=[],supervisorCriteria=[],supervisorAccessSet=false,tab='overview',editing=null,upload=null,unwatch=null,authenticated=false;
let submissionKind='ratings',submissionSearch='',submissionPage=0,submissionSelected=new Set(),submissionBusy=false,submissionNotice='';
let selectedProjectIds=new Set(), bulkBusy=false, bulkImagePreview=[], bulkImageIssues=[];
function message(s,isError=false){const t=document.getElementById('admin-toast');if(t){t.textContent=s;t.className='admin-toast '+(isError?'error':'success');setTimeout(()=>{t.className='admin-toast'},4500)}}
function safeDate(x){if(!x)return '';if(typeof x.toDate==='function')return x.toDate().toISOString();if(x.seconds)return new Date(x.seconds*1000).toISOString();return String(x)}
function fmt(n){return new Intl.NumberFormat('en').format(n)}
function csvDownload(name,rows){if(!rows.length){message('No rows to export.',true);return}
 const cols=[...new Set(rows.flatMap(Object.keys))];const cell=x=>'"'+String(x==null?'':(typeof x==='object'?JSON.stringify(x):x)).replace(/"/g,'""')+'"';
 const body=[cols.map(cell).join(','),...rows.map(r=>cols.map(k=>cell(r[k])).join(','))].join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+body],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function css(){if(document.getElementById('admin-css'))return;const style=document.createElement('style');style.id='admin-css';style.textContent=`
body.admin-active .app-shell{max-width:1120px}body.admin-active .view{padding:22px clamp(15px,4vw,34px) 90px}
.admin-top{display:flex;gap:12px;flex-wrap:wrap;justify-content:space-between;align-items:center;margin-bottom:18px}
.admin-sub{font-size:11px;color:#67e6f9;letter-spacing:.14em;font-weight:900}.admin-top h1{font-size:clamp(23px,5vw,31px);margin:7px 0 0}.admin-top p{color:#b0b8e2;font-size:12px;margin:7px 0 0}
.admin-actions{display:flex;gap:8px;flex-wrap:wrap}.admin-btn{border:1px solid #7362c3;background:linear-gradient(145deg,#282363,#171b4b);color:#f1e9ff;border-radius:13px;padding:10px 13px;font:inherit;font-weight:750;font-size:12px;cursor:pointer}
.admin-btn.main{background:linear-gradient(110deg,#664fff,#ae57ff);border-color:#b9a3ff;box-shadow:0 0 17px #6c3fff4a}.admin-btn.danger{color:#ffbfc8;border-color:#87415b}.admin-btn:disabled{opacity:.5;cursor:not-allowed}
.admin-tabs{position:sticky;top:0;z-index:15;display:flex;gap:7px;overflow-x:auto;padding:10px 0;background:#080c29ee;backdrop-filter:blur(10px)}.admin-tab{border:1px solid #494985;background:#171940;color:#c8c7e5;border-radius:999px;padding:10px 14px;font-size:12px;font-weight:800;white-space:nowrap;cursor:pointer}.admin-tab.on{background:#6949cf;border-color:#af90ff;color:white}
.admin-panel{background:linear-gradient(145deg,#171c49,#0d1634);border:1px solid #514e99;border-radius:21px;padding:clamp(14px,3vw,23px);box-shadow:0 10px 30px #03051c44;margin-top:15px}
.admin-panel h2{font-size:17px;margin:0 0 12px}.admin-panel p,.admin-panel small{color:#aab8d6}.admin-muted{font-size:12px;line-height:1.6;color:#adbbdd}.admin-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:12px}.admin-metric{background:#111b43;border:1px solid #545aa1;border-radius:14px;padding:17px}.admin-metric b{display:block;font-size:26px;color:#91f4ff}.admin-metric small{font-size:12px}
.admin-input,.admin-area,.admin-select{background:#101633;border:1px solid #5f639d;border-radius:12px;color:#f2f6ff;font:inherit;font-size:14px;padding:11px;width:100%;min-width:0}.admin-area{min-height:95px;resize:vertical}.admin-label{display:block;font-size:12px;color:#cfccf6;font-weight:700;margin:13px 0 6px}.admin-row{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.admin-row .admin-btn{flex-shrink:0}.admin-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:16px;align-items:start}
.admin-list{display:grid;gap:8px;max-height:67vh;overflow-y:auto}.admin-item{width:100%;display:flex;gap:10px;text-align:left;background:#111a42;border:1px solid #3c518c;padding:11px;border-radius:12px;color:#e9eeff;cursor:pointer;align-items:center}.admin-item.active{border-color:#7ce6ff;background:#1d2856}.admin-item b{font-size:13px}.admin-item small{display:block;margin-top:4px;font-size:11px}.admin-idx{width:43px;border-radius:10px;background:#25265d;color:#b8a5ff;padding:10px 5px;text-align:center;flex-shrink:0;font-size:12px;font-weight:900}.admin-item-main{flex:1;min-width:0}.admin-thumb{width:50px;height:43px;object-fit:cover;border-radius:8px}
.admin-checks{display:flex;flex-wrap:wrap;gap:9px}.admin-checks label{border:1px solid #505391;border-radius:10px;background:#12193c;padding:9px;font-size:12px}.admin-checks input{accent-color:#a86cff}
.admin-note{padding:13px;border:1px solid #846b45;background:#322b314f;border-radius:12px;color:#fbd1a0;font-size:12px;line-height:1.55}
.admin-q{border:1px solid #545195;border-radius:16px;padding:14px;margin:12px 0;background:#171940}.admin-q h3{font-size:13px;margin:0 0 8px}.admin-q textarea{min-height:85px}.admin-q .q-header{display:flex;gap:9px;align-items:center;justify-content:space-between}
.admin-table-wrap{overflow:auto}.admin-table{border-collapse:collapse;width:100%;font-size:12px;min-width:550px}.admin-table th{text-align:left;color:#bdbaf5;background:#171d47;position:sticky;top:0}.admin-table td,.admin-table th{padding:10px;border-bottom:1px solid #3b447c}.admin-table td{color:#e8eefe}
.admin-login{max-width:430px;margin:8vh auto}.admin-login h1{font-size:24px}.admin-live{color:#8af0ca}.admin-preview{color:#ffc98b}.admin-toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%) translateY(120px);z-index:80;background:#264063;color:#fff;padding:13px 16px;border-radius:12px;box-shadow:0 8px 25px #0008;font-size:13px;max-width:90vw;transition:transform .2s}.admin-toast.success,.admin-toast.error{transform:translateX(-50%) translateY(0)}.admin-toast.error{background:#692946}
.admin-hint{color:#a8c2e6;font-size:11px;margin-top:5px}.admin-photo{width:min(100%,380px);height:160px;object-fit:cover;border:1px solid #595ab7;border-radius:12px}.admin-empty{color:#d9caff;padding:18px;border:1px dashed #6556b3;border-radius:12px;text-align:center}

.admin-item {align-items:center}
.admin-select-cell {display:flex;align-items:center;justify-content:center;flex:0 0 23px;min-height:32px;cursor:pointer}
.admin-select-cell input{width:17px;height:17px;accent-color:#a36bff;cursor:pointer}
.admin-project-open{flex:1 1 auto;min-width:0;display:flex;gap:10px;align-items:center;text-align:left;background:transparent;color:inherit;border:0;cursor:pointer;padding:0;font:inherit}
.admin-project-open:focus-visible{outline:2px solid #9cf4ff;border-radius:8px}
.admin-item:has(.admin-project-check:checked){border-color:#b7a2ff;background:#242052}
.admin-bulk-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 0 8px}
.admin-bulk-toolbar .admin-btn{font-size:11px;padding:9px 10px}
.admin-bulk-toolbar .admin-btn.subtle{background:#171d43;border-color:#505b96}
.admin-bulk-toolbar .admin-btn.publish{background:#1b4c56;border-color:#48b9b0}
.admin-bulk-toolbar .admin-btn.unpublish{background:#483047;border-color:#a66784}
.admin-bulk-status{font-size:12px;color:#bfcced;line-height:1.6;min-height:20px;margin:7px 0}
.admin-bulk-image-table{width:100%;border-collapse:collapse;margin-top:10px;font-size:12px}
.admin-bulk-image-table th,.admin-bulk-image-table td{padding:10px 6px;border-bottom:1px solid #435181;text-align:left}
.admin-bulk-image-table input{accent-color:#a977ff;width:16px;height:16px}
.admin-bulk-image-table td:nth-child(2){word-break:break-word}
.admin-bulk-image-table .ready{color:#a2ffe4}.admin-bulk-image-table .warn{color:#ffc39e}

@media(max-width:720px){.admin-split{grid-template-columns:1fr}.admin-list{max-height:240px}.admin-tabs{margin:0 -2px}}
@media(prefers-reduced-motion:reduce){.admin-toast{transition:none}}
`;document.head.appendChild(style)}
function goVisitor(){location.href=location.href.replace(/[?#].*$/,'')}
function mount(){document.body.classList.add('admin-active');css();let m=document.getElementById('admin-toast');if(!m){m=document.createElement('div');m.id='admin-toast';m.className='admin-toast';document.body.appendChild(m)}}
function layout(inner){root.className='view admin-view';root.innerHTML=`<div class="admin-top"><div><span class="admin-sub">FAIR MANAGEMENT STUDIO · 2026–27</span><h1>Control <span class="gradient-text">Center</span></h1><p>Projects, survey builder and rating analytics · ${LIVE?'<span class="admin-live">LIVE FIREBASE</span>':'<span class="admin-preview">LOCAL DEMONSTRATION — NOT ONLINE</span>'}</p></div><div class="admin-actions"><button class="admin-btn" id="admin-visitor">↗ Visitor app</button>${LIVE?'<button class="admin-btn" id="admin-signout">Sign out</button>':''}</div></div><nav class="admin-tabs">${tabs.map(t=>`<button data-tab="${t}" class="admin-tab ${tab===t?'on':''}">${({overview:'Overview',event:'Go Live',projects:'Projects',survey:'Survey Builder',supervisor:'Supervisors',data:'Live Data & Export'})[t]}</button>`).join('')}</nav><div id="admin-content">${inner}</div>`;
 document.getElementById('admin-visitor').disabled=submissionBusy;document.getElementById('admin-visitor').onclick=()=>{if(!submissionBusy)goVisitor()};
 document.querySelectorAll('[data-tab]').forEach(b=>{b.disabled=submissionBusy;b.onclick=()=>{if(submissionBusy)return;tab=b.dataset.tab;render()}});
 if(LIVE)document.getElementById('admin-signout').disabled=submissionBusy;
 if(LIVE)document.getElementById('admin-signout').onclick=async()=>{if(submissionBusy)return;if(unwatch){unwatch();unwatch=null}await db.logout();authenticated=false;submissionSelected.clear();submissionSearch='';submissionPage=0;submissionNotice='';renderLogin()};
}
async function refresh(){projects=await Promise.resolve(db.getProjects());survey=await Promise.resolve(db.getSurveyQuestions());ratings=await Promise.resolve(db.getRatings());feedback=await Promise.resolve(db.getFeedback());
 supervisorRatings=await Promise.resolve(!LIVE?db.getAllSupervisorRatings():db.getSupervisorRatings());
 supervisorCriteria=await Promise.resolve(db.getSupervisorCriteria());supervisorAccessSet=await Promise.resolve(db.getSupervisorAccessStatus());}
function metrics(){const published=projects.filter(p=>p.published).length;const n=ratings.length;
 const avg=n?(ratings.reduce((s,r)=>s+Number(r.stars||0),0)/n).toFixed(2):'—';
 return `<div class="admin-grid"><div class="admin-metric"><b>${fmt(projects.length)}</b><small>Total projects</small></div><div class="admin-metric"><b>${published}</b><small>Published projects</small></div><div class="admin-metric"><b>${fmt(ratings.length)}</b><small>Ratings received</small></div><div class="admin-metric"><b>${fmt(feedback.length)}</b><small>Surveys completed</small></div><div class="admin-metric"><b>${fmt(supervisorRatings.length)}</b><small>Supervisor assessments</small></div><div class="admin-metric"><b>${avg}</b><small>Average project rating</small></div></div>`;
}
function summaries(){const m=new Map();for(const r of ratings){const id=r.projectId;if(!m.has(id))m.set(id,[]);m.get(id).push(Number(r.stars||0))}
 return projects.map(p=>{const arr=m.get(p.id)||[];return {number:p.number,title:p.title,count:arr.length,average:arr.length?(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(2):'—'}}).filter(x=>x.count).sort((a,b)=>b.count-a.count||Number(b.average)-Number(a.average));}
function renderOverview(){layout(`<section class="admin-panel"><h2>Event overview</h2>${metrics()}<p class="admin-muted">${LIVE?'Live totals update automatically while this dashboard is open.':'Demo totals use ratings submitted on this same browser, including previous test visits.'} Projects are entered here; photographs are compressed before being saved.</p></section><section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Most rated projects</h2><button class="admin-btn" id="export-overview">Export ratings CSV</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Project</th><th>Ratings</th><th>Average ★</th></tr></thead><tbody>${summaries().slice(0,10).map(x=>`<tr><td>#${x.number} · ${esc(x.title)}</td><td>${x.count}</td><td>${x.average}</td></tr>`).join('')||'<tr><td colspan="3">No ratings yet.</td></tr>'}</tbody></table></div></section>`);
 document.getElementById('export-overview').onclick=exportRatings;
}
function norm(p){return p||{id:'',number:projects.length+1,title:'',categories:[],image:'',thumbnail:'',objectives:[],description:'',students:[],published:false,sample:false}}
function formProject(p){p=norm(p);const isExisting=!!p.id;return `<form id="project-editor" autocomplete="off"><div class="admin-row" style="justify-content:space-between"><h2>${isExisting?'Edit Project #'+String(p.number).padStart(2,'0'):'Add new project'}</h2>${isExisting?'<button class="admin-btn danger" type="button" id="delete-project">Delete</button>':''}</div>
<label class="admin-label" for="proj-number">Project number *</label><input id="proj-number" class="admin-input" type="number" min="1" max="999" step="1" required value="${esc(p.number)}">
<label class="admin-label" for="proj-title">Project title *</label><input id="proj-title" class="admin-input" maxlength="150" required value="${esc(p.title)}" placeholder="e.g. Smart Irrigation System">
<label class="admin-label">Subject categories (multiple allowed) *</label><div class="admin-checks">${['Science','STEAM','Computing','Math'].map(c=>`<label><input type="checkbox" name="category" value="${c}" ${p.categories?.includes(c)?'checked':''}> ${c}</label>`).join('')}</div>
<label class="admin-label" for="proj-objectives">Objectives · one per line</label><textarea id="proj-objectives" class="admin-area" maxlength="1300" placeholder="One learning objective per line">${esc((p.objectives||[]).join('\n'))}</textarea>
<label class="admin-label" for="proj-description">Project description</label><textarea id="proj-description" class="admin-area" maxlength="1800" placeholder="Explain what visitors will see and learn">${esc(p.description)}</textarea>
<label class="admin-label" for="proj-students">Students and grades · one per line</label><textarea id="proj-students" class="admin-area" maxlength="1600" placeholder="Aye Aye | Grade 6A&#10;Mg Mg | Grade 6A">${esc((p.students||[]).map(s=>s.name+' | '+s.grade).join('\n'))}</textarea>
${p.sourceStudentsRaw?`<details class="admin-note" style="margin-top:12px"><summary>Original student entry from Excel (review grades)</summary><p style="white-space:pre-line">${esc(p.sourceStudentsRaw)}</p></details>`:''}
<label class="admin-label" for="proj-photo">Project photograph</label>${p.thumbnail?`<img class="admin-photo" id="photo-preview" src="${esc(p.thumbnail)}" alt="Current project picture preview">`:'<div id="photo-preview" class="admin-empty">No photo uploaded yet</div>'}
<input id="proj-photo" class="admin-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" style="margin-top:8px"><div class="admin-hint" id="photo-status">Images are cropped to 16:9 and compressed to WebP (up to 960 × 540). Full image loads only after a visitor opens the project.</div>
<label class="admin-label"><input type="checkbox" id="proj-published" ${p.published?'checked':''} style="accent-color:#a476ff"> Published · Visible in visitor app</label>
<p class="admin-note">Only publish projects after the details and student photo permissions have been checked. This panel will preserve your current theme and layout automatically.</p>
<div class="admin-row"><button class="admin-btn main" type="submit" id="save-project">${isExisting?'Save project changes':'Create project'}</button><button class="admin-btn" type="button" id="cancel-project">Cancel</button></div><p class="admin-hint" id="project-error" role="status"></p></form>`}
function renderProjects(){const ordered=[...projects].sort((a,b)=>a.number-b.number);const p=editing==='NEW'?null:ordered.find(p=>p.id===editing);layout(`<section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Project register (${ordered.length})</h2><div class="admin-row"><button id="import-excel" class="admin-btn">↑ Import Excel</button><button id="bulk-image-import" class="admin-btn">↑ Bulk images</button><button id="add-project" class="admin-btn main">+ Add project</button></div></div><div class="admin-bulk-toolbar" role="group" aria-label="Bulk project actions"><button id="bulk-select-visible" class="admin-btn subtle">☑ Select visible</button><button id="bulk-clear-selection" class="admin-btn subtle">Clear selection</button><button id="bulk-publish-selected" class="admin-btn publish">Publish selected</button><button id="bulk-unpublish-selected" class="admin-btn unpublish">Unpublish selected</button><button id="bulk-publish-all" class="admin-btn main">Publish all</button><button id="bulk-unpublish-all" class="admin-btn danger">Unpublish all</button></div><p class="admin-bulk-status" id="bulk-status" role="status">${selectedProjectIds.size} project(s) selected. Publishing affects the live visitor and supervisor menus.</p><div class="admin-split"><div><input class="admin-input" id="project-filter" placeholder="Find a project by number or title" aria-label="Find projects"><div class="admin-list" id="admin-projects" style="margin-top:10px">${ordered.map(p=>`<div class="admin-item ${editing===p.id?'active':''}" data-project-row="${esc(p.id)}"><label class="admin-select-cell" title="Select Project #${p.number}"><input class="admin-project-check" type="checkbox" data-select-id="${esc(p.id)}" aria-label="Select Project #${p.number}" ${selectedProjectIds.has(p.id)?'checked':''}></label><button type="button" class="admin-project-open" data-id="${esc(p.id)}"><span class="admin-idx">#${String(p.number).padStart(2,'0')}</span><span class="admin-item-main"><b>${esc(p.title)}</b><small>${p.published?'● Published':'○ Draft'} · ${esc((p.categories||[]).join(', ')||'Categories pending')}</small></span>${p.thumbnail?`<img class="admin-thumb" alt="" src="${esc(p.thumbnail)}">`:''}</button></div>`).join('')}</div></div><div class="admin-panel" style="margin:0">${editing?formProject(p):'<div class="admin-empty">Select a project on the left, or choose Add project.</div>'}</div></div></section>`);
 document.getElementById('import-excel').onclick=()=>{editing=null;upload=null;importPreview=null;renderExcelImport()};
 document.getElementById('bulk-image-import').onclick=()=>{editing=null;upload=null;bulkImagePreview=[];bulkImageIssues=[];renderBulkImageImport()};
 document.getElementById('add-project').onclick=()=>{editing='NEW';upload=null;renderProjects()};
 document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{editing=b.dataset.id;upload=null;renderProjects()});
 const search=document.getElementById('project-filter');search.oninput=()=>{const q=search.value.toLowerCase().trim();document.querySelectorAll('#admin-projects .admin-item').forEach(el=>{el.style.display=el.textContent.toLowerCase().includes(q)?'flex':'none'})};
 attachBulkProjectActions();
 if(!editing)return;
 document.getElementById('cancel-project').onclick=()=>{editing=null;upload=null;renderProjects()};
 document.getElementById('proj-photo').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const status=document.getElementById('photo-status');status.textContent='Compressing image…';try{upload=await optimizeImage(file);status.textContent=`Ready: ${Math.round(upload.full.length*.75/1024)} KB full image + ${Math.round(upload.thumb.length*.75/1024)} KB thumbnail (WebP).`;const prev=document.getElementById('photo-preview');const img=document.createElement('img');img.className='admin-photo';img.id='photo-preview';img.alt='New project photograph';img.src=upload.full;prev.replaceWith(img)}catch(err){status.textContent='Could not process image: '+err.message;upload=null}};
 document.getElementById('project-editor').onsubmit=saveProject;
 if(p)document.getElementById('delete-project').onclick=()=>removeProject(p);
}
// BULK PROJECT PUBLISHING: explicit confirmation, no accidental mutation.
function selectedInRegister(){const valid=new Set(projects.map(p=>p.id));return [...selectedProjectIds].filter(id=>valid.has(id));}
function attachBulkProjectActions(){
 const status=document.getElementById('bulk-status');
 const show=()=>{status.textContent=`${selectedInRegister().length} project(s) selected. Publishing affects the live visitor and supervisor menus.`};
 document.querySelectorAll('.admin-project-check').forEach(c=>c.onchange=()=>{c.checked?selectedProjectIds.add(c.dataset.selectId):selectedProjectIds.delete(c.dataset.selectId);show()});
 document.getElementById('bulk-select-visible').onclick=()=>{document.querySelectorAll('#admin-projects .admin-item').forEach(row=>{if(row.style.display==='none')return;const box=row.querySelector('.admin-project-check');selectedProjectIds.add(box.dataset.selectId);box.checked=true});show()};
 document.getElementById('bulk-clear-selection').onclick=()=>{selectedProjectIds.clear();document.querySelectorAll('.admin-project-check').forEach(x=>x.checked=false);show()};
 document.getElementById('bulk-publish-selected').onclick=()=>saveBulkPublish(true,false);
 document.getElementById('bulk-unpublish-selected').onclick=()=>saveBulkPublish(false,false);
 document.getElementById('bulk-publish-all').onclick=()=>saveBulkPublish(true,true);
 document.getElementById('bulk-unpublish-all').onclick=()=>saveBulkPublish(false,true);
}
async function saveBulkPublish(published,all){
 if(bulkBusy)return;
 const ids=all?projects.map(p=>p.id):selectedInRegister();
 const chosen=projects.filter(p=>ids.includes(p.id)&&!!p.published!==published).sort((a,b)=>a.number-b.number);
 if(!ids.length){message('Please select at least one project.',true);return}
 if(!chosen.length){message(`All ${ids.length} requested projects already have this publishing status.`);return}
 const missing=chosen.filter(p=>!p.thumbnail).length;
 const warnings=published&&missing?`\nWARNING: ${missing} project(s) have no uploaded picture.`:'';
 const sample=chosen.slice(0,15).map(p=>'#'+String(p.number).padStart(2,'0')).join(', ');
 const summary=all?'ALL projects':'selected projects';
 if(!confirm(`${published?'Publish':'Unpublish'} ${chosen.length} ${summary} for the ${C.branchId.toUpperCase()} branch?\n\n${sample}${chosen.length>15?', …':''}\n\nChanges will be visible to visitors and supervisors immediately.${warnings}\n\nContinue?`))return;
 bulkBusy=true;const controls=document.querySelectorAll('.admin-bulk-toolbar button');controls.forEach(b=>b.disabled=true);
 let completed=0;const errors=[];const status=document.getElementById('bulk-status');
 for(const project of chosen){
  status.textContent=`${published?'Publishing':'Unpublishing'} ${completed+errors.length+1}/${chosen.length}: Project #${project.number}…`;
  try{await db.setProjectPublished(project.id,published);project.published=published;completed++}
  catch(ex){console.error('Project status update failed',project.id,ex);errors.push(`#${project.number}: ${ex.message||ex}`)}
 }
 try{projects=await db.getProjects()}catch(ex){errors.push('Refresh: '+(ex.message||ex))}
 selectedProjectIds.clear();bulkBusy=false;
 message(`${completed} projects ${published?'published':'unpublished'}.${errors.length?' Please review errors.':''}`,!!errors.length);
 renderProjects();
 if(errors.length)alert(`Updated ${completed} project(s). Issues:\n${errors.slice(0,12).join('\n')}`);
}
// BULK IMAGES: ZIP or multiple files, preview matched numbers, then save only
// the project thumbnail and main media image. Other project data is untouched.
const IMAGE_EXT=/\.(webp|png|jpe?g|avif)$/i;
function imageProjectNumber(name){const base=name.split('/').pop();const m=base.match(/^(?:P)?0*(\d{1,3})(?=[_\-\s.])/i);return m?Number(m[1]):null}
function imageMime(name){return /\.png$/i.test(name)?'image/png':/\.(jpe?g)$/i.test(name)?'image/jpeg':/\.avif$/i.test(name)?'image/avif':'image/webp'}
async function gatherBulkImageFiles(files){
 const found=[];const issues=[];let count=0;
 for(const file of files){
  if(/\.zip$/i.test(file.name)){
   if(file.size>25*1024*1024){issues.push(`${file.name}: ZIP exceeds 25 MB.`);continue}
   await loadXlsxLibrary();const zip=await window.JSZip.loadAsync(await file.arrayBuffer());
   const entries=Object.values(zip.files).filter(x=>!x.dir&&IMAGE_EXT.test(x.name));
   const safe=entries.filter(x=>!/(thumbnail|thumbs|preview|original|backup|contact)/i.test(x.name));
   if(safe.length>150)throw new Error('Too many images in ZIP; choose an app-ready image ZIP.');
   for(const item of safe){const blob=await item.async('blob');if(blob.size>20*1024*1024){issues.push(`${item.name}: exceeds 20 MB.`);continue}found.push(new File([blob],item.name.split('/').pop(),{type:imageMime(item.name)}));count++}
  }else if(IMAGE_EXT.test(file.name)){found.push(file);count++}
  else issues.push(`${file.name}: unsupported format; use WebP/JPG/PNG or a ZIP.`);
 }
 if(count>150)throw new Error('Please import no more than 150 images at a time.');
 const byNumber=new Map();for(const file of found){const n=imageProjectNumber(file.name);if(n!==null)byNumber.set(n,(byNumber.get(n)||0)+1)}
 const rows=found.map((file,i)=>{const number=imageProjectNumber(file.name);const p=projects.find(p=>p.number===number);
  const duplicate=number!==null&&byNumber.get(number)>1;const valid=!!p&&!duplicate;
  if(!p)issues.push(`${file.name}: no matching project number.`);
  if(duplicate)issues.push(`${file.name}: duplicate image for project #${number}; please choose one image per project.`);
  return {key:i,file,number,projectId:p?.id||null,title:p?.title||'',valid,selected:valid,uploaded:false,existing:!!p?.thumbnail};
 });
 return {rows,issues};
}
function renderBulkImageImport(){
 const valid=bulkImagePreview.filter(x=>x.valid&&!x.uploaded),selected=valid.filter(x=>x.selected);
 layout(`<section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Bulk project image upload</h2><button id="bulk-images-back" class="admin-btn" ${bulkBusy?'disabled':''}>← Projects</button></div>
 <p class="admin-muted">Upload the numbered WebP images (for example, <strong>01_the_power_of_simple_machines.webp</strong>) or select a ZIP containing those images. Files are matched to Project #01, #02 and so on. This updates only the photographs, never project descriptions, visitor ratings or publishing status.</p>
 <label class="admin-label" for="bulk-images-picker">Choose multiple images or one ZIP</label><input class="admin-input" type="file" id="bulk-images-picker" multiple accept=".zip,.webp,.png,.jpeg,.jpg,.avif,image/webp,image/png,image/jpeg,application/zip" ${bulkBusy?'disabled':''}>
 <p class="admin-hint">The original images remain on your computer. Your browser resizes, compresses and uploads one photo per project.</p>
 ${bulkImagePreview.length?`<div class="admin-row" style="justify-content:space-between;margin-top:15px"><strong>${bulkImagePreview.length} images found · ${selected.length} ready</strong><div class="admin-row"><button class="admin-btn" id="bulk-images-select" ${bulkBusy?'disabled':''}>Select valid</button><button class="admin-btn" id="bulk-images-clear" ${bulkBusy?'disabled':''}>Clear</button></div></div>
 <div class="admin-table-wrap"><table class="admin-bulk-image-table"><thead><tr><th>Use</th><th>Image filename</th><th>Matched project</th><th>Status</th></tr></thead><tbody>${bulkImagePreview.map(x=>`<tr><td><input type="checkbox" class="bulk-image-check" data-key="${x.key}" aria-label="Select ${esc(x.file.name)}" ${x.selected?'checked':''} ${(!x.valid||x.uploaded||bulkBusy)?'disabled':''}></td><td>${esc(x.file.name)}</td><td>${x.projectId?'#'+String(x.number).padStart(2,'0')+' · '+esc(x.title):'—'}</td><td class="${x.valid?'ready':'warn'}">${x.uploaded?'Uploaded':x.valid?(x.existing?'Replace existing photo':'Add photo'):'Needs attention'}</td></tr>`).join('')}</tbody></table></div>`:''}
 ${bulkImageIssues.length?`<details class="admin-note" style="margin-top:12px" open><summary>${bulkImageIssues.length} file issue(s) to review</summary><p>${bulkImageIssues.slice(0,30).map(esc).join('<br>')}</p></details>`:''}
 <p class="admin-bulk-status" id="bulk-images-status" role="status">${bulkImagePreview.length?`${selected.length} photo(s) selected. No Firebase changes made yet.`:'Choose image files to preview their project matches.'}</p>
 <div class="admin-row" style="margin-top:10px"><button id="bulk-images-save" class="admin-btn main" ${bulkBusy||!selected.length?'disabled':''}>Upload ${selected.length} photo(s) to Firebase</button></div>
 </section>`);
 document.getElementById('bulk-images-back').onclick=()=>{if(!bulkBusy)renderProjects()};
 document.getElementById('bulk-images-picker').onchange=async e=>{
  const files=[...e.target.files];if(!files.length)return;const status=document.getElementById('bulk-images-status');status.textContent='Checking image filenames…';
  try{const result=await gatherBulkImageFiles(files);bulkImagePreview=result.rows;bulkImageIssues=result.issues;renderBulkImageImport()}
  catch(ex){status.textContent='Could not read images: '+(ex.message||ex);message('Could not open selected image files.',true)}
 };
 document.querySelectorAll('.bulk-image-check').forEach(box=>box.onchange=()=>{const row=bulkImagePreview.find(x=>x.key===Number(box.dataset.key));if(row)row.selected=box.checked;const n=bulkImagePreview.filter(x=>x.valid&&x.selected&&!x.uploaded).length;document.getElementById('bulk-images-status').textContent=`${n} image(s) selected. No Firebase changes made yet.`;const b=document.getElementById('bulk-images-save');b.disabled=!n;b.textContent=`Upload ${n} photo(s) to Firebase`});
 if(document.getElementById('bulk-images-select')){
  document.getElementById('bulk-images-select').onclick=()=>{bulkImagePreview.forEach(x=>{if(x.valid&&!x.uploaded)x.selected=true});renderBulkImageImport()};
  document.getElementById('bulk-images-clear').onclick=()=>{bulkImagePreview.forEach(x=>x.selected=false);renderBulkImageImport()};
 }
 document.getElementById('bulk-images-save').onclick=uploadBulkImages;
}
async function uploadBulkImages(){
 if(bulkBusy)return;
 const chosen=bulkImagePreview.filter(x=>x.valid&&x.selected&&!x.uploaded);
 if(!chosen.length)return;
 if(!confirm(`Update photos for ${chosen.length} ${C.branchId.toUpperCase()} project(s)? Existing photos for these projects will be replaced. Project descriptions and publication settings will remain unchanged.`))return;
 bulkBusy=true;renderBulkImageImport();let done=0;const errors=[];const status=document.getElementById('bulk-images-status');
 for(const row of chosen){status.textContent=`Uploading ${done+errors.length+1}/${chosen.length}: Project #${String(row.number).padStart(2,'0')}…`;
  try{const picture=await optimizeImage(row.file);
   await db.saveImage(row.projectId,picture.full);
   await db.updateProjectThumbnail(row.projectId,picture.thumb);
   row.uploaded=true;row.selected=false;done++;
  }catch(ex){console.error('Bulk image error',row.file.name,ex);errors.push(`${row.file.name}: ${ex.message||ex}`)}
 }
 try{projects=await db.getProjects()}catch(ex){errors.push('Refresh: '+(ex.message||ex))}
 bulkBusy=false;bulkImageIssues=errors;renderBulkImageImport();
 message(`${done} project images saved.${errors.length?' Some files need attention.':''}`,!!errors.length);
 if(errors.length)alert(`Saved ${done} photo(s). Problems:\n${errors.slice(0,10).join('\n')}`);
}

// Workbook ingestion is local to the administrator's browser. Nothing is sent
// until the administrator clicks Import drafts. Never reads project photo links.
let importPreview=null,importBusy=false;
async function loadXlsxLibrary(){
 if(window.JSZip)return;
 await new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='./assets/jszip.min.js';
  s.onload=resolve;s.onerror=()=>reject(new Error('Could not load the offline Excel reader from assets/jszip.min.js'));
  document.head.appendChild(s);
 });
 if(!window.JSZip)throw new Error('Excel reader did not initialize.');
}
function parseXml(text){
 const doc=new DOMParser().parseFromString(String(text).replace(/^\uFEFF/,''),'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw new Error('Invalid Excel XML data');
 return doc;
}
function xmlNodes(parent,tag){return [...parent.getElementsByTagNameNS('*',tag)];}
function resolveZipTarget(target){
 const p=target.startsWith('/')?target.slice(1):'xl/'+target;
 const out=[];for(const part of p.split('/')){if(part==='..')out.pop();else if(part&&part!=='.')out.push(part)}
 return out.join('/');
}
function studentEntries(raw){
 raw=String(raw||'').trim();if(!raw)return {students:[],review:false};
 const gradeRegex=/\b(Grade|Grdae)\s*([0-9]+\s*[A-Za-z]?(?:\s*[&/]\s*[0-9]+\s*[A-Za-z]?)?)\s*$/i;
 // MLM frequently puts a single grade at the end of one comma-separated
 // team. Apply it to all names ONLY when the source states one clear grade.
 const gradeMentions=(raw.match(/\b(?:Grade|Grdae)\s*[0-9]+/gi)||[]).length;
 const tail=raw.match(gradeRegex);
 if(tail&&gradeMentions===1&&raw.includes(',')){
  const names=raw.slice(0,tail.index).replace(/\r?\n/g,' ').split(/\s*,\s*/).map(s=>s.trim()).filter(Boolean);
  const grade='Grade '+tail[2].replace(/\s+/g,' ').trim();const mixed=/[&/]/.test(grade);
  return {students:names.slice(0,50).map(name=>({name:name.slice(0,100),grade:mixed?'':grade.slice(0,60)})),review:mixed||!names.length};
 }
 const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const all=[];let review=false;
 for(const line of lines){
  const m=line.match(gradeRegex);let names=m?line.slice(0,m.index).trim():line;
  names=names.replace(/\s*[-–]\s*$/,'').trim();
  const grade=m?('Grade '+m[2].replace(/\s+/g,' ').trim()):'';
  const mixed=!!(grade&&/[&/]/.test(grade));
  const parts=names.split(/\s*,\s*/).map(x=>x.trim()).filter(Boolean);
  if(!m||mixed)review=true;
  for(const name of parts){
   if(!name)continue;
   all.push({name:name.slice(0,100),grade:mixed?'':grade.slice(0,60)});
  }
 }
 return {students:all.slice(0,50),review};
}
async function readProjectsFromExcel(file){
 if(!/\.xlsx$/i.test(file.name))throw new Error('Choose the original Excel .xlsx file, not a screenshot or ZIP.');
 const matchedBranch=file.name.match(/(?:^|[^a-z0-9])(nd|tkt|mlm)(?=[^a-z0-9]|$)/i)?.[1]?.toLowerCase();
 if(matchedBranch&&matchedBranch!==C.branchId)throw new Error('This file belongs to '+matchedBranch.toUpperCase()+'. Choose the '+C.branchId.toUpperCase()+' branch register instead.');
 if(file.size>12*1024*1024)throw new Error('Please choose an Excel file under 12 MB.');
 await loadXlsxLibrary();const zip=await window.JSZip.loadAsync(await file.arrayBuffer());
 const getFile=async path=>{const x=zip.file(path);if(!x)throw new Error('Missing Excel workbook file: '+path);return await x.async('string')};
 const book=parseXml(await getFile('xl/workbook.xml'));
 const sheets=xmlNodes(book,'sheet');
 if(!sheets.length)throw new Error('No worksheets were found.');
 const chosen=sheets.find(x=>/counter.*register|project.*register/i.test(x.getAttribute('name')||''))||sheets[0];
 const relId=chosen.getAttribute('r:id')||chosen.getAttribute('id')||'';
 let sheetPath='xl/worksheets/sheet1.xml';
 const relFile=zip.file('xl/_rels/workbook.xml.rels');
 if(relFile){const relDoc=parseXml(await relFile.async('string'));const rel=xmlNodes(relDoc,'Relationship').find(x=>x.getAttribute('Id')===relId);if(rel)sheetPath=resolveZipTarget(rel.getAttribute('Target')||'worksheets/sheet1.xml')}
 const sheetDoc=parseXml(await getFile(sheetPath));
 let shared=[];if(zip.file('xl/sharedStrings.xml')){const sharedDoc=parseXml(await getFile('xl/sharedStrings.xml'));shared=xmlNodes(sharedDoc,'si').map(si=>xmlNodes(si,'t').map(t=>t.textContent||'').join(''))}
 const excelRows=xmlNodes(sheetDoc,'sheetData').flatMap(data=>xmlNodes(data,'row').map(row=>{
  const values={};for(const cell of xmlNodes(row,'c')){
   const ref=cell.getAttribute('r')||'';const match=ref.match(/^([A-Z]+)\d+$/);if(!match)continue;
   const col=match[1];const kind=cell.getAttribute('t')||'';
   const valueNode=xmlNodes(cell,'v')[0];let val=valueNode?valueNode.textContent||'':'';
   if(kind==='s')val=shared[Number(val)]||'';
   if(kind==='inlineStr')val=xmlNodes(cell,'t').map(t=>t.textContent||'').join('');
   values[col]=String(val);
  }
  return {row:Number(row.getAttribute('r'))||0,values};
 }));
 const headers=excelRows.find(r=>/Counter\s*\/\s*Project Title|Project Title/i.test(r.values.C||'') && /Science/i.test(r.values.D||''));
 if(!headers)throw new Error('This workbook does not match our fair project-register template (title and category columns not found).');
 const items=[];
 for(const r of excelRows.filter(x=>x.row>headers.row)){
  const c=r.values, title=String(c.C||'').replace(/\s*\r?\n\s*/g,' ').trim().slice(0,150);
  const recordType=String(c.A||'').trim().toLowerCase();
  if(recordType==='sample'||!title)continue;
  const categories=['Science','STEAM','Computing','Math'].filter((v,i)=>/^yes$/i.test(String(c[['D','E','F','G'][i]]||'').trim()));
  const objectives=String(c.H||'').split(/\r?\n/).map(x=>x.replace(/^\s*(?:[•\-*]|\d+[.)])\s*/,'').trim()).filter(Boolean).slice(0,15);
  const description=String(c.I||'').trim().slice(0,1800);
  const studentText=String(c.K||'').trim();const people=studentEntries(studentText);
  const number=items.length+1;
  const p={id:'P'+String(number).padStart(2,'0'),number,title,categories,objectives,
   description,students:people.students,published:false,sample:false,thumbnail:'',image:'',
   sourceExcelRow:r.row,sourceStatus:String(c.N||'').trim(),sourceRequirements:String(c.O||'').trim(),
   sourceNotes:String(c.P||'').trim(),sourceStudentsRaw:studentText,sourceStudentCount:String(c.J||'').trim(),
   importedFromSpreadsheet:true};
  const issues=[];
  if(!categories.length)issues.push('Categories missing');
  if(!objectives.length)issues.push('Objectives missing');
  if(!description)issues.push('Description missing');
  if(!studentText)issues.push('Students missing');
  if(people.review&&studentText)issues.push('Check grades');
  if(studentText&&!c.J)issues.push('Student count missing');
  items.push({project:p,issues});
 }
 if(!items.length)throw new Error('No actual project entries found in the selected workbook.');
 if(items.length>250)throw new Error('The workbook contains more than 250 projects; check that you selected the correct sheet.');
 return {fileName:file.name,sheetName:chosen.getAttribute('name')||'First sheet',items};
}
function renderExcelImport(){
 if(!authenticated){renderLogin();return}
 const rows=importPreview?.items||[];
 const existing=new Set(projects.map(p=>p.number));
 const pending=rows.filter(x=>!existing.has(x.project.number));
 layout(`<section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Import projects from Excel</h2><button id="import-back" class="admin-btn">← Back to projects</button></div>
 <p class="admin-muted">Choose the official branch Excel register. Project numbers are assigned from top to bottom, starting at #01. The fictional SAMPLE is skipped. All imports are saved as <strong>unpublished drafts with no photographs</strong>. Existing project numbers are never overwritten.</p>
 <label class="admin-label" for="excel-file">Branch's original Excel register (.xlsx)</label><input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="admin-input" id="excel-file" ${importBusy?'disabled':''}>
 <p class="admin-note" style="margin:10px 0">The workbook is parsed locally in this browser. Only project records that you confirm are sent to Firebase. Images and Drive image links are ignored. Review student names before publishing.</p>
 <p id="import-message" class="admin-hint" role="status">${rows.length?`${esc(importPreview.fileName)} · ${rows.length} projects found · ${pending.length} new, ${rows.length-pending.length} already numbered.`:'Select a branch workbook to preview project records.'}</p>
 ${rows.length?`<div class="admin-table-wrap" style="margin-top:16px;max-height:55vh"><table class="admin-table"><thead><tr><th>Project #</th><th>Project title</th><th>Subjects</th><th>Import status</th><th>Review needed</th></tr></thead><tbody>${rows.map(x=>`<tr><td>#${String(x.project.number).padStart(2,'0')}</td><td>${esc(x.project.title)}</td><td>${esc(x.project.categories.join(', ')||'—')}</td><td>${existing.has(x.project.number)?'Skip: already exists':'New draft'}</td><td>${esc(x.issues.join('; ')||'—')}</td></tr>`).join('')}</tbody></table></div>
 <div class="admin-row" style="margin-top:18px"><button id="run-excel-import" class="admin-btn main" ${importBusy||!pending.length?'disabled':''}>Import ${pending.length} drafts into Firebase</button><button id="drop-import-preview" class="admin-btn" ${importBusy?'disabled':''}>Clear preview</button></div>
 <p id="import-progress" class="admin-hint" role="status"></p>`:''}
 </section>`);
 document.getElementById('import-back').onclick=()=>{if(importBusy)return;importPreview=null;renderProjects()};
 document.getElementById('excel-file').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  document.getElementById('import-message').textContent='Reading workbook and checking project records…';
  try{importPreview=await readProjectsFromExcel(file);renderExcelImport()}
  catch(err){importPreview=null;document.getElementById('import-message').textContent='Import preview error: '+(err.message||String(err));message('Could not read workbook.',true)}
 };
 if(rows.length){
  document.getElementById('drop-import-preview').onclick=()=>{importPreview=null;renderExcelImport()};
  document.getElementById('run-excel-import').onclick=async()=>{
   const fresh=rows.filter(x=>!existing.has(x.project.number));if(!fresh.length)return;
   if(!confirm(`Import ${fresh.length} NEW project records as unpublished drafts into the ${C.branchId.toUpperCase()} Firebase database? Existing projects will not be changed. Photographs are not included.`))return;
   importBusy=true;const btn=document.getElementById('run-excel-import'),status=document.getElementById('import-progress');btn.disabled=true;
   let success=0;let failed=[];
   for(const entry of fresh){
    try{await db.saveProject(entry.project);success++}
    catch(e){failed.push(`#${entry.project.number}: ${String(e.message||e)}`)}
    status.textContent=`Saved ${success} of ${fresh.length} drafts${failed.length?`; ${failed.length} errors`:''}…`;
   }
   try{projects=await db.getProjects()}catch(e){failed.push('Refresh: '+String(e.message||e))}
   importBusy=false;importPreview=null;
   message(`Saved ${success} draft projects.${failed.length?' Please review errors.':''}`,!!failed.length);
   renderProjects();
   if(failed.length)alert(`Imported ${success} project(s); some need retry:\n${failed.slice(0,10).join('\n')}`);
  };
 }
}

async function optimizeImage(file){if(file.size>20*1024*1024)throw new Error('Please choose an image smaller than 20 MB');
 const blobURL=URL.createObjectURL(file);const img=new Image();try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Unsupported image format'));img.src=blobURL});
  const crop=(w,h,quality)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{alpha:false});ctx.imageSmoothingQuality='high';
   const ratio=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/ratio,sh=h/ratio;
   ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,0,0,w,h);
   return canvas.toDataURL('image/webp',quality)
  };
  let full='',w=960,h=540,level=.87;
  for(let i=0;i<12;i++){full=crop(w,h,level);if(full.length<116000&&full.startsWith('data:image/webp'))break;if(level>.64)level-=.06;else {w=Math.max(640,Math.round(w*.86/2)*2);h=Math.round(w*9/16);level=.71}}
  if(full.length>175000)throw new Error('The photo is still too large; use a simpler crop or reduce the original resolution.');
  let thumb=crop(240,135,.70);if(thumb.length>15500)thumb=crop(180,102,.55);
  return {full,thumb};
 }finally{URL.revokeObjectURL(blobURL)}}
async function saveProject(e){e.preventDefault();const button=document.getElementById('save-project'),error=document.getElementById('project-error');button.disabled=true;error.textContent='';
 const number=Number(document.getElementById('proj-number').value),id='P'+String(number).padStart(2,'0');
 const categories=[...document.querySelectorAll('input[name="category"]:checked')].map(x=>x.value);
 if(!Number.isInteger(number)||number<1||number>999){error.textContent='Please enter a valid project number.';button.disabled=false;return}
 if(!categories.length){error.textContent='Select at least one subject category.';button.disabled=false;return}
 const old=editing!=='NEW'?projects.find(p=>p.id===editing):null;
 if(projects.some(p=>p.number===number&&p.id!==old?.id)){error.textContent='That project number is already in use.';button.disabled=false;return}
 const lines=(id,max)=>document.getElementById(id).value.split(/\n/).map(t=>t.trim()).filter(Boolean).slice(0,max);
 const students=lines('proj-students',50).map(line=>{const [name,...g]=line.split('|');return {name:(name||'').trim().slice(0,100),grade:g.join('|').trim().slice(0,60)}}).filter(s=>s.name);
 const project={id,number,title:document.getElementById('proj-title').value.trim().slice(0,150),categories,objectives:lines('proj-objectives',15),description:document.getElementById('proj-description').value.trim().slice(0,1800),students,published:document.getElementById('proj-published').checked,sample:false,thumbnail:upload?.thumb||old?.thumbnail||'',image:(!LIVE&&!upload&&old?.image)||'',...Object.fromEntries(['sourceExcelRow','sourceStatus','sourceRequirements','sourceNotes','sourceStudentsRaw','sourceStudentCount','importedFromSpreadsheet'].filter(k=>old&&old[k]!==undefined).map(k=>[k,old[k]]))};
 try{
  if(!project.title)throw new Error('Project title is required.');
  if(old&&old.id!==id&&LIVE)throw new Error('Change the project number by creating a new project, then deleting the original.');
  if(upload)await db.saveImage(id,upload.full);
  await db.saveProject(project);
  if(old&&old.id!==id)await db.deleteProject(old.id);
  await Promise.resolve();projects=await db.getProjects();editing=project.id;upload=null;message(`Project #${number} saved.`);renderProjects();
 }catch(err){error.textContent=err.message||String(err);message('Could not save project.',true)}finally{button.disabled=false}
}
async function removeProject(p){if(!confirm('Delete Project #'+p.number+' and its picture? Existing ratings will remain in historical exports.'))return;try{await db.deleteProject(p.id);projects=await db.getProjects();editing=null;upload=null;message('Project deleted.');renderProjects()}catch(e){message(e.message,true)}}
function qEditor(q,i){return `<div class="admin-q" data-idx="${i}"><div class="q-header"><h3>Question ${i+1}</h3><div class="admin-row"><button type="button" class="admin-btn" data-move="up" data-index="${i}" aria-label="Move question up">↑</button><button type="button" class="admin-btn" data-move="down" data-index="${i}" aria-label="Move question down">↓</button><button type="button" class="admin-btn danger" data-remove="${i}">✕</button></div></div><label class="admin-label">Question title *</label><input class="admin-input q-title" value="${esc(q.title)}" maxlength="180"><label class="admin-label">Answer type</label><select class="admin-select q-type">${Object.entries(questionTypes).map(([key,label])=>`<option value="${key}" ${q.type===key?'selected':''}>${label}</option>`).join('')}</select><label class="admin-label">Options (one per line, for choice questions)</label><textarea class="admin-area q-options" placeholder="Option 1\nOption 2">${esc((q.options||[]).join('\n'))}</textarea><label class="admin-label"><input class="q-required" type="checkbox" ${q.required?'checked':''} style="accent-color:#ba7aff"> Required question</label></div>`}
function readQuestions(){const inputs=[...document.querySelectorAll('.admin-q')];return inputs.map((el,i)=>({id:survey[i].id,title:el.querySelector('.q-title').value.trim(),type:el.querySelector('.q-type').value,required:el.querySelector('.q-required').checked,options:el.querySelector('.q-options').value.split(/\n/).map(s=>s.trim()).filter(Boolean).slice(0,15)}))}
function renderSurvey(){layout(`<section class="admin-panel"><h2>Visitor survey builder</h2><p class="admin-muted">Edit, add, delete and reorder questions. Set any question as required. Visitors will see changes after refreshing the app; older responses remain in exports.</p><div id="question-stack">${survey.map(qEditor).join('')}</div><div class="admin-row"><button id="add-question" class="admin-btn">+ Add question</button><button id="save-survey" class="admin-btn main">Save survey</button></div><p id="survey-error" class="admin-hint" role="status"></p></section>`);
 document.getElementById('add-question').onclick=()=>{survey=readQuestions();survey.push({id:'q_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),title:'',type:'short',required:false,options:[]});renderSurvey()};
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{survey=readQuestions();survey.splice(Number(b.dataset.remove),1);renderSurvey()});
 document.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{survey=readQuestions();const idx=Number(b.dataset.index),to=idx+(b.dataset.move==='up'?-1:1);if(to<0||to>=survey.length)return;[survey[idx],survey[to]]=[survey[to],survey[idx]];renderSurvey()});
 document.getElementById('save-survey').onclick=async()=>{survey=readQuestions();const error=document.getElementById('survey-error');if(survey.some(x=>!x.title)){error.textContent='Every question must have a title.';return}if(survey.some(x=>['select','multi'].includes(x.type)&&x.options.length<2)){error.textContent='Choice questions require at least two options.';return}
 try{await db.saveSurveyQuestions(survey);message('Survey questions saved.');renderSurvey()}catch(e){error.textContent=e.message;message('Could not save survey.',true)}};
}
function readSupervisorCriteria(){return [...document.querySelectorAll('.staff-criterion-editor')].map(el=>({id:el.dataset.id,label:el.querySelector('.staff-criterion-title').value.trim()}))}
function renderSupervisorAdmin(){
 layout(`<section class="admin-panel"><h2>Supervisor access</h2><p class="admin-muted">Staff members use one shared passcode for this branch, but each phone or browser keeps its own Firebase rating identity. Admin email/password remains separate.</p><div class="admin-note" style="margin-bottom:15px">${supervisorAccessSet?'Supervisor access configured. Password changes invalidate previous staff sessions until staff sign in again.':'Supervisor access is not configured yet. Set a passcode before staff can log in.'}</div><form id="staff-password-form" autocomplete="off"><label class="admin-label" for="shared-staff-pass">${supervisorAccessSet?'Change shared supervisor passcode':'Create shared supervisor passcode'}</label><input id="shared-staff-pass" class="admin-input" type="password" autocomplete="new-password" minlength="4" maxlength="4" inputmode="numeric" pattern="[0-9]{4}" placeholder="Enter 4-digit PIN" required><label class="admin-label" for="shared-staff-confirm">Confirm passcode</label><input id="shared-staff-confirm" class="admin-input" type="password" autocomplete="new-password" minlength="4" maxlength="4" inputmode="numeric" pattern="[0-9]{4}" required><div class="admin-row" style="margin-top:11px"><button type="submit" class="admin-btn main">${supervisorAccessSet?'Change passcode':'Enable supervisor login'}</button><small>Store the passcode safely and share it only with authorized staff. It will not be shown again.</small></div><p id="staff-pass-feedback" class="admin-hint" role="status"></p></form></section><section class="admin-panel"><h2>Supervisor rating categories</h2><p class="admin-muted">Add, rename, delete or reorder categories (1–10). Every category uses 1–5 stars. Save them before staff start rating. Existing assessments retain their original labels and scores if you change the categories later.</p><div id="staff-criteria-list">${supervisorCriteria.map((c,i)=>`<div class="admin-q staff-criterion-editor" data-id="${esc(c.id)}"><div class="q-header"><h3>Category ${i+1}</h3><div class="admin-row"><button class="admin-btn" type="button" data-staff-move="up" data-i="${i}" aria-label="Move up">↑</button><button class="admin-btn" type="button" data-staff-move="down" data-i="${i}" aria-label="Move down">↓</button><button class="admin-btn danger" type="button" data-staff-remove="${i}" aria-label="Remove category">✕</button></div></div><input class="admin-input staff-criterion-title" maxlength="80" aria-label="Category name" value="${esc(c.label)}"></div>`).join('')}</div><div class="admin-row" style="margin-top:13px"><button class="admin-btn" id="add-staff-category" type="button">+ Add category</button><button class="admin-btn main" id="save-staff-categories" type="button">Save rating categories</button></div><p id="staff-category-feedback" class="admin-hint" role="status"></p></section>`);
 document.getElementById('staff-password-form').onsubmit=async e=>{e.preventDefault();const p=document.getElementById('shared-staff-pass').value,confirmPass=document.getElementById('shared-staff-confirm').value,msg=document.getElementById('staff-pass-feedback');if(!/^[0-9]{4}$/.test(p)){msg.textContent='Use exactly 4 digits.';return}if(p!==confirmPass){msg.textContent='Passwords do not match.';return}
  try{await db.saveSupervisorPassword(p);supervisorAccessSet=true;document.getElementById('shared-staff-pass').value='';document.getElementById('shared-staff-confirm').value='';msg.textContent='Shared passcode saved securely for '+C.branchId.toUpperCase()+'.';message('Supervisor passcode updated.');}catch(ex){msg.textContent=ex.message;message('Could not save supervisor passcode.',true)}
 };
 document.querySelectorAll('[data-staff-remove]').forEach(x=>x.onclick=()=>{supervisorCriteria=readSupervisorCriteria();supervisorCriteria.splice(Number(x.dataset.staffRemove),1);renderSupervisorAdmin()});
 document.querySelectorAll('[data-staff-move]').forEach(x=>x.onclick=()=>{supervisorCriteria=readSupervisorCriteria();const i=Number(x.dataset.i),n=i+(x.dataset.staffMove==='up'?-1:1);if(n<0||n>=supervisorCriteria.length)return;[supervisorCriteria[i],supervisorCriteria[n]]=[supervisorCriteria[n],supervisorCriteria[i]];renderSupervisorAdmin()});
 document.getElementById('add-staff-category').onclick=()=>{supervisorCriteria=readSupervisorCriteria();if(supervisorCriteria.length>=10){message('Maximum 10 categories.',true);return}const token='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);supervisorCriteria.push({id:token,label:''});renderSupervisorAdmin();document.querySelectorAll('.staff-criterion-title')[supervisorCriteria.length-1]?.focus()};
 document.getElementById('save-staff-categories').onclick=async()=>{const items=readSupervisorCriteria(),msg=document.getElementById('staff-category-feedback');if(!items.length||items.length>10||items.some(x=>!x.label||x.label.length>80)){msg.textContent='Enter 1 to 10 nonempty category names (maximum 80 characters each).';return}if(new Set(items.map(x=>x.label.toLowerCase())).size!==items.length){msg.textContent='Each category must have a unique name.';return}
  try{supervisorCriteria=await db.saveSupervisorCriteria(items);msg.textContent='Supervisor rating categories saved.';message('Supervisor categories updated.')}catch(ex){msg.textContent=ex.message;message('Could not save categories.',true)}
 };
}
function supervisorSummaries(){const m=new Map();for(const r of supervisorRatings){if(!m.has(r.projectId))m.set(r.projectId,[]);m.get(r.projectId).push(r)}return projects.map(p=>{const a=m.get(p.id)||[],all=a.flatMap(x=>x.stars||[]);const avg=all.length?(all.reduce((sum,n)=>sum+Number(n),0)/all.length).toFixed(2):'—';return {number:p.number,title:p.title,count:a.length,average:avg}}).filter(x=>x.count).sort((a,b)=>b.count-a.count||Number(b.average)-Number(a.average))}
function exportSupervisorRatings(){csvDownload(`fair_${C.branchId}_supervisor_assessments.csv`,supervisorRatings.map(r=>{const row={date:safeDate(r.createdAt),supervisorName:r.supervisorName||'',projectNumber:r.projectNumber||'',projectId:r.projectId||'',projectTitle:r.projectTitle||''};(r.criteriaLabels||[]).forEach((label,i)=>{row[label]=Number((r.stars||[])[i]||0)});const scores=r.stars||[];row.average=scores.length?(scores.reduce((a,b)=>a+Number(b),0)/scores.length).toFixed(2):'';return row}))}
function supervisorDataHtml(){const score=supervisorSummaries();return `<section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Supervisor assessment results</h2><button class="admin-btn main" id="export-supervisor">↓ Export supervisor CSV</button></div><p class="admin-muted">These assessments are independent from visitor votes. Each supervisor rates a counter once across the configured categories.</p><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Project</th><th>Supervisor assessments</th><th>Overall category average ★</th></tr></thead><tbody>${score.map(p=>`<tr><td>#${p.number} ${esc(p.title)}</td><td>${p.count}</td><td>${p.average}</td></tr>`).join('')||'<tr><td colspan="3">No supervisor assessments received yet.</td></tr>'}</tbody></table></div></section>`}
function exportRatings(){csvDownload(`fair_${C.branchId}_ratings.csv`,ratings.map(r=>({date:safeDate(r.createdAt),visitorId:r.visitorCode||'',visitorName:r.visitorName||'',projectNumber:r.projectNumber||'',projectId:r.projectId,projectTitle:r.projectTitle||'',stars:r.stars}))) }
function exportFeedback(){csvDownload(`fair_${C.branchId}_survey.csv`,feedback.map(r=>{const ans=r.answers||{};let o={date:safeDate(r.submittedAt||r.createdAt),visitorId:r.visitorCode||'',visitorName:r.visitorName||''};for(const q of survey)o[q.title]=Array.isArray(ans[q.id])?ans[q.id].join('; '):(ans[q.id]??'');for(const [k,v] of Object.entries(ans))if(!survey.some(q=>q.id===k))o['Previous question '+k]=Array.isArray(v)?v.join('; '):v;return o}))}
const SUBMISSION_TYPES={ratings:'Visitor project ratings',feedback:'Visitor surveys',supervisorRatings:'Supervisor assessments'};
const SUBMISSION_PAGE_SIZE=50;
function submissionId(kind,r){if(LIVE)return typeof r.id==='string'?r.id:'';return kind==='feedback'?String(r.visitorCode||''):JSON.stringify([kind==='ratings'?r.visitorCode:r.supervisorUid,r.projectId])}
function submissionRows(kind){
 const raw=kind==='ratings'?ratings:kind==='feedback'?feedback:supervisorRatings;
 return raw.map(r=>{
  const id=submissionId(kind,r),name=kind==='supervisorRatings'?r.supervisorName:r.visitorName;
  const code=kind==='supervisorRatings'?(r.supervisorUid?'SUP-'+String(r.supervisorUid).slice(0,8).toUpperCase():''):r.visitorCode;
  const target=kind==='feedback'?'Fair feedback':['#'+(r.projectNumber??'?'),r.projectTitle||r.projectId||''].join(' ');
  const details=kind==='feedback'?Object.entries(r.answers||{}).map(([k,v])=>[(survey.find(q=>q.id===k)?.title||k),Array.isArray(v)?v.join('; '):String(v??'')]):
   kind==='supervisorRatings'?(r.criteriaLabels||[]).map((label,i)=>[label,(r.stars||[])[i]+' ★']):[['Rating',String(r.stars??'')+' ★']];
  const date=safeDate(r.submittedAt||r.createdAt);
  const result=kind==='feedback'?'Completed':kind==='supervisorRatings'?((r.stars||[]).length?((r.stars||[]).reduce((a,b)=>a+Number(b),0)/r.stars.length).toFixed(2)+' ★':'—'):String(r.stars??'')+' ★';
  return {kind,id,name:name||'Unnamed',code:code||'',target,date,result,details};
 }).filter(r=>r.id).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
function submissionFiltered(){const q=submissionSearch.toLowerCase().trim();return submissionRows(submissionKind).filter(r=>[r.name,r.code,r.target,r.date,r.id,r.result].join(' ').toLowerCase().includes(q))}
function submissionManagerHtml(){
 const counts=Object.fromEntries(Object.keys(SUBMISSION_TYPES).map(k=>[k,submissionRows(k).length]));
 return `<section class="admin-panel" id="submission-manager"><h2>Manage submissions</h2><p class="admin-muted">Delete selected visitor ratings, visitor surveys or supervisor assessments. Deleting a submission permanently removes its score or feedback. The same person can submit again after refreshing. Export CSVs before deleting if you need a backup.</p>
 <div class="admin-row" role="group" aria-label="Submission type">${Object.entries(SUBMISSION_TYPES).map(([k,label])=>`<button type="button" class="admin-btn ${submissionKind===k?'main':''}" data-sub-kind="${k}" aria-pressed="${submissionKind===k}" ${submissionBusy?'disabled':''}>${label} (${counts[k]})</button>`).join('')}</div>
 <label class="admin-label" for="submission-search">Search name, ID or counter</label><input class="admin-input" id="submission-search" value="${esc(submissionSearch)}" placeholder="Search submissions" ${submissionBusy?'disabled':''}>
 <div id="submission-results"></div>
 <p id="submission-notice" class="admin-bulk-status" role="status">${esc(submissionNotice)}</p>
 <div class="admin-note" style="margin-top:16px"><strong>Pre-fair cleanup · ${esc(C.branchId.toUpperCase())} only</strong><p>Delete all visitor ratings, visitor surveys and supervisor assessments in this branch. Projects, pictures, question settings, staff PINs, and visitor IDs are retained. Use before the fair starts, when nobody is submitting.</p><button class="admin-btn danger" id="delete-all-submissions" type="button" ${submissionBusy||!Object.values(counts).some(Boolean)?'disabled':''}>Delete all submissions (${Object.values(counts).reduce((a,b)=>a+b,0)})</button></div></section>`;
}
function renderSubmissionRows(){
 const el=document.getElementById('submission-results');if(!el)return;
 const all=submissionRows(submissionKind),valid=new Set(all.map(r=>r.id));
 for(const id of submissionSelected)if(!valid.has(id))submissionSelected.delete(id);
 const filtered=submissionFiltered(),pages=Math.max(1,Math.ceil(filtered.length/SUBMISSION_PAGE_SIZE));submissionPage=Math.min(submissionPage,pages-1);
 const listed=filtered.slice(submissionPage*SUBMISSION_PAGE_SIZE,(submissionPage+1)*SUBMISSION_PAGE_SIZE);
 el.innerHTML=`<div class="admin-bulk-toolbar"><button type="button" class="admin-btn subtle" id="submission-select" ${submissionBusy||!filtered.length?'disabled':''}>Select all matching (${filtered.length})</button><button type="button" class="admin-btn subtle" id="submission-clear" ${submissionBusy||!submissionSelected.size?'disabled':''}>Clear selection</button><button type="button" class="admin-btn danger" id="submission-delete" ${submissionBusy||!submissionSelected.size?'disabled':''}>Delete selected (${submissionSelected.size})</button></div><p class="admin-muted">${submissionSelected.size} selected (including any hidden by search) · ${filtered.length} matching · ${all.length} total</p><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Select</th><th>Participant / ID</th><th>Counter / survey</th><th>Result</th><th>Date</th></tr></thead><tbody>${listed.map((r,i)=>`<tr><td><input type="checkbox" style="accent-color:#a36bff;width:17px;height:17px" data-sub-row="${i}" aria-label="Select ${esc(r.name)} ${esc(r.target)}" ${submissionSelected.has(r.id)?'checked':''} ${submissionBusy?'disabled':''}></td><td>${esc(r.name)}<br><small>${esc(r.code)}</small></td><td>${esc(r.target)}</td><td><details><summary>${esc(r.result)}</summary>${r.details.map(([k,v])=>`<div><b>${esc(k)}</b>: ${esc(v)}</div>`).join('')}</details></td><td>${esc(r.date?new Date(r.date).toLocaleString(): '—')}</td></tr>`).join('')||'<tr><td colspan="5">No matching submissions.</td></tr>'}</tbody></table></div><div class="admin-row" style="margin-top:10px"><button class="admin-btn" id="submission-prev" ${submissionBusy||submissionPage===0?'disabled':''}>Previous</button><small>Page ${submissionPage+1} of ${pages}</small><button class="admin-btn" id="submission-next" ${submissionBusy||submissionPage+1>=pages?'disabled':''}>Next</button></div>`;
 el.querySelectorAll('[data-sub-row]').forEach(c=>c.onchange=()=>{const id=listed[Number(c.dataset.subRow)].id;c.checked?submissionSelected.add(id):submissionSelected.delete(id);renderSubmissionRows()});
 document.getElementById('submission-select').onclick=()=>{for(const r of filtered)submissionSelected.add(r.id);renderSubmissionRows()};
 document.getElementById('submission-clear').onclick=()=>{submissionSelected.clear();renderSubmissionRows()};
 document.getElementById('submission-prev').onclick=()=>{submissionPage--;renderSubmissionRows()};
 document.getElementById('submission-next').onclick=()=>{submissionPage++;renderSubmissionRows()};
 document.getElementById('submission-delete').onclick=()=>deleteSubmissionSelection(false);
}
function attachSubmissionManager(){
 document.querySelectorAll('[data-sub-kind]').forEach(b=>b.onclick=()=>{if(submissionBusy)return;submissionKind=b.dataset.subKind;submissionSelected.clear();submissionSearch='';submissionPage=0;renderData()});
 document.getElementById('submission-search').oninput=e=>{submissionSearch=e.target.value;submissionPage=0;renderSubmissionRows()};
 document.getElementById('delete-all-submissions').onclick=()=>deleteSubmissionSelection(true);
 renderSubmissionRows();
}
async function deleteSubmissionSelection(all){
 if(submissionBusy||!authenticated)return;
 submissionBusy=true;submissionNotice='Checking submissions…';renderData();
 try{
  // Use a fresh read before deleting all; the confirmed snapshot is the only target.
  if(all)await refresh();
  const entries=all?Object.keys(SUBMISSION_TYPES).flatMap(submissionRows):submissionRows(submissionKind).filter(r=>submissionSelected.has(r.id));
  if(!entries.length){submissionNotice='No submissions selected.';return}
  const branch=C.branchId.toUpperCase();
  if(all){
   const counts=Object.keys(SUBMISSION_TYPES).map(k=>SUBMISSION_TYPES[k]+': '+entries.filter(r=>r.kind===k).length).join('\n');
   const phrase='DELETE '+branch;
   if(prompt('Permanently delete ALL '+entries.length+' submissions for '+branch+'?\n'+counts+'\n\nExport backups first if needed. Projects and settings are not affected.\nType '+phrase+' to confirm.')!==phrase){submissionNotice='Delete all cancelled.';return}
  }else if(!confirm('Permanently delete '+entries.length+' selected '+SUBMISSION_TYPES[submissionKind].toLowerCase()+' in '+branch+'? This cannot be undone.')){submissionNotice='Deletion cancelled.';return}
  const n=await db.deleteSubmissions(entries.map(({kind,id})=>({kind,id})),(done,total)=>{submissionNotice='Deleting '+done+' of '+total+'…';const notice=document.getElementById('submission-notice');if(notice)notice.textContent=submissionNotice});
  submissionSelected.clear();submissionPage=0;submissionNotice='Deletion complete: '+n+' submission(s) processed.';
  await refresh();message(submissionNotice);
 }catch(err){submissionNotice='Deletion stopped: '+(err.message||err)+'. Refresh and check remaining records before retrying.';message(submissionNotice,true);try{await refresh()}catch{}}
 finally{submissionBusy=false;if(tab==='data')renderData();else render()}
}

function renderData(){const focus=document.activeElement?.id==='submission-search';const cursor=focus?document.activeElement.selectionStart:null;const score=summaries();layout(`<section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Ratings and feedback</h2><button class="admin-btn" id="reload-data">↻ Refresh</button></div>${metrics()}<p class="admin-muted">${LIVE?'Live Firestore listener is enabled when signed in.': 'Demo data comes from this browser only. Resetting a visitor session does not delete the analytics log.'}</p><div class="admin-row"><button class="admin-btn main" id="export-ratings">↓ Export all ratings CSV</button><button class="admin-btn main" id="export-feedback">↓ Export survey CSV</button><button class="admin-btn" id="export-summary">↓ Project summary CSV</button></div><div class="admin-table-wrap" style="margin-top:15px"><table class="admin-table"><thead><tr><th>Project</th><th>Rating count</th><th>Average ★</th></tr></thead><tbody>${score.map(p=>`<tr><td>#${p.number} ${esc(p.title)}</td><td>${p.count}</td><td>${p.average}</td></tr>`).join('')||'<tr><td colspan="3">No ratings have been submitted yet.</td></tr>'}</tbody></table></div></section>${supervisorDataHtml()}${submissionManagerHtml()}`);
 document.getElementById('reload-data').disabled=submissionBusy;document.getElementById('reload-data').onclick=async()=>{if(submissionBusy)return;await refresh();message('Data refreshed');renderData()};
 document.getElementById('export-ratings').onclick=exportRatings;document.getElementById('export-feedback').onclick=exportFeedback;document.getElementById('export-supervisor').onclick=exportSupervisorRatings;
 document.getElementById('export-summary').onclick=()=>csvDownload(`fair_${C.branchId}_project_summary.csv`,score);
 attachSubmissionManager();if(focus&&!submissionBusy){const el=document.getElementById('submission-search');el?.focus({preventScroll:true});if(cursor!==null)el?.setSelectionRange(cursor,cursor)}
}
let eventRequest=0,eventSaving=false;
async function renderEventControl(){
 const token=++eventRequest;
 layout('<section class="admin-panel"><h2>Event status · '+esc(C.branchId.toUpperCase())+'</h2><p id="event-admin-loading">Checking current status…</p></section>');
 try{
  const raw=await db.getEventStatus();if(token!==eventRequest||tab!=='event')return;
  const status=FAIR_EVENT.normalize(raw);
  document.getElementById('admin-content').innerHTML=`<section class="admin-panel"><div class="admin-row" style="justify-content:space-between"><h2>Event status · ${esc(C.branchId.toUpperCase())}</h2><strong class="${status.live?'admin-live':'admin-preview'}">${status.ended?'✓ EVENT OVER':status.live?'● LIVE':'○ NOT LIVE'}</strong></div><p class="admin-muted">Public visitors see a waiting screen until you manually open the fair. Authorized supervisors may sign in and test assessments before opening. The countdown alone never opens the event. End Event closes visitor and supervisor submissions; admin access and existing records remain.</p><label class="admin-label" for="event-start">Scheduled start (Myanmar time, UTC+06:30)</label><input id="event-start" type="datetime-local" class="admin-input" value="${FAIR_EVENT.inputValue(status.startAt)}"><p class="admin-hint">${status.startAt===null?'Start time not confirmed. Set a date and time to enable the countdown.':esc(FAIR_EVENT.format(status.startAt))+' Myanmar time'}</p><div class="admin-row" style="margin-top:16px"><button id="event-save" class="admin-btn" type="button" ${status.ended?'disabled':''}>Save countdown</button><button id="event-toggle" class="admin-btn ${status.live?'danger':'main'}" type="button">${status.ended?'Reopen fair':status.live?'Pause fair':'Go Live'}</button>${status.ended?'':'<button id="event-end" class="admin-btn danger" type="button">✓ End Event</button>'}<button id="event-refresh" class="admin-btn" type="button">↻ Refresh status</button></div><p class="admin-hint" id="event-result" role="status"></p><p class="admin-note">Go Live opens only this branch. Pause fair returns the public to the countdown while supervisor testing remains available. End Event shows a thank-you screen and stops all new submissions. You can reopen if necessary. Save the schedule first; it is independent of the live switch.</p></section>`;
  const save=async(action)=>{
   if(eventSaving||!authenticated)return;
   let next;
   try{
    const value=document.getElementById('event-start').value;
    next={live:action==='end'?false:action==='toggle'?!status.live:status.live,ended:action==='end'?true:action==='toggle'?false:status.ended,startAt:action==='schedule'?(value?FAIR_EVENT.parseInput(value):null):status.startAt};
    if(action==='end'&&!confirm('End the '+C.branchId.toUpperCase()+' fair? All new visitor and supervisor submissions will stop. Existing records will be retained.'))return;
    if(action==='toggle'&&!confirm((status.ended?'Reopen':next.live?'Open':'Pause')+' the '+C.branchId.toUpperCase()+' fair for public visitors now?'))return;
   }catch(err){message(err.message,true);return}
   eventSaving=true;
   const buttons=[...document.querySelectorAll('#event-save,#event-toggle,#event-end,#event-refresh')];buttons.forEach(b=>b.disabled=true);
   try{await db.saveEventStatus(next);message(action==='end'?'Event over. All submissions closed.':action==='toggle'?(next.live?'Fair is now live.':'Fair is paused.'):'Countdown saved.');if(tab==='event')await renderEventControl()}
   catch(err){message('Could not save event status: '+err.message,true);const result=document.getElementById('event-result');if(result)result.textContent=err.message;buttons.forEach(b=>b.disabled=false)}
   finally{eventSaving=false}
  };
  document.getElementById('event-save').onclick=()=>save('schedule');
  document.getElementById('event-toggle').onclick=()=>save('toggle');
  const end=document.getElementById('event-end');if(end)end.onclick=()=>save('end');
  document.getElementById('event-refresh').onclick=renderEventControl;
 }catch(err){if(token===eventRequest&&tab==='event'){const node=document.getElementById('event-admin-loading');if(node)node.textContent='Could not read event status: '+err.message;message('Could not load event opening status.',true)}}
}
function render(){if(!authenticated){renderLogin();return}if(tab==='event')renderEventControl();else if(tab==='projects')renderProjects();else if(tab==='survey')renderSurvey();else if(tab==='supervisor')renderSupervisorAdmin();else if(tab==='data')renderData();else renderOverview()}
function renderLogin(){root.innerHTML=`<div class="admin-login admin-panel"><span class="admin-sub">AUTHORIZED ACCESS</span><h1>Fair <span class="gradient-text">Administration</span></h1><p class="admin-muted">Sign in with your Firebase admin email and password. The database also checks a secure administrator role before allowing changes.</p><form id="login-form"><label class="admin-label">Admin email</label><input class="admin-input" id="admin-email" type="email" required autocomplete="username"><label class="admin-label">Password</label><input class="admin-input" id="admin-password" type="password" required autocomplete="current-password"><button class="admin-btn main" style="margin-top:20px" type="submit">Sign in</button><p role="status" id="login-error" class="admin-hint"></p></form><button class="admin-btn" id="back-visitor" style="margin-top:12px">← Visitor app</button></div>`;
 document.getElementById('back-visitor').onclick=()=>goVisitor();
 document.getElementById('login-form').onsubmit=async e=>{e.preventDefault();const msg=document.getElementById('login-error');msg.textContent='Signing in…';try{await db.login(document.getElementById('admin-email').value,document.getElementById('admin-password').value);authenticated=true;await startDashboard()}catch(err){msg.textContent=err.message||'Sign-in failed.'}};
}
async function startDashboard(){await refresh();if(LIVE){unwatch=await db.watchAnalytics(next=>{ratings=next;if(tab==='overview'||tab==='data')render()},next=>{feedback=next;if(tab==='overview'||tab==='data')render()},err=>message('Live data error: '+err.message,true),next=>{supervisorRatings=next;if(tab==='overview'||tab==='data')render()})}render()}
window.startFairAdmin=async function(){mount();if(!LIVE){db=window.FAIR_DEMO;authenticated=true;await startDashboard()}else {root.innerHTML='<div class="admin-panel">Connecting securely to Firebase…</div>';try{const mod=await import('./firebase-backend.js?v=20261210-over');db=mod.createFirebaseAdmin(C);await db.verify();authenticated=true;await startDashboard()}catch(e){renderLogin()}}};
})();
