export const CLUB_NAME = 'Escolta Real';
export const CLUB_FULL_NAME = 'Clube Escolta Real';
export const RANKING_ADMIN_EMAIL = 'euricotico@gmail.com';

export function isRankingAdmin(
  user: { email?: string | null; emailVerified?: boolean } | null | undefined
): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === RANKING_ADMIN_EMAIL
  );
}

export type ClubUnitName =
  | 'Leões'
  | 'Linces'
  | 'Leopardos'
  | 'Harpias'
  | 'Águias'
  | 'Panteras'
  | 'Diretoria'
  | 'Desenvolvedor';

export interface ClubUnitInfo {
  name: ClubUnitName;
  accentColor: string;
  bgColor: string;
  borderColor: string;
  badgeText: string;
  adminOnly?: boolean;
}

export const CLUB_UNITS: ClubUnitInfo[] = [
  {
    name: 'Leões',
    accentColor: '#B45309',
    bgColor: '#FEF3C7',
    borderColor: '#D97706',
    badgeText: 'LE',
  },
  {
    name: 'Linces',
    accentColor: '#047857',
    bgColor: '#D1FAE5',
    borderColor: '#059669',
    badgeText: 'LI',
  },
  {
    name: 'Leopardos',
    accentColor: '#C2410C',
    bgColor: '#FFEDD5',
    borderColor: '#EA580C',
    badgeText: 'LP',
  },
  {
    name: 'Harpias',
    accentColor: '#0369A1',
    bgColor: '#E0F2FE',
    borderColor: '#0284C7',
    badgeText: 'HA',
  },
  {
    name: 'Águias',
    accentColor: '#1D4ED8',
    bgColor: '#DBEAFE',
    borderColor: '#2563EB',
    badgeText: 'AG',
  },
  {
    name: 'Panteras',
    accentColor: '#4338CA',
    bgColor: '#E0E7FF',
    borderColor: '#4F46E5',
    badgeText: 'PA',
  },
  {
    name: 'Diretoria',
    accentColor: '#991B1B',
    bgColor: '#FEE2E2',
    borderColor: '#DC2626',
    badgeText: 'DR',
  },
  {
    name: 'Desenvolvedor',
    accentColor: '#0F2131',
    bgColor: '#FEF9C3',
    borderColor: '#CA8A04',
    badgeText: 'DEV',
    adminOnly: true,
  },
];

export const PUBLIC_CLUB_UNITS: ClubUnitInfo[] = CLUB_UNITS.filter((u) => !u.adminOnly);
export const CLUB_UNIT_NAMES: ClubUnitName[] = CLUB_UNITS.map((u) => u.name);

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const PLAYER_NAME_MIN_LENGTH = 2;
export const PLAYER_NAME_MAX_LENGTH = 32;
export const LEADERBOARD_MAX_SCORE = 100000;
export const LEADERBOARD_MAX_LEVELS = 10;
export const LEADERBOARD_MAX_SPECIALTIES = 8;

export interface PlayerProfile {
  playerName: string;
  unit: ClubUnitName;
}

export interface LeaderboardRecord {
  uid: string;
  playerName: string;
  unit: ClubUnitName;
  bestScore: number;
  completedLevelsCount: number;
  specialtiesCount: number;
  excellenceUnlocked: boolean;
  unlockedLevel?: number;
  completedLevels?: number[];
  collectedSpecialties?: string[];
  endlessBestScore?: number;
  bestEndlessStage?: number;
  emblemsCollected?: number;
  easterEggUnlocked?: boolean;
  visibility: 'public';
}

export interface UnitStanding {
  unit: ClubUnitInfo;
  totalPoints: number;
  memberCount: number;
  topScore: number;
  topPlayerName: string | null;
  excellenceCount: number;
}

const PROFILE_STORAGE_KEY = 'patinho_voador_club_profile_v1';
const SELECTED_UNIT_STORAGE_KEY = 'voa_desbravador_selected_unit_v1';

export function isValidClubUnit(value: unknown): value is ClubUnitName {
  return typeof value === 'string' && CLUB_UNIT_NAMES.includes(value as ClubUnitName);
}

export function getClubUnitInfo(unit: ClubUnitName): ClubUnitInfo {
  return CLUB_UNITS.find((u) => u.name === unit) || CLUB_UNITS[0];
}

export function isAdminOnlyUnit(unit: ClubUnitName): boolean {
  return Boolean(getClubUnitInfo(unit).adminOnly);
}

export function sanitizePlayerName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, PLAYER_NAME_MAX_LENGTH);
}

export function validatePlayerName(raw: string): { valid: boolean; sanitized: string; error?: string } {
  const sanitized = sanitizePlayerName(raw);
  if (sanitized.length < PLAYER_NAME_MIN_LENGTH) {
    return {
      valid: false,
      sanitized,
      error: `Digite pelo menos ${PLAYER_NAME_MIN_LENGTH} caracteres para o seu nome.`,
    };
  }
  return { valid: true, sanitized };
}

export function loadLocalPlayerProfile(): PlayerProfile | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const sanitizedName = typeof parsed.playerName === 'string' ? sanitizePlayerName(parsed.playerName) : '';
    if (sanitizedName.length >= PLAYER_NAME_MIN_LENGTH && isValidClubUnit(parsed.unit)) {
      return {
        playerName: sanitizedName,
        unit: parsed.unit,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveLocalPlayerProfile(profile: PlayerProfile): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const sanitized = sanitizePlayerName(profile.playerName);
    if (sanitized.length < PLAYER_NAME_MIN_LENGTH || !isValidClubUnit(profile.unit)) return;
    localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({ playerName: sanitized, unit: profile.unit })
    );
    localStorage.setItem(SELECTED_UNIT_STORAGE_KEY, profile.unit);
  } catch {
    // Ignore storage write errors
  }
}

export function loadSelectedUnit(): ClubUnitName {
  const profile = loadLocalPlayerProfile();
  if (profile && !isAdminOnlyUnit(profile.unit)) return profile.unit;
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(SELECTED_UNIT_STORAGE_KEY);
      if (isValidClubUnit(saved) && !isAdminOnlyUnit(saved)) return saved;
    } catch {
      // Ignore storage read errors
    }
  }
  return 'Águias';
}

export function saveSelectedUnit(unit: ClubUnitName): void {
  if (typeof localStorage === 'undefined' || !isValidClubUnit(unit)) return;
  try {
    localStorage.setItem(SELECTED_UNIT_STORAGE_KEY, unit);
  } catch {
    // Ignore storage write errors
  }
}

export function sortLeaderboardRecords(records: LeaderboardRecord[]): LeaderboardRecord[] {
  return [...records].sort((a, b) => {
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    if (b.completedLevelsCount !== a.completedLevelsCount) {
      return b.completedLevelsCount - a.completedLevelsCount;
    }
    if (b.specialtiesCount !== a.specialtiesCount) {
      return b.specialtiesCount - a.specialtiesCount;
    }
    return a.playerName.localeCompare(b.playerName, 'pt-BR');
  });
}

export function computeUnitStandings(records: LeaderboardRecord[]): UnitStanding[] {
  const sortedPlayers = sortLeaderboardRecords(records);

  const standings: UnitStanding[] = CLUB_UNITS.map((unitInfo) => {
    const members = sortedPlayers.filter((r) => r.unit === unitInfo.name);
    let totalPoints = 0;
    let excellenceCount = 0;
    for (const m of members) {
      totalPoints += m.bestScore;
      if (m.excellenceUnlocked) excellenceCount += 1;
    }
    const topMember = members[0] || null;
    return {
      unit: unitInfo,
      totalPoints,
      memberCount: members.length,
      topScore: topMember ? topMember.bestScore : 0,
      topPlayerName: topMember ? topMember.playerName : null,
      excellenceCount,
    };
  });

  return standings.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.topScore !== a.topScore) return b.topScore - a.topScore;
    if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
    return a.unit.name.localeCompare(b.unit.name, 'pt-BR');
  });
}
