const { U, p: B } = await newUserPage('b3'); cur = B; const D = U.def.id;
const fill = async (o) => { if (o.title !== undefined) await B.locator('#sf-title').fill(o.title); if (o.start) await B.locator('#sf-start-date').fill(o.start); if (o.end) await B.locator('#sf-end-date').fill(o.end); if (o.st !== undefined) await B.locator('#sf-start-time').fill(o.st); if (o.et !== undefined) await B.locator('#sf-end-time').fill(o.et); if (o.rec) await B.locator('#sf-recurrence').selectOption({ label: o.rec }); if (o.recEnd !== undefined) await B.locator('#sf-recurrence-end').fill(o.recEnd); };
const recOptions = await (async () => { await B.goto(WEB + '/schedules/new'); await B.locator('#sf-recurrence').waitFor(); return B.locator('#sf-recurrence option').allInnerTexts(); })();
const label = (re) => recOptions.find((t) => re.test(t));
const WEEKLY = label(/주/), MONTHLY = label(/월/);
// ---- SC-10
await step('SC-10', `반복 선택지 확인(${recOptions.join(', ')})`, async () => !!WEEKLY && !!MONTHLY);
await step('SC-10', "'매주' 반복(종료일 없음) 저장 → 일정은 한 건", async () => {
  await B.goto(WEB + '/schedules/new'); await fill({ title: '주간반복', start: add(T, -14), end: add(T, -14), st: '10:00', et: '11:00', rec: WEEKLY }); await B.screenshot({ path: `${dir}/SC-10-01-recurrence-form.png` }); R.push({ sc: 'SC-10', name: '(캡처) 반복 일정 입력', ok: true, note: '', file: 'SC-10-01-recurrence-form.png' });
  await B.getByRole('button', { name: '저장' }).click(); await waitOff(B, /schedules\/new/); return (await gets(U.token)).filter((s) => s.title === '주간반복').length === 1;
});
await step('SC-10', '반복 종료일(12/31류) 지정 저장', async () => { await B.goto(WEB + '/schedules/new'); await fill({ title: '끝있는반복', start: T, end: T, rec: WEEKLY, recEnd: add(T, 13) }); await B.getByRole('button', { name: '저장' }).click(); await waitOff(B, /schedules\/new/); return (await byTitle(U.token, '끝있는반복')).recurrenceEndDate === add(T, 13); });
await step('SC-10', "1월 31일 '매월' 일정 → 2월에는 28일에 나타난다(Q-04)", async () => {
  await B.goto(WEB + '/schedules/new'); await fill({ title: '월말반복', start: '2027-01-31', end: '2027-01-31', rec: MONTHLY }); await B.getByRole('button', { name: '저장' }).click(); await waitOff(B, /schedules\/new/);
  await B.goto(WEB + '/calendar?view=month&date=2027-02-15'); await B.waitForTimeout(900); const n = await B.locator('.mv [data-date="2027-02-28"] .chip').count(); return n > 0 ? '2027-02-28에 표시' : false;
}, '02-monthly-feb28');
await step('SC-10', '예외: 8일짜리 매주 반복 거부', async () => { await B.goto(WEB + '/schedules/new'); await fill({ title: '긴반복', start: T, end: add(T, 7), rec: WEEKLY }); await B.getByRole('button', { name: '저장' }).click(); return await txt(B, '한 회차의 길이가 반복 주기보다 깁니다'); }, '03-recurrence-too-long');
await step('SC-10', '예외: 반복 종료일이 시작일자보다 빠르면 거부', async () => { await B.goto(WEB + '/schedules/new'); await fill({ title: '종료일오류', start: T, end: T, rec: WEEKLY, recEnd: add(T, -3) }); await B.getByRole('button', { name: '저장' }).click(); return await txt(B, '반복 종료일은 시작일자보다 빠를 수 없'); }, '04-recurrence-end-before');
await step('SC-10', '예외: 반복이 없으면 반복 종료일 입력칸이 보이지 않는다', async () => { await B.goto(WEB + '/schedules/new'); return (await B.locator('#sf-recurrence-end').count()) === 0; });
const rec = await byTitle(U.token, '주간반복');
await step('SC-10', '반복 일정 수정 저장 → "반복 일정 전체에 적용됩니다" 확인, 취소하면 불변', async () => {
  await B.goto(WEB + '/list'); await B.getByText('주간반복').locator('visible=true').first().click(); await B.locator('#sf-title').waitFor(); await B.locator('#sf-title').fill('주간반복-수정'); await B.getByRole('button', { name: '저장' }).click();
  const dlg = await txt(B, '반복 일정 전체에 적용됩니다'); await B.screenshot({ path: `${dir}/SC-10-05-confirm-dialog.png` }); R.push({ sc: 'SC-10', name: '(캡처) 반복 전체 적용 확인 대화상자', ok: dlg, note: '', file: 'SC-10-05-confirm-dialog.png' });
  await B.getByRole('dialog').getByRole('button', { name: '취소' }).click(); await B.waitForTimeout(500); const unchanged = (await byTitle(U.token, '주간반복')) !== undefined;
  await B.getByRole('button', { name: '저장' }).click(); await B.getByRole('dialog').getByRole('button', { name: '확인' }).click(); await waitOff(B, /\/schedules\/\d+/); return dlg && unchanged && !!(await byTitle(U.token, '주간반복-수정'));
});
if (!M) {
  await step('SC-10', '캘린더에서 반복 회차 드래그 → 확인 대화상자, 취소하면 원위치', async () => {
    await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(900); const src = (await B.locator('.mv .chip', { hasText: '주간반복' }).count()) ? B.locator('.mv .chip', { hasText: '주간반복' }).first() : null;
    await src.dragTo(B.locator(`.mv [data-date="${add(T, 9)}"]`)); const dlg = await txt(B, '반복 일정 전체에 적용됩니다'); await B.screenshot({ path: `${dir}/SC-10-06-drag-confirm.png` }); R.push({ sc: 'SC-10', name: '(캡처) 반복 회차 드래그 확인', ok: dlg, note: '', file: 'SC-10-06-drag-confirm.png' });
    await B.getByRole('dialog').getByRole('button', { name: '취소' }).click(); await B.waitForTimeout(600); return dlg && (await byTitle(U.token, '주간반복-수정')).startDate === add(T, -14);
  });
}
// ---- SC-11
await sched(U.token, { title: '매주하루', startDate: add(T, -14), endDate: add(T, -14), categoryId: D, recurrence: 'weekly' });
await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(900);
await step('SC-11', '월뷰: 조회 범위의 모든 회차가 나타난다', async () => { const ds = [add(T, -14), add(T, -7), T, add(T, 7)]; const ns = []; for (const d of ds) ns.push(await B.locator(`.mv [data-date="${d}"] .chip`).count()); return ns.every((n) => n > 0) ? `회차 ${ds.length}개 표시` : `칩 수 ${ns.join('/')}`; }, '01-recurring-month');
await step('SC-11', '목록에는 한 건만 나타난다', async () => { await B.goto(WEB + '/list'); await B.waitForTimeout(700); return (await B.getByText('매주하루').locator('visible=true').count()) === 1; }, '02-list-one-row');
await step('SC-11', '기간 지정: 회차와 겹치지 않으면 제외, 겹치면 한 건', async () => {
  await openFilter(B); await B.getByLabel('기간 시작일').locator('visible=true').fill(add(T, 1)); await B.getByLabel('기간 종료일').locator('visible=true').fill(add(T, 3)); await B.waitForTimeout(600); const none = (await B.getByText('매주하루').locator('visible=true').count()) === 0;
  await B.getByLabel('기간 시작일').locator('visible=true').fill(add(T, -8)); await B.getByLabel('기간 종료일').locator('visible=true').fill(add(T, -6)); await B.waitForTimeout(600); const one = (await B.getByText('매주하루').locator('visible=true').count()) === 1; await closeFilter(B); return none && one;
});
await step('SC-11', '목록의 반복 일정 행은 완료 체크가 비활성', async () => { await B.goto(WEB + '/list'); await B.waitForTimeout(600); return await rowOf(B, '매주하루').getByRole('checkbox').isDisabled(); });
await step('SC-11', '목록에서 연 일정 화면에 "캘린더에서 회차를 선택해 완료합니다" 안내', async () => { await B.getByText('매주하루').locator('visible=true').first().click(); await B.locator('#sf-title').waitFor(); return await txt(B, '반복 일정은 캘린더에서 회차를 선택해 완료합니다'); }, '03-list-form-hint');
await step('SC-11', '캘린더에서 한 회차(T-7) 완료 → 그 회차만 "✓ 완료"', async () => {
  await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(900); await B.locator(`.mv [data-date="${add(T, -7)}"] .chip`).first().click();
  if (M) { await B.waitForTimeout(400); await B.locator('.agenda__row').first().click().catch(() => {}); }
  await B.locator('#sf-title').waitFor(); await B.screenshot({ path: `${dir}/SC-11-04-occurrence-form.png` }); R.push({ sc: 'SC-11', name: '(캡처) 회차 화면', ok: true, note: '', file: 'SC-11-04-occurrence-form.png' });
  await B.getByLabel(/회차 완료/).click(); await B.waitForTimeout(1000); await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(900);
  const done = (await B.locator(`.mv [data-date="${add(T, -7)}"] .chip--done, .mv [data-date="${add(T, -7)}"] .chip__done`).count()) > 0; const other = (await B.locator(`.mv [data-date="${T}"] .chip--done`).count()) === 0; return done && other;
}, '05-occurrence-done');
await step('SC-11', '목록 상태: 지난 회차 미완료 표시, 상태 필터 기한 경과에 포함', async () => {
  await B.goto(WEB + '/list'); await B.waitForTimeout(700); const t = await rowOf(B, '매주하루').innerText(); await openFilter(B); await B.getByRole('checkbox', { name: '기한 경과' }).locator('visible=true').check(); await closeFilter(B); await B.waitForTimeout(600);
  return t.includes('지난 회차 미완료') && (await B.getByText('매주하루').locator('visible=true').count()) === 1 ? t.replace(/\s+/g, ' ') : false;
}, '06-list-overdue-occurrence');
await B.context().close();
await save(); return { saved: R.length, fail: R.filter((r) => r.ok === false).map((r) => r.sc + ' ' + r.name + ' ' + r.note) };
