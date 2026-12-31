# 青轴志

极简只读的个人写作与长文站点，基于 **React Router
v8**（构建期静态预渲染，`ssr: false`）、**Vite 8**、本地自托管 **Roboto Mono**
与 **Cloudflare Workers Static Assets**（纯静态托管，无 `main` Worker 脚本）。

所有 Markdown 文章在构建期直接编译为已净化的静态
HTML、目录（TOC）与阅读统计，浏览器端 **0 KB** Markdown/代码高亮解析依赖。

## 双仓结构

站点采用代码仓与内容仓分离的双仓维护模式：

- **代码仓（`SongZihuan/ginzhou`，公开）**：维护前端页面、内容编译与静态预渲染脚本、单元测试、CI/CD
  工作流及虚构样例目录 `tests/fixtures/sample-content`，不包含任何真实文章或
  `content/` 目录。仓库防护检查（`pnpm run check:repo`，已包含在
  `pnpm run check` 中）会阻止 Git 追踪或暂存
  `content/`、`ginzhou-content/`、`.generated/` 与 `public/p/`。
- **内容仓（`SongZihuan/ginzhou-content`，私有）**：维护站点文章（`posts/<slug>/index.md`
  与同目录配图）、站点配置（`site.yml`）、内容格式校验与自动通知工作流。

## 本地开发

前置要求：Node.js >= 24、pnpm。

构建与本地开发前必须设置环境变量
`GINZHOU_CONTENT_DIR`（相对路径以代码仓根目录为准，目录须包含 `site.yml` 与
`posts/`）。未设置、为空或目录无效时，内容构建会直接报错并非零退出。

有私有内容仓访问权限时，将内容仓并排克隆到代码仓同级目录并设置环境变量：

```bash
git clone git@github.com:SongZihuan/ginzhou-content.git ../ginzhou-content
export GINZHOU_CONTENT_DIR=../ginzhou-content
```

无私有内容仓权限时（例如外部贡献者或公开
fork），使用仓库自带的虚构样例目录（不包含任何真实文章或图片）：

```bash
export GINZHOU_CONTENT_DIR=tests/fixtures/sample-content
```

### 常用命令

```bash
pnpm install            # 安装依赖
pnpm run dev            # 本地开发（自动编译内容目录）
pnpm run check          # Biome 检查 + TypeScript 类型检查 + 仓库防护检查
pnpm test               # 运行单元测试
pnpm run build          # 构建并预渲染全站静态产物到 build/client/
pnpm run preview        # 使用 wrangler dev 本地预览静态产物
pnpm run deploy:dry-run # 校验 Cloudflare 部署配置
pnpm run verify         # 依次执行 check、test、build 与 deploy:dry-run
```

## 内容约定

真实文章与 `site.yml` 在独立内容仓 `SongZihuan/ginzhou-content` 中维护；构建期从
`GINZHOU_CONTENT_DIR` 读取并编译到 `.generated/`，相对路径配图自动复制到
`public/p/<slug>/`。

1. 在内容目录的 `posts/<slug>/` 下创建 `index.md`（`<slug>`
   仅使用小写字母、数字和连字符，最终 URL 为 `/p/<slug>`）。
2. 如需配图或封面，将图片放在同一文章目录，使用相对路径引用（如
   `./cover.png`），构建期会自动复制到 `public/p/<slug>/`。
3. Frontmatter 字段说明：

```yaml
---
title: 文章标题
subtitle: Optional English Subtitle # 可选
category: 小说 # 可选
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

4. 站点名称、标语、描述、作者、默认域名、导航链接与页脚信息维护在内容目录的
   `site.yml`。

## 构建变量与 Cloudflare 配置

`wrangler.jsonc` 使用纯静态资源托管（无 `main` 脚本），`routes`
已配置并启用正式域名 `ginzhou.song-zh.com`。

支持构建期环境变量：

- `GINZHOU_CONTENT_DIR`：必填，指定外部内容目录（相对路径以代码仓根目录为准）。未设置、为空或目录无效（不存在、缺少
  `site.yml` 或 `posts/`）时，内容构建直接失败退出。
- `SITE_URL`：覆盖 `site.yml` 中的
  `url`（canonical、`sitemap.xml`、`feed.xml`、`robots.txt` 与 OG
  标签均使用该值）。
- `SITE_NOINDEX`：设为 `1` 或 `true` 时（适合预览环境），全部页面输出
  `noindex`，`robots.txt` 设为 `Disallow: /`。

本地只校验部署配置：

```bash
pnpm run deploy:dry-run
```

## CI 与预览

### 私有内容读取机制

代码仓 GitHub Actions Secrets 配置 `CONTENT_DEPLOY_KEY`（私有内容仓
`SongZihuan/ginzhou-content` 的只读 SSH Deploy
Key）。所有需要读取内容的工作流统一通过复合 Action
`.github/actions/checkout-content` 检出内容仓、校验 `site.yml` 与
`posts/<slug>/index.md` 并设置 `GINZHOU_CONTENT_DIR`；运行摘要仅记录内容仓提交短
SHA。

### 工作流行为

- **代码检查与测试（`.github/workflows/test.yml`）**：目标为 `main` 的
  PR（含草稿）触发，也被预览与发布工作流复用。同仓库 PR 与被复用运行通过
  `CONTENT_DEPLOY_KEY` 拉取私有内容仓（缺少密钥直接失败）；外部 fork PR
  无法访问密钥，自动回退到虚构样例 `tests/fixtures/sample-content`
  执行完整检查、测试与构建验证。
- **PR 预览（`.github/workflows/preview.yml`）**：仅目标为 `main` 的同仓库非草稿
  PR 触发，通过 `CONTENT_DEPLOY_KEY` 拉取内容仓
  `main`（不回退样例，缺少密钥直接失败），使用 Workers Previews 部署至
  `https://pr-<PR 号>-ginzhou.songzihuan.workers.dev`（全站 `SITE_NOINDEX=1`，PR
  评论记录预览地址与内容仓短 SHA）。PR
  关闭、合并或转回草稿时自动下线删除预览；外部 fork PR 不部署预览。公开仓库默认
  拦截 `pull_request_target`，因此下线不再依赖该事件。若冲突 PR 关闭时
  `pull_request` 的 closed 未触发，默认分支上的定时任务会补删残留预览。
- **`main` 固定预览（`.github/workflows/main-preview.yml`）**：固定预览规则为
  **代码仓 `main` + 内容仓 `origin/main` 最新 `v*` tag（含预发布，如
  `v0.1.1-rc.1`，按 SemVer 排序）**。推送到代码仓 `main` 分支或在 `main` 上触发
  `workflow_dispatch` 时运行，支持可选输入 `content-tag`（留空自动选取最新 `v*`
  tag；找不到任何可用 `v*` tag 或指定 tag 不合法/不在 `origin/main`
  历史上时直接失败）。先通过
  `scripts/select-release-tag.ts --include-prerelease` 解析并锁定内容提交，复用
  `test.yml` 完成检查后再上传版本到固定预览地址
  `https://main-ginzhou.songzihuan.workers.dev`（全站
  `SITE_NOINDEX=1`，不部署生产流量；缺少密钥直接失败，不回退样例；运行摘要记录代码提交与内容
  tag/SHA）。

## 生产发布与跨仓自动通知

生产发布规则为 **代码仓最新正式 `vX.Y.Z` tag + 内容仓最新正式 `vX.Y.Z`
tag**（均忽略含 `-` 的预发布 tag）。生产发布由 GitHub Actions 在 `production`
环境中完成，不需要在本地手动部署。`release.yml` 与 `content-release.yml` 共用
`release-production` 并发组串行排队，且部署前均校验已发布文章数量至少为 1 篇。

- **代码发布（`.github/workflows/release.yml`）**：向代码仓推送 `v*` tag
  时触发。先校验 tag 格式：仅正式 `vX.Y.Z` tag 且提交位于 `origin/main`
  历史上时继续发布；含 `-` 的预发布代码 tag
  会写入运行摘要并跳过，不部署生产；其他非法格式直接失败。使用
  `CONTENT_DEPLOY_KEY` 拉取内容仓历史，通过 `scripts/select-release-tag.ts`
  自动选取内容仓 `origin/main` 上最新的正式版本 tag（形如
  `vX.Y.Z`，按语义化版本取最高，忽略含 `-` 的预发布 tag），锁定该内容提交完成
  `test.yml` 检查与构建后部署到 `https://ginzhou.song-zh.com`。
- **仅更新内容发布（`.github/workflows/content-release.yml`）**：在代码仓 `main`
  分支通过 `workflow_dispatch` 手动触发，或由内容仓正式 tag 自动触发（非 `main`
  分支拒绝运行）。自动锁定代码仓 `origin/main` 上最新正式 `vX.Y.Z`
  tag（并校验该版本支持外部内容目录），以及内容仓 `origin/main` 上输入的正式
  `content-tag`（留空则选取内容仓最新正式 `vX.Y.Z` tag），锁定双仓提交完成
  `test.yml` 检查与构建后部署到 `https://ginzhou.song-zh.com`。

### 内容仓自动通知

内容仓 `SongZihuan/ginzhou-content` 推送到 `main` 分支**不再刷新站点固定预览**
（内容仓侧通知工作流的对应调整由另一个 PR 完成）；固定预览仅跟随内容仓
`origin/main` 上已打出的最新 `v*` tag（含预发布 tag）。

推送 `v*` tag 时，内容仓的 `.github/workflows/notify-web.yml` 通过 GitHub
Actions `workflow_dispatch` 通知本代码仓：

- **推送正式 `v*` tag**（名称不含 `-`，格式符合 `vX.Y.Z`，且提交位于内容仓
  `origin/main` 历史上）：触发本仓
  `content-release.yml`（`ref=main`，`inputs.content-tag=<tag>`），自动执行仅更新内容的生产发布。
- **推送预发布 tag**（名称含 `-`，如
  `v0.2.0-rc.1`）：不触发生产发布；目标用于触发固定预览刷新（可在代码仓手动触发
  `main-preview.yml` 并可选指定
  `content-tag`，或由内容仓通知工作流调整后自动触发）。

所需密钥：在**内容仓**（`SongZihuan/ginzhou-content`）的 GitHub Actions Secrets
中配置 `WEB_DISPATCH_TOKEN`——细粒度个人访问令牌（Fine-grained PAT），仅授权访问
`SongZihuan/ginzhou` 仓库，权限仅需 **Actions: Read and write**（Actions
读写）。

## 回滚方式

- **回滚内容**：在代码仓 `main`
  分支手动触发「仅更新内容发布生产」（`content-release.yml`），在 `content-tag`
  输入项中指定目标旧内容正式 tag（形如 `vX.Y.Z`，须位于内容仓 `origin/main`
  历史上），即可保留当前最新正式代码版本并回滚内容。
- **回滚代码**：在 GitHub Actions 中重新运行对应旧代码 tag 的 `release.yml`
  工作流，或基于代码仓 `origin/main` 上的目标旧提交推送一个新的正式 `v*` tag
  触发 `release.yml`。注意：`release.yml` 运行时会锁定内容仓当前最新正式
  tag；若仅重跑旧版本号的 `release.yml` 工作流，后续触发 `content-release.yml`
  仍会选取代码仓 `origin/main` 上语义化版本号最高的正式
  tag，因此需要持久回退代码时，建议在 `main` 分支 `git revert`
  后推送新的递增正式 `v*` tag。
- **同时回滚代码与内容**：先完成代码回滚（若需后续内容发布保持在该代码版本，请发布新的递增正式代码
  tag），再手动触发 `content-release.yml` 指定目标旧内容 tag。

## 许可证

本项目源代码以 [MIT License](LICENSE) 开源。

独立内容仓及历史提交中的原创文章（小说、散文等）、站点品牌名称（「青轴志」/「青轴」），以及
`public/` 下的头像、图标与 OG 分享图等媒体素材，均保留所有权利（All Rights
Reserved），不包含在 MIT 授权范围内，未经许可不得转载或商用。
