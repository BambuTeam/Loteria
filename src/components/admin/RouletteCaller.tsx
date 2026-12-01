"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Dices, RotateCcw, Sparkles, Trophy } from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type { BrandAssets, LoteriaCard, WinnerEntry } from "@/types/game";

interface RouletteCallerProps {
  brand: BrandAssets;
  displayedCard: LoteriaCard | null;
  isSpinning: boolean;
  calledCount: number;
  totalCount: number;
  remainingCount: number;
  winners: WinnerEntry[];
  onSpin: () => void;
  onOpenReset: () => void;
}

export function RouletteCaller({
  brand,
  displayedCard,
  isSpinning,
  calledCount,
  totalCount,
  remainingCount,
  winners,
  onSpin,
  onOpenReset,
}: RouletteCallerProps) {
  const isFinished = remainingCount === 0 && !isSpinning;
  const progressPct =
    totalCount > 0 ? Math.round((calledCount / totalCount) * 100) : 0;

  return (
    <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#022C70] px-3 py-1 font-mono text-xs font-bold text-white">
            {calledCount} / {totalCount}
          </span>
          <span className="text-xs font-semibold text-slate-500">
            {remainingCount === 0
              ? "Mazo completo cantado"
              : `${remainingCount} cartas restantes sin repetir`}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#D9232E] hover:bg-red-50/40 hover:text-[#D9232E]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Iniciar / Reiniciar Ronda
        </button>
      </div>

      {/* Corporate Progress Bar */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]"
          initial={false}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </div>

      {/* Main Projector Card Showcase */}
      <div className="mt-6 flex min-h-[370px] flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-[#F8FAFC] px-6 py-8 text-center sm:min-h-[420px]">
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
                  ? { opacity: 0.55, scale: 0.94, y: 8 }
                  : { opacity: 0, scale: 0.86, y: 18 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                isSpinning
                  ? { opacity: 0.4, scale: 0.96, y: -8 }
                  : { opacity: 0, scale: 0.95, y: -12 }
              }
              transition={
                isSpinning
                  ? { duration: 0.08 }
                  : { type: "spring", stiffness: 320, damping: 24 }
              }
              className={cn(
                "relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-3xl border bg-white px-8 py-8 shadow-card transition-colors",
                isSpinning
                  ? "border-blue-300 ring-4 ring-blue-100"
                  : "border-slate-200"
              )}
            >
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#022C70] via-[#1D4ED8] to-[#D9232E]" />

              <div className="flex w-full items-center justify-between">
                <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-[#1D4ED8]">
                  #{String(displayedCard.index).padStart(2, "0")}
                </span>
                {isSpinning ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8]">
                    <Sparkles className="h-3.5 w-3.5 animate-spin" />
                    Barajando...
                  </span>
                ) : (
                  <span className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-[#D9232E]">
                    Turno #{calledCount}
                  </span>
                )}
              </div>

              {/* Large 3D Element Image */}
              <div className="my-5 flex items-center justify-center">
                <CardVisual card={displayedCard} size="projector" priority />
              </div>

              <h2 className="text-3xl font-black tracking-tight text-[#022C70] sm:text-4xl">
                {displayedCard.nombre}
              </h2>

              {displayedCard.frase_grito && !isSpinning && (
                <p className="mt-2.5 max-w-sm text-base font-medium text-slate-500">
                  “{displayedCard.frase_grito}”
                </p>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="empty-stage"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-8"
            >
              <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-slate-200 bg-white p-4 shadow-soft">
                <Image
                  src={brand.isotipo}
                  alt="Grupo Tritech"
                  width={72}
                  height={72}
                  className="h-full w-full object-contain"
                />
              </div>
              <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-[#022C70]">
                Lotería Corporativa Lista
              </h2>
              <p className="mt-2 max-w-sm text-sm text-slate-500">
                Presiona el botón principal o la{" "}
                <kbd className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  Barra Espaciadora
                </kbd>{" "}
                para sacar la primera carta sin repetición.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Primary Action CTA */}
      <div className="mt-6 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onSpin}
          disabled={isSpinning || isFinished}
          className={cn(
            "group relative inline-flex w-full max-w-md items-center justify-center gap-3 rounded-2xl px-8 py-4 text-base font-extrabold text-white shadow-sm transition active:scale-[0.985]",
            isFinished
              ? "cursor-not-allowed bg-slate-300 text-slate-600"
              : isSpinning
                ? "cursor-wait bg-[#022C70]"
                : "bg-[#1D4ED8] hover:bg-[#022C70]"
          )}
        >
          <Dices
            className={cn(
              "h-5 w-5 transition-transform",
              isSpinning ? "animate-spin" : "group-hover:rotate-12"
            )}
          />
          <span>
            {isFinished
              ? "Todas las cartas han salido"
              : isSpinning
                ? "Girando ruleta..."
                : "Sacar Nueva Carta"}
          </span>
          {!isSpinning && !isFinished && (
            <kbd className="hidden rounded-lg border border-white/25 bg-white/10 px-2 py-0.5 font-mono text-[11px] font-medium text-blue-100 sm:inline-block">
              Espacio
            </kbd>
          )}
        </button>
      </div>

      {/* Confirmed Winners Podium */}
      {winners.length > 0 && (
        <div className="mt-6 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
            <Trophy className="h-4 w-4 text-amber-600" />
            Podio Oficial Confirmado
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {winners.map((w) => (
              <div
                key={w.place}
                className="flex items-center justify-between rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 shadow-sm"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                    {formatPlaceLabel(w.place)}
                  </span>
                  <p className="truncate text-sm font-extrabold text-slate-900">
                    {w.playerName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {w.department}
                  </p>
                </div>
                <span className="ml-2 shrink-0 rounded-lg bg-[#022C70] px-2 py-1 font-mono text-xs font-bold text-white">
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
