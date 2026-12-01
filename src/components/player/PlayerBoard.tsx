"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BellRing,
  Check,
  Grid3X3,
  Loader2,
  Minus,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import { ConnectionBadge, type PollingStatus } from "@/components/ConnectionBadge";
import { fireWinnerConfetti } from "@/lib/confetti";
import {
  buildCardMap,
  evaluateLocalWinReadiness,
  formatWinModeDescription,
  formatWinModeLabel,
} from "@/lib/gameLogic";
import { playWinnerFanfare, triggerHaptic } from "@/lib/sound";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type {
  BrandAssets,
  LoteriaCard,
  PlayerItem,
  StorageBackendMode,
  StoredPlayerSession,
  WinMode,
  WinnerEntry,
} from "@/types/game";

interface PlayerBoardProps {
  brand: BrandAssets;
  session: StoredPlayerSession;
  deck: LoteriaCard[];
  winMode: WinMode;
  currentCardId: string | null;
  calledCount: number;
  connectionStatus: PollingStatus;
  storageMode: StorageBackendMode;
  hasPendingSync: boolean;
  activePendingClaim: PlayerItem | null;
  latestRejectedClaim: PlayerItem | null;
  winnerEntry: WinnerEntry | null;
  isSubmittingClaim: boolean;
  error: string | null;
  onToggleMark: (cardId: string) => void;
  onCallLoteria: () => Promise<void>;
  onDismissRejection: () => void;
}

export function PlayerBoard({
  brand,
  session,
  deck,
  winMode,
  currentCardId,
  calledCount,
  connectionStatus,
  storageMode,
  hasPendingSync,
  activePendingClaim,
  latestRejectedClaim,
  winnerEntry,
  isSubmittingClaim,
  error,
  onToggleMark,
  onCallLoteria,
  onDismissRejection,
}: PlayerBoardProps) {
  const [showManualConfirm, setShowManualConfirm] = useState(false);
  const [showWinnerModal, setShowWinnerModal] = useState(false);

  const lastTapRef = useRef<Record<string, number>>({});
  const celebratedWinnerRef = useRef<string | null>(null);
  const prevReadyRef = useRef(false);

  const cardMap = useMemo(() => buildCardMap(deck), [deck]);
  const markedSet = useMemo(() => new Set(session.markedIds), [session.markedIds]);

  const readiness = useMemo(
    () => evaluateLocalWinReadiness(session.board, session.markedIds, winMode),
    [session.board, session.markedIds, winMode]
  );

  const currentCard = currentCardId ? cardMap.get(currentCardId) ?? null : null;

  useEffect(() => {
    if (readiness.isReady && !prevReadyRef.current) {
      triggerHaptic([45, 55, 45, 55, 90]);
    }
    prevReadyRef.current = readiness.isReady;
  }, [readiness.isReady]);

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

  const handleTileTap = (cardId: string) => {
    const now = Date.now();
    const last = lastTapRef.current[cardId] ?? 0;
    if (now - last < 160) return;
    lastTapRef.current[cardId] = now;

    triggerHaptic(40);
    onToggleMark(cardId);
  };

  const handleLoteriaButtonPress = async () => {
    if (activePendingClaim || isSubmittingClaim) return;
    triggerHaptic([50, 40, 50]);

    if (!readiness.isReady) {
      setShowManualConfirm(true);
      return;
    }
    await onCallLoteria();
  };

  const handleConfirmManualCall = async () => {
    setShowManualConfirm(false);
    await onCallLoteria();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC] select-none">
      <div className="h-1 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

      {/* Sticky Corporate Card Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-md px-3.5 pt-2.5 pb-2.5">
          {/* Row 1: BRAND Logos + Card Number */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand.officialLogo}
                alt="Grupo Tritech"
                className="h-6 w-auto object-contain"
              />
              <Image
                src={brand.anniversarySeal}
                alt="50+ años"
                width={26}
                height={26}
                className="h-6 w-6 object-contain"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="rounded-lg bg-[#022C70] px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide text-white shadow-sm">
                CARTÓN {formatCardNumber(session.cartonNumber)}
              </span>
              <ConnectionBadge
                status={connectionStatus}
                storageMode={storageMode}
                hasPendingSync={hasPendingSync}
                compact
              />
            </div>
          </div>

          {/* Row 2: Live Dynamic WinMode Banner (polled every 2.5s from DynamoDB) */}
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#1D4ED8] text-white">
                {winMode === "THREE_IN_A_ROW" ? (
                  <Minus className="h-3.5 w-3.5 rotate-[-45deg] stroke-[3]" />
                ) : (
                  <Grid3X3 className="h-3.5 w-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-[#022C70]">
                  Modo: {formatWinModeLabel(winMode)}
                </p>
                <p className="truncate text-[10px] font-medium text-slate-600">
                  {formatWinModeDescription(winMode)}
                </p>
              </div>
            </div>

            <span
              className={cn(
                "shrink-0 rounded-lg px-2 py-0.5 font-mono text-[11px] font-extrabold",
                readiness.isReady
                  ? "bg-emerald-600 text-white"
                  : "border border-blue-200 bg-white text-[#022C70]"
              )}
            >
              {readiness.progressText}
            </span>
          </div>

          {/* Row 3: Player Identity + Last Called Card */}
          <div className="mt-2 flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-bold text-slate-900">
                {session.playerName}{" "}
                <span className="font-medium text-slate-500">
                  · {session.department}
                </span>
              </p>

              <AnimatePresence mode="wait">
                {currentCard ? (
                  <motion.div
                    key={currentCard.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="mt-1 flex items-center gap-2"
                  >
                    <span className="inline-flex h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#D9232E]" />
                    <CardVisual card={currentCard} size="xs" className="h-6 w-6" />
                    <span className="truncate text-xs font-extrabold text-[#022C70]">
                      {currentCard.nombre}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-400">
                      #{calledCount}
                    </span>
                  </motion.div>
                ) : (
                  <motion.p
                    key="waiting"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-0.5 text-[11px] font-medium text-slate-500"
                  >
                    Esperando primera carta de la tómbola...
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content: Banners + 3x3 Interactive Grid */}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-3.5 py-3.5">
        {winnerEntry && (
          <button
            type="button"
            onClick={() => setShowWinnerModal(true)}
            className="mb-3 flex w-full items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-left shadow-sm"
          >
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-amber-600" />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                  ¡Ganador Oficial · {formatPlaceLabel(winnerEntry.place)}!
                </p>
                <p className="text-[11px] text-amber-700">
                  {formatWinModeLabel(winnerEntry.winMode)} · Toca para ver tu medalla
                </p>
              </div>
            </div>
            <Sparkles className="h-4 w-4 text-amber-600" />
          </button>
        )}

        <AnimatePresence>
          {latestRejectedClaim && !activePendingClaim && !winnerEntry && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-3 flex items-start justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9232E]" />
                <p className="leading-snug">
                  <strong>Faltan cartas por salir:</strong> tu cartón aún no cumple{" "}
                  <strong>{formatWinModeLabel(winMode)}</strong> con las cartas
                  cantadas. ¡Revisa tus fichas y sigue jugando!
                </p>
              </div>
              <button
                type="button"
                onClick={onDismissRejection}
                aria-label="Cerrar aviso"
                className="shrink-0 rounded-lg p-1 text-red-700 hover:bg-red-100"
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

        {/* 3x3 Board */}
        <div
          role="grid"
          aria-label={`Cartón 3x3 ${formatCardNumber(session.cartonNumber)}`}
          className="grid grid-cols-3 gap-2.5 sm:gap-3"
        >
          {session.grid.map((gridCard, idx) => {
            const card = cardMap.get(gridCard.id) ?? gridCard;
            const isMarked = markedSet.has(card.id);
            const isJustCalled = currentCardId === card.id;
            const isWinningCell = readiness.highlightedIndices.has(idx);

            return (
              <motion.button
                key={card.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => handleTileTap(card.id)}
                aria-pressed={isMarked}
                className={cn(
                  "relative flex aspect-[4/5] w-full flex-col items-center justify-between overflow-hidden rounded-2xl border-2 bg-white p-2 text-center shadow-soft transition-colors focus:outline-none",
                  isWinningCell
                    ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/30"
                    : isMarked
                      ? "border-[#1D4ED8] bg-blue-50/45"
                      : isJustCalled
                        ? "border-[#D9232E] ring-2 ring-red-500/20"
                        : "border-slate-200/90 active:border-[#1D4ED8]"
                )}
              >
                <span className="self-start font-mono text-[10px] font-bold text-slate-400">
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

                <span className="line-clamp-2 w-full px-0.5 text-[11px] font-bold leading-tight text-slate-800 sm:text-xs">
                  {card.nombre}
                </span>

                <AnimatePresence>
                  {isMarked && (
                    <motion.div
                      initial={{ scale: 0.3, opacity: 0, rotate: -24 }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 520, damping: 24 }}
                      className={cn(
                        "pointer-events-none absolute inset-0 flex items-center justify-center backdrop-blur-[0.5px]",
                        isWinningCell ? "bg-emerald-500/15" : "bg-[#022C70]/14"
                      )}
                    >
                      <div
                        className={cn(
                          "relative flex h-14 w-14 items-center justify-center rounded-full border-2 bg-white/95 p-1.5 shadow-md",
                          isWinningCell
                            ? "border-emerald-500"
                            : "border-[#1D4ED8]"
                        )}
                      >
                        <Image
                          src={brand.isotipo}
                          alt="Ficha Tritech"
                          width={48}
                          height={48}
                          className="h-full w-full object-contain"
                        />
                        <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow-sm">
                          <Check className="h-3 w-3 stroke-[3.5]" />
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>
      </main>

      {/* Sticky Bottom "¡CANTAR LOTERÍA!" Button */}
      <footer className="sticky bottom-0 z-20 border-t border-slate-200/90 bg-white/95 px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <div className="mx-auto max-w-md">
          <motion.button
            type="button"
            onClick={handleLoteriaButtonPress}
            disabled={Boolean(activePendingClaim) || isSubmittingClaim}
            animate={
              readiness.isReady && !activePendingClaim && !winnerEntry
                ? {
                    scale: [1, 1.025, 1],
                    boxShadow: [
                      "0 0 0 0 rgba(217, 35, 46, 0.55)",
                      "0 0 0 12px rgba(217, 35, 46, 0)",
                      "0 0 0 0 rgba(217, 35, 46, 0)",
                    ],
                  }
                : undefined
            }
            transition={
              readiness.isReady && !activePendingClaim && !winnerEntry
                ? { repeat: Infinity, duration: 1.35, ease: "easeInOut" }
                : undefined
            }
            className={cn(
              "inline-flex w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-4 text-base font-extrabold tracking-wide text-white shadow-sm transition active:scale-[0.98]",
              activePendingClaim
                ? "cursor-wait bg-amber-500"
                : readiness.isReady
                  ? "bg-[#D9232E] hover:bg-[#B91C1C]"
                  : "bg-[#022C70] hover:bg-[#1D4ED8]"
            )}
          >
            {activePendingClaim || isSubmittingClaim ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Validando tu cartón...
              </>
            ) : (
              <>
                <BellRing className="h-5 w-5" />
                {readiness.isReady
                  ? `¡CANTAR LOTERÍA! (${formatWinModeLabel(winMode)})`
                  : "¡CANTAR LOTERÍA!"}
              </>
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
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-5 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-2xl"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-[#1D4ED8]">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
              <span className="mt-4 inline-block rounded-full bg-[#022C70] px-3 py-1 font-mono text-xs font-bold text-white">
                CARTÓN {formatCardNumber(session.cartonNumber)}
              </span>
              <h2 className="mt-3 text-xl font-extrabold text-slate-900">
                ¡Lotería enviada!
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                Validando tu cartón 3×3 en modo{" "}
                <strong>{formatWinModeLabel(winMode)}</strong> con el animador...
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Manual Confirmation Sheet */}
      <AnimatePresence>
        {showManualConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center"
            onClick={() => setShowManualConfirm(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
            >
              <h3 className="text-lg font-extrabold text-slate-900">
                ¿Seguro que deseas cantar Lotería?
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                {winMode === "THREE_IN_A_ROW"
                  ? "La regla activa es 3 en Línea y aún no tienes marcada una fila, columna o diagonal completa."
                  : `La regla activa es Cartón Lleno y tienes marcadas ${session.markedIds.length} de 9 casillas.`}
              </p>
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowManualConfirm(false)}
                  className="flex-1 rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-700"
                >
                  Seguir jugando
                </button>
                <button
                  type="button"
                  onClick={handleConfirmManualCall}
                  className="flex-1 rounded-2xl bg-[#D9232E] py-3 text-sm font-bold text-white"
                >
                  Enviar igual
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-5 backdrop-blur-sm"
            onClick={() => setShowWinnerModal(false)}
          >
            <motion.div
              initial={{ scale: 0.85, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm overflow-hidden rounded-3xl border border-blue-200 bg-white text-center shadow-2xl"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />
              <div className="p-7">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#022C70] via-[#1D4ED8] to-[#15AE83] text-white shadow-lg">
                  <Trophy className="h-10 w-10" />
                </div>

                <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                  ¡Ganador Válido · {formatWinModeLabel(winnerEntry.winMode)}!
                </span>

                <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900">
                  {formatPlaceLabel(winnerEntry.place)}
                </h2>
                <p className="mt-1.5 text-base font-bold text-slate-800">
                  {session.playerName}
                </p>
                <p className="text-xs font-semibold text-slate-500">
                  {session.department} · CARTÓN {formatCardNumber(session.cartonNumber)}
                </p>

                <button
                  type="button"
                  onClick={() => setShowWinnerModal(false)}
                  className="mt-6 w-full rounded-2xl bg-[#022C70] py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
                >
                  Ver mi cartón ganador
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
