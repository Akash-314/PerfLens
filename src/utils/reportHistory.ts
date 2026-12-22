interface Run {
  url: string;
  device?: string;
  status?: string;
  includePageSpeed?: boolean;
}

function hostOf(value: string) {
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value).host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function projectReports<T extends Run>(reports: T[], websites: string[]) {
  const hosts = new Set(websites.map(hostOf).filter(Boolean));
  return reports.filter(r => hosts.has(hostOf(r.url)));
}

export function comparableRuns<T extends Run>(reports: T[]) {
  const latest = reports[0];
  if (!latest?.device || latest.status !== 'success') return [];
  return reports.filter(r => r.url === latest.url && r.device === latest.device &&
    r.includePageSpeed === latest.includePageSpeed && r.status === 'success');
}

const tabs = new Set(['landing', 'login', 'register', 'dashboard', 'analyze', 'results',
  'reports', 'history', 'projects', 'comparisons', 'recommendations', 'settings', 'support']);

export function readRoute(hash: string) {
  const [, tab, id] = hash.split('/');
  if (tab === 'reports' && id) {
    try {
      return { tab: 'results', id: decodeURIComponent(id) };
    } catch {
      return { tab: 'results', id };
    }
  }
  return { tab: tabs.has(tab) ? tab : 'landing', id: undefined };
}

export function reportHash(id: string) {
  return '#/reports/' + encodeURIComponent(id);
}
