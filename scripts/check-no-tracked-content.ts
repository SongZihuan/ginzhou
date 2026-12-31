import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FORBIDDEN_TRACKED_PATHS = [
  'content',
  'ginzhou-content',
  '.generated',
  'public/p',
] as const;

function normalizeRepoPath(filePath: string): string {
  return filePath.replaceAll('\\', '/').toLowerCase();
}

function isForbiddenTrackedPath(filePath: string): boolean {
  const normalized = normalizeRepoPath(filePath);
  return FORBIDDEN_TRACKED_PATHS.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

export function findForbiddenTrackedPaths(repoDir: string): string[] {
  let output: string;
  try {
    output = execFileSync(
      'git',
      ['ls-files', '-z', '--full-name', '--', ':/'],
      {
        cwd: repoDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch {
    throw new Error('无法读取 Git 索引，请确认当前目录位于 Git 仓库内');
  }

  return output
    .split('\0')
    .filter((entry) => entry.length > 0 && isForbiddenTrackedPath(entry))
    .sort();
}

export function assertNoTrackedContent(repoDir: string): void {
  const forbidden = findForbiddenTrackedPaths(repoDir);
  if (forbidden.length === 0) return;

  const list = forbidden.join('\n  - ');
  throw new Error(
    `检测到禁止提交到代码仓的目录或产物被 Git 追踪：\n  - ${list}\n请执行 git rm --cached 移除追踪，并通过 GINZHOU_CONTENT_DIR 引用外部内容目录。`,
  );
}

function runCli(): void {
  const defaultRoot = fileURLToPath(new URL('..', import.meta.url));
  const targetDir = process.argv[2] ? resolve(process.argv[2]) : defaultRoot;
  assertNoTrackedContent(targetDir);
  console.log(
    `[repo-guard] 检查通过：未发现被追踪的 ${FORBIDDEN_TRACKED_PATHS.join('、')}`,
  );
}

function canonicalPath(filePath: string): string {
  const absolute = resolve(filePath);
  try {
    return realpathSync(absolute);
  } catch {
    return absolute;
  }
}

function isDirectEntry(entryArg: string | undefined): boolean {
  if (!entryArg) return false;
  return (
    canonicalPath(entryArg) === canonicalPath(fileURLToPath(import.meta.url))
  );
}

if (isDirectEntry(process.argv[1])) {
  try {
    runCli();
  } catch (error) {
    const message = error instanceof Error ? error.message : '仓库防护检查失败';
    console.error(`[repo-guard] ${message}`);
    process.exitCode = 1;
  }
}
