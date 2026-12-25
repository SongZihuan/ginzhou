import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type {
  CompiledPost,
  PostSummary,
  SiteConfig,
} from '../../scripts/content/types.ts';

declare const __GENERATED_DIR__: string | undefined;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function generatedDir(): string {
  if (typeof __GENERATED_DIR__ === 'string' && __GENERATED_DIR__) {
    return __GENERATED_DIR__;
  }
  return resolve(process.cwd(), '.generated');
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

export function loadSiteConfig(): SiteConfig {
  return readJson<SiteConfig>(join(generatedDir(), 'site.json'));
}

export function loadPostsIndex(): PostSummary[] {
  return readJson<PostSummary[]>(join(generatedDir(), 'posts-index.json'));
}

export function loadCompiledPost(
  slug: string | undefined,
): CompiledPost | null {
  if (!slug || !SLUG_RE.test(slug)) return null;
  const filePath = join(generatedDir(), 'posts', `${slug}.json`);
  if (!existsSync(filePath)) return null;
  return readJson<CompiledPost>(filePath);
}
