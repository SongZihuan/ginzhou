import type { SiteConfig } from '../../scripts/content/types.ts';
import { BUILD_DATE, formatCopyrightYears } from '../lib/date.ts';

export function SiteFooter(props: { readonly site: SiteConfig }) {
  const { site } = props;
  const years = formatCopyrightYears(BUILD_DATE, site.startYear);

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p className="footer-copy">
          © {years} {site.footer.copyright}
        </p>
        <p className="footer-links">
          <a href="/feed.xml">RSS</a>
        </p>
      </div>
    </footer>
  );
}
