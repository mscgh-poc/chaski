import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  registerMswTestHooks,
  renderInTestApp,
} from '@backstage/frontend-test-utils';
import { PullRequestReviewPanel } from './PullRequestReviewPanel';

const jobId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const repositoryId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const sha = 'a'.repeat(40);
let applyCalls = 0;

describe('PullRequestReviewPanel', () => {
  const server = setupServer(
    http.get('*/api/chaski/engine', () =>
      HttpResponse.json({
        jobs: [
          {
            id: jobId,
            type: 'pipeline.pr',
            state: 'FAILED',
            head_sha: sha,
            pull_request: 7,
            repository_id: repositoryId,
            repository_name: 'chaski-demo-test',
            repository_owner: 'mscgh-poc',
            correlation_id: 'correlation-1',
            attempts: 1,
            created_at: Date.now(),
            result: {
              classification: 'TESTS_FAILED',
              reason: 'Una prueba falló',
              tests: { total: 4, failures: 1, errors: 0 },
              coverage: { lines: 81, branches: 83 },
              steps: [
                {
                  name: 'test',
                  exitCode: 1,
                  outputTail: 'Expected true to be false',
                },
              ],
            },
          },
        ],
      }),
    ),
    http.get('*/api/chaski/evidence/runs', () =>
      HttpResponse.json({
        items: [{ job_id: jobId, sha, outcome: 'FAILED', decision: 'FAIL' }],
      }),
    ),
    http.get(`*/api/chaski/pull-requests/${repositoryId}/7`, () =>
      HttpResponse.json({
        number: 7,
        title: 'Fix the failing check',
        body: 'Review this code change.',
        url: 'https://github.com/mscgh-poc/chaski-demo-test/pull/7',
        state: 'open',
        author: 'developer',
        repository: {
          name: 'chaski-demo-test',
          owner: 'mscgh-poc',
          url: 'https://github.com/mscgh-poc/chaski-demo-test',
        },
        head: { ref: 'fix/check', sha, repositoryId: '1' },
        base: { ref: 'main', sha: 'b'.repeat(40) },
        sameRepository: true,
        commits: [
          {
            sha,
            message: 'Fix check expectation',
            author: 'developer',
          },
        ],
        commitsTruncated: false,
        changedFiles: 1,
        files: [
          {
            name: 'src/app.ts',
            status: 'modified',
            additions: 1,
            deletions: 1,
            patchTruncated: false,
            patch: '@@ -1 +1 @@\n-old\n+new',
          },
        ],
        filesTruncated: false,
      }),
    ),
    http.post('*/api/chaski/fix/proposals', () =>
      HttpResponse.json({
        provider: 'ollama',
        explanation: 'Alinea la implementación con el caso esperado.',
        risks: ['Revisar el comportamiento de borde.'],
        diff: '--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-old\n+new',
        files: ['src/app.ts'],
        changedLines: 2,
      }),
    ),
    http.post('*/api/chaski/fix/apply', () => {
      applyCalls += 1;
      return HttpResponse.json({
        prUrl: 'https://github.com/mscgh-poc/chaski-demo-test/pull/8',
      });
    }),
  );
  registerMswTestHooks(server);

  it('shows PR context and requires an explicit action to create the AI draft PR', async () => {
    applyCalls = 0;
    const user = userEvent.setup();
    await renderInTestApp(<PullRequestReviewPanel />);

    expect(
      await screen.findByRole('heading', { name: 'Fix the failing check' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Fix check expectation')).toBeInTheDocument();
    expect(screen.getByText('Expected true to be false')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Proponer corrección con IA local' }),
    );
    expect(
      await screen.findByText('Alinea la implementación con el caso esperado.'),
    ).toBeInTheDocument();
    expect(applyCalls).toBe(0);

    await user.click(
      screen.getByRole('button', { name: 'Confirmar y abrir PR borrador' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Ver PR borrador creado' }),
    ).toHaveAttribute(
      'href',
      'https://github.com/mscgh-poc/chaski-demo-test/pull/8',
    );
    expect(applyCalls).toBe(1);
  });
});
