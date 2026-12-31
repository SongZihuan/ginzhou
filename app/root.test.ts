import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const rootSource = readFileSync(
  fileURLToPath(new URL('./root.tsx', import.meta.url)),
  'utf8',
);

describe('root scroll restoration', () => {
  it('restores scroll on client navigations via ScrollRestoration', () => {
    assert.match(
      rootSource,
      /import \{[^}]*ScrollRestoration[^}]*\} from 'react-router'/,
    );
    const outletIndex = rootSource.indexOf('<Outlet />');
    const restorationIndex = rootSource.indexOf('<ScrollRestoration />');
    const scriptsIndex = rootSource.indexOf('<Scripts />');
    assert.notEqual(outletIndex, -1);
    assert.notEqual(restorationIndex, -1);
    assert.notEqual(scriptsIndex, -1);
    assert.ok(
      outletIndex < restorationIndex && restorationIndex < scriptsIndex,
      'ScrollRestoration 应放在 Outlet 之后、Scripts 之前',
    );
  });

  it('routes in-page hash links through React Router', () => {
    const tocSource = readFileSync(
      fileURLToPath(new URL('./components/ArticleToc.tsx', import.meta.url)),
      'utf8',
    );
    const layoutSource = readFileSync(
      fileURLToPath(new URL('./routes/layout.tsx', import.meta.url)),
      'utf8',
    );
    const notFoundSource = readFileSync(
      fileURLToPath(new URL('./routes/not-found.tsx', import.meta.url)),
      'utf8',
    );

    assert.match(tocSource, /<Link\s+to=\{`#\$\{entry\.id\}`\}/);
    assert.doesNotMatch(tocSource, /<a\s+href=\{`#\$\{entry\.id\}`\}/);
    const skipSource = readFileSync(
      fileURLToPath(new URL('./components/SkipLink.tsx', import.meta.url)),
      'utf8',
    );
    assert.match(layoutSource, /<SkipLink \/>/);
    assert.match(notFoundSource, /<SkipLink \/>/);
    assert.match(skipSource, /to="#content"/);
    assert.match(skipSource, /getElementById\('content'\)\?\.focus\(\)/);
  });
});
