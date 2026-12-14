import { getLevelConfig } from './levels';
import {
  BASE_PIPE_GAP,
  BASE_PIPE_SPEED,
  GameWorld,
  PIPE_SPACING,
  PipeObstacle,
  PLAYABLE_HEIGHT,
} from './types';

export const ENDLESS_PIPES_PER_STAGE = 5;
export const EXCELLENCE_REQUIRED_STAGES = 10;
export const EXCELLENCE_REQUIRED_SCORE = ENDLESS_PIPES_PER_STAGE * EXCELLENCE_REQUIRED_STAGES;

export const ENDLESS_MAX_PIPE_SPEED = 258;
export const ENDLESS_MIN_PIPE_GAP = 134;
export const ENDLESS_MIN_PIPE_SPACING = 240;

export interface EndlessDifficulty {
  stage: number;
  stagesCleared: number;
  pipeSpeed: number;
  gapHeight: number;
  pipeSpacing: number;
  maxDeltaY: number;
  movingPipeChance: number;
  movingAmplitude: number;
  movingSpeed: number;
}

/**
 * Computes progressive Endless Mode difficulty from the player's current score.
 * Horizontal pipe speed increases smoothly while vertical gap height gently narrows
 * toward a fair, skill-based floor so progression stays noticeable even past stage 10.
 */
export function computeEndlessDifficulty(score: number): EndlessDifficulty {
  const safeScore = Math.max(0, score);
  const stagesCleared = Math.floor(safeScore / ENDLESS_PIPES_PER_STAGE);
  const stage = stagesCleared + 1;

  // Smooth exponential curves so difficulty rises immediately and keeps scaling past stage 10
  const speedFactor = 1 - Math.exp(-safeScore / 46);
  const gapFactor = 1 - Math.exp(-safeScore / 52);
  const spacingFactor = 1 - Math.exp(-safeScore / 60);

  const pipeSpeed = BASE_PIPE_SPEED + (ENDLESS_MAX_PIPE_SPEED - BASE_PIPE_SPEED) * speedFactor;
  const gapHeight = BASE_PIPE_GAP - (BASE_PIPE_GAP - ENDLESS_MIN_PIPE_GAP) * gapFactor;
  const pipeSpacing = PIPE_SPACING - (PIPE_SPACING - ENDLESS_MIN_PIPE_SPACING) * spacingFactor;

  // Keep consecutive vertical delta strictly reachable based on travel time between pipes
  const travelTime = pipeSpacing / pipeSpeed;
  const maxDeltaY = Math.min(155, Math.max(110, Math.round(travelTime * 124)));

  // Introduce gently oscillating pipes starting from Endless Stage 4 (score >= 15)
  let movingPipeChance = 0;
  let movingAmplitude = 0;
  let movingSpeed = 0;
  if (stage >= 4) {
    const moveRamp = Math.min(1, (stage - 3) / 10);
    movingPipeChance = 0.2 + moveRamp * 0.35;
    movingAmplitude = 16 + moveRamp * 12;
    movingSpeed = 1.4 + moveRamp * 0.55;
  }

  return {
    stage,
    stagesCleared,
    pipeSpeed,
    gapHeight,
    pipeSpacing,
    maxDeltaY,
    movingPipeChance,
    movingAmplitude,
    movingSpeed,
  };
}

export function getActivePipeSpeed(world: GameWorld): number {
  if (world.mode === 'CAMPAIGN') {
    return getLevelConfig(world.levelId).pipeSpeed;
  }
  return computeEndlessDifficulty(world.score).pipeSpeed;
}

export function getActivePipeSpacing(world: GameWorld): number {
  if (world.mode === 'CAMPAIGN') {
    return getLevelConfig(world.levelId).pipeSpacing;
  }
  return computeEndlessDifficulty(world.score).pipeSpacing;
}

export function createNextPipeObstacle(world: GameWorld, xPos: number): PipeObstacle {
  const isCampaign = world.mode === 'CAMPAIGN';
  let gapHeight: number;
  let maxDelta: number;
  let moveAmp = 0;
  let moveSpeed = 0;

  if (isCampaign) {
    const level = getLevelConfig(world.levelId);
    gapHeight = level.gapHeight;
    maxDelta = level.maxDeltaY;
    if (
      world.spawnedPipesInStage > 0 &&
      level.movingPipeChance > 0 &&
      Math.random() < level.movingPipeChance
    ) {
      moveAmp = level.movingAmplitude;
      moveSpeed = level.movingSpeed * (0.88 + Math.random() * 0.24);
    }
  } else {
    // Use the higher of current score or upcoming pipe index so ahead-of-player pipes reflect progression
    const effectiveProgress = Math.max(world.score, world.spawnedPipesInStage);
    const diff = computeEndlessDifficulty(effectiveProgress);
    gapHeight = diff.gapHeight;
    maxDelta = diff.maxDeltaY;
    if (
      world.spawnedPipesInStage > 0 &&
      diff.movingPipeChance > 0 &&
      Math.random() < diff.movingPipeChance
    ) {
      moveAmp = diff.movingAmplitude;
      moveSpeed = diff.movingSpeed * (0.9 + Math.random() * 0.2);
    }
  }

  const safeMargin = 78 + moveAmp;
  const minCenter = safeMargin + gapHeight / 2;
  const maxCenter = PLAYABLE_HEIGHT - safeMargin - gapHeight / 2;
  const effectiveMin = Math.min(minCenter, PLAYABLE_HEIGHT * 0.45);
  const effectiveMax = Math.max(maxCenter, PLAYABLE_HEIGHT * 0.55);

  let gapY: number;
  const lastPipe = world.pipes[world.pipes.length - 1];
  if (lastPipe) {
    // Account for both pipes potentially oscillating in opposite directions
    const effectiveMaxDelta = Math.max(72, maxDelta - moveAmp * 1.15 - lastPipe.moveAmp * 0.85);
    const low = Math.max(effectiveMin, lastPipe.baseGapY - effectiveMaxDelta);
    const high = Math.min(effectiveMax, lastPipe.baseGapY + effectiveMaxDelta);
    gapY = low + Math.random() * (high - low);
  } else {
    gapY = PLAYABLE_HEIGHT * 0.44 + (Math.random() - 0.5) * 90;
    gapY = Math.max(effectiveMin, Math.min(effectiveMax, gapY));
  }

  return {
    id: world.nextPipeId++,
    x: xPos,
    gapY,
    baseGapY: gapY,
    gapHeight,
    moveAmp,
    moveSpeed,
    movePhase: Math.random() * Math.PI * 2,
    passed: false,
    leafSeed: Math.random(),
  };
}
