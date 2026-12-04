"use strict";
// CSV 내보내기 · 기본 코스 맞추기 · 기록 가져오기
/* ---------- CSV ---------- */
function csvCell(v){v=String(v??"");return /[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v}
$("exportBtn").onclick=()=>exportCsv($("moreMsg"));
function exportCsv(out){
  out.className="msg";
  const rs=doneRounds(); if(!rs.length){out.textContent="내보낼 라운드가 없습니다.";return}
  const head=["date","club","course","hole","par","strokes","vs_par","putts","gir","fairway","shape","ob","hazard","holes_played"];
  const lines=[head.join(",")];
  [...rs].reverse().forEach(r=>{ const np=holesOf(r);
    if(isTotal(r)){const c=scoreOf(r);lines.push([r.date,r.club,courseTxt(r,"/"),"total",c.par??"",r.total,c.rel??"","","","","","","",np].map(csvCell).join(","));return}
    const det=hasDetail(r);
    r.holes.forEach((h,i)=>{const pk=typeof h.par==="number", c=pk&&typeof h.putts==="number"?holeCalc(h):null;
    lines.push([r.date,r.club,i<9?r.front.course:r.back.course,i+1,pk?h.par:"",pk?h.par+h.d:"",h.d,h.putts??"",c?(c.gir?1:0):"",pk&&h.par<4?"":(h.fw||""),SHAPE_NAME[h.shape]||"",det?(h.ob||0):(h.ob??""),det?(h.hz||0):(h.hz??""),np].map(csvCell).join(","))})});
  try{
    const url=URL.createObjectURL(new Blob(["\ufeff"+lines.join("\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a"); a.href=url; a.download=`golf-scorebook-${today()}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),10000);
    out.textContent=`${rs.length}라운드를 CSV 파일로 내보냈습니다.`;
  }catch(e){out.textContent="파일을 만들지 못했습니다 ("+(e.message||"오류")+")."}
}

/* ---------- 기본 코스 다시 맞추기 ---------- */
$("seedCount").textContent=DEFAULT_COURSES.length;
$("appVer").textContent=APP_VERSION;
$("pastBtn").onclick=()=>openSetup("score",$("pastMsg"));
$("reseedBtn").onclick=async()=>{
  const msg=t=>$("reseedMsg").textContent=t;
  if(!confirm("기본 코스 목록으로 내 코스의 홀별 파·거리를 맞출까요?\n(직접 고친 파는 기본값으로 바뀌어요)")) return;
  if(!curUid||!ccol){msg("로그인한 뒤에 할 수 있습니다.");return}
  $("reseedBtn").disabled=true; msg("맞추는 중…");
  try{ const r=await seedCourses(curUid,true);
    msg(`완료: 새로 등록 ${r.added}개 · 파·거리 수정 ${r.fixed}개 · 변경 없음 ${r.same}개`); }
  catch(e){ msg(e&&e.code==="unavailable"?"인터넷에 연결된 상태에서 다시 눌러 주세요.":"맞추지 못했습니다 ("+(e.code||e.message||"오류")+")."); }
  $("reseedBtn").disabled=false;
};

/* ---------- 기록 가져오기 (JSON, golf-scorebook-import-v1) ---------- */
function importRound(x){
  if(!x||typeof x!=="object") return {error:"라운드 형식이 아님"};
  const num=v=>typeof v==="number"&&isFinite(v)?v:null;
  const date=String(x.date||""); if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return {error:"날짜(YYYY-MM-DD)가 없음"};
  const club=String(x.club||"").trim(); if(!club) return {error:`${date} 골프장 이름이 없음`};
  const total=num(x.total), par=num(x.par);
  const fc=x.front&&x.front.course?String(x.front.course):"", bc=x.back&&x.back.course?String(x.back.course):"";
  let holes=null;
  if(Array.isArray(x.holes)&&x.holes.length){
    if(x.holes.length!==9&&x.holes.length!==18) return {error:`${date} 홀 수가 ${x.holes.length}개 (9 또는 18이어야 함)`};
    holes=[];
    for(const h of x.holes){
      const d=num(h&&h.d); if(d===null) return {error:`${date} 홀의 d(파 대비 점수)가 없음`};
      const o={par:num(h.par),d,done:true};
      if(num(h.putts)!==null) o.putts=h.putts;
      if(["L","H","R"].includes(h.fw)) o.fw=h.fw;
      if(SHAPE_NAME[h.shape]) o.shape=h.shape;
      if(["L","C","R"].includes(h.start)) o.start=h.start;
      if(num(h.ob)!==null) o.ob=h.ob;
      if(num(h.hz)!==null) o.hz=h.hz;
      holes.push(o);
    }
  }
  const n=holes?holes.length:(x.holesPlayed===9?9:18);
  if(holes&&num(x.holesPlayed)!==null&&x.holesPlayed!==n) return {error:`${date} holesPlayed(${x.holesPlayed})와 홀 수(${n})가 다름`};
  const now=Date.now(), half=(name,hs,fb)=>({courseId:null,course:name||fb,pars:hs?hs.map(h=>h.par):[]});
  const body={date,club,holesPlayed:n,status:"done",imported:true,createdAt:now,updatedAt:now,
    front:half(fc,holes&&holes.slice(0,9),""), back:n===18?half(bc,holes&&holes.slice(9),""):null};
  if(typeof x.tee==="string"&&x.tee.trim()) body.tee=x.tee.trim();
  if(holes){
    const rel=holes.reduce((a,h)=>a+h.d,0), pk=holes.every(h=>h.par!==null);
    const p=pk?holes.reduce((a,h)=>a+h.par,0):par;
    const t=total!==null?total:(p!==null?p+rel:null);
    if(t===null) return {error:`${date} 총타(total)가 없음`};
    Object.assign(body,{holes,total:t,par:p});
    return {body,tot:t};
  }
  if(total===null) return {error:`${date} 총타(total)가 없음`};
  Object.assign(body,{type:"total",total,par});
  if(n===18&&num(x.out)!==null) body.out=x.out;
  if(n===18&&num(x.in)!==null) body.in=x.in;
  return {body,tot:total};
}
// 가져오는 라운드의 전반·후반 코스 중 홀별 파 9개가 모두 있는 코스만 골라냄 (front.pars 또는 holes[].par에서)
function importCourses(x,club){
  const out=[], okPar=v=>Number.isInteger(v)&&v>=3&&v<=6;
  [["front",0],["back",9]].forEach(([half,off])=>{
    const h=x&&x[half]; if(!h||typeof h!=="object") return;
    const name=String(h.course||"").trim(); if(!name) return;
    let pars=Array.isArray(h.pars)&&h.pars.length===9?h.pars:null;
    if(!pars&&Array.isArray(x.holes)&&x.holes.length>=off+9) pars=x.holes.slice(off,off+9).map(o=>o&&o.par);
    if(pars&&pars.every(okPar)) out.push({club,name,pars:[...pars]});
  });
  return out;
}
$("importBtn").onclick=()=>{$("importMsg").textContent="";$("importFile").click()};
$("importFile").onchange=async e=>{
  const f=e.target.files[0]; e.target.value=""; if(!f) return;
  const msg=t=>{$("importMsg").className="msg";$("importMsg").textContent=t};
  if(!rcol){msg("로그인한 뒤에 가져올 수 있습니다.");return}
  let data; try{data=JSON.parse(await f.text())}catch(err){msg("JSON 파일을 읽지 못했습니다. 파일 내용을 확인해 주세요.");return}
  const list=Array.isArray(data)?data:(data&&Array.isArray(data.rounds)?data.rounds:null);
  if(!list||(data.format&&data.format!=="golf-scorebook-import-v1")){msg("형식이 맞지 않습니다. {\"format\":\"golf-scorebook-import-v1\",\"rounds\":[…]} 형태의 파일이어야 합니다.");return}
  const key=(d,c,t)=>`${d}|${String(c).trim()}|${t}`;
  const seen=new Set(rounds.map(r=>key(r.date,r.club,scoreOf(r).tot)));
  // 이미 있는 코스(골프장+코스명)는 새로 만들지도, 덮어쓰지도 않음
  const ckey=(c,n)=>`${String(c).trim()}|${String(n).trim()}`;
  let haveC;
  try{ haveC=new Set((await getDocs(ccol.ref)).docs.map(d=>{const v=d.data();return ckey(v.club,v.name)})); }
  catch(err){ haveC=new Set(courses.map(c=>ckey(c.club,c.name))); }
  let added=0,dup=0,cAdded=0; const bad=[];
  for(const x of list){
    const res=importRound(x); if(res.error){bad.push(res.error);continue}
    for(const c of importCourses(x,res.body.club)){
      const ck=ckey(c.club,c.name); if(haveC.has(ck)) continue;
      haveC.add(ck); await ccol.add({club:c.club,name:c.name,pars:c.pars,createdAt:Date.now()}); cAdded++;
    }
    const k=key(res.body.date,res.body.club,res.tot); if(seen.has(k)){dup++;continue}
    seen.add(k); await rcol.add(res.body); added++;
  }
  msg(`라운드 ${added}개 추가, 코스 ${cAdded}개 추가`+(dup?` · 이미 있는 라운드 ${dup}개는 건너뜀`:"")+(bad.length?` · 읽지 못한 ${bad.length}개: ${bad.slice(0,3).join(" / ")}${bad.length>3?" …":""}`:""));
};
