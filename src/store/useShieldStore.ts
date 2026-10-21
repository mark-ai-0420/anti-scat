import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import Engine from '../../modules/anti-scat-engine';
import { DEFAULT_RULES, type Rule, type RuleCategory } from '../data/defaultBlocklist';
import { toNativeRules, normalizeDomain } from '../engine/ruleEngine';
import { fetchRemoteRules } from '../services/remoteSync';

type Status = Awaited<ReturnType<typeof Engine.getStatus>>;
type Activity = { id: string; time: number; domain: string; category: string; layer: string };
type State = {
  hydrated: boolean;
  busy: boolean;
  error: string | null;
  status: Status | null;
  cleanSince: number | null;
  dailyBudget: number;
  customDomains: string[];
  customKeywords: string[];
  enabledCategories: Partial<Record<RuleCategory, boolean>>;
  remoteRules: Rule[];
  activity: Activity[];
  processedEventIds: string[];
  totalBlocked: number;
  sitesBlocked: number;
  adsBlocked: number;
  redirectsBlocked: number;
  refresh: () => Promise<void>;
  toggleShield: () => Promise<void>;
  openAccessibility: () => Promise<void>;
  setCategory: (category: RuleCategory, enabled: boolean) => Promise<void>;
  addDomain: (domain: string) => Promise<void>;
  removeDomain: (domain: string) => Promise<void>;
  addKeyword: (keyword: string) => Promise<void>;
  removeKeyword: (keyword: string) => Promise<void>;
  syncRemote: (url: string) => Promise<void>;
  setDailyBudget: (amount: number) => void;
  lock: (mode: 'cooldown' | 'pin', until?: number, pin?: string) => Promise<void>;
  unlock: (pin?: string) => Promise<void>;
  recordBlock: (event: { id?: string; timestamp?: number; domain?: string; url?: string; category?: string; layer?: string }) => void;
};

type RuleState = Pick<State, 'customDomains' | 'customKeywords' | 'enabledCategories' | 'remoteRules'>;
const locked = (state: State) => state.status?.commitmentLocked === true;
async function nativeSync(state: State) {
  if (state.status?.available) await Engine.updateRules(toNativeRules({ customDomains: state.customDomains, customKeywords: state.customKeywords, enabledCategories: state.enabledCategories, extraRules: state.remoteRules }));
}

export const useShieldStore = create<State>()(persist((set, get) => {
  // Serialize UI rule changes and restore the last working settings if native rejects them.
  async function changeRules(patch: Partial<RuleState>) {
    if (get().busy) return;
    if (locked(get())) {
      set({ error: 'Rules are fixed while commitment is locked.' });
      return;
    }
    const { customDomains, customKeywords, enabledCategories, remoteRules } = get();
    const previous = { customDomains, customKeywords, enabledCategories, remoteRules };
    if ((patch.customDomains?.length ?? customDomains.length) > 1000 || (patch.customKeywords?.length ?? customKeywords.length) > 900) {
      set({ error: 'Custom rule limit reached. Remove an unused rule first.' });
      return;
    }
    set({ ...patch, busy: true, error: null });
    try {
      await nativeSync(get());
    } catch (error) {
      set({ ...previous, error: String(error) });
    } finally {
      set({ busy: false });
    }
  }
  return {
    hydrated: false, busy: false, error: null, status: null,
    cleanSince: null, dailyBudget: 100, customDomains: [], customKeywords: [],
    enabledCategories: {}, remoteRules: [], activity: [], processedEventIds: [],
    totalBlocked: 0, sitesBlocked: 0, adsBlocked: 0, redirectsBlocked: 0,
    refresh: async () => {
      try {
        const status = await Engine.getStatus();
        set({ status });
        if (status.available) {
          for (const event of await Engine.drainBlockEvents()) get().recordBlock(event);
        }
        if (!status.vpnRunning && get().cleanSince) set({ cleanSince: null });
        if (status.available && !status.commitmentLocked && !get().busy) await nativeSync(get());
        if (status.vpnRunning && !get().cleanSince) set({ cleanSince: Date.now() });
      } catch (error) {
        set({ error: String(error) });
      }
    },
    toggleShield: async () => {
      if (get().busy) return;
      set({ busy: true, error: null });
      try {
        if (locked(get())) throw new Error('Commitment is locked. Unlock it in Commitment first.');
        if (get().status?.vpnRunning) {
          const stopped = await Engine.stopVpn();
          if (!stopped) throw new Error('The VPN could not be stopped. Refresh its status.');
          set({ cleanSince: null });
        } else {
          await nativeSync(get());
          const started = await Engine.startVpn();
          if (!started) throw new Error('VPN permission was not granted or protection is unavailable.');
        }
        await get().refresh();
      } catch (error) {
        set({ error: String(error) });
      } finally {
        set({ busy: false });
      }
    },
    openAccessibility: async () => {
      try { await Engine.openAccessibilitySettings(); }
      catch (error) { set({ error: String(error) }); }
    },
    setCategory: (category, enabled) => changeRules({ enabledCategories: { ...get().enabledCategories, [category]: enabled } }),
    addDomain: async input => {
      const domain = normalizeDomain(input);
      if (!domain) { set({ error: 'Enter a valid domain, such as example.com.' }); return; }
      await changeRules({ customDomains: [...new Set([...get().customDomains, domain])] });
    },
    removeDomain: domain => changeRules({ customDomains: get().customDomains.filter(item => item !== domain) }),
    addKeyword: async input => {
      const keyword = input.trim().toLowerCase();
      if (keyword.length < 3 || keyword.length > 100 || /[\u0000-\u001f\u007f]/.test(keyword)) {
        set({ error: 'Enter a URL keyword between 3 and 100 characters.' }); return;
      }
      await changeRules({ customKeywords: [...new Set([...get().customKeywords, keyword])] });
    },
    removeKeyword: keyword => changeRules({ customKeywords: get().customKeywords.filter(item => item !== keyword) }),
    syncRemote: async url => {
      if (get().busy) return;
      if (locked(get())) { set({ error: 'Sync is unavailable while commitment is locked.' }); return; }
      set({ busy: true, error: null });
      const previous = get().remoteRules;
      try {
        const imported = await fetchRemoteRules(url);
        // Keep existing imports so a new source cannot silently remove protection.
        const byIdentity = new Map(previous.map(rule => [JSON.stringify([rule.category, rule.label, rule.domains]), rule]));
        for (const rule of imported) byIdentity.set(JSON.stringify([rule.category, rule.label, rule.domains]), rule);
        const remoteRules = [...byIdentity.values()].map((rule, index) => ({ ...rule, id: `remote-${index}` }));
        if (remoteRules.length > 500 || remoteRules.reduce((count, rule) => count + rule.domains.length, 0) > 45000) {
          throw new Error('Combined remote rules exceed the device limit (500 groups / 45,000 domains).');
        }
        set({ remoteRules });
        await nativeSync(get());
      } catch (error) {
        set({ remoteRules: previous, error: String(error) });
      } finally {
        set({ busy: false });
      }
    },
    setDailyBudget: amount => {
      if (Number.isFinite(amount) && amount >= 0 && amount <= 100000) set({ dailyBudget: amount });
    },
    lock: async (mode, until, pin) => {
      if (get().busy) return;
      set({ busy: true, error: null });
      try {
        if (locked(get())) throw new Error('Unlock the existing commitment before changing it.');
        if (!get().status?.vpnRunning) throw new Error('Enable the native VPN shield before locking commitment.');
        await nativeSync(get());
        await Engine.setCommitmentLock({ mode, until, pin, settingsGuard: true });
        await get().refresh();
      } catch (error) {
        set({ error: String(error) });
      } finally {
        set({ busy: false });
      }
    },
    unlock: async pin => {
      if (get().busy) return;
      set({ busy: true, error: null });
      try {
        await Engine.setCommitmentLock({ mode: 'simple' }, pin);
        await get().refresh();
      } catch (error) {
        set({ error: String(error) });
      } finally {
        set({ busy: false });
      }
    },
    recordBlock: event => {
      if (event.id && get().processedEventIds.includes(event.id)) return;
      let domain = event.domain;
      if (!domain) {
        try { domain = new URL(event.url ?? '').hostname; }
        catch { domain = 'Blocked destination'; }
      }
      const category = event.category ?? 'operators';
      const layer = event.layer ?? 'dns';
      set(state => ({
        processedEventIds: event.id ? [...state.processedEventIds, event.id].slice(-400) : state.processedEventIds,
        totalBlocked: state.totalBlocked + 1,
        sitesBlocked: state.sitesBlocked + (category === 'ads' ? 0 : 1),
        adsBlocked: state.adsBlocked + (category === 'ads' ? 1 : 0),
        redirectsBlocked: state.redirectsBlocked + (layer === 'accessibility' ? 1 : 0),
        activity: [{ id: event.id ?? `${Date.now()}-${state.totalBlocked}`, time: event.timestamp ?? Date.now(), domain: domain!, category, layer }, ...state.activity].slice(0, 50),
      }));
    },
  };
}, {
  name: 'anti-scat-state-v1',
  storage: createJSONStorage(() => AsyncStorage),
  partialize: state => ({
    cleanSince: state.cleanSince, dailyBudget: state.dailyBudget,
    customDomains: state.customDomains, customKeywords: state.customKeywords,
    enabledCategories: state.enabledCategories, remoteRules: state.remoteRules,
    activity: state.activity, processedEventIds: state.processedEventIds, totalBlocked: state.totalBlocked,
    sitesBlocked: state.sitesBlocked, adsBlocked: state.adsBlocked, redirectsBlocked: state.redirectsBlocked,
  }),
  onRehydrateStorage: () => () => { useShieldStore.setState({ hydrated: true }); },
}));
export { DEFAULT_RULES };
