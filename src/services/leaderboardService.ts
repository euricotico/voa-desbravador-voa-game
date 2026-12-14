import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ClubUnitName,
  isAdminOnlyUnit,
  isRankingAdmin,
  isValidClubUnit,
  LEADERBOARD_MAX_LEVELS,
  LEADERBOARD_MAX_SCORE,
  LEADERBOARD_MAX_SPECIALTIES,
  LeaderboardRecord,
  PLAYER_NAME_MIN_LENGTH,
  PlayerProfile,
  sanitizePlayerName,
  sortLeaderboardRecords,
} from '../game/clubUnits';
import { CampaignProgress, TOTAL_LEVELS } from '../game/levels';

const LEADERBOARD_COLLECTION = 'leaderboard';
const MAX_ENDLESS_STAGE = 1000;
const MAX_EMBLEMS = 10000;
const VALID_SPECIALTY_IDS: readonly string[] = [
  'acampamento',
  'astronomia',
  'primeiros_socorros',
  'natacao',
  'nos_amarras',
  'fogueira',
  'ciclismo',
  'musica',
];

export interface PlayerProgressStats {
  bestScore: number;
  completedLevelsCount: number;
  specialtiesCount: number;
  excellenceUnlocked: boolean;
  unlockedLevel: number;
  completedLevels: number[];
  collectedSpecialties: string[];
  endlessBestScore: number;
  bestEndlessStage: number;
  emblemsCollected: number;
  easterEggUnlocked: boolean;
}

export function buildPlayerProgressStats(progress: CampaignProgress): PlayerProgressStats {
  const completedLevels = sanitizeCompletedLevels(progress.completedLevels);
  const collectedSpecialties = sanitizeSpecialties(progress.collectedSpecialties);
  const highestCompleted =
    completedLevels.length > 0 ? completedLevels[completedLevels.length - 1] : 0;
  const unlockedLevel = clampInt(
    Math.max(progress.unlockedLevel, Math.min(TOTAL_LEVELS, highestCompleted + 1)),
    1,
    LEADERBOARD_MAX_LEVELS
  );
  const endlessBestScore = clampInt(progress.endlessBestScore, 0, LEADERBOARD_MAX_SCORE);
  const bestScore = clampInt(
    Math.max(progress.bestRunScore, endlessBestScore),
    0,
    LEADERBOARD_MAX_SCORE
  );

  return {
    bestScore,
    completedLevelsCount: clampInt(completedLevels.length, 0, LEADERBOARD_MAX_LEVELS),
    specialtiesCount: clampInt(collectedSpecialties.length, 0, LEADERBOARD_MAX_SPECIALTIES),
    excellenceUnlocked: Boolean(progress.excellenceInsigniaUnlocked),
    unlockedLevel,
    completedLevels,
    collectedSpecialties,
    endlessBestScore,
    bestEndlessStage: clampInt(progress.bestEndlessStage, 0, MAX_ENDLESS_STAGE),
    emblemsCollected: clampInt(progress.emblemsCollected, 0, MAX_EMBLEMS),
    easterEggUnlocked: Boolean(progress.easterEggUnlocked),
  };
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function sanitizeCompletedLevels(raw: unknown, minCount = 0): number[] {
  const set = new Set<number>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const n = Number(item);
      if (Number.isInteger(n) && n >= 1 && n <= LEADERBOARD_MAX_LEVELS) {
        set.add(n);
      }
    }
  }
  const safeMin = clampInt(minCount, 0, LEADERBOARD_MAX_LEVELS);
  if (set.size < safeMin) {
    for (let lvl = 1; lvl <= LEADERBOARD_MAX_LEVELS && set.size < safeMin; lvl++) {
      set.add(lvl);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

function sanitizeSpecialties(raw: unknown, minCount = 0): string[] {
  const set = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_SPECIALTY_IDS.includes(item)) {
        set.add(item);
      }
    }
  }
  const safeMin = clampInt(minCount, 0, LEADERBOARD_MAX_SPECIALTIES);
  if (set.size < safeMin) {
    for (const id of VALID_SPECIALTY_IDS) {
      if (set.size >= safeMin) break;
      set.add(id);
    }
  }
  return Array.from(set);
}

function arraysEqual<T>(a: readonly T[] | undefined, b: readonly T[] | undefined): boolean {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function parseRecord(raw: Record<string, unknown>, docId: string): LeaderboardRecord | null {
  const playerName = typeof raw.playerName === 'string' ? sanitizePlayerName(raw.playerName) : '';
  if (playerName.length < PLAYER_NAME_MIN_LENGTH || !isValidClubUnit(raw.unit)) {
    return null;
  }
  const record: LeaderboardRecord = {
    uid: typeof raw.uid === 'string' ? raw.uid : docId,
    playerName,
    unit: raw.unit,
    bestScore: clampInt(Number(raw.bestScore ?? 0), 0, LEADERBOARD_MAX_SCORE),
    completedLevelsCount: clampInt(
      Number(raw.completedLevelsCount ?? 0),
      0,
      LEADERBOARD_MAX_LEVELS
    ),
    specialtiesCount: clampInt(
      Number(raw.specialtiesCount ?? 0),
      0,
      LEADERBOARD_MAX_SPECIALTIES
    ),
    excellenceUnlocked: Boolean(raw.excellenceUnlocked),
    visibility: 'public',
  };

  if (typeof raw.unlockedLevel === 'number') {
    record.unlockedLevel = clampInt(raw.unlockedLevel, 1, LEADERBOARD_MAX_LEVELS);
  }
  if (Array.isArray(raw.completedLevels)) {
    record.completedLevels = sanitizeCompletedLevels(raw.completedLevels);
  }
  if (Array.isArray(raw.collectedSpecialties)) {
    record.collectedSpecialties = sanitizeSpecialties(raw.collectedSpecialties);
  }
  if (typeof raw.endlessBestScore === 'number') {
    record.endlessBestScore = clampInt(raw.endlessBestScore, 0, LEADERBOARD_MAX_SCORE);
  }
  if (typeof raw.bestEndlessStage === 'number') {
    record.bestEndlessStage = clampInt(raw.bestEndlessStage, 0, MAX_ENDLESS_STAGE);
  }
  if (typeof raw.emblemsCollected === 'number') {
    record.emblemsCollected = clampInt(raw.emblemsCollected, 0, MAX_EMBLEMS);
  }
  if (typeof raw.easterEggUnlocked === 'boolean') {
    record.easterEggUnlocked = raw.easterEggUnlocked;
  }

  return record;
}

export async function fetchMyLeaderboardEntry(uid: string): Promise<LeaderboardRecord | null> {
  const path = `${LEADERBOARD_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, LEADERBOARD_COLLECTION, uid));
    if (!snap.exists()) return null;
    return parseRecord(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeClubLeaderboard(
  onUpdate: (records: LeaderboardRecord[]) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(
    collection(db, LEADERBOARD_COLLECTION),
    where('visibility', '==', 'public'),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const parsed: LeaderboardRecord[] = [];
      snapshot.forEach((docSnap) => {
        const rec = parseRecord(docSnap.data() as Record<string, unknown>, docSnap.id);
        if (rec) parsed.push(rec);
      });
      onUpdate(sortLeaderboardRecords(parsed));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, LEADERBOARD_COLLECTION);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

/**
 * Creates or updates the authenticated player's single leaderboard & cloud-save document.
 * Guarantees schema conformance, monotonic progress preservation, and skips no-op writes.
 */
export async function syncPlayerToLeaderboard(
  user: User,
  profile: PlayerProfile,
  stats: PlayerProgressStats
): Promise<LeaderboardRecord | null> {
  if (!user.emailVerified) {
    return null;
  }

  const sanitizedName = sanitizePlayerName(profile.playerName);
  if (sanitizedName.length < PLAYER_NAME_MIN_LENGTH || !isValidClubUnit(profile.unit)) {
    return null;
  }

  if (isAdminOnlyUnit(profile.unit) && !isRankingAdmin(user)) {
    return null;
  }

  const uid = user.uid;
  const docRef = doc(db, LEADERBOARD_COLLECTION, uid);
  const path = `${LEADERBOARD_COLLECTION}/${uid}`;

  const existing = await fetchMyLeaderboardEntry(uid);

  const nextBestScore = clampInt(
    Math.max(stats.bestScore, existing?.bestScore ?? 0),
    0,
    LEADERBOARD_MAX_SCORE
  );
  const nextCompletedLevels = sanitizeCompletedLevels(
    [...(existing?.completedLevels ?? []), ...stats.completedLevels],
    Math.max(stats.completedLevelsCount, existing?.completedLevelsCount ?? 0)
  );
  const nextCompletedLevelsCount = clampInt(
    Math.max(
      nextCompletedLevels.length,
      stats.completedLevelsCount,
      existing?.completedLevelsCount ?? 0
    ),
    0,
    LEADERBOARD_MAX_LEVELS
  );
  const highestCompleted =
    nextCompletedLevels.length > 0 ? nextCompletedLevels[nextCompletedLevels.length - 1] : 0;
  const nextUnlockedLevel = clampInt(
    Math.max(
      stats.unlockedLevel,
      existing?.unlockedLevel ?? 1,
      Math.min(LEADERBOARD_MAX_LEVELS, Math.max(1, highestCompleted + 1)),
      Math.min(LEADERBOARD_MAX_LEVELS, Math.max(1, nextCompletedLevelsCount + 1))
    ),
    1,
    LEADERBOARD_MAX_LEVELS
  );
  const nextCollectedSpecialties = sanitizeSpecialties(
    [...(existing?.collectedSpecialties ?? []), ...stats.collectedSpecialties],
    Math.max(stats.specialtiesCount, existing?.specialtiesCount ?? 0)
  );
  const nextSpecialtiesCount = clampInt(
    Math.max(
      nextCollectedSpecialties.length,
      stats.specialtiesCount,
      existing?.specialtiesCount ?? 0
    ),
    0,
    LEADERBOARD_MAX_SPECIALTIES
  );
  const nextExcellence = Boolean(stats.excellenceUnlocked || existing?.excellenceUnlocked);
  const nextEndlessBestScore = clampInt(
    Math.max(stats.endlessBestScore, existing?.endlessBestScore ?? 0),
    0,
    LEADERBOARD_MAX_SCORE
  );
  const nextBestEndlessStage = clampInt(
    Math.max(stats.bestEndlessStage, existing?.bestEndlessStage ?? 0),
    0,
    MAX_ENDLESS_STAGE
  );
  const nextEmblemsCollected = clampInt(
    Math.max(stats.emblemsCollected, existing?.emblemsCollected ?? 0),
    0,
    MAX_EMBLEMS
  );
  const nextEasterEggUnlocked = Boolean(
    stats.easterEggUnlocked || existing?.easterEggUnlocked || nextEmblemsCollected > 0
  );

  if (!existing) {
    const createPayload = {
      uid,
      playerName: sanitizedName,
      unit: profile.unit,
      bestScore: nextBestScore,
      completedLevelsCount: nextCompletedLevelsCount,
      specialtiesCount: nextSpecialtiesCount,
      excellenceUnlocked: nextExcellence,
      unlockedLevel: nextUnlockedLevel,
      completedLevels: nextCompletedLevels,
      collectedSpecialties: nextCollectedSpecialties,
      endlessBestScore: nextEndlessBestScore,
      bestEndlessStage: nextBestEndlessStage,
      emblemsCollected: nextEmblemsCollected,
      easterEggUnlocked: nextEasterEggUnlocked,
      visibility: 'public' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(docRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    return {
      uid,
      playerName: sanitizedName,
      unit: profile.unit,
      bestScore: nextBestScore,
      completedLevelsCount: nextCompletedLevelsCount,
      specialtiesCount: nextSpecialtiesCount,
      excellenceUnlocked: nextExcellence,
      unlockedLevel: nextUnlockedLevel,
      completedLevels: nextCompletedLevels,
      collectedSpecialties: nextCollectedSpecialties,
      endlessBestScore: nextEndlessBestScore,
      bestEndlessStage: nextBestEndlessStage,
      emblemsCollected: nextEmblemsCollected,
      easterEggUnlocked: nextEasterEggUnlocked,
      visibility: 'public',
    };
  }

  const admin = isRankingAdmin(user);

  // Regular players cannot edit playerName or unit after registration (monotonic gameplay progress only).
  // Only the verified club admin can edit identity fields.
  const identityChanged =
    admin && (existing.playerName !== sanitizedName || existing.unit !== profile.unit);
  const statsChanged =
    nextBestScore !== existing.bestScore ||
    nextCompletedLevelsCount !== existing.completedLevelsCount ||
    nextSpecialtiesCount !== existing.specialtiesCount ||
    nextExcellence !== existing.excellenceUnlocked ||
    nextUnlockedLevel !== existing.unlockedLevel ||
    !arraysEqual(nextCompletedLevels, existing.completedLevels) ||
    !arraysEqual(nextCollectedSpecialties, existing.collectedSpecialties) ||
    nextEndlessBestScore !== existing.endlessBestScore ||
    nextBestEndlessStage !== existing.bestEndlessStage ||
    nextEmblemsCollected !== existing.emblemsCollected ||
    nextEasterEggUnlocked !== existing.easterEggUnlocked;

  // Skip no-op writes for Firestore quota efficiency
  if (!identityChanged && !statsChanged) {
    return existing;
  }

  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (identityChanged) {
    updatePayload.playerName = sanitizedName;
    updatePayload.unit = profile.unit;
  }
  if (statsChanged) {
    updatePayload.bestScore = nextBestScore;
    updatePayload.completedLevelsCount = nextCompletedLevelsCount;
    updatePayload.specialtiesCount = nextSpecialtiesCount;
    updatePayload.excellenceUnlocked = nextExcellence;
    updatePayload.unlockedLevel = nextUnlockedLevel;
    updatePayload.completedLevels = nextCompletedLevels;
    updatePayload.collectedSpecialties = nextCollectedSpecialties;
    updatePayload.endlessBestScore = nextEndlessBestScore;
    updatePayload.bestEndlessStage = nextBestEndlessStage;
    updatePayload.emblemsCollected = nextEmblemsCollected;
    updatePayload.easterEggUnlocked = nextEasterEggUnlocked;
  }

  try {
    await updateDoc(docRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    uid,
    playerName: identityChanged ? sanitizedName : existing.playerName,
    unit: identityChanged ? profile.unit : existing.unit,
    bestScore: nextBestScore,
    completedLevelsCount: nextCompletedLevelsCount,
    specialtiesCount: nextSpecialtiesCount,
    excellenceUnlocked: nextExcellence,
    unlockedLevel: nextUnlockedLevel,
    completedLevels: nextCompletedLevels,
    collectedSpecialties: nextCollectedSpecialties,
    endlessBestScore: nextEndlessBestScore,
    bestEndlessStage: nextBestEndlessStage,
    emblemsCollected: nextEmblemsCollected,
    easterEggUnlocked: nextEasterEggUnlocked,
    visibility: 'public',
  };
}

export interface AdminLeaderboardPatch {
  playerName: string;
  unit: ClubUnitName;
  bestScore: number;
  completedLevelsCount: number;
  specialtiesCount: number;
  excellenceUnlocked: boolean;
}

/**
 * Exclusively allows the verified club administrator to edit any leaderboard record
 * while keeping synced stage/badge progress aligned with the edited counts.
 */
export async function adminUpdateLeaderboardEntry(
  adminUser: User,
  targetUid: string,
  patch: AdminLeaderboardPatch
): Promise<LeaderboardRecord> {
  if (!isRankingAdmin(adminUser)) {
    throw new Error('Somente o administrador pode editar o ranking.');
  }

  const sanitizedName = sanitizePlayerName(patch.playerName);
  if (sanitizedName.length < PLAYER_NAME_MIN_LENGTH || !isValidClubUnit(patch.unit)) {
    throw new Error('Nome ou unidade inválidos.');
  }
  if (isAdminOnlyUnit(patch.unit) && targetUid !== adminUser.uid) {
    throw new Error('A unidade Desenvolvedor é exclusiva da conta do administrador.');
  }

  const bestScore = clampInt(patch.bestScore, 0, LEADERBOARD_MAX_SCORE);
  const completedLevelsCount = clampInt(patch.completedLevelsCount, 0, LEADERBOARD_MAX_LEVELS);
  const specialtiesCount = clampInt(patch.specialtiesCount, 0, LEADERBOARD_MAX_SPECIALTIES);
  const excellenceUnlocked = Boolean(patch.excellenceUnlocked);

  const completedLevels = Array.from({ length: completedLevelsCount }, (_, idx) => idx + 1);
  const unlockedLevel = clampInt(
    Math.min(LEADERBOARD_MAX_LEVELS, Math.max(1, completedLevelsCount + 1)),
    1,
    LEADERBOARD_MAX_LEVELS
  );
  const collectedSpecialties = VALID_SPECIALTY_IDS.slice(0, specialtiesCount);

  const path = `${LEADERBOARD_COLLECTION}/${targetUid}`;
  const docRef = doc(db, LEADERBOARD_COLLECTION, targetUid);

  try {
    await updateDoc(docRef, {
      playerName: sanitizedName,
      unit: patch.unit,
      bestScore,
      completedLevelsCount,
      specialtiesCount,
      excellenceUnlocked,
      unlockedLevel,
      completedLevels,
      collectedSpecialties,
      endlessBestScore: bestScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    uid: targetUid,
    playerName: sanitizedName,
    unit: patch.unit,
    bestScore,
    completedLevelsCount,
    specialtiesCount,
    excellenceUnlocked,
    unlockedLevel,
    completedLevels,
    collectedSpecialties,
    endlessBestScore: bestScore,
    visibility: 'public',
  };
}

/**
 * Exclusively allows the verified club administrator to remove a player entry from the ranking.
 */
export async function adminDeleteLeaderboardEntry(
  adminUser: User,
  targetUid: string
): Promise<void> {
  if (!isRankingAdmin(adminUser)) {
    throw new Error('Somente o administrador pode remover entradas do ranking.');
  }

  const path = `${LEADERBOARD_COLLECTION}/${targetUid}`;
  try {
    await deleteDoc(doc(db, LEADERBOARD_COLLECTION, targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
