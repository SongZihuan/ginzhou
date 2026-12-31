/**
 * Content compiler: reads site.yml and posts/<slug>/index.md from
 * GINZHOU_CONTENT_DIR, validates schemas, compiles Markdown to static HTML,
 * copies local images to public/p/<slug>/, and writes .generated/ atomically.
 */
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { compileMarkdown } from './markdown.ts';
import type {
  CompiledPost,
  NavItem,
  PostNavLink,
  PostSummary,
  SiteConfig,
} from './types.ts';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const ALLOWED_POST_KEYS = new Set([
  'title',
  'subtitle',
  'category',
  'description',
  'publishedAt',
  'updatedAt',
  'cover',
  'coverAlt',
  'draft',
  'aliases',
]);
const ALLOWED_SITE_KEYS = new Set([
  'name',
  'tagline',
  'description',
  'author',
  'url',
  'startYear',
  'language',
  'nav',
  'footer',
]);

type MapData = Record<string, unknown>;

export type ParsedPost = {
  readonly slug: string;
  readonly draft: boolean;
  readonly summary: PostSummary;
  readonly html: string;
  readonly toc: CompiledPost['toc'];
  readonly localImages: readonly string[];
};

export type CompilePaths = {
  readonly contentDir: string;
  readonly generatedDir: string;
  readonly publicPostsDir: string;
};

export type CompileResult = {
  readonly site: SiteConfig;
  readonly posts: readonly CompiledPost[];
};

function isRecord(value: unknown): value is MapData {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseYamlRecord(source: string, label: string): MapData {
  let parsed: unknown;
  try {
    parsed = parseYaml(source);
  } catch {
    throw new Error(`${label} YAML 无法解析`);
  }
  if (!isRecord(parsed)) {
    throw new Error(`${label} 顶层必须是键值对映射`);
  }
  return parsed;
}

function requiredString(data: MapData, key: string, label: string): string {
  const value = data[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} 缺少必填字段 ${key}`);
  }
  return value.trim();
}

function optionalString(
  data: MapData,
  key: string,
  label: string,
): string | undefined {
  if (data[key] == null) return undefined;
  return requiredString(data, key, label);
}

function rejectUnknownKeys(
  data: MapData,
  allowed: ReadonlySet<string>,
  label: string,
): void {
  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) throw new Error(`${label} 含未知字段 ${key}`);
  }
}

function parseDateField(value: unknown, label: string): string {
  if (typeof value !== 'string' || !DATE_RE.test(value.trim())) {
    throw new Error(`${label} 日期格式必须是 YYYY-MM-DD`);
  }
  const date = value.trim();
  const [y, m, d] = date.split('-').map(Number);
  const check = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    throw new Error(`${label} 不是有效日期：${date}`);
  }
  return date;
}

function validateNavTarget(
  to: string | undefined,
  href: string | undefined,
  label: string,
): { readonly to?: string; readonly href?: string } {
  if (Boolean(to) === Boolean(href)) {
    throw new Error(`${label} 必须且只能包含 to 或 href`);
  }
  if (to) {
    if (!to.startsWith('/')) throw new Error(`${label}.to 必须以 / 开头`);
    return { to };
  }
  if (!href || !/^https?:\/\//i.test(href)) {
    throw new Error(`${label}.href 必须是 http(s) 地址`);
  }
  return { href };
}

function parseNavItem(item: unknown, index: number): NavItem {
  const ctx = `site.yml nav[${index}]`;
  if (!isRecord(item)) throw new Error(`${ctx} 必须是对象`);
  const label = requiredString(item, 'label', ctx);
  const target = validateNavTarget(
    optionalString(item, 'to', ctx),
    optionalString(item, 'href', ctx),
    ctx,
  );
  return { label, ...target };
}

export function parseSiteConfig(yamlSource: string): SiteConfig {
  const data = parseYamlRecord(yamlSource, 'site.yml');
  rejectUnknownKeys(data, ALLOWED_SITE_KEYS, 'site.yml');
  const startYear = data.startYear;
  if (typeof startYear !== 'number' || !Number.isInteger(startYear)) {
    throw new Error('site.yml startYear 必须是整数');
  }
  const navRaw = data.nav;
  if (!Array.isArray(navRaw) || navRaw.length === 0) {
    throw new Error('site.yml nav 必须是非空数组');
  }
  if (!isRecord(data.footer)) {
    throw new Error('site.yml 缺少 footer 配置');
  }
  const url = requiredString(data, 'url', 'site.yml').replace(/\/$/, '');
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('site.yml url 必须以 http:// 或 https:// 开头');
  }
  return {
    name: requiredString(data, 'name', 'site.yml'),
    tagline: requiredString(data, 'tagline', 'site.yml'),
    description: requiredString(data, 'description', 'site.yml'),
    author: requiredString(data, 'author', 'site.yml'),
    url,
    startYear,
    language: requiredString(data, 'language', 'site.yml'),
    nav: navRaw.map((item, index) => parseNavItem(item, index)),
    footer: {
      copyright: requiredString(data.footer, 'copyright', 'site.yml footer'),
    },
  };
}

function parseAliases(raw: unknown, label: string): string[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) {
    throw new Error(`${label} aliases 必须是字符串数组`);
  }
  return raw.map((item) => {
    const value = typeof item === 'number' ? String(item) : item;
    if (typeof value !== 'string' || !SLUG_RE.test(value.trim())) {
      throw new Error(`${label} alias 不合法：${String(item)}`);
    }
    return value.trim();
  });
}

function resolveCover(
  rawCover: string | undefined,
  slug: string,
  localImages: Set<string>,
): string | undefined {
  if (!rawCover) return undefined;
  if (rawCover.split(/[\\/]/).includes('..')) {
    throw new Error(`文章 ${slug} cover 路径越界：${rawCover}`);
  }
  if (rawCover.startsWith('/') || /^https?:\/\//i.test(rawCover)) {
    return rawCover;
  }
  const cleaned = rawCover.replace(/^\.\//, '');
  localImages.add(cleaned);
  return `/p/${slug}/${cleaned}`;
}

function parsePostFrontmatter(frontmatter: string, label: string) {
  const fm = parseYamlRecord(frontmatter, label);
  rejectUnknownKeys(fm, ALLOWED_POST_KEYS, label);
  if (fm.draft != null && typeof fm.draft !== 'boolean') {
    throw new Error(`${label} draft 必须是布尔值`);
  }
  return {
    title: requiredString(fm, 'title', label),
    subtitle: optionalString(fm, 'subtitle', label),
    category: optionalString(fm, 'category', label),
    explicitDesc: optionalString(fm, 'description', label),
    publishedAt: parseDateField(fm.publishedAt, `${label} publishedAt`),
    updatedAt:
      fm.updatedAt == null
        ? undefined
        : parseDateField(fm.updatedAt, `${label} updatedAt`),
    draft: fm.draft === true,
    aliases: parseAliases(fm.aliases, label),
    rawCover: optionalString(fm, 'cover', label),
    coverAlt: optionalString(fm, 'coverAlt', label),
  };
}

export function parsePostSource(slug: string, source: string): ParsedPost {
  if (!SLUG_RE.test(slug)) {
    throw new Error(`文章目录名（slug）仅支持小写字母、数字和连字符：${slug}`);
  }
  const label = `文章 ${slug}`;
  const match = FRONTMATTER_RE.exec(source.replace(/^\uFEFF/, ''));
  if (!match?.[1]) {
    throw new Error(`${label} 缺少 YAML Frontmatter`);
  }
  const meta = parsePostFrontmatter(match[1], label);
  const compiled = compileMarkdown(match[2] ?? '', slug);
  const localImages = new Set(compiled.images);
  const cover = resolveCover(meta.rawCover, slug, localImages);
  const description = meta.explicitDesc ?? (compiled.excerpt || meta.title);

  return {
    slug,
    draft: meta.draft,
    summary: {
      slug,
      title: meta.title,
      ...(meta.subtitle ? { subtitle: meta.subtitle } : {}),
      ...(meta.category ? { category: meta.category } : {}),
      description,
      excerpt: compiled.excerpt,
      previewParagraphs: compiled.previewParagraphs,
      publishedAt: meta.publishedAt,
      ...(meta.updatedAt ? { updatedAt: meta.updatedAt } : {}),
      ...(cover ? { cover } : {}),
      ...(meta.coverAlt ? { coverAlt: meta.coverAlt } : {}),
      wordCount: compiled.wordCount,
      readingMinutes: compiled.readingMinutes,
      aliases: meta.aliases,
    },
    html: compiled.html,
    toc: compiled.toc,
    localImages: [...localImages],
  };
}

function toNavLink(post: ParsedPost | undefined): PostNavLink | null {
  if (!post) return null;
  return {
    slug: post.slug,
    title: post.summary.title,
    ...(post.summary.subtitle ? { subtitle: post.summary.subtitle } : {}),
  };
}

export function sortAndLinkPosts(posts: readonly ParsedPost[]): CompiledPost[] {
  const published = posts
    .filter((post) => !post.draft)
    .toSorted((left, right) => {
      const dateDiff = right.summary.publishedAt.localeCompare(
        left.summary.publishedAt,
      );
      return dateDiff !== 0 ? dateDiff : left.slug.localeCompare(right.slug);
    });
  const lastIndex = published.length - 1;
  return published.map((post, index) => {
    const canCycle = published.length >= 2;
    const prevIndex = index === 0 ? lastIndex : index - 1;
    const nextIndex = index === lastIndex ? 0 : index + 1;
    return {
      ...post.summary,
      html: post.html,
      toc: post.toc,
      prev: canCycle ? toNavLink(published[prevIndex]) : null,
      next: canCycle ? toNavLink(published[nextIndex]) : null,
    };
  });
}

function assertContained(root: string, target: string): string {
  const absRoot = resolve(root);
  const absTarget = resolve(target);
  const rel = relative(absRoot, absTarget);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`文件路径越界：${target}`);
  }
  return absTarget;
}

function safeLocalImage(postDir: string, relPath: string): string {
  if (relPath.startsWith('/') || relPath.split(/[\\/]/).includes('..')) {
    throw new Error(`配图路径越界：${relPath}`);
  }
  const resolved = assertContained(postDir, join(postDir, relPath));
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`配图不存在：${resolved}`);
  }
  return assertContained(fs.realpathSync(postDir), fs.realpathSync(resolved));
}

function replaceDirectoryAtomically(
  target: string,
  fill: (staging: string) => void,
): void {
  fs.mkdirSync(dirname(target), { recursive: true });
  const suffix = `${process.pid}.${randomBytes(6).toString('hex')}`;
  const staging = `${target}.${suffix}.tmp`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  fill(staging);
  const previous = `${target}.${suffix}.old`;
  if (fs.existsSync(target)) fs.renameSync(target, previous);
  fs.renameSync(staging, target);
  fs.rmSync(previous, { recursive: true, force: true });
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function isDirectory(target: string): boolean {
  return fs.existsSync(target) && fs.statSync(target).isDirectory();
}

function isFile(target: string): boolean {
  return fs.existsSync(target) && fs.statSync(target).isFile();
}

export function resolveContentDir(
  rootDir: string,
  rawEnv: string | undefined = process.env.GINZHOU_CONTENT_DIR,
): string {
  if (rawEnv === undefined) {
    throw new Error(
      '未设置环境变量 GINZHOU_CONTENT_DIR。本地开发请将私有内容仓 ginzhou-content 克隆到同级目录并设置 GINZHOU_CONTENT_DIR=../ginzhou-content（或使用样例目录 GINZHOU_CONTENT_DIR=tests/fixtures/sample-content）',
    );
  }
  const trimmed = rawEnv.trim();
  if (!trimmed) {
    throw new Error('环境变量 GINZHOU_CONTENT_DIR 已设置但为空');
  }
  return resolve(rootDir, trimmed);
}

function assertValidContentDir(contentDir: string): {
  readonly sitePath: string;
  readonly postsDir: string;
} {
  if (!isDirectory(contentDir)) {
    throw new Error(`内容目录不存在或不是目录：${contentDir}`);
  }
  const sitePath = join(contentDir, 'site.yml');
  if (!isFile(sitePath)) {
    throw new Error(`内容目录缺少站点配置 site.yml：${sitePath}`);
  }
  const postsDir = join(contentDir, 'posts');
  if (!isDirectory(postsDir)) {
    throw new Error(`内容目录缺少文章目录 posts：${postsDir}`);
  }
  return { sitePath, postsDir };
}

export function compileContent(paths: CompilePaths): CompileResult {
  const { sitePath, postsDir } = assertValidContentDir(paths.contentDir);
  const site = parseSiteConfig(fs.readFileSync(sitePath, 'utf8'));

  const parsedPosts = fs
    .readdirSync(postsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const mdPath = join(postsDir, entry.name, 'index.md');
      if (!fs.existsSync(mdPath)) return [];
      return [parsePostSource(entry.name, fs.readFileSync(mdPath, 'utf8'))];
    });

  const publishedMap = new Map(
    parsedPosts.filter((p) => !p.draft).map((p) => [p.slug, p]),
  );
  const compiledPosts = sortAndLinkPosts(parsedPosts);

  replaceDirectoryAtomically(paths.generatedDir, (staging) => {
    writeJson(join(staging, 'site.json'), site);
    writeJson(
      join(staging, 'posts-index.json'),
      compiledPosts.map(
        ({ html: _h, toc: _t, prev: _p, next: _n, ...summary }) => summary,
      ),
    );
    for (const post of compiledPosts) {
      writeJson(join(staging, 'posts', `${post.slug}.json`), post);
    }
  });

  replaceDirectoryAtomically(paths.publicPostsDir, (staging) => {
    for (const post of compiledPosts) {
      const parsed = publishedMap.get(post.slug);
      if (!parsed || parsed.localImages.length === 0) continue;
      const postDir = join(postsDir, post.slug);
      for (const rel of parsed.localImages) {
        const src = safeLocalImage(postDir, rel);
        const dest = join(staging, post.slug, rel);
        fs.mkdirSync(dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
      }
    }
  });

  return { site, posts: compiledPosts };
}
