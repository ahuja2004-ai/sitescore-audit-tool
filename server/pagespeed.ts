import type { CoreWebVitals, SpeedResult } from '../shared/types.ts';

function emptyVitals(statusMessage: string): CoreWebVitals {
  return {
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
    statusMessage,
  };
}

interface PsiResponse {
  error?: { code?: number; message?: string; status?: string };
  lighthouseResult?: {
    categories?: {
      performance?: { score?: number | null };
      seo?: { score?: number | null };
      accessibility?: { score?: number | null };
    };
    audits?: Record<string, { numericValue?: number | null } | undefined>;
  };
  loadingExperience?: {
    metrics?: Record<string, { percentile?: number | null } | undefined>;
  };
}

async function fetchStrategy(
  targetUrl: string,
  strategy: 'mobile' | 'desktop',
  apiKey?: string
): Promise<{ vitals: CoreWebVitals; error?: string }> {
  const params = new URLSearchParams({
    url: targetUrl,
    strategy,
  });
  params.append('category', 'performance');
  params.append('category', 'seo');
  params.append('category', 'accessibility');
  if (apiKey) params.set('key', apiKey);

  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 32_000);

  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (res.status === 429) {
      return {
        vitals: emptyVitals('Google PageSpeed API limit reached. Add PAGESPEED_API_KEY for higher quota.'),
        error: 'Google PageSpeed Insights rate limit reached for now. Other audit checks still completed.',
      };
    }

    if (!res.ok) {
      let errMsg = `PageSpeed returned HTTP ${res.status}.`;
      try {
        const body = (await res.json()) as PsiResponse;
        if (body.error?.message) {
          errMsg = body.error.message;
        }
      } catch {
        // ignore JSON parse failure
      }
      return {
        vitals: emptyVitals(`Could not measure ${strategy} speed (${errMsg})`),
        error: errMsg,
      };
    }

    const data = (await res.json()) as PsiResponse;
    const cats = data.lighthouseResult?.categories;
    const audits = data.lighthouseResult?.audits;
    const field = data.loadingExperience?.metrics;

    const toScore = (v?: number | null) =>
      typeof v === 'number' ? Math.round(v * 100) : null;

    const fieldLcp = field?.LARGEST_CONTENTFUL_PAINT_MS?.percentile;
    const fieldInp = field?.INTERACTION_TO_NEXT_PAINT?.percentile;
    const fieldCls = field?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
    const fieldFcp = field?.FIRST_CONTENTFUL_PAINT_MS?.percentile;
    const fieldTtfb = field?.EXPERIMENTAL_TIME_TO_FIRST_BYTE?.percentile;

    const labLcp = audits?.['largest-contentful-paint']?.numericValue;
    const labTbt = audits?.['total-blocking-time']?.numericValue;
    const labCls = audits?.['cumulative-layout-shift']?.numericValue;
    const labFcp = audits?.['first-contentful-paint']?.numericValue;
    const labTtfb = audits?.['server-response-time']?.numericValue;

    const hasField =
      typeof fieldLcp === 'number' ||
      typeof fieldInp === 'number' ||
      typeof fieldCls === 'number';

    return {
      vitals: {
        performanceScore: toScore(cats?.performance?.score),
        seoScore: toScore(cats?.seo?.score),
        accessibilityScore: toScore(cats?.accessibility?.score),
        lcpMs:
          typeof fieldLcp === 'number'
            ? Math.round(fieldLcp)
            : typeof labLcp === 'number'
              ? Math.round(labLcp)
              : null,
        inpMs: typeof fieldInp === 'number' ? Math.round(fieldInp) : null,
        inpSource: typeof fieldInp === 'number' ? 'field' : 'unavailable',
        tbtMs: typeof labTbt === 'number' ? Math.round(labTbt) : null,
        cls:
          typeof fieldCls === 'number'
            ? Number((fieldCls / 100).toFixed(3))
            : typeof labCls === 'number'
              ? Number(labCls.toFixed(3))
              : null,
        fcpMs:
          typeof fieldFcp === 'number'
            ? Math.round(fieldFcp)
            : typeof labFcp === 'number'
              ? Math.round(labFcp)
              : null,
        ttfbMs:
          typeof fieldTtfb === 'number'
            ? Math.round(fieldTtfb)
            : typeof labTtfb === 'number'
              ? Math.round(labTtfb)
              : null,
        dataSourceLabel: hasField ? 'Field (CrUX) + Lab' : 'Lab only',
      },
    };
  } catch (err: unknown) {
    const isAbort =
      err instanceof Error && err.name === 'AbortError';
    return {
      vitals: emptyVitals(
        isAbort
          ? `${strategy} speed check timed out after 32 seconds.`
          : `${strategy} speed check could not be completed.`
      ),
      error: isAbort
        ? 'Google PageSpeed Insights timed out.'
        : 'Could not reach Google PageSpeed Insights.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runPageSpeedAudit(targetUrl: string): Promise<SpeedResult> {
  const apiKey = process.env.PAGESPEED_API_KEY?.trim() || undefined;

  const [mobileRes, desktopRes] = await Promise.all([
    fetchStrategy(targetUrl, 'mobile', apiKey),
    fetchStrategy(targetUrl, 'desktop', apiKey),
  ]);

  const combinedError = mobileRes.error && desktopRes.error
    ? mobileRes.error
    : mobileRes.error || desktopRes.error;

  return {
    mobile: mobileRes.vitals,
    desktop: desktopRes.vitals,
    error: combinedError,
  };
}
