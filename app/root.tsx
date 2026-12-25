import '@fontsource/roboto-mono/400.css';
import '@fontsource/roboto-mono/700.css';
import { Links, Meta, Outlet, Scripts } from 'react-router';
import './app.css';

export const links = () => [
  { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
  {
    rel: 'alternate',
    type: 'application/rss+xml',
    title: '青轴志 RSS',
    href: '/feed.xml',
  },
];

export default function Root() {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <meta name="theme-color" content="#fafafa" />
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
