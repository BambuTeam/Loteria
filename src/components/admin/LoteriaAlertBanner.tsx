"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { evaluatePlayerAudit, findPriorWinsForPlayer } from "@/lib/gameLogic";
import { cn, formatCardNumber } from "@/lib/utils";
import type {
  HistoricalWinnerItem,
  LoteriaCard,
  PlayerItem,
  WinMode,
} from "@/types/game";

interface LoteriaAlertBannerProps {
  pendingClaims: PlayerItem[];
  calledCards: string[];
  deck: LoteriaCard[];
  winMode: WinMode;
  historicalWinners: HistoricalWinnerItem[];
  onAuditClaim: (player: PlayerItem) => void;
}

export function LoteriaAlertBanner({
  pendingClaims,
  calledCards,
  deck,
  winMode,
  historicalWinners,
  onAuditClaim,
}: LoteriaAlertBannerProps) {
  const primary = pendingClaims[0];
  const extraCount = pendingClaims.length - 1;

  const liveAudit = primary
    ? evaluatePlayerAudit({
        board: primary.board,
        markedIds: primary.markedIds,
        calledCards,
        deck,
        winMode,
      })
    : null;

  const priorWins = primary
    ? findPriorWinsForPlayer(primary, historicalWinners)
    : [];

  const isValid = Boolean(primary?.claimValid && liveAudit?.isValidLoteria);

  return (
    <AnimatePresence>
      {primary && liveAudit && (
        <motion.div
          key={primary.playerId}
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ type: "spring", stiffness: 340, damping: 28 }}
          className={cn(
            "mb-5 overflow-hidden rounded-2xl border bg-white p-4 shadow-card",
            isValid ? "border-emerald-300" : "border-red-300"
          )}
          role="alert"
          aria-live="assertive"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5 sm:items-center">
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white",
                  isValid ? "bg-emerald-600" : "bg-[#D9232E]"
                )}
              >
                <BellRing className="h-5 w-5" />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white",
                      isValid ? "bg-emerald-600" : "bg-[#D9232E]"
                    )}
                  >
                    {isValid ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {liveAudit.verdictLabel}
                  </span>

                  {priorWins.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      YA GANÓ ANTERIORMENTE (Ronda #
                      {priorWins.map((w) => w.roundNumber).join(", #")})
                    </span>
                  )}

                  {extraCount > 0 && (
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                      1.º en cantar · +{extraCount} después
                    </span>
                  )}
                </div>

                <p className="mt-1 text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {primary.playerName} · {primary.department} · Cartón{" "}
                  <span className="font-mono tabular-nums">
                    {formatCardNumber(primary.cartonNumber)}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onAuditClaim(primary)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#022C70] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
            >
              <ShieldCheck className="h-4 w-4" />
              Auditar cartón
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
