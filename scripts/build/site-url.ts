import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SiteConfig } from '../content/types.ts';

export function parseSiteUrl(
  raw: string | undefined,
  fallback: string,
): string {
  const trimmed = raw?.trim();
  const source = trimmed ? 'SITE_URL' : 'content/site.yml 的 url';
  const value = (trimmed || fallback).replace(/\/$/, '');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      `${source}「${value}」不是合法地址，应形如 https://example.com`,
    );
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${source}「${value}」只能用 http:// 或 https://`);
  }
  if (url.origin !== value) {
    throw new Error(
      `${source}「${value}」只能是站点根地址（协议加小写主机名，可带端口），不能带路径、查询、锚点或用户名，应为 ${url.origin}`,
    );
  }
  return value;
}

export function parseSiteNoindex(raw: string | undefined): boolean {
  const value = raw?.trim().toLowerCase();
  return value === '1' || value === 'true';
}

export function readSiteConfigFromGenerated(rootDir: string): SiteConfig {
  const file = join(rootDir, '.generated', 'site.json');
  if (!existsSync(file)) {
    throw new Error(`缺少 ${file}，请先运行 pnpm run content:build`);
  }
  return JSON.parse(readFileSync(file, 'utf8')) as SiteConfig;
}

export function resolveSiteEnv(rootDir: string): {
  readonly siteUrl: string;
  readonly siteNoindex: boolean;
} {
  const site = readSiteConfigFromGenerated(rootDir);
  return {
    siteUrl: parseSiteUrl(process.env.SITE_URL, site.url),
    siteNoindex: parseSiteNoindex(process.env.SITE_NOINDEX),
  };
}
