import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_OG_IMAGE_ALT,
  INDEX_ROBOTS,
  type MetaDescriptor,
  NOINDEX_ROBOTS,
  pageMeta,
  robotsContent,
} from './meta.ts';

function getProperty(tags: readonly MetaDescriptor[], prop: string) {
  return tags.find((tag) => 'property' in tag && tag.property === prop);
}

function getName(tags: readonly MetaDescriptor[], name: string) {
  return tags.find((tag) => 'name' in tag && tag.name === name);
}

function getCanonical(tags: readonly MetaDescriptor[]) {
  return tags.find(
    (tag) =>
      'tagName' in tag && tag.tagName === 'link' && tag.rel === 'canonical',
  );
}

describe('pageMeta', () => {
  it('falls back to default OG image when image is omitted', () => {
    const homeTags = pageMeta({
      title: '青轴志 - 深度 源於廣納',
      description: '个人写作与长文随笔',
      siteName: '青轴志',
      author: '青轴',
      path: '/',
    });
    assert.deepEqual(getCanonical(homeTags), {
      tagName: 'link',
      rel: 'canonical',
      href: 'https://ginzhou.song-zh.com/',
    });
    assert.deepEqual(getProperty(homeTags, 'og:image'), {
      property: 'og:image',
      content: 'https://ginzhou.song-zh.com/og-default.png',
    });
    assert.deepEqual(getProperty(homeTags, 'og:image:alt'), {
      property: 'og:image:alt',
      content: DEFAULT_OG_IMAGE_ALT,
    });
    assert.deepEqual(getName(homeTags, 'twitter:image'), {
      name: 'twitter:image',
      content: 'https://ginzhou.song-zh.com/og-default.png',
    });
    assert.deepEqual(getName(homeTags, 'twitter:image:alt'), {
      name: 'twitter:image:alt',
      content: DEFAULT_OG_IMAGE_ALT,
    });
    assert.deepEqual(getName(homeTags, 'twitter:card'), {
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    assert.deepEqual(getName(homeTags, 'robots'), {
      name: 'robots',
      content: INDEX_ROBOTS,
    });

    const postTags = pageMeta({
      title: '春日游记 - 青轴志',
      description: '示例摘要',
      siteName: '青轴志',
      author: '青轴',
      path: '/p/spring-notes',
      type: 'article',
    });
    assert.deepEqual(getCanonical(postTags), {
      tagName: 'link',
      rel: 'canonical',
      href: 'https://ginzhou.song-zh.com/p/spring-notes',
    });
    assert.deepEqual(getProperty(postTags, 'og:image'), {
      property: 'og:image',
      content: 'https://ginzhou.song-zh.com/og-default.png',
    });
    assert.deepEqual(getName(postTags, 'twitter:image'), {
      name: 'twitter:image',
      content: 'https://ginzhou.song-zh.com/og-default.png',
    });
  });

  it('prefers article cover image over default OG image', () => {
    const relativeTags = pageMeta({
      title: '春日游记 - 青轴志',
      description: '示例摘要',
      siteName: '青轴志',
      author: '青轴',
      path: '/p/spring-notes',
      type: 'article',
      image: '/p/spring-notes/cover.png',
      imageAlt: '春日封面图',
    });
    assert.deepEqual(getProperty(relativeTags, 'og:image'), {
      property: 'og:image',
      content: 'https://ginzhou.song-zh.com/p/spring-notes/cover.png',
    });
    assert.deepEqual(getProperty(relativeTags, 'og:image:alt'), {
      property: 'og:image:alt',
      content: '春日封面图',
    });
    assert.deepEqual(getName(relativeTags, 'twitter:image'), {
      name: 'twitter:image',
      content: 'https://ginzhou.song-zh.com/p/spring-notes/cover.png',
    });
    assert.deepEqual(getName(relativeTags, 'twitter:image:alt'), {
      name: 'twitter:image:alt',
      content: '春日封面图',
    });
    assert.deepEqual(getName(relativeTags, 'twitter:card'), {
      name: 'twitter:card',
      content: 'summary_large_image',
    });

    const absoluteTags = pageMeta({
      title: '远方来信 - 青轴志',
      description: '示例摘要',
      siteName: '青轴志',
      author: '青轴',
      path: '/p/letter',
      type: 'article',
      image: 'https://cdn.example.com/cover.png',
    });
    assert.deepEqual(getProperty(absoluteTags, 'og:image'), {
      property: 'og:image',
      content: 'https://cdn.example.com/cover.png',
    });
    assert.deepEqual(getProperty(absoluteTags, 'og:image:alt'), {
      property: 'og:image:alt',
      content: '远方来信 - 青轴志',
    });
    assert.deepEqual(getName(absoluteTags, 'twitter:image'), {
      name: 'twitter:image',
      content: 'https://cdn.example.com/cover.png',
    });
    assert.deepEqual(getName(absoluteTags, 'twitter:image:alt'), {
      name: 'twitter:image:alt',
      content: '远方来信 - 青轴志',
    });
  });

  it('preserves noindex for 404 pages and noindex sites', () => {
    const notFoundTags = pageMeta({
      title: '404 页面未找到 - 青轴志',
      description: '请求的页面不存在。',
      siteName: '青轴志',
      author: '青轴',
      path: '/404',
      index: false,
    });
    assert.deepEqual(getName(notFoundTags, 'robots'), {
      name: 'robots',
      content: NOINDEX_ROBOTS,
    });
    assert.equal(robotsContent(true, true), NOINDEX_ROBOTS);
  });
});
