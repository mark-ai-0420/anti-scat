import { Rule, RuleCategory } from '../data/defaultBlocklist';
import { normalizeDomain } from '../engine/ruleEngine';
const CATEGORIES: RuleCategory[] = ['operators', 'providers', 'ads', 'custom'];
const MAX_BYTES = 512_000;

export function validateRemoteRules(value: unknown): Rule[] {
  if (!Array.isArray(value) || value.length > 500) throw new Error('Expected at most 500 domain rules');
  return value.map((item: unknown, index) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid remote rule');
    const rule = item as Record<string, unknown>;
    if (!CATEGORIES.includes(rule.category as RuleCategory) || !Array.isArray(rule.domains) || rule.domains.length > 1000 || typeof rule.label !== 'string' || rule.label.length > 100 || !rule.label.trim() || rule.keywords !== undefined || rule.pattern !== undefined) throw new Error('Remote rules must contain labeled domains only');
    const domains = rule.domains.map((domain: unknown) => {
      if (typeof domain !== 'string' || !/^(?:\*\.)?[a-z\d.-]+$/i.test(domain) || !normalizeDomain(domain)) throw new Error('Invalid remote domain');
      return normalizeDomain(domain)!;
    });
    return { id: `remote-${index}`, label: rule.label, category: rule.category as RuleCategory, domains: [...new Set(domains)] };
  });
}

export async function fetchRemoteRules(source: string): Promise<Rule[]> {
  let url: URL;
  try { url = new URL(source); } catch { throw new Error('Enter a raw.githubusercontent.com HTTPS JSON URL'); }
  if (url.protocol !== 'https:' || url.hostname !== 'raw.githubusercontent.com' || url.port || url.username || url.password || !url.pathname.endsWith('.json')) throw new Error('Only raw.githubusercontent.com HTTPS JSON URLs are supported');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url.href, { signal: controller.signal, redirect: 'error', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Sync failed: HTTP ${response.status}`);
    if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('Remote list exceeds 512 KB');
    const body = await response.text();
    if (body.length > MAX_BYTES) throw new Error('Remote list exceeds 512 KB');
    return validateRemoteRules(JSON.parse(body) as unknown);
  } finally { clearTimeout(timeout); }
}
