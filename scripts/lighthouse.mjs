export const categories = ['performance', 'accessibility', 'best-practices', 'seo'];

export function assertPerfectReport(report, expectedUrl) {
  if (report?.runtimeError) throw new Error(report.runtimeError.message);
  if (report?.finalDisplayedUrl !== expectedUrl) {
    throw new Error(`Expected ${expectedUrl}, Lighthouse reached ${report?.finalDisplayedUrl}`);
  }
  if (!report.audits || !Object.keys(report.audits).length) throw new Error('Missing Lighthouse audits');
  for (const [id, audit] of Object.entries(report.audits)) {
    if (audit.scoreDisplayMode === 'error' || audit.errorMessage) {
      throw new Error(`${id} failed: ${audit.errorMessage ?? 'audit error'}`);
    }
  }
  // Compare each raw score independently, before any formatting or rounding.
  for (const key of categories) {
    const score = report.categories?.[key]?.score;
    if (score !== 1) {
      const actual = typeof score === 'number' ? score * 100 : 'unscored';
      throw new Error(`Lighthouse ${key}: expected 100, got ${actual}`);
    }
  }
}
