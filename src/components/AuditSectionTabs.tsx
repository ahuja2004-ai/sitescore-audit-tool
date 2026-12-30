import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  MinusCircle,
  Search,
  XCircle,
} from 'lucide-react';
import type {
  AuditCheckItem,
  AuditReport,
  KeywordSuggestion,
  KeywordType,
  Priority,
} from '../../shared/types';
import { SourceLabel, StatusText, TermTooltip } from './UiPrimitives';

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8CEBC] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F4D3A] hover:bg-[#F7F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}

function PriorityText({ priority }: { priority: Priority }) {
  const color =
    priority === 'High'
      ? 'text-[#B91C1C]'
      : priority === 'Medium'
        ? 'text-[#B45309]'
        : 'text-[#56635C]';
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>
      {priority} priority
    </span>
  );
}

function CheckRow({ item }: { item: AuditCheckItem }) {
  return (
    <article className="py-5 first:pt-2 last:pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-base font-bold text-[#17241D]">
            {item.technicalTerm ? (
              <TermTooltip term={item.technicalTerm} label={item.title} />
            ) : (
              item.title
            )}
          </h3>
          <span className="text-[#C8BFB0]" aria-hidden="true">
            ·
          </span>
          <PriorityText priority={item.priority} />
          <span className="text-[#C8BFB0]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[#56635C]">{item.effort}</span>
          <span className="text-[#C8BFB0]" aria-hidden="true">
            ·
          </span>
          <SourceLabel source={item.source} />
        </div>
        <StatusText status={item.status} />
      </div>

      <dl className="mt-3 grid gap-3 text-sm md:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold text-[#56635C]">What we found</dt>
          <dd className="mt-0.5 text-[#17241D] leading-relaxed">{item.found}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-[#56635C]">Why it matters</dt>
          <dd className="mt-0.5 text-[#56635C] leading-relaxed">
            {item.whyItMatters}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-[#1F4D3A]">How to fix</dt>
          <dd className="mt-0.5 text-[#17241D] leading-relaxed">
            {item.howToFix}
          </dd>
        </div>
      </dl>
    </article>
  );
}

/* ==================== SECTION 1: SEO AUDIT ==================== */
export function SeoAuditSection({ report }: { report: AuditReport }) {
  const seoChecks = report.checks.filter((c) => c.section === 'seo');

  return (
    <div className="space-y-8">
      {/* Suggested Title & Meta Description */}
      {report.seoSuggestions && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              Improved search preview suggestions
            </h2>
            <SourceLabel source="AI suggestion" />
          </div>
          <p className="mt-1 text-sm text-[#56635C]">
            {report.seoSuggestions.reasoning}
          </p>

          <div className="mt-5 grid gap-6 md:grid-cols-2">
            <div className="border-t border-[#EAE3D5] pt-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[#56635C]">
                  <TermTooltip term="Title Tag" label="Suggested Title Tag" />{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums">
                    {report.seoSuggestions.suggestedTitle.length} chars
                  </span>
                </p>
                <CopyButton text={report.seoSuggestions.suggestedTitle} />
              </div>
              <p className="mt-2 text-base font-semibold text-[#1F4D3A]">
                {report.seoSuggestions.suggestedTitle}
              </p>
              <p className="mt-2 text-xs text-[#56635C]">
                Current: {report.seoSuggestions.currentTitle}
              </p>
            </div>

            <div className="border-t border-[#EAE3D5] pt-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[#56635C]">
                  <TermTooltip
                    term="Meta Description"
                    label="Suggested Meta Description"
                  />{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums">
                    {report.seoSuggestions.suggestedMetaDescription.length} chars
                  </span>
                </p>
                <CopyButton
                  text={report.seoSuggestions.suggestedMetaDescription}
                />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#17241D]">
                {report.seoSuggestions.suggestedMetaDescription}
              </p>
              <p className="mt-2 text-xs text-[#56635C]">
                Current: {report.seoSuggestions.currentMetaDescription}
              </p>
            </div>
          </div>

          {/* Search Snippet Preview */}
          <div className="mt-6 rounded-xl bg-[#FCFBF8] p-4 border border-[#EAE3D5]">
            <p className="text-xs font-medium text-[#56635C] mb-2">
              How this could look in Google search results
            </p>
            <p className="text-xs text-[#56635C] truncate">{report.finalUrl}</p>
            <p className="mt-0.5 text-lg font-medium text-[#1A0DAB] leading-snug">
              {report.seoSuggestions.suggestedTitle}
            </p>
            <p className="mt-1 text-sm text-[#4D5156] leading-relaxed">
              {report.seoSuggestions.suggestedMetaDescription}
            </p>
          </div>
        </section>
      )}

      {/* SEO Checks List */}
      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DACB]">
          <h2 className="text-lg font-bold text-[#1F4D3A]">
            On-page SEO checks ({seoChecks.length})
          </h2>
          <span className="text-xs text-[#56635C]">
            Checked across {report.pagesCrawled} page
            {report.pagesCrawled === 1 ? '' : 's'}
          </span>
        </div>
        <div className="divide-y divide-[#EFE9DD]">
          {seoChecks.map((item) => (
            <CheckRow key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* Crawled Pages Table */}
      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <h2 className="text-lg font-bold text-[#1F4D3A]">
          Pages checked ({report.crawlSummary.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#E2DACB] text-xs font-semibold text-[#56635C]">
              <tr>
                <th className="py-2.5 pr-4">Page URL</th>
                <th className="py-2.5 pr-4 text-right">Title chars</th>
                <th className="py-2.5 pr-4 text-right">Meta chars</th>
                <th className="py-2.5 pr-4 text-right">H1</th>
                <th className="py-2.5 pr-4 text-right">Words</th>
                <th className="py-2.5 text-right">Missing alt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAE0]">
              {report.crawlSummary.map((page) => {
                let shortPath = page.url;
                try {
                  const u = new URL(page.url);
                  shortPath = u.pathname === '/' ? '/ (Homepage)' : u.pathname;
                } catch {
                  // ignore
                }
                return (
                  <tr key={page.url} className="hover:bg-[#FCFBF8]">
                    <td className="py-2.5 pr-4 font-mono text-xs text-[#17241D] max-w-[260px] truncate">
                      {shortPath}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#17241D]">
                      {page.titleLength}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#17241D]">
                      {page.metaDescriptionLength}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#17241D]">
                      {page.h1Count}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#17241D]">
                      {page.wordCount}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#17241D]">
                      {page.imagesMissingAlt} / {page.imagesTotal}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ==================== SECTION 2: CONTENT ==================== */
export function ContentSection({ report }: { report: AuditReport }) {
  const contentChecks = report.checks.filter((c) => c.section === 'content');

  if (!report.aiStatus.available && contentChecks.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E6D5A9] bg-[#FBF4E4] p-6">
        <h2 className="text-lg font-bold text-[#17241D]">
          AI content analysis is currently unavailable
        </h2>
        <p className="mt-2 text-sm text-[#56635C]">
          {report.aiStatus.error ||
            'Set up your Gemini API key on the server and re-run the audit to generate content reviews, 10 blog ideas, and a 4-week calendar.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Content Audit Checks */}
      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DACB]">
          <h2 className="text-lg font-bold text-[#1F4D3A]">
            Content quality review
          </h2>
          <SourceLabel source="AI suggestion" />
        </div>
        <div className="divide-y divide-[#EFE9DD]">
          {contentChecks.map((item) => (
            <CheckRow key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* 5 Page Improvements */}
      {report.pageImprovements.length > 0 && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              5 page improvements to make first
            </h2>
            <SourceLabel source="AI suggestion" />
          </div>
          <ol className="mt-5 divide-y divide-[#EFE9DD]">
            {report.pageImprovements.map((imp, idx) => (
              <li key={idx} className="py-4 first:pt-0 last:pb-0 flex gap-4">
                <span className="font-mono text-sm font-semibold text-[#C89B3C] tabular-nums shrink-0 mt-0.5">
                  0{idx + 1}.
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#17241D]">
                    {imp.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#56635C]">
                    {imp.detail}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#1F4D3A]">
                    Why it helps: {imp.expectedBenefit}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 10 Blog Ideas */}
      {report.blogIdeas.length > 0 && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              10 blog post ideas based on your site
            </h2>
            <SourceLabel source="AI suggestion" />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[#E2DACB] text-xs font-semibold text-[#56635C]">
                <tr>
                  <th className="py-2.5 pr-4">Title</th>
                  <th className="py-2.5 pr-4">Target keyword</th>
                  <th className="py-2.5 pr-4">Intent</th>
                  <th className="py-2.5">Short outline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {report.blogIdeas.map((idea, idx) => (
                  <tr key={idx} className="align-top hover:bg-[#FCFBF8]">
                    <td className="py-3 pr-4 font-semibold text-[#17241D] max-w-[230px]">
                      {idea.title}
                    </td>
                    <td className="py-3 pr-4 text-[#1F4D3A] font-medium whitespace-nowrap">
                      {idea.targetKeyword}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#56635C] whitespace-nowrap">
                      {idea.searchIntent}
                    </td>
                    <td className="py-3 text-[#56635C] leading-relaxed">
                      {idea.shortOutline}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4-Week Content Calendar */}
      {report.contentCalendar.length > 0 && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              4-week content calendar
            </h2>
            <SourceLabel source="AI suggestion" />
          </div>
          <div className="mt-5 grid gap-6 md:grid-cols-2">
            {report.contentCalendar.map((wk) => (
              <div key={wk.week} className="border-t border-[#DCD2C0] pt-4">
                <p className="font-mono text-xs font-medium text-[#C89B3C]">
                  Week {wk.week}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-[#17241D]">
                  {wk.theme}
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm">
                  {wk.tasks.map((t, i) => (
                    <li key={i}>
                      <p className="font-medium text-[#17241D]">{t.title}</p>
                      <p className="text-xs text-[#56635C]">
                        {t.format} · {t.goal}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ==================== SECTION 3: KEYWORDS ==================== */
type SortKey = 'keyword' | 'type' | 'searchIntent' | 'priority' | 'suggestedPage';
const PRIORITY_RANK: Record<Priority, number> = { High: 3, Medium: 2, Low: 1 };

export function KeywordsSection({ report }: { report: AuditReport }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | KeywordType>('all');
  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const kwChecks = report.checks.filter((c) => c.section === 'keywords');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'priority' ? 'desc' : 'asc');
    }
  };

  const filteredKeywords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = report.keywords.filter((kw: KeywordSuggestion) => {
      if (typeFilter !== 'all' && kw.type !== typeFilter) return false;
      if (
        q &&
        !kw.keyword.toLowerCase().includes(q) &&
        !kw.suggestedPage.toLowerCase().includes(q) &&
        !kw.searchIntent.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'priority') {
        cmp = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [report.keywords, searchQuery, typeFilter, sortKey, sortDir]);

  if (!report.aiStatus.available && report.keywords.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E6D5A9] bg-[#FBF4E4] p-6">
        <h2 className="text-lg font-bold text-[#17241D]">
          Keyword suggestions need Gemini AI
        </h2>
        <p className="mt-2 text-sm text-[#56635C]">
          {report.aiStatus.error ||
            'Configure your Gemini API key on the server and re-run the audit to see 20–30 tailored keywords.'}
        </p>
      </div>
    );
  }

  const filterTabs: { id: 'all' | KeywordType; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'primary', label: 'Primary' },
    { id: 'secondary', label: 'Secondary' },
    { id: 'long-tail', label: 'Long-tail' },
    { id: 'local', label: 'Local' },
    { id: 'question', label: 'Question' },
  ];

  return (
    <div className="space-y-8">
      {kwChecks.length > 0 && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DACB]">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              Keyword targeting assessment
            </h2>
            <SourceLabel source="AI suggestion" />
          </div>
          <div className="divide-y divide-[#EFE9DD]">
            {kwChecks.map((item) => (
              <CheckRow key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              Keyword suggestions ({filteredKeywords.length} of{' '}
              {report.keywords.length})
            </h2>
            <p className="mt-1 text-sm text-[#56635C]">
              No keyword search volume API is connected, so we never invent
              volume numbers. Verify demand in Google Keyword Planner.
            </p>
          </div>
          <SourceLabel source="AI suggestion" />
        </div>

        {/* Search & Segmented Type Filter */}
        <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#56635C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search keywords or pages..."
              aria-label="Search keywords"
              className="h-10 w-full rounded-lg border border-[#D8CEBC] bg-[#FCFBF8] pl-9 pr-3 text-sm text-[#17241D]"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F2ECE1] p-1"
            role="group"
            aria-label="Filter keywords by type"
          >
            {filterTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === t.id
                    ? 'bg-white text-[#1F4D3A] shadow-xs'
                    : 'text-[#56635C] hover:text-[#17241D]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sortable Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-[#E2DACB] text-xs font-semibold text-[#56635C]">
              <tr>
                {(
                  [
                    ['keyword', 'Keyword'],
                    ['type', 'Type'],
                    ['searchIntent', 'Search intent'],
                    ['suggestedPage', 'Suggested page'],
                    ['priority', 'Priority'],
                  ] as [SortKey, string][]
                ).map(([key, label]) => (
                  <th key={key} className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className="inline-flex items-center gap-1 hover:text-[#1F4D3A] whitespace-nowrap cursor-pointer"
                    >
                      {label}
                      <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5">Search volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAE0]">
              {filteredKeywords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#56635C]">
                    No keywords match your current search or filter.
                  </td>
                </tr>
              ) : (
                filteredKeywords.map((kw, idx) => (
                  <tr key={`${kw.keyword}-${idx}`} className="hover:bg-[#FCFBF8]">
                    <td className="py-3 pr-4 font-medium text-[#17241D]">
                      {kw.keyword}
                    </td>
                    <td className="py-3 pr-4 capitalize text-[#56635C] whitespace-nowrap">
                      {kw.type}
                    </td>
                    <td className="py-3 pr-4 text-[#56635C] whitespace-nowrap">
                      {kw.searchIntent}
                    </td>
                    <td className="py-3 pr-4 text-[#17241D]">
                      {kw.suggestedPage}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <PriorityText priority={kw.priority} />
                    </td>
                    <td className="py-3 text-xs text-[#56635C] whitespace-nowrap">
                      {kw.volumeNote}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ==================== SECTION 4: TECHNICAL CHECKLIST ==================== */
export function TechnicalChecklistSection({
  report,
  tickedIds,
  onToggleTick,
}: {
  report: AuditReport;
  tickedIds: Record<string, boolean>;
  onToggleTick: (id: string) => void;
}) {
  const techChecks = report.checks.filter((c) => c.section === 'technical');
  const doneCount = techChecks.filter((c) => tickedIds[c.id]).length;
  const pct =
    techChecks.length > 0 ? Math.round((doneCount / techChecks.length) * 100) : 0;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              Technical SEO & Core Web Vitals checklist
            </h2>
            <p className="mt-1 text-sm text-[#56635C]">
              Tick items as you complete them. Your progress is saved on this
              device.
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-bold text-[#1F4D3A] tabular-nums">
              {doneCount} / {techChecks.length} done
            </p>
            <p className="text-xs text-[#56635C] tabular-nums">{pct}% complete</p>
          </div>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
          <div
            className="h-full rounded-full bg-[#1F4D3A]"
            style={{
              width: `${pct}%`,
              transition: 'width 300ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        </div>

        <div className="mt-6 divide-y divide-[#EFE9DD]">
          {techChecks.map((item) => {
            const isChecked = Boolean(tickedIds[item.id]);
            return (
              <div
                key={item.id}
                className={`py-5 first:pt-2 last:pb-2 flex items-start gap-3.5 ${
                  isChecked ? 'opacity-70' : ''
                }`}
              >
                <input
                  id={`chk-${item.id}`}
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => onToggleTick(item.id)}
                  className="mt-1 h-5 w-5 rounded border-[#C8BFB0] accent-[#1F4D3A] cursor-pointer shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <label
                        htmlFor={`chk-${item.id}`}
                        className={`text-base font-bold cursor-pointer ${
                          isChecked
                            ? 'line-through text-[#56635C]'
                            : 'text-[#17241D]'
                        }`}
                      >
                        {item.technicalTerm ? (
                          <TermTooltip
                            term={item.technicalTerm}
                            label={item.title}
                          />
                        ) : (
                          item.title
                        )}
                      </label>
                      <span className="text-[#C8BFB0]" aria-hidden="true">
                        ·
                      </span>
                      <PriorityText priority={item.priority} />
                      <span className="text-[#C8BFB0]" aria-hidden="true">
                        ·
                      </span>
                      <SourceLabel source={item.source} />
                    </div>
                    <StatusText status={item.status} />
                  </div>
                  <p className="mt-2 text-sm text-[#17241D] leading-relaxed">
                    {item.found}
                  </p>
                  <p className="mt-1 text-xs text-[#56635C] leading-relaxed">
                    <strong>How to fix:</strong> {item.howToFix}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Competitor Comparison (if provided) */}
      {report.competitors.length > 0 && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              Competitor homepage comparison
            </h2>
            <SourceLabel source="Measured" />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#E2DACB] text-xs font-semibold text-[#56635C]">
                <tr>
                  <th className="py-2.5 pr-4">Website</th>
                  <th className="py-2.5 pr-4 text-right">Title chars</th>
                  <th className="py-2.5 pr-4 text-right">Words</th>
                  <th className="py-2.5 pr-4 text-right">Alt text %</th>
                  <th className="py-2.5 pr-4">HTTPS</th>
                  <th className="py-2.5">Schema</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {report.crawlSummary[0] && (
                  <tr className="bg-[#FCFBF8] font-medium">
                    <td className="py-3 pr-4 text-[#1F4D3A]">
                      {report.hostname} (You)
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {report.crawlSummary[0].titleLength}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {report.crawlSummary[0].wordCount}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {report.crawlSummary[0].imagesTotal > 0
                        ? `${Math.round(
                            ((report.crawlSummary[0].imagesTotal -
                              report.crawlSummary[0].imagesMissingAlt) /
                              report.crawlSummary[0].imagesTotal) *
                              100
                          )}%`
                        : '—'}
                    </td>
                    <td className="py-3 pr-4">
                      {report.httpsEnabled ? 'Yes' : 'No'}
                    </td>
                    <td className="py-3 text-xs text-[#56635C]">
                      {report.detectedSchemas.length > 0
                        ? report.detectedSchemas.join(', ')
                        : 'None'}
                    </td>
                  </tr>
                )}
                {report.competitors.map((comp) => (
                  <tr key={comp.url}>
                    <td className="py-3 pr-4 text-[#17241D]">
                      {comp.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                    </td>
                    {!comp.reachable ? (
                      <td
                        colSpan={5}
                        className="py-3 text-xs text-[#56635C]"
                      >
                        Not checked ({comp.error || 'unreachable'})
                      </td>
                    ) : (
                      <>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {comp.titleLength ?? '—'}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {comp.wordCount ?? '—'}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {comp.imageAltPercent !== null &&
                          comp.imageAltPercent !== undefined
                            ? `${comp.imageAltPercent}%`
                            : '—'}
                        </td>
                        <td className="py-3 pr-4">
                          {comp.https ? 'Yes' : 'No'}
                        </td>
                        <td className="py-3 text-xs text-[#56635C]">
                          {comp.schemaTypes && comp.schemaTypes.length > 0
                            ? comp.schemaTypes.join(', ')
                            : 'None'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ==================== SECTION 5: AI-SEARCH ==================== */
export function AiSearchSection({ report }: { report: AuditReport }) {
  const aiChecks = report.checks.filter((c) => c.section === 'aiSearch');

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-[#E2DACB] bg-[#FCFBF8] px-5 py-3.5 text-sm text-[#56635C]">
        These checks improve how clearly ChatGPT, Gemini, Perplexity, and
        Google AI Overviews can read and verify your business. No tool can
        guarantee search rankings or AI citations.
      </div>

      {/* Measured AI Readiness Checks */}
      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DACB]">
          <h2 className="text-lg font-bold text-[#1F4D3A]">
            AI-search readiness checks
          </h2>
          <SourceLabel source="Measured" />
        </div>
        <div className="divide-y divide-[#EFE9DD]">
          {aiChecks.map((item) => (
            <CheckRow key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* AI Crawlers in robots.txt */}
      <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#1F4D3A]">
            <TermTooltip term="GPTBot" label="AI crawler access in robots.txt" />
          </h2>
          <SourceLabel source="Measured" />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-[#E2DACB] text-xs font-semibold text-[#56635C]">
              <tr>
                <th className="py-2.5 pr-4">Bot name</th>
                <th className="py-2.5 pr-4">Used by</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Rule found</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAE0]">
              {report.aiCrawlers.map((bot) => (
                <tr key={bot.bot}>
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#17241D]">
                    {bot.bot}
                  </td>
                  <td className="py-3 pr-4 text-[#56635C]">{bot.owner}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    {bot.allowed === true ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Allowed
                      </span>
                    ) : bot.allowed === false ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B91C1C]">
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Blocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#56635C]">
                        <MinusCircle className="h-4 w-4" aria-hidden="true" />
                        Not checked
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-xs text-[#56635C]">
                    {bot.ruleFound}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5 Sample FAQs + JSON-LD */}
      {report.sampleFaqs.length > 0 && (
        <section className="rounded-2xl border border-[#E2DACB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1F4D3A]">
              5 sample FAQs for your website
            </h2>
            <SourceLabel source="AI suggestion" />
          </div>
          <p className="mt-1 text-sm text-[#56635C]">
            Edit any details (like delivery hours or rates) before publishing to
            match your exact business terms.
          </p>

          <dl className="mt-5 divide-y divide-[#EFE9DD]">
            {report.sampleFaqs.map((faq, idx) => (
              <div key={idx} className="py-4 first:pt-0 last:pb-0">
                <dt className="text-base font-bold text-[#17241D]">
                  {faq.question}
                </dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-[#56635C]">
                  {faq.answer}
                </dd>
              </div>
            ))}
          </dl>

          {report.faqJsonLd && (
            <div className="mt-6 border-t border-[#E2DACB] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[#1F4D3A]">
                  <TermTooltip
                    term="JSON-LD"
                    label="Ready-to-copy FAQPage JSON-LD schema"
                  />
                </h3>
                <CopyButton
                  text={`<script type="application/ld+json">\n${report.faqJsonLd}\n</script>`}
                  label="Copy script tag"
                />
              </div>
              <pre className="mt-3 max-h-72 overflow-auto rounded-xl bg-[#17241D] p-4 font-mono text-xs leading-relaxed text-[#E9F0EC]">
                {report.faqJsonLd}
              </pre>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-[#56635C]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
                Paste this inside your page &lt;head&gt; tag only on the page where
                these exact FAQs are visible to visitors.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
