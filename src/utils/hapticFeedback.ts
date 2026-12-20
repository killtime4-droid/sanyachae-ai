/**
 * Safe Haptic Feedback Utility (navigator.vibrate)
 * Gracefully no-ops on unsupported browsers or devices without throwing.
 */

export function isLowPowerModeActive(): boolean {
  try {
    if (typeof document !== 'undefined' && document.documentElement.getAttribute('data-low-power') === 'on') {
      return true;
    }
    if (typeof localStorage !== 'undefined' && localStorage.getItem('sanyachae_low_power_mode_v1') === 'on') {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function triggerHaptic(pattern: number | number[]): void {
  try {
    if (isLowPowerModeActive()) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Unsupported or blocked by browser policy; ignore silently.
  }
}

export function triggerSafetyHaptic(status?: 'EDIBLE' | 'CAUTION' | 'TOXIC'): void {
  if (status === 'TOXIC') {
    triggerHaptic([120, 60, 120]);
  } else if (status === 'CAUTION') {
    triggerHaptic([80]);
  }
}

export function triggerSuccessHaptic(): void {
  triggerHaptic([30]);
}

export function triggerTapHaptic(): void {
  triggerHaptic(10);
}
