# 青轴志

极简只读的个人写作与长文站点，基于 **React Router
v8**（构建期静态预渲染，`ssr: false`）、**Vite 8**、本地自托管 **Roboto Mono**
与 **Cloudflare Workers Static Assets**（纯静态托管，无 `main` Worker 脚本）。

所有 Markdown 文章在构建期直接编译为已净化的静态
HTML、目录（TOC）与阅读统计，浏览器端 **0 KB** Markdown/代码高亮解析依赖。

## 常用命令

```bash
pnpm install
pnpm run dev            # 本地开发（自动编译 content/）
pnpm run check          # Biome 检查 + TypeScript 类型检查
pnpm test               # 运行单元测试
pnpm run build          # 构建并预渲染全站静态产物到 build/client/
pnpm run preview        # 使用 wrangler dev 本地预览静态产物
pnpm run deploy:dry-run # 校验 Cloudflare 部署配置
```

## 新增或修改文章

1. 在 `content/posts/<slug>/` 下创建 `index.md`（`<slug>`
   仅使用小写字母、数字和连字符，最终 URL 为 `/p/<slug>`）。
2. 如需配图或封面，将图片放在同一目录，使用相对路径引用（如
   `./cover.png`），构建期会自动复制到 `public/p/<slug>/`。
3. Frontmatter 字段说明：

```yaml
---
title: 文章标题
subtitle: Optional English Subtitle
description: 可选摘要（缺省自动截取正文前 120 字）
publishedAt: 2026-12-25
updatedAt: 2026-12-26 # 可选
cover: ./cover.png # 可选
coverAlt: 封面描述 # 可选
draft: false # true 时不发布
aliases: # 可选：旧链接 301 重定向到 /p/<slug>
  - aac
---
```

4. 站点名称、标语、导航链接、默认域名等维护在 `content/site.yml`。

## Cloudflare 部署

`wrangler.jsonc` 使用纯静态资源托管（无 `main` 脚本）。绑定正式域名时，取消
`wrangler.jsonc` 中 `routes` 的注释并填入域名。

支持构建期环境变量：

- `SITE_URL`：覆盖 `content/site.yml` 中的
  `url`（canonical、`sitemap.xml`、`feed.xml`、`robots.txt` 与 OG
  标签均使用该值）。
- `SITE_NOINDEX`：设为 `1` 或 `true` 时（适合预览环境），全部页面输出
  `noindex`，`robots.txt` 设为 `Disallow: /`。

部署命令：

```bash
SITE_URL=https://你的域名 npx wrangler deploy
```
