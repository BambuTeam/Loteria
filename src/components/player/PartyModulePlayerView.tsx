"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  Check,
  Clock,
  Gift,
  Hand,
  HelpCircle,
  Loader2,
  Lock,
  Music,
  Send,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AnimatedSongSticker } from "@/components/AnimatedSongSticker";
import { ConnectionBadge, type PollingStatus } from "@/components/ConnectionBadge";
import {
  unlockSynchronizedAudio,
  useSynchronizedSongPlayer,
} from "@/hooks/useSynchronizedSongPlayer";
import { fireWinnerConfetti } from "@/lib/confetti";
import {
  TEAM_THEMES,
  clampRaffleGiftNumber,
  formatRaffleGiftLabel,
} from "@/lib/partyDefaults";
import {
  playBuzzerChime,
  playWinnerFanfare,
  triggerHaptic,
} from "@/lib/sound";
import {
  compareTriviaScores,
  formatTriviaTimeSec,
} from "@/lib/triviaQuestions";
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
  type TeamNumber,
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
  teamNumber?: TeamNumber;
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
  teamNumber,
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

  const callBuzzSongApi = async () => {
    unlockSynchronizedAudio();
    setLocalError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/game/buzz-song", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        throw new Error(json.error || "No se pudo pedir la palabra.");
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

  const callWrittenSongGuessApi = async (
    answer: string
  ): Promise<{ ok: boolean; matched: boolean }> => {
    unlockSynchronizedAudio();
    setLocalError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/game/guess-song", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: session.gameId,
          playerId: session.playerId,
          answer,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        matched?: boolean;
        error?: string;
        state?: GameStateResponse;
      };
      if (!res.ok) {
        throw new Error(json.error || "No se pudo validar tu respuesta.");
      }
      if (json.state) onSyncState(json.state);
      return { ok: true, matched: Boolean(json.matched) };
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Error de conexión. Intenta de nuevo."
      );
      return { ok: false, matched: false };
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
      : activeModule === "GUESS_SONG"
        ? "Adivina la Canción"
        : "Rifa en Vivo";

  const contextualGuide =
    activeModule === "TRIVIA"
      ? modules.trivia.status === "IDLE"
        ? "Mira la pantalla principal · El animador iniciará pronto"
        : "Responde rápido para ganar más puntos"
      : activeModule === "GUESS_SONG"
        ? modules.guessSong.songPodiumRevealed
          ? "🏆 ¡Podio Final de Adivina la Canción publicado!"
          : !teamNumber
            ? "Mira la pantalla · Pronto te asignaremos tu equipo del 1 al 5"
            : modules.guessSong.status === "BUZZED" && modules.guessSong.buzzedBy
              ? `✋ ¡${modules.guessSong.buzzedBy.playerName} (Equipo #${modules.guessSong.buzzedBy.teamNumber}) tiene la palabra!`
              : modules.guessSong.status === "OPEN"
                ? "¡Si tu equipo sabe la canción, pide la palabra!"
                : modules.guessSong.status === "REVEALED"
                  ? "Canción revelada · Prepárate para la siguiente"
                  : "Mira las pistas en pantalla con tu equipo"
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

        {activeModule === "GUESS_SONG" && (
          <GuessSongPlayerControl
            teamNumber={teamNumber}
            modules={modules}
            submitting={submitting}
            onBuzzSong={callBuzzSongApi}
            onSubmitWrittenGuess={callWrittenSongGuessApi}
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
  const celebratedTriviaPodiumRef = useRef<number | null>(null);
  const effectiveDurationSec =
    trivia.durationSec || question?.timeLimitSec || 20;
  const [remainingSec, setRemainingSec] = useState(effectiveDurationSec);

  useEffect(() => {
    setOptimisticOption(null);
  }, [question?.id, trivia.questionStartedAt]);

  useEffect(() => {
    if (trivia.status !== "QUESTION" || !trivia.questionStartedAt) {
      setRemainingSec(effectiveDurationSec);
      return;
    }
    const durationMs = Math.max(5000, effectiveDurationSec * 1000);
    const tick = () => {
      const elapsed = Date.now() - (trivia.questionStartedAt ?? Date.now());
      setRemainingSec(Math.ceil(Math.max(0, durationMs - elapsed) / 1000));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [trivia.status, trivia.questionStartedAt, effectiveDurationSec]);

  const myRank = useMemo(() => {
    const sorted = Object.values(trivia.scores).sort(compareTriviaScores);
    const idx = sorted.findIndex((s) => s.playerId === session.playerId);
    return idx >= 0 ? idx + 1 : null;
  }, [trivia.scores, session.playerId]);

  useEffect(() => {
    if (
      trivia.triviaPodiumRevealed &&
      trivia.triviaPodiumRevealedAtMs &&
      celebratedTriviaPodiumRef.current !== trivia.triviaPodiumRevealedAtMs
    ) {
      celebratedTriviaPodiumRef.current = trivia.triviaPodiumRevealedAtMs;
      if (myRank !== null && myRank <= 3) {
        fireWinnerConfetti("mobile");
        playWinnerFanfare(true);
        triggerHaptic([70, 40, 120]);
      }
    }
  }, [trivia.triviaPodiumRevealed, trivia.triviaPodiumRevealedAtMs, myRank]);

  if (trivia.triviaPodiumRevealed || trivia.status === "LEADERBOARD") {
    const isFinalPodium = Boolean(trivia.triviaPodiumRevealed);
    const pointsFormatted = (myScore?.points ?? 0).toLocaleString("es-GT");
    const timeFormatted = formatTriviaTimeSec(myScore?.totalCorrectTimeMs);
    const medal =
      myRank === 1 ? "👑" : myRank === 2 ? "🥈" : myRank === 3 ? "🥉" : null;

    return (
      <div
        className={cn(
          "rounded-3xl border-2 bg-white p-7 text-center shadow-card",
          isFinalPodium && myRank === 1
            ? "border-[#D4AF37] bg-gradient-to-b from-amber-50/70 to-white"
            : isFinalPodium && myRank !== null && myRank <= 3
              ? "border-emerald-300 bg-gradient-to-b from-emerald-50/50 to-white"
              : "border-[#D4AF37]/50"
        )}
      >
        {medal && isFinalPodium ? (
          <div className="text-5xl leading-none" aria-hidden="true">
            {medal}
          </div>
        ) : (
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#022C70] text-[#F3D57C]">
            <Trophy className="h-7 w-7" />
          </div>
        )}
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
          {isFinalPodium ? "Podio Final · Trivia" : "Tabla de Posiciones"}
        </p>

        {isFinalPodium && myRank ? (
          <h2 className="mt-2 font-display text-2xl font-black leading-snug tracking-[-0.02em] text-slate-900">
            ¡Terminaste en el puesto #{myRank} con {pointsFormatted} pts en{" "}
            {timeFormatted}!
          </h2>
        ) : (
          <h2 className="mt-1 font-display text-3xl font-extrabold tabular-nums tracking-[-0.03em] text-slate-900">
            {pointsFormatted} pts
          </h2>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 tabular-nums">
            ✅ {myScore?.correctCount ?? 0}/{trivia.questions.length} aciertos
          </span>
          {(myScore?.correctCount ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-mono text-xs font-bold tabular-nums text-emerald-700">
              <Clock className="h-3 w-3" />⚡ {timeFormatted}
            </span>
          )}
        </div>

        {!isFinalPodium && (
          <p className="mt-2 text-xs text-slate-500">
            {myRank
              ? `Vas en el lugar #${myRank}`
              : "Participa en la siguiente pregunta"}
          </p>
        )}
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
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          <div className="flex items-center gap-1.5">
            {question.isBonus && (
              <span className="rounded-full border border-[#D4AF37] bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                ★ BONUS
              </span>
            )}
            <span>
              Pregunta {trivia.currentQuestionIndex + 1}/{trivia.questions.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!isReveal && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-display text-[11px] font-extrabold tabular-nums text-white",
                  remainingSec <= 5 ? "bg-[#C8102E]" : "bg-[#1D4ED8]"
                )}
              >
                <Clock className="h-3 w-3" />
                {remainingSec}s
              </span>
            )}
            <span className="font-display font-bold tabular-nums text-[#022C70]">
              {myScore?.points ?? 0} pts
            </span>
          </div>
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

function MobileEqualizer({ active }: { active: boolean }) {
  const heights = [
    ["30%", "95%", "45%", "80%", "30%"],
    ["65%", "25%", "100%", "40%", "65%"],
    ["40%", "85%", "30%", "100%", "40%"],
    ["80%", "35%", "75%", "25%", "80%"],
  ];

  return (
    <span className="inline-flex h-3.5 items-end gap-[2px]" aria-hidden="true">
      {heights.map((seq, idx) => (
        <motion.span
          key={idx}
          animate={active ? { height: seq } : { height: "25%" }}
          transition={
            active
              ? {
                  duration: 0.7 + idx * 0.1,
                  repeat: Infinity,
                  ease: "easeInOut",
                }
              : { duration: 0.2 }
          }
          className="w-[2.5px] rounded-full bg-[#1D4ED8]"
        />
      ))}
    </span>
  );
}

// ============================================================================
// 2. ADIVINA LA CANCIÓN PLAYER (Insignia Equipo #X + Pedir Palabra + Escrito + Audio)
// ============================================================================

function GuessSongPlayerControl({
  teamNumber,
  modules,
  submitting,
  onBuzzSong,
  onSubmitWrittenGuess,
}: {
  teamNumber?: TeamNumber;
  modules: PartyModulesState;
  submitting: boolean;
  onBuzzSong: () => Promise<boolean>;
  onSubmitWrittenGuess: (
    answer: string
  ) => Promise<{ ok: boolean; matched: boolean }>;
}) {
  const { guessSong } = modules;
  const currentSong = guessSong.songs[guessSong.currentSongIndex] ?? null;
  const [buzzedLocally, setBuzzedLocally] = useState(false);
  const [writtenAnswer, setWrittenAnswer] = useState("");
  const [writtenFeedback, setWrittenFeedback] = useState<string | null>(null);
  const celebratedWinRef = useRef<string | null>(null);
  const celebratedPodiumRef = useRef<number | null>(null);
  const lastBuzzedChimeRef = useRef<string | null>(null);

  useEffect(() => {
    setBuzzedLocally(false);
    setWrittenAnswer("");
    setWrittenFeedback(null);
  }, [
    guessSong.currentSongIndex,
    guessSong.openedAt,
    guessSong.status,
    guessSong.buzzedBy?.timestampMs,
  ]);

  const effectiveAudioSongId =
    guessSong.audioCueSongId ??
    (guessSong.status === "REVEALED" ? guessSong.revealedSongId : null);
  const effectiveAudioTriggerAtMs =
    guessSong.audioStartedAt ??
    guessSong.audioCueAtMs ??
    (guessSong.status === "REVEALED" ? guessSong.revealedAtMs : null);

  const syncedAudio = useSynchronizedSongPlayer({
    active: true,
    preloadSongId: currentSong?.id ?? null,
    songId: effectiveAudioSongId,
    playNonce: guessSong.audioPlayNonce ?? null,
    triggerAtMs: effectiveAudioTriggerAtMs,
    stoppedAtMs: guessSong.audioStoppedAtMs,
    maxDurationMs: 19_500,
  });

  const theme = teamNumber ? TEAM_THEMES[teamNumber] : null;
  const myTeamScore = teamNumber
    ? guessSong.teamScores[String(teamNumber) as "1" | "2" | "3" | "4" | "5"] ??
      0
    : 0;

  const activeSpeaker = guessSong.buzzedBy ?? guessSong.buzzQueue[0] ?? null;
  const blockedTeams =
    guessSong.blockedTeamsForCurrentSong ?? guessSong.dismissedTeams ?? [];
  const isBlocked = Boolean(
    teamNumber &&
      !guessSong.allowSameTeamRetry &&
      blockedTeams.includes(teamNumber)
  );
  const isTurnActive =
    (guessSong.status === "BUZZED" || guessSong.status === "OPEN") &&
    Boolean(activeSpeaker);
  const isMyTeamFloor =
    isTurnActive && Boolean(teamNumber && activeSpeaker?.teamNumber === teamNumber);
  const isOtherTeamFloor = isTurnActive && !isMyTeamFloor;
  const isMyTeamWinner =
    guessSong.status === "REVEALED" &&
    Boolean(teamNumber && guessSong.winnerTeam === teamNumber);

  // Play crisp buzzer bell chime + haptic on phones when someone wins the turn
  useEffect(() => {
    if (isTurnActive && activeSpeaker) {
      const buzzKey = `${activeSpeaker.playerId}-${activeSpeaker.timestampMs}`;
      if (lastBuzzedChimeRef.current !== buzzKey) {
        lastBuzzedChimeRef.current = buzzKey;
        playBuzzerChime(true);
        if (teamNumber && activeSpeaker.teamNumber === teamNumber) {
          triggerHaptic([50, 30, 80]);
        }
      }
    }
  }, [isTurnActive, activeSpeaker, teamNumber]);

  useEffect(() => {
    const winKey = `${currentSong?.id ?? ""}-${teamNumber ?? ""}-${guessSong.revealedAtMs ?? ""}`;
    if (isMyTeamWinner && celebratedWinRef.current !== winKey) {
      celebratedWinRef.current = winKey;
      fireWinnerConfetti("mobile");
      playWinnerFanfare(true);
      triggerHaptic([60, 40, 100]);
    }
  }, [isMyTeamWinner, currentSong?.id, teamNumber, guessSong.revealedAtMs]);

  const handleWrittenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = writtenAnswer.trim();
    if (!trimmed || submitting) return;
    setWrittenFeedback(null);
    if (typeof navigator !== "undefined") navigator.vibrate?.(25);
    const res = await onSubmitWrittenGuess(trimmed);
    if (res.ok && !res.matched) {
      setWrittenFeedback(
        "No coincide exactamente. ¡Dila en voz alta o intenta escribirla distinto!"
      );
    }
  };

  const isButtonDisabled =
    !teamNumber ||
    guessSong.status !== "OPEN" ||
    Boolean(activeSpeaker) ||
    isBlocked ||
    buzzedLocally ||
    submitting;

  const podiumList = useMemo(() => {
    if (guessSong.songPodium && guessSong.songPodium.length > 0) {
      return guessSong.songPodium;
    }
    return ([1, 2, 3, 4, 5] as TeamNumber[])
      .map((num) => ({
        place: 1 as 1 | 2 | 3 | 4 | 5,
        teamNumber: num,
        score:
          guessSong.teamScores[String(num) as "1" | "2" | "3" | "4" | "5"] ?? 0,
        roundsWon: 0,
        members: [],
      }))
      .sort((a, b) => b.score - a.score || a.teamNumber - b.teamNumber)
      .map((entry, idx) => ({
        ...entry,
        place: (idx + 1) as 1 | 2 | 3 | 4 | 5,
      }));
  }, [guessSong.songPodium, guessSong.teamScores]);

  const myTeamPodiumEntry = useMemo(
    () =>
      teamNumber
        ? podiumList.find((e) => e.teamNumber === teamNumber) ?? null
        : null,
    [podiumList, teamNumber]
  );

  // Celebrate on phone if my team finished in the Top 3 when final podium is revealed
  useEffect(() => {
    if (
      guessSong.songPodiumRevealed &&
      guessSong.songPodiumRevealedAtMs &&
      celebratedPodiumRef.current !== guessSong.songPodiumRevealedAtMs
    ) {
      celebratedPodiumRef.current = guessSong.songPodiumRevealedAtMs;
      if (myTeamPodiumEntry && myTeamPodiumEntry.place <= 3) {
        fireWinnerConfetti("mobile");
        playWinnerFanfare(true);
        triggerHaptic([70, 40, 120]);
      }
    }
  }, [
    guessSong.songPodiumRevealed,
    guessSong.songPodiumRevealedAtMs,
    myTeamPodiumEntry,
  ]);

  if (guessSong.songPodiumRevealed) {
    const myPlace = myTeamPodiumEntry?.place ?? null;
    const isTop3 = myPlace !== null && myPlace <= 3;
    const medalIcon =
      myPlace === 1 ? "🥇" : myPlace === 2 ? "🥈" : myPlace === 3 ? "🥉" : "🎵";

    return (
      <div className="space-y-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className={cn(
            "rounded-3xl border-2 bg-white p-6 text-center shadow-card",
            myPlace === 1
              ? "border-[#D4AF37] bg-gradient-to-b from-amber-50/70 to-white"
              : isTop3
                ? "border-emerald-300 bg-gradient-to-b from-emerald-50/45 to-white"
                : "border-slate-200"
          )}
        >
          <div className="text-5xl leading-none" aria-hidden="true">
            {myPlace === 1 ? "👑" : medalIcon}
          </div>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            Podio Final · Adivina la Canción
          </p>

          {teamNumber && myTeamPodiumEntry ? (
            <>
              <div
                className={cn(
                  "mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-1 font-display text-xs font-extrabold uppercase text-white",
                  TEAM_THEMES[teamNumber].solidBg
                )}
              >
                Equipo #{teamNumber}
              </div>
              <h2 className="mt-3 font-display text-2xl font-black tracking-[-0.02em] text-slate-900">
                ¡Tu Equipo #{teamNumber} quedó en {myTeamPodiumEntry.place}°
                Lugar con {myTeamPodiumEntry.score} pts!
              </h2>
              {isTop3 && (
                <p className="mt-1.5 text-sm font-semibold text-emerald-700">
                  ¡Felicidades! Pasen al frente a recibir su premio.
                </p>
              )}
            </>
          ) : (
            <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-900">
              Resultados Oficiales
            </h2>
          )}
        </motion.div>

        {/* Compact Top 3 Summary on Mobile */}
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-soft">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
            Top 3 Equipos
          </p>
          <div className="space-y-2">
            {podiumList.slice(0, 3).map((entry) => {
              const t = TEAM_THEMES[entry.teamNumber];
              const m =
                entry.place === 1 ? "🥇" : entry.place === 2 ? "🥈" : "🥉";
              const isMine = teamNumber === entry.teamNumber;
              return (
                <div
                  key={entry.teamNumber}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5",
                    isMine
                      ? `${t.border} ${t.softBg}`
                      : "border-slate-200/80 bg-[#F8FAFC]"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl leading-none">{m}</span>
                    <span
                      className={cn(
                        "rounded-lg px-2.5 py-0.5 font-display text-xs font-extrabold text-white",
                        t.solidBg
                      )}
                    >
                      Equipo #{entry.teamNumber}
                    </span>
                    <span className="text-xs font-bold text-slate-600">
                      {entry.place}° Lugar
                    </span>
                  </div>
                  <span className="font-display text-base font-extrabold tabular-nums text-slate-900">
                    {entry.score} pts
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Large Color-Coded Team Identity Badge */}
      {theme && teamNumber ? (
        <div
          className={cn(
            "relative overflow-hidden rounded-3xl px-5 py-5 text-center text-white shadow-card",
            theme.solidBg
          )}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/85">
            Tu grupo en el salón
          </p>
          <h2 className="mt-1 font-display text-4xl font-extrabold tracking-[-0.03em]">
            EQUIPO #{teamNumber}
          </h2>
          <div className="mt-2.5 inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1 font-display text-xs font-bold tabular-nums">
            <Trophy className="h-3.5 w-3.5" />
            {myTeamScore} pts acumulados
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white px-5 py-6 text-center shadow-soft">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-lg font-bold text-slate-900">
            Esperando asignación de equipos
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            En unos segundos aparecerá aquí tu número de equipo (1 al 5) y su
            color oficial.
          </p>
        </div>
      )}

      {/* Synchronized Audio Bar when Admin Plays Chorus Manually Before Reveal */}
      {guessSong.status !== "REVEALED" &&
        (syncedAudio.isPlaying || syncedAudio.needsUserTap) && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-white px-3.5 py-2.5 shadow-soft">
            <div className="flex items-center gap-2">
              <MobileEqualizer
                active={syncedAudio.isPlaying && !syncedAudio.isMuted}
              />
              <span className="font-display text-xs font-bold text-[#022C70]">
                {syncedAudio.needsUserTap
                  ? "Coro listo para sonar"
                  : syncedAudio.isMuted
                    ? "Coro silenciado"
                    : "Sonando coro sincronizado"}
              </span>
            </div>
            <button
              type="button"
              onClick={
                syncedAudio.needsUserTap
                  ? syncedAudio.retryPlay
                  : syncedAudio.toggleMute
              }
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-slate-700"
            >
              {syncedAudio.needsUserTap ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  Reproducir
                </>
              ) : syncedAudio.isMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  Activar
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  Mute
                </>
              )}
            </button>
          </div>
        )}

      {/* Main Song & Giant Tactile "Pedir la Palabra" Card */}
      <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-5 py-6 text-center shadow-card">
        {currentSong && (
          <div className="mb-4 flex w-full flex-col items-center rounded-2xl border border-slate-100 bg-[#F8FAFC] px-3 py-3.5">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              <Music className="h-3 w-3 text-[#1D4ED8]" />
              Canción #{guessSong.currentSongIndex + 1} de{" "}
              {guessSong.songs.length}
            </p>
            <div className="mt-2.5 flex w-full items-center justify-center">
              <AnimatedSongSticker
                songId={currentSong.id}
                stickerUrl={currentSong.stickerUrl}
                fallbackEmojis={currentSong.emojis}
                status={
                  guessSong.status === "REVEALED"
                    ? "REVEALED"
                    : guessSong.status === "BUZZED" ||
                        (guessSong.status === "OPEN" && activeSpeaker)
                      ? "BUZZED"
                      : guessSong.status
                }
                variant="player"
                alt={`Pista canción #${guessSong.currentSongIndex + 1}`}
              />
            </div>
          </div>
        )}

        {guessSong.status === "REVEALED" && currentSong ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className={cn(
              "w-full rounded-2xl border-2 p-5",
              isMyTeamWinner
                ? "border-emerald-400 bg-emerald-50/70"
                : "border-slate-200 bg-[#F8FAFC]"
            )}
          >
            <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
              {guessSong.winnerTeam && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-[11px] font-extrabold uppercase text-white",
                    TEAM_THEMES[guessSong.winnerTeam].solidBg
                  )}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  {isMyTeamWinner
                    ? "¡+100 pts para tu equipo!"
                    : `+100 pts · Equipo #${guessSong.winnerTeam}`}
                </span>
              )}

              {(syncedAudio.isPlaying || syncedAudio.needsUserTap) && (
                <button
                  type="button"
                  onClick={
                    syncedAudio.needsUserTap
                      ? syncedAudio.retryPlay
                      : syncedAudio.toggleMute
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 shadow-sm"
                >
                  {syncedAudio.isPlaying && (
                    <MobileEqualizer active={!syncedAudio.isMuted} />
                  )}
                  {syncedAudio.needsUserTap ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      Escuchar coro
                    </>
                  ) : syncedAudio.isMuted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                      Unmute
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      Mute
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Canción revelada
            </p>
            <h3 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.02em] text-slate-900">
              {currentSong.title}
            </h3>
            <p className="mt-0.5 text-sm font-medium text-slate-500">
              {currentSong.artist}
            </p>
          </motion.div>
        ) : (
          <>
            {/* Giant Tactile Button: ✋ ¡Pedir la Palabra! */}
            <motion.button
              type="button"
              disabled={isButtonDisabled}
              whileTap={isButtonDisabled ? undefined : { scale: 0.93 }}
              onClick={async () => {
                if (isButtonDisabled) return;
                unlockSynchronizedAudio();
                if (typeof navigator !== "undefined") navigator.vibrate?.(40);
                setBuzzedLocally(true);
                const ok = await onBuzzSong();
                if (!ok) setBuzzedLocally(false);
              }}
              className={cn(
                "relative flex h-48 w-48 flex-col items-center justify-center rounded-full border-8 px-4 font-display shadow-2xl transition-all",
                !teamNumber || guessSong.status === "WAITING"
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 shadow-none"
                  : isBlocked
                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 shadow-none"
                    : isMyTeamFloor
                      ? "border-emerald-200 bg-emerald-600 text-white"
                      : isOtherTeamFloor
                        ? "cursor-not-allowed border-amber-200 bg-amber-50 text-amber-800 shadow-none"
                        : theme
                          ? `border-white/50 ${theme.solidBg} text-white ring-4 ${theme.ring} active:scale-95`
                          : "border-red-200 bg-[#C8102E] text-white"
              )}
            >
              {submitting ? (
                <Loader2 className="h-11 w-11 animate-spin" />
              ) : !teamNumber || guessSong.status === "WAITING" ? (
                <>
                  <Lock className="mb-2 h-9 w-9" />
                  <span className="text-base font-extrabold">EN ESPERA</span>
                </>
              ) : isBlocked ? (
                <>
                  <X className="mb-2 h-10 w-10" />
                  <span className="text-base font-extrabold">TURNO PASADO</span>
                </>
              ) : isMyTeamFloor ? (
                <>
                  <Hand className="mb-1.5 h-11 w-11" />
                  <span className="text-lg font-extrabold leading-tight">
                    ¡TIENEN LA PALABRA!
                  </span>
                </>
              ) : isOtherTeamFloor && activeSpeaker ? (
                <>
                  <Hand className="mb-1.5 h-9 w-9" />
                  <span className="text-sm font-extrabold leading-tight">
                    TURNO EQUIPO #{activeSpeaker.teamNumber}
                  </span>
                </>
              ) : (
                <>
                  <span className="mb-1 text-4xl leading-none" aria-hidden="true">
                    ✋
                  </span>
                  <span className="text-xl font-extrabold leading-tight">
                    ¡Pedir la Palabra!
                  </span>
                </>
              )}
            </motion.button>

            {/* Clear Status Feedback + Optional Written Answer Form When Holding Floor */}
            <div className="mt-5 min-h-[3rem] w-full">
              {!teamNumber ? (
                <p className="text-xs font-medium text-slate-500">
                  Espera a que se asignen los equipos.
                </p>
              ) : guessSong.status === "WAITING" ? (
                <p className="text-sm font-medium text-slate-500">
                  Espera a que el animador abra el micrófono para esta canción.
                </p>
              ) : isMyTeamFloor && activeSpeaker ? (
                <div className="space-y-3 text-left">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-center">
                    <p className="font-display text-sm font-extrabold text-emerald-800">
                      ✋ ¡{activeSpeaker.playerName} (Equipo #
                      {activeSpeaker.teamNumber}) tiene la palabra!
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-700">
                      Dila en voz alta o escríbela abajo
                    </p>
                  </div>

                  {/* Optional Quick Written Validation Form */}
                  <form
                    onSubmit={handleWrittenSubmit}
                    className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3"
                  >
                    <label className="block text-[11px] font-semibold text-slate-600">
                      O escríbela para validación automática:
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        type="text"
                        value={writtenAnswer}
                        onChange={(e) => setWrittenAnswer(e.target.value)}
                        placeholder="Escribe el nombre de la canción"
                        autoComplete="off"
                        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !writtenAnswer.trim()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#022C70] px-3.5 py-2 font-display text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Enviar Respuesta
                      </button>
                    </div>
                    {writtenFeedback && (
                      <p className="mt-2 text-xs font-medium text-amber-800">
                        {writtenFeedback}
                      </p>
                    )}
                  </form>
                </div>
              ) : isBlocked ? (
                <p className="text-sm font-medium text-slate-500">
                  Tu equipo ya intentó en esta canción. ¡Prepárense para la
                  siguiente!
                </p>
              ) : isOtherTeamFloor && activeSpeaker ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3">
                  <p className="font-display text-sm font-extrabold text-amber-950">
                    ✋ ¡{activeSpeaker.playerName} (Equipo #
                    {activeSpeaker.teamNumber}) tiene la palabra!
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-800">
                    Si fallan, el micrófono se volverá a abrir al instante.
                  </p>
                </div>
              ) : (
                <p className="font-display text-sm font-bold text-emerald-700">
                  ¡Micrófono abierto! Toca el botón apenas sepas la canción.
                </p>
              )}
            </div>
          </>
        )}
      </div>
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

      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/60 bg-amber-50 px-4 py-1.5 font-display text-sm font-extrabold uppercase tracking-[0.08em] text-[#C8102E]">
        <Gift className="h-4 w-4 text-[#C8102E]" />
        {formatRaffleGiftLabel(
          clampRaffleGiftNumber(raffle.currentRaffleGiftNumber)
        )}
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
            ¡Ganaste el{" "}
            {formatRaffleGiftLabel(
              clampRaffleGiftNumber(raffle.currentRaffleGiftNumber)
            )}
            !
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
