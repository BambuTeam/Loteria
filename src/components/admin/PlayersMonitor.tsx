"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  Eye,
  Loader2,
  Search,
  Trophy,
  UserX,
  Users,
} from "lucide-react";
import { evaluateLocalWinReadiness } from "@/lib/gameLogic";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type { PlayerItem, WinMode, WinnerEntry } from "@/types/game";

interface PlayersMonitorProps {
  players: PlayerItem[];
  winners: WinnerEntry[];
  winMode: WinMode;
  onInspectPlayer: (player: PlayerItem) => void;
  onRemovePlayer?: (player: PlayerItem) => Promise<void>;
  compact?: boolean;
  onViewAll?: () => void;
}

export function PlayersMonitor({
  players,
  winners,
  winMode,
  onInspectPlayer,
  onRemovePlayer,
  compact = false,
  onViewAll,
}: PlayersMonitorProps) {
  const [query, setQuery] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleConfirmRemove = async (player: PlayerItem) => {
    if (!onRemovePlayer || removingId) return;
    setRemovingId(player.playerId);
    try {
      await onRemovePlayer(player);
      setConfirmRemoveId(null);
    } finally {
      setRemovingId(null);
    }
  };

  const winnerByPlayerId = useMemo(() => {
    const map = new Map<string, WinnerEntry>();
    for (const w of winners) {
      map.set(w.playerId, w);
    }
    return map;
  }, [winners]);

  const sortedPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? players.filter(
          (p) =>
            p.playerName.toLowerCase().includes(q) ||
            p.department.toLowerCase().includes(q) ||
            formatCardNumber(p.cartonNumber).includes(q) ||
            String(p.cartonNumber).includes(q)
        )
      : players;

    return [...filtered].sort((a, b) => {
      const diff = b.markedIds.length - a.markedIds.length;
      if (diff !== 0) return diff;
      return a.cartonNumber - b.cartonNumber;
    });
  }, [players, query]);

  const visiblePlayers = compact ? sortedPlayers.slice(0, 8) : sortedPlayers;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8]">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold tracking-[-0.01em] tabular-nums text-slate-900">
              Jugadores Activos en esta Ronda ({players.length})
            </h3>
            <p className="text-xs text-slate-500">
              Nombre, área y cartón 3×3 en tiempo real
            </p>
          </div>
        </div>

        {compact && onViewAll && players.length > 0 && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-bold text-[#1D4ED8] underline-offset-4 hover:underline"
          >
            Ver todos
          </button>
        )}
      </div>

      {!compact && (
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, área o #cartón..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>
      )}

      {visiblePlayers.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <p className="text-sm font-semibold text-slate-500">
            {players.length === 0
              ? "Esperando participantes..."
              : "No hay coincidencias con tu búsqueda"}
          </p>
          {players.length === 0 && (
            <p className="mt-1 text-xs text-slate-400">
              Proyecta o comparte el QR para que escaneen y reciban su cartón 3×3.
            </p>
          )}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {visiblePlayers.map((player) => {
            const marks = player.markedIds.length;
            const pct = Math.min(100, Math.round((marks / 9) * 100));
            const win = winnerByPlayerId.get(player.playerId);
            const readiness = evaluateLocalWinReadiness(
              player.board,
              player.markedIds,
              winMode
            );

            return (
              <li
                key={player.playerId}
                className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                    <span className="rounded-md bg-[#022C70] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white">
                      {formatCardNumber(player.cartonNumber)}
                    </span>
                    <span className="truncate font-display text-sm font-bold tracking-[-0.01em] text-slate-900">
                      {player.playerName}
                    </span>
                    {win && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <Trophy className="h-3 w-3" />
                        {formatPlaceLabel(win.place)}
                      </span>
                    )}
                  </div>

                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Building2 className="h-3 w-3 text-slate-400" />
                    {player.department}
                  </p>

                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          readiness.isReady
                            ? "bg-emerald-500"
                            : marks >= 7
                              ? "bg-[#D9232E]"
                              : "bg-[#1D4ED8]"
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span
                      className={cn(
                        "w-16 text-right font-mono text-[11px] font-bold tabular-nums",
                        readiness.isReady ? "text-emerald-600" : "text-slate-500"
                      )}
                    >
                      {readiness.progressText}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(player)}
                    title="Auditar cartón 3x3 de este jugador"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                  >
                    <Eye className="h-4 w-4" />
                  </button>

                  {onRemovePlayer &&
                    (confirmRemoveId === player.playerId ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                        <span className="text-[11px] font-semibold text-[#D9232E]">
                          ¿Cerrar?
                        </span>
                        <button
                          type="button"
                          disabled={removingId === player.playerId}
                          onClick={() => handleConfirmRemove(player)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#D9232E] px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                        >
                          {removingId === player.playerId ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            "Sí"
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={removingId === player.playerId}
                          onClick={() => setConfirmRemoveId(null)}
                          className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:text-slate-900"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(removingId)}
                        onClick={() => setConfirmRemoveId(player.playerId)}
                        title="Cerrar sesión / Eliminar jugador"
                        aria-label={`Cerrar sesión y eliminar a ${player.playerName}`}
                        className={cn(
                          "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-[#D9232E] disabled:opacity-50",
                          compact ? "w-8" : "px-2.5 text-xs font-semibold"
                        )}
                      >
                        <UserX className="h-3.5 w-3.5" />
                        {!compact && (
                          <span className="hidden sm:inline">Cerrar sesión</span>
                        )}
                      </button>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {compact && sortedPlayers.length > visiblePlayers.length && onViewAll && (
        <button
          type="button"
          onClick={onViewAll}
          className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-[#022C70] hover:bg-slate-100"
        >
          Ver los {sortedPlayers.length} jugadores →
        </button>
      )}
    </div>
  );
}
