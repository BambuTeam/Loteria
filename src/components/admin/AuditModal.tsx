"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import {
  evaluatePlayerAudit,
  formatWinModeLabel,
  getNextAvailablePlace,
} from "@/lib/gameLogic";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type {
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
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-2xl",
                    audit.isValidLoteria
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-[#D9232E]"
                  )}
                >
                  {audit.isValidLoteria ? (
                    <ShieldCheck className="h-6 w-6" />
                  ) : (
                    <ShieldAlert className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Validador Anti-Trampa 3×3 (DynamoDB)
                    </h2>
                    <span className="rounded-full bg-[#022C70] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                      Cartón {formatCardNumber(player.cartonNumber)}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#1D4ED8]">
                      Regla: {formatWinModeLabel(winMode)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500">
                    <strong className="text-slate-900">{player.playerName}</strong> (
                    {player.department}) · Comparado contra{" "}
                    <strong>{calledCards.length}</strong> cartas oficiales
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="border-b border-slate-100 bg-slate-50/70 p-5 sm:p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Cartón Oficial 3×3 (9 Casillas)
                  </h3>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      Salió ({audit.validCount}/9)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#D9232E]">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#D9232E]" />
                      No ha salido ({audit.invalidCount})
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
                          "relative flex flex-col items-center justify-between rounded-2xl border-2 p-2.5 text-center transition",
                          isWinning
                            ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/35 shadow-sm"
                            : isValid
                              ? "border-emerald-400 bg-emerald-50/60 text-emerald-950"
                              : isFalseMark
                                ? "animate-pulse-danger border-[#D9232E] bg-red-50 text-red-950"
                                : "border-slate-200 bg-white text-slate-600 opacity-75"
                        )}
                      >
                        <div className="flex w-full items-center justify-between text-[10px] font-bold">
                          <span className="font-mono opacity-75">
                            #{cell.card ? String(cell.card.index).padStart(2, "0") : "--"}
                          </span>
                          {isWinning ? (
                            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                          ) : isValid ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-[#D9232E]" />
                          )}
                        </div>

                        <div className="my-2">
                          {cell.card ? (
                            <CardVisual card={cell.card} size="md" />
                          ) : (
                            <span className="text-2xl">🎴</span>
                          )}
                        </div>

                        <p className="line-clamp-2 text-[11px] font-bold leading-tight">
                          {cell.card?.nombre ?? cell.cardId}
                        </p>

                        <span
                          className={cn(
                            "mt-1.5 w-full rounded-md px-1 py-0.5 text-[9px] font-extrabold uppercase tracking-tight",
                            isWinning
                              ? "bg-emerald-600 text-white"
                              : isValid
                                ? "bg-emerald-100 text-emerald-800"
                                : isFalseMark
                                  ? "bg-[#D9232E] text-white"
                                  : "bg-slate-100 text-slate-500"
                          )}
                        >
                          {isWinning
                            ? `Válida · T#${cell.calledOrder}`
                            : isValid
                              ? `Salió · T#${cell.calledOrder}`
                              : isFalseMark
                                ? "Falsa marca"
                                : "No salió"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
                <div className="space-y-4">
                  <div
                    className={cn(
                      "rounded-2xl border-2 p-4",
                      audit.isValidLoteria
                        ? "border-emerald-500 bg-emerald-50"
                        : "border-[#D9232E] bg-red-50"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {audit.isValidLoteria ? (
                        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#D9232E]" />
                      )}
                      <div>
                        <span
                          className={cn(
                            "inline-block rounded-md px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-white",
                            audit.isValidLoteria ? "bg-emerald-600" : "bg-[#D9232E]"
                          )}
                        >
                          {audit.verdictLabel}
                        </span>
                        <p
                          className={cn(
                            "mt-2 text-xs font-medium leading-relaxed",
                            audit.isValidLoteria
                              ? "text-emerald-900"
                              : "text-red-900"
                          )}
                        >
                          {player.claimReason ||
                            (audit.isValidLoteria
                              ? "Validado en servidor contra `calledCards` en DynamoDB."
                              : `Faltan ${audit.invalidCount} cartas por salir.`)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {!audit.isValidLoteria && audit.missingCardNames.length > 0 && (
                    <div className="rounded-2xl border border-red-200 bg-white p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9232E]">
                        Cartas de este cartón que aún no salen:
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {audit.missingCardNames.map((name) => (
                          <span
                            key={name}
                            className="rounded-lg border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-900"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                      <p className="text-xl font-extrabold text-emerald-600">
                        {audit.validCount}/9
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">
                        Cantadas
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                      <p className="text-xl font-extrabold text-[#D9232E]">
                        {audit.falseMarkCount}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">
                        Falsa marca
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                      <p className="text-xl font-extrabold text-[#022C70]">
                        {player.markedIds.length}/9
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">
                        Marcadas
                      </p>
                    </div>
                  </div>

                  {isPendingClaim && audit.isValidLoteria && !alreadyWon && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Confirmar Lugar en el Podio
                      </p>
                      <div className="mt-2.5 grid grid-cols-3 gap-2">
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
                                "rounded-xl border px-3 py-2.5 text-xs font-bold transition",
                                isTaken
                                  ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400 line-through"
                                  : isSelected
                                    ? "border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-[#1D4ED8]"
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
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
                      Este participante ya ganó el{" "}
                      <strong>{formatPlaceLabel(alreadyWon.place)}</strong> en esta
                      ronda.
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
                  {isPendingClaim ? (
                    <>
                      {audit.isValidLoteria && !alreadyWon && nextPlace && (
                        <button
                          type="button"
                          onClick={handleConfirm}
                          disabled={isSubmitting}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
                        >
                          <Award className="h-5 w-5" />
                          {isSubmitting
                            ? "Confirmando..."
                            : `Confirmar Ganador (${formatPlaceLabel(selectedPlace)})`}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleReject}
                        disabled={isSubmitting}
                        className={cn(
                          "inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold transition disabled:opacity-60",
                          audit.isValidLoteria
                            ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            : "bg-[#D9232E] text-white hover:bg-[#B91C1C]"
                        )}
                      >
                        <XCircle className="h-4 w-4" />
                        {audit.isValidLoteria
                          ? "Descartar alerta"
                          : "Rechazar (Inválido) y continuar"}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full rounded-2xl bg-[#022C70] px-5 py-3 text-sm font-bold text-white hover:bg-[#1D4ED8]"
                    >
                      Cerrar inspección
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
