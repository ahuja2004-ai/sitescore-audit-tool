import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  AuditHistoryEntry,
  AuditReport,
  AuditSectionKey,
} from '../../shared/types';
import { exportAuditCsv, exportAuditPdf } from '../lib/exporters';
import {
  AiSearchSection,
  ContentSection,
  KeywordsSection,
  SeoAuditSection,
  TechnicalChecklistSection,
} from './AuditSectionTabs';
import {
  getScoreTone,
  ScoreGauge,
  ScoreMethodologyModal,
  SourceLabel,
  StatusText,
  TermTooltip,
} from './UiPrimitives';

interface DashboardViewProps {
  report: AuditReport;
  history: AuditHistoryEntry[];
  tickedChecklistIds: Record<string, boolean>;
  onToggleChecklist: (checkId: string) => void;
  onRunAgain: () => void;
  onOpenHistoryReport: (entry: AuditHistoryEntry) => void;
}

const TABS: { key: AuditSectionKey; label: string }[] = [
  { key: 'seo', label: 'SEO Audit' },
  { key: 'content', label: 'Content' },
  { key: 'keywords', label: 'Keywords' },
  { key: 'technical', label: 'Technical Checklist' },
  { key: 'aiSearch', label: 'AI-Search' },
];

export function DashboardView({
  report,
  history,
  tickedChecklistIds,
  onToggleChecklist,
  onRunAgain,
  onOpenHistoryReport,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AuditSectionKey>('seo');
  const [showMethodology, setShowMethodology] = useState(false);

  const speedChartData = useMemo(() => {
    const mobile = report.speed.mobile;
    const desktop = report.speed.desktop;
    const hasAny =
      mobile.performanceScore !== null ||
      desktop.performanceScore !== null ||
      mobile.seoScore !== null ||
      desktop.seoScore !== null;
    if (!hasAny) return [];
    return [
      {
        metric: 'Performance',
        Mobile: mobile.performanceScore ?? 0,
        Desktop: desktop.performanceScore ?? 0,
      },
      {
        metric: 'SEO Score',
        Mobile: mobile.seoScore ?? 0,
        Desktop: desktop.seoScore ?? 0,
      },
      {
        metric: 'Accessibility',
        Mobile: mobile.accessibilityScore ?? 0,
        Desktop: desktop.accessibilityScore ?? 0,
      },
    ];
  }, [report.speed]);

  // Previous saved audit for the same domain (for score comparison)
  const sameSiteHistory = useMemo(
    () =>
      history
        .filter((h) => h.hostname === report.hostname)
        .sort(
          (a, b) =>
            new Date(b.auditedAt).getTime() - new Date(a.auditedAt).getTime()
        ),
    [history, report.hostname]
  );

  const previousEntry = sameSiteHistory.find((h) => h.id !== report.id);
  const scoreDelta =
    report.overallScore !== null &&
    previousEntry &&
    previousEntry.overallScore !== null
      ? report.overallScore - previousEntry.overallScore
      : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8 md:py-10">
      {/* Sample Data Banner */}
      {report.isSampleData && (
        <div className="mb-6 rounded-xl border border-[#C89B3C] bg-[#FBF4E4] px-5 py-3 text-sm text-[#17241D]">
          <strong className="font-bold text-[#8A6A22]">Sample data:</strong> You
          are viewing an example audit for <strong>{report.hostname}</strong>.
          Click <strong>Run Again</strong> to audit your real website.
        </div>
      )}

      {/* Partial Notices */}
      {report.notices
        .filter((n) => !(report.isSampleData && n.title === 'Viewing Sample Data'))
        .map((notice, idx) => (
          <div
            key={idx}
            className="mb-4 rounded-xl border border-[#E6D5A9] bg-[#FBF4E4] px-5 py-3 text-sm text-[#17241D]"
          >
            <strong className="font-semibold">{notice.title}:</strong>{' '}
            {notice.message}
          </div>
        ))}

      {/* Report Header & Primary Actions */}
      <header className="flex flex-col gap-5 border-b border-[#E2DACB] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#8A6A22]">
            Website Audit Report ·{' '}
            {new Date(report.auditedAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}{' '}
            · {report.pagesCrawled} page{report.pagesCrawled === 1 ? '' : 's'}{' '}
            checked
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F4D3A] md:text-3xl break-all">
            {report.hostname}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#56635C]">
            <SourceLabel source={report.executiveSummarySource} /> ·{' '}
            {report.executiveSummary}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => exportAuditPdf(report, tickedChecklistIds)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1F4D3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#16382A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => exportAuditCsv(report)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#D8CEBC] bg-white px-4 py-2.5 text-sm font-semibold text-[#17241D] hover:bg-[#F7F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#D8CEBC] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#17241D] hover:bg-[#F7F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </button>
          <button
            type="button"
            onClick={onRunAgain}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1F4D3A] bg-transparent px-4 py-2.5 text-sm font-semibold text-[#1F4D3A] hover:bg-[#EBF2EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Run Again
          </button>
        </div>
      </header>

      {/* Overall Score + 5 Category Cards */}
      <section className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="print-card flex flex-col items-center justify-between rounded-2xl border border-[#E2DACB] bg-white p-6 lg:col-span-4">
          <div className="w-full flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#17241D]">Overall score</h2>
            <button
              type="button"
              onClick={() => setShowMethodology(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4D3A] hover:underline cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              How is this calculated?
            </button>
          </div>

          <div className="my-4">
            <ScoreGauge
              score={report.overallScore}
              label={report.overallGradeLabel}
            />
          </div>

          {scoreDelta !== null && (
            <p className="text-xs font-semibold text-[#1F4D3A] tabular-nums">
              {scoreDelta > 0
                ? `+${scoreDelta} points since your last audit`
                : scoreDelta < 0
                  ? `${scoreDelta} points since your last audit`
                  : 'Same score as your previous audit'}
            </p>
          )}

          {/* Pass / Warning / Fail Counts */}
          <div className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-[#EFE9DD] pt-4 text-center">
            <div>
              <p className="inline-flex items-center gap-1 font-mono text-lg font-bold text-[#15803D] tabular-nums">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {report.summaryCounts.passed}
              </p>
              <p className="text-xs text-[#56635C]">Passed</p>
            </div>
            <div>
              <p className="inline-flex items-center gap-1 font-mono text-lg font-bold text-[#B45309] tabular-nums">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                {report.summaryCounts.warnings}
              </p>
              <p className="text-xs text-[#56635C]">Warnings</p>
            </div>
            <div>
              <p className="inline-flex items-center gap-1 font-mono text-lg font-bold text-[#B91C1C] tabular-nums">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                {report.summaryCounts.failed}
              </p>
              <p className="text-xs text-[#56635C]">Failed</p>
            </div>
          </div>
          {report.summaryCounts.notChecked > 0 && (
            <p className="mt-2 text-xs text-[#56635C] tabular-nums">
              {report.summaryCounts.notChecked} check
              {report.summaryCounts.notChecked === 1 ? '' : 's'} marked Not
              checked (excluded from score)
            </p>
          )}
        </div>

        {/* 5 Category Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-3">
          {report.categoryScores.map((cat) => {
            const tone = getScoreTone(cat.score);
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  setActiveTab(cat.key);
                  document
                    .getElementById('audit-tabs')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="print-card flex flex-col justify-between rounded-2xl border border-[#E2DACB] bg-white p-5 text-left transition-colors hover:border-[#1F4D3A] cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#17241D]">
                      {cat.label}
                    </h3>
                    <span className="font-mono text-xs text-[#56635C] tabular-nums">
                      {cat.weightPercent}%
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span
                      className={`font-mono text-3xl font-bold tabular-nums ${tone.text}`}
                    >
                      {cat.score !== null ? cat.score : '—'}
                    </span>
                    <span className="text-xs text-[#56635C]">/ 100</span>
                    <span className={`ml-auto text-xs font-semibold ${tone.text}`}>
                      {cat.gradeLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
                    <div
                      className={`h-full rounded-full ${tone.bgBar}`}
                      style={{ width: `${cat.score ?? 0}%` }}
                    />
                  </div>
                  <p className="mt-2.5 text-xs text-[#56635C] tabular-nums">
                    {cat.passed} pass · {cat.warnings} warn · {cat.failed} fail
                  </p>
                </div>
              </button>
            );
          })}

          {/* Audit Quick Facts card to complete the 3x2 grid cleanly */}
          <div className="print-card flex flex-col justify-between rounded-2xl border border-[#E2DACB] bg-[#FCFBF8] p-5">
            <div>
              <h3 className="text-sm font-bold text-[#17241D]">Scan summary</h3>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#56635C]">Pages checked</dt>
                  <dd className="font-mono font-semibold text-[#17241D] tabular-nums">
                    {report.pagesCrawled}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#56635C]">HTTPS</dt>
                  <dd className="font-semibold text-[#17241D]">
                    {report.httpsEnabled ? 'Yes' : 'No'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#56635C]">XML sitemap</dt>
                  <dd className="font-semibold text-[#17241D]">
                    {report.sitemapFound ? 'Found' : 'Missing'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#56635C]">Schema types</dt>
                  <dd className="font-mono font-semibold text-[#17241D] tabular-nums">
                    {report.detectedSchemas.length}
                  </dd>
                </div>
              </dl>
            </div>
            <p className="mt-3 text-[11px] text-[#56635C]">
              All measurements read directly from live responses.
            </p>
          </div>
        </div>
      </section>

      {/* Top 5 Fixes + Mobile vs Desktop Speed Chart */}
      <section className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="print-card rounded-2xl border border-[#E2DACB] bg-white p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-[#1F4D3A]">
            Top 5 fixes to do first
          </h2>
          <p className="mt-1 text-xs text-[#56635C]">
            Ranked by severity, priority weight, and quick-win effort.
          </p>

          {report.topFixes.length === 0 ? (
            <p className="mt-5 text-sm text-[#15803D] font-medium">
              Great work — no failed or warning checks remain!
            </p>
          ) : (
            <ol className="mt-4 divide-y divide-[#EFE9DD]">
              {report.topFixes.map((fix) => (
                <li key={`${fix.rank}-${fix.title}`} className="py-3.5 first:pt-1 last:pb-0 flex gap-3.5">
                  <span className="font-mono text-sm font-bold text-[#C89B3C] tabular-nums mt-0.5 shrink-0">
                    {fix.rank}.
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#17241D]">
                        {fix.title}
                      </h3>
                      <StatusText status={fix.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-[#56635C]">
                      {fix.sectionLabel} · {fix.priority} priority · {fix.effort} ·{' '}
                      <SourceLabel source={fix.source} />
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#17241D]">
                      {fix.howToFix}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Mobile vs Desktop Speed Chart */}
        <div className="print-card rounded-2xl border border-[#E2DACB] bg-white p-6 lg:col-span-5 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#1F4D3A]">
                Mobile vs Desktop speed
              </h2>
              <p className="mt-0.5 text-xs text-[#56635C]">
                Google PageSpeed Insights · {report.speed.mobile.dataSourceLabel}
              </p>
            </div>
            <SourceLabel source="Measured" />
          </div>

          {speedChartData.length === 0 ? (
            <div className="my-auto py-10 text-center">
              <p className="text-sm font-semibold text-[#17241D]">
                Speed scores not checked
              </p>
              <p className="mt-1 text-xs text-[#56635C]">
                {report.speed.mobile.statusMessage ||
                  'Google PageSpeed Insights was unavailable for this scan. Other checks are unaffected.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={speedChartData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DD" />
                  <XAxis
                    dataKey="metric"
                    tick={{ fontSize: 12, fill: '#56635C' }}
                    axisLine={{ stroke: '#E2DACB' }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#56635C' }}
                    axisLine={{ stroke: '#E2DACB' }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2DACB',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="Mobile"
                    fill="#1F4D3A"
                    radius={[6, 6, 0, 0]}
                    barSize={24}
                  />
                  <Bar
                    dataKey="Desktop"
                    fill="#C89B3C"
                    radius={[6, 6, 0, 0]}
                    barSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Core Web Vitals Quick Numbers */}
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#EFE9DD] pt-3 text-center">
            <div>
              <p className="text-[11px] text-[#56635C]">
                <TermTooltip term="LCP" label="LCP" />
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#17241D] tabular-nums">
                {report.speed.mobile.lcpMs !== null
                  ? `${(report.speed.mobile.lcpMs / 1000).toFixed(1)}s`
                  : 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#56635C]">
                <TermTooltip term="INP" label="INP" />
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#17241D] tabular-nums">
                {report.speed.mobile.inpMs !== null
                  ? `${report.speed.mobile.inpMs}ms`
                  : 'Field N/A'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#56635C]">
                <TermTooltip term="CLS" label="CLS" />
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#17241D] tabular-nums">
                {report.speed.mobile.cls !== null
                  ? report.speed.mobile.cls
                  : 'N/A'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section Navigation Tabs */}
      <section id="audit-tabs" className="mt-10 scroll-mt-6">
        <div
          className="no-print flex overflow-x-auto gap-1 border-b border-[#E2DACB] pb-px"
          role="tablist"
          aria-label="Audit report sections"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#1F4D3A] text-[#1F4D3A]'
                    : 'border-transparent text-[#56635C] hover:text-[#17241D]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {activeTab === 'seo' && <SeoAuditSection report={report} />}
          {activeTab === 'content' && <ContentSection report={report} />}
          {activeTab === 'keywords' && <KeywordsSection report={report} />}
          {activeTab === 'technical' && (
            <TechnicalChecklistSection
              report={report}
              tickedIds={tickedChecklistIds}
              onToggleTick={onToggleChecklist}
            />
          )}
          {activeTab === 'aiSearch' && <AiSearchSection report={report} />}
        </div>
      </section>

      {/* 30-Day Action Plan */}
      <section className="print-break-before mt-12 rounded-2xl border border-[#E2DACB] bg-white p-6">
        <h2 className="text-xl font-bold text-[#1F4D3A]">30-day action plan</h2>
        <p className="mt-1 text-sm text-[#56635C]">
          A practical week-by-week sequence so you can improve steadily without
          feeling overwhelmed.
        </p>

        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {report.thirtyDayPlan.map((wk) => (
            <div key={wk.week} className="border-t border-[#DCD2C0] pt-4">
              <p className="font-mono text-xs font-medium text-[#C89B3C]">
                Week {wk.week}
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#17241D]">
                {wk.title}
              </h3>
              <p className="mt-1 text-xs text-[#56635C]">{wk.focus}</p>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed">
                {wk.items.map((item, idx) => (
                  <li key={idx} className="text-[#17241D]">
                    <span className="font-semibold text-[#1F4D3A]">
                      {item.area}
                    </span>{' '}
                    · {item.priority}
                    <p className="mt-0.5 text-[#56635C]">{item.task}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Audit History Comparison */}
      {history.length > 0 && (
        <section className="no-print mt-10 rounded-2xl border border-[#E2DACB] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1F4D3A]">
            Audit history comparison
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#E2DACB] text-xs font-semibold text-[#56635C]">
                <tr>
                  <th className="py-2.5 pr-4">Website</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4 text-right">Overall</th>
                  <th className="py-2.5 pr-4 text-right">SEO</th>
                  <th className="py-2.5 pr-4 text-right">Technical</th>
                  <th className="py-2.5 pr-4 text-right">Content</th>
                  <th className="py-2.5 pr-4 text-right">AI-Search</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {history.slice(0, 8).map((entry) => {
                  const isCurrent = entry.id === report.id;
                  const tone = getScoreTone(entry.overallScore);
                  return (
                    <tr
                      key={entry.id}
                      className={isCurrent ? 'bg-[#FCFBF8]' : 'hover:bg-[#FCFBF8]'}
                    >
                      <td className="py-3 pr-4 font-medium text-[#17241D]">
                        {entry.hostname}
                        {isCurrent && (
                          <span className="ml-2 text-xs text-[#1F4D3A]">
                            (Viewing)
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#56635C] tabular-nums">
                        {new Date(entry.auditedAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </td>
                      <td className={`py-3 pr-4 text-right font-mono font-bold tabular-nums ${tone.text}`}>
                        {entry.overallScore ?? '—'}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#56635C]">
                        {entry.categoryScores.seo ?? '—'}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#56635C]">
                        {entry.categoryScores.technical ?? '—'}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#56635C]">
                        {entry.categoryScores.content ?? '—'}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#56635C]">
                        {entry.categoryScores.aiSearch ?? '—'}
                      </td>
                      <td className="py-3 text-right">
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => onOpenHistoryReport(entry)}
                            className="text-xs font-semibold text-[#1F4D3A] hover:underline cursor-pointer"
                          >
                            View
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ScoreMethodologyModal
        open={showMethodology}
        onClose={() => setShowMethodology(false)}
      />
    </div>
  );
}
