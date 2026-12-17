// 공유 범위 조회 API (FE-07). 사용자·카테고리 선택 패널의 데이터다 (WF 3.2)
import { request } from './client.js';

// 응답: [{ owner: { id, email }, isOwn, categories: [{ id, name, isDefault }] }] (자신이 첫 항목)
export const listVisibleCategories = () => request('GET', '/visible-categories');
