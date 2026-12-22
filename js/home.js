"use strict";
// 홈 화면
/* ---------- HOME ---------- */
function doneRounds(){return rounds.filter(r=>r.status==="done").sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||0)-(a.createdAt||0))}

function setYearOpen(open){
  $("yearPanel").hidden=!open; $("yearBtn").classList.toggle("on",open); $("yearBtn").setAttribute("aria-expanded",open);
  if(open) renderYearly();
}
$("yearBtn").onclick=()=>setYearOpen($("yearPanel").hidden);
$("yearClose").onclick=()=>setYearOpen(false);
/* 분석 기간 막대: range = 5 | 10 (최근 N라운드) · "2026" (그 해 시즌) · 0 (전체). 고른 값은 이 기기에만 기억 */
let recentN=5, seasonY=null;
try{ const v=JSON.parse(localStorage.getItem("gsb.statRange")||"null"); if(v){ recentN=v.n===10?10:5; seasonY=v.y||null; range=v.k==="season"&&v.y?String(v.y):v.k==="all"?0:recentN } }catch(e){}
const seasonYears=()=>{ const y=[...new Set(statRounds().map(r=>r.date.slice(0,4)))].sort().reverse(); return y.length?y:[String(new Date().getFullYear())] };
function setRange(k,v){
  if(k==="recent"){ recentN=v; range=v } else if(k==="season"){ seasonY=v; range=v } else range=0;
  try{ localStorage.setItem("gsb.statRange",JSON.stringify({k,n:recentN,y:seasonY})) }catch(e){}
  closeRangeMenu(); renderStats();
}
function paintRangeBar(){
  const ys=seasonYears(); if(!seasonY||!ys.includes(seasonY)) seasonY=ys[0];
  if(typeof range==="string"&&!ys.includes(range)) range=seasonY;
  const k=typeof range==="string"?"season":range?"recent":"all";
  $("rRecent").textContent=`최근 ${recentN}라운드`; $("rSeason").textContent=`${seasonY} 시즌`;
  [...$("rangeBar").querySelectorAll(":scope>button")].forEach(b=>{const on=b.dataset.k===k; b.classList.toggle("on",on); b.setAttribute("aria-pressed",on)});
}
function closeRangeMenu(){ $("rangeMenu").hidden=true; $("rangeBar").querySelectorAll(".open").forEach(b=>{b.classList.remove("open");b.setAttribute("aria-expanded","false")}) }
$("rangeBar").onclick=e=>{
  const it=e.target.closest(".rmenu [data-v]"); if(it){ const k=it.dataset.k; setRange(k,k==="recent"?+it.dataset.v:it.dataset.v); return }
  const b=e.target.closest("#rangeBar>button"); if(!b) return;
  if(b.dataset.k==="all"){ setRange("all"); return }
  const m=$("rangeMenu"), wasOpen=b.classList.contains("open"); closeRangeMenu(); if(wasOpen) return;
  const all=statRounds(), cnt=y=>all.filter(r=>r.date.startsWith(y)).length;
  const items=b.dataset.k==="recent"?[5,10].map(n=>[n,`최근 ${n}라운드`,"",range===n])
    :seasonYears().map(y=>[y,`${y} 시즌`,`${cnt(y)}라운드`,range===y]);
  m.innerHTML=items.map(([v,t,sub,on])=>`<button role="menuitemradio" aria-checked="${on}" data-k="${b.dataset.k}" data-v="${v}" class="${on?"on":""}"><span>${t}${sub?`<small>${sub}</small>`:""}</span></button>`).join("");
  // 메뉴를 누른 버튼 아래에 맞춤 (화면 밖으로 나가지 않게)
  const bar=$("rangeBar").getBoundingClientRect(), r=b.getBoundingClientRect(), w=Math.max(170,r.width);
  m.style.left=Math.min(Math.max(r.left-bar.left,16),bar.width-16-w)+"px"; m.style.width=w+"px";
  m.hidden=false; b.classList.add("open"); b.setAttribute("aria-expanded","true");
};
document.addEventListener("click",e=>{ if(!$("rangeMenu").hidden&&!e.target.closest("#rangeBar")) closeRangeMenu() },true);

// 홈 머리글: 진행 중이면 "● 라운드 진행 중 · 골프장", 아니면 인사
function homeHead(){
  const p=playingRound();
  $("homeTitle").textContent = userName?`안녕하세요, ${userName}님`:"나의 골프 스코어북";
  const ls=!p&&liveLesson();
  $("homeSub").innerHTML = p ? `<i class="live"></i>라운드 진행 중 · ${esc(p.club)}` : ls ? `<i class="live"></i>필드 레슨 중 · ${esc(ls.club)}` : `${handName()} · ${new Date().getFullYear()} 시즌`;
  renderInstallNote();
}
function renderHome(){
  const playing = playingRound(); updFab(); homeHead();
  if(playing){
    const dn=playing.holes.filter(h=>h.done), rel=dn.reduce((a,h)=>a+h.d,0), N=playing.holes.length;
    const f=playing.holes.findIndex(h=>!h.done), at=Number.isInteger(playing.at)&&playing.at>=0&&playing.at<N?playing.at:(f<0?N-1:f);
    const g=setOn("ghost")&&playing.ghost?ghostDiff(playing,true):null;
    const sub=[`${dn.length}/${N}홀`, dn.length?`<b class="${relCls(rel)}">${relTxt(rel)}</b>`:"",
      g&&g.d?`고스트보다 <b class="${g.d<0?"under":"over"}">${Math.abs(g.d)}타 ${g.d<0?"앞":"뒤"}</b>`:g?"고스트와 동률":""].filter(Boolean).join(" · ");
    // 진행 중 라운드: 이어서 기록 / ⋯ → 삭제 (한 번 더 확인)
    const acts=confirm=>{ $("resumeActs").innerHTML = confirm
        ? `<span class="note">이 라운드를 삭제할까요? 되돌릴 수 없어요.</span><span class="row"><button class="danger" id="resumeDelYes">삭제</button><button class="ghost" id="resumeDelNo">취소</button></span>`
        : `<button class="outline" id="resumeBtn">이어서 기록하기</button>`;
      if(confirm){
        $("resumeDelYes").onclick=async()=>{ if(cur&&cur.id===playing.id) cur=null; try{await rcol.doc(playing.id).delete()}catch(e){};
          rounds=rounds.filter(r=>r.id!==playing.id); renderHome() };
        $("resumeDelNo").onclick=()=>acts(false);
      } else $("resumeBtn").onclick=()=>openPlay(playing.id) };
    $("resumeBox").innerHTML=`<section class="panel live"><div class="lmain"><b>${at%9+1}번 홀 차례예요</b><small>${sub}</small><div id="resumeActs"></div></div>
      <img src="${window.SeasonTheme?SeasonTheme.heroSrc():'images/home-live-aerial.jpg'}" alt="" onerror="this.style.visibility='hidden'"><button class="iconbtn more" id="resumeMore" aria-label="진행 중 라운드 메뉴 (삭제)"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button></section>`;
    $("resumeMore").onclick=()=>acts(true);
    acts(false);
  } else if(liveLesson()){
    // 오늘 필드 레슨: 라운드처럼 홈 맨 위에서 바로 메모 이어 쓰기
    const x=liveLesson(), n=(lessonText(x).match(/\S.*$/gm)||[]).length;
    $("resumeBox").innerHTML=`<section class="panel live"><div class="lmain"><b>필드 레슨 중이에요</b><small>${esc([courseTxt(x,"·"),n?`메모 ${n}줄`:"아직 메모 없음"].filter(Boolean).join(" · "))}</small>
      <div id="resumeActs"><button class="outline" id="lessonResume">메모 이어 쓰기</button></div></div>
      <img src="${window.SeasonTheme?SeasonTheme.heroSrc():'images/home-live-aerial.jpg'}" alt="" onerror="this.style.visibility='hidden'"></section>`;
    $("lessonResume").onclick=()=>openLesson(x.id,"Home");
  } else $("resumeBox").innerHTML="";
  renderSched(); renderHero(); renderMissionNote();
  renderRoundList();
}
/* 평균 카드: 고른 기간(5R·10R·3달·1년·전체)의 평균과 직전 같은 길이 구간 대비 변화량.
   꺾은선은 그 구간 + 비교한 직전 구간 (아래로 갈수록 큰 타수 = 위로 가면 좋아짐), 점선 = 구간 평균 */
let homePeriod="5";
try{ homePeriod=localStorage.getItem("gsb.homePeriod")||"5" }catch(e){}
const PERIODS=[["5","5R"],["10","10R"],["3m","3달"],["1y","1년"],["all","전체"]];
const avgOf=a=>a.reduce((x,y)=>x+y,0)/a.length;
function periodSplit(all,k){   // all: 최근 것부터. {cur, prev, label}
  if(k==="5"||k==="10"){ const n=+k; return {cur:all.slice(0,n),prev:all.slice(n,2*n),label:`최근 ${Math.min(n,all.length)}라운드 평균`,base:`이전 ${n}라운드 대비`} }
  if(k==="all"){ const h=Math.floor(all.length/2); return {cur:all,prev:[],half:[all.slice(0,h),all.slice(h)],label:`전체 ${all.length}라운드 평균`,base:"처음 절반 대비 최근 절반"} }
  const mon=k==="3m"?3:12, d=new Date(); d.setMonth(d.getMonth()-mon); const c1=d.toISOString().slice(0,10); d.setMonth(d.getMonth()-mon); const c2=d.toISOString().slice(0,10);
  return {cur:all.filter(r=>r.date>c1),prev:all.filter(r=>r.date>c2&&r.date<=c1),label:k==="3m"?"최근 3달 평균":"최근 1년 평균",base:k==="3m"?"이전 3달 대비":"이전 1년 대비"};
}
function periodDelta(sp){
  const sc=r=>scoreOf(r).tot;
  if(sp.half) return sp.half[0].length&&sp.half[1].length?avgOf(sp.half[0].map(sc))-avgOf(sp.half[1].map(sc)):null;
  return sp.cur.length&&sp.prev.length?avgOf(sp.cur.map(sc))-avgOf(sp.prev.map(sc)):null;
}
const dTxt=v=>v==null?"—":Math.abs(v)<0.05?"0.0":(v<0?"−":"+")+Math.abs(v).toFixed(1);
const dCls=v=>v==null||Math.abs(v)<0.05?"":v<0?"under":"over";
function renderHero(){
  const all=statRounds(), hero=$("hero");
  if(!all.length){
    const only9=doneRounds().length>0;
    hero.innerHTML=`<div class="welcome"><b>${only9?"18홀 라운드를 기록해 보세요":"첫 라운드를 기록해 보세요"}</b>
      <p class="note">${only9?"평균·베스트·흐름은 18홀 라운드로만 계산합니다. 9홀 라운드는 아래 기록 목록에서 볼 수 있어요.":"홀별로 스코어·퍼팅·페어웨이·구질을 남기면 평균 타수와 약점이 여기에 정리됩니다. 총 타수만 빠르게 기록할 수도 있어요."}</p>
      <button class="primary big" id="heroStart">새 라운드 시작</button></div>`;
    $("heroStart").onclick=startNewRound; return;
  }
  const sc=r=>scoreOf(r).tot, sp=periodSplit(all,homePeriod), d=periodDelta(sp);
  const curR=sp.cur.length?sp.cur:all.slice(0,1), a=avgOf(curR.map(sc));
  // 꺾은선: 고른 구간 + 직전 구간 (최대 30라운드), 옛날 → 최근
  const pr=[...curR,...(sp.prev||[])].slice(0,30).reverse(), pts=pr.map(sc);
  const W=Math.max(260,Math.round((hero.clientWidth||390)-40)), H=176, top=30, bot=150, px=10;
  let chart="";
  if(pts.length>=2){
    const lo=Math.min(...pts)-2, hi=Math.max(...pts)+2, X=i=>px+i*(W-70-px)/(pts.length-1), Y=v=>top+(hi-v)/(hi-lo)*(bot-top);
    const Yd=Y;   // 높은 타수가 위, 낮은 타수가 아래 (예전 통계 그래프와 같은 방향)
    const path=pts.map((v,i)=>`${i?"L":"M"}${X(i).toFixed(1)} ${Yd(v).toFixed(1)}`).join(" ");
    const L=pts.length-1, mx=pts.indexOf(Math.max(...pts)), mn=pts.lastIndexOf(Math.min(...pts)), ay=Yd(a);
    const lab=(i,txt,below)=>{ const x=Math.min(Math.max(X(i),34),W-34), y=Yd(pts[i]);
      return `<circle cx="${X(i).toFixed(1)}" cy="${(below?y+12:y-12).toFixed(1)}" r="2.2" fill="var(--t4)"/><text x="${x.toFixed(1)}" y="${(below?y+28:y-20).toFixed(1)}" text-anchor="middle">${txt}</text>` };
    chart=`<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 ${pts.length}라운드 스코어 흐름. 최고 ${pts[mx]}타, 최저 ${pts[mn]}타">
      <line x1="0" x2="${W}" y1="${ay.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="var(--t4)" stroke-width="1.2" stroke-dasharray="1.5 4" stroke-linecap="round"/>
      <path d="${path}" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts[mx]!==pts[mn]?lab(mx,`최고 ${pts[mx]}타`,false)+(mn!==L?lab(mn,`최저 ${pts[mn]}타`,true):""):""}
      <circle cx="${X(L).toFixed(1)}" cy="${Yd(pts[L]).toFixed(1)}" r="7" fill="none" stroke="var(--brand)" stroke-width="1.5" opacity=".5"/>
      <circle cx="${X(L).toFixed(1)}" cy="${Yd(pts[L]).toFixed(1)}" r="3.6" fill="var(--brand)"/>
      <text x="${Math.min(X(L)+12,W-2).toFixed(1)}" y="${(Yd(pts[L])+(mn===L?20:5)).toFixed(1)}" text-anchor="${X(L)+40>W?"end":"start"}" class="lastv">${mn===L?"최저 ":""}${pts[L]}타</text>
    </svg>`;
  }
  hero.innerHTML=`<div class="ah"><span>${sp.label}</span><button class="linkbtn" id="toStats">분석 보기</button></div>
    <div class="big">${curR.length?a.toFixed(1):"—"}타</div>
    <div class="dl"><b class="${dCls(d)}">${d==null?"비교할 이전 기록이 없어요":dTxt(d)+"타"}</b>${d==null?"":` <span>${sp.base}</span>`}</div>
    ${chart}
    <div class="periods" id="periods">${PERIODS.map(([k,n])=>{const v=periodDelta(periodSplit(all,k));return `<button data-p="${k}" class="${k===homePeriod?"on":""}" aria-pressed="${k===homePeriod}"><span>${n}</span><b class="${dCls(v)}">${dTxt(v)}</b></button>`}).join("")}</div>`;
  $("toStats").onclick=()=>{renderStats();show("Stats")};
  $("periods").onclick=e=>{const b=e.target.closest("[data-p]"); if(!b) return; homePeriod=b.dataset.p; try{localStorage.setItem("gsb.homePeriod",homePeriod)}catch(_){} renderHero()};
}
// 보라 알림 띠: 진행 중 라운드의 미션, 없으면 다음 라운드용으로 골라 둔 미션
function renderMissionNote(){
  const p=playingRound(), nm=nextMission(), el=$("missionNote");
  const m=p&&p.mission&&MISSIONS[p.mission.type]?p.mission:null;
  el.hidden=!missionOn()||!m&&!nm; if(el.hidden) return;
  el.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="var(--notice-icon)" opacity=".25"/><circle cx="12" cy="12" r="5" fill="var(--notice-icon)"/></svg>
    <span>${m?`이번 미션은 ${esc(missionName(m))}예요`:`다음 라운드 미션은 ${esc(missionName(nm))}예요`}</span><svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>`;
  el.onclick=()=>m?openPlay(p.id):startNewRound();
}
// 진행 중인 라운드는 하나만: 있으면 가운데 버튼이 '이어서 입력'이 되고, 새 라운드 대신 그 라운드를 연다
const playingRound=()=>rounds.filter(r=>r.status==="playing").sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];
function updFab(){
  const p=playingRound();
  $("fabTab").setAttribute("aria-label",p?"진행 중인 라운드 이어서 기록":"새 라운드");
  $("fabIcon").setAttribute("d",p?"M7.5 4.8v14.4c0 .8.9 1.3 1.6.8l10.6-7.2a1 1 0 0 0 0-1.6L9.1 4c-.7-.5-1.6 0-1.6.8z":"M12 5v14M5 12h14"); $("fabIcon").classList.toggle("fill",!!p);
}
function startNewRound(){
  const p=playingRound(); if(p) return openPlay(p.id);
  openSetup("hole");
}
// 새 라운드 화면 열기. mode: hole(상세 기록) · score(타수만)
function openSetup(mode,msgEl=$("homeMsg")){
  if(!rcol){msgEl.textContent="저장소에 연결되지 않았습니다. 로그인 상태를 확인해 주세요.";return}
  schedStart=null; schedEdit=null; schedKind="round"; schedMates=[]; timeAuto=hmNow(); $("sTime").value=timeAuto; $("schedActs").hidden=true; $("sDate").value=today(); fillClubList(); $("sTee").innerHTML=""; delete $("sTee").dataset.touched;
  const last=doneRounds()[0]; if(last && !$("sClub").value) $("sClub").value=last.club;
  syncClears(); $("sGhost").value="best"; $("sMission").value=""; $("sMTarget").value="";
  $("modeSeg").querySelector(`[data-m="${mode}"]`).click();
  const nm=nextMission(); if(nm&&setupMode==="hole"&&MISSIONS[nm.type]&&nm.type!=="score") $("sMission").value=nm.type;
  fillMission();
  fillCourseSelects(); $("setupMsg").textContent=""; fillMateList(); renderMates(); show("Setup"); updSchedMode();
}
// 라운드 기록 → 일기 탭에서 고른 '다음 라운드 미션'. 기기에만 기억해 두고 새 라운드 미션 칸을 미리 채운다 (저장 형식은 그대로)
function nextMission(){ try{ const v=JSON.parse(localStorage.getItem("gsb.nextMission")||"null"); return v&&MISSIONS[v.type]?v:null }catch(e){ return null } }
$("tabBar").onclick=e=>{const t=e.target.closest("[data-tab]"); if(!t) return; const k=t.dataset.tab;
  if(k==="new") return startNewRound();
  if(k==="Stats") renderStats();
  if(k==="Courses"){clubSel=null;renderCourses();$("courseMsg").textContent=""}
  if(k==="Badges") renderBadges();
  show(k); if(k==="Home") renderHome();
};
$("menuBtn").onclick=()=>{$("moreMsg").textContent="";show("More")};

const inRange=(all,rg)=>typeof rg==="string"?all.filter(r=>r.date.startsWith(rg)):rg?all.slice(0,rg):all;
function renderStats(){
  const all=statRounds(), rs = inRange(all,range);
  paintRangeBar(); closeRangeMenu();
  renderInsights(all,rs);
  const full=rs.filter(hasDetail);
  if(!$("yearPanel").hidden) renderYearly();
  renderLoss(full); renderShapeTrend(); renderWxStats();
  // distribution: 파 대비 점수(d)만 있으면 되므로 파를 모르는 과거 홀별 기록도 포함
  const bins=[["버디 이하",d=>d<=-1,"var(--under)"],["파",d=>d===0,"var(--accent-soft)"],["보기",d=>d===1,"var(--even)"],["더블",d=>d===2,"var(--over)"],["트리플+",d=>d>=3,"var(--danger)"]];
  const dH=rs.filter(r=>!isTotal(r)).flatMap(r=>r.holes).filter(h=>typeof h.d==="number");
  if(!dH.length) $("dist").innerHTML=`<p class="note" style="margin:0">홀별로 기록한 라운드가 있으면 버디·파·보기 비율이 표시됩니다.</p>`;
  else { const cnt=bins.map(b=>dH.filter(h=>b[1](h.d)).length);
    $("dist").innerHTML=`<div class="stack">${bins.map((b,i)=>cnt[i]?`<i style="width:${cnt[i]/dH.length*100}%;background:${b[2]}" title="${b[0]} ${cnt[i]}"></i>`:"").join("")}</div>
    <div class="legend">${bins.map((b,i)=>`<span><i style="background:${b[2]};border:1px solid var(--line)"></i>${b[0]} ${Math.round(cnt[i]/dH.length*100)}%</span>`).join("")}</div>`; }
}
