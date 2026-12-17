// SC-17 공용 픽스처 (PR-25): 사용자 A, B, C. B가 '업무'만 A에게 공유한다(공유 요청·승인 API로 만든다)
import { createApi } from './api.js';

export const SC17_TITLES = Object.freeze({ bWork: 'B업무일정', bWeekly: 'B주간회의', bPrivate: 'B개인비밀', aOwn: 'A일정' });
export const SC17_PRIVATE_CATEGORY = 'B개인카테고리';

export async function createSc17Fixture(app) {
  const api = createApi(app);
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const bWork = await api.category(b, '업무');
  const bPrivate = await api.category(b, SC17_PRIVATE_CATEGORY);
  const bWorkSchedule = await api.schedule(b, { title: SC17_TITLES.bWork, categoryId: bWork, startTime: '10:00', endTime: '11:00' });
  const bWeekly = await api.schedule(b, { title: SC17_TITLES.bWeekly, categoryId: bWork, startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  const bPrivateSchedule = await api.schedule(b, { title: SC17_TITLES.bPrivate, categoryId: bPrivate });
  const aSchedule = await api.schedule(a, { title: SC17_TITLES.aOwn });
  const share = await api.share(a, b, [bWork]);
  return { api, a, b, c, bWork, bPrivate, bWorkSchedule, bWeekly, bPrivateSchedule, aSchedule, share, shareRequestId: share.shareRequestId };
}
