import { absoluteUrl, canonical, siteNoindex } from './site-url.ts';
import type { JsonLdDocument } from './structured-data.ts';

export const INDEX_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex';
export const DEFAULT_OG_IMAGE = '/og-default.png';
export const DEFAULT_OG_IMAGE_ALT = '青轴志 — 深度 源於廣納';

export type MetaDescriptor =
  | { title: string }
  | { name: string; content: string }
  | { property: string; content: string }
  | { tagName: 'link'; rel: 'canonical'; href: string }
  | { 'script:ld+json': JsonLdDocument };

export type PageMetaInput = {
  readonly title: string;
  readonly description: string;
  readonly siteName: string;
  readonly author: string;
  readonly path: string;
  readonly type?: 'website' | 'article';
  readonly image?: string;
  readonly imageAlt?: string;
  readonly index?: boolean;
  readonly publishedTime?: string;
  readonly modifiedTime?: string;
  readonly structuredData?: readonly JsonLdDocument[];
};

export function robotsContent(
  index: boolean | undefined,
  noindexSite: boolean = siteNoindex,
): string {
  return noindexSite || index === false ? NOINDEX_ROBOTS : INDEX_ROBOTS;
}

function resolveOgImage(input: PageMetaInput): {
  readonly url: string;
  readonly alt: string;
} {
  const customImage = input.image?.trim();
  if (customImage) {
    return {
      url: absoluteUrl(customImage),
      alt: input.imageAlt ?? input.title,
    };
  }
  return {
    url: absoluteUrl(DEFAULT_OG_IMAGE),
    alt: input.imageAlt ?? DEFAULT_OG_IMAGE_ALT,
  };
}

export function pageMeta(input: PageMetaInput): MetaDescriptor[] {
  const url = canonical(input.path);
  const ogType = input.type ?? 'website';
  const ogImage = resolveOgImage(input);
  const tags: MetaDescriptor[] = [
    { title: input.title },
    { name: 'description', content: input.description },
    { name: 'author', content: input.author },
    { name: 'robots', content: robotsContent(input.index) },
    { tagName: 'link', rel: 'canonical', href: url },
    { property: 'og:title', content: input.title },
    { property: 'og:description', content: input.description },
    { property: 'og:url', content: url },
    { property: 'og:type', content: ogType },
    { property: 'og:site_name', content: input.siteName },
    { property: 'og:locale', content: 'zh_CN' },
    { property: 'og:image', content: ogImage.url },
    { property: 'og:image:alt', content: ogImage.alt },
  ];

  if (input.publishedTime) {
    tags.push(
      { property: 'article:published_time', content: input.publishedTime },
      {
        property: 'article:modified_time',
        content: input.modifiedTime ?? input.publishedTime,
      },
    );
  }

  tags.push(
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: input.title },
    { name: 'twitter:description', content: input.description },
    { name: 'twitter:image', content: ogImage.url },
    { name: 'twitter:image:alt', content: ogImage.alt },
  );

  for (const doc of input.structuredData ?? []) {
    tags.push({ 'script:ld+json': doc });
  }

  return tags;
}
