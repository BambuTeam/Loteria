"use client";

import { useMemo, useState } from "react";
import { Grid3X3, History } from "lucide-react";
import { CardVisual } from "@/components/CardVisual";
import { buildCardMap } from "@/lib/gameLogic";
import { cn } from "@/lib/utils";
import type { LoteriaCard } from "@/types/game";

interface HistoryAndMasterBoardProps {
  deck: LoteriaCard[];
  calledCards: string[];
  currentCardId: string | null;
}

export function HistoryAndMasterBoard({
  deck,
  calledCards,
  currentCardId,
}: HistoryAndMasterBoardProps) {
  const [view, setView] = useState<"both" | "history" | "master">("both");

  const cardMap = useMemo(() => buildCardMap(deck), [deck]);
  const calledSet = useMemo(() => new Set(calledCards), [calledCards]);
  const calledOrder = useMemo(() => {
    const map = new Map<string, number>();
    calledCards.forEach((id, idx) => map.set(id, idx + 1));
    return map;
  }, [calledCards]);

  const recentFirst = useMemo(() => [...calledCards].reverse(), [calledCards]);

  return (
    <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            Historial Visual y Tablero Maestro
          </h3>
          <p className="text-xs text-slate-500">
            Orden cronológico oficial y mapa de los {deck.length} elementos
            corporativos
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setView("both")}
            className={cn(
              "rounded-lg px-2.5 py-1 transition",
              view === "both"
                ? "bg-white text-[#022C70] shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            Todo
          </button>
          <button
            type="button"
            onClick={() => setView("history")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition",
              view === "history"
                ? "bg-white text-[#022C70] shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            <History className="h-3.5 w-3.5" />
            Historial
          </button>
          <button
            type="button"
            onClick={() => setView("master")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition",
              view === "master"
                ? "bg-white text-[#022C70] shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Tablero ({calledCards.length}/{deck.length})
          </button>
        </div>
      </div>

      {/* Chronological Strip */}
      {(view === "both" || view === "history") && (
        <div className="mt-5">
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Cartas Cantadas (más reciente primero)
          </p>
          {recentFirst.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-6 text-center text-xs text-slate-400">
              Aún no ha salido ninguna carta en esta ronda.
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {recentFirst.map((cardId) => {
                const card = cardMap.get(cardId);
                if (!card) return null;
                const turn = calledOrder.get(cardId);
                const isLatest = cardId === currentCardId;

                return (
                  <div
                    key={cardId}
                    className={cn(
                      "flex w-32 shrink-0 flex-col items-center rounded-2xl border-2 p-3 text-center transition",
                      isLatest
                        ? "border-[#D9232E] bg-red-50/40 shadow-sm"
                        : "border-slate-200 bg-slate-50/70"
                    )}
                  >
                    <span
                      className={cn(
                        "self-start rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold",
                        isLatest
                          ? "bg-[#D9232E] text-white"
                          : "bg-white text-slate-500"
                      )}
                    >
                      #{turn}
                    </span>
                    <div className="my-2">
                      <CardVisual card={card} size="sm" />
                    </div>
                    <span className="line-clamp-2 text-[11px] font-bold leading-tight text-slate-900">
                      {card.nombre}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Master Grid of All /elementos Cards */}
      {(view === "both" || view === "master") && (
        <div className="mt-6">
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Tablero Maestro ({calledCards.length} de {deck.length} cantadas)
          </p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {deck.map((card) => {
              const isCalled = calledSet.has(card.id);
              const isLatest = card.id === currentCardId;
              const turn = calledOrder.get(card.id);

              return (
                <div
                  key={card.id}
                  title={`${card.nombre}${turn ? ` — Turno #${turn}` : " — Pendiente"}`}
                  className={cn(
                    "relative flex flex-col items-center justify-center rounded-2xl border-2 px-2 py-2.5 text-center transition",
                    isLatest
                      ? "border-[#D9232E] bg-red-50/60 ring-2 ring-red-500/25"
                      : isCalled
                        ? "border-[#1D4ED8] bg-blue-50/70 shadow-sm"
                        : "border-slate-200/70 bg-slate-50/60 opacity-45 grayscale"
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-2 top-1.5 font-mono text-[9px] font-bold",
                      isLatest
                        ? "text-[#D9232E]"
                        : isCalled
                          ? "text-[#1D4ED8]"
                          : "text-slate-400"
                    )}
                  >
                    {String(card.index).padStart(2, "0")}
                  </span>
                  {turn && (
                    <span className="absolute right-1.5 top-1.5 rounded bg-[#022C70] px-1 font-mono text-[8px] font-bold text-white">
                      T{turn}
                    </span>
                  )}
                  <div className="mt-3">
                    <CardVisual card={card} size="sm" />
                  </div>
                  <span className="mt-1.5 line-clamp-2 w-full text-[10px] font-bold leading-tight text-slate-900">
                    {card.nombre}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
