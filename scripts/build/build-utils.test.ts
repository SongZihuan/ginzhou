import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { CompiledPost, SiteConfig } from '../content/types.ts';
import { contentHashedAsset, headersFile } from './headers.ts';
import { externalizeInlineScripts } from './inline-scripts.ts';
import { redirectsFile } from './redirects.ts';
import { llmsTxt, robotsTxt, rssXml, sitemapXml } from './seo-files.ts';
import { parseSiteUrl, readSiteConfigFromGenerated } from './site-url.ts';

const sampleSite: SiteConfig = {
  name: '青轴志',
  tagline: '深度 源於廣納',
  description: '个人随笔',
  author: '青轴',
  url: 'https://example.com',
  startYear: 2026,
  language: 'zh-CN',
  nav: [{ label: '文章', to: '/' }],
  footer: { copyright: '青轴' },
};

const samplePost: CompiledPost = {
  slug: 'spring-notes',
  title: '春日游记',
  subtitle: 'Daily in Spring',
  description: '示例摘要',
  excerpt: '示例摘要',
  previewParagraphs: ['示例摘要'],
  publishedAt: '2026-12-25',
  wordCount: 100,
  readingMinutes: 1,
  aliases: ['aac'],
  html: '<p>你好 ]]> 世界 <img src="/p/spring-notes/a.png" alt="a"></p>',
  toc: [],
  prev: null,
  next: null,
};

describe('build utils', () => {
  it('generates robots.txt for index and noindex modes', () => {
    assert.equal(
      robotsTxt('https://example.com', false),
      'User-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml\n',
    );
    assert.equal(
      robotsTxt('https://example.com', true),
      'User-agent: *\nDisallow: /\n',
    );
  });

  it('generates sitemap and escapes CDATA & absolutizes URLs in RSS', () => {
    const map = sitemapXml('https://example.com', [samplePost]);
    assert.match(map, /<loc>https:\/\/example\.com\/<\/loc>/);
    assert.match(map, /<loc>https:\/\/example\.com\/p\/spring-notes<\/loc>/);

    const feed = rssXml('https://example.com', sampleSite, [samplePost]);
    assert.match(feed, /\]\]\]\]><!\[CDATA\[>/);
    assert.match(feed, /src="https:\/\/example\.com\/p\/spring-notes\/a\.png"/);
  });

  it('points robots, sitemap, and feed to production domain', () => {
    const rootDir = fileURLToPath(new URL('../..', import.meta.url));
    const site = readSiteConfigFromGenerated(rootDir);
    const resolvedUrl = parseSiteUrl(undefined, site.url);
    assert.equal(resolvedUrl, 'https://ginzhou.song-zh.com');

    assert.equal(
      robotsTxt(resolvedUrl, false),
      'User-agent: *\nAllow: /\n\nSitemap: https://ginzhou.song-zh.com/sitemap.xml\n',
    );
    const map = sitemapXml(resolvedUrl, [samplePost]);
    assert.match(map, /<loc>https:\/\/ginzhou\.song-zh\.com\/<\/loc>/);
    assert.match(
      map,
      /<loc>https:\/\/ginzhou\.song-zh\.com\/p\/spring-notes<\/loc>/,
    );
    const feed = rssXml(resolvedUrl, site, [samplePost]);
    assert.match(feed, /<link>https:\/\/ginzhou\.song-zh\.com\/<\/link>/);
    assert.match(feed, /href="https:\/\/ginzhou\.song-zh\.com\/feed\.xml"/);
  });

  it('places alias redirects before wildcard rules', () => {
    const text = redirectsFile([samplePost]);
    const aliasPos = text.indexOf('/p/aac /p/spring-notes 301');
    const wildPos = text.indexOf('/:a/ /:a 301');
    assert.ok(aliasPos >= 0 && wildPos > aliasPos);
  });

  it('generates llms.txt with site info, RSS, and posts sorted descending', () => {
    const olderPost: CompiledPost = {
      ...samplePost,
      slug: 'older-note',
      title: '旧日随笔',
      category: undefined,
      description: '一条跨行的\n  旧简介。',
      publishedAt: '2026-01-15',
    };
    const newerPost: CompiledPost = {
      ...samplePost,
      slug: 'newer-note',
      title: '春日新篇',
      category: '散文',
      description: '最新文章简介。',
      publishedAt: '2026-12-25',
    };
    const text = llmsTxt('https://preview.example.com', sampleSite, [
      olderPost,
      newerPost,
    ]);
    assert.equal(
      text,
      [
        '# 青轴志',
        '',
        '> 深度 源於廣納',
        '',
        '个人随笔',
        '',
        '## 站点',
        '',
        '- [首页](https://preview.example.com/)',
        '- [RSS](https://preview.example.com/feed.xml)',
        '',
        '## 文章',
        '',
        '- [春日新篇](https://preview.example.com/p/newer-note)（散文 · 2026-12-25）：最新文章简介。',
        '- [旧日随笔](https://preview.example.com/p/older-note)（2026-01-15）：一条跨行的 旧简介。',
        '',
      ].join('\n'),
    );
    const emptyText = llmsTxt('https://example.com', sampleSite, []);
    assert.doesNotMatch(emptyText, /\n\n\n/);
    assert.ok(emptyText.endsWith('## 文章\n'));
  });

  it('validates content-hashed assets and emits immutable headers', () => {
    assert.equal(contentHashedAsset('/_h/app-a1B2c3D4.js'), true);
    assert.equal(contentHashedAsset('/_h/inline-AbCd1234.js'), true);
    assert.equal(contentHashedAsset('/_h/plain.js'), false);
    const headers = headersFile();
    assert.match(headers, /script-src 'self'/);
    assert.match(headers, /immutable/);
    assert.match(headers, /application\/rss\+xml/);
    assert.ok(
      headers.includes('/llms.txt\n  Content-Type: text/plain; charset=utf-8'),
    );
  });

  it('externalizes inline scripts and strips async on module scripts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ginzhou-inline-'));
    try {
      const htmlPath = join(dir, 'index.html');
      writeFileSync(
        htmlPath,
        '<!doctype html><html><body><script type="module" async>console.log(1)</script><script type="application/ld+json">{"@type":"WebSite"}</script></body></html>',
      );
      const scripts = externalizeInlineScripts(dir);
      assert.equal(scripts.length, 1);
      const out = readFileSync(htmlPath, 'utf8');
      assert.match(out, /<script type="module" src="\/_h\/inline-/);
      assert.doesNotMatch(out, /async/);
      assert.match(out, /application\/ld\+json/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
