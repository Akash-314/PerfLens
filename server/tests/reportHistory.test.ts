import { describe, expect, it } from 'vitest';
import { comparableRuns, projectReports, readRoute, reportHash } from '../../src/utils/reportHistory.js';

const first = {
  id: 'first', url: 'https://example.com/docs', device: 'mobile' as const,
  includePageSpeed: false, status: 'success'
};
const runs = [
  first,
  { ...first, id: 'other-path', url: 'https://example.com/Docs' },
  { ...first, id: 'other-host', url: 'https://notexample.com/docs' },
  { ...first, id: 'desktop', device: 'desktop' as const },
  { ...first, id: 'partial', status: 'partial_success' },
  { ...first, id: 'full', includePageSpeed: true },
  { ...first, id: 'earlier' }
];

describe('report history', () => {
  it('matches only completed runs of the same page and profile', () => {
    expect(comparableRuns(runs).map(r => r.id)).toEqual(['first', 'earlier']);
    expect(comparableRuns([])).toEqual([]);
  });
  it('does not merge unrelated sites by substring', () => {
    expect(projectReports(runs, ['www.example.com']).map(r => r.id)).not.toContain('other-host');
    expect(projectReports(runs, ['example.com'])).toHaveLength(6);
  });
  it('restores the intended private report and rejects unknown tabs', () => {
    expect(readRoute(reportHash('scan-123'))).toEqual({ tab: 'results', id: 'scan-123' });
    expect(readRoute('#/unknown').tab).toBe('landing');
  });
});
