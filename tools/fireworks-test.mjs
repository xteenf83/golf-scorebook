// 축제 불꽃놀이 점검: node tools/fireworks-test.mjs [--shots=폴더]
//  - 버디(한 타 줄이기) · 이글(두 번) · 홀인원(파3에서 퍼팅 0 + 두 번) → 꽃 6~8발 무작위 피날레
//    (꽃 9종에서 겹치지 않게, 작게·보통·크게 세 크기를 다 섞고 마지막은 크게)
//  - 새해 1/1~1/3: 앱을 새로 열 때마다(페이지마다) 약 10초 쇼가 저절로 — 앱을 켠 동안 화면을 옮겼다 홈으로 돌아와도 다시 안 나옴 (v160)
//  - 불꽃 캔버스는 pointer-events:none (버튼이 그대로 눌림) · 390·360px 가로 넘침 없음 · 오류 없음
//  - 홈 머리 사진을 탭하면 꽃 한 발(9종 × 색 10가지 × 보통/크게) — 사진 위 버튼은 그대로 눌림
//  - '동작 줄이기'(prefers-reduced-motion)면 쏘지 않음
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, openApp, wait } from "./harness.mjs";

const args = process.argv.slice(2);
const SHOTS = path.resolve((args.find(a => a.startsWith("--shots=")) || "").split("=")[1] || "shots/fireworks");
mkdirSync(SHOTS, { recursive: true });

let fail = 0;
const ok = (c, msg) => { console.log((c ? "  ✓ " : "  ✗ ") + msg); if (!c) fail++ };

const TYPES = ["chrysanthemum", "peony", "kamuro", "strobe", "crackle", "crossette", "saturn", "palm", "colorchange"];
const BANDS = { small: [0.55, 0.7], medium: [0.85, 1.05], grand: [1.2, 1.45] };
const band = sc => { for (const k in BANDS) if (sc >= BANDS[k][0] - 1e-9 && sc <= BANDS[k][1] + 1e-9) return k; return "?"; };
// v159 까지 쓰던 날짜 키들 — v160 은 localStorage 를 더 이상 읽지도 쓰지도 않는다
const NY_KEYS = ["golf.fw.ny.2027-01-01", "golf.fw.ny2.2027-01-01", "golf.fw.ny2.2027-01-03"];

// 꽃이 쏘는 순간을 잡으려고 Fireworks.create 를 감싼다 (앱 첫 발 전에 설치 — 캔버스는 첫 발 때 만들어진다)
async function instrument(p) {
  await p.evaluate(() => {
    window.__fwLog = { creates: 0, launches: [] };
    const F = window.Fireworks, orig = F.create;
    F.create = function (canvas) {
      window.__fwLog.creates++;
      const inst = orig.call(F, canvas), ol = inst.launch;
      inst.launch = function (type, x, y, sc, opt) {
        window.__fwLog.launches.push({ type, x, y, sc, opt: opt || {}, t: performance.now() });
        return ol.apply(inst, arguments);
      };
      window.__fwInst = inst;
      return inst;
    };
  });
}
const log = p => p.evaluate(() => JSON.parse(JSON.stringify(window.__fwLog)));
const count = async p => (await log(p)).launches.length;
// from 이후의 새 발이 quiet 동안 더 안 나오면 끝난 것으로 본다
async function untilQuiet(p, from, maxMs = 6000, quiet = 1000) {
  const t0 = Date.now();
  let last = -1, still = 0;
  while (Date.now() - t0 < maxMs) {
    await wait(120);
    const n = await count(p);
    if (n === last) { still += 120; if (still >= quiet && n > from) break; } else { last = n; still = 0; }
  }
  return (await log(p)).launches.slice(from);
}
// 꽃이 다 번지고 캔버스가 빌 때까지
async function waitIdle(p, maxMs = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) { await wait(200); if (await p.evaluate(() => window.__fwInst && window.__fwInst.isIdle())) return true; }
  return false;
}

// 한 판(축하/새해 쇼)의 발들을 점검한다
function checkFinale(batch, label, kind) {
  const n = batch.length;
  ok(n >= 6 && n <= 8, `${label}: 꽃 ${n}발 (6~8발)`);
  if (!n) return;
  const types = batch.map(l => l.type), names = new Set(types);
  ok(types.every(t => TYPES.includes(t)), `${label}: 꽃 9종 안에서 (${[...names].join(", ")})`);
  ok(names.size === n, `${label}: 꽃 ${names.size}종 — 한 판에 같은 꽃이 겹치지 않는다`);
  const bands = batch.map(l => band(l.sc));
  ok(bands.every(b => b !== "?"), `${label}: 크기가 세 갈래 안 (${batch.map(l => l.sc.toFixed(2)).join(", ")})`);
  ok(["small", "medium", "grand"].every(b => bands.includes(b)), `${label}: 작게·보통·크게 모두 섞임 (${bands.join(", ")})`);
  ok(band(batch[n - 1].sc) === "grand", `${label}: 마지막 발은 크게 (${batch[n - 1].sc.toFixed(2)})`);
  ok(batch.every(l => l.x > 0 && l.x < 390 && l.y > 0 && l.y < 600), `${label}: 모두 캔버스 안 (x ${Math.min(...batch.map(l => Math.round(l.x)))}~${Math.max(...batch.map(l => Math.round(l.x)))}, y ${Math.min(...batch.map(l => Math.round(l.y)))}~${Math.max(...batch.map(l => Math.round(l.y)))})`);
  ok(Math.max(...batch.map(l => l.x)) - Math.min(...batch.map(l => l.x)) > 390 * 0.25, `${label}: 가로로 고루 퍼짐 (폭 ${Math.round(Math.max(...batch.map(l => l.x)) - Math.min(...batch.map(l => l.x)))}px)`);
  const gaps = batch.slice(1).map((l, i) => l.t - batch[i].t);
  if (kind === "celebrate") {
    ok(batch.every(l => l.opt.rise >= 0.58 - 1e-9 && l.opt.rise <= 0.86 + 1e-9), `${label}: 상승 시간 0.58~0.86초 (${batch.map(l => l.opt.rise.toFixed(2)).join(", ")})`);
    ok(gaps.every(g => g >= 105 && g <= 360), `${label}: 발 간격 0.12~0.34초 (${gaps.map(g => Math.round(g)).join(", ")}ms)`);
  } else {
    ok(batch.every(l => l.opt.rise == null), `${label}: 기본 상승 시간(0.98~1.15초) 사용`);
    ok(gaps.every(g => g >= 780 && g <= 1230), `${label}: 발 간격 0.80~1.20초 (${gaps.map(g => Math.round(g)).join(", ")}ms)`);
  }
}

async function startRound(p) {
  await p.click("#fabTab"); await wait(300);
  await p.click("#startBtn"); await wait(700);
}
// 캔버스에 그려진 것(α>0 픽셀)이 있는지 — 꺼진 뒤에는 비어 있어야 한다
const canvasInk = p => p.evaluate(() => {
  const c = document.querySelector("#fwLayer canvas"); if (!c || !c.width || !c.height) return null;
  const g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) n++;
  return n;
});
const tapMinus = p => p.click('#scoreIn .rb[aria-label="한 타 줄이기"]');
// 새해 날짜 키(localStorage)가 하나도 남아 있지 않은지 (v160: 저장하지 않는다)
const nyStored = p => p.evaluate(keys => keys.filter(k => localStorage.getItem(k) !== null), NY_KEYS);

const browser = await chromium.launch();

/* ========== 1) 버디 · 이글 · 홀인원 축하 + 손가락 통과 + 프레임 ========== */
console.log("버디·이글·홀인원 축하");
{
  const p = await openApp(browser, { scenario: "done", scheme: "dark" });
  const cerrs = []; p.on("console", m => { if (m.type() === "error") cerrs.push(m.text()) });
  await instrument(p);
  await startRound(p);
  ok(!(await p.isHidden("#scrPlay")), "새 라운드 → 홀 입력 화면");
  const par = +(await p.textContent("#hPar"));

  // 프레임 간격 재기 (2.6초 동안 rAF 시간차)
  await p.evaluate(() => {
    window.__fps = null; const ts = [], t0 = performance.now();
    (function tick(t) { ts.push(t); if (performance.now() - t0 < 2600) requestAnimationFrame(tick);
      else { const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]); d.sort((a, b) => a - b);
        window.__fps = { frames: ts.length, avg: d.reduce((a, b) => a + b, 0) / d.length, p95: d[Math.floor(d.length * 0.95)] }; } })(performance.now());
  });
  await tapMinus(p);   // 파 → 버디
  await wait(1300);
  await p.screenshot({ path: path.join(SHOTS, "pr-play-birdie-dark.png") });
  ok(/버디/.test(await p.textContent("#scoreIn .chip")), "디스플레이: 결과 칩 '버디'");

  const layer = await p.evaluate(() => { const l = document.getElementById("fwLayer"); if (!l) return null; const r = l.getBoundingClientRect(), cs = getComputedStyle(l), mid = document.elementFromPoint(innerWidth / 2, 300);
    return { pe: cs.pointerEvents, left: r.left, right: r.right, midInLayer: !!(mid && mid.closest && mid.closest("#fwLayer")), on: l.classList.contains("on"), scrim: +getComputedStyle(l, "::before").opacity }; });
  ok(!!layer, "#fwLayer 캔버스가 화면 위에 떴다");
  ok(!!layer && layer.pe === "none", "#fwLayer 는 pointer-events:none (손가락 통과)");
  ok(!!layer && !layer.midInLayer, "화면 가운데 elementFromPoint 가 불꽃 캔버스를 집지 않는다");
  ok(!!layer && layer.left >= -0.5 && layer.right <= 390.5, `#fwLayer 가로 범위 0~390 안 (${layer && layer.left}~${layer && layer.right})`);
  ok(!!layer && layer.on && layer.scrim === 0, `어두운 테마: 배경 막 없이 꽃만 (scrim ${layer && layer.scrim})`);

  // 불꽃이 떠 있는 동안 실제로 버튼 누르기
  await p.click('#scoreIn .rb[aria-label="한 타 늘리기"]'); await wait(250);
  ok((await p.textContent("#scoreIn .sval b")) === String(par), "불꽃이 떠 있는 동안에도 '한 타 늘리기'가 눌린다 (파로 되돌아감)");

  const b1 = await untilQuiet(p, 0, 6000, 1000);
  checkFinale(b1, "버디", "celebrate");
  const fps = await p.evaluate(() => window.__fps);
  ok(fps && fps.avg <= 22, `프레임 ${(1000 / fps.avg).toFixed(1)}fps (평균 ${fps.avg.toFixed(1)}ms, p95 ${fps.p95.toFixed(1)}ms, ${fps.frames}프레임)`);
  ok(await waitIdle(p), "다 번지면 스스로 멈춘다 (isIdle)");
  await wait(400);
  ok(await p.evaluate(() => !document.getElementById("fwLayer").classList.contains("on")), "쇼가 끝나면 배경 막(.on)이 저절로 걷힌다");

  // 다시 파보다 적게 바꾸면 새 한 판 (앞 꽃이 남아 있으면 지우고 처음부터)
  await tapMinus(p); const f1b = await count(p);                                // 파 → 다시 버디
  const b1b = await untilQuiet(p, f1b, 6000, 1000);
  checkFinale(b1b, "다시 버디", "celebrate");
  ok(JSON.stringify(b1b.map(l => l.type)) !== JSON.stringify(b1.map(l => l.type)), "다시 쏜 판: 꽃 조합이 앞 판과 다르다");
  await waitIdle(p);

  // 이글: 다음 홀에서 한 타 줄이기를 두 번 (두 번째에 새 판이 처음부터)
  await p.click("#nextBtn"); await wait(500);
  await tapMinus(p); await wait(70);
  await tapMinus(p); const f2 = await count(p);
  ok(/이글/.test(await p.textContent("#scoreIn .chip")), "두 번 줄이면 결과 칩 '이글'");
  const b2 = await untilQuiet(p, f2, 6000, 1000);
  checkFinale(b2, "이글", "celebrate");
  ok(b2.length !== b1.length || JSON.stringify(b2.map(l => l.type)) !== JSON.stringify(b1.map(l => l.type)), "이글 축하: 꽃 조합이 버디 때와 다르다");
  await waitIdle(p);

  // 홀인원: 파3 홀에서 칩인(퍼팅 0) + 두 번 줄이기 → 1타 (파 대비 −2)
  const par3 = await p.evaluate(() => cur.holes.findIndex((h, i) => h.par === 3 && i !== hole));
  await p.click(`#strip [data-h="${par3}"]`); await wait(400);
  ok((await p.textContent("#hPar")) === "3", "파3 홀로 이동");
  await p.click('#puttBtns [data-p="0"]'); await wait(200);
  await tapMinus(p); await wait(70);
  await tapMinus(p); const f3 = await count(p);
  ok(/이글/.test(await p.textContent("#scoreIn .chip")), "파3 칩인(퍼팅 0) → 1타: 결과 칩 '이글'");
  const b3 = await untilQuiet(p, f3, 6000, 1000);
  checkFinale(b3, "홀인원(칩인)", "celebrate");
  await waitIdle(p);

  ok(p.errs.length === 0, "page 오류 없음" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
  ok(cerrs.length === 0, "콘솔 오류 없음" + (cerrs.length ? ": " + cerrs.join(" | ") : ""));
  await p.context().close();
}

/* ========== 2) 라이트 테마 버디 + 360px 가로 넘침 ========== */
console.log("라이트 테마 · 360px");
{
  const p = await openApp(browser, { scenario: "done", scheme: "light" });
  await startRound(p);
  await tapMinus(p);
  await wait(1300);
  await p.screenshot({ path: path.join(SHOTS, "pr-play-birdie-light.png") });
  ok((await canvasInk(p)) > 0, "라이트 테마: 불꽃이 그려지고 있다");
  const sc = await p.evaluate(() => { const l = document.getElementById("fwLayer"); return { on: l && l.classList.contains("on"), scrim: l && +getComputedStyle(l, "::before").opacity }; });
  ok(sc.on && sc.scrim === 1, `라이트 테마: 쇼 동안 옅은 배경 막이 깔린다 (scrim ${sc.scrim})`);
  await wait(6500);
  ok(await p.evaluate(() => !document.getElementById("fwLayer").classList.contains("on")), "라이트 테마: 쇼가 끝나면 배경 막이 저절로 사라진다");
  await p.context().close();

  const q = await openApp(browser, { scenario: "done", scheme: "light", width: 360, height: 780 });
  await startRound(q);
  await tapMinus(q);
  await wait(1200);
  const ov = await q.evaluate(() => { const W = innerWidth, out = [], l = document.getElementById("fwLayer"), lr = l && l.getBoundingClientRect();
    document.querySelectorAll("body *").forEach(el => { if (!el.offsetParent || el.closest(".strip,.rchips,.scroll,.dtable,.sscroll,svg,#ov,.splash,#fwLayer")) return; const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) out.push((el.id ? "#" + el.id : el.className) + ` ${Math.round(r.left)}~${Math.round(r.right)}`); });
    return { sw: document.documentElement.scrollWidth, W, layer: lr && { left: lr.left, right: lr.right, h: lr.height }, out }; });
  ok(ov.sw <= 360 && ov.out.length === 0, `360px: 가로 넘침 없음 (scrollWidth ${ov.sw}/${ov.W}${ov.out.length ? ", 넘침: " + ov.out.slice(0, 4).join(" ") : ""})`);
  ok(!!ov.layer && ov.layer.left >= -0.5 && ov.layer.right <= 360.5, `360px: 불꽃 캔버스도 화면 안 (${ov.layer && Math.round(ov.layer.left)}~${ov.layer && Math.round(ov.layer.right)}, 높이 ${ov.layer && ov.layer.h})`);
  await q.context().close();
}

/* ========== 3) 새해 1/1~1/3 자동 쇼 (v160: 앱을 새로 열 때마다, localStorage 게이트 없음) ========== */
console.log("새해 자동 쇼 (2027-01-01 · v160: 실행할 때마다)");
{
  // 3-1) 1월 1일 앱을 열면 저절로 쇼. 쇼가 끝나면 한 번 보여 줬다고 메모리에만 기억한다 (localStorage 에는 아무것도 안 남김)
  //      → 같은 세션에서 탭을 옮겼다 홈으로 돌아와도 다시 쏘지 않고, 앱을 다시 열면(새 페이지 로드) 다시 쏜다
  const p = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-01T10:00:00+09:00" });
  await p.waitForSelector("#fwLayer canvas", { timeout: 5000 }).catch(() => {});
  ok(await p.evaluate(() => !!document.querySelector("#fwLayer canvas")), "1월 1일 앱을 열면: 저절로 불꽃 캔버스가 떴다");
  await wait(1500);
  await p.screenshot({ path: path.join(SHOTS, "pr-home-dark.png") });
  ok((await canvasInk(p)) > 0, "홈 위에 불꽃이 그려지고 있다");
  const tInk = Date.now(); let blank = false;
  for (let i = 0; i < 60; i++) { await wait(300); if ((await canvasInk(p)) === 0) { blank = true; break } }
  ok(blank, `쇼가 끝나면 캔버스가 깨끗이 지워진다 (남은 시간 ${((Date.now() - tInk) / 1000).toFixed(1)}초)`);
  await wait(800);   // 쇼 종료 타이머(nyDone 기록)까지
  ok((await nyStored(p)).length === 0, "새해 쇼는 localStorage 에 아무 키도 남기지 않는다 (v160: 하루 한 번 게이트 제거)");

  // 같은 세션에서 탭을 옮겼다 홈으로 돌아오면 다시 쏘지 않는다
  await p.evaluate(() => show("Stats")); await wait(300);
  await p.evaluate(() => show("Home")); await wait(1500);
  ok(!(await p.evaluate(() => window.fwShowing())), "같은 세션에서 다른 탭에 갔다 홈으로 돌아와도 새해 쇼가 다시 나오지 않는다");
  ok((await canvasInk(p)) === 0, "그동안 캔버스에도 새 불꽃이 그려지지 않는다");

  // 앱을 다시 연 것(=새 페이지 로드)과 같으면 다시 한 번 쏜다
  await p.reload();
  await p.clock.setFixedTime(new Date("2027-01-01T10:05:00+09:00"));
  await p.waitForSelector("#fwLayer canvas", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => !!document.querySelector("#fwLayer canvas")), "앱을 다시 열면(새 페이지 로드) 새해 쇼가 다시 나온다 (v160: 실행할 때마다)");
  await wait(1500);
  ok((await canvasInk(p)) > 0, "다시 연 앱에서도 불꽃이 그려진다");
  await p.context().close();

  // 3-2) 발 수·종류·크기·길이 + 12/31 밤에 열어 두고 자정이 지난 뒤 홈을 열면 쏨 + 같은 세션 탭 이동은 안 쏨
  const q = await openApp(browser, { scenario: "done", scheme: "light", now: "2026-12-31T23:59:30+09:00" });
  await instrument(q);
  await wait(1200);
  ok((await count(q)) === 0, "12월 31일: 새해 쇼가 나오지 않는다");
  await q.clock.setFixedTime(new Date("2027-01-01T00:00:10+09:00"));
  await q.evaluate(() => show("Home"));
  await wait(3700);   // 꽃 두세 발이 겹쳐 피는 때
  await q.screenshot({ path: path.join(SHOTS, "pr-home-light.png") });
  const b = await untilQuiet(q, 0, 12000, 1500);
  checkFinale(b, "새해 쇼", "newyear");
  const span = b.length ? (b[b.length - 1].t - b[0].t) / 1000 : 0;
  ok(span > 3.7 && span < 6.5, `새해 쇼: 첫 발~마지막 발 ${span.toFixed(1)}초에 걸쳐`);
  let idle = false, ms = 0;
  for (let i = 0; i < 80; i++) { await wait(250); if (await q.evaluate(() => window.__fwInst.isIdle())) { idle = true; ms = (await q.evaluate(() => performance.now())) - (b.length ? b[0].t : 0); break } }
  ok(idle, "새해 쇼가 스스로 끝난다 (isIdle)");
  ok(idle && ms / 1000 > 7 && ms / 1000 < 13, `새해 쇼 길이 약 ${(ms / 1000).toFixed(1)}초 (첫 발 ~ 다 번짐, ~10초)`);
  await wait(500);   // 종료 타이머
  ok((await nyStored(q)).length === 0, "쇼를 끝까지 보여 줘도 localStorage 에 날짜 키를 쓰지 않는다");
  const n1 = await count(q);
  await q.evaluate(() => show("Stats")); await wait(300);
  await q.evaluate(() => show("Home")); await wait(1500);
  ok((await count(q)) === n1 && !(await q.evaluate(() => window.fwShowing())), "같은 세션에서 탭을 옮겼다 홈으로 돌아와도 새해 쇼를 다시 쏘지 않는다 (발 수 그대로)");
  await q.context().close();

  // 1월 3일: 새로 연 앱에서 다시 쏘고, 1월 4일: 새로 연 앱에서 안 쏜다
  const q3 = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-03T08:00:00+09:00" });
  await q3.waitForSelector("#fwLayer canvas", { timeout: 5000 }).catch(() => {});
  ok(await q3.evaluate(() => !!document.querySelector("#fwLayer canvas")), "1월 3일 새로 연 앱: 새해 쇼가 다시 쏜다");
  await wait(1500);
  ok((await canvasInk(q3)) > 0, "1월 3일 쇼도 꽃이 그려지고 있다");
  await q3.context().close();

  const q4 = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-04T08:00:00+09:00" });
  await wait(2000);
  ok(await q4.evaluate(() => !document.querySelector("#fwLayer")), "1월 4일: 새해 쇼가 나오지 않는다");
  await q4.context().close();

  // 3-3) v159 이하가 남긴 옛 localStorage 날짜 키(golf.fw.ny / golf.fw.ny2)가 있어도 새 페이지 로드에서 다시 쏜다
  const ld = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-01T10:00:00+09:00",
    init: () => { try { localStorage.setItem("golf.fw.ny.2027-01-01", "1"); localStorage.setItem("golf.fw.ny2.2027-01-01", "1"); } catch (e) {} } });
  await ld.waitForSelector("#fwLayer canvas", { timeout: 5000 }).catch(() => {});
  ok(await ld.evaluate(() => !!document.querySelector("#fwLayer canvas")), "옛 날짜 키가 localStorage 에 남아 있어도 새 페이지 로드에서 새해 쇼가 다시 나온다");
  await wait(1500);
  ok((await canvasInk(ld)) > 0, "그 쇼가 실제로 그려진다");
  await ld.context().close();

  // 3-4) 서비스워커 업데이트 리로드로 쇼가 중간에 끊기면 다시 열린 페이지에서 처음부터 다시 보여 준다 (v159 안전장치 유지)
  const r = await openApp(browser, { scenario: "done", scheme: "dark", now: "2026-12-31T23:59:30+09:00" });
  await instrument(r);
  await r.clock.setFixedTime(new Date("2027-01-01T10:00:00+09:00"));
  await r.evaluate(() => show("Home"));
  await r.waitForSelector("#fwLayer canvas", { timeout: 5000 }).catch(() => {});
  ok(await r.evaluate(() => !!document.querySelector("#fwLayer canvas")), "업데이트 리로드 재현: 첫 페이지에서 쇼가 시작됐다");
  await wait(500);                                   // 로켓이 막 오르는 중 — 첫 꽃이 터지기 전
  await r.reload();                                  // controllerchange → reloadForUpdate() → location.reload() 와 같은 효과
  await r.waitForSelector("#fwLayer canvas", { timeout: 8000 }).catch(() => {});
  ok(await r.evaluate(() => !!document.querySelector("#fwLayer canvas")), "끊긴 쇼는 다시 열린 페이지에서 처음부터 다시 시작한다");
  await wait(1500);
  ok((await canvasInk(r)) > 0, "다시 시작한 쇼가 실제로 그려지고 있다");
  await r.context().close();

  // 3-5) 앱이 화면에 보이지 않을 때(visibilityState hidden)는 쇼를 시작하지 않는다
  const h = await openApp(browser, { scenario: "done", scheme: "dark", now: "2026-12-31T23:59:30+09:00" });
  await instrument(h);
  await h.evaluate(() => {
    window.__vis = "hidden";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.__vis });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => window.__vis === "hidden" });
  });
  await h.clock.setFixedTime(new Date("2027-01-01T10:00:00+09:00"));
  await h.evaluate(() => show("Home"));
  await wait(2000);
  ok((await count(h)) === 0 && await h.evaluate(() => !document.querySelector("#fwLayer")), "화면에 보이지 않으면(hidden) 쇼를 시작하지 않는다");
  await h.evaluate(() => { window.__vis = "visible"; document.dispatchEvent(new Event("visibilitychange")); });
  await h.waitForSelector("#fwLayer canvas", { timeout: 5000 }).catch(() => {});
  ok(await h.evaluate(() => !!document.querySelector("#fwLayer canvas")), "화면에 다시 나타나면 그때 새해 쇼가 시작된다");
  await wait(1500);
  ok((await count(h)) > 0, "그 쇼의 불꽃이 실제로 쏘아진다");
  await h.context().close();

  // 3-6) 시작 화면이 걷히는 중(.bye, 320ms 페이드)이거나 아직 남아 있는 동안은 쇼를 시작하지 않는다
  const sp = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-01T10:00:00+09:00", early: true,
    init: () => {   // #splash 가 .bye 뒤에도 3초 더 남아 있게 해, 페이드 중·잔존 중 시작하지 않는지 본다
      const orig = Element.prototype.remove;
      Element.prototype.remove = function () { if (this && this.id === "splash") { const el = this; setTimeout(() => orig.call(el), 3000); } else orig.call(this); };
    } });
  await sp.waitForFunction(() => { const e = document.getElementById("splash"); return !e || e.classList.contains("bye"); }, null, { timeout: 10000 }).catch(() => {});
  const mid = await sp.evaluate(() => { const e = document.getElementById("splash"); return { hasSplash: !!e, bye: !!(e && e.classList.contains("bye")), layer: !!document.querySelector("#fwLayer canvas") }; });
  ok(mid.hasSplash && mid.bye && !mid.layer, `시작 화면이 걷히는 중(.bye)에는 아직 쇼를 시작하지 않는다 (남아 있음=${mid.hasSplash}, layer=${mid.layer})`);
  await sp.waitForSelector("#fwLayer canvas", { timeout: 8000 }).catch(() => {});
  ok(await sp.evaluate(() => !!document.querySelector("#fwLayer canvas") && !document.getElementById("splash")), "시작 화면이 document 에서 완전히 사라진 뒤에야 쇼가 시작된다");
  await sp.context().close();

  // 3-7) 쇼가 떠 있는 동안 업데이트 리로드(controllerchange → reloadForUpdate)가 와도 쇼를 끊지 않고, 쇼가 끝난 뒤에 리로드한다
  //      리로드된 페이지는 새로 연 앱과 같으니(v160) 새해 쇼가 다시 한 번 나온다
  const u = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-01T10:00:00+09:00" });
  await u.waitForSelector("#fwLayer canvas", { timeout: 3000 }).catch(() => {});
  ok(await u.evaluate(() => typeof window.fwShowing === "function" && window.fwShowing()), "fwShowing() 이 쇼 동안 true");
  await u.evaluate(() => { window.__noReload = 1; reloadForUpdate(); });
  await wait(700);
  ok(await u.evaluate(() => window.__noReload === 1), "쇼 도중 업데이트 리로드는 미뤄진다 (쇼가 끊기지 않는다)");
  await u.waitForFunction(() => window.__noReload !== 1, null, { timeout: 15000 }).catch(() => {});
  ok(await u.evaluate(() => window.__noReload !== 1), "쇼가 끝나면 미뤄 둔 업데이트 리로드가 실행된다");
  await u.clock.setFixedTime(new Date("2027-01-01T10:00:30+09:00"));
  await u.waitForSelector("#fwLayer canvas", { timeout: 8000 }).catch(() => {});
  ok(await u.evaluate(() => !!document.querySelector("#fwLayer canvas")), "리로드된 페이지(=새로 연 앱)에서 새해 쇼가 다시 한 번 나온다 (v160)");
  await u.context().close();
}

/* ========== 4) 홈 머리 사진 탭 → 꽃 한 발 (v160) ========== */
console.log("홈 머리 사진 탭 (꽃 한 발)");
{
  const p = await openApp(browser, { scenario: "done", scheme: "dark" });   // 2026-10-19: 새해 기간이 아니어도 된다
  await instrument(p);
  ok((await count(p)) === 0 && await p.evaluate(() => !document.querySelector("#fwLayer")), "새해 기간 밖: 저절로 뜨는 불꽃은 없다");
  const head = await p.evaluate(() => { const r = document.getElementById("homeHead").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const tapX = head.x + head.w * 0.3, tapY = head.y + head.h * 0.3;   // 사진 위(버튼·제목 글자 아닌 곳)
  await p.mouse.click(tapX, tapY); await wait(200);
  let lg = await log(p);
  ok(lg.launches.length === 1, `홈 머리 사진을 탭하면 꽃 한 발만 쏜다 (${lg.launches.length}발)`);
  const shot = lg.launches[0];
  if (shot) {
    const PALS = await p.evaluate(() => window.Fireworks.PALETTES);
    ok(TYPES.includes(shot.type), `탭 꽃: 9종 안의 무작위 꽃 (${shot.type})`);
    ok(PALS.includes(shot.opt && shot.opt.color), `탭 꽃: 10가지 색 중 무작위 (${shot.opt && shot.opt.color})`);
    ok(["medium", "grand"].includes(band(shot.sc)), `탭 꽃: 보통/크게 크기 (${shot.sc.toFixed(2)} = ${band(shot.sc)})`);
    const geo = await p.evaluate(() => { const r = document.getElementById("fwLayer").getBoundingClientRect(); return { l: r.left, w: r.width }; });
    const reach = await p.evaluate(([t, sc]) => window.Fireworks.reach(t, sc), [shot.type, shot.sc]);
    const mx = reach * 0.94 + 6;
    const expX = Math.min(Math.max(tapX - geo.l, Math.min(mx, geo.w / 2)), Math.max(geo.w - mx, geo.w / 2));
    ok(Math.abs(shot.x - expX) < 2 && shot.x > 0 && shot.x < geo.w, `탭한 가로 위치를 겨냥 (탭 x ${Math.round(tapX - geo.l)} → 꽃 x ${Math.round(shot.x)})`);
    ok(shot.y > 0 && shot.y < 600 && shot.y >= reach * 1.02 + 10 - 1e-6, `하늘 높이(y ${Math.round(shot.y)})에서 터지게 조준`);
  }

  // 사진 위 버튼(메뉴·저장 상태)은 꽃을 쏘지 않고 그대로 동작한다 — 꽃이 막 날아오르는 중에 눌러도 막히지 않는다
  await p.click("#menuBtn"); await wait(300);
  ok(!(await p.isHidden("#scrMore")), "사진 위 메뉴 버튼은 그대로 눌린다 (더보기 화면 열림)");
  ok((await count(p)) === 1, "메뉴 버튼을 누를 때는 꽃을 쏘지 않는다");
  await p.evaluate(() => show("Home")); await wait(300);
  await p.click("#cloud"); await wait(250);
  ok((await count(p)) === 1, "상태(구름) 버튼을 눌러도 꽃을 쏘지 않는다");
  await wait(900);   // 첫 탭 꽃이 터질 때
  await p.screenshot({ path: path.join(SHOTS, "pr-home-tap.png") });
  ok((await canvasInk(p)) > 0, "탭으로 쏜 꽃이 캔버스에 그려지고 있다");
  const pe = await p.evaluate(() => getComputedStyle(document.getElementById("fwLayer")).pointerEvents);
  ok(pe === "none", "탭 꽃이 떠 있어도 캔버스는 pointer-events:none (아래 버튼을 막지 않는다)");

  // 사진의 다른 자리를 더 탭하면 탭마다 한 발씩, 꽃·색이 매번 달라진다 (오른쪽 위 버튼과 그 아래 펼쳐진 상태 글자를 피해 왼쪽만)
  for (const fx of [0.12, 0.2, 0.35]) { await p.mouse.click(head.x + head.w * fx, tapY); await wait(80); }
  await wait(200);
  lg = await log(p);
  ok(lg.launches.length === 4, `사진을 세 번 더 탭하면 세 발 더 (모두 ${lg.launches.length}발, 탭당 한 발)`);
  const taps = lg.launches.slice(1);
  ok(taps.every(l => TYPES.includes(l.type) && ["medium", "grand"].includes(band(l.sc))), "추가 탭도 모두 9종 · 보통/크기 안");
  ok(new Set(lg.launches.map(l => l.type + ":" + (l.opt && l.opt.color))).size >= 2, "탭마다 꽃·색 조합이 달라진다");
  ok(p.errs.length === 0, "page 오류 없음" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
  await p.context().close();
}

/* ========== 5) 동작 줄이기 ========== */
console.log("동작 줄이기 (prefers-reduced-motion)");
{
  const p = await openApp(browser, { scenario: "done", scheme: "dark", now: "2027-01-01T10:00:00+09:00", reducedMotion: "reduce" });
  await wait(1500);
  ok(await p.evaluate(() => !document.querySelector("#fwLayer")) && (await nyStored(p)).length === 0, "동작 줄이기: 새해 쇼를 쏘지 않는다 (localStorage 기록도 없음)");
  await instrument(p);
  const head = await p.evaluate(() => { const r = document.getElementById("homeHead").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await p.mouse.click(head.x + head.w * 0.3, head.y + head.h * 0.3); await wait(600);
  ok((await log(p)).launches.length === 0 && (await log(p)).creates === 0 && await p.evaluate(() => !document.querySelector("#fwLayer")), "동작 줄이기: 홈 머리 사진을 탭해도 꽃을 쏘지 않는다");
  await startRound(p);
  await tapMinus(p); await wait(800);
  ok((await log(p)).creates === 0 && (await p.evaluate(() => !document.querySelector("#fwLayer"))), "동작 줄이기: 버디 축하 불꽃도 쏘지 않는다");
  await p.context().close();
}

await browser.close();
console.log(fail ? `실패 ${fail}개` : "모두 통과");
process.exit(fail ? 1 : 0);
