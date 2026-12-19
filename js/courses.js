"use strict";
// 코스 화면 · 세계 골프 지도
/* ---------- COURSES: 골프장 목록 → 골프장별 홀 파 확인·수정 ---------- */
let clubSel=null;
// 내 골프 지도: 끝난 라운드(9홀 포함)를 골프장별로 세서, 가 본 시·도는 옅은 초록으로 칠하고
// 가 본 골프장만 초록 점으로 찍는다(1회는 작은 점, 자주 갈수록 조금씩 크게). 점을 누르면 그 골프장 방문 기록 창.
// 늘 본토 전체를 보여 주고, 제주는 지도가 너무 길어지지 않게 조금 위로 올려 그린다
const JEJU_UP=5;
// 다녀간 기록 = 끝난 라운드 + 필드 레슨 (지도·방문 수에만, 스코어 통계에는 레슨 없음)
const visitsAll=()=>[...doneRounds(),...lessons];
function renderVisitMap(){
  const V={}; visitsAll().forEach(r=>{if(r.club) V[r.club]=(V[r.club]||0)+1});
  const seen=Object.keys(V), M=KOREA_MAP;
  const xy=c=>{const l=CLUB_LOC[c];return [(l[3]-M.lon0)*M.kx,(M.lat1-l[2])*M.ky-(l[0]==="제주"?JEJU_UP:0)]};
  const pin=seen.filter(c=>clubCountry(c)==="한국");
  const R={}; pin.forEach(c=>{const r=CLUB_LOC[c][0]; R[r]=(R[r]||0)+V[c]});
  const maxR=Math.max(1,...Object.values(R)), f=n=>n.toFixed(1);
  const provs=Object.entries(M.p).map(([k,d])=>`<path class="prov${R[k]?" on":""}"${R[k]?` style="fill-opacity:${(.14+.22*R[k]/maxR).toFixed(2)}"`:""}${k==="제주"?` transform="translate(0 -${JEJU_UP})"`:""} d="${d}"/>`).join("");
  // 많이 간 곳(큰 점)을 먼저 그려서 작은 점이 가려지지 않게
  const dots=[...pin].sort((a,b)=>V[b]-V[a]).map(c=>{const [x,y]=xy(c), r=Math.min(2.4,.9+.9*(Math.sqrt(V[c])-1));
    return `<g data-club="${esc(c)}"><title>${esc(c)}</title><circle class="dot" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/><circle class="hit" cx="${f(x)}" cy="${f(y)}" r="2.4"/></g>`}).join("");
  $("visitMap").innerHTML=`<h3>내 골프 지도</h3>
    ${seen.length?`<button class="wbtn" id="worldBtn" aria-label="세계 골프 지도 열기: ${worldVisits().length}개국">${worldSvg(true)}<span>세계 지도</span></button>`:""}
    <div class="big"><b>${seen.length}</b><span>곳 방문</span></div>
    ${seen.length?"":`<div class="sub">라운드를 기록하면 가 본 골프장이 지도에 찍혀요</div>`}
    <svg viewBox="19 1.5 62 ${f(108.5-JEJU_UP-1.5)}" role="img" aria-label="가 본 골프장 지도: ${seen.length}곳">${provs}${dots}</svg>`;
}
const parSum=c=>c.pars.reduce((a,b)=>a+b,0);
// 파 합계가 36이 아니면 "확인 필요". 단, 기본 코스(스코어카드로 확인한 값)와 홀별 파가 같으면 35·37이어도 정상
const parOdd=c=>parSum(c)!==36&&!DEFAULT_COURSES.some(d=>d.club===c.club&&d.name===c.name&&d.pars.join()===c.pars.join());
function renderCourses(){
  fillClubList();
  const cs=clubSel?courses.filter(c=>c.club===clubSel):[];
  if(!cs.length) clubSel=null;
  $("courseListView").hidden=!!clubSel; $("courseDetail").hidden=!clubSel;
  if(clubSel) return renderClubDetail(cs);
  renderVisitMap();
  // 검색: 골프장 이름이나 그 골프장의 코스 이름에 검색어가 들어 있으면 (띄어쓰기·대소문자 무시)
  const norm=t=>String(t||"").toLowerCase().replace(/\s+/g,""), q=norm($("clSearch").value);
  const all=clubs().sort((a,b)=>a.localeCompare(b,"ko"));
  const ks=q?all.filter(k=>norm(k).includes(q)):all;
  if(q&&all.length&&!ks.length){ $("courseList").innerHTML=`<div class="empty"><b>검색 결과가 없습니다</b>다른 이름으로 찾아보거나 아래에서 직접 추가하세요.</div>`; return }
  $("courseList").innerHTML = ks.length ? ks.map(k=>{const list=courses.filter(c=>c.club===k), warn=list.some(parOdd);
    return `<button class="crow" data-club="${esc(k)}"><span class="nm"><b>${esc(k)}</b></span>
      <span class="rt ${warn?"warn":""}">${list.length}개 코스${warn?" · 확인 필요":""}<span class="chev">›</span></span></button>`}).join("")
    : `<div class="empty"><b>등록된 골프장이 없습니다</b>아래에서 추가하거나 Claude에게 골프장 이름을 알려주세요.</div>`;
}
function distTable(c){
  const tees=teesOf(c.dist); if(!tees.length) return "";
  const tot=a=>a.some(v=>v==null)?"–":a.reduce((x,y)=>x+y,0).toLocaleString();
  return `<div class="dtable"><table><tr><th>m</th>${c.pars.map((_,i)=>`<th>${i+1}</th>`).join("")}<th>T</th></tr>`+
    tees.map(t=>`<tr><th>${esc(t)}</th>${c.dist[t].map(v=>`<td>${v==null?"–":v}</td>`).join("")}<td>${tot(c.dist[t])}</td></tr>`).join("")+`</table></div>`;
}
let parEdit=null;   // {cid, pars}: 수정 중인 코스 (저장 전까지는 화면에서만 바뀜)
function renderClubDetail(cs){
  $("cdClub").textContent=clubSel;
  $("cdCourses").innerHTML=cs.sort((a,b)=>a.name.localeCompare(b.name,"ko")).map(c=>{
    const ed=parEdit&&parEdit.cid===c.id, ps=ed?parEdit.pars:c.pars, t=ps.reduce((a,b)=>a+b,0);
    return `<div class="course ${ed?"editing":""}"><div class="chead"><span class="cname ${parOdd(c)?"warn":""}">${esc(c.name)} · 파${t}${parOdd(c)?" ⚠ 36이 아님":""}${c.unverified?' <span class="tag">확인 필요</span>':''}</span>
      ${ed?`<span class="row"><button class="ghost" data-act="cancel">취소</button><button class="primary" data-act="save" data-cid="${c.id}">저장</button></span>`
          :`<button class="ghost" data-act="edit" data-cid="${c.id}" ${parEdit?"disabled":""}>수정</button>`}</div>
      <div class="pars ${ed?"":"locked"}" data-cid="${c.id}">${ps.map((p,i)=>`<button class="p${p}" data-i="${i}" ${ed?"":"disabled"} aria-label="${i+1}번 홀 파${p}"><small>${i+1}</small>${p}</button>`).join("")}</div>
      ${ed?`<p class="note" style="margin:6px 0 0">바꿀 홀을 탭하면 3 → 4 → 5 순서로 바뀝니다. 저장을 눌러야 반영돼요.</p>`:""}${distTable(c)}</div>`}).join("");
}
const openClub=club=>{ clubSel=club; $("cdMsg").textContent=""; renderCourses(); scrollTop() };
$("courseList").onclick=e=>{const b=e.target.closest("[data-club]");if(!b)return;
  if(!courses.some(c=>c.club===b.dataset.club)) return;   // 코스가 등록되지 않은 골프장(지도에만 있음)은 열 것이 없음
  openClub(b.dataset.club)};
// 지도 점 → 그 골프장 방문 기록 (요약 + 라운드 목록). 라운드를 누르면 그 기록으로, 코스 정보는 맨 아래 버튼으로
$("visitMap").onclick=e=>{ if(e.target.closest("#worldBtn")) return openWorldMap();
  const b=e.target.closest("[data-club]"); if(b) clubVisits(b.dataset.club)};

/* ---------- 세계 골프 지도: 가 본 나라를 칠하고 골프장을 점으로 ----------
   나라 = CLUB_LOC 첫 칸. 한국 시·도 이름이면 한국, 아니면 그 이름이 나라 (예: ["일본","홋카이도",위도,경도]).
   COUNTRY: 나라 이름 → [ISO 숫자 코드(WORLD_MAP 키), 국기]. 표에 없는 나라는 점·목록만 나온다 */
const COUNTRY={"한국":["410","🇰🇷"],"일본":["392","🇯🇵"],"중국":["156","🇨🇳"],"대만":["158","🇹🇼"],"태국":["764","🇹🇭"],"베트남":["704","🇻🇳"],
  "필리핀":["608","🇵🇭"],"말레이시아":["458","🇲🇾"],"인도네시아":["360","🇮🇩"],"캄보디아":["116","🇰🇭"],"라오스":["418","🇱🇦"],"몽골":["496","🇲🇳"],
  "미국":["840","🇺🇸"],"괌":[null,"🇬🇺"],"사이판":[null,"🇲🇵"],"캐나다":["124","🇨🇦"],"호주":["036","🇦🇺"],"뉴질랜드":["554","🇳🇿"],
  "영국":["826","🇬🇧"],"스페인":["724","🇪🇸"],"포르투갈":["620","🇵🇹"],"튀르키예":["792","🇹🇷"],"아랍에미리트":["784","🇦🇪"]};
const clubCountry=c=>{ const l=CLUB_LOC[c]; return l?(KOREA_MAP.p[l[0]]?"한국":l[0]):null };
// Natural Earth 1 도법 (d3-geo geoNaturalEarth1과 같은 식) → WORLD_MAP 좌표
function worldXY(lat,lon){ const M=WORLD_MAP; let l=lon+M.rot; l=((l+540)%360)-180;
  const L=l*Math.PI/180, P=lat*Math.PI/180, p2=P*P, p4=p2*p2;
  const x=L*(.8707-.131979*p2+p4*(-.013791+p4*(.003971*p2-.001529*p4))), y=P*(1.007226+p2*(.015085+p4*(-.044475+.028874*p2-.005916*p4)));
  return [M.tx+M.k*x, M.ty-M.k*y] }
// 나라별 [이름, 골프장 수, 라운드 수] — 라운드 많은 순
function worldVisits(){ const C={};
  visitsAll().forEach(r=>{ const n=clubCountry(r.club); if(!n) return; const o=C[n]||(C[n]={clubs:new Set(),n:0}); o.clubs.add(r.club); o.n++ });
  return Object.entries(C).map(([k,o])=>[k,o.clubs.size,o.n]).sort((a,b)=>b[2]-a[2]) }
function worldSvg(mini){ const M=WORLD_MAP, on=new Set(worldVisits().map(([k])=>(COUNTRY[k]||[])[0]).filter(Boolean)), f=n=>n.toFixed(1);
  const land=Object.entries(M.p).map(([k,d])=>`<path class="cty${on.has(k)?" on":""}" d="${d}"/>`).join("");
  let dots="";
  if(!mini){ const V={}; visitsAll().forEach(r=>{ if(r.club&&CLUB_LOC[r.club]) V[r.club]=(V[r.club]||0)+1 });
    dots=Object.keys(V).sort((a,b)=>V[b]-V[a]).map(c=>{ const l=CLUB_LOC[c], [x,y]=worldXY(l[2],l[3]);
      return `<g data-club="${esc(c)}"><title>${esc(c)}</title><circle class="dot" cx="${f(x)}" cy="${f(y)}" r="4"/><circle class="hit" cx="${f(x)}" cy="${f(y)}" r="9"/></g>` }).join("") }
  return `<svg viewBox="${M.vb.join(" ")}" ${mini?'aria-hidden="true"':`role="img" aria-label="세계 골프 지도"`}>${land}${dots}</svg>` }
function openWorldMap(){
  const W=worldVisits(), abroad=W.filter(([k])=>k!=="한국").length;
  const kv=(v,l)=>`<div><b>${v}</b><span>${l}</span></div>`;
  showOv(`<div class="ovcard sheet cvis wmap"><div class="cvh"><div><h3>세계 골프 지도</h3><small>가 본 나라와 골프장</small></div>
      <button class="iconbtn" id="ovClose" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="wsvg">${worldSvg(false)}<div class="wzoom"><button type="button" data-z="in" aria-label="확대"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" data-z="out" aria-label="축소"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><button type="button" data-z="all" aria-label="세계 전체 보기"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/></svg></button></div></div>
    <p class="whint">끌어서 이동 · 두 손가락으로 확대·축소</p>
    <div class="cvk wk">${kv(`${W.length}<em>개국</em>`,"방문 나라")}${kv(`${abroad}<em>개국</em>`,"해외")}${kv(`${W.reduce((a,x)=>a+x[1],0)}<em>곳</em>`,"골프장")}</div>
    <div class="lrows wl">${W.map(([k,c,n])=>`<div class="lrow"><span class="flag">${(COUNTRY[k]||[])[1]||"🏳️"}</span><span class="lmain"><b>${esc(k)}</b></span><span class="lval">${c}곳 · ${n}회</span></div>`).join("")}</div></div>`);
  worldPanZoom($("ov").querySelector(".wsvg"));
}
/* 세계 지도 끌기·확대: viewBox를 바꿔서 움직인다 (화면 그리기만 바뀜, 애니메이션 없음).
   처음엔 가 본 골프장이 모두 보이게 확대해서 보여 주고, 지구본 버튼은 세계 전체. */
function worldPanZoom(box){
  const svg=box.querySelector("svg"), M=WORLD_MAP, [X0,Y0,MW,MH]=M.vb, ZMAX=16;
  const pw=()=>svg.clientWidth||330, ph=()=>svg.clientHeight||300;
  // 확대 1 = 세계 전체 가로가 꼭 맞는 크기. v={x,y,z}: 보이는 영역 가운데 좌표와 확대 배율
  const size=z=>{ const w=MW/z; return [w, w*ph()/pw()] };
  let v={x:X0+MW/2,y:Y0+MH/2,z:1};
  const clamp=()=>{ v.z=Math.min(ZMAX,Math.max(1,v.z)); const [w,hh]=size(v.z);
    v.x=w>=MW?X0+MW/2:Math.min(X0+MW-w/2,Math.max(X0+w/2,v.x));
    v.y=hh>=MH?Y0+MH/2:Math.min(Y0+MH-hh/2,Math.max(Y0+hh/2,v.y)) };
  const draw=()=>{ clamp(); const [w,hh]=size(v.z), u=w/pw();
    svg.setAttribute("viewBox",`${(v.x-w/2).toFixed(2)} ${(v.y-hh/2).toFixed(2)} ${w.toFixed(2)} ${hh.toFixed(2)}`);
    svg.querySelectorAll(".dot").forEach(c=>c.setAttribute("r",(5*u).toFixed(2)));
    svg.querySelectorAll(".hit").forEach(c=>c.setAttribute("r",(14*u).toFixed(2))) };
  // 화면 위치(px) → 지도 좌표
  const toMap=(cx,cy)=>{ const r=svg.getBoundingClientRect(), [w,hh]=size(v.z); return [v.x-w/2+(cx-r.left)/r.width*w, v.y-hh/2+(cy-r.top)/r.height*hh] };
  // 지도 좌표 (mx,my)가 화면 같은 자리에 머물도록 배율 바꾸기
  const zoomAt=(f,cx,cy)=>{ const [mx,my]=cx==null?[v.x,v.y]:toMap(cx,cy), z=Math.min(ZMAX,Math.max(1,v.z*f)), k=v.z/z;
    v.x=mx+(v.x-mx)*k; v.y=my+(v.y-my)*k; v.z=z; draw() };
  const fitVisits=()=>{ const pts=[...svg.querySelectorAll(".dot")].map(c=>[+c.getAttribute("cx"),+c.getAttribute("cy")]);
    if(!pts.length){ v={x:X0+MW/2,y:Y0+MH/2,z:1}; return draw() }
    const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
    const pad=24, bw=x1-x0+pad*2, bh=y1-y0+pad*2, a=ph()/pw();
    v={x:(x0+x1)/2,y:(y0+y1)/2,z:Math.min(6,MW/Math.max(bw,bh/a))}; draw() };
  // 손가락·마우스: 1개 = 끌기, 2개 = 벌리고 좁혀서 확대·축소
  const P=new Map(); let moved=0, last=null;
  const two=()=>{ const [a,b]=[...P.values()]; return {d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2} };
  svg.addEventListener("pointerdown",e=>{ svg.setPointerCapture(e.pointerId); P.set(e.pointerId,{x:e.clientX,y:e.clientY}); if(P.size===1) moved=0; last=P.size===2?two():null });
  svg.addEventListener("pointermove",e=>{ const q=P.get(e.pointerId); if(!q) return;
    if(P.size===1){ const r=svg.getBoundingClientRect(), [w]=size(v.z), s=w/r.width, dx=e.clientX-q.x, dy=e.clientY-q.y;
      moved+=Math.abs(dx)+Math.abs(dy); v.x-=dx*s; v.y-=dy*s; q.x=e.clientX; q.y=e.clientY; draw() }
    else if(P.size===2){ q.x=e.clientX; q.y=e.clientY; const t=two();
      if(last&&last.d>0){ const r=svg.getBoundingClientRect(), [w]=size(v.z), s=w/r.width; v.x-=(t.x-last.x)*s; v.y-=(t.y-last.y)*s; zoomAt(t.d/last.d,t.x,t.y) }
      last=t; moved=99 } });
  const up=e=>{ P.delete(e.pointerId); last=P.size===2?two():null };
  svg.addEventListener("pointerup",up); svg.addEventListener("pointercancel",up);
  svg.addEventListener("wheel",e=>{ e.preventDefault(); zoomAt(Math.exp(-e.deltaY*.0025),e.clientX,e.clientY) },{passive:false});
  // 점을 눌렀을 때만 골프장 창 (끌다가 손을 뗀 건 무시)
  svg.addEventListener("click",e=>{ if(moved>8) return; const b=e.target.closest("[data-club]"); if(b){ closeOv(); clubVisits(b.dataset.club) } });
  box.querySelector(".wzoom").onclick=e=>{ const b=e.target.closest("[data-z]"); if(!b) return;
    const z=b.dataset.z; if(z==="in") zoomAt(1.8); else if(z==="out") zoomAt(1/1.8); else { v={x:X0+MW/2,y:Y0+MH/2,z:1}; draw() } };
  fitVisits();
}
// 방문 기록 한 줄: 골프장 이름은 위에 있으니 빼고, 날짜 타일 + 코스 + 요일·티. 금별 = 이 골프장 베스트
function cvRow(r,best){ const c=scoreOf(r), [y,m,d]=r.date.split("-"), st=missionState(r), wd="일월화수목금토"[new Date(+y,m-1,+d).getDay()];
  const tags=(is9(r)?`<em class="tg">9홀</em>`:"")+(isTotal(r)?`<em class="tg">총타만</em>`:"")+(st?`<em class="tg ${st.ok?"ok":"no"}">미션 ${st.ok?"성공":"실패"}</em>`:""), pb=best!=null&&isScoreR(r)&&c.tot===best;
  return `<button class="lrow" data-id="${r.id}"><span class="ltile sm gray"><small>${y}</small>${m}.${d}</span>
    <span class="lmain"><b>${esc(courseTxt(r,"·")||"코스 미정")}${tags}</b><small>${wd}요일${r.tee?` · ${esc(r.tee)} 티`:""}</small></span>
    <span class="lval lsc"><b>${c.tot??"–"}<em>타</em></b><small>${relTxt(c.rel)}</small></span>
    <span class="lend ${pb?"gold":""}" aria-label="${pb?"이 골프장 베스트":"일반 라운드"}">${STAR}</span></button>` }
// 방문 창의 레슨 한 줄
function cvLessonRow(l){ const [y,m,d]=l.date.split("-"), wd="일월화수목금토"[new Date(+y,m-1,+d).getDay()];
  return `<button class="lrow" data-lesson="${l.id}"><span class="ltile sm gray"><small>${y}</small>${m}.${d}</span>
    <span class="lmain"><b>${esc(courseTxt(l,"·")||"코스 미정")}</b><small>${wd}요일</small></span>
    <span class="lval"><small>필드 레슨</small></span><span class="lend" aria-hidden="true"></span></button>` }
function clubVisits(club){
  const rs=doneRounds().filter(r=>r.club===club), ls=lessons.filter(l=>l.club===club); if(!rs.length&&!ls.length) return;
  const mix=withLessons(rs,ls);
  const sc=rs.filter(isScoreR).map(r=>scoreOf(r).tot), loc=CLUB_LOC[club];
  const best=sc.length?Math.min(...sc):null, avg=sc.length?(sc.reduce((a,b)=>a+b,0)/sc.length).toFixed(1).replace(/\.0$/,""):null;
  const kv=(v,l)=>`<div><b>${v}</b><span>${l}</span></div>`;
  showOv(`<div class="ovcard sheet cvis"><div class="cvh"><div><h3>${esc(club)}</h3>${loc?`<small>${esc(loc[0])} ${esc(loc[1])}</small>`:""}</div>
      <button class="iconbtn" id="ovClose" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="cvk">${kv(`${mix.length}<em>회</em>`,"방문")}${kv(best??"–","베스트")}${kv(avg??"–","평균")}${kv((mix[mix.length-1].r||mix[mix.length-1].l).date.slice(2,7).replace("-","."),"첫 방문")}</div>
    <div class="lrows cvl">${mix.map(x=>x.r?cvRow(x.r,best):cvLessonRow(x.l)).join("")}</div>
    ${courses.some(c=>c.club===club)?`<button class="sitem cvc" id="cvCourse">코스 정보 보기<small>코스별 홀 파·거리</small><span class="chev">›</span></button>`:""}</div>`);
  $("ov").querySelector(".cvl").onclick=e=>{const l=e.target.closest("[data-lesson]"); if(l){ closeOv(); return openLesson(l.dataset.lesson,"Courses") }
    const b=e.target.closest("[data-id]"); if(!b) return; closeOv(); roundFrom="Courses"; openRound(b.dataset.id)};
  const cb=$("cvCourse"); if(cb) cb.onclick=()=>{closeOv(); openClub(club)};
}
$("clSearch").addEventListener("input",renderCourses);
$("courseBack").onclick=()=>{clubSel=null;parEdit=null;renderCourses();scrollTop()};
$("cdCourses").onclick=e=>{
  const rerender=()=>renderClubDetail(courses.filter(x=>x.club===clubSel));
  const a=e.target.closest("[data-act]");
  if(a){ const act=a.dataset.act;
    if(act==="edit"){ const c=courses.find(x=>x.id===a.dataset.cid); if(c){parEdit={cid:c.id,pars:[...c.pars]}; $("cdMsg").textContent="";} }
    else if(act==="cancel"){ parEdit=null; $("cdMsg").textContent="수정을 취소했습니다."; }
    else if(act==="save"&&parEdit){ const c=courses.find(x=>x.id===parEdit.cid);
      if(c){ const was=c.pars.join(""); c.pars=[...parEdit.pars];
        if(was!==c.pars.join("")){ clearTimeout(courseTimers[c.id]); ccol.doc(c.id).update({pars:[...c.pars]}); $("cdMsg").textContent=`${c.name} 홀별 파를 저장했습니다.`; }
        else $("cdMsg").textContent="바뀐 파가 없습니다."; }
      parEdit=null; }
    return rerender(); }
  const b=e.target.closest("button[data-i]"); if(!b||!parEdit) return;
  if(b.closest("[data-cid]").dataset.cid!==parEdit.cid) return;
  const i=+b.dataset.i; parEdit.pars[i]=parEdit.pars[i]>=7?3:parEdit.pars[i]+1; rerender()};
$("cAdd").onclick=async()=>{
  const club=$("cClub").value.trim(), name=$("cName").value.trim();
  if(!club||!name){$("courseMsg").textContent="골프장과 코스 이름을 입력하세요.";return}
  if(courses.some(c=>c.club===club&&c.name===name)){$("courseMsg").textContent="이미 있는 코스입니다.";return}
  await ccol.add({club,name,pars:[...DEFAULT_PARS],src:"user",createdAt:Date.now()});
  $("cName").value=""; $("courseMsg").textContent=`${club} ${name} 코스를 추가했습니다. 홀을 탭해 파를 맞춰 주세요.`;
};
