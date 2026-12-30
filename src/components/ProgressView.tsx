import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { AuditProgressStepId } from '../../shared/types';

export interface ProgressErrorState {
  title: string;
  message: string;
}

interface ProgressViewProps {
  targetUrl: string;
  activeStepId: AuditProgressStepId;
  detailText: string;
  percent: number;
  error: ProgressErrorState | null;
  onRetry: () => void;
  onBack: () => void;
}

const STEPS: { id: AuditProgressStepId; label: string; hint: string }[] = [
  {
    id: 'fetching',
    label: 'Fetching website pages',
    hint: 'Reading robots.txt, homepage, and up to 9 important internal pages.',
  },
  {
    id: 'seo',
    label: 'Checking SEO & technical setup',
    hint: 'Inspecting titles, descriptions, headings, links, sitemap, and schema.',
  },
  {
    id: 'speed',
    label: 'Checking mobile & desktop speed',
    hint: 'Measuring load performance and Core Web Vitals via Google PageSpeed.',
  },
  {
    id: 'content',
    label: 'Analysing content & AI-search readiness',
    hint: 'Reviewing your page text for clarity, keyword ideas, and FAQs.',
  },
  {
    id: 'report',
    label: 'Preparing your report',
    hint: 'Calculating weighted scores, Top 5 fixes, and your 30-day action plan.',
  },
];

export function ProgressView({
  targetUrl,
  activeStepId,
  detailText,
  percent,
  error,
  onRetry,
  onBack,
}: ProgressViewProps) {
  const activeIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.id === activeStepId)
  );

  return (
    <div className="mx-auto max-w-2xl px-5 py-16 md:py-24">
      {error ? (
        <div className="rounded-2xl border border-[#F0C8C8] bg-white p-8 shadow-sm">
          <div className="flex items-start gap-4">
            <AlertCircle
              className="mt-0.5 h-6 w-6 shrink-0 text-[#B91C1C]"
              aria-hidden="true"
            />
            <div>
              <h1 className="text-xl font-bold text-[#17241D]">{error.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-[#56635C]">
                {error.message}
              </p>
              <p className="mt-3 font-mono text-xs text-[#56635C] break-all">
                Requested URL: {targetUrl}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1F4D3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#16382A] transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D8CEBC] bg-white px-5 py-2.5 text-sm font-semibold text-[#17241D] hover:bg-[#F7F3EC] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Change URL
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2DACB] bg-white p-8 shadow-sm">
          <p className="text-xs font-semibold text-[#8A6A22]">Audit in progress</p>
          <h1 className="mt-1 text-2xl font-bold text-[#1F4D3A] break-all">
            Auditing {targetUrl.replace(/^https?:\/\//, '')}
          </h1>
          <p className="mt-2 text-sm text-[#56635C]">
            {detailText || 'Connecting securely to your website...'}
          </p>

          {/* Progress Bar */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs font-medium text-[#56635C]">
              <span>Live scan progress</span>
              <span className="font-mono tabular-nums text-[#1F4D3A]">
                {percent}%
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
              <div
                className="h-full rounded-full bg-[#1F4D3A]"
                style={{
                  width: `${Math.max(4, Math.min(100, percent))}%`,
                  transition: 'width 400ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />
            </div>
          </div>

          {/* Step Checklist */}
          <ol className="mt-8 space-y-5">
            {STEPS.map((step, idx) => {
              const isDone = idx < activeIdx;
              const isActive = idx === activeIdx;
              return (
                <li key={step.id} className="flex items-start gap-3.5">
                  <div className="mt-0.5 shrink-0">
                    {isDone ? (
                      <CheckCircle2
                        className="h-5 w-5 text-[#15803D]"
                        aria-hidden="true"
                      />
                    ) : isActive ? (
                      <Loader2
                        className="h-5 w-5 animate-spin text-[#1F4D3A]"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full border border-[#D8CEBC] font-mono text-[11px] text-[#56635C]"
                        aria-hidden="true"
                      >
                        {idx + 1}
                      </span>
                    )}
                  </div>
                  <div>
                    <p
                      className={`text-sm font-semibold ${
                        isDone
                          ? 'text-[#15803D]'
                          : isActive
                            ? 'text-[#1F4D3A]'
                            : 'text-[#8A948E]'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="mt-0.5 text-xs text-[#56635C]">{step.hint}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <p className="mt-8 text-xs text-[#56635C]">
            This usually takes 20–45 seconds because we check live pages, Google
            PageSpeed Insights, and content recommendations in real time.
          </p>
        </div>
      )}
    </div>
  );
}
