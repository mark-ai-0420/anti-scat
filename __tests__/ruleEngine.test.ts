import { evaluateRedirectChain, evaluateUrl, getActiveRules, normalizeDomain, parseWebUrl, toNativeRules } from '../src/engine/ruleEngine';
import { isCommitmentLocked } from '../src/engine/commitment';

describe('web URL trust boundary', () => {
  test.each(['', 'a b.com', 'javascript:alert(1)', 'https://', 'https://user:pass@bingoplus.com', 'https://a.com/\u0000', 'x'.repeat(8193)])('rejects %s', value => expect(parseWebUrl(value)).toBeNull());
  test.each(['localhost', '-invalid.com', 'a..com', `${'a'.repeat(64)}.com`, `${'abc.'.repeat(64)}com`])('rejects invalid root %s', value => expect(normalizeDomain(value)).toBeNull());
  test('normalizes canonical hosts and wildcard roots', () => {
    expect(normalizeDomain(' *.BINGOPLUS.com. ')).toBe('bingoplus.com');
    expect(normalizeDomain('https://例子.com')).toMatch(/^xn--/);
    expect(normalizeDomain('javascript:example.com')).toBeNull();
    expect(parseWebUrl('example.com')?.protocol).toBe('https:');
  });
});

describe('three-tier rules', () => {
  test.each([
    ['https://bingoplus.com', 1], ['https://cdn.747.live/x', 1], ['https://pg-nmga.com/game', 2], ['https://cdn.jiligames.com', 2],
    ['https://play.pragmaticplay.net', 2], ['https://fachaigaming.com', 2], ['https://popcash.net/ad', 3],
    ['https://unlisted.example/scatter-bonus', 3], ['https://new.example/?agent_id=5', 3], ['https://new.example/free-100-gcash', 3],
    ['https://new.example/pg-slot', 3], ['https://new.example/jili-slot', 3], ['https://new.example/register?agent=12', 3], ['https://new.example/signup?aff_id=2', 3],
  ])('blocks %s at tier %s', (url, tier) => expect(evaluateUrl(url)).toMatchObject({ blocked: true, tier }));
  test.each(['https://notbingoplus.com', 'https://bingoplus.com.example.org', 'https://example.org/?aff_id=2', 'https://example.org/agent', 'https://example.org/?text=bingoplus.com'])('allows boundary-safe %s', url => expect(evaluateUrl(url).blocked).toBe(false));
  test('invalid URLs report diagnostics', () => expect(evaluateUrl('javascript:alert(1)')).toMatchObject({ blocked: false, domain: null, normalizedUrl: null, reason: 'Invalid HTTP(S) URL', chain: [] }));
  test('rejects oversized input even with outer whitespace', () => expect(evaluateUrl(' '.repeat(8200) + 'a.com').blocked).toBe(false));
  test('respects category switches, custom rules, keyword casing and remote roots', () => {
    expect(evaluateUrl('bingoplus.com', { enabledCategories: { operators: false } }).blocked).toBe(false);
    expect(evaluateUrl('new.example/register?agent=1', { enabledCategories: { ads: false } }).blocked).toBe(false);
    expect(evaluateUrl('a.test', { customDomains: ['invalid', 'a.test'] })).toMatchObject({ blocked: true, category: 'custom' });
    expect(evaluateUrl('https://safe.test/BONUS', { customKeywords: ['', ' bonus '] })).toMatchObject({ blocked: true, category: 'custom' });
    expect(evaluateUrl('https://safe.test/', { customKeywords: [''] }).blocked).toBe(false);
    expect(evaluateUrl('remote.test', { extraRules: [{ id: 'remote', label: 'Remote', category: 'operators', domains: ['remote.test'] }] }).ruleId).toBe('remote');
    expect(getActiveRules().length).toBeGreaterThan(0);
    expect(getActiveRules({ enabledCategories: { custom: false } }).some(rule => rule.category === 'custom')).toBe(false);
  });
  test('native synchronization sanitizes domains and honors category controls', () => {
    const rules = toNativeRules({ customDomains: ['HTTPS://CUSTOM.TEST/path', 'bad'], customKeywords: [' Hi ', ''], enabledCategories: { operators: false } });
    expect(rules.domains).toContainEqual({ domain: 'custom.test', tier: 1, category: 'custom' });
    expect(rules.keywords).toContain('hi');
    expect(rules.keywordRules).toContainEqual({ keyword: 'hi', tier: 1, category: 'custom' });
    expect(rules.keywordRules).toContainEqual({ keyword: 'agent_id=', tier: 3, category: 'ads' });
    expect(rules.affiliateHeuristics).toBe(true);
    expect(toNativeRules({ enabledCategories: { ads: false } }).affiliateHeuristics).toBe(false);
    expect(rules.blockedPackages).toEqual([]);
    expect(toNativeRules().blockedPackages.length).toBeGreaterThan(0);
  });
});

describe('redirect inspection is decoded and bounded', () => {
  test.each([
    'https://mirror.example/%53%43%41%54%54%45%52%2D%42%4F%4E%55%53',
    'https://mirror.example/%53c%41t%54er-bonus',
    'https://mirror.example/%2553%2543%2541%2554%2554%2545%2552%252D%2542%254F%254E%2555%2553',
    'https://mirror.example/%252553%252543%252541%252554%252554%252545%252552%25252D%252542%25254F%25254E%252555%252553',
    'https://mirror.example/?%41%47%45%4E%54%5F%49%44=2',
    'https://safe.test/?%55%52%4C=https%3A%2F%2Fmirror.example%2F%2553%2543%2541%2554%2554%2545%2552%252D%2542%254F%254E%2555%2553',
  ])('blocks uppercase and mixed-case encoded keywords in %s', url => {
    expect(evaluateUrl(url)).toMatchObject({ blocked: true, category: 'ads', tier: 3 });
    expect(evaluateUrl(url, { enabledCategories: { ads: false } }).blocked).toBe(false);
  });
  test.each(['AGENT', 'Aff_Id', '%41%46%46%49%4C%49%41%54%45%5F%49%44'])('normalizes affiliate query key %s', key => {
    expect(evaluateUrl(`https://mirror.example/register?${key}=2`)).toMatchObject({ blocked: true, ruleId: 'affiliate-registration' });
    expect(evaluateUrl(`https://mirror.example/?${key}=2`).blocked).toBe(false);
  });
  test('follows encoded uppercase redirect keys and nested destinations', () => {
    expect(evaluateUrl('https://safe.test/?%55%52%4C=https%253A%252F%252FBINGOPLUS.COM')).toMatchObject({ blocked: true, tier: 1, domain: 'bingoplus.com' });
  });
  test('finds nested Facebook and TikTok wrapper destinations', () => {
    const target = 'https://bingoplus.com/play';
    const wrapper = `https://l.facebook.com/l.php?u=${encodeURIComponent(`https://safe.test/?redirect_url=${encodeURIComponent(target)}`)}`;
    expect(evaluateUrl(wrapper)).toMatchObject({ blocked: true, tier: 1, domain: 'bingoplus.com' });
    expect(evaluateUrl(`https://tiktok.com/?url=${encodeURIComponent(encodeURIComponent(target))}`).blocked).toBe(true);
  });
  test('handles repeated destinations, invalid percent escapes, and non-URL values', () => {
    expect(evaluateUrl('https://safe.test/?url=https://safe.test/&next=https://safe.test/').blocked).toBe(false);
    expect(evaluateUrl('https://safe.test/%XX?url=%XY&to=abc&target=abc%2520&link=thing%252Etest').blocked).toBe(false);
    expect(evaluateUrl('https://safe.test/?ignored=https://bingoplus.com').blocked).toBe(false);
    expect(evaluateUrl('https://safe.test/?url=not%252Eexample%252F%2525QQ').blocked).toBe(false);
  });
  test('stops expansive chains and limits explicit simulations', () => {
    const url = 'https://safe.test/?' + Array.from({ length: 20 }, (_, index) => `url=https://safe${index}.test`).join('&');
    expect(evaluateUrl(url).chain).toHaveLength(12);
    expect(evaluateRedirectChain(Array(40).fill('safe.test'))).toHaveLength(32);
    expect(evaluateRedirectChain(['bingoplus.com'], { enabledCategories: { operators: false } })[0].blocked).toBe(false);
  });
});

test('commitment helper uses exact expiration boundary', () => {
  expect(isCommitmentLocked({ mode: 'simple' }, 1)).toBe(false);
  expect(isCommitmentLocked({ mode: 'pin' }, 1)).toBe(true);
  expect(isCommitmentLocked({ mode: 'cooldown' }, 1)).toBe(false);
  expect(isCommitmentLocked({ mode: 'cooldown', until: 2 }, 1)).toBe(true);
  expect(isCommitmentLocked({ mode: 'cooldown', until: 2 }, 2)).toBe(false);
  expect(isCommitmentLocked({ mode: 'cooldown', until: Date.now() - 1 })).toBe(false);
});
