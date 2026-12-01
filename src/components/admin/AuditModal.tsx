"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import {
  evaluatePlayerAudit,
  findPriorWinsForPlayer,
  formatWinModeLabel,
  getNextAvailablePlace,
} from "@/lib/gameLogic";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type {
  HistoricalWinnerItem,
  LoteriaCard,
  PlayerItem,
  WinMode,
  WinnerEntry,
  WinnerPlace,
} from "@/types/game";

interface AuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: PlayerItem | null;
  calledCards: string[];
  deck: LoteriaCard[];
  winMode: WinMode;
  winners: Record<string, WinnerEntry>;
  historicalWinners: HistoricalWinnerItem[];
  onResolveClaim: (
    playerId: string,
    decision: "approve" | "reject",
    place?: WinnerPlace
  ) => Promise<void>;
}

export function AuditModal({
  isOpen,
  onClose,
  player,
  calledCards,
  deck,
  winMode,
  winners,
  historicalWinners,
  onResolveClaim,
}: AuditModalProps) {
  const nextPlace = useMemo(() => getNextAvailablePlace(winners), [winners]);
  const [selectedPlace, setSelectedPlace] = useState<WinnerPlace>(nextPlace ?? 1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (nextPlace) {
      setSelectedPlace(nextPlace);
    }
  }, [nextPlace, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const audit = useMemo(() => {
    if (!player) return null;
    return evaluatePlayerAudit({
      board: player.board,
      markedIds: player.markedIds,
      calledCards,
      deck,
      winMode,
    });
  }, [player, calledCards, deck, winMode]);

  const priorWins = useMemo(
    () => (player ? findPriorWinsForPlayer(player, historicalWinners) : []),
    [player, historicalWinners]
  );

  const takenPlaces = useMemo(
    () => new Set(Object.values(winners).map((w) => w.place)),
    [winners]
  );

  const alreadyWon = useMemo(() => {
    if (!player) return null;
    return (
      Object.values(winners).find((w) => w.playerId === player.playerId) ?? null
    );
  }, [player, winners]);

  const isPendingClaim = Boolean(
    player?.hasClaimedLoteria && player.claimStatus === "pending"
  );

  const handleConfirm = async () => {
    if (!player || !audit?.isValidLoteria) return;
    setIsSubmitting(true);
    try {
      await onResolveClaim(player.playerId, "approve", selectedPlace);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!player) return;
    setIsSubmitting(true);
    try {
      await onResolveClaim(player.playerId, "reject");
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && player && audit && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-xl",
                    audit.isValidLoteria
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-[#D9232E]"
                  )}
                >
                  {audit.isValidLoteria ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Validación de Cartón 3×3
                    </h2>
                    <span className="rounded-md bg-[#022C70] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-white">
                      {formatCardNumber(player.cartonNumber)}
                    </span>
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      Modo: {formatWinModeLabel(winMode).toLowerCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    <strong className="text-slate-900">{player.playerName}</strong> ·{" "}
                    {player.department} · {calledCards.length} cartas cantadas
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Pane: 3x3 Board */}
              <div className="border-b border-slate-100 bg-[#F8FAFC] p-5 sm:p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-500">
                    Cartón oficial (9 piezas)
                  </span>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                      <span className="h-2 w-2 rounded-full bg-emerald-600" />
                      Cantadas ({audit.validCount}/9)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#D9232E]">
                      <span className="h-2 w-2 rounded-full bg-[#D9232E]" />
                      Pendientes ({audit.invalidCount})
                    </span>
                  </div>
                </div>

                <div className="mx-auto grid max-w-md grid-cols-3 gap-3">
                  {audit.cells.map((cell) => {
                    const isValid = cell.verdict === "valid";
                    const isFalseMark = cell.verdict === "error_marked";
                    const isWinning = cell.isPartOfWinningLine;

                    return (
                      <div
                        key={cell.cardId}
                        className={cn(
                          "relative flex flex-col items-center justify-between rounded-2xl border p-2.5 text-center",
                          isWinning
                            ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500/40"
                            : isValid
                              ? "border-emerald-300 bg-white text-slate-900"
                              : isFalseMark
                                ? "animate-pulse-danger border-[#D9232E] bg-red-50 text-red-950"
                                : "border-slate-200 bg-white text-slate-500 opacity-75"
                        )}
                      >
                        <div className="flex w-full items-center justify-between text-[10px] font-semibold tabular-nums">
                          <span className="font-mono opacity-70">
                            #{cell.card ? String(cell.card.index).padStart(2, "0") : "--"}
                          </span>
                          {isValid ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-[#D9232E]" />
                          )}
                        </div>

                        <div className="my-2">
                          {cell.card && <CardVisual card={cell.card} size="md" />}
                        </div>

                        <p className="line-clamp-2 text-[11px] font-semibold leading-tight">
                          {cell.card?.nombre ?? cell.cardId}
                        </p>

                        <span
                          className={cn(
                            "mt-1.5 w-full rounded-md px-1 py-0.5 font-mono text-[9px] font-semibold uppercase tabular-nums",
                            isWinning
                              ? "bg-emerald-600 text-white"
                              : isValid
                                ? "bg-emerald-50 text-emerald-800"
                                : isFalseMark
                                  ? "bg-[#D9232E] text-white"
                                  : "bg-slate-100 text-slate-500"
                          )}
                        >
                          {isValid
                            ? `Turno ${cell.calledOrder}`
                            : isFalseMark
                              ? "Error"
                              : "Pendiente"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Pane: Verdict, Repeat-Winner Warning & Controls */}
              <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
                <div className="space-y-3.5">
                  {/* Repeat Winner Alert Badge */}
                  {priorWins.length > 0 && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                            ⚠ YA GANÓ ANTERIORMENTE (Ronda #
                            {priorWins.map((w) => w.roundNumber).join(", #")})
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-amber-800">
                            Este participante figura en el historial de premios.
                            Puedes confirmar nuevamente o rechazar para ceder el
                            premio a otro asistente.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Official Verdict */}
                  <div
                    className={cn(
                      "rounded-2xl border p-4",
                      audit.isValidLoteria
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-red-200 bg-red-50/70"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      {audit.isValidLoteria ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#D9232E]" />
                      )}
                      <div>
                        <p
                          className={cn(
                            "text-xs font-bold uppercase tracking-wide",
                            audit.isValidLoteria
                              ? "text-emerald-800"
                              : "text-[#D9232E]"
                          )}
                        >
                          {audit.verdictLabel}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {player.claimReason ||
                            (audit.isValidLoteria
                              ? "Jugada verificada contra las cartas cantadas."
                              : `Faltan ${audit.invalidCount} piezas por salir.`)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {!audit.isValidLoteria && audit.missingCardNames.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Piezas pendientes
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {audit.missingCardNames.map((name) => (
                          <span
                            key={name}
                            className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 text-xs font-medium text-slate-700"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 tabular-nums">
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-center">
                      <p className="text-lg font-bold text-emerald-700">
                        {audit.validCount}/9
                      </p>
                      <p className="text-[11px] text-slate-500">Cantadas</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-center">
                      <p className="text-lg font-bold text-[#D9232E]">
                        {audit.falseMarkCount}
                      </p>
                      <p className="text-[11px] text-slate-500">Errores</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-center">
                      <p className="text-lg font-bold text-[#022C70]">
                        {player.markedIds.length}/9
                      </p>
                      <p className="text-[11px] text-slate-500">Marcadas</p>
                    </div>
                  </div>

                  {isPendingClaim && audit.isValidLoteria && !alreadyWon && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Lugar en esta ronda
                      </p>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {([1, 2, 3] as WinnerPlace[]).map((place) => {
                          const isTaken = takenPlaces.has(place);
                          const isSelected = selectedPlace === place;
                          return (
                            <button
                              key={place}
                              type="button"
                              disabled={isTaken}
                              onClick={() => setSelectedPlace(place)}
                              className={cn(
                                "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                                isTaken
                                  ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400 line-through"
                                  : isSelected
                                    ? "border-[#022C70] bg-[#022C70] text-white"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                              )}
                            >
                              {formatPlaceLabel(place)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {alreadyWon && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-700">
                      Confirmado como <strong>{formatPlaceLabel(alreadyWon.place)}</strong>{" "}
                      en esta ronda.
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-col gap-2 border-t border-slate-100 pt-4">
                  {isPendingClaim ? (
                    <>
                      {audit.isValidLoteria && !alreadyWon && nextPlace && (
                        <button
                          type="button"
                          onClick={handleConfirm}
                          disabled={isSubmitting}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Award className="h-4 w-4" />
                          {isSubmitting
                            ? "Confirmando..."
                            : `Confirmar ganador (${formatPlaceLabel(selectedPlace)})`}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleReject}
                        disabled={isSubmitting}
                        className={cn(
                          "inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60",
                          audit.isValidLoteria
                            ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            : "bg-[#D9232E] text-white hover:bg-[#B91C1C]"
                        )}
                      >
                        <XCircle className="h-4 w-4" />
                        {audit.isValidLoteria
                          ? "Continuar ronda sin premiar"
                          : "Rechazar y continuar"}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full rounded-xl bg-[#022C70] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      Cerrar
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
