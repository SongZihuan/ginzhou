import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { TocEntry } from '../../scripts/content/types.ts';

function useActiveHeading(entries: readonly TocEntry[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(
    entries[0]?.id ?? null,
  );

  useEffect(() => {
    if (entries.length < 2 || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const elements = entries
      .map((entry) => document.getElementById(entry.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (records) => {
        const visible = records.find((record) => record.isIntersecting);
        if (visible?.target.id) {
          setActiveId(visible.target.id);
        }
      },
      { rootMargin: '-12% 0px -75% 0px', threshold: 0 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [entries]);

  return activeId;
}

function TocList(props: {
  readonly entries: readonly TocEntry[];
  readonly activeId: string | null;
}) {
  return (
    <ol className="toc-list">
      {props.entries.map((entry) => (
        <li
          key={entry.id}
          className={entry.depth === 3 ? 'toc-item toc-item-sub' : 'toc-item'}
        >
          <Link
            to={`#${entry.id}`}
            aria-current={props.activeId === entry.id ? 'location' : undefined}
          >
            {entry.text}
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function DesktopSidebarToc(props: {
  readonly entries: readonly TocEntry[];
}) {
  const activeId = useActiveHeading(props.entries);
  if (props.entries.length < 2) return null;

  return (
    <aside className="sidebar-toc" aria-labelledby="sidebar-toc-heading">
      <p id="sidebar-toc-heading" className="toc-title">
        目录
      </p>
      <TocList entries={props.entries} activeId={activeId} />
    </aside>
  );
}

export function MobileArticleToc(props: {
  readonly entries: readonly TocEntry[];
}) {
  const activeId = useActiveHeading(props.entries);
  if (props.entries.length < 2) return null;

  return (
    <aside className="article-toc-mobile" aria-label="文章目录">
      <details className="toc-mobile">
        <summary className="toc-summary">
          目录（{props.entries.length}）
        </summary>
        <TocList entries={props.entries} activeId={activeId} />
      </details>
    </aside>
  );
}
