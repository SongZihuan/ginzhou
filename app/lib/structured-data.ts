import type { CompiledPost, SiteConfig } from '../../scripts/content/types.ts';
import { DEFAULT_OG_IMAGE } from './meta.ts';
import { absoluteUrl, canonical } from './site-url.ts';

export type JsonLdDocument = Readonly<Record<string, unknown>>;

const SCHEMA_CONTEXT = 'https://schema.org';

export function siteStructuredData(site: SiteConfig): JsonLdDocument {
  const homeUrl = canonical('/');
  return {
    '@context': SCHEMA_CONTEXT,
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${homeUrl}#website`,
        name: site.name,
        url: homeUrl,
        description: site.description,
        inLanguage: site.language,
        author: { '@id': `${homeUrl}#person` },
      },
      {
        '@type': 'Person',
        '@id': `${homeUrl}#person`,
        name: site.author,
        url: homeUrl,
      },
    ],
  };
}

export function articleStructuredData(
  site: SiteConfig,
  post: Pick<
    CompiledPost,
    'slug' | 'title' | 'description' | 'publishedAt' | 'updatedAt' | 'cover'
  >,
): JsonLdDocument {
  const homeUrl = canonical('/');
  const articleUrl = canonical(`/p/${post.slug}`);
  const cover = post.cover?.trim();
  return {
    '@context': SCHEMA_CONTEXT,
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    url: articleUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
    inLanguage: site.language,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt ?? post.publishedAt,
    image: absoluteUrl(cover || DEFAULT_OG_IMAGE),
    author: {
      '@type': 'Person',
      '@id': `${homeUrl}#person`,
      name: site.author,
      url: homeUrl,
    },
    publisher: {
      '@type': 'Person',
      '@id': `${homeUrl}#person`,
      name: site.author,
      url: homeUrl,
    },
  };
}

export function breadcrumbStructuredData(
  items: readonly { readonly name: string; readonly path: string }[],
): JsonLdDocument {
  return {
    '@context': SCHEMA_CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: canonical(item.path),
    })),
  };
}
