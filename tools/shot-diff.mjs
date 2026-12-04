// 화면 전후 비교 (배포 안 됨): 고치기 전(기준 커밋)과 지금 작업 폴더의 모든 화면을 찍어 픽셀이 달라진 화면만 알려 준다
//   node tools/shot-diff.mjs [기준=origin/main] [--only=home,rounds]
// - "정리했는데 화면은 그대로인지" 확인할 때. 달라진 화면은 shots/diff/에 [전 | 후 | 달라진 곳(빨강)] 한 장으로 저장
// - splash(시작 화면)는 애니메이션 타이밍 때문에 매번 조금씩 달라서 뺀다
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { chromium, ROOT } from "./harness.mjs";
const args = process.argv.slice(2);
const BASE = args.find(a => !a.startsWith("--")) || "origin/main";
const only = args.find(a => a.startsWith("--only=")) || "";
const TMP = process.env.SHOT_TMP || "/tmp/claude-0/shot-diff", OLD = path.join(TMP, "old"), A = path.join(TMP, "a"), B = path.join(TMP, "b"), OUT = path.join(ROOT, "shots/diff");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, stdio: ["ignore", "pipe", "inherit"] }).toString().trim();

rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
console.log(`기준: ${BASE} (${git("rev-parse", "--short", BASE)}) ↔ 지금 작업 폴더`);
git("worktree", "add", "-q", "--detach", OLD, BASE);
try {
  // 찍는 도구는 둘 다 지금 것(tools/)을 쓰고, 앱 파일만 기준/지금으로 바꾼다
  const shoot = (appRoot, out) => execFileSync("node", [path.join(ROOT, "tools/shot.mjs"), out, ...(only ? [only] : [])],
    { cwd: ROOT, env: { ...process.env, APP_ROOT: appRoot }, stdio: ["ignore", "ignore", "inherit"] });
  console.log("기준 화면 찍는 중…"); shoot(OLD, A);
  console.log("지금 화면 찍는 중…"); shoot(ROOT, B);
} finally { git("worktree", "remove", "--force", OLD) }

const files = readdirSync(B).filter(f => f.endsWith(".png") && !f.includes("-full") && !f.startsWith("splash"));
const browser = await chromium.launch(); const p = await browser.newPage();
const url = f => "data:image/png;base64," + readFileSync(f).toString("base64");
let bad = 0;
for (const f of files) {
  if (!existsSync(path.join(A, f))) { console.log(`  + ${f} (새 화면)`); continue }
  const r = await p.evaluate(async ([ua, ub]) => {
    const load = u => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = u });
    const [a, b] = await Promise.all([load(ua), load(ub)]), w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
    const px = im => { const c = new OffscreenCanvas(w, h), x = c.getContext("2d"); x.drawImage(im, 0, 0); return x.getImageData(0, 0, w, h).data };
    const da = px(a), db = px(b); let n = 0;
    const c = document.createElement("canvas"); c.width = w * 3; c.height = h; const x = c.getContext("2d");
    x.drawImage(a, 0, 0); x.drawImage(b, w, 0); x.globalAlpha = .35; x.drawImage(b, w * 2, 0); x.globalAlpha = 1; x.fillStyle = "#ff0000";
    for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) { n++; const k = i / 4; x.fillRect(w * 2 + k % w, Math.floor(k / w), 1, 1) }
    return { n, png: n ? c.toDataURL("image/png") : null };
  }, [url(path.join(A, f)), url(path.join(B, f))]);
  if (r.n) { bad++; console.log(`  ≠ ${f}: ${r.n}픽셀 다름`); writeFileSync(path.join(OUT, f), Buffer.from(r.png.split(",")[1], "base64")) }
}
await browser.close();
console.log(bad ? `\n${bad}개 화면이 달라졌어요 → shots/diff/ 에서 확인` : `\n${files.length}개 화면 모두 같아요`);
