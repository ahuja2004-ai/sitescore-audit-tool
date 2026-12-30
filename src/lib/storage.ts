import type {
  AuditHistoryEntry,
  AuditReport,
  AuditSectionKey,
} from '../../shared/types';

const HISTORY_KEY = 'sitescore_audit_history_v1';
const CHECKLIST_KEY = 'sitescore_technical_checklist_v1';
const MAX_HISTORY_ENTRIES = 12;

export function loadAuditHistory(): AuditHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AuditHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveAuditToHistory(report: AuditReport): AuditHistoryEntry[] {
  if (report.isSampleData) return loadAuditHistory();
  const existing = loadAuditHistory().filter((e) => e.id !== report.id);

  const catMap = report.categoryScores.reduce(
    (acc, c) => {
      acc[c.key] = c.score;
      return acc;
    },
    {} as Record<AuditSectionKey, number | null>
  );

  const entry: AuditHistoryEntry = {
    id: report.id,
    hostname: report.hostname,
    auditedUrl: report.finalUrl || report.auditedUrl,
    auditedAt: report.auditedAt,
    overallScore: report.overallScore,
    overallGradeLabel: report.overallGradeLabel,
    categoryScores: catMap,
    isSampleData: report.isSampleData,
    report,
  };

  const next = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Handle quota gracefully by trimming older full reports
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 5)));
    } catch {
      // ignore if storage unavailable
    }
  }
  return next;
}

export function deleteHistoryEntry(id: string): AuditHistoryEntry[] {
  const next = loadAuditHistory().filter((e) => e.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadTickedChecklist(reportId: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    if (!raw) return {};
    const all = JSON.parse(raw) as Record<string, Record<string, boolean>>;
    return all[reportId] ?? {};
  } catch {
    return {};
  }
}

export function saveTickedChecklist(
  reportId: string,
  ticks: Record<string, boolean>
): void {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, Record<string, boolean>>) : {};
    all[reportId] = ticks;
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}
