export interface CommitmentState { mode: 'simple' | 'cooldown' | 'pin'; until?: number | null }
export function isCommitmentLocked(state: CommitmentState, now = Date.now()): boolean {
  return state.mode === 'pin' || (state.mode === 'cooldown' && typeof state.until === 'number' && state.until > now);
}
