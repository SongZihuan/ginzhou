import { Link } from 'react-router';
import { loadPostsIndex, loadSiteConfig } from '../lib/content.server.ts';
import { formatChineseDate } from '../lib/date.ts';
import { pageMeta } from '../lib/meta.ts';
import { siteStructuredData } from '../lib/structured-data.ts';
import type { Route } from './+types/home';

export function loader() {
  const site = loadSiteConfig();
  const posts = loadPostsIndex();
  return {
    siteName: site.name,
    tagline: site.tagline,
    description: site.description,
    author: site.author,
    posts,
    structuredData: [siteStructuredData(site)],
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [];
  return pageMeta({
    title: `${loaderData.siteName} - ${loaderData.tagline}`,
    description: loaderData.description,
    siteName: loaderData.siteName,
    author: loaderData.author,
    path: '/',
    type: 'website',
    structuredData: loaderData.structuredData,
  });
}

export default function HomePage({ loaderData }: Route.ComponentProps) {
  const { posts, author } = loaderData;

  return (
    <main id="content" tabIndex={-1} className="feed-main">
      {posts.length === 0 ? (
        <p className="feed-empty">暂无已发布文章。</p>
      ) : (
        <ol className="post-feed" aria-label="文章列表">
          {posts.map((post) => {
            const dateLabel =
              formatChineseDate(post.publishedAt) ?? post.publishedAt;
            return (
              <li key={post.slug} className="feed-item">
                <article>
                  <div className="feed-kicker">
                    <time dateTime={post.publishedAt}>{dateLabel}</time>
                    {post.category ? <span>{post.category}</span> : null}
                  </div>
                  <hr className="feed-rule" />
                  <h2 className="feed-title">
                    <Link to={`/p/${post.slug}`}>{post.title}</Link>
                  </h2>
                  {post.subtitle ? (
                    <p className="feed-subtitle">{post.subtitle}</p>
                  ) : null}
                  <p className="feed-byline">By {author}</p>
                  {post.previewParagraphs.length > 0 ? (
                    <div className="feed-preview">
                      {post.previewParagraphs.map((paragraph, idx) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: preview paragraphs are static build-time snapshots that may repeat phrases.
                        <p key={idx}>{paragraph}</p>
                      ))}
                    </div>
                  ) : null}
                  <p className="feed-more">
                    <Link to={`/p/${post.slug}`}>继续阅读 →</Link>
                  </p>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
