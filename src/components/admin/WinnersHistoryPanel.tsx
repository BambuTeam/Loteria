"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Search, Trash2, Trophy } from "lucide-react";
import { formatWinModeLabel } from "@/lib/gameLogic";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type { HistoricalWinnerItem } from "@/types/game";

interface WinnersHistoryPanelProps {
  winners: HistoricalWinnerItem[];
  onTogglePrizeDelivered: (
    winnerSk: string,
    prizeDelivered: boolean
  ) => Promise<void>;
  onDeleteWinner: (winnerSk: string) => Promise<void>;
  onClearAllWinners: () => Promise<void>;
}

function formatWonTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "--:--";
  }
}

export function WinnersHistoryPanel({
  winners,
  onTogglePrizeDelivered,
  onDeleteWinner,
  onClearAllWinners,
}: WinnersHistoryPanelProps) {
  const [query, setQuery] = useState("");
  const [busySk, setBusySk] = useState<string | null>(null);
  const [confirmDeleteSk, setConfirmDeleteSk] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return winners;
    return winners.filter(
      (w) =>
        w.playerName.toLowerCase().includes(q) ||
        w.department.toLowerCase().includes(q) ||
        String(w.roundNumber).includes(q) ||
        formatCardNumber(w.cartonNumber).includes(q)
    );
  }, [winners, query]);

  const deliveredCount = useMemo(
    () => winners.filter((w) => w.prizeDelivered).length,
    [winners]
  );

  const handleToggle = async (item: HistoricalWinnerItem) => {
    if (busySk || isClearingAll) return;
    setConfirmDeleteSk(null);
    setBusySk(item.SK);
    try {
      await onTogglePrizeDelivered(item.SK, !item.prizeDelivered);
    } finally {
      setBusySk(null);
    }
  };

  const handleConfirmDelete = async (winnerSk: string) => {
    if (busySk || isClearingAll) return;
    setBusySk(winnerSk);
    try {
      await onDeleteWinner(winnerSk);
      setConfirmDeleteSk(null);
    } finally {
      setBusySk(null);
    }
  };

  const handleConfirmClearAll = async () => {
    if (isClearingAll || busySk) return;
    setIsClearingAll(true);
    try {
      await onClearAllWinners();
      setConfirmClearAll(false);
      setConfirmDeleteSk(null);
    } finally {
      setIsClearingAll(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#022C70]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold tracking-[-0.02em] text-slate-900">
              Registro de Ganadores (Historial)
            </h2>
            <p className="text-xs text-slate-500">
              Persistente entre rondas · Control de entrega de premios
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
          <span className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-slate-700">
            Total: {winners.length}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
            Entregados: {deliveredCount}
          </span>
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-800">
            Pendientes: {winners.length - deliveredCount}
          </span>

          {winners.length > 0 &&
            (confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1">
                <span className="text-[11px] font-semibold text-[#D9232E]">
                  ¿Borrar todo?
                </span>
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={handleConfirmClearAll}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#D9232E] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {isClearingAll && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  Sí
                </button>
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:text-slate-900 disabled:opacity-50"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={Boolean(busySk) || isClearingAll}
                onClick={() => {
                  setConfirmDeleteSk(null);
                  setConfirmClearAll(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-[#D9232E] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpiar historial
              </button>
            ))}
        </div>
      </div>

      {/* Search */}
      {winners.length > 0 && (
        <div className="relative mt-4 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, departamento o ronda..."
            className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>
      )}

      {/* Table / Empty State */}
      {filtered.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-600">
            {winners.length === 0
              ? "Aún no hay ganadores registrados"
              : "Sin resultados para tu búsqueda"}
          </p>
          {winners.length === 0 && (
            <p className="mt-1 text-xs text-slate-400">
              Cada ganador confirmado en cualquier ronda quedará archivado aquí de
              forma permanente.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                <th className="py-2.5 pr-4">Ganador</th>
                <th className="py-2.5 pr-4">Departamento</th>
                <th className="py-2.5 pr-4">Ronda</th>
                <th className="py-2.5 pr-4">Modo</th>
                <th className="py-2.5 pr-4">Hora</th>
                <th className="py-2.5 text-right">Premio entregado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const isUpdating = busySk === item.SK;
                return (
                  <tr key={item.SK} className="transition hover:bg-[#F8FAFC]">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-md bg-[#022C70] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white">
                          {formatCardNumber(item.cartonNumber)}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">
                            {item.playerName}
                          </p>
                          <p className="text-[11px] font-medium text-slate-400">
                            {formatPlaceLabel(item.place)}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 pr-4 text-slate-600">
                      {item.department}
                    </td>

                    <td className="py-3.5 pr-4">
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-700">
                        Ronda {item.roundNumber}
                      </span>
                    </td>

                    <td className="py-3.5 pr-4 text-xs font-medium text-slate-600">
                      {item.sourceModule === "RAFFLE"
                        ? `Rifa · ${item.prizeLabel || "Premio"}`
                        : formatWinModeLabel(item.winMode)}
                    </td>

                    <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-slate-500">
                      {formatWonTime(item.wonAt)}
                    </td>

                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.prizeDelivered}
                          disabled={isUpdating || isClearingAll}
                          onClick={() => handleToggle(item)}
                          className={cn(
                            "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50",
                            item.prizeDelivered
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-4 w-4 items-center justify-center rounded border transition",
                              item.prizeDelivered
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 bg-white"
                            )}
                          >
                            {item.prizeDelivered && (
                              <Check className="h-3 w-3 stroke-[3]" />
                            )}
                          </span>
                          {item.prizeDelivered ? "Entregado" : "Pendiente"}
                        </button>

                        {confirmDeleteSk === item.SK ? (
                          <div className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 py-1">
                            <span className="text-[11px] font-semibold text-[#D9232E]">
                              ¿Eliminar?
                            </span>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleConfirmDelete(item.SK)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#D9232E] px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                            >
                              {isUpdating ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                "Sí"
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => setConfirmDeleteSk(null)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:text-slate-900"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busySk) || isClearingAll}
                            onClick={() => {
                              setConfirmClearAll(false);
                              setConfirmDeleteSk(item.SK);
                            }}
                            title="Eliminar registro de ganador"
                            aria-label={`Eliminar registro de ${item.playerName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-[#D9232E] disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
