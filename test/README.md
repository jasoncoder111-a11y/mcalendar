# E2E 테스트 (Playwright MCP)

- `desktop/`(1280px), `mobile/`(360px 터치): `E2E-report.md` 보고서, `screenshots/` 캡처, `results/` 단계별 결과 JSON
- `scripts/src/`: 공통 `prelude.js`와 파트별 시나리오(`partA`~`partD`), `build.sh <part>`로 화면 크기별 스크립트를 `scripts/built/`에 만든다
- 실행: `node scripts/collector.mjs`(결과 수집기, 포트 3999)를 띄운 뒤 Playwright MCP `browser_run_code_unsafe`의 `filename`에 `test/scripts/built/<desktop|mobile>-<part>.js`를 지정, 끝나면 `node scripts/make-report.mjs`로 보고서 생성
- 전제: 백엔드(3000)와 프론트엔드(5173)가 개발 모드로 떠 있어야 한다. 실행마다 `e2e-*@example.com` 사용자가 개발 DB에 남는다
