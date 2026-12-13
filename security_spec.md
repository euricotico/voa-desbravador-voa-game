# Security Specification — Voa desbravador, voa! Club Unit Leaderboard

## 1. Data Invariants
1. **Strict Ownership (`entryId == request.auth.uid`)**: Each player owns at most one document at `/leaderboard/{entryId}` where `entryId == request.auth.uid` and `data.uid == entryId`. No regular user may create, modify, or delete another player's entry.
2. **Verified Authentication Required**: Every read requires `request.auth != null`. Every write (`create`, `update`, `delete`) requires `request.auth != null && request.auth.token.email_verified == true`. Unauthenticated players can play locally offline without participating in the leaderboard.
3. **Single Bootstrapped Admin (`Euricotico@gmail.com`)**: Only the verified account whose email (case-insensitive) equals `euricotico@gmail.com` with `email_verified == true` holds `isAdmin()` privileges to edit any leaderboard entry (`playerName`, `unit`, `bestScore`, `completedLevelsCount`, `specialtiesCount`, `excellenceUnlocked`) or delete entries from the ranking.
4. **Zero PII Isolation**: `/leaderboard/{entryId}` strictly forbids personal fields (`email`, `phone`, `address`, `photoURL`) via `keys().hasOnly(...)`. Only public game fields exist.
5. **Unit Allowlist**: `unit` MUST be strictly one of the 6 club units or Diretoria: `Leões`, `Linces`, `Leopardos`, `Harpias`, `Águias`, `Panteras`, `Diretoria`.
6. **Bounded Numeric & String Values**: `playerName` is 2–32 chars; `bestScore` is an integer in `[0, 100000]`; `completedLevelsCount` is an integer in `[0, 10]`; `specialtiesCount` is an integer in `[0, 8]`; `excellenceUnlocked` is boolean.
7. **Player Lock & Monotonicity**: After registration, regular players CANNOT edit `playerName`, `unit`, `uid`, `visibility`, or `createdAt`, and CANNOT delete their record. Regular player updates may ONLY advance monotonic gameplay stats (`bestScore`, `completedLevelsCount`, `specialtiesCount`, `excellenceUnlocked`). Only the verified admin may edit ranking fields or delete records.
8. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
9. **Secure List Queries**: `allow list` explicitly checks `existing().visibility == 'public'` (no blanket reads).

## 2. The "Dirty Dozen" + Admin RBAC Adversarial Payloads
1. **Unauthenticated Create**: `auth = null` attempting to create `/leaderboard/user1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'user1', email: 'a@b.com', emailVerified: false }` attempting create -> `PERMISSION_DENIED`.
3. **Admin Email Spoofing (Unverified)**: `auth = { uid: 'attacker', email: 'Euricotico@gmail.com', emailVerified: false }` attempting admin edit/delete -> `PERMISSION_DENIED`.
4. **Identity Spoofing (Path Mismatch)**: `user1` creating `/leaderboard/user2` with `uid: 'user2'` -> `PERMISSION_DENIED`.
5. **Identity Spoofing (Field Mismatch)**: `user1` creating `/leaderboard/user1` with `uid: 'user2'` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: `user1` or `admin` writing extra `isAdmin: true` or `email: 'a@b.com'` -> `PERMISSION_DENIED`.
7. **Invalid Club Unit Injection**: `unit: 'Dragões'` (outside the official units and Diretoria) -> `PERMISSION_DENIED`.
8. **Resource Poisoning (Oversized Name / ID)**: `playerName` of 200 chars or document ID >128 chars -> `PERMISSION_DENIED`.
9. **Score Tampering (Out-of-Bounds / Type Poisoning)**: `bestScore: 9999999` or `bestScore: -5` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: `createdAt` or `updatedAt` != `request.time` -> `PERMISSION_DENIED`.
11. **Regular Player Profile/Unit/Delete Lock**: Regular player attempting to change `unit`, change `playerName`, regress `bestScore`, or `delete` their own entry -> `PERMISSION_DENIED`.
12. **Cross-User Update/Delete by Non-Admin & Undeclared Collection**: Non-admin updating/deleting `/leaderboard/user2` or writing to `/admins/user1` -> `PERMISSION_DENIED`.
