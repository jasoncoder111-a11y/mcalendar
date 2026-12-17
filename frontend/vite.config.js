// FE-01: 개발 서버는 5173 고정(PR-37). production 빌드는 VITE_API_BASE_URL이 없거나 https가 아니면 실패한다(PR-28)
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (mode === 'production') {
    const url = env.VITE_API_BASE_URL;
    if (!url) throw new Error('VITE_API_BASE_URL이 없습니다. production 빌드에는 https 주소가 필요합니다');
    if (!url.startsWith('https://')) throw new Error('production의 VITE_API_BASE_URL은 https여야 합니다');
  }
  return {
    plugins: [react()],
    server: { port: 5173, strictPort: true },
  };
});
