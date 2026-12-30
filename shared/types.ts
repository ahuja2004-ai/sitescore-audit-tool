export type CheckStatus = 'Pass' | 'Warning' | 'Fail' | 'Not checked';
export type Priority = 'High' | 'Medium' | 'Low';
export type Effort = 'Quick win' | 'Medium effort' | 'Major fix';
export type DataSource = 'Measured' | 'AI suggestion';
export type AuditSectionKey = 'seo' | 'content' | 'keywords' | 'technical' | 'aiSearch';

export type KeywordType = 'primary' | 'secondary' | 'long-tail' | 'local' | 'question';
export type SearchIntent = 'Informational' | 'Commercial' | 'Transactional' | 'Navigational';

export interface AuditRequest {
  url: string;
  businessType?: string;
  targetLocation?: string;
  mainOffering?: string;
  competitorUrls?: string[];
}

export interface AuditCheckItem {
  id: string;
  section: AuditSectionKey;
  title: string;
  status: CheckStatus;
  priority: Priority;
  effort: Effort;
  source: DataSource;
  found: string;
  whyItMatters: string;
  howToFix: string;
  technicalTerm?: string;
}

export interface CategoryScore {
  key: AuditSectionKey;
  label: string;
  weightPercent: number;
  score: number | null; // null if all checks are 'Not checked'
  gradeLabel: 'Strong' | 'Fair' | 'Needs Work' | 'Not checked';
  passed: number;
  warnings: number;
  failed: number;
  notChecked: number;
}

export interface CoreWebVitals {
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  lcpMs: number | null;
  inpMs: number | null;
  inpSource: 'field' | 'unavailable';
  tbtMs: number | null; // lab fallback reference, never falsely labeled as INP
  cls: number | null;
  fcpMs: number | null;
  ttfbMs: number | null;
  dataSourceLabel: 'Field (CrUX) + Lab' | 'Lab only' | 'Not checked';
  statusMessage?: string;
}

export interface SpeedResult {
  mobile: CoreWebVitals;
  desktop: CoreWebVitals;
  error?: string;
}

export interface CrawledPageSummary {
  url: string;
  statusCode: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  h1Count: number;
  h1Text: string;
  headingCounts: Record<string, number>;
  wordCount: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  internalLinksCount: number;
  externalLinksCount: number;
  hasOpenGraph: boolean;
  canonicalUrl: string;
  noindex: boolean;
  hasViewport: boolean;
  schemaTypes: string[];
  questionHeadingsCount: number;
}

export interface RobotsAiCrawlerStatus {
  bot: string;
  owner: string;
  allowed: boolean | null; // null if robots.txt could not be fetched
  ruleFound: string;
}

export interface CompetitorSnapshot {
  url: string;
  reachable: boolean;
  error?: string;
  titleLength?: number;
  metaDescriptionLength?: number;
  wordCount?: number;
  h1Count?: number;
  https?: boolean;
  schemaTypes?: string[];
  imageAltPercent?: number | null;
}

export interface SeoSuggestions {
  currentTitle: string;
  suggestedTitle: string;
  currentMetaDescription: string;
  suggestedMetaDescription: string;
  reasoning: string;
}

export interface BlogIdea {
  title: string;
  targetKeyword: string;
  searchIntent: SearchIntent;
  shortOutline: string;
}

export interface ContentCalendarWeek {
  week: number;
  theme: string;
  tasks: {
    title: string;
    format: string;
    goal: string;
  }[];
}

export interface KeywordSuggestion {
  keyword: string;
  type: KeywordType;
  searchIntent: SearchIntent;
  suggestedPage: string;
  priority: Priority;
  volumeNote: string; // Always "Check in Google Keyword Planner" unless real keyword API connected
  source: DataSource;
}

export interface FaqSuggestion {
  question: string;
  answer: string;
}

export interface ActionPlanWeek {
  week: number;
  title: string;
  focus: string;
  items: {
    task: string;
    priority: Priority;
    effort: Effort;
    area: string;
  }[];
}

export interface TopFix {
  rank: number;
  title: string;
  sectionLabel: string;
  priority: Priority;
  effort: Effort;
  status: CheckStatus;
  impactScore: number;
  howToFix: string;
  source: DataSource;
}

export interface AuditReport {
  id: string;
  isSampleData?: boolean;
  auditedUrl: string;
  finalUrl: string;
  hostname: string;
  auditedAt: string;
  context: {
    businessType?: string;
    targetLocation?: string;
    mainOffering?: string;
    competitorUrls?: string[];
  };
  pagesCrawled: number;
  pagesDiscovered: number;
  crawlSummary: CrawledPageSummary[];
  sitemapFound: boolean;
  sitemapUrl: string | null;
  robotsFound: boolean;
  httpsEnabled: boolean;
  httpRedirectsToHttps: boolean | null;
  redirectHops: number;
  brokenLinksChecked: number;
  brokenLinks: { url: string; status: number | string }[];
  aiCrawlers: RobotsAiCrawlerStatus[];
  detectedSchemas: string[];
  jsDependencyWarning: boolean;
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
  executiveSummary: string;
  executiveSummarySource: DataSource;
  checks: AuditCheckItem[];
  seoSuggestions: SeoSuggestions | null;
  pageImprovements: { title: string; detail: string; expectedBenefit: string }[];
  blogIdeas: BlogIdea[];
  contentCalendar: ContentCalendarWeek[];
  keywords: KeywordSuggestion[];
  sampleFaqs: FaqSuggestion[];
  faqJsonLd: string;
  thirtyDayPlan: ActionPlanWeek[];
  speed: SpeedResult;
  competitors: CompetitorSnapshot[];
  notices: {
    level: 'info' | 'warning';
    title: string;
    message: string;
  }[];
  aiStatus: {
    available: boolean;
    error?: string;
  };
  keywordApiConnected: boolean;
}

export type AuditProgressStepId =
  | 'fetching'
  | 'seo'
  | 'speed'
  | 'content'
  | 'report';

export type AuditStreamEvent =
  | {
      type: 'progress';
      stepId: AuditProgressStepId;
      label: string;
      detail: string;
      percent: number;
    }
  | {
      type: 'complete';
      report: AuditReport;
    }
  | {
      type: 'error';
      code:
        | 'INVALID_URL'
        | 'BLOCKED_ADDRESS'
        | 'RATE_LIMITED'
        | 'UNREACHABLE'
        | 'SITE_BLOCKED'
        | 'TIMEOUT'
        | 'INTERNAL_ERROR';
      title: string;
      message: string;
    };

export interface AuditHistoryEntry {
  id: string;
  hostname: string;
  auditedUrl: string;
  auditedAt: string;
  overallScore: number | null;
  overallGradeLabel: 'Strong' | 'Fair' | 'Needs Work' | 'Not checked';
  categoryScores: Record<AuditSectionKey, number | null>;
  isSampleData?: boolean;
  report: AuditReport;
}
