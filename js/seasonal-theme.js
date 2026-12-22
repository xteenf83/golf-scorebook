"use strict";
/* ---------- 4계절 자동 테마 (봄·여름·가을·겨울, 명절 제외) ----------
   지금 기기 시각의 달로 계절을 정한다: 3–5 봄 · 6–8 여름 · 9–11 가을 · 12–2 겨울.
   · 색(바탕·포인트·스크림)은 html[data-season] CSS(css/app.css 끝 블록)가 바꾼다
   · 사진은 images/season/ 의 계절 사진으로 바꾼다:
       시작 화면 #splash · 로그인 카드 .logincard · 홈 머리 #homeHead · 홈 '진행 중 라운드' 카드(hero 와 같은 사진)
       분석 #insightsHead · 배지 #badgesHead · 코스 #coursesHead
     (index.html 의 사진 자리는 src 없이 비워 둔다 — 옛 초록 사진이 먼저 번쩍이지 않게. 이 파일이 계절 사진을 붙인다)
   · 홈 머리 좌상단 시즌 배지(.season-chip) · 시작 화면 시즌 칩과 인사 한 줄(.sp-season/.sp-greet)
   첫 페인트 전 html[data-season] 은 index.html <head> 스크립트가 먼저 넣고,
   이 파일(defer)이 사진·장식을 붙인다. 자정을 넘겨 앱으로 돌아오면 다시 적용한다.
   사진을 못 받으면(오프라인 첫 방문 등) 기존 사진으로 되돌린다. 저장 형식은 건드리지 않는다. */
(function(){
  const DIR = "images/season/";

  const TEXT = {
    spring: { chip:"봄 · 벚꽃",   greet:"벚꽃 아래, 가벼운 오늘의 라운드" },
    summer: { chip:"여름 · 청량", greet:"초록이 짙은 날, 시원한 한 라운드" },
    autumn: { chip:"가을 · 단풍", greet:"단풍 든 필드, 깊어지는 한 라운드" },
    winter: { chip:"겨울 · 설경", greet:"눈 덮인 필드, 조용한 한 라운드" }
  };

  /* 배지에 쓰는 작은 선 아이콘 */
  const ICON = {
    spring:`<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="12" cy="6.4" r="3.3"/><circle cx="17.3" cy="10.3" r="3.3"/><circle cx="15.3" cy="16.6" r="3.3"/><circle cx="8.7" cy="16.6" r="3.3"/><circle cx="6.7" cy="10.3" r="3.3"/></g><circle cx="12" cy="12" r="2" fill="var(--brand)"/></svg>`,
    summer:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.6" fill="currentColor" stroke="none"/><path d="M12 2.6v2.5M12 18.9v2.5M2.6 12h2.5M18.9 12h2.5M5.4 5.4l1.8 1.8M16.8 16.8l1.8 1.8M18.6 5.4l-1.8 1.8M7.2 16.8l-1.8 1.8"/></svg>`,
    autumn:`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 L13.6 4.8 L16.8 3.4 L16.2 6.8 L20.6 6.6 L18.2 9.8 L21.4 12.6 L17.4 13.6 L18.6 17.6 L14 16 L12.9 20.8 L12 21.6 L11.1 20.8 L10 16 L5.4 17.6 L6.6 13.6 L2.6 12.6 L5.8 9.8 L3.4 6.6 L7.8 6.8 L7.2 3.4 L10.4 4.8 Z"/></svg>`,
    winter:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 2.4v19.2M3.7 7.2l16.6 9.6M20.3 7.2 3.7 16.8"/><path d="M12 6.7 9.7 4.8M12 6.7l2.3-1.9M12 17.3l-2.3 1.9M12 17.3l2.3 1.9"/></svg>`
  };

  /* 날짜 → 계절 */
  function seasonFor(date){
    const d = date instanceof Date ? date : new Date(), m = d.getMonth() + 1;
    return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
  }
  const texts = season => TEXT[season];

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
    cur = { season, texts: texts(season) };
    SLOTS.forEach(([sel, srcOf]) => swapImg(document.querySelector(sel), srcOf(season)));
    return cur;
  }

  /* 홈 머리: 시즌 기운 + 좌상단 시즌 배지 (다시 그려도 하나만 남는다) */
  function decorateHome(){
    const head = document.getElementById("homeHead"); if(!head) return;
    const c = cur && cur.season === seasonFor() ? cur : apply();
    swapImg(head.querySelector("img"), SRC.hero(c.season));
    swapImg(document.querySelector("#resumeBox .panel.live img"), SRC.hero(c.season));
    head.querySelectorAll(".season-wash,.season-chip").forEach(e => e.remove());
    const wash = document.createElement("span"); wash.className = "season-wash"; head.appendChild(wash);
    const chip = document.createElement("span"); chip.className = "season-chip";
    chip.innerHTML = ICON[c.season] + "<span>" + c.texts.chip + "</span>"; head.appendChild(chip);
  }

  /* 시작 화면: 계절 사진 + 시즌 칩 + 인사 한 줄 */
  function decorateSplash(el){
    const sp = el || document.getElementById("splash"); if(!sp) return;
    const c = cur && cur.season === seasonFor() ? cur : apply();
    swapImg(sp.querySelector("img"), SRC.splash(c.season));
    sp.querySelectorAll(".sp-season,.sp-greet").forEach(e => e.remove());
    const main = sp.querySelector(".sp-main"); if(!main) return;
    const chip = document.createElement("span"); chip.className = "sp-season";
    chip.innerHTML = ICON[c.season] + "<span>" + c.texts.chip + "</span>";
    main.insertBefore(chip, main.firstChild);
    const t = main.querySelector(".sp-t");
    if(t){ const g = document.createElement("div"); g.className = "sp-greet"; g.textContent = c.texts.greet; t.after(g); }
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

  window.SeasonTheme = { apply, decorateHome, decorateSplash, refresh, seasonFor, texts, ICON, heroSrc };
})();
