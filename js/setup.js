"use strict";
// 새 라운드 준비 화면
/* ---------- SETUP ---------- */
function clubs(){return [...new Set(courses.map(c=>c.club))].sort()}
/* ---------- 기본 코스 목록 (고를 때만 내 코스로) ---------- */
// 기본 코스(DEFAULT_COURSES)는 앱 파일에만 있고, 라운드·레슨·일정에 처음 고를 때 내 코스(계정)로 복사한다.
// 아직 복사 안 된 기본 코스는 id가 "seed:번호"인 임시 코스로 목록에 함께 보인다.
const SEED_ID="seed:";
const seedOf=id=>{ const d=typeof id==="string"&&id.startsWith(SEED_ID)&&DEFAULT_COURSES[+id.slice(SEED_ID.length)]; return d?{...d,id}:null };
const pickCourse=id=>courses.find(c=>c.id===id)||seedOf(id);   // 내 코스 또는 아직 복사 안 된 기본 코스
function clubCourses(club){   // 이 골프장의 내 코스 + 내 코스에 없는 기본 코스, 이름순
  const mine=courses.filter(c=>c.club===club);
  const extra=DEFAULT_COURSES.map((d,i)=>({...d,id:SEED_ID+i})).filter(d=>d.club===club&&!mine.some(c=>c.name===d.name));
  return [...mine,...extra].sort((a,b)=>a.name.localeCompare(b.name));
}
async function ownCourse(id){   // 고른 코스를 내 코스로 (기본 코스면 이때 복사). 없으면 null
  const c=pickCourse(id); if(!c||!c.id.startsWith(SEED_ID)) return c||null;
  const ex=courses.find(x=>x.club===c.club&&x.name===c.name); if(ex) return ex;
  const body={club:c.club,name:c.name,pars:[...c.pars],...(c.dist?{dist:clone(c.dist)}:{}),...(c.unverified?{unverified:true}:{}),src:"seed",createdAt:Date.now()};
  const ref=await ccol.add(body); const nc={id:ref.id,...body,pars:[...c.pars]}; courses.push(nc); return nc;
}
function fillClubList(){$("clubList").innerHTML=[...new Set([...clubs(),...DEFAULT_COURSES.map(d=>d.club)])].sort().map(c=>`<option value="${esc(c)}">`).join("")}
function fillCourseSelects(){
  const club=$("sClub").value.trim(); const cs=clubCourses(club);
  const opts=cs.map(c=>`<option value="${c.id}">${esc(c.name)} (파${c.pars.reduce((a,b)=>a+b,0)})</option>`).join("")+`<option value="__new">＋ 새 코스</option>`;
  const pf=$("sFront").value, pb=$("sBack").value;
  $("sFront").innerHTML=opts; $("sBack").innerHTML=opts;
  if(cs.length){ $("sFront").value = cs.some(c=>c.id===pf)?pf:cs[0].id; $("sBack").value = cs.some(c=>c.id===pb)?pb:(cs[1]||cs[0]).id; }
  else { $("sFront").value="__new"; $("sBack").value="__new"; }
  updSetupInfo();
}
function updSetupInfo(){
  fillScoreGrid();
  const club=$("sClub").value.trim(); const isNew=$("sFront").value==="__new"||(setupHoles===18&&$("sBack").value==="__new");
  fillTeeSelect($("sTee"), (setupHoles===18?[$("sFront").value,$("sBack").value]:[$("sFront").value]).map(pickCourse), $("sTee").dataset.touched?$("sTee").value:"");   // 직접 고르기 전에는 내 기본 티
  $("newCourseWrap").hidden=!isNew || !club;
  $("setupInfo").textContent = !club ? "골프장을 입력하세요. 등록된 골프장은 목록에서 고를 수 있습니다."
    : isNew ? "새 코스는 기본 배치(파 4·4·3·5·4·4·3·4·5)로 만들어집니다. 실제 파와 다르면 코스 탭에서 이 코스를 열고 수정을 눌러 맞춰 주세요."
    : "";
  updGhostNote();
  const unv=(setupHoles===18?[$("sFront").value,$("sBack").value]:[$("sFront").value]).map(pickCourse).filter(c=>c&&c.unverified);
  if($("sDate").value>today()){ if(club) $("setupInfo").textContent="" }   // 일정은 설명 없이
  else if(club&&!isNew&&unv.length) $("setupInfo").textContent=`⚠ ${[...new Set(unv.map(c=>c.name))].join(", ")} 코스는 홀별 파가 아직 확인되지 않았어요. 티잉그라운드 안내판과 다르면 코스 탭에서 수정해 주세요. 공식 자료로 확인되면 다음 업데이트에서 풀립니다.`;
}
$("sTee").addEventListener("change",()=>{ $("sTee").dataset.touched="1" });   // 직접 고른 티는 코스를 바꿔도 유지
let setupMode="hole", setupHoles=18;
/* 타수만: 오늘·앞으로 칠 라운드는 홀 입력 화면에서 한 홀씩 (타수·메모만, 바로바로 저장),
   지난 날짜는 이 화면의 칸에 한꺼번에 */
function liveScore(){ return setupMode==="score"&&$("sDate").value>=today() }
$("holesSeg").onclick=e=>{const b=e.target.closest("button");if(!b)return;setupHoles=+b.dataset.n;
  [...$("holesSeg").children].forEach(x=>x.classList.toggle("on",x===b));
  const nine=setupHoles===9;
  $("sBackWrap").hidden=nine; $("tOutWrap").hidden=nine; $("tInWrap").hidden=nine; $("holesNote").hidden=!nine;
  $("sFrontLbl").textContent=nine?"코스":"전반 코스"; $("tTotal").placeholder=nine?"예: 46":"예: 92"; $("sMTarget").placeholder=nine?"예: 46":"예: 95";
  updSetupInfo()};
$("modeSeg").onclick=e=>{const b=e.target.closest("button");if(!b)return;setupMode=b.dataset.m;
  [...$("modeSeg").children].forEach(x=>x.classList.toggle("on",x===b));
  $("totalBox").hidden=setupMode!=="total";
  fillMission(); updSchedMode()};
/* 지난 날짜 타수만: 고른 코스의 파로 9/18칸을 만들고, 칸을 고른 뒤 아래 버튼(버디·파·보기…)을 누르면 다음 홀로 넘어간다.
   파는 코스 기준정보라 여기서는 보기만 한다. */
let gridPars=[], gridVals=[], gridAt=0;
function fillScoreGrid(){
  if(setupMode!=="score") return;
  const parsOf=id=>{const c=pickCourse(id);return c?[...c.pars]:[...DEFAULT_PARS]};
  const want=setupHoles===9?parsOf($("sFront").value):[...parsOf($("sFront").value),...parsOf($("sBack").value)];
  const key=[$("sFront").value,$("sBack").value,setupHoles].join("|");
  if($("scoreGrid").dataset.key!==key){ gridVals=want.map((_,i)=>gridVals[i]??null); gridAt=Math.min(gridAt,want.length-1); }
  gridPars=want; $("scoreGrid").dataset.key=key;
  renderScoreGrid();
}
function renderScoreGrid(){
  const half=(a,lbl)=>{const n=gridVals.slice(a,a+9), done=n.every(v=>v!=null), t=n.reduce((x,y)=>x+(y||0),0), p=gridPars.slice(a,a+9).reduce((x,y)=>x+y,0);
    return `<div class="sgrid"><span class="sl">${lbl}</span>${gridPars.slice(a,a+9).map((pp,j)=>{const i=a+j,v=gridVals[i];
      return `<button type="button" class="sc ${i===gridAt?"at":""} ${v!=null?relCls(v-pp):""}" data-i="${i}"><small>${i+1}</small><i>파${pp}</i><b>${v??"·"}</b></button>`}).join("")}
      <b class="ss">${done?`${t}<small>${relTxt(t-p)}</small>`:""}</b></div>`};
  const p=gridPars[gridAt];
  $("scoreGrid").innerHTML=half(0,gridPars.length===9?"":"전반")+(gridPars.length===18?half(9,"후반"):"")+
    `<div class="skeys"><div class="lab">${gridAt+1}번 홀 · 파${p}</div><div class="btns s8">${SCORE_OPTS.map(([d,n])=>`<button type="button" class="opt" data-d="${d}"><b>${p+d}</b><small>${d===5?"+5":n}</small></button>`).join("")}</div>
    ${gridVals[gridAt]!=null?`<button type="button" class="linkbtn" data-clear="1">${gridAt+1}번 홀 지우기</button>`:""}</div>`;
}
$("scoreGrid").addEventListener("click",e=>{
  const c=e.target.closest(".sc"); if(c){gridAt=+c.dataset.i; return renderScoreGrid();}
  if(e.target.closest("[data-clear]")){gridVals[gridAt]=null; return renderScoreGrid();}
  const k=e.target.closest("[data-d]"); if(!k) return;
  gridVals[gridAt]=gridPars[gridAt]+(+k.dataset.d);
  const next=gridVals.findIndex((v,i)=>i>gridAt&&v==null); gridAt = next>=0?next:Math.min(gridAt+1,gridPars.length-1);
  renderScoreGrid();
});
$("sClub").addEventListener("input",fillCourseSelects);
/* 미리 채워진 골프장 이름: 칸을 누르면 전체 선택(바로 타이핑하면 바뀜), 오른쪽 ×로 한 번에 지우기 */
document.querySelectorAll(".clr").forEach(w=>{
  const inp=w.querySelector("input"), x=w.querySelector(".x");
  const sync=()=>x.hidden=!inp.value;
  inp.addEventListener("input",sync);
  inp.addEventListener("focus",()=>setTimeout(()=>{ try{inp.setSelectionRange(0,inp.value.length)}catch(e){} },0));
  x.addEventListener("click",e=>{e.preventDefault(); inp.value=""; inp.dispatchEvent(new Event("input",{bubbles:true})); inp.focus()});
  sync();
  w.syncClear=sync;
});
const syncClears=()=>document.querySelectorAll(".clr").forEach(w=>w.syncClear&&w.syncClear());
$("sFront").onchange=updSetupInfo; $("sBack").onchange=updSetupInfo;
async function resolveCourse(sel, club, newName, fallback){
  if(sel!=="__new"){const c=await ownCourse(sel);return {courseId:c.id,course:c.name,pars:[...c.pars]}}
  const name=newName||fallback;
  const ex=courses.find(c=>c.club===club&&c.name===name);
  if(ex) return {courseId:ex.id,course:ex.name,pars:[...ex.pars]};
  const ref=await ccol.add({club,name,pars:[...DEFAULT_PARS],createdAt:Date.now()});
  courses.push({id:ref.id,club,name,pars:[...DEFAULT_PARS]});
  return {courseId:ref.id,course:name,pars:[...DEFAULT_PARS]};
}
$("startBtn").onclick=async()=>{
  addMate();
  if($("sDate").value>today()) return saveSched();
  const date=$("sDate").value, club=$("sClub").value.trim(), mates=[...schedMates], tt=$("sTime").value, mt={...(mates.length?{mates}:{}),...(tt?{teeTime:tt}:{})};
  if(!date||!club){$("setupMsg").textContent="날짜와 골프장을 입력해 주세요.";return}
  const mb=missionBody(); if(mb.error){$("setupMsg").textContent=mb.error;return}
  $("startBtn").disabled=true;
  try{
    const nn=$("sNewCourse").value.trim();
    const front=await resolveCourse($("sFront").value,club,nn,"전반");
    const nine=setupHoles===9;
    const back=nine?null:await resolveCourse($("sBack").value,club,($("sFront").value==="__new"&&$("sBack").value==="__new")?(nn?nn+" (후반)":"후반"):nn,"후반");
    const pars=nine?[...front.pars]:[...front.pars,...back.pars];
    if(setupMode==="total"){
      const tot=+$("tTotal").value, o=nine?null:(+$("tOut").value||null), i=nine?null:(+$("tIn").value||null);
      if(!(nine?(tot>=20&&tot<=100):(tot>=40&&tot<=200))){$("setupMsg").textContent="총 타수를 입력해 주세요.";$("startBtn").disabled=false;return}
      if(o&&i&&o+i!==tot){$("setupMsg").textContent=`전반 ${o} + 후반 ${i} = ${o+i}타로 총 타수 ${tot}타와 다릅니다.`;$("startBtn").disabled=false;return}
      const body={date,club,front,back,holesPlayed:setupHoles,tee:$("sTee").value||DEFAULT_TEE,type:"total",total:tot,par:pars.reduce((a,b)=>a+b,0),status:"done",...(mb.mission?{mission:mb.mission}:{}),...mt,createdAt:Date.now(),updatedAt:Date.now()};
      if(o) body.out=o; if(i) body.in=i;
      const ref=await rcol.add(body); consumeSched(); ["tTotal","tOut","tIn"].forEach(k=>$(k).value="");
      $("startBtn").disabled=false; rounds.push({id:ref.id,...body}); openRound(ref.id,true); return;
    }
    if(setupMode==="score"&&!liveScore()){
      const v=gridVals.slice(0,gridPars.length);
      const miss=gridPars.map((_,i)=>v[i]!=null?null:i+1).filter(Boolean);
      if(miss.length){$("setupMsg").textContent=`타수를 넣지 않은 홀: ${miss.join(", ")}번`;$("startBtn").disabled=false;return}
      const holes=pars.map((p,i)=>({par:p,d:v[i]-p,done:true}));
      const body={date,club,front,back,holes,holesPlayed:setupHoles,tee:$("sTee").value||DEFAULT_TEE,status:"done",...(mb.mission?{mission:mb.mission}:{}),...mt,createdAt:Date.now(),updatedAt:Date.now()};
      const ref=await rcol.add(body); consumeSched(); gridVals=[]; gridAt=0; $("scoreGrid").dataset.key=""; $("sNewCourse").value="";
      $("startBtn").disabled=false; rounds.push({id:ref.id,...body}); openRound(ref.id,true); return;
    }
    const holes=setupMode==="score"?pars.map(par=>({par,d:0,done:false})):pars.map(newHole);   // 타수만: 퍼팅·티샷 칸 없이
    const body={date,club,front,back,holes,holesPlayed:setupHoles,tee:$("sTee").value||DEFAULT_TEE,status:"playing",...(mb.mission?{mission:mb.mission}:{}),...mt,createdAt:Date.now(),updatedAt:Date.now()};
    // 고스트: 9홀 코스(courseId)마다 따로 고른다. 그 코스 기록이 없으면 그 9홀은 고스트 없음
    if(!$("ghostWrap").hidden&&$("sGhost").value!=="none"){
      const pick=h=>{const x=h&&pickGhost(h.courseId,$("sGhost").value,null); if(x) delete x.tot; return x||null};
      const gf=pick(front), gb=nine?null:pick(back); if(gf||gb) body.ghost={front:gf,back:gb};
    }
    const ref=await rcol.add(body);
    consumeSched();
    cur={id:ref.id,...body}; hole=0; $("sNewCourse").value="";
    renderPlay(); show("Play");
  }catch(e){$("setupMsg").textContent="시작하지 못했습니다: "+(e.message||e.code)}
  $("startBtn").disabled=false;
};
