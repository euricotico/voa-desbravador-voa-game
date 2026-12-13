import assert from 'node:assert/strict';

/**
 * Payload-First Security Rule Specification Runner (Dirty Dozen + Admin RBAC Verifier)
 * Mirrors the exact invariants enforced by firestore.rules before deployment.
 */

const ADMIN_EMAIL = 'euricotico@gmail.com';
const VALID_UNITS = new Set([
  'Leões',
  'Linces',
  'Leopardos',
  'Harpias',
  'Águias',
  'Panteras',
  'Diretoria',
]);
const ALLOWED_KEYS = new Set([
  'uid',
  'playerName',
  'unit',
  'bestScore',
  'completedLevelsCount',
  'specialtiesCount',
  'excellenceUnlocked',
  'visibility',
  'createdAt',
  'updatedAt',
]);
const OWNER_STAT_UPDATE_KEYS = new Set([
  'bestScore',
  'completedLevelsCount',
  'specialtiesCount',
  'excellenceUnlocked',
  'updatedAt',
]);
const ADMIN_EDIT_KEYS = new Set([
  'playerName',
  'unit',
  'bestScore',
  'completedLevelsCount',
  'specialtiesCount',
  'excellenceUnlocked',
  'updatedAt',
]);
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface AuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface LeaderboardPayload {
  [key: string]: unknown;
}

const REQUEST_TIME = 1_700_000_000_000;

function isAdmin(auth: AuthContext | null): boolean {
  return Boolean(auth && auth.emailVerified && auth.email.toLowerCase() === ADMIN_EMAIL);
}

function isValidLeaderboardEntry(data: LeaderboardPayload, entryId: string): boolean {
  const keys = Object.keys(data);
  for (const req of ALLOWED_KEYS) {
    if (!(req in data)) return false;
  }
  for (const k of keys) {
    if (!ALLOWED_KEYS.has(k)) return false;
  }

  return (
    typeof data.uid === 'string' &&
    ID_REGEX.test(data.uid) &&
    data.uid === entryId &&
    typeof data.playerName === 'string' &&
    data.playerName.length >= 2 &&
    data.playerName.length <= 32 &&
    typeof data.unit === 'string' &&
    VALID_UNITS.has(data.unit) &&
    typeof data.bestScore === 'number' &&
    Number.isInteger(data.bestScore) &&
    data.bestScore >= 0 &&
    data.bestScore <= 100000 &&
    typeof data.completedLevelsCount === 'number' &&
    Number.isInteger(data.completedLevelsCount) &&
    data.completedLevelsCount >= 0 &&
    data.completedLevelsCount <= 10 &&
    typeof data.specialtiesCount === 'number' &&
    Number.isInteger(data.specialtiesCount) &&
    data.specialtiesCount >= 0 &&
    data.specialtiesCount <= 8 &&
    typeof data.excellenceUnlocked === 'boolean' &&
    data.visibility === 'public' &&
    typeof data.createdAt === 'number' &&
    typeof data.updatedAt === 'number'
  );
}

function getAffectedKeys(existing: LeaderboardPayload, incoming: LeaderboardPayload): string[] {
  const keys = new Set([...Object.keys(existing), ...Object.keys(incoming)]);
  const changed: string[] = [];
  for (const key of keys) {
    if (existing[key] !== incoming[key]) {
      changed.push(key);
    }
  }
  return changed;
}

function evaluateCreate(
  collection: string,
  entryId: string,
  data: LeaderboardPayload,
  auth: AuthContext | null
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (collection !== 'leaderboard') return 'PERMISSION_DENIED';
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!ID_REGEX.test(entryId) || entryId !== auth.uid) return 'PERMISSION_DENIED';
  if (!isValidLeaderboardEntry(data, entryId)) return 'PERMISSION_DENIED';
  if (data.createdAt !== REQUEST_TIME || data.updatedAt !== REQUEST_TIME) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateUpdate(
  collection: string,
  entryId: string,
  existing: LeaderboardPayload,
  incoming: LeaderboardPayload,
  auth: AuthContext | null
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (collection !== 'leaderboard') return 'PERMISSION_DENIED';
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!ID_REGEX.test(entryId)) return 'PERMISSION_DENIED';
  if (!isValidLeaderboardEntry(incoming, entryId)) return 'PERMISSION_DENIED';
  if (
    incoming.uid !== existing.uid ||
    incoming.visibility !== existing.visibility ||
    incoming.createdAt !== existing.createdAt
  ) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.updatedAt !== REQUEST_TIME) return 'PERMISSION_DENIED';

  const affected = getAffectedKeys(existing, incoming);

  if (isAdmin(auth)) {
    return affected.every((k) => ADMIN_EDIT_KEYS.has(k)) ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (entryId !== auth.uid) return 'PERMISSION_DENIED';
  if (incoming.playerName !== existing.playerName || incoming.unit !== existing.unit) {
    return 'PERMISSION_DENIED';
  }
  if (
    (incoming.bestScore as number) < (existing.bestScore as number) ||
    (incoming.completedLevelsCount as number) < (existing.completedLevelsCount as number) ||
    (incoming.specialtiesCount as number) < (existing.specialtiesCount as number) ||
    (existing.excellenceUnlocked === true && incoming.excellenceUnlocked === false)
  ) {
    return 'PERMISSION_DENIED';
  }
  return affected.every((k) => OWNER_STAT_UPDATE_KEYS.has(k)) ? 'ALLOW' : 'PERMISSION_DENIED';
}

function evaluateDelete(
  collection: string,
  entryId: string,
  auth: AuthContext | null
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (collection !== 'leaderboard') return 'PERMISSION_DENIED';
  if (!ID_REGEX.test(entryId)) return 'PERMISSION_DENIED';
  return isAdmin(auth) ? 'ALLOW' : 'PERMISSION_DENIED';
}

const verifiedUser: AuthContext = { uid: 'player_1', email: 'lucas@gmail.com', emailVerified: true };
const unverifiedUser: AuthContext = { uid: 'player_1', email: 'lucas@gmail.com', emailVerified: false };
const otherUser: AuthContext = { uid: 'player_2', email: 'ana@gmail.com', emailVerified: true };
const verifiedAdmin: AuthContext = { uid: 'admin_uid', email: 'Euricotico@gmail.com', emailVerified: true };
const spoofedAdmin: AuthContext = { uid: 'attacker', email: 'Euricotico@gmail.com', emailVerified: false };

const validDoc: LeaderboardPayload = {
  uid: 'player_1',
  playerName: 'Lucas',
  unit: 'Leões',
  bestScore: 28,
  completedLevelsCount: 6,
  specialtiesCount: 4,
  excellenceUnlocked: false,
  visibility: 'public',
  createdAt: REQUEST_TIME,
  updatedAt: REQUEST_TIME,
};

// Positive baselines
assert.equal(evaluateCreate('leaderboard', 'player_1', validDoc, verifiedUser), 'ALLOW', 'Positive: owner create');
assert.equal(
  evaluateUpdate(
    'leaderboard',
    'player_1',
    validDoc,
    { ...validDoc, bestScore: 55, excellenceUnlocked: true, updatedAt: REQUEST_TIME },
    verifiedUser
  ),
  'ALLOW',
  'Positive: owner monotonic stat sync'
);
assert.equal(
  evaluateCreate('leaderboard', 'player_1', { ...validDoc, unit: 'Diretoria' }, verifiedUser),
  'ALLOW',
  'Positive: Diretoria allowed'
);
assert.equal(
  evaluateUpdate(
    'leaderboard',
    'player_1',
    validDoc,
    { ...validDoc, playerName: 'Lucas Editado', unit: 'Águias', bestScore: 10, updatedAt: REQUEST_TIME },
    verifiedAdmin
  ),
  'ALLOW',
  'Positive: verified admin can edit any player name, unit, and score'
);
assert.equal(
  evaluateDelete('leaderboard', 'player_1', verifiedAdmin),
  'ALLOW',
  'Positive: verified admin can delete any ranking entry'
);

// Dirty Dozen + Admin RBAC Adversarial Tests (ALL MUST return PERMISSION_DENIED)
assert.equal(evaluateCreate('leaderboard', 'player_1', validDoc, null), 'PERMISSION_DENIED', '1. Unauthenticated');
assert.equal(evaluateCreate('leaderboard', 'player_1', validDoc, unverifiedUser), 'PERMISSION_DENIED', '2. Unverified email');
assert.equal(
  evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, unit: 'Águias', updatedAt: REQUEST_TIME }, spoofedAdmin),
  'PERMISSION_DENIED',
  '3a. Spoofed unverified admin update'
);
assert.equal(evaluateDelete('leaderboard', 'player_1', spoofedAdmin), 'PERMISSION_DENIED', '3b. Spoofed unverified admin delete');
assert.equal(evaluateCreate('leaderboard', 'player_2', { ...validDoc, uid: 'player_2' }, verifiedUser), 'PERMISSION_DENIED', '4. Path spoofing');
assert.equal(evaluateCreate('leaderboard', 'player_1', { ...validDoc, uid: 'player_2' }, verifiedUser), 'PERMISSION_DENIED', '5. Field UID spoofing');
assert.equal(evaluateCreate('leaderboard', 'player_1', { ...validDoc, isAdmin: true }, verifiedUser), 'PERMISSION_DENIED', '6a. Shadow field on create');
assert.equal(
  evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, isAdmin: true, updatedAt: REQUEST_TIME }, verifiedAdmin),
  'PERMISSION_DENIED',
  '6b. Shadow field even by admin'
);
assert.equal(evaluateCreate('leaderboard', 'player_1', { ...validDoc, unit: 'Dragões' }, verifiedUser), 'PERMISSION_DENIED', '7. Invalid unit');
assert.equal(evaluateCreate('leaderboard', 'player_1', { ...validDoc, playerName: 'A'.repeat(200) }, verifiedUser), 'PERMISSION_DENIED', '8. Oversized string');
assert.equal(evaluateCreate('leaderboard', 'player_1', { ...validDoc, bestScore: 9999999 }, verifiedUser), 'PERMISSION_DENIED', '9. Score tampering');
assert.equal(evaluateCreate('leaderboard', 'player_1', { ...validDoc, createdAt: 12345 }, verifiedUser), 'PERMISSION_DENIED', '10. Forged timestamp');
assert.equal(evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, createdAt: REQUEST_TIME + 1 }, verifiedAdmin), 'PERMISSION_DENIED', '10b. Immutable createdAt');
assert.equal(evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, unit: 'Águias', updatedAt: REQUEST_TIME }, verifiedUser), 'PERMISSION_DENIED', '11a. Regular player cannot edit unit');
assert.equal(evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, playerName: 'Novo Nome', updatedAt: REQUEST_TIME }, verifiedUser), 'PERMISSION_DENIED', '11b. Regular player cannot edit playerName');
assert.equal(evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, bestScore: 5, updatedAt: REQUEST_TIME }, verifiedUser), 'PERMISSION_DENIED', '11c. Regular player cannot regress score');
assert.equal(evaluateDelete('leaderboard', 'player_1', verifiedUser), 'PERMISSION_DENIED', '11d. Regular player cannot delete own entry');
assert.equal(evaluateUpdate('leaderboard', 'player_1', validDoc, { ...validDoc, bestScore: 40, updatedAt: REQUEST_TIME }, otherUser), 'PERMISSION_DENIED', '12a. Cross-user update by non-admin');
assert.equal(evaluateDelete('leaderboard', 'player_1', otherUser), 'PERMISSION_DENIED', '12b. Cross-user delete by non-admin');
assert.equal(evaluateCreate('admins', 'player_1', validDoc, verifiedUser), 'PERMISSION_DENIED', '12c. Unauthorized collection');

console.log('ALL 20 DIRTY DOZEN + ADMIN-ONLY RBAC SECURITY SPEC TESTS PASSED');
