"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Loader2,
  Shuffle,
  Trophy,
  X,
} from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import { ConnectionBadge, type PollingStatus } from "@/components/ConnectionBadge";
import { fireWinnerConfetti } from "@/lib/confetti";
import {
  buildCardMap,
  evaluateLocalWinReadiness,
  formatWinModeLabel,
} from "@/lib/gameLogic";
import { playWinnerFanfare, triggerHaptic } from "@/lib/sound";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import {
  ALLOWED_REACTION_EMOJIS,
  type BrandAssets,
  type LoteriaCard,
  type PlayerItem,
  type ReactionEmoji,
  type StorageBackendMode,
  type StoredPlayerSession,
  type WinMode,
  type WinnerEntry,
} from "@/types/game";

interface PlayerBoardProps {
  brand: BrandAssets;
  session: StoredPlayerSession;
  deck: LoteriaCard[];
  winMode: WinMode;
  roundNumber: number;
  calledCards: string[];
  currentCardId: string | null;
  connectionStatus: PollingStatus;
  storageMode: StorageBackendMode;
  hasPendingSync: boolean;
  activePendingClaim: PlayerItem | null;
  latestRejectedClaim: PlayerItem | null;
  friendlyCompletionNotice?: string | null;
  winnerEntry: WinnerEntry | null;
  isSubmittingClaim: boolean;
  isShufflingNewRound?: boolean;
  shufflingRoundNumber?: number | null;
  error: string | null;
  onToggleMark: (cardId: string) => Promise<"marked" | "unmarked" | "blocked">;
  onCallLoteria: () => Promise<void>;
  onSendReaction: (emoji: ReactionEmoji) => Promise<boolean>;
  onDismissRejection: () => void;
  onDismissFriendlyCompletion?: () => void;
}

export function PlayerBoard({
  brand,
  session,
  deck,
  winMode,
  roundNumber,
  calledCards,
  currentCardId,
  connectionStatus,
  storageMode,
  hasPendingSync,
  activePendingClaim,
  latestRejectedClaim,
  friendlyCompletionNotice = null,
  winnerEntry,
  isSubmittingClaim,
  isShufflingNewRound = false,
  shufflingRoundNumber = null,
  error,
  onToggleMark,
  onCallLoteria,
  onSendReaction,
  onDismissRejection,
  onDismissFriendlyCompletion,
}: PlayerBoardProps) {
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [shakingCardId, setShakingCardId] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [notCalledNotice, setNotCalledNotice] = useState<string | null>(null);
  const [shufflePreviewGrid, setShufflePreviewGrid] = useState<LoteriaCard[] | null>(
    null
  );
  const [shuffleFrame, setShuffleFrame] = useState(0);
  const [reactionCooldownUntil, setReactionCooldownUntil] = useState<number>(0);
  const [cooldownSeq, setCooldownSeq] = useState(0);
  const [lastSentEmoji, setLastSentEmoji] = useState<ReactionEmoji | null>(null);

  const lastTapRef = useRef<Record<string, number>>({});
  const celebratedWinnerRef = useRef<string | null>(null);
  const prevReadyRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);

  const cardMap = useMemo(() => buildCardMap(deck), [deck]);
  const markedSet = useMemo(() => new Set(session.markedIds), [session.markedIds]);

  const readiness = useMemo(
    () => evaluateLocalWinReadiness(session.board, session.markedIds, winMode),
    [session.board, session.markedIds, winMode]
  );

  const currentCard = currentCardId ? cardMap.get(currentCardId) ?? null : null;
  const isReactionCoolingDown = reactionCooldownUntil > Date.now();

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    };
  }, []);

  // Visual 9-card shuffle effect during new round regeneration (~1.35s)
  useEffect(() => {
    if (!isShufflingNewRound || deck.length < 9) {
      setShufflePreviewGrid(null);
      return;
    }

    const pickNine = () => {
      const pool = [...deck];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return pool.slice(0, 9);
    };

    setShufflePreviewGrid(pickNine());
    setShuffleFrame((f) => f + 1);
    const interval = window.setInterval(() => {
      setShufflePreviewGrid(pickNine());
      setShuffleFrame((f) => f + 1);
    }, 125);

    return () => window.clearInterval(interval);
  }, [isShufflingNewRound, deck]);

  useEffect(() => {
    if (readiness.isReady && !prevReadyRef.current) {
      triggerHaptic([45, 55, 45, 55, 90]);
    }
    prevReadyRef.current = readiness.isReady;
  }, [readiness.isReady]);

  useEffect(() => {
    if (friendlyCompletionNotice) {
      fireWinnerConfetti("mobile");
      triggerHaptic([60, 40, 80]);
    }
  }, [friendlyCompletionNotice]);

  useEffect(() => {
    if (!winnerEntry) {
      celebratedWinnerRef.current = null;
      setShowWinnerModal(false);
      return;
    }
    const key = `${winnerEntry.place}-${winnerEntry.confirmedAt}`;
    if (celebratedWinnerRef.current !== key) {
      celebratedWinnerRef.current = key;
      setShowWinnerModal(true);
      fireWinnerConfetti("mobile");
      playWinnerFanfare(true);
      triggerHaptic([80, 60, 80, 60, 150]);
    }
  }, [winnerEntry]);

  const handleTileTap = async (cardId: string) => {
    if (isShufflingNewRound) return;
    const now = Date.now();
    const last = lastTapRef.current[cardId] ?? 0;
    if (now - last < 140) return;
    lastTapRef.current[cardId] = now;

    // Optimistic immediate tactile feedback when card is already in local calledCards or unmarking
    const isAlreadyMarked = markedSet.has(cardId);
    const alreadyInLocalCalled = calledCards.includes(cardId);
    if (isAlreadyMarked || alreadyInLocalCalled) {
      if (typeof navigator !== "undefined") navigator.vibrate?.(25);
    }

    const result = await onToggleMark(cardId);

    if (result === "blocked") {
      triggerHaptic([18, 28, 18]);
      setShakingCardId(cardId);
      setShakeSeq((s) => s + 1);
      setNotCalledNotice("Esta pieza aún no ha salido");

      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakingCardId(null);
      }, 360);

      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => {
        setNotCalledNotice(null);
      }, 1900);
      return;
    }

    if (!isAlreadyMarked && !alreadyInLocalCalled && result === "marked") {
      if (typeof navigator !== "undefined") navigator.vibrate?.(25);
    }
  };

  const handleReactionTap = async (emoji: ReactionEmoji) => {
    const now = Date.now();
    if (now < reactionCooldownUntil) return;

    if (typeof navigator !== "undefined") navigator.vibrate?.(15);
    setLastSentEmoji(emoji);
    setCooldownSeq((c) => c + 1);
    setReactionCooldownUntil(now + 3000);

    if (reactionTimerRef.current) {
      window.clearTimeout(reactionTimerRef.current);
    }
    reactionTimerRef.current = window.setTimeout(() => {
      setReactionCooldownUntil(0);
      setLastSentEmoji(null);
    }, 3000);

    await onSendReaction(emoji);
  };

  const handleLoteriaButtonPress = async () => {
    if (!readiness.isReady || activePendingClaim || isSubmittingClaim) return;
    triggerHaptic([50, 40, 50]);
    await onCallLoteria();
  };

  const winModeLabel =
    winMode === "THREE_IN_A_ROW" ? "Modo: 3 en línea" : "Modo: Cartón lleno";
  const contextualGuideText =
    calledCards.length === 0
      ? "Mira la pantalla principal · El animador iniciará pronto"
      : `Regla activa: ${winMode === "THREE_IN_A_ROW" ? "3 en línea" : "Cartón lleno"} · Toca tus piezas conforme salgan`;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC] select-none">
      {/* Subtle Top Corporate + Warm Gold Festive Accent */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

      {/* Minimalist Editorial Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-md px-4 py-3">
          {/* Row 1: Logos + Carton ID + Connection */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand.officialLogo}
                alt="Grupo Tritech"
                className="h-6 w-auto object-contain"
              />
              <div className="h-5 w-px bg-slate-200" />
              <Image
                src={brand.anniversarySeal}
                alt="50+ años"
                width={26}
                height={26}
                className="h-6 w-6 object-contain"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#022C70] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white">
                {formatCardNumber(session.cartonNumber)}
              </span>
              <ConnectionBadge
                status={connectionStatus}
                storageMode={storageMode}
                hasPendingSync={hasPendingSync}
                compact
              />
            </div>
          </div>

          {/* Row 2: Player Identity + Round & Rule */}
          <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold tracking-[-0.02em] text-slate-900">
                {session.playerName}
              </p>
              <p className="truncate text-xs tabular-nums text-slate-500">
                {session.department} · Ronda {roundNumber}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#022C70]">
                {winModeLabel}
              </span>
              <span className="font-display text-xs font-bold tabular-nums text-slate-500">
                {session.markedIds.length}/9
              </span>
            </div>
          </div>

          {/* Row 3: Compact Last Called Card Indicator */}
          <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 text-[11px] font-medium text-slate-400">
                Última
              </span>
              {currentCard ? (
                <div className="flex min-w-0 items-center gap-2">
                  <CardVisual card={currentCard} size="xs" className="h-6 w-6" />
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {currentCard.nombre}
                  </span>
                </div>
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <Image
                    src={brand.christmasLantern}
                    alt=""
                    width={48}
                    height={48}
                    sizes="24px"
                    draggable={false}
                    className="h-6 w-6 shrink-0 object-contain"
                  />
                  <span className="truncate text-xs text-slate-500">
                    En espera de inicio de ronda
                  </span>
                </div>
              )}
            </div>
            <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-slate-400">
              {calledCards.length}/24
            </span>
          </div>
        </div>
      </header>

      {/* Main Content: Discreet Top Notice + Clean 3x3 Board */}
      <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-4">
        {/* Discreet 1-Line Contextual Guide / Shuffling / Uncalled Notice Pill */}
        <div className="pointer-events-none mb-2 flex min-h-7 items-center justify-center">
          <AnimatePresence mode="wait">
            {isShufflingNewRound ? (
              <motion.div
                key="shuffling-pill"
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/60 bg-white px-3.5 py-1 font-display text-xs font-bold tabular-nums text-[#022C70] shadow-soft"
              >
                <Shuffle className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                Barajeando nuevo cartón · Ronda #{shufflingRoundNumber ?? roundNumber}
              </motion.div>
            ) : notCalledNotice ? (
              <motion.div
                key={`notice-${shakeSeq}`}
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-slate-700 shadow-soft"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#D9232E]" />
                {notCalledNotice}
              </motion.div>
            ) : (
              <motion.div
                key={`guide-${calledCards.length === 0 ? "wait" : winMode}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-500 shadow-sm"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D4ED8]" />
                <span className="truncate">{contextualGuideText}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Confirmed Winner Banner */}
        {winnerEntry && (
          <button
            type="button"
            onClick={() => setShowWinnerModal(true)}
            className="mb-3 flex w-full items-center justify-between rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-left shadow-soft"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Trophy className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Ganador confirmado · {formatPlaceLabel(winnerEntry.place)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {formatWinModeLabel(winnerEntry.winMode)} · Ronda {roundNumber}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#1D4ED8]">Ver</span>
          </button>
        )}

        {/* Rejected Claim Notice */}
        <AnimatePresence>
          {latestRejectedClaim && !activePendingClaim && !winnerEntry && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mb-3 flex items-start justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p className="leading-snug">
                  Aún no se completa {formatWinModeLabel(winMode).toLowerCase()}.
                  Continúa jugando.
                </p>
              </div>
              <button
                type="button"
                onClick={onDismissRejection}
                aria-label="Cerrar"
                className="shrink-0 rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#D9232E]">
            {error}
          </div>
        )}

        {/* Clean 3x3 Board Frame with Subtle Warm Gold Accent + Exterior Pine Corners (Adorno2) */}
        <div className="relative overflow-hidden rounded-[1.75rem] border border-[#D4AF37]/55 bg-white px-3 pt-3 pb-6 shadow-[0_10px_28px_-14px_rgba(212,175,55,0.28)] sm:px-3.5 sm:pt-3.5 sm:pb-7">
          {/* Top-right mirrored pine corner (Adorno2) — behind cells & never overlapping titles */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 -right-2 z-0 select-none opacity-90"
          >
            <Image
              src={brand.christmasCorner}
              alt=""
              width={192}
              height={192}
              sizes="(max-width: 640px) 80px, 96px"
              draggable={false}
              className="h-20 w-20 scale-x-[-1] scale-y-[-1] object-contain sm:h-24 sm:w-24"
            />
          </div>

          {/* Bottom-left pine corner (Adorno2) — anchored to exterior bottom frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 -left-2 z-0 select-none opacity-90"
          >
            <Image
              src={brand.christmasCorner}
              alt=""
              width={192}
              height={192}
              sizes="(max-width: 640px) 80px, 96px"
              draggable={false}
              className="h-20 w-20 object-contain sm:h-24 sm:w-24"
            />
          </div>

          {/* Centered "Convivio Navideño" Emblem — larger & crisp on mobile */}
          <div className="relative z-10 mb-2.5 flex items-center justify-center px-10 pt-0.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.christmasTitle}
              alt="Convivio Navideño"
              draggable={false}
              className="h-11 w-auto max-w-full object-contain sm:h-12"
            />
          </div>

          <div
            role="grid"
            aria-label={`Cartón ${formatCardNumber(session.cartonNumber)}`}
            className="relative z-10 grid grid-cols-3 gap-2 sm:gap-2.5"
          >
            {(isShufflingNewRound && shufflePreviewGrid
              ? shufflePreviewGrid
              : session.grid
            ).map((gridCard, idx) => {
              const card = cardMap.get(gridCard.id) ?? gridCard;
              const isMarked = !isShufflingNewRound && markedSet.has(card.id);
              const isWinningCell =
                !isShufflingNewRound && readiness.highlightedIndices.has(idx);
              const isShaking = !isShufflingNewRound && shakingCardId === card.id;

              return (
                <motion.button
                  key={isShufflingNewRound ? `shuf-${idx}` : card.id}
                  type="button"
                  disabled={isShufflingNewRound}
                  animate={
                    isShufflingNewRound
                      ? {
                          rotateY: shuffleFrame % 2 === 0 ? 14 : -14,
                          scale: shuffleFrame % 2 === 0 ? 0.95 : 1,
                        }
                      : isShaking
                        ? { x: [-4, 4, -4, 4, 0], rotateY: 0, scale: 1 }
                        : { x: 0, rotateY: 0, scale: 1 }
                  }
                  transition={
                    isShufflingNewRound
                      ? { duration: 0.12, ease: "easeInOut" }
                      : isShaking
                        ? { duration: 0.32, ease: "easeInOut" }
                        : { type: "spring", stiffness: 360, damping: 24 }
                  }
                  whileTap={isShufflingNewRound ? undefined : { scale: 0.96 }}
                  onClick={() => handleTileTap(card.id)}
                  aria-pressed={isMarked}
                  className={cn(
                    "relative flex aspect-[4/5] w-full flex-col items-center justify-between overflow-hidden rounded-2xl border bg-white p-2 text-center shadow-soft transition-colors focus:outline-none",
                    isShufflingNewRound
                      ? "border-[#D4AF37]/60 bg-amber-50/20"
                      : isShaking
                        ? "border-[#C8102E]/75"
                        : isWinningCell
                          ? "border-[#D4AF37] ring-1 ring-[#D4AF37]/45"
                          : isMarked
                            ? "border-[#1D4ED8]/50 bg-slate-50/40"
                            : "border-slate-200 hover:border-slate-300"
                  )}
                >
                  <span className="self-start font-mono text-[10px] font-medium tabular-nums text-slate-400">
                    {String(card.index).padStart(2, "0")}
                  </span>

                  <div className="flex flex-1 items-center justify-center px-1">
                    <CardVisual
                      card={card}
                      size="md"
                      priority
                      className="h-16 w-16 sm:h-20 sm:w-20"
                    />
                  </div>

                  <span className="line-clamp-2 w-full px-0.5 font-sans text-[11px] font-semibold leading-tight tracking-[-0.01em] text-slate-800 sm:text-xs">
                    {card.nombre}
                  </span>

                  {/* Valid Corporate Chip Stamp with Physical Spring Bounce & Subtle Gold Flash */}
                  <AnimatePresence>
                    {isMarked && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/45 backdrop-blur-[1px]"
                      >
                        {/* One-shot subtle golden shimmer pulse on tap */}
                        <motion.span
                          aria-hidden="true"
                          initial={{ scale: 0.65, opacity: 0.9 }}
                          animate={{ scale: 1.5, opacity: 0 }}
                          transition={{ duration: 0.48, ease: "easeOut" }}
                          className="absolute h-14 w-14 rounded-full border-2 border-[#D4AF37]"
                        />

                        <motion.div
                          initial={{ scale: 0.45, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.6, opacity: 0 }}
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 24,
                          }}
                          className={cn(
                            "relative flex h-14 w-14 items-center justify-center rounded-full border-2 bg-white p-1.5 shadow-[0_4px_14px_rgba(212,175,55,0.28)]",
                            isWinningCell
                              ? "border-[#C8102E] ring-4 ring-[#D4AF37]/25"
                              : "border-[#1D4ED8] ring-4 ring-[#D4AF37]/20"
                          )}
                        >
                          <Image
                            src={brand.isotipo}
                            alt="Marca"
                            width={46}
                            height={46}
                            className="h-full w-full object-contain"
                          />
                          <span
                            className={cn(
                              "absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-white shadow-sm",
                              isWinningCell ? "bg-[#C8102E]" : "bg-[#1D4ED8]"
                            )}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Compact Live Reactions Bar with 3s Anti-Spam Cooldown */}
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white px-3 py-2 shadow-soft">
          <div className="flex items-center gap-1.5">
            {isReactionCoolingDown ? (
              <svg
                key={`cd-${cooldownSeq}`}
                viewBox="0 0 24 24"
                className="h-4 w-4 -rotate-90 text-[#1D4ED8]"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="2.5"
                />
                <motion.circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={56.55}
                  initial={{ strokeDashoffset: 0 }}
                  animate={{ strokeDashoffset: 56.55 }}
                  transition={{ duration: 3, ease: "linear" }}
                />
              </svg>
            ) : (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Reacción
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {ALLOWED_REACTION_EMOJIS.map((emoji) => {
              const isJustSent = isReactionCoolingDown && lastSentEmoji === emoji;
              return (
                <motion.button
                  key={emoji}
                  type="button"
                  disabled={isReactionCoolingDown}
                  whileTap={isReactionCoolingDown ? undefined : { scale: 0.86 }}
                  onClick={() => handleReactionTap(emoji)}
                  aria-label={`Enviar reacción ${emoji}`}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-xl border text-lg transition",
                    isJustSent
                      ? "border-[#D4AF37] bg-amber-50 scale-105"
                      : isReactionCoolingDown
                        ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-45"
                        : "border-slate-200/80 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white active:scale-95"
                  )}
                >
                  {emoji}
                </motion.button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Clean Bottom CTA — Smooth State Transition when Rule is Completed */}
      <footer className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <div className="mx-auto max-w-md">
          <motion.button
            type="button"
            onClick={handleLoteriaButtonPress}
            disabled={
              !readiness.isReady || Boolean(activePendingClaim) || isSubmittingClaim
            }
            animate={
              readiness.isReady && !activePendingClaim && !isSubmittingClaim
                ? {
                    scale: [1, 1.028, 1],
                    boxShadow: [
                      "0 8px 24px rgba(200,16,46,0.34)",
                      "0 0 0 8px rgba(212,175,55,0.32)",
                      "0 8px 24px rgba(200,16,46,0.34)",
                    ],
                  }
                : { scale: 0.995 }
            }
            transition={
              readiness.isReady && !activePendingClaim && !isSubmittingClaim
                ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.25, ease: "easeOut" }
            }
            className={cn(
              "inline-flex w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-4 font-display text-[15px] font-extrabold tracking-[0.01em] transition-colors duration-300",
              activePendingClaim || isSubmittingClaim
                ? "cursor-wait bg-[#022C70] text-white"
                : readiness.isReady
                  ? "bg-[#C8102E] text-white ring-2 ring-[#D4AF37]/70 hover:bg-[#A50D26] active:scale-[0.98]"
                  : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
            )}
          >
            {activePendingClaim || isSubmittingClaim ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Validando cartón...
              </>
            ) : readiness.isReady ? (
              <>
                <motion.span
                  aria-hidden="true"
                  animate={{ rotate: [0, -14, 14, -10, 10, 0] }}
                  transition={{
                    duration: 1.1,
                    repeat: Infinity,
                    repeatDelay: 0.9,
                    ease: "easeInOut",
                  }}
                  style={{ transformOrigin: "top center" }}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center"
                >
                  <Image
                    src={brand.christmasBell}
                    alt=""
                    width={64}
                    height={64}
                    sizes="24px"
                    draggable={false}
                    className="h-6 w-6 object-contain drop-shadow-sm"
                  />
                </motion.span>
                <span>¡CANTAR LOTERÍA!</span>
              </>
            ) : (
              "Cantar Lotería"
            )}
          </motion.button>
        </div>
      </footer>

      {/* Pending Validation Overlay */}
      <AnimatePresence>
        {activePendingClaim && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-5 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-2xl"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-[#1D4ED8]">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <p className="mt-4 font-mono text-xs font-semibold tabular-nums text-slate-500">
                Cartón {formatCardNumber(session.cartonNumber)}
              </p>
              <h2 className="mt-1 font-display text-lg font-bold tracking-[-0.02em] text-slate-900">
                Validando tu cartón
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                El coordinador está confirmando tu jugada en pantalla.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Friendly Completion Modal (warm participation confirmation) */}
      <AnimatePresence>
        {friendlyCompletionNotice && !winnerEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-5 backdrop-blur-sm"
            onClick={() => onDismissFriendlyCompletion?.()}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#D4AF37]/60 bg-white text-center shadow-2xl"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />
              <div className="p-7">
                <div className="mb-4 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={brand.christmasTitle}
                    alt="Convivio Navideño"
                    draggable={false}
                    className="h-12 w-auto object-contain sm:h-14"
                  />
                </div>

                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/50 bg-emerald-600 text-white">
                  <Check className="h-7 w-7 stroke-[3]" />
                </div>

                <h2 className="mt-4 font-display text-2xl font-extrabold tracking-[-0.03em] text-slate-900">
                  ¡Cartón completado!
                </h2>
                <p className="mt-2 text-sm font-medium text-slate-600">
                  {friendlyCompletionNotice ===
                  "¡Cartón completado! Sigue disfrutando el convivio"
                    ? "Sigue disfrutando el convivio"
                    : friendlyCompletionNotice}
                </p>
                <p className="mt-2 text-xs tabular-nums text-slate-400">
                  {session.playerName} · Cartón {formatCardNumber(session.cartonNumber)}
                </p>

                <button
                  type="button"
                  onClick={() => onDismissFriendlyCompletion?.()}
                  className="mt-6 w-full rounded-2xl bg-[#022C70] py-3.5 font-display text-sm font-bold tracking-[-0.01em] text-white transition hover:bg-[#1D4ED8]"
                >
                  Continuar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Winner Celebration Modal */}
      <AnimatePresence>
        {showWinnerModal && winnerEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-5 backdrop-blur-sm"
            onClick={() => setShowWinnerModal(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#D4AF37]/60 bg-white text-center shadow-2xl"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />
              <div className="p-7">
                <div className="mb-4 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={brand.christmasTitle}
                    alt="Convivio Navideño"
                    draggable={false}
                    className="h-12 w-auto object-contain sm:h-14"
                  />
                </div>

                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/50 bg-[#022C70] text-white">
                  <Trophy className="h-7 w-7 text-[#F3D57C]" />
                </div>

                <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] tabular-nums text-emerald-700">
                  Ganador confirmado · Ronda {roundNumber}
                </p>
                <h2 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">
                  {formatPlaceLabel(winnerEntry.place)}
                </h2>
                <p className="mt-2 font-display text-base font-bold tracking-[-0.01em] text-slate-800">
                  {session.playerName}
                </p>
                <p className="text-xs tabular-nums text-slate-500">
                  {session.department} · Cartón {formatCardNumber(session.cartonNumber)}
                </p>

                <button
                  type="button"
                  onClick={() => setShowWinnerModal(false)}
                  className="mt-6 w-full rounded-2xl bg-[#022C70] py-3.5 font-display text-sm font-bold tracking-[-0.01em] text-white transition hover:bg-[#1D4ED8]"
                >
                  Continuar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
