"use strict";
// 앱 시작: 업데이트 · 로그인·저장 · 안내 · 요청함 · 오류 보고 · 계정 (맨 마지막에 실행)
/* ---------- 앱 업데이트: 새 버전이 배포되면 자동으로 받아서 다시 열기 ---------- */
let pendingReload=false;
function reloadForUpdate(){ if(["Play","Setup","Info"].some(n=>!$("scr"+n).hidden)||(window.fwShowing&&window.fwShowing())){pendingReload=true;return} location.reload(); }
// 불꽃 쇼가 떠 있는 동안에는 업데이트 리로드를 미뤘다가, 쇼가 끝나면 실행한다 (쇼가 중간에 끊겨 보지 못한 채 날짜 키만 남는 것을 막는다)
document.addEventListener("fwshowend",()=>{ if(pendingReload&&!["Play","Setup","Info"].some(n=>!$("scr"+n).hidden)) location.reload(); });
if("serviceWorker" in navigator){
  const hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(reg=>{
    const check=()=>reg.update().catch(()=>{});
    document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") check(); });
  }).catch(()=>{});
  // 홀 입력 중이면 바로 새로고침하지 않고, 홈으로 돌아갈 때 적용
  navigator.serviceWorker.addEventListener("controllerchange",()=>{ if(hadController) reloadForUpdate(); });
}

/* ---------- 시작 화면: 첫 데이터(또는 로그인 화면)가 준비되면 최소 0.8초 뒤 0.3초 동안 사라짐 ---------- */
const splashT0=performance.now();
function splashDone(){
  const el=$("splash"); if(!el||el.dataset.bye) return; el.dataset.bye="1";
  setTimeout(()=>{ el.classList.add("bye"); setTimeout(()=>el.remove(),reduceMotion()?0:320) }, Math.max(0,800-(performance.now()-splashT0)));
}
setTimeout(splashDone,6000);   // 느린 연결에서도 시작 화면에 갇히지 않게

/* ---------- Firebase: login · storage ---------- */
let fs=null, auth=null, unsubs=[], curUid=null;
function bg(fn){ // 기기에 먼저 저장하고 서버 업로드는 뒤에서 진행 (오프라인에서도 멈추지 않도록)
  try{ fn().catch(e=>setSync("err","저장 실패: "+(e.message||e.code))); return Promise.resolve(); }
  catch(e){ setSync("err","저장 실패: "+(e.message||e.code)); return Promise.reject(e); }
}
function colApi(path){
  const col=collection(fs,path);
  return {
    doc:id=>{const r=doc(col,id);return {set:b=>bg(()=>setDoc(r,b)),update:b=>bg(()=>updateDoc(r,b)),delete:()=>bg(()=>deleteDoc(r))}},
    add:b=>{const r=doc(col);return bg(()=>setDoc(r,b)).then(()=>({id:r.id}))},
    onSnapshot:(fn,err)=>onSnapshot(col,{includeMetadataChanges:true},fn,err),
    ref:col
  };
}
function syncFrom(snap){
  if(snap.metadata.hasPendingWrites) setSync("",navigator.onLine?"저장 중…":"오프라인 · 폰에 저장됨 (연결되면 업로드)");
  else if(snap.metadata.fromCache && !navigator.onLine) setSync("","오프라인 · 폰에 저장된 기록 표시 중");
  else setSync("ok","클라우드에 저장됨");
}
window.addEventListener("online",()=>setSync("","다시 연결됨 · 동기화 중…"));
window.addEventListener("offline",()=>setSync("","오프라인 · 폰에 저장됨 (연결되면 업로드)"));

// 기본 코스 맞추기: 내 코스 중 기본 코스와 골프장+코스명이 같은 것의 파·거리·확인 표시를 기본값으로 맞춘다.
// 없는 코스는 만들지 않는다 (기본 코스는 라운드 등에서 고를 때 복사 — ownCourse). force=false면 저장된 버전이 최신일 때 아무것도 하지 않음.
// 기본 코스가 실명화·교체되거나 없어지면(SEED_RENAMED·SEED_REMOVED) 이미 복사된 내 코스도 새 이름으로 옮기거나 지운다.
// 라운드 기록은 건드리지 않는다 — 라운드에는 그때 쓴 코스 이름과 파(half.course·half.pars)가 함께 저장돼 있다.
const distKey=d=>JSON.stringify(teesOf(d).map(t=>[t,d[t]]));   // Firestore가 키 순서를 바꿔도 같게 비교
async function seedCourses(uid,force=false){
  const uref=doc(fs,"users",uid);
  let newAcct=false;   // 계정 문서가 아직 없음 = 처음 로그인한 새 계정
  if(!force){
    try{ const us=await getDoc(uref); if(us.exists()&&(us.data().coursesSeedVersion||0)>=COURSES_SEED_VERSION) return null; newAcct=!us.exists(); }catch(e){ return null; }
  }
  const existing=(await getDocsFromServer(ccol.ref)).docs.map(d=>({ref:d.ref,...d.data()}));
  // 할 일을 모아 두었다가 400개씩 나눠 커밋한다(Firestore writeBatch 한도 500). 시드 버전 저장이 맨 뒤라 앞 묶음이 실패하면 버전이 안 올라가고 다시 맞출 수 있다.
  const ops=[]; let fixed=0, same=0, moved=0, removed=0;
  const upd=(r,u)=>ops.push(b=>b.update(r,u)), del=r=>ops.push(b=>b.delete(r));
  // 옛 기본 코스 그대로인지(사용자가 홀별 파를 바꾸지 않았는지). 파가 다르면 사용자 코스로 보고 건드리지 않는다.
  const oldSeedCopy=(x,oldPars)=>!oldPars||(Array.isArray(x.pars)&&x.pars.join()===oldPars.join());
  // 1) 이름이 바뀐 기본 코스: 옛 이름으로 복사된 내 코스를 새 이름으로 옮긴다 (새 이름이 이미 있으면 옛 복사본만 지운다)
  SEED_RENAMED.forEach(([oclub,oname,nclub,nname,oldPars])=>{
    existing.filter(x=>x.club===oclub&&x.name===oname&&x.src!=="user"&&oldSeedCopy(x,oldPars)).forEach(x=>{
      x._gone=true;
      const dup=existing.some(y=>y!==x&&!y._gone&&y.club===nclub&&y.name===nname);
      if(dup){ del(x.ref); removed++; }
      else { upd(x.ref,{club:nclub,name:nname}); x.club=nclub; x.name=nname; x._gone=false; moved++; }
    });
  });
  // 2) 없어진 기본 코스(실재하지 않는 코스 등): 내 코스에서 지운다. 라운드 기록은 그대로 남는다.
  SEED_REMOVED.forEach(([club,name,oldPars])=>{
    existing.filter(x=>x.club===club&&x.name===name&&x.src!=="user"&&oldSeedCopy(x,oldPars)).forEach(x=>{ x._gone=true; del(x.ref); removed++; });
  });
  // 3) 남은 코스의 파·거리·확인 필요 표시를 기본값에 맞춘다
  DEFAULT_COURSES.forEach(c=>{
    existing.filter(x=>!x._gone&&x.club===c.club&&x.name===c.name&&x.src!=="user").forEach(x=>{
      const up={};
      if(!(Array.isArray(x.pars)&&x.pars.join()===c.pars.join())) up.pars=[...c.pars];
      if(c.dist&&distKey(x.dist)!==distKey(c.dist)) up.dist=clone(c.dist);
      if(!!x.unverified!==!!c.unverified) up.unverified=!!c.unverified;   // 공식 확인으로 풀린 '확인 필요'도 내 코스에 반영
      if(Object.keys(up).length){ upd(x.ref,up); fixed++; } else same++;
    });
  });
  ops.push(b=>b.set(uref,{coursesSeedVersion:COURSES_SEED_VERSION},{merge:true}));
  // 새 계정은 우타로 시작 (기존 계정은 hand 값이 없어 좌타 그대로). 더보기에서 바꿀 수 있음
  // 계정 문서가 지워진 기존 계정(코스가 이미 있음)은 새 계정으로 보지 않는다 → 좌타 설정이 바뀌지 않게
  if(newAcct&&!existing.length&&!settings.hand) ops.push(b=>b.set(doc(fs,"users",uid,"settings","app"),{hand:"R"},{merge:true}));
  for(let i=0;i<ops.length;i+=400){
    const batch=writeBatch(fs);
    ops.slice(i,i+400).forEach(f=>f(batch));
    await batch.commit();
  }
  return {fixed,same,moved,removed};
}

function start(user){
  unsubs.forEach(u=>u()); unsubs=[];
  const base=`users/${user.uid}`; curUid=user.uid;
  rcol=colApi(base+"/rounds"); ccol=colApi(base+"/courses"); scol=colApi(base+"/schedules"); lcol=colApi(base+"/lessons");
  userName=(user.displayName||"").trim().split(/\s+/)[0]||"";
  const ini=(user.displayName||user.email||"?").trim().charAt(0).toUpperCase();
  $("avatar2").textContent=ini;
  $("whoName").textContent=user.displayName||"로그인됨"; $("whoText").textContent=user.email||"";
  show("Home"); renderHome();
  unsubs.push(rcol.onSnapshot(snap=>{
    rounds=snap.docs.map(d=>({id:d.id,...d.data()})).filter(r=>(Array.isArray(r.holes)&&(r.holes.length===18||r.holes.length===9))||(r.type==="total"&&typeof r.total==="number"));
    syncFrom(snap); splashDone(); maybeWelcome(snap);
    if(!$("tabBar").hidden) updFab();
    if(!$("scrHome").hidden) renderHome();
    autoResume();
    if(!$("scrStats").hidden) renderStats();
    fillClubLoc();
  },err=>setSync("err","동기화 오류: "+(err.message||err.code))));
  unsubs.push(ccol.onSnapshot(snap=>{
    courses=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.club&&Array.isArray(c.pars)).map(c=>({...c,pars:[...c.pars]}));
    if(!$("scrSetup").hidden) {fillClubList();fillCourseSelects();}
    if(!$("scrCourses").hidden) renderCourses();
  }));
  unsubs.push(scol.onSnapshot(snap=>{
    const t=today(), all=snap.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.date&&x.club);
    all.filter(x=>x.date<t).forEach(x=>scol.doc(x.id).delete());   // 날짜가 지난 일정은 저절로 지운다
    scheds=all.filter(x=>x.date>=t);
    if(!$("scrHome").hidden) renderSched();
  },()=>{}));
  unsubs.push(lcol.onSnapshot(snap=>{
    lessons=snap.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.date&&x.club);
    if(!snap.metadata.hasPendingWrites) lessonSynced();   // 클라우드에 올라간 뒤에만 임시 저장을 지움
    if(!$("scrLesson").hidden&&lessonId&&!lessons.some(y=>y.id===lessonId)) leaveLesson();
    if(!snap.metadata.fromCache||lessons.length) lessonAutoResume();
    if(!$("scrHome").hidden) renderHome();
    if(!$("scrRounds").hidden) renderAllRounds();
    if(!$("scrCourses").hidden&&!clubSel) renderVisitMap();
    fillClubLoc();
  },()=>{}));
  unsubs.push(onSnapshot(doc(fs,"users",user.uid,"settings","app"),snap=>{
    settings=snap.exists()?snap.data():{}; renderSettings();
    if(!$("scrPlay").hidden&&cur&&cur.holes) renderPlay();
    if(!$("scrSetup").hidden) updGhostNote();
  },()=>{}));
  seedCourses(user.uid).catch(()=>{});
  startReqs(user);
}

function authErr(e){
  const c=e&&e.code||"";
  if(c==="auth/unauthorized-domain") return "이 주소가 Firebase ‘승인된 도메인’에 없습니다. Firebase 콘솔 → Authentication → 설정 → 승인된 도메인에 "+location.hostname+" 을(를) 추가해 주세요.";
  if(c==="auth/network-request-failed") return "인터넷 연결을 확인해 주세요.";
  if(c==="auth/popup-closed-by-user"||c==="auth/cancelled-popup-request") return "로그인이 취소되었습니다.";
  return "로그인하지 못했습니다 ("+(c||e.message||"오류")+").";
}
// 로그인할 때마다 구글 계정 고르는 창 (계정이 여러 개인 사람이 엉뚱한 계정으로 들어가지 않게). 로그인 유지와는 상관없음
function gProvider(){ const p=new GoogleAuthProvider(); p.setCustomParameters({prompt:"select_account"}); return p; }
function loginRedirect(){
  $("loginMsg").textContent="구글 로그인 화면으로 이동합니다…";
  signInWithRedirect(auth,gProvider()).catch(e=>$("loginMsg").textContent=authErr(e));
}

/* ---------- 처음 들어온 사람 안내: 앱 속 브라우저(카톡 등) · 홈 화면 설치 ----------
   - 카톡·인스타 같은 앱 안의 브라우저에서는 구글이 로그인을 막는다(disallowed_useragent) → 사파리/크롬으로 넘기기.
     카톡은 kakaotalk://web/openExternal로 바로 넘길 수 있어 처음 한 번 자동으로 시도한다.
   - 아이폰은 홈 화면 앱과 사파리가 로그인을 따로 기억하므로 '먼저 홈 화면에 추가 → 아이콘으로 열어 로그인'을 권한다.
   - 갤럭시(크롬)는 설치 버튼(beforeinstallprompt)으로 한 번에. 안내를 닫은 것은 이 기기에만 기억(localStorage) */
const GATE_UA=navigator.userAgent;
const GATE_IOS=/iPhone|iPad|iPod/.test(GATE_UA)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const GATE_AND=/Android/i.test(GATE_UA);
const GATE_STANDALONE=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
const GATE_INAPP=(([[/KAKAOTALK/i,"카카오톡"],[/NAVER\(inapp|NAVER\//,"네이버"],[/Instagram/,"인스타그램"],[/FBAN|FBAV|FB_IAB/,"페이스북"],[/BAND\//,"밴드"],[/\bLine\//,"라인"],[/DaumApps/,"다음"],[/everytimeApp/,"에브리타임"]].find(([r])=>r.test(GATE_UA)))||[])[1]||null;
const GATE_IC={
  warn:'<svg viewBox="0 0 24 24"><path d="M12 3.5 2.5 20h19L12 3.5zM12 10v4.5M12 17.2v.3"/></svg>',
  phone:'<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 8v6M9 11h6"/></svg>',
  share:'<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M7 11H5.5v9.5h13V11H17"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  dots:'<svg viewBox="0 0 24 24"><path d="M12 5.5v.2M12 12v.2M12 18.5v.2" stroke-width="3"/></svg>',
  x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>'};
let installEvt=null;
addEventListener("beforeinstallprompt",e=>{ e.preventDefault(); installEvt=e; renderGate(); renderInstallNote(); });
addEventListener("appinstalled",()=>{ installEvt=null; try{localStorage.setItem("gsb.installHide","1")}catch(e){} renderInstallNote(); });
function gateOpenExternal(){
  const url=location.href.split("#")[0];
  if(GATE_INAPP==="카카오톡") location.href="kakaotalk://web/openExternal?url="+encodeURIComponent(url);
  else if(GATE_IOS) location.href="x-safari-"+url;
  else location.href="intent://"+url.replace(/^https?:\/\//,"")+"#Intent;scheme=https;package=com.android.chrome;end";
}
function gateCopy(msgEl){
  const url=location.href.split("#")[0], done=()=>msgEl.textContent=`주소를 복사했어요. ${GATE_IOS?"사파리":"크롬"} 주소창에 붙여 넣으세요.`;
  (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(done).catch(()=>{ msgEl.textContent=url });
}
// 설치 방법 (아이폰 / 갤럭시)
function installSteps(){
  return GATE_IOS
    ? `<ol class="steps"><li><span>화면 아래 공유 버튼<small>안 보이면 ⋯ 버튼 → 공유</small></span><span class="ki">${GATE_IC.share}</span></li>
        <li><span>‘홈 화면에 추가’</span><span class="ki">${GATE_IC.plus}</span></li>
        <li><span>오른쪽 위 ‘추가’ → 홈 화면의 스코어북 아이콘으로 열기</span></li></ol>`
    : `<ol class="steps"><li><span>오른쪽 위 메뉴 버튼</span><span class="ki">${GATE_IC.dots}</span></li>
        <li><span>‘홈 화면에 추가’ 또는 ‘앱 설치’</span><span class="ki">${GATE_IC.plus}</span></li>
        <li><span>‘설치’ → 홈 화면의 스코어북 아이콘으로 열기</span></li></ol>`;
}
function installNow(){ if(!installEvt) return; installEvt.prompt(); installEvt.userChoice.finally(()=>{ installEvt=null; renderGate(); renderInstallNote(); }); }
// 로그인 화면 안내
function renderGate(){
  const ib=$("inappBox"), sb=$("installBox"), card=document.querySelector(".logincard"), mobile=GATE_IOS||GATE_AND;
  if(GATE_INAPP){
    const br=GATE_IOS?"사파리":"크롬";
    ib.hidden=false; ib.className="panel gate warn"; $("loginPanel").hidden=true; sb.hidden=true; card.classList.add("short");
    ib.innerHTML=`<h2><span class="gic">${GATE_IC.warn}</span>${GATE_INAPP} 안에서는 로그인이 안 돼요</h2>
      <p>구글 정책 때문에 앱 속 브라우저에서는 구글 로그인이 막혀 있어요. ${br}에서 열어 주세요.</p>
      <div class="row2"><button class="primary" id="gateOpen">${br}로 열기</button><button class="ghost" id="gateCopy">주소 복사</button></div>
      <p class="tip">버튼이 안 되면: 화면 구석의 <b>⋯</b> 메뉴 → <b>‘다른 브라우저로 열기’</b></p>
      <p class="msg" id="gateMsg" role="status"></p>`;
    $("gateOpen").onclick=gateOpenExternal; $("gateCopy").onclick=()=>gateCopy($("gateMsg"));
    return;
  }
  ib.hidden=true; $("loginPanel").hidden=false;
  if(!mobile||GATE_STANDALONE){ sb.hidden=true; card.classList.remove("short"); return; }
  sb.hidden=false;
  if(GATE_IOS){
    // 아이폰: 설치를 먼저 (사파리에서 로그인해도 홈 화면 앱에서 다시 로그인해야 하므로)
    card.classList.add("short"); $("loginPanel").before(sb);
    sb.innerHTML=`<h2><span class="gic">${GATE_IC.phone}</span>홈 화면에 먼저 추가해 주세요</h2>
      <p>아이폰은 홈 화면 앱과 사파리가 로그인을 따로 기억해요. 추가한 아이콘으로 열어서 로그인하면 앱처럼 쓸 수 있어요.</p>${installSteps()}`;
  } else {
    card.classList.add("short"); $("loginPanel").after(sb);
    sb.innerHTML=installEvt
      ? `<h2><span class="gic">${GATE_IC.phone}</span>앱으로 설치하기</h2><p>홈 화면에 아이콘이 생기고, 주소창 없이 앱처럼 열려요.</p><button class="ghost big" id="gateInstall">홈 화면에 설치</button>`
      : `<h2><span class="gic">${GATE_IC.phone}</span>앱으로 설치하기</h2><p>홈 화면에 아이콘이 생기고, 주소창 없이 앱처럼 열려요.</p>${installSteps()}`;
    const b=$("gateInstall"); if(b) b.onclick=installNow;
  }
}
// 홈: 브라우저로 쓰는 중이면 설치 권하는 한 줄 (닫으면 이 기기에서 다시 안 보임)
function renderInstallNote(){
  const el=$("installNote"); if(!el) return;
  let hide=false; try{ hide=localStorage.getItem("gsb.installHide")==="1" }catch(e){}
  if(GATE_STANDALONE||hide||!(GATE_IOS||GATE_AND)){ el.hidden=true; return; }
  el.hidden=false;
  el.innerHTML=`<span class="gic">${GATE_IC.phone}</span><button class="go" id="instGo">홈 화면에 추가하기<small>주소창 없이 앱처럼 열려요 · ${installEvt?"눌러서 설치":"방법 보기"}</small></button><button class="x" id="instX" aria-label="설치 안내 닫기">${GATE_IC.x}</button>`;
  $("instGo").onclick=()=>{ if(installEvt) return installNow();
    showOv(`<div class="ovcard sheet gate"><h2><span class="gic">${GATE_IC.phone}</span>홈 화면에 추가하기</h2>
      ${installSteps()}${GATE_IOS?`<p class="tip">홈 화면 아이콘으로 처음 열 때 <b>한 번 더 로그인</b>해 주세요. 기록은 그대로예요.</p>`:""}
      <div class="row" style="margin-top:18px"><button class="ghost" id="ovClose">닫기</button></div></div>`) };
  $("instX").onclick=()=>{ try{localStorage.setItem("gsb.installHide","1")}catch(e){} el.hidden=true; };
}
renderGate();
// 카톡이면 처음 한 번 바로 외부 브라우저로 넘겨 본다 (안 되면 위 안내가 그대로 남음)
if(GATE_INAPP==="카카오톡"){ try{ if(!sessionStorage.getItem("gsb.kakaoOut")){ sessionStorage.setItem("gsb.kakaoOut","1"); setTimeout(gateOpenExternal,300); } }catch(e){} }

// 앱 공유: 공유 시트(카톡 등)로 주소 보내기, 공유 시트가 없으면 주소 복사
$("shareAppBtn").onclick=async()=>{
  const url=location.origin+location.pathname.replace(/index\.html$/,""), msg=$("shareAppMsg");
  const text="골프 스코어북 앱이에요. 아이폰은 사파리, 갤럭시는 크롬에서 열어 주세요.";
  msg.textContent="";
  if(navigator.share){ try{ await navigator.share({title:"나의 골프 스코어북",text,url}); return }catch(e){ if(e&&e.name==="AbortError") return } }
  try{ await navigator.clipboard.writeText(url); msg.textContent="주소를 복사했어요. 카톡 등에 붙여 넣어 보내세요."; }
  catch(e){ msg.textContent=url; }
};
/* ---------- 요청함: 지인 → 관리자 (골프장 추가·의견·오류) ----------
   requests/{id} = {uid,name,email,type:"course"|"bug"|"idea",club,region,text,status:"new"|"done",reply,createdAt,doneAt,appVer,device}
   보낸 사람은 자기 요청만 읽고, admins/{uid} 문서가 있는 계정(관리자)만 모두 읽고 답을 단다 (firestore.rules) */
const REQ_TYPE={course:"골프장 추가",bug:"불편·오류",idea:"기능 제안"};
let myReqs=[], allReqs=null, allErrs=[], isAdmin=false, reqUser=null, inboxTab="req";
function startReqs(user){
  reqUser=user; isAdmin=false; allReqs=null; allErrs=[]; myReqs=[]; reqsLoaded=false; reqFresh=new Set();
  $("reqRow").hidden=false; $("reqCourseHint").hidden=false; inboxOpen=false; inboxTab="req"; $("adminGroup").hidden=true; renderReqs();
  // 내 UID 줄은 평소엔 숨김 — 관리자 확인에 문제가 있을 때만 보여 줌(원인 찾기용)
  $("myUid").textContent=user.uid; $("adminState").textContent=""; $("uidLine").hidden=true;
  $("uidCopy").onclick=()=>navigator.clipboard&&navigator.clipboard.writeText(user.uid).then(()=>$("uidCopy").textContent="복사됨",()=>{});
  unsubs.push(onSnapshot(query(collection(fs,"requests"),where("uid","==",user.uid)),snap=>{
    myReqs=snap.docs.map(d=>({id:d.id,...d.data()})); if(!(snap.metadata&&snap.metadata.fromCache)) reqsLoaded=true; renderReqs();
  },()=>{}));
  // 관리자 확인: 결과를 앱 정보 칸에 한 줄로 (관리자 문서가 있을 때만)
  getDoc(doc(fs,"admins",user.uid)).then(a=>{
    if(!a.exists()) return; isAdmin=true; $("adminState").textContent="관리자 계정"; $("adminGroup").hidden=false;
    // 관리자는 요청을 받는 사람이라 '요청 · 의견 보내기' 칸과 코스 탭의 '추가 요청' 링크를 숨김
    $("reqRow").hidden=true; $("reqCourseHint").hidden=true;
    unsubs.push(onSnapshot(collection(fs,"errors"),snap=>{ allErrs=snap.docs.map(d=>({id:d.id,...d.data()})); renderReqs(); },()=>{}));
    unsubs.push(onSnapshot(collection(fs,"requests"),snap=>{ allReqs=snap.docs.map(d=>({id:d.id,...d.data()})); renderReqs(); },
      e=>{ $("adminState").textContent="관리자 계정 · 요청함을 읽지 못함 ("+(e&&e.code||"오류")+")"; $("uidLine").hidden=false; }));
  }).catch(e=>{ $("adminState").textContent="관리자 확인 오류 ("+(e&&e.code||e&&e.message||"오류")+")"; $("uidLine").hidden=false; });
}
const reqDate=t=>{const d=new Date(t||0); return `${d.getMonth()+1}.${d.getDate()}`};
const reqTitle=r=>r.type==="course"?(r.club||"골프장")+(r.region?` · ${r.region}`:""):(r.text||"").split("\n")[0];
/* 답변 알림 (보낸 사람): 관리자가 완료 표시·답변을 하면 ≡ 버튼에 빨간 점, 더보기의 그 요청에 '새 답변'.
   본 것은 이 폰에만 기억(gsb.reqSeen = {요청id: doneAt}). 처음 켠 폰은 지금까지의 답변을 모두 본 것으로 시작 */
let reqFresh=new Set(), reqsLoaded=false;
const reqStamp=r=>r.status==="done"?(r.doneAt||1):0;
function reqSeenMap(){ try{ return JSON.parse(localStorage.getItem("gsb.reqSeen")||"null") }catch(e){ return null } }
function reqUnseen(){
  if(!reqsLoaded) return [];   // 내 요청을 서버에서 받기 전에는 기준을 만들지 않음
  let m=reqSeenMap();
  if(!m){ m={}; myReqs.forEach(r=>{ if(reqStamp(r)) m[r.id]=reqStamp(r) }); try{ localStorage.setItem("gsb.reqSeen",JSON.stringify(m)) }catch(e){} }
  return myReqs.filter(r=>reqStamp(r)&&m[r.id]!==reqStamp(r));
}
// 더보기를 열면: 새 답변 표시를 붙여 보여 주고, 본 것으로 기록
function markReqSeen(){
  const un=reqUnseen();
  if(!un.length){ if(reqFresh.size){ reqFresh=new Set(); renderReqs(); } return; }
  reqFresh=new Set(un.map(r=>r.id));
  const m=reqSeenMap()||{}; un.forEach(r=>m[r.id]=reqStamp(r)); try{ localStorage.setItem("gsb.reqSeen",JSON.stringify(m)) }catch(e){}
  renderReqs();
}
function reqRow(r,admin){
  const st=!admin&&reqFresh.has(r.id)?`<span class="rst fresh">새 답변</span>`:r.status==="done"?`<span class="rst done">${r.reply?"답변 완료":"반영됨"}</span>`:`<span class="rst new">${admin?"새 요청":"확인 중"}</span>`;
  const body=r.type==="course"?(r.text||""):(r.text||"").split("\n").slice(1).join("\n");
  return `<div class="rq"><div class="top"><span class="rtype">${REQ_TYPE[r.type]||"요청"}</span><b>${esc(reqTitle(r))}</b>${st}</div>
    <span class="meta">${reqDate(r.createdAt)}${admin?` · ${esc(r.name||"")}${r.email?` (${esc(r.email)})`:""}${r.appVer?` · ${esc(r.appVer)}`:""}`:""}</span>
    ${body.trim()?`<p>${esc(body.trim())}</p>`:""}
    ${r.reply?`<div class="reply"><small>관리자 답변</small>${esc(r.reply)}</div>`:""}
    ${admin?`<div class="acts">${r.status==="done"?`<button class="ghost" data-rq-undo="${r.id}">다시 열기</button>`:`<button class="ghost" data-rq-done="${r.id}">완료 표시</button>`}<button class="ghost" data-rq-reply="${r.id}">${r.reply?"답변 고치기":"답변 달기"}</button></div>`:""}</div>`;
}
function renderReqs(){
  const mine=[...myReqs].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  $("myReqs").innerHTML=mine.length?`<div class="rlist">${mine.slice(0,10).map(r=>reqRow(r,false)).join("")}</div>`:"";
  const ap=$("adminPanel");
  // 빨간 점: 관리자는 새 요청, 보낸 사람은 아직 안 본 답변
  const unseen=reqUnseen().length;
  const dot=(n,label)=>{ $("menuBtn").classList.toggle("dot",n>0); $("menuBtn").setAttribute("aria-label",n?`메뉴 (더보기) · ${label}`:"메뉴 (더보기)");
    $("mailBadge").hidden=!n; $("mailBadge").textContent=n>9?"9+":n; $("mailBtn").setAttribute("aria-label",n?`요청함 · ${label}`:"요청함");
    $("reqRowBadge").hidden=!unseen; $("reqRowBadge").textContent=`새 답변 ${unseen}`; };
  if(!isAdmin||!allReqs){ ap.hidden=true; dot(unseen,`새 답변 ${unseen}개`); return; }
  const list=[...allReqs].sort((a,b)=>(a.status==="done")-(b.status==="done")||(b.createdAt||0)-(a.createdAt||0)), nNew=list.filter(r=>r.status!=="done").length;
  ap.hidden=true; dot(nNew+unseen,[nNew?`새 요청 ${nNew}개`:"",unseen?`새 답변 ${unseen}개`:""].filter(Boolean).join(" · "));
  if(inboxOpen&&!$("ov").hidden&&$("inboxBox")) drawInbox();
}
// 오류 기록을 같은 문구끼리 묶기 (많이 난 것 먼저)
function errGroups(){
  const m=new Map();
  allErrs.forEach(e=>{ const g=m.get(e.msg)||{msg:e.msg,n:0,last:0,u:new Set(),vers:new Set(),devs:new Set(),src:e.src,scr:e.screen};
    g.n++; g.last=Math.max(g.last,e.at||0); g.u.add(e.uid); if(e.appVer) g.vers.add(e.appVer); if(e.device) g.devs.add(e.device); m.set(e.msg,g) });
  return [...m.values()].map(g=>({...g,users:g.u.size})).sort((a,b)=>b.last-a.last);
}
// 받은 요청함 창 (관리자): 새 요청 먼저, 완료 표시·답변
let inboxOpen=false;
function drawInbox(){
  const list=[...(allReqs||[])].sort((a,b)=>(a.status==="done")-(b.status==="done")||(b.createdAt||0)-(a.createdAt||0)), nNew=list.filter(r=>r.status!=="done").length;
  const keep=$("inboxBox")?$("inboxBox").scrollTop:0;
  const errBody=errGroups().map(g=>`<div class="rq"><div class="top"><span class="rtype">${g.n}회</span><b class="wrap">${esc(g.msg)}</b></div>
      <span class="meta">${reqDate(g.last)} 마지막 · ${g.users}명 · ${esc([...g.vers].join(", "))} · ${esc([...g.devs].join(", "))}${g.scr?` · ${esc(g.scr)}`:""}</span>
      ${g.src?`<p class="errsrc">${esc(g.src)}</p>`:""}</div>`).join("");
  showOv(`<div class="ovcard sheet inbox"><div class="adminh"><h2>받은 요청함</h2>${nNew?`<span class="cnt">새 요청 ${nNew}</span>`:""}</div>
    <div class="seg full" id="inboxTabs" style="margin-top:4px"><button data-t="req" class="${inboxTab==="req"?"on":""}">요청 ${list.length}</button><button data-t="err" class="${inboxTab==="err"?"on":""}">오류 기록 ${allErrs.length}</button></div>
    <div id="inboxBox">${inboxTab==="err"
      ?(allErrs.length?`<div class="rlist">${errBody}</div><button class="ghost" id="errClear" style="margin-top:12px;width:100%">오류 기록 모두 지우기</button>`:`<p class="note" style="margin:12px 0 0">기록된 오류가 없어요. 지인 폰에서 앱 오류가 나면 자동으로 여기에 쌓여요.</p>`)
      :(list.length?`<div class="rlist">${list.slice(0,50).map(r=>reqRow(r,true)).join("")}</div>`:`<p class="note" style="margin:12px 0 0">아직 받은 요청이 없어요.</p>`)}</div>
    <div class="row" style="margin-top:12px"><button class="ghost" id="inboxClose">닫기</button></div></div>`);
  $("inboxBox").scrollTop=keep;
  $("inboxClose").onclick=()=>{ inboxOpen=false; closeOv(); };
  $("inboxTabs").querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{ inboxTab=b.dataset.t; drawInbox(); });
  if($("errClear")) $("errClear").onclick=()=>{ if(!confirm("오류 기록을 모두 지울까요?")) return; allErrs.forEach(e=>bg(()=>deleteDoc(doc(fs,"errors",e.id)))); };
  const ap=$("inboxBox");
  ap.querySelectorAll("[data-rq-done]").forEach(b=>b.onclick=()=>bg(()=>updateDoc(doc(fs,"requests",b.dataset.rqDone),{status:"done",doneAt:Date.now()})));
  ap.querySelectorAll("[data-rq-undo]").forEach(b=>b.onclick=()=>bg(()=>updateDoc(doc(fs,"requests",b.dataset.rqUndo),{status:"new"})));
  ap.querySelectorAll("[data-rq-reply]").forEach(b=>b.onclick=()=>{ inboxOpen=false; reqReplyOv(allReqs.find(r=>r.id===b.dataset.rqReply)); });
}
function reqReplyOv(r){
  if(!r) return;
  showOv(`<div class="ovcard sheet"><h2 style="margin:0">답변 달기</h2><p class="note" style="margin:0">${esc(REQ_TYPE[r.type]||"")} · ${esc(reqTitle(r))} · ${esc(r.name||"")}</p>
    <div class="reqform"><textarea id="rqReply" maxlength="1000" placeholder="예: 추가했어요! 앱을 껐다 켜면 코스 목록에 보여요.">${esc(r.reply||"")}</textarea></div>
    <div class="row" style="margin-top:14px"><button class="primary" id="rqSave">저장하고 완료 표시</button><button class="ghost" id="ovClose">닫기</button></div></div>`);
  const back=()=>{ inboxOpen=true; drawInbox(); };
  $("ovClose").onclick=back;
  $("rqSave").onclick=()=>{ const t=$("rqReply").value.trim(); r.reply=t; r.status="done"; bg(()=>updateDoc(doc(fs,"requests",r.id),{reply:t,status:"done",doneAt:Date.now()})); back(); };
}
function reqFormOv(type){
  let tp=type;
  const draw=()=>{
    showOv(`<div class="ovcard sheet"><h2 style="margin:0">${tp==="course"?"골프장 추가 요청":"의견 보내기"}</h2>
      <div class="reqform">
        <div class="seg full" id="rqType">${Object.entries(REQ_TYPE).map(([k,n])=>`<button data-t="${k}" class="${k===tp?"on":""}">${n}</button>`).join("")}</div>
        ${tp==="course"
          ?`<label>골프장 이름<input id="rqClub" maxlength="60" placeholder="예: 리베라CC" autocomplete="off"></label>
            <label><span>지역 <small style="font-weight:500;color:var(--t4)">(아는 만큼)</small></span><input id="rqRegion" maxlength="40" placeholder="예: 경기 화성" autocomplete="off"></label>
            <label><span>메모 <small style="font-weight:500;color:var(--t4)">(코스 이름, 홈페이지 등)</small></span><textarea id="rqText" maxlength="1000" style="min-height:80px"></textarea></label>`
          :`<label>${tp==="bug"?"어떤 점이 불편했나요?":"어떤 기능이 있으면 좋을까요?"}<textarea id="rqText" maxlength="1000" placeholder="${tp==="bug"?"예: 7번 홀에서 다음 홀을 눌렀는데 화면이 멈췄어요":"예: 동반자 스코어도 같이 적고 싶어요"}"></textarea></label>`}
      </div>
      <p class="msg err" id="rqMsg" role="status"></p>
      <div class="row" style="margin-top:6px"><button class="primary" id="rqSend">보내기</button><button class="ghost" id="ovClose">닫기</button></div></div>`);
    $("rqType").querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{ tp=b.dataset.t; draw(); });
    $("rqSend").onclick=send;
  };
  const send=async()=>{
    const club=($("rqClub")?.value||"").trim(), region=($("rqRegion")?.value||"").trim(), text=($("rqText")?.value||"").trim();
    if(tp==="course"?!club:!text){ $("rqMsg").textContent=tp==="course"?"골프장 이름을 적어 주세요.":"내용을 적어 주세요."; return; }
    if(!reqUser) return;
    const r={uid:reqUser.uid,name:(reqUser.displayName||"").slice(0,40),email:(reqUser.email||"").slice(0,100),type:tp,club,region,text,status:"new",createdAt:Date.now(),appVer:APP_VERSION,device:/iPhone|iPad/.test(navigator.userAgent)?"iPhone":/Android/.test(navigator.userAgent)?"Android":"기타"};
    $("rqSend").disabled=true;
    try{ await setDoc(doc(collection(fs,"requests")),r); openReqSheet(); notifyAdmin(r); }
    catch(e){ $("rqSend").disabled=false; $("rqMsg").textContent="보내지 못했어요. 인터넷 연결을 확인해 주세요."; }
  };
  draw();
}
// 관리자 텔레그램 알림 (실패해도 요청은 이미 저장됨)
// 결과는 요청 칸 아래 한 줄로 알려 준다 (알림이 안 갈 때 이유를 바로 알 수 있게)
function notifyAdmin(r){
  const u=auth&&auth.currentUser, msg=t=>{ const m=$("reqMsg"); if(m) m.textContent=t };
  msg("보냈어요.");
  if(!u||!u.getIdToken) return;
  u.getIdToken().then(t=>fetch(NOTIFY_URL,{method:"POST",headers:{"Authorization":"Bearer "+t,"Content-Type":"application/json"},
    body:JSON.stringify({type:r.type,club:r.club,region:r.region,text:r.text,appVer:r.appVer,device:r.device})}))
    .then(async res=>{ if(res.ok) msg("보냈어요. 관리자에게 알림이 갔어요."); else msg(`보냈어요. (관리자 알림 실패 ${res.status}${(t=>t?": "+t:"")(await res.text().catch(()=>""))})`); })
    .catch(e=>msg(`보냈어요. (관리자 알림 실패: ${e&&e.message||"연결 안 됨"})`));
}
// 요청 · 의견 창: #reqPanel을 창 안으로 옮겨 보여 준다. 열면 새 답변은 본 것으로
function openReqSheet(){
  showOv(`<div class="ovcard sheet reqsheet"><div class="gtop2"><h2>요청 · 의견</h2><button class="iconbtn" id="ovClose" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div id="reqSlot"></div></div>`);
  $("reqSlot").appendChild($("reqPanel")); markReqSeen();
}
$("reqRow").onclick=openReqSheet;
$("mailBtn").onclick=()=>{ if(isAdmin&&allReqs){ inboxOpen=true; drawInbox(); } else openReqSheet(); };
$("reqCourseBtn").onclick=()=>reqFormOv("course");
$("reqIdeaBtn").onclick=()=>reqFormOv("idea");
$("reqCourseLink").onclick=()=>reqFormOv("course");
/* ---------- 오류 자동 보고 ----------
   앱에서 오류가 나면 errors/{id} = {uid,msg,src,screen,appVer,device,at}로 남긴다 (관리자만 읽음, firestore.rules).
   같은 오류는 한 번만, 한 번 켤 때 최대 5개. 로그인 전·인터넷 문제·브라우저 확장 등 잡음은 뺀다 */
const errSent=new Set();
const ERR_SKIP=/ResizeObserver|Script error|network|Failed to fetch|Load failed|NetworkError|offline|unavailable|permission-denied|AbortError|cancelled/i;
function reportErr(msg,src){
  try{
    msg=String(msg||"").slice(0,300); src=String(src||"").slice(0,300);
    if(!msg||!fs||!curUid||ERR_SKIP.test(msg)||errSent.has(msg)||errSent.size>=5) return;
    errSent.add(msg);
    const scr=(document.querySelector("section.screen:not([hidden])")||{}).id||"";
    setDoc(doc(collection(fs,"errors")),{uid:curUid,msg,src,screen:scr.slice(0,20),appVer:APP_VERSION,
      device:/iPhone|iPad/.test(navigator.userAgent)?"iPhone":/Android/.test(navigator.userAgent)?"Android":"기타",at:Date.now()}).catch(()=>{});
  }catch(e){}
}
addEventListener("error",e=>{ if(e&&e.message) reportErr(e.message,(e.filename||"").split("/").pop()+":"+(e.lineno||"")+":"+(e.colno||"")) });
addEventListener("unhandledrejection",e=>{ const r=e&&e.reason; reportErr(r&&(r.message||r.code)||String(r),r&&r.stack?String(r.stack).split("\n").slice(0,2).join(" | "):"") });

/* ---------- 처음 온 사람 환영 안내 (한 번만) ----------
   라운드가 하나도 없는 계정이 이 폰에서 처음 열 때만. 치는 방향도 여기서 바로 고른다. 닫은 것은 이 폰에만 기억 */
let welcomeChecked=false;
function maybeWelcome(snap){
  if(welcomeChecked||!snap||(snap.metadata&&snap.metadata.fromCache)) return;
  welcomeChecked=true;
  let seen=false; try{ seen=localStorage.getItem("gsb.welcomed")==="1" }catch(e){}
  if(seen||rounds.length) return;
  try{ localStorage.setItem("gsb.welcomed","1") }catch(e){}
  setTimeout(welcomeOv,400);
}
// 사용법: 실제 화면 그림(라이트/다크) + 짧은 설명. 처음 온 사람에게 한 번 자동으로, 더보기 → '라운드 기록하는 법'으로 언제든
const GIMG=(n,h)=>`<picture><source media="(prefers-color-scheme: dark)" srcset="images/guide/${n}-dark.jpg"><img src="images/guide/${n}-light.jpg" width="780" height="${h}" alt="" loading="lazy"></picture>`;
function welcomeOv(){ guideOv(true) }
$("guideBtn").onclick=()=>guideOv(false);
function guideOv(first){
  showOv(`<div class="ovcard sheet guide">
    <div class="gtop"><h2>${first?`${userName?userName+"님, ":""}반가워요`:"라운드 기록하는 법"}</h2><button class="iconbtn" id="gX" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="gbody" id="gBody">
      ${first?`<p class="glead">라운드 기록하는 법을 1분이면 볼 수 있어요. 아래로 넘겨 보세요.</p>
      <div class="handrow gcard"><span>먼저, 치는 방향<small>구질 버튼 순서가 바뀌어요 · 더보기에서 언제든 변경</small></span>
        <div class="seg" data-pick="hand" role="radiogroup" aria-label="치는 방향"><button data-v="L" role="radio">좌타</button><button data-v="R" role="radio">우타</button></div></div>
      <div class="handrow gcard tworow"><span>주로 치는 티<small>새 라운드에 먼저 골라 둬요 · 라운드마다 바꿀 수 있어요</small></span>
        <div class="seg" data-pick="tee" role="radiogroup" aria-label="기본 티"><button data-v="Blue" role="radio">블루</button><button data-v="White" role="radio">화이트</button><button data-v="Red" role="radio">레드</button></div></div>`:""}
      <section><h3><i>1</i>새 라운드 시작</h3>
        <p>홈 아래 초록 <b>＋</b> 버튼을 누르면 '새 라운드' 화면이 열려요.</p></section>
      <section><h3><i>2</i>기록 방식 고르기</h3>${GIMG("g1-setup",654)}
        <ul><li><b>상세 기록</b> <em>추천</em> — 라운드하면서 홀마다 티샷·벌타·퍼팅까지. 분석·배지·고스트 대결에 모두 쓰여요.</li>
          <li><b>타수만</b> — 홀마다 타수와 메모만. 라운드 중에도, 지난 라운드를 넣을 때도 써요. 분석에는 스코어만 들어가요.</li>
          <li><b>총 타수</b> — 합계 타수만.</li>
          <li><b>18홀 / 9홀</b> — 9홀은 기록만 남고 통계에서는 빠져요.</li></ul></section>
      <section><h3><i>3</i>날짜 · 골프장 · 코스</h3>
        <ul><li><b>날짜</b>: 오늘이면 바로 시작, 다음 날짜면 <b>골프 일정</b>으로 저장돼요(홈에 D-day, 당일에 '라운드 시작').</li>
          <li><b>골프장</b>: 이름 일부를 쓰면 목록에서 골라요. 전반·후반 코스를 고르면 홀별 파가 자동으로 들어가요.</li>
          <li>티·고스트·미션·동반자는 안 골라도 돼요.</li></ul></section>
      <section><h3><i>4</i>홀마다 기록 (상세 기록)</h3>
        <div class="gtip">처음부터 <b>파 · 2퍼트 · 페어웨이 · 직진</b>이 채워져 있어요. <b>평범한 홀은 '다음 홀'만</b> 누르고, 다른 것만 바꾸세요. 자동으로 저장돼요.</div>
        ${GIMG("g5-next",196)}
        <p>위 숫자 줄로 다른 홀에 갈 수 있고, 홀 카드에 파·거리와 그 홀의 내 지난 기록이 보여요.</p>${GIMG("g2-hole",630)}
        <p><b>티샷</b> (파4·5): 공이 페어웨이에 갔는지, 그리고 공이 날아간 모양(구질)을 눌러요.</p>${GIMG("g3-tee",443)}
        <p><b>벌타 · 퍼팅 · 스코어</b>: OB·해저드는 ＋, 퍼팅 수를 누르고, 스코어는 벌타까지 포함한 타수예요.</p>${GIMG("g4-score",778)}
        <p>18번 홀에서는 버튼이 <b>라운드 완료</b>로 바뀌어요. 중간에 앱을 닫아도 홈에서 '이어서 기록'할 수 있어요.</p></section>
      <section><h3><i>5</i>타수만 기록할 때</h3>
        <p>오늘 라운드는 홀 화면에서 스코어와 메모만 넣고 '다음 홀'. 홀마다 바로 저장돼요.</p>${GIMG("g6-score",706)}
        <p>지난 라운드는 홀을 고르고 점수 버튼을 누르면 다음 홀로 넘어가요. 다 넣으면 <b>라운드 저장</b>.</p></section>
      <section><h3><i>6</i>다 치고 나면</h3>
        <p>라운드 기록에서 스코어카드·샷 요약·공유 이미지를, <b>분석</b> 탭에서 평균 스코어와 타수를 잃는 곳을 볼 수 있어요.</p></section>
    </div>
    <div class="row gfoot">${first?`<button class="primary" id="wStart">첫 라운드 시작</button><button class="ghost" id="ovClose">둘러보기</button>`:`<button class="ghost" id="ovClose">닫기</button>`}</div></div>`);
  $("gX").onclick=closeOv;
  if(first){
    paintPicks();
    $("wStart").onclick=()=>{ closeOv(); const f=document.querySelector("[data-tab=new],#fabTab,.fabbtn"); if(f) f.click(); };
  }
}
/* ---------- 개인정보 안내 · 계정 삭제 ---------- */
function privacyOv(){
  showOv(`<div class="ovcard sheet priv"><h2 style="margin:0">개인정보 안내</h2><div class="pbody">
    <div><h3>무엇을 저장하나요</h3><ul>
      <li>구글 계정의 이름·이메일 (로그인, 요청함 표시용)</li>
      <li>내가 입력한 라운드 기록 (스코어·샷·메모·동반자 이름), 코스, 골프 일정, 앱 설정</li>
      <li>요청·의견 보내기로 보낸 글</li></ul></div>
    <div><h3>어디에, 누가 보나요</h3><p>Google Firebase(클라우드)에 저장되고, <b>내 계정만</b> 읽고 쓸 수 있어요. 관리자도 내 라운드 기록은 볼 수 없고, 내가 보낸 요청 글과 이름·이메일만 봅니다. 화면 설정 몇 가지(보던 탭 등)는 이 폰에만 남아요.</p></div>
    <div><h3>밖으로 나가는 정보</h3><ul>
      <li>날씨: 골프장 위치(좌표)와 날짜만 Open-Meteo에 보냄</li>
      <li>골프장 위치 찾기: 골프장 이름만 OpenStreetMap(Photon)에 보냄</li>
      <li>캘린더 추가·요청 알림: Cloudflare를 거쳐 전달만 하고 저장하지 않음</li>
      <li>광고·추적 도구는 쓰지 않아요</li></ul></div>
    <div><h3>지우고 싶으면</h3><p>더보기 맨 아래 <b>계정 삭제</b>에서 내 기록을 모두 지울 수 있어요. 지우기 전에 더보기 → 백업에서 CSV로 저장해 둘 수 있어요.</p></div>
    <div><h3>문의</h3><p>더보기 → 요청 · 의견 보내기</p></div>
    <div><h3>출처</h3><p>사진 Unsplash · 날씨 Open-Meteo.com (CC BY 4.0) · 골프장 위치 © OpenStreetMap 기여자 (ODbL) · 지도 경계 통계청(southkorea-maps)·Natural Earth · 글꼴 Pretendard (OFL)</p></div>
  </div><div class="row" style="margin-top:14px"><button class="ghost" id="ovClose">닫기</button></div></div>`);
}
document.querySelectorAll(".privlink").forEach(b=>b.onclick=privacyOv);
// 계정 삭제: '삭제'를 직접 써야 진행. 라운드·코스·일정·설정·보낸 요청·계정 문서를 지우고 로그인 계정도 지운다
$("delAcctBtn").onclick=()=>{
  if(!curUid) return;
  showOv(`<div class="ovcard sheet"><h2 style="margin:0">내 기록 전부 삭제</h2><div class="delform">
    <ul><li>라운드 ${rounds.length}개</li><li>코스 ${courses.length}개 · 골프 일정 · 앱 설정</li><li>보낸 요청 ${myReqs.length}개</li></ul>
    <p class="note" style="margin:0">지운 기록은 <b>되돌릴 수 없어요.</b> 필요하면 먼저 CSV로 백업하세요.</p>
    <button id="delBackup">CSV로 먼저 백업</button>
    <label style="display:grid;gap:6px;font-size:14px;font-weight:600;color:var(--t2)"><span>확인을 위해 <b>삭제</b>라고 써 주세요</span><input id="delConfirm" autocomplete="off" placeholder="삭제"></label>
    <p class="msg err" id="delMsg" role="status"></p></div>
    <div class="row" style="margin-top:10px"><button class="danger" id="delGo" disabled>전부 삭제</button><button class="ghost" id="ovClose">취소</button></div></div>`);
  $("delBackup").onclick=()=>$("exportBtn").click();
  $("delConfirm").oninput=e=>{ $("delGo").disabled=e.target.value.trim()!=="삭제" };
  $("delGo").onclick=async()=>{
    const uid=curUid, msg=t=>$("delMsg").textContent=t;
    $("delGo").disabled=true; $("ovClose").disabled=true; msg("지우는 중…");
    try{
      const refs=[];
      for(const c of ["rounds","courses","schedules","lessons","settings"]) (await getDocsFromServer(collection(fs,"users",uid,c))).docs.forEach(d=>refs.push(d.ref));
      for(let i=0;i<refs.length;i+=400){ const b=writeBatch(fs); refs.slice(i,i+400).forEach(r=>b.delete(r)); await b.commit(); }
      for(const r of myReqs) await deleteDoc(doc(fs,"requests",r.id)).catch(()=>{});
      await deleteDoc(doc(fs,"users",uid));
    }catch(e){ msg("지우지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요. ("+(e.code||e.message||"오류")+")"); $("delGo").disabled=false; $("ovClose").disabled=false; return; }
    // 로그인 계정 삭제: 오래전에 로그인했으면 구글이 거절함 → 기록은 이미 지웠으니 로그아웃만
    try{ await deleteUser(auth.currentUser); }catch(e){ try{ await signOut(auth) }catch(_){} }
    closeOv(); try{ localStorage.clear() }catch(e){}
  };
};
// 베타 주소(/beta/)로 열면 화면 위에 '베타' 표시 — 기록은 정식과 같은 계정에 저장되니 조심
if(location.pathname.includes("/beta/")){ const t=document.createElement("div"); t.className="betatag"; t.textContent="베타 · 실제 기록에 저장돼요"; document.body.appendChild(t); }
(function boot(){ try{ bootInner(); }catch(e){ setSync("err","시작 오류: "+(e.message||e)); show("Login"); splashDone(); $("loginMsg").textContent="앱을 시작하지 못했습니다: "+(e.message||e); } })();
function bootInner(){
  if(!firebaseConfig || !firebaseConfig.apiKey){
    setSync("err","설정 필요"); show("Login"); splashDone(); $("loginBtn").disabled=true; $("loginRedirectBtn").hidden=true;
    $("loginMsg").textContent="Firebase 설정값이 아직 없습니다. firebase-config.js 에 설정값을 넣어 주세요."; return;
  }
  const app=initializeApp(firebaseConfig);
  fs=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
  auth=getAuth(app);
  getRedirectResult(auth).catch(e=>{ $("loginMsg").textContent=authErr(e); });
  onAuthStateChanged(auth,user=>{
    if(user){ start(user); }
    else { unsubs.forEach(u=>u()); unsubs=[]; rcol=null; ccol=null; scol=null; lcol=null; curUid=null; rounds=[]; courses=[]; scheds=[]; lessons=[]; cur=null; settings={};
      setSync("","로그인 필요"); show("Login"); splashDone(); }
  });
  $("loginBtn").onclick=async()=>{
    $("loginMsg").textContent="";
    try{ await signInWithPopup(auth,gProvider()); }
    catch(e){
      const c=e&&e.code||"";
      // 홈 화면 앱(아이폰)에서 팝업이 막히면 페이지 이동(redirect) 방식으로 다시 시도
      if(["auth/popup-blocked","auth/operation-not-supported-in-this-environment","auth/web-storage-unsupported"].includes(c)) loginRedirect();
      else $("loginMsg").textContent=authErr(e);
    }
  };
  $("loginRedirectBtn").onclick=loginRedirect;
  $("logoutBtn").onclick=async()=>{ await flush(); await signOut(auth); };
}
