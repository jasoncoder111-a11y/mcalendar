// 공유 범위 규칙 (PR-11, VR-01~VR-03). DB 없이 판정한다

// BR-10, FR-13의 2번: 이유 메시지는 1~200자 (앞뒤 공백 제외, 문자 단위)
export const REASON_MAX_LENGTH = 200;
export function isReasonValid(reason) {
  if (typeof reason !== 'string') return false;
  const length = [...reason.trim()].length;
  return length >= 1 && length <= REASON_MAX_LENGTH;
}

// FR-13의 3~4번, Q-05, Q-06, Q-19: 새 요청을 막는 사유. 없으면 null
export function findShareRequestBlocker({ requesterId, ownerId, hasPendingRequest, hasActiveShare }) {
  if (requesterId === ownerId) return 'SHARE_REQUEST_SELF'; // Q-19
  if (hasPendingRequest) return 'SHARE_REQUEST_ALREADY_PENDING'; // Q-05
  if (hasActiveShare) return 'SHARE_ALREADY_ACTIVE'; // Q-06
  return null;
}

// 6절 상태도: 요청은 pending에서만 approved, rejected, withdrawn으로 바뀐다 (SH-03, Q-05, Q-13)
const REQUEST_TRANSITIONS = Object.freeze({ pending: Object.freeze(['approved', 'rejected', 'withdrawn']) });
export const canTransitionRequest = (from, to) => (REQUEST_TRANSITIONS[from] ?? []).includes(to);

// 요청 처리의 행위자와 전이 대상 (FR-13의 6번, FR-14의 4번)
const REQUEST_ACTIONS = Object.freeze({
  approve: { role: 'owner', to: 'approved' },
  reject: { role: 'owner', to: 'rejected' },
  withdraw: { role: 'requester', to: 'withdrawn' },
});

// 공유 요청 처리 판정. 당사자가 아니면 404(존재를 드러내지 않음), 역할이 다르면 403, 이미 처리됐으면 409 (PR-10, PR-32)
export function judgeShareRequestAction(request, userId, action) {
  const { role, to } = REQUEST_ACTIONS[action];
  if (!request || (request.requesterId !== userId && request.ownerId !== userId)) return 'SHARE_REQUEST_NOT_FOUND';
  if ((role === 'owner' ? request.ownerId : request.requesterId) !== userId) return 'SHARE_REQUEST_FORBIDDEN';
  if (!canTransitionRequest(request.status, to)) return 'SHARE_REQUEST_ALREADY_PROCESSED';
  return null;
}

// 6절 상태도: 공유는 active에서만 ended로 바뀌고 되살리지 않는다 (SH-02, D-7)
const SHARE_ACTIONS = Object.freeze({
  cancel: 'requester', // BR-13 요청자의 취소
  stop: 'owner', // BR-13 소유자의 중단
  changeCategories: 'owner', // Q-06, FR-17
});

// 공유 처리 판정. 당사자가 아니면 404, 역할이 다르면 403, 종료된 공유면 409 (FR-16의 3~4번, FR-17, PR-10)
export function judgeShareAction(share, userId, action) {
  const role = SHARE_ACTIONS[action];
  if (!share || (share.requesterId !== userId && share.ownerId !== userId)) return 'SHARE_NOT_FOUND';
  if ((role === 'owner' ? share.ownerId : share.requesterId) !== userId) return 'SHARE_FORBIDDEN';
  if (share.status !== 'active') return 'SHARE_ALREADY_ENDED';
  return null;
}

// BR-11: 승인에는 카테고리가 하나 이상 필요하다. Q-06: 공유 중인 공유에서 모든 카테고리를 뺄 수 없다
export const hasAnyCategory = (categoryIds) => categoryIds.length > 0;

// 공유 카테고리 변경의 추가·제외 목록 (FR-17의 1번)
export function diffSharedCategories(currentIds, nextIds) {
  const current = new Set(currentIds);
  const next = new Set(nextIds);
  return {
    added: [...next].filter((id) => !current.has(id)),
    removed: [...current].filter((id) => !next.has(id)),
  };
}
