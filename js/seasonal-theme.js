"use strict";
/* ---------- 4계절 자동 테마 (봄·여름·가을·겨울, 명절 제외) ----------
   지금 기기 시각의 달로 계절을 정한다: 3–5 봄 · 6–8 여름 · 9–11 가을 · 12–2 겨울.
   · 색(바탕·포인트·스크림)은 html[data-season] CSS(css/app.css 끝 블록)가 바꾼다
   · 사진은 images/season/ 의 계절 사진으로 바꾼다:
       시작 화면 #splash · 로그인 카드 .logincard · 홈 머리 #homeHead · 홈 '진행 중 라운드' 카드(hero 와 같은 사진)
       분석 #insightsHead · 배지 #badgesHead · 코스 #coursesHead
     (index.html 의 사진 자리는 src 없이 비워 둔다 — 옛 초록 사진이 먼저 번쩍이지 않게. 이 파일이 계절 사진을 붙인다)
   첫 페인트 전 html[data-season] 은 index.html <head> 스크립트가 먼저 넣고,
   이 파일(defer)이 사진·장식을 붙인다. 자정을 넘겨 앱으로 돌아오면 다시 적용한다.
   사진을 못 받으면(오프라인 첫 방문 등) 기존 사진으로 되돌린다. 저장 형식은 건드리지 않는다. */
(function(){
  const DIR = "images/season/";

  /* 날짜 → 계절 */
  function seasonFor(date){
    const d = date instanceof Date ? date : new Date(), m = d.getMonth() + 1;
    return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
  }

  /* 계절 사진 경로 (hero 는 홈 머리 + 홈 '진행 중 라운드' 카드 겸용) */
  const SRC = {
    splash:   s => DIR + "splash-" + s + ".jpg",
    hero:     s => DIR + "hero-" + s + ".jpg",
    insights: s => DIR + "insights-" + s + ".jpg",
    badges:   s => DIR + "badges-" + s + ".jpg",
    courses:  s => DIR + "courses-" + s + ".jpg"
  };
  const SLOTS = [
    ["#splash img", SRC.splash],
    [".logincard img", SRC.splash],
    ["#homeHead img", SRC.hero],
    ["#resumeBox .panel.live img", SRC.hero],
    ["#insightsHead img", SRC.insights],
    ["#badgesHead img", SRC.badges],
    ["#coursesHead img", SRC.courses]
  ];

  let cur = null;

  /* 사진 교체. 계절 사진을 못 받으면 처음 있던 사진으로 되돌리고, 그것도 안 되면 자리만 비운다 */
  function swapImg(img, src){
    if(!img) return;
    if(!img.dataset.seasOrig) img.dataset.seasOrig = img.getAttribute("src") || "";
    if(img.getAttribute("src") === src) return;
    const orig = img.dataset.seasOrig;
    img.onerror = function(){
      if(orig && img.getAttribute("src") !== orig) img.src = orig;
      else { img.onerror = null; img.style.visibility = "hidden"; }
    };
    img.src = src;
  }

  /* 계절 적용: html[data-season] + 사진 6곳 */
  function apply(date){
    const season = seasonFor(date);
    document.documentElement.dataset.season = season;
    if(window.ThemeColor) window.ThemeColor.sync(season);   // 상태 표시줄 theme-color 도 계절 --bg 와 맞춘다
    cur = { season };
    SLOTS.forEach(([sel, srcOf]) => swapImg(document.querySelector(sel), srcOf(season)));
    return cur;
  }

  /* 홈 머리 계절 사진과 색상 */ 
  function decorateHome(){
    const head = document.getElementById("homeHead"); if(!head) return;
    const c = cur && cur.season === seasonFor() ? cur : apply();
    swapImg(head.querySelector("img"), SRC.hero(c.season));
    swapImg(document.querySelector("#resumeBox .panel.live img"), SRC.hero(c.season));
    head.querySelectorAll(".season-wash").forEach(e => e.remove());
    const wash = document.createElement("span"); wash.className = "season-wash"; head.appendChild(wash);
  }

  /* 시작 화면: 계절 사진만 (v150부터 시즌 칩·인사 한 줄은 넣지 않는다) */
  function decorateSplash(el){
    const sp = el || document.getElementById("splash"); if(!sp) return;
    const c = cur && cur.season === seasonFor() ? cur : apply();
    swapImg(sp.querySelector("img"), SRC.splash(c.season));
  }

  /* 날짜가 바뀌었으면(자정을 넘겨 앱으로 돌아올 때 등) 다시 적용 */
  function refresh(){
    const s = seasonFor();
    if(cur && cur.season === s) return false;
    apply(); if(document.getElementById("splash")) decorateSplash(); decorateHome();
    return true;
  }

  /* 홈 '진행 중 라운드' 카드 사진 경로 (js/home.js 가 카드를 그릴 때 쓴다) */
  function heroSrc(date){ return SRC.hero(seasonFor(date)); }

  apply(); decorateSplash(); decorateHome();
  document.addEventListener("visibilitychange", function(){ if(document.visibilityState === "visible") refresh(); });
  window.addEventListener("pageshow", refresh);

  window.SeasonTheme = { apply, decorateHome, decorateSplash, refresh, seasonFor, heroSrc };
})();
