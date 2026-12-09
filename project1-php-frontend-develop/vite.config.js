import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      // Local dev (npm run dev): forward /api to Laravel
      proxy: {
        '/api': env.VITE_DEV_PROXY_TARGET || 'http://localhost:8000',
        '/storage': env.VITE_DEV_PROXY_TARGET || 'http://localhost:8000',
      },
    },
  };
});
