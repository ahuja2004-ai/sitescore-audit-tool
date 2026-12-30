import type { RobotsAiCrawlerStatus } from '../shared/types.ts';
import { safeFetch } from './security.ts';

interface BotRules {
  allows: string[];
  disallows: string[];
}

export interface RobotsParseResult {
  found: boolean;
  rawText: string;
  sitemaps: string[];
  isPathAllowed: (pathAndQuery: string, userAgent?: string) => boolean;
  aiCrawlers: RobotsAiCrawlerStatus[];
}

const AI_CRAWLERS: { bot: string; owner: string }[] = [
  { bot: 'GPTBot', owner: 'OpenAI (ChatGPT training)' },
  { bot: 'OAI-SearchBot', owner: 'OpenAI (ChatGPT search)' },
  { bot: 'ClaudeBot', owner: 'Anthropic (Claude)' },
  { bot: 'PerplexityBot', owner: 'Perplexity AI' },
  { bot: 'Google-Extended', owner: 'Google Gemini / AI controls' },
];

function matchRule(path: string, pattern: string): boolean {
  if (!pattern) return false;
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const endAnchored = escaped.endsWith('\\$');
  const finalPattern = endAnchored ? escaped.slice(0, -2) + '$' : escaped;
  try {
    const regex = new RegExp(`^${finalPattern}`);
    return regex.test(path);
  } catch {
    return path.startsWith(pattern);
  }
}

function parseRobotsTxt(text: string): {
  groups: Map<string, BotRules>;
  sitemaps: string[];
} {
  const groups = new Map<string, BotRules>();
  const sitemaps: string[] = [];
  let currentAgents: string[] = [];
  let sawRuleSinceAgent = false;

  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const hashIdx = rawLine.indexOf('#');
    const clean = (hashIdx >= 0 ? rawLine.slice(0, hashIdx) : rawLine).trim();
    if (!clean) continue;

    const colonIdx = clean.indexOf(':');
    if (colonIdx === -1) continue;

    const key = clean.slice(0, colonIdx).trim().toLowerCase();
    const value = clean.slice(colonIdx + 1).trim();

    if (key === 'sitemap' && value) {
      sitemaps.push(value);
      continue;
    }

    if (key === 'user-agent') {
      const agent = value.toLowerCase();
      if (sawRuleSinceAgent) {
        currentAgents = [agent];
        sawRuleSinceAgent = false;
      } else {
        currentAgents.push(agent);
      }
      if (!groups.has(agent)) {
        groups.set(agent, { allows: [], disallows: [] });
      }
      continue;
    }

    if (currentAgents.length === 0) continue;

    if (key === 'disallow') {
      sawRuleSinceAgent = true;
      for (const agent of currentAgents) {
        groups.get(agent)!.disallows.push(value);
      }
    } else if (key === 'allow') {
      sawRuleSinceAgent = true;
      for (const agent of currentAgents) {
        groups.get(agent)!.allows.push(value);
      }
    }
  }

  return { groups, sitemaps };
}

function checkAllowedForAgent(
  groups: Map<string, BotRules>,
  pathAndQuery: string,
  agentName: string
): { allowed: boolean; ruleFound: string } {
  const lower = agentName.toLowerCase();
  const specific = groups.get(lower);
  const wildcard = groups.get('*');
  const rules = specific ?? wildcard;
  const sourceLabel = specific ? `User-agent: ${agentName}` : wildcard ? 'User-agent: *' : 'No rule';

  if (!rules) {
    return { allowed: true, ruleFound: 'No blocking rule found' };
  }

  let bestAllow = '';
  let bestDisallow = '';

  for (const a of rules.allows) {
    if (a && matchRule(pathAndQuery, a) && a.length > bestAllow.length) {
      bestAllow = a;
    }
  }
  for (const d of rules.disallows) {
    if (d && matchRule(pathAndQuery, d) && d.length > bestDisallow.length) {
      bestDisallow = d;
    }
  }

  if (!bestDisallow) {
    return {
      allowed: true,
      ruleFound: bestAllow ? `${sourceLabel} — Allow: ${bestAllow}` : `${sourceLabel} — Allowed`,
    };
  }

  if (bestAllow.length >= bestDisallow.length) {
    return {
      allowed: true,
      ruleFound: `${sourceLabel} — Allow: ${bestAllow} (overrides ${bestDisallow})`,
    };
  }

  return {
    allowed: false,
    ruleFound: `${sourceLabel} — Disallow: ${bestDisallow}`,
  };
}

export async function fetchAndParseRobots(
  origin: string
): Promise<RobotsParseResult> {
  const robotsUrl = `${origin}/robots.txt`;
  try {
    const res = await safeFetch(robotsUrl, {
      timeoutMs: 7000,
      accept: 'text/plain,*/*;q=0.8',
      maxBytes: 250_000,
    });

    if (res.status >= 200 && res.status < 300 && res.bodyText.trim().length > 0) {
      // Quick sanity check that it isn't actually an HTML 404 page returned with 200
      const lowerHead = res.bodyText.trim().slice(0, 200).toLowerCase();
      if (lowerHead.startsWith('<!doctype html') || lowerHead.startsWith('<html')) {
        return emptyRobotsResult(false);
      }

      const { groups, sitemaps } = parseRobotsTxt(res.bodyText);
      const aiCrawlers: RobotsAiCrawlerStatus[] = AI_CRAWLERS.map(
        ({ bot, owner }) => {
          const check = checkAllowedForAgent(groups, '/', bot);
          return {
            bot,
            owner,
            allowed: check.allowed,
            ruleFound: check.ruleFound,
          };
        }
      );

      return {
        found: true,
        rawText: res.bodyText,
        sitemaps,
        isPathAllowed: (pathAndQuery: string, userAgent = 'SiteScoreAudit') =>
          checkAllowedForAgent(groups, pathAndQuery, userAgent).allowed,
        aiCrawlers,
      };
    }

    return emptyRobotsResult(false);
  } catch {
    return {
      found: false,
      rawText: '',
      sitemaps: [],
      isPathAllowed: () => true,
      aiCrawlers: AI_CRAWLERS.map(({ bot, owner }) => ({
        bot,
        owner,
        allowed: null,
        ruleFound: 'Could not read robots.txt',
      })),
    };
  }
}

function emptyRobotsResult(found: boolean): RobotsParseResult {
  return {
    found,
    rawText: '',
    sitemaps: [],
    isPathAllowed: () => true,
    aiCrawlers: AI_CRAWLERS.map(({ bot, owner }) => ({
      bot,
      owner,
      allowed: true,
      ruleFound: 'No robots.txt file found (crawlers allowed by default)',
    })),
  };
}
