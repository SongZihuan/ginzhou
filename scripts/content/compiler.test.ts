import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  parsePostSource,
  parseSiteConfig,
  sortAndLinkPosts,
} from './compiler.ts';

describe('parseSiteConfig', () => {
  it('parses valid site.yml', () => {
    const site = parseSiteConfig(`
name: 青轴志
tagline: 深度 源於廣納
description: 测试描述
author: 青轴
url: https://example.com/
startYear: 2026
language: zh-CN
nav:
  - label: 文章
    to: /
  - label: X
    href: https://x.com/test
footer:
  copyright: 青轴
`);
    assert.equal(site.url, 'https://example.com');
    assert.equal(site.nav.length, 2);
  });

  it('rejects unknown keys', () => {
    assert.throws(() => {
      parseSiteConfig(`
name: 青轴志
tagline: t
description: d
author: a
url: https://example.com
startYear: 2026
language: zh-CN
extra: 1
nav:
  - label: 文章
    to: /
footer:
  copyright: 青轴
`);
    }, /未知字段/);
  });
});

describe('parsePostSource & sortAndLinkPosts', () => {
  it('filters drafts, sorts descending by date, and links prev/next', () => {
    const p1 = parsePostSource(
      'alpha',
      '---\ntitle: 甲\npublishedAt: 2026-01-01\n---\n\n正文甲。',
    );
    const p2 = parsePostSource(
      'beta',
      '---\ntitle: 乙\ncategory: 小说\npublishedAt: 2026-02-01\naliases:\n  - b1\n---\n\n正文乙。',
    );
    const draft = parsePostSource(
      'gamma',
      '---\ntitle: 丙\npublishedAt: 2026-03-01\ndraft: true\n---\n\n草稿。',
    );

    const sorted = sortAndLinkPosts([p1, p2, draft]);
    assert.equal(sorted.length, 2);
    assert.equal(sorted[0]?.slug, 'beta');
    assert.equal(sorted[0]?.category, '小说');
    assert.deepEqual(sorted[0]?.previewParagraphs, ['正文乙。']);
    assert.equal(sorted[0]?.prev, null);
    assert.equal(sorted[0]?.next?.slug, 'alpha');
    assert.deepEqual(sorted[0]?.aliases, ['b1']);
    assert.equal(sorted[1]?.slug, 'alpha');
    assert.equal(sorted[1]?.prev?.slug, 'beta');
    assert.equal(sorted[1]?.next, null);
  });

  it('rejects invalid slugs and frontmatter', () => {
    assert.throws(() => {
      parsePostSource(
        'Bad_Slug',
        '---\ntitle: x\npublishedAt: 2026-01-01\n---',
      );
    }, /slug/);
    assert.throws(() => {
      parsePostSource(
        'ok-slug',
        '---\ntitle: x\npublishedAt: 2026-02-30\n---\n\nbody',
      );
    }, /有效日期/);
  });
});
