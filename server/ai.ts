import { GoogleGenAI } from '@google/genai';
import type {
  ActionPlanWeek,
  AuditCheckItem,
  BlogIdea,
  ContentCalendarWeek,
  FaqSuggestion,
  KeywordSuggestion,
  SeoSuggestions,
} from '../shared/types.ts';
import type { SiteCrawlResult } from './crawler.ts';

export interface AiAuditPayload {
  available: boolean;
  error?: string;
  executiveSummary: string;
  seoSuggestions: SeoSuggestions | null;
  contentChecks: AuditCheckItem[];
  keywordChecks: AuditCheckItem[];
  pageImprovements: { title: string; detail: string; expectedBenefit: string }[];
  blogIdeas: BlogIdea[];
  contentCalendar: ContentCalendarWeek[];
  keywords: KeywordSuggestion[];
  sampleFaqs: FaqSuggestion[];
  faqJsonLd: string;
  thirtyDayPlan: ActionPlanWeek[] | null;
}

function buildFaqJsonLd(faqs: FaqSuggestion[]): string {
  if (!faqs.length) return '';
  const obj = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
  return JSON.stringify(obj, null, 2);
}

const AI_AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: { type: 'string' },
    suggestedTitle: { type: 'string' },
    suggestedMetaDescription: { type: 'string' },
    seoSuggestionReasoning: { type: 'string' },
    contentAssessments: {
      type: 'object',
      properties: {
        clarity: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
        readability: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
        missingInfo: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
        trustSignals: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
        callsToAction: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
        keywordTargeting: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
        localKeywordRelevance: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['Pass', 'Warning', 'Fail'] },
            found: { type: 'string' },
            howToFix: { type: 'string' },
          },
          required: ['status', 'found', 'howToFix'],
        },
      },
      required: [
        'clarity',
        'readability',
        'missingInfo',
        'trustSignals',
        'callsToAction',
        'keywordTargeting',
        'localKeywordRelevance',
      ],
    },
    pageImprovements: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          detail: { type: 'string' },
          expectedBenefit: { type: 'string' },
        },
        required: ['title', 'detail', 'expectedBenefit'],
      },
    },
    blogIdeas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          targetKeyword: { type: 'string' },
          searchIntent: {
            type: 'string',
            enum: ['Informational', 'Commercial', 'Transactional', 'Navigational'],
          },
          shortOutline: { type: 'string' },
        },
        required: ['title', 'targetKeyword', 'searchIntent', 'shortOutline'],
      },
    },
    contentCalendar: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          week: { type: 'integer' },
          theme: { type: 'string' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                format: { type: 'string' },
                goal: { type: 'string' },
              },
              required: ['title', 'format', 'goal'],
            },
          },
        },
        required: ['week', 'theme', 'tasks'],
      },
    },
    keywords: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          keyword: { type: 'string' },
          type: {
            type: 'string',
            enum: ['primary', 'secondary', 'long-tail', 'local', 'question'],
          },
          searchIntent: {
            type: 'string',
            enum: ['Informational', 'Commercial', 'Transactional', 'Navigational'],
          },
          suggestedPage: { type: 'string' },
          priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
        },
        required: ['keyword', 'type', 'searchIntent', 'suggestedPage', 'priority'],
      },
    },
    sampleFaqs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          answer: { type: 'string' },
        },
        required: ['question', 'answer'],
      },
    },
    thirtyDayPlan: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          week: { type: 'integer' },
          title: { type: 'string' },
          focus: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                task: { type: 'string' },
                priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                effort: {
                  type: 'string',
                  enum: ['Quick win', 'Medium effort', 'Major fix'],
                },
                area: { type: 'string' },
              },
              required: ['task', 'priority', 'effort', 'area'],
            },
          },
        },
        required: ['week', 'title', 'focus', 'items'],
      },
    },
  },
  required: [
    'executiveSummary',
    'suggestedTitle',
    'suggestedMetaDescription',
    'seoSuggestionReasoning',
    'contentAssessments',
    'pageImprovements',
    'blogIdeas',
    'contentCalendar',
    'keywords',
    'sampleFaqs',
    'thirtyDayPlan',
  ],
};

export async function runAiAnalysis(
  crawl: SiteCrawlResult,
  context: {
    businessType?: string;
    targetLocation?: string;
    mainOffering?: string;
    competitorUrls?: string[];
  },
  measuredIssuesSummary: string[]
): Promise<AiAuditPayload> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      available: false,
      error:
        'GEMINI_API_KEY is not configured on the server yet. All measured crawl and speed checks are still shown below.',
      executiveSummary:
        'We completed the live technical and on-page scan of your website. Add your Gemini API key in Settings > Secrets to generate AI content, keyword, and FAQ recommendations based on your page text.',
      seoSuggestions: null,
      contentChecks: [],
      keywordChecks: [],
      pageImprovements: [],
      blogIdeas: [],
      contentCalendar: [],
      keywords: [],
      sampleFaqs: [],
      faqJsonLd: '',
      thirtyDayPlan: null,
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const home = crawl.pages[0];
  const pagesDigest = crawl.pages
    .slice(0, 6)
    .map(
      (p, idx) =>
        `--- Page ${idx + 1}: ${p.summary.url} ---\nTitle: ${p.summary.title}\nMeta Description: ${p.summary.metaDescription}\nHeadings: ${p.headingsOutline.slice(0, 12).join(' | ')}\nWord Count: ${p.summary.wordCount}\nText Excerpt: ${p.visibleText.slice(0, 1400)}`
    )
    .join('\n\n');

  const prompt = `Analyze this real website strictly based on the extracted text below. Do NOT invent traffic numbers, search volumes, fake customer reviews, or promise Google rankings or AI citations.

Website: ${crawl.finalUrl}
Domain: ${crawl.hostname}
Pages crawled: ${crawl.pages.length}
Business context from owner:
- Business type: ${context.businessType || 'Not specified'}
- Target location: ${context.targetLocation || 'Not specified (infer gently only if visible on page)'}
- Main product or service: ${context.mainOffering || 'Not specified'}
- Competitor URLs: ${context.competitorUrls?.length ? context.competitorUrls.join(', ') : 'None provided'}

Key measured issues already found:
${measuredIssuesSummary.slice(0, 12).map((i) => `- ${i}`).join('\n')}

Extracted website content:
${pagesDigest}

Please return JSON matching the schema with:
1. executiveSummary: 2-3 simple plain-English sentences for a non-technical small business owner.
2. suggestedTitle: improved homepage title tag (aim 50-60 characters).
3. suggestedMetaDescription: improved homepage meta description (aim 140-160 characters).
4. seoSuggestionReasoning: 1-2 short plain sentences explaining why the new title and description are stronger.
5. contentAssessments: honest Pass / Warning / Fail evaluations for clarity, readability, missingInfo, trustSignals, callsToAction, keywordTargeting, and localKeywordRelevance. Base EVERY finding strictly on what is present or missing in the extracted text.
6. pageImprovements: EXACTLY 5 concrete, specific improvements tailored to this website.
7. blogIdeas: EXACTLY 10 blog ideas with title, targetKeyword, searchIntent, and shortOutline.
8. contentCalendar: EXACTLY 4 weeks (week 1 to 4), each with a theme and 2-3 realistic weekly tasks.
9. keywords: BETWEEN 22 and 28 relevant keywords mixing primary, secondary, long-tail, local, and question types. Do NOT include search volume numbers.
10. sampleFaqs: EXACTLY 5 helpful FAQs grounded in what this business actually offers (keep answers accurate and honest; do not fabricate prices or guarantees that are not in the text — phrase thoughtfully where the owner should fill in specifics like "[confirm your exact rate]").
11. thirtyDayPlan: EXACTLY 4 weeks combining urgent measured fixes with the content improvements.`;

  const systemInstruction =
    'You are SiteScore, a helpful digital marketing advisor writing in simple, friendly English for small business owners with no technical background (especially in India). Never promise guaranteed rankings, traffic, or AI citations. Never invent facts, prices, search volumes, or testimonials not present on the site. Be practical, honest, and concise.';

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: AI_AUDIT_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('The AI service returned an empty response.');
    }

    const parsed = JSON.parse(rawText) as {
      executiveSummary: string;
      suggestedTitle: string;
      suggestedMetaDescription: string;
      seoSuggestionReasoning: string;
      contentAssessments: Record<
        string,
        { status: 'Pass' | 'Warning' | 'Fail'; found: string; howToFix: string }
      >;
      pageImprovements: { title: string; detail: string; expectedBenefit: string }[];
      blogIdeas: BlogIdea[];
      contentCalendar: ContentCalendarWeek[];
      keywords: Array<{
        keyword: string;
        type: KeywordSuggestion['type'];
        searchIntent: KeywordSuggestion['searchIntent'];
        suggestedPage: string;
        priority: KeywordSuggestion['priority'];
      }>;
      sampleFaqs: FaqSuggestion[];
      thirtyDayPlan: ActionPlanWeek[];
    };

    const ca = parsed.contentAssessments;
    const contentChecks: AuditCheckItem[] = [
      {
        id: 'content-clarity',
        section: 'content',
        title: 'Message clarity',
        status: ca.clarity.status,
        priority: 'High',
        effort: 'Quick win',
        source: 'AI suggestion',
        found: ca.clarity.found,
        whyItMatters:
          'Visitors decide in seconds whether your business solves their problem.',
        howToFix: ca.clarity.howToFix,
      },
      {
        id: 'content-readability',
        section: 'content',
        title: 'Readability & plain English',
        status: ca.readability.status,
        priority: 'Medium',
        effort: 'Quick win',
        source: 'AI suggestion',
        found: `${ca.readability.found} (Average measured sentence length: ${home.avgSentenceLength || 'N/A'} words.)`,
        whyItMatters:
          'Short sentences and simple words are much easier to read on mobile phones.',
        howToFix: ca.readability.howToFix,
      },
      {
        id: 'content-missing-info',
        section: 'content',
        title: 'Key buyer information',
        status: ca.missingInfo.status,
        priority: 'High',
        effort: 'Medium effort',
        source: 'AI suggestion',
        found: ca.missingInfo.found,
        whyItMatters:
          'Customers often leave when they cannot quickly find what you offer, where you serve, or how to order.',
        howToFix: ca.missingInfo.howToFix,
      },
      {
        id: 'content-trust',
        section: 'content',
        title: 'Trust signals',
        status: ca.trustSignals.status,
        priority: 'High',
        effort: 'Medium effort',
        source: 'AI suggestion',
        found: ca.trustSignals.found,
        whyItMatters:
          'Reviews, real photos, certifications, and team stories give new buyers confidence to contact you.',
        howToFix: ca.trustSignals.howToFix,
      },
      {
        id: 'content-cta',
        section: 'content',
        title: 'Calls to action (CTA)',
        status: ca.callsToAction.status,
        priority: 'High',
        effort: 'Quick win',
        source: 'AI suggestion',
        found: ca.callsToAction.found,
        whyItMatters:
          'Clear buttons like "Call Now", "WhatsApp Us", or "Book Free Consultation" turn visitors into real enquiries.',
        howToFix: ca.callsToAction.howToFix,
        technicalTerm: 'CTA',
      },
    ];

    const keywordChecks: AuditCheckItem[] = [
      {
        id: 'kw-targeting',
        section: 'keywords',
        title: 'Core keyword alignment on page',
        status: ca.keywordTargeting.status,
        priority: 'High',
        effort: 'Quick win',
        source: 'AI suggestion',
        found: ca.keywordTargeting.found,
        whyItMatters:
          'Using the everyday words customers actually search helps Google match your site to their needs.',
        howToFix: ca.keywordTargeting.howToFix,
      },
      {
        id: 'kw-local',
        section: 'keywords',
        title: 'Location & long-tail coverage',
        status: ca.localKeywordRelevance.status,
        priority: 'Medium',
        effort: 'Medium effort',
        source: 'AI suggestion',
        found: ca.localKeywordRelevance.found,
        whyItMatters:
          'Mentioning specific services and cities helps nearby customers looking to buy find you first.',
        howToFix: ca.localKeywordRelevance.howToFix,
        technicalTerm: 'Long-tail Keyword',
      },
    ];

    const sampleFaqs = (parsed.sampleFaqs ?? []).slice(0, 5);
    const keywords: KeywordSuggestion[] = (parsed.keywords ?? [])
      .slice(0, 30)
      .map((k) => ({
        keyword: k.keyword,
        type: k.type,
        searchIntent: k.searchIntent,
        suggestedPage: k.suggestedPage,
        priority: k.priority,
        volumeNote: 'Check in Google Keyword Planner',
        source: 'AI suggestion',
      }));

    return {
      available: true,
      executiveSummary: parsed.executiveSummary,
      seoSuggestions: {
        currentTitle: home.summary.title || '(No title tag found)',
        suggestedTitle: parsed.suggestedTitle,
        currentMetaDescription:
          home.summary.metaDescription || '(No meta description found)',
        suggestedMetaDescription: parsed.suggestedMetaDescription,
        reasoning: parsed.seoSuggestionReasoning,
      },
      contentChecks,
      keywordChecks,
      pageImprovements: (parsed.pageImprovements ?? []).slice(0, 5),
      blogIdeas: (parsed.blogIdeas ?? []).slice(0, 10),
      contentCalendar: (parsed.contentCalendar ?? []).slice(0, 4),
      keywords,
      sampleFaqs,
      faqJsonLd: buildFaqJsonLd(sampleFaqs),
      thirtyDayPlan:
        parsed.thirtyDayPlan?.length === 4 ? parsed.thirtyDayPlan : null,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unexpected AI analysis error.';
    return {
      available: false,
      error: `AI content analysis could not finish (${message}). All measured checks and scores are still shown below.`,
      executiveSummary:
        'We completed the live technical and on-page scan of your website. The AI content suggestion step encountered an issue, so please review the measured findings below and try running the audit again shortly.',
      seoSuggestions: null,
      contentChecks: [],
      keywordChecks: [],
      pageImprovements: [],
      blogIdeas: [],
      contentCalendar: [],
      keywords: [],
      sampleFaqs: [],
      faqJsonLd: '',
      thirtyDayPlan: null,
    };
  }
}
