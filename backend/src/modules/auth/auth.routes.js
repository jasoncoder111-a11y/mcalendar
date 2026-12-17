// /api/v1/auth: 인증 제외 경로 (PR-10, Q-15)
import { Router } from 'express';
import { validateCredentials, validateRefreshTokenBody } from './auth.validator.js';

export function createAuthRouter(authService) {
  const router = Router();
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }); // 토큰이 담긴 응답을 저장하지 않게 한다 (보안 점검 #10)
  const handle = (fn) => (req, res, next) => fn(req, res).catch(next);

  router.post('/signup', handle(async (req, res) => {
    res.status(201).json(await authService.signUp(validateCredentials(req.body)));
  }));
  router.post('/login', handle(async (req, res) => {
    res.status(200).json(await authService.logIn(validateCredentials(req.body)));
  }));
  router.post('/refresh', handle(async (req, res) => {
    res.status(200).json(await authService.refresh(validateRefreshTokenBody(req.body).refreshToken));
  }));
  router.post('/logout', handle(async (req, res) => {
    await authService.logOut(validateRefreshTokenBody(req.body).refreshToken);
    res.status(204).end();
  }));
  return router;
}
