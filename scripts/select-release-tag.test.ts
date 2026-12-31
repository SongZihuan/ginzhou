import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compareSemVer,
  parseFormalTag,
  selectReleaseTag,
} from './select-release-tag.ts';

const scriptPath = fileURLToPath(
  new URL('./select-release-tag.ts', import.meta.url),
);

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
      '-c',
      'tag.gpgsign=false',
      ...args,
    ],
    {
      cwd: repoDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  ).trim();
}

function withTempRepo(fn: (repoDir: string) => void): void {
  const repoDir = mkdtempSync(join(tmpdir(), 'ginzhou-release-tag-'));
  try {
    git(repoDir, ['init', '-b', 'main']);
    fn(repoDir);
  } finally {
    rmSync(repoDir, { recursive: true, force: true });
  }
}

function commitFile(repoDir: string, name: string, content: string): string {
  writeFileSync(join(repoDir, name), content, 'utf8');
  git(repoDir, ['add', name]);
  git(repoDir, ['commit', '-m', `update ${name}`]);
  return git(repoDir, ['rev-parse', 'HEAD']);
}

describe('parseFormalTag & compareSemVer', () => {
  it('accepts strict vX.Y.Z tags and compares numerically', () => {
    const v02 = parseFormalTag('v0.2.0');
    const v010 = parseFormalTag('v0.10.0');
    const v1 = parseFormalTag('v1.10.2');

    assert.deepEqual(v02, { major: 0, minor: 2, patch: 0 });
    assert.deepEqual(v010, { major: 0, minor: 10, patch: 0 });
    assert.deepEqual(v1, { major: 1, minor: 10, patch: 2 });
    assert.ok(v02 && v010 && compareSemVer(v010, v02) > 0);
    assert.ok(v1 && v010 && compareSemVer(v1, v010) > 0);
    assert.ok(v02 && compareSemVer(v02, v02) === 0);
  });

  it('rejects prerelease, build metadata, leading zeros, and malformed tags', () => {
    const invalid = [
      'v0.1.0-alpha',
      'v1.0.0-rc.1',
      'v1.0.0+build.1',
      'v01.0.0',
      'v1.02.0',
      'v1.0.03',
      '1.0.0',
      'v1.0',
      'v1.0.0.0',
      'main',
      'v0.1.0; id',
    ];
    for (const tag of invalid) {
      assert.equal(parseFormalTag(tag), null, `expected null for ${tag}`);
    }
  });
});

describe('selectReleaseTag', () => {
  it('fails when repository has no tags', () => {
    withTempRepo((repoDir) => {
      commitFile(repoDir, 'a.txt', '1\n');
      assert.throws(
        () => selectReleaseTag({ repoDir, baseRef: 'main' }),
        /找不到正式版本 tag/,
      );
    });
  });

  it('fails when repository only has prerelease tags', () => {
    withTempRepo((repoDir) => {
      commitFile(repoDir, 'a.txt', '1\n');
      git(repoDir, ['tag', 'v0.1.0-rc.1']);
      git(repoDir, ['tag', '-a', 'v1.0.0-beta.1', '-m', 'beta']);
      assert.throws(
        () => selectReleaseTag({ repoDir, baseRef: 'main' }),
        /找不到正式版本 tag/,
      );
    });
  });

  it('ignores formal tags not reachable from main', () => {
    withTempRepo((repoDir) => {
      const mainSha = commitFile(repoDir, 'a.txt', '1\n');
      git(repoDir, ['checkout', '-b', 'side']);
      commitFile(repoDir, 'b.txt', '2\n');
      git(repoDir, ['tag', 'v2.0.0']);
      git(repoDir, ['tag', '-a', 'v2.1.0', '-m', 'side annotated']);
      git(repoDir, ['checkout', 'main']);

      assert.throws(
        () => selectReleaseTag({ repoDir, baseRef: 'main' }),
        /找不到正式版本 tag/,
      );

      git(repoDir, ['tag', 'v0.1.0']);
      const selected = selectReleaseTag({ repoDir, baseRef: 'main' });
      assert.equal(selected.tag, 'v0.1.0');
      assert.equal(selected.sha, mainSha);
      assert.equal(selected.shortSha, mainSha.slice(0, 7));
    });
  });

  it('picks the highest semver formal tag on main and dereferences annotated tags', () => {
    withTempRepo((repoDir) => {
      commitFile(repoDir, 'a.txt', '1\n');
      git(repoDir, ['tag', 'v0.2.0']);

      commitFile(repoDir, 'a.txt', '2\n');
      git(repoDir, ['tag', 'v0.10.0']);

      const v1Sha = commitFile(repoDir, 'a.txt', '3\n');
      git(repoDir, ['tag', '-a', 'v1.0.0', '-m', 'release 1.0.0']);

      commitFile(repoDir, 'a.txt', '4\n');
      git(repoDir, ['tag', 'v2.0.0-rc.1']);

      git(repoDir, ['checkout', '-b', 'side']);
      commitFile(repoDir, 'b.txt', 'side\n');
      git(repoDir, ['tag', 'v3.0.0']);
      git(repoDir, ['checkout', 'main']);

      const selected = selectReleaseTag({ repoDir, baseRef: 'main' });
      assert.equal(selected.tag, 'v1.0.0');
      assert.equal(selected.sha, v1Sha);
      assert.equal(selected.shortSha, v1Sha.slice(0, 7));
    });
  });

  it('writes github-output and exits non-zero when no formal tag exists', () => {
    withTempRepo((repoDir) => {
      const sha = commitFile(repoDir, 'a.txt', '1\n');
      const outputFile = join(repoDir, 'github-output.txt');

      const missing = spawnSync(
        process.execPath,
        [
          scriptPath,
          '--repo',
          repoDir,
          '--base-ref',
          'main',
          '--github-output',
          outputFile,
        ],
        { encoding: 'utf8' },
      );
      assert.notEqual(missing.status, 0);
      assert.match(missing.stderr, /找不到正式版本 tag/);

      git(repoDir, ['tag', 'v0.1.0']);
      const ok = spawnSync(
        process.execPath,
        [
          scriptPath,
          '--repo',
          repoDir,
          '--base-ref',
          'main',
          '--github-output',
          outputFile,
        ],
        { encoding: 'utf8' },
      );
      assert.equal(ok.status, 0);
      assert.match(ok.stdout, /v0\.1\.0/);
      const output = readFileSync(outputFile, 'utf8');
      assert.equal(
        output,
        `tag=v0.1.0\nsha=${sha}\nshort-sha=${sha.slice(0, 7)}\n`,
      );
    });
  });
});
