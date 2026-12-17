// 미들웨어·라우터·오류 처리 조립 (PR-32). 순서: request-logger, cors, 라우터와 authenticate, error-handler
import express from 'express';
import { createRequestLogger } from './middleware/request-logger.js';
import { createCors } from './middleware/cors.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createDatabaseCheck, createHttpCheck } from './modules/health/health.checks.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCategoryService } from './modules/categories/category.service.js';
import { createCategoryRouter } from './modules/categories/category.routes.js';
import { createScheduleService } from './modules/schedules/schedule.service.js';
import { createOccurrenceRouter, createScheduleRouter } from './modules/schedules/schedule.routes.js';
import { createShareService } from './modules/shares/share.service.js';
import {
  createShareRequestRouter, createShareRouter, createVisibleCategoryRouter,
} from './modules/shares/share.routes.js';
import { mountSwaggerUi } from './docs/swagger-ui.js';

export function createApp({ pool, logger, config, clock }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); }); // 보안 점검 #10
  app.use(createRequestLogger(logger));
  app.use(createCors(config.corsAllowedOrigins));
  app.use(express.json({ limit: '100kb' }));
  mountSwaggerUi(app, config); // 개발 모드에서만 /api-docs

  // 인증 제외: 헬스 체크, 가입, 로그인, 갱신, 로그아웃
  const healthChecks = [createDatabaseCheck(pool), ...(config.externalHealthChecks ?? []).map((c) => createHttpCheck(c))];
  app.use('/api', createHealthRouter({ checks: healthChecks, logger }));
  app.use('/api/v1/auth', createAuthRouter(createAuthService({ pool, config, logger })));

  // 이 아래의 모든 라우터는 authenticate를 거친다. 새 모듈 라우터는 protectedRouter에 붙인다
  const protectedRouter = express.Router();
  protectedRouter.use(createAuthenticate({ pool, config }));
  protectedRouter.use('/categories', createCategoryRouter(createCategoryService({ pool, logger })));
  const scheduleService = createScheduleService({ pool, clock, logger });
  const shareService = createShareService({ pool, logger });
  protectedRouter.use('/schedules', createScheduleRouter(scheduleService));
  protectedRouter.use('/occurrences', createOccurrenceRouter(scheduleService));
  protectedRouter.use('/share-requests', createShareRequestRouter(shareService));
  protectedRouter.use('/shares', createShareRouter(shareService));
  protectedRouter.use('/visible-categories', createVisibleCategoryRouter(shareService));
  app.use('/api/v1', protectedRouter);

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
