"use strict";
// 골프 일정
/* ---------- 동반자 칸 ----------
   새 라운드·일정 등록(#kMates)과 라운드 정보 수정(#iMates)이 같이 쓴다.
   이름표(×로 빼기) + 입력칸. 완료·쉼표·칸 벗어나기로 추가, 최대 8명·중복 없음. 전에 같이 친 이름은 추천 */
function mateBox(id){
  const box=$(id), inp=()=>box.querySelector("input"); let list=[];
  const add=()=>{ const vs=inp().value.split(",").map(v=>v.trim()).filter(Boolean); inp().value="";
    vs.forEach(v=>{ if(!list.includes(v)&&list.length<8) list.push(v) });
    return vs.length>0 };
  const draw=()=>{ box.innerHTML=list.map((m,i)=>`<span class="chip">${esc(m)}<button type="button" data-rm="${i}" aria-label="${esc(m)} 빼기">×</button></span>`).join("")+
    `<input list="mateList" placeholder="이름 (완료로 추가)" autocomplete="off" enterkeyhint="done">` };
  box.addEventListener("keydown",e=>{ if(e.key==="Enter"&&e.target===inp()){ e.preventDefault(); if(add()){ draw(); inp().focus() } } });
  box.addEventListener("input",()=>{ if(inp().value.includes(",")&&add()){ draw(); inp().focus() } });
  // 칸 벗어나기: 저장 버튼을 누르는 도중에 이름표가 늘면 버튼이 밀려 클릭이 빗나간다 → 손을 뗀 뒤에 그린다
  const settle=()=>setTimeout(()=>{ if(add()) draw() });
  box.addEventListener("focusout",e=>{ if(e.target!==inp()) return; if(document.querySelector(":active")) addEventListener("pointerup",settle,{once:true}); else settle() });
  box.addEventListener("mousedown",e=>{ if(e.target.closest("[data-rm]")) e.preventDefault() });   // ×를 눌러도 입력칸 blur로 다시 그려지지 않게
  box.addEventListener("click",e=>{ const b=e.target.closest("[data-rm]"); if(b){ list.splice(+b.dataset.rm,1); draw() } });
  return {
    set(mates){ list=Array.isArray(mates)?[...mates]:[]; draw();
      $("mateList").innerHTML=[...new Set([...rounds,...scheds].flatMap(y=>Array.isArray(y.mates)?y.mates:[]))].sort().map(m=>`<option value="${esc(m)}">`).join("") },
    get(){ if(add()) draw(); return [...list] },   // 치다 만 이름도 넣어서 돌려준다
    focus(){ inp().focus({preventScroll:true}); box.scrollIntoView({block:"center"}) }
  };
}
const schedMates=mateBox("kMates");

/* ---------- 골프 일정: 몇 주 전에 잡힌 라운드 (날짜·티 시각·골프장·코스·동반자) ----------
   따로 화면 없이 '새 라운드'(가운데 ＋)에서 날짜를 미래로 고르면 일정 저장, 오늘이면 그대로 라운드 시작.
   홈 맨 위에 가장 가까운 일정 D-day 카드, 당일엔 '라운드 시작'으로 설정이 채워진 채 바로 1번 홀.
   알림은 폰 캘린더에 맡긴다 (.ics: 전날 20시 · 티오프 2시간 전) — 홈 화면 앱은 몇 주 뒤 알림을 스스로 예약할 수 없어서 */
let scol=null, scheds=[], schedEdit=null, schedStart=null, schedKind="round";
// 필드 레슨 일정: 같은 일정 목록에 kind:"lesson"만 붙여 저장 (없으면 라운드 일정). 당일 '레슨 시작' → 필드 레슨 메모 화면
const isLessonSched=x=>x.kind==="lesson";
const SCHED_MODE={score:"타수만",total:"총 타수"};   // 일정에 골라 둔 입력 방식 (없으면 상세 기록)
const schedWhat=x=>isLessonSched(x)?"필드 레슨":"티오프";
const upcoming=()=>scheds.filter(x=>x.date>=today()).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
const dDays=date=>Math.round((new Date(date+"T00:00")-new Date(today()+"T00:00"))/864e5);
function schedDay(x){ const d=new Date(x.date+"T00:00"); return `${d.getMonth()+1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})` }
function renderSched(){
  const box=$("schedBox"), up=upcoming();
  if(!up.length){ box.onclick=null; box.innerHTML=""; return }
  const x=up[0], dd=dDays(x.date), now=dd===0, playing=playingRound();
  let when=`${schedDay(x)} · ${esc(x.time)}`;
  if(now){ const left=Math.round((new Date(`${x.date}T${x.time}`)-Date.now())/6e4);
    when=`${esc(x.time)} ${schedWhat(x)}`+(left>0?` · ${left>=60?Math.floor(left/60)+"시간 ":""}${left%60}분 남음`:"") }
  const sub=[isLessonSched(x)?"필드 레슨":"",courseTxt(x," → "),SCHED_MODE[x.mode]||"",x.tee?teeKo(x.tee)+" 티":"",x.holes===9?"9홀":""].filter(Boolean).join(" · ");
  box.innerHTML=`<section class="panel tee${now&&!playing?" today":""}"><button class="edit" data-list>전체 일정 ›</button>
      <div class="thd"><span class="dday">${now?"오늘":"D-"+dd}</span><span class="when">${when}</span></div>
      <div class="crow2"><button class="club" aria-haspopup="dialog" aria-label="${esc(x.club)} 일정 상세">${esc(x.club)}</button>${x.mates?.length?`<span class="mates">${esc(x.mates.join(" · "))}</span>`:""}</div>${sub?`<span class="sub">${esc(sub)}</span>`:""}
      ${schedWx(x,now)}${x.memo?`<p class="memo">${esc(x.memo)}</p>`:""}
      ${now&&!playing?`<button class="go" data-sgo>${isLessonSched(x)?"레슨 시작":"라운드 시작"}</button>`:""}</section>`;
  box.onclick=e=>{
    if(e.target.closest("[data-list]"))return scheduleList();
    if(e.target.closest("[data-sgo]"))return startFromSched(x);
    scheduleInfo(x);
  };
}
/* ---------- 전체 일정과 상세 ---------- */
function scheduleList(){
  const list=upcoming();
  infoSheet("전체 일정",list.map((x,i)=>`<button class="gdate" data-act="${i}"><span>${schedDay(x)} · ${schedWhat(x)}<strong>${esc(x.club)}</strong></span><b>${esc(x.time)} ›</b></button>`).join(""),i=>scheduleInfo(list[i],true));
}
function scheduleInfo(x,fromList=false){
  const dd=dDays(x.date),lesson=isLessonSched(x);
  const sub=[courseTxt(x," → "),x.tee?teeKo(x.tee)+" 티":"",x.holes===9?"9홀":"",SCHED_MODE[x.mode]].filter(Boolean).join(" · ");
  const past=lesson?[]:statRounds().filter(r=>r.club===x.club).slice(0,3);
  const scores=past.map(r=>scoreOf(r).tot);
  // 같은 코스의 같은 홀에서 두 번 이상 반복된 좌우 미스만 표시
  let hint="";
  for(const course of [x.front?.course,x.back?.course].filter(Boolean)){
    const hs=past.filter(hasDetail).flatMap(r=>[0,9].filter(i=>(i?r.back:r.front)?.course===course).map(i=>r.holes.slice(i,i+9)));
    for(let j=0;j<9&&!hint;j++)for(const side of ["L","R"]){
      const n=hs.filter(a=>a[j]?.par>=4 && a[j].fw && fwSide(a[j],side)).length;
      if(n>=2)hint=`${esc(course)} ${j+1}번 홀에서 티샷이 ${n}번 ${side==="L"?"왼쪽":"오른쪽"}으로 갔어요.`;
    }
    if(hint)break;
  }
  const start=!dd&&!playingRound();
  infoSheet(x.club,`
    <div class="gdate"><span>${schedDay(x)}<strong>${dd?"D-"+dd:"오늘"}</strong></span><span>${schedWhat(x)}<strong>${esc(x.time)}</strong></span></div>
    ${sub?`<p>${esc(sub)}</p>`:""}
    ${x.mates?.length?`<p>동반자　${esc(x.mates.join(" · "))}</p>`:""}
    <div data-weather>${schedWx(x,!dd)}</div>
    ${x.memo?`<p>${esc(x.memo)}</p>`:""}
    ${scores.length?`<div class="gvisit">이 골프장 최근 ${scores.length}회 · 18홀<strong>평균 ${avgOf(scores).toFixed(1)}타　베스트 ${Math.min(...scores)}타</strong>${hint}</div>`:""}
    ${!lesson && x.mission && MISSIONS[x.mission.type]?`<p>이번 미션　<b>${esc(missionName(x.mission))}</b></p>`:""}
    <button class="gaction" data-act="run">${start?(lesson?"레슨 시작":"라운드 시작"):"캘린더에 추가"}</button>`,
    (a,dlg)=>{
      if(a==="list")return scheduleList();
      dlg.close();
      const cur=scheds.find(s=>s.id===x.id);
      if(!cur)return;
      if(a==="edit")editSched(cur);
      else if(start&&cur.date===today()&&!playingRound())startFromSched(cur);
      else schedCal(cur);
    },(fromList?'<button data-act="list">목록</button>':"")+'<button data-act="edit">수정</button>');
  document.querySelector(".ginfo [data-weather]").dataset.weather=x.id;
}
setInterval(()=>{ if(!$("scrHome").hidden&&scheds.length) renderSched() },60000);   // 당일 '○분 남음'
/* 티 시각: 늘 보인다. 기본값은 ＋를 누른 시각(timeAuto) — 손으로 고치거나 일정에서 채우면 null.
   지난 날짜를 고르면 그때 시각을 알 수 없으니 비워 둔다 (비어 있으면 라운드에 teeTime을 남기지 않음) */
let timeAuto=null;
const hmNow=()=>{ const d=new Date(); return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0") };
$("sTime").addEventListener("input",()=>{ timeAuto=null });
// 새 라운드 화면: 날짜가 미래면 일정 모드 (입력 방식도 미리 골라 둔다, 버튼 '일정 저장')
function updSchedMode(){
  const fut=$("sDate").value>today(), les=schedKind==="lesson";
  if(timeAuto) $("sTime").value=$("sDate").value<today()?"":timeAuto;
  $("scrSetup").classList.toggle("fut",fut);
  $("scoreBox").hidden=!(setupMode==="score"&&!liveScore());   // 타수 칸은 지난 날짜만
  $("startBtn").textContent=fut?(les?"필드 레슨 ":"")+(schedEdit?"일정 수정 저장":"일정 저장"):setupMode==="hole"||liveScore()?"1번 홀부터 시작":"라운드 저장";
  // 아래 작은 글자 버튼: 오늘이면 레슨 바로 시작, 미래면 반대 종류의 일정으로 저장
  $("kindLink").textContent=!fut?"필드 레슨으로 시작":les?"라운드 일정으로 저장":"필드 레슨 일정으로 저장";
  if(!$("scrSetup").hidden) $("topTitle").textContent=fut?(les?"필드 레슨 일정":"골프 일정"):"새 라운드";
  updSetupInfo();
}
$("sDate").addEventListener("change",updSchedMode);
// 그 일정의 설정으로 새 라운드 화면 채우기 (수정·당일 시작 공통)
function fillFromSched(x){
  openSetup(SCHED_MODE[x.mode]?x.mode:"hole"); if($("scrSetup").hidden) return false;
  schedStart=x; schedMates.set(x.mates);
  $("sDate").value=x.date; timeAuto=null; $("sTime").value=x.time||"07:00"; $("sClub").value=x.club; syncClears();
  const nine=x.holes===9; $("holesSeg").querySelector(`[data-n="${nine?9:18}"]`).click();
  fillCourseSelects();
  const has=h=>!!(h&&h.courseId&&courses.some(c=>c.id===h.courseId));
  if(has(x.front)) $("sFront").value=x.front.courseId;
  if(!nine&&has(x.back)) $("sBack").value=x.back.courseId;
  updSetupInfo(); if(x.tee&&[...$("sTee").options].some(o=>o.value===x.tee)){ $("sTee").value=x.tee; $("sTee").dataset.touched="1" }
  // 일정에 골라 둔 고스트·미션 (예전 일정엔 없음 → 새 라운드 기본값 그대로)
  if(x.ghost) $("sGhost").value=x.ghost;
  if("mission" in x){ $("sMission").value=x.mission?x.mission.type:""; $("sMTarget").value=x.mission&&x.mission.type==="score"?x.mission.target:"" }
  fillMission(); updGhostNote();
  return has(x.front)&&(nine||has(x.back));
}
function editSched(x){
  fillFromSched(x); if($("scrSetup").hidden) return;
  schedEdit=x.id; schedKind=isLessonSched(x)?"lesson":"round"; $("schedActs").hidden=false; $("kDel").textContent="이 일정 삭제"; $("kDel").dataset.ask=""; updSchedMode();
}
// 당일: 코스가 정해져 있으면 바로 1번 홀부터 (레슨 일정은 바로 레슨 메모 화면, 총 타수는 타수 칸 화면)
async function startFromSched(x){
  const ok=fillFromSched(x); if($("scrSetup").hidden) return;
  $("sDate").value=today(); updSchedMode();
  if(isLessonSched(x)){ if(await saveLesson()) consumeSched(); return }
  if(!ok) $("setupMsg").textContent="일정에 등록된 코스가 없어요. 코스를 고른 뒤 시작해 주세요.";
  else if(setupMode!=="total") $("startBtn").click();   // 총 타수 일정은 타수 칸이 열린 채로 멈춘다
}
// 일정에서 시작한 라운드를 저장하면 그 일정은 목록에서 뺀다
function consumeSched(){
  if(!schedStart) return; const sid=schedStart.id;
  scheds=scheds.filter(x=>x.id!==sid); if(scol) scol.doc(sid).delete(); schedStart=null; schedEdit=null;
}
async function saveSched(kind=schedKind){
  const date=$("sDate").value, time=$("sTime").value, club=$("sClub").value.trim();
  if(!time||!club){$("setupMsg").textContent="티 시각과 골프장을 입력해 주세요.";return}
  if(!scol){$("setupMsg").textContent="저장소에 연결되지 않았습니다. 로그인 상태를 확인해 주세요.";return}
  const mb=kind==="lesson"?{}:missionBody(); if(mb.error){$("setupMsg").textContent=mb.error;return}
  const nine=setupHoles===9, co=async id=>{const c=await ownCourse(id);return c?{courseId:c.id,course:c.name}:null};
  const old=schedEdit&&scheds.find(y=>y.id===schedEdit);
  $("startBtn").disabled=$("kindLink").disabled=true;
  try{
    const body={date,time,club,holes:nine?9:18,front:await co($("sFront").value),back:nine?null:await co($("sBack").value),
    // 메모 칸은 없앴지만 예전 일정에 적어 둔 메모는 그대로 둔다
    ...(kind==="lesson"?{kind}:{tee:$("sTee").value||DEFAULT_TEE,ghost:$("sGhost").value,mission:mb.mission||null,...(setupMode!=="hole"?{mode:setupMode}:{})}),mates:schedMates.get(),...(old&&old.memo?{memo:old.memo}:{}),createdAt:old&&old.createdAt||Date.now(),updatedAt:Date.now()};
    if(old){ await scol.doc(old.id).set(body); scheds=scheds.map(y=>y.id===old.id?{id:old.id,...body}:y) }
    else { const ref=await scol.add(body); scheds=[...scheds.filter(y=>y.id!==ref.id),{id:ref.id,...body}] }
    schedEdit=null; schedStart=null; show("Home"); renderHome();
  }catch(e){$("setupMsg").textContent="저장하지 못했습니다: "+(e.message||e.code)}
  $("startBtn").disabled=$("kindLink").disabled=false;
}
$("kDel").onclick=()=>{
  if($("kDel").dataset.ask!=="1"){ $("kDel").dataset.ask="1"; $("kDel").textContent="한 번 더 누르면 삭제돼요"; return }
  $("kDel").dataset.ask=""; const id=schedEdit; if(!id) return;
  scheds=scheds.filter(y=>y.id!==id); scol.doc(id).delete(); schedEdit=null; schedStart=null; show("Home"); renderHome();
};
$("kCal").onclick=()=>{ const x=schedEdit&&scheds.find(y=>y.id===schedEdit); if(x) schedCal(x) };
// .ics 한 줄은 75바이트까지: 넘으면 줄을 바꾸고 공백 한 칸으로 이어 쓴다 (한글은 글자당 3바이트)
function icsFold(line){
  let out="", n=0; for(const ch of line){ const b=new TextEncoder().encode(ch).length; if(n+b>73){ out+="\r\n "; n=1 } out+=ch; n+=b } return out;
}
const schedTitle=x=>isLessonSched(x)?`필드 레슨 · ${x.club} ${x.time}`:`골프 · ${x.club} ${x.time} 티오프`;
function schedIcs(x){
  const utc=d=>d.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z", t=v=>String(v).replace(/[\;,]/g,m=>"\\"+m).replace(/\n/g,"\\n");
  const st=new Date(`${x.date}T${x.time}`), en=new Date(st.getTime()+5*3600e3), eve=new Date(st); eve.setDate(eve.getDate()-1); eve.setHours(20,0,0,0);
  const desc=[courseTxt(x," → "),x.tee?teeKo(x.tee)+" 티":"",x.mates&&x.mates.length?"동반: "+x.mates.join(", "):"",x.memo].filter(Boolean).join("\n");
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//golf-scorebook//KO","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT",
    `UID:${x.id}@golf-scorebook`,`DTSTAMP:${utc(new Date())}`,`DTSTART:${utc(st)}`,`DTEND:${utc(en)}`,
    `SUMMARY:${t(schedTitle(x))}`,`LOCATION:${t(x.club)}`,`DESCRIPTION:${t(desc)}`,
    "BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:${t(`내일 ${x.time} ${x.club} ${schedWhat(x)}`)}`,`TRIGGER;VALUE=DATE-TIME:${utc(eve)}`,"END:VALARM",
    "BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:${t(`2시간 뒤 ${schedWhat(x)} · ${x.club}`)}`,"TRIGGER:-PT2H","END:VALARM",
    "END:VEVENT","END:VCALENDAR"].map(icsFold).join("\r\n");
}
// 홈 화면 앱(아이폰)은 data:·blob: 주소를 열지 못한다. 인터넷 주소로 받은 .ics만 바로 '캘린더에 추가' 화면이 뜨므로
// Cloudflare Worker(ICS_URL)가 ?d=(.ics를 base64url로)를 그대로 text/calendar로 돌려준다 — 저장은 하지 않음.
// ICS_URL이 없으면 공유 시트로 .ics 파일을 넘기고 (파일에 저장 → 열기 → 추가), 공유를 못 하는 기기는 파일로 받는다
const ICS_URL="https://golf-ics.xteenf.workers.dev/";
const NOTIFY_URL="https://golf-ics.xteenf.workers.dev/notify";   // 새 요청 → 관리자 텔레그램 (tools/ics-worker)
function calShareOv(file){
  showOv(`<div class="ovcard"><p style="margin:0">사파리를 열지 못했어요. 일정 파일을 공유 시트로 넘길게요 — '파일에 저장' 후 파일 앱에서 열고 '추가'를 누르면 캘린더에 들어가요.</p>
    <div class="row"><button class="primary" id="calShare">파일로 넘기기</button><button class="ghost" id="ovClose">닫기</button></div></div>`);
  $("calShare").onclick=()=>{ navigator.share({files:[file]}).catch(()=>{}); closeOv() };
}
// 갤럭시(안드로이드): 구글 캘린더 앱은 .ics를 바로 못 열어서 고르게 한다.
//  - 구글 캘린더: 일정 추가 화면 주소(제목·시간·장소·메모를 채워서). 알림은 구글 캘린더 기본 알림
//  - 삼성 캘린더 등: .ics 파일(전날 20시·2시간 전 알림 포함)을 받아서 연다
function gcalUrl(x){
  const loc=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}T${String(d.getHours()).padStart(2,"0")}${String(d.getMinutes()).padStart(2,"0")}00`;
  const st=new Date(`${x.date}T${x.time}`), en=new Date(st.getTime()+5*3600e3);
  const desc=[courseTxt(x," → "),x.tee?teeKo(x.tee)+" 티":"",x.mates&&x.mates.length?"동반: "+x.mates.join(", "):"",x.memo].filter(Boolean).join("\n");
  const q=new URLSearchParams({action:"TEMPLATE",text:schedTitle(x),dates:`${loc(st)}/${loc(en)}`,ctz:"Asia/Seoul",location:x.club,details:desc});
  return "https://calendar.google.com/calendar/render?"+q.toString();
}
function calAndroidOv(x,icsUrl){
  showOv(`<div class="ovcard sheet"><h2 style="margin:0">캘린더에 추가</h2>
    <p class="note" style="margin:0">쓰는 캘린더를 골라 주세요.</p>
    <div class="calpick">
      <a class="calbtn" id="calG" href="${esc(gcalUrl(x))}" target="_blank" rel="noopener"><b>구글 캘린더</b><small>알림은 구글 캘린더 기본 설정</small></a>
      <a class="calbtn" id="calI" href="${esc(icsUrl)}" target="_blank" rel="noopener"><b>삼성 캘린더 · 기타</b><small>일정 파일 받기 · 전날 저녁 8시와 2시간 전 알림 포함</small></a>
    </div>
    <div class="row" style="margin-top:10px"><button class="ghost" id="ovClose">닫기</button></div></div>`);
  $("calG").onclick=$("calI").onclick=()=>setTimeout(closeOv,300);
}
function schedCal(x){
  const ics=schedIcs(x), name=`golf-${x.date}.ics`, file=new File([ics],name,{type:"text/calendar"});
  if(ICS_URL){
    const d=btoa(String.fromCharCode(...new TextEncoder().encode(ics))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""), url=`${ICS_URL}?d=${d}`;
    // 아이폰 홈 화면 앱에서 window.open은 앱 안 사파리 창이라 .ics를 못 연다(빈 화면) → x-safari-https:로 사파리 앱에서 연다 (iOS 17+).
    // 1.5초 안에 앱이 가려지지 않으면(구형 iOS) 공유 시트로 넘기는 버튼을 보여 준다
    const standalone=navigator.standalone||matchMedia("(display-mode: standalone)").matches;
    if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&standalone){
      let left=false; const hide=()=>{ if(document.visibilityState==="hidden") left=true };
      document.addEventListener("visibilitychange",hide);
      location.href="x-safari-"+url;
      setTimeout(()=>{ document.removeEventListener("visibilitychange",hide); if(!left) calShareOv(file) },1500);
      return;
    }
    if(/Android/i.test(navigator.userAgent)){ calAndroidOv(x,url); return; }
    window.open(url,"_blank"); return;
  }
  if(navigator.canShare&&navigator.canShare({files:[file]})){ navigator.share({files:[file]}).catch(()=>{}); return }
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([ics],{type:"text/calendar"})); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
}
