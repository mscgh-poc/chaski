import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, parseCoverage, parseJunit } from '../src/pipeline.mjs';

const policy = { tests: { minimum: 1, failuresAllowed: 0 }, coverage: { lines: 80, branches: 80 } };
const ok = name => ({ name, exitCode: 0, timedOut: false, output: '' });
const steps = (overrides = {}) => ['install', 'lint', 'build', 'test'].map(n => ({ ...ok(n), ...(overrides[n] ?? {}) }));
const good = { tests: { total: 6, failures: 0, errors: 0, skipped: 0 }, coverage: { lines: 100, branches: 100 } };

test('parses vitest JUnit and coverage summaries; invalid input is undefined', () => {
  assert.deepEqual(parseJunit('<?xml?><testsuites name="vitest" tests="6" failures="1" errors="0" time="1">'), { total: 6, failures: 1, errors: 0, skipped: 0 });
  assert.equal(parseJunit('<html>'), undefined);
  assert.deepEqual(parseCoverage('{"total":{"lines":{"pct":90},"branches":{"pct":75},"functions":{"pct":100},"statements":{"pct":90}}}'), { lines: 90, branches: 75, functions: 100, statements: 90 });
  assert.equal(parseCoverage('{}'), undefined);
  assert.throws(() => parseCoverage('not json'));
});

test('missing or corrupt reports and infrastructure exit codes are TECHNICAL_ERROR, never a pass', () => {
  assert.equal(classify({ steps: steps(), tests: undefined, coverage: good.coverage, policy }).classification, 'TECHNICAL_ERROR');
  assert.equal(classify({ steps: steps(), tests: good.tests, coverage: undefined, policy }).classification, 'TECHNICAL_ERROR');
  assert.equal(classify({ steps: steps({ lint: { exitCode: 127 } }), ...good, policy }).classification, 'TECHNICAL_ERROR');
  assert.equal(classify({ steps: steps({ test: { exitCode: null } }), ...good, policy }).classification, 'TECHNICAL_ERROR');
  assert.equal(classify({ steps: steps({ install: { exitCode: 1 } }), ...good, policy }).classification, 'TECHNICAL_ERROR');
  assert.equal(classify({ steps: steps({ test: { exitCode: 1 } }), ...good, policy }).classification, 'TECHNICAL_ERROR');
  assert.equal(classify({ steps: steps().slice(0, 3), ...good, policy }).classification, 'TECHNICAL_ERROR');
});

test('timeouts and each quality failure have their own classification', () => {
  assert.equal(classify({ steps: steps({ build: { timedOut: true, exitCode: null } }), ...good, policy }).classification, 'TIMEOUT');
  assert.equal(classify({ steps: steps({ lint: { exitCode: 2 } }), ...good, policy }).classification, 'LINT_FAILED');
  assert.equal(classify({ steps: steps({ build: { exitCode: 1 } }), ...good, policy }).classification, 'BUILD_FAILED');
  assert.equal(classify({ steps: steps({ test: { exitCode: 1 } }), tests: { ...good.tests, failures: 2 }, coverage: good.coverage, policy }).classification, 'TESTS_FAILED');
  assert.equal(classify({ steps: steps({ test: { exitCode: 1, output: 'No test files found' } }), tests: undefined, coverage: undefined, policy }).classification, 'NO_TESTS');
  assert.equal(classify({ steps: steps(), tests: { ...good.tests, total: 3, skipped: 3 }, coverage: good.coverage, policy }).classification, 'NO_TESTS');
  assert.equal(classify({ steps: steps({ test: { exitCode: 1 } }), tests: good.tests, coverage: { lines: 95, branches: 70 }, policy }).classification, 'COVERAGE_INSUFFICIENT');
  assert.equal(classify({ steps: steps(), ...good, policy }).classification, 'PASSED');
});
