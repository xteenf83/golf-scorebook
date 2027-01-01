"use strict";
// 공통: 상수·도우미 함수·라운드 계산·저장
const $ = id => document.getElementById(id);
const DEFAULT_PARS = [4,4,3,5,4,4,3,4,5];
const SCORE_OPTS = [[-2,"이글"],[-1,"버디"],[0,"파"],[1,"보기"],[2,"더블"],[3,"트리플"],[4,"쿼드"],[5,"+5"]];
const SHAPES = [["hook","훅","↷ 크게 우"],["draw","드로우","↗ 살짝 우"],["straight","스트레이트","↑ 직진"],["fade","페이드","↖ 살짝 좌"],["slice","슬라이스","↶ 크게 좌"],["push","푸시","← 좌로 직진"],["pull","풀","→ 우로 직진"]];
/* 미스샷(토핑·뱀샷·쪼루 등): 헤드 어디에 맞았는지만 기록. 구질 칸(shape)에 새 값으로 저장 → 저장 형식 그대로.
   통계: 구질·방향(왼쪽/오른쪽)에서 빼고, 페어웨이 안착률에서는 공이 페어웨이에 멈췄어도 '미스'로 센다 */
const MISS_SHOTS = [["mtoe","토","토 미스"],["mlow","아래","아래 맞음"],["mheel","힐","힐 미스"]];
SHAPES.push(...MISS_SHOTS.map(([k,,n])=>[k,n,"미스샷"]));
const SHAPE_NAME = Object.fromEntries(SHAPES.map(s=>[s[0],s[1]]));
const isMis=h=>!!h&&MISS_SHOTS.some(m=>m[0]===h.shape);
const fwHit=h=>h.fw==="H"&&!isMis(h), fwSide=(h,k)=>h.fw===k&&!isMis(h);
// 홀 화면 구질 버튼: 공이 가는 방향대로 왼쪽→오른쪽 한 줄 (좌타 기준). 가운데 셋은 곧게 가는 공, 바깥은 휘는 공
// [키, 짧은 이름, 공 궤적(아래 가운데에서 출발)]
const SHAPE_ROW = [
  ["slice","슬라이스","M12 22 C12 13 9 7 3 5"],
  ["fade","페이드","M12 22 C12 13 11 8 8 3"],
  ["push","푸시","M12 22 L7 3"],
  ["straight","직진","M12 22 L12 3"],
  ["pull","풀","M12 22 L17 3"],
  ["draw","드로우","M12 22 C12 13 13 8 16 3"],
  ["hook","훅","M12 22 C12 13 15 7 21 5"]];
// 치는 손: settings.hand "R"이면 우타, 없거나 "L"이면 좌타(기존 계정 그대로). 새 계정은 처음 로그인할 때 "R"로 저장(seedCourses).
// 구질 이름(슬라이스·훅)은 저장 값 그대로 두고, 화면에서 '공이 가는 방향' 순서와 그림만 좌우로 뒤집는다
const isRighty=()=>settings.hand==="R";
const handName=()=>isRighty()?"우타":"좌타";
const mirrorPath=d=>d.replace(/([MLC ])(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g,(m,c,x,y)=>`${c}${24-+x} ${y}`);
const shapeRow=()=>isRighty()?[...SHAPE_ROW].reverse().map(([k,n,d])=>[k,n,mirrorPath(d)]):SHAPE_ROW;
const TEE_ORDER = ["Black","Gold","Blue","Green","White","Yellow","Silver","Red","Lady"];
// 티 순서: 긴 티부터 (골프장마다 Gold 등의 위치가 달라서 이름이 아니라 합계 거리로 정렬)
const teeLen = a => {const v=a.filter(x=>x!=null);return v.length?v.reduce((x,y)=>x+y,0)/v.length:0};   // 빈 홀은 빼고 평균
const teesOf = dist => dist&&typeof dist==="object" ? Object.keys(dist).filter(t=>Array.isArray(dist[t])).sort((a,b)=>teeLen(dist[b])-teeLen(dist[a])||TEE_ORDER.indexOf(a)-TEE_ORDER.indexOf(b)) : [];
const DEFAULT_TEE = "White";
// 화면에 보이는 티 이름 (저장 값은 영어 그대로)
const TEE_KO = {Black:"블랙",Gold:"골드",Blue:"블루",Green:"그린",White:"화이트",Yellow:"옐로",Silver:"실버",Red:"레드",Lady:"레이디"};
const teeKo = t => TEE_KO[t]||t;
// 라운드 전반·후반의 코스 찾기 (courseId가 없던 예전 기록은 골프장+코스명으로)
const courseOf = (r,half) => half&&(courses.find(c=>c.id===half.courseId)||courses.find(c=>c.club===r.club&&c.name===half.course))||null;
// 고른 코스들의 거리 데이터에 있는 티 (긴 티부터). 거리 데이터가 없으면 흔한 티 목록
function teeChoices(cs, keep){
  const len={}; cs.forEach(c=>c&&teesOf(c.dist).forEach(t=>{len[t]=Math.max(len[t]||0,teeLen(c.dist[t]))}));
  let ts=Object.keys(len).sort((a,b)=>len[b]-len[a]||TEE_ORDER.indexOf(a)-TEE_ORDER.indexOf(b));
  if(!ts.length) ts=["Black","Blue","White","Yellow","Red"];
  if(keep&&!ts.includes(keep)) ts.push(keep);
  return ts;
}
// 내 기본 티(더보기에서 고름). 코스에 그 티가 없으면 비슷한 이름, 그것도 없으면 길이 순서로 가까운 티
const myTee=()=>settings.tee||DEFAULT_TEE;
const TEE_LIKE={Blue:["Back","Champion","Black"],White:["Regular"],Red:["Ladies","Lady"]};
function prefTee(ts){ const p=myTee(); if(ts.includes(p)) return p;
  const a=(TEE_LIKE[p]||[]).find(t=>ts.includes(t)); if(a) return a;
  return p==="Blue"?ts[0]:p==="Red"?ts[ts.length-1]:ts[Math.floor((ts.length-1)/2)] }
function fillTeeSelect(sel, cs, want, allowNone){
  const ts=teeChoices(cs, want);
  sel.innerHTML=(allowNone?`<option value="">(모름)</option>`:"")+ts.map(t=>`<option value="${esc(t)}">${esc(teeKo(t))}</option>`).join("");
  sel.value = want&&ts.includes(want) ? want : allowNone&&!want ? "" : prefTee(ts);
}
const FW = [["L","왼쪽 미스"],["H","페어웨이"],["R","오른쪽 미스"]];

let rcol=null, ccol=null, rounds=[], courses=[], cur=null, hole=0, range=5;
let saving=false, dirty=false, saveTimer=null, pendingDel=null;

function today(){const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
/* 저장 상태: 모든 화면 오른쪽 위 구름 아이콘 (✓ 저장됨 · ↑ 저장 중 · 빗금 오프라인 · ! 오류).
   오프라인·오류일 때는 옆에 짧은 글을 함께 보이고, 아이콘을 누르면 상태 글을 잠깐 보여 준다. */
const CLOUD_MK={ok:"M9.3 13.9l2 2 3.6-3.7",busy:"M12 16.2v-4.6M9.8 13.6 12 11.4l2.2 2.2",off:"M4.5 5l15 15",err:"M12 10.6v3.2M12 16.2v.1"};
let lastSync=["","연결 중…"];
function setSync(s,t){
  lastSync=[s,t]; const k=s==="ok"?"ok":s==="err"?"err":/오프라인/.test(t)?"off":"busy", c=$("cloud");
  c.classList.remove("ok","busy","off","err"); c.classList.add(k);
  $("cloudMk").setAttribute("d",CLOUD_MK[k]); c.setAttribute("aria-label",t); c.title=t;
  $("cloudTxt").textContent = c.classList.contains("show") ? t : k==="off"?"오프라인 · 폰에 저장됨":k==="err"?"저장 오류 · 눌러서 보기":t;
}
$("cloud").onclick=()=>{ const c=$("cloud"); c.classList.add("show"); setSync(...lastSync);
  clearTimeout(c._t); c._t=setTimeout(()=>{ c.classList.remove("show"); setSync(...lastSync) },3500) };
function relTxt(d){return d==null?"–":d===0?"E":(d>0?"+"+d:String(d))}
function relCls(d){return d==null?"even":d<0?"under":d===0?"even":"over"}
function clone(o){return JSON.parse(JSON.stringify(o))}

let userName="";
const TITLES={Login:["Golf Scorebook","나의 골프 스코어북"],Stats:["Statistics","통계 · 추이"],Setup:["New Round","새 라운드"],
  Round:["Scorecard","라운드 기록"],Rounds:["All Rounds","전체 라운드"],Courses:["Courses","골프장 · 코스"],Info:["Edit","라운드 정보 수정"],More:["Settings","더보기"],Badges:["Badges","배지"],Lesson:["Field Lesson","필드 레슨"]};
const TAB_SCREENS=["Home","Stats","Courses","Badges","More"];
function scrollTop(){$("scroller").scrollTop=0}
function show(name){
  if(pendingReload && !["Play","Setup","Info"].includes(name)){ location.reload(); return; }
  ["Login","Home","Stats","Setup","Play","Round","Rounds","Courses","Info","More","Badges","Lesson"].forEach(n=>$("scr"+n).hidden = n!==name);
  $("bottomNav").hidden = name!=="Play";
  const tabs=TAB_SCREENS.includes(name);
  $("tabBar").hidden=!tabs; document.body.classList.toggle("tabs",tabs); if(tabs) updFab();
  document.querySelectorAll(".tab[data-tab]").forEach(t=>t.classList.toggle("on",t.dataset.tab===name));
  $("menuBtn").hidden = name!=="Home"; $("lessonMore").hidden = name!=="Lesson";
  const sub=["Setup","Rounds","Info","More","Lesson"].includes(name);
  $("topBar").classList.toggle("nav",name==="Play"); $("topBar").classList.toggle("sub",sub); $("topBack").hidden = name!=="Play"&&!sub;
  $("topBack").setAttribute("aria-label", name==="Play"?"홈으로 (자동 저장됨)":name==="Info"?"돌아가기":"홈으로");
  const [eb,tt]= name==="Home" ? [`${handName()} · ${new Date().getFullYear()} 시즌`, userName?`안녕하세요, ${userName}님`:"나의 골프 스코어북"] : (TITLES[name]||TITLES.Login);
  $("topEyebrow").textContent=eb; $("topTitle").textContent=tt; $("topSub").hidden=true;
  if(name==="Play") playHead();
  if(name==="Home") homeHead();
  $("topBar").hidden = ["Round","Home","Stats","Courses","Badges"].includes(name);
  (name==="Home"?$("homeHead"):$("topBar")).appendChild($("topRight")); document.body.classList.toggle("plain",name==="Round"); $("roundBar").hidden = name!=="Round";
  scrollTop();
  if(name==="Home") fwNewYear();   // 새해 1/1~1/3 이면 그날 처음 홈을 열 때 불꽃 쇼 (js/fireworks.js)
}
document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{show("Home");renderHome()});

/* ---------- round math ---------- */
function holeCalc(h){
  const strokes = h.par + h.d;
  const gir = (strokes - h.putts) <= h.par - 2;
  return {strokes, gir};
}
function roundCalc(r){
  const hs = r.holes;
  let tot=0,par=0,front=0,back=0,putts=0,three=0,ob=0,hz=0,fwN=0,fwH=0,fwL=0,fwR=0,gir=0;
  hs.forEach((h,i)=>{const c=holeCalc(h);tot+=c.strokes;par+=h.par;if(i<9)front+=c.strokes;else back+=c.strokes;
    putts+=h.putts;if(h.putts>=3)three++;ob+=h.ob||0;hz+=h.hz||0;if(c.gir)gir++;
    if(h.par>=4&&h.fw){fwN++;if(fwHit(h))fwH++;if(fwSide(h,"L"))fwL++;if(fwSide(h,"R"))fwR++;}});
  return {tot,par,rel:tot-par,front,back,putts,three,ob,hz,fwN,fwH,fwL,fwR,gir,n:hs.length};
}
const isTotal=r=>r.type==="total";
const holesOf=r=>r.holesPlayed||(Array.isArray(r.holes)?r.holes.length:18);
const is9=r=>holesOf(r)===9;                     // 9홀 라운드: 목록에만 표시, 통계에서는 완전히 제외
const parKnown=r=>Array.isArray(r.holes)&&r.holes.every(h=>typeof h.par==="number");
const hasDetail=r=>!isTotal(r)&&parKnown(r)&&r.holes.every(h=>typeof h.putts==="number"); // 퍼팅·FW·구질까지 있는 기록
function courseTxt(r,sep=" / "){return [r.front&&r.front.course, r.back&&r.back.course].filter(Boolean).join(sep)}
function scoreOf(r){
  if(isTotal(r)){const par=typeof r.par==="number"?r.par:null;return {tot:r.total,par,rel:par==null?null:r.total-par,front:r.out??null,back:r.in??null,putts:null}}
  if(hasDetail(r)) return roundCalc(r);
  // 홀별 파를 모르는(또는 퍼팅 없는) 과거 기록: 파 대비 점수(d)와 총타만
  const rel=r.holes.reduce((a,h)=>a+(+h.d||0),0), pk=parKnown(r);
  const par=pk?r.holes.reduce((a,h)=>a+h.par,0):(typeof r.par==="number"?r.par:null);
  const tot=typeof r.total==="number"?r.total:(par!=null?par+rel:null);
  return {tot,par,rel,front:null,back:null,putts:null};
}
function statRounds(){return doneRounds().filter(r=>!is9(r))}
function newHole(par){return {par,d:0,putts:2,fw:par>=4?"H":null,shape:"straight",ob:0,hz:0,done:false}}

/* ---------- saving ---------- */
function queueSave(){clearTimeout(saveTimer);setSync("","저장 중…");saveTimer=setTimeout(flush,400)}
let pendingBody=null;
async function flush(){
  clearTimeout(saveTimer);
  if(cur&&rcol){if(cur.status==="playing")cur.at=hole;   // 보던 홀: 앱을 다시 열면 이 홀로 돌아온다
    const b=clone(cur);const id=b.id;delete b.id;pendingBody={id,b}}
  if(saving) return;
  saving=true;
  while(pendingBody){
    const p=pendingBody; pendingBody=null; p.b.updatedAt=Date.now();
    try{await rcol.doc(p.id).set(p.b)}
    catch(e){setSync("err","저장 실패: "+(e.message||e.code))}
  }
  saving=false;
}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flush()});

const courseTimers={};

/* ---------- 하단 정보 팝업: 배경은 그대로 두고 목록과 상세를 같은 창에 표시 ---------- */
function infoSheet(title,html,act,extra=""){
  let dlg=document.querySelector("dialog.ginfo");
  if(!dlg){
    dlg=document.createElement("dialog");
    dlg.className="ginfo";
    document.body.append(dlg);
    dlg.onclose=()=>dlg.remove();
    let start;
    dlg.addEventListener("touchstart",e=>{
      start=e.touches.length===1 && (e.target.closest("header")||!dlg.querySelector("article").scrollTop) ? e.touches[0]:null;
    },{passive:true});
    dlg.addEventListener("touchend",e=>{
      if(!start)return;
      const end=e.changedTouches[0], dy=end.clientY-start.clientY;
      if(dy>70 && dy>Math.abs(end.clientX-start.clientX)*1.5)dlg.close();
      start=null;
    });
  }
  dlg.setAttribute("aria-label",title);
  dlg.innerHTML=`<header><h2>${esc(title)}</h2>${extra}<button data-act="close" aria-label="닫기">×</button></header><article>${html}</article>`;
  dlg.onclick=e=>{
    const b=e.target.closest("button");
    if(e.target===dlg && e.clientY<dlg.getBoundingClientRect().top || b?.dataset.act==="close")return dlg.close();
    if(b&&act)act(b.dataset.act,dlg);
  };
  if(!dlg.open)dlg.showModal();
  dlg.querySelector('[data-act="close"]').focus({preventScroll:true});
}
