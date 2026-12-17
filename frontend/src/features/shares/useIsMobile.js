// 모바일(767px 이하) 여부. 승인 패널을 Dialog 또는 BottomSheet로 고르는 데만 쓴다 (WF 5절)
import { useEffect, useState } from 'react';

const QUERY = '(max-width: 767px)';

export function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = (e) => setMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return mobile;
}
