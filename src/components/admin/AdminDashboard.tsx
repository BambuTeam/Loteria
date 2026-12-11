"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ExternalLink,
  Gift,
  HelpCircle,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Mic,
  MicOff,
  MoreHorizontal,
  Music,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  PlayCircle,
  PlusCircle,
  QrCode,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AuditModal } from "@/components/admin/AuditModal";
import { CatalogManager } from "@/components/admin/CatalogManager";
import { HardResetEventModal } from "@/components/admin/HardResetEventModal";
import { HistoryAndMasterBoard } from "@/components/admin/HistoryAndMasterBoard";
import { LiveSidebarMonitor } from "@/components/admin/LiveSidebarMonitor";
import { LoteriaAlertBanner } from "@/components/admin/LoteriaAlertBanner";
import { PartyModulesAdminPanel } from "@/components/admin/PartyModulesAdminPanel";
import { QrAccessModal } from "@/components/admin/QrAccessModal";
import {
  ResetGameModal,
  type ResetRoundMode,
} from "@/components/admin/ResetGameModal";
import { RouletteCaller } from "@/components/admin/RouletteCaller";
import { useGamePolling } from "@/hooks/useRoomState";
import { fireWinnerConfetti } from "@/lib/confetti";
import { buildCardMap } from "@/lib/gameLogic";
import {
  playCardReveal,
  playLoteriaAlert,
  playRouletteTick,
  playWinnerFanfare,
} from "@/lib/sound";
import { speakCardAnnouncement, stopSpeech } from "@/lib/speech";
import { cn } from "@/lib/utils";
import type {
  ActiveModule,
  AssetsCatalogPayload,
  GameStateResponse,
  LoteriaCard,
  PlayerItem,
  WinMode,
  WinnerPlace,
} from "@/types/game";

const DEFAULT_GAME_ID = "tritech-2026";
const ADMIN_PIN_SESSION_KEY = "tritech_control_admin_pin_v2";
const ADMIN_GAME_ID_STORAGE_KEY = "tritech_control_active_game_id_v2";

function generateShortGameCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

interface AdminDashboardProps {
  initialAssets: AssetsCatalogPayload;
}

export function AdminDashboard({ initialAssets }: AdminDashboardProps) {
  const [gameId, setGameId] = useState(DEFAULT_GAME_ID);
  const [draftGameId, setDraftGameId] = useState(DEFAULT_GAME_ID);
  const [deck, setDeck] = useState<LoteriaCard[]>(initialAssets.elementos);

  const [pinChecked, setPinChecked] = useState(false);
  const [adminPin, setAdminPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinVerifying, setPinVerifying] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isHardResetModalOpen, setIsHardResetModalOpen] = useState(false);
  const [isMasterBoardModalOpen, setIsMasterBoardModalOpen] = useState(false);
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isEditingRound, setIsEditingRound] = useState(false);
  const [draftRoundNumber, setDraftRoundNumber] = useState("1");

  const [customPlayUrl, setCustomPlayUrl] = useState<string | null>(null);
  const [originUrl, setOriginUrl] = useState(
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") || ""
  );
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [confirmCleanupBots, setConfirmCleanupBots] = useState(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [spinPreviewCardId, setSpinPreviewCardId] = useState<string | null>(
    null
  );
  const spinTimersRef = useRef<number[]>([]);
  const isSpinningRef = useRef(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [auditedPlayerId, setAuditedPlayerId] = useState<string | null>(null);
  const seenPendingClaimKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
      try {
        const savedGameId = window.localStorage.getItem(
          ADMIN_GAME_ID_STORAGE_KEY
        );
        if (savedGameId) {
          setGameId(savedGameId);
          setDraftGameId(savedGameId);
        }
        const savedPin = window.sessionStorage.getItem(ADMIN_PIN_SESSION_KEY);
        if (savedPin) {
          setAdminPin(savedPin);
        }
      } catch {
        // Ignore
      } finally {
        setPinChecked(true);
      }
    } else {
      setPinChecked(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      spinTimersRef.current.forEach((id) => window.clearTimeout(id));
      stopSpeech();
    };
  }, []);

  // Close top-right menu dropdown on outside click or Escape
  useEffect(() => {
    if (!isMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
        setIsEditingRound(false);
        setConfirmCleanupBots(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
        setIsEditingRound(false);
        setConfirmCleanupBots(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [isMenuOpen]);

  const {
    data: gameState,
    loading,
    status: connectionStatus,
    pollError,
    replaceData,
  } = useGamePolling({
    gameId,
    intervalMs: 2000,
    enabled: Boolean(adminPin),
    adminPin: adminPin ?? undefined,
  });

  const callAdminApi = useCallback(
    async <
      T = { ok: boolean; state?: GameStateResponse; drawnCardId?: string | null },
    >(
      payload: Record<string, unknown>,
      overridePin?: string
    ): Promise<T> => {
      const pinToUse = overridePin ?? adminPin ?? "";
      const res = await fetch("/api/game/admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pinToUse,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as T & { error?: string };
      if (!res.ok) {
        if (res.status === 401 && !overridePin) {
          setAdminPin(null);
          try {
            window.sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
          } catch {}
        }
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      return json;
    },
    [adminPin]
  );

  const playUrl = useMemo(() => {
    if (customPlayUrl) return customPlayUrl;
    const base =
      originUrl ||
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
      "https://loteria-tritech.vercel.app";
    return `${base}/?game=${encodeURIComponent(gameId)}`;
  }, [originUrl, customPlayUrl, gameId]);

  const cardMap = useMemo(() => buildCardMap(deck), [deck]);

  const meta = gameState?.exists ? gameState.metadata : null;
  const playersList = useMemo(() => gameState?.players ?? [], [gameState]);
  const pendingClaims = useMemo(() => gameState?.claims ?? [], [gameState]);
  const historicalWinners = useMemo(
    () => gameState?.historicalWinners ?? [],
    [gameState]
  );
  const winnersList = useMemo(
    () =>
      meta
        ? Object.values(meta.winners).sort((a, b) => a.place - b.place)
        : [],
    [meta]
  );

  useEffect(() => {
    let hasNew = false;
    for (const claim of pendingClaims) {
      const key = `${claim.playerId}_${claim.claimedAt}`;
      if (!seenPendingClaimKeysRef.current.has(key)) {
        seenPendingClaimKeysRef.current.add(key);
        hasNew = true;
      }
    }
    if (hasNew) {
      playLoteriaAlert(soundEnabled);
    }
  }, [pendingClaims, soundEnabled]);

  const handleCreateOrActivateGame = async (
    targetId: string,
    winMode: WinMode = "THREE_IN_A_ROW"
  ) => {
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "CREATE_OR_RESET_GAME",
        gameId: targetId,
        winMode,
        keepPlayers: false,
      });
      if (res.state) replaceData(res.state);
      setGameId(targetId);
      setDraftGameId(targetId);
      setCustomPlayUrl(null);
      try {
        window.localStorage.setItem(ADMIN_GAME_ID_STORAGE_KEY, targetId);
      } catch {}
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo crear la partida."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSpin = useCallback(() => {
    if (!meta || isSpinningRef.current || meta.remainingCount === 0) return;

    isSpinningRef.current = true;
    setIsSpinning(true);
    setActionError(null);

    spinTimersRef.current.forEach((id) => window.clearTimeout(id));
    spinTimersRef.current = [];

    const calledSet = new Set(meta.calledCards);
    const uncalledPool = deck.map((c) => c.id).filter((id) => !calledSet.has(id));
    const pool = uncalledPool.length > 0 ? uncalledPool : deck.map((c) => c.id);

    const tickScheduleMs = [
      0, 70, 140, 215, 295, 380, 470, 565, 670, 785, 910, 1045, 1190, 1345,
    ];

    let lastPicked = "";
    tickScheduleMs.forEach((delay) => {
      const timerId = window.setTimeout(() => {
        let candidate = pool[Math.floor(Math.random() * pool.length)];
        if (pool.length > 1 && candidate === lastPicked) {
          candidate = pool[(pool.indexOf(candidate) + 1) % pool.length];
        }
        lastPicked = candidate;
        setSpinPreviewCardId(candidate);
        playRouletteTick(soundEnabled);
      }, delay);
      spinTimersRef.current.push(timerId);
    });

    const revealTimer = window.setTimeout(async () => {
      setIsDrawing(true);
      try {
        const res = await callAdminApi({ action: "DRAW_CARD", gameId });
        if (res.state) replaceData(res.state);
        playCardReveal(soundEnabled);
        if (res.drawnCardId) {
          const drawnCard = cardMap.get(res.drawnCardId);
          if (drawnCard) {
            speakCardAnnouncement(drawnCard.nombre, { enabled: voiceEnabled });
          }
        }
      } catch (err) {
        setActionError(
          err instanceof Error
            ? err.message
            : "Error al sacar la siguiente carta."
        );
      } finally {
        setSpinPreviewCardId(null);
        setIsSpinning(false);
        setIsDrawing(false);
        isSpinningRef.current = false;
      }
    }, 1500);
    spinTimersRef.current.push(revealTimer);
  }, [
    meta,
    deck,
    cardMap,
    gameId,
    soundEnabled,
    voiceEnabled,
    callAdminApi,
    replaceData,
  ]);

  const handleOpenProjector = useCallback(() => {
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : originUrl ||
          process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
          "";
    window.open(
      `${base}/proyector?game=${encodeURIComponent(gameId)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, [gameId, originUrl]);

  // Spacebar shortcut strictly when Lotería is active & no modal/menu is open
  useEffect(() => {
    if (!adminPin || !meta) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (meta.activeModule !== "LOTERIA") return;
      if (
        isQrModalOpen ||
        isResetModalOpen ||
        isHardResetModalOpen ||
        isMasterBoardModalOpen ||
        isCatalogModalOpen ||
        isMenuOpen ||
        auditedPlayerId
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      e.preventDefault();
      handleSpin();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    adminPin,
    meta,
    isQrModalOpen,
    isResetModalOpen,
    isHardResetModalOpen,
    isMasterBoardModalOpen,
    isCatalogModalOpen,
    isMenuOpen,
    auditedPlayerId,
    handleSpin,
  ]);

  const handleChangeWinMode = async (mode: WinMode) => {
    if (!meta || meta.winMode === mode || actionBusy) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "SET_WIN_MODE",
        gameId,
        winMode: mode,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo cambiar el modo."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleResolveClaim = async (
    playerId: string,
    decision: "approve" | "reject",
    place?: WinnerPlace
  ) => {
    const res = await callAdminApi({
      action: "RESOLVE_CLAIM",
      gameId,
      playerId,
      decision,
      place,
    });
    if (res.state) replaceData(res.state);
    if (decision === "approve") {
      fireWinnerConfetti("projector");
      playWinnerFanfare(soundEnabled);
    }
  };

  const handleTogglePrizeDelivered = async (
    winnerSk: string,
    prizeDelivered: boolean
  ) => {
    setActionError(null);
    try {
      const res = await callAdminApi({
        action: "TOGGLE_PRIZE_DELIVERED",
        gameId,
        winnerSk,
        prizeDelivered,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el estado del premio."
      );
    }
  };

  const handleDeleteWinner = async (winnerSk: string) => {
    setActionError(null);
    try {
      const res = await callAdminApi({
        action: "DELETE_WINNER",
        gameId,
        winnerSk,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el registro del ganador."
      );
    }
  };

  const handleClearAllWinners = async () => {
    setActionError(null);
    try {
      const res = await callAdminApi({ action: "CLEAR_ALL_WINNERS", gameId });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo limpiar el historial de ganadores."
      );
    }
  };

  const handleRemovePlayer = async (player: PlayerItem) => {
    setActionError(null);
    try {
      const res = await callAdminApi({
        action: "REMOVE_PLAYER",
        gameId,
        playerId: player.playerId,
      });
      if (auditedPlayerId === player.playerId) setAuditedPlayerId(null);
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo cerrar la sesión del jugador."
      );
    }
  };

  const handleReset = async (mode: ResetRoundMode) => {
    const res =
      mode === "shuffle"
        ? await callAdminApi({
            action: "START_NEW_ROUND",
            gameId,
            winMode: meta?.winMode ?? "THREE_IN_A_ROW",
          })
        : await callAdminApi({
            action: "CREATE_OR_RESET_GAME",
            gameId,
            winMode: meta?.winMode ?? "THREE_IN_A_ROW",
            keepPlayers: mode === "round",
            regenerateCartons: false,
          });
    if (res.state) replaceData(res.state);
    seenPendingClaimKeysRef.current.clear();
  };

  const handleToggleProjectorQr = async () => {
    if (!meta || actionBusy) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "TOGGLE_QR",
        gameId,
        qrVisible: !meta.qrVisible,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo cambiar la visibilidad del QR."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleProjectorFocusMode = async () => {
    if (!meta || actionBusy) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "TOGGLE_PROJECTOR_FOCUS_MODE",
        gameId,
        projectorFocusMode: !meta.projectorFocusMode,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el modo de escenario del proyector."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleProjectorQrExpanded = async () => {
    if (!meta || actionBusy) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "TOGGLE_PROJECTOR_QR_EXPANDED",
        gameId,
        projectorQrExpanded: !meta.projectorQrExpanded,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el QR gigante en el proyector."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveRoundNumber = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!meta || actionBusy) return;
    const parsed = parseInt(draftRoundNumber, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 999) {
      setActionError("Ingresa un número de ronda válido (1 a 999).");
      return;
    }
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "SET_ROUND_NUMBER",
        gameId,
        roundNumber: parsed,
      });
      if (res.state) replaceData(res.state);
      setIsEditingRound(false);
      setIsMenuOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el número de ronda."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleHardResetEvent = async (clearHistoricalWinners: boolean) => {
    setActionError(null);
    const res = await callAdminApi({
      action: "HARD_RESET_EVENT",
      gameId,
      winMode: meta?.winMode ?? "THREE_IN_A_ROW",
      clearHistoricalWinners,
    });
    if (res.state) replaceData(res.state);
    seenPendingClaimKeysRef.current.clear();
    setAuditedPlayerId(null);
    setIsEditingRound(false);
  };

  const handleCleanupBotPlayers = async () => {
    if (!meta || actionBusy) return;
    setActionError(null);
    setActionSuccess(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi<{
        ok: boolean;
        removedCount?: number;
        state?: GameStateResponse;
      }>({
        action: "CLEANUP_BOT_PLAYERS",
        gameId,
      });
      if (res.state) replaceData(res.state);
      const removed = res.removedCount ?? 0;
      setConfirmCleanupBots(false);
      setIsMenuOpen(false);
      setActionSuccess(
        removed > 0
          ? `🧹 Se eliminaron ${removed} ${removed === 1 ? "jugador" : "jugadores"} de prueba ("Bot ...") y sus puntajes/ganadores sin tocar preguntas ni canciones.`
          : 'No se encontraron jugadores de prueba que inicien con "Bot ".'
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudieron eliminar los jugadores de prueba."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSelectActiveModule = async (nextModule: ActiveModule) => {
    if (!meta || meta.activeModule === nextModule || actionBusy) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({
        action: "SET_ACTIVE_MODULE",
        gameId,
        activeModule: nextModule,
      });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo cambiar de dinámica."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleModuleAdminAction = async (payload: Record<string, unknown>) => {
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await callAdminApi({ ...payload, gameId });
      if (res.state) replaceData(res.state);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo ejecutar la acción del módulo."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSwitchGameId = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftGameId
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 40);
    if (!clean) return;
    setCustomPlayUrl(null);
    setGameId(clean);
    setDraftGameId(clean);
    seenPendingClaimKeysRef.current.clear();
    setIsMenuOpen(false);
    try {
      window.localStorage.setItem(ADMIN_GAME_ID_STORAGE_KEY, clean);
    } catch {}
  };

  const handleTogglePrizeEligibility = async (
    player: PlayerItem,
    prizeEligible: boolean
  ) => {
    setActionError(null);
    try {
      const json = await callAdminApi({
        action: "TOGGLE_PRIZE_ELIGIBILITY",
        gameId,
        playerId: player.playerId,
        prizeEligible,
      });
      if (json.state) replaceData(json.state);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo actualizar el estado."
      );
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = pinInput.trim();
    if (!candidate) return;
    setPinVerifying(true);
    setPinError(null);
    try {
      await callAdminApi({ action: "VERIFY_PIN" }, candidate);
      setAdminPin(candidate);
      try {
        window.sessionStorage.setItem(ADMIN_PIN_SESSION_KEY, candidate);
      } catch {}
    } catch {
      setPinError("PIN incorrecto.");
    } finally {
      setPinVerifying(false);
    }
  };

  const handleLockPanel = () => {
    setAdminPin(null);
    setPinInput("");
    setIsMenuOpen(false);
    try {
      window.sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
    } catch {}
  };

  const auditedPlayer = useMemo(() => {
    if (!auditedPlayerId) return null;
    return playersList.find((p) => p.playerId === auditedPlayerId) ?? null;
  }, [auditedPlayerId, playersList]);

  const displayedCard = useMemo(() => {
    if (!meta) return null;
    const id = isSpinning ? spinPreviewCardId : meta.currentCardId;
    return id ? cardMap.get(id) ?? null : null;
  }, [meta, isSpinning, spinPreviewCardId, cardMap]);

  if (!pinChecked) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="h-7 w-7 animate-spin text-[#1D4ED8]" />
      </main>
    );
  }

  if (!adminPin) {
    return (
      <main className="flex min-h-dvh flex-col bg-[#F8FAFC]">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />
        <div className="flex flex-1 items-center justify-center p-4">
          <form
            onSubmit={handleUnlock}
            className="w-full max-w-sm rounded-3xl border border-slate-200/80 bg-white p-8 shadow-card"
          >
            <div className="flex items-center justify-between">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={initialAssets.brand.officialLogo}
                alt="Grupo Tritech"
                className="h-8 w-auto object-contain"
              />
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#022C70] text-white">
                <Lock className="h-4 w-4" />
              </div>
            </div>

            <h1 className="mt-6 font-display text-xl font-bold tracking-[-0.02em] text-slate-900">
              Live Show Studio
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Ingresa el PIN de acceso para dirigir el evento en vivo.
            </p>

            <input
              type="password"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                if (pinError) setPinError(null);
              }}
              placeholder="PIN de administrador"
              autoFocus
              disabled={pinVerifying}
              className="mt-5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            {pinError && (
              <p className="mt-2 text-xs font-semibold text-[#C8102E]">
                {pinError}
              </p>
            )}

            <button
              type="submit"
              disabled={pinVerifying}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#022C70] py-3 font-display text-sm font-bold tracking-[-0.01em] text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {pinVerifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Validando...
                </>
              ) : (
                "Entrar al Estudio"
              )}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC] pb-12">
      {/* A. Single Clean Studio Top Bar (h-16, 1 row) */}
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4">
          {/* Left: Official Logo + Compact Live Status */}
          <div className="flex shrink-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-7 w-auto shrink-0 object-contain"
            />
            <div className="hidden h-5 w-px shrink-0 bg-slate-200 lg:block" />
            <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 lg:inline-flex">
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  connectionStatus === "connected"
                    ? "animate-pulse bg-emerald-500"
                    : connectionStatus === "offline"
                      ? "bg-[#C8102E]"
                      : "animate-pulse bg-amber-400"
                )}
              />
              <span>
                {connectionStatus === "connected" ? "En vivo" : "Conectando"}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-display font-bold tabular-nums text-slate-900">
                {playersList.length}
              </span>
              <span className="hidden text-slate-500 xl:inline">
                {playersList.length === 1 ? "conectado" : "conectados"}
              </span>
            </div>
          </div>

          {/* Center: Clean Segmented Control for Active Live Module (zero scrollbar, zero clipping) */}
          {meta && (
            <nav
              aria-label="Dinámica activa"
              className="flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-xl bg-slate-100/90 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {(
                [
                  { id: "LOTERIA", label: "Lotería", icon: PlayCircle },
                  { id: "TRIVIA", label: "Trivia", icon: HelpCircle },
                  { id: "GUESS_SONG", label: "Adivina la Canción", icon: Music },
                  { id: "RAFFLE", label: "Rifa", icon: Gift },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isActive = meta.activeModule === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleSelectActiveModule(id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-display text-xs font-semibold transition",
                      isActive
                        ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        isActive ? "text-[#1D4ED8]" : "text-slate-400"
                      )}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: Compact Aligned Studio Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {meta && (
              <>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleToggleProjectorFocusMode}
                  aria-pressed={meta.projectorFocusMode}
                  title="Expandir escenario en Proyector"
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50",
                    meta.projectorFocusMode
                      ? "border-blue-200/90 bg-blue-50/60 text-slate-900 hover:bg-blue-50"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  {meta.projectorFocusMode ? (
                    <PanelRightClose className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  )}
                  <span className="hidden sm:inline">Escenario</span>
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none",
                      meta.projectorFocusMode
                        ? "bg-[#1D4ED8] text-white"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {meta.projectorFocusMode ? "ON" : "OFF"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleToggleProjectorQrExpanded}
                  aria-pressed={meta.projectorQrExpanded}
                  title={
                    meta.projectorQrExpanded
                      ? "Compactar QR gigante en Proyector"
                      : "Mostrar QR gigante en Proyector"
                  }
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50",
                    meta.projectorQrExpanded
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/80"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <QrCode
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      meta.projectorQrExpanded
                        ? "text-emerald-700"
                        : "text-[#0B2A5B]"
                    )}
                  />
                  <span className="hidden sm:inline">QR</span>
                  {meta.projectorQrExpanded ? (
                    <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none text-white">
                      ON
                    </span>
                  ) : (
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none text-slate-500">
                      OFF
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleOpenProjector}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0B2A5B] px-3.5 py-1.5 font-display text-xs font-semibold text-white shadow-xs transition hover:bg-[#092147]"
                >
                  <span>Proyector</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
                </button>
              </>
            )}

            {/* Studio Menu Dropdown */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                aria-expanded={isMenuOpen}
                aria-label="Menú de configuración"
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl border bg-white text-slate-600 transition hover:border-slate-300 hover:text-slate-900",
                  isMenuOpen
                    ? "border-[#1D4ED8] text-[#1D4ED8]"
                    : "border-slate-200"
                )}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              <AnimatePresence>
                {isMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
                  >
                    <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Audio y Proyección
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        setVoiceEnabled((prev) => {
                          const next = !prev;
                          if (!next) stopSpeech();
                          return next;
                        });
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <span className="inline-flex items-center gap-2">
                        {voiceEnabled ? (
                          <Mic className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        Voz del locutor
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-bold",
                          voiceEnabled
                            ? "bg-blue-50 text-[#1D4ED8]"
                            : "bg-slate-100 text-slate-500"
                        )}
                      >
                        {voiceEnabled ? "ON" : "OFF"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoundEnabled((prev) => !prev)}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <span className="inline-flex items-center gap-2">
                        {soundEnabled ? (
                          <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        Efectos de sonido
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-bold",
                          soundEnabled
                            ? "bg-blue-50 text-[#1D4ED8]"
                            : "bg-slate-100 text-slate-500"
                        )}
                      >
                        {soundEnabled ? "ON" : "OFF"}
                      </span>
                    </button>

                    {meta && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleToggleProjectorFocusMode}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                        >
                          <span className="inline-flex items-center gap-2">
                            {meta.projectorFocusMode ? (
                              <PanelRightClose className="h-3.5 w-3.5 text-[#1D4ED8]" />
                            ) : (
                              <PanelRightOpen className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            Proyector: Escenario Expandido
                          </span>
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 text-[10px] font-bold",
                              meta.projectorFocusMode
                                ? "bg-blue-50 text-[#1D4ED8]"
                                : "bg-slate-100 text-slate-500"
                            )}
                          >
                            {meta.projectorFocusMode ? "ON" : "OFF"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setIsQrModalOpen(true);
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <span className="inline-flex items-center gap-2">
                            <QrCode className="h-3.5 w-3.5 text-[#0B2A5B]" />
                            Enlace y QR de acceso
                          </span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            Ver
                          </span>
                        </button>
                      </>
                    )}

                    {meta && (
                      <>
                        <div className="my-1.5 h-px bg-slate-100" />
                        <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                          Sala y Lotería
                        </p>

                        {/* Edit Round Number Inline */}
                        {isEditingRound ? (
                          <form
                            onSubmit={handleSaveRoundNumber}
                            className="flex items-center gap-1.5 rounded-xl bg-[#F8FAFC] px-2.5 py-2"
                          >
                            <span className="text-xs font-semibold text-slate-600">
                              Ronda
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={draftRoundNumber}
                              onChange={(e) =>
                                setDraftRoundNumber(e.target.value)
                              }
                              autoFocus
                              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs font-bold tabular-nums text-slate-900"
                            />
                            <button
                              type="submit"
                              disabled={actionBusy}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#022C70] text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsEditingRound(false)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftRoundNumber(String(meta.roundNumber));
                              setIsEditingRound(true);
                            }}
                            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Pencil className="h-3.5 w-3.5 text-slate-400" />
                              Editar # de Ronda
                            </span>
                            <span className="font-mono text-[11px] font-bold tabular-nums text-[#022C70]">
                              Ronda {meta.roundNumber}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setIsMasterBoardModalOpen(true);
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <span className="inline-flex items-center gap-2">
                            <LayoutGrid className="h-3.5 w-3.5 text-slate-400" />
                            Ver Tablero Maestro ({meta.calledCards.length}/
                            {meta.totalDeckCount})
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setIsCatalogModalOpen(true);
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <span className="inline-flex items-center gap-2">
                            <LayoutGrid className="h-3.5 w-3.5 text-slate-400" />
                            Catálogo de Piezas ({deck.length})
                          </span>
                        </button>

                        {/* Compact Room Code Switcher */}
                        <form
                          onSubmit={handleSwitchGameId}
                          className="mt-1 flex items-center gap-1.5 rounded-xl bg-[#F8FAFC] px-2.5 py-2"
                        >
                          <span className="text-[11px] font-semibold text-slate-500">
                            Sala:
                          </span>
                          <input
                            type="text"
                            value={draftGameId}
                            onChange={(e) => setDraftGameId(e.target.value)}
                            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                          />
                          {draftGameId.trim() !== gameId && (
                            <button
                              type="submit"
                              className="rounded-lg bg-[#022C70] px-2 py-1 text-[11px] font-bold text-white"
                            >
                              Ir
                            </button>
                          )}
                        </form>

                        <div className="my-1.5 h-px bg-slate-100" />

                        {confirmCleanupBots ? (
                          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/90 p-2.5">
                            <p className="text-[11px] font-bold leading-snug text-amber-950">
                              ¿Eliminar todos los jugadores que inicien con
                              &ldquo;Bot &rdquo; y sus puntajes/ganadores?
                            </p>
                            <p className="text-[10px] leading-snug text-amber-800">
                              No modifica tus preguntas de Trivia, canciones ni
                              jugadores reales.
                            </p>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={handleCleanupBotPlayers}
                                className="flex-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
                              >
                                {actionBusy ? "Limpiando..." : "Sí, limpiar"}
                              </button>
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => setConfirmCleanupBots(false)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => setConfirmCleanupBots(true)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-50 disabled:opacity-50"
                          >
                            <span className="truncate">
                              🧹 Eliminar jugadores de prueba (Bots)
                            </span>
                            {playersList.filter((p) =>
                              p.playerName.trim().toLowerCase().startsWith("bot ")
                            ).length > 0 && (
                              <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-amber-900">
                                {
                                  playersList.filter((p) =>
                                    p.playerName
                                      .trim()
                                      .toLowerCase()
                                      .startsWith("bot ")
                                  ).length
                                }
                              </span>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setConfirmCleanupBots(false);
                            setIsHardResetModalOpen(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#C8102E] transition hover:bg-red-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restablecer Evento a Ronda 1
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={handleLockPanel}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Bloquear consola (PIN)
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* B. Clean 2-Column Live Studio Canvas (70% Focus Stage / 30% Live Monitor) */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {(actionError || pollError) && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#C8102E]">
            <span>{actionError || pollError}</span>
            {actionError && (
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="rounded-lg p-1 hover:bg-red-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {actionSuccess && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
            <span>{actionSuccess}</span>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              className="rounded-lg p-1 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {loading && !gameState ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-slate-200/80 bg-white py-24 shadow-soft">
            <Loader2 className="h-7 w-7 animate-spin text-[#1D4ED8]" />
            <p className="text-sm text-slate-500">Conectando estudio...</p>
          </div>
        ) : !meta ? (
          <section className="mx-auto max-w-xl rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[#022C70]">
              <PlusCircle className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.02em] text-slate-900">
              Iniciar sala del evento
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Crea la sala{" "}
              <span className="font-mono font-semibold text-slate-800">
                {gameId}
              </span>{" "}
              para habilitar Lotería, Trivia, Timbre, Encuesta y Rifa.
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-center">
              <input
                type="text"
                value={draftGameId}
                onChange={(e) => setDraftGameId(e.target.value)}
                placeholder="tritech-2026"
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-center font-mono text-sm font-semibold text-slate-900 focus:border-[#1D4ED8] focus:outline-none sm:w-48"
              />
              <button
                type="button"
                onClick={() => setDraftGameId(generateShortGameCode())}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Generar código
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() =>
                  handleCreateOrActivateGame(
                    draftGameId.trim() || DEFAULT_GAME_ID,
                    "THREE_IN_A_ROW"
                  )
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#022C70] px-6 py-3 font-display text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear · Modo 3 en línea
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() =>
                  handleCreateOrActivateGame(
                    draftGameId.trim() || DEFAULT_GAME_ID,
                    "FULL_CARD"
                  )
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 font-display text-sm font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Crear · Cartón lleno
              </button>
            </div>
          </section>
        ) : (
          <>
            {meta.activeModule === "LOTERIA" && (
              <LoteriaAlertBanner
                pendingClaims={pendingClaims}
                calledCards={meta.calledCards}
                deck={deck}
                winMode={meta.winMode}
                historicalWinners={historicalWinners}
                onAuditClaim={(player) => setAuditedPlayerId(player.playerId)}
              />
            )}

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* LEFT 70% (8 cols): Active Dynamic Focus Stage */}
              <div className="lg:col-span-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={meta.activeModule}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    {meta.activeModule === "LOTERIA" ? (
                      <RouletteCaller
                        brand={initialAssets.brand}
                        deck={deck}
                        calledCards={meta.calledCards}
                        currentCardId={meta.currentCardId}
                        displayedCard={displayedCard}
                        isSpinning={isSpinning}
                        isDrawing={isDrawing}
                        roundNumber={meta.roundNumber}
                        winMode={meta.winMode}
                        actionBusy={actionBusy}
                        calledCount={meta.calledCards.length}
                        totalCount={meta.totalDeckCount}
                        remainingCount={meta.remainingCount}
                        winners={winnersList}
                        onChangeWinMode={handleChangeWinMode}
                        onSpin={handleSpin}
                        onRepeatAnnouncement={
                          displayedCard
                            ? () =>
                                speakCardAnnouncement(displayedCard.nombre, {
                                  enabled: true,
                                })
                            : undefined
                        }
                        onOpenReset={() => setIsResetModalOpen(true)}
                      />
                    ) : (
                      <PartyModulesAdminPanel
                        activeModule={meta.activeModule}
                        modules={meta.modules}
                        players={playersList}
                        busy={actionBusy}
                        onAdminAction={handleModuleAdminAction}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* RIGHT 30% (4 cols): Live Monitor with 2 Clean Tabs (Conectados / Ganadores) */}
              <div className="lg:col-span-4">
                <LiveSidebarMonitor
                  activeModule={meta.activeModule}
                  players={playersList}
                  roundWinners={winnersList}
                  historicalWinners={historicalWinners}
                  winMode={meta.winMode}
                  onInspectPlayer={(player) =>
                    setAuditedPlayerId(player.playerId)
                  }
                  onRemovePlayer={handleRemovePlayer}
                  onTogglePrizeEligibility={handleTogglePrizeEligibility}
                  onTogglePrizeDelivered={handleTogglePrizeDelivered}
                  onDeleteWinner={handleDeleteWinner}
                  onClearAllWinners={handleClearAllWinners}
                />
              </div>
            </div>

            {/* Modals */}
            <QrAccessModal
              isOpen={isQrModalOpen}
              onClose={() => setIsQrModalOpen(false)}
              playUrl={playUrl}
              gameId={gameId}
              onPlayUrlChange={setCustomPlayUrl}
              playerCount={playersList.length}
              qrVisibleInProjector={meta.qrVisible}
              onToggleProjectorQr={handleToggleProjectorQr}
              togglingProjectorQr={actionBusy}
            />

            <ResetGameModal
              isOpen={isResetModalOpen}
              onClose={() => setIsResetModalOpen(false)}
              onConfirmReset={handleReset}
              playerCount={playersList.length}
              drawnCount={meta.calledCards.length}
              deckSize={deck.length}
            />

            <HardResetEventModal
              isOpen={isHardResetModalOpen}
              onClose={() => setIsHardResetModalOpen(false)}
              onConfirmHardReset={handleHardResetEvent}
              playerCount={playersList.length}
              historicalWinnersCount={historicalWinners.length}
            />

            <AuditModal
              isOpen={Boolean(auditedPlayer)}
              onClose={() => setAuditedPlayerId(null)}
              player={auditedPlayer}
              calledCards={meta.calledCards}
              deck={deck}
              winMode={meta.winMode}
              winners={meta.winners}
              historicalWinners={historicalWinners}
              onResolveClaim={handleResolveClaim}
            />

            {/* Quick Modal for Master Board (24) when opened from top menu */}
            <AnimatePresence>
              {isMasterBoardModalOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsMasterBoardModalOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
                >
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.96, opacity: 0 }}
                    onClick={(e) => e.stopPropagation()}
                    className="max-h-[88dvh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-[#F8FAFC] p-4 shadow-2xl"
                  >
                    <div className="mb-3 flex items-center justify-between px-2">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Tablero Maestro ({meta.calledCards.length}/
                        {meta.totalDeckCount})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsMasterBoardModalOpen(false)}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <HistoryAndMasterBoard
                      deck={deck}
                      calledCards={meta.calledCards}
                      currentCardId={meta.currentCardId}
                    />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Quick Modal for Catalog Manager when opened from top menu */}
            <AnimatePresence>
              {isCatalogModalOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsCatalogModalOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
                >
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.96, opacity: 0 }}
                    onClick={(e) => e.stopPropagation()}
                    className="max-h-[88dvh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-[#F8FAFC] p-4 shadow-2xl"
                  >
                    <div className="mb-3 flex items-center justify-between px-2">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Catálogo de Piezas ({deck.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsCatalogModalOpen(false)}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <CatalogManager
                      deck={deck}
                      brand={initialAssets.brand}
                      onRescanAndSync={async (newDeck) => setDeck(newDeck)}
                    />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </main>
    </div>
  );
}
