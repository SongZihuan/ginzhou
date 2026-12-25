import { Link, useLocation } from 'react-router';
import type { SiteConfig, TocEntry } from '../../scripts/content/types.ts';
import { DesktopSidebarToc } from './ArticleToc.tsx';

export function SiteHeader(props: {
  readonly site: SiteConfig;
  readonly isHome: boolean;
  readonly toc?: readonly TocEntry[];
}) {
  const { site, isHome, toc = [] } = props;
  const { pathname } = useLocation();

  return (
    <header className="site-sidebar">
      <div className="site-sidebar-inner">
        <div className="masthead">
          {isHome ? (
            <h1 className="wordmark">
              <Link to="/">{site.name}</Link>
            </h1>
          ) : (
            <p className="wordmark">
              <Link to="/">{site.name}</Link>
            </p>
          )}
          <p className="tagline">{site.tagline}</p>
        </div>

        <nav className="site-nav" aria-label="主导航">
          <ul>
            {site.nav.map((item) => {
              if (item.to) {
                const active =
                  item.to === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.to);
                return (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              }
              return (
                <li key={item.label}>
                  <a href={item.href} target="_blank" rel="noopener noreferrer">
                    {item.label}
                    <span className="sr-only">（新窗口打开）</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <DesktopSidebarToc entries={toc} />
      </div>
    </header>
  );
}
