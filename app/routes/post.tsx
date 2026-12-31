import { Link } from 'react-router';
import { MobileArticleToc } from '../components/ArticleToc.tsx';
import { ReadingProgress } from '../components/ReadingProgress.tsx';
import { loadCompiledPost, loadSiteConfig } from '../lib/content.server.ts';
import { formatChineseDate } from '../lib/date.ts';
import { pageMeta } from '../lib/meta.ts';
import {
  articleStructuredData,
  breadcrumbStructuredData,
} from '../lib/structured-data.ts';
import type { Route } from './+types/post';

export function loader({ params }: Route.LoaderArgs) {
  const site = loadSiteConfig();
  const post = loadCompiledPost(params.slug);
  if (!post) {
    return {
      siteName: site.name,
      author: site.author,
      post: null,
      structuredData: [],
    };
  }
  return {
    siteName: site.name,
    author: site.author,
    post,
    structuredData: [
      articleStructuredData(site, post),
      breadcrumbStructuredData([
        { name: '首页', path: '/' },
        { name: post.title, path: `/p/${post.slug}` },
      ]),
    ],
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [];
  const { post, siteName, author } = loaderData;
  if (!post) {
    return pageMeta({
      title: `404 页面未找到 - ${siteName}`,
      description: '请求的文章不存在或已移除。',
      siteName,
      author,
      index: false,
    });
  }
  return pageMeta({
    title: `${post.title} - ${siteName}`,
    description: post.description,
    siteName,
    author,
    path: `/p/${post.slug}`,
    type: 'article',
    image: post.cover,
    imageAlt: post.cover ? (post.coverAlt ?? post.title) : undefined,
    publishedTime: post.publishedAt,
    modifiedTime: post.updatedAt ?? post.publishedAt,
    structuredData: loaderData.structuredData,
  });
}

function PostNotFound() {
  return (
    <main id="content" tabIndex={-1} className="not-found-main">
      <p className="not-found-code" aria-hidden="true">
        404
      </p>
      <h1 className="not-found-title">页面未找到</h1>
      <p className="not-found-desc">这篇内容不存在，或已被移动。</p>
      <p>
        <Link to="/" className="back-link">
          返回首页
        </Link>
      </p>
    </main>
  );
}

function PostNeighbors(props: {
  readonly prev: { readonly slug: string; readonly title: string } | null;
  readonly next: { readonly slug: string; readonly title: string } | null;
}) {
  if (!props.prev && !props.next) return null;
  return (
    <nav className="post-neighbors" aria-label="相邻文章">
      {props.prev ? (
        <div className="neighbor-item neighbor-prev">
          <span className="neighbor-label">上一篇</span>
          <Link to={`/p/${props.prev.slug}`}>{props.prev.title}</Link>
        </div>
      ) : (
        <div className="neighbor-item" />
      )}
      {props.next ? (
        <div className="neighbor-item neighbor-next">
          <span className="neighbor-label">下一篇</span>
          <Link to={`/p/${props.next.slug}`}>{props.next.title}</Link>
        </div>
      ) : (
        <div className="neighbor-item" />
      )}
    </nav>
  );
}

function PostUpdated(props: {
  readonly updatedAt?: string;
  readonly publishedAt: string;
}) {
  if (!props.updatedAt || props.updatedAt === props.publishedAt) return null;
  const text = formatChineseDate(props.updatedAt);
  if (!text) return null;
  return (
    <p className="article-updated">
      更新于 <time dateTime={props.updatedAt}>{text}</time>
    </p>
  );
}

export default function PostPage({ loaderData }: Route.ComponentProps) {
  const { post, author } = loaderData;
  if (!post) return <PostNotFound />;

  const publishedText = formatChineseDate(post.publishedAt) ?? post.publishedAt;

  return (
    <>
      <ReadingProgress />
      <main id="content" tabIndex={-1} className="article-main">
        <article aria-labelledby="article-title">
          <header className="article-header">
            <h1 id="article-title" className="article-title">
              {post.title}
            </h1>
            {post.subtitle ? (
              <p className="article-subtitle">{post.subtitle}</p>
            ) : null}
            <p className="article-meta">
              <span className="article-author">{author}</span>
              <time dateTime={post.publishedAt}>{publishedText}</time>
              {post.category ? <span>{post.category}</span> : null}
            </p>
            <PostUpdated
              updatedAt={post.updatedAt}
              publishedAt={post.publishedAt}
            />
            {post.cover ? (
              <figure className="article-cover">
                <img
                  src={post.cover}
                  alt={post.coverAlt ?? post.title}
                  decoding="async"
                />
              </figure>
            ) : null}
          </header>

          <MobileArticleToc entries={post.toc} />

          <div
            className="prose"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: HTML is compiled at build time from local Markdown with raw HTML stripped and protocols sanitized.
            dangerouslySetInnerHTML={{ __html: post.html }}
          />
        </article>

        <PostNeighbors prev={post.prev} next={post.next} />

        <p className="article-back-bottom">
          <Link to="/">← 返回首页</Link>
        </p>
      </main>
    </>
  );
}
