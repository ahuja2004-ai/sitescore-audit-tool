import dns from 'node:dns/promises';
import net from 'node:net';

export interface SafeFetchResult {
  url: string;
  finalUrl: string;
  status: number;
  headers: Headers;
  bodyText: string;
  redirectHops: number;
}

export class AuditSecurityError extends Error {
  code:
    | 'INVALID_URL'
    | 'BLOCKED_ADDRESS'
    | 'RATE_LIMITED'
    | 'UNREACHABLE'
    | 'SITE_BLOCKED'
    | 'TIMEOUT';
  title: string;

  constructor(
    code:
      | 'INVALID_URL'
      | 'BLOCKED_ADDRESS'
      | 'RATE_LIMITED'
      | 'UNREACHABLE'
      | 'SITE_BLOCKED'
      | 'TIMEOUT',
    title: string,
    message: string
  ) {
    super(message);
    this.code = code;
    this.title = title;
  }
}

const AUDIT_USER_AGENT =
  'SiteScoreAudit/1.0 (Digital Marketing Audit Tool; respects robots.txt)';

const MAX_RESPONSE_BYTES = 2_500_000; // 2.5 MB
const MAX_REDIRECTS = 5;

// Per-IP sliding window rate limiter: 10 audits per hour per IP
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(clientKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateBuckets.get(clientKey) ?? []).filter(
    (t) => t > windowStart
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    rateBuckets.set(clientKey, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  rateBuckets.set(clientKey, timestamps);

  // Periodic cleanup to avoid unbounded memory growth
  if (rateBuckets.size > 500) {
    for (const [k, vals] of rateBuckets.entries()) {
      const fresh = vals.filter((t) => t > windowStart);
      if (fresh.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, fresh);
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

function normalizeIpv4(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
  }

  if (net.isIPv4(ip)) {
    const octets = normalizeIpv4(ip);
    if (!octets) return true;
    const [a, b] = octets;

    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0) return true; // 192.0.0.0/24 & TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const expanded = ip.replace(/%.+$/, ''); // strip zone id
    if (expanded === '::' || expanded === '::1') return true;
    if (expanded.startsWith('fc') || expanded.startsWith('fd')) return true; // Unique local
    if (
      expanded.startsWith('fe8') ||
      expanded.startsWith('fe9') ||
      expanded.startsWith('fea') ||
      expanded.startsWith('feb')
    ) {
      return true; // Link-local fe80::/10
    }
    if (expanded.startsWith('ff')) return true; // Multicast
    if (expanded.startsWith('2001:db8')) return true; // Documentation
    return false;
  }

  return true;
}

export function normalizeInputUrl(raw: string): URL {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AuditSecurityError(
      'INVALID_URL',
      'Please enter a website address',
      'Enter a public website URL such as example.com or https://yourbusiness.in.'
    );
  }

  if (trimmed.length > 2048) {
    throw new AuditSecurityError(
      'INVALID_URL',
      'Website address is too long',
      'Please enter a shorter public website URL.'
    );
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new AuditSecurityError(
      'INVALID_URL',
      'That does not look like a valid website address',
      'Check for typos or spaces and enter a full domain like yourbusiness.in.'
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AuditSecurityError(
      'INVALID_URL',
      'Only web addresses are supported',
      'Please enter a URL starting with http:// or https://.'
    );
  }

  if (parsed.username || parsed.password) {
    throw new AuditSecurityError(
      'INVALID_URL',
      'Website address cannot include login details',
      'Remove any username or password from the URL and try again.'
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    (!host.includes('.') && !net.isIP(host))
  ) {
    throw new AuditSecurityError(
      'BLOCKED_ADDRESS',
      'Private or local addresses cannot be audited',
      'Please enter a publicly accessible website domain instead of a local address.'
    );
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new AuditSecurityError(
      'BLOCKED_ADDRESS',
      'Non-standard web ports are not allowed',
      'SiteScore audits standard websites running on HTTP (port 80) or HTTPS (port 443).'
    );
  }

  // Strip fragment for clean fetching
  parsed.hash = '';
  return parsed;
}

export async function assertPublicUrl(parsed: URL): Promise<void> {
  const host = parsed.hostname.toLowerCase();

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new AuditSecurityError(
        'BLOCKED_ADDRESS',
        'Private network addresses cannot be audited',
        'For security, SiteScore blocks localhost and private IP addresses.'
      );
    }
    return;
  }

  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: false });
  } catch {
    throw new AuditSecurityError(
      'UNREACHABLE',
      'We could not find this website',
      `The domain "${host}" could not be found on the internet. Please double-check the spelling and try again.`
    );
  }

  if (!addresses.length) {
    throw new AuditSecurityError(
      'UNREACHABLE',
      'We could not find this website',
      `The domain "${host}" did not return any network address.`
    );
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new AuditSecurityError(
        'BLOCKED_ADDRESS',
        'Private network addresses cannot be audited',
        'This domain resolves to a private or internal network address, which cannot be audited.'
      );
    }
  }
}

async function readBodyCapped(
  response: Response,
  maxBytes: number
): Promise<string> {
  if (!response.body) {
    const txt = await response.text();
    return txt.length > maxBytes ? txt.slice(0, maxBytes) : txt;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        const remaining = maxBytes - (totalBytes - value.byteLength);
        if (remaining > 0) chunks.push(value.slice(0, remaining));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(
    chunks.reduce((sum, c) => sum + c.byteLength, 0)
  );
  let offset = 0;
  for (const c of chunks) {
    combined.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

export async function safeFetch(
  initialUrl: string,
  options: {
    timeoutMs?: number;
    method?: 'GET' | 'HEAD';
    accept?: string;
    maxBytes?: number;
    followRedirects?: boolean;
  } = {}
): Promise<SafeFetchResult> {
  const {
    timeoutMs = 12_000,
    method = 'GET',
    accept = 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
    maxBytes = MAX_RESPONSE_BYTES,
    followRedirects = true,
  } = options;

  let currentUrl = normalizeInputUrl(initialUrl);
  let hops = 0;

  while (true) {
    await assertPublicUrl(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': AUDIT_USER_AGENT,
          Accept: accept,
          'Accept-Language': 'en-IN,en;q=0.9',
        },
      });
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' ||
          err.message.toLowerCase().includes('abort'));
      if (isAbort) {
        throw new AuditSecurityError(
          'TIMEOUT',
          'The website took too long to respond',
          `We waited ${Math.round(timeoutMs / 1000)} seconds for ${currentUrl.hostname}, but it did not finish responding.`
        );
      }
      throw new AuditSecurityError(
        'UNREACHABLE',
        'Could not connect to the website',
        `We could not load ${currentUrl.hostname}. Check that the website is live and publicly reachable.`
      );
    }

    const isRedirect =
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get('location');

    if (followRedirects && isRedirect) {
      clearTimeout(timer);
      if (hops >= MAX_REDIRECTS) {
        throw new AuditSecurityError(
          'UNREACHABLE',
          'Too many redirects on this website',
          `${currentUrl.hostname} redirected more than ${MAX_REDIRECTS} times in a row. Check your domain redirect settings.`
        );
      }
      const location = response.headers.get('location')!;
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        throw new AuditSecurityError(
          'UNREACHABLE',
          'Broken redirect found on this website',
          `The site redirected to an invalid address (${location}).`
        );
      }
      currentUrl = normalizeInputUrl(nextUrl.toString());
      hops += 1;
      continue;
    }

    try {
      const bodyText =
        method === 'HEAD' ? '' : await readBodyCapped(response, maxBytes);
      return {
        url: initialUrl,
        finalUrl: currentUrl.toString(),
        status: response.status,
        headers: response.headers,
        bodyText,
        redirectHops: hops,
      };
    } catch (err: unknown) {
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' ||
          err.message.toLowerCase().includes('abort'));
      if (isAbort) {
        throw new AuditSecurityError(
          'TIMEOUT',
          'The website took too long to finish sending the page',
          `We waited ${Math.round(timeoutMs / 1000)} seconds for ${currentUrl.hostname}.`
        );
      }
      throw new AuditSecurityError(
        'UNREACHABLE',
        'Could not read the website response',
        `The connection to ${currentUrl.hostname} closed before the page finished loading.`
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
