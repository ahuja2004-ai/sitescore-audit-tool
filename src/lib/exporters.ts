import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AuditReport } from '../../shared/types';

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  // Mitigate spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportAuditCsv(report: AuditReport): void {
  const lines: string[] = [];

  lines.push(
    [
      'Record Type',
      'Section / Keyword Type',
      'Title / Keyword',
      'Status / Intent',
      'Priority',
      'Effort / Suggested Page',
      'Data Source',
      'What Was Found / Volume Note',
      'Why It Matters',
      'How To Fix',
    ]
      .map(csvCell)
      .join(',')
  );

  for (const c of report.checks) {
    lines.push(
      [
        'Audit Issue',
        c.section,
        c.title,
        c.status,
        c.priority,
        c.effort,
        c.source,
        c.found,
        c.whyItMatters,
        c.howToFix,
      ]
        .map(csvCell)
        .join(',')
    );
  }

  for (const kw of report.keywords) {
    lines.push(
      [
        'Keyword Suggestion',
        kw.type,
        kw.keyword,
        kw.searchIntent,
        kw.priority,
        kw.suggestedPage,
        kw.source,
        kw.volumeNote,
        '',
        '',
      ]
        .map(csvCell)
        .join(',')
    );
  }

  const blob = new Blob([lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = report.hostname.replace(/[^a-z0-9.-]/gi, '_');
  a.href = url;
  a.download = `sitescore-audit-${slug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAuditPdf(
  report: AuditReport,
  tickedChecklistIds: Record<string, boolean>
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;

  const BRAND_GREEN: [number, number, number] = [31, 77, 58]; // #1F4D3A
  const BRAND_CREAM: [number, number, number] = [247, 243, 236]; // #F7F3EC
  const BRAND_GOLD: [number, number, number] = [200, 155, 60]; // #C89B3C
  const BRAND_INK: [number, number, number] = [23, 36, 29];
  const MUTED: [number, number, number] = [86, 99, 92];

  const scoreColor = (score: number | null): [number, number, number] => {
    if (score === null) return [107, 114, 128];
    if (score >= 80) return [21, 128, 61];
    if (score >= 50) return [180, 83, 9];
    return [185, 28, 28];
  };

  const addFooter = (pageNum: number) => {
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      `SiteScore Digital Marketing Audit  ·  ${report.hostname}${report.isSampleData ? '  ·  Sample data' : ''}`,
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${pageNum}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  };

  const addSectionHeader = (kicker: string, title: string, y: number): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...BRAND_GOLD);
    doc.text(kicker, margin, y);
    doc.setFontSize(16);
    doc.setTextColor(...BRAND_GREEN);
    doc.text(title, margin, y + 7);
    doc.setDrawColor(...BRAND_GOLD);
    doc.setLineWidth(0.5);
    doc.line(margin, y + 10, margin + 28, y + 10);
    return y + 16;
  };

  // ================= PAGE 1: BRANDED COVER =================
  doc.setFillColor(...BRAND_GREEN);
  doc.rect(0, 0, pageWidth, 120, 'F');

  doc.setFillColor(...BRAND_CREAM);
  doc.rect(0, 120, pageWidth, pageHeight - 120, 'F');

  // Subtle gold horizontal rule
  doc.setFillColor(...BRAND_GOLD);
  doc.rect(0, 118.5, pageWidth, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('SiteScore', margin, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(220, 232, 226);
  doc.text('Digital Marketing Audit Report', margin, 33);

  if (report.isSampleData) {
    doc.setFillColor(...BRAND_GOLD);
    doc.roundedRect(pageWidth - margin - 34, 20, 34, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...BRAND_INK);
    doc.text('SAMPLE DATA', pageWidth - margin - 17, 25.3, { align: 'center' });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(255, 255, 255);
  const hostLines = doc.splitTextToSize(report.hostname, pageWidth - margin * 2);
  doc.text(hostLines, margin, 68);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(220, 232, 226);
  const dateLabel = new Date(report.auditedAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  doc.text(`Audited on ${dateLabel}  ·  ${report.pagesCrawled} page${report.pagesCrawled === 1 ? '' : 's'} checked`, margin, 92);
  if (report.context.targetLocation || report.context.businessType) {
    doc.text(
      [report.context.businessType, report.context.targetLocation]
        .filter(Boolean)
        .join('  ·  '),
      margin,
      100
    );
  }

  // Overall Score Card on Cream bottom half
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 218, 203);
  doc.roundedRect(margin, 140, pageWidth - margin * 2, 52, 4, 4, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text('Overall Marketing Health Score', margin + 10, 154);

  const overallColor = scoreColor(report.overallScore);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(34);
  doc.setTextColor(...overallColor);
  doc.text(
    report.overallScore !== null ? `${report.overallScore}/100` : 'N/A',
    margin + 10,
    174
  );

  doc.setFontSize(12);
  doc.text(report.overallGradeLabel, margin + 10, 183);

  // Summary counts right side
  const rx = pageWidth / 2 + 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND_INK);
  doc.text(`Passed checks: ${report.summaryCounts.passed}`, rx, 156);
  doc.text(`Warnings: ${report.summaryCounts.warnings}`, rx, 166);
  doc.text(`Failed checks: ${report.summaryCounts.failed}`, rx, 176);
  doc.text(`Not checked: ${report.summaryCounts.notChecked}`, rx, 186);

  // Category scores quick strip
  autoTable(doc, {
    startY: 204,
    margin: { left: margin, right: margin },
    head: [['Category', 'Weight', 'Score', 'Rating', 'Pass / Warn / Fail']],
    body: report.categoryScores.map((c) => [
      c.label,
      `${c.weightPercent}%`,
      c.score !== null ? `${c.score}/100` : 'Not checked',
      c.gradeLabel,
      `${c.passed} / ${c.warnings} / ${c.failed}`,
    ]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: BRAND_INK },
    alternateRowStyles: { fillColor: [255, 255, 255] },
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(
    'Scoring: SEO 30% · Technical 25% · Content 20% · AI-Search Readiness 15% · Keyword Targeting 10%.',
    margin,
    pageHeight - 24
  );
  doc.text(
    'Note: Rankings, traffic, and AI citations are never guaranteed. All findings are labeled Measured or AI suggestion.',
    margin,
    pageHeight - 19
  );

  // ================= PAGE 2: EXECUTIVE SUMMARY & TOP 5 FIXES =================
  doc.addPage();
  let y = addSectionHeader('Overview', 'Executive Summary & Top 5 Fixes', 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND_INK);
  const summaryLines = doc.splitTextToSize(
    `(${report.executiveSummarySource}) ${report.executiveSummary}`,
    pageWidth - margin * 2
  );
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 5.2 + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...BRAND_GREEN);
  doc.text('Top 5 Fixes To Do First', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['#', 'Fix', 'Area', 'Priority', 'Effort', 'How to fix']],
    body: report.topFixes.map((f) => [
      String(f.rank),
      f.title,
      f.sectionLabel,
      f.priority,
      f.effort,
      f.howToFix,
    ]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: BRAND_INK },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 34 },
      2: { cellWidth: 24 },
      3: { cellWidth: 16 },
      4: { cellWidth: 20 },
    },
  });

  // Speed summary
  const afterFixesY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 60;
  if (afterFixesY < pageHeight - 60) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...BRAND_GREEN);
    doc.text('Speed & Core Web Vitals Snapshot', margin, afterFixesY + 12);

    const fmtSec = (ms: number | null) =>
      ms !== null ? `${(ms / 1000).toFixed(2)}s` : 'Not checked';
    const fmtMs = (ms: number | null) =>
      ms !== null ? `${ms} ms` : 'Not checked';

    autoTable(doc, {
      startY: afterFixesY + 16,
      margin: { left: margin, right: margin },
      head: [['Metric', 'Mobile', 'Desktop']],
      body: [
        [
          'Performance Score',
          report.speed.mobile.performanceScore !== null ? `${report.speed.mobile.performanceScore}/100` : 'Not checked',
          report.speed.desktop.performanceScore !== null ? `${report.speed.desktop.performanceScore}/100` : 'Not checked',
        ],
        ['LCP (Loading speed)', fmtSec(report.speed.mobile.lcpMs), fmtSec(report.speed.desktop.lcpMs)],
        [
          'INP (Responsiveness)',
          report.speed.mobile.inpMs !== null ? fmtMs(report.speed.mobile.inpMs) : 'Field data unavailable',
          report.speed.desktop.inpMs !== null ? fmtMs(report.speed.desktop.inpMs) : 'Field data unavailable',
        ],
        [
          'CLS (Visual stability)',
          report.speed.mobile.cls !== null ? String(report.speed.mobile.cls) : 'Not checked',
          report.speed.desktop.cls !== null ? String(report.speed.desktop.cls) : 'Not checked',
        ],
      ],
      headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: BRAND_INK },
    });
  }

  // ================= PAGE 3: SECTION 1 — SEO AUDIT =================
  doc.addPage();
  y = addSectionHeader('Section 1', 'SEO Audit (Measured Checks & Suggestions)', 20);

  if (report.seoSuggestions) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...BRAND_GREEN);
    doc.text('Suggested Title Tag (AI suggestion)', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...BRAND_INK);
    const titleLines = doc.splitTextToSize(
      `${report.seoSuggestions.suggestedTitle} (${report.seoSuggestions.suggestedTitle.length} chars)`,
      pageWidth - margin * 2
    );
    doc.text(titleLines, margin, y);
    y += titleLines.length * 4.5 + 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...BRAND_GREEN);
    doc.text('Suggested Meta Description (AI suggestion)', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...BRAND_INK);
    const descLines = doc.splitTextToSize(
      `${report.seoSuggestions.suggestedMetaDescription} (${report.seoSuggestions.suggestedMetaDescription.length} chars)`,
      pageWidth - margin * 2
    );
    doc.text(descLines, margin, y);
    y += descLines.length * 4.5 + 6;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Check', 'Status', 'Source', 'What was found', 'How to fix']],
    body: report.checks
      .filter((c) => c.section === 'seo')
      .map((c) => [c.title, c.status, c.source, c.found, c.howToFix]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
    columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 16 }, 2: { cellWidth: 18 } },
  });

  // ================= PAGE 4: SECTION 2 — CONTENT =================
  doc.addPage();
  y = addSectionHeader('Section 2', 'Content Recommendations & 4-Week Calendar', 20);

  if (report.pageImprovements.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['5 Page Improvements (AI suggestion)', 'Details', 'Expected benefit']],
      body: report.pageImprovements.map((p) => [p.title, p.detail, p.expectedBenefit]),
      headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 40) + 8;
  }

  if (report.blogIdeas.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['10 Blog Ideas (AI suggestion)', 'Target Keyword', 'Intent', 'Outline']],
      body: report.blogIdeas.map((b) => [b.title, b.targetKeyword, b.searchIntent, b.shortOutline]),
      headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 60) + 8;
  }

  if (report.contentCalendar.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Week', 'Theme', 'Planned Content Tasks']],
      body: report.contentCalendar.map((w) => [
        `Week ${w.week}`,
        w.theme,
        w.tasks.map((t) => `• ${t.title} (${t.format})`).join('\n'),
      ]),
      headStyles: { fillColor: BRAND_GOLD, textColor: BRAND_INK, fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
    });
  }

  // ================= PAGE 5: SECTION 3 — KEYWORDS =================
  doc.addPage();
  y = addSectionHeader('Section 3', 'Keyword Suggestions (AI suggestions)', 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(
    'Search volume is not invented. Check shortlisted keywords inside Google Keyword Planner.',
    margin,
    y
  );
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    head: [['Keyword', 'Type', 'Intent', 'Suggested Page', 'Priority', 'Volume']],
    body: report.keywords.map((k) => [
      k.keyword,
      k.type,
      k.searchIntent,
      k.suggestedPage,
      k.priority,
      k.volumeNote,
    ]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
  });

  // ================= PAGE 6: SECTION 4 — TECHNICAL CHECKLIST =================
  doc.addPage();
  y = addSectionHeader('Section 4', 'Technical SEO Checklist', 20);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Done', 'Check', 'Status', 'Priority', 'Finding', 'How to fix']],
    body: report.checks
      .filter((c) => c.section === 'technical')
      .map((c) => [
        tickedChecklistIds[c.id] ? 'Yes' : 'No',
        c.title,
        c.status,
        c.priority,
        c.found,
        c.howToFix,
      ]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 7.3, textColor: BRAND_INK },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 32 },
      2: { cellWidth: 18 },
      3: { cellWidth: 15 },
    },
  });

  // ================= PAGE 7: SECTION 5 — AI-SEARCH & FAQS =================
  doc.addPage();
  y = addSectionHeader('Section 5', 'AI-Search Optimisation & Ready FAQs', 20);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['AI-Search Check', 'Status', 'What was found', 'How to improve']],
    body: report.checks
      .filter((c) => c.section === 'aiSearch')
      .map((c) => [c.title, c.status, c.found, c.howToFix]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
  });

  let nextY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 60) + 8;
  if (report.sampleFaqs.length > 0) {
    autoTable(doc, {
      startY: nextY,
      margin: { left: margin, right: margin },
      head: [['Sample FAQ (AI suggestion)', 'Suggested Answer']],
      body: report.sampleFaqs.map((f) => [f.question, f.answer]),
      headStyles: { fillColor: BRAND_GOLD, textColor: BRAND_INK, fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: BRAND_INK },
    });
  }

  // ================= PAGE 8: 30-DAY ACTION PLAN =================
  doc.addPage();
  y = addSectionHeader('Roadmap', '30-Day Marketing Action Plan', 20);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Week', 'Focus Area', 'Priority Actions']],
    body: report.thirtyDayPlan.map((w) => [
      `Week ${w.week}: ${w.title}`,
      w.focus,
      w.items.map((it) => `• [${it.priority} · ${it.effort}] ${it.task}`).join('\n'),
    ]),
    headStyles: { fillColor: BRAND_GREEN, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: BRAND_INK },
    columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 42 } },
  });

  // Add footers to all content pages (skip cover page 1)
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    addFooter(p);
  }

  const slug = report.hostname.replace(/[^a-z0-9.-]/gi, '_');
  doc.save(`sitescore-report-${slug}.pdf`);
}
