"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Dices, RotateCcw, Trophy, Volume2 } from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type { BrandAssets, LoteriaCard, WinnerEntry } from "@/types/game";

interface RouletteCallerProps {
  brand: BrandAssets;
  displayedCard: LoteriaCard | null;
  isSpinning: boolean;
  isDrawing?: boolean;
  roundNumber: number;
  calledCount: number;
  totalCount: number;
  remainingCount: number;
  winners: WinnerEntry[];
  onSpin: () => void;
  onRepeatAnnouncement?: () => void;
  onOpenReset: () => void;
}

export function RouletteCaller({
  brand,
  displayedCard,
  isSpinning,
  isDrawing = false,
  roundNumber,
  calledCount,
  totalCount,
  remainingCount,
  winners,
  onSpin,
  onRepeatAnnouncement,
  onOpenReset,
}: RouletteCallerProps) {
  const isBusy = isSpinning || isDrawing;
  const isFinished = remainingCount === 0 && !isBusy;
  const progressPct =
    totalCount > 0 ? Math.round((calledCount / totalCount) * 100) : 0;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft sm:p-8">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-[#022C70] px-2.5 py-1 font-display text-xs font-bold tabular-nums text-white">
            Ronda {roundNumber}
          </span>
          <span className="font-display text-xs font-bold tabular-nums text-slate-700">
            {calledCount} / {totalCount}
          </span>
          <span className="text-xs tabular-nums text-slate-400">
            {remainingCount === 0
              ? "Mazo completo"
              : `${remainingCount} restantes`}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Nueva ronda
        </button>
      </div>

      {/* Subtle Progress Hairline */}
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-100">
        <motion.div
          className="h-full rounded-full bg-[#022C70]"
          initial={false}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </div>

      {/* Main Card Showcase */}
      <div className="mt-6 flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-6 py-8 text-center sm:min-h-[400px]">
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
              className="relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-3xl border border-slate-200 bg-white px-8 py-8 shadow-card"
            >
              <div className="flex w-full items-center justify-between text-xs font-semibold tabular-nums">
                <span className="font-mono text-slate-400">
                  #{String(displayedCard.index).padStart(2, "0")}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                  {isSpinning ? "Mezclando" : `Carta ${calledCount}`}
                </span>
              </div>

              <div className="my-5 flex items-center justify-center">
                <CardVisual card={displayedCard} size="projector" priority />
              </div>

              <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em] leading-[1.08] text-slate-900 sm:text-4xl">
                {displayedCard.nombre}
              </h2>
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
              <h2 className="mt-5 font-display text-xl font-bold tracking-[-0.02em] tabular-nums text-slate-900">
                Ronda {roundNumber} lista
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Presiona{" "}
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  Espacio
                </kbd>{" "}
                o el botón para sacar la primera carta.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Primary Action CTA + Repeat Voice Button */}
      <div className="mt-6 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={onSpin}
          disabled={isBusy || isFinished}
          className={cn(
            "inline-flex w-full max-w-md items-center justify-center gap-2.5 rounded-xl px-7 py-3.5 font-display text-sm font-bold tracking-[-0.01em] text-white transition active:scale-[0.99]",
            isFinished
              ? "cursor-not-allowed bg-slate-300 text-slate-600"
              : isBusy
                ? "cursor-wait bg-[#022C70] opacity-85"
                : "bg-[#1D4ED8] hover:bg-[#022C70]"
          )}
        >
          <Dices className={cn("h-4 w-4", isBusy && "animate-spin")} />
          <span>
            {isFinished
              ? "Mazo finalizado"
              : isDrawing
                ? "Guardando..."
                : isSpinning
                  ? "Mezclando..."
                  : "Sacar carta"}
          </span>
          {!isBusy && !isFinished && (
            <kbd className="hidden rounded border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-blue-100 sm:inline-block">
              Espacio
            </kbd>
          )}
        </button>

        {displayedCard && !isBusy && onRepeatAnnouncement && (
          <button
            type="button"
            onClick={onRepeatAnnouncement}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900 sm:w-auto"
          >
            <Volume2 className="h-4 w-4 text-[#1D4ED8]" />
            Repetir voz
          </button>
        )}
      </div>

      {/* Current Round Winners Strip */}
      {winners.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
          <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] tabular-nums text-slate-400">
            <Trophy className="h-3.5 w-3.5 text-[#022C70]" />
            Ganadores · Ronda {roundNumber}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {winners.map((w) => (
              <div
                key={w.place}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#1D4ED8]">
                    {formatPlaceLabel(w.place)}
                  </span>
                  <p className="truncate text-sm font-semibold text-slate-900">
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
    </section>
  );
}
