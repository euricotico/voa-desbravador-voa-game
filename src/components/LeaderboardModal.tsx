import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Crown,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Shield,
  Trash2,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { signInWithGoogle, signOutUser } from '../firebase';
import {
  CLUB_FULL_NAME,
  CLUB_UNITS,
  ClubUnitName,
  computeUnitStandings,
  getClubUnitInfo,
  isAdminOnlyUnit,
  isRankingAdmin,
  LEADERBOARD_MAX_LEVELS,
  LEADERBOARD_MAX_SCORE,
  LEADERBOARD_MAX_SPECIALTIES,
  LeaderboardRecord,
  PLAYER_NAME_MAX_LENGTH,
  PlayerProfile,
  validatePlayerName,
} from '../game/clubUnits';
import { soundEngine } from '../game/audio';
import { CampaignProgress, saveProgressOwnerUid } from '../game/levels';
import {
  adminDeleteLeaderboardEntry,
  adminUpdateLeaderboardEntry,
  buildPlayerProgressStats,
  fetchMyLeaderboardEntry,
  subscribeClubLeaderboard,
  syncPlayerToLeaderboard,
} from '../services/leaderboardService';
import { UnitMascotAvatar } from './UnitMascotAvatar';

type ModalTab = 'units' | 'players' | 'profile';

interface LeaderboardModalProps {
  isOpen: boolean;
  initialTab?: ModalTab;
  user: User | null;
  authReady: boolean;
  profile: PlayerProfile | null;
  registeredUnit: ClubUnitName | null;
  selectedUnit: ClubUnitName;
  progress: CampaignProgress;
  onSaveProfile: (profile: PlayerProfile) => void;
  onRegisteredUnit: (unit: ClubUnitName | null) => void;
  onSyncCloudRecord: (
    uid: string,
    record: LeaderboardRecord,
    options?: { authoritative?: boolean }
  ) => CampaignProgress;
  onClose: () => void;
}

function getRankBadgeStyle(rank: number): string {
  if (rank === 1) return 'border-[#92400E] bg-[#FACC15] text-[#422006]';
  if (rank === 2) return 'border-[#475569] bg-[#E2E8F0] text-[#1E293B]';
  if (rank === 3) return 'border-[#9A3412] bg-[#FDBA74] text-[#431407]';
  return 'border-[#143326]/20 bg-emerald-50 text-[#143326]';
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  initialTab = 'units',
  user,
  authReady,
  profile,
  registeredUnit,
  selectedUnit,
  progress,
  onSaveProfile,
  onRegisteredUnit,
  onSyncCloudRecord,
  onClose,
}) => {
  const isAdmin = isRankingAdmin(user);
  const isUnitLocked = Boolean(user && registeredUnit && !isAdmin);

  const [activeTab, setActiveTab] = useState<ModalTab>(
    user && !registeredUnit ? 'profile' : initialTab
  );
  const [selectedUnitFilter, setSelectedUnitFilter] = useState<ClubUnitName | 'ALL'>('ALL');
  const [records, setRecords] = useState<LeaderboardRecord[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  const [nameInput, setNameInput] = useState<string>(profile?.playerName ?? '');
  const [unitInput, setUnitInput] = useState<ClubUnitName>(
    registeredUnit ?? profile?.unit ?? selectedUnit
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  // Admin inline editor state (exclusively available when isAdmin === true)
  const [editingRecord, setEditingRecord] = useState<LeaderboardRecord | null>(null);
  const [adminNameInput, setAdminNameInput] = useState<string>('');
  const [adminUnitInput, setAdminUnitInput] = useState<ClubUnitName>('Águias');
  const [adminScoreInput, setAdminScoreInput] = useState<string>('0');
  const [adminLevelsInput, setAdminLevelsInput] = useState<string>('0');
  const [adminSpecialtiesInput, setAdminSpecialtiesInput] = useState<string>('0');
  const [adminExcellenceInput, setAdminExcellenceInput] = useState<boolean>(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [isAdminMutating, setIsAdminMutating] = useState<boolean>(false);

  // Sync local form state when modal opens or profile/lock updates
  useEffect(() => {
    if (!isOpen) return;
    setNameInput(profile?.playerName ?? user?.displayName?.slice(0, PLAYER_NAME_MAX_LENGTH) ?? '');
    const candidateUnit = registeredUnit ?? profile?.unit ?? selectedUnit;
    setUnitInput(!isAdmin && isAdminOnlyUnit(candidateUnit) ? 'Águias' : candidateUnit);
    setFormError(null);
    setStatusMessage(null);
    setEditingRecord(null);
    setConfirmDeleteUid(null);
    setActiveTab(user && !registeredUnit ? 'profile' : initialTab);
  }, [initialTab, isAdmin, isOpen, profile, registeredUnit, selectedUnit, user]);

  // Live Firestore subscription ONLY when modal is open and user is authenticated (quota-efficient)
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!isOpen || !authReady || !uid) {
      setLoadingList(false);
      return;
    }

    setLoadingList(true);
    setListError(null);

    const unsubscribe = subscribeClubLeaderboard(
      (nextRecords) => {
        setRecords(nextRecords);
        setLoadingList(false);
      },
      (err) => {
        setLoadingList(false);
        setListError(
          err.message.includes('Quota exceeded')
            ? 'Limite diário do ranking atingido. Tente novamente amanhã.'
            : 'Não foi possível carregar o ranking agora. Tente novamente.'
        );
      }
    );

    return unsubscribe;
  }, [authReady, isOpen, uid]);

  const unitStandings = useMemo(() => computeUnitStandings(records), [records]);

  const filteredPlayers = useMemo(() => {
    if (selectedUnitFilter === 'ALL') return records;
    return records.filter((r) => r.unit === selectedUnitFilter);
  }, [records, selectedUnitFilter]);

  if (!isOpen) return null;

  const currentStats = buildPlayerProgressStats(progress);

  const handleSaveAndSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    if (!user) {
      setFormError('Entre com sua conta Google para participar do ranking.');
      return;
    }

    if (registeredUnit && !isAdmin) {
      setFormError('Somente o administrador pode editar dados do ranking.');
      return;
    }

    const check = validatePlayerName(nameInput);
    if (!check.valid) {
      setFormError(check.error || 'Nome inválido.');
      return;
    }

    const targetUnit: ClubUnitName = isAdmin ? unitInput : (registeredUnit ?? unitInput);
    if (isAdminOnlyUnit(targetUnit) && !isAdmin) {
      setFormError('Somente o administrador pode selecionar a unidade Desenvolvedor.');
      return;
    }

    const nextProfile: PlayerProfile = {
      playerName: check.sanitized,
      unit: targetUnit,
    };

    setIsSaving(true);
    try {
      const saved = await syncPlayerToLeaderboard(user, nextProfile, currentStats);
      saveProgressOwnerUid(user.uid);
      if (saved) {
        onSyncCloudRecord(user.uid, saved);
      }
      const finalUnit = saved?.unit ?? targetUnit;
      const finalProfile: PlayerProfile = {
        playerName: saved?.playerName ?? check.sanitized,
        unit: finalUnit,
      };
      onRegisteredUnit(finalUnit);
      onSaveProfile(finalProfile);
      setUnitInput(finalUnit);
      setStatusMessage(
        registeredUnit
          ? `Perfil atualizado no ranking do ${CLUB_FULL_NAME}!`
          : `Unidade ${finalUnit} confirmada! Seu personagem, unidade e progresso agora ficam sincronizados na sua conta.`
      );
      setActiveTab('units');
    } catch {
      setFormError('Não foi possível sincronizar agora. Verifique sua conexão e tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  const openAdminEditor = (rec: LeaderboardRecord) => {
    if (!isAdmin) return;
    setFormError(null);
    setStatusMessage(null);
    setConfirmDeleteUid(null);
    setEditingRecord(rec);
    setAdminNameInput(rec.playerName);
    setAdminUnitInput(rec.unit);
    setAdminScoreInput(String(rec.bestScore));
    setAdminLevelsInput(String(rec.completedLevelsCount));
    setAdminSpecialtiesInput(String(rec.specialtiesCount));
    setAdminExcellenceInput(rec.excellenceUnlocked);
  };

  const handleAdminSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin || !editingRecord) return;
    setFormError(null);
    setStatusMessage(null);

    const check = validatePlayerName(adminNameInput);
    if (!check.valid) {
      setFormError(check.error || 'Nome inválido.');
      return;
    }

    if (isAdminOnlyUnit(adminUnitInput) && editingRecord.uid !== user.uid) {
      setFormError('A unidade Desenvolvedor é exclusiva da sua conta de administrador.');
      return;
    }

    const parsedScore = Number.parseInt(adminScoreInput, 10);
    const parsedLevels = Number.parseInt(adminLevelsInput, 10);
    const parsedSpecialties = Number.parseInt(adminSpecialtiesInput, 10);

    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > LEADERBOARD_MAX_SCORE) {
      setFormError(`A pontuação deve estar entre 0 e ${LEADERBOARD_MAX_SCORE}.`);
      return;
    }
    if (!Number.isFinite(parsedLevels) || parsedLevels < 0 || parsedLevels > LEADERBOARD_MAX_LEVELS) {
      setFormError(`As fases concluídas devem estar entre 0 e ${LEADERBOARD_MAX_LEVELS}.`);
      return;
    }
    if (
      !Number.isFinite(parsedSpecialties) ||
      parsedSpecialties < 0 ||
      parsedSpecialties > LEADERBOARD_MAX_SPECIALTIES
    ) {
      setFormError(`Os bottons devem estar entre 0 e ${LEADERBOARD_MAX_SPECIALTIES}.`);
      return;
    }

    setIsAdminMutating(true);
    try {
      const updated = await adminUpdateLeaderboardEntry(user, editingRecord.uid, {
        playerName: check.sanitized,
        unit: adminUnitInput,
        bestScore: parsedScore,
        completedLevelsCount: parsedLevels,
        specialtiesCount: parsedSpecialties,
        excellenceUnlocked: adminExcellenceInput,
      });

      if (updated.uid === user.uid) {
        onRegisteredUnit(updated.unit);
        onSaveProfile({ playerName: updated.playerName, unit: updated.unit });
        onSyncCloudRecord(user.uid, updated, { authoritative: true });
      }

      setEditingRecord(null);
      setConfirmDeleteUid(null);
      setStatusMessage(`Registro de ${updated.playerName} atualizado no ranking.`);
    } catch {
      setFormError('Não foi possível salvar a edição no ranking. Tente novamente.');
    } finally {
      setIsAdminMutating(false);
    }
  };

  const handleAdminDeleteEntry = async (target: LeaderboardRecord) => {
    if (!user || !isAdmin) return;
    setFormError(null);
    setStatusMessage(null);
    setIsAdminMutating(true);
    try {
      await adminDeleteLeaderboardEntry(user, target.uid);
      if (target.uid === user.uid) {
        onRegisteredUnit(null);
      }
      setEditingRecord(null);
      setConfirmDeleteUid(null);
      setStatusMessage(`${target.playerName} foi removido do ranking.`);
    } catch {
      setFormError('Não foi possível remover o registro do ranking.');
    } finally {
      setIsAdminMutating(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setStatusMessage(null);
    setIsSigningIn(true);
    try {
      const signedInUser = await signInWithGoogle();
      const existingRemote = await fetchMyLeaderboardEntry(signedInUser.uid);

      if (existingRemote) {
        // Returning player: restore locked unit AND full campaign progress (stage, bottons, scores)
        const lockedProfile: PlayerProfile = {
          playerName: existingRemote.playerName,
          unit: existingRemote.unit,
        };
        const hydrated = onSyncCloudRecord(signedInUser.uid, existingRemote);
        setNameInput(existingRemote.playerName);
        setUnitInput(existingRemote.unit);
        onRegisteredUnit(existingRemote.unit);
        onSaveProfile(lockedProfile);
        await syncPlayerToLeaderboard(
          signedInUser,
          lockedProfile,
          buildPlayerProgressStats(hydrated)
        );
        setStatusMessage(
          `Conectado! Progresso restaurado: Fase ${hydrated.unlockedLevel} · ${hydrated.collectedSpecialties.length} bottons · ${existingRemote.unit}.`
        );
        setActiveTab('units');
      } else {
        // First-time player: require explicit unit confirmation before locking permanently
        const suggestedName =
          nameInput ||
          profile?.playerName ||
          signedInUser.displayName?.slice(0, PLAYER_NAME_MAX_LENGTH) ||
          '';
        setNameInput(suggestedName);
        setStatusMessage(
          'Conta conectada! Confirme seu nome e escolha sua unidade com atenção — depois de confirmar, não será possível trocar.'
        );
        setActiveTab('profile');
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg = err instanceof Error ? err.message : '';
      const lowerMsg = msg.toLowerCase();
      if (
        code === 'auth/popup-closed-by-user' ||
        lowerMsg.includes('popup-closed-by-user') ||
        lowerMsg.includes('canceled') ||
        lowerMsg.includes('cancelled') ||
        lowerMsg.includes('12501')
      ) {
        // User intentionally canceled sign-in
      } else if (code === 'auth/unauthorized-domain') {
        setFormError(
          'Este domínio ainda não está autorizado no Firebase Authentication.'
        );
      } else {
        setFormError('Não foi possível entrar com o Google. Tente novamente.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setRecords([]);
      setStatusMessage('Você saiu da conta. Agora está jogando em modo livre (sem participar do ranking).');
    } catch {
      setFormError('Erro ao sair da conta.');
    }
  };

  const handleSelectUnitCard = (unitName: ClubUnitName) => {
    setSelectedUnitFilter(unitName);
    setActiveTab('players');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F291E]/70 p-3 sm:p-5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] shadow-[0_8px_0_#143326]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#143326]/12 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#143326] bg-[#FACC15] text-[#143326] shadow-[0_2px_0_#143326]">
              <Trophy className="h-5 w-5" />
            </span>
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-bold leading-tight text-[#143326] sm:text-2xl">
                  {CLUB_FULL_NAME}
                </h2>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#92400E] bg-[#FACC15] px-1.5 py-0.5 text-[10px] font-bold text-[#422006]">
                    <Crown className="h-3 w-3" />
                    <span>Admin</span>
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-emerald-900/75">
                {user && registeredUnit && profile
                  ? registeredUnit === 'Diretoria' || registeredUnit === 'Desenvolvedor'
                    ? `${profile.playerName} · ${registeredUnit} (fixa)`
                    : `${profile.playerName} · Unidade ${registeredUnit} (fixa)`
                  : user
                    ? 'Conectado · Confirme sua unidade fixa no ranking'
                    : 'Modo livre (sem conta) · Entre com Google para participar do ranking'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar classificação"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#143326]/20 bg-emerald-50 text-[#143326] hover:bg-emerald-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-[#143326]/10 bg-[#FEF9C3]/45 p-2">
          <button
            type="button"
            onClick={() => setActiveTab('units')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === 'units'
                ? 'border-[#143326] bg-[#FACC15] text-[#143326] shadow-[0_2px_0_#143326]'
                : 'border-transparent text-[#143326]/75 hover:bg-white/70'
            }`}
          >
            <Shield className="h-4 w-4 shrink-0" />
            <span>Unidades</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === 'players'
                ? 'border-[#143326] bg-[#FACC15] text-[#143326] shadow-[0_2px_0_#143326]'
                : 'border-transparent text-[#143326]/75 hover:bg-white/70'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Jogadores</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === 'profile'
                ? 'border-[#143326] bg-[#FACC15] text-[#143326] shadow-[0_2px_0_#143326]'
                : 'border-transparent text-[#143326]/75 hover:bg-white/70'
            }`}
          >
            <UserIcon className="h-4 w-4 shrink-0" />
            <span>Meu Perfil</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {statusMessage && (
            <div className="mb-3 rounded-xl border-2 border-emerald-700/30 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900">
              {statusMessage}
            </div>
          )}

          {formError && (
            <div className="mb-3 rounded-xl border-2 border-red-600/30 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800">
              {formError}
            </div>
          )}

          {/* TAB 1: UNIT STANDINGS */}
          {activeTab === 'units' && (
            <div className="space-y-3">
              {!user ? (
                <div className="rounded-2xl border-2 border-[#143326]/20 bg-[#FEF9C3]/65 p-5 text-center">
                  <Trophy className="mx-auto h-10 w-10 text-amber-600" />
                  <h3 className="font-display mt-2 text-lg font-bold text-[#143326]">
                    Entre para participar do ranking
                  </h3>
                  <p className="mt-1 text-xs font-medium text-emerald-900/80 sm:text-sm">
                    Você pode jogar livremente sem fazer login, mas não participará da classificação. Conecte sua conta Google para representar sua unidade no {CLUB_FULL_NAME}.
                  </p>
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={handleGoogleSignIn}
                    className="font-display mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-5 py-2.5 text-base font-bold text-[#143326] shadow-[0_4px_0_#143326] hover:bg-[#FDE047] active:translate-y-0.5 disabled:opacity-60"
                  >
                    <LogIn className="h-5 w-5" />
                    <span>{isSigningIn ? 'Conectando...' : 'Entrar com Google'}</span>
                  </button>
                </div>
              ) : listError ? (
                <div className="rounded-2xl border-2 border-red-600/25 bg-red-50 p-4 text-center text-xs font-semibold text-red-800">
                  {listError}
                </div>
              ) : loadingList ? (
                <div className="py-10 text-center text-sm font-semibold text-emerald-900/70">
                  Carregando classificação das unidades...
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-emerald-900/75">
                    Pontuação total somada dos melhores voos de cada unidade. Toque em uma unidade para ver seus membros.
                  </p>

                  <div className="space-y-2.5">
                    {unitStandings.map((standing, idx) => {
                      const rank = idx + 1;
                      const isMyUnit = profile?.unit === standing.unit.name;
                      return (
                        <button
                          key={standing.unit.name}
                          type="button"
                          onClick={() => handleSelectUnitCard(standing.unit.name)}
                          className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-transform duration-150 hover:-translate-y-0.5 ${
                            isMyUnit
                              ? 'border-[#143326] bg-[#FEF9C3]/80 shadow-[0_3px_0_#143326]'
                              : 'border-[#143326]/20 bg-white hover:border-[#143326]/45'
                          }`}
                        >
                          <span
                            className={`font-display inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 text-base font-bold tabular-nums ${getRankBadgeStyle(
                              rank
                            )}`}
                          >
                            {rank === 1 ? <Crown className="h-4 w-4" /> : `${rank}º`}
                          </span>

                          <UnitMascotAvatar unit={standing.unit.name} size={42} />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display truncate text-base font-bold text-[#143326]">
                                {standing.unit.name}
                              </span>
                              {standing.unit.adminOnly && (
                                <span className="inline-flex items-center gap-0.5 rounded-md border border-[#CA8A04] bg-[#FEF9C3] px-1.5 py-0.5 text-[10px] font-bold text-[#0F2131]">
                                  <Crown className="h-2.5 w-2.5 text-[#CA8A04]" />
                                  <span>DEV</span>
                                </span>
                              )}
                              {isMyUnit && (
                                <span className="rounded-md bg-[#143326] px-1.5 py-0.5 text-[10px] font-bold text-[#FEF08A]">
                                  {standing.unit.name === 'Diretoria' ? 'Seu grupo' : 'Sua unidade'}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] font-semibold text-emerald-900/70 tabular-nums">
                              {standing.memberCount === 0
                                ? 'Nenhum membro no ranking ainda'
                                : `${standing.memberCount} ${
                                    standing.memberCount === 1 ? 'desbravador' : 'desbravadores'
                                  } · Destaque: ${standing.topPlayerName} (${standing.topScore})`}
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className="font-display text-xl font-bold leading-none text-[#143326] tabular-nums">
                              {standing.totalPoints}
                            </div>
                            <span className="text-[10px] font-bold text-emerald-900/65">
                              pts
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: INDIVIDUAL PLAYERS */}
          {activeTab === 'players' && (
            <div className="space-y-3">
              {/* Unit Filter Strip */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedUnitFilter('ALL')}
                  className={`rounded-xl border-2 px-2.5 py-1 text-xs font-bold transition-colors ${
                    selectedUnitFilter === 'ALL'
                      ? 'border-[#143326] bg-[#143326] text-[#FEF08A]'
                      : 'border-[#143326]/20 bg-white text-[#143326] hover:bg-emerald-50'
                  }`}
                >
                  Todas
                </button>
                {CLUB_UNITS.map((u) => (
                  <button
                    key={u.name}
                    type="button"
                    onClick={() => setSelectedUnitFilter(u.name)}
                    className={`rounded-xl border-2 px-2.5 py-1 text-xs font-bold transition-colors ${
                      selectedUnitFilter === u.name
                        ? 'border-[#143326] bg-[#FACC15] text-[#143326]'
                        : 'border-[#143326]/20 bg-white text-[#143326] hover:bg-emerald-50'
                    }`}
                  >
                    {u.name}
                  </button>
                ))}
              </div>

              {!user ? (
                <div className="rounded-2xl border-2 border-[#143326]/20 bg-[#FEF9C3]/65 p-5 text-center">
                  <p className="text-xs font-semibold text-emerald-900/80 sm:text-sm">
                    Você pode jogar sem conta, mas só participa do ranking ao entrar com o Google e registrar sua unidade no {CLUB_FULL_NAME}.
                  </p>
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={handleGoogleSignIn}
                    className="font-display mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-[#143326] bg-[#FACC15] px-5 py-2 text-sm font-bold text-[#143326] shadow-[0_3px_0_#143326]"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{isSigningIn ? 'Conectando...' : 'Entrar com Google'}</span>
                  </button>
                </div>
              ) : loadingList ? (
                <div className="py-10 text-center text-sm font-semibold text-emerald-900/70">
                  Carregando jogadores...
                </div>
              ) : filteredPlayers.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-[#143326]/20 bg-white p-6 text-center">
                  <p className="text-sm font-bold text-[#143326]">
                    {selectedUnitFilter === 'ALL'
                      ? 'Nenhum jogador cadastrado no ranking ainda.'
                      : selectedUnitFilter === 'Diretoria'
                        ? 'Nenhum membro da Diretoria no ranking ainda.'
                        : `Nenhum jogador da unidade ${selectedUnitFilter} no ranking ainda.`}
                  </p>
                  <p className="mt-1 text-xs font-medium text-emerald-900/70">
                    Configure seu nome e unidade na aba Meu Perfil para estrear o placar!
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {isAdmin && editingRecord && (
                    <form
                      onSubmit={handleAdminSaveEntry}
                      className="space-y-3 rounded-2xl border-2 border-[#143326] bg-[#FEF9C3]/90 p-3.5 text-left shadow-[0_3px_0_#143326]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display flex items-center gap-1.5 text-sm font-bold text-[#143326]">
                          <Pencil className="h-4 w-4 text-amber-700" />
                          <span>Editar jogador no ranking</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(null);
                            setConfirmDeleteUid(null);
                          }}
                          aria-label="Cancelar edição"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#143326]/20 bg-white text-[#143326] hover:bg-emerald-50"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-edit-name"
                          className="block text-[11px] font-bold text-[#143326]"
                        >
                          Nome
                        </label>
                        <input
                          id="admin-edit-name"
                          type="text"
                          maxLength={PLAYER_NAME_MAX_LENGTH}
                          value={adminNameInput}
                          onChange={(e) => setAdminNameInput(e.target.value)}
                          className="mt-1 w-full rounded-xl border-2 border-[#143326] bg-white px-3 py-2 text-xs font-bold text-[#143326] focus:border-[#D97706] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-edit-unit"
                          className="block text-[11px] font-bold text-[#143326]"
                        >
                          Unidade / Diretoria
                        </label>
                        <select
                          id="admin-edit-unit"
                          value={adminUnitInput}
                          onChange={(e) => setAdminUnitInput(e.target.value as ClubUnitName)}
                          className="mt-1 w-full rounded-xl border-2 border-[#143326] bg-white px-3 py-2 text-xs font-bold text-[#143326] focus:border-[#D97706] focus:outline-none"
                        >
                          {CLUB_UNITS.filter(
                            (u) => !u.adminOnly || editingRecord.uid === user.uid
                          ).map((u) => (
                            <option key={u.name} value={u.name}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label
                            htmlFor="admin-edit-score"
                            className="block text-[11px] font-bold text-[#143326]"
                          >
                            Pontos
                          </label>
                          <input
                            id="admin-edit-score"
                            type="number"
                            min={0}
                            max={LEADERBOARD_MAX_SCORE}
                            value={adminScoreInput}
                            onChange={(e) => setAdminScoreInput(e.target.value)}
                            className="mt-1 w-full rounded-xl border-2 border-[#143326] bg-white px-2.5 py-1.5 text-xs font-bold text-[#143326] tabular-nums"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-edit-levels"
                            className="block text-[11px] font-bold text-[#143326]"
                          >
                            Fases (0-10)
                          </label>
                          <input
                            id="admin-edit-levels"
                            type="number"
                            min={0}
                            max={LEADERBOARD_MAX_LEVELS}
                            value={adminLevelsInput}
                            onChange={(e) => setAdminLevelsInput(e.target.value)}
                            className="mt-1 w-full rounded-xl border-2 border-[#143326] bg-white px-2.5 py-1.5 text-xs font-bold text-[#143326] tabular-nums"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-edit-specialties"
                            className="block text-[11px] font-bold text-[#143326]"
                          >
                            Bottons (0-8)
                          </label>
                          <input
                            id="admin-edit-specialties"
                            type="number"
                            min={0}
                            max={LEADERBOARD_MAX_SPECIALTIES}
                            value={adminSpecialtiesInput}
                            onChange={(e) => setAdminSpecialtiesInput(e.target.value)}
                            className="mt-1 w-full rounded-xl border-2 border-[#143326] bg-white px-2.5 py-1.5 text-xs font-bold text-[#143326] tabular-nums"
                          />
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#143326]">
                        <input
                          type="checkbox"
                          checked={adminExcellenceInput}
                          onChange={(e) => setAdminExcellenceInput(e.target.checked)}
                          className="h-4 w-4 accent-[#143326]"
                        />
                        <span>Insígnia de Excelência (★)</span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={isAdminMutating}
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#143326] bg-[#FACC15] px-3 py-1.5 text-xs font-bold text-[#143326] shadow-[0_2px_0_#143326] hover:bg-[#FDE047] disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                          <span>{isAdminMutating ? 'Salvando...' : 'Salvar alterações'}</span>
                        </button>

                        {confirmDeleteUid === editingRecord.uid ? (
                          <button
                            type="button"
                            disabled={isAdminMutating}
                            onClick={() => handleAdminDeleteEntry(editingRecord)}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-[#991B1B] bg-[#DC2626] px-3 py-1.5 text-xs font-bold text-white shadow-[0_2px_0_#7F1D1D] disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Confirmar remoção</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isAdminMutating}
                            onClick={() => setConfirmDeleteUid(editingRecord.uid)}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-red-600/35 bg-white px-3 py-1.5 text-xs font-bold text-[#DC2626] hover:bg-red-50 disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>
                    </form>
                  )}

                  {filteredPlayers.map((rec, idx) => {
                    const rank = idx + 1;
                    const unitInfo = getClubUnitInfo(rec.unit);
                    const isMe = rec.uid === user.uid;

                    return (
                      <div
                        key={rec.uid}
                        className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 ${
                          isMe
                            ? 'border-[#143326] bg-[#FEF9C3]/85 shadow-[0_3px_0_#143326]'
                            : 'border-[#143326]/15 bg-white'
                        }`}
                      >
                        <span
                          className={`font-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 text-xs font-bold tabular-nums ${getRankBadgeStyle(
                            rank
                          )}`}
                        >
                          {rank}º
                        </span>

                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#143326]">
                              {rec.playerName}
                            </span>
                            {rec.excellenceUnlocked && (
                              <span
                                title="Insígnia de Excelência"
                                className="text-xs font-bold text-amber-600"
                              >
                                ★
                              </span>
                            )}
                            {isMe && (
                              <span className="rounded-md bg-[#143326] px-1.5 py-0.5 text-[10px] font-bold text-[#FEF08A]">
                                Você
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-emerald-900/75 tabular-nums">
                            <span
                              className="rounded-md border px-1.5 py-0.2 font-bold"
                              style={{
                                backgroundColor: unitInfo.bgColor,
                                borderColor: unitInfo.borderColor,
                                color: unitInfo.accentColor,
                              }}
                            >
                              {rec.unit}
                            </span>
                            <span>{rec.completedLevelsCount}/10 fases</span>
                            {rec.specialtiesCount > 0 && (
                              <span>· {rec.specialtiesCount} bottons</span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="font-display text-lg font-bold leading-none text-[#143326] tabular-nums">
                            {rec.bestScore}
                          </div>
                          <span className="text-[10px] font-bold text-emerald-900/65">pts</span>
                        </div>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => openAdminEditor(rec)}
                            aria-label={`Editar ${rec.playerName}`}
                            title={`Editar ${rec.playerName}`}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#143326]/25 bg-[#FEF9C3] text-[#143326] hover:bg-[#FACC15]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PLAYER NAME & CLUB UNIT PROFILE */}
          {activeTab === 'profile' && (
            !user ? (
              <div className="rounded-2xl border-2 border-[#143326]/20 bg-[#FEF9C3]/65 p-5 text-center">
                <Trophy className="mx-auto h-10 w-10 text-amber-600" />
                <h3 className="font-display mt-2 text-lg font-bold text-[#143326]">
                  Jogando sem conta (Modo livre)
                </h3>
                <p className="mt-1.5 text-xs font-medium text-emerald-900/80 sm:text-sm">
                  Você pode jogar todas as fases e testar todos os mascotes sem entrar na conta, mas suas pontuações não entram no ranking.
                </p>
                <p className="mt-2 rounded-xl border border-amber-700/25 bg-white/80 px-3 py-2 text-[11px] font-semibold text-[#143326]">
                  Ao entrar com o Google e confirmar sua unidade, seu nome, personagem e unidade ficarão fixos — somente o administrador pode editar o ranking.
                </p>
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={handleGoogleSignIn}
                  className="font-display mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-5 py-2.5 text-base font-bold text-[#143326] shadow-[0_4px_0_#143326] hover:bg-[#FDE047] active:translate-y-0.5 disabled:opacity-60"
                >
                  <LogIn className="h-5 w-5" />
                  <span>{isSigningIn ? 'Conectando...' : 'Entrar com Google'}</span>
                </button>
              </div>
            ) : registeredUnit && !isAdmin ? (
              <div className="space-y-4 text-left">
                <div className="flex items-center gap-3.5 rounded-2xl border-2 border-[#143326] bg-[#FEF9C3]/75 p-4 shadow-[0_3px_0_#143326]">
                  <UnitMascotAvatar unit={registeredUnit} size={52} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display truncate text-lg font-bold leading-tight text-[#143326]">
                      {profile?.playerName ?? nameInput}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-emerald-900/80">
                      {registeredUnit === 'Diretoria' || registeredUnit === 'Desenvolvedor'
                        ? `${registeredUnit} · Clube Escolta Real`
                        : `Unidade ${registeredUnit} · Clube Escolta Real`}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#143326] px-2 py-0.5 text-[10px] font-bold text-[#FEF08A]">
                      <Lock className="h-3 w-3" />
                      <span>Perfil fixo no ranking</span>
                    </p>
                  </div>
                </div>

                <p className="flex items-center gap-2 rounded-xl border border-[#143326]/20 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#143326]">
                  <Lock className="h-4 w-4 shrink-0 text-emerald-800" />
                  <span>
                    Seus pontos são enviados automaticamente ao jogar. Somente o administrador pode editar dados do ranking.
                  </span>
                </p>

                <div className="rounded-xl border border-[#143326]/15 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#143326] tabular-nums">
                  Sua pontuação atual: <strong>{currentStats.bestScore} pts</strong> ·{' '}
                  {currentStats.completedLevelsCount}/10 fases · {currentStats.specialtiesCount}{' '}
                  bottons
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#143326]/15 bg-white px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-emerald-900/80">
                    Conectado ao ranking do {CLUB_FULL_NAME}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 font-bold text-[#DC2626] hover:underline"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sair</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveAndSync} className="space-y-4 text-left">
                <div>
                  <label
                    htmlFor="club-player-name"
                    className="block text-xs font-bold text-[#143326] sm:text-sm"
                  >
                    Seu nome no ranking
                  </label>
                  <input
                    id="club-player-name"
                    type="text"
                    maxLength={PLAYER_NAME_MAX_LENGTH}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Ex: Lucas Silva"
                    autoComplete="nickname"
                    className="mt-1.5 w-full rounded-xl border-2 border-[#143326] bg-white px-3.5 py-2.5 text-sm font-bold text-[#143326] placeholder:font-medium placeholder:text-emerald-900/40 focus:border-[#D97706] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] font-medium text-emerald-900/65">
                    Entre 2 e {PLAYER_NAME_MAX_LENGTH} caracteres. Aparecerá para o {CLUB_FULL_NAME} na tabela da sua unidade.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-xs font-bold text-[#143326] sm:text-sm">
                      Sua unidade ou Diretoria no {CLUB_FULL_NAME}
                    </span>
                    {isAdmin && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#92400E] bg-[#FACC15] px-2 py-0.5 text-[10px] font-bold text-[#422006]">
                        <Crown className="h-3 w-3" />
                        <span>Modo Admin</span>
                      </span>
                    )}
                  </div>

                  {!isAdmin && (
                    <p className="mt-1.5 rounded-xl border border-amber-700/30 bg-[#FEF9C3] px-3 py-2 text-[11px] font-bold text-[#78350F]">
                      Atenção: confirme seu nome e sua unidade com cuidado! Após confirmar, somente o administrador poderá editar o ranking.
                    </p>
                  )}

                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {CLUB_UNITS.filter((unit) => !unit.adminOnly || isAdmin).map((unit) => {
                      const activeUnitValue = isUnitLocked ? registeredUnit : unitInput;
                      const selected = activeUnitValue === unit.name;
                      const isFullWidth = unit.name === 'Diretoria' || Boolean(unit.adminOnly);
                      return (
                        <button
                          key={unit.name}
                          type="button"
                          onClick={() => {
                            setUnitInput(unit.name);
                            soundEngine.unlock();
                            soundEngine.playUnitCall(unit.name);
                          }}
                          className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition-transform duration-150 ${
                            isFullWidth ? 'col-span-2 sm:col-span-3' : ''
                          } ${
                            selected
                              ? 'border-[#143326] bg-[#FEF9C3] shadow-[0_3px_0_#143326]'
                              : unit.adminOnly
                                ? 'border-[#CA8A04] bg-[#FEF9C3]/40 hover:border-[#0F2131]'
                                : 'border-[#143326]/20 bg-white hover:border-[#143326]/45'
                          }`}
                        >
                          <UnitMascotAvatar unit={unit.name} size={34} className="rounded-lg" />
                          <span className="min-w-0 flex-1 truncate text-xs font-bold text-[#143326] sm:text-sm">
                            {unit.name}
                          </span>
                          {unit.adminOnly && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#CA8A04] bg-[#0F2131] px-1.5 py-0.5 text-[10px] font-bold text-[#FEF08A]">
                              <Crown className="h-2.5 w-2.5 text-[#FACC15]" />
                              <span>Exclusivo</span>
                            </span>
                          )}
                          {selected && <Check className="h-4 w-4 shrink-0 text-[#143326]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#143326]/15 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-[#143326] tabular-nums">
                  Sua pontuação atual: <strong>{currentStats.bestScore} pts</strong> ·{' '}
                  {currentStats.completedLevelsCount}/10 fases · {currentStats.specialtiesCount}{' '}
                  bottons
                </div>

                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="font-display inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-5 py-2.5 text-lg font-bold text-[#143326] shadow-[0_4px_0_#143326] hover:bg-[#FDE047] active:translate-y-0.5 disabled:opacity-60"
                  >
                    <Check className="h-5 w-5" />
                    <span>
                      {isSaving
                        ? 'Salvando...'
                        : registeredUnit
                          ? 'Salvar Alterações (Admin)'
                          : 'Confirmar Unidade e Entrar no Ranking'}
                    </span>
                  </button>

                  <div className="flex items-center justify-between rounded-xl border border-[#143326]/15 bg-white px-3.5 py-2 text-xs">
                    <span className="font-semibold text-emerald-900/80">
                      Conectado ao ranking do {CLUB_FULL_NAME}
                    </span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1 font-bold text-[#DC2626] hover:underline"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sair</span>
                    </button>
                  </div>
                </div>
              </form>
            )
          )}
        </div>
      </div>
    </div>
  );
};
