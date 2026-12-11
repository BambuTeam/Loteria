"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Gift,
  Grid3X3,
  HelpCircle,
  Loader2,
  Maximize,
  Minimize,
  Minus,
  Music,
  PanelRightClose,
  PanelRightOpen,
  QrCode,
  Shuffle,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { CardVisual } from "@/components/CardVisual";
import { ProjectorPartyStage } from "@/components/projector/ProjectorPartyStage";
import { useGamePolling } from "@/hooks/useRoomState";
import { fireWinnerConfetti } from "@/lib/confetti";
import { buildCardMap, formatWinModeLabel } from "@/lib/gameLogic";
import { TEAM_THEMES } from "@/lib/partyDefaults";
import {
  playCardReveal,
  playRouletteTick,
  playWinnerFanfare,
} from "@/lib/sound";
import { speakCardAnnouncement, stopSpeech } from "@/lib/speech";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type {
  AssetsCatalogPayload,
  GameStateResponse,
  ReactionItem,
  WinnerEntry,
} from "@/types/game";

interface FloatingReaction {
  id: string;
  emoji: string;
  playerName: string;
  side: "left" | "right";
  edgeOffsetPx: number;
  driftPx: number;
}

const DEFAULT_PROJECTOR_GAME_ID = "tritech-2026";
const QR_STORAGE_PREFIX = "tritech_projector_qr_visible_v1_";
const SIDEBAR_COLLAPSED_STORAGE_KEY = "proyector_sidebar_collapsed";

// Natural deceleration schedule (~1.4s total): 75ms -> 110ms -> 190ms
const ROULETTE_TICK_DELAYS_MS = [
  0, 75, 155, 245, 345, 455, 580, 720, 880, 1060, 1250,
];
const ROULETTE_REVEAL_MS = 1420;

function sanitizeGameParam(raw: string | null): string | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  return clean || null;
}

interface ProjectorScreenProps {
  initialAssets: AssetsCatalogPayload;
}

export function ProjectorScreen({ initialAssets }: ProjectorScreenProps) {
  const searchParams = useSearchParams();
  const requestedGameId = sanitizeGameParam(
    searchParams.get("game") ??
      searchParams.get("mesa") ??
      searchParams.get("gameId")
  );
  const activeGameId = requestedGameId || DEFAULT_PROJECTOR_GAME_ID;

  const [originUrl, setOriginUrl] = useState(
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") || ""
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [localQrFallback, setLocalQrFallback] = useState(true);
  const [optimisticQr, setOptimisticQr] = useState<boolean | null>(null);
  const [qrSaving, setQrSaving] = useState(false);
  const [localSidebarCollapsed, setLocalSidebarCollapsed] = useState(true);
  const [optimisticSidebarCollapsed, setOptimisticSidebarCollapsed] = useState<
    boolean | null
  >(null);
  const [focusModeSaving, setFocusModeSaving] = useState(false);
  const [optimisticQrExpanded, setOptimisticQrExpanded] = useState<
    boolean | null
  >(null);
  const [qrExpandedSaving, setQrExpandedSaving] = useState(false);
  const [activeCelebration, setActiveCelebration] = useState<WinnerEntry | null>(
    null
  );

  // Roulette / shuffle animation state
  const [isShuffling, setIsShuffling] = useState(false);
  const [shuffleCardId, setShuffleCardId] = useState<string | null>(null);
  const [shuffleStep, setShuffleStep] = useState(0);
  const [revealedCardId, setRevealedCardId] = useState<string | null>(null);
  const [revealedTurn, setRevealedTurn] = useState(0);
  const [floatingReactions, setFloatingReactions] = useState<
    FloatingReaction[]
  >([]);

  const hideControlsTimerRef = useRef<number | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const shuffleTimersRef = useRef<number[]>([]);
  const reactionCleanupTimersRef = useRef<number[]>([]);
  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const seededReactionsRef = useRef(false);
  const reactionSideToggleRef = useRef(0);
  const prevCalledLengthRef = useRef<number>(0);
  const prevRoundIdRef = useRef<string | null>(null);
  const seenWinnerKeysRef = useRef<Set<string>>(new Set());
  const hasSeededInitialStateRef = useRef(false);
  const voiceEnabledRef = useRef(voiceEnabled);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  const { data: gameState, loading, replaceData } = useGamePolling({
    gameId: activeGameId,
    intervalMs: 1500,
    enabled: Boolean(activeGameId),
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
      try {
        const stored = window.localStorage.getItem(
          `${QR_STORAGE_PREFIX}${activeGameId}`
        );
        if (stored === "false") setLocalQrFallback(false);
        else if (stored === "true") setLocalQrFallback(true);

        const storedCollapsed = window.localStorage.getItem(
          SIDEBAR_COLLAPSED_STORAGE_KEY
        );
        if (storedCollapsed === "false") setLocalSidebarCollapsed(false);
        else if (storedCollapsed === "true") setLocalSidebarCollapsed(true);
      } catch {
        // Ignore storage errors
      }
    }
  }, [activeGameId]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    const revealControls = () => {
      setControlsVisible(true);
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    };

    revealControls();
    window.addEventListener("mousemove", revealControls);
    window.addEventListener("touchstart", revealControls);
    return () => {
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
      window.removeEventListener("mousemove", revealControls);
      window.removeEventListener("touchstart", revealControls);
    };
  }, []);

  useEffect(() => {
    return () => {
      shuffleTimersRef.current.forEach((id) => window.clearTimeout(id));
      reactionCleanupTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (celebrationTimerRef.current) {
        window.clearTimeout(celebrationTimerRef.current);
      }
      stopSpeech();
    };
  }, []);

  const cardMap = useMemo(
    () => buildCardMap(initialAssets.elementos),
    [initialAssets.elementos]
  );

  const meta = gameState?.exists ? gameState.metadata : null;
  const players = useMemo(() => gameState?.players ?? [], [gameState]);
  const incomingReactions = useMemo<ReactionItem[]>(
    () => gameState?.reactions ?? [],
    [gameState]
  );
  const playersCount = players.length;

  // Launch floating emoji bubbles when fresh reactions arrive in polling
  useEffect(() => {
    if (!gameState?.exists) return;

    if (!seededReactionsRef.current) {
      seededReactionsRef.current = true;
      for (const r of incomingReactions) {
        seenReactionIdsRef.current.add(r.id);
      }
      return;
    }

    const fresh: FloatingReaction[] = [];
    for (const r of incomingReactions) {
      if (seenReactionIdsRef.current.has(r.id)) continue;
      seenReactionIdsRef.current.add(r.id);
      const side: "left" | "right" =
        reactionSideToggleRef.current % 2 === 0 ? "right" : "left";
      reactionSideToggleRef.current += 1;
      fresh.push({
        id: r.id,
        emoji: r.emoji,
        playerName: r.playerName,
        side,
        edgeOffsetPx: 18 + Math.floor(Math.random() * 44),
        driftPx: (Math.random() > 0.5 ? 1 : -1) * (10 + Math.floor(Math.random() * 14)),
      });
    }

    if (fresh.length === 0) return;

    setFloatingReactions((prev) => [...prev, ...fresh].slice(-20));

    fresh.forEach((bubble) => {
      const timerId = window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => item.id !== bubble.id));
      }, 3400);
      reactionCleanupTimersRef.current.push(timerId);
    });
  }, [gameState?.exists, incomingReactions]);

  // Ordered most-recently-joined first so newcomers immediately see their name on screen
  const activePlayersNewestFirst = useMemo(
    () => [...players].sort((a, b) => (b.joinedAt ?? 0) - (a.joinedAt ?? 0)),
    [players]
  );

  // Sync localStorage backup strictly from authoritative DynamoDB `meta.qrVisible`
  useEffect(() => {
    if (!meta) return;
    const serverVal = meta.qrVisible !== false;
    setLocalQrFallback(serverVal);
    if (optimisticQr !== null && serverVal === optimisticQr) {
      setOptimisticQr(null);
    }
    try {
      window.localStorage.setItem(
        `${QR_STORAGE_PREFIX}${activeGameId}`,
        String(serverVal)
      );
    } catch {
      // Ignore
    }
  }, [meta, activeGameId, optimisticQr]);

  // Sync localStorage backup strictly from authoritative DynamoDB `meta.projectorFocusMode`
  useEffect(() => {
    if (!meta) return;
    const serverFocus = meta.projectorFocusMode !== false;
    setLocalSidebarCollapsed(serverFocus);
    if (
      optimisticSidebarCollapsed !== null &&
      serverFocus === optimisticSidebarCollapsed
    ) {
      setOptimisticSidebarCollapsed(null);
    }
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        String(serverFocus)
      );
    } catch {
      // Ignore
    }
  }, [meta, optimisticSidebarCollapsed]);

  const isSidebarCollapsed =
    optimisticSidebarCollapsed !== null
      ? optimisticSidebarCollapsed
      : meta
        ? meta.projectorFocusMode !== false
        : localSidebarCollapsed;

  const handleToggleSidebar = useCallback(async () => {
    if (focusModeSaving) return;
    const nextCollapsed = !isSidebarCollapsed;
    setOptimisticSidebarCollapsed(nextCollapsed);
    setLocalSidebarCollapsed(nextCollapsed);
    setControlsVisible(true);
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
    }
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2800);

    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        String(nextCollapsed)
      );
    } catch {
      // Ignore
    }

    setFocusModeSaving(true);
    try {
      const res = await fetch("/api/game/projector-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: activeGameId,
          projectorFocusMode: nextCollapsed,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          state?: GameStateResponse;
        };
        if (json.state) {
          replaceData(json.state);
        }
      }
    } catch {
      // Local optimistic + localStorage keeps UI responsive until next sync
    } finally {
      setFocusModeSaving(false);
    }
  }, [focusModeSaving, isSidebarCollapsed, activeGameId, replaceData]);

  // Sync optimistic giant QR modal state from authoritative DynamoDB `meta.projectorQrExpanded`
  useEffect(() => {
    if (!meta) return;
    const serverExpanded = Boolean(meta.projectorQrExpanded);
    if (
      optimisticQrExpanded !== null &&
      serverExpanded === optimisticQrExpanded
    ) {
      setOptimisticQrExpanded(null);
    }
  }, [meta, optimisticQrExpanded]);

  const isQrExpanded =
    optimisticQrExpanded !== null
      ? optimisticQrExpanded
      : Boolean(meta?.projectorQrExpanded);

  const handleToggleQrExpanded = useCallback(
    async (forceValue?: boolean) => {
      if (qrExpandedSaving) return;
      const nextExpanded =
        typeof forceValue === "boolean" ? forceValue : !isQrExpanded;
      setOptimisticQrExpanded(nextExpanded);
      setControlsVisible(true);
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);

      setQrExpandedSaving(true);
      try {
        const res = await fetch("/api/game/projector-mode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: activeGameId,
            projectorQrExpanded: nextExpanded,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            state?: GameStateResponse;
          };
          if (json.state) {
            replaceData(json.state);
          }
        }
      } catch {
        // Optimistic state keeps modal responsive until next poll
      } finally {
        setQrExpandedSaving(false);
      }
    },
    [qrExpandedSaving, isQrExpanded, activeGameId, replaceData]
  );

  // Keyboard shortcuts: `Q` toggles Giant QR overlay; `P` or `Escape` toggles Expanded Stage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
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

      if (e.key === "q" || e.key === "Q") {
        e.preventDefault();
        void handleToggleQrExpanded();
        return;
      }

      if (e.key === "Escape") {
        if (isQrExpanded) {
          e.preventDefault();
          void handleToggleQrExpanded(false);
          return;
        }
        if (activeCelebration) {
          setActiveCelebration(null);
          return;
        }
        e.preventDefault();
        void handleToggleSidebar();
        return;
      }

      if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        void handleToggleSidebar();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCelebration, isQrExpanded, handleToggleSidebar, handleToggleQrExpanded]);

  // Authoritative QR visibility: strictly locked to DynamoDB (never auto-reopens on polls!)
  const isQrVisible =
    optimisticQr !== null
      ? optimisticQr
      : meta
        ? meta.qrVisible !== false
        : localQrFallback;

  const handleToggleQr = async () => {
    if (qrSaving) return;
    const nextValue = !isQrVisible;
    setOptimisticQr(nextValue);
    setLocalQrFallback(nextValue);
    try {
      window.localStorage.setItem(
        `${QR_STORAGE_PREFIX}${activeGameId}`,
        String(nextValue)
      );
    } catch {
      // Ignore
    }

    setQrSaving(true);
    try {
      const res = await fetch("/api/game/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: activeGameId,
          qrVisible: nextValue,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          state?: GameStateResponse;
        };
        if (json.state) {
          replaceData(json.state);
        }
      }
    } catch {
      // Optimistic + localStorage already keep UI locked until retry
    } finally {
      setQrSaving(false);
    }
  };

  // Detect new cards drawn via polling -> trigger 1.4s roulette shuffle
  // NOTE: Never alters `qrVisible`; QR lock is 100% persistent in DynamoDB.
  useEffect(() => {
    if (!meta) return;

    const currentLen = meta.calledCards.length;
    const roundId = meta.activeRoundId;
    const latestCardId = meta.currentCardId;

    if (!hasSeededInitialStateRef.current) {
      hasSeededInitialStateRef.current = true;
      prevCalledLengthRef.current = currentLen;
      prevRoundIdRef.current = roundId;
      setRevealedCardId(latestCardId);
      setRevealedTurn(currentLen);
      for (const w of Object.values(meta.winners)) {
        seenWinnerKeysRef.current.add(
          `${meta.activeRoundId}_${w.place}_${w.confirmedAt}`
        );
      }
      return;
    }

    if (roundId !== prevRoundIdRef.current || currentLen === 0) {
      shuffleTimersRef.current.forEach((id) => window.clearTimeout(id));
      shuffleTimersRef.current = [];
      prevRoundIdRef.current = roundId;
      prevCalledLengthRef.current = currentLen;
      setIsShuffling(false);
      setShuffleCardId(null);
      setRevealedCardId(currentLen > 0 ? latestCardId : null);
      setRevealedTurn(currentLen);
      setActiveCelebration(null);
      return;
    }

    if (currentLen > prevCalledLengthRef.current && latestCardId) {
      prevCalledLengthRef.current = currentLen;
      prevRoundIdRef.current = roundId;
      setActiveCelebration(null);

      shuffleTimersRef.current.forEach((id) => window.clearTimeout(id));
      shuffleTimersRef.current = [];

      const allIds = initialAssets.elementos.map((c) => c.id);
      const decoyPool = allIds.filter((id) => id !== latestCardId);
      const pool = decoyPool.length > 0 ? decoyPool : allIds;

      const firstCandidate = pool[Math.floor(Math.random() * pool.length)];
      let lastPicked = firstCandidate;
      setShuffleCardId(firstCandidate);
      setShuffleStep((s) => s + 1);
      setIsShuffling(true);
      if (voiceEnabledRef.current) {
        playRouletteTick(true);
      }

      ROULETTE_TICK_DELAYS_MS.slice(1).forEach((delay) => {
        const timerId = window.setTimeout(() => {
          let candidate = pool[Math.floor(Math.random() * pool.length)];
          if (pool.length > 1 && candidate === lastPicked) {
            candidate = pool[(pool.indexOf(candidate) + 1) % pool.length];
          }
          lastPicked = candidate;
          setShuffleCardId(candidate);
          setShuffleStep((s) => s + 1);
          if (voiceEnabledRef.current) {
            playRouletteTick(true);
          }
        }, delay);
        shuffleTimersRef.current.push(timerId);
      });

      const revealTimer = window.setTimeout(() => {
        setIsShuffling(false);
        setShuffleCardId(null);
        setRevealedCardId(latestCardId);
        setRevealedTurn(currentLen);

        const targetCard = cardMap.get(latestCardId);
        if (targetCard && voiceEnabledRef.current) {
          playCardReveal(true);
          speakCardAnnouncement(targetCard.nombre, { enabled: true });
        }
      }, ROULETTE_REVEAL_MS);
      shuffleTimersRef.current.push(revealTimer);
    }
  }, [meta, initialAssets.elementos, cardMap]);

  useEffect(() => {
    if (!meta || !hasSeededInitialStateRef.current) return;

    const sortedWinners = Object.values(meta.winners).sort(
      (a, b) => b.confirmedAt - a.confirmedAt
    );

    for (const winner of sortedWinners) {
      const key = `${meta.activeRoundId}_${winner.place}_${winner.confirmedAt}`;
      if (!seenWinnerKeysRef.current.has(key)) {
        seenWinnerKeysRef.current.add(key);
        setActiveCelebration(winner);
        fireWinnerConfetti("projector");
        if (voiceEnabledRef.current) {
          playWinnerFanfare(true);
          speakCardAnnouncement(
            `Tenemos Lotería. ${formatPlaceLabel(winner.place)} para ${winner.playerName}`,
            { enabled: true }
          );
        }
        if (celebrationTimerRef.current) {
          window.clearTimeout(celebrationTimerRef.current);
        }
        celebrationTimerRef.current = window.setTimeout(() => {
          setActiveCelebration(null);
        }, 14000);
        break;
      }
    }
  }, [meta]);

  const shuffleCard = useMemo(() => {
    if (!shuffleCardId) return null;
    return cardMap.get(shuffleCardId) ?? null;
  }, [shuffleCardId, cardMap]);

  const displayedCard = useMemo(() => {
    if (!revealedCardId) return null;
    return cardMap.get(revealedCardId) ?? null;
  }, [revealedCardId, cardMap]);

  const visibleHistoryCards = useMemo(() => {
    if (!meta) return [];
    const limit = isShuffling
      ? Math.max(0, meta.calledCards.length - 1)
      : meta.calledCards.length;
    return meta.calledCards
      .slice(0, limit)
      .map((cardId, idx) => ({
        cardId,
        turn: idx + 1,
        card: cardMap.get(cardId),
      }))
      .reverse();
  }, [meta, isShuffling, cardMap]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  const joinUrl = useMemo(() => {
    const base =
      originUrl ||
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
      "https://loteria-tritech.vercel.app";
    return `${base}/?game=${encodeURIComponent(activeGameId)}`;
  }, [originUrl, activeGameId]);

  const shortJoinUrl = useMemo(
    () => joinUrl.replace(/^https?:\/\//i, ""),
    [joinUrl]
  );

  if (loading && !gameState) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D4ED8]" />
        <p className="text-sm font-medium text-slate-500">
          Conectando pantalla...
        </p>
      </main>
    );
  }

  if (!meta) {
    return (
      <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#F8FAFC]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="flex items-center gap-5 rounded-3xl border border-slate-200/90 bg-white px-8 py-5 shadow-soft">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-11 w-auto object-contain"
            />
            <div className="h-9 w-px bg-slate-200" />
            <Image
              src={initialAssets.brand.anniversarySeal}
              alt="50+ años"
              width={48}
              height={48}
              className="h-11 w-11 object-contain"
            />
          </div>

          <div className="mt-8 flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.christmasTitle}
              alt="Convivio Navideño"
              draggable={false}
              className="h-24 w-auto object-contain sm:h-32"
            />
          </div>

          <h1 className="mt-5 font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">
            Lotería Grupo Tritech
          </h1>
          <p className="mt-2 max-w-md text-base text-slate-500">
            En espera de iniciar la partida{" "}
            <span className="font-mono font-semibold text-slate-700">
              {activeGameId}
            </span>
            .
          </p>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-3 left-4 z-0 select-none opacity-95"
        >
          <Image
            src={initialAssets.brand.christmasDrumTree}
            alt=""
            width={220}
            height={220}
            sizes="112px"
            draggable={false}
            className="h-24 w-24 object-contain xl:h-28 xl:w-28"
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none fixed right-0 bottom-0 z-0 select-none opacity-90"
        >
          <Image
            src={initialAssets.brand.christmasCorner}
            alt=""
            width={240}
            height={240}
            sizes="128px"
            draggable={false}
            className="h-28 w-28 scale-x-[-1] object-contain xl:h-32 xl:w-32"
          />
        </div>
      </main>
    );
  }

  const activeModule = meta.activeModule ?? "LOTERIA";
  const isWaiting =
    activeModule === "LOTERIA" &&
    !isShuffling &&
    (meta.status === "WAITING" ||
      meta.calledCards.length === 0 ||
      !displayedCard);
  const headerCalledCount = isShuffling
    ? Math.max(0, meta.calledCards.length - 1)
    : meta.calledCards.length;
  const totalCount = meta.totalDeckCount;
  const winnersList = Object.values(meta.winners).sort(
    (a, b) => a.place - b.place
  );
  const modeLabel =
    meta.winMode === "THREE_IN_A_ROW" ? "MODO: 3 EN LÍNEA" : "MODO: CARTÓN LLENO";
  const headerModuleLabel =
    activeModule === "TRIVIA"
      ? "TRIVIA EN VIVO"
      : activeModule === "GUESS_SONG"
        ? "ADIVINA LA CANCIÓN"
        : activeModule === "RAFFLE"
          ? "RIFA EN VIVO"
          : modeLabel;

  const bottomShowsHistory =
    activeModule === "LOTERIA" && visibleHistoryCards.length > 0;

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#F8FAFC] lg:h-dvh lg:overflow-hidden select-none">
      <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

      {/* Clean Minimalist 16:9 Header — Strictly Tritech + 50+ years, Mode, Counter */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-2.5 lg:px-10">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <div className="flex items-center gap-3.5 sm:gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialAssets.brand.officialLogo}
              alt="Grupo Tritech"
              className="h-8 w-auto object-contain xl:h-10"
            />
            <div className="h-6 w-px bg-slate-200" />
            <Image
              src={initialAssets.brand.anniversarySeal}
              alt="50+ años"
              width={44}
              height={44}
              className="h-8 w-8 object-contain xl:h-10 xl:w-10"
            />
          </div>

          <div
            className={cn(
              "inline-flex items-center gap-2.5 rounded-xl px-5 py-1.5 text-white",
              activeModule === "RAFFLE"
                ? "bg-[#C8102E]"
                : activeModule === "LOTERIA" && meta.winMode === "THREE_IN_A_ROW"
                  ? "bg-[#1D4ED8]"
                  : "bg-[#022C70]"
            )}
          >
            {activeModule === "TRIVIA" ? (
              <HelpCircle className="h-4 w-4" />
            ) : activeModule === "GUESS_SONG" ? (
              <Music className="h-4 w-4" />
            ) : activeModule === "RAFFLE" ? (
              <Gift className="h-4 w-4" />
            ) : meta.winMode === "THREE_IN_A_ROW" ? (
              <Minus className="h-4 w-4 rotate-[-45deg] stroke-[3]" />
            ) : (
              <Grid3X3 className="h-4 w-4" />
            )}
            <span className="font-display text-base font-bold tracking-[-0.01em] xl:text-lg">
              {headerModuleLabel}
            </span>
            {activeModule === "LOTERIA" && (
              <span className="ml-1 rounded-md bg-white/15 px-2 py-0.5 font-display text-xs font-bold tabular-nums">
                Ronda {meta.roundNumber}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                {activeModule === "LOTERIA"
                  ? "Cartas"
                  : activeModule === "TRIVIA"
                    ? "Pregunta"
                    : activeModule === "GUESS_SONG"
                      ? "Canción"
                      : "Conectados"}
              </p>
              <p className="font-display text-xl font-bold tabular-nums tracking-[-0.02em] text-slate-900 xl:text-2xl">
                {activeModule === "LOTERIA" ? (
                  <>
                    {headerCalledCount}{" "}
                    <span className="font-semibold text-slate-400">
                      / {totalCount}
                    </span>
                  </>
                ) : activeModule === "TRIVIA" ? (
                  <>
                    {meta.modules.trivia.currentQuestionIndex + 1}{" "}
                    <span className="font-semibold text-slate-400">
                      / {meta.modules.trivia.questions.length}
                    </span>
                  </>
                ) : activeModule === "GUESS_SONG" ? (
                  <>
                    {meta.modules.guessSong.currentSongIndex + 1}{" "}
                    <span className="font-semibold text-slate-400">
                      / {meta.modules.guessSong.songs.length}
                    </span>
                  </>
                ) : (
                  playersCount
                )}
              </p>
            </div>
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </div>
        </div>
      </header>

      {/* Responsive 77" TV Stage — Full-width 1800px Expanded Mode OR Split View with Collapsible Right Sidebar */}
      <main className="mx-auto flex w-full max-w-[1800px] flex-1 flex-col gap-4 px-6 py-3 lg:h-[calc(100vh-80px)] lg:min-h-0 lg:flex-row lg:overflow-hidden lg:px-10">
        {/* MAIN STAGE: Occupies 100% width when sidebar is collapsed; zero top/bottom clipping */}
        <motion.section
          layout
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            "relative flex min-h-[460px] w-full min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-soft lg:h-full lg:min-h-0",
            isSidebarCollapsed
              ? "p-5 sm:p-6 xl:p-8"
              : "p-4 sm:p-5 xl:p-6"
          )}
        >
          {/* Discreet bottom-left corporate Christmas drum tree */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-4 z-0 select-none opacity-95"
          >
            <Image
              src={initialAssets.brand.christmasDrumTree}
              alt=""
              width={220}
              height={220}
              sizes="112px"
              draggable={false}
              className="h-24 w-24 object-contain xl:h-28 xl:w-28"
            />
          </div>

          {/* Single discreet bottom-right pine corner (Adorno2) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -bottom-2 z-0 select-none opacity-90"
          >
            <Image
              src={initialAssets.brand.christmasCorner}
              alt=""
              width={240}
              height={240}
              sizes="128px"
              draggable={false}
              className="h-28 w-28 scale-x-[-1] object-contain xl:h-32 xl:w-32"
            />
          </div>

          {/* Floating Live Emoji Reactions — Left & Right lateral lanes, never blocking center card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
          >
            <AnimatePresence>
              {floatingReactions.map((r) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 0, x: 0, scale: 0.72 }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    y: -320,
                    x: [0, r.driftPx, -r.driftPx * 0.6, r.driftPx * 0.35],
                    scale: [0.75, 1.04, 1, 0.95],
                  }}
                  exit={{ opacity: 0 }}
                  transition={{
                    duration: 3.2,
                    times: [0, 0.14, 0.78, 1],
                    ease: "easeOut",
                  }}
                  style={
                    r.side === "left"
                      ? { bottom: 24, left: r.edgeOffsetPx }
                      : { bottom: 24, right: r.edgeOffsetPx }
                  }
                  className="absolute inline-flex max-w-[230px] items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-1.5 shadow-card backdrop-blur-sm"
                >
                  <span className="text-xl leading-none">{r.emoji}</span>
                  <span className="truncate font-sans text-xs font-semibold text-slate-800">
                    {r.playerName}
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {activeModule !== "LOTERIA" ? (
            <ProjectorPartyStage
              activeModule={activeModule}
              modules={meta.modules}
              players={players}
              brand={initialAssets.brand}
              soundEnabled={voiceEnabled}
              isExpanded={isSidebarCollapsed}
            />
          ) : (
            <div className="relative z-10 flex h-full w-full flex-col items-center justify-between gap-3">
              <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
              <AnimatePresence mode="wait">
                {isShuffling && shuffleCard ? (
              <motion.div
                key="roulette-stage"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="relative z-10 flex w-full max-w-5xl flex-col items-center text-center"
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-5 py-1.5 text-base font-bold text-[#1D4ED8] xl:text-lg">
                  <Shuffle className="h-5 w-5 animate-spin" />
                  Mezclando tómbola...
                </span>

                {/* Vertical Slot Roulette Frame — 77" TV Scale */}
                <div
                  className={cn(
                    "relative my-5 flex items-center justify-center overflow-hidden rounded-[2rem] border-2 border-[#D4AF37]/50 bg-[#F8FAFC] p-5 shadow-inner",
                    isSidebarCollapsed
                      ? "h-64 w-64 md:h-80 md:w-80 lg:h-[min(46vh,430px)] lg:w-[min(46vh,430px)]"
                      : "h-64 w-64 md:h-72 md:w-72 lg:h-[min(42vh,360px)] lg:w-[min(42vh,360px)]"
                  )}
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div
                      key={`slot-${shuffleStep}-${shuffleCard.id}`}
                      initial={{ y: 42, opacity: 0.25, scale: 0.9 }}
                      animate={{ y: 0, opacity: 1, scale: 1 }}
                      exit={{ y: -42, opacity: 0.15, scale: 0.9 }}
                      transition={{ duration: 0.09, ease: "easeOut" }}
                      className="flex h-full w-full items-center justify-center"
                    >
                      <Image
                        src={shuffleCard.imagen}
                        alt={shuffleCard.nombre}
                        width={460}
                        height={460}
                        sizes="(min-width: 1280px) 420px, 300px"
                        priority
                        draggable={false}
                        className="h-full w-full object-contain"
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>

                <p className="font-display text-3xl font-bold tracking-[-0.02em] text-slate-400 xl:text-4xl">
                  {shuffleCard.nombre}
                </p>
              </motion.div>
            ) : isWaiting || !displayedCard ? (
              <motion.div
                key="waiting-stage"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.28 }}
                className="relative z-10 flex max-w-5xl flex-col items-center text-center"
              >
                {/* Hero "Convivio Navideño" Art — ONLY in waiting state before Card #1 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={initialAssets.brand.christmasTitle}
                  alt="Convivio Navideño"
                  draggable={false}
                  className={cn(
                    "w-auto max-w-[92%] object-contain",
                    isSidebarCollapsed
                      ? "h-[min(28vh,220px)]"
                      : "h-[min(22vh,175px)]"
                  )}
                />

                <p className="mt-5 text-sm font-bold uppercase tracking-[0.16em] text-[#1D4ED8] tabular-nums xl:text-base">
                  Ronda {meta.roundNumber} · {formatWinModeLabel(meta.winMode)}
                </p>

                <h1
                  className={cn(
                    "mt-2 font-display font-extrabold tracking-[-0.03em] leading-[1.08] text-slate-900",
                    isSidebarCollapsed
                      ? "text-4xl sm:text-5xl xl:text-6xl 2xl:text-7xl"
                      : "text-3xl sm:text-4xl xl:text-5xl"
                  )}
                >
                  Escanea el QR para unirte
                </h1>
                <p className="mt-3 text-lg text-slate-500 sm:text-xl xl:text-2xl">
                  Recibe tu cartón 3×3 único en tu celular y prepárate para jugar.
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <div className="inline-flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-6 py-3">
                    <Users className="h-6 w-6 text-[#022C70]" />
                    <span className="font-display text-xl font-bold tabular-nums text-slate-900 xl:text-2xl">
                      {playersCount}{" "}
                      <span className="font-sans text-lg font-medium text-slate-600">
                        {playersCount === 1 ? "conectado" : "conectados"}
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleQrExpanded(true)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#022C70] px-6 py-3 font-display text-base font-bold text-white shadow-soft transition hover:bg-[#1D4ED8] xl:text-lg"
                  >
                    <QrCode className="h-5 w-5" />
                    Expandir QR (Q)
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`revealed-card-${displayedCard.id}-${revealedTurn}`}
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: [0.88, 1.04, 1] }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{
                  duration: 0.45,
                  times: [0, 0.62, 1],
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative z-10 flex w-full max-w-5xl flex-col items-center text-center"
              >
                <span className="rounded-xl bg-[#C8102E] px-5 py-1.5 font-display text-sm font-extrabold uppercase tracking-[0.14em] tabular-nums text-white shadow-soft sm:text-base xl:text-lg">
                  Carta #{revealedTurn}
                </span>

                <div
                  className={cn(
                    "my-4 flex items-center justify-center",
                    isSidebarCollapsed
                      ? "h-64 w-64 md:h-80 md:w-80 lg:h-[min(46vh,440px)] lg:w-[min(46vh,440px)]"
                      : "h-64 w-64 md:h-80 md:w-80 lg:h-[min(44vh,390px)] lg:w-[min(44vh,390px)]"
                  )}
                >
                  <Image
                    src={displayedCard.imagen}
                    alt={displayedCard.nombre}
                    width={520}
                    height={520}
                    sizes="(min-width: 1280px) 440px, 320px"
                    priority
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-sm"
                  />
                </div>

                <h1
                  className={cn(
                    "font-display font-extrabold tracking-[-0.03em] leading-[1.04] text-slate-900",
                    isSidebarCollapsed
                      ? "text-4xl sm:text-5xl xl:text-6xl 2xl:text-7xl"
                      : "text-4xl sm:text-5xl lg:text-6xl"
                  )}
                >
                  {displayedCard.nombre}
                </h1>
              </motion.div>
            )}
          </AnimatePresence>
              </div>

              {/* Expanded-Mode High-Visibility History Strip for 77" TV */}
              {isSidebarCollapsed && visibleHistoryCards.length > 0 && (
                <div className="relative z-10 w-full shrink-0 rounded-2xl border border-slate-200/90 bg-[#F8FAFC]/95 px-4 py-2.5 shadow-2xs">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Últimas cartas cantadas
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-slate-600">
                      {visibleHistoryCards.length} / {totalCount}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 xl:grid-cols-8">
                    {visibleHistoryCards.slice(0, 8).map(({ cardId, turn, card }) => {
                      if (!card) return null;
                      const isLatest = !isShuffling && cardId === revealedCardId;
                      return (
                        <div
                          key={`strip-${cardId}-${turn}`}
                          className={cn(
                            "flex items-center gap-2 rounded-xl border px-2 py-1.5 transition",
                            isLatest
                              ? "border-[#C8102E] bg-red-50/70 ring-1 ring-[#C8102E]/25"
                              : "border-slate-200/80 bg-white"
                          )}
                        >
                          <CardVisual
                            card={card}
                            size="sm"
                            className="h-11 w-11 shrink-0 xl:h-12 xl:w-12"
                          />
                          <div className="min-w-0 flex-1 text-left">
                            <span
                              className={cn(
                                "block font-mono text-[11px] font-bold tabular-nums",
                                isLatest ? "text-[#C8102E]" : "text-slate-400"
                              )}
                            >
                              #{turn}
                            </span>
                            <p className="line-clamp-2 text-xs font-bold leading-tight text-slate-900">
                              {card.nombre}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {winnersList.length > 0 && (
                <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-2.5">
                  {winnersList.map((w) => (
                    <div
                      key={w.place}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-4 py-1.5 text-sm font-semibold text-slate-900 shadow-soft"
                    >
                      <Trophy className="h-4 w-4 text-[#022C70]" />
                      <span className="text-[#1D4ED8]">
                        {formatPlaceLabel(w.place)}
                      </span>
                      <span>{w.playerName}</span>
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {formatCardNumber(w.cartonNumber)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.section>

        {/* COLLAPSIBLE RIGHT SIDEBAR (w-80 xl:w-96) — Hidden cleanly in Expanded Stage Mode */}
        <AnimatePresence initial={false}>
          {!isSidebarCollapsed && (
            <motion.aside
              key="projector-right-sidebar"
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 28 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full shrink-0 flex-col gap-3.5 lg:h-full lg:min-h-0 lg:w-80 xl:w-96"
            >
              <motion.div
                layout
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  "shrink-0 overflow-hidden rounded-3xl border bg-white shadow-soft",
                  isQrVisible
                    ? "border-[#D4AF37]/45 px-5 pt-2.5 pb-4"
                    : "border-slate-200 px-4 py-3"
                )}
              >
                {/* Compact pine garland ONLY when QR is visible */}
                <AnimatePresence initial={false}>
                  {isQrVisible && (
                    <motion.div
                      key="qr-garland"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22 }}
                      className="pointer-events-none flex justify-center overflow-hidden select-none"
                    >
                      <Image
                        src={initialAssets.brand.christmasGarland}
                        alt=""
                        width={420}
                        height={236}
                        sizes="200px"
                        draggable={false}
                        className="mb-1 h-auto w-full max-w-[200px] object-contain"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Card Header: Never duplicates "Jugadores activos" when bottom card already shows it */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                      {isQrVisible
                        ? "Únete al juego"
                        : bottomShowsHistory
                          ? "Jugadores activos"
                          : "Acceso QR"}
                    </span>
                    {(isQrVisible || bottomShowsHistory) && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-display text-xs font-bold tabular-nums text-slate-700">
                        <Users className="h-3 w-3" />
                        {playersCount}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={qrExpandedSaving}
                      onClick={() => void handleToggleQrExpanded(true)}
                      title="Expandir código QR a tamaño gigante (Tecla Q)"
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] font-bold text-[#022C70] transition hover:bg-blue-100 disabled:opacity-50"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Expandir
                    </button>

                    <button
                      type="button"
                      disabled={qrSaving}
                      onClick={handleToggleQr}
                      aria-expanded={isQrVisible}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-white hover:text-slate-900 disabled:opacity-50"
                    >
                      {isQrVisible ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Ocultar QR
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Mostrar QR
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Body: QR when visible; compact active players ONLY when bottom card shows Loteria History */}
                <AnimatePresence mode="wait" initial={false}>
                  {isQrVisible ? (
                    <motion.div
                      key="qr-visible-body"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden text-center"
                    >
                      <div className="mx-auto mt-2.5 inline-flex rounded-2xl border border-slate-200 bg-white p-2">
                        <QRCodeSVG
                          value={joinUrl}
                          size={176}
                          level="M"
                          includeMargin={true}
                          fgColor="#022C70"
                          bgColor="#FFFFFF"
                          className="h-36 w-36 xl:h-40 xl:w-40"
                        />
                      </div>

                      <p className="mt-2 text-xs font-semibold text-slate-900 xl:text-sm">
                        Escanea para obtener tu cartón 3×3
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                        {joinUrl}
                      </p>
                    </motion.div>
                  ) : bottomShowsHistory ? (
                    <motion.div
                      key="active-players-body"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="mt-3"
                    >
                      {activePlayersNewestFirst.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-3 py-4 text-center text-xs text-slate-400">
                          Sin jugadores registrados en esta ronda
                        </div>
                      ) : (
                        <div className="flex max-h-[22vh] flex-wrap gap-1.5 overflow-y-auto pr-1">
                          {activePlayersNewestFirst.map((p) => (
                            <div
                              key={p.playerId}
                              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs"
                            >
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                              <span className="truncate font-semibold text-slate-800">
                                {p.playerName}
                              </span>
                              {p.department && p.department !== "General" && (
                                <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                  {p.department}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>

              {/* Bottom Card: Live Active Players OR Called Cards History (Lotería once started) */}
              <motion.div
                layout
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-[200px] flex-1 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-soft lg:min-h-0"
              >
                {!bottomShowsHistory ? (
                  <>
                    <div className="mb-3 flex shrink-0 items-center justify-between">
                      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        Jugadores activos
                      </h2>
                      <span className="font-display text-xs font-bold tabular-nums text-slate-600">
                        {activePlayersNewestFirst.length}
                      </span>
                    </div>

                    {activePlayersNewestFirst.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center text-xs text-slate-400">
                        Esperando a los participantes...
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-wrap content-start gap-2 overflow-y-auto pr-1">
                        {activePlayersNewestFirst.map((p) => (
                          <div
                            key={p.playerId}
                            className="inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-1.5 text-xs"
                          >
                            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                            {p.teamNumber && (
                              <span
                                className={cn(
                                  "shrink-0 rounded-md px-1.5 py-0.5 font-display text-[10px] font-bold text-white",
                                  TEAM_THEMES[p.teamNumber].solidBg
                                )}
                              >
                                Eq. #{p.teamNumber}
                              </span>
                            )}
                            <span className="truncate font-semibold text-slate-900">
                              {p.playerName}
                            </span>
                            {p.department && p.department !== "General" && (
                              <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                {p.department}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="mb-3 flex shrink-0 items-center justify-between">
                      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        Historial
                      </h2>
                      <span className="font-display text-xs font-bold tabular-nums text-slate-600">
                        {visibleHistoryCards.length}
                      </span>
                    </div>

                    {visibleHistoryCards.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center text-xs text-slate-400">
                        Sin cartas cantadas
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "grid flex-1 auto-rows-max grid-cols-2 overflow-y-auto pr-1",
                          isQrVisible ? "gap-2" : "gap-2.5"
                        )}
                      >
                        {visibleHistoryCards.map(({ cardId, turn, card }) => {
                          if (!card) return null;
                          const isLatest =
                            !isShuffling && cardId === revealedCardId;
                          return (
                            <div
                              key={`${cardId}-${turn}`}
                              className={cn(
                                "flex items-center gap-2.5 rounded-xl border transition-all",
                                isQrVisible ? "p-2" : "p-2.5",
                                isLatest
                                  ? "border-[#C8102E] bg-red-50/45"
                                  : "border-slate-200/80 bg-[#F8FAFC]"
                              )}
                            >
                              <CardVisual
                                card={card}
                                size={isQrVisible ? "xs" : "sm"}
                                className={cn(
                                  "shrink-0 transition-all",
                                  isQrVisible
                                    ? "h-9 w-9"
                                    : "h-12 w-12 xl:h-13 xl:w-13"
                                )}
                              />
                              <div className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    "font-mono font-semibold tabular-nums",
                                    isQrVisible ? "text-[10px]" : "text-[11px]",
                                    isLatest ? "text-[#C8102E]" : "text-slate-400"
                                  )}
                                >
                                  #{turn}
                                </span>
                                <p
                                  className={cn(
                                    "line-clamp-2 font-semibold leading-tight text-slate-800",
                                    isQrVisible ? "text-xs" : "text-xs xl:text-sm"
                                  )}
                                >
                                  {card.nombre}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            </motion.aside>
          )}
        </AnimatePresence>
      </main>

      {/* Auto-Hiding Corner Stage, QR, Voice & Fullscreen Controls */}
      <div
        className={cn(
          "fixed right-5 bottom-5 z-30 flex items-center gap-2 transition-opacity duration-300",
          controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <button
          type="button"
          disabled={qrExpandedSaving}
          onClick={() => void handleToggleQrExpanded()}
          title="Expandir o compactar QR gigante (Atajo: tecla Q)"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-card backdrop-blur-md transition disabled:opacity-60",
            isQrExpanded
              ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
              : "border-slate-200 bg-white/95 text-slate-800 hover:bg-white"
          )}
        >
          <QrCode className="h-3.5 w-3.5" />
          {isQrExpanded ? "Compactar QR (Q)" : "Expandir QR (Q)"}
        </button>

        <button
          type="button"
          disabled={focusModeSaving}
          onClick={() => void handleToggleSidebar()}
          title="Alternar paneles laterales (Atajo: tecla P o Esc)"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-card backdrop-blur-md transition disabled:opacity-60",
            isSidebarCollapsed
              ? "border-slate-200 bg-white/95 text-slate-800 hover:bg-white"
              : "border-[#022C70] bg-[#022C70] text-white hover:bg-[#1D4ED8]"
          )}
        >
          {isSidebarCollapsed ? (
            <>
              <PanelRightOpen className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Mostrar paneles
            </>
          ) : (
            <>
              <PanelRightClose className="h-3.5 w-3.5" />
              Expandir escenario
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => setVoiceEnabled((prev) => !prev)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-card backdrop-blur-md transition",
            voiceEnabled
              ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
              : "border-slate-200 bg-white/95 text-slate-700 hover:bg-white"
          )}
        >
          {voiceEnabled ? (
            <>
              <Volume2 className="h-3.5 w-3.5" />
              Voz
            </>
          ) : (
            <>
              <VolumeX className="h-3.5 w-3.5" />
              Voz
            </>
          )}
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-900 shadow-card backdrop-blur-md transition hover:bg-white"
        >
          {isFullscreen ? (
            <>
              <Minimize className="h-3.5 w-3.5" />
              Salir
            </>
          ) : (
            <>
              <Maximize className="h-3.5 w-3.5" />
              Pantalla completa
            </>
          )}
        </button>
      </div>

      {/* Giant Expandable QR Modal Overlay for 77" TV (Synchronized via DynamoDB + Shortcut `Q`) */}
      <AnimatePresence>
        {isQrExpanded && (
          <motion.div
            key="giant-qr-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => void handleToggleQrExpanded(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex w-full max-w-2xl flex-col items-center overflow-hidden rounded-[2.25rem] border border-slate-200/90 bg-white px-8 pt-6 pb-8 text-center shadow-2xl sm:px-12 sm:pt-7 sm:pb-10"
            >
              <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

              <div className="mt-1 flex w-full items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700">
                  <Users className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span className="tabular-nums">
                    {playersCount}{" "}
                    {playersCount === 1 ? "conectado" : "conectados"}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={qrExpandedSaving}
                  onClick={() => void handleToggleQrExpanded(false)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-4 py-1.5 font-display text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Compactar QR (Q)
                </button>
              </div>

              <h2 className="mt-4 font-display text-3xl font-black tracking-[-0.03em] text-slate-900 sm:text-4xl">
                📲 Escanea para unirte al juego
              </h2>

              <div className="mt-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xl">
                <QRCodeSVG
                  value={joinUrl}
                  size={440}
                  level="M"
                  includeMargin={false}
                  fgColor="#022C70"
                  bgColor="#FFFFFF"
                  className="h-[min(52vh,440px)] w-[min(52vh,440px)]"
                />
              </div>

              <p className="mt-5 max-w-full break-all rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-5 py-2.5 font-mono text-xl font-bold tracking-tight text-[#022C70] sm:text-2xl">
                {shortJoinUrl}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Corporate Festive Winner Overlay */}
      <AnimatePresence>
        {activeCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveCelebration(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#022C70]/75 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 14 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] border-2 border-[#D4AF37]/75 bg-white text-center shadow-2xl"
            >
              <div className="h-2.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

              <div className="relative z-10 px-10 py-11 sm:py-12">
                <div className="mb-4 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={initialAssets.brand.christmasTitle}
                    alt="Convivio Navideño"
                    draggable={false}
                    className="h-14 w-auto object-contain sm:h-16"
                  />
                </div>

                {/* Animated Christmas Bell (Campana) */}
                <motion.div
                  animate={{ rotate: [0, -12, 12, -8, 8, 0] }}
                  transition={{
                    duration: 1.3,
                    repeat: Infinity,
                    repeatDelay: 1.3,
                    ease: "easeInOut",
                  }}
                  style={{ transformOrigin: "top center" }}
                  className="mx-auto flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28"
                >
                  <Image
                    src={initialAssets.brand.christmasBell}
                    alt="Campana ganadora"
                    width={220}
                    height={220}
                    sizes="112px"
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-sm"
                  />
                </motion.div>

                <p className="mt-4 font-display text-xs font-bold uppercase tracking-[0.2em] text-[#C8102E] sm:text-sm">
                  ¡Tenemos Lotería!
                </p>

                <p className="mt-2 font-display text-xl font-bold tracking-[-0.01em] tabular-nums text-[#022C70]">
                  {formatPlaceLabel(activeCelebration.place)} ·{" "}
                  {formatWinModeLabel(activeCelebration.winMode)} · Ronda{" "}
                  {activeCelebration.roundNumber || meta.roundNumber}
                </p>

                <h2 className="mt-4 font-display text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-slate-900 sm:text-6xl">
                  {activeCelebration.playerName}
                </h2>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <span className="rounded-xl border border-[#D4AF37]/50 bg-amber-50/50 px-4 py-2 text-lg font-semibold text-slate-800">
                    {activeCelebration.department}
                  </span>
                  <span className="rounded-xl border border-[#D4AF37]/60 bg-[#C8102E] px-4 py-2 font-display text-lg font-bold tabular-nums text-white shadow-soft">
                    Cartón {formatCardNumber(activeCelebration.cartonNumber)}
                  </span>
                </div>
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 -left-2 z-0 select-none opacity-85"
              >
                <Image
                  src={initialAssets.brand.christmasCorner}
                  alt=""
                  width={220}
                  height={220}
                  sizes="112px"
                  draggable={false}
                  className="h-24 w-24 object-contain sm:h-28 sm:w-28"
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 z-0 select-none opacity-85"
              >
                <Image
                  src={initialAssets.brand.christmasCorner}
                  alt=""
                  width={220}
                  height={220}
                  sizes="112px"
                  draggable={false}
                  className="h-24 w-24 scale-x-[-1] object-contain sm:h-28 sm:w-28"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
