// 카테고리 추가·수정·목록·삭제 (FR-02, FR-03, BR-02, BR-03, Q-08, Q-12)
import { badRequest, conflict, notFound } from '../../common/errors.js';
import { withTransaction } from '../../db/transaction.js';
import { moveSchedulesToCategory } from '../schedules/schedule.repository.js';
import { countSharedCategories, findActiveShareIdsByCategory } from '../shares/share.repository.js';
import * as repo from './category.repository.js';
import { hasDuplicateName, isProtectedCategory, judgeCategoryDeletion } from './category.rules.js';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503'; // 공유 카테고리 행이 남은 카테고리의 삭제를 DB가 거부할 때 (D-6)
const PROTECTED_VIOLATION = '23000'; // 트리거가 '기본' 변경을 거부할 때
const duplicate = () => conflict('CATEGORY_NAME_DUPLICATE', '이미 같은 이름의 카테고리가 있습니다');
const immutable = () => badRequest('CATEGORY_DEFAULT_IMMUTABLE', "'기본' 카테고리는 수정하거나 삭제할 수 없습니다");
const categoryNotFound = () => notFound('CATEGORY_NOT_FOUND', '카테고리를 찾을 수 없습니다');

// 삭제 판정 코드(category.rules)를 오류로 바꾼다 (PR-21)
const DELETION_ERRORS = {
  CATEGORY_DEFAULT_IMMUTABLE: immutable,
  CATEGORY_SHARED: () => conflict('CATEGORY_SHARED', '공유 중인 카테고리입니다. 공유에서 먼저 제외하세요'),
  CATEGORY_SHARED_LAST: () => conflict('CATEGORY_SHARED_LAST', '공유의 마지막 카테고리입니다. 공유를 중단한 뒤 삭제하세요'),
};

export function createCategoryService({ pool, logger }) {
  const list = (userId) => repo.listCategoriesByOwner(pool, userId);

  async function create(userId, { name }) {
    // 규칙 판정과 DB 유일 제약을 함께 쓴다 (D-11). 동시 요청은 제약이 막는다
    if (hasDuplicateName(await list(userId), name)) throw duplicate();
    try {
      const category = await repo.insertCategory(pool, userId, name);
      logger.info('category.created', { userId, categoryId: category.id });
      return category;
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw duplicate();
      throw err;
    }
  }

  async function rename(userId, categoryId, { name }) {
    const target = await repo.findCategoryOwnedBy(pool, userId, categoryId);
    if (!target) throw categoryNotFound(); // 다른 사용자의 것도 404
    if (isProtectedCategory(target)) throw immutable();
    if (hasDuplicateName(await list(userId), name, categoryId)) throw duplicate();
    try {
      const updated = await repo.updateCategoryName(pool, userId, categoryId, name);
      logger.info('category.renamed', { userId, categoryId });
      return updated;
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw duplicate();
      if (err.code === PROTECTED_VIOLATION) throw immutable();
      throw err;
    }
  }

  // BE-15: 속한 일정을 '기본'으로 옮기고 삭제한다. 한 트랜잭션 (FR-03의 2~5번, Q-08, Q-12, PR-13, PR-14)
  // '기본' 공유 중 경고(FR-03의 4번)는 화면이 삭제 요청 전에 받는다. 서버는 거부하지 않는다 (U-09)
  async function remove(userId, categoryId) {
    try {
      const outcome = await withTransaction(pool, async (tx) => {
        const target = await repo.lockCategoryOwnedBy(tx, userId, categoryId);
        if (!target) throw categoryNotFound(); // 다른 사용자의 것도 404 (PR-32)
        const shareIds = isProtectedCategory(target) ? [] : await findActiveShareIdsByCategory(tx, categoryId);
        const sharedCategoryCounts = [];
        for (const shareId of shareIds) sharedCategoryCounts.push(await countSharedCategories(tx, shareId));
        const code = judgeCategoryDeletion({ category: target, sharedCategoryCounts });
        if (code) return { rejected: code, shareCount: shareIds.length };
        const defaultCategory = await repo.findDefaultCategory(tx, userId);
        const movedCount = await moveSchedulesToCategory(tx, userId, categoryId, defaultCategory.id);
        await repo.deleteCategory(tx, userId, categoryId);
        return { movedCount };
      });
      if (outcome.rejected) {
        logger.warn('category.delete.rejected', { userId, categoryId, reason: outcome.rejected, shareCount: outcome.shareCount });
        throw DELETION_ERRORS[outcome.rejected]();
      }
      logger.info('category.deleted', { userId, categoryId, movedScheduleCount: outcome.movedCount });
    } catch (err) {
      if (err.code === FOREIGN_KEY_VIOLATION) throw DELETION_ERRORS.CATEGORY_SHARED(); // 동시에 공유된 경우
      if (err.code === PROTECTED_VIOLATION) throw immutable();
      throw err;
    }
  }

  return { list, create, rename, remove };
}
