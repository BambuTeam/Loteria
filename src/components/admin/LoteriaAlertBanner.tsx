"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { evaluatePlayerAudit } from "@/lib/gameLogic";
import { cn, formatCardNumber } from "@/lib/utils";
import type { LoteriaCard, PlayerItem, WinMode } from "@/types/game";

interface LoteriaAlertBannerProps {
  pendingClaims: PlayerItem[];
  calledCards: string[];
  deck: LoteriaCard[];
  winMode: WinMode;
  onAuditClaim: (player: PlayerItem) => void;
}

export function LoteriaAlertBanner({
  pendingClaims,
  calledCards,
  deck,
  winMode,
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

  const isValid = Boolean(primary?.claimValid && liveAudit?.isValidLoteria);

  return (
    <AnimatePresence>
      {primary && liveAudit && (
        <motion.div
          key={primary.playerId}
          initial={{ opacity: 0, y: -24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className={cn(
            "mb-5 overflow-hidden rounded-2xl border-2 p-4 shadow-card",
            isValid
              ? "border-emerald-500 bg-gradient-to-r from-emerald-50 via-white to-blue-50"
              : "border-[#D9232E] bg-gradient-to-r from-red-50 via-white to-amber-50"
          )}
          role="alert"
          aria-live="assertive"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <motion.div
                animate={{ rotate: [-10, 10, -10, 10, 0] }}
                transition={{ repeat: Infinity, repeatDelay: 1.4, duration: 0.6 }}
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm",
                  isValid ? "bg-emerald-600" : "bg-[#D9232E]"
                )}
              >
                <BellRing className="h-6 w-6" />
              </motion.div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white",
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

                  {primary.department && (
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      {primary.department}
                    </span>
                  )}

                  {extraCount > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#022C70] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      +{extraCount} en espera
                    </span>
                  )}
                </div>

                <p className="mt-1 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  ¡{primary.playerName} (Cartón{" "}
                  {formatCardNumber(primary.cartonNumber)}) ha cantado LOTERÍA!
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onAuditClaim(primary)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#022C70] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.98]"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Auditar Cartón 3×3
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
