import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const FORMAL_TAG_RE = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const RELEASE_TAG_RE =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;
const PRERELEASE_ID_RE = /^(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)$/;
const NUMERIC_ID_RE = /^(?:0|[1-9]\d*)$/;

export type SemVer = {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease?: readonly string[];
};

export type SelectedTag = {
  readonly tag: string;
  readonly sha: string;
  readonly shortSha: string;
};

export type SelectTagOptions = {
  readonly repoDir: string;
  readonly baseRef?: string;
  readonly tag?: string;
  readonly includePrerelease?: boolean;
};

export function parseFormalTag(tag: string): SemVer | null {
  const match = FORMAL_TAG_RE.exec(tag);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function parsePrerelease(raw: string): readonly string[] | null {
  const parts = raw.split('.');
  return parts.every((part) => PRERELEASE_ID_RE.test(part)) ? parts : null;
}

export function parseReleaseTag(
  tag: string,
  includePrerelease = false,
): SemVer | null {
  if (!includePrerelease) return parseFormalTag(tag);
  const match = RELEASE_TAG_RE.exec(tag);
  if (!match) return null;
  const base = {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
  if (match[4] === undefined) return base;
  const prerelease = parsePrerelease(match[4]);
  return prerelease ? { ...base, prerelease } : null;
}

function compareAscii(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareNumericStrings(a: string, b: string): number {
  return a.length - b.length || compareAscii(a, b);
}

function comparePrereleaseId(a: string, b: string): number {
  if (a === b) return 0;
  const aNum = NUMERIC_ID_RE.test(a);
  const bNum = NUMERIC_ID_RE.test(b);
  if (aNum && bNum) return compareNumericStrings(a, b);
  if (aNum) return -1;
  if (bNum) return 1;
  return compareAscii(a, b);
}

function comparePrerelease(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1;
  if (b.length === 0) return -1;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = comparePrereleaseId(a[i] as string, b[i] as string);
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

export function compareSemVer(a: SemVer, b: SemVer): number {
  return (
    a.major - b.major ||
    a.minor - b.minor ||
    a.patch - b.patch ||
    comparePrerelease(a.prerelease ?? [], b.prerelease ?? [])
  );
}

function runGit(repoDir: string, args: readonly string[]): string {
  return execFileSync('git', args, {
    cwd: repoDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function tryGit(repoDir: string, args: readonly string[]): string | null {
  try {
    return runGit(repoDir, args);
  } catch {
    return null;
  }
}

function resolveBaseRef(repoDir: string, baseRef?: string): string {
  if (baseRef) {
    if (
      tryGit(repoDir, ['rev-parse', '--verify', `${baseRef}^{commit}`]) === null
    ) {
      throw new Error(`基准分支不存在：${baseRef}`);
    }
    return baseRef;
  }
  const candidates = ['refs/remotes/origin/main', 'refs/heads/main'];
  const found = candidates.find(
    (ref) =>
      tryGit(repoDir, ['rev-parse', '--verify', `${ref}^{commit}`]) !== null,
  );
  if (!found) throw new Error('找不到基准分支 origin/main 或 main');
  return found;
}

function resolveTagCommit(repoDir: string, tag: string): string | null {
  return tryGit(repoDir, [
    'rev-parse',
    '--verify',
    `refs/tags/${tag}^{commit}`,
  ]);
}

function toSelectedTag(repoDir: string, tag: string, sha: string): SelectedTag {
  const shortSha = runGit(repoDir, ['rev-parse', '--short=7', sha]);
  return { tag, sha, shortSha };
}

function selectExplicitTag(
  repoDir: string,
  baseRef: string,
  tag: string,
  includePrerelease: boolean,
): SelectedTag {
  if (!parseReleaseTag(tag, includePrerelease)) {
    const message = includePrerelease
      ? `指定的 tag 不是合法的版本（形如 vX.Y.Z 或 vX.Y.Z-rc.1）：${tag}`
      : `指定的 tag 不是合法的正式版本（形如 vX.Y.Z）：${tag}`;
    throw new Error(message);
  }
  const label = includePrerelease ? '版本' : '正式';
  const sha = resolveTagCommit(repoDir, tag);
  if (!sha) {
    throw new Error(`指定的${label} tag 不存在或未指向提交：${tag}`);
  }
  const onBase =
    tryGit(repoDir, [
      'merge-base',
      '--is-ancestor',
      sha,
      `${baseRef}^{commit}`,
    ]) !== null;
  if (!onBase) {
    throw new Error(`指定的${label} tag ${tag} 不在基准分支 ${baseRef} 历史上`);
  }
  return toSelectedTag(repoDir, tag, sha);
}

export function selectReleaseTag(options: SelectTagOptions): SelectedTag {
  const includePrerelease = options.includePrerelease ?? false;
  const baseRef = resolveBaseRef(options.repoDir, options.baseRef);
  if (options.tag !== undefined) {
    return selectExplicitTag(
      options.repoDir,
      baseRef,
      options.tag,
      includePrerelease,
    );
  }

  const candidates = runGit(options.repoDir, ['tag', '--merged', baseRef])
    .split('\n')
    .map((line) => line.trim())
    .flatMap((tag) => {
      const version = parseReleaseTag(tag, includePrerelease);
      return version ? [{ tag, version }] : [];
    });

  if (candidates.length === 0) {
    const message = includePrerelease
      ? `基准分支 ${baseRef} 上找不到可用的 v* 版本 tag（形如 vX.Y.Z 或 vX.Y.Z-rc.1）`
      : `基准分支 ${baseRef} 上找不到正式版本 tag（形如 vX.Y.Z）`;
    throw new Error(message);
  }
  candidates.sort((a, b) => compareSemVer(b.version, a.version));
  const best = candidates[0] as { readonly tag: string };
  const sha = resolveTagCommit(options.repoDir, best.tag);
  if (!sha) throw new Error(`无法解析版本 tag 提交：${best.tag}`);
  return toSelectedTag(options.repoDir, best.tag, sha);
}

function runCli(): void {
  const { values } = parseArgs({
    options: {
      repo: { type: 'string', default: '.' },
      'base-ref': { type: 'string' },
      tag: { type: 'string' },
      'include-prerelease': { type: 'boolean', default: false },
      'github-output': { type: 'string' },
    },
  });
  const includePrerelease = values['include-prerelease'];
  const selected = selectReleaseTag({
    repoDir: resolve(values.repo),
    baseRef: values['base-ref'],
    tag: values.tag,
    includePrerelease,
  });
  if (values['github-output']) {
    const lines = [
      `tag=${selected.tag}`,
      `sha=${selected.sha}`,
      `short-sha=${selected.shortSha}`,
      '',
    ].join('\n');
    appendFileSync(values['github-output'], lines, 'utf8');
  }
  const label = includePrerelease ? '版本' : '正式版本';
  console.log(`已选择${label}：${selected.tag} (${selected.shortSha})`);
}

const isEntry =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntry) {
  try {
    runCli();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '选择版本 tag 失败';
    console.error(`[release-tag] ${message}`);
    process.exitCode = 1;
  }
}
