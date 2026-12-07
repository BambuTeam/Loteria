"use client";

import { useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  Dices,
  Grid3X3,
  LayoutGrid,
  Minus,
  RotateCcw,
  Trophy,
  Volume2,
} from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import { HistoryAndMasterBoard } from "@/components/admin/HistoryAndMasterBoard";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type {
  BrandAssets,
  LoteriaCard,
  WinMode,
  WinnerEntry,
} from "@/types/game";

interface RouletteCallerProps {
  brand: BrandAssets;
  deck: LoteriaCard[];
  calledCards: string[];
  currentCardId: string | null;
  displayedCard: LoteriaCard | null;
  isSpinning: boolean;
  isDrawing?: boolean;
  roundNumber: number;
  winMode: WinMode;
  actionBusy?: boolean;
  calledCount: number;
  totalCount: number;
  remainingCount: number;
  winners: WinnerEntry[];
  onChangeWinMode: (mode: WinMode) => void;
  onSpin: () => void;
  onRepeatAnnouncement?: () => void;
  onOpenReset: () => void;
}

export function RouletteCaller({
  brand,
  deck,
  calledCards,
  currentCardId,
  displayedCard,
  isSpinning,
  isDrawing = false,
  roundNumber,
  winMode,
  actionBusy = false,
  calledCount,
  totalCount,
  remainingCount,
  winners,
  onChangeWinMode,
  onSpin,
  onRepeatAnnouncement,
  onOpenReset,
}: RouletteCallerProps) {
  const [boardOpen, setBoardOpen] = useState(false);

  const isBusy = isSpinning || isDrawing;
  const isFinished = remainingCount === 0 && !isBusy;
  const progressPct =
    totalCount > 0 ? Math.round((calledCount / totalCount) * 100) : 0;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft sm:p-7">
      {/* Compact Configuration Strip: Rule Selector + Round + Nueva Ronda */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5 text-xs">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onChangeWinMode("THREE_IN_A_ROW")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition",
                winMode === "THREE_IN_A_ROW"
                  ? "bg-white text-[#022C70] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              )}
            >
              <Minus className="h-3.5 w-3.5 rotate-[-45deg] stroke-[2.5]" />
              3 en línea
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onChangeWinMode("FULL_CARD")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition",
                winMode === "FULL_CARD"
                  ? "bg-white text-[#022C70] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              )}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              Cartón lleno
            </button>
          </div>

          <span className="rounded-lg bg-[#022C70] px-2.5 py-1 font-display text-xs font-bold tabular-nums text-white">
            Ronda {roundNumber}
          </span>

          <span className="font-display text-xs font-bold tabular-nums text-slate-600">
            {calledCount} / {totalCount}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Nueva Ronda
        </button>
      </div>

      {/* Hairline Progress Indicator */}
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-100">
        <motion.div
          className="h-full rounded-full bg-[#022C70]"
          initial={false}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </div>

      {/* Focus Stage: Current Card Protagonist */}
      <div className="mt-5 flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-slate-200/70 bg-[#F8FAFC] px-6 py-8 text-center sm:min-h-[390px]">
        <AnimatePresence mode="wait">
          {displayedCard ? (
            <motion.div
              key={
                isSpinning
                  ? `spin-${displayedCard.id}`
                  : `card-${displayedCard.id}`
              }
              initial={
                isSpinning
                  ? { opacity: 0.6, scale: 0.96 }
                  : { opacity: 0, scale: 0.94 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                isSpinning
                  ? { opacity: 0.5, scale: 0.97 }
                  : { opacity: 0, scale: 0.96 }
              }
              transition={
                isSpinning
                  ? { duration: 0.08 }
                  : { type: "spring", stiffness: 320, damping: 28 }
              }
              className="relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-3xl border border-slate-200/80 bg-white px-8 py-7 shadow-card"
            >
              <div className="flex w-full items-center justify-between text-xs font-semibold tabular-nums">
                <span className="font-mono text-slate-400">
                  #{String(displayedCard.index).padStart(2, "0")}
                </span>
                <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-slate-700">
                  {isSpinning ? "Mezclando" : `Carta ${calledCount}`}
                </span>
              </div>

              <div className="my-5 flex items-center justify-center">
                <CardVisual card={displayedCard} size="projector" priority />
              </div>

              <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em] leading-[1.08] text-slate-900 sm:text-4xl">
                {displayedCard.nombre}
              </h2>

              {!isBusy && onRepeatAnnouncement && (
                <button
                  type="button"
                  onClick={onRepeatAnnouncement}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-white hover:text-[#1D4ED8]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  Repetir voz
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="empty-stage"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-8"
            >
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-slate-200 bg-white p-3.5 shadow-soft">
                <Image
                  src={brand.isotipo}
                  alt="Grupo Tritech"
                  width={64}
                  height={64}
                  className="h-full w-full object-contain"
                />
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold tracking-[-0.02em] tabular-nums text-slate-900">
                Ronda {roundNumber} lista para iniciar
              </h2>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500">
                Presiona el botón principal o la tecla{" "}
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  Espacio
                </kbd>{" "}
                para sacar la primera carta.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Single Giant Primary CTA */}
      <div className="mt-5">
        <button
          type="button"
          onClick={onSpin}
          disabled={isBusy || isFinished}
          className={cn(
            "inline-flex w-full items-center justify-center gap-3 rounded-2xl px-7 py-4 font-display text-base font-extrabold tracking-[-0.01em] text-white shadow-card transition active:scale-[0.99]",
            isFinished
              ? "cursor-not-allowed bg-slate-300 text-slate-600 shadow-none"
              : isBusy
                ? "cursor-wait bg-[#022C70] opacity-90"
                : "bg-[#1D4ED8] hover:bg-[#022C70]"
          )}
        >
          <Dices className={cn("h-5 w-5", isBusy && "animate-spin")} />
          <span>
            {isFinished
              ? "Mazo finalizado · Inicia Nueva Ronda"
              : isDrawing
                ? "Guardando carta..."
                : isSpinning
                  ? "Mezclando tómbola..."
                  : "Sacar Siguiente Carta"}
          </span>
          {!isBusy && !isFinished && (
            <kbd className="hidden rounded-md border border-white/25 bg-white/10 px-2 py-0.5 font-mono text-xs font-medium text-blue-100 sm:inline-block">
              Espacio
            </kbd>
          )}
        </button>
      </div>

      {/* Current Round Winners Strip */}
      {winners.length > 0 && (
        <div className="mt-5 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] tabular-nums text-emerald-800">
            <Trophy className="h-3.5 w-3.5" />
            Ganador de la Ronda {roundNumber}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {winners.map((w) => (
              <div
                key={w.place}
                className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-emerald-700">
                    {formatPlaceLabel(w.place)}
                  </span>
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {w.playerName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {w.department}
                  </p>
                </div>
                <span className="ml-2 shrink-0 rounded-md bg-[#022C70] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-white">
                  {formatCardNumber(w.cartonNumber)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Master Board (24) Drawer — Keeps Main Studio Clean */}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={() => setBoardOpen((prev) => !prev)}
          className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[#022C70]" />
            Ver tablero completo ({calledCount}/{totalCount})
          </span>
          {boardOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        <AnimatePresence initial={false}>
          {boardOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: "easeInOut" }}
              className="overflow-hidden"
            >
              <div className="pt-4">
                <HistoryAndMasterBoard
                  deck={deck}
                  calledCards={calledCards}
                  currentCardId={currentCardId}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
