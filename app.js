

(() => {
  'use strict';
  const HERO_ART = './assets/robot_welcome_animated.webp';
  const cfg = window.FAIR_CONFIG;
  let projects = window.FAIR_PROJECTS || [];
  let surveyQuestions = window.FAIR_DEFAULT_SURVEY || [];
  const storageKey = `fair:v1:${cfg.eventId}:${cfg.branchId}`;
  const firebaseMode = Boolean(cfg.firebase?.enabled);
  const state = {screen:'welcome',mode:'visitor',visitor:null,supervisor:null,supervisorCriteria:[],ratings:{},survey:null,filter:'All',query:'',project:null,pendingStars:0,pendingScores:[],experience:0,busy:false};
  let adapter=null;
  let remoteImageCache=new Map();
  let toastTimer=null;
  let transientSave={};
  let visitBeforeSupervisor = null;
  let supervisorSignIn = Promise.resolve();
  const view=document.getElementById('view');
  const modalRoot=document.getElementById('modal-root');
  const schoolLogoSrc = './assets/school_logo.webp';
  const schoolLogoAlt = cfg.branchId === 'mlm' ? 'Mawlamyine International School logo' : 'My Myanmar International School logo';
  const icon={
    search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    journey:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 20v-8a4 4 0 014-4h8a4 4 0 014 4v8M8 8V5a4 4 0 018 0v3"/><path d="M9 14h6"/></svg>',
    end:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 21V4m0 0c6-4 8 4 16 0v11c-8 4-10-4-16 0"/></svg>',
    arrow:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>',
    grid:'<svg viewBox="0 0 24 24" width="31" height="31" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    check:'<svg viewBox="0 0 24 24" width="49" height="49" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>'
  };
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const count=()=>Object.keys(state.ratings).length;
  const byId=id=>projects.find(p=>p.id===id);
  const modeText=()=>firebaseMode?'<span class="mode-line live">Firebase connected — submissions saved online.</span>':'<span class="preview-banner">● PREVIEW MODE · Saved on this device only. Not ready for public voting.</span>';
  const brand=()=>`<div class="brand"><div class="brand-mark robot-mark"><img src="./assets/robot_welcome.webp" alt="" loading="eager" decoding="async"></div><div><div class="brand-name">${esc(cfg.schoolLabel)}</div><div class="brand-sub">SCIENCE · STEAM · COMPUTING · MATH</div></div></div>`;
  const greeting=()=>esc(state.visitor?.name?.split(/\s+/)[0] || 'Explorer');
  const staffMode=()=>state.mode==='supervisor';
  function localRead(){try{return JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{return transientSave}}
  function localWrite(){if(staffMode())return;const payload=firebaseMode?{visitor:state.visitor}:{visitor:state.visitor,ratings:state.ratings,survey:state.survey};transientSave=payload;try{localStorage.setItem(storageKey,JSON.stringify(payload))}catch(e){console.warn('Browser persistence unavailable; this preview session will be temporary.',e)}}
  function createId(){let bytes=new Uint8Array(4);if(window.crypto?.getRandomValues)crypto.getRandomValues(bytes);else bytes=bytes.map(()=>Math.floor(Math.random()*256));return `VIS-${Array.from(bytes).map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()}`;}
  function toast(message){const t=document.getElementById('toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3600);}
  function header(showId=true){return `<header class="topbar">${brand()}${showId&&staffMode()?`<div class="visitor-tag staff-tag" title="Supervisor assessment mode">STAFF <strong>SUPERVISOR</strong></div>`:showId&&state.visitor?`<div class="visitor-tag" title="Your visitor ID">ID <strong>${esc(state.visitor.code)}</strong></div>`:`<div class="top-school-logo"><img src="${schoolLogoSrc}" alt="${schoolLogoAlt}" loading="eager" decoding="async"></div>`}</header>`;}
  function setView(html,className=''){
    // Prevent a fixed navigation dock from surviving a screen change.
    // It lives directly under <body> to avoid transformed page animations
    // making position:fixed relative to the 35-item scrolling view.
    const oldDock=document.querySelector('body > nav.bottom-nav');
    if(oldDock) oldDock.remove();
    view.className=`view ${className}`;
    view.innerHTML=html;
  }
  function renderWelcome(){state.screen='welcome';setView(`${header(false)}<section class="welcome-hero"><div class="welcome-heading"><div class="welcome-kicker"><span class="pulse-dot"></span><span class="eyebrow">WELCOME, EXPLORER</span></div><h1>Science, STEAM,<br>Computing and<br>Math Fair <small class="gradient-text">2026-27</small></h1><div class="theme-line"><span>✦</span> EXPLORE · DISCOVER · INNOVATE <span>✦</span></div></div><div class="robot-theater photo-theater" aria-hidden="true"><span class="robot-beam"></span><span class="robot-aura"></span><span class="orbit-particle one"></span><span class="orbit-particle two"></span><img class="real-robot-img" src="${HERO_ART}" width="660" height="718" decoding="async" alt=""><span class="photo-scan"></span><div class="robot-hud"><span class="hud-ring"></span><span class="hud-corner tl"></span><span class="hud-corner br"></span><span class="scan-pin"></span></div><span class="floating-spark" style="--left:15%;--top:24%;--lag:-1s"></span><span class="floating-spark" style="--left:78%;--top:19%;--lag:-2.7s;--size:3px"></span><span class="floating-spark" style="--left:84%;--top:71%;--lag:-.6s;--duration:5s"></span><span class="floating-spark" style="--left:10%;--top:78%;--lag:-4s;--size:3px"></span></div><p class="intro">Meet our young innovators. Discover amazing projects, share your ratings and make every visit count.</p><form id="welcome-form" class="entry-card"><label class="field-label" for="visitor-name">YOUR NAME</label><input id="visitor-name" class="text-input" type="text" autocomplete="name" maxlength="70" minlength="1" placeholder="Enter your full name" required><button id="start-btn" class="primary-btn" type="submit">Start my visit ${icon.arrow}</button><p class="microcopy" style="text-align:center;margin:10px 0 0">No sign-up needed.</p><p id="welcome-error" class="error-text" hidden></p></form><div class="staff-entry-panel"><span class="staff-divider">STAFF ACCESS</span><button id="supervisor-entry" class="supervisor-entry" type="button">♢ &nbsp; Log in as Supervisor →</button><p class="microcopy">For authorized school supervisors only.</p></div><div style="text-align:center;margin-top:11px">${modeText()}</div></section>`,'welcome-view');document.getElementById('welcome-form').addEventListener('submit',startJourney);document.getElementById('supervisor-entry').addEventListener('click',renderSupervisorLogin);
    if(!firebaseMode){const b=document.createElement('button');b.type='button';b.className='admin-demo-entry';b.textContent='⚙ Open admin demo';b.onclick=()=>{location.hash='admin';window.loadFairAdmin()};view.appendChild(b)}
  }
  function renderSupervisorLogin(fromCountdown=false){
    if (state.busy) return;
    const returnScreen = state.screen;
    const preEventEntry = fromCountdown === true;
    state.screen='supervisor-login';setView(`${header(false)}<section class="inner-head"><button id="staff-back" class="back-link" type="button">← Back to the fair</button><div class="eyebrow" style="margin-top:26px">STAFF ASSESSMENT ACCESS</div><h1>Supervisor <span class="gradient-text">Login</span></h1><p>Use your staff name and the shared passcode from your branch administrator. Every supervisor gets a separate rating record on their own device.</p></section><form class="entry-card staff-login" id="staff-login-form"><label class="field-label" for="staff-name">YOUR NAME</label><input id="staff-name" class="text-input" type="text" maxlength="70" minlength="2" autocomplete="name" placeholder="Enter staff name" required><label class="field-label" for="staff-password" style="margin-top:16px">SUPERVISOR PASSCODE</label><input id="staff-password" class="text-input" type="password" autocomplete="off" minlength="4" maxlength="4" inputmode="numeric" pattern="[0-9]{4}" placeholder="Enter 4-digit PIN" required><button id="staff-start" class="primary-btn full" type="submit">Enter Supervisor Mode ${icon.arrow}</button><p class="microcopy">A separate 1–5 star score is saved for each assessment category. Each staff browser can assess each project once.</p><p class="error-text" id="staff-login-error" role="alert" hidden></p></form>`, 'menu-view');
    const form = document.getElementById('staff-login-form');
    const submit = document.getElementById('staff-start');
    const error = document.getElementById('staff-login-error');
    document.getElementById('staff-back').onclick = () => returnFromStaff(returnScreen);
    form.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled) return;
      const name = form.querySelector('#staff-name').value.trim();
      const passcode = form.querySelector('#staff-password').value;
      submit.disabled = true;
      submit.textContent = 'Verifying staff access…';
      error.hidden = true;

      // Finish closing an abandoned staff session before starting another on the same device.
      supervisorSignIn = supervisorSignIn.then(async () => {
        if (!form.isConnected) return;
        const backend = firebaseMode ? adapter : window.FAIR_DEMO;
        let record;
        try {
          record = await backend.loginSupervisor(name, passcode);
          if (!form.isConnected) return;
          const [criteria, ratings, staffProjects] = await Promise.all([
            backend.getSupervisorCriteria(), backend.getSupervisorRatings(),
            preEventEntry ? (firebaseMode ? backend.getPublishedProjects() : Promise.resolve(backend.getProjects().filter(p=>p.published))) : Promise.resolve(projects)
          ]);
          if (!form.isConnected) return;

          projects = staffProjects;
          visitBeforeSupervisor = {
            screen: returnScreen, visitor: state.visitor, ratings: state.ratings,
            survey: state.survey, filter: state.filter, query: state.query
          };
          Object.assign(state, {
            mode: 'supervisor', supervisor: record, visitor: {name: record.name, code: record.code},
            supervisorCriteria: criteria, ratings, survey: null, filter: 'All', query: ''
          });
          renderMenu();
          window.scrollTo(0, 0);
        } catch (ex) {
          if (form.isConnected) {
            console.error(ex);
            error.hidden = false;
            error.textContent = 'Supervisor sign-in failed. Check your passcode, connection, and whether the administrator has enabled supervisor access.';
            submit.disabled = false;
            submit.textContent = 'Enter Supervisor Mode';
          }
        } finally {
          if (record && state.supervisor !== record) {
            try { await backend.logoutSupervisor(); }
            catch (ex) { console.error('Could not close the interrupted Supervisor sign-in.', ex); }
          }
        }
      });
    };
  }
  async function exitSupervisor(){
    if (!visitBeforeSupervisor || state.busy) return;
    const resume = document.getElementById('staff-resume');
    const exit = document.getElementById('staff-exit');
    resume.disabled = exit.disabled = true;
    try {
      const backend = firebaseMode ? adapter : window.FAIR_DEMO;
      await backend.logoutSupervisor();
    } catch (ex) {
      resume.disabled = exit.disabled = false;
      toast('Could not fully sign out. Check your connection.');
      return;
    }
    Object.assign(state, visitBeforeSupervisor, {mode: 'visitor', supervisor: null, supervisorCriteria: []});
    visitBeforeSupervisor = null;
    returnFromStaff(state.screen);
    window.scrollTo(0, 0);
  }
  async function startJourney(event){event.preventDefault();if(state.busy)return;state.mode='visitor';state.supervisor=null;const input=document.getElementById('visitor-name');const name=input.value.trim();if(!name){input.focus();return}const btn=document.getElementById('start-btn');const error=document.getElementById('welcome-error');state.busy=true;btn.disabled=true;btn.textContent='Creating your journey…';error.hidden=true;try{if(firebaseMode){state.visitor=await adapter.ensureVisitor(name);state.ratings=await adapter.getRatings();state.survey=await adapter.getSurvey();}else{state.visitor={name:name.slice(0,70),code:createId()};state.ratings={};state.survey=null;}localWrite();renderScreen(state.survey?'thanks':'menu');window.scrollTo(0,0);}catch(e){error.hidden=false;error.textContent='Could not create visitor ID. Check your connection and try again.';console.error(e);btn.disabled=false;btn.textContent='Create my visitor ID →';}finally{state.busy=false;}}
  function filtered(){const q=state.query.trim().toLowerCase();return projects.filter(p=>{
    const num=String(p.number);const matchesNumber=num===q||p.id.toLowerCase().includes(q)||String(p.number).padStart(2,'0').includes(q);
    const matchesText=p.title.toLowerCase().includes(q);
    const matchesCat=state.filter==='All'||p.categories.includes(state.filter);
    return matchesCat&&(!q||matchesText||matchesNumber);
  });}
  function card(p){const rated=state.ratings[p.id];const image=p.thumbnail?`<img loading="lazy" src="${esc(p.thumbnail)}" alt="${esc(p.title)} project illustration">`:`<span class="placeholder-icon" aria-hidden="true">${icon.grid}</span>`;
    return `<button class="project-card ${p.published?'':'placeholder-card'}" data-project="${esc(p.id)}" aria-label="Open project number ${p.number}, ${esc(p.title)}"><div class="project-cover">${image}${rated?'<span class="rated-icon" aria-label="Rated">✓</span>':''}</div><div class="card-body"><span class="card-type">Project #${String(p.number).padStart(2,'0')} ${!p.published?'· Coming soon':''}</span><div class="project-title">${esc(p.title)}</div><span class="project-status ${rated?'rated':''}">${rated?(staffMode()?'✓ Assessment submitted':`★ ${rated}/5 · Rated`):p.published?p.categories.join(' · '):'Details awaiting approval'}</span></div><span class="project-chevron" aria-hidden="true">›</span></button>`;}
  function cardsRefresh(){const list=filtered();const grid=document.getElementById('project-grid');if(!grid)return;document.getElementById('result-count').textContent=`${list.length} of ${projects.length} projects`;grid.innerHTML=list.length?list.map(card).join(''):`<div class="empty-result" style="grid-column:1/-1">${icon.search}<b>No matching projects</b>Try another title or project number.</div>`;document.querySelectorAll('.filter').forEach(btn=>{const selected=btn.dataset.filter===state.filter;btn.classList.toggle('active',selected);btn.setAttribute('aria-pressed',String(selected));});const clear=document.getElementById('clear-search');clear.hidden=!state.query;}
  function renderMenu(){state.screen='menu';const progress=Math.round(count()/Math.max(1,projects.length)*100);setView(`${header()}<section class="menu-intro"><div class="menu-eyebrow">WELCOME, ${greeting().toUpperCase()}</div><h1>Project <span class="gradient-text">Menu</span></h1><p>${staffMode()?'Explore every counter and assess each project using the staff criteria.':'Browse projects, discover ideas and rate the ones you\'ve explored.'}</p>${staffMode()?'<div class="staff-mode-banner">♢ SUPERVISOR ASSESSMENT MODE</div>':''}${!staffMode()&&state.visitor?'<button id="staff-switch-from-menu" class="preview-reset-link" type="button">♢ Supervisor login</button>':''}${!firebaseMode?`<button id="reset-from-menu" class="preview-reset-link" type="button" aria-label="Start a fresh test visit">↻ New test visit</button>`:``}<div class="menu-banner"><div class="banner-word">Future<br><em>Innovators</em></div><div class="banner-sub">Explore student ideas and discoveries.</div><div class="holo-rings" aria-hidden="true"></div><div class="mini-robot photo-mini" aria-hidden="true"><img class="mini-photo-img" src="${HERO_ART}" width="660" height="718" decoding="async" alt=""></div></div><div class="progress-row"><span class="progress-caption"><strong>${count()}</strong> of ${projects.length} projects ${staffMode()?'assessed':'rated'}</span><span class="progress-caption">${progress}% explored</span></div><div class="track"><div class="fill" style="width:${progress}%"></div></div></section><section class="controls"><div class="search-wrap">${icon.search}<input id="search-input" class="text-input search-input" type="search" placeholder="Search by project title or Project #" aria-label="Search projects" value="${esc(state.query)}"><button class="clear-search" id="clear-search" title="Clear search" aria-label="Clear search">×</button></div><div class="filters" role="group" aria-label="Filter by subject">${['All','Science','STEAM','Computing','Math'].map(x=>`<button class="filter ${state.filter===x?'active':''}" data-filter="${x}" aria-pressed="${state.filter===x}">${x==='All'?'All Projects':x}</button>`).join('')}</div></section><div class="directory-head"><h2>Explore projects</h2><span id="result-count"></span></div><section class="project-grid" id="project-grid" aria-label="Project directory"></section>${!firebaseMode?`<div style="margin-top:24px">${modeText()}</div>`:''}<nav class="bottom-nav" aria-label="Fair navigation"><button id="my-journey" class="bottom-action">${icon.journey} ${staffMode()?'My Assessments':'My Journey'}</button><button id="end-journey" class="bottom-action end">${icon.end} ${staffMode()?'Finish Assessing':'End Journey'}</button></nav>`,'menu-view');
    // Attach the dock to the document, outside the animated #view element.
    // Otherwise the 35-project list becomes its containing block, pushing
    // the dock to the end of the document instead of the bottom of the phone.
    const dock=document.querySelector('#view > nav.bottom-nav');
    if(dock) document.body.appendChild(dock);
    document.getElementById('search-input').addEventListener('input',e=>{state.query=e.target.value;cardsRefresh();});
    document.getElementById('clear-search').addEventListener('click',()=>{state.query='';document.getElementById('search-input').value='';cardsRefresh();document.getElementById('search-input').focus();});
    document.querySelectorAll('.filter').forEach(btn=>btn.addEventListener('click',()=>{state.filter=btn.dataset.filter;cardsRefresh();}));
    document.getElementById('project-grid').addEventListener('click',e=>{const b=e.target.closest('[data-project]');if(b)openProject(b.dataset.project);});
    if(!firebaseMode)document.getElementById('reset-from-menu').addEventListener('click',resetPreviewSession);if(!staffMode()&&document.getElementById('staff-switch-from-menu'))document.getElementById('staff-switch-from-menu').onclick=renderSupervisorLogin;
    document.getElementById('my-journey').addEventListener('click',()=>renderScreen('journey'));
    document.getElementById('end-journey').addEventListener('click',()=>renderScreen(staffMode()?'supervisor-done':(state.survey?'thanks':'survey')));
    cardsRefresh();
  }
  function openProject(id){const p=byId(id);if(!p)return;state.project=id;state.pendingStars=0;state.pendingScores=[];document.body.classList.add('modal-open');const rated=state.ratings[p.id];
    const cover=p.image?`<img src="${esc(p.image)}" alt="${esc(p.title)} project illustration">`:p.thumbnail?`<img id="lazy-full-image" src="${esc(p.thumbnail)}" alt="${esc(p.title)} project illustration">`:`<div class="media-loading" id="lazy-full-image">Project photo coming soon</div>`;
    modalRoot.innerHTML=`<div class="modal-scrim" id="modal-scrim"><section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="modal-heading"><div class="modal-top"><span class="modal-id">PROJECT #${String(p.number).padStart(2,'0')}</span><button id="modal-close" class="icon-btn" type="button" aria-label="Close project details">×</button></div><div class="modal-content"><div class="modal-cover">${cover}</div>${p.sample?'<span class="sample-note">DEMONSTRATION ONLY · NOT VERIFIED PROJECT DATA</span>':''}<h2 class="modal-title" id="modal-heading">${esc(p.title)}</h2><div class="category-list">${p.categories.length?p.categories.map(c=>`<span class="category-chip">${esc(c)}</span>`).join(''):'<span class="category-chip">Categories pending</span>'}</div><section class="detail-section"><h3><span class="sec-num">01 /</span> Project objectives</h3>${p.objectives?.length?`<ul>${p.objectives.map(o=>`<li>${esc(o)}</li>`).join('')}</ul>`:'<p>Objectives will be added after teacher submission.</p>'}</section><section class="detail-section"><h3><span class="sec-num">02 /</span> About the project</h3><p>${esc(p.description||'Project description will be added after teacher submission.')}</p></section><section class="detail-section"><h3><span class="sec-num">03 /</span> Student innovators</h3>${p.students?.length?`<div class="student-list">${p.students.map(s=>`<span class="student-pill">${esc(s.name)} <small>${esc(s.grade)}</small></span>`).join('')}</div>`:'<p>Student names and grades will be added soon.</p>'}</section><div class="rating-box">${staffMode()?supervisorRatingPanel(p,rated):`<h3>Rate this project</h3>${rated?`<div class="rating-done">✓ You have already rated this project.<br><strong>${'★'.repeat(rated)}${'☆'.repeat(5-rated)} · ${rated}/5 stars</strong><br>Your rating cannot be submitted again.</div>`:p.published?`<p class="hint">How much did you enjoy this project? Select your rating, then submit once.</p><div class="stars" id="project-stars" role="group" aria-label="Choose a star rating">${starButtons(0,'project')}</div><button class="primary-btn full" id="submit-rating" disabled>Submit rating and return ${icon.arrow}</button><p class="microcopy">This rating is final and cannot be changed afterward.</p><p class="error-text" id="rating-error" hidden></p>`:'<p class="modal-warning">This project is not yet published. Rating will become available when its information has been approved.</p>'}</div>`}</div></div></section></div>`;
    document.getElementById('modal-close').addEventListener('click',closeProject);
    document.getElementById('modal-scrim').addEventListener('click',e=>{if(e.target.id==='modal-scrim')closeProject();});
    if(p.published&&!rated&&!staffMode()){document.getElementById('project-stars').addEventListener('click',e=>{const b=e.target.closest('[data-star]');if(b){state.pendingStars=Number(b.dataset.star);updateStars('project',state.pendingStars);document.getElementById('submit-rating').disabled=false;}});document.getElementById('submit-rating').addEventListener('click',submitProjectRating);}
    if(p.published&&!rated&&staffMode()){
      document.querySelectorAll('.supervisor-score-group').forEach((group,index)=>group.addEventListener('click',e=>{
        const btn=e.target.closest('[data-star]');if(!btn)return;
        state.pendingScores[index]=Number(btn.dataset.star);
        group.querySelectorAll('[data-star]').forEach(x=>{const on=Number(x.dataset.star)<=state.pendingScores[index];x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(Number(x.dataset.star)===state.pendingScores[index]))});
        const submit=document.getElementById('submit-supervisor-rating');submit.disabled=!state.supervisorCriteria.every((_,i)=>state.pendingScores[i]>=1&&state.pendingScores[i]<=5);
      }));
      document.getElementById('submit-supervisor-rating').onclick=submitSupervisorRating;
    }
    document.getElementById('modal-close').focus();
    if(!p.image){(async()=>{try{
       const full=remoteImageCache.get(id) || (firebaseMode?await adapter.getImage(id):await window.FAIR_DEMO.getImage(id));
       if(full){remoteImageCache.set(id,full);if(state.project===id){const target=document.getElementById('lazy-full-image');if(target){const img=document.createElement('img');img.src=full;img.alt=p.title+' photograph';target.replaceWith(img)}}}
     }catch(err){console.warn('Image could not be loaded',err)}})()}
  }
  function supervisorRatingPanel(p,rated){
    if(rated){const scores=Array.isArray(rated.stars)?rated.stars:[];const labels=rated.criteriaLabels||state.supervisorCriteria.map(x=>x.label);
      return `<h3>Supervisor assessment completed</h3><div class="rating-done">✓ This counter has already been assessed by this supervisor.<div class="staff-score-summary">${scores.map((n,i)=>`<div><span>${esc(labels[i]||'Assessment')}</span><strong>${Number(n)}/5 ★</strong></div>`).join('')}</div><p>Your assessment cannot be submitted again.</p></div>`;
    }
    if(!p.published)return '<h3>Supervisor assessment</h3><p class="modal-warning">This counter is still a draft. The administrator must publish it before assessment.</p>';
    return `<h3>Supervisor assessment</h3><p class="hint">Give each category a score from 1 to 5. Your scores are saved separately from visitor ratings.</p><div class="supervisor-criteria-stack">${state.supervisorCriteria.map((c,i)=>`<div class="supervisor-criterion"><label>${String(i+1).padStart(2,'0')} / ${esc(c.label)}</label><div class="stars supervisor-score-group" data-criterion-index="${i}" role="group" aria-label="${esc(c.label)}">${starButtons(0,'staff')}</div></div>`).join('')}</div><button class="primary-btn full" type="button" id="submit-supervisor-rating" disabled>Submit supervisor assessment ${icon.arrow}</button><p class="microcopy">One submission per supervisor account per project; no changes afterward.</p><p id="rating-error" class="error-text" hidden></p>`;
  }
  async function submitSupervisorRating(){
    const id=state.project,p=byId(id),stars=state.pendingScores;
    if(!p||!staffMode()||state.ratings[id]||state.busy||!state.supervisorCriteria.every((_,i)=>Number.isInteger(stars[i])&&stars[i]>=1&&stars[i]<=5))return;
    const btn=document.getElementById('submit-supervisor-rating'),error=document.getElementById('rating-error');state.busy=true;btn.disabled=true;btn.textContent='Saving assessment…';
    try{
      if(firebaseMode)await adapter.submitSupervisorRating(p,state.supervisorCriteria,stars,state.supervisor);
      else await window.FAIR_DEMO.submitSupervisorRating(p,state.supervisorCriteria,stars,state.supervisor);
      state.ratings[id]={stars:[...stars],criteriaLabels:state.supervisorCriteria.map(x=>x.label)};
      closeProject();state.filter='All';state.query='';renderMenu();window.scrollTo(0,0);toast(`Supervisor assessment saved for Project #${String(p.number).padStart(2,'0')}.`);
    }catch(ex){console.error(ex);try{state.ratings=firebaseMode?await adapter.getSupervisorRatings():await window.FAIR_DEMO.getSupervisorRatings();if(state.ratings[id]){closeProject();renderMenu();toast('This project has already been assessed by your staff account.');return}}catch{}
      error.hidden=false;error.textContent='Could not save the supervisor assessment. Check that staff access is configured and all categories are rated.';btn.disabled=false;btn.textContent='Submit supervisor assessment';
    }finally{state.busy=false}
  }
  function starButtons(current,context){return [1,2,3,4,5].map(i=>`<button type="button" class="star-btn ${i<=current?'active':''}" data-star="${i}" aria-label="${i} star${i===1?'':'s'}" aria-pressed="${i===current}">★</button>`).join('');}
  function updateStars(context,value){const el=document.getElementById(context==='project'?'project-stars':'survey-stars');if(el)el.innerHTML=starButtons(value,context);}
  function closeProject(){state.project=null;modalRoot.innerHTML='';document.body.classList.remove('modal-open');}
  async function submitProjectRating(){const id=state.project;const stars=state.pendingStars;if(!id||!stars||state.ratings[id]||state.busy)return;state.busy=true;const btn=document.getElementById('submit-rating');btn.disabled=true;btn.textContent='Saving rating…';const error=document.getElementById('rating-error');try{
      if(firebaseMode)await adapter.submitRating(id,stars,state.visitor,byId(id));
      else window.FAIR_DEMO.recordRating({visitorCode:state.visitor.code,visitorName:state.visitor.name,projectId:id,projectNumber:byId(id).number,projectTitle:byId(id).title,stars});
      state.ratings[id]=stars;localWrite();closeProject();state.filter='All';state.query='';renderMenu();window.scrollTo({top:0,behavior:'instant'});toast(`Thank you! Project #${id.slice(1)} rated ${stars}/5.`);
    }catch(e){console.error(e);try{if(firebaseMode){state.ratings=await adapter.getRatings();if(state.ratings[id]){closeProject();renderMenu();toast('You have already rated this project.');return;}}}catch{}error.hidden=false;error.textContent='Rating could not be saved. Please try again when connected.';btn.disabled=false;btn.textContent='Submit rating and return';}finally{state.busy=false;}}
  function renderJourney(){if(staffMode()){renderSupervisorJourney();return;}state.screen='journey';const rated=projects.filter(p=>state.ratings[p.id]);setView(`${header()}<section class="inner-head"><button class="back-link" id="back-menu">← Back to projects</button><div class="eyebrow" style="margin-top:20px">YOUR DIGITAL FAIR PASSPORT</div><h1>My <span class="gradient-text">Journey.</span></h1><p>A record of the inspiring projects you've explored and rated.</p></section><div class="metric-panel"><span class="big">${rated.length}<span> / ${projects.length}</span></span><br><small>Projects rated</small><div class="track" style="margin-top:18px"><div class="fill" style="width:${Math.round(rated.length/Math.max(1,projects.length)*100)}%"></div></div></div><div class="directory-head"><h2>Visited & rated projects</h2><span>${rated.length} recorded</span></div><div class="journey-list">${rated.length?rated.map(p=>`<div class="journey-item"><div><b>#${String(p.number).padStart(2,'0')} · ${esc(p.title)}</b><small>${esc(p.categories.join(' · ')||'Project')}</small></div><span class="gold-stars" aria-label="${state.ratings[p.id]} out of 5 stars">${'★'.repeat(state.ratings[p.id])}${'☆'.repeat(5-state.ratings[p.id])}</span></div>`).join(''):'<div class="empty-result">No projects rated yet.<b>Your discoveries begin here.</b>Visit a project and give it a star rating to see it in your journey.</div>'}</div><button id="return-menu" class="primary-btn full">Explore more projects ${icon.arrow}</button>`);document.getElementById('back-menu').onclick=()=>renderScreen('menu');document.getElementById('return-menu').onclick=()=>renderScreen('menu');}
  function renderSupervisorJourney(){
    state.screen='journey';const done=projects.filter(p=>state.ratings[p.id]);
    setView(`${header()}<section class="inner-head"><button class="back-link" id="back-menu">← Back to projects</button><div class="eyebrow" style="margin-top:18px">STAFF ASSESSMENT PASSPORT</div><h1>My <span class="gradient-text">Assessments</span></h1><p>Each project can be assessed once per supervisor account.</p></section><div class="metric-panel"><span class="big">${done.length}<span> / ${projects.length}</span></span><br><small>Projects assessed</small></div><div class="journey-list">${done.length?done.map(p=>{const r=state.ratings[p.id],scores=r.stars||[];const avg=scores.length?(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1):'—';return `<div class="journey-item"><div><b>#${String(p.number).padStart(2,'0')} · ${esc(p.title)}</b><small>${scores.length} criteria recorded</small></div><span class="gold-stars">${avg}/5 ★</span></div>`}).join(''):'<div class="empty-result">No supervisor assessments submitted yet.</div>'}</div><button id="return-menu" class="primary-btn full">Explore more projects ${icon.arrow}</button>`);
    document.getElementById('back-menu').onclick=()=>renderScreen('menu');document.getElementById('return-menu').onclick=()=>renderScreen('menu');
  }
  function renderSupervisorDone(){
    state.screen='supervisor-done';setView(`${header()}<section class="thanks"><div class="success-symbol">${icon.check}</div><div class="eyebrow">SUPERVISOR SESSION</div><h1>Thank you, <span class="gradient-text">${greeting()}!</span></h1><p>You have assessed <strong>${count()}</strong> of ${projects.length} counters. Your individual assessments are recorded separately from visitor ratings.</p><button id="staff-resume" class="primary-btn full" type="button">Continue assessing ${icon.arrow}</button><button id="staff-exit" class="supervisor-entry" type="button">Exit Supervisor Mode</button></section>`,'welcome-view');
    document.getElementById('staff-resume').onclick=()=>renderScreen('menu');document.getElementById('staff-exit').onclick=exitSupervisor;
  }
  function renderSurvey(){
    state.screen='survey';state.experience=0;
    const questions=surveyQuestions;
    const questionField=(q,i)=>{
      const id='question-'+i;
      const required=q.required?' *':'';
      let widget='';
      if(q.type==='rating')widget=`<div class="stars" id="rating-${i}" data-rating-index="${i}" role="group" aria-label="${esc(q.title)}">${[1,2,3,4,5].map(n=>`<button type="button" class="star-btn" data-star="${n}" aria-label="${n} stars" aria-pressed="false">★</button>`).join('')}</div>`;
      else if(q.type==='select')widget=`<select id="${id}" class="survey-input" ${q.required?'required':''}><option value="">Choose an answer</option>${(q.options||[]).map(o=>`<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select>`;
      else if(q.type==='multi')widget=(q.options||[]).map(o=>`<label class="survey-choice"><input type="checkbox" name="${id}" value="${esc(o)}"> ${esc(o)}</label>`).join('');
      else if(q.type==='short')widget=`<input id="${id}" class="survey-input" type="text" maxlength="400" ${q.required?'required':''} placeholder="Your answer">`;
      else widget=`<textarea id="${id}" class="survey-input" maxlength="900" ${q.required?'required':''} placeholder="Your feedback…"></textarea>`;
      return `<div class="survey-field" data-question="${esc(q.id)}"><label class="survey-title" for="${id}">${String(i+1).padStart(2,'0')} / ${esc(q.title)}${required}</label>${widget}</div>`;
    };
    setView(`${header()}<section class="inner-head"><button id="survey-back" class="back-link">← Back to projects</button><div class="eyebrow" style="margin-top:20px">ONE LAST STEP</div><h1>Tell us what <span class="gradient-text">inspired you.</span></h1><p>Your feedback helps our young innovators and makes the next fair even better.</p></section><form class="panel survey-box dynamic-survey" id="survey-form">${questions.map(questionField).join('')}<p class="microcopy">You may submit your feedback once. Required questions have an asterisk (*).</p><p class="error-text" id="survey-error" hidden></p><button type="submit" class="primary-btn full" id="survey-submit">Submit feedback & end journey ${icon.arrow}</button></form>`, 'menu-view');
    document.getElementById('survey-back').onclick=()=>renderScreen('menu');
    document.querySelectorAll('[data-rating-index]').forEach(group=>group.addEventListener('click',e=>{
      const button=e.target.closest('[data-star]');if(!button)return;
      const rating=Number(button.dataset.star);group.dataset.value=String(rating);
      group.querySelectorAll('[data-star]').forEach(b=>{const active=Number(b.dataset.star)<=rating;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(Number(b.dataset.star)===rating))});
    }));
    document.getElementById('survey-form').addEventListener('submit',submitFeedback);
  }
  async function submitFeedback(e){
    e.preventDefault();if(state.busy)return;
    const error=document.getElementById('survey-error');error.hidden=true;
    const answers={};
    for(let i=0;i<surveyQuestions.length;i++){
      const q=surveyQuestions[i],id='question-'+i;
      let val='';
      if(q.type==='rating')val=Number(document.getElementById('rating-'+i)?.dataset.value||0);
      else if(q.type==='multi')val=[...document.querySelectorAll(`input[name="${id}"]:checked`)].map(c=>c.value);
      else val=document.getElementById(id)?.value.trim()||'';
      if(q.required && (!val || (Array.isArray(val)&&val.length===0))){error.hidden=false;error.textContent='Please answer required question '+(i+1)+': '+q.title;document.querySelector(`[data-question="${CSS.escape(q.id)}"]`)?.scrollIntoView({block:'center',behavior:'smooth'});return;}
      answers[q.id]=val;
    }
    const feedback={answers};
    const btn=document.getElementById('survey-submit');state.busy=true;btn.disabled=true;btn.textContent='Submitting feedback…';
    try{
      if(firebaseMode)await adapter.submitSurvey(feedback,state.visitor);
      else window.FAIR_DEMO.recordFeedback({visitorCode:state.visitor.code,visitorName:state.visitor.name,answers});
      state.survey=feedback;localWrite();renderScreen('thanks');window.scrollTo(0,0);
    }catch(err){console.error(err);try{if(firebaseMode){const previous=await adapter.getSurvey();if(previous){state.survey=previous;renderScreen('thanks');return}}}catch{}
      error.hidden=false;error.textContent='Could not submit. Please check your connection and try again.';btn.disabled=false;btn.textContent='Submit feedback & end journey';
    }finally{state.busy=false;}
  }
  function resetPreviewSession(){
    // Only available in local preview; never delete genuine server-side submissions.
    if(firebaseMode)return;
    if(!window.confirm('Start a new test visit? This clears the saved name, visitor ID, ratings and survey on this device only.'))return;
    closeProject();
    state.visitor=null;state.ratings={};state.survey=null;
    state.filter='All';state.query='';state.pendingStars=0;state.experience=0;state.busy=false;
    transientSave={};
    clearTimeout(toastTimer); document.getElementById('toast').classList.remove('show');
    try{localStorage.removeItem(storageKey)}catch(err){console.warn('Could not clear browser storage; in-memory preview was reset.',err)}
    renderWelcome();
    window.scrollTo(0,0);
  }
  function renderThanks(){state.screen='thanks';setView(`${header()}<section class="thanks"><div class="success-symbol" aria-hidden="true">${icon.check}</div><div class="eyebrow">JOURNEY COMPLETE</div><h1>Thank you, <span class="gradient-text">${greeting()}!</span></h1><p>You've been part of a day powered by curiosity, imagination and invention. Your feedback has been recorded${firebaseMode?'':' in this preview browser'}.</p><div class="thanks-ticket"><div class="eyebrow" style="margin-bottom:12px">YOUR FAIR VISITOR ID</div><div class="ticket-number">${esc(state.visitor.code)}</div><p class="microcopy" style="margin:11px 0 0">${count()} projects rated · 2026–27</p></div><p>Keep exploring, keep questioning, and keep creating the future.</p>${!firebaseMode?`<button id="restart-demo" class="primary-btn full restart-demo-btn thanks-restart" type="button">⌂ &nbsp; Return Home · Start New Test Visit</button><p class="thanks-reset-note">For testing only: this removes the saved name, visitor ID, project ratings and survey from this device, and creates a fresh session when you enter a new name.</p>`:''}<div style="margin-top:28px">${modeText()}</div></section>`, 'welcome-view');
    if(!firebaseMode)document.getElementById('restart-demo').addEventListener('click',resetPreviewSession);
  }
  function renderScreen(screen){closeProject();if(screen==='supervisor-done')renderSupervisorDone();else if(screen==='menu')renderMenu();else if(screen==='journey')renderJourney();else if(screen==='survey')renderSurvey();else if(screen==='thanks')renderThanks();else renderWelcome();}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.project)closeProject();if(e.key==='Tab'&&state.project){const sheet=modalRoot.querySelector('.modal-sheet');if(!sheet)return;const nodes=[...sheet.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])')];if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault()}}});
  async function loadVisitor(){
    const saved=localRead();
    if(firebaseMode){
      try{
        if(!adapter){const module=await import('./firebase-backend.js?v=20261210-over');adapter=module.createFirebaseAdapter(cfg)}
        // Authenticate before accessing public project and survey collections.
        if(saved.visitor?.name){state.visitor=await adapter.ensureVisitor(saved.visitor.name)}
        projects=await adapter.getPublishedProjects();
        surveyQuestions=await adapter.getSurveyQuestions();
        if(state.visitor){state.ratings=await adapter.getRatings();state.survey=await adapter.getSurvey();localWrite();renderScreen(state.survey?'thanks':'menu')}
        else renderWelcome();
      }catch(err){console.error(err);setView(`${header(false)}<section class="inner-head"><h1>Connection needed</h1><p>Firebase could not initialize. Check the web app configuration, authentication and security rules, then reload.</p></section>`)}
    }else{
      projects=await Promise.resolve(window.FAIR_DEMO.getProjects());
      surveyQuestions=await Promise.resolve(window.FAIR_DEMO.getSurveyQuestions());
      if(saved.visitor?.name&&saved.visitor?.code){state.visitor=saved.visitor;state.ratings=saved.ratings||{};state.survey=saved.survey||null;renderScreen(state.survey?'thanks':'menu')}else renderWelcome();
    }
  }
  // The event gate is separate from the current visit: closing it never resets a visitor ID.
  let gate,gateTimer,loaded=false,loading=false,eventOpen=false,lastVerified=false,lastStatus=FAIR_EVENT.normalize(null);
  // The public gate does not restrict authenticated supervisor testing.
  function revealFair(){
   clearInterval(gateTimer);gateTimer=null;if(gate)gate.hidden=true;
   document.body.classList.remove('event-closed');view.inert=false;modalRoot.inert=false;
  }
  function returnFromStaff(screen){
   state.screen=screen;
   if(loaded)renderScreen(screen);else{closeProject();view.innerHTML=''}
   if(cfg.eventControl?.enabled)paintGate(lastStatus,lastVerified);
   else if(!loaded)renderScreen(screen);
  }
  function paintGate(status,verified){
   lastStatus=status;lastVerified=verified;eventOpen=verified&&status.live;
   if(!status.ended&&(staffMode()||state.screen==='supervisor-login')){revealFair();return}

   if(eventOpen){
    revealFair();
    if(!loaded&&!loading){loading=true;loadVisitor().finally(()=>{loaded=true;loading=false})}
    return;
   }
   document.body.classList.add('event-closed');view.inert=true;modalRoot.inert=true;
   if(!gate){gate=document.createElement('section');gate.id='event-gate';gate.className='event-gate';document.getElementById('app').appendChild(gate)}
   gate.hidden=false;
   if(status.ended&&verified){
    clearInterval(gateTimer);gateTimer=null;
    gate.innerHTML=`${header(false)}<div class="event-gate-content"><div class="eyebrow">SCIENCE · STEAM · COMPUTING · MATH</div><h1>Fair <span class="gradient-text">2026–27</span></h1><img class="event-gate-robot" src="./assets/robot_welcome.webp" alt="Friendly fair robot" width="660" height="718"><div class="entry-card event-gate-card"><div class="event-gate-tag">✓ EVENT OVER</div><h2 id="gate-title">Thank you for being part of our fair!</h2><p id="gate-note">The ${esc(cfg.branchId.toUpperCase())} Science, STEAM, Computing and Math Fair has successfully concluded. Thank you for celebrating our young innovators with us.</p><p class="microcopy">Ratings and assessments are now closed.</p></div><p class="theme-line">✦ EXPLORE · DISCOVER · INNOVATE ✦</p></div>`;
    return;
   }
   gate.innerHTML=`${header(false)}<div class="event-gate-content"><div class="eyebrow">SCIENCE · STEAM · COMPUTING · MATH</div><h1>Fair <span class="gradient-text">2026–27</span></h1><img class="event-gate-robot" src="./assets/robot_welcome.webp" alt="Friendly fair robot" width="660" height="718"><div class="entry-card event-gate-card"><div class="event-gate-tag">${verified?'◷  NOT LIVE YET':'◷  CHECKING EVENT STATUS'}</div><h2 id="gate-title"></h2><p id="gate-date"></p><div id="gate-clock" class="event-clock" role="timer" aria-live="off">${['DAYS','HOURS','MINUTES','SECONDS'].map((label,i)=>`<div><strong id="gate-digit-${i}">00</strong><small>${label}</small></div>`).join('')}</div><p id="gate-note" class="microcopy"></p></div>${verified&&!status.ended?'<div class="staff-entry-panel" style="margin-top:14px"><span class="staff-divider">AUTHORIZED STAFF ACCESS</span><button id="gate-supervisor" class="supervisor-entry" type="button">♢ &nbsp; Log in as Supervisor →</button><p class="microcopy">Teachers may check projects and test assessments before the fair opens.</p></div>':''}<p class="theme-line">✦ EXPLORE · DISCOVER · INNOVATE ✦</p></div>`;
   if(verified&&!status.ended)gate.querySelector('#gate-supervisor').onclick=()=>{
    if(loading||state.busy)return;
    revealFair();renderSupervisorLogin(true);window.scrollTo(0,0);
   };
   const tick=()=>{
    const title=gate.querySelector('#gate-title'),note=gate.querySelector('#gate-note'),clock=gate.querySelector('#gate-clock'),date=gate.querySelector('#gate-date');
    const start=status.startAt;date.textContent=start===null?FAIR_EVENT.dateLabel()+' · Myanmar time':FAIR_EVENT.format(start)+' · Myanmar time';
    const pending=start!==null&&start>Date.now();
    clock.hidden=!pending||!verified;
    title.textContent=!verified?'Connecting to the fair…':pending?'The event will begin in':start===null?'The fair will begin soon':'We’re almost ready!';
    note.textContent=!verified?'Please stay on this page. We’re checking the latest opening status.':pending?'This page will open automatically when the fair goes live.':start===null?'Start time to be announced. Please check back soon.':'Waiting for the event team to open the fair. This page will update automatically.';
    if(pending)FAIR_EVENT.remaining(start).forEach((n,i)=>gate.querySelector('#gate-digit-'+i).textContent=String(n).padStart(2,'0'));
   };
   if(!verified){const retry=document.createElement('button');retry.className='primary-btn full';retry.textContent='Refresh status';retry.onclick=()=>location.reload();gate.querySelector('#gate-note').after(retry)}
   clearInterval(gateTimer);tick();gateTimer=setInterval(tick,1000);
  }
  async function init(){
   if(!cfg.eventControl?.enabled)return loadVisitor();
   paintGate(lastStatus,false);
   try{
    if(firebaseMode){const mod=await import('./firebase-backend.js?v=20261210-over');adapter=mod.createFirebaseAdapter(cfg)}
    const source=firebaseMode?adapter:window.FAIR_DEMO;
    await source.watchEventStatus(raw=>paintGate(FAIR_EVENT.normalize(raw),true),err=>{console.warn(err);paintGate(lastStatus,false);});
   }catch(err){console.error(err);paintGate(lastStatus,false)}
  }
  if(new URLSearchParams(location.search).get('admin')==='1'||location.hash==='#admin'){
     document.body.classList.add('admin-active');
     // The next script starts the protected admin interface.
  }else init();

})();


