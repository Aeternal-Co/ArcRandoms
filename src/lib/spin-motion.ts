export type SpinMotion = 'system' | 'full' | 'skip';
export function isSpinMotion(value: unknown): value is SpinMotion {
  return value === 'system' || value === 'full' || value === 'skip';
}
export function shouldSkipSpins(preference: SpinMotion, systemReducesMotion: boolean): boolean {
  return preference === 'skip' || (preference === 'system' && systemReducesMotion);
}
