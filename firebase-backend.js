/**
 * Live Firebase Firestore backend. Firebase SDK version pinned to 13.4.0 (Nov 2026).
 * Requires Firebase Auth anonymous + email/password, Firestore, deployed firestore.rules.
 * No Firebase Storage bucket or Cloud Functions required.
 */
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,signInAnonymously,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore,collection,doc,getDoc,getDocs,query,where,setDoc,deleteDoc,onSnapshot,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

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
  async getImage(projectId){await visitorUser();const s=await getDoc(ref('media',projectId));return s.exists()?s.data().dataURL||null:null}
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
  async getProjects(){await verify();return mapDocs(await getDocs(coll('projects'))).sort((a,b)=>a.number-b.number)},
  async saveProject(p){await verify();await setDoc(ref('projects',p.id),{...p,updatedAt:serverTimestamp()});return p},
  async deleteProject(id){await verify();await deleteDoc(ref('projects',id));await deleteDoc(ref('media',id))},
  async getSurveyQuestions(){await verify();const snap=await getDoc(ref('settings','survey'));return snap.exists()?snap.data().questions||[]:window.FAIR_DEFAULT_SURVEY},
  async saveSurveyQuestions(questions){await verify();await setDoc(ref('settings','survey'),{questions,updatedAt:serverTimestamp()})},
  async saveImage(id,dataURL){await verify();if(dataURL.length>180000)throw new Error('Image too large for our low-bandwidth target. Compress again.');await setDoc(ref('media',id),{dataURL,updatedAt:serverTimestamp()})},
  async getImage(id){await verify();const docSnap=await getDoc(ref('media',id));return docSnap.exists()?docSnap.data().dataURL||null:null},
  async getRatings(){await verify();return mapDocs(await getDocs(coll('ratings')))},
  async getFeedback(){await verify();return mapDocs(await getDocs(coll('feedback')))},
  async watchAnalytics(ratingsCallback,feedbackCallback,errorCallback){await verify();
   const u1=onSnapshot(coll('ratings'),s=>ratingsCallback(mapDocs(s)),errorCallback);
   const u2=onSnapshot(coll('feedback'),s=>feedbackCallback(mapDocs(s)),errorCallback);
   return ()=>{u1();u2()};
  }
 };
}
