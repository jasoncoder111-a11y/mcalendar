// API 주소는 VITE_API_BASE_URL만 쓴다. 코드에 주소를 적지 않는다 (PR-28)
const base = import.meta.env.VITE_API_BASE_URL;
if (!base) throw new Error('VITE_API_BASE_URL이 설정되지 않았습니다 (frontend/.env.example 참고)');

export const API_BASE_URL = base.replace(/\/+$/, '');
// 헬스 체크는 버전 경로 밖(/api/health)에 있다
export const HEALTH_URL = new URL('../health', `${API_BASE_URL}/`).toString();
