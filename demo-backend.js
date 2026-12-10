/* Local demonstration data layer, NOT a secure login or remote database. */
(function(){
 const c=window.FAIR_CONFIG;
 const base=`fair:demo:v6:${c.eventId}:${c.branchId}`;
 const k={projects:base+':projects',survey:base+':survey',ratings:base+':ratings',feedback:base+':feedback',supervisorRatings:base+':supervisorRatings',supervisorCriteria:base+':supervisorCriteria',supervisorPassword:base+':supervisorPassword'};
 const read=(key,fallback)=>{try{const v=localStorage.getItem(key);return v===null?fallback:JSON.parse(v)}catch{return fallback}};
 const write=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v))}catch(e){throw new Error('Browser storage is full. Try fewer/lower-resolution photos or use local server preview.')}};
 let imageDbPromise;
 const openDb=()=>{if(!('indexedDB' in window))return Promise.resolve(null);if(imageDbPromise)return imageDbPromise;imageDbPromise=new Promise(resolve=>{
   try{const request=indexedDB.open('fair-media-demo-v6',1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('media'))request.result.createObjectStore('media')};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);
   }catch{resolve(null)}
 });return imageDbPromise};
 const mediaPut=async(id,data)=>{const db=await openDb();if(!db){write(base+':media:'+id,data);return}await new Promise((resolve,reject)=>{let t=db.transaction('media','readwrite');t.objectStore('media').put(data,id);t.oncomplete=resolve;t.onerror=()=>reject(t.error)});};
 const mediaGet=async id=>{const db=await openDb();if(!db)return read(base+':media:'+id,null);return new Promise(resolve=>{const tx=db.transaction('media','readonly');const r=tx.objectStore('media').get(id);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>resolve(null)});};
 const mediaDelete=async id=>{const db=await openDb();if(!db){localStorage.removeItem(base+':media:'+id);return}await new Promise(resolve=>{const tx=db.transaction('media','readwrite');tx.objectStore('media').delete(id);tx.oncomplete=resolve;tx.onerror=resolve});};
 const getProjects=()=>read(k.projects,null)??structuredClone(window.FAIR_PROJECTS||[]);
 const getSurvey=()=>read(k.survey,null)??structuredClone(window.FAIR_DEFAULT_SURVEY||[]);
 const api={
  getProjects, getSurveyQuestions:getSurvey,
  getEventStatus:()=>read(base+':eventStatus',null),
  saveEventStatus(status){write(base+':eventStatus',status);return status},
  watchEventStatus(callback){const key=base+':eventStatus';callback(read(key,null));const handler=e=>{if(e.key===key||e.key===null)callback(read(key,null))};window.addEventListener('storage',handler);return ()=>window.removeEventListener('storage',handler)},
  saveProject(project){const list=getProjects();const ix=list.findIndex(p=>p.id===project.id);if(ix>=0)list[ix]=project;else list.push(project);list.sort((a,b)=>a.number-b.number);write(k.projects,list);return project},
  setProjectPublished(id,published){const list=getProjects();const p=list.find(x=>x.id===id);if(!p)throw new Error('Project not found');p.published=!!published;write(k.projects,list);return true},
  updateProjectThumbnail(id,thumbnail){const list=getProjects();const p=list.find(x=>x.id===id);if(!p)throw new Error('Project not found');p.thumbnail=thumbnail;write(k.projects,list);return true},
  async deleteProject(id){const list=getProjects().filter(p=>p.id!==id);write(k.projects,list);await mediaDelete(id)},
  saveSurveyQuestions(q){write(k.survey,q);return q},
  saveImage:mediaPut,getImage:mediaGet,
  recordRating(rec){const list=read(k.ratings,[]);if(list.some(r=>r.visitorCode===rec.visitorCode&&r.projectId===rec.projectId))throw new Error('Project already rated.');list.push({...rec,createdAt:new Date().toISOString()});write(k.ratings,list)},
  recordFeedback(rec){const list=read(k.feedback,[]);if(list.some(r=>r.visitorCode===rec.visitorCode))throw new Error('Feedback already submitted.');list.push({...rec,createdAt:new Date().toISOString()});write(k.feedback,list)},
  getRatings:()=>read(k.ratings,[]),getFeedback:()=>read(k.feedback,[]),
  getSupervisorCriteria:()=>read(k.supervisorCriteria,null)||[
   {id:'overall',label:'Overall Rating'},{id:'creativity',label:'Creativity & Innovation'},
   {id:'teamwork',label:'Team Collaboration'},{id:'presentation',label:'Presentation & Explanation'},
   {id:'knowledge',label:'Project Knowledge'}
  ],
  saveSupervisorCriteria(criteria){write(k.supervisorCriteria,criteria);return criteria},
  getSupervisorAccessStatus:()=>Boolean(read(k.supervisorPassword,'')),
  saveSupervisorPassword(p){if(typeof p!=='string'||!/^[0-9]{4}$/.test(p))throw new Error('Use exactly 4 digits.');write(k.supervisorPassword,p)},
  loginSupervisor(name,pass){if(typeof pass!=='string'||!/^[0-9]{4}$/.test(pass))throw new Error('Enter exactly 4 digits.');if(pass!==(read(k.supervisorPassword,'')||'1234'))throw new Error('Incorrect supervisor passcode.');
   let uid=read(base+':supervisorUid','');if(!uid){uid='demo_'+Math.random().toString(36).slice(2);write(base+':supervisorUid',uid)}
   return {uid,name,code:'SUP-DEMO'};
  },
  getSupervisorRatings(){const uid=read(base+':supervisorUid','');return Object.fromEntries(read(k.supervisorRatings,[]).filter(x=>x.supervisorUid===uid).map(x=>[x.projectId,x]))},
  logoutSupervisor(){return true},
  submitSupervisorRating(project,criteria,stars,supervisor){const data=read(k.supervisorRatings,[]);
   if(data.some(x=>x.supervisorUid===supervisor.uid&&x.projectId===project.id))throw new Error('Already rated once.');
   data.push({supervisorUid:supervisor.uid,supervisorName:supervisor.name,projectId:project.id,projectNumber:project.number,projectTitle:project.title,criteriaIds:criteria.map(x=>x.id),criteriaLabels:criteria.map(x=>x.label),stars,createdAt:new Date().toISOString()});
   write(k.supervisorRatings,data);
  },
  getAllSupervisorRatings:()=>read(k.supervisorRatings,[]),
  deleteSubmissions(entries,progress=()=>{}){
   const allowed=new Set(['ratings','feedback','supervisorRatings']);
   if(!Array.isArray(entries)||entries.some(e=>!allowed.has(e.kind)||typeof e.id!=='string'||!e.id))throw new Error('Invalid submission selection.');
   const identity=(kind,r)=>kind==='feedback'?String(r.visitorCode):JSON.stringify([kind==='ratings'?r.visitorCode:r.supervisorUid,r.projectId]);
   let removed=0;
   const visitKey='fair:v1:'+c.eventId+':'+c.branchId;const saved=read(visitKey,null);
   for(const kind of allowed){
    const ids=new Set(entries.filter(e=>e.kind===kind).map(e=>e.id));
    if(!ids.size)continue;
    const before=read(k[kind],[]),after=before.filter(r=>!ids.has(identity(kind,r)));
    write(k[kind],after);
    if(saved?.visitor?.code){
     for(const row of before.filter(r=>ids.has(identity(kind,r))&&r.visitorCode===saved.visitor.code)){
      if(kind==='ratings'&&saved.ratings)delete saved.ratings[row.projectId];
      if(kind==='feedback')saved.survey=null;
     }
     write(visitKey,saved);
    }
    removed+=before.length-after.length;progress(removed,entries.length);
   }
   return removed;
  },
  clearAnalytics(){write(k.ratings,[]);write(k.feedback,[]);write(k.supervisorRatings,[])},
  exportSnapshot(){return {projects:getProjects(),survey:getSurvey(),ratings:api.getRatings(),feedback:api.getFeedback()}}
 };
 window.FAIR_DEMO=api;
})();
