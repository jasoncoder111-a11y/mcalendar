// 미디어 쿼리 일치 여부. 모바일 폭(767px 이하)과 터치 환경(pointer: coarse) 판단에 쓴다
import { useEffect, useState } from 'react';

export const MOBILE_QUERY = '(max-width: 767px)';
export const COARSE_QUERY = '(pointer: coarse)';

export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
