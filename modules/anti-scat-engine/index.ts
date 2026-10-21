import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface NativeRules {
  domains: Array<{ domain: string; tier: number; category: string }>;
  keywords: string[];
  keywordRules?: Array<{ keyword: string; tier: number; category: string }>;
  affiliateHeuristics?: boolean;
  blockedPackages: string[];
}
export interface CommitmentOptions {
  mode: 'simple' | 'cooldown' | 'pin';
  until?: number;
  pin?: string;
  settingsGuard?: boolean;
}
export interface EngineStatus {
  available: boolean;
  vpnRunning: boolean;
  accessibilityEnabled: boolean;
  commitmentLocked: boolean;
  commitmentMode: CommitmentOptions['mode'];
  commitmentUntil?: number;
  settingsGuard: boolean;
  reason?: string;
}
export interface BlockEvent {
  id?: string;
  domain: string;
  tier: number;
  category: string;
  layer: 'dns' | 'accessibility';
  timestamp: number;
}
interface NativeEngine {
  getStatus(): Promise<EngineStatus>;
  drainBlockEvents(): Promise<BlockEvent[]>;
  startVpn(): Promise<boolean>;
  stopVpn(): Promise<boolean>;
  isVpnRunning(): Promise<boolean>;
  isAccessibilityEnabled(): Promise<boolean>;
  openAccessibilitySettings(): Promise<void>;
  updateRules(rules: NativeRules): Promise<void>;
  setCommitmentLock(options: CommitmentOptions, unlockPin?: string): Promise<void>;
}
const native = Platform.OS === 'android'
  ? requireOptionalNativeModule<NativeEngine & { addListener(event: 'onBlockEvent', listener: (event: BlockEvent) => void): { remove(): void } }>('AntiScatEngine') : null;
const unavailable = async (): Promise<never> => {
  throw new Error('Protection requires an Android development build. Simulator remains available.');
};
const fallback: NativeEngine = {
  getStatus: async () => ({ available: false, vpnRunning: false, accessibilityEnabled: false,
    commitmentLocked: false, commitmentMode: 'simple', settingsGuard: false,
    reason: 'Native protection requires an Android development build; this platform supports the simulator.' }),
  drainBlockEvents: async () => [],
  startVpn: async () => false,
  stopVpn: async () => false,
  isVpnRunning: async () => false,
  isAccessibilityEnabled: async () => false,
  openAccessibilitySettings: unavailable,
  updateRules: unavailable,
  setCommitmentLock: unavailable,
};
const engine: NativeEngine = native ?? fallback;
export const getStatus = () => engine.getStatus();
export const drainBlockEvents = () => engine.drainBlockEvents();
export const startVpn = () => engine.startVpn();
export const stopVpn = () => engine.stopVpn();
export const isVpnRunning = () => engine.isVpnRunning();
export const isAccessibilityEnabled = () => engine.isAccessibilityEnabled();
export const openAccessibilitySettings = () => engine.openAccessibilitySettings();
export const updateRules = (rules: NativeRules) => engine.updateRules(rules);
export const setCommitmentLock = (options: CommitmentOptions, unlockPin?: string) =>
  engine.setCommitmentLock(options, unlockPin);
export function addBlockListener(listener: (event: BlockEvent) => void): () => void {
  if (!native) return () => undefined;
  const subscription = native.addListener('onBlockEvent', listener);
  return () => subscription.remove();
}
export default engine;
