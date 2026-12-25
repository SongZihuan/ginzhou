import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig, loadEnv } from 'vite';
import { formatShanghaiIsoDate } from './app/lib/date.ts';
import { resolveSiteEnv } from './scripts/build/site-url.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const buildDate = formatShanghaiIsoDate(new Date()) ?? '2026-01-01';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const { siteUrl, siteNoindex } = resolveSiteEnv(rootDir);
  return {
    plugins: [reactRouter()],
    define: {
      __BUILD_DATE__: JSON.stringify(buildDate),
      __SITE_URL__: JSON.stringify(siteUrl),
      __SITE_NOINDEX__: JSON.stringify(siteNoindex),
      __GENERATED_DIR__: JSON.stringify(join(rootDir, '.generated')),
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    build: {
      assetsInlineLimit: 0,
      assetsDir: '_h',
    },
    server: {
      host: env.HOST || '127.0.0.1',
      port: Number(env.PORT || 5173),
      strictPort: true,
    },
  };
});
