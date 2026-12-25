import { Link } from 'react-router';
import { SiteFooter } from '../components/SiteFooter.tsx';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { loadSiteConfig } from '../lib/content.server.ts';
import { pageMeta } from '../lib/meta.ts';
import type { Route } from './+types/not-found';

export function loader() {
  return { site: loadSiteConfig() };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const siteName = loaderData?.site.name ?? '青轴志';
  const author = loaderData?.site.author ?? '青轴';
  return pageMeta({
    title: `404 页面未找到 - ${siteName}`,
    description: '请求的页面不存在。',
    siteName,
    author,
    path: '/404',
    index: false,
  });
}

export default function NotFoundPage({ loaderData }: Route.ComponentProps) {
  return (
    <div className="blog-shell">
      <a className="skip-link" href="#content">
        跳到正文
      </a>
      <div className="blog-grid">
        <SiteHeader site={loaderData.site} isHome={false} />
        <div className="blog-column">
          <main id="content" tabIndex={-1} className="not-found-main">
            <p className="not-found-code" aria-hidden="true">
              404
            </p>
            <h1 className="not-found-title">页面未找到</h1>
            <p className="not-found-desc">
              你访问的地址不存在，或内容已调整路径。
            </p>
            <p>
              <Link to="/" className="back-link">
                返回首页
              </Link>
            </p>
          </main>
          <SiteFooter site={loaderData.site} />
        </div>
      </div>
    </div>
  );
}
