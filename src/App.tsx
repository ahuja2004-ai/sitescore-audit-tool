import { useRef, useState } from 'react';
import type {
  AuditHistoryEntry,
  AuditProgressStepId,
  AuditReport,
  AuditRequest,
  AuditStreamEvent,
} from '../shared/types';
import { DashboardView } from './components/DashboardView';
import { LandingView } from './components/LandingView';
import { ProgressErrorState, ProgressView } from './components/ProgressView';
import { SAMPLE_REPORT } from './lib/sampleReport';
import {
  deleteHistoryEntry,
  loadAuditHistory,
  loadTickedChecklist,
  saveAuditToHistory,
  saveTickedChecklist,
} from './lib/storage';

type ViewMode = 'landing' | 'progress' | 'dashboard';

export default function App() {
  const [view, setView] = useState<ViewMode>('landing');
  const [history, setHistory] = useState<AuditHistoryEntry[]>(() =>
    loadAuditHistory()
  );
  const [currentReport, setCurrentReport] = useState<AuditReport | null>(null);
  const [tickedChecklistIds, setTickedChecklistIds] = useState<
    Record<string, boolean>
  >({});

  // Progress & streaming state
  const [lastRequest, setLastRequest] = useState<AuditRequest | null>(null);
  const [activeStepId, setActiveStepId] =
    useState<AuditProgressStepId>('fetching');
  const [progressDetail, setProgressDetail] = useState('');
  const [progressPercent, setProgressPercent] = useState(8);
  const [progressError, setProgressError] =
    useState<ProgressErrorState | null>(null);

  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const runAudit = async (request: AuditRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLastRequest(request);
    setProgressError(null);
    setActiveStepId('fetching');
    setProgressDetail(`Connecting to ${request.url}...`);
    setProgressPercent(8);
    setView('progress');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        setProgressError({
          title: 'Could not start the audit',
          message:
            response.status === 429
              ? 'Audit limit reached for now. Please wait a little while and try again.'
              : `The server returned an unexpected response (HTTP ${response.status}).`,
        });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finished = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let event: AuditStreamEvent;
          try {
            event = JSON.parse(line) as AuditStreamEvent;
          } catch {
            continue;
          }

          if (event.type === 'progress') {
            setActiveStepId(event.stepId);
            setProgressDetail(event.detail);
            setProgressPercent(event.percent);
          } else if (event.type === 'error') {
            finished = true;
            setProgressError({
              title: event.title,
              message: event.message,
            });
          } else if (event.type === 'complete') {
            finished = true;
            const nextHistory = saveAuditToHistory(event.report);
            setHistory(nextHistory);
            setCurrentReport(event.report);
            setTickedChecklistIds(loadTickedChecklist(event.report.id));
            setView('dashboard');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      }

      if (!finished && !controller.signal.aborted) {
        setProgressError({
          title: 'Connection closed before finishing',
          message:
            'The audit stream ended unexpectedly. Please try running the audit again.',
        });
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setProgressError({
        title: 'Could not reach the audit server',
        message:
          'Check your internet connection and try again. If this keeps happening, the website may be taking too long to respond.',
      });
    }
  };

  const handleOpenSample = () => {
    setCurrentReport(SAMPLE_REPORT);
    setTickedChecklistIds(loadTickedChecklist(SAMPLE_REPORT.id));
    setView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenHistory = (entry: AuditHistoryEntry) => {
    setCurrentReport(entry.report);
    setTickedChecklistIds(loadTickedChecklist(entry.report.id));
    setView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteHistory = (id: string) => {
    setHistory(deleteHistoryEntry(id));
  };

  const handleToggleChecklist = (checkId: string) => {
    if (!currentReport) return;
    const next = {
      ...tickedChecklistIds,
      [checkId]: !tickedChecklistIds[checkId],
    };
    setTickedChecklistIds(next);
    saveTickedChecklist(currentReport.id, next);
  };

  const goHomeAndFocusUrl = () => {
    abortRef.current?.abort();
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => urlInputRef.current?.focus(), 180);
  };

  const jumpToSection = (sectionId: string) => {
    if (view !== 'landing') {
      setView('landing');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F3EC] text-[#17241D]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E2DACB] bg-[#F7F3EC]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 md:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              abortRef.current?.abort();
              setView('landing');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-xl font-bold tracking-tight text-[#1F4D3A] whitespace-nowrap shrink-0"
          >
            SiteScore
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#56635C]"
            aria-label="Primary navigation"
          >
            <button
              type="button"
              onClick={() => jumpToSection('whats-checked')}
              className="hover:text-[#1F4D3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              What’s Checked
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('how-it-works')}
              className="hover:text-[#1F4D3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('audit-history')}
              className="hover:text-[#1F4D3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Audit History
            </button>
            <button
              type="button"
              onClick={handleOpenSample}
              className="hover:text-[#1F4D3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sample Report
            </button>
          </nav>

          <button
            type="button"
            onClick={goHomeAndFocusUrl}
            className="rounded-lg bg-[#1F4D3A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#16382A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run Audit
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {view === 'landing' && (
          <LandingView
            onStartAudit={runAudit}
            onViewSample={handleOpenSample}
            history={history}
            onOpenHistoryReport={handleOpenHistory}
            onDeleteHistoryEntry={handleDeleteHistory}
            urlInputRef={urlInputRef}
          />
        )}

        {view === 'progress' && (
          <ProgressView
            targetUrl={lastRequest?.url ?? ''}
            activeStepId={activeStepId}
            detailText={progressDetail}
            percent={progressPercent}
            error={progressError}
            onRetry={() => {
              if (lastRequest) runAudit(lastRequest);
            }}
            onBack={goHomeAndFocusUrl}
          />
        )}

        {view === 'dashboard' && currentReport && (
          <DashboardView
            report={currentReport}
            history={history}
            tickedChecklistIds={tickedChecklistIds}
            onToggleChecklist={handleToggleChecklist}
            onRunAgain={goHomeAndFocusUrl}
            onOpenHistoryReport={handleOpenHistory}
          />
        )}
      </main>

      <footer className="no-print mt-16 border-t border-[#E2DACB] bg-[#EFE9DD]/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-xs text-[#56635C] sm:flex-row sm:items-center sm:justify-between md:px-8">
          <p>
            <strong className="font-semibold text-[#1F4D3A]">SiteScore</strong>{' '}
            · Digital Marketing Audit Tool for growing businesses
          </p>
          <p>
            Respects robots.txt · Never invents search volume or guarantees
            rankings
          </p>
        </div>
      </footer>
    </div>
  );
}
