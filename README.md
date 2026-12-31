# 青轴志

极简只读的个人写作与长文站点，基于 **React Router
v8**（构建期静态预渲染，`ssr: false`）、**Vite 8**、本地自托管 **Roboto Mono**
与 **Cloudflare Workers Static Assets**（纯静态托管，无 `main` Worker 脚本）。

所有 Markdown 文章在构建期直接编译为已净化的静态
HTML、目录（TOC）与阅读统计，浏览器端 **0 KB** Markdown/代码高亮解析依赖。

## 常用命令

```bash
pnpm install
export GINZHOU_CONTENT_DIR=../ginzhou-content # 或 tests/fixtures/sample-content
pnpm run dev            # 本地开发（自动编译内容目录）
pnpm run check          # Biome 检查 + TypeScript 类型检查 + 仓库防护检查
pnpm test               # 运行单元测试
pnpm run build          # 构建并预渲染全站静态产物到 build/client/
pnpm run preview        # 使用 wrangler dev 本地预览静态产物
pnpm run deploy:dry-run # 校验 Cloudflare 部署配置
```

## 新增或修改文章

1. 在内容目录的 `posts/<slug>/` 下创建 `index.md`（`<slug>`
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

4. 站点名称、标语、导航链接、默认域名等维护在内容目录的 `site.yml`。

### 本地内容目录（`GINZHOU_CONTENT_DIR`）

站点真实内容已迁往独立私有内容仓 `ginzhou-content`，本代码仓不再包含
`content/`。构建或本地开发前必须设置环境变量 `GINZHOU_CONTENT_DIR`（相对路径以
仓库根目录为准，目录须包含 `site.yml` 与 `posts/`）。未设置、为空或目录无效时，
内容构建会直接报错并非零退出。

有权限访问私有内容仓时，将其克隆到本仓库同级目录后运行：

```bash
GINZHOU_CONTENT_DIR=../ginzhou-content pnpm run verify
```

无私有内容仓权限时，可使用仓库自带的虚构样例目录验证构建与全站检查（不包含任何
真实文章）：

```bash
GINZHOU_CONTENT_DIR=tests/fixtures/sample-content pnpm run verify
```

## Cloudflare 部署

`wrangler.jsonc` 使用纯静态资源托管（无 `main` 脚本）。`routes`
已配置并启用正式域名 `ginzhou.song-zh.com`。

支持构建期环境变量：

- `GINZHOU_CONTENT_DIR`：必填，指定外部内容目录（相对路径以仓库根目录为准）。
  未设置、为空或目录无效（不存在、缺少 `site.yml` 或 `posts/`）时，内容构建直接
  失败退出。
- `SITE_URL`：覆盖 `site.yml` 中的 `url`（canonical、`sitemap.xml`、`feed.xml`、
  `robots.txt` 与 OG 标签均使用该值）。
- `SITE_NOINDEX`：设为 `1` 或 `true` 时（适合预览环境），全部页面输出
  `noindex`，`robots.txt` 设为 `Disallow: /`。

发布由 GitHub Actions 完成，不需要在本地手动部署：

- 目标为 `main` 的同仓库 Pull Request 会部署预览，地址形如
  `https://pr-<PR 号>-ginzhou.songzihuan.workers.dev`，预览全站 `noindex`。
- 合入 `main` 后会先跑检查，再把版本上传到固定预览地址
  `https://main-ginzhou.songzihuan.workers.dev`，不部署生产。
- 推送 `v*` tag，且该提交已在 `main` 历史上，才会部署生产到
  `https://ginzhou.song-zh.com`。

本地只校验部署配置：

```bash
pnpm run deploy:dry-run
```

## 许可证

本项目源代码以 [MIT License](LICENSE) 开源。

独立内容仓及历史提交中的原创文章（小说、散文等）、站点品牌名称（「青轴志」/「青轴」），以及
`public/` 下的头像、图标与 OG 分享图等媒体素材，均保留所有权利（All Rights
Reserved），不包含在 MIT 授权范围内，未经许可不得转载或商用。
