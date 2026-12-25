import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { SiteConfig } from '../../scripts/content/types.ts';
import { articleStructuredData } from './structured-data.ts';

const sampleSite: SiteConfig = {
  name: '青轴志',
  tagline: '深度 源於廣納',
  description: '个人随笔',
  author: '青轴',
  url: 'https://ginzhou.song-zh.com',
  startYear: 2026,
  language: 'zh-CN',
  nav: [{ label: '首页', to: '/' }],
  footer: { copyright: '青轴' },
};

const basePost = {
  slug: 'spring-notes',
  title: '春日游记',
  description: '示例摘要',
  publishedAt: '2026-12-25',
};

describe('articleStructuredData', () => {
  it('falls back to default OG image when cover is missing or blank', () => {
    const withoutCover = articleStructuredData(sampleSite, basePost);
    assert.equal(
      withoutCover.image,
      'https://ginzhou.song-zh.com/og-default.png',
    );

    const blankCover = articleStructuredData(sampleSite, {
      ...basePost,
      cover: '   ',
    });
    assert.equal(
      blankCover.image,
      'https://ginzhou.song-zh.com/og-default.png',
    );
  });

  it('uses absolute URL for relative and external article covers', () => {
    const relative = articleStructuredData(sampleSite, {
      ...basePost,
      cover: '/p/spring-notes/cover.png',
    });
    assert.equal(
      relative.image,
      'https://ginzhou.song-zh.com/p/spring-notes/cover.png',
    );

    const external = articleStructuredData(sampleSite, {
      ...basePost,
      cover: 'https://cdn.example.com/cover.jpg',
    });
    assert.equal(external.image, 'https://cdn.example.com/cover.jpg');
  });
});
