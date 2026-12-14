import { computeEndlessDayNight, lerpHexColor } from './dayNight';
import {
  drawSpecialtyPatchToContext,
  SPECIALTY_BADGES,
  SpecialtyId,
} from './desbravadores';
import { getLevelConfig, StagePalette, WeatherType } from './levels';
import { PerformanceProfile } from './perf';
import {
  CollectiblePickup,
  DESBRAVADORES_LOGO_URL,
  GameWorld,
  GROUND_HEIGHT,
  PIPE_CAP_HEIGHT,
  PIPE_CAP_OVERHANG,
  PIPE_WIDTH,
  PipeObstacle,
  PLAYABLE_HEIGHT,
  WORLD_HEIGHT,
} from './types';
import { drawUnitCharacter } from './unitCharacters';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function createOffscreen(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

class RenderCache {
  private skyKey = '';
  public skyCanvas: HTMLCanvasElement | null = null;

  private groundWidth = 0;
  private groundKey = '';
  public groundCanvas: HTMLCanvasElement | null = null;

  private pipeKey = '';
  public pipeShaftCanvas: HTMLCanvasElement | null = null;
  public pipeCapCanvas: HTMLCanvasElement | null = null;
  public pipeCapMovingCanvas: HTMLCanvasElement | null = null;

  public cloudDayCanvas: HTMLCanvasElement | null = null;
  public cloudNightCanvas: HTMLCanvasElement | null = null;

  public emblemCanvas: HTMLCanvasElement | null = null;
  private emblemLoading = false;

  public specialtyCanvases: Partial<Record<SpecialtyId, HTMLCanvasElement>> = {};
  private specialtiesBuilt = false;

  private pondCoolKey = -1;
  private pondColors = {
    lilyColor: '#52B788',
    cattailColor: '#7C4A2D',
    lotusOuter: '#FBCFE8',
    lotusInner: '#F472B6',
  };

  public getPondColors(coolFactor: number): {
    lilyColor: string;
    cattailColor: string;
    lotusOuter: string;
    lotusInner: string;
  } {
    const quantized = Math.round(Math.max(0, Math.min(1, coolFactor)) * 20);
    if (this.pondCoolKey !== quantized) {
      const q = quantized / 20;
      this.pondColors = {
        lilyColor: lerpHexColor('#52B788', '#1E5B6B', q),
        cattailColor: lerpHexColor('#7C4A2D', '#2D3A4F', q),
        lotusOuter: lerpHexColor('#FBCFE8', '#BAE6FD', q * 0.85),
        lotusInner: lerpHexColor('#F472B6', '#60A5FA', q * 0.85),
      };
      this.pondCoolKey = quantized;
    }
    return this.pondColors;
  }

  public ensureEmblemLoaded(): void {
    if (this.emblemCanvas || this.emblemLoading || typeof Image === 'undefined') return;
    this.emblemLoading = true;
    const img = new Image();
    img.src = DESBRAVADORES_LOGO_URL;
    img.onload = () => {
      const c = createOffscreen(96, 96);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, 96, 96);
        this.emblemCanvas = c;
      }
      this.emblemLoading = false;
    };
    img.onerror = () => {
      this.emblemLoading = false;
    };
  }

  public ensureSpecialtiesCached(): void {
    if (this.specialtiesBuilt || typeof document === 'undefined') return;
    for (const badge of SPECIALTY_BADGES) {
      const c = createOffscreen(72, 60);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.translate(36, 30);
        drawSpecialtyPatchToContext(ctx, badge);
        ctx.restore();
      }
      this.specialtyCanvases[badge.id] = c;
    }
    this.specialtiesBuilt = true;
  }

  public ensureClouds(): void {
    if (this.cloudDayCanvas && this.cloudNightCanvas) return;

    const buildCloud = (color: string) => {
      const c = createOffscreen(120, 76);
      const ctx = c.getContext('2d');
      if (!ctx) return c;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(32, 42, 24, 0, Math.PI * 2);
      ctx.arc(56, 34, 28, 0, Math.PI * 2);
      ctx.arc(84, 40, 22, 0, Math.PI * 2);
      ctx.arc(58, 50, 22, 0, Math.PI * 2);
      ctx.fill();
      return c;
    };

    this.cloudDayCanvas = buildCloud('#FFFFFF');
    this.cloudNightCanvas = buildCloud('#CBD5E1');
  }

  public ensureSkyCache(
    width: number,
    visualKey: string,
    palette: StagePalette,
    weather: WeatherType
  ): HTMLCanvasElement {
    const roundedW = Math.ceil(width / 8) * 8;
    const key = `${roundedW}:${visualKey}:${weather}`;
    if (this.skyCanvas && this.skyKey === key) {
      return this.skyCanvas;
    }

    const c = createOffscreen(roundedW, PLAYABLE_HEIGHT);
    const ctx = c.getContext('2d');
    if (ctx) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, PLAYABLE_HEIGHT);
      skyGrad.addColorStop(0, palette.skyTop);
      skyGrad.addColorStop(0.55, palette.skyMid);
      skyGrad.addColorStop(1, palette.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, roundedW, PLAYABLE_HEIGHT);

      const orbX = roundedW * 0.78;
      // Sun dips slightly toward dusk, then moon rises high in cool night sky
      const orbY = 96 + Math.sin(palette.nightFactor * Math.PI) * 26;
      const glowGrad = ctx.createRadialGradient(orbX, orbY, 12, orbX, orbY, 82);
      glowGrad.addColorStop(0, palette.orbGlow);
      glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 82, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.orbColor;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 25, 0, Math.PI * 2);
      ctx.fill();

      // Subtle moon craters when deep into night
      if (palette.nightFactor > 0.65) {
        const craterAlpha = ((palette.nightFactor - 0.65) / 0.35) * 0.22;
        ctx.fillStyle = `rgba(148, 163, 184, ${craterAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(orbX - 7, orbY - 5, 5.2, 0, Math.PI * 2);
        ctx.arc(orbX + 8, orbY + 4, 3.8, 0, Math.PI * 2);
        ctx.arc(orbX - 2, orbY + 9, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      const waterY = PLAYABLE_HEIGHT - 62;
      const waterGrad = ctx.createLinearGradient(0, waterY, 0, PLAYABLE_HEIGHT);
      waterGrad.addColorStop(0, palette.waterTop);
      waterGrad.addColorStop(1, palette.waterBottom);
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, waterY, roundedW, 62);

      if (weather === 'mist') {
        const mistGrad = ctx.createLinearGradient(0, PLAYABLE_HEIGHT - 170, 0, PLAYABLE_HEIGHT);
        mistGrad.addColorStop(0, 'rgba(226, 232, 240, 0)');
        mistGrad.addColorStop(1, 'rgba(226, 232, 240, 0.3)');
        ctx.fillStyle = mistGrad;
        ctx.fillRect(0, PLAYABLE_HEIGHT - 170, roundedW, 170);
      }
    }

    this.skyCanvas = c;
    this.skyKey = key;
    return c;
  }

  public ensureGroundCache(width: number, coolFactor = 0): HTMLCanvasElement {
    const targetW = Math.ceil((width + 96) / 48) * 48;
    const quantizedCool = Math.round(Math.max(0, Math.min(1, coolFactor)) * 10) / 10;
    const key = `${targetW}:${quantizedCool.toFixed(1)}`;
    if (this.groundCanvas && this.groundWidth >= targetW && this.groundKey === key) {
      return this.groundCanvas;
    }

    const c = createOffscreen(targetW, GROUND_HEIGHT);
    const ctx = c.getContext('2d');
    if (ctx) {
      // Shift soil & grass smoothly from warm sunlit tones to cool moonlit tones
      const soilTop = lerpHexColor('#D4A373', '#4E5D73', quantizedCool);
      const soilMid = lerpHexColor('#BC8A5F', '#39465C', quantizedCool);
      const soilBottom = lerpHexColor('#8B5E34', '#222B3B', quantizedCool);
      const grassBase = lerpHexColor('#52B788', '#255D6B', quantizedCool);
      const grassStripe = lerpHexColor('#74C69D', '#357A8A', quantizedCool);
      const grassEdge = lerpHexColor('#2D6A4F', '#143845', quantizedCool);

      const soilGrad = ctx.createLinearGradient(0, 20, 0, GROUND_HEIGHT);
      soilGrad.addColorStop(0, soilTop);
      soilGrad.addColorStop(0.45, soilMid);
      soilGrad.addColorStop(1, soilBottom);
      ctx.fillStyle = soilGrad;
      ctx.fillRect(0, 18, targetW, GROUND_HEIGHT - 18);

      ctx.fillStyle =
        quantizedCool > 0.5 ? 'rgba(15, 23, 42, 0.28)' : 'rgba(92, 58, 28, 0.24)';
      for (let x = 0; x < targetW; x += 48) {
        ctx.beginPath();
        ctx.ellipse(x + 14, 42, 6, 3.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + 36, 66, 8, 4, -0.15, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = grassBase;
      ctx.fillRect(0, 0, targetW, 22);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, targetW, 22);
      ctx.clip();
      ctx.fillStyle = grassStripe;
      for (let x = -48; x < targetW + 48; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x + 12, 22);
        ctx.lineTo(x - 12, 22);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.fillStyle = grassEdge;
      ctx.fillRect(0, 19, targetW, 4);
      ctx.fillStyle = '#143326';
      ctx.fillRect(0, 0, targetW, 3);
    }

    this.groundCanvas = c;
    this.groundWidth = targetW;
    this.groundKey = key;
    return c;
  }

  public ensurePipeSprites(visualKey: string, palette: StagePalette): void {
    const key = visualKey;
    if (this.pipeKey === key && this.pipeShaftCanvas && this.pipeCapCanvas && this.pipeCapMovingCanvas) {
      return;
    }

    const shaftW = PIPE_WIDTH + 4;
    const shaftH = 560;
    const shaft = createOffscreen(shaftW, shaftH);
    const sCtx = shaft.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createLinearGradient(2, 0, 2 + PIPE_WIDTH, 0);
      grad.addColorStop(0, palette.pipeDark);
      grad.addColorStop(0.2, palette.pipeMid);
      grad.addColorStop(0.38, palette.pipeLight);
      grad.addColorStop(0.7, palette.pipeMid);
      grad.addColorStop(1, palette.pipeDark);

      sCtx.fillStyle = grad;
      sCtx.fillRect(2, 0, PIPE_WIDTH, shaftH);

      sCtx.fillStyle = 'rgba(20, 51, 38, 0.16)';
      for (let y = 48; y < shaftH; y += 64) {
        sCtx.fillRect(4, y, PIPE_WIDTH - 4, 4);
      }

      sCtx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      sCtx.fillRect(13, 0, 8, shaftH);
      sCtx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      sCtx.fillRect(24, 0, 3, shaftH);

      sCtx.fillStyle = '#143326';
      sCtx.fillRect(0.5, 0, 3, shaftH);
      sCtx.fillRect(PIPE_WIDTH + 0.5, 0, 3, shaftH);
    }

    const capW = PIPE_WIDTH + PIPE_CAP_OVERHANG * 2;
    const buildCap = (isMoving: boolean) => {
      const c = createOffscreen(capW + 4, PIPE_CAP_HEIGHT + 4);
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      const grad = ctx.createLinearGradient(2, 0, 2 + capW, 0);
      grad.addColorStop(0, palette.pipeDark);
      grad.addColorStop(0.18, palette.pipeMid);
      grad.addColorStop(0.38, palette.pipeLight);
      grad.addColorStop(0.7, palette.pipeMid);
      grad.addColorStop(1, palette.pipeDark);

      drawRoundedRect(ctx, 2, 2, capW, PIPE_CAP_HEIGHT, 7);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(14, 5, 9, PIPE_CAP_HEIGHT - 6);

      if (isMoving) {
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(5, 2 + PIPE_CAP_HEIGHT / 2 - 2.5, capW - 6, 5);
      }

      ctx.strokeStyle = '#143326';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 2, 2, capW, PIPE_CAP_HEIGHT, 7);
      ctx.stroke();

      return c;
    };

    this.pipeShaftCanvas = shaft;
    this.pipeCapCanvas = buildCap(false);
    this.pipeCapMovingCanvas = buildCap(true);
    this.pipeKey = key;
  }
}

const renderCache = new RenderCache();

function getActiveStageVisuals(world: GameWorld): {
  visualKey: string;
  palette: StagePalette;
  weather: WeatherType;
  coolFactor: number;
} {
  if (world.mode === 'ENDLESS') {
    const cycle = computeEndlessDayNight(world.score);
    return {
      visualKey: cycle.cacheKey,
      palette: cycle.palette,
      weather: cycle.weather,
      coolFactor: cycle.coolFactor,
    };
  }
  const level = getLevelConfig(world.levelId);
  return {
    visualKey: `campaign_${world.levelId}`,
    palette: level.palette,
    weather: level.weather,
    coolFactor: level.palette.nightFactor * 0.7,
  };
}

function drawDynamicBackground(
  ctx: CanvasRenderingContext2D,
  world: GameWorld,
  visualKey: string,
  palette: StagePalette,
  weather: WeatherType,
  coolFactor: number,
  profile: PerformanceProfile
): void {
  const { width, time } = world;
  const { nightFactor } = palette;

  const skyCache = renderCache.ensureSkyCache(width, visualKey, palette, weather);
  ctx.drawImage(skyCache, 0, 0);

  if (weather === 'aurora' && profile.enableAurora) {
    ctx.save();
    ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 125);
    for (let x = 0; x <= width + 60; x += 60) {
      ctx.lineTo(x, 102 + Math.sin(x * 0.008 + time * 1.1) * 24);
    }
    ctx.lineTo(width, 210);
    ctx.lineTo(0, 210);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (world.lightningAlpha > 0) {
    ctx.globalAlpha = world.lightningAlpha;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, width, PLAYABLE_HEIGHT);
    ctx.globalAlpha = 1;
  }

  if (nightFactor > 0.3) {
    const starAlpha = (nightFactor - 0.3) / 0.7;
    const starCount = profile.maxStars;
    ctx.fillStyle = '#EBF5FF';
    for (let i = 0; i < starCount; i++) {
      const sx = ((i * 197.3) % (width + 40)) - 20;
      const sy = 26 + ((i * 89.7) % 185);
      const r = i % 3 === 0 ? 1.8 : 1.15;
      const twinkle = 0.6 + 0.4 * Math.sin(time * 2.4 + i * 1.7);
      ctx.globalAlpha = starAlpha * 0.85 * twinkle;
      ctx.fillRect(sx, sy, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  renderCache.ensureClouds();
  const cloudSprite = nightFactor > 0.5 ? renderCache.cloudNightCanvas : renderCache.cloudDayCanvas;
  if (cloudSprite) {
    const cloudFade = 1 - nightFactor * 0.55;
    for (let i = 0; i < world.clouds.length; i++) {
      const cloud = world.clouds[i];
      ctx.globalAlpha = cloud.opacity * cloudFade;
      const cw = 120 * cloud.scale;
      const ch = 76 * cloud.scale;
      ctx.drawImage(cloudSprite, cloud.x - 32 * cloud.scale, cloud.y - 42 * cloud.scale, cw, ch);
    }
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = palette.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, PLAYABLE_HEIGHT - 62);
  const hillStep = 180;
  const startHill = -(world.hillOffset % hillStep) - hillStep;
  for (let x = startHill; x <= width + hillStep * 2; x += hillStep) {
    ctx.quadraticCurveTo(x + hillStep * 0.5, PLAYABLE_HEIGHT - 122, x + hillStep, PLAYABLE_HEIGHT - 62);
  }
  ctx.lineTo(width, PLAYABLE_HEIGHT - 62);
  ctx.closePath();
  ctx.fill();

  const waterY = PLAYABLE_HEIGHT - 62;
  const reedSpan = 240;
  const startReed = -(world.reedOffset % reedSpan) - reedSpan;
  const { lilyColor, cattailColor, lotusOuter, lotusInner } = renderCache.getPondColors(coolFactor);
  const swayMult = !profile.enableLeafSway ? 0 : weather === 'breeze' || weather === 'rain' ? 7 : 3.5;

  for (let x = startReed; x <= width + reedSpan; x += reedSpan) {
    ctx.fillStyle = coolFactor > 0.5 ? 'rgba(186, 230, 253, 0.14)' : 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(x + 28, waterY + 14, 48, 3);
    ctx.fillRect(x + 135, waterY + 26, 36, 2.5);

    ctx.fillStyle = lilyColor;
    ctx.beginPath();
    ctx.ellipse(x + 95, waterY + 34, 22, 6.5, 0, 0.25, Math.PI * 2 - 0.12);
    ctx.lineTo(x + 95, waterY + 34);
    ctx.closePath();
    ctx.fill();

    if (Math.abs(Math.round(x / reedSpan)) % 2 === 0) {
      ctx.fillStyle = lotusOuter;
      ctx.beginPath();
      ctx.ellipse(x + 91, waterY + 31, 5.5, 3, -0.3, 0, Math.PI * 2);
      ctx.ellipse(x + 99, waterY + 31, 5.5, 3, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lotusInner;
      ctx.beginPath();
      ctx.arc(x + 95, waterY + 29.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const sway = swayMult > 0 ? Math.sin(time * (weather === 'breeze' ? 3.8 : 2.1) + x * 0.02) * swayMult : 0;
    ctx.strokeStyle = palette.hillNear;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 185, PLAYABLE_HEIGHT);
    ctx.quadraticCurveTo(x + 185 + sway * 0.5, PLAYABLE_HEIGHT - 44, x + 182 + sway, PLAYABLE_HEIGHT - 82);
    ctx.moveTo(x + 194, PLAYABLE_HEIGHT);
    ctx.quadraticCurveTo(x + 204 + sway * 0.6, PLAYABLE_HEIGHT - 34, x + 210 + sway, PLAYABLE_HEIGHT - 60);
    ctx.stroke();

    ctx.fillStyle = cattailColor;
    ctx.beginPath();
    ctx.ellipse(x + 182 + sway, PLAYABLE_HEIGHT - 74, 4.5, 11, sway * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }

  if (weather === 'fireflies' || weather === 'aurora' || nightFactor > 0.55) {
    const count = Math.min(profile.maxFireflies, world.fireflies.length);
    const drawGlow = profile.tier !== 'low';
    const baseNight = Math.max(0.5, nightFactor);
    for (let i = 0; i < count; i++) {
      const fly = world.fireflies[i];
      const pulse = 0.4 + 0.6 * Math.sin(fly.phase * 1.4);
      const alpha = baseNight * pulse;
      if (drawGlow) {
        ctx.fillStyle = '#FEF08A';
        ctx.globalAlpha = alpha * 0.3;
        ctx.beginPath();
        ctx.arc(fly.x, fly.y, fly.radius * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FEF9C3';
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(fly.x, fly.y, fly.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawPipeFast(ctx: CanvasRenderingContext2D, pipe: PipeObstacle): void {
  const shaft = renderCache.pipeShaftCanvas;
  const cap = pipe.moveAmp > 0 ? renderCache.pipeCapMovingCanvas : renderCache.pipeCapCanvas;
  if (!shaft || !cap) return;

  const topHeight = pipe.gapY - pipe.gapHeight / 2;
  const bottomY = pipe.gapY + pipe.gapHeight / 2;
  const capX = pipe.x - PIPE_CAP_OVERHANG - 2;

  const topShaftH = Math.max(0, Math.round(topHeight - PIPE_CAP_HEIGHT));
  if (topShaftH > 0) {
    ctx.drawImage(shaft, 0, 0, shaft.width, Math.min(shaft.height, topShaftH), pipe.x - 2, 0, shaft.width, topShaftH);
  }
  ctx.drawImage(cap, capX, topHeight - PIPE_CAP_HEIGHT - 2);

  const bottomShaftY = bottomY + PIPE_CAP_HEIGHT;
  const bottomShaftH = Math.max(0, Math.round(PLAYABLE_HEIGHT - bottomShaftY + 2));
  if (bottomShaftH > 0) {
    ctx.drawImage(
      shaft,
      0,
      0,
      shaft.width,
      Math.min(shaft.height, bottomShaftH),
      pipe.x - 2,
      bottomShaftY,
      shaft.width,
      bottomShaftH
    );
  }
  ctx.drawImage(cap, capX, bottomY - 2);
}

function drawEmblemMedallion(
  ctx: CanvasRenderingContext2D,
  pickup: CollectiblePickup,
  time: number
): void {
  if (!pickup.active || pickup.collected) return;

  ctx.save();
  ctx.translate(pickup.x, pickup.y);

  const pulse = 1 + Math.sin(time * 6) * 0.08;
  ctx.scale(pulse, pulse);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.3)';
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFDF2';
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (renderCache.emblemCanvas) {
    ctx.drawImage(renderCache.emblemCanvas, -14, -13, 28, 28);
  } else {
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(10, -8);
    ctx.lineTo(0, 11);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawSpecialtyMedallion(
  ctx: CanvasRenderingContext2D,
  pickup: CollectiblePickup,
  time: number
): void {
  if (!pickup.active || pickup.collected) return;

  renderCache.ensureSpecialtiesCached();
  const sprite = renderCache.specialtyCanvases[pickup.specialtyId];
  if (!sprite) return;

  ctx.save();
  ctx.translate(pickup.x, pickup.y);

  const pulse = 1 + Math.sin(time * 5.5 + 1.2) * 0.08;
  ctx.scale(pulse, pulse);

  // Warm soft glow behind the specialty honor patch
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 27, 23, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw crisp pre-cached botton sprite (0.64 scale -> ~46x38px logical)
  ctx.drawImage(sprite, -23, -19, 46, 38);

  ctx.restore();
}

function drawFinishGate(ctx: CanvasRenderingContext2D, gateX: number, time: number): void {
  ctx.save();

  ctx.fillStyle = 'rgba(254, 240, 138, 0.24)';
  ctx.fillRect(gateX - 14, 0, 28, PLAYABLE_HEIGHT);

  const squareSize = 14;
  for (let y = 62; y < PLAYABLE_HEIGHT; y += squareSize) {
    const row = Math.floor(y / squareSize);
    ctx.fillStyle = row % 2 === 0 ? '#FEF9C3' : '#143326';
    ctx.fillRect(gateX - 5, y, 10, squareSize);
  }

  const wave = Math.sin(time * 5.5) * 3;
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = '#143326';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, gateX - 60, 18 + wave, 120, 38, 10);
  ctx.fill();
  ctx.stroke();

  if (renderCache.emblemCanvas) {
    ctx.drawImage(renderCache.emblemCanvas, gateX - 52, 23 + wave, 28, 28);
    ctx.font = "700 14px 'Fredoka', sans-serif";
    ctx.fillStyle = '#143326';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHEGADA', gateX - 20, 37 + wave);
  } else {
    ctx.font = "700 15px 'Fredoka', sans-serif";
    ctx.fillStyle = '#143326';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHEGADA', gateX, 37 + wave);
  }

  ctx.restore();
}

function drawWeatherForeground(
  ctx: CanvasRenderingContext2D,
  world: GameWorld,
  weather: WeatherType,
  profile: PerformanceProfile
): void {
  if (weather === 'breeze') {
    const count = profile.tier === 'low' ? 6 : world.windLeaves.length;
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < count; i++) {
      const leaf = world.windLeaves[i];
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(Math.sin(leaf.phase) * 0.7);
      ctx.fillStyle = leaf.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, leaf.size, leaf.size * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  } else if (weather === 'rain') {
    const count = Math.min(profile.maxRaindrops, world.raindrops.length);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const drop = world.raindrops[i];
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - 4, drop.y + drop.length);
    }
    ctx.stroke();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, world: GameWorld): void {
  for (let i = 0; i < world.particles.length; i++) {
    const p = world.particles[i];
    if (!p.active) continue;
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    if (p.shape === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      // 3D paper-flutter tumble effect
      const flipScaleY = Math.max(0.24, Math.abs(Math.cos(p.flutterPhase)));
      ctx.scale(1, flipScaleY);
      ctx.fillRect(-p.width * 0.5, -p.height * 0.5, p.width, p.height);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawFloatingScores(ctx: CanvasRenderingContext2D, world: GameWorld): void {
  ctx.font = "700 20px 'Fredoka', sans-serif";
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#143326';

  for (let i = 0; i < world.floatingScores.length; i++) {
    const fs = world.floatingScores[i];
    if (!fs.active) continue;
    ctx.globalAlpha = Math.max(0, fs.alpha);
    ctx.strokeText(fs.text, fs.x, fs.y);
    ctx.fillStyle = fs.color;
    ctx.fillText(fs.text, fs.x, fs.y);
  }
  ctx.globalAlpha = 1;
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  world: GameWorld,
  canvasWidth: number,
  canvasHeight: number,
  profile: PerformanceProfile
): void {
  const scale = canvasHeight / WORLD_HEIGHT;
  const { visualKey, palette, weather, coolFactor } = getActiveStageVisuals(world);

  renderCache.ensureEmblemLoaded();
  renderCache.ensureSpecialtiesCached();
  renderCache.ensurePipeSprites(visualKey, palette);

  ctx.save();
  ctx.scale(scale, scale);

  if (world.shakeTimer > 0) {
    const intensity = (world.shakeTimer / 0.24) * 6.5;
    ctx.translate((Math.random() - 0.5) * 2 * intensity, (Math.random() - 0.5) * 2 * intensity);
  }

  drawDynamicBackground(ctx, world, visualKey, palette, weather, coolFactor, profile);

  if (world.finishGateX !== null && world.finishGateX < world.width + 90) {
    drawFinishGate(ctx, world.finishGateX, world.time);
  }

  for (let i = 0; i < world.pipes.length; i++) {
    drawPipeFast(ctx, world.pipes[i]);
  }

  // Collectible Botton de Especialidade & Desbravadores Emblem
  drawSpecialtyMedallion(ctx, world.specialtyPickup, world.time);
  drawEmblemMedallion(ctx, world.emblemPickup, world.time);

  const groundCache = renderCache.ensureGroundCache(world.width, coolFactor);
  ctx.drawImage(groundCache, -(world.groundOffset % 48), PLAYABLE_HEIGHT);

  drawParticles(ctx, world);
  drawUnitCharacter(
    ctx,
    world.activeUnit,
    world.duck,
    world.time,
    world.desbravadorBoost,
    world.state === 'TITLE_MENU',
    world.titleIntroProgress
  );

  // Subtle cool moonlight atmospheric glaze in Endless night phases while keeping foreground crisp
  if (world.mode === 'ENDLESS' && coolFactor > 0.15) {
    ctx.globalAlpha = coolFactor * 0.13;
    ctx.fillStyle = '#0E2248';
    ctx.fillRect(-20, -20, world.width + 40, WORLD_HEIGHT + 40);
    ctx.globalAlpha = 1;
  }

  drawWeatherForeground(ctx, world, weather, profile);
  drawFloatingScores(ctx, world);

  if (world.flashAlpha > 0) {
    ctx.globalAlpha = world.flashAlpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-20, -20, world.width + 40, WORLD_HEIGHT + 40);
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  void canvasWidth;
}
