"use strict";
// 라운드 기록 화면
/* ---------- ROUND DETAIL ---------- */
/* 라운드 기록 화면: 토스 종목 상세처럼 흰 바탕 + 밑줄 탭(요약·스코어·샷·일기).
   총타만 기록한 라운드는 요약·일기만, 홀별 타수만 기록한 라운드는 샷 탭 없음 */
let roundTab="sum", roundRel=false, roundId=null;
const halfName=(r,i)=>r.holes.length===18?(i<9?"전반":"후반"):"";
const cumulative=ds=>{let a=0;return ds.map(d=>a+=d)};
function prevRoundOf(r){   // 직전 라운드: 같은 홀 수(18/9)로 끝낸 라운드 중 바로 앞
  const n=holesOf(r), tot=scoreOf(r).tot; if(tot==null) return null;
  const list=doneRounds().filter(x=>x.id!==r.id&&holesOf(x)===n&&scoreOf(x).tot!=null&&byDate(x,r)<0);
  return list[0]||null;
}
function wasPb(r){ return isScoreR(r)&&computeBadges(withRound(r)).pbs.some(p=>p.id===r.id) }
function openRound(id,fresh){
  if(fresh) roundFrom="Home";
  const r = (cur&&cur.id===id)?cur:rounds.find(x=>x.id===id); if(!r) {show("Home");renderHome();return}
  if(roundId!==id){ roundTab="sum"; roundId=id }
  if(fresh){ const rr=clone(r); setTimeout(()=>celebrate(rr),300) }   // 새 배지·개인 베스트 축하
  renderRound(r,fresh);
  if(cur&&cur.status==="done") cur=null;
  show("Round");
}
function renderRound(r,fresh){
  const c=scoreOf(r), tot=isTotal(r), pk=!tot&&parKnown(r), det=!tot&&hasDetail(r), nine=is9(r);
  const pr=prevRoundOf(r), pv=pr?scoreOf(pr).tot:null, best=bestScore(), pb=!nine&&c.tot!=null&&c.tot===best;
  const dt=new Date(r.date+"T00:00"), dLab=`${dotDate(r.date).slice(5)} (${"일월화수목금토"[dt.getDay()]})`;
  const tabs=[["sum","요약",true],["score","스코어",!tot],["shot","샷",det],["diary","일기",true]];
  if(!tabs.find(t=>t[0]===roundTab)[2]) roundTab="sum";
  const big=roundRel&&c.rel!=null?relTxt(c.rel):`${c.tot??"–"}타`, small=roundRel&&c.rel!=null?`${c.tot??"–"}타`:relTxt(c.rel);
  const head=`<div class="rhead">
      ${fresh?`<span class="saved">라운드를 저장했어요</span>`:""}
      <div class="rclub"><b>${esc(r.club)}</b><span>${esc(courseTxt(r,"·"))}</span>${r.tee?`<em>${esc(teeKo(r.tee))} 티</em>`:""}${nine?`<em>9홀</em>`:""}${r.demo?`<em>예시</em>`:""}</div>
      ${r.weather?`<div class="rwx">${wxLine(r.weather,{rain:true})}</div>`:""}
      ${Array.isArray(r.mates)&&r.mates.length?`<button class="rmates" id="roundMates" aria-label="함께한 사람 · ${r.mates.map(esc).join(", ")} 수정">함께한 사람 · ${r.mates.map(esc).join(", ")}</button>`:""}
      <div class="rbig"><b>${big}</b>${c.rel!=null?`<div class="seg" id="relSeg"><button class="${roundRel?"":"on"}" data-v="0">타수</button><button class="${roundRel?"on":""}" data-v="1">파 대비</button></div>`:""}</div>
      <div class="rline">${c.rel!=null||roundRel?`<span class="${roundRel?"":relCls(c.rel)}">${small}</span>`:""}${pv!=null&&c.tot!=null&&pv!==c.tot?`<span class="${c.tot<pv?"under":"over"}">(직전보다 ${c.tot<pv?"−":"+"}${Math.abs(c.tot-pv)}타)</span>`:""}
        <small>${pb?`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.1l-5.7 3.2 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>개인 최고 · `:""}${dLab}</small></div>
    </div>
    <div class="utabs" role="tablist">${tabs.map(([k,n,on])=>`<button role="tab" data-t="${k}" aria-selected="${k===roundTab}" ${on?"":"disabled"}>${n}</button>`).join("")}</div>`;
  const body = roundTab==="sum"?roundSum(r,c):roundTab==="score"?roundScore(r,c):roundTab==="shot"?roundShot(r,c):roundDiary(r);
  $("roundBox").innerHTML=head+`<div class="rbody">${body}</div>`;
  $("roundBox").querySelector(".utabs").onclick=e=>{const b=e.target.closest("[data-t]"); if(!b||b.disabled) return; roundTab=b.dataset.t; renderRound(r); $("scroller").scrollTop=Math.min($("scroller").scrollTop,$("roundBox").querySelector(".utabs").offsetTop-8)};
  const rm=$("roundMates"); if(rm) rm.onclick=()=>{cur=clone(r);openInfo("round",true)};
  const rs=$("relSeg"); if(rs) rs.onclick=e=>{const b=e.target.closest("[data-v]"); if(!b) return; roundRel=b.dataset.v==="1"; renderRound(r)};
  $("roundBack").setAttribute("aria-label", roundFrom==="Rounds" ? "전체 라운드로" : roundFrom==="Courses" ? "코스로" : "홈으로");
  $("roundShare").onclick=$("roundShare2").onclick=()=>openShare(r);
  $("roundMore").onclick=()=>roundMenu(r);
  $("roundEdit").hidden=!det&&!tot; $("roundEdit").textContent=tot?"타수 수정":"홀별 수정";
  $("roundEdit").onclick=()=>{ if(tot){ roundTab="sum"; renderRound(r); $("totEdit").hidden=false; $("teTotal").focus() } else {cur=clone(r);hole=0;renderPlay();show("Play")} };
  if(roundTab==="diary") bindDiary(r);
  if(roundTab==="diary"&&det) $("roundBox").querySelectorAll(".memorow").forEach(b=>b.onclick=()=>{cur=clone(r);hole=+b.dataset.h;renderPlay();show("Play");scrollTop()});
  if(roundTab==="diary") $("roundBox").querySelectorAll("[data-nm]").forEach(b=>b.onclick=()=>{
    const v=b.dataset.nm, curM=nextMission(); try{ if(curM&&curM.type===v) localStorage.removeItem("gsb.nextMission"); else localStorage.setItem("gsb.nextMission",JSON.stringify({type:v,target:MISSIONS[v][1]})) }catch(e){}
    renderRound(r) });
  if(tot&&roundTab==="sum") bindTotEdit(r);
}
// ⋯ 메뉴: 코스·날짜·동반자 수정 · 타수만 남기기 · 삭제(한 번 더 확인). 필드 레슨도 같은 메뉴(les=true, 동반자·타수만 남기기 없음)
function roundMenu(r,les=false){
  const det=!les&&!isTotal(r)&&hasDetail(r);
  showOv(`<div class="ovcard sheet"><h3>${esc(r.club)} · ${dotDate(r.date)}</h3>
    <button class="sitem" id="mInfo">${les?"코스·날짜":"코스·날짜·동반자"} 수정</button>
    ${det?`<button class="sitem" id="mScoreOnly">타수만 남기기<small>퍼팅·페어웨이·구질·벌타를 지우고 타수만 남겨요</small></button>`:""}
    <button class="sitem danger" id="mDel">${les?"레슨":"라운드"} 삭제</button>
    <button class="ghost big" id="ovClose">닫기</button></div>`);
  $("mInfo").onclick=()=>{closeOv();cur=clone(r);openInfo(les?"lesson":"round")};
  $("mDel").onclick=()=>{ const b=$("mDel"); if(!b.dataset.ok){ b.dataset.ok="1"; b.innerHTML="정말 삭제할까요? 되돌릴 수 없어요<small>한 번 더 누르면 삭제</small>"; return }
    closeOv(); if(les) return delLesson(r.id); (async()=>{ try{await rcol.doc(r.id).delete();}catch(e){}; cur=null; rounds=rounds.filter(x=>x.id!==r.id); leaveRound() })() };
  // 타수만 넣고 나머지가 기본값(2퍼트·적중 등)으로 저장된 기록을 바로잡는다: 퍼팅·FW·구질·벌타를 지우고 타수만 남김
  if(det) $("mScoreOnly").onclick=async()=>{ const b=$("mScoreOnly");
    if(!b.dataset.ok){ b.dataset.ok="1"; b.innerHTML="퍼팅·FW·구질 지우기<small>한 번 더 누르면 실행</small>"; return; }
    closeOv(); cur=clone(r); cur.holes=cur.holes.map(h=>{const o={par:h.par,d:h.d,done:true}; if(h.memo) o.memo=h.memo; return o});
    const x=rounds.find(y=>y.id===r.id); if(x) x.holes=clone(cur.holes);
    await flush(); openRound(r.id); };
}
// ---- 요약 탭 ----
function roundSum(r,c){
  const tot=isTotal(r), out=[];
  if(r.ghost&&!tot){ const g=ghostDiff(r,false); if(g){ const kinds=[...new Set(["front","back"].map(k=>r.ghost[k]&&r.ghost[k].label).filter(Boolean).map(l=>/직전/.test(l)?"직전":"베스트"))];
    const gt=ghostStrokes(r).reduce((a,v)=>a+(v||0),0), ls=`${kinds.join("·")} ${gt}타`;
    out.push(`<div class="notice flat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V10a7 7 0 0 1 14 0v10l-2.3-1.6L14.3 20 12 18.4 9.7 20l-2.4-1.6z" fill="none" stroke="var(--notice-icon)" stroke-width="2" stroke-linejoin="round"/></svg><span>${g.d<0?`고스트(${ls})를 ${-g.d}타 차로 이겼어요`:g.d>0?`고스트(${ls})에 ${g.d}타 차로 졌어요`:`고스트(${ls})와 비겼어요`}${g.n<r.holes.length?` · ${g.n}홀 비교`:""}</span></div>`) } }
  if(tot){
    const nine=is9(r);
    out.push(`<div class="kv3">${nine?`<div><small>총타</small><b>${r.total}</b></div><div><small>홀 수</small><b>9홀</b></div>`:`<div><small>전반</small><b>${r.out??"—"}</b></div><div><small>후반</small><b>${r.in??"—"}</b></div>`}<div><small>파</small><b>${c.par??"—"}</b></div></div>
      <p class="note pad">${nine?"총 타수만 기록한 9홀 라운드예요. 기록 목록에만 남고 통계에는 들어가지 않습니다.":"총 타수만 기록한 라운드예요. 평균·베스트·스코어 흐름에 반영되고, 퍼팅·적중률·구질 통계에는 들어가지 않습니다."}</p>
      <div class="notice gray"><span>홀별 기록이 없어서 스코어·샷 탭은 비어 있어요</span></div>
      <div id="totEdit" hidden class="grid2 pad">
        <label class="full">총 타수<input type="number" id="teTotal" inputmode="numeric" value="${r.total}"></label>
        <label ${nine?"hidden":""}>전반 (선택)<input type="number" id="teOut" inputmode="numeric" value="${r.out??""}"></label>
        <label ${nine?"hidden":""}>후반 (선택)<input type="number" id="teIn" inputmode="numeric" value="${r.in??""}"></label>
        <p class="msg err full" id="teMsg"></p>
        <div class="row full"><button class="primary" id="teSave">저장</button><button class="ghost" id="teCancel">취소</button></div>
      </div>`);
  } else {
    const hs=r.holes, N=hs.length, pk=parKnown(r);
    if(hasDetail(r)) out.push(`<div class="mline3"><span>퍼팅</span><b>${c.putts}</b><span>페어웨이</span><b>${c.fwN?Math.round(c.fwH/c.fwN*100)+"%":"—"}</b><span class="r">그린 적중</span><b>${Math.round(c.gir/N*100)}%</b></div>`);
    out.push(flowChart(r));
    const sumD=f=>hs.filter(f).reduce((a,h)=>a+(+h.d||0),0), chip=(k,v)=>`<div><span>${k}</span><b class="${relCls(v)}">${relTxt(v)}</b></div>`;
    const chips=[...(N===18?[chip("전반",sumD((h,i)=>i<9)),chip("후반",sumD((h,i)=>i>=9))]:[]),...(pk?[...new Set(hs.map(h=>h.par))].filter(p=>p>=3).sort((a,b)=>a-b).map(p=>chip("파"+p,sumD(h=>h.par===p))):[])];
    if(chips.length) out.push(`<div class="chips5" style="grid-template-columns:repeat(${chips.length},minmax(0,1fr))">${chips.join("")}</div>`);
  }
  // 이번 라운드 성과: 개인 최고 · 미션 · 받은 배지
  const wins=[], ic={pb:"M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z",ok:"M5 12.5l4.5 4.5L19 7.5",no:"M6 6l12 12M18 6 6 18",bd:"M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z"};
  const win=(k,tone,name,sub,v)=>`<div class="lrow"><span class="ltile sm w-${tone}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[k]}"/></svg></span><span class="lmain"><b>${name}</b><small>${sub}</small></span><span class="lval"><b class="w-${tone}">${v}</b></span></div>`;
  if(wasPb(r)){ const prev=scoreRounds(rounds.filter(x=>x.id!==r.id&&byDate(x,r)<0)).map(x=>scoreOf(x).tot); wins.push(win("pb","gold","개인 최고 기록",prev.length?`종전 ${Math.min(...prev)}타 → ${c.tot}타`:`${c.tot}타`,"NEW")) }
  const ms=missionState(r); if(ms) wins.push(win(ms.ok?"ok":"no",ms.ok?"green":"gray",ms.ok?"미션 성공":"미션 실패",`${esc(missionName(r.mission))}${ms.n!=null?` · 이번 ${ms.n}개`:ms.txt?` · ${esc(ms.txt.replace(/^현재 /,"이번 "))}`:""}`,ms.ok?"성공":"실패"));
  if(isScoreR(r)){ const bs=roundBadges(r).filter(b=>b.id!=="pb"); if(bs.length) wins.push(win("bd","blue",`배지 ${bs.length}개 획득`,bs.map(b=>esc(b.name)).join(" · "),`+${bs.length}`)) }
  const notes=[];
  if(!tot&&!parKnown(r)) notes.push("홀별 파를 모르는 기록이라 홀마다 파 대비 점수(±)와 총타만 표시합니다.");
  else if(!tot&&!hasDetail(r)) notes.push("타수만 기록한 라운드라 퍼팅·페어웨이·구질 통계에는 들어가지 않습니다.");
  if(is9(r)&&!tot) notes.push("9홀 라운드는 기록 목록에만 남고 통계에는 들어가지 않습니다.");
  return out.join("")+`<div class="band"></div><h2 class="sec">이번 라운드 성과</h2>`+
    (wins.length?`<div class="lrows">${wins.join("")}</div>`:`<p class="note pad">이번 라운드에서 새로 받은 배지나 기록은 없어요.</p>`)+
    notes.map(t=>`<p class="note pad">${t}</p>`).join("");
}
function bindTotEdit(r){
  const nine=is9(r), id=r.id;
  $("teCancel").onclick=()=>{$("totEdit").hidden=true};
  $("teSave").onclick=async()=>{
    const tot=+$("teTotal").value, o=nine?null:(+$("teOut").value||null), i=nine?null:(+$("teIn").value||null);
    if(!(nine?(tot>=20&&tot<=100):(tot>=40&&tot<=200))){$("teMsg").textContent="총 타수를 입력해 주세요.";return}
    if(o&&i&&o+i!==tot){$("teMsg").textContent=`전반 ${o} + 후반 ${i} = ${o+i}타로 총 타수와 다릅니다.`;return}
    cur=clone(r); cur.total=tot; delete cur.out; delete cur.in; if(o)cur.out=o; if(i)cur.in=i;
    await flush(); openRound(id);
  };
}
// 흐름: 홀 순서대로 누적 파 대비 (나 = 초록 실선, 고스트 = 회색 점선)
function flowChart(r){
  const hs=r.holes, N=hs.length, me=cumulative(hs.map(h=>+h.d||0));
  const gs=r.ghost?ghostStrokes(r):[], gOk=gs.length&&gs.every(v=>v!=null), gh=gOk?cumulative(hs.map((h,i)=>gs[i]-h.par)):null;
  const W=Math.max(300,Math.round(($("roundBox").clientWidth||390))), H=200, x0=20, x1=W-90, top=30, bot=172;
  const all=[0,...me,...(gh||[])], mx=Math.max(...all,4), mn=Math.min(...all,0);
  const X=i=>x0+i*(x1-x0)/N, Y=v=>bot-(v-mn)/(mx-mn)*(bot-top);
  const path=a=>`M${X(0)} ${Y(0).toFixed(1)}`+a.map((v,i)=>` L${X(i+1).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
  const ex=X(N), my=Y(me[N-1]), gy=gh?Y(gh[N-1]):null, apart=gh&&Math.abs(my-gy)<22, mUp=!gh||me[N-1]>=gh[N-1];
  return `<div class="flowh"><span>흐름 <small>누적 파 대비</small></span>${gh?`<span class="lg"><i class="me"></i>나<i class="gh"></i>고스트</span>`:""}</div>
    <svg class="flow" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${N}홀 누적 파 대비: 나 ${relTxt(me[N-1])}${gh?`, 고스트 ${relTxt(gh[N-1])}`:""}">
      <line x1="${x0}" x2="${W-20}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="var(--line2)" stroke-width="1.2" stroke-dasharray="1.5 4" stroke-linecap="round"/>
      ${N===18?`<line x1="${X(9)}" x2="${X(9)}" y1="20" y2="176" stroke="var(--fill)" stroke-width="1.5"/>`:""}
      ${gh?`<path d="${path(gh)}" fill="none" stroke="var(--t5)" stroke-width="2" stroke-dasharray="1 4.5" stroke-linecap="round"/>`:""}
      <path d="${path(me)}" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${ex}" cy="${my.toFixed(1)}" r="7" fill="none" stroke="var(--brand)" stroke-width="1.5" opacity=".45"/><circle cx="${ex}" cy="${my.toFixed(1)}" r="3.6" fill="var(--brand)"/>
      <text x="${ex+12}" y="${(my+(apart?(mUp?-6:16):4)).toFixed(1)}" class="me">나 ${relTxt(me[N-1])}</text>
      ${gh?`<circle cx="${ex}" cy="${gy.toFixed(1)}" r="2.6" fill="var(--t5)"/><text x="${ex+12}" y="${(gy+(apart?(mUp?16:-6):4)).toFixed(1)}">고스트 ${relTxt(gh[N-1])}</text>`:""}
      <text x="${x0}" y="194">1번</text>${N===18?`<text x="${X(9)}" y="194" text-anchor="middle">10번</text>`:""}<text x="${ex}" y="194" text-anchor="end">${N}번</text>
    </svg>`;
}
// ---- 스코어 탭 ----
const markCls=d=>d<=-2?"e":d===-1?"b":d===1?"k":d===2?"d":d>=3?"t":"";
const SHAPE_1={slice:"슬",fade:"페",push:"푸",straight:"직",pull:"풀",draw:"드",hook:"훅",mtoe:"토",mlow:"아",mheel:"힐"};
function roundScore(r,c){
  const hs=r.holes, N=hs.length, pk=parKnown(r), det=hasDetail(r);
  const nineCard=(a,title)=>{
    const h9=hs.slice(a,a+9), half=a<9?r.front:r.back, idx=h9.map((_,j)=>a+j);
    const st=h9.reduce((x,h)=>x+(pk?h.par+h.d:0),0), rel=h9.reduce((x,h)=>x+(+h.d||0),0);
    const dist=pk?(()=>{const d=(courseOf(r,half)||{}).dist, ts=teesOf(d); if(!ts.length) return ""; const t=ts.includes(r.tee)?r.tee:ts.includes(DEFAULT_TEE)?DEFAULT_TEE:ts[0];
      return d[t].some(v=>v==null)?"":`${teeKo(t)} ${d[t].reduce((x,y)=>x+y,0).toLocaleString()}m`})():"";
    const row=(cls,lab,cells,sum)=>`<div class="sr ${cls}"><span>${lab}</span>${cells.map(x=>`<span>${x}</span>`).join("")}<span class="s">${sum??""}</span></div>`;
    let o=`<div class="nine"><div class="nh"><b>${title}${pk&&!roundRel?` ${st}타`:` ${relTxt(rel)}`}</b><small>${dist}</small></div>`;
    o+=row("hd","홀",idx.map(i=>i-a+1),"합계");
    if(pk) o+=row("pr","파",h9.map(h=>h.par),h9.reduce((x,h)=>x+h.par,0));
    o+=row("sc",pk&&!roundRel?"타수":"±",h9.map(h=>{const v=pk&&!roundRel?h.par+h.d:relTxt(h.d); return `<i class="sm ${pk?markCls(h.d):""}">${v}</i>`}),pk&&!roundRel?st:relTxt(rel));
    if(det){
      o+=row("pt","퍼트",h9.map(h=>`<em class="${h.putts>=3?"bad":h.putts<=1?"good":""}">${h.putts}</em>`),h9.reduce((x,h)=>x+h.putts,0));
      const t=h9.filter(h=>h.par>=4&&h.fw);
      o+=row("fw","티샷",h9.map(h=>h.par<4||!h.fw?`<em class="na">–</em>`:isMis(h)?`<em class="miss">✕</em>`:h.fw==="H"?`<em class="hit">●</em>`:`<em class="miss">${h.fw==="L"?"←":"→"}</em>`),`<small>${t.filter(fwHit).length}/${t.length}</small>`);
      o+=row("sh","구질",h9.map(h=>`<em class="${h.shape==="slice"||isMis(h)?"miss":h.shape==="straight"?"hit":""}">${SHAPE_1[h.shape]||""}</em>`),"");
      o+=row("pn","벌타",h9.map(h=>`<em>${"O".repeat(h.ob||0)}${"H".repeat(h.hz||0)}</em>`),"");
    }
    return o+`</div>`;
  };
  const cards=N===18?nineCard(0,`전반 · ${esc(r.front.course)}`)+nineCard(9,`후반 · ${esc(r.back.course)}`):nineCard(0,esc(r.front.course||"9홀"));
  const legend=`<div class="slegend">${pk?`<span><i class="sm b">3</i>버디</span><span><i class="sm k">5</i>보기</span><span><i class="sm d">6</i>더블</span><span><i class="sm t">7</i>트리플+</span>`:""}${det?`<span>● 페어웨이 ← 왼쪽 → 오른쪽</span><span>구질: 슬·페·푸·직·풀·드·훅</span><span>O OB · H 해저드</span>`:""}</div>`;
  // 홀 결과 분포
  const BINS=[["버디 이하",d=>d<=-1,"var(--under-fill)"],["파",d=>d===0,"#C9CFD6"],["보기",d=>d===1,"var(--bogey)"],["더블",d=>d===2,"var(--double)"],["트리플+",d=>d>=3,"var(--triple)"]];
  const cnt=BINS.map(([k,f,col])=>[k,hs.filter(h=>f(+h.d||0)).length,col]).filter((x,i)=>i||x[1]);
  const dist=`<div class="band"></div><h2 class="sec">홀 결과</h2><div class="pad"><div class="dbar">${cnt.filter(x=>x[1]).map(([k,n,col])=>`<i style="flex:${n};background:${col}"></i>`).join("")}</div>
    <div class="dnums" style="grid-template-columns:repeat(${cnt.length},minmax(0,1fr))">${cnt.map(([k,n])=>`<div><small>${k}</small><b>${n}</b></div>`).join("")}</div></div>`;
  // 가장 크게 잃은 홀 3개 (동점은 홀 순서)
  const worst=hs.map((h,i)=>({h,i})).filter(x=>(+x.h.d||0)>0).sort((a,b)=>b.h.d-a.h.d||a.i-b.i).slice(0,3);
  const cause=h=>{ if(!det) return `파 대비 ${relTxt(h.d)}`;
    const p=[]; if(isMis(h)) p.push(`티샷 미스샷(${SHAPE_NAME[h.shape]})`); else if(h.par>=4&&h.fw&&h.fw!=="H") p.push(`티샷 ${h.fw==="L"?"왼쪽":"오른쪽"} 미스${h.shape&&h.shape!=="straight"?`(${SHAPE_NAME[h.shape]})`:""}`);
    if(h.ob) p.push(`OB ${h.ob}`); if(h.hz) p.push(`해저드 ${h.hz}`);
    if(h.putts>=3) p.push(`${h.putts}퍼트`); else if(!holeCalc(h).gir) p.push(`그린 미스 · ${h.putts}퍼트`);
    return p.join(" · ")||`${h.putts}퍼트` };
  const wl=worst.length?`<h2 class="sec">가장 크게 잃은 홀</h2><div class="lrows">${worst.map(({h,i})=>`<div class="lrow"><span class="ltile sm gray">${halfName(r,i)?`<small>${halfName(r,i)}</small>`:""}${i%9+1}</span>
      <span class="lmain"><b>${pk?`파${h.par} · `:""}${SCORE_CHIP(h.d)}</b><small>${cause(h)}</small></span><span class="lval"><b class="${h.d>=3?"tri":h.d===2?"dbl":"over"}">${relTxt(h.d)}</b></span></div>`).join("")}</div>`:"";
  return `<div class="cards9">${cards}${legend}</div>${dist}${wl}`;
}
// ---- 샷 탭 (홀별 기록 라운드) ----
function roundShot(r,c){
  const hs=r.holes, t=hs.filter(h=>h.par>=4&&h.fw), L=t.filter(h=>fwSide(h,"L")).length, H=t.filter(fwHit).length, R=t.filter(h=>fwSide(h,"R")).length;
  const head = !t.length?"파4·5 티샷 기록이 없어요" : H>=Math.max(L,R)*2?"페어웨이를 잘 지켰어요" : L>=H&&L>R?"왼쪽 미스가 페어웨이만큼 많았어요" : R>=H&&R>L?"오른쪽 미스가 페어웨이만큼 많았어요"
    : L>R?"미스는 왼쪽으로 더 많이 났어요" : R>L?"미스는 오른쪽으로 더 많이 났어요" : "왼쪽·오른쪽 미스가 비슷했어요";
  const sc=shapeRow().map(([k,n])=>[k,n,hs.filter(h=>h.shape===k).length]), smax=Math.max(1,...sc.map(x=>x[2]));
  // 구질 한 줄: 미션이 구질이면 그 결과, 아니면 슬라이스를 평소와 비교
  const others=eligibleRounds().filter(x=>x.id!==r.id&&hasDetail(x)&&touchedShape(x));
  const sk=r.mission&&(r.mission.type==="slice"||r.mission.type==="hook")?r.mission.type:"slice", n=hs.filter(h=>h.shape===sk).length;
  const avg=others.length?others.reduce((a,x)=>a+x.holes.filter(h=>h.shape===sk).length,0)/others.length:null, ms=missionState(r);
  const line=`${SHAPE_NAME[sk]} <b>${n}개</b>${r.mission&&r.mission.type===sk&&ms?`로 미션 ${ms.ok?"성공":"실패"}`:""}.${avg!=null?` 평소(라운드당 ${avg.toFixed(1)}개)보다 ${n<avg-0.05?"적었어요":n>avg+0.05?"많았어요":"비슷했어요"}.`:""}`;
  const pc=[0,1,2,3].map(k=>hs.filter(h=>k===3?h.putts>=3:h.putts===k).length);
  // 최근 5라운드(이 라운드 전, 홀별 기록) 평균과 비교
  const prev=eligibleRounds().filter(x=>x.id!==r.id&&hasDetail(x)&&byDate(x,r)<0).slice(0,5).map(roundCalc);
  const mean=f=>prev.length?prev.reduce((a,k)=>a+f(k),0)/prev.length:null;
  const fw=k=>k.fwN?k.fwH/k.fwN*100:0, gir=k=>k.gir/k.n*100, pen=k=>k.ob*2+k.hz;
  const cmp=[["페어웨이 안착",fw(c),mean(fw),"%p",v=>Math.round(v)+"%",100,true,"var(--brand)"],["그린 적중",gir(c),mean(gir),"%p",v=>Math.round(v)+"%",100,true,"var(--brand)"],
    ["퍼팅",c.putts,mean(k=>k.putts),"개",v=>Math.round(v)+"개",50,false,"#F2883C"],["벌타",pen(c),mean(pen),"타",v=>Math.round(v)+"타",Math.max(6,pen(c),(mean(pen)||0)*1.5),false,"#F2883C"]];
  const crow=([k,v,m,u,fmt,max,up,col])=>{ const d=m==null?null:v-m, good=d!=null&&(up?d>0:d<0);
    return `<div class="cmp"><div><b>${k}</b><span>${fmt(v)}${d!=null&&Math.abs(d)>=0.05?` <em class="${good?"under":"over"}">${d>0?"+":"−"}${u==="%p"?Math.round(Math.abs(d)):Math.abs(d).toFixed(1)}${u}</em>`:""}</span></div>
      <div class="cb"><i style="width:${Math.min(100,v/max*100).toFixed(1)}%;background:${col}"></i>${m!=null?`<u style="left:${Math.min(100,m/max*100).toFixed(1)}%"></u>`:""}</div></div>` };
  return `<div class="pad"><small class="lab">티샷 방향 · 파4·5 ${t.length}번</small><div class="ttl">${head}</div></div>
    <div class="fwgrid pad"><div><b class="miss">${L}</b><span>왼쪽 미스</span></div><div class="mid"><b>${H}</b><span>페어웨이</span></div><div><b>${R}</b><span>오른쪽 미스</span></div></div>
    <div class="shh pad"><b>구질</b><small>← 공이 간 방향 (${handName()}) →</small></div>
    <div class="sbars pad">${sc.map(([k,nm,v])=>`<div><em class="${k==="straight"?"hit":k==="slice"?"miss":""}">${v}</em><i class="${k==="straight"?"hit":k==="slice"?"miss":""}" style="height:${Math.round(v/smax*68)}px"></i><span>${nm}</span></div>`).join("")}</div>
    ${missLine(hs)?`<div class="pad">${missLine(hs)}</div>`:""}
    <div class="tipbox pad2">${line}</div>
    <div class="band"></div><h2 class="sec">그린 주변</h2>
    <div class="ptiles pad">${pc[0]?`<div><small>칩인</small><b class="under">${pc[0]}</b></div>`:""}<div><small>1퍼트</small><b class="under">${pc[1]}</b></div><div><small>2퍼트</small><b>${pc[2]}</b></div><div><small>3퍼트+</small><b class="${pc[3]?"bogeyt":""}">${pc[3]}</b></div></div>
    <h3 class="sub3">${prev.length?`최근 ${prev.length}라운드 평균과 비교`:"이 라운드 기록"}</h3>
    <div class="pad">${cmp.map(crow).join("")}${prev.length?`<p class="cleg"><i></i>세로 막대 = 최근 ${prev.length}라운드 평균</p>`:""}</div>`;
}
// ---- 일기 탭 ----
function diaryHtml(r){
  return `<div class="diary"><div class="dh"><h2 class="sec">라운드 일기</h2><span class="note" id="diarySaved"></span></div>
    <textarea id="diaryIn" rows="3" aria-label="라운드 일기" placeholder="오늘 라운드는 어땠나요? 잘된 점, 아쉬운 점, 다음에 해볼 것">${esc(r.diary||"")}</textarea></div>`;
}
function bindDiary(r){
  const t=$("diaryIn"); let timer=null;
  const grow=()=>{t.style.height="auto";t.style.height=Math.max(96,t.scrollHeight+2)+"px"}; requestAnimationFrame(grow);
  t.addEventListener("input",()=>{ grow(); $("diarySaved").textContent="저장 중…"; clearTimeout(timer);
    timer=setTimeout(()=>{ const v=t.value.trim()?t.value:""; r.diary=v||undefined;
      const x=rounds.find(y=>y.id===r.id); if(x){ if(v) x.diary=v; else delete x.diary; }
      rcol.doc(r.id).update({diary:v}).then(()=>{$("diarySaved").textContent="저장됨"},()=>{});
      $("diarySaved").textContent="저장됨"; },500) });
}
// 다음 라운드 미션 추천: 이번 라운드에서 미션 기준을 가장 많이 넘긴 것부터 3개 (기존 미션 목록에서)
function missionPicks(r){
  if(isTotal(r)||!hasDetail(r)) return [];
  const hs=r.holes, k=roundCalc(r);
  const v={ob:k.ob,slice:hs.filter(h=>h.shape==="slice").length,hook:hs.filter(h=>h.shape==="hook").length,three:k.three,dbl:hs.filter(h=>h.d>=2).length,fw:k.fwN?Math.round(k.fwH/k.fwN*100):null};
  return ["ob","slice","hook","three","dbl","fw"].filter(t=>v[t]!=null).map(t=>({t,val:v[t],over:t==="fw"?(50-v[t])/50:(v[t]-MISSIONS[t][1])/Math.max(1,MISSIONS[t][1])}))
    .sort((a,b)=>b.over-a.over).slice(0,3);
}
function roundDiary(r){
  const hs=r.holes||[], memos=hs.map((h,i)=>h.memo&&h.memo.trim()?[i,h.memo.trim()]:null).filter(Boolean), pk=parKnown(r), det=hasDetail(r);
  const res=h=>[SCORE_CHIP(h.d),h.ob?`OB ${h.ob}`:"",h.hz?`해저드 ${h.hz}`:"",det&&h.putts>=3?`${h.putts}퍼트`:""].filter(Boolean).join(" · ");
  const mh=memos.length?`<h2 class="sec">홀 메모 <span>${memos.length}</span></h2><div class="lrows">${memos.map(([i,t])=>`<button class="lrow memorow" data-h="${i}" ${det?"":"disabled"}><span class="ltile sm gray">${halfName(r,i)?`<small>${halfName(r,i)}</small>`:""}${i%9+1}</span>
      <span class="lmain"><span class="mt">${esc(t)}</span><small class="${(hs[i].d||0)>=2?"dbl":(hs[i].d||0)<0?"under":""}">${res(hs[i])}</small></span></button>`).join("")}</div>`:"";
  const picks=missionOn()?missionPicks(r):[], nm=nextMission();
  const mp=picks.length?`<div class="band"></div><h2 class="sec">다음 라운드 미션</h2><p class="note pad" style="margin:-6px 0 0">이번 기록에서 가장 많이 잃은 부분으로 골랐어요. 고르면 다음 새 라운드에 미리 채워져요.</p>
    <div class="mpick pad">${picks.map(p=>`<button data-nm="${p.t}" class="${nm&&nm.type===p.t?"on":""}" aria-pressed="${!!(nm&&nm.type===p.t)}"><i></i><b>${MISSIONS[p.t][0]}</b><small>이번 ${p.val}${p.t==="fw"?"%":"개"}</small></button>`).join("")}</div>`:"";
  return diaryHtml(r)+mh+mp;
}
/* 티샷 방향 그림: 좌타자 피니시 사진(images/teeshot-lefty.jpg, 1189×1323 좌표) 위에
   하늘에는 왼쪽 러프·페어웨이·오른쪽 러프 비율, 티에서 구질별 궤적(가늘고 투명 → 굵고 진하게 + 화살촉)과 이름표.
   착지점은 같은 거리 한 줄에 공이 가는 방향(좌타 기준) 순서로 고르게 놓는다. 선 굵기는 비율과 상관없이 같다 */
const TS_TEE=[595,1188];
// [키, 착지점, 휘는 정도 0~1 (0 = 곧게)]
const TS_SHOTS=[["slice",[130,600],.75],["push",[285,600],0],["fade",[440,600],.4],["straight",[595,600],0],["draw",[750,600],.4],["pull",[905,600],0],["hook",[1060,600],.75]];
const TS_TONE={miss:["#FF9A52","#FF6A1A"],hit:["#4BE39A","#12B76A"],"":["#FFFFFF","#FFFFFF"]};
function tsTrail([ox,oy],[x,y],k,id,tone){
  const P=k?[[ox,oy],[ox+(x-ox)*.05,oy-(oy-y)*.55],[x+(ox-x)*k,y-40],[x,y]]:[[ox,oy],[ox+(x-ox)/3,oy+(y-oy)/3],[ox+(x-ox)*2/3,oy+(y-oy)*2/3],[x,y]];
  const bz=t=>{const u=1-t;return [0,1].map(i=>u*u*u*P[0][i]+3*u*u*t*P[1][i]+3*u*t*t*P[2][i]+t*t*t*P[3][i])};
  const HEAD=58, HW=26, W0=2, W1=13, N=40, pts=[]; for(let i=0;i<=N;i++) pts.push(bz(i/N));
  let len=0, cut=N; for(let i=N;i>0;i--){ len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]); if(len>=HEAD){cut=i;break} }
  const body=pts.slice(0,cut+1), A=[], B=[];
  body.forEach((p,i)=>{ const q=body[Math.min(i+1,cut)], o=body[Math.max(i-1,0)], dx=q[0]-o[0], dy=q[1]-o[1], m=Math.hypot(dx,dy)||1, w=(W0+(W1-W0)*Math.pow(i/cut,1.3))/2;
    A.push([p[0]-dy/m*w,p[1]+dx/m*w]); B.push([p[0]+dy/m*w,p[1]-dx/m*w]) });
  const e=pts[N], b0=body[cut], dx=e[0]-b0[0], dy=e[1]-b0[1], m=Math.hypot(dx,dy)||1, nx=-dy/m, ny=dx/m;
  const poly=[...A,[b0[0]+nx*HW,b0[1]+ny*HW],[e[0]+dx/m*6,e[1]+dy/m*6],[b0[0]-nx*HW,b0[1]-ny*HW],...B.reverse()];
  const c=TS_TONE[tone];
  return [`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${ox}" y1="${oy}" x2="${x}" y2="${y}"><stop offset="0" stop-color="${c[0]}" stop-opacity="0"/><stop offset=".35" stop-color="${c[0]}" stop-opacity=".55"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`,
    `<path d="M${poly.map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" L")}Z" fill="url(#${id})"/>`];
}
// 미스샷 요약: 몇 번·몇 %, 헤드 어디에 맞았는지. 없으면 빈 문자열
function missLine(hs){
  return startLine(hs)+missOnly(hs);
}
// 출발 방향(기록한 티샷만): 왼쪽·오른쪽 비율 + 그때 페어웨이 안착률
function startLine(hs){
  const st=hs.filter(h=>!isMis(h)&&["L","C","R"].includes(h.start)); if(!st.length) return "";
  const part=k=>{const a=st.filter(h=>h.start===k), t=a.filter(h=>h.par>=4&&h.fw); return a.length?`${{L:"왼쪽",C:"가운데",R:"오른쪽"}[k]} ${Math.round(a.length/st.length*100)}%${t.length?` <i>(페어웨이 ${Math.round(t.filter(fwHit).length/t.length*100)}%)</i>`:""}`:""};
  return `<p class="missline st"><b>출발 방향 ${st.length}번</b><span>${["L","C","R"].map(part).filter(Boolean).join(" · ")}</span></p>`;
}
function missOnly(hs){
  const m=hs.filter(isMis); if(!m.length) return "";
  const by=MISS_SHOTS.map(([k,n])=>[n,m.filter(h=>h.shape===k).length]).filter(x=>x[1]);
  return `<p class="missline"><b>미스샷 ${m.length}번 · ${Math.round(m.length/hs.length*100)}%</b><span>${by.map(([n,c])=>`${n} ${c}`).join(" · ")}</span><small>구질·방향에서 빼고, 페어웨이는 미스로 셌어요</small></p>`;
}
function teeShotView(L,H,R,sh){
  const by=Object.fromEntries(sh.map(x=>[x[0],x]));
  // 주황 = 직진이 아니면서 페어웨이 적중률 50% 미만인 구질 중 가장 많은 것, 초록 = 직진(늘)
  const miss=(sh.filter(x=>x[0]!=="straight"&&x[2]>0&&parseInt(x[3])<50).sort((a,b)=>b[2]-a[2])[0]||[])[0];
  const tone=k=>k===miss?"miss":k==="straight"?"hit":"";
  let defs="", trails="", tags="";
  const flip=isRighty(), shots=flip?TS_SHOTS.map(([k,[x,y],b])=>[k,[1189-x,y],b]).reverse():TS_SHOTS;
  shots.forEach(([k,[x,y],bend],i)=>{ const [,nm,v]=by[k], t=tone(k);
    if(v){ const [g,pth]=tsTrail(TS_TEE,[x,y],bend,"tsg"+i,t); defs+=g; trails+=pth }
    tags+=`<g class="${t}"${v?"":' opacity=".55"'}><rect x="${x-68}" y="${y-170}" width="136" height="118" rx="30"/><text x="${x}" y="${y-115}" class="v">${v}%</text><text x="${x}" y="${y-72}" class="n">${nm}</text></g>` });
  const zm=L!==R?(L>R?"l":"r"):"";
  return `<div class="tshot"><img src="images/teeshot-lefty.jpg"${flip?' class="flip"':""} alt="" width="800" height="890" onerror="this.remove()">
    <svg viewBox="0 0 1189 1323" role="img" aria-label="티샷 결과: 왼쪽 러프 ${L}퍼센트, 페어웨이 ${H}퍼센트, 오른쪽 러프 ${R}퍼센트. 구질 ${shots.map(([k])=>by[k][1]+" "+by[k][2]+"퍼센트").join(", ")}">
    <defs>${defs}<filter id="tsds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000" flood-opacity=".35"/></filter></defs>
    <g class="zone"><text x="200" y="110" class="p${zm==="l"?" miss":""}">${L}%</text><text x="200" y="160">왼쪽 러프</text>
      <text x="595" y="110" class="p">${H}%</text><text x="595" y="160">페어웨이</text>
      <text x="990" y="110" class="p${zm==="r"?" miss":""}">${R}%</text><text x="990" y="160">오른쪽 러프</text></g>
    <g filter="url(#tsds)">${trails}</g><g class="tag" filter="url(#tsds)">${tags}</g></svg></div>
    <div class="tsfw">${shots.map(([k])=>{const [,nm,,fw]=by[k];return `<div class="${tone(k)}"><b>${nm}</b><span>${fw}</span></div>`}).join("")}</div>
    `;
}
