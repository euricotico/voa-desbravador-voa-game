import { soundEngine } from './audio';
import { ClubUnitName, loadSelectedUnit } from './clubUnits';
import { haptics } from './haptics';
import {
  DESBRAVADOR_IDEAIS,
  DesbravadorIdeal,
  getSpecialtyBadge,
  SPECIALTY_BADGES,
  SpecialtyBadge,
  SpecialtyId,
} from './desbravadores';
import { getLevelConfig, loadProgress, saveProgress, TOTAL_LEVELS } from './levels';
import { UNIT_MASCOT_META } from './unitCharacters';
import {
  computeEndlessDifficulty,
  createNextPipeObstacle,
  ENDLESS_PIPES_PER_STAGE,
  EXCELLENCE_REQUIRED_STAGES,
  getActivePipeSpacing,
  getActivePipeSpeed,
} from './obstacles';
import { PerformanceProfile } from './perf';
import {
  BASE_PIPE_SPEED,
  Cloud,
  DUCK_RADIUS,
  Firefly,
  FloatingScore,
  GameMode,
  GameWorld,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  MAX_FLOATING_SCORE_POOL,
  MAX_PARTICLE_POOL,
  Particle,
  PIPE_CAP_OVERHANG,
  PIPE_WIDTH,
  PLAYABLE_HEIGHT,
  Raindrop,
  WindLeaf,
  WORLD_HEIGHT,
} from './types';

export function computeDuckX(logicalWidth: number): number {
  return Math.max(84, Math.min(logicalWidth * 0.27, 290));
}

function createParticlePool(): Particle[] {
  const pool: Particle[] = new Array(MAX_PARTICLE_POOL);
  for (let i = 0; i < MAX_PARTICLE_POOL; i++) {
    pool[i] = {
      active: false,
      shape: 'dot',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 3,
      width: 8,
      height: 4,
      rotation: 0,
      rotationSpeed: 0,
      flutterPhase: 0,
      gravityScale: 1,
      alpha: 0,
      life: 0,
      maxLife: 0.4,
      color: '#FEF08A',
    };
  }
  return pool;
}

function createFloatingScorePool(): FloatingScore[] {
  const pool: FloatingScore[] = new Array(MAX_FLOATING_SCORE_POOL);
  for (let i = 0; i < MAX_FLOATING_SCORE_POOL; i++) {
    pool[i] = {
      active: false,
      x: 0,
      y: 0,
      vy: -48,
      alpha: 0,
      text: '+1',
      color: '#FEF08A',
    };
  }
  return pool;
}

function spawnParticle(
  world: GameWorld,
  maxActive: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  maxLife: number,
  color: string
): void {
  const limit = Math.min(maxActive, world.particles.length);
  for (let i = 0; i < limit; i++) {
    const p = world.particles[i];
    if (!p.active) {
      p.active = true;
      p.shape = 'dot';
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.radius = radius;
      p.width = radius * 2;
      p.height = radius * 2;
      p.rotation = 0;
      p.rotationSpeed = 0;
      p.flutterPhase = 0;
      p.gravityScale = 1;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = maxLife;
      p.color = color;
      return;
    }
  }
}

function spawnConfettiPiece(
  world: GameWorld,
  maxActive: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  width: number,
  height: number,
  maxLife: number,
  color: string
): void {
  const limit = Math.min(maxActive, world.particles.length);
  let target: Particle | null = null;
  for (let i = 0; i < limit; i++) {
    if (!world.particles[i].active) {
      target = world.particles[i];
      break;
    }
  }
  // If pool is full (e.g. right after flap sparkles on low tier), recycle a non-confetti dot
  if (!target) {
    for (let i = 0; i < limit; i++) {
      if (world.particles[i].shape === 'dot') {
        target = world.particles[i];
        break;
      }
    }
  }
  if (!target) return;

  target.active = true;
  target.shape = 'confetti';
  target.x = x;
  target.y = y;
  target.vx = vx;
  target.vy = vy;
  target.radius = Math.max(width, height) * 0.5;
  target.width = width;
  target.height = height;
  target.rotation = Math.random() * Math.PI * 2;
  target.rotationSpeed = (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 8);
  target.flutterPhase = Math.random() * Math.PI * 2;
  target.gravityScale = 0.65 + Math.random() * 0.35;
  target.alpha = 1;
  target.life = 0;
  target.maxLife = maxLife;
  target.color = color;
}

function spawnFloatingScore(
  world: GameWorld,
  x: number,
  y: number,
  text: string,
  color = '#FEF08A'
): void {
  for (let i = 0; i < world.floatingScores.length; i++) {
    const fs = world.floatingScores[i];
    if (!fs.active) {
      fs.active = true;
      fs.x = x;
      fs.y = y;
      fs.vy = -52;
      fs.alpha = 1;
      fs.text = text;
      fs.color = color;
      return;
    }
  }
}

function clearPools(world: GameWorld): void {
  for (let i = 0; i < world.particles.length; i++) {
    world.particles[i].active = false;
  }
  for (let i = 0; i < world.floatingScores.length; i++) {
    world.floatingScores[i].active = false;
  }
}

function createInitialClouds(width: number): Cloud[] {
  const count = Math.max(4, Math.min(8, Math.ceil(width / 240) + 1));
  const clouds: Cloud[] = [];
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: (i / count) * (width + 240) - 80,
      y: 52 + ((i * 67) % 145),
      scale: 0.65 + ((i * 29) % 50) / 100,
      speed: 12 + ((i * 11) % 14),
      opacity: 0.72 + ((i * 13) % 24) / 100,
    });
  }
  return clouds;
}

function createInitialFireflies(width: number): Firefly[] {
  const count = 18;
  const fireflies: Firefly[] = [];
  for (let i = 0; i < count; i++) {
    fireflies.push({
      x: Math.random() * width,
      y: 80 + Math.random() * (PLAYABLE_HEIGHT - 150),
      phase: Math.random() * Math.PI * 2,
      speedX: -12 - Math.random() * 18,
      radius: 1.8 + Math.random() * 2.2,
    });
  }
  return fireflies;
}

function createInitialRaindrops(width: number): Raindrop[] {
  const count = 54;
  const drops: Raindrop[] = [];
  for (let i = 0; i < count; i++) {
    drops.push({
      x: Math.random() * (width + 120),
      y: Math.random() * PLAYABLE_HEIGHT,
      length: 12 + Math.random() * 14,
      speedY: 460 + Math.random() * 220,
    });
  }
  return drops;
}

function createInitialWindLeaves(width: number): WindLeaf[] {
  const colors = ['#A3E635', '#74C69D', '#FDE047', '#FDBA74'];
  const count = 12;
  const leaves: WindLeaf[] = [];
  for (let i = 0; i < count; i++) {
    leaves.push({
      x: Math.random() * width,
      y: 60 + Math.random() * (PLAYABLE_HEIGHT - 120),
      speedX: -80 - Math.random() * 75,
      phase: Math.random() * Math.PI * 2,
      size: 4.5 + Math.random() * 3.5,
      color: colors[i % colors.length],
    });
  }
  return leaves;
}

function pickSpecialtyForSpawn(levelId: number, mode: GameMode, spawnedPipes: number): SpecialtyId {
  if (mode === 'CAMPAIGN') {
    const idx = (levelId - 1) % SPECIALTY_BADGES.length;
    return SPECIALTY_BADGES[idx].id;
  }
  const idx = Math.floor(spawnedPipes / 8) % SPECIALTY_BADGES.length;
  return SPECIALTY_BADGES[idx].id;
}

export function createWorld(logicalWidth: number): GameWorld {
  const progress = loadProgress();
  const initialUnit = loadSelectedUnit();
  soundEngine.setUnit(initialUnit);

  return {
    state: 'TITLE_MENU',
    mode: 'CAMPAIGN',
    levelId: progress.unlockedLevel,
    activeUnit: initialUnit,
    width: logicalWidth,
    height: WORLD_HEIGHT,
    time: 0,
    score: 0,
    targetScore: getLevelConfig(progress.unlockedLevel).targetPipes,
    spawnedPipesInStage: 0,
    finishGateX: null,
    bestScore: progress.endlessBestScore,
    isNewRecord: false,
    desbravadorBoost: progress.easterEggUnlocked,
    emblemsCollected: progress.emblemsCollected,
    easterEggFoundInRun: false,
    specialtyFoundInRun: null,
    excellenceEarnedInRun: false,
    easterEggSpawnedInStage: false,
    specialtySpawnedInStage: false,
    emblemPickup: {
      active: false,
      collected: false,
      kind: 'desbravador_emblem',
      specialtyId: 'acampamento',
      x: 0,
      y: 0,
      baseY: 0,
      phase: 0,
    },
    specialtyPickup: {
      active: false,
      collected: false,
      kind: 'specialty_badge',
      specialtyId: 'acampamento',
      x: 0,
      y: 0,
      baseY: 0,
      phase: 0,
    },
    groundOffset: 0,
    hillOffset: 0,
    reedOffset: 0,
    duck: {
      x: logicalWidth * 0.5,
      y: PLAYABLE_HEIGHT * 0.27,
      vy: 0,
      rotation: 0,
      flapTimer: 0,
      squashX: 1,
      squashY: 1,
      blinkTimer: 2.2,
      isBlinking: false,
      isDead: false,
    },
    pipes: [],
    particles: createParticlePool(),
    floatingScores: createFloatingScorePool(),
    clouds: createInitialClouds(logicalWidth),
    fireflies: createInitialFireflies(logicalWidth),
    raindrops: createInitialRaindrops(logicalWidth),
    windLeaves: createInitialWindLeaves(logicalWidth),
    nextPipeId: 1,
    shakeTimer: 0,
    flashAlpha: 0,
    lightningAlpha: 0,
    lightningCooldown: 3.5,
    gameOverTimestamp: 0,
    trailEmitCooldown: 0,
    titleIntroProgress: 0,
  };
}

export function resizeWorld(world: GameWorld, newLogicalWidth: number): void {
  world.width = newLogicalWidth;
  if (world.state === 'TITLE_MENU' || world.state === 'STAGE_SELECT') {
    world.duck.x = newLogicalWidth * 0.5;
  } else {
    world.duck.x = computeDuckX(newLogicalWidth);
  }
  const desiredClouds = Math.max(4, Math.min(8, Math.ceil(newLogicalWidth / 240) + 1));
  if (world.clouds.length < desiredClouds) {
    world.clouds = createInitialClouds(newLogicalWidth);
  }
}

export function setWorldUnit(world: GameWorld, unit: ClubUnitName): void {
  world.activeUnit = unit;
  soundEngine.setUnit(unit);
}

export function startStageReady(
  world: GameWorld,
  mode: GameMode,
  levelId: number
): void {
  const clampedLevel = Math.max(1, Math.min(TOTAL_LEVELS, levelId));
  const progress = loadProgress();
  world.mode = mode;
  world.levelId = clampedLevel;
  world.state = 'READY';
  world.score = 0;
  world.targetScore = mode === 'CAMPAIGN' ? getLevelConfig(clampedLevel).targetPipes : null;
  world.spawnedPipesInStage = 0;
  world.finishGateX = null;
  world.isNewRecord = false;
  world.desbravadorBoost = progress.easterEggUnlocked;
  world.easterEggFoundInRun = false;
  world.specialtyFoundInRun = null;
  world.excellenceEarnedInRun = false;
  world.easterEggSpawnedInStage = false;
  world.specialtySpawnedInStage = false;
  world.emblemPickup.active = false;
  world.emblemPickup.collected = false;
  world.specialtyPickup.active = false;
  world.specialtyPickup.collected = false;
  world.pipes.length = 0;
  clearPools(world);
  world.shakeTimer = 0;
  world.flashAlpha = 0;
  world.lightningAlpha = 0;
  world.duck = {
    x: computeDuckX(world.width),
    y: PLAYABLE_HEIGHT * 0.46,
    vy: 0,
    rotation: 0,
    flapTimer: 0,
    squashX: 1,
    squashY: 1,
    blinkTimer: 2.0,
    isBlinking: false,
    isDead: false,
  };
}

function spawnPipe(world: GameWorld, xPos: number): void {
  const isCampaign = world.mode === 'CAMPAIGN';

  if (isCampaign && world.targetScore !== null && world.spawnedPipesInStage >= world.targetScore) {
    return;
  }

  const pipe = createNextPipeObstacle(world, xPos);
  const gapY = pipe.baseGapY;
  world.pipes.push(pipe);

  world.spawnedPipesInStage += 1;

  // 1. Spawn a collectible Pathfinder Specialty Badge (Botton de Especialidade) around 30% of the stage
  // (or every 8 pipes starting at pipe 4 in Endless mode)
  const specialtyPipeTrigger =
    isCampaign && world.targetScore !== null
      ? Math.max(2, Math.floor(world.targetScore * 0.3))
      : -1;

  const shouldSpawnSpecialty = isCampaign
    ? !world.specialtySpawnedInStage && world.spawnedPipesInStage === specialtyPipeTrigger
    : !world.specialtyPickup.active && world.spawnedPipesInStage % 8 === 4;

  if (shouldSpawnSpecialty) {
    world.specialtySpawnedInStage = true;
    world.specialtyPickup.active = true;
    world.specialtyPickup.collected = false;
    world.specialtyPickup.kind = 'specialty_badge';
    world.specialtyPickup.specialtyId = pickSpecialtyForSpawn(
      world.levelId,
      world.mode,
      world.spawnedPipesInStage
    );
    world.specialtyPickup.x = xPos + PIPE_WIDTH * 0.5;
    world.specialtyPickup.baseY = gapY;
    world.specialtyPickup.y = gapY;
    world.specialtyPickup.phase = 0;
  }

  // 2. Spawn the Desbravadores Emblem (Easter Egg -> triggers Voto / Alvo / Objetivo popup)
  // around 68% of the stage (or every 8 pipes starting at pipe 8 in Endless mode)
  const emblemPipeTrigger =
    isCampaign && world.targetScore !== null
      ? Math.max(specialtyPipeTrigger + 3, Math.ceil(world.targetScore * 0.68))
      : -1;

  const shouldSpawnEmblem = isCampaign
    ? !world.easterEggSpawnedInStage && world.spawnedPipesInStage === emblemPipeTrigger
    : !world.emblemPickup.active && world.spawnedPipesInStage % 8 === 0;

  if (shouldSpawnEmblem) {
    world.easterEggSpawnedInStage = true;
    world.emblemPickup.active = true;
    world.emblemPickup.collected = false;
    world.emblemPickup.kind = 'desbravador_emblem';
    world.emblemPickup.x = xPos + PIPE_WIDTH * 0.5;
    world.emblemPickup.baseY = gapY;
    world.emblemPickup.y = gapY;
    world.emblemPickup.phase = 0;
  }

  if (
    isCampaign &&
    world.targetScore !== null &&
    world.spawnedPipesInStage === world.targetScore
  ) {
    world.finishGateX = xPos + PIPE_WIDTH + 95;
  }
}

const JUMP_COLORS = ['#FEF08A', '#FFFFFF', '#FDE047', '#F97316'];
const HIT_COLORS = ['#FACC15', '#FEF08A', '#FFFFFF', '#DC2626'];
const DESBRAVADOR_COLORS = ['#DC2626', '#FACC15', '#1D4ED8', '#FFFFFF'];

function emitJumpParticles(world: GameWorld, maxParticles: number): void {
  const { duck } = world;
  const count = maxParticles <= 24 ? 3 : 5;
  const unitPalette = UNIT_MASCOT_META[world.activeUnit]?.particleColors || JUMP_COLORS;
  for (let i = 0; i < count; i++) {
    const angle = Math.PI * 0.65 + (Math.random() - 0.5) * 0.9;
    const speed = 42 + Math.random() * 80;
    const color = world.desbravadorBoost
      ? DESBRAVADOR_COLORS[i % DESBRAVADOR_COLORS.length]
      : unitPalette[i % unitPalette.length];
    spawnParticle(
      world,
      maxParticles,
      duck.x - 14 + (Math.random() - 0.5) * 8,
      duck.y + 8 + (Math.random() - 0.5) * 6,
      Math.cos(angle) * speed - 35,
      Math.sin(angle) * speed + 14,
      2.4 + Math.random() * 2.8,
      0.3 + Math.random() * 0.18,
      color
    );
  }
}

function emitHitParticles(world: GameWorld, maxParticles: number): void {
  const { duck } = world;
  const count = Math.min(14, maxParticles);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.25;
    const speed = 70 + Math.random() * 135;
    spawnParticle(
      world,
      maxParticles,
      duck.x,
      duck.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed - 40,
      2.8 + Math.random() * 3.2,
      0.42 + Math.random() * 0.22,
      HIT_COLORS[i % HIT_COLORS.length]
    );
  }
}

function emitCelebrationParticles(
  world: GameWorld,
  maxParticles: number,
  customPalette?: string[]
): void {
  const { duck } = world;
  const palette = customPalette || ['#FDE047', '#DC2626', '#38BDF8', '#34D399', '#FFFFFF'];
  const count = Math.min(26, maxParticles);
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI * 0.95 + Math.random() * Math.PI * 0.9;
    const speed = 100 + Math.random() * 195;
    spawnParticle(
      world,
      maxParticles,
      duck.x + (Math.random() - 0.5) * 28,
      duck.y + (Math.random() - 0.5) * 18,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed - 75,
      3 + Math.random() * 3.5,
      0.75 + Math.random() * 0.45,
      palette[i % palette.length]
    );
  }
}

const FESTIVE_CONFETTI_COLORS = [
  '#FACC15',
  '#EF4444',
  '#38BDF8',
  '#34D399',
  '#A855F7',
  '#FB923C',
  '#F472B6',
  '#FFFFFF',
];

function emitConfettiExplosion(
  world: GameWorld,
  maxParticles: number,
  desiredCount: number,
  palette: string[] = FESTIVE_CONFETTI_COLORS
): void {
  const { duck } = world;
  const count = Math.min(desiredCount, Math.max(16, Math.floor(maxParticles * 0.72)));
  for (let i = 0; i < count; i++) {
    // Full 360-degree celebratory pop with strong upward bias so confetti arcs & rains down
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const speed = 115 + Math.random() * 210;
    const width = 6.5 + Math.random() * 4.5;
    const height = 3.5 + Math.random() * 2.5;
    spawnConfettiPiece(
      world,
      maxParticles,
      duck.x + (Math.random() - 0.5) * 18,
      duck.y + (Math.random() - 0.5) * 14,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed - 115,
      width,
      height,
      1.15 + Math.random() * 0.65,
      palette[i % palette.length]
    );
  }
}

export function emitSparkleOnDuck(world: GameWorld, maxParticles: number): void {
  const { duck } = world;
  duck.flapTimer = 0.24;
  duck.squashX = 0.88;
  duck.squashY = 1.15;
  haptics.jump();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
    const speed = 55 + Math.random() * 65;
    spawnParticle(
      world,
      maxParticles,
      duck.x,
      duck.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed - 20,
      2.8 + Math.random() * 2.2,
      0.45,
      DESBRAVADOR_COLORS[i % DESBRAVADOR_COLORS.length]
    );
  }
}

export function triggerTitleEasterEgg(world: GameWorld, maxParticles: number): void {
  world.desbravadorBoost = true;
  const progress = loadProgress();
  progress.easterEggUnlocked = true;
  saveProgress(progress);
  emitCelebrationParticles(world, maxParticles, DESBRAVADOR_COLORS);
  soundEngine.playEasterEgg(world.activeUnit);
  haptics.celebrate();
}

export function triggerJump(world: GameWorld, maxParticles = MAX_PARTICLE_POOL): boolean {
  if (world.state === 'READY') {
    world.state = 'PLAYING';
    const spacing = getActivePipeSpacing(world);
    const firstPipeX = Math.max(world.duck.x + 330, Math.min(world.width + 40, world.duck.x + 400));
    spawnPipe(world, firstPipeX);
    let nextX = firstPipeX + spacing;
    while (
      nextX < world.width + spacing &&
      (world.targetScore === null || world.spawnedPipesInStage < world.targetScore)
    ) {
      spawnPipe(world, nextX);
      nextX += spacing;
    }
  }

  if (world.state !== 'PLAYING') {
    return false;
  }

  world.duck.vy = JUMP_VELOCITY;
  world.duck.flapTimer = 0.24;
  world.duck.squashX = 0.87;
  world.duck.squashY = 1.16;
  world.duck.rotation = -0.4;
  emitJumpParticles(world, maxParticles);
  soundEngine.playJump(world.activeUnit);
  haptics.jump();
  return true;
}

function circleIntersectsRect(
  cx: number,
  cy: number,
  cr: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function triggerStageClear(
  world: GameWorld,
  maxParticles: number,
  onStateChange: (world: GameWorld) => void
): void {
  if (world.state === 'STAGE_CLEAR') return;

  world.state = 'STAGE_CLEAR';
  world.duck.vy = 0;
  world.duck.rotation = -0.08;
  world.gameOverTimestamp = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const progress = loadProgress();
  if (!progress.completedLevels.includes(world.levelId)) {
    progress.completedLevels.push(world.levelId);
    progress.completedLevels.sort((a, b) => a - b);
  }
  if (world.levelId < TOTAL_LEVELS && progress.unlockedLevel <= world.levelId) {
    progress.unlockedLevel = world.levelId + 1;
  }
  if (world.score > progress.bestRunScore) {
    progress.bestRunScore = world.score;
  }
  saveProgress(progress);

  emitCelebrationParticles(world, maxParticles, world.desbravadorBoost ? DESBRAVADOR_COLORS : undefined);
  soundEngine.playStageClear(world.activeUnit);
  onStateChange(world);
}

function triggerGameOver(
  world: GameWorld,
  maxParticles: number,
  onStateChange: (world: GameWorld) => void,
  hitGroundDirectly = false
): void {
  if (world.state === 'GAME_OVER') return;

  world.state = 'GAME_OVER';
  world.duck.isDead = true;
  world.shakeTimer = 0.24;
  world.flashAlpha = 0.6;
  world.gameOverTimestamp = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const progress = loadProgress();
  let progressChanged = false;
  if (world.score > progress.bestRunScore) {
    progress.bestRunScore = world.score;
    progressChanged = true;
  }

  if (world.mode === 'ENDLESS' && world.score > world.bestScore) {
    world.bestScore = world.score;
    world.isNewRecord = true;
    progress.endlessBestScore = world.bestScore;
    progressChanged = true;
    saveProgress(progress);
    soundEngine.playHit(hitGroundDirectly, world.activeUnit);
    setTimeout(() => soundEngine.playNewRecord(), 380);
  } else {
    if (progressChanged) {
      saveProgress(progress);
    }
    soundEngine.playHit(hitGroundDirectly, world.activeUnit);
  }

  emitHitParticles(world, maxParticles);
  haptics.hit();
  onStateChange(world);
}

export interface WorldCallbacks {
  onScoreChange: (score: number, bestScore: number) => void;
  onStateChange: (world: GameWorld) => void;
  onEasterEggCollected?: (ideal: DesbravadorIdeal, totalEmblems: number) => void;
  onSpecialtyCollected?: (badge: SpecialtyBadge, totalSpecialties: number) => void;
  onExcellenceUnlocked?: (endlessStage: number) => void;
}

function stepWorld(
  world: GameWorld,
  dt: number,
  profile: PerformanceProfile,
  callbacks: WorldCallbacks
): void {
  world.time += dt;

  if (world.shakeTimer > 0) {
    world.shakeTimer = Math.max(0, world.shakeTimer - dt);
  }
  if (world.flashAlpha > 0) {
    world.flashAlpha = Math.max(0, world.flashAlpha - dt * 2.5);
  }

  const level = getLevelConfig(world.levelId);
  if (world.mode === 'CAMPAIGN' && level.weather === 'rain') {
    if (world.lightningAlpha > 0) {
      world.lightningAlpha = Math.max(0, world.lightningAlpha - dt * 2.8);
    }
    world.lightningCooldown -= dt;
    if (world.lightningCooldown <= 0) {
      world.lightningAlpha = 0.26;
      world.lightningCooldown = 4.2 + Math.random() * 5.0;
    }
  } else {
    world.lightningAlpha = 0;
  }

  const { duck } = world;
  duck.blinkTimer -= dt;
  if (duck.blinkTimer <= 0) {
    if (duck.isBlinking) {
      duck.isBlinking = false;
      duck.blinkTimer = 2.4 + Math.random() * 2.5;
    } else {
      duck.isBlinking = true;
      duck.blinkTimer = 0.13;
    }
  }

  const squashLerp = 1 - Math.exp(-15 * dt);
  duck.squashX += (1 - duck.squashX) * squashLerp;
  duck.squashY += (1 - duck.squashY) * squashLerp;
  if (duck.flapTimer > 0) {
    duck.flapTimer = Math.max(0, duck.flapTimer - dt);
  }

  for (let i = 0; i < world.clouds.length; i++) {
    const cloud = world.clouds[i];
    cloud.x -= cloud.speed * dt;
    if (cloud.x < -160) {
      cloud.x = world.width + 120 + Math.random() * 80;
      cloud.y = 48 + Math.random() * 150;
    }
  }

  const fireflyCount = Math.min(profile.maxFireflies, world.fireflies.length);
  for (let i = 0; i < fireflyCount; i++) {
    const fly = world.fireflies[i];
    fly.phase += dt * 3.2;
    fly.x += fly.speedX * dt;
    fly.y += Math.sin(fly.phase) * 14 * dt;
    if (fly.x < -20) {
      fly.x = world.width + 20;
      fly.y = 80 + Math.random() * (PLAYABLE_HEIGHT - 150);
    }
  }

  if (world.mode === 'CAMPAIGN' && level.weather === 'rain') {
    const rainCount = Math.min(profile.maxRaindrops, world.raindrops.length);
    for (let i = 0; i < rainCount; i++) {
      const drop = world.raindrops[i];
      drop.x -= 115 * dt;
      drop.y += drop.speedY * dt;
      if (drop.y > PLAYABLE_HEIGHT + 20 || drop.x < -20) {
        drop.x = Math.random() * (world.width + 140);
        drop.y = -20 - Math.random() * 60;
      }
    }
  }

  if (level.weather === 'breeze') {
    const leafCount = profile.tier === 'low' ? 6 : world.windLeaves.length;
    for (let i = 0; i < leafCount; i++) {
      const leaf = world.windLeaves[i];
      leaf.phase += dt * 4.0;
      leaf.x += leaf.speedX * dt;
      leaf.y += Math.sin(leaf.phase) * 28 * dt;
      if (leaf.x < -24) {
        leaf.x = world.width + 24 + Math.random() * 80;
        leaf.y = 60 + Math.random() * (PLAYABLE_HEIGHT - 120);
      }
    }
  }

  for (let i = 0; i < world.particles.length; i++) {
    const p = world.particles[i];
    if (!p.active) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
      continue;
    }

    const lifeRatio = p.life / p.maxLife;
    if (p.shape === 'confetti') {
      // Crisp explosive burst decelerating into a soft fluttering paper fall
      const drag = Math.pow(0.22, dt);
      p.vx *= drag;
      p.flutterPhase += dt * 9.5;
      p.rotation += p.rotationSpeed * dt;
      p.vy = Math.min(145, p.vy + 240 * p.gravityScale * dt);
      p.x += (p.vx + Math.sin(p.flutterPhase) * 32) * dt;
      p.y += p.vy * dt;
      p.alpha = lifeRatio < 0.7 ? 1 : Math.max(0, 1 - (lifeRatio - 0.7) / 0.3);
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      p.alpha = 1 - lifeRatio;
    }
  }

  for (let i = 0; i < world.floatingScores.length; i++) {
    const fs = world.floatingScores[i];
    if (!fs.active) continue;
    fs.y += fs.vy * dt;
    fs.alpha -= dt * 1.35;
    if (fs.alpha <= 0) {
      fs.active = false;
    }
  }

  if (
    world.state === 'TITLE_MENU' ||
    world.state === 'STAGE_SELECT' ||
    world.state === 'READY' ||
    world.state === 'STAGE_CLEAR'
  ) {
    const idleSpeed = BASE_PIPE_SPEED * (world.state === 'STAGE_CLEAR' ? 0.35 : 0.55);
    world.groundOffset = (world.groundOffset + idleSpeed * dt) % 48;
    world.hillOffset = (world.hillOffset + idleSpeed * 0.14 * dt) % 360;
    world.reedOffset = (world.reedOffset + idleSpeed * 0.35 * dt) % 240;

    if (world.state === 'TITLE_MENU') {
      world.titleIntroProgress = Math.min(1, world.titleIntroProgress + dt / 0.75);
      const easeOut = 1 - Math.pow(1 - world.titleIntroProgress, 3);
      const introDrop = (1 - easeOut) * 20;
      duck.x = world.width * 0.5;
      duck.y = PLAYABLE_HEIGHT * 0.27 + introDrop + Math.sin(world.time * 4.2) * 9;
    } else if (world.state === 'STAGE_SELECT') {
      duck.x = world.width * 0.5;
      duck.y = PLAYABLE_HEIGHT * 0.27 + Math.sin(world.time * 4.4) * 10;
    } else if (world.state === 'READY') {
      duck.x = computeDuckX(world.width);
      duck.y = PLAYABLE_HEIGHT * 0.46 + Math.sin(world.time * 4.4) * 10;
    } else if (world.state === 'STAGE_CLEAR') {
      const hoverLerp = 1 - Math.exp(-4.5 * dt);
      duck.y += (PLAYABLE_HEIGHT * 0.38 - duck.y) * hoverLerp;
      duck.y += Math.sin(world.time * 6) * 1.2;
    }
    duck.rotation = Math.sin(world.time * 4.4 - 0.6) * 0.08;
    return;
  }

  if (world.state === 'PLAYING') {
    const speed = getActivePipeSpeed(world);
    const spacing = getActivePipeSpacing(world);
    const gravMult = world.mode === 'CAMPAIGN' ? level.gravityMultiplier : 1.0;

    world.groundOffset = (world.groundOffset + speed * dt) % 48;
    world.hillOffset = (world.hillOffset + speed * 0.14 * dt) % 360;
    world.reedOffset = (world.reedOffset + speed * 0.35 * dt) % 240;

    duck.vy = Math.min(MAX_FALL_SPEED, duck.vy + GRAVITY * gravMult * dt);
    duck.y += duck.vy * dt;

    if (duck.y < DUCK_RADIUS + 6) {
      duck.y = DUCK_RADIUS + 6;
      if (duck.vy < 0) duck.vy = 0;
    }

    if (duck.vy < 140) {
      duck.rotation += (-0.4 - duck.rotation) * (1 - Math.exp(-15 * dt));
    } else {
      const fallFactor = Math.min(1, (duck.vy - 140) / (MAX_FALL_SPEED - 140));
      const targetRot = -0.4 + fallFactor * 1.62;
      duck.rotation += (targetRot - duck.rotation) * (1 - Math.exp(-8 * dt));
    }

    if (world.desbravadorBoost && profile.tier !== 'low') {
      world.trailEmitCooldown -= dt;
      if (world.trailEmitCooldown <= 0) {
        world.trailEmitCooldown = 0.095;
        spawnParticle(
          world,
          profile.maxParticles,
          duck.x - 20,
          duck.y + 4,
          -speed * 0.35,
          (Math.random() - 0.5) * 20,
          2.2,
          0.32,
          Math.random() > 0.45 ? '#FACC15' : '#DC2626'
        );
      }
    }

    // 1. Update & collect Botton de Especialidade
    const spec = world.specialtyPickup;
    if (spec.active && !spec.collected) {
      spec.x -= speed * dt;
      spec.phase += dt * 4.2;
      spec.y = spec.baseY + Math.sin(spec.phase) * 7;

      const dx = duck.x - spec.x;
      const dy = duck.y - spec.y;
      if (dx * dx + dy * dy < (DUCK_RADIUS + 26) * (DUCK_RADIUS + 26)) {
        spec.collected = true;
        spec.active = false;
        world.specialtyFoundInRun = spec.specialtyId;

        const badge = getSpecialtyBadge(spec.specialtyId);
        const progress = loadProgress();
        const isNewSpecialty = !progress.collectedSpecialties.includes(badge.id);
        if (isNewSpecialty) {
          progress.collectedSpecialties.push(badge.id);
        }
        saveProgress(progress);

        emitConfettiExplosion(
          world,
          profile.maxParticles,
          isNewSpecialty ? 38 : 18,
          [
            badge.borderColor,
            badge.accentColor,
            '#FACC15',
            '#38BDF8',
            '#34D399',
            '#F472B6',
            '#FB923C',
            '#FFFFFF',
          ]
        );
        spawnFloatingScore(world, duck.x + 10, duck.y - 34, badge.name.toUpperCase() + '!', '#FEF08A');
        soundEngine.playSpecialtyCelebration(isNewSpecialty, world.activeUnit);
        haptics.celebrate();
        callbacks.onSpecialtyCollected?.(badge, progress.collectedSpecialties.length);
      } else if (spec.x < -45) {
        spec.active = false;
      }
    }

    // 2. Update & collect Desbravadores Emblem (rotates Voto -> Alvo -> Objetivo across sessions)
    const egg = world.emblemPickup;
    if (egg.active && !egg.collected) {
      egg.x -= speed * dt;
      egg.phase += dt * 4.5;
      egg.y = egg.baseY + Math.sin(egg.phase) * 8;

      const dx = duck.x - egg.x;
      const dy = duck.y - egg.y;
      if (dx * dx + dy * dy < (DUCK_RADIUS + 26) * (DUCK_RADIUS + 26)) {
        egg.collected = true;
        egg.active = false;
        world.easterEggFoundInRun = true;
        world.desbravadorBoost = true;
        world.emblemsCollected += 1;

        const progress = loadProgress();
        const idealIndex = progress.nextIdealIndex % DESBRAVADOR_IDEAIS.length;
        const selectedIdeal = DESBRAVADOR_IDEAIS[idealIndex];

        progress.easterEggUnlocked = true;
        progress.emblemsCollected = world.emblemsCollected;
        progress.nextIdealIndex = (idealIndex + 1) % DESBRAVADOR_IDEAIS.length;
        saveProgress(progress);

        emitCelebrationParticles(world, profile.maxParticles, DESBRAVADOR_COLORS);
        spawnFloatingScore(world, duck.x + 12, duck.y - 34, 'DESBRAVADOR!', '#FDE047');
        soundEngine.playEasterEgg(world.activeUnit);
        haptics.celebrate();
        callbacks.onEasterEggCollected?.(selectedIdeal, world.emblemsCollected);
      } else if (egg.x < -45) {
        egg.active = false;
      }
    }

    // Move finish gate
    if (world.finishGateX !== null) {
      world.finishGateX -= speed * dt;
      if (world.finishGateX <= duck.x) {
        triggerStageClear(world, profile.maxParticles, callbacks.onStateChange);
        return;
      }
    }

    // Move, oscillate & score pipes
    for (let i = world.pipes.length - 1; i >= 0; i--) {
      const pipe = world.pipes[i];
      pipe.x -= speed * dt;

      if (pipe.moveAmp > 0) {
        pipe.gapY = pipe.baseGapY + Math.sin(world.time * pipe.moveSpeed + pipe.movePhase) * pipe.moveAmp;
      }

      if (!pipe.passed && pipe.x + PIPE_WIDTH / 2 < duck.x) {
        pipe.passed = true;
        world.score += 1;
        soundEngine.playScore();
        spawnFloatingScore(world, duck.x + 14, duck.y - 26, '+1', '#FEF08A');

        if (world.mode === 'ENDLESS' && world.score % ENDLESS_PIPES_PER_STAGE === 0) {
          const endless = computeEndlessDifficulty(world.score);
          const progress = loadProgress();
          let progressDirty = false;
          if (endless.stage > progress.bestEndlessStage) {
            progress.bestEndlessStage = endless.stage;
            progressDirty = true;
          }

          if (!world.excellenceEarnedInRun && endless.stagesCleared >= EXCELLENCE_REQUIRED_STAGES) {
            world.excellenceEarnedInRun = true;
            world.desbravadorBoost = true;
            progress.excellenceInsigniaUnlocked = true;
            progress.easterEggUnlocked = true;
            progressDirty = true;
            saveProgress(progress);

            emitConfettiExplosion(world, profile.maxParticles, 54, [
              '#FACC15',
              '#DC2626',
              '#FEF08A',
              '#38BDF8',
              '#34D399',
              '#A855F7',
              '#FB923C',
              '#FFFFFF',
            ]);
            spawnFloatingScore(world, duck.x + 10, duck.y - 46, 'EXCELÊNCIA!', '#FDE047');
            soundEngine.playExcellenceCelebration(world.activeUnit);
            haptics.celebrate();
            callbacks.onExcellenceUnlocked?.(endless.stage);
          } else {
            if (progressDirty) saveProgress(progress);
            spawnFloatingScore(world, duck.x + 10, duck.y - 44, `FASE ${endless.stage}!`, '#FEF08A');
          }
        }

        callbacks.onScoreChange(
          world.score,
          world.mode === 'ENDLESS' ? Math.max(world.bestScore, world.score) : world.bestScore
        );
      }

      if (pipe.x + PIPE_WIDTH + PIPE_CAP_OVERHANG < -40) {
        world.pipes.splice(i, 1);
      }
    }

    // Spawn upcoming pipes
    const canSpawnMore =
      world.targetScore === null || world.spawnedPipesInStage < world.targetScore;
    if (canSpawnMore) {
      const lastPipe = world.pipes[world.pipes.length - 1];
      if (!lastPipe || lastPipe.x < world.width + 60) {
        const spawnX = lastPipe
          ? Math.max(world.width + 40, lastPipe.x + spacing)
          : world.width + 80;
        spawnPipe(world, spawnX);
      }
    }

    // Ground collision
    if (duck.y + DUCK_RADIUS >= PLAYABLE_HEIGHT) {
      duck.y = PLAYABLE_HEIGHT - DUCK_RADIUS;
      duck.vy = 0;
      triggerGameOver(world, profile.maxParticles, callbacks.onStateChange, true);
      return;
    }

    // Pipe collision (2px forgiving inset)
    const hitRadius = DUCK_RADIUS - 2;
    for (let i = 0; i < world.pipes.length; i++) {
      const pipe = world.pipes[i];
      if (pipe.x - PIPE_CAP_OVERHANG > duck.x + hitRadius) continue;
      if (pipe.x + PIPE_WIDTH + PIPE_CAP_OVERHANG < duck.x - hitRadius) continue;

      const topHeight = pipe.gapY - pipe.gapHeight / 2;
      const bottomY = pipe.gapY + pipe.gapHeight / 2;

      if (
        circleIntersectsRect(duck.x, duck.y, hitRadius, pipe.x, -200, PIPE_WIDTH, topHeight + 200) ||
        circleIntersectsRect(
          duck.x,
          duck.y,
          hitRadius,
          pipe.x - PIPE_CAP_OVERHANG + 2,
          topHeight - 28,
          PIPE_WIDTH + (PIPE_CAP_OVERHANG - 2) * 2,
          28
        ) ||
        circleIntersectsRect(
          duck.x,
          duck.y,
          hitRadius,
          pipe.x,
          bottomY,
          PIPE_WIDTH,
          PLAYABLE_HEIGHT - bottomY
        ) ||
        circleIntersectsRect(
          duck.x,
          duck.y,
          hitRadius,
          pipe.x - PIPE_CAP_OVERHANG + 2,
          bottomY,
          PIPE_WIDTH + (PIPE_CAP_OVERHANG - 2) * 2,
          28
        )
      ) {
        triggerGameOver(world, profile.maxParticles, callbacks.onStateChange, false);
        return;
      }
    }
  } else if (world.state === 'GAME_OVER') {
    if (duck.y + DUCK_RADIUS < PLAYABLE_HEIGHT) {
      duck.vy = Math.min(MAX_FALL_SPEED * 1.1, duck.vy + GRAVITY * dt);
      const nextY = duck.y + duck.vy * dt;
      if (nextY >= PLAYABLE_HEIGHT - DUCK_RADIUS) {
        duck.y = PLAYABLE_HEIGHT - DUCK_RADIUS;
        duck.vy = 0;
        soundEngine.playGroundThud(world.activeUnit);
        haptics.jump();
      } else {
        duck.y = nextY;
      }
      duck.rotation = Math.min(1.45, duck.rotation + dt * 5.2);
    }
  }
}

export function updateWorld(
  world: GameWorld,
  rawDt: number,
  profile: PerformanceProfile,
  callbacks: WorldCallbacks
): void {
  if (world.state === 'PAUSED') return;

  const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
  if (clampedDt > 0.025 && world.state === 'PLAYING') {
    const half = clampedDt * 0.5;
    stepWorld(world, half, profile, callbacks);
    if (world.state === 'PLAYING') {
      stepWorld(world, half, profile, callbacks);
    }
    return;
  }

  stepWorld(world, clampedDt, profile, callbacks);
}
