"use strict";
// 홀 입력 · 라운드 정보 고치기 · 홀 메모 · 음성 입력
/* ---------- PLAY ---------- */
function openPlay(id){const r=rounds.find(x=>x.id===id);if(!r)return;cur=clone(r);
  const f=cur.holes.findIndex(h=>!h.done);
  hole = Number.isInteger(cur.at)&&cur.at>=0&&cur.at<cur.holes.length ? cur.at : (f<0?cur.holes.length-1:f);
  renderPlay(); show("Play")}
/* 앱을 새로 열었을 때 진행 중인 라운드가 있으면(최근 12시간 안에 입력) 홈을 거치지 않고 그 홀로 바로 연다.
   앱을 연 뒤 한 번만, 그리고 아직 홈 화면에 있을 때만 (다른 화면으로 이미 옮겼으면 건드리지 않음). */
let autoResumed=false;
function autoResume(){
  if(autoResumed) return; autoResumed=true;
  const p=rounds.filter(r=>r.status==="playing").sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];
  if(p && !$("scrHome").hidden && Date.now()-(p.updatedAt||0) < 12*3600e3) openPlay(p.id);
}
const lastHole=()=>cur.holes.length-1;

// 홀 입력 화면 머리글: 골프장 이름 + 아래 작은 글씨로 날짜
function playHead(){
  if(!cur) return; const d=new Date(cur.date+"T00:00");
  $("topTitle").textContent=cur.club;
  $("topSub").textContent=`${d.getMonth()+1}월 ${d.getDate()}일 · ${[cur.front&&cur.front.course,cur.back&&cur.back.course].filter(Boolean).join(" → ")}`; $("topSub").hidden=false;
}
// 홀 길이(m): 라운드 티(없으면 White)의 거리. 거리 데이터가 없으면 null
function holeLen(r,i){
  const half=i<9?r.front:r.back, dist=(courseOf(r,half)||{}).dist, tees=teesOf(dist), tee=r.tee||DEFAULT_TEE;
  return tees.includes(tee)?dist[tee][i%9]:null;
}
const SCORE_CHIP=d=>d<=-3?"알바트로스":({"-2":"이글","-1":"버디","0":"파","1":"보기","2":"더블 보기","3":"트리플 보기","4":"쿼드러플 보기"})[d]||"+"+d;
// 타수만 라운드: 퍼팅 칸이 없는 홀 → 티샷·벌타·퍼팅 없이 스코어·메모만
const scoreOnlyHole=h=>typeof h.putts!=="number";
const scoreCls=d=>d<0?"u":d===0?"p":d===1?"k":d===2?"d":"t";
function renderPlay(){
  const h=cur.holes[hole], c=holeCalc(h), N=cur.holes.length;
  // 홀 번호 줄: 끝난 홀은 결과 색, 지금 홀은 검정. 고스트를 이긴 홀 파랑 점·진 홀 주황 점, 메모가 있는 홀은 오른쪽 위 점
  const gs=setOn("ghost")&&cur.ghost?ghostStrokes(cur):[];
  let s=""; cur.holes.forEach((x,i)=>{ if(i===9) s+=`<span class="gap"></span>`;
    const gc=x.done&&gs[i]!=null?(x.par+x.d<gs[i]?"gw":x.par+x.d>gs[i]?"gl":""):"";
    s+=`<button class="${i===hole?"cur":x.done?"r"+scoreCls(x.d):""} ${gc}" data-h="${i}" aria-label="${i%9+1}번 홀${x.done?" "+SCORE_CHIP(x.d):""}${i===hole?" 기록 중":""}">${i%9+1}</button>`});
  $("strip").innerHTML=s; markStrip();
  if(document.activeElement!==$("memoIn")){ $("memoIn").value=h.memo||""; requestAnimationFrame(growMemo) } $("memoSaved").textContent="";
  const cb=$("strip").querySelector(`[data-h="${hole}"]`); cb&&cb.scrollIntoView({inline:"center",block:"nearest"});
  const half=hole<9?cur.front:cur.back, m=holeLen(cur,hole), tee=cur.tee||DEFAULT_TEE;
  $("hNo").textContent=`${hole%9+1}번 홀`;
  $("hSub").textContent=[half.course, m!=null?`${teeKo(tee)} ${m}m`:""].filter(Boolean).join(" · ");
  $("hPar").textContent=h.par;   // 파는 코스 기준정보: 홀 화면에서는 보기만 (바꾸려면 코스 탭 → 수정)
  // 누적 · 고스트와 비교 · 이 홀 평균 (정보가 없는 칸은 숨김)
  const dn=cur.holes.filter(x=>x.done), tot=dn.reduce((a,x)=>a+x.par+x.d,0), rel=dn.reduce((a,x)=>a+x.d,0);
  const cols=[`<div><small>누적</small><b>${dn.length?`${tot}타 <em class="${relCls(rel)}">${relTxt(rel)}</em>`:"입력 전"}</b></div>`];
  if(gs.some(v=>v!=null)){ const g=ghostDiff(cur,true)||{d:0}, gl=((cur.ghost[hole<9?"front":"back"]||cur.ghost.front||cur.ghost.back||{}).label||"");
    const who=/직전/.test(gl)?"직전과":"베스트와";
    cols.push(`<div><small>${who} 비교</small><b class="${g.d<0?"under":g.d>0?"over":""}">${g.d<0?`${-g.d}타 앞`:g.d>0?`${g.d}타 뒤`:"동률"}</b>${gs[hole]!=null?`<i>이 홀 고스트 ${gs[hole]}타</i>`:""}</div>`) }
  const bf=cur.status==="playing"?briefFor(cur,hole):null;
  if(bf) cols.push(`<div><small>이 홀 평균</small><b>${sg1(bf.avg)}</b></div>`);
  $("hStats").innerHTML=cols.join(""); $("hStats").style.gridTemplateColumns=`repeat(${cols.length},minmax(0,1fr))`;
  renderBrief(); renderMissionLine(); if(!$("scrPlay").hidden) playHead();
  $("scrPlay").classList.toggle("lite",scoreOnlyHole(h));
  // 티샷
  $("fwField").hidden=h.par<4;
  $("fwBtns").innerHTML=FW.map(([k,n])=>`<button class="${h.fw===k?"on":""}" data-fw="${k}">${n}</button>`).join("");
  $("shapeBtns").innerHTML=shapeRow().map(([k,n,d])=>`<button class="${h.shape===k?"on":""}" data-sh="${k}" aria-label="${SHAPE_NAME[k]}"><svg viewBox="0 0 24 28" aria-hidden="true"><path d="${d}"/><circle cx="12" cy="25" r="2.2"/></svg><span>${n}</span></button>`).join("");
  // 티샷 첫 줄: 왼쪽 출발 · 오른쪽 출발 · 미스샷. 미스샷을 누르면 출발 버튼 자리에 토·아래·힐
  const mis=isMis(h), mOpen=mis||missOpen===hole;
  $("handLab").textContent=handName()+" 기준"; $("shapeBtns").classList.toggle("dim",mOpen); $("fwBtns").classList.toggle("dim",mOpen);   // 미스샷 버튼을 누르면 바로 페어웨이·구질 회색(입력 필요 없음, 통계는 페어웨이 미스)
  // 출발 방향·미스샷 줄: 설정에서 켠 계정만 (꺼져 있어도 이미 기록된 홀은 보여 줌)
  $("startRow").hidden=!((teeDetailOn()&&h.par>=4)||mis||h.start);   // 파3은 없음 (이미 기록된 홀은 고칠 수 있게 보임)
  $("startRow").classList.toggle("open",mOpen);
  $("startRow").innerHTML=(mOpen
      ? `<div class="field mparts" data-step="shape">${MISS_SHOTS.map(([k,n,nm])=>`<button class="part ${h.shape===k?"on":""}" data-sh="${k}" aria-label="${nm}">${n}</button>`).join("")}</div>`
      : [["L","왼쪽 출발"],["C","가운데"],["R","오른쪽 출발"]].map(([k,n])=>`<button class="st ${h.start===k?"on":""}" data-st="${k}" aria-pressed="${h.start===k}">${n}</button>`).join(""))
    +`<button class="mtgl ${mOpen?"on":""}" id="missTgl" aria-expanded="${mOpen}">미스샷</button>`;
  $("teeSum").textContent=mis?`미스샷 · ${SHAPE_NAME[h.shape]}`:[h.start?{L:"왼쪽 출발",C:"가운데 출발",R:"오른쪽 출발"}[h.start]||"":"",h.par>=4?(FW.find(f=>f[0]===h.fw)||["",""])[1]:"",(SHAPE_ROW.find(x=>x[0]===h.shape)||["","",""])[1]].filter(Boolean).join(" · ");
  // 벌타
  [["obV",h.ob],["hzV",h.hz]].forEach(([id,v])=>{ $(id).textContent=v||0; $(id).classList.toggle("on",(v||0)>0) });
  // 퍼팅 + 그린 적중 자동 표시
  $("puttBtns").innerHTML=[0,1,2,3,4].map(p=>`<button class="${h.putts===p?"on":""}" data-p="${p}" aria-label="${["칩인","1퍼트","2퍼트","3퍼트","4퍼트 이상"][p]}">${p===4?"4+":p}</button>`).join("");
  $("girLbl").textContent=c.gir?"그린 적중":"그린 미스"; $("girLbl").className="chip "+(c.gir?"on":"");
  // 스코어: −/+ 로 한 타씩 (이글 ~ +5)
  const lo=-2, hi=5;
  $("scoreIn").innerHTML=`<button class="rb" data-d="${h.d-1}" ${h.d<=lo?"disabled":""} aria-label="한 타 줄이기"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
    <div class="sval"><b>${c.strokes}</b><span class="chip r${scoreCls(h.d)}">${SCORE_CHIP(h.d)}${h.d?` · ${relTxt(h.d)}`:""}</span></div>
    <button class="rb" data-d="${h.d+1}" ${h.d>=hi?"disabled":""} aria-label="한 타 늘리기"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>`;
  // 아래 고정 버튼
  $("prevBtn").disabled=hole===0;
  const editing=cur.status==="done", last=hole===lastHole();
  $("bottomNav").querySelector(".in").classList.toggle("edit",editing);
  $("doneEditBtn").hidden=!editing;
  $("nextBtn").className = editing?"pill gray":"pill solid";
  const nx=cur.holes[hole+1], nm=nx?holeLen(cur,hole+1):null;
  $("nextT").textContent = editing ? "다음" : last ? "라운드 완료" : "다음 홀";
  $("nextS").textContent = editing||!nx ? (last&&!editing?`${N}홀 · ${dn.length+(h.done?0:1)}/${N} 기록`:"") : [`${hole+1===9?(cur.back?cur.back.course+" ":""):""}${(hole+1)%9+1}번`,`Par ${nx.par}`,nm!=null?`${nm}m`:""].filter(Boolean).join(" · ");
  $("nextS").hidden=!$("nextS").textContent;
  $("nextBtn").disabled = editing && last;
  $("toTotalBtn").hidden=editing;
  markStep(false);
}
function touch(){cur.holes[hole].done=true;queueSave();renderPlay()}
/* 치는 순서대로 입력: 티샷(페어웨이·구질) → 벌타 → 퍼팅 → 스코어 → 다음 홀.
   한 항목을 누르면 다음 항목을 강조하고 화면을 그쪽으로 옮긴다. 홀을 바꾸면 처음 항목부터. */
let step=null, stepHole=-1;
const stepOrder=h=>scoreOnlyHole(h)?["score","done"]:[...(h.par>=4?["fw"]:[]),"shape","pen","putt","score","done"];
function markStep(scroll){
  const h=cur.holes[hole], order=stepOrder(h), editing=cur.status==="done";
  if(stepHole!==hole||!order.includes(step)){step=order[0];stepHole=hole}
  document.querySelectorAll("#scrPlay .field[data-step]").forEach(f=>f.classList.toggle("now",!editing&&f.dataset.step===step));
  $("teeCard").classList.toggle("now",!editing&&(step==="fw"||step==="shape"));
  $("nextBtn").classList.toggle("go",!editing&&step==="done");
  const el=document.querySelector(`#scrPlay .field[data-step="${step}"]`);
  if(scroll&&el&&!editing) el.scrollIntoView({block:"nearest",behavior:"smooth"});
}
function advance(from){const o=stepOrder(cur.holes[hole]);const i=o.indexOf(from);if(i>=0&&o.indexOf(step)<=i)step=o[i+1];markStep(true)}
function clampPutts(h){const max=Math.max(0,h.par+h.d-1);if(h.putts>max)h.putts=max}
/* 잠금 화면 알림(실험): 라운드 중 앱을 벗어나거나 폰을 잠그면 "N번 홀 — 눌러서 이어서 입력" 알림을 띄우고,
   다시 앱으로 돌아오면 지운다. 알림을 누르면 sw.js가 앱을 열고, 앱은 보던 홀로 바로 간다(autoResume).
   서버 없이 앱이 직접 띄우는 방식이라 아이폰이 앱을 너무 빨리 멈추면 알림이 안 뜰 수 있다. */
const canNotify = "Notification" in window && "serviceWorker" in navigator;
let notifyAsked=false;
function askNotify(){   // 권한 요청은 버튼을 누를 때만 가능 → 홀 화면에서 처음 버튼을 누를 때 한 번 묻는다
  if(notifyAsked||!canNotify||Notification.permission!=="default") return;
  notifyAsked=true; try{ Notification.requestPermission().catch(()=>{}) }catch(e){}
}
function roundNotify(show){
  if(!canNotify||Notification.permission!=="granted") return;
  navigator.serviceWorker.ready.then(reg=>{
    if(show&&cur&&cur.status==="playing"&&cur.holes)
      return reg.showNotification("라운드 진행 중",{tag:"round",body:`${cur.club} · ${(hole<9?cur.front:cur.back).course} ${hole%9+1}번 홀 — 눌러서 이어서 입력`,icon:"icons/icon-192.png",badge:"icons/icon-192.png"});
    return reg.getNotifications({tag:"round"}).then(ns=>ns.forEach(n=>n.close()));
  }).catch(()=>{});
}
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden"){ if(!$("scrPlay").hidden) { flush(); roundNotify(true); } }
  else roundNotify(false);
});
$("scrPlay").addEventListener("click",e=>{
  askNotify();
  const b=e.target.closest("button"); if(!b||b.disabled||!cur||!cur.holes) return; const h=cur.holes[hole];
  if(b.id==="brief"){ briefOpen=!briefOpen; try{localStorage.setItem("gsb.briefOpen",briefOpen?"1":"0")}catch(e){} renderBrief(); return }
  if(b.dataset.h!==undefined){hole=+b.dataset.h;flush();renderPlay();$("heard").textContent="";return}
  const f=b.closest(".field[data-step]");
  if(f) setTimeout(()=>advance(f.dataset.step),0);
  // 스코어를 파보다 적게(버디·이글·알바트로스·홀인원) 바꾸면 불꽃 축하 — 터지는 동안에도 입력은 그대로 된다
  if(b.dataset.d!==undefined){const was=h.d;h.d=+b.dataset.d;clampPutts(h);touch();if(cur.status==="playing"&&h.d<0&&h.d<was)fwUnderPar();return}
  if(b.dataset.p!==undefined){const was=h.d;h.putts=+b.dataset.p; if(h.par+h.d<h.putts+1) h.d=h.putts+1-h.par; touch();if(cur.status==="playing"&&h.d<0&&h.d<was)fwUnderPar();return}
  if(b.dataset.fw){h.fw=b.dataset.fw;touch();return}
  if(b.id==="missTgl"){ if(isMis(h)){ h.shape="straight"; missOpen=-1; touch(); } else { missOpen=missOpen===hole?-1:hole; renderPlay(); } return }
  if(b.dataset.st){ h.start=h.start===b.dataset.st?null:b.dataset.st; if(!h.start) delete h.start; touch(); return }   // 다시 누르면 해제
  if(b.dataset.sh){h.shape=b.dataset.sh; if(isMis(h)) delete h.start; else missOpen=-1; touch();return}
  if(b.dataset.pen){const k=b.dataset.pen;h[k]=Math.max(0,(h[k]||0)+(+b.dataset.v));touch();return}
});
function goNext(){
  cur.holes[hole].done=true;
  if(hole<lastHole()){hole++;queueSave();flush();renderPlay();$("heard").textContent="";scrollTop();return}
  const missing=cur.holes.map((x,i)=>x.done?null:i+1).filter(Boolean);
  if(missing.length){$("heard").className="heard err";$("heard").textContent=`아직 안 넘긴 홀: ${missing.join(", ")}번. 그대로 완료하려면 한 번 더 누르세요.`;
    if(!goNext.confirm){goNext.confirm=true;return}}
  goNext.confirm=false;
  cur.holes.forEach(x=>x.done=true); cur.status="done"; flush();
  // 완주해도 '확인 필요'(unverified)는 풀지 않는다 — 홀별 파가 공식 자료로 확인될 때만 기본 코스에서 푼다
  const id=cur.id; setTimeout(()=>openRound(id,true),50);
}
$("nextBtn").onclick=()=>{ if(cur.status==="done"){ if(hole<lastHole()){hole++;flush();renderPlay();scrollTop()} } else goNext(); };
$("doneEditBtn").onclick=async()=>{await flush();openRound(cur.id)};
$("prevBtn").onclick=()=>{if(hole>0){hole--;flush();renderPlay();$("heard").textContent=""}};
$("toTotalBtn").onclick=()=>{$("toTotalBox").hidden=false;$("ttMsg").textContent="";
  const dn=cur.holes.filter(h=>h.done); $("ttTotal").value=""; $("toTotalBox").scrollIntoView({behavior:"smooth"}); $("ttTotal").focus()};
$("ttCancel").onclick=()=>{$("toTotalBox").hidden=true};
$("ttSave").onclick=async()=>{
  const tot=+$("ttTotal").value, o=+$("ttOut").value||null, i=+$("ttIn").value||null;
  const N=cur.holes.length;
  if(!(N===9?(tot>=20&&tot<=100):(tot>=40&&tot<=200))){$("ttMsg").textContent="총 타수를 입력해 주세요.";return}
  if(o&&i&&o+i!==tot){$("ttMsg").textContent=`전반 ${o} + 후반 ${i} = ${o+i}타로 총 타수와 다릅니다.`;return}
  const par=cur.holes.reduce((a,h)=>a+h.par,0);
  delete cur.holes; Object.assign(cur,{type:"total",total:tot,par,holesPlayed:N,status:"done"}); delete cur.out; delete cur.in;
  if(o) cur.out=o; if(i) cur.in=i;
  $("toTotalBox").hidden=true; await flush(); openRound(cur.id,true);
};
// 왼쪽 위 ←: 기록 중이면 홈으로(자동 저장됨), 완료한 라운드를 고치는 중이면 '수정 완료'와 같음
$("topBack").onclick=()=>{
  if(!$("scrInfo").hidden) return infoReturn();
  if(!$("scrLesson").hidden) return leaveLesson();
  if(!$("scrSetup").hidden||!$("scrRounds").hidden||!$("scrMore").hidden){ show("Home"); renderHome(); return }
  if($("scrPlay").hidden||!cur) return;
  if(cur.status==="done") return $("doneEditBtn").click();
  flush();cur=null;show("Home");renderHome() };

/* ---------- round info edit (date / club / courses / mates) ----------
   필드 레슨도 같은 화면을 쓴다(infoFrom="lesson"): 티·동반자·파 안내는 숨기고, 저장은 레슨 쪽에 */
let infoFrom="play";
const infoMates=mateBox("iMates");
function infoFill(){
  const club=$("iClub").value.trim(); const cs=clubCourses(club);
  $("iBackWrap").hidden=!cur.back; $("iFrontLbl").textContent=cur.back?"전반 코스":"코스";
  [["iFront","front"],["iBack","back"]].forEach(([sid,half])=>{
    const curC=cur[half]; if(!curC) return; const inList=cs.some(c=>c.id===curC.courseId);
    let o=(!inList?`<option value="__keep">${esc(curC.course)} (현재 유지)</option>`:"")
      + cs.map(c=>`<option value="${c.id}">${esc(c.name)} (파${c.pars.reduce((a,b)=>a+b,0)})</option>`).join("")
      + `<option value="__new">＋ 새 코스 (기본 배치)</option>`;
    $(sid).innerHTML=o; $(sid).value = inList?curC.courseId:"__keep";
  });
  infoTee();
}
function infoTee(){   // 고른 코스의 티 목록. 직접 고른 티가 있으면 유지
  const sel=[["iFront","front"],["iBack","back"]].filter(([,h])=>cur[h]).map(([k,h])=>$(k).value==="__keep"?courseOf(cur,cur[h]):pickCourse($(k).value));
  fillTeeSelect($("iTee"), sel, $("iTee").dataset.touched?$("iTee").value:cur.tee, true);
}
$("iFront").addEventListener("change",infoTee); $("iBack").addEventListener("change",infoTee);
function openInfo(from,toMates){   // toMates: 동반자 칸으로 바로
  infoFrom=from; fillClubList();
  $("iDate").value=cur.date; $("iClub").value=cur.club; delete $("iTee").dataset.touched; syncClears(); infoFill(); infoMates.set(cur.mates); $("infoMsg").textContent=""; show("Info");
  const les=from==="lesson"; $("iTeeWrap").hidden=$("iMatesWrap").hidden=$("infoNote").hidden=les; $("iFront").parentElement.hidden=!cur.front;
  if(les) $("topTitle").textContent="레슨 정보 수정";
  if(toMates) infoMates.focus();
}
$("iClub").addEventListener("input",infoFill);
$("iTee").onchange=()=>{$("iTee").dataset.touched="1"};
$("playInfo").onclick=()=>{flush();openInfo("play")};
function infoReturn(){
  if(infoFrom==="lesson"){ const id=cur.id; cur=null; return openLesson(id,lessonFrom) }
  if(infoFrom==="play"){renderPlay();show("Play")} else openRound(cur.id);
}

$("infoSave").onclick=async()=>{
  const date=$("iDate").value, club=$("iClub").value.trim();
  if(!date||!club){$("infoMsg").textContent="날짜와 골프장을 입력해 주세요.";return}
  $("infoSave").disabled=true;
  try{
    if(infoFrom==="lesson"){   // 레슨: 날짜·골프장·코스만 ({courseId,course} 모양 그대로)
      const x=lessons.find(y=>y.id===cur.id), up={date,club,updatedAt:Date.now()};
      for(const [sid,half,fb] of [["iFront","front","전반"],["iBack","back","후반"]]){
        if(!cur[half]||$(sid).value==="__keep") continue;
        const info=await resolveCourse($(sid).value,club,"",fb); up[half]={courseId:info.courseId,course:info.course};
      }
      if(x) Object.assign(x,up); if(lcol) await lcol.doc(cur.id).update(up);
      $("infoSave").disabled=false; return infoReturn();
    }
    cur.date=date; cur.club=club;
    if($("iTee").value) cur.tee=$("iTee").value; else delete cur.tee;
    const mates=infoMates.get(); if(mates.length) cur.mates=mates; else delete cur.mates;
    for(const [sid,half,off,fb] of [["iFront","front",0,"전반"],["iBack","back",9,"후반"]]){
      if(!cur[half]) continue;
      const sel=$(sid).value; if(sel==="__keep") continue;
      const info=await resolveCourse(sel,club,"",fb);
      cur[half]=info;
      if(cur.holes) for(let j=0;j<9;j++){const h=cur.holes[off+j]; if(!h) break; h.par=info.pars[j];
        if(h.par<4) h.fw=null; else if(!h.fw) h.fw="H"; clampPutts(h);}
    }
    if(isTotal(cur)){const ps=[...(cur.front.pars||[]),...((cur.back&&cur.back.pars)||[])]; if(ps.length===holesOf(cur)&&ps.every(x=>typeof x==="number")) cur.par=ps.reduce((a,b)=>a+b,0);}
    await flush(); infoReturn();
  }catch(e){$("infoMsg").textContent="저장하지 못했습니다: "+(e.message||e.code)}
  $("infoSave").disabled=false;
};

/* ---------- 홀 메모: 바쁠 때 말·글로 대충 남기고, 나중에 보면서 구질 등을 입력 ---------- */
$("memoIn").addEventListener("input",()=>{
  const h=cur&&cur.holes[hole]; if(!h) return;
  const v=$("memoIn").value; if(v.trim()) h.memo=v; else delete h.memo;
  $("memoSaved").textContent="저장됨"; queueSave(); markStrip(); growMemo();
});
function growMemo(){const t=$("memoIn"); t.style.height="auto"; t.style.height=Math.max(24,t.scrollHeight)+"px"}
function markStrip(){ [...$("strip").querySelectorAll("button[data-h]")].forEach(b=>b.classList.toggle("memo",!!cur.holes[+b.dataset.h].memo));
  const has=!!(cur.holes[hole]&&cur.holes[hole].memo); $("memoBtn").classList.toggle("has",has); $("memoBtn").setAttribute("aria-label",has?"홀 메모 (남긴 메모 있음)":"홀 메모 남기기") }
// 아래 고정 메모 버튼: 어디까지 내려와 있든 메모 칸으로 가서 바로 입력 (메모 칸 자체는 화면 맨 아래)
$("memoBtn").onclick=()=>{ const t=$("memoIn"); t.focus({preventScroll:true}); $("scroller").scrollTo({top:$("scroller").scrollHeight,behavior:reduceMotion()?"auto":"smooth"}); try{t.setSelectionRange(t.value.length,t.value.length)}catch(e){} };

/* ---------- 🎤 speech (Web Speech API) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
// 아이폰 홈 화면 앱에서는 웹 음성 인식이 "듣는 중"에서 멈추며 앱 전체가 먹통이 되는 WebKit 문제가 있어
// 마이크 버튼을 숨기고 키보드의 🎤(받아쓰기)를 쓰게 한다. Safari 탭 등 다른 환경에서만 버튼을 보인다.
const iosHomeApp = (navigator.standalone===true || matchMedia("(display-mode: standalone)").matches)
  && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1));
// 마이크 버튼 하나를 입력 칸 하나에 연결 (홀 메모 · 레슨 메모)
function bindMic(btn,ic,ta,heard,lbl,lblTxt){
  if(!SR||iosHomeApp) return;
  $(btn).hidden=false; $(ic).setAttribute("hidden",""); $(lbl).textContent=lblTxt;
  let rec=null;
  $(btn).onclick=()=>{
    if(rec){rec.abort();return}   // stop()은 결과를 기다리다 멈출 수 있어 바로 끊는다
    rec=new SR(); rec.lang="ko-KR"; rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
    let finalText="";
    $(btn).classList.add("on"); $(heard).className="heard"; $(heard).textContent="듣는 중… 말씀하세요";
    const base=$(ta).value.replace(/\s+$/,""), join=t=>(base?base+" ":"")+t;
    rec.onresult=e=>{let t="";for(const r of e.results){t+=r[0].transcript;if(r.isFinal)finalText=t} $(ta).value=join(t)};
    rec.onerror=e=>{$(heard).className="heard err";
      $(heard).textContent = e.error==="not-allowed"||e.error==="service-not-allowed" ? "마이크 권한이 없습니다. 아이폰 설정에서 마이크·Siri 허용을 확인하거나 키보드의 🎤를 쓰세요."
        : e.error==="no-speech" ? "말소리를 듣지 못했어요. 다시 눌러 주세요." : "음성 인식 오류 ("+e.error+")"};
    // 10초 안에 끝나지 않으면 강제로 끊어 "듣는 중"에 갇히지 않게 한다
    const guard=setTimeout(()=>{ if(rec){ try{rec.abort()}catch(e){} } },10000);
    rec.onend=()=>{clearTimeout(guard); $(btn).classList.remove("on"); rec=null;
      const t=finalText.trim();
      $(ta).value=t?join(t):base; $(ta).dispatchEvent(new Event("input"));
      if($(heard).textContent==="듣는 중… 말씀하세요") $(heard).textContent=""};
    try{rec.start()}catch(e){clearTimeout(guard);$(btn).classList.remove("on");rec=null;$(heard).textContent=""}
  };
}
bindMic("micBtn","micIc","memoIn","heard","voiceLbl","마이크를 누르고 말하면 메모로 남아요 · 바쁠 땐 대충 남기고 나중에 보며 입력하세요");
bindMic("lMic","lMicIc","lMemo","lHeard","lVoiceLbl","마이크를 누르고 말하면 메모로 남아요 · 타이핑도 돼요");
