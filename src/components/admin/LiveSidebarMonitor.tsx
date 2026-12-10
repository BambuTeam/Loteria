"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  Check,
  Eye,
  Loader2,
  Search,
  Settings,
  Trash2,
  Trophy,
  UserX,
  Users,
} from "lucide-react";
import { evaluateLocalWinReadiness, formatWinModeLabel } from "@/lib/gameLogic";
import { TEAM_THEMES } from "@/lib/partyDefaults";
import { cn, formatCardNumber, formatPlaceLabel } from "@/lib/utils";
import type {
  ActiveModule,
  HistoricalWinnerItem,
  PlayerItem,
  WinMode,
  WinnerEntry,
} from "@/types/game";

interface LiveSidebarMonitorProps {
  activeModule: ActiveModule;
  players: PlayerItem[];
  roundWinners: WinnerEntry[];
  historicalWinners: HistoricalWinnerItem[];
  winMode: WinMode;
  onInspectPlayer: (player: PlayerItem) => void;
  onRemovePlayer: (player: PlayerItem) => Promise<void>;
  onTogglePrizeEligibility: (
    player: PlayerItem,
    prizeEligible: boolean
  ) => Promise<void>;
  onTogglePrizeDelivered: (
    winnerSk: string,
    prizeDelivered: boolean
  ) => Promise<void>;
  onDeleteWinner: (winnerSk: string) => Promise<void>;
  onClearAllWinners: () => Promise<void>;
}

function formatWonTime(isoString: string): string {
  try {
    return new Date(isoString).toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "--:--";
  }
}

export function LiveSidebarMonitor({
  activeModule,
  players,
  roundWinners,
  historicalWinners,
  winMode,
  onInspectPlayer,
  onRemovePlayer,
  onTogglePrizeEligibility,
  onTogglePrizeDelivered,
  onDeleteWinner,
  onClearAllWinners,
}: LiveSidebarMonitorProps) {
  const [sidebarTab, setSidebarTab] = useState<"players" | "winners">("players");
  const [query, setQuery] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [showEligibilityControls, setShowEligibilityControls] = useState(false);
  const [togglingEligibilityId, setTogglingEligibilityId] = useState<string | null>(
    null
  );

  const [busyWinnerSk, setBusyWinnerSk] = useState<string | null>(null);
  const [confirmDeleteSk, setConfirmDeleteSk] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const winnerByPlayerId = useMemo(() => {
    const map = new Map<string, WinnerEntry>();
    for (const w of roundWinners) map.set(w.playerId, w);
    return map;
  }, [roundWinners]);

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? players.filter(
          (p) =>
            p.playerName.toLowerCase().includes(q) ||
            p.department.toLowerCase().includes(q) ||
            formatCardNumber(p.cartonNumber).includes(q) ||
            String(p.cartonNumber).includes(q) ||
            (p.teamNumber ? `equipo ${p.teamNumber}`.includes(q) : false)
        )
      : players;

    return [...list].sort((a, b) => {
      if (activeModule === "LOTERIA") {
        const diff = b.markedIds.length - a.markedIds.length;
        if (diff !== 0) return diff;
      }
      return (b.joinedAt ?? 0) - (a.joinedAt ?? 0);
    });
  }, [players, query, activeModule]);

  const filteredWinners = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return historicalWinners;
    return historicalWinners.filter(
      (w) =>
        w.playerName.toLowerCase().includes(q) ||
        w.department.toLowerCase().includes(q) ||
        (w.prizeLabel ?? "").toLowerCase().includes(q) ||
        String(w.roundNumber).includes(q)
    );
  }, [historicalWinners, query]);

  const handleConfirmRemove = async (player: PlayerItem) => {
    if (removingId) return;
    setRemovingId(player.playerId);
    try {
      await onRemovePlayer(player);
      setConfirmRemoveId(null);
    } finally {
      setRemovingId(null);
    }
  };

  const handleToggleEligibility = async (player: PlayerItem) => {
    if (togglingEligibilityId) return;
    const nextValue = player.prizeEligible === false;
    setTogglingEligibilityId(player.playerId);
    try {
      await onTogglePrizeEligibility(player, nextValue);
    } finally {
      setTogglingEligibilityId(null);
    }
  };

  const handleTogglePrize = async (item: HistoricalWinnerItem) => {
    if (busyWinnerSk || isClearingAll) return;
    setConfirmDeleteSk(null);
    setBusyWinnerSk(item.SK);
    try {
      await onTogglePrizeDelivered(item.SK, !item.prizeDelivered);
    } finally {
      setBusyWinnerSk(null);
    }
  };

  const handleConfirmDeleteWinner = async (sk: string) => {
    if (busyWinnerSk || isClearingAll) return;
    setBusyWinnerSk(sk);
    try {
      await onDeleteWinner(sk);
      setConfirmDeleteSk(null);
    } finally {
      setBusyWinnerSk(null);
    }
  };

  const handleConfirmClearAll = async () => {
    if (isClearingAll || busyWinnerSk) return;
    setIsClearingAll(true);
    try {
      await onClearAllWinners();
      setConfirmClearAll(false);
    } finally {
      setIsClearingAll(false);
    }
  };

  return (
    <aside className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-soft lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6.5rem)]">
      {/* Clean 2-Tab Segmented Header */}
      <div className="shrink-0 border-b border-slate-100 p-4">
        <div className="grid grid-cols-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setSidebarTab("players");
              setQuery("");
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-display font-bold transition",
              sidebarTab === "players"
                ? "bg-white text-[#022C70] shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Conectados
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-700">
              {players.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarTab("winners");
              setQuery("");
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-display font-bold transition",
              sidebarTab === "winners"
                ? "bg-white text-[#022C70] shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            )}
          >
            <Trophy className="h-3.5 w-3.5" />
            Ganadores
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-700">
              {historicalWinners.length}
            </span>
          </button>
        </div>

        {/* Search Input + Neutral Discreet Settings Icon */}
        <div className="mt-3 flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                sidebarTab === "players"
                  ? "Buscar participante o área..."
                  : "Buscar ganador o premio..."
              }
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          {sidebarTab === "players" && (
            <button
              type="button"
              onClick={() => setShowEligibilityControls((prev) => !prev)}
              aria-label="Opciones de vista"
              aria-pressed={showEligibilityControls}
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition",
                showEligibilityControls
                  ? "bg-slate-100 text-slate-600"
                  : "text-slate-300 hover:bg-slate-50 hover:text-slate-500"
              )}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {sidebarTab === "players" ? (
          filteredPlayers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-10 text-center">
              <p className="text-xs font-semibold text-slate-600">
                {players.length === 0
                  ? "Esperando participantes..."
                  : "Sin coincidencias"}
              </p>
              {players.length === 0 && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Abre &ldquo;QR de Acceso&rdquo; o proyecta la sala para que se unan.
                </p>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredPlayers.map((player) => {
                const win = winnerByPlayerId.get(player.playerId);
                const readiness = evaluateLocalWinReadiness(
                  player.board,
                  player.markedIds,
                  winMode
                );
                const pct = Math.min(
                  100,
                  Math.round((player.markedIds.length / 9) * 100)
                );

                return (
                  <li
                    key={player.playerId}
                    className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            player.prizeEligible === false
                              ? "bg-slate-300"
                              : "bg-emerald-500"
                          )}
                        />
                        <span className="rounded bg-[#022C70] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white">
                          {formatCardNumber(player.cartonNumber)}
                        </span>
                        <span
                          onDoubleClick={() =>
                            setShowEligibilityControls((prev) => !prev)
                          }
                          className="truncate font-display text-xs font-bold text-slate-900 select-none"
                        >
                          {player.playerName}
                        </span>
                        {player.teamNumber && (
                          <span
                            className={cn(
                              "shrink-0 rounded-md px-1.5 py-0.5 font-display text-[10px] font-bold text-white",
                              TEAM_THEMES[player.teamNumber].solidBg
                            )}
                          >
                            Eq. #{player.teamNumber}
                          </span>
                        )}
                        {win && (
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                      </div>

                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                          {player.department}
                        </span>
                        {activeModule === "LOTERIA" && (
                          <span
                            className={cn(
                              "ml-auto shrink-0 font-mono text-[10px] font-bold tabular-nums",
                              readiness.isReady
                                ? "text-emerald-600"
                                : "text-slate-400"
                            )}
                          >
                            {readiness.progressText}
                          </span>
                        )}
                      </div>

                      {activeModule === "LOTERIA" && (
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-300",
                              readiness.isReady
                                ? "bg-emerald-500"
                                : "bg-[#1D4ED8]"
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {showEligibilityControls && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={player.prizeEligible !== false}
                          aria-label={player.playerName}
                          disabled={togglingEligibilityId === player.playerId}
                          onClick={() => handleToggleEligibility(player)}
                          className={cn(
                            "relative inline-flex h-5 w-8 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
                            player.prizeEligible === false
                              ? "bg-slate-200"
                              : "bg-[#1D4ED8]"
                          )}
                        >
                          <span
                            className={cn(
                              "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform",
                              player.prizeEligible === false
                                ? "translate-x-0.5"
                                : "translate-x-4"
                            )}
                          />
                        </button>
                      )}

                      {activeModule === "LOTERIA" && (
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(player)}
                          title="Auditar cartón 3×3"
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {confirmRemoveId === player.playerId ? (
                        <div className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-1.5 py-0.5">
                          <button
                            type="button"
                            disabled={removingId === player.playerId}
                            onClick={() => handleConfirmRemove(player)}
                            className="rounded bg-[#C8102E] px-1.5 py-0.5 text-[10px] font-bold text-white"
                          >
                            {removingId === player.playerId ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              "Sí"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(removingId)}
                          onClick={() => setConfirmRemoveId(player.playerId)}
                          title="Cerrar sesión individual"
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E]"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <div>
            {historicalWinners.length > 0 && (
              <div className="mb-3 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold tabular-nums text-slate-500">
                  {historicalWinners.filter((w) => w.prizeDelivered).length}/
                  {historicalWinners.length} entregados
                </span>
                {confirmClearAll ? (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-0.5">
                    <span className="font-semibold text-[#C8102E]">
                      ¿Borrar?
                    </span>
                    <button
                      type="button"
                      disabled={isClearingAll}
                      onClick={handleConfirmClearAll}
                      className="rounded bg-[#C8102E] px-1.5 py-0.5 font-bold text-white"
                    >
                      Sí
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="rounded bg-white px-1.5 py-0.5 font-semibold text-slate-600"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="font-semibold text-slate-400 transition hover:text-[#C8102E]"
                  >
                    Limpiar todo
                  </button>
                )}
              </div>
            )}

            {filteredWinners.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-10 text-center">
                <p className="text-xs font-semibold text-slate-600">
                  {historicalWinners.length === 0
                    ? "Aún no hay ganadores"
                    : "Sin resultados"}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Los premios de Lotería y Rifa se registran aquí automáticamente.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {filteredWinners.map((item) => {
                  const isBusy = busyWinnerSk === item.SK;
                  return (
                    <li
                      key={item.SK}
                      className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white",
                                item.sourceModule === "GUESS_SONG"
                                  ? "bg-[#D97706]"
                                  : "bg-[#022C70]"
                              )}
                            >
                              {item.sourceModule === "GUESS_SONG"
                                ? `${item.place}°`
                                : formatCardNumber(item.cartonNumber)}
                            </span>
                            <p className="truncate font-display text-xs font-bold text-slate-900">
                              {item.playerName}
                            </p>
                          </div>
                          <p className="mt-1 truncate text-[11px] text-slate-500">
                            {item.sourceModule === "GUESS_SONG"
                              ? `${item.prizeLabel || "Adivina la Canción"} · ${item.department}`
                              : item.sourceModule === "RAFFLE"
                                ? `${item.department} · Rifa: ${item.prizeLabel || "Premio"}`
                                : `${item.department} · ${formatPlaceLabel(item.place)} · ${formatWinModeLabel(item.winMode)} · R${item.roundNumber}`}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                          {formatWonTime(item.wonAt)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.prizeDelivered}
                          disabled={isBusy || isClearingAll}
                          onClick={() => handleTogglePrize(item)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                            item.prizeDelivered
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-3.5 w-3.5 items-center justify-center rounded border",
                              item.prizeDelivered
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 bg-white"
                            )}
                          >
                            {item.prizeDelivered && (
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            )}
                          </span>
                          {item.prizeDelivered ? "Entregado" : "Pendiente"}
                        </button>

                        {confirmDeleteSk === item.SK ? (
                          <div className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-1.5 py-0.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmDeleteWinner(item.SK)}
                              className="rounded bg-[#C8102E] px-1.5 py-0.5 text-[10px] font-bold text-white"
                            >
                              Sí
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSk(null)}
                              className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busyWinnerSk) || isClearingAll}
                            onClick={() => setConfirmDeleteSk(item.SK)}
                            title="Eliminar registro"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
