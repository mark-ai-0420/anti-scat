import { fetchRemoteRules, validateRemoteRules } from '../src/services/remoteSync';
const rule = { label: 'Remote', category: 'operators', domains: ['*.example.test', 'example.test'] };
afterEach(() => jest.restoreAllMocks());
test('validates bounded data-only remote rules and deduplicates', () => {
  expect(validateRemoteRules([rule])).toEqual([{ id: 'remote-0', label: 'Remote', category: 'operators', domains: ['example.test'] }]);
  for (const value of [null, Array(501).fill(rule), [null], [{}], [{ ...rule, category: 'unknown' }], [{ ...rule, keywords: ['.*'] }], [{ ...rule, pattern: '.*' }], [{ ...rule, label: '' }], [{ ...rule, domains: ['https://example.test/'] }], [{ ...rule, domains: ['a..test'] }], [{ ...rule, domains: [5] }]]) expect(() => validateRemoteRules(value)).toThrow();
});
test.each(['bad', 'http://raw.githubusercontent.com/u/r/main/a.json', 'https://example.com/a.json', 'https://user@raw.githubusercontent.com/a.json', 'https://raw.githubusercontent.com/a.txt', 'https://raw.githubusercontent.com:444/a.json'])('rejects unapproved source %s', async source => expect(fetchRemoteRules(source)).rejects.toThrow());
test('fetches GitHub data with redirect rejection and cleans up errors', async () => {
  const mock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, headers: new Headers(), text: async () => JSON.stringify([rule]) } as Response);
  await expect(fetchRemoteRules('https://raw.githubusercontent.com/u/r/main/a.json')).resolves.toHaveLength(1);
  expect(mock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ redirect: 'error' }));
  mock.mockResolvedValueOnce({ ok: false, status: 503 } as Response);
  await expect(fetchRemoteRules('https://raw.githubusercontent.com/a.json')).rejects.toThrow('503');
  mock.mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-length': '600000' }) } as Response);
  await expect(fetchRemoteRules('https://raw.githubusercontent.com/a.json')).rejects.toThrow('512 KB');
  mock.mockResolvedValueOnce({ ok: true, headers: new Headers(), text: async () => 'x'.repeat(512001) } as Response);
  await expect(fetchRemoteRules('https://raw.githubusercontent.com/a.json')).rejects.toThrow('512 KB');
});
