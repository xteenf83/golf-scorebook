// 기본 코스 자료 점검: node tools/course-check.mjs
// js/seed-data.js의 DEFAULT_COURSES·CLUB_LOC 형식이 맞는지, 빠진 좌표·겹친 코스·이상한 거리가 없는지 본다.
// "오류"가 있으면 실패(배포 금지), "확인"은 실제로 그런지 한 번 더 보라는 뜻.
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../js/seed-data.js", import.meta.url), "utf8");
const grab = (name, re) => { const m = src.match(re); if (!m) throw new Error(name + "을(를) 찾지 못함"); return new Function("return " + m[1])() };
const courses = grab("DEFAULT_COURSES", /const DEFAULT_COURSES = (\[[\s\S]*?\n\]);/);
const loc = grab("CLUB_LOC", /const CLUB_LOC = (\{[\s\S]*?\n\});/);
const SIDO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];

const errs = [], warns = [];
const seen = new Set();
// 파별로 그럴듯한 거리(m): 레이디 티 ~ 백 티
const RANGE = { 3: [50, 260], 4: [140, 520], 5: [250, 650] };
courses.forEach((c, i) => {
  const at = `${i + 1}번째 ${c.club || "?"} ${c.name || "?"}`;
  if (typeof c.club !== "string" || !c.club.trim()) errs.push(`${at}: club(골프장 이름) 없음`);
  if (typeof c.name !== "string" || !c.name.trim()) errs.push(`${at}: name(코스 이름) 없음`);
  const k = c.club + "|" + c.name; if (seen.has(k)) errs.push(`${at}: 같은 골프장+코스가 두 번`); seen.add(k);
  const keys = Object.keys(c).filter(x => !["club", "name", "pars", "dist", "unverified"].includes(x));
  if (keys.length) errs.push(`${at}: 모르는 항목 ${keys.join(",")}`);
  if (!Array.isArray(c.pars) || c.pars.length !== 9 || !c.pars.every(p => p === 3 || p === 4 || p === 5)) { errs.push(`${at}: pars는 3·4·5 숫자 9개여야 함`); return }
  const sum = c.pars.reduce((a, b) => a + b, 0);
  if (sum < 33 || sum > 38) warns.push(`${at}: 파 합계 ${sum}`);
  if (c.dist !== undefined) {
    if (!c.dist || typeof c.dist !== "object" || !Object.keys(c.dist).length) errs.push(`${at}: dist가 비어 있음 (모르면 dist를 빼기)`);
    else for (const [t, a] of Object.entries(c.dist)) {
      if (!Array.isArray(a) || a.length !== 9 || !a.every(v => v === null || (Number.isInteger(v) && v > 0))) { errs.push(`${at}: ${t} 티 거리는 정수(m) 또는 null 9개`); continue }
      a.forEach((v, h) => { if (v === null) return; const [lo, hi] = RANGE[c.pars[h]]; if (v < lo || v > hi) warns.push(`${at}: ${t} 티 ${h + 1}번 홀(파${c.pars[h]}) ${v}m`) });
    }
  }
});
const clubs = [...new Set(courses.map(c => c.club))];
clubs.forEach(k => {
  const l = loc[k];
  if (!l) return errs.push(`${k}: CLUB_LOC 좌표 없음`);
  if (!Array.isArray(l) || l.length !== 4 || typeof l[0] !== "string" || typeof l[1] !== "string" || !isFinite(l[2]) || !isFinite(l[3])) return errs.push(`${k}: CLUB_LOC 형식은 [시도, 시군, 위도, 경도]`);
  if (SIDO.includes(l[0]) && !(l[2] > 33 && l[2] < 38.7 && l[3] > 124.5 && l[3] < 131)) errs.push(`${k}: 좌표가 한국 밖 (${l[2]}, ${l[3]}) — 위도·경도 순서 확인`);
  if (courses.filter(c => c.club === k).length < 2) warns.push(`${k}: 코스가 1개뿐 (9홀 골프장이 맞는지)`);
});
Object.keys(loc).forEach(k => { if (!clubs.includes(k)) warns.push(`${k}: 좌표만 있고 코스가 없음`) });

const bySido = {}; clubs.forEach(k => { const s = loc[k] ? loc[k][0] : "좌표 없음"; bySido[s] = (bySido[s] || 0) + 1 });
console.log(`골프장 ${clubs.length}곳 · 코스 ${courses.length}개 · ` + Object.entries(bySido).map(([s, n]) => `${s} ${n}`).join(", "));
warns.forEach(w => console.log("  확인: " + w));
errs.forEach(e => console.log("  오류: " + e));
console.log(errs.length ? `오류 ${errs.length}개` : "형식 이상 없음");
process.exit(errs.length ? 1 : 0);
