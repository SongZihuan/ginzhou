import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compileContent,
  parsePostSource,
  parseSiteConfig,
  resolveContentDir,
  sortAndLinkPosts,
} from './compiler.ts';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const buildContentScript = join(repoRoot, 'scripts', 'build-content.ts');
const sampleContentDir = join(repoRoot, 'tests', 'fixtures', 'sample-content');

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
    assert.equal(sorted[0]?.prev?.slug, 'alpha');
    assert.equal(sorted[0]?.next?.slug, 'alpha');
    assert.deepEqual(sorted[0]?.aliases, ['b1']);
    assert.equal(sorted[1]?.slug, 'alpha');
    assert.equal(sorted[1]?.prev?.slug, 'beta');
    assert.equal(sorted[1]?.next?.slug, 'beta');
  });

  it('cycles prev/next across the first and last published posts', () => {
    const newest = parsePostSource(
      'newest',
      '---\ntitle: 新\npublishedAt: 2026-03-01\n---\n\n新。',
    );
    const middle = parsePostSource(
      'middle',
      '---\ntitle: 中\npublishedAt: 2026-02-01\n---\n\n中。',
    );
    const oldest = parsePostSource(
      'oldest',
      '---\ntitle: 旧\npublishedAt: 2026-01-01\n---\n\n旧。',
    );
    const draft = parsePostSource(
      'draft-post',
      '---\ntitle: 草稿\npublishedAt: 2026-04-01\ndraft: true\n---\n\n草稿。',
    );

    const sorted = sortAndLinkPosts([oldest, draft, newest, middle]);
    assert.deepEqual(
      sorted.map((post) => post.slug),
      ['newest', 'middle', 'oldest'],
    );
    assert.equal(sorted[0]?.prev?.slug, 'oldest');
    assert.equal(sorted[0]?.next?.slug, 'middle');
    assert.equal(sorted[1]?.prev?.slug, 'newest');
    assert.equal(sorted[1]?.next?.slug, 'oldest');
    assert.equal(sorted[2]?.prev?.slug, 'middle');
    assert.equal(sorted[2]?.next?.slug, 'newest');
  });

  it('omits prev/next when only one post is published', () => {
    const only = parsePostSource(
      'only-post',
      '---\ntitle: 唯一\npublishedAt: 2026-01-01\n---\n\n唯一。',
    );
    const draft = parsePostSource(
      'hidden-draft',
      '---\ntitle: 草稿\npublishedAt: 2026-02-01\ndraft: true\n---\n\n草稿。',
    );

    const sorted = sortAndLinkPosts([only, draft]);
    assert.equal(sorted.length, 1);
    assert.equal(sorted[0]?.slug, 'only-post');
    assert.equal(sorted[0]?.prev, null);
    assert.equal(sorted[0]?.next, null);
  });

  it('points two published posts at each other', () => {
    const newer = parsePostSource(
      'newer',
      '---\ntitle: 较新\npublishedAt: 2026-02-01\n---\n\n较新。',
    );
    const older = parsePostSource(
      'older',
      '---\ntitle: 较旧\npublishedAt: 2026-01-01\n---\n\n较旧。',
    );

    const sorted = sortAndLinkPosts([older, newer]);
    assert.equal(sorted[0]?.slug, 'newer');
    assert.equal(sorted[0]?.prev?.slug, 'older');
    assert.equal(sorted[0]?.next?.slug, 'older');
    assert.equal(sorted[1]?.slug, 'older');
    assert.equal(sorted[1]?.prev?.slug, 'newer');
    assert.equal(sorted[1]?.next?.slug, 'newer');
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

describe('resolveContentDir', () => {
  it('throws a Chinese error with local setup guidance when unset', () => {
    const previous = process.env.GINZHOU_CONTENT_DIR;
    delete process.env.GINZHOU_CONTENT_DIR;
    try {
      assert.throws(
        () => resolveContentDir('/repo'),
        (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.match(error.message, /未设置环境变量 GINZHOU_CONTENT_DIR/);
          assert.match(error.message, /ginzhou-content/);
          return true;
        },
      );
    } finally {
      if (previous !== undefined) {
        process.env.GINZHOU_CONTENT_DIR = previous;
      }
    }
  });

  it('resolves relative paths against rootDir and preserves absolute paths', () => {
    assert.equal(
      resolveContentDir('/repo', 'tests/fixtures/sample-content'),
      resolve('/repo', 'tests/fixtures/sample-content'),
    );
    assert.equal(
      resolveContentDir('/repo', '/abs/content-dir'),
      '/abs/content-dir',
    );
  });

  it('rejects empty or whitespace-only values', () => {
    assert.throws(
      () => resolveContentDir('/repo', ''),
      /GINZHOU_CONTENT_DIR 已设置但为空/,
    );
    assert.throws(
      () => resolveContentDir('/repo', '   '),
      /GINZHOU_CONTENT_DIR 已设置但为空/,
    );
  });
});

function withTempDir(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'ginzhou-content-test-'));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('compileContent', () => {
  it('compiles sample fixture with prev/next, images, aliases, and excludes drafts', () => {
    withTempDir((tmp) => {
      const generatedDir = join(tmp, 'generated');
      const publicPostsDir = join(tmp, 'public-p');
      const result = compileContent({
        contentDir: sampleContentDir,
        generatedDir,
        publicPostsDir,
      });

      assert.equal(result.site.name, '示例志');
      assert.equal(result.posts.length, 2);

      const [newer, older] = result.posts;
      assert.equal(newer?.slug, 'paper-lantern');
      assert.equal(older?.slug, 'midnight-ferry');
      assert.equal(newer?.prev?.slug, 'midnight-ferry');
      assert.equal(newer?.next?.slug, 'midnight-ferry');
      assert.equal(older?.prev?.slug, 'paper-lantern');
      assert.equal(older?.next?.slug, 'paper-lantern');
      assert.deepEqual(newer?.aliases, ['lantern-old']);
      assert.deepEqual(older?.aliases, ['ferry-v1']);

      assert.equal(
        existsSync(join(generatedDir, 'posts', 'unfinished-draft.json')),
        false,
      );
      const index = JSON.parse(
        readFileSync(join(generatedDir, 'posts-index.json'), 'utf8'),
      ) as Array<{ slug: string }>;
      assert.deepEqual(
        index.map((item) => item.slug),
        ['paper-lantern', 'midnight-ferry'],
      );
      assert.equal(
        existsSync(join(publicPostsDir, 'paper-lantern', 'cover.png')),
        true,
      );
      assert.equal(
        existsSync(join(publicPostsDir, 'paper-lantern', 'diagram.png')),
        true,
      );
    });
  });

  it('rejects missing or incomplete content directories', () => {
    withTempDir((tmp) => {
      const generatedDir = join(tmp, 'generated');
      const publicPostsDir = join(tmp, 'public-p');

      assert.throws(
        () =>
          compileContent({
            contentDir: join(tmp, 'missing'),
            generatedDir,
            publicPostsDir,
          }),
        /内容目录不存在或不是目录/,
      );

      const notADir = join(tmp, 'plain-file');
      writeFileSync(notADir, 'hello', 'utf8');
      assert.throws(
        () =>
          compileContent({
            contentDir: notADir,
            generatedDir,
            publicPostsDir,
          }),
        /内容目录不存在或不是目录/,
      );

      const noSite = join(tmp, 'no-site');
      mkdirSync(join(noSite, 'posts'), { recursive: true });
      assert.throws(
        () =>
          compileContent({
            contentDir: noSite,
            generatedDir,
            publicPostsDir,
          }),
        /缺少站点配置 site\.yml/,
      );

      const noPosts = join(tmp, 'no-posts');
      mkdirSync(noPosts, { recursive: true });
      writeFileSync(join(noPosts, 'site.yml'), 'name: 示例\n', 'utf8');
      assert.throws(
        () =>
          compileContent({
            contentDir: noPosts,
            generatedDir,
            publicPostsDir,
          }),
        /缺少文章目录 posts/,
      );
    });
  });

  it('exits non-zero in CLI when GINZHOU_CONTENT_DIR is unset, invalid, or empty', () => {
    const unsetEnv = { ...process.env };
    delete unsetEnv.GINZHOU_CONTENT_DIR;
    const unset = spawnSync(process.execPath, [buildContentScript], {
      env: unsetEnv,
      encoding: 'utf8',
    });
    assert.notEqual(unset.status, 0);
    assert.match(unset.stderr, /未设置环境变量 GINZHOU_CONTENT_DIR/);
    assert.match(unset.stderr, /ginzhou-content/);

    const missing = spawnSync(process.execPath, [buildContentScript], {
      env: {
        ...process.env,
        GINZHOU_CONTENT_DIR: 'tests/fixtures/does-not-exist',
      },
      encoding: 'utf8',
    });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /内容目录不存在或不是目录/);

    const empty = spawnSync(process.execPath, [buildContentScript], {
      env: { ...process.env, GINZHOU_CONTENT_DIR: '' },
      encoding: 'utf8',
    });
    assert.notEqual(empty.status, 0);
    assert.match(empty.stderr, /GINZHOU_CONTENT_DIR 已设置但为空/);
  });
});
