import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';
import type { AuditReport, AuditStreamEvent } from './shared/types.ts';
import { runAiAnalysis } from './server/ai.ts';
import {
  buildMeasuredChecks,
  crawlWebsite,
  fetchCompetitorSnapshots,
} from './server/crawler.ts';
import { runPageSpeedAudit } from './server/pagespeed.ts';
import { fetchAndParseRobots } from './server/robots.ts';
import { buildFallbackThirtyDayPlan, calculateScores } from './server/scoring.ts';
import {
  assertPublicUrl,
  AuditSecurityError,
  checkRateLimit,
  normalizeInputUrl,
} from './server/security.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

const auditRequestSchema = z.object({
  url: z.string().min(1).max(2048),
  businessType: z.string().max(120).optional(),
  targetLocation: z.string().max(120).optional(),
  mainOffering: z.string().max(240).optional(),
  competitorUrls: z.array(z.string().max(500)).max(3).optional(),
});

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    pageSpeedKeyConfigured: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
  });
});

app.post('/api/audit', async (req, res) => {
  // Set NDJSON streaming headers so the UI displays real live progress steps
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const emit = (event: AuditStreamEvent) => {
    if (!res.writableEnded) {
      res.write(`${JSON.stringify(event)}\n`);
    }
  };

  try {
    const parsedBody = auditRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      emit({
        type: 'error',
        code: 'INVALID_URL',
        title: 'Please check your input',
        message: 'Enter a valid website URL and keep optional notes short.',
      });
      return res.end();
    }

    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      const mins = Math.ceil(rate.retryAfterSeconds / 60);
      emit({
        type: 'error',
        code: 'RATE_LIMITED',
        title: 'Audit limit reached',
        message: `You have run the maximum number of audits allowed this hour. Please wait about ${mins} minute${mins === 1 ? '' : 's'} and try again.`,
      });
      return res.end();
    }

    const input = parsedBody.data;
    const normalizedUrl = normalizeInputUrl(input.url);
    await assertPublicUrl(normalizedUrl);

    // Step 1: Fetch robots.txt and crawl homepage + up to 9 internal pages
    emit({
      type: 'progress',
      stepId: 'fetching',
      label: 'Fetching website pages',
      detail: `Reading robots.txt and loading ${normalizedUrl.hostname}...`,
      percent: 12,
    });

    const robots = await fetchAndParseRobots(normalizedUrl.origin);
    const crawl = await crawlWebsite(normalizedUrl.toString(), robots, (detail) => {
      emit({
        type: 'progress',
        stepId: 'fetching',
        label: 'Fetching website pages',
        detail,
        percent: 28,
      });
    });

    // Step 2: Check SEO & technical signals
    emit({
      type: 'progress',
      stepId: 'seo',
      label: 'Checking SEO & technical setup',
      detail: `Inspected ${crawl.pages.length} page${crawl.pages.length === 1 ? '' : 's'}, sitemap, schema, headings, links, and AI crawler rules.`,
      percent: 44,
    });

    // Step 3 & 4: Check speed, optional competitors, and AI content analysis in parallel for faster results
    emit({
      type: 'progress',
      stepId: 'speed',
      label: 'Checking speed & analysing content',
      detail: 'Running Google PageSpeed Insights and reviewing your real page text for keywords, blog ideas, and FAQs...',
      percent: 62,
    });

    const preliminaryChecks = buildMeasuredChecks(crawl, robots, {
      mobile: {
        performanceScore: null,
        seoScore: null,
        accessibilityScore: null,
        lcpMs: null,
        inpMs: null,
        inpSource: 'unavailable',
        tbtMs: null,
        cls: null,
        fcpMs: null,
        ttfbMs: null,
        dataSourceLabel: 'Not checked',
      },
      desktop: {
        performanceScore: null,
        seoScore: null,
        accessibilityScore: null,
        lcpMs: null,
        inpMs: null,
        inpSource: 'unavailable',
        tbtMs: null,
        cls: null,
        fcpMs: null,
        ttfbMs: null,
        dataSourceLabel: 'Not checked',
      },
    });
    const measuredIssuesSummary = preliminaryChecks
      .filter((c) => c.status === 'Fail' || c.status === 'Warning')
      .map((c) => `[${c.status}] ${c.title}: ${c.found}`);

    const competitorPromise = input.competitorUrls?.length
      ? fetchCompetitorSnapshots(input.competitorUrls)
      : Promise.resolve([]);

    const aiPromise = runAiAnalysis(
      crawl,
      {
        businessType: input.businessType?.trim() || undefined,
        targetLocation: input.targetLocation?.trim() || undefined,
        mainOffering: input.mainOffering?.trim() || undefined,
        competitorUrls: input.competitorUrls?.filter(Boolean) || undefined,
      },
      measuredIssuesSummary
    ).then((res) => {
      emit({
        type: 'progress',
        stepId: 'content',
        label: 'Analysing content & keywords',
        detail: res.available
          ? `Prepared ${res.keywords.length} keywords, ${res.blogIdeas.length} blog ideas, and ${res.sampleFaqs.length} FAQs.`
          : 'Content review finished with a notice.',
        percent: 84,
      });
      return res;
    });

    const [speed, competitors, aiPayload] = await Promise.all([
      runPageSpeedAudit(crawl.finalUrl),
      competitorPromise,
      aiPromise,
    ]);

    const measuredChecks = buildMeasuredChecks(crawl, robots, speed);

    // Step 5: Assemble scores & final report
    emit({
      type: 'progress',
      stepId: 'report',
      label: 'Preparing your audit report',
      detail: 'Calculating weighted scores, Top 5 fixes, and 30-day action plan...',
      percent: 94,
    });

    const allChecks = [
      ...measuredChecks,
      ...aiPayload.contentChecks,
      ...aiPayload.keywordChecks,
    ];

    const scoreSummary = calculateScores(allChecks);

    const notices: AuditReport['notices'] = [];
    if (speed.error) {
      notices.push({
        level: 'warning',
        title: 'Speed check notice',
        message: speed.error,
      });
    }
    if (!aiPayload.available && aiPayload.error) {
      notices.push({
        level: 'warning',
        title: 'AI analysis notice',
        message: aiPayload.error,
      });
    }
    if (crawl.jsDependencyWarning) {
      notices.push({
        level: 'info',
        title: 'JavaScript-heavy website detected',
        message:
          'We saw very little plain text in the raw HTML. Search engines and AI bots read JavaScript-heavy pages less reliably.',
      });
    }

    const report: AuditReport = {
      id: crypto.randomUUID(),
      isSampleData: false,
      auditedUrl: input.url.trim(),
      finalUrl: crawl.finalUrl,
      hostname: crawl.hostname,
      auditedAt: new Date().toISOString(),
      context: {
        businessType: input.businessType?.trim() || undefined,
        targetLocation: input.targetLocation?.trim() || undefined,
        mainOffering: input.mainOffering?.trim() || undefined,
        competitorUrls: input.competitorUrls?.filter(Boolean) || undefined,
      },
      pagesCrawled: crawl.pages.length,
      pagesDiscovered: crawl.pagesDiscovered,
      crawlSummary: crawl.pages.map((p) => p.summary),
      sitemapFound: crawl.sitemapFound,
      sitemapUrl: crawl.sitemapUrl,
      robotsFound: robots.found,
      httpsEnabled: crawl.httpsEnabled,
      httpRedirectsToHttps: crawl.httpRedirectsToHttps,
      redirectHops: crawl.redirectHops,
      brokenLinksChecked: crawl.brokenLinksChecked,
      brokenLinks: crawl.brokenLinks,
      aiCrawlers: robots.aiCrawlers,
      detectedSchemas: crawl.detectedSchemas,
      jsDependencyWarning: crawl.jsDependencyWarning,
      overallScore: scoreSummary.overallScore,
      overallGradeLabel: scoreSummary.overallGradeLabel,
      categoryScores: scoreSummary.categoryScores,
      summaryCounts: scoreSummary.summaryCounts,
      topFixes: scoreSummary.topFixes,
      executiveSummary: aiPayload.executiveSummary,
      executiveSummarySource: aiPayload.available ? 'AI suggestion' : 'Measured',
      checks: allChecks,
      seoSuggestions: aiPayload.seoSuggestions,
      pageImprovements: aiPayload.pageImprovements,
      blogIdeas: aiPayload.blogIdeas,
      contentCalendar: aiPayload.contentCalendar,
      keywords: aiPayload.keywords,
      sampleFaqs: aiPayload.sampleFaqs,
      faqJsonLd: aiPayload.faqJsonLd,
      thirtyDayPlan:
        aiPayload.thirtyDayPlan ?? buildFallbackThirtyDayPlan(allChecks),
      speed,
      competitors,
      notices,
      aiStatus: {
        available: aiPayload.available,
        error: aiPayload.error,
      },
      keywordApiConnected: false,
    };

    emit({ type: 'complete', report });
    return res.end();
  } catch (err: unknown) {
    if (err instanceof AuditSecurityError) {
      emit({
        type: 'error',
        code: err.code,
        title: err.title,
        message: err.message,
      });
    } else {
      console.error('Audit endpoint error:', err);
      emit({
        type: 'error',
        code: 'INTERNAL_ERROR',
        title: 'Something went wrong while running the audit',
        message:
          'We hit an unexpected issue while checking this website. Please try again in a moment.',
      });
    }
    return res.end();
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, __dirname.endsWith('dist') ? '.' : 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found' });
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Build output not found. Run npm run build first.');
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SiteScore server running at http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
