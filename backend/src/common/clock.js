// 기준 시간대(APP_TIMEZONE)의 오늘 날짜 (FR-06의 4번, P-02). 테스트는 now를 주입한다
export function createClock(timezone, now = () => new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  return { today: () => formatter.format(now()) }; // YYYY-MM-DD
}
