// Adaptive performance tiering so the game runs silky-smooth on modest phones
// and crisp at full fidelity on flagship 90Hz/120Hz devices.

export type QualityTier = 'low' | 'medium' | 'high';

export interface PerformanceProfile {
  tier: QualityTier;
  maxDpr: number;
  maxParticles: number;
  maxRaindrops: number;
  maxFireflies: number;
  maxStars: number;
  enableAurora: boolean;
  enableLeafSway: boolean;
  enableGlowShadows: boolean;
}

export const PERFORMANCE_PROFILES: Record<QualityTier, PerformanceProfile> = {
  low: {
    tier: 'low',
    maxDpr: 1.15,
    maxParticles: 24,
    maxRaindrops: 22,
    maxFireflies: 8,
    maxStars: 14,
    enableAurora: false,
    enableLeafSway: false,
    enableGlowShadows: false,
  },
  medium: {
    tier: 'medium',
    maxDpr: 1.5,
    maxParticles: 52,
    maxRaindrops: 36,
    maxFireflies: 12,
    maxStars: 22,
    enableAurora: true,
    enableLeafSway: true,
    enableGlowShadows: false,
  },
  high: {
    tier: 'high',
    maxDpr: 2.0,
    maxParticles: 84,
    maxRaindrops: 54,
    maxFireflies: 18,
    maxStars: 32,
    enableAurora: true,
    enableLeafSway: true,
    enableGlowShadows: true,
  },
};

export function detectInitialQualityTier(): QualityTier {
  if (typeof navigator === 'undefined') return 'high';

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const ua = navigator.userAgent.toLowerCase();
  const isMobile = /android|iphone|ipad|ipod|mobile/.test(ua);

  if (prefersReducedMotion) return 'low';
  if ((typeof mem === 'number' && mem <= 2) || cores <= 2) {
    return 'low';
  }
  if ((typeof mem === 'number' && mem <= 4) || (isMobile && cores <= 4)) {
    return 'medium';
  }
  return 'high';
}

export class AdaptiveFrameMonitor {
  private slowFrames = 0;
  private sampleCount = 0;
  private tier: QualityTier;

  constructor(initialTier: QualityTier) {
    this.tier = initialTier;
  }

  public getTier(): QualityTier {
    return this.tier;
  }

  public getProfile(): PerformanceProfile {
    return PERFORMANCE_PROFILES[this.tier];
  }

  // Called once per animation frame with raw frame delta in ms.
  // Automatically steps down visual density if a modest phone sustains frame times > 26ms (~38fps).
  public sample(frameMs: number): QualityTier | null {
    // Ignore tab-switch spikes
    if (frameMs > 120 || frameMs <= 0) return null;

    this.sampleCount += 1;
    if (frameMs > 26) {
      this.slowFrames += 1;
    }

    if (this.sampleCount >= 90) {
      const slowRatio = this.slowFrames / this.sampleCount;
      this.sampleCount = 0;
      this.slowFrames = 0;

      if (slowRatio > 0.35 && this.tier !== 'low') {
        this.tier = this.tier === 'high' ? 'medium' : 'low';
        return this.tier;
      }
    }

    return null;
  }
}
