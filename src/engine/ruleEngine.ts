import { BLOCKED_PACKAGES, DEFAULT_RULES, Rule, RuleCategory } from '../data/defaultBlocklist';
export type { Rule, RuleCategory } from '../data/defaultBlocklist';

export interface RuleOptions {
  customDomains?: string[];
  customKeywords?: string[];
  enabledCategories?: Partial<Record<RuleCategory, boolean>>;
  extraRules?: Rule[];
}
export interface RuleMatch {
  blocked: boolean;
  input: string;
  normalizedUrl: string | null;
  domain: string | null;
  category?: RuleCategory;
  tier?: number;
  ruleId?: string;
  reason: string;
  chain: string[];
}
const MAX_URL_LENGTH = 8192;
const REDIRECT_KEYS = new Set(['url', 'u', 'target', 'redirect', 'redirect_url', 'redirect_uri', 'destination', 'dest', 'next', 'to', 'link', 'q']);
const TIERS: Record<RuleCategory, number> = { operators: 1, providers: 2, ads: 3, custom: 1 };

export function parseWebUrl(input: string): URL | null {
  if (!input || input.length > MAX_URL_LENGTH || /[\s\u0000-\u001f\u007f]/.test(input)) return null;
  try {
    const explicitScheme = /^[a-z][a-z\d+.-]*:/i.test(input);
    const url = new URL(explicitScheme ? input : `https://${input}`);
    if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url;
  } catch { return null; }
}

export function normalizeDomain(input: string): string | null {
  const url = parseWebUrl(input.trim().replace(/^\*\./, ''));
  if (!url) return null;
  const domain = url.hostname.toLowerCase().replace(/\.$/, '');
  if (domain.length > 253 || !domain.includes('.') || !domain.split('.').every(label => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(label))) return null;
  return domain;
}

export function getActiveRules(options: RuleOptions = {}): Rule[] {
  const rules = [...DEFAULT_RULES, ...(options.extraRules ?? []), {
    id: 'custom', label: 'Your custom rules', category: 'custom' as const,
    domains: options.customDomains ?? [], keywords: options.customKeywords ?? [],
  }];
  return rules.filter(rule => options.enabledCategories?.[rule.category] !== false);
}

export function toNativeRules(options: RuleOptions = {}) {
  const rules = getActiveRules(options);
  return {
    domains: rules.flatMap(rule => rule.domains.flatMap(domain => {
      const normalized = normalizeDomain(domain);
      return normalized ? [{ domain: normalized, tier: TIERS[rule.category], category: rule.category }] : [];
    })),
    keywords: rules.flatMap(rule => (rule.keywords ?? []).map(keyword => keyword.trim().toLowerCase()).filter(Boolean)),
    keywordRules: rules.flatMap(rule => (rule.keywords ?? []).flatMap(keyword => {
      const normalized = keyword.trim().toLowerCase();
      return normalized ? [{ keyword: normalized, tier: TIERS[rule.category], category: rule.category }] : [];
    })),
    affiliateHeuristics: options.enabledCategories?.ads !== false,
    blockedPackages: options.enabledCategories?.operators === false ? [] : BLOCKED_PACKAGES,
  };
}

export function evaluateUrl(input: string, options: RuleOptions = {}): RuleMatch {
  const initial = parseWebUrl(input.trim());
  const result: RuleMatch = { blocked: false, input, normalizedUrl: initial?.href ?? null, domain: initial ? normalizeDomain(initial.hostname) : null, reason: initial ? 'No active rule matched' : 'Invalid HTTP(S) URL', chain: [] };
  if (!initial || input.length > MAX_URL_LENGTH) return result;
  const pending = [initial];
  const seen = new Set<string>();
  const rules = getActiveRules(options);
  while (pending.length && seen.size < 12) {
    const url = pending.shift()!;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    result.chain.push(url.href);
    const domain = normalizeDomain(url.hostname);
    let decoded = url.href.toLowerCase();
    for (let depth = 0; depth < 3; depth++) {
      try {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      } catch { break; }
    }
    decoded = decoded.toLowerCase();
    for (const rule of rules) {
      const root = rule.domains.find(entry => {
        const normalized = normalizeDomain(entry);
        return normalized && domain && (domain === normalized || domain.endsWith(`.${normalized}`));
      });
      const keyword = rule.keywords?.find(entry => entry.trim() && decoded.includes(entry.trim().toLowerCase()));
      if (root || keyword) return { ...result, blocked: true, domain, category: rule.category, tier: TIERS[rule.category], ruleId: rule.id, reason: root ? `Domain matches ${root} (${rule.label})` : `URL contains ${keyword} (${rule.label})` };
    }
    const query: [string, string][] = [];
    url.searchParams.forEach((value, key) => query.push([key.toLowerCase(), value.toLowerCase()]));
    // Generic affiliate IDs alone are common outside gambling; require registration context.
    if (options.enabledCategories?.ads !== false && /\/(?:register|signup)(?:[/?#]|$)/i.test(url.pathname) && query.some(([key]) => ['agent', 'aff_id', 'affiliate_id'].includes(key))) {
      return { ...result, blocked: true, domain, category: 'ads', tier: 3, ruleId: 'affiliate-registration', reason: 'Affiliate registration redirect' };
    }
    query.forEach(([key, value]) => {
      if (!REDIRECT_KEYS.has(key)) return;
      let candidate = value;
      for (let depth = 0; depth < 3; depth++) {
        const nested = parseWebUrl(candidate);
        if (nested && candidate.includes('.')) { pending.push(nested); break; }
        try {
          const next = decodeURIComponent(candidate);
          if (next === candidate) break;
          candidate = next;
        } catch { break; }
      }
    });
  }
  return result;
}

export function evaluateRedirectChain(urls: string[], options: RuleOptions = {}): RuleMatch[] {
  return urls.slice(0, 32).map(url => evaluateUrl(url, options));
}
