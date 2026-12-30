import React, { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  MinusCircle,
  X,
  XCircle,
} from 'lucide-react';
import type { CheckStatus, DataSource } from '../../shared/types';
import { TERM_GLOSSARY } from '../lib/glossary';

export function getScoreTone(score: number | null) {
  if (score === null) {
    return {
      text: 'text-[#56635C]',
      stroke: '#9CA3AF',
      bgBar: 'bg-[#9CA3AF]',
      label: 'Not checked' as const,
    };
  }
  if (score >= 80) {
    return {
      text: 'text-[#15803D]',
      stroke: '#15803D',
      bgBar: 'bg-[#15803D]',
      label: 'Strong' as const,
    };
  }
  if (score >= 50) {
    return {
      text: 'text-[#B45309]',
      stroke: '#B45309',
      bgBar: 'bg-[#B45309]',
      label: 'Fair' as const,
    };
  }
  return {
    text: 'text-[#B91C1C]',
    stroke: '#B91C1C',
    bgBar: 'bg-[#B91C1C]',
    label: 'Needs Work' as const,
  };
}

export function StatusText({ status }: { status: CheckStatus }) {
  if (status === 'Pass') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        Pass
      </span>
    );
  }
  if (status === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309] whitespace-nowrap shrink-0">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        Warning
      </span>
    );
  }
  if (status === 'Fail') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B91C1C] whitespace-nowrap shrink-0">
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        Fail
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#56635C] whitespace-nowrap shrink-0">
      <MinusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      Not checked
    </span>
  );
}

export function SourceLabel({ source }: { source: DataSource }) {
  return (
    <span
      className={`text-xs font-medium whitespace-nowrap ${
        source === 'Measured' ? 'text-[#1F4D3A]' : 'text-[#8A6A22]'
      }`}
    >
      {source}
    </span>
  );
}

export function TermTooltip({
  term,
  label,
}: {
  term: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const explanation = TERM_GLOSSARY[term];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  if (!explanation) return <span>{label ?? term}</span>;

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center gap-1 align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {label ? <span>{label}</span> : null}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`What does ${term} mean?`}
        aria-expanded={open}
        className="inline-flex h-5 w-5 items-center justify-center rounded text-[#56635C] hover:text-[#1F4D3A] transition-colors cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-lg bg-[#17241D] p-3 text-left text-xs font-normal leading-relaxed text-[#F7F3EC] shadow-lg"
        >
          <strong className="block font-semibold text-[#C89B3C] mb-1">
            {term}
          </strong>
          {explanation}
        </span>
      )}
    </span>
  );
}

export function ScoreGauge({
  score,
  label,
}: {
  score: number | null;
  label: string;
}) {
  const tone = getScoreTone(score);
  const size = 196;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={
            score !== null
              ? `Overall score ${score} out of 100, rated ${label}`
              : 'Overall score not checked'
          }
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EAE3D5"
            strokeWidth={strokeWidth}
          />
          {score !== null && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={tone.stroke}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className={`text-5xl font-bold tracking-tight tabular-nums ${tone.text}`}>
            {score !== null ? score : '—'}
          </span>
          <span className="mt-1 text-xs font-medium text-[#56635C]">
            out of 100
          </span>
          <span className={`mt-1.5 text-sm font-semibold ${tone.text}`}>
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ScoreMethodologyModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scoring-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white p-6 md:p-8 shadow-xl border border-[#E2DACB]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="scoring-modal-title"
            className="text-xl font-bold text-[#1F4D3A]"
          >
            How is your score calculated?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="rounded-lg p-1.5 text-[#56635C] hover:bg-[#F7F3EC] hover:text-[#17241D] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#56635C]">
          Each audit area earns a score from 0 to 100 based on the checks that
          could actually be completed. Checks marked{' '}
          <strong className="text-[#17241D]">Not checked</strong> are left out
          so your score is never unfairly punished when an external service is
          unavailable.
        </p>

        <div className="mt-5 border-t border-[#E2DACB] pt-4">
          <h3 className="text-sm font-semibold text-[#17241D]">
            Area weights in the overall score
          </h3>
          <dl className="mt-3 space-y-2 text-sm">
            {[
              ['SEO Audit', '30%'],
              ['Technical SEO & Speed', '25%'],
              ['Content Quality', '20%'],
              ['AI-Search Readiness', '15%'],
              ['Keyword Targeting', '10%'],
            ].map(([name, wt]) => (
              <div
                key={name}
                className="flex items-center justify-between border-b border-[#F2ECE1] pb-1.5"
              >
                <dt className="text-[#17241D]">{name}</dt>
                <dd className="font-mono font-medium tabular-nums text-[#1F4D3A]">
                  {wt}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-5 space-y-2 text-sm text-[#56635C]">
          <p>
            <strong className="text-[#17241D]">Points per check:</strong> Pass =
            full points, Warning = half points, Fail = zero points.
          </p>
          <p>
            <strong className="text-[#17241D]">Priority multiplier:</strong>{' '}
            High-priority checks count 3×, Medium count 2×, and Low count 1×.
          </p>
          <p>
            <strong className="text-[#17241D]">Colour labels:</strong>{' '}
            <span className="text-[#B91C1C] font-medium">0–49 Needs Work</span>{' '}
            · <span className="text-[#B45309] font-medium">50–79 Fair</span> ·{' '}
            <span className="text-[#15803D] font-medium">80–100 Strong</span>.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#1F4D3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#16382A] transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
