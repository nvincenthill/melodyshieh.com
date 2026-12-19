import assert from 'node:assert/strict';
import test from 'node:test';
import { assertPerfectReport } from './lighthouse.mjs';

const url = 'http://127.0.0.1:4322/#aboutme';
const perfect = () => ({
  finalDisplayedUrl: url,
  categories: {
    performance: { score: 1 },
    accessibility: { score: 1 },
    'best-practices': { score: 1 },
    seo: { score: 1 },
  },
  audits: {
    'first-contentful-paint': { score: 1, scoreDisplayMode: 'numeric' },
    'video-caption': { score: null, scoreDisplayMode: 'notApplicable' },
  },
});

test('accepts four perfect categories with inapplicable audits', () => {
  assert.doesNotThrow(() => assertPerfectReport(perfect(), url));
});

for (const key of Object.keys(perfect().categories)) {
  test(`rejects a 99 in ${key} even with three 100s`, () => {
    const report = perfect();
    report.categories[key].score = 0.99;
    assert.throws(() => assertPerfectReport(report, url), new RegExp(key + ': expected 100, got 99'));
  });
}

test('rejects missing, unscored and rounded-up scores', () => {
  const report = perfect();
  for (const score of [null, undefined, 0.999, NaN, '1']) {
    report.categories.performance.score = score;
    assert.throws(() => assertPerfectReport(report, url), /performance/);
  }
  delete report.categories.performance;
  assert.throws(() => assertPerfectReport(report, url), /performance/);
});

test('rejects incomplete, failed and redirected runs even with four 100s', () => {
  assert.throws(() => assertPerfectReport(undefined, url));
  assert.throws(() => assertPerfectReport(perfect(), url.split('#')[0]), /reached/);
  assert.throws(() => assertPerfectReport({...perfect(), audits: {}}, url), /Missing/);
  assert.throws(() => assertPerfectReport({...perfect(), runtimeError: {message:'timeout'}}, url), /timeout/);
  const report = perfect();
  report.audits['first-contentful-paint'].scoreDisplayMode = 'error';
  assert.throws(() => assertPerfectReport(report, url), /first-contentful-paint failed/);
});
