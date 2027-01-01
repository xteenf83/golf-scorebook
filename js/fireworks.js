"use strict";
/* ============================================================================
   기능 이름: 축제 불꽃놀이 — 꽃·색·크기를 무작위로 고르는 canvas 불꽃 모듈 (라이브러리 없음)
   버디 이하 축하(js/play.js)와 새해 1/1~1/3 자동 쇼(js/base.js 의 show("Home"))가 이 파일을 쓴다.
   - 라이브러리 없이 canvas 하나. 빛은 'lighter'(더하기)로 겹치고,
     궤적은 매 프레임 옅게 지워(destination-out) 남긴다.
   - 꽃 9종 (실제 일본 하나비·현대 항공 셸 이름과 구조를 따름):
       chrysanthemum 국화 · peony 모란 · kamuro 금관 버드나무 · strobe 스트로브
       crackle 크랙클 · crossette 크로셋 분열 · saturn 토성 이중 링
       palm 야자수 · colorchange 색변환 셸
   - 색 10종 (실제 불꽃 색 화학의 원소에서 따온 이름·배색):
       샴페인 골드(Ti/Mg) · 골드 · 루비 로즈(Sr) · 로즈 · 바이올렛 · 사파이어 블루(Cu)
       에메랄드 민트(Ba) · 피치 코랄 · 시안 아쿠아(Cu) · 펄 실버(Al)
     꽃마다 한 가지 색 + 안쪽 링/피스틸의 다른 색(이중 색) 조합을 무작위로 고른다.
   - 크기: small 0.55~0.7 · medium 0.85~1.05 · grand 1.2~1.45 (scale 1 = 반지름 ~100px @390)
   쓰는 법:
     const fw = Fireworks.create(canvas);
     fw.launch("chrysanthemum", x, y, 1);                       // 로켓이 솟았다가 터짐
     fw.launch("peony", x, y, 1.3, { rise: 0.8, color: "ruby", inner: "gold" });
     fw.launch("colorchange", x, y, 1, { color: "sapphire", to: "champagne" });
     fw.burst("saturn", x, y, 1);                               // 그 자리에서 바로 터짐
     fw.clear();                                                // 모두 지움
     Fireworks.reach(type, sc)  // 꽃이 퍼지는 대략의 반지름(px) — 화면 밖으로 잘리지 않게 자리 잡을 때
   로켓 상승은 참고 영상(2027-01-01 화면 녹화) 실측을 그대로 따른다:
     · 상승 시간 0.98~1.15초, 상승 거리 330~430px, 중력으로 등가속 감속(y=y0−h(2u−u²),
       꼭대기에서 속도 0). 영상 4발 실측: 0.985 / 1.060 / 1.105 / 1.150초(평균 1.075초).
     · 꼭대기 체류 0.012~0.035초(영상 0.008~0.023초) 뒤 곧바로 터진다.
     · 꼬리는 짧은 혜성 꼬리(속도×0.05~0.06초, 영상 실측 0.05~0.06초) — 아주 빨리 지워지는
       별도 로켓 레이어에 그려서 버스트 궤적(FADE 0.085)과 분리한다.
   그리는 층은 셋:
     · 버스트 레이어(느리게 지워지는 궤적): 궤적을 남기는 별(머리) + 구슬 + 섬광
     · 로켓 레이어(빠르게 지워지는 꼬리): 상승 로켓
     · 핀 레이어(매 프레임 직접 그려 궤적이 전혀 없는 점): 모란·링·스트로브·크랙클처럼
       '꼬리 없이 빛나는 점'이 특징인 꽃. 궤적 버퍼에 섞이지 않아 깜빡임이 선명하다.
   전체 입자(머리+구슬+핀) 상한 2,400 — 오래 켜 둬도 60fps를 지킨다.
   좌표·크기는 모두 CSS 픽셀. 캔버스 크기(clientWidth/Height)는 CSS 가 정하고
   이 모듈이 devicePixelRatio(최대 2)를 곱해 선명하게 그린다.
   ========================================================================== */
(function (global) {
  var TAU = Math.PI * 2;
  var FADE = 0.085;        // 버스트 레이어: 프레임마다 궤적을 지우는 정도
  var ROCKET_FADE = 0.72;  // 로켓 레이어: 짧은 혜성 꼬리용 — 훨씬 빨리 지운다
  var MAX_TOTAL = 2400;    // 전체 입자 상한 (머리 + 구슬 + 핀)
  var MAX_HEADS = 700;     // 궤적을 남기는 별 상한
  var MAX_BEADS = 1900;    // 반짝이는 구슬 상한
  var MAX_PINS = 800;      // 꼬리 없는 점(핀) 상한
  var RISE_MIN = 0.98, RISE_MAX = 1.15;    // 로켓 상승 시간(초) — 참고 영상 실측 0.985~1.150초
  var HOLD_MIN = 0.012, HOLD_MAX = 0.035;  // 꼭대기에서 머무는 시간(초) — 영상 실측 0.008~0.023초
  var RISE_H_MIN = 330, RISE_H_MAX = 430;  // 상승 거리(CSS px) — 영상 실측 320~477px

  /* 색: 코어(흰빛) · 중간(본색) · 바깥(깊은 빛) */
  var PAL = {
    champagne: { core: [255, 250, 234], mid: [255, 224, 150], outer: [255, 176, 72] },
    gold:      { core: [255, 247, 214], mid: [255, 193, 76],  outer: [255, 140, 28] },
    ruby:      { core: [255, 232, 238], mid: [255, 92, 116],  outer: [222, 24, 72] },
    rose:      { core: [255, 230, 242], mid: [255, 128, 182], outer: [236, 52, 150] },
    violet:    { core: [248, 236, 255], mid: [200, 128, 255], outer: [140, 64, 255] },
    sapphire:  { core: [228, 242, 255], mid: [92, 158, 255],  outer: [30, 96, 240] },
    emerald:   { core: [228, 255, 240], mid: [72, 238, 164],  outer: [10, 186, 120] },
    coral:     { core: [255, 240, 228], mid: [255, 156, 112], outer: [255, 96, 72] },
    aqua:      { core: [226, 252, 255], mid: [104, 232, 255], outer: [34, 168, 255] },
    silver:    { core: [255, 255, 255], mid: [232, 240, 255], outer: [170, 192, 226] }
  };
  Object.keys(PAL).forEach(function (k) {
    var p = PAL[k];
    p.rgb = { core: "rgb(" + p.core.join(",") + ")", mid: "rgb(" + p.mid.join(",") + ")", outer: "rgb(" + p.outer.join(",") + ")" };
  });

  /* 꽃 정의: 이름 · 퍼지는 반지름(reach, sc=1 기준 px) · 색 조합(variants)
     variants: {pal} 단색 · {pal, inner} 안쪽 링/피스틸 다른 색 · {pal, to} 색변환 · {pal, inner, core} 토성 링 */
  var SHELLS = {
    chrysanthemum: {
      name: "국화", reach: 100,
      variants: [
        { pal: "champagne" }, { pal: "gold" }, { pal: "ruby" }, { pal: "violet" }, { pal: "sapphire" },
        { pal: "emerald" }, { pal: "coral" }, { pal: "aqua" }, { pal: "silver" },
        { pal: "ruby", inner: "champagne" }, { pal: "sapphire", inner: "silver" },
        { pal: "emerald", inner: "coral" }, { pal: "violet", inner: "champagne" },
        { pal: "coral", inner: "violet" }, { pal: "champagne", inner: "ruby" }
      ]
    },
    peony: {
      name: "모란", reach: 98,
      variants: [
        { pal: "ruby" }, { pal: "rose" }, { pal: "violet" }, { pal: "sapphire" }, { pal: "emerald" },
        { pal: "coral" }, { pal: "aqua" }, { pal: "gold" }, { pal: "silver" }, { pal: "champagne" },
        { pal: "ruby", inner: "gold" }, { pal: "sapphire", inner: "silver" }, { pal: "violet", inner: "aqua" },
        { pal: "emerald", inner: "gold" }, { pal: "coral", inner: "silver" }, { pal: "violet", inner: "champagne" }
      ]
    },
    kamuro: {
      name: "버드나무", reach: 90,
      variants: [
        { pal: "champagne" }, { pal: "champagne" }, { pal: "gold" }, { pal: "gold" },
        { pal: "silver" }, { pal: "aqua" }, { pal: "rose" }
      ]
    },
    strobe: {
      name: "스트로브", reach: 94,
      variants: [
        { pal: "silver" }, { pal: "silver" }, { pal: "aqua" }, { pal: "violet" },
        { pal: "emerald" }, { pal: "champagne" }, { pal: "coral" }, { pal: "silver", inner: "aqua" }
      ]
    },
    crackle: {
      name: "크랙클", reach: 102,
      variants: [
        { pal: "champagne" }, { pal: "gold" }, { pal: "coral" }, { pal: "ruby" },
        { pal: "violet" }, { pal: "sapphire" }, { pal: "emerald" },
        { pal: "champagne", inner: "ruby" }, { pal: "gold", inner: "violet" }
      ]
    },
    crossette: {
      name: "크로셋", reach: 118,
      variants: [
        { pal: "champagne", inner: "ruby" }, { pal: "gold", inner: "aqua" }, { pal: "aqua" },
        { pal: "violet" }, { pal: "emerald" }, { pal: "coral" }, { pal: "ruby" }, { pal: "sapphire" }
      ]
    },
    saturn: {
      name: "토성 링", reach: 100,
      variants: [
        { pal: "sapphire", inner: "aqua", core: "silver" },
        { pal: "champagne", inner: "ruby", core: "gold" },
        { pal: "violet", inner: "aqua", core: "champagne" },
        { pal: "emerald", inner: "coral", core: "silver" },
        { pal: "ruby", inner: "gold", core: "silver" },
        { pal: "aqua", inner: "violet", core: "champagne" }
      ]
    },
    palm: {
      name: "야자수", reach: 120,
      variants: [
        { pal: "champagne" }, { pal: "champagne" }, { pal: "gold" }, { pal: "gold" },
        { pal: "silver" }, { pal: "emerald" }, { pal: "coral" }
      ]
    },
    colorchange: {
      name: "색변환", reach: 100,
      variants: [
        { pal: "sapphire", to: "champagne" }, { pal: "sapphire", to: "champagne" },
        { pal: "emerald", to: "ruby" }, { pal: "violet", to: "silver" },
        { pal: "aqua", to: "coral" }, { pal: "ruby", to: "gold" }, { pal: "coral", to: "violet" }
      ]
    }
  };
  var TYPE_ALIAS = {
    gold: ["chrysanthemum", { pal: "gold" }],
    purple: ["chrysanthemum", { pal: "violet" }],
    willow: ["kamuro", { pal: "aqua" }],
    cyan: ["kamuro", { pal: "aqua" }]
  };
  var CC_TO = { sapphire: "champagne", emerald: "ruby", violet: "silver", aqua: "coral", ruby: "gold", coral: "violet", rose: "silver", champagne: "ruby", gold: "sapphire", silver: "violet" };
  var TYPES = Object.keys(SHELLS);

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* 빛무리 스프라이트(미리 그려 두고 drawImage 로 찍는다 — 흰 코어 없이 색만 있어
     겹쳐 쌓여도 하얗게 타지 않는다) */
  function makeGlow(p) {
    var s = 64, c = document.createElement("canvas");
    c.width = c.height = s;
    var g = c.getContext("2d"), r = s / 2;
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, rgba(p.mid, 0.9));
    gr.addColorStop(0.22, rgba(p.mid, 0.5));
    gr.addColorStop(0.5, rgba(p.outer, 0.2));
    gr.addColorStop(1, rgba(p.outer, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    return c;
  }

  function create(canvas) {
    var ctx = canvas.getContext("2d");
    /* 궤적을 쌓는 두 겹(화면 밖 캔버스): 버스트는 느리게(FADE), 로켓 꼬리는 빨리(ROCKET_FADE) 지운다.
       보이는 캔버스는 매 프레임 두 겹과 핀 레이어를 합쳐 다시 그릴 뿐 스스로 쌓지 않는다. */
    var bl = document.createElement("canvas"), bctx = bl.getContext("2d");
    var rl = document.createElement("canvas"), rctx = rl.getContext("2d");
    var W = 0, H = 0, dpr = 1;
    var rockets = [], heads = [], beads = [], flashes = [], pins = [];
    var raf = 0, last = 0, stillTimer = 0;
    var painted = 0;   // 입자가 살아 있는 채로 실제로 그려진 프레임 수 (화면에 꽃이 그려졌는지 확인용)
    var mq = global.matchMedia ? global.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var glowSpr = {};
    Object.keys(PAL).forEach(function (k) { glowSpr[k] = makeGlow(PAL[k]); });

    function reduced() { return !!(mq && mq.matches); }
    function total() { return heads.length + beads.length + pins.length; }

    /* 캔버스 픽셀 크기를 CSS 크기 × DPR 로 맞춘다 (레티나 선명) — 세 캔버스 모두 같은 크기 */
    function syncSize() {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      dpr = Math.min(2, global.devicePixelRatio || 1);
      var pw = Math.round(r.width * dpr), ph = Math.round(r.height * dpr);
      if (pw === canvas.width && ph === canvas.height && W === r.width && H === r.height) return false;
      W = r.width; H = r.height;
      canvas.width = pw; canvas.height = ph;
      bl.width = pw; bl.height = ph;
      rl.width = pw; rl.height = ph;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }

    function reset() { rockets.length = 0; heads.length = 0; beads.length = 0; flashes.length = 0; pins.length = 0; }
    function clearLayers() {
      if (!W) return;
      [ctx, bctx, rctx].forEach(function (c) {
        c.globalCompositeOperation = "source-over";
        c.globalAlpha = 1;
        c.clearRect(0, 0, W, H);
      });
    }
    function addFlash(pal, x, y, r, life, a) {
      flashes.push({ pal: pal, x: x, y: y, r: r, age: 0, life: life || 0.26, a: a == null ? 0.4 : a });
    }
    function addPin(o) {
      if (pins.length >= MAX_PINS || total() >= MAX_TOTAL) return null;
      pins.push(o);
      return o;
    }
    function addBead(p, dx, dy, big, pal) {
      if (beads.length >= MAX_BEADS || total() >= MAX_TOTAL) return;
      beads.push({
        pal: pal || p.pal, x: p.x + rnd(-dx, dx), y: p.y + rnd(-dy, dy),
        vx: p.vx * 0.05 + rnd(-3, 3), vy: p.vy * 0.05 + rnd(-1, 3),
        age: 0, life: p.beadLife * rnd(0.8, 1.2), r: p.beadR * rnd(0.85, 1.2) * (big ? 1.9 : 1),
        tw: p.tw, twSpeed: rnd(10, 18), twDepth: p.drip ? 0.14 : (big ? 0.18 : 0.42)
      });
    }
    /* 줄기가 식을 때 튀는 작고 빠르게 반짝이는 파편 (글리터) */
    function addGlitter(p, pal) {
      if (beads.length >= MAX_BEADS || total() >= MAX_TOTAL) return;
      beads.push({
        pal: pal || p.pal, x: p.x + rnd(-1.2, 1.2), y: p.y + rnd(-1.2, 1.2),
        vx: p.vx * 0.28 + rnd(-16, 16), vy: p.vy * 0.28 + rnd(-16, 16),
        age: 0, life: rnd(0.34, 0.62), r: rnd(0.55, 1.0),
        tw: rnd(0, TAU), twSpeed: rnd(16, 28), twDepth: 0.55, dim: 0.9
      });
    }
    function headPal(p) { return (p.pal2 && p.age >= p.life * p.chg) ? p.pal2 : p.pal; }

    /* 크랙클: 별이 삶을 마치는 자리에서 아주 빠르게 깜빡이는 작은 흰금빛 불똥 뭉치가 톡톡 터진다 */
    function spawnCrackle(x, y, vx, vy, n, sc) {
      for (var j = 0; j < n; j++) {
        var a = rnd(0, TAU), sp = rnd(22, 78) * (0.8 + 0.25 * sc);
        addPin({
          kind: 2, pal: Math.random() < 0.55 ? "silver" : "champagne",
          x: x + rnd(-1.5, 1.5), y: y + rnd(-1.5, 1.5),
          vx: vx * 0.25 + Math.cos(a) * sp, vy: vy * 0.25 + Math.sin(a) * sp,
          drag: 3.8, grav: 30, age: 0, life: rnd(0.32, 0.6), r: rnd(1.2, 2.0),
          tw: rnd(0, TAU), spd: rnd(26, 46)
        });
      }
      addFlash("silver", x, y, 10 * (0.7 + 0.4 * sc), 0.13, 0.32);
    }

    /* 크로셋: 무겁게 날아간 혜성별이 잠깐 멈추듯 부풀다가 십자(4갈래)로 쪼개져 각각 작은 궤적을 그린다 */
    function spawnCross(p, pal) {
      var base = Math.atan2(p.vy, p.vx) + rnd(-0.3, 0.3);
      var sp = rnd(112, 168) * p.sc;
      addFlash(pal, p.x, p.y, 11 * (0.7 + 0.35 * p.sc), 0.16, 0.32);
      for (var j = 0; j < 4; j++) {
        if (heads.length >= MAX_HEADS || total() >= MAX_TOTAL) break;
        var a = base + j * Math.PI / 2;
        var life = rnd(0.42, 0.56);
        heads.push({
          sc: p.sc, pal: pal, pal2: null, chg: 0.5,
          x: p.x, y: p.y,
          vx: p.vx * 0.2 + Math.cos(a) * sp * rnd(0.85, 1.15),
          vy: p.vy * 0.2 + Math.sin(a) * sp * rnd(0.85, 1.15),
          drag: 5.0, grav: 20 * p.sc, age: 0, life: life, r: rnd(1.8, 2.5) * (0.9 + 0.1 * p.sc),
          gap: rnd(0, 0.068), beadEvery: 0.068 * rnd(0.88, 1.12), beadUntil: life * 0.55,
          beadLife: 0.85, beadR: 1.05 * rnd(0.85, 1.2), tw: rnd(0, TAU), drip: false,
          tip: true, a0: rnd(0.85, 1), glitter: 0, glitterAt: 0.6, glit: false,
          crackle: 0, split: false, splitAt: 0, splitDone: true
        });
      }
    }

    /* ---- 궤적을 남기는 별들의 공통 생성기 (국화·크랙클·색변환) ----
       별마다 궤적 버퍼에 선을 남기고, 줄기 위에 구슬(bead)을 떨굴 수 있다. */
    function addRadial(x, y, sc, R, k, grav, layers) {
      var dens = clamp(sc, 0.55, 1);
      for (var L = 0; L < layers.length; L++) {
        var ly = layers[L], n = ly.n, every = ly.shortEvery || 0;
        for (var i = 0; i < n; i++) {
          if (heads.length >= MAX_HEADS || total() >= MAX_TOTAL) return;
          var a = (i / n) * TAU + rnd(-0.035, 0.035) + (ly.rot || 0);
          var isShort = every > 0 && (i % every) === (every - 1);
          var len = isShort ? rnd(ly.lenMin * 0.64, ly.lenMin) : rnd(ly.lenMin, ly.lenMax);
          var v0 = R * k * len;
          var life = rnd(ly.lifeMin, ly.lifeMax);
          heads.push({
            sc: sc, pal: ly.pal, pal2: ly.pal2 || null,
            chg: ly.chgJ ? rnd(ly.chgJ[0], ly.chgJ[1]) : (ly.chg || 0.5),
            x: x, y: y, vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
            drag: k, grav: grav * rnd(0.92, 1.08),
            age: 0, life: life, r: rnd(ly.rMin, ly.rMax) * (0.88 + 0.16 * sc),
            gap: ly.beadEvery ? rnd(0, ly.beadEvery) : 1,
            beadEvery: (ly.beadEvery || 0.08) * rnd(0.88, 1.12) / dens,
            beadUntil: ly.beadEvery ? life * (ly.beadFrac || 0.66) : 0,
            beadLife: ly.beadLife || 1, beadR: (ly.beadR || 1) * rnd(0.85, 1.2),
            tw: rnd(0, TAU), drip: !!ly.drip, tip: !!ly.tip, a0: rnd(0.82, 1),
            glitter: ly.glitter || 0, glitterAt: rnd(0.5, 0.72), glit: false,
            crackle: ly.crackle || 0, split: false, splitAt: 0, splitDone: false
          });
        }
      }
    }

    /* 1) 국화: 중심에서 사방으로 뻗는 길고 또렷한 궤적 + 촘촘한 안쪽 링. inner 색이 있으면 가운데 링이 다른 색(이중) */
    function chrysanthemum(x, y, sc, v) {
      var R = 98 * sc, k = 4.0, grav = 16 * sc, inner = v.inner || null;
      addFlash(v.pal, x, y, R * 0.62, 0.26, 0.45);
      addFlash(v.pal, x, y, R * 0.24, 0.6, 0.3);
      addRadial(x, y, sc, R, k, grav, [
        { n: 54, lenMin: 0.84, lenMax: 1.0, shortEvery: 4, lifeMin: 0.66, lifeMax: 0.84, rMin: 1.9, rMax: 2.7,
          beadEvery: 0.082, beadFrac: 0.64, beadLife: 1.25, beadR: 1.25, tip: true, glitter: 2, pal: v.pal },
        { n: inner ? 24 : 20, lenMin: 0.44, lenMax: 0.6, shortEvery: 3, lifeMin: 0.54, lifeMax: 0.68, rMin: 1.7, rMax: 2.3,
          beadEvery: 0.07, beadFrac: 0.66, beadLife: 1.0, beadR: 1.05, tip: true, glitter: 1, pal: inner || v.pal, rot: 0.05 },
        { n: 14, lenMin: 0.2, lenMax: 0.32, shortEvery: 0, lifeMin: 0.4, lifeMax: 0.52, rMin: 1.5, rMax: 2.1,
          beadEvery: 0.06, beadFrac: 0.62, beadLife: 0.75, beadR: 0.9, tip: true, glitter: 1, pal: v.pal, rot: 0.1 }
      ]);
    }

    /* 2) 모란: 꼬리 없는 둥근 빛 점들이 만드는 매끈한 구. inner 색이 있으면 가운데 피스틸이 다른 색 */
    function peony(x, y, sc, v) {
      var R = 96 * sc, k = 4.6, grav = 20 * sc, L, i;
      addFlash(v.pal, x, y, R * 0.7, 0.28, 0.5);
      addFlash(v.pal, x, y, R * 0.3, 0.65, 0.36);
      var rings = [
        { n: 62, lenMin: 0.9, lenMax: 1.0, lifeMin: 0.8, lifeMax: 1.0, r0: 2.1, r1: 2.9, pal: v.pal },
        { n: 26, lenMin: 0.52, lenMax: 0.72, lifeMin: 0.72, lifeMax: 0.92, r0: 2.0, r1: 2.7, pal: v.pal },
        { n: v.inner ? 22 : 14, lenMin: 0.3, lenMax: 0.46, lifeMin: 0.64, lifeMax: 0.84, r0: 1.9, r1: 2.6, pal: v.inner || v.pal }
      ];
      for (L = 0; L < rings.length; L++) {
        var ly = rings[L];
        for (i = 0; i < ly.n; i++) {
          var a = (i / ly.n) * TAU + rnd(-0.04, 0.04) + L * 0.05;
          var v0 = R * k * rnd(ly.lenMin, ly.lenMax);
          addPin({
            kind: 0, pal: ly.pal, x: x, y: y, vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
            drag: k, grav: grav * rnd(0.9, 1.1), age: 0, life: rnd(ly.lifeMin, ly.lifeMax),
            r: rnd(ly.r0, ly.r1) * (0.85 + 0.15 * sc), tw: rnd(0, TAU), a0: rnd(0.82, 1)
          });
        }
      }
    }

    /* 3) 금관 버드나무: 두껍고 긴 금빛 줄기가 힘없이 크게 늘어져 떨어지며 불똥이 오래 남는다 */
    function kamuro(x, y, sc, v) {
      addFlash(v.pal, x, y, 24 * sc, 0.26, 0.42);
      addFlash(v.pal, x, y, 17 * sc, 0.58, 0.28);
      var layers = [
        { n: 58, lenMin: 0.6, lenMax: 1.0, lifeMin: 2.3, lifeMax: 3.1, rMin: 1.3, rMax: 1.95,
          vs: 84 * sc * 1.55, drag: 1.55, grav: 112 * sc, beadEvery: 0.098, beadFrac: 0.93, beadLife: 1.55, beadR: 1.5, drip: true, glitter: 2 },
        { n: 26, lenMin: 0.36, lenMax: 0.58, lifeMin: 1.4, lifeMax: 2.0, rMin: 1.1, rMax: 1.55,
          vs: 80 * sc * 1.7, drag: 1.7, grav: 118 * sc, beadEvery: 0.11, beadFrac: 0.88, beadLife: 1.15, beadR: 1.25, drip: true, glitter: 1 }
      ];
      for (var L = 0; L < layers.length; L++) {
        var ly = layers[L];
        for (var i = 0; i < ly.n; i++) {
          if (heads.length >= MAX_HEADS || total() >= MAX_TOTAL) return;
          var a = (i / ly.n) * TAU + rnd(-0.06, 0.06) + L * 0.07;
          var v0 = ly.vs * rnd(ly.lenMin, ly.lenMax);
          var life = rnd(ly.lifeMin, ly.lifeMax);
          heads.push({
            sc: sc, pal: v.pal, pal2: null, chg: 0.5,
            x: x, y: y, vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
            drag: ly.drag, grav: ly.grav * rnd(0.9, 1.12),
            age: 0, life: life, r: rnd(ly.rMin, ly.rMax) * (0.9 + 0.1 * sc),
            gap: rnd(0, ly.beadEvery), beadEvery: ly.beadEvery * rnd(0.88, 1.12), beadUntil: life * ly.beadFrac,
            beadLife: ly.beadLife, beadR: ly.beadR * rnd(0.85, 1.2), tw: rnd(0, TAU),
            drip: ly.drip, tip: false, a0: rnd(0.78, 1),
            glitter: ly.glitter, glitterAt: rnd(0.55, 0.78), glit: false,
            crackle: 0, split: false, splitAt: 0, splitDone: false
          });
        }
      }
    }

    /* 4) 스트로브: 처음엔 매끈한 빛 구로 피었다가, 이내 별들이 제각각 빠르게 깜빡인다(다이아몬드 섬광) */
    function strobe(x, y, sc, v) {
      var R = 92 * sc, k = 3.4, grav = 13 * sc, L, i;
      addFlash(v.pal, x, y, R * 0.6, 0.26, 0.42);
      addFlash(v.pal, x, y, R * 0.22, 0.6, 0.28);
      var rings = [
        { n: 56, lenMin: 0.86, lenMax: 1.0, lifeMin: 1.5, lifeMax: 2.15, r0: 1.9, r1: 2.6, pal: v.pal },
        { n: 22, lenMin: 0.5, lenMax: 0.7, lifeMin: 1.35, lifeMax: 1.95, r0: 1.8, r1: 2.4, pal: v.pal },
        { n: v.inner ? 18 : 10, lenMin: 0.3, lenMax: 0.46, lifeMin: 1.15, lifeMax: 1.65, r0: 1.7, r1: 2.3, pal: v.inner || v.pal }
      ];
      for (L = 0; L < rings.length; L++) {
        var ly = rings[L];
        for (i = 0; i < ly.n; i++) {
          var a = (i / ly.n) * TAU + rnd(-0.04, 0.04) + L * 0.06;
          var v0 = R * k * rnd(ly.lenMin, ly.lenMax);
          addPin({
            kind: 1, pal: ly.pal, x: x, y: y, vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
            drag: k, grav: grav * rnd(0.9, 1.1), age: 0, life: rnd(ly.lifeMin, ly.lifeMax),
            r: rnd(ly.r0, ly.r1) * (0.85 + 0.15 * sc), tw: rnd(0, TAU), rot: rnd(0, TAU),
            pre: rnd(0.22, 0.36), hz: rnd(5.2, 8.4) * TAU, a0: rnd(0.85, 1)
          });
        }
      }
    }

    /* 5) 크랙클: 평범하게 피었다가 별들이 삶을 마치는 순간 톡톡 터지는 작은 흰금빛 불똥 뭉치(드래곤 에그) */
    function crackle(x, y, sc, v) {
      var R = 98 * sc, k = 4.0, grav = 16 * sc, inner = v.inner || null;
      addFlash(v.pal, x, y, R * 0.62, 0.26, 0.45);
      addFlash(v.pal, x, y, R * 0.24, 0.6, 0.3);
      addRadial(x, y, sc, R, k, grav, [
        { n: 40, lenMin: 0.82, lenMax: 1.0, shortEvery: 4, lifeMin: 0.72, lifeMax: 0.92, rMin: 1.9, rMax: 2.7,
          beadEvery: 0.086, beadFrac: 0.66, beadLife: 1.15, beadR: 1.2, tip: false, crackle: 5, pal: v.pal },
        { n: inner ? 20 : 16, lenMin: 0.45, lenMax: 0.62, shortEvery: 3, lifeMin: 0.62, lifeMax: 0.8, rMin: 1.7, rMax: 2.3,
          beadEvery: 0.08, beadFrac: 0.62, beadLife: 1.0, beadR: 1.0, tip: false, crackle: 4, pal: inner || v.pal, rot: 0.05 },
        { n: 10, lenMin: 0.22, lenMax: 0.34, shortEvery: 0, lifeMin: 0.52, lifeMax: 0.66, rMin: 1.6, rMax: 2.2,
          beadEvery: 0.075, beadFrac: 0.6, beadLife: 0.8, beadR: 0.9, tip: false, crackle: 3, pal: v.pal, rot: 0.1 }
      ]);
    }

    /* 6) 크로셋 분열: 무거운 혜성별들이 사방으로 날아간 뒤 각각 십자(4갈래)로 쪼개져 작은 궤적을 그린다 */
    function crossette(x, y, sc, v) {
      var R = 92 * sc, k = 4.2, grav = 16 * sc, inner = v.inner || null;
      addFlash(v.pal, x, y, R * 0.5, 0.24, 0.4);
      var layers = [
        { n: 10, lenMin: 0.88, lenMax: 1.02, lifeMin: 0.86, lifeMax: 1.02, rMin: 2.6, rMax: 3.4,
          beadEvery: 0.048, beadFrac: 0.66, beadLife: 1.15, beadR: 1.5, pal: v.pal, rot: 0 },
        { n: 5, lenMin: 0.5, lenMax: 0.66, lifeMin: 0.7, lifeMax: 0.86, rMin: 2.3, rMax: 3.0,
          beadEvery: 0.052, beadFrac: 0.62, beadLife: 0.95, beadR: 1.25, pal: inner || v.pal, rot: 0.3 }
      ];
      for (var L = 0; L < layers.length; L++) {
        var ly = layers[L];
        for (var i = 0; i < ly.n; i++) {
          if (heads.length >= MAX_HEADS || total() >= MAX_TOTAL) return;
          var a = (i / ly.n) * TAU + rnd(-0.05, 0.05) + ly.rot;
          var v0 = R * k * rnd(ly.lenMin, ly.lenMax);
          var life = rnd(ly.lifeMin, ly.lifeMax);
          heads.push({
            sc: sc, pal: ly.pal, pal2: null, chg: 0.5,
            x: x, y: y, vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
            drag: k, grav: grav, age: 0, life: life, r: rnd(ly.rMin, ly.rMax) * (0.9 + 0.1 * sc),
            gap: rnd(0, ly.beadEvery), beadEvery: ly.beadEvery * rnd(0.85, 1.15), beadUntil: life * ly.beadFrac,
            beadLife: ly.beadLife, beadR: ly.beadR * rnd(0.9, 1.15), tw: rnd(0, TAU), drip: false,
            tip: false, a0: rnd(0.9, 1), glitter: 0, glitterAt: 0.6, glit: false,
            crackle: 0, split: true, splitAt: life * rnd(0.5, 0.58), splitDone: false
          });
        }
      }
    }

    /* 7) 토성 이중 링: 또렷한 바깥 원 링 + 기울어진 타원 링(토성의 고리) + 가운데 밝은 빛 구체 */
    function saturn(x, y, sc, v) {
      var R = 94 * sc, k = 4.0, i, a;
      addFlash(v.core || "silver", x, y, R * 0.34, 0.6, 0.34);
      addFlash(v.pal, x, y, R * 0.5, 0.22, 0.3);
      /* 바깥 원 링 — 화면과 나란한 정원 */
      for (i = 0; i < 46; i++) {
        a = (i / 46) * TAU + rnd(-0.02, 0.02);
        var v01 = R * k * 1.0 * rnd(0.97, 1.02);
        addPin({
          kind: 0, pal: v.pal, x: x, y: y, vx: Math.cos(a) * v01, vy: Math.sin(a) * v01,
          drag: k, grav: 4 * sc, age: 0, life: rnd(0.82, 0.98),
          r: rnd(1.9, 2.5) * (0.85 + 0.15 * sc), tw: rnd(0, TAU), a0: 1
        });
      }
      /* 기울어진 타원 링 — 초기 속도를 타원 위의 점으로 주면 같은 감쇠를 받아 모양이 그대로 커진다 */
      var th = rnd(-0.46, -0.26), cs = Math.cos(th), sn = Math.sin(th), tilt = 0.44, kk = 0.8;
      for (i = 0; i < 40; i++) {
        a = (i / 40) * TAU + rnd(-0.02, 0.02);
        var ex = Math.cos(a), ey = Math.sin(a) * tilt;
        var ux = ex * cs - ey * sn, uy = ex * sn + ey * cs;
        addPin({
          kind: 0, pal: v.inner || "aqua", x: x, y: y, vx: R * kk * k * ux, vy: R * kk * k * uy,
          drag: k, grav: 4 * sc, age: 0, life: rnd(0.8, 0.95),
          r: rnd(1.7, 2.3) * (0.85 + 0.15 * sc), tw: rnd(0, TAU), a0: 1
        });
      }
      /* 가운데 빛 구체 */
      var core = v.core || "silver";
      for (i = 0; i < 16; i++) {
        a = (i / 16) * TAU * 2 + rnd(-0.2, 0.2);
        var v03 = R * 0.3 * 4.6 * rnd(0.5, 1.0);
        addPin({
          kind: 0, pal: core, x: x, y: y, vx: Math.cos(a) * v03, vy: Math.sin(a) * v03,
          drag: 4.6, grav: 5 * sc, age: 0, life: rnd(0.6, 0.8),
          r: rnd(2.0, 2.7) * (0.85 + 0.15 * sc), tw: rnd(0, TAU), a0: rnd(0.9, 1)
        });
      }
    }

    /* 8) 야자수: 6~8개의 두꺼운 금빛 잎줄기가 위로 솟았다가 야자잎처럼 크게 휘어 내려온다 */
    function palm(x, y, sc, v) {
      var R = 94 * sc, k = 1.8, grav = 108 * sc;
      addFlash(v.pal, x, y, R * 0.46, 0.26, 0.44);
      addFlash(v.pal, x, y, R * 0.2, 0.55, 0.28);
      var n = Math.random() < 0.5 ? 7 : (Math.random() < 0.5 ? 6 : 8);
      for (var i = 0; i < n; i++) {
        if (heads.length >= MAX_HEADS || total() >= MAX_TOTAL) return;
        var a = -Math.PI * 0.93 + (i / (n - 1)) * Math.PI * 0.86 + rnd(-0.05, 0.05);
        var v0 = R * 3.3 * rnd(0.9, 1.06);
        var life = rnd(1.55, 2.0);
        heads.push({
          sc: sc, pal: v.pal, pal2: null, chg: 0.5,
          x: x, y: y, vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
          drag: k, grav: grav * rnd(0.92, 1.08), age: 0, life: life,
          r: rnd(2.9, 3.7) * (0.9 + 0.1 * sc),
          gap: rnd(0, 0.03), beadEvery: 0.03 * rnd(0.9, 1.1), beadUntil: life * 0.9,
          beadLife: 1.3, beadR: 1.85 * rnd(0.85, 1.2), tw: rnd(0, TAU), drip: true,
          tip: true, a0: 1, glitter: 4, glitterAt: rnd(0.42, 0.62), glit: false,
          crackle: 0, split: false, splitAt: 0, splitDone: false
        });
      }
    }

    /* 9) 색변환 셸: 별이 날아가다 중간에 색이 바뀐다 — 바깥 궤적은 첫 색, 안쪽 궤적과 끝 구슬은 바뀐 색 */
    function colorchange(x, y, sc, v) {
      var R = 98 * sc, k = 4.0, grav = 16 * sc, to = v.to || "champagne";
      addFlash(v.pal, x, y, R * 0.62, 0.26, 0.45);
      addFlash(v.pal, x, y, R * 0.24, 0.6, 0.3);
      addRadial(x, y, sc, R, k, grav, [
        { n: 50, lenMin: 0.84, lenMax: 1.0, shortEvery: 4, lifeMin: 0.92, lifeMax: 1.12, rMin: 1.9, rMax: 2.7,
          beadEvery: 0.082, beadFrac: 0.72, beadLife: 1.3, beadR: 1.25, tip: true, glitter: 2,
          pal: v.pal, pal2: to, chgJ: [0.38, 0.48] },
        { n: 22, lenMin: 0.44, lenMax: 0.6, shortEvery: 3, lifeMin: 0.78, lifeMax: 0.96, rMin: 1.7, rMax: 2.3,
          beadEvery: 0.072, beadFrac: 0.72, beadLife: 1.05, beadR: 1.05, tip: true, glitter: 1,
          pal: v.pal, pal2: to, chgJ: [0.38, 0.48], rot: 0.05 },
        { n: 14, lenMin: 0.2, lenMax: 0.32, shortEvery: 0, lifeMin: 0.56, lifeMax: 0.72, rMin: 1.5, rMax: 2.1,
          beadEvery: 0.062, beadFrac: 0.7, beadLife: 0.8, beadR: 0.9, tip: true, glitter: 1,
          pal: to, rot: 0.1 }
      ]);
    }

    function explode(key, x, y, sc, v) {
      if (key === "peony") peony(x, y, sc, v);
      else if (key === "kamuro") kamuro(x, y, sc, v);
      else if (key === "strobe") strobe(x, y, sc, v);
      else if (key === "crackle") crackle(x, y, sc, v);
      else if (key === "crossette") crossette(x, y, sc, v);
      else if (key === "saturn") saturn(x, y, sc, v);
      else if (key === "palm") palm(x, y, sc, v);
      else if (key === "colorchange") colorchange(x, y, sc, v);
      else chrysanthemum(x, y, sc, v);
    }

    /* 한 스텝: 로켓 상승(중력 감속·꼭대기 체류) + 물리(속도 감쇠·중력) + 구슬 떨굼 + 분열/크랙클 */
    function step(dt) {
      var i, j, p, f, pk;
      for (i = rockets.length - 1; i >= 0; i--) {
        p = rockets[i];
        p.t += dt;
        // 상승: 중력으로 점점 느려진다 — y(t)=y0−h(2u−u²), 꼭대기(u=1)에서 속도 0 (영상 실측 곡선)
        var u = Math.min(1, p.t / p.rise), e = u * (2 - u);
        p.x = p.x0 + (p.x1 - p.x0) * e;
        p.y = p.y0 + (p.y1 - p.y0) * e;
        var rem = p.t < p.rise ? 1 - u : 0;
        p.vx = (p.x1 - p.x0) * 2 * rem / p.rise;
        p.vy = (p.y1 - p.y0) * 2 * rem / p.rise;
        p.speed = p.v0 * rem;
        // 꼭대기 체류(짧게, 0.012~0.035초) 뒤 터진다
        if (p.t >= p.rise + p.hold) { rockets.splice(i, 1); explode(p.key, p.x1, p.y1, p.sc, p.v); }
      }
      for (i = heads.length - 1; i >= 0; i--) {
        p = heads[i];
        p.age += dt;
        f = Math.exp(-p.drag * dt);
        p.vx *= f; p.vy = p.vy * f + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        // 크로셋: 정해진 순간에 십자로 쪼개지고 부모 혜성은 사라진다
        if (p.split && !p.splitDone && p.age >= p.splitAt) {
          p.splitDone = true;
          spawnCross(p, p.pal);
          heads.splice(i, 1);
          continue;
        }
        pk = headPal(p);
        p.gap -= dt;
        if (p.gap <= 0 && p.age <= p.beadUntil) { p.gap = p.beadEvery; addBead(p, 1.1, 1.1, false, pk); }
        if (p.glitter && !p.glit && p.age >= p.life * p.glitterAt) {
          p.glit = true;
          for (j = 0; j < p.glitter; j++) addGlitter(p, pk);
        }
        if (p.age >= p.life) {
          if (p.crackle) spawnCrackle(p.x, p.y, p.vx, p.vy, p.crackle, p.sc);   // 별이 삶을 마치는 자리에서 톡톡
          if (p.tip) addBead(p, 0, 0, true, pk);                                  // 줄기 끝의 큰 구슬
          heads.splice(i, 1);
        }
      }
      for (i = pins.length - 1; i >= 0; i--) {
        p = pins[i];
        p.age += dt;
        f = Math.exp(-p.drag * dt);
        p.vx *= f; p.vy = p.vy * f + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.age >= p.life) pins.splice(i, 1);
      }
      for (i = beads.length - 1; i >= 0; i--) {
        p = beads[i];
        p.age += dt;
        p.vy += 26 * dt; p.vx *= 0.985;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.age >= p.life) beads.splice(i, 1);
      }
      for (i = flashes.length - 1; i >= 0; i--) {
        p = flashes[i]; p.age += dt;
        if (p.age >= p.life) flashes.splice(i, 1);
      }
    }

    /* 버스트 레이어: 이번 프레임의 입자들을 'lighter'로 겹쳐 그린다.
       궤적 버퍼에 여러 프레임 머무는 구슬은 알파를 아주 작게 줘서 일정 밝기로 '익게' 한다 */
    function paintBursts(c) {
      var i, p, a, hf, u, env, tw, pk;
      c.globalCompositeOperation = "lighter";

      // 터지는 순간의 번쩍 · 코어 빛무리
      for (i = 0; i < flashes.length; i++) {
        p = flashes[i];
        var ft = p.age / p.life, fe = 1 - Math.pow(1 - ft, 2);
        var fs = (p.r * 0.55 + p.r * 1.45 * fe) * 2;
        c.globalAlpha = Math.max(0, (1 - ft) * p.a);
        c.drawImage(glowSpr[p.pal], p.x - fs / 2, p.y - fs / 2, fs, fs);
      }
      // 빛줄기 머리 — 가는 점이 지나가며 궤적 버퍼에 가는 선을 남긴다 (색변환 셸은 중간에 색이 바뀐다)
      for (i = 0; i < heads.length; i++) {
        p = heads[i];
        pk = headPal(p);
        hf = p.age < p.life * 0.62 ? 1 : 1 - (p.age - p.life * 0.62) / (p.life * 0.38);
        hf = Math.max(0, hf) * p.a0;
        var hg = p.r * 1.9;
        c.globalAlpha = Math.min(1, hf * 0.2);
        c.drawImage(glowSpr[pk], p.x - hg, p.y - hg, hg * 2, hg * 2);
        c.globalAlpha = Math.min(1, hf * 0.9);
        c.fillStyle = PAL[pk].rgb.mid;
        c.beginPath(); c.arc(p.x, p.y, p.r * 0.5, 0, TAU); c.fill();
        c.globalAlpha = Math.min(1, hf * 0.75);
        c.fillStyle = PAL[pk].rgb.core;
        c.beginPath(); c.arc(p.x, p.y, p.r * 0.24, 0, TAU); c.fill();
      }
      // 반짝이는 구슬 (제자리에 머물며 익는다 — 알파를 작게)
      for (i = 0; i < beads.length; i++) {
        p = beads[i];
        u = p.age / p.life;
        env = u < 0.14 ? u / 0.14 : 1 - (u - 0.14) / 0.86;
        tw = p.twDepth ? (1 - p.twDepth) + p.twDepth * (0.5 + 0.5 * Math.sin(p.tw + p.age * p.twSpeed)) : 1;
        a = env * tw * (p.dim || 1);
        if (a <= 0.02) continue;
        var bg = p.r * 4;
        c.globalAlpha = Math.min(1, a * 0.026);
        c.drawImage(glowSpr[p.pal], p.x - bg, p.y - bg, bg * 2, bg * 2);
        c.globalAlpha = Math.min(1, a * 0.1);
        c.fillStyle = PAL[p.pal].rgb.mid;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
        c.globalAlpha = Math.min(1, a * 0.1);
        c.fillStyle = PAL[p.pal].rgb.core;
        c.beginPath(); c.arc(p.x, p.y, p.r * 0.5, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }

    /* 핀 레이어: 궤적 없이 매 프레임 직접 그리는 빛 점 (모란·링·스트로브·크랙클) */
    function paintPins(c) {
      if (!pins.length) return;
      c.globalCompositeOperation = "lighter";
      for (var i = 0; i < pins.length; i++) {
        var p = pins[i], u = p.age / p.life, env, a, pal = PAL[p.pal];
        if (p.kind === 0) {         // 모란·토성 링·코어: 꼬리 없는 둥근 빛 점
          env = u < 0.05 ? u / 0.05 : (u < 0.6 ? 1 : Math.pow(Math.max(0, 1 - (u - 0.6) / 0.4), 1.5));
          a = env * (0.88 + 0.12 * Math.sin(p.tw + p.age * 14)) * (p.a0 || 1);
          if (a <= 0.02) continue;
          var g = p.r * 5.2;
          c.globalAlpha = Math.min(1, a * 0.5);
          c.drawImage(glowSpr[p.pal], p.x - g, p.y - g, g * 2, g * 2);
          c.globalAlpha = Math.min(1, a * 0.95);
          c.fillStyle = pal.rgb.mid;
          c.beginPath(); c.arc(p.x, p.y, p.r * 0.72, 0, TAU); c.fill();
          c.globalAlpha = Math.min(1, a);
          c.fillStyle = pal.rgb.core;
          c.beginPath(); c.arc(p.x, p.y, p.r * 0.34, 0, TAU); c.fill();
        } else if (p.kind === 1) {  // 스트로브: 고르게 빛나다가 이내 별마다 제 박자로 깜빡인다
          env = (u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28)) * Math.min(1, u / 0.03);
          if (p.age < p.pre) {
            a = 0.72 * env;
            var g1 = p.r * 4.6;
            c.globalAlpha = Math.min(1, a * 0.5); c.drawImage(glowSpr[p.pal], p.x - g1, p.y - g1, g1 * 2, g1 * 2);
            c.globalAlpha = Math.min(1, a); c.fillStyle = pal.rgb.mid;
            c.beginPath(); c.arc(p.x, p.y, p.r * 0.7, 0, TAU); c.fill();
            c.globalAlpha = Math.min(1, a); c.fillStyle = pal.rgb.core;
            c.beginPath(); c.arc(p.x, p.y, p.r * 0.32, 0, TAU); c.fill();
          } else {
            var s = Math.sin(p.tw + (p.age - p.pre) * p.hz);
            var b = (s > 0 ? Math.pow(s, 3) : 0) * env;     // 한 주기의 약 1/3만 켜짐 — 어두운 사이를 두고 번쩍
            if (b < 0.04) continue;
            var g2 = p.r * 5.5;
            c.globalAlpha = Math.min(1, b * 0.62); c.drawImage(glowSpr[p.pal], p.x - g2, p.y - g2, g2 * 2, g2 * 2);
            c.globalAlpha = Math.min(1, b); c.fillStyle = pal.rgb.mid;
            c.beginPath(); c.arc(p.x, p.y, p.r * 0.8, 0, TAU); c.fill();
            c.globalAlpha = Math.min(1, b); c.fillStyle = pal.rgb.core;
            c.beginPath(); c.arc(p.x, p.y, p.r * 0.42, 0, TAU); c.fill();
            if (b > 0.22) {  // 다이아몬드처럼 번쩍이는 십자 광채 (별마다 방향이 조금씩 다르다)
              var L = p.r * (2.6 + 2.2 * b), cr = Math.cos(p.rot || 0), sr = Math.sin(p.rot || 0);
              c.globalAlpha = Math.min(1, b * 0.8);
              c.strokeStyle = pal.rgb.core; c.lineWidth = 1; c.lineCap = "round";
              c.beginPath();
              c.moveTo(p.x - cr * L, p.y - sr * L); c.lineTo(p.x + cr * L, p.y + sr * L);
              c.moveTo(p.x + sr * L, p.y - cr * L); c.lineTo(p.x - sr * L, p.y + cr * L); c.stroke();
            }
          }
        } else {                     // 크랙클: 아주 빠르게 튀는 작은 흰금빛 불똥
          env = Math.pow(Math.max(0, 1 - u), 0.7) * Math.min(1, u / 0.04);
          var s2 = Math.sin(p.tw + p.age * p.spd);
          var b2 = Math.pow(Math.abs(s2), 2.6) * env;
          if (b2 < 0.05) continue;
          var g3 = p.r * 4.2;
          c.globalAlpha = Math.min(1, b2 * 0.6); c.drawImage(glowSpr[p.pal], p.x - g3, p.y - g3, g3 * 2, g3 * 2);
          c.globalAlpha = Math.min(1, b2); c.fillStyle = pal.rgb.mid;
          c.beginPath(); c.arc(p.x, p.y, p.r * 0.7, 0, TAU); c.fill();
          c.globalAlpha = Math.min(1, b2); c.fillStyle = pal.rgb.core;
          c.beginPath(); c.arc(p.x, p.y, p.r * 0.4, 0, TAU); c.fill();
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }

    /* 로켓 레이어: 밝은 점 + 짧은 혜성 꼬리(지금 속도에 비례한 길이).
       이 레이어는 ROCKET_FADE 로 아주 빨리 지워져 꼬리가 길게 남지 않는다 (영상 꼬리 0.05~0.06초) */
    function paintRockets(c) {
      var i, p;
      c.globalCompositeOperation = "lighter";
      for (i = 0; i < rockets.length; i++) {
        p = rockets[i];
        var pal = PAL[p.pal];
        var k = Math.min(1, p.speed / 600);       // 출발 때 1 → 꼭대기에서 0
        if (p.speed > 6) {
          var sp = p.speed, ux = p.vx / sp, uy = p.vy / sp;
          var len = clamp(sp * 0.045, 3, 36);
          var g = c.createLinearGradient(p.x, p.y, p.x - ux * len, p.y - uy * len);
          g.addColorStop(0, rgba(pal.core, 0.95));
          g.addColorStop(0.25, rgba(pal.mid, 0.6));
          g.addColorStop(0.65, rgba(pal.outer, 0.2));
          g.addColorStop(1, rgba(pal.outer, 0));
          c.globalAlpha = 1;
          c.strokeStyle = g;
          c.lineWidth = 1.6;
          c.lineCap = "round";
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - ux * len, p.y - uy * len); c.stroke();
        }
        c.globalAlpha = 0.2 + 0.16 * k;            // 옅은 빛무리
        c.drawImage(glowSpr[p.pal], p.x - 7.5, p.y - 7.5, 15, 15);
        c.globalAlpha = 0.88 + 0.12 * k;           // 밝은 코어
        c.fillStyle = pal.rgb.core;
        c.beginPath(); c.arc(p.x, p.y, 1.2 + 0.25 * k, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }

    function draw() {
      // 버스트 레이어: 이전 프레임을 옅게 지워 궤적을 남긴다
      bctx.globalCompositeOperation = "destination-out";
      bctx.fillStyle = "rgba(0,0,0," + FADE + ")";
      bctx.fillRect(0, 0, W, H);
      paintBursts(bctx);
      // 로켓 레이어: 짧은 꼬리만 남도록 훨씬 빨리 지운다
      rctx.globalCompositeOperation = "destination-out";
      rctx.fillStyle = "rgba(0,0,0," + ROCKET_FADE + ")";
      rctx.fillRect(0, 0, W, H);
      paintRockets(rctx);
      // 보이는 캔버스 = 두 겹 합성 + 핀 레이어 (보이는 캔버스는 스스로 쌓지 않는다)
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bl, 0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(rl, 0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      paintPins(ctx);
    }

    function alive() { return rockets.length || heads.length || beads.length || flashes.length || pins.length; }

    function frame(t) {
      raf = 0;
      if (!last) last = t;
      var dt = clamp((t - last) / 1000, 0.004, 0.034);
      last = t;
      step(dt);
      draw();
      if (alive()) { painted++; raf = global.requestAnimationFrame(frame); }
      else { last = 0; clearLayers(); }
    }
    function start() {
      if (raf || reduced()) return;
      last = 0;
      raf = global.requestAnimationFrame(frame);
    }

    /* 동작 줄이기: 애니메이션 없이 중간 시점을 한 장만 그렸다가 지운다 */
    function still() {
      for (var n = 0; n < 36; n++) step(1 / 60);   // 0.6초 뒤 한 장 (터진 직후 모습)
      clearLayers();
      for (var k = 0; k < 9; k++) paintBursts(bctx);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bl, 0, 0, W, H);
      paintPins(ctx);
      clearTimeout(stillTimer);
      stillTimer = setTimeout(function () { if (!raf) ctx.clearRect(0, 0, W, H); }, 1500);
    }

    /* 꽃 이름 정리: 예전 이름(gold·purple·willow)도 받아 준다 */
    function normType(type) {
      if (TYPE_ALIAS[type]) return TYPE_ALIAS[type][0];
      return SHELLS[type] ? type : "chrysanthemum";
    }
    function resolveVariant(key, type, opt) {
      var def = SHELLS[key], i, v;
      opt = opt || {};
      if (opt.color && PAL[opt.color]) {
        v = { pal: opt.color };
        if (key === "colorchange") v.to = (opt.to && PAL[opt.to]) ? opt.to : CC_TO[opt.color];
        else if (key === "saturn") {
          v.inner = (opt.inner && PAL[opt.inner]) ? opt.inner : (opt.color === "sapphire" ? "aqua" : "champagne");
          v.core = (opt.core && PAL[opt.core]) ? opt.core : "silver";
        } else if (opt.inner && PAL[opt.inner]) v.inner = opt.inner;
        return v;
      }
      if (TYPE_ALIAS[type] && !opt.to) return TYPE_ALIAS[type][1];
      if (key === "colorchange" && opt.to && PAL[opt.to]) {
        for (i = 0; i < def.variants.length; i++) if (def.variants[i].to === opt.to) return def.variants[i];
      }
      return def.variants[Math.floor(Math.random() * def.variants.length)];
    }

    function burst(type, x, y, sc, opt) {
      syncSize();
      if (!W) return false;
      sc = sc || 1;
      var key = normType(type), v = resolveVariant(key, type, opt);
      if (reduced()) { clearTimeout(stillTimer); cancelAnimationFrame(raf); raf = 0; reset(); clearLayers(); }
      explode(key, x, y, sc, v);
      if (reduced()) still(); else start();
      return true;
    }

    /* opt.rise: 상승 시간(초) · opt.hold: 꼭대기 체류(초) · opt.h: 상승 거리(px)
       opt.color: 색 이름 · opt.inner: 안쪽 링/피스틸 색 · opt.to: 색변환 셸의 바뀐 색 · opt.core: 토성 코어 색
       생략하면 참고 영상 실측 기본값(천천히 감속 상승 + 짧은 체류) */
    function launch(type, x, y, sc, opt) {
      syncSize();
      if (!W) return false;
      if (reduced()) return burst(type, x, y, sc, opt);
      opt = opt || {};
      sc = sc || 1;
      var key = normType(type), v = resolveVariant(key, type, opt);
      var rise = opt.rise || rnd(RISE_MIN, RISE_MAX);
      var hold = opt.hold != null ? opt.hold : rnd(HOLD_MIN, HOLD_MAX);
      var x1 = clamp(x, 10, W - 10), y1 = y;
      var h = opt.h != null ? opt.h : rnd(RISE_H_MIN, RISE_H_MAX);
      var y0 = Math.min(H - 6, y1 + h);
      var x0 = clamp(x1 + rnd(-6, 6), 8, W - 8);
      rockets.push({
        key: key, v: v, pal: v.pal, sc: sc,
        x0: x0, y0: y0, x1: x1, y1: y1,
        x: x0, y: y0, vx: 0, vy: 0, speed: 0,
        t: 0, rise: rise, hold: hold,
        v0: 2 * Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / rise
      });
      start();
      return true;
    }

    function clear() {
      clearTimeout(stillTimer);
      cancelAnimationFrame(raf); raf = 0; last = 0;
      reset();
      clearLayers();
    }

    function resize() {
      if (syncSize()) { reset(); start(); }
      else if (W) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); bctx.setTransform(dpr, 0, 0, dpr, 0, 0); rctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    }

    if (global.addEventListener) global.addEventListener("resize", resize);

    return {
      burst: burst, launch: launch, clear: clear, resize: resize,
      isIdle: function () { return !alive() && !raf; },
      isReduced: reduced,
      stats: function () { return { rockets: rockets.length, heads: heads.length, beads: beads.length, flashes: flashes.length, pins: pins.length, total: total(), frames: painted }; },
      size: function () { syncSize(); return { w: W, h: H }; }
    };
  }

  function reach(type, sc) {
    var key = TYPE_ALIAS[type] ? TYPE_ALIAS[type][0] : (SHELLS[type] ? type : "chrysanthemum");
    return SHELLS[key].reach * (sc || 1);
  }

  global.Fireworks = { create: create, TYPES: TYPES, SHELLS: SHELLS, PALETTES: Object.keys(PAL), reach: reach };
})(window);

/* ---------- 축제 불꽃놀이: 화면에 쏘기 (버디 이하 축하 · 새해 1/1~1/3 자동 쇼) ----------
   · 설정 화면에 끄고 켜는 단추는 없다 — 조건이 되면 저절로 쏜다.
   · 휴대폰의 '동작 줄이기'(prefers-reduced-motion) 설정이면 쏘지 않는다 (앱의 다른 연출과 같은 규칙).
   · #fwLayer 캔버스는 첫 발을 쏠 때 body 에 만들어 얹는다. pointer-events:none 이라
     불꽃이 떠 있는 동안에도 아래 버튼·입력은 손가락을 그대로 받는다.
   · 버디 이하 축하(fwUnderPar): 파보다 적은 타수가 될 때마다 꽃 9종 중 서로 다른 6~8발을 새로 쏜다.
     작게·보통·크게 세 크기를 골고루 섞고 마지막 발은 크게 터뜨린다. 쇼가 떠 있는 동안 또 바꾸면
     앞의 것을 지우고 처음부터 다시 쏜다 (겹쳐 쏘지 않는다).
   · 새해 쇼(fwNewYear): 1월 1~3일, 앱을 새로 열 때마다 약 10초 동안 6~8발.
     앱을 켠 동안 한 번 보여 줬다는 것은 메모리(nyDone)에만 기억해 — 화면을 옮겼다 홈으로 돌아와도 다시 쏘지 않고,
     앱을 완전히 껐다 켜면(페이지를 새로 열면) 다시 한 번 쏜다. localStorage 에는 아무것도 남기지 않는다.
     (시작 화면이 완전히 사라지고 앱이 화면에 보일 때 시작하고, 꽃이 실제로 그려진 뒤 쇼가 끝나야 기억한다 —
      v158 처럼 쇼를 시작하자마자 기억하면 업데이트 리로드 등에 끊긴 쇼를 본 것으로 남겨 버린다.)
   · 홈 머리 사진 탭(tapHead): 홈 맨 위 사진을 누르면 그 자리 위 하늘로 꽃 한 발(꽃 9종 × 색 10가지 × 보통/크게).
     사진 위 상태·메뉴 버튼은 그대로 눌린다 (버튼을 누를 때는 쏘지 않는다).
-------------------------------------------------------------------------------------------- */
(function (global) {
  var TYPES = Fireworks.TYPES;   // 꽃 9종 이름은 이 파일 위쪽 꽃 정의(SHELLS)가 기준
  /* 쇼마다 꽃이 나올 확률 가중치 — 국화·모란을 조금 더 자주 */
  var WEIGHT = { chrysanthemum: 1.15, peony: 1.15, kamuro: 1.0, strobe: 0.9, crackle: 0.95, crossette: 0.85, saturn: 0.8, palm: 0.9, colorchange: 0.9 };
  /* 크기 세 갈래 — 작게(small) · 보통(medium) · 크게(grand) */
  var SIZE = { small: [0.55, 0.7], medium: [0.85, 1.05], grand: [1.2, 1.45] };
  /* 한 번 쏘는 묶음
       n     발 수 (최소~최대, 그 사이 정수 하나를 무작위로)
       first 첫 발까지 쉬는 시간(초)
       gap   앞 발과 다음 발 사이 간격(초)
       rise  로켓 상승 시간(초, null 이면 기본 0.98~1.15 — 참고 영상 실측값) */
  var SHOW = {
    celebrate: { n: [6, 8], first: 0.04, gap: [0.12, 0.34], rise: [0.58, 0.86] },   // 축하: 한꺼번에 몰아 쏘아 약 5초
    newyear:   { n: [6, 8], first: 0.22, gap: [0.80, 1.20], rise: null }            // 새해 쇼: 약 10초에 걸쳐
  };
  var TAIL_MS = 4400;     // 마지막 발을 쏜 뒤 꽃이 다 번지고 사라질 때까지(상승 1.15 + 궤적 3.1 + 여유) — 이 뒤에 배경 막을 걷는다

  var layer = null, canvas = null, fw = null;
  var timers = [], endTimer = 0;
  var showOn = false, showSeq = 0, showEndCb = null;   // showOn: 불꽃 쇼가 화면에 떠 있는 동안 true (fwShowing — 업데이트 리로드를 미룰 때) · showSeq: 새 쇼가 앞 쇼를 대신할 때마다 +1 · showEndCb: 쇼가 끝나는 순간 부를 함수(새해 쇼 기록)
  var nyKey = "", nyDone = false;    // nyKey: 이 페이지에서 새해 쇼를 기다리거나 보여 주는 중인 날짜 · nyDone: 이번에 연 앱에서 쇼를 끝까지 보여 줬는지 (메모리에만 — 앱을 새로 열면 다시 쏜다)
  var nyWaitTimer = 0, nyWatchTimer = 0, nyTries = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  /* 캔버스를 body 맨 위에 한 번만 만든다 (다른 화면 요소를 가리지 않고 손가락도 통과시킨다) */
  function ensure() {
    if (fw) return fw;
    layer = document.createElement("div"); layer.id = "fwLayer"; layer.setAttribute("aria-hidden", "true");
    canvas = document.createElement("canvas"); layer.appendChild(canvas); document.body.appendChild(layer);
    fw = Fireworks.create(canvas);
    return fw;
  }

  /* 꽃이 터질 자리의 기준 높이(px): 홈이면 머리 사진 한가운데, 그 밖(홀 입력 화면)이면 화면 위쪽 하늘 자리 */
  function skyY() {
    var head = $("homeHead"), home = $("scrHome");
    if (head && home && !home.hidden) { var r = head.getBoundingClientRect(); if (r.height) return r.top + r.height * 0.55; }
    return 170;
  }

  /* 꽃 9종 중 n종을 겹치지 않게 무작위로 (가중치를 따르되 한 번 고른 꽃은 다음 발에서 뺀다 → 매번 다른 조합) */
  function pickTypes(n) {
    var pool = TYPES.slice(), out = [];
    while (out.length < n && pool.length) {
      var sum = 0, i;
      for (i = 0; i < pool.length; i++) sum += WEIGHT[pool[i]];
      var r = Math.random() * sum;
      for (i = 0; i < pool.length; i++) { r -= WEIGHT[pool[i]]; if (r <= 0) break; }
      out.push(pool.splice(Math.min(i, pool.length - 1), 1)[0]);
    }
    return out;
  }

  /* 크기 n개: 작게·보통·크게를 한 벌씩 먼저 넣고 나머지는 무작위, 순서를 섞은 뒤 마지막 발만 크게(피날레) */
  function pickSizes(n) {
    var bands = ["small", "medium"], i;
    for (i = 0; i < n - 3; i++) { var r = Math.random(); bands.push(r < 0.24 ? "small" : r < 0.74 ? "medium" : "grand"); }
    for (i = bands.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = bands[i]; bands[i] = bands[j]; bands[j] = t; }
    bands.push("grand");
    return bands.map(function (b) { return rnd(SIZE[b][0], SIZE[b][1]); });
  }
  function slotOrder(n) {
    var a = [], i; for (i = 0; i < n; i++) a.push(i);
    for (i = n - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* 한 발 예약: 가로 n칸에 한 발씩(순서는 섞음) 퍼뜨려 한쪽에 몰리지 않게, 꽃 반지름만큼은 가장자리·위에서 띄운다 */
  function fireLater(type, sc, slot, delay, opt, sky, n) {
    timers.push(setTimeout(function () {
      var W = layer.getBoundingClientRect().width || 390, reach = Fireworks.reach(type, sc), mx = reach * 0.94 + 6;
      var x = W * (slot + 0.5) / n + rnd(-0.28, 0.28) * (W / n);
      x = clamp(x, Math.min(mx, W / 2), Math.max(W - mx, W / 2));
      var y = Math.max(sky + rnd(-14, 26), reach * 1.02 + 10);
      fw.launch(type, x, y, sc, opt);
    }, delay));
  }

  /* kind 쇼를 처음부터 한 판 쏜다. 돌려주는 값: 첫 발부터 마지막 발까지 걸리는 시간(ms), 줄 수 없으면 -1 */
  function run(kind) {
    if (reduceMotion() || !SHOW[kind]) return -1;
    var conf = SHOW[kind], e = ensure();
    timers.forEach(clearTimeout); timers = []; clearTimeout(endTimer);   // 앞 쇼가 남아 있으면 지우고 새로 쏜다
    showOn = false; showSeq++; showEndCb = null;                        // 이제 앞 쇼는 끝난 것으로 본다 (새 쇼가 대신한다)
    e.clear();
    layer.classList.add("on");                                          // 쇼가 떠 있는 동안만 화면 위쪽에 옅은 배경 막 (css/app.css)
    showOn = true;
    var n = conf.n[0] + Math.floor(Math.random() * (conf.n[1] - conf.n[0] + 1));
    var types = pickTypes(n), sizes = pickSizes(n), slots = slotOrder(n);
    var sky = skyY(), t = conf.first * 1000, i;
    for (i = 0; i < n; i++) {
      fireLater(types[i], sizes[i], slots[i], t, conf.rise ? { rise: rnd(conf.rise[0], conf.rise[1]) } : {}, sky, n);
      if (i < n - 1) t += rnd(conf.gap[0], conf.gap[1]) * 1000;
    }
    endTimer = setTimeout(function () {
      layer.classList.remove("on");
      showOn = false;
      var cb = showEndCb; showEndCb = null;
      if (cb) { try { cb(showSeq); } catch (err) {} }                 // 새해 쇼: 끝까지 보여 줬으면 여기서 기록 (리로드보다 먼저!)
      try { document.dispatchEvent(new Event("fwshowend")); } catch (err) {}   // app.js: 쇼 때문에 미뤄 둔 업데이트 리로드를 이제 실행
    }, t + TAIL_MS);
    return t;
  }

  /* 버디·이글·알바트로스·홀인원(파보다 적은 타수) 축하 — play.js 가 부른다 */
  function celebrate() { run("celebrate"); }

  /* 새해 쇼 — base.js 의 show("Home") 이 부른다. 1월 1~3일이면 앱을 새로 열 때마다(페이지마다) 한 번.
     v160: 하루 한 번 localStorage 에 남기던 것을 없애고, 이번에 연 앱에서 보여 줬는지만 메모리(nyDone)에 둔다.
       · 그래서 앱을 완전히 껐다 켜면 다시 한 번 새해 쇼가 나오고, 앱을 켠 채 화면만 옮겼다 홈으로 돌아오면 다시 쏘지 않는다.
       · v159 안전장치는 그대로: 시작 화면(#splash)이 document 에서 완전히 사라지고, 앱이 화면에 보이며(visibilityState),
         홈 화면이 열려 있을 때만 쇼를 시작한다.
       · '보여 줬다'는 쇼가 끝까지 진행되고 불꽃이 실제로 캔버스에 그려진 것을 확인한 뒤에만 기억한다.
         그래서 서비스워커 업데이트 리로드(controllerchange → reload)처럼 쇼가 중간에 끊기면 기억하지 않고,
         다음에 홈을 열 때(또는 업데이트로 다시 열린 앱에서) 처음부터 다시 보여 준다. */
  function newyear() {
    if (reduceMotion()) return;
    var d = new Date();
    if (d.getMonth() !== 0 || d.getDate() > 3) return;
    var key = ymd(d);
    if (nyDone || nyKey === key) return;                          // 이번에 연 앱에서 이미 보여 줬거나 기다리거나 보여 주는 중
    if (!$("scrHome") || $("scrHome").hidden) return;
    nyKey = key; nyTries = 0;
    clearTimeout(nyWaitTimer);
    waitToShow(key);
  }

  /* 쇼를 시작해도 되는 때인지 지켜본다: 화면에 보이고 · 홈이 열려 있고 · 시작 화면이 완전히 사라졌을 때 */
  function waitToShow(key) {
    if (nyKey !== key || nyDone) return;
    if (reduceMotion() || !$("scrHome") || $("scrHome").hidden) { nyKey = ""; return; }   // 홈을 떠남 → 다음 홈 방문 때 다시 시도
    if (document.visibilityState === "hidden") {                                       // 앱이 화면에 없으면 기다린다 (기록도 남기지 않는다)
      nyWaitTimer = setTimeout(function () { waitToShow(key); }, 150);
      return;
    }
    if ($("splash")) {                                                                 // 시작 화면이 떠 있거나 걷히는 중 → 다 사라진 뒤에
      if (++nyTries > 120) { nyKey = ""; return; }                                      // 12초 넘게 남아 있으면 이번엔 포기 (기록은 남기지 않는다)
      nyWaitTimer = setTimeout(function () { waitToShow(key); }, 100);
      return;
    }
    var ms = run("newyear");
    if (ms < 0) { nyKey = ""; return; }                                                // 동작 줄이기 등 → 쇼를 못 쏨 (기록도 남기지 않는다)
    watchNewyear(key, showSeq);
  }

  /* 쇼가 실제로 눈에 보이게 그려졌는지 지켜보다가, 쇼가 끝나는 순간에만 '이번에 보여 줬다'(nyDone)로 기억한다.
     기록은 fwshowend(업데이트 리로드)보다 먼저 끝나야 한다 — showEndCb 로 끝나는 순간 바로 적는다 */
  function watchNewyear(key, seq) {
    var sawBurst = false, lastFrames = 0;
    clearTimeout(nyWatchTimer);
    showEndCb = function (endSeq) {
      if (nyKey !== key || nyDone || endSeq !== seq) return;
      if (sawBurst && document.visibilityState !== "hidden") nyDone = true;
      nyKey = "";
    };
    (function tick() {
      if (nyKey !== key || nyDone) return;
      if (showSeq !== seq) { nyKey = ""; return; }                     // 다른 쇼(버디 축하 등)로 바뀜 → 이번엔 기억하지 않는다
      if (document.visibilityState !== "hidden" && fw) {
        var st = fw.stats();
        if (st.frames > lastFrames && (st.heads + st.beads + st.pins + st.flashes) > 0) sawBurst = true;   // 꽃이 터진 프레임이 화면에 그려졌다
        lastFrames = st.frames;
      }
      if (!showOn) return;                                              // 끝은 showEndCb 가 처리한다
      nyWatchTimer = setTimeout(tick, 120);
    })();
  }

  /* 홈 머리 사진 탭 — 누른 자리 위 하늘로 꽃 한 발을 쏜다 (꽃 9종 × 색 10가지 × 보통/크게 크기).
     사진 위 상태(구름)·메뉴 버튼을 누를 때는 쏘지 않는다 (버튼은 그대로 동작). 동작 줄이기면 쏘지 않는다 */
  function tapHead(e) {
    if (e.button > 0 || reduceMotion()) return;
    if (e.target && e.target.closest && e.target.closest("button,a,input,select,textarea,[role='button'],.tright")) return;
    var inst = ensure(), rect = layer.getBoundingClientRect(), W = rect.width || 390;
    var type = pickTypes(1)[0];
    var band = Math.random() < 0.6 ? "medium" : "grand";
    var sc = rnd(SIZE[band][0], SIZE[band][1]);
    var reach = Fireworks.reach(type, sc), mx = reach * 0.94 + 6;
    var x = clamp(e.clientX - rect.left, Math.min(mx, W / 2), Math.max(W - mx, W / 2));
    var y = Math.max(skyY() + rnd(-14, 26), reach * 1.02 + 10);
    var pal = Fireworks.PALETTES[Math.floor(Math.random() * Fireworks.PALETTES.length)];
    inst.launch(type, x, y, sc, { color: pal });
  }
  var homeHeadEl = $("homeHead");
  if (homeHeadEl) homeHeadEl.addEventListener("click", tapHead);

  /* 앱이 다시 화면에 나타났을 때: 오늘 새해 쇼를 아직 못 봤고 홈이 열려 있으면 다시 시도 (백그라운드에서 열린 경우 등) */
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" || nyKey) return;
    if (!$("scrHome") || $("scrHome").hidden) return;
    newyear();
  });

  global.fwUnderPar = celebrate;
  global.fwNewYear = newyear;
  global.fwShowing = function () { return showOn; };
})(window);
