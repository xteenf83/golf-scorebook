// 기본 코스 시드 동기화 회귀 테스트: node tools/seed-sync-test.mjs
// - seedCourses(): 이름 변경(SEED_RENAMED)·삭제(SEED_REMOVED)·파/거리/확인 필요 동기화, 라운드 기록 보존
// - 사용자가 파를 고친 코스·직접 등록(src:"user") 코스는 건드리지 않음
// - 파6·7 홀의 스코어·GIR 계산
import { chromium, openApp, wait } from "./harness.mjs";
import { readFileSync } from "node:fs";

// 시드 버전은 js/seed-data.js 한 곳만 본다(코스를 고쳐 버전이 올라가도 이 테스트가 깨지지 않게)
const SEED_VERSION = Number(readFileSync(new URL("../js/seed-data.js", import.meta.url), "utf8").match(/const COURSES_SEED_VERSION = (\d+);/)[1]);

let fail = 0;
const ok = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) fail++ };

const courses = [
  { id: "c1", club: "골프존카운티 사천", name: "OUT", pars: [5, 4, 4, 3, 4, 5, 3, 4, 4], dist: { Blue: [1, 1, 1, 1, 1, 1, 1, 1, 1] }, src: "seed", createdAt: 1 },
  { id: "c2", club: "통도파인이스트CC", name: "OUT", pars: [5, 4, 3, 4, 5, 4, 3, 4, 4], unverified: true, dist: { Blue: [470, 362, 180, 0, 0, 0, 0, 0, 0] }, createdAt: 1 },
  { id: "c3", club: "아시아드CC", name: "OUT", pars: [4, 3, 4, 5, 4, 3, 4, 4, 5], unverified: true, createdAt: 1 },
  { id: "c4", club: "세일CC", name: "산길", pars: [4, 5, 3, 4, 3, 4, 4, 4, 5], dist: { Black: [435, 503, 160, 0, 0, 0, 0, 0, 0] }, createdAt: 1 },
  { id: "c5", club: "서원힐스CC", name: "사우스", pars: [4, 5, 4, 4, 3, 5, 3, 4, 4], dist: { White: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, unverified: true, createdAt: 1 },
  { id: "c6", club: "라온GC", name: "OUT", pars: [4, 4, 5, 3, 4, 5, 4, 4, 4], unverified: true, createdAt: 1 },
  { id: "c7", club: "라온GC", name: "IN", pars: [4, 4, 5, 3, 4, 5, 3, 4, 4], unverified: true, createdAt: 1 },
  { id: "c8", club: "전주샹그릴라CC", name: "레이크", pars: [4, 5, 4, 4, 3, 4, 5, 3, 4], unverified: true, createdAt: 1 },
  { id: "c9", club: "서원힐스CC", name: "웨스트", pars: [5, 4, 4, 3, 4, 4, 3, 5, 4], createdAt: 1 },
  // 사용자가 홀별 파를 고친 옛 기본 코스(옛 기본 파와 다름) → 이름 변경·삭제하지 않는다
  { id: "c10", club: "통도파인이스트CC", name: "IN", pars: [4, 4, 4, 4, 4, 4, 4, 4, 4], createdAt: 1 },
  // 직접 등록한 코스(src:"user") → 어떤 동기화도 하지 않는다
  { id: "c11", club: "아시아드CC", name: "OUT", pars: [4, 3, 4, 5, 4, 3, 4, 4, 5], src: "user", createdAt: 1 },
  { id: "c12", club: "서원힐스CC", name: "사우스", pars: [4, 5, 4, 4, 3, 5, 3, 4, 4], src: "user", createdAt: 1 },
  // 2026-12-17 오너 확정 정리: OUT/IN → 실제 코스명, 코스모스링스 삭제, 두 이름으로 겹친 코스 통합
  { id: "c13", club: "휘슬링락CC", name: "OUT", pars: [4, 5, 4, 4, 3, 4, 5, 3, 4], createdAt: 1 },
  { id: "c14", club: "진해신항CC", name: "OUT", pars: [4, 4, 3, 4, 4, 3, 5, 4, 5], createdAt: 1 },
  { id: "c15", club: "코스모스링스", name: "OUT", pars: [4, 4, 5, 4, 3, 4, 3, 5, 4], dist: { Blue: [390, 370, 505, 350, 155, 435, 190, 555, 432] }, unverified: true, createdAt: 1 },
  { id: "c16", club: "참밸리CC", name: "퀸즈", pars: [4, 4, 4, 4, 3, 4, 5, 3, 5], createdAt: 1 },
  { id: "c17", club: "태기산CC", name: "IN", pars: [4, 4, 3, 4, 5, 3, 4, 5, 4], createdAt: 1 },
  { id: "c18", club: "한양파인CC", name: "IN", pars: [4, 4, 5, 3, 4, 3, 4, 4, 5], createdAt: 1 },
  { id: "c19", club: "한양파인CC", name: "OUT", pars: [4, 3, 4, 3, 4, 4, 3, 5, 4], createdAt: 1 },
  // 2026-12-20 오너 확인: 라헨느CC 마운틴코스·설해원CC 더 레전드 코스 OUT 제외
  { id: "c20", club: "라헨느CC", name: "마운틴코스", pars: [4, 4, 4, 5, 3, 4, 3, 5, 4], createdAt: 1 },
  { id: "c21", club: "설해원CC", name: "더 레전드 코스 OUT", pars: [5, 5, 3, 4, 4, 4, 3, 4, 4], createdAt: 1 },
];
const rounds = [
  { id: "r1", date: "2026-10-01", club: "통도파인이스트CC", front: { courseId: "c2", course: "OUT", pars: [5, 4, 3, 4, 5, 4, 3, 4, 4] }, back: null,
    holes: Array.from({ length: 9 }, () => ({ par: 4, d: 0, putts: 2, done: true })), holesPlayed: 9, tee: "Blue", status: "done" },
];

const browser = await chromium.launch();
const p = await openApp(browser, { seed: { rounds, courses, settings: {}, user: { coursesSeedVersion: 25 }, signedIn: true } });
await wait(1200);
const data = await p.evaluate(() => [...window.__MOCK.data].filter(([k]) => /\/courses\//.test(k) || /\/rounds\//.test(k) || k === "users/u1").map(([k, v]) => [k, v]));
const byId = Object.fromEntries(data.filter(([k]) => /\/courses\//.test(k)).map(([k, v]) => [k.split("/").pop(), v]));
const user = data.find(([k]) => k === "users/u1")[1];

console.log("seedCourses 동기화");
ok(user.coursesSeedVersion === SEED_VERSION, "coursesSeedVersion " + SEED_VERSION);
ok(byId.c1 && byId.c1.club === "골프존카운티 사천" && byId.c1.name === "비룡", "사천 OUT → 비룡");
ok(byId.c1 && byId.c1.dist && byId.c1.dist.Blue && byId.c1.dist.Blue[0] === 460, "사천 비룡 거리 갱신 (티 이름 Blue 유지)");
ok(byId.c2 && byId.c2.name === "남OUT" && byId.c2.pars.join() === "4,4,3,5,4,4,5,3,4" && !byId.c2.unverified && byId.c2.dist && byId.c2.dist.Blue[0] === 359, "통도파인 OUT → 남OUT, 공식 파·거리, 확인 필요 해제");
ok(!byId.c3, "아시아드CC OUT(기본 복사본) 삭제");
ok(byId.c4 && byId.c4.club === "모카CC" && byId.c4.name === "산길", "세일CC 산길 → 모카CC 산길");
ok(byId.c5 && byId.c5.pars.join() === "4,5,4,4,3,5,3,4,4" && byId.c5.dist && byId.c5.dist.Black && !byId.c5.unverified, "서원힐스 사우스 파·거리·확인 갱신");
ok(!byId.c6, "라온GC OUT 삭제");
ok(byId.c7 && byId.c7.name === "STONE" && byId.c7.dist && byId.c7.dist.Tee, "라온GC IN → STONE");
ok(byId.c8 && byId.c8.name === "엔젤" && byId.c8.dist && byId.c8.dist.TEE1, "전주샹그릴라 레이크 → 엔젤");
ok(byId.c9 && byId.c9.dist && byId.c9.dist.Black && byId.c9.pars.join() === "5,4,4,3,4,4,3,5,4", "서원힐스 웨스트 거리 채움");
ok(byId.c10 && byId.c10.name === "IN" && byId.c10.pars.join() === "4,4,4,4,4,4,4,4,4", "파를 고친 옛 코스는 이름 변경하지 않음");
ok(byId.c11 && byId.c11.name === "OUT" && byId.c11.pars.join() === "4,3,4,5,4,3,4,4,5", "직접 등록(src:user) 아시아드 OUT은 삭제하지 않음");
ok(byId.c12 && byId.c12.pars.join() === "4,5,4,4,3,5,3,4,4", "직접 등록(src:user) 서원힐스 사우스는 덮어쓰지 않음");
ok(byId.c13 && byId.c13.name === "코쿤" && byId.c13.club === "휘슬링락CC", "휘슬링락 OUT → 코쿤");
ok(byId.c14 && byId.c14.name === "신항 IN", "진해신항 OUT → 신항 IN");
ok(!byId.c15, "코스모스링스(운영 종료) 삭제");
ok(byId.c16 && byId.c16.club === "코브스윙GC" && byId.c16.name === "코브", "참밸리CC 퀸즈 → 코브스윙GC 코브");
ok(byId.c17 && byId.c17.club === "휘닉스 평창" && byId.c17.name === "Lake", "태기산CC IN → 휘닉스 평창 Lake");
ok(!byId.c18, "한양파인 IN(같은 9홀 중복) 제거");
ok(byId.c19 && byId.c19.name === "OUT" && byId.c19.pars.join() === "4,4,5,3,4,3,4,4,5", "한양파인 OUT은 공식 파로 맞춤");
ok(!byId.c20, "라헨느CC 마운틴코스(추가 9홀) 제외");
ok(!byId.c21, "설해원CC 더 레전드 코스 OUT 제외");
const r1 = data.find(([k]) => k === "users/u1/rounds/r1")[1];
ok(r1 && r1.front.course === "OUT" && r1.front.pars.join() === "5,4,3,4,5,4,3,4,4" && r1.holes.length === 9, "라운드 기록 보존");
ok(p.errs.length === 0, "오류 없음 " + p.errs.join(" | "));

console.log("파6·7 계산");
const calc = await p.evaluate(() => ({
  p6: holeCalc({ par: 6, d: 0, putts: 2 }),
  p6gir: holeCalc({ par: 6, d: -1, putts: 2 }).gir,
  p6miss: holeCalc({ par: 6, d: 1, putts: 2 }).gir,
  p7gir: holeCalc({ par: 7, d: 0, putts: 2 }).gir,
  p4gir: holeCalc({ par: 4, d: 0, putts: 2 }).gir,
}));
ok(calc.p6.strokes === 6 && calc.p6.gir === true, "파6 파(0) 2퍼트 → 6타·GIR");
ok(calc.p6gir === true && calc.p6miss === false, "파6 −1(5타) 2퍼트 → GIR, +1(7타) 2퍼트 → 미스 (par-2 기준)");
ok(calc.p7gir === true, "파7 파 2퍼트 → GIR");
ok(calc.p4gir === true, "파4 파 2퍼트 → GIR (기존 동작)");

await browser.close();
console.log(fail ? `실패 ${fail}개` : "seedCourses 점검 모두 통과");
process.exit(fail ? 1 : 0);
