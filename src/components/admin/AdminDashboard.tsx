"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  BarChart3,
  Bell,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Grid3X3,
  HelpCircle,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Pencil,
  PlayCircle,
  PlusCircle,
  RotateCcw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { AuditModal } from "@/components/admin/AuditModal";
import { CatalogManager } from "@/components/admin/CatalogManager";
import { HardResetEventModal } from "@/components/admin/HardResetEventModal";
import { HistoryAndMasterBoard } from "@/components/admin/HistoryAndMasterBoard";
import { LoteriaAlertBanner } from "@/components/admin/LoteriaAlertBanner";
import { PartyModulesAdminPanel } from "@/components/admin/PartyModulesAdminPanel";
import { PlayersMonitor } from "@/components/admin/PlayersMonitor";
import { QrAccessCard, QrAccessModal } from "@/components/admin/QrAccessModal";
import { ResetGameModal, type ResetRoundMode } from "@/components/admin/ResetGameModal";
import { RouletteCaller } from "@/components/admin/RouletteCaller";
import { WinnersHistoryPanel } from "@/components/admin/WinnersHistoryPanel";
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

type AdminTab = "live" | "players" | "winners" | "assets";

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

  const [tab, setTab] = useState<AdminTab>("live");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isHardResetModalOpen, setIsHardResetModalOpen] = useState(false);
  const [isEditingRound, setIsEditingRound] = useState(false);
  const [draftRoundNumber, setDraftRoundNumber] = useState("1");
  const [customPlayUrl, setCustomPlayUrl] = useState<string | null>(null);
  const [originUrl, setOriginUrl] = useState(
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") || ""
  );
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isSpinning, setIsSpinning] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [spinPreviewCardId, setSpinPreviewCardId] = useState<string | null>(null);
  const spinTimersRef = useRef<number[]>([]);
  const isSpinningRef = useRef(false);

  const [auditedPlayerId, setAuditedPlayerId] = useState<string | null>(null);
  const seenPendingClaimKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
      try {
        const savedGameId = window.localStorage.getItem(ADMIN_GAME_ID_STORAGE_KEY);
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
      if (res.state) {
        replaceData(res.state);
      }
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
    if (!meta || isSpinningRef.current || meta.remainingCount === 0) {
      return;
    }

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
        const res = await callAdminApi({
          action: "DRAW_CARD",
          gameId,
        });
        if (res.state) {
          replaceData(res.state);
        }
        playCardReveal(soundEnabled);
        if (res.drawnCardId) {
          const drawnCard = cardMap.get(res.drawnCardId);
          if (drawnCard) {
            speakCardAnnouncement(drawnCard.nombre, {
              enabled: voiceEnabled,
            });
          }
        }
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : "Error al sacar la siguiente carta."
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
    const projectorUrl = `${base}/proyector?game=${encodeURIComponent(gameId)}`;
    window.open(projectorUrl, "_blank", "noopener,noreferrer");
  }, [gameId, originUrl]);

  useEffect(() => {
    if (!adminPin || !meta) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (tab !== "live" || meta.activeModule !== "LOTERIA") return;
      if (isQrModalOpen || isResetModalOpen || isHardResetModalOpen || auditedPlayerId) return;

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
    tab,
    isQrModalOpen,
    isResetModalOpen,
    isHardResetModalOpen,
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
      const res = await callAdminApi({
        action: "CLEAR_ALL_WINNERS",
        gameId,
      });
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
      if (auditedPlayerId === player.playerId) {
        setAuditedPlayerId(null);
      }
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
      setTab("live");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo cambiar de juego."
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

  const handleRescanAssets = async (newDeck: LoteriaCard[]) => {
    setDeck(newDeck);
  };

  const handleSwitchGameId = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftGameId.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    if (!clean) return;
    setCustomPlayUrl(null);
    setGameId(clean);
    setDraftGameId(clean);
    seenPendingClaimKeysRef.current.clear();
    try {
      window.localStorage.setItem(ADMIN_GAME_ID_STORAGE_KEY, clean);
    } catch {}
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
        <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />
        <div className="flex flex-1 items-center justify-center p-4">
          <form
            onSubmit={handleUnlock}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-card"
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
              Control de Partida
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Ingresa el PIN de acceso para operar el evento.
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
              <p className="mt-2 text-xs font-semibold text-[#D9232E]">{pinError}</p>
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
                "Entrar"
              )}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC] pb-14">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

      {/* Minimalist Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={initialAssets.brand.officialLogo}
                alt="Grupo Tritech"
                className="h-7 w-auto object-contain"
              />
              <div className="hidden h-5 w-px bg-slate-200 sm:block" />
              <Image
                src={initialAssets.brand.anniversarySeal}
                alt="50+ años"
                width={28}
                height={28}
                className="hidden h-7 w-7 object-contain sm:block"
              />
            </div>
            <div className="hidden xl:flex items-center gap-2">
              <ConnectionBadge
                status={connectionStatus}
                storageMode={gameState?.storageMode}
              />
            </div>
          </div>

          <nav className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab("live")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition",
                tab === "live"
                  ? "bg-white text-[#022C70] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              )}
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Tómbola
            </button>
            <button
              type="button"
              onClick={() => setTab("players")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition",
                tab === "players"
                  ? "bg-white text-[#022C70] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              )}
            >
              <Users className="h-3.5 w-3.5" />
              Jugadores
              <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-700">
                {playersList.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("winners")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition",
                tab === "winners"
                  ? "bg-white text-[#022C70] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              )}
            >
              <Trophy className="h-3.5 w-3.5" />
              Ganadores
              <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-700">
                {historicalWinners.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("assets")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition",
                tab === "assets"
                  ? "bg-white text-[#022C70] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Mazo ({deck.length})
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <div className="xl:hidden">
              <ConnectionBadge
                status={connectionStatus}
                storageMode={gameState?.storageMode}
                compact
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setVoiceEnabled((prev) => {
                  const next = !prev;
                  if (!next) stopSpeech();
                  return next;
                });
              }}
              title={voiceEnabled ? "Silenciar voz" : "Activar voz"}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition",
                voiceEnabled
                  ? "border-blue-200 bg-blue-50 text-[#1D4ED8]"
                  : "border-slate-200 bg-white text-slate-400 hover:text-slate-700"
              )}
            >
              {voiceEnabled ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MicOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">Voz</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              title={soundEnabled ? "Silenciar efectos" : "Activar efectos"}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {meta && (
              <>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleToggleProjectorQr}
                  title={
                    meta.qrVisible
                      ? "Ocultar QR en el Proyector (bloquea nuevos escaneos)"
                      : "Mostrar QR en el Proyector"
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50",
                    meta.qrVisible
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                  )}
                >
                  {meta.qrVisible ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">Ocultar QR en Proyector</span>
                      <span className="md:hidden">Ocultar QR</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">Mostrar QR en Proyector</span>
                      <span className="md:hidden">Mostrar QR</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleOpenProjector}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#022C70] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Abrir Pantalla Proyector</span>
                  <span className="sm:hidden">Proyector</span>
                  <ExternalLink className="h-3 w-3 opacity-75" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">QR</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleLockPanel}
              title="Bloquear consola"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        {(actionError || pollError) && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#D9232E]">
            {actionError || pollError}
          </div>
        )}

        {loading && !gameState ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white py-20 shadow-soft">
            <Loader2 className="h-7 w-7 animate-spin text-[#1D4ED8]" />
            <p className="text-sm text-slate-500">Cargando partida...</p>
          </div>
        ) : !meta ? (
          <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[#022C70]">
              <PlusCircle className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.02em] text-slate-900">
              Iniciar nueva partida
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Crea la partida <span className="font-mono font-semibold text-slate-800">{gameId}</span>{" "}
              para generar el QR del evento.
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
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#022C70] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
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
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Crear · Cartón lleno
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Live Multi-Game Module Selector Segmented Control */}
            <section className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-soft lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Juego en Vivo
                </span>
                <span className="hidden rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] sm:inline-flex">
                  Misma sesión · {playersList.length} conectados
                </span>
              </div>

              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-[#F8FAFC] p-1 text-xs font-semibold">
                {(
                  [
                    { id: "LOTERIA", label: "Lotería", icon: PlayCircle },
                    { id: "TRIVIA", label: "Trivia", icon: HelpCircle },
                    { id: "BUZZER", label: "Timbre", icon: Bell },
                    { id: "POLL", label: "Encuesta", icon: BarChart3 },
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
                        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-display font-bold transition",
                        isActive
                          ? "bg-[#022C70] text-white shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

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

            {/* Compact Rule Selector + Round & Game Switcher */}
            <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-soft md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-slate-500">
                  Regla de victoria
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleChangeWinMode("THREE_IN_A_ROW")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                      meta.winMode === "THREE_IN_A_ROW"
                        ? "bg-[#1D4ED8] text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Minus className="h-3.5 w-3.5 rotate-[-45deg] stroke-[2.5]" />
                    3 en línea
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleChangeWinMode("FULL_CARD")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                      meta.winMode === "FULL_CARD"
                        ? "bg-[#022C70] text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                    Cartón lleno
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isEditingRound ? (
                  <form
                    onSubmit={handleSaveRoundNumber}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#1D4ED8]/40 bg-blue-50/40 px-2 py-1"
                  >
                    <span className="text-[11px] font-semibold text-slate-600">
                      Ronda
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={draftRoundNumber}
                      onChange={(e) => setDraftRoundNumber(e.target.value)}
                      autoFocus
                      className="w-14 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-center font-mono text-xs font-bold tabular-nums text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy}
                      title="Guardar número de ronda"
                      className="flex h-6 w-6 items-center justify-center rounded-md bg-[#022C70] text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingRound(false)}
                      title="Cancelar"
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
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
                    title="Editar número de ronda manualmente"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-700 transition hover:border-[#1D4ED8] hover:text-[#022C70]"
                  >
                    Ronda {meta.roundNumber}
                    <Pencil className="h-3 w-3 text-slate-400" />
                  </button>
                )}

                <form onSubmit={handleSwitchGameId} className="flex items-center gap-1.5">
                  <input
                    id="admin-game-id"
                    type="text"
                    value={draftGameId}
                    onChange={(e) => setDraftGameId(e.target.value)}
                    className="w-28 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-800 focus:border-[#1D4ED8] focus:bg-white focus:outline-none sm:w-32"
                  />
                  {draftGameId.trim() !== gameId && (
                    <button
                      type="submit"
                      className="rounded-lg bg-[#022C70] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      Ir
                    </button>
                  )}
                </form>

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setIsHardResetModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/60 px-3 py-1.5 text-xs font-semibold text-[#C8102E] transition hover:border-red-300 hover:bg-red-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restablecer Evento (Ronda 1)
                </button>
              </div>
            </section>

            {tab === "live" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    {meta.activeModule === "LOTERIA" ? (
                      <RouletteCaller
                        brand={initialAssets.brand}
                        displayedCard={displayedCard}
                        isSpinning={isSpinning}
                        isDrawing={isDrawing}
                        roundNumber={meta.roundNumber}
                        calledCount={meta.calledCards.length}
                        totalCount={meta.totalDeckCount}
                        remainingCount={meta.remainingCount}
                        winners={winnersList}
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
                  </div>

                  <aside className="space-y-6 lg:col-span-4">
                    <QrAccessCard
                      playUrl={playUrl}
                      gameId={gameId}
                      onOpenModal={() => setIsQrModalOpen(true)}
                    />

                    <PlayersMonitor
                      players={playersList}
                      winners={winnersList}
                      winMode={meta.winMode}
                      compact
                      onViewAll={() => setTab("players")}
                      onInspectPlayer={(player) =>
                        setAuditedPlayerId(player.playerId)
                      }
                      onRemovePlayer={handleRemovePlayer}
                    />
                  </aside>
                </div>

                {meta.activeModule === "LOTERIA" && (
                  <HistoryAndMasterBoard
                    deck={deck}
                    calledCards={meta.calledCards}
                    currentCardId={meta.currentCardId}
                  />
                )}
              </div>
            )}

            {tab === "players" && (
              <PlayersMonitor
                players={playersList}
                winners={winnersList}
                winMode={meta.winMode}
                onInspectPlayer={(player) => setAuditedPlayerId(player.playerId)}
                onRemovePlayer={handleRemovePlayer}
              />
            )}

            {tab === "winners" && (
              <WinnersHistoryPanel
                winners={historicalWinners}
                onTogglePrizeDelivered={handleTogglePrizeDelivered}
                onDeleteWinner={handleDeleteWinner}
                onClearAllWinners={handleClearAllWinners}
              />
            )}

            {tab === "assets" && (
              <CatalogManager
                deck={deck}
                brand={initialAssets.brand}
                onRescanAndSync={handleRescanAssets}
              />
            )}

            <QrAccessModal
              isOpen={isQrModalOpen}
              onClose={() => setIsQrModalOpen(false)}
              playUrl={playUrl}
              gameId={gameId}
              onPlayUrlChange={setCustomPlayUrl}
              playerCount={playersList.length}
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
          </>
        )}
      </main>
    </div>
  );
}
