import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  Check,
  Crown,
  Infinity as InfinityIcon,
  Lock,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from './firebase';
import { UnitMascotAvatar } from './components/UnitMascotAvatar';
import { soundEngine } from './game/audio';

const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then((mod) => ({ default: mod.LeaderboardModal }))
);
import {
  CLUB_FULL_NAME,
  CLUB_NAME,
  ClubUnitName,
  getClubUnitInfo,
  isAdminOnlyUnit,
  isRankingAdmin,
  LeaderboardRecord,
  loadLocalPlayerProfile,
  loadSelectedUnit,
  PlayerProfile,
  PUBLIC_CLUB_UNITS,
  saveLocalPlayerProfile,
  saveSelectedUnit,
} from './game/clubUnits';
import {
  DESBRAVADOR_LEMA,
  DesbravadorIdeal,
  getSpecialtyBadge,
  SPECIALTY_BADGES,
  SpecialtyBadge,
} from './game/desbravadores';
import {
  createWorld,
  emitSparkleOnDuck,
  resizeWorld,
  setWorldUnit,
  startStageReady,
  triggerJump,
  triggerTitleEasterEgg,
  updateWorld,
} from './game/engine';
import { UNIT_MASCOT_META } from './game/unitCharacters';
import { ExcellenceInsigniaIcon } from './components/ExcellenceInsigniaIcon';
import { SpecialtyPatchIcon } from './components/SpecialtyPatchIcon';
import {
  buildAuthoritativeCloudProgress,
  CampaignProgress,
  createEmptyProgress,
  getLevelConfig,
  LEVELS,
  loadProgress,
  loadProgressOwnerUid,
  mergeCloudProgress,
  saveProgress,
  saveProgressOwnerUid,
  TOTAL_LEVELS,
} from './game/levels';
import { computeEndlessDayNight } from './game/dayNight';
import { computeEndlessDifficulty, EXCELLENCE_REQUIRED_STAGES } from './game/obstacles';
import {
  AdaptiveFrameMonitor,
  detectInitialQualityTier,
  PERFORMANCE_PROFILES,
  PerformanceProfile,
} from './game/perf';
import { renderWorld } from './game/renderer';
import {
  DESBRAVADORES_LOGO_URL,
  GameMode,
  GameState,
  GameWorld,
  getMedalForScore,
  RESTART_COOLDOWN_MS,
  WORLD_HEIGHT,
} from './game/types';
import {
  buildPlayerProgressStats,
  fetchMyLeaderboardEntry,
  syncPlayerToLeaderboard,
} from './services/leaderboardService';

function MedalBadge({ score }: { score: number }) {
  const medal = getMedalForScore(score);
  if (medal.tier === 'none') return null;

  return (
    <div className="flex items-center justify-center gap-2.5 text-sm font-semibold text-emerald-950">
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 shadow-sm"
        style={{
          background: `linear-gradient(135deg, ${medal.primaryColor}, ${medal.secondaryColor})`,
          borderColor: medal.rimColor,
        }}
        aria-hidden="true"
      >
        <Award className="h-5 w-5 text-amber-950" />
      </span>
      <span>{medal.label}</span>
    </div>
  );
}

type InGamePopup =
  | { kind: 'ideal'; ideal: DesbravadorIdeal }
  | { kind: 'specialty'; badge: SpecialtyBadge }
  | { kind: 'excellence'; stage: number };

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const perfMonitorRef = useRef<AdaptiveFrameMonitor>(
    new AdaptiveFrameMonitor(detectInitialQualityTier())
  );
  const profileRef = useRef<PerformanceProfile>(perfMonitorRef.current.getProfile());
  const secretTapCountRef = useRef<number>(0);
  const secretTapTimeoutRef = useRef<number | null>(null);
  const popupTimerRef = useRef<number | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [gameMode, setGameMode] = useState<GameMode>('CAMPAIGN');
  const [currentLevelId, setCurrentLevelId] = useState<number>(() => loadProgress().unlockedLevel);
  const [progress, setProgress] = useState<CampaignProgress>(() => loadProgress());
  const [score, setScore] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(() => loadProgress().endlessBestScore);
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [showEasterEggModal, setShowEasterEggModal] = useState<boolean>(false);
  const [activePopup, setActivePopup] = useState<InGamePopup | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(() =>
    loadLocalPlayerProfile()
  );
  const [selectedUnit, setSelectedUnit] = useState<ClubUnitName>(() => loadSelectedUnit());
  const [registeredUnit, setRegisteredUnit] = useState<ClubUnitName | null>(null);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState<boolean>(false);
  const [leaderboardInitialTab, setLeaderboardInitialTab] = useState<
    'units' | 'players' | 'profile'
  >('units');

  const authUserRef = useRef<User | null>(authUser);
  const playerProfileRef = useRef<PlayerProfile | null>(playerProfile);
  const registeredUnitRef = useRef<ClubUnitName | null>(registeredUnit);
  const isModalCoveringRef = useRef<boolean>(false);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  useEffect(() => {
    playerProfileRef.current = playerProfile;
  }, [playerProfile]);

  useEffect(() => {
    registeredUnitRef.current = registeredUnit;
  }, [registeredUnit]);

  useEffect(() => {
    isModalCoveringRef.current = showLeaderboardModal || showEasterEggModal;
  }, [showEasterEggModal, showLeaderboardModal]);

  useEffect(() => {
    const effectiveUnit = authUser && registeredUnit ? registeredUnit : selectedUnit;
    soundEngine.setUnit(effectiveUnit);
    const world = worldRef.current;
    if (world) {
      setWorldUnit(world, effectiveUnit);
    }
  }, [authUser, registeredUnit, selectedUnit]);

  const activeLevel = getLevelConfig(currentLevelId);

  const syncCloudProgressIfSignedIn = useCallback((latestProgress: CampaignProgress) => {
    const currentUser = authUserRef.current;
    const lockedUnit = registeredUnitRef.current;
    const currentProfile = playerProfileRef.current;
    // Only logged-in players with a confirmed unit participate in the ranking & cloud sync
    if (currentUser && currentUser.emailVerified && lockedUnit && currentProfile) {
      saveProgressOwnerUid(currentUser.uid);
      syncPlayerToLeaderboard(
        currentUser,
        { playerName: currentProfile.playerName, unit: lockedUnit },
        buildPlayerProgressStats(latestProgress)
      ).catch(() => {});
    }
  }, []);

  const applyCloudRecordToProgress = useCallback(
    (
      uid: string,
      remote: LeaderboardRecord,
      options?: { authoritative?: boolean }
    ): CampaignProgress => {
      const local = loadProgress();
      const prevOwnerUid = loadProgressOwnerUid();
      const mergeWithLocal = !options?.authoritative && (!prevOwnerUid || prevOwnerUid === uid);
      const nextProgress = options?.authoritative
        ? buildAuthoritativeCloudProgress(local, remote)
        : mergeCloudProgress(local, remote, mergeWithLocal);

      saveProgress(nextProgress);
      saveProgressOwnerUid(uid);
      setProgress(nextProgress);
      setBestScore(nextProgress.endlessBestScore);

      const world = worldRef.current;
      if (world) {
        if (world.state === 'TITLE_MENU' || world.state === 'STAGE_SELECT') {
          world.levelId = nextProgress.unlockedLevel;
          setCurrentLevelId(nextProgress.unlockedLevel);
        }
        if (world.mode === 'ENDLESS') {
          world.bestScore = nextProgress.endlessBestScore;
        }
      } else {
        setCurrentLevelId(nextProgress.unlockedLevel);
      }

      return nextProgress;
    },
    []
  );

  const syncFromWorld = useCallback(
    (world: GameWorld) => {
      const latest = loadProgress();
      setGameState(world.state);
      setGameMode(world.mode);
      setCurrentLevelId(world.levelId);
      setScore(world.score);
      setBestScore(world.bestScore);
      setIsNewRecord(world.isNewRecord);
      setProgress(latest);

      if (world.state === 'GAME_OVER' || world.state === 'STAGE_CLEAR') {
        syncCloudProgressIfSignedIn(latest);
      }
    },
    [syncCloudProgressIfSignedIn]
  );

  const handleSelectUnitMascot = useCallback((unit: ClubUnitName) => {
    // Logged-in players cannot switch characters or units; guests cannot pick admin-only units
    if (authUserRef.current || isAdminOnlyUnit(unit)) return;
    soundEngine.unlock();
    soundEngine.setUnit(unit);
    saveSelectedUnit(unit);
    setSelectedUnit(unit);
    const world = worldRef.current;
    if (world) {
      setWorldUnit(world, unit);
      emitSparkleOnDuck(world, profileRef.current.maxParticles);
    }
    soundEngine.playUnitCall(unit);
  }, []);

  const handleRegisteredUnit = useCallback((unit: ClubUnitName | null) => {
    registeredUnitRef.current = unit;
    setRegisteredUnit(unit);
    if (unit) {
      saveSelectedUnit(unit);
      setSelectedUnit(unit);
      soundEngine.setUnit(unit);
      const world = worldRef.current;
      if (world) {
        setWorldUnit(world, unit);
      }
    }
  }, []);

  const handleSaveProfile = useCallback((nextProfile: PlayerProfile) => {
    const lockedUnit = registeredUnitRef.current;
    const enforcedProfile: PlayerProfile = lockedUnit
      ? { playerName: nextProfile.playerName, unit: lockedUnit }
      : nextProfile;
    saveLocalPlayerProfile(enforcedProfile);
    soundEngine.setUnit(enforcedProfile.unit);
    playerProfileRef.current = enforcedProfile;
    setPlayerProfile(enforcedProfile);
    saveSelectedUnit(enforcedProfile.unit);
    setSelectedUnit(enforcedProfile.unit);
    const world = worldRef.current;
    if (world) {
      setWorldUnit(world, enforcedProfile.unit);
    }
  }, []);

  const openLeaderboard = useCallback(
    (tab: 'units' | 'players' | 'profile' = 'units') => {
      soundEngine.unlock();
      setShowEasterEggModal(false);
      setLeaderboardInitialTab(tab);
      setShowLeaderboardModal(true);
    },
    []
  );

  // Firebase Auth listener & authoritative unit lock + full cloud progress hydration
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      authUserRef.current = user;
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        registeredUnitRef.current = null;
        setRegisteredUnit(null);
        setSelectedUnit((prev) => {
          if (isAdminOnlyUnit(prev)) {
            saveSelectedUnit('Águias');
            return 'Águias';
          }
          return prev;
        });
        return;
      }

      try {
        const remote = await fetchMyLeaderboardEntry(user.uid);
        if (cancelled) return;

        if (remote) {
          // Authoritative unit lock from Firestore overrides any local guest unit selection
          const lockedProfile: PlayerProfile = {
            playerName: remote.playerName,
            unit: remote.unit,
          };
          registeredUnitRef.current = remote.unit;
          setRegisteredUnit(remote.unit);
          saveLocalPlayerProfile(lockedProfile);
          playerProfileRef.current = lockedProfile;
          setPlayerProfile(lockedProfile);
          saveSelectedUnit(remote.unit);
          setSelectedUnit(remote.unit);
          soundEngine.setUnit(remote.unit);
          if (worldRef.current) {
            setWorldUnit(worldRef.current, remote.unit);
          }

          // Hydrate stage, completed levels, bottons, emblems, excellence & records from cloud
          const hydratedProgress = applyCloudRecordToProgress(user.uid, remote);

          if (user.emailVerified) {
            await syncPlayerToLeaderboard(
              user,
              lockedProfile,
              buildPlayerProgressStats(hydratedProgress)
            );
          }
        } else {
          // Brand-new signed-in account: prevent inheriting another account's local progress on shared devices
          const prevOwnerUid = loadProgressOwnerUid();
          if (prevOwnerUid && prevOwnerUid !== user.uid) {
            const fresh = createEmptyProgress();
            saveProgress(fresh);
            setProgress(fresh);
            setBestScore(0);
            setCurrentLevelId(1);
            if (worldRef.current && worldRef.current.state === 'TITLE_MENU') {
              worldRef.current.levelId = 1;
            }
          }
          registeredUnitRef.current = null;
          setRegisteredUnit(null);
          if (!isRankingAdmin(user)) {
            setSelectedUnit((prev) => {
              if (isAdminOnlyUnit(prev)) {
                saveSelectedUnit('Águias');
                return 'Águias';
              }
              return prev;
            });
          }
        }
      } catch {
        // Non-blocking: player can still open the modal and retry syncing manually
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [applyCloudRecordToProgress]);

  const showInGamePopup = useCallback((popup: InGamePopup, durationMs: number) => {
    setActivePopup(popup);
    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
    }
    popupTimerRef.current = window.setTimeout(() => {
      setActivePopup(null);
    }, durationMs);
  }, []);

  const handleSecretDuckTap = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world || world.state !== 'TITLE_MENU') return;

    secretTapCountRef.current += 1;
    emitSparkleOnDuck(world, profileRef.current.maxParticles);

    if (secretTapTimeoutRef.current !== null) {
      window.clearTimeout(secretTapTimeoutRef.current);
    }
    secretTapTimeoutRef.current = window.setTimeout(() => {
      secretTapCountRef.current = 0;
    }, 2400);

    if (secretTapCountRef.current >= 5) {
      secretTapCountRef.current = 0;
      triggerTitleEasterEgg(world, profileRef.current.maxParticles);
      const latest = loadProgress();
      setProgress(latest);
      syncCloudProgressIfSignedIn(latest);
      setShowEasterEggModal(true);
    } else {
      soundEngine.playUnitCall(world.activeUnit);
    }
  }, [syncCloudProgressIfSignedIn]);

  const handleStartCampaignLevel = useCallback(
    (levelId: number) => {
      soundEngine.unlock();
      const world = worldRef.current;
      if (!world) return;
      setShowEasterEggModal(false);
      startStageReady(world, 'CAMPAIGN', levelId);
      syncFromWorld(world);
    },
    [syncFromWorld]
  );

  const handleStartEndless = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world) return;
    setShowEasterEggModal(false);
    startStageReady(world, 'ENDLESS', 1);
    syncFromWorld(world);
  }, [syncFromWorld]);

  const handleOpenStageSelect = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world) return;
    setShowEasterEggModal(false);
    world.state = 'STAGE_SELECT';
    setProgress(loadProgress());
    setGameState('STAGE_SELECT');
  }, []);

  const handleBackToTitle = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    const latest = loadProgress();
    world.state = 'TITLE_MENU';
    world.mode = 'CAMPAIGN';
    world.levelId = latest.unlockedLevel;
    world.pipes.length = 0;
    world.finishGateX = null;
    world.emblemPickup.active = false;
    world.specialtyPickup.active = false;
    world.duck.isDead = false;
    world.titleIntroProgress = 0;
    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
      popupTimerRef.current = null;
    }
    setActivePopup(null);
    syncFromWorld(world);
  }, [syncFromWorld]);

  const handleFlapAction = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world) return;

    if (world.state === 'READY' || world.state === 'PLAYING') {
      const wasReady = world.state === 'READY';
      triggerJump(world, profileRef.current.maxParticles);
      if (wasReady) {
        setGameState('PLAYING');
      }
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world) return;

    if (world.state === 'PLAYING') {
      world.state = 'PAUSED';
      setGameState('PAUSED');
    } else if (world.state === 'PAUSED') {
      world.state = 'PLAYING';
      setGameState('PLAYING');
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  const handleRetryCurrent = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world) return;
    if (
      (world.state === 'GAME_OVER' || world.state === 'STAGE_CLEAR') &&
      performance.now() - world.gameOverTimestamp < RESTART_COOLDOWN_MS
    ) {
      return;
    }
    startStageReady(world, world.mode, world.levelId);
    syncFromWorld(world);
  }, [syncFromWorld]);

  const handleNextLevel = useCallback(() => {
    soundEngine.unlock();
    const world = worldRef.current;
    if (!world) return;
    if (
      world.state === 'STAGE_CLEAR' &&
      performance.now() - world.gameOverTimestamp < RESTART_COOLDOWN_MS
    ) {
      return;
    }
    if (world.levelId < TOTAL_LEVELS) {
      startStageReady(world, 'CAMPAIGN', world.levelId + 1);
      syncFromWorld(world);
    } else {
      handleOpenStageSelect();
    }
  }, [handleOpenStageSelect, syncFromWorld]);

  // Canvas resize & adaptive 60/90/120fps requestAnimationFrame loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // alpha: false eliminates compositor blending on mobile GPUs; desynchronized reduces touch latency
    const ctx = canvas.getContext('2d', {
      alpha: false,
      desynchronized: true,
    });
    if (!ctx) return;

    const updateCanvasSize = () => {
      const profile = profileRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
      const cssW = window.innerWidth;
      const cssH = window.innerHeight;
      const nextW = Math.max(1, Math.round(cssW * dpr));
      const nextH = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      const logicalWidth = Math.max(360, (cssW / Math.max(1, cssH)) * WORLD_HEIGHT);
      if (!worldRef.current) {
        worldRef.current = createWorld(logicalWidth);
        syncFromWorld(worldRef.current);
      } else {
        resizeWorld(worldRef.current, logicalWidth);
      }
    };

    let rafId = 0;
    let lastTime = performance.now();
    let staticFrameRendered = false;

    const handleResize = () => {
      updateCanvasSize();
      staticFrameRendered = false;
    };

    updateCanvasSize();
    window.addEventListener('resize', handleResize);

    const callbacks = {
      onScoreChange: (newScore: number, newBest: number) => {
        setScore(newScore);
        setBestScore(newBest);
      },
      onStateChange: (updatedWorld: GameWorld) => {
        syncFromWorld(updatedWorld);
      },
      onEasterEggCollected: (ideal: DesbravadorIdeal) => {
        const latest = loadProgress();
        setProgress(latest);
        syncCloudProgressIfSignedIn(latest);
        showInGamePopup({ kind: 'ideal', ideal }, ideal.durationMs);
      },
      onSpecialtyCollected: (badge: SpecialtyBadge) => {
        const latest = loadProgress();
        setProgress(latest);
        syncCloudProgressIfSignedIn(latest);
        showInGamePopup({ kind: 'specialty', badge }, 5500);
      },
      onExcellenceUnlocked: (endlessStage: number) => {
        const latest = loadProgress();
        setProgress(latest);
        syncCloudProgressIfSignedIn(latest);
        showInGamePopup({ kind: 'excellence', stage: endlessStage }, 7500);
      },
    };

    const frame = (now: number) => {
      const frameMs = now - lastTime;
      lastTime = now;

      // Save battery & prevent false quality downgrades while app/tab is hidden
      if (document.hidden) {
        staticFrameRendered = false;
        rafId = requestAnimationFrame(frame);
        return;
      }

      const world = worldRef.current;
      if (world) {
        const isFrozenView =
          world.state === 'PAUSED' ||
          (isModalCoveringRef.current && world.state !== 'PLAYING');

        if (isFrozenView) {
          if (!staticFrameRendered) {
            renderWorld(ctx, world, canvas.width, canvas.height, profileRef.current);
            staticFrameRendered = true;
          }
          rafId = requestAnimationFrame(frame);
          return;
        }

        staticFrameRendered = false;

        // Adaptive performance watchdog: gently scales down density on modest phones if needed
        const downgradedTier = perfMonitorRef.current.sample(frameMs);
        if (downgradedTier) {
          profileRef.current = PERFORMANCE_PROFILES[downgradedTier];
          updateCanvasSize();
        }

        const dt = frameMs / 1000;
        const profile = profileRef.current;
        updateWorld(world, dt, profile, callbacks);
        renderWorld(ctx, world, canvas.width, canvas.height, profile);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      if (secretTapTimeoutRef.current !== null) {
        window.clearTimeout(secretTapTimeoutRef.current);
      }
      if (popupTimerRef.current !== null) {
        window.clearTimeout(popupTimerRef.current);
      }
    };
  }, [showInGamePopup, syncCloudProgressIfSignedIn, syncFromWorld]);

  // Auto-pause on tab hide and re-unlock audio when returning
  useEffect(() => {
    const onVisibility = () => {
      const world = worldRef.current;
      if (document.hidden && world && world.state === 'PLAYING') {
        world.state = 'PAUSED';
        setGameState('PAUSED');
      } else if (!document.hidden) {
        soundEngine.unlock();
      }
    };
    const onAnyGesture = () => {
      soundEngine.unlock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('touchstart', onAnyGesture, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('touchstart', onAnyGesture);
    };
  }, []);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showLeaderboardModal) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setShowLeaderboardModal(false);
        }
        return;
      }

      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
        return;
      }

      if (e.repeat) return;
      soundEngine.unlock();

      const world = worldRef.current;
      if (!world) return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (showEasterEggModal) {
          setShowEasterEggModal(false);
          return;
        }
        if (world.state === 'TITLE_MENU') {
          startStageReady(world, 'CAMPAIGN', loadProgress().unlockedLevel);
          syncFromWorld(world);
          triggerJump(world, profileRef.current.maxParticles);
          setGameState('PLAYING');
        } else if (world.state === 'READY' || world.state === 'PLAYING') {
          handleFlapAction();
        } else if (world.state === 'GAME_OVER') {
          handleRetryCurrent();
        } else if (world.state === 'STAGE_CLEAR') {
          handleNextLevel();
        } else if (world.state === 'PAUSED') {
          handleTogglePause();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (showEasterEggModal) {
          e.preventDefault();
          setShowEasterEggModal(false);
        } else if (world.state === 'PLAYING' || world.state === 'PAUSED') {
          e.preventDefault();
          handleTogglePause();
        } else if (world.state === 'STAGE_SELECT') {
          e.preventDefault();
          handleBackToTitle();
        }
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBackToTitle,
    handleFlapAction,
    handleNextLevel,
    handleRetryCurrent,
    handleToggleMute,
    handleTogglePause,
    showEasterEggModal,
    showLeaderboardModal,
    syncFromWorld,
  ]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (showLeaderboardModal || showEasterEggModal) return;
    if ((e.target as HTMLElement).closest('button, input, form')) return;
    if (gameState === 'READY' || gameState === 'PLAYING') {
      e.preventDefault();
      handleFlapAction();
    }
  };

  const progressRatio =
    gameMode === 'CAMPAIGN'
      ? Math.min(1, score / Math.max(1, activeLevel.targetPipes))
      : 0;
  const endlessInfo = computeEndlessDifficulty(score);
  const endlessDayNight = computeEndlessDayNight(score);

  return (
    <main
      className="relative h-dvh w-screen overflow-hidden select-none touch-none bg-[#1B4332]"
      onPointerDown={handleStagePointerDown}
    >
      {/* Full-viewport optimized Pond World Canvas */}
      <canvas
        ref={canvasRef}
        className="game-canvas block h-full w-full cursor-pointer"
        aria-label="Área do jogo Voa desbravador, voa!"
      />

      {/* Minimal Top-Right HUD Controls */}
      <div className="pointer-events-none fixed top-4 right-4 z-20 flex items-center gap-2 sm:top-5 sm:right-6">
        {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
          <button
            type="button"
            onClick={handleTogglePause}
            aria-label={gameState === 'PAUSED' ? 'Continuar jogo' : 'Pausar jogo'}
            className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#143326] bg-[#FEF9C3] text-[#143326] shadow-[0_3px_0_#143326] transition-transform duration-150 hover:bg-[#FEF08A] active:translate-y-0.5 active:shadow-[0_1px_0_#143326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
          >
            {gameState === 'PAUSED' ? (
              <Play className="h-5 w-5 fill-current" />
            ) : (
              <Pause className="h-5 w-5 fill-current" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Ativar som' : 'Desativar som'}
          className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#143326] bg-[#FEF9C3] text-[#143326] shadow-[0_3px_0_#143326] transition-transform duration-150 hover:bg-[#FEF08A] active:translate-y-0.5 active:shadow-[0_1px_0_#143326] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Live Score & Stage Progress HUD during Active Play */}
      {(gameState === 'PLAYING' || gameState === 'READY' || gameState === 'PAUSED') && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-10 flex flex-col items-center px-16 sm:top-5">
          {gameMode === 'CAMPAIGN' ? (
            <>
              <div className="font-display score-stroke flex items-baseline gap-1.5 text-5xl font-bold leading-none tracking-tight text-white tabular-nums sm:text-6xl">
                <span>{score}</span>
                <span className="text-2xl text-[#FEF08A] sm:text-3xl">
                  / {activeLevel.targetPipes}
                </span>
              </div>

              <div className="mt-2 w-44 sm:w-52">
                <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-[#143326] bg-[#143326]/40">
                  <div
                    className="h-full bg-[#FACC15] transition-all duration-200"
                    style={{ width: `${Math.round(progressRatio * 100)}%` }}
                  />
                </div>
                <p className="mt-1 text-center text-xs font-bold text-white drop-shadow-[0_1.5px_2px_rgba(20,51,38,0.95)]">
                  Fase {activeLevel.id} · {activeLevel.name}
                </p>
              </div>
            </>
          ) : (
            <>
              <div
                className="font-display score-stroke text-6xl font-bold leading-none tracking-tight text-white tabular-nums sm:text-7xl"
                aria-live="polite"
              >
                {score}
              </div>
              <p className="mt-1.5 text-xs font-bold text-white drop-shadow-[0_1.5px_2px_rgba(20,51,38,0.95)] tabular-nums sm:text-sm">
                Modo Infinito · Fase {endlessInfo.stage} · {endlessDayNight.label}
                {bestScore > 0 && gameState === 'READY' ? ` · Recorde ${bestScore}` : ''}
                {worldRef.current?.excellenceEarnedInRun ? ' · ★ Excelência' : ''}
              </p>
            </>
          )}
        </div>
      )}

      {/* Non-blocking In-Game Desbravadores Ideal / Specialty / Excellence Popup */}
      {activePopup && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4"
          aria-live="polite"
        >
          {activePopup.kind === 'ideal' ? (
            <div className="flex w-full max-w-md items-center gap-3.5 rounded-2xl border-2 border-[#143326] bg-[#FFFDF2] px-4 py-3 shadow-[0_5px_0_#143326]">
              <img
                src={DESBRAVADORES_LOGO_URL}
                alt="Emblema Clube de Desbravadores"
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 object-contain"
              />
              <div className="min-w-0 text-left">
                <p className="font-display text-sm font-bold leading-tight text-[#DC2626] sm:text-base">
                  {activePopup.ideal.title}
                </p>
                <p className="mt-1 text-xs leading-snug font-semibold text-[#143326] sm:text-sm">
                  “{activePopup.ideal.text}”
                </p>
              </div>
            </div>
          ) : activePopup.kind === 'excellence' ? (
            <div className="flex w-full max-w-md items-center gap-3.5 rounded-2xl border-2 border-[#991B1B] bg-[#FFFDF2] px-4 py-3 shadow-[0_5px_0_#143326]">
              <ExcellenceInsigniaIcon className="h-12 w-22" />
              <div className="min-w-0 text-left">
                <p className="font-display text-sm font-bold leading-tight text-[#991B1B] sm:text-base">
                  Insígnia de Excelência!
                </p>
                <p className="mt-0.5 text-xs leading-snug font-semibold text-[#143326] sm:text-sm">
                  Você superou {EXCELLENCE_REQUIRED_STAGES} fases no Modo Infinito (Fase {activePopup.stage})!
                </p>
              </div>
            </div>
          ) : (
            <div className="flex w-full max-w-md items-center gap-3.5 rounded-2xl border-2 border-[#143326] bg-[#FFFDF2] px-4 py-3 shadow-[0_5px_0_#143326]">
              <SpecialtyPatchIcon badge={activePopup.badge} className="h-11 w-14" />
              <div className="min-w-0 text-left">
                <p
                  className="font-display text-sm font-bold leading-tight sm:text-base"
                  style={{ color: activePopup.badge.borderColor }}
                >
                  Especialidade · {activePopup.badge.name}
                </p>
                <p className="mt-0.5 text-xs leading-snug font-semibold text-[#143326] sm:text-sm">
                  {activePopup.badge.caption}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TITLE MENU OVERLAY */}
      {gameState === 'TITLE_MENU' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-4">
          {/* Secret 5-tap hitbox right over the hovering unit mascot */}
          <button
            type="button"
            onClick={handleSecretDuckTap}
            aria-label={`Mascote ${UNIT_MASCOT_META[selectedUnit].mascotName} da unidade ${selectedUnit}`}
            className="pointer-events-auto fixed top-[14%] left-1/2 h-24 w-28 -translate-x-1/2 cursor-pointer rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-yellow-300"
          />

          <div className="pointer-events-auto mt-24 flex w-full max-w-md flex-col items-center text-center sm:mt-26">
            <h1
              onClick={handleSecretDuckTap}
              className="font-display title-stroke cursor-pointer text-balance text-4xl font-bold tracking-tight text-[#FDE047] sm:text-5xl"
            >
              Voa desbravador, voa!
            </h1>
            <p className="font-display mt-1.5 text-sm font-bold tracking-wide text-[#143326] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)] sm:text-base">
              {CLUB_FULL_NAME} · {DESBRAVADOR_LEMA}
            </p>

            {/* Unit Mascot: Free switcher when playing without login; locked badge when signed in */}
            <div className="mt-3.5 w-full max-w-sm">
              {!authUser ? (
                <>
                  <div
                    role="radiogroup"
                    aria-label="Escolher personagem da unidade"
                    className="flex items-center justify-center gap-1.5"
                  >
                    {PUBLIC_CLUB_UNITS.map((unit) => {
                      const active = selectedUnit === unit.name;
                      return (
                        <button
                          key={unit.name}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={`${unit.name} — ${UNIT_MASCOT_META[unit.name].mascotName}`}
                          title={`${unit.name} (${UNIT_MASCOT_META[unit.name].mascotName})`}
                          onClick={() => handleSelectUnitMascot(unit.name)}
                          className={`inline-flex items-center justify-center rounded-xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 ${
                            active
                              ? '-translate-y-1 scale-105 ring-2 ring-[#143326] shadow-[0_3px_0_#143326]'
                              : 'opacity-85 hover:-translate-y-0.5 hover:opacity-100'
                          }`}
                        >
                          <UnitMascotAvatar unit={unit.name} size={38} />
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-[#143326] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                    {UNIT_MASCOT_META[selectedUnit].mascotName} · {selectedUnit} · Modo livre (sem ranking)
                  </p>
                </>
              ) : registeredUnit ? (
                <div className="mx-auto inline-flex items-center gap-2.5 rounded-2xl border-2 border-[#143326] bg-[#FFFDF2]/95 px-3.5 py-2 shadow-[0_3px_0_#143326]">
                  <UnitMascotAvatar unit={registeredUnit} size={38} />
                  <div className="text-left">
                    <p className="font-display text-sm font-bold leading-tight text-[#143326]">
                      {UNIT_MASCOT_META[registeredUnit].mascotName} · {registeredUnit}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-900/80">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>Personagem e unidade fixos no ranking</span>
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openLeaderboard('profile')}
                  className="mx-auto inline-flex items-center gap-2 rounded-2xl border-2 border-[#143326] bg-[#FEF9C3] px-4 py-2 text-xs font-bold text-[#143326] shadow-[0_3px_0_#143326] hover:bg-[#FEF08A]"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>Confirmar minha unidade fixa para o ranking</span>
                </button>
              )}
            </div>

            <div className="mt-4 flex w-full max-w-xs flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleStartCampaignLevel(progress.unlockedLevel)}
                className="font-display inline-flex min-h-13 w-full items-center justify-center gap-2.5 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-8 py-3 text-xl font-bold text-[#143326] whitespace-nowrap shadow-[0_5px_0_#143326] transition-transform duration-150 hover:bg-[#FDE047] active:translate-y-1 active:shadow-[0_1px_0_#143326] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-300"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>
                  {progress.completedLevels.length >= TOTAL_LEVELS
                    ? 'Jogar Fase 10'
                    : progress.unlockedLevel > 1
                      ? `Continuar Fase ${progress.unlockedLevel}`
                      : 'Jogar Fase 1'}
                </span>
              </button>

              <div className="grid w-full grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenStageSelect}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#143326] bg-[#FFFDF2] px-4 py-2.5 text-sm font-bold text-[#143326] whitespace-nowrap shadow-[0_3px_0_#143326] transition-transform duration-150 hover:bg-[#FEF9C3] active:translate-y-0.5 active:shadow-[0_1px_0_#143326]"
                >
                  <MapIcon className="h-4 w-4 shrink-0" />
                  <span>10 Fases</span>
                </button>

                <button
                  type="button"
                  onClick={handleStartEndless}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#143326] bg-[#FFFDF2] px-4 py-2.5 text-sm font-bold text-[#143326] whitespace-nowrap shadow-[0_3px_0_#143326] transition-transform duration-150 hover:bg-[#FEF9C3] active:translate-y-0.5 active:shadow-[0_1px_0_#143326]"
                >
                  <InfinityIcon className="h-4 w-4 shrink-0" />
                  <span>Infinito</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => openLeaderboard(authUser && !registeredUnit ? 'profile' : 'units')}
                className="inline-flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border-2 border-[#143326] bg-[#FFFDF2] px-4 py-2 text-sm font-bold text-[#143326] shadow-[0_3px_0_#143326] transition-transform duration-150 hover:bg-[#FEF9C3] active:translate-y-0.5 active:shadow-[0_1px_0_#143326]"
              >
                <span className="inline-flex items-center gap-2">
                  <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>Ranking · {CLUB_NAME}</span>
                </span>
                {authUser && registeredUnit ? (
                  <span
                    className="inline-flex max-w-[130px] items-center gap-1 truncate rounded-md border px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: getClubUnitInfo(registeredUnit).bgColor,
                      borderColor: getClubUnitInfo(registeredUnit).borderColor,
                      color: getClubUnitInfo(registeredUnit).accentColor,
                    }}
                  >
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">{registeredUnit}</span>
                  </span>
                ) : authUser ? (
                  <span className="text-[11px] font-bold text-amber-700">
                    Definir unidade
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-emerald-900/70">
                    Sem login · Entrar
                  </span>
                )}
              </button>

              <p className="pt-1 text-xs font-bold text-[#143326] drop-shadow-[0_1px_0_rgba(255,255,255,0.75)] tabular-nums">
                Progresso · {progress.completedLevels.length} de {TOTAL_LEVELS} fases concluídas
                {bestScore > 0 ? ` · Recorde Infinito ${bestScore}` : ''}
              </p>

              {/* Unlocked Desbravadores & Specialty Badges collection shortcut */}
              {(progress.easterEggUnlocked ||
                progress.collectedSpecialties.length > 0 ||
                progress.excellenceInsigniaUnlocked) && (
                <button
                  type="button"
                  onClick={() => setShowEasterEggModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-[#DC2626] bg-[#FFFDF2] px-3.5 py-1.5 text-xs font-bold text-[#143326] shadow-[0_2px_0_#143326] hover:bg-[#FEF9C3]"
                >
                  <img
                    src={DESBRAVADORES_LOGO_URL}
                    alt={`Clube de Desbravadores ${CLUB_NAME}`}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 object-contain"
                  />
                  <span>{CLUB_NAME}</span>
                  <span className="tabular-nums text-[#DC2626]">
                    · {progress.collectedSpecialties.length}/{SPECIALTY_BADGES.length} bottons
                  </span>
                  {progress.excellenceInsigniaUnlocked && (
                    <span className="text-amber-600" aria-label="Insígnia de Excelência conquistada">
                      ★
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DESBRAVADORES & SPECIALTY BADGES COLLECTION MODAL */}
      {showEasterEggModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F291E]/65 px-4 py-5">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] p-5 text-center shadow-[0_8px_0_#143326] sm:p-6">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-[#DC2626]/25 bg-[#FEF9C3]/70 p-2">
              <img
                src={DESBRAVADORES_LOGO_URL}
                alt={`Logo Oficial Clube de Desbravadores ${CLUB_NAME}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>

            <h2 className="font-display mt-3 text-2xl font-bold text-[#DC2626] sm:text-3xl">
              {CLUB_FULL_NAME}
            </h2>
            <p className="mt-0.5 text-xs font-bold tracking-wide text-emerald-900/75 uppercase">
              Clube de Desbravadores
            </p>
            <p className="mt-1 text-sm font-bold text-[#143326]">
              “{DESBRAVADOR_LEMA}”
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-900/75 tabular-nums">
              {progress.emblemsCollected > 0
                ? `${progress.emblemsCollected} emblema${progress.emblemsCollected > 1 ? 's' : ''} coletado${progress.emblemsCollected > 1 ? 's' : ''} · `
                : ''}
              Brilho do lenço ativado nos seus voos!
            </p>

            {/* Insígnia de Excelência Showcase */}
            <div
              className={`mt-4 flex items-center gap-3 rounded-2xl border-2 p-3 text-left ${
                progress.excellenceInsigniaUnlocked
                  ? 'border-[#CA8A04] bg-[#FEF9C3]/70'
                  : 'border-[#143326]/15 bg-emerald-950/5'
              }`}
            >
              <ExcellenceInsigniaIcon
                className="h-11 w-20"
                locked={!progress.excellenceInsigniaUnlocked}
              />
              <div className="min-w-0">
                <p
                  className={`font-display text-sm font-bold leading-tight ${
                    progress.excellenceInsigniaUnlocked ? 'text-[#991B1B]' : 'text-emerald-900/60'
                  }`}
                >
                  Insígnia de Excelência
                </p>
                <p className="mt-0.5 text-[11px] leading-snug font-semibold text-[#143326]/80">
                  {progress.excellenceInsigniaUnlocked
                    ? `Conquistada! Você passou de ${EXCELLENCE_REQUIRED_STAGES} fases no Modo Infinito.`
                    : `Passe de ${EXCELLENCE_REQUIRED_STAGES} fases no Modo Infinito para conquistar.`}
                </p>
              </div>
            </div>

            <div className="mt-4 border-t border-[#143326]/12 pt-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#143326]">
                <span>Bottons de Especialidades</span>
                <span className="tabular-nums text-[#DC2626]">
                  {progress.collectedSpecialties.length} de {SPECIALTY_BADGES.length}
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {SPECIALTY_BADGES.map((badge) => {
                  const unlocked = progress.collectedSpecialties.includes(badge.id);
                  return (
                    <div
                      key={badge.id}
                      className={`flex flex-col items-center rounded-xl border p-1.5 ${
                        unlocked
                          ? 'border-[#143326]/25 bg-white'
                          : 'border-[#143326]/10 bg-emerald-950/5'
                      }`}
                    >
                      <SpecialtyPatchIcon
                        badge={badge}
                        className="h-9 w-11"
                        locked={!unlocked}
                      />
                      <span
                        className={`mt-1 line-clamp-2 text-[10px] leading-tight font-bold ${
                          unlocked ? 'text-[#143326]' : 'text-emerald-900/45'
                        }`}
                      >
                        {badge.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowEasterEggModal(false)}
              className="font-display mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-6 py-2.5 text-lg font-bold text-[#143326] whitespace-nowrap shadow-[0_4px_0_#143326] hover:bg-[#FDE047] active:translate-y-0.5 active:shadow-[0_1px_0_#143326]"
            >
              Continuar aventura
            </button>
          </div>
        </div>
      )}

      {/* STAGE SELECT OVERLAY (10 FASES) */}
      {gameState === 'STAGE_SELECT' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0F291E]/65 p-4">
          <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] shadow-[0_8px_0_#143326]">
            <div className="flex items-center justify-between border-b border-[#143326]/12 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#143326] sm:text-3xl">
                  Escolha a Fase
                </h2>
                <p className="text-xs font-medium text-emerald-900/75 tabular-nums sm:text-sm">
                  {progress.completedLevels.length} de {TOTAL_LEVELS} fases concluídas · A dificuldade sobe a cada fase
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackToTitle}
                aria-label="Voltar ao menu"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#143326]/20 bg-emerald-50 text-[#143326] hover:bg-emerald-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3 sm:p-6 md:grid-cols-5">
              {LEVELS.map((lvl) => {
                const isCompleted = progress.completedLevels.includes(lvl.id);
                const isUnlocked = lvl.id <= progress.unlockedLevel;
                const isCurrent = lvl.id === progress.unlockedLevel && !isCompleted;

                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => handleStartCampaignLevel(lvl.id)}
                    className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 text-left transition-transform duration-150 ${
                      isUnlocked
                        ? isCurrent
                          ? 'border-[#143326] bg-[#FEF9C3] shadow-[0_4px_0_#143326] hover:-translate-y-0.5 active:translate-y-0.5'
                          : 'border-[#143326] bg-white shadow-[0_3px_0_#143326] hover:-translate-y-0.5 active:translate-y-0.5'
                        : 'cursor-not-allowed border-[#143326]/20 bg-emerald-950/5 opacity-70'
                    }`}
                  >
                    <div
                      className="flex h-11 w-full items-center justify-between px-3"
                      style={{
                        background: `linear-gradient(135deg, ${lvl.palette.skyTop}, ${lvl.palette.skyMid}, ${lvl.palette.skyBottom})`,
                      }}
                    >
                      <span className="font-display score-stroke text-lg font-bold text-white tabular-nums">
                        {lvl.id}
                      </span>

                      {isCompleted ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#143326] bg-[#34D399] text-[#143326]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      ) : !isUnlocked ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#143326]/70 text-white">
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                      ) : lvl.id === 10 ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#143326] bg-[#FACC15] text-[#143326]">
                          <Crown className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-2.5">
                      <p className="font-display text-sm font-bold leading-tight text-[#143326]">
                        {lvl.name}
                      </p>
                      <p className="mt-1.5 text-[11px] font-semibold text-emerald-900/70 tabular-nums">
                        {lvl.targetPipes} canos
                        {lvl.movingPipeChance > 0 ? ' · Móveis' : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* READY / GET READY CUE */}
      {gameState === 'READY' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[18%] z-10 flex flex-col items-center gap-2 px-6 text-center">
          {gameMode === 'CAMPAIGN' && (
            <p className="max-w-xs text-sm font-bold text-white drop-shadow-[0_2px_4px_rgba(20,51,38,0.95)]">
              {activeLevel.subtitle}
            </p>
          )}
          <div className="motion-safe-bounce animate-bounce rounded-2xl border-2 border-[#143326] bg-[#FEF9C3]/95 px-5 py-2.5 shadow-[0_4px_0_#143326]">
            <p className="font-display text-lg font-bold text-[#143326] sm:text-xl">
              Toque ou aperte Espaço para voar!
            </p>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {gameState === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0F291E]/60 px-6">
          <div className="w-full max-w-xs rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] p-6 text-center shadow-[0_8px_0_#143326]">
            <h2 className="font-display text-3xl font-bold text-[#143326]">Pausado</h2>
            <p className="mt-1.5 text-sm font-medium text-emerald-900/80 tabular-nums">
              {gameMode === 'CAMPAIGN'
                ? `Fase ${activeLevel.id} · ${score} / ${activeLevel.targetPipes} canos`
                : `Pontuação atual · ${score}`}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="font-display inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#143326] bg-[#FACC15] px-5 py-2.5 text-lg font-bold text-[#143326] whitespace-nowrap shadow-[0_4px_0_#143326] transition-transform duration-150 hover:bg-[#FDE047] active:translate-y-0.5 active:shadow-[0_1px_0_#143326]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Continuar</span>
              </button>

              <button
                type="button"
                onClick={handleRetryCurrent}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#143326]/25 bg-emerald-50 px-5 py-2 text-sm font-semibold text-[#143326] whitespace-nowrap transition-colors hover:bg-emerald-100"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reiniciar fase</span>
              </button>

              <button
                type="button"
                onClick={handleBackToTitle}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[#143326]/15 bg-white px-5 py-2 text-sm font-semibold text-emerald-900/80 whitespace-nowrap transition-colors hover:bg-emerald-50"
              >
                Voltar ao menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE CLEAR VICTORY OVERLAY */}
      {gameState === 'STAGE_CLEAR' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0F291E]/55 px-6">
          <div className="w-full max-w-sm rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] p-6 text-center shadow-[0_8px_0_#143326] sm:p-7">
            <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#143326] bg-[#FACC15] p-2 text-[#143326] shadow-[0_4px_0_#143326]">
              {worldRef.current?.easterEggFoundInRun ? (
                <img
                  src={DESBRAVADORES_LOGO_URL}
                  alt="Emblema Clube de Desbravadores"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              ) : activeLevel.id === TOTAL_LEVELS ? (
                <Crown className="h-8 w-8" />
              ) : (
                <Award className="h-8 w-8" />
              )}
            </div>

            <h2 className="font-display mt-4 text-3xl font-bold text-[#143326] sm:text-4xl">
              {activeLevel.id === TOTAL_LEVELS
                ? 'Todas as Fases Concluídas!'
                : `Fase ${activeLevel.id} Concluída!`}
            </h2>
            <p className="mt-1.5 text-sm font-semibold text-emerald-900/80">
              {activeLevel.name} · {activeLevel.targetPipes} canos superados
            </p>

            {worldRef.current?.easterEggFoundInRun && (
              <p className="mt-2 text-xs font-bold text-[#DC2626]">
                Emblema dos Desbravadores coletado nesta fase!
              </p>
            )}

            {worldRef.current?.specialtyFoundInRun && (
              <div className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl border border-[#143326]/15 bg-[#FEF9C3]/70 px-3 py-1">
                <SpecialtyPatchIcon
                  badge={getSpecialtyBadge(worldRef.current.specialtyFoundInRun)}
                  className="h-7 w-9"
                />
                <span className="text-xs font-bold text-[#143326]">
                  Botton: {getSpecialtyBadge(worldRef.current.specialtyFoundInRun).name}
                </span>
              </div>
            )}

            {activeLevel.id < TOTAL_LEVELS ? (
              <p className="mt-3 text-xs font-medium text-emerald-900/75">
                Próximo desafio: <strong>Fase {activeLevel.id + 1} — {getLevelConfig(activeLevel.id + 1).name}</strong>
              </p>
            ) : (
              <p className="mt-3 text-xs font-medium text-amber-800">
                Você dominou todas as 10 fases de Voa desbravador, voa! Que tal tentar o Modo Infinito agora?
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              {activeLevel.id < TOTAL_LEVELS ? (
                <button
                  type="button"
                  onClick={handleNextLevel}
                  className="font-display inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-6 py-3 text-xl font-bold text-[#143326] whitespace-nowrap shadow-[0_5px_0_#143326] transition-transform duration-150 hover:bg-[#FDE047] active:translate-y-1 active:shadow-[0_1px_0_#143326]"
                >
                  <span>Próxima Fase</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartEndless}
                  className="font-display inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-6 py-3 text-xl font-bold text-[#143326] whitespace-nowrap shadow-[0_5px_0_#143326] transition-transform duration-150 hover:bg-[#FDE047] active:translate-y-1 active:shadow-[0_1px_0_#143326]"
                >
                  <InfinityIcon className="h-5 w-5" />
                  <span>Jogar Modo Infinito</span>
                </button>
              )}

              <div className="grid w-full grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenStageSelect}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[#143326]/20 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#143326] whitespace-nowrap hover:bg-emerald-100 sm:text-sm"
                >
                  <MapIcon className="h-4 w-4 shrink-0" />
                  <span>10 Fases</span>
                </button>

                <button
                  type="button"
                  onClick={() => openLeaderboard(authUser && !registeredUnit ? 'profile' : 'units')}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[#143326]/20 bg-[#FEF9C3]/75 px-3 py-2 text-xs font-bold text-[#143326] whitespace-nowrap hover:bg-[#FEF08A] sm:text-sm"
                >
                  <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>Ranking</span>
                </button>
              </div>

              {!authUser && (
                <p className="text-[11px] font-semibold text-emerald-900/70">
                  Jogando sem conta · Pontuação não enviada ao ranking
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER SCORECARD */}
      {gameState === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0F291E]/55 px-6">
          <div className="w-full max-w-sm rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] p-6 text-center shadow-[0_8px_0_#143326] sm:p-7">
            <h2 className="font-display text-4xl font-bold text-[#143326]">Fim de Jogo</h2>

            {gameMode === 'CAMPAIGN' ? (
              <>
                <p className="mt-1 text-sm font-semibold text-emerald-900/75">
                  Fase {activeLevel.id} · {activeLevel.name}
                </p>

                <div className="mt-5 border-y border-[#143326]/12 py-4">
                  <span className="text-xs font-semibold text-emerald-900/70">Progresso na fase</span>
                  <div className="font-display mt-1 text-4xl font-bold text-[#143326] tabular-nums">
                    {score}{' '}
                    <span className="text-2xl text-emerald-900/55">/ {activeLevel.targetPipes}</span>
                  </div>
                  <div className="mx-auto mt-3 h-2.5 w-48 overflow-hidden rounded-full border border-[#143326]/30 bg-emerald-950/10">
                    <div
                      className="h-full bg-[#FACC15]"
                      style={{ width: `${Math.round(progressRatio * 100)}%` }}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm font-semibold text-emerald-900/75 tabular-nums">
                  Modo Infinito · Fase {endlessInfo.stage}
                </p>
                {isNewRecord && (
                  <p className="mt-1 text-sm font-bold text-amber-700">
                    Novo recorde alcançado!
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 divide-x divide-[#143326]/12 border-y border-[#143326]/12 py-4">
                  <div className="flex flex-col items-center px-2">
                    <span className="text-xs font-semibold text-emerald-900/70">Pontuação</span>
                    <span className="font-display mt-1 text-4xl font-bold text-[#143326] tabular-nums">
                      {score}
                    </span>
                  </div>
                  <div className="flex flex-col items-center px-2">
                    <span className="text-xs font-semibold text-emerald-900/70">Recorde</span>
                    <span className="font-display mt-1 text-4xl font-bold text-amber-600 tabular-nums">
                      {bestScore}
                    </span>
                  </div>
                </div>

                {worldRef.current?.excellenceEarnedInRun && (
                  <div className="mt-4 flex items-center justify-center gap-3 rounded-2xl border-2 border-[#CA8A04] bg-[#FEF9C3]/80 px-3 py-2 text-left">
                    <ExcellenceInsigniaIcon className="h-10 w-18" />
                    <div>
                      <p className="font-display text-sm font-bold text-[#991B1B]">
                        Insígnia de Excelência!
                      </p>
                      <p className="text-[11px] font-semibold text-[#143326]">
                        Mais de {EXCELLENCE_REQUIRED_STAGES} fases superadas!
                      </p>
                    </div>
                  </div>
                )}

                {score >= 5 && (
                  <div className="mt-3">
                    <MedalBadge score={score} />
                  </div>
                )}
              </>
            )}

            <div className="mt-6 flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={handleRetryCurrent}
                className="font-display inline-flex min-h-13 w-full items-center justify-center gap-2.5 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-6 py-3 text-xl font-bold text-[#143326] whitespace-nowrap shadow-[0_5px_0_#143326] transition-transform duration-150 hover:bg-[#FDE047] active:translate-y-1 active:shadow-[0_1px_0_#143326] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-300"
              >
                <RotateCcw className="h-5 w-5" />
                <span>Tentar novamente</span>
              </button>

              <button
                type="button"
                onClick={() => openLeaderboard(authUser && !registeredUnit ? 'profile' : 'units')}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#143326]/25 bg-[#FEF9C3]/75 px-4 py-2 text-sm font-bold text-[#143326] whitespace-nowrap hover:bg-[#FEF08A]"
              >
                <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {!authUser
                    ? 'Entrar no Ranking das Unidades'
                    : registeredUnit
                      ? 'Ranking das Unidades'
                      : 'Definir Unidade no Ranking'}
                </span>
              </button>

              {!authUser && (
                <p className="text-[11px] font-semibold text-emerald-900/70">
                  Jogando sem conta · Pontuação não enviada ao ranking
                </p>
              )}

              <div className="grid w-full grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenStageSelect}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[#143326]/20 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#143326] whitespace-nowrap hover:bg-emerald-100 sm:text-sm"
                >
                  <MapIcon className="h-4 w-4 shrink-0" />
                  <span>10 Fases</span>
                </button>
                <button
                  type="button"
                  onClick={handleBackToTitle}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[#143326]/20 bg-white px-3 py-2 text-xs font-semibold text-[#143326] whitespace-nowrap hover:bg-emerald-50 sm:text-sm"
                >
                  Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CLUB UNITS LEADERBOARD & PROFILE MODAL (lazy-loaded on demand) */}
      {showLeaderboardModal && (
        <Suspense fallback={null}>
          <LeaderboardModal
            isOpen={showLeaderboardModal}
            initialTab={leaderboardInitialTab}
            user={authUser}
            authReady={authReady}
            profile={playerProfile}
            registeredUnit={registeredUnit}
            selectedUnit={selectedUnit}
            progress={progress}
            onSaveProfile={handleSaveProfile}
            onRegisteredUnit={handleRegisteredUnit}
            onSyncCloudRecord={applyCloudRecordToProgress}
            onClose={() => setShowLeaderboardModal(false)}
          />
        </Suspense>
      )}
    </main>
  );
}
