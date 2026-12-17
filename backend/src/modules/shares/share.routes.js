// /api/v1/share-requests, /api/v1/shares, /api/v1/visible-categories (FR-13~FR-17, PR-11). 인증은 상위 라우터가 적용한다
import { Router } from 'express';
import {
  parseRole, parseShareId, parseShareRequestId, validateShareCategoriesInput, validateShareRequestInput,
} from './share.validator.js';

const handler = (fn) => (req, res, next) => fn(req, res).catch(next);

// BE-20, BE-21: 공유 요청 (PR-20: 상태 전이는 POST /{id}/<동사>)
export function createShareRequestRouter(shareService) {
  const router = Router();
  router.get('/', handler(async (req, res) => {
    res.json(await shareService.listRequests(req.user.id, parseRole(req.query.role, ['sent', 'received'])));
  }));
  router.post('/', handler(async (req, res) => {
    res.status(201).json(await shareService.createRequest(req.user.id, validateShareRequestInput(req.body)));
  }));
  router.post('/:shareRequestId/approve', handler(async (req, res) => {
    const id = parseShareRequestId(req.params.shareRequestId);
    res.status(201).json(await shareService.approve(req.user.id, id, validateShareCategoriesInput(req.body)));
  }));
  router.post('/:shareRequestId/reject', handler(async (req, res) => {
    res.json(await shareService.reject(req.user.id, parseShareRequestId(req.params.shareRequestId)));
  }));
  router.post('/:shareRequestId/withdraw', handler(async (req, res) => {
    res.json(await shareService.withdraw(req.user.id, parseShareRequestId(req.params.shareRequestId)));
  }));
  return router;
}

// BE-22, BE-23: 공유 관리
export function createShareRouter(shareService) {
  const router = Router();
  router.get('/', handler(async (req, res) => {
    res.json(await shareService.listShares(req.user.id, parseRole(req.query.role, ['owner', 'requester'])));
  }));
  router.post('/:shareId/cancel', handler(async (req, res) => {
    res.json(await shareService.cancel(req.user.id, parseShareId(req.params.shareId)));
  }));
  router.post('/:shareId/stop', handler(async (req, res) => {
    res.json(await shareService.stop(req.user.id, parseShareId(req.params.shareId)));
  }));
  router.put('/:shareId/categories', handler(async (req, res) => {
    const id = parseShareId(req.params.shareId);
    res.json(await shareService.replaceCategories(req.user.id, id, validateShareCategoriesInput(req.body)));
  }));
  return router;
}

// BE-16: 필터용 사용자·카테고리 (VR-01~VR-03)
export function createVisibleCategoryRouter(shareService) {
  const router = Router();
  router.get('/', handler(async (req, res) => {
    res.json(await shareService.listVisibleCategories(req.user.id));
  }));
  return router;
}
