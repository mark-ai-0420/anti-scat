jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) } }));
jest.mock('../modules/anti-scat-engine', () => ({ __esModule: true, default: { getStatus: jest.fn(), drainBlockEvents: jest.fn(async () => []), updateRules: jest.fn(async () => undefined), startVpn: jest.fn(), stopVpn: jest.fn(), setCommitmentLock: jest.fn(), openAccessibilitySettings: jest.fn() } }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import Engine from '../modules/anti-scat-engine';
import { useShieldStore } from '../src/store/useShieldStore';
const status: Awaited<ReturnType<typeof Engine.getStatus>> = { available: true, vpnRunning: true, accessibilityEnabled: false, commitmentLocked: false, commitmentMode: 'simple', commitmentUntil: 0, settingsGuard: false };
const initial = useShieldStore.getState();
beforeEach(() => { jest.clearAllMocks(); useShieldStore.setState(initial, true); (Engine.getStatus as jest.Mock).mockResolvedValue(status); (Engine.updateRules as jest.Mock).mockResolvedValue(undefined); });
test('locked rules refuse changes and locked shield refuses disable', async () => {
  useShieldStore.setState({ status: { ...status, commitmentLocked: true } });
  await useShieldStore.getState().setCategory('operators', false);
  await useShieldStore.getState().addDomain('new.test');
  await useShieldStore.getState().removeDomain('new.test');
  await useShieldStore.getState().syncRemote('https://raw.githubusercontent.com/a.json');
  await useShieldStore.getState().toggleShield();
  expect(useShieldStore.getState().enabledCategories).toEqual({});
  expect(useShieldStore.getState().customDomains).toEqual([]);
  expect(Engine.updateRules).not.toHaveBeenCalled();
  expect(Engine.stopVpn).not.toHaveBeenCalled();
});
test('failed native synchronization rolls back custom domains and category state', async () => {
  useShieldStore.setState({ status });
  (Engine.updateRules as jest.Mock).mockRejectedValue(new Error('Native failed'));
  await useShieldStore.getState().addDomain('new.test');
  await useShieldStore.getState().setCategory('ads', false);
  expect(useShieldStore.getState().customDomains).toEqual([]);
  expect(useShieldStore.getState().enabledCategories).toEqual({});
  expect(useShieldStore.getState().error).toContain('Native failed');
});
test('commitment requires running native VPN and never persists accountability PIN', async () => {
  await useShieldStore.getState().lock('pin', undefined, '123456');
  expect(Engine.setCommitmentLock).not.toHaveBeenCalled();
  useShieldStore.setState({ status });
  await useShieldStore.getState().lock('pin', undefined, '123456');
  expect(Engine.setCommitmentLock).toHaveBeenCalledWith({ mode: 'pin', until: undefined, pin: '123456', settingsGuard: true });
  const writes = (AsyncStorage.setItem as jest.Mock).mock.calls.map(call => call[1]);
  expect(writes.length).toBeGreaterThan(0);
  expect(writes.join()).not.toContain('123456');
  expect(writes.join()).not.toContain('commitmentLocked');
});
test('activity stores hostname only, bounds feed, and separates redirect statistics', () => {
  for(let i=0;i<60;i++) useShieldStore.getState().recordBlock({ url: 'https://example.test/private?secret=value', category: 'ads', layer: 'accessibility' });
  const state = useShieldStore.getState();
  expect(state.totalBlocked).toBe(60);
  expect(state.adsBlocked).toBe(60);
  expect(state.redirectsBlocked).toBe(60);
  expect(state.sitesBlocked).toBe(0);
  expect(state.activity).toHaveLength(50);
  expect(state.activity[0].domain).toBe('example.test');
});
test('refresh trusts native status and clears streak when protection is off', async () => {
  useShieldStore.setState({ cleanSince: 1, status: null });
  (Engine.getStatus as jest.Mock).mockResolvedValue({ ...status, available: false, vpnRunning: false });
  await useShieldStore.getState().refresh();
  expect(useShieldStore.getState().status?.vpnRunning).toBe(false);
  expect(useShieldStore.getState().cleanSince).toBeNull();
  expect(Engine.startVpn).not.toHaveBeenCalled();
});
test('native unlock rejection preserves the authoritative lock', async () => {
  useShieldStore.setState({ status: { ...status, commitmentLocked: true, commitmentMode: 'pin' } });
  (Engine.setCommitmentLock as jest.Mock).mockRejectedValueOnce(new Error('Incorrect PIN'));
  await useShieldStore.getState().unlock('wrong-pin');
  expect(useShieldStore.getState().status?.commitmentLocked).toBe(true);
  expect(useShieldStore.getState().error).toContain('Incorrect PIN');
  expect(useShieldStore.getState().busy).toBe(false);
});
test('drained native backlog is deduplicated against live events', async () => {
  const event = { id: 'native-event-1', domain: 'bingoplus.com', timestamp: 123, tier: 1, category: 'operators', layer: 'dns' };
  (Engine.drainBlockEvents as jest.Mock).mockResolvedValue([event]);
  useShieldStore.getState().recordBlock(event);
  await useShieldStore.getState().refresh();
  await useShieldStore.getState().refresh();
  expect(useShieldStore.getState().totalBlocked).toBe(1);
  expect(useShieldStore.getState().activity[0]).toMatchObject({ id: 'native-event-1', time: 123 });
});
