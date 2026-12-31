import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

type WorkflowJob = {
  readonly if?: string;
  readonly needs?: string | readonly string[];
  readonly concurrency?: {
    readonly group?: string;
    readonly 'cancel-in-progress'?: boolean;
    readonly queue?: string;
  };
  readonly steps?: ReadonlyArray<{
    readonly uses?: string;
    readonly run?: string;
  }>;
};

type PreviewWorkflow = {
  readonly on?: {
    readonly pull_request?: { readonly types?: readonly string[] };
    readonly pull_request_target?: unknown;
    readonly schedule?: unknown;
    readonly workflow_dispatch?: unknown;
  };
  readonly jobs?: Record<string, WorkflowJob>;
};

const workflow = parse(
  readFileSync(
    fileURLToPath(new URL('../.github/workflows/preview.yml', import.meta.url)),
    'utf8',
  ),
) as PreviewWorkflow;

describe('preview workflow', () => {
  it('deploys and cleans up without pull_request_target', () => {
    assert.equal(workflow.on?.pull_request_target, undefined);
    assert.ok(workflow.on?.pull_request?.types?.includes('closed'));
    assert.ok(workflow.on?.pull_request?.types?.includes('converted_to_draft'));
    assert.ok(workflow.on?.schedule);
    assert.equal(Object.hasOwn(workflow.on ?? {}, 'workflow_dispatch'), true);

    const cleanup = workflow.jobs?.cleanup;
    assert.ok(cleanup?.if?.includes("github.event_name == 'pull_request'"));
    assert.equal(cleanup?.if?.includes('pull_request_target'), false);
    assert.equal(
      cleanup?.steps?.some((step) => step.uses?.startsWith('actions/checkout')),
      false,
    );

    const listStale = workflow.jobs?.['list-stale'];
    assert.ok(listStale?.if?.includes("github.ref == 'refs/heads/main'"));
    assert.equal(
      listStale?.steps?.some((step) =>
        step.uses?.startsWith('actions/checkout'),
      ),
      false,
    );
    assert.ok(listStale?.steps?.some((step) => step.run?.includes('gh api')));
    assert.equal(
      listStale?.steps?.some((step) => step.run?.includes('mapfile')),
      false,
    );

    const stale = workflow.jobs?.['cleanup-stale'];
    assert.equal(stale?.needs, 'list-stale');
    assert.equal(
      stale?.steps?.some((step) => step.uses?.startsWith('actions/checkout')),
      false,
    );
    assert.ok(
      stale?.steps?.some((step) => step.run?.includes('preview delete')),
    );
    assert.ok(stale?.steps?.some((step) => step.run?.includes('gh api')));
  });

  it('keeps preview concurrency queued without cancel-in-progress', () => {
    for (const jobName of ['deploy', 'cleanup', 'cleanup-stale'] as const) {
      const concurrency = workflow.jobs?.[jobName]?.concurrency;
      assert.equal(concurrency?.['cancel-in-progress'], false);
      assert.equal(concurrency?.queue, 'max');
    }
    assert.match(
      workflow.jobs?.['cleanup-stale']?.concurrency?.group ?? '',
      /^preview-pr-.*matrix\.pr/,
    );
  });
});
