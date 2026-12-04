"use strict";
// 스코어카드 공유 · 예시 라운드
/* ---------- 스코어카드 이미지 공유 (1080×1920, 인스타 스토리) ---------- */
function rrect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function fitFont(g,txt,max,size,weight,fam){ let s=size; for(;;){ g.font=`${weight} ${s}px ${fam}`; if(s<=20||g.measureText(txt).width<=max) return s; s-=2 } }
// 시안(390×693)을 2.77배로: 사진 배경 + 아래 어둡게, 위 앱 이름·날짜, 아래 골프장·금색 총타·결과 띠·4칸
// 배경 사진: 내보낼 때마다 무작위 (처음 쓰는 사진은 오프라인이면 못 받으니 lush로)
const SHARE_PHOTOS=["lush","aerial-pond","aerial-bunkers","yellow-flag","golden-hour","seaside","evening-fairway","sunrise","pines"];
function loadImg(src){ return new Promise(res=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>res(null); i.src=src }) }
// bg: 사용자가 고른 사진(Image). 없으면 기본 사진 중 무작위
async function drawShare(r,bg){
  const W=1080,H=1920,k=W/390,cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d");
  const F='"Pretendard Variable",Pretendard,-apple-system,system-ui,sans-serif';
  // 화면에 아직 안 쓰인 굵기·글자도 미리 받아야 이미지 글씨가 기본 글꼴로 바뀌지 않는다
  try{ await Promise.all([800,700,600,500].map(w=>document.fonts.load(`${w} 40px ${F}`,r.club+courseTxt(r)+"스코어북 개인 최고 기록 전반 후반 퍼팅 페어웨이 고스트 승 패 동률 0123456789.+−·→타%"))); await document.fonts.ready }catch(e){}
  g.fillStyle="#1F3A22"; g.fillRect(0,0,W,H);
  const pick=SHARE_PHOTOS[Math.floor(Math.random()*SHARE_PHOTOS.length)];
  const img=bg||await loadImg(`images/share-card-${pick}.jpg`)||(pick!=="lush"?await loadImg("images/share-card-lush.jpg"):null);
  if(img){ const sc=Math.max(W/img.width,H/img.height), iw=img.width*sc, ih=img.height*sc; g.drawImage(img,(W-iw)/2,(H-ih)/2,iw,ih) }
  const gr=g.createLinearGradient(0,0,0,H); gr.addColorStop(0,"rgba(0,0,0,.35)"); gr.addColorStop(.24,"rgba(0,0,0,0)"); gr.addColorStop(.34,"rgba(0,0,0,0)"); gr.addColorStop(.68,"rgba(3,16,8,.86)"); gr.addColorStop(1,"rgba(3,16,8,.9)");
  g.fillStyle=gr; g.fillRect(0,0,W,H);
  const c=scoreOf(r), X=24*k, R=W-24*k, font=(w,px)=>`${w} ${px*k}px ${F}`;
  g.textBaseline="alphabetic"; g.fillStyle="#fff";
  // 위: 깃발 + 스코어북 · 날짜
  g.save(); g.translate(X,26*k); g.scale(18*k/24,18*k/24); g.strokeStyle="#fff"; g.lineWidth=2.4; g.lineJoin="round"; g.lineCap="round";
  g.beginPath(); g.moveTo(8,20.5); g.lineTo(8,3.6); g.lineTo(18,7.7); g.lineTo(8,11.8); g.stroke(); g.restore();
  g.font=font(700,14); g.textAlign="left"; g.fillText("스코어북",X+25*k,40*k);
  g.font=font(500,13); g.globalAlpha=.85; g.textAlign="right"; g.fillText(dotDate(r.date),R,39.5*k); g.globalAlpha=1; g.textAlign="left";
  // 아래 블록: 아래에서 위로 쌓는다
  const fb=isTotal(r)?[r.out,r.in]:(r.holes.length===18&&parKnown(r)?[0,9].map(a=>r.holes.slice(a,a+9).reduce((s,h)=>s+h.par+h.d,0)):[]);
  const det=!isTotal(r)&&hasDetail(r), kc=det?roundCalc(r):null;
  const cells=[fb.some(v=>v!=null)?["전반 · 후반",`${fb[0]??"–"} · ${fb[1]??"–"}`]:null, det?["퍼팅",String(kc.putts)]:null,
    det?["페어웨이",kc.fwN?Math.round(kc.fwH/kc.fwN*100)+"%":"–"]:null,
    !det&&c.par!=null?["파",String(c.par)]:null, is9(r)?["홀 수","9홀"]:null].filter(Boolean).slice(0,4);
  let y=H-26*k;
  if(cells.length){
    const cw=(R-X)/Math.max(3,cells.length); cells.forEach(([lab,v],i)=>{ g.globalAlpha=.7; g.font=font(500,11.5); g.fillText(lab,X+i*cw,y-17*k-2*k); g.globalAlpha=1; g.font=font(700,17); g.fillText(v,X+i*cw,y) });
    y-=17*k+11.5*k+2*k+12*k; g.fillStyle="rgba(255,255,255,.18)"; g.fillRect(X,y,R-X,1.2*k); g.fillStyle="#fff"; y-=14*k;
  }
  if(!isTotal(r)&&Array.isArray(r.holes)){
    // 홀 번호 / 파 / 파 대비 세 줄 (18홀은 9번과 10번 사이를 조금 띄운다)
    const n=r.holes.length, mid=n>9?5*k:0, colW=(R-X-mid)/n, rowH=17*k, rg=3*k, bw=Math.min(colW-2*k,26*k);
    const cx=i=>X+i*colW+(i>=9?mid:0)+colW/2, top=y-rowH*3-rg*2;
    g.textAlign="center";
    r.holes.forEach((h,i)=>{
      const d=+h.d||0, bg=d<0?"#5AA2FF":d===0?null:d===1?"#FFB37A":d===2?"#F2683C":"#E0353F", ry=top+2*(rowH+rg);
      g.globalAlpha=.55; g.font=font(500,10.5); g.fillText(String(i+1),cx(i),top+rowH*.72);
      g.globalAlpha=.85; g.font=font(600,11.5); g.fillText(h.par?String(h.par):"–",cx(i),top+rowH+rg+rowH*.72); g.globalAlpha=1;
      if(bg){ g.fillStyle=bg; rrect(g,cx(i)-bw/2,ry,bw,rowH,3*k); g.fill() }
      else{ g.strokeStyle="rgba(255,255,255,.35)"; g.lineWidth=k; rrect(g,cx(i)-bw/2+.5*k,ry+.5*k,bw-k,rowH-k,3*k); g.stroke() }
      g.fillStyle=d===1?"#3A1A05":"#fff"; g.font=font(700,11); g.fillText(d===0?"0":d>0?"+"+d:"−"+(-d),cx(i),ry+rowH*.72); g.fillStyle="#fff";
    });
    g.textAlign="left"; y=top-16*k;
  }
  // 금색 큰 총타 + 파 대비 + 개인 최고
  const pb=isScoreR(r)&&(()=>{const t=scoreRounds().map(x=>scoreOf(x).tot); return t.length&&c.tot===Math.min(...t)})();
  g.font=`800 ${96*k}px ${F}`; g.fillStyle="#F5C451"; const ts=String(c.tot??"–");
  try{ g.letterSpacing=`${-0.06*96*k}px` }catch(e){}
  g.fillText(ts,X-3*k,y); const tw=g.measureText(ts).width; try{ g.letterSpacing="0px" }catch(e){}
  g.fillStyle="#fff";
  if(c.rel!=null){ g.font=font(700,24); g.fillText(relTxt(c.rel),X+tw+12*k,y-(pb?24*k:6*k)) }
  if(pb){ g.font=font(700,13); g.fillStyle="#F5C451"; g.fillText("개인 최고 기록",X+tw+12*k,y-6*k); g.fillStyle="#fff" }
  y-=82*k+6*k;
  const sub=[r.club,[r.front&&r.front.course,r.back&&r.back.course].filter(Boolean).join(" → ")].filter(Boolean).join(" · ");
  g.globalAlpha=.85; fitFont(g,sub,R-X,15*k,600,F); g.fillText(sub,X,y); g.globalAlpha=1;
  return cv;
}
// 아이폰은 버튼을 누른 직후에만 공유 시트를 열어 주므로: 이미지를 먼저 만들어 보여 주고, '공유하기'를 누를 때 바로 공유
// '내 사진으로': 폰 사진을 골라 배경으로 다시 그린다. 사진은 이 화면에서만 쓰고 어디에도 저장·업로드하지 않는다
// (카드는 새로 그린 그림이라 원본 사진의 위치 정보 등도 남지 않음)
async function openShare(r,bg){
  showOv(`<div class="ovcard"><p style="margin:0">이미지를 만드는 중…</p></div>`);
  try{
    const cv=await drawShare(r,bg), blob=await new Promise(res=>cv.toBlob(res,"image/png"));
    const name=`golf-${r.date}.png`, file=new File([blob],name,{type:"image/png"}), url=URL.createObjectURL(blob);
    const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
    // 버튼은 모두 같은 모양의 아이콘 버튼: 공유 · 저장 · 내 사진 · 닫기
    const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    showOv(`<div class="ovcard"><img src="${url}" alt="스코어카드 이미지">
      <div class="shbar">${canShare?`<button type="button" class="shb" id="shGo" aria-label="공유">${ic('<path d="M12 3.5v11M8 7.2l4-3.7 4 3.7"/><path d="M7.5 10.5H6.8A2.3 2.3 0 0 0 4.5 12.8v5.4a2.3 2.3 0 0 0 2.3 2.3h10.4a2.3 2.3 0 0 0 2.3-2.3v-5.4a2.3 2.3 0 0 0-2.3-2.3h-.7"/>')}</button>`:""}
        <a class="shb" id="shSave" href="${url}" download="${name}" aria-label="저장">${ic('<path d="M12 4v11M7.5 10.8 12 15.2l4.5-4.4"/><path d="M5 17.5v1.2A1.8 1.8 0 0 0 6.8 20.5h10.4a1.8 1.8 0 0 0 1.8-1.8v-1.2"/>')}</a>
        <label class="shb" aria-label="내 사진 선택"><input type="file" accept="image/*" id="shPhoto" hidden>${ic('<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-5 3.5 3.5 2.5-2.5 4 4"/>')}</label>
        <button type="button" class="shb" id="ovClose" aria-label="닫기">${ic('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>')}</button></div></div>`);
    if(canShare) $("shGo").onclick=()=>navigator.share({files:[file]}).catch(()=>{});
    $("shPhoto").onchange=async e=>{ const f=e.target.files&&e.target.files[0]; if(!f) return;
      const u=URL.createObjectURL(f), im=await loadImg(u);
      if(!im){ URL.revokeObjectURL(u); showOv(`<div class="ovcard"><p style="margin:0">이 사진은 열 수 없어요. 다른 사진을 골라 주세요.</p><button class="ghost" id="ovClose">닫기</button></div>`); return }
      URL.revokeObjectURL(url); await openShare(r,im); URL.revokeObjectURL(u) };
  }catch(e){ showOv(`<div class="ovcard"><p style="margin:0">이미지를 만들지 못했습니다 (${esc(e.message||e)}).</p><button class="ghost" id="ovClose">닫기</button></div>`) }
}

/* ---------- 체험용 예시 라운드 (demo:true) ---------- */
$("demoAdd").onclick=async()=>{
  const msg=t=>$("demoMsg").textContent=t; if(!rcol){msg("로그인한 뒤에 할 수 있습니다.");return}
  const W=courses.find(c=>c.club==="서원힐스CC"&&c.name==="웨스트"), S=courses.find(c=>c.club==="서원힐스CC"&&c.name==="사우스");
  if(!W||!S){msg("서원힐스CC 웨스트·사우스 코스가 없습니다. 더보기 → 기본 코스 다시 맞추기를 먼저 눌러 주세요.");return}
  let seed=7; const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  const shapes=["straight","straight","draw","fade","slice","slice","hook","push","pull"];
  for(let k=0;k<3;k++){
    const pars=[...W.pars,...S.pars];
    const holes=pars.map((p,i)=>{ const ob=i===3&&k!==1?1:(rnd()<.06?1:0), fw=p<4?null:(i===1||i===10?(rnd()<.8?"L":"H"):rnd()<.25?"L":rnd()<.4?"R":"H");
      let d=Math.min(4,Math.max(-1,Math.round(rnd()*2.6-.5)+(ob?2:0)+(fw&&fw!=="H"?1:0)-(k===2?1:0)));
      const putts=Math.max(0,Math.min(p+d-1,rnd()<.15?3:rnd()<.2?1:2));
      return {par:p,d,putts,fw,shape:shapes[Math.floor(rnd()*shapes.length)],ob,hz:rnd()<.08?1:0,done:true} });
    const dt=new Date(Date.now()-(30-k*10)*864e5); dt.setMinutes(dt.getMinutes()-dt.getTimezoneOffset());
    await rcol.add({date:dt.toISOString().slice(0,10),club:"서원힐스CC",front:{courseId:W.id,course:W.name,pars:[...W.pars]},back:{courseId:S.id,course:S.name,pars:[...S.pars]},
      holes,holesPlayed:18,tee:DEFAULT_TEE,status:"done",demo:true,createdAt:Date.now()+k,updatedAt:Date.now()});
  }
  msg("예시 라운드 3개를 만들었습니다. 새 라운드에서 서원힐스CC 웨스트·사우스를 고르면 고스트와 홀 브리핑이 보여요.");
};
$("demoDel").onclick=async()=>{
  const msg=t=>$("demoMsg").textContent=t; if(!confirm("예시 라운드를 모두 지울까요?")) return; if(!rcol){msg("로그인한 뒤에 할 수 있습니다.");return}
  const ds=rounds.filter(r=>r.demo); for(const r of ds) await rcol.doc(r.id).delete();
  rounds=rounds.filter(r=>!r.demo); msg(ds.length?`예시 라운드 ${ds.length}개를 지웠습니다.`:"지울 예시 라운드가 없습니다.");
};
