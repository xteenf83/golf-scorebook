"use strict";
// 날짜 고르기
/* ---------- 날짜 고르기: 아이폰 기본 날짜 창 대신 앱 창 ----------
   아이폰 창은 연·월 바퀴에서 ✓를 누르면 일을 고르기 전에 끝나 버린다 → 앱이 직접 그린다.
   달력: ‹ › 로 한 달씩, 가운데 'YYYY년 M월'을 누르면 연·월 바퀴 → ✓ 누르면 그 달 달력으로 돌아와 일을 고른다.
   <input type="hidden" data-datepick> 은 값(YYYY-MM-DD)만 들고, 옆에 보이는 버튼을 만든다.
   일을 고르면 input·change 이벤트를 보내므로 기존 코드는 그대로 .value / change 를 쓴다. */
const DP_ROW=44, DP_WD=["일","월","화","수","목","금","토"];
const dpLabel=v=>{ if(!v) return "날짜 고르기"; const [y,m,d]=v.split("-").map(Number);
  return `${y}. ${m}. ${d}. (${DP_WD[new Date(y,m-1,d).getDay()]})` };
function dpOpen(el){
  const v=el.value||today(); let [y,m]=v.split("-").map(Number);
  const draw=()=>{
    const first=new Date(y,m-1,1).getDay(), n=new Date(y,m,0).getDate(), td=today(), cells=[];
    for(let i=0;i<first;i++) cells.push("<span></span>");
    for(let d=1;d<=n;d++){ const k=`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
      cells.push(`<button type="button" data-d="${k}" class="${k===el.value?"on":""}${k===td?" td":""}">${d}</button>`) }
    $("dpBody").innerHTML=`<div class="dpwk">${DP_WD.map(w=>`<span>${w}</span>`).join("")}</div><div class="dpdays">${cells.join("")}</div>`;
    $("dpYm").innerHTML=`${y}년 ${m}월<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>`;
    $("dpFoot").hidden=false; $("dpPrev").style.visibility=$("dpNext").style.visibility="";
  };
  // 연·월 바퀴: 스크롤이 한 칸씩 멈추고(scroll-snap), 가운데 줄이 고른 값
  const wheel=()=>{
    const y0=2000, y1=new Date().getFullYear()+5, ys=[]; for(let i=y0;i<=y1;i++) ys.push(i);
    const col=(a,u)=>a.map(x=>`<div>${x}${u}</div>`).join("");
    $("dpBody").innerHTML=`<div class="dpwheel"><i class="dpband" aria-hidden="true"></i><div class="dpcol" id="dpY">${col(ys,"년")}</div><div class="dpcol" id="dpM">${col([1,2,3,4,5,6,7,8,9,10,11,12],"월")}</div></div>
      <button type="button" class="primary big" id="dpOk">확인</button>`;
    $("dpYm").innerHTML=`${y}년 ${m}월<svg viewBox="0 0 24 24" aria-hidden="true" class="up"><path d="M7 10l5 5 5-5"/></svg>`;
    $("dpFoot").hidden=true; $("dpPrev").style.visibility=$("dpNext").style.visibility="hidden";   // 바퀴에선 ‹ › 숨김
    $("dpY").scrollTop=(y-y0)*DP_ROW; $("dpM").scrollTop=(m-1)*DP_ROW;
    const pick=c=>Math.round(c.scrollTop/DP_ROW);
    $("dpOk").onclick=()=>{ y=y0+Math.min(ys.length-1,pick($("dpY"))); m=1+Math.min(11,pick($("dpM"))); draw() };
  };
  showOv(`<div class="ovcard sheet dpick" role="dialog" aria-label="날짜 고르기">
    <div class="dphead"><button type="button" class="iconbtn" id="dpPrev" aria-label="이전 달"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <button type="button" class="dpym" id="dpYm" aria-label="연·월 고르기"></button>
      <button type="button" class="iconbtn" id="dpNext" aria-label="다음 달"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
    <div id="dpBody"></div>
    <div class="dpfoot" id="dpFoot"><button type="button" class="ghost" id="dpToday">오늘</button><button type="button" class="ghost" id="ovClose">닫기</button></div></div>`);
  const step=k=>{ m+=k; if(m<1){m=12;y--} if(m>12){m=1;y++} draw() };
  $("dpPrev").onclick=()=>step(-1); $("dpNext").onclick=()=>step(1);
  $("dpYm").onclick=()=>{ if($("dpY")) draw(); else wheel() };
  const set=k=>{ el.value=k; el.dispatchEvent(new Event("input",{bubbles:true})); el.dispatchEvent(new Event("change",{bubbles:true})); closeOv() };
  $("dpBody").onclick=e=>{ const b=e.target.closest("[data-d]"); if(b) set(b.dataset.d) };
  $("dpToday").onclick=()=>set(today());
  draw();
}
// 값만 든 input 옆에 보이는 버튼을 붙이고, 코드가 .value 를 바꾸면 버튼 글자도 함께 바뀌게
document.querySelectorAll("input[data-datepick]").forEach(el=>{
  const b=document.createElement("button"); b.type="button"; b.className="datebtn"; el.after(b);
  const vd=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");
  Object.defineProperty(el,"value",{get(){return vd.get.call(el)},set(v){vd.set.call(el,v); b.textContent=dpLabel(v)}});
  b.textContent=dpLabel(el.value); b.onclick=()=>dpOpen(el);
});
