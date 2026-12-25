import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const HASHED_ASSETS_DIR = '_h';

export function contentHashedAsset(path: string): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  if (stem.length < 9 || stem.at(-9) !== '-') return false;
  return /^[A-Za-z0-9_-]{8}$/.test(stem.slice(-8));
}

function walkAssets(absDir: string, urlPrefix: string): string[] {
  const paths: string[] = [];
  for (const name of readdirSync(absDir)) {
    const full = join(absDir, name);
    const next = `${urlPrefix}/${name}`;
    if (statSync(full).isDirectory()) paths.push(...walkAssets(full, next));
    else paths.push(next);
  }
  return paths.sort();
}

export function listAssetPaths(clientDir: string): string[] {
  const root = join(clientDir, HASHED_ASSETS_DIR);
  if (!existsSync(root)) return [];
  return walkAssets(root, `/${HASHED_ASSETS_DIR}`);
}

export function assertHashedAssets(paths: readonly string[]): void {
  const unhashed = paths.filter((path) => !contentHashedAsset(path));
  if (unhashed.length > 0) {
    throw new Error(
      `/${HASHED_ASSETS_DIR} 下存在未带 8 位内容哈希的文件，不能设置 immutable 缓存：${unhashed.join('、')}`,
    );
  }
}

export function securityHeaders(): Record<string, string> {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=86400',
  };
}

const IMMUTABLE = 'public, max-age=31536000, immutable';

export function headersFile(): string {
  const headers = securityHeaders();
  return [
    '/*',
    '  Cache-Control: no-cache',
    ...Object.entries(headers).map(([key, value]) => `  ${key}: ${value}`),
    '',
    '/robots.txt',
    '  Content-Type: text/plain; charset=utf-8',
    '',
    '/llms.txt',
    '  Content-Type: text/plain; charset=utf-8',
    '',
    '/sitemap.xml',
    '  Content-Type: application/xml; charset=utf-8',
    '',
    '/feed.xml',
    '  Content-Type: application/rss+xml; charset=utf-8',
    '',
    `/${HASHED_ASSETS_DIR}/*`,
    '  ! Cache-Control',
    `  Cache-Control: ${IMMUTABLE}`,
    '',
  ].join('\n');
}

export function writeHeaders(clientDir: string): void {
  assertHashedAssets(listAssetPaths(clientDir));
  writeFileSync(join(clientDir, '_headers'), headersFile(), 'utf8');
}
