// 버전 올리기 (배포 안 됨)
//   node tools/bump.mjs        → 지금 버전 +1 (예: v131 → v132)
// 한 번에 바꾸는 곳: js/seed-data.js의 APP_VERSION, sw.js의 캐시 이름, index.html의 css·js 주소 뒤 ?v=숫자
// (셋이 어긋나면 폰의 홈 화면 앱이 옛 파일과 새 파일을 섞어 열 수 있다)
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const f = n => path.join(ROOT, n);
const ver = readFileSync(f("js/seed-data.js"), "utf8").match(/const APP_VERSION = "v(\d+)"/)[1];
const next = +ver + 1;
const edit = (n, re, to) => { const s = readFileSync(f(n), "utf8"), t = s.replace(re, to); if (s === t) throw new Error(`${n}: 버전을 못 찾음`); writeFileSync(f(n), t) };
edit("js/seed-data.js", `const APP_VERSION = "v${ver}"`, `const APP_VERSION = "v${next}"`);
edit("sw.js", `golf-scorebook-v${ver}"`, `golf-scorebook-v${next}"`);
edit("index.html", /(\.(?:css|js))\?v=\d+/g, `$1?v=${next}`);
console.log(`v${ver} → v${next}`);
