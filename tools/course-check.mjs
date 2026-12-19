// 기본 코스 자료 점검: node tools/course-check.mjs
// 규칙을 스스로 시험: node tools/course-check.mjs --self-test
// js/seed-data.js의 DEFAULT_COURSES·CLUB_LOC 형식이 맞는지, 빠진 좌표·겹친 코스·이상한 거리가 없는지 본다.
// "오류"가 있으면 실패(배포 금지), "확인"은 실제로 그런지 한 번 더 보라는 뜻.
// 2026-12-16: 다른 코스와 티 거리 줄이 겹치는지(오류), 티 순서 뒤집힘·짧은 전장·코스 안 티 줄 중복(확인)을 더했다.
//   거리 없는 코스의 파 배열만 같은 것은 복사가 아니다(2026-12-15 오탐 사고) — 검사에서 뺀다.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SIDO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
// 파별로 그럴듯한 거리(m): 레이디 티 ~ 백 티
const RANGE = { 3: [50, 260], 4: [140, 520], 5: [250, 650], 6: [350, 800], 7: [400, 1100] };   // 2026-12-17: 공식 코스에 있는 파6(플라밍고 LINKS·군산 김제·용인 IN·써닝포인트 SUN)·파7(군산 정읍) 허용
// 앱(js/base.js teeLen)과 같은 방식: 빈 홀은 빼고 평균 → 긴 티부터
const teeLen = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0 };
const SHORT_9 = 2300;   // 9홀 가장 긴 티 합계가 이보다 짧으면 확인
const FLIP = 20;        // 긴 티가 짧은 티보다 이만큼(m) 짧으면 티 순서가 뒤집힌 것

// 거리 줄을 비교할 때: 빈 홀(null)이 2개까지인 줄은 null까지 그대로 비교한다.
// (빈 홀 하나 때문에 복사된 줄이 검사를 빠져나가지 않게)
const rowKey = a => a.every(v => v == null) ? null : (a.filter(v => v != null).length >= 7 ? JSON.stringify(a) : null);
const MIN_M = 30;   // 이보다 짧은 거리 값은 파싱이 잘못된 것(티 이름이 거리 자리에 들어간 경우 등)

export function check(courses, loc) {
  const errs = [], warns = [], notes = [];
  const seen = new Set();
  courses.forEach((c, i) => {
    const at = `${i + 1}번째 ${c.club || "?"} ${c.name || "?"}`;
    if (typeof c.club !== "string" || !c.club.trim()) errs.push(`${at}: club(골프장 이름) 없음`);
    if (typeof c.name !== "string" || !c.name.trim()) errs.push(`${at}: name(코스 이름) 없음`);
    const k = c.club + "|" + c.name; if (seen.has(k)) errs.push(`${at}: 같은 골프장+코스가 두 번`); seen.add(k);
    const keys = Object.keys(c).filter(x => !["club", "name", "pars", "dist", "unverified"].includes(x));
    if (keys.length) errs.push(`${at}: 모르는 항목 ${keys.join(",")}`);
    if (!Array.isArray(c.pars) || c.pars.length !== 9 || !c.pars.every(p => Number.isInteger(p) && p >= 3 && p <= 7)) { errs.push(`${at}: pars는 3~7 숫자 9개여야 함`); return }
    const sum = c.pars.reduce((a, b) => a + b, 0);
    if (sum < 33 || sum > 38) warns.push(`${at}: 파 합계 ${sum}`);
    if (c.dist !== undefined) {
      if (!c.dist || typeof c.dist !== "object" || !Object.keys(c.dist).length) errs.push(`${at}: dist가 비어 있음 (모르면 dist를 빼기)`);
      else for (const [t, a] of Object.entries(c.dist)) {
        if (t === "pars") { errs.push(`${at}: dist 안에 티가 아닌 "pars"가 들어감`); continue }
        if (!Array.isArray(a) || a.length !== 9 || !a.every(v => v === null || (Number.isInteger(v) && v > 0))) { errs.push(`${at}: ${t} 티 거리는 정수(m) 또는 null 9개`); continue }
        a.forEach((v, h) => {
          if (v === null) return;
          if (v < MIN_M) errs.push(`${at}: ${t} 티 ${h + 1}번 홀 ${v}m — 거리로 보기엔 너무 짧음`);
          const [lo, hi] = RANGE[c.pars[h]]; if (v < lo || v > hi) warns.push(`${at}: ${t} 티 ${h + 1}번 홀(파${c.pars[h]}) ${v}m`);
        });
      }
    }
  });

  // --- 거리 점검: 티 줄이 겹치는지(오류), 티 순서·전장·코스 안 중복(확인) ---
  const dupGroups = new Map();   // 줄 내용 → [{at, club, name, tee}]
  let flipCount = 0, shortCount = 0, sameCount = 0, distCourses = 0;
  courses.forEach((c, i) => {
    if (!c.dist || !Array.isArray(c.pars) || c.pars.length !== 9) return;
    const at = `${c.club || "?"} ${c.name || "?"}`;
    const tees = Object.entries(c.dist).filter(([, a]) => Array.isArray(a) && a.length === 9);
    if (!tees.length) return;
    distCourses++;
    // 1) 코스 안에서 티 두 줄이 완전히 같음(같은 티박스를 함께 쓰면 정상일 수도)
    for (let x = 0; x < tees.length; x++) for (let y = x + 1; y < tees.length; y++) {
      if (tees[x][1].every(v => v == null) || JSON.stringify(tees[x][1]) !== JSON.stringify(tees[y][1])) continue;
      sameCount++; warns.push(`${at}: ${tees[x][0]}·${tees[y][0]} 티 거리가 완전히 같음 (같은 티박스면 정상)`);
    }
    // 2) 긴 티가 짧은 티보다 20m 넘게 짧은 홀 — 두 티가 함께 값을 가진 홀만으로 어느 쪽이 긴지 정한다
    //    (홀 하나를 비우면 평균이 흔들려 순서가 뒤바뀌는 오탐을 막기 위해)
    for (let x = 0; x < tees.length; x++) for (let y = x + 1; y < tees.length; y++) {
      const common = [...Array(9).keys()].filter(h => tees[x][1][h] && tees[y][1][h]);
      if (!common.length) continue;
      const sum = t => common.reduce((s, h) => s + t[h], 0);
      const [long, short] = sum(tees[x][1]) >= sum(tees[y][1]) ? [tees[x], tees[y]] : [tees[y], tees[x]];
      for (const h of common) {
        if (short[1][h] - long[1][h] > FLIP) { flipCount++; warns.push(`${at}: ${h + 1}번 홀 ${long[0]} ${long[1][h]}m < ${short[0]} ${short[1][h]}m (티 순서 확인)`); }
      }
    }
    // 3) 가장 긴 티 9홀 합계가 너무 짧음 — 티가 2개 이상일 때만(짧은 티 하나만 실린 코스는 오탐)
    if (tees.length >= 2) {
      const [t, a] = [...tees].sort((p, q) => teeLen(q[1]) - teeLen(p[1]))[0], tot = a.reduce((s, v) => s + (v || 0), 0);
      if (tot < SHORT_9) { shortCount++; warns.push(`${at}: 가장 긴 티(${t}) 9홀 합계 ${tot}m — 전장 확인`); }
    }
    // 4) 다른 코스와 티 거리 줄이 겹침 (복사·생성 자료 의심)
    tees.forEach(([t, a]) => { const key = rowKey(a); if (key) { if (!dupGroups.has(key)) dupGroups.set(key, []); dupGroups.get(key).push({ at, tee: t }) } });
  });
  const dupGroupsHit = [...dupGroups.values()].filter(g => new Set(g.map(x => x.at)).size > 1);
  dupGroupsHit.forEach(g => errs.push(`티 거리 줄이 겹침: ${g.map(x => `${x.at} ${x.tee}`).join(" ↔ ")}`));

  const clubs = [...new Set(courses.map(c => c.club))];
  clubs.forEach(k => {
    const l = loc[k];
    if (!l) return errs.push(`${k}: CLUB_LOC 좌표 없음`);
    if (!Array.isArray(l) || l.length !== 4 || typeof l[0] !== "string" || typeof l[1] !== "string" || !isFinite(l[2]) || !isFinite(l[3])) return errs.push(`${k}: CLUB_LOC 형식은 [시도, 시군, 위도, 경도]`);
    if (SIDO.includes(l[0]) && !(l[2] > 33 && l[2] < 38.7 && l[3] > 124.5 && l[3] < 131)) errs.push(`${k}: 좌표가 한국 밖 (${l[2]}, ${l[3]}) — 위도·경도 순서 확인`);
    if (courses.filter(c => c.club === k).length < 2) warns.push(`${k}: 코스가 1개뿐 (9홀 골프장이 맞는지)`);
  });
  Object.keys(loc).forEach(k => { if (!clubs.includes(k)) warns.push(`${k}: 좌표만 있고 코스가 없음`) });

  // 파만 같은 거리 없는 코스: 복사가 아니라 9홀 파 배열이 흔히 겹치는 것 — 막지 않고 숫자만 알린다
  const parGroups = new Map();
  courses.forEach(c => {
    if (c.dist || !Array.isArray(c.pars) || c.pars.length !== 9) return;
    const key = c.pars.join(","); if (!parGroups.has(key)) parGroups.set(key, 0); parGroups.set(key, parGroups.get(key) + 1);
  });
  const parOnly = [...parGroups.values()].filter(n => n > 1);

  const stats = {
    clubs: clubs.length, courses: courses.length, distCourses, noDistCourses: courses.length - distCourses,
    unverified: courses.filter(c => c.unverified).length,
    unverifiedDist: courses.filter(c => c.dist && c.unverified).length,
    dupGroups: dupGroupsHit.length, flipCount, shortCount, sameCount,
    parOnlyGroups: parOnly.length, parOnlyCourses: parOnly.reduce((a, b) => a + b, 0),
    bySido: clubs.reduce((m, k) => { const s = loc[k] ? loc[k][0] : "좌표 없음"; m[s] = (m[s] || 0) + 1; return m }, {}),
  };
  if (flipCount || shortCount || sameCount) notes.push(`거리 확인 ${flipCount + shortCount + sameCount}건 (티 순서 ${flipCount} · 짧은 전장 ${shortCount} · 코스 안 같은 티 줄 ${sameCount})`);
  return { errs, warns, stats, notes };
}

export function report({ errs, warns, stats, notes }) {
  console.log(`골프장 ${stats.clubs}곳 · 코스 ${stats.courses}개 · 거리 있음 ${stats.distCourses} · 없음 ${stats.noDistCourses} · 미확인 ${stats.unverified} (거리 있는 미확인 ${stats.unverifiedDist}) · ` + Object.entries(stats.bySido).map(([s, n]) => `${s} ${n}`).join(", "));
  if (notes.length) notes.forEach(n => console.log("  요약: " + n));
  const order = [...errs, ...warns];
  order.forEach(m => console.log((errs.includes(m) ? "  오류: " : "  확인: ") + m));
  console.log(errs.length ? `오류 ${errs.length}개` : "형식 이상 없음");
}

// ---------- 자체 시험 (규칙이 실제로 걸리는지 작은 자료로 확인) ----------
function selfTest() {
  const loc = { A: ["경기", "용인", 37.1, 127.1], B: ["경기", "이천", 37.2, 127.2] };
  const c = (club, name, pars, dist, extra = {}) => ({ club, name, pars, ...(dist ? { dist } : {}), ...extra });
  const P36 = [4, 4, 5, 3, 4, 4, 3, 4, 5], P35 = [4, 4, 3, 5, 4, 4, 3, 4, 4];
  const row = n => Array.from({ length: 9 }, (_, i) => n + i * 10);
  const cases = [
    ["거리 없는 두 코스의 파 배열이 같아도 오류 아님(253개 오탐 재발 방지)", [c("A", "OUT", P36), c("B", "OUT", P36)], 0, /티 거리 줄이 겹침/],
    ["다른 골프장과 티 줄이 겹치면 오류", [c("A", "OUT", P36, { Blue: row(300) }), c("B", "OUT", P35, { Blue: row(300) })], 1, /티 거리 줄이 겹침/],
    ["같은 골프장의 다른 코스와 겹쳐도 오류", [c("A", "OUT", P36, { Blue: row(300) }), c("A", "IN", P35, { Blue: row(300) })], 1, /티 거리 줄이 겹침/],
    ["빈 홀이 2개 있어도 겹친 줄을 잡음", [c("A", "OUT", P36, { Blue: [300, 310, null, 330, 340, 350, 360, 370, 380] }), c("B", "OUT", P35, { Blue: [300, 310, null, 330, 340, 350, 360, 370, 380] })], 1, /티 거리 줄이 겹침/],
    ["티 순서가 20m 넘게 뒤집히면 확인", [c("A", "OUT", P36, { Black: [300, 300, 300, 300, 300, 300, 300, 300, 300], Red: [290, 290, 290, 290, 290, 290, 290, 290, 360] })], 1, /티 순서 확인/],
    ["한 코스 안 두 티 줄이 같으면 확인", [c("A", "OUT", P36, { Gold: row(310), Red: row(310) })], 1, /완전히 같음/],
    ["짧은 티 하나만 있으면 짧은 전장 확인은 안 함", [c("A", "OUT", P36, { Red: [200, 210, 100, 220, 230, 240, 250, 90, 260] })], 0, /전장 확인/],
    ["긴 티가 2,300m 미만이면 확인", [c("A", "OUT", P36, { Black: [240, 240, 100, 240, 240, 240, 240, 100, 240], Red: [200, 200, 90, 200, 200, 200, 200, 90, 200] })], 1, /전장 확인/],
    ["파 합계가 38을 넘으면 확인", [c("A", "OUT", [5, 5, 5, 3, 4, 4, 3, 5, 5])], 1, /파 합계/],
    ["dist 안에 pars라는 티가 들어가면 오류", [c("A", "OUT", P36, { pars: P36 })], 1, /"pars"가 들어감/],
    ["거리로 보기엔 너무 짧은 값(30m 미만)은 오류", [c("A", "OUT", P36, { Blue: [300, 310, 320, 4, 340, 350, 360, 370, 380] })], 1, /너무 짧음/],
    ["빈 홀이 있는 티가 평균 때문에 순서가 뒤바뀌어도 오탐 없음", [c("A", "OUT", P36, { Gold: [400, null, 380, 160, 390, 400, 170, 395, 500], Red: [330, 320, 310, 140, 320, 330, 150, 325, 410] })], 0, /티 순서 확인/],
  ];
  let bad = 0;
  cases.forEach(([name, courses, n, re]) => {
    const r = check(courses, loc);
    const hit = [...r.errs, ...r.warns].filter(e => re.test(e)).length;
    const ok = hit === n;
    if (!ok) { bad++; console.log(`  실패: ${name} — ${re} ${n}건 기대, ${hit}건 (오류 ${r.errs.length}·확인 ${r.warns.length})`); }
    else console.log(`  통과: ${name}`);
  });
  // 확인 줄은 오류로 세지 않는다
  const w = check([c("A", "OUT", P36, { Gold: row(310), Red: row(310) })], loc);
  if (w.errs.length) { bad++; console.log("  실패: 확인 줄이 오류로 올라감"); } else console.log("  통과: 경고는 오류로 세지 않음");
  console.log(bad ? `자체 시험 실패 ${bad}건` : "자체 시험 모두 통과");
  process.exit(bad ? 1 : 0);
}

function main() {
  const src = readFileSync(new URL("../js/seed-data.js", import.meta.url), "utf8");
  const grab = (name, re) => { const m = src.match(re); if (!m) throw new Error(name + "을(를) 찾지 못함"); return new Function("return " + m[1])() };
  const courses = grab("DEFAULT_COURSES", /const DEFAULT_COURSES = (\[[\s\S]*?\n\]);/);
  const loc = grab("CLUB_LOC", /const CLUB_LOC = (\{[\s\S]*?\n\});/);
  const r = check(courses, loc);
  report(r);
  process.exit(r.errs.length ? 1 : 0);
}

// 이 파일을 직접 실행했을 때만 돈다(다른 데서 check를 불러 쓸 수 있게)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--self-test")) selfTest();
  else main();
}
