import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PostSummary } from '../content/types.ts';

export function redirectsFile(posts: readonly PostSummary[]): string {
  const aliasRules = posts.flatMap((post) =>
    post.aliases
      .filter((alias) => alias !== post.slug)
      .map((alias) => `/p/${alias} /p/${post.slug} 301`),
  );

  return [
    '# Workers Static Assets 301 重定向规则',
    '# 文章别名重定向置于通配规则之前',
    ...aliasRules,
    '/index.html / 301',
    '/:a/ /:a 301',
    '/:a/:b/ /:a/:b 301',
    '',
  ].join('\n');
}

export function writeRedirects(rootDir: string, clientDir: string): void {
  const indexPath = join(rootDir, '.generated', 'posts-index.json');
  if (!existsSync(indexPath)) {
    throw new Error(`缺少 ${indexPath}，请先运行 pnpm run content:build`);
  }
  const posts = JSON.parse(readFileSync(indexPath, 'utf8')) as PostSummary[];
  writeFileSync(join(clientDir, '_redirects'), redirectsFile(posts), 'utf8');
}
