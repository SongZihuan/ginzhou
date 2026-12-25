import { absoluteUrl, canonical, siteNoindex } from './site-url.ts';
import type { JsonLdDocument } from './structured-data.ts';

export const INDEX_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex';
export const DEFAULT_OG_IMAGE = '/og-default.png';
export const DEFAULT_OG_IMAGE_ALT = '青轴志 — 深度 源於廣納';
export const DEFAULT_OG_IMAGE_WIDTH = 1200;
export const DEFAULT_OG_IMAGE_HEIGHT = 630;
export const DEFAULT_OG_IMAGE_TYPE = 'image/png';

const IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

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
  readonly path?: string;
  readonly type?: 'website' | 'article';
  readonly image?: string;
  readonly imageAlt?: string;
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  readonly imageType?: string;
  readonly index?: boolean;
  readonly publishedTime?: string;
  readonly modifiedTime?: string;
  readonly structuredData?: readonly JsonLdDocument[];
};

type ResolvedOgImage = {
  readonly url: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly type?: string;
};

export function robotsContent(
  index: boolean | undefined,
  noindexSite: boolean = siteNoindex,
): string {
  return noindexSite || index === false ? NOINDEX_ROBOTS : INDEX_ROBOTS;
}

function inferImageType(imageUrl: string): string | undefined {
  try {
    const pathname = new URL(imageUrl).pathname.toLowerCase();
    const dot = pathname.lastIndexOf('.');
    if (dot < 0) return undefined;
    return IMAGE_MIME_BY_EXT[pathname.slice(dot)];
  } catch {
    return undefined;
  }
}

function resolveOgImage(input: PageMetaInput): ResolvedOgImage {
  const customImage = input.image?.trim();
  if (customImage) {
    const url = absoluteUrl(customImage);
    return {
      url,
      alt: input.imageAlt ?? input.title,
      width: input.imageWidth,
      height: input.imageHeight,
      type: input.imageType ?? inferImageType(url),
    };
  }
  return {
    url: absoluteUrl(DEFAULT_OG_IMAGE),
    alt: input.imageAlt ?? DEFAULT_OG_IMAGE_ALT,
    width: DEFAULT_OG_IMAGE_WIDTH,
    height: DEFAULT_OG_IMAGE_HEIGHT,
    type: DEFAULT_OG_IMAGE_TYPE,
  };
}

function ogImageTags(image: ResolvedOgImage): MetaDescriptor[] {
  const tags: MetaDescriptor[] = [
    { property: 'og:image', content: image.url },
    { property: 'og:image:alt', content: image.alt },
  ];
  if (image.type) {
    tags.push({ property: 'og:image:type', content: image.type });
  }
  if (image.width != null && image.height != null) {
    tags.push(
      { property: 'og:image:width', content: String(image.width) },
      { property: 'og:image:height', content: String(image.height) },
    );
  }
  return tags;
}

export function pageMeta(input: PageMetaInput): MetaDescriptor[] {
  const url = input.path ? canonical(input.path) : undefined;
  const ogType = input.type ?? 'website';
  const ogImage = resolveOgImage(input);
  const tags: MetaDescriptor[] = [
    { title: input.title },
    { name: 'description', content: input.description },
    { name: 'author', content: input.author },
    { name: 'robots', content: robotsContent(input.index) },
    ...(url
      ? [{ tagName: 'link' as const, rel: 'canonical' as const, href: url }]
      : []),
    { property: 'og:title', content: input.title },
    { property: 'og:description', content: input.description },
    ...(url ? [{ property: 'og:url', content: url }] : []),
    { property: 'og:type', content: ogType },
    { property: 'og:site_name', content: input.siteName },
    { property: 'og:locale', content: 'zh_CN' },
    ...ogImageTags(ogImage),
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
