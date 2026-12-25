import { absoluteUrl, canonical, siteNoindex } from './site-url.ts';
import type { JsonLdDocument } from './structured-data.ts';

export const INDEX_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex';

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

export function pageMeta(input: PageMetaInput): MetaDescriptor[] {
  const url = canonical(input.path);
  const ogType = input.type ?? 'website';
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
  ];

  if (input.image) {
    const imgUrl = absoluteUrl(input.image);
    tags.push(
      { property: 'og:image', content: imgUrl },
      { name: 'twitter:image', content: imgUrl },
    );
  }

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
    {
      name: 'twitter:card',
      content: input.image ? 'summary_large_image' : 'summary',
    },
    { name: 'twitter:title', content: input.title },
    { name: 'twitter:description', content: input.description },
  );

  for (const doc of input.structuredData ?? []) {
    tags.push({ 'script:ld+json': doc });
  }

  return tags;
}
