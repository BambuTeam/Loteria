"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  Check,
  Gift,
  HelpCircle,
  Loader2,
  Lock,
  Sparkles,
  Ticket,
  Trophy,
  X,
} from "lucide-react";
import { ConnectionBadge, type PollingStatus } from "@/components/ConnectionBadge";
import { fireWinnerConfetti } from "@/lib/confetti";
import { playWinnerFanfare, triggerHaptic } from "@/lib/sound";
import { cn, formatCardNumber } from "@/lib/utils";
import {
  ALLOWED_REACTION_EMOJIS,
  type ActiveModule,
  type BrandAssets,
  type GameStateResponse,
  type PartyModulesState,
  type ReactionEmoji,
  type StorageBackendMode,
  type StoredPlayerSession,
} from "@/types/game";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;
const OPTION_COLORS = [
  "bg-[#022C70] text-white",
  "bg-[#1D4ED8] text-white",
  "bg-[#C8102E] text-white",
  "bg-amber-600 text-white",
] as const;

interface PartyModulePlayerViewProps {
  brand: BrandAssets;
  session: StoredPlayerSession;
  activeModule: Exclude<ActiveModule, "LOTERIA">;
  modules: PartyModulesState;
  connectionStatus: PollingStatus;
  storageMode: StorageBackendMode;
  onSyncState: (next: GameStateResponse) => void;
  onSendReaction: (emoji: ReactionEmoji) => Promise<boolean>;
}

export function PartyModulePlayerView({
  brand,
  session,
  activeModule,
  modules,
  connectionStatus,
  storageMode,
  onSyncState,
  onSendReaction,
}: PartyModulePlayerViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [reactionCooldownUntil, setReactionCooldownUntil] = useState(0);
  const [cooldownSeq, setCooldownSeq] = useState(0);
  const [lastSentEmoji, setLastSentEmoji] = useState<ReactionEmoji | null>(null);
  const reactionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalError(null);
  }, [activeModule]);

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current) {
        window.clearTimeout(reactionTimerRef.current);
      }
    };
  }, []);

  const isReactionCoolingDown = reactionCooldownUntil > Date.now();

  const callModuleApi = async (payload: Record<string, unknown>) => {
    setLocalError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/game/module", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          gameId: session.gameId,
          playerId: session.playerId,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        state?: GameStateResponse;
      };
      if (!res.ok) {
        throw new Error(json.error || "No se pudo registrar tu acción.");
      }
      if (json.state) onSyncState(json.state);
      return true;
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Error de conexión. Intenta de nuevo."
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleReactionTap = async (emoji: ReactionEmoji) => {
    const now = Date.now();
    if (now < reactionCooldownUntil) return;
    if (typeof navigator !== "undefined") navigator.vibrate?.(15);
    setLastSentEmoji(emoji);
    setCooldownSeq((c) => c + 1);
    setReactionCooldownUntil(now + 3000);
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setReactionCooldownUntil(0);
      setLastSentEmoji(null);
    }, 3000);
    await onSendReaction(emoji);
  };

  const moduleBadgeLabel =
    activeModule === "TRIVIA"
      ? "Trivia en Vivo"
      : activeModule === "BUZZER"
        ? "Timbre Rápido"
        : activeModule === "POLL"
          ? "Votación"
          : "Rifa en Vivo";

  const contextualGuide =
    activeModule === "TRIVIA"
      ? modules.trivia.status === "IDLE"
        ? "Mira la pantalla principal · El animador iniciará pronto"
        : "Responde rápido para ganar más puntos"
      : activeModule === "BUZZER"
        ? modules.buzzer.status === "LOCKED"
          ? "Mira la pantalla principal · Espera la señal para tocar"
          : "¡Toca el botón apenas sepas la respuesta!"
        : activeModule === "POLL"
          ? modules.poll.status === "OPEN"
            ? "Elige tu opción en 1 toque"
            : "Votación cerrada · Mira los resultados en pantalla"
          : "Mira la pantalla principal · Tu boleto está participando";

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC] select-none">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#022C70] via-[#D4AF37] to-[#C8102E]" />

      {/* Shared Corporate Player Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-md px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand.officialLogo}
                alt="Grupo Tritech"
                className="h-6 w-auto object-contain"
              />
              <div className="h-5 w-px bg-slate-200" />
              <Image
                src={brand.anniversarySeal}
                alt="50+ años"
                width={26}
                height={26}
                className="h-6 w-6 object-contain"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#022C70] px-2 py-0.5 font-display text-[11px] font-bold text-white">
                {moduleBadgeLabel}
              </span>
              <ConnectionBadge
                status={connectionStatus}
                storageMode={storageMode}
                compact
              />
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold tracking-[-0.02em] text-slate-900">
                {session.playerName}
              </p>
              <p className="truncate text-xs text-slate-500">
                {session.department} · Boleto {formatCardNumber(session.cartonNumber)}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-5">
        {/* Contextual 1-Line Guidance Pill */}
        <div className="mb-3 flex justify-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D4ED8]" />
            <span>{contextualGuide}</span>
          </div>
        </div>

        {localError && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#C8102E]">
            {localError}
          </div>
        )}

        {activeModule === "TRIVIA" && (
          <TriviaPlayerControl
            session={session}
            modules={modules}
            submitting={submitting}
            onAnswer={(optionIndex) =>
              callModuleApi({ action: "TRIVIA_ANSWER", optionIndex })
            }
          />
        )}

        {activeModule === "BUZZER" && (
          <BuzzerPlayerControl
            session={session}
            modules={modules}
            submitting={submitting}
            onPress={() => callModuleApi({ action: "BUZZER_PRESS" })}
          />
        )}

        {activeModule === "POLL" && (
          <PollPlayerControl
            session={session}
            modules={modules}
            submitting={submitting}
            onVote={(optionKey) =>
              callModuleApi({ action: "POLL_VOTE", optionKey })
            }
          />
        )}

        {activeModule === "RAFFLE" && (
          <RafflePlayerTicket
            brand={brand}
            session={session}
            modules={modules}
          />
        )}

        {/* Shared Live Reactions Bar */}
        <div className="mt-5 flex items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white px-3 py-2 shadow-soft">
          <div className="flex items-center gap-1.5">
            {isReactionCoolingDown ? (
              <svg
                key={`cd-${cooldownSeq}`}
                viewBox="0 0 24 24"
                className="h-4 w-4 -rotate-90 text-[#1D4ED8]"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="2.5"
                />
                <motion.circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={56.55}
                  initial={{ strokeDashoffset: 0 }}
                  animate={{ strokeDashoffset: 56.55 }}
                  transition={{ duration: 3, ease: "linear" }}
                />
              </svg>
            ) : (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Reacción
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {ALLOWED_REACTION_EMOJIS.map((emoji) => {
              const isJustSent = isReactionCoolingDown && lastSentEmoji === emoji;
              return (
                <motion.button
                  key={emoji}
                  type="button"
                  disabled={isReactionCoolingDown}
                  whileTap={isReactionCoolingDown ? undefined : { scale: 0.86 }}
                  onClick={() => handleReactionTap(emoji)}
                  aria-label={`Enviar reacción ${emoji}`}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-xl border text-lg transition",
                    isJustSent
                      ? "border-[#D4AF37] bg-amber-50 scale-105"
                      : isReactionCoolingDown
                        ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-45"
                        : "border-slate-200/80 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white"
                  )}
                >
                  {emoji}
                </motion.button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}

// ============================================================================
// 1. TRIVIA PLAYER
// ============================================================================

function TriviaPlayerControl({
  session,
  modules,
  submitting,
  onAnswer,
}: {
  session: StoredPlayerSession;
  modules: PartyModulesState;
  submitting: boolean;
  onAnswer: (idx: number) => Promise<boolean>;
}) {
  const { trivia } = modules;
  const question = trivia.questions[trivia.currentQuestionIndex] ?? null;
  const myAnswer = question
    ? trivia.answersByQuestion[question.id]?.[session.playerId] ?? null
    : null;
  const myScore = trivia.scores[session.playerId];
  const [optimisticOption, setOptimisticOption] = useState<number | null>(null);

  useEffect(() => {
    setOptimisticOption(null);
  }, [question?.id, trivia.questionStartedAt]);

  const myRank = useMemo(() => {
    const sorted = Object.values(trivia.scores).sort(
      (a, b) => b.points - a.points
    );
    const idx = sorted.findIndex((s) => s.playerId === session.playerId);
    return idx >= 0 ? idx + 1 : null;
  }, [trivia.scores, session.playerId]);

  if (trivia.status === "LEADERBOARD") {
    return (
      <div className="rounded-3xl border border-[#D4AF37]/50 bg-white p-7 text-center shadow-card">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#022C70] text-[#F3D57C]">
          <Trophy className="h-7 w-7" />
        </div>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Tabla de Posiciones
        </p>
        <h2 className="mt-1 font-display text-3xl font-extrabold tabular-nums tracking-[-0.03em] text-slate-900">
          {myScore?.points ?? 0} pts
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {myRank ? `Vas en el lugar #${myRank}` : "Participa en la siguiente pregunta"} ·{" "}
          {myScore?.correctCount ?? 0} aciertos
        </p>
      </div>
    );
  }

  if (trivia.status === "IDLE" || !question) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
          <HelpCircle className="h-7 w-7" />
        </div>
        <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.02em] text-slate-900">
          Atento a la pantalla
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          La siguiente pregunta de Trivia comenzará en un momento.
        </p>
      </div>
    );
  }

  const chosenIdx = myAnswer?.optionIndex ?? optimisticOption;
  const isReveal = trivia.status === "REVEAL";

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          <span>
            Pregunta {trivia.currentQuestionIndex + 1}/{trivia.questions.length}
          </span>
          <span className="font-display font-bold tabular-nums text-[#022C70]">
            {myScore?.points ?? 0} pts
          </span>
        </div>
        <h2 className="mt-2 font-display text-lg font-bold leading-snug tracking-[-0.02em] text-slate-900">
          {question.question}
        </h2>
      </div>

      {/* Reveal Feedback Card */}
      {isReveal && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className={cn(
            "flex items-center justify-between rounded-2xl border p-4 shadow-soft",
            myAnswer?.isCorrect
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : "border-red-200 bg-red-50 text-red-950"
          )}
        >
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-xl text-white",
                myAnswer?.isCorrect ? "bg-emerald-600" : "bg-[#C8102E]"
              )}
            >
              {myAnswer?.isCorrect ? (
                <Check className="h-5 w-5 stroke-[3]" />
              ) : (
                <X className="h-5 w-5 stroke-[3]" />
              )}
            </span>
            <div>
              <p className="font-display text-sm font-bold">
                {myAnswer?.isCorrect
                  ? "¡Respuesta correcta!"
                  : myAnswer
                    ? "Respuesta incorrecta"
                    : "Sin respuesta a tiempo"}
              </p>
              <p className="text-xs opacity-80">
                Correcta: {OPTION_LETTERS[question.correctIndex]}
              </p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold tabular-nums">
            +{myAnswer?.pointsAwarded ?? 0}
          </span>
        </motion.div>
      )}

      {/* 4 Big Tactile A/B/C/D Buttons */}
      <div className="grid grid-cols-1 gap-2.5">
        {question.options.map((opt, idx) => {
          const isSelected = chosenIdx === idx;
          const isCorrect = idx === question.correctIndex;
          const locked = chosenIdx !== null || isReveal || submitting;

          return (
            <motion.button
              key={idx}
              type="button"
              disabled={locked}
              whileTap={locked ? undefined : { scale: 0.97 }}
              onClick={async () => {
                if (locked) return;
                if (typeof navigator !== "undefined") navigator.vibrate?.(35);
                setOptimisticOption(idx);
                const ok = await onAnswer(idx);
                if (!ok) setOptimisticOption(null);
              }}
              className={cn(
                "flex w-full items-center gap-3.5 rounded-2xl border-2 p-4 text-left shadow-soft transition-all",
                isReveal
                  ? isCorrect
                    ? "border-emerald-500 bg-emerald-50"
                    : isSelected
                      ? "border-[#C8102E] bg-red-50/70"
                      : "border-slate-200 bg-white opacity-45"
                  : isSelected
                    ? "border-[#1D4ED8] bg-blue-50 ring-2 ring-[#1D4ED8]/20"
                    : chosenIdx !== null
                      ? "border-slate-200 bg-white opacity-50"
                      : "border-slate-200 bg-white hover:border-slate-300"
              )}
            >
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-lg font-extrabold",
                  OPTION_COLORS[idx]
                )}
              >
                {OPTION_LETTERS[idx]}
              </span>
              <span className="flex-1 font-display text-base font-bold tracking-[-0.01em] text-slate-900">
                {opt}
              </span>
              {isSelected && !isReveal && (
                <span className="rounded-full bg-[#1D4ED8] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  Enviada
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 2. BUZZER PLAYER
// ============================================================================

function BuzzerPlayerControl({
  session,
  modules,
  submitting,
  onPress,
}: {
  session: StoredPlayerSession;
  modules: PartyModulesState;
  submitting: boolean;
  onPress: () => Promise<boolean>;
}) {
  const { buzzer } = modules;
  const [pressedLocally, setPressedLocally] = useState(false);

  useEffect(() => {
    if (buzzer.status === "OPEN" && buzzer.buzzes.length === 0) {
      setPressedLocally(false);
    }
    if (buzzer.status === "LOCKED") {
      setPressedLocally(false);
    }
  }, [buzzer.status, buzzer.openedAt, buzzer.buzzes.length]);

  const myBuzz = buzzer.buzzes.find((b) => b.playerId === session.playerId);
  const myIndex = buzzer.buzzes.findIndex((b) => b.playerId === session.playerId);
  const firstWinner = buzzer.buzzes[0] ?? null;

  const isLocked =
    buzzer.status === "LOCKED" ||
    Boolean(myBuzz) ||
    pressedLocally ||
    submitting;

  return (
    <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-6 py-8 text-center shadow-card">
      {buzzer.promptText && (
        <p className="mb-6 text-sm font-medium text-slate-600">
          {buzzer.promptText}
        </p>
      )}

      {/* Giant Circular Contest Buzzer Button */}
      <motion.button
        type="button"
        disabled={isLocked}
        whileTap={isLocked ? undefined : { scale: 0.92 }}
        onClick={async () => {
          if (isLocked) return;
          triggerHaptic([45, 30, 65]);
          setPressedLocally(true);
          const ok = await onPress();
          if (!ok) setPressedLocally(false);
        }}
        className={cn(
          "relative flex h-56 w-56 flex-col items-center justify-center rounded-full border-8 font-display text-2xl font-extrabold tracking-[-0.02em] shadow-2xl transition-all",
          buzzer.status === "LOCKED"
            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 shadow-none"
            : myBuzz && myIndex === 0
              ? "border-emerald-200 bg-emerald-600 text-white"
              : myBuzz
                ? "border-blue-200 bg-[#022C70] text-white"
                : "border-red-200 bg-[#C8102E] text-white hover:bg-[#A50D26] active:scale-95"
        )}
      >
        {submitting ? (
          <Loader2 className="h-12 w-12 animate-spin" />
        ) : buzzer.status === "LOCKED" ? (
          <>
            <Lock className="mb-2 h-10 w-10" />
            <span className="text-lg">BLOQUEADO</span>
          </>
        ) : myBuzz && myIndex === 0 ? (
          <>
            <Trophy className="mb-2 h-11 w-11 text-[#F3D57C]" />
            <span>¡GANASTE!</span>
            <span className="mt-1 font-mono text-xs font-semibold tabular-nums opacity-90">
              +0.000s
            </span>
          </>
        ) : myBuzz ? (
          <>
            <span className="text-3xl tabular-nums">#{myIndex + 1}</span>
            <span className="mt-1 font-mono text-sm font-semibold tabular-nums">
              +{(myBuzz.deltaMs / 1000).toFixed(3)}s
            </span>
          </>
        ) : (
          <>
            <Bell className="mb-2 h-11 w-11" />
            <span>¡PRESIONAR!</span>
          </>
        )}
      </motion.button>

      <div className="mt-6 min-h-[2.5rem]">
        {buzzer.status === "LOCKED" ? (
          <p className="text-sm font-medium text-slate-500">
            Espera la señal del anfitrión para presionar.
          </p>
        ) : firstWinner ? (
          <p className="text-sm font-semibold text-slate-700">
            1er lugar:{" "}
            <span className="text-[#022C70]">{firstWinner.playerName}</span>{" "}
            <span className="font-normal text-slate-500">
              ({firstWinner.department})
            </span>
          </p>
        ) : (
          <p className="font-display text-sm font-bold text-emerald-700">
            ¡Timbre abierto! Toca lo más rápido posible.
          </p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. POLL PLAYER
// ============================================================================

function PollPlayerControl({
  session,
  modules,
  submitting,
  onVote,
}: {
  session: StoredPlayerSession;
  modules: PartyModulesState;
  submitting: boolean;
  onVote: (optionKey: string) => Promise<boolean>;
}) {
  const { poll } = modules;
  const myVote = poll.playerVotes[session.playerId];
  const [optimisticVote, setOptimisticVote] = useState<string | null>(null);

  useEffect(() => {
    setOptimisticVote(null);
  }, [poll.pollId]);

  const chosen = myVote ?? optimisticVote;
  const totalVotes = useMemo(
    () => Object.values(poll.votes).reduce((acc, v) => acc + v, 0),
    [poll.votes]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-[#1D4ED8]">
            <BarChart3 className="h-3.5 w-3.5" />
            {poll.status === "OPEN" ? "Votación abierta" : "Votación cerrada"}
          </span>
          <span className="tabular-nums">{totalVotes} votos</span>
        </div>
        <h2 className="mt-2 font-display text-lg font-bold tracking-[-0.02em] text-slate-900">
          {poll.question}
        </h2>
      </div>

      <div className="max-h-[48dvh] space-y-2 overflow-y-auto pr-0.5">
        {poll.options.map((opt, idx) => {
          const key = String(idx);
          const isSelected = chosen === key;
          const count = poll.votes[key] ?? 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const disabled = poll.status !== "OPEN" || chosen !== null || submitting;

          return (
            <motion.button
              key={key}
              type="button"
              disabled={disabled}
              whileTap={disabled ? undefined : { scale: 0.98 }}
              onClick={async () => {
                if (disabled) return;
                if (typeof navigator !== "undefined") navigator.vibrate?.(25);
                setOptimisticVote(key);
                const ok = await onVote(key);
                if (!ok) setOptimisticVote(null);
              }}
              className={cn(
                "relative flex w-full items-center justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-soft transition",
                isSelected
                  ? "border-[#1D4ED8] bg-blue-50/70 ring-1 ring-[#1D4ED8]"
                  : "border-slate-200 bg-white hover:border-slate-300"
              )}
            >
              {(chosen !== null || poll.status === "CLOSED") && (
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 bg-[#1D4ED8]/10 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex min-w-0 items-center gap-2.5">
                {isSelected && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-white">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
                <span className="truncate font-display text-sm font-bold text-slate-900">
                  {opt}
                </span>
              </div>

              {(chosen !== null || poll.status === "CLOSED") && (
                <span className="relative ml-2 shrink-0 font-mono text-xs font-bold tabular-nums text-[#022C70]">
                  {pct}%
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {chosen !== null && (
        <p className="text-center text-xs font-semibold text-emerald-700">
          ¡Voto registrado! Mira los resultados en vivo en la pantalla gigante.
        </p>
      )}
    </div>
  );
}

// ============================================================================
// 4. RAFFLE DIGITAL TICKET
// ============================================================================

function RafflePlayerTicket({
  brand,
  session,
  modules,
}: {
  brand: BrandAssets;
  session: StoredPlayerSession;
  modules: PartyModulesState;
}) {
  const { raffle } = modules;
  const isMeWinner =
    raffle.status === "WINNER" &&
    raffle.selectedWinner?.playerId === session.playerId;
  const celebratedRef = useRef<string | null>(null);

  useEffect(() => {
    if (isMeWinner && raffle.spinId && celebratedRef.current !== raffle.spinId) {
      celebratedRef.current = raffle.spinId;
      fireWinnerConfetti("mobile");
      playWinnerFanfare(true);
      triggerHaptic([80, 50, 80, 50, 140]);
    }
  }, [isMeWinner, raffle.spinId]);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border-2 bg-white p-6 text-center shadow-card",
        isMeWinner
          ? "border-[#D4AF37] bg-amber-50/40"
          : "border-[#D4AF37]/50"
      )}
    >
      <div className="mb-3 flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brand.christmasTitle}
          alt="Convivio Navideño"
          draggable={false}
          className="h-11 w-auto object-contain"
        />
      </div>

      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#022C70]">
        <Gift className="h-3.5 w-3.5 text-[#C8102E]" />
        {raffle.prizeName}
      </span>

      {isMeWinner ? (
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="mt-5"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C8102E] text-white shadow-soft">
            <Trophy className="h-8 w-8" />
          </div>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">
            ¡Ganaste la Rifa!
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Acércate con el coordinador para recibir tu premio.
          </p>
        </motion.div>
      ) : (
        <div className="mt-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#022C70] text-[#F3D57C]">
            {raffle.status === "SPINNING" ? (
              <Sparkles className="h-7 w-7 animate-spin" />
            ) : (
              <Ticket className="h-7 w-7" />
            )}
          </div>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Boleto Digital Activo
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums tracking-[-0.03em] text-[#022C70]">
            {formatCardNumber(session.cartonNumber)}
          </p>

          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4">
            <p className="font-display text-lg font-bold text-slate-900">
              {session.playerName}
            </p>
            <p className="text-xs font-medium text-slate-500">
              {session.department}
            </p>
          </div>

          <p className="mt-4 text-xs font-medium text-slate-500">
            {raffle.status === "SPINNING"
              ? "¡La ruleta está girando en la pantalla gigante! Mucha suerte..."
              : raffle.status === "WINNER" && raffle.selectedWinner
                ? `Ganador de este premio: ${raffle.selectedWinner.playerName}`
                : "Ya estás participando automáticamente. Mira la pantalla principal."}
          </p>
        </div>
      )}
    </div>
  );
}
