// 안 쓰는 코드 찾기 (배포 안 됨)
//   node tools/dead-code.mjs
// index.html · css/app.css · js/*.js 를 함께 보고 다음을 찾아 알려 준다. 찾은 것을 바로 지우지는 말고 하나씩 확인할 것
//  1) 선언만 있고 어디서도 안 부르는 함수·변수
//  2) $("id")로 찾는데 화면에 없는 id
//  3) CSS 클래스인데 HTML·JS 어디에도 안 나오는 것
// 주의: 문자열을 이어 붙여 만드는 이름(예: "r"+scoreCls, `w-${tone}`, `p${par}`)은 안 쓰는 것처럼 보일 수 있다 → KEEP에 적어 둔다
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const read = n => readFileSync(path.join(ROOT, n), "utf8");
const html = read("index.html"), css0 = read("css/app.css");
const js = readdirSync(path.join(ROOT, "js")).map(n => read("js/" + n)).join("\n");
const s = html + "\n" + js;   // 이름이 쓰였는지 셀 때 보는 곳 (CSS 제외)
const KEEP = new Set(["ru", "rp", "rk", "rd", "rt", "w-blue", "w-gold", "w-gray", "w-green", "p3", "p4", "p5"]);
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const count = (name, text, word = "[\\w$]") => (text.match(new RegExp(`(?<!${word})${esc(name)}(?!${word})`, "g")) || []).length;
let found = 0; const say = (k, v) => { found++; console.log(`  ${k}: ${v}`) };

// 1) 함수·변수 (전개 연산자 ...name 도 사용으로 셈)
const names = new Set([...js.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g), ...js.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=/g)].map(m => m[1]));
console.log("1) 선언만 있고 안 쓰는 함수·변수");
for (const n of [...names].sort()) if (n !== "boot" && count(n, s) <= 1) say("미사용", n);
// 2) 없는 id
console.log("2) 화면에 없는 id를 찾는 코드");
const ids = new Set([...s.matchAll(/\bid="([^"$]+)"/g)].map(m => m[1]));
for (const m of new Set([...js.matchAll(/\$\("([\w-]+)"\)/g)].map(m => m[1]))) if (!ids.has(m)) say("없는 id", m);
// 3) CSS 클래스
console.log("3) 안 쓰는 CSS 클래스");
const css = css0.replace(/\/\*[\s\S]*?\*\//g, ""), rest = s;
const cls = new Set();
for (const [, sel] of css.matchAll(/([^{}]+)\{/g)) if (!sel.trim().startsWith("@")) for (const [, c] of sel.matchAll(/\.([A-Za-z_][\w-]*)/g)) cls.add(c);
for (const c of [...cls].sort()) if (!KEEP.has(c) && !count(c, rest, "[\\w-]")) say("안 쓰는 클래스", c);
console.log(found ? `\n${found}개 확인 필요` : "\n안 쓰는 코드 없음");
