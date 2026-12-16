"use strict";
// 재미 기능: 고스트 매치 · 배지 · 미션 · 타 잃는 곳
/* ---------- 재미 기능 공통: 설정 · 분석용 라운드 ---------- */
// 설정(users/{uid}/settings/app). 값이 없으면 켬
let settings={};
const setOn=k=>settings[k]!==false;
// data-def="off"인 설정은 켠 계정에서만 켜짐 (기본 꺼짐)
const setOnOff=i=>i.dataset.def==="off"?settings[i.dataset.set]===true:setOn(i.dataset.set);
const teeDetailOn=()=>settings.teeDetail===true;
const missionOn=()=>settings.mission===true;   // 기본 꺼짐 (더보기에서 켬)
function renderSettings(){ document.querySelectorAll("[data-set]").forEach(i=>i.checked=setOnOff(i)); paintPicks() }
// 골라 두는 설정(치는 방향·기본 티): .seg[data-pick=키] 안의 [data-v] 버튼. 더보기와 첫 안내 화면이 같이 쓴다
const PICK_DEF={hand:"L",tee:DEFAULT_TEE};
function paintPicks(){ document.querySelectorAll(".seg[data-pick]").forEach(s=>s.querySelectorAll("[data-v]").forEach(b=>{
  const on=b.dataset.v===(settings[s.dataset.pick]||PICK_DEF[s.dataset.pick]); b.classList.toggle("on",on); b.setAttribute("aria-checked",on) })) }
document.addEventListener("click",e=>{
  const b=e.target.closest(".seg[data-pick] [data-v]"); if(!b) return; const k=b.closest(".seg").dataset.pick;
  settings[k]=b.dataset.v; paintPicks(); if(k==="hand") homeHead();
  if(curUid) bg(()=>setDoc(doc(fs,"users",curUid,"settings","app"),{[k]:b.dataset.v},{merge:true}));
});
document.querySelectorAll("[data-set]").forEach(i=>i.onchange=()=>{
  settings[i.dataset.set]=i.checked;
  if(curUid) bg(()=>setDoc(doc(fs,"users",curUid,"settings","app"),{[i.dataset.set]:i.checked},{merge:true}));
});
const byDate=(a,b)=>a.date.localeCompare(b.date)||(a.createdAt||0)-(b.createdAt||0);
// 정식 라운드: 완료 + 18홀 홀별 기록 + 모든 홀의 파를 앎 (총타만·9홀·파 모르는 과거 기록 제외)
const isElig=r=>r.status==="done"&&!isTotal(r)&&Array.isArray(r.holes)&&r.holes.length===18&&parKnown(r);
// 스코어만 쓰는 기능용: 18홀 완료 라운드 중 총타를 아는 것 (총타만 기록한 라운드 포함)
const isScoreR=r=>r.status==="done"&&!is9(r)&&typeof scoreOf(r).tot==="number";
function eligibleRounds(list=rounds){return list.filter(isElig).sort(byDate).reverse()}
function scoreRounds(list=rounds){return list.filter(isScoreR).sort(byDate).reverse()}
const withRound=r=>[...rounds.filter(x=>x.id!==r.id),r];
// 기본값(2퍼트·적중·스트레이트)을 바꾼 적이 있는 항목인지: "다음 홀"만 눌러 기본값이 그대로 남은 라운드는 그 항목의 배지에서 뺀다
const touchedPutt=r=>r.holes.some(h=>h.putts!==2&&h.par+h.d>2);   // 2타 이하 홀은 퍼팅 수가 저절로 줄어드니 제외
const touchedFw=r=>r.holes.some(h=>h.par>=4&&h.fw&&(h.fw!=="H"||isMis(h)));
const touchedShape=r=>r.holes.some(h=>h.shape&&h.shape!=="straight");
const touchedAny=r=>touchedPutt(r)||touchedFw(r)||touchedShape(r)||r.holes.some(h=>(h.ob||0)+(h.hz||0)>0);
const sg1=v=>v==null?"–":(v>0?"+":"")+v.toFixed(1);
const scoreName=d=>d<-2?"알바트로스":d>5?"+"+d:(SCORE_OPTS.find(o=>o[0]===d)||[0,"+"+d])[1];
const dotDate=d=>d.replace(/-/g,".");

/* ---------- 고스트 매치 · 홀 브리핑: 같은 9홀 코스의 과거 기록 ---------- */
// 9홀 코스를 가리키는 키: 등록된 코스면 그 id, 아니면 골프장+코스명 (전반·후반 순서가 바뀌어도 같은 코스끼리 맞춤)
const halfKey=(r,half)=>{ if(!half) return null; const c=courseOf(r,half); return c?c.id:`${r.club}|${half.course}` };
// 그 코스를 친 과거 9홀 기록 (최근 것부터). 9홀 라운드도 같은 코스 기록이라 포함
function pastHalves(key,exceptId){
  const out=[];
  rounds.forEach(r=>{ if(r.id===exceptId||r.status!=="done"||isTotal(r)||!parKnown(r)) return;
    [["front",0],["back",9]].forEach(([k,off])=>{ const hs=r.holes.slice(off,off+9);
      if(hs.length===9&&r[k]&&halfKey(r,r[k])===key) out.push({r,half:k,hs,tot:hs.reduce((a,h)=>a+h.par+h.d,0)}) }) });
  return out.sort((a,b)=>byDate(b.r,a.r));
}
// 고스트 고르기: 베스트 = 그 9홀 합계가 가장 낮았던 기록(동타면 최근), 직전 = 가장 최근 기록
function pickGhost(key,mode,exceptId){
  if(!key||mode==="none") return null;
  const c=pastHalves(key,exceptId); if(!c.length) return null;
  const g=mode==="last"?c[0]:c.reduce((b,x)=>x.tot<b.tot?x:b);
  return {roundId:g.r.id,half:g.half,label:`${dotDate(g.r.date)} ${mode==="last"?"직전":"베스트"}`,tot:g.tot};
}
// 라운드의 홀마다 고스트 타수 (없으면 null)
function ghostStrokes(r){
  const out=(r.holes||[]).map(()=>null); if(!r.ghost||!r.holes) return out;
  [["front",0],["back",9]].forEach(([k,off])=>{ const g=r.ghost[k]; if(!g||!r[k]) return;
    const gr=rounds.find(x=>x.id===g.roundId); if(!gr||!Array.isArray(gr.holes)||!parKnown(gr)||!gr[g.half]) return;
    if(halfKey(gr,gr[g.half])!==halfKey(r,r[k])) return;   // 라운드 코스를 바꾼 경우
    const goff=g.half==="back"?9:0;
    gr.holes.slice(goff,goff+9).forEach((h,i)=>{ if(off+i<out.length) out[off+i]=h.par+h.d });
  });
  return out;
}
// 고스트 대비 타수 차 (음수 = 내가 앞섬). onlyDone이면 입력한 홀끼리만
function ghostDiff(r,onlyDone){
  const g=ghostStrokes(r); let d=0,n=0;
  r.holes.forEach((h,i)=>{ if(g[i]==null||(onlyDone&&!h.done)) return; d+=h.par+h.d-g[i]; n++ });
  return n?{d,n}:null;
}
function updGhostNote(){
  const show=(setupMode==="hole"||liveScore())&&setOn("ghost");
  $("ghostWrap").hidden=!show; $("ghostNote").hidden=!show; if(!show) return;
  const mode=$("sGhost").value; if(mode==="none"){$("ghostNote").textContent="고스트 없이 칩니다.";return}
  const ids=setupHoles===9?[$("sFront").value]:[$("sFront").value,$("sBack").value];
  const txt=ids.map((id,i)=>{ const c=pickCourse(id), lab=setupHoles===9?"":(i?"후반 ":"전반 ");
    if(!c) return `${lab}새 코스 — 고스트 없음`;
    const g=pickGhost(id,mode,null);
    return g?`${lab}${c.name}: ${g.label} ${g.tot}타`:`${lab}${c.name}: 이 코스 첫 라운드 — 고스트 없음`; });
  $("ghostNote").textContent="고스트 · "+txt.join(" · ");
}
// 홀 브리핑: 이 홀(코스+홀 번호)의 과거 기록이 2회 이상일 때. OB·미스·퍼팅은 퍼팅까지 기록한 라운드만
function briefFor(r,i){
  const half=i<9?r.front:r.back; if(!half) return null;
  const recs=pastHalves(halfKey(r,half),r.id).map(x=>({h:x.hs[i%9],det:hasDetail(x.r)}));
  if(recs.length<2) return null;
  const n=recs.length, ds=recs.map(x=>x.h.d), avg=ds.reduce((a,b)=>a+b,0)/n, par=r.holes[i].par;
  const det=recs.filter(x=>x.det).map(x=>x.h), m=det.length;
  const parts=[`평균 ${sg1(avg)}`,`베스트 ${scoreName(Math.min(...ds))}`]; let tip="";
  if(m){
    const ob=det.filter(h=>(h.ob||0)>0).length, three=det.filter(h=>h.putts>=3).length;
    if(ob) parts.push(`OB ${ob}회/${m}번`);
    if(par>=4){
      const L=det.filter(h=>fwSide(h,"L")).length, R=det.filter(h=>fwSide(h,"R")).length, side=L>=R?"L":"R", k=Math.max(L,R);
      if(k) parts.push(`티샷 ${side==="L"?"좌측":"우측"} 미스 ${k}/${m}`);
      if(k>=2&&k/m>=.5) tip = side==="L" ? "좌측 미스가 잦은 홀: 티를 티박스 왼쪽에 꽂고 페어웨이 오른쪽을 겨냥"
                                         : "우측 미스가 잦은 홀: 티를 티박스 오른쪽에 꽂고 페어웨이 왼쪽을 겨냥";
    } else parts.push(`그린 적중 ${det.filter(h=>holeCalc(h).gir).length}/${m}`);
    if(three) parts.push(`3퍼트 ${three}회`);
    if(!tip&&ob/m>=.5) tip = par>=4 ? "OB 잦은 홀: 드라이버 대신 우드·유틸로 안전하게" : "OB 잦은 홀: 그린 가운데만 보고 안전하게";
    if(!tip&&three>=2) tip="그린이 어려운 홀: 첫 퍼트는 홀컵 주변 1m 원 안에 붙이는 것만 목표";
  }
  if(!tip&&avg<0.5) tip="강한 홀: 평소대로 공격적으로";
  return {n,avg,text:parts.join(" · "),tip};
}
let briefOpen=true; try{ briefOpen=localStorage.getItem("gsb.briefOpen")!=="0" }catch(e){}
function renderBrief(){
  const b=setOn("brief")&&cur.status==="playing"?briefFor(cur,hole):null;
  $("brief").hidden=!b; if(!b) return;
  $("brief").innerHTML=`<span class="bh"><span>이 홀 내 기록 · ${b.n}회</span><em>${briefOpen?"접기":"펼치기"}</em></span>`+
    (briefOpen?`<span>${b.text}</span>${b.tip?`<span class="tip">${b.tip}</span>`:""}`:"");
}

/* ---------- 배지: 저장하지 않고 라운드를 날짜순으로 훑어 매번 계산 ---------- */
const BADGES=[
  ["스코어",[["s100","🌱","백돌이 탈출","18홀 99타 이하"],["s90","🔥","90 돌파","18홀 89타 이하"],["s80","💎","80 돌파","18홀 79타 이하"],["w40","🧱","40타의 벽","전반 또는 후반 40타 이하"]]],
  ["홀",[["bd1","🐦","첫 버디","파보다 1타 적게"],["eg1","🦅","첫 이글","파보다 2타 적게"],["par3","🔗","파 행진 3","3홀 연속 파 이하"],["par5","⛓️","파 행진 5","5홀 연속 파 이하"],["chip","🪄","칩인","퍼팅 없이 홀아웃"]]],
  ["라운드",[["clean","🧼","클린 라운드","OB·해저드 0개"],["no3","🎳","노 3퍼트","3퍼트 0개"],["p30","⛳","퍼팅 30","총 퍼팅 30개 이하"],["fw50","🛡️","페어웨이 수호자","페어웨이 적중 50% 이상"],["nodbl","🙌","더블 없는 날","더블보기 이상 0개"]]],
  ["스윙 교정",[["sl0","🧭","슬라이스 제로","슬라이스 0개 (구질 기록)"],["str","📏","스트레이트 머신","스트레이트+드로우가 티샷의 50% 이상"]]],
  ["누적",[["r1","⛳","첫 라운드","스코어북에 첫 라운드 기록 (9홀·총타만 포함)"],["n10","🔟","10 라운드","18홀 10라운드 완료"],["n25","🏌️","25 라운드","18홀 25라운드 완료"],["n50","🏅","50 라운드","18홀 50라운드 완료"],
    ["bd10","🐤","버디 10","누적 버디 10개"],["bd30","🦜","버디 30","누적 버디 30개"],["c5","🗺️","골프장 5곳","다른 골프장 5곳"],["c10","🧳","골프장 10곳","다른 골프장 10곳"]]],
  // 미션: 라운드 미션을 처음 성공하면 메달 (성공 횟수는 메달 아래에)
  ["미션",[["m_ob","🎯","OB 미션","미션 ‘OB 2개 이하’ 성공"],["m_slice","🎯","슬라이스 미션","미션 ‘슬라이스 3개 이하’ 성공"],["m_hook","🎯","훅 미션","미션 ‘훅 3개 이하’ 성공"],
    ["m_three","🎯","3퍼트 미션","미션 ‘3퍼트 2개 이하’ 성공"],["m_fw","🎯","페어웨이 미션","미션 ‘페어웨이 50% 이상’ 성공"],["m_dbl","🎯","더블 미션","미션 ‘더블 이상 4개 이하’ 성공"],["m_score","🎯","목표 타수 미션","미션 ‘목표 타수 이하’ 성공"]]]
];
const BADGE_LIST=BADGES.flatMap(([cat,bs])=>bs.map(([id,icon,name,desc])=>({id,icon,name,desc,cat})));
const BADGE_BY=Object.fromEntries(BADGE_LIST.map(b=>[b.id,b]));
const PB_BADGE={id:"pb",icon:"🏆",name:"개인 베스트",desc:"지금까지 최저 타수 갱신 (반복)"};
function computeBadges(list=rounds){
  const got={}, pbs=[], hit=(id,r)=>{ if(!got[id]) got[id]={id:r.id,date:r.date} };
  let n=0, birdies=0, best=Infinity; const clubSet=new Set();
  const first=list.filter(r=>r.status==="done").sort(byDate)[0]; if(first) hit("r1",first);   // 첫 라운드: 9홀·총타만 기록도 포함
  scoreRounds(list).reverse().forEach(r=>{
    const tot=scoreOf(r).tot; n++; clubSet.add(String(r.club).trim());
    if(tot<=99) hit("s100",r); if(tot<=89) hit("s90",r); if(tot<=79) hit("s80",r);
    if(n>=10) hit("n10",r); if(n>=25) hit("n25",r); if(n>=50) hit("n50",r);
    if(clubSet.size>=5) hit("c5",r); if(clubSet.size>=10) hit("c10",r);
    if(n>1&&tot<best) pbs.push({id:r.id,date:r.date,tot}); best=Math.min(best,tot);
    const halves=isTotal(r)?[r.out,r.in]:parKnown(r)&&r.holes.length===18?[0,9].map(a=>r.holes.slice(a,a+9).reduce((s,h)=>s+h.par+h.d,0)):[];
    if(halves.some(v=>typeof v==="number"&&v<=40)) hit("w40",r);
    if(!isElig(r)) return;
    const hs=r.holes;
    if(hs.some(h=>h.d<=-1)) hit("bd1",r); if(hs.some(h=>h.d<=-2)) hit("eg1",r);
    let run=0,mx=0; hs.forEach(h=>{run=h.d<=0?run+1:0;mx=Math.max(mx,run)}); if(mx>=3) hit("par3",r); if(mx>=5) hit("par5",r);
    if(hs.every(h=>h.d<=1)) hit("nodbl",r);
    birdies+=hs.filter(h=>h.d<=-1).length; if(birdies>=10) hit("bd10",r); if(birdies>=30) hit("bd30",r);
    if(!hasDetail(r)) return;
    if(hs.some(h=>h.putts===0)) hit("chip",r);
    const k=roundCalc(r);
    if(touchedAny(r)&&k.ob===0&&k.hz===0) hit("clean",r);
    if(touchedPutt(r)){ if(k.three===0) hit("no3",r); if(k.putts<=30) hit("p30",r); }
    if(touchedFw(r)&&k.fwN&&k.fwH/k.fwN>=.5) hit("fw50",r);
    if(touchedShape(r)){ if(!hs.some(h=>h.shape==="slice")) hit("sl0",r);
      if(hs.filter(h=>h.shape==="straight"||h.shape==="draw").length/hs.length>=.5) hit("str",r); }
  });
  const missions={};
  list.filter(r=>r.status==="done"&&r.mission&&MISSIONS[r.mission.type]).sort(byDate).forEach(r=>{ const st=missionState(r);
    if(st&&st.ok){ const id="m_"+r.mission.type; hit(id,r); missions[id]=(missions[id]||0)+1 } });
  return {got,pbs,best:isFinite(best)?best:null,stats:{n,birdies,clubs:clubSet.size,missions}};
}
// 이 라운드가 처음 달성한 배지(날짜순 기준) + 개인 베스트였는지
function roundBadges(r){
  const {got,pbs}=computeBadges(withRound(r));
  const list=BADGE_LIST.filter(b=>got[b.id]&&got[b.id].id===r.id);
  if(pbs.some(p=>p.id===r.id)) list.unshift(PB_BADGE);
  return list;
}
// 방금 저장한 라운드로 새로 생긴 배지: 이 라운드를 빼고 계산하면 없던 배지. 개인 베스트 = 다른 모든 라운드보다 낮은 타수
function newBadgesFor(r){
  const others=rounds.filter(x=>x.id!==r.id);
  const before=computeBadges(others).got, after=computeBadges([...others,r]).got;
  const ids=BADGE_LIST.map(b=>b.id).filter(k=>after[k]&&!before[k]);
  const prev=scoreRounds(others).map(x=>scoreOf(x).tot), tot=isScoreR(r)?scoreOf(r).tot:null;
  return {ids,pb:tot!=null&&prev.length>0&&tot<Math.min(...prev),tot};
}
/* 메달: 아이폰 피트니스 배지처럼 은색 테두리 + 색 에나멜 + 아래 띠의 각인. 받지 못한 배지는 어두운 그래파이트 */
const CAT_KEY={"스코어":"sc","홀":"ho","라운드":"ro","스윙 교정":"sw","누적":"cu","미션":"mi"};
const BADGE_MARK={s100:["99","BREAK 100"],s90:["89","BREAK 90"],s80:["79","BREAK 80"],w40:["40","HALF 40"],pb:["PB","BEST"],
  bd1:["-1","BIRDIE"],eg1:["-2","EAGLE"],par3:["3","PAR RUN"],par5:["5","PAR RUN"],chip:["0","CHIP-IN"],
  clean:["OB","CLEAN"],no3:["3P","NO 3PUTT"],p30:["30","PUTTS"],fw50:["50","FAIRWAY"],nodbl:["+1","NO DOUBLE"],
  sl0:["0","NO SLICE"],str:["S","STRAIGHT"],r1:["1","1ST ROUND"],n10:["10","ROUNDS"],n25:["25","ROUNDS"],n50:["50","ROUNDS"],
  bd10:["10","BIRDIES"],bd30:["30","BIRDIES"],c5:["5","CLUBS"],c10:["10","CLUBS"],
  m_ob:["OB","MISSION"],m_slice:["SL","MISSION"],m_hook:["HK","MISSION"],m_three:["3P","MISSION"],m_fw:["FW","MISSION"],m_dbl:["+2","MISSION"],m_score:["GO","MISSION"]};
// 누적 배지 진행도: [통계 키, 목표]
const BADGE_GOAL={n10:["n",10],n25:["n",25],n50:["n",50],bd10:["birdies",10],bd30:["birdies",30],c5:["clubs",5],c10:["clubs",10]};
const hexPts=r=>[...Array(6)].map((_,i)=>{const a=Math.PI/180*(60*i-90);return `${(60+r*Math.cos(a)).toFixed(1)},${(66+r*Math.sin(a)).toFixed(1)}`}).join(" ");
// 모든 메달이 같이 쓰는 그라데이션·자르기 틀 (한 번만 넣는다)
document.body.insertAdjacentHTML("beforeend",`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="mRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#a7adb5"/><stop offset=".52" stop-color="#f5f7f9"/><stop offset=".78" stop-color="#868d96"/><stop offset="1" stop-color="#e6e9ec"/></linearGradient>
  <linearGradient id="mRimD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b5f66"/><stop offset=".4" stop-color="#2b2d31"/><stop offset=".6" stop-color="#4b4f55"/><stop offset="1" stop-color="#1d1f22"/></linearGradient>
  ${[["sc","#fff07c","#f5a01a"],["ho","#94f2ff","#2a7de6"],["ro","#cdf56b","#25b86c"],["sw","#ffa3e2","#9558f5"],["cu","#ffc670","#ff5548"],["mi","#8ff0d0","#0f9a86"],["lk","#25272b","#131416"]]
    .map(([k,a,b])=>`<linearGradient id="mF_${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join("")}
  <linearGradient id="mBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4d8dd"/><stop offset="1" stop-color="#868c94"/></linearGradient>
  <linearGradient id="mBandD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2c30"/><stop offset="1" stop-color="#18191c"/></linearGradient>
  <linearGradient id="mBack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c3c8ce"/><stop offset=".5" stop-color="#9aa0a8"/><stop offset="1" stop-color="#6f757d"/></linearGradient>
  <linearGradient id="mBackD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2e3034"/><stop offset="1" stop-color="#161719"/></linearGradient>
  <linearGradient id="mShine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="mGloss" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <clipPath id="mClip"><polygon points="${hexPts(48.5)}"/></clipPath></defs></svg>`);
function medalSvg(id,on,opt={}){
  const b=BADGE_BY[id]||{cat:"스코어"}, k=on?CAT_KEY[b.cat]:"lk", [mk,cap]=BADGE_MARK[id]||["?",""], d=on?"":"D";
  const rim=`<polygon points="${hexPts(55)}" fill="url(#mRim${d})" stroke="url(#mRim${d})" stroke-width="10" stroke-linejoin="round"/>`;
  if(opt.back){   // 뒷면: 회색 금속판에 달성 날짜 각인
    const [l1,l2,l3]=opt.back, ink=on?"#f4f6f8":"#5a5e64";
    return `<svg viewBox="0 0 120 132" class="mdl" aria-hidden="true">${rim}
      <polygon points="${hexPts(47)}" fill="url(#mBack${d})" stroke="url(#mBack${d})" stroke-width="6" stroke-linejoin="round"/>
      <g fill="${ink}" text-anchor="middle" style="font-family:var(--f-body);font-weight:700">
        <text x="60" y="50" font-size="7.5" opacity=".85">${esc(l1)}</text><text x="60" y="64" font-size="11">${esc(l2)}</text>
        <text x="60" y="84" font-size="13">⛳</text><text x="60" y="98" font-size="6.5" opacity=".8">${esc(l3)}</text></g></svg>`;
  }
  const fs=mk.length>=3?30:mk.length===2?42:48;
  return `<svg viewBox="0 0 120 132" class="mdl" aria-hidden="true">${rim}
    <polygon points="${hexPts(48)}" fill="${on?"#7d848c":"#0c0d0e"}" stroke="${on?"#7d848c":"#0c0d0e"}" stroke-width="6" stroke-linejoin="round"/>
    <polygon points="${hexPts(46)}" fill="url(#mF_${k})" stroke="url(#mF_${k})" stroke-width="5" stroke-linejoin="round"/>
    <g clip-path="url(#mClip)">
      <polygon points="0,0 120,0 120,65 0,103" fill="url(#mGloss)" opacity="${on?1:.25}"/>
      <polygon points="0,103 120,65 120,140 0,140" fill="url(#mBand${d})"/>
      <line x1="0" y1="103" x2="120" y2="65" stroke="url(#mRim${d})" stroke-width="2.4"/>
      <g transform="rotate(-17.6 77 95)" text-anchor="middle" style="font-family:var(--f-display);font-weight:600;letter-spacing:.8px" font-size="${cap.length>8?7:8}">
        <text x="77.6" y="98.6" fill="${on?"rgba(255,255,255,.75)":"#2f3236"}">${cap}</text><text x="77" y="98" fill="${on?"#5c636b":"#3a3d42"}">${cap}</text></g>
      ${opt.shine?`<rect x="-80" y="0" width="46" height="132" fill="url(#mShine)" transform="skewX(-18)"><animate attributeName="x" values="-90;170;170" keyTimes="0;.32;1" dur="4.2s" begin="1.2s" repeatCount="indefinite"/></rect>`:""}
    </g>
    <text x="60" y="${78-(48-fs)/3}" text-anchor="middle" font-size="${fs}" style="font-family:var(--f-display);font-weight:500;paint-order:stroke"
      fill="${on?"rgba(255,255,255,.22)":"rgba(255,255,255,.03)"}" stroke="url(#mRim${d})" stroke-width="${on?2.2:1.6}">${mk}</text></svg>`;
}
const dateK=d=>{const [y,m,dd]=d.split("-");return `${y}. ${+m}. ${+dd}.`};
const monthK=d=>{const [y,m]=d.split("-");return `${y}년 ${+m}월`};
function renderBadges(){
  const B=computeBadges(), {got,pbs,best,stats}=B, k=Object.keys(got).length+(pbs.length?1:0);
  const cell=(id,b,on,foot,prog)=>`<button class="bm" data-b="${id}">${medalSvg(id,on)}<b>${b.name}</b><small>${foot}</small>${prog!=null?`<i class="bprog"><i style="width:${Math.round(prog*100)}%"></i></i>`:""}</button>`;
  const lastPb=pbs[pbs.length-1];
  $("badgeBox").innerHTML=`<div class="bhead"><b>${k}</b><span>/ ${BADGE_LIST.length+1} 획득</span>
      </div>`+
    BADGES.map(([cat])=>`<section><h2 class="bcat">${cat}</h2><div class="bmgrid">${
      (cat==="스코어"?cell("pb",PB_BADGE,pbs.length>0,lastPb?`${pbs.length}회 · ${best}타`:"미획득",null):"")+
      BADGE_LIST.filter(b=>b.cat===cat).map(b=>{ const g=got[b.id], goal=BADGE_GOAL[b.id];
        if(g) return cell(b.id,b,true,b.cat==="미션"?`${stats.missions[b.id]}회 성공`:dotDate(g.date),null);
        if(goal) return cell(b.id,b,false,`${Math.min(stats[goal[0]],goal[1])}/${goal[1]}`,Math.min(1,stats[goal[0]]/goal[1]));
        return cell(b.id,b,false,"미획득",null); }).join("")}</div></section>`).join("")+
    `<p class="note" style="margin:0">퍼팅·페어웨이·구질 배지는 기본값(2퍼트·적중·스트레이트)을 바꿔 기록한 라운드만 셉니다. 기록을 고치거나 지우면 자동으로 다시 계산됩니다.</p>`;
  $("badgeBox").querySelectorAll(".bm").forEach(el=>el.onclick=()=>openBadge(el.dataset.b,B));
}
// 메달 상세: 검은 화면에 메달이 돌며 등장, 누르면 뒤집기, 옆으로 밀면 돌리기
function openBadge(id,B){
  const {got,pbs,best,stats}=B, isPb=id==="pb", b=isPb?PB_BADGE:BADGE_BY[id];
  const g=isPb?(pbs.length?pbs[pbs.length-1]:null):got[id], on=!!g, goal=BADGE_GOAL[id];
  const rr=g&&rounds.find(x=>x.id===g.id), sc=rr&&scoreOf(rr);
  const back=on?["달성 날짜",monthK(g.date),"좌타 스코어북"]:["아직 획득 전",b.name,"좌타 스코어북"];
  let body="";
  if(isPb&&on) body=`<p class="bdesc">개인 베스트를 ${pbs.length}번 갱신했습니다. 현재 베스트는 ${best}타입니다.</p>
      <div class="bhist">${pbs.slice().reverse().slice(0,8).map(p=>`<div><span>${dotDate(p.date)}</span><b>${p.tot}타</b></div>`).join("")}</div>`;
  else if(on) body=`<p class="bdesc">${dateK(g.date)}에 이 배지를 획득했습니다.</p><p class="bdesc">조건: ${esc(b.desc)}</p>${b.cat==="미션"?`<p class="bdesc">지금까지 ${stats.missions[id]}번 성공했어요.</p>`:""}`;
  else body=`<p class="bdesc">아직 받지 못한 배지예요.</p><p class="bdesc">조건: ${esc(b.desc)}${isPb?" (두 번째 라운드부터)":""}</p>`+
    (goal?`<div class="bdprog"><i style="width:${Math.round(Math.min(1,stats[goal[0]]/goal[1])*100)}%"></i></div><p class="bdesc" style="margin-top:6px">${Math.min(stats[goal[0]],goal[1])} / ${goal[1]}</p>`:"");
  const ov=$("bdv");
  ov.innerHTML=`<button class="bdx" id="bdvClose" aria-label="닫기">‹</button>
    <div class="m3d${on?"":" still"}" id="m3d"><div class="flip" id="flip"><div class="mface">${medalSvg(id,on,{shine:on&&!reduceMotion()})}</div><div class="mface mback">${medalSvg(id,on,{back})}</div></div></div>
    ${on?`<p class="bhint">눌러서 뒤집기 · 옆으로 밀어 돌리기</p>`:""}
    <h2 class="btitle">${esc(b.name)}</h2>${body}
    ${rr?`<p class="bdesc" style="margin-top:4px">${esc(rr.club)} · ${sc&&sc.tot!=null?sc.tot+"타":""}</p><button class="bround" id="bdvRound">이 라운드 보기 ›</button>`:""}`;
  ov.hidden=false; ov.scrollTop=0;
  $("bdvClose").onclick=()=>{ov.hidden=true;ov.innerHTML=""};
  if(rr) $("bdvRound").onclick=()=>{ov.hidden=true;ov.innerHTML="";roundFrom="Home";openRound(rr.id)};
  if(on) medalSpin($("m3d"),$("flip"));   // 받지 못한 메달은 돌지 않고 그대로 보여 준다
}
function medalSpin(box,flip){
  const [front,back]=flip.children, svgs=[...flip.querySelectorAll("svg")];
  let ang=0, sc=1, op=1, x0=null, a0=0, moved=false, xn=0, raf=0, anim=0, idle=0;
  // 각도 a에서 앞면(-90~90)과 뒷면 중 하나만 보인다. 뒷면은 180도 더 돌려 글자가 바로 읽히게
  const render=a=>{ ang=a; const n=((a%360)+360)%360, bk=n>90&&n<270, p="perspective(1000px)";
    front.style.transform=`${p} rotateY(${a}deg) scale(${sc})`; back.style.transform=`${p} rotateY(${a+180}deg) scale(${sc})`;
    front.style.opacity=bk?0:op; back.style.opacity=bk?op:0; };
  // 빛 반사(SVG 애니메이션)는 메달이 멈춰 있을 때만
  const pause=()=>{ clearTimeout(idle); svgs.forEach(s=>s.pauseAnimations&&s.pauseAnimations()) };
  const play=(ms=0)=>{ clearTimeout(idle); idle=setTimeout(()=>svgs.forEach(s=>s.unpauseAnimations&&s.unpauseAnimations()),ms) };
  const ease=t=>1-Math.pow(1-t,3);
  const tween=(from,to,ms,step,done)=>{ cancelAnimationFrame(anim); pause(); const t0=performance.now();
    const f=t=>{ const k=Math.min(1,(t-t0)/ms), e=ease(k); step&&step(e); render(from+(to-from)*e); if(k<1) anim=requestAnimationFrame(f); else { anim=0; done&&done(); play(200) } };
    anim=requestAnimationFrame(f) };
  if(reduceMotion()){ render(0); play() }
  else { sc=.7; op=0; render(-720);
    // 첫 프레임은 그림을 미리 그려 두기만 하고(두 번 화면을 넘긴 뒤) 돌기 시작한다 → 시작할 때 끊기지 않게
    requestAnimationFrame(()=>requestAnimationFrame(()=>tween(-720,0,1400,e=>{sc=.7+.3*e; op=Math.min(1,e*4)},()=>{sc=1;op=1}))) }
  box.onpointerdown=e=>{ if(anim) return; x0=xn=e.clientX; a0=ang; moved=false; pause(); try{box.setPointerCapture(e.pointerId)}catch(_){} };
  box.onpointermove=e=>{ if(x0==null) return; xn=e.clientX; if(Math.abs(xn-x0)>6) moved=true;
    if(moved&&!raf) raf=requestAnimationFrame(()=>{raf=0; if(x0!=null) render(a0+(xn-x0)*.8)}) };   // 화면 한 번 그릴 때 한 번만
  box.onpointerup=box.onpointercancel=()=>{ if(x0==null) return; x0=null; cancelAnimationFrame(raf); raf=0;
    const to=moved?Math.round(ang/180)*180:ang+180;   // 손을 떼면 앞·뒷면 중 가까운 쪽으로, 그냥 누르면 뒤집기
    if(reduceMotion()){ render(to); play() } else tween(ang,to,650) };
}


/* 덮는 화면(축하 카드 · 공유 이미지 미리보기) */
function ovRestore(){ document.querySelectorAll("#ov [data-home]").forEach(n=>$(n.dataset.home).appendChild(n)) }
function showOv(html){ ovRestore(); const o=$("ov"); o.innerHTML=html; o.hidden=false; const c=o.querySelector("#ovClose"); if(c) c.onclick=closeOv; }
function closeOv(){ ovRestore(); const o=$("ov"); o.hidden=true; o.innerHTML=""; }
$("ov").addEventListener("click",e=>{ if(e.target===$("ov")) closeOv() });
const reduceMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
// 꽃가루: 라이브러리 없이 canvas로 2초 안에 끝
function confetti(cv){
  const dpr=Math.min(2,window.devicePixelRatio||1), w=cv.clientWidth, h=cv.clientHeight; cv.width=w*dpr; cv.height=h*dpr;
  const g=cv.getContext("2d"); g.scale(dpr,dpr);
  const cols=["#f3d27e","#5cc28d","#eb6834","#2a78d6","#ffffff","#e87ba4"];
  const ps=Array.from({length:140},()=>({x:w/2+(Math.random()-.5)*w*.3,y:h*.38,vx:(Math.random()-.5)*14,vy:-Math.random()*14-6,s:6+Math.random()*6,a:Math.random()*6,va:(Math.random()-.5)*.4,c:cols[Math.random()*cols.length|0]}));
  const t0=performance.now();
  const tick=t=>{ const e=t-t0; g.clearRect(0,0,w,h); if(e>1900||!cv.isConnected) return;
    g.globalAlpha=e>1400?1-(e-1400)/500:1;
    ps.forEach(p=>{p.vy+=.45;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.a+=p.va;g.save();g.translate(p.x,p.y);g.rotate(p.a);g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);g.restore()});
    requestAnimationFrame(tick) };
  requestAnimationFrame(tick);
}
function celebrate(r){
  if(!setOn("celebrate")) return;
  const nb=newBadgesFor(r); if(!nb.ids.length&&!nb.pb) return;
  const items=[...(nb.pb?[["pb","개인 베스트 갱신!",`${nb.tot}타 — 지금까지 가장 좋은 스코어`]]:[]),...nb.ids.map(id=>[id,BADGE_BY[id].name,BADGE_BY[id].desc])];
  const [top,...rest]=items;
  showOv(`<canvas class="cf" id="cf"></canvas><div class="ovcard pop"><div class="lab">NEW BADGE</div>
    <div class="m3d sm" id="cm3d"><div class="flip" id="cflip"><div class="mface">${medalSvg(top[0],true,{shine:!reduceMotion()})}</div><div class="mface mback">${medalSvg(top[0],true,{back:["달성 날짜",monthK(r.date),"좌타 스코어북"]})}</div></div></div>
    <h3>${top[1]}</h3><p class="note" style="margin:-6px 0 0">${top[2]}</p>
    ${rest.map(([id,n,d])=>`<div class="nb"><i>${medalSvg(id,true)}</i><div><b>${n}</b><small>${d}</small></div></div>`).join("")}
    <button class="primary big" id="ovClose">확인</button></div>`);
  medalSpin($("cm3d"),$("cflip"));
  if(!reduceMotion()) confetti($("cf"));
}

/* ---------- 라운드 미션 ---------- */
const MISSIONS={ob:["OB 2개 이하",2],slice:["슬라이스 3개 이하",3],hook:["훅 3개 이하",3],three:["3퍼트 2개 이하",2],fw:["페어웨이 50% 이상",50],dbl:["더블 이상 4개 이하",4],score:["목표 타수 ○○ 이하",null]};
const missionName=m=>m.type==="score"?`${m.target}타 이하`:MISSIONS[m.type][0];
function fillMission(){
  const keep=$("sMission").value, ks=setupMode==="hole"?Object.keys(MISSIONS):["score"];   // 상세 기록이 아니면 목표 타수만
  $("sMission").innerHTML=`<option value="">없음</option>`+ks.map(k=>`<option value="${k}">${MISSIONS[k][0]}</option>`).join("");
  $("sMission").value=ks.includes(keep)?keep:"";
  $("missionWrap").hidden=!missionOn();
  $("mTargetWrap").hidden=!missionOn()||$("sMission").value!=="score";
}
$("sMission").onchange=fillMission;
$("sGhost").onchange=updGhostNote;
function missionBody(){
  const t=missionOn()&&$("sMission").value; if(!t) return {};
  if(t!=="score") return {mission:{type:t,target:MISSIONS[t][1]}};
  const v=+$("sMTarget").value; if(!(v>=20&&v<=200)) return {error:"미션 목표 타수를 입력해 주세요."};
  return {mission:{type:"score",target:v}};
}
// 진행 상황: txt = 지금 값, fail = 실패 확정, ok = (끝났을 때) 달성
function missionState(r){
  const m=r.mission; if(!m||!MISSIONS[m.type]) return null;
  if(isTotal(r)) return m.type==="score"?{txt:`${r.total}타`,ok:r.total<=m.target,fail:r.total>m.target}:null;
  const fin=r.status==="done", hs=r.holes, dn=hs.filter(h=>h.done||fin);
  const cap=v=>({txt:`현재 ${v}개`,n:v,fail:v>m.target,ok:v<=m.target});
  switch(m.type){
    case "ob": return cap(dn.reduce((a,h)=>a+(h.ob||0),0));
    case "slice": case "hook": return cap(dn.filter(h=>h.shape===m.type).length);
    case "three": return cap(dn.filter(h=>h.putts>=3).length);
    case "dbl": return cap(dn.filter(h=>h.d>=2).length);
    case "fw": { const t=hs.filter(h=>h.par>=4), a=t.filter(h=>h.done||fin), hit=a.filter(fwHit).length;
      return {txt:a.length?`현재 ${hit}/${a.length} (${Math.round(hit/a.length*100)}%)`:"현재 –",fail:(hit+t.length-a.length)/t.length<.5,ok:hit/t.length>=.5}; }
    case "score": { const s=dn.reduce((a,h)=>a+h.par+h.d,0), rest=hs.filter(h=>!(h.done||fin)).reduce((a,h)=>a+Math.max(1,h.par-1),0);
      return {txt:`현재 ${s}타`,fail:s+rest>m.target,ok:fin&&s<=m.target}; }
  }
  return null;
}
function renderMissionLine(){
  const st=missionState(cur); $("mline").hidden=!st||cur.status!=="playing"||!missionOn(); if($("mline").hidden) return;
  $("mline").className="mline"+(st.fail?" fail":"");
  const v=st.n!=null?`${st.n} / ${cur.mission.target}`:st.txt.replace(/^현재 /,"");
  $("mline").innerHTML=`<span class="mic2"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/></svg></span><span>미션 · ${esc(missionName(cur.mission))}</span><b>${st.fail?"실패 확정 · ":""}${v}</b>`;
}
/* ---------- 어디서 타를 잃나 (간이 스트로크 게인드): 라운드당 평균 손실 타수 ---------- */
const LOSS_RX={ob:"드라이버 연습보다 ‘안전 클럽’ 정하기 + 연습장에서 좁은 타깃 10구 연속 성공",three:"거리감 연습: 10m 퍼팅을 1m 원 안에 10개 중 7개",
  tee:"티샷 방향이 점수를 깎고 있음: 페어웨이 적중률 50% 목표",par3:"아이언 거리 정확도: 클럽별 캐리 거리 다시 측정",hz:"해저드 반대쪽 넓은 곳을 겨냥하는 코스 매니지먼트"};
function lossCauses(rs){   // rs: 퍼팅까지 기록한 정식 라운드
  const n=rs.length; if(!n) return null;
  const hs=rs.flatMap(r=>r.holes), per=v=>v/n, avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  // 티샷 미스: 파4·5에서 OB 난 홀은 빼고(OB와 중복 방지) 미스 홀이 적중 홀보다 평균 몇 타 더 나왔는지 × 라운드당 미스 수
  const t45=hs.filter(h=>h.par>=4&&h.fw&&!((h.ob||0)>0)), miss=t45.filter(h=>!fwHit(h)), hitH=t45.filter(fwHit);
  const p3=hs.filter(h=>h.par===3);
  const items=[
    ["ob","OB",per(hs.reduce((a,h)=>a+(h.ob||0)*2,0))],
    ["hz","해저드",per(hs.reduce((a,h)=>a+(h.hz||0),0))],
    ["three","3퍼트 이상",per(hs.reduce((a,h)=>a+Math.max(0,h.putts-2),0))],
    ["tee","티샷 미스",miss.length&&hitH.length?Math.max(0,(avg(miss.map(h=>h.d))-avg(hitH.map(h=>h.d)))*per(miss.length)):0],
    ["par3","파3",p3.length?Math.max(0,avg(p3.map(h=>h.d))*per(p3.length)):0]
  ].map(([k,label,v])=>({k,label,v})).sort((a,b)=>b.v-a.v);
  const over=per(hs.reduce((a,h)=>a+h.d,0)), sum=items.reduce((a,x)=>a+x.v,0);
  return {n,items,over,etc:Math.max(0,over-sum),hs,top:items[0].v>0.05?items[0]:null};
}
function renderLoss(full){
  const L=lossCauses(full);
  if(!L){ $("lossBox").innerHTML=`<p class="note" style="margin:0">퍼팅·OB까지 홀별로 기록한 라운드가 있으면 OB·3퍼트·티샷 미스·파3 중 어디서 타를 잃는지 보여 줍니다.</p>`; return }
  const max=Math.max(...L.items.map(x=>x.v),L.etc,0.1);
  const row=(x,cls)=>`<div class="bar ${cls}"><div class="k">${x.label}</div><div class="t"><i style="width:${x.v/max*100}%"></i></div><div class="v">${x.v.toFixed(1)}타</div></div>`;
  const avgD=p=>{const a=L.hs.filter(h=>h.par===p);return a.length?a.reduce((s,h)=>s+h.d,0)/a.length:null};
  $("lossBox").innerHTML=`<div class="bars">${L.items.map(x=>row(x,L.top===x?"top":"")).join("")}${L.etc>0.05?row({label:"기타 (숏게임 등)",v:L.etc},"etc"):""}</div>
    ${L.top?`<div class="rx"><b>1위 ${L.top.label} · 라운드당 ${L.top.v.toFixed(1)}타</b><br>${LOSS_RX[L.top.k]}</div>`:""}
    <div class="kv" style="margin-top:14px">${[...new Set(L.hs.map(h=>h.par))].filter(p=>p>=3).sort((a,b)=>a-b).map(p=>`<div><b>${sg1(avgD(p))}</b><span>파${p} 평균 (파 대비)</span></div>`).join("")}</div>
    `;
}
// 구질 추이: 구질을 기록한 최근 10라운드의 슬라이스·훅·스트레이트+드로우 비율 (스윙 교정 효과 확인용)
function renderShapeTrend(){
  const box=$("shapeTrend"), rs=inRange(statRounds(),range).filter(r=>hasDetail(r)&&touchedShape(r)).slice(0,30).reverse();
  if(rs.length<2){ box.innerHTML=`<p class="note" style="margin:0">티샷 구질을 기록한 라운드가 2개 이상이면 라운드별 구질 비율 변화가 그려집니다.</p>`; return }
  const S=[["str","스트레이트+드로우","var(--s1)",h=>h.shape==="straight"||h.shape==="draw"],["slice","슬라이스","var(--s2)",h=>h.shape==="slice"],["hook","훅","var(--s3)",h=>h.shape==="hook"]];
  const val=rs.map(r=>S.map(s=>Math.round(r.holes.filter(s[3]).length/r.holes.length*100)));
  const W=600,H=200,L=34,R=96,T=12,B=24, x=i=>L+(W-L-R)*i/(rs.length-1), y=v=>T+(H-T-B)*(1-v/100);
  let g=""; for(let v=0;v<=100;v+=25) g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${y(v)+3}" text-anchor="end">${v}%</text>`;
  // 오른쪽 끝 직접 라벨: 겹치지 않게 14px 이상 띄운다
  const last=rs.length-1, ends=S.map((s,k)=>({k,y:y(val[last][k])})).sort((a,b)=>a.y-b.y);
  ends.forEach((e,i)=>{ if(i&&e.y-ends[i-1].y<14) e.y=ends[i-1].y+14 });
  const lines=S.map((s,k)=>`<path d="${val.map((v,i)=>`${i?"L":"M"}${x(i).toFixed(1)},${y(v[k]).toFixed(1)}`).join("")}" fill="none" stroke="${s[2]}" stroke-width="2" stroke-linejoin="round"/>`+
    val.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v[k])}" r="4" fill="${s[2]}" stroke="var(--paper)" stroke-width="2"><title>${rs[i].date} ${esc(rs[i].club)} · ${s[1]} ${v[k]}%</title></circle>`).join("")).join("");
  const labels=ends.map(e=>`<text x="${x(last)+8}" y="${e.y+3}" style="fill:var(--ink);font-family:var(--f-body);font-size:11px">${S[e.k][1].replace("스트레이트+드로우","직진+드로우")} ${val[last][e.k]}%</text>`).join("");
  box.innerHTML=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="구질 추이">${g}${lines}${labels}
    <text x="${x(0)}" y="${H-6}">${rs[0].date.slice(2).replace(/-/g,".")}</text><text x="${x(last)}" y="${H-6}" text-anchor="end">${rs[last].date.slice(2).replace(/-/g,".")}</text></svg>
    <div class="legend">${S.map(s=>`<span><i style="background:${s[2]}"></i>${s[1]}</span>`).join("")}</div>
    <p class="note" style="margin:6px 0 0">라운드별 전체 티샷 중 비율 · 구질을 하나라도 바꿔 기록한 라운드만</p>`;
}
