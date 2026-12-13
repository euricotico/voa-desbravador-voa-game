// Lightweight, safe Vibration API wrapper for tactile mobile feedback

const JUMP_COOLDOWN_MS = 45;

class HapticEngine {
  private lastJumpAt = 0;
  private readonly reducedMotion: boolean;

  constructor() {
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private vibrate(pattern: number | number[]): void {
    if (this.reducedMotion) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors in restricted browsers/iframes
    }
  }

  // Ultra-light 10ms tactile pulse when the duckling flaps
  public jump(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastJumpAt < JUMP_COOLDOWN_MS) return;
    this.lastJumpAt = now;
    this.vibrate(10);
  }

  // Cheerful double pulse for Specialty Badges, Desbravadores Emblem, or Insígnia de Excelência
  public celebrate(): void {
    this.vibrate([16, 40, 26]);
  }

  // Subtle short impact vibration on collision
  public hit(): void {
    this.vibrate(28);
  }
}

export const haptics = new HapticEngine();
