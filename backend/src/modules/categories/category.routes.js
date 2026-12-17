// /api/v1/categories (FR-02, FR-03, BE-15 삭제). 인증은 상위 라우터가 적용한다
import { Router } from 'express';
import { parseCategoryId, validateCategoryInput } from './category.validator.js';

export function createCategoryRouter(categoryService) {
  const router = Router();
  const handle = (fn) => (req, res, next) => fn(req, res).catch(next);

  router.get('/', handle(async (req, res) => {
    res.json(await categoryService.list(req.user.id));
  }));
  router.post('/', handle(async (req, res) => {
    res.status(201).json(await categoryService.create(req.user.id, validateCategoryInput(req.body)));
  }));
  router.patch('/:categoryId', handle(async (req, res) => {
    const categoryId = parseCategoryId(req.params.categoryId);
    res.json(await categoryService.rename(req.user.id, categoryId, validateCategoryInput(req.body)));
  }));
  router.delete('/:categoryId', handle(async (req, res) => {
    const categoryId = parseCategoryId(req.params.categoryId);
    await categoryService.remove(req.user.id, categoryId);
    res.status(204).end();
  }));
  return router;
}
