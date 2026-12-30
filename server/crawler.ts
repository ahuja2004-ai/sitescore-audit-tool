import * as cheerio from 'cheerio';
import type {
  AuditCheckItem,
  CompetitorSnapshot,
  CrawledPageSummary,
  SpeedResult,
} from '../shared/types.ts';
import type { RobotsParseResult } from './robots.ts';
import { AuditSecurityError, safeFetch } from './security.ts';

export interface CrawledPageData {
  summary: CrawledPageSummary;
  visibleText: string;
  firstParagraphText: string;
  h1Texts: string[];
  headingsOutline: string[];
  hasFaqSection: boolean;
  hasContactInfo: boolean;
  hasWhatsApp: boolean;
  hasAuthorSignal: boolean;
  hasDateSignal: boolean;
  hasOutboundCitations: boolean;
  ogMissing: string[];
  urlIssues: string[];
  imagesMissingAltSamples: string[];
  internalLinkUrls: string[];
  metaRobotsContent: string;
  isJsShell: boolean;
  avgSentenceLength: number;
  redirectHops: number;
}

export interface SiteCrawlResult {
  finalUrl: string;
  origin: string;
  hostname: string;
  httpsEnabled: boolean;
  httpRedirectsToHttps: boolean | null;
  redirectHops: number;
  sitemapFound: boolean;
  sitemapUrl: string | null;
  pagesDiscovered: number;
  pages: CrawledPageData[];
  brokenLinksChecked: number;
  brokenLinks: { url: string; status: number | string }[];
  detectedSchemas: string[];
  jsDependencyWarning: boolean;
}

const PRIORITY_PATH_HINTS = [
  'about',
  'service',
  'product',
  'shop',
  'menu',
  'pricing',
  'price',
  'package',
  'contact',
  'faq',
  'blog',
  'guide',
  'portfolio',
  'work',
  'case',
  'testimonial',
  'review',
  'team',
];

const QUESTION_REGEX =
  /^(who|what|why|how|when|where|which|can|do|does|is|are|will|should)\b|\?/i;

function extractJsonLdTypes($: cheerio.CheerioAPI): string[] {
  const found = new Set<string>();
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(walk);
          return;
        }
        const rec = node as Record<string, unknown>;
        const t = rec['@type'];
        if (typeof t === 'string') found.add(t);
        else if (Array.isArray(t)) {
          t.forEach((item) => {
            if (typeof item === 'string') found.add(item);
          });
        }
        if (Array.isArray(rec['@graph'])) {
          walk(rec['@graph']);
        }
      };
      walk(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks during type listing
    }
  });
  return Array.from(found);
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function analyzeUrlIssues(urlStr: string): string[] {
  const issues: string[] = [];
  try {
    const u = new URL(urlStr);
    if (urlStr.length > 90) issues.push('URL is longer than 90 characters');
    if (u.search && u.search.length > 1)
      issues.push('Contains query parameters (?...)');
    if (u.pathname.includes('_'))
      issues.push('Uses underscores instead of hyphens');
    if (/[A-Z]/.test(u.pathname)) issues.push('Contains uppercase letters');
    const depth = u.pathname.split('/').filter(Boolean).length;
    if (depth > 3) issues.push(`Deep folder structure (${depth} levels)`);
  } catch {
    // ignore
  }
  return issues;
}

function parsePageHtml(
  pageUrl: string,
  statusCode: number,
  html: string,
  redirectHops: number
): CrawledPageData {
  const $ = cheerio.load(html);
  const origin = new URL(pageUrl).origin;

  const title = cleanText($('title').first().text());
  const metaDescription = cleanText(
    $('meta[name="description"]').attr('content') ?? ''
  );
  const metaRobotsContent = cleanText(
    $('meta[name="robots"]').attr('content') ?? ''
  ).toLowerCase();
  const noindex = metaRobotsContent.includes('noindex');
  const canonicalUrl = cleanText($('link[rel="canonical"]').attr('href') ?? '');
  const hasViewport = Boolean($('meta[name="viewport"]').attr('content'));

  const ogRequired = ['og:title', 'og:description', 'og:image'];
  const ogMissing = ogRequired.filter(
    (prop) => !cleanText($(`meta[property="${prop}"]`).attr('content') ?? '')
  );
  const hasOpenGraph = ogMissing.length === 0;

  const schemaTypes = extractJsonLdTypes($);

  const headingCounts: Record<string, number> = {
    h1: $('h1').length,
    h2: $('h2').length,
    h3: $('h3').length,
    h4: $('h4').length,
    h5: $('h5').length,
    h6: $('h6').length,
  };

  const h1Texts: string[] = [];
  $('h1').each((_, el) => {
    const t = cleanText($(el).text());
    if (t) h1Texts.push(t);
  });

  const headingsOutline: string[] = [];
  let questionHeadingsCount = 0;
  $('h1, h2, h3').each((_, el) => {
    const t = cleanText($(el).text());
    if (!t) return;
    if (QUESTION_REGEX.test(t)) questionHeadingsCount += 1;
    if (headingsOutline.length < 25) {
      headingsOutline.push(`${el.tagName.toUpperCase()}: ${t.slice(0, 100)}`);
    }
  });

  // Images & alt text
  let imagesTotal = 0;
  let imagesMissingAlt = 0;
  const imagesMissingAltSamples: string[] = [];
  $('img').each((_, el) => {
    imagesTotal += 1;
    const alt = $(el).attr('alt');
    const src = $(el).attr('src') ?? '';
    if (alt === undefined || alt.trim() === '') {
      imagesMissingAlt += 1;
      if (imagesMissingAltSamples.length < 5 && src) {
        imagesMissingAltSamples.push(src.slice(0, 120));
      }
    }
  });

  // Links (internal vs external)
  const internalSet = new Set<string>();
  let externalLinksCount = 0;
  let hasWhatsApp = false;
  let hasContactHref = false;
  let hasOutboundCitations = false;

  $('a[href]').each((_, el) => {
    const hrefRaw = ($(el).attr('href') ?? '').trim();
    if (!hrefRaw || hrefRaw.startsWith('#') || hrefRaw.startsWith('javascript:')) {
      return;
    }
    if (hrefRaw.startsWith('mailto:') || hrefRaw.startsWith('tel:')) {
      hasContactHref = true;
      return;
    }
    if (/wa\.me|api\.whatsapp\.com/i.test(hrefRaw)) {
      hasWhatsApp = true;
      hasContactHref = true;
      return;
    }
    try {
      const resolved = new URL(hrefRaw, pageUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;
      resolved.hash = '';
      if (resolved.origin === origin) {
        // Ignore obvious non-HTML asset links
        if (
          !/\.(pdf|jpg|jpeg|png|gif|webp|svg|css|js|xml|zip|mp4|mp3|ico)$/i.test(
            resolved.pathname
          )
        ) {
          internalSet.add(resolved.toString());
        }
      } else {
        externalLinksCount += 1;
        if (
          /gov\.|edu\.|wikipedia\.org|who\.int|rbi\.org\.in|iso\.org|forbes\.com|bbc\.com|reuters\.com|linkedin\.com/i.test(
            resolved.hostname
          ) ||
          externalLinksCount >= 2
        ) {
          hasOutboundCitations = true;
        }
      }
    } catch {
      // ignore invalid href
    }
  });

  // Extract first substantial paragraph before stripping body elements
  const firstParagraphText = cleanText(
    $('main p, article p, p')
      .filter((_, el) => cleanText($(el).text()).length >= 40)
      .first()
      .text()
  ).slice(0, 320);

  // Check author / date / FAQ signals before removing script/footer
  const rawHtmlLower = html.toLowerCase();
  const hasFaqSection =
    schemaTypes.some((t) => t.toLowerCase().includes('faq')) ||
    /frequently asked questions|\bfaq\b/i.test($('h1,h2,h3,summary,title').text()) ||
    $('details summary').length >= 2;

  const hasAuthorSignal =
    Boolean($('meta[name="author"]').attr('content')) ||
    schemaTypes.some((t) => ['Person', 'Author', 'Organization', 'LocalBusiness'].includes(t)) ||
    /\bby\s+[A-Z][a-z]+\s+[A-Z][a-z]+|written by|founded by|about us/i.test($('body').text());

  const hasDateSignal =
    $('time').length > 0 ||
    Boolean($('meta[property="article:published_time"]').attr('content')) ||
    Boolean($('meta[property="article:modified_time"]').attr('content')) ||
    rawHtmlLower.includes('datepublished') ||
    rawHtmlLower.includes('datemodified') ||
    /\b(updated|published)\s+(on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{4})/i.test(
      $('body').text()
    );

  // Extract clean visible prose text
  const $clone = cheerio.load(html);
  $clone('script, style, noscript, svg, template, iframe').remove();
  const visibleText = cleanText($clone('body').text());
  const words = visibleText ? visibleText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  const sentences = visibleText
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);
  const avgSentenceLength =
    sentences.length > 0 ? Math.round(wordCount / sentences.length) : 0;

  const hasEmailInText = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(
    visibleText
  );
  const hasPhoneInText =
    /(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\+\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,4}/.test(
      visibleText
    );
  const hasContactInfo = hasContactHref || hasEmailInText || hasPhoneInText;

  // Detect client-rendered JS-only empty shells
  const hasSpaRoot =
    Boolean($('#root, #app, #__next, #__nuxt, app-root').length) &&
    wordCount < 70;
  const isJsShell = hasSpaRoot || (wordCount < 35 && $('script').length >= 3);

  return {
    summary: {
      url: pageUrl,
      statusCode,
      title,
      titleLength: title.length,
      metaDescription,
      metaDescriptionLength: metaDescription.length,
      h1Count: h1Texts.length,
      h1Text: h1Texts[0] ?? '',
      headingCounts,
      wordCount,
      imagesTotal,
      imagesMissingAlt,
      internalLinksCount: internalSet.size,
      externalLinksCount,
      hasOpenGraph,
      canonicalUrl,
      noindex,
      hasViewport,
      schemaTypes,
      questionHeadingsCount,
    },
    visibleText: visibleText.slice(0, 6000),
    firstParagraphText,
    h1Texts,
    headingsOutline,
    hasFaqSection,
    hasContactInfo,
    hasWhatsApp,
    hasAuthorSignal,
    hasDateSignal,
    hasOutboundCitations,
    ogMissing,
    urlIssues: analyzeUrlIssues(pageUrl),
    imagesMissingAltSamples,
    internalLinkUrls: Array.from(internalSet),
    metaRobotsContent,
    isJsShell,
    avgSentenceLength,
    redirectHops,
  };
}

function rankInternalCandidates(links: string[], homepageUrl: string): string[] {
  const cleanHome = homepageUrl.replace(/\/$/, '');
  const unique = Array.from(new Set(links)).filter(
    (l) => l.replace(/\/$/, '') !== cleanHome
  );
  return unique.sort((a, b) => {
    const scoreOf = (u: string) => {
      const lower = u.toLowerCase();
      let score = 0;
      for (const hint of PRIORITY_PATH_HINTS) {
        if (lower.includes(hint)) score += 3;
      }
      const depth = new URL(u).pathname.split('/').filter(Boolean).length;
      score -= depth * 0.5;
      return score;
    };
    return scoreOf(b) - scoreOf(a);
  });
}

async function checkSitemap(
  origin: string,
  robotsSitemaps: string[]
): Promise<{ found: boolean; url: string | null }> {
  const candidates = Array.from(
    new Set([
      ...robotsSitemaps,
      `${origin}/sitemap.xml`,
      `${origin}/sitemap_index.xml`,
    ])
  ).slice(0, 4);

  for (const url of candidates) {
    try {
      const res = await safeFetch(url, {
        timeoutMs: 6000,
        accept: 'application/xml,text/xml,*/*;q=0.8',
        maxBytes: 250_000,
      });
      if (
        res.status >= 200 &&
        res.status < 300 &&
        /<(urlset|sitemapindex)\b/i.test(res.bodyText)
      ) {
        return { found: true, url: res.finalUrl };
      }
    } catch {
      // try next candidate
    }
  }
  return { found: false, url: null };
}

async function checkHttpToHttpsRedirect(hostname: string): Promise<boolean | null> {
  try {
    const res = await safeFetch(`http://${hostname}/`, {
      timeoutMs: 6000,
      method: 'HEAD',
      followRedirects: false,
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location') ?? '';
      return loc.toLowerCase().startsWith('https://');
    }
    return false;
  } catch {
    return null;
  }
}

async function checkBrokenLinks(
  links: string[]
): Promise<{ checked: number; broken: { url: string; status: number | string }[] }> {
  const sample = links.slice(0, 12);
  const broken: { url: string; status: number | string }[] = [];

  await Promise.all(
    sample.map(async (url) => {
      try {
        let res = await safeFetch(url, {
          timeoutMs: 5000,
          method: 'HEAD',
          followRedirects: true,
        });
        // Some servers reject HEAD with 405; retry once with GET
        if (res.status === 405 || res.status === 403) {
          res = await safeFetch(url, {
            timeoutMs: 5000,
            method: 'GET',
            maxBytes: 16_000,
            followRedirects: true,
          });
        }
        if (res.status >= 400 && res.status !== 403 && res.status !== 429) {
          broken.push({ url, status: res.status });
        }
      } catch (err: unknown) {
        if (err instanceof AuditSecurityError && err.code === 'TIMEOUT') {
          broken.push({ url, status: 'Timed out' });
        } else {
          broken.push({ url, status: 'Unreachable' });
        }
      }
    })
  );

  return { checked: sample.length, broken };
}

export async function crawlWebsite(
  initialUrl: string,
  robots: RobotsParseResult,
  onProgress?: (detail: string) => void
): Promise<SiteCrawlResult> {
  const homeRes = await safeFetch(initialUrl, {
    timeoutMs: 14_000,
    method: 'GET',
    followRedirects: true,
  });

  if (homeRes.status === 403 || homeRes.status === 401 || homeRes.status === 429) {
    throw new AuditSecurityError(
      'SITE_BLOCKED',
      'This website blocked our audit check',
      `${new URL(homeRes.finalUrl).hostname} returned HTTP ${homeRes.status}. Some websites block automated visitors with a firewall or bot protection.`
    );
  }

  if (homeRes.status >= 400) {
    throw new AuditSecurityError(
      'UNREACHABLE',
      'The website returned an error page',
      `${new URL(homeRes.finalUrl).hostname} returned HTTP ${homeRes.status} instead of a normal page.`
    );
  }

  const finalParsed = new URL(homeRes.finalUrl);
  const origin = finalParsed.origin;
  const hostname = finalParsed.hostname;
  const httpsEnabled = finalParsed.protocol === 'https:';

  const homeData = parsePageHtml(
    homeRes.finalUrl,
    homeRes.status,
    homeRes.bodyText,
    homeRes.redirectHops
  );

  const rankedCandidates = rankInternalCandidates(
    homeData.internalLinkUrls,
    homeRes.finalUrl
  ).filter((u) => {
    try {
      const p = new URL(u);
      return robots.isPathAllowed(`${p.pathname}${p.search}`);
    } catch {
      return false;
    }
  });

  const subpageTargets = rankedCandidates.slice(0, 9);
  onProgress?.(
    `Homepage loaded. Checking ${subpageTargets.length} key internal pages...`
  );

  const subPages: CrawledPageData[] = [];
  // Fetch in small parallel batches of 3 to be polite to small business servers
  for (let i = 0; i < subpageTargets.length; i += 3) {
    const batch = subpageTargets.slice(i, i + 3);
    const results = await Promise.all(
      batch.map(async (url) => {
        try {
          const res = await safeFetch(url, {
            timeoutMs: 9000,
            method: 'GET',
            maxBytes: 1_500_000,
          });
          const ct = (res.headers.get('content-type') ?? '').toLowerCase();
          if (res.status >= 200 && res.status < 300 && (!ct || ct.includes('html'))) {
            return parsePageHtml(res.finalUrl, res.status, res.bodyText, res.redirectHops);
          }
          return null;
        } catch {
          return null;
        }
      })
    );
    for (const r of results) {
      if (r) subPages.push(r);
    }
  }

  const pages = [homeData, ...subPages];
  const allSchemas = Array.from(
    new Set(pages.flatMap((p) => p.summary.schemaTypes))
  );

  const [sitemapInfo, httpRedirect, brokenCheck] = await Promise.all([
    checkSitemap(origin, robots.sitemaps),
    httpsEnabled ? checkHttpToHttpsRedirect(hostname) : Promise.resolve(false),
    checkBrokenLinks(homeData.internalLinkUrls),
  ]);

  return {
    finalUrl: homeRes.finalUrl,
    origin,
    hostname,
    httpsEnabled,
    httpRedirectsToHttps: httpRedirect,
    redirectHops: homeRes.redirectHops,
    sitemapFound: sitemapInfo.found,
    sitemapUrl: sitemapInfo.url,
    pagesDiscovered: homeData.internalLinkUrls.length + 1,
    pages,
    brokenLinksChecked: brokenCheck.checked,
    brokenLinks: brokenCheck.broken,
    detectedSchemas: allSchemas,
    jsDependencyWarning: homeData.isJsShell,
  };
}

export async function fetchCompetitorSnapshots(
  urls: string[]
): Promise<CompetitorSnapshot[]> {
  const clean = urls
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 3);

  return Promise.all(
    clean.map(async (rawUrl): Promise<CompetitorSnapshot> => {
      try {
        const res = await safeFetch(rawUrl, {
          timeoutMs: 9000,
          method: 'GET',
          maxBytes: 1_200_000,
        });
        if (res.status >= 400) {
          return {
            url: rawUrl,
            reachable: false,
            error: `Returned HTTP ${res.status}`,
          };
        }
        const parsed = parsePageHtml(
          res.finalUrl,
          res.status,
          res.bodyText,
          res.redirectHops
        );
        const altPct =
          parsed.summary.imagesTotal > 0
            ? Math.round(
                ((parsed.summary.imagesTotal - parsed.summary.imagesMissingAlt) /
                  parsed.summary.imagesTotal) *
                  100
              )
            : null;
        return {
          url: res.finalUrl,
          reachable: true,
          titleLength: parsed.summary.titleLength,
          metaDescriptionLength: parsed.summary.metaDescriptionLength,
          wordCount: parsed.summary.wordCount,
          h1Count: parsed.summary.h1Count,
          https: res.finalUrl.startsWith('https://'),
          schemaTypes: parsed.summary.schemaTypes,
          imageAltPercent: altPct,
        };
      } catch (err: unknown) {
        return {
          url: rawUrl,
          reachable: false,
          error:
            err instanceof Error ? err.message : 'Could not reach competitor website',
        };
      }
    })
  );
}

export function buildMeasuredChecks(
  crawl: SiteCrawlResult,
  robots: RobotsParseResult,
  speed: SpeedResult
): AuditCheckItem[] {
  const home = crawl.pages[0];
  const s = home.summary;
  const totalImages = crawl.pages.reduce((sum, p) => sum + p.summary.imagesTotal, 0);
  const totalMissingAlt = crawl.pages.reduce(
    (sum, p) => sum + p.summary.imagesMissingAlt,
    0
  );
  const altPercent =
    totalImages > 0
      ? Math.round(((totalImages - totalMissingAlt) / totalImages) * 100)
      : 100;

  const avgWordCount = Math.round(
    crawl.pages.reduce((sum, p) => sum + p.summary.wordCount, 0) /
      crawl.pages.length
  );

  // Check heading hierarchy skips on homepage
  const levelsPresent = Object.entries(s.headingCounts)
    .filter(([, count]) => count > 0)
    .map(([tag]) => Number(tag.slice(1)));
  let headingSkipped = false;
  for (let i = 1; i < levelsPresent.length; i++) {
    if (levelsPresent[i] - levelsPresent[i - 1] > 1) {
      headingSkipped = true;
      break;
    }
  }

  const allUrlIssues = crawl.pages.flatMap((p) => p.urlIssues);
  const questionHeadingsTotal = crawl.pages.reduce(
    (sum, p) => sum + p.summary.questionHeadingsCount,
    0
  );

  const anyFaq = crawl.pages.some((p) => p.hasFaqSection);
  const anyContact = crawl.pages.some((p) => p.hasContactInfo);
  const anyAuthor = crawl.pages.some((p) => p.hasAuthorSignal);
  const anyDate = crawl.pages.some((p) => p.hasDateSignal);
  const anyCitations = crawl.pages.some((p) => p.hasOutboundCitations);
  const blockedAiBots = robots.aiCrawlers.filter((b) => b.allowed === false);
  const unknownAiBots = robots.aiCrawlers.filter((b) => b.allowed === null);

  const checks: AuditCheckItem[] = [
    // ================= SECTION 1: SEO AUDIT =================
    {
      id: 'seo-title',
      section: 'seo',
      title: 'Title tag',
      status:
        !s.title
          ? 'Fail'
          : s.titleLength >= 30 && s.titleLength <= 65
            ? 'Pass'
            : 'Warning',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: s.title
        ? `"${s.title}" (${s.titleLength} characters)`
        : 'No title tag found on the homepage.',
      whyItMatters:
        'Your title tag is the main blue headline people see on Google and in browser tabs.',
      howToFix:
        'Aim for 50–60 characters containing your main service, brand name, and city (if local).',
      technicalTerm: 'Title Tag',
    },
    {
      id: 'seo-meta-desc',
      section: 'seo',
      title: 'Meta description',
      status:
        !s.metaDescription
          ? 'Fail'
          : s.metaDescriptionLength >= 120 && s.metaDescriptionLength <= 165
            ? 'Pass'
            : 'Warning',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: s.metaDescription
        ? `"${s.metaDescription.slice(0, 180)}" (${s.metaDescriptionLength} characters)`
        : 'No meta description found on the homepage.',
      whyItMatters:
        'Google often shows this short summary below your title. A clear summary encourages more clicks.',
      howToFix:
        'Write a friendly 140–160 character summary explaining what you offer and inviting people to visit.',
      technicalTerm: 'Meta Description',
    },
    {
      id: 'seo-h1-h6',
      section: 'seo',
      title: 'H1–H6 heading structure',
      status:
        s.h1Count === 0
          ? 'Fail'
          : s.h1Count === 1 && !headingSkipped
            ? 'Pass'
            : 'Warning',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: `H1: ${s.headingCounts.h1}, H2: ${s.headingCounts.h2}, H3: ${s.headingCounts.h3}, H4: ${s.headingCounts.h4}${s.h1Text ? ` — Main H1: "${s.h1Text.slice(0, 80)}"` : ''}${headingSkipped ? ' (heading level jump detected)' : ''}`,
      whyItMatters:
        'Clear headings work like chapter titles, helping visitors and Google quickly understand your page.',
      howToFix:
        s.h1Count === 0
          ? 'Add one clear H1 headline at the top of the page describing what your business does.'
          : s.h1Count > 1
            ? 'Keep just one H1 headline per page and change the extra ones to H2.'
            : 'Keep headings in order (H1 → H2 → H3) without skipping levels.',
      technicalTerm: 'H1–H6 Headings',
    },
    {
      id: 'seo-img-alt',
      section: 'seo',
      title: 'Image alt text',
      status:
        totalImages === 0
          ? 'Warning'
          : totalMissingAlt === 0
            ? 'Pass'
            : altPercent >= 70
              ? 'Warning'
              : 'Fail',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found:
        totalImages === 0
          ? 'No images found across the crawled pages.'
          : `${totalMissingAlt} of ${totalImages} images missing alt text (${altPercent}% complete across ${crawl.pages.length} page${crawl.pages.length === 1 ? '' : 's'}).`,
      whyItMatters:
        'Alt text describes images to blind visitors using screen readers and helps Google show your photos in Image Search.',
      howToFix:
        'Add a short, plain description (5–10 words) to every important photo, such as "Fresh almond croissants in Jaipur bakery".',
      technicalTerm: 'Alt Text',
    },
    {
      id: 'seo-internal-links',
      section: 'seo',
      title: 'Internal links',
      status:
        s.internalLinksCount >= 5
          ? 'Pass'
          : s.internalLinksCount >= 1
            ? 'Warning'
            : 'Fail',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found: `${s.internalLinksCount} internal links found on the homepage (${crawl.pages.length} page${crawl.pages.length === 1 ? '' : 's'} crawled).`,
      whyItMatters:
        'Internal links guide customers to your important pages and help search engines discover all your services.',
      howToFix:
        'Add clear links from your homepage to Services, Pricing, About, FAQ, and Contact pages using descriptive link text.',
    },
    {
      id: 'seo-url-structure',
      section: 'seo',
      title: 'Clean URL structure',
      status:
        allUrlIssues.length === 0
          ? 'Pass'
          : allUrlIssues.length <= 2
            ? 'Warning'
            : 'Fail',
      priority: 'Low',
      effort: 'Medium effort',
      source: 'Measured',
      found:
        allUrlIssues.length === 0
          ? `All ${crawl.pages.length} crawled URLs are clean, short, and readable.`
          : `Issues found: ${Array.from(new Set(allUrlIssues)).slice(0, 3).join('; ')}.`,
      whyItMatters:
        'Simple, lowercase web addresses with hyphens are easier to read, share on WhatsApp, and understand.',
      howToFix:
        'Use short lowercase URLs separated by hyphens (for example, /wedding-cakes instead of /page?id=123).',
    },
    {
      id: 'seo-open-graph',
      section: 'seo',
      title: 'Open Graph social preview tags',
      status:
        home.ogMissing.length === 0
          ? 'Pass'
          : home.ogMissing.length < 3
            ? 'Warning'
            : 'Fail',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found:
        home.ogMissing.length === 0
          ? 'og:title, og:description, and og:image are all set.'
          : `Missing tags: ${home.ogMissing.join(', ')}.`,
      whyItMatters:
        'These tags control the title, summary, and preview photo when someone shares your link on WhatsApp, Facebook, or LinkedIn.',
      howToFix:
        'Add og:title, og:description, and a clear 1200×630 og:image in your website header settings (or SEO plugin).',
      technicalTerm: 'Open Graph',
    },
    {
      id: 'seo-word-count',
      section: 'seo',
      title: 'Page word count',
      status:
        s.wordCount >= 350
          ? 'Pass'
          : s.wordCount >= 150
            ? 'Warning'
            : 'Fail',
      priority: 'Medium',
      effort: 'Medium effort',
      source: 'Measured',
      found: `Homepage has ${s.wordCount} readable words (average ${avgWordCount} words across ${crawl.pages.length} crawled page${crawl.pages.length === 1 ? '' : 's'}).`,
      whyItMatters:
        'Pages with too little text give visitors and search engines very little proof of what you sell or why to trust you.',
      howToFix:
        'Aim for at least 350–600 helpful words on your homepage explaining your products, benefits, area served, and FAQs.',
    },

    // ================= SECTION 4: TECHNICAL SEO =================
    {
      id: 'tech-https',
      section: 'technical',
      title: 'HTTPS security lock',
      status: crawl.httpsEnabled ? 'Pass' : 'Fail',
      priority: 'High',
      effort: 'Medium effort',
      source: 'Measured',
      found: crawl.httpsEnabled
        ? `Secure connection active (${crawl.finalUrl.slice(0, 60)}).`
        : 'Website is using insecure HTTP instead of HTTPS.',
      whyItMatters:
        'Browsers warn visitors when a site is not secure, which hurts customer trust and search visibility.',
      howToFix:
        'Turn on a free SSL certificate (Let’s Encrypt) through your hosting provider and switch all links to https://.',
      technicalTerm: 'HTTPS',
    },
    {
      id: 'tech-robots',
      section: 'technical',
      title: 'robots.txt file',
      status: robots.found ? 'Pass' : 'Warning',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found: robots.found
        ? `robots.txt found and read successfully (${robots.sitemaps.length} sitemap link${robots.sitemaps.length === 1 ? '' : 's'} listed inside).`
        : 'No robots.txt file found at /robots.txt.',
      whyItMatters:
        'This small text file tells Google and AI bots which parts of your site they can safely visit.',
      howToFix:
        'Create a simple robots.txt file allowing crawlers and listing your Sitemap URL at the bottom.',
      technicalTerm: 'robots.txt',
    },
    {
      id: 'tech-sitemap',
      section: 'technical',
      title: 'XML sitemap',
      status: crawl.sitemapFound ? 'Pass' : 'Fail',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: crawl.sitemapFound
        ? `Valid XML sitemap found at ${crawl.sitemapUrl}.`
        : 'No XML sitemap found at /sitemap.xml or listed in robots.txt.',
      whyItMatters:
        'A sitemap is a list of all your pages that helps Google find new or updated pages quickly.',
      howToFix:
        'Generate sitemap.xml using your website builder or SEO plugin (like Yoast/Rank Math) and submit it in Google Search Console.',
      technicalTerm: 'XML Sitemap',
    },
    {
      id: 'tech-canonical',
      section: 'technical',
      title: 'Canonical tag',
      status: s.canonicalUrl ? 'Pass' : 'Warning',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found: s.canonicalUrl
        ? `Canonical URL set to: ${s.canonicalUrl}`
        : 'No canonical tag found on the homepage.',
      whyItMatters:
        'If your site opens on both www and non-www links, a canonical tag tells Google which version is the official one.',
      howToFix:
        'Add a <link rel="canonical" href="..."> tag pointing to the preferred version of every page.',
      technicalTerm: 'Canonical Tag',
    },
    {
      id: 'tech-noindex',
      section: 'technical',
      title: 'Indexing allowed (no noindex block)',
      status: s.noindex ? 'Fail' : 'Pass',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: s.noindex
        ? `Warning: Homepage contains a "noindex" tag (${home.metaRobotsContent}).`
        : 'Homepage allows search engines to index it.',
      whyItMatters:
        'A stray "noindex" tag completely hides your website from Google search results.',
      howToFix:
        'Remove "noindex" from your page SEO settings or WordPress Reading settings ("Discourage search engines").',
      technicalTerm: 'noindex',
    },
    {
      id: 'tech-broken-links',
      section: 'technical',
      title: 'Broken internal links sample',
      status:
        crawl.brokenLinksChecked === 0
          ? 'Not checked'
          : crawl.brokenLinks.length === 0
            ? 'Pass'
            : crawl.brokenLinks.length <= 2
              ? 'Warning'
              : 'Fail',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found:
        crawl.brokenLinksChecked === 0
          ? 'No internal links were available to test.'
          : crawl.brokenLinks.length === 0
            ? `All ${crawl.brokenLinksChecked} sampled internal links responded properly.`
            : `${crawl.brokenLinks.length} of ${crawl.brokenLinksChecked} sampled links failed (${crawl.brokenLinks.map((b) => `${b.status}`).slice(0, 3).join(', ')}).`,
      whyItMatters:
        'Dead links frustrate customers and waste the time Google spends exploring your site.',
      howToFix:
        'Fix or remove broken links so every button and menu item opens a working page.',
    },
    {
      id: 'tech-redirects',
      section: 'technical',
      title: 'Redirects & HTTP forwarding',
      status:
        crawl.redirectHops <= 1 && crawl.httpRedirectsToHttps !== false
          ? 'Pass'
          : crawl.redirectHops > 2
            ? 'Fail'
            : 'Warning',
      priority: 'Low',
      effort: 'Medium effort',
      source: 'Measured',
      found: `${crawl.redirectHops} redirect hop${crawl.redirectHops === 1 ? '' : 's'} on load. HTTP→HTTPS automatic redirect: ${crawl.httpRedirectsToHttps === null ? 'Not verified' : crawl.httpRedirectsToHttps ? 'Yes' : 'No'}.`,
      whyItMatters:
        'Too many redirects slow down page loading on mobile data in India and can lose visitors before the page opens.',
      howToFix:
        'Ensure http:// sends visitors straight to https:// in a single hop, and update internal links to point to the final URL.',
    },
    {
      id: 'tech-viewport',
      section: 'technical',
      title: 'Mobile viewport setup',
      status: s.hasViewport ? 'Pass' : 'Fail',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: s.hasViewport
        ? 'Mobile viewport meta tag is properly configured.'
        : 'Missing mobile viewport meta tag.',
      whyItMatters:
        'Most customers in India browse on smartphones. Without this tag, text looks tiny and hard to tap.',
      howToFix:
        'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> in your site header.',
      technicalTerm: 'Viewport',
    },
    {
      id: 'tech-schema',
      section: 'technical',
      title: 'Structured data (Schema markup)',
      status: crawl.detectedSchemas.length > 0 ? 'Pass' : 'Warning',
      priority: 'Medium',
      effort: 'Medium effort',
      source: 'Measured',
      found:
        crawl.detectedSchemas.length > 0
          ? `Found Schema types: ${crawl.detectedSchemas.join(', ')}.`
          : 'No JSON-LD structured data found on the crawled pages.',
      whyItMatters:
        'Schema markup gives Google and AI tools clean facts about your business name, services, prices, and FAQs.',
      howToFix:
        'Add Organization or LocalBusiness JSON-LD schema to your homepage (and FAQPage schema on your FAQ section).',
      technicalTerm: 'Schema Markup',
    },
    {
      id: 'tech-speed-mobile',
      section: 'technical',
      title: 'Mobile page speed score',
      status:
        speed.mobile.performanceScore === null
          ? 'Not checked'
          : speed.mobile.performanceScore >= 80
            ? 'Pass'
            : speed.mobile.performanceScore >= 50
              ? 'Warning'
              : 'Fail',
      priority: 'High',
      effort: 'Major fix',
      source: 'Measured',
      found:
        speed.mobile.performanceScore !== null
          ? `${speed.mobile.performanceScore}/100 (${speed.mobile.dataSourceLabel})`
          : speed.mobile.statusMessage ?? 'Google PageSpeed Insights could not be checked.',
      whyItMatters:
        'Slow mobile sites lose impatient shoppers quickly, especially on average 4G connections.',
      howToFix:
        'Compress large photos to WebP format, remove unused plugins/apps, and enable browser caching.',
    },
    {
      id: 'tech-cwv-lcp',
      section: 'technical',
      title: 'Core Web Vital: LCP (loading speed)',
      status:
        speed.mobile.lcpMs === null
          ? 'Not checked'
          : speed.mobile.lcpMs <= 2500
            ? 'Pass'
            : speed.mobile.lcpMs <= 4000
              ? 'Warning'
              : 'Fail',
      priority: 'High',
      effort: 'Major fix',
      source: 'Measured',
      found:
        speed.mobile.lcpMs !== null
          ? `${(speed.mobile.lcpMs / 1000).toFixed(2)} seconds on mobile (target: under 2.5s)`
          : 'Not checked — waiting on PageSpeed Insights data.',
      whyItMatters:
        'LCP measures how quickly the biggest photo or headline on your screen finishes appearing.',
      howToFix:
        'Shrink your top banner image, avoid heavy sliders, and preload the main hero photo.',
      technicalTerm: 'LCP',
    },
    {
      id: 'tech-cwv-inp',
      section: 'technical',
      title: 'Core Web Vital: INP (responsiveness)',
      status:
        speed.mobile.inpMs === null
          ? 'Not checked'
          : speed.mobile.inpMs <= 200
            ? 'Pass'
            : speed.mobile.inpMs <= 500
              ? 'Warning'
              : 'Fail',
      priority: 'Medium',
      effort: 'Medium effort',
      source: 'Measured',
      found:
        speed.mobile.inpMs !== null
          ? `${speed.mobile.inpMs} ms (real user field data; target: under 200 ms)`
          : speed.mobile.tbtMs !== null
            ? `Real-user INP not available yet (small traffic volume). Related lab metric TBT: ${speed.mobile.tbtMs} ms.`
            : 'Not checked — no field INP data returned by PageSpeed.',
      whyItMatters:
        'INP measures how fast your site reacts when someone taps a button or opens a menu.',
      howToFix:
        'Reduce heavy chat widgets, tracking scripts, and large JavaScript files that slow down phone taps.',
      technicalTerm: 'INP',
    },
    {
      id: 'tech-cwv-cls',
      section: 'technical',
      title: 'Core Web Vital: CLS (visual stability)',
      status:
        speed.mobile.cls === null
          ? 'Not checked'
          : speed.mobile.cls <= 0.1
            ? 'Pass'
            : speed.mobile.cls <= 0.25
              ? 'Warning'
              : 'Fail',
      priority: 'Medium',
      effort: 'Quick win',
      source: 'Measured',
      found:
        speed.mobile.cls !== null
          ? `${speed.mobile.cls} on mobile (target: 0.1 or lower)`
          : 'Not checked — waiting on PageSpeed Insights data.',
      whyItMatters:
        'CLS checks if text or buttons jump around while loading, which makes users click the wrong thing.',
      howToFix:
        'Always set fixed width and height dimensions on images, banners, and embedded forms.',
      technicalTerm: 'CLS',
    },

    // ================= SECTION 5: AI-SEARCH MEASURED SIGNALS =================
    {
      id: 'ai-direct-answer',
      section: 'aiSearch',
      title: 'Direct answer near the top',
      status:
        home.firstParagraphText.length >= 80 && home.firstParagraphText.length <= 320
          ? 'Pass'
          : home.firstParagraphText.length > 0
            ? 'Warning'
            : 'Fail',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: home.firstParagraphText
        ? `Opening paragraph (${home.firstParagraphText.split(/\s+/).length} words): "${home.firstParagraphText.slice(0, 140)}${home.firstParagraphText.length > 140 ? '…' : ''}"`
        : 'No clear opening paragraph detected near the top of the homepage.',
      whyItMatters:
        'AI tools like ChatGPT, Gemini, and Perplexity look for a crisp 1–2 sentence explanation right below your main headline.',
      howToFix:
        'Write a plain summary right under your H1 stating what you sell, who you help, and where you operate.',
    },
    {
      id: 'ai-faq-headings',
      section: 'aiSearch',
      title: 'FAQ & question-based headings',
      status:
        anyFaq && questionHeadingsTotal >= 2
          ? 'Pass'
          : anyFaq || questionHeadingsTotal >= 1
            ? 'Warning'
            : 'Fail',
      priority: 'High',
      effort: 'Medium effort',
      source: 'Measured',
      found: `${questionHeadingsTotal} question-style heading${questionHeadingsTotal === 1 ? '' : 's'} found. Dedicated FAQ section detected: ${anyFaq ? 'Yes' : 'No'}.`,
      whyItMatters:
        'People ask AI assistants full questions. Question headings and short answers make it much easier for AI to understand your business.',
      howToFix:
        'Add a 5-question FAQ section answering common pricing, delivery, timing, and service questions.',
    },
    {
      id: 'ai-schema',
      section: 'aiSearch',
      title: 'Organization, Product, Article or FAQ schema',
      status: crawl.detectedSchemas.some((t) =>
        ['Organization', 'LocalBusiness', 'Product', 'Service', 'Article', 'FAQPage'].some(
          (wanted) => t.toLowerCase().includes(wanted.toLowerCase())
        )
      )
        ? 'Pass'
        : crawl.detectedSchemas.length > 0
          ? 'Warning'
          : 'Fail',
      priority: 'High',
      effort: 'Medium effort',
      source: 'Measured',
      found:
        crawl.detectedSchemas.length > 0
          ? `Detected structured data: ${crawl.detectedSchemas.join(', ')}.`
          : 'No business, product, article, or FAQ schema detected.',
      whyItMatters:
        'Structured JSON-LD facts help AI search tools verify your business details without guessing.',
      howToFix:
        'Copy the ready-made FAQ JSON-LD from Section 5 and add Organization/LocalBusiness schema to your homepage.',
      technicalTerm: 'JSON-LD',
    },
    {
      id: 'ai-brand-contact',
      section: 'aiSearch',
      title: 'Clear brand, author & contact details',
      status:
        anyContact && anyAuthor
          ? 'Pass'
          : anyContact || anyAuthor
            ? 'Warning'
            : 'Fail',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found: `Contact info (phone/email/WhatsApp): ${anyContact ? 'Found' : 'Missing'}. Brand/author cues: ${anyAuthor ? 'Found' : 'Limited'}.`,
      whyItMatters:
        'Clear contact details and real people behind the business build trust with both customers and AI platforms.',
      howToFix:
        'Show your business name, phone number/WhatsApp, email, city address, and an About Us story clearly.',
    },
    {
      id: 'ai-facts-dates',
      section: 'aiSearch',
      title: 'Facts, sources & updated dates',
      status:
        anyDate && anyCitations
          ? 'Pass'
          : anyDate || anyCitations
            ? 'Warning'
            : 'Fail',
      priority: 'Medium',
      effort: 'Medium effort',
      source: 'Measured',
      found: `Publish/update dates detected: ${anyDate ? 'Yes' : 'No'}. Outbound reference links: ${anyCitations ? 'Yes' : 'No'}.`,
      whyItMatters:
        'Fresh dates and credible sources signal that your information is current and trustworthy.',
      howToFix:
        'Add "Last updated" dates to guides and include concrete numbers (years in business, delivery times, prices) where accurate.',
    },
    {
      id: 'ai-robots-bots',
      section: 'aiSearch',
      title: 'AI crawlers allowed in robots.txt',
      status:
        unknownAiBots.length === robots.aiCrawlers.length
          ? 'Not checked'
          : blockedAiBots.length === 0
            ? 'Pass'
            : blockedAiBots.length < robots.aiCrawlers.length
              ? 'Warning'
              : 'Fail',
      priority: 'High',
      effort: 'Quick win',
      source: 'Measured',
      found:
        unknownAiBots.length === robots.aiCrawlers.length
          ? 'Could not inspect robots.txt.'
          : blockedAiBots.length === 0
            ? 'All checked AI bots (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended) appear allowed.'
            : `Blocked in robots.txt: ${blockedAiBots.map((b) => b.bot).join(', ')}.`,
      whyItMatters:
        'If robots.txt blocks AI search bots, tools like ChatGPT or Perplexity may be unable to read your pages when answering questions.',
      howToFix:
        'Review your robots.txt rules with your developer to allow the AI search crawlers you want visiting your site.',
      technicalTerm: 'GPTBot',
    },
    {
      id: 'ai-no-js',
      section: 'aiSearch',
      title: 'Content visible without JavaScript',
      status: crawl.jsDependencyWarning ? 'Fail' : 'Pass',
      priority: 'High',
      effort: 'Major fix',
      source: 'Measured',
      found: crawl.jsDependencyWarning
        ? `Only ${s.wordCount} readable words found in raw HTML — main content may rely heavily on JavaScript.`
        : `${s.wordCount} readable words are immediately visible in raw HTML without needing JavaScript.`,
      whyItMatters:
        'Many AI crawlers only read the raw HTML page without running JavaScript. Empty shells can look blank to them.',
      howToFix:
        'Use server-side rendering or static HTML generation so your main headlines, text, and prices load straight away.',
      technicalTerm: 'JavaScript Rendering',
    },
  ];

  return checks;
}
