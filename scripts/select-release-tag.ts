import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const FORMAL_TAG_RE = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export type SemVer = {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
};

export type SelectedTag = {
  readonly tag: string;
  readonly sha: string;
  readonly shortSha: string;
};

export type SelectTagOptions = {
  readonly repoDir: string;
  readonly baseRef?: string;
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

export function compareSemVer(a: SemVer, b: SemVer): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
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

export function selectReleaseTag(options: SelectTagOptions): SelectedTag {
  const baseRef = resolveBaseRef(options.repoDir, options.baseRef);

  const candidates = runGit(options.repoDir, ['tag', '--merged', baseRef])
    .split('\n')
    .map((line) => line.trim())
    .flatMap((tag) => {
      const version = parseFormalTag(tag);
      return version ? [{ tag, version }] : [];
    });

  if (candidates.length === 0) {
    throw new Error(`基准分支 ${baseRef} 上找不到正式版本 tag（形如 vX.Y.Z）`);
  }
  candidates.sort((a, b) => compareSemVer(b.version, a.version));
  const best = candidates[0] as { readonly tag: string };
  const sha = resolveTagCommit(options.repoDir, best.tag);
  if (!sha) throw new Error(`无法解析正式 tag 提交：${best.tag}`);
  return toSelectedTag(options.repoDir, best.tag, sha);
}

function runCli(): void {
  const { values } = parseArgs({
    options: {
      repo: { type: 'string', default: '.' },
      'base-ref': { type: 'string' },
      'github-output': { type: 'string' },
    },
  });
  const selected = selectReleaseTag({
    repoDir: resolve(values.repo),
    baseRef: values['base-ref'],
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
  console.log(`已选择正式版本：${selected.tag} (${selected.shortSha})`);
}

const isEntry =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntry) {
  try {
    runCli();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '选择正式 tag 失败';
    console.error(`[release-tag] ${message}`);
    process.exitCode = 1;
  }
}
