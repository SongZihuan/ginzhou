declare const __SITE_URL__: string | undefined;
declare const __SITE_NOINDEX__: boolean | undefined;

export const siteUrl: string =
  typeof __SITE_URL__ === 'string'
    ? __SITE_URL__
    : 'https://ginzhou.song-zh.com';

export const siteNoindex: boolean =
  typeof __SITE_NOINDEX__ === 'boolean' ? __SITE_NOINDEX__ : false;

export function canonical(path: string): string {
  if (path === '/') return `${siteUrl}/`;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${siteUrl}${normalized.replace(/\/+$/, '')}`;
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${siteUrl}${normalized}`;
}
