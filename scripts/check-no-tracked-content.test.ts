import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  assertNoTrackedContent,
  findForbiddenTrackedPaths,
} from './check-no-tracked-content.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const guardScript = join(repoRoot, 'scripts', 'check-no-tracked-content.ts');

function createCleanGitEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_COMMON_DIR;
  return env;
}

function git(repoDir: string, args: readonly string[]): string {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    {
      cwd: repoDir,
      env: createCleanGitEnv(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  ).trim();
}

function withTempDir(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'ginzhou-repo-guard-'));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function withTempRepo(fn: (repoDir: string) => void): void {
  withTempDir((repoDir) => {
    git(repoDir, ['init', '-b', 'main']);
    fn(repoDir);
  });
}

function writeRepoFile(
  repoDir: string,
  relPath: string,
  content: string,
): void {
  const fullPath = join(repoDir, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, 'utf8');
}

describe('check-no-tracked-content', () => {
  it('passes on the current repository', () => {
    assert.deepEqual(findForbiddenTrackedPaths(repoRoot), []);
    assert.doesNotThrow(() => assertNoTrackedContent(repoRoot));
  });

  it('allows allowed content-like paths and untracked/ignored forbidden directories', () => {
    withTempRepo((repoDir) => {
      writeRepoFile(
        repoDir,
        '.gitignore',
        '.generated/\npublic/p/\nginzhou-content/\n',
      );
      writeRepoFile(repoDir, 'scripts/content/compiler.ts', 'export {};\n');
      writeRepoFile(
        repoDir,
        'tests/fixtures/sample-content/site.yml',
        'name: 示例\n',
      );
      git(repoDir, ['add', '.gitignore', 'scripts', 'tests']);
      git(repoDir, ['commit', '-m', 'init']);

      // Untracked or gitignored directories on disk must not trigger the guard.
      writeRepoFile(repoDir, 'ginzhou-content/site.yml', 'name: 私有\n');
      writeRepoFile(repoDir, '.generated/site.json', '{}');
      writeRepoFile(repoDir, 'public/p/demo/cover.png', 'png');

      assert.deepEqual(findForbiddenTrackedPaths(repoDir), []);
      assert.doesNotThrow(() => assertNoTrackedContent(repoDir));
    });
  });

  it('rejects tracked or staged content/ files', () => {
    withTempRepo((repoDir) => {
      writeRepoFile(repoDir, 'content/site.yml', 'name: 示例\n');
      git(repoDir, ['add', 'content/site.yml']);

      assert.deepEqual(findForbiddenTrackedPaths(repoDir), [
        'content/site.yml',
      ]);
      assert.throws(
        () => assertNoTrackedContent(repoDir),
        /检测到禁止提交到代码仓的目录或产物被 Git 追踪[\s\S]*content\/site\.yml/,
      );
    });
  });

  it('rejects force-staged ginzhou-content/, .generated/, and public/p/ files', () => {
    withTempRepo((repoDir) => {
      writeRepoFile(
        repoDir,
        '.gitignore',
        'ginzhou-content/\n.generated/\npublic/p/\n',
      );
      writeRepoFile(repoDir, 'ginzhou-content/site.yml', 'name: 私有\n');
      writeRepoFile(repoDir, '.generated/site.json', '{}');
      writeRepoFile(repoDir, 'public/p/demo/cover.png', 'png');
      git(repoDir, [
        'add',
        '-f',
        'ginzhou-content/site.yml',
        '.generated/site.json',
        'public/p/demo/cover.png',
      ]);

      assert.deepEqual(findForbiddenTrackedPaths(repoDir), [
        '.generated/site.json',
        'ginzhou-content/site.yml',
        'public/p/demo/cover.png',
      ]);
    });
  });

  it('rejects case-variant Content/ paths', () => {
    withTempRepo((repoDir) => {
      writeRepoFile(repoDir, 'Content/site.yml', 'name: 变体\n');
      git(repoDir, ['add', 'Content/site.yml']);

      assert.deepEqual(findForbiddenTrackedPaths(repoDir), [
        'Content/site.yml',
      ]);
      assert.throws(
        () => assertNoTrackedContent(repoDir),
        /Content\/site\.yml/,
      );
    });
  });

  it('fails closed with a Chinese error outside a Git repository', () => {
    withTempDir((dir) => {
      assert.throws(
        () => findForbiddenTrackedPaths(dir),
        /无法读取 Git 索引，请确认当前目录位于 Git 仓库内/,
      );
    });
  });

  it('returns 0 for clean repo and non-zero for violating repo in CLI mode', () => {
    const clean = spawnSync(process.execPath, [guardScript, repoRoot], {
      env: createCleanGitEnv(),
      encoding: 'utf8',
    });
    assert.equal(clean.status, 0);
    assert.match(clean.stdout, /检查通过/);

    withTempRepo((repoDir) => {
      writeRepoFile(repoDir, 'content/site.yml', 'name: 示例\n');
      git(repoDir, ['add', 'content/site.yml']);

      const bad = spawnSync(process.execPath, [guardScript, repoDir], {
        env: createCleanGitEnv(),
        encoding: 'utf8',
      });
      assert.notEqual(bad.status, 0);
      assert.match(bad.stderr, /检测到禁止提交到代码仓的目录或产物/);
      assert.match(bad.stderr, /content\/site\.yml/);
    });
  });

  it('still runs CLI when invoked via a symlink path', () => {
    withTempDir((tmp) => {
      const linkPath = join(tmp, 'guard-link.ts');
      symlinkSync(guardScript, linkPath);

      const repoDir = join(tmp, 'repo');
      mkdirSync(repoDir, { recursive: true });
      git(repoDir, ['init', '-b', 'main']);
      writeRepoFile(repoDir, 'content/site.yml', 'name: 示例\n');
      git(repoDir, ['add', 'content/site.yml']);

      const bad = spawnSync(process.execPath, [linkPath, repoDir], {
        env: createCleanGitEnv(),
        encoding: 'utf8',
      });
      assert.notEqual(bad.status, 0);
      assert.match(bad.stderr, /检测到禁止提交到代码仓的目录或产物/);
      assert.match(bad.stderr, /content\/site\.yml/);
    });
  });
});
