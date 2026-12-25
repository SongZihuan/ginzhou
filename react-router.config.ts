import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config } from '@react-router/dev/config';
import { writeHeaders } from './scripts/build/headers.ts';
import { externalizeInlineScripts } from './scripts/build/inline-scripts.ts';
import { placeNotFoundPage } from './scripts/build/not-found-page.ts';
import { writeRedirects } from './scripts/build/redirects.ts';
import { writeSeoAndFeedFiles } from './scripts/build/seo-files.ts';
import { resolveSiteEnv } from './scripts/build/site-url.ts';
import type { PostSummary } from './scripts/content/types.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

function articlePrerenderPaths(): string[] {
  const indexPath = join(rootDir, '.generated', 'posts-index.json');
  if (!existsSync(indexPath)) return [];
  const posts = JSON.parse(readFileSync(indexPath, 'utf8')) as PostSummary[];
  return posts.map((post) => `/p/${post.slug}`);
}

export default {
  ssr: false,
  prerender: ['/', ...articlePrerenderPaths(), '/404'],
  async buildEnd({ reactRouterConfig }) {
    const clientDir = join(reactRouterConfig.buildDirectory, 'client');
    const { siteUrl, siteNoindex } = resolveSiteEnv(rootDir);
    placeNotFoundPage(clientDir);
    writeSeoAndFeedFiles({
      rootDir,
      clientDir,
      baseUrl: siteUrl,
      noindex: siteNoindex,
    });
    writeRedirects(rootDir, clientDir);
    externalizeInlineScripts(clientDir);
    writeHeaders(clientDir);
  },
} satisfies Config;
