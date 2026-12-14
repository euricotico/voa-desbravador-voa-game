import { StagePalette, WeatherType } from './levels';

export const DAY_NIGHT_CYCLE_PIPES = 50;

export interface DayNightState {
  phase: number; // 0..1 repeating cycle
  nightFactor: number; // 0 (bright day) .. 1 (deep cool night)
  coolFactor: number; // 0 (warm daylight objects) .. 1 (cool moonlit objects)
  label: string;
  palette: StagePalette;
  weather: WeatherType;
  cacheKey: string;
}

interface CycleKeyframe {
  t: number;
  coolFactor: number;
  palette: StagePalette;
}

const KEYFRAMES: CycleKeyframe[] = [
  {
    // 0.00 — Bright sunny morning (warm daylight)
    t: 0.0,
    coolFactor: 0.0,
    palette: {
      skyTop: '#56CCF2',
      skyMid: '#A9E4F9',
      skyBottom: '#E8F8DC',
      orbColor: '#FFF59D',
      orbGlow: 'rgba(255, 245, 157, 0.55)',
      hillFar: '#95D5B2',
      hillNear: '#74C69D',
      waterTop: '#48BFE3',
      waterBottom: '#2B8FB5',
      pipeLight: '#74C69D',
      pipeMid: '#40916C',
      pipeDark: '#2D6A4F',
      nightFactor: 0.0,
    },
  },
  {
    // 0.22 — Golden late afternoon / sunset
    t: 0.22,
    coolFactor: 0.22,
    palette: {
      skyTop: '#4769A8',
      skyMid: '#DF8B6B',
      skyBottom: '#FDE1A0',
      orbColor: '#FED7AA',
      orbGlow: 'rgba(251, 146, 60, 0.52)',
      hillFar: '#5D7B6F',
      hillNear: '#3D5E52',
      waterTop: '#3C6E85',
      waterBottom: '#1F425C',
      pipeLight: '#6BB8A8',
      pipeMid: '#2F7A70',
      pipeDark: '#1E4F4C',
      nightFactor: 0.28,
    },
  },
  {
    // 0.42 — Cool indigo twilight
    t: 0.42,
    coolFactor: 0.68,
    palette: {
      skyTop: '#1E2A54',
      skyMid: '#3B4D84',
      skyBottom: '#7E93BE',
      orbColor: '#E2E8F0',
      orbGlow: 'rgba(186, 230, 253, 0.42)',
      hillFar: '#334E68',
      hillNear: '#1E344B',
      waterTop: '#244A6E',
      waterBottom: '#12263F',
      pipeLight: '#5EEAD4',
      pipeMid: '#0F766E',
      pipeDark: '#134E4A',
      nightFactor: 0.66,
    },
  },
  {
    // 0.64 — Deep cool starlit night
    t: 0.64,
    coolFactor: 1.0,
    palette: {
      skyTop: '#090E1D',
      skyMid: '#152248',
      skyBottom: '#233B6B',
      orbColor: '#F8FAFC',
      orbGlow: 'rgba(147, 197, 253, 0.42)',
      hillFar: '#1B2D4A',
      hillNear: '#0F1C33',
      waterTop: '#132B4C',
      waterBottom: '#081226',
      pipeLight: '#67E8F9',
      pipeMid: '#0E7490',
      pipeDark: '#164E63',
      nightFactor: 1.0,
    },
  },
  {
    // 0.84 — Crisp cool dawn
    t: 0.84,
    coolFactor: 0.58,
    palette: {
      skyTop: '#1E3A5F',
      skyMid: '#3B82A6',
      skyBottom: '#BAE6FD',
      orbColor: '#F0F9FF',
      orbGlow: 'rgba(186, 230, 253, 0.48)',
      hillFar: '#3D7280',
      hillNear: '#275361',
      waterTop: '#2B7A9E',
      waterBottom: '#164766',
      pipeLight: '#7DD3FC',
      pipeMid: '#0284C7',
      pipeDark: '#0C4A6E',
      nightFactor: 0.45,
    },
  },
  {
    // 1.00 — Wraps seamlessly back to bright morning
    t: 1.0,
    coolFactor: 0.0,
    palette: {
      skyTop: '#56CCF2',
      skyMid: '#A9E4F9',
      skyBottom: '#E8F8DC',
      orbColor: '#FFF59D',
      orbGlow: 'rgba(255, 245, 157, 0.55)',
      hillFar: '#95D5B2',
      hillNear: '#74C69D',
      waterTop: '#48BFE3',
      waterBottom: '#2B8FB5',
      pipeLight: '#74C69D',
      pipeMid: '#40916C',
      pipeDark: '#2D6A4F',
      nightFactor: 0.0,
    },
  },
];

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function lerpHexColor(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const bl = Math.round(b1 + (b2 - b1) * clamped);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

function parseRgba(rgba: string): [number, number, number, number] {
  const match = rgba.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (!match) return [255, 255, 255, 0.4];
  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    match[4] !== undefined ? Number(match[4]) : 1,
  ];
}

function lerpRgba(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1, a1] = parseRgba(a);
  const [r2, g2, b2, a2] = parseRgba(b);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const bl = Math.round(b1 + (b2 - b1) * clamped);
  const alpha = (a1 + (a2 - a1) * clamped).toFixed(3);
  return `rgba(${r}, ${g}, ${bl}, ${alpha})`;
}

function getTimeOfDayLabel(phase: number): string {
  if (phase < 0.16 || phase >= 0.92) return 'Dia';
  if (phase < 0.34) return 'Entardecer';
  if (phase < 0.52) return 'Crepúsculo';
  if (phase < 0.78) return 'Noite';
  return 'Amanhecer';
}

const DAY_NIGHT_CACHE: Array<DayNightState | undefined> = new Array(DAY_NIGHT_CYCLE_PIPES);

/**
 * Computes the continuous Endless Mode Day/Night cycle visuals from the player's score.
 * Background gradually darkens and pipes/hills/ground shift smoothly toward cool tones
 * as score rises, then cycles cleanly through cool dawn back into day.
 * Results are cached per discrete step (0..49) for zero per-frame allocations.
 */
export function computeEndlessDayNight(score: number): DayNightState {
  const safeScore = Math.floor(Math.max(0, score));
  const stepIndex = safeScore % DAY_NIGHT_CYCLE_PIPES;
  const cached = DAY_NIGHT_CACHE[stepIndex];
  if (cached) {
    return cached;
  }

  const phase = stepIndex / DAY_NIGHT_CYCLE_PIPES;

  let prev = KEYFRAMES[0];
  let next = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (phase >= KEYFRAMES[i].t && phase <= KEYFRAMES[i + 1].t) {
      prev = KEYFRAMES[i];
      next = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.t - prev.t);
  const localT = (phase - prev.t) / span;
  // Smoothstep easing between keyframes for silky transitions
  const smoothT = localT * localT * (3 - 2 * localT);

  const pA = prev.palette;
  const pB = next.palette;
  const nightFactor = pA.nightFactor + (pB.nightFactor - pA.nightFactor) * smoothT;
  const coolFactor = prev.coolFactor + (next.coolFactor - prev.coolFactor) * smoothT;

  const palette: StagePalette = {
    skyTop: lerpHexColor(pA.skyTop, pB.skyTop, smoothT),
    skyMid: lerpHexColor(pA.skyMid, pB.skyMid, smoothT),
    skyBottom: lerpHexColor(pA.skyBottom, pB.skyBottom, smoothT),
    orbColor: lerpHexColor(pA.orbColor, pB.orbColor, smoothT),
    orbGlow: lerpRgba(pA.orbGlow, pB.orbGlow, smoothT),
    hillFar: lerpHexColor(pA.hillFar, pB.hillFar, smoothT),
    hillNear: lerpHexColor(pA.hillNear, pB.hillNear, smoothT),
    waterTop: lerpHexColor(pA.waterTop, pB.waterTop, smoothT),
    waterBottom: lerpHexColor(pA.waterBottom, pB.waterBottom, smoothT),
    pipeLight: lerpHexColor(pA.pipeLight, pB.pipeLight, smoothT),
    pipeMid: lerpHexColor(pA.pipeMid, pB.pipeMid, smoothT),
    pipeDark: lerpHexColor(pA.pipeDark, pB.pipeDark, smoothT),
    nightFactor,
  };

  let weather: WeatherType = 'clear';
  if (nightFactor >= 0.85) {
    weather = 'aurora';
  } else if (nightFactor >= 0.5) {
    weather = 'fireflies';
  }

  const computed: DayNightState = {
    phase,
    nightFactor,
    coolFactor,
    label: getTimeOfDayLabel(phase),
    palette,
    weather,
    cacheKey: `endless_${stepIndex}`,
  };
  DAY_NIGHT_CACHE[stepIndex] = computed;
  return computed;
}
