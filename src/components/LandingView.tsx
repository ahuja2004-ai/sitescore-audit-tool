import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  FileDown,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { AuditHistoryEntry, AuditRequest } from '../../shared/types';
import { getScoreTone } from './UiPrimitives';

interface LandingViewProps {
  onStartAudit: (req: AuditRequest) => void;
  onViewSample: () => void;
  history: AuditHistoryEntry[];
  onOpenHistoryReport: (entry: AuditHistoryEntry) => void;
  onDeleteHistoryEntry: (id: string) => void;
  urlInputRef: React.RefObject<HTMLInputElement | null>;
}

const AUDIT_AREAS = [
  {
    num: '01.',
    title: 'SEO Audit',
    weight: '30% weight',
    desc: 'Title tag, meta description, headings, image alt text, links, clean URLs, social previews, and word count.',
  },
  {
    num: '02.',
    title: 'Technical SEO & Speed',
    weight: '25% weight',
    desc: 'HTTPS security, robots.txt, sitemap, broken links, mobile viewport, schema markup, and Google Core Web Vitals.',
  },
  {
    num: '03.',
    title: 'Content Recommendations',
    weight: '20% weight',
    desc: 'Clarity, readability, missing buyer details, trust signals, calls to action, 10 blog ideas, and a 4-week calendar.',
  },
  {
    num: '04.',
    title: 'AI-Search Optimisation',
    weight: '15% weight',
    desc: 'Readiness for ChatGPT, Gemini, Perplexity, and Google AI Overviews, including AI bot access and copyable FAQ schema.',
  },
  {
    num: '05.',
    title: 'Keyword Targeting',
    weight: '10% weight',
    desc: '20–30 grounded keyword ideas sorted by intent, type, and suggested page — without invented search volume numbers.',
  },
];

export function LandingView({
  onStartAudit,
  onViewSample,
  history,
  onOpenHistoryReport,
  onDeleteHistoryEntry,
  urlInputRef,
}: LandingViewProps) {
  const [url, setUrl] = useState('');
  const [showOptional, setShowOptional] = useState(false);
  const [businessType, setBusinessType] = useState('');
  const [targetLocation, setTargetLocation] = useState('');
  const [mainOffering, setMainOffering] = useState('');
  const [competitors, setCompetitors] = useState<string[]>(['']);
  const [validationError, setValidationError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = url.trim();
    if (!cleaned) {
      setValidationError('Please enter your website address (for example, yourbusiness.in).');
      urlInputRef.current?.focus();
      return;
    }
    if (/\s/.test(cleaned) || !cleaned.includes('.')) {
      setValidationError('That does not look like a full website address. Try something like example.com.');
      urlInputRef.current?.focus();
      return;
    }
    setValidationError('');
    onStartAudit({
      url: cleaned,
      businessType: businessType.trim() || undefined,
      targetLocation: targetLocation.trim() || undefined,
      mainOffering: mainOffering.trim() || undefined,
      competitorUrls: competitors.map((c) => c.trim()).filter(Boolean).slice(0, 3),
    });
  };

  const addCompetitorField = () => {
    if (competitors.length < 3) setCompetitors([...competitors, '']);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-16">
      {/* Hero Split */}
      <section className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="text-sm font-medium text-[#8A6A22]">
            Digital Marketing Audit Tool · Plain English
          </p>
          <h1
            className="mt-3 text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-[#1F4D3A]"
            style={{ textWrap: 'balance' }}
          >
            Find out what holds your website back from bringing customers
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#56635C] md:text-lg">
            Enter your web address to get clear scores, simple fixes, mobile speed
            checks, AI-search tips, and a branded PDF report in under a minute.
          </p>

          {/* Main Audit Form */}
          <form
            onSubmit={handleSubmit}
            className="mt-8 rounded-2xl border border-[#E2DACB] bg-white p-5 md:p-6 shadow-sm"
            noValidate
          >
            <label
              htmlFor="audit-url-input"
              className="block text-sm font-semibold text-[#17241D]"
            >
              Website URL
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#56635C]"
                  aria-hidden="true"
                />
                <input
                  ref={urlInputRef}
                  id="audit-url-input"
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                  placeholder="https://yourbusiness.in"
                  autoComplete="url"
                  className="h-12 w-full rounded-xl border border-[#D8CEBC] bg-[#FCFBF8] pl-10 pr-4 text-base text-[#17241D] placeholder:text-[#7E8982] transition-colors focus:border-[#1F4D3A]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1F4D3A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#16382A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Run Audit
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {validationError && (
              <p role="alert" className="mt-2 text-sm font-medium text-[#B91C1C]">
                {validationError}
              </p>
            )}

            {/* Expandable optional details */}
            <div className="mt-4 border-t border-[#F0EAE0] pt-3">
              <button
                type="button"
                onClick={() => setShowOptional((v) => !v)}
                aria-expanded={showOptional}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F4D3A] hover:text-[#16382A] cursor-pointer"
              >
                {showOptional ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
                Add optional business details for sharper suggestions
              </button>

              {showOptional && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="opt-business-type"
                      className="block text-xs font-semibold text-[#17241D]"
                    >
                      Business type (optional)
                    </label>
                    <input
                      id="opt-business-type"
                      type="text"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      placeholder="e.g. Dental clinic, Saree boutique"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#D8CEBC] bg-[#FCFBF8] px-3 text-sm text-[#17241D] placeholder:text-[#8A948E]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="opt-location"
                      className="block text-xs font-semibold text-[#17241D]"
                    >
                      Target location (optional)
                    </label>
                    <input
                      id="opt-location"
                      type="text"
                      value={targetLocation}
                      onChange={(e) => setTargetLocation(e.target.value)}
                      placeholder="e.g. Pune, Jaipur, Pan-India"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#D8CEBC] bg-[#FCFBF8] px-3 text-sm text-[#17241D] placeholder:text-[#8A948E]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="opt-offering"
                      className="block text-xs font-semibold text-[#17241D]"
                    >
                      Main product or service (optional)
                    </label>
                    <input
                      id="opt-offering"
                      type="text"
                      value={mainOffering}
                      onChange={(e) => setMainOffering(e.target.value)}
                      placeholder="e.g. Custom eggless birthday cakes and festive hampers"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#D8CEBC] bg-[#FCFBF8] px-3 text-sm text-[#17241D] placeholder:text-[#8A948E]"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#17241D]">
                        Competitor URLs (optional, up to 3)
                      </span>
                      {competitors.length < 3 && (
                        <button
                          type="button"
                          onClick={addCompetitorField}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4D3A] hover:underline cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add competitor
                        </button>
                      )}
                    </div>
                    {competitors.map((comp, idx) => (
                      <input
                        key={idx}
                        type="url"
                        aria-label={`Competitor URL ${idx + 1}`}
                        value={comp}
                        onChange={(e) => {
                          const next = [...competitors];
                          next[idx] = e.target.value;
                          setCompetitors(next);
                        }}
                        placeholder={`https://competitor${idx + 1}.in`}
                        className="h-10 w-full rounded-lg border border-[#D8CEBC] bg-[#FCFBF8] px-3 text-sm text-[#17241D] placeholder:text-[#8A948E]"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#56635C]">
              <span>Respects robots.txt · Checks up to 10 pages · No login needed</span>
              <button
                type="button"
                onClick={onViewSample}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1F4D3A] underline underline-offset-4 hover:text-[#16382A] whitespace-nowrap cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                View sample report
              </button>
            </div>
          </form>
        </div>

        {/* Right Editorial Image */}
        <div className="lg:col-span-5">
          <div className="h-full min-h-[280px] overflow-hidden rounded-2xl border border-[#E2DACB] bg-[#EFE9DD]">
            {!imgFailed ? (
              <img
                src="/src/assets/images/sitescore_hero_editorial_1798610892364.jpg"
                alt="Minimalist wooden desk showing a laptop with green and gold analytics charts next to a printed SiteScore audit booklet and a cup of chai"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-[#1F4D3A] p-8 text-center text-[#F7F3EC]">
                <p className="text-2xl font-bold">SiteScore</p>
                <p className="mt-2 text-sm text-[#DCE6E0]">
                  Clear website audits for growing businesses
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* What's Checked Section */}
      <section id="whats-checked" className="mt-20 border-t border-[#E2DACB] pt-14">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-[#1F4D3A] md:text-3xl">
            Five practical checks, scored honestly
          </h2>
          <p className="mt-3 text-base text-[#56635C]">
            Every finding is clearly marked as <strong>Measured</strong> (read
            directly from your website or Google PageSpeed) or{' '}
            <strong>AI suggestion</strong> (tailored advice based only on your
            page text).
          </p>
        </div>

        <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
          {AUDIT_AREAS.map((area) => (
            <div key={area.num} className="border-t border-[#DCD2C0] pt-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-[#17241D]">
                  <span className="mr-2 font-mono text-sm font-medium text-[#C89B3C] tabular-nums">
                    {area.num}
                  </span>
                  {area.title}
                </h3>
                <span className="text-xs font-medium text-[#56635C] tabular-nums whitespace-nowrap shrink-0">
                  {area.weight}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#56635C]">
                {area.desc}
              </p>
            </div>
          ))}

          <div className="border-t border-[#DCD2C0] pt-5">
            <h3 className="text-base font-bold text-[#17241D]">
              <span className="mr-2 font-mono text-sm font-medium text-[#C89B3C] tabular-nums">
                06.
              </span>
              Ready to Share & Track
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#56635C]">
              Download a branded A4 PDF report, export every issue and keyword to
              CSV, tick off technical fixes, and compare past audits over time.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mt-20 border-t border-[#E2DACB] pt-14">
        <h2 className="text-2xl font-bold tracking-tight text-[#1F4D3A]">
          How it works
        </h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          <div>
            <p className="font-mono text-sm font-medium text-[#C89B3C]">Step 1</p>
            <h3 className="mt-1.5 text-base font-bold text-[#17241D]">
              Enter your website URL
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#56635C]">
              We safely fetch your homepage and up to 9 key internal pages while
              respecting your site’s robots.txt rules.
            </p>
          </div>
          <div>
            <p className="font-mono text-sm font-medium text-[#C89B3C]">Step 2</p>
            <h3 className="mt-1.5 text-base font-bold text-[#17241D]">
              Real speed & content checks
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#56635C]">
              Google PageSpeed Insights checks mobile and desktop speed while our
              analyzer reviews SEO, technical health, and AI-search readiness.
            </p>
          </div>
          <div>
            <p className="font-mono text-sm font-medium text-[#C89B3C]">Step 3</p>
            <h3 className="mt-1.5 text-base font-bold text-[#17241D]">
              Follow your 30-day plan
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#56635C]">
              Start with the Top 5 fixes ranked by impact and effort, then
              download the PDF or hand the checklist straight to your developer.
            </p>
          </div>
        </div>
      </section>

      {/* Recent Audit History */}
      <section id="audit-history" className="mt-20 border-t border-[#E2DACB] pt-14">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight text-[#1F4D3A]">
            Recent audits
          </h2>
          <span className="text-xs text-[#56635C]">
            Saved privately on this device
          </span>
        </div>

        {history.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#D8CEBC] bg-[#FCFBF8] p-8 text-center">
            <Clock className="mx-auto h-6 w-6 text-[#8A948E]" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-[#17241D]">
              No saved audits yet
            </p>
            <p className="mt-1 text-sm text-[#56635C]">
              Run your first website audit above to track and compare scores over
              time.
            </p>
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2DACB] bg-white">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-[#E2DACB] bg-[#FCFBF8] text-xs font-semibold text-[#56635C]">
                <tr>
                  <th className="px-4 py-3">Website</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Overall score</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {history.map((entry) => {
                  const tone = getScoreTone(entry.overallScore);
                  return (
                    <tr key={entry.id} className="hover:bg-[#FCFBF8]">
                      <td className="px-4 py-3 font-medium text-[#17241D]">
                        {entry.hostname}
                      </td>
                      <td className="px-4 py-3 text-[#56635C] tabular-nums">
                        {new Date(entry.auditedAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${tone.text}`}>
                        {entry.overallScore !== null ? `${entry.overallScore}/100` : '—'}
                      </td>
                      <td className={`px-4 py-3 font-medium ${tone.text}`}>
                        {entry.overallGradeLabel}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenHistoryReport(entry)}
                            className="text-sm font-semibold text-[#1F4D3A] hover:underline cursor-pointer"
                          >
                            Open report
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHistoryEntry(entry.id)}
                            aria-label={`Remove ${entry.hostname} from history`}
                            className="rounded p-1 text-[#56635C] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
