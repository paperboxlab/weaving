# 엮다 · Weaving Note

<img src="./public/weave-wordmark.svg" alt="엮다 글자 로고" width="120">

엮다는 브라우저에서 원고지 위에 한 칸씩 글을 써 내려가는 편집기입니다. 초안을 버전으로 보관하고, 완성한 글은 TXT 파일로 저장하거나 읽기 전용 링크로 공유할 수 있습니다.

[엮다에서 글쓰기](https://paperboxlab.github.io/weaving/)

## 주요 기능

- 100자·200자·400자 원고지에 직접 입력하고, 분량에 따라 페이지를 이어서 작성합니다.
- 문단 들여쓰기, 문장부호 배치, 숫자와 소문자 영문 묶어 쓰기 등 원고지 표기 규칙을 설정할 수 있습니다.
- `⌘F` 또는 `Ctrl+F`로 원고 전체를 검색합니다.
- 브라우저 자동저장, 버전 보관 및 복원, UTF-8 TXT 저장과 불러오기를 지원합니다.
- 브라우저의 음성 합성으로 원고를 낭독할 수 있습니다. 인쇄 시에는 원고지 전용 레이아웃을 사용합니다.

## 원고 저장과 공유

자동저장 원고, 저장된 버전, 설정은 사용 중인 브라우저에 저장됩니다. 기기 간 동기화는 제공되지 않으며, 사이트 데이터를 지우면 저장한 내용도 삭제됩니다. 원고를 백업하거나 다른 기기에서 이어 쓰려면 TXT 파일로 저장해 두세요. TXT 파일에는 본문만 담깁니다.

엮다는 사용자가 작성한 원고를 수집하거나 영리 목적으로 이용하지 않습니다. 공유 링크에는 원고 내용이 포함되므로 링크를 받은 사람은 원고를 읽거나 링크를 다시 전달할 수 있습니다.

## 로컬에서 실행하기

Node.js 24 LTS를 권장합니다.

```sh
npm ci
npm run dev
```

`npm run build`로 정적 파일을 `dist/`에 생성하고, `npm run preview`로 빌드 결과를 확인할 수 있습니다. GitHub Pages에는 `dist/`를 배포합니다.

## 테스트

```sh
npm run lint
npm test
npm run test:coverage
npx playwright install chromium
npm run test:e2e
```

Vitest와 DOM Testing Library로 원고지 배치 규칙, 저장, 화면 동작을 검증합니다. Playwright는 Chromium에서 편집·검색·자동저장, 버전 복원, TXT 저장과 불러오기, 공유 링크 열기를 확인합니다. 커버리지 보고서는 `coverage/index.html`에 생성됩니다.

## 프로젝트 구조

| 경로 | 내용 |
|---|---|
| `src/editor/` | 원고지 배치 모델, 편집 컨트롤러, 격자 렌더링 |
| `src/features/` | 검색, 설정, 파일, 공유, 버전 관리, 낭독 |
| `src/storage/` | 원고와 버전의 브라우저 저장 |
| `src/styles/` | BEM 컴포넌트 스타일, 공통 버튼과 모달, 인쇄 스타일 |
| `src/i18n/ko.json` | 한국어 UI 문구 |
| `src/i18n/ko/` | 시작 화면 예시 산문 |
| [`CHANGELOG.md`](CHANGELOG.md) | 업데이트 소식 |
| `tests/` | Vitest 및 Playwright 테스트 |

## 예시 산문과 저작권

시작 화면의 예시 산문에는 CC BY 4.0이 적용됩니다. 사용자가 작성한 원고의 권리는 각 작성자에게 있습니다. [CC BY 4.0 저작자표시](https://creativecommons.org/licenses/by/4.0/deed.ko)
