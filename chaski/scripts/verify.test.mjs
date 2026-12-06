import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateChecks, runCommandCheck } from './verify.mjs';

test('evaluateChecks fails closed if any check failed', () => {
  const summary = evaluateChecks([
    { id: 'a', status: 'PASSED' },
    { id: 'b', status: 'FAILED' },
    { id: 'c', status: 'SKIPPED' },
  ]);
  assert.equal(summary.ok, false);
  assert.deepEqual(summary.counts, { PASSED: 1, FAILED: 1, SKIPPED: 1, BLOCKED: 0 });
});

test('evaluateChecks allows non-required BLOCKED checks while reporting count honestly', () => {
  const optional = evaluateChecks([
    { id: 'a', status: 'PASSED' },
    { id: 'k', status: 'BLOCKED' },
  ]);
  assert.equal(optional.ok, true);
  assert.equal(optional.counts.BLOCKED, 1);

  const required = evaluateChecks(
    [
      { id: 'a', status: 'PASSED' },
      { id: 'k', status: 'BLOCKED' },
    ],
    { requireKind: true },
  );
  assert.equal(required.ok, false);
});

test('runCommandCheck reports tool error as FAILED with non-zero exitCode', () => {
  const res = runCommandCheck({
    id: 'bad-cmd',
    name: 'Failing node command',
    command: process.execPath,
    args: ['-e', 'process.exit(2)'],
  });
  assert.equal(res.status, 'FAILED');
  assert.equal(res.exitCode, 2);
});
