import type {
  ActionPlanWeek,
  AuditCheckItem,
  AuditSectionKey,
  CategoryScore,
  Priority,
  TopFix,
} from '../shared/types.ts';

const SECTION_META: {
  key: AuditSectionKey;
  label: string;
  weightPercent: number;
}[] = [
  { key: 'seo', label: 'SEO', weightPercent: 30 },
  { key: 'technical', label: 'Technical', weightPercent: 25 },
  { key: 'content', label: 'Content', weightPercent: 20 },
  { key: 'aiSearch', label: 'AI-Search Readiness', weightPercent: 15 },
  { key: 'keywords', label: 'Keyword Targeting', weightPercent: 10 },
];

const PRIORITY_WEIGHT: Record<Priority, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const EFFORT_BONUS: Record<string, number> = {
  'Quick win': 3,
  'Medium effort': 2,
  'Major fix': 1,
};

export function gradeLabelFromScore(
  score: number | null
): 'Strong' | 'Fair' | 'Needs Work' | 'Not checked' {
  if (score === null) return 'Not checked';
  if (score >= 80) return 'Strong';
  if (score >= 50) return 'Fair';
  return 'Needs Work';
}

export function calculateScores(checks: AuditCheckItem[]): {
  overallScore: number | null;
  overallGradeLabel: 'Strong' | 'Fair' | 'Needs Work' | 'Not checked';
  categoryScores: CategoryScore[];
  summaryCounts: {
    passed: number;
    warnings: number;
    failed: number;
    notChecked: number;
    totalChecked: number;
  };
  topFixes: TopFix[];
} {
  const categoryScores: CategoryScore[] = SECTION_META.map((meta) => {
    const sectionChecks = checks.filter((c) => c.section === meta.key);
    let earned = 0;
    let possible = 0;
    let passed = 0;
    let warnings = 0;
    let failed = 0;
    let notChecked = 0;

    for (const item of sectionChecks) {
      if (item.status === 'Not checked') {
        notChecked += 1;
        continue;
      }
      const w = PRIORITY_WEIGHT[item.priority];
      possible += w;
      if (item.status === 'Pass') {
        earned += w;
        passed += 1;
      } else if (item.status === 'Warning') {
        earned += w * 0.5;
        warnings += 1;
      } else {
        failed += 1;
      }
    }

    const score = possible > 0 ? Math.round((earned / possible) * 100) : null;
    return {
      key: meta.key,
      label: meta.label,
      weightPercent: meta.weightPercent,
      score,
      gradeLabel: gradeLabelFromScore(score),
      passed,
      warnings,
      failed,
      notChecked,
    };
  });

  // Overall score re-normalizes across categories that had at least one checked item
  let weightedSum = 0;
  let activeWeight = 0;
  for (const cat of categoryScores) {
    if (cat.score !== null) {
      weightedSum += cat.score * cat.weightPercent;
      activeWeight += cat.weightPercent;
    }
  }
  const overallScore =
    activeWeight > 0 ? Math.round(weightedSum / activeWeight) : null;

  const summaryCounts = categoryScores.reduce(
    (acc, cat) => ({
      passed: acc.passed + cat.passed,
      warnings: acc.warnings + cat.warnings,
      failed: acc.failed + cat.failed,
      notChecked: acc.notChecked + cat.notChecked,
      totalChecked:
        acc.totalChecked + cat.passed + cat.warnings + cat.failed,
    }),
    { passed: 0, warnings: 0, failed: 0, notChecked: 0, totalChecked: 0 }
  );

  // Rank failed and warning items by impact (Fail > Warning, High > Med > Low) and effort (Quick win first)
  const labelMap = new Map(SECTION_META.map((m) => [m.key, m.label]));
  const fixCandidates = checks
    .filter((c) => c.status === 'Fail' || c.status === 'Warning')
    .map((c) => {
      const statusWeight = c.status === 'Fail' ? 10 : 5;
      const priorityWeight = PRIORITY_WEIGHT[c.priority] * 4;
      const effortWeight = EFFORT_BONUS[c.effort] ?? 1;
      const sectionWeight =
        (SECTION_META.find((m) => m.key === c.section)?.weightPercent ?? 10) / 10;
      const impactScore = statusWeight + priorityWeight + effortWeight + sectionWeight;
      return { item: c, impactScore };
    })
    .sort((a, b) => b.impactScore - a.impactScore)
    .slice(0, 5);

  const topFixes: TopFix[] = fixCandidates.map((entry, idx) => ({
    rank: idx + 1,
    title: entry.item.title,
    sectionLabel: labelMap.get(entry.item.section) ?? entry.item.section,
    priority: entry.item.priority,
    effort: entry.item.effort,
    status: entry.item.status,
    impactScore: Math.round(entry.impactScore),
    howToFix: entry.item.howToFix,
    source: entry.item.source,
  }));

  return {
    overallScore,
    overallGradeLabel: gradeLabelFromScore(overallScore),
    categoryScores,
    summaryCounts,
    topFixes,
  };
}

export function buildFallbackThirtyDayPlan(
  checks: AuditCheckItem[]
): ActionPlanWeek[] {
  const highFails = checks.filter(
    (c) => (c.status === 'Fail' || c.status === 'Warning') && c.priority === 'High'
  );
  const mediumIssues = checks.filter(
    (c) => (c.status === 'Fail' || c.status === 'Warning') && c.priority === 'Medium'
  );
  const lowIssues = checks.filter(
    (c) => (c.status === 'Fail' || c.status === 'Warning') && c.priority === 'Low'
  );

  const label = (key: AuditSectionKey) =>
    SECTION_META.find((m) => m.key === key)?.label ?? key;

  return [
    {
      week: 1,
      title: 'Fix Urgent Roadblocks',
      focus: 'Resolve high-priority technical and search visibility issues first.',
      items:
        highFails.length > 0
          ? highFails.slice(0, 4).map((c) => ({
              task: `${c.title}: ${c.howToFix}`,
              priority: c.priority,
              effort: c.effort,
              area: label(c.section),
            }))
          : [
              {
                task: 'Double-check Google Search Console to confirm all main pages are indexed.',
                priority: 'High',
                effort: 'Quick win',
                area: 'Technical',
              },
            ],
    },
    {
      week: 2,
      title: 'Improve On-Page SEO',
      focus: 'Polish titles, descriptions, headings, and image alt text across key pages.',
      items:
        mediumIssues.length > 0
          ? mediumIssues.slice(0, 4).map((c) => ({
              task: `${c.title}: ${c.howToFix}`,
              priority: c.priority,
              effort: c.effort,
              area: label(c.section),
            }))
          : [
              {
                task: 'Update homepage and service page headlines to clearly mention your service and city.',
                priority: 'Medium',
                effort: 'Quick win',
                area: 'SEO',
              },
            ],
    },
    {
      week: 3,
      title: 'Strengthen Content & AI Answers',
      focus: 'Add helpful FAQs, clear trust signals, and direct answers for buyers.',
      items: [
        {
          task: 'Add the suggested FAQ section and copy the JSON-LD code onto your main page.',
          priority: 'Medium',
          effort: 'Quick win',
          area: 'AI-Search Readiness',
        },
        {
          task: 'Publish your first blog post or buyer guide answering a common customer question.',
          priority: 'Medium',
          effort: 'Medium effort',
          area: 'Content',
        },
        ...(lowIssues.slice(0, 2).map((c) => ({
          task: `${c.title}: ${c.howToFix}`,
          priority: c.priority,
          effort: c.effort,
          area: label(c.section),
        }))),
      ],
    },
    {
      week: 4,
      title: 'Measure & Re-Run Audit',
      focus: 'Verify fixes, review keyword ideas, and compare your new score.',
      items: [
        {
          task: 'Check your shortlisted keywords inside Google Keyword Planner to confirm demand.',
          priority: 'Low',
          effort: 'Quick win',
          area: 'Keyword Targeting',
        },
        {
          task: 'Re-run SiteScore on your website and compare your progress in Audit History.',
          priority: 'Low',
          effort: 'Quick win',
          area: 'SEO',
        },
      ],
    },
  ];
}
