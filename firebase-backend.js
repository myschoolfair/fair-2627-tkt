/**
 * Live Firebase Firestore backend. Firebase SDK version pinned to 13.4.0 (Nov 2026).
 * Requires Firebase Auth anonymous + email/password, Firestore, deployed firestore.rules.
 * No Firebase Storage bucket or Cloud Functions required.
 */
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,signInAnonymously,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore,collection,doc,getDoc,getDocFromServer,getDocs,query,where,setDoc,updateDoc,deleteDoc,onSnapshot,serverTimestamp,writeBatch} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

function context(config){
 const f=config.firebase?.config;
 if(!config.firebase?.enabled || !f?.apiKey || !f?.projectId || !f?.appId)throw new Error('Fill config.js before enabling Firebase.');
 const app=getApps().length?getApp():initializeApp(f);
 const auth=getAuth(app),db=getFirestore(app);
 const prefix=['events',config.eventId,'branches',config.branchId];
 const ref=(collectionName,id)=>doc(db,...prefix,collectionName,id);
 const coll=name=>collection(db,...prefix,name);
 return {auth,db,ref,coll};
}
const mapDocs=snapshot=>snapshot.docs.map(d=>({...d.data(),id:d.id}));
const safeText=(value,max=200)=>String(value||'').trim().slice(0,max);
export const DEFAULT_SUPERVISOR_CRITERIA = [
 {id:'overall',label:'Overall Rating'},
 {id:'creativity',label:'Creativity & Innovation'},
 {id:'teamwork',label:'Team Collaboration'},
 {id:'presentation',label:'Presentation & Explanation'},
 {id:'knowledge',label:'Project Knowledge'}
];
function normalizeCriteria(source){
 const rows=Array.isArray(source)?source:DEFAULT_SUPERVISOR_CRITERIA;
 return rows.slice(0,10).filter(x=>x&&typeof x.id==='string'&&typeof x.label==='string').map(x=>({id:x.id.slice(0,60),label:x.label.trim().slice(0,80)}));
}
async function accessHash(config,password){
 if(!window.crypto?.subtle)throw new Error('Secure browser context required for supervisor sign-in.');
 const text=`fair-supervisor:${config.eventId}:${config.branchId}:${password}`;
 const bytes=new TextEncoder().encode(text);
 const result=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(result)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function ready(auth){await auth.authStateReady();}

export function createFirebaseAdapter(config){
 const {auth,ref,coll}=context(config);
 let user=null;
 async function visitorUser(){
  if(user?.isAnonymous)return user;
  await ready(auth);
  if(auth.currentUser && !auth.currentUser.isAnonymous)await signOut(auth);
  const current=auth.currentUser || (await signInAnonymously(auth)).user;
  user=current;return current;
 }
 return {
  async watchEventStatus(callback,error){
   await visitorUser();
   return onSnapshot(ref('settings','eventStatus'),{includeMetadataChanges:true},snap=>{
    if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){error(new Error('Waiting for confirmed event status.'));return}
    callback(snap.exists()?snap.data():null);
   },error);
  },
  async ensureVisitor(name){
   const u=await visitorUser();const refUser=ref('visitors',u.uid);
   const existing=await getDoc(refUser);if(existing.exists())return existing.data();
   const code=`VIS-${u.uid.slice(0,8).toUpperCase()}`;
   const v={uid:u.uid,name:safeText(name,70),code,createdAt:serverTimestamp()};
   await setDoc(refUser,v);
   return {uid:u.uid,name:v.name,code};
  },
  async getPublishedProjects(){await visitorUser();const s=await getDocs(query(coll('projects'),where('published','==',true)));return mapDocs(s).sort((a,b)=>a.number-b.number)},
  async getSurveyQuestions(){await visitorUser();const s=await getDoc(ref('settings','survey'));return s.exists()&&Array.isArray(s.data().questions)?s.data().questions:window.FAIR_DEFAULT_SURVEY},
  async getRatings(){const u=await visitorUser();const s=await getDocs(query(coll('ratings'),where('visitorUid','==',u.uid)));return Object.fromEntries(s.docs.map(d=>[d.data().projectId,Number(d.data().stars)]))},
  async submitRating(projectId,stars,visitor,project){const u=await visitorUser();const id=`${u.uid}_${projectId}`;
   await setDoc(ref('ratings',id),{
    visitorUid:u.uid,visitorCode:visitor.code,visitorName:safeText(visitor.name,70),projectId,
    projectNumber:project.number,projectTitle:safeText(project.title,150),stars:Number(stars),createdAt:serverTimestamp()
   });
  },
  async getSurvey(){const u=await visitorUser();const s=await getDoc(ref('feedback',u.uid));return s.exists()?s.data():null},
  async submitSurvey(feedback,visitor){const u=await visitorUser();await setDoc(ref('feedback',u.uid),{
    visitorUid:u.uid,visitorCode:visitor.code,visitorName:safeText(visitor.name,70),answers:feedback.answers,
    submittedAt:serverTimestamp()
   });},
  async getImage(projectId){await visitorUser();const s=await getDoc(ref('media',projectId));return s.exists()?s.data().dataURL||null:null},
  async getSupervisorCriteria(){await visitorUser();const s=await getDoc(ref('settings','supervisorCriteria'));return normalizeCriteria(s.exists()?s.data().criteria:null)},
  async loginSupervisor(name,password){
   name=safeText(name,70);if(!name)throw new Error('Enter your staff name.');
   if(typeof password!=='string'||!/^[0-9]{4}$/.test(password))throw new Error('Enter exactly 4 digits.');
   const u=await visitorUser();const keyHash=await accessHash(config,password);
   // Firestore rules compare this proof against an unreadable admin-only setting.
   await setDoc(ref('supervisorSessions',u.uid),{uid:u.uid,name,keyHash,signedInAt:serverTimestamp()});
   return {uid:u.uid,name,code:'SUP-'+u.uid.slice(0,8).toUpperCase()};
  },
  async logoutSupervisor(){const u=await visitorUser();await deleteDoc(ref('supervisorSessions',u.uid))},
  async getSupervisorRatings(){const u=await visitorUser();const s=await getDocs(query(coll('supervisorRatings'),where('supervisorUid','==',u.uid)));return Object.fromEntries(s.docs.map(d=>[d.data().projectId,d.data()]))},
  async submitSupervisorRating(project,criteria,stars,supervisor){
   const u=await visitorUser();const id=`${u.uid}_${project.id}`;
   if(criteria.length<1||criteria.length>10||stars.length!==criteria.length||stars.some(n=>!Number.isInteger(n)||n<1||n>5))throw new Error('Rate each supervisor category from 1 to 5.');
   await setDoc(ref('supervisorRatings',id),{
    supervisorUid:u.uid,supervisorName:safeText(supervisor.name,70),projectId:project.id,
    projectNumber:project.number,projectTitle:safeText(project.title,150),
    criteriaIds:criteria.map(c=>c.id),criteriaLabels:criteria.map(c=>c.label),stars,
    createdAt:serverTimestamp()
   });
  }
 };
}

export function createFirebaseAdmin(config){
 const {auth,db,ref,coll}=context(config);
 let adminUser=null;
 async function verify(){await ready(auth);const u=auth.currentUser;if(!u||u.isAnonymous)throw new Error('Administrator sign-in required.');
   const permission=await getDoc(doc(db,'admins',u.uid));if(!permission.exists()||permission.data().role!=='admin')throw new Error('This account has no administrator role. Add its UID to the Firestore admins collection from the Firebase Console.');adminUser=u;return u;
 }
 return {
  async login(email,password){await signInWithEmailAndPassword(auth,email,password);try{return await verify()}catch(e){await signOut(auth);throw e}},
  verify,
  async logout(){adminUser=null;await signOut(auth)},
  async getEventStatus(){await verify();const s=await getDocFromServer(ref('settings','eventStatus'));return s.exists()?s.data():null},
  async saveEventStatus(status){await verify();
   if(typeof status.live!=='boolean'||typeof status.ended!=='boolean'||(status.live&&status.ended)||!(status.startAt===null||Number.isSafeInteger(status.startAt)))throw new Error('Invalid event status.');
   await setDoc(ref('settings','eventStatus'),{live:status.live,ended:status.ended,startAt:status.startAt,updatedAt:serverTimestamp()});
   return status;
  },
  async getProjects(){await verify();return mapDocs(await getDocs(coll('projects'))).sort((a,b)=>a.number-b.number)},
  async saveProject(p){await verify();await setDoc(ref('projects',p.id),{...p,updatedAt:serverTimestamp()});return p},
  async setProjectPublished(id,published){await verify();await updateDoc(ref('projects',id),{published:!!published,updatedAt:serverTimestamp()});return true},
  async updateProjectThumbnail(id,thumbnail){await verify();if(typeof thumbnail!=='string'||thumbnail.length>20000)throw new Error('Thumbnail too large.');await updateDoc(ref('projects',id),{thumbnail,updatedAt:serverTimestamp()});return true},
  async deleteProject(id){await verify();await deleteDoc(ref('projects',id));await deleteDoc(ref('media',id))},
  async getSurveyQuestions(){await verify();const snap=await getDoc(ref('settings','survey'));return snap.exists()?snap.data().questions||[]:window.FAIR_DEFAULT_SURVEY},
  async saveSurveyQuestions(questions){await verify();await setDoc(ref('settings','survey'),{questions,updatedAt:serverTimestamp()})},
  async saveImage(id,dataURL){await verify();if(dataURL.length>180000)throw new Error('Image too large for our low-bandwidth target. Compress again.');await setDoc(ref('media',id),{dataURL,updatedAt:serverTimestamp()})},
  async getImage(id){await verify();const docSnap=await getDoc(ref('media',id));return docSnap.exists()?docSnap.data().dataURL||null:null},
  async getRatings(){await verify();return mapDocs(await getDocs(coll('ratings')))},
  async getFeedback(){await verify();return mapDocs(await getDocs(coll('feedback')))},
  async getSupervisorRatings(){await verify();return mapDocs(await getDocs(coll('supervisorRatings')))},
  async deleteSubmissions(entries,progress=()=>{}){
   await verify();
   const allowed=new Set(['ratings','feedback','supervisorRatings']);
   if(!Array.isArray(entries)||entries.some(e=>!allowed.has(e.kind)||typeof e.id!=='string'||!e.id||e.id.includes('/')))throw new Error('Invalid submission selection.');
   const unique=[...new Map(entries.map(e=>[e.kind+':'+e.id,e])).values()];
   let completed=0;
   // Small batches keep security-rule document access within the batch budget.
   for(let i=0;i<unique.length;i+=20){
    const chunk=unique.slice(i,i+20),batch=writeBatch(db);
    for(const e of chunk)batch.delete(ref(e.kind,e.id));
    try{await batch.commit()}catch(err){throw new Error(completed+' of '+unique.length+' selected records processed before deletion stopped. '+err.message)}
    completed+=chunk.length;progress(completed,unique.length);
   }
   return completed;
  },
  async getSupervisorCriteria(){await verify();const s=await getDoc(ref('settings','supervisorCriteria'));return normalizeCriteria(s.exists()?s.data().criteria:null)},
  async saveSupervisorCriteria(criteria){await verify();criteria=normalizeCriteria(criteria);
   if(!criteria.length||criteria.length>10)throw new Error('Choose 1 to 10 assessment criteria.');
   if(new Set(criteria.map(c=>c.id)).size!==criteria.length||criteria.some(c=>!c.label))throw new Error('Each category needs a unique ID and title.');
   await setDoc(ref('settings','supervisorCriteria'),{criteria,criteriaIds:criteria.map(c=>c.id),criteriaLabels:criteria.map(c=>c.label),updatedAt:serverTimestamp()});
   return criteria;
  },
  async getSupervisorAccessStatus(){await verify();const s=await getDoc(ref('settings','supervisorAccess'));return Boolean(s.exists()&&s.data().keyHash)},
  async saveSupervisorPassword(pass){await verify();if(typeof pass!=='string'||!/^[0-9]{4}$/.test(pass))throw new Error('Passcode must contain exactly 4 digits.');
   const existing=await getDoc(ref('settings','supervisorCriteria'));
   if(!existing.exists())await this.saveSupervisorCriteria(DEFAULT_SUPERVISOR_CRITERIA);
   const keyHash=await accessHash(config,pass);
   await setDoc(ref('settings','supervisorAccess'),{keyHash,updatedAt:serverTimestamp()});
   return true;
  },
  async watchAnalytics(ratingsCallback,feedbackCallback,errorCallback,supervisorCallback){await verify();
   const u1=onSnapshot(coll('ratings'),s=>ratingsCallback(mapDocs(s)),errorCallback);
   const u2=onSnapshot(coll('feedback'),s=>feedbackCallback(mapDocs(s)),errorCallback);
   const u3=supervisorCallback?onSnapshot(coll('supervisorRatings'),s=>supervisorCallback(mapDocs(s)),errorCallback):()=>{};
   return ()=>{u1();u2();u3()};
  }
 };
}
