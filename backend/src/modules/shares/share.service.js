// 공유 요청·승인·거절·철회, 공유 조회·취소·중단·카테고리 변경, 필터용 공유 범위 (FR-13~FR-17, BR-10~BR-13, SH-01~SH-03)
import { AppError } from '../../common/errors.js';
import { maskEmail } from '../../common/mask.js';
import { withTransaction } from '../../db/transaction.js';
import { findUserByEmail, lockUserById } from '../auth/user.repository.js';
import { findCategoriesOwnedBy, listCategoriesWithOwnerByIds } from '../categories/category.repository.js';
import * as repo from './share.repository.js';
import {
  diffSharedCategories, findShareRequestBlocker, hasAnyCategory, isReasonValid, judgeShareAction, judgeShareRequestAction,
} from './share.rules.js';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

// 오류 코드(PR-21)와 상태, 개발자용 메시지. 상태 코드 중 PR-32에 없는 것은 (제안)이다 (U-08)
const ERRORS = {
  SHARE_REQUEST_REASON_INVALID: [400, '이유는 1~200자여야 합니다'], // FR-13의 2번
  SHARE_REQUEST_OWNER_NOT_FOUND: [404, '해당 이메일의 사용자가 없습니다'], // FR-13의 3번
  SHARE_REQUEST_SELF: [400, '자신에게는 공유를 요청할 수 없습니다'], // Q-19
  SHARE_REQUEST_ALREADY_PENDING: [409, '이 상대에게 대기 중인 요청이 있습니다'], // Q-05
  SHARE_ALREADY_ACTIVE: [409, '이미 이 상대의 일정을 공유받고 있습니다'], // Q-06
  SHARE_REQUEST_NOT_FOUND: [404, '공유 요청을 찾을 수 없습니다'],
  SHARE_REQUEST_FORBIDDEN: [403, '이 요청을 처리할 수 있는 사용자가 아닙니다'], // FR-13의 6번, FR-14의 4번
  SHARE_REQUEST_ALREADY_PROCESSED: [409, '이미 처리된 요청입니다'], // FR-14의 4번
  SHARE_CATEGORY_REQUIRED: [400, '카테고리를 하나 이상 선택해야 합니다'], // BR-11
  SHARE_CATEGORY_INVALID: [400, '공유할 수 없는 카테고리가 있습니다'],
  SHARE_LAST_CATEGORY: [400, '마지막 카테고리는 제외할 수 없습니다. 공유를 중단하세요'], // Q-06, FR-17의 2번
  SHARE_NOT_FOUND: [404, '공유를 찾을 수 없습니다'],
  SHARE_FORBIDDEN: [403, '이 공유를 처리할 수 있는 사용자가 아닙니다'], // FR-16의 4번, FR-17
  SHARE_ALREADY_ENDED: [409, '이미 종료된 공유입니다'], // SH-02, FR-16의 3번
};
const fail = (code) => new AppError(ERRORS[code][0], code, ERRORS[code][1]);

// 응답 모양 (허용 필드 목록, PR-30). 이유 메시지는 응답에만 싣고 로그에는 남기지 않는다 (PR-33)
const presentRequest = (r) => ({
  id: r.id,
  requester: { id: r.requesterId, email: r.requesterEmail },
  owner: { id: r.ownerId, email: r.ownerEmail },
  reason: r.reason,
  status: r.status,
  createdAt: r.createdAt,
});
const presentShare = (s, categories) => ({
  id: s.id,
  shareRequestId: s.shareRequestId,
  requester: { id: s.requesterId, email: s.requesterEmail },
  owner: { id: s.ownerId, email: s.ownerEmail },
  status: s.status,
  categories, // 종료된 공유는 빈 배열 (D-6)
  createdAt: s.createdAt,
});

export function createShareService({ pool, logger }) {
  // 거부는 트랜잭션 안에서 던져 롤백한다. 로그는 밖에서 남긴다
  async function run(event, fields, work) {
    try {
      return await withTransaction(pool, work);
    } catch (err) {
      if (err instanceof AppError) logger.warn(`${event}.rejected`, { ...fields, code: err.code });
      throw err;
    }
  }

  // BE-20 FR-13의 1~5번: 요청 보내기. 소유자 행을 잠가 같은 상대의 동시 요청을 순서대로 처리한다 (7-erd.md 3.5 (제안))
  async function createRequest(userId, { ownerEmail, reason }) {
    const request = await run('share_request.create', { userId, ownerEmail: maskEmail(ownerEmail) }, async (tx) => {
      if (!isReasonValid(reason)) throw fail('SHARE_REQUEST_REASON_INVALID');
      const owner = await findUserByEmail(tx, ownerEmail); // Q-10: 정확 일치만
      if (!owner) throw fail('SHARE_REQUEST_OWNER_NOT_FOUND');
      if (owner.id !== userId) await lockUserById(tx, owner.id);
      const blocker = findShareRequestBlocker({
        requesterId: userId,
        ownerId: owner.id,
        hasPendingRequest: owner.id !== userId && await repo.hasPendingRequest(tx, userId, owner.id),
        hasActiveShare: owner.id !== userId && await repo.hasActiveShare(tx, userId, owner.id),
      });
      if (blocker) throw fail(blocker);
      try {
        const id = await repo.insertShareRequest(tx, { requesterId: userId, ownerId: owner.id, reason: reason.trim() });
        return repo.findShareRequestById(tx, id);
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw fail('SHARE_REQUEST_ALREADY_PENDING'); // 동시 요청 (D-11)
        throw err;
      }
    });
    logger.info('share_request.created', { userId, shareRequestId: request.id, ownerId: request.ownerId });
    return presentRequest(request);
  }

  async function listRequests(userId, role) {
    return (await repo.listShareRequests(pool, userId, role)).map(presentRequest);
  }

  // 요청 상태 전이(거절, 철회) 공통. 요청 행을 잠그고 rules로 판정한다 (PR-10, 6절 상태도)
  async function transitRequest(userId, shareRequestId, action, toStatus) {
    const request = await run(`share_request.${action}`, { userId, shareRequestId }, async (tx) => {
      const current = await repo.findShareRequestById(tx, shareRequestId, { lock: true });
      const code = judgeShareRequestAction(current, userId, action);
      if (code) throw fail(code);
      if (!await repo.updateShareRequestStatus(tx, shareRequestId, toStatus)) throw fail('SHARE_REQUEST_ALREADY_PROCESSED');
      return repo.findShareRequestById(tx, shareRequestId);
    });
    logger.info(`share_request.${toStatus}`, { userId, shareRequestId });
    return presentRequest(request);
  }

  // BE-21 FR-14의 1번, BR-11: 승인. 요청 상태 변경, 공유 생성, 공유 카테고리 저장을 한 트랜잭션으로 (PR-13)
  async function approve(userId, shareRequestId, { categoryIds }) {
    const result = await run('share_request.approve', { userId, shareRequestId, categoryCount: categoryIds.length }, async (tx) => {
      const request = await repo.findShareRequestById(tx, shareRequestId, { lock: true });
      const code = judgeShareRequestAction(request, userId, 'approve');
      if (code) throw fail(code);
      if (!hasAnyCategory(categoryIds)) throw fail('SHARE_CATEGORY_REQUIRED');
      const owned = await findCategoriesOwnedBy(tx, userId, categoryIds);
      if (owned.length !== categoryIds.length) throw fail('SHARE_CATEGORY_INVALID');
      if (!await repo.updateShareRequestStatus(tx, shareRequestId, 'approved')) throw fail('SHARE_REQUEST_ALREADY_PROCESSED');
      try {
        const shareId = await repo.insertShare(tx, { shareRequestId, requesterId: request.requesterId, ownerId: userId });
        await repo.insertSharedCategories(tx, shareId, userId, categoryIds);
        return { share: await repo.findShareById(tx, shareId), categories: owned };
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION && err.constraint === 'uq_shares_requester_id_owner_id') throw fail('SHARE_ALREADY_ACTIVE');
        if (err.code === FOREIGN_KEY_VIOLATION) throw fail('SHARE_CATEGORY_INVALID'); // 동시에 삭제된 카테고리
        throw err;
      }
    });
    logger.info('share_request.approved', { userId, shareRequestId, shareId: result.share.id, requesterId: result.share.requesterId, categoryCount: categoryIds.length });
    return presentShare(result.share, result.categories);
  }

  // BE-22 FR-15, WF-08: 공유 중인 공유만. 요청자에게도 승인 카테고리만 보인다 (FR-15의 1번)
  async function listShares(userId, role) {
    const shares = await repo.listActiveShares(pool, userId, role);
    const categories = await repo.listSharedCategoriesByShares(pool, shares.map((s) => s.id));
    return shares.map((s) => presentShare(s, categories.get(s.id)));
  }

  // BE-22 FR-16의 1~4번, Q-11, D-6: 취소(요청자)·중단(소유자)은 공유 전체를 종료한다
  async function endShare(userId, shareId, action) {
    const share = await run(`share.${action}`, { userId, shareId }, async (tx) => {
      const current = await repo.findShareById(tx, shareId, { lock: true });
      const code = judgeShareAction(current, userId, action);
      if (code) throw fail(code);
      if (!await repo.endShare(tx, shareId)) throw fail('SHARE_ALREADY_ENDED');
      return repo.findShareById(tx, shareId);
    });
    logger.info(action === 'cancel' ? 'share.canceled' : 'share.stopped', { userId, shareId, requesterId: share.requesterId, ownerId: share.ownerId });
    return presentShare(share, []);
  }

  // BE-23 FR-17, Q-06: 공유 카테고리를 보낸 목록으로 바꾼다. shares 행을 잠근 뒤 추가·제외한다 (7-erd.md 3.7 (제안))
  async function replaceCategories(userId, shareId, { categoryIds }) {
    const result = await run('share.categories', { userId, shareId, categoryCount: categoryIds.length }, async (tx) => {
      const share = await repo.findShareById(tx, shareId, { lock: true });
      const code = judgeShareAction(share, userId, 'changeCategories');
      if (code) throw fail(code);
      if (!hasAnyCategory(categoryIds)) throw fail('SHARE_LAST_CATEGORY'); // FR-17의 2번: 공유 중단 안내
      const owned = await findCategoriesOwnedBy(tx, userId, categoryIds);
      if (owned.length !== categoryIds.length) throw fail('SHARE_CATEGORY_INVALID');
      const current = (await repo.listSharedCategoriesByShares(tx, [shareId])).get(shareId).map((c) => c.id);
      const { added, removed } = diffSharedCategories(current, categoryIds);
      try {
        await repo.deleteSharedCategories(tx, shareId, removed);
        await repo.insertSharedCategories(tx, shareId, userId, added);
      } catch (err) {
        if (err.code === FOREIGN_KEY_VIOLATION) throw fail('SHARE_CATEGORY_INVALID');
        throw err;
      }
      return { share, categories: owned, added: added.length, removed: removed.length };
    });
    logger.info('share.categories.changed', { userId, shareId, added: result.added, removed: result.removed });
    return presentShare(result.share, result.categories);
  }

  // BE-16 VR-01~VR-03, FR-07의 4번, FR-15의 1번: 필터용 사용자·카테고리. 범위는 findVisibleCategoryIds 하나로 정한다 (PR-11)
  async function listVisibleCategories(userId) {
    const ids = await repo.findVisibleCategoryIds(pool, userId);
    const categories = await listCategoriesWithOwnerByIds(pool, ids);
    const owners = new Map();
    for (const c of categories) {
      if (!owners.has(c.ownerId)) {
        owners.set(c.ownerId, { owner: { id: c.ownerId, email: c.ownerEmail }, isOwn: c.ownerId === userId, categories: [] });
      }
      owners.get(c.ownerId).categories.push({ id: c.id, name: c.name, isDefault: c.isDefault });
    }
    // 자신이 첫 항목, 나머지는 이메일 순 (제안)
    return [...owners.values()].sort((a, b) => (a.isOwn !== b.isOwn ? (a.isOwn ? -1 : 1) : a.owner.email.localeCompare(b.owner.email)));
  }

  return {
    createRequest,
    listRequests,
    approve,
    reject: (userId, id) => transitRequest(userId, id, 'reject', 'rejected'),
    withdraw: (userId, id) => transitRequest(userId, id, 'withdraw', 'withdrawn'),
    listShares,
    cancel: (userId, id) => endShare(userId, id, 'cancel'),
    stop: (userId, id) => endShare(userId, id, 'stop'),
    replaceCategories,
    listVisibleCategories,
  };
}
