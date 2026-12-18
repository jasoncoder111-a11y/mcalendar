// 사용: node make-report.mjs  → test/desktop/E2E-report.md, test/mobile/E2E-report.md (결과 JSON과 스크린샷 기반)
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const parts = ['partA', 'partB1', 'partB2', 'partB3', 'partC', 'partD'];
const TITLES = { 'SC-01': '가입과 첫 로그인', 'SC-02': '로그인 실패·비로그인 접근·토큰·로그아웃', 'SC-03': '카테고리 추가·수정·삭제', 'SC-04': '일정 등록', 'SC-05': '일정 조회·수정·삭제', 'SC-06': '완료 처리와 상태', 'SC-07': '목록 필터와 정렬', 'SC-08': '캘린더 조회와 구분 표시', 'SC-09': '드래그 앤드 드롭(모바일은 터치 동작)', 'SC-10': '반복 일정 등록과 변경', 'SC-11': '반복 일정 표시와 회차 완료', 'SC-12': '공유 요청', 'SC-13': '공유 승인·거절', 'SC-14': '공유된 일정 조회', 'SC-15': '공유 카테고리 변경', 'SC-16': '공유 취소·중단', 'SC-17': '권한 위반(화면 없이 직접 요청)', 'SC-18': '반응형 화면', '엣지': '엣지 케이스', '화면 모드': '다크 모드' };
const FINDINGS = fs.readFileSync(path.join(import.meta.dirname, 'findings.md'), 'utf8');
for (const vp of ['desktop', 'mobile']) {
  const all = []; for (const p of parts) { const f = path.join(root, vp, 'results', `${p}.json`); if (fs.existsSync(f)) all.push(...JSON.parse(fs.readFileSync(f, 'utf8'))); }
  const steps = all.filter((r) => !r.name.startsWith('(캡처)')); const caps = all.filter((r) => r.name.startsWith('(캡처)'));
  const pass = steps.filter((r) => r.ok === true).length, fail = steps.filter((r) => r.ok === false).length, skip = steps.filter((r) => r.ok === null).length;
  const scs = [...new Set(all.map((r) => r.sc))];
  const mark = (r) => (r.ok === true ? '✅' : r.ok === false ? '❌' : '⏭️');
  const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const isM = vp === 'mobile';
  let md = `# TCalendar E2E 테스트 보고서 — ${isM ? '모바일(360×740, 터치)' : '데스크톱(1280×800)'}\n\n`;
  md += `| 항목 | 내용 |\n|---|---|\n| 수행 일자 | 2026-12-18 (앱 기준일 = 한국 시간 오늘) |\n| 도구 | Playwright MCP (\`browser_run_code_unsafe\`), Chromium |\n| 대상 | 프론트엔드 http://localhost:5173, 백엔드 http://localhost:3000 (개발 모드, 개발 DB) |\n| 화면 | ${isM ? '너비 360px, 터치·모바일 에뮬레이션(isMobile, hasTouch, 배율 2)' : '너비 1280px, 마우스'} |\n| 기준 문서 | docs/3-user-scenario.md v0.11 (SC-01~SC-18), docs/4-wireframes.md v0.10 |\n| 스크립트 | test/scripts/src/*.js (공통 prelude + 파트별), 결과는 test/${vp}/results/*.json |\n| 데이터 | 실행마다 새 사용자(이메일 \`e2e-${vp}-*@example.com\`)를 만들어 사용. 일정은 설정 단계만 API로 넣고 검증 동작은 화면으로 수행 |\n\n`;
  md += `## 1. 요약\n\n| 구분 | 건수 |\n|---|---|\n| 전체 단계 | ${steps.length} |\n| ✅ 통과 | ${pass} |\n| ❌ 실패 | ${fail} |\n| ⏭️ 건너뜀 | ${skip} |\n| 스크린 캡처 | ${new Set(all.filter((r) => r.file).map((r) => r.file)).size}장 |\n\n`;
  md += `**결과: ${fail === 0 ? '실패 없음' : `실패 ${fail}건`}**. 건너뜀은 아래 4절에 사유를 적었다.\n\n`;
  md += `| 시나리오 | 이름 | 통과 | 실패 | 건너뜀 |\n|---|---|---|---|---|\n`;
  for (const sc of scs) { const s = steps.filter((r) => r.sc === sc); md += `| ${sc} | ${TITLES[sc] || ''} | ${s.filter((r) => r.ok === true).length} | ${s.filter((r) => r.ok === false).length} | ${s.filter((r) => r.ok === null).length} |\n`; }
  md += `\n## 2. 시나리오별 결과와 스크린샷\n\n`;
  for (const sc of scs) {
    md += `### ${sc} ${TITLES[sc] || ''}\n\n| 결과 | 단계 | 비고 |\n|---|---|---|\n`;
    for (const r of all.filter((x) => x.sc === sc && !x.name.startsWith('(캡처)'))) md += `| ${mark(r)} | ${esc(r.name)} | ${esc(r.note)} |\n`;
    const files = [...new Set(all.filter((x) => x.sc === sc && x.file).map((x) => ({ f: x.file, n: x.name.replace('(캡처) ', '') })).map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x));
    if (files.length) { md += `\n`; for (const x of files) md += `**${esc(x.n)}**\n\n![${x.f}](screenshots/${x.f})\n\n`; }
    md += `\n`;
  }
  md += `## 3. 실패 항목\n\n${fail === 0 ? '없음.\n' : steps.filter((r) => r.ok === false).map((r) => `- ${r.sc} ${r.name}: ${r.note || '(검증 조건 불충족)'}`).join('\n') + '\n'}\n`;
  md += `## 4. 건너뜀·검증 한계\n\n${steps.filter((r) => r.ok === null).map((r) => `- ${r.sc} ${r.name}: ${r.note}`).join('\n') || '없음'}\n\n${FINDINGS}\n`;
  fs.writeFileSync(path.join(root, vp, 'E2E-report.md'), md); console.log(vp, { steps: steps.length, pass, fail, skip, caps: caps.length });
}
