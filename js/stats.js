"use strict";
// 분석 화면
/* ---------- 분석 화면 카드 (HANDOFF 4-5, 5장): 모두 저장된 라운드로 계산 ---------- */
function renderInsights(all,rs){
  const box=$("insBox"), sc=r=>scoreOf(r).tot, rgLab=typeof range==="string"?`${range} 시즌`:range?`최근 ${rs.length}라운드`:`전체 ${rs.length}라운드`;
  if(!rs.length){ box.innerHTML=`<section class="panel"><p class="note" style="margin:0">${all.length?"이 기간에 기록한 18홀 라운드가 없어요. 다른 기간을 골라 보세요.":"18홀 라운드를 기록하면 평균 스코어와 추세, 숫자 요약, 티샷 방향, 타를 잃는 곳이 여기에 정리됩니다. 9홀 라운드는 통계에 들어가지 않아요."}</p></section>`; return }
  // 직전 같은 길이 구간 (올해는 작년 같은 기간 대신 바로 앞 같은 개수)
  const idx=all.indexOf(rs[rs.length-1]), prev=range===0?[]:all.slice(idx+1,idx+1+rs.length);
  const a=avgOf(rs.map(sc)), pa=prev.length?avgOf(prev.map(sc)):null, d=pa==null?null:a-pa;
  const cards=[];
  let graph="";
  // 1) 평균 스코어 + 추이: 막대(고른 구간 초록, 비교 구간 회색, 개인 최고 금색) + 고른 구간의 추세 점선
  // 막대는 고른 구간 전부(전체면 첫 라운드부터) + 비교 구간은 합쳐서 20개까지만. 많으면 막대를 가늘게
  { const bars=[...rs,...prev].slice(0,Math.max(20,rs.length)).reverse(), best=bestScore(), n=bars.length, vals=bars.map(sc), many=n>12, dense=n>40;
    const W=350, lo=Math.min(...vals)-8, hi=Math.max(...vals)+1, top=20, bot=170, step=W/Math.max(n,1), bw=Math.max(1.5,Math.min(22,step-(dense?step*.3:many?4:8))), Y=v=>bot-(v-lo)/(hi-lo)*(bot-top), X=i=>i*step+step/2;
    // 가로축: 여러 해에 걸치면 해가 바뀌는 첫 라운드에 "22년", 한 해 안이면 달이 바뀌는 첫 라운드에 "5월". 글자끼리 겹치지 않게 간격 유지
    const multi=bars[0].date.slice(0,4)!==bars[n-1].date.slice(0,4), key=r=>multi?r.date.slice(0,4):r.date.slice(0,7), gap=36;
    const ticks=[]; bars.forEach((r,i)=>{ if(i&&key(r)===key(bars[i-1])) return; const x=Math.min(Math.max(X(i),18),W-18);
      if(ticks.length&&x-ticks[ticks.length-1].x<gap) return; ticks.push({x,t:multi?`${r.date.slice(2,4)}년`:`${+r.date.slice(5,7)}월`}) });
    // 추세: 고른 구간 라운드 순서에 대한 최소제곱 직선 (4라운드 이상)
    const ri=bars.map((r,i)=>rs.includes(r)?i:-1).filter(i=>i>=0), ys=ri.map(i=>vals[i]);
    let trend="", ttxt="";
    if(ri.length>=4){ const mx=avgOf(ri), my=avgOf(ys), k=ri.reduce((s,x,j)=>s+(x-mx)*(ys[j]-my),0)/ri.reduce((s,x)=>s+(x-mx)**2,0), at=x=>my+k*(x-mx);
      const x0=ri[0], x1=ri[ri.length-1];
      trend=`<line x1="${X(x0).toFixed(1)}" y1="${Y(at(x0)).toFixed(1)}" x2="${X(x1).toFixed(1)}" y2="${Y(at(x1)).toFixed(1)}" class="trend"/>`;
      ttxt=Math.abs(k)<0.05?"추세: 거의 변화 없음":`추세: 한 라운드마다 약 ${Math.abs(k).toFixed(1)}타씩 ${k<0?"줄어드는 중":"늘어나는 중"}`; }
    graph=(`<small class="lab">평균 스코어</small><b class="bign">${a.toFixed(1)}타</b>
      <div class="sent ${d==null?"":d<0?"under":"over"}">${d==null?`${rgLab} 기준`:Math.abs(d)<0.05?`이전 ${prev.length}라운드와 같아요`:`이전 ${prev.length}라운드보다 ${Math.abs(d).toFixed(1)}타 ${d<0?"줄었어요":"늘었어요"}`}</div>
      <svg class="ibars" viewBox="0 0 ${W} 194" role="img" aria-label="라운드별 스코어 막대 ${n}개${ttxt?", "+ttxt:""}">${bars.map((r,i)=>{const v=vals[i], x=X(i)-bw/2, y=Y(v), isB=v===best, rec=rs.includes(r), lab=!many||isB||i===n-1;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${(bot-y).toFixed(1)}" rx="${dense?1:many?4:6}" class="${isB?"best":rec?"rec":""}"><title>${r.date} ${esc(r.club)} ${v}타</title></rect>${lab?`<text x="${Math.min(Math.max(X(i),12),W-12).toFixed(1)}" y="${(y-7).toFixed(1)}" class="${isB?"best":rec?"rec":""}">${v}</text>`:""}`}).join("")}${trend}${ticks.map(k=>`<text x="${k.x.toFixed(1)}" y="190" class="ax">${k.t}</text>`).join("")}</svg>
      ${ttxt?`<p class="tleg"><i></i>${ttxt}</p>`:""}`) }
  // 1-2) 그래프 카드를 옆으로 한 번 넘기면 숫자 통계가 한눈에 (카드 2장 묶음)
  { const det=rs.filter(hasDetail), cs=det.map(roundCalc), n=cs.length, sum=k=>cs.reduce((x,c)=>x+c[k],0), per=k=>n?(sum(k)/n).toFixed(1):"—", pct=(x,y)=>y?Math.round(x/y*100)+"%":"—";
    const h18=rs.filter(r=>!isTotal(r)&&parKnown(r)&&r.holes.length===18), fb=rs.map(r=>isTotal(r)?(r.out&&r.in?[r.out,r.in]:null):h18.includes(r)?[0,9].map(k=>r.holes.slice(k,k+9).reduce((s,h)=>s+h.par+h.d,0)):null).filter(Boolean);
    const back=fb.length?avgOf(fb.map(x=>x[1]-x[0])):null;
    let bb=0,bn=0; rs.filter(r=>!isTotal(r)&&Array.isArray(r.holes)).forEach(r=>r.holes.forEach((h,i)=>{ if(i<r.holes.length-1&&h.d>=1){bn++; if(r.holes[i+1].d<=0) bb++} }));
    const tots=rs.map(sc), sd=tots.length>=2?Math.sqrt(tots.reduce((s,v)=>s+(v-a)**2,0)/(tots.length-1)):null;
    const cell=(v,k,cls="")=>`<div><b class="${cls}">${v}</b><span>${k}</span></div>`;
    const stats=`<div class="sh"><b>숫자 요약</b><small>${rgLab}</small></div>
      <div class="sgrid2">${[cell(a.toFixed(1),"평균 스코어"),cell(Math.min(...tots),"베스트","gold"),
        cell(per("putts"),"평균 퍼팅"),cell(per("three"),"3퍼트 / 라운드"),
        cell(pct(sum("fwH"),sum("fwN")),"페어웨이 적중"),cell(pct(sum("gir"),sum("n")),"그린 적중"),
        cell(per("ob"),"OB / 라운드"),cell(per("hz"),"해저드 / 라운드")].join("")}</div>
      <div class="sgrid3">${[cell(back==null?"—":sg1(back)+"타","후반 체력",back==null?"":back>0.05?"bogeyt":back<-0.05?"under":""),cell(bn?Math.round(bb/bn*100)+"%":"—","바운스백"),cell(sd==null?"—":"±"+sd.toFixed(1),"기복")].join("")}</div>`;
    cards.push(`<section class="sstack" aria-label="평균 스코어와 숫자 요약 (옆으로 넘기기)"><div class="sscroll" id="sscroll">
      <div class="panel ic sslide" aria-label="1/2 평균 스코어">${graph}</div><div class="panel sslide sstats" aria-label="2/2 숫자 요약">${stats}</div></div>
      <div class="sdots" id="sdots"><i class="on"></i><i></i></div></section>`) }
  const comparison=prev.length?metricComparison(rs,prev):null;
  // 3) 티샷 방향 + 구질 분포 + 변화 한 줄
  const det=rs.filter(hasDetail);
  if(det.length){ const hs=det.flatMap(r=>r.holes), t=hs.filter(h=>h.par>=4&&h.fw), L=t.filter(h=>fwSide(h,"L")).length, H=t.filter(fwHit).length, R=t.filter(h=>fwSide(h,"R")).length, pc=v=>t.length?Math.round(v/t.length*100):0;
    const sent=!t.length?"파4·5 티샷 기록이 없어요":L&&R&&Math.max(L,R)/Math.min(L,R)>=1.15?`${L>R?"왼쪽":"오른쪽"}으로 빠지는 공이<br>${L>R?"오른쪽":"왼쪽"}보다 ${(Math.max(L,R)/Math.min(L,R)).toFixed(1)}배 많아요`:H>=Math.max(L,R)?`티샷 ${pc(H)}%가<br>페어웨이에 떨어졌어요`:`왼쪽·오른쪽 미스가 비슷해요`;
    const fwOf=k=>{const a=hs.filter(h=>h.shape===k&&h.par>=4&&h.fw); return a.length?Math.round(a.filter(fwHit).length/a.length*100)+"%":"–"};
    const sh=shapeRow().map(([k,nm])=>[k,nm,Math.round(hs.filter(h=>h.shape===k).length/hs.length*100),fwOf(k)]);
    const pdet=prev.filter(hasDetail), slp=rr=>{const h=rr.flatMap(r=>r.holes); return h.length?Math.round(h.filter(x=>x.shape==="slice").length/h.length*100):null};
    const s0=slp(pdet), s1=slp(det);
    cards.push(`<section class="panel ic"><small class="lab">티샷 방향 · ${handName()} 기준</small><div class="ttl">${sent}</div>
      ${teeShotView(pc(L),pc(H),pc(R),sh)}
      ${missLine(hs)}
      ${s0!=null&&s1!=null&&s0!==s1?`<div class="tipbox ico"><span class="tic"><svg viewBox="0 0 24 24"><path d="${s1<s0?"M4 17l6-6 4 4 6-7M15 8h5v5":"M4 7l6 6 4-4 6 7M15 16h5v-5"}"/></svg></span><span>슬라이스가 <b>${s0}% → ${s1}%</b>로 ${s1<s0?"줄었어요. 연습이 효과를 내고 있어요.":"늘었어요. 티샷 방향을 다시 점검해 보세요."}</span></div>`:""}</section>`) }
  box.innerHTML=cards.join("");
  if(comparison){
    const slide=$("sscroll").firstElementChild;
    slide.setAttribute("role","button");
    slide.setAttribute("aria-haspopup","dialog");
    slide.setAttribute("aria-label","평균 스코어 "+a.toFixed(1)+"타, 지표별 변화 보기");
    slide.tabIndex=0;
    // 옆으로 넘기거나 세로로 스크롤한 뒤에는 팝업을 열지 않는다.
    let start=null;
    slide.onpointerdown=e=>{start=[e.clientX,e.clientY]};
    slide.onpointercancel=()=>{start=null};
    slide.onclick=e=>{
      if(e.detail && (!start || Math.hypot(e.clientX-start[0],e.clientY-start[1])>12))return;
      comparison();
    };
    slide.onkeydown=e=>{
      if((e.key==="Enter"||e.key===" ")&&!e.repeat){e.preventDefault();comparison()}
    };
  }
  // 카드 묶음: 넘길 때 아래 점 표시, 보던 카드 기억
  const sc2=$("sscroll"); if(sc2){ const dots=[...$("sdots").children];
    // 보고 있는 카드 높이에 맞춤 — 짧은 그래프 카드 아래에 빈 공간이 남지 않게
    const upd=()=>{const i=Math.round(sc2.scrollLeft/Math.max(1,sc2.clientWidth)); dots.forEach((d,k)=>d.classList.toggle("on",k===i)); statSlide=i};
    sc2.scrollLeft=statSlide*sc2.clientWidth; sc2.onscroll=upd; upd(); }
}
let statSlide=0, missOpen=-1;   // missOpen: 미스샷 버튼을 펼친 홀 번호
/* 연도별 집계: 위 '최근 5/10/전체' 선택과 상관없이 모든 연도. 9홀 라운드는 제외(따로 개수만 표시). */
function renderYearly(){
  const box=$("yearBox"), all=doneRounds();
  const years=[...new Set(all.map(r=>r.date.slice(0,4)))].sort().reverse();
  if(!years.length){box.innerHTML=`<p class="note" style="margin:0">라운드를 기록하면 연도별 라운드 수·평균·핸디·적중률이 여기에 정리됩니다.</p>`;return}
  const f1=v=>v==null||isNaN(v)?"–":v.toFixed(1), pct=(a,b)=>b?Math.round(a/b*100)+"%":"–";
  const cols=years.map(y=>{
    const yr=all.filter(r=>r.date.startsWith(y)), rs=yr.filter(r=>!is9(r)), n9=yr.length-rs.length;
    const sc=rs.map(scoreOf), tots=sc.map(c=>c.tot).filter(v=>typeof v==="number");
    const rels=sc.map(c=>c.rel!=null?c.rel:(typeof c.tot==="number"?c.tot-72:null)).filter(v=>v!=null);
    const cs=rs.filter(hasDetail).map(roundCalc), n=cs.length, sum=k=>cs.reduce((a,c)=>a+c[k],0);
    const dH=rs.filter(r=>!isTotal(r)).flatMap(r=>r.holes).filter(h=>typeof h.d==="number");
    const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
    return {y, rounds:rs.length, n9, avg:avg(tots), best:tots.length?Math.min(...tots):null, hdcp:avg(rels),
      putts:n?sum("putts")/n:null, fw:pct(sum("fwH"),sum("fwN")), gir:pct(sum("gir"),sum("n")),
      three:n?sum("three")/n:null, ob:n?sum("ob")/n:null, birdie:dH.length?dH.filter(h=>h.d<=-1).length:null,
      parPct:pct(dH.filter(h=>h.d===0).length,dH.length), detail:n};
  });
  const rows=[["라운드 수",c=>c.rounds||"–"],["평균 타수",c=>f1(c.avg)],["베스트",c=>c.best??"–"],["핸디",c=>c.hdcp==null?"–":(c.hdcp>0?"+":"")+c.hdcp.toFixed(1)],
    ["평균 퍼팅",c=>f1(c.putts)],["페어웨이 적중",c=>c.fw],["그린 적중",c=>c.gir],["3퍼트/라운드",c=>f1(c.three)],["OB/라운드",c=>f1(c.ob)],
    ["버디 이하",c=>c.birdie??"–"],["파 비율",c=>c.parPct],["홀별 기록",c=>c.detail?c.detail+"라운드":"–"],["9홀 (제외)",c=>c.n9||"–"]];
  box.innerHTML=`<div class="scroll"><table class="ytable"><thead><tr><th></th>${cols.map(c=>`<th>${c.y}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([k,fn],i)=>`<tr class="${i===3?"hl":""}"><th>${k}</th>${cols.map(c=>`<td>${fn(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="note" style="margin:10px 0 0">18홀 라운드 기준 · 핸디 = 평균 (타수 − 파), 파를 모르면 72로 계산 · 퍼팅·적중률·3퍼트·OB는 홀별로 기록한 라운드만 · 9홀 라운드는 개수만 표시</p>`;
}


const STAR='<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.1l-5.7 3.2 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
// 기록 목록 앞 날짜 타일: 둥근 네모에 위 월, 아래 일 (두 자리 굵은 숫자)
// 숫자는 굵은 블록 글꼴을 SVG 선으로 직접 그린다: 좁게 그린 뒤 가로로 DK배 늘려서 세로 획만 굵게(가로 획은 얇게)
const DK=2.1, DT=2.3, DW=12.5, DG=.9;   // 늘리는 배율 · 선 굵기 · 숫자 폭 · 숫자 사이
// 1은 짧은 깃발, 7은 사선 (둘이 헷갈리지 않게)
const DIG=(()=>{ const w=DW/DK, l=DT/2, r=+(w-DT/2).toFixed(3), T=DT/2, B=14-DT/2, M=7, x=k=>+(l+(r-l)*k).toFixed(3), s3=x(.3);
  return {0:`M${l} ${T}H${r}V${B}H${l}Z`,1:`M${x(.25)} ${T}H${x(.65)}V${B}`,2:`M${l} ${T}H${r}V${M}H${l}V${B}H${r}`,3:`M${l} ${T}H${r}V${B}H${l}M${s3} ${M}H${r}`,
    4:`M${l} ${T}V${M}H${r}M${r} ${T}V${B}`,5:`M${r} ${T}H${l}V${M}H${r}V${B}H${l}`,6:`M${r} ${T}H${l}V${B}H${r}V${M}H${l}`,7:`M${l} ${T}H${r}V${T+2.2}L${x(.18)} ${B}`,
    8:`M${l} ${T}H${r}V${B}H${l}ZM${l} ${M}H${r}`,9:`M${r} ${M}H${l}V${T}H${r}V${B}H${l}`} })();
const digRow=(t,y,cls)=>[...t].map((c,i)=>`<path class="${cls}" transform="translate(${i*(DW+DG)} ${y}) scale(${DK} 1)" d="${DIG[c]}"/>`).join("");
function dateTile(dt){ const [,m,d]=dt.split("-");
  return `<span class="ltile dtile" role="img" aria-label="${+m}월 ${+d}일"><svg viewBox="0 0 ${2*DW+DG} 30" aria-hidden="true">${digRow(m,0,"dm")}${digRow(d,16,"dd")}</svg></span>` }
function rcHtml(r,best){const c=scoreOf(r); const [,m,d]=r.date.split("-"), st=missionState(r), pb=best!=null&&!is9(r)&&c.tot===best;
  const tags=(is9(r)?`<em class="tg">9홀</em>`:"")+(r.demo?`<em class="tg">예시</em>`:"")+(st?`<em class="tg ${st.ok?"ok":"no"}">미션 ${st.ok?"성공":"실패"}</em>`:"");
  const sub=[courseTxt(r,"·"), isTotal(r)?"총타만":""].filter(Boolean).join(" · ");
  return `<button class="lrow" data-id="${r.id}">${dateTile(r.date)}
      <span class="lmain"><b>${esc(r.club)}${tags}</b><small>${esc(sub)}</small></span>
      <span class="lval lsc"><b>${c.tot??"–"}<em>타</em></b><small>${relTxt(c.rel)}</small></span>
      <span class="lend ${pb?"gold":""}" aria-label="${pb?"개인 최고 기록":"일반 라운드"}">${STAR}</span></button>`}
const bestScore=()=>{const t=scoreRounds().map(r=>scoreOf(r).tot); return t.length?Math.min(...t):null};
function renderRoundList(){
  const all=doneRounds(), best=bestScore(), mix=withLessons(all,lessons);
  $("allToggle").hidden=mix.length<=4; $("allToggle").textContent=`전체 ${all.length}라운드${lessons.length?` · 레슨 ${lessons.length}`:""} ›`;
  if(!mix.length){$("roundList").innerHTML=`<div class="empty"><b>아직 기록한 라운드가 없습니다</b>아래 ＋ 버튼으로 시작하세요.</div>`;return}
  $("roundList").innerHTML=mix.slice(0,4).map(x=>x.r?rcHtml(x.r,best):lessonHtml(x.l)).join("");
}
/* 전체 라운드 화면: 연도 선택 + 골프장·코스 검색 */
let roundFrom="Home";
function openAllRounds(){
  const ys=[...new Set([...doneRounds(),...lessons].map(r=>r.date.slice(0,4)))].sort().reverse(), cur=$("rlYear").value;
  $("rlYear").innerHTML=`<option value="">전체 연도</option>`+ys.map(y=>`<option value="${y}">${y}년</option>`).join("");
  $("rlYear").value=ys.includes(cur)?cur:"";
  renderAllRounds(); show("Rounds");
}
function renderAllRounds(){
  const y=$("rlYear").value, q=$("rlSearch").value.trim().toLowerCase().replace(/\s+/g,"");
  const hit=r=>!q||(r.club+courseTxt(r,"")).toLowerCase().replace(/\s+/g,"").includes(q);
  const rs=doneRounds().filter(r=>(!y||r.date.startsWith(y))&&hit(r));
  const ls=lessons.filter(l=>(!y||l.date.startsWith(y))&&(!q||(l.club+courseTxt(l,"")+(l.memo||"")).toLowerCase().replace(/\s+/g,"").includes(q)));
  const full=rs.filter(r=>!is9(r)).map(r=>scoreOf(r).tot).filter(t=>t!=null);
  $("rlSummary").textContent=rs.length||ls.length
    ? [rs.length?`${rs.length}라운드`+(full.length?` · 18홀 평균 ${(full.reduce((a,b)=>a+b,0)/full.length).toFixed(1)} · 베스트 ${Math.min(...full)}`:""):"", ls.length?`레슨 ${ls.length}회`:""].filter(Boolean).join(" · ")
    : "";
  if(!rs.length&&!ls.length){$("rlList").innerHTML=`<div class="empty"><b>조건에 맞는 라운드가 없습니다</b>연도나 검색어를 바꿔 보세요.</div>`;return}
  let h="", last="";   // 전체 연도일 때는 연도 머리글로 나눔
  const best=bestScore();
  withLessons(rs,ls).forEach(x=>{const it=x.r||x.l, yy=it.date.slice(0,4); if(!y&&yy!==last){h+=`<div class="ygrp">${yy}</div>`;last=yy} h+=x.r?rcHtml(x.r,best):lessonHtml(x.l)});
  $("rlList").innerHTML=h;
}
$("allToggle").onclick=openAllRounds;
$("rlYear").onchange=renderAllRounds;
$("rlSearch").addEventListener("input",renderAllRounds);
$("roundList").onclick=e=>{const l=e.target.closest("[data-lesson]");if(l)return openLesson(l.dataset.lesson,"Home");const b=e.target.closest("[data-id]");if(b){roundFrom="Home";openRound(b.dataset.id)}};
$("rlList").onclick=e=>{const l=e.target.closest("[data-lesson]");if(l)return openLesson(l.dataset.lesson,"Rounds");const b=e.target.closest("[data-id]");if(b){roundFrom="Rounds";openRound(b.dataset.id)}};
// 기록(라운드·레슨)을 닫을 때 연 곳으로 돌아가기: 전체 라운드 · 코스 · 홈
function backTo(from){ if(from==="Rounds") openAllRounds(); else if(from==="Courses"){show("Courses");renderCourses()} else {show("Home");renderHome()} }
const leaveRound=()=>backTo(roundFrom);
$("roundBack").onclick=leaveRound;

/* ---------- 지표별 변화: 평균 그래프와 같은 두 구간, 상세 기록만 집계 ---------- */
function metricComparison(rs,prev){
  const groups=[prev,rs].map(group=>group.filter(hasDetail).map(roundCalc));
  if(groups.some(cs=>!cs.length))return null;
  const labels=[`직전 ${prev.length}회`,typeof range==="string"?range+" 시즌":`최근 ${rs.length}회`];
  const metrics=[["페어웨이 안착률","fwH","fwN"],["그린 적중률","gir","n"],["평균 퍼트 수","putts",null,"개"],["평균 OB","ob",null,"회"]];
  const rows=metrics.map(([name,key,den,unit])=>{
    const values=groups.map(cs=>{
      const sum=k=>cs.reduce((s,c)=>s+c[k],0);
      const n=den?sum(den):cs.length;
      return n?(den?Math.round(100*sum(key)/n):+((sum(key)/n).toFixed(1))):null;
    });
    const [a,b]=values, delta=a==null||b==null?null:+(b-a).toFixed(1);
    const scale=den?100:Math.max(1,a,b);
    const change=delta==null?"비교 불가":delta===0?"동일":(delta>0?"+":"")+delta+(den?"%p":unit);
    return `<section class="gmetric"><b>${name}</b><strong style="color:var(${!delta?"--t3":(den?delta>0:delta<0)?"--under":"--over"})">${change}</strong>
      ${values.map((v,i)=>`<div><span><i style="width:${100*v/scale}%"></i></span><b>${v==null?"—":den?v+"%":v.toFixed(1)+unit}</b></div>`).join("")}</section>`;
  }).join("");
  return ()=>infoSheet("지표별 변화",`<div class="glegend"><span>${labels[0]}</span><span>${labels[1]}</span></div>${rows}<p>18홀 상세 기록 기준 · 직전 ${groups[0].length}회 / 선택 ${groups[1].length}회</p>`);
}
