// 개발 모드 전용 Swagger UI. 다른 환경에서는 마운트하지 않아 경로 자체가 404다
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

export const SWAGGER_UI_PATH = '/api-docs';
const SPEC_PATH = fileURLToPath(new URL('../../swagger.yaml', import.meta.url));

export function mountSwaggerUi(app, config) {
  if (config.nodeEnv !== 'development') return false;
  const spec = parse(readFileSync(SPEC_PATH, 'utf8'));
  app.use(SWAGGER_UI_PATH, swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'TCalendar API' }));
  return true;
}
