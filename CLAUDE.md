# 나의 골프 스코어북 — Claude Code 작업 메모

아이폰 홈 화면에서 쓰는 개인용 골프 스코어북 PWA. 자세한 기능·데이터 설명은 `README.md`, 디자인 기준은 `design/v3/HANDOFF.md`.

## 구조
- 빌드 도구 없음. `index.html`(화면 틀) + `css/app.css` + `js/*.js`(기능별, 적힌 순서대로 실행·전역 공간 공유). 외부 라이브러리는 Firebase·글꼴(Pretendard)만.
- 파일 사이에서 맨 위(top-level)에서 바로 실행되는 코드는 **앞 파일 것만** 쓸 수 있다(뒤 파일의 const는 아직 없음). 시작 코드는 `js/app.js`(맨 마지막)에.
- 새 js 파일은 `index.html` 아래 `<script defer src="js/이름.js?v=NN">`로 넣는다(sw.js는 index.html을 읽어 자동 캐시).
- 버전은 `node tools/bump.mjs` 한 번으로 올린다(APP_VERSION·sw.js 캐시 이름·css/js 주소 ?v= 를 함께).
- `sw.js`: 오프라인 캐시. `firebase-config.js`: 공개되어도 되는 Firebase 웹 설정(진짜 비밀 아님).
- `tools/`: 개발용 점검 도구(배포 안 됨). `tools/ics-worker/`: Cloudflare Worker(캘린더 .ics).

## 꼭 지킬 것
- 사용자와는 한국어로, 쉬운 말로. 코드 주석도 한국어.
- **저장 형식 변경 금지**: 새 기능은 기존 라운드·코스 데이터로 계산. 기기 전용 값만 `localStorage`.
- 라운드 중 입력 속도가 최우선: 평범한 홀은 "다음 홀" 한 번. 연출이 입력을 막으면 안 됨.
- 좌타 기준(구질·방향). 9홀 라운드는 통계에서 제외.
- 애니메이션은 transform/opacity만, `prefers-reduced-motion`이면 생략. 라이트/다크 모두, 폭 360–430px(갤럭시 360px 포함), 터치 44px 이상.
- 화면을 바꾸는 요청은 **시안(스크린샷)을 먼저** 보여 주고 확인받은 뒤 반영.
- 기본 코스(골프장) 추가는 `docs/course-add.md` 절차와 `docs/course-todo.md` 진행표를 따른다(한 번에 한 묶음씩, `CLUB_LOC` 좌표 함께, `node tools/course-check.mjs`). `COURSES_SEED_VERSION`은 이미 있는 코스의 파·거리를 고칠 때만 1 올림. ChatGPT 등 다른 AI용 안내는 `AGENTS.md`.

## 코드가 늘어지지 않게
- **바꾸면 옛것은 지운다**: 기능·디자인을 바꾸면 옛 코드(함수·CSS·HTML·localStorage 키)를 같은 커밋에서 지운다. 시안에서 탈락한 안도 남기지 않는다.
- **만들기 전에 찾는다**: 비슷한 함수·스타일이 있으면 그걸 고쳐 쓴다. 같은 코드를 복사해 두 번 쓰지 않는다(두 번째부터는 함수로 묶기).
- **기능 하나는 한곳에**: 새 기능의 JS는 `/* ---------- 기능 이름 ---------- */` 머리 주석 아래 한 덩어리로, CSS도 한곳에 모은다.
- **정리 주기**: 버전이 10 오를 때마다(v130, v140…) `node tools/dead-code.mjs`와 겹친 코드 정리를 한 번 하고 `shot-diff`로 화면이 그대로인지 확인한다.

## 점검
```sh
node tools/flow-test.mjs        # 홀 입력 흐름 회귀 테스트
node tools/calc-check.mjs       # 분석 숫자 손계산 대조
node tools/course-check.mjs     # 기본 코스 자료 형식·좌표 점검
node tools/shot.mjs shots --only=home,stats   # 화면 스크린샷 (라이트/다크)
node tools/dead-code.mjs        # 안 쓰는 함수·CSS·id 찾기
node tools/shot-diff.mjs [기준=origin/main]   # 기준 커밋과 모든 화면 픽셀 비교 (정리 뒤 화면이 그대로인지)
```

## 배포
`main`에 푸시하면 GitHub Pages로 자동 배포된다. 절차는 `/deploy` 스킬(`.claude/skills/deploy/SKILL.md`)을 따른다.

## 비밀 파일
`.env`·키 파일(`*.pem`, `*.key`, `.dev.vars`, 서비스 계정 JSON 등)은 커밋·삭제하지 않는다.
`.claude/hooks/guard-secrets.py`가 Bash의 `git add`/`git commit`/`rm` 등을 검사해 막는다.
