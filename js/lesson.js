"use strict";
// 필드 레슨
/* ---------- 필드 레슨: 날짜·골프장·메모만 ----------
   라운드와 섞이지 않게 따로 저장(users/{uid}/lessons) → 스코어·통계·배지·고스트에는 전혀 들어가지 않는다.
   새 라운드 화면 맨 위 '라운드 | 필드 레슨'으로 고르고, 기록 목록에는 날짜순으로 함께 보인다. */
let lcol=null, lessons=[], lessonId=null, lessonFrom="Home", lessonTimer=null;
// 새 라운드 화면 맨 아래 '필드 레슨으로 시작' → 위에 고른 날짜·골프장·코스 그대로 레슨을 만들고 바로 메모 화면으로
// (날짜가 미래면 같은 자리가 '필드 레슨 일정으로 저장' ↔ '라운드 일정으로 저장')
$("kindLink").onclick=()=>{ $("setupMsg").textContent=""; addMate();
  if($("sDate").value>today()) return saveSched(schedKind==="lesson"?"round":"lesson");
  saveLesson() };
async function saveLesson(){
  const date=$("sDate").value, club=$("sClub").value.trim();
  if(!date||!club){$("setupMsg").textContent="날짜와 골프장을 입력해 주세요.";return false}
  if(!lcol){$("setupMsg").textContent="저장소에 연결되지 않았습니다. 로그인 상태를 확인해 주세요.";return false}
  const nine=setupHoles===9, nn=$("sNewCourse").value.trim();
  $("kindLink").disabled=true;
  try{
    // 코스: 등록된 코스면 그대로, '새 코스'는 이름을 적었을 때만 만든다 (라운드와 같은 {courseId,course} 모양)
    const co=async(sel,fb)=>{ if(sel!=="__new"){const c=courses.find(y=>y.id===sel);return c?{courseId:c.id,course:c.name}:null}
      if(!nn||!ccol) return null; const r=await resolveCourse(sel,club,fb,fb); return {courseId:r.courseId,course:r.course} };
    const front=await co($("sFront").value,nn), back=nine?null:await co($("sBack").value,$("sFront").value==="__new"?nn+" (후반)":nn);
    const body={date,club,holes:nine?9:18,front,back,memo:"",createdAt:Date.now(),updatedAt:Date.now()};
    const ref=await lcol.add(body); lessons=[...lessons.filter(y=>y.id!==ref.id),{id:ref.id,...body}];
    $("kindLink").disabled=false; openLesson(ref.id,"Home"); return true;
  }catch(e){$("setupMsg").textContent="저장하지 못했습니다: "+(e.message||e.code)}
  $("kindLink").disabled=false; return false;
}
// 진행 중 레슨 = 오늘 날짜 레슨 (가장 최근 것). 진행 중 라운드가 있으면 라운드가 먼저.
const liveLesson=()=>lessons.filter(x=>x.date===today()&&!x.endedAt).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0]||null;
// 쓰는 즉시 이 기기에도 임시 저장 → 앱이 꺼지거나 인터넷이 끊겨도 메모가 날아가지 않음 (클라우드에 반영되면 지움)
const LDRAFT="gsb.lessonDraft", LOPEN="gsb.lessonOpen";
function lDrafts(v){ try{ if(v===undefined) return JSON.parse(localStorage.getItem(LDRAFT)||"{}")||{}; localStorage.setItem(LDRAFT,JSON.stringify(v)) }catch(e){ return {} } }
const lessonText=x=>{ const d=lDrafts()[x.id]; return d!=null?d:(x.memo||"") };
function lessonSynced(){ const d=lDrafts(); let ch=false;
  for(const id of Object.keys(d)){ const x=lessons.find(y=>y.id===id); if(!x||(x.memo||"")===d[id].replace(/\s+$/,"")){ delete d[id]; ch=true } }
  if(ch) lDrafts(d) }
// 레슨 메모 화면: 날짜·골프장은 그대로 두고 메모만 고친다 (입력하면 잠시 뒤 자동 저장)
function openLesson(id,from="Home"){
  const x=lessons.find(y=>y.id===id); if(!x) return;
  lessonId=id; lessonFrom=from; show("Lesson");
  $("topBack").setAttribute("aria-label",from==="Rounds"?"전체 라운드로":from==="Courses"?"코스로":"홈으로");
  lessonHead(x); $("lDate").value=x.date;
  $("lMemo").value=lessonText(x); $("lSaved").textContent=""; $("lHeard").textContent="";
  try{ localStorage.setItem(LOPEN,JSON.stringify({id,from,at:Date.now()})) }catch(e){}
  if($("lMemo").value.replace(/\s+$/,"")!==(x.memo||"")) flushLesson();   // 지난번에 못 올라간 메모가 있으면 지금 올림
  $("lDel").textContent="이 레슨 삭제"; $("lDel").dataset.ask=""; $("lEnd").hidden=x!==liveLesson();
  growLessonMemo();
}
function lessonHead(x){ const [y,m,d]=x.date.split("-");
  $("topEyebrow").textContent=`필드 레슨 · ${y}.${m}.${d}`; $("topTitle").textContent=x.club }
// 레슨 날짜 고치기: 날짜 창을 닫으면 바로 저장 (비우면 원래 날짜로 되돌림)
onDatePick($("lDate"),()=>{ const x=lessons.find(y=>y.id===lessonId), v=$("lDate").value; if(!x) return;
  if(!v){ $("lDate").value=x.date; return } if(v===x.date) return;
  x.date=v; x.updatedAt=Date.now(); if(lcol) lcol.doc(x.id).update({date:v,updatedAt:x.updatedAt});
  lessonHead(x); $("lEnd").hidden=x!==liveLesson(); $("lSaved").textContent="날짜 저장됨" });
function growLessonMemo(){const t=$("lMemo"); t.style.height="auto"; t.style.height=t.scrollHeight+"px"}
function flushLesson(){
  clearTimeout(lessonTimer); lessonTimer=null;
  const x=lessons.find(y=>y.id===lessonId); if(!x) return;
  const memo=$("lMemo").value.replace(/\s+$/,"");
  if(memo===(x.memo||"")) return;
  x.memo=memo; x.updatedAt=Date.now();
  try{ localStorage.setItem(LOPEN,JSON.stringify({id:x.id,from:lessonFrom,at:Date.now()})) }catch(e){}
  if(lcol) lcol.doc(x.id).update({memo,updatedAt:x.updatedAt});
  $("lSaved").textContent="저장됨";
}
$("lMemo").addEventListener("input",()=>{ growLessonMemo(); $("lSaved").textContent="";
  if(lessonId){ const d=lDrafts(); d[lessonId]=$("lMemo").value; lDrafts(d) }
  clearTimeout(lessonTimer); lessonTimer=setTimeout(flushLesson,700) });
$("lMemo").addEventListener("blur",flushLesson);
const lessonBack=()=>backTo(lessonFrom);
function leaveLesson(){ flushLesson(); lessonId=null; try{ localStorage.removeItem(LOPEN) }catch(e){} lessonBack() }
// 레슨 마치기: 홈 '진행 중' 카드를 내리고 앱을 다시 열어도 이 화면으로 오지 않게. 메모는 나중에도 목록에서 더할 수 있음
$("lEnd").onclick=()=>{ const x=lessons.find(y=>y.id===lessonId); if(!x) return;
  flushLesson(); x.endedAt=Date.now(); if(lcol) lcol.doc(x.id).update({endedAt:x.endedAt});
  lessonId=null; try{ localStorage.removeItem(LOPEN) }catch(e){} show("Home"); renderHome() };
// 앱을 새로 열었을 때 레슨 메모 화면을 보던 중이었으면(12시간 안) 그 화면으로 바로 (라운드 autoResume과 같은 방식)
let lessonResumed=false;
function lessonAutoResume(){
  if(lessonResumed) return; lessonResumed=true;
  let o=null; try{ o=JSON.parse(localStorage.getItem(LOPEN)||"null") }catch(e){}
  if(o&&o.id&&Date.now()-(o.at||0)<12*3600e3&&!$("scrHome").hidden&&!playingRound()&&lessons.some(y=>y.id===o.id&&!y.endedAt)) openLesson(o.id,o.from==="Rounds"?"Home":o.from||"Home");
}
$("lDel").onclick=()=>{
  if($("lDel").dataset.ask!=="1"){ $("lDel").dataset.ask="1"; $("lDel").textContent="한 번 더 누르면 삭제돼요"; return }
  const id=lessonId; if(!id) return; clearTimeout(lessonTimer); lessonId=null;
  try{ localStorage.removeItem(LOPEN); const d=lDrafts(); delete d[id]; lDrafts(d) }catch(e){}
  lessons=lessons.filter(y=>y.id!==id); if(lcol) lcol.doc(id).delete(); lessonBack();
};
window.addEventListener("pagehide",flushLesson);
document.addEventListener("visibilitychange",()=>{ if(document.hidden) flushLesson() });
// 기록 목록의 레슨 한 줄: 골프장 이름 + 오른쪽 '필드 레슨'
function lessonHtml(x){
  return `<button class="lrow" data-lesson="${x.id}">${dateTile(x.date)}
      <span class="lmain"><b>${esc(x.club)}</b>${courseTxt(x,"·")?`<small>${esc(courseTxt(x,"·"))}</small>`:""}</span>
      <span class="lval"><small>필드 레슨</small></span>
      <span class="lend" aria-hidden="true"></span></button>`}
// 라운드 + 레슨을 날짜순(최근 먼저)으로 합친 목록
function withLessons(rs,ls){ const a=[...rs.map(r=>({r})),...ls.map(l=>({l}))];
  return a.sort((x,y)=>{const p=x.r||x.l, q=y.r||y.l; return q.date.localeCompare(p.date)||(q.createdAt||0)-(p.createdAt||0)}) }
