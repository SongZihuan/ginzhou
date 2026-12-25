/**
 * Generates sitemap.xml, robots.txt, llms.txt, and RSS 2.0 feed.xml at buildEnd.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  CompiledPost,
  PostSummary,
  SiteConfig,
} from '../content/types.ts';

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function escapeCdata(html: string): string {
  return html.replaceAll(']]>', ']]]]><![CDATA[>');
}

function absolutizeRootUrls(html: string, baseUrl: string): string {
  return html.replace(
    /\b(src|href)="\/(?!\/)([^"]*)"/g,
    (_, attr: string, path: string) => `${attr}="${baseUrl}/${path}"`,
  );
}

function toRfc822Date(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00+08:00`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toUTCString();
  }
  return parsed.toUTCString();
}

export function robotsTxt(baseUrl: string, noindex: boolean): string {
  if (noindex) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`;
}

export function sitemapXml(
  baseUrl: string,
  posts: readonly PostSummary[],
): string {
  const latestDate =
    posts
      .map((post) => post.updatedAt ?? post.publishedAt)
      .toSorted()
      .at(-1) ?? new Date().toISOString().slice(0, 10);

  const entries = [
    { loc: `${baseUrl}/`, lastmod: latestDate },
    ...posts.map((post) => ({
      loc: `${baseUrl}/p/${post.slug}`,
      lastmod: post.updatedAt ?? post.publishedAt,
    })),
  ];

  const body = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>\n  </url>`,
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    body,
    '</urlset>',
    '',
  ].join('\n');
}

export function rssXml(
  baseUrl: string,
  site: SiteConfig,
  posts: readonly CompiledPost[],
): string {
  const lastBuild = posts[0]
    ? toRfc822Date(posts[0].updatedAt ?? posts[0].publishedAt)
    : new Date().toUTCString();

  const items = posts
    .map((post) => {
      const link = `${baseUrl}/p/${post.slug}`;
      const contentHtml = absolutizeRootUrls(post.html, baseUrl);
      const summary = post.subtitle
        ? `${post.subtitle} — ${post.description}`
        : post.description;
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${toRfc822Date(post.publishedAt)}</pubDate>`,
        `      <description>${escapeXml(summary)}</description>`,
        `      <content:encoded><![CDATA[${escapeCdata(contentHtml)}]]></content:encoded>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    '  <channel>',
    `    <title>${escapeXml(site.name)}</title>`,
    `    <link>${escapeXml(`${baseUrl}/`)}</link>`,
    `    <description>${escapeXml(site.description)}</description>`,
    `    <language>${escapeXml(site.language)}</language>`,
    `    <lastBuildDate>${lastBuild}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(`${baseUrl}/feed.xml`)}" rel="self" type="application/rss+xml"/>`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function llmsTxt(
  baseUrl: string,
  site: SiteConfig,
  posts: readonly PostSummary[],
): string {
  const sorted = posts.toSorted((left, right) => {
    const dateDiff = right.publishedAt.localeCompare(left.publishedAt);
    return dateDiff !== 0 ? dateDiff : left.slug.localeCompare(right.slug);
  });
  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.tagline}`,
    '',
    site.description,
    '',
    '## 站点',
    '',
    `- [首页](${baseUrl}/)`,
    `- [RSS](${baseUrl}/feed.xml)`,
    '',
    '## 文章',
  ];
  if (sorted.length > 0) {
    lines.push('');
    for (const post of sorted) {
      const meta = [post.category, post.publishedAt]
        .filter(Boolean)
        .join(' · ');
      const desc = post.description.replace(/\s+/g, ' ').trim();
      lines.push(
        `- [${post.title}](${baseUrl}/p/${post.slug})（${meta}）：${desc}`,
      );
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function writeSeoAndFeedFiles(options: {
  readonly rootDir: string;
  readonly clientDir: string;
  readonly baseUrl: string;
  readonly noindex: boolean;
}): void {
  const generatedDir = join(options.rootDir, '.generated');
  const sitePath = join(generatedDir, 'site.json');
  const indexPath = join(generatedDir, 'posts-index.json');
  if (!existsSync(sitePath) || !existsSync(indexPath)) {
    throw new Error(
      '缺少 .generated 内容产物，请先运行 pnpm run content:build',
    );
  }
  const site = JSON.parse(readFileSync(sitePath, 'utf8')) as SiteConfig;
  const summaries = JSON.parse(
    readFileSync(indexPath, 'utf8'),
  ) as PostSummary[];
  const fullPosts = summaries.map((summary) => {
    const file = join(generatedDir, 'posts', `${summary.slug}.json`);
    return JSON.parse(readFileSync(file, 'utf8')) as CompiledPost;
  });

  writeFileSync(
    join(options.clientDir, 'robots.txt'),
    robotsTxt(options.baseUrl, options.noindex),
    'utf8',
  );
  writeFileSync(
    join(options.clientDir, 'llms.txt'),
    llmsTxt(options.baseUrl, site, summaries),
    'utf8',
  );
  writeFileSync(
    join(options.clientDir, 'sitemap.xml'),
    sitemapXml(options.baseUrl, summaries),
    'utf8',
  );
  writeFileSync(
    join(options.clientDir, 'feed.xml'),
    rssXml(options.baseUrl, site, fullPosts),
    'utf8',
  );
}
