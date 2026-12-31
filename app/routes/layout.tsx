import { Link, Outlet, useLocation, useMatches } from 'react-router';
import type { TocEntry } from '../../scripts/content/types.ts';
import { SiteFooter } from '../components/SiteFooter.tsx';
import { SiteHeader } from '../components/SiteHeader.tsx';
import { loadSiteConfig } from '../lib/content.server.ts';
import type { Route } from './+types/layout';

function extractActiveToc(
  matches: readonly { readonly loaderData?: unknown }[],
): readonly TocEntry[] {
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const data = matches[i]?.loaderData;
    if (!data || typeof data !== 'object' || !('post' in data)) continue;
    const post = (data as { post?: unknown }).post;
    if (
      post &&
      typeof post === 'object' &&
      'toc' in post &&
      Array.isArray((post as { toc?: unknown }).toc)
    ) {
      return (post as { toc: readonly TocEntry[] }).toc;
    }
  }
  return [];
}

export function loader() {
  return { site: loadSiteConfig() };
}

export default function SiteLayout({ loaderData }: Route.ComponentProps) {
  const { pathname } = useLocation();
  const matches = useMatches();
  const isHome = pathname === '/';
  const toc = extractActiveToc(matches);

  return (
    <div className="blog-shell">
      <Link className="skip-link" to="#content">
        跳到正文
      </Link>
      <div className="blog-grid">
        <SiteHeader site={loaderData.site} isHome={isHome} toc={toc} />
        <div className="blog-column">
          <Outlet />
          <SiteFooter site={loaderData.site} />
        </div>
      </div>
    </div>
  );
}
