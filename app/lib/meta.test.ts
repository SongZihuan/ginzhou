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
    assert.deepEqual(getProperty(homeTags, 'og:image:type'), {
      property: 'og:image:type',
      content: 'image/png',
    });
    assert.deepEqual(getProperty(homeTags, 'og:image:width'), {
      property: 'og:image:width',
      content: '1200',
    });
    assert.deepEqual(getProperty(homeTags, 'og:image:height'), {
      property: 'og:image:height',
      content: '630',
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
    assert.deepEqual(getProperty(postTags, 'og:image:type'), {
      property: 'og:image:type',
      content: 'image/png',
    });
    assert.deepEqual(getProperty(postTags, 'og:image:width'), {
      property: 'og:image:width',
      content: '1200',
    });
    assert.deepEqual(getProperty(postTags, 'og:image:height'), {
      property: 'og:image:height',
      content: '630',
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
    assert.deepEqual(getProperty(relativeTags, 'og:image:type'), {
      property: 'og:image:type',
      content: 'image/png',
    });
    assert.equal(getProperty(relativeTags, 'og:image:width'), undefined);
    assert.equal(getProperty(relativeTags, 'og:image:height'), undefined);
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
      image: 'https://cdn.example.com/cover.jpg',
    });
    assert.deepEqual(getProperty(absoluteTags, 'og:image'), {
      property: 'og:image',
      content: 'https://cdn.example.com/cover.jpg',
    });
    assert.deepEqual(getProperty(absoluteTags, 'og:image:alt'), {
      property: 'og:image:alt',
      content: '远方来信 - 青轴志',
    });
    assert.deepEqual(getProperty(absoluteTags, 'og:image:type'), {
      property: 'og:image:type',
      content: 'image/jpeg',
    });
    assert.equal(getProperty(absoluteTags, 'og:image:width'), undefined);
    assert.equal(getProperty(absoluteTags, 'og:image:height'), undefined);
    assert.deepEqual(getName(absoluteTags, 'twitter:image'), {
      name: 'twitter:image',
      content: 'https://cdn.example.com/cover.jpg',
    });
    assert.deepEqual(getName(absoluteTags, 'twitter:image:alt'), {
      name: 'twitter:image:alt',
      content: '远方来信 - 青轴志',
    });

    const unknownExtTags = pageMeta({
      title: '无后缀封面 - 青轴志',
      description: '示例摘要',
      siteName: '青轴志',
      author: '青轴',
      path: '/p/unknown',
      type: 'article',
      image: 'https://cdn.example.com/images/cover?w=800',
    });
    assert.equal(getProperty(unknownExtTags, 'og:image:type'), undefined);
    assert.equal(getProperty(unknownExtTags, 'og:image:width'), undefined);
    assert.equal(getProperty(unknownExtTags, 'og:image:height'), undefined);

    const explicitMetaTags = pageMeta({
      title: '显式尺寸封面 - 青轴志',
      description: '示例摘要',
      siteName: '青轴志',
      author: '青轴',
      path: '/p/explicit',
      type: 'article',
      image: 'https://cdn.example.com/images/cover',
      imageType: 'image/webp',
      imageWidth: 1600,
      imageHeight: 900,
    });
    assert.deepEqual(getProperty(explicitMetaTags, 'og:image:type'), {
      property: 'og:image:type',
      content: 'image/webp',
    });
    assert.deepEqual(getProperty(explicitMetaTags, 'og:image:width'), {
      property: 'og:image:width',
      content: '1600',
    });
    assert.deepEqual(getProperty(explicitMetaTags, 'og:image:height'), {
      property: 'og:image:height',
      content: '900',
    });
  });

  it('preserves noindex and omits canonical and og:url for 404 pages', () => {
    const notFoundTags = pageMeta({
      title: '404 页面未找到 - 青轴志',
      description: '请求的页面不存在。',
      siteName: '青轴志',
      author: '青轴',
      index: false,
    });
    assert.deepEqual(getName(notFoundTags, 'robots'), {
      name: 'robots',
      content: NOINDEX_ROBOTS,
    });
    assert.equal(getCanonical(notFoundTags), undefined);
    assert.equal(getProperty(notFoundTags, 'og:url'), undefined);
    assert.equal(robotsContent(true, true), NOINDEX_ROBOTS);
  });
});
