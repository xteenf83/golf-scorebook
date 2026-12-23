"use strict";
// 날씨 · 골프장 위치 찾기
/* ---------- 날씨 (Open-Meteo: 무료·키 없음, 16일 예보 + 과거 자료) ----------
   위치는 CLUB_LOC 좌표 (없는 골프장은 날씨 없음). 시간대: 티오프부터 5시간 — 라운드는 teeTime(새 라운드의 티 시각) →
   홀별 입력으로 시작한 시각(createdAt, 같은 날일 때) → 없으면 7시. 라운드에는 weather:{code,t0,t1,t,wind,rain} 한 번 받아 저장 */
const WX_ICON={sun:'<svg class="wxi" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  cloud:'<svg class="wxi" viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"/></svg>',
  rain:'<svg class="wxi" viewBox="0 0 24 24"><path d="M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 7a3.5 3.5 0 0 0 1 7zM9 17l-1 3M13 17l-1 3M17 17l-1 3"/></svg>',
  snow:'<svg class="wxi" viewBox="0 0 24 24"><path d="M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 7a3.5 3.5 0 0 0 1 7zM8 18h.01M12 20h.01M16 18h.01"/></svg>',
  wind:'<svg class="wxi" viewBox="0 0 24 24"><path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8"/></svg>',
  temp:'<svg class="wxi" viewBox="0 0 24 24"><path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z"/></svg>'};
function wxName(c){ return c<=0?"맑음":c===1?"대체로 맑음":c===2?"구름 조금":c===3?"흐림":c<=48?"안개":c<=57?"이슬비":c<=67?"비":c<=77?"눈":c<=82?"소나기":c<=86?"눈":"뇌우" }
function wxIcon(c){ return WX_ICON[c<=1?"sun":c<=48?"cloud":(c>=71&&c<=77)||c===85||c===86?"snow":"rain"] }
const clubXY=club=>{ const l=CLUB_LOC[club]; return l?[l[2],l[3]]:null };
const hm2h=t=>{ const [h,m]=String(t||"7:00").split(":").map(Number); return Math.min(23,Math.max(0,Math.round(h+(m||0)/60))) };
// 시간별 자료(hourly)에서 date의 h0시부터 5시간을 요약
function wxSummary(H,date,h0){
  const idx=[]; for(let h=h0;h<h0+5&&h<24;h++){ const i=H.time.indexOf(`${date}T${String(h).padStart(2,"0")}:00`); if(i>=0&&H.temperature_2m[i]!=null) idx.push(i) }
  if(!idx.length) return null;
  const v=k=>idx.map(i=>H[k]?H[k][i]:null).filter(x=>x!=null), avg=a=>a.reduce((x,y)=>x+y,0)/a.length, codes=v("weather_code");
  const rain=v("precipitation").reduce((x,y)=>x+y,0), wet=codes.filter(c=>c>=51).sort((a,b)=>b-a)[0];
  const cnt={}; codes.forEach(c=>cnt[c]=(cnt[c]||0)+1);
  const code=rain>=1&&wet!=null?wet:+Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]||a-b)[0];
  const T=v("temperature_2m"), W=v("wind_speed_10m"), P=v("precipitation_probability");
  return {code,t0:Math.round(T[0]),t1:Math.round(T[T.length-1]),t:Math.round(avg(T)*10)/10,wind:Math.round(Math.max(...W)),w0:Math.round(W[0]),w1:Math.round(W[W.length-1]),
    rain:Math.round(rain*10)/10,...(P.length?{pop:Math.max(...P)}:{})};
}
function wxLine(w,o={}){
  const wind=o.range&&Math.abs(w.w1-w.w0)>=2?`${w.w0}→${w.w1}m/s`:`${w.wind}m/s`;
  return [`${wxIcon(w.code)}<span>${wxName(w.code)} ${w.t0}°→${w.t1}°</span>`,`<span>바람 ${wind}</span>`,
    w.pop!=null&&!o.rain?`<span>비 ${w.pop}%</span>`:"", o.rain&&w.rain>=1?`<span>비 ${w.rain}mm</span>`:"", ...(o.extra||[])].filter(Boolean).join("<i>·</i>");
}
// 예보: 골프장마다 3시간 동안 기기에 저장
const wxMem={}, wxBusy={};
function wxCacheGet(club){ const m=wxMem[club]; if(m) return m; try{ const v=JSON.parse(localStorage.getItem("gsb.wx."+club)||"null"); if(v){wxMem[club]=v; return v} }catch(e){} return null }
async function wxForecast(club){
  const xy=clubXY(club); if(!xy) return null;
  const c=wxCacheGet(club); if(c&&Date.now()-c.at<3*3600e3) return c;
  if(wxBusy[club]) return c; wxBusy[club]=true;
  try{
    const u=`https://api.open-meteo.com/v1/forecast?latitude=${xy[0]}&longitude=${xy[1]}&hourly=temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m&daily=sunrise,sunset&wind_speed_unit=ms&timezone=Asia%2FSeoul&forecast_days=16`;
    const j=await (await fetch(u)).json(); if(!j.hourly) throw 0;
    const v={at:Date.now(),hourly:j.hourly,daily:j.daily}; wxMem[club]=v; try{localStorage.setItem("gsb.wx."+club,JSON.stringify(v))}catch(e){}
    return v;
  }catch(e){ return c }finally{ wxBusy[club]=false }
}
// 일정 카드 한 줄. 예보가 아직 없으면 받아 온 뒤 카드를 다시 그린다
function schedWx(x,now){
  if(!clubXY(x.club)) return "";
  const dd=dDays(x.date);
  if(dd>15){ const d=new Date(x.date+"T00:00"); d.setDate(d.getDate()-15); return `<div class="wx1 soft">날씨 예보는 경기 16일 전(${d.getMonth()+1}월 ${d.getDate()}일)부터 보여요</div>` }
  const f=wxCacheGet(x.club);
  if(!f||Date.now()-f.at>=3*3600e3) wxForecast(x.club).then(v=>{ if(v&&v!==f&&!$("scrHome").hidden){ renderSched(); const el=document.querySelector(".ginfo [data-weather]"); if(el&&el.dataset.weather===x.id) el.innerHTML=schedWx(x,now) } });
  const w=f&&wxSummary(f.hourly,x.date,hm2h(x.time)); if(!w) return "";
  const di=f.daily&&f.daily.time?f.daily.time.indexOf(x.date):-1, tm=t=>t?t.slice(11,16):"", tee=hm2h(x.time)*60;
  const mins=t=>{ const [h,m]=tm(t).split(":").map(Number); return h*60+m };
  const extra=[];
  if(di>=0){ const sr=f.daily.sunrise[di], ss=f.daily.sunset[di];
    if(!now&&sr&&tee-mins(sr)<60) extra.push(`<span>일출 ${tm(sr)}</span>`);
    if(now&&ss&&mins(ss)-(tee+300)<90) extra.push(`<span>일몰 ${tm(ss)}</span>`); }
  return `<div class="wx1">${wxLine(w,{range:now,extra})}</div>`;
}
// 끝난 라운드에 그날 날씨 채우기: 골프장마다 한 번에 (최근 80일은 예보 API의 지난 자료, 그 전은 과거 자료 API)
/* ---------- 좌표 없는 골프장 위치 자동 찾기 ----------
   CLUB_LOC에 없는 골프장(직접 입력한 이름 등)은
   1) 이름에서 띄어쓰기·CC/GC 등을 뺀 뒤 CLUB_LOC 이름과 같으면 그 좌표를 쓰고 (예: "휘닉스평창" = "휘닉스 평창")
   2) 아니면 Photon(OpenStreetMap)에서 골프장으로 검색해 첫 결과를 쓴다.
   찾은 값은 이 기기 localStorage(gsb.clubLoc)에만 저장 (저장 형식 변경 없음). 못 찾으면 7일 뒤 다시 시도.
   결과 형식은 CLUB_LOC와 같다: [시도(해외는 나라), 시군, 위도, 경도] */
const CLUB_LOC_BASE=new Set(Object.keys(CLUB_LOC));
const clubNorm=t=>String(t||"").toLowerCase().replace(/\(.*?\)/g,"").replace(/골프\s*클럽|컨트리\s*클럽|골프\s*리조트|골프장|리조트|c\.?\s*c\.?|g\.?\s*c\.?|golf|club|[\s·.\-_]/g,"");
const KR_STATE=s=>{ s=String(s||""); const t=[["충청북","충북"],["충청남","충남"],["전라북","전북"],["전북","전북"],["전라남","전남"],["경상북","경북"],["경상남","경남"],["제주","제주"]].find(([a])=>s.startsWith(a));
  return t?t[1]:Object.keys(KOREA_MAP.p).find(k=>s.startsWith(k))||null };
const CC_NAME={JP:"일본",CN:"중국",TW:"대만",TH:"태국",VN:"베트남",PH:"필리핀",MY:"말레이시아",ID:"인도네시아",KH:"캄보디아",LA:"라오스",MN:"몽골",US:"미국",GU:"괌",MP:"사이판",CA:"캐나다",AU:"호주",NZ:"뉴질랜드",GB:"영국",ES:"스페인",PT:"포르투갈",TR:"튀르키예",AE:"아랍에미리트"};
function clubLocStore(v){ try{ if(v===undefined) return JSON.parse(localStorage.getItem("gsb.clubLoc")||"{}")||{}; localStorage.setItem("gsb.clubLoc",JSON.stringify(v)) }catch(e){ return {} } }
// 저장해 둔 값을 바로 CLUB_LOC에 합친다 (지도·날씨가 처음부터 쓰도록)
(()=>{ const st=clubLocStore(); for(const [k,v] of Object.entries(st)) if(Array.isArray(v)&&!CLUB_LOC[k]) CLUB_LOC[k]=v })();
async function photonFind(club){
  const base=club.replace(/\(.*?\)/g,"").trim(), short=base.replace(/\s*(골프\s*클럽|컨트리\s*클럽|골프\s*리조트|골프장|C\.?C\.?|G\.?C\.?)\s*$/i,"").trim();
  const qs=[...new Set([base,short,short.replace(/\s+/g,""),short.split(/\s+/)[0]])].filter(q=>q.length>=2);
  for(const q of qs){
    const u=`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&osm_tag=leisure:golf_course&limit=1`;
    const r=await fetch(u); if(!r.ok) throw new Error("HTTP "+r.status);
    const f=((await r.json()).features||[])[0]; if(!f) continue;
    const pr=f.properties||{}, [lon,lat]=f.geometry.coordinates, area=String(pr.county||pr.city||pr.district||"").replace(/(시|군|구)$/,"");
    if(pr.countrycode==="KR"){ const s=KR_STATE(pr.state); if(s) return [s,area,+lat.toFixed(4),+lon.toFixed(4)] }
    else if(CC_NAME[pr.countrycode]) return [CC_NAME[pr.countrycode],String(pr.state||pr.city||area||""),+lat.toFixed(4),+lon.toFixed(4)];
  }
  return null;
}
let clubLocBusy=false;
async function fillClubLoc(){
  if(clubLocBusy) return fillWeather(); clubLocBusy=true;
  const st=clubLocStore(), now=Date.now(), byNorm={}; let changed=false;
  CLUB_LOC_BASE.forEach(k=>{ byNorm[clubNorm(k)]=k });
  const names=[...new Set([...rounds.map(r=>r.club),...lessons.map(l=>l.club),...courses.map(c=>c.club)].filter(Boolean).map(s=>String(s).trim()))];
  for(const c of names){
    if(CLUB_LOC[c]) continue;
    const same=byNorm[clubNorm(c)];
    if(same){ CLUB_LOC[c]=CLUB_LOC[same]; changed=true; continue }
    if(st[c]&&st[c].miss&&now-st[c].miss<7*864e5) continue;
    if(navigator.onLine===false) break;
    try{ const l=await photonFind(c); st[c]=l||{miss:now}; if(l){ CLUB_LOC[c]=l; changed=true } }
    catch(e){ break }   // 인터넷·서버 문제면 다음에 다시
  }
  clubLocStore(st); clubLocBusy=false;
  if(changed&&!$("scrCourses").hidden&&!clubSel) renderVisitMap();
  fillWeather();
}
let wxFilling=false;
const wxNeed=()=>{ const t=today(); return rounds.filter(r=>r.status==="done"&&!r.weather&&r.date&&r.date<=t&&clubXY(r.club)&&!(cur&&cur.id===r.id)) };
function wxErrSet(m){ try{ m?localStorage.setItem("gsb.wxErr",JSON.stringify({at:Date.now(),m:String(m).slice(0,120)})):localStorage.removeItem("gsb.wxErr") }catch(e){} }
function wxErrGet(){ try{ return JSON.parse(localStorage.getItem("gsb.wxErr")||"null") }catch(e){ return null } }
async function fillWeather(force){
  if(wxFilling||!rcol) return;
  const er=wxErrGet(); if(!force&&er&&Date.now()-er.at<30*60e3) return;   // 실패하면 30분 쉬었다가 다시
  const need=wxNeed();
  if(!need.length) return;
  wxFilling=true; let err=null; if(!$("scrStats").hidden) renderWxStats();
  const lim=new Date(); lim.setDate(lim.getDate()-80); const recent=lim.toISOString().slice(0,10), groups={};
  need.forEach(r=>{ const k=r.club+"|"+(r.date>=recent?"f":"a"); (groups[k]=groups[k]||[]).push(r) });
  for(const k of Object.keys(groups)){
    try{
      const rs=groups[k], [club,kind]=k.split("|"), xy=clubXY(club), ds=rs.map(r=>r.date).sort();
      const base=kind==="f"?"https://api.open-meteo.com/v1/forecast":"https://archive-api.open-meteo.com/v1/archive";
      const u=`${base}?latitude=${xy[0]}&longitude=${xy[1]}&start_date=${ds[0]}&end_date=${ds[ds.length-1]}&hourly=temperature_2m,precipitation,weather_code,wind_speed_10m&wind_speed_unit=ms&timezone=Asia%2FSeoul`;
      const res=await fetch(u), j=await res.json().catch(()=>({})); if(!j.hourly) throw new Error(`${club}: ${j.reason||"HTTP "+res.status}`);
      for(const r of rs){
        const st=r.createdAt&&!isTotal(r)&&!r.teeTime?new Date(r.createdAt):null, sameDay=st&&(()=>{const d=new Date(st);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)===r.date})();
        const h0=r.teeTime?hm2h(r.teeTime):sameDay&&st.getHours()>=5&&st.getHours()<=17?st.getHours():7;
        const w=wxSummary(j.hourly,r.date,h0); if(!w) continue;
        delete w.pop; delete w.w0; delete w.w1; r.weather=w; rcol.doc(r.id).update({weather:w});
      }
    }catch(e){ err=e.message||String(e) }   // 한 골프장이 실패해도 나머지는 계속
  }
  wxErrSet(err); wxFilling=false;
  if(!$("scrStats").hidden) renderWxStats();
}
// 분석: 날씨별 스코어 (전체 기록 기준 — 날씨가 붙은 18홀 라운드)
function renderWxStats(){
  const box=$("wxPanel"), rs=inRange(statRounds(),range).filter(r=>r.weather&&scoreOf(r).tot!=null);
  if(!rounds.some(r=>clubXY(r.club))){ box.hidden=true; return }
  box.hidden=false;
  const left=wxNeed().length, er=wxErrGet();
  const st=wxFilling?"그날 날씨를 받는 중이에요…":er?(isAdmin?`날씨를 받지 못했어요 (${esc(er.m)})`:`일부 라운드의 날씨를 아직 못 받았어요`):left?`날씨를 아직 못 받은 라운드 ${left}개`:"";
  const retry=left&&!wxFilling?`<button class="linkbtn acc" id="wxRetry" style="padding-left:0">다시 받기</button>`:"";
  if(rs.length<3){ box.innerHTML=`<h2>날씨별 스코어</h2><p class="note" style="margin:0">이 기간에 날씨가 붙은 18홀 라운드가 3개 이상이면 보여요 (지금 ${rs.length}개). 위치를 아는 골프장만 들어가요.</p>${st?`<p class="note" style="margin:8px 0 0">${st}</p>`:""}${retry}`;
    if($("wxRetry")) $("wxRetry").onclick=()=>{ wxErrSet(null); fillWeather(true); renderWxStats() }; return }
  const sc=r=>scoreOf(r).tot, all=avgOf(rs.map(sc));
  const G=[["기온"],["cold","추움","5° 이하",r=>r.weather.t<=5,"temp","추위에","추운 날"],["cool","쌀쌀","5–15°",r=>r.weather.t>5&&r.weather.t<15,"temp","쌀쌀한 날에","쌀쌀한 날"],
    ["nice","딱 좋음","15–25°",r=>r.weather.t>=15&&r.weather.t<25,"sun","좋은 날씨에"],["hot","더움","25° 이상",r=>r.weather.t>=25,"temp","더위에","더운 날"],
    ["바람 · 비"],["wind","바람 센 날","5m/s 이상",r=>r.weather.wind>=5,"wind","바람에","바람 센 날"],["rain","비 온 날","1mm 이상",r=>r.weather.rain>=1,"rain","비에","비 온 날"]];
  let html="", worst=null;
  G.forEach(g=>{
    if(g.length===1){ html+=`<div class="wsec">${g[0]}</div>`; return }
    const m=rs.filter(g[3]); if(!m.length) return;
    const a=avgOf(m.map(sc)), d=a-all, cls=d>0.5?"up":d<-0.5?"dn":"eq";
    if(m.length>=2&&g[0]!=="nice"&&(!worst||d>worst.d)) worst={d,g};
    html+=`<div class="wrow"><span class="ic">${WX_ICON[g[4]]}</span><div class="nm"><b>${g[1]}</b><small>${g[2]} · ${m.length}라운드</small></div><span class="av">${a.toFixed(1)}</span><span class="dl ${cls}">${d>0?"+":d<0?"−":"±"}${Math.abs(d).toFixed(1)}</span></div>`;
  });
  html=html.replace(/<div class="wsec">[^<]*<\/div>(?=<div class="wsec">|$)/g,"");
  const ins=worst&&worst.d>=1?`${worst.g[5]} 가장 약해요 — ${worst.g[6]} 평균 <b>+${worst.d.toFixed(1)}타</b>`:"날씨를 크게 타지 않아요 — 어느 날씨든 평균과 1타 안쪽";
  box.innerHTML=`<h2>날씨별 스코어 <small>내 평균 ${all.toFixed(1)} · ${rs.length}라운드</small></h2>${html}
    <p class="wins">${ins}</p>${st?`<p class="note" style="margin:6px 0 0">${st}</p>`:""}${retry}`;
  if($("wxRetry")) $("wxRetry").onclick=()=>{ wxErrSet(null); fillWeather(true); renderWxStats() };
}
